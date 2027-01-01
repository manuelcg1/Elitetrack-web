package org.traccar.model;

import org.traccar.storage.StorageName;

/**
 * Marca de relación: geocerca que un usuario quitó de su cuenta (tc_user_hiddengeofence).
 * Sigue asignada; solo deja de verla. No se gestiona desde /api/permissions.
 */
@StorageName("tc_geofences")
public class HiddenGeofence extends Geofence {
}
