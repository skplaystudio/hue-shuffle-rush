import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  maybeShowInterstitialOnNext,
  recordLevelWin,
  requestRewardedAd,
} from '../bridge/gameBridge';
import {
  computeBoardLayout,
  hitTestTube,
  renderBoard,
  type ActiveMoveAnim,
  type BoardLayout,
  type FloatingText,
  type Particle,
  type RevealAnim,
} from '../canvas/renderer';
import {
  COIN_PRICES,
  FREE_UNDOS_PER_LEVEL,
  getModeMeta,
  getTimeRushDuration,
  ITEM_COLORS,
  MAX_LEVEL,
  REWARDS,
  TUBE_CAPACITY,
} from '../config';
import { generateLevel } from '../engine/levelGen';
import {
  canMoveItem,
  countTopSameColor,
  hasUsefulValidMove,
  isBoardSolved,
  isTubeComplete,
  solvePuzzle,
} from '../engine/solver';
import type { GameModeId, MoveRecord, SaveData } from '../types';
import {
  BackIcon,
  BulbIcon,
  CoinIcon,
  EyeIcon,
  RestartIcon,
  SkipIcon,
  StarIcon,
  TubePlusIcon,
  TvAdIcon,
  UndoIcon,
} from './Icons';

interface GameScreenProps {
  mode: GameModeId;
  level: number;
  save: SaveData;
  adsEnabled: boolean;
  paused: boolean;
  onBack: () => void;
  onCoinsChange: (delta: number) => void;
  onLevelComplete: (mode: GameModeId, level: number, stars: number) => void;
  onChangeLevel: (level: number) => void;
  onShowToast: (msg: string) => void;
  registerDialogBackHandler: (fn: (() => boolean) | null) => void;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vrot: number;
  color: string;
}

export const GameScreen: React.FC<GameScreenProps> = ({
  mode,
  level,
  save,
  adsEnabled,
  paused,
  onBack,
  onCoinsChange,
  onLevelComplete,
  onChangeLevel,
  onShowToast,
  registerDialogBackHandler,
}) => {
  const modeMeta = getModeMeta(mode);
  const skin = save.selectedSkin[mode];

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const confettiCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Mutable simulation state inside ref for smooth 60fps Canvas loop
  const simRef = useRef<{
    tubes: number[][];
    revealed: boolean[][];
    completedCaps: number[];
    selectedTube: number | null;
    selectProgress: number;
    shakeTube: number | null;
    shakeProgress: number;
    moveAnim: ActiveMoveAnim | null;
    revealAnims: RevealAnim[];
    hint: { from: number; to: number } | null;
    particles: Particle[];
    floatingTexts: FloatingText[];
    undoStack: MoveRecord[];
    parMoves: number;
    movesCount: number;
    layout: BoardLayout | null;
    lastFrameMs: number;
    lastCompleteMs: number;
    combo: number;
    extraTubeUsed: boolean;
    mysteryRevealedAll: boolean;
    hasHiddenLeft: boolean;
    timeTotal: number;
    timeLeft: number;
  }>({
    tubes: [],
    revealed: [],
    completedCaps: [],
    selectedTube: null,
    selectProgress: 0,
    shakeTube: null,
    shakeProgress: 0,
    moveAnim: null,
    revealAnims: [],
    hint: null,
    particles: [],
    floatingTexts: [],
    undoStack: [],
    parMoves: 20,
    movesCount: 0,
    layout: null,
    lastFrameMs: 0,
    lastCompleteMs: 0,
    combo: 0,
    extraTubeUsed: false,
    mysteryRevealedAll: false,
    hasHiddenLeft: false,
    timeTotal: 60,
    timeLeft: 60,
  });

  // React UI state synchronized on user actions / level events
  const [undosLeft, setUndosLeft] = useState(FREE_UNDOS_PER_LEVEL);
  const [undoCountAvailable, setUndoCountAvailable] = useState(0);
  const [extraTubeUsed, setExtraTubeUsed] = useState(false);
  const [hasHiddenMystery, setHasHiddenMystery] = useState(false);
  const [hintActive, setHintActive] = useState(false);
  const [timeLeftDisplay, setTimeLeftDisplay] = useState(60);
  const [timeTotalDisplay, setTimeTotalDisplay] = useState(60);

  const [noMovesOpen, setNoMovesOpen] = useState(false);
  const [timesUpOpen, setTimesUpOpen] = useState(false);
  const [winState, setWinState] = useState<{
    stars: number;
    baseCoins: number;
    doubled: boolean;
    rewardedUsed: boolean;
  } | null>(null);
  const [displayedWinCoins, setDisplayedWinCoins] = useState(0);
  const [adBusy, setAdBusy] = useState(false);

  const computeHasHidden = (tubes: number[][], revealed: boolean[][]): boolean => {
    if (mode !== 'mystery') return false;
    for (let i = 0; i < tubes.length; i++) {
      for (let j = 0; j < tubes[i].length; j++) {
        if (!revealed[i]?.[j]) return true;
      }
    }
    return false;
  };

  const initLevelBoard = useCallback(() => {
    const gen = generateLevel(mode, level);
    const tubes = gen.tubes.map((t) => t.slice());
    const revealed = tubes.map((t) =>
      t.map((_, idx) => (mode === 'mystery' ? idx === t.length - 1 : true))
    );
    const completedCaps = tubes.map((t) => (isTubeComplete(t) ? 1 : 0));
    const timeTotal = getTimeRushDuration(gen.colors);

    simRef.current = {
      tubes,
      revealed,
      completedCaps,
      selectedTube: null,
      selectProgress: 0,
      shakeTube: null,
      shakeProgress: 0,
      moveAnim: null,
      revealAnims: [],
      hint: null,
      particles: [],
      floatingTexts: [],
      undoStack: [],
      parMoves: gen.parMoves,
      movesCount: 0,
      layout: simRef.current.layout,
      lastFrameMs: performance.now(),
      lastCompleteMs: 0,
      combo: 0,
      extraTubeUsed: false,
      mysteryRevealedAll: false,
      hasHiddenLeft: computeHasHidden(tubes, revealed),
      timeTotal,
      timeLeft: timeTotal,
    };

    setUndosLeft(FREE_UNDOS_PER_LEVEL);
    setUndoCountAvailable(0);
    setExtraTubeUsed(false);
    setHasHiddenMystery(simRef.current.hasHiddenLeft);
    setHintActive(false);
    setTimeLeftDisplay(timeTotal);
    setTimeTotalDisplay(timeTotal);
    setNoMovesOpen(false);
    setTimesUpOpen(false);
    setWinState(null);
  }, [mode, level]);

  useEffect(() => {
    initLevelBoard();
  }, [initLevelBoard]);

  // PC shortcuts: Z/U undo, R restart, H hint (ignored while a dialog is open)
  const kbRef = useRef<{ undo: () => void; restart: () => void; hint: () => void } | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('.modal-backdrop')) return;
      const k = e.key.toLowerCase();
      if (k === 'z' || k === 'u') kbRef.current?.undo();
      else if (k === 'r') kbRef.current?.restart();
      else if (k === 'h') kbRef.current?.hint();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Register Android back handler to close open game dialogs first
  useEffect(() => {
    registerDialogBackHandler(() => {
      if (noMovesOpen) {
        setNoMovesOpen(false);
        return true;
      }
      return false;
    });
    return () => registerDialogBackHandler(null);
  }, [noMovesOpen, registerDialogBackHandler]);

  const spawnSparkles = (x: number, y: number, colorHex: string, count = 20) => {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 65 + Math.random() * 140;
      simRef.current.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        size: 2.5 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#FF330A' : colorHex,
        alpha: 1,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.35,
      });
    }
  };

  const triggerWin = useCallback(() => {
    const s = simRef.current;
    let stars = 1;
    if (mode === 'timerush') {
      const ratio = s.timeLeft / Math.max(1, s.timeTotal);
      stars = ratio >= 0.4 ? 3 : ratio >= 0.15 ? 2 : 1;
    } else {
      const twoStarLimit = Math.round(s.parMoves * (1.8 / 1.3));
      stars = s.movesCount <= s.parMoves ? 3 : s.movesCount <= twoStarLimit ? 2 : 1;
    }
    const baseCoins = REWARDS.baseWinCoins + stars * REWARDS.coinsPerStar;
    soundEngine.play('win');
    recordLevelWin();
    onCoinsChange(baseCoins);
    onLevelComplete(mode, level, stars);
    setWinState({
      stars,
      baseCoins,
      doubled: false,
      rewardedUsed: false,
    });
  }, [mode, level, onCoinsChange, onLevelComplete]);

  // Animate coin counter on Win modal
  useEffect(() => {
    if (!winState) {
      setDisplayedWinCoins(0);
      return;
    }
    const target = winState.doubled ? winState.baseCoins * REWARDS.winAdMultiplier : winState.baseCoins;
    const startVal = winState.doubled ? winState.baseCoins : 0;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 550);
      setDisplayedWinCoins(Math.round(startVal + (target - startVal) * p));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [winState]);

  // Confetti burst on Win screen
  useEffect(() => {
    if (!winState) return;
    const canvas = confettiCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pieces: ConfettiPiece[] = [];
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    for (let i = 0; i < 85; i++) {
      pieces.push({
        x: w * 0.5 + (Math.random() - 0.5) * 120,
        y: h * 0.36 + (Math.random() - 0.5) * 60,
        vx: (Math.random() - 0.5) * 420,
        vy: -180 - Math.random() * 320,
        w: 7 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        color: ITEM_COLORS[i % ITEM_COLORS.length].hex,
      });
    }

    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      for (const p of pieces) {
        p.vy += 680 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        if (p.y < h + 40) alive = true;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      if (alive) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [winState]);

  // Main 60fps Board Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    simRef.current.lastFrameMs = performance.now();

    const frame = (now: number) => {
      if (document.hidden) {
        rafId = requestAnimationFrame(frame);
        return;
      }
      const s = simRef.current;
      const rawDt = (now - s.lastFrameMs) / 1000;
      s.lastFrameMs = now;
      const dt = paused || winState !== null || timesUpOpen ? 0 : Math.min(0.05, Math.max(0, rawDt));

      // Update Time Rush countdown
      if (mode === 'timerush' && dt > 0 && !noMovesOpen && !adBusy) {
        const prevWhole = Math.ceil(s.timeLeft);
        s.timeLeft = Math.max(0, s.timeLeft - dt);
        const nextWhole = Math.ceil(s.timeLeft);
        if (nextWhole !== prevWhole) {
          setTimeLeftDisplay(nextWhole);
        }
        if (s.timeLeft <= 0) {
          soundEngine.play('invalid');
          setTimesUpOpen(true);
        }
      }

      // Selection lift interpolation
      if (s.selectedTube !== null && s.selectProgress < 1) {
        s.selectProgress = Math.min(1, s.selectProgress + dt * 7.5);
      }

      // Shake animation
      if (s.shakeTube !== null) {
        s.shakeProgress += dt * 3.2;
        if (s.shakeProgress >= 1) {
          s.shakeTube = null;
          s.shakeProgress = 0;
        }
      }

      // Active move animation
      if (s.moveAnim) {
        const speed = s.moveAnim.kind === 'water' ? 2.05 : 4.5;
        s.moveAnim.progress += dt * speed;
        if (s.moveAnim.progress >= 1) {
          const finished = s.moveAnim;
          s.moveAnim = null;

          if (finished.kind === 'ball') {
            soundEngine.play('drop');
          }

          // Mystery reveal check on source tube
          if (mode === 'mystery') {
            const srcTube = s.tubes[finished.from];
            if (srcTube.length > 0 && !s.revealed[finished.from][srcTube.length - 1]) {
              const slotIdx = srcTube.length - 1;
              s.revealed[finished.from][slotIdx] = true;
              s.revealAnims.push({
                tubeIndex: finished.from,
                slotIndex: slotIdx,
                color: srcTube[slotIdx],
                progress: 0,
              });
              soundEngine.play('reveal');
              const hiddenLeft = computeHasHidden(s.tubes, s.revealed);
              s.hasHiddenLeft = hiddenLeft;
              setHasHiddenMystery(hiddenLeft);
            }
          }

          // Check tube completion
          const dstTube = s.tubes[finished.to];
          if (isTubeComplete(dstTube) && s.completedCaps[finished.to] === 0) {
            s.completedCaps[finished.to] = 0.01;
            soundEngine.play('tubeComplete');
            const rect = s.layout?.tubes[finished.to];
            if (rect) {
              const cHex = ITEM_COLORS[dstTube[0] % ITEM_COLORS.length].hex;
              spawnSparkles(rect.x + rect.w / 2, rect.y, cHex, 22);

              if (mode === 'timerush') {
                const elapsedSinceLast = s.lastCompleteMs ? (now - s.lastCompleteMs) / 1000 : 99;
                s.lastCompleteMs = now;
                s.combo = elapsedSinceLast <= 10 ? s.combo + 1 : 1;
                s.timeLeft += REWARDS.timeRushTubeCompleteBonusSec;
                const newTotal = Math.max(s.timeTotal, Math.ceil(s.timeLeft));
                s.timeTotal = newTotal;
                setTimeTotalDisplay(newTotal);
                setTimeLeftDisplay(Math.ceil(s.timeLeft));

                const label =
                  s.combo >= 2
                    ? `Combo x${s.combo}! +${REWARDS.timeRushTubeCompleteBonusSec}s`
                    : `+${REWARDS.timeRushTubeCompleteBonusSec}s`;
                s.floatingTexts.push({
                  x: rect.x + rect.w / 2,
                  y: rect.y - 16,
                  text: label,
                  color: s.combo >= 2 ? '#FF330A' : '#39E52E',
                  life: 0,
                  maxLife: 1.15,
                });
              }
            }
          }

          // Check Win or No Moves Left
          if (isBoardSolved(s.tubes)) {
            triggerWin();
          } else if (!hasUsefulValidMove(s.tubes)) {
            setNoMovesOpen(true);
          }
        }
      }

      // Update reveal flips
      for (let i = s.revealAnims.length - 1; i >= 0; i--) {
        s.revealAnims[i].progress += dt * 3.4;
        if (s.revealAnims[i].progress >= 1) {
          s.revealAnims.splice(i, 1);
        }
      }

      // Update tube completion caps
      for (let i = 0; i < s.completedCaps.length; i++) {
        if (s.completedCaps[i] > 0 && s.completedCaps[i] < 1) {
          s.completedCaps[i] = Math.min(1, s.completedCaps[i] + dt * 3.8);
        }
      }

      // Update particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.life += dt;
        pt.vy += 260 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.alpha = 1 - pt.life / pt.maxLife;
        if (pt.life >= pt.maxLife) s.particles.splice(i, 1);
      }

      // Update floating texts
      for (let i = s.floatingTexts.length - 1; i >= 0; i--) {
        const ft = s.floatingTexts[i];
        ft.life += dt;
        ft.y -= 42 * dt;
        if (ft.life >= ft.maxLife) s.floatingTexts.splice(i, 1);
      }

      // Measure canvas & compute responsive layout
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width));
      const h = Math.max(260, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const layout = computeBoardLayout(w, h, s.tubes.length);
      s.layout = layout;

      renderBoard(ctx, layout, {
        mode,
        skin,
        tubes: s.tubes,
        revealed: s.revealed,
        completedCaps: s.completedCaps,
        selectedTube: s.selectedTube,
        selectProgress: s.selectProgress,
        shakeTube: s.shakeTube,
        shakeProgress: s.shakeProgress,
        moveAnim: s.moveAnim,
        revealAnims: s.revealAnims,
        hint: s.hint,
        particles: s.particles,
        floatingTexts: s.floatingTexts,
        colorBlind: save.settings.colorBlind,
        timeSec: now / 1000,
      });

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [mode, skin, paused, winState, timesUpOpen, noMovesOpen, adBusy, save.settings.colorBlind, triggerWin]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundEngine.unlock();
    const s = simRef.current;
    if (paused || winState || timesUpOpen || noMovesOpen || adBusy || s.moveAnim || !s.layout) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const idx = hitTestTube(s.layout, px, py);
    if (idx === null) {
      if (s.selectedTube !== null) {
        s.selectedTube = null;
        s.selectProgress = 0;
      }
      return;
    }

    if (s.selectedTube === null) {
      const tube = s.tubes[idx];
      if (tube.length === 0 || isTubeComplete(tube)) {
        if (tube.length > 0 && isTubeComplete(tube)) {
          soundEngine.play('invalid');
          s.shakeTube = idx;
          s.shakeProgress = 0;
        }
        return;
      }
      s.selectedTube = idx;
      s.selectProgress = 0;
      soundEngine.play('pick');
      return;
    }

    if (s.selectedTube === idx) {
      s.selectedTube = null;
      s.selectProgress = 0;
      soundEngine.play('tap');
      return;
    }

    const from = s.selectedTube;
    const to = idx;

    if (!canMoveItem(s.tubes, from, to)) {
      s.selectedTube = null;
      s.selectProgress = 0;
      s.shakeTube = to;
      s.shakeProgress = 0;
      soundEngine.play('invalid');
      return;
    }

    // Execute valid move
    const src = s.tubes[from];
    const dst = s.tubes[to];
    const pourAll = mode === 'water';
    const count = pourAll
      ? Math.min(countTopSameColor(src), TUBE_CAPACITY - dst.length)
      : 1;
    const color = src[src.length - 1];
    const fromSlot = src.length - 1;
    const toSlot = dst.length;

    const newSrcLen = src.length - count;
    const revealedBefore =
      mode === 'mystery' && newSrcLen > 0 ? Boolean(s.revealed[from][newSrcLen - 1]) : true;

    for (let k = 0; k < count; k++) {
      dst.push(src.pop()!);
      if (mode === 'mystery') {
        s.revealed[from].pop();
        s.revealed[to].push(true);
      }
    }

    s.undoStack.push({ from, to, count, revealedBefore });
    setUndoCountAvailable(s.undoStack.length);
    s.movesCount += 1;
    s.selectedTube = null;
    s.selectProgress = 0;
    s.hint = null;
    setHintActive(false);

    s.moveAnim = {
      kind: pourAll ? 'water' : 'ball',
      from,
      to,
      color,
      count,
      fromSlot,
      toSlot: pourAll ? toSlot + count - 1 : toSlot,
      progress: 0,
    };

    if (pourAll) {
      soundEngine.play('pour');
    }
  };

  const handleUndo = async () => {
    const s = simRef.current;
    if (s.moveAnim || s.undoStack.length === 0) return;

    if (undosLeft <= 0) {
      if (adsEnabled) {
        setAdBusy(true);
        const earned = await requestRewardedAd();
        setAdBusy(false);
        if (!earned) {
          onShowToast('Ad not ready, try again');
          return;
        }
        setUndosLeft(REWARDS.undoAdCount);
        onShowToast(`+${REWARDS.undoAdCount} Undos added!`);
        return;
      } else {
        if (save.coins < COIN_PRICES.moreUndos) {
          onShowToast('Not enough coins');
          return;
        }
        onCoinsChange(-COIN_PRICES.moreUndos);
        setUndosLeft(REWARDS.undoAdCount);
        onShowToast(`+${REWARDS.undoAdCount} Undos unlocked!`);
        return;
      }
    }

    const mv = s.undoStack.pop()!;
    setUndoCountAvailable(s.undoStack.length);
    setUndosLeft((u) => Math.max(0, u - 1));
    s.selectedTube = null;
    s.hint = null;
    setHintActive(false);

    const src = s.tubes[mv.from];
    const dst = s.tubes[mv.to];

    // If mystery revealed an item on `mv.from` after this move, re-hide it
    if (mode === 'mystery' && src.length > 0) {
      s.revealed[mv.from][src.length - 1] = mv.revealedBefore;
    }

    for (let k = 0; k < mv.count; k++) {
      src.push(dst.pop()!);
      if (mode === 'mystery') {
        s.revealed[mv.to].pop();
        s.revealed[mv.from].push(true);
      }
    }

    if (!isTubeComplete(dst)) s.completedCaps[mv.to] = 0;
    if (!isTubeComplete(src)) s.completedCaps[mv.from] = 0;

    s.hasHiddenLeft = computeHasHidden(s.tubes, s.revealed);
    setHasHiddenMystery(s.hasHiddenLeft);
    setNoMovesOpen(false);
    soundEngine.play('tap');
  };

  const handleHint = async () => {
    const s = simRef.current;
    if (s.moveAnim || hintActive) return;

    const solved = solvePuzzle(s.tubes, mode === 'water');
    if (!solved.solvable || solved.moves.length === 0) {
      setNoMovesOpen(true);
      return;
    }

    if (adsEnabled) {
      setAdBusy(true);
      const earned = await requestRewardedAd();
      setAdBusy(false);
      if (!earned) {
        onShowToast('Ad not ready, try again');
        return;
      }
    } else {
      if (save.coins < COIN_PRICES.hint) {
        onShowToast('Not enough coins');
        return;
      }
      onCoinsChange(-COIN_PRICES.hint);
    }

    s.hint = solved.moves[0];
    setHintActive(true);
    soundEngine.play('reveal');
  };

  const handleExtraTube = async () => {
    const s = simRef.current;
    if (s.extraTubeUsed || s.moveAnim) return;

    if (adsEnabled) {
      setAdBusy(true);
      const earned = await requestRewardedAd();
      setAdBusy(false);
      if (!earned) {
        onShowToast('Ad not ready, try again');
        return;
      }
    } else {
      if (save.coins < COIN_PRICES.extraTube) {
        onShowToast('Not enough coins');
        return;
      }
      onCoinsChange(-COIN_PRICES.extraTube);
    }

    s.tubes.push([]);
    s.revealed.push([]);
    s.completedCaps.push(0);
    s.extraTubeUsed = true;
    setExtraTubeUsed(true);
    setNoMovesOpen(false);
    soundEngine.play('coin');
    onShowToast('Extra tube added!');
  };

  const handleRevealAllMystery = async () => {
    const s = simRef.current;
    if (mode !== 'mystery' || !s.hasHiddenLeft || s.moveAnim) return;

    if (adsEnabled) {
      setAdBusy(true);
      const earned = await requestRewardedAd();
      setAdBusy(false);
      if (!earned) {
        onShowToast('Ad not ready, try again');
        return;
      }
    } else {
      if (save.coins < COIN_PRICES.revealMystery) {
        onShowToast('Not enough coins');
        return;
      }
      onCoinsChange(-COIN_PRICES.revealMystery);
    }

    for (let i = 0; i < s.tubes.length; i++) {
      for (let j = 0; j < s.tubes[i].length; j++) {
        if (!s.revealed[i][j]) {
          s.revealed[i][j] = true;
          s.revealAnims.push({
            tubeIndex: i,
            slotIndex: j,
            color: s.tubes[i][j],
            progress: 0,
          });
        }
      }
    }
    s.mysteryRevealedAll = true;
    s.hasHiddenLeft = false;
    setHasHiddenMystery(false);
    soundEngine.play('reveal');
    onShowToast('All hidden items revealed!');
  };

  const handleSkipLevel = async () => {
    if (adsEnabled) {
      setAdBusy(true);
      const earned = await requestRewardedAd();
      setAdBusy(false);
      if (!earned) {
        onShowToast('Ad not ready, try again');
        return;
      }
    } else {
      if (save.coins < COIN_PRICES.skipLevel) {
        onShowToast('Not enough coins');
        return;
      }
      onCoinsChange(-COIN_PRICES.skipLevel);
    }

    setNoMovesOpen(false);
    onLevelComplete(mode, level, 1);
    const nextLv = Math.min(MAX_LEVEL, level + 1);
    onChangeLevel(nextLv);
  };

  const handleTimeRushAdd15s = async () => {
    const s = simRef.current;
    if (adsEnabled) {
      setAdBusy(true);
      const earned = await requestRewardedAd();
      setAdBusy(false);
      if (!earned) {
        onShowToast('Ad not ready, try again');
        return;
      }
    } else {
      if (save.coins < COIN_PRICES.timeRushExtraTime) {
        onShowToast('Not enough coins');
        return;
      }
      onCoinsChange(-COIN_PRICES.timeRushExtraTime);
    }

    s.timeLeft = REWARDS.timeRushBonusSec;
    s.timeTotal = Math.max(s.timeTotal, REWARDS.timeRushBonusSec);
    setTimeLeftDisplay(REWARDS.timeRushBonusSec);
    setTimesUpOpen(false);
    soundEngine.play('coin');
  };

  const handleDoubleWinCoins = async () => {
    if (!winState || winState.doubled) return;
    setAdBusy(true);
    const earned = await requestRewardedAd();
    setAdBusy(false);
    if (!earned) {
      onShowToast('Ad not ready, try again');
      return;
    }
    soundEngine.play('coin');
    onCoinsChange(winState.baseCoins);
    setWinState({
      ...winState,
      doubled: true,
      rewardedUsed: true,
    });
  };

  const handleWinNext = async () => {
    if (!winState) return;
    soundEngine.play('tap');
    await maybeShowInterstitialOnNext(level, winState.rewardedUsed);
    const nextLv = Math.min(MAX_LEVEL, level + 1);
    onChangeLevel(nextLv);
  };

  const timePct = Math.max(0, Math.min(100, (timeLeftDisplay / Math.max(1, timeTotalDisplay)) * 100));

  kbRef.current = { undo: handleUndo, restart: initLevelBoard, hint: handleHint };

  return (
    <div className="screen game-screen">
      <header className="top-bar game-top-bar">
        <div className="top-bar-left">
          <button type="button" className="icon-btn" onClick={onBack} aria-label="Back">
            <BackIcon size={22} />
          </button>
          <div className="game-title-block">
            <div className="game-level-title">Level {level}</div>
            <div className="game-mode-sub">{modeMeta.name}</div>
          </div>
        </div>

        <div className="coins-pill" aria-label={`Coins: ${save.coins}`}>
          <CoinIcon size={18} />
          <span className="tabular-nums">{save.coins.toLocaleString()}</span>
        </div>
      </header>

      {mode === 'timerush' && (
        <div className="timer-bar-wrap">
          <div className="timer-track">
            <div
              className={`timer-fill ${timeLeftDisplay <= 10 ? 'danger' : ''}`}
              style={{ width: `${timePct}%` }}
            />
          </div>
          <div className={`timer-text tabular-nums ${timeLeftDisplay <= 10 ? 'danger' : ''}`}>
            {timeLeftDisplay}s
          </div>
        </div>
      )}

      <div className="board-wrap">
        <canvas
          ref={canvasRef}
          className="board-canvas"
          onPointerDown={handleCanvasPointerDown}
        />
      </div>

      <footer className="action-bar">
        <button
          type="button"
          className="action-btn"
          disabled={undoCountAvailable === 0}
          onClick={handleUndo}
          aria-label="Undo"
        >
          <div className="action-icon-wrap">
            <UndoIcon size={22} />
            <span className="action-badge tabular-nums">
              {undosLeft > 0 ? (
                undosLeft
              ) : adsEnabled ? (
                <TvAdIcon size={13} />
              ) : (
                COIN_PRICES.moreUndos
              )}
            </span>
          </div>
          <span className="action-label">Undo</span>
        </button>

        <button
          type="button"
          className="action-btn"
          onClick={() => {
            soundEngine.play('tap');
            initLevelBoard();
          }}
          aria-label="Restart"
        >
          <div className="action-icon-wrap">
            <RestartIcon size={22} />
          </div>
          <span className="action-label">Restart</span>
        </button>

        <button
          type="button"
          className="action-btn"
          disabled={hintActive}
          onClick={handleHint}
          aria-label="Hint"
        >
          <div className="action-icon-wrap">
            <BulbIcon size={22} />
            <span className="action-badge">
              {adsEnabled ? <TvAdIcon size={13} /> : COIN_PRICES.hint}
            </span>
          </div>
          <span className="action-label">Hint</span>
        </button>

        <button
          type="button"
          className="action-btn"
          disabled={extraTubeUsed}
          onClick={handleExtraTube}
          aria-label="Add Extra Tube"
        >
          <div className="action-icon-wrap">
            <TubePlusIcon size={22} />
            {!extraTubeUsed && (
              <span className="action-badge">
                {adsEnabled ? <TvAdIcon size={13} /> : COIN_PRICES.extraTube}
              </span>
            )}
          </div>
          <span className="action-label">+Tube</span>
        </button>

        {mode === 'mystery' && (
          <button
            type="button"
            className="action-btn"
            disabled={!hasHiddenMystery}
            onClick={handleRevealAllMystery}
            aria-label="Reveal All"
          >
            <div className="action-icon-wrap">
              <EyeIcon size={22} />
              {hasHiddenMystery && (
                <span className="action-badge">
                  {adsEnabled ? <TvAdIcon size={13} /> : COIN_PRICES.revealMystery}
                </span>
              )}
            </div>
            <span className="action-label">Reveal</span>
          </button>
        )}
      </footer>

      {noMovesOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="No moves left">
          <div className="modal-card">
            <h2 className="modal-title">No moves left!</h2>
            <p className="modal-sub">Undo a move, add an extra tube, or restart.</p>
            <div className="modal-stack">
              {undoCountAvailable > 0 && (
                <button type="button" className="btn-primary modal-full-btn" onClick={handleUndo}>
                  <UndoIcon size={18} />
                  <span>Undo Last Move</span>
                </button>
              )}
              {!extraTubeUsed && (
                <button type="button" className="btn-secondary modal-full-btn" onClick={handleExtraTube}>
                  {adsEnabled ? <TvAdIcon size={18} /> : <CoinIcon size={18} />}
                  <span>
                    {adsEnabled
                      ? 'Add Extra Tube'
                      : `Extra Tube (${COIN_PRICES.extraTube})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                className="btn-secondary modal-full-btn"
                onClick={() => {
                  soundEngine.play('tap');
                  initLevelBoard();
                }}
              >
                <RestartIcon size={18} />
                <span>Restart Level</span>
              </button>
              <button type="button" className="btn-secondary modal-full-btn" onClick={handleSkipLevel}>
                {adsEnabled ? <TvAdIcon size={18} /> : <SkipIcon size={18} />}
                <span>
                  {adsEnabled ? 'Skip Level' : `Skip (${COIN_PRICES.skipLevel})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {timesUpOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Time is up">
          <div className="modal-card">
            <h2 className="modal-title">Time&apos;s up!</h2>
            <p className="modal-sub">Add more time to keep sorting or retry the level.</p>
            <div className="modal-stack">
              <button type="button" className="btn-primary modal-full-btn" onClick={handleTimeRushAdd15s}>
                {adsEnabled ? <TvAdIcon size={18} /> : <CoinIcon size={18} />}
                <span>
                  {adsEnabled
                    ? `+${REWARDS.timeRushBonusSec}s Extra Time`
                    : `+${REWARDS.timeRushBonusSec}s (${COIN_PRICES.timeRushExtraTime})`}
                </span>
              </button>
              <button
                type="button"
                className="btn-secondary modal-full-btn"
                onClick={() => {
                  soundEngine.play('tap');
                  initLevelBoard();
                }}
              >
                <RestartIcon size={18} />
                <span>Retry</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {winState && (
        <div className="modal-backdrop win-backdrop" role="dialog" aria-modal="true" aria-label="Level complete">
          <canvas ref={confettiCanvasRef} className="confetti-canvas" />
          <div className="modal-card win-card">
            <h2 className="win-title">LEVEL COMPLETE!</h2>

            <div className="win-stars-row">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`win-star-slot ${winState.stars >= idx ? 'earned' : ''}`}
                  style={{ animationDelay: `${(idx - 1) * 180}ms` }}
                >
                  <StarIcon size={46} filled={winState.stars >= idx} />
                </div>
              ))}
            </div>

            <div className="win-coins-box">
              <CoinIcon size={28} />
              <span className="tabular-nums">+{displayedWinCoins}</span>
            </div>

            <div className="modal-stack">
              <button type="button" className="btn-primary modal-full-btn" onClick={handleWinNext}>
                <span>NEXT</span>
              </button>

              {adsEnabled && !winState.doubled && (
                <button type="button" className="btn-secondary modal-full-btn" onClick={handleDoubleWinCoins}>
                  <TvAdIcon size={18} />
                  <span>x{REWARDS.winAdMultiplier} Coins (+{winState.baseCoins * (REWARDS.winAdMultiplier - 1)})</span>
                </button>
              )}

              <button
                type="button"
                className="btn-secondary modal-full-btn"
                onClick={() => {
                  soundEngine.play('tap');
                  initLevelBoard();
                }}
              >
                <RestartIcon size={18} />
                <span>Replay</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
