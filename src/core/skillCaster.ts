import type { BallBody } from './ballBody';
import { consumeAimBreak, openActiveRam, skillsBlocked } from './ballBody';
import { spearAimDir, type CollisionHit } from './collisionDamage';
import type { HeroId } from '../heroes/heroIds';
import { applyHardCc } from './hardCc';
import {
  HOOK_BRAKE,
  HOOK_PULL,
  HOOK_SHOVE,
  HOOK_STAB,
  HOOK_ULT,
  hookAimShape,
  hookIsDisplace,
  hookSkillCd,
  hookWindup,
} from '../heroes/hookKit';
import {
  applyUltBackVel,
  applyUltChargeVel,
  beginUltBack,
  beginUltCharge,
  finishUltThrust,
  keepUltFacing,
  restoreUltChargeVel,
  sweepUltHits,
  ultOutOfBounds,
  type UltEffect,
} from './hookUlt';
import { canSpendUlt, spendUltEnergy, ULT_ENERGY_MAX } from './ultEnergy';
import { RING_TRAP } from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createArcCaster } from './arcCaster';
import { createChainCaster } from './chainCaster';
import { createGaleCaster } from './galeCaster';
import { createNailCaster } from './nailCaster';
import { createQuakeCaster } from './quakeCaster';
import { createRingCaster } from './ringCaster';
import { createMirrorCaster } from './mirrorCaster';
import { createWellCaster } from './wellCaster';
import { applyPinRamBonus } from './nailCombat';
import { applySkillDamage } from './skillHits';
import {
  pickFanEnemiesWithRadius,
  pickFanEnemy,
  pickFanEnemyConeBody,
  segmentBlocked,
  unitVec,
} from './skillQuery';
import { setFacingFrom } from './skillStub';
import { flashEnemyTrapBlock, isInEnemyTrap } from './trapZones';
import { resolveArenaObstacles } from './wallBounce';
import { applyHookBleed } from './hookBleed';
import { beginHookBrakeConvoy, convoyBlocksSkillRelease, isValidTechEnemy } from './hookBrakeConvoy';
import { grantHookShoveShield } from './hookShield';
import { clearHookActiveFx, setHookActiveFx, spawnHookBurst } from './hookSkillFx';
import { HOOK_PULL_TECH } from './hookTech';
import { tryHookPoloBall } from './poloBall';
import { raycastTerrainGrapple } from './tacticalMarkers';
import { copyCombatTechs, EMPTY_COMBAT_TECHS, type CombatTechSnapshot } from './techIds';

const EPS = 1e-8;
const TIME_EPS = 1e-7;
const ARRIVE_PAD = 0.08;
const TOUCH_PAD = 0.12;

export type SkillCds = [number, number, number, number];

export type WindupInfo = {
  slot: SkillSlot;
  remain: number;
  markX?: number;
  markY?: number;
  lockX?: number;
  lockY?: number;
  aimStage?: 1 | 2;
};

export type AimHint = {
  slot: SkillSlot;
  stage: 1 | 2;
  lockX?: number;
  lockY?: number;
};

type Effect =
  | { kind: 'windup'; slot: SkillSlot; remain: number; aimX: number; aimY: number; targetId?: number }
  | { kind: 'hookFly'; targetId: number }
  | { kind: 'terrainFly'; x: number; y: number; remain: number }
  | { kind: 'stab'; nextIn: number; index: number; aimX: number; aimY: number }
  | {
      kind: 'dash';
      dirX: number;
      dirY: number;
      remainTime: number;
      remainDist: number;
      speed: number;
      shieldUsed: boolean;
      lastX: number;
      lastY: number;
    }
  | UltEffect;

export { applyHardCc, scaleHardCc } from './hardCc';

function emptyCds(): SkillCds {
  return [0, 0, 0, 0];
}

/** 瞄准朝向：有指针跟 aim，否则跟 facing。钩爪预览与二次释放共用。 */
export function aimDirOf(ball: BallBody, sample: ActionSample): { x: number; y: number } {
  if (sample.hasAim) {
    const u = unitVec(sample.aimX, sample.aimY);
    if (u) {
      return u;
    }
  }
  const face = unitVec(ball.facingX, ball.facingY);
  return face ?? { x: 1, y: 0 };
}

function pickHookPull(
  ball: BallBody,
  roster: readonly BallBody[],
  aimX: number,
  aimY: number,
): ReturnType<typeof pickFanEnemy> {
  const shape = hookAimShape(1);
  if (!shape) {
    return null;
  }
  return pickFanEnemyConeBody(ball, roster, aimX, aimY, shape.halfRad, shape.radius, true);
}

function lockedPullTarget(ball: BallBody, roster: readonly BallBody[], lockId: number): BallBody | null {
  if (lockId < 0) {
    return null;
  }
  const target = roster.find((other) => other.id === lockId) ?? null;
  if (!target || !target.inPlay || target.id === ball.id) {
    return null;
  }
  if (target.team && ball.team && target.team === ball.team) {
    return null;
  }
  if (target.invincibleRemain > 0) {
    return null;
  }
  if (segmentBlocked(ball.x, ball.y, target.x, target.y)) {
    return null;
  }
  return target;
}

function isUltEffect(effect: Effect | null): effect is UltEffect {
  return !!effect && (effect.kind === 'ultBack' || effect.kind === 'ultCharge');
}

function isHardBusy(effect: Effect | null): boolean {
  return !!effect && (effect.kind === 'windup' || effect.kind === 'stab' || effect.kind === 'dash' || isUltEffect(effect));
}

function isDisplacing(effect: Effect | null): boolean {
  return (
    !!effect &&
    (effect.kind === 'hookFly' || effect.kind === 'terrainFly' || effect.kind === 'dash' || isUltEffect(effect))
  );
}

export type SkillCasterOpts = {
  techs?: () => CombatTechSnapshot;
};

export type SkillCaster = {
  handleInput: (ball: BallBody, sample: ActionSample, roster?: readonly BallBody[]) => void;
  tick: (ball: BallBody, dt: number, roster: readonly BallBody[]) => CollisionHit[];
  afterPhysics: (
    ball: BallBody,
    dt: number,
    roster: readonly BallBody[],
    wallHit: boolean,
  ) => CollisionHit[];
  reset: () => void;
  getAimingSlot: () => SkillSlot | 0;
  getCds: () => SkillCds;
  getWindup: () => WindupInfo | null;
  getAimHint?: () => AimHint | null;
  isHardBusy: () => boolean;
  isDisplacing: () => boolean;
  isBraking?: () => boolean;
  capSkillCd?: (slot: 1 | 2 | 3 | 4, maxRemain: number) => void;
  getHero: () => HeroId;
};

function buildRawSkillCaster(hero: HeroId = 'hook', opts: SkillCasterOpts = {}): SkillCaster {
  if (hero === 'ring') {
    return createRingCaster(opts.techs);
  }
  if (hero === 'chain') {
    return createChainCaster(opts.techs);
  }
  if (hero === 'nail') {
    return createNailCaster(opts.techs);
  }
  if (hero === 'arc') {
    return createArcCaster(opts.techs);
  }
  if (hero === 'well') {
    return createWellCaster(opts.techs);
  }
  if (hero === 'mirror') {
    return createMirrorCaster(opts.techs);
  }
  if (hero === 'quake') {
    return createQuakeCaster(opts.techs);
  }
  if (hero === 'gale') {
    return createGaleCaster(opts.techs);
  }
  return createHookCaster(opts.techs);
}

function consumePendingCdRefund(base: SkillCaster, ball: BallBody): void {
  if (ball.pendingCdRefund > 0) {
    const refund = ball.pendingCdRefund;
    ball.pendingCdRefund = 0;
    const cur = base.getCds();
    for (let s = 1; s <= 4; s += 1) {
      const slot = s as 1 | 2 | 3 | 4;
      base.capSkillCd?.(slot, Math.max(0, cur[s - 1] - refund));
    }
  }
}

/** 按英雄建施放器；默认钩刺，避免拆坏既有 verify。荣耀大道强化按传入快照生效，AI 默认空。 */
export function createSkillCaster(hero: HeroId = 'hook', opts: SkillCasterOpts = {}): SkillCaster {
  const base = buildRawSkillCaster(hero, opts);
  return {
    ...base,
    tick(ball, dt, roster) {
      consumePendingCdRefund(base, ball);
      const hits = base.tick(ball, dt, roster);
      consumePendingCdRefund(base, ball);
      return hits;
    },
  };
}

/** 钩刺施放：按下进瞄可无限持有；释放后才走前摇，再出效果。 */
export function createHookCaster(getTechs?: () => CombatTechSnapshot): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let brakeRemain = 0;
  let brakeArmed = false;
  let brakeElapsed = 0;
  let brakeMax = HOOK_BRAKE.brakeTime;
  let pullOriginX = 0;
  let pullOriginY = 0;
  let pullFullCd: number = HOOK_PULL.cd;
  let pullFarDone = false;
  const stabLanded = [false, false, false];
  const stabHitCounts = new Map<number, number>();
  let now = 0;
  let lastBallId = -1;

  const techsOf = (): CombatTechSnapshot => copyCombatTechs(getTechs?.() ?? EMPTY_COMBAT_TECHS);

  const syncVisualFx = (ball: BallBody): void => {
    lastBallId = ball.id;
    if (!ball.inPlay) {
      clearHookActiveFx(ball.id);
      return;
    }
    if (brakeArmed) {
      setHookActiveFx(ball.id, {
        kind: 'brake',
        ballId: ball.id,
        team: ball.team,
        remain: brakeRemain,
        total: brakeMax,
        elapsed: brakeElapsed,
      });
      return;
    }
    if (effect?.kind === 'windup') {
      setHookActiveFx(ball.id, {
        kind: 'windup',
        ballId: ball.id,
        team: ball.team,
        slot: effect.slot,
        remain: effect.remain,
        total: hookWindup(effect.slot),
        aimX: effect.aimX,
        aimY: effect.aimY,
        targetId: effect.targetId ?? -1,
      });
      return;
    }
    if (effect?.kind === 'hookFly') {
      setHookActiveFx(ball.id, {
        kind: 'hookFly',
        ballId: ball.id,
        team: ball.team,
        targetId: effect.targetId,
      });
      return;
    }
    if (effect?.kind === 'dash') {
      setHookActiveFx(ball.id, {
        kind: 'dash',
        ballId: ball.id,
        team: ball.team,
        dirX: effect.dirX,
        dirY: effect.dirY,
        remain: effect.remainTime,
        total: HOOK_SHOVE.dashTime,
      });
      return;
    }
    if (effect?.kind === 'ultBack') {
      const sp = spearAimDir(ball);
      setHookActiveFx(ball.id, {
        kind: 'ultBack',
        ballId: ball.id,
        team: ball.team,
        step: effect.step,
        remain: effect.remain,
        total: HOOK_ULT.stepTime,
        spearX: sp.x,
        spearY: sp.y,
      });
      return;
    }
    if (effect?.kind === 'ultCharge') {
      setHookActiveFx(ball.id, {
        kind: 'ultCharge',
        ballId: ball.id,
        team: ball.team,
        speed: effect.speed,
        speedCap: HOOK_ULT.chargeSpeedCap,
        dirX: effect.dirX,
        dirY: effect.dirY,
      });
      return;
    }
    clearHookActiveFx(ball.id);
  };

  const cancelBrake = (): void => {
    brakeRemain = 0;
    brakeArmed = false;
    brakeElapsed = 0;
  };

  const startCd = (slot: SkillSlot): void => {
    cds[slot - 1] = hookSkillCd(slot);
  };

  const punishDisplace = (slot: SkillSlot, ball?: BallBody): void => {
    cds[slot - 1] = RING_TRAP.punishCd;
    aimingSlot = 0;
    effect = null;
    if (ball) {
      flashEnemyTrapBlock(ball);
    }
  };

  const tryRelease = (ball: BallBody, sample: ActionSample, roster: readonly BallBody[]): void => {
    if (aimingSlot === 0 || isHardBusy(effect) || skillsBlocked(ball)) {
      return;
    }
    const slot = aimingSlot;
    if (convoyBlocksSkillRelease(ball, slot)) {
      aimingSlot = 0;
      syncVisualFx(ball);
      return;
    }
    if (slot !== 5 && cds[slot - 1] > 0) {
      aimingSlot = 0;
      return;
    }
    if (slot === 5 && !canSpendUlt(ball, HOOK_ULT.energyCost)) {
      aimingSlot = 0;
      return;
    }
    const aim = aimDirOf(ball, sample);
    if (!setFacingFrom(ball, aim.x, aim.y)) {
      return;
    }
    if (hookIsDisplace(slot) && isInEnemyTrap(ball)) {
      if (slot !== 5) {
        punishDisplace(slot, ball);
      } else {
        aimingSlot = 0;
        flashEnemyTrapBlock(ball);
      }
      syncVisualFx(ball);
      return;
    }
    if (slot === 5) {
      if (!spendUltEnergy(ball, HOOK_ULT.energyCost)) {
        return;
      }
      aimingSlot = 0;
      cancelBrake();
      effect = beginUltBack(ball, 1);
      syncVisualFx(ball);
      return;
    }
    startCd(slot);
    aimingSlot = 0;
    if (slot === 1) {
      pullOriginX = ball.x;
      pullOriginY = ball.y;
      pullFullCd = hookSkillCd(1);
      pullFarDone = false;
    }
    const delay = hookWindup(slot);
    const lockId = slot === 1 ? (pickHookPull(ball, roster, ball.facingX, ball.facingY)?.target.id ?? -1) : -1;
    if (slot === 4 || delay <= 0) {
      if (effect?.kind === 'hookFly') {
        effect = null;
      }
      brakeMax = HOOK_BRAKE.brakeTime;
      brakeElapsed = 0;
      brakeRemain = brakeMax;
      brakeArmed = true;
      syncVisualFx(ball);
      return;
    }
    effect = {
      kind: 'windup',
      slot,
      remain: delay,
      aimX: ball.facingX,
      aimY: ball.facingY,
      targetId: lockId,
    };
    syncVisualFx(ball);
  };

  const handleInput = (ball: BallBody, sample: ActionSample, roster: readonly BallBody[] = []): void => {
    lastBallId = ball.id;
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
        sample.skillPress === 4 &&
        brakeArmed &&
        brakeElapsed >= HOOK_BRAKE.minHoldTime &&
        !isHardBusy(effect)
      ) {
        if (sample.hasAim) {
          const u = unitVec(sample.aimX, sample.aimY);
          if (u) {
            ball.hasAim = true;
            ball.aimX = u.x;
            ball.aimY = u.y;
          }
        }
        const span = Math.max(1e-6, HOOK_BRAKE.brakeTime - HOOK_BRAKE.minHoldTime);
        const ratio = Math.max(0, Math.min(1, (brakeElapsed - HOOK_BRAKE.minHoldTime) / span));
        const spd = HOOK_BRAKE.minPopSpeed + (HOOK_BRAKE.popSpeed - HOOK_BRAKE.minPopSpeed) * ratio;
        cancelBrake();
        popBrake(ball, roster, spd);
        syncVisualFx(ball);
        return;
      } else if (sample.skillPress === 5) {
        if (canSpendUlt(ball, ULT_ENERGY_MAX) && !isHardBusy(effect)) {
          aimingSlot = 5;
        }
      } else if ((cds[sample.skillPress - 1] ?? 1) <= 0 && !isHardBusy(effect)) {
        aimingSlot = sample.skillPress;
      }
    }
    if (sample.confirmRelease && aimingSlot !== 0) {
      tryRelease(ball, sample, roster);
    } else if (
      sample.confirmRelease &&
      aimingSlot === 0 &&
      brakeArmed &&
      brakeElapsed >= HOOK_BRAKE.minHoldTime &&
      !isHardBusy(effect)
    ) {
      if (sample.hasAim) {
        const u = unitVec(sample.aimX, sample.aimY);
        if (u) {
          ball.hasAim = true;
          ball.aimX = u.x;
          ball.aimY = u.y;
        }
      }
      const span = Math.max(1e-6, HOOK_BRAKE.brakeTime - HOOK_BRAKE.minHoldTime);
      const ratio = Math.max(0, Math.min(1, (brakeElapsed - HOOK_BRAKE.minHoldTime) / span));
      const spd = HOOK_BRAKE.minPopSpeed + (HOOK_BRAKE.popSpeed - HOOK_BRAKE.minPopSpeed) * ratio;
      cancelBrake();
      popBrake(ball, roster, spd);
      syncVisualFx(ball);
    }
  };

  const resolveHook = (
    ball: BallBody,
    roster: readonly BallBody[],
    lockId: number,
    aimX: number,
    aimY: number,
  ): CollisionHit[] => {
    const fallbackDir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
    const target = lockedPullTarget(ball, roster, lockId);
    ball.pveHookCast = {
      x0: ball.x,
      y0: ball.y,
      x1: target ? target.x : ball.x + fallbackDir.x * HOOK_PULL.range,
      y1: target ? target.y : ball.y + fallbackDir.y * HOOK_PULL.range,
      targetId: target ? target.id : -1,
      remain: 0.35,
    };
    if (!target) {
      cds[0] = Math.min(cds[0], HOOK_PULL.missCd);
      const hookedPolo = tryHookPoloBall(ball, fallbackDir.x, fallbackDir.y, HOOK_PULL.range);
      if (!hookedPolo) {
        const grapple = raycastTerrainGrapple(
          ball.x,
          ball.y,
          fallbackDir.x,
          fallbackDir.y,
          HOOK_PULL.range,
          HOOK_PULL.terrainMinDist,
        );
        if (grapple) {
          cancelBrake();
          spawnHookBurst({
            kind: 'hookLatch',
            ownerId: ball.id,
            x: grapple.hitX,
            y: grapple.hitY,
            dirX: fallbackDir.x,
            dirY: fallbackDir.y,
            farTech: false,
            remain: 0.34,
            life: 0.34,
          });
          effect = { kind: 'terrainFly', x: grapple.x, y: grapple.y, remain: 0.65 };
          return [];
        }
      }
      spawnHookBurst({
        kind: 'hookMiss',
        ownerId: ball.id,
        x: ball.x,
        y: ball.y,
        dirX: fallbackDir.x,
        dirY: fallbackDir.y,
        range: HOOK_PULL.range,
        remain: 0.28,
        life: 0.28,
      });
      return [];
    }
    cancelBrake();
    const hits: CollisionHit[] = [];
    const dmg = applySkillDamage(target, ball, HOOK_PULL.damage);
    if (dmg) {
      hits.push(dmg);
    }
    const techs = techsOf();
    const path = Math.hypot(target.x - pullOriginX, target.y - pullOriginY);
    let triggeredFar = false;
    if (
      techs.pull &&
      !pullFarDone &&
      isValidTechEnemy(ball, target) &&
      path + 1e-9 >= HOOK_PULL.range * HOOK_PULL_TECH.farPathRatio
    ) {
      cds[0] = Math.max(0, cds[0] - pullFullCd * HOOK_PULL_TECH.cdRefundRatio);
      pullFarDone = true;
      triggeredFar = true;
    }
    const linkDir = unitVec(target.x - ball.x, target.y - ball.y) ?? fallbackDir;
    spawnHookBurst({
      kind: 'hookLatch',
      ownerId: ball.id,
      x: target.x - linkDir.x * target.radius * 0.82,
      y: target.y - linkDir.y * target.radius * 0.82,
      dirX: linkDir.x,
      dirY: linkDir.y,
      farTech: triggeredFar,
      remain: 0.36,
      life: 0.36,
    });
    const gap = Math.hypot(target.x - ball.x, target.y - ball.y);
    const touch = ball.radius + target.radius;
    if (gap <= touch + TOUCH_PAD) {
      openActiveRam(ball);
      spawnHookBurst({
        kind: 'hookArrive',
        ownerId: ball.id,
        x: (ball.x + target.x) * 0.5,
        y: (ball.y + target.y) * 0.5,
        dirX: linkDir.x,
        dirY: linkDir.y,
        remain: 0.24,
        life: 0.24,
      });
      return hits;
    }
    effect = { kind: 'hookFly', targetId: target.id };
    return hits;
  };

  /** 连刺微追：若当前瞄准扇面内已有 2+ 敌骑，保持/取中轴横扫群刺；否则允许最多 ±trackMaxDeg 锁住侧滑单敌。 */
  const steerStabDir = (
    ball: BallBody,
    baseDir: { x: number; y: number },
    reach: number,
    roster: readonly BallBody[],
  ): { x: number; y: number } => {
    const inCone = pickFanEnemiesWithRadius(
      ball,
      roster,
      baseDir.x,
      baseDir.y,
      (HOOK_STAB.fanDeg * Math.PI) / 360,
      reach,
      HOOK_STAB.bodyPad,
      false,
    );
    if (inCone.length >= 2) {
      let sx = 0;
      let sy = 0;
      for (const item of inCone) {
        const u = unitVec(item.target.x - ball.x, item.target.y - ball.y);
        if (u) {
          sx += u.x;
          sy += u.y;
        }
      }
      const mid = unitVec(sx, sy);
      return mid ?? baseDir;
    }

    const searchRange = reach + HOOK_STAB.bodyPad + 0.9;
    const maxCos = Math.cos((56 * Math.PI) / 180);
    let best: BallBody | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const other of roster) {
      if (!other.inPlay || other.id === ball.id || other.invincibleRemain > 0) {
        continue;
      }
      if (other.team && ball.team && other.team === ball.team) {
        continue;
      }
      const dx = other.x - ball.x;
      const dy = other.y - ball.y;
      const dist = Math.hypot(dx, dy);
      if (dist > searchRange || dist < 1e-4) {
        continue;
      }
      const dot = Math.max(-1, Math.min(1, (dx * baseDir.x + dy * baseDir.y) / dist));
      if (dot < maxCos) {
        continue;
      }
      const ang = Math.acos(dot);
      const score = dist * (1 + ang * 1.6);
      if (score < bestScore) {
        bestScore = score;
        best = other;
      }
    }
    if (!best) {
      return baseDir;
    }
    const baseAng = Math.atan2(baseDir.y, baseDir.x);
    const wantAng = Math.atan2(best.y - ball.y, best.x - ball.x);
    let delta = wantAng - baseAng;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    const maxTurn = (HOOK_STAB.trackMaxDeg * Math.PI) / 180;
    const clamped = Math.max(-maxTurn, Math.min(maxTurn, delta));
    const finalAng = baseAng + clamped;
    return { x: Math.cos(finalAng), y: Math.sin(finalAng) };
  };

  const doStab = (
    ball: BallBody,
    index: number,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): { hits: CollisionHit[]; dir: { x: number; y: number } } => {
    const isFinisher = index === HOOK_STAB.hits - 1;
    const reach = HOOK_STAB.range + (isFinisher ? HOOK_STAB.finisherBonusRange : 0);
    const baseDir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
    const dir = steerStabDir(ball, baseDir, reach, roster);

    // 顺势踏前追刺：同步朝向与前冲动量，避免侧漂/后退把敌骑甩出枪距
    setFacingFrom(ball, dir.x, dir.y);
    ball.x += dir.x * HOOK_STAB.selfPush;
    ball.y += dir.y * HOOK_STAB.selfPush;
    const curSpd = Math.hypot(ball.vx, ball.vy);
    const targetSpd = Math.max(curSpd, HOOK_STAB.lungeSpeed);
    ball.vx = ball.vx * 0.35 + dir.x * targetSpd * 0.65;
    ball.vy = ball.vy * 0.35 + dir.y * targetSpd * 0.65;
    resolveArenaObstacles(ball);

    const pickedList = pickFanEnemiesWithRadius(
      ball,
      roster,
      dir.x,
      dir.y,
      (HOOK_STAB.fanDeg * Math.PI) / 360,
      reach,
      HOOK_STAB.bodyPad,
      false,
    );
    const stepIdx = (index === 0 || index === 1 ? index : 2) as 0 | 1 | 2;
    const thrustLife = stepIdx === 2 ? 0.44 : 0.36;
    if (pickedList.length === 0) {
      spawnHookBurst({
        kind: 'stabThrust',
        ownerId: ball.id,
        x: ball.x,
        y: ball.y,
        dirX: dir.x,
        dirY: dir.y,
        stepIndex: stepIdx,
        hit: false,
        hitX: ball.x + dir.x * reach,
        hitY: ball.y + dir.y * reach,
        bleedTech: false,
        remain: thrustLife,
        life: thrustLife,
      });
      return { hits: [], dir };
    }

    const hits: CollisionHit[] = [];
    let appliedBleed = false;
    for (const picked of pickedList) {
      const target = picked.target;
      const validEnemy = isValidTechEnemy(ball, target);
      if (validEnemy && index >= 0 && index < stabLanded.length) {
        stabLanded[index] = true;
        stabHitCounts.set(target.id, (stabHitCounts.get(target.id) ?? 0) + 1);
      }
      const dmg = applySkillDamage(target, ball, HOOK_STAB.damages[index] ?? 0);
      if (dmg) {
        hits.push(dmg);
      }
      if (!isFinisher) {
        // 前两刺命中轻滞敌骑并微敛外逃惯性，提升三连刺接满稳定性
        target.vx *= HOOK_STAB.hitSlowMul;
        target.vy *= HOOK_STAB.hitSlowMul;
      } else {
        applyHardCc(target, HOOK_STAB.thirdStun, now);
        if (
          techsOf().stab &&
          ((stabHitCounts.get(target.id) ?? 0) >= 3 || (stabLanded[0] && stabLanded[1] && stabLanded[2]))
        ) {
          applyHookBleed(target, ball);
          appliedBleed = true;
        }
      }
    }
    const primary = pickedList[0].target;
    spawnHookBurst({
      kind: 'stabThrust',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      dirX: dir.x,
      dirY: dir.y,
      stepIndex: stepIdx,
      hit: true,
      hitX: primary.x,
      hitY: primary.y,
      bleedTech: appliedBleed,
      remain: thrustLife,
      life: thrustLife,
    });
    return { hits, dir };
  };

  const startDash = (ball: BallBody, aimX: number, aimY: number): void => {
    const dir = unitVec(aimX, aimY);
    if (!dir) {
      return;
    }
    cancelBrake();
    const speed = HOOK_SHOVE.dashDist / HOOK_SHOVE.dashTime;
    effect = {
      kind: 'dash',
      dirX: dir.x,
      dirY: dir.y,
      remainTime: HOOK_SHOVE.dashTime,
      remainDist: HOOK_SHOVE.dashDist,
      speed,
      shieldUsed: false,
      lastX: ball.x,
      lastY: ball.y,
    };
    ball.vx = dir.x * speed;
    ball.vy = dir.y * speed;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
    ball.suppressCombat = true;
  };

  const finishWindup = (
    ball: BallBody,
    slot: SkillSlot,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
    lockId: number,
  ): CollisionHit[] => {
    if (hookIsDisplace(slot) && isInEnemyTrap(ball)) {
      punishDisplace(slot);
      return [];
    }
    if (slot === 1) {
      return resolveHook(ball, roster, lockId, aimX, aimY);
    }
    if (slot === 2) {
      cancelBrake();
      stabLanded[0] = false;
      stabLanded[1] = false;
      stabLanded[2] = false;
      stabHitCounts.clear();
      const first = doStab(ball, 0, aimX, aimY, roster);
      effect = { kind: 'stab', nextIn: HOOK_STAB.interval, index: 1, aimX: first.dir.x, aimY: first.dir.y };
      return first.hits;
    }
    if (slot === 3) {
      startDash(ball, aimX, aimY);
    }
    return [];
  };

  const applyHookFly = (ball: BallBody, roster: readonly BallBody[], step = 0): void => {
    if (effect?.kind === 'terrainFly') {
      effect.remain -= step;
      const dist = Math.hypot(effect.x - ball.x, effect.y - ball.y);
      const dir = unitVec(effect.x - ball.x, effect.y - ball.y);
      if (!dir || dist <= ARRIVE_PAD + HOOK_PULL.terrainFlySpeed / 60 || effect.remain <= TIME_EPS) {
        openActiveRam(ball);
        ball.wallReboundReady = true;
        effect = null;
        return;
      }
      ball.vx = dir.x * HOOK_PULL.terrainFlySpeed;
      ball.vy = dir.y * HOOK_PULL.terrainFlySpeed;
      ball.facingX = dir.x;
      ball.facingY = dir.y;
      ball.allowOverCap = true;
      ball.frictionMul = 0;
      return;
    }
    if (effect?.kind !== 'hookFly') {
      return;
    }
    const fly = effect;
    const target = roster.find((other) => other.id === fly.targetId);
    if (!target || !target.inPlay) {
      effect = null;
      return;
    }
    const dir = unitVec(target.x - ball.x, target.y - ball.y);
    if (!dir) {
      openActiveRam(ball);
      effect = null;
      return;
    }
    ball.vx = dir.x * HOOK_PULL.flySpeed;
    ball.vy = dir.y * HOOK_PULL.flySpeed;
    ball.facingX = dir.x;
    ball.facingY = dir.y;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
    const dist = Math.hypot(target.x - ball.x, target.y - ball.y);
    const touch = ball.radius + target.radius;
    if (dist <= touch + HOOK_PULL.flySpeed / 60 + ARRIVE_PAD) {
      openActiveRam(ball);
    } else {
      ball.suppressCombat = true;
    }
  };

  const applyDashVel = (ball: BallBody): void => {
    if (effect?.kind !== 'dash') {
      return;
    }
    ball.vx = effect.dirX * effect.speed;
    ball.vy = effect.dirY * effect.speed;
    ball.facingX = effect.dirX;
    ball.facingY = effect.dirY;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
    ball.suppressCombat = true;
  };

  const popBrake = (
    ball: BallBody,
    roster: readonly BallBody[],
    popSpeed: number = HOOK_BRAKE.popSpeed,
  ): void => {
    const dir = spearAimDir(ball);
    ball.facingX = dir.x;
    ball.facingY = dir.y;
    ball.vx = dir.x * popSpeed;
    ball.vy = dir.y * popSpeed;
    ball.allowOverCap = true;
    openActiveRam(ball);
    spawnHookBurst({
      kind: 'brakeBrand',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      dirX: dir.x,
      dirY: dir.y,
      remain: 0.78,
      life: 0.78,
    });
    if (techsOf().brake) {
      beginHookBrakeConvoy(ball, roster);
    }
  };

  const tick = (ball: BallBody, dt: number, roster: readonly BallBody[]): CollisionHit[] => {
    lastBallId = ball.id;
    const step = Math.max(0, dt);
    now += step;
    if (consumeAimBreak(ball)) {
      aimingSlot = 0;
    }
    for (let i = 0; i < cds.length; i += 1) {
      cds[i] = Math.max(0, cds[i] - step);
    }
    ball.frictionMul = 1;
    ball.suppressCombat = false;
    if (!ball.inPlay) {
      if (isUltEffect(effect)) {
        finishUltThrust(ball);
      }
      aimingSlot = 0;
      effect = null;
      cancelBrake();
      clearHookActiveFx(ball.id);
      return [];
    }

    const hits: CollisionHit[] = [];
    if (isUltEffect(effect) && skillsBlocked(ball)) {
      finishUltThrust(ball);
      effect = null;
      aimingSlot = 0;
      syncVisualFx(ball);
      return hits;
    }
    if (effect?.kind === 'windup') {
      effect.remain -= step;
      if (effect.remain <= TIME_EPS) {
        const slot = effect.slot;
        const { aimX, aimY, targetId } = effect;
        effect = null;
        hits.push(...finishWindup(ball, slot, aimX, aimY, roster, targetId ?? -1));
      }
    } else if (effect?.kind === 'stab') {
      effect.nextIn -= step;
      while (effect?.kind === 'stab' && effect.nextIn <= TIME_EPS) {
        const stepRes = doStab(ball, effect.index, effect.aimX, effect.aimY, roster);
        hits.push(...stepRes.hits);
        effect.aimX = stepRes.dir.x;
        effect.aimY = stepRes.dir.y;
        effect.index += 1;
        if (effect.index >= HOOK_STAB.hits) {
          effect = null;
          break;
        }
        effect.nextIn += HOOK_STAB.interval;
      }
    }

    if (brakeArmed) {
      brakeRemain -= step;
      brakeElapsed += step;
      if (brakeRemain <= TIME_EPS) {
        brakeArmed = false;
        brakeRemain = 0;
        popBrake(ball, roster);
      } else {
        ball.frictionMul = HOOK_BRAKE.frictionMul;
      }
    }

    applyHookFly(ball, roster, step);
    applyDashVel(ball);
    if (effect?.kind === 'ultBack') {
      effect.remain -= step;
      applyUltBackVel(ball, effect);
      if (effect.remain <= TIME_EPS) {
        const nextStep = effect.step + 1;
        if (nextStep <= HOOK_ULT.steps) {
          effect = beginUltBack(ball, nextStep);
          applyUltBackVel(ball, effect);
        } else {
          effect = beginUltCharge(ball);
        }
      }
    } else if (effect?.kind === 'ultCharge') {
      applyUltChargeVel(ball, effect, step);
    }
    syncVisualFx(ball);
    return hits;
  };

  const afterPhysics = (
    ball: BallBody,
    dt: number,
    roster: readonly BallBody[],
    wallHit: boolean,
  ): CollisionHit[] => {
    lastBallId = ball.id;
    if (!ball.inPlay) {
      if (isUltEffect(effect)) {
        finishUltThrust(ball);
      }
      effect = null;
      cancelBrake();
      clearHookActiveFx(ball.id);
      return [];
    }
    if (effect?.kind === 'terrainFly') {
      const dist = Math.hypot(effect.x - ball.x, effect.y - ball.y);
      if (wallHit || dist <= 0.28) {
        openActiveRam(ball);
        ball.wallReboundReady = true;
        effect = null;
      }
      syncVisualFx(ball);
      return [];
    }
    if (effect?.kind === 'hookFly') {
      const fly = effect;
      const target = roster.find((other) => other.id === fly.targetId);
      if (!target || !target.inPlay) {
        effect = null;
        syncVisualFx(ball);
        return [];
      }
      const dist = Math.hypot(target.x - ball.x, target.y - ball.y);
      if (dist <= ball.radius + target.radius + ARRIVE_PAD) {
        openActiveRam(ball);
        const linkDir = unitVec(target.x - ball.x, target.y - ball.y) ?? { x: ball.facingX, y: ball.facingY };
        spawnHookBurst({
          kind: 'hookArrive',
          ownerId: ball.id,
          x: (ball.x + target.x) * 0.5,
          y: (ball.y + target.y) * 0.5,
          dirX: linkDir.x,
          dirY: linkDir.y,
          remain: 0.24,
          life: 0.24,
        });
        effect = null;
      }
      syncVisualFx(ball);
      return [];
    }
    if (isUltEffect(effect) && skillsBlocked(ball)) {
      finishUltThrust(ball);
      effect = null;
      aimingSlot = 0;
      syncVisualFx(ball);
      return [];
    }
    if (effect?.kind === 'ultBack') {
      if (wallHit) {
        effect.remainDist = 0;
        ball.vx = 0;
        ball.vy = 0;
      } else {
        effect.remainDist -= (HOOK_ULT.stepDist / HOOK_ULT.stepTime) * Math.max(0, dt);
      }
      keepUltFacing(ball, effect);
      syncVisualFx(ball);
      return [];
    }
    if (effect?.kind === 'ultCharge') {
      const chargeHits = sweepUltHits(ball, roster, effect, dt);
      if (
        wallHit ||
        ultOutOfBounds(ball) ||
        !Number.isFinite(ball.vx) ||
        !Number.isFinite(ball.vy) ||
        effect.stall >= HOOK_ULT.stallAbortSec
      ) {
        if (wallHit) {
          spawnHookBurst({
            kind: 'ultWallSlam',
            ownerId: ball.id,
            x: ball.x + effect.dirX * ball.radius * 0.9,
            y: ball.y + effect.dirY * ball.radius * 0.9,
            dirX: effect.dirX,
            dirY: effect.dirY,
            remain: 0.42,
            life: 0.42,
          });
        }
        finishUltThrust(ball);
        effect = null;
        syncVisualFx(ball);
        return chargeHits;
      }
      restoreUltChargeVel(ball, effect);
      keepUltFacing(ball, effect);
      syncVisualFx(ball);
      return chargeHits;
    }
    if (effect?.kind !== 'dash') {
      syncVisualFx(ball);
      return [];
    }
    const movedDash = Math.hypot(ball.x - effect.lastX, ball.y - effect.lastY);
    if (movedDash > 0.03) {
      spawnHookBurst({
        kind: 'shoveFurrow',
        ownerId: ball.id,
        x0: effect.lastX,
        y0: effect.lastY,
        x1: ball.x,
        y1: ball.y,
        dirX: effect.dirX,
        dirY: effect.dirY,
        remain: 0.56,
        life: 0.56,
      });
      effect.lastX = ball.x;
      effect.lastY = ball.y;
    }
    const hits: CollisionHit[] = [];
    let touched: BallBody | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const other of roster) {
      if (!other.inPlay || other.id === ball.id) {
        continue;
      }
      if (other.team && ball.team && other.team === ball.team) {
        continue;
      }
      const dist = Math.hypot(other.x - ball.x, other.y - ball.y);
      if (dist <= ball.radius + other.radius + TOUCH_PAD && dist < best) {
        best = dist;
        touched = other;
      }
    }
    if (touched) {
      const dmg = applySkillDamage(touched, ball, HOOK_SHOVE.damage);
      if (dmg) {
        hits.push(dmg);
      }
      touched.vx = effect.dirX * HOOK_SHOVE.hitPush;
      touched.vy = effect.dirY * HOOK_SHOVE.hitPush;
      touched.allowOverCap = true;
      const keep = HOOK_SHOVE.keepSpeed;
      ball.vx = effect.dirX * effect.speed * keep;
      ball.vy = effect.dirY * effect.speed * keep;
      ball.allowOverCap = true;
      openActiveRam(ball);
      const extra = applyPinRamBonus(touched, ball);
      if (extra) {
        hits.push(extra);
      }
      let grantedShield = false;
      if (techsOf().shove && !effect.shieldUsed && isValidTechEnemy(ball, touched) && ball.inPlay && ball.hp > 0) {
        grantHookShoveShield(ball);
        effect.shieldUsed = true;
        grantedShield = true;
      }
      spawnHookBurst({
        kind: 'shoveSlam',
        ownerId: ball.id,
        x: (ball.x + touched.x) * 0.5,
        y: (ball.y + touched.y) * 0.5,
        casterX: ball.x,
        casterY: ball.y,
        dirX: effect.dirX,
        dirY: effect.dirY,
        shieldTech: grantedShield,
        remain: 0.4,
        life: 0.4,
      });
      effect = null;
      syncVisualFx(ball);
      return hits;
    }
    if (wallHit) {
      effect = null;
      syncVisualFx(ball);
      return [];
    }
    effect.remainTime -= Math.max(0, dt);
    effect.remainDist -= effect.speed * Math.max(0, dt);
    if (effect.remainTime <= TIME_EPS || effect.remainDist <= EPS) {
      effect = null;
    }
    syncVisualFx(ball);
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
      cancelBrake();
      if (lastBallId >= 0) {
        clearHookActiveFx(lastBallId);
      }
      pullFarDone = false;
      stabLanded[0] = false;
      stabLanded[1] = false;
      stabLanded[2] = false;
      stabHitCounts.clear();
      now = 0;
    },
    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getWindup: () => {
      if (effect?.kind === 'windup') {
        return { slot: effect.slot, remain: effect.remain };
      }
      if (effect?.kind === 'ultBack') {
        return { slot: 5, remain: effect.remain };
      }
      if (effect?.kind === 'ultCharge') {
        return { slot: 5, remain: 0 };
      }
      return null;
    },
    isHardBusy: () => isHardBusy(effect),
    isDisplacing: () => isDisplacing(effect),
    isBraking: () => brakeArmed,
    capSkillCd: (slot, maxRemain) => {
      if (cds[slot - 1] > maxRemain) {
        cds[slot - 1] = maxRemain;
      }
    },
    getHero: (): HeroId => 'hook',
  };
}
