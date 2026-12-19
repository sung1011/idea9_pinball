import {
  arenaHeight,
  arenaWidth,
  isLargeArenaEnabled,
  LARGE_MAP_POST_RADIUS,
  LARGE_MAP_POSTS,
} from './arenaBounds';
import {
  applyPin,
  openActiveRam,
  type BallBody,
  type TeamId,
} from './ballBody';
import type { CollisionHit } from './collisionDamage';
import {
  LEFT_PILLAR,
  PILLAR_HEIGHT,
  PILLAR_WIDTH,
  RIGHT_PILLAR,
} from './constants';
import { triggerGearOnSkillMiss } from './gearCombat';
import { interceptProjectileByMirrorWall } from './mirrorWalls';
import { applySkillDamage } from './skillHits';
import { distToSegment, unitVec } from './skillQuery';
import type { TechBranch } from './techIds';
import { arenaPillarsEnabled, bounceAlongInwardNormal } from './wallBounce';
import { PRISM_BOARD, PRISM_SHUTTLE, PRISM_ULT, PRISM_WALL } from '../heroes/prismKit';

const EPS = 1e-6;

export type PrismShuttle = {
  id: number;
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  remainDist: number;
  remainLife: number;
  bounces: number;
  maxBounces: number;
  baseDamage: number;
  extraBurst: number;
  radius: number;
  branch: TechBranch | null;
  isSplitChild: boolean;
  totalHits: number;
  hitIds: Set<number>;
  boardIcd: number;
  pinnedRemain: number;
  recalling: boolean;
  trail: Array<{ x: number; y: number }>;
};

export type PrismBoard = {
  ownerId: number;
  ownerTeam?: TeamId;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  nx: number;
  ny: number;
  halfWidth: number;
  remain: number;
  duration: number;
  branch: TechBranch | null;
  hitIcds: Map<number, number>;
};

export type PrismUltState = {
  ownerId: number;
  ownerTeam?: TeamId;
  remain: number;
  duration: number;
  hitIcds: Map<number, number>;
  trail: Array<{ x: number; y: number }>;
  bounceCount: number;
};

export type PrismBurst =
  | { kind: 'ricochet'; x: number; y: number; nx: number; ny: number; remain: number; life: number }
  | { kind: 'lockDart'; x0: number; y0: number; x1: number; y1: number; hit: boolean; remain: number; life: number }
  | { kind: 'boardBounce'; x: number; y: number; isAlly: boolean; remain: number; life: number }
  | { kind: 'ultFlash'; x: number; y: number; radius: number; remain: number; life: number }
  | {
      kind: 'starDart';
      x0: number;
      y0: number;
      bx?: number;
      by?: number;
      x1: number;
      y1: number;
      banked: boolean;
      remain: number;
      life: number;
    };

let nextShuttleId = 1;
const shuttles: PrismShuttle[] = [];
const boards = new Map<number, PrismBoard>();
const ultStates = new Map<number, PrismUltState>();
const bursts: PrismBurst[] = [];

function isFriendly(ownerId: number, ownerTeam: TeamId | undefined, b: BallBody): boolean {
  if (b.id === ownerId) {
    return true;
  }
  return Boolean(ownerTeam && b.team && ownerTeam === b.team);
}

export function resetPrismFields(): void {
  shuttles.length = 0;
  boards.clear();
  ultStates.clear();
  bursts.length = 0;
}

export function listPrismShuttles(): readonly PrismShuttle[] {
  return shuttles;
}

export function listPrismBoards(): readonly PrismBoard[] {
  return [...boards.values()];
}

export function getPrismBoard(ownerId: number): PrismBoard | null {
  const b = boards.get(ownerId);
  return b && b.remain > EPS ? b : null;
}

export function listPrismUltStates(): readonly PrismUltState[] {
  return [...ultStates.values()];
}

export function getPrismUltState(ownerId: number): PrismUltState | null {
  return ultStates.get(ownerId) ?? null;
}

export function listPrismBursts(): readonly PrismBurst[] {
  return bursts;
}

export function spawnPrismBurst(burst: PrismBurst): void {
  bursts.push(burst);
}

export function getPinnedPrismShuttle(ownerId: number): PrismShuttle | null {
  return shuttles.find((s) => s.ownerId === ownerId && s.pinnedRemain > EPS && !s.recalling) ?? null;
}

export function placePrismBoard(
  owner: BallBody,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  nx: number,
  ny: number,
  branch: TechBranch | null,
): PrismBoard {
  const board: PrismBoard = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x0,
    y0,
    x1,
    y1,
    nx,
    ny,
    halfWidth: PRISM_BOARD.halfWidth,
    remain: PRISM_BOARD.duration,
    duration: PRISM_BOARD.duration,
    branch,
    hitIcds: new Map<number, number>(),
  };
  boards.set(owner.id, board);
  return board;
}

export function launchPrismShuttle(
  owner: BallBody,
  dirX: number,
  dirY: number,
  branch: TechBranch | null,
  wallBranch: TechBranch | null,
): PrismShuttle {
  const dir = unitVec(dirX, dirY) ?? unitVec(owner.facingX, owner.facingY) ?? { x: 1, y: 0 };
  const stacks = Math.min(wallBranch === 'a' ? PRISM_WALL.branchAMaxStacks : PRISM_WALL.maxStacks, owner.prismWallStacks ?? 0);
  let dmgMul = 1;
  let extraBurst = 0;
  if (stacks > 0 && (owner.prismWallRemain ?? 0) > 0) {
    dmgMul += stacks * PRISM_WALL.dmgPctPerStack;
    if (wallBranch === 'a') {
      extraBurst = PRISM_WALL.branchAExtraBurst;
    }
    owner.prismWallStacks = 0;
    owner.prismWallRemain = 0;
  }
  const startX = owner.x + dir.x * (owner.radius + 0.25);
  const startY = owner.y + dir.y * (owner.radius + 0.25);
  const shuttle: PrismShuttle = {
    id: nextShuttleId++,
    ownerId: owner.id,
    ownerTeam: owner.team,
    x: startX,
    y: startY,
    vx: dir.x * PRISM_SHUTTLE.speed,
    vy: dir.y * PRISM_SHUTTLE.speed,
    remainDist: PRISM_SHUTTLE.maxDist,
    remainLife: PRISM_SHUTTLE.maxLifeSec,
    bounces: 0,
    maxBounces: branch === 'a' ? PRISM_SHUTTLE.branchAMaxBounces : PRISM_SHUTTLE.maxBounces,
    baseDamage: PRISM_SHUTTLE.damage * dmgMul,
    extraBurst,
    radius: PRISM_SHUTTLE.radius,
    branch,
    isSplitChild: false,
    totalHits: 0,
    hitIds: new Set<number>(),
    boardIcd: 0,
    pinnedRemain: 0,
    recalling: false,
    trail: [{ x: owner.x, y: owner.y }, { x: startX, y: startY }],
  };
  shuttles.push(shuttle);
  return shuttle;
}

export function recallPinnedPrismShuttle(owner: BallBody): boolean {
  const pinned = getPinnedPrismShuttle(owner.id);
  if (!pinned) {
    return false;
  }
  const dir = unitVec(owner.x - pinned.x, owner.y - pinned.y) ?? { x: 1, y: 0 };
  pinned.pinnedRemain = 0;
  pinned.recalling = true;
  pinned.vx = dir.x * (PRISM_SHUTTLE.speed * 1.12);
  pinned.vy = dir.y * (PRISM_SHUTTLE.speed * 1.12);
  pinned.remainLife = 1.4;
  pinned.remainDist = 32;
  pinned.hitIds.clear();
  pinned.baseDamage = PRISM_SHUTTLE.branchBRecallDamage;
  pinned.extraBurst = 0;
  pinned.trail = [{ x: pinned.x, y: pinned.y }];
  return true;
}

export function startPrismUlt(owner: BallBody, dirX: number, dirY: number): PrismUltState {
  const dir = unitVec(dirX, dirY) ?? unitVec(owner.facingX, owner.facingY) ?? { x: 1, y: 0 };
  owner.facingX = dir.x;
  owner.facingY = dir.y;
  owner.vx = dir.x * PRISM_ULT.speed;
  owner.vy = dir.y * PRISM_ULT.speed;
  owner.allowOverCap = true;
  owner.passThroughEnemies = true;
  const st: PrismUltState = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    remain: PRISM_ULT.duration,
    duration: PRISM_ULT.duration,
    hitIcds: new Map<number, number>(),
    trail: [{ x: owner.x, y: owner.y }],
    bounceCount: 0,
  };
  ultStates.set(owner.id, st);
  spawnPrismBurst({ kind: 'ultFlash', x: owner.x, y: owner.y, radius: 2.1, remain: 0.32, life: 0.32 });
  return st;
}

export function stopPrismUlt(owner: BallBody): void {
  if (ultStates.delete(owner.id)) {
    owner.passThroughEnemies = false;
  }
}

/** 必杀「星轨狂飙」撞墙/柱/斜板时自动朝最近存活敌骑折射弹射。 */
export function redirectPrismUltOnBounce(owner: BallBody, roster: readonly BallBody[]): boolean {
  const st = ultStates.get(owner.id);
  if (!st || !owner.inPlay) {
    return false;
  }
  st.bounceCount += 1;
  st.trail.push({ x: owner.x, y: owner.y });
  if (st.trail.length > 14) {
    st.trail.shift();
  }
  let bestReady: BallBody | null = null;
  let bestReadyDist = Number.POSITIVE_INFINITY;
  let bestAny: BallBody | null = null;
  let bestAnyDist = Number.POSITIVE_INFINITY;
  for (const other of roster) {
    if (!other.inPlay || other.id === owner.id || other.invincibleRemain > 0) {
      continue;
    }
    if (isFriendly(owner.id, owner.team, other)) {
      continue;
    }
    const d = Math.hypot(other.x - owner.x, other.y - owner.y);
    if (d < bestAnyDist) {
      bestAnyDist = d;
      bestAny = other;
    }
    if ((st.hitIcds.get(other.id) ?? 0) <= EPS && d < bestReadyDist) {
      bestReadyDist = d;
      bestReady = other;
    }
  }
  const best = bestReady ?? bestAny;
  if (best) {
    const u = unitVec(best.x - owner.x, best.y - owner.y);
    if (u) {
      owner.vx = u.x * PRISM_ULT.speed;
      owner.vy = u.y * PRISM_ULT.speed;
      owner.facingX = u.x;
      owner.facingY = u.y;
      owner.allowOverCap = true;
    }
  } else {
    const cur = unitVec(owner.vx, owner.vy) ?? { x: owner.facingX, y: owner.facingY };
    owner.vx = cur.x * PRISM_ULT.speed;
    owner.vy = cur.y * PRISM_ULT.speed;
  }
  spawnPrismBurst({ kind: 'ultFlash', x: owner.x, y: owner.y, radius: 1.5, remain: 0.28, life: 0.28 });
  return true;
}

/** 实体「弹力斜板」碰撞反弹（被 stepPhysics 纳入障碍物结算，同时返回给折星被动做撞壁记录）。 */
export function resolveAllPrismBoards(
  ball: BallBody,
  riders: readonly BallBody[] = [],
  outHits?: CollisionHit[],
): boolean {
  let hitAny = false;
  for (const board of boards.values()) {
    if (board.remain <= EPS) {
      continue;
    }
    const d = distToSegment(ball.x, ball.y, board.x0, board.y0, board.x1, board.y1);
    const minDist = ball.radius + board.halfWidth;
    if (d >= minDist) {
      continue;
    }
    // 计算离线段最近点并推离
    const vx = board.x1 - board.x0;
    const vy = board.y1 - board.y0;
    const lenSq = vx * vx + vy * vy || 1;
    const t = Math.max(0, Math.min(1, ((ball.x - board.x0) * vx + (ball.y - board.y0) * vy) / lenSq));
    const cx = board.x0 + vx * t;
    const cy = board.y0 + vy * t;
    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const dist = Math.hypot(dx, dy);
    const nx = dist > EPS ? dx / dist : board.nx;
    const ny = dist > EPS ? dy / dist : board.ny;
    ball.x = cx + nx * minDist;
    ball.y = cy + ny * minDist;

    const preSpd = Math.hypot(ball.vx, ball.vy);
    bounceAlongInwardNormal(ball, nx, ny);
    const isAlly = isFriendly(board.ownerId, board.ownerTeam, ball);
    const refDir = unitVec(ball.vx, ball.vy) ?? { x: nx, y: ny };
    const boostedSpd = Math.min(
      PRISM_BOARD.bounceSpeedCap,
      Math.max(PRISM_BOARD.bounceSpeedMin, preSpd * PRISM_BOARD.bounceSpeedMul),
    );
    ball.vx = refDir.x * boostedSpd;
    ball.vy = refDir.y * boostedSpd;
    ball.allowOverCap = true;

    const onIcd = (board.hitIcds.get(ball.id) ?? 0) > EPS;
    if (!onIcd) {
      board.hitIcds.set(ball.id, 0.35);
      if (board.branch === 'b') {
        if (isAlly) {
          const spd = Math.max(boostedSpd, PRISM_BOARD.branchBAllySpeed);
          ball.vx = refDir.x * spd;
          ball.vy = refDir.y * spd;
          openActiveRam(ball);
        } else if (ball.invincibleRemain <= 0) {
          const owner = riders.find((r) => r.id === board.ownerId);
          if (owner) {
            const hit = applySkillDamage(ball, owner, PRISM_BOARD.branchBEnemyDamage, {
              allowOfflineSource: true,
            });
            if (hit && outHits) {
              outHits.push(hit);
            }
          }
          ball.vx *= PRISM_BOARD.branchBEnemySlowMul;
          ball.vy *= PRISM_BOARD.branchBEnemySlowMul;
          ball.gallopCharge *= 0.5;
          ball.steerLockRemain = Math.max(ball.steerLockRemain ?? 0, PRISM_BOARD.branchBEnemySteerLockSec);
        }
      }
      spawnPrismBurst({ kind: 'boardBounce', x: cx, y: cy, isAlly, remain: 0.34, life: 0.34 });
    }
    hitAny = true;
  }
  return hitAny;
}

function reflectPointWallsAndPillars(
  x: number,
  y: number,
  vx: number,
  vy: number,
  rad: number,
): { x: number; y: number; vx: number; vy: number; nx: number; ny: number } | null {
  const w = arenaWidth();
  const h = arenaHeight();
  let nx = 0;
  let ny = 0;
  let px = x;
  let py = y;
  if (px - rad < 0) {
    px = rad;
    nx = 1;
  } else if (px + rad > w) {
    px = w - rad;
    nx = -1;
  }
  if (py - rad < 0) {
    py = rad;
    ny = 1;
  } else if (py + rad > h) {
    py = h - rad;
    ny = -1;
  }
  if (nx !== 0 || ny !== 0) {
    const nLen = Math.hypot(nx, ny) || 1;
    const ux = nx / nLen;
    const uy = ny / nLen;
    const dot = vx * ux + vy * uy;
    if (dot < 0) {
      return { x: px, y: py, vx: vx - 2 * dot * ux, vy: vy - 2 * dot * uy, nx: ux, ny: uy };
    }
  }
  if (arenaPillarsEnabled()) {
    const halfLen = (PILLAR_WIDTH - PILLAR_HEIGHT) * 0.5;
    const pRad = PILLAR_HEIGHT * 0.5 + rad;
    for (const pillar of [LEFT_PILLAR, RIGHT_PILLAR]) {
      const clampedX = Math.max(pillar.x - halfLen, Math.min(pillar.x + halfLen, px));
      const dx = px - clampedX;
      const dy = py - pillar.y;
      const dist = Math.hypot(dx, dy);
      if (dist < pRad) {
        const ux = dist > EPS ? dx / dist : 0;
        const uy = dist > EPS ? dy / dist : 1;
        const dot = vx * ux + vy * uy;
        if (dot < 0) {
          return {
            x: clampedX + ux * pRad,
            y: pillar.y + uy * pRad,
            vx: vx - 2 * dot * ux,
            vy: vy - 2 * dot * uy,
            nx: ux,
            ny: uy,
          };
        }
      }
    }
  }
  if (isLargeArenaEnabled()) {
    const pRad = LARGE_MAP_POST_RADIUS + rad;
    for (const post of LARGE_MAP_POSTS) {
      const dx = px - post.x;
      const dy = py - post.y;
      const dist = Math.hypot(dx, dy);
      if (dist < pRad) {
        const ux = dist > EPS ? dx / dist : 1;
        const uy = dist > EPS ? dy / dist : 0;
        const dot = vx * ux + vy * uy;
        if (dot < 0) {
          return {
            x: post.x + ux * pRad,
            y: post.y + uy * pRad,
            vx: vx - 2 * dot * ux,
            vy: vy - 2 * dot * uy,
            nx: ux,
            ny: uy,
          };
        }
      }
    }
  }
  return null;
}

function rotateVec(vx: number, vy: number, rad: number): { x: number; y: number } {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: vx * c - vy * s, y: vx * s + vy * c };
}

/** 每帧推进折角飞梭、弹力斜板寿命、星轨狂飙穿敌伤害与视觉爆发。 */
export function tickPrismFields(balls: readonly BallBody[], dt: number): CollisionHit[] {
  const step = Math.max(0, dt);
  const hits: CollisionHit[] = [];

  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    bursts[i].remain -= step;
    if (bursts[i].remain <= EPS) {
      bursts.splice(i, 1);
    }
  }

  for (const [ownerId, board] of [...boards.entries()]) {
    board.remain -= step;
    for (const [bid, rem] of [...board.hitIcds.entries()]) {
      if (rem - step <= EPS) {
        board.hitIcds.delete(bid);
      } else {
        board.hitIcds.set(bid, rem - step);
      }
    }
    if (board.remain <= EPS) {
      boards.delete(ownerId);
    }
  }

  // 推进必杀「星轨狂飙」：锁速 10.8 穿敌，每名敌骑独立 0.5s 冷却
  for (const [ownerId, st] of [...ultStates.entries()]) {
    const owner = balls.find((b) => b.id === ownerId);
    if (!owner || !owner.inPlay || owner.stunRemain > 0 || owner.pinRemain > 0) {
      if (owner) {
        owner.passThroughEnemies = false;
      }
      ultStates.delete(ownerId);
      continue;
    }
    st.remain -= step;
    for (const [vid, rem] of [...st.hitIcds.entries()]) {
      if (rem - step <= EPS) {
        st.hitIcds.delete(vid);
      } else {
        st.hitIcds.set(vid, rem - step);
      }
    }
    const dir = unitVec(owner.vx, owner.vy) ?? unitVec(owner.facingX, owner.facingY) ?? { x: 1, y: 0 };
    owner.vx = dir.x * PRISM_ULT.speed;
    owner.vy = dir.y * PRISM_ULT.speed;
    owner.facingX = dir.x;
    owner.facingY = dir.y;
    owner.allowOverCap = true;
    owner.passThroughEnemies = true;
    for (const other of balls) {
      if (!other.inPlay || other.id === owner.id || other.invincibleRemain > 0) {
        continue;
      }
      if (isFriendly(owner.id, owner.team, other)) {
        continue;
      }
      if ((st.hitIcds.get(other.id) ?? 0) > EPS) {
        continue;
      }
      const dist = Math.hypot(other.x - owner.x, other.y - owner.y);
      if (dist <= PRISM_ULT.hitRadius + other.radius) {
        st.hitIcds.set(other.id, PRISM_ULT.hitIcd);
        const h = applySkillDamage(other, owner, PRISM_ULT.damage, { noUltCredit: true });
        if (h) {
          hits.push(h);
        }
        spawnPrismBurst({ kind: 'ricochet', x: other.x, y: other.y, nx: dir.x, ny: dir.y, remain: 0.25, life: 0.25 });
      }
    }
    if (st.remain <= EPS) {
      owner.passThroughEnemies = false;
      ultStates.delete(ownerId);
    }
  }

  // 推进折角飞梭（含子步连续折射、弹力斜板棱镜三散射、B 派钉壁召回）
  const spawnedSplits: PrismShuttle[] = [];
  for (let i = shuttles.length - 1; i >= 0; i -= 1) {
    const s = shuttles[i];
    const owner = balls.find((b) => b.id === s.ownerId);
    if (s.pinnedRemain > EPS) {
      s.pinnedRemain -= step;
      if (s.pinnedRemain <= EPS) {
        if (owner && !s.isSplitChild && s.totalHits === 0) {
          triggerGearOnSkillMiss(owner, 1, PRISM_SHUTTLE.cd);
        }
        shuttles.splice(i, 1);
      }
      continue;
    }

    s.remainLife -= step;
    if (s.boardIcd > 0) {
      s.boardIcd = Math.max(0, s.boardIcd - step);
    }

    if (s.recalling && owner && owner.inPlay) {
      const toOwner = unitVec(owner.x - s.x, owner.y - s.y);
      if (toOwner) {
        const spd = PRISM_SHUTTLE.speed * 1.12;
        s.vx = toOwner.x * spd;
        s.vy = toOwner.y * spd;
      }
    }

    const subSteps = 3;
    const subDt = step / subSteps;
    let alive = true;
    for (let k = 0; k < subSteps && alive; k += 1) {
      const prevX = s.x;
      const prevY = s.y;
      s.x += s.vx * subDt;
      s.y += s.vy * subDt;
      const moved = Math.hypot(s.x - prevX, s.y - prevY);
      s.remainDist -= moved;

      if (s.recalling && owner && Math.hypot(owner.x - s.x, owner.y - s.y) <= owner.radius + 0.55) {
        alive = false;
        break;
      }

      // 敌方镜卫 4B【圣光吸弹壁】吸收摧毁飞梭并反击
      if (interceptProjectileByMirrorWall(prevX, prevY, s.x, s.y, s.ownerId, s.ownerTeam, balls, hits)) {
        s.totalHits += 1;
        alive = false;
        break;
      }

      // 优先检测己方弹力斜板折射（3A 触发三散射！）
      if (!s.recalling && s.boardIcd <= EPS) {
        const ownBoard = boards.get(s.ownerId);
        if (ownBoard && ownBoard.remain > EPS) {
          const dBoard = distToSegment(s.x, s.y, ownBoard.x0, ownBoard.y0, ownBoard.x1, ownBoard.y1);
          if (dBoard <= s.radius + ownBoard.halfWidth) {
            const segX = ownBoard.x1 - ownBoard.x0;
            const segY = ownBoard.y1 - ownBoard.y0;
            const segLen = Math.hypot(segX, segY) || 1;
            let nx = -segY / segLen;
            let ny = segX / segLen;
            if (s.vx * nx + s.vy * ny > 0) {
              nx = -nx;
              ny = -ny;
            }
            const dot = s.vx * nx + s.vy * ny;
            s.vx = s.vx - 2 * dot * nx;
            s.vy = s.vy - 2 * dot * ny;
            s.bounces += 1;
            s.boardIcd = 0.08;
            s.hitIds.clear();
            s.trail.push({ x: s.x, y: s.y });
            spawnPrismBurst({ kind: 'ricochet', x: s.x, y: s.y, nx, ny, remain: 0.3, life: 0.3 });

            // 3A「棱镜三散射」：飞梭撞己方弹力斜板分裂成 3 道扇形飞梭并延长斜板寿命
            if (ownBoard.branch === 'a' && !s.isSplitChild) {
              ownBoard.remain = Math.min(ownBoard.duration + PRISM_BOARD.branchAExtendSec, ownBoard.remain + PRISM_BOARD.branchAExtendSec);
              const splitRad = (PRISM_BOARD.branchASplitDeg * Math.PI) / 180;
              s.baseDamage *= PRISM_BOARD.branchASplitDmgMul;
              for (const sign of [-1, 1] as const) {
                const rot = rotateVec(s.vx, s.vy, splitRad * sign);
                spawnedSplits.push({
                  id: nextShuttleId++,
                  ownerId: s.ownerId,
                  ownerTeam: s.ownerTeam,
                  x: s.x,
                  y: s.y,
                  vx: rot.x,
                  vy: rot.y,
                  remainDist: Math.max(6.5, s.remainDist),
                  remainLife: Math.max(0.55, s.remainLife),
                  bounces: s.bounces,
                  maxBounces: s.maxBounces,
                  baseDamage: s.baseDamage,
                  extraBurst: 0,
                  radius: s.radius * 0.9,
                  branch: s.branch,
                  isSplitChild: true,
                  totalHits: 0,
                  hitIds: new Set<number>(),
                  boardIcd: 0.12,
                  pinnedRemain: 0,
                  recalling: false,
                  trail: [{ x: s.x, y: s.y }],
                });
              }
            }
          }
        }
      }

      // 检测场地边墙与矮柱镜面反射
      if (!s.recalling) {
        const ref = reflectPointWallsAndPillars(s.x, s.y, s.vx, s.vy, s.radius * 0.6);
        if (ref) {
          s.x = ref.x;
          s.y = ref.y;
          if (s.bounces < s.maxBounces) {
            s.vx = ref.vx;
            s.vy = ref.vy;
            s.bounces += 1;
            s.hitIds.clear();
            s.trail.push({ x: s.x, y: s.y });
            spawnPrismBurst({ kind: 'ricochet', x: s.x, y: s.y, nx: ref.nx, ny: ref.ny, remain: 0.28, life: 0.28 });
          } else {
            alive = false;
            break;
          }
        }
      }

      // 检测飞梭命中敌骑
      const curRadius =
        s.radius + (s.branch === 'a' ? s.bounces * PRISM_SHUTTLE.branchABounceRadiusAdd : 0);
      const curDamage =
        s.baseDamage * (1 + (s.branch === 'a' ? s.bounces * PRISM_SHUTTLE.branchABounceDmgMul : 0)) +
        s.extraBurst;
      for (const target of balls) {
        if (!target.inPlay || target.id === s.ownerId || target.invincibleRemain > 0) {
          continue;
        }
        if (isFriendly(s.ownerId, s.ownerTeam, target)) {
          continue;
        }
        if (s.hitIds.has(target.id)) {
          continue;
        }
        if (Math.hypot(target.x - s.x, target.y - s.y) <= curRadius + target.radius) {
          s.hitIds.add(target.id);
          s.totalHits += 1;
          if (owner) {
            const h = applySkillDamage(target, owner, curDamage, { allowOfflineSource: true });
            if (h) {
              hits.push(h);
            }
          }
          if (s.recalling && target.invincibleRemain <= 0) {
            target.vx *= 0.55;
            target.vy *= 0.55;
            target.gallopCharge = 0;
            applyPin(target, PRISM_SHUTTLE.branchBRecallPinSec, s.ownerTeam);
          }
          spawnPrismBurst({
            kind: 'ricochet',
            x: target.x,
            y: target.y,
            nx: -s.vx / (Math.hypot(s.vx, s.vy) || 1),
            ny: -s.vy / (Math.hypot(s.vx, s.vy) || 1),
            remain: 0.24,
            life: 0.24,
          });
        }
      }

      if (s.remainDist <= EPS) {
        alive = false;
        break;
      }
    }

    if (!alive || s.remainLife <= EPS) {
      if (!s.recalling && !s.isSplitChild && s.totalHits === 0) {
        if (s.branch === 'b') {
          s.vx = 0;
          s.vy = 0;
          s.pinnedRemain = PRISM_SHUTTLE.branchBPinSec;
          continue;
        }
        if (owner) {
          triggerGearOnSkillMiss(owner, 1, PRISM_SHUTTLE.cd);
        }
      }
      shuttles.splice(i, 1);
    }
  }

  for (const child of spawnedSplits) {
    shuttles.push(child);
  }

  return hits;
}
