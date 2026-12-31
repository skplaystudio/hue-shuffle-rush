# Hue Shuffle Rush

By **SK Play Studio**.

An offline-first mobile color-sorting puzzle game built with React, TypeScript, HTML5 Canvas 2D, and Web Audio API.

## Game Modes & Skins

Every mode has 1,000 seeded, solver-verified levels (`Level 1` to `Level 1000`), independent progress, stars, and 2 skins (1st skin free, 2nd skin unlockable for 300 coins or a rewarded ad):

1. **Classic Sort** (`classic`)
   - **Glossy Marbles** (`classic_marbles`): Clear glass tubes with shiny 3D marbles on a deep blue backdrop.
   - **Candy Pop** (`classic_candy`): Rounded candy jars with swirled bonbons on a pastel pink & mint backdrop.
2. **Water Sort** (`water`)
   - **Neon Lab** (`water_neon`): Glowing neon liquids with rising bubbles in lab test tubes.
   - **Fresh Juice** (`water_juice`): Fruity juice glasses with animated wavy liquid surfaces.
3. **Mystery Sort** (`mystery`)
   - **Royal Gems** (`mystery_gems`): Cut faceted gemstones with hidden `?` orbs below.
   - **Galaxy Orbs** (`mystery_galaxy`): Ringed planet orbs over an animated cosmic starfield.
4. **Time Rush** (`timerush`)
   - **Arcade Neon** (`timerush_arcade`): Neon-outlined tubes over a synthwave sunset grid with timer & tube-complete combos.
   - **Gold Rush** (`timerush_gold`): Gold-rimmed tubes with minted coin tokens and warm shimmer.

## Ads & Native Bridge (`window.GameBridge`)

All ad and native phone interactions go strictly through `window.GameBridge` in `src/bridge/gameBridge.ts`:

- **Startup initialization**: `initGameBridge()` installs a browser-preview mock (`Test Banner Ad`, `Test Interstitial Ad`, `Test Rewarded Ad`) if the Android WebView wrapper has not injected `window.GameBridge`.
- **Banner**: `GameBridge.showBanner()` is called once when the Home screen first appears (`Home` -> `ensureBannerShownOnce()`). Height updates listen to `gamebridge:banner` (`event.detail.height`) and update `--ad-h`.
- **Interstitial**: `GameBridge.showInterstitial()` is triggered in `src/components/GameScreen.tsx` (`handleWinNext`) after tapping `NEXT` on the Win screen, respecting `config.adsEnabled`, `firstInterstitialLevel`, `interstitialEvery`, `interstitialMinGapSec`, and never firing right after a rewarded ad.
- **Rewarded**: `GameBridge.showRewarded()` is called via `requestRewardedAd()` for `+1 extra tube`, `+5 undos`, `Hint`, `Skip level`, `x2 coins` on Win screen, `Unlock skin`, `+15s` in Time Rush, `Reveal all` in Mystery mode, and `x3 daily reward`.
- **Lifecycle & Back**: Listens for `gamebridge:back`, `gamebridge:pause`, `gamebridge:resume`, and `document.visibilitychange` in `src/App.tsx`. `Yes` on the Home exit dialog calls `GameBridge.exitApp()`.

## Changing Settings (`src/config.ts`)

All tunable game constants live in `src/config.ts`:
- `GAME_NAME`, `APP_VERSION`, `PRIVACY_URL`, `SAVE_STORAGE_KEY`
- `ITEM_COLORS` (12 high-contrast colors + color-blind symbol shapes)
- `DIFFICULTY_TABLE` (color count & empty tubes per level range)
- `COIN_PRICES` & `REWARDS`
- `AD_DEFAULTS` (`adsEnabled`, `interstitialEvery`, `interstitialMinGapSec`, `firstInterstitialLevel`)
- `MODES` & `SKINS`

## Ads setup

- **Android APK:** the Flutter/WebView wrapper must inject `window.GameBridge` (AdMob banner, interstitial, rewarded). The game already calls it everywhere.
- **Web / PC:** fill `WEB_ADS` in `src/config.ts` (AdSense for Games client id, optional banner slot), set `testMode: false` after approval. With no client id, web ads stay off and rewarded actions fall back to coins.
- Add `?mockads=1` to the URL to see test ads while developing.

## PC controls

Esc = back, Z/U = undo, R = restart, H = hint. Mouse click works like touch.
