import { MAX_LEVEL, SAVE_STORAGE_KEY } from '../config';
import type { GameModeId, SaveData, SkinId } from '../types';

const VALID_MODES: GameModeId[] = ['classic', 'water', 'mystery', 'timerush'];

const VALID_SKINS: SkinId[] = [
  'classic_marbles',
  'classic_candy',
  'water_neon',
  'water_juice',
  'mystery_gems',
  'mystery_galaxy',
  'timerush_arcade',
  'timerush_gold',
];

export function getDefaultSaveData(): SaveData {
  return {
    coins: 100,
    lastMode: 'classic',
    currentLevel: {
      classic: 1,
      water: 1,
      mystery: 1,
      timerush: 1,
    },
    stars: {
      classic: {},
      water: {},
      mystery: {},
      timerush: {},
    },
    unlockedSkins: ['classic_marbles', 'water_neon', 'mystery_gems', 'timerush_arcade'],
    selectedSkin: {
      classic: 'classic_marbles',
      water: 'water_neon',
      mystery: 'mystery_gems',
      timerush: 'timerush_arcade',
    },
    settings: {
      sound: true,
      music: false,
      haptics: true,
      colorBlind: false,
    },
    lastDailyRewardDate: null,
  };
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function loadSaveData(): SaveData {
  const defaults = getDefaultSaveData();
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return defaults;

    const coins =
      typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
        ? Math.floor(parsed.coins)
        : defaults.coins;

    const lastMode: GameModeId =
      typeof parsed.lastMode === 'string' && VALID_MODES.includes(parsed.lastMode as GameModeId)
        ? (parsed.lastMode as GameModeId)
        : defaults.lastMode;

    const currentLevel = { ...defaults.currentLevel };
    if (isRecord(parsed.currentLevel)) {
      for (const m of VALID_MODES) {
        const lv = parsed.currentLevel[m];
        if (typeof lv === 'number' && Number.isFinite(lv) && lv >= 1 && lv <= MAX_LEVEL) {
          currentLevel[m] = Math.floor(lv);
        }
      }
    }

    const stars = { ...defaults.stars };
    const parsedStars = parsed.stars;
    if (isRecord(parsedStars)) {
      for (const m of VALID_MODES) {
        const modeStars = parsedStars[m];
        if (isRecord(modeStars)) {
          const clean: Record<number, number> = {};
          for (const [k, v] of Object.entries(modeStars)) {
            const numLv = Number(k);
            if (
              Number.isInteger(numLv) &&
              numLv >= 1 &&
              numLv <= MAX_LEVEL &&
              typeof v === 'number' &&
              v >= 1 &&
              v <= 3
            ) {
              clean[numLv] = Math.floor(v);
            }
          }
          stars[m] = clean;
        }
      }
    }

    const unlockedSet = new Set<SkinId>(defaults.unlockedSkins);
    if (Array.isArray(parsed.unlockedSkins)) {
      for (const s of parsed.unlockedSkins) {
        if (typeof s === 'string' && VALID_SKINS.includes(s as SkinId)) {
          unlockedSet.add(s as SkinId);
        }
      }
    }

    const selectedSkin = { ...defaults.selectedSkin };
    if (isRecord(parsed.selectedSkin)) {
      for (const m of VALID_MODES) {
        const sk = parsed.selectedSkin[m];
        if (typeof sk === 'string' && unlockedSet.has(sk as SkinId) && sk.startsWith(m)) {
          selectedSkin[m] = sk as SkinId;
        }
      }
    }

    const settings = { ...defaults.settings };
    if (isRecord(parsed.settings)) {
      if (typeof parsed.settings.sound === 'boolean') settings.sound = parsed.settings.sound;
      if (typeof parsed.settings.music === 'boolean') settings.music = parsed.settings.music;
      if (typeof parsed.settings.haptics === 'boolean') settings.haptics = parsed.settings.haptics;
      if (typeof parsed.settings.colorBlind === 'boolean') settings.colorBlind = parsed.settings.colorBlind;
    }

    const lastDailyRewardDate =
      typeof parsed.lastDailyRewardDate === 'string' ? parsed.lastDailyRewardDate : null;

    return {
      coins,
      lastMode,
      currentLevel,
      stars,
      unlockedSkins: Array.from(unlockedSet),
      selectedSkin,
      settings,
      lastDailyRewardDate,
    };
  } catch {
    return defaults;
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isDailyRewardAvailable(data: SaveData): boolean {
  return data.lastDailyRewardDate !== getTodayKey();
}
