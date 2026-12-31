import { REMOTE_CONFIG, REWARDS } from '../config';

const CACHE_KEY = 'hsr_remote_cfg_v1';

export const SOCIAL_KEYS = ['youtube', 'instagram', 'facebook', 'telegram', 'whatsapp', 'website'] as const;
export type SocialKey = (typeof SOCIAL_KEYS)[number];
/** Links filled from the admin panel. Only https links are kept. */
export const socialLinks: Partial<Record<SocialKey, string>> = {};

type Remote = Partial<{
  social: Partial<Record<SocialKey, string>>;
  adsEnabled: boolean;
  interstitialEvery: number;
  interstitialMinGapSec: number;
  firstInterstitialLevel: number;
  baseWinCoins: number;
  coinsPerStar: number;
  dailyRewardCoins: number;
  undoAdCount: number;
  timeRushBonusSec: number;
}>;

const NUMBER_KEYS = [
  'interstitialEvery',
  'interstitialMinGapSec',
  'firstInterstitialLevel',
  'baseWinCoins',
  'coinsPerStar',
  'dailyRewardCoins',
  'undoAdCount',
  'timeRushBonusSec',
] as const;

function applyRemote(r: Remote) {
  if (r.social) {
    for (const k of SOCIAL_KEYS) {
      const v = r.social[k];
      if (typeof v === 'string' && /^https:\/\/[^\s]+$/.test(v)) socialLinks[k] = v;
      else delete socialLinks[k];
    }
  }
  const bridge = window.GameBridge;
  if (bridge?.config) {
    // Admin can switch ads off, but cannot switch on ads the app does not have.
    if (typeof r.adsEnabled === 'boolean') bridge.config.adsEnabled = bridge.config.adsEnabled && r.adsEnabled;
    if (r.interstitialEvery !== undefined) bridge.config.interstitialEvery = r.interstitialEvery;
    if (r.interstitialMinGapSec !== undefined) bridge.config.interstitialMinGapSec = r.interstitialMinGapSec;
    if (r.firstInterstitialLevel !== undefined) bridge.config.firstInterstitialLevel = r.firstInterstitialLevel;
  }
  if (r.baseWinCoins !== undefined) REWARDS.baseWinCoins = r.baseWinCoins;
  if (r.coinsPerStar !== undefined) REWARDS.coinsPerStar = r.coinsPerStar;
  if (r.dailyRewardCoins !== undefined) REWARDS.dailyRewardCoins = r.dailyRewardCoins;
  if (r.undoAdCount !== undefined) REWARDS.undoAdCount = r.undoAdCount;
  if (r.timeRushBonusSec !== undefined) REWARDS.timeRushBonusSec = r.timeRushBonusSec;
}

function parseDoc(doc: { fields?: Record<string, Record<string, string | boolean>> }): Remote {
  const f = doc.fields ?? {};
  const out: Remote = {};
  if (typeof f.adsEnabled?.booleanValue === 'boolean') out.adsEnabled = f.adsEnabled.booleanValue as boolean;
  for (const k of NUMBER_KEYS) {
    const raw = f[k]?.integerValue ?? f[k]?.doubleValue;
    const n = Number(raw);
    if (raw !== undefined && Number.isFinite(n) && n >= 0 && n <= 100000) out[k] = Math.round(n);
  }
  const social: Partial<Record<SocialKey, string>> = {};
  for (const k of SOCIAL_KEYS) {
    const v = f['social_' + k]?.stringValue;
    if (typeof v === 'string' && v) social[k] = v;
  }
  out.social = social;
  return out;
}

/** Applies the last saved settings at once, then refreshes them from Firestore. Never throws. */
export async function loadRemoteConfig(): Promise<void> {
  try {
    const cached = window.localStorage.getItem(CACHE_KEY);
    if (cached) applyRemote(JSON.parse(cached) as Remote);
  } catch {
    // storage unavailable
  }
  if (!REMOTE_CONFIG.projectId) return;
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), REMOTE_CONFIG.timeoutMs);
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${REMOTE_CONFIG.projectId}/databases/(default)/documents/config/main`,
      { signal: ctrl.signal }
    );
    window.clearTimeout(timer);
    if (!res.ok) return;
    const remote = parseDoc(await res.json());
    applyRemote(remote);
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify(remote));
    } catch {
      // ignore
    }
  } catch {
    // offline or blocked: keep defaults / cached values
  }
}
