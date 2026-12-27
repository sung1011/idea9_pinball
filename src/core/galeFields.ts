import { arenaHeight, arenaWidth } from './arenaBounds';
import { openActiveRam, type BallBody, type TeamId } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import {
  GALE_BOOMERANG,
  GALE_CYCLONE,
  GALE_SLIPSTREAM,
  GALE_ULT,
} from '../heroes/galeKit';
import { GALE_BLADE_TECH } from './hookTech';
import { interceptProjectileByMirrorWall } from './mirrorWalls';
import { activePoloBody } from './poloBall';
import { applySkillDamage } from './skillHits';
import { distToSegment, pickEnemiesAround, unitVec } from './skillQuery';
import type { TechBranch } from './techIds';

const EPS = 1e-8;
const TIME_EPS = 1e-7;

export type GaleBoomerang = {
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  phase: 'out' | 'hover' | 'return';
  travelDist: number;
  hoverRemain: number;
  lifeRemain: number;
  spinAngle: number;
  empowered: boolean;
  techBoost: boolean;
  branch?: TechBranch | null;
  isTwin?: boolean;
  damageMul: number;
  vortexTickAccum?: Map<number, number>;
  outHitIds: Set<number>;
  returnHitIds: Set<number>;
  onCaught?: () => void;
};

export type GaleSlipstream = {
  ownerId: number;
  ownerTeam?: TeamId;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  dirX: number;
  dirY: number;
  halfWidth: number;
  remain: number;
  duration: number;
  branch?: TechBranch | null;
  ownerCdRefunded?: boolean;
  damagedEnemyIds: Set<number>;
  bonusSlashIds: Set<number>;
};

export type GaleCyclone = {
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  remain: number;
  duration: number;
  spinAngle: number;
  isMini?: boolean;
  hunting?: boolean;
  huntBurstIds?: Set<number>;
  tickAccum: Map<number, number>;
};

export type GaleStormUlt = {
  ownerId: number;
  ownerTeam?: TeamId;
  x: number;
  y: number;
  remain: number;
  duration: number;
  angle: number;
  enemyHitIcds: Map<number, number>;
};

export type GaleBurstFx =
  | {
      kind: 'swallowRing';
      ownerId: number;
      x: number;
      y: number;
      radius: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'windBolt';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'scytheArc';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      radius: number;
      halfRad: number;
      remain: number;
      life: number;
    };

const boomerangs: GaleBoomerang[] = [];
const slipstreams = new Map<number, GaleSlipstream>();
const cyclones: GaleCyclone[] = [];
const stormUlts = new Map<number, GaleStormUlt>();
const bursts: GaleBurstFx[] = [];

function isFriendly(ownerId: number, ownerTeam: TeamId | undefined, b: Pick<BallBody, 'id' | 'team'>): boolean {
  if (b.id === ownerId) {
    return true;
  }
  return Boolean(ownerTeam && b.team && ownerTeam === b.team);
}

function rotateVec(x: number, y: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: x * c - y * s, y: x * s + y * c };
}

export function launchGaleBoomerang(
  owner: BallBody,
  dirX: number,
  dirY: number,
  techBranch: TechBranch | boolean | null,
  onCaught?: () => void,
): GaleBoomerang {
  const branch: TechBranch | null =
    techBranch === true ? 'a' : techBranch === false || techBranch == null ? null : techBranch;
  clearGaleBoomerang(owner.id);
  const u = unitVec(dirX, dirY) ?? { x: 1, y: 0 };
  const hoverSec = branch === 'b' ? GALE_BLADE_TECH.vortexHoverSec : GALE_BOOMERANG.hoverSec;
  const maxLife = branch === 'b' ? GALE_BOOMERANG.maxLifeSec + 1.2 : GALE_BOOMERANG.maxLifeSec;
  const main: GaleBoomerang = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x: owner.x + u.x * 0.9,
    y: owner.y + u.y * 0.9,
    dirX: u.x,
    dirY: u.y,
    phase: 'out',
    travelDist: 0,
    hoverRemain: hoverSec,
    lifeRemain: maxLife,
    spinAngle: 0,
    empowered: false,
    techBoost: branch === 'a',
    branch,
    isTwin: false,
    damageMul: 1,
    vortexTickAccum: branch === 'b' ? new Map() : undefined,
    outHitIds: new Set(),
    returnHitIds: new Set(),
    onCaught,
  };
  boomerangs.push(main);

  // 流派 A（双刀流·双镰交叉）：同时错角 18° 投出一柄副风镰协同夹击
  if (branch === 'a') {
    const off = rotateVec(u.x, u.y, GALE_BLADE_TECH.twinAngleDeg);
    const twin: GaleBoomerang = {
      ownerId: owner.id,
      ownerTeam: owner.team,
      x: owner.x + off.x * 0.9,
      y: owner.y + off.y * 0.9,
      dirX: off.x,
      dirY: off.y,
      phase: 'out',
      travelDist: 0,
      hoverRemain: GALE_BOOMERANG.hoverSec,
      lifeRemain: GALE_BOOMERANG.maxLifeSec,
      spinAngle: Math.PI * 0.5,
      empowered: false,
      techBoost: false,
      branch: 'a',
      isTwin: true,
      damageMul: owner.archetypeApplied ? 0.42 : GALE_BLADE_TECH.twinDamageMul,
      outHitIds: new Set(),
      returnHitIds: new Set(),
    };
    boomerangs.push(twin);
  }
  return main;
}

export function getGaleBoomerang(ownerId: number): GaleBoomerang | null {
  return (
    boomerangs.find((b) => b.ownerId === ownerId && !b.isTwin) ??
    boomerangs.find((b) => b.ownerId === ownerId) ??
    null
  );
}

export function clearGaleBoomerang(ownerId: number): void {
  for (let i = boomerangs.length - 1; i >= 0; i -= 1) {
    if (boomerangs[i].ownerId === ownerId) {
      boomerangs.splice(i, 1);
    }
  }
}

export function listGaleBoomerangs(): GaleBoomerang[] {
  return [...boomerangs];
}

export function placeGaleSlipstream(
  owner: Pick<BallBody, 'id' | 'team' | 'x' | 'y'>,
  dirX: number,
  dirY: number,
  branch: TechBranch | null = null,
): GaleSlipstream {
  const u = unitVec(dirX, dirY) ?? { x: 1, y: 0 };
  const x0 = owner.x - u.x * 0.6;
  const y0 = owner.y - u.y * 0.6;
  const x1 = owner.x + u.x * GALE_SLIPSTREAM.length;
  const y1 = owner.y + u.y * GALE_SLIPSTREAM.length;
  const halfWidth = GALE_SLIPSTREAM.halfWidth * (branch === 'b' ? 1.5 : 1);
  const duration = GALE_SLIPSTREAM.duration + (branch === 'b' ? 1.5 : 0);
  const s: GaleSlipstream = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x0,
    y0,
    x1,
    y1,
    dirX: u.x,
    dirY: u.y,
    halfWidth,
    remain: duration,
    duration,
    branch,
    ownerCdRefunded: false,
    damagedEnemyIds: new Set(),
    bonusSlashIds: new Set(),
  };
  slipstreams.set(owner.id, s);
  return s;
}

export function listGaleSlipstreams(): GaleSlipstream[] {
  return [...slipstreams.values()];
}

export function launchGaleCyclone(
  owner: Pick<BallBody, 'id' | 'team' | 'x' | 'y'>,
  dirX: number,
  dirY: number,
  branch: TechBranch | null = null,
): GaleCyclone {
  // 替换本骑士之前的非迷你龙卷
  for (let i = cyclones.length - 1; i >= 0; i -= 1) {
    if (cyclones[i].ownerId === owner.id && !cyclones[i].isMini) {
      cyclones.splice(i, 1);
    }
  }
  const u = unitVec(dirX, dirY) ?? { x: 1, y: 0 };

  // 流派 A（双刀流·刃涡追猎）：高速锁敌追猎 + 立即进化场上全部己方旋镰
  if (branch === 'a') {
    for (const blade of boomerangs) {
      if (blade.ownerId === owner.id) {
        blade.empowered = true;
      }
    }
    const spd = GALE_CYCLONE.travelSpeed * 1.65;
    const c: GaleCyclone = {
      ownerId: owner.id,
      ownerTeam: owner.team,
      x: owner.x + u.x * 1.1,
      y: owner.y + u.y * 1.1,
      vx: u.x * spd,
      vy: u.y * spd,
      radius: GALE_CYCLONE.radius * 0.92,
      remain: GALE_CYCLONE.duration,
      duration: GALE_CYCLONE.duration,
      spinAngle: 0,
      hunting: true,
      huntBurstIds: new Set(),
      tickAccum: new Map(),
    };
    cyclones.push(c);
    return c;
  }

  // 流派 B（龙卷控场流·双生风暴眼）：左右对称唤出两道扩大持久的镜像龙卷
  if (branch === 'b') {
    const dur = GALE_CYCLONE.duration + 0.8;
    const r = GALE_CYCLONE.radius + 0.4;
    const leftDir = rotateVec(u.x, u.y, -22);
    const rightDir = rotateVec(u.x, u.y, 22);
    const c1: GaleCyclone = {
      ownerId: owner.id,
      ownerTeam: owner.team,
      x: owner.x + leftDir.x * 1.2,
      y: owner.y + leftDir.y * 1.2,
      vx: leftDir.x * GALE_CYCLONE.travelSpeed,
      vy: leftDir.y * GALE_CYCLONE.travelSpeed,
      radius: r,
      remain: dur,
      duration: dur,
      spinAngle: 0,
      tickAccum: new Map(),
    };
    const c2: GaleCyclone = {
      ownerId: owner.id,
      ownerTeam: owner.team,
      x: owner.x + rightDir.x * 1.2,
      y: owner.y + rightDir.y * 1.2,
      vx: rightDir.x * GALE_CYCLONE.travelSpeed,
      vy: rightDir.y * GALE_CYCLONE.travelSpeed,
      radius: r,
      remain: dur,
      duration: dur,
      spinAngle: Math.PI,
      tickAccum: new Map(),
    };
    cyclones.push(c1, c2);
    return c1;
  }

  const c: GaleCyclone = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x: owner.x + u.x * 1.1,
    y: owner.y + u.y * 1.1,
    vx: u.x * GALE_CYCLONE.travelSpeed,
    vy: u.y * GALE_CYCLONE.travelSpeed,
    radius: GALE_CYCLONE.radius,
    remain: GALE_CYCLONE.duration,
    duration: GALE_CYCLONE.duration,
    spinAngle: 0,
    tickAccum: new Map(),
  };
  cyclones.push(c);
  return c;
}

/** 燕返流派 B（起风留涡）：在起跳原位卷起一枚持续 2.2s 的小型控场龙卷。 */
export function spawnMiniGaleCyclone(
  owner: Pick<BallBody, 'id' | 'team'>,
  x: number,
  y: number,
  dirX: number,
  dirY: number,
): GaleCyclone {
  for (let i = cyclones.length - 1; i >= 0; i -= 1) {
    if (cyclones[i].ownerId === owner.id && cyclones[i].isMini) {
      cyclones.splice(i, 1);
    }
  }
  const u = unitVec(dirX, dirY) ?? { x: 1, y: 0 };
  const c: GaleCyclone = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x,
    y,
    vx: u.x * 1.4,
    vy: u.y * 1.4,
    radius: 1.85,
    remain: 2.2,
    duration: 2.2,
    spinAngle: 0,
    isMini: true,
    tickAccum: new Map(),
  };
  cyclones.push(c);
  return c;
}

export function listGaleCyclones(): GaleCyclone[] {
  return [...cyclones];
}

export function startGaleStormUlt(owner: Pick<BallBody, 'id' | 'team' | 'x' | 'y'>): GaleStormUlt {
  const u: GaleStormUlt = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x: owner.x,
    y: owner.y,
    remain: GALE_ULT.duration,
    duration: GALE_ULT.duration,
    angle: 0,
    enemyHitIcds: new Map(),
  };
  stormUlts.set(owner.id, u);
  return u;
}

export function listGaleStormUlts(): GaleStormUlt[] {
  return [...stormUlts.values()];
}

export function spawnGaleBurst(fx: GaleBurstFx): void {
  bursts.push(fx);
}

export function listGaleBursts(): readonly GaleBurstFx[] {
  return bursts;
}

export function resetGaleFields(): void {
  boomerangs.length = 0;
  slipstreams.clear();
  cyclones.length = 0;
  stormUlts.clear();
  bursts.length = 0;
}

export function tickGaleFields(balls: readonly BallBody[], dt: number): CollisionHit[] {
  const step = Math.max(0, dt);
  if (step <= 0) {
    return [];
  }
  const hits: CollisionHit[] = [];
  const w = arenaWidth();
  const h = arenaHeight();
  const poloBody = activePoloBody();

  // 1) 游走龙卷：缓慢前移 / 刃涡追猎转向 / 双生风暴眼
  for (let ci = cyclones.length - 1; ci >= 0; ci -= 1) {
    const cyc = cyclones[ci];
    cyc.remain -= step;
    if (cyc.remain <= TIME_EPS) {
      cyclones.splice(ci, 1);
      continue;
    }

    const owner = balls.find((b) => b.id === cyc.ownerId);
    if (cyc.hunting) {
      let bestFoe: BallBody | null = null;
      let bestD = 9.5;
      for (const b of balls) {
        if (!b.inPlay || b.invincibleRemain > 0 || isFriendly(cyc.ownerId, cyc.ownerTeam, b)) {
          continue;
        }
        const d = Math.hypot(b.x - cyc.x, b.y - cyc.y);
        if (d < bestD) {
          bestD = d;
          bestFoe = b;
        }
      }
      if (bestFoe && bestD > 0.25) {
        const spd = Math.max(Math.hypot(cyc.vx, cyc.vy), GALE_CYCLONE.travelSpeed * 1.65);
        const dir = unitVec(bestFoe.x - cyc.x, bestFoe.y - cyc.y);
        if (dir) {
          const blend = Math.min(1, step * 5.2);
          const nx = cyc.vx * (1 - blend) + dir.x * spd * blend;
          const ny = cyc.vy * (1 - blend) + dir.y * spd * blend;
          const nu = unitVec(nx, ny);
          if (nu) {
            cyc.vx = nu.x * spd;
            cyc.vy = nu.y * spd;
          }
        }
      }
    }

    cyc.x += cyc.vx * step;
    cyc.y += cyc.vy * step;
    cyc.spinAngle += (cyc.hunting ? 9.5 : 6.5) * step;
    if (cyc.x < 1.2) {
      cyc.x = 1.2;
      cyc.vx = Math.abs(cyc.vx);
    } else if (cyc.x > w - 1.2) {
      cyc.x = w - 1.2;
      cyc.vx = -Math.abs(cyc.vx);
    }
    if (cyc.y < 1.2) {
      cyc.y = 1.2;
      cyc.vy = Math.abs(cyc.vy);
    } else if (cyc.y > h - 1.2) {
      cyc.y = h - 1.2;
      cyc.vy = -Math.abs(cyc.vy);
    }

    for (const b of balls) {
      if (!b.inPlay || b.airborneRemain > 0 || b.invincibleRemain > 0 || isFriendly(cyc.ownerId, cyc.ownerTeam, b)) {
        continue;
      }
      const dx = cyc.x - b.x;
      const dy = cyc.y - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist > cyc.radius + b.radius * 0.65) {
        continue;
      }
      if (dist > EPS) {
        const nx = dx / dist;
        const ny = dy / dist;
        b.vx += nx * GALE_CYCLONE.pullAccel * step;
        b.vy += ny * GALE_CYCLONE.pullAccel * step;
      }
      const rot = GALE_CYCLONE.deflectRadPerSec * step;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const rvx = b.vx * cosR - b.vy * sinR;
      const rvy = b.vx * sinR + b.vy * cosR;
      b.vx = rvx;
      b.vy = rvy;

      if (owner) {
        if (cyc.hunting && cyc.huntBurstIds && !cyc.huntBurstIds.has(b.id)) {
          cyc.huntBurstIds.add(b.id);
          const burst = applySkillDamage(b, owner, 12, { allowOfflineSource: true });
          if (burst) {
            hits.push(burst);
          }
        }
        const acc = (cyc.tickAccum.get(b.id) ?? 0) + GALE_CYCLONE.dps * step;
        if (acc >= 4) {
          const chunk = Math.floor(acc);
          cyc.tickAccum.set(b.id, acc - chunk);
          const dmg = applySkillDamage(b, owner, chunk, { allowOfflineSource: true });
          if (dmg) {
            hits.push(dmg);
          }
        } else {
          cyc.tickAccum.set(b.id, acc);
        }
      }
    }
  }

  // 2) 回旋风镰：双刀流双镰交叉 / 龙卷控场流终点 1.2s 滞留吸风涡流
  for (let bi = boomerangs.length - 1; bi >= 0; bi -= 1) {
    const blade = boomerangs[bi];
    blade.lifeRemain -= step;
    blade.spinAngle += 18 * step;
    const owner = balls.find((b) => b.id === blade.ownerId);
    if (!owner || !owner.inPlay || blade.lifeRemain <= TIME_EPS) {
      boomerangs.splice(bi, 1);
      continue;
    }

    if (!blade.empowered) {
      for (const cyc of cyclones) {
        if (
          cyc.ownerId === blade.ownerId &&
          Math.hypot(blade.x - cyc.x, blade.y - cyc.y) <= cyc.radius + GALE_BOOMERANG.bladeRadius
        ) {
          blade.empowered = true;
          break;
        }
      }
    }

    const prevBx = blade.x;
    const prevBy = blade.y;
    if (blade.phase === 'out') {
      const move = GALE_BOOMERANG.outSpeed * step;
      blade.x = Math.max(0.6, Math.min(w - 0.6, blade.x + blade.dirX * move));
      blade.y = Math.max(0.6, Math.min(h - 0.6, blade.y + blade.dirY * move));
      blade.travelDist += move;
      if (blade.travelDist >= GALE_BOOMERANG.range) {
        blade.phase = 'hover';
      }
    } else if (blade.phase === 'hover') {
      blade.hoverRemain -= step;
      // 龙卷控场流（回风滞留）：终点悬停 1.2 秒化作吸风涡流，持续拉扯周围敌人并割裂
      if (blade.branch === 'b') {
        for (const foe of balls) {
          if (!foe.inPlay || foe.airborneRemain > 0 || foe.invincibleRemain > 0 || isFriendly(blade.ownerId, blade.ownerTeam, foe)) {
            continue;
          }
          const dx = blade.x - foe.x;
          const dy = blade.y - foe.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= GALE_BLADE_TECH.vortexRadius + foe.radius) {
            if (dist > EPS) {
              foe.vx += (dx / dist) * GALE_BLADE_TECH.vortexPullAccel * step;
              foe.vy += (dy / dist) * GALE_BLADE_TECH.vortexPullAccel * step;
            }
            const accumMap = blade.vortexTickAccum ?? new Map<number, number>();
            blade.vortexTickAccum = accumMap;
            const acc = (accumMap.get(foe.id) ?? 0) + GALE_BLADE_TECH.vortexDps * step;
            if (acc >= 4) {
              const chunk = Math.floor(acc);
              accumMap.set(foe.id, acc - chunk);
              const dmg = applySkillDamage(foe, owner, chunk);
              if (dmg) {
                hits.push(dmg);
              }
            } else {
              accumMap.set(foe.id, acc);
            }
          }
        }
      }
      if (blade.hoverRemain <= TIME_EPS) {
        blade.phase = 'return';
      }
    } else {
      const toOwnerX = owner.x - blade.x;
      const toOwnerY = owner.y - blade.y;
      const distOwner = Math.hypot(toOwnerX, toOwnerY);
      if (distOwner <= GALE_BOOMERANG.catchRadius) {
        if (!blade.isTwin && blade.techBoost) {
          const curSpd = Math.hypot(owner.vx, owner.vy);
          const f = unitVec(owner.vx, owner.vy) ?? { x: owner.facingX, y: owner.facingY };
          const boostSpd = Math.max(curSpd, GALE_BOOMERANG.catchBoostSpeed);
          owner.vx = f.x * boostSpd;
          owner.vy = f.y * boostSpd;
          owner.galeStreamRemain = Math.max(
            owner.galeStreamRemain,
            GALE_BOOMERANG.catchBoostSec + GALE_BLADE_TECH.extraCatchBoostSec,
          );
          owner.spearCdRemain = 0;
          openActiveRam(owner);
          blade.onCaught?.();
        }
        boomerangs.splice(bi, 1);
        continue;
      }
      const u = { x: toOwnerX / distOwner, y: toOwnerY / distOwner };
      blade.dirX = u.x;
      blade.dirY = u.y;
      const move = Math.min(distOwner, GALE_BOOMERANG.returnSpeed * step);
      blade.x += u.x * move;
      blade.y += u.y * move;
    }

    if (
      blade.phase !== 'hover' &&
      interceptProjectileByMirrorWall(prevBx, prevBy, blade.x, blade.y, blade.ownerId, blade.ownerTeam, balls, hits)
    ) {
      boomerangs.splice(bi, 1);
      continue;
    }

    const effRadius =
      GALE_BOOMERANG.bladeRadius *
      (blade.empowered ? GALE_BOOMERANG.cycloneScaleMul : 1) *
      (blade.isTwin ? 0.85 : 1);
    const empowerBonus = blade.empowered ? GALE_BOOMERANG.cycloneBonusDamage : 0;

    if (poloBody && !blade.isTwin) {
      if (Math.hypot(poloBody.x - blade.x, poloBody.y - blade.y) <= effRadius + poloBody.radius) {
        if (blade.phase === 'return') {
          const pullDir = unitVec(owner.x - poloBody.x, owner.y - poloBody.y) ?? {
            x: blade.dirX,
            y: blade.dirY,
          };
          poloBody.vx = pullDir.x * 10.8;
          poloBody.vy = pullDir.y * 10.8;
        } else {
          poloBody.vx = blade.dirX * 11.4;
          poloBody.vy = blade.dirY * 11.4;
        }
      }
    }

    for (const foe of balls) {
      if (!foe.inPlay || foe.airborneRemain > 0 || foe.invincibleRemain > 0 || isFriendly(blade.ownerId, blade.ownerTeam, foe)) {
        continue;
      }
      if (Math.hypot(foe.x - blade.x, foe.y - blade.y) > effRadius + foe.radius) {
        continue;
      }
      if (blade.phase !== 'return') {
        if (blade.outHitIds.has(foe.id)) {
          continue;
        }
        blade.outHitIds.add(foe.id);
        const dmg = applySkillDamage(foe, owner, (GALE_BOOMERANG.outDamage + empowerBonus) * blade.damageMul);
        if (dmg) {
          hits.push(dmg);
        }
      } else {
        if (blade.returnHitIds.has(foe.id)) {
          continue;
        }
        blade.returnHitIds.add(foe.id);
        const retDmg =
          (GALE_BOOMERANG.returnDamage +
            empowerBonus +
            (blade.techBoost ? GALE_BLADE_TECH.bonusReturnDamage : 0)) *
          blade.damageMul;
        const dmg = applySkillDamage(foe, owner, retDmg);
        if (dmg) {
          hits.push(dmg);
        }
        if (blade.branch === 'b') {
          const pullU = unitVec(owner.x - foe.x, owner.y - foe.y);
          if (pullU) {
            const pullD = GALE_BOOMERANG.returnPullDist * 1.15;
            foe.x = Math.max(foe.radius, Math.min(w - foe.radius, foe.x + pullU.x * pullD));
            foe.y = Math.max(foe.radius, Math.min(h - foe.radius, foe.y + pullU.y * pullD));
            foe.vx += pullU.x * 3.5;
            foe.vy += pullU.y * 3.5;
          }
        }
      }
    }
  }

  // 3) 顺风滑轨：流派 A 疾刃滑道（刷旋镰/燕返冷 + 额外风刃伤）/ 流派 B 逆风封路墙（加宽强退 + 航向偏转）
  for (const [ownerId, stream] of [...slipstreams.entries()]) {
    stream.remain -= step;
    if (stream.remain <= TIME_EPS) {
      slipstreams.delete(ownerId);
      continue;
    }
    const owner = balls.find((b) => b.id === ownerId);
    if (poloBody && distToSegment(poloBody.x, poloBody.y, stream.x0, stream.y0, stream.x1, stream.y1) <= stream.halfWidth + poloBody.radius) {
      poloBody.vx += stream.dirX * 14 * step;
      poloBody.vy += stream.dirY * 14 * step;
    }
    for (const b of balls) {
      if (!b.inPlay || b.airborneRemain > 0) {
        continue;
      }
      if (distToSegment(b.x, b.y, stream.x0, stream.y0, stream.x1, stream.y1) > stream.halfWidth + b.radius * 0.65) {
        continue;
      }
      if (isFriendly(ownerId, stream.ownerTeam, b)) {
        b.allowOverCap = true;
        b.galeStreamRemain = Math.max(b.galeStreamRemain, GALE_SLIPSTREAM.turnBoostSec);
        if (stream.branch === 'a') {
          openActiveRam(b);
        }
        const curSpd = Math.hypot(b.vx, b.vy);
        const nextSpd = Math.min(
          Math.max(curSpd, GALE_SLIPSTREAM.allyTargetSpeed),
          curSpd + GALE_SLIPSTREAM.allyAccel * step,
        );
        const curU = unitVec(b.vx, b.vy);
        const moveU = curU && curSpd > 0.8 ? curU : { x: stream.dirX, y: stream.dirY };
        b.vx = moveU.x * nextSpd;
        b.vy = moveU.y * nextSpd;
        if (stream.branch === 'a' && b.id === ownerId && !stream.ownerCdRefunded) {
          stream.ownerCdRefunded = true;
          const q = b.pendingSlotCdRefunds ?? [0, 0, 0, 0];
          q[0] += 1.5;
          q[2] += 1.5;
          b.pendingSlotCdRefunds = q;
        }
      } else if (b.invincibleRemain <= 0) {
        if (stream.branch === 'b') {
          b.vx -= stream.dirX * GALE_SLIPSTREAM.enemyPushBack * step * 3.5;
          b.vy -= stream.dirY * GALE_SLIPSTREAM.enemyPushBack * step * 3.5;
          const rot = 2.6 * step;
          const c = Math.cos(rot);
          const s = Math.sin(rot);
          const nvx = b.vx * c - b.vy * s;
          const nvy = b.vx * s + b.vy * c;
          b.vx = nvx;
          b.vy = nvy;
          if (owner && !stream.damagedEnemyIds.has(b.id)) {
            stream.damagedEnemyIds.add(b.id);
            const dmg = applySkillDamage(b, owner, GALE_SLIPSTREAM.enemyDamage, { allowOfflineSource: true });
            if (dmg) {
              hits.push(dmg);
            }
          }
        }
        if (stream.branch === 'a' && owner && !stream.bonusSlashIds.has(b.id)) {
          if (Math.hypot(owner.x - b.x, owner.y - b.y) <= 3.2) {
            stream.bonusSlashIds.add(b.id);
            const bonus = applySkillDamage(b, owner, 16, { allowOfflineSource: true });
            if (bonus) {
              hits.push(bonus);
            }
          }
        }
      }
    }
  }

  // 4) 必杀·暴风骑阵
  for (const [ownerId, storm] of [...stormUlts.entries()]) {
    const owner = balls.find((b) => b.id === ownerId);
    if (!owner || !owner.inPlay) {
      stormUlts.delete(ownerId);
      continue;
    }
    storm.x = owner.x;
    storm.y = owner.y;
    storm.angle += GALE_ULT.orbitRadPerSec * step;
    storm.remain -= step;

    owner.allowOverCap = true;
    owner.galeStreamRemain = Math.max(owner.galeStreamRemain, 0.25);
    openActiveRam(owner);
    const curSpd = Math.hypot(owner.vx, owner.vy);
    if (curSpd < GALE_ULT.cruiseSpeed) {
      const f = unitVec(owner.vx, owner.vy) ?? { x: owner.facingX, y: owner.facingY };
      owner.vx = f.x * GALE_ULT.cruiseSpeed;
      owner.vy = f.y * GALE_ULT.cruiseSpeed;
    }

    for (const [fid, icd] of [...storm.enemyHitIcds.entries()]) {
      const next = icd - step;
      if (next <= 0) {
        storm.enemyHitIcds.delete(fid);
      } else {
        storm.enemyHitIcds.set(fid, next);
      }
    }

    const bladePositions: Array<{ x: number; y: number }> = [];
    for (let k = 0; k < GALE_ULT.bladeCount; k += 1) {
      const ang = storm.angle + (k * Math.PI * 2) / GALE_ULT.bladeCount;
      bladePositions.push({
        x: storm.x + Math.cos(ang) * GALE_ULT.orbitRadius,
        y: storm.y + Math.sin(ang) * GALE_ULT.orbitRadius,
      });
    }

    for (const foe of balls) {
      if (!foe.inPlay || foe.airborneRemain > 0 || foe.invincibleRemain > 0 || isFriendly(ownerId, storm.ownerTeam, foe)) {
        continue;
      }
      const dx = foe.x - storm.x;
      const dy = foe.y - storm.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= GALE_ULT.innerRepelRadius && dist > EPS) {
        foe.vx += (dx / dist) * 9.5 * step;
        foe.vy += (dy / dist) * 9.5 * step;
      } else if (dist > GALE_ULT.orbitRadius && dist <= GALE_ULT.stormRadius + foe.radius) {
        foe.vx -= (dx / dist) * 6.5 * step;
        foe.vy -= (dy / dist) * 6.5 * step;
      }

      if (!storm.enemyHitIcds.has(foe.id)) {
        const hitBlade =
          dist <= GALE_ULT.orbitRadius + GALE_ULT.bladeHitRadius + foe.radius &&
          (bladePositions.some((bp) => Math.hypot(foe.x - bp.x, foe.y - bp.y) <= GALE_ULT.bladeHitRadius + foe.radius) ||
            Math.abs(dist - GALE_ULT.orbitRadius) <= GALE_ULT.bladeHitRadius * 0.85);
        if (hitBlade) {
          storm.enemyHitIcds.set(foe.id, GALE_ULT.bladeHitIcd);
          const dmg = applySkillDamage(foe, owner, GALE_ULT.bladeDamage, { noUltCredit: true });
          if (dmg) {
            hits.push(dmg);
          }
        }
      }
    }

    if (storm.remain <= TIME_EPS) {
      for (const { target } of pickEnemiesAround(owner, balls, storm.x, storm.y, GALE_ULT.stormRadius)) {
        const fin = applySkillDamage(target, owner, GALE_ULT.finaleDamage, { noUltCredit: true });
        if (fin) {
          hits.push(fin);
        }
      }
      spawnGaleBurst({
        kind: 'swallowRing',
        ownerId: owner.id,
        x: storm.x,
        y: storm.y,
        radius: GALE_ULT.stormRadius,
        remain: 0.45,
        life: 0.45,
      });
      stormUlts.delete(ownerId);
    }
  }

  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    bursts[i].remain -= step;
    if (bursts[i].remain <= TIME_EPS) {
      bursts.splice(i, 1);
    }
  }

  return hits;
}
