import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { loadRemoteConfig } from './bridge/remoteConfig';
import {
  ensureBannerShownOnce,
  getBridgeConfig,
  initGameBridge,
  requestRewardedAd,
} from './bridge/gameBridge';
import { DailyRewardDialog, ExitDialog, SettingsDialog } from './components/Dialogs';
import { GameScreen } from './components/GameScreen';
import { HomeScreen } from './components/HomeScreen';
import { LevelMapScreen } from './components/LevelMapScreen';
import { MockAdOverlay } from './components/MockAdOverlay';
import { SkinPickerScreen } from './components/SkinPickerScreen';
import { SplashScreen } from './components/SplashScreen';
import { COIN_PRICES, MAX_LEVEL, REWARDS, SKIN_PRICES } from './config';
import {
  getDefaultSaveData,
  getTodayKey,
  isDailyRewardAvailable,
  loadSaveData,
  persistSaveData,
} from './storage/saveManager';
import type { GameModeId, GameSettings, SaveData, ScreenName, SkinId } from './types';

// Ensure GameBridge is initialized synchronously before first render
initGameBridge();
void loadRemoteConfig();

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<ScreenName>('splash');
  const [activeMode, setActiveMode] = useState<GameModeId>(() => save.lastMode);
  const [activeLevel, setActiveLevel] = useState<number>(() => save.currentLevel[save.lastMode] ?? 1);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [paused, setPaused] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const gameDialogBackRef = useRef<(() => boolean) | null>(null);

  const adsEnabled = getBridgeConfig().adsEnabled;

  // Persist save changes
  useEffect(() => {
    persistSaveData(save);
  }, [save]);

  // Sync audio & haptics configuration
  useEffect(() => {
    soundEngine.configure(save.settings);
  }, [save.settings]);

  // PC: Esc acts as the Android back button
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.dispatchEvent(new CustomEvent('gamebridge:back'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Unlock Web Audio on first user interaction
  useEffect(() => {
    const unlockOnce = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    return () => window.removeEventListener('pointerdown', unlockOnce);
  }, []);

  // Show banner once when Home screen first appears
  useEffect(() => {
    if (screen === 'home') {
      ensureBannerShownOnce();
    }
  }, [screen]);

  // Pause/Resume on visibilitychange & gamebridge:pause / gamebridge:resume
  useEffect(() => {
    const handlePause = () => {
      setPaused(true);
      soundEngine.setPaused(true);
    };
    const handleResume = () => {
      setPaused(false);
      soundEngine.setPaused(false);
    };
    const handleVisibility = () => {
      if (document.hidden) handlePause();
      else handleResume();
    };

    window.addEventListener('gamebridge:pause', handlePause);
    window.addEventListener('gamebridge:resume', handleResume);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('gamebridge:pause', handlePause);
      window.removeEventListener('gamebridge:resume', handleResume);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Android Back Button handling via gamebridge:back
  useEffect(() => {
    const handleBack = () => {
      if (exitOpen) {
        setExitOpen(false);
        return;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (dailyOpen) {
        setDailyOpen(false);
        return;
      }
      if (screen === 'game' && gameDialogBackRef.current?.()) {
        return;
      }
      if (screen === 'game') {
        setScreen('map');
        return;
      }
      if (screen === 'skins') {
        setScreen('map');
        return;
      }
      if (screen === 'map') {
        setScreen('home');
        return;
      }
      if (screen === 'home') {
        setExitOpen(true);
      }
    };

    window.addEventListener('gamebridge:back', handleBack);
    return () => window.removeEventListener('gamebridge:back', handleBack);
  }, [screen, settingsOpen, dailyOpen, exitOpen]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2400);
  }, []);

  const handleCoinsChange = useCallback((delta: number) => {
    setSave((prev) => ({
      ...prev,
      coins: Math.max(0, prev.coins + delta),
    }));
  }, []);

  const handleLevelComplete = useCallback((mode: GameModeId, level: number, stars: number) => {
    setSave((prev) => {
      const prevBest = prev.stars[mode]?.[level] ?? 0;
      const nextBest = Math.max(prevBest, stars);
      const curUnlocked = prev.currentLevel[mode] ?? 1;
      const nextCurrent = level >= curUnlocked ? Math.min(MAX_LEVEL, level + 1) : curUnlocked;

      return {
        ...prev,
        lastMode: mode,
        currentLevel: {
          ...prev.currentLevel,
          [mode]: nextCurrent,
        },
        stars: {
          ...prev.stars,
          [mode]: {
            ...(prev.stars[mode] ?? {}),
            [level]: nextBest,
          },
        },
      };
    });
  }, []);

  const handlePlayQuick = () => {
    soundEngine.play('tap');
    const mode = save.lastMode;
    const lv = save.currentLevel[mode] ?? 1;
    setActiveMode(mode);
    setActiveLevel(lv);
    setScreen('game');
  };

  const handleSelectMode = (mode: GameModeId) => {
    soundEngine.play('tap');
    setActiveMode(mode);
    setSave((prev) => ({ ...prev, lastMode: mode }));
    setScreen('map');
  };

  const handleStartLevel = (lv: number) => {
    soundEngine.play('tap');
    setActiveLevel(lv);
    setSave((prev) => ({ ...prev, lastMode: activeMode }));
    setScreen('game');
  };

  const handleSelectSkin = (skin: SkinId) => {
    soundEngine.play('tap');
    setSave((prev) => ({
      ...prev,
      selectedSkin: {
        ...prev.selectedSkin,
        [activeMode]: skin,
      },
    }));
  };

  const handleUnlockSkinCoins = (skin: SkinId) => {
    const skinPrice = SKIN_PRICES[skin] ?? COIN_PRICES.skinUnlock;
    if (save.coins < skinPrice) {
      soundEngine.play('invalid');
      showToast('Not enough coins');
      return;
    }
    soundEngine.play('coin');
    setSave((prev) => ({
      ...prev,
      coins: prev.coins - skinPrice,
      unlockedSkins: prev.unlockedSkins.includes(skin)
        ? prev.unlockedSkins
        : [...prev.unlockedSkins, skin],
      selectedSkin: {
        ...prev.selectedSkin,
        [activeMode]: skin,
      },
    }));
    showToast('Skin unlocked!');
  };

  const handleUnlockSkinAd = async (skin: SkinId) => {
    const earned = await requestRewardedAd();
    if (!earned) {
      showToast('Ad not ready, try again');
      return;
    }
    soundEngine.play('coin');
    setSave((prev) => ({
      ...prev,
      unlockedSkins: prev.unlockedSkins.includes(skin)
        ? prev.unlockedSkins
        : [...prev.unlockedSkins, skin],
      selectedSkin: {
        ...prev.selectedSkin,
        [activeMode]: skin,
      },
    }));
    showToast('Skin unlocked!');
  };

  const handleUpdateSetting = <K extends keyof GameSettings>(
    key: K,
    value: GameSettings[K]
  ) => {
    soundEngine.play('tap');
    setSave((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        [key]: value,
      },
    }));
  };

  const handleResetProgress = () => {
    soundEngine.play('tap');
    const fresh = getDefaultSaveData();
    setSave(fresh);
    setActiveMode(fresh.lastMode);
    setActiveLevel(1);
    showToast('Progress reset');
  };

  const handleClaimDaily = (multiplier: number) => {
    const amount = REWARDS.dailyRewardCoins * multiplier;
    soundEngine.play('coin');
    setSave((prev) => ({
      ...prev,
      coins: prev.coins + amount,
      lastDailyRewardDate: getTodayKey(),
    }));
    setDailyOpen(false);
    showToast(`+${amount} coins claimed!`);
  };

  const handleClaimDailyTripleAd = async () => {
    const earned = await requestRewardedAd();
    if (!earned) {
      showToast('Ad not ready, try again');
      return;
    }
    handleClaimDaily(REWARDS.dailyRewardAdMultiplier);
  };

  return (
    <div className="app-shell">
      <div className="bg-blobs" aria-hidden="true">
        <div className="bg-blob bg-blob-1" />
        <div className="bg-blob bg-blob-2" />
      </div>

      {screen === 'splash' && (
        <SplashScreen onDone={() => setScreen('home')} />
      )}

      {screen === 'home' && (
        <HomeScreen
          save={save}
          onPlayQuick={handlePlayQuick}
          onSelectMode={handleSelectMode}
          onOpenSettings={() => {
            soundEngine.play('tap');
            setSettingsOpen(true);
          }}
          onOpenDailyReward={() => {
            soundEngine.play('tap');
            setDailyOpen(true);
          }}
        />
      )}

      {screen === 'map' && (
        <LevelMapScreen
          mode={activeMode}
          save={save}
          onBack={() => {
            soundEngine.play('tap');
            setScreen('home');
          }}
          onOpenSkins={() => {
            soundEngine.play('tap');
            setScreen('skins');
          }}
          onStartLevel={handleStartLevel}
        />
      )}

      {screen === 'skins' && (
        <SkinPickerScreen
          mode={activeMode}
          save={save}
          adsEnabled={adsEnabled}
          onBack={() => {
            soundEngine.play('tap');
            setScreen('map');
          }}
          onSelectSkin={handleSelectSkin}
          onUnlockSkinCoins={handleUnlockSkinCoins}
          onUnlockSkinAd={handleUnlockSkinAd}
        />
      )}

      {screen === 'game' && (
        <GameScreen
          mode={activeMode}
          level={activeLevel}
          save={save}
          adsEnabled={adsEnabled}
          paused={paused}
          onBack={() => {
            soundEngine.play('tap');
            setScreen('map');
          }}
          onCoinsChange={handleCoinsChange}
          onLevelComplete={handleLevelComplete}
          onChangeLevel={(lv) => setActiveLevel(lv)}
          onShowToast={showToast}
          registerDialogBackHandler={(fn) => {
            gameDialogBackRef.current = fn;
          }}
        />
      )}

      {settingsOpen && (
        <SettingsDialog
          settings={save.settings}
          onUpdateSetting={handleUpdateSetting}
          onResetProgress={handleResetProgress}
          onClose={() => {
            soundEngine.play('tap');
            setSettingsOpen(false);
          }}
        />
      )}

      {dailyOpen && (
        <DailyRewardDialog
          available={isDailyRewardAvailable(save)}
          adsEnabled={adsEnabled}
          onClaimNormal={() => handleClaimDaily(1)}
          onClaimTripleAd={handleClaimDailyTripleAd}
          onClose={() => {
            soundEngine.play('tap');
            setDailyOpen(false);
          }}
        />
      )}

      {exitOpen && (
        <ExitDialog
          onConfirmExit={() => {
            setExitOpen(false);
            window.GameBridge?.exitApp();
          }}
          onCancel={() => {
            soundEngine.play('tap');
            setExitOpen(false);
          }}
        />
      )}

      {toast && (
        <div className="toast-pill" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      <MockAdOverlay />
    </div>
  );
}
