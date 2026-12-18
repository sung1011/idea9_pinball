import {
  arenaHeight,
  arenaWidth,
  isLargeArenaEnabled,
  LARGE_MAP_POST_RADIUS,
  LARGE_MAP_POSTS,
} from './arenaBounds';
import {
  applyBurn,
  applyEchoMark,
  applyHealHot,
  applyPin,
  openActiveRam,
  type BallBody,
  type TeamId,
} from './ballBody';
import type { CollisionHit } from './collisionDamage';
import {
  ARENA_CORNER_RADIUS,
  BALL_RADIUS,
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
import { ARC_MARK } from '../heroes/arcKit';
import { CHAIN_HEAL } from '../heroes/chainKit';
import { NAIL_PIN } from '../heroes/nailKit';
import { spawnArcBurst } from './arcSkillFx';
import { listMirrorWalls } from './mirrorWalls';
import { spawnNailBurst } from './nailSkillFx';
import { listStakes } from './ropeStakes';
import { applySkillDamage } from './skillHits';
import { distToSegment } from './skillQuery';
import type { TechBranch } from './techIds';
import {
  arenaPillarsEnabled,
  bounceAlongInwardNormal,
  eightKillPostsEnabled,
  ironRallyTrackEnabled,
  royalPoloPostsEnabled,
} from './wallBounce';
import {
  RALLY_CENTER_ISLAND,
  RALLY_NORTH_DIVIDER,
  RALLY_WEST_POST,
} from './ironRallyShared';

const EPS = 1e-8;
const TIME_EPS = 1e-7;

export type ChainTotem = {
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  radius: number;
  remain: number;
  duration: number;
  branch?: TechBranch;
  firePulseCd?: number;
};

export type NailAnchorHazard = {
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  radius: number;
  remain: number;
  duration: number;
  branch?: TechBranch;
};

export type ArcBeacon = {
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  radius: number;
  remain: number;
  duration: number;
  branch?: TechBranch;
  pulseCd?: number;
};

const chainTotems = new Map<number, ChainTotem>();
const nailAnchors = new Map<number, NailAnchorHazard>();
const arcBeacons = new Map<number, ArcBeacon>();

function clampArenaPos(x: number, y: number, pad = BALL_RADIUS + 0.25): { x: number; y: number } {
  const w = arenaWidth();
  const h = arenaHeight();
  return {
    x: Math.max(pad, Math.min(w - pad, x)),
    y: Math.max(pad, Math.min(h - pad, y)),
  };
}

function isFriendly(ownerId: number, ownerTeam: TeamId | undefined, ball: Pick<BallBody, 'id' | 'team'>): boolean {
  if (ball.id === ownerId) {
    return true;
  }
  return !!ownerTeam && !!ball.team && ownerTeam === ball.team;
}

export function placeChainTotem(
  owner: Pick<BallBody, 'id' | 'team'>,
  x: number,
  y: number,
  branch?: TechBranch,
): ChainTotem {
  const pos = clampArenaPos(x, y, 1.15);
  const radius = CHAIN_HEAL.totemRadius + (branch === 'a' ? 0.8 : 0);
  const duration = CHAIN_HEAL.totemDuration + (branch === 'a' ? 2.0 : 0);
  const totem: ChainTotem = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x: pos.x,
    y: pos.y,
    radius,
    remain: duration,
    duration,
    branch,
    firePulseCd: branch === 'b' ? 0.05 : undefined,
  };
  chainTotems.set(owner.id, totem);
  return totem;
}

export function clearChainTotem(ownerId: number): void {
  chainTotems.delete(ownerId);
}

export function listChainTotems(): ChainTotem[] {
  return [...chainTotems.values()].filter((t) => t.remain > TIME_EPS);
}

export function placeNailAnchor(
  owner: Pick<BallBody, 'id' | 'team'>,
  x: number,
  y: number,
  branch?: TechBranch,
): NailAnchorHazard {
  const pos = clampArenaPos(x, y, 1.1);
  const radius = NAIL_PIN.hazardRadius + (branch === 'a' ? 0.35 : 0);
  const baseDur = branch === 'a' ? Math.max(NAIL_PIN.hazardDuration, 7.0) : NAIL_PIN.hazardDuration;
  const duration = ironRallyTrackEnabled() ? baseDur * 0.75 : baseDur;
  const anchor: NailAnchorHazard = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x: pos.x,
    y: pos.y,
    radius,
    remain: duration,
    duration,
    branch,
  };
  nailAnchors.set(owner.id, anchor);
  return anchor;
}

export function clearNailAnchor(ownerId: number): void {
  nailAnchors.delete(ownerId);
}

export function listNailAnchors(): NailAnchorHazard[] {
  return [...nailAnchors.values()].filter((a) => a.remain > TIME_EPS);
}

export function placeArcBeacon(
  owner: Pick<BallBody, 'id' | 'team'>,
  x: number,
  y: number,
  branch?: TechBranch,
): ArcBeacon {
  const pos = clampArenaPos(x, y, 1.15);
  const radius = ARC_MARK.beaconRadius + (branch === 'b' ? 1.0 : 0);
  const beacon: ArcBeacon = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x: pos.x,
    y: pos.y,
    radius,
    remain: ARC_MARK.beaconDuration,
    duration: ARC_MARK.beaconDuration,
    branch,
    pulseCd: 0,
  };
  arcBeacons.set(owner.id, beacon);
  return beacon;
}

export function getArcBeacon(ownerId: number): ArcBeacon | null {
  const b = arcBeacons.get(ownerId);
  return b && b.remain > TIME_EPS ? b : null;
}

export function consumeArcBeacon(ownerId: number): ArcBeacon | null {
  const b = getArcBeacon(ownerId);
  if (!b) {
    return null;
  }
  arcBeacons.delete(ownerId);
  return b;
}

export function clearArcBeacon(ownerId: number): void {
  arcBeacons.delete(ownerId);
}

export function listArcBeacons(): ArcBeacon[] {
  return [...arcBeacons.values()].filter((b) => b.remain > TIME_EPS);
}

export function resetTacticalMarkers(): void {
  chainTotems.clear();
  nailAnchors.clear();
  arcBeacons.clear();
}

/** 铁锚路障碰撞：己方借力反弹并开撞窗；敌骑踩中受重创滞速并销毁铁锚。 */
export function resolveAllNailAnchors(
  ball: BallBody,
  riders: readonly BallBody[] = [],
  outHits?: CollisionHit[],
): boolean {
  let hitAny = false;
  for (const anchor of listNailAnchors()) {
    const dx = ball.x - anchor.x;
    const dy = ball.y - anchor.y;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.radius + anchor.radius;
    if (dist >= minDist) {
      continue;
    }
    const ally = isFriendly(anchor.ownerId, anchor.ownerTeam, ball);
    const isRider = riders.some((r) => r.id === ball.id);
    if (!ally && isRider) {
      if (ball.invincibleRemain <= 0) {
        const owner = riders.find((r) => r.id === anchor.ownerId);
        if (owner) {
          const dmgAmt = anchor.branch === 'a' ? 22 : NAIL_PIN.hazardDamage;
          const hit = applySkillDamage(ball, owner, dmgAmt, { allowOfflineSource: true });
          if (hit && outHits) {
            outHits.push(hit);
          }
        }
        ball.vx *= NAIL_PIN.hazardSlowMul;
        ball.vy *= NAIL_PIN.hazardSlowMul;
        ball.gallopCharge = 0;
        if (anchor.branch === 'a') {
          applyPin(ball, 0.5, anchor.ownerTeam);
        }
        const nx = dist > EPS ? dx / dist : 1;
        const ny = dist > EPS ? dy / dist : 0;
        spawnNailBurst({
          kind: 'pinShatter',
          ownerId: anchor.ownerId,
          x: anchor.x,
          y: anchor.y,
          dirX: nx,
          dirY: ny,
          remain: 0.42,
          life: 0.42,
        });
        nailAnchors.delete(anchor.ownerId);
        hitAny = true;
      }
      continue;
    }

    const nx = dist > EPS ? dx / dist : 1;
    const ny = dist > EPS ? dy / dist : 0;
    ball.x = anchor.x + nx * minDist;
    ball.y = anchor.y + ny * minDist;
    bounceAlongInwardNormal(ball, nx, ny);
    if (ally) {
      openActiveRam(ball);
    }
    hitAny = true;
  }
  return hitAny;
}

/** 每帧推进圣链信标、铁锚路障寿命与雷影信标感应触发。 */
export function tickTacticalMarkers(balls: readonly BallBody[], dt: number): CollisionHit[] {
  const step = Math.max(0, dt);
  const hits: CollisionHit[] = [];

  for (const [ownerId, totem] of [...chainTotems.entries()]) {
    totem.remain -= step;
    if (totem.remain <= TIME_EPS) {
      chainTotems.delete(ownerId);
      continue;
    }
    const owner = balls.find((b) => b.id === ownerId);
    let nearestEnemy: BallBody | null = null;
    let nearestDist = Number.POSITIVE_INFINITY;
    for (const ball of balls) {
      if (!ball.inPlay) {
        continue;
      }
      const dist = Math.hypot(ball.x - totem.x, ball.y - totem.y);
      if (totem.branch === 'b' && !isFriendly(totem.ownerId, totem.ownerTeam, ball) && ball.invincibleRemain <= 0) {
        if (dist <= totem.radius + 1.4 && dist < nearestDist) {
          nearestDist = dist;
          nearestEnemy = ball;
        }
      }
      if (dist > totem.radius + ball.radius * 0.25) {
        continue;
      }
      if (isFriendly(totem.ownerId, totem.ownerTeam, ball)) {
        applyHealHot(ball, Math.max(ball.healDps, CHAIN_HEAL.totemHealDps), 0.28, totem.ownerId);
        ball.gallopCharge = Math.max(ball.gallopCharge, 0.45);
      } else if (ball.invincibleRemain <= 0) {
        applyBurn(ball, Math.max(ball.burnDps, CHAIN_HEAL.totemBurnDps), 0.35, totem.ownerId);
      }
    }
    if (totem.branch === 'b') {
      totem.firePulseCd = Math.max(0, (totem.firePulseCd ?? 0) - step);
      if (totem.firePulseCd <= TIME_EPS && nearestEnemy && owner) {
        totem.firePulseCd = 1.2;
        const dmg = applySkillDamage(nearestEnemy, owner, 12, { allowOfflineSource: true });
        if (dmg) {
          hits.push(dmg);
        }
      }
    }
  }

  for (const [ownerId, anchor] of [...nailAnchors.entries()]) {
    anchor.remain -= step;
    if (anchor.remain <= TIME_EPS) {
      nailAnchors.delete(ownerId);
    }
  }

  for (const [ownerId, beacon] of [...arcBeacons.entries()]) {
    beacon.remain -= step;
    if (beacon.remain <= TIME_EPS) {
      arcBeacons.delete(ownerId);
      continue;
    }
    if (beacon.pulseCd && beacon.pulseCd > 0) {
      beacon.pulseCd = Math.max(0, beacon.pulseCd - step);
      if (beacon.pulseCd > TIME_EPS) {
        continue;
      }
    }
    const owner = balls.find((b) => b.id === ownerId);
    for (const ball of balls) {
      if (!ball.inPlay || ball.invincibleRemain > 0 || isFriendly(ownerId, beacon.ownerTeam, ball)) {
        continue;
      }
      const dist = Math.hypot(ball.x - beacon.x, ball.y - beacon.y);
      if (dist <= beacon.radius + ball.radius * 0.25) {
        if (owner) {
          const dmg = applySkillDamage(ball, owner, ARC_MARK.openDamage, { allowOfflineSource: true });
          if (dmg) {
            hits.push(dmg);
          }
        }
        applyEchoMark(ball, ARC_MARK.duration, ownerId);
        if (beacon.branch === 'b') {
          ball.echoMarkSplashRadius = 2.6;
          ball.echoMarkSplashDamage = 18;
        }
        spawnArcBurst({
          kind: 'markCast',
          ownerId,
          x0: beacon.x,
          y0: beacon.y,
          x1: ball.x,
          y1: ball.y,
          remain: 0.38,
          life: 0.38,
        });
        if (beacon.branch === 'b') {
          beacon.pulseCd = 1.5;
        } else {
          arcBeacons.delete(ownerId);
        }
        break;
      }
    }
  }

  return hits;
}

function pointOutsideArena(x: number, y: number): boolean {
  const mapW = arenaWidth();
  const mapH = arenaHeight();
  const r = ARENA_CORNER_RADIUS;
  if (x <= 0.12 || x >= mapW - 0.12 || y <= 0.12 || y >= mapH - 0.12) {
    return true;
  }
  const inXMid = x >= r && x <= mapW - r;
  const inYMid = y >= r && y <= mapH - r;
  if (inXMid || inYMid) {
    return false;
  }
  const cx = x < r ? r : mapW - r;
  const cy = y < r ? r : mapH - r;
  return Math.hypot(x - cx, y - cy) >= r - 0.12;
}

function pointHitsObstacle(x: number, y: number): boolean {
  if (pointOutsideArena(x, y)) {
    return true;
  }
  if (arenaPillarsEnabled()) {
    const halfLen = (PILLAR_WIDTH - PILLAR_HEIGHT) / 2;
    const radius = PILLAR_HEIGHT / 2;
    for (const pillar of [LEFT_PILLAR, RIGHT_PILLAR]) {
      if (distToSegment(x, y, pillar.x - halfLen, pillar.y, pillar.x + halfLen, pillar.y) <= radius + 0.08) {
        return true;
      }
    }
  }
  if (eightKillPostsEnabled()) {
    for (const post of [LEFT_JOUST_POST, RIGHT_JOUST_POST]) {
      if (Math.hypot(x - post.x, y - post.y) <= EIGHT_KILL_POST_RADIUS + 0.08) {
        return true;
      }
    }
  }
  if (royalPoloPostsEnabled()) {
    for (const post of POLO_GOAL_POSTS) {
      if (Math.hypot(x - post.x, y - post.y) <= POLO_POST_RADIUS + 0.08) {
        return true;
      }
    }
    for (const obs of POLO_FIELD_OBSTACLES) {
      if (Math.hypot(x - obs.x, y - obs.y) <= obs.radius + 0.08) {
        return true;
      }
    }
  }
  if (ironRallyTrackEnabled()) {
    if (Math.hypot(x - RALLY_WEST_POST.x, y - RALLY_WEST_POST.y) <= RALLY_WEST_POST.radius + 0.08) {
      return true;
    }
    if (
      x >= RALLY_CENTER_ISLAND.minX &&
      x <= RALLY_CENTER_ISLAND.maxX &&
      y >= RALLY_CENTER_ISLAND.minY &&
      y <= RALLY_CENTER_ISLAND.maxY
    ) {
      return true;
    }
    if (
      x >= RALLY_NORTH_DIVIDER.minX &&
      x <= RALLY_NORTH_DIVIDER.maxX &&
      y >= RALLY_NORTH_DIVIDER.minY &&
      y <= RALLY_NORTH_DIVIDER.maxY
    ) {
      return true;
    }
  } else if (isLargeArenaEnabled()) {
    for (const post of LARGE_MAP_POSTS) {
      if (Math.hypot(x - post.x, y - post.y) <= LARGE_MAP_POST_RADIUS + 0.08) {
        return true;
      }
    }
  }
  for (const stake of listStakes()) {
    if (Math.hypot(x - stake.x, y - stake.y) <= stake.radius + 0.15) {
      return true;
    }
  }
  for (const anchor of listNailAnchors()) {
    if (Math.hypot(x - anchor.x, y - anchor.y) <= anchor.radius + 0.12) {
      return true;
    }
  }
  for (const wall of listMirrorWalls()) {
    if (distToSegment(x, y, wall.x0, wall.y0, wall.x1, wall.y1) <= wall.halfWidth + 0.12) {
      return true;
    }
  }
  return false;
}

export type TerrainGrappleHit = {
  x: number;
  y: number;
  hitX: number;
  hitY: number;
  dist: number;
};

/**
 * 地形/障碍抓钩射线检测（钩刺 1·钩矛 / 链生 3·援勾共用）：
 * 命中距离 [minDist, maxRange] 内的边墙、矮柱、圆桩、索桩、铁锚或镜壁时返回牵引锚点。
 */
export function raycastTerrainGrapple(
  originX: number,
  originY: number,
  dirX: number,
  dirY: number,
  maxRange: number,
  minDist = 2.1,
): TerrainGrappleHit | null {
  const len = Math.hypot(dirX, dirY);
  if (len < EPS) {
    return null;
  }
  const ux = dirX / len;
  const uy = dirY / len;
  const step = 0.12;
  for (let d = 1.05; d <= maxRange + 1e-6; d += step) {
    const px = originX + ux * d;
    const py = originY + uy * d;
    if (pointHitsObstacle(px, py)) {
      if (d < minDist) {
        return null;
      }
      const stopDist = Math.max(0.85, d - BALL_RADIUS - 0.15);
      const pos = clampArenaPos(originX + ux * stopDist, originY + uy * stopDist, BALL_RADIUS + 0.05);
      return {
        x: pos.x,
        y: pos.y,
        hitX: px,
        hitY: py,
        dist: d,
      };
    }
  }
  return null;
}
