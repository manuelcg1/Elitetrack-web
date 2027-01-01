package org.traccar.api.security;

import jakarta.inject.Inject;
import org.traccar.helper.model.GeofenceFolderHierarchy;
import org.traccar.model.Geofence;
import org.traccar.model.GeofenceFolder;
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
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.traccar.helper.model.GeofenceFolderHierarchy.folderId;

/** Resolves consultation rights only. Never use this service to authorize writes or delegation. */
public class GeofenceReadAccessService {

    /** createdBy: autor (0 = EliteTrack). No incluye descripción ni atributos de la carpeta. */
    public record FolderEntry(
            long id, String name, long parentid, boolean direct, boolean inherited, boolean contextOnly,
            long createdBy) {
    }

    public record GeofenceEntry(Geofence geofence, long folderId, boolean direct, boolean inherited) {
    }

    public record ReadAccess(boolean administrator, List<FolderEntry> folders, List<GeofenceEntry> geofences) {
        public ReadAccess {
            folders = List.copyOf(folders);
            geofences = List.copyOf(geofences);
        }
    }

    private final Storage storage;

    @Inject
    public GeofenceReadAccessService(Storage storage) {
        this.storage = storage;
    }

    /** Lo que quitó de su cuenta: geocercas sueltas y carpetas (con todo su contenido). */
    public record Hidden(Set<Long> geofences, Set<Long> folders) {
        public Hidden {
            geofences = Set.copyOf(geofences);
            folders = Set.copyOf(folders);
        }

        static final Hidden NONE = new Hidden(Set.of(), Set.of());
    }

    /** Lo quitado por el usuario que todavía le está asignado (lo que puede recuperar). */
    public record HiddenItems(List<FolderEntry> folders, List<GeofenceEntry> geofences) {
        public HiddenItems {
            folders = List.copyOf(folders);
            geofences = List.copyOf(geofences);
        }
    }

    public ReadAccess getReadAccess(long userId) throws StorageException {
        return resolve(userId, new Columns.All(), true);
    }

    /** Session filtering needs identifiers, not stored geometries. */
    public Set<Long> getReadableGeofenceIds(long userId) throws StorageException {
        return resolve(userId, new Columns.Include("id", "attributes"), true).geofences().stream()
                .map(entry -> entry.geofence().getId()).collect(Collectors.toUnmodifiableSet());
    }

    /**
     * Lo que el usuario quitó de su cuenta y sigue asignado. Lo que EliteTrack dejó de asignarle no
     * aparece: ya no hay nada que recuperar.
     */
    public HiddenItems getHiddenItems(long userId) throws StorageException {
        User user = activeUser(userId);
        Hidden hidden = hidden(userId);
        if (user.getAdministrator() || hidden.geofences().isEmpty() && hidden.folders().isEmpty()) {
            return new HiddenItems(List.of(), List.of());
        }
        ReadAccess all = resolve(userId, new Columns.Include("id", "name", "attributes"), false);
        var hierarchy = new GeofenceFolderHierarchy(storage.getObjects(GeofenceFolder.class,
                new Request(new Columns.Include("id", "parentid"))));
        Set<Long> hiddenTree = hiddenTree(hierarchy, hidden);
        // Se listan las carpetas quitadas y las geocercas quitadas una a una (no las que cuelgan de una
        // carpeta quitada: esas vuelven al recuperar la carpeta).
        List<FolderEntry> folders = all.folders().stream()
                .filter(folder -> hidden.folders().contains(folder.id()) && !folder.contextOnly())
                .toList();
        List<GeofenceEntry> geofences = all.geofences().stream()
                .filter(entry -> hidden.geofences().contains(entry.geofence().getId())
                        && !hiddenTree.contains(entry.folderId()))
                .toList();
        return new HiddenItems(folders, geofences);
    }

    public Hidden hidden(long userId) throws StorageException {
        Set<Long> geofences = storage.getPermissions(User.class, userId, HiddenGeofence.class, 0).stream()
                .map(Permission::getPropertyId).collect(Collectors.toSet());
        Set<Long> folders = storage.getPermissions(User.class, userId, HiddenGeofenceFolder.class, 0).stream()
                .map(Permission::getPropertyId).collect(Collectors.toSet());
        return new Hidden(geofences, folders);
    }

    /** Carpetas quitadas y todas sus subcarpetas. */
    private static Set<Long> hiddenTree(GeofenceFolderHierarchy hierarchy, Hidden hidden) {
        Set<Long> result = new HashSet<>(hidden.folders());
        result.addAll(hierarchy.descendants(hidden.folders()));
        return result;
    }

    /** A single-event check avoids scanning every geofence. Storage failures remain errors. */
    public boolean canReadGeofence(long userId, long geofenceId) throws StorageException {
        User user = activeUser(userId);
        if (geofenceId <= 0) {
            return false;
        }
        Geofence geofence = storage.getObject(Geofence.class, new Request(
                new Columns.Include("id", "attributes"), new Condition.Equals("id", geofenceId)));
        if (geofence == null) {
            return false;
        }
        if (user.getAdministrator()) {
            return true;
        }
        Hidden hidden = hidden(userId);
        if (hidden.geofences().contains(geofenceId)) {
            return false;
        }
        boolean direct = !storage.getPermissions(User.class, userId, Geofence.class, geofenceId).isEmpty();
        Set<Long> assigned = storage.getPermissions(User.class, userId, GeofenceFolder.class, 0).stream()
                .map(Permission::getPropertyId).collect(Collectors.toSet());
        if (!direct && assigned.isEmpty()) {
            return false;
        }
        if (direct && hidden.folders().isEmpty()) {
            return true;
        }
        var hierarchy = new GeofenceFolderHierarchy(storage.getObjects(GeofenceFolder.class,
                new Request(new Columns.Include("id", "parentid"))));
        long folderId = hierarchy.validFolderId(folderId(geofence));
        if (folderId > 0 && hiddenTree(hierarchy, hidden).contains(folderId)) {
            return false;
        }
        return direct || hierarchy.descendants(assigned).contains(folderId(geofence));
    }

    private User activeUser(long userId) throws StorageException {
        if (userId <= 0) {
            throw new SecurityException("User access required");
        }
        User user = storage.getObject(User.class, new Request(
                new Columns.All(), new Condition.Equals("id", userId)));
        if (user == null) {
            throw new SecurityException("User access required");
        }
        user.checkDisabled();
        return user;
    }

    private ReadAccess resolve(long userId, Columns columns, boolean applyHidden) throws StorageException {
        User user = activeUser(userId);
        Set<Long> directFolders = storage.getPermissions(User.class, userId, GeofenceFolder.class, 0).stream()
                .map(Permission::getPropertyId).collect(Collectors.toSet());
        Set<Long> directGeofences = storage.getPermissions(User.class, userId, Geofence.class, 0).stream()
                .map(Permission::getPropertyId).collect(Collectors.toSet());
        boolean administrator = user.getAdministrator();
        if (!administrator && directFolders.isEmpty() && directGeofences.isEmpty()) {
            return new ReadAccess(false, List.of(), List.of());
        }

        // Folder descriptions and attributes are never returned (FolderEntry only carries structure and author).
        List<GeofenceFolder> folders = storage.getObjects(GeofenceFolder.class, new Request(new Columns.All()));
        var hierarchy = new GeofenceFolderHierarchy(folders);
        Hidden hidden = applyHidden && !administrator ? hidden(userId) : Hidden.NONE;
        Set<Long> hiddenTree = hiddenTree(hierarchy, hidden);
        Set<Long> readableFolders = hierarchy.descendants(directFolders);
        readableFolders.removeAll(hiddenTree);
        Set<Long> visibleFolders = new HashSet<>(readableFolders);
        // Preserve explicit folder access even when its legacy parent is invalid, but grant no descendants.
        directFolders.stream().filter(id -> !hiddenTree.contains(id)).forEach(visibleFolders::add);
        if (administrator) {
            folders.forEach(folder -> visibleFolders.add(folder.getId()));
        }

        List<GeofenceEntry> entries = new ArrayList<>();
        Condition geofenceCondition = !administrator && directFolders.isEmpty()
                ? new Condition.Permission(User.class, userId, Geofence.class).excludeGroups() : null;
        // Stream rather than retain unassigned geometries. No shared cache: the next request sees grant changes.
        try (var geofences = storage.getObjectsStream(Geofence.class, new Request(columns, geofenceCondition))) {
            geofences.forEach(geofence -> {
                long folderId = hierarchy.validFolderId(folderId(geofence));
                boolean direct = directGeofences.contains(geofence.getId());
                boolean inherited = folderId > 0 && readableFolders.contains(folderId);
                boolean removed = hidden.geofences().contains(geofence.getId())
                        || folderId > 0 && hiddenTree.contains(folderId);
                if (administrator || (direct || inherited) && !removed) {
                    entries.add(new GeofenceEntry(geofence, folderId, direct, inherited));
                    if (folderId > 0) {
                        visibleFolders.add(folderId);
                    }
                }
            });
        }
        visibleFolders.addAll(hierarchy.withAncestors(visibleFolders));

        List<FolderEntry> folderEntries = folders.stream()
                .filter(folder -> visibleFolders.contains(folder.getId()))
                .map(folder -> {
                    boolean direct = directFolders.contains(folder.getId());
                    boolean inherited = !direct && readableFolders.contains(folder.getId());
                    long parentId = hierarchy.validFolderId(folder.getId()) == 0 ? 0 : folder.getParentid();
                    return new FolderEntry(folder.getId(), folder.getName(), parentId,
                            direct, inherited, !administrator && !direct && !inherited, folder.getCreatedBy());
                })
                .sorted(Comparator.comparing(FolderEntry::name, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER))
                        .thenComparingLong(FolderEntry::id))
                .toList();
        entries.sort(Comparator.comparing((GeofenceEntry entry) -> entry.geofence().getName(),
                Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER))
                .thenComparingLong(entry -> entry.geofence().getId()));
        return new ReadAccess(administrator, folderEntries, entries);
    }

}
