import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getModeMeta, MAX_LEVEL } from '../config';
import type { GameModeId, SaveData } from '../types';
import { BackIcon, CoinIcon, LockIcon, PaletteIcon, StarIcon } from './Icons';

interface LevelMapScreenProps {
  mode: GameModeId;
  save: SaveData;
  onBack: () => void;
  onOpenSkins: () => void;
  onStartLevel: (level: number) => void;
}

const CHAPTER_SIZE = 100;

export const LevelMapScreen: React.FC<LevelMapScreenProps> = ({
  mode,
  save,
  onBack,
  onOpenSkins,
  onStartLevel,
}) => {
  const modeMeta = getModeMeta(mode);
  const currentLevel = save.currentLevel[mode] ?? 1;
  const modeStars = save.stars[mode] ?? {};
  const initialChapter = Math.floor((currentLevel - 1) / CHAPTER_SIZE);
  const [chapter, setChapter] = useState(initialChapter);
  const currentRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setChapter(Math.floor((currentLevel - 1) / CHAPTER_SIZE));
  }, [mode, currentLevel]);

  useEffect(() => {
    if (currentRef.current) {
      currentRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [chapter, mode]);

  const chapters = useMemo(() => {
    const count = Math.ceil(MAX_LEVEL / CHAPTER_SIZE);
    return Array.from({ length: count }, (_, idx) => ({
      index: idx,
      start: idx * CHAPTER_SIZE + 1,
      end: Math.min(MAX_LEVEL, (idx + 1) * CHAPTER_SIZE),
    }));
  }, []);

  const levelsInChapter = useMemo(() => {
    const start = chapter * CHAPTER_SIZE + 1;
    const end = Math.min(MAX_LEVEL, (chapter + 1) * CHAPTER_SIZE);
    const arr: number[] = [];
    for (let lv = start; lv <= end; lv++) arr.push(lv);
    return arr;
  }, [chapter]);

  return (
    <div className="screen map-screen">
      <header className="top-bar">
        <div className="top-bar-left">
          <button type="button" className="icon-btn" onClick={onBack} aria-label="Back">
            <BackIcon size={22} />
          </button>
          <div className="header-title-group">
            <h1 className="header-title">{modeMeta.name}</h1>
          </div>
        </div>

        <div className="top-bar-right">
          <button
            type="button"
            className="btn-chip"
            onClick={onOpenSkins}
          >
            <PaletteIcon size={18} />
            <span>Skins</span>
          </button>
          <div className="coins-pill" aria-label={`Coins: ${save.coins}`}>
            <CoinIcon size={18} />
            <span className="tabular-nums">{save.coins.toLocaleString()}</span>
          </div>
        </div>
      </header>

      <div className="chapter-strip" role="tablist" aria-label="Level Ranges">
        {chapters.map((c) => {
          const unlocked = currentLevel >= c.start;
          return (
            <button
              key={c.index}
              type="button"
              role="tab"
              aria-selected={chapter === c.index}
              className={`chapter-tab ${chapter === c.index ? 'active' : ''}`}
              onClick={() => setChapter(c.index)}
              style={{ opacity: unlocked ? 1 : 0.6 }}
            >
              {c.start}–{c.end}
            </button>
          );
        })}
      </div>

      <div className="map-scroll">
        <div className="level-grid">
          {levelsInChapter.map((lv) => {
            const isCurrent = lv === currentLevel;
            const isUnlocked = lv <= currentLevel;
            const earnedStars = modeStars[lv] ?? 0;

            return (
              <button
                key={lv}
                ref={isCurrent ? currentRef : undefined}
                type="button"
                disabled={!isUnlocked}
                onClick={() => onStartLevel(lv)}
                className={`level-bubble ${isCurrent ? 'current' : ''} ${
                  isUnlocked ? 'unlocked' : 'locked'
                }`}
                style={
                  isCurrent
                    ? ({ '--mode-accent': modeMeta.accent } as React.CSSProperties)
                    : undefined
                }
                aria-label={`Level ${lv}${isUnlocked ? '' : ' locked'}`}
              >
                {isUnlocked ? (
                  <>
                    <span className="level-num tabular-nums">{lv}</span>
                    <span className="level-stars">
                      {[1, 2, 3].map((s) => (
                        <StarIcon key={s} size={11} filled={earnedStars >= s} />
                      ))}
                    </span>
                  </>
                ) : (
                  <>
                    <LockIcon size={14} />
                    <span className="level-num-locked tabular-nums">{lv}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
