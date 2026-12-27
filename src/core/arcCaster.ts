import { applyEchoMark, consumeAimBreak, grantBonusShield, skillsBlocked, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { HeroId } from '../heroes/heroIds';
import {
  ARC_GRAZE,
  ARC_MARK,
  ARC_PHASE,
  ARC_SIDESTEP,
  ARC_ULT,
  arcIsDisplace,
  arcSkillCd,
  arcWindup,
  behindEnemyPos,
} from '../heroes/arcKit';
import { RING_TRAP } from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { clearArcActiveFx, setArcActiveFx, spawnArcBurst, spawnPhaseEcho } from './arcSkillFx';
import { ARC_STEP_TECH } from './hookTech';
import { triggerGearOnSkillMiss } from './gearCombat';
import type { SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { applySkillDamage } from './skillHits';
import {
  pickEnemiesAround,
  pickFanEnemiesWithRadius,
  pickFanEnemyConeBody,
  pickNearestEnemy,
  unitVec,
} from './skillQuery';
import { setFacingFrom } from './skillStub';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import { clearArcBeacon, consumeArcBeacon, getArcBeacon, placeArcBeacon } from './tacticalMarkers';
import { resolveTechBranch } from './techIds';
import { flashEnemyTrapBlock, isInEnemyTrap } from './trapZones';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';
import { resolveArenaObstacles } from './wallBounce';

const TIME_EPS = 1e-7;

type SidestepMode = 'enemy' | 'beacon' | 'free';

type Effect =
  | {
      kind: 'windup';
      slot: SkillSlot;
      remain: number;
      aimX: number;
      aimY: number;
      targetId?: number;
      sidestepMode?: SidestepMode;
    }
  | {
      kind: 'ultChain';
      remainStrikes: number;
      nextIn: number;
      strikeIndex: number;
      hitIds: number[];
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

function pickSidestepEnemy(
  ball: BallBody,
  aimX: number,
  aimY: number,
  roster: readonly BallBody[],
): BallBody | null {
  const dir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
  const picked = pickFanEnemyConeBody(
    ball,
    roster,
    dir.x,
    dir.y,
    (ARC_SIDESTEP.fanDeg * Math.PI) / 360,
    ARC_SIDESTEP.range,
    false,
  );
  return picked?.target ?? null;
}

/** 闪弧施放：按下进瞄可无限持有；释放后才走前摇，再出效果。 */
export function createArcCaster(
  getTechs?: () => import('./techIds').CombatTechSnapshot,
): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let phaseRemain = 0;
  let phaseElapsed = 0;
  let freeEchoStepRemain = 0;
  let ownerId = -1;
  let pendingHits: CollisionHit[] = [];
  const phaseSlicedIds = new Set<number>();

  const bindOwner = (ball: BallBody): void => {
    ownerId = ball.id;
  };

  const startCd = (slot: SkillSlot): void => {
    cds[slot - 1] = arcSkillCd(slot);
  };

  const punishDisplace = (slot: SkillSlot, ball?: BallBody): void => {
    cds[slot - 1] = RING_TRAP.punishCd;
    aimingSlot = 0;
    effect = null;
    if (ownerId >= 0) {
      clearArcActiveFx(ownerId);
    }
    if (ball) {
      flashEnemyTrapBlock(ball);
    }
  };

  const blockedByTrap = (ball: BallBody, slot: SkillSlot): boolean => {
    return arcIsDisplace(slot) && isInEnemyTrap(ball);
  };

  const clearPhase = (ball?: BallBody): void => {
    phaseRemain = 0;
    phaseElapsed = 0;
    phaseSlicedIds.clear();
    if (ball) {
      ball.phaseRemain = 0;
    }
  };

  const applyArcEchoMark = (ball: BallBody, target: BallBody, duration: number): void => {
    const markBranch = resolveTechBranch(getTechs?.(), 'arcMark');
    applyEchoMark(target, duration, ball.id);
    if (markBranch === 'a') {
      target.vx *= 0.65;
      target.vy *= 0.65;
      target.echoMarkCdRefund = 3.0;
      target.echoMarkUltBonus = 15;
    } else if (markBranch === 'b') {
      target.echoMarkSplashRadius = 2.6;
      target.echoMarkSplashDamage = 18;
    }
  };

  const resolveSidestepEnemy = (ball: BallBody, target: BallBody): CollisionHit[] => {
    const stepBranch = resolveTechBranch(getTechs?.(), 'arcStep');
    const startX = ball.x;
    const startY = ball.y;
    const behind = behindEnemyPos(
      target.x,
      target.y,
      target.facingX,
      target.facingY,
      ball.radius,
      target.radius,
    );
    ball.x = behind.x;
    ball.y = behind.y;
    ball.facingX = behind.faceX;
    ball.facingY = behind.faceY;
    const speed = Math.hypot(ball.vx, ball.vy);
    const keep = Math.max(speed, ARC_SIDESTEP.minChaseSpeed);
    ball.vx = behind.faceX * keep;
    ball.vy = behind.faceY * keep;
    ball.allowOverCap = true;
    if (stepBranch === 'a') {
      ball.activeRamRemain = Math.max(
        ball.activeRamRemain,
        ARC_SIDESTEP.ramWindow + ARC_STEP_TECH.extraRamSec,
      );
      if (ball.archetypeApplied) {
        grantBonusShield(ball, 24, 1.5);
      }
    }
    if (stepBranch === 'b') {
      freeEchoStepRemain = ARC_STEP_TECH.freeEchoWindowSec;
    }
    resolveArenaObstacles(ball);
    const hit = applySkillDamage(
      target,
      ball,
      ARC_SIDESTEP.backstabDamage + (stepBranch === 'a' ? ARC_STEP_TECH.bonusBackstabDamage : 0),
    );
    spawnArcBurst({
      kind: 'sidestepBlink',
      ownerId: ball.id,
      x0: startX,
      y0: startY,
      x1: ball.x,
      y1: ball.y,
      faceX: behind.faceX,
      faceY: behind.faceY,
      remain: 0.42,
      life: 0.42,
    });
    return hit ? [hit] : [];
  };

  const resolveSidestepFree = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    destX?: number,
    destY?: number,
    minSpd: number = ARC_SIDESTEP.minChaseSpeed,
    ramSec = 0.35,
  ): void => {
    const startX = ball.x;
    const startY = ball.y;
    const dir = unitVec(aimX, aimY) ?? unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
    ball.x = destX ?? ball.x + dir.x * ARC_SIDESTEP.freeDashDist;
    ball.y = destY ?? ball.y + dir.y * ARC_SIDESTEP.freeDashDist;
    ball.facingX = dir.x;
    ball.facingY = dir.y;
    const keep = Math.max(Math.hypot(ball.vx, ball.vy), minSpd);
    ball.vx = dir.x * keep;
    ball.vy = dir.y * keep;
    ball.allowOverCap = true;
    ball.activeRamRemain = Math.max(ball.activeRamRemain, ramSec);
    resolveArenaObstacles(ball);
    spawnArcBurst({
      kind: 'sidestepBlink',
      ownerId: ball.id,
      x0: startX,
      y0: startY,
      x1: ball.x,
      y1: ball.y,
      faceX: dir.x,
      faceY: dir.y,
      remain: 0.42,
      life: 0.42,
    });
  };

  const resolveGraze = (ball: BallBody, roster: readonly BallBody[]): CollisionHit[] => {
    const grazeBranch = resolveTechBranch(getTechs?.(), 'arcGraze');
    ball.grazeRemain = Math.max(ball.grazeRemain, ARC_GRAZE.duration);
    ball.grazeExecBonus = grazeBranch === 'a' ? 14 : 0;
    ball.grazeExecHeal = grazeBranch === 'a' ? 14 : 0;
    ball.spearCdRemain = 0;
    // 静默武装淬毒枪刃：不再强行篡改速度与朝向，根治每 5.5s 被动抢方向盘的问题
    const hits: CollisionHit[] = [];
    if (grazeBranch === 'b') {
      for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, 3.2)) {
        const hit = applySkillDamage(target, ball, 18);
        if (hit) {
          hits.push(hit);
        }
        applyArcEchoMark(ball, target, 3.0);
        spawnArcBurst({
          kind: 'grazeSlash',
          ownerId: ball.id,
          x0: ball.x,
          y0: ball.y,
          x1: target.x,
          y1: target.y,
          remain: 0.34,
          life: 0.34,
        });
      }
    }
    spawnArcBurst({
      kind: 'grazeArm',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      remain: 0.32,
      life: 0.32,
    });
    return hits;
  };

  const resolveMark = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const markBranch = resolveTechBranch(getTechs?.(), 'arcMark');
    const dir = unitVec(aimX, aimY) ?? unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
    const picked =
      pickFanEnemyConeBody(ball, roster, dir.x, dir.y, Math.PI / 4, ARC_MARK.range, false) ??
      pickNearestEnemy(ball, roster, ARC_MARK.range);
    if (picked) {
      const hit = applySkillDamage(picked.target, ball, ARC_MARK.openDamage);
      applyArcEchoMark(ball, picked.target, ARC_MARK.duration);
      spawnArcBurst({
        kind: 'markCast',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: picked.target.x,
        y1: picked.target.y,
        remain: 0.38,
        life: 0.38,
      });
      return hit ? [hit] : [];
    }
    if (markBranch === 'b') {
      const beacon = placeArcBeacon(
        ball,
        ball.x + dir.x * ARC_MARK.beaconDist,
        ball.y + dir.y * ARC_MARK.beaconDist,
        markBranch,
      );
      cds[2] = Math.min(cds[2], ARC_MARK.beaconCd);
      spawnArcBurst({
        kind: 'markCast',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: beacon.x,
        y1: beacon.y,
        remain: 0.38,
        life: 0.38,
      });
      return [];
    }
    triggerGearOnSkillMiss(ball, 3, ARC_MARK.cd);
    spawnArcBurst({
      kind: 'markCast',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      x1: ball.x + dir.x * ARC_MARK.range,
      y1: ball.y + dir.y * ARC_MARK.range,
      remain: 0.24,
      life: 0.24,
    });
    return [];
  };

  const sweepPhaseSlash = (ball: BallBody, roster: readonly BallBody[]): CollisionHit[] => {
    if (phaseRemain <= 0) {
      return [];
    }
    const phaseBranch = resolveTechBranch(getTechs?.(), 'arcPhase');
    if (phaseBranch !== 'b') {
      return [];
    }
    const boostSpd = 9.2;
    const hits: CollisionHit[] = [];
    for (const other of roster) {
      if (!other.inPlay || other.id === ball.id || other.invincibleRemain > 0) {
        continue;
      }
      if (other.team && ball.team && other.team === ball.team) {
        continue;
      }
      if (phaseSlicedIds.has(other.id)) {
        continue;
      }
      const dist = Math.hypot(other.x - ball.x, other.y - ball.y);
      if (dist <= ball.radius + other.radius + 0.18) {
        phaseSlicedIds.add(other.id);
        const hit = applySkillDamage(other, ball, ARC_PHASE.passDamage);
        if (hit) {
          hits.push(hit);
        }
        phaseRemain += 0.45;
        cds[0] = Math.max(0, cds[0] - 2.0);
        const curSpd = Math.hypot(ball.vx, ball.vy);
        if (curSpd > 0.1 && curSpd < boostSpd) {
          const dir = unitVec(ball.vx, ball.vy) ?? unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
          ball.vx = dir.x * boostSpd;
          ball.vy = dir.y * boostSpd;
          ball.allowOverCap = true;
        }
        spawnArcBurst({
          kind: 'grazeSlash',
          ownerId: ball.id,
          x0: ball.x,
          y0: ball.y,
          x1: other.x,
          y1: other.y,
          remain: 0.34,
          life: 0.34,
        });
      }
    }
    return hits;
  };

  const finishPhaseExitSlash = (
    ball: BallBody,
    dir: { x: number; y: number },
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const phaseBranch = resolveTechBranch(getTechs?.(), 'arcPhase');
    if (phaseBranch !== 'a') {
      return [];
    }
    ball.spearCdRemain = 0;
    const hits: CollisionHit[] = [];
    const picked = pickFanEnemiesWithRadius(
      ball,
      roster,
      dir.x,
      dir.y,
      (130 * Math.PI) / 360,
      2.8,
      0.55,
      false,
    );
    for (const { target } of picked) {
      const hit = applySkillDamage(target, ball, 22);
      if (hit) {
        hits.push(hit);
      }
      spawnArcBurst({
        kind: 'grazeSlash',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: target.x,
        y1: target.y,
        remain: 0.36,
        life: 0.36,
      });
    }
    return hits;
  };

  const startPhase = (ball: BallBody, roster: readonly BallBody[]): CollisionHit[] => {
    phaseRemain = ARC_PHASE.duration;
    phaseElapsed = 0;
    phaseSlicedIds.clear();
    ball.phaseRemain = phaseRemain;
    const dir = unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
    spawnPhaseEcho(ball.id, ball.x, ball.y, dir.x, dir.y);
    return sweepPhaseSlash(ball, roster);
  };

  const resolveUltStrike = (
    ball: BallBody,
    roster: readonly BallBody[],
    strikeIndex: number,
    hitIds: number[],
    isFinal: boolean,
  ): CollisionHit[] => {
    const around = pickEnemiesAround(ball, roster, ball.x, ball.y, ARC_ULT.range);
    if (around.length === 0) {
      return [];
    }
    const fresh = around.find((item) => !hitIds.includes(item.target.id));
    const chosen = (fresh ?? around[0]).target;
    hitIds.push(chosen.id);

    const startX = ball.x;
    const startY = ball.y;
    const behind = behindEnemyPos(
      chosen.x,
      chosen.y,
      chosen.facingX,
      chosen.facingY,
      ball.radius,
      chosen.radius,
    );
    ball.x = behind.x;
    ball.y = behind.y;
    ball.facingX = behind.faceX;
    ball.facingY = behind.faceY;
    const spd = Math.max(6.2, Math.hypot(ball.vx, ball.vy));
    ball.vx = behind.faceX * spd;
    ball.vy = behind.faceY * spd;
    ball.phaseRemain = Math.max(ball.phaseRemain, ARC_ULT.interval + 0.08);
    resolveArenaObstacles(ball);

    const hits: CollisionHit[] = [];
    const main = applySkillDamage(chosen, ball, ARC_ULT.damage, { noUltCredit: true });
    if (main) {
      hits.push(main);
    }
    if (isFinal) {
      if (chosen.echoMarkRemain > 0) {
        chosen.echoMarkRemain = 0;
        const det = applySkillDamage(chosen, ball, ARC_ULT.echoBonus, { noUltCredit: true });
        if (det) {
          hits.push(det);
        }
        spawnArcBurst({
          kind: 'echoDetonate',
          ownerId: ball.id,
          x: chosen.x,
          y: chosen.y,
          dirX: behind.faceX,
          dirY: behind.faceY,
          remain: 0.48,
          life: 0.48,
        });
      } else {
        applyArcEchoMark(ball, chosen, 4);
      }
    }
    spawnArcBurst({
      kind: 'ultBolt',
      ownerId: ball.id,
      x0: startX,
      y0: startY,
      x1: chosen.x,
      y1: chosen.y,
      strikeIndex,
      remain: 0.46,
      life: 0.46,
    });
    return hits;
  };

  const finishWindup = (
    ball: BallBody,
    slot: SkillSlot,
    aimX: number,
    aimY: number,
    targetId: number | undefined,
    sidestepMode: SidestepMode | undefined,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
      return [];
    }
    if (slot === 1) {
      const stepBranch = resolveTechBranch(getTechs?.(), 'arcStep');
      if (sidestepMode === 'beacon') {
        const beacon = consumeArcBeacon(ball.id);
        if (beacon) {
          resolveSidestepFree(ball, aimX, aimY, beacon.x, beacon.y, 7.2, stepBranch === 'a' ? ARC_SIDESTEP.ramWindow : 0);
          if (stepBranch === 'b') {
            freeEchoStepRemain = ARC_STEP_TECH.freeEchoWindowSec;
          }
          return [];
        }
        if (stepBranch === 'b') {
          resolveSidestepFree(ball, aimX, aimY);
        }
        return [];
      }
      if (sidestepMode === 'enemy') {
        const locked = targetId != null ? roster.find((item) => item.id === targetId) : undefined;
        const target =
          locked && locked.inPlay && locked.invincibleRemain <= 0
            ? locked
            : pickSidestepEnemy(ball, aimX, aimY, roster);
        if (target) {
          return resolveSidestepEnemy(ball, target);
        }
      }
      if (stepBranch === 'b') {
        resolveSidestepFree(ball, aimX, aimY);
      } else {
        triggerGearOnSkillMiss(ball, 1, ARC_SIDESTEP.cd);
      }
      return [];
    }
    if (slot === 2) {
      return resolveGraze(ball, roster);
    }
    if (slot === 3) {
      return resolveMark(ball, aimX, aimY, roster);
    }
    if (slot === 5) {
      const hitIds: number[] = [];
      const firstHits = resolveUltStrike(ball, roster, 1, hitIds, ARC_ULT.strikes <= 1);
      if (ARC_ULT.strikes > 1) {
        effect = {
          kind: 'ultChain',
          remainStrikes: ARC_ULT.strikes - 1,
          nextIn: ARC_ULT.interval,
          strikeIndex: 1,
          hitIds,
        };
      }
      return firstHits;
    }
    return startPhase(ball, roster);
  };

  const tryRelease = (ball: BallBody, sample: ActionSample, roster: readonly BallBody[]): void => {
    if (aimingSlot === 0 || effect || skillsBlocked(ball) || phaseRemain > 0) {
      return;
    }
    const slot = aimingSlot;
    if (convoyBlocksSkillRelease(ball, slot)) {
      aimingSlot = 0;
      return;
    }
    const usingFreeEcho = slot === 1 && cds[0] > 0 && freeEchoStepRemain > 0;
    if (slot === 5) {
      if (!canSpendUlt(ball, ARC_ULT.energyCost)) {
        aimingSlot = 0;
        return;
      }
    } else if (cds[slot - 1] > 0 && !usingFreeEcho) {
      return;
    }
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
      return;
    }
    const aim = aimOf(ball, sample);
    if (!setFacingFrom(ball, aim.x, aim.y)) {
      return;
    }
    if (usingFreeEcho) {
      freeEchoStepRemain = 0;
      aimingSlot = 0;
      resolveSidestepFree(ball, ball.facingX, ball.facingY);
      return;
    }
    let targetId: number | undefined;
    let sidestepMode: SidestepMode | undefined;
    if (slot === 1) {
      const stepBranch = resolveTechBranch(getTechs?.(), 'arcStep');
      const target = pickSidestepEnemy(ball, ball.facingX, ball.facingY, roster);
      if (target) {
        targetId = target.id;
        sidestepMode = 'enemy';
      } else {
        const beacon = getArcBeacon(ball.id);
        if (beacon && Math.hypot(beacon.x - ball.x, beacon.y - ball.y) <= ARC_SIDESTEP.beaconBlinkRange) {
          sidestepMode = 'beacon';
        } else if (stepBranch === 'b') {
          sidestepMode = 'free';
        } else {
          // 基础侧闪需锁敌（无敌踏步已下沉至流派B）
          cds[0] = 2.5;
          aimingSlot = 0;
          triggerGearOnSkillMiss(ball, 1, ARC_SIDESTEP.cd);
          return;
        }
      }
    }
    if (slot === 5) {
      if (!spendUltEnergy(ball, ARC_ULT.energyCost)) {
        aimingSlot = 0;
        return;
      }
    } else if (slot === 1) {
      cds[0] =
        sidestepMode === 'enemy'
          ? ARC_SIDESTEP.cd
          : sidestepMode === 'beacon'
            ? ARC_SIDESTEP.beaconBlinkCd
            : ARC_SIDESTEP.freeDashCd;
    } else {
      startCd(slot);
    }
    aimingSlot = 0;
    const delay = arcWindup(slot);
    if (delay <= 0) {
      pendingHits.push(...finishWindup(ball, slot, ball.facingX, ball.facingY, targetId, sidestepMode, roster));
      return;
    }
    effect = {
      kind: 'windup',
      slot,
      remain: delay,
      aimX: ball.facingX,
      aimY: ball.facingY,
      targetId,
      sidestepMode,
    };
    setArcActiveFx(ball.id, {
      kind: 'windup',
      ballId: ball.id,
      team: ball.team,
      slot,
      remain: delay,
      total: delay,
      aimX: ball.facingX,
      aimY: ball.facingY,
      targetId,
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
        sample.skillPress === 4 &&
        phaseRemain > 0 &&
        phaseElapsed >= ARC_PHASE.minHoldTime &&
        !effect
      ) {
        const aim = aimOf(ball, sample);
        setFacingFrom(ball, aim.x, aim.y);
        clearPhase(ball);
        const dir = sample.hasAim
          ? (unitVec(sample.aimX, sample.aimY) ?? { x: ball.facingX, y: ball.facingY })
          : (unitVec(ball.vx, ball.vy) ?? { x: ball.facingX, y: ball.facingY });
        const spd = Math.max(Math.hypot(ball.vx, ball.vy), ARC_PHASE.minSpeed);
        ball.vx = dir.x * spd;
        ball.vy = dir.y * spd;
        ball.facingX = dir.x;
        ball.facingY = dir.y;
        if (resolveTechBranch(getTechs?.(), 'arcPhase') === 'a') {
          ball.activeRamRemain = Math.max(ball.activeRamRemain, ARC_PHASE.ramWindow);
        }
        pendingHits.push(...finishPhaseExitSlash(ball, dir, roster));
        spawnArcBurst({
          kind: 'phaseExitRam',
          ownerId: ball.id,
          x: ball.x,
          y: ball.y,
          dirX: dir.x,
          dirY: dir.y,
          remain: 0.36,
          life: 0.36,
        });
        return;
      } else {
        const ready =
          sample.skillPress === 5
            ? canSpendUlt(ball, ARC_ULT.energyCost)
            : cds[sample.skillPress - 1] <= 0 ||
              (sample.skillPress === 1 && freeEchoStepRemain > 0);
        if (ready && !effect && phaseRemain <= 0) {
          aimingSlot = sample.skillPress;
        }
      }
    }
    if (sample.confirmRelease && aimingSlot !== 0) {
      tryRelease(ball, sample, roster);
    }
  };

  const tickPhase = (ball: BallBody, dt: number, roster: readonly BallBody[]): CollisionHit[] => {
    if (phaseRemain <= 0) {
      if (effect?.kind !== 'ultChain') {
        ball.phaseRemain = 0;
      }
      return [];
    }
    const slashHits = sweepPhaseSlash(ball, roster);
    phaseRemain -= dt;
    phaseElapsed += dt;
    if (phaseRemain <= TIME_EPS) {
      clearPhase(ball);
      const dir = unitVec(ball.vx, ball.vy) ?? { x: ball.facingX, y: ball.facingY };
      slashHits.push(...finishPhaseExitSlash(ball, dir, roster));
      const speed = Math.hypot(ball.vx, ball.vy);
      if (resolveTechBranch(getTechs?.(), 'arcPhase') === 'a' && speed + 1e-9 >= ARC_PHASE.minSpeed) {
        ball.activeRamRemain = Math.max(ball.activeRamRemain, ARC_PHASE.ramWindow);
        spawnArcBurst({
          kind: 'phaseExitRam',
          ownerId: ball.id,
          x: ball.x,
          y: ball.y,
          dirX: dir.x,
          dirY: dir.y,
          remain: 0.36,
          life: 0.36,
        });
      }
      return slashHits;
    }
    ball.phaseRemain = phaseRemain;
    return slashHits;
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
    if (freeEchoStepRemain > 0) {
      freeEchoStepRemain = Math.max(0, freeEchoStepRemain - step);
    }
    ball.frictionMul = 1;
    ball.suppressCombat = false;

    if (!ball.inPlay) {
      aimingSlot = 0;
      effect = null;
      pendingHits = [];
      freeEchoStepRemain = 0;
      clearArcActiveFx(ball.id);
      clearPhase(ball);
      return [];
    }

    const hits: CollisionHit[] = pendingHits;
    pendingHits = [];
    if (effect?.kind === 'windup') {
      effect.remain -= step;
      if (effect.remain <= TIME_EPS) {
        const { slot, aimX, aimY, targetId, sidestepMode } = effect;
        effect = null;
        clearArcActiveFx(ball.id);
        hits.push(...finishWindup(ball, slot, aimX, aimY, targetId, sidestepMode, roster));
      } else {
        setArcActiveFx(ball.id, {
          kind: 'windup',
          ballId: ball.id,
          team: ball.team,
          slot: effect.slot,
          remain: effect.remain,
          total: arcWindup(effect.slot),
          aimX: effect.aimX,
          aimY: effect.aimY,
          targetId: effect.targetId,
        });
      }
    } else if (effect?.kind === 'ultChain') {
      effect.nextIn -= step;
      while (effect?.kind === 'ultChain' && effect.nextIn <= TIME_EPS) {
        effect.strikeIndex += 1;
        effect.remainStrikes -= 1;
        const isFinal = effect.remainStrikes <= 0;
        hits.push(...resolveUltStrike(ball, roster, effect.strikeIndex, effect.hitIds, isFinal));
        if (isFinal) {
          effect = null;
          ball.activeRamRemain = Math.max(ball.activeRamRemain, 0.25);
          break;
        }
        effect.nextIn += ARC_ULT.interval;
      }
    }

    hits.push(...tickPhase(ball, step, roster));
    if (phaseRemain > 0 || effect?.kind === 'ultChain') {
      ball.frictionMul = 0;
    }
    return hits;
  };

  const afterPhysics = (ball: BallBody, _dt?: number, roster: readonly BallBody[] = []): CollisionHit[] => {
    bindOwner(ball);
    if (!ball.inPlay) {
      effect = null;
      clearArcActiveFx(ball.id);
      clearPhase(ball);
      return [];
    }
    if (phaseRemain > 0) {
      ball.phaseRemain = phaseRemain;
      return sweepPhaseSlash(ball, roster);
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
      phaseRemain = 0;
      phaseElapsed = 0;
      freeEchoStepRemain = 0;
      phaseSlicedIds.clear();
      if (ownerId >= 0) {
        clearArcActiveFx(ownerId);
        clearArcBeacon(ownerId);
      }
    },
    getAimingSlot: () => aimingSlot,
    getCds: () => [freeEchoStepRemain > 0 ? 0 : cds[0], cds[1], cds[2], cds[3]],
    getWindup: (): WindupInfo | null =>
      effect?.kind === 'windup' ? { slot: effect.slot, remain: effect.remain } : null,
    isHardBusy: () => !!effect || phaseRemain > 0,
    isDisplacing: () =>
      phaseRemain > 0 ||
      effect?.kind === 'ultChain' ||
      (effect?.kind === 'windup' && effect.slot === 1),
    capSkillCd(slot, maxRemain) {
      if (cds[slot - 1] > maxRemain) {
        cds[slot - 1] = Math.max(0, maxRemain);
      }
    },
    getHero: (): HeroId => 'arc',
  };
}
