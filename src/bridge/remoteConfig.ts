import { COIN_PRICES, REMOTE_CONFIG, REWARDS, SKIN_PRICES } from '../config';

const CACHE_KEY = 'hsr_remote_cfg_v2';
const DOCS = `https://firestore.googleapis.com/v1/projects/${REMOTE_CONFIG.projectId}/databases/(default)/documents`;

export interface SocialLink {
  title: string;
  url: string;
  iconUrl: string;
  order: number;
}

/** Settings from the admin panel (Firestore). All fields are optional. */
export const remoteUi = {
  showTerms: true,
  showPrivacy: true,
  showAbout: true,
  showLicenses: true,
  showContact: true,
  showSocialLinks: true,
  supportEmail: '',
};
export const socialList: SocialLink[] = [];

interface Remote {
  ads?: Partial<{
    enabled: boolean;
    network: string;
    interstitialEvery: number;
    interstitialMinGapSec: number;
    firstInterstitialLevel: number;
  }>;
  rewards?: Partial<{
    baseWinCoins: number;
    coinsPerStar: number;
    dailyRewardCoins: number;
    undoAdCount: number;
    timeRushBonusSec: number;
    winAdMultiplier: number;
    dailyRewardAdMultiplier: number;
    prices: Record<string, number | undefined>;
    skinPrices: Record<string, number | undefined>;
  }>;
  ui?: Partial<typeof remoteUi>;
  social?: SocialLink[];
}

type FsValue = { stringValue?: string; booleanValue?: boolean; integerValue?: string; doubleValue?: number };
type FsFields = Record<string, FsValue>;

const str = (f: FsFields, k: string) => (typeof f[k]?.stringValue === 'string' ? (f[k].stringValue as string) : undefined);
const bool = (f: FsFields, k: string) => (typeof f[k]?.booleanValue === 'boolean' ? (f[k].booleanValue as boolean) : undefined);
function num(f: FsFields, k: string): number | undefined {
  const raw = f[k]?.integerValue ?? f[k]?.doubleValue;
  const n = Number(raw);
  return raw !== undefined && Number.isFinite(n) && n >= 0 && n <= 100000 ? Math.round(n) : undefined;
}
const httpUrl = (v?: string) => (v && /^https?:\/\/[^\s]+$/.test(v) ? v : '');

function applyRemote(r: Remote) {
  const bridge = window.GameBridge;
  if (r.ads && bridge?.config) {
    const a = r.ads;
    // Admin can switch ads off, but cannot switch on ads the app does not have.
    if (a.enabled === false || a.network === 'none') bridge.config.adsEnabled = false;
    if (a.interstitialEvery !== undefined) bridge.config.interstitialEvery = a.interstitialEvery;
    if (a.interstitialMinGapSec !== undefined) bridge.config.interstitialMinGapSec = a.interstitialMinGapSec;
    if (a.firstInterstitialLevel !== undefined) bridge.config.firstInterstitialLevel = a.firstInterstitialLevel;
  }
  if (r.rewards) {
    const w = r.rewards;
    if (w.baseWinCoins !== undefined) REWARDS.baseWinCoins = w.baseWinCoins;
    if (w.coinsPerStar !== undefined) REWARDS.coinsPerStar = w.coinsPerStar;
    if (w.dailyRewardCoins !== undefined) REWARDS.dailyRewardCoins = w.dailyRewardCoins;
    if (w.undoAdCount !== undefined) REWARDS.undoAdCount = w.undoAdCount;
    if (w.timeRushBonusSec !== undefined) REWARDS.timeRushBonusSec = w.timeRushBonusSec;
    if (w.winAdMultiplier !== undefined && w.winAdMultiplier >= 1) REWARDS.winAdMultiplier = w.winAdMultiplier;
    if (w.dailyRewardAdMultiplier !== undefined && w.dailyRewardAdMultiplier >= 1) {
      REWARDS.dailyRewardAdMultiplier = w.dailyRewardAdMultiplier;
    }
    const prices = COIN_PRICES as Record<string, number>;
    for (const [k, v] of Object.entries(w.prices ?? {})) if (v !== undefined && k in prices) prices[k] = v;
    for (const [k, v] of Object.entries(w.skinPrices ?? {})) if (v !== undefined && k in SKIN_PRICES) SKIN_PRICES[k] = v;
  }
  if (r.ui) Object.assign(remoteUi, r.ui);
  if (r.social) {
    socialList.length = 0;
    socialList.push(...r.social);
  }
}

async function getDoc(path: string, signal: AbortSignal): Promise<FsFields | null> {
  const res = await fetch(`${DOCS}/${path}`, { signal });
  if (!res.ok) return null;
  const j = (await res.json()) as { fields?: FsFields };
  return j.fields ?? {};
}

async function fetchAll(): Promise<Remote> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), REMOTE_CONFIG.timeoutMs);
  const safe = async <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
  try {
    const [ads, rewards, vis, contact, links] = await Promise.all([
      safe(getDoc('content/ads', ctrl.signal)),
      safe(getDoc('content/rewards', ctrl.signal)),
      safe(getDoc('content/visibility', ctrl.signal)),
      safe(getDoc('content/contact', ctrl.signal)),
      safe(
        fetch(`${DOCS}/social_links?pageSize=50`, { signal: ctrl.signal }).then((r) =>
          r.ok ? (r.json() as Promise<{ documents?: { fields?: FsFields }[] }>) : null
        )
      ),
    ]);
    const out: Remote = {};
    if (ads) {
      out.ads = {
        enabled: bool(ads, 'enabled'),
        network: str(ads, 'network'),
        interstitialEvery: num(ads, 'interstitial_every'),
        interstitialMinGapSec: num(ads, 'interstitial_gap_sec'),
        firstInterstitialLevel: num(ads, 'first_interstitial_level'),
      };
    }
    if (rewards) {
      out.rewards = {
        baseWinCoins: num(rewards, 'base_win_coins'),
        coinsPerStar: num(rewards, 'coins_per_star'),
        dailyRewardCoins: num(rewards, 'daily_reward_coins'),
        undoAdCount: num(rewards, 'undo_ad_count'),
        timeRushBonusSec: num(rewards, 'time_rush_bonus_sec'),
        winAdMultiplier: num(rewards, 'win_ad_multiplier'),
        dailyRewardAdMultiplier: num(rewards, 'daily_ad_multiplier'),
        prices: {
          extraTube: num(rewards, 'price_extra_tube'),
          moreUndos: num(rewards, 'price_more_undos'),
          hint: num(rewards, 'price_hint'),
          skipLevel: num(rewards, 'price_skip_level'),
          revealMystery: num(rewards, 'price_reveal_mystery'),
          timeRushExtraTime: num(rewards, 'price_time_extra'),
        },
        skinPrices: {
          classic_candy: num(rewards, 'skin_price_classic_candy'),
          water_juice: num(rewards, 'skin_price_water_juice'),
          mystery_galaxy: num(rewards, 'skin_price_mystery_galaxy'),
          timerush_gold: num(rewards, 'skin_price_timerush_gold'),
        },
      };
    }
    const ui: Partial<typeof remoteUi> = {};
    if (vis) {
      for (const k of ['showTerms', 'showPrivacy', 'showAbout', 'showLicenses', 'showContact', 'showSocialLinks'] as const) {
        const v = bool(vis, k);
        if (v !== undefined) ui[k] = v;
      }
    }
    if (contact) ui.supportEmail = (str(contact, 'supportEmail') ?? '').replace(/^mailto:/, '');
    if (Object.keys(ui).length) out.ui = ui;
    if (links) {
      out.social = (links.documents ?? [])
        .map((d) => d.fields ?? {})
        .filter((f) => bool(f, 'enabled') !== false && httpUrl(str(f, 'url')))
        .map((f) => ({
          title: (str(f, 'title') ?? '').slice(0, 50),
          url: httpUrl(str(f, 'url')),
          iconUrl: httpUrl(str(f, 'iconUrl')),
          order: num(f, 'order') ?? 999,
        }))
        .sort((a, b) => a.order - b.order);
    }
    return out;
  } finally {
    window.clearTimeout(timer);
  }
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
    const remote = await fetchAll();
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
