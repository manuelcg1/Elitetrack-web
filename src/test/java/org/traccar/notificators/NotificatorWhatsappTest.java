package org.traccar.notificators;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class NotificatorWhatsappTest {

    @Test
    public void testMultilineDigestBecomesSingleLine() {
        String digest = "Dispositivo: T3X-458\nEvento: Corte de energía\r\n"
                + "Fecha y hora: 11/12/2026 14:35\n\nMapa: https://maps.google.com/?q=-8.1,-79.0\n";
        assertEquals("Dispositivo: T3X-458 · Evento: Corte de energía · "
                + "Fecha y hora: 11/12/2026 14:35 · Mapa: https://maps.google.com/?q=-8.1,-79.0",
                NotificatorWhatsapp.formatParameter(digest));
    }

    @Test
    public void testTabsAndSpacesAreCollapsed() {
        assertEquals("a b c", NotificatorWhatsapp.formatParameter("a\t\tb      c"));
    }

    @Test
    public void testNullAndLongText() {
        assertEquals("", NotificatorWhatsapp.formatParameter(null));
        String result = NotificatorWhatsapp.formatParameter("x".repeat(2000));
        assertEquals(900, result.length());
        assertTrue(result.endsWith("…"));
    }

    @Test
    public void testRecipientKeepsOnlyDigits() {
        assertEquals("51964392521", NotificatorWhatsapp.formatRecipient("+51 964 392 521"));
        assertEquals("51964392521", NotificatorWhatsapp.formatRecipient("+51-964-392-521"));
        assertEquals("", NotificatorWhatsapp.formatRecipient(null));
    }

}
