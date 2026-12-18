import { grantBonusShield, openActiveRam, type BallBody, type TeamId } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { MIRROR_WALL } from '../heroes/mirrorKit';
import { spawnMirrorRefractAbsorb, spawnMirrorWallBounce } from './mirrorSkillFx';
import { applySkillDamage } from './skillHits';
import { distToSegment, unitVec } from './skillQuery';
import type { TechBranch } from './techIds';
import {
  ensureRallyBuff,
  RALLY_MIRROR_WALL_BOOST_SEC,
  RALLY_MIRROR_WALL_BOOST_SPEED,
} from './ironRallyShared';
import { bounceAlongInwardNormal, ironRallyTrackEnabled } from './wallBounce';

export type MirrorWall = {
  ownerId: number;
  ownerTeam?: TeamId;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  halfWidth: number;
  remain: number;
  branch?: TechBranch;
  enemyHitIcds: Map<number, number>;
};

const EPS = 1e-8;
const walls = new Map<number, MirrorWall>();

export function setMirrorWall(
  wall: Omit<MirrorWall, 'enemyHitIcds'> & { enemyHitIcds?: Map<number, number> },
): void {
  walls.set(wall.ownerId, {
    ...wall,
    enemyHitIcds: wall.enemyHitIcds ?? new Map(),
  });
}

export function clearMirrorWall(ownerId: number): void {
  walls.delete(ownerId);
}

export function resetMirrorWalls(): void {
  walls.clear();
}

export function tickMirrorWall(ownerId: number, dt: number): void {
  const wall = walls.get(ownerId);
  if (!wall) {
    return;
  }
  const step = Math.max(0, dt);
  wall.remain -= step;
  if (wall.remain <= 0) {
    walls.delete(ownerId);
    return;
  }
  for (const [id, cd] of [...wall.enemyHitIcds.entries()]) {
    const next = cd - step;
    if (next <= 0) {
      wall.enemyHitIcds.delete(id);
    } else {
      wall.enemyHitIcds.set(id, next);
    }
  }
}

export function tickAllMirrorWalls(dt: number): void {
  for (const ownerId of [...walls.keys()]) {
    tickMirrorWall(ownerId, dt);
  }
}

export function getMirrorWall(ownerId: number): MirrorWall | null {
  const wall = walls.get(ownerId);
  return wall && wall.remain > 0 ? wall : null;
}

export function listMirrorWalls(): MirrorWall[] {
  return [...walls.values()].filter((wall) => wall.remain > 0);
}

export function placeMirrorWall(
  owner: Pick<BallBody, 'id' | 'team'>,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfWidth: number = MIRROR_WALL.halfWidth,
  branch?: TechBranch,
): MirrorWall {
  const wall: MirrorWall = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x0,
    y0,
    x1,
    y1,
    halfWidth,
    remain:
      (MIRROR_WALL.duration + (branch === 'b' ? 1.8 : 0)) *
      (ironRallyTrackEnabled() ? 0.75 : 1),
    branch,
    enemyHitIcds: new Map(),
  };
  setMirrorWall(wall);
  return wall;
}

function isWallAlly(ball: Pick<BallBody, 'id' | 'team'>, wall: MirrorWall): boolean {
  if (ball.id === wall.ownerId) {
    return true;
  }
  return !!wall.ownerTeam && !!ball.team && wall.ownerTeam === ball.team;
}

/**
 * 薄胶囊圣镜壁：
 * - 敌方撞壁：物理反弹 + 受到镜面反震伤害并为镜卫记入圣镜账本；
 * - 己方撞壁：借力反弹 + 开启 0.25s 主动撞窗 + 获得镜面折跃提速。
 */
export function resolveMirrorWallHit(
  ball: BallBody,
  wall: MirrorWall,
  riders: readonly BallBody[] = [],
  outHits?: CollisionHit[],
): boolean {
  const ally = isWallAlly(ball, wall);
  if (!ally && ironRallyTrackEnabled() && ball.invincibleRemain > 0) {
    return false;
  }
  const minDist = ball.radius + wall.halfWidth;
  const dist = distToSegment(ball.x, ball.y, wall.x0, wall.y0, wall.x1, wall.y1);
  if (dist >= minDist) {
    return false;
  }

  const dx = wall.x1 - wall.x0;
  const dy = wall.y1 - wall.y0;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > EPS) {
    t = Math.max(0, Math.min(1, ((ball.x - wall.x0) * dx + (ball.y - wall.y0) * dy) / len2));
  }
  const closestX = wall.x0 + dx * t;
  const closestY = wall.y0 + dy * t;
  let nx = ball.x - closestX;
  let ny = ball.y - closestY;
  let nlen = Math.hypot(nx, ny);
  if (nlen < EPS) {
    nx = -dy;
    ny = dx;
    nlen = Math.hypot(nx, ny);
    if (nlen < EPS) {
      nx = 1;
      ny = 0;
      nlen = 1;
    }
  }
  nx /= nlen;
  ny /= nlen;
  ball.x = closestX + nx * minDist;
  ball.y = closestY + ny * minDist;
  bounceAlongInwardNormal(ball, nx, ny);
  if (ally) {
    if (wall.branch === 'b' || ironRallyTrackEnabled()) {
      openActiveRam(ball);
      const boostTarget = ironRallyTrackEnabled()
        ? Math.max(RALLY_MIRROR_WALL_BOOST_SPEED, wall.branch === 'b' ? 9.2 : 0)
        : 9.2;
      if (ironRallyTrackEnabled()) {
        ensureRallyBuff(ball).mirrorBoostRemain = RALLY_MIRROR_WALL_BOOST_SEC;
      }
      const spd = Math.hypot(ball.vx, ball.vy);
      if (spd > 0.2 && spd < boostTarget) {
        const dir = unitVec(ball.vx, ball.vy);
        if (dir) {
          ball.vx = dir.x * boostTarget;
          ball.vy = dir.y * boostTarget;
          ball.allowOverCap = true;
        }
      }
      if (wall.branch === 'b') {
        grantBonusShield(ball, 20, 2.0);
      }
    }
  } else if (riders.length > 0 && riders.some((r) => r.id === ball.id)) {
    const icd = wall.enemyHitIcds.get(ball.id) ?? 0;
    if (icd <= 0) {
      wall.enemyHitIcds.set(ball.id, MIRROR_WALL.enemyHitIcd);
      const owner = riders.find((r) => r.id === wall.ownerId);
      if (owner) {
        const dmg = applySkillDamage(ball, owner, MIRROR_WALL.enemyHitDamage, { allowOfflineSource: true });
        if (dmg && outHits) {
          outHits.push(dmg);
        }
        if (owner.inPlay && ball.invincibleRemain <= 0) {
          const ledgerGain = wall.branch === 'a' ? 22 : MIRROR_WALL.enemyHitLedger;
          owner.mirrorLedger += ledgerGain;
          spawnMirrorRefractAbsorb(owner.id, closestX, closestY, ledgerGain);
        }
      }
      if (wall.branch === 'b' && ball.invincibleRemain <= 0) {
        ball.stunRemain = Math.max(ball.stunRemain, 0.5);
      }
    }
  }
  spawnMirrorWallBounce(wall.ownerId, closestX, closestY, nx, ny, ally);
  return true;
}

export function resolveAllMirrorWalls(
  ball: BallBody,
  riders: readonly BallBody[] = [],
  outHits?: CollisionHit[],
): boolean {
  let hit = false;
  for (const wall of listMirrorWalls()) {
    if (resolveMirrorWallHit(ball, wall, riders, outHits)) {
      hit = true;
    }
  }
  return hit;
}
