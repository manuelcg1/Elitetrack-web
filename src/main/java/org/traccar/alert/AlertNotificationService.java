package org.traccar.alert;

import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.model.Alert;
import org.traccar.model.AlertEvent;
import org.traccar.model.Device;
import org.traccar.model.Geofence;
import org.traccar.model.Position;
import org.traccar.model.User;
import org.traccar.notification.NotificationMessage;
import org.traccar.notification.NotificatorManager;
import org.traccar.notificators.Notificator;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Collection;
import java.util.Date;
import java.util.Locale;
import java.util.Map;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.concurrent.ExecutorService;

@Singleton
public class AlertNotificationService {

    private static final Logger LOGGER = LoggerFactory.getLogger(AlertNotificationService.class);
    private static final ZoneId PERU_TIME_ZONE = ZoneId.of("America/Lima");
    private static final DateTimeFormatter PERU_DATE_TIME_FORMAT = DateTimeFormatter
            .ofPattern("dd/MM/yyyy hh:mm", Locale.ROOT)
            .withZone(PERU_TIME_ZONE);

    public static final String CHANNEL_PLATFORM = "platform";
    // La alerta queda en la campana del mapa (lista de eventos y alertas recientes).
    public static final String CHANNEL_BELL = "bell";
    public static final String CHANNEL_TELEGRAM = "telegram";
    public static final String CHANNEL_PUSH = "push";
    // WhatsApp tiene costo por mensaje: se envía con la plantilla aprobada (notificador "whatsapp") solo a
    // destinatarios con teléfono, y como máximo uno por vehículo y alerta cada whatsappIntervalMinutes.
    public static final String CHANNEL_WHATSAPP = "whatsapp";
    public static final String WHATSAPP_INTERVAL_ATTRIBUTE = "whatsappIntervalMinutes";
    public static final int WHATSAPP_DEFAULT_INTERVAL_MINUTES = 30;
    public static final List<Integer> WHATSAPP_INTERVALS = List.of(15, 30, 60, 120);

    // Notificadores que entregan push al celular: "traccar" envía a la app Traccar Manager y "firebase" a la
    // app EliteTrack. Ambos usan notificationTokens y cada uno borra los tokens que su servicio no reconoce,
    // así que cada usuario recibe por uno solo: "firebase" si tiene pushApp = elitetrack, si no "traccar".
    // Si el preferido no está en notificator.types se usa el otro (no hay nada que borrar en ese caso).
    public static final String PUSH_APP_ATTRIBUTE = "pushApp";
    public static final String PUSH_APP_ELITETRACK = "elitetrack";
    private static final String PUSH_NOTIFICATOR_TRACCAR = "traccar";
    private static final String PUSH_NOTIFICATOR_FIREBASE = "firebase";
    private static final String PUSH_TOKENS_ATTRIBUTE = "notificationTokens";
    private static final DateTimeFormatter PUSH_DATE_TIME_FORMAT = DateTimeFormatter
            .ofPattern("dd/MM hh:mm", Locale.ROOT)
            .withZone(PERU_TIME_ZONE);

    private final Storage storage;
    private final CacheManager cacheManager;
    private final NotificatorManager notificatorManager;
    private final ExecutorService executorService;
    private final AlertRecipientRepository alertRecipientRepository;
    private final AlertSecurity alertSecurity;

    private final Map<String, Boolean> deliveredEvents = java.util.Collections.synchronizedMap(
            new LinkedHashMap<>(128, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, Boolean> eldest) {
                    return size() > 10000;
                }
            });

    // Último WhatsApp enviado por alerta y vehículo ("alertId:deviceId" → epoch ms), para el intervalo mínimo.
    private final Map<String, Long> lastWhatsappSent = java.util.Collections.synchronizedMap(
            new LinkedHashMap<>(128, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, Long> eldest) {
                    return size() > 10000;
                }
            });

    @Inject
    public AlertNotificationService(
            Storage storage, CacheManager cacheManager, NotificatorManager notificatorManager,
            ExecutorService executorService, AlertRecipientRepository alertRecipientRepository,
            AlertSecurity alertSecurity) {
        this.storage = storage;
        this.cacheManager = cacheManager;
        this.notificatorManager = notificatorManager;
        this.executorService = executorService;
        this.alertRecipientRepository = alertRecipientRepository;
        this.alertSecurity = alertSecurity;
    }

    public boolean isChannelEnabled(Alert alert, String channel, boolean defaultValue) {
        Object notifications = alert.getAttributes().get("notifications");
        if (notifications == null) {
            return defaultValue;
        }
        if (notifications instanceof Map<?, ?> options) {
            return Boolean.TRUE.equals(options.get(channel));
        }
        if (notifications instanceof Collection<?> options) {
            return options.stream().map(String::valueOf).anyMatch(channel::equalsIgnoreCase);
        }
        String value = String.valueOf(notifications);
        return java.util.Arrays.stream(value.split(","))
                .map(String::trim)
                .anyMatch(channel::equalsIgnoreCase);
    }

    public void sendAsync(Alert alert, AlertEvent alertEvent) {
        boolean telegram = isChannelEnabled(alert, CHANNEL_TELEGRAM, false);
        boolean push = isChannelEnabled(alert, CHANNEL_PUSH, false);
        boolean whatsapp = isChannelEnabled(alert, CHANNEL_WHATSAPP, false);
        if (!telegram && !push && !whatsapp) {
            return;
        }
        try {
            executorService.execute(() -> {
                if (telegram) {
                    sendTelegram(alert, alertEvent);
                }
                if (push) {
                    sendPush(alert, alertEvent);
                }
                if (whatsapp) {
                    sendWhatsapp(alert, alertEvent);
                }
            });
        } catch (RuntimeException e) {
            LOGGER.warn("Notification task rejected for alert event {}", alertEvent.getId(), e);
        }
    }

    private void sendPush(Alert alert, AlertEvent alertEvent) {
        int sent = 0;
        int skippedNoApp = 0;
        int skippedNoPermission = 0;
        int failed = 0;
        try {
            List<Long> recipientIds = alertRecipientRepository.getUserIds(alert.getId());
            if (recipientIds.isEmpty()) {
                LOGGER.warn("Push alert {} has no recipients", alert.getId());
                return;
            }
            List<User> users = getUsers(recipientIds);

            Device device = cacheManager.getObject(Device.class, alertEvent.getDeviceId());
            if (device == null && alertEvent.getDeviceId() > 0) {
                device = storage.getObject(Device.class, new Request(
                        new Columns.All(), new Condition.Equals("id", alertEvent.getDeviceId())));
            }
            Geofence geofence = alertEvent.getGeofenceId() > 0
                    ? cacheManager.getObject(Geofence.class, alertEvent.getGeofenceId()) : null;
            if (geofence == null && alertEvent.getGeofenceId() > 0) {
                geofence = storage.getObject(Geofence.class, new Request(
                        new Columns.All(), new Condition.Equals("id", alertEvent.getGeofenceId())));
            }
            String deviceName = device != null ? device.getName() : alertEvent.getDeviceName();
            String body = buildPushBody(alertEvent, deviceName, geofence != null ? geofence.getName() : null);
            NotificationMessage message = new NotificationMessage(
                    buildPushTitle(alert, alertEvent), body, body, isPriority(alertEvent));

            Map<String, Notificator> notificators = new java.util.HashMap<>();
            for (User user : users) {
                String deliveryKey = alertEvent.getId() + ":" + user.getId() + ":" + CHANNEL_PUSH;
                synchronized (deliveredEvents) {
                    if (deliveredEvents.putIfAbsent(deliveryKey, Boolean.TRUE) != null) {
                        continue;
                    }
                }
                if (!user.hasAttribute(PUSH_TOKENS_ATTRIBUTE)
                        || user.getString(PUSH_TOKENS_ATTRIBUTE).isBlank()) {
                    skippedNoApp++;
                    continue;
                }
                try {
                    if (!alertSecurity.canAccessDevice(user.getId(), alertEvent.getDeviceId())
                            || !alertSecurity.canReadEvent(user.getId(), alertEvent)) {
                        skippedNoPermission++;
                        continue;
                    }
                    Notificator notificator = getPushNotificator(user, notificators);
                    if (notificator == null) {
                        LOGGER.warn("Push alert {} not sent: enable traccar or firebase in notificator.types",
                                alert.getId());
                        return;
                    }
                    notificator.send(user, message, null, pushPosition(alertEvent));
                    sent++;
                } catch (Exception e) {
                    failed++;
                    LOGGER.warn("Push delivery failed for alert event {} recipient {}",
                            alertEvent.getId(), user.getId(), e);
                }
            }
            failed += Math.max(0, recipientIds.size() - users.size());
            LOGGER.info("Alert {} push delivery summary: sent={}, skippedNoApp={}, "
                            + "skippedNoPermission={}, failed={}",
                    alert.getId(), sent, skippedNoApp, skippedNoPermission, failed);
        } catch (Exception e) {
            LOGGER.warn("Push delivery failed for alert event {}", alertEvent.getId(), e);
        }
    }

    /**
     * Ubicación de la alerta para el push: la app EliteTrack la abre al tocar el aviso. Solo id, vehículo y
     * coordenadas; los notificadores que no la usan la ignoran.
     */
    static Position pushPosition(AlertEvent alertEvent) {
        if (alertEvent.getPositionId() <= 0 && alertEvent.getLatitude() == 0 && alertEvent.getLongitude() == 0) {
            return null;
        }
        Position position = new Position();
        position.setId(alertEvent.getPositionId());
        position.setDeviceId(alertEvent.getDeviceId());
        position.setLatitude(alertEvent.getLatitude());
        position.setLongitude(alertEvent.getLongitude());
        return position;
    }

    static boolean usesEliteTrackApp(User user) {
        return user.hasAttribute(PUSH_APP_ATTRIBUTE)
                && PUSH_APP_ELITETRACK.equalsIgnoreCase(user.getString(PUSH_APP_ATTRIBUTE).trim());
    }

    private Notificator getPushNotificator(User user, Map<String, Notificator> notificators) {
        List<String> types = usesEliteTrackApp(user)
                ? List.of(PUSH_NOTIFICATOR_FIREBASE, PUSH_NOTIFICATOR_TRACCAR)
                : List.of(PUSH_NOTIFICATOR_TRACCAR, PUSH_NOTIFICATOR_FIREBASE);
        for (String type : types) {
            if (!notificators.containsKey(type)) {
                Notificator notificator;
                try {
                    notificator = notificatorManager.getNotificator(type);
                } catch (RuntimeException e) {
                    notificator = null; // notificador no habilitado en notificator.types
                }
                notificators.put(type, notificator);
            }
            Notificator notificator = notificators.get(type);
            if (notificator != null) {
                return notificator;
            }
        }
        return null;
    }

    private static boolean isPriority(AlertEvent alertEvent) {
        return Alert.SEVERITY_HIGH.equals(alertEvent.getSeverity())
                || Alert.SEVERITY_CRITICAL.equals(alertEvent.getSeverity());
    }

    static String buildPushTitle(Alert alert, AlertEvent alertEvent) {
        String name = alert.getName() != null && !alert.getName().isBlank()
                ? alert.getName() : getTypeLabel(alertEvent.getType());
        if (Alert.SEVERITY_CRITICAL.equals(alertEvent.getSeverity())) {
            return "🚨 " + name;
        }
        if (Alert.SEVERITY_HIGH.equals(alertEvent.getSeverity())) {
            return "⚠️ " + name;
        }
        return name;
    }

    static String buildPushBody(AlertEvent alertEvent, String deviceName, String geofenceName) {
        String vehicle = deviceName != null && !deviceName.isBlank() ? deviceName : "Vehículo";
        String type = alertEvent.getType();
        StringBuilder result = new StringBuilder();
        if (Alert.TYPE_GEOFENCE_ENTER.equals(type) && geofenceName != null) {
            result.append(vehicle).append(" ingresó a la geocerca ").append(geofenceName);
        } else if (Alert.TYPE_GEOFENCE_EXIT.equals(type) && geofenceName != null) {
            result.append(vehicle).append(" salió de la geocerca ").append(geofenceName);
        } else if (Alert.TYPE_SPEED.equals(type) && alertEvent.getValue() > 0) {
            result.append(String.format(Locale.US, "%s va a %.1f km/h", vehicle, alertEvent.getValue()));
            if (alertEvent.getThreshold() > 0) {
                result.append(String.format(Locale.US, " (límite %.0f km/h)", alertEvent.getThreshold()));
            }
        } else {
            result.append(vehicle).append(": ").append(getTypeLabel(type));
        }
        result.append('\n');
        if (alertEvent.getEventTime() != null) {
            int hour = alertEvent.getEventTime().toInstant().atZone(PERU_TIME_ZONE).getHour();
            result.append(PUSH_DATE_TIME_FORMAT.format(alertEvent.getEventTime().toInstant()))
                    .append(hour < 12 ? " a. m." : " p. m.").append(" · ");
        }
        result.append("Severidad ").append(getSeverityLabel(alertEvent.getSeverity()));
        return result.toString();
    }

    static String getSeverityLabel(String severity) {
        if (severity == null) {
            return "media";
        }
        return switch (severity) {
            case Alert.SEVERITY_LOW -> "baja";
            case Alert.SEVERITY_HIGH -> "alta";
            case Alert.SEVERITY_CRITICAL -> "crítica";
            default -> "media";
        };
    }

    private void sendTelegram(Alert alert, AlertEvent alertEvent) {
        int sent = 0;
        int skippedNoChat = 0;
        int skippedNoPermission = 0;
        int failed = 0;
        try {
            List<Long> recipientIds = alertRecipientRepository.getUserIds(alert.getId());
            if (recipientIds.isEmpty()) {
                LOGGER.warn("Telegram alert {} has no recipients", alert.getId());
                return;
            }
            List<User> users = getUsers(recipientIds);

            Device device = cacheManager.getObject(Device.class, alertEvent.getDeviceId());
            if (device == null) {
                device = storage.getObject(Device.class, new Request(
                        new Columns.All(), new Condition.Equals("id", alertEvent.getDeviceId())));
            }
            Position position = getPosition(alertEvent);
            Geofence geofence = alertEvent.getGeofenceId() > 0
                    ? cacheManager.getObject(Geofence.class, alertEvent.getGeofenceId()) : null;
            if (geofence == null && alertEvent.getGeofenceId() > 0) {
                geofence = storage.getObject(Geofence.class, new Request(
                        new Columns.All(), new Condition.Equals("id", alertEvent.getGeofenceId())));
            }

            String subject = escape(alert.getName() != null ? alert.getName() : "Alerta EliteTrack");
            String message = buildMessage(alert, alertEvent, device, geofence, position);
            boolean priority = Alert.SEVERITY_HIGH.equals(alertEvent.getSeverity())
                    || Alert.SEVERITY_CRITICAL.equals(alertEvent.getSeverity());
            NotificationMessage notificationMessage = new NotificationMessage(subject, message, message, priority);
            Notificator notificator = null;
            for (User user : users) {
                String deliveryKey = alertEvent.getId() + ":" + user.getId() + ":" + CHANNEL_TELEGRAM;
                synchronized (deliveredEvents) {
                    if (deliveredEvents.putIfAbsent(deliveryKey, Boolean.TRUE) != null) {
                        continue;
                    }
                }
                if (!user.hasAttribute("telegramChatId") || user.getString("telegramChatId").isBlank()) {
                    skippedNoChat++;
                    continue;
                }
                try {
                    if (!alertSecurity.canAccessDevice(user.getId(), alertEvent.getDeviceId())
                            || !alertSecurity.canReadEvent(user.getId(), alertEvent)) {
                        skippedNoPermission++;
                        continue;
                    }
                    if (notificator == null) {
                        notificator = notificatorManager.getNotificator(CHANNEL_TELEGRAM);
                    }
                    notificator.send(user, notificationMessage, null, position);
                    sent++;
                } catch (Exception e) {
                    failed++;
                    LOGGER.warn("Telegram delivery failed for alert event {} recipient {}",
                            alertEvent.getId(), user.getId(), e);
                }
            }
            int missingUsers = recipientIds.size() - users.size();
            failed += Math.max(0, missingUsers);
            LOGGER.info("Alert {} Telegram delivery summary: sent={}, skippedNoChat={}, "
                            + "skippedNoPermission={}, failed={}",
                    alert.getId(), sent, skippedNoChat, skippedNoPermission, failed);
        } catch (Exception e) {
            LOGGER.warn("Telegram delivery failed for alert event {}", alertEvent.getId(), e);
        }
    }

    private void sendWhatsapp(Alert alert, AlertEvent alertEvent) {
        int sent = 0;
        int skippedNoPhone = 0;
        int skippedNoPermission = 0;
        int failed = 0;
        try {
            List<Long> recipientIds = alertRecipientRepository.getUserIds(alert.getId());
            if (recipientIds.isEmpty()) {
                LOGGER.warn("WhatsApp alert {} has no recipients", alert.getId());
                return;
            }
            List<User> users = getUsers(recipientIds);

            List<User> targets = new java.util.ArrayList<>();
            for (User user : users) {
                if (!hasWhatsappPhone(user)) {
                    skippedNoPhone++;
                    continue;
                }
                if (!alertSecurity.canAccessDevice(user.getId(), alertEvent.getDeviceId())
                        || !alertSecurity.canReadEvent(user.getId(), alertEvent)) {
                    skippedNoPermission++;
                    continue;
                }
                targets.add(user);
            }
            if (targets.isEmpty()) {
                LOGGER.info("Alert {} WhatsApp not sent: skippedNoPhone={}, skippedNoPermission={}",
                        alert.getId(), skippedNoPhone, skippedNoPermission);
                return;
            }
            int interval = getWhatsappIntervalMinutes(alert);
            if (!acquireWhatsappSlot(alert.getId(), alertEvent.getDeviceId(), interval, System.currentTimeMillis())) {
                LOGGER.info("Alert {} WhatsApp skipped for device {}: already sent in the last {} min",
                        alert.getId(), alertEvent.getDeviceId(), interval);
                return;
            }

            Notificator notificator;
            try {
                notificator = notificatorManager.getNotificator(CHANNEL_WHATSAPP);
            } catch (RuntimeException e) {
                LOGGER.warn("WhatsApp alert {} not sent: enable whatsapp in notificator.types", alert.getId());
                return;
            }

            Device device = cacheManager.getObject(Device.class, alertEvent.getDeviceId());
            if (device == null && alertEvent.getDeviceId() > 0) {
                device = storage.getObject(Device.class, new Request(
                        new Columns.All(), new Condition.Equals("id", alertEvent.getDeviceId())));
            }
            Geofence geofence = alertEvent.getGeofenceId() > 0
                    ? cacheManager.getObject(Geofence.class, alertEvent.getGeofenceId()) : null;
            if (geofence == null && alertEvent.getGeofenceId() > 0) {
                geofence = storage.getObject(Geofence.class, new Request(
                        new Columns.All(), new Condition.Equals("id", alertEvent.getGeofenceId())));
            }
            String deviceName = device != null ? device.getName() : alertEvent.getDeviceName();
            String text = buildWhatsappText(
                    alert, alertEvent, deviceName, geofence != null ? geofence.getName() : null);
            NotificationMessage message = new NotificationMessage(
                    buildPushTitle(alert, alertEvent), text, text, isPriority(alertEvent));

            for (User user : targets) {
                String deliveryKey = alertEvent.getId() + ":" + user.getId() + ":" + CHANNEL_WHATSAPP;
                synchronized (deliveredEvents) {
                    if (deliveredEvents.putIfAbsent(deliveryKey, Boolean.TRUE) != null) {
                        continue;
                    }
                }
                try {
                    notificator.send(user, message, null, null);
                    sent++;
                } catch (Exception e) {
                    failed++;
                    LOGGER.warn("WhatsApp delivery failed for alert event {} recipient {}",
                            alertEvent.getId(), user.getId(), e);
                }
            }
            failed += Math.max(0, recipientIds.size() - users.size());
            LOGGER.info("Alert {} WhatsApp delivery summary: sent={}, skippedNoPhone={}, "
                            + "skippedNoPermission={}, failed={}",
                    alert.getId(), sent, skippedNoPhone, skippedNoPermission, failed);
        } catch (Exception e) {
            LOGGER.warn("WhatsApp delivery failed for alert event {}", alertEvent.getId(), e);
        }
    }

    public static boolean hasWhatsappPhone(User user) {
        String phone = user.getPhone();
        return phone != null && phone.replaceAll("[^0-9]", "").length() >= 8;
    }

    static int getWhatsappIntervalMinutes(Alert alert) {
        Object value = alert.getAttributes().get(WHATSAPP_INTERVAL_ATTRIBUTE);
        if (value != null) {
            try {
                int minutes = (int) Double.parseDouble(String.valueOf(value).trim());
                if (WHATSAPP_INTERVALS.contains(minutes)) {
                    return minutes;
                }
            } catch (NumberFormatException e) {
                // valor inválido: se usa el intervalo por defecto
            }
        }
        return WHATSAPP_DEFAULT_INTERVAL_MINUTES;
    }

    /** Reserva el envío de WhatsApp de esta alerta y vehículo si pasó el intervalo desde el último. */
    boolean acquireWhatsappSlot(long alertId, long deviceId, int intervalMinutes, long now) {
        String key = alertId + ":" + deviceId;
        synchronized (lastWhatsappSent) {
            Long last = lastWhatsappSent.get(key);
            if (last != null && now - last < intervalMinutes * 60_000L) {
                return false;
            }
            lastWhatsappSent.put(key, now);
            return true;
        }
    }

    /**
     * Texto de la variable {{1}} de la plantilla: una sola línea (Meta no acepta saltos de línea en las
     * variables), con lo que pasó, la severidad, la hora de Perú y el enlace al mapa.
     */
    static String buildWhatsappText(Alert alert, AlertEvent alertEvent, String deviceName, String geofenceName) {
        String vehicle = deviceName != null && !deviceName.isBlank() ? deviceName : "Vehículo";
        String type = alertEvent.getType();
        String typeLabel = getTypeLabel(type);
        String name = alert.getName() != null && !alert.getName().isBlank() ? alert.getName().strip() : typeLabel;
        String detail;
        if (Alert.TYPE_GEOFENCE_ENTER.equals(type) && geofenceName != null) {
            detail = vehicle + " ingresó a la geocerca " + geofenceName;
        } else if (Alert.TYPE_GEOFENCE_EXIT.equals(type) && geofenceName != null) {
            detail = vehicle + " salió de la geocerca " + geofenceName;
        } else if (Alert.TYPE_SPEED.equals(type) && alertEvent.getValue() > 0) {
            detail = String.format(Locale.US, "%s va a %.1f km/h", vehicle, alertEvent.getValue());
            if (alertEvent.getThreshold() > 0) {
                detail += String.format(Locale.US, " (límite %.0f km/h)", alertEvent.getThreshold());
            }
        } else {
            detail = name.equalsIgnoreCase(typeLabel) ? vehicle : vehicle + ": " + typeLabel;
        }
        List<String> parts = new java.util.ArrayList<>();
        parts.add(name);
        parts.add(detail);
        parts.add("Severidad " + getSeverityLabel(alertEvent.getSeverity()));
        if (alertEvent.getEventTime() != null) {
            parts.add(formatPeruDateTime(alertEvent.getEventTime()));
        }
        if (alertEvent.getLatitude() != 0 || alertEvent.getLongitude() != 0) {
            parts.add(String.format(Locale.US, "Mapa: https://maps.google.com/?q=%.6f,%.6f",
                    alertEvent.getLatitude(), alertEvent.getLongitude()));
        }
        return String.join(" · ", parts).replaceAll("\\s+", " ");
    }

    private List<User> getUsers(List<Long> userIds) throws StorageException {
        Condition condition = null;
        for (long userId : new java.util.LinkedHashSet<>(userIds)) {
            Condition next = new Condition.Equals("id", userId);
            condition = condition == null ? next : new Condition.Or(condition, next);
        }
        return condition != null
                ? storage.getObjects(User.class, new Request(new Columns.All(), condition)).stream()
                        .filter(user -> !user.getDisabled())
                        .filter(user -> user.getExpirationTime() == null
                                || user.getExpirationTime().after(new java.util.Date()))
                        .toList()
                : List.of();
    }

    private Position getPosition(AlertEvent alertEvent) throws StorageException {
        Position position = null;
        if (alertEvent.getPositionId() > 0) {
            position = storage.getObject(Position.class, new Request(
                    new Columns.All(), new Condition.Equals("id", alertEvent.getPositionId())));
        }
        return position != null ? position : cacheManager.getPosition(alertEvent.getDeviceId());
    }

    private String buildMessage(
            Alert alert, AlertEvent alertEvent, Device device, Geofence geofence, Position position) {
        String deviceName = device != null ? device.getName() : alertEvent.getDeviceName();
        StringBuilder result = new StringBuilder();
        if (Alert.TYPE_GEOFENCE_ENTER.equals(alertEvent.getType()) && geofence != null) {
            result.append("Vehículo ").append(escape(deviceName)).append(" ingresó a la geocerca ")
                    .append(escape(geofence.getName()));
        } else if (Alert.TYPE_GEOFENCE_EXIT.equals(alertEvent.getType()) && geofence != null) {
            result.append("Vehículo ").append(escape(deviceName)).append(" salió de la geocerca ")
                    .append(escape(geofence.getName()));
        } else {
            result.append("Vehículo: ").append(escape(deviceName));
        }
        result.append("\nTipo: ").append(escape(getTypeLabel(alertEvent.getType())));
        result.append("\nSeveridad: ").append(escape(alertEvent.getSeverity()));
        if (alertEvent.getEventTime() != null) {
            result.append("\nFecha: ").append(formatPeruDateTime(alertEvent.getEventTime()));
        }
        if (alertEvent.getMessage() != null && !alertEvent.getMessage().isBlank()) {
            result.append("\nMensaje: ").append(escape(alertEvent.getMessage()));
        }
        if (geofence != null && !Alert.TYPE_GEOFENCE_ENTER.equals(alertEvent.getType())
                && !Alert.TYPE_GEOFENCE_EXIT.equals(alertEvent.getType())) {
            result.append("\nGeocerca: ").append(escape(geofence.getName()));
        }
        if (position != null) {
            result.append(String.format(Locale.US, "\nUbicación: %.6f, %.6f",
                    position.getLatitude(), position.getLongitude()));
        }
        return result.toString();
    }

    static String formatPeruDateTime(Date date) {
        int hour = date.toInstant().atZone(PERU_TIME_ZONE).getHour();
        return PERU_DATE_TIME_FORMAT.format(date.toInstant()) + (hour < 12 ? " a. m." : " p. m.");
    }

    static String getTypeLabel(String type) {
        if (type == null) {
            return "-";
        }
        return switch (type) {
            case Alert.TYPE_SPEED -> "Exceso de velocidad";
            case Alert.TYPE_GEOFENCE_ENTER -> "Ingreso a geocerca";
            case Alert.TYPE_GEOFENCE_EXIT -> "Salida de geocerca";
            case Alert.TYPE_BATTERY_LOW, "lowBattery" -> "Batería baja";
            case Alert.TYPE_POWER_CUT -> "Energía desconectada";
            case Alert.TYPE_IGNITION_ON -> "Ignición encendida";
            case Alert.TYPE_IGNITION_OFF -> "Ignición apagada";
            case Alert.TYPE_STOPPED_TOO_LONG -> "Detenido demasiado tiempo";
            case Alert.TYPE_MOVEMENT -> "Movimiento detectado";
            case Alert.TYPE_HARSH_ACCELERATION -> "Aceleración brusca";
            case Alert.TYPE_HARSH_BRAKING -> "Frenado brusco";
            case Alert.TYPE_HARSH_CORNERING -> "Giro brusco";
            default -> type;
        };
    }

    private String escape(String value) {
        if (value == null) {
            return "-";
        }
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
}
