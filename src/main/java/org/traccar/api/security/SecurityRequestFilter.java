/*
 * Copyright 2015 - 2025 Anton Tananaev (anton@traccar.org)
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
package org.traccar.api.security;

import com.google.inject.Injector;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.database.StatisticsManager;
import org.traccar.helper.SessionHelper;
import org.traccar.model.User;
import org.traccar.storage.StorageException;

import jakarta.annotation.security.PermitAll;
import jakarta.inject.Inject;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.container.ResourceInfo;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.SecurityContext;
import java.io.IOException;
import java.lang.reflect.Method;
import java.security.GeneralSecurityException;
import java.util.Date;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

public class SecurityRequestFilter implements ContainerRequestFilter {

    private static final Pattern HIDE_PATH =
            Pattern.compile("(geofences|geofenceFolders)/\\d+/hide");

    private static final Logger LOGGER = LoggerFactory.getLogger(SecurityRequestFilter.class);

    @Context
    private HttpServletRequest request;

    @Context
    private ResourceInfo resourceInfo;

    @Inject
    private LoginService loginService;

    @Inject
    private StatisticsManager statisticsManager;

    @Inject
    private Injector injector;

    @Override
    public void filter(ContainerRequestContext requestContext) {

        if (requestContext.getMethod().equals("OPTIONS")) {
            return;
        }

        SecurityContext securityContext = null;

        try {

            String authHeader = requestContext.getHeaderString("Authorization");
            if (authHeader != null) {

                try {
                    String[] auth = authHeader.split(" ");
                    LoginResult loginResult = loginService.login(auth[0], auth[1]);
                    if (loginResult != null) {
                        User user = loginResult.getUser();
                        statisticsManager.registerRequest(user.getId());
                        securityContext = new UserSecurityContext(
                                new UserPrincipal(user.getId(), loginResult.getExpiration()));
                    }
                } catch (StorageException | GeneralSecurityException | IOException e) {
                    throw new WebApplicationException(e);
                }

            } else {

                if (SessionHelper.isSessionOriginValid(request)) {
                    HttpSession session = request.getSession(false);
                    Long userId = (Long) session.getAttribute(SessionHelper.USER_ID_KEY);
                    Date expiration = (Date) session.getAttribute(SessionHelper.EXPIRATION_KEY);
                    if (expiration != null && expiration.before(new Date())) {
                        session.invalidate();
                    } else if (userId != null) {
                        User user = injector.getInstance(PermissionsService.class).getUser(userId);
                        if (user != null) {
                            user.checkDisabled();
                            statisticsManager.registerRequest(userId);
                            securityContext = new UserSecurityContext(new UserPrincipal(userId, expiration));
                        }
                    }
                }

            }

        } catch (SecurityException | StorageException e) {
            LOGGER.warn("Authentication error", e);
        }

        if (securityContext != null) {
            requestContext.setSecurityContext(securityContext);
            Method method = resourceInfo.getResourceMethod();
            if (!method.isAnnotationPresent(PermitAll.class)) {
                checkMenuAccess(requestContext, securityContext);
            }
        } else {
            Method method = resourceInfo.getResourceMethod();
            if (!method.isAnnotationPresent(PermitAll.class)) {
                Response.ResponseBuilder responseBuilder = Response.status(Response.Status.UNAUTHORIZED);
                String accept = request.getHeader("Accept");
                if (accept != null && accept.contains("text/html")) {
                    responseBuilder.header("WWW-Authenticate", "Basic realm=\"api\"");
                }
                throw new WebApplicationException(responseBuilder.build());
            }
        }

    }

    private void checkMenuAccess(ContainerRequestContext requestContext, SecurityContext securityContext) {
        String path = requestContext.getUriInfo().getPath();
        String method = requestContext.getMethod();
        Set<String> menuKeys = getMenuKeys(path, method);
        List<String[]> editRules = "GET".equals(method) ? List.of() : getEditRules(path);
        if (menuKeys.isEmpty() && editRules.isEmpty()) {
            return;
        }
        UserPrincipal principal = (UserPrincipal) securityContext.getUserPrincipal();
        if (principal.getUserId() == ServiceAccountUser.ID) {
            return;
        }
        try {
            if (isOwnUserEndpoint(requestContext, principal.getUserId())) {
                return;
            }
            User user = injector.getInstance(PermissionsService.class).getUser(principal.getUserId());
            if (user != null
                    && (menuKeys.isEmpty() || menuKeys.stream().anyMatch(user.getMenuKeys()::contains))
                    && (editRules.isEmpty() || editRules.stream().anyMatch((rule) -> canEdit(user, rule)))) {
                return;
            }
        } catch (SecurityException | StorageException e) {
            LOGGER.warn("Menu access denied for user {} on {} {} requiring {}",
                    principal.getUserId(), method, path, menuKeys, e);
        }
        throw new WebApplicationException(Response.status(Response.Status.FORBIDDEN).build());
    }

    /** Regla: módulo con nivel «Editar» y, si se indica, la pantalla habilitada. */
    private static boolean canEdit(User user, String[] rule) {
        return MenuKeys.canEdit(user.getMenuKeys(), user.getMenuAccess(), rule[0])
                && (rule.length < 2 || user.getMenuKeys().contains(rule[1]));
    }

    private static String[] rule(String... keys) {
        return keys;
    }

    private static List<String[]> rules(String[]... alternatives) {
        return List.of(alternatives);
    }

    /** Alternativas que permiten modificar datos (POST, PUT, DELETE); basta con cumplir una. */
    private List<String[]> getEditRules(String path) {
        if (path.startsWith("roles")) {
            return rules(rule(MenuKeys.ROLES));
        }
        if (path.equals("alerts/recipient-access")) {
            return List.of();
        }
        if (path.startsWith("alerts")) {
            return rules(rule(MenuKeys.ALERTS, MenuKeys.ALERTS + ".config"));
        }
        if (path.startsWith("alert-events")) {
            return rules(rule(MenuKeys.ALERTS));
        }
        // Quitar de mi cuenta / recuperar solo cambia lo que ve el propio usuario: basta con el nivel «Ver».
        if (HIDE_PATH.matcher(path).matches()) {
            return List.of();
        }
        if (path.startsWith("geofences") || path.startsWith("geofenceFolders")) {
            return rules(rule(MenuKeys.GEOFENCES), rule(MenuKeys.SETTINGS));
        }
        if (path.startsWith("forward")) {
            return rules(rule(MenuKeys.MONITORING, MenuKeys.MONITORING + ".forwarder"), rule(MenuKeys.SETTINGS));
        }
        if (path.startsWith("health") || path.startsWith("gps-inventory")) {
            return rules(rule(MenuKeys.MONITORING));
        }
        if (path.startsWith("devices")) {
            return rules(rule(MenuKeys.VEHICLES), rule(MenuKeys.SETTINGS, MenuKeys.SETTINGS + ".devices"));
        }
        if (path.startsWith("groups")) {
            return rules(rule(MenuKeys.VEHICLES), rule(MenuKeys.SETTINGS, MenuKeys.SETTINGS + ".groups"));
        }
        if (path.startsWith("commands/send")) {
            return rules(rule(MenuKeys.VEHICLES), rule(MenuKeys.SETTINGS));
        }
        if (path.startsWith("permissions")) {
            return rules(rule(MenuKeys.VEHICLES), rule(MenuKeys.GEOFENCES), rule(MenuKeys.SETTINGS));
        }
        String[][] settings = {
            {"users", "users"}, {"drivers", "drivers"}, {"notifications", "notifications"},
            {"calendars", "calendars"}, {"attributes", "attributes"}, {"maintenance", "maintenance"},
            {"commands", "commands"},
        };
        for (String[] entry : settings) {
            if (path.startsWith(entry[0])) {
                return rules(rule(MenuKeys.SETTINGS, MenuKeys.SETTINGS + "." + entry[1]));
            }
        }
        return List.of();
    }

    private boolean isOwnUserEndpoint(ContainerRequestContext requestContext, long userId) {
        String path = requestContext.getUriInfo().getPath();
        String method = requestContext.getMethod();
        return path.equals("users/" + userId) && ("GET".equals(method) || "PUT".equals(method));
    }

    static Set<String> getMenuKeys(String path, String method) {
        if (path.startsWith("roles")) {
            return Set.of(MenuKeys.ROLES);
        }
        if (path.startsWith("reports")) {
            return MenuKeys.reportKeys(path);
        }
        if (path.startsWith("geofences") || path.startsWith("geofenceFolders")) {
            return Set.of(MenuKeys.GEOFENCES, MenuKeys.MAP, MenuKeys.REPORTS, MenuKeys.SETTINGS, MenuKeys.MONITORING);
        }
        if (path.equals("alert-events/assigned") && "GET".equals(method)) {
            // Lectura de los vehículos asignados (app y chatbot): decide el permiso sobre el vehículo, no el módulo.
            return Set.of();
        }
        if (path.startsWith("alerts") || path.startsWith("alert-events")) {
            return Set.of(MenuKeys.ALERTS);
        }
        if (path.startsWith("health") || path.startsWith("gps-inventory")) {
            return Set.of(MenuKeys.MONITORING);
        }
        if (path.startsWith("forward")) {
            return Set.of(MenuKeys.MONITORING, MenuKeys.SETTINGS);
        }
        if (path.startsWith("commands/send") || path.startsWith("commands/types")) {
            return Set.of(MenuKeys.VEHICLES, MenuKeys.SETTINGS);
        }
        if (path.startsWith("notifications/types")) {
            return Set.of(MenuKeys.REPORTS, MenuKeys.SETTINGS);
        }
        if (path.startsWith("calendars")) {
            return Set.of(MenuKeys.REPORTS, MenuKeys.SETTINGS);
        }
        if (path.startsWith("groups")) {
            return Set.of(MenuKeys.VEHICLES, MenuKeys.REPORTS, MenuKeys.SETTINGS, MenuKeys.MONITORING);
        }
        if (path.startsWith("users") || path.startsWith("notifications")
                || path.startsWith("drivers") || path.startsWith("attributes")
                || path.startsWith("maintenance") || path.startsWith("commands")) {
            return Set.of(MenuKeys.SETTINGS);
        }
        return Set.of();
    }

}
