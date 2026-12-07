import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS } from '../core/constants';
import {
  listChainActiveFx,
  listChainBursts,
  tickChainSkillFx,
  type ChainActiveFx,
  type ChainBurstFx,
} from '../core/chainSkillFx';

export type ChainSkillFxView = {
  /** 地面层：盾脉六边形圣盾底座、扰锋扩圈底晕、均血誓约法阵光柱、灼烧/愈合脚下光韵 */
  under: Container;
  /** 空中层：愈链翠绿叶片/赤焰铁链、盾脉咬合锁链与赤红虹吸流、援勾船锚飞翼/流星锤新月震波、扰锋紫链金锁、均血黄金天平与连携链束 */
  over: Container;
  sync: (balls: readonly BallBody[], dt: number) => void;
};

const EMERALD = 0x10b981;
const EMERALD_BRIGHT = 0x6ee7b7;
const EMERALD_PALE = 0xd1fae5;
const GOLD = 0xfacc15;
const GOLD_PALE = 0xfef08a;
const BRASS = 0xd4a017;
const BRONZE_DARK = 0x3b2510;
const FLAME = 0xf97316;
const CRIMSON = 0xef4444;
const VIOLET = 0xa855f7;
const VIOLET_LIGHT = 0xe9d5ff;
const SILVER = 0xe2f1f8;
const IRON_MUTE = 0x4c3a57;
const WHITE = 0xffffff;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** 开放圆弧安全封装：先 moveTo 起点再 arc，严防 (0,0) 斜线伪影。 */
function openArc(g: Graphics, cx: number, cy: number, r: number, a0: number, a1: number): void {
  if (r <= 1e-4) {
    return;
  }
  g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
  g.arc(cx, cy, r, a0, a1);
}

/** 绘制由 (x0,y0) 到 (x1,y1) 的交错椭圆铁链段 */
function drawChainSpan(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  linkStep: number,
  fillCol: number,
  strokeCol: number,
  alpha: number,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.12) {
    return;
  }
  const ux = dx / dist;
  const uy = dy / dist;
  const px = -uy;
  const py = ux;
  const count = Math.max(2, Math.min(18, Math.floor(dist / linkStep)));

  for (let i = 0; i < count; i += 1) {
    const t0 = (i + 0.08) / count;
    const t1 = (i + 0.92) / count;
    const mx = x0 + dx * ((t0 + t1) * 0.5);
    const my = y0 + dy * ((t0 + t1) * 0.5);
    const halfL = (dist / count) * 0.42;
    const w = i % 2 === 0 ? 0.14 : 0.07;

    g.moveTo(mx - ux * halfL + px * w, my - uy * halfL + py * w);
    g.lineTo(mx + ux * halfL + px * w, my + uy * halfL + py * w);
    g.lineTo(mx + ux * halfL - px * w, my + uy * halfL - py * w);
    g.lineTo(mx - ux * halfL - px * w, my - uy * halfL - py * w);
    g.closePath();
    g.fill({ color: fillCol, alpha: alpha * 0.92 });
    g.stroke({ color: strokeCol, width: 0.036, join: 'round', alpha });
  }
}

/** 绘制中世纪黄金挂锁徽记（用于 4·扰锋 沉默状态与冲击瞬间） */
function drawPadlock(g: Graphics, cx: number, cy: number, scale: number, alpha: number): void {
  const w = 0.44 * scale;
  const h = 0.38 * scale;
  // 锁梁半圆弧
  openArc(g, cx, cy - h * 0.42, w * 0.34, Math.PI, Math.PI * 2);
  g.stroke({ color: GOLD_PALE, width: 0.075 * scale, cap: 'round', alpha });
  // 锁体圆角金块
  g.roundRect(cx - w * 0.5, cy - h * 0.42, w, h, 0.08 * scale);
  g.fill({ color: GOLD, alpha });
  g.stroke({ color: BRONZE_DARK, width: 0.045 * scale, alpha });
  // 锁孔
  g.circle(cx, cy - h * 0.25, 0.055 * scale);
  g.fill({ color: BRONZE_DARK, alpha });
  g.moveTo(cx, cy - h * 0.22);
  g.lineTo(cx, cy - h * 0.09);
  g.stroke({ color: BRONZE_DARK, width: 0.045 * scale, cap: 'round', alpha });
}

/** 绘制皇家黄金天平圣徽（用于 5·均血 圆心） */
function drawBalanceScales(g: Graphics, cx: number, cy: number, scale: number, alpha: number): void {
  const s = scale;
  // 翠焰底座光轮
  g.circle(cx, cy - 0.18 * s, 0.38 * s);
  g.fill({ color: EMERALD_BRIGHT, alpha: alpha * 0.55 });

  // 中柱与底座
  g.moveTo(cx - 0.32 * s, cy + 0.48 * s);
  g.lineTo(cx + 0.32 * s, cy + 0.48 * s);
  g.moveTo(cx, cy + 0.48 * s);
  g.lineTo(cx, cy - 0.46 * s);
  // 横梁
  g.moveTo(cx - 0.62 * s, cy - 0.3 * s);
  g.lineTo(cx + 0.62 * s, cy - 0.3 * s);
  g.stroke({ color: BRONZE_DARK, width: 0.13 * s, cap: 'round', alpha });

  g.moveTo(cx - 0.32 * s, cy + 0.48 * s);
  g.lineTo(cx + 0.32 * s, cy + 0.48 * s);
  g.moveTo(cx, cy + 0.48 * s);
  g.lineTo(cx, cy - 0.46 * s);
  g.moveTo(cx - 0.62 * s, cy - 0.3 * s);
  g.lineTo(cx + 0.62 * s, cy - 0.3 * s);
  g.stroke({ color: GOLD, width: 0.075 * s, cap: 'round', alpha });

  // 左右秤盘吊索与金盘
  for (const side of [-1, 1] as const) {
    const px = cx + side * 0.56 * s;
    const py = cy + 0.14 * s;
    g.moveTo(px, cy - 0.3 * s);
    g.lineTo(px - 0.2 * s, py);
    g.moveTo(px, cy - 0.3 * s);
    g.lineTo(px + 0.2 * s, py);
    g.stroke({ color: GOLD_PALE, width: 0.042 * s, alpha });

    openArc(g, px, py - 0.02 * s, 0.22 * s, 0.1, Math.PI - 0.1);
    g.closePath();
    g.fill({ color: GOLD, alpha });
    g.stroke({ color: BRONZE_DARK, width: 0.04 * s, alpha });
  }
}

/** 2·盾脉持续贴附态：翠金六边形圣盾 + 双弧咬合铁链 + 三股赤金生命虹吸流 */
function paintLeechState(
  underGfx: Graphics,
  overGfx: Graphics,
  caster: BallBody,
  target: BallBody,
  clock: number,
): void {
  const dx = target.x - caster.x;
  const dy = target.y - caster.y;
  const dist = Math.hypot(dx, dy);
  const ux = dist > 1e-4 ? dx / dist : 1;
  const uy = dist > 1e-4 ? dy / dist : 0;
  const px = -uy;
  const py = ux;

  // 1) 施法者脚下与周身：发光翠绿六边形圣盾（对应 Demo 面板 2）
  const hexR = BALL_RADIUS * 1.34 + Math.sin(clock * 10) * 0.04;
  const baseA = Math.atan2(uy, ux);
  for (let i = 0; i < 6; i += 1) {
    const a = baseA + (i / 6) * Math.PI * 2;
    const vx = caster.x + Math.cos(a) * hexR;
    const vy = caster.y + Math.sin(a) * hexR;
    if (i === 0) {
      underGfx.moveTo(vx, vy);
    } else {
      underGfx.lineTo(vx, vy);
    }
  }
  underGfx.closePath();
  underGfx.fill({ color: EMERALD, alpha: 0.22 });
  underGfx.stroke({ color: EMERALD_BRIGHT, width: 0.11, join: 'round', alpha: 0.88 });

  for (let i = 0; i < 6; i += 1) {
    const a = baseA + (i / 6) * Math.PI * 2;
    const vx = caster.x + Math.cos(a) * (hexR * 0.88);
    const vy = caster.y + Math.sin(a) * (hexR * 0.88);
    if (i === 0) {
      overGfx.moveTo(vx, vy);
    } else {
      overGfx.lineTo(vx, vy);
    }
  }
  overGfx.closePath();
  overGfx.stroke({ color: EMERALD_PALE, width: 0.048, join: 'round', alpha: 0.85 });

  // 2) 上下两道咬合鎏金重铁链环抱施法者与敌军
  for (const side of [-1, 1] as const) {
    const sx = caster.x - ux * 0.15 + px * side * (BALL_RADIUS * 0.82);
    const sy = caster.y - uy * 0.15 + py * side * (BALL_RADIUS * 0.82);
    const ex = target.x + ux * 0.1 + px * side * (BALL_RADIUS * 0.78);
    const ey = target.y + uy * 0.1 + py * side * (BALL_RADIUS * 0.78);
    const mx = (sx + ex) * 0.5 + px * side * 0.38;
    const my = (sy + ey) * 0.5 + py * side * 0.38;
    drawChainSpan(overGfx, sx, sy, mx, my, 0.34, BRASS, BRONZE_DARK, 0.94);
    drawChainSpan(overGfx, mx, my, ex, ey, 0.34, BRASS, BRONZE_DARK, 0.94);
  }

  // 3) 三股从敌军涌入链生的赤红-金橙生命虹吸流线
  for (let s = -1; s <= 1; s += 1) {
    const wave = Math.sin(clock * 16 + s * 1.7) * 0.16;
    const x0 = target.x - ux * 0.18 + px * (s * 0.24);
    const y0 = target.y - uy * 0.18 + py * (s * 0.24);
    const x1 = caster.x + ux * 0.28 + px * (s * 0.12);
    const y1 = caster.y + uy * 0.28 + py * (s * 0.12);
    const cx = (x0 + x1) * 0.5 + px * (s * 0.28 + wave);
    const cy = (y0 + y1) * 0.5 + py * (s * 0.28 + wave);
    overGfx.moveTo(x0, y0);
    overGfx.quadraticCurveTo(cx, cy, x1, y1);
    overGfx.stroke({
      color: s === 0 ? GOLD : CRIMSON,
      width: s === 0 ? 0.11 : 0.085,
      cap: 'round',
      alpha: 0.88,
    });
  }
}

/** 持续 Debuff/Buff 细化：1·愈链灼烧余烬 & 4·扰锋紫链挂锁 */
function paintUnitChainStatuses(overGfx: Graphics, balls: readonly BallBody[], clock: number): void {
  for (const ball of balls) {
    if (!ball.inPlay) {
      continue;
    }

    // 1·愈链对敌灼烧态：跳动赤橙火苗与熔铁火星
    if (ball.burnRemain > 0) {
      for (let i = 0; i < 4; i += 1) {
        const a = clock * 4.5 + ball.id + (i / 4) * Math.PI * 2;
        const r = BALL_RADIUS * 0.86;
        const fx = ball.x + Math.cos(a) * r;
        const fy = ball.y + Math.sin(a) * r;
        overGfx.circle(fx, fy, 0.095);
        overGfx.fill({ color: i % 2 === 0 ? FLAME : GOLD, alpha: 0.88 });
      }
    }

    // 1·愈链对友回春态（非盾脉贴附时）：环绕翠绿圣叶光点
    if (ball.healRemain > 0 && ball.leechRemain <= 0) {
      for (let i = 0; i < 3; i += 1) {
        const a = -clock * 3.6 + ball.id + (i / 3) * Math.PI * 2;
        const lx = ball.x + Math.cos(a) * (BALL_RADIUS * 0.92);
        const ly = ball.y + Math.sin(a) * (BALL_RADIUS * 0.92);
        overGfx.moveTo(lx + Math.cos(a) * 0.16, ly + Math.sin(a) * 0.16);
        overGfx.lineTo(lx - Math.sin(a) * 0.09, ly + Math.cos(a) * 0.09);
        overGfx.lineTo(lx - Math.cos(a) * 0.14, ly - Math.sin(a) * 0.14);
        overGfx.lineTo(lx + Math.sin(a) * 0.09, ly - Math.cos(a) * 0.09);
        overGfx.closePath();
        overGfx.fill({ color: EMERALD_BRIGHT, alpha: 0.9 });
      }
    }

    // 4·扰锋沉默态：交叉紫电封魔链 + 黄金挂锁徽章（对应 Demo 面板 4）
    if (ball.silenceRemain > 0) {
      const r = BALL_RADIUS * 0.78;
      overGfx.moveTo(ball.x - r * 0.72, ball.y - r * 0.72);
      overGfx.lineTo(ball.x + r * 0.72, ball.y + r * 0.72);
      overGfx.moveTo(ball.x + r * 0.72, ball.y - r * 0.72);
      overGfx.lineTo(ball.x - r * 0.72, ball.y + r * 0.72);
      overGfx.stroke({ color: VIOLET_LIGHT, width: 0.075, cap: 'round', alpha: 0.82 });
      drawPadlock(overGfx, ball.x, ball.y - BALL_RADIUS * 0.55, 0.92, 0.95);
    }
  }
}

/** 施法者激活态渲染（前摇聚气 & 3·援勾飞向满血友军） */
function paintActiveFx(
  underGfx: Graphics,
  overGfx: Graphics,
  fx: ChainActiveFx,
  balls: readonly BallBody[],
  clock: number,
): void {
  const caster = balls.find((b) => b.id === fx.ballId);
  if (!caster || !caster.inPlay) {
    return;
  }

  if (fx.kind === 'windup') {
    const prog = 1 - clamp01(fx.remain / Math.max(fx.total, 1e-6));
    if (fx.slot === 1) {
      // 1·愈链前摇：枪尖翠金双色蓄力环
      const tipX = caster.x + fx.aimX * (BALL_RADIUS * 1.15);
      const tipY = caster.y + fx.aimY * (BALL_RADIUS * 1.15);
      overGfx.circle(tipX, tipY, 0.22 + 0.16 * prog);
      overGfx.stroke({ color: EMERALD_BRIGHT, width: 0.065, alpha: 0.88 });
      overGfx.circle(tipX, tipY, 0.12 + 0.08 * prog);
      overGfx.fill({ color: GOLD_PALE, alpha: 0.9 });
    } else if (fx.slot === 4) {
      // 4·扰锋前摇：身周向内盘紧的紫铜封魔链环
      underGfx.circle(caster.x, caster.y, BALL_RADIUS * (1.85 - 0.55 * prog));
      underGfx.stroke({ color: VIOLET, width: 0.085, alpha: 0.78 });
    }
    return;
  }

  if (fx.kind === 'allyFly') {
    const target = balls.find((b) => b.id === fx.targetId);
    if (!target || !target.inPlay) {
      return;
    }
    // 3·援勾飞向友军：紧绷翠金铁链 + 双肋银青救援飞翼
    drawChainSpan(overGfx, caster.x, caster.y, target.x, target.y, 0.42, EMERALD_BRIGHT, BRONZE_DARK, 0.94);

    const dx = target.x - caster.x;
    const dy = target.y - caster.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.2) {
      const ux = dx / dist;
      const uy = dy / dist;
      const px = -uy;
      const py = ux;
      for (const side of [-1, 1] as const) {
        const rx = caster.x + px * side * (BALL_RADIUS * 0.7);
        const ry = caster.y + py * side * (BALL_RADIUS * 0.7);
        overGfx.moveTo(rx, ry);
        overGfx.lineTo(rx - ux * 0.95 + px * side * 0.42, ry - uy * 0.95 + py * side * 0.42);
        overGfx.lineTo(rx - ux * 0.55 + px * side * 0.1, ry - uy * 0.55 + py * side * 0.1);
        overGfx.closePath();
        overGfx.fill({ color: SILVER, alpha: 0.92 });
        overGfx.stroke({ color: BRONZE_DARK, width: 0.035, join: 'round', alpha: 0.9 });
      }
    }
    void clock;
  }
}

/** 瞬态爆发渲染（地面层） */
function paintBurstUnder(g: Graphics, burst: ChainBurstFx): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.1));

  if (burst.kind === 'scrambleWave') {
    const r = burst.radius * (0.24 + 0.78 * Math.pow(prog, 0.68));
    g.circle(burst.x, burst.y, r);
    g.fill({ color: VIOLET, alpha: 0.14 * fade });
    g.circle(burst.x, burst.y, r * 0.88);
    g.stroke({ color: VIOLET_LIGHT, width: 0.12 * fade + 0.02, alpha: 0.65 * fade });
    return;
  }

  if (burst.kind === 'ultEqualize') {
    // 5·均血地面圣光辐射阵（衬托黄金十六环与天平圣印，对应 Demo 面板 5）
    const r = burst.radius;
    g.circle(burst.x, burst.y, r);
    g.fill({ color: EMERALD, alpha: 0.22 * fade });

    const rays = 12;
    for (let i = 0; i < rays; i += 1) {
      const a = (i / rays) * Math.PI * 2 + prog * 0.12;
      g.moveTo(burst.x + Math.cos(a) * (r * 0.25), burst.y + Math.sin(a) * (r * 0.25));
      g.lineTo(burst.x + Math.cos(a) * (r * 0.96), burst.y + Math.sin(a) * (r * 0.96));
    }
    g.stroke({ color: GOLD_PALE, width: 0.11 * fade, cap: 'round', alpha: 0.55 * fade });
  }
}

/** 瞬态爆发渲染（空中层） */
function paintBurstOver(g: Graphics, burst: ChainBurstFx): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.15));

  if (burst.kind === 'healChainCast') {
    // 1·愈链：对友翠绿圣链+飘叶 / 对敌熔岩赤焰链+飞溅火星（100% 对应 Demo 面板 1 左右分镜）
    if (burst.isAlly) {
      g.moveTo(burst.x0, burst.y0);
      g.lineTo(burst.x1, burst.y1);
      g.stroke({ color: EMERALD_BRIGHT, width: 0.3 * fade, cap: 'round', alpha: 0.45 * fade });
      drawChainSpan(g, burst.x0, burst.y0, burst.x1, burst.y1, 0.42, GOLD_PALE, EMERALD, 0.96 * fade);

      // 链侧飘浮翠叶
      const dx = burst.x1 - burst.x0;
      const dy = burst.y1 - burst.y0;
      const len = Math.hypot(dx, dy) || 1;
      const px = -dy / len;
      const py = dx / len;
      for (let i = 0; i < 5; i += 1) {
        const t = (i + 0.5) / 5;
        const side = i % 2 === 0 ? 1 : -1;
        const lx = burst.x0 + dx * t + px * side * (0.32 + 0.25 * prog);
        const ly = burst.y0 + dy * t + py * side * (0.32 + 0.25 * prog);
        g.circle(lx, ly, 0.11 * fade + 0.02);
        g.fill({ color: EMERALD_BRIGHT, alpha: 0.92 * fade });
      }
      g.circle(burst.x1, burst.y1, BALL_RADIUS * (0.85 + 0.45 * prog));
      g.stroke({ color: EMERALD_BRIGHT, width: 0.11 * fade + 0.02, alpha: 0.9 * fade });
    } else {
      g.moveTo(burst.x0, burst.y0);
      g.lineTo(burst.x1, burst.y1);
      g.stroke({ color: FLAME, width: 0.32 * fade, cap: 'round', alpha: 0.52 * fade });
      drawChainSpan(g, burst.x0, burst.y0, burst.x1, burst.y1, 0.42, FLAME, BRONZE_DARK, 0.96 * fade);

      // 命中端赤橙爆燃火花
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        const r = (0.35 + (i % 2) * 0.35) * (0.45 + prog * 0.85);
        g.moveTo(burst.x1, burst.y1);
        g.lineTo(burst.x1 + Math.cos(a) * r, burst.y1 + Math.sin(a) * r);
      }
      g.stroke({ color: GOLD_PALE, width: 0.068 * fade + 0.015, cap: 'round', alpha: 0.94 * fade });
      g.circle(burst.x1, burst.y1, BALL_RADIUS * (0.82 + 0.45 * prog));
      g.stroke({ color: CRIMSON, width: 0.12 * fade + 0.02, alpha: 0.92 * fade });
    }
    return;
  }

  if (burst.kind === 'leechLatch') {
    const mx = (burst.x0 + burst.x1) * 0.5;
    const my = (burst.y0 + burst.y1) * 0.5;
    g.circle(mx, my, 0.45 + 0.65 * prog);
    g.stroke({ color: EMERALD_BRIGHT, width: 0.12 * fade + 0.02, alpha: 0.9 * fade });
    return;
  }

  if (burst.kind === 'towPullAlly') {
    // 3·援勾（残血友军拉回）：翠金铁链 + 双齿圣锚头（对应 Demo 面板 3 左半）
    const ax = burst.allyStartX + (burst.allyEndX - burst.allyStartX) * Math.min(1, prog * 1.6);
    const ay = burst.allyStartY + (burst.allyEndY - burst.allyStartY) * Math.min(1, prog * 1.6);
    drawChainSpan(g, burst.x0, burst.y0, ax, ay, 0.4, EMERALD_BRIGHT, BRONZE_DARK, 0.95 * fade);

    const dx = burst.x0 - ax;
    const dy = burst.y0 - ay;
    const ang = Math.atan2(dy, dx);
    // 圣锚月牙横臂
    openArc(g, ax, ay, 0.48, ang - 1.15, ang + 1.15);
    g.stroke({ color: EMERALD_BRIGHT, width: 0.12 * fade + 0.03, cap: 'round', alpha: 0.96 * fade });
    openArc(g, ax, ay, 0.48, ang - 1.15, ang + 1.15);
    g.stroke({ color: GOLD_PALE, width: 0.05 * fade + 0.015, cap: 'round', alpha: 0.94 * fade });
    return;
  }

  if (burst.kind === 'towArrive') {
    g.circle(burst.x, burst.y, BALL_RADIUS * (0.85 + 0.75 * prog));
    g.stroke({ color: EMERALD_BRIGHT, width: 0.11 * fade + 0.02, alpha: 0.88 * fade });
    return;
  }

  if (burst.kind === 'towSlamEnemy') {
    // 3·援勾（锤退敌军）：重铜刺球流星锤 + 双层黄金新月震波弧（对应 Demo 面板 3 右半）
    drawChainSpan(g, burst.x0, burst.y0, burst.x1, burst.y1, 0.42, BRASS, BRONZE_DARK, 0.94 * fade);

    const flailX = burst.x1 - burst.dirX * (BALL_RADIUS * 0.42);
    const flailY = burst.y1 - burst.dirY * (BALL_RADIUS * 0.42);
    g.circle(flailX, flailY, 0.28);
    g.fill({ color: BRASS, alpha: 0.95 * fade });
    g.stroke({ color: BRONZE_DARK, width: 0.05, alpha: 0.95 * fade });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      g.moveTo(flailX + Math.cos(a) * 0.26, flailY + Math.sin(a) * 0.26);
      g.lineTo(flailX + Math.cos(a) * 0.42, flailY + Math.sin(a) * 0.42);
    }
    g.stroke({ color: GOLD_PALE, width: 0.055, cap: 'round', alpha: 0.94 * fade });

    const ang = Math.atan2(burst.dirY, burst.dirX);
    const waveR = BALL_RADIUS * (0.95 + 1.15 * prog);
    openArc(g, burst.x1 - burst.dirX * 0.35, burst.y1 - burst.dirY * 0.35, waveR, ang - 1.02, ang + 1.02);
    g.stroke({ color: GOLD, width: 0.22 * fade + 0.04, cap: 'round', alpha: 0.94 * fade });
    openArc(
      g,
      burst.x1 - burst.dirX * 0.35,
      burst.y1 - burst.dirY * 0.35,
      waveR * 0.82,
      ang - 0.82,
      ang + 0.82,
    );
    g.stroke({ color: WHITE, width: 0.09 * fade + 0.02, cap: 'round', alpha: 0.92 * fade });
    return;
  }

  if (burst.kind === 'scrambleWave') {
    // 4·扰锋：向外炸开的 24 节乌铜紫电锁链环 + 受击敌军巨型黄金挂锁爆闪（对应 Demo 面板 4）
    const r = burst.radius * (0.26 + 0.76 * Math.pow(prog, 0.68));
    const links = 24;
    for (let i = 0; i < links; i += 1) {
      const a0 = (i / links) * Math.PI * 2 + 0.03;
      const a1 = ((i + 0.72) / links) * Math.PI * 2;
      openArc(g, burst.x, burst.y, r, a0, a1);
    }
    g.stroke({ color: IRON_MUTE, width: 0.2 * fade + 0.04, cap: 'round', alpha: 0.92 * fade });
    for (let i = 0; i < links; i += 1) {
      const a0 = (i / links) * Math.PI * 2 + 0.05;
      const a1 = ((i + 0.68) / links) * Math.PI * 2;
      openArc(g, burst.x, burst.y, r, a0, a1);
    }
    g.stroke({ color: VIOLET_LIGHT, width: 0.085 * fade + 0.02, cap: 'round', alpha: 0.94 * fade });

    for (const v of burst.victims) {
      g.circle(v.x, v.y, BALL_RADIUS * (0.85 + 0.55 * prog));
      g.stroke({ color: VIOLET, width: 0.12 * fade + 0.02, alpha: 0.92 * fade });
      drawPadlock(g, v.x, v.y, 1.35, 0.96 * fade);
    }
    return;
  }

  if (burst.kind === 'ultEqualize') {
    // 5·均血：中心皇家黄金天平圣印 + 射向全体参战单位的翠金均血神圣链束 + 友军翠星祝福（100% 对应 Demo 面板 5）
    for (const p of burst.participants) {
      const dist = Math.hypot(p.x - burst.x, p.y - burst.y);
      if (dist > 0.25) {
        g.moveTo(burst.x, burst.y);
        g.lineTo(p.x, p.y);
        g.stroke({
          color: p.isAlly ? EMERALD_BRIGHT : GOLD,
          width: 0.28 * fade,
          cap: 'round',
          alpha: 0.52 * fade,
        });
        drawChainSpan(
          g,
          burst.x,
          burst.y,
          p.x,
          p.y,
          0.44,
          p.isAlly ? GOLD_PALE : BRASS,
          p.isAlly ? EMERALD : BRONZE_DARK,
          0.95 * fade,
        );
      }

      // 友军 +10% 额外赐福圣环与四角星芒
      g.circle(p.x, p.y, BALL_RADIUS * (0.9 + 0.52 * prog));
      g.stroke({
        color: p.isAlly ? EMERALD_BRIGHT : GOLD_PALE,
        width: 0.14 * fade + 0.03,
        alpha: 0.94 * fade,
      });
      if (p.isAlly) {
        for (let k = 0; k < 4; k += 1) {
          const sa = (k / 4) * Math.PI * 2 + Math.PI / 4;
          const sx = p.x + Math.cos(sa) * (BALL_RADIUS * 1.08);
          const sy = p.y + Math.sin(sa) * (BALL_RADIUS * 1.08) - prog * 0.35;
          g.circle(sx, sy, 0.095 * fade + 0.02);
          g.fill({ color: WHITE, alpha: 0.95 * fade });
        }
      }
    }

    g.circle(burst.x, burst.y, burst.radius);
    g.stroke({ color: BRONZE_DARK, width: 0.18 * fade + 0.03, alpha: 0.88 * fade });
    g.circle(burst.x, burst.y, burst.radius);
    g.stroke({ color: GOLD, width: 0.1 * fade + 0.02, alpha: 0.94 * fade });
    g.circle(burst.x, burst.y, burst.radius * 0.94);
    g.stroke({ color: EMERALD_BRIGHT, width: 0.065 * fade + 0.015, alpha: 0.9 * fade });

    drawBalanceScales(g, burst.x, burst.y, 1.25 + 0.12 * prog, 0.98 * fade);
  }
}

export function createChainSkillFxView(): ChainSkillFxView {
  const under = new Container();
  const over = new Container();
  const underGfx = new Graphics();
  const overGfx = new Graphics();
  under.addChild(underGfx);
  over.addChild(overGfx);
  let clock = 0;

  const sync = (balls: readonly BallBody[], dt: number): void => {
    const step = Math.max(0, dt);
    clock += step;
    tickChainSkillFx(step);
    underGfx.clear();
    overGfx.clear();

    // 2·盾脉持续贴附态（直接读取 ball.leechRemain 与 leechTargetId）
    for (const ball of balls) {
      if (ball.inPlay && ball.leechRemain > 0 && ball.leechTargetId >= 0) {
        const target = balls.find((b) => b.id === ball.leechTargetId);
        if (target && target.inPlay) {
          paintLeechState(underGfx, overGfx, ball, target, clock);
        }
      }
    }

    // 施法者激活态（前摇 & 援勾飞行）
    for (const fx of listChainActiveFx()) {
      paintActiveFx(underGfx, overGfx, fx, balls, clock);
    }

    // 单位身上的灼烧/回春/沉默锁印强化渲染
    paintUnitChainStatuses(overGfx, balls, clock);

    // 所有瞬态爆发
    for (const burst of listChainBursts()) {
      paintBurstUnder(underGfx, burst);
      paintBurstOver(overGfx, burst);
    }
  };

  return { under, over, sync };
}
