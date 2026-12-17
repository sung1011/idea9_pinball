import type { HeroId } from '../heroes/heroIds';
import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from './arenaBounds';
import { openActiveRam, openFineTune, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { BALL_RADIUS, SPEED_CAP } from './constants';
import { applyHpLoss } from './hpLoss';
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

const bumperSparksGlobal: RallyBumperSpark[] = [];
const bumperAudioBallIdsGlobal: number[] = [];

export function clearRallyBumperSparks(): void {
  bumperSparksGlobal.length = 0;
  bumperAudioBallIdsGlobal.length = 0;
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
    const draftAdd = isRallyTacticalHero(ball.hero) ? RALLY_DRAFT_ADD_SPEED + 0.4 : RALLY_DRAFT_ADD_SPEED;
    cap = Math.max(cap, Math.min(draftCap, baseCap + draftAdd));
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
  // 东弯 / 西弯外墙主体
  if (Math.abs(nx) >= 0.7 && y >= 8 && y <= 38) {
    return true;
  }
  // 四角弯道斜切弹板区域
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
    // 若球心落入内部核心矩形，按最近外边推出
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

function pointCrossedCheckpoint(
  cp: RallyCheckpointDef,
  prevX: number,
  prevY: number,
  curX: number,
  curY: number,
): boolean {
  const pad = 1.6;
  if (cp.axis === 'x') {
    const inSpan =
      (curY >= cp.minSpan - pad && curY <= cp.maxSpan + pad) ||
      (prevY >= cp.minSpan - pad && prevY <= cp.maxSpan + pad);
    if (!inSpan) {
      return false;
    }
    if (cp.crossDir > 0) {
      return prevX < cp.pos && curX >= cp.pos;
    }
    return prevX > cp.pos && curX <= cp.pos;
  }
  const inSpan =
    (curX >= cp.minSpan - pad && curX <= cp.maxSpan + pad) ||
    (prevX >= cp.minSpan - pad && prevX <= cp.maxSpan + pad);
  if (!inSpan) {
    return false;
  }
  if (cp.crossDir > 0) {
    return prevY < cp.pos && curY >= cp.pos;
  }
  return prevY > cp.pos && curY <= cp.pos;
}

function distToCheckpoint(cp: RallyCheckpointDef, x: number, y: number): number {
  if (cp.axis === 'x') {
    const cy = Math.max(cp.minSpan, Math.min(cp.maxSpan, y));
    return Math.hypot(x - cp.pos, y - cy);
  }
  const cx = Math.max(cp.minSpan, Math.min(cp.maxSpan, x));
  return Math.hypot(x - cx, y - cp.pos);
}

type RiderRaceInternal = {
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
  prevX: number;
  prevY: number;
  wrongWayHold: number;
  wrongWay: boolean;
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

function interpolateGhostPose(
  ghost: readonly RallyGhostPoint[],
  elapsedSec: number,
): RallyGhostPose | null {
  if (ghost.length < 2 || elapsedSec <= 0) {
    return null;
  }
  const t10 = elapsedSec * 10;
  const first = ghost[0]!;
  const last = ghost[ghost.length - 1]!;
  if (t10 >= last[0]) {
    const rad = (last[3] * Math.PI) / 180;
    return { x: last[1] / 10, y: last[2] / 10, fx: Math.cos(rad), fy: Math.sin(rad), active: false };
  }
  if (t10 <= first[0]) {
    const rad = (first[3] * Math.PI) / 180;
    return { x: first[1] / 10, y: first[2] / 10, fx: Math.cos(rad), fy: Math.sin(rad), active: true };
  }
  let lo = 0;
  let hi = ghost.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (ghost[mid]![0] <= t10) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const a = ghost[lo]!;
  const b = ghost[hi]!;
  const span = Math.max(0.001, b[0] - a[0]);
  const f = Math.max(0, Math.min(1, (t10 - a[0]) / span));
  const x = (a[1] + (b[1] - a[1]) * f) / 10;
  const y = (a[2] + (b[2] - a[2]) * f) / 10;
  let dAng = b[3] - a[3];
  while (dAng > 180) dAng -= 360;
  while (dAng < -180) dAng += 360;
  const rad = ((a[3] + dAng * f) * Math.PI) / 180;
  return { x, y, fx: Math.cos(rad), fy: Math.sin(rad), active: true };
}

export function createIronRallyController(): IronRallyController {
  let riders = new Map<number, RiderRaceInternal>();
  let riderByTeam = new Map<TeamId, RiderRaceInternal>();
  let finishedCount = 0;
  let graceActive = false;
  let graceRemain = 0;
  let lavaClock = 0;
  let lavaBurstVisual = 0;
  let lavaBurstDoneInCycle = false;
  let perfectStartArmed = false;
  let playerLapStartSec = 0;
  let playerBestLapSec: number | null = null;
  let playerLastElapsedSec = 0;
  let ghostSampleAcc = 0;
  let recordedGhost: RallyGhostPoint[] = [];
  let bestGhost: readonly RallyGhostPoint[] = [];
  const pendingSounds: RallySoundEvent[] = [];

  const reset = (roster: readonly BallBody[]): void => {
    clearRallyBumperSparks();
    riders = new Map();
    riderByTeam = new Map();
    finishedCount = 0;
    graceActive = false;
    graceRemain = 0;
    lavaClock = 0;
    lavaBurstVisual = 0;
    lavaBurstDoneInCycle = false;
    perfectStartArmed = false;
    playerLapStartSec = 0;
    playerBestLapSec = null;
    playerLastElapsedSec = 0;
    ghostSampleAcc = 0;
    recordedGhost = [];
    pendingSounds.length = 0;

    for (const ball of roster) {
      ball.rallyBuff = createRallyRiderBuff();
      if (!ball.team) {
        continue;
      }
      const rec: RiderRaceInternal = {
        ballId: ball.id,
        team: ball.team,
        lap: 1,
        nextCpIndex: 1,
        lastCpIndex: 0,
        passedSteps: 0,
        progressScore: 0,
        rank: ball.teamSlot,
        finished: false,
        finishSec: 0,
        kills: 0,
        prevX: ball.x,
        prevY: ball.y,
        wrongWayHold: 0,
        wrongWay: false,
      };
      riders.set(ball.id, rec);
      riderByTeam.set(ball.team, rec);
    }
    updateRankings(roster);
  };

  const updateRankings = (roster: readonly BallBody[]): void => {
    const byId = new Map<number, BallBody>(roster.map((b) => [b.id, b]));
    const list = [...riders.values()];
    for (const rec of list) {
      const ball = byId.get(rec.ballId);
      if (rec.finished) {
        rec.progressScore = RALLY_LAPS * RALLY_CHECKPOINTS.length * 100 + (1000 - rec.finishSec);
      } else if (ball) {
        const nextCp = RALLY_CHECKPOINTS[rec.nextCpIndex] ?? RALLY_CHECKPOINTS[0];
        const dist = distToCheckpoint(nextCp, ball.x, ball.y);
        rec.progressScore = rec.passedSteps * 100 + Math.max(0, 60 - dist);
      }
    }
    list.sort((a, b) => {
      if (a.finished !== b.finished) {
        return a.finished ? -1 : 1;
      }
      if (a.finished && b.finished && a.finishSec !== b.finishSec) {
        return a.finishSec - b.finishSec;
      }
      if (b.progressScore !== a.progressScore) {
        return b.progressScore - a.progressScore;
      }
      if (b.kills !== a.kills) {
        return b.kills - a.kills;
      }
      return a.team === 'red' ? -1 : b.team === 'red' ? 1 : 0;
    });

    const leadGap =
      list.length >= 2 && !list[0].finished
        ? list[0].progressScore - list[1].progressScore
        : 0;

    list.forEach((rec, idx) => {
      rec.rank = idx + 1;
      const ball = byId.get(rec.ballId);
      if (ball?.rallyBuff) {
        ball.rallyBuff.catchupActive = !rec.finished && rec.rank >= 5;
        ball.rallyBuff.isLeaderCrown = !rec.finished && rec.rank === 1 && leadGap >= RALLY_LEADER_CROWN_GAP;
      }
    });
  };

  const tickCountdown = (_dt: number, countdownRemain: number, player: BallBody | null): void => {
    if (!player || countdownRemain > RALLY_PERFECT_START_WINDOW_SEC || countdownRemain < 0) {
      perfectStartArmed = false;
      return;
    }
    const ax = player.hasAim ? player.aimX : player.facingX;
    const ay = player.hasAim ? player.aimY : player.facingY;
    const len = Math.hypot(ax, ay);
    perfectStartArmed = len > 1e-5 && ax / len >= RALLY_PERFECT_START_COS;
  };

  const pushGhostSample = (ball: BallBody, elapsedSec: number): void => {
    if (recordedGhost.length >= RALLY_GHOST_MAX_POINTS) {
      return;
    }
    const angDeg = Math.round((Math.atan2(ball.facingY, ball.facingX) * 180) / Math.PI);
    recordedGhost.push([
      Math.round(elapsedSec * 10),
      Math.round(ball.x * 10),
      Math.round(ball.y * 10),
      angDeg,
    ]);
  };

  const onRaceStart = (roster: readonly BallBody[], player: BallBody | null): RallyFloatTag[] => {
    const floats: RallyFloatTag[] = [];
    for (const ball of roster) {
      const rec = riders.get(ball.id);
      if (rec) {
        rec.prevX = ball.x;
        rec.prevY = ball.y;
      }
    }
    if (player && player.inPlay) {
      recordedGhost = [];
      pushGhostSample(player, 0);
    }
    if (player && player.inPlay && perfectStartArmed) {
      const rb = ensureRallyBuff(player);
      rb.startBoostRemain = RALLY_PERFECT_START_BOOST_SEC;
      player.vx = RALLY_PERFECT_START_SPEED;
      player.vy = 0;
      player.gallopCharge = 0.75;
      openActiveRam(player);
      pendingSounds.push('perfectStart');
      floats.push({
        x: player.x,
        y: player.y - 1.0,
        text: '★ 战马腾跃 · 完美起步!',
        color: 0xfde047,
        scaleMul: 1.32,
      });
    }
    perfectStartArmed = false;
    return floats;
  };

  /** 竞速平衡：击中排名领先于自己的前车时触发追猎提速（让控场/重装英雄干扰收益直接转化为超车优势）。 */
  const applyPostCombatHits = (
    hits: readonly CollisionHit[],
    roster: readonly BallBody[],
    playerId: number,
  ): RallyFloatTag[] => {
    const floats: RallyFloatTag[] = [];
    if (hits.length === 0) {
      return floats;
    }
    const byId = new Map<number, BallBody>(roster.map((b) => [b.id, b]));
    for (const hit of hits) {
      if (hit.damage < 6 || hit.environment || hit.sourceId === hit.victimId) {
        continue;
      }
      const source = byId.get(hit.sourceId);
      const victim = byId.get(hit.victimId);
      if (!source || !victim || !source.inPlay) {
        continue;
      }
      const sRec = riders.get(source.id);
      const vRec = riders.get(victim.id);
      if (!sRec || !vRec || vRec.rank >= sRec.rank) {
        continue;
      }
      const srb = ensureRallyBuff(source);
      if (srb.huntBoostCd > 0) {
        continue;
      }
      srb.huntBoostRemain = RALLY_HUNT_BOOST_SEC;
      srb.huntBoostCd = RALLY_HUNT_BOOST_CD;
      const spd = Math.hypot(source.vx, source.vy);
      if (spd > 0.3 && spd < RALLY_HUNT_BOOST_CAP) {
        const nextSpd = Math.min(RALLY_HUNT_BOOST_CAP, spd + RALLY_HUNT_BOOST_ADD);
        const sc = nextSpd / spd;
        source.vx *= sc;
        source.vy *= sc;
        source.allowOverCap = true;
      }
      if (source.id === playerId) {
        pendingSounds.push('huntBoost');
        floats.push({
          x: source.x,
          y: source.y - 0.9,
          text: '追猎提速!',
          color: 0x67e8f9,
          scaleMul: 1.12,
        });
      }
    }
    return floats;
  };

  const lavaStateOf = (): RallyLavaSnapshot => {
    if (lavaBurstVisual > 0) {
      return {
        x: RALLY_LAVA_VENT.x,
        y: RALLY_LAVA_VENT.y,
        radius: RALLY_LAVA_VENT.radius,
        phase: 'burst',
        remain: lavaBurstVisual,
        total: RALLY_LAVA_VENT.burstVisualSec,
      };
    }
    const untilBurst = RALLY_LAVA_VENT.cycleSec - lavaClock;
    if (untilBurst <= RALLY_LAVA_VENT.warnSec) {
      return {
        x: RALLY_LAVA_VENT.x,
        y: RALLY_LAVA_VENT.y,
        radius: RALLY_LAVA_VENT.radius,
        phase: 'warn',
        remain: Math.max(0, untilBurst),
        total: RALLY_LAVA_VENT.warnSec,
      };
    }
    return {
      x: RALLY_LAVA_VENT.x,
      y: RALLY_LAVA_VENT.y,
      radius: RALLY_LAVA_VENT.radius,
      phase: 'idle',
      remain: Math.max(0, untilBurst - RALLY_LAVA_VENT.warnSec),
      total: RALLY_LAVA_VENT.cycleSec - RALLY_LAVA_VENT.warnSec,
    };
  };

  const tick = (
    dt: number,
    elapsedSec: number,
    roster: readonly BallBody[],
    playerId: number,
  ): {
    hits: CollisionHit[];
    floats: RallyFloatTag[];
    toast: string | null;
    finishedWinner: TeamId | null;
    finishReason: string;
  } => {
    const step = Math.max(0, dt);
    const hits: CollisionHit[] = [];
    const floats: RallyFloatTag[] = [];
    let toast: string | null = null;
    playerLastElapsedSec = elapsedSec;

    // 1. 衰减弹墙火花并收集玩家弹墙音效
    if (bumperAudioBallIdsGlobal.length > 0) {
      if (bumperAudioBallIdsGlobal.includes(playerId)) {
        pendingSounds.push('bumper');
      }
      bumperAudioBallIdsGlobal.length = 0;
    }
    for (let i = bumperSparksGlobal.length - 1; i >= 0; i -= 1) {
      bumperSparksGlobal[i].remain -= step;
      if (bumperSparksGlobal[i].remain <= 0) {
        bumperSparksGlobal.splice(i, 1);
      }
    }

    // 2. 熔岩险径喷发调度
    if (lavaBurstVisual > 0) {
      lavaBurstVisual = Math.max(0, lavaBurstVisual - step);
    }
    lavaClock += step;
    if (lavaClock >= RALLY_LAVA_VENT.cycleSec) {
      lavaClock -= RALLY_LAVA_VENT.cycleSec;
      lavaBurstDoneInCycle = false;
    }
    if (!lavaBurstDoneInCycle && lavaClock < 0.25 && elapsedSec >= RALLY_LAVA_VENT.cycleSec - 0.1) {
      lavaBurstDoneInCycle = true;
      lavaBurstVisual = RALLY_LAVA_VENT.burstVisualSec;
      for (const ball of roster) {
        if (!ball.inPlay || ball.invincibleRemain > 0 || ball.phaseRemain > 0 || ball.airborneRemain > 0) {
          continue;
        }
        const d = Math.hypot(ball.x - RALLY_LAVA_VENT.x, ball.y - RALLY_LAVA_VENT.y);
        if (d > RALLY_LAVA_VENT.radius + ball.radius * 0.4) {
          continue;
        }
        const lost = applyHpLoss(ball, RALLY_LAVA_VENT.damage);
        const rb = ensureRallyBuff(ball);
        rb.lavaSlowRemain = RALLY_LAVA_VENT.slowSec;
        if (lost > 0) {
          hits.push({
            victimId: ball.id,
            sourceId: -1,
            victimLabel: ball.label,
            sourceLabel: '熔岩地裂',
            damage: lost,
            knockback: 0,
            relSpeed: 0,
            threshold: 0,
            hitKind: 'skill',
            environment: true,
          });
        }
      }
    }

    // 3. 逐骑更新增益计时、加速带、泥地、尾流、逆行与检查点计圈
    for (const ball of roster) {
      const rb = ensureRallyBuff(ball);
      if (rb.bumperBoostRemain > 0) {
        rb.bumperBoostRemain = Math.max(0, rb.bumperBoostRemain - step);
      }
      if (rb.bumperCd > 0) {
        rb.bumperCd = Math.max(0, rb.bumperCd - step);
      }
      if (rb.padBoostRemain > 0) {
        rb.padBoostRemain = Math.max(0, rb.padBoostRemain - step);
      }
      if (rb.killSurgeRemain > 0) {
        rb.killSurgeRemain = Math.max(0, rb.killSurgeRemain - step);
      }
      if (rb.startBoostRemain > 0) {
        rb.startBoostRemain = Math.max(0, rb.startBoostRemain - step);
      }
      if (rb.mirrorBoostRemain > 0) {
        rb.mirrorBoostRemain = Math.max(0, rb.mirrorBoostRemain - step);
      }
      if (rb.huntBoostRemain > 0) {
        rb.huntBoostRemain = Math.max(0, rb.huntBoostRemain - step);
      }
      if (rb.huntBoostCd > 0) {
        rb.huntBoostCd = Math.max(0, rb.huntBoostCd - step);
      }
      if (rb.lavaSlowRemain > 0) {
        rb.lavaSlowRemain = Math.max(0, rb.lavaSlowRemain - step);
      }

      const rec = riders.get(ball.id);
      if (!ball.inPlay || !rec) {
        rb.mudSlow = false;
        rb.drafting = false;
        rb.draftTime = 0;
        continue;
      }

      // 3a. 泥地区域检测
      rb.mudSlow =
        ball.airborneRemain <= 0 &&
        ball.phaseRemain <= 0 &&
        ball.x >= RALLY_MUD_ZONE.minX &&
        ball.x <= RALLY_MUD_ZONE.maxX &&
        ball.y >= RALLY_MUD_ZONE.minY &&
        ball.y <= RALLY_MUD_ZONE.maxY;

      // 3b. 青岚顺风加速带检测
      for (const pad of RALLY_BOOST_PADS) {
        if (
          ball.x >= pad.minX &&
          ball.x <= pad.maxX &&
          ball.y >= pad.minY &&
          ball.y <= pad.maxY
        ) {
          const spd = Math.hypot(ball.vx, ball.vy);
          const align = spd > 0.2 ? (ball.vx * pad.dirX + ball.vy * pad.dirY) / spd : 1;
          if (align >= 0.2) {
            const wasFresh = rb.padBoostRemain <= 0.1;
            rb.padBoostRemain = RALLY_PAD_BOOST_SEC;
            const targetSpd = Math.min(RALLY_MAX_SPEED_CAP, RALLY_PAD_TARGET_SPEED);
            if (spd < targetSpd) {
              if (spd > 0.2) {
                const s = targetSpd / spd;
                ball.vx *= s;
                ball.vy *= s;
              } else {
                ball.vx = pad.dirX * targetSpd;
                ball.vy = pad.dirY * targetSpd;
              }
            }
            ball.allowOverCap = true;
            openActiveRam(ball);
            if (wasFresh && ball.id === playerId) {
              pendingSounds.push('pad');
              floats.push({ x: ball.x, y: ball.y - 0.9, text: '顺风加速!', color: 0x38bdf8, scaleMul: 1.15 });
            }
          }
          break;
        }
      }

      // 3c. 破风尾流检测（重装/控场系蓄力 0.35s 且上限 9.8，普通高机动系 0.45s / 9.4）
      let behindAny = false;
      const bSpd = Math.hypot(ball.vx, ball.vy);
      if (bSpd >= 2.2) {
        const bDirX = ball.vx / bSpd;
        const bDirY = ball.vy / bSpd;
        for (const other of roster) {
          if (!other.inPlay || other.id === ball.id) {
            continue;
          }
          const dx = other.x - ball.x;
          const dy = other.y - ball.y;
          const dist = Math.hypot(dx, dy);
          if (dist < RALLY_DRAFT_MIN_DIST || dist > RALLY_DRAFT_MAX_DIST) {
            continue;
          }
          const toOtherDot = (dx * bDirX + dy * bDirY) / dist;
          if (toOtherDot < RALLY_DRAFT_COS) {
            continue;
          }
          const oSpd = Math.hypot(other.vx, other.vy);
          if (oSpd > 1.5 && (other.vx * bDirX + other.vy * bDirY) / oSpd > 0.5) {
            behindAny = true;
            break;
          }
        }
      }
      const tacticalDraft = isRallyTacticalHero(ball.hero);
      const draftNeedSec = tacticalDraft ? RALLY_TACTICAL_DRAFT_CHARGE_SEC : RALLY_DRAFT_CHARGE_SEC;
      const draftCap = tacticalDraft ? RALLY_TACTICAL_DRAFT_CAP : RALLY_DRAFT_CAP;
      if (behindAny) {
        rb.draftTime = Math.min(1.5, rb.draftTime + step);
        if (rb.draftTime >= draftNeedSec) {
          rb.drafting = true;
          if (bSpd > 0.5 && bSpd < draftCap) {
            const add = Math.min(draftCap - bSpd, (tacticalDraft ? 2.6 : 2.2) * step);
            const s = (bSpd + add) / bSpd;
            ball.vx *= s;
            ball.vy *= s;
          }
        }
      } else {
        rb.draftTime = Math.max(0, rb.draftTime - step * 2.5);
        rb.drafting = false;
      }

      // 3d. 逆行检测
      const fwd = rallyForwardDirAt(ball.x, ball.y);
      const headingX = bSpd > 0.5 ? ball.vx / bSpd : ball.facingX;
      const headingY = bSpd > 0.5 ? ball.vy / bSpd : ball.facingY;
      const dotFwd = headingX * fwd.x + headingY * fwd.y;
      if (!rec.finished && dotFwd < RALLY_WRONG_WAY_COS) {
        rec.wrongWayHold += step;
        if (rec.wrongWayHold >= RALLY_WRONG_WAY_HOLD_SEC) {
          rec.wrongWay = true;
        }
      } else {
        rec.wrongWayHold = Math.max(0, rec.wrongWayHold - step * 2.5);
        if (rec.wrongWayHold <= 0.05) {
          rec.wrongWay = false;
        }
      }

      // 3e. 严格顺序检查点穿越检测
      if (!rec.finished) {
        const expectedCp = RALLY_CHECKPOINTS[rec.nextCpIndex];
        if (expectedCp && pointCrossedCheckpoint(expectedCp, rec.prevX, rec.prevY, ball.x, ball.y)) {
          rec.lastCpIndex = expectedCp.index;
          rec.passedSteps += 1;
          if (expectedCp.index === 0) {
            // 穿过起终点拱门完成一圈
            if (ball.id === playerId) {
              const lapDur = Math.max(0.1, elapsedSec - playerLapStartSec);
              playerLapStartSec = elapsedSec;
              if (playerBestLapSec === null || lapDur < playerBestLapSec) {
                playerBestLapSec = lapDur;
              }
            }
            if (rec.lap >= RALLY_LAPS) {
              rec.finished = true;
              rec.finishSec = Math.max(0.1, elapsedSec);
              finishedCount += 1;
              if (!graceActive) {
                graceActive = true;
                graceRemain = RALLY_FINISH_GRACE_SEC;
                toast = `${ball.label}率先冲线夺魁！${RALLY_FINISH_GRACE_SEC} 秒收官冲刺开启`;
              }
              if (ball.id === playerId) {
                pushGhostSample(ball, elapsedSec);
                pendingSounds.push('finish');
                floats.push({
                  x: ball.x,
                  y: ball.y - 1.1,
                  text: '★ 冲线完赛!',
                  color: 0xfde047,
                  scaleMul: 1.4,
                });
              }
            } else {
              rec.lap += 1;
              rec.nextCpIndex = 1;
              if (ball.id === playerId) {
                updateRankings(roster);
                pendingSounds.push(rec.lap === RALLY_LAPS ? 'finalLap' : 'lap');
                toast =
                  rec.lap === RALLY_LAPS
                    ? `最后一圈！当前第 ${rec.rank} 名，全速冲刺！`
                    : `第 ${rec.lap}/${RALLY_LAPS} 圈！当前第 ${rec.rank} 名`;
                floats.push({
                  x: ball.x,
                  y: ball.y - 1.0,
                  text: rec.lap === RALLY_LAPS ? '最后一圈!' : `第 ${rec.lap} 圈`,
                  color: 0xfde047,
                  scaleMul: 1.3,
                });
              }
            }
          } else {
            rec.nextCpIndex = (expectedCp.index + 1) % RALLY_CHECKPOINTS.length;
          }
        }
      }

      // 3f. 玩家历史最佳幽灵车轨迹采样（每 0.25s 一帧）
      if (ball.id === playerId && !rec.finished) {
        ghostSampleAcc += step;
        if (ghostSampleAcc >= RALLY_GHOST_SAMPLE_SEC) {
          ghostSampleAcc -= RALLY_GHOST_SAMPLE_SEC;
          pushGhostSample(ball, elapsedSec);
        }
      }

      rec.prevX = ball.x;
      rec.prevY = ball.y;
    }

    updateRankings(roster);

    // 4. 完赛收官倒计时判定
    let finishedWinner: TeamId | null = null;
    let finishReason = '';
    if (graceActive) {
      graceRemain = Math.max(0, graceRemain - step);
      const playerRec = riders.get(playerId);
      const allDone = finishedCount >= riders.size;
      const playerDoneEnough = Boolean(playerRec?.finished) && finishedCount >= 3;
      if (allDone || playerDoneEnough || graceRemain <= 0) {
        const winnerRec = [...riders.values()].find((r) => r.rank === 1);
        finishedWinner = winnerRec?.team ?? 'red';
        finishReason = allDone ? '全员冲线完赛' : '率先完成 3 圈冲线';
      }
    }

    return { hits, floats, toast, finishedWinner, finishReason };
  };

  const handleKnockout = (
    victim: BallBody,
    killer: BallBody | null,
  ): {
    respawnX: number;
    respawnY: number;
    faceX: number;
    faceY: number;
    delaySec: number;
    killerHealed: number;
  } => {
    let killerHealed = 0;
    if (killer && killer.inPlay && killer.id !== victim.id) {
      const kRec = riders.get(killer.id);
      if (kRec) {
        kRec.kills += 1;
      }
      const before = killer.hp;
      killer.hp = Math.min(killer.maxHp, killer.hp + RALLY_KILL_HEAL);
      killerHealed = killer.hp - before;
      killer.ultEnergy = Math.min(100, killer.ultEnergy + RALLY_KILL_ULT);
      const krb = ensureRallyBuff(killer);
      krb.killSurgeRemain = RALLY_KILL_SURGE_SEC;
      const spd = Math.hypot(killer.vx, killer.vy);
      if (spd > 0.3 && spd < RALLY_KILL_SURGE_CAP) {
        const s = Math.min(RALLY_KILL_SURGE_CAP, spd + 2.0) / spd;
        killer.vx *= s;
        killer.vy *= s;
        killer.allowOverCap = true;
      }
    }

    const vRec = riders.get(victim.id);
    const cp = RALLY_CHECKPOINTS[vRec?.lastCpIndex ?? 0] ?? RALLY_CHECKPOINTS[0];
    return {
      respawnX: cp.respawnX,
      respawnY: cp.respawnY,
      faceX: cp.dirX,
      faceY: cp.dirY,
      delaySec: RALLY_REVIVE_DELAY_SEC,
      killerHealed,
    };
  };

  const onRespawned = (ball: BallBody): void => {
    const rec = riders.get(ball.id);
    const cp = RALLY_CHECKPOINTS[rec?.lastCpIndex ?? 0] ?? RALLY_CHECKPOINTS[0];
    ball.x = cp.respawnX;
    ball.y = cp.respawnY;
    ball.facingX = cp.dirX;
    ball.facingY = cp.dirY;
    ball.aimX = cp.dirX;
    ball.aimY = cp.dirY;
    ball.vx = cp.dirX * RALLY_REVIVE_SPEED;
    ball.vy = cp.dirY * RALLY_REVIVE_SPEED;
    ball.gallopCharge = 0.45;
    openFineTune(ball);
    if (rec) {
      rec.prevX = ball.x;
      rec.prevY = ball.y;
      rec.wrongWay = false;
      rec.wrongWayHold = 0;
    }
  };

  const setBestGhost = (ghost: readonly RallyGhostPoint[] | null): void => {
    bestGhost = ghost && ghost.length >= 2 ? ghost.slice(0, RALLY_GHOST_MAX_POINTS) : [];
  };

  const takeSoundEvents = (): RallySoundEvent[] => {
    if (pendingSounds.length === 0) {
      return [];
    }
    const out = pendingSounds.slice();
    pendingSounds.length = 0;
    return out;
  };

  const getPlayerRunTelemetry = (): {
    finishSec: number | null;
    bestLapSec: number | null;
    ghost: RallyGhostPoint[];
  } => {
    const pRec = riderByTeam.get('red');
    return {
      finishSec: pRec?.finished && pRec.finishSec > 0 ? pRec.finishSec : null,
      bestLapSec: playerBestLapSec,
      ghost: recordedGhost.slice(),
    };
  };

  const snapshot = (
    roster: readonly BallBody[],
    playerId: number,
    elapsedSec = playerLastElapsedSec,
  ): RallyFieldSnapshot => {
    const byId = new Map<number, BallBody>(roster.map((b) => [b.id, b]));
    const riderViews: RallyRiderRaceStatus[] = [...riders.values()]
      .sort((a, b) => a.rank - b.rank)
      .map((rec) => {
        const b = byId.get(rec.ballId);
        return {
          ballId: rec.ballId,
          team: rec.team,
          lap: rec.lap,
          nextCpIndex: rec.nextCpIndex,
          lastCpIndex: rec.lastCpIndex,
          passedSteps: rec.passedSteps,
          progressScore: rec.progressScore,
          rank: rec.rank,
          finished: rec.finished,
          finishSec: rec.finishSec,
          kills: rec.kills,
          drafting: Boolean(b?.rallyBuff?.drafting),
          catchupActive: Boolean(b?.rallyBuff?.catchupActive),
          isLeaderCrown: Boolean(b?.rallyBuff?.isLeaderCrown),
        };
      });

    const pRec = riders.get(playerId);
    const pBall = byId.get(playerId);
    return {
      totalLaps: RALLY_LAPS,
      finishedCount,
      graceRemain,
      graceActive,
      lava: lavaStateOf(),
      riders: riderViews,
      bumperSparks: bumperSparksGlobal.map((s) => ({ ...s })),
      playerLap: pRec?.lap ?? 1,
      playerRank: pRec?.rank ?? 1,
      playerNextCpIndex: pRec?.nextCpIndex ?? 1,
      playerWrongWay: Boolean(pRec?.wrongWay),
      playerDrafting: Boolean(pBall?.rallyBuff?.drafting),
      playerCatchup: Boolean(pBall?.rallyBuff?.catchupActive),
      playerPerfectStartReady: perfectStartArmed,
      playerLapSec: Math.max(0, elapsedSec - playerLapStartSec),
      playerBestLapSec,
      playerFinishSec: pRec?.finished && pRec.finishSec > 0 ? pRec.finishSec : null,
      ghostPose: interpolateGhostPose(bestGhost, elapsedSec),
      leaderTeam: riderViews[0]?.team,
    };
  };

  const rankOf = (team: TeamId): number => riderByTeam.get(team)?.rank ?? 8;

  const riderStatusOf = (team: TeamId): RallyRiderRaceStatus | undefined => {
    const rec = riderByTeam.get(team);
    if (!rec) {
      return undefined;
    }
    return {
      ballId: rec.ballId,
      team: rec.team,
      lap: rec.lap,
      nextCpIndex: rec.nextCpIndex,
      lastCpIndex: rec.lastCpIndex,
      passedSteps: rec.passedSteps,
      progressScore: rec.progressScore,
      rank: rec.rank,
      finished: rec.finished,
      finishSec: rec.finishSec,
      kills: rec.kills,
      drafting: false,
      catchupActive: rec.rank >= 5 && !rec.finished,
      isLeaderCrown: rec.rank === 1 && !rec.finished,
    };
  };

  const leaderTeam = (): TeamId | undefined => {
    for (const r of riders.values()) {
      if (r.rank === 1) {
        return r.team;
      }
    }
    return undefined;
  };

  return {
    reset,
    tickCountdown,
    onRaceStart,
    applyPostCombatHits,
    tick,
    handleKnockout,
    onRespawned,
    setBestGhost,
    takeSoundEvents,
    getPlayerRunTelemetry,
    snapshot,
    rankOf,
    riderStatusOf,
    leaderTeam,
  };
}

/** 仅供外部校验：竞速模式基础移速常数检查 */
export const RALLY_BASE_SPEED_REF = SPEED_CAP;
