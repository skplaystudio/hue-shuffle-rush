import React, { useEffect, useRef } from 'react';
import { GAME_NAME, ITEM_COLORS, STUDIO_NAME } from '../config';
import { drawBallItem } from '../canvas/renderer';

interface SplashScreenProps {
  onDone: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onDone }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(onDone, 1250);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = 160;
    const h = 210;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let rafId = 0;
    const start = performance.now();
    const colors = [0, 2, 6, 9];

    const drawRoundedTube = (
      x: number,
      y: number,
      rw: number,
      rh: number,
      rt: number,
      rb: number
    ) => {
      ctx.beginPath();
      ctx.moveTo(x + rt, y);
      ctx.lineTo(x + rw - rt, y);
      ctx.quadraticCurveTo(x + rw, y, x + rw, y + rt);
      ctx.lineTo(x + rw, y + rh - rb);
      ctx.quadraticCurveTo(x + rw, y + rh, x + rw - rb, y + rh);
      ctx.lineTo(x + rb, y + rh);
      ctx.quadraticCurveTo(x, y + rh, x, y + rh - rb);
      ctx.lineTo(x, y + rt);
      ctx.quadraticCurveTo(x, y, x + rt, y);
      ctx.closePath();
    };

    const render = (now: number) => {
      const t = Math.min(1, (now - start) / 1100);
      ctx.clearRect(0, 0, w, h);

      const tubeW = 64;
      const tubeH = 168;
      const tx = (w - tubeW) / 2;
      const ty = 26;

      // Tube back
      ctx.save();
      drawRoundedTube(tx, ty, tubeW, tubeH, 8, 30);
      ctx.fillStyle = 'rgba(255, 255, 255,0.08)';
      ctx.fill();
      ctx.restore();

      // Dropping balls
      const r = 21;
      for (let i = 0; i < 4; i++) {
        const startAt = i * 0.16;
        const localT = Math.max(0, Math.min(1, (t - startAt) / 0.36));
        const targetY = ty + tubeH - 26 - i * 36;
        const startY = -20;
        const ease = 1 - Math.pow(1 - localT, 3);
        const by = startY + (targetY - startY) * ease;
        if (localT > 0) {
          drawBallItem(ctx, 'classic_marbles', colors[i], w / 2, by, r, false, now / 1000);
        }
      }

      // Tube glass front
      ctx.save();
      drawRoundedTube(tx, ty, tubeW, tubeH, 8, 30);
      ctx.strokeStyle = 'rgba(255, 255, 255,0.55)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Rim
      drawRoundedTube(tx - 5, ty - 4, tubeW + 10, 9, 4.5, 4.5);
      ctx.fillStyle = 'rgba(255, 255, 255,0.28)';
      ctx.fill();

      // Reflection
      ctx.fillStyle = 'rgba(255, 255, 255,0.32)';
      drawRoundedTube(tx + 10, ty + 14, 6, tubeH - 36, 3, 3);
      ctx.fill();
      ctx.restore();

      if (t < 1) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="screen splash-screen">
      <div className="splash-inner">
        <canvas
          ref={canvasRef}
          className="splash-canvas"
          style={{ width: 160, height: 210 }}
        />
        <h1 className="splash-title">
          {GAME_NAME.split(' ').map((word, idx) => (
            <span
              key={word}
              style={{
                color: idx === 0 ? ITEM_COLORS[2].hex : idx === 1 ? ITEM_COLORS[6].hex : '#FFFFFF',
              }}
            >
              {word}{' '}
            </span>
          ))}
        </h1>
        <div className="splash-studio">by {STUDIO_NAME}</div>
      </div>
    </div>
  );
};
