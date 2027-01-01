import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'notifier.dart';
import 'package:unity_ads_plugin/unity_ads_plugin.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';

// ---- Unity Ads (create a NEW game in the Unity dashboard for this app) ----
// Leave unityGameId empty to run the game without ads.
const String unityGameId = '800572313';
const bool unityTestMode = false; // set to false before the Play Store release
const String unityBannerPlacement = 'Banner_Android';
const String unityInterstitialPlacement = 'Interstitial_Android';
const String unityRewardedPlacement = 'Rewarded_Android';

const String _baseUrl = 'https://appassets.androidplatform.net/';
const Color _bg = Color(0xFF0E2A30);
const String _adsConfigUrl =
    'https://firestore.googleapis.com/v1/projects/hue-shuffle-rush-admin/databases/(default)/documents/content/ads';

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
  Timer? _retryTimer;
  Timer? _bannerRetry;
  bool get _showBanner => _adsConfigured && _unityReady && _bannerOn && _bannerEnabled;
  bool _adDebug = false; // admin-only switch (panel: ad_debug), OFF for players
  String _dbg = '';
  void _log(String m) {
    debugPrint(m);
    if (_adDebug && mounted) setState(() => _dbg = m);
  }

  bool _bannerLoaded = false; // the banner takes space only once an ad has loaded
  bool _bannerOn = false;

  // Defaults come from the constants above; the admin panel (content/ads) can override them.
  String _gameId = unityGameId;
  bool _testMode = unityTestMode;
  String _bannerPl = unityBannerPlacement;
  String _interstitialPl = unityInterstitialPlacement;
  String _rewardedPl = unityRewardedPlacement;
  bool _adsOn = true;
  bool _bannerEnabled = true;
  bool _interstitialEnabled = true;
  bool _rewardedEnabled = true;
  int _bannerRefreshSec = 30; // admin panel: banner_refresh_sec (0 = never refresh)
  int _bannerSeq = 0;
  Timer? _bannerTimer;

  bool get _adsConfigured => _adsOn && _gameId.isNotEmpty;

  Future<void> _loadAdsConfig() async {
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 4);
    try {
      final req = await client.getUrl(Uri.parse(_adsConfigUrl));
      final res = await req.close().timeout(const Duration(seconds: 6));
      if (res.statusCode != 200) return;
      final body = await res.transform(utf8.decoder).join();
      final f = (jsonDecode(body) as Map<String, dynamic>)['fields'] as Map<String, dynamic>? ?? {};
      String? s(String k) => (f[k]?['stringValue'] as String?)?.trim();
      bool? b(String k) => f[k]?['booleanValue'] as bool?;
      final id = s('unity_game_id');
      if (id != null && id.isNotEmpty) _gameId = id;
      _bannerPl = (s('unity_banner_placement')?.isNotEmpty ?? false) ? s('unity_banner_placement')! : _bannerPl;
      _interstitialPl = (s('unity_interstitial_placement')?.isNotEmpty ?? false) ? s('unity_interstitial_placement')! : _interstitialPl;
      _rewardedPl = (s('unity_rewarded_placement')?.isNotEmpty ?? false) ? s('unity_rewarded_placement')! : _rewardedPl;
      _testMode = b('unity_test_mode') ?? _testMode;
      _adDebug = b('ad_debug') ?? false;
      _bannerEnabled = b('banner_enabled') ?? true;
      _interstitialEnabled = b('interstitial_enabled') ?? true;
      _rewardedEnabled = b('revive_enabled') ?? true;
      final rs = int.tryParse((f['banner_refresh_sec']?['integerValue'] ?? '').toString());
      if (rs != null) _bannerRefreshSec = rs <= 0 ? 0 : rs.clamp(15, 300).toInt();
      _adsOn = (b('enabled') ?? true) && (s('network') ?? 'unity') != 'none';
    } catch (e) {
      debugPrint('Ads config not loaded, using defaults: $e');
    } finally {
      client.close();
      _startBannerTimer();
    }
  }

  /// If the internet was off at start (flight mode etc.), keep trying to start Unity until it is ready.
  void _startRetryTimer() {
    _retryTimer?.cancel();
    _retryTimer = Timer.periodic(const Duration(seconds: 15), (t) {
      if (!mounted) return;
      if (_unityReady) {
        t.cancel();
        return;
      }
      if (_adsConfigured) unawaited(_initUnity());
    });
  }

  /// Loads a fresh banner every N seconds while the banner is on screen.
  void _startBannerTimer() {
    _bannerTimer?.cancel();
    if (_bannerRefreshSec <= 0) return;
    _bannerTimer = Timer.periodic(Duration(seconds: _bannerRefreshSec), (_) {
      if (mounted && _bannerOn && _bannerEnabled && _unityReady) setState(() => _bannerSeq++);
    });
  }

  @override
  void dispose() {
    _retryTimer?.cancel();
    _bannerRetry?.cancel();
    _bannerTimer?.cancel();
    super.dispose();
  }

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
    unawaited(Notifier.init());
    unawaited(_loadAdsConfig().then((_) async {
      if (_adsConfigured) await _initUnity();
      _startRetryTimer();
    }));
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
          await _showVideo(_interstitialPl, rewarded: false, id: id);
        case 'rewarded':
          await _showVideo(_rewardedPl, rewarded: true, id: id);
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
      gameId: _gameId,
      testMode: _testMode,
      onComplete: () {
        _log('Unity ready (test=$_testMode, id=$_gameId, banner=$_bannerPl)');
        if (mounted) setState(() => _unityReady = true);
        if (!done.isCompleted) done.complete();
      },
      onFailed: (error, message) {
        _log('Unity init failed: $error $message');
        if (!done.isCompleted) done.complete();
      },
    );
    await done.future.timeout(const Duration(seconds: 30), onTimeout: () {});
  }

  Future<void> _showVideo(String placement, {required bool rewarded, required String id}) async {
    final typeEnabled = rewarded ? _rewardedEnabled : _interstitialEnabled;
    if (!_adsConfigured || !_unityReady || !typeEnabled) {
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
          _log('Unity load failed: $error $message');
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
          _log('Unity show failed: $error $message');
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
          child: Stack(
            children: [
              Positioned.fill(
                // The game makes room at the bottom only once a banner has really loaded.
                child: Padding(
                  padding: EdgeInsets.only(bottom: _showBanner && _bannerLoaded ? 50 : 0),
                  child: Stack(
                    children: [
                      WebViewWidget(controller: _controller),
                      if (!_loaded) const ColoredBox(color: _bg, child: SizedBox.expand()),
                    ],
                  ),
                ),
              ),
              if (_adDebug && _dbg.isNotEmpty)
                Positioned(
                  left: 8,
                  right: 8,
                  top: 8,
                  child: IgnorePointer(
                    child: Container(
                      padding: const EdgeInsets.all(6),
                      color: const Color(0xCC000000),
                      child: Text(_dbg, style: const TextStyle(fontSize: 11, color: Color(0xFFFFFFFF))),
                    ),
                  ),
                ),
              if (_showBanner)
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: 50,
                  child: IgnorePointer(
                    ignoring: !_bannerLoaded,
                    child: UnityBannerAd(
                      key: ValueKey('banner$_bannerSeq'),
                      placementId: _bannerPl,
                      onLoad: (id) {
                        _log('Banner loaded: $id');
                        if (mounted && !_bannerLoaded) setState(() => _bannerLoaded = true);
                      },
                      onFailed: (id, error, message) {
                        _log('Banner failed: $error $message');
                        if (!mounted) return;
                        if (_bannerLoaded) setState(() => _bannerLoaded = false);
                        _bannerRetry?.cancel();
                        _bannerRetry = Timer(const Duration(seconds: 15), () {
                          if (mounted) setState(() => _bannerSeq++);
                        });
                      },
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
