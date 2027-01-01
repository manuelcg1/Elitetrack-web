package org.traccar.api.resource;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.google.inject.Injector;
import org.eclipse.jetty.ee10.servlet.ServletContextHandler;
import org.eclipse.jetty.ee10.servlet.ServletHolder;
import org.eclipse.jetty.server.Server;
import org.eclipse.jetty.server.ServerConnector;
import org.glassfish.hk2.utilities.binding.AbstractBinder;
import org.glassfish.jersey.jackson.JacksonFeature;
import org.glassfish.jersey.server.ResourceConfig;
import org.glassfish.jersey.servlet.ServletContainer;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.Test;
import org.traccar.api.ResourceErrorHandler;
import org.traccar.api.StreamWriter;
import org.traccar.api.security.GeofenceReadAccessService;
import org.traccar.api.security.LoginService;
import org.traccar.api.security.PermissionsService;
import org.traccar.api.security.SecurityRequestFilter;
import org.traccar.api.signature.TokenManager;
import org.traccar.config.Config;
import org.traccar.database.StatisticsManager;
import org.traccar.helper.LogAction;
import org.traccar.model.User;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.DatabaseStorage;
import org.traccar.storage.Storage;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Real loopback HTTP, production authentication/filter/resources, disposable SQL and synthetic accounts. */
public class GeofenceHttpAccessTest {

    static class Fixture implements AutoCloseable {
        final Connection database;
        final Server server = new Server();
        final ObjectMapper mapper = new ObjectMapper();
        final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        final String baseUrl;

        Fixture() throws Exception {
            var source = new JdbcDataSource();
            source.setURL("jdbc:h2:mem:" + UUID.randomUUID());
            database = source.getConnection();
            sql("CREATE TABLE tc_users (id BIGINT PRIMARY KEY, email VARCHAR, login VARCHAR,"
                    + " hashedpassword VARCHAR, salt VARCHAR, administrator BOOLEAN DEFAULT FALSE,"
                    + " disabled BOOLEAN DEFAULT FALSE, expirationtime TIMESTAMP, readonly BOOLEAN DEFAULT FALSE,"
                    + " roleid BIGINT DEFAULT 1)");
            sql("CREATE TABLE tc_role_menus (id BIGINT, roleid BIGINT, menukey VARCHAR)");
            sql("CREATE TABLE tc_servers (id BIGINT, readonly BOOLEAN DEFAULT FALSE)");
            sql("INSERT INTO tc_servers (id) VALUES (1)");
            sql("INSERT INTO tc_role_menus VALUES (1,1,'geofences')");
            sql("CREATE TABLE tc_geofence_folders (id BIGINT PRIMARY KEY, name VARCHAR, parentid BIGINT)");
            sql("CREATE TABLE tc_geofences (id BIGINT PRIMARY KEY, name VARCHAR, area VARCHAR, attributes VARCHAR)");
            sql("CREATE TABLE tc_user_geofencefolder (userid BIGINT, geofencefolderid BIGINT)");
            sql("CREATE TABLE tc_user_geofence (userid BIGINT NOT NULL, geofenceid BIGINT NOT NULL)");
            sql("CREATE TABLE tc_user_hiddengeofence (userid BIGINT, hiddengeofenceid BIGINT)");
            sql("CREATE TABLE tc_user_hiddengeofencefolder (userid BIGINT, hiddengeofencefolderid BIGINT)");
            sql("INSERT INTO tc_geofence_folders VALUES (10,'Parent',0),(11,'Child',10),(20,'Other',0)");
            sql("INSERT INTO tc_geofences VALUES (100,'Visible','CIRCLE (0 0, 100)','{\"folderId\":11}'),"
                    + "(200,'Secret','CIRCLE (1 1, 100)','{\"folderId\":20}')");
            sql("INSERT INTO tc_user_geofencefolder VALUES (1,10)");
            sql("INSERT INTO tc_user_geofence VALUES (2,200)");
            var password = new User();
            password.setPassword("test-password");
            try (var insert = database.prepareStatement(
                    "INSERT INTO tc_users (id,email,hashedpassword,salt) VALUES (?,?,?,?)")) {
                for (int id = 1; id <= 4; id++) {
                    insert.setLong(1, id);
                    insert.setString(2, "user" + id + "@example.test");
                    insert.setString(3, password.getHashedPassword());
                    insert.setString(4, password.getSalt());
                    insert.executeUpdate();
                }
            }
            sql("UPDATE tc_users SET roleid = 0 WHERE id = 3");
            sql("UPDATE tc_users SET administrator = TRUE WHERE id = 4");
            sql("ALTER TABLE tc_user_geofence ADD PRIMARY KEY (userid,geofenceid)");
            sql("ALTER TABLE tc_user_geofence ADD FOREIGN KEY (userid) REFERENCES tc_users(id)");
            sql("ALTER TABLE tc_user_geofence ADD FOREIGN KEY (geofenceid) REFERENCES tc_geofences(id)"
                    + " ON DELETE CASCADE");
            // Columnas nuevas después de los INSERT posicionales de arriba.
            sql("ALTER TABLE tc_users ADD COLUMN name VARCHAR");
            for (String table : List.of("tc_geofences", "tc_geofence_folders")) {
                // Las pruebas crean geocercas y carpetas por la API: el id lo genera la base.
                sql("ALTER TABLE " + table + " ALTER COLUMN id BIGINT GENERATED BY DEFAULT AS IDENTITY"
                        + " (START WITH 1000)");
                sql("ALTER TABLE " + table + " ADD COLUMN description VARCHAR");
                sql("ALTER TABLE " + table + " ADD COLUMN createdby BIGINT");
                sql("ALTER TABLE " + table + " ADD COLUMN createdat TIMESTAMP");
                sql("ALTER TABLE " + table + " ADD COLUMN reviewedby BIGINT");
                sql("ALTER TABLE " + table + " ADD COLUMN reviewedat TIMESTAMP");
            }
            sql("ALTER TABLE tc_geofences ADD COLUMN calendarid BIGINT");
            sql("ALTER TABLE tc_geofence_folders ADD COLUMN attributes VARCHAR");
            Storage storage = new DatabaseStorage(new Config(), source, mapper);
            var injector = mock(Injector.class);
            when(injector.getInstance(PermissionsService.class)).thenAnswer(i -> new PermissionsService(storage));
            var resources = new ResourceConfig(GeofenceResource.class, GeofenceFolderResource.class,
                    PermissionsResource.class, SecurityRequestFilter.class,
                    ResourceErrorHandler.class, JacksonFeature.class, StreamWriter.class);
            resources.property("jersey.config.server.wadl.disableWadl", true);
            resources.register(new AbstractBinder() {
                @Override
                protected void configure() {
                    bind(storage).to(Storage.class);
                    bind(mapper).to(ObjectMapper.class);
                    bind(injector).to(Injector.class);
                    bind(mock(StatisticsManager.class)).to(StatisticsManager.class);
                    bind(mock(CacheManager.class)).to(CacheManager.class);
                    bind(mock(LogAction.class)).to(LogAction.class);
                    bind(new LoginService(new Config(), storage, mock(TokenManager.class), null)).to(LoginService.class);
                    bind(new GeofenceReadAccessService(storage)).to(GeofenceReadAccessService.class);
                    bindFactory(new org.glassfish.hk2.api.Factory<PermissionsService>() {
                        @Override
                        public PermissionsService provide() {
                            return new PermissionsService(storage);
                        }

                        @Override
                        public void dispose(PermissionsService instance) {
                        }
                    }).to(PermissionsService.class);
                }
            });
            var context = new ServletContextHandler(ServletContextHandler.SESSIONS);
            context.setContextPath("/");
            context.addServlet(new ServletHolder(new ServletContainer(resources)), "/api/*");
            server.setHandler(context);
            var connector = new ServerConnector(server);
            connector.setHost("127.0.0.1");
            connector.setPort(0);
            server.addConnector(connector);
            try {
                server.start();
            } catch (Exception e) {
                server.stop();
                database.close();
                throw e;
            }
            baseUrl = "http://127.0.0.1:" + connector.getLocalPort() + "/api/geofences";
        }

        void sql(String sql) throws Exception {
            try (var statement = database.createStatement()) {
                statement.execute(sql);
            }
        }

        HttpResponse<String> request(String method, String path, String authorization) throws Exception {
            return request(method, path, authorization, "");
        }

        HttpResponse<String> request(String method, String path, String authorization, String body) throws Exception {
            String url = path.startsWith("/permissions") ? baseUrl.replace("/geofences", "") + path : baseUrl + path;
            var request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10))
                    .header("Accept", "application/json").header("Content-Type", "application/json")
                    .method(method, HttpRequest.BodyPublishers.ofString(body));
            if (authorization != null) {
                request.header("Authorization", authorization);
            }
            return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        }

        /** Cualquier ruta de /api, p. ej. "/geofenceFolders". */
        HttpResponse<String> api(String method, String path, String authorization, String body) throws Exception {
            var request = HttpRequest.newBuilder(URI.create(baseUrl.replace("/geofences", "") + path))
                    .timeout(Duration.ofSeconds(10))
                    .header("Accept", "application/json").header("Content-Type", "application/json")
                    .method(method, HttpRequest.BodyPublishers.ofString(body));
            request.header("Authorization", authorization);
            return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        }

        String auth(int id) {
            return "Basic " + Base64.getEncoder().encodeToString(
                    ("user" + id + "@example.test:test-password").getBytes(StandardCharsets.US_ASCII));
        }

        @Override
        public void close() throws Exception {
            try {
                server.stop();
            } finally {
                database.close();
            }
        }
    }

    @Test
    public void authenticatesAndSeparatesUsersAndMenuPermissions() throws Exception {
        try (var f = new Fixture()) {
            assertEquals(401, f.request("GET", "/read-access", null).statusCode());
            assertEquals(401, f.request("GET", "/read-access", "Basic d3Jvbmc6d3Jvbmc=").statusCode());
            var denied = f.request("GET", "/read-access", f.auth(3));
            assertEquals(403, denied.statusCode());
            assertEquals("Forbidden", denied.body());
            assertEquals("no-store", denied.headers().firstValue("Cache-Control").orElseThrow());
            var first = f.request("GET", "/read-access?userId=2", f.auth(1));
            assertEquals(200, first.statusCode(), first.body());
            assertEquals("no-store", first.headers().firstValue("Cache-Control").orElseThrow());
            var data = f.mapper.readTree(first.body());
            assertEquals(1, data.get("geofences").size());
            assertEquals(100, data.at("/geofences/0/geofence/id").asLong());
            assertTrue(data.at("/geofences/0/inherited").asBoolean());
            var second = f.request("GET", "/read-access", f.auth(2));
            assertEquals(200, second.statusCode(), second.body());
            assertEquals(200, f.mapper.readTree(second.body()).at("/geofences/0/geofence/id").asLong());
        }
    }

    @Test
    public void inheritedReadDoesNotChangeDirectListsOrAuthorizeDeletion() throws Exception {
        try (var f = new Fixture()) {
            var detail = f.request("GET", "/read-access/100", f.auth(1));
            assertEquals(200, detail.statusCode(), detail.body());
            assertEquals(404, f.request("GET", "/read-access/200", f.auth(1)).statusCode());
            var direct = f.request("GET", "?userId=1", f.auth(1));
            assertEquals(200, direct.statusCode(), direct.body());
            assertTrue(f.mapper.readTree(direct.body()).isEmpty());
            // Existing ResourceErrorHandler maps SecurityException to 400.
            assertEquals(400, f.request("DELETE", "/100", f.auth(1)).statusCode());
            assertEquals(200, f.request("GET", "/read-access/100", f.auth(1)).statusCode());
        }
    }

    @Test
    public void readonlyUserCanReadButCannotUpdateOrDeleteDirectGeofence() throws Exception {
        try (var f = new Fixture()) {
            f.sql("UPDATE tc_users SET readonly = TRUE WHERE id = 2");
            assertEquals(200, f.request("GET", "/read-access/200", f.auth(2)).statusCode());
            var update = f.request("PUT", "/200", f.auth(2),
                    "{\"id\":200,\"name\":\"Changed\",\"area\":\"CIRCLE (1 1, 100)\"}");
            assertEquals(400, update.statusCode());
            assertTrue(update.body().contains("Write access denied"), update.body());
            var delete = f.request("DELETE", "/200", f.auth(2));
            assertEquals(400, delete.statusCode());
            assertTrue(delete.body().contains("Write access denied"), delete.body());
            var original = f.request("GET", "/read-access/200", f.auth(2));
            assertEquals("Secret", f.mapper.readTree(original.body()).get("name").asText());
        }
    }

    @Test
    public void batchHttpRollsBackAllChangesOnForeignKeyFailureThenCommitsValidBatch() throws Exception {
        try (var f = new Fixture()) {
            var failed = f.request("POST", "/permissions/batch", f.auth(4),
                    "{\"additions\":[{\"userId\":1,\"geofenceId\":100},{\"userId\":1,\"geofenceId\":999}],"
                            + "\"removals\":[{\"userId\":2,\"geofenceId\":200}]}");
            assertEquals(400, failed.statusCode(), failed.body());
            assertEquals(200, f.request("GET", "/read-access/200", f.auth(2)).statusCode());
            assertTrue(f.mapper.readTree(f.request("GET", "?userId=1", f.auth(1)).body()).isEmpty());
            var saved = f.request("POST", "/permissions/batch", f.auth(4),
                    "{\"additions\":[{\"userId\":1,\"geofenceId\":100}],"
                            + "\"removals\":[{\"userId\":2,\"geofenceId\":200}]}");
            assertEquals(204, saved.statusCode(), saved.body());
            assertEquals(404, f.request("GET", "/read-access/200", f.auth(2)).statusCode());
            assertEquals(1, f.mapper.readTree(f.request("GET", "?userId=1", f.auth(1)).body()).size());
        }
    }

    @Test
    public void legacyBulkIsAtomicAndInheritedReadCannotDelegate() throws Exception {
        try (var f = new Fixture()) {
            var failed = f.request("POST", "/permissions/bulk", f.auth(4),
                    "[{\"userId\":1,\"geofenceId\":100},{\"userId\":1,\"geofenceId\":999}]");
            assertEquals(400, failed.statusCode(), failed.body());
            assertTrue(f.mapper.readTree(f.request("GET", "?userId=1", f.auth(1)).body()).isEmpty());
            var denied = f.request("POST", "/permissions/batch", f.auth(1),
                    "{\"additions\":[{\"userId\":1,\"geofenceId\":100}],\"removals\":[]}");
            assertEquals(400, denied.statusCode(), denied.body());
            assertTrue(denied.body().contains("access denied"), denied.body());
            assertTrue(f.mapper.readTree(f.request("GET", "?userId=1", f.auth(1)).body()).isEmpty());
        }
    }

    @Test
    public void revocationAndDisabledUsersTakeEffectOnFollowingHttpRequest() throws Exception {
        try (var f = new Fixture()) {
            assertEquals(200, f.request("GET", "/read-access/100", f.auth(1)).statusCode());
            f.sql("DELETE FROM tc_user_geofencefolder WHERE userid = 1");
            assertEquals(404, f.request("GET", "/read-access/100", f.auth(1)).statusCode());
            f.sql("UPDATE tc_users SET disabled = TRUE WHERE id = 2");
            assertEquals(401, f.request("GET", "/read-access", f.auth(2)).statusCode());
            f.sql("UPDATE tc_users SET disabled = FALSE, expirationtime = '2000-01-01 00:00:00' WHERE id = 2");
            assertEquals(401, f.request("GET", "/read-access", f.auth(2)).statusCode());
        }
    }

    @Test
    public void usersOnlyModifyWhatTheyCreatedAndOnlyInsideTheirOwnFolders() throws Exception {
        try (var f = new Fixture()) {
            // Asignada (sin autor = EliteTrack): solo lectura aunque el rol tenga nivel Editar
            var update = f.request("PUT", "/200", f.auth(2),
                    "{\"id\":200,\"name\":\"Changed\",\"area\":\"CIRCLE (1 1, 100)\",\"attributes\":{\"folderId\":20}}");
            assertEquals(400, update.statusCode(), update.body());
            assertTrue(update.body().contains("Write access denied"), update.body());
            assertEquals(400, f.request("DELETE", "/200", f.auth(2)).statusCode());
            assertEquals("Secret", f.mapper.readTree(f.request("GET", "/read-access/200", f.auth(2)).body())
                    .get("name").asText());

            // No puede guardar dentro de una carpeta de EliteTrack
            var intoForeign = f.request("POST", "", f.auth(2),
                    "{\"name\":\"Mine\",\"area\":\"CIRCLE (2 2, 50)\",\"attributes\":{\"folderId\":20}}");
            assertEquals(400, intoForeign.statusCode(), intoForeign.body());
            var intoForeignFolder = f.api("POST", "/geofenceFolders", f.auth(2),
                    "{\"name\":\"Sub\",\"parentid\":20,\"attributes\":{}}");
            assertEquals(400, intoForeignFolder.statusCode(), intoForeignFolder.body());

            // Lo propio: carpeta, geocerca dentro, edición (sin poder cambiar el autor) y eliminación
            var folder = f.mapper.readTree(f.api("POST", "/geofenceFolders", f.auth(2),
                    "{\"name\":\"Mis rutas\",\"parentid\":0,\"attributes\":{}}").body());
            assertEquals(2, folder.get("createdBy").asLong());
            assertTrue(folder.get("reviewedAt").isNull());
            long folderId = folder.get("id").asLong();
            var created = f.request("POST", "", f.auth(2), "{\"name\":\"Mine\",\"area\":\"CIRCLE (2 2, 50)\","
                    + "\"attributes\":{\"folderId\":" + folderId + "}}");
            assertEquals(200, created.statusCode(), created.body());
            var mine = f.mapper.readTree(created.body());
            long mineId = mine.get("id").asLong();
            assertEquals(2, mine.get("createdBy").asLong());
            var edited = f.request("PUT", "/" + mineId, f.auth(2), "{\"id\":" + mineId + ",\"name\":\"Mine 2\","
                    + "\"area\":\"CIRCLE (2 2, 60)\",\"createdBy\":4,\"reviewedBy\":4,"
                    + "\"reviewedAt\":\"2026-01-01T00:00:00.000+00:00\",\"attributes\":{\"folderId\":" + folderId + "}}");
            assertEquals(200, edited.statusCode(), edited.body());
            try (var row = f.database.createStatement().executeQuery(
                    "SELECT createdby, reviewedat FROM tc_geofences WHERE id = " + mineId)) {
                assertTrue(row.next());
                assertEquals(2, row.getLong(1));
                assertNull(row.getTimestamp(2));
            }
            // Pasarla a una carpeta ajena tampoco
            var moved = f.request("PUT", "/" + mineId, f.auth(2), "{\"id\":" + mineId + ",\"name\":\"Mine 2\","
                    + "\"area\":\"CIRCLE (2 2, 60)\",\"attributes\":{\"folderId\":20}}");
            assertEquals(400, moved.statusCode(), moved.body());
            assertEquals(204, f.request("DELETE", "/" + mineId, f.auth(2)).statusCode());
            assertEquals(204, f.api("DELETE", "/geofenceFolders/" + folderId, f.auth(2), "").statusCode());

            // Lo que crea un administrador nace revisado; el administrador puede borrar lo de cualquiera
            var adminOwn = f.mapper.readTree(f.request("POST", "", f.auth(4),
                    "{\"name\":\"EliteTrack\",\"area\":\"CIRCLE (3 3, 50)\",\"attributes\":{}}").body());
            assertFalse(adminOwn.get("reviewedAt").isNull());
            assertEquals(204, f.request("DELETE", "/200", f.auth(4)).statusCode());
        }
    }

    @Test
    public void usersHideAndRecoverAssignedGeofencesAndFolders() throws Exception {
        try (var f = new Fixture()) {
            // Usuario 1 hereda la geocerca 100 por la carpeta 10 (subcarpeta 11)
            assertEquals(204, f.request("POST", "/100/hide", f.auth(1)).statusCode());
            assertEquals(204, f.request("POST", "/100/hide", f.auth(1)).statusCode());
            assertEquals(404, f.request("GET", "/read-access/100", f.auth(1)).statusCode());
            var hidden = f.mapper.readTree(f.request("GET", "/hidden", f.auth(1)).body());
            assertEquals(100, hidden.at("/geofences/0/geofence/id").asLong());
            assertEquals(204, f.request("DELETE", "/100/hide", f.auth(1)).statusCode());
            assertEquals(200, f.request("GET", "/read-access/100", f.auth(1)).statusCode());
            assertEquals(404, f.request("DELETE", "/100/hide", f.auth(1)).statusCode());

            // La carpeta completa, con todo lo que contiene
            assertEquals(204, f.api("POST", "/geofenceFolders/10/hide", f.auth(1), "").statusCode());
            var access = f.mapper.readTree(f.request("GET", "/read-access", f.auth(1)).body());
            assertTrue(access.get("geofences").isEmpty());
            hidden = f.mapper.readTree(f.request("GET", "/hidden", f.auth(1)).body());
            assertEquals(10, hidden.at("/folders/0/id").asLong());

            // El administrador se la quita y la vuelve a asignar: reaparece sola
            f.sql("DELETE FROM tc_user_geofencefolder WHERE userid = 1");
            var reassigned = f.request("POST", "/permissions/batch", f.auth(4),
                    "{\"additions\":[{\"userId\":1,\"geofenceFolderId\":10}],\"removals\":[]}");
            assertEquals(204, reassigned.statusCode(), reassigned.body());
            assertEquals(200, f.request("GET", "/read-access/100", f.auth(1)).statusCode());

            // No se puede ocultar lo que no se ve, ni manejar ocultas desde /permissions
            assertEquals(404, f.request("POST", "/100/hide", f.auth(2)).statusCode());
            var forged = f.request("POST", "/permissions/batch", f.auth(4),
                    "{\"additions\":[{\"userId\":2,\"hiddenGeofenceId\":200}],\"removals\":[]}");
            assertEquals(400, forged.statusCode(), forged.body());
            assertEquals(200, f.request("GET", "/read-access/200", f.auth(2)).statusCode());
        }
    }

    @Test
    public void administratorsSeeOriginPendingReviewAndWhoHidIt() throws Exception {
        try (var f = new Fixture()) {
            f.sql("UPDATE tc_users SET name = 'Usuario ' || id");
            var created = f.mapper.readTree(f.request("POST", "", f.auth(2),
                    "{\"name\":\"Nueva\",\"area\":\"CIRCLE (4 4, 50)\",\"attributes\":{}}").body());
            long id = created.get("id").asLong();
            assertEquals(400, f.request("GET", "/review-pending", f.auth(2)).statusCode());
            assertEquals(1, f.mapper.readTree(f.request("GET", "/review-pending", f.auth(4)).body())
                    .get("geofences").asInt());
            var origin = f.mapper.readTree(f.request("GET", "/" + id + "/origin", f.auth(4)).body());
            assertEquals("Usuario 2", origin.at("/createdBy/name").asText());
            assertEquals(1, origin.get("viewers").size());
            assertEquals(400, f.request("POST", "/" + id + "/review", f.auth(2)).statusCode());
            assertEquals(200, f.request("POST", "/" + id + "/review", f.auth(4)).statusCode());
            assertEquals(0, f.mapper.readTree(f.request("GET", "/review-pending", f.auth(4)).body())
                    .get("geofences").asInt());

            // La geocerca 100 la tiene el usuario 1 por carpeta; al quitarla pasa a "la ocultaron"
            assertEquals(204, f.request("POST", "/100/hide", f.auth(1)).statusCode());
            var hiddenOrigin = f.mapper.readTree(f.request("GET", "/100/origin", f.auth(4)).body());
            assertTrue(hiddenOrigin.get("viewers").isEmpty());
            assertEquals("Usuario 1", hiddenOrigin.at("/hiddenBy/0/name").asText());
            var folderOrigin = f.mapper.readTree(f.api("GET", "/geofenceFolders/10/origin", f.auth(4), "").body());
            assertEquals(1, folderOrigin.get("geofences").asInt());
        }
    }
}
