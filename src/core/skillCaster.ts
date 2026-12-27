import type { BallBody } from './ballBody';
import { consumeAimBreak, grantBonusShield, openActiveRam, skillsBlocked } from './ballBody';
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
  HOOK_ARCHETYPE_ULT_STEP_TIME,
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
import { createPrismCaster } from './prismCaster';
import { createQuakeCaster } from './quakeCaster';
import { createRingCaster } from './ringCaster';
import { createMirrorCaster } from './mirrorCaster';
import { createWellCaster } from './wellCaster';
import { applyPinRamBonus } from './nailCombat';
import { triggerGearOnSkillMiss } from './gearCombat';
import { applySkillDamage } from './skillHits';
import {
  pickEnemiesAround,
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
import { clearHookActiveFx, pushHookPullTag, setHookActiveFx, spawnHookBurst } from './hookSkillFx';
import { HOOK_BRAKE_TECH, HOOK_PULL_TECH, HOOK_SHOVE_TECH, HOOK_STAB_TECH } from './hookTech';
import { tryHookPoloBall } from './poloBall';
import {
  copyCombatTechs,
  EMPTY_COMBAT_TECHS,
  resolveTechBranch,
  type CombatTechSnapshot,
} from './techIds';
import { onRoyaleSkillCast, royaleSkillCdRateMul } from './royalePerks';
import { rallySkillCdRateMul } from './ironRallyShared';
import { createHeroPassiveEngine } from './heroPassives';
import { hasActiveNonCombatSkillHandler, notifyNonCombatSkillCast } from './nonCombatHooks';

const EPS = 1e-8;
const TIME_EPS = 1e-7;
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

type HookYankState = {
  targetId: number;
  remain: number;
  dirX: number;
  dirY: number;
};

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
  return !!effect && (effect.kind === 'dash' || isUltEffect(effect));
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
  if (hero === 'prism') {
    return createPrismCaster(opts.techs);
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
  if (ball.pendingSlotCdRefunds) {
    const q = ball.pendingSlotCdRefunds;
    const cur = base.getCds();
    let any = false;
    for (let s = 1; s <= 4; s += 1) {
      const r = q[s - 1];
      if (r > 0) {
        any = true;
        q[s - 1] = 0;
        base.capSkillCd?.(s as 1 | 2 | 3 | 4, Math.max(0, cur[s - 1] - r));
      }
    }
    if (any) {
      ball.pendingSlotCdRefunds = undefined;
    }
  }
  const pct = ball.royalePerks?.pendingCdPercentRefund ?? 0;
  if (pct > 0 && ball.royalePerks) {
    ball.royalePerks.pendingCdPercentRefund = 0;
    const keep = Math.max(0, 1 - pct);
    const cur = base.getCds();
    for (let s = 1; s <= 4; s += 1) {
      const slot = s as 1 | 2 | 3 | 4;
      if (cur[s - 1] > 0) {
        base.capSkillCd?.(slot, cur[s - 1] * keep);
      }
    }
  }
}

/** 按英雄建施放器；默认钩刺，避免拆坏既有 verify。荣耀大道强化按传入快照生效，AI 默认空。 */
export function createSkillCaster(hero: HeroId = 'hook', opts: SkillCasterOpts = {}): SkillCaster {
  const base = buildRawSkillCaster(hero, opts);
  const passiveEngine = createHeroPassiveEngine();
  const readTechs = (): CombatTechSnapshot =>
    opts.techs ? copyCombatTechs(opts.techs()) : EMPTY_COMBAT_TECHS;
  let prevCds: SkillCds = [0, 0, 0, 0];
  let prevUlt = 0;
  return {
    ...base,
    reset() {
      prevCds = [0, 0, 0, 0];
      prevUlt = 0;
      passiveEngine.reset();
      base.reset();
    },
    afterPhysics(ball, dt, roster, wallHit) {
      const hits = base.afterPhysics(ball, dt, roster, wallHit);
      passiveEngine.afterPhysics(ball, dt, roster, wallHit, base, readTechs());
      return hits;
    },
    tick(ball, dt, roster) {
      consumePendingCdRefund(base, ball);
      const ultBefore = ball.ultEnergy;
      const hits = base.tick(ball, dt, roster);
      consumePendingCdRefund(base, ball);
      const curCds = base.getCds();
      let normalCast = false;
      const aimDir = spearAimDir(ball);
      for (let i = 0; i < 4; i += 1) {
        if (prevCds[i] <= 0.05 && curCds[i] > 0.5) {
          normalCast = true;
          const castSlot = (i + 1) as SkillSlot;
          passiveEngine.onActiveCast(ball, castSlot, roster);
          if (hasActiveNonCombatSkillHandler()) {
            notifyNonCombatSkillCast({
              caster: ball,
              slot: castSlot,
              aimX: aimDir.x,
              aimY: aimDir.y,
              roster,
            });
          }
        }
      }
      const ultCast = prevUlt >= 95 && ultBefore >= 95 && ball.ultEnergy <= 10;
      if (ultCast) {
        passiveEngine.onActiveCast(ball, 5, roster);
        if (hasActiveNonCombatSkillHandler()) {
          notifyNonCombatSkillCast({
            caster: ball,
            slot: 5,
            aimX: aimDir.x,
            aimY: aimDir.y,
            roster,
          });
        }
      }
      const passiveHits = passiveEngine.tick(ball, dt, roster, base, readTechs());
      if (passiveHits.length > 0) {
        hits.push(...passiveHits);
      }
      if (ball.royalePerks || ball.rallyBuff) {
        const afterCds = base.getCds();
        const hasteMul = royaleSkillCdRateMul(ball) * rallySkillCdRateMul(ball);
        if (hasteMul > 1 && dt > 0) {
          const extra = dt * (hasteMul - 1);
          for (let s = 1; s <= 4; s += 1) {
            if (afterCds[s - 1] > 0) {
              base.capSkillCd?.(s as 1 | 2 | 3 | 4, Math.max(0, afterCds[s - 1] - extra));
            }
          }
        }
        if (ball.royalePerks) {
          if (normalCast) {
            onRoyaleSkillCast(ball, false);
          } else if (ultCast) {
            onRoyaleSkillCast(ball, true);
          }
        }
      }
      prevCds = base.getCds();
      prevUlt = ball.ultEnergy;
      return hits;
    },
  };
}

/** 钩刺施放：按下进瞄可无限持有；释放后才走前摇，再出效果。 */
export function createHookCaster(getTechs?: () => CombatTechSnapshot): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let yank: HookYankState | null = null;
  let brakeRemain = 0;
  let brakeArmed = false;
  let brakeElapsed = 0;
  let brakeMax: number = HOOK_BRAKE.brakeTime;
  let pullOriginX = 0;
  let pullOriginY = 0;
  let pullFullCd: number = HOOK_PULL.cd;
  let pullFarDone = false;
  const stabLanded = [false, false, false];
  const stabHitCounts = new Map<number, number>();
  let now = 0;
  let lastBallId = -1;
  let lastBall: BallBody | null = null;
  let lastRoster: readonly BallBody[] = [];
  let lastSample: ActionSample | null = null;
  let pendingHits: CollisionHit[] = [];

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
    if (yank) {
      setHookActiveFx(ball.id, {
        kind: 'hookYank',
        ballId: ball.id,
        team: ball.team,
        targetId: yank.targetId,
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
      const brakeBranch = resolveTechBranch(techsOf(), 'hookBrake');
      brakeMax =
        brakeBranch === 'b'
          ? HOOK_BRAKE.brakeTime * HOOK_BRAKE_TECH.fastChargeMul
          : HOOK_BRAKE.brakeTime;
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
    lastBall = ball;
    lastRoster = roster;
    lastSample = sample;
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
        const span = Math.max(1e-6, brakeMax - HOOK_BRAKE.minHoldTime);
        const ratio = Math.max(0, Math.min(1, (brakeElapsed - HOOK_BRAKE.minHoldTime) / span));
        const spd = HOOK_BRAKE.minPopSpeed + (HOOK_BRAKE.popSpeed - HOOK_BRAKE.minPopSpeed) * ratio;
        cancelBrake();
        pendingHits.push(...popBrake(ball, roster, spd));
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
      const span = Math.max(1e-6, brakeMax - HOOK_BRAKE.minHoldTime);
      const ratio = Math.max(0, Math.min(1, (brakeElapsed - HOOK_BRAKE.minHoldTime) / span));
      const spd = HOOK_BRAKE.minPopSpeed + (HOOK_BRAKE.popSpeed - HOOK_BRAKE.minPopSpeed) * ratio;
      cancelBrake();
      pendingHits.push(...popBrake(ball, roster, spd));
      syncVisualFx(ball);
    }
  };

  const clearYank = (roster: readonly BallBody[]): void => {
    if (!yank) {
      return;
    }
    const prev = roster.find((b) => b.id === yank!.targetId);
    if (prev) {
      prev.hookYankRemain = 0;
    }
    yank = null;
  };

  const settleYankedTarget = (
    ball: BallBody,
    target: BallBody,
    frontDir: { x: number; y: number },
  ): void => {
    target.hookYankRemain = 0;
    if (!target.pinLocked) {
      target.vx = -frontDir.x * 0.45;
      target.vy = -frontDir.y * 0.45;
      target.pinRemain = Math.max(target.pinRemain, HOOK_PULL.arriveHoldSec);
      target.pinX = target.x;
      target.pinY = target.y;
    }
    openActiveRam(ball);
    ball.spearCdRemain = 0;
    spawnHookBurst({
      kind: 'hookArrive',
      ownerId: ball.id,
      x: (ball.x + target.x) * 0.5,
      y: (ball.y + target.y) * 0.5,
      dirX: frontDir.x,
      dirY: frontDir.y,
      remain: 0.28,
      life: 0.28,
    });
  };

  const applyHookYank = (ball: BallBody, roster: readonly BallBody[], step = 0): void => {
    if (!yank) {
      return;
    }
    yank.remain -= step;
    const target = roster.find((other) => other.id === yank!.targetId);
    if (!target || !target.inPlay || target.pinLocked || target.pveRole === 'boss') {
      if (target) {
        target.hookYankRemain = 0;
      }
      yank = null;
      return;
    }
    const frontDir = unitVec(ball.facingX, ball.facingY) ?? { x: yank.dirX, y: yank.dirY };
    yank.dirX = frontDir.x;
    yank.dirY = frontDir.y;
    const landingDist = ball.radius + target.radius + HOOK_PULL.frontGap;
    const anchorX = ball.x + frontDir.x * landingDist;
    const anchorY = ball.y + frontDir.y * landingDist;
    const toAx = anchorX - target.x;
    const toAy = anchorY - target.y;
    const distToAnchor = Math.hypot(toAx, toAy);
    const centerDist = Math.hypot(target.x - ball.x, target.y - ball.y);
    const arriveStep = HOOK_PULL.pullSpeed * Math.max(step, 1 / 60) * 0.85 + 0.14;

    if (distToAnchor <= arriveStep || centerDist <= landingDist + 0.08 || yank.remain <= TIME_EPS) {
      if (distToAnchor <= arriveStep + 0.35 && !segmentBlocked(target.x, target.y, anchorX, anchorY)) {
        target.x = anchorX;
        target.y = anchorY;
        resolveArenaObstacles(target);
      }
      settleYankedTarget(ball, target, frontDir);
      yank = null;
      return;
    }

    target.pinRemain = 0;
    target.vx = (toAx / distToAnchor) * HOOK_PULL.pullSpeed;
    target.vy = (toAy / distToAnchor) * HOOK_PULL.pullSpeed;
    target.allowOverCap = true;
    target.hookYankRemain = Math.max(0.08, yank.remain + 0.04);
    target.pveTumbleRemain = Math.max(target.pveTumbleRemain ?? 0, 0.28);

    if (!effect && !brakeArmed) {
      const bSpd = Math.hypot(ball.vx, ball.vy);
      if (bSpd > HOOK_PULL.casterBraceSpeedCap) {
        const s = HOOK_PULL.casterBraceSpeedCap / bSpd;
        ball.vx *= s;
        ball.vy *= s;
      }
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
      const hookedBall = tryHookPoloBall(ball, fallbackDir.x, fallbackDir.y, HOOK_PULL.range);
      if (!hookedBall) {
        triggerGearOnSkillMiss(ball, 1, pullFullCd);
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
    clearYank(roster);
    const hits: CollisionHit[] = [];
    const techs = techsOf();
    const pullBranch = resolveTechBranch(techs, 'hookPull');
    const path = Math.hypot(target.x - pullOriginX, target.y - pullOriginY);
    const isFarSnipe = pullBranch === 'a' && path + 1e-9 >= HOOK_PULL.range * HOOK_PULL.farRatio;
    const rawDmg = isFarSnipe ? HOOK_PULL.farDamage : HOOK_PULL.damage;
    const dmg = applySkillDamage(target, ball, rawDmg);
    if (dmg) {
      hits.push(dmg);
    }
    if (ball.archetypeApplied && isValidTechEnemy(ball, target)) {
      grantBonusShield(ball, 10, 2.0);
      if (ball.team) {
        for (const ally of roster) {
          if (
            ally.inPlay &&
            ally.id !== ball.id &&
            ally.team === ball.team &&
            Math.hypot(ally.x - ball.x, ally.y - ball.y) <= 7.5
          ) {
            grantBonusShield(ally, 22, 2.6);
          }
        }
      }
    }
    let triggeredFar = false;
    if (
      pullBranch === 'a' &&
      !pullFarDone &&
      isValidTechEnemy(ball, target) &&
      path + 1e-9 >= HOOK_PULL.range * HOOK_PULL_TECH.farPathRatio
    ) {
      cds[0] = Math.max(0, cds[0] - pullFullCd * HOOK_PULL_TECH.cdRefundRatio);
      pullFarDone = true;
      triggeredFar = true;
    }
    if (isFarSnipe) {
      pushHookPullTag({
        x: target.x,
        y: target.y - 0.85,
        text: '★ 远距神钩!',
        color: 0xffe066,
        scaleMul: 1.32,
      });
    }
    const linkDir = unitVec(target.x - ball.x, target.y - ball.y) ?? fallbackDir;
    ball.facingX = linkDir.x;
    ball.facingY = linkDir.y;
    spawnHookBurst({
      kind: 'hookLatch',
      ownerId: ball.id,
      x: target.x - linkDir.x * target.radius * 0.82,
      y: target.y - linkDir.y * target.radius * 0.82,
      dirX: linkDir.x,
      dirY: linkDir.y,
      farTech: isFarSnipe || triggeredFar || pullBranch === 'b',
      remain: isFarSnipe ? 0.46 : 0.36,
      life: isFarSnipe ? 0.46 : 0.36,
    });

    if (pullBranch === 'b') {
      const landingDist = ball.radius + target.radius + HOOK_PULL.frontGap;
      const gap = Math.hypot(target.x - ball.x, target.y - ball.y);
      if (gap > landingDist + 0.08) {
        ball.x = target.x - linkDir.x * landingDist;
        ball.y = target.y - linkDir.y * landingDist;
        resolveArenaObstacles(ball);
      }
      const nextSpd = Math.max(Math.hypot(ball.vx, ball.vy), 6.5);
      ball.vx = linkDir.x * nextSpd;
      ball.vy = linkDir.y * nextSpd;
      openActiveRam(ball);
      ball.spearCdRemain = 0;
      if (isValidTechEnemy(ball, target)) {
        // 高投入飞索破盾突进：无空钩返冷，但命后削弱目标 35% 护盾/重甲并追加 12 点穿甲飞撞重击
        target.quakeShieldHp *= 0.65;
        target.hookShoveShieldHp *= 0.65;
        target.potionShieldHp *= 0.65;
        if (target.armorRemain > 0) {
          target.armorRemain *= 0.65;
        }
        if (target.shieldRemain > 0) {
          target.shieldRemain *= 0.65;
        }
        const lungeHit = applySkillDamage(target, ball, 12, { penetrateMitigationRatio: 0.5 });
        if (lungeHit) {
          hits.push(lungeHit);
        }
        cds[1] = Math.max(0, cds[1] - HOOK_PULL_TECH.zipStabCdRefund);
      }
      pushHookPullTag({
        x: ball.x,
        y: ball.y - 0.85,
        text: '★ 飞索破盾!',
        color: 0xffb347,
        scaleMul: 1.24,
      });
      spawnHookBurst({
        kind: 'hookArrive',
        ownerId: ball.id,
        x: (ball.x + target.x) * 0.5,
        y: (ball.y + target.y) * 0.5,
        dirX: linkDir.x,
        dirY: linkDir.y,
        remain: 0.3,
        life: 0.3,
      });
      return hits;
    }

    if (!target.inPlay || target.hp <= 0 || target.pinLocked || target.pveRole === 'boss') {
      const gap = Math.hypot(target.x - ball.x, target.y - ball.y);
      if (gap <= ball.radius + target.radius + TOUCH_PAD + 0.6) {
        openActiveRam(ball);
      }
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

    const landingDist = ball.radius + target.radius + HOOK_PULL.frontGap;
    const gap = Math.hypot(target.x - ball.x, target.y - ball.y);
    if (gap <= landingDist + 0.14) {
      settleYankedTarget(ball, target, linkDir);
      return hits;
    }
    yank = {
      targetId: target.id,
      remain: HOOK_PULL.maxPullSec,
      dirX: linkDir.x,
      dirY: linkDir.y,
    };
    applyHookYank(ball, roster, 0);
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
    const stabBranch = resolveTechBranch(techsOf(), 'hookStab');
    const isFinisher = index === HOOK_STAB.hits - 1;
    const reach =
      HOOK_STAB.range +
      (isFinisher ? HOOK_STAB.finisherBonusRange : 0) +
      (stabBranch === 'b' ? HOOK_STAB_TECH.execExtraRange : 0);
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
      if (isFinisher && !stabLanded[0] && !stabLanded[1]) {
        triggerGearOnSkillMiss(ball, 2, HOOK_STAB.cd);
      }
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
      const baseAmt = HOOK_STAB.damages[index] ?? 0;
      const isExec = stabBranch === 'b' && isFinisher;
      const lowHpBonus = isExec && target.hp < target.maxHp * 0.5 ? HOOK_STAB_TECH.execLowHpBonus : 0;
      const dmg = applySkillDamage(
        target,
        ball,
        baseAmt + lowHpBonus,
        isExec ? { penetrateMitigationRatio: HOOK_STAB_TECH.execPenRatio } : undefined,
      );
      if (dmg) {
        hits.push(dmg);
      }
      if (!isFinisher) {
        // 前两刺命中轻滞敌骑并微敛外逃惯性，提升三连刺接满稳定性
        target.vx *= HOOK_STAB.hitSlowMul;
        target.vy *= HOOK_STAB.hitSlowMul;
      } else {
        if (stabBranch === 'b') {
          applyHardCc(target, HOOK_STAB.thirdStun, now);
        }
        if (
          stabBranch === 'a' &&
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
  ): CollisionHit[] => {
    const dir = spearAimDir(ball);
    const brakeBranch = resolveTechBranch(techsOf(), 'hookBrake');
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
    const hits: CollisionHit[] = [];
    if (brakeBranch === 'a') {
      beginHookBrakeConvoy(ball, roster);
    } else if (brakeBranch === 'b') {
      ball.activeRamRemain += HOOK_BRAKE_TECH.popExtraRamSec;
      for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, HOOK_BRAKE_TECH.popBurstRadius)) {
        const hit = applySkillDamage(target, ball, HOOK_BRAKE_TECH.popBurstDamage);
        if (hit) {
          hits.push(hit);
        }
        const pushDir = unitVec(target.x - ball.x, target.y - ball.y) ?? dir;
        target.vx = pushDir.x * 6.4;
        target.vy = pushDir.y * 6.4;
        target.allowOverCap = true;
      }
    }
    return hits;
  };

  const tick = (ball: BallBody, dt: number, roster: readonly BallBody[]): CollisionHit[] => {
    lastBallId = ball.id;
    lastBall = ball;
    lastRoster = roster;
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
      pendingHits = [];
      clearYank(roster);
      cancelBrake();
      clearHookActiveFx(ball.id);
      return [];
    }

    const hits: CollisionHit[] = pendingHits;
    pendingHits = [];
    if (isUltEffect(effect)) {
      if (ball.archetypeApplied) {
        // 无畏冲锋实战霸体：免受常规硬直/沉默打断
        ball.stunRemain = 0;
        ball.silenceRemain = 0;
      } else if (skillsBlocked(ball)) {
        finishUltThrust(ball);
        effect = null;
        aimingSlot = 0;
        syncVisualFx(ball);
        return hits;
      }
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
        hits.push(...popBrake(ball, roster));
      } else {
        ball.frictionMul = HOOK_BRAKE.frictionMul;
      }
    }

    applyHookYank(ball, roster, step);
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
      clearYank(roster);
      cancelBrake();
      clearHookActiveFx(ball.id);
      return [];
    }
    if (yank) {
      const target = roster.find((other) => other.id === yank!.targetId);
      if (!target || !target.inPlay || target.pinLocked || target.pveRole === 'boss') {
        if (target) {
          target.hookYankRemain = 0;
        }
        yank = null;
        syncVisualFx(ball);
      } else {
        const frontDir = unitVec(ball.facingX, ball.facingY) ?? { x: yank.dirX, y: yank.dirY };
        const landingDist = ball.radius + target.radius + HOOK_PULL.frontGap;
        const anchorX = ball.x + frontDir.x * landingDist;
        const anchorY = ball.y + frontDir.y * landingDist;
        const distToAnchor = Math.hypot(anchorX - target.x, anchorY - target.y);
        const centerDist = Math.hypot(target.x - ball.x, target.y - ball.y);
        if (distToAnchor <= 0.24 || centerDist <= landingDist + 0.1) {
          settleYankedTarget(ball, target, frontDir);
          yank = null;
          syncVisualFx(ball);
        }
      }
    }
    if (isUltEffect(effect)) {
      if (ball.archetypeApplied) {
        ball.stunRemain = 0;
        ball.silenceRemain = 0;
      } else if (skillsBlocked(ball)) {
        finishUltThrust(ball);
        effect = null;
        aimingSlot = 0;
        syncVisualFx(ball);
        return [];
      }
    }
    if (effect?.kind === 'ultBack') {
      if (wallHit) {
        effect.remainDist = 0;
        ball.vx = 0;
        ball.vy = 0;
      } else {
        const stepTime = ball.archetypeApplied ? HOOK_ARCHETYPE_ULT_STEP_TIME : HOOK_ULT.stepTime;
        effect.remainDist -= (HOOK_ULT.stepDist / stepTime) * Math.max(0, dt);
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
      const shoveBranch = resolveTechBranch(techsOf(), 'hookShove');
      const dmg = applySkillDamage(touched, ball, HOOK_SHOVE.damage);
      if (dmg) {
        hits.push(dmg);
      }
      const pushSpd = HOOK_SHOVE.hitPush * (shoveBranch === 'b' ? HOOK_SHOVE_TECH.slamPushMul : 1);
      touched.vx = effect.dirX * pushSpd;
      touched.vy = effect.dirY * pushSpd;
      touched.allowOverCap = true;
      if (shoveBranch === 'b') {
        touched.waveSlamRemain = HOOK_SHOVE_TECH.slamWindow;
        touched.waveSlamSourceId = ball.id;
        touched.waveSlamDamage = HOOK_SHOVE_TECH.slamWallBonus;
        touched.waveSlamStun = HOOK_SHOVE_TECH.slamWallStun;
      }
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
      if (
        shoveBranch === 'a' &&
        !effect.shieldUsed &&
        isValidTechEnemy(ball, touched) &&
        ball.inPlay &&
        ball.hp > 0
      ) {
        grantHookShoveShield(ball);
        if (ball.archetypeApplied) {
          ball.hookShoveShieldHp = Math.max(ball.hookShoveShieldHp, 28);
          ball.hookShoveShieldRemain = Math.max(ball.hookShoveShieldRemain, 2.4);
          if (ball.team) {
            for (const ally of roster) {
              if (
                ally.inPlay &&
                ally.id !== ball.id &&
                ally.team === ball.team &&
                Math.hypot(ally.x - ball.x, ally.y - ball.y) <= 6.0
              ) {
                grantBonusShield(ally, 18, 2.4);
              }
            }
          }
        }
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
      triggerGearOnSkillMiss(ball, 3, HOOK_SHOVE.cd);
      effect = null;
      syncVisualFx(ball);
      return [];
    }
    effect.remainTime -= Math.max(0, dt);
    effect.remainDist -= effect.speed * Math.max(0, dt);
    if (effect.remainTime <= TIME_EPS || effect.remainDist <= EPS) {
      triggerGearOnSkillMiss(ball, 3, HOOK_SHOVE.cd);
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
      pendingHits = [];
      clearYank(lastRoster);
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
      lastBall = null;
      lastRoster = [];
      lastSample = null;
    },
    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getAimHint: (): AimHint | null => {
      if (aimingSlot === 0) {
        return null;
      }
      if (aimingSlot === 1 && lastBall && lastBall.inPlay) {
        const dir = lastSample
          ? aimDirOf(lastBall, lastSample)
          : (unitVec(lastBall.facingX, lastBall.facingY) ?? { x: 1, y: 0 });
        const picked = pickHookPull(lastBall, lastRoster, dir.x, dir.y);
        if (picked) {
          return {
            slot: 1,
            stage: 2,
            lockX: picked.target.x,
            lockY: picked.target.y,
          };
        }
      }
      return { slot: aimingSlot, stage: 1 };
    },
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
