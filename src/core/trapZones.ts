import type { BallBody, TeamId } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { RING_TRAP } from '../heroes/ringKit';
import { spawnTrapRimSlam } from './ringSkillFx';
import { applySkillDamage } from './skillHits';
import type { TechBranch } from './techIds';
import { ironRallyTrackEnabled, resolveArenaObstacles } from './wallBounce';

const RIM_EPS = 1e-8;

export type TrapZone = {
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  radius: number;
  remain: number;
  branch?: TechBranch;
  /** 已进圈的敌；圈在期间出不去。 */
  containedIds: Set<number>;
  /** 敌骑撞击圈壁电击冷却与累计次数 */
  shockIcds: Map<number, number>;
  shockCounts: Map<number, number>;
  /** 已享受过本次囚环磁轨弹射加速的我方骑手 */
  boostedAllyIds: Set<number>;
};

const zones = new Map<number, TrapZone>();

function isEnemyOfZone(zone: TrapZone, ball: Pick<BallBody, 'id' | 'team'>): boolean {
  if (zone.ownerId === ball.id) {
    return false;
  }
  if (zone.ownerTeam && ball.team && zone.ownerTeam === ball.team) {
    return false;
  }
  return true;
}

export function setTrapZone(
  zone: Omit<TrapZone, 'containedIds' | 'shockIcds' | 'shockCounts' | 'boostedAllyIds'> & {
    containedIds?: Set<number>;
  },
): void {
  zones.set(zone.ownerId, {
    ...zone,
    remain: ironRallyTrackEnabled() ? zone.remain * 0.75 : zone.remain,
    containedIds: zone.containedIds ?? new Set(),
    shockIcds: new Map(),
    shockCounts: new Map(),
    boostedAllyIds: new Set(),
  });
}

export function clearTrapZone(ownerId: number): void {
  zones.delete(ownerId);
}

export function resetTrapZones(): void {
  zones.clear();
}

export function tickTrapZone(
  ownerId: number,
  dt: number,
  owner?: BallBody,
  roster?: readonly BallBody[],
): CollisionHit[] {
  const zone = zones.get(ownerId);
  if (!zone) {
    return [];
  }
  const step = Math.max(0, dt);
  zone.remain -= step;
  if (zone.remain <= 0) {
    zones.delete(ownerId);
    return [];
  }
  const hits: CollisionHit[] = [];
  if (zone.branch === 'a' && owner && roster && step > 0) {
    const cageDps = owner.archetypeApplied ? 14 : 10;
    for (const ball of roster) {
      if (!ball.inPlay || !isEnemyOfZone(zone, ball)) {
        continue;
      }
      if (isInsideTrap(zone, ball.x, ball.y)) {
        const dmg = applySkillDamage(ball, owner, cageDps * step, { allowOfflineSource: true });
        if (dmg) {
          hits.push(dmg);
        }
      }
    }
  }
  return hits;
}

export function tickAllTrapZoneIcds(dt: number): void {
  const step = Math.max(0, dt);
  if (step <= 0) {
    return;
  }
  for (const zone of zones.values()) {
    for (const [id, cd] of [...zone.shockIcds.entries()]) {
      const next = cd - step;
      if (next <= 0) {
        zone.shockIcds.delete(id);
      } else {
        zone.shockIcds.set(id, next);
      }
    }
  }
}

export function listTrapZones(): TrapZone[] {
  return [...zones.values()].filter((zone) => zone.remain > 0);
}

export function isInsideTrap(zone: TrapZone, x: number, y: number): boolean {
  return Math.hypot(x - zone.x, y - zone.y) <= zone.radius;
}

/** 敌方困圈内：禁位移技。友军不受困；外进圈不挡。 */
export function isInEnemyTrap(ball: Pick<BallBody, 'id' | 'x' | 'y' | 'team'>): boolean {
  for (const zone of zones.values()) {
    if (zone.remain <= 0 || !isEnemyOfZone(zone, ball)) {
      continue;
    }
    if (isInsideTrap(zone, ball.x, ball.y)) {
      return true;
    }
  }
  return false;
}

/** 敌在困圈内强开位移被惩罚时触发紫电锁链反震闪光。 */
export function flashEnemyTrapBlock(ball: Pick<BallBody, 'id' | 'x' | 'y' | 'team'>): void {
  for (const zone of zones.values()) {
    if (zone.remain <= 0 || !isEnemyOfZone(zone, ball)) {
      continue;
    }
    if (isInsideTrap(zone, ball.x, ball.y)) {
      const dx = ball.x - zone.x;
      const dy = ball.y - zone.y;
      const dist = Math.hypot(dx, dy);
      const nx = dist > RIM_EPS ? dx / dist : 1;
      const ny = dist > RIM_EPS ? dy / dist : 0;
      spawnTrapRimSlam(
        zone.ownerId,
        ball.id,
        zone.x,
        zone.y,
        zone.x + nx * zone.radius,
        zone.y + ny * zone.radius,
        nx,
        ny,
        zone.radius,
      );
      return;
    }
  }
}

/** 把当前在圈内的敌记进 containedIds；外进圈后也关死。 */
export function markTrapOccupants(balls: readonly Pick<BallBody, 'id' | 'x' | 'y' | 'team' | 'inPlay'>[]): void {
  for (const zone of zones.values()) {
    if (zone.remain <= 0) {
      continue;
    }
    for (const ball of balls) {
      if (!ball.inPlay || !isEnemyOfZone(zone, ball)) {
        continue;
      }
      if (isInsideTrap(zone, ball.x, ball.y)) {
        zone.containedIds.add(ball.id);
      }
    }
  }
}

function clampToRim(ball: BallBody, zone: TrapZone): boolean {
  const dx = ball.x - zone.x;
  const dy = ball.y - zone.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= zone.radius + RIM_EPS) {
    return false;
  }
  if (dist < RIM_EPS) {
    ball.x = zone.x + zone.radius;
    ball.y = zone.y;
    spawnTrapRimSlam(zone.ownerId, ball.id, zone.x, zone.y, ball.x, ball.y, 1, 0, zone.radius);
    return true;
  }
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x = zone.x + nx * zone.radius;
  ball.y = zone.y + ny * zone.radius;
  const outward = ball.vx * nx + ball.vy * ny;
  if (outward > 0) {
    ball.vx -= outward * nx;
    ball.vy -= outward * ny;
  }
  spawnTrapRimSlam(zone.ownerId, ball.id, zone.x, zone.y, ball.x, ball.y, nx, ny, zone.radius);
  return true;
}

/**
 * 物理关死 + 撞环电击（4B【双极共鸣笼】：敌骑撞环触发电击时，向 3.8 格内周围敌骑传导 18 点共鸣电弧并将 4.6 格内敌骑向笼心拉扯 1.2 格）。
 */
export function resolveTrapCages(
  balls: readonly BallBody[],
  outHits?: CollisionHit[],
  outRimHitIds?: Set<number>,
): boolean {
  markTrapOccupants(balls);
  let hit = false;
  for (const zone of zones.values()) {
    if (zone.remain <= 0) {
      continue;
    }
    const owner = outHits ? balls.find((b) => b.id === zone.ownerId) : undefined;
    for (const ball of balls) {
      if (!ball.inPlay) {
        continue;
      }
      if (!isEnemyOfZone(zone, ball)) {
        continue;
      }
      if (!zone.containedIds.has(ball.id)) {
        continue;
      }
      if (ironRallyTrackEnabled() && ball.invincibleRemain > 0) {
        continue;
      }
      if (clampToRim(ball, zone)) {
        hit = true;
        outRimHitIds?.add(ball.id);
        if (outHits && owner) {
          const used = zone.shockCounts.get(ball.id) ?? 0;
          const icd = zone.shockIcds.get(ball.id) ?? 0;
          if (used < RING_TRAP.maxRimShocks && icd <= 0) {
            zone.shockIcds.set(ball.id, RING_TRAP.rimShockIcd);
            zone.shockCounts.set(ball.id, used + 1);
            const shockDmg = zone.branch === 'a' ? 22 : RING_TRAP.rimShockDamage;
            const dmg = applySkillDamage(ball, owner, shockDmg, { allowOfflineSource: true });
            if (dmg) {
              outHits.push(dmg);
            }
            if (zone.branch === 'b') {
              for (const other of balls) {
                if (!other.inPlay || other.id === ball.id || !isEnemyOfZone(zone, other)) {
                  continue;
                }
                const dx = zone.x - other.x;
                const dy = zone.y - other.y;
                const dist = Math.hypot(dx, dy);
                if (dist <= 3.8 + other.radius) {
                  const arc = applySkillDamage(other, owner, 18, { allowOfflineSource: true });
                  if (arc) {
                    outHits.push(arc);
                  }
                }
                if (
                  dist > zone.radius * 0.5 &&
                  dist <= 4.6 + other.radius &&
                  other.invincibleRemain <= 0 &&
                  !other.pinLocked &&
                  other.pveRole !== 'boss'
                ) {
                  const pull = Math.min(1.2, dist - 0.5);
                  other.x += (dx / dist) * pull;
                  other.y += (dy / dist) * pull;
                  resolveArenaObstacles(other);
                }
              }
            }
          }
        }
      }
    }
  }
  return hit;
}
