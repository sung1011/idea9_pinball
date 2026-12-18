import type { HeroId } from '../heroes/heroIds';
import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from './arenaBounds';
import { openActiveRam, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { BALL_RADIUS } from './constants';
import type { TeamId } from './teamMeta';

export const RALLY_LAPS = 3;
export const RALLY_PLAY_SEC = 150;
export const RALLY_FINISH_GRACE_SEC = 12;
export const RALLY_REVIVE_DELAY_SEC = 3.0;
export const RALLY_REVIVE_SPEED = 5.5;
export const RALLY_MAX_SPEED_CAP = 11.0;

export const RALLY_BUMPER_BOOST_ADD = 2.2;
export const RALLY_BUMPER_BOOST_CAP = 10.5;
export const RALLY_BUMPER_BOOST_SEC = 0.9;
export const RALLY_BUMPER_CD_SEC = 1.0;
export const RALLY_BUMPER_FINE_TUNE_SEC = 0.45;

export const RALLY_PAD_TARGET_SPEED = 10.2;
export const RALLY_PAD_BOOST_SEC = 1.1;

export const RALLY_KILL_HEAL = 45;
export const RALLY_KILL_ULT = 25;
export const RALLY_KILL_SURGE_CAP = 9.8;
export const RALLY_KILL_SURGE_SEC = 2.0;

export const RALLY_DRAFT_MIN_DIST = 2.5;
export const RALLY_DRAFT_MAX_DIST = 8.5;
export const RALLY_DRAFT_COS = Math.cos((22 * Math.PI) / 180);
export const RALLY_DRAFT_CHARGE_SEC = 0.45;
export const RALLY_TACTICAL_DRAFT_CHARGE_SEC = 0.35;
export const RALLY_DRAFT_ADD_SPEED = 1.4;
export const RALLY_DRAFT_CAP = 9.4;
export const RALLY_TACTICAL_DRAFT_CAP = 9.8;

/** 命中排名领先自己的前车时触发的追猎提速（让重装与控场系通过技能干扰直接转化为超车收益） */
export const RALLY_HUNT_BOOST_ADD = 1.0;
export const RALLY_HUNT_BOOST_CAP = 9.4;
export const RALLY_HUNT_BOOST_SEC = 1.0;
export const RALLY_HUNT_BOOST_CD = 2.5;

export const RALLY_GHOST_SAMPLE_SEC = 0.25;
export const RALLY_GHOST_MAX_POINTS = 640;

export function isRallyTacticalHero(hero: HeroId): boolean {
  return (
    hero === 'nail' ||
    hero === 'well' ||
    hero === 'chain' ||
    hero === 'ring' ||
    hero === 'mirror' ||
    hero === 'hook'
  );
}

export const RALLY_PERFECT_START_WINDOW_SEC = 0.6;
export const RALLY_PERFECT_START_COS = Math.cos((20 * Math.PI) / 180);
export const RALLY_PERFECT_START_SPEED = 7.2;
export const RALLY_PERFECT_START_BOOST_SEC = 1.0;

export const RALLY_MIRROR_WALL_BOOST_SPEED = 8.6;
export const RALLY_MIRROR_WALL_BOOST_SEC = 1.2;

export const RALLY_LEADER_CROWN_GAP = 12;
export const RALLY_WRONG_WAY_COS = Math.cos((125 * Math.PI) / 180);
export const RALLY_WRONG_WAY_HOLD_SEC = 0.8;

export type RoundedRectWall = {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly cornerR: number;
};

/** 中央荒原主岛圆角巨岩隔离区（外角 3.4 格宽矮垛可被震锤踏岳凌空切弯，核心区始终阻挡防陷墙） */
export const RALLY_CENTER_ISLAND: RoundedRectWall = {
  minX: 16,
  maxX: 68,
  minY: 14,
  maxY: 34,
  cornerR: 3.0,
};

export const RALLY_CENTER_CORE: RoundedRectWall = {
  minX: 19.4,
  maxX: 64.6,
  minY: 17.4,
  maxY: 30.6,
  cornerR: 2.0,
};

/** 北侧分道矮石墙（上道：顺风快车道；下道：熔岩地裂险径；踏岳可跨越） */
export const RALLY_NORTH_DIVIDER: RoundedRectWall = {
  minX: 34,
  maxX: 54,
  minY: 6.5,
  maxY: 8.5,
  cornerR: 0.9,
};

/** 西侧弯心拒马石墩（S 弯减速器 + 抓钩锚点） */
export const RALLY_WEST_POST = {
  x: 10,
  y: 23,
  radius: 1.4,
} as const;

export type RallyBoostPad = {
  readonly id: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly dirX: number;
  readonly dirY: number;
};

/** 3 处青岚顺风加速带 */
export const RALLY_BOOST_PADS: readonly RallyBoostPad[] = [
  { id: 1, minX: 48, maxX: 58, minY: 38.5, maxY: 42.0, dirX: 1, dirY: 0 },
  { id: 2, minX: 38, maxX: 50, minY: 1.5, maxY: 5.0, dirX: -1, dirY: 0 },
  { id: 3, minX: 16, maxX: 24, minY: 38.0, maxY: 41.5, dirX: 1, dirY: 0 },
];

/** 北下道炙烤泥地与周期性熔岩地裂喷口 */
export const RALLY_MUD_ZONE = {
  minX: 34,
  maxX: 54,
  minY: 8.5,
  maxY: 14.0,
  slowMul: 0.82,
} as const;

export const RALLY_LAVA_VENT = {
  x: 44,
  y: 11.25,
  radius: 2.45,
  cycleSec: 5.5,
  warnSec: 1.2,
  burstVisualSec: 0.45,
  damage: 28,
  slowMul: 0.65,
  slowSec: 0.8,
} as const;

export type RallyCheckpointDef = {
  readonly index: number;
  readonly name: string;
  readonly axis: 'x' | 'y';
  readonly pos: number;
  readonly minSpan: number;
  readonly maxSpan: number;
  /** 沿 axis 轴的合法顺时针穿越方向：+1 为坐标增大方向，-1 为坐标减小方向 */
  readonly crossDir: 1 | -1;
  readonly dirX: number;
  readonly dirY: number;
  readonly respawnX: number;
  readonly respawnY: number;
};

/** 6 道顺时针严格顺序检查点：CP1 → CP2 → CP3 → CP4 → CP5 → CP0 (+1 圈) */
export const RALLY_CHECKPOINTS: readonly RallyCheckpointDef[] = [
  {
    index: 0,
    name: '起终点拱门',
    axis: 'x',
    pos: 34,
    minSpan: 34,
    maxSpan: 46,
    crossDir: 1,
    dirX: 1,
    dirY: 0,
    respawnX: 34,
    respawnY: 40,
  },
  {
    index: 1,
    name: '东南入弯门',
    axis: 'y',
    pos: 34,
    minSpan: 68,
    maxSpan: 84,
    crossDir: -1,
    dirX: 0,
    dirY: -1,
    respawnX: 76,
    respawnY: 34,
  },
  {
    index: 2,
    name: '东北出弯门',
    axis: 'y',
    pos: 14,
    minSpan: 68,
    maxSpan: 84,
    crossDir: -1,
    dirX: -1,
    dirY: 0,
    respawnX: 76,
    respawnY: 14,
  },
  {
    index: 3,
    name: '北岭分岔关',
    axis: 'x',
    pos: 44,
    minSpan: 0,
    maxSpan: 14,
    crossDir: -1,
    dirX: -1,
    dirY: 0,
    respawnX: 44,
    respawnY: 3.5,
  },
  {
    index: 4,
    name: '西北蛇形门',
    axis: 'y',
    pos: 14,
    minSpan: 0,
    maxSpan: 16,
    crossDir: 1,
    dirX: 0,
    dirY: 1,
    respawnX: 8,
    respawnY: 14,
  },
  {
    index: 5,
    name: '西南出弯门',
    axis: 'y',
    pos: 34,
    minSpan: 0,
    maxSpan: 16,
    crossDir: 1,
    dirX: 1,
    dirY: 0,
    respawnX: 8,
    respawnY: 34,
  },
];

/** 2 列 × 4 排错位发车格（玩家红骑默认排第 5 位即下标 4，开局即可体验超车拼枪） */
export const RALLY_START_GRID: ReadonlyArray<{ x: number; y: number }> = [
  { x: 31.0, y: 37.2 },
  { x: 31.0, y: 42.6 },
  { x: 27.6, y: 37.8 },
  { x: 27.6, y: 43.0 },
  { x: 24.2, y: 37.2 },
  { x: 24.2, y: 42.6 },
  { x: 20.8, y: 37.8 },
  { x: 20.8, y: 43.0 },
];

/** 顺时针航点曲线（供竞速 AI 与路段引导） */
export const RALLY_WAYPOINTS_UPPER: ReadonlyArray<{ x: number; y: number; cpGate: number }> = [
  { x: 52, y: 40.2, cpGate: 1 },
  { x: 75, y: 40.0, cpGate: 1 },
  { x: 79, y: 31.5, cpGate: 1 },
  { x: 78.5, y: 23.0, cpGate: 2 },
  { x: 76.5, y: 11.5, cpGate: 2 },
  { x: 68, y: 5.0, cpGate: 3 },
  { x: 52, y: 3.4, cpGate: 3 },
  { x: 38, y: 3.4, cpGate: 3 },
  { x: 20, y: 5.5, cpGate: 4 },
  { x: 8.5, y: 15.8, cpGate: 4 },
  { x: 5.2, y: 23.0, cpGate: 5 },
  { x: 8.5, y: 36.0, cpGate: 5 },
  { x: 20, y: 39.8, cpGate: 0 },
  { x: 38, y: 40.2, cpGate: 0 },
];

export const RALLY_WAYPOINTS_LOWER: ReadonlyArray<{ x: number; y: number; cpGate: number }> = [
  { x: 52, y: 40.2, cpGate: 1 },
  { x: 75, y: 40.0, cpGate: 1 },
  { x: 79, y: 31.5, cpGate: 1 },
  { x: 78.5, y: 23.0, cpGate: 2 },
  { x: 76.5, y: 11.5, cpGate: 2 },
  { x: 64, y: 10.8, cpGate: 3 },
  { x: 50, y: 11.2, cpGate: 3 },
  { x: 36, y: 11.2, cpGate: 3 },
  { x: 20, y: 8.5, cpGate: 4 },
  { x: 8.5, y: 15.8, cpGate: 4 },
  { x: 13.8, y: 23.0, cpGate: 5 },
  { x: 8.5, y: 36.0, cpGate: 5 },
  { x: 20, y: 39.8, cpGate: 0 },
  { x: 38, y: 40.2, cpGate: 0 },
];

export type RallySoundEvent =
  | 'bumper'
  | 'pad'
  | 'lap'
  | 'finalLap'
  | 'finish'
  | 'perfectStart'
  | 'huntBoost';

/** 紧凑量化历史幽灵车轨迹点：[时间×10, x×10, y×10, 朝向角度deg] */
export type RallyGhostPoint = readonly [number, number, number, number];

export type RallyGhostPose = {
  x: number;
  y: number;
  fx: number;
  fy: number;
  active: boolean;
};

export type RallyPersonalRecord = {
  bestFinishSec: number | null;
  bestLapSec: number | null;
  bestHero: HeroId | null;
  bestGhost: readonly RallyGhostPoint[];
};

export type RallyRiderBuff = {
  bumperBoostRemain: number;
  bumperCd: number;
  padBoostRemain: number;
  killSurgeRemain: number;
  startBoostRemain: number;
  mirrorBoostRemain: number;
  huntBoostRemain: number;
  huntBoostCd: number;
  draftTime: number;
  drafting: boolean;
  mudSlow: boolean;
  lavaSlowRemain: number;
  catchupActive: boolean;
  isLeaderCrown: boolean;
};

export type RallyBumperSpark = {
  x: number;
  y: number;
  nx: number;
  ny: number;
  remain: number;
  life: number;
};

export type RallyRiderRaceStatus = {
  ballId: number;
  team: TeamId;
  lap: number;
  nextCpIndex: number;
  lastCpIndex: number;
  passedSteps: number;
  progressScore: number;
  rank: number;
  finished: boolean;
  finishSec: number;
  kills: number;
  drafting: boolean;
  catchupActive: boolean;
  isLeaderCrown: boolean;
};

export type RallyLavaSnapshot = {
  x: number;
  y: number;
  radius: number;
  phase: 'idle' | 'warn' | 'burst';
  remain: number;
  total: number;
};

export type RallyFieldSnapshot = {
  totalLaps: number;
  finishedCount: number;
  graceRemain: number;
  graceActive: boolean;
  lava: RallyLavaSnapshot;
  riders: readonly RallyRiderRaceStatus[];
  bumperSparks: readonly RallyBumperSpark[];
  playerLap: number;
  playerRank: number;
  playerNextCpIndex: number;
  playerWrongWay: boolean;
  playerDrafting: boolean;
  playerCatchup: boolean;
  playerPerfectStartReady: boolean;
  playerLapSec: number;
  playerBestLapSec: number | null;
  playerFinishSec: number | null;
  ghostPose: RallyGhostPose | null;
  leaderTeam?: TeamId;
};

export type RallyFloatTag = {
  x: number;
  y: number;
  text: string;
  color: number;
  scaleMul?: number;
};

export type IronRallyController = {
  reset: (roster: readonly BallBody[]) => void;
  tickCountdown: (dt: number, countdownRemain: number, player: BallBody | null) => void;
  onRaceStart: (roster: readonly BallBody[], player: BallBody | null) => RallyFloatTag[];
  applyPostCombatHits: (
    hits: readonly CollisionHit[],
    roster: readonly BallBody[],
    playerId: number,
  ) => RallyFloatTag[];
  tick: (
    dt: number,
    elapsedSec: number,
    roster: readonly BallBody[],
    playerId: number,
  ) => {
    hits: CollisionHit[];
    floats: RallyFloatTag[];
    toast: string | null;
    finishedWinner: TeamId | null;
    finishReason: string;
  };
  handleKnockout: (
    victim: BallBody,
    killer: BallBody | null,
  ) => {
    respawnX: number;
    respawnY: number;
    faceX: number;
    faceY: number;
    delaySec: number;
    killerHealed: number;
  };
  onRespawned: (ball: BallBody) => void;
  setBestGhost: (ghost: readonly RallyGhostPoint[] | null) => void;
  takeSoundEvents: () => RallySoundEvent[];
  getPlayerRunTelemetry: () => {
    finishSec: number | null;
    bestLapSec: number | null;
    ghost: RallyGhostPoint[];
  };
  snapshot: (roster: readonly BallBody[], playerId: number, elapsedSec?: number) => RallyFieldSnapshot;
  rankOf: (team: TeamId) => number;
  riderStatusOf: (team: TeamId) => RallyRiderRaceStatus | undefined;
  leaderTeam: () => TeamId | undefined;
};

const bumperSparksGlobal: RallyBumperSpark[] = [];
const bumperAudioBallIdsGlobal: number[] = [];

export function clearRallyBumperSparks(): void {
  bumperSparksGlobal.length = 0;
  bumperAudioBallIdsGlobal.length = 0;
}

export function takeRallyBumperAudioBallIds(): number[] {
  if (bumperAudioBallIdsGlobal.length === 0) {
    return [];
  }
  const out = bumperAudioBallIdsGlobal.slice();
  bumperAudioBallIdsGlobal.length = 0;
  return out;
}

export function tickRallyBumperSparks(step: number): void {
  for (let i = bumperSparksGlobal.length - 1; i >= 0; i -= 1) {
    bumperSparksGlobal[i]!.remain -= step;
    if (bumperSparksGlobal[i]!.remain <= 0) {
      bumperSparksGlobal.splice(i, 1);
    }
  }
}

export function snapshotRallyBumperSparks(): RallyBumperSpark[] {
  return bumperSparksGlobal.map((s) => ({ ...s }));
}

export function createRallyRiderBuff(): RallyRiderBuff {
  return {
    bumperBoostRemain: 0,
    bumperCd: 0,
    padBoostRemain: 0,
    killSurgeRemain: 0,
    startBoostRemain: 0,
    mirrorBoostRemain: 0,
    huntBoostRemain: 0,
    huntBoostCd: 0,
    draftTime: 0,
    drafting: false,
    mudSlow: false,
    lavaSlowRemain: 0,
    catchupActive: false,
    isLeaderCrown: false,
  };
}

export function ensureRallyBuff(ball: BallBody): RallyRiderBuff {
  if (!ball.rallyBuff) {
    ball.rallyBuff = createRallyRiderBuff();
  }
  return ball.rallyBuff;
}

/** 竞速模式移速上限修正（统一受 11.0 封顶保护，防风镰风轨与加速带无限叠加）。 */
export function rallyAdjustedSpeedCap(ball: Pick<BallBody, 'rallyBuff' | 'hero' | 'armorRemain'>, baseCap: number): number {
  const rb = ball.rallyBuff;
  if (!rb) {
    return baseCap;
  }
  let cap = baseCap;
  if (rb.drafting) {
    const draftCap = isRallyTacticalHero(ball.hero) ? RALLY_TACTICAL_DRAFT_CAP : RALLY_DRAFT_CAP;
    cap = Math.max(cap, draftCap);
  }
  if (rb.huntBoostRemain > 0) {
    cap = Math.max(cap, RALLY_HUNT_BOOST_CAP);
  }
  if (rb.mirrorBoostRemain > 0) {
    cap = Math.max(cap, RALLY_MIRROR_WALL_BOOST_SPEED);
  }
  if (rb.startBoostRemain > 0) {
    cap = Math.max(cap, 9.0);
  }
  if (rb.killSurgeRemain > 0) {
    cap = Math.max(cap, RALLY_KILL_SURGE_CAP);
  }
  if (rb.padBoostRemain > 0) {
    cap = Math.max(cap, RALLY_PAD_TARGET_SPEED);
  }
  if (rb.bumperBoostRemain > 0) {
    cap = Math.max(cap, RALLY_BUMPER_BOOST_CAP);
  }
  const nailImmune = ball.hero === 'nail' && ball.armorRemain > 0;
  if (!nailImmune) {
    if (rb.lavaSlowRemain > 0) {
      cap *= RALLY_LAVA_VENT.slowMul;
    } else if (rb.mudSlow) {
      cap *= RALLY_MUD_ZONE.slowMul;
    }
  }
  return Math.min(RALLY_MAX_SPEED_CAP, cap);
}

export function rallySkillCdRateMul(ball: Pick<BallBody, 'rallyBuff'>): number {
  return ball.rallyBuff?.catchupActive ? 1.15 : 1;
}

export function rallyUltChargeMul(ball: Pick<BallBody, 'rallyBuff'>): number {
  return ball.rallyBuff?.catchupActive ? 1.35 : 1;
}

/** 判断某次外墙碰撞是否落在金铆弹射弯道护墙区域（东西弯外墙及四角切弯区）。 */
export function isRallyBumperWallHit(x: number, y: number, nx: number, ny: number): boolean {
  if (Math.abs(nx) >= 0.7 && y >= 8 && y <= 38) {
    return true;
  }
  const nearLeft = x <= 14;
  const nearRight = x >= LARGE_MAP_WIDTH - 14;
  const nearTop = y <= 12;
  const nearBottom = y >= LARGE_MAP_HEIGHT - 12;
  if ((nearLeft || nearRight) && (nearTop || nearBottom) && (Math.abs(nx) > 0.2 || Math.abs(ny) > 0.2)) {
    return true;
  }
  return false;
}

/** 撞击金铆弹射弯道护墙：保冲势、0.95 弹性反射、0.45s 强拧窗、+2.2 弹射提速。 */
export function applyRallyBumperBounce(ball: BallBody, nx: number, ny: number): boolean {
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn >= 0) {
    return false;
  }
  const tx = ball.vx - vn * nx;
  const ty = ball.vy - vn * ny;
  const rest = 0.95;
  ball.vx = tx * 0.98 - rest * vn * nx;
  ball.vy = ty * 0.98 - rest * vn * ny;
  ball.fineTuneRemain = Math.max(ball.fineTuneRemain, RALLY_BUMPER_FINE_TUNE_SEC);
  ball.wallReboundReady = true;

  const rb = ensureRallyBuff(ball);
  const spd = Math.hypot(ball.vx, ball.vy);
  if (rb.bumperCd <= 0 && spd >= 3.0) {
    rb.bumperCd = RALLY_BUMPER_CD_SEC;
    rb.bumperBoostRemain = RALLY_BUMPER_BOOST_SEC;
    const boosted = Math.min(RALLY_BUMPER_BOOST_CAP, spd + RALLY_BUMPER_BOOST_ADD);
    if (spd > 1e-5) {
      const s = boosted / spd;
      ball.vx *= s;
      ball.vy *= s;
    }
    ball.allowOverCap = true;
    openActiveRam(ball);
    bumperAudioBallIdsGlobal.push(ball.id);
    bumperSparksGlobal.push({
      x: ball.x - nx * (ball.radius || BALL_RADIUS),
      y: ball.y - ny * (ball.radius || BALL_RADIUS),
      nx,
      ny,
      remain: 0.36,
      life: 0.36,
    });
  }
  return true;
}

/** 实心圆角矩形外部碰撞推离（供中央荒原主岛与北侧分道矮石墙使用）。 */
export function resolveRoundedRectObstacle(
  ball: BallBody,
  rect: RoundedRectWall,
  bounceFn: (b: BallBody, nx: number, ny: number) => boolean,
): boolean {
  const r = ball.radius || BALL_RADIUS;
  const cr = rect.cornerR;
  const innerMinX = rect.minX + cr;
  const innerMaxX = rect.maxX - cr;
  const innerMinY = rect.minY + cr;
  const innerMaxY = rect.maxY - cr;

  const cx = Math.max(innerMinX, Math.min(innerMaxX, ball.x));
  const cy = Math.max(innerMinY, Math.min(innerMaxY, ball.y));
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  const dist = Math.hypot(dx, dy);
  const minDist = r + cr;

  if (dist >= minDist) {
    return false;
  }

  let nx: number;
  let ny: number;
  if (dist < 1e-6) {
    const dLeft = ball.x - rect.minX;
    const dRight = rect.maxX - ball.x;
    const dTop = ball.y - rect.minY;
    const dBottom = rect.maxY - ball.y;
    const m = Math.min(dLeft, dRight, dTop, dBottom);
    if (m === dLeft) {
      ball.x = rect.minX - r;
      nx = -1;
      ny = 0;
    } else if (m === dRight) {
      ball.x = rect.maxX + r;
      nx = 1;
      ny = 0;
    } else if (m === dTop) {
      ball.y = rect.minY - r;
      nx = 0;
      ny = -1;
    } else {
      ball.y = rect.maxY + r;
      nx = 0;
      ny = 1;
    }
  } else {
    nx = dx / dist;
    ny = dy / dist;
    ball.x = cx + nx * minDist;
    ball.y = cy + ny * minDist;
  }
  bounceFn(ball, nx, ny);
  return true;
}

/** 根据赛道几何坐标返回当前推荐顺时针前进单位方向（用于逆行判定与发车辅助）。 */
export function rallyForwardDirAt(x: number, y: number): { x: number; y: number } {
  if (y >= 34 && x < 68) {
    return { x: 1, y: 0 };
  }
  if (x >= 68 && y > 14) {
    return { x: 0, y: -1 };
  }
  if (y <= 14 && x > 16) {
    return { x: -1, y: 0 };
  }
  if (x <= 16 && y < 34) {
    return { x: 0, y: 1 };
  }
  return { x: 1, y: 0 };
}
