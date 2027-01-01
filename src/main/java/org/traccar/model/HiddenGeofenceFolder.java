package org.traccar.model;

import org.traccar.storage.StorageName;

/**
 * Marca de relación: carpeta de geocercas que un usuario quitó de su cuenta
 * (tc_user_hiddengeofencefolder). Oculta también todo lo que contiene.
 */
@StorageName("tc_geofence_folders")
public class HiddenGeofenceFolder extends GeofenceFolder {
}
