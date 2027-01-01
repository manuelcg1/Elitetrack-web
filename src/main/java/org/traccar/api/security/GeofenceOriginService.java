package org.traccar.api.security;

import jakarta.inject.Inject;
import org.traccar.helper.model.GeofenceFolderHierarchy;
import org.traccar.model.BaseModel;
import org.traccar.model.Geofence;
import org.traccar.model.GeofenceFolder;
import org.traccar.model.GeofenceOwnership;
import org.traccar.model.HiddenGeofence;
import org.traccar.model.HiddenGeofenceFolder;
import org.traccar.model.Permission;
import org.traccar.model.User;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.traccar.helper.model.GeofenceFolderHierarchy.folderId;

/**
 * Para administradores: quién creó una geocerca o carpeta, quién la tiene, quién la quitó de su cuenta
 * y cuántas quedan sin revisar.
 */
public class GeofenceOriginService {

    public record Person(long id, String name, String email) {
    }

    public record Origin(
            Person createdBy, Date createdAt, Person reviewedBy, Date reviewedAt,
            List<Person> viewers, List<Person> hiddenBy, int geofences) {
        public Origin {
            viewers = List.copyOf(viewers);
            hiddenBy = List.copyOf(hiddenBy);
        }
    }

    public record Pending(int geofences, int folders) {
    }

    private final Storage storage;

    @Inject
    public GeofenceOriginService(Storage storage) {
        this.storage = storage;
    }

    public Origin geofence(Geofence geofence) throws StorageException {
        var hierarchy = hierarchy();
        long folder = hierarchy.validFolderId(folderId(geofence));
        Set<Long> ancestors = folder > 0 ? hierarchy.withAncestors(List.of(folder)) : Set.of();
        Set<Long> holders = owners(User.class, Geofence.class, geofence.getId());
        Set<Long> hidden = owners(User.class, HiddenGeofence.class, geofence.getId());
        for (long id : ancestors) {
            holders.addAll(owners(User.class, GeofenceFolder.class, id));
            hidden.addAll(owners(User.class, HiddenGeofenceFolder.class, id));
        }
        return origin(geofence, holders, hidden, 1);
    }

    public Origin folder(GeofenceFolder folder) throws StorageException {
        var hierarchy = hierarchy();
        Set<Long> ancestors = hierarchy.validFolderId(folder.getId()) > 0
                ? hierarchy.withAncestors(List.of(folder.getId())) : Set.of(folder.getId());
        Set<Long> holders = new HashSet<>();
        Set<Long> hidden = new HashSet<>();
        for (long id : ancestors) {
            holders.addAll(owners(User.class, GeofenceFolder.class, id));
            hidden.addAll(owners(User.class, HiddenGeofenceFolder.class, id));
        }
        Set<Long> subtree = hierarchy.descendants(Set.of(folder.getId()));
        subtree.add(folder.getId());
        int count = 0;
        for (Geofence geofence : storage.getObjects(Geofence.class,
                new Request(new Columns.Include("id", "attributes")))) {
            if (subtree.contains(folderId(geofence))) {
                count++;
            }
        }
        return origin(folder, holders, hidden, count);
    }

    /** Creadas por usuarios (con autor) y aún no revisadas. Lo de los administradores nace revisado. */
    public Pending pending() throws StorageException {
        int geofences = 0;
        for (Geofence geofence : storage.getObjects(Geofence.class, new Request(new Columns.All()))) {
            if (isPending(geofence)) {
                geofences++;
            }
        }
        int folders = 0;
        for (GeofenceFolder folder : storage.getObjects(GeofenceFolder.class, new Request(new Columns.All()))) {
            if (isPending(folder)) {
                folders++;
            }
        }
        return new Pending(geofences, folders);
    }

    public static boolean isPending(GeofenceOwnership item) {
        return item.getCreatedBy() > 0 && item.getReviewedAt() == null;
    }

    private Origin origin(GeofenceOwnership item, Set<Long> holders, Set<Long> hidden, int geofences)
            throws StorageException {
        List<Person> viewers = new ArrayList<>();
        List<Person> hiddenBy = new ArrayList<>();
        Set<Long> ids = new HashSet<>(holders);
        ids.addAll(hidden);
        for (long id : ids) {
            User user = user(id);
            // Los administradores ven todo: no cuentan como "la ven" ni como "la ocultaron".
            if (user == null || user.getAdministrator()) {
                continue;
            }
            if (hidden.contains(id)) {
                hiddenBy.add(person(user));
            } else {
                viewers.add(person(user));
            }
        }
        Comparator<Person> byName = Comparator.comparing(Person::name, String.CASE_INSENSITIVE_ORDER);
        viewers.sort(byName);
        hiddenBy.sort(byName);
        return new Origin(item.getCreatedBy() > 0 ? person(user(item.getCreatedBy())) : null, item.getCreatedAt(),
                item.getReviewedBy() > 0 ? person(user(item.getReviewedBy())) : null, item.getReviewedAt(),
                viewers, hiddenBy, geofences);
    }

    private GeofenceFolderHierarchy hierarchy() throws StorageException {
        return new GeofenceFolderHierarchy(storage.getObjects(GeofenceFolder.class,
                new Request(new Columns.Include("id", "parentid"))));
    }

    private Set<Long> owners(Class<User> owner, Class<? extends BaseModel> property, long id)
            throws StorageException {
        Set<Long> result = new HashSet<>();
        for (Permission permission : storage.getPermissions(owner, 0, property, id)) {
            result.add(permission.getOwnerId());
        }
        return result;
    }

    private User user(long id) throws StorageException {
        return storage.getObject(User.class, new Request(
                new Columns.Include("id", "name", "email", "administrator"), new Condition.Equals("id", id)));
    }

    private static Person person(User user) {
        if (user == null) {
            return new Person(0, "Usuario eliminado", "");
        }
        return new Person(user.getId(), user.getName() != null ? user.getName() : user.getEmail(),
                user.getEmail() != null ? user.getEmail() : "");
    }

}
