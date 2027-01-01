import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:ui' show Color;

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'push.dart';
import 'package:timezone/data/latest_all.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;

const String _notifConfigUrl =
    'https://firestore.googleapis.com/v1/projects/hue-shuffle-rush-admin/databases/(default)/documents/content/app';

/// Local reminders (no server). Texts and times can be changed in the admin panel (Notifications tab).
/// Every app start cancels and re-schedules them, so "come back" reminders count from the last time the game was opened.
class Notifier {
  Notifier._();

  static final FlutterLocalNotificationsPlugin _plugin = FlutterLocalNotificationsPlugin();

  static const Map<String, String> _defaults = {
    'daily_title': 'Your daily reward is ready!',
    'daily_body': 'Claim your free coins now and keep sorting.',
    'morning_title': 'Good morning! 🌄',
    'morning_body': 'Start your day with a few relaxing levels.',
    'afternoon_title': 'Quick break? ☀️',
    'afternoon_body': 'Sort a few tubes and grab some free coins.',
    'back2_title': 'Your tubes miss you',
    'back2_body': 'Come back and finish a few levels. Coins are waiting.',
    'back5_title': 'New levels are waiting',
    'back5_body': 'Sort a few tubes and earn bonus coins today.',
    'back10_title': 'We saved your progress',
    'back10_body': 'Pick up right where you left off in Hue Shuffle Rush.',
  };

  // Diagnostic switch: true always sends a test notification on start. Keep false for releases.
  static const bool _forceTest = false;
  static String _icon = 'ic_notify';

  /// Starts the reminders. Every step is isolated so that one failing step cannot stop the others.
  /// With "Test notification" ON in the admin panel, a notification reports what worked and what failed.
  static Future<void> init() async {
    final f = await _fetch();
    final errs = <String>[];
    try {
      tzdata.initializeTimeZones();
      final name = await FlutterTimezone.getLocalTimezone();
      tz.setLocalLocation(tz.getLocation(name));
    } catch (e) {
      errs.add('timezone: $e');
      try {
        tz.setLocalLocation(tz.getLocation('Asia/Kolkata'));
      } catch (_) {}
    }
    try {
      await _plugin.initialize(
        const InitializationSettings(android: AndroidInitializationSettings('ic_notify')),
      );
    } catch (e) {
      errs.add('icon: $e');
      _icon = '@mipmap/ic_launcher';
      try {
        await _plugin.initialize(
          const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')),
        );
      } catch (e2) {
        errs.add('init: $e2');
      }
    }
    try {
      final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      final granted = await android?.requestNotificationsPermission();
      if (granted == false) errs.add('permission denied');
    } catch (e) {
      errs.add('permission: $e');
    }
    try {
      await _scheduleAll(f);
    } catch (e) {
      errs.add('schedule: $e');
    }
    unawaited(Push.init(_plugin, _icon));
    if (!_forceTest && (f['notif_test']?['booleanValue'] as bool?) != true) return;
    final details = NotificationDetails(
      android: AndroidNotificationDetails('reminders', 'Reminders', icon: _icon, color: const Color(0xFF7C4DFF)),
    );
    await Future<void>.delayed(const Duration(seconds: 10));
    final status = 'build-diag; config ${f.isEmpty ? "NOT loaded" : "loaded"}; ${errs.isEmpty ? "no errors" : errs.join(" | ")}';
    try {
      await _plugin.show(98, 'Test notification', status, details);
      final pending = await _plugin.pendingNotificationRequests();
      await _plugin.zonedSchedule(
        97, 'Scheduled test', 'Works. ${pending.length} reminders are scheduled.',
        tz.TZDateTime.now(tz.local).add(const Duration(minutes: 1)), details,
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
        uiLocalNotificationDateInterpretation: UILocalNotificationDateInterpretation.absoluteTime,
      );
    } catch (e) {
      debugPrint('Test notification failed: $e');
    }
  }

  static Future<Map<String, dynamic>> _fetch() async {
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 4);
    try {
      final req = await client.getUrl(Uri.parse(_notifConfigUrl));
      final res = await req.close().timeout(const Duration(seconds: 6));
      if (res.statusCode != 200) return {};
      final body = await res.transform(utf8.decoder).join();
      return (jsonDecode(body) as Map<String, dynamic>)['fields'] as Map<String, dynamic>? ?? {};
    } catch (_) {
      return {};
    } finally {
      client.close();
    }
  }

  static Future<void> _scheduleAll(Map<String, dynamic> f) async {
    String text(String k) {
      final v = (f['notif_$k']?['stringValue'] as String?)?.trim();
      return (v != null && v.isNotEmpty) ? v : _defaults[k]!;
    }

    final enabled = (f['notif_enabled']?['booleanValue'] as bool?) ?? true;
    final hourRaw = int.tryParse((f['notif_hour']?['integerValue'] ?? '').toString());
    final hour = (hourRaw ?? 18).clamp(0, 23).toInt();

    await _plugin.cancelAll();
    if (!enabled) return;

    final details = NotificationDetails(
      android: AndroidNotificationDetails(
        'reminders',
        'Reminders',
        channelDescription: 'Daily reward and come back reminders',
        icon: _icon,
        color: const Color(0xFF7C4DFF),
        importance: Importance.defaultImportance,
        priority: Priority.defaultPriority,
      ),
    );
    const mode = AndroidScheduleMode.inexactAllowWhileIdle;
    final now = tz.TZDateTime.now(tz.local);

    // 1) Daily reward reminder, every day at the chosen hour.
    var daily = tz.TZDateTime(tz.local, now.year, now.month, now.day, hour);
    if (!daily.isAfter(now)) daily = daily.add(const Duration(days: 1));
    await _plugin.zonedSchedule(
      1, text('daily_title'), text('daily_body'), daily, details,
      androidScheduleMode: mode,
      uiLocalNotificationDateInterpretation: UILocalNotificationDateInterpretation.absoluteTime,
      matchDateTimeComponents: DateTimeComponents.time,
    );

    // Extra daily slots: morning and afternoon (each can be switched off in the admin panel).
    Future<void> slot(int slotId, String key, int defHour, bool defOn) async {
      final on = (f['notif_${key}_enabled']?['booleanValue'] as bool?) ?? defOn;
      if (!on) return;
      final h = (int.tryParse((f['notif_${key}_hour']?['integerValue'] ?? '').toString()) ?? defHour).clamp(0, 23).toInt();
      var t = tz.TZDateTime(tz.local, now.year, now.month, now.day, h);
      if (!t.isAfter(now)) t = t.add(const Duration(days: 1));
      await _plugin.zonedSchedule(
        slotId, text('${key}_title'), text('${key}_body'), t, details,
        androidScheduleMode: mode,
        uiLocalNotificationDateInterpretation: UILocalNotificationDateInterpretation.absoluteTime,
        matchDateTimeComponents: DateTimeComponents.time,
      );
    }

    await slot(5, 'morning', 8, true);
    await slot(6, 'afternoon', 14, true);

    // Festival messages: one notification on the chosen date (YYYY-MM-DD) at the chosen hour.
    final fHour = (int.tryParse((f['notif_festival_hour']?['integerValue'] ?? '').toString()) ?? 10).clamp(0, 23).toInt();
    var festivals = <dynamic>[];
    try {
      festivals = jsonDecode((f['notif_festivals']?['stringValue'] as String?) ?? '[]') as List<dynamic>;
    } catch (_) {}
    var fid = 100;
    for (final item in festivals.take(30)) {
      if (item is! Map) continue;
      final date = (item['date'] ?? '').toString().trim();
      final title = (item['title'] ?? '').toString().trim();
      final body = (item['body'] ?? '').toString().trim();
      final m = RegExp(r'^(\d{4})-(\d{1,2})-(\d{1,2})$').firstMatch(date);
      if (m == null || title.isEmpty) continue;
      final when = tz.TZDateTime(tz.local, int.parse(m.group(1)!), int.parse(m.group(2)!), int.parse(m.group(3)!), fHour);
      if (!when.isAfter(now)) continue;
      await _plugin.zonedSchedule(
        fid++, title, body, when, details,
        androidScheduleMode: mode,
        uiLocalNotificationDateInterpretation: UILocalNotificationDateInterpretation.absoluteTime,
      );
    }

    // 2) Come back reminders after 2, 5 and 10 days without opening the game.
    final backs = <int, String>{2: 'back2', 5: 'back5', 10: 'back10'};
    var id = 2;
    for (final e in backs.entries) {
      final when = now.add(Duration(days: e.key)).add(const Duration(hours: 1));
      await _plugin.zonedSchedule(
        id++, text('${e.value}_title'), text('${e.value}_body'), when, details,
        androidScheduleMode: mode,
        uiLocalNotificationDateInterpretation: UILocalNotificationDateInterpretation.absoluteTime,
      );
    }
  }
}
