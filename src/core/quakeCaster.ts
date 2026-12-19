import { arenaHeight, arenaWidth } from './arenaBounds';
import { consumeAimBreak, openActiveRam, skillsBlocked, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { applyHardCc } from './hardCc';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import { grantQuakeRoarShield } from './hookShield';
import { QUAKE_LEAP_TECH } from './hookTech';
import { triggerGearOnSkillMiss } from './gearCombat';
import type { HeroId } from '../heroes/heroIds';
import {
  QUAKE_FISSURE,
  QUAKE_LEAP,
  QUAKE_ROAR,
  QUAKE_SWING,
  QUAKE_ULT,
  quakeIsDisplace,
  quakeSkillCd,
  quakeWindup,
} from '../heroes/quakeKit';
import { RING_TRAP } from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { tryWavePoloBall } from './poloBall';
import {
  segmentCrossesAnyObstacle,
  shatterObstaclesAlongFissure,
  spawnQuakeBurst,
  spawnQuakeFissure,
  spawnQuakeRubble,
} from './quakeFields';
import type { SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { applySkillDamage } from './skillHits';
import { distToSegment, pickEnemiesAround, pickFanEnemiesWithRadius, unitVec } from './skillQuery';
import { setFacingFrom } from './skillStub';
import { raycastTerrainGrapple } from './tacticalMarkers';
import { resolveTechBranch } from './techIds';
import { flashEnemyTrapBlock, isInEnemyTrap } from './trapZones';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';

const TIME_EPS = 1e-7;

type Effect =
  | { kind: 'windup'; slot: SkillSlot; remain: number; aimX: number; aimY: number }
  | {
      kind: 'leap';
      dirX: number;
      dirY: number;
      speed: number;
      remain: number;
      startX: number;
      startY: number;
      crossedObstacle: boolean;
    }
  | {
      kind: 'meteor';
      dirX: number;
      dirY: number;
      remainDist: number;
      remainTime: number;
      pinnedEnemyId: number;
      lastX: number;
      lastY: number;
    };

function emptyCds(): SkillCds {
  return [0, 0, 0, 0];
}

function aimOf(ball: BallBody, sample: ActionSample): { x: number; y: number } {
  if (sample.hasAim) {
    const u = unitVec(sample.aimX, sample.aimY);
    if (u) {
      return u;
    }
  }
  return unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
}

/** 震锤施放器：1 摆锤 / 2 裂地 / 3 踏岳 / 4 怒铠 / 5 陨星贯阵。 */
export function createQuakeCaster(
  getTechs?: () => import('./techIds').CombatTechSnapshot,
): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let now = 0;
  let pendingHits: CollisionHit[] = [];

  const startCd = (slot: SkillSlot): void => {
    if (slot <= 4) {
      cds[slot - 1] = quakeSkillCd(slot);
    }
  };

  const punishDisplace = (slot: SkillSlot, ball?: BallBody): void => {
    if (slot <= 4) {
      cds[slot - 1] = RING_TRAP.punishCd;
    }
    aimingSlot = 0;
    effect = null;
    if (ball) {
      flashEnemyTrapBlock(ball);
    }
  };

  const blockedByTrap = (ball: BallBody, slot: SkillSlot): boolean =>
    quakeIsDisplace(slot) && isInEnemyTrap(ball);

  const resolveSwing = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const swingBranch = resolveTechBranch(getTechs?.(), 'quakeSwing');
    const dir = unitVec(aimX, aimY) ?? { x: 1, y: 0 };
    const halfRad = swingBranch === 'b' ? Math.PI : (QUAKE_SWING.fanDeg * Math.PI) / 360;
    const curSpeed = Math.hypot(ball.vx, ball.vy);
    const maxMom = swingBranch === 'a' ? QUAKE_SWING.maxMomentumBonus * 2 : QUAKE_SWING.maxMomentumBonus;
    const speedScale = swingBranch === 'a' ? QUAKE_SWING.speedScale * 1.65 : QUAKE_SWING.speedScale;
    const momentumBonus = Math.min(maxMom, curSpeed * speedScale);
    const crushOn = ball.quakeCrushRemain > 0;
    const kineticMul = ball.archetypeApplied
      ? ball.gallopCharge >= 0.72
        ? 1.12
        : ball.gallopCharge < 0.28
          ? 0.9
          : 1
      : 1;
    const totalDamage =
      (QUAKE_SWING.baseDamage + momentumBonus) * kineticMul +
      (crushOn ? QUAKE_ROAR.crushBonusDamage : 0);
    const pen = crushOn ? (ball.quakeCrushPenRatio || QUAKE_ROAR.crushPenetrateRatio) : 0;

    tryWavePoloBall(ball, dir.x, dir.y, halfRad, QUAKE_SWING.range);

    const hits: CollisionHit[] = [];
    const targets =
      swingBranch === 'b'
        ? pickEnemiesAround(ball, roster, ball.x, ball.y, QUAKE_SWING.range)
        : pickFanEnemiesWithRadius(
            ball,
            roster,
            dir.x,
            dir.y,
            halfRad,
            QUAKE_SWING.range,
            ball.radius,
            false,
          );
    for (const { target } of targets) {
      const dmg = applySkillDamage(
        target,
        ball,
        totalDamage,
        pen > 0 ? { penetrateMitigationRatio: pen } : undefined,
      );
      if (dmg) {
        hits.push(dmg);
      }
      const pushDir = unitVec(target.x - ball.x, target.y - ball.y) ?? dir;
      target.vx = pushDir.x * QUAKE_SWING.knockback;
      target.vy = pushDir.y * QUAKE_SWING.knockback;
      target.allowOverCap = true;
      if (swingBranch === 'a') {
        target.waveSlamRemain = Math.max(target.waveSlamRemain, 0.5);
        target.waveSlamSourceId = ball.id;
        target.waveSlamDamage = 16;
      }
    }
    if (crushOn && hits.length > 0) {
      const left = (ball.quakeCrushCharges ?? 1) - 1;
      if (left > 0) {
        ball.quakeCrushCharges = left;
      } else {
        ball.quakeCrushRemain = 0;
        ball.quakeCrushCharges = 0;
        ball.quakeCrushPenRatio = 0;
      }
    }
    if (swingBranch === 'b' && hits.length > 0) {
      ball.hp = Math.min(ball.maxHp, ball.hp + 14);
      cds[0] = Math.max(0, cds[0] - 1.5);
    }

    if (targets.length === 0) {
      if (swingBranch === 'b') {
        const terrainHit = raycastTerrainGrapple(
          ball.x,
          ball.y,
          dir.x,
          dir.y,
          QUAKE_SWING.wallCheckDist + ball.radius,
          1.05,
        );
        const w = arenaWidth();
        const h = arenaHeight();
        const nearBoundary =
          ball.x + dir.x * QUAKE_SWING.wallCheckDist <= 1.2 ||
          ball.x + dir.x * QUAKE_SWING.wallCheckDist >= w - 1.2 ||
          ball.y + dir.y * QUAKE_SWING.wallCheckDist <= 1.2 ||
          ball.y + dir.y * QUAKE_SWING.wallCheckDist >= h - 1.2;
        if (terrainHit || nearBoundary) {
          ball.vx = -dir.x * QUAKE_SWING.wallRecoilSpeed;
          ball.vy = -dir.y * QUAKE_SWING.wallRecoilSpeed;
          ball.facingX = -dir.x;
          ball.facingY = -dir.y;
          openActiveRam(ball);
        }
      }
      triggerGearOnSkillMiss(ball, 1, QUAKE_SWING.cd);
    }

    spawnQuakeBurst({
      kind: 'swingArc',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      dirX: dir.x,
      dirY: dir.y,
      radius: QUAKE_SWING.range,
      halfRad,
      remain: 0.34,
      life: 0.34,
    });
    return hits;
  };

  const resolveFissure = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const fisBranch = resolveTechBranch(getTechs?.(), 'quakeFissure');
    const dir = unitVec(aimX, aimY) ?? { x: 1, y: 0 };
    const len = fisBranch === 'a' ? 8.2 : QUAKE_FISSURE.length;
    const x0 = ball.x + dir.x * 0.7;
    const y0 = ball.y + dir.y * 0.7;
    const x1 = ball.x + dir.x * len;
    const y1 = ball.y + dir.y * len;

    const points: Array<{ x: number; y: number }> = [];
    let hadObstacle = false;
    if (fisBranch === 'b') {
      const shattered = shatterObstaclesAlongFissure(ball, x0, y0, x1, y1, QUAKE_FISSURE.halfWidth);
      points.push(...shattered.points);
      hadObstacle = points.length > 0;
      if (!hadObstacle) {
        const w = arenaWidth();
        const h = arenaHeight();
        points.push({
          x: Math.max(0.8, Math.min(w - 0.8, x1)),
          y: Math.max(0.8, Math.min(h - 0.8, y1)),
        });
      }
    }

    spawnQuakeFissure(ball, x0, y0, x1, y1, {
      duration: fisBranch === 'b' && hadObstacle ? 4.5 : QUAKE_FISSURE.groundDuration,
      allyBoostSpeed: fisBranch === 'a' ? 8.4 : undefined,
    });
    const hitBall = tryWavePoloBall(ball, dir.x, dir.y, 0.35, len);

    const hits: CollisionHit[] = [];
    for (const foe of roster) {
      if (!foe.inPlay || foe.id === ball.id || (foe.team && ball.team && foe.team === ball.team)) {
        continue;
      }
      if (distToSegment(foe.x, foe.y, x0, y0, x1, y1) <= QUAKE_FISSURE.halfWidth + foe.radius) {
        const dmg = applySkillDamage(foe, ball, QUAKE_FISSURE.damage);
        if (dmg) {
          hits.push(dmg);
        }
        foe.vx *= QUAKE_FISSURE.slowMul;
        foe.vy *= QUAKE_FISSURE.slowMul;
      }
    }

    if (points.length > 0) {
      const aftershockHitIds = new Set<number>();
      for (const pt of points) {
        spawnQuakeBurst({
          kind: 'crater',
          ownerId: ball.id,
          x: pt.x,
          y: pt.y,
          radius: QUAKE_FISSURE.aftershockRadius,
          remain: 0.45,
          life: 0.45,
        });
        for (const { target } of pickEnemiesAround(ball, roster, pt.x, pt.y, QUAKE_FISSURE.aftershockRadius)) {
          if (aftershockHitIds.has(target.id)) {
            continue;
          }
          aftershockHitIds.add(target.id);
          const extra = applySkillDamage(target, ball, QUAKE_FISSURE.aftershockDamage);
          if (extra) {
            hits.push(extra);
          }
          if (fisBranch === 'b' && hadObstacle) {
            applyHardCc(target, 0.65, now);
          }
        }
      }
    }

    if (fisBranch === 'a' && hits.length > 0) {
      ball.spearCdRemain = 0;
    }
    if (hits.length === 0 && !hitBall) {
      triggerGearOnSkillMiss(ball, 2, QUAKE_FISSURE.cd);
    }
    return hits;
  };

  const beginLeap = (ball: BallBody, aimX: number, aimY: number): void => {
    const leapBranch = resolveTechBranch(getTechs?.(), 'quakeLeap');
    const dir = unitVec(aimX, aimY) ?? { x: 1, y: 0 };
    const dist = leapBranch === 'b' ? QUAKE_LEAP_TECH.bLeapDist : QUAKE_LEAP.leapDist;
    const speed = dist / QUAKE_LEAP.leapTime;
    const endX = ball.x + dir.x * dist;
    const endY = ball.y + dir.y * dist;
    const crossed = segmentCrossesAnyObstacle(ball.x, ball.y, endX, endY);

    ball.airborneRemain = QUAKE_LEAP.leapTime + 0.02;
    ball.suppressCombat = true;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
    ball.vx = dir.x * speed;
    ball.vy = dir.y * speed;
    ball.facingX = dir.x;
    ball.facingY = dir.y;
    effect = {
      kind: 'leap',
      dirX: dir.x,
      dirY: dir.y,
      speed,
      remain: QUAKE_LEAP.leapTime,
      startX: ball.x,
      startY: ball.y,
      crossedObstacle: crossed,
    };
  };

  const finishLeap = (
    ball: BallBody,
    leap: Extract<Effect, { kind: 'leap' }>,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    ball.airborneRemain = 0;
    ball.suppressCombat = false;
    ball.frictionMul = 1;
    ball.vx = leap.dirX * QUAKE_LEAP.landSpeed;
    ball.vy = leap.dirY * QUAKE_LEAP.landSpeed;

    const leapBranch = resolveTechBranch(getTechs?.(), 'quakeLeap');
    if (leapBranch === 'a') {
      openActiveRam(ball);
    }
    const radius = QUAKE_LEAP.landRadius + (leapBranch === 'a' ? QUAKE_LEAP_TECH.extraLandRadius : 0);
    const kineticLeapMul = ball.archetypeApplied && ball.gallopCharge >= 0.72 ? 1.12 : 1;
    const dmgVal =
      (QUAKE_LEAP.landDamage + (leapBranch === 'a' ? QUAKE_LEAP_TECH.bonusLandDamage : 0)) *
      kineticLeapMul;
    const stunSec = leapBranch === 'b' ? QUAKE_LEAP_TECH.bLandStun : QUAKE_LEAP.landStun;
    const crossedNow =
      leap.crossedObstacle || segmentCrossesAnyObstacle(leap.startX, leap.startY, ball.x, ball.y);

    const hits: CollisionHit[] = [];
    let hitEnemy = false;
    for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, radius)) {
      hitEnemy = true;
      const dmg = applySkillDamage(target, ball, dmgVal);
      if (dmg) {
        hits.push(dmg);
      }
      applyHardCc(target, stunSec, now);
    }

    if (!hitEnemy) {
      triggerGearOnSkillMiss(ball, 3, QUAKE_LEAP.cd);
    }
    if (leapBranch === 'a' && (crossedNow || hitEnemy)) {
      cds[2] = Math.max(0, cds[2] - QUAKE_LEAP.cd * QUAKE_LEAP_TECH.cdRefundRatio);
    }
    if (leapBranch === 'b') {
      spawnQuakeRubble(ball, ball.x, ball.y, {
        radius: QUAKE_LEAP_TECH.bRubbleRadius,
        duration: QUAKE_LEAP_TECH.bRubbleDuration,
      });
    }

    spawnQuakeBurst({
      kind: 'crater',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      radius,
      remain: 0.48,
      life: 0.48,
    });
    return hits;
  };

  const resolveRoar = (ball: BallBody, aimX: number, aimY: number, roster: readonly BallBody[]): CollisionHit[] => {
    const roarBranch = resolveTechBranch(getTechs?.(), 'quakeRoar');
    const dir = unitVec(aimX, aimY) ?? unitVec(ball.vx, ball.vy) ?? { x: ball.facingX, y: ball.facingY };
    const shieldHp = roarBranch === 'b' ? 55 : QUAKE_ROAR.shieldHp;
    const shieldSec = roarBranch === 'b' ? 3.8 : QUAKE_ROAR.shieldSec;
    grantQuakeRoarShield(ball, shieldHp, shieldSec);
    if (roarBranch === 'a') {
      ball.quakeCrushRemain = QUAKE_ROAR.crushWindowSec;
      ball.quakeCrushCharges = 2;
      ball.quakeCrushPenRatio = 0.75;
      cds[0] = Math.max(0, cds[0] - 3.0);
      openActiveRam(ball);
    }
    const curSpd = Math.hypot(ball.vx, ball.vy);
    if (curSpd < QUAKE_ROAR.chargeSpeed) {
      ball.vx = dir.x * QUAKE_ROAR.chargeSpeed;
      ball.vy = dir.y * QUAKE_ROAR.chargeSpeed;
      ball.facingX = dir.x;
      ball.facingY = dir.y;
    }

    const roarR = roarBranch === 'b' ? 3.6 : QUAKE_ROAR.roarRadius;
    const hits: CollisionHit[] = [];
    if (roarBranch === 'b') {
      for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, roarR)) {
        const dmg = applySkillDamage(target, ball, QUAKE_ROAR.roarDamage);
        if (dmg) {
          hits.push(dmg);
        }
        const pDir = unitVec(target.x - ball.x, target.y - ball.y) ?? dir;
        target.vx += pDir.x * QUAKE_ROAR.roarPush;
        target.vy += pDir.y * QUAKE_ROAR.roarPush;
        applyHardCc(target, 0.55, now);
      }
      for (const ally of roster) {
        if (!ally.inPlay || ally.id === ball.id) {
          continue;
        }
        if (ally.team && ball.team && ally.team === ball.team) {
          if (Math.hypot(ally.x - ball.x, ally.y - ball.y) <= 4.0 + ally.radius) {
            grantQuakeRoarShield(ally, 25, 3.0);
          }
        }
      }
    }

    spawnQuakeBurst({
      kind: 'roarWave',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      radius: roarR,
      remain: 0.42,
      life: 0.42,
    });
    return hits;
  };

  const beginMeteorUlt = (ball: BallBody, aimX: number, aimY: number): void => {
    const dir = unitVec(aimX, aimY) ?? { x: 1, y: 0 };
    ball.suppressCombat = true;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
    ball.vx = dir.x * QUAKE_ULT.chargeSpeed;
    ball.vy = dir.y * QUAKE_ULT.chargeSpeed;
    ball.facingX = dir.x;
    ball.facingY = dir.y;
    effect = {
      kind: 'meteor',
      dirX: dir.x,
      dirY: dir.y,
      remainDist: QUAKE_ULT.maxDist,
      remainTime: QUAKE_ULT.maxDist / QUAKE_ULT.chargeSpeed + 0.12,
      pinnedEnemyId: -1,
      lastX: ball.x,
      lastY: ball.y,
    };
  };

  const finishMeteorUlt = (
    ball: BallBody,
    meteor: Extract<Effect, { kind: 'meteor' }>,
    roster: readonly BallBody[],
    slammedWall: boolean,
  ): CollisionHit[] => {
    ball.suppressCombat = false;
    ball.frictionMul = 1;
    ball.vx = meteor.dirX * 5.2;
    ball.vy = meteor.dirY * 5.2;
    openActiveRam(ball);

    spawnQuakeRubble(ball, ball.x, ball.y);
    spawnQuakeBurst({
      kind: 'crater',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      radius: QUAKE_ULT.quakeRadius,
      isUlt: true,
      remain: 0.62,
      life: 0.62,
    });

    const hits: CollisionHit[] = [];
    const hitIds = new Set<number>();
    const pinnedEnemy =
      meteor.pinnedEnemyId > 0 ? roster.find((b) => b.id === meteor.pinnedEnemyId && b.inPlay) : undefined;

    if (pinnedEnemy) {
      hitIds.add(pinnedEnemy.id);
      const total = QUAKE_ULT.baseDamage + (slammedWall ? QUAKE_ULT.wallSlamBonus : 0);
      const dmg = applySkillDamage(pinnedEnemy, ball, total, { noUltCredit: true });
      if (dmg) {
        hits.push(dmg);
      }
      if (slammedWall) {
        applyHardCc(pinnedEnemy, QUAKE_ULT.wallStun, now);
      }
    }

    for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, QUAKE_ULT.quakeRadius)) {
      if (hitIds.has(target.id)) {
        continue;
      }
      hitIds.add(target.id);
      const total = QUAKE_ULT.baseDamage + (slammedWall ? QUAKE_ULT.wallSlamBonus * 0.5 : 0);
      const dmg = applySkillDamage(target, ball, total, { noUltCredit: true });
      if (dmg) {
        hits.push(dmg);
      }
      if (slammedWall) {
        applyHardCc(target, QUAKE_ULT.wallStun * 0.7, now);
      }
    }
    return hits;
  };

  const castImmediate = (
    ball: BallBody,
    slot: SkillSlot,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): void => {
    setFacingFrom(ball, aimX, aimY);
    if (slot === 5) {
      beginMeteorUlt(ball, aimX, aimY);
      return;
    }
    if (slot === 1) {
      pendingHits.push(...resolveSwing(ball, aimX, aimY, roster));
    } else if (slot === 2) {
      pendingHits.push(...resolveFissure(ball, aimX, aimY, roster));
    } else if (slot === 3) {
      beginLeap(ball, aimX, aimY);
    } else if (slot === 4) {
      pendingHits.push(...resolveRoar(ball, aimX, aimY, roster));
    }
  };

  const fireSlot = (ball: BallBody, slot: SkillSlot, sample: ActionSample, roster: readonly BallBody[]): void => {
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
      return;
    }
    const dir = aimOf(ball, sample);
    setFacingFrom(ball, dir.x, dir.y);
    if (slot === 5) {
      if (!spendUltEnergy(ball)) {
        aimingSlot = 0;
        return;
      }
    } else {
      startCd(slot);
    }
    aimingSlot = 0;
    const windup = quakeWindup(slot);
    if (windup <= 0) {
      castImmediate(ball, slot, dir.x, dir.y, roster);
      return;
    }
    effect = { kind: 'windup', slot, remain: windup, aimX: dir.x, aimY: dir.y };
  };

  return {
    handleInput(ball, sample, roster = []) {
      if (!ball.inPlay) {
        aimingSlot = 0;
        effect = null;
        return;
      }
      if (consumeAimBreak(ball)) {
        aimingSlot = 0;
      }
      if (skillsBlocked(ball)) {
        aimingSlot = 0;
        if (effect?.kind === 'windup') {
          effect = null;
        }
        return;
      }
      if (sample.cancelAim) {
        aimingSlot = 0;
        return;
      }
      if (effect !== null) {
        return;
      }

      const press = sample.skillPress;
      if (press !== 0) {
        const ready = press === 5 ? canSpendUlt(ball) : cds[press - 1] <= TIME_EPS;
        if (aimingSlot === press) {
          if (convoyBlocksSkillRelease(ball, press)) {
            aimingSlot = 0;
          } else if (ready) {
            fireSlot(ball, press, sample, roster);
          } else {
            aimingSlot = 0;
          }
          return;
        }
        if (ready) {
          aimingSlot = press;
          if (sample.confirmRelease && !convoyBlocksSkillRelease(ball, press)) {
            fireSlot(ball, press, sample, roster);
          }
        }
        return;
      }

      if (sample.confirmRelease && aimingSlot !== 0 && !convoyBlocksSkillRelease(ball, aimingSlot)) {
        const ready = aimingSlot === 5 ? canSpendUlt(ball) : cds[aimingSlot - 1] <= TIME_EPS;
        if (ready) {
          fireSlot(ball, aimingSlot, sample, roster);
        } else {
          aimingSlot = 0;
        }
      }
    },

    tick(ball, dt, roster) {
      const step = Math.max(0, dt);
      now += step;
      for (let i = 0; i < 4; i += 1) {
        if (cds[i] > 0) {
          cds[i] = Math.max(0, cds[i] - step);
        }
      }
      const out = pendingHits.length > 0 ? pendingHits.splice(0, pendingHits.length) : [];
      if (!ball.inPlay) {
        aimingSlot = 0;
        effect = null;
        ball.airborneRemain = 0;
        ball.suppressCombat = false;
        ball.frictionMul = 1;
        return out;
      }
      if (effect?.kind === 'windup') {
        if (skillsBlocked(ball)) {
          effect = null;
          return out;
        }
        effect.remain -= step;
        if (effect.remain <= TIME_EPS) {
          const done = effect;
          effect = null;
          if (blockedByTrap(ball, done.slot)) {
            punishDisplace(done.slot);
            return out;
          }
          castImmediate(ball, done.slot, done.aimX, done.aimY, roster);
          if (pendingHits.length > 0) {
            out.push(...pendingHits.splice(0, pendingHits.length));
          }
        }
      } else if (effect?.kind === 'leap') {
        ball.airborneRemain = Math.max(ball.airborneRemain, effect.remain + 0.01);
        ball.allowOverCap = true;
        ball.frictionMul = 0;
        ball.vx = effect.dirX * effect.speed;
        ball.vy = effect.dirY * effect.speed;
        effect.remain -= step;
        if (effect.remain <= TIME_EPS) {
          const done = effect;
          effect = null;
          out.push(...finishLeap(ball, done, roster));
        }
      } else if (effect?.kind === 'meteor') {
        ball.allowOverCap = true;
        ball.frictionMul = 0;
        ball.vx = effect.dirX * QUAKE_ULT.chargeSpeed;
        ball.vy = effect.dirY * QUAKE_ULT.chargeSpeed;
        // 吸附沿途碰到的首名敌人并顶在锤前推行
        if (effect.pinnedEnemyId < 0) {
          for (const foe of roster) {
            if (!foe.inPlay || foe.id === ball.id || foe.invincibleRemain > 0) {
              continue;
            }
            if (foe.team && ball.team && foe.team === ball.team) {
              continue;
            }
            if (Math.hypot(foe.x - ball.x, foe.y - ball.y) <= ball.radius + foe.radius + 0.55) {
              effect.pinnedEnemyId = foe.id;
              break;
            }
          }
        }
        if (effect.pinnedEnemyId > 0) {
          const pinnedId = effect.pinnedEnemyId;
          const pinned = roster.find((b) => b.id === pinnedId);
          if (pinned && pinned.inPlay) {
            const w = arenaWidth();
            const h = arenaHeight();
            pinned.x = Math.max(pinned.radius, Math.min(w - pinned.radius, ball.x + effect.dirX * (ball.radius + pinned.radius + 0.08)));
            pinned.y = Math.max(pinned.radius, Math.min(h - pinned.radius, ball.y + effect.dirY * (ball.radius + pinned.radius + 0.08)));
            pinned.vx = ball.vx;
            pinned.vy = ball.vy;
          }
        }
      }
      return out;
    },

    afterPhysics(ball, dt, roster, wallHit) {
      if (!ball.inPlay || !effect) {
        return [];
      }
      if (effect.kind === 'meteor') {
        const step = Math.max(0, dt);
        const moved = Math.hypot(ball.x - effect.lastX, ball.y - effect.lastY);
        effect.lastX = ball.x;
        effect.lastY = ball.y;
        effect.remainDist -= moved;
        effect.remainTime -= step;

        let pinnedHitWall = false;
        if (effect.pinnedEnemyId > 0) {
          const pinnedId = effect.pinnedEnemyId;
          const pinned = roster.find((b) => b.id === pinnedId && b.inPlay);
          if (pinned) {
            const w = arenaWidth();
            const h = arenaHeight();
            const lead = ball.radius + pinned.radius + 0.08;
            const wantX = ball.x + effect.dirX * lead;
            const wantY = ball.y + effect.dirY * lead;
            if (
              wantX <= pinned.radius + 0.06 ||
              wantX >= w - pinned.radius - 0.06 ||
              wantY <= pinned.radius + 0.06 ||
              wantY >= h - pinned.radius - 0.06
            ) {
              pinnedHitWall = true;
            } else if (
              raycastTerrainGrapple(
                ball.x,
                ball.y,
                effect.dirX,
                effect.dirY,
                lead + pinned.radius + 0.12,
                1.0,
              )
            ) {
              pinnedHitWall = true;
            }
            pinned.x = Math.max(pinned.radius, Math.min(w - pinned.radius, wantX));
            pinned.y = Math.max(pinned.radius, Math.min(h - pinned.radius, wantY));
          }
        }

        const slammed = wallHit || pinnedHitWall;
        if (slammed || effect.remainDist <= 0.05 || effect.remainTime <= TIME_EPS) {
          const done = effect;
          effect = null;
          return finishMeteorUlt(ball, done, roster, slammed);
        }
      }
      return [];
    },

    reset() {
      aimingSlot = 0;
      cds[0] = 0;
      cds[1] = 0;
      cds[2] = 0;
      cds[3] = 0;
      effect = null;
      pendingHits = [];
    },

    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getWindup(): WindupInfo | null {
      if (effect?.kind === 'windup') {
        return { slot: effect.slot, remain: effect.remain };
      }
      return null;
    },
    isHardBusy: () => effect !== null,
    isDisplacing: () => effect !== null && (effect.kind === 'leap' || effect.kind === 'meteor'),
    capSkillCd(slot, maxRemain) {
      const idx = slot - 1;
      if (cds[idx] > maxRemain) {
        cds[idx] = Math.max(0, maxRemain);
      }
    },
    getHero: (): HeroId => 'quake',
  };
}
