import type { GameModeId, ModeMeta, SkinId, SkinMeta } from './types';

export const GAME_NAME = 'Hue Shuffle Rush';
export const APP_VERSION = '1.0.0';
export const STUDIO_NAME = 'SK Play Studio';

// Web / PC ads (Google AdSense for Games). Leave clientId empty to keep ads off on web.
// Android APK ads come from the native wrapper through window.GameBridge (AdMob), not from here.
// Remote settings from the Hue Shuffle Rush admin panel (Firebase Firestore, doc config/main).
// Put the Firebase project id here. Empty = remote settings off, built-in defaults are used.
export const REMOTE_CONFIG = {
  projectId: 'hue-shuffle-rush-admin',
  timeoutMs: 5000,
};

export const WEB_ADS = {
  provider: 'none' as 'none' | 'adsense',
  adsenseClientId: '', // e.g. 'ca-pub-0000000000000000'
  bannerSlotId: '', // optional AdSense display ad unit id for the bottom banner
  testMode: true, // set false after AdSense approves the site
};
// Replace YOUR-PROJECT with your Firebase Hosting project id after deploying the admin_panel folder.
export const PRIVACY_URL = 'https://hue-shuffle-rush-admin.web.app/privacy.html';
export const TERMS_URL = 'https://hue-shuffle-rush-admin.web.app/terms.html';
export const ABOUT_URL = 'https://hue-shuffle-rush-admin.web.app/about.html';
export const LICENSES_URL = 'https://hue-shuffle-rush-admin.web.app/licenses.html';
export const SAVE_STORAGE_KEY = 'hsr_save_v1';

export const TUBE_CAPACITY = 4;
export const MAX_LEVEL = 1000;
export const SOLVER_NODE_LIMIT = 150000;
export const FREE_UNDOS_PER_LEVEL = 5;

export interface ItemColorDef {
  id: number;
  name: string;
  hex: string;
  lightHex: string;
  darkHex: string;
  symbol:
    | 'circle'
    | 'triangle'
    | 'square'
    | 'diamond'
    | 'star'
    | 'cross'
    | 'hexagon'
    | 'ring'
    | 'stripes'
    | 'crescent'
    | 'chevron'
    | 'dots';
}

export const ITEM_COLORS: ItemColorDef[] = [
  { id: 0, name: 'Magenta', hex: '#E91E8C', lightHex: '#F064B0', darkHex: '#9C0F5B', symbol: 'circle' },
  { id: 1, name: 'Coral', hex: '#FF5A4E', lightHex: '#FFA19B', darkHex: '#F11000', symbol: 'triangle' },
  { id: 2, name: 'Amber', hex: '#FFB300', lightHex: '#FFCA4D', darkHex: '#A37300', symbol: 'star' },
  { id: 3, name: 'Yellow', hex: '#F2E34A', lightHex: '#F7EE91', darkHex: '#B8A912', symbol: 'diamond' },
  { id: 4, name: 'Lime', hex: '#8BD43C', lightHex: '#B0E27B', darkHex: '#5C9421', symbol: 'square' },
  { id: 5, name: 'Emerald', hex: '#10B981', lightHex: '#29ECAC', darkHex: '#096546', symbol: 'cross' },
  { id: 6, name: 'Teal', hex: '#0FA3A3', lightHex: '#15E9E9', darkHex: '#074F4F', symbol: 'hexagon' },
  { id: 7, name: 'Sky', hex: '#38BDF8', lightHex: '#82D6FB', darkHex: '#0790CD', symbol: 'ring' },
  { id: 8, name: 'Blue', hex: '#2F6BFF', lightHex: '#7CA1FF', darkHex: '#003DD2', symbol: 'stripes' },
  { id: 9, name: 'Violet', hex: '#8B5CF6', lightHex: '#BFA4FA', darkHex: '#500DE9', symbol: 'crescent' },
  { id: 10, name: 'Rose', hex: '#FFA3C7', lightHex: '#FFC9DD', darkHex: '#D9578F', symbol: 'chevron' },
  { id: 11, name: 'Brown', hex: '#8D5B3A', lightHex: '#BB8059', darkHex: '#4C311F', symbol: 'dots' },
];

export interface DifficultyEntry {
  minLevel: number;
  maxLevel: number;
  colors: number;
  emptyTubes: number;
}

export const DIFFICULTY_TABLE: DifficultyEntry[] = [
  { minLevel: 1, maxLevel: 2, colors: 3, emptyTubes: 2 },
  { minLevel: 3, maxLevel: 5, colors: 4, emptyTubes: 2 },
  { minLevel: 6, maxLevel: 10, colors: 5, emptyTubes: 2 },
  { minLevel: 11, maxLevel: 18, colors: 6, emptyTubes: 2 },
  { minLevel: 19, maxLevel: 30, colors: 7, emptyTubes: 2 },
  { minLevel: 31, maxLevel: 50, colors: 8, emptyTubes: 2 },
  { minLevel: 51, maxLevel: 85, colors: 9, emptyTubes: 2 },
  { minLevel: 86, maxLevel: 140, colors: 10, emptyTubes: 2 },
  { minLevel: 141, maxLevel: 240, colors: 11, emptyTubes: 2 },
  { minLevel: 241, maxLevel: MAX_LEVEL, colors: 12, emptyTubes: 2 },
];

export const COIN_PRICES = {
  extraTube: 100,
  moreUndos: 50,
  hint: 40,
  skipLevel: 150,
  revealMystery: 80,
  timeRushExtraTime: 80,
  skinUnlock: 300,
};

/** Price of each paid skin. Every skin starts at the default; the admin panel can change each one. */
export const SKIN_PRICES: Record<string, number> = {
  classic_candy: COIN_PRICES.skinUnlock,
  water_juice: COIN_PRICES.skinUnlock,
  mystery_galaxy: COIN_PRICES.skinUnlock,
  timerush_gold: COIN_PRICES.skinUnlock,
};

export const REWARDS = {
  baseWinCoins: 10,
  coinsPerStar: 5,
  dailyRewardCoins: 50,
  dailyRewardAdMultiplier: 3,
  winAdMultiplier: 2,
  undoAdCount: 5,
  timeRushBonusSec: 15,
  timeRushTubeCompleteBonusSec: 3,
};

export const AD_DEFAULTS = {
  adsEnabled: true,
  interstitialEvery: 3,
  interstitialMinGapSec: 90,
  firstInterstitialLevel: 3,
};

export const MODES: ModeMeta[] = [
  {
    id: 'classic',
    index: 0,
    name: 'Classic Sort',
    shortName: 'Classic',
    subtitle: 'Sort glossy balls by color',
    accent: '#5CA9FF',
    skins: ['classic_marbles', 'classic_candy'],
  },
  {
    id: 'water',
    index: 1,
    name: 'Water Sort',
    shortName: 'Water',
    subtitle: 'Pour matching liquid layers',
    accent: '#22EE81',
    skins: ['water_neon', 'water_juice'],
  },
  {
    id: 'mystery',
    index: 2,
    name: 'Mystery Sort',
    shortName: 'Mystery',
    subtitle: 'Uncover hidden items below',
    accent: '#556EF7',
    skins: ['mystery_gems', 'mystery_galaxy'],
  },
  {
    id: 'timerush',
    index: 3,
    name: 'Time Rush',
    shortName: 'Time Rush',
    subtitle: 'Beat the clock with combos',
    accent: '#FF0020',
    skins: ['timerush_arcade', 'timerush_gold'],
  },
];

export const SKINS: Record<SkinId, SkinMeta> = {
  classic_marbles: {
    id: 'classic_marbles',
    mode: 'classic',
    name: 'Glossy Marbles',
    description: 'Clear glass tubes with shiny 3D marbles',
    free: true,
    accent: '#3BF6ED',
    bgTop: '#0A3538',
    bgBottom: '#166166',
  },
  classic_candy: {
    id: 'classic_candy',
    mode: 'classic',
    name: 'Candy Pop',
    description: 'Rounded candy jars with swirled bonbons',
    free: false,
    accent: '#DB72F4',
    bgTop: '#271D3B',
    bgBottom: '#1F4233',
  },
  water_neon: {
    id: 'water_neon',
    mode: 'water',
    name: 'Neon Lab',
    description: 'Glowing test tubes with rising bubbles',
    free: true,
    accent: '#22EE81',
    bgTop: '#091C1F',
    bgBottom: '#12383B',
  },
  water_juice: {
    id: 'water_juice',
    mode: 'water',
    name: 'Fresh Juice',
    description: 'Chilled glasses with wavy fruit blends',
    free: false,
    accent: '#53C522',
    bgTop: '#164738',
    bgBottom: '#1F4B26',
  },
  mystery_gems: {
    id: 'mystery_gems',
    mode: 'mystery',
    name: 'Royal Gems',
    description: 'Faceted gemstones on royal velvet',
    free: true,
    accent: '#556EF7',
    bgTop: '#0D1736',
    bgBottom: '#152357',
  },
  mystery_galaxy: {
    id: 'mystery_galaxy',
    mode: 'mystery',
    name: 'Galaxy Orbs',
    description: 'Ringed planet orbs in deep starlight',
    free: false,
    accent: '#63C5F1',
    bgTop: '#051518',
    bgBottom: '#12333A',
  },
  timerush_arcade: {
    id: 'timerush_arcade',
    mode: 'timerush',
    name: 'Arcade Neon',
    description: 'Neon synthwave tubes & sunset glow',
    free: true,
    accent: '#FF3BDF',
    bgTop: '#0B132E',
    bgBottom: '#181247',
  },
  timerush_gold: {
    id: 'timerush_gold',
    mode: 'timerush',
    name: 'Gold Rush',
    description: 'Gold-rimmed tubes with minted coins',
    free: false,
    accent: '#FF330A',
    bgTop: '#1C0808',
    bgBottom: '#380C0C',
  },
};

export function getModeMeta(modeId: GameModeId): ModeMeta {
  return MODES.find((m) => m.id === modeId) ?? MODES[0];
}

export function getDifficultyForLevel(level: number): DifficultyEntry {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, level));
  for (const entry of DIFFICULTY_TABLE) {
    if (clamped >= entry.minLevel && clamped <= entry.maxLevel) {
      return entry;
    }
  }
  return DIFFICULTY_TABLE[DIFFICULTY_TABLE.length - 1];
}

export function getTimeRushDuration(colors: number): number {
  return 45 + colors * 6;
}
