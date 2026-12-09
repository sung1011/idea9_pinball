import type { BallBody } from '../core/ballBody';
import type { SkillSlot } from '../input/actionTypes';

const EPS = 1e-8;

function unit(x: number, y: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  if (len < EPS) {
    return { x: 1, y: 0 };
  }
  return { x: x / len, y: y / len };
}

/** 震锤四技能数值：动量重锤横扫 / 岩裂碎障余震 / 腾空越障跳劈 / 战吼破甲蓄势。 */
export const QUAKE_SWING = {
  slot: 1,
  cd: 7,
  windup: 0.12,
  fanDeg: 120,
  range: 3.6,
  baseDamage: 24,
  speedScale: 2.2,
  maxMomentumBonus: 20,
  knockback: 8.5,
  wallCheckDist: 2.5,
  wallRecoilSpeed: 7.5,
} as const;

export const QUAKE_FISSURE = {
  slot: 2,
  cd: 10,
  windup: 0.2,
  length: 6.5,
  halfWidth: 0.85,
  damage: 28,
  slowMul: 0.55,
  groundDuration: 2.2,
  aftershockRadius: 3.4,
  aftershockDamage: 24,
} as const;

export const QUAKE_LEAP = {
  slot: 3,
  cd: 11,
  windup: 0.1,
  leapDist: 4.5,
  leapTime: 0.4,
  landRadius: 2.8,
  landDamage: 30,
  landStun: 0.6,
  landSpeed: 6.5,
} as const;

export const QUAKE_ROAR = {
  slot: 4,
  cd: 12,
  windup: 0,
  roarRadius: 2.6,
  roarDamage: 16,
  roarPush: 5.0,
  shieldHp: 40,
  shieldSec: 3.0,
  chargeSpeed: 8.0,
  crushBonusDamage: 18,
  crushPenetrateRatio: 0.5,
  crushWindowSec: 4.0,
} as const;

export const QUAKE_ULT = {
  slot: 5,
  energyCost: 100,
  windup: 0.25,
  maxDist: 7.5,
  chargeSpeed: 14.5,
  quakeRadius: 4.0,
  baseDamage: 54,
  wallSlamBonus: 26,
  wallStun: 1.1,
  rubbleDuration: 3.5,
  rubbleSlowMul: 0.65,
} as const;

export const QUAKE_SKILL_INTERNAL = ['横扫重锤', '岩裂震波', '跃马坠击', '战吼蓄势'] as const;
export const QUAKE_SKILL_NAMES = ['摆锤', '裂地', '踏岳', '怒铠'] as const;
export const QUAKE_SKILL_SHORT = ['摆', '裂', '跃', '吼'] as const;
export const QUAKE_KIT_DISPLAY_NAME = '骑士震锤';

export const QUAKE_CDS = [
  QUAKE_SWING.cd,
  QUAKE_FISSURE.cd,
  QUAKE_LEAP.cd,
  QUAKE_ROAR.cd,
] as const;

export type QuakeAimShape =
  | { kind: 'cone'; halfRad: number; radius: number }
  | { kind: 'band'; length: number; halfWidth: number }
  | { kind: 'leap'; dist: number; landRadius: number }
  | { kind: 'circle'; radius: number };

export function quakeWindup(slot: SkillSlot): number {
  if (slot === 1) {
    return QUAKE_SWING.windup;
  }
  if (slot === 2) {
    return QUAKE_FISSURE.windup;
  }
  if (slot === 3) {
    return QUAKE_LEAP.windup;
  }
  if (slot === 5) {
    return QUAKE_ULT.windup;
  }
  return QUAKE_ROAR.windup;
}

export function quakeSkillCd(slot: SkillSlot): number {
  return QUAKE_CDS[slot - 1] ?? 0;
}

/** 踏岳与必杀陨星贯阵属于位移技，受囚环限制；摆锤 / 裂地 / 怒铠不是。 */
export function quakeIsDisplace(slot: SkillSlot): boolean {
  return slot === 3 || slot === 5;
}

export function quakeAimShape(
  slot: SkillSlot,
  _ball?: Pick<BallBody, 'x' | 'y'>,
  aimX = 1,
  aimY = 0,
): QuakeAimShape {
  unit(aimX, aimY);
  if (slot === 1) {
    return { kind: 'cone', halfRad: (QUAKE_SWING.fanDeg * Math.PI) / 360, radius: QUAKE_SWING.range };
  }
  if (slot === 2) {
    return { kind: 'band', length: QUAKE_FISSURE.length, halfWidth: QUAKE_FISSURE.halfWidth };
  }
  if (slot === 3) {
    return { kind: 'leap', dist: QUAKE_LEAP.leapDist, landRadius: QUAKE_LEAP.landRadius };
  }
  if (slot === 5) {
    return { kind: 'leap', dist: QUAKE_ULT.maxDist, landRadius: QUAKE_ULT.quakeRadius };
  }
  return { kind: 'circle', radius: QUAKE_ROAR.roarRadius };
}
