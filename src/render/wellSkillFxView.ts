import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS } from '../core/constants';
import { listStakes } from '../core/ropeStakes';
import { WELL_BLAST } from '../heroes/wellKit';
import {
  listWellActiveFx,
  listWellBursts,
  tickWellSkillFx,
  type WellActiveFx,
  type WellBurstFx,
} from '../core/wellSkillFx';

export type WellSkillFxView = {
  /** 地面层：施法者与索桩间常驻牵引麻绳、索桩砸地尘环、易位双旋涡底盘、回索走廊底纹 */
  under: Container;
  /** 空中层：索爆四连发火麻绳环与双心共鸣震线、易位双 S 麻绳交错、回索紧绷绊索与三圈麻绳捆缚 */
  over: Container;
  sync: (balls: readonly BallBody[], dt: number) => void;
};

const HEMP = 0xd4a054;
const HEMP_LIGHT = 0xf5d48e;
const HEMP_DARK = 0x4a2f14;
const AMBER = 0xf59e0b;
const FLAME = 0xf97316;
const GOLD = 0xfacc15;
const GOLD_PALE = 0xfef08a;
const DUST = 0x8c7355;
const WHITE = 0xffffff;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function openArc(g: Graphics, cx: number, cy: number, r: number, a0: number, a1: number): void {
  if (r <= 1e-4) {
    return;
  }
  g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
  g.arc(cx, cy, r, a0, a1);
}

/** 绘制拧股麻绳线段（深棕底 + 暖金麻股 + 斜纹绳节） */
function drawBraidedRope(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  alpha: number,
  glowCol?: number,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.1) {
    return;
  }
  if (glowCol !== undefined) {
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke({ color: glowCol, width: width * 2.4, cap: 'round', alpha: alpha * 0.48 });
  }
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke({ color: HEMP_DARK, width: width * 1.45, cap: 'round', alpha });
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke({ color: HEMP, width, cap: 'round', alpha });

  // 拧股斜纹高光
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;
  const knots = Math.min(22, Math.max(3, Math.floor(dist / 0.35)));
  for (let i = 1; i < knots; i += 1) {
    const t = i / knots;
    const cx = x0 + dx * t;
    const cy = y0 + dy * t;
    g.moveTo(cx - ux * 0.06 - px * (width * 0.45), cy - uy * 0.06 - py * (width * 0.45));
    g.lineTo(cx + ux * 0.06 + px * (width * 0.45), cy + uy * 0.06 + py * (width * 0.45));
  }
  g.stroke({ color: HEMP_LIGHT, width: width * 0.38, cap: 'round', alpha });
}

/** 绘制单个爆燃盘绳震波中心（用于 1·索爆 自身中心与索桩副中心） */
function drawRopeBlastRing(
  g: Graphics,
  cx: number,
  cy: number,
  radius: number,
  pulseIndex: number,
  prog: number,
  fade: number,
): void {
  const rOuter = radius * (0.48 + 0.56 * Math.pow(prog, 0.65));
  const rInner = rOuter * 0.66;
  const boost = 1 + (pulseIndex - 1) * 0.08;

  // 暖橙爆燃内场底晕
  g.circle(cx, cy, rOuter);
  g.fill({ color: FLAME, alpha: 0.16 * fade });

  // 炽橙与琥珀双层火焰环晕
  for (const r of [rOuter, rInner]) {
    g.circle(cx, cy, r);
    g.stroke({ color: FLAME, width: 0.36 * boost * fade + 0.05, alpha: 0.62 * fade });
    g.circle(cx, cy, r);
    g.stroke({ color: AMBER, width: 0.22 * boost * fade + 0.03, alpha: 0.82 * fade });

    // 拧股金麻绳主环（16 段螺旋拧纹弧，对应 Demo 面板 1 与底部双心连环震）
    g.circle(cx, cy, r);
    g.stroke({ color: HEMP_DARK, width: 0.17 * fade + 0.035, alpha: 0.95 * fade });
    const strands = 16;
    for (let i = 0; i < strands; i += 1) {
      const a0 = (i / strands) * Math.PI * 2 + prog * 0.4;
      const a1 = ((i + 0.72) / strands) * Math.PI * 2 + prog * 0.4;
      openArc(g, cx, cy, r, a0, a1);
    }
    g.stroke({ color: HEMP_LIGHT, width: 0.105 * fade + 0.025, cap: 'round', alpha: 0.98 * fade });
  }

  // 外溢火苗舌弧瓣
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + pulseIndex * 0.5 + prog * 0.6;
    openArc(g, cx, cy, rOuter * 1.04, a, a + 0.44);
  }
  g.stroke({ color: GOLD_PALE, width: 0.095 * fade + 0.02, cap: 'round', alpha: 0.94 * fade });
}

function cubicAt(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}

function strokeCubicPath(
  g: Graphics,
  x0: number,
  y0: number,
  c1x: number,
  c1y: number,
  c2x: number,
  c2y: number,
  x1: number,
  y1: number,
  steps = 28,
): void {
  g.moveTo(x0, y0);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    g.lineTo(cubicAt(x0, c1x, c2x, x1, t), cubicAt(y0, c1y, c2y, y1, t));
  }
}

/** 3·索桩激活期：施法者与木桩之间的常驻金麻导引细绳（对应 Demo 面板 3） */
function paintActiveStakeCordsUnder(underGfx: Graphics, balls: readonly BallBody[]): void {
  for (const stake of listStakes()) {
    const owner = balls.find((b) => b.id === stake.ownerId);
    if (!owner || !owner.inPlay) {
      continue;
    }
    drawBraidedRope(underGfx, owner.x, owner.y, stake.x, stake.y, 0.075, 0.72);
  }
}

/** 4·回索定身态：被绊索捆在原地的敌军缠绕三道粗麻绳与绳结（对应 Demo 面板 4 右侧受缚敌骑） */
function paintRopeBoundUnitsOver(overGfx: Graphics, balls: readonly BallBody[]): void {
  for (const ball of balls) {
    if (!ball.inPlay || ball.pinRemain <= 0 || !ball.pinLocked || ball.pinnedByTeam) {
      continue;
    }
    const r = BALL_RADIUS * 0.84;
    for (const yOff of [-0.26, 0, 0.26]) {
      const halfX = Math.sqrt(Math.max(0.12, r * r - yOff * yOff));
      drawBraidedRope(
        overGfx,
        ball.x - halfX,
        ball.y + yOff - 0.06,
        ball.x + halfX,
        ball.y + yOff + 0.06,
        0.11,
        0.96,
      );
    }
    // 绳结扣点
    overGfx.circle(ball.x + r * 0.55, ball.y + 0.04, 0.13);
    overGfx.fill({ color: HEMP_LIGHT, alpha: 0.96 });
    overGfx.stroke({ color: HEMP_DARK, width: 0.045, alpha: 0.96 });
  }
}

/** 施法者前摇渲染（1·索爆盘绳、2·易位双套索、3·索桩抛绳预警） */
function paintActiveFx(
  underGfx: Graphics,
  overGfx: Graphics,
  fx: WellActiveFx,
  balls: readonly BallBody[],
): void {
  const caster = balls.find((b) => b.id === fx.ballId);
  if (!caster || !caster.inPlay) {
    return;
  }
  const prog = 1 - clamp01(fx.remain / Math.max(fx.total, 1e-6));

  if (fx.slot === 1) {
    const r = WELL_BLAST.radius * (1.12 - 0.22 * prog);
    underGfx.circle(caster.x, caster.y, r);
    underGfx.stroke({ color: FLAME, width: 0.08, alpha: 0.72 });
    const stake = listStakes().find((s) => s.ownerId === caster.id);
    if (stake) {
      drawBraidedRope(overGfx, caster.x, caster.y, stake.x, stake.y, 0.085, 0.85, GOLD);
      underGfx.circle(stake.x, stake.y, r);
      underGfx.stroke({ color: FLAME, width: 0.08, alpha: 0.72 });
    }
    return;
  }

  if (fx.slot === 2 && fx.targetId >= 0) {
    const target = balls.find((b) => b.id === fx.targetId);
    if (target && target.inPlay) {
      drawBraidedRope(overGfx, caster.x, caster.y, target.x, target.y, 0.085, 0.85, AMBER);
      overGfx.circle(target.x, target.y, BALL_RADIUS * (1.28 - 0.28 * prog));
      overGfx.stroke({ color: GOLD, width: 0.08, alpha: 0.9 });
    }
    return;
  }

  if (fx.slot === 3) {
    const steps = 6;
    for (let i = 0; i < steps; i += 1) {
      const t0 = i / steps;
      const t1 = t0 + 0.1;
      underGfx.moveTo(
        caster.x + (fx.markX - caster.x) * t0,
        caster.y + (fx.markY - caster.y) * t0,
      );
      underGfx.lineTo(
        caster.x + (fx.markX - caster.x) * t1,
        caster.y + (fx.markY - caster.y) * t1,
      );
    }
    underGfx.stroke({ color: HEMP_LIGHT, width: 0.06, cap: 'round', alpha: 0.8 });
    underGfx.circle(fx.markX, fx.markY, 0.55 - 0.2 * prog);
    underGfx.stroke({ color: GOLD, width: 0.07, alpha: 0.88 });
    return;
  }

  if (fx.slot === 4) {
    const stake = listStakes().find((s) => s.ownerId === caster.id);
    if (stake) {
      drawBraidedRope(overGfx, caster.x, caster.y, stake.x, stake.y, 0.095, 0.9, GOLD);
    }
  }
}

/** 瞬态爆发渲染（地面层） */
function paintBurstUnder(g: Graphics, burst: WellBurstFx): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.05));

  if (burst.kind === 'stakeSlam') {
    // 3·索桩砸入地面：泥尘扩散圈与碎土块（对应 Demo 面板 3 木桩泥尘圈）
    const r = 0.45 + 1.05 * Math.pow(prog, 0.65);
    g.circle(burst.x1, burst.y1, r);
    g.fill({ color: DUST, alpha: 0.38 * fade });
    g.circle(burst.x1, burst.y1, r);
    g.stroke({ color: HEMP_LIGHT, width: 0.13 * fade + 0.02, alpha: 0.86 * fade });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + 0.25;
      const d = r * (0.85 + (i % 2) * 0.28);
      g.circle(burst.x1 + Math.cos(a) * d, burst.y1 + Math.sin(a) * d, 0.095 * fade + 0.02);
      g.fill({ color: HEMP_DARK, alpha: 0.82 * fade });
    }
    return;
  }

  if (burst.kind === 'swapLasso') {
    // 2·易位两端双圈琥珀金风旋涡底盘（对应 Demo 面板 2 双端漩涡）
    for (const [cx, cy, dir] of [
      [burst.x0, burst.y0, 1],
      [burst.x1, burst.y1, -1],
    ] as const) {
      g.circle(cx, cy, BALL_RADIUS * 1.42);
      g.fill({ color: AMBER, alpha: 0.18 * fade });
      for (const rMul of [0.95, 1.32]) {
        for (let arm = 0; arm < 3; arm += 1) {
          const a0 = (arm / 3) * Math.PI * 2 + prog * 3.2 * dir + rMul;
          openArc(g, cx, cy, BALL_RADIUS * (rMul + 0.22 * prog), a0, a0 + 1.45);
        }
      }
      g.stroke({ color: GOLD, width: 0.15 * fade + 0.03, cap: 'round', alpha: 0.88 * fade });
    }
    return;
  }

  if (burst.kind === 'reelSnap') {
    // 4·回索 1.0 格宽绊索冲击带底光
    g.moveTo(burst.x0, burst.y0);
    g.lineTo(burst.x1, burst.y1);
    g.stroke({
      color: AMBER,
      width: burst.halfWidth * 2 * (0.65 + 0.35 * fade),
      cap: 'round',
      alpha: 0.28 * fade,
    });
  }
}

/** 瞬态爆发渲染（空中层） */
function paintBurstOver(g: Graphics, burst: WellBurstFx): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.15));

  if (burst.kind === 'blastPulse') {
    // 1·索爆 & 索桩×索爆双心连环震（100% 对应 Demo 面板 1 与底部通栏）
    drawRopeBlastRing(g, burst.x, burst.y, burst.radius, burst.pulseIndex, prog, fade);

    if (burst.stakeX !== null && burst.stakeY !== null) {
      drawBraidedRope(g, burst.x, burst.y, burst.stakeX, burst.stakeY, 0.13, 0.98 * fade, GOLD);
      drawRopeBlastRing(g, burst.stakeX, burst.stakeY, burst.radius, burst.pulseIndex, prog, fade);

      // 索桩端共鸣爆星
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + prog * 0.4;
        const len = (i % 2 === 0 ? 0.82 : 0.48) * (0.55 + 0.5 * prog);
        g.moveTo(burst.stakeX, burst.stakeY);
        g.lineTo(burst.stakeX + Math.cos(a) * len, burst.stakeY + Math.sin(a) * len);
      }
      g.stroke({ color: GOLD_PALE, width: 0.11 * fade + 0.025, cap: 'round', alpha: 0.96 * fade });
      g.circle(burst.stakeX, burst.stakeY, 0.22 * fade + 0.04);
      g.fill({ color: WHITE, alpha: 0.96 * fade });
    }

    for (const v of burst.victims) {
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const r = 0.72 * (0.45 + 0.6 * prog);
        g.moveTo(v.x, v.y);
        g.lineTo(v.x + Math.cos(a) * r, v.y + Math.sin(a) * r);
      }
      g.stroke({ color: GOLD_PALE, width: 0.085 * fade + 0.02, cap: 'round', alpha: 0.95 * fade });
    }
    return;
  }

  if (burst.kind === 'swapLasso') {
    // 2·易位：高采样顺滑双 S 反向盘旋麻绳滑轮牵引弧（100% 对应 Demo 面板 2）
    const dx = burst.x1 - burst.x0;
    const dy = burst.y1 - burst.y0;
    const dist = Math.hypot(dx, dy) || 1;
    const px = -dy / dist;
    const py = dx / dist;
    const bow = Math.min(1.65, dist * 0.32);

    for (const side of [-1, 1] as const) {
      const c1x = burst.x0 + dx * 0.33 + px * side * bow;
      const c1y = burst.y0 + dy * 0.33 + py * side * bow;
      const c2x = burst.x0 + dx * 0.67 - px * side * bow;
      const c2y = burst.y0 + dy * 0.67 - py * side * bow;

      strokeCubicPath(g, burst.x0, burst.y0, c1x, c1y, c2x, c2y, burst.x1, burst.y1, 28);
      g.stroke({ color: AMBER, width: 0.26 * fade + 0.04, cap: 'round', join: 'round', alpha: 0.42 * fade });

      strokeCubicPath(g, burst.x0, burst.y0, c1x, c1y, c2x, c2y, burst.x1, burst.y1, 28);
      g.stroke({ color: HEMP_DARK, width: 0.17 * fade + 0.03, cap: 'round', join: 'round', alpha: 0.95 * fade });

      strokeCubicPath(g, burst.x0, burst.y0, c1x, c1y, c2x, c2y, burst.x1, burst.y1, 28);
      g.stroke({ color: HEMP_LIGHT, width: 0.105 * fade + 0.02, cap: 'round', join: 'round', alpha: 0.98 * fade });
    }
    return;
  }

  if (burst.kind === 'stakeBounce') {
    const ang = Math.atan2(burst.ny, burst.nx);
    openArc(g, burst.x, burst.y, 0.55 + 0.65 * prog, ang - 0.95, ang + 0.95);
    g.stroke({
      color: burst.isAlly ? GOLD : HEMP_LIGHT,
      width: 0.14 * fade + 0.02,
      cap: 'round',
      alpha: 0.92 * fade,
    });
    return;
  }

  if (burst.kind === 'reelSnap') {
    // 4·回索：高张力金白发光拧股麻绳崩直震波 + 命中绳花（100% 对应 Demo 面板 4）
    drawBraidedRope(g, burst.x0, burst.y0, burst.x1, burst.y1, 0.14 * fade + 0.04, 0.98 * fade, GOLD);
    g.moveTo(burst.x0, burst.y0);
    g.lineTo(burst.x1, burst.y1);
    g.stroke({ color: WHITE, width: 0.055 * fade + 0.015, cap: 'round', alpha: 0.95 * fade });

    for (const v of burst.victims) {
      g.circle(v.x, v.y, BALL_RADIUS * (0.85 + 0.55 * prog));
      g.stroke({ color: GOLD, width: 0.13 * fade + 0.02, alpha: 0.94 * fade });
    }
    return;
  }

  if (burst.kind === 'ultNet') {
    // 5·天罗蛛网：主桩向周身矮柱/边墙放射多道高压金麻绊马激光网线
    const alpha = burst.closing ? fade : 0.78 + 0.22 * Math.sin(prog * Math.PI * 8);
    if (burst.strands && burst.strands.length > 0) {
      g.circle(burst.x, burst.y, 0.62);
      g.fill({ color: GOLD, alpha: 0.35 * alpha });
      g.stroke({ color: HEMP_DARK, width: 0.14 * alpha, alpha: 0.92 * alpha });
      for (const s of burst.strands) {
        drawBraidedRope(g, s.x0, s.y0, s.x1, s.y1, 0.12 * alpha + 0.02, 0.92 * alpha, GOLD);
        g.moveTo(s.x0, s.y0);
        g.lineTo(s.x1, s.y1);
        g.stroke({ color: WHITE, width: 0.045 * alpha, cap: 'round', alpha: 0.85 * alpha });
        g.circle(s.x1, s.y1, 0.22);
        g.fill({ color: GOLD, alpha: 0.88 * alpha });
      }
      return;
    }
    const r = burst.closing
      ? burst.radius * (1 - 0.55 * prog)
      : burst.radius * (1 - 0.12 * prog);
    g.circle(burst.x, burst.y, r);
    g.fill({ color: burst.closing ? GOLD : AMBER, alpha: (burst.closing ? 0.24 : 0.1) * alpha });
    g.stroke({ color: HEMP_DARK, width: 0.2 * alpha, alpha: 0.9 * alpha });
    g.circle(burst.x, burst.y, r);
    g.stroke({ color: burst.closing ? GOLD : HEMP_LIGHT, width: 0.11 * alpha, alpha: 0.95 * alpha });
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2 + prog * (burst.closing ? 1.4 : 0.6);
      const ex = burst.x + Math.cos(a) * r;
      const ey = burst.y + Math.sin(a) * r;
      g.moveTo(burst.x, burst.y);
      g.lineTo(ex, ey);
      g.stroke({ color: burst.closing ? WHITE : HEMP_LIGHT, width: 0.075 * alpha, cap: 'round', alpha: 0.86 * alpha });
    }
  }
}

export function createWellSkillFxView(): WellSkillFxView {
  const under = new Container();
  const over = new Container();
  const underGfx = new Graphics();
  const overGfx = new Graphics();
  under.addChild(underGfx);
  over.addChild(overGfx);

  const sync = (balls: readonly BallBody[], dt: number): void => {
    const step = Math.max(0, dt);
    tickWellSkillFx(step);
    underGfx.clear();
    overGfx.clear();

    // 施法者与已布设索桩之间的常驻金麻导引绳
    paintActiveStakeCordsUnder(underGfx, balls);

    // 施法者前摇
    for (const fx of listWellActiveFx()) {
      paintActiveFx(underGfx, overGfx, fx, balls);
    }

    // 4·回索受缚敌军三圈麻绳捆绑
    paintRopeBoundUnitsOver(overGfx, balls);

    // 瞬态爆发
    for (const burst of listWellBursts()) {
      paintBurstUnder(underGfx, burst);
      paintBurstOver(overGfx, burst);
    }
  };

  return { under, over, sync };
}
