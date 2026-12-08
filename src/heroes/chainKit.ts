import type { SkillSlot } from '../input/actionTypes';

/** 链生四技能数值（设计锁）。瞄准无上限；前摇从释放后起算。 */
export const CHAIN_HEAL = {
  slot: 1,
  cd: 10,
  windup: 0.3,
  fanDeg: 40,
  range: 6,
  allyDps: 14,
  dps: 15,
  selfLeechMul: 0.5,
  allyBoostSpeed: 5.8,
  duration: 4,
  totemDist: 3.6,
  totemRadius: 2.4,
  totemDuration: 4,
  totemHealDps: 10,
  totemBurnDps: 12,
  totemCd: 7,
} as const;

export const CHAIN_SHIELD = {
  slot: 2,
  cd: 12,
  windup: 0,
  range: 5,
  duration: 3,
  minHoldTime: 0.25,
  shieldMul: 0.55,
  dps: 18,
  burstDamage: 24,
  recoilSpeed: 7.2,
  soloShieldSec: 1.8,
  soloSurgeSpeed: 6.8,
  soloCd: 6,
} as const;

export const CHAIN_TOW = {
  slot: 3,
  cd: 8,
  windup: 0,
  range: 8,
  aimFanDeg: 110,
  flySpeed: 9.5,
  lowHpRatio: 0.4,
  pullDist: 2.2,
  knockback: 10,
  damage: 26,
  enemyPullDist: 1.5,
  enemyPullSpeed: 7.2,
  allyShieldMul: 0.65,
  allyShieldSec: 1.8,
  grappleCd: 5,
} as const;

/** 援勾空旷处无目标无障碍时的短 CD */
export const CHAIN_FAIL_CD = 2;

/** 扰锋 / CHAOS：身周圣纹爆震 + 范围沉默 + 断敌冲锋势头 */
export const CHAIN_SCRAMBLE = {
  slot: 4,
  cd: 12,
  windup: 0.2,
  range: 5,
  duration: 2.5,
  damage: 28,
  slowMul: 0.65,
} as const;

/**
 * 链生第五键均血：
 * 以自身为圆心立刻结算一次，平衡生命比例并为我方额外回 10%；无残血队友时不自损生命，且对圈内敌骑保底造成神圣裁决直伤（可直接斩杀）。
 */
export const CHAIN_ULT = {
  slot: 5,
  energyCost: 100,
  radius: 4,
  allyHealRatio: 0.1,
  maxEnemyDrop: 90,
  minEnemyDamage: 42,
} as const;

/** 对内仍是链生四槽：治疗链 / 护盾脉冲 / 勾友 / 范围沉默 */
export const CHAIN_SKILL_INTERNAL = ['治疗链', '护盾脉冲', '勾友', '范围沉默'] as const;
/** 骑士链生对外显示名 */
export const CHAIN_SKILL_NAMES = ['愈链', '盾脉', '援勾', '扰锋'] as const;
export const CHAIN_SKILL_SHORT = ['愈', '盾', '援', '扰'] as const;
export const CHAIN_KIT_DISPLAY_NAME = '骑士链生';

export const CHAIN_CDS = [CHAIN_HEAL.cd, CHAIN_SHIELD.cd, CHAIN_TOW.cd, CHAIN_SCRAMBLE.cd] as const;

export type ChainAimShape =
  | { kind: 'circle'; radius: number; offsetX: number; offsetY: number }
  | { kind: 'cone'; halfRad: number; radius: number };

export function chainWindup(slot: SkillSlot): number {
  if (slot === 1) {
    return CHAIN_HEAL.windup;
  }
  if (slot === 2) {
    return CHAIN_SHIELD.windup;
  }
  if (slot === 3) {
    return CHAIN_TOW.windup;
  }
  if (slot === 5) {
    return 0;
  }
  return CHAIN_SCRAMBLE.windup;
}

export function chainSkillCd(slot: SkillSlot): number {
  return CHAIN_CDS[slot - 1];
}

/** 勾友是位移技；治疗 / 盾脉贴附 / 沉默 / 均血不是。 */
export function chainIsDisplace(slot: SkillSlot): boolean {
  return slot === 3;
}

/** 瞄准预览：愈链用扇，盾脉/援勾/扰锋/均血用圆（均血圆心=自身）。 */
export function chainAimShape(slot: SkillSlot): ChainAimShape | null {
  if (slot === 1) {
    return { kind: 'cone', halfRad: (CHAIN_HEAL.fanDeg * Math.PI) / 360, radius: CHAIN_HEAL.range };
  }
  if (slot === 2) {
    return { kind: 'circle', radius: CHAIN_SHIELD.range, offsetX: 0, offsetY: 0 };
  }
  if (slot === 3) {
    return { kind: 'circle', radius: CHAIN_TOW.range, offsetX: 0, offsetY: 0 };
  }
  if (slot === 4) {
    return { kind: 'circle', radius: CHAIN_SCRAMBLE.range, offsetX: 0, offsetY: 0 };
  }
  if (slot === 5) {
    return { kind: 'circle', radius: CHAIN_ULT.radius, offsetX: 0, offsetY: 0 };
  }
  return null;
}
