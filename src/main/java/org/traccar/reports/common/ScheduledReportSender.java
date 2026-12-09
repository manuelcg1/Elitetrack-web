package org.traccar.reports.common;

import com.google.inject.Injector;
import jakarta.activation.DataHandler;
import jakarta.inject.Inject;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeBodyPart;
import jakarta.mail.util.ByteArrayDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.database.LocaleManager;
import org.traccar.helper.LogAction;
import org.traccar.helper.UnitsConverter;
import org.traccar.helper.model.DeviceUtil;
import org.traccar.helper.model.PositionUtil;
import org.traccar.helper.model.UserUtil;
import org.traccar.mail.MailManager;
import org.traccar.model.Device;
import org.traccar.model.Event;
import org.traccar.model.Geofence;
import org.traccar.model.Group;
import org.traccar.model.Position;
import org.traccar.model.Report;
import org.traccar.model.ReportDelivery;
import org.traccar.model.Server;
import org.traccar.model.User;
import org.traccar.notification.TextTemplateFormatter;
import org.traccar.reports.CombinedReportProvider;
import org.traccar.reports.EventsReportProvider;
import org.traccar.reports.GeofenceReportProvider;
import org.traccar.reports.RouteReportProvider;
import org.traccar.reports.StopsReportProvider;
import org.traccar.reports.SummaryReportProvider;
import org.traccar.reports.TripsReportProvider;
import org.traccar.reports.model.CombinedReportItem;
import org.traccar.reports.model.GeofenceReportItem;
import org.traccar.reports.model.StopReportItem;
import org.traccar.reports.model.SummaryReportItem;
import org.traccar.reports.model.TripReportItem;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TimeZone;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Genera y envía un reporte programado: arma el Excel con los permisos de quien lo creó, manda un correo
 * a cada destinatario (usuarios y correos externos) y guarda el resultado en el historial.
 */
public class ScheduledReportSender {

    private static final Logger LOGGER = LoggerFactory.getLogger(ScheduledReportSender.class);

    public static final String KEY_OWNER = "ownerId";
    public static final String KEY_LAST_RUN = "lastRun";
    public static final String KEY_DISABLED = "disabled";
    public static final String KEY_DEVICES = "deviceIds";
    public static final String KEY_GROUPS = "groupIds";
    public static final String KEY_USERS = "userIds";
    public static final String KEY_EMAILS = "emails";
    public static final String KEY_FORMATS = "formats";
    public static final String KEY_TYPES = "types";
    public static final String KEY_ALARMS = "alarms";
    public static final String KEY_DAILY = "daily";

    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    private static final int MAX_ERROR = 500;

    public static final Map<String, String> TYPE_LABELS = Map.of(
            "events", "Eventos",
            "route", "Posiciones",
            "trips", "Viajes",
            "stops", "Paradas",
            "summary", "Resumen",
            "geofences", "Geo-Zonas",
            "combined", "Combinado",
            "latest", "Última posición");

    private final Storage storage;
    private final Injector injector;
    private final MailManager mailManager;
    private final TextTemplateFormatter textTemplateFormatter;
    private final LocaleManager localeManager;
    private final LogAction actionLogger;

    @Inject
    public ScheduledReportSender(
            Storage storage, Injector injector, MailManager mailManager,
            TextTemplateFormatter textTemplateFormatter, LocaleManager localeManager, LogAction actionLogger) {
        this.storage = storage;
        this.injector = injector;
        this.mailManager = mailManager;
        this.textTemplateFormatter = textTemplateFormatter;
        this.localeManager = localeManager;
        this.actionLogger = actionLogger;
    }

    public static List<Long> ids(Report report, String key) {
        String value = report.getString(key);
        if (value == null || value.isBlank()) {
            return List.of();
        }
        return Arrays.stream(value.split(","))
                .map(String::trim)
                .filter(item -> item.matches("\\d+"))
                .map(Long::parseLong)
                .distinct()
                .toList();
    }

    public static List<String> values(Report report, String key) {
        String value = report.getString(key);
        if (value == null || value.isBlank()) {
            return List.of();
        }
        return Arrays.stream(value.split(",")).map(String::trim).filter(item -> !item.isEmpty()).toList();
    }

    public static boolean isEmail(String value) {
        return value != null && value.length() <= 128 && EMAIL.matcher(value).matches();
    }

    /** Dueño del reporte: el que lo creó o, en los antiguos, el primer usuario vinculado. */
    public User owner(Report report) throws StorageException {
        long ownerId = report.getLong(KEY_OWNER);
        if (ownerId > 0) {
            User owner = storage.getObject(User.class, new Request(
                    new Columns.All(), new Condition.Equals("id", ownerId)));
            if (owner != null) {
                return owner;
            }
        }
        return storage.getObjects(User.class, new Request(
                new Columns.All(), new Condition.Permission(User.class, Report.class, report.getId())))
                .stream().findFirst().orElse(null);
    }

    /**
     * Envía el reporte. {@code slot} es el momento del envío (programado o "ahora"); con {@code onlyTo}
     * se manda solo a ese usuario (prueba) y no se guarda en el historial.
     */
    public ReportDelivery sendAt(Report report, Date slot, User onlyTo) throws StorageException {
        ReportDelivery delivery = new ReportDelivery();
        delivery.setReportId(report.getId());
        delivery.setTime(new Date());

        User owner = onlyTo != null ? onlyTo : owner(report);
        if (owner == null) {
            delivery.setStatus(ReportDelivery.STATUS_FAILED);
            delivery.setError("Sin usuario dueño");
            return save(delivery, onlyTo == null);
        }
        Server server = storage.getObject(Server.class, new Request(new Columns.All()));
        TimeZone timeZone = UserUtil.getTimezone(server, owner);
        ZonedDateTime[] period = ReportSchedule.period(report, slot.toInstant().atZone(timeZone.toZoneId()));
        return send(report, Date.from(period[0].toInstant()), Date.from(period[1].toInstant()), onlyTo);
    }

    /** Envía el reporte con un periodo ya definido (los antiguos con calendario usan el del evento). */
    public ReportDelivery send(Report report, Date from, Date to, User onlyTo) throws StorageException {
        ReportDelivery delivery = new ReportDelivery();
        delivery.setReportId(report.getId());
        delivery.setTime(new Date());

        User owner = onlyTo != null ? onlyTo : owner(report);
        if (owner == null) {
            delivery.setStatus(ReportDelivery.STATUS_FAILED);
            delivery.setError("Sin usuario dueño");
            return save(delivery, onlyTo == null);
        }
        Server server = storage.getObject(Server.class, new Request(new Columns.All()));
        TimeZone timeZone = UserUtil.getTimezone(server, owner);
        String language = UserUtil.getLanguage(server, owner);
        delivery.setFromTime(from);
        delivery.setToTime(to);

        List<Long> deviceIds = ids(report, KEY_DEVICES);
        List<Long> groupIds = ids(report, KEY_GROUPS);
        if (!ReportSchedule.isCustom(report)) {
            deviceIds = linked(Device.class, report.getId());
            groupIds = linked(Group.class, report.getId());
        }

        List<User> recipients = onlyTo != null ? List.of(onlyTo) : recipients(report, owner, server);
        delivery.setRecipients(recipients.size());
        if (recipients.isEmpty()) {
            delivery.setStatus(ReportDelivery.STATUS_FAILED);
            delivery.setError("Sin destinatarios con correo");
            return save(delivery, onlyTo == null);
        }

        List<String> formats = values(report, KEY_FORMATS);
        boolean attach = formats.isEmpty() ? ReportSchedule.isCustom(report) : formats.contains("xlsx");
        boolean link = formats.isEmpty() || formats.contains("link");

        String type = report.getType();
        String typeLabel = TYPE_LABELS.getOrDefault(type, type);
        String devicesText = devicesText(owner.getId(), deviceIds, groupIds);

        byte[] excel = null;
        int rows = 0;
        if (attach) {
            try {
                ReportSheet sheet = build(report, owner.getId(), language, timeZone, deviceIds, groupIds, from, to);
                rows = sheet.size();
                excel = sheet.toBytes();
            } catch (Exception e) {
                LOGGER.warn("Scheduled report generation failed", e);
                delivery.setStatus(ReportDelivery.STATUS_FAILED);
                delivery.setError(abbreviate("No se pudo generar el reporte: " + e.getMessage()));
                return save(delivery, onlyTo == null);
            }
        }

        String fileName = String.format("%s-%s.xlsx",
                typeLabel.toLowerCase().replace(' ', '-').replace("ú", "u"),
                from.toInstant().atZone(timeZone.toZoneId()).toLocalDate());
        String url = link ? url(report, deviceIds, groupIds, from, to) : null;

        int failed = 0;
        String firstError = null;
        for (User recipient : recipients) {
            try {
                var context = textTemplateFormatter.prepareContext(server, recipient);
                context.put("reportName", report.getDescription());
                context.put("reportType", typeLabel);
                context.put("reportFrom", from);
                context.put("reportTo", to);
                context.put("reportDevices", devicesText);
                context.put("reportUrl", url);
                context.put("reportFile", excel != null ? fileName : null);
                context.put("reportRows", rows);
                context.put("ownerName", owner.getName());
                var message = textTemplateFormatter.formatMessage(context, "scheduledReport", false);
                MimeBodyPart attachment = null;
                if (excel != null) {
                    attachment = new MimeBodyPart();
                    attachment.setFileName(fileName);
                    attachment.setDataHandler(new DataHandler(new ByteArrayDataSource(
                            excel, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")));
                }
                mailManager.sendMessage(recipient, false, message.subject(), message.body(), attachment);
            } catch (MessagingException | RuntimeException e) {
                failed += 1;
                if (firstError == null) {
                    firstError = recipient.getEmail() + ": " + e.getMessage();
                }
                LOGGER.warn("Scheduled report email failed", e);
            }
        }

        if (failed == 0) {
            delivery.setStatus(ReportDelivery.STATUS_OK);
        } else {
            delivery.setStatus(failed < recipients.size()
                    ? ReportDelivery.STATUS_PARTIAL : ReportDelivery.STATUS_FAILED);
            delivery.setError(abbreviate(firstError));
        }
        if (onlyTo == null) {
            actionLogger.report(null, owner.getId(), true, type, from, to, deviceIds, groupIds);
        }
        return save(delivery, onlyTo == null);
    }

    private ReportDelivery save(ReportDelivery delivery, boolean store) throws StorageException {
        if (store && delivery.getReportId() > 0) {
            delivery.setId(storage.addObject(delivery, new Request(new Columns.Exclude("id"))));
        }
        return delivery;
    }

    private static String abbreviate(String value) {
        return value != null && value.length() > MAX_ERROR ? value.substring(0, MAX_ERROR) : value;
    }

    private <T extends org.traccar.model.BaseModel> List<Long> linked(Class<T> clazz, long reportId)
            throws StorageException {
        return storage.getObjects(clazz, new Request(
                new Columns.Include("id"), new Condition.Permission(clazz, Report.class, reportId)))
                .stream().map(org.traccar.model.BaseModel::getId).toList();
    }

    private List<User> recipients(Report report, User owner, Server server) throws StorageException {
        Map<String, User> result = new LinkedHashMap<>();
        Collection<User> users;
        if (ReportSchedule.isCustom(report)) {
            users = new ArrayList<>();
            for (long id : ids(report, KEY_USERS)) {
                User user = storage.getObject(User.class, new Request(
                        new Columns.All(), new Condition.Equals("id", id)));
                if (user != null) {
                    users.add(user);
                }
            }
        } else {
            users = storage.getObjects(User.class, new Request(
                    new Columns.All(), new Condition.Permission(User.class, Report.class, report.getId())));
        }
        for (User user : users) {
            if (!user.getDisabled() && isEmail(user.getEmail())) {
                result.putIfAbsent(user.getEmail().toLowerCase(), user);
            }
        }
        for (String email : values(report, KEY_EMAILS)) {
            if (isEmail(email) && !result.containsKey(email.toLowerCase())) {
                // Destinatario externo: hereda idioma y zona horaria de quien creó el reporte.
                User external = new User();
                external.setEmail(email);
                external.setName(email);
                external.set("language", UserUtil.getLanguage(server, owner));
                external.set("timezone", UserUtil.getTimezone(server, owner).getID());
                result.put(email.toLowerCase(), external);
            }
        }
        return new ArrayList<>(result.values());
    }

    private String devicesText(long userId, List<Long> deviceIds, List<Long> groupIds) throws StorageException {
        List<String> names = new ArrayList<>();
        for (long groupId : groupIds) {
            Group group = storage.getObject(Group.class, new Request(
                    new Columns.All(), new Condition.Equals("id", groupId)));
            if (group != null) {
                names.add(group.getName());
            }
        }
        for (long deviceId : deviceIds) {
            Device device = storage.getObject(Device.class, new Request(
                    new Columns.Include("id", "name"), new Condition.Equals("id", deviceId)));
            if (device != null) {
                names.add(device.getName());
            }
        }
        if (names.isEmpty()) {
            return "Todos los vehículos";
        }
        String text = String.join(", ", names.subList(0, Math.min(names.size(), 6)));
        return names.size() > 6 ? text + " y " + (names.size() - 6) + " más" : text;
    }

    private String url(Report report, List<Long> deviceIds, List<Long> groupIds, Date from, Date to) {
        StringBuilder url = new StringBuilder("/reports/").append(report.getType()).append('?');
        deviceIds.forEach(id -> url.append("deviceId=").append(id).append('&'));
        groupIds.forEach(id -> url.append("groupId=").append(id).append('&'));
        if ("events".equals(report.getType())) {
            values(report, KEY_TYPES).forEach(type -> url.append("eventType=").append(encode(type)).append('&'));
            values(report, KEY_ALARMS).forEach(alarm -> url.append("alarmType=").append(encode(alarm)).append('&'));
        }
        if (report.getBoolean(KEY_DAILY)) {
            url.append("daily=true&");
        }
        if ("latest".equals(report.getType())) {
            url.setLength(url.length() - 1);
            return url.toString();
        }
        url.append("from=").append(encode(from.toInstant().toString()));
        url.append("&to=").append(encode(to.toInstant().toString()));
        return url.toString();
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private static double kph(double knots) {
        return Math.round(UnitsConverter.kphFromKnots(knots) * 10) / 10.0;
    }

    private static double km(double meters) {
        return Math.round(meters / 10) / 100.0;
    }

    private static String duration(long millis) {
        long minutes = Math.max(0, millis) / 60000;
        return String.format("%d:%02d", minutes / 60, minutes % 60);
    }

    private String label(String language, String prefix, String key) {
        if (key == null || key.isEmpty()) {
            return "";
        }
        String text = localeManager.getString(
                language, prefix + Character.toUpperCase(key.charAt(0)) + key.substring(1));
        return text != null ? text : key;
    }

    private static String address(Position position) {
        if (position == null) {
            return "";
        }
        if (position.getAddress() != null) {
            return position.getAddress();
        }
        return String.format("%.6f, %.6f", position.getLatitude(), position.getLongitude());
    }

    ReportSheet build(
            Report report, long userId, String language, TimeZone timeZone,
            List<Long> deviceIds, List<Long> groupIds, Date from, Date to) throws Exception {
        ReportSheet sheet = new ReportSheet(timeZone);
        Map<Long, String> names = DeviceUtil.getAccessibleDevices(storage, userId, deviceIds, groupIds).stream()
                .collect(Collectors.toMap(Device::getId, Device::getName, (a, b) -> a, HashMap::new));
        switch (report.getType()) {
            case "events" -> eventRows(sheet, language, names, injector.getInstance(EventsReportProvider.class)
                    .getObjects(userId, deviceIds, groupIds, values(report, KEY_TYPES),
                            values(report, KEY_ALARMS), from, to).toList());
            case "route" -> positionRows(sheet, names, injector.getInstance(RouteReportProvider.class)
                    .getObjects(userId, deviceIds, groupIds, from, to));
            case "trips" -> {
                var rows = sheet.table("Viajes", "Vehículo", "Inicio", "Fin", "Origen", "Destino",
                        "Distancia (km)", "Duración", "Vel. promedio (km/h)", "Vel. máxima (km/h)", "Conductor");
                for (TripReportItem item : injector.getInstance(TripsReportProvider.class)
                        .getObjects(userId, deviceIds, groupIds, from, to)) {
                    rows.add(Arrays.asList(item.getDeviceName(), item.getStartTime(), item.getEndTime(),
                            item.getStartAddress(), item.getEndAddress(), km(item.getDistance()),
                            duration(item.getDuration()), kph(item.getAverageSpeed()), kph(item.getMaxSpeed()),
                            item.getDriverName()));
                }
            }
            case "stops" -> {
                var rows = sheet.table("Paradas", "Vehículo", "Inicio", "Fin", "Duración", "Dirección",
                        "Horas de motor");
                for (StopReportItem item : injector.getInstance(StopsReportProvider.class)
                        .getObjects(userId, deviceIds, groupIds, from, to)) {
                    String place = item.getAddress() != null ? item.getAddress()
                            : String.format("%.6f, %.6f", item.getLatitude(), item.getLongitude());
                    rows.add(Arrays.asList(item.getDeviceName(), item.getStartTime(), item.getEndTime(),
                            duration(item.getDuration()), place, duration(item.getEngineHours())));
                }
            }
            case "summary" -> {
                boolean daily = report.getBoolean(KEY_DAILY);
                var rows = sheet.table("Resumen", "Vehículo", "Desde", "Hasta", "Distancia (km)",
                        "Vel. promedio (km/h)", "Vel. máxima (km/h)", "Horas de motor", "Combustible (l)");
                for (SummaryReportItem item : injector.getInstance(SummaryReportProvider.class)
                        .getObjects(userId, deviceIds, groupIds, from, to, daily)) {
                    rows.add(Arrays.asList(item.getDeviceName(), item.getStartTime(), item.getEndTime(),
                            km(item.getDistance()), kph(item.getAverageSpeed()), kph(item.getMaxSpeed()),
                            duration(item.getEngineHours()), Math.round(item.getSpentFuel() * 100) / 100.0));
                }
            }
            case "geofences" -> {
                var rows = sheet.table("Geo-Zonas", "Vehículo", "Geo-Zona", "Entrada", "Salida", "Duración");
                for (GeofenceReportItem item : injector.getInstance(GeofenceReportProvider.class)
                        .getObjects(userId, deviceIds, groupIds, List.of(), from, to)) {
                    long millis = item.getStartTime() != null && item.getEndTime() != null
                            ? item.getEndTime().getTime() - item.getStartTime().getTime() : 0;
                    rows.add(Arrays.asList(item.getDeviceName(), item.getGeofenceName(),
                            item.getOpenStart() ? null : item.getStartTime(),
                            item.getOpenEnd() ? null : item.getEndTime(), duration(millis)));
                }
            }
            case "combined" -> {
                List<Event> events = new ArrayList<>();
                List<Position> positions = new ArrayList<>();
                for (CombinedReportItem item : injector.getInstance(CombinedReportProvider.class)
                        .getObjects(userId, deviceIds, groupIds, from, to)) {
                    events.addAll(item.getEvents());
                    positions.addAll(item.getPositions());
                }
                eventRows(sheet, language, names, events);
                positionRows(sheet, names, positions);
            }
            case "latest" -> {
                var rows = sheet.table("Última posición", "Vehículo", "Fecha y hora", "Movimiento",
                        "Velocidad (km/h)", "Dirección", "Latitud", "Longitud");
                for (Position position : PositionUtil.getLatestPositions(storage, userId)) {
                    if (names.containsKey(position.getDeviceId())) {
                        rows.add(Arrays.asList(names.get(position.getDeviceId()), position.getFixTime(),
                                position.getBoolean(Position.KEY_MOTION) ? "En movimiento" : "Detenido",
                                kph(position.getSpeed()), address(position),
                                position.getLatitude(), position.getLongitude()));
                    }
                }
            }
            default -> throw new IllegalArgumentException("Tipo de reporte no soportado: " + report.getType());
        }
        return sheet;
    }

    private void eventRows(ReportSheet sheet, String language, Map<Long, String> names, List<Event> events)
            throws StorageException {
        Map<Long, String> geofences = new HashMap<>();
        var rows = sheet.table("Eventos", "Vehículo", "Fecha y hora", "Evento", "Geocerca");
        for (Event event : events) {
            String text = Event.TYPE_ALARM.equals(event.getType())
                    ? label(language, "alarm", event.getString(Position.KEY_ALARM))
                    : label(language, "event", event.getType());
            String geofence = null;
            if (event.getGeofenceId() > 0) {
                geofence = geofences.get(event.getGeofenceId());
                if (geofence == null) {
                    Geofence item = storage.getObject(Geofence.class, new Request(
                            new Columns.Include("id", "name"), new Condition.Equals("id", event.getGeofenceId())));
                    geofence = item != null ? item.getName() : "";
                    geofences.put(event.getGeofenceId(), geofence);
                }
            }
            rows.add(Arrays.asList(names.getOrDefault(event.getDeviceId(), ""), event.getEventTime(), text,
                    Objects.requireNonNullElse(geofence, "")));
        }
    }

    private void positionRows(ReportSheet sheet, Map<Long, String> names, Collection<Position> positions) {
        var rows = sheet.table("Ruta", "Vehículo", "Fecha y hora", "Velocidad (km/h)", "Dirección",
                "Latitud", "Longitud");
        for (Position position : positions) {
            rows.add(Arrays.asList(names.getOrDefault(position.getDeviceId(), ""), position.getFixTime(),
                    kph(position.getSpeed()), address(position), position.getLatitude(), position.getLongitude()));
        }
    }

}
