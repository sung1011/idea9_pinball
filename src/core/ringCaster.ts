import { arenaHeight, arenaWidth } from './arenaBounds';
import type { BallBody } from './ballBody';
import { consumeAimBreak, openActiveRam, skillsBlocked } from './ballBody';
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
import { applySkillDamage } from './skillHits';
import { pickEnemiesAround, pickFanEnemies, unitVec } from './skillQuery';
import type { SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { setFacingFrom } from './skillStub';
import { placeMagnetWell } from './magnetWells';
import { tryWavePoloBall } from './poloBall';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';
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
    if (ball) {
      ball.fieldRemain = 0;
    }
  };

  const startField = (ball: BallBody, roster: readonly BallBody[]): CollisionHit[] => {
    const glowBoost = !!getTechs?.().ringGlow;
    fieldRemain = RING_FIELD.duration + (glowBoost ? 1.2 : 0);
    ball.fieldRemain = fieldRemain;
    const openDmg = RING_FIELD.openDamage + (glowBoost ? 8 : 0);
    const hits: CollisionHit[] = [];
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
      radius: RING_FIELD.radius,
      remain: 0.38,
      life: 0.38,
    });
    return hits;
  };

  const startSlide = (ball: BallBody): void => {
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
      const spd = Math.max(Math.hypot(ball.vx, ball.vy), RING_SLIDE.cruiseSpeed);
      ball.vx = dir.x * spd;
      ball.vy = dir.y * spd;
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

  const popSlide = (ball: BallBody, charged: boolean): void => {
    const dir = unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
    const popSpd = charged ? RING_SLIDE.wallPopSpeed : RING_SLIDE.popSpeed;
    ball.facingX = dir.x;
    ball.facingY = dir.y;
    ball.vx = dir.x * popSpd;
    ball.vy = dir.y * popSpd;
    ball.allowOverCap = true;
    openActiveRam(ball);
    slideImpactRemain = RING_SLIDE.impactWindow;
    slideImpactWallCharged = charged;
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
    const dir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
    const hits: CollisionHit[] = [];
    const halfRad = (RING_WAVE.fanDeg * Math.PI) / 360;
    ball.pveWaveCast = {
      x: ball.x,
      y: ball.y,
      dirX: dir.x,
      dirY: dir.y,
      range: RING_WAVE.range,
      halfRad,
      remain: 0.35,
    };
    const picked = pickFanEnemies(
      ball,
      roster,
      dir.x,
      dir.y,
      halfRad,
      RING_WAVE.range,
      false,
    );
    const targets: Array<{ x: number; y: number }> = [];
    for (const item of picked) {
      targets.push({ x: item.target.x, y: item.target.y });
      const dmg = applySkillDamage(item.target, ball, RING_WAVE.damage);
      if (dmg) {
        hits.push(dmg);
      }
      item.target.vx = dir.x * RING_WAVE.knockback;
      item.target.vy = dir.y * RING_WAVE.knockback;
      item.target.allowOverCap = true;
      item.target.waveSlamRemain = RING_WAVE.wallSlamWindow;
      item.target.waveSlamSourceId = ball.id;
    }
    tryWavePoloBall(ball, dir.x, dir.y, halfRad, RING_WAVE.range);
    spawnRingBurst({
      kind: 'repulseWave',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      dirX: dir.x,
      dirY: dir.y,
      halfRad,
      range: RING_WAVE.range,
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
    setTrapZone({
      ownerId: ball.id,
      ownerTeam: ball.team,
      x: markX,
      y: markY,
      radius: RING_TRAP.radius,
      remain: RING_TRAP.duration,
    });
    markTrapOccupants(roster);
    const hits: CollisionHit[] = [];
    for (const { target } of pickEnemiesAround(ball, roster, markX, markY, RING_TRAP.radius)) {
      const lockHit = applySkillDamage(target, ball, RING_TRAP.openDamage);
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
      radius: RING_TRAP.radius,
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
        popSlide(ball, wasCharged);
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
      return [];
    }
    fieldRemain = Math.max(0, fieldRemain - dt);
    ball.fieldRemain = fieldRemain;
    if (fieldRemain <= 0) {
      return [];
    }
    const hits: CollisionHit[] = [];
    const drag = Math.pow(RING_FIELD.enemyDrag, dt);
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
      const dmg = applySkillDamage(other, ball, RING_FIELD.dps * dt);
      if (dmg) {
        hits.push(dmg);
      }
      other.vx *= drag;
      other.vy *= drag;
    }
    return hits;
  };

  const tickSlide = (ball: BallBody, dt: number): void => {
    if (slideRemain <= 0) {
      ball.slideWalls = false;
      clearRingSlideFx(ball.id);
      return;
    }
    slideRemain -= dt;
    slideElapsed += dt;
    if (slideRemain <= TIME_EPS) {
      const wasCharged = slideWallCharged;
      clearSlide(ball);
      popSlide(ball, wasCharged);
      return;
    }
    ball.slideWalls = true;
    ball.frictionMul = 0;
    if (!slideWallCharged && isInOpenField(ball)) {
      const spd = Math.hypot(ball.vx, ball.vy);
      if (spd > 0.1 && spd < RING_SLIDE.cruiseSpeed) {
        const dir =
          (ball.hasAim ? unitVec(ball.aimX, ball.aimY) : null) ??
          unitVec(ball.vx, ball.vy) ??
          unitVec(ball.facingX, ball.facingY);
        if (dir) {
          ball.vx = dir.x * RING_SLIDE.cruiseSpeed;
          ball.vy = dir.y * RING_SLIDE.cruiseSpeed;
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
    tickTrapZone(ball.id, step);

    if (!ball.inPlay) {
      aimingSlot = 0;
      effect = null;
      pendingHits = [];
      slideImpactRemain = 0;
      clearRingWindupFx(ball.id);
      clearSlide(ball);
      clearField(ball);
      return [];
    }

    const hits: CollisionHit[] = pendingHits;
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
    tickSlide(ball, step);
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
            ? RING_SLIDE.wallImpactDamage
            : RING_SLIDE.impactDamage;
          const hit = applySkillDamage(other, ball, amount);
          return hit ? [hit] : [];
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
