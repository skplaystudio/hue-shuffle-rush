import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

/// Push messages sent from the Firebase Console (Messaging). The admin does not need the game to be open.
/// Messages that arrive while the game is open are shown as a normal notification too.
class Push {
  Push._();

  static Future<void> init(FlutterLocalNotificationsPlugin local, String icon) async {
    try {
      await Firebase.initializeApp();
      final fm = FirebaseMessaging.instance;
      await fm.requestPermission();
      await fm.subscribeToTopic('all');
      FirebaseMessaging.onMessage.listen((RemoteMessage m) {
        final n = m.notification;
        if (n == null) return;
        local.show(
          m.hashCode,
          n.title,
          n.body,
          NotificationDetails(
            android: AndroidNotificationDetails('push', 'Announcements', icon: icon),
          ),
        );
      });
    } catch (e) {
      debugPrint('Push messages not started: $e');
    }
  }
}
