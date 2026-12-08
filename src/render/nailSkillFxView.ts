import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS } from '../core/constants';
import {
  listNailActiveFx,
  listNailBursts,
  tickNailSkillFx,
  type NailActiveFx,
  type NailBurstFx,
} from '../core/nailSkillFx';

export type NailSkillFxView = {
  /** 地面层：甲垒翠金回春底晕、顶冲重铁双犁沟、钉锚四向地桩与黄金交叉锁链 */
  under: Container;
  /** 空中层：甲垒八片乌铁鎏金重甲环、刺盾十二棘刺与赤金反刺爆闪、顶冲三刺黑铁塔盾、钉锚×顶冲碎甲破片大爆破 */
  over: Container;
  sync: (balls: readonly BallBody[], dt: number) => void;
};

const IRON_BLACK = 0x1e2028;
const IRON_MID = 0x3b404e;
const IRON_SHARD = 0x5c6478;
const BRASS = 0xd4a017;
const BRONZE_DARK = 0x3b2510;
const GOLD = 0xfacc15;
const GOLD_PALE = 0xfef08a;
const AMBER = 0xf59e0b;
const CRIMSON = 0xef4444;
const EMERALD_BRIGHT = 0x6ee7b7;
const EARTH_DARK = 0x2a1d11;
const SILVER = 0xe2f1f8;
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

/** 1·甲垒持续态：八片乌铁鎏金重甲垛口环 + 翠金修缮底晕（对应 Demo 面板 1） */
function paintArmorPlates(underGfx: Graphics, overGfx: Graphics, ball: BallBody, clock: number): void {
  const rot = clock * 0.65;
  const rIn = BALL_RADIUS * 1.04;
  const rOut = BALL_RADIUS * 1.3;

  // 地面翠绿鎏金修缮光环（提示结束回 +8 血）
  underGfx.circle(ball.x, ball.y, rOut * 1.06);
  underGfx.stroke({ color: EMERALD_BRIGHT, width: 0.09, alpha: 0.46 });

  const plates = 8;
  for (let i = 0; i < plates; i += 1) {
    const a0 = rot + (i / plates) * Math.PI * 2 + 0.055;
    const a1 = rot + ((i + 1) / plates) * Math.PI * 2 - 0.055;
    const x0 = ball.x + Math.cos(a0) * rIn;
    const y0 = ball.y + Math.sin(a0) * rIn;
    const x1 = ball.x + Math.cos(a0) * rOut;
    const y1 = ball.y + Math.sin(a0) * rOut;
    const x2 = ball.x + Math.cos(a1) * rOut;
    const y2 = ball.y + Math.sin(a1) * rOut;
    const x3 = ball.x + Math.cos(a1) * rIn;
    const y3 = ball.y + Math.sin(a1) * rIn;

    overGfx.moveTo(x0, y0);
    overGfx.lineTo(x1, y1);
    overGfx.lineTo(x2, y2);
    overGfx.lineTo(x3, y3);
    overGfx.closePath();
    overGfx.fill({ color: IRON_MID, alpha: 0.94 });
    overGfx.stroke({ color: BRASS, width: 0.048, join: 'round', alpha: 0.96 });

    // 每片甲板中心黄金铆钉
    const am = (a0 + a1) * 0.5;
    const rm = (rIn + rOut) * 0.5;
    overGfx.circle(ball.x + Math.cos(am) * rm, ball.y + Math.sin(am) * rm, 0.048);
    overGfx.fill({ color: GOLD_PALE, alpha: 0.95 });
  }
}

/** 2·刺盾持续态：主动 12 枚长棘乌金刺 / 被动 8 枚短反刺（对应 Demo 面板 2 左半） */
function paintThornSpikes(overGfx: Graphics, ball: BallBody, clock: number): void {
  const armed = ball.reflectArmed;
  const count = armed ? 12 : 8;
  const pulse = Math.sin(clock * 14 + ball.id) * 0.05;
  const baseR = BALL_RADIUS * 0.92;
  const tipR = BALL_RADIUS * (armed ? 1.62 + pulse : 1.32 + pulse * 0.5);
  const halfW = armed ? 0.13 : 0.095;

  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + clock * 0.4;
    const ox = Math.cos(a);
    const oy = Math.sin(a);
    const px = -oy;
    const py = ox;
    const tipLen = armed && i % 2 === 0 ? tipR * 1.08 : tipR;

    overGfx.moveTo(ball.x + ox * baseR + px * halfW, ball.y + oy * baseR + py * halfW);
    overGfx.lineTo(ball.x + ox * tipLen, ball.y + oy * tipLen);
    overGfx.lineTo(ball.x + ox * baseR - px * halfW, ball.y + oy * baseR - py * halfW);
    overGfx.closePath();
    overGfx.fill({ color: armed ? BRASS : IRON_SHARD, alpha: 0.95 });
    overGfx.stroke({ color: IRON_BLACK, width: 0.038, join: 'round', alpha: 0.95 });
  }
}

/** 4·钉锚持续态：四角砸入草地的乌铁地桩与紧绷黄金 X 锁链（对应 Demo 面板 4） */
function paintPinnedCagesUnder(underGfx: Graphics, overGfx: Graphics, balls: readonly BallBody[]): void {
  for (const ball of balls) {
    if (!ball.inPlay || ball.pinRemain <= 0 || !ball.pinnedByTeam) {
      continue;
    }
    const ax = ball.pinX;
    const ay = ball.pinY;
    const cx = ball.x;
    const cy = ball.y;
    const anchors = [
      [-1.38, -0.88],
      [1.38, -0.88],
      [-1.38, 0.88],
      [1.38, 0.88],
    ] as const;

    for (const [ox, oy] of anchors) {
      const sx = ax + ox;
      const sy = ay + oy;

      // 紧绷黄金符文铁链段
      const links = 5;
      for (let s = 0; s < links; s += 1) {
        const t0 = (s + 0.1) / links;
        const t1 = (s + 0.82) / links;
        underGfx.moveTo(sx + (cx - sx) * t0, sy + (cy - sy) * t0);
        underGfx.lineTo(sx + (cx - sx) * t1, sy + (cy - sy) * t1);
      }
      underGfx.stroke({ color: BRONZE_DARK, width: 0.12, cap: 'round', alpha: 0.9 });

      for (let s = 0; s < links; s += 1) {
        const t0 = (s + 0.14) / links;
        const t1 = (s + 0.78) / links;
        underGfx.moveTo(sx + (cx - sx) * t0, sy + (cy - sy) * t0);
        underGfx.lineTo(sx + (cx - sx) * t1, sy + (cy - sy) * t1);
      }
      underGfx.stroke({ color: GOLD, width: 0.068, cap: 'round', alpha: 0.96 });

      // 四角立体乌铁钉地木铁楔桩
      underGfx.roundRect(sx - 0.11, sy - 0.24, 0.22, 0.34, 0.04);
      underGfx.fill({ color: IRON_MID, alpha: 0.96 });
      underGfx.stroke({ color: IRON_BLACK, width: 0.045, alpha: 0.98 });
      underGfx.circle(sx, sy - 0.2, 0.08);
      underGfx.fill({ color: BRASS, alpha: 0.96 });
    }

    // 受困目标中心黄金重锚锁环
    overGfx.circle(cx, cy, BALL_RADIUS * 0.88);
    overGfx.stroke({ color: GOLD, width: 0.085, alpha: 0.94 });
  }
}

/** 施法者激活态：4·钉锚前摇 & 3·顶冲三刺黑铁重型塔盾冲撞（对应 Demo 面板 3） */
function paintActiveFx(
  underGfx: Graphics,
  overGfx: Graphics,
  fx: NailActiveFx,
  balls: readonly BallBody[],
): void {
  const caster = balls.find((b) => b.id === fx.ballId);
  if (!caster || !caster.inPlay) {
    return;
  }

  if (fx.kind === 'windup') {
    const prog = 1 - clamp01(fx.remain / Math.max(fx.total, 1e-6));
    const tipX = caster.x + fx.aimX * (BALL_RADIUS * 1.15);
    const tipY = caster.y + fx.aimY * (BALL_RADIUS * 1.15);
    overGfx.circle(tipX, tipY, 0.32 - 0.1 * prog);
    overGfx.stroke({ color: GOLD, width: 0.075, alpha: 0.9 });
    return;
  }

  if (fx.kind === 'ramDash') {
    const ux = fx.dirX;
    const uy = fx.dirY;
    const px = -uy;
    const py = ux;
    const ang = Math.atan2(uy, ux);

    // 双肋破风银青侧羽流
    for (const side of [-1, 1] as const) {
      const rx = caster.x - ux * 0.15 + px * side * (BALL_RADIUS * 0.72);
      const ry = caster.y - uy * 0.15 + py * side * (BALL_RADIUS * 0.72);
      overGfx.moveTo(rx, ry);
      overGfx.lineTo(rx - ux * 0.95 + px * side * 0.38, ry - uy * 0.95 + py * side * 0.38);
      overGfx.lineTo(rx - ux * 0.45 + px * side * 0.08, ry - uy * 0.45 + py * side * 0.08);
      overGfx.closePath();
      overGfx.fill({ color: SILVER, alpha: 0.9 });
      overGfx.stroke({ color: IRON_BLACK, width: 0.035, join: 'round', alpha: 0.9 });
    }

    // 前置巨型黑铁包铜三刺攻城塔盾（100% 对应 Demo 面板 3）
    const shieldCx = caster.x + ux * (BALL_RADIUS * 0.42);
    const shieldCy = caster.y + uy * (BALL_RADIUS * 0.42);
    const shieldR = BALL_RADIUS * 0.98;
    openArc(overGfx, shieldCx, shieldCy, shieldR, ang - 0.95, ang + 0.95);
    overGfx.lineTo(
      shieldCx + Math.cos(ang + 0.95) * (shieldR * 0.52),
      shieldCy + Math.sin(ang + 0.95) * (shieldR * 0.52),
    );
    overGfx.arc(shieldCx, shieldCy, shieldR * 0.52, ang + 0.95, ang - 0.95, true);
    overGfx.closePath();
    overGfx.fill({ color: IRON_BLACK, alpha: 0.96 });
    overGfx.stroke({ color: BRASS, width: 0.075, join: 'round', alpha: 0.98 });

    // 塔盾前沿三根乌钢破甲尖锥（中长侧短）
    for (const [offA, spikeLen, halfW] of [
      [0, 0.62, 0.14],
      [-0.52, 0.38, 0.1],
      [0.52, 0.38, 0.1],
    ] as const) {
      const sa = ang + offA;
      const sox = Math.cos(sa);
      const soy = Math.sin(sa);
      const spx = -soy;
      const spy = sox;
      const bx = shieldCx + sox * (shieldR * 0.96);
      const by = shieldCy + soy * (shieldR * 0.96);
      overGfx.moveTo(bx + spx * halfW, by + spy * halfW);
      overGfx.lineTo(bx + sox * spikeLen, by + soy * spikeLen);
      overGfx.lineTo(bx - spx * halfW, by - spy * halfW);
      overGfx.closePath();
      overGfx.fill({ color: IRON_SHARD, alpha: 0.98 });
      overGfx.stroke({ color: IRON_BLACK, width: 0.04, join: 'round', alpha: 0.98 });
    }
    void underGfx;
  }
}

/** 瞬态爆发渲染（地面层） */
function paintBurstUnder(g: Graphics, burst: NailBurstFx): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.0));

  if (burst.kind === 'ramFurrow') {
    const px = -burst.dirY;
    const py = burst.dirX;
    for (const side of [-0.42, 0.42]) {
      g.moveTo(burst.x0 + px * side, burst.y0 + py * side);
      g.lineTo(burst.x1 + px * side, burst.y1 + py * side);
    }
    g.stroke({ color: EARTH_DARK, width: 0.22, cap: 'round', alpha: 0.72 * fade });
    for (const side of [-0.42, 0.42]) {
      g.moveTo(burst.x0 + px * side, burst.y0 + py * side);
      g.lineTo(burst.x1 + px * side, burst.y1 + py * side);
    }
    g.stroke({ color: IRON_BLACK, width: 0.09, cap: 'round', alpha: 0.58 * fade });
    return;
  }

  if (burst.kind === 'armorMend') {
    g.circle(burst.x, burst.y, BALL_RADIUS * (0.85 + 0.75 * prog));
    g.fill({ color: EMERALD_BRIGHT, alpha: 0.25 * fade });
    g.circle(burst.x, burst.y, BALL_RADIUS * (0.95 + 0.65 * prog));
    g.stroke({ color: EMERALD_BRIGHT, width: 0.13 * fade + 0.02, alpha: 0.9 * fade });
  }
}

/** 瞬态爆发渲染（空中层） */
function paintBurstOver(g: Graphics, burst: NailBurstFx): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.15));

  if (burst.kind === 'armorForge') {
    // 1·甲垒锁甲金星飞溅（对应 Demo 面板 1 外沿铆接金星）
    const r = BALL_RADIUS * (1.05 + 0.52 * prog);
    g.circle(burst.x, burst.y, r);
    g.stroke({ color: GOLD, width: 0.14 * fade + 0.03, alpha: 0.92 * fade });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const r0 = BALL_RADIUS * 1.15;
      const r1 = r0 + (0.45 + (i % 2) * 0.28) * (0.4 + prog * 0.8);
      g.moveTo(burst.x + Math.cos(a) * r0, burst.y + Math.sin(a) * r0);
      g.lineTo(burst.x + Math.cos(a) * r1, burst.y + Math.sin(a) * r1);
    }
    g.stroke({ color: GOLD_PALE, width: 0.075 * fade + 0.015, cap: 'round', alpha: 0.95 * fade });
    return;
  }

  if (burst.kind === 'thornArm') {
    g.circle(burst.x, burst.y, BALL_RADIUS * (0.95 + 0.55 * prog));
    g.stroke({ color: BRASS, width: 0.12 * fade + 0.02, alpha: 0.88 * fade });
    return;
  }

  if (burst.kind === 'thornCounter') {
    // 2·刺盾反伤穿刺：赤红+亮金放射尖刺爆闪直刺撞击者（100% 对应 Demo 面板 2 右半）
    const mx = (burst.x0 + burst.x1) * 0.5;
    const my = (burst.y0 + burst.y1) * 0.5;
    const dx = burst.x1 - burst.x0;
    const dy = burst.y1 - burst.y0;
    const baseA = Math.atan2(dy, dx);
    const rays = burst.heavy ? 13 : 9;

    for (let i = 0; i < rays; i += 1) {
      const off = (i - (rays - 1) / 2) * 0.22;
      const a = baseA + off;
      const len = (burst.heavy ? 1.55 : 1.1) * (i % 2 === 0 ? 1.0 : 0.68) * (0.45 + 0.65 * prog);
      g.moveTo(mx, my);
      g.lineTo(mx + Math.cos(a) * len, my + Math.sin(a) * len);
    }
    g.stroke({
      color: burst.heavy ? CRIMSON : AMBER,
      width: (burst.heavy ? 0.16 : 0.12) * fade + 0.03,
      cap: 'round',
      alpha: 0.95 * fade,
    });

    for (let i = 0; i < 5; i += 1) {
      const a = baseA + (i - 2) * 0.28;
      const len = (burst.heavy ? 1.25 : 0.85) * (0.4 + 0.65 * prog);
      g.moveTo(mx, my);
      g.lineTo(mx + Math.cos(a) * len, my + Math.sin(a) * len);
    }
    g.stroke({ color: GOLD_PALE, width: 0.085 * fade + 0.02, cap: 'round', alpha: 0.96 * fade });

    g.circle(mx, my, 0.34 * fade + 0.06);
    g.fill({ color: WHITE, alpha: 0.95 * fade });
    return;
  }

  if (burst.kind === 'ramImpact') {
    // 3·顶冲命中敌军：金琥珀扇面冲击芒与震波弧
    const baseA = Math.atan2(burst.dirY, burst.dirX);
    const r = BALL_RADIUS * (0.85 + 1.15 * prog);
    openArc(g, burst.x, burst.y, r, baseA - 0.95, baseA + 0.95);
    g.stroke({ color: AMBER, width: 0.22 * fade + 0.04, cap: 'round', alpha: 0.92 * fade });
    for (let i = 0; i < 7; i += 1) {
      const a = baseA + (i - 3) * 0.28;
      const len = (i % 2 === 0 ? 1.2 : 0.78) * (0.45 + 0.6 * prog);
      g.moveTo(burst.x, burst.y);
      g.lineTo(burst.x + Math.cos(a) * len, burst.y + Math.sin(a) * len);
    }
    g.stroke({ color: GOLD_PALE, width: 0.09 * fade + 0.02, cap: 'round', alpha: 0.95 * fade });
    return;
  }

  if (burst.kind === 'pinLaunch') {
    // 4·钉锚重楔投射轨迹
    g.moveTo(burst.x0, burst.y0);
    g.lineTo(burst.x1, burst.y1);
    g.stroke({ color: GOLD, width: 0.14 * fade + 0.02, cap: 'round', alpha: 0.88 * fade });
    if (burst.hit) {
      g.circle(burst.x1, burst.y1, BALL_RADIUS * (0.8 + 0.65 * prog));
      g.stroke({ color: GOLD_PALE, width: 0.13 * fade + 0.02, alpha: 0.94 * fade });
    }
    return;
  }

  if (burst.kind === 'pinShatter') {
    // 钉锚×顶冲·碎甲连携大爆破：炽白金核 + 放射金芒 + 12 枚飞溅乌铁破甲碎片（100% 对应 Demo 底部通栏）
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 + 0.15;
      const len = (i % 2 === 0 ? 2.45 : 1.55) * (0.38 + 0.68 * Math.pow(prog, 0.7));
      g.moveTo(burst.x, burst.y);
      g.lineTo(burst.x + Math.cos(a) * len, burst.y + Math.sin(a) * len);
    }
    g.stroke({ color: AMBER, width: 0.18 * fade + 0.03, cap: 'round', alpha: 0.94 * fade });

    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const len = 1.85 * (0.35 + 0.65 * prog);
      g.moveTo(burst.x, burst.y);
      g.lineTo(burst.x + Math.cos(a) * len, burst.y + Math.sin(a) * len);
    }
    g.stroke({ color: GOLD_PALE, width: 0.095 * fade + 0.02, cap: 'round', alpha: 0.96 * fade });

    // 12 枚飞散的多边形乌铁碎甲残片
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2 + 0.28;
      const dist = (0.75 + (i % 3) * 0.55) * (0.35 + 0.95 * prog);
      const sx = burst.x + Math.cos(a) * dist;
      const sy = burst.y + Math.sin(a) * dist;
      const ox = Math.cos(a + 0.4);
      const oy = Math.sin(a + 0.4);
      const sz = (0.18 + (i % 2) * 0.08) * (0.45 + 0.55 * fade);
      g.moveTo(sx + ox * sz, sy + oy * sz);
      g.lineTo(sx - oy * (sz * 0.65), sy + ox * (sz * 0.65));
      g.lineTo(sx - ox * (sz * 0.8), sy - oy * (sz * 0.8));
      g.closePath();
      g.fill({ color: IRON_SHARD, alpha: 0.96 * fade });
      g.stroke({ color: IRON_BLACK, width: 0.035, join: 'round', alpha: 0.95 * fade });
    }

    g.circle(burst.x, burst.y, 0.55 * fade + 0.1);
    g.fill({ color: GOLD, alpha: 0.88 * fade });
    g.circle(burst.x, burst.y, 0.32 * fade + 0.06);
    g.fill({ color: WHITE, alpha: 0.98 * fade });
    return;
  }

  if (burst.kind === 'ultQuake') {
    // 5·铁壁撼地：乌铁裂地双环震波 + 8 向破土玄铁地刺 + 黄金重锤余辉
    const r = burst.radius * (0.28 + 0.72 * Math.sin(prog * Math.PI * 0.5));
    g.circle(burst.x, burst.y, r);
    g.fill({ color: IRON_BLACK, alpha: 0.16 * fade });
    g.stroke({ color: GOLD, width: 0.22 * fade + 0.04, alpha: 0.96 * fade });
    g.circle(burst.x, burst.y, r * 0.72);
    g.stroke({ color: IRON_SHARD, width: 0.14 * fade + 0.03, alpha: 0.88 * fade });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const sx = burst.x + Math.cos(a) * (r * 0.82);
      const sy = burst.y + Math.sin(a) * (r * 0.82);
      const tipX = burst.x + Math.cos(a) * (r * 1.12);
      const tipY = burst.y + Math.sin(a) * (r * 1.12);
      const px = -Math.sin(a) * 0.24 * fade;
      const py = Math.cos(a) * 0.24 * fade;
      g.moveTo(sx + px, sy + py);
      g.lineTo(tipX, tipY);
      g.lineTo(sx - px, sy - py);
      g.closePath();
      g.fill({ color: IRON_SHARD, alpha: 0.95 * fade });
      g.stroke({ color: GOLD, width: 0.04, join: 'round', alpha: 0.9 * fade });
    }
  }
}

export function createNailSkillFxView(): NailSkillFxView {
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
    tickNailSkillFx(step);
    underGfx.clear();
    overGfx.clear();

    // 1·甲垒持续重甲垛口环 & 2·刺盾持续反击尖刺
    for (const ball of balls) {
      if (!ball.inPlay) {
        continue;
      }
      if (ball.armorRemain > 0) {
        paintArmorPlates(underGfx, overGfx, ball, clock);
      }
      if (ball.reflectRemain > 0) {
        paintThornSpikes(overGfx, ball, clock);
      }
    }

    // 4·钉锚受困敌军四角地桩与黄金交叉锁链
    paintPinnedCagesUnder(underGfx, overGfx, balls);

    // 施法者激活态（钉锚前摇 & 顶冲三刺黑铁塔盾）
    for (const fx of listNailActiveFx()) {
      paintActiveFx(underGfx, overGfx, fx, balls);
    }

    // 瞬态爆发（锻甲火星、修缮脉冲、反刺爆闪、犁地辙印、顶冲撞击、碎甲连携大爆破）
    for (const burst of listNailBursts()) {
      paintBurstUnder(underGfx, burst);
      paintBurstOver(overGfx, burst);
    }
  };

  return { under, over, sync };
}
