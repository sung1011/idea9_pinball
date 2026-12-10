import { Container, Graphics, Text } from 'pixi.js';
import type { ArenaBrawlSnapshot, BrawlOrb, BrawlPitBurst } from '../core/arenaBrawl';
import type { BallBody } from '../core/ballBody';
import { listBoomFlashes, type BoomFlash } from '../core/boomFlashes';
import { listEqualizeFlashes, type EqualizeFlash } from '../core/chainEqualize';
import { POTION_RADIUS, POTION_WARN_SEC } from '../core/constants';
import { listMagnetWells, type MagnetWell } from '../core/magnetWells';
import { listMirrorWalls, type MirrorWall } from '../core/mirrorWalls';
import type { FireRingSnapshot } from '../core/matchSession';
import { POTION_KIND_COLOR, type PotionPickup, type PotionWarning } from '../core/potionField';
import type { RiftSnapshot } from '../core/riftHazard';
import { listStakes, type RopeStake } from '../core/ropeStakes';
import {
  listArcBeacons,
  listChainTotems,
  listNailAnchors,
  type ArcBeacon,
  type ChainTotem,
  type NailAnchorHazard,
} from '../core/tacticalMarkers';
import { teamMetaOf } from '../core/teamMeta';
import { listTrapZones, type TrapZone } from '../core/trapZones';
import { RING_FIELD } from '../heroes/ringKit';
import { MIRROR_WALL } from '../heroes/mirrorKit';
import { WELL_STAKE } from '../heroes/wellKit';

export type FieldOverlayExtras = {
  potion?: PotionPickup | null;
  potionWarn?: PotionWarning | null;
  rift?: RiftSnapshot | null;
  respawns?: Record<number, number>;
  fireRing?: FireRingSnapshot | null;
  arenaBrawl?: ArenaBrawlSnapshot | null;
};

export const RESPAWN_WARN_SEC = 1.4;

export type FieldOverlay = {
  root: Container;
  sync: (balls: readonly BallBody[], extras?: FieldOverlayExtras) => void;
};

const AURA = 0x5eead4;
const TRAP = 0xa78bfa;
const BOOM = 0xfb7185;
const EQUALIZE = 0x86efac;
const GLASS = 0xa5d8ff;

const GOLD = 0xd4a017;
const BRONZE_DARK = 0x422a12;
const BRONZE_MID = 0xb58438;
const BRONZE_HI = 0xf2d184;
const WELL_MAG = 0x4f7cff;
const WELL_COUNT_SCALE = 0.03;
const RUNE_COUNT_SCALE = 0.022;

/** 圣杯神符 4.0s 地面预告刻阵：按即将刷出的神符色发光收缩，提示双方提前抢位 */
function paintPotionWarning(g: Graphics, warn: PotionWarning): void {
  const color = POTION_KIND_COLOR[warn.kind];
  const progress = Math.max(0, Math.min(1, 1 - warn.remain / Math.max(POTION_WARN_SEC, 1e-6)));
  const outerR = 0.96;
  const ringR = outerR * (1 - 0.56 * progress);

  g.circle(warn.x, warn.y, outerR);
  g.fill({ color, alpha: 0.12 + 0.14 * progress });
  g.circle(warn.x, warn.y, outerR);
  g.stroke({ color: BRONZE_DARK, width: 0.08, alpha: 0.76 });
  g.circle(warn.x, warn.y, outerR);
  g.stroke({ color: GOLD, width: 0.048, alpha: 0.88 });

  // 向圆心收缩的充能环
  g.circle(warn.x, warn.y, ringR);
  g.stroke({ color, width: 0.06, alpha: 0.92 });

  // 四向圣杯菱纹刻度
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + progress * 0.8;
    const cx = warn.x + Math.cos(a) * outerR;
    const cy = warn.y + Math.sin(a) * outerR;
    g.circle(cx, cy, 0.085);
    g.fill({ color: BRONZE_HI, alpha: 0.92 });
    g.stroke({ color: BRONZE_DARK, width: 0.028 });
  }
}

function makePotionCountdown(warn: PotionWarning): Text {
  const label = new Text({
    text: warn.remain.toFixed(1),
    style: {
      fontFamily: 'ui-rounded, ui-sans-serif, system-ui, sans-serif',
      fontSize: 42,
      fontWeight: '800',
      fill: 0xfff8e7,
      stroke: { color: 0x26170c, width: 6, join: 'round' },
    },
  });
  label.anchor.set(0.5);
  label.scale.set(RUNE_COUNT_SCALE);
  label.position.set(warn.x, warn.y);
  label.eventMode = 'none';
  return label;
}

/** 皇家圣杯神符药剂瓶：鎏金法阵托盘 + 木塞、黄铜瓶颈箍、半月液面与玻璃弧形反光 */
function paintPotion(g: Graphics, potion: PotionPickup): void {
  const color = POTION_KIND_COLOR[potion.kind];
  const r = POTION_RADIUS;

  // 圣杯金辉底环
  g.circle(potion.x, potion.y, r * 1.48);
  g.fill({ color, alpha: 0.18 });
  g.circle(potion.x, potion.y, r * 1.44);
  g.stroke({ color: GOLD, width: 0.048, alpha: 0.85 });

  // 落地椭圆软阴影
  g.ellipse(potion.x + r * 0.08, potion.y + r * 0.18, r * 0.96, r * 0.72);
  g.fill({ color: 0x160f08, alpha: 0.42 });

  // 玻璃瓶体外壁与药液主体
  g.circle(potion.x, potion.y, r);
  g.fill({ color: 0xe8f4f8, alpha: 0.9 });
  g.circle(potion.x, potion.y + r * 0.06, r * 0.84);
  g.fill({ color, alpha: 0.94 });
  g.circle(potion.x, potion.y, r);
  g.stroke({ color: 0x2c1d10, width: 0.065, alpha: 0.95 });

  // 液面高光与左上方玻璃弧光
  g.ellipse(potion.x, potion.y - r * 0.22, r * 0.64, r * 0.22);
  g.fill({ color: 0xffffff, alpha: 0.28 });
  g.circle(potion.x - r * 0.34, potion.y - r * 0.32, r * 0.22);
  g.fill({ color: 0xfffdf5, alpha: 0.58 });

  // 瓶颈与黄铜护箍
  g.roundRect(potion.x - r * 0.22, potion.y - r * 1.18, r * 0.44, r * 0.42, 0.04);
  g.fill({ color: 0xdbe9ee, alpha: 0.95 });
  g.stroke({ color: 0x2c1d10, width: 0.048, alpha: 0.92 });
  g.roundRect(potion.x - r * 0.28, potion.y - r * 0.95, r * 0.56, r * 0.16, 0.03);
  g.fill({ color: BRONZE_MID });
  g.stroke({ color: BRONZE_DARK, width: 0.035 });

  // 软木塞
  g.roundRect(potion.x - r * 0.26, potion.y - r * 1.38, r * 0.52, r * 0.24, 0.04);
  g.fill({ color: 0xc9965b });
  g.stroke({ color: 0x5c3818, width: 0.042, alpha: 0.95 });
}

/** 焦石鎏金地刺裂隙（预警刻阵 → 破土鎏金矛刺） */
function paintRift(g: Graphics, rift: RiftSnapshot): void {
  const { x, y, radius } = rift;
  if (rift.phase === 'warn') {
    const pulse = 0.35 + 0.25 * Math.min(1, rift.remain / 2);
    g.circle(x, y, radius);
    g.fill({ color: 0x2b1d12, alpha: 0.32 });
    g.circle(x, y, radius);
    g.stroke({ color: BRONZE_DARK, width: 0.16, alpha: 0.72 });
    g.circle(x, y, radius);
    g.stroke({ color: GOLD, width: 0.09, alpha: 0.6 + pulse });
    g.circle(x, y, radius * 0.74);
    g.stroke({ color: BRONZE_HI, width: 0.045, alpha: 0.52 });
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2 + 0.2;
      const inner = radius * 0.22;
      const outer = radius * 0.9;
      g.moveTo(x + Math.cos(ang) * inner, y + Math.sin(ang) * inner);
      g.lineTo(x + Math.cos(ang) * outer, y + Math.sin(ang) * outer);
    }
    g.stroke({ color: GOLD, width: 0.052, alpha: 0.75 });
    return;
  }

  // 激活态：焦岩坑口 + 双面切光鎏金尖刺
  g.circle(x, y, radius);
  g.fill({ color: 0x2c1b0e, alpha: 0.42 });
  g.circle(x, y, radius * 0.76);
  g.fill({ color: GOLD, alpha: 0.22 });
  g.circle(x, y, radius);
  g.stroke({ color: BRONZE_DARK, width: 0.15, alpha: 0.92 });
  g.circle(x, y, radius);
  g.stroke({ color: GOLD, width: 0.085, alpha: 0.96 });

  const tips = 10;
  for (let i = 0; i < tips; i += 1) {
    const ang = (i / tips) * Math.PI * 2;
    const ox = Math.cos(ang);
    const oy = Math.sin(ang);
    const base = radius * 0.24;
    const tip = radius * 0.94;
    const side = 0.23;
    g.moveTo(x + ox * tip, y + oy * tip);
    g.lineTo(x + ox * base - oy * side, y + oy * base + ox * side);
    g.lineTo(x + ox * base + oy * side, y + oy * base - ox * side);
    g.closePath();
    g.fill({ color: GOLD, alpha: 0.96 });
    g.stroke({ color: BRONZE_DARK, width: 0.042, join: 'round', alpha: 0.92 });

    // 单侧高光棱面
    g.moveTo(x + ox * (tip - 0.05), y + oy * (tip - 0.05));
    g.lineTo(x + ox * base - oy * (side * 0.75), y + oy * base + ox * (side * 0.75));
    g.lineTo(x + ox * (base * 1.15), y + oy * (base * 1.15));
    g.closePath();
    g.fill({ color: BRONZE_HI, alpha: 0.75 });
  }
}

/** 磁环大招「沉磁井」：古青铜司南符文刻盘 + 内旋磁石涡流 */
function paintMagnetWell(g: Graphics, well: MagnetWell): void {
  const ratio = Math.min(1, well.remain / Math.max(well.duration, 1e-6));
  const spin = (1 - ratio) * Math.PI * 1.6;
  const r = well.radius;

  // 沉降暗蓝磁盆底色
  g.circle(well.x, well.y, r);
  g.fill({ color: 0x162847, alpha: 0.28 + 0.12 * ratio });

  // 外圈青铜铭文双环边框
  g.circle(well.x, well.y, r);
  g.stroke({ color: BRONZE_DARK, width: 0.14, alpha: 0.88 });
  g.circle(well.x, well.y, r);
  g.stroke({ color: BRONZE_MID, width: 0.078, alpha: 0.95 });

  g.circle(well.x, well.y, r * 0.86);
  g.stroke({ color: WELL_MAG, width: 0.055, alpha: 0.85 });

  // 12 道司南罗盘刻度符文齿
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2 + spin * 0.25;
    const r0 = i % 3 === 0 ? r * 0.78 : r * 0.84;
    const r1 = r * 0.96;
    g.moveTo(well.x + Math.cos(a) * r0, well.y + Math.sin(a) * r0);
    g.lineTo(well.x + Math.cos(a) * r1, well.y + Math.sin(a) * r1);
  }
  g.stroke({ color: BRONZE_HI, width: 0.045, cap: 'round', alpha: 0.88 });

  // 4 道向心牵引磁力旋臂
  for (let i = 0; i < 4; i += 1) {
    const a0 = (i / 4) * Math.PI * 2 + spin;
    const aMid = a0 + 0.55;
    const a1 = a0 + 1.05;
    g.moveTo(well.x + Math.cos(a0) * (r * 0.78), well.y + Math.sin(a0) * (r * 0.78));
    g.quadraticCurveTo(
      well.x + Math.cos(aMid) * (r * 0.48),
      well.y + Math.sin(aMid) * (r * 0.48),
      well.x + Math.cos(a1) * (r * 0.24),
      well.y + Math.sin(a1) * (r * 0.24),
    );
  }
  g.stroke({ color: 0x7ac7ff, width: 0.05, cap: 'round', alpha: 0.68 });

  // 中心磁石底座（衬托 3.0 倒计时数字）
  g.circle(well.x, well.y, r * 0.23);
  g.fill({ color: 0x13223b, alpha: 0.82 });
  g.stroke({ color: BRONZE_MID, width: 0.05, alpha: 0.92 });
}

function makeWellCountdown(well: MagnetWell): Text {
  const label = new Text({
    text: well.remain.toFixed(1),
    style: {
      fontFamily: 'ui-rounded, ui-sans-serif, system-ui, sans-serif',
      fontSize: 48,
      fontWeight: '800',
      fill: 0xf8fbff,
      stroke: { color: 0x142038, width: 6, join: 'round' },
    },
  });
  label.anchor.set(0.5);
  label.scale.set(WELL_COUNT_SCALE);
  label.position.set(well.x, well.y);
  label.eventMode = 'none';
  return label;
}

/** 磁环 1 技能「辉环」：黄铜星盘罗盘符文阵 */
function paintRingAura(g: Graphics, ball: BallBody): void {
  const ratio = Math.min(1, ball.fieldRemain / Math.max(RING_FIELD.duration, 1e-6));
  const r = RING_FIELD.radius;
  const rot = ball.fieldRemain * 0.85;

  g.circle(ball.x, ball.y, r);
  g.fill({ color: AURA, alpha: 0.09 + 0.06 * ratio });
  g.circle(ball.x, ball.y, r);
  g.stroke({ color: BRONZE_MID, width: 0.075, alpha: 0.58 });
  g.circle(ball.x, ball.y, r * 0.92);
  g.stroke({ color: AURA, width: 0.048, alpha: 0.72 });

  // 8 枚星盘方位菱形刻度
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + rot;
    const cx = ball.x + Math.cos(a) * (r * 0.96);
    const cy = ball.y + Math.sin(a) * (r * 0.96);
    g.circle(cx, cy, i % 2 === 0 ? 0.085 : 0.055);
    g.fill({ color: i % 2 === 0 ? BRONZE_HI : AURA, alpha: 0.85 });
  }
}

/** 磁环 4 技能「困圈」：乌铁捕兽齿环符印 */
function paintTrapZone(g: Graphics, zone: TrapZone): void {
  const r = zone.radius;
  const pulse = 0.16 + 0.08 * Math.min(1, zone.remain);

  g.circle(zone.x, zone.y, r);
  g.fill({ color: 0x2c223b, alpha: pulse + 0.08 });
  g.circle(zone.x, zone.y, r);
  g.stroke({ color: 0x2a2533, width: 0.12, alpha: 0.88 });
  g.circle(zone.x, zone.y, r);
  g.stroke({ color: TRAP, width: 0.058, alpha: 0.85 });

  // 8 枚朝向圆心的锻铁倒刺齿
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const ox = Math.cos(a);
    const oy = Math.sin(a);
    const px = -oy;
    const py = ox;
    g.moveTo(zone.x + ox * (r * 0.98) + px * 0.11, zone.y + oy * (r * 0.98) + py * 0.11);
    g.lineTo(zone.x + ox * (r * 0.74), zone.y + oy * (r * 0.74));
    g.lineTo(zone.x + ox * (r * 0.98) - px * 0.11, zone.y + oy * (r * 0.98) - py * 0.11);
    g.closePath();
    g.fill({ color: 0xc4b5fd, alpha: 0.86 });
    g.stroke({ color: 0x241c30, width: 0.032, join: 'round', alpha: 0.9 });
  }
}

/** 井绳 3 技能「索桩」：立体打入地面的盘绳包铁系缆木桩 */
function paintRopeStake(g: Graphics, stake: RopeStake): void {
  const r = stake.radius;
  const ratio = Math.min(1, stake.remain / Math.max(WELL_STAKE.duration, 1e-6));

  // 斜向落地投影
  g.ellipse(stake.x + r * 0.14, stake.y + r * 0.18, r * 1.05, r * 0.85);
  g.fill({ color: 0x1a120a, alpha: 0.42 });

  // 外圈粗麻盘绳垫圈
  g.circle(stake.x, stake.y, r);
  g.fill({ color: 0xc8995a, alpha: 0.95 });
  g.stroke({ color: 0x3b2410, width: 0.065, alpha: 0.95 });

  // 绳股斜绞纹理
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    g.moveTo(stake.x + Math.cos(a) * (r * 0.7), stake.y + Math.sin(a) * (r * 0.7));
    g.lineTo(stake.x + Math.cos(a + 0.35) * (r * 0.98), stake.y + Math.sin(a + 0.35) * (r * 0.98));
  }
  g.stroke({ color: 0x6e4720, width: 0.042, cap: 'round', alpha: 0.85 });

  // 中央硬木桩年轮顶面 + 锻铁箍与中心铁帽钉
  g.circle(stake.x, stake.y, r * 0.68);
  g.fill({ color: 0x825128 });
  g.stroke({ color: 0x47505c, width: 0.072, alpha: 0.96 });

  g.circle(stake.x, stake.y, r * 0.42);
  g.stroke({ color: 0xb57f4a, width: 0.036, alpha: 0.75 + 0.2 * ratio });

  g.circle(stake.x, stake.y, r * 0.2);
  g.fill({ color: 0xd0d8e0 });
  g.stroke({ color: 0x262c34, width: 0.032 });
}

/** 镜卫 4 技能「镜壁」：银框八角端柱 + 多切面圣晶棱镜折墙 */
function paintMirrorWall(g: Graphics, wall: MirrorWall): void {
  const ratio = Math.min(1, wall.remain / Math.max(MIRROR_WALL.duration, 1e-6));
  const dx = wall.x1 - wall.x0;
  const dy = wall.y1 - wall.y0;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const w = wall.halfWidth * 2;

  // 落地投影
  g.moveTo(wall.x0 + 0.08, wall.y0 + 0.12);
  g.lineTo(wall.x1 + 0.08, wall.y1 + 0.12);
  g.stroke({ color: 0x132030, width: w * 1.15, cap: 'round', alpha: 0.34 });

  // 深蓝银外框基座
  g.moveTo(wall.x0, wall.y0);
  g.lineTo(wall.x1, wall.y1);
  g.stroke({ color: 0x284566, width: w * 1.08, cap: 'round', alpha: 0.92 });

  // 冰晶棱镜主体
  g.moveTo(wall.x0, wall.y0);
  g.lineTo(wall.x1, wall.y1);
  g.stroke({ color: GLASS, width: w * 0.78, cap: 'round', alpha: 0.78 + 0.18 * ratio });

  // 中央高光晶脊与斜切反光面
  g.moveTo(wall.x0, wall.y0);
  g.lineTo(wall.x1, wall.y1);
  g.stroke({ color: 0xf4fbff, width: w * 0.26, cap: 'round', alpha: 0.92 });

  const steps = Math.max(3, Math.floor(len / 0.65));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const cx = wall.x0 + dx * t;
    const cy = wall.y0 + dy * t;
    g.moveTo(cx - ux * 0.12 - nx * (wall.halfWidth * 0.68), cy - uy * 0.12 - ny * (wall.halfWidth * 0.68));
    g.lineTo(cx + ux * 0.12 + nx * (wall.halfWidth * 0.68), cy + uy * 0.12 + ny * (wall.halfWidth * 0.68));
  }
  g.stroke({ color: 0xffffff, width: 0.045, cap: 'round', alpha: 0.82 });

  // 两端银框圣晶锚柱
  for (const [px, py] of [
    [wall.x0, wall.y0],
    [wall.x1, wall.y1],
  ] as const) {
    g.circle(px, py, wall.halfWidth * 1.25);
    g.fill({ color: 0xdbe9f6 });
    g.stroke({ color: 0x284566, width: 0.048 });
    g.circle(px, py, wall.halfWidth * 0.62);
    g.fill({ color: 0xf7fcff });
  }
}

/** 井绳 1 技能「索爆」：崩断麻绳与赤金冲击星芒 */
function paintBoomFlash(g: Graphics, flash: BoomFlash): void {
  const life = Math.max(flash.life, 1e-6);
  const t = Math.min(1, flash.remain / life);
  const r = flash.radius;

  g.circle(flash.x, flash.y, r);
  g.fill({ color: BOOM, alpha: 0.12 + 0.24 * t });
  g.circle(flash.x, flash.y, r);
  g.stroke({ color: 0x7a202c, width: 0.11, alpha: 0.72 * t });
  g.circle(flash.x, flash.y, r);
  g.stroke({ color: 0xfbbf24, width: 0.065, alpha: 0.88 * t });

  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + 0.25;
    g.moveTo(flash.x + Math.cos(a) * (r * 0.42), flash.y + Math.sin(a) * (r * 0.42));
    g.lineTo(flash.x + Math.cos(a) * (r * 1.04), flash.y + Math.sin(a) * (r * 1.04));
  }
  g.stroke({ color: 0xffe4b5, width: 0.055, cap: 'round', alpha: 0.85 * t });
}

/** 链生大招「均血」：翠金咬合锁链法阵结算圈 */
function paintEqualizeFlash(g: Graphics, flash: EqualizeFlash): void {
  const life = Math.max(flash.life, 1e-6);
  const t = Math.min(1, flash.remain / life);
  const r = flash.radius;

  g.circle(flash.x, flash.y, r);
  g.fill({ color: EQUALIZE, alpha: 0.1 + 0.22 * t });
  g.circle(flash.x, flash.y, r);
  g.stroke({ color: 0x205735, width: 0.12, alpha: 0.78 * t });
  g.circle(flash.x, flash.y, r);
  g.stroke({ color: EQUALIZE, width: 0.062, alpha: 0.88 * t });

  // 16 节环绕金翠锁链节
  const links = 16;
  for (let i = 0; i < links; i += 1) {
    const a = (i / links) * Math.PI * 2;
    const cx = flash.x + Math.cos(a) * r;
    const cy = flash.y + Math.sin(a) * r;
    g.circle(cx, cy, 0.11);
    g.fill({ color: i % 2 === 0 ? 0xe2b94b : EQUALIZE, alpha: 0.9 * t });
    g.stroke({ color: 0x26170d, width: 0.03, alpha: 0.8 * t });
  }
}

function paintFireRing(g: Graphics, ring: FireRingSnapshot): void {
  if (!ring.active) {
    // 开战初段：外围淡淡的古铜预告战圈纹
    g.circle(ring.cx, ring.cy, ring.radius);
    g.stroke({ color: 0xb45309, width: 0.11, alpha: 0.26 });
    return;
  }
  const pulse = 0.5 + 0.5 * Math.sin(Date.now() * 0.007);
  // 圈外多层灼热余烬警示带
  for (let i = 1; i <= 4; i += 1) {
    const r = ring.radius + i * 2.2;
    g.circle(ring.cx, ring.cy, r);
    g.stroke({
      color: i === 1 ? 0xf97316 : 0x991b1b,
      width: 2.25,
      alpha: Math.max(0.05, 0.22 - i * 0.04 + pulse * 0.04),
    });
  }
  // 烈焰火线主环 + 32 簇跳动火舌齿纹
  g.circle(ring.cx, ring.cy, ring.radius);
  g.stroke({ color: 0x7f1d1d, width: 0.42, alpha: 0.72 });
  g.circle(ring.cx, ring.cy, ring.radius);
  g.stroke({ color: 0xfb923c, width: 0.18, alpha: 0.88 + pulse * 0.1 });
  g.circle(ring.cx, ring.cy, ring.radius - 0.12);
  g.stroke({ color: 0xfef08a, width: 0.07, alpha: 0.82 });

  const tongues = 36;
  const spin = Date.now() * 0.0007;
  for (let i = 0; i < tongues; i += 1) {
    const a = spin + (i / tongues) * Math.PI * 2;
    const flick = 0.55 + 0.38 * Math.sin(Date.now() * 0.012 + i * 1.9);
    const x0 = ring.cx + Math.cos(a - 0.045) * ring.radius;
    const y0 = ring.cy + Math.sin(a - 0.045) * ring.radius;
    const x1 = ring.cx + Math.cos(a) * (ring.radius + flick);
    const y1 = ring.cy + Math.sin(a) * (ring.radius + flick);
    const x2 = ring.cx + Math.cos(a + 0.045) * ring.radius;
    const y2 = ring.cy + Math.sin(a + 0.045) * ring.radius;
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.lineTo(x2, y2);
    g.closePath();
    g.fill({ color: i % 2 === 0 ? 0xf97316 : 0xfacc15, alpha: 0.74 });
  }
}

/** 磁场身周圈 + 困圈落点圈 + 沉磁井场地圈与倒计时 + 均血短暂结算圈。 */
function paintRespawnWarning(g: Graphics, ball: BallBody, remain: number): void {
  const progress = Math.max(0, Math.min(1, 1 - remain / RESPAWN_WARN_SEC));
  const teamCol = teamMetaOf(ball.team).main;
  const outerR = ball.radius * (1.55 - 0.42 * progress);
  const innerR = ball.radius * (0.45 + 0.55 * progress);

  g.circle(ball.spawnX, ball.spawnY, outerR);
  g.fill({ color: teamCol, alpha: 0.1 + 0.12 * progress });
  g.stroke({ color: teamCol, width: 0.085, alpha: 0.65 + 0.3 * progress });

  g.circle(ball.spawnX, ball.spawnY, innerR);
  g.stroke({ color: GOLD, width: 0.06, alpha: 0.55 + 0.4 * progress });

  // 四向旋转收缩骑士十字准星
  const rot = progress * Math.PI * 1.25;
  for (let i = 0; i < 4; i += 1) {
    const a = rot + (i * Math.PI) / 2;
    g.moveTo(ball.spawnX + Math.cos(a) * (outerR * 0.62), ball.spawnY + Math.sin(a) * (outerR * 0.62));
    g.lineTo(ball.spawnX + Math.cos(a) * (outerR * 1.1), ball.spawnY + Math.sin(a) * (outerR * 1.1));
  }
  g.stroke({ color: BRONZE_HI, width: 0.055, cap: 'round', alpha: 0.72 + 0.25 * progress });
}

/** 链生 1 技能空地「圣链信标」：翠金誓约圣盘 + 环绕锁链柱 */
function paintChainTotem(g: Graphics, totem: ChainTotem): void {
  const ratio = Math.min(1, totem.remain / Math.max(totem.duration, 1e-6));
  const r = totem.radius;
  const spin = (1 - ratio) * Math.PI * 1.4;

  g.circle(totem.x, totem.y, r);
  g.fill({ color: EQUALIZE, alpha: 0.1 + 0.08 * ratio });
  g.circle(totem.x, totem.y, r);
  g.stroke({ color: 0x205735, width: 0.09, alpha: 0.72 });
  g.circle(totem.x, totem.y, r);
  g.stroke({ color: GOLD, width: 0.048, alpha: 0.88 });

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + spin;
    const cx = totem.x + Math.cos(a) * (r * 0.94);
    const cy = totem.y + Math.sin(a) * (r * 0.94);
    g.circle(cx, cy, 0.09);
    g.fill({ color: i % 2 === 0 ? GOLD : EQUALIZE, alpha: 0.9 });
  }

  g.circle(totem.x, totem.y, 0.34);
  g.fill({ color: 0x1e4d30, alpha: 0.92 });
  g.stroke({ color: BRONZE_HI, width: 0.06, alpha: 0.95 });
  g.circle(totem.x, totem.y, 0.14);
  g.fill({ color: EQUALIZE, alpha: 0.95 });
}

/** 钉壳 4 技能落地「铁锚路障」：乌铁十字抓地重锚 */
function paintNailAnchor(g: Graphics, anchor: NailAnchorHazard): void {
  const r = anchor.radius;
  g.ellipse(anchor.x + 0.08, anchor.y + 0.11, r * 1.1, r * 0.86);
  g.fill({ color: 0x160f0a, alpha: 0.45 });

  g.circle(anchor.x, anchor.y, r * 1.35);
  g.stroke({ color: GOLD, width: 0.042, alpha: 0.65 });

  g.circle(anchor.x, anchor.y, r);
  g.fill({ color: 0x374151, alpha: 0.96 });
  g.stroke({ color: 0x111827, width: 0.07, alpha: 0.96 });

  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const ox = Math.cos(a);
    const oy = Math.sin(a);
    g.moveTo(anchor.x + ox * (r * 0.45), anchor.y + oy * (r * 0.45));
    g.lineTo(anchor.x + ox * (r * 1.25), anchor.y + oy * (r * 1.25));
  }
  g.stroke({ color: BRONZE_HI, width: 0.065, cap: 'round', alpha: 0.92 });

  g.circle(anchor.x, anchor.y, r * 0.36);
  g.fill({ color: GOLD });
}

/** 闪弧 3 技能空地「雷影信标」：青金四芒雷剑残影法阵 */
function paintArcBeacon(g: Graphics, beacon: ArcBeacon): void {
  const ratio = Math.min(1, beacon.remain / Math.max(beacon.duration, 1e-6));
  const r = beacon.radius;
  const rot = (1 - ratio) * Math.PI * 2.2;

  g.circle(beacon.x, beacon.y, r);
  g.fill({ color: 0x38bdf8, alpha: 0.09 + 0.07 * ratio });
  g.circle(beacon.x, beacon.y, r);
  g.stroke({ color: 0x0ea5e9, width: 0.055, alpha: 0.78 });

  for (let i = 0; i < 4; i += 1) {
    const a = rot + (i * Math.PI) / 2;
    const ox = Math.cos(a);
    const oy = Math.sin(a);
    const px = -oy;
    const py = ox;
    g.moveTo(beacon.x + ox * 0.48, beacon.y + oy * 0.48);
    g.lineTo(beacon.x + ox * 0.14 + px * 0.1, beacon.y + oy * 0.14 + py * 0.1);
    g.lineTo(beacon.x + ox * 0.14 - px * 0.1, beacon.y + oy * 0.14 - py * 0.1);
    g.closePath();
    g.fill({ color: i % 2 === 0 ? 0x7dd3fc : 0xfacc15, alpha: 0.92 });
  }
  g.circle(beacon.x, beacon.y, 0.16);
  g.fill({ color: 0xf8fafc, alpha: 0.96 });
}

export function createFieldOverlay(): FieldOverlay {
  const root = new Container();
  root.eventMode = 'none';
  const gfx = new Graphics();
  const labels = new Container();
  labels.eventMode = 'none';
  root.addChild(gfx, labels);

/** 破阵擂台：战意大金球（mega）与战意金豆（spark）动态光晕与星芒核心 */
function paintBrawlOrb(g: Graphics, orb: BrawlOrb): void {
  const pulse = 0.5 + 0.5 * Math.sin(orb.age * 7.2 + orb.id * 1.7);
  const r = orb.radius * (1 + 0.07 * pulse);
  const isMega = orb.kind === 'mega';
  const coreCol = isMega ? 0xffd43b : 0xffbe0b;
  const rimCol = isMega ? 0xfff3bf : 0xffe066;

  // 外圈呼吸金辉与落地软影
  g.circle(orb.x, orb.y, r * (isMega ? 1.85 : 1.55));
  g.fill({ color: 0xffb703, alpha: isMega ? 0.22 + 0.1 * pulse : 0.16 + 0.08 * pulse });
  if (isMega) {
    g.circle(orb.x, orb.y, r * (1.42 + 0.14 * pulse));
    g.stroke({ color: 0xffe066, width: 0.055, alpha: 0.88 });
  }
  g.ellipse(orb.x + r * 0.08, orb.y + r * 0.22, r * 0.92, r * 0.62);
  g.fill({ color: 0x1a0f07, alpha: 0.36 });

  // 金球主体
  g.circle(orb.x, orb.y, r);
  g.fill({ color: 0xf59f00, alpha: 0.96 });
  g.circle(orb.x, orb.y - r * 0.05, r * 0.8);
  g.fill({ color: coreCol, alpha: 0.98 });
  g.circle(orb.x, orb.y, r);
  g.stroke({ color: 0x5c3808, width: isMega ? 0.07 : 0.052, alpha: 0.92 });

  // 大金球中央四角战意星芒
  if (isMega) {
    const s = r * 0.58;
    g.moveTo(orb.x, orb.y - s);
    g.lineTo(orb.x + s * 0.32, orb.y - s * 0.32);
    g.lineTo(orb.x + s, orb.y);
    g.lineTo(orb.x + s * 0.32, orb.y + s * 0.32);
    g.lineTo(orb.x, orb.y + s);
    g.lineTo(orb.x - s * 0.32, orb.y + s * 0.32);
    g.lineTo(orb.x - s, orb.y);
    g.lineTo(orb.x - s * 0.32, orb.y - s * 0.32);
    g.closePath();
    g.fill({ color: 0xffffff, alpha: 0.88 });
  }

  // 左上方高光点
  g.circle(orb.x - r * 0.32, orb.y - r * 0.32, r * 0.24);
  g.fill({ color: rimCol, alpha: 0.82 });
}

/** 破阵擂台：敌骑被推入烈焰熔坑时的赤金火柱爆裂环 */
function paintBrawlPitBurst(g: Graphics, burst: BrawlPitBurst): void {
  const t = 1 - Math.max(0, Math.min(1, burst.remain / Math.max(0.01, burst.life)));
  const r = 1.45 + t * 2.15;
  const alpha = (1 - t) * 0.92;
  g.circle(burst.x, burst.y, r);
  g.fill({ color: 0xff6b00, alpha: alpha * 0.34 });
  g.circle(burst.x, burst.y, r);
  g.stroke({ color: 0xffe066, width: 0.16 * (1 - t * 0.5), alpha });
  g.circle(burst.x, burst.y, r * 0.68);
  g.stroke({ color: 0xff4d00, width: 0.12, alpha: alpha * 0.9 });
}

  const sync = (balls: readonly BallBody[], extras: FieldOverlayExtras = {}): void => {
    gfx.clear();
    for (const child of labels.removeChildren()) {
      child.destroy();
    }
    if (extras.fireRing) {
      paintFireRing(gfx, extras.fireRing);
    }
    if (extras.arenaBrawl) {
      for (const burst of extras.arenaBrawl.bursts) {
        paintBrawlPitBurst(gfx, burst);
      }
      for (const orb of extras.arenaBrawl.orbs) {
        paintBrawlOrb(gfx, orb);
      }
    }
    if (extras.rift) {
      paintRift(gfx, extras.rift);
    }
    if (extras.potionWarn) {
      paintPotionWarning(gfx, extras.potionWarn);
      if (!extras.potion || Math.hypot(extras.potion.x - extras.potionWarn.x, extras.potion.y - extras.potionWarn.y) > 0.2) {
        labels.addChild(makePotionCountdown(extras.potionWarn));
      }
    }
    if (extras.potion) {
      paintPotion(gfx, extras.potion);
    }
    if (extras.respawns) {
      for (const ball of balls) {
        if (ball.inPlay) {
          continue;
        }
        const remain = extras.respawns[ball.id] ?? 0;
        if (remain > 0 && remain <= RESPAWN_WARN_SEC) {
          paintRespawnWarning(gfx, ball, remain);
        }
      }
    }
    for (const well of listMagnetWells()) {
      paintMagnetWell(gfx, well);
      labels.addChild(makeWellCountdown(well));
    }
    for (const totem of listChainTotems()) {
      paintChainTotem(gfx, totem);
    }
    for (const beacon of listArcBeacons()) {
      paintArcBeacon(gfx, beacon);
    }
    for (const ball of balls) {
      if (!ball.inPlay || ball.fieldRemain <= 0) {
        continue;
      }
      paintRingAura(gfx, ball);
    }
    for (const ball of balls) {
      if (!ball.inPlay) {
        continue;
      }
      if (ball.potionDamageRemain > 0) {
        gfx.circle(ball.x, ball.y, ball.radius + 0.34);
        gfx.stroke({ color: POTION_KIND_COLOR.damage, width: 0.055, alpha: 0.82 });
      }
      if (ball.potionSpeedRemain > 0) {
        gfx.circle(ball.x, ball.y, ball.radius + 0.42);
        gfx.stroke({ color: POTION_KIND_COLOR.speed, width: 0.05, alpha: 0.78 });
      }
    }
    for (const zone of listTrapZones()) {
      paintTrapZone(gfx, zone);
    }
    for (const stake of listStakes()) {
      paintRopeStake(gfx, stake);
    }
    for (const anchor of listNailAnchors()) {
      paintNailAnchor(gfx, anchor);
    }
    for (const wall of listMirrorWalls()) {
      paintMirrorWall(gfx, wall);
    }
    for (const flash of listBoomFlashes()) {
      paintBoomFlash(gfx, flash);
    }
    for (const flash of listEqualizeFlashes()) {
      paintEqualizeFlash(gfx, flash);
    }
  };

  return { root, sync };
}
