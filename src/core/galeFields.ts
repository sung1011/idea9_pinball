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
import { activePoloBody } from './poloBall';
import { applySkillDamage } from './skillHits';
import { distToSegment, pickEnemiesAround, unitVec } from './skillQuery';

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
  damagedEnemyIds: Set<number>;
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
    };

const boomerangs = new Map<number, GaleBoomerang>();
const slipstreams = new Map<number, GaleSlipstream>();
const cyclones = new Map<number, GaleCyclone>();
const stormUlts = new Map<number, GaleStormUlt>();
const bursts: GaleBurstFx[] = [];

function isFriendly(ownerId: number, ownerTeam: TeamId | undefined, b: Pick<BallBody, 'id' | 'team'>): boolean {
  if (b.id === ownerId) {
    return true;
  }
  return Boolean(ownerTeam && b.team && ownerTeam === b.team);
}

export function launchGaleBoomerang(
  owner: BallBody,
  dirX: number,
  dirY: number,
  techBoost: boolean,
  onCaught?: () => void,
): GaleBoomerang {
  const u = unitVec(dirX, dirY) ?? { x: 1, y: 0 };
  const b: GaleBoomerang = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x: owner.x + u.x * 0.9,
    y: owner.y + u.y * 0.9,
    dirX: u.x,
    dirY: u.y,
    phase: 'out',
    travelDist: 0,
    hoverRemain: GALE_BOOMERANG.hoverSec,
    lifeRemain: GALE_BOOMERANG.maxLifeSec,
    spinAngle: 0,
    empowered: false,
    techBoost,
    outHitIds: new Set(),
    returnHitIds: new Set(),
    onCaught,
  };
  boomerangs.set(owner.id, b);
  return b;
}

export function getGaleBoomerang(ownerId: number): GaleBoomerang | null {
  return boomerangs.get(ownerId) ?? null;
}

export function clearGaleBoomerang(ownerId: number): void {
  boomerangs.delete(ownerId);
}

export function listGaleBoomerangs(): GaleBoomerang[] {
  return [...boomerangs.values()];
}

export function placeGaleSlipstream(
  owner: Pick<BallBody, 'id' | 'team' | 'x' | 'y'>,
  dirX: number,
  dirY: number,
): GaleSlipstream {
  const u = unitVec(dirX, dirY) ?? { x: 1, y: 0 };
  const x0 = owner.x - u.x * 0.6;
  const y0 = owner.y - u.y * 0.6;
  const x1 = owner.x + u.x * GALE_SLIPSTREAM.length;
  const y1 = owner.y + u.y * GALE_SLIPSTREAM.length;
  const s: GaleSlipstream = {
    ownerId: owner.id,
    ownerTeam: owner.team,
    x0,
    y0,
    x1,
    y1,
    dirX: u.x,
    dirY: u.y,
    halfWidth: GALE_SLIPSTREAM.halfWidth,
    remain: GALE_SLIPSTREAM.duration,
    duration: GALE_SLIPSTREAM.duration,
    damagedEnemyIds: new Set(),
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
): GaleCyclone {
  const u = unitVec(dirX, dirY) ?? { x: 1, y: 0 };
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
  cyclones.set(owner.id, c);
  return c;
}

export function listGaleCyclones(): GaleCyclone[] {
  return [...cyclones.values()];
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
  boomerangs.clear();
  slipstreams.clear();
  cyclones.clear();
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

  // 1) 游走龙卷：缓慢前移（碰边墙反弹）、持续割裂并偏转敌骑朝向
  for (const [ownerId, cyc] of [...cyclones.entries()]) {
    cyc.remain -= step;
    if (cyc.remain <= TIME_EPS) {
      cyclones.delete(ownerId);
      continue;
    }
    cyc.x += cyc.vx * step;
    cyc.y += cyc.vy * step;
    cyc.spinAngle += 6.5 * step;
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

    const owner = balls.find((b) => b.id === ownerId);
    for (const b of balls) {
      if (!b.inPlay || b.airborneRemain > 0 || b.invincibleRemain > 0 || isFriendly(ownerId, cyc.ownerTeam, b)) {
        continue;
      }
      const dx = cyc.x - b.x;
      const dy = cyc.y - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist > cyc.radius + b.radius * 0.65) {
        continue;
      }
      // 向风眼牵引 + 切向偏转速度方向（打歪敌骑直线冲刺）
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

  // 2) 回旋风镰：去程 -> 悬停 -> 实时追踪风镰最新坐标飞回 + 接刀刷新 + 穿龙卷卷起巨刃
  for (const [ownerId, blade] of [...boomerangs.entries()]) {
    blade.lifeRemain -= step;
    blade.spinAngle += 18 * step;
    const owner = balls.find((b) => b.id === ownerId);
    if (!owner || !owner.inPlay || blade.lifeRemain <= TIME_EPS) {
      boomerangs.delete(ownerId);
      continue;
    }

    const ownCyc = cyclones.get(ownerId);
    if (ownCyc && !blade.empowered) {
      if (Math.hypot(blade.x - ownCyc.x, blade.y - ownCyc.y) <= ownCyc.radius + GALE_BOOMERANG.bladeRadius) {
        blade.empowered = true;
      }
    }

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
      if (blade.hoverRemain <= TIME_EPS) {
        blade.phase = 'return';
      }
    } else {
      const toOwnerX = owner.x - blade.x;
      const toOwnerY = owner.y - blade.y;
      const distOwner = Math.hypot(toOwnerX, toOwnerY);
      if (distOwner <= GALE_BOOMERANG.catchRadius) {
        // 骑马接住返刀：触发冷却返还 + 疾风步提速（+ 强化重置枪尖）
        const curSpd = Math.hypot(owner.vx, owner.vy);
        const f = unitVec(owner.vx, owner.vy) ?? { x: owner.facingX, y: owner.facingY };
        const boostSpd = Math.max(curSpd, GALE_BOOMERANG.catchBoostSpeed);
        owner.vx = f.x * boostSpd;
        owner.vy = f.y * boostSpd;
        owner.galeStreamRemain = Math.max(
          owner.galeStreamRemain,
          GALE_BOOMERANG.catchBoostSec + (blade.techBoost ? GALE_BLADE_TECH.extraCatchBoostSec : 0),
        );
        if (blade.techBoost) {
          owner.spearCdRemain = 0;
        }
        openActiveRam(owner);
        blade.onCaught?.();
        boomerangs.delete(ownerId);
        continue;
      }
      const u = { x: toOwnerX / distOwner, y: toOwnerY / distOwner };
      blade.dirX = u.x;
      blade.dirY = u.y;
      const move = Math.min(distOwner, GALE_BOOMERANG.returnSpeed * step);
      blade.x += u.x * move;
      blade.y += u.y * move;
    }

    const effRadius =
      GALE_BOOMERANG.bladeRadius * (blade.empowered ? GALE_BOOMERANG.cycloneScaleMul : 1);
    const empowerBonus = blade.empowered ? GALE_BOOMERANG.cycloneBonusDamage : 0;

    if (poloBody) {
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
      if (!foe.inPlay || foe.airborneRemain > 0 || foe.invincibleRemain > 0 || isFriendly(ownerId, blade.ownerTeam, foe)) {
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
        const dmg = applySkillDamage(foe, owner, GALE_BOOMERANG.outDamage + empowerBonus);
        if (dmg) {
          hits.push(dmg);
        }
      } else {
        if (blade.returnHitIds.has(foe.id)) {
          continue;
        }
        blade.returnHitIds.add(foe.id);
        const retDmg =
          GALE_BOOMERANG.returnDamage +
          empowerBonus +
          (blade.techBoost ? GALE_BLADE_TECH.bonusReturnDamage : 0);
        const dmg = applySkillDamage(foe, owner, retDmg);
        if (dmg) {
          hits.push(dmg);
        }
        const pullU = unitVec(owner.x - foe.x, owner.y - foe.y);
        if (pullU) {
          foe.x = Math.max(foe.radius, Math.min(w - foe.radius, foe.x + pullU.x * GALE_BOOMERANG.returnPullDist));
          foe.y = Math.max(foe.radius, Math.min(h - foe.radius, foe.y + pullU.y * GALE_BOOMERANG.returnPullDist));
          foe.vx += pullU.x * 3.5;
          foe.vy += pullU.y * 3.5;
        }
      }
    }
  }

  // 3) 顺风滑轨：我方破限飙至 9.6 速 + 高敏转弯 + 主动撞窗；敌方逆风受割裂推阻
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
        openActiveRam(b);
        const curSpd = Math.hypot(b.vx, b.vy);
        const nextSpd = Math.min(
          Math.max(curSpd, GALE_SLIPSTREAM.allyTargetSpeed),
          curSpd + GALE_SLIPSTREAM.allyAccel * step,
        );
        const curU = unitVec(b.vx, b.vy);
        // 顺势助推：保留玩家当前压弯/朝向，若几乎静止则沿风轨方向弹出
        const moveU = curU && curSpd > 0.8 ? curU : { x: stream.dirX, y: stream.dirY };
        b.vx = moveU.x * nextSpd;
        b.vy = moveU.y * nextSpd;
      } else if (b.invincibleRemain <= 0) {
        b.vx -= stream.dirX * GALE_SLIPSTREAM.enemyPushBack * step * 2.2;
        b.vy -= stream.dirY * GALE_SLIPSTREAM.enemyPushBack * step * 2.2;
        if (owner && !stream.damagedEnemyIds.has(b.id)) {
          stream.damagedEnemyIds.add(b.id);
          const dmg = applySkillDamage(b, owner, GALE_SLIPSTREAM.enemyDamage, { allowOfflineSource: true });
          if (dmg) {
            hits.push(dmg);
          }
        }
      }
    }
  }

  // 4) 必杀·暴风骑阵：三柄巨镰围绕风镰高速公转切割 + 终结齐射风爆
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
