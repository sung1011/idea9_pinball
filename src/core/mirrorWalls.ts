import { openActiveRam, type BallBody, type TeamId } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { MIRROR_WALL } from '../heroes/mirrorKit';
import {
  spawnMirrorBurst,
  spawnMirrorRefractAbsorb,
  spawnMirrorWallBounce,
} from './mirrorSkillFx';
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

export const MIRROR_WALL_SANCTUARY = {
  healRadius: 4.2,
  healAmount: 16,
  ledgerGain: 24,
  counterBoltDamage: 20,
  interceptIcd: 0.55,
} as const;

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

function pulseSanctuaryHeal(
  wall: MirrorWall,
  cx: number,
  cy: number,
  riders: readonly BallBody[],
): void {
  for (const r of riders) {
    if (!r.inPlay || !isWallAlly(r, wall)) {
      continue;
    }
    if (Math.hypot(r.x - cx, r.y - cy) <= MIRROR_WALL_SANCTUARY.healRadius + r.radius) {
      r.hp = Math.min(r.maxHp, r.hp + MIRROR_WALL_SANCTUARY.healAmount);
    }
  }
}

function segmentsIntersect2D(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const ccw = (px: number, py: number, qx: number, qy: number, rx: number, ry: number): number =>
    (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const d1 = ccw(ax, ay, bx, by, cx, cy);
  const d2 = ccw(ax, ay, bx, by, dx, dy);
  const d3 = ccw(cx, cy, dx, dy, ax, ay);
  const d4 = ccw(cx, cy, dx, dy, bx, by);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  return false;
}

/**
 * 镜卫 4B【圣光吸弹壁】截弹与反击：
 * 当敌方飞梭、回旋风镰或反照光束穿过/撞上己方 4B 圣光镜壁时，
 * 立即吸收摧毁敌方弹道、为镜卫记入 +24 账本、对 4.2 格内友军脉冲回复 16 血，
 * 并朝出手敌骑射出一道 20 伤圣光反击束！
 */
export function interceptProjectileByMirrorWall(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  attackerId: number,
  attackerTeam: TeamId | undefined,
  riders: readonly BallBody[],
  outHits?: CollisionHit[],
): boolean {
  for (const wall of listMirrorWalls()) {
    if (wall.branch !== 'b') {
      continue;
    }
    if (attackerId === wall.ownerId) {
      continue;
    }
    if (wall.ownerTeam && attackerTeam && wall.ownerTeam === attackerTeam) {
      continue;
    }
    const hitEnd = distToSegment(x1, y1, wall.x0, wall.y0, wall.x1, wall.y1) <= wall.halfWidth + 0.55;
    const hitCross = segmentsIntersect2D(x0, y0, x1, y1, wall.x0, wall.y0, wall.x1, wall.y1);
    if (!hitEnd && !hitCross) {
      continue;
    }
    const cx = (wall.x0 + wall.x1) * 0.5;
    const cy = (wall.y0 + wall.y1) * 0.5;
    const owner = riders.find((r) => r.id === wall.ownerId);
    const attacker = riders.find((r) => r.id === attackerId);
    const icd = wall.enemyHitIcds.get(attackerId) ?? 0;
    if (icd <= 0) {
      wall.enemyHitIcds.set(attackerId, MIRROR_WALL_SANCTUARY.interceptIcd);
      if (owner && owner.inPlay) {
        owner.mirrorLedger = Math.min(90, owner.mirrorLedger + MIRROR_WALL_SANCTUARY.ledgerGain);
        spawnMirrorRefractAbsorb(owner.id, cx, cy, MIRROR_WALL_SANCTUARY.ledgerGain);
      }
      pulseSanctuaryHeal(wall, cx, cy, riders);
      if (owner && attacker && attacker.inPlay && attacker.invincibleRemain <= 0) {
        const bolt = applySkillDamage(attacker, owner, MIRROR_WALL_SANCTUARY.counterBoltDamage, {
          allowOfflineSource: true,
        });
        if (bolt && outHits) {
          outHits.push(bolt);
        }
        spawnMirrorBurst({
          kind: 'reflectBeam',
          ownerId: owner.id,
          x0: cx,
          y0: cy,
          x1: attacker.x,
          y1: attacker.y,
          spent: MIRROR_WALL_SANCTUARY.counterBoltDamage,
          cap: 78,
          remain: 0.32,
          life: 0.32,
        });
      }
    }
    spawnMirrorWallBounce(wall.ownerId, cx, cy, 0, -1, false);
    return true;
  }
  return false;
}

/**
 * 薄胶囊圣镜壁：
 * - 敌方撞壁：物理反弹 + 受到镜面反震伤害并为镜卫记入圣镜账本（4B【圣光吸弹壁】额外脉冲疗友 +16 并入账 24）；
 * - 己方撞壁：基础/4A/4B 保持物理反弹护阵（不再抄袭折星的 9.2 速弹射板；仅铁蹄狂飙竞速赛道保留提速门效果）。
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
    if (ironRallyTrackEnabled()) {
      openActiveRam(ball);
      ensureRallyBuff(ball).mirrorBoostRemain = RALLY_MIRROR_WALL_BOOST_SEC;
      const spd = Math.hypot(ball.vx, ball.vy);
      if (spd > 0.2 && spd < RALLY_MIRROR_WALL_BOOST_SPEED) {
        const dir = unitVec(ball.vx, ball.vy);
        if (dir) {
          ball.vx = dir.x * RALLY_MIRROR_WALL_BOOST_SPEED;
          ball.vy = dir.y * RALLY_MIRROR_WALL_BOOST_SPEED;
          ball.allowOverCap = true;
        }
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
          const ledgerGain =
            wall.branch === 'b'
              ? MIRROR_WALL_SANCTUARY.ledgerGain
              : wall.branch === 'a'
                ? 22
                : MIRROR_WALL.enemyHitLedger;
          owner.mirrorLedger += ledgerGain;
          spawnMirrorRefractAbsorb(owner.id, closestX, closestY, ledgerGain);
        }
      }
      if (wall.branch === 'b' && ball.invincibleRemain <= 0) {
        ball.stunRemain = Math.max(ball.stunRemain, 0.5);
        pulseSanctuaryHeal(wall, closestX, closestY, riders);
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
