import { arenaHeight, arenaWidth } from './arenaBounds';
import type { BallBody } from './ballBody';
import { consumeAimBreak, grantBonusShield, openActiveRam, skillsBlocked } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { HeroId } from '../heroes/heroIds';
import {
  RING_FIELD,
  RING_SLIDE,
  RING_TRAP,
  RING_ULT,
  RING_WAVE,
  ringIsDisplace,
  ringSkillCd,
  ringTrapCenter,
  ringUltCenter,
  ringWindup,
} from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { RING_GLOW_TECH } from './hookTech';
import { triggerGearOnSkillMiss } from './gearCombat';
import { applySkillDamage } from './skillHits';
import { pickEnemiesAround, pickFanEnemies, unitVec } from './skillQuery';
import type { SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { setFacingFrom } from './skillStub';
import { placeMagnetWell } from './magnetWells';
import { tryWavePoloBall } from './poloBall';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import { resolveTechBranch } from './techIds';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';
import { resolveArenaObstacles } from './wallBounce';
import {
  clearRingSlideFx,
  clearRingWindupFx,
  setRingSlideFx,
  setRingWindupFx,
  spawnRingBurst,
} from './ringSkillFx';
import {
  clearTrapZone,
  flashEnemyTrapBlock,
  isInEnemyTrap,
  markTrapOccupants,
  setTrapZone,
  tickTrapZone,
} from './trapZones';

const TIME_EPS = 1e-7;
const TOUCH_PAD = 0.14;

type Effect = {
  kind: 'windup';
  slot: SkillSlot;
  remain: number;
  aimX: number;
  aimY: number;
  markX: number;
  markY: number;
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
  const face = unitVec(ball.facingX, ball.facingY);
  return face ?? { x: 1, y: 0 };
}

function markOf(ball: BallBody, sample: ActionSample): { x: number; y: number } {
  return ringTrapCenter(ball, sample.pointerX, sample.pointerY, sample.hasPointer);
}

function ultMarkOf(ball: BallBody, sample: ActionSample): { x: number; y: number } {
  return ringUltCenter(ball, sample.pointerX, sample.pointerY, sample.hasPointer);
}

function isInOpenField(ball: BallBody): boolean {
  const pad = ball.radius + 0.35;
  return (
    ball.x > pad &&
    ball.x < arenaWidth() - pad &&
    ball.y > pad &&
    ball.y < arenaHeight() - pad
  );
}

/** 磁环施放：辉环起手磁脉冲+持续磁蚀、斥波撞墙追加震伤、壁行旷野磁浮巡航+弹射磁暴冲击、囚环落圈锁磁+电笼+己方跳板。 */
export function createRingCaster(
  getTechs?: () => import('./techIds').CombatTechSnapshot,
): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let fieldRemain = 0;
  let fieldVortex = false;
  let slideRemain = 0;
  let slideElapsed = 0;
  let slideWallCharged = false;
  let slideImpactRemain = 0;
  let slideImpactWallCharged = false;
  let ownerId = -1;
  let pendingHits: CollisionHit[] = [];

  const bindOwner = (ball: BallBody): void => {
    ownerId = ball.id;
  };

  const startCd = (slot: SkillSlot): void => {
    cds[slot - 1] = ringSkillCd(slot);
  };

  const punishDisplace = (slot: SkillSlot, ball?: BallBody): void => {
    cds[slot - 1] = RING_TRAP.punishCd;
    aimingSlot = 0;
    effect = null;
    if (ownerId >= 0) {
      clearRingWindupFx(ownerId);
    }
    if (ball) {
      flashEnemyTrapBlock(ball);
    }
  };

  const blockedByTrap = (ball: BallBody, slot: SkillSlot): boolean => {
    return ringIsDisplace(slot) && isInEnemyTrap(ball);
  };

  const clearSlide = (ball?: BallBody): void => {
    slideRemain = 0;
    slideElapsed = 0;
    slideWallCharged = false;
    if (ball) {
      ball.slideWalls = false;
      clearRingSlideFx(ball.id);
    } else if (ownerId >= 0) {
      clearRingSlideFx(ownerId);
    }
  };

  const clearField = (ball?: BallBody): void => {
    fieldRemain = 0;
    fieldVortex = false;
    if (ball) {
      ball.fieldRemain = 0;
    }
  };

  const startField = (ball: BallBody, roster: readonly BallBody[]): CollisionHit[] => {
    const glowBranch = resolveTechBranch(getTechs?.(), 'ringGlow');
    fieldRemain = RING_FIELD.duration + (glowBranch === 'a' ? RING_GLOW_TECH.extraDurationSec : 0);
    fieldVortex = glowBranch === 'b';
    ball.fieldRemain = fieldRemain;
    if (ball.archetypeApplied) {
      grantBonusShield(ball, 24, 3.0);
    }
    const openDmg =
      RING_FIELD.openDamage +
      (ball.archetypeApplied ? 6 : 0) +
      (glowBranch === 'a' ? RING_GLOW_TECH.openBonusDamage : 0);
    const hits: CollisionHit[] = [];
    if (glowBranch === 'b') {
      for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, RING_GLOW_TECH.vortexRadius)) {
        if (target.pinLocked || target.pveRole === 'boss') {
          continue;
        }
        const dx = ball.x - target.x;
        const dy = ball.y - target.y;
        const dist = Math.hypot(dx, dy);
        const minDist = ball.radius + target.radius + 0.15;
        if (dist > minDist) {
          const pull = Math.min(RING_GLOW_TECH.vortexPullDist, dist - minDist);
          target.x += (dx / dist) * pull;
          target.y += (dy / dist) * pull;
          resolveArenaObstacles(target);
        }
        target.gallopCharge = 0;
        target.vx *= 0.45;
        target.vy *= 0.45;
      }
    }
    for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, RING_FIELD.radius)) {
      const pulse = applySkillDamage(target, ball, openDmg);
      if (pulse) {
        hits.push(pulse);
      }
    }
    spawnRingBurst({
      kind: 'fieldIgnite',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      radius: glowBranch === 'b' ? RING_GLOW_TECH.vortexRadius : RING_FIELD.radius,
      remain: 0.38,
      life: 0.38,
    });
    return hits;
  };

  const startSlide = (ball: BallBody): void => {
    const slideBranch = resolveTechBranch(getTechs?.(), 'ringSlide');
    const cruiseSpd = slideBranch === 'b' ? RING_SLIDE.cruiseSpeed * 1.18 : 6.8;
    slideRemain = RING_SLIDE.slideTime;
    slideElapsed = 0;
    slideWallCharged = !isInOpenField(ball);
    slideImpactRemain = 0;
    ball.slideWalls = true;
    if (!slideWallCharged) {
      const dir =
        (ball.hasAim ? unitVec(ball.aimX, ball.aimY) : null) ??
        unitVec(ball.vx, ball.vy) ??
        unitVec(ball.facingX, ball.facingY) ??
        { x: 1, y: 0 };
      const spd = Math.max(Math.hypot(ball.vx, ball.vy), cruiseSpd);
      ball.vx = dir.x * spd;
      ball.vy = dir.y * spd;
      if (slideBranch === 'b') {
        ball.allowOverCap = true;
      }
    }
    setRingSlideFx(ball.id, {
      ballId: ball.id,
      team: ball.team,
      remain: RING_SLIDE.slideTime,
      total: RING_SLIDE.slideTime,
    });
    const dir = unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
    spawnRingBurst({
      kind: 'slideStart',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      dirX: dir.x,
      dirY: dir.y,
      remain: 0.3,
      life: 0.3,
    });
  };

  const popSlide = (ball: BallBody, charged: boolean, roster: readonly BallBody[]): void => {
    const slideBranch = resolveTechBranch(getTechs?.(), 'ringSlide');
    const dir = unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
    const effectiveCharged = charged || slideBranch === 'b';
    const basePop = charged
      ? RING_SLIDE.wallPopSpeed
      : slideBranch === 'b'
        ? RING_SLIDE.popSpeed
        : 7.8;
    const popSpd = basePop * (slideBranch === 'b' ? 1.18 : 1);
    ball.facingX = dir.x;
    ball.facingY = dir.y;
    ball.vx = dir.x * popSpd;
    ball.vy = dir.y * popSpd;
    if (effectiveCharged) {
      ball.allowOverCap = true;
      openActiveRam(ball);
      slideImpactRemain = RING_SLIDE.impactWindow;
      slideImpactWallCharged = charged;
    } else {
      slideImpactRemain = 0;
      slideImpactWallCharged = false;
      triggerGearOnSkillMiss(ball, 3, RING_SLIDE.cd);
    }
    if (slideBranch === 'b') {
      for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, 3.0)) {
        const pushDir = unitVec(target.x - ball.x, target.y - ball.y) ?? { x: -dir.x, y: -dir.y };
        target.vx = pushDir.x * 6.8;
        target.vy = pushDir.y * 6.8;
        target.allowOverCap = true;
      }
      for (const other of roster) {
        if (
          !other.inPlay ||
          other.id === ball.id ||
          !other.team ||
          !ball.team ||
          other.team !== ball.team
        ) {
          continue;
        }
        if (Math.hypot(other.x - ball.x, other.y - ball.y) <= 3.6 + other.radius) {
          const u = unitVec(other.vx, other.vy) ?? unitVec(other.facingX, other.facingY) ?? dir;
          const nextSpd = Math.max(Math.hypot(other.vx, other.vy), 8.5);
          other.vx = u.x * nextSpd;
          other.vy = u.y * nextSpd;
          other.allowOverCap = true;
          openActiveRam(other);
        }
      }
    }
    spawnRingBurst({
      kind: 'slidePop',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      dirX: dir.x,
      dirY: dir.y,
      remain: 0.36,
      life: 0.36,
    });
  };

  const resolveWave = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const waveBranch = resolveTechBranch(getTechs?.(), 'ringWave');
    const dir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
    const hits: CollisionHit[] = [];
    const halfRad = (RING_WAVE.fanDeg * Math.PI) / 360;
    const waveRange = RING_WAVE.range + (waveBranch === 'b' ? 1.2 : 0);
    ball.pveWaveCast = {
      x: ball.x,
      y: ball.y,
      dirX: dir.x,
      dirY: dir.y,
      range: waveRange,
      halfRad,
      remain: 0.35,
    };
    const picked = pickFanEnemies(
      ball,
      roster,
      dir.x,
      dir.y,
      halfRad,
      waveRange,
      false,
    );
    const waveDmg = ball.archetypeApplied ? 30 : RING_WAVE.damage;
    const targets: Array<{ x: number; y: number }> = [];
    for (const item of picked) {
      targets.push({ x: item.target.x, y: item.target.y });
      const dmg = applySkillDamage(item.target, ball, waveDmg);
      if (dmg) {
        hits.push(dmg);
      }
      if (waveBranch === 'b') {
        if (!item.target.pinLocked && item.target.pveRole !== 'boss') {
          const goalX = ball.x + dir.x * 2.0;
          const goalY = ball.y + dir.y * 2.0;
          const toGoalX = goalX - item.target.x;
          const toGoalY = goalY - item.target.y;
          const distGoal = Math.hypot(toGoalX, toGoalY);
          const pullDir = distGoal > 1e-4 ? { x: toGoalX / distGoal, y: toGoalY / distGoal } : { x: -dir.x, y: -dir.y };
          const pullSpd = Math.min(RING_WAVE.knockback, Math.max(5.2, distGoal * 3.8));
          item.target.vx = pullDir.x * pullSpd;
          item.target.vy = pullDir.y * pullSpd;
          item.target.allowOverCap = true;
          item.target.gallopCharge = 0;
          if (item.target.invincibleRemain <= 0) {
            item.target.vulnRemain = Math.max(item.target.vulnRemain ?? 0, 1.8);
            item.target.vulnMul = Math.max(item.target.vulnMul ?? 1, 1.18);
          }
        }
      } else {
        item.target.vx = dir.x * RING_WAVE.knockback;
        item.target.vy = dir.y * RING_WAVE.knockback;
        item.target.allowOverCap = true;
        if (waveBranch === 'a') {
          item.target.waveSlamRemain = RING_WAVE.wallSlamWindow;
          item.target.waveSlamSourceId = ball.id;
          item.target.waveSlamDamage = 30;
          item.target.waveSlamCdSlot = 2;
          item.target.waveSlamCdRefund = 2.0;
        }
      }
    }
    const hitBall = tryWavePoloBall(ball, dir.x, dir.y, halfRad, waveRange);
    if (picked.length === 0 && !hitBall) {
      triggerGearOnSkillMiss(ball, 2, RING_WAVE.cd);
    }
    spawnRingBurst({
      kind: 'repulseWave',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      dirX: dir.x,
      dirY: dir.y,
      halfRad,
      range: waveRange,
      targets,
      remain: 0.38,
      life: 0.38,
    });
    return hits;
  };

  const placeTrap = (
    ball: BallBody,
    markX: number,
    markY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const trapBranch = resolveTechBranch(getTechs?.(), 'ringTrap');
    const radius = RING_TRAP.radius + (trapBranch === 'b' ? 0.6 : 0);
    const remain = RING_TRAP.duration + (trapBranch === 'a' ? 0.8 : 0);
    setTrapZone({
      ownerId: ball.id,
      ownerTeam: ball.team,
      x: markX,
      y: markY,
      radius,
      remain,
      branch: trapBranch ?? undefined,
    });
    markTrapOccupants(roster);
    const hits: CollisionHit[] = [];
    const trapOpenDmg = ball.archetypeApplied ? 22 : RING_TRAP.openDamage;
    for (const { target } of pickEnemiesAround(ball, roster, markX, markY, radius)) {
      const lockHit = applySkillDamage(target, ball, trapOpenDmg);
      if (lockHit) {
        hits.push(lockHit);
      }
    }
    spawnRingBurst({
      kind: 'trapCast',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      x1: markX,
      y1: markY,
      radius,
      remain: 0.34,
      life: 0.34,
    });
    return hits;
  };

  const finishWindup = (
    ball: BallBody,
    slot: SkillSlot,
    aimX: number,
    aimY: number,
    markX: number,
    markY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
      return [];
    }
    if (slot === 1) {
      return startField(ball, roster);
    }
    if (slot === 2) {
      return resolveWave(ball, aimX, aimY, roster);
    }
    if (slot === 3) {
      startSlide(ball);
      return [];
    }
    return placeTrap(ball, markX, markY, roster);
  };

  const tryRelease = (ball: BallBody, sample: ActionSample, roster: readonly BallBody[]): void => {
    if (aimingSlot === 0 || effect || skillsBlocked(ball)) {
      return;
    }
    const slot = aimingSlot;
    if (convoyBlocksSkillRelease(ball, slot)) {
      aimingSlot = 0;
      return;
    }
    if (slot === 5) {
      if (!canSpendUlt(ball, RING_ULT.energyCost)) {
        return;
      }
      const aim = aimOf(ball, sample);
      if (!setFacingFrom(ball, aim.x, aim.y)) {
        return;
      }
      if (!spendUltEnergy(ball, RING_ULT.energyCost)) {
        return;
      }
      aimingSlot = 0;
      const mark = ultMarkOf(ball, sample);
      placeMagnetWell({
        ownerId: ball.id,
        ownerTeam: ball.team,
        x: mark.x,
        y: mark.y,
      });
      spawnRingBurst({
        kind: 'ultDeploy',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: mark.x,
        y1: mark.y,
        radius: RING_ULT.radius,
        remain: 0.42,
        life: 0.42,
      });
      return;
    }
    if (cds[slot - 1] > 0) {
      return;
    }
    const aim = aimOf(ball, sample);
    if (!setFacingFrom(ball, aim.x, aim.y)) {
      return;
    }
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
      return;
    }
    startCd(slot);
    aimingSlot = 0;
    const delay = ringWindup(slot);
    const mark = markOf(ball, sample);
    if (delay <= 0) {
      pendingHits.push(...finishWindup(ball, slot, ball.facingX, ball.facingY, mark.x, mark.y, roster));
      return;
    }
    effect = {
      kind: 'windup',
      slot,
      remain: delay,
      aimX: ball.facingX,
      aimY: ball.facingY,
      markX: mark.x,
      markY: mark.y,
    };
    setRingWindupFx(ball.id, {
      ballId: ball.id,
      team: ball.team,
      slot,
      remain: delay,
      total: delay,
      markX: mark.x,
      markY: mark.y,
    });
  };

  const handleInput = (ball: BallBody, sample: ActionSample, roster: readonly BallBody[] = []): void => {
    bindOwner(ball);
    if (consumeAimBreak(ball)) {
      aimingSlot = 0;
    }
    if (!ball.inPlay || skillsBlocked(ball)) {
      aimingSlot = 0;
      return;
    }
    if (sample.cancelAim) {
      aimingSlot = 0;
      return;
    }
    if (sample.skillPress) {
      if (aimingSlot === sample.skillPress) {
        tryRelease(ball, sample, roster);
      } else if (
        sample.skillPress === 3 &&
        slideRemain > 0 &&
        slideElapsed >= RING_SLIDE.minHoldTime &&
        !effect
      ) {
        const aim = aimOf(ball, sample);
        setFacingFrom(ball, aim.x, aim.y);
        const wasCharged = slideWallCharged;
        clearSlide(ball);
        popSlide(ball, wasCharged, roster);
        return;
      } else if (sample.skillPress === 5) {
        if (canSpendUlt(ball, RING_ULT.energyCost) && !effect) {
          aimingSlot = 5;
        }
      } else if ((cds[sample.skillPress - 1] ?? 1) <= 0 && !effect) {
        aimingSlot = sample.skillPress;
      }
    }
    if (sample.confirmRelease && aimingSlot !== 0) {
      tryRelease(ball, sample, roster);
    }
  };

  const tickField = (ball: BallBody, dt: number, roster: readonly BallBody[]): CollisionHit[] => {
    if (fieldRemain <= 0) {
      ball.fieldRemain = 0;
      fieldVortex = false;
      return [];
    }
    fieldRemain = Math.max(0, fieldRemain - dt);
    ball.fieldRemain = fieldRemain;
    if (fieldRemain <= 0) {
      fieldVortex = false;
      return [];
    }
    const hits: CollisionHit[] = [];
    const baseDrag = fieldVortex ? RING_FIELD.enemyDrag * RING_FIELD.enemyDrag : RING_FIELD.enemyDrag;
    const drag = Math.pow(baseDrag, dt);
    for (const other of roster) {
      if (!other.inPlay || other.id === ball.id) {
        continue;
      }
      if (other.team && ball.team && other.team === ball.team) {
        continue;
      }
      const dist = Math.hypot(other.x - ball.x, other.y - ball.y);
      if (dist > RING_FIELD.radius) {
        continue;
      }
      const fieldDps = ball.archetypeApplied ? 16 : RING_FIELD.dps;
      const dmg = applySkillDamage(other, ball, fieldDps * dt);
      if (dmg) {
        hits.push(dmg);
      }
      other.vx *= drag;
      other.vy *= drag;
    }
    return hits;
  };

  const tickSlide = (ball: BallBody, dt: number, roster: readonly BallBody[]): void => {
    if (slideRemain <= 0) {
      ball.slideWalls = false;
      clearRingSlideFx(ball.id);
      return;
    }
    const slideBranch = resolveTechBranch(getTechs?.(), 'ringSlide');
    const cruiseSpd = RING_SLIDE.cruiseSpeed * (slideBranch === 'b' ? 1.18 : 1);
    slideRemain -= dt;
    slideElapsed += dt;
    if (slideRemain <= TIME_EPS) {
      const wasCharged = slideWallCharged;
      clearSlide(ball);
      popSlide(ball, wasCharged, roster);
      return;
    }
    ball.slideWalls = true;
    ball.frictionMul = 0;
    if (!slideWallCharged && isInOpenField(ball)) {
      const spd = Math.hypot(ball.vx, ball.vy);
      if (spd > 0.1 && spd < cruiseSpd) {
        const dir =
          (ball.hasAim ? unitVec(ball.aimX, ball.aimY) : null) ??
          unitVec(ball.vx, ball.vy) ??
          unitVec(ball.facingX, ball.facingY);
        if (dir) {
          ball.vx = dir.x * cruiseSpd;
          ball.vy = dir.y * cruiseSpd;
          if (slideBranch === 'b') {
            ball.allowOverCap = true;
          }
        }
      }
    }
    setRingSlideFx(ball.id, {
      ballId: ball.id,
      team: ball.team,
      remain: slideRemain,
      total: RING_SLIDE.slideTime,
    });
  };

  const tick = (ball: BallBody, dt: number, roster: readonly BallBody[]): CollisionHit[] => {
    const step = Math.max(0, dt);
    bindOwner(ball);
    if (consumeAimBreak(ball)) {
      aimingSlot = 0;
    }
    for (let i = 0; i < cds.length; i += 1) {
      cds[i] = Math.max(0, cds[i] - step);
    }
    if (slideImpactRemain > 0) {
      slideImpactRemain = Math.max(0, slideImpactRemain - step);
    }
    ball.frictionMul = 1;
    ball.suppressCombat = false;
    const trapHits = tickTrapZone(ball.id, step, ball, roster);

    if (!ball.inPlay) {
      aimingSlot = 0;
      effect = null;
      pendingHits = [];
      slideImpactRemain = 0;
      clearRingWindupFx(ball.id);
      clearSlide(ball);
      clearField(ball);
      return trapHits;
    }

    const hits: CollisionHit[] = [...trapHits, ...pendingHits];
    pendingHits = [];
    if (effect?.kind === 'windup') {
      effect.remain -= step;
      if (effect.remain <= TIME_EPS) {
        const { slot, aimX, aimY, markX, markY } = effect;
        effect = null;
        clearRingWindupFx(ball.id);
        hits.push(...finishWindup(ball, slot, aimX, aimY, markX, markY, roster));
      } else {
        setRingWindupFx(ball.id, {
          ballId: ball.id,
          team: ball.team,
          slot: effect.slot,
          remain: effect.remain,
          total: ringWindup(effect.slot),
          markX: effect.markX,
          markY: effect.markY,
        });
      }
    }

    hits.push(...tickField(ball, step, roster));
    tickSlide(ball, step, roster);
    return hits;
  };

  const afterPhysics = (
    ball: BallBody,
    _dt: number,
    roster: readonly BallBody[],
    wallHit: boolean,
  ): CollisionHit[] => {
    bindOwner(ball);
    if (!ball.inPlay) {
      effect = null;
      slideImpactRemain = 0;
      clearRingWindupFx(ball.id);
      clearSlide(ball);
      clearField(ball);
      return [];
    }
    if (slideRemain > 0) {
      ball.slideWalls = true;
      if (wallHit) {
        slideWallCharged = true;
      }
    }
    if (slideImpactRemain > 0) {
      const slideBranch = resolveTechBranch(getTechs?.(), 'ringSlide');
      for (const other of roster) {
        if (!other.inPlay || other.id === ball.id) {
          continue;
        }
        if (other.team && ball.team && other.team === ball.team) {
          continue;
        }
        const dist = Math.hypot(other.x - ball.x, other.y - ball.y);
        if (dist <= ball.radius + other.radius + TOUCH_PAD) {
          slideImpactRemain = 0;
          const amount = slideImpactWallCharged
            ? ball.archetypeApplied
              ? 38
              : RING_SLIDE.wallImpactDamage
            : ball.archetypeApplied
              ? 28
              : RING_SLIDE.impactDamage;
          const hit = applySkillDamage(
            other,
            ball,
            amount,
            slideBranch === 'a' && slideImpactWallCharged
              ? { penetrateMitigationRatio: 0.4 }
              : undefined,
          );
          const out: CollisionHit[] = hit ? [hit] : [];
          if (slideBranch === 'a') {
            for (const { target } of pickEnemiesAround(ball, roster, other.x, other.y, 3.0)) {
              if (target.id === other.id) {
                continue;
              }
              const arc = applySkillDamage(target, ball, 18);
              if (arc) {
                out.push(arc);
              }
            }
          }
          return out;
        }
      }
    }
    return [];
  };

  return {
    handleInput,
    tick,
    afterPhysics,
    reset() {
      aimingSlot = 0;
      cds[0] = 0;
      cds[1] = 0;
      cds[2] = 0;
      cds[3] = 0;
      effect = null;
      pendingHits = [];
      fieldRemain = 0;
      fieldVortex = false;
      slideRemain = 0;
      slideElapsed = 0;
      slideWallCharged = false;
      slideImpactRemain = 0;
      slideImpactWallCharged = false;
      if (ownerId >= 0) {
        clearTrapZone(ownerId);
        clearRingSlideFx(ownerId);
        clearRingWindupFx(ownerId);
      }
    },
    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getWindup: (): WindupInfo | null =>
      effect?.kind === 'windup'
        ? { slot: effect.slot, remain: effect.remain, markX: effect.markX, markY: effect.markY }
        : null,
    isHardBusy: () => !!effect,
    isDisplacing: () => slideRemain > 0,
    capSkillCd(slot, maxRemain) {
      if (cds[slot - 1] > maxRemain) {
        cds[slot - 1] = Math.max(0, maxRemain);
      }
    },
    getHero: (): HeroId => 'ring',
  };
}
