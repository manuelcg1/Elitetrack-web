package org.traccar.helper;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Datos legibles para el registro de auditoría: nombre, campos cambiados y foto de lo eliminado. */
public final class AuditDetails {

    private static final ObjectMapper MAPPER = new ObjectMapper()
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

    private static final String[] NAME_GETTERS = {"getName", "getDescription", "getType"};

    /** Campos internos o que cambian solos: no aportan al registro. */
    private static final Set<String> IGNORED = Set.of(
            "id", "attributes", "hashedPassword", "salt", "lastUpdate", "positionId", "status",
            "motionStreak", "motionState", "motionPositionId", "motionTime", "motionDistance",
            "overspeedState", "overspeedTime", "overspeedGeofenceId", "notificationTokens",
            "userEmail", "storageSpace", "newServer", "openIdEnabled", "openIdForce", "geocoderEnabled",
            "version", "emailEnabled", "textEnabled", "menus", "menuKeys");

    private static final Pattern SENSITIVE = Pattern.compile(
            "(?i).*(password|secret|token|totpkey|apikey|privatekey).*");

    private static final String MASK = "••••••";
    private static final int MAX_LENGTH = 120;
    private static final int MAX_SNAPSHOT = 12;

    private AuditDetails() {
    }

    public static String name(Object object) {
        if (object == null) {
            return null;
        }
        for (String getter : NAME_GETTERS) {
            try {
                Method method = object.getClass().getMethod(getter);
                Object value = method.invoke(object);
                if (value instanceof String text && !text.isBlank()) {
                    return text;
                }
            } catch (ReflectiveOperationException ignored) {
                // El modelo no tiene ese campo; se prueba el siguiente.
            }
        }
        return null;
    }

    /** Campos que cambiaron: [{field, old, new}]. */
    public static List<Map<String, String>> changes(Object before, Object after) {
        List<Map<String, String>> result = new ArrayList<>();
        if (before == null || after == null) {
            return result;
        }
        Map<String, Object> oldValues = flatten(before);
        Map<String, Object> newValues = flatten(after);
        Set<String> keys = new LinkedHashSet<>(oldValues.keySet());
        keys.addAll(newValues.keySet());
        for (String key : keys) {
            Object oldValue = oldValues.get(key);
            Object newValue = newValues.get(key);
            if (!Objects.equals(normalize(oldValue), normalize(newValue))) {
                Map<String, String> change = new LinkedHashMap<>();
                change.put("field", key);
                change.put("old", format(key, oldValue));
                change.put("new", format(key, newValue));
                result.add(change);
            }
        }
        return result;
    }

    /** Campos con valor del elemento eliminado, para poder identificarlo después. */
    public static Map<String, String> snapshot(Object object) {
        Map<String, String> result = new LinkedHashMap<>();
        if (object == null) {
            return result;
        }
        for (Map.Entry<String, Object> entry : flatten(object).entrySet()) {
            Object value = normalize(entry.getValue());
            if (value != null && !(value instanceof Boolean bool && !bool)
                    && !(value instanceof Number number && number.doubleValue() == 0)) {
                result.put(entry.getKey(), format(entry.getKey(), value));
                if (result.size() >= MAX_SNAPSHOT) {
                    break;
                }
            }
        }
        return result;
    }

    /** La columna de atributos admite 4000 caracteres: se descartan los últimos cambios si no caben. */
    public static void fit(Map<String, Object> attributes, int maxLength) {
        while (length(attributes) > maxLength) {
            if (attributes.get("changes") instanceof List<?> list && !list.isEmpty()) {
                list.remove(list.size() - 1);
                attributes.put("truncated", true);
            } else if (attributes.get("snapshot") instanceof Map<?, ?> map && !map.isEmpty()) {
                map.remove(map.keySet().stream().reduce((first, second) -> second).orElseThrow());
            } else {
                return;
            }
        }
    }

    private static int length(Map<String, Object> attributes) {
        try {
            return MAPPER.writeValueAsString(attributes).length();
        } catch (JsonProcessingException e) {
            return 0;
        }
    }

    private static Map<String, Object> flatten(Object object) {
        Map<String, Object> values = MAPPER.convertValue(object, new TypeReference<LinkedHashMap<String, Object>>() {
        });
        Map<String, Object> result = new LinkedHashMap<>();
        values.forEach((key, value) -> {
            if (!IGNORED.contains(key) && !(value instanceof Map) && !(value instanceof List)) {
                result.put(key, value);
            }
        });
        if (values.get("attributes") instanceof Map<?, ?> attributes) {
            attributes.forEach((key, value) -> {
                if (!(value instanceof Map) && !(value instanceof List)) {
                    result.put("attributes." + key, value);
                }
            });
        }
        return result;
    }

    private static Object normalize(Object value) {
        if (value instanceof String text && text.isEmpty()) {
            return null;
        }
        if (value instanceof Number number) {
            double decimal = number.doubleValue();
            // 10 y 10.0 son el mismo valor aunque lleguen con distinto tipo.
            return decimal == Math.rint(decimal) && !Double.isInfinite(decimal) ? (Object) (long) decimal : decimal;
        }
        return value;
    }

    static String format(String key, Object value) {
        if (value == null || value instanceof String text && text.isEmpty()) {
            return null;
        }
        if (SENSITIVE.matcher(key).matches()) {
            return MASK;
        }
        String text = value.toString();
        if ("area".equals(key)) {
            return describeArea(text);
        }
        return text.length() > MAX_LENGTH ? text.substring(0, MAX_LENGTH) + "…" : text;
    }

    private static final Pattern CIRCLE = Pattern.compile("CIRCLE\\s*\\(.*?,\\s*([\\d.]+)\\s*\\)");

    /** Una geometría WKT ocupa demasiado: basta con su forma y tamaño. */
    static String describeArea(String wkt) {
        String upper = wkt.trim().toUpperCase();
        Matcher circle = CIRCLE.matcher(upper);
        if (circle.find()) {
            return "circle:" + Math.round(Double.parseDouble(circle.group(1)));
        }
        int points = upper.isEmpty() ? 0 : upper.split(",").length;
        if (upper.startsWith("POLYGON")) {
            return "polygon:" + Math.max(points - 1, 0);
        }
        if (upper.startsWith("LINESTRING")) {
            return "line:" + points;
        }
        return upper.length() > MAX_LENGTH ? upper.substring(0, MAX_LENGTH) + "…" : upper;
    }

}
