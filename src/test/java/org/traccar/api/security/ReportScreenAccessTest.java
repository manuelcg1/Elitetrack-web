package org.traccar.api.security;

import org.junit.jupiter.api.Test;
import org.traccar.model.RoleMenu;
import org.traccar.model.User;
import org.traccar.storage.Storage;
import org.traccar.storage.query.Request;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

public class ReportScreenAccessTest {

    private static PermissionsService service(boolean administrator, String... menus) throws Exception {
        Storage storage = mock(Storage.class);
        User user = new User();
        user.setId(1);
        user.setAdministrator(administrator);
        user.setRoleId(menus.length > 0 ? 7 : 0);
        when(storage.getObject(eq(User.class), any(Request.class))).thenReturn(user);
        List<RoleMenu> roleMenus = new java.util.ArrayList<>();
        for (String key : menus) {
            RoleMenu menu = new RoleMenu();
            menu.setRoleId(7);
            menu.setMenuKey(key);
            roleMenus.add(menu);
        }
        when(storage.getObjects(eq(RoleMenu.class), any(Request.class))).thenReturn(roleMenus);
        return new PermissionsService(storage);
    }

    @Test
    public void eachReportRequiresItsScreen() {
        assertEquals(Set.of("reports.stops"), MenuKeys.reportKeys("reports/stops"));
        assertEquals(Set.of("reports.stops"), MenuKeys.reportKeys("reports/stops/xlsx"));
        assertEquals(Set.of("reports.summary"), MenuKeys.reportKeys("reports/summary"));
        assertEquals(Set.of("reports.trips"), MenuKeys.reportKeys("reports/trips/mail"));
        assertEquals(Set.of("reports.route", "reports.trips", "reports.chart", "reports.geofences"),
                MenuKeys.reportKeys("reports/route"));
        assertEquals(Set.of("reports"), MenuKeys.reportKeys("reports/events"));
        assertEquals(Set.of("reports"), MenuKeys.reportKeys("reports"));
        assertEquals(Set.of("reports"), MenuKeys.reportKeys("reports/15/deliveries"));
    }

    @Test
    public void roleWithOnlyStopsCannotAskForPositionHistory() throws Exception {
        PermissionsService permissions = service(false, "map", "reports", "reports.stops");
        assertDoesNotThrow(() -> permissions.checkAnyMenuAccess(1, MenuKeys.reportKeys("reports/stops")));
        assertThrows(SecurityException.class,
                () -> permissions.checkAnyMenuAccess(1, MenuKeys.reportKeys("reports/summary")));
        assertThrows(SecurityException.class, () -> permissions.checkAnyMenuAccess(1, MenuKeys.POSITION_HISTORY));
    }

    @Test
    public void roleWithReplayCanAskForPositionHistory() throws Exception {
        PermissionsService permissions = service(false, "map", "reports", "reports.replay");
        assertDoesNotThrow(() -> permissions.checkAnyMenuAccess(1, MenuKeys.POSITION_HISTORY));
        assertThrows(SecurityException.class,
                () -> permissions.checkAnyMenuAccess(1, MenuKeys.reportKeys("reports/stops")));
    }

    @Test
    public void rolesFromBeforeScreensKeepEveryReport() throws Exception {
        PermissionsService permissions = service(false, "map", "reports");
        assertDoesNotThrow(() -> permissions.checkAnyMenuAccess(1, MenuKeys.reportKeys("reports/stops")));
        assertDoesNotThrow(() -> permissions.checkAnyMenuAccess(1, MenuKeys.POSITION_HISTORY));
    }

    @Test
    public void screenWithoutModuleGrantsNothing() throws Exception {
        PermissionsService permissions = service(false, "map", "reports.stops", "reports.replay");
        assertThrows(SecurityException.class,
                () -> permissions.checkAnyMenuAccess(1, MenuKeys.reportKeys("reports/stops")));
        assertThrows(SecurityException.class, () -> permissions.checkAnyMenuAccess(1, MenuKeys.POSITION_HISTORY));
    }

    @Test
    public void administratorWithoutRoleKeepsEverything() throws Exception {
        PermissionsService permissions = service(true);
        assertDoesNotThrow(() -> permissions.checkAnyMenuAccess(1, MenuKeys.reportKeys("reports/stops")));
        assertDoesNotThrow(() -> permissions.checkAnyMenuAccess(1, MenuKeys.POSITION_HISTORY));
    }
}
