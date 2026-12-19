import type { SkillSlot } from '../input/actionTypes';

/** 折星（Prism）四技能 + 必杀数值：折角飞梭 / 锁舵镖 / 弹力斜板 / 弹壁蓄锋(被动) / 星轨狂飙。 */
export const PRISM_SHUTTLE = {
  slot: 1,
  cd: 7.0,
  windup: 0.1,
  speed: 17.5,
  maxDist: 14.5,
  radius: 0.52,
  damage: 22,
  maxBounces: 2,
  branchAMaxBounces: 3,
  branchABounceDmgMul: 0.4,
  branchABounceRadiusAdd: 0.16,
  branchBPinSec: 3.0,
  branchBRecallDamage: 30,
  branchBRecallPinSec: 0.4,
  branchBRecallCdRefundRatio: 0,
  maxLifeSec: 1.2,
} as const;

export const PRISM_LOCK = {
  slot: 2,
  cd: 8.5,
  windup: 0.1,
  range: 7.0,
  halfWidth: 0.65,
  damage: 16,
  lockDuration: 1.5,
  branchASlamDamage: 26,
  branchASlamStun: 0.6,
  branchBDeflectSpeed: 7.8,
  branchBMissFlipSpeed: 7.8,
  branchBMissCdRefundRatio: 0,
} as const;

export const PRISM_BOARD = {
  slot: 3,
  cd: 10.5,
  windup: 0.14,
  range: 5.5,
  offset: 2.35,
  length: 3.6,
  halfWidth: 0.24,
  duration: 4.5,
  bounceSpeedMul: 1.25,
  bounceSpeedMin: 7.2,
  bounceSpeedCap: 12.5,
  branchASplitDeg: 22,
  branchASplitDmgMul: 0.65,
  branchAExtendSec: 1.2,
  branchBAllySpeed: 9.6,
  branchBAllyShield: 0,
  branchBAllyShieldSec: 0,
  branchBEnemyDamage: 16,
  branchBEnemySlowMul: 0.6,
  branchBEnemySteerLockSec: 0.45,
} as const;

export const PRISM_WALL = {
  slot: 4,
  cd: 1.5,
  windup: 0,
  maxStacks: 2,
  branchAMaxStacks: 3,
  stackDuration: 4.5,
  dmgPctPerStack: 0.3,
  branchAExtraBurst: 12,
  branchBShield: 18,
  branchBShieldSec: 1.8,
  branchBCdRefundSec: 1.2,
  branchBIcdSec: 4.0,
} as const;

export const PRISM_ULT = {
  slot: 5,
  energyCost: 100,
  windup: 0.1,
  duration: 3.5,
  speed: 10.8,
  hitRadius: 1.18,
  damage: 32,
  hitIcd: 0.5,
} as const;

export const PRISM_SKILL_INTERNAL = ['折角飞梭', '锁舵镖', '弹力斜板', '弹壁蓄锋'] as const;
export const PRISM_SKILL_NAMES = ['飞梭', '锁舵', '斜板', '弹壁'] as const;
export const PRISM_SKILL_SHORT = ['梭', '锁', '板', '弹'] as const;
export const PRISM_KIT_DISPLAY_NAME = '骑士折星';

export const PRISM_CDS = [
  PRISM_SHUTTLE.cd,
  PRISM_LOCK.cd,
  PRISM_BOARD.cd,
  PRISM_WALL.cd,
] as const;

export type PrismAimShape =
  | { kind: 'line'; range: number; halfWidth: number }
  | { kind: 'wall'; offset: number; length: number }
  | { kind: 'circle'; radius: number };

export function prismWindup(slot: SkillSlot): number {
  if (slot === 1) {
    return PRISM_SHUTTLE.windup;
  }
  if (slot === 2) {
    return PRISM_LOCK.windup;
  }
  if (slot === 3) {
    return PRISM_BOARD.windup;
  }
  if (slot === 5) {
    return PRISM_ULT.windup;
  }
  return PRISM_WALL.windup;
}

export function prismSkillCd(slot: SkillSlot): number {
  return PRISM_CDS[slot - 1] ?? 0;
}

/** 仅必杀星轨狂飙属于位移技；飞梭 / 锁舵 / 斜板 / 弹壁不是。 */
export function prismIsDisplace(slot: SkillSlot): boolean {
  return slot === 5;
}

export function prismAimShape(slot: SkillSlot): PrismAimShape {
  if (slot === 1) {
    return { kind: 'line', range: 9.2, halfWidth: PRISM_SHUTTLE.radius };
  }
  if (slot === 2) {
    return { kind: 'line', range: PRISM_LOCK.range, halfWidth: PRISM_LOCK.halfWidth };
  }
  if (slot === 3) {
    return { kind: 'wall', offset: PRISM_BOARD.offset, length: PRISM_BOARD.length };
  }
  if (slot === 5) {
    return { kind: 'line', range: 8.5, halfWidth: 0.95 };
  }
  return { kind: 'circle', radius: 2.2 };
}

export function prismBoardSegment(
  ball: { x: number; y: number },
  aimX: number,
  aimY: number,
  pointerX?: number,
  pointerY?: number,
  hasPointer?: boolean,
): { x0: number; y0: number; x1: number; y1: number; nx: number; ny: number } {
  const len = Math.hypot(aimX, aimY) || 1;
  const ux = aimX / len;
  const uy = aimY / len;
  let cx = ball.x + ux * PRISM_BOARD.offset;
  let cy = ball.y + uy * PRISM_BOARD.offset;
  if (hasPointer && pointerX !== undefined && pointerY !== undefined) {
    const dx = pointerX - ball.x;
    const dy = pointerY - ball.y;
    const d = Math.hypot(dx, dy);
    const clamped = Math.max(1.85, Math.min(PRISM_BOARD.range, d));
    if (d > 1e-4) {
      cx = ball.x + (dx / d) * clamped;
      cy = ball.y + (dy / d) * clamped;
    }
  }
  const tx = -uy;
  const ty = ux;
  const half = PRISM_BOARD.length * 0.5;
  return {
    x0: cx - tx * half,
    y0: cy - ty * half,
    x1: cx + tx * half,
    y1: cy + ty * half,
    nx: ux,
    ny: uy,
  };
}
