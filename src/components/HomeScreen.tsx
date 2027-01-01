import { BrandEmblem } from './BrandEmblem';
import React, { useEffect, useRef } from 'react';
import { GAME_NAME, MAX_LEVEL, MODES, STUDIO_NAME } from '../config';
import { renderMiniPreview } from '../canvas/renderer';
import { isDailyRewardAvailable } from '../storage/saveManager';
import type { GameModeId, SaveData, SkinId } from '../types';
import { CoinIcon, GearIcon, GiftIcon, PlayIcon } from './Icons';

interface ModePreviewCanvasProps {
  mode: GameModeId;
  skin: SkinId;
  colorBlind: boolean;
}

const ModePreviewCanvas: React.FC<ModePreviewCanvasProps> = ({ mode, skin, colorBlind }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastDraw = 0;
    let visible = true;
    const io = new IntersectionObserver((es) => { visible = es[0]?.isIntersecting ?? true; });
    io.observe(canvas);
    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      // ~24 fps and only while on screen and the app is in front
      if (!visible || document.hidden || now - lastDraw < 41) return;
      lastDraw = now;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(120, Math.round(rect.width));
      const h = Math.max(84, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderMiniPreview(ctx, mode, skin, w, h, now / 1000, colorBlind);
    };

    rafId = requestAnimationFrame(render);
    return () => { cancelAnimationFrame(rafId); io.disconnect(); };
  }, [mode, skin, colorBlind]);

  return <canvas ref={canvasRef} className="mode-preview-canvas" />;
};

interface HomeScreenProps {
  save: SaveData;
  onPlayQuick: () => void;
  onSelectMode: (mode: GameModeId) => void;
  onOpenSettings: () => void;
  onOpenDailyReward: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  save,
  onPlayQuick,
  onSelectMode,
  onOpenSettings,
  onOpenDailyReward,
}) => {
  const dailyAvailable = isDailyRewardAvailable(save);
  const lastModeMeta = MODES.find((m) => m.id === save.lastMode) ?? MODES[0];
  const lastModeLevel = save.currentLevel[lastModeMeta.id] ?? 1;

  return (
    <div className="screen home-screen">
      <header className="top-bar">
        <div className="top-bar-left">
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenSettings}
            aria-label="Settings"
          >
            <GearIcon size={22} />
          </button>
          <button
            type="button"
            className={`icon-btn ${dailyAvailable ? 'gift-available' : ''}`}
            onClick={onOpenDailyReward}
            aria-label="Daily Reward"
          >
            <GiftIcon size={22} />
            {dailyAvailable && <span className="notif-pip" aria-hidden="true" />}
          </button>
        </div>

        <div className="coins-pill" aria-label={`Coins: ${save.coins}`}>
          <CoinIcon size={20} />
          <span className="tabular-nums">{save.coins.toLocaleString()}</span>
        </div>
      </header>

      <main className="home-content">
        <div className="home-hero">
          <BrandEmblem size={92} />
          <h1 className="home-title">{GAME_NAME}</h1>
          <button type="button" className="btn-primary play-hero-btn" onClick={onPlayQuick}>
            <PlayIcon size={22} />
            <span>
              PLAY · {lastModeMeta.shortName.toUpperCase()} LV. {lastModeLevel}
            </span>
          </button>
        </div>

        <section className="mode-grid" aria-label="Game Modes">
          {MODES.map((mode) => {
            const lv = save.currentLevel[mode.id] ?? 1;
            const completedCount = Math.max(0, lv - 1);
            const pct = Math.min(100, Math.max(2, (completedCount / MAX_LEVEL) * 100));
            const selectedSkin = save.selectedSkin[mode.id];

            return (
              <button
                key={mode.id}
                type="button"
                className="mode-card"
                onClick={() => onSelectMode(mode.id)}
              >
                <div className="mode-preview-wrap">
                  <ModePreviewCanvas
                    mode={mode.id}
                    skin={selectedSkin}
                    colorBlind={save.settings.colorBlind}
                  />
                </div>
                <div className="mode-card-body">
                  <div className="mode-card-title">{mode.name}</div>
                  <div className="mode-card-meta">Level {lv} / {MAX_LEVEL}</div>
                  <div className="mode-progress-track">
                    <div
                      className="mode-progress-fill"
                      style={{ width: `${pct}%`, background: mode.accent }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </section>
        <footer className="home-footer">© {new Date().getFullYear()} {STUDIO_NAME}</footer>
      </main>
    </div>
  );
};
