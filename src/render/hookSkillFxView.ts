import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS, SPEAR_TIP_DIST } from '../core/constants';
import { listHookBleedTargets } from '../core/hookBleed';
import { isBrakeConvoyLeader } from '../core/hookBrakeConvoy';
import {
  listHookActiveFx,
  listHookBursts,
  tickHookSkillFx,
  type HookActiveFx,
  type HookBurstFx,
} from '../core/hookSkillFx';
import { HOOK_STAB } from '../heroes/hookKit';

export type HookSkillFxView = {
  /** 贴地层（烙印马蹄铁、犁地辙印、踏退金环、蓄势紧缩圈、携友流光） */
  under: Container;
  /** 空中层（绷紧钩矛麻绳、三连刺金红枪影、重木撞盾波、必杀破阵苍金风锥与震波） */
  over: Container;
  sync: (balls: readonly BallBody[], dt: number) => void;
  clear: () => void;
};

const OUTLINE = 0x26170d;
const GOLD_MAIN = 0xf0b429;
const GOLD_HI = 0xfff5b8;
const ROPE_MAIN = 0xc89a58;
const ROPE_DARK = 0x5c3a1a;
const EARTH_DARK = 0x2f1d0e;
const EARTH_MID = 0x5c3b1e;
const CRIMSON = 0xdc2626;
const CRIMSON_HI = 0xfca5a5;
const SKY_MAIN = 0x38bdf8;
const SKY_HI = 0xf0f9ff;

function unit(x: number, y: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  if (len < 1e-6) {
    return { x: 1, y: 0 };
  }
  return { x: x / len, y: y / len };
}

/** 开放圆弧辅助：必须先 moveTo 弧起点，避免 Pixi/Canvas 从上一子路径或 (0,0) 连出杂线。 */
function openArc(g: Graphics, cx: number, cy: number, r: number, a0: number, a1: number): void {
  g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
  g.arc(cx, cy, r, a0, a1);
}

/** 绘制五角眩晕金星 */
function drawStar(g: Graphics, cx: number, cy: number, outerR: number, innerR: number, rot: number, alpha: number): void {
  for (let i = 0; i < 10; i += 1) {
    const a = rot + (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) {
      g.moveTo(px, py);
    } else {
      g.lineTo(px, py);
    }
  }
  g.closePath();
  g.fill({ color: GOLD_HI, alpha });
  g.stroke({ color: OUTLINE, width: 0.028, join: 'round', alpha: alpha * 0.95 });
}

/** 绘制紧绷粗麻绳 + 倒刺黄金钩矛头 */
function drawHarpoonAndRope(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  alpha: number,
  showChevrons: boolean,
  phase: number,
  reverseChevrons = false,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.08) {
    return;
  }
  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;

  const neckDist = Math.max(0, dist - 0.56);
  const neckX = x0 + ux * neckDist;
  const neckY = y0 + uy * neckDist;

  // 麻绳投影与主干
  g.moveTo(x0, y0 + 0.07);
  g.lineTo(neckX, neckY + 0.07);
  g.stroke({ color: 0x160f08, width: 0.12, cap: 'round', alpha: 0.4 * alpha });

  g.moveTo(x0, y0);
  g.lineTo(neckX, neckY);
  g.stroke({ color: OUTLINE, width: 0.125, cap: 'round', alpha: 0.96 * alpha });
  g.moveTo(x0, y0);
  g.lineTo(neckX, neckY);
  g.stroke({ color: ROPE_MAIN, width: 0.075, cap: 'round', alpha });

  // 螺旋绞绳节纹
  const knots = Math.min(18, Math.floor(neckDist / 0.28));
  for (let i = 1; i <= knots; i += 1) {
    const d = (i / (knots + 1)) * neckDist;
    const kx = x0 + ux * d;
    const ky = y0 + uy * d;
    g.moveTo(kx - ux * 0.035 - nx * 0.048, ky - uy * 0.035 - ny * 0.048);
    g.lineTo(kx + ux * 0.035 + nx * 0.048, ky + uy * 0.035 + ny * 0.048);
  }
  if (knots > 0) {
    g.stroke({ color: ROPE_DARK, width: 0.032, cap: 'round', alpha: 0.9 * alpha });
  }

  // 绳侧三道疾风牵引箭头（reverseChevrons=true 时反向朝施法者收绳 <<<，强化“生擒拉回”视觉）
  if (showChevrons && dist > 1.3) {
    const midStart = dist * 0.28;
    const span = dist * 0.44;
    for (let i = 0; i < 3; i += 1) {
      const frac = (phase * 3.6 + i * 0.33) % 1;
      const cd = reverseChevrons ? midStart + (1 - frac) * span : midStart + frac * span;
      const cx = x0 + ux * cd;
      const cy = y0 + uy * cd;
      const dirSign = reverseChevrons ? -1 : 1;
      for (const side of [-1, 1] as const) {
        const bx = cx + nx * side * 0.26;
        const by = cy + ny * side * 0.26;
        g.moveTo(
          bx - ux * 0.16 * dirSign + nx * side * 0.1,
          by - uy * 0.16 * dirSign + ny * side * 0.1,
        );
        g.lineTo(bx + ux * 0.1 * dirSign, by + uy * 0.1 * dirSign);
        g.lineTo(
          bx - ux * 0.16 * dirSign - nx * side * 0.06,
          by - uy * 0.16 * dirSign - ny * side * 0.06,
        );
      }
    }
    g.stroke({ color: GOLD_HI, width: 0.056, cap: 'round', join: 'round', alpha: 0.94 * alpha });
  }

  // 黄金双倒刺钩矛头（嵌在 x1, y1）
  g.moveTo(x1, y1);
  g.lineTo(x1 - ux * 0.58 + nx * 0.25, y1 - uy * 0.58 + ny * 0.25);
  g.lineTo(x1 - ux * 0.42 + nx * 0.07, y1 - uy * 0.42 + ny * 0.07);
  g.lineTo(x1 - ux * 0.62, y1 - uy * 0.62);
  g.lineTo(x1 - ux * 0.42 - nx * 0.07, y1 - uy * 0.42 - ny * 0.07);
  g.lineTo(x1 - ux * 0.58 - nx * 0.25, y1 - uy * 0.58 - ny * 0.25);
  g.closePath();
  g.fill({ color: GOLD_MAIN, alpha });
  g.stroke({ color: OUTLINE, width: 0.038, join: 'round', alpha: 0.98 * alpha });

  // 矛脊高光
  g.moveTo(x1 - ux * 0.05, y1 - uy * 0.05);
  g.lineTo(x1 - ux * 0.48, y1 - uy * 0.48);
  g.stroke({ color: GOLD_HI, width: 0.034, cap: 'round', alpha: 0.96 * alpha });
}

/** 绘制 3·盾冲 前置重型包铁圆弧撞盾（置于马头前沿 1.82 之前，对应 Demo 3·盾冲） */
function drawBatteringShieldBow(
  g: Graphics,
  baseCx: number,
  baseCy: number,
  dirX: number,
  dirY: number,
  scale: number,
  alpha: number,
): void {
  const ang = Math.atan2(dirY, dirX);
  const cx = baseCx + dirX * 0.58;
  const cy = baseCy + dirY * 0.58;
  const r = BALL_RADIUS * 1.38 * scale;
  const halfSpan = 0.98;

  // 外层金色冲击气浪光晕
  openArc(g, cx, cy, r + 0.18, ang - halfSpan * 0.92, ang + halfSpan * 0.92);
  g.stroke({ color: GOLD_HI, width: 0.28, cap: 'round', alpha: 0.45 * alpha });

  // 身周扇形金芒衬底
  g.moveTo(cx + dirX * 0.42, cy + dirY * 0.42);
  g.arc(cx, cy, r - 0.04, ang - halfSpan * 0.86, ang + halfSpan * 0.86);
  g.closePath();
  g.fill({ color: GOLD_MAIN, alpha: 0.34 * alpha });

  // 厚重橡木包铁弧盾主体
  openArc(g, cx, cy, r, ang - halfSpan, ang + halfSpan);
  g.stroke({ color: OUTLINE, width: 0.28, cap: 'round', alpha: 0.96 * alpha });
  openArc(g, cx, cy, r, ang - halfSpan, ang + halfSpan);
  g.stroke({ color: 0xa3743b, width: 0.19, cap: 'round', alpha });
  openArc(g, cx, cy, r + 0.035, ang - halfSpan * 0.95, ang + halfSpan * 0.95);
  g.stroke({ color: 0xf0ca80, width: 0.058, cap: 'round', alpha: 0.95 * alpha });

  // 中央破城撞锥脐钉与两侧铆钉
  const tipX = cx + dirX * (r + 0.26);
  const tipY = cy + dirY * (r + 0.26);
  const px = -dirY;
  const py = dirX;
  g.moveTo(cx + dirX * (r + 0.04) + px * 0.17, cy + dirY * (r + 0.04) + py * 0.17);
  g.lineTo(tipX, tipY);
  g.lineTo(cx + dirX * (r + 0.04) - px * 0.17, cy + dirY * (r + 0.04) - py * 0.17);
  g.closePath();
  g.fill({ color: GOLD_HI, alpha });
  g.stroke({ color: OUTLINE, width: 0.038, join: 'round', alpha: 0.96 * alpha });

  for (const da of [-0.74, -0.38, 0.38, 0.74]) {
    const a = ang + da;
    g.circle(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.045);
    g.fill({ color: GOLD_HI, alpha });
  }
}

/** 绘制 4·蓄势 地面发光马蹄铁烙印（对应 Demo 4·蓄势） */
function drawHorseshoeBrand(
  g: Graphics,
  cx: number,
  cy: number,
  dirX: number,
  dirY: number,
  alpha: number,
): void {
  const ang = Math.atan2(dirY, dirX);
  const r = 0.66;
  const startA = ang + 0.72;
  const endA = ang + Math.PI * 2 - 0.72;

  // 外层赤金灼烧地面光晕
  openArc(g, cx, cy, r, startA, endA);
  g.stroke({ color: 0xf59e0b, width: 0.36, cap: 'square', alpha: 0.45 * alpha });

  // 马蹄铁深棕轮廓与亮金铁身
  openArc(g, cx, cy, r, startA, endA);
  g.stroke({ color: OUTLINE, width: 0.24, cap: 'square', alpha: 0.94 * alpha });
  openArc(g, cx, cy, r, startA, endA);
  g.stroke({ color: GOLD_MAIN, width: 0.16, cap: 'square', alpha });
  openArc(g, cx, cy, r, startA + 0.08, endA - 0.08);
  g.stroke({ color: GOLD_HI, width: 0.062, cap: 'round', alpha: 0.95 * alpha });

  // 6 枚马蹄钉孔
  for (let i = 0; i < 6; i += 1) {
    const a = startA + 0.22 + (i / 5) * (endA - startA - 0.44);
    g.circle(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.036);
    g.fill({ color: OUTLINE, alpha: 0.9 * alpha });
  }
}

/** 绘制 5·无畏冲锋 破阵苍蓝鎏金音障风锥（对应 Demo 5·无畏冲锋） */
function drawUltWindCone(
  g: Graphics,
  ball: BallBody,
  dirX: number,
  dirY: number,
  speedRatio: number,
  phase: number,
): void {
  const px = -dirY;
  const py = dirX;
  const tipDist = SPEAR_TIP_DIST + 0.28;
  const tipX = ball.x + dirX * tipDist;
  const tipY = ball.y + dirY * tipDist;
  const backDist = 1.75 + speedRatio * 0.85;
  const wingW = 1.32 + speedRatio * 0.55;

  const bL_X = ball.x - dirX * backDist + px * wingW;
  const bL_Y = ball.y - dirY * backDist + py * wingW;
  const bR_X = ball.x - dirX * backDist - px * wingW;
  const bR_Y = ball.y - dirY * backDist - py * wingW;

  // 外层苍蓝破阵风锥流翼
  g.moveTo(tipX, tipY);
  g.quadraticCurveTo(ball.x + dirX * 0.65 + px * (wingW * 0.68), ball.y + dirY * 0.65 + py * (wingW * 0.68), bL_X, bL_Y);
  g.lineTo(ball.x - dirX * (backDist * 0.42), ball.y - dirY * (backDist * 0.42));
  g.lineTo(bR_X, bR_Y);
  g.quadraticCurveTo(ball.x + dirX * 0.65 - px * (wingW * 0.68), ball.y + dirY * 0.65 - py * (wingW * 0.68), tipX, tipY);
  g.closePath();
  g.fill({ color: SKY_MAIN, alpha: 0.38 + 0.14 * speedRatio });

  // 风锥外缘高对比暗蓝底衬 + 亮白苍青流线（左右各 2 道）
  for (const s of [-1, 1] as const) {
    g.moveTo(tipX - dirX * 0.06, tipY - dirY * 0.06);
    g.quadraticCurveTo(
      ball.x + dirX * 0.6 + px * s * (wingW * 0.66),
      ball.y + dirY * 0.6 + py * s * (wingW * 0.66),
      ball.x - dirX * backDist + px * s * wingW,
      ball.y - dirY * backDist + py * s * wingW,
    );
    g.stroke({ color: 0x0c4a6e, width: 0.12, cap: 'round', alpha: 0.65 });

    g.moveTo(tipX - dirX * 0.06, tipY - dirY * 0.06);
    g.quadraticCurveTo(
      ball.x + dirX * 0.6 + px * s * (wingW * 0.66),
      ball.y + dirY * 0.6 + py * s * (wingW * 0.66),
      ball.x - dirX * backDist + px * s * wingW,
      ball.y - dirY * backDist + py * s * wingW,
    );
    g.stroke({ color: SKY_HI, width: 0.072, cap: 'round', alpha: 0.94 });

    g.moveTo(tipX - dirX * 0.35, tipY - dirY * 0.35);
    g.quadraticCurveTo(
      ball.x + dirX * 0.25 + px * s * (wingW * 0.42),
      ball.y + dirY * 0.25 + py * s * (wingW * 0.42),
      ball.x - dirX * (backDist * 0.82) + px * s * (wingW * 0.65),
      ball.y - dirY * (backDist * 0.82) + py * s * (wingW * 0.65),
    );
    g.stroke({ color: 0x7dd3fc, width: 0.052, cap: 'round', alpha: 0.84 });
  }

  // 枪杆贯通苍金能量光束
  g.moveTo(ball.x + dirX * 0.35, ball.y + dirY * 0.35);
  g.lineTo(tipX, tipY);
  g.stroke({ color: SKY_HI, width: 0.15, cap: 'round', alpha: 0.9 });
  g.moveTo(ball.x + dirX * 0.35, ball.y + dirY * 0.35);
  g.lineTo(tipX, tipY);
  g.stroke({ color: GOLD_HI, width: 0.065, cap: 'round', alpha: 0.98 });

  // 3 道环绕枪身向后掠动的黄金音障弧箍（严格使用 openArc）
  const ang = Math.atan2(dirY, dirX);
  for (let i = 0; i < 3; i += 1) {
    const pulse = (phase * 2.6 + i / 3) % 1;
    const d = 2.05 - pulse * 1.65;
    const rad = 0.32 + pulse * 0.74;
    const cx = ball.x + dirX * d;
    const cy = ball.y + dirY * d;
    const aAlpha = (1 - pulse * 0.5) * 0.95;
    openArc(g, cx, cy, rad, ang - 1.15, ang + 1.15);
    g.stroke({ color: OUTLINE, width: 0.1, cap: 'round', alpha: aAlpha * 0.9 });
    openArc(g, cx, cy, rad, ang - 1.15, ang + 1.15);
    g.stroke({ color: GOLD_MAIN, width: 0.058, cap: 'round', alpha: aAlpha });
  }
}

/** 绘制 2·连刺 单发枪影（严格贴合 74°×3.4/3.85 真实连刺扇面与终结前探包络） */
function drawStabThrustBurst(g: Graphics, burst: Extract<HookBurstFx, { kind: 'stabThrust' }>): void {
  const t = Math.max(0, Math.min(1, burst.remain / Math.max(burst.life, 1e-6)));
  const fade = Math.min(1, t * 1.45);
  const baseAng = Math.atan2(burst.dirY, burst.dirX);
  const isFinisher = burst.stepIndex === 2;
  const offAng = burst.stepIndex === 0 ? -0.36 : burst.stepIndex === 1 ? 0.36 : 0;
  const ang = baseAng + offAng;
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const nx = -uy;
  const ny = ux;

  const latOff = burst.stepIndex === 0 ? -0.46 : burst.stepIndex === 1 ? 0.46 : 0;
  const pop = 1 - Math.pow(1 - Math.min(1, (1 - t) * 4.8), 2);
  const maxReach = isFinisher
    ? HOOK_STAB.range + HOOK_STAB.finisherBonusRange + 0.2
    : HOOK_STAB.range + 0.12;
  const reach = 1.4 + (maxReach - 1.4) * (0.35 + 0.65 * pop);

  const startX = burst.x + ux * 1.24 + nx * (latOff * 0.62);
  const startY = burst.y + uy * 1.24 + ny * (latOff * 0.62);
  const tipX = burst.x + ux * reach + nx * latOff;
  const tipY = burst.y + uy * reach + ny * latOff;

  // 突刺锥形气浪尾羽
  const wakeW = isFinisher ? 0.52 : 0.32;
  g.moveTo(tipX, tipY);
  g.lineTo(startX + nx * wakeW, startY + ny * wakeW);
  g.lineTo(startX - nx * wakeW, startY - ny * wakeW);
  g.closePath();
  g.fill({ color: isFinisher ? CRIMSON : GOLD_MAIN, alpha: (isFinisher ? 0.54 : 0.4) * fade });

  // 枪杆实体残影
  const neckX = tipX - ux * (isFinisher ? 0.7 : 0.48);
  const neckY = tipY - uy * (isFinisher ? 0.7 : 0.48);
  g.moveTo(startX, startY);
  g.lineTo(neckX, neckY);
  g.stroke({ color: OUTLINE, width: isFinisher ? 0.17 : 0.11, cap: 'round', alpha: 0.95 * fade });
  g.moveTo(startX, startY);
  g.lineTo(neckX, neckY);
  g.stroke({ color: isFinisher ? 0xb91c1c : GOLD_MAIN, width: isFinisher ? 0.1 : 0.064, cap: 'round', alpha: fade });

  // 实体矛头
  const headW = isFinisher ? 0.31 : 0.18;
  const headL = isFinisher ? 0.72 : 0.48;
  g.moveTo(tipX, tipY);
  g.lineTo(tipX - ux * headL + nx * headW, tipY - uy * headL + ny * headW);
  g.lineTo(tipX - ux * (headL * 0.78), tipY - uy * (headL * 0.78));
  g.lineTo(tipX - ux * headL - nx * headW, tipY - uy * headL - ny * headW);
  g.closePath();
  g.fill({ color: isFinisher ? GOLD_MAIN : 0xeef4fa, alpha: fade });
  g.stroke({ color: OUTLINE, width: 0.038, join: 'round', alpha: 0.96 * fade });

  g.moveTo(tipX - ux * 0.04, tipY - uy * 0.04);
  g.lineTo(tipX - ux * (headL * 0.74), tipY - uy * (headL * 0.74));
  g.stroke({ color: GOLD_HI, width: isFinisher ? 0.044 : 0.03, cap: 'round', alpha: fade });

  // 命中瞬间刺穿冲击环（每一刺中敌都有清晰反馈）
  if (burst.hit) {
    const prog = 1 - t;
    g.circle(burst.hitX, burst.hitY, (isFinisher ? 0.55 : 0.36) + prog * (isFinisher ? 0.95 : 0.55));
    g.stroke({
      color: isFinisher ? GOLD_HI : GOLD_MAIN,
      width: (isFinisher ? 0.085 : 0.055) * fade,
      alpha: 0.72 * fade,
    });
  }

  // 第三下重刺命中：五角眩晕金星 + 飞溅血珠（对应 Demo 2·连刺）
  if (isFinisher && burst.hit) {
    const prog = 1 - t;
    for (let s = 0; s < 3; s += 1) {
      const sa = baseAng - 0.55 + s * 0.52;
      const sr = 0.45 + prog * 0.42 + (s % 2) * 0.14;
      drawStar(
        g,
        burst.hitX - ux * 0.35 + Math.cos(sa) * sr,
        burst.hitY - uy * 0.35 + Math.sin(sa) * sr - 0.25,
        0.16,
        0.068,
        prog * 4 + s,
        fade,
      );
    }
    const drops = burst.bleedTech ? 7 : 4;
    for (let d = 0; d < drops; d += 1) {
      const da = baseAng + Math.PI + (d - (drops - 1) / 2) * 0.36;
      const dr = 0.34 + prog * (0.58 + (d % 3) * 0.18);
      const bx = burst.hitX + Math.cos(da) * dr;
      const by = burst.hitY + Math.sin(da) * dr;
      g.circle(bx, by, burst.bleedTech ? 0.075 : 0.056);
      g.fill({ color: CRIMSON, alpha: fade });
      g.stroke({ color: 0x450a0a, width: 0.024, alpha: 0.92 * fade });
    }
  }
}

export function createHookSkillFxView(): HookSkillFxView {
  const under = new Container();
  under.eventMode = 'none';
  const underGfx = new Graphics();
  under.addChild(underGfx);

  const over = new Container();
  over.eventMode = 'none';
  const overGfx = new Graphics();
  over.addChild(overGfx);

  let clock = 0;

  const drawUnderBurst = (burst: HookBurstFx): void => {
    const t = Math.max(0, Math.min(1, burst.remain / Math.max(burst.life, 1e-6)));
    if (burst.kind === 'shoveFurrow' || burst.kind === 'ultFurrow') {
      const nx = -burst.dirY;
      const ny = burst.dirX;
      const sep = burst.kind === 'ultFurrow' ? 0.44 : 0.38;
      const w = burst.kind === 'ultFurrow' ? 0.22 : 0.19;
      for (const side of [-1, 1] as const) {
        const ox = nx * side * sep;
        const oy = ny * side * sep;
        underGfx.moveTo(burst.x0 + ox, burst.y0 + oy);
        underGfx.lineTo(burst.x1 + ox, burst.y1 + oy);
        underGfx.stroke({ color: EARTH_DARK, width: w, cap: 'round', alpha: 0.8 * t });
        underGfx.moveTo(burst.x0 + ox, burst.y0 + oy);
        underGfx.lineTo(burst.x1 + ox, burst.y1 + oy);
        underGfx.stroke({ color: EARTH_MID, width: w * 0.52, cap: 'round', alpha: 0.62 * t });
      }
      return;
    }

    if (burst.kind === 'brakeBrand') {
      drawHorseshoeBrand(underGfx, burst.x, burst.y, burst.dirX, burst.dirY, t);
      const prog = 1 - t;
      const nx = -burst.dirY;
      const ny = burst.dirX;
      for (const s of [-0.64, -0.34, 0.34, 0.64]) {
        const x0 = burst.x + burst.dirX * (0.32 + prog * 0.6) + nx * s;
        const y0 = burst.y + burst.dirY * (0.32 + prog * 0.6) + ny * s;
        underGfx.moveTo(x0, y0);
        underGfx.lineTo(x0 + burst.dirX * 1.45, y0 + burst.dirY * 1.45);
      }
      underGfx.stroke({ color: GOLD_HI, width: 0.055, cap: 'round', alpha: Math.max(0, (t - 0.25) * 1.25) });
      return;
    }

    if (burst.kind === 'ultStomp') {
      // 5·无畏冲锋：三步踏退递增金色符文震地椭圆环（对应 Demo 5）
      const baseR = burst.step === 1 ? 0.66 : burst.step === 2 ? 0.9 : 1.18;
      const r = baseR * (0.92 + 0.12 * (1 - t));
      const ux = burst.dirX;
      const uy = burst.dirY;
      const nx = -uy;
      const ny = ux;
      const segs = 28;
      for (let pass = 0; pass < 3; pass += 1) {
        for (let i = 0; i <= segs; i += 1) {
          const a = (i / segs) * Math.PI * 2;
          const ca = Math.cos(a) * (r * 0.56);
          const sa = Math.sin(a) * r;
          const px = burst.x + ux * ca + nx * sa;
          const py = burst.y + uy * ca + ny * sa;
          if (i === 0) {
            underGfx.moveTo(px, py);
          } else {
            underGfx.lineTo(px, py);
          }
        }
        if (pass === 0) {
          underGfx.stroke({ color: 0xf59e0b, width: 0.22, alpha: 0.38 * t });
        } else if (pass === 1) {
          underGfx.stroke({ color: OUTLINE, width: 0.135, alpha: 0.85 * t });
        } else {
          underGfx.stroke({ color: GOLD_HI, width: 0.075, alpha: 0.96 * t });
        }
      }
      // 环内符文刻度短齿
      for (let i = 0; i < 10; i += 1) {
        const a = (i / 10) * Math.PI * 2;
        const c0 = Math.cos(a) * (r * 0.44);
        const s0 = Math.sin(a) * (r * 0.82);
        const c1 = Math.cos(a) * (r * 0.54);
        const s1 = Math.sin(a) * (r * 0.96);
        underGfx.moveTo(burst.x + ux * c0 + nx * s0, burst.y + uy * c0 + ny * s0);
        underGfx.lineTo(burst.x + ux * c1 + nx * s1, burst.y + uy * c1 + ny * s1);
      }
      underGfx.stroke({ color: GOLD_MAIN, width: 0.042, cap: 'round', alpha: 0.9 * t });
    }
  };

  const drawOverBurst = (burst: HookBurstFx): void => {
    const t = Math.max(0, Math.min(1, burst.remain / Math.max(burst.life, 1e-6)));
    const prog = 1 - t;

    if (burst.kind === 'hookMiss') {
      const ext = prog < 0.45 ? prog / 0.45 : 1 - (prog - 0.45) / 0.55;
      const dist = Math.max(0.4, burst.range * 0.86 * ext);
      const tipX = burst.x + burst.dirX * dist;
      const tipY = burst.y + burst.dirY * dist;
      drawHarpoonAndRope(
        overGfx,
        burst.x + burst.dirX * 0.45,
        burst.y + burst.dirY * 0.45,
        tipX,
        tipY,
        Math.min(1, t * 1.5),
        false,
        clock,
      );
      if (prog >= 0.38 && prog <= 0.72) {
        const maxX = burst.x + burst.dirX * (burst.range * 0.86);
        const maxY = burst.y + burst.dirY * (burst.range * 0.86);
        overGfx.circle(maxX, maxY, 0.28 + (prog - 0.38) * 0.9);
        overGfx.stroke({ color: 0xe7d3b0, width: 0.048, alpha: t * 0.75 });
      }
      return;
    }

    if (burst.kind === 'hookLatch') {
      const rays = 9;
      for (let i = 0; i < rays; i += 1) {
        const a = Math.atan2(burst.dirY, burst.dirX) + Math.PI + (i - (rays - 1) / 2) * 0.32;
        const r0 = 0.14 + prog * 0.18;
        const r1 = (i % 2 === 0 ? 0.86 : 0.56) * (0.6 + prog * 0.55);
        overGfx.moveTo(burst.x + Math.cos(a) * r0, burst.y + Math.sin(a) * r0);
        overGfx.lineTo(burst.x + Math.cos(a) * r1, burst.y + Math.sin(a) * r1);
      }
      overGfx.stroke({ color: OUTLINE, width: 0.095, cap: 'round', alpha: 0.85 * t });
      for (let i = 0; i < rays; i += 1) {
        const a = Math.atan2(burst.dirY, burst.dirX) + Math.PI + (i - (rays - 1) / 2) * 0.32;
        const r0 = 0.14 + prog * 0.18;
        const r1 = (i % 2 === 0 ? 0.86 : 0.56) * (0.6 + prog * 0.55);
        overGfx.moveTo(burst.x + Math.cos(a) * r0, burst.y + Math.sin(a) * r0);
        overGfx.lineTo(burst.x + Math.cos(a) * r1, burst.y + Math.sin(a) * r1);
      }
      overGfx.stroke({ color: GOLD_HI, width: 0.056, cap: 'round', alpha: t });
      overGfx.circle(burst.x, burst.y, 0.24 * t);
      overGfx.fill({ color: 0xffffff, alpha: 0.92 * t });

      if (burst.farTech) {
        overGfx.circle(burst.x, burst.y, 0.55 + prog * 0.95);
        overGfx.stroke({ color: GOLD_MAIN, width: 0.09, alpha: t * 0.96 });
        overGfx.circle(burst.x, burst.y, 0.78 + prog * 1.25);
        overGfx.stroke({ color: CRIMSON, width: 0.058, alpha: t * 0.82 });
        const baseA = Math.atan2(burst.dirY, burst.dirX) + Math.PI;
        for (let s = -1; s <= 1; s += 1) {
          const sa = baseA + s * 0.62;
          const sr = 0.42 + prog * 0.78;
          drawStar(
            overGfx,
            burst.x + Math.cos(sa) * sr,
            burst.y + Math.sin(sa) * sr,
            0.16 * (0.65 + 0.35 * t),
            0.072 * (0.65 + 0.35 * t),
            prog * 3.2 + s,
            t * 0.95,
          );
        }
      }
      return;
    }

    if (burst.kind === 'hookArrive') {
      const ang = Math.atan2(burst.dirY, burst.dirX);
      const r = 0.55 + prog * 0.65;
      openArc(overGfx, burst.x, burst.y, r, ang - 1.1, ang + 1.1);
      overGfx.stroke({ color: GOLD_HI, width: 0.085, cap: 'round', alpha: t });
      return;
    }

    if (burst.kind === 'stabThrust') {
      drawStabThrustBurst(overGfx, burst);
      return;
    }

    if (burst.kind === 'shoveSlam') {
      const ang = Math.atan2(burst.dirY, burst.dirX);
      for (let w = 0; w < 2; w += 1) {
        const dist = 0.28 + w * 0.62 + prog * (0.95 + w * 0.45);
        const cx = burst.x + burst.dirX * (dist * 0.45);
        const cy = burst.y + burst.dirY * (dist * 0.45);
        const rad = (0.76 + w * 0.5) * (0.8 + prog * 0.4);
        openArc(overGfx, cx, cy, rad, ang - 0.95, ang + 0.95);
        overGfx.stroke({ color: 0x1e3a5f, width: (0.2 - w * 0.04) * t, cap: 'round', alpha: 0.55 * t });
        openArc(overGfx, cx, cy, rad, ang - 0.95, ang + 0.95);
        overGfx.stroke({ color: SKY_HI, width: (0.13 - w * 0.025) * t, cap: 'round', alpha: 0.94 * t });
      }
      if (burst.shieldTech) {
        overGfx.circle(burst.casterX, burst.casterY, BALL_RADIUS + 0.22 + prog * 0.25);
        overGfx.stroke({ color: GOLD_HI, width: 0.09, alpha: t * 0.92 });
      }
      return;
    }

    if (burst.kind === 'ultCleave') {
      const px = -burst.dirY * burst.side;
      const py = burst.dirX * burst.side;
      const x0 = burst.x;
      const y0 = burst.y;
      const x1 = burst.x - burst.dirX * 0.45 + px * (1.35 + prog * 0.65);
      const y1 = burst.y - burst.dirY * 0.45 + py * (1.35 + prog * 0.65);
      const ctrlX = burst.x + burst.dirX * 0.35 + px * 0.78;
      const ctrlY = burst.y + burst.dirY * 0.35 + py * 0.78;

      overGfx.moveTo(x0, y0);
      overGfx.quadraticCurveTo(ctrlX, ctrlY, x1, y1);
      overGfx.stroke({ color: SKY_MAIN, width: 0.18 * t, cap: 'round', alpha: 0.86 * t });
      overGfx.moveTo(x0, y0);
      overGfx.quadraticCurveTo(ctrlX, ctrlY, x1, y1);
      overGfx.stroke({ color: 0xffffff, width: 0.085 * t, cap: 'round', alpha: 0.98 * t });
      return;
    }

    if (burst.kind === 'ultWallSlam') {
      const r = 0.5 + prog * 1.15;
      overGfx.circle(burst.x, burst.y, r);
      overGfx.stroke({ color: GOLD_HI, width: 0.095 * t, alpha: 0.9 * t });
      for (let i = 0; i < 7; i += 1) {
        const a = Math.atan2(-burst.dirY, -burst.dirX) + (i - 3) * 0.36;
        overGfx.moveTo(burst.x, burst.y);
        overGfx.lineTo(burst.x + Math.cos(a) * (r * 1.15), burst.y + Math.sin(a) * (r * 1.15));
      }
      overGfx.stroke({ color: GOLD_MAIN, width: 0.052, cap: 'round', alpha: 0.88 * t });
    }
  };

  const drawActiveFx = (fx: HookActiveFx, byId: Map<number, BallBody>): void => {
    const caster = byId.get(fx.ballId);
    if (!caster || !caster.inPlay) {
      return;
    }

    if (fx.kind === 'windup') {
      const p = 1 - Math.max(0, Math.min(1, fx.remain / Math.max(fx.total, 1e-6)));
      const d = unit(fx.aimX, fx.aimY);
      if (fx.slot === 1) {
        const hx = caster.x + d.x * 0.45 - d.y * 0.35;
        const hy = caster.y + d.y * 0.45 + d.x * 0.35;
        overGfx.circle(hx, hy, 0.22 + (1 - p) * 0.14);
        overGfx.stroke({ color: GOLD_HI, width: 0.05, alpha: 0.88 });
        const target = fx.targetId >= 0 ? byId.get(fx.targetId) : undefined;
        if (target && target.inPlay) {
          const tr = target.radius + 0.26;
          for (let i = 0; i < 4; i += 1) {
            const a = (i / 4) * Math.PI * 2 + clock * 2.5;
            openArc(overGfx, target.x, target.y, tr, a - 0.22, a + 0.22);
          }
          overGfx.stroke({ color: GOLD_MAIN, width: 0.058, cap: 'round', alpha: 0.9 });
        }
      } else if (fx.slot === 2) {
        const tx = caster.x + d.x * SPEAR_TIP_DIST;
        const ty = caster.y + d.y * SPEAR_TIP_DIST;
        drawStar(overGfx, tx, ty, 0.28 * (0.6 + p * 0.5), 0.1, clock * 6, 0.95);
      } else if (fx.slot === 3) {
        drawBatteringShieldBow(overGfx, caster.x, caster.y, d.x, d.y, 0.88 + 0.12 * p, 0.58 + 0.4 * p);
      }
      return;
    }

    if (fx.kind === 'hookYank') {
      const target = byId.get(fx.targetId);
      if (!target || !target.inPlay) {
        return;
      }
      const d = unit(target.x - caster.x, target.y - caster.y);
      const startX = caster.x + d.x * 0.48 - d.y * 0.3;
      const startY = caster.y + d.y * 0.48 + d.x * 0.3;
      const endX = target.x - d.x * (target.radius * 0.72);
      const endY = target.y - d.y * (target.radius * 0.72);

      // 猎物脚下被硬生生拖曳犁出的双道土痕与束缚金箍
      const nx = -d.y;
      const ny = d.x;
      for (const s of [-0.36, 0.36] as const) {
        const tx0 = target.x + nx * s;
        const ty0 = target.y + ny * s;
        underGfx.moveTo(tx0, ty0);
        underGfx.lineTo(tx0 + d.x * 0.95, ty0 + d.y * 0.95);
      }
      underGfx.stroke({ color: EARTH_DARK, width: 0.12, cap: 'round', alpha: 0.55 });
      const angToCaster = Math.atan2(-d.y, -d.x);
      openArc(overGfx, target.x, target.y, target.radius * 1.05, angToCaster + 1.15, angToCaster + Math.PI * 2 - 1.15);
      overGfx.stroke({ color: GOLD_MAIN, width: 0.075, cap: 'round', alpha: 0.92 });

      drawHarpoonAndRope(overGfx, startX, startY, endX, endY, 1, true, clock, true);
      return;
    }

    if (fx.kind === 'dash') {
      drawBatteringShieldBow(overGfx, caster.x, caster.y, fx.dirX, fx.dirY, 1, 0.98);
      return;
    }

    if (fx.kind === 'brake') {
      const ratio = Math.max(0, Math.min(1, fx.elapsed / Math.max(fx.total, 1e-6)));
      const outerR = BALL_RADIUS * (1.58 - 0.38 * ratio);
      underGfx.circle(caster.x, caster.y, outerR);
      underGfx.stroke({ color: 0xf59e0b, width: 0.16, alpha: 0.42 + 0.25 * ratio });
      underGfx.circle(caster.x, caster.y, outerR);
      underGfx.stroke({ color: OUTLINE, width: 0.105, alpha: 0.85 });
      underGfx.circle(caster.x, caster.y, outerR);
      underGfx.stroke({ color: GOLD_HI, width: 0.068, alpha: 0.95 });

      // 旋动张力弧丝（严格使用 openArc，绝不产生跨场连线）
      for (let i = 0; i < 3; i += 1) {
        const a0 = clock * 5 + (i / 3) * Math.PI * 2;
        openArc(underGfx, caster.x, caster.y, outerR + 0.1, a0, a0 + 0.85);
      }
      underGfx.stroke({ color: GOLD_MAIN, width: 0.045, cap: 'round', alpha: 0.88 });

      const speed = Math.hypot(caster.vx, caster.vy);
      const face = speed > 0.25 ? unit(caster.vx, caster.vy) : unit(caster.facingX, caster.facingY);
      const sparkCount = speed > 0.4 ? 7 : 5;
      for (let i = 0; i < sparkCount; i += 1) {
        const spread = (i - (sparkCount - 1) / 2) * 0.34 + Math.sin(clock * 18 + i * 1.9) * 0.12;
        const sa = Math.atan2(-face.y, -face.x) + spread;
        const r0 = BALL_RADIUS * 0.82;
        const r1 = r0 + 0.36 + ((clock * 9 + i * 0.37) % 1) * 0.62;
        underGfx.moveTo(caster.x + Math.cos(sa) * r0, caster.y + Math.sin(sa) * r0);
        underGfx.lineTo(caster.x + Math.cos(sa) * r1, caster.y + Math.sin(sa) * r1);
      }
      underGfx.stroke({ color: GOLD_HI, width: 0.048, cap: 'round', alpha: 0.94 });
      return;
    }

    if (fx.kind === 'ultBack') {
      const tx = caster.x + fx.spearX * SPEAR_TIP_DIST;
      const ty = caster.y + fx.spearY * SPEAR_TIP_DIST;
      const power = fx.step / 3;
      for (let i = 0; i < 3; i += 1) {
        const a = clock * 7 + (i / 3) * Math.PI * 2;
        const r = 0.26 + power * 0.3;
        openArc(overGfx, tx, ty, r, a, a + 1.25);
      }
      overGfx.stroke({ color: SKY_HI, width: 0.055, cap: 'round', alpha: 0.88 });
      overGfx.circle(tx, ty, 0.13 + power * 0.08);
      overGfx.fill({ color: GOLD_HI, alpha: 0.94 });
      return;
    }

    if (fx.kind === 'ultCharge') {
      const speedRatio = Math.max(0, Math.min(1, (fx.speed - 8) / Math.max(1, fx.speedCap - 8)));
      drawUltWindCone(overGfx, caster, fx.dirX, fx.dirY, speedRatio, clock);
    }
  };

  const sync = (balls: readonly BallBody[], dt: number): void => {
    const step = Math.max(0, dt);
    clock += step;
    tickHookSkillFx(step);

    underGfx.clear();
    overGfx.clear();

    const byId = new Map<number, BallBody>();
    for (const ball of balls) {
      byId.set(ball.id, ball);
    }

    // 1) 渲染地面瞬态辙印/烙印/踏退环
    for (const burst of listHookBursts()) {
      drawUnderBurst(burst);
    }

    // 2) 钩刺蓄势科技「携友冲锋」编队金色流光纽带
    for (const leader of balls) {
      if (!leader.inPlay || !isBrakeConvoyLeader(leader)) {
        continue;
      }
      for (const pid of leader.hookBrakeConvoyIds) {
        const ally = byId.get(pid);
        if (!ally || !ally.inPlay) {
          continue;
        }
        underGfx.moveTo(leader.x, leader.y);
        underGfx.lineTo(ally.x, ally.y);
        underGfx.stroke({ color: GOLD_MAIN, width: 0.16, cap: 'round', alpha: 0.55 });
        underGfx.moveTo(leader.x, leader.y);
        underGfx.lineTo(ally.x, ally.y);
        underGfx.stroke({ color: GOLD_HI, width: 0.065, cap: 'round', alpha: 0.92 });
      }
    }

    // 3) 渲染持续型技能态（急停圈/钩绳/撞盾/必杀风锥）
    for (const fx of listHookActiveFx()) {
      drawActiveFx(fx, byId);
    }

    // 4) 渲染连刺科技「流血」受击单位身周滴落血珠
    for (const targetId of listHookBleedTargets()) {
      const victim = byId.get(targetId);
      if (!victim || !victim.inPlay) {
        continue;
      }
      for (let i = 0; i < 4; i += 1) {
        const a = clock * 2.4 + (i / 4) * Math.PI * 2;
        const r = victim.radius + 0.22 + Math.sin(clock * 6 + i) * 0.05;
        const dx = victim.x + Math.cos(a) * r;
        const dy = victim.y + Math.sin(a) * r;
        overGfx.circle(dx, dy, 0.072);
        overGfx.fill({ color: CRIMSON, alpha: 0.94 });
        overGfx.stroke({ color: 0x450a0a, width: 0.026, alpha: 0.92 });
        overGfx.circle(dx - 0.018, dy - 0.018, 0.022);
        overGfx.fill({ color: CRIMSON_HI, alpha: 0.88 });
      }
    }

    // 5) 渲染上层瞬态刀光/震波/咬合火花
    for (const burst of listHookBursts()) {
      drawOverBurst(burst);
    }
  };

  const clear = (): void => {
    underGfx.clear();
    overGfx.clear();
  };

  return { under, over, sync, clear };
}
