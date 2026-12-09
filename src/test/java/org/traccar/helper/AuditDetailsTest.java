package org.traccar.helper;

import org.junit.jupiter.api.Test;
import org.traccar.model.Device;
import org.traccar.model.Geofence;
import org.traccar.model.Notification;
import org.traccar.model.User;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class AuditDetailsTest {

    @Test
    public void nameUsesFirstAvailableField() {
        Device device = new Device();
        device.setName("CTM495");
        assertEquals("CTM495", AuditDetails.name(device));
        Notification notification = new Notification();
        notification.setType("geofenceEnter");
        assertEquals("geofenceEnter", AuditDetails.name(notification));
        assertNull(AuditDetails.name(null));
    }

    @Test
    public void changesListOnlyModifiedFields() {
        Geofence before = new Geofence();
        before.setId(5);
        before.setName("Almacen ate");
        before.setArea("POLYGON((1 1, 1 2, 2 2, 2 1, 1 1))");
        before.set("color", "#3b82f6");
        Geofence after = new Geofence();
        after.setId(5);
        after.setName("Almacén Ate");
        after.setArea("POLYGON((1 1, 1 2, 2 2, 2 1, 1 1))");
        after.set("color", "#16a34a");

        List<Map<String, String>> changes = AuditDetails.changes(before, after);
        assertEquals(2, changes.size());
        assertEquals(Map.of("field", "name", "old", "Almacen ate", "new", "Almacén Ate"), changes.get(0));
        assertEquals("attributes.color", changes.get(1).get("field"));
    }

    @Test
    public void sensitiveValuesAreMasked() {
        User before = new User();
        before.set("apiToken", "abc");
        User after = new User();
        after.set("apiToken", "xyz");
        var change = AuditDetails.changes(before, after).get(0);
        assertEquals("••••••", change.get("old"));
        assertEquals("••••••", change.get("new"));
    }

    @Test
    public void sameNumberWithDifferentTypeIsNotAChange() {
        Device before = new Device();
        before.set("speedLimit", 10);
        Device after = new Device();
        after.set("speedLimit", 10.0);
        assertTrue(AuditDetails.changes(before, after).isEmpty());
    }

    @Test
    public void areaIsSummarized() {
        assertEquals("polygon:4", AuditDetails.describeArea("POLYGON((1 1, 1 2, 2 2, 2 1, 1 1))"));
        assertEquals("circle:150", AuditDetails.describeArea("CIRCLE (-12.04 -77.03, 150.4)"));
        assertEquals("line:3", AuditDetails.describeArea("LINESTRING (1 1, 2 2, 3 3)"));
    }

    @Test
    public void snapshotKeepsIdentifyingFields() {
        Device device = new Device();
        device.setId(31);
        device.setName("PRUEBA-PUSH");
        device.setUniqueId("356307042441013");
        Map<String, String> snapshot = AuditDetails.snapshot(device);
        assertEquals("PRUEBA-PUSH", snapshot.get("name"));
        assertEquals("356307042441013", snapshot.get("uniqueId"));
        assertFalse(snapshot.containsKey("id"));
    }

    @Test
    public void fitDropsChangesUntilItFits() {
        List<Map<String, String>> changes = new ArrayList<>();
        for (int i = 0; i < 100; i++) {
            changes.add(new HashMap<>(Map.of("field", "f" + i, "old", "x".repeat(50), "new", "y".repeat(50))));
        }
        Map<String, Object> attributes = new LinkedHashMap<>();
        attributes.put("changes", changes);
        AuditDetails.fit(attributes, 3900);
        assertTrue(changes.size() < 100 && !changes.isEmpty());
        assertEquals(true, attributes.get("truncated"));
    }

}
