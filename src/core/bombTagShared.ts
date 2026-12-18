import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import type { BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { TeamId } from './teamMeta';

/** 炙弹传劫（热山芋狂飙 · 8 人同屏高压甩锅淘汰）核心常量 */
export const BOMB_TAG_PLAY_SEC = 120;
export const BOMB_TAG_GRACE_SEC = 1.6;
export const BOMB_TAG_PASS_IMMUNE_SEC = 1.15;
export const BOMB_TAG_CLUTCH_THRESHOLD_SEC = 2.0;
export const BOMB_TAG_CLUTCH_MIN_FUSE_SEC = 2.2;
export const BOMB_TAG_CLUTCH_ULT_BONUS = 15;
export const BOMB_TAG_PASS_ULT_BONUS = 8;

/** 持弹追击增益：保证重装战犀持弹时也能追上轻骑，拒绝无解风筝 */
export const BOMB_TAG_CARRIER_SPEED_MUL = 1.26;
export const BOMB_TAG_CARRIER_TURN_MUL = 1.32;
/** 逃生者命中持弹者时的额外击退推离，增强反制甩开爽感 */
export const BOMB_TAG_PEEL_PUSH_SPEED = 4.6;
/** 传弹瞬间的弹性弹开速度，制造干脆利落的“拍肩甩锅”手感 */
export const BOMB_TAG_PASS_SEPARATION_SPEED = 5.8;

/** 引爆冲击波参数：淘汰持弹者并把近旁围观骑手剧烈震飞 */
export const BOMB_TAG_BLAST_RADIUS = 4.6;
export const BOMB_TAG_BLAST_PUSH = 11.4;
/** 缩圈炙焰带外侧惩罚：向内炙推 + 引信燃烧加速 1.45× */
export const BOMB_TAG_HAZARD_FUSE_RATE = 1.45;
export const BOMB_TAG_HAZARD_PUSH_ACCEL = 10.5;
/** 常规血量保底比例：普通伤害不致死，仅炙弹引爆淘汰 */
export const BOMB_TAG_NONLETHAL_HP_RATIO = 0.25;
export const BOMB_TAG_REGEN_PER_SEC = 18;

export type BombTagSpawnPoint = {
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly facingY: number;
};

const CX = MAP_WIDTH / 2;
const CY = MAP_HEIGHT / 2;

/** 经典同屏 43.45×20 竞技场 8 骑环形出生点（全员距边墙 ≥3.4 格、距两座战术矮柱 ≥4.8 格） */
export const BOMB_TAG_SPAWN_RING: readonly BombTagSpawnPoint[] = [
  { x: 6.5, y: CY, facingX: 1, facingY: 0 }, // 0: 玩家（西正中）
  { x: 13.0, y: 4.2, facingX: 0.6, facingY: 0.8 }, // 1: 西北
  { x: CX, y: 3.4, facingX: 0, facingY: 1 }, // 2: 正北
  { x: 29.2, y: 5.0, facingX: -0.6, facingY: 0.8 }, // 3: 东北
  { x: MAP_WIDTH - 6.5, y: CY, facingX: -1, facingY: 0 }, // 4: 正东
  { x: MAP_WIDTH - 13.0, y: MAP_HEIGHT - 4.2, facingX: -0.6, facingY: -0.8 }, // 5: 东南
  { x: CX, y: MAP_HEIGHT - 3.4, facingX: 0, facingY: -1 }, // 6: 正南
  { x: MAP_WIDTH - 29.2, y: MAP_HEIGHT - 5.0, facingX: 0.6, facingY: -0.8 }, // 7: 西南
];

/** 每位骑手挂载的炙弹传劫运行时状态（非炙弹模式为 undefined） */
export type BombTagRiderState = {
  holdingBomb: boolean;
  bombId: number;
  fuseRemain: number;
  fuseTotal: number;
  passImmuneRemain: number;
  eliminated: boolean;
  eliminationRank: number;
  passCount: number;
  clutchPassCount: number;
  survivedSec: number;
};

export type BombTagBombSnapshot = {
  id: number;
  holderId: number;
  holderTeam: TeamId;
  holderLabel: string;
  x: number;
  y: number;
  fuseRemain: number;
  fuseTotal: number;
  urgent: boolean;
};

export type BombTagPassFx = {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  clutch: boolean;
  remain: number;
  life: number;
};

export type BombTagBlastFx = {
  id: number;
  x: number;
  y: number;
  radius: number;
  victimTeam: TeamId;
  remain: number;
  life: number;
};

export type BombTagSafeRect = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  active: boolean;
  stage: number;
};

export type BombTagSoundEvent =
  | 'ignite'
  | 'pass'
  | 'clutchPass'
  | 'tick'
  | 'tickUrgent'
  | 'explode';

export type BombTagFloatEvent = {
  x: number;
  y: number;
  text: string;
  color: number;
  scaleMul?: number;
};

export type BombTagKnockoutEvent = {
  victimId: number;
  victimTeam: TeamId;
  victimLabel: string;
  x: number;
  y: number;
  rank: number;
};

export type BombTagBannerEvent = {
  text: string;
  team: TeamId;
};

export type BombTagStanding = {
  team: TeamId;
  ballId: number;
  label: string;
  eliminated: boolean;
  rank: number;
  passCount: number;
  clutchPassCount: number;
  survivedSec: number;
  holdingBomb: boolean;
};

export type BombTagSnapshot = {
  round: number;
  roundPhase: 'grace' | 'ticking';
  graceRemain: number;
  aliveCount: number;
  totalCount: number;
  playerRank: number;
  playerHoldingBomb: boolean;
  playerFuseRemain: number;
  playerFuseTotal: number;
  playerPassImmuneRemain: number;
  playerPassCount: number;
  playerClutchCount: number;
  playerEliminated: boolean;
  minFuseRemain: number;
  bombs: BombTagBombSnapshot[];
  safeRect: BombTagSafeRect;
  passes: BombTagPassFx[];
  blasts: BombTagBlastFx[];
  standings: BombTagStanding[];
};

export type BombTagBotContext = {
  roundPhase: 'grace' | 'ticking';
  bombs: readonly { holderId: number; x: number; y: number; fuseRemain: number }[];
  safeRect: BombTagSafeRect;
};

export type BombTagTickResult = {
  ended: boolean;
  winnerTeam: TeamId | null;
  floats: BombTagFloatEvent[];
  banners: BombTagBannerEvent[];
  knockouts: BombTagKnockoutEvent[];
  sounds: BombTagSoundEvent[];
};

export type BombTagController = {
  reset: (roster: readonly BallBody[]) => void;
  tick: (
    dt: number,
    roster: readonly BallBody[],
    hits: readonly CollisionHit[],
    contactPairs: readonly [number, number][],
    elapsedSec: number,
    opts?: { rookieProtect?: boolean },
  ) => BombTagTickResult;
  snapshot: (roster: readonly BallBody[]) => BombTagSnapshot;
  toBotContext: (roster: readonly BallBody[]) => BombTagBotContext;
  isTeamEliminated: (team: TeamId) => boolean;
  placementOf: (team: TeamId) => number;
  passCountOf: (team: TeamId) => number;
};

export function createBombTagRiderState(): BombTagRiderState {
  return {
    holdingBomb: false,
    bombId: 0,
    fuseRemain: 0,
    fuseTotal: 0,
    passImmuneRemain: 0,
    eliminated: false,
    eliminationRank: 0,
    passCount: 0,
    clutchPassCount: 0,
    survivedSec: 0,
  };
}

export function ensureBombTagState(ball: BallBody): BombTagRiderState {
  if (!ball.bombTag) {
    ball.bombTag = createBombTagRiderState();
  }
  return ball.bombTag;
}

/** 炙弹传劫安全焰环边界：按已淘汰人数平滑向中心收缩，杜绝边角龟缩 */
export function bombTagSafeRectForEliminated(eliminatedCount: number): BombTagSafeRect {
  if (eliminatedCount <= 0) {
    return { minX: 0, maxX: MAP_WIDTH, minY: 0, maxY: MAP_HEIGHT, active: false, stage: 0 };
  }
  if (eliminatedCount <= 2) {
    return {
      minX: 3.6,
      maxX: MAP_WIDTH - 3.6,
      minY: 1.8,
      maxY: MAP_HEIGHT - 1.8,
      active: true,
      stage: 1,
    };
  }
  if (eliminatedCount <= 4) {
    return {
      minX: 7.2,
      maxX: MAP_WIDTH - 7.2,
      minY: 3.3,
      maxY: MAP_HEIGHT - 3.3,
      active: true,
      stage: 2,
    };
  }
  return {
    minX: 10.6,
    maxX: MAP_WIDTH - 10.6,
    minY: 4.6,
    maxY: MAP_HEIGHT - 4.6,
    active: true,
    stage: 3,
  };
}
