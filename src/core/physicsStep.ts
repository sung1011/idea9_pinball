import {
  openActiveRam,
  openFineTune,
  tickActiveRam,
  tickSpearCd,
  tickArmor,
  tickEchoMark,
  tickFineTune,
  tickGraze,
  tickHeal,
  tickBurn,
  tickInvincible,
  tickPin,
  tickReflect,
  tickRefract,
  tickShield,
  tickSilence,
  tickStun,
  tickPotionBuffs,
  tickQuakeAndGaleBuffs,
  speedCapOf,
  type BallBody,
} from './ballBody';
import { MIRROR_REFRACT } from '../heroes/mirrorKit';
import { NAIL_ARMOR, NAIL_PIN } from '../heroes/nailKit';
import { RING_WAVE } from '../heroes/ringKit';
import type { HealPulse } from './combatFloat';
import {
  applyCollisionCombat,
  applyPrismBasicDart,
  applySpearReachCombat,
  type CollisionHit,
} from './collisionDamage';
import { tickGaleFields } from './galeFields';
import { finishHookBrakeConvoy, prepareHookBrakeConvoy, tryHookBrakeConvoyAttach } from './hookBrakeConvoy';
import { tickHookBleeds } from './hookBleed';
import { tickHookShoveShield } from './hookShield';
import { ALTAR_BELL_RAM_MIN_SPEED, FRICTION } from './constants';
import { takeChainEqualizeHeals, tickEqualizeFlashes } from './chainEqualize';
import { applyMagnetWellPull, tickMagnetWellBlasts } from './magnetWells';
import { spawnMirrorBurst } from './mirrorSkillFx';
import { spawnNailBurst } from './nailSkillFx';
import { tickQuakeFields } from './quakeFields';
import { applySkillDamage } from './skillHits';
import { pickEnemiesAround, unitVec } from './skillQuery';
import { applyFloorSpeed } from './skillStub';
import { resolveAllMirrorWalls, tickAllMirrorWalls } from './mirrorWalls';
import { redirectPrismUltOnBounce, resolveAllPrismBoards, tickPrismFields } from './prismFields';
import { getStake, resolveAllStakes, tickAllStakeIcds } from './ropeStakes';
import { resolveStallInner, stallForBall, type StallFence } from './stallFences';
import { resolveAllNailAnchors, tickTacticalMarkers } from './tacticalMarkers';
import { resolveTrapCages, tickAllTrapZoneIcds } from './trapZones';
import { bounceAlongInwardNormal, resolveArenaObstacles, resolveBallBall } from './wallBounce';

export type PhysicsExtras = {
  stalls?: readonly StallFence[];
  /** PvE 第二幕未轰破前的玄铁锁链营门 X 坐标屏障 */
  pveGateX?: number | null;
  /** 占点拔河移动圣坛中央实体「撞钟铜柱」碰撞圆 */
  altarBell?: { x: number; y: number; radius: number } | null;
};

function isPveTramplePair(a: BallBody, b: BallBody): boolean {
  if (a.passThroughEnemies || b.passThroughEnemies) {
    return true;
  }
  if (
    a.pveRole === 'oathKnight' ||
    a.pveRole === 'martyr' ||
    a.pveRole === 'thunderRoller' ||
    b.pveRole === 'oathKnight' ||
    b.pveRole === 'martyr' ||
    b.pveRole === 'thunderRoller'
  ) {
    return true;
  }
  if (
    ((a.pveRole === 'shadowSteed' || a.pveRole === 'outlawRider') && b.pveRole === 'minion') ||
    ((b.pveRole === 'shadowSteed' || b.pveRole === 'outlawRider') && a.pveRole === 'minion')
  ) {
    return true;
  }
  const rider = !a.pveRole && b.pveRole ? a : !b.pveRole && a.pveRole ? b : null;
  const pveUnit = rider === a ? b : rider === b ? a : null;
  if (!rider || !pveUnit) {
    return false;
  }
  if (pveUnit.pveRole === 'astrolabe' || pveUnit.pveRole === 'bastion') {
    return true;
  }
  if (
    rider.pveHookCast &&
    rider.pveHookCast.remain > 0 &&
    rider.pveHookCast.targetId > 0 &&
    pveUnit.id !== rider.pveHookCast.targetId &&
    rider.suppressCombat
  ) {
    return true;
  }
  if (pveUnit.pveRole === 'railCart') {
    const spd = Math.hypot(rider.vx, rider.vy);
    return rider.slideWalls || spd >= 9.0 || pveUnit.stunRemain > 0;
  }
  if (pveUnit.pveRole !== 'minion') {
    return false;
  }
  const spd = Math.hypot(rider.vx, rider.vy);
  return (
    spd >= 3.3 ||
    rider.activeRamRemain > 0 ||
    rider.suppressCombat ||
    rider.fieldRemain > 0 ||
    rider.slideWalls ||
    rider.armorRemain > 0
  );
}

const MAX_DT = 1 / 20;
const COLLISION_ITERS = 3;

function capSpeed(ball: BallBody): void {
  const cap = speedCapOf(ball);
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed <= cap) {
    ball.allowOverCap = false;
    return;
  }
  if (ball.allowOverCap) {
    return;
  }
  const s = cap / speed;
  ball.vx *= s;
  ball.vy *= s;
}

function applyFrictionAndFacing(ball: BallBody, dt: number): void {
  if (ball.hookYankRemain > 0) {
    return;
  }
  const mul = Number.isFinite(ball.frictionMul) ? Math.max(0, ball.frictionMul) : 1;
  const cap = speedCapOf(ball);
  const speed0 = Math.hypot(ball.vx, ball.vy);
  const horseDriven =
    ball.horseDriveRemain > 0 && mul === 1 && ball.pinRemain <= 0 && ball.stunRemain <= 0;
  if (ball.horseDriveRemain > 0) {
    ball.horseDriveRemain = Math.max(0, ball.horseDriveRemain - dt);
  }
  if (horseDriven) {
    if (speed0 > cap) {
      const damp = Math.exp(-FRICTION * mul * dt);
      const nextSpd = Math.max(cap, speed0 * damp);
      const s = nextSpd / speed0;
      ball.vx *= s;
      ball.vy *= s;
    }
    applyFloorSpeed(ball);
  } else {
    const damp = Math.exp(-FRICTION * mul * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    if (mul === 1 && ball.pinRemain <= 0) {
      applyFloorSpeed(ball);
    }
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed <= 1e-8) {
    return;
  }
  if (ball.stunRemain > 0) {
    return;
  }
  ball.facingX = ball.vx / speed;
  ball.facingY = ball.vy / speed;
}

function pairKey(a: BallBody, b: BallBody): string {
  return a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
}

export type PhysicsStepResult = {
  hits: CollisionHit[];
  heals: HealPulse[];
  collidedIds: number[];
  wallHitIds: number[];
  bellRamIds: number[];
  contactPairs: Array<[number, number]>;
};

/** 每帧：沉磁井吸力 → 积分位移 → 墙/柱/桩/镜壁/路障/球/困圈夹边 → 枪尖碰撞掉血弹开 → 摩擦 / 保底 → 速度盖帽 → 场地信标 / 沉磁井爆炸 / 均血入账。 */
export function stepPhysics(
  balls: readonly BallBody[],
  dt: number,
  extras: PhysicsExtras = {},
): PhysicsStepResult {
  const stepDt = Math.min(Math.max(dt, 0), MAX_DT);
  tickAllMirrorWalls(stepDt);
  tickAllStakeIcds(stepDt);
  tickAllTrapZoneIcds(stepDt);
  applyMagnetWellPull(balls, stepDt);
  prepareHookBrakeConvoy(balls, stepDt);
  const live = balls.filter((ball) => ball.inPlay);

  for (const ball of live) {
    if (ball.pinLocked && ball.pinRemain > 0) {
      ball.vx = 0;
      ball.vy = 0;
      continue;
    }
    ball.x += ball.vx * stepDt;
    ball.y += ball.vy * stepDt;
  }

  const seen = new Set<string>();
  const collided = new Set<number>();
  const wallHits = new Set<number>();
  const bellRams = new Set<number>();
  const trapRimHitIds = new Set<number>();
  const obstacleHits: CollisionHit[] = [];
  const pending: Array<{
    a: BallBody;
    b: BallBody;
    nx: number;
    ny: number;
    relSpeed: number;
    relVx: number;
    relVy: number;
    netForwardA: number;
    netForwardB: number;
  }> = [];

  for (let i = 0; i < COLLISION_ITERS; i += 1) {
    for (const ball of live) {
      let blocked = resolveArenaObstacles(ball);
      if (ball.airborneRemain <= 0) {
        if (resolveAllStakes(ball, balls, obstacleHits)) {
          blocked = true;
        }
        if (resolveAllNailAnchors(ball, balls, obstacleHits)) {
          blocked = true;
        }
        if (resolveAllMirrorWalls(ball, balls, obstacleHits)) {
          blocked = true;
        }
        if (resolveAllPrismBoards(ball, balls, obstacleHits)) {
          blocked = true;
        }
        if (extras.altarBell && !ball.pveRole) {
          const bell = extras.altarBell;
          const dx = ball.x - bell.x;
          const dy = ball.y - bell.y;
          const dist = Math.hypot(dx, dy);
          const minDist = ball.radius + bell.radius;
          if (dist < minDist) {
            const nx = dist > 1e-6 ? dx / dist : ball.vx >= 0 ? -1 : 1;
            const ny = dist > 1e-6 ? dy / dist : 0;
            const preSpeed = Math.hypot(ball.vx, ball.vy);
            const hadRam = ball.activeRamRemain > 0;
            const approaching = ball.vx * nx + ball.vy * ny < -0.05;
            ball.x = bell.x + nx * minDist;
            ball.y = bell.y + ny * minDist;
            if (bounceAlongInwardNormal(ball, nx, ny)) {
              blocked = true;
            }
            openActiveRam(ball);
            if (approaching && (preSpeed >= ALTAR_BELL_RAM_MIN_SPEED || hadRam)) {
              bellRams.add(ball.id);
            }
          }
        }
      }
      const fence = extras.stalls && extras.stalls.length > 0 ? stallForBall(ball, extras.stalls) : null;
      if (fence && resolveStallInner(ball, fence)) {
        blocked = true;
      }
      if (
        extras.pveGateX != null &&
        ball.pveRole !== 'boss' &&
        ball.x + ball.radius > extras.pveGateX
      ) {
        ball.x = extras.pveGateX - ball.radius;
        if (bounceAlongInwardNormal(ball, -1, 0)) {
          blocked = true;
        }
      }
      if (blocked) {
        collided.add(ball.id);
        wallHits.add(ball.id);
      }
    }
    const groundedLive = live.filter((b) => b.airborneRemain <= 0);
    resolveTrapCages(groundedLive, obstacleHits, trapRimHitIds);
    for (let a = 0; a < live.length; a += 1) {
      for (let b = a + 1; b < live.length; b += 1) {
        if (isPveTramplePair(live[a], live[b])) {
          continue;
        }
        tryHookBrakeConvoyAttach(live[a], live[b], balls);
        const contact = resolveBallBall(live[a], live[b]);
        if (!contact || !contact.approaching) {
          continue;
        }
        collided.add(live[a].id);
        collided.add(live[b].id);
        const key = pairKey(live[a], live[b]);
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        pending.push({
          a: live[a],
          b: live[b],
          nx: contact.nx,
          ny: contact.ny,
          relSpeed: contact.relSpeed,
          relVx: contact.relVx,
          relVy: contact.relVy,
          netForwardA: contact.netForwardA,
          netForwardB: contact.netForwardB,
        });
      }
    }
    resolveTrapCages(groundedLive, obstacleHits, trapRimHitIds);
  }

  const hits: CollisionHit[] = [...obstacleHits];
  const heals: HealPulse[] = [];
  finishHookBrakeConvoy(balls, stepDt, wallHits);
  for (const contact of pending) {
    hits.push(
      ...applyCollisionCombat(
        contact.a,
        contact.b,
        contact.nx,
        contact.ny,
        contact.relSpeed,
        contact.relVx,
        contact.relVy,
        contact.netForwardA,
        contact.netForwardB,
        false,
        live,
      ),
    );
  }
  // 独立枪尖先手穿刺：对本帧尚未发生身体圆碰撞的敌对活球对检测枪刃胶囊穿刺（2.0..3.44 中距掠刺）
  for (let a = 0; a < live.length; a += 1) {
    for (let b = a + 1; b < live.length; b += 1) {
      if (live[a].airborneRemain > 0 || live[b].airborneRemain > 0) {
        continue;
      }
      if (isPveTramplePair(live[a], live[b])) {
        continue;
      }
      const key = pairKey(live[a], live[b]);
      if (seen.has(key)) {
        continue;
      }
      const reachHits = applySpearReachCombat(live[a], live[b], live);
      if (reachHits.length > 0) {
        hits.push(...reachHits);
      }
    }
  }
  // 折星异化普攻【折射星镖】：近身枪尖未消耗 CD 时自动执行中距直飞/一次折壁星镖
  for (const ball of live) {
    if (ball.hero === 'prism' && ball.archetypeApplied && ball.spearCdRemain <= 0) {
      const dartHits = applyPrismBasicDart(ball, live);
      if (dartHits.length > 0) {
        hits.push(...dartHits);
      }
    }
  }

  for (const ball of live) {
    if (ball.waveSlamRemain > 0) {
      if (wallHits.has(ball.id) || trapRimHitIds.has(ball.id)) {
        const srcId = ball.waveSlamSourceId;
        const slamDmg = ball.waveSlamDamage && ball.waveSlamDamage > 0 ? ball.waveSlamDamage : RING_WAVE.wallSlamDamage;
        const slamStun = ball.waveSlamStun ?? 0;
        const cdSlot = ball.waveSlamCdSlot;
        const cdRefund = ball.waveSlamCdRefund ?? 0;
        ball.waveSlamRemain = 0;
        ball.waveSlamSourceId = -1;
        ball.waveSlamDamage = 0;
        ball.waveSlamStun = 0;
        ball.waveSlamCdSlot = undefined;
        ball.waveSlamCdRefund = 0;
        const src = balls.find((b) => b.id === srcId);
        if (src) {
          const slam = applySkillDamage(ball, src, slamDmg, {
            allowOfflineSource: true,
          });
          if (slam) {
            hits.push(slam);
          }
          if (slamStun > 0 && ball.invincibleRemain <= 0) {
            ball.stunRemain = Math.max(ball.stunRemain, slamStun);
          }
          if (cdSlot && cdRefund > 0) {
            const q = src.pendingSlotCdRefunds ?? [0, 0, 0, 0];
            q[cdSlot - 1] += cdRefund;
            src.pendingSlotCdRefunds = q;
          }
        }
      } else {
        ball.waveSlamRemain = Math.max(0, ball.waveSlamRemain - stepDt);
        if (ball.waveSlamRemain <= 0) {
          ball.waveSlamSourceId = -1;
          ball.waveSlamDamage = 0;
          ball.waveSlamStun = 0;
          ball.waveSlamCdSlot = undefined;
          ball.waveSlamCdRefund = 0;
        }
      }
    }

    if ((ball.steerLockRemain ?? 0) > 0 && wallHits.has(ball.id)) {
      const slamDmg = ball.steerLockSlamDamage ?? 0;
      const slamStun = ball.steerLockSlamStun ?? 0;
      const srcId = ball.steerLockSourceId ?? -1;
      ball.steerLockSlamDamage = 0;
      ball.steerLockSlamStun = 0;
      if (slamDmg > 0) {
        const src = balls.find((b) => b.id === srcId);
        if (src) {
          const hit = applySkillDamage(ball, src, slamDmg, { allowOfflineSource: true });
          if (hit) {
            hits.push(hit);
          }
          if (slamStun > 0 && ball.invincibleRemain <= 0) {
            ball.stunRemain = Math.max(ball.stunRemain, slamStun);
          }
        }
      }
    }

    if (wallHits.has(ball.id)) {
      redirectPrismUltOnBounce(ball, live);
    }

    if ((ball.chainTetherRemain ?? 0) > 0 && (ball.chainTetherOwnerId ?? -1) >= 0) {
      const owner = live.find((b) => b.id === ball.chainTetherOwnerId);
      if (owner) {
        const dx = owner.x - ball.x;
        const dy = owner.y - ball.y;
        const dist = Math.hypot(dx, dy);
        const maxD = ball.chainTetherMaxDist && ball.chainTetherMaxDist > 0 ? ball.chainTetherMaxDist : 5.5;
        if (dist > maxD && dist > 1e-5) {
          const nx = dx / dist;
          const ny = dy / dist;
          const outward = -(ball.vx * nx + ball.vy * ny);
          if (outward > 0) {
            ball.vx += nx * (outward + 1.8);
            ball.vy += ny * (outward + 1.8);
          }
          ball.x = owner.x - nx * maxD;
          ball.y = owner.y - ny * maxD;
        }
      }
    }

    if ((ball.wellTetherRemain ?? 0) > 0 && (ball.wellTetherOwnerId ?? -1) >= 0) {
      const stake = getStake(ball.wellTetherOwnerId!);
      if (stake) {
        const dx = stake.x - ball.x;
        const dy = stake.y - ball.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 1.0 && dist <= 7.0) {
          ball.vx += (dx / dist) * 5.2 * stepDt;
          ball.vy += (dy / dist) * 5.2 * stepDt;
        }
      }
    }

    applyFrictionAndFacing(ball, stepDt);
    capSpeed(ball);
    tickActiveRam(ball, stepDt);
    tickSpearCd(ball, stepDt);
    tickFineTune(ball, stepDt);
    tickInvincible(ball, stepDt);
    tickStun(ball, stepDt);
    tickSilence(ball, stepDt);
    const healSourceId = ball.healSourceId;
    const healed = tickHeal(ball, stepDt);
    if (healed > 0) {
      heals.push({
        unitId: ball.id,
        amount: healed,
        x: ball.x,
        y: ball.y,
        sourceId: healSourceId,
      });
    }
    const burner = live.find((item) => item.id === ball.burnSourceId);
    const burned = tickBurn(ball, stepDt, burner);
    if (burned) {
      hits.push(burned);
    }
    tickShield(ball, stepDt);

    const hadArmorBurst = ball.armorBurstArmed;
    const armorBrokeNow = hadArmorBurst && ball.armorBroken;
    tickArmor(ball, stepDt, (item) => {
      const allowMend = Boolean(item.nailArmorMendArmed);
      item.nailArmorMendArmed = false;
      if (!allowMend) {
        return;
      }
      const before = item.hp;
      const mendHeal = item.archetypeApplied ? 10 : NAIL_ARMOR.heal;
      item.hp = Math.min(item.maxHp, item.hp + mendHeal);
      const gained = item.hp - before;
      spawnNailBurst({
        kind: 'armorMend',
        ownerId: item.id,
        x: item.x,
        y: item.y,
        remain: 0.42,
        life: 0.42,
      });
      if (gained > 0) {
        heals.push({
          unitId: item.id,
          amount: gained,
          x: item.x,
          y: item.y,
          sourceId: item.id,
        });
      }
    });
    if (hadArmorBurst && (armorBrokeNow || ball.armorRemain <= 0)) {
      ball.armorBurstArmed = false;
      const burstR = ball.armorBurstRadiusOverride && ball.armorBurstRadiusOverride > 0
        ? ball.armorBurstRadiusOverride
        : NAIL_ARMOR.burstRadius;
      ball.armorBurstRadiusOverride = 0;
      if (ball.inPlay) {
        for (const { target } of pickEnemiesAround(ball, live, ball.x, ball.y, burstR)) {
          const ironHit = applySkillDamage(target, ball, NAIL_ARMOR.burstDamage);
          if (ironHit) {
            hits.push(ironHit);
          }
        }
        if (armorBrokeNow) {
          spawnNailBurst({
            kind: 'pinShatter',
            ownerId: ball.id,
            x: ball.x,
            y: ball.y,
            dirX: ball.facingX,
            dirY: ball.facingY,
            remain: 0.42,
            life: 0.42,
          });
        }
      }
    }

    tickReflect(ball, stepDt);
    tickPin(ball, stepDt, NAIL_PIN.breakDist);
    tickGraze(ball, stepDt);
    tickEchoMark(ball, stepDt);
    tickRefract(ball, stepDt, (item) => {
      const allowNova = Boolean(item.mirrorRefractAllowNova);
      const allowBoost = Boolean(item.mirrorRefractAllowBoost);
      const novaDmg =
        item.refractNovaDamage && item.refractNovaDamage > 0
          ? item.refractNovaDamage
          : MIRROR_REFRACT.endSplashDamage;
      const boostSpd =
        item.refractEndBoostSpeed && item.refractEndBoostSpeed > 0
          ? item.refractEndBoostSpeed
          : MIRROR_REFRACT.endBoostSpeed;
      const boostAllies = Boolean(item.refractEndBoostAlly);
      item.refractLedgerMul = 1;
      item.refractNovaDamage = 0;
      item.refractEndBoostSpeed = 0;
      item.refractEndBoostAlly = false;
      item.mirrorRefractAllowNova = false;
      item.mirrorRefractAllowBoost = false;
      if (!allowNova && !allowBoost) {
        return;
      }
      if (allowNova) {
        for (const { target } of pickEnemiesAround(item, live, item.x, item.y, MIRROR_REFRACT.endSplashRadius)) {
          const prismHit = applySkillDamage(target, item, novaDmg);
          if (prismHit) {
            hits.push(prismHit);
          }
        }
      }
      if (allowBoost) {
        const boostUnit = (u: BallBody): void => {
          u.gallopCharge = Math.max(u.gallopCharge, 0.55);
          const curSpd = Math.hypot(u.vx, u.vy);
          if (curSpd > 0.1 && curSpd < boostSpd) {
            const dir = unitVec(u.vx, u.vy) ?? unitVec(u.facingX, u.facingY);
            if (dir) {
              u.vx = dir.x * boostSpd;
              u.vy = dir.y * boostSpd;
              if (boostSpd > 8) {
                u.allowOverCap = true;
              }
            }
          }
        };
        boostUnit(item);
        if (boostAllies) {
          for (const other of live) {
            if (other.id !== item.id && other.team && item.team && other.team === item.team) {
              if (Math.hypot(other.x - item.x, other.y - item.y) <= 4.2 + other.radius) {
                boostUnit(other);
              }
            }
          }
        }
      }
      spawnMirrorBurst({
        kind: 'refractOpen',
        ownerId: item.id,
        x: item.x,
        y: item.y,
        remain: 0.36,
        life: 0.36,
      });
    });
    tickPotionBuffs(ball, stepDt);
    tickHookShoveShield(ball, stepDt);
    tickQuakeAndGaleBuffs(ball, stepDt);
    if (collided.has(ball.id)) {
      openFineTune(ball);
      if (wallHits.has(ball.id)) {
        ball.wallReboundReady = true;
      }
    }
  }

  tickQuakeFields(balls, stepDt);
  hits.push(...tickGaleFields(balls, stepDt));
  hits.push(...tickPrismFields(balls, stepDt));
  hits.push(...tickTacticalMarkers(balls, stepDt));
  hits.push(...tickHookBleeds(stepDt, balls));
  hits.push(...tickMagnetWellBlasts(balls, stepDt));
  heals.push(...takeChainEqualizeHeals());
  tickEqualizeFlashes(stepDt);

  return {
    hits,
    heals,
    collidedIds: [...collided],
    wallHitIds: [...wallHits],
    bellRamIds: [...bellRams],
    contactPairs: pending.map((c) => [c.a.id, c.b.id] as [number, number]),
  };
}
