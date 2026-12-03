package org.traccar.api.resource;

import org.traccar.api.BaseResource;
import org.traccar.api.security.MenuKeys;
import org.traccar.model.ManagedUser;
import org.traccar.model.Role;
import org.traccar.model.RoleChange;
import org.traccar.model.RoleMenu;
import org.traccar.model.User;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Order;
import org.traccar.storage.query.Request;

import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Path("roles")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class RoleResource extends BaseResource {

    private static final int CHANGES_LIMIT = 50;

    @GET
    public List<Role> get() throws StorageException {
        permissionsService.checkMenuAccess(getUserId(), MenuKeys.ROLES);
        List<Role> roles = storage.getObjects(Role.class, new Request(
                new Columns.All(), null, new Order("name")));
        for (Role role : roles) {
            loadMenus(role);
            loadUserCount(role);
        }
        return roles;
    }

    @Path("menus")
    @GET
    public List<Map<String, Object>> getMenus() throws StorageException {
        permissionsService.checkMenuAccess(getUserId(), MenuKeys.ROLES);
        return MenuKeys.DEFINITIONS;
    }

    @Path("users")
    @GET
    public List<User> getUsers() throws StorageException {
        permissionsService.checkMenuAccess(getUserId(), MenuKeys.ROLES);
        Condition condition = permissionsService.notAdmin(getUserId())
                ? new Condition.Permission(User.class, getUserId(), ManagedUser.class).excludeGroups()
                : null;
        return storage.getObjects(User.class, new Request(
                new Columns.Include("id", "name", "email", "roleId", "administrator", "disabled"),
                condition, new Order("name")));
    }

    @Path("assign")
    @POST
    public Response assign(Map<String, Long> assignment) throws StorageException {
        permissionsService.checkMenuEdit(getUserId(), MenuKeys.ROLES);
        if (assignment == null) {
            throw new BadRequestException("Assignment payload is required");
        }
        long userId = assignment.getOrDefault("userId", 0L);
        long roleId = assignment.getOrDefault("roleId", 0L);
        if (userId <= 0 || roleId <= 0) {
            throw new BadRequestException("User and role are required");
        }
        permissionsService.checkUser(getUserId(), userId);
        if (storage.getObject(Role.class, new Request(
                new Columns.Include("id"), new Condition.Equals("id", roleId))) == null) {
            throw new WebApplicationException(Response.Status.BAD_REQUEST);
        }
        User user = storage.getObject(User.class, new Request(
                new Columns.Include("id", "name", "email", "roleId"), new Condition.Equals("id", userId)));
        if (user == null) {
            throw new WebApplicationException(Response.Status.NOT_FOUND);
        }
        long previousRoleId = user.getRoleId();
        if (previousRoleId == roleId) {
            return Response.noContent().build();
        }
        user.setRoleId(roleId);
        storage.updateObject(user, new Request(
                new Columns.Include("roleId"),
                new Condition.Equals("id", userId)));
        String userName = user.getName() != null && !user.getName().isBlank() ? user.getName() : user.getEmail();
        logChange(roleId, List.of("+ " + userName));
        if (previousRoleId > 0) {
            logChange(previousRoleId, List.of("− " + userName));
        }
        return Response.noContent().build();
    }

    @Path("{id}")
    @GET
    public Role getSingle(@PathParam("id") long id) throws StorageException {
        permissionsService.checkMenuAccess(getUserId(), MenuKeys.ROLES);
        Role role = loadRole(id);
        if (role == null) {
            throw new WebApplicationException(Response.Status.NOT_FOUND);
        }
        loadUserCount(role);
        return role;
    }

    @Path("{id}/changes")
    @GET
    public List<RoleChange> getChanges(@PathParam("id") long id) throws StorageException {
        permissionsService.checkMenuAccess(getUserId(), MenuKeys.ROLES);
        return storage.getObjects(RoleChange.class, new Request(
                new Columns.All(), new Condition.Equals("roleId", id),
                new Order("changeTime", true, CHANGES_LIMIT, 0)));
    }

    @POST
    public Response add(Role role) throws StorageException {
        permissionsService.checkMenuEdit(getUserId(), MenuKeys.ROLES);
        validate(role, 0);
        role.setId(storage.addObject(role, new Request(new Columns.Exclude("id"))));
        saveMenus(role);
        logChange(role.getId(), List.of("Rol creado"));
        return Response.ok(getSingle(role.getId())).build();
    }

    @Path("{id}")
    @PUT
    public Response update(@PathParam("id") long id, Role role) throws StorageException {
        permissionsService.checkMenuEdit(getUserId(), MenuKeys.ROLES);
        Role existing = loadRole(id);
        if (existing == null) {
            throw new WebApplicationException(Response.Status.NOT_FOUND);
        }
        validate(role, id);
        if (existing.isSystem() && !Objects.equals(existing.getName(), role.getName())) {
            throw new WebApplicationException("System role cannot be renamed", Response.Status.BAD_REQUEST);
        }
        if (Role.SUPER_ADMIN_NAME.equals(existing.getName())) {
            // Siempre debe quedar al menos un rol capaz de administrar roles.
            role.getMenuKeys().add(MenuKeys.ROLES);
            role.getAccess().put(MenuKeys.ROLES, MenuKeys.EDIT);
        }
        role.setId(id);
        storage.updateObject(role, new Request(
                new Columns.Exclude("id"),
                new Condition.Equals("id", id)));
        saveMenus(role);
        List<String> changes = describeChanges(existing, role);
        if (!changes.isEmpty()) {
            logChange(id, changes);
        }
        return Response.ok(getSingle(id)).build();
    }

    @Path("{id}")
    @DELETE
    public Response remove(@PathParam("id") long id) throws StorageException {
        permissionsService.checkMenuEdit(getUserId(), MenuKeys.ROLES);
        Role existing = storage.getObject(Role.class, new Request(
                new Columns.Include("id", "name"), new Condition.Equals("id", id)));
        if (existing != null && existing.isSystem()) {
            throw new WebApplicationException("System role cannot be deleted", Response.Status.CONFLICT);
        }
        List<User> users = storage.getObjects(User.class, new Request(
                new Columns.Include("id"), new Condition.Equals("roleId", id)));
        if (!users.isEmpty()) {
            throw new WebApplicationException("Role has assigned users", Response.Status.CONFLICT);
        }
        storage.removeObject(Role.class, new Request(new Condition.Equals("id", id)));
        return Response.noContent().build();
    }

    private void validate(Role role, long id) throws StorageException {
        if (role == null) {
            throw new BadRequestException("Role payload is required");
        }
        if (role.getName() == null || role.getName().trim().isEmpty()) {
            throw new WebApplicationException("Role name is required", Response.Status.BAD_REQUEST);
        }
        role.setName(role.getName().trim());
        boolean duplicated = storage.getObjects(Role.class, new Request(new Columns.Include("id", "name")))
                .stream()
                .anyMatch((other) -> other.getId() != id && other.getName().equalsIgnoreCase(role.getName()));
        if (duplicated) {
            throw new WebApplicationException("Role name already exists", Response.Status.CONFLICT);
        }
        if (role.getMenuKeys() == null) {
            throw new BadRequestException("Role menus are required");
        }
        if (!MenuKeys.ALL.containsAll(role.getMenuKeys())) {
            throw new WebApplicationException("Unknown menu key", Response.Status.BAD_REQUEST);
        }
        role.setMenuKeys(MenuKeys.expand(role.getMenuKeys()));
        Map<String, String> access = new LinkedHashMap<>();
        for (String module : MenuKeys.LEVELED) {
            if (role.getMenuKeys().contains(module)) {
                String level = role.getAccess().get(module);
                if (level != null && !MenuKeys.VIEW.equals(level) && !MenuKeys.EDIT.equals(level)) {
                    throw new WebApplicationException("Unknown access level", Response.Status.BAD_REQUEST);
                }
                access.put(module, MenuKeys.VIEW.equals(level) ? MenuKeys.VIEW : MenuKeys.EDIT);
            }
        }
        role.setAccess(access);
    }

    private Role loadRole(long id) throws StorageException {
        Role role = storage.getObject(Role.class, new Request(
                new Columns.All(), new Condition.Equals("id", id)));
        if (role != null) {
            loadMenus(role);
        }
        return role;
    }

    private void loadMenus(Role role) throws StorageException {
        Set<String> keys = new LinkedHashSet<>();
        Map<String, String> access = new LinkedHashMap<>();
        storage.getObjects(RoleMenu.class, new Request(
                new Columns.All(), new Condition.Equals("roleId", role.getId()), new Order("menuKey")))
                .forEach((roleMenu) -> {
                    keys.add(roleMenu.getMenuKey());
                    if (MenuKeys.LEVELED.contains(roleMenu.getMenuKey())) {
                        access.put(roleMenu.getMenuKey(),
                                MenuKeys.VIEW.equals(roleMenu.getAccessLevel()) ? MenuKeys.VIEW : MenuKeys.EDIT);
                    }
                });
        role.setMenuKeys(MenuKeys.expand(keys));
        role.setAccess(access);
    }

    private void loadUserCount(Role role) throws StorageException {
        role.setUserCount(storage.getObjects(User.class, new Request(
                new Columns.Include("id"), new Condition.Equals("roleId", role.getId()))).size());
    }

    private void saveMenus(Role role) throws StorageException {
        storage.removeObject(RoleMenu.class, new Request(new Condition.Equals("roleId", role.getId())));
        for (String menuKey : role.getMenuKeys()) {
            RoleMenu roleMenu = new RoleMenu();
            roleMenu.setRoleId(role.getId());
            roleMenu.setMenuKey(menuKey);
            roleMenu.setAccessLevel(role.getAccess().get(menuKey));
            storage.addObject(roleMenu, new Request(new Columns.Exclude("id")));
        }
    }

    private static String levelName(String level) {
        return MenuKeys.VIEW.equals(level) ? "Ver" : "Editar";
    }

    /** Una línea por cambio: «+» se agregó, «−» se quitó y el resto son modificaciones. */
    private static List<String> describeChanges(Role before, Role after) {
        List<String> changes = new ArrayList<>();
        if (!Objects.equals(before.getName(), after.getName())) {
            changes.add("Nombre: " + before.getName() + " → " + after.getName());
        }
        Set<String> oldKeys = before.getMenuKeys();
        Set<String> newKeys = after.getMenuKeys();
        for (Map<String, Object> definition : MenuKeys.DEFINITIONS) {
            String module = (String) definition.get("key");
            String name = MenuKeys.nameOf(module);
            boolean leveled = MenuKeys.LEVELED.contains(module);
            String oldLevel = before.getAccess().get(module);
            String newLevel = after.getAccess().get(module);
            if (!oldKeys.contains(module) && newKeys.contains(module)) {
                changes.add("+ " + name + (leveled ? " · " + levelName(newLevel) : ""));
            } else if (oldKeys.contains(module) && !newKeys.contains(module)) {
                changes.add("− " + name);
            } else if (newKeys.contains(module)) {
                if (leveled && !Objects.equals(levelName(oldLevel), levelName(newLevel))) {
                    changes.add(name + ": " + levelName(oldLevel) + " → " + levelName(newLevel));
                }
                for (String screen : MenuKeys.screensOf(module)) {
                    if (!oldKeys.contains(screen) && newKeys.contains(screen)) {
                        changes.add("+ " + name + ": " + MenuKeys.nameOf(screen));
                    } else if (oldKeys.contains(screen) && !newKeys.contains(screen)) {
                        changes.add("− " + name + ": " + MenuKeys.nameOf(screen));
                    }
                }
            }
        }
        return changes;
    }

    private void logChange(long roleId, List<String> changes) throws StorageException {
        User user = permissionsService.getUser(getUserId());
        RoleChange change = new RoleChange();
        change.setRoleId(roleId);
        change.setUserId(getUserId());
        if (user != null) {
            change.setUserName(user.getName() != null && !user.getName().isBlank() ? user.getName() : user.getEmail());
        }
        change.setChangeTime(new Date());
        String text = String.join("\n", changes);
        change.setChanges(text.length() > 4000 ? text.substring(0, 4000) : text);
        storage.addObject(change, new Request(new Columns.Exclude("id")));
    }

}
