import type { HeroId } from '../heroes/heroIds';
import type { BallBody } from './ballBody';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import type { RallyGhostPoint, RallyGhostPose } from './ironRallyShared';
import type { TeamId } from './teamMeta';

export const PINBALL_PLAY_SEC = 90;
export const PINBALL_MAX_TIME_SEC = 135;
export const PINBALL_BANK_CLEAR_TIME_BONUS = 4;

export const PINBALL_COMBO_WINDOW_SEC = 3.2;
export const PINBALL_FEVER_COMBO_WINDOW_SEC = 5.0;
export const PINBALL_FEVER_DURATION_SEC = 10.0;
export const PINBALL_FEVER_CHARGE_MAX = 100;

export const PINBALL_SPEED_CAP = 11.2;
export const PINBALL_BUMPER_MIN_BOUNCE_SPEED = 6.8;
export const PINBALL_FEVER_MIN_BOUNCE_SPEED = 8.2;
export const PINBALL_BUMPER_BOOST_ADD = 2.0;
export const PINBALL_RAMP_TARGET_SPEED = 10.5;
export const PINBALL_FINE_TUNE_SEC = 0.4;
export const PINBALL_SAME_BUMPER_ICD = 0.45;

export const PINBALL_BUMPER_RADIUS = 1.15;
export const PINBALL_TARGET_RADIUS = 0.62;
export const PINBALL_SHRINE_RADIUS = 2.0;
export const PINBALL_MULTIBALL_RADIUS = 0.62;
export const PINBALL_ORB_RADIUS = 0.48;

export const PINBALL_TEAM_IDS: readonly TeamId[] = ['red', 'blue', 'gold', 'jade'];

/** 4 骑对称发车位（避开全部 3 套每日台面的金钟、翻牌靶、坡道与中央圣箱） */
export const PINBALL_SPAWNS: ReadonlyArray<{
  readonly team: TeamId;
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly facingY: number;
}> = [
  { team: 'red', x: 6.4, y: MAP_HEIGHT * 0.5, facingX: 1, facingY: 0 },
  { team: 'blue', x: 18.6, y: 5.4, facingX: 0.5, facingY: 0.86 },
  { team: 'gold', x: 24.8, y: MAP_HEIGHT - 5.4, facingX: -0.5, facingY: -0.86 },
  { team: 'jade', x: MAP_WIDTH - 5.05, y: MAP_HEIGHT * 0.5, facingX: -1, facingY: 0 },
];

export const PINBALL_SPAWN = {
  x: PINBALL_SPAWNS[0]!.x,
  y: PINBALL_SPAWNS[0]!.y,
  facingX: PINBALL_SPAWNS[0]!.facingX,
  facingY: PINBALL_SPAWNS[0]!.facingY,
} as const;

/** 娱乐互坑击破参数：3 秒极速返场 + 撞飞掠分 + Fever 充能 + 回血充能 */
export const PINBALL_REVIVE_DELAY_SEC = 3.0;
export const PINBALL_KILL_BONUS_SCORE = 400;
export const PINBALL_KILL_FEVER_BONUS = 18;
export const PINBALL_KILL_HEAL = 60;
export const PINBALL_KILL_ULT = 20;

export const PINBALL_GHOST_SAMPLE_SEC = 0.25;
export const PINBALL_GHOST_MAX_POINTS = 560;

export type PinballGrade = 'S+' | 'S' | 'A' | 'B' | 'C';

export function pinballGradeForScore(score: number): PinballGrade {
  if (score >= 25000) {
    return 'S+';
  }
  if (score >= 16000) {
    return 'S';
  }
  if (score >= 10000) {
    return 'A';
  }
  if (score >= 5500) {
    return 'B';
  }
  return 'C';
}

export function pinballMultiplierForCombo(combo: number): number {
  if (combo >= 35) {
    return 5;
  }
  if (combo >= 22) {
    return 4;
  }
  if (combo >= 12) {
    return 3;
  }
  if (combo >= 5) {
    return 2;
  }
  return 1;
}

export function pinballDailySeedKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function pinballLayoutIndexForSeed(seed: string): 0 | 1 | 2 {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 3) as 0 | 1 | 2;
}

export type PinballLayoutDef = {
  readonly index: 0 | 1 | 2;
  readonly name: string;
  readonly bumpers: ReadonlyArray<{ x: number; y: number }>;
  readonly banks: ReadonlyArray<{
    readonly name: string;
    readonly targets: ReadonlyArray<{ x: number; y: number; nx: number; ny: number }>;
  }>;
  readonly ramps: ReadonlyArray<{
    readonly id: number;
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
    readonly halfWidth: number;
  }>;
  readonly shrine: { readonly x: number; readonly y: number };
};

const CX = MAP_WIDTH * 0.5;
const CY = MAP_HEIGHT * 0.5;

export const PINBALL_LAYOUTS: readonly [PinballLayoutDef, PinballLayoutDef, PinballLayoutDef] = [
  {
    index: 0,
    name: '梅花圣殿',
    bumpers: [
      { x: 14.2, y: 5.2 },
      { x: 29.2, y: 5.2 },
      { x: 14.2, y: 14.8 },
      { x: 29.2, y: 14.8 },
      { x: 35.2, y: 10.0 },
    ],
    banks: [
      {
        name: '北翼圣徽',
        targets: [
          { x: CX - 1.85, y: 2.0, nx: 0, ny: 1 },
          { x: CX, y: 2.0, nx: 0, ny: 1 },
          { x: CX + 1.85, y: 2.0, nx: 0, ny: 1 },
        ],
      },
      {
        name: '南翼圣徽',
        targets: [
          { x: CX - 1.85, y: MAP_HEIGHT - 2.0, nx: 0, ny: -1 },
          { x: CX, y: MAP_HEIGHT - 2.0, nx: 0, ny: -1 },
          { x: CX + 1.85, y: MAP_HEIGHT - 2.0, nx: 0, ny: -1 },
        ],
      },
      {
        name: '东廊圣徽',
        targets: [
          { x: MAP_WIDTH - 2.1, y: CY - 1.9, nx: -1, ny: 0 },
          { x: MAP_WIDTH - 2.1, y: CY, nx: -1, ny: 0 },
          { x: MAP_WIDTH - 2.1, y: CY + 1.9, nx: -1, ny: 0 },
        ],
      },
    ],
    ramps: [
      { id: 0, x0: 5.4, y0: 15.2, x1: 9.6, y1: 4.8, halfWidth: 1.25 },
      { id: 1, x0: 36.6, y0: 4.4, x1: 38.0, y1: 15.6, halfWidth: 1.25 },
    ],
    shrine: { x: CX, y: CY },
  },
  {
    index: 1,
    name: '双漏斗殿堂',
    bumpers: [
      { x: 13.0, y: 5.8 },
      { x: 16.8, y: 13.8 },
      { x: 26.6, y: 6.2 },
      { x: 30.4, y: 14.2 },
      { x: 36.0, y: 7.2 },
    ],
    banks: [
      {
        name: '北冠圣徽',
        targets: [
          { x: CX - 1.85, y: 2.0, nx: 0, ny: 1 },
          { x: CX, y: 2.0, nx: 0, ny: 1 },
          { x: CX + 1.85, y: 2.0, nx: 0, ny: 1 },
        ],
      },
      {
        name: '西南圣徽',
        targets: [
          { x: 9.6, y: MAP_HEIGHT - 2.0, nx: 0, ny: -1 },
          { x: 11.4, y: MAP_HEIGHT - 2.0, nx: 0, ny: -1 },
          { x: 13.2, y: MAP_HEIGHT - 2.0, nx: 0, ny: -1 },
        ],
      },
      {
        name: '东南圣徽',
        targets: [
          { x: 30.2, y: MAP_HEIGHT - 2.0, nx: 0, ny: -1 },
          { x: 32.0, y: MAP_HEIGHT - 2.0, nx: 0, ny: -1 },
          { x: 33.8, y: MAP_HEIGHT - 2.0, nx: 0, ny: -1 },
        ],
      },
    ],
    ramps: [
      { id: 0, x0: 5.4, y0: 4.2, x1: 14.0, y1: 2.8, halfWidth: 1.25 },
      { id: 1, x0: 38.2, y0: 15.4, x1: 29.6, y1: 16.8, halfWidth: 1.25 },
    ],
    shrine: { x: CX, y: CY },
  },
  {
    index: 2,
    name: '圣十字辉台',
    bumpers: [
      { x: 13.8, y: 10.0 },
      { x: 29.6, y: 10.0 },
      { x: CX, y: 4.4 },
      { x: CX, y: 15.6 },
      { x: 35.8, y: 14.2 },
    ],
    banks: [
      {
        name: '西北圣徽',
        targets: [
          { x: 10.2, y: 2.0, nx: 0, ny: 1 },
          { x: 12.0, y: 2.0, nx: 0, ny: 1 },
          { x: 13.8, y: 2.0, nx: 0, ny: 1 },
        ],
      },
      {
        name: '东北圣徽',
        targets: [
          { x: 29.6, y: 2.0, nx: 0, ny: 1 },
          { x: 31.4, y: 2.0, nx: 0, ny: 1 },
          { x: 33.2, y: 2.0, nx: 0, ny: 1 },
        ],
      },
      {
        name: '西廊圣徽',
        targets: [
          { x: 2.2, y: CY - 1.9, nx: 1, ny: 0 },
          { x: 2.2, y: CY, nx: 1, ny: 0 },
          { x: 2.2, y: CY + 1.9, nx: 1, ny: 0 },
        ],
      },
    ],
    ramps: [
      { id: 0, x0: 7.4, y0: 16.6, x1: 17.4, y1: 17.2, halfWidth: 1.25 },
      { id: 1, x0: 36.2, y0: 4.8, x1: 27.2, y1: 3.4, halfWidth: 1.25 },
    ],
    shrine: { x: CX, y: CY },
  },
];

export type PinballRiderBuff = {
  bumperBoostRemain: number;
  rampBoostRemain: number;
  feverActive: boolean;
  skillSurgeRemain: number;
  heavyBonus: boolean;
};

export function createPinballRiderBuff(heavyBonus = false): PinballRiderBuff {
  return {
    bumperBoostRemain: 0,
    rampBoostRemain: 0,
    feverActive: false,
    skillSurgeRemain: 0,
    heavyBonus,
  };
}

export function pinballAdjustedSpeedCap(
  ball: Pick<BallBody, 'pinballBuff'>,
  baseCap: number,
): number {
  const pb = ball.pinballBuff;
  if (!pb) {
    return baseCap;
  }
  let cap = baseCap;
  if (pb.feverActive) {
    cap = Math.max(cap, 9.8);
  }
  if (pb.skillSurgeRemain > 0) {
    cap = Math.max(cap, 10.2);
  }
  if (pb.bumperBoostRemain > 0) {
    cap = Math.max(cap, 10.4);
  }
  if (pb.rampBoostRemain > 0) {
    cap = Math.max(cap, PINBALL_RAMP_TARGET_SPEED);
  }
  return Math.min(PINBALL_SPEED_CAP, cap);
}

export type PinballBumperSnap = {
  id: number;
  x: number;
  y: number;
  radius: number;
  isLead: boolean;
  hitFlash: number;
  hitCount: number;
};

export type PinballDropTargetSnap = {
  id: number;
  bankIndex: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
  down: boolean;
  gilded: boolean;
  flash: number;
};

export type PinballRampOrbSnap = {
  x: number;
  y: number;
  taken: boolean;
};

export type PinballRampSnap = {
  id: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  halfWidth: number;
  dirX: number;
  dirY: number;
  activeFlash: number;
  orbs: readonly PinballRampOrbSnap[];
};

export type PinballShrineSnap = {
  x: number;
  y: number;
  radius: number;
  active: boolean;
  remain: number;
  total: number;
  hits: number;
  hitsNeeded: number;
  chargeRatio: number;
  flash: number;
};

export type PinballCoinOrbSnap = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  remain: number;
  kind: 'coin' | 'star';
};

export type PinballMultiballSnap = {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  spin: number;
  trail: readonly { x: number; y: number }[];
};

export type PinballSparkSnap = {
  x: number;
  y: number;
  color: number;
  radius: number;
  remain: number;
  life: number;
};

export type PinballFloatTag = {
  x: number;
  y: number;
  text: string;
  color: number;
  scaleMul?: number;
};

export type PinballSoundEvent =
  | { kind: 'bumper'; combo: number; lead: boolean }
  | { kind: 'target' }
  | { kind: 'bankClear' }
  | { kind: 'ramp'; crossLoop: boolean }
  | { kind: 'orb' }
  | { kind: 'shrineHit' }
  | { kind: 'jackpot' }
  | { kind: 'feverStart' }
  | { kind: 'wallRivet' };

export type PinballPersonalRecord = {
  bestScore: number;
  bestCombo: number;
  bestGrade: PinballGrade | null;
  bestHero: HeroId | null;
  bestGhost: readonly RallyGhostPoint[];
  dailySeed: string;
  dailyBestScore: number;
  plays: number;
};

export type PinballRiderStatus = {
  ballId: number;
  team: TeamId;
  label: string;
  hero: HeroId;
  score: number;
  combo: number;
  maxCombo: number;
  kills: number;
  rank: number;
  isPlayer: boolean;
};

export type PinballBotContext = {
  bumpers: ReadonlyArray<{ x: number; y: number; isLead: boolean }>;
  targets: ReadonlyArray<{ x: number; y: number; down: boolean; gilded: boolean }>;
  ramps: ReadonlyArray<{ x0: number; y0: number; dirX: number; dirY: number }>;
  shrine: { x: number; y: number; active: boolean };
  orbs: ReadonlyArray<{ x: number; y: number }>;
};

export type PinballSnapshot = {
  score: number;
  combo: number;
  maxCombo: number;
  comboRemain: number;
  comboWindow: number;
  multiplier: number;
  feverCharge: number;
  feverActive: boolean;
  feverRemain: number;
  feverTotal: number;
  feverCount: number;
  bankClears: number;
  jackpots: number;
  crossLoops: number;
  timeBonusSec: number;
  grade: PinballGrade;
  playerRank: number;
  leaderTeam?: TeamId;
  riders: readonly PinballRiderStatus[];
  seedKey: string;
  layoutIndex: 0 | 1 | 2;
  layoutName: string;
  bumpers: readonly PinballBumperSnap[];
  targets: readonly PinballDropTargetSnap[];
  ramps: readonly PinballRampSnap[];
  shrine: PinballShrineSnap;
  orbs: readonly PinballCoinOrbSnap[];
  multiball: PinballMultiballSnap;
  sparks: readonly PinballSparkSnap[];
  ghostPose: RallyGhostPose | null;
};

export type RoyalPinballController = {
  reset: (roster: readonly BallBody[], opts?: { seedKey?: string }) => void;
  setBestGhost: (ghost: readonly RallyGhostPoint[] | null) => void;
  tick: (
    dt: number,
    elapsedSec: number,
    roster: readonly BallBody[],
    wallHitIds: readonly number[],
  ) => {
    floats: PinballFloatTag[];
    toast: string | null;
    extraTimeSec: number;
  };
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
    floats: PinballFloatTag[];
  };
  toBotContext: () => PinballBotContext;
  takeSoundEvents: () => PinballSoundEvent[];
  getPlayerRunTelemetry: () => {
    score: number;
    rank: number;
    maxCombo: number;
    grade: PinballGrade;
    bankClears: number;
    jackpots: number;
    feverCount: number;
    seedKey: string;
    ghost: RallyGhostPoint[];
  };
  snapshot: (elapsedSec?: number, roster?: readonly BallBody[]) => PinballSnapshot;
};
