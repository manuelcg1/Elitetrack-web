/*
 * Copyright 2018 - 2025 Anton Tananaev (anton@traccar.org)
 * Copyright 2018 Andrey Kunitsyn (andrey@traccar.org)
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
package org.traccar.notificators;

import com.google.auth.oauth2.GoogleCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.AndroidNotification;
import com.google.firebase.messaging.ApnsConfig;
import com.google.firebase.messaging.Aps;
import com.google.firebase.messaging.ApsAlert;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.MessagingErrorCode;
import com.google.firebase.messaging.MulticastMessage;
import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.traccar.config.Config;
import org.traccar.config.Keys;
import org.traccar.model.Event;
import org.traccar.model.ObjectOperation;
import org.traccar.model.Position;
import org.traccar.model.User;
import org.traccar.notification.MessageException;
import org.traccar.notification.NotificationFormatter;
import org.traccar.notification.NotificationMessage;
import org.traccar.session.cache.CacheManager;
import org.traccar.storage.Storage;
import org.traccar.storage.query.Columns;
import org.traccar.storage.query.Condition;
import org.traccar.storage.query.Request;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedList;
import java.util.List;
import java.util.Objects;

@Singleton
public class NotificatorFirebase extends Notificator {

    private static final Logger LOGGER = LoggerFactory.getLogger(NotificatorFirebase.class);

    private final Storage storage;
    private final CacheManager cacheManager;
    private final FirebaseMessaging firebaseMessaging;
    private final String androidChannel;
    private final String sound;
    private final boolean androidDataOnly;

    @Inject
    public NotificatorFirebase(
            Config config, NotificationFormatter notificationFormatter,
            Storage storage, CacheManager cacheManager) throws IOException {
        this(config, notificationFormatter, storage, cacheManager, createMessaging(config));
    }

    NotificatorFirebase(
            Config config, NotificationFormatter notificationFormatter,
            Storage storage, CacheManager cacheManager, FirebaseMessaging firebaseMessaging) {
        super(notificationFormatter);
        this.storage = storage;
        this.cacheManager = cacheManager;
        this.firebaseMessaging = firebaseMessaging;
        this.androidChannel = emptyToNull(config.getString(Keys.NOTIFICATOR_FIREBASE_ANDROID_CHANNEL));
        this.sound = Objects.requireNonNullElse(
                emptyToNull(config.getString(Keys.NOTIFICATOR_FIREBASE_SOUND)), "default");
        this.androidDataOnly = config.getBoolean(Keys.NOTIFICATOR_FIREBASE_ANDROID_DATA_ONLY);
    }

    private static FirebaseMessaging createMessaging(Config config) throws IOException {
        InputStream serviceAccount = new ByteArrayInputStream(
                config.getString(Keys.NOTIFICATOR_FIREBASE_SERVICE_ACCOUNT).getBytes());

        FirebaseOptions options = FirebaseOptions.builder()
                .setCredentials(GoogleCredentials.fromStream(serviceAccount))
                .build();

        return FirebaseMessaging.getInstance(
                FirebaseApp.initializeApp(options, "manager"));
    }

    private static String emptyToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private MulticastMessage.Builder notificationMessage(NotificationMessage message) {
        var androidNotification = AndroidNotification.builder().setSound(sound);
        if (androidChannel != null) {
            androidNotification.setChannelId(androidChannel);
        }

        var androidConfig = AndroidConfig.builder()
                .setNotification(androidNotification.build());

        var apnsConfig = ApnsConfig.builder()
                .setAps(Aps.builder().setSound(sound).build());

        if (message.priority()) {
            androidConfig.setPriority(AndroidConfig.Priority.HIGH);
            apnsConfig.putHeader("apns-priority", "10");
        }

        return MulticastMessage.builder()
                .setNotification(com.google.firebase.messaging.Notification.builder()
                        .setTitle(message.subject())
                        .setBody(message.digest())
                        .build())
                .setAndroidConfig(androidConfig.build())
                .setApnsConfig(apnsConfig.build());
    }

    /**
     * Android gets only data (the app draws the notification); iOS keeps the alert in the APNs payload.
     */
    private MulticastMessage.Builder dataOnlyMessage(NotificationMessage message) {
        var apnsConfig = ApnsConfig.builder()
                .setAps(Aps.builder()
                        .setAlert(ApsAlert.builder()
                                .setTitle(message.subject())
                                .setBody(message.digest())
                                .build())
                        .setSound(sound)
                        .build());
        if (message.priority()) {
            apnsConfig.putHeader("apns-priority", "10");
        }

        var builder = MulticastMessage.builder()
                .setAndroidConfig(AndroidConfig.builder()
                        .setPriority(AndroidConfig.Priority.HIGH)
                        .build())
                .setApnsConfig(apnsConfig.build())
                .putData("title", Objects.requireNonNullElse(message.subject(), ""))
                .putData("body", Objects.requireNonNullElse(message.digest(), ""));
        if (androidChannel != null) {
            builder.putData("channel", androidChannel);
        }
        return builder;
    }

    @Override
    public void send(User user, NotificationMessage message, Event event, Position position) throws MessageException {
        if (user.hasAttribute("notificationTokens")) {

            List<String> registrationTokens = new ArrayList<>(
                    Arrays.asList(user.getString("notificationTokens").split("[, ]")));

            var messageBuilder = androidDataOnly
                    ? dataOnlyMessage(message)
                    : notificationMessage(message);
            messageBuilder.addAllTokens(registrationTokens);

            if (event != null) {
                messageBuilder.putData("eventId", String.valueOf(event.getId()));
            } else if (position != null) {
                // Alertas del módulo de Alertas: la app abre esta ubicación al tocar el aviso.
                if (position.getId() > 0) {
                    messageBuilder.putData("positionId", String.valueOf(position.getId()));
                }
                messageBuilder.putData("deviceId", String.valueOf(position.getDeviceId()));
                messageBuilder.putData("latitude", String.valueOf(position.getLatitude()));
                messageBuilder.putData("longitude", String.valueOf(position.getLongitude()));
            }

            try {
                var result = firebaseMessaging.sendEachForMulticast(messageBuilder.build());
                List<String> failedTokens = new LinkedList<>();
                var iterator = result.getResponses().listIterator();
                while (iterator.hasNext()) {
                    int index = iterator.nextIndex();
                    var response = iterator.next();
                    if (!response.isSuccessful()) {
                        MessagingErrorCode error = response.getException().getMessagingErrorCode();
                        if (error == MessagingErrorCode.INVALID_ARGUMENT || error == MessagingErrorCode.UNREGISTERED) {
                            failedTokens.add(registrationTokens.get(index));
                        }
                        LOGGER.warn("Firebase user {} error", user.getId(), response.getException());
                    }
                }
                if (!failedTokens.isEmpty()) {
                    registrationTokens.removeAll(failedTokens);
                    if (registrationTokens.isEmpty()) {
                        user.removeAttribute("notificationTokens");
                    } else {
                        user.set("notificationTokens", String.join(",", registrationTokens));
                    }
                    storage.updateObject(user, new Request(
                            new Columns.Include("attributes"),
                            new Condition.Equals("id", user.getId())));
                    cacheManager.invalidateObject(true, User.class, user.getId(), ObjectOperation.UPDATE);
                }
            } catch (Exception e) {
                LOGGER.warn("Firebase error", e);
            }
        }
    }

}
