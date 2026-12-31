export type GameModeId = 'classic' | 'water' | 'mystery' | 'timerush';

export type SkinId =
  | 'classic_marbles'
  | 'classic_candy'
  | 'water_neon'
  | 'water_juice'
  | 'mystery_gems'
  | 'mystery_galaxy'
  | 'timerush_arcade'
  | 'timerush_gold';

export interface ModeMeta {
  id: GameModeId;
  index: number;
  name: string;
  shortName: string;
  subtitle: string;
  accent: string;
  skins: [SkinId, SkinId];
}

export interface SkinMeta {
  id: SkinId;
  mode: GameModeId;
  name: string;
  description: string;
  free: boolean;
  accent: string;
  bgTop: string;
  bgBottom: string;
}

export interface GameSettings {
  sound: boolean;
  music: boolean;
  haptics: boolean;
  colorBlind: boolean;
}

export interface SaveData {
  coins: number;
  lastMode: GameModeId;
  currentLevel: Record<GameModeId, number>;
  stars: Record<GameModeId, Record<number, number>>;
  unlockedSkins: SkinId[];
  selectedSkin: Record<GameModeId, SkinId>;
  settings: GameSettings;
  lastDailyRewardDate: string | null;
}

export interface MoveRecord {
  from: number;
  to: number;
  count: number;
  revealedBefore: boolean;
}

export interface GeneratedLevel {
  mode: GameModeId;
  level: number;
  colors: number;
  tubes: number[][];
  parMoves: number;
  initialHint: { from: number; to: number } | null;
}

export interface BridgeConfig {
  adsEnabled: boolean;
  interstitialEvery: number;
  interstitialMinGapSec: number;
  firstInterstitialLevel: number;
}

export interface GameBridge {
  isNative: boolean;
  showBanner(): void;
  hideBanner(): void;
  showInterstitial(): Promise<void>;
  showRewarded(): Promise<boolean>;
  exitApp(): void;
  config: BridgeConfig;
}

declare global {
  interface Window {
    GameBridge?: GameBridge;
  }
}

export type ScreenName = 'splash' | 'home' | 'map' | 'skins' | 'game';
