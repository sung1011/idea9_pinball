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

/** 镜卫四技能数值（设计锁）。瞄准无上限；释放后即出效果。 */
export const MIRROR_REFRACT = {
  slot: 1,
  cd: 9,
  windup: 0,
  duration: 2.2,
  seedLedger: 16,
  takenMul: 0.5,
  endSplashRadius: 3.0,
  endSplashDamage: 18,
  endBoostSpeed: 6.0,
} as const;

export const MIRROR_REFLECT = {
  slot: 2,
  cd: 8,
  windup: 0,
  fanDeg: 50,
  range: 5.5,
  baseDamage: 24,
  cap: 78,
  wallRefractRadius: 3.8,
  wallExtendSec: 1.2,
} as const;

export const MIRROR_SHATTER = {
  slot: 3,
  cd: 10,
  windup: 0,
  selfDamage: 16,
  safeHpRatio: 0.25,
  ledgerCredit: 28,
  splash: 34,
  radius: 3.3,
  healPerHit: 10,
} as const;

export const MIRROR_WALL = {
  slot: 4,
  cd: 12,
  windup: 0,
  duration: 3.4,
  length: 3.5,
  halfWidth: 0.22,
  offset: 1.95,
  enemyHitDamage: 22,
  enemyHitLedger: 14,
  enemyHitIcd: 0.55,
  allyBoostSpeed: 7.2,
} as const;

export const MIRROR_ULT = {
  slot: 5,
  energyCost: 100,
  windup: 0,
  auraRadius: 4.4,
  beamRange: 6.2,
  refractDuration: 2.2,
  baseLedger: 30,
  baseDamage: 36,
  ledgerScale: 0.5,
  maxDamage: 68,
  knockback: 3.5,
} as const;

/** 对内仍是镜卫四槽：折光 / 反照 / 裂镜 / 镜壁 */
export const MIRROR_SKILL_INTERNAL = ['折光', '反照', '裂镜', '镜壁'] as const;
/** 骑士镜卫对外显示名 */
export const MIRROR_SKILL_NAMES = ['折光', '反照', '裂镜', '镜壁'] as const;
export const MIRROR_SKILL_SHORT = ['折', '反', '裂', '壁'] as const;
export const MIRROR_KIT_DISPLAY_NAME = '骑士镜卫';

export const MIRROR_CDS = [
  MIRROR_REFRACT.cd,
  MIRROR_REFLECT.cd,
  MIRROR_SHATTER.cd,
  MIRROR_WALL.cd,
] as const;

export type MirrorAimShape =
  | { kind: 'circle'; radius: number; offsetX: number; offsetY: number }
  | { kind: 'cone'; halfRad: number; radius: number }
  | { kind: 'wall'; x0: number; y0: number; x1: number; y1: number; halfWidth: number };

export function mirrorWindup(slot: SkillSlot): number {
  if (slot === 1) {
    return MIRROR_REFRACT.windup;
  }
  if (slot === 2) {
    return MIRROR_REFLECT.windup;
  }
  if (slot === 3) {
    return MIRROR_SHATTER.windup;
  }
  if (slot === 5) {
    return MIRROR_ULT.windup;
  }
  return MIRROR_WALL.windup;
}

export function mirrorSkillCd(slot: SkillSlot): number {
  return MIRROR_CDS[slot - 1] ?? 0;
}

/** 镜卫技能都不是位移技。 */
export function mirrorIsDisplace(_slot: SkillSlot): boolean {
  return false;
}

export function mirrorWallSegment(
  ball: Pick<BallBody, 'x' | 'y' | 'facingX' | 'facingY'>,
  faceX?: number,
  faceY?: number,
): { x0: number; y0: number; x1: number; y1: number; halfWidth: number } {
  const face = unit(faceX ?? ball.facingX, faceY ?? ball.facingY);
  const cx = ball.x + face.x * MIRROR_WALL.offset;
  const cy = ball.y + face.y * MIRROR_WALL.offset;
  const px = -face.y;
  const py = face.x;
  const half = MIRROR_WALL.length / 2;
  return {
    x0: cx - px * half,
    y0: cy - py * half,
    x1: cx + px * half,
    y1: cy + py * half,
    halfWidth: MIRROR_WALL.halfWidth,
  };
}

/** 瞄准预览：折光/裂镜/圣镜棱光用身周圆，反照用扇，镜壁画身前短墙。 */
export function mirrorAimShape(
  slot: SkillSlot,
  ball: Pick<BallBody, 'x' | 'y' | 'facingX' | 'facingY'>,
  aimX?: number,
  aimY?: number,
): MirrorAimShape | null {
  if (slot === 1) {
    return { kind: 'circle', radius: 1.15, offsetX: 0, offsetY: 0 };
  }
  if (slot === 2) {
    return {
      kind: 'cone',
      halfRad: (MIRROR_REFLECT.fanDeg * Math.PI) / 360,
      radius: MIRROR_REFLECT.range,
    };
  }
  if (slot === 3) {
    return { kind: 'circle', radius: MIRROR_SHATTER.radius, offsetX: 0, offsetY: 0 };
  }
  if (slot === 5) {
    return { kind: 'circle', radius: MIRROR_ULT.beamRange, offsetX: 0, offsetY: 0 };
  }
  const wall = mirrorWallSegment(ball, aimX, aimY);
  return { kind: 'wall', ...wall };
}
