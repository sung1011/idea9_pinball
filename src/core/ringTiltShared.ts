import type { HeroId } from '../heroes/heroIds';
import type { BallBody } from './ballBody';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import type { TeamId } from './teamMeta';

export const RING_TILT_PLAY_SEC = 90;
export const RING_TILT_FINALE_SEC = 25;
export const RING_TILT_TARGET_RINGS = 5;
export const RING_TILT_FINALE_RINGS = 6;

export const RING_TILT_ROYAL_INTERVAL_SEC = 12;
export const RING_TILT_ROYAL_WARN_SEC = 2.0;

export const RING_TILT_MIN_SPEED = 3.5;
export const RING_TILT_PASS_COS = Math.cos((55 * Math.PI) / 180);
export const RING_TILT_BULLSEYE_COS = Math.cos((22 * Math.PI) / 180);
export const RING_TILT_BULLSEYE_OFFSET = 0.45;
export const RING_TILT_DRIFT_COS = Math.cos((35 * Math.PI) / 180);

export const RING_TILT_STREAK_WINDOW_SEC = 6.0;
export const RING_TILT_MAX_SPEED_CAP = 11.0;

/** 娱乐互坑击破参数：3 秒极速返场 + 击破断连掠分回血充能 */
export const RING_TILT_REVIVE_DELAY_SEC = 3.0;
export const RING_TILT_KILL_BONUS_SCORE = 150;
export const RING_TILT_VICTIM_LOSE_SCORE = 80;
export const RING_TILT_KILL_HEAL = 60;
export const RING_TILT_KILL_ULT = 20;

export const RING_TILT_TEAM_IDS: readonly TeamId[] = ['red', 'blue', 'gold', 'jade'];

/** 4 骑对称发车位（经典 43.45×20 晴朗草场，全员齐朝中央开环区） */
export const RING_TILT_SPAWNS: ReadonlyArray<{
  readonly team: TeamId;
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly facingY: number;
}> = [
  { team: 'red', x: 6.0, y: 5.5, facingX: 0.94, facingY: 0.34 },
  { team: 'blue', x: MAP_WIDTH - 6.0, y: 5.5, facingX: -0.94, facingY: 0.34 },
  { team: 'gold', x: 6.0, y: MAP_HEIGHT - 5.5, facingX: 0.94, facingY: -0.34 },
  { team: 'jade', x: MAP_WIDTH - 6.0, y: MAP_HEIGHT - 5.5, facingX: -0.94, facingY: -0.34 },
];

export type TiltRingKind = 'bronze' | 'royal' | 'wind' | 'festive';

export type RingTiltRiderBuff = {
  bullseyeBoostRemain: number;
  omniAuraRemain: number;
  wideLanceRemain: number;
  steadfastRemain: number;
  slowRemain: number;
};

export function createRingTiltRiderBuff(): RingTiltRiderBuff {
  return {
    bullseyeBoostRemain: 0,
    omniAuraRemain: 0,
    wideLanceRemain: 0,
    steadfastRemain: 0,
    slowRemain: 0,
  };
}

export function ringTiltAdjustedSpeedCap(
  ball: Pick<BallBody, 'ringTiltBuff'>,
  baseCap: number,
): number {
  const rb = ball.ringTiltBuff;
  if (!rb) {
    return baseCap;
  }
  let cap = baseCap;
  if (rb.bullseyeBoostRemain > 0) {
    cap = Math.max(cap, 9.6);
  }
  if (rb.omniAuraRemain > 0) {
    cap = Math.max(cap, 9.2);
  }
  if (rb.slowRemain > 0 && rb.steadfastRemain <= 0) {
    cap *= 0.82;
  }
  return Math.min(RING_TILT_MAX_SPEED_CAP, cap);
}

export function ringTiltStreakMul(streak: number): number {
  if (streak >= 10) {
    return 2.5;
  }
  if (streak >= 6) {
    return 2.0;
  }
  if (streak >= 3) {
    return 1.5;
  }
  return 1.0;
}

export type TiltRingSnap = {
  id: number;
  kind: TiltRingKind;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  radius: number;
  basePoints: number;
  bidirectional: boolean;
  gilded: boolean;
  arcGroupId: number;
  arcOrder: number;
  wobbleRemain: number;
  age: number;
};

export type TiltRingWarnSnap = {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  remain: number;
  total: number;
};

export type TiltRibbonBurstSnap = {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  color: number;
  bullseye: boolean;
  drift: boolean;
  remain: number;
  life: number;
};

export type TiltRiderStatus = {
  ballId: number;
  team: TeamId;
  label: string;
  hero: HeroId;
  score: number;
  rings: number;
  bullseyes: number;
  driftTilts: number;
  arcSweeps: number;
  streak: number;
  maxStreak: number;
  kills: number;
  rank: number;
  isPlayer: boolean;
};

export type RingTiltFloatTag = {
  x: number;
  y: number;
  text: string;
  color: number;
  scaleMul?: number;
};

export type RingTiltSoundEvent =
  | 'ringPass'
  | 'bullseye'
  | 'driftTilt'
  | 'royalWarn'
  | 'royalPass'
  | 'arcSweep'
  | 'backWobble'
  | 'finaleStart';

export type RingTiltPersonalRecord = {
  bestScore: number;
  bestStreak: number;
  wins: number;
  championships: number;
  bestHero: HeroId | null;
  plays: number;
};

export type RingTiltBotContext = {
  rings: ReadonlyArray<{
    id: number;
    kind: TiltRingKind;
    x: number;
    y: number;
    dirX: number;
    dirY: number;
    radius: number;
    bidirectional: boolean;
    basePoints: number;
  }>;
  royalWarn: TiltRingWarnSnap | null;
  finaleActive: boolean;
};

export type RingTiltSnapshot = {
  finaleActive: boolean;
  rings: readonly TiltRingSnap[];
  royalWarn: TiltRingWarnSnap | null;
  bursts: readonly TiltRibbonBurstSnap[];
  riders: readonly TiltRiderStatus[];
  playerScore: number;
  playerRank: number;
  playerStreak: number;
  playerStreakRemain: number;
  playerMaxStreak: number;
  playerBullseyes: number;
  playerDriftTilts: number;
  playerOmniRemain: number;
  leaderTeam?: TeamId;
};

export type RingTiltController = {
  reset: (roster: readonly BallBody[]) => void;
  tick: (
    dt: number,
    timeLeft: number,
    elapsedSec: number,
    roster: readonly BallBody[],
  ) => {
    floats: RingTiltFloatTag[];
    toast: string | null;
  };
  takeSoundEvents: () => RingTiltSoundEvent[];
  toBotContext: () => RingTiltBotContext;
  handleKnockout: (
    victim: BallBody,
    killer: BallBody | null,
    roster: readonly BallBody[],
  ) => {
    reviveX: number;
    reviveY: number;
    reviveFacingX: number;
    reviveFacingY: number;
    delaySec: number;
    killerHealed: number;
    killerBonus: number;
    victimLost: number;
    floats: RingTiltFloatTag[];
  };
  getPlayerRunTelemetry: () => {
    score: number;
    rank: number;
    maxStreak: number;
    bullseyes: number;
    driftTilts: number;
    rings: number;
  };
  snapshot: (roster: readonly BallBody[]) => RingTiltSnapshot;
};
