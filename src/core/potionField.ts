import { nextRandom } from './rng';
import { isLargeArenaEnabled, LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from './arenaBounds';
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

/** 大地图 9 处黄金圣物/赏金匣刷点：覆盖中央王座坛与八方战略交汇道 */
const LARGE_FOCAL_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: LARGE_MAP_WIDTH * 0.5, y: LARGE_MAP_HEIGHT * 0.5 },
  { x: LARGE_MAP_WIDTH * 0.5, y: 11 },
  { x: LARGE_MAP_WIDTH * 0.5, y: LARGE_MAP_HEIGHT - 11 },
  { x: 22, y: LARGE_MAP_HEIGHT * 0.5 },
  { x: LARGE_MAP_WIDTH - 22, y: LARGE_MAP_HEIGHT * 0.5 },
  { x: 34, y: 15 },
  { x: LARGE_MAP_WIDTH - 34, y: 15 },
  { x: 34, y: LARGE_MAP_HEIGHT - 15 },
  { x: LARGE_MAP_WIDTH - 34, y: LARGE_MAP_HEIGHT - 15 },
];

const LARGE_POTION_FIRST_SEC = 10;
const LARGE_POTION_INTERVAL_SEC = 13;

export function potionCorners(): readonly { x: number; y: number }[] {
  return CORNERS;
}

export function potionFocalSpots(): readonly { x: number; y: number }[] {
  return FOCAL_SPOTS;
}

export function potionLargeFocalSpots(): readonly { x: number; y: number }[] {
  return LARGE_FOCAL_SPOTS;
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

export function createPotionField(random: () => number = nextRandom) {
  let pickup: PotionPickup | null = null;
  let planned: PotionPickup | null = null;
  const firstSec = (): number => (isLargeArenaEnabled() ? LARGE_POTION_FIRST_SEC : POTION_FIRST_SEC);
  const intervalSec = (): number => (isLargeArenaEnabled() ? LARGE_POTION_INTERVAL_SEC : POTION_INTERVAL_SEC);
  let nextAt = firstSec();
  let lastElapsed = 0;

  const rollPickup = (): PotionPickup => {
    const spots = isLargeArenaEnabled() ? LARGE_FOCAL_SPOTS : FOCAL_SPOTS;
    const spot = spots[Math.floor(random() * spots.length) % spots.length];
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
      nextAt = firstSec();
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
        nextAt += intervalSec();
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
