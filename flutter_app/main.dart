import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:unity_ads_plugin/unity_ads_plugin.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';

// ---- Unity Ads (create a NEW game in the Unity dashboard for this app) ----
// Leave unityGameId empty to run the game without ads.
const String unityGameId = '800572313';
const bool unityTestMode = true; // set to false before the Play Store release
const String unityBannerPlacement = 'Banner_Android';
const String unityInterstitialPlacement = 'Interstitial_Android';
const String unityRewardedPlacement = 'Rewarded_Android';

const String _baseUrl = 'https://appassets.androidplatform.net/';
const Color _bg = Color(0xFF0E2A30);

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  runApp(const HueShuffleApp());
}

class HueShuffleApp extends StatelessWidget {
  const HueShuffleApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Hue Shuffle Rush',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(brightness: Brightness.dark, scaffoldBackgroundColor: _bg),
        home: const GamePage(),
      );
}

class GamePage extends StatefulWidget {
  const GamePage({super.key});

  @override
  State<GamePage> createState() => _GamePageState();
}

class _GamePageState extends State<GamePage> {
  late final WebViewController _controller;
  bool _loaded = false;
  bool _unityReady = false;
  bool _bannerOn = false;

  bool get _adsConfigured => unityGameId.isNotEmpty;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(_bg)
      ..addJavaScriptChannel('HsrBridge', onMessageReceived: (m) => _onMessage(m.message))
      ..setNavigationDelegate(NavigationDelegate(
        onNavigationRequest: _onNavigation,
        onPageFinished: (_) {
          if (mounted) setState(() => _loaded = true);
        },
      ));
    unawaited(_loadGame());
    if (_adsConfigured) unawaited(_initUnity());
  }

  Future<void> _loadGame() async {
    var html = await rootBundle.loadString('assets/index.html');
    final config = jsonEncode({
      'adsEnabled': _adsConfigured,
      'interstitialEvery': 3,
      'interstitialMinGapSec': 90,
      'firstInterstitialLevel': 3,
    });
    final bridge = '''<script>
(function () {
  var pending = {}, seq = 0;
  function post(o) { HsrBridge.postMessage(JSON.stringify(o)); }
  function ask(kind) {
    return new Promise(function (resolve) {
      var id = 'r' + (++seq);
      pending[id] = resolve;
      post({ a: kind, id: id });
    });
  }
  window.__hsrAdResult = function (id, ok) {
    var r = pending[id];
    if (r) { delete pending[id]; r(ok); }
  };
  window.GameBridge = {
    isNative: true,
    config: $config,
    showBanner: function () { post({ a: 'banner', v: true }); },
    hideBanner: function () { post({ a: 'banner', v: false }); },
    showInterstitial: function () { return ask('interstitial').then(function () {}); },
    showRewarded: function () { return ask('rewarded'); },
    exitApp: function () { post({ a: 'exit' }); }
  };
})();
</script>''';
    final headAt = html.indexOf('<head>');
    html = headAt >= 0
        ? html.replaceFirst('<head>', '<head>$bridge')
        : '$bridge$html';
    await _controller.loadHtmlString(html, baseUrl: _baseUrl);
  }

  NavigationDecision _onNavigation(NavigationRequest request) {
    final url = request.url;
    if (url.startsWith(_baseUrl) || url == 'about:blank') return NavigationDecision.navigate;
    final uri = Uri.tryParse(url);
    if (uri != null && (uri.scheme == 'https' || uri.scheme == 'http' || uri.scheme == 'mailto')) {
      unawaited(launchUrl(uri, mode: LaunchMode.externalApplication).catchError((_) => false));
    }
    return NavigationDecision.prevent;
  }

  void _sendResult(String id, bool ok) {
    if (id.isEmpty) return;
    _controller.runJavaScript('window.__hsrAdResult && window.__hsrAdResult("$id", $ok);');
  }

  Future<void> _onMessage(String raw) async {
    try {
      final data = jsonDecode(raw) as Map<String, dynamic>;
      final id = (data['id'] ?? '').toString();
      switch (data['a']) {
        case 'banner':
          if (mounted) setState(() => _bannerOn = data['v'] == true);
        case 'interstitial':
          await _showVideo(unityInterstitialPlacement, rewarded: false, id: id);
        case 'rewarded':
          await _showVideo(unityRewardedPlacement, rewarded: true, id: id);
        case 'exit':
          await SystemNavigator.pop();
      }
    } catch (e) {
      debugPrint('Bridge message failed: $e');
    }
  }

  Future<void> _initUnity() async {
    final done = Completer<void>();
    UnityAds.init(
      gameId: unityGameId,
      testMode: unityTestMode,
      onComplete: () {
        if (mounted) setState(() => _unityReady = true);
        if (!done.isCompleted) done.complete();
      },
      onFailed: (error, message) {
        debugPrint('Unity init failed: $error $message');
        if (!done.isCompleted) done.complete();
      },
    );
    await done.future.timeout(const Duration(seconds: 30), onTimeout: () {});
  }

  Future<void> _showVideo(String placement, {required bool rewarded, required String id}) async {
    if (!_adsConfigured || !_unityReady) {
      // No ad available: interstitials just continue, rewards are not given.
      _sendResult(id, false);
      return;
    }
    final result = Completer<bool>();
    try {
      final loaded = Completer<bool>();
      await UnityAds.load(
        placementId: placement,
        onComplete: (_) {
          if (!loaded.isCompleted) loaded.complete(true);
        },
        onFailed: (_, error, message) {
          debugPrint('Unity load failed: $error $message');
          if (!loaded.isCompleted) loaded.complete(false);
        },
      );
      if (!await loaded.future.timeout(const Duration(seconds: 15), onTimeout: () => false)) {
        _sendResult(id, false);
        return;
      }
      await UnityAds.showVideoAd(
        placementId: placement,
        onComplete: (_) {
          if (!result.isCompleted) result.complete(true);
        },
        onSkipped: (_) {
          if (!result.isCompleted) result.complete(false);
        },
        onFailed: (_, error, message) {
          debugPrint('Unity show failed: $error $message');
          if (!result.isCompleted) result.complete(false);
        },
      );
      final ok = await result.future.timeout(const Duration(minutes: 2), onTimeout: () => false);
      _sendResult(id, rewarded ? ok : true);
    } catch (e) {
      debugPrint('Unity ad failed: $e');
      _sendResult(id, false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        _controller.runJavaScript("window.dispatchEvent(new CustomEvent('gamebridge:back'));");
      },
      child: Scaffold(
        backgroundColor: _bg,
        body: SafeArea(
          child: Column(
            children: [
              Expanded(
                child: Stack(
                  children: [
                    WebViewWidget(controller: _controller),
                    if (!_loaded) const ColoredBox(color: _bg, child: SizedBox.expand()),
                  ],
                ),
              ),
              if (_adsConfigured && _unityReady && _bannerOn)
                SizedBox(
                  height: 50,
                  child: UnityBannerAd(
                    placementId: unityBannerPlacement,
                    onFailed: (id, error, message) => debugPrint('Banner failed: $error $message'),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
