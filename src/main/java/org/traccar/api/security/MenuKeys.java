package org.traccar.api.security;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

public final class MenuKeys {

    public static final String VEHICLES = "vehicles";
    public static final String GEOFENCES = "geofences";
    public static final String MAP = "map";
    public static final String REPORTS = "reports";
    public static final String SETTINGS = "settings";
    public static final String ALERTS = "alerts";
    public static final String MONITORING = "monitoring";
    public static final String ROLES = "roles";
    public static final String GESTION = "gestion";

    public static final String VIEW = "view";
    public static final String EDIT = "edit";

    /** Módulos con nivel «Ver» o «Editar». Mapa y Reportes solo se activan o desactivan. */
    public static final Set<String> LEVELED = Set.of(VEHICLES, GEOFENCES, ALERTS, MONITORING, SETTINGS, ROLES);

    private static final Map<String, String> MODULES = new LinkedHashMap<>();

    /** Pantallas de cada módulo: clave «modulo.pantalla» y nombre visible. */
    private static final Map<String, Map<String, String>> SCREENS = new LinkedHashMap<>();

    static {
        MODULES.put(MAP, "Mapa");
        MODULES.put(VEHICLES, "Vehículos");
        MODULES.put(GEOFENCES, "Geocercas");
        MODULES.put(REPORTS, "Reportes");
        MODULES.put(ALERTS, "Alertas");
        MODULES.put(MONITORING, "Monitoreo");
        MODULES.put(GESTION, "Gestión");
        MODULES.put(SETTINGS, "Ajustes");
        MODULES.put(ROLES, "Roles y permisos");

        screens(REPORTS,
                "latest", "Última posición",
                "combined", "Combinado",
                "events", "Eventos",
                "geofences", "Geocercas",
                "trips", "Viajes",
                "stops", "Paradas",
                "summary", "Resumen",
                "chart", "Gráfico",
                "replay", "Recorrido",
                "route", "Posiciones",
                "logs", "Registros",
                "scheduled", "Programados",
                "statistics", "Estadísticas",
                "audit", "Auditoría");
        screens(ALERTS,
                "realtime", "En tiempo real",
                "history", "Historial",
                "config", "Configuración");
        screens(MONITORING,
                "health", "Salud GPS",
                "forwarder", "Retransmisión");
        // Lo que cada usuario puede hacer dentro de Gestión lo decide además la API de gestión
        // (personal interno vs. cliente); esto solo controla qué pantallas ve en el menú.
        screens(GESTION,
                "inventario", "Inventario GPS",
                "sim", "Líneas SIM",
                "documentos", "Documentos");
        screens(SETTINGS,
                "notifications", "Notificaciones",
                "devices", "Vehículos",
                "groups", "Grupos",
                "drivers", "Conductores",
                "calendars", "Calendarios",
                "attributes", "Atributos",
                "maintenance", "Mantenimiento",
                "commands", "Comandos",
                "users", "Usuarios");
    }

    public static final Set<String> MODULE_KEYS = Set.copyOf(MODULES.keySet());

    public static final Set<String> ALL;

    public static final List<Map<String, Object>> DEFINITIONS;

    static {
        Set<String> all = new HashSet<>(MODULES.keySet());
        SCREENS.values().forEach((screens) -> all.addAll(screens.keySet()));
        ALL = Set.copyOf(all);

        List<Map<String, Object>> definitions = new ArrayList<>();
        MODULES.forEach((key, name) -> {
            Map<String, Object> definition = new LinkedHashMap<>();
            definition.put("key", key);
            definition.put("name", name);
            definition.put("levels", LEVELED.contains(key));
            List<Map<String, String>> screens = new ArrayList<>();
            SCREENS.getOrDefault(key, Map.of()).forEach(
                    (screenKey, screenName) -> screens.add(Map.of("key", screenKey, "name", screenName)));
            definition.put("screens", screens);
            definitions.add(definition);
        });
        DEFINITIONS = List.copyOf(definitions);
    }

    private MenuKeys() {
    }

    private static void screens(String module, String... pairs) {
        Map<String, String> screens = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            screens.put(module + "." + pairs[i], pairs[i + 1]);
        }
        SCREENS.put(module, screens);
    }

    public static String parentOf(String key) {
        int index = key.indexOf('.');
        return index > 0 ? key.substring(0, index) : null;
    }

    public static String nameOf(String key) {
        String parent = parentOf(key);
        if (parent == null) {
            return MODULES.getOrDefault(key, key);
        }
        return SCREENS.getOrDefault(parent, Map.of()).getOrDefault(key, key);
    }

    /** Pantallas que permiten pedir posiciones de un período (api/positions con desde y hasta). */
    public static final Set<String> POSITION_HISTORY = Set.of(
            REPORTS + ".replay", REPORTS + ".route", REPORTS + ".events");

    /**
     * Claves que permiten una consulta bajo «reports» (basta con una). Cada tipo de reporte exige su
     * pantalla; «route» la usan también Viajes, Gráfico y Geocercas. Eventos, la exportación de
     * vehículos y los programados siguen con el módulo: el mapa de la web pide eventos sin abrir
     * el reporte.
     */
    public static Set<String> reportKeys(String path) {
        String[] parts = path.split("/");
        String report = parts.length > 1 ? parts[1] : "";
        return switch (report) {
            case "combined", "latest", "geofences", "trips", "stops", "summary" ->
                    Set.of(REPORTS + "." + report);
            case "route" ->
                    Set.of(REPORTS + ".route", REPORTS + ".trips", REPORTS + ".chart", REPORTS + ".geofences");
            default -> Set.of(REPORTS);
        };
    }

    public static Set<String> screensOf(String module) {
        return SCREENS.getOrDefault(module, Map.of()).keySet();
    }

    /**
     * Normaliza las claves de un rol: quita pantallas sin su módulo y, si un módulo con pantallas no tiene
     * ninguna marcada (roles anteriores a las pantallas), le da todas.
     */
    public static Set<String> expand(Set<String> keys) {
        Set<String> result = new LinkedHashSet<>();
        for (String key : keys) {
            String parent = parentOf(key);
            if (parent == null || keys.contains(parent)) {
                result.add(key);
            }
        }
        for (String module : MODULES.keySet()) {
            Set<String> screens = screensOf(module);
            if (result.contains(module) && !screens.isEmpty() && screens.stream().noneMatch(result::contains)) {
                result.addAll(screens);
            }
        }
        return result;
    }

    /** Nivel efectivo de un módulo: los módulos sin niveles y los que no indican nivel son «Editar». */
    public static boolean canEdit(Set<String> keys, Map<String, String> access, String module) {
        return keys.contains(module) && (access == null || !VIEW.equals(access.get(module)));
    }

}
