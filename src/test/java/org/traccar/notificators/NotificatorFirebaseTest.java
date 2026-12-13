package org.traccar.notificators;

import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.AndroidNotification;
import com.google.firebase.messaging.ApnsConfig;
import com.google.firebase.messaging.Aps;
import com.google.firebase.messaging.BatchResponse;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.MulticastMessage;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.traccar.config.Config;
import org.traccar.config.Keys;
import org.traccar.model.User;
import org.traccar.notification.NotificationFormatter;
import org.traccar.notification.NotificationMessage;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;

import java.lang.reflect.Field;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

public class NotificatorFirebaseTest {

    private static Object field(Object target, String name) throws Exception {
        Field field = target.getClass().getDeclaredField(name);
        field.setAccessible(true);
        return field.get(target);
    }

    private MulticastMessage send(String channel, String sound) throws Exception {
        return send(channel, sound, false);
    }

    private MulticastMessage send(String channel, String sound, boolean dataOnly) throws Exception {
        return send(channel, sound, dataOnly, null);
    }

    private MulticastMessage send(String channel, String sound, boolean dataOnly, org.traccar.model.Position position)
            throws Exception {
        Config config = mock(Config.class);
        when(config.getBoolean(Keys.NOTIFICATOR_FIREBASE_ANDROID_DATA_ONLY)).thenReturn(dataOnly);
        when(config.getString(Keys.NOTIFICATOR_FIREBASE_ANDROID_CHANNEL)).thenReturn(channel);
        when(config.getString(Keys.NOTIFICATOR_FIREBASE_SOUND)).thenReturn(sound);

        FirebaseMessaging messaging = mock(FirebaseMessaging.class);
        BatchResponse response = mock(BatchResponse.class);
        when(response.getResponses()).thenReturn(List.of());
        ArgumentCaptor<MulticastMessage> captor = ArgumentCaptor.forClass(MulticastMessage.class);
        when(messaging.sendEachForMulticast(captor.capture())).thenReturn(response);

        var notificator = new NotificatorFirebase(
                config, mock(NotificationFormatter.class), mock(Storage.class), mock(CacheManager.class), messaging);

        User user = new User();
        user.set("notificationTokens", "token1");
        notificator.send(user, new NotificationMessage("title", "body", "body", true), null, position);

        verify(messaging).sendEachForMulticast(captor.getValue());
        return captor.getValue();
    }

    private AndroidNotification android(MulticastMessage message) throws Exception {
        AndroidConfig androidConfig = (AndroidConfig) field(message, "androidConfig");
        return (AndroidNotification) field(androidConfig, "notification");
    }

    @SuppressWarnings("unchecked")
    private Object apnsSound(MulticastMessage message) throws Exception {
        ApnsConfig apnsConfig = (ApnsConfig) field(message, "apnsConfig");
        Map<String, Object> payload = (Map<String, Object>) field(apnsConfig, "payload");
        Object aps = payload.get("aps");
        if (aps instanceof Aps) {
            return ((Map<String, Object>) field(aps, "fields")).get("sound");
        }
        return ((Map<String, Object>) aps).get("sound");
    }

    @Test
    public void testDefaultKeepsCurrentBehavior() throws Exception {
        // Config returns the key default ("default") when traccar.xml has no value
        MulticastMessage message = send(null, Keys.NOTIFICATOR_FIREBASE_SOUND.getDefaultValue());
        AndroidNotification notification = android(message);
        assertNull(field(notification, "channelId"));
        assertEquals("default", field(notification, "sound"));
        assertEquals("default", apnsSound(message));
    }

    @Test
    public void testCustomChannelAndSound() throws Exception {
        MulticastMessage message = send("alertas_elitetrack", "alerta_elitetrack");
        AndroidNotification notification = android(message);
        assertEquals("alertas_elitetrack", field(notification, "channelId"));
        assertEquals("alerta_elitetrack", field(notification, "sound"));
        assertEquals("alerta_elitetrack", apnsSound(message));
    }

    @Test
    public void testBlankValuesFallBackToDefault() throws Exception {
        MulticastMessage message = send("  ", "");
        AndroidNotification notification = android(message);
        assertNull(field(notification, "channelId"));
        assertEquals("default", field(notification, "sound"));
    }

    @Test
    @SuppressWarnings("unchecked")
    public void testAndroidDataOnly() throws Exception {
        MulticastMessage message = send("alertas_elitetrack", "alerta_elitetrack", true);
        assertNull(field(message, "notification"));

        AndroidConfig androidConfig = (AndroidConfig) field(message, "androidConfig");
        assertNull(field(androidConfig, "notification"));
        assertEquals("high", field(androidConfig, "priority"));

        Map<String, String> data = (Map<String, String>) field(message, "data");
        assertEquals("title", data.get("title"));
        assertEquals("body", data.get("body"));
        assertEquals("alertas_elitetrack", data.get("channel"));

        ApnsConfig apnsConfig = (ApnsConfig) field(message, "apnsConfig");
        Map<String, Object> payload = (Map<String, Object>) field(apnsConfig, "payload");
        assertNotNull(payload.get("aps"));
        assertEquals("alerta_elitetrack", apnsSound(message));
    }

    @Test
    public void testNotificationByDefault() throws Exception {
        MulticastMessage message = send("alertas_elitetrack", "alerta_elitetrack", false);
        assertNotNull(field(message, "notification"));
    }

    @Test
    @SuppressWarnings("unchecked")
    public void testAlertPositionInData() throws Exception {
        var position = new org.traccar.model.Position();
        position.setId(55);
        position.setDeviceId(7);
        position.setLatitude(-12.05);
        position.setLongitude(-77.04);
        MulticastMessage message = send("alertas_elitetrack", "alerta_elitetrack", true, position);
        Map<String, String> data = (Map<String, String>) field(message, "data");
        assertEquals("55", data.get("positionId"));
        assertEquals("7", data.get("deviceId"));
        assertEquals("-12.05", data.get("latitude"));
        assertNull(data.get("eventId"));
    }

}
