/*
 * Copyright 2025 Anton Tananaev (anton@traccar.org)
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package org.traccar.api.resource;

import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import org.apache.commons.lang3.StringUtils;
import org.traccar.api.BaseResource;
import org.traccar.helper.AuditDetails;
import org.traccar.model.Action;
import org.traccar.model.BaseModel;
import org.traccar.model.User;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Order;
import org.traccar.storage.query.Request;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@Path("audit")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AuditResource extends BaseResource {

    private static final String[] NAME_COLUMNS = {"name", "description", "type"};

    @GET
    public List<Action> get(
            @QueryParam("from") Date from, @QueryParam("to") Date to) throws StorageException {
        permissionsService.checkAdmin(getUserId());

        Map<Long, User> users = new HashMap<>();
        for (User user : storage.getObjects(User.class, new Request(new Columns.Include("id", "name", "email")))) {
            users.put(user.getId(), user);
        }
        NameResolver names = new NameResolver();

        List<Action> actions = storage.getObjects(Action.class, new Request(
                new Columns.All(),
                new Condition.Between("actionTime", from, to),
                new Order("actionTime")));
        // Nombres guardados al crear o eliminar: sirven para las otras acciones del mismo elemento.
        Map<String, String> storedNames = new HashMap<>();
        for (Action action : actions) {
            String stored = action.getString("name");
            if (stored != null && action.getObjectType() != null) {
                storedNames.put(action.getObjectType() + ":" + action.getObjectId(), stored);
            }
        }
        for (Action action : actions) {
            User user = users.get(action.getUserId());
            if (user != null) {
                action.setUserEmail(user.getEmail());
                action.setUserName(user.getName());
            }
            // Lo eliminado ya no existe: vale el nombre guardado al registrar la acción.
            String stored = action.getString("name");
            if (stored == null) {
                stored = names.name(action.getObjectType(), action.getObjectId());
            }
            if (stored == null) {
                stored = storedNames.get(action.getObjectType() + ":" + action.getObjectId());
            }
            action.setObjectName(stored);
            if (action.hasAttribute("ownerType")) {
                action.setOwnerName(names.name(action.getString("ownerType"), action.getLong("ownerId")));
            }
            if (action.hasAttribute("devices")) {
                action.setDeviceNames(names.names("device", action.getString("devices")));
            }
            if (action.hasAttribute("groups")) {
                action.setGroupNames(names.names("group", action.getString("groups")));
            }
        }
        return actions;
    }

    /** Nombres por tipo de elemento, cargados una sola vez por consulta. */
    private final class NameResolver {

        private final Map<String, Map<Long, String>> cache = new HashMap<>();

        String name(String type, long id) throws StorageException {
            if (type == null || id <= 0) {
                return null;
            }
            if (!cache.containsKey(type)) {
                cache.put(type, load(type));
            }
            return cache.get(type).get(id);
        }

        List<String> names(String type, String ids) throws StorageException {
            List<Long> parsed = Arrays.stream(StringUtils.strip(ids, "[] ").split(","))
                    .map(String::trim)
                    .filter(StringUtils::isNumeric)
                    .map(Long::parseLong)
                    .toList();
            List<String> result = new ArrayList<>();
            for (long id : parsed) {
                result.add(Objects.requireNonNullElse(name(type, id), "#" + id));
            }
            return result;
        }

        private Map<Long, String> load(String type) {
            Map<Long, String> result = new HashMap<>();
            Class<? extends BaseModel> clazz = modelClass(type);
            String column = clazz != null ? nameColumn(clazz) : null;
            if (column == null) {
                return result;
            }
            try {
                for (BaseModel item : storage.getObjects(clazz, new Request(new Columns.Include("id", column)))) {
                    result.put(item.getId(), AuditDetails.name(item));
                }
            } catch (StorageException e) {
                // Un tipo sin tabla propia no debe impedir ver el resto de la auditoría.
                result.clear();
            }
            return result;
        }

        @SuppressWarnings("unchecked")
        private static Class<? extends BaseModel> modelClass(String type) {
            String simpleName = "managedUser".equals(type) ? "User" : StringUtils.capitalize(type);
            try {
                Class<?> clazz = Class.forName("org.traccar.model." + simpleName);
                return BaseModel.class.isAssignableFrom(clazz) ? (Class<? extends BaseModel>) clazz : null;
            } catch (ClassNotFoundException e) {
                return null;
            }
        }

        private static String nameColumn(Class<?> clazz) {
            for (String column : NAME_COLUMNS) {
                try {
                    clazz.getMethod("get" + StringUtils.capitalize(column));
                    return column;
                } catch (NoSuchMethodException ignored) {
                    // Se prueba la siguiente columna.
                }
            }
            return null;
        }
    }

}
