import type { BallBody } from './ballBody';
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  POTION_DAMAGE_SEC,
  POTION_FIRST_SEC,
  POTION_HEAL,
  POTION_INSET,
  POTION_INTERVAL_SEC,
  POTION_RADIUS,
  POTION_SHIELD,
  POTION_SHIELD_SEC,
  POTION_SPEED_CAP,
  POTION_SPEED_SEC,
  POTION_WARN_SEC,
  SPEED_CAP,
} from './constants';

export const POTION_KINDS = ['damage', 'speed', 'heal', 'shield'] as const;
export type PotionKind = (typeof POTION_KINDS)[number];

export type PotionPickup = {
  kind: PotionKind;
  x: number;
  y: number;
};

export type PotionWarning = {
  kind: PotionKind;
  x: number;
  y: number;
  remain: number;
};

export type PotionGrab = {
  kind: PotionKind;
  ball: BallBody;
  healed: number;
};

export const POTION_KIND_LABEL: Record<PotionKind, string> = {
  damage: '伤害加成',
  speed: '加速',
  heal: '加血',
  shield: '护盾',
};

export const POTION_KIND_COLOR = {
  damage: 0xe85a2a,
  speed: 0xd4a017,
  heal: 0x3cb371,
  shield: 0x3db8c5,
} as const;

const CORNERS: ReadonlyArray<{ x: number; y: number }> = [
  { x: POTION_INSET, y: POTION_INSET },
  { x: MAP_WIDTH - POTION_INSET, y: POTION_INSET },
  { x: POTION_INSET, y: MAP_HEIGHT - POTION_INSET },
  { x: MAP_WIDTH - POTION_INSET, y: MAP_HEIGHT - POTION_INSET },
];

/** 中轴与两翼焦点圣杯刷点：驱动双方定时会战争夺，且避开正中心与出生栏 */
const FOCAL_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: MAP_WIDTH / 2, y: 3.8 },
  { x: MAP_WIDTH / 2, y: MAP_HEIGHT - 3.8 },
  { x: MAP_WIDTH * 0.35, y: MAP_HEIGHT / 2 },
  { x: MAP_WIDTH * 0.65, y: MAP_HEIGHT / 2 },
];

export function potionCorners(): readonly { x: number; y: number }[] {
  return CORNERS;
}

export function potionFocalSpots(): readonly { x: number; y: number }[] {
  return FOCAL_SPOTS;
}

export function applyPotionToBall(ball: BallBody, kind: PotionKind): number {
  if (kind === 'heal') {
    const before = ball.hp;
    ball.hp = Math.min(ball.maxHp, ball.hp + POTION_HEAL);
    return ball.hp - before;
  }
  if (kind === 'damage') {
    ball.potionDamageRemain = POTION_DAMAGE_SEC;
    return 0;
  }
  if (kind === 'speed') {
    const fresh = ball.potionSpeedRemain <= 0;
    ball.potionSpeedRemain = POTION_SPEED_SEC;
    if (fresh) {
      const scale = POTION_SPEED_CAP / SPEED_CAP;
      ball.vx *= scale;
      ball.vy *= scale;
    }
    return 0;
  }
  ball.potionShieldRemain = POTION_SHIELD_SEC;
  ball.potionShieldHp = POTION_SHIELD;
  return 0;
}

export function createPotionField(random: () => number = Math.random) {
  let pickup: PotionPickup | null = null;
  let planned: PotionPickup | null = null;
  let nextAt = POTION_FIRST_SEC;
  let lastElapsed = 0;

  const rollPickup = (): PotionPickup => {
    const spot = FOCAL_SPOTS[Math.floor(random() * FOCAL_SPOTS.length) % FOCAL_SPOTS.length];
    const kind = POTION_KINDS[Math.floor(random() * POTION_KINDS.length) % POTION_KINDS.length];
    return { kind, x: spot.x, y: spot.y };
  };

  const spawn = (): void => {
    pickup = planned ?? rollPickup();
    planned = null;
  };

  return {
    reset(): void {
      pickup = null;
      planned = null;
      nextAt = POTION_FIRST_SEC;
      lastElapsed = 0;
    },
    tick(balls: readonly BallBody[], elapsedSec: number, enabled: boolean): PotionGrab[] {
      lastElapsed = Math.max(0, elapsedSec);
      if (!enabled) {
        pickup = null;
        planned = null;
        return [];
      }
      while (elapsedSec + 1e-9 >= nextAt) {
        spawn();
        nextAt += POTION_INTERVAL_SEC;
      }
      if (!planned && elapsedSec + 1e-9 >= nextAt - POTION_WARN_SEC) {
        planned = rollPickup();
      }
      if (!pickup) {
        return [];
      }
      for (const ball of balls) {
        if (!ball.inPlay) {
          continue;
        }
        const dist = Math.hypot(ball.x - pickup.x, ball.y - pickup.y);
        if (dist > ball.radius + POTION_RADIUS) {
          continue;
        }
        const healed = applyPotionToBall(ball, pickup.kind);
        const grab: PotionGrab = { kind: pickup.kind, ball, healed };
        pickup = null;
        return [grab];
      }
      return [];
    },
    snapshot(): PotionPickup | null {
      return pickup ? { ...pickup } : null;
    },
    warningSnapshot(): PotionWarning | null {
      if (!planned) {
        return null;
      }
      const remain = Math.max(0, nextAt - lastElapsed);
      if (remain <= 0 || remain > POTION_WARN_SEC + 1e-6) {
        return null;
      }
      return { ...planned, remain };
    },
  };
}

export type PotionField = ReturnType<typeof createPotionField>;
