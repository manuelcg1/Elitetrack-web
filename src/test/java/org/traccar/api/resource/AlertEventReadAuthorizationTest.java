package org.traccar.api.resource;

import org.junit.jupiter.api.Test;
import org.traccar.alert.AlertSecurity;
import org.traccar.api.security.PermissionsService;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import org.traccar.model.AlertEvent;
import org.traccar.model.User;
import org.traccar.storage.Storage;
import org.traccar.storage.query.Request;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

public class AlertEventReadAuthorizationTest {

    private static class Resource extends AlertEventResource {
        Resource(Storage database, PermissionsService permissions, AlertSecurity alerts) throws Exception {
            storage = database;
            permissionsService = permissions;
            var field = AlertEventResource.class.getDeclaredField("alertSecurity");
            field.setAccessible(true);
            field.set(this, alerts);
        }

        @Override
        protected long getUserId() {
            return 1;
        }
    }

    @Test
    public void inheritedReaderCanReadButCannotUseReadPermissionToChangeStatus() throws Exception {
        var storage = mock(Storage.class);
        var security = mock(AlertSecurity.class);
        var event = new AlertEvent();
        event.setId(100);
        when(storage.getObject(eq(AlertEvent.class), any(Request.class))).thenReturn(event);
        when(security.canReadEvent(1, event)).thenReturn(true);
        var resource = new Resource(storage, mock(PermissionsService.class), security);
        assertSame(event, resource.get(100));
        assertThrows(SecurityException.class, () -> resource.resolve(100));
        verify(storage, never()).updateObject(any(), any(Request.class));
    }

    @Test
    public void readonlyRestrictionPreventsStatusChanges() throws Exception {
        var storage = mock(Storage.class);
        var permissions = mock(PermissionsService.class);
        doThrow(new SecurityException("Readonly")).when(permissions).checkRestriction(eq(1L), any());
        var resource = new Resource(storage, permissions, mock(AlertSecurity.class));
        assertThrows(SecurityException.class, () -> resource.acknowledge(100));
        verifyNoInteractions(storage);
    }

    private static AlertEventResource.AttendRequest attendRequest(String comment, boolean dismiss) {
        var request = new AlertEventResource.AttendRequest();
        request.setComment(comment);
        request.setDismiss(dismiss);
        return request;
    }

    @Test
    public void attendSavesCommentUserAndClosesEvent() throws Exception {
        var storage = mock(Storage.class);
        var security = mock(AlertSecurity.class);
        var event = new AlertEvent();
        event.setId(100);
        var user = new User();
        user.setId(1);
        user.setName("Operador");
        when(storage.getObject(eq(AlertEvent.class), any(Request.class))).thenReturn(event);
        when(storage.getObject(eq(User.class), any(Request.class))).thenReturn(user);
        when(security.canReadEvent(1, event)).thenReturn(true);
        when(security.canAccessEvent(1, event)).thenReturn(true);
        var resource = new Resource(storage, mock(PermissionsService.class), security);

        var result = resource.attend(100, attendRequest("  Se llamó al conductor  ", false));

        assertEquals(AlertEvent.STATUS_RESOLVED, result.getStatus());
        assertEquals("Se llamó al conductor", result.getAttendComment());
        assertEquals(1, result.getAttendedBy());
        assertEquals("Operador", result.getAttendedByName());
        assertNotNull(result.getAttendedAt());
        assertNotNull(result.getResolvedAt());
        assertNotNull(result.getAcknowledgedAt());
        verify(storage).updateObject(eq(event), any(Request.class));
    }

    @Test
    public void attendCanDismissAndRejectsShortCommentOrClosedEvent() throws Exception {
        var storage = mock(Storage.class);
        var security = mock(AlertSecurity.class);
        var event = new AlertEvent();
        event.setId(100);
        when(storage.getObject(eq(AlertEvent.class), any(Request.class))).thenReturn(event);
        when(security.canReadEvent(1, event)).thenReturn(true);
        when(security.canAccessEvent(1, event)).thenReturn(true);
        var resource = new Resource(storage, mock(PermissionsService.class), security);

        assertThrows(BadRequestException.class, () -> resource.attend(100, attendRequest(" a ", false)));
        assertThrows(BadRequestException.class, () -> resource.attend(100, null));

        var result = resource.attend(100, attendRequest("Falsa alarma", true));
        assertEquals(AlertEvent.STATUS_DISMISSED, result.getStatus());
        assertNotNull(result.getDismissedAt());

        assertThrows(ClientErrorException.class, () -> resource.attend(100, attendRequest("Otra vez", false)));
        verify(storage, times(1)).updateObject(any(), any(Request.class));
    }

    @Test
    public void assignedListsOnlyEventsOfAssignedDevicesWithoutAlertsMenu() throws Exception {
        var storage = mock(Storage.class);
        var permissions = mock(PermissionsService.class);
        doThrow(new SecurityException("Menu")).when(permissions).checkMenuAccess(eq(1L), any());
        var security = mock(AlertSecurity.class);
        var own = new AlertEvent();
        own.setId(1);
        own.setDeviceId(10);
        var other = new AlertEvent();
        other.setId(2);
        other.setDeviceId(20);
        var noDevice = new AlertEvent();
        noDevice.setId(3);
        when(storage.getObjects(eq(AlertEvent.class), any(Request.class))).thenReturn(
                java.util.List.of(own, other, noDevice));
        when(storage.getObjects(eq(org.traccar.model.Device.class), any(Request.class))).thenReturn(
                java.util.List.of());
        when(security.canAccessDevice(1, 10)).thenReturn(true);
        when(security.canAccessDevice(1, 20)).thenReturn(false);
        when(security.canReadEvent(eq(1L), any())).thenReturn(true);
        var resource = new Resource(storage, permissions, security);

        var result = resource.assigned(0, new java.util.Date(0), null, 0, 0);

        assertEquals(java.util.List.of(own), result);
        assertThrows(SecurityException.class, () -> resource.list(null, null, null, 0, 0, 0, null, null, 0, 0));
        assertThrows(BadRequestException.class, () -> resource.assigned(0, null, null, 0, 0));
    }
}
