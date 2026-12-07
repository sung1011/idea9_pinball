import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS } from '../core/constants';
import { countWellN, isInsideWell, listMagnetWells } from '../core/magnetWells';
import {
  listRingBursts,
  listRingSlideFx,
  listRingWindupFx,
  tickRingSkillFx,
  type RingBurstFx,
  type RingSlideFx,
  type RingWindupFx,
} from '../core/ringSkillFx';
import { listTrapZones } from '../core/trapZones';
import { RING_FIELD } from '../heroes/ringKit';

export type RingSkillFxView = {
  /** 地面层：辉环内旋星盘、壁行滑流尾迹、囚环陀螺锁链法阵、沉磁井紫青引力旋涡 */
  under: Container;
  /** 空中层：辉环金青电弧、斥波三重推浪、壁行银青飞翼与擦墙火花、囚环紫电撞壁、沉磁井超新星雷暴 */
  over: Container;
  sync: (balls: readonly BallBody[], dt: number) => void;
};

const CYAN = 0x5eead4;
const CYAN_BRIGHT = 0x67e8f9;
const CYAN_DEEP = 0x0ea5e9;
const GOLD = 0xfacc15;
const GOLD_PALE = 0xfef08a;
const BRASS = 0xd4a017;
const BRONZE_DARK = 0x3b2510;
const SILVER = 0xe2f1f8;
const IRON_DARK = 0x231c30;
const VIOLET = 0xa855f7;
const VIOLET_LIGHT = 0xe9d5ff;
const VIOLET_DEEP = 0x581c87;
const WHITE = 0xffffff;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** 开放圆弧必经此函数：先 moveTo 弧起点再 arc，杜绝从 (0,0) 连出斜线。 */
function openArc(g: Graphics, cx: number, cy: number, r: number, a0: number, a1: number): void {
  if (r <= 1e-4) {
    return;
  }
  g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
  g.arc(cx, cy, r, a0, a1);
}

/** 绘制从 (x0,y0) 到 (x1,y1) 的多段折线电弧 */
function drawJaggedArc(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  segments: number,
  amp: number,
  seed: number,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) {
    return;
  }
  const px = -dy / len;
  const py = dx / len;
  g.moveTo(x0, y0);
  for (let i = 1; i < segments; i += 1) {
    const t = i / segments;
    const envelope = Math.sin(t * Math.PI);
    const wave = Math.sin(seed + i * 2.35) * 0.65 + Math.cos(seed * 1.37 - i * 3.1) * 0.35;
    const off = wave * amp * envelope;
    g.lineTo(x0 + dx * t + px * off, y0 + dy * t + py * off);
  }
  g.lineTo(x1, y1);
}

/** 1·辉环地面层：双层逆向旋转星盘三角与精密罗盘刻度 */
function paintFieldUnder(g: Graphics, ball: BallBody, clock: number): void {
  const r = RING_FIELD.radius;
  const ratio = clamp01(ball.fieldRemain / Math.max(RING_FIELD.duration, 1e-6));
  const rotA = -clock * 1.35;
  const rotB = clock * 0.95;

  // 内层青金双环
  g.circle(ball.x, ball.y, r * 0.78);
  g.stroke({ color: BRASS, width: 0.042, alpha: 0.46 + 0.2 * ratio });
  g.circle(ball.x, ball.y, r * 0.52);
  g.stroke({ color: CYAN, width: 0.036, alpha: 0.42 + 0.22 * ratio });

  // 逆向内接星盘正三角（对应 Demo 面板 1 星盘内环）
  for (let tri = 0; tri < 2; tri += 1) {
    const baseRot = tri === 0 ? rotA : rotB + Math.PI / 3;
    const triR = tri === 0 ? r * 0.78 : r * 0.64;
    for (let k = 0; k < 3; k += 1) {
      const a = baseRot + (k / 3) * Math.PI * 2;
      const vx = ball.x + Math.cos(a) * triR;
      const vy = ball.y + Math.sin(a) * triR;
      if (k === 0) {
        g.moveTo(vx, vy);
      } else {
        g.lineTo(vx, vy);
      }
    }
    g.closePath();
    g.stroke({
      color: tri === 0 ? BRASS : CYAN_BRIGHT,
      width: tri === 0 ? 0.04 : 0.032,
      alpha: tri === 0 ? 0.55 : 0.48,
    });
  }

  // 16 道精细星盘符文短刻线
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2 + rotB * 0.6;
    const r0 = i % 4 === 0 ? r * 0.8 : r * 0.85;
    const r1 = r * 0.91;
    g.moveTo(ball.x + Math.cos(a) * r0, ball.y + Math.sin(a) * r0);
    g.lineTo(ball.x + Math.cos(a) * r1, ball.y + Math.sin(a) * r1);
  }
  g.stroke({ color: GOLD_PALE, width: 0.032, cap: 'round', alpha: 0.68 });
}

/** 1·辉环空中层：对圈内受持续伤害的敌军释放青金双色感应电弧 */
function paintFieldLightningOver(
  g: Graphics,
  ball: BallBody,
  balls: readonly BallBody[],
  clock: number,
): void {
  const r = RING_FIELD.radius;
  for (const other of balls) {
    if (!other.inPlay || other.id === ball.id) {
      continue;
    }
    if (other.team && ball.team && other.team === ball.team) {
      continue;
    }
    const dx = other.x - ball.x;
    const dy = other.y - ball.y;
    const dist = Math.hypot(dx, dy);
    if (dist > r || dist < 1e-4) {
      continue;
    }
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;

    // 两条错位交织电弧：一条青电、一条金雷
    const startR = Math.min(BALL_RADIUS * 0.82, dist * 0.42);
    const endDist = Math.max(startR + 0.15, dist - BALL_RADIUS * 0.35);

    const cStartX = ball.x + ux * startR + px * 0.22;
    const cStartY = ball.y + uy * startR + py * 0.22;
    const cEndX = ball.x + ux * endDist + px * 0.14;
    const cEndY = ball.y + uy * endDist + py * 0.14;
    drawJaggedArc(g, cStartX, cStartY, cEndX, cEndY, 5, 0.22, clock * 22 + other.id * 1.9);
    g.stroke({ color: CYAN_BRIGHT, width: 0.085, cap: 'round', join: 'round', alpha: 0.88 });
    drawJaggedArc(g, cStartX, cStartY, cEndX, cEndY, 5, 0.22, clock * 22 + other.id * 1.9);
    g.stroke({ color: WHITE, width: 0.034, cap: 'round', join: 'round', alpha: 0.92 });

    const gStartX = ball.x + ux * startR - px * 0.22;
    const gStartY = ball.y + uy * startR - py * 0.22;
    const gEndX = ball.x + ux * endDist - px * 0.14;
    const gEndY = ball.y + uy * endDist - py * 0.14;
    drawJaggedArc(g, gStartX, gStartY, gEndX, gEndY, 5, 0.2, clock * 25 + other.id * 3.1 + 1.4);
    g.stroke({ color: GOLD, width: 0.075, cap: 'round', join: 'round', alpha: 0.86 });
    drawJaggedArc(g, gStartX, gStartY, gEndX, gEndY, 5, 0.2, clock * 25 + other.id * 3.1 + 1.4);
    g.stroke({ color: GOLD_PALE, width: 0.03, cap: 'round', join: 'round', alpha: 0.9 });

    // 受击敌方外沿电弧跳动火花环
    for (let k = 0; k < 4; k += 1) {
      const sa = clock * 9 + other.id + (k / 4) * Math.PI * 2;
      openArc(g, other.x, other.y, BALL_RADIUS * 0.88, sa, sa + 0.42);
    }
    g.stroke({ color: GOLD_PALE, width: 0.048, cap: 'round', alpha: 0.82 });
  }
}

/** 3·壁行地面层：层流青银磁浮滑轨尾迹 */
function paintSlideUnder(g: Graphics, ball: BallBody, fx: RingSlideFx, clock: number): void {
  const speed = Math.hypot(ball.vx, ball.vy);
  const dirX = speed > 0.25 ? ball.vx / speed : ball.facingX;
  const dirY = speed > 0.25 ? ball.vy / speed : ball.facingY;
  const px = -dirY;
  const py = dirX;
  const tailLen = 1.45 + Math.min(2.1, speed * 0.24);

  // 磁浮椭圆底座光晕
  const ang = Math.atan2(dirY, dirX);
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  g.circle(ball.x - cos * 0.08, ball.y - sin * 0.08, BALL_RADIUS * 1.05);
  g.stroke({ color: CYAN_BRIGHT, width: 0.068, alpha: 0.78 });

  // 五道平行青银层流尾带（对应 Demo 面板 3 身后磁浮流线）
  for (const [lat, lenMul, width, col, al] of [
    [0, 1.15, 0.24, CYAN_BRIGHT, 0.56],
    [0, 1.05, 0.09, WHITE, 0.72],
    [-0.44, 0.94, 0.13, CYAN_BRIGHT, 0.64],
    [0.44, 0.94, 0.13, CYAN_BRIGHT, 0.64],
    [-0.68, 0.72, 0.075, SILVER, 0.58],
    [0.68, 0.72, 0.075, SILVER, 0.58],
  ] as const) {
    const sx = ball.x - dirX * 0.32 + px * lat;
    const sy = ball.y - dirY * 0.32 + py * lat;
    const ex = ball.x - dirX * (tailLen * lenMul) + px * lat * 0.68;
    const ey = ball.y - dirY * (tailLen * lenMul) + py * lat * 0.68;
    g.moveTo(sx, sy);
    g.lineTo(ex, ey);
    g.stroke({ color: col, width, cap: 'round', alpha: al });
  }

  // 剩余滑墙时间弧度条
  const ratio = clamp01(fx.remain / Math.max(fx.total, 1e-6));
  if (ratio > 0.02) {
    openArc(
      g,
      ball.x,
      ball.y,
      BALL_RADIUS * 1.18,
      ang - Math.PI * 0.75 * ratio,
      ang + Math.PI * 0.75 * ratio,
    );
    g.stroke({ color: GOLD_PALE, width: 0.05, cap: 'round', alpha: 0.82 });
  }
  void clock;
}

/** 3·壁行空中层：战马双侧流线型后掠银青磁浮飞翼 */
function paintSlideWingsOver(g: Graphics, ball: BallBody, clock: number): void {
  const speed = Math.hypot(ball.vx, ball.vy);
  const dirX = speed > 0.35 ? ball.vx / speed : ball.facingX;
  const dirY = speed > 0.35 ? ball.vy / speed : ball.facingY;
  const px = -dirY;
  const py = dirX;
  const flutter = Math.sin(clock * 15 + ball.id) * 0.035;

  for (const side of [-1, 1] as const) {
    const rootX = ball.x + dirX * 0.08 + px * side * (BALL_RADIUS * 0.68);
    const rootY = ball.y + dirY * 0.08 + py * side * (BALL_RADIUS * 0.68);

    // 三层流线型后掠叠羽银青飞翼（紧贴战马双肋向后舒展，对应 Demo 面板 3）
    for (let f = 0; f < 3; f += 1) {
      const len = 1.12 - f * 0.24;
      const spread = (0.36 - f * 0.075 + flutter) * side;
      const tipX = rootX - dirX * len + px * spread;
      const tipY = rootY - dirY * len + py * spread;
      const midX = rootX - dirX * (len * 0.36) + px * (spread * 1.12);
      const midY = rootY - dirY * (len * 0.36) + py * (spread * 1.12);
      const inX = rootX - dirX * (0.28 + f * 0.12) + px * (side * 0.04);
      const inY = rootY - dirY * (0.28 + f * 0.12) + py * (side * 0.04);

      g.moveTo(rootX, rootY);
      g.lineTo(midX, midY);
      g.lineTo(tipX, tipY);
      g.lineTo(inX, inY);
      g.closePath();
      g.fill({ color: f === 0 ? CYAN_BRIGHT : f === 1 ? SILVER : WHITE, alpha: 0.96 - f * 0.06 });
      g.stroke({ color: BRONZE_DARK, width: 0.038, join: 'round', alpha: 0.92 });
    }

    // 翼根鎏金护铆
    g.circle(rootX, rootY, 0.09);
    g.fill({ color: BRASS, alpha: 0.96 });
    g.stroke({ color: BRONZE_DARK, width: 0.03, alpha: 0.92 });
  }
}

/** 4·囚环前摇地面预警：虚线抛射轨迹与收缩紫铁符印 */
function paintTrapWindupUnder(
  g: Graphics,
  fx: RingWindupFx,
  balls: readonly BallBody[],
): void {
  const caster = balls.find((b) => b.id === fx.ballId);
  const prog = 1 - clamp01(fx.remain / Math.max(fx.total, 1e-6));
  const r = 2.5;

  if (caster && caster.inPlay) {
    const dx = fx.markX - caster.x;
    const dy = fx.markY - caster.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.25) {
      const steps = 6;
      for (let i = 0; i < steps; i += 1) {
        const t0 = i / steps;
        const t1 = t0 + 0.09;
        g.moveTo(caster.x + dx * t0, caster.y + dy * t0);
        g.lineTo(caster.x + dx * t1, caster.y + dy * t1);
      }
      g.stroke({ color: VIOLET_LIGHT, width: 0.055, cap: 'round', alpha: 0.72 });
    }
  }

  g.circle(fx.markX, fx.markY, r * (1.14 - 0.14 * prog));
  g.stroke({ color: VIOLET, width: 0.07, alpha: 0.45 + 0.4 * prog });
  g.circle(fx.markX, fx.markY, r * 0.55 * prog + 0.25);
  g.stroke({ color: VIOLET_LIGHT, width: 0.045, alpha: 0.65 });
}

/** 4·囚环激活地面层：乌铁陀螺十字内环、四角外刺与受困敌紫电锁链 */
function paintTrapCagesUnder(g: Graphics, balls: readonly BallBody[], clock: number): void {
  for (const zone of listTrapZones()) {
    const r = zone.radius;
    const spin = clock * 0.75;

    // 陀螺内环与十字辐条（对应 Demo 面板 4 左半）
    g.circle(zone.x, zone.y, r * 0.54);
    g.stroke({ color: VIOLET, width: 0.058, alpha: 0.72 });
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + spin * 0.4;
      g.moveTo(zone.x + Math.cos(a) * (r * 0.18), zone.y + Math.sin(a) * (r * 0.18));
      g.lineTo(zone.x + Math.cos(a) * (r * 0.94), zone.y + Math.sin(a) * (r * 0.94));
    }
    g.stroke({ color: VIOLET, width: 0.05, alpha: 0.56 });

    // 外圈四方位乌铁尖刺锚座
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      const ox = Math.cos(a);
      const oy = Math.sin(a);
      const px = -oy;
      const py = ox;
      g.moveTo(zone.x + ox * (r * 0.98) + px * 0.15, zone.y + oy * (r * 0.98) + py * 0.15);
      g.lineTo(zone.x + ox * (r * 1.18), zone.y + oy * (r * 1.18));
      g.lineTo(zone.x + ox * (r * 0.98) - px * 0.15, zone.y + oy * (r * 0.98) - py * 0.15);
      g.closePath();
      g.fill({ color: 0x4b3f63, alpha: 0.92 });
      g.stroke({ color: IRON_DARK, width: 0.04, join: 'round', alpha: 0.95 });
    }

    // 对所有已关死在 containedIds 内的敌军绘制紧绷紫电符文锁链与脚下禁位移枷锁环
    for (const victimId of zone.containedIds) {
      const victim = balls.find((b) => b.id === victimId);
      if (!victim || !victim.inPlay) {
        continue;
      }
      for (let k = 0; k < 4; k += 1) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const ax = zone.x + Math.cos(a) * (r * 0.92);
        const ay = zone.y + Math.sin(a) * (r * 0.92);
        const dx = victim.x - ax;
        const dy = victim.y - ay;
        const links = 6;
        for (let s = 0; s < links; s += 1) {
          const t0 = (s + 0.12) / links;
          const t1 = (s + 0.78) / links;
          g.moveTo(ax + dx * t0, ay + dy * t0);
          g.lineTo(ax + dx * t1, ay + dy * t1);
        }
        g.stroke({ color: k % 2 === 0 ? VIOLET : VIOLET_LIGHT, width: 0.072, cap: 'round', alpha: 0.88 });
      }

      g.circle(victim.x, victim.y, BALL_RADIUS * 0.92);
      g.stroke({ color: VIOLET_LIGHT, width: 0.075, alpha: 0.92 });
      g.circle(victim.x, victim.y, BALL_RADIUS * 1.04);
      g.stroke({ color: VIOLET, width: 0.048, alpha: 0.8 });
    }
  }
}

/** 5·沉磁井激活地面层：六臂紫青深渊引力涡流 + 圈内单位数 N 充能符石 */
function paintWellsVortexUnder(g: Graphics, balls: readonly BallBody[], clock: number): void {
  for (const well of listMagnetWells()) {
    const r = well.radius;
    const progress = 1 - clamp01(well.remain / Math.max(well.duration, 1e-6));
    const spin = clock * (2.1 + progress * 1.8);
    const n = countWellN(well, balls);

    // 深渊紫黑核心暗晕（衬托中心倒计时与引力塌缩感）
    g.circle(well.x, well.y, r * 0.56);
    g.fill({ color: 0x190d36, alpha: 0.52 + 0.2 * progress });

    // 6 道紫青交织向心螺旋流带（从圈外 1.15r 卷入核心 0.26r，对应 Demo 面板 5 左半）
    const arms = 6;
    for (let i = 0; i < arms; i += 1) {
      const baseA = (i / arms) * Math.PI * 2 + spin;
      const isCyan = i % 2 === 0;
      const steps = 8;
      for (let s = 0; s < steps; s += 1) {
        const t = s / steps;
        const rad = r * (1.16 - 0.9 * t);
        const ang = baseA + t * 1.65;
        const px = well.x + Math.cos(ang) * rad;
        const py = well.y + Math.sin(ang) * rad;
        if (s === 0) {
          g.moveTo(px, py);
        } else {
          g.lineTo(px, py);
        }
      }
      g.stroke({
        color: isCyan ? CYAN_BRIGHT : VIOLET,
        width: isCyan ? 0.16 : 0.18,
        cap: 'round',
        join: 'round',
        alpha: 0.58 + 0.24 * progress,
      });
    }

    // 圈内受吸单位向心牵引流线
    for (const ball of balls) {
      if (!ball.inPlay || ball.invincibleRemain > 0 || !isInsideWell(well, ball.x, ball.y)) {
        continue;
      }
      const dx = well.x - ball.x;
      const dy = well.y - ball.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.45) {
        const ux = dx / dist;
        const uy = dy / dist;
        g.moveTo(ball.x - ux * 0.55, ball.y - uy * 0.55);
        g.lineTo(ball.x + ux * Math.min(dist * 0.65, 1.35), ball.y + uy * Math.min(dist * 0.65, 1.35));
        g.stroke({ color: CYAN_BRIGHT, width: 0.08, cap: 'round', alpha: 0.7 });
      }
    }

    // 青铜外圈 N 枚点亮的充能符石（直观传达 20 + 10N 爆炸档位）
    const pipCount = Math.min(6, n);
    for (let k = 0; k < pipCount; k += 1) {
      const pa = -Math.PI / 2 + (k - (pipCount - 1) / 2) * 0.34;
      const px = well.x + Math.cos(pa) * (r * 0.92);
      const py = well.y + Math.sin(pa) * (r * 0.92);
      g.circle(px, py, 0.15);
      g.fill({ color: GOLD_PALE, alpha: 0.96 });
      g.stroke({ color: CYAN_DEEP, width: 0.045, alpha: 0.92 });
    }
  }
}

/** 瞬态爆发渲染（地面层） */
function paintBurstUnder(g: Graphics, burst: RingBurstFx): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.1));

  if (burst.kind === 'fieldIgnite') {
    const r = burst.radius * (0.35 + 0.72 * prog);
    g.circle(burst.x, burst.y, r);
    g.stroke({ color: CYAN_BRIGHT, width: 0.14 * fade + 0.03, alpha: 0.85 * fade });
    g.circle(burst.x, burst.y, r * 0.82);
    g.stroke({ color: GOLD_PALE, width: 0.075, alpha: 0.78 * fade });
    return;
  }

  if (burst.kind === 'repulseWave') {
    // 地面扇形斥力气压底纹与两侧导流光线
    const ang = Math.atan2(burst.dirY, burst.dirX);
    const fanR = burst.range * (0.5 + 0.52 * Math.pow(prog, 0.72));
    g.moveTo(burst.x, burst.y);
    g.arc(burst.x, burst.y, fanR, ang - burst.halfRad, ang + burst.halfRad);
    g.closePath();
    g.fill({ color: CYAN_BRIGHT, alpha: 0.24 * fade });

    for (const side of [-1, 1] as const) {
      const ea = ang + burst.halfRad * side;
      g.moveTo(burst.x + Math.cos(ea) * 0.65, burst.y + Math.sin(ea) * 0.65);
      g.lineTo(burst.x + Math.cos(ea) * fanR, burst.y + Math.sin(ea) * fanR);
    }
    g.stroke({ color: CYAN_BRIGHT, width: 0.075, cap: 'round', alpha: 0.78 * fade });
    return;
  }

  if (burst.kind === 'slideStart') {
    const r = BALL_RADIUS * (0.8 + 1.1 * prog);
    g.circle(burst.x, burst.y, r);
    g.stroke({ color: CYAN_BRIGHT, width: 0.09 * fade + 0.02, alpha: 0.82 * fade });
    return;
  }

  if (burst.kind === 'trapCast') {
    const r = burst.radius * (1.15 - 0.15 * Math.min(1, prog * 2));
    g.circle(burst.x1, burst.y1, r);
    g.stroke({ color: VIOLET_LIGHT, width: 0.13 * fade + 0.02, alpha: 0.86 * fade });
    return;
  }

  if (burst.kind === 'ultDeploy') {
    g.moveTo(burst.x0, burst.y0);
    g.lineTo(burst.x1, burst.y1);
    g.stroke({ color: CYAN_BRIGHT, width: 0.11 * fade, cap: 'round', alpha: 0.72 * fade });
    g.circle(burst.x1, burst.y1, burst.radius * (0.4 + 0.6 * prog));
    g.stroke({ color: VIOLET, width: 0.14 * fade + 0.03, alpha: 0.8 * fade });
  }
}

/** 瞬态爆发渲染（空中层） */
function paintBurstOver(g: Graphics, burst: RingBurstFx, clock: number): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.2));

  if (burst.kind === 'repulseWave') {
    const baseAng = Math.atan2(burst.dirY, burst.dirX);
    const rFront = burst.range * (0.48 + 0.54 * Math.pow(prog, 0.68));
    // 三道同心向外推进的鎏金黄铜+青光斥力弧波（高对比亮青辉光+鎏金脊尖，对应 Demo 面板 2）
    for (const [w, rMul] of [
      [0, 0.46],
      [1, 0.73],
      [2, 1.0],
    ] as const) {
      const waveFade = (0.78 + 0.11 * w) * fade;
      const r = rFront * rMul;
      const span = burst.halfRad * (0.88 + 0.06 * w);

      // 外围高饱和青色磁压光晕弧
      openArc(g, burst.x, burst.y, r + 0.08, baseAng - span, baseAng + span);
      g.stroke({ color: CYAN_BRIGHT, width: 0.3, cap: 'round', alpha: 0.68 * waveFade });
      openArc(g, burst.x, burst.y, r + 0.1, baseAng - span * 0.94, baseAng + span * 0.94);
      g.stroke({ color: WHITE, width: 0.065, cap: 'round', alpha: 0.82 * waveFade });

      // 鎏金黄铜实体弧肋
      openArc(g, burst.x, burst.y, r, baseAng - span, baseAng + span);
      g.stroke({ color: BRONZE_DARK, width: 0.18, cap: 'round', alpha: 0.92 * waveFade });
      openArc(g, burst.x, burst.y, r, baseAng - span, baseAng + span);
      g.stroke({ color: BRASS, width: 0.115, cap: 'round', alpha: 0.98 * waveFade });
      openArc(g, burst.x, burst.y, r + 0.02, baseAng - span * 0.85, baseAng + span * 0.85);
      g.stroke({ color: GOLD_PALE, width: 0.048, cap: 'round', alpha: 0.92 * waveFade });

      // 弧顶中央黄铜尖脊（矛尖状凸起）
      const cx = burst.x + burst.dirX * r;
      const cy = burst.y + burst.dirY * r;
      const px = -burst.dirY;
      const py = burst.dirX;
      g.moveTo(cx + px * 0.24, cy + py * 0.24);
      g.lineTo(cx + burst.dirX * 0.34, cy + burst.dirY * 0.34);
      g.lineTo(cx - px * 0.24, cy - py * 0.24);
      g.closePath();
      g.fill({ color: GOLD_PALE, alpha: 0.98 * waveFade });
      g.stroke({ color: BRONZE_DARK, width: 0.038, join: 'round', alpha: 0.92 * waveFade });
    }

    // 命中敌军磁极斥退闪光弧
    for (const target of burst.targets) {
      const pushR = BALL_RADIUS * (0.78 + 0.68 * prog);
      openArc(g, target.x, target.y, pushR, baseAng - 0.92, baseAng + 0.92);
      g.stroke({ color: CYAN_BRIGHT, width: 0.14 * fade + 0.03, cap: 'round', alpha: 0.94 * fade });
      openArc(g, target.x, target.y, pushR * 0.82, baseAng - 0.72, baseAng + 0.72);
      g.stroke({ color: GOLD_PALE, width: 0.085, cap: 'round', alpha: 0.92 * fade });
    }
    return;
  }

  if (burst.kind === 'wallRailSpark') {
    // 壁行擦墙/矮柱金青导轨火花喷射（对应 Demo 面板 3 墙沿飞溅金星）
    const railLen = 0.95 * (0.45 + 0.55 * fade);
    g.moveTo(burst.x - burst.tx * railLen, burst.y - burst.ty * railLen);
    g.lineTo(burst.x + burst.tx * (railLen * 0.38), burst.y + burst.ty * (railLen * 0.38));
    g.stroke({ color: GOLD_PALE, width: 0.14 * fade + 0.03, cap: 'round', alpha: 0.96 * fade });

    for (let i = 0; i < 7; i += 1) {
      const spread = 0.12 + i * 0.11;
      const dist = (0.42 + (i % 3) * 0.38) * (0.4 + prog * 0.95);
      const sx = burst.x - burst.tx * dist + burst.nx * (spread * dist * 0.85);
      const sy = burst.y - burst.ty * dist + burst.ny * (spread * dist * 0.85);
      g.moveTo(burst.x, burst.y);
      g.lineTo(sx, sy);
    }
    g.stroke({ color: GOLD, width: 0.072, cap: 'round', alpha: 0.95 * fade });

    for (let i = 0; i < 4; i += 1) {
      const dist = (0.5 + i * 0.3) * (0.35 + prog);
      const sx = burst.x - burst.tx * dist + burst.nx * (0.24 + i * 0.12);
      const sy = burst.y - burst.ty * dist + burst.ny * (0.24 + i * 0.12);
      g.circle(sx, sy, 0.068 * fade + 0.02);
      g.fill({ color: i % 2 === 0 ? WHITE : CYAN_BRIGHT, alpha: 0.95 * fade });
    }
    return;
  }

  if (burst.kind === 'slidePop') {
    // 壁行结束 8 速弹射双层青金破风弧
    const ang = Math.atan2(burst.dirY, burst.dirX);
    for (const [mul, col, w] of [
      [1.0, CYAN_BRIGHT, 0.16],
      [0.72, GOLD_PALE, 0.1],
    ] as const) {
      const r = BALL_RADIUS * (0.85 + 1.35 * prog) * mul;
      openArc(g, burst.x, burst.y, r, ang - 0.95, ang + 0.95);
      g.stroke({ color: col, width: w * fade + 0.025, cap: 'round', alpha: 0.94 * fade });
    }
    return;
  }

  if (burst.kind === 'trapRimSlam') {
    // 囚环边缘紫白强光结界反震（对应 Demo 面板 4 右半撞环瞬间）
    const hitAng = Math.atan2(burst.ny, burst.nx);
    openArc(g, burst.zoneX, burst.zoneY, burst.radius, hitAng - 0.62, hitAng + 0.62);
    g.stroke({ color: VIOLET, width: 0.32 * fade + 0.06, cap: 'round', alpha: 0.92 * fade });
    openArc(g, burst.zoneX, burst.zoneY, burst.radius, hitAng - 0.42, hitAng + 0.42);
    g.stroke({ color: VIOLET_LIGHT, width: 0.16 * fade + 0.04, cap: 'round', alpha: 0.98 * fade });

    // 撞击点七芒紫白星芒爆闪
    for (let i = 0; i < 7; i += 1) {
      const rayA = hitAng + Math.PI + (i - 3) * 0.36;
      const len = (i % 2 === 0 ? 1.05 : 0.65) * (0.5 + 0.55 * prog);
      g.moveTo(burst.rimX, burst.rimY);
      g.lineTo(burst.rimX + Math.cos(rayA) * len, burst.rimY + Math.sin(rayA) * len);
    }
    g.stroke({ color: WHITE, width: 0.085 * fade + 0.02, cap: 'round', alpha: 0.98 * fade });

    g.circle(burst.rimX, burst.rimY, 0.32 * fade + 0.06);
    g.fill({ color: WHITE, alpha: 0.96 * fade });
    return;
  }

  if (burst.kind === 'ultSupernova') {
    // 5·沉磁井 3.0s 倒计时归零：青紫金超新星符文大爆破与放射雷暴（100% 对应 Demo 面板 5 右半）
    const r = burst.radius;
    const waveR = r * (0.42 + 0.64 * Math.pow(prog, 0.65));
    const innerR = r * (0.28 + 0.48 * prog);

    // 核心超新星塌缩闪光盘与深紫内涡
    g.circle(burst.x, burst.y, innerR);
    g.fill({ color: VIOLET_DEEP, alpha: 0.62 * fade });
    g.circle(burst.x, burst.y, r * 0.44 * fade + 0.16);
    g.fill({ color: CYAN_BRIGHT, alpha: 0.82 * fade });
    g.circle(burst.x, burst.y, r * 0.24 * fade + 0.09);
    g.fill({ color: WHITE, alpha: 0.98 * fade });

    // 外扩高亮青光符文宽震波环
    g.circle(burst.x, burst.y, waveR);
    g.stroke({ color: CYAN_BRIGHT, width: 0.42 * fade + 0.08, alpha: 0.88 * fade });
    g.circle(burst.x, burst.y, waveR);
    g.stroke({ color: WHITE, width: 0.12 * fade + 0.03, alpha: 0.96 * fade });
    g.circle(burst.x, burst.y, waveR * 0.76);
    g.stroke({ color: VIOLET_LIGHT, width: 0.15 * fade + 0.03, alpha: 0.88 * fade });

    // 放射状粗壮金雷 + 青白电弧主干（随圈内单位数 N 增强密度）
    const boltCount = 10 + Math.min(8, burst.n * 2);
    for (let i = 0; i < boltCount; i += 1) {
      const a = (i / boltCount) * Math.PI * 2 + prog * 0.15;
      const reach = r * (i % 2 === 0 ? 1.24 : 1.04) * (0.58 + 0.46 * Math.pow(prog, 0.7));
      const ex = burst.x + Math.cos(a) * reach;
      const ey = burst.y + Math.sin(a) * reach;
      drawJaggedArc(g, burst.x, burst.y, ex, ey, 5, 0.3, clock * 14 + i * 2.1);
      g.stroke({
        color: i % 2 === 0 ? GOLD : CYAN_BRIGHT,
        width: (i % 2 === 0 ? 0.15 : 0.14) * fade + 0.035,
        cap: 'round',
        join: 'round',
        alpha: 0.96 * fade,
      });
      drawJaggedArc(g, burst.x, burst.y, ex, ey, 5, 0.3, clock * 14 + i * 2.1);
      g.stroke({
        color: WHITE,
        width: 0.048 * fade + 0.015,
        cap: 'round',
        join: 'round',
        alpha: 0.92 * fade,
      });
    }

    // 对爆炸命中的敌军追加直击雷环
    for (const victim of burst.victims) {
      drawJaggedArc(g, burst.x, burst.y, victim.x, victim.y, 6, 0.28, clock * 20 + victim.x);
      g.stroke({ color: WHITE, width: 0.11 * fade + 0.03, cap: 'round', join: 'round', alpha: 0.98 * fade });
      g.circle(victim.x, victim.y, BALL_RADIUS * (0.85 + 0.55 * prog));
      g.stroke({ color: GOLD_PALE, width: 0.12 * fade + 0.03, alpha: 0.95 * fade });
    }
  }
}

export function createRingSkillFxView(): RingSkillFxView {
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
    tickRingSkillFx(step);
    underGfx.clear();
    overGfx.clear();

    // 1·辉环激活者（地面内旋星盘 + 空中对敌双色电弧）
    for (const ball of balls) {
      if (ball.inPlay && ball.fieldRemain > 0) {
        paintFieldUnder(underGfx, ball, clock);
        paintFieldLightningOver(overGfx, ball, balls, clock);
      }
    }

    // 3·壁行激活者（地面磁浮流线 + 空中双侧银青飞翼）
    for (const slideFx of listRingSlideFx()) {
      const ball = balls.find((b) => b.id === slideFx.ballId);
      if (ball && ball.inPlay) {
        paintSlideUnder(underGfx, ball, slideFx, clock);
        paintSlideWingsOver(overGfx, ball, clock);
      }
    }

    // 4·囚环前摇与激活法阵锁链
    for (const windupFx of listRingWindupFx()) {
      paintTrapWindupUnder(underGfx, windupFx, balls);
    }
    paintTrapCagesUnder(underGfx, balls, clock);

    // 5·沉磁井紫青旋涡流带与充能符石
    paintWellsVortexUnder(underGfx, balls, clock);

    // 所有瞬态爆发（斥波、导轨火花、滑墙弹出、囚环撞壁、沉磁井超新星爆破）
    for (const burst of listRingBursts()) {
      paintBurstUnder(underGfx, burst);
      paintBurstOver(overGfx, burst, clock);
    }
  };

  return { under, over, sync };
}
