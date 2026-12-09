package org.traccar.reports.common;

import org.junit.jupiter.api.Test;
import org.traccar.model.Report;

import java.time.ZoneId;
import java.time.ZonedDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class ReportScheduleTest {

    private static final ZoneId LIMA = ZoneId.of("America/Lima");

    private static ZonedDateTime at(int month, int day, int hour, int minute) {
        return ZonedDateTime.of(2026, month, day, hour, minute, 0, 0, LIMA);
    }

    private static Report report(String frequency, String days, String time, String range) {
        Report report = new Report();
        report.setType("trips");
        report.set(ReportSchedule.KEY_FREQUENCY, frequency);
        report.set(ReportSchedule.KEY_DAYS, days);
        report.set(ReportSchedule.KEY_TIME, time);
        report.set(ReportSchedule.KEY_RANGE, range);
        return report;
    }

    @Test
    public void testCustomFlag() {
        assertTrue(ReportSchedule.isCustom(report("daily", null, null, null)));
        assertFalse(ReportSchedule.isCustom(new Report()));
    }

    @Test
    public void testDailyWeekdays() {
        // 2026-12-09 es miércoles.
        Report report = report("daily", "1,2,3,4,5", "07:00", null);
        assertEquals(at(12, 9, 7, 0), ReportSchedule.lastSlot(report, at(12, 9, 7, 3)));
        assertEquals(at(12, 8, 7, 0), ReportSchedule.lastSlot(report, at(12, 9, 6, 59)));
        assertEquals(at(12, 10, 7, 0), ReportSchedule.nextSlot(report, at(12, 9, 7, 0)));
        // Sábado 12: el último hábil fue el viernes 11 y el próximo es el lunes 14.
        assertEquals(at(12, 11, 7, 0), ReportSchedule.lastSlot(report, at(12, 12, 10, 0)));
        assertEquals(at(12, 14, 7, 0), ReportSchedule.nextSlot(report, at(12, 12, 10, 0)));
    }

    @Test
    public void testWeeklyDefaultsToMonday() {
        Report report = report("weekly", null, "8:00", null);
        assertEquals(at(12, 7, 8, 0), ReportSchedule.lastSlot(report, at(12, 9, 12, 0)));
        assertEquals(at(12, 14, 8, 0), ReportSchedule.nextSlot(report, at(12, 9, 12, 0)));
    }

    @Test
    public void testMonthlyClampsDay() {
        Report report = report("monthly", null, "06:00", null);
        report.set(ReportSchedule.KEY_MONTH_DAY, 31);
        // Noviembre tiene 30 días: se envía el 30.
        assertEquals(at(11, 30, 6, 0), ReportSchedule.lastSlot(report, at(12, 9, 12, 0)));
        assertEquals(at(12, 31, 6, 0), ReportSchedule.nextSlot(report, at(12, 9, 12, 0)));
    }

    @Test
    public void testPeriods() {
        ZonedDateTime slot = at(12, 9, 7, 0);
        ZonedDateTime[] day = ReportSchedule.period(report("daily", null, null, null), slot);
        assertEquals(at(12, 8, 0, 0), day[0]);
        assertEquals(at(12, 8, 23, 59).plusSeconds(59), day[1]);

        ZonedDateTime[] today = ReportSchedule.period(report("daily", null, null, "today"), slot);
        assertEquals(at(12, 9, 0, 0), today[0]);
        assertEquals(slot, today[1]);

        ZonedDateTime[] week = ReportSchedule.period(report("weekly", null, null, null), slot);
        assertEquals(at(11, 30, 0, 0), week[0]);
        assertEquals(at(12, 6, 23, 59).plusSeconds(59), week[1]);

        ZonedDateTime[] last7 = ReportSchedule.period(report("daily", null, null, "last7Days"), slot);
        assertEquals(at(12, 2, 0, 0), last7[0]);

        ZonedDateTime[] month = ReportSchedule.period(report("monthly", null, null, null), slot);
        assertEquals(at(11, 1, 0, 0), month[0]);
        assertEquals(at(11, 30, 23, 59).plusSeconds(59), month[1]);
    }

}
