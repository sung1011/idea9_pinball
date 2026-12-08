import type { SkillSlot } from '../input/actionTypes';

/** 钉壳四技能数值（设计锁）。瞄准无上限；前摇从释放后起算。 */
export const NAIL_ARMOR = {
  slot: 1,
  cd: 10,
  windup: 0,
  duration: 3.5,
  mul: 0.4,
  skillReductionScale: 0.65,
  heal: 28,
  openPushRadius: 2.6,
  openPushSpeed: 4.5,
  chargeBoostSpeed: 5.8,
  burstRadius: 3.2,
  burstDamage: 24,
} as const;

export const NAIL_THORN = {
  slot: 2,
  cd: 9,
  windup: 0,
  passiveWindow: 2.5,
  passiveDamage: 18,
  passivePush: 4,
  activeWindow: 3,
  activeDamage: 36,
  activePush: 6.5,
  minHoldTime: 0.25,
  burstDamage: 26,
  burstRange: 3.8,
  burstFanDeg: 85,
  burstPush: 7.5,
} as const;

export const NAIL_RAM = {
  slot: 3,
  cd: 8,
  windup: 0,
  dashDist: 3,
  armoredDashDist: 3.75,
  dashTime: 0.25,
  damage: 26,
} as const;

export const NAIL_PIN = {
  slot: 4,
  cd: 13,
  missCd: 6,
  windup: 0.3,
  fanDeg: 45,
  range: 5,
  duration: 1.25,
  damage: 24,
  breakDist: 1,
  allyRamExtra: 26,
  hazardDist: 3.8,
  hazardRadius: 0.45,
  hazardDuration: 3.5,
  hazardDamage: 18,
  hazardSlowMul: 0.45,
} as const;

export const NAIL_ULT = {
  slot: 5,
  energyCost: 100,
  windup: 0.25,
  radius: 4.2,
  damage: 42,
  pinDuration: 1.1,
  armorDuration: 3.0,
  armorMul: 0.5,
  pushSpeed: 5.5,
} as const;

/** 对内仍是钉壳四槽：叠甲 / 反击刺 / 短冲顶 / 定锚 */
export const NAIL_SKILL_INTERNAL = ['叠甲', '反击刺', '短冲顶', '定锚'] as const;
/** 骑士钉壳对外显示名 */
export const NAIL_SKILL_NAMES = ['甲垒', '刺盾', '顶冲', '钉锚'] as const;
export const NAIL_SKILL_SHORT = ['甲', '刺', '顶', '钉'] as const;
export const NAIL_KIT_DISPLAY_NAME = '骑士钉壳';

export const NAIL_CDS = [NAIL_ARMOR.cd, NAIL_THORN.cd, NAIL_RAM.cd, NAIL_PIN.cd] as const;

export type NailAimShape =
  | { kind?: 'cone'; halfRad: number; radius: number }
  | { kind: 'circle'; radius: number };

export function nailWindup(slot: SkillSlot): number {
  if (slot === 1) {
    return NAIL_ARMOR.windup;
  }
  if (slot === 2) {
    return NAIL_THORN.windup;
  }
  if (slot === 3) {
    return NAIL_RAM.windup;
  }
  if (slot === 5) {
    return NAIL_ULT.windup;
  }
  return NAIL_PIN.windup;
}

export function nailSkillCd(slot: SkillSlot): number {
  return NAIL_CDS[slot - 1] ?? 0;
}

/** 短冲顶是位移技；叠甲 / 反击刺 / 定锚 / 必杀不是。 */
export function nailIsDisplace(slot: SkillSlot): boolean {
  return slot === 3;
}

/** 瞄准预览：顶冲用冲刺线段，钉锚用扇，铁壁撼地用身周震圈，甲/刺只画箭头。 */
export function nailAimShape(slot: SkillSlot): NailAimShape | null {
  if (slot === 3) {
    return { kind: 'cone', halfRad: (8 * Math.PI) / 360, radius: NAIL_RAM.dashDist };
  }
  if (slot === 4) {
    return { kind: 'cone', halfRad: (NAIL_PIN.fanDeg * Math.PI) / 360, radius: NAIL_PIN.range };
  }
  if (slot === 5) {
    return { kind: 'circle', radius: NAIL_ULT.radius };
  }
  return null;
}
