package org.traccar.api.resource;

import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.inject.Inject;
import org.traccar.alert.AlertSecurity;
import org.traccar.api.BaseResource;
import org.traccar.api.security.MenuKeys;
import org.traccar.model.AlertEvent;
import org.traccar.model.Device;
import org.traccar.model.User;
import org.traccar.model.UserRestrictions;
import org.traccar.storage.StorageException;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Order;
import org.traccar.storage.query.Request;

import java.util.Date;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Path("alert-events")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AlertEventResource extends BaseResource {

    private static final int DEFAULT_LIMIT = 200;
    private static final int MAX_LIMIT = 500;

    @Inject
    private AlertSecurity alertSecurity;

    @GET
    public List<AlertEvent> list(
            @QueryParam("status") String status,
            @QueryParam("severity") String severity,
            @QueryParam("type") String type,
            @QueryParam("deviceId") long deviceId,
            @QueryParam("groupId") long groupId,
            @QueryParam("alertId") long alertId,
            @QueryParam("dateFrom") Date dateFrom,
            @QueryParam("dateTo") Date dateTo,
            @QueryParam("limit") int limit,
            @QueryParam("offset") int offset) throws StorageException {
        checkAlertsAccess();
        int safeLimit = limit > 0 ? Math.min(limit, MAX_LIMIT) : DEFAULT_LIMIT;
        int safeOffset = Math.max(offset, 0);
        List<AlertEvent> events = storage.getObjects(AlertEvent.class, new Request(
                new Columns.All(),
                buildCondition(status, severity, type, deviceId, groupId, alertId, dateFrom, dateTo),
                new Order("eventTime", true, safeLimit, safeOffset)));
        // Los eventos de dispositivos deshabilitados no se muestran en el monitoreo ni en la campana.
        Set<Long> disabledIds = storage.getObjects(Device.class, new Request(
                new Columns.Include("id"), new Condition.Equals("disabled", true))).stream()
                .map(Device::getId)
                .collect(Collectors.toSet());
        List<AlertEvent> result = new java.util.ArrayList<>();
        for (AlertEvent event : events) {
            if (disabledIds.contains(event.getDeviceId())) {
                continue;
            }
            if (alertSecurity.canReadEvent(getUserId(), event)) {
                result.add(event);
            }
        }
        return result;
    }

    /**
     * Consulta de solo lectura para la app EliteTrack: eventos de alertas de los vehículos asignados al usuario,
     * aunque su rol no tenga el módulo Alertas. No permite gestionar ni responder; esas acciones siguen pidiendo
     * el módulo.
     */
    @GET
    @Path("assigned")
    public List<AlertEvent> assigned(
            @QueryParam("deviceId") long deviceId,
            @QueryParam("dateFrom") Date dateFrom,
            @QueryParam("dateTo") Date dateTo,
            @QueryParam("limit") int limit,
            @QueryParam("offset") int offset) throws StorageException {
        if (dateFrom == null) {
            throw new BadRequestException("dateFrom es obligatorio");
        }
        int safeLimit = limit > 0 ? Math.min(limit, MAX_LIMIT) : DEFAULT_LIMIT;
        int safeOffset = Math.max(offset, 0);
        List<AlertEvent> events = storage.getObjects(AlertEvent.class, new Request(
                new Columns.All(),
                buildCondition(null, null, null, deviceId, 0, 0, dateFrom, dateTo),
                new Order("eventTime", true, safeLimit, safeOffset)));
        Set<Long> disabledIds = storage.getObjects(Device.class, new Request(
                new Columns.Include("id"), new Condition.Equals("disabled", true))).stream()
                .map(Device::getId)
                .collect(Collectors.toSet());
        long userId = getUserId();
        List<AlertEvent> result = new ArrayList<>();
        for (AlertEvent event : events) {
            if (event.getDeviceId() <= 0 || disabledIds.contains(event.getDeviceId())) {
                continue;
            }
            if (alertSecurity.canAccessDevice(userId, event.getDeviceId())
                    && alertSecurity.canReadEvent(userId, event)) {
                result.add(event);
            }
        }
        return result;
    }

    private Condition buildCondition(
            String status, String severity, String type, long deviceId, long groupId, long alertId,
            Date dateFrom, Date dateTo) {
        List<Condition> conditions = new ArrayList<>();
        if (status != null && !status.isBlank()) {
            conditions.add(new Condition.Equals("status", status));
        }
        if (severity != null && !severity.isBlank()) {
            conditions.add(new Condition.Equals("severity", severity));
        }
        if (type != null && !type.isBlank()) {
            conditions.add(new Condition.Equals("type", type));
        }
        if (deviceId > 0) {
            conditions.add(new Condition.Equals("deviceId", deviceId));
        }
        if (groupId > 0) {
            conditions.add(new Condition.Equals("groupId", groupId));
        }
        if (alertId > 0) {
            conditions.add(new Condition.Equals("alertId", alertId));
        }
        if (dateFrom != null && dateTo != null) {
            conditions.add(new Condition.Between("eventTime", dateFrom, dateTo));
        } else if (dateFrom != null) {
            conditions.add(new Condition.Compare("eventTime", ">=", dateFrom));
        } else if (dateTo != null) {
            conditions.add(new Condition.Compare("eventTime", "<=", dateTo));
        }
        return Condition.merge(conditions);
    }

    @Path("{id}")
    @GET
    public AlertEvent get(@PathParam("id") long id) throws StorageException {
        checkAlertsAccess();
        AlertEvent event = storage.getObject(AlertEvent.class, new Request(
                new Columns.All(), new Condition.Equals("id", id)));
        if (event == null) {
            throw new NotFoundException();
        }
        if (!alertSecurity.canReadEvent(getUserId(), event)) {
            throw new SecurityException("Alert event access denied");
        }
        return event;
    }

    @Path("{id}/acknowledge")
    @PUT
    public Response acknowledge(@PathParam("id") long id) throws StorageException {
        updateStatus(id, AlertEvent.STATUS_ACKNOWLEDGED);
        return Response.noContent().build();
    }

    @Path("{id}/resolve")
    @PUT
    public Response resolve(@PathParam("id") long id) throws StorageException {
        updateStatus(id, AlertEvent.STATUS_RESOLVED);
        return Response.noContent().build();
    }

    @Path("{id}/dismiss")
    @PUT
    public Response dismiss(@PathParam("id") long id) throws StorageException {
        updateStatus(id, AlertEvent.STATUS_DISMISSED);
        return Response.noContent().build();
    }

    public static final int COMMENT_MIN_LENGTH = 3;
    public static final int COMMENT_MAX_LENGTH = 500;

    public static class AttendRequest {

        private String comment;
        private boolean dismiss;

        public String getComment() {
            return comment;
        }

        public void setComment(String comment) {
            this.comment = comment;
        }

        public boolean getDismiss() {
            return dismiss;
        }

        public void setDismiss(boolean dismiss) {
            this.dismiss = dismiss;
        }
    }

    // Atiende la alerta con un comentario: la cierra (resuelta o descartada) y guarda el usuario
    // logueado, su nombre y la fecha y hora del servidor.
    @Path("{id}/attend")
    @PUT
    public AlertEvent attend(@PathParam("id") long id, AttendRequest request) throws StorageException {
        String comment = request != null && request.getComment() != null ? request.getComment().trim() : "";
        if (comment.length() < COMMENT_MIN_LENGTH || comment.length() > COMMENT_MAX_LENGTH) {
            throw new BadRequestException("El comentario debe tener entre "
                    + COMMENT_MIN_LENGTH + " y " + COMMENT_MAX_LENGTH + " caracteres");
        }
        AlertEvent event = loadForUpdate(id);
        if (!AlertEvent.STATUS_OPEN.equals(event.getStatus())
                && !AlertEvent.STATUS_ACKNOWLEDGED.equals(event.getStatus())) {
            throw new ClientErrorException("La alerta ya fue atendida", Response.Status.CONFLICT);
        }

        long userId = getUserId();
        User user = storage.getObject(User.class, new Request(
                new Columns.All(), new Condition.Equals("id", userId)));
        String userName = user == null ? null
                : user.getName() != null && !user.getName().isBlank() ? user.getName() : user.getEmail();

        Date now = new Date();
        boolean dismiss = request.getDismiss();
        event.setStatus(dismiss ? AlertEvent.STATUS_DISMISSED : AlertEvent.STATUS_RESOLVED);
        event.setAttendedBy(userId);
        event.setAttendedByName(userName);
        event.setAttendedAt(now);
        event.setAttendComment(comment);
        List<String> columns = new ArrayList<>(List.of(
                "status", "attendedBy", "attendedByName", "attendedAt", "attendComment"));
        if (dismiss) {
            event.setDismissedAt(now);
            columns.add("dismissedAt");
        } else {
            event.setResolvedAt(now);
            columns.add("resolvedAt");
        }
        if (event.getAcknowledgedAt() == null) {
            event.setAcknowledgedAt(now);
            event.setAcknowledgedBy(userId);
            columns.add("acknowledgedAt");
            columns.add("acknowledgedBy");
        }
        storage.updateObject(event, new Request(
                new Columns.Include(columns.toArray(new String[0])), new Condition.Equals("id", id)));
        return event;
    }

    private AlertEvent loadForUpdate(long id) throws StorageException {
        checkAlertsAccess();
        permissionsService.checkRestriction(getUserId(), UserRestrictions::getReadonly);
        AlertEvent event = storage.getObject(AlertEvent.class, new Request(
                new Columns.All(), new Condition.Equals("id", id)));
        if (event == null) {
            throw new NotFoundException();
        }
        if (!alertSecurity.canReadEvent(getUserId(), event)
                || !alertSecurity.canAccessEvent(getUserId(), event)) {
            throw new SecurityException("Alert event access denied");
        }
        return event;
    }

    private void updateStatus(long id, String status) throws StorageException {
        AlertEvent event = loadForUpdate(id);

        event.setStatus(status);
        Date now = new Date();
        Columns columns = new Columns.Include("status");
        if (AlertEvent.STATUS_ACKNOWLEDGED.equals(status)) {
            event.setAcknowledgedAt(now);
            event.setAcknowledgedBy(getUserId());
            columns = new Columns.Include("status", "acknowledgedAt", "acknowledgedBy");
        } else if (AlertEvent.STATUS_RESOLVED.equals(status)) {
            event.setResolvedAt(now);
            columns = new Columns.Include("status", "resolvedAt");
        } else if (AlertEvent.STATUS_DISMISSED.equals(status)) {
            event.setDismissedAt(now);
            columns = new Columns.Include("status", "dismissedAt");
        }
        storage.updateObject(event, new Request(columns, new Condition.Equals("id", id)));
    }

    private void checkAlertsAccess() throws StorageException {
        permissionsService.checkMenuAccess(getUserId(), MenuKeys.ALERTS);
    }

}
