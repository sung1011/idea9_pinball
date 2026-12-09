import type { SkillSlot } from '../input/actionTypes';

/** 风镰四技能数值：去回双斩回旋镰 / 破限加速顺风轨 / 燕返折跃 / 游走偏转龙卷。 */
export const GALE_BOOMERANG = {
  slot: 1,
  cd: 7.5,
  windup: 0.12,
  range: 6.5,
  outSpeed: 13.5,
  hoverSec: 0.35,
  returnSpeed: 15.0,
  bladeRadius: 0.75,
  outDamage: 22,
  returnDamage: 28,
  returnPullDist: 1.4,
  catchRadius: 1.45,
  catchCdRefundRatio: 0.25,
  catchBoostSpeed: 7.4,
  catchBoostSec: 1.2,
  cycloneScaleMul: 1.6,
  cycloneBonusDamage: 14,
  maxLifeSec: 3.6,
} as const;

export const GALE_SLIPSTREAM = {
  slot: 2,
  cd: 10,
  windup: 0,
  length: 7.0,
  halfWidth: 1.35,
  duration: 4.0,
  allyTargetSpeed: 9.6,
  allyAccel: 22.0,
  turnBoostSec: 0.35,
  enemyDamage: 18,
  enemyPushBack: 4.2,
} as const;

export const GALE_SWALLOW = {
  slot: 3,
  cd: 9,
  windup: 0,
  blinkSlashRadius: 2.6,
  blinkSlashDamage: 26,
  blinkChaseSpeed: 7.2,
  evadeDist: 3.4,
  evadeSpeed: 14.5,
  windBoltRange: 5.5,
  windBoltHalfWidth: 0.75,
  windBoltDamage: 22,
} as const;

export const GALE_CYCLONE = {
  slot: 4,
  cd: 12,
  windup: 0.15,
  travelSpeed: 3.2,
  duration: 2.8,
  radius: 2.2,
  dps: 16,
  pullAccel: 5.2,
  deflectRadPerSec: 2.4,
} as const;

export const GALE_ULT = {
  slot: 5,
  energyCost: 100,
  windup: 0,
  duration: 3.2,
  stormRadius: 4.2,
  innerRepelRadius: 1.9,
  orbitRadius: 2.85,
  bladeCount: 3,
  bladeHitRadius: 0.82,
  orbitRadPerSec: 7.2,
  cruiseSpeed: 8.8,
  bladeDamage: 18,
  bladeHitIcd: 0.55,
  finaleDamage: 36,
} as const;

export const GALE_SKILL_INTERNAL = ['回旋风镰', '顺风滑轨', '燕返折跃', '游走龙卷'] as const;
export const GALE_SKILL_NAMES = ['旋镰', '风轨', '燕返', '龙卷'] as const;
export const GALE_SKILL_SHORT = ['镰', '轨', '燕', '卷'] as const;
export const GALE_KIT_DISPLAY_NAME = '骑士风镰';

export const GALE_CDS = [
  GALE_BOOMERANG.cd,
  GALE_SLIPSTREAM.cd,
  GALE_SWALLOW.cd,
  GALE_CYCLONE.cd,
] as const;

export type GaleAimShape =
  | { kind: 'line'; range: number; halfWidth: number }
  | { kind: 'band'; length: number; halfWidth: number }
  | { kind: 'circle'; radius: number };

export function galeWindup(slot: SkillSlot): number {
  if (slot === 1) {
    return GALE_BOOMERANG.windup;
  }
  if (slot === 2) {
    return GALE_SLIPSTREAM.windup;
  }
  if (slot === 3) {
    return GALE_SWALLOW.windup;
  }
  if (slot === 5) {
    return GALE_ULT.windup;
  }
  return GALE_CYCLONE.windup;
}

export function galeSkillCd(slot: SkillSlot): number {
  return GALE_CDS[slot - 1] ?? 0;
}

/** 燕返属于位移技；旋镰 / 风轨 / 龙卷 / 暴风骑阵不是。 */
export function galeIsDisplace(slot: SkillSlot): boolean {
  return slot === 3;
}

export function galeAimShape(slot: SkillSlot): GaleAimShape {
  if (slot === 1) {
    return { kind: 'line', range: GALE_BOOMERANG.range, halfWidth: GALE_BOOMERANG.bladeRadius };
  }
  if (slot === 2) {
    return { kind: 'band', length: GALE_SLIPSTREAM.length, halfWidth: GALE_SLIPSTREAM.halfWidth };
  }
  if (slot === 3) {
    return { kind: 'line', range: GALE_SWALLOW.evadeDist, halfWidth: 0.55 };
  }
  if (slot === 5) {
    return { kind: 'circle', radius: GALE_ULT.stormRadius };
  }
  return { kind: 'line', range: GALE_CYCLONE.travelSpeed * GALE_CYCLONE.duration * 0.65, halfWidth: GALE_CYCLONE.radius * 0.5 };
}
