package org.traccar.api.security;

import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class SecurityRequestFilterTest {

    @Test
    public void assignedAlertEventsDoNotRequireAlertsModule() {
        assertEquals(Set.of(), SecurityRequestFilter.getMenuKeys("alert-events/assigned", "GET"));
    }

    @Test
    public void otherAlertPathsStillRequireAlertsModule() {
        Set<String> alerts = Set.of(MenuKeys.ALERTS);
        assertEquals(alerts, SecurityRequestFilter.getMenuKeys("alert-events", "GET"));
        assertEquals(alerts, SecurityRequestFilter.getMenuKeys("alert-events/5", "GET"));
        assertEquals(alerts, SecurityRequestFilter.getMenuKeys("alert-events/5/attend", "PUT"));
        assertEquals(alerts, SecurityRequestFilter.getMenuKeys("alert-events/assigned", "POST"));
        assertEquals(alerts, SecurityRequestFilter.getMenuKeys("alert-events/assigned/x", "GET"));
        assertEquals(alerts, SecurityRequestFilter.getMenuKeys("alerts", "GET"));
    }

}
