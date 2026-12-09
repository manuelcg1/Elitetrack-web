/*
 * Copyright 2017 - 2025 Anton Tananaev (anton@traccar.org)
 * Copyright 2017 Andrey Kunitsyn (andrey@traccar.org)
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
package org.traccar.helper;

import java.beans.Introspector;
import java.text.DateFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.TimeZone;

import jakarta.inject.Inject;
import jakarta.servlet.http.HttpServletRequest;
import org.apache.commons.lang3.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.model.Action;
import org.traccar.model.BaseModel;
import org.traccar.model.Device;
import org.traccar.model.Group;
import org.traccar.storage.Storage;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Request;

public final class LogAction {

    private static final Logger LOGGER = LoggerFactory.getLogger(LogAction.class);

    private final Storage storage;

    @Inject
    public LogAction(Storage storage) {
        this.storage = storage;
    }

    private static final String ACTION_CREATE = "create";
    private static final String ACTION_EDIT = "edit";
    private static final String ACTION_REMOVE = "remove";

    private static final String ACTION_LINK = "link";
    private static final String ACTION_UNLINK = "unlink";

    private static final String ACTION_LOGIN = "login";
    private static final String ACTION_LOGOUT = "logout";
    private static final String ACTION_DENIED = "denied";

    private static final String ACTION_ACCUMULATORS = "accumulators";
    private static final String ACTION_COMMAND = "command";
    private static final String ACTION_REPORT = "report";

    private static final int MAX_TEXT = 200;
    private static final int MAX_ATTRIBUTES = 3900;

    public void create(HttpServletRequest request, long userId, BaseModel object) {
        Action action = objectAction(request, ACTION_CREATE, userId, object.getClass(), object.getId());
        action.set("name", AuditDetails.name(object));
        storeAction(action);
    }

    public void edit(HttpServletRequest request, long userId, BaseModel object) {
        edit(request, userId, null, object);
    }

    /** Con el estado anterior se guarda qué campos cambiaron. */
    public void edit(HttpServletRequest request, long userId, BaseModel before, BaseModel after) {
        Action action = objectAction(request, ACTION_EDIT, userId, after.getClass(), after.getId());
        action.set("name", AuditDetails.name(after));
        if (before != null) {
            var changes = AuditDetails.changes(before, after);
            if (!changes.isEmpty()) {
                action.getAttributes().put("changes", changes);
            }
        }
        storeAction(action);
    }

    public void remove(HttpServletRequest request, long userId, Class<?> clazz, long objectId) {
        remove(request, userId, clazz, objectId, null);
    }

    /** El elemento ya no existirá: se guarda su nombre y sus datos principales. */
    public void remove(HttpServletRequest request, long userId, Class<?> clazz, long objectId, BaseModel before) {
        Action action = objectAction(request, ACTION_REMOVE, userId, clazz, objectId);
        if (before != null) {
            action.set("name", AuditDetails.name(before));
            var snapshot = AuditDetails.snapshot(before);
            if (!snapshot.isEmpty()) {
                action.getAttributes().put("snapshot", snapshot);
            }
        }
        storeAction(action);
    }

    public void link(
            HttpServletRequest request, long userId, Class<?> owner, long ownerId, Class<?> property, long propertyId) {
        logLinkAction(request, ACTION_LINK, userId, owner, ownerId, property, propertyId);
    }

    public void unlink(
            HttpServletRequest request, long userId, Class<?> owner, long ownerId, Class<?> property, long propertyId) {
        logLinkAction(request, ACTION_UNLINK, userId, owner, ownerId, property, propertyId);
    }

    public void login(HttpServletRequest request, long userId) {
        logLoginAction(request, ACTION_LOGIN, userId);
    }

    public void logout(HttpServletRequest request, long userId) {
        logLoginAction(request, ACTION_LOGOUT, userId);
    }

    public void token(HttpServletRequest request, long userId, long tokenId) {
        Action action = new Action();
        action.setAddress(WebHelper.retrieveRemoteAddress(request));
        action.setUserId(userId);
        action.setActionType(ACTION_CREATE);
        action.setObjectType("token");
        action.setObjectId(tokenId);
        storeAction(action);
    }

    public void failedLogin(HttpServletRequest request) {
        failedLogin(request, null);
    }

    public void failedLogin(HttpServletRequest request, String email) {
        Action action = new Action();
        action.setAddress(WebHelper.retrieveRemoteAddress(request));
        action.setActionType(ACTION_DENIED);
        action.set("email", StringUtils.abbreviate(email, MAX_TEXT));
        action.set("userAgent", userAgent(request));
        storeAction(action);

        LOGGER.info(String.format(
                "login failed from: %s",
                StringUtils.isEmpty(action.getAddress()) ? "unknown" : action.getAddress()));
    }

    public void resetAccumulators(HttpServletRequest request, long userId, long deviceId) {
        Action action = new Action();
        action.setAddress(WebHelper.retrieveRemoteAddress(request));
        action.setUserId(userId);
        action.setActionType(ACTION_ACCUMULATORS);
        action.setObjectType(Introspector.decapitalize(Device.class.getSimpleName()));
        action.setObjectId(deviceId);
        storeAction(action);
    }

    public void command(HttpServletRequest request, long userId, long groupId, long deviceId, String type) {
        command(request, userId, groupId, deviceId, type, null);
    }

    /** result: «sent» si salió al equipo, «queued» si espera a que se conecte. */
    public void command(
            HttpServletRequest request, long userId, long groupId, long deviceId, String type, String result) {
        Action action = new Action();
        action.set("type", type);
        action.set("result", result);
        action.setAddress(WebHelper.retrieveRemoteAddress(request));
        action.setUserId(userId);
        action.setActionType(ACTION_COMMAND);
        if (groupId > 0) {
            action.setObjectType(Introspector.decapitalize(Group.class.getSimpleName()));
            action.setObjectId(groupId);
        } else {
            action.setObjectType(Introspector.decapitalize(Device.class.getSimpleName()));
            action.setObjectId(deviceId);
        }
        storeAction(action);
    }

    public void report(
            HttpServletRequest request, long userId, boolean scheduled, String report,
            Date from, Date to, List<Long> deviceIds, List<Long> groupIds) {
        Action action = new Action();
        action.setAddress(WebHelper.retrieveRemoteAddress(request));
        action.setUserId(userId);
        action.setActionType(ACTION_REPORT);
        action.set("scheduled", scheduled ? true : null);
        action.set("type", report);
        // En UTC e ISO: la web lo muestra en la zona horaria de cada usuario.
        DateFormat dateFormat = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'");
        dateFormat.setTimeZone(TimeZone.getTimeZone("UTC"));
        action.set("from", dateFormat.format(from));
        action.set("to", dateFormat.format(to));
        action.set("devices", deviceIds.toString());
        action.set("groups", groupIds.toString());
        storeAction(action);
    }

    private Action objectAction(
            HttpServletRequest request, String actionType, long userId, Class<?> clazz, long objectId) {
        Action action = new Action();
        action.setAddress(WebHelper.retrieveRemoteAddress(request));
        action.setUserId(userId);
        action.setActionType(actionType);
        action.setObjectType(Introspector.decapitalize(clazz.getSimpleName()));
        action.setObjectId(objectId);
        return action;
    }

    private static String userAgent(HttpServletRequest request) {
        return request != null ? StringUtils.abbreviate(request.getHeader("User-Agent"), MAX_TEXT) : null;
    }

    private void logLinkAction(
            HttpServletRequest request, String actionType,
            long userId, Class<?> owner, long ownerId, Class<?> property, long propertyId) {
        Action action = new Action();
        action.setAddress(WebHelper.retrieveRemoteAddress(request));
        action.setUserId(userId);
        action.setActionType(actionType);
        action.setObjectType(Introspector.decapitalize(property.getSimpleName()));
        action.setObjectId(propertyId);
        action.set("ownerType", Introspector.decapitalize(owner.getSimpleName()));
        action.set("ownerId", ownerId);
        storeAction(action);
    }

    private void logLoginAction(
            HttpServletRequest request, String actionType, long userId) {
        Action action = new Action();
        action.setAddress(WebHelper.retrieveRemoteAddress(request));
        action.setUserId(userId);
        action.setActionType(actionType);
        action.set("userAgent", userAgent(request));
        storeAction(action);
    }

    private void storeAction(Action action) {
        AuditDetails.fit(action.getAttributes(), MAX_ATTRIBUTES);
        try {
            storage.addObject(action, new Request(new Columns.Exclude("id")));
        } catch (StorageException e) {
            LOGGER.warn("Failed to store action {}", action.getActionType());
        }
    }

}
