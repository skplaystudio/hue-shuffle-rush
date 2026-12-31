import { ITEM_COLORS, SKINS, TUBE_CAPACITY } from '../config';
import type { GameModeId, SkinId } from '../types';

export interface TubeRect {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hitX: number;
  hitY: number;
  hitW: number;
  hitH: number;
}

export interface BoardLayout {
  width: number;
  height: number;
  tubeW: number;
  tubeH: number;
  itemSize: number;
  tubes: TubeRect[];
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface ActiveMoveAnim {
  kind: 'ball' | 'water';
  from: number;
  to: number;
  color: number;
  count: number;
  fromSlot: number; // 0..3 index before move
  toSlot: number; // 0..3 index where lowest new item lands
  progress: number; // 0..1
}

export interface RevealAnim {
  tubeIndex: number;
  slotIndex: number;
  color: number;
  progress: number; // 0..1
}

export interface RenderBoardState {
  mode: GameModeId;
  skin: SkinId;
  tubes: number[][];
  revealed: boolean[][];
  completedCaps: number[]; // 0..1 animation progress per tube for cap closing
  selectedTube: number | null;
  selectProgress: number; // 0..1 lift progress
  shakeTube: number | null;
  shakeProgress: number; // 0..1
  moveAnim: ActiveMoveAnim | null;
  revealAnims: RevealAnim[];
  hint: { from: number; to: number } | null;
  particles: Particle[];
  floatingTexts: FloatingText[];
  colorBlind: boolean;
  timeSec: number;
}

export function computeBoardLayout(width: number, height: number, tubeCount: number): BoardLayout {
  const safeW = Math.max(280, width);
  const safeH = Math.max(260, height);
  const twoRows = tubeCount > 6;
  const topRowCount = twoRows ? Math.ceil(tubeCount / 2) : tubeCount;
  const bottomRowCount = twoRows ? tubeCount - topRowCount : 0;
  const maxCols = Math.max(topRowCount, bottomRowCount, 1);

  const horizPad = safeW < 380 ? 14 : 24;
  const availW = safeW - horizPad * 2;
  const topLiftSpace = twoRows ? 40 : 52;
  const bottomPad = 18;
  const rowGap = twoRows ? Math.max(38, safeH * 0.085) : 0;
  const availH = safeH - topLiftSpace - bottomPad - rowGap;

  const maxTubeH = twoRows ? availH * 0.48 : Math.min(availH * 0.88, 250);
  const gapRatio = 0.28;
  const maxTubeWByWidth = availW / (maxCols + (maxCols - 1) * gapRatio);
  const maxTubeWByHeight = maxTubeH / 3.45;

  const tubeW = Math.max(36, Math.min(64, maxTubeWByWidth, maxTubeWByHeight));
  const tubeH = Math.min(maxTubeH, tubeW * 3.45);
  const gapX = Math.max(10, Math.min(26, (availW - maxCols * tubeW) / Math.max(1, maxCols - 1)));
  const itemSize = tubeW * 0.72;

  const tubes: TubeRect[] = [];
  const totalContentH = twoRows ? tubeH * 2 + rowGap : tubeH;
  const startY = topLiftSpace + Math.max(0, (safeH - topLiftSpace - bottomPad - totalContentH) * 0.45);

  const layoutRow = (count: number, startIdx: number, rowY: number) => {
    const rowW = count * tubeW + Math.max(0, count - 1) * gapX;
    const startX = (safeW - rowW) / 2;
    for (let i = 0; i < count; i++) {
      const x = startX + i * (tubeW + gapX);
      const hitPadX = Math.max(6, gapX * 0.42);
      const hitW = Math.max(48, tubeW + hitPadX * 2);
      tubes.push({
        index: startIdx + i,
        x,
        y: rowY,
        w: tubeW,
        h: tubeH,
        hitX: x + tubeW / 2 - hitW / 2,
        hitY: rowY - 34,
        hitW,
        hitH: tubeH + 44,
      });
    }
  };

  layoutRow(topRowCount, 0, startY);
  if (twoRows && bottomRowCount > 0) {
    layoutRow(bottomRowCount, topRowCount, startY + tubeH + rowGap);
  }

  return { width: safeW, height: safeH, tubeW, tubeH, itemSize, tubes };
}

export function hitTestTube(layout: BoardLayout, px: number, py: number): number | null {
  for (let i = 0; i < layout.tubes.length; i++) {
    const t = layout.tubes[i];
    if (px >= t.hitX && px <= t.hitX + t.hitW && py >= t.hitY && py <= t.hitY + t.hitH) {
      return t.index;
    }
  }
  return null;
}

export function getSlotCenter(tube: TubeRect, slotIndex: number): { x: number; y: number } {
  const bottomPad = tube.w * 0.2;
  const topPad = tube.w * 0.34;
  const usableH = tube.h - bottomPad - topPad;
  const step = usableH / TUBE_CAPACITY;
  const y = tube.y + tube.h - bottomPad - step * (slotIndex + 0.5);
  return { x: tube.x + tube.w / 2, y };
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rTop: number,
  rBottom: number
) {
  ctx.beginPath();
  ctx.moveTo(x + rTop, y);
  ctx.lineTo(x + w - rTop, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rTop);
  ctx.lineTo(x + w, y + h - rBottom);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rBottom, y + h);
  ctx.lineTo(x + rBottom, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rBottom);
  ctx.lineTo(x, y + rTop);
  ctx.quadraticCurveTo(x, y, x + rTop, y);
  ctx.closePath();
}

export function drawSkinBackground(
  ctx: CanvasRenderingContext2D,
  skin: SkinId,
  w: number,
  h: number,
  timeSec: number
) {
  const meta = SKINS[skin];
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, meta.bgTop);
  grad.addColorStop(1, meta.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  if (skin === 'classic_marbles') {
    // Soft floating bokeh circles
    for (let i = 0; i < 6; i++) {
      const bx = w * (0.15 + ((i * 0.23) % 0.8)) + Math.sin(timeSec * 0.4 + i) * 14;
      const by = h * (0.14 + ((i * 0.19) % 0.75)) + Math.cos(timeSec * 0.35 + i) * 12;
      const rad = Math.min(w, h) * (0.14 + (i % 3) * 0.05);
      const rg = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
      rg.addColorStop(0, 'rgba(99, 249, 255, 0.14)');
      rg.addColorStop(1, 'rgba(99, 249, 255, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (skin === 'classic_candy') {
    // Pastel floating mint/pink glow & soft dots
    const rg = ctx.createRadialGradient(w * 0.2, h * 0.2, 0, w * 0.2, h * 0.2, w * 0.6);
    rg.addColorStop(0, 'rgba(219, 114, 244, 0.22)');
    rg.addColorStop(1, 'rgba(219, 114, 244, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    const rg2 = ctx.createRadialGradient(w * 0.85, h * 0.8, 0, w * 0.85, h * 0.8, w * 0.65);
    rg2.addColorStop(0, 'rgba(45, 212, 80, 0.2)');
    rg2.addColorStop(1, 'rgba(45, 212, 80, 0)');
    ctx.fillStyle = rg2;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    for (let i = 0; i < 12; i++) {
      const dx = ((i * 97) % 100) * 0.01 * w;
      const dy = (((i * 61 + timeSec * 8) % 100) * 0.01) * h;
      ctx.beginPath();
      ctx.arc(dx, dy, 4 + (i % 3) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (skin === 'water_neon') {
    // Subtle dark lab grid
    ctx.strokeStyle = 'rgba(34, 238, 129, 0.07)';
    ctx.lineWidth = 1;
    const step = 36;
    for (let gx = 0; gx < w; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += step) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }
  } else if (skin === 'water_juice') {
    // Fresh sunlit glow
    const sun = ctx.createRadialGradient(w * 0.5, h * 0.1, 0, w * 0.5, h * 0.1, w * 0.85);
    sun.addColorStop(0, 'rgba(229, 217, 100, 0.2)');
    sun.addColorStop(1, 'rgba(229, 217, 100, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
  } else if (skin === 'mystery_gems') {
    // Velvet subtle diamond shimmer
    ctx.strokeStyle = 'rgba(180, 193, 254, 0.05)';
    ctx.lineWidth = 1;
    const size = 44;
    for (let y = -size; y < h + size; y += size) {
      for (let x = -size; x < w + size; x += size) {
        ctx.beginPath();
        ctx.moveTo(x, y + size / 2);
        ctx.lineTo(x + size / 2, y);
        ctx.lineTo(x + size, y + size / 2);
        ctx.lineTo(x + size / 2, y + size);
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else if (skin === 'mystery_galaxy') {
    // Twinkling starfield
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 173 + 29) % 997) / 997 * w;
      const sy = ((i * 311 + 53) % 991) / 991 * h;
      const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.2 + i * 1.7));
      ctx.fillStyle = `rgba(224, 252, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3 === 0 ? 1.8 : 1.0), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (skin === 'timerush_arcade') {
    // Synthwave sunset glow + perspective floor grid
    const sunY = h * 0.52;
    const sunR = Math.min(w, h) * 0.28;
    const sg = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR * 0.6);
    sg.addColorStop(0, 'rgba(255, 51, 10, 0.28)');
    sg.addColorStop(0.5, 'rgba(255, 59, 223, 0.22)');
    sg.addColorStop(1, 'rgba(85, 110, 247, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(w / 2, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 59, 223, 0.16)';
    ctx.lineWidth = 1;
    const horizon = h * 0.68;
    for (let i = -6; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * 24, horizon);
      ctx.lineTo(w / 2 + i * 110, h);
      ctx.stroke();
    }
    for (let r = 0; r < 6; r++) {
      const t = ((r / 6) + (timeSec * 0.25) % (1 / 6));
      const ry = horizon + t * t * (h - horizon);
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(w, ry);
      ctx.stroke();
    }
  } else if (skin === 'timerush_gold') {
    // Warm gold shimmer
    const gg = ctx.createRadialGradient(w * 0.5, h * 0.35, 0, w * 0.5, h * 0.35, w * 0.7);
    gg.addColorStop(0, 'rgba(255, 51, 10, 0.14)');
    gg.addColorStop(1, 'rgba(255, 51, 10, 0)');
    ctx.fillStyle = gg;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const sx = ((i * 199) % 100) * 0.01 * w;
      const sy = (((i * 83 - timeSec * 12) % 100 + 100) % 100) * 0.01 * h;
      const alpha = 0.2 + 0.4 * Math.sin(timeSec * 3 + i);
      ctx.fillStyle = `rgba(255, 51, 10, ${Math.max(0.08, alpha).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawColorBlindSymbol(
  ctx: CanvasRenderingContext2D,
  colorId: number,
  cx: number,
  cy: number,
  radius: number
) {
  const def = ITEM_COLORS[colorId % ITEM_COLORS.length];
  const r = radius * 0.42;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(15, 41, 42, 0.85)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = Math.max(1.4, radius * 0.11);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (def.symbol) {
    case 'circle': {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'triangle': {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.9, r * 0.78);
      ctx.lineTo(-r * 0.9, r * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'square': {
      const s = r * 0.78;
      ctx.beginPath();
      ctx.rect(-s, -s, s * 2, s * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'diamond': {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r * 0.85, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r * 0.85, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? r * 1.05 : r * 0.48;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'cross': {
      const a = r * 0.34;
      const b = r * 0.92;
      ctx.beginPath();
      ctx.moveTo(-a, -b);
      ctx.lineTo(a, -b);
      ctx.lineTo(a, -a);
      ctx.lineTo(b, -a);
      ctx.lineTo(b, a);
      ctx.lineTo(a, a);
      ctx.lineTo(a, b);
      ctx.lineTo(-a, b);
      ctx.lineTo(-a, a);
      ctx.lineTo(-b, a);
      ctx.lineTo(-b, -a);
      ctx.lineTo(-a, -a);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'hexagon': {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3 - Math.PI / 6;
        const px = Math.cos(ang) * r * 0.95;
        const py = Math.sin(ang) * r * 0.95;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'ring': {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255,0.95)';
      ctx.lineWidth = Math.max(2.2, radius * 0.18);
      ctx.stroke();
      break;
    }
    case 'stripes': {
      for (let s = -1; s <= 1; s++) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.75, s * r * 0.55);
        ctx.lineTo(r * 0.75, s * r * 0.55);
        ctx.strokeStyle = 'rgba(255, 255, 255,0.95)';
        ctx.lineWidth = Math.max(2, radius * 0.14);
        ctx.stroke();
      }
      break;
    }
    case 'crescent': {
      ctx.beginPath();
      ctx.arc(-r * 0.1, 0, r * 0.85, 0.6, Math.PI * 2 - 0.6);
      ctx.arc(r * 0.32, 0, r * 0.65, Math.PI * 2 - 0.8, 0.8, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'chevron': {
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, r * 0.35);
      ctx.lineTo(0, -r * 0.65);
      ctx.lineTo(r * 0.85, r * 0.35);
      ctx.strokeStyle = 'rgba(255, 255, 255,0.95)';
      ctx.lineWidth = Math.max(2.5, radius * 0.19);
      ctx.stroke();
      break;
    }
    case 'dots': {
      const pts = [
        [-r * 0.45, -r * 0.4],
        [r * 0.45, -r * 0.4],
        [0, r * 0.48],
      ];
      for (const [px, py] of pts) {
        ctx.beginPath();
        ctx.arc(px, py, r * 0.27, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}

function drawHiddenMysteryBall(
  ctx: CanvasRenderingContext2D,
  skin: SkinId,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save();
  const rg = ctx.createRadialGradient(
    cx - radius * 0.25,
    cy - radius * 0.25,
    radius * 0.1,
    cx,
    cy,
    radius
  );
  if (skin === 'mystery_gems') {
    rg.addColorStop(0, '#3B518C');
    rg.addColorStop(0.7, '#18274A');
    rg.addColorStop(1, '#0A142B');
  } else {
    rg.addColorStop(0, '#335552');
    rg.addColorStop(0.7, '#1E3B3A');
    rg.addColorStop(1, '#0F292A');
  }
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = skin === 'mystery_gems' ? 'rgba(255, 51, 10, 0.45)' : 'rgba(129, 219, 248, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = skin === 'mystery_gems' ? '#FF330A' : '#A5EEFC';
  ctx.font = `900 ${Math.round(radius * 1.15)}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', cx, cy + 1);
  ctx.restore();
}

export function drawBallItem(
  ctx: CanvasRenderingContext2D,
  skin: SkinId,
  colorId: number,
  cx: number,
  cy: number,
  radius: number,
  colorBlind: boolean,
  timeSec: number
) {
  const def = ITEM_COLORS[colorId % ITEM_COLORS.length];
  ctx.save();

  // Soft drop shadow beneath item
  ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + radius * 0.85, radius * 0.72, radius * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();

  if (skin === 'classic_candy') {
    // Swirled candy bonbon
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    const cg = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.1, cx, cy, radius);
    cg.addColorStop(0, def.lightHex);
    cg.addColorStop(0.65, def.hex);
    cg.addColorStop(1, def.darkHex);
    ctx.fillStyle = cg;
    ctx.fill();

    // Diagonal cream swirl stripes clipped inside circle
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = radius * 0.28;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(cx - radius * 1.2 + k * radius * 0.9, cy + radius * 1.1);
      ctx.lineTo(cx + radius * 1.2 + k * radius * 0.9, cy - radius * 1.1);
      ctx.stroke();
    }
    ctx.restore();

    // Glossy sugar highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx - radius * 0.32, cy - radius * 0.36, radius * 0.32, radius * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin === 'mystery_gems') {
    // Cut gemstone with distinct polygon sides per color group
    const sides = 5 + (colorId % 4); // 5, 6, 7, 8 facets
    const rotOffset = (colorId % 3) * 0.22 - Math.PI / 2;
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const ang = rotOffset + (i * Math.PI * 2) / sides;
      const px = cx + Math.cos(ang) * radius * 1.02;
      const py = cy + Math.sin(ang) * radius * 1.02;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const gg = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    gg.addColorStop(0, def.lightHex);
    gg.addColorStop(0.5, def.hex);
    gg.addColorStop(1, def.darkHex);
    ctx.fillStyle = gg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255,0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Inner facet table
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const ang = rotOffset + (i * Math.PI * 2) / sides;
      const px = cx + Math.cos(ang) * radius * 0.52;
      const py = cy + Math.sin(ang) * radius * 0.52;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fill();
  } else if (skin === 'mystery_galaxy') {
    // Glowing planet orb with ring
    const og = ctx.createRadialGradient(
      cx - radius * 0.28,
      cy - radius * 0.28,
      radius * 0.1,
      cx,
      cy,
      radius * 0.92
    );
    og.addColorStop(0, def.lightHex);
    og.addColorStop(0.6, def.hex);
    og.addColorStop(1, def.darkHex);

    ctx.shadowColor = def.hex;
    ctx.shadowBlur = 10;
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Planetary ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = Math.max(1.5, radius * 0.12);
    ctx.beginPath();
    ctx.ellipse(cx, cy, radius * 1.12, radius * 0.3, -0.35, 0, Math.PI);
    ctx.stroke();
  } else if (skin === 'timerush_arcade') {
    // Neon glowing ball
    ctx.shadowColor = def.hex;
    ctx.shadowBlur = 12;
    const ng = ctx.createRadialGradient(cx - radius * 0.25, cy - radius * 0.25, radius * 0.1, cx, cy, radius);
    ng.addColorStop(0, '#FFFFFF');
    ng.addColorStop(0.32, def.lightHex);
    ng.addColorStop(0.8, def.hex);
    ng.addColorStop(1, def.darkHex);
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else if (skin === 'timerush_gold') {
    // Coin-style ball: gold rim with colored center medallion
    const goldGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    goldGrad.addColorStop(0, '#FFBEB0');
    goldGrad.addColorStop(0.5, '#FF330A');
    goldGrad.addColorStop(1, '#B8130B');
    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#780906';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Colored center disc
    const cg = ctx.createRadialGradient(cx - radius * 0.2, cy - radius * 0.2, 1, cx, cy, radius * 0.72);
    cg.addColorStop(0, def.lightHex);
    cg.addColorStop(0.75, def.hex);
    cg.addColorStop(1, def.darkHex);
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.7, 0, Math.PI * 2);
    ctx.fill();

    // Rim glint
    const glint = 0.2 + 0.15 * Math.sin(timeSec * 3 + colorId);
    ctx.fillStyle = `rgba(255, 255, 255,${glint.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(cx - radius * 0.35, cy - radius * 0.35, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic Glossy Marble (default)
    const mg = ctx.createRadialGradient(
      cx - radius * 0.32,
      cy - radius * 0.32,
      radius * 0.08,
      cx,
      cy,
      radius
    );
    mg.addColorStop(0, '#FFFFFF');
    mg.addColorStop(0.2, def.lightHex);
    mg.addColorStop(0.68, def.hex);
    mg.addColorStop(1, def.darkHex);
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Crisp top-left specular gleam + subtle bottom rim bounce
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.ellipse(cx - radius * 0.33, cy - radius * 0.36, radius * 0.26, radius * 0.15, -0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  if (colorBlind) {
    drawColorBlindSymbol(ctx, colorId, cx, cy, radius);
  }

  ctx.restore();
}

function drawTubeContainerBack(
  ctx: CanvasRenderingContext2D,
  skin: SkinId,
  t: TubeRect,
  isSelected: boolean,
  isHinted: boolean,
  isShaking: boolean
) {
  ctx.save();
  const rTop = skin === 'classic_candy' ? t.w * 0.18 : 4;
  const rBottom = skin === 'classic_candy' ? t.w * 0.38 : t.w * 0.48;

  // Background fill inside tube
  drawRoundedRectPath(ctx, t.x, t.y, t.w, t.h, rTop, rBottom);
  if (skin === 'classic_candy') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
  } else if (skin === 'water_juice') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  }
  ctx.fill();

  // Glow ring if selected or hinted
  if (isSelected || isHinted || isShaking) {
    ctx.strokeStyle = isShaking ? '#FF3BDF' : isHinted ? '#39E52E' : '#FF330A';
    ctx.lineWidth = 3;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  ctx.restore();
}

function drawTubeContainerFront(
  ctx: CanvasRenderingContext2D,
  skin: SkinId,
  t: TubeRect,
  capProgress: number,
  completeColor: number | null,
  isShaking: boolean
) {
  ctx.save();
  const rTop = skin === 'classic_candy' ? t.w * 0.18 : 4;
  const rBottom = skin === 'classic_candy' ? t.w * 0.38 : t.w * 0.48;

  // Rim / Lip
  const rimH = Math.max(5, t.w * 0.12);
  const rimExpand = skin === 'water_juice' ? 2 : 4;

  // Glass outline
  drawRoundedRectPath(ctx, t.x, t.y, t.w, t.h, rTop, rBottom);
  if (isShaking) {
    ctx.strokeStyle = '#FF3BDF';
    ctx.lineWidth = 2.5;
  } else if (skin === 'timerush_arcade') {
    ctx.strokeStyle = 'rgba(34, 238, 129, 0.8)';
    ctx.lineWidth = 2.2;
  } else if (skin === 'timerush_gold') {
    ctx.strokeStyle = 'rgba(255, 51, 10, 0.78)';
    ctx.lineWidth = 2.4;
  } else if (skin === 'water_neon') {
    ctx.strokeStyle = 'rgba(56, 248, 179, 0.65)';
    ctx.lineWidth = 2;
  } else if (skin === 'mystery_gems') {
    ctx.strokeStyle = 'rgba(180, 193, 254, 0.55)';
    ctx.lineWidth = 2;
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.lineWidth = 2;
  }
  ctx.stroke();

  // Top flared lip
  drawRoundedRectPath(
    ctx,
    t.x - rimExpand,
    t.y - rimH * 0.5,
    t.w + rimExpand * 2,
    rimH,
    rimH * 0.45,
    rimH * 0.45
  );
  ctx.fillStyle =
    skin === 'timerush_gold'
      ? 'rgba(255, 51, 10, 0.55)'
      : skin === 'timerush_arcade'
      ? 'rgba(34, 238, 129, 0.45)'
      : 'rgba(255, 255, 255, 0.25)';
  ctx.fill();
  ctx.strokeStyle =
    skin === 'timerush_gold'
      ? 'rgba(255, 133, 110, 0.9)'
      : 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Vertical glass reflection highlight
  const reflX = t.x + t.w * 0.16;
  const reflW = Math.max(2.5, t.w * 0.1);
  const reflGrad = ctx.createLinearGradient(reflX, t.y + 10, reflX, t.y + t.h - 14);
  reflGrad.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
  reflGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.12)');
  reflGrad.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
  ctx.fillStyle = reflGrad;
  drawRoundedRectPath(ctx, reflX, t.y + 10, reflW, t.h - 24, reflW / 2, reflW / 2);
  ctx.fill();

  // Measurement ticks for Neon Lab
  if (skin === 'water_neon') {
    ctx.strokeStyle = 'rgba(125, 252, 208, 0.35)';
    ctx.lineWidth = 1.2;
    for (let m = 1; m <= 3; m++) {
      const my = t.y + (t.h * m) / 4.2;
      ctx.beginPath();
      ctx.moveTo(t.x + t.w - 9, my);
      ctx.lineTo(t.x + t.w - 3, my);
      ctx.stroke();
    }
  }

  // Tube completion cap/cork when all 4 match
  if (capProgress > 0 && completeColor !== null) {
    const p = easeOutBack(Math.min(1, capProgress));
    const capH = Math.max(10, t.w * 0.24);
    const capY = t.y - capH * 0.72 - (1 - p) * 26;
    const def = ITEM_COLORS[completeColor % ITEM_COLORS.length];

    ctx.globalAlpha = Math.min(1, capProgress * 2);
    drawRoundedRectPath(
      ctx,
      t.x - 2,
      capY,
      t.w + 4,
      capH,
      capH * 0.45,
      3
    );
    const capGrad = ctx.createLinearGradient(t.x, capY, t.x + t.w, capY + capH);
    capGrad.addColorStop(0, '#FFDBD6');
    capGrad.addColorStop(0.45, skin === 'timerush_gold' ? '#FF330A' : def.lightHex);
    capGrad.addColorStop(1, skin === 'timerush_gold' ? '#B8130B' : def.hex);
    ctx.fillStyle = capGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.restore();
}

function drawWaterTubeContents(
  ctx: CanvasRenderingContext2D,
  skin: SkinId,
  t: TubeRect,
  layers: Array<{ color: number; units: number }>,
  wobbleAmp: number,
  timeSec: number,
  colorBlind: boolean
) {
  if (layers.length === 0) return;

  ctx.save();
  const rTop = 4;
  const rBottom = t.w * 0.48;
  // Clip to inside of bottle
  drawRoundedRectPath(ctx, t.x + 2, t.y + 2, t.w - 4, t.h - 4, rTop, rBottom - 2);
  ctx.clip();

  const bottomPad = t.w * 0.14;
  const topPad = t.w * 0.24;
  const usableH = t.h - bottomPad - topPad;
  const unitH = usableH / TUBE_CAPACITY;

  let currentY = t.y + t.h - bottomPad;

  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    if (layer.units <= 0.001) continue;
    const def = ITEM_COLORS[layer.color % ITEM_COLORS.length];
    const layerH = layer.units * unitH;
    const topY = currentY - layerH;
    const isTopLayer = i === layers.length - 1;

    const grad = ctx.createLinearGradient(t.x, topY, t.x + t.w, currentY);
    grad.addColorStop(0, def.lightHex);
    grad.addColorStop(0.45, def.hex);
    grad.addColorStop(1, def.darkHex);
    ctx.fillStyle = grad;

    ctx.beginPath();
    if (isTopLayer) {
      // Animated wavy liquid surface
      const waveAmp = (skin === 'water_juice' ? 2.4 : 1.5) + wobbleAmp * 5.5;
      const steps = 16;
      ctx.moveTo(t.x, currentY + (i === 0 ? bottomPad + 6 : 1));
      ctx.lineTo(t.x, topY);
      for (let s = 0; s <= steps; s++) {
        const frac = s / steps;
        const wx = t.x + frac * t.w;
        const wy =
          topY +
          Math.sin(frac * Math.PI * 2 + timeSec * 5.2 + t.index) * waveAmp;
        ctx.lineTo(wx, wy);
      }
      ctx.lineTo(t.x + t.w, currentY + (i === 0 ? bottomPad + 6 : 1));
    } else {
      ctx.rect(t.x, topY, t.w, layerH + (i === 0 ? bottomPad + 6 : 1));
    }
    ctx.closePath();
    ctx.fill();

    // Meniscus highlight on top of layer
    if (isTopLayer) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const waveAmp = (skin === 'water_juice' ? 2.4 : 1.5) + wobbleAmp * 5.5;
      for (let s = 0; s <= 16; s++) {
        const frac = s / 16;
        const wx = t.x + frac * t.w;
        const wy =
          topY +
          Math.sin(frac * Math.PI * 2 + timeSec * 5.2 + t.index) * waveAmp;
        if (s === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.stroke();
    }

    // Neon lab rising bubbles
    if (skin === 'water_neon' && layerH > 10) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      for (let b = 0; b < 2; b++) {
        const phase = (timeSec * 0.45 + b * 0.5 + i * 0.3 + t.index * 0.17) % 1;
        const bx = t.x + t.w * (0.3 + b * 0.4);
        const by = currentY - phase * layerH;
        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Color blind symbol centered on each unit slice
    if (colorBlind) {
      const wholeUnits = Math.max(1, Math.round(layer.units));
      for (let u = 0; u < wholeUnits; u++) {
        const sy = currentY - (u + 0.5) * (layerH / wholeUnits);
        drawColorBlindSymbol(ctx, layer.color, t.x + t.w / 2, sy, t.w * 0.28);
      }
    }

    currentY = topY;
  }

  ctx.restore();
}

function drawHintArrow(
  ctx: CanvasRenderingContext2D,
  fromTube: TubeRect,
  toTube: TubeRect,
  timeSec: number
) {
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 6);
  const startX = fromTube.x + fromTube.w / 2;
  const startY = fromTube.y - 16;
  const endX = toTube.x + toTube.w / 2;
  const endY = toTube.y - 16;
  const midX = (startX + endX) / 2;
  const peakY = Math.min(startY, endY) - 34 - pulse * 6;

  ctx.save();
  ctx.strokeStyle = '#39E52E';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.shadowColor = '#39E52E';
  ctx.shadowBlur = 10 + pulse * 6;

  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(midX, peakY, endX, endY);
  ctx.stroke();

  // Arrow head at endX, endY
  const ang = Math.atan2(endY - peakY, endX - midX);
  const headLen = 11;
  ctx.fillStyle = '#39E52E';
  ctx.beginPath();
  ctx.moveTo(endX, endY + 2);
  ctx.lineTo(endX - headLen * Math.cos(ang - 0.55), endY - headLen * Math.sin(ang - 0.55));
  ctx.lineTo(endX - headLen * Math.cos(ang + 0.55), endY - headLen * Math.sin(ang + 0.55));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function renderBoard(
  ctx: CanvasRenderingContext2D,
  layout: BoardLayout,
  state: RenderBoardState
) {
  const { width, height } = layout;
  drawSkinBackground(ctx, state.skin, width, height, state.timeSec);

  const isWater = state.mode === 'water';
  const ballR = layout.itemSize * 0.5;
  const anim = state.moveAnim;

  // Helper to get shake offset
  const getShakeX = (idx: number) => {
    if (state.shakeTube !== idx || state.shakeProgress <= 0) return 0;
    return Math.sin(state.shakeProgress * Math.PI * 6) * 7 * (1 - state.shakeProgress);
  };

  // Draw tubes (skip pouring source tube in normal pass if it's currently lifted & tilted in water mode)
  const pouringFromIdx = anim && anim.kind === 'water' ? anim.from : -1;

  for (let i = 0; i < layout.tubes.length; i++) {
    if (i === pouringFromIdx) continue;
    const baseT = layout.tubes[i];
    const shakeX = getShakeX(i);
    const t: TubeRect = shakeX ? { ...baseT, x: baseT.x + shakeX } : baseT;
    const isSelected = state.selectedTube === i;
    const isHinted = state.hint !== null && (state.hint.from === i || state.hint.to === i);
    const isShaking = state.shakeTube === i && state.shakeProgress > 0;

    drawTubeContainerBack(ctx, state.skin, t, isSelected, isHinted, isShaking);

    const items = state.tubes[i] ?? [];

    if (isWater) {
      // Group contiguous colors into fluid layers
      const layers: Array<{ color: number; units: number }> = [];
      for (let k = 0; k < items.length; k++) {
        const c = items[k];
        if (layers.length > 0 && layers[layers.length - 1].color === c) {
          layers[layers.length - 1].units += 1;
        } else {
          layers.push({ color: c, units: 1 });
        }
      }

      // If this tube is the target of an active water pour, animate rising level!
      let wobble = 0;
      if (anim && anim.kind === 'water' && anim.to === i) {
        const pourFrac = Math.max(0, Math.min(1, (anim.progress - 0.25) / 0.52));
        // Subtract the yet-to-arrive units (since state already committed or we subtract remaining)
        const remaining = (1 - pourFrac) * anim.count;
        if (layers.length > 0) {
          layers[layers.length - 1].units = Math.max(0, layers[layers.length - 1].units - remaining);
        }
        if (anim.progress >= 0.25 && anim.progress <= 0.85) {
          wobble = Math.sin(((anim.progress - 0.25) / 0.6) * Math.PI);
        }
      }

      // If selected in water mode, gently lift bottle vertically
      const liftY = isSelected ? -14 * easeOutBack(state.selectProgress) : 0;
      if (liftY !== 0) {
        ctx.save();
        ctx.translate(0, liftY);
        drawWaterTubeContents(ctx, state.skin, t, layers, isSelected ? 0.35 : wobble, state.timeSec, state.colorBlind);
        ctx.restore();
      } else {
        drawWaterTubeContents(ctx, state.skin, t, layers, wobble, state.timeSec, state.colorBlind);
      }
    } else {
      // Draw balls/gems/orbs/coins inside tube
      for (let slot = 0; slot < items.length; slot++) {
        // Hide the destination ball while ball fly animation is in flight
        if (anim && anim.kind === 'ball' && anim.to === i && slot === anim.toSlot && anim.progress < 1) {
          continue;
        }

        const isTopSelected = isSelected && slot === items.length - 1;
        const center = getSlotCenter(t, slot);
        let drawY = center.y;
        if (isTopSelected) {
          const liftAmt = easeOutBack(state.selectProgress);
          const bob = Math.sin(state.timeSec * 5) * 2.5;
          drawY = t.y - ballR * 1.15 * liftAmt + (1 - liftAmt) * (center.y - t.y) + bob * liftAmt;
        }

        const revAnim = state.revealAnims.find((r) => r.tubeIndex === i && r.slotIndex === slot);
        const isRevealed = state.mode !== 'mystery' || (state.revealed[i]?.[slot] ?? true);

        if (revAnim) {
          const p = revAnim.progress;
          const sx = Math.max(0.06, Math.abs(Math.cos(p * Math.PI)));
          const popScale = 1 + Math.sin(p * Math.PI) * 0.16;
          ctx.save();
          ctx.translate(center.x, drawY);
          ctx.scale(sx * popScale, popScale);
          if (p < 0.5) {
            drawHiddenMysteryBall(ctx, state.skin, 0, 0, ballR);
          } else {
            drawBallItem(ctx, state.skin, revAnim.color, 0, 0, ballR, state.colorBlind, state.timeSec);
          }
          ctx.restore();
        } else if (!isRevealed) {
          drawHiddenMysteryBall(ctx, state.skin, center.x, drawY, ballR);
        } else {
          drawBallItem(ctx, state.skin, items[slot], center.x, drawY, ballR, state.colorBlind, state.timeSec);
        }
      }
    }

    const completeColor =
      items.length === TUBE_CAPACITY && items.every((c) => c === items[0]) ? items[0] : null;
    const liftOffset = isWater && isSelected ? -14 * easeOutBack(state.selectProgress) : 0;
    if (liftOffset !== 0) {
      ctx.save();
      ctx.translate(0, liftOffset);
      drawTubeContainerFront(ctx, state.skin, t, state.completedCaps[i] ?? 0, completeColor, isShaking);
      ctx.restore();
    } else {
      drawTubeContainerFront(ctx, state.skin, t, state.completedCaps[i] ?? 0, completeColor, isShaking);
    }
  }

  // Render active flying ball animation
  if (anim && anim.kind === 'ball') {
    const srcTube = layout.tubes[anim.from];
    const dstTube = layout.tubes[anim.to];
    if (srcTube && dstTube) {
      const startPos = { x: srcTube.x + srcTube.w / 2, y: srcTube.y - ballR * 1.15 };
      const dstHover = { x: dstTube.x + dstTube.w / 2, y: dstTube.y - ballR * 1.15 };
      const dstSlot = getSlotCenter(dstTube, anim.toSlot);

      let bx = startPos.x;
      let by = startPos.y;
      if (anim.progress < 0.68) {
        const u = easeInOutCubic(anim.progress / 0.68);
        bx = startPos.x + (dstHover.x - startPos.x) * u;
        const arcPeak = Math.min(startPos.y, dstHover.y) - 34;
        const linearY = startPos.y + (dstHover.y - startPos.y) * u;
        by = linearY - Math.sin(u * Math.PI) * (linearY - arcPeak);
      } else {
        const u = easeOutBack(Math.min(1, (anim.progress - 0.68) / 0.32));
        bx = dstSlot.x;
        by = dstHover.y + (dstSlot.y - dstHover.y) * u;
      }

      drawBallItem(ctx, state.skin, anim.color, bx, by, ballR, state.colorBlind, state.timeSec);
    }
  }

  // Render active water pour bottle + liquid stream
  if (anim && anim.kind === 'water') {
    const srcTube = layout.tubes[anim.from];
    const dstTube = layout.tubes[anim.to];
    if (srcTube && dstTube) {
      const p = anim.progress;
      const fromRight = srcTube.x >= dstTube.x;
      const pourAnchorX = dstTube.x + dstTube.w / 2 + (fromRight ? dstTube.w * 0.68 : -dstTube.w * 0.68);
      const pourAnchorY = dstTube.y - srcTube.h * 0.42;

      let moveT = 0;
      let tiltRad = 0;
      if (p < 0.25) {
        moveT = easeInOutCubic(p / 0.25);
        tiltRad = moveT * (fromRight ? -0.92 : 0.92);
      } else if (p <= 0.77) {
        moveT = 1;
        tiltRad = fromRight ? -0.92 : 0.92;
      } else {
        moveT = 1 - easeInOutCubic((p - 0.77) / 0.23);
        tiltRad = moveT * (fromRight ? -0.92 : 0.92);
      }

      const curCenterX =
        srcTube.x + srcTube.w / 2 + (pourAnchorX - (srcTube.x + srcTube.w / 2)) * moveT;
      const curCenterY =
        srcTube.y + srcTube.h / 2 + (pourAnchorY - (srcTube.y + srcTube.h / 2)) * moveT;

      // Draw liquid stream during active pour phase
      if (p >= 0.24 && p <= 0.77) {
        const def = ITEM_COLORS[anim.color % ITEM_COLORS.length];
        const lipX =
          curCenterX +
          Math.sin(tiltRad) * (srcTube.h * 0.48) +
          (fromRight ? -srcTube.w * 0.2 : srcTube.w * 0.2);
        const lipY = curCenterY - Math.cos(tiltRad) * (srcTube.h * 0.48);
        const dstTopCenter = getSlotCenter(dstTube, Math.min(3, anim.toSlot));

        ctx.save();
        ctx.strokeStyle = def.hex;
        ctx.lineWidth = Math.max(4.5, srcTube.w * 0.14);
        ctx.lineCap = 'round';
        ctx.shadowColor = def.lightHex;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(lipX, lipY);
        ctx.quadraticCurveTo(
          (lipX + dstTube.x + dstTube.w / 2) / 2,
          lipY + 18,
          dstTube.x + dstTube.w / 2,
          dstTopCenter.y
        );
        ctx.stroke();
        ctx.restore();
      }

      // Draw tilted source bottle
      const srcItems = state.tubes[anim.from] ?? [];
      const layers: Array<{ color: number; units: number }> = [];
      for (let k = 0; k < srcItems.length; k++) {
        const c = srcItems[k];
        if (layers.length > 0 && layers[layers.length - 1].color === c) {
          layers[layers.length - 1].units += 1;
        } else {
          layers.push({ color: c, units: 1 });
        }
      }
      // Show remaining pouring liquid draining out
      const pourFrac = p < 0.25 ? 0 : p <= 0.77 ? (p - 0.25) / 0.52 : 1;
      const remainingPour = (1 - pourFrac) * anim.count;
      if (remainingPour > 0.01) {
        if (layers.length > 0 && layers[layers.length - 1].color === anim.color) {
          layers[layers.length - 1].units += remainingPour;
        } else {
          layers.push({ color: anim.color, units: remainingPour });
        }
      }

      ctx.save();
      ctx.translate(curCenterX, curCenterY);
      ctx.rotate(tiltRad);
      const localTube: TubeRect = {
        ...srcTube,
        x: -srcTube.w / 2,
        y: -srcTube.h / 2,
      };
      drawTubeContainerBack(ctx, state.skin, localTube, false, false, false);
      drawWaterTubeContents(ctx, state.skin, localTube, layers, 0.3, state.timeSec, state.colorBlind);
      drawTubeContainerFront(ctx, state.skin, localTube, 0, null, false);
      ctx.restore();
    }
  }

  // Hint arrow
  if (state.hint) {
    const f = layout.tubes[state.hint.from];
    const t = layout.tubes[state.hint.to];
    if (f && t) {
      drawHintArrow(ctx, f, t, state.timeSec);
    }
  }

  // Sparkle particles
  for (let i = 0; i < state.particles.length; i++) {
    const pt = state.particles[i];
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.alpha);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Floating combo / time bonus texts
  for (let i = 0; i < state.floatingTexts.length; i++) {
    const ft = state.floatingTexts[i];
    const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '900 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(10, 30, 34, 0.85)';
    ctx.lineWidth = 4;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
}

export function renderMiniPreview(
  ctx: CanvasRenderingContext2D,
  mode: GameModeId,
  skin: SkinId,
  width: number,
  height: number,
  timeSec: number,
  colorBlind: boolean
) {
  const sampleTubes =
    mode === 'mystery'
      ? [
          [0, 1, 2, 7],
          [4, 2, 0, 1],
          [7, 4, 1],
        ]
      : [
          [0, 0, 7, 7],
          [4, 2, 2, 0],
          [7, 4, 4],
        ];
  const sampleRevealed =
    mode === 'mystery'
      ? [
          [false, false, false, true],
          [false, false, false, true],
          [false, false, true],
        ]
      : sampleTubes.map((t) => t.map(() => true));

  const layout = computeBoardLayout(width, height + 18, sampleTubes.length);
  // Shift slightly down for mini preview
  for (const tb of layout.tubes) {
    tb.y -= 10;
  }

  renderBoard(ctx, layout, {
    mode,
    skin,
    tubes: sampleTubes,
    revealed: sampleRevealed,
    completedCaps: [0, 0, 0],
    selectedTube: null,
    selectProgress: 0,
    shakeTube: null,
    shakeProgress: 0,
    moveAnim: null,
    revealAnims: [],
    hint: null,
    particles: [],
    floatingTexts: [],
    colorBlind,
    timeSec,
  });
}
