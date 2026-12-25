package org.traccar.api.resource;

import com.google.inject.Guice;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.traccar.api.BaseResource;
import org.traccar.api.security.PermissionsService;
import org.traccar.api.security.UserPrincipal;
import org.traccar.api.security.UserSecurityContext;
import org.traccar.config.Config;
import org.traccar.helper.LogAction;
import org.traccar.model.Server;
import org.traccar.model.User;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

public class UserAdminAttributesTest {

    private static final long ADMIN = 1;
    private static final long CLIENT = 2;
    private static final long MANAGER = 3;

    private final Map<Long, User> users = new HashMap<>();
    private final Server server = new Server();
    private Storage storage;

    private static User user(long id, Map<String, Object> attributes) {
        User user = new User();
        user.setId(id);
        user.setEmail("u" + id + "@example.com");
        user.setAttributes(new HashMap<>(attributes));
        return user;
    }

    @BeforeEach
    public void init() throws Exception {
        storage = mock(Storage.class);
        users.put(ADMIN, user(ADMIN, Map.of()));
        users.get(ADMIN).setAdministrator(true);
        users.put(CLIENT, user(CLIENT, Map.of("gestionRol", "LECTURA")));
        users.put(MANAGER, user(MANAGER, Map.of()));
        users.get(MANAGER).setUserLimit(-1);
        when(storage.getObject(eq(Server.class), any(Request.class))).thenReturn(server);
        when(storage.getObject(eq(User.class), any(Request.class))).thenAnswer(invocation -> {
            Condition condition = invocation.<Request>getArgument(1).getCondition();
            return condition instanceof Condition.Equals equals ? users.get((Long) equals.getValue()) : null;
        });
    }

    private UserResource resource(long userId) throws Exception {
        UserResource resource = Guice.createInjector(binder -> {
            binder.bind(Storage.class).toInstance(storage);
            binder.bind(PermissionsService.class).toInstance(new PermissionsService(storage));
            binder.bind(CacheManager.class).toInstance(mock(CacheManager.class));
            binder.bind(LogAction.class).toInstance(mock(LogAction.class));
            binder.bind(Config.class).toInstance(new Config());
        }).getInstance(UserResource.class);
        var field = BaseResource.class.getDeclaredField("securityContext");
        field.setAccessible(true);
        field.set(resource, new UserSecurityContext(new UserPrincipal(userId, null)));
        return resource;
    }

    private Map<String, Object> update(long userId, User entity) throws Exception {
        return ((User) resource(userId).update(entity).getEntity()).getAttributes();
    }

    @Test
    public void clientCannotRaiseOwnAccess() throws Exception {
        assertEquals(
                Map.of("gestionRol", "LECTURA", "speedUnit", "kmh"),
                update(CLIENT, user(CLIENT, Map.of("gestionRol", "ADMIN", "whatsappBot", true, "speedUnit", "kmh"))));
    }

    @Test
    public void clientCannotDropAdminAttribute() throws Exception {
        assertEquals(Map.of("gestionRol", "LECTURA"), update(CLIENT, user(CLIENT, Map.of())));
    }

    @Test
    public void readonlyClientWithOldSessionCanStillSavePushToken() throws Exception {
        users.get(CLIENT).setReadonly(true);
        User entity = user(CLIENT, Map.of("gestionRol", "OPERADOR", "notificationTokens", "abc"));
        entity.setReadonly(true);
        assertEquals(Map.of("gestionRol", "LECTURA", "notificationTokens", "abc"), update(CLIENT, entity));

        User other = user(CLIENT, Map.of("speedUnit", "kmh"));
        other.setReadonly(true);
        assertThrows(SecurityException.class, () -> update(CLIENT, other));
    }

    @Test
    public void administratorCanChangeThem() throws Exception {
        Map<String, Object> attributes = Map.of("gestionRol", "OPERADOR", "whatsappBot", true);
        assertEquals(attributes, update(ADMIN, user(CLIENT, attributes)));
        assertEquals(Map.of(), update(ADMIN, user(CLIENT, Map.of())));
    }

    @Test
    public void onlyAdministratorCanSetThemOnNewUsers() throws Exception {
        Map<String, Object> attributes = Map.of("gestionRol", "ADMIN", "whatsappBot", true);
        User byManager = (User) resource(MANAGER).add(user(0, attributes)).getEntity();
        assertFalse(byManager.hasAttribute("gestionRol"));
        assertFalse(byManager.hasAttribute("whatsappBot"));

        server.setRegistration(true);
        users.put(0L, null);
        when(storage.getObject(eq(User.class), any(Request.class))).thenReturn(users.get(CLIENT));
        User registered = (User) resource(0).add(user(0, attributes)).getEntity();
        assertFalse(registered.hasAttribute("gestionRol"));

        when(storage.getObject(eq(User.class), any(Request.class))).thenReturn(users.get(ADMIN));
        User byAdmin = (User) resource(ADMIN).add(user(0, attributes)).getEntity();
        assertEquals(attributes, byAdmin.getAttributes());
    }

}
