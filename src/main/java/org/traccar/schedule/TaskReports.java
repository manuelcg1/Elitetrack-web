/*
 * Copyright 2023 - 2025 Anton Tananaev (anton@traccar.org)
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.traccar.schedule;

import com.google.inject.Injector;
import com.google.inject.servlet.RequestScoper;
import com.google.inject.servlet.ServletScopes;
import net.fortuna.ical4j.model.Period;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.helper.model.UserUtil;
import org.traccar.model.Calendar;
import org.traccar.model.Report;
import org.traccar.model.Server;
import org.traccar.model.User;
import org.traccar.reports.common.ReportSchedule;
import org.traccar.reports.common.ScheduledReportSender;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import jakarta.inject.Inject;

import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public class TaskReports extends SingleScheduleTask {

    private static final Logger LOGGER = LoggerFactory.getLogger(TaskReports.class);

    private static final long CHECK_PERIOD_MINUTES = 5;
    /** Un envío atrasado más que esto (servidor apagado días) se salta en vez de mandarse tarde. */
    private static final long MAX_DELAY_HOURS = 24;

    private final Storage storage;
    private final Injector injector;

    private Date lastCheck = new Date();

    @Inject
    public TaskReports(Storage storage, Injector injector) {
        this.storage = storage;
        this.injector = injector;
    }

    @Override
    public void schedule(ScheduledExecutorService executor) {
        executor.scheduleAtFixedRate(this, 1, CHECK_PERIOD_MINUTES, TimeUnit.MINUTES);
    }

    public static Date parseLastRun(String value) {
        if (value == null || value.isEmpty()) {
            return null;
        }
        try {
            return Date.from(Instant.parse(value));
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    @Override
    public void run() {
        Date currentCheck = new Date();
        Date previousCheck = lastCheck;
        lastCheck = currentCheck;

        try {
            for (Report report : storage.getObjects(Report.class, new Request(new Columns.All()))) {
                RequestScoper scope = ServletScopes.scopeRequest(Collections.emptyMap());
                try (RequestScoper.CloseableScope ignored = scope.open()) {
                    if (ReportSchedule.isCustom(report)) {
                        runCustom(report, currentCheck);
                    } else {
                        runCalendar(report, previousCheck, currentCheck);
                    }
                } catch (Exception e) {
                    LOGGER.warn("Scheduled report {} error", report.getId(), e);
                }
            }
        } catch (Exception e) {
            LOGGER.warn("Scheduled reports error", e);
        }
    }

    private void runCustom(Report report, Date now) throws StorageException {
        if (report.getBoolean(ScheduledReportSender.KEY_DISABLED)) {
            return;
        }
        ScheduledReportSender sender = injector.getInstance(ScheduledReportSender.class);
        User owner = sender.owner(report);
        if (owner == null) {
            return;
        }
        Server server = storage.getObject(Server.class, new Request(new Columns.All()));
        ZonedDateTime slot = ReportSchedule.lastSlot(
                report, now.toInstant().atZone(UserUtil.getTimezone(server, owner).toZoneId()));
        if (slot == null) {
            return;
        }
        Date lastRun = parseLastRun(report.getString(ScheduledReportSender.KEY_LAST_RUN));
        if (lastRun != null && !slot.toInstant().isAfter(lastRun.toInstant())) {
            return;
        }
        // Se marca antes de enviar: si el envío falla no se reintenta en bucle cada 5 minutos.
        report.set(ScheduledReportSender.KEY_LAST_RUN, slot.toInstant().toString());
        storage.updateObject(report, new Request(
                new Columns.Include("attributes"), new Condition.Equals("id", report.getId())));
        if (slot.toInstant().isBefore(now.toInstant().minus(MAX_DELAY_HOURS, ChronoUnit.HOURS))) {
            return;
        }
        sender.sendAt(report, Date.from(slot.toInstant()), null);
    }

    private void runCalendar(Report report, Date previousCheck, Date currentCheck) throws StorageException {
        if (report.getCalendarId() <= 0) {
            return;
        }
        Calendar calendar = storage.getObject(Calendar.class, new Request(
                new Columns.All(), new Condition.Equals("id", report.getCalendarId())));
        if (calendar == null) {
            return;
        }
        var lastEvents = calendar.findPeriods(previousCheck);
        var currentEvents = calendar.findPeriods(currentCheck);
        Set<Period<Instant>> finishedEvents = new HashSet<>(lastEvents);
        finishedEvents.removeAll(currentEvents);
        ScheduledReportSender sender = injector.getInstance(ScheduledReportSender.class);
        for (Period<Instant> period : finishedEvents) {
            sender.send(report, Date.from(period.getStart()), Date.from(period.getEnd()), null);
        }
    }

}
