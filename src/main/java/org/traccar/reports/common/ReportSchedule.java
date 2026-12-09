package org.traccar.reports.common;

import org.traccar.model.ExtendedModel;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeParseException;
import java.time.temporal.TemporalAdjusters;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Frecuencia propia de un reporte programado (sin calendario): diario, semanal o mensual a una hora,
 * en la zona horaria de quien lo creó. Todo se guarda en los atributos del reporte.
 */
public final class ReportSchedule {

    public static final String KEY_FREQUENCY = "frequency";
    public static final String KEY_DAYS = "days";
    public static final String KEY_MONTH_DAY = "monthDay";
    public static final String KEY_TIME = "time";
    public static final String KEY_RANGE = "range";

    public static final String DAILY = "daily";
    public static final String WEEKLY = "weekly";
    public static final String MONTHLY = "monthly";

    public static final String RANGE_TODAY = "today";
    public static final String RANGE_PREVIOUS_DAY = "previousDay";
    public static final String RANGE_LAST_7_DAYS = "last7Days";
    public static final String RANGE_PREVIOUS_WEEK = "previousWeek";
    public static final String RANGE_PREVIOUS_MONTH = "previousMonth";

    private static final LocalTime DEFAULT_TIME = LocalTime.of(7, 0);
    private static final int SEARCH_DAYS = 62;

    private ReportSchedule() {
    }

    public static boolean isCustom(ExtendedModel report) {
        return report.hasAttribute(KEY_FREQUENCY);
    }

    public static String frequency(ExtendedModel report) {
        String value = report.getString(KEY_FREQUENCY);
        return WEEKLY.equals(value) || MONTHLY.equals(value) ? value : DAILY;
    }

    public static LocalTime time(ExtendedModel report) {
        String value = report.getString(KEY_TIME);
        if (value != null) {
            try {
                return LocalTime.parse(value.length() == 4 ? "0" + value : value);
            } catch (DateTimeParseException e) {
                return DEFAULT_TIME;
            }
        }
        return DEFAULT_TIME;
    }

    /** Días ISO (1 = lunes … 7 = domingo); vacío equivale a todos en diario y a lunes en semanal. */
    public static Set<DayOfWeek> days(ExtendedModel report) {
        String value = report.getString(KEY_DAYS);
        Set<DayOfWeek> days = value == null ? Set.of() : Arrays.stream(value.split(","))
                .map(String::trim)
                .filter(item -> item.matches("[1-7]"))
                .map(item -> DayOfWeek.of(Integer.parseInt(item)))
                .collect(Collectors.toSet());
        if (days.isEmpty()) {
            return WEEKLY.equals(frequency(report)) ? Set.of(DayOfWeek.MONDAY) : Set.of(DayOfWeek.values());
        }
        return days;
    }

    public static String range(ExtendedModel report) {
        String value = report.getString(KEY_RANGE);
        if (value != null) {
            return value;
        }
        return switch (frequency(report)) {
            case WEEKLY -> RANGE_PREVIOUS_WEEK;
            case MONTHLY -> RANGE_PREVIOUS_MONTH;
            default -> RANGE_PREVIOUS_DAY;
        };
    }

    private static boolean matches(ExtendedModel report, LocalDate date) {
        if (MONTHLY.equals(frequency(report))) {
            int day = Math.max(1, Math.min(report.getInteger(KEY_MONTH_DAY, 1), date.lengthOfMonth()));
            return date.getDayOfMonth() == day;
        }
        return days(report).contains(date.getDayOfWeek());
    }

    /** Último envío previsto que no sea posterior a {@code now}, o null si no hay en los últimos dos meses. */
    public static ZonedDateTime lastSlot(ExtendedModel report, ZonedDateTime now) {
        LocalTime time = time(report);
        for (int i = 0; i <= SEARCH_DAYS; i++) {
            LocalDate date = now.toLocalDate().minusDays(i);
            ZonedDateTime slot = date.atTime(time).atZone(now.getZone());
            if (matches(report, date) && !slot.isAfter(now)) {
                return slot;
            }
        }
        return null;
    }

    /** Próximo envío previsto posterior a {@code now}, o null si no hay en los próximos dos meses. */
    public static ZonedDateTime nextSlot(ExtendedModel report, ZonedDateTime now) {
        LocalTime time = time(report);
        for (int i = 0; i <= SEARCH_DAYS; i++) {
            LocalDate date = now.toLocalDate().plusDays(i);
            ZonedDateTime slot = date.atTime(time).atZone(now.getZone());
            if (matches(report, date) && slot.isAfter(now)) {
                return slot;
            }
        }
        return null;
    }

    /** Periodo que cubre el reporte enviado en {@code slot}: [desde, hasta]. */
    public static ZonedDateTime[] period(ExtendedModel report, ZonedDateTime slot) {
        ZonedDateTime today = slot.toLocalDate().atStartOfDay(slot.getZone());
        return switch (range(report)) {
            case RANGE_TODAY -> new ZonedDateTime[] {today, slot};
            case RANGE_LAST_7_DAYS -> new ZonedDateTime[] {today.minusDays(7), endBefore(today)};
            case RANGE_PREVIOUS_WEEK -> {
                ZonedDateTime monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                yield new ZonedDateTime[] {monday.minusWeeks(1), endBefore(monday)};
            }
            case RANGE_PREVIOUS_MONTH -> {
                ZonedDateTime first = today.withDayOfMonth(1);
                yield new ZonedDateTime[] {first.minusMonths(1), endBefore(first)};
            }
            default -> new ZonedDateTime[] {today.minusDays(1), endBefore(today)};
        };
    }

    private static ZonedDateTime endBefore(ZonedDateTime start) {
        return start.minusSeconds(1);
    }

}
