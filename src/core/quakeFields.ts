import {
  arenaHeight,
  arenaWidth,
  isLargeArenaEnabled,
  LARGE_MAP_POST_RADIUS,
  LARGE_MAP_POSTS,
} from './arenaBounds';
import type { BallBody, TeamId } from './ballBody';
import {
  EIGHT_KILL_POST_RADIUS,
  LEFT_JOUST_POST,
  LEFT_PILLAR,
  PILLAR_HEIGHT,
  PILLAR_WIDTH,
  POLO_FIELD_OBSTACLES,
  POLO_GOAL_POSTS,
  POLO_POST_RADIUS,
  RIGHT_JOUST_POST,
  RIGHT_PILLAR,
} from './constants';
import { QUAKE_FISSURE, QUAKE_ULT } from '../heroes/quakeKit';
import { clearMirrorWall, listMirrorWalls } from './mirrorWalls';
import { clearStake, listStakes } from './ropeStakes';
import { distToSegment } from './skillQuery';
import {
  clearArcBeacon,
  clearChainTotem,
  clearNailAnchor,
  listArcBeacons,
  listChainTotems,
  listNailAnchors,
} from './tacticalMarkers';
import { listTrapZones } from './trapZones';
import {
  arenaPillarsEnabled,
  eightKillPostsEnabled,
  royalPoloPostsEnabled,
} from './wallBounce';

const TIME_EPS = 1e-7;

export type QuakeFissureZone = {
  ownerId: number;
  ownerTeam?: TeamId;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  halfWidth: number;
  remain: number;
  duration: number;
  allyBoostSpeed?: number;
};

export type QuakeRubbleZone = {
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  radius: number;
  remain: number;
  duration: number;
};

export type QuakeBurstFx =
  | {
      kind: 'swingArc';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      radius: number;
      halfRad: number;
      remain: number;
      life: number;
    }
  | {
      kind: ' crater' | 'crater';
      ownerId: number;
      x: number;
      y: number;
      radius: number;
      isUlt?: boolean;
      remain: number;
      life: number;
    }
  | {
      kind: 'roarWave';
      ownerId: number;
      x: number;
      y: number;
      radius: number;
      remain: number;
      life: number;
    };

const fissures: QuakeFissureZone[] = [];
const rubbles: QuakeRubbleZone[] = [];
const bursts: QuakeBurstFx[] = [];

function isEnemyTeam(ownerId: number, ownerTeam: TeamId | undefined, otherId: number, otherTeam?: TeamId): boolean {
  if (ownerId === otherId) {
    return false;
  }
  if (ownerTeam && otherTeam && ownerTeam === otherTeam) {
    return false;
  }
  return true;
}

export function spawnQuakeFissure(
  owner: Pick<BallBody, 'id' | 'team'>,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  opts?: { duration?: number; allyBoostSpeed?: number },
): QuakeFissureZone {
  const duration = opts?.duration ?? QUAKE_FISSURE.groundDuration;
  const z: QuakeFissureZone = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x0,
    y0,
    x1,
    y1,
    halfWidth: QUAKE_FISSURE.halfWidth,
    remain: duration,
    duration,
    allyBoostSpeed: opts?.allyBoostSpeed,
  };
  fissures.push(z);
  return z;
}

export function spawnQuakeRubble(
  owner: Pick<BallBody, 'id' | 'team'>,
  x: number,
  y: number,
  opts?: { radius?: number; duration?: number },
): QuakeRubbleZone {
  const duration = opts?.duration ?? QUAKE_ULT.rubbleDuration;
  const r: QuakeRubbleZone = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x,
    y,
    radius: opts?.radius ?? QUAKE_ULT.quakeRadius,
    remain: duration,
    duration,
  };
  rubbles.push(r);
  return r;
}

export function spawnQuakeBurst(fx: QuakeBurstFx): void {
  bursts.push(fx);
}

export function listQuakeFissures(): readonly QuakeFissureZone[] {
  return fissures;
}

export function listQuakeRubbles(): readonly QuakeRubbleZone[] {
  return rubbles;
}

export function listQuakeBursts(): readonly QuakeBurstFx[] {
  return bursts;
}

export function resetQuakeFields(): void {
  fissures.length = 0;
  rubbles.length = 0;
  bursts.length = 0;
}

/**
 * 检测岩裂震波是否命中敌方战术路障或场地柱/墙：
 * - 敌方镜壁 / 索桩 / 铁锚路障 / 圣链信标 / 雷影信标：直接一锤震碎移除并记录余震中心；
 * - 场地固定矮柱 / 折返圆桩 / 边界石墙：不破坏地形，但传导激发余震！
 */
export function shatterObstaclesAlongFissure(
  caster: Pick<BallBody, 'id' | 'team'>,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  halfWidth: number,
): { points: Array<{ x: number; y: number }>; shatteredCount: number } {
  const points: Array<{ x: number; y: number }> = [];
  let shatteredCount = 0;

  for (const wall of listMirrorWalls()) {
    if (!isEnemyTeam(caster.id, caster.team, wall.ownerId, wall.ownerTeam)) {
      continue;
    }
    const wx = (wall.x0 + wall.x1) * 0.5;
    const wy = (wall.y0 + wall.y1) * 0.5;
    const hitMid = distToSegment(wx, wy, x0, y0, x1, y1) <= halfWidth + 1.1;
    const hitEnd0 = distToSegment(wall.x0, wall.y0, x0, y0, x1, y1) <= halfWidth + 0.45;
    const hitEnd1 = distToSegment(wall.x1, wall.y1, x0, y0, x1, y1) <= halfWidth + 0.45;
    if (hitMid || hitEnd0 || hitEnd1) {
      clearMirrorWall(wall.ownerId);
      points.push({ x: wx, y: wy });
      shatteredCount += 1;
    }
  }

  for (const stake of listStakes()) {
    if (!isEnemyTeam(caster.id, caster.team, stake.ownerId, stake.ownerTeam)) {
      continue;
    }
    if (distToSegment(stake.x, stake.y, x0, y0, x1, y1) <= halfWidth + stake.radius + 0.35) {
      clearStake(stake.ownerId);
      points.push({ x: stake.x, y: stake.y });
      shatteredCount += 1;
    }
  }

  for (const anchor of listNailAnchors()) {
    if (!isEnemyTeam(caster.id, caster.team, anchor.ownerId, anchor.ownerTeam)) {
      continue;
    }
    if (distToSegment(anchor.x, anchor.y, x0, y0, x1, y1) <= halfWidth + anchor.radius + 0.35) {
      clearNailAnchor(anchor.ownerId);
      points.push({ x: anchor.x, y: anchor.y });
      shatteredCount += 1;
    }
  }

  for (const totem of listChainTotems()) {
    if (!isEnemyTeam(caster.id, caster.team, totem.ownerId, totem.ownerTeam)) {
      continue;
    }
    if (distToSegment(totem.x, totem.y, x0, y0, x1, y1) <= halfWidth + 0.9) {
      clearChainTotem(totem.ownerId);
      points.push({ x: totem.x, y: totem.y });
      shatteredCount += 1;
    }
  }

  for (const beacon of listArcBeacons()) {
    if (!isEnemyTeam(caster.id, caster.team, beacon.ownerId, beacon.ownerTeam)) {
      continue;
    }
    if (distToSegment(beacon.x, beacon.y, x0, y0, x1, y1) <= halfWidth + 0.9) {
      clearArcBeacon(beacon.ownerId);
      points.push({ x: beacon.x, y: beacon.y });
      shatteredCount += 1;
    }
  }

  // 场地固定柱与边墙传导余震
  if (arenaPillarsEnabled()) {
    const pr = Math.max(PILLAR_WIDTH, PILLAR_HEIGHT) * 0.5;
    for (const p of [LEFT_PILLAR, RIGHT_PILLAR]) {
      if (distToSegment(p.x, p.y, x0, y0, x1, y1) <= halfWidth + pr) {
        points.push({ x: p.x, y: p.y });
      }
    }
  }
  if (eightKillPostsEnabled()) {
    for (const p of [LEFT_JOUST_POST, RIGHT_JOUST_POST]) {
      if (distToSegment(p.x, p.y, x0, y0, x1, y1) <= halfWidth + EIGHT_KILL_POST_RADIUS) {
        points.push({ x: p.x, y: p.y });
      }
    }
  }
  if (royalPoloPostsEnabled()) {
    for (const p of POLO_GOAL_POSTS) {
      if (distToSegment(p.x, p.y, x0, y0, x1, y1) <= halfWidth + POLO_POST_RADIUS) {
        points.push({ x: p.x, y: p.y });
      }
    }
    for (const obs of POLO_FIELD_OBSTACLES) {
      if (distToSegment(obs.x, obs.y, x0, y0, x1, y1) <= halfWidth + obs.radius) {
        points.push({ x: obs.x, y: obs.y });
      }
    }
  }
  if (isLargeArenaEnabled()) {
    for (const p of LARGE_MAP_POSTS) {
      if (distToSegment(p.x, p.y, x0, y0, x1, y1) <= halfWidth + LARGE_MAP_POST_RADIUS) {
        points.push({ x: p.x, y: p.y });
      }
    }
  }

  const w = arenaWidth();
  const h = arenaHeight();
  if (x1 <= 0.65 || x1 >= w - 0.65 || y1 <= 0.65 || y1 >= h - 0.65) {
    points.push({
      x: Math.max(0.6, Math.min(w - 0.6, x1)),
      y: Math.max(0.6, Math.min(h - 0.6, y1)),
    });
  }

  return { points, shatteredCount };
}

/** 判断踏岳腾空路径上是否跨越了任意场地障碍或敌我路障（用于【裂岳踏破】强化返还冷却）。 */
export function segmentCrossesAnyObstacle(x0: number, y0: number, x1: number, y1: number): boolean {
  const pad = 1.15;
  if (arenaPillarsEnabled()) {
    for (const p of [LEFT_PILLAR, RIGHT_PILLAR]) {
      if (distToSegment(p.x, p.y, x0, y0, x1, y1) <= pad + PILLAR_WIDTH * 0.45) {
        return true;
      }
    }
  }
  if (eightKillPostsEnabled()) {
    for (const p of [LEFT_JOUST_POST, RIGHT_JOUST_POST]) {
      if (distToSegment(p.x, p.y, x0, y0, x1, y1) <= pad + EIGHT_KILL_POST_RADIUS) {
        return true;
      }
    }
  }
  if (isLargeArenaEnabled()) {
    for (const p of LARGE_MAP_POSTS) {
      if (distToSegment(p.x, p.y, x0, y0, x1, y1) <= pad + LARGE_MAP_POST_RADIUS) {
        return true;
      }
    }
  }
  for (const wall of listMirrorWalls()) {
    const wx = (wall.x0 + wall.x1) * 0.5;
    const wy = (wall.y0 + wall.y1) * 0.5;
    if (distToSegment(wx, wy, x0, y0, x1, y1) <= pad + 1.1) {
      return true;
    }
  }
  for (const stake of listStakes()) {
    if (distToSegment(stake.x, stake.y, x0, y0, x1, y1) <= pad + stake.radius) {
      return true;
    }
  }
  for (const anchor of listNailAnchors()) {
    if (distToSegment(anchor.x, anchor.y, x0, y0, x1, y1) <= pad + anchor.radius) {
      return true;
    }
  }
  for (const trap of listTrapZones()) {
    if (distToSegment(trap.x, trap.y, x0, y0, x1, y1) <= trap.radius + 0.5) {
      return true;
    }
  }
  return false;
}

export function tickQuakeFields(balls: readonly BallBody[], dt: number): void {
  const step = Math.max(0, dt);
  if (step <= 0) {
    return;
  }

  for (let i = fissures.length - 1; i >= 0; i -= 1) {
    const f = fissures[i];
    f.remain -= step;
    if (f.remain <= TIME_EPS) {
      fissures.splice(i, 1);
      continue;
    }
    const drag = Math.pow(QUAKE_FISSURE.slowMul, step * 2.2);
    for (const b of balls) {
      if (!b.inPlay || b.airborneRemain > 0 || b.invincibleRemain > 0) {
        continue;
      }
      if (distToSegment(b.x, b.y, f.x0, f.y0, f.x1, f.y1) > f.halfWidth + b.radius * 0.65) {
        continue;
      }
      if (isEnemyTeam(f.ownerId, f.ownerTeam, b.id, b.team)) {
        b.vx *= drag;
        b.vy *= drag;
      } else if (b.id === f.ownerId && f.allyBoostSpeed && f.allyBoostSpeed > 0) {
        const curSpd = Math.hypot(b.vx, b.vy);
        if (curSpd > 0.2 && curSpd < f.allyBoostSpeed) {
          b.vx = (b.vx / curSpd) * f.allyBoostSpeed;
          b.vy = (b.vy / curSpd) * f.allyBoostSpeed;
          b.allowOverCap = true;
        }
      }
    }
  }

  for (let i = rubbles.length - 1; i >= 0; i -= 1) {
    const r = rubbles[i];
    r.remain -= step;
    if (r.remain <= TIME_EPS) {
      rubbles.splice(i, 1);
      continue;
    }
    const drag = Math.pow(QUAKE_ULT.rubbleSlowMul, step * 2.4);
    for (const b of balls) {
      if (!b.inPlay || b.airborneRemain > 0 || b.invincibleRemain > 0) {
        continue;
      }
      if (!isEnemyTeam(r.ownerId, r.ownerTeam, b.id, b.team)) {
        continue;
      }
      if (Math.hypot(b.x - r.x, b.y - r.y) <= r.radius + b.radius * 0.5) {
        b.vx *= drag;
        b.vy *= drag;
      }
    }
  }

  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    bursts[i].remain -= step;
    if (bursts[i].remain <= TIME_EPS) {
      bursts.splice(i, 1);
    }
  }
}
