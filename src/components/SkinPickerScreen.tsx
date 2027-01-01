import React, { useEffect, useRef } from 'react';
import { getModeMeta, SKIN_PRICES, SKINS, COIN_PRICES } from '../config';
import { renderMiniPreview } from '../canvas/renderer';
import type { GameModeId, SaveData, SkinId } from '../types';
import { BackIcon, CoinIcon, LockIcon, TvAdIcon } from './Icons';

interface SkinPreviewCanvasProps {
  mode: GameModeId;
  skin: SkinId;
  colorBlind: boolean;
}

const SkinPreviewCanvas: React.FC<SkinPreviewCanvasProps> = ({ mode, skin, colorBlind }) => {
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
      const w = Math.max(180, Math.round(rect.width));
      const h = Math.max(120, Math.round(rect.height));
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

  return <canvas ref={canvasRef} className="skin-preview-canvas" />;
};

interface SkinPickerScreenProps {
  mode: GameModeId;
  save: SaveData;
  adsEnabled: boolean;
  onBack: () => void;
  onSelectSkin: (skin: SkinId) => void;
  onUnlockSkinCoins: (skin: SkinId) => void;
  onUnlockSkinAd: (skin: SkinId) => void;
}

export const SkinPickerScreen: React.FC<SkinPickerScreenProps> = ({
  mode,
  save,
  adsEnabled,
  onBack,
  onSelectSkin,
  onUnlockSkinCoins,
  onUnlockSkinAd,
}) => {
  const modeMeta = getModeMeta(mode);
  const activeSkin = save.selectedSkin[mode];

  return (
    <div className="screen skins-screen">
      <header className="top-bar">
        <div className="top-bar-left">
          <button type="button" className="icon-btn" onClick={onBack} aria-label="Back">
            <BackIcon size={22} />
          </button>
          <h1 className="header-title">{modeMeta.shortName} Skins</h1>
        </div>

        <div className="coins-pill" aria-label={`Coins: ${save.coins}`}>
          <CoinIcon size={18} />
          <span className="tabular-nums">{save.coins.toLocaleString()}</span>
        </div>
      </header>

      <main className="skins-list">
        {modeMeta.skins.map((skinId) => {
          const skin = SKINS[skinId];
          const isUnlocked = skin.free || save.unlockedSkins.includes(skinId);
          const isSelected = activeSkin === skinId;

          return (
            <div
              key={skinId}
              className={`skin-card ${isSelected ? 'selected' : ''}`}
            >
              <div className="skin-preview-box">
                <SkinPreviewCanvas
                  mode={mode}
                  skin={skinId}
                  colorBlind={save.settings.colorBlind}
                />
                {!isUnlocked && (
                  <div className="skin-locked-badge">
                    <LockIcon size={15} />
                    <span>Locked</span>
                  </div>
                )}
              </div>

              <div className="skin-card-footer">
                <div className="skin-info">
                  <div className="skin-name">{skin.name}</div>
                  <div className="skin-desc">{skin.description}</div>
                </div>

                {isUnlocked ? (
                  <button
                    type="button"
                    disabled={isSelected}
                    onClick={() => onSelectSkin(skinId)}
                    className={isSelected ? 'btn-selected' : 'btn-primary'}
                    style={{ minWidth: 120 }}
                  >
                    {isSelected ? 'Selected' : 'Select'}
                  </button>
                ) : (
                  <div className="skin-unlock-actions">
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => onUnlockSkinCoins(skinId)}
                    >
                      <CoinIcon size={18} />
                      <span>Unlock {SKIN_PRICES[skinId] ?? COIN_PRICES.skinUnlock}</span>
                    </button>
                    {adsEnabled && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => onUnlockSkinAd(skinId)}
                      >
                        <TvAdIcon size={18} />
                        <span>Unlock</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </main>
    </div>
  );
};
