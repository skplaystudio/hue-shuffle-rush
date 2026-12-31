import { AD_DEFAULTS, WEB_ADS } from '../config';
import type { BridgeConfig, GameBridge } from '../types';

export interface MockAdState {
  bannerVisible: boolean;
  interstitialOpen: boolean;
  rewardedOpen: boolean;
}

type MockListener = (state: MockAdState) => void;

const mockState: MockAdState = {
  bannerVisible: false,
  interstitialOpen: false,
  rewardedOpen: false,
};

const listeners = new Set<MockListener>();
let interstitialResolver: (() => void) | null = null;
let rewardedResolver: ((earned: boolean) => void) | null = null;

function notifyMockListeners() {
  const snapshot = { ...mockState };
  listeners.forEach((fn) => fn(snapshot));
}

export function subscribeMockAds(fn: MockListener): () => void {
  listeners.add(fn);
  fn({ ...mockState });
  return () => {
    listeners.delete(fn);
  };
}

export function resolveMockInterstitial() {
  if (!mockState.interstitialOpen) return;
  mockState.interstitialOpen = false;
  notifyMockListeners();
  const resolve = interstitialResolver;
  interstitialResolver = null;
  resolve?.();
}

export function resolveMockRewarded(earned: boolean) {
  if (!mockState.rewardedOpen) return;
  mockState.rewardedOpen = false;
  notifyMockListeners();
  const resolve = rewardedResolver;
  rewardedResolver = null;
  resolve?.(earned);
}

export function setBannerHeightVar(heightPx: number) {
  const safeHeight = Number.isFinite(heightPx) && heightPx > 0 ? Math.round(heightPx) : 0;
  document.documentElement.style.setProperty('--ad-h', `${safeHeight}px`);
}

function createMockBridge(): GameBridge {
  return {
    isNative: false,
    config: { ...AD_DEFAULTS },
    showBanner() {
      if (!this.config.adsEnabled) return;
      mockState.bannerVisible = true;
      setBannerHeightVar(60);
      window.dispatchEvent(new CustomEvent('gamebridge:banner', { detail: { height: 60 } }));
      notifyMockListeners();
    },
    hideBanner() {
      mockState.bannerVisible = false;
      setBannerHeightVar(0);
      window.dispatchEvent(new CustomEvent('gamebridge:banner', { detail: { height: 0 } }));
      notifyMockListeners();
    },
    showInterstitial(): Promise<void> {
      if (!this.config.adsEnabled) return Promise.resolve();
      if (interstitialResolver) {
        interstitialResolver();
        interstitialResolver = null;
      }
      mockState.interstitialOpen = true;
      notifyMockListeners();
      return new Promise<void>((resolve) => {
        interstitialResolver = resolve;
      });
    },
    showRewarded(): Promise<boolean> {
      if (!this.config.adsEnabled) return Promise.resolve(false);
      if (rewardedResolver) {
        rewardedResolver(false);
        rewardedResolver = null;
      }
      mockState.rewardedOpen = true;
      notifyMockListeners();
      return new Promise<boolean>((resolve) => {
        rewardedResolver = resolve;
      });
    },
    exitApp() {
      // No-op in browser preview
    },
  };
}


function createWebBridge(): GameBridge {
  const w = window as unknown as Record<string, any>;
  const enabled = WEB_ADS.provider === 'adsense' && WEB_ADS.adsenseClientId.length > 0;
  const base = {
    isNative: false,
    config: { ...AD_DEFAULTS, adsEnabled: enabled },
    exitApp() {
      // Browser: nothing to close
    },
  };
  if (!enabled) {
    return {
      ...base,
      showBanner() {},
      hideBanner() {},
      showInterstitial: () => Promise.resolve(),
      showRewarded: () => Promise.resolve(false),
    };
  }

  w.adsbygoogle = w.adsbygoogle || [];
  w.adBreak = w.adConfig = (o: unknown) => {
    w.adsbygoogle.push(o);
  };
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${WEB_ADS.adsenseClientId}`;
  s.setAttribute('data-ad-frequency-hint', '30s');
  if (WEB_ADS.testMode) s.setAttribute('data-adbreak-test', 'on');
  document.head.appendChild(s);
  w.adConfig({ preloadAdBreaks: 'on', sound: 'on' });

  let bannerEl: HTMLElement | null = null;
  return {
    ...base,
    showBanner() {
      if (!WEB_ADS.bannerSlotId || bannerEl) return;
      bannerEl = document.createElement('div');
      bannerEl.className = 'web-banner';
      bannerEl.innerHTML = `<ins class="adsbygoogle" style="display:block;width:100%;height:60px" data-ad-client="${WEB_ADS.adsenseClientId}" data-ad-slot="${WEB_ADS.bannerSlotId}"></ins>`;
      document.body.appendChild(bannerEl);
      try {
        (w.adsbygoogle = w.adsbygoogle || []).push({});
      } catch {
        // ignore ad errors
      }
      setBannerHeightVar(60);
    },
    hideBanner() {
      bannerEl?.remove();
      bannerEl = null;
      setBannerHeightVar(0);
    },
    showInterstitial(): Promise<void> {
      return new Promise<void>((resolve) => {
        const timer = window.setTimeout(resolve, 8000);
        w.adBreak({
          type: 'next',
          name: 'next-level',
          adBreakDone: () => {
            window.clearTimeout(timer);
            resolve();
          },
        });
      });
    },
    showRewarded(): Promise<boolean> {
      return new Promise<boolean>((resolve) => {
        let earned = false;
        const timer = window.setTimeout(() => resolve(false), 60000);
        w.adBreak({
          type: 'reward',
          name: 'bonus-reward',
          beforeReward: (showAd: () => void) => showAd(),
          adViewed: () => {
            earned = true;
          },
          adBreakDone: () => {
            window.clearTimeout(timer);
            resolve(earned);
          },
        });
      });
    },
  };
}

export function initGameBridge(): GameBridge {
  if (!window.GameBridge) {
    const useMock = new URLSearchParams(window.location.search).has('mockads');
    window.GameBridge = useMock ? createMockBridge() : createWebBridge();
  }
  window.addEventListener('gamebridge:banner', (ev: Event) => {
    const custom = ev as CustomEvent<{ height?: number }>;
    const h = custom.detail?.height ?? 0;
    setBannerHeightVar(h);
  });
  return window.GameBridge;
}

export function getBridgeConfig(): BridgeConfig {
  const bridge = window.GameBridge;
  if (!bridge || !bridge.config) return { ...AD_DEFAULTS };
  return {
    adsEnabled: bridge.config.adsEnabled ?? AD_DEFAULTS.adsEnabled,
    interstitialEvery: bridge.config.interstitialEvery ?? AD_DEFAULTS.interstitialEvery,
    interstitialMinGapSec: bridge.config.interstitialMinGapSec ?? AD_DEFAULTS.interstitialMinGapSec,
    firstInterstitialLevel: bridge.config.firstInterstitialLevel ?? AD_DEFAULTS.firstInterstitialLevel,
  };
}

let winsSinceInterstitial = 0;
let lastInterstitialMs = 0;
let lastRewardedMs = 0;
let bannerShownOnce = false;

export function ensureBannerShownOnce() {
  if (bannerShownOnce) return;
  const cfg = getBridgeConfig();
  if (!cfg.adsEnabled) return;
  bannerShownOnce = true;
  window.GameBridge?.showBanner();
}

export function recordLevelWin() {
  winsSinceInterstitial += 1;
}

export function recordRewardedWatched() {
  lastRewardedMs = Date.now();
}

export async function maybeShowInterstitialOnNext(
  completedLevel: number,
  rewardedJustWatchedOnWinScreen: boolean
): Promise<void> {
  const bridge = window.GameBridge;
  const cfg = getBridgeConfig();
  if (!bridge || !cfg.adsEnabled) return;
  if (rewardedJustWatchedOnWinScreen) return;
  if (Date.now() - lastRewardedMs < 15000) return;
  if (completedLevel < cfg.firstInterstitialLevel) return;
  if (winsSinceInterstitial < cfg.interstitialEvery) return;
  const elapsedSec = lastInterstitialMs === 0 ? Infinity : (Date.now() - lastInterstitialMs) / 1000;
  if (elapsedSec < cfg.interstitialMinGapSec) return;

  winsSinceInterstitial = 0;
  lastInterstitialMs = Date.now();
  try {
    await bridge.showInterstitial();
  } catch {
    // Resolve cleanly even if native ad fails
  }
}

export async function requestRewardedAd(): Promise<boolean> {
  const bridge = window.GameBridge;
  const cfg = getBridgeConfig();
  if (!bridge || !cfg.adsEnabled) return false;
  try {
    const earned = await bridge.showRewarded();
    if (earned) {
      recordRewardedWatched();
    }
    return Boolean(earned);
  } catch {
    return false;
  }
}
