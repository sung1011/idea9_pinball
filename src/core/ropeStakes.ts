import { openActiveRam, type BallBody, type TeamId } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { WELL_STAKE } from '../heroes/wellKit';
import { applySkillDamage } from './skillHits';
import { bounceAlongInwardNormal } from './wallBounce';
import { spawnStakeBounce } from './wellSkillFx';

export type RopeStake = {
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  radius: number;
  remain: number;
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

export function tickStake(ownerId: number, dt: number): void {
  const stake = stakes.get(ownerId);
  if (!stake) {
    return;
  }
  const step = Math.max(0, dt);
  stake.remain -= step;
  if (stake.remain <= 0) {
    stakes.delete(ownerId);
  }
}

export function tickAllStakeIcds(dt: number): void {
  const step = Math.max(0, dt);
  if (step <= 0) {
    return;
  }
  for (const stake of stakes.values()) {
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
): RopeStake {
  const stake: RopeStake = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x,
    y,
    radius: WELL_STAKE.radius,
    remain: WELL_STAKE.duration,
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
    openActiveRam(ball);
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
