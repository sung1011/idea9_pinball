import { openActiveRam, type BallBody, type TeamId } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { WELL_STAKE } from '../heroes/wellKit';
import { applySkillDamage } from './skillHits';
import { unitVec } from './skillQuery';
import type { TechBranch } from './techIds';
import { bounceAlongInwardNormal, ironRallyTrackEnabled } from './wallBounce';
import { spawnStakeBounce } from './wellSkillFx';

export type RopeStake = {
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  radius: number;
  remain: number;
  branch?: TechBranch;
  allyRefundIcd?: number;
  enemyHitIcds: Map<number, number>;
};

const EPS = 1e-8;
const stakes = new Map<number, RopeStake>();

export function setStake(
  stake: Omit<RopeStake, 'enemyHitIcds'> & { enemyHitIcds?: Map<number, number> },
): void {
  stakes.set(stake.ownerId, {
    ...stake,
    enemyHitIcds: stake.enemyHitIcds ?? new Map(),
  });
}

export function clearStake(ownerId: number): void {
  stakes.delete(ownerId);
}

export function resetStakes(): void {
  stakes.clear();
}

export function tickStake(
  ownerId: number,
  dt: number,
  owner?: BallBody,
  roster?: readonly BallBody[],
): CollisionHit[] {
  const stake = stakes.get(ownerId);
  if (!stake) {
    return [];
  }
  const step = Math.max(0, dt);
  stake.remain -= step;
  if (stake.remain <= 0) {
    stakes.delete(ownerId);
    return [];
  }
  const hits: CollisionHit[] = [];
  if (stake.branch === 'a' && owner && roster && step > 0) {
    for (const ball of roster) {
      if (!ball.inPlay || ball.invincibleRemain > 0 || isStakeAlly(ball, stake)) {
        continue;
      }
      if (Math.hypot(ball.x - stake.x, ball.y - stake.y) <= 2.2 + ball.radius) {
        const dmg = applySkillDamage(ball, owner, 8 * step, { allowOfflineSource: true });
        if (dmg) {
          hits.push(dmg);
        }
      }
    }
  }
  return hits;
}

export function tickAllStakeIcds(dt: number): void {
  const step = Math.max(0, dt);
  if (step <= 0) {
    return;
  }
  for (const stake of stakes.values()) {
    if (stake.allyRefundIcd && stake.allyRefundIcd > 0) {
      stake.allyRefundIcd = Math.max(0, stake.allyRefundIcd - step);
    }
    for (const [id, cd] of [...stake.enemyHitIcds.entries()]) {
      const next = cd - step;
      if (next <= 0) {
        stake.enemyHitIcds.delete(id);
      } else {
        stake.enemyHitIcds.set(id, next);
      }
    }
  }
}

export function getStake(ownerId: number): RopeStake | null {
  const stake = stakes.get(ownerId);
  return stake && stake.remain > 0 ? stake : null;
}

export function listStakes(): RopeStake[] {
  return [...stakes.values()].filter((stake) => stake.remain > 0);
}

export function placeStake(
  owner: Pick<BallBody, 'id' | 'team'>,
  x: number,
  y: number,
  branch?: TechBranch,
): RopeStake {
  const stake: RopeStake = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x,
    y,
    radius: WELL_STAKE.radius,
    remain:
      (WELL_STAKE.duration + (branch === 'a' ? 2.5 : 0)) *
      (ironRallyTrackEnabled() ? 0.75 : 1),
    branch,
    allyRefundIcd: 0,
    enemyHitIcds: new Map(),
  };
  setStake(stake);
  return stake;
}

function isStakeAlly(ball: Pick<BallBody, 'id' | 'team'>, stake: RopeStake): boolean {
  if (ball.id === stake.ownerId) {
    return true;
  }
  return !!stake.ownerTeam && !!ball.team && stake.ownerTeam === ball.team;
}

/** 撞桩按壁反弹；己方（含自己）撞桩开 0.25s 主动撞窗；敌骑撞桩额外受反震木刺伤。 */
export function resolveStakeHit(
  ball: BallBody,
  stake: RopeStake,
  riders: readonly BallBody[] = [],
  outHits?: CollisionHit[],
): boolean {
  if (!isStakeAlly(ball, stake) && ironRallyTrackEnabled() && ball.invincibleRemain > 0) {
    return false;
  }
  const dx = ball.x - stake.x;
  const dy = ball.y - stake.y;
  let dist = Math.hypot(dx, dy);
  const minDist = ball.radius + stake.radius;
  if (dist >= minDist) {
    return false;
  }

  let nx: number;
  let ny: number;
  if (dist < EPS) {
    nx = 1;
    ny = 0;
    dist = 0;
  } else {
    nx = dx / dist;
    ny = dy / dist;
  }

  ball.x = stake.x + nx * minDist;
  ball.y = stake.y + ny * minDist;
  bounceAlongInwardNormal(ball, nx, ny);
  const ally = isStakeAlly(ball, stake);
  if (ally) {
    if (stake.branch === 'b') {
      openActiveRam(ball);
      const dir = unitVec(ball.vx, ball.vy) ?? { x: nx, y: ny };
      const spd = Math.max(Math.hypot(ball.vx, ball.vy), 9.4);
      ball.vx = dir.x * spd;
      ball.vy = dir.y * spd;
      ball.allowOverCap = true;
      if ((stake.allyRefundIcd ?? 0) <= 0) {
        stake.allyRefundIcd = 0.4;
        const refOwner =
          ball.id === stake.ownerId ? ball : riders.find((r) => r.id === stake.ownerId);
        if (refOwner) {
          const q = refOwner.pendingSlotCdRefunds ?? [0, 0, 0, 0];
          q[3] += 3.0;
          refOwner.pendingSlotCdRefunds = q;
        }
      }
    }
  } else if (riders.length > 0 && riders.some((r) => r.id === ball.id)) {
    const icd = stake.enemyHitIcds.get(ball.id) ?? 0;
    if (icd <= 0) {
      stake.enemyHitIcds.set(ball.id, WELL_STAKE.enemyBounceIcd);
      const owner = riders.find((r) => r.id === stake.ownerId);
      if (owner) {
        const dmg = applySkillDamage(ball, owner, WELL_STAKE.enemyBounceDamage, { allowOfflineSource: true });
        if (dmg && outHits) {
          outHits.push(dmg);
        }
      }
    }
  }
  spawnStakeBounce(stake.ownerId, stake.x, stake.y, nx, ny, ally);
  return true;
}

export function resolveAllStakes(
  ball: BallBody,
  riders: readonly BallBody[] = [],
  outHits?: CollisionHit[],
): boolean {
  let hit = false;
  for (const stake of listStakes()) {
    if (resolveStakeHit(ball, stake, riders, outHits)) {
      hit = true;
    }
  }
  return hit;
}
