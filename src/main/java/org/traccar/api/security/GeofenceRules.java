package org.traccar.api.security;

import jakarta.inject.Inject;
import org.traccar.model.GeofenceFolder;
import org.traccar.model.GeofenceOwnership;
import org.traccar.model.User;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import java.util.Date;

/**
 * Quién puede modificar geocercas y carpetas de geocercas.
 *
 * <ul>
 *   <li>Un administrador modifica y elimina todo (y eliminar borra para todos).</li>
 *   <li>Cualquier otro usuario solo modifica y elimina lo que él creó. Lo asignado (directo o por
 *       carpeta) es de solo lectura: solo puede quitarlo de su cuenta (ver GeofenceReadAccessService).</li>
 *   <li>Lo anterior a este cambio no tiene autor (createdBy = 0) y cuenta como de EliteTrack.</li>
 *   <li>Un usuario solo guarda geocercas y subcarpetas dentro de carpetas creadas por él: si pudiera
 *       ponerlas en una carpeta de EliteTrack, las verían todos los que tienen esa carpeta.</li>
 * </ul>
 */
public class GeofenceRules {

    private final Storage storage;

    @Inject
    public GeofenceRules(Storage storage) {
        this.storage = storage;
    }

    public static boolean owns(User user, GeofenceOwnership item) {
        return user.getAdministrator() || item.getCreatedBy() > 0 && item.getCreatedBy() == user.getId();
    }

    /** Autor y fecha al crear. Lo que crea un administrador nace revisado. */
    public void stampNew(User user, GeofenceOwnership item) {
        long authorId = user.getId() == ServiceAccountUser.ID ? 0 : user.getId();
        Date now = new Date();
        item.setCreatedBy(authorId);
        item.setCreatedAt(now);
        if (user.getAdministrator()) {
            item.setReviewedBy(authorId);
            item.setReviewedAt(now);
        } else {
            item.setReviewedBy(0);
            item.setReviewedAt(null);
        }
    }

    /** El autor y la revisión no se cambian desde un PUT: se conservan los guardados. */
    public void keepStamps(GeofenceOwnership previous, GeofenceOwnership item) {
        item.setCreatedBy(previous.getCreatedBy());
        item.setCreatedAt(previous.getCreatedAt());
        item.setReviewedBy(previous.getReviewedBy());
        item.setReviewedAt(previous.getReviewedAt());
    }

    public void checkOwner(User user, GeofenceOwnership previous) {
        if (previous == null || !owns(user, previous)) {
            // ResourceErrorHandler solo publica este texto; la pantalla muestra su propio mensaje.
            throw new SecurityException("Write access denied");
        }
    }

    public void checkTargetFolder(User user, long folderId) throws StorageException {
        if (user.getAdministrator() || folderId <= 0) {
            return;
        }
        GeofenceFolder folder = storage.getObject(GeofenceFolder.class, new Request(
                new Columns.All(), new Condition.Equals("id", folderId)));
        if (folder == null || !owns(user, folder)) {
            throw new SecurityException("Write access denied");
        }
    }

}
