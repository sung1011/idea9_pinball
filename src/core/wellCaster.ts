import { arenaHeight, arenaWidth } from './arenaBounds';
import {
  applyPin,
  consumeAimBreak,
  grantBonusShield,
  openActiveRam,
  skillsBlocked,
  type BallBody,
} from './ballBody';
import { LEFT_PILLAR, RIGHT_PILLAR } from './constants';
import { triggerGearOnSkillMiss } from './gearCombat';
import { clearBoomFlashes, spawnBoomFlash, tickBoomFlashes } from './boomFlashes';
import type { CollisionHit } from './collisionDamage';
import type { HeroId } from '../heroes/heroIds';
import { RING_TRAP } from '../heroes/ringKit';
import {
  WELL_BLAST,
  WELL_REEL,
  WELL_STAKE,
  WELL_SWAP,
  WELL_ULT,
  lightPullToward,
  wellIsDisplace,
  wellPoint,
  wellSkillCd,
  wellWindup,
} from '../heroes/wellKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { applyHardCc } from './hardCc';
import { WELL_BLAST_TECH } from './hookTech';
import { tryHookPoloBall } from './poloBall';
import type { AimHint, SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { applySkillDamage } from './skillHits';
import {
  pickEnemiesAround,
  pickEnemiesOnLine,
  pickFanEnemiesWithRadius,
  pickNearestEnemy,
  unitVec,
} from './skillQuery';
import { setFacingFrom } from './skillStub';
import { clearStake, getStake, placeStake, setStake, tickStake } from './ropeStakes';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import { resolveTechBranch } from './techIds';
import { flashEnemyTrapBlock, isInEnemyTrap } from './trapZones';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';
import { arenaPillarsEnabled, resolveArenaObstacles } from './wallBounce';
import { clearWellActiveFx, setWellActiveFx, spawnWellBurst } from './wellSkillFx';

const TIME_EPS = 1e-7;
const STAKE_SWAP_TARGET_ID = -2;

type Effect =
  | {
      kind: 'windup';
      slot: SkillSlot;
      remain: number;
      aimX: number;
      aimY: number;
      markX: number;
      markY: number;
      targetId: number;
    }
  | {
      kind: 'blast';
      nextIn: number;
      index: number;
      stakeX: number | null;
      stakeY: number | null;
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

/** 井绳施放：按下进瞄可无限持有；索爆单段即放范围炸；释放后才走前摇；全槽位无桩/无敌皆有战术回馈。 */
export function createWellCaster(
  getTechs?: () => import('./techIds').CombatTechSnapshot,
): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let ownerId = -1;
  let now = 0;
  let pendingHits: CollisionHit[] = [];
  let reelDashStunRemain = 0;

  const bindOwner = (ball: BallBody): void => {
    ownerId = ball.id;
  };

  const syncActiveFx = (ball: BallBody): void => {
    if (effect?.kind === 'windup') {
      setWellActiveFx(ball.id, {
        kind: 'windup',
        ballId: ball.id,
        team: ball.team,
        slot: effect.slot,
        remain: effect.remain,
        total: wellWindup(effect.slot),
        markX: effect.markX,
        markY: effect.markY,
        targetId: effect.targetId,
      });
    } else {
      clearWellActiveFx(ball.id);
    }
  };

  const startCd = (slot: SkillSlot): void => {
    cds[slot - 1] = wellSkillCd(slot);
  };

  const punishDisplace = (ball: BallBody, slot: SkillSlot): void => {
    flashEnemyTrapBlock(ball);
    cds[slot - 1] = RING_TRAP.punishCd;
    aimingSlot = 0;
    effect = null;
    clearWellActiveFx(ball.id);
  };

  const blockedByTrap = (ball: BallBody, slot: SkillSlot): boolean => {
    return wellIsDisplace(slot) && isInEnemyTrap(ball);
  };

  const finishBlast = (): void => {
    effect = null;
  };

  const resolveBlastPulse = (
    ball: BallBody,
    roster: readonly BallBody[],
    stakeX: number | null,
    stakeY: number | null,
    pulseIndex: number,
  ): CollisionHit[] => {
    const blastBranch = resolveTechBranch(getTechs?.(), 'wellBlast');
    const passiveMul = ball.archetypeApplied ? 0.72 : 1;
    const basePulseDmg =
      (WELL_BLAST.damage + (blastBranch === 'a' ? WELL_BLAST_TECH.bonusPulseDamage : 0)) *
      passiveMul;
    const isFinale = pulseIndex === WELL_BLAST.pulses;
    const radius =
      WELL_BLAST.radius + (blastBranch === 'b' && isFinale ? WELL_BLAST_TECH.finaleExtraRadius : 0);
    const hits: CollisionHit[] = [];
    const victims: Array<{ x: number; y: number }> = [];
    const hitCounts = new Map<number, number>();
    const applyAt = (x: number, y: number): void => {
      spawnBoomFlash(ball.id, x, y, radius);
      for (const item of pickEnemiesAround(ball, roster, x, y, radius)) {
        const prev = hitCounts.get(item.target.id) ?? 0;
        hitCounts.set(item.target.id, prev + 1);
        const amount = prev === 0 ? basePulseDmg : basePulseDmg * WELL_BLAST.overlapMul;
        const dmg = applySkillDamage(item.target, ball, amount);
        if (dmg) {
          hits.push(dmg);
        }
        if (blastBranch === 'b' && prev === 0) {
          if (pulseIndex <= 2 && !item.target.pinLocked && item.target.pveRole !== 'boss') {
            lightPullToward(item.target, x, y, WELL_BLAST_TECH.pullDist);
            resolveArenaObstacles(item.target);
          } else if (isFinale && item.target.invincibleRemain <= 0) {
            item.target.stunRemain = Math.max(item.target.stunRemain, WELL_BLAST_TECH.finaleStun);
          }
        }
        victims.push({ x: item.target.x, y: item.target.y });
      }
    };
    applyAt(ball.x, ball.y);
    if (stakeX !== null && stakeY !== null) {
      applyAt(stakeX, stakeY);
    }
    spawnWellBurst({
      kind: 'blastPulse',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      stakeX,
      stakeY,
      radius,
      pulseIndex,
      victims,
      remain: 0.34,
      life: 0.34,
    });
    return hits;
  };

  const startBlast = (ball: BallBody, roster: readonly BallBody[]): CollisionHit[] => {
    const stake = getStake(ball.id);
    const stakeX = stake ? stake.x : null;
    const stakeY = stake ? stake.y : null;
    const hits = resolveBlastPulse(ball, roster, stakeX, stakeY, 1);
    if (WELL_BLAST.pulses <= 1) {
      finishBlast();
      return hits;
    }
    effect = {
      kind: 'blast',
      nextIn: WELL_BLAST.interval,
      index: 1,
      stakeX,
      stakeY,
    };
    return hits;
  };

  const commitCast = (
    ball: BallBody,
    slot: SkillSlot,
    sample: ActionSample,
    roster: readonly BallBody[],
    targetId: number,
    markX: number,
    markY: number,
    cdOverride?: number,
  ): void => {
    const aim = aimOf(ball, sample);
    const isPassiveCast = slot === 1 && Boolean(ball.archetypeApplied);
    if (!isPassiveCast && !setFacingFrom(ball, aim.x, aim.y)) {
      return;
    }
    if (cdOverride !== undefined) {
      cds[slot - 1] = cdOverride;
    } else {
      startCd(slot);
    }
    aimingSlot = 0;
    const delay = isPassiveCast ? 0 : wellWindup(slot);
    if (delay <= 0) {
      pendingHits.push(
        ...finishWindup(
          ball,
          slot,
          isPassiveCast ? aim.x : ball.facingX,
          isPassiveCast ? aim.y : ball.facingY,
          markX,
          markY,
          targetId,
          roster,
        ),
      );
      return;
    }
    effect = {
      kind: 'windup',
      slot,
      remain: delay,
      aimX: ball.facingX,
      aimY: ball.facingY,
      markX,
      markY,
      targetId,
    };
    syncActiveFx(ball);
  };

  const emitSwapDualBlast = (
    ball: BallBody,
    roster: readonly BallBody[],
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): CollisionHit[] => {
    const hits: CollisionHit[] = [];
    const dualDmg = ball.archetypeApplied ? 10 : 16;
    for (const [cx, cy] of [
      [ax, ay],
      [bx, by],
    ] as const) {
      spawnBoomFlash(ball.id, cx, cy, 2.6);
      for (const { target } of pickEnemiesAround(ball, roster, cx, cy, 2.6)) {
        const h = applySkillDamage(target, ball, dualDmg);
        if (h) {
          hits.push(h);
        }
      }
    }
    return hits;
  };

  const resolveSwap = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    targetId: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const swapBranch = resolveTechBranch(getTechs?.(), 'wellSwap');
    if (targetId === STAKE_SWAP_TARGET_ID) {
      const stake = getStake(ball.id);
      if (!stake) {
        return [];
      }
      const ax = ball.x;
      const ay = ball.y;
      const bx = stake.x;
      const by = stake.y;
      ball.x = bx;
      ball.y = by;
      setStake({
        ownerId: stake.ownerId,
        ownerTeam: stake.ownerTeam,
        x: ax,
        y: ay,
        radius: stake.radius,
        remain: Math.max(stake.remain, 2.5),
        branch: stake.branch,
        allyRefundIcd: stake.allyRefundIcd,
        enemyHitIcds: stake.enemyHitIcds,
      });
      const dir = unitVec(aimX, aimY) ?? unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
      const spd = Math.max(Math.hypot(ball.vx, ball.vy), WELL_SWAP.stakeSwapSpeed);
      ball.vx = dir.x * spd;
      ball.vy = dir.y * spd;
      ball.facingX = dir.x;
      ball.facingY = dir.y;
      ball.allowOverCap = true;
      openActiveRam(ball);
      resolveArenaObstacles(ball);
      const hits: CollisionHit[] = [];
      for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, WELL_SWAP.stakeSwapRadius)) {
        const dmg = applySkillDamage(target, ball, WELL_SWAP.stakeSwapDamage);
        if (dmg) {
          hits.push(dmg);
        }
      }
      if (swapBranch === 'a') {
        hits.push(...emitSwapDualBlast(ball, roster, ax, ay, bx, by));
      }
      spawnWellBurst({
        kind: 'swapLasso',
        ownerId: ball.id,
        x0: ax,
        y0: ay,
        x1: bx,
        y1: by,
        remain: 0.46,
        life: 0.46,
      });
      return hits;
    }

    const target = roster.find((other) => other.id === targetId && other.inPlay) ?? null;
    if (!target) {
      return [];
    }
    const hits: CollisionHit[] = [];
    const dmg = applySkillDamage(target, ball, WELL_SWAP.damage);
    if (dmg) {
      hits.push(dmg);
    }
    const ax = ball.x;
    const ay = ball.y;
    const bx = target.x;
    const by = target.y;
    const avx = ball.vx;
    const avy = ball.vy;
    ball.x = bx;
    ball.y = by;
    target.x = ax;
    target.y = ay;
    ball.vx = target.vx * WELL_SWAP.speedKeep;
    ball.vy = target.vy * WELL_SWAP.speedKeep;
    target.vx = avx * WELL_SWAP.speedKeep;
    target.vy = avy * WELL_SWAP.speedKeep;
    ball.allowOverCap = true;
    target.allowOverCap = true;
    if (swapBranch === 'a') {
      openActiveRam(ball);
    }
    resolveArenaObstacles(ball);
    resolveArenaObstacles(target);
    if (ball.pinRemain > 0) {
      ball.pinX = ball.x;
      ball.pinY = ball.y;
    }
    if (target.pinRemain > 0) {
      target.pinX = target.x;
      target.pinY = target.y;
    }
    if (swapBranch === 'a') {
      hits.push(...emitSwapDualBlast(ball, roster, ax, ay, bx, by));
    } else if (swapBranch === 'b') {
      grantBonusShield(ball, 22, 2.0);
      if (target.invincibleRemain <= 0 && target.pveRole !== 'boss') {
        target.vx = 0;
        target.vy = 0;
        applyPin(target, 0.7, undefined, true);
      }
    }
    spawnWellBurst({
      kind: 'swapLasso',
      ownerId: ball.id,
      x0: ax,
      y0: ay,
      x1: bx,
      y1: by,
      remain: 0.46,
      life: 0.46,
    });
    return hits;
  };

  const resolveStake = (
    ball: BallBody,
    markX: number,
    markY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const stakeBranch = resolveTechBranch(getTechs?.(), 'wellStake');
    placeStake(ball, markX, markY, stakeBranch ?? undefined);
    const hits: CollisionHit[] = [];
    // 基础索桩仅做纯粹立桩阻挡；流派 A「烈火共振桩」解锁落桩砸地爆炸推开
    if (stakeBranch === 'a') {
      const slamDmg = ball.archetypeApplied ? 20 : 28;
      for (const { target, dist } of pickEnemiesAround(ball, roster, markX, markY, 2.7)) {
        const dmg = applySkillDamage(target, ball, slamDmg);
        if (dmg) {
          hits.push(dmg);
        }
        const nx = dist > 1e-6 ? (target.x - markX) / dist : 1;
        const ny = dist > 1e-6 ? (target.y - markY) / dist : 0;
        target.vx += nx * WELL_STAKE.slamPush;
        target.vy += ny * WELL_STAKE.slamPush;
        target.allowOverCap = true;
      }
    }
    spawnWellBurst({
      kind: 'stakeSlam',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      x1: markX,
      y1: markY,
      remain: 0.4,
      life: 0.4,
    });
    return hits;
  };

  const resolveReel = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const reelBranch = resolveTechBranch(getTechs?.(), 'wellReel');
    const stake = getStake(ball.id);
    const halfWidth = WELL_REEL.width / 2 + WELL_REEL.bodyPad;
    if (stake) {
      const hits: CollisionHit[] = [];
      const picked = pickEnemiesOnLine(
        ball,
        roster,
        ball.x,
        ball.y,
        stake.x,
        stake.y,
        halfWidth,
      );
      if (picked.length > 0) {
        cds[3] = WELL_REEL.cd;
        const victims: Array<{ x: number; y: number }> = [];
        for (const item of picked) {
          const dmg = applySkillDamage(item.target, ball, WELL_REEL.damage);
          if (dmg) {
            hits.push(dmg);
          }
          const scaled = applyHardCc(item.target, WELL_REEL.duration, now);
          item.target.vx = 0;
          item.target.vy = 0;
          applyPin(item.target, scaled, undefined, true);
          victims.push({ x: item.target.x, y: item.target.y });
        }
        if (reelBranch === 'a') {
          const reelBlastDmg = ball.archetypeApplied ? 12 : 18;
          spawnBoomFlash(ball.id, stake.x, stake.y, 2.8);
          for (const { target } of pickEnemiesAround(ball, roster, stake.x, stake.y, 2.8)) {
            const blast = applySkillDamage(target, ball, reelBlastDmg);
            if (blast) {
              hits.push(blast);
            }
          }
        }
        spawnWellBurst({
          kind: 'reelSnap',
          ownerId: ball.id,
          x0: ball.x,
          y0: ball.y,
          x1: stake.x,
          y1: stake.y,
          halfWidth,
          victims,
          remain: 0.42,
          life: 0.42,
        });
        return hits;
      }

      if (reelBranch === 'a' || reelBranch === 'b') {
        if (isInEnemyTrap(ball)) {
          punishDisplace(ball, 4);
          return [];
        }
        const dir = unitVec(stake.x - ball.x, stake.y - ball.y) ?? { x: aimX, y: aimY };
        ball.facingX = dir.x;
        ball.facingY = dir.y;
        ball.vx = dir.x * WELL_REEL.dashToStakeSpeed;
        ball.vy = dir.y * WELL_REEL.dashToStakeSpeed;
        ball.allowOverCap = true;
        openActiveRam(ball);
        if (reelBranch === 'b') {
          reelDashStunRemain = 0.65;
        }
        cds[3] = WELL_REEL.dashToStakeCd;
        spawnWellBurst({
          kind: 'reelSnap',
          ownerId: ball.id,
          x0: ball.x,
          y0: ball.y,
          x1: stake.x,
          y1: stake.y,
          halfWidth,
          victims: [],
          remain: 0.36,
          life: 0.36,
        });
        return [];
      }

      // 基础态线上无敌：纯挥空落空（顺索突进已下沉至流派）
      triggerGearOnSkillMiss(ball, 4, WELL_REEL.cd);
      spawnWellBurst({
        kind: 'reelSnap',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: stake.x,
        y1: stake.y,
        halfWidth,
        victims: [],
        remain: 0.24,
        life: 0.24,
      });
      return [];
    }

    const dir = unitVec(aimX, aimY) ?? unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
    if (reelBranch !== 'b') {
      // 基础态无桩不能放回索（无桩猎马套索已下沉至流派B）
      if (tryHookPoloBall(ball, dir.x, dir.y, WELL_REEL.whipRange)) {
        cds[3] = WELL_REEL.whipCd;
        return [];
      }
      cds[3] = WELL_REEL.failCd;
      triggerGearOnSkillMiss(ball, 4, WELL_REEL.cd);
      spawnWellBurst({
        kind: 'reelSnap',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: ball.x + dir.x * 2.5,
        y1: ball.y + dir.y * 2.5,
        halfWidth,
        victims: [],
        remain: 0.22,
        life: 0.22,
      });
      return [];
    }

    const whipRange = WELL_REEL.whipRange + 1.8;
    const pullDist = 2.6;
    const whipTargets = pickFanEnemiesWithRadius(
      ball,
      roster,
      dir.x,
      dir.y,
      (WELL_REEL.whipFanDeg * Math.PI) / 360,
      whipRange,
      0.5,
      false,
    );
    if (whipTargets.length > 0) {
      cds[3] = WELL_REEL.whipCd;
      const hits: CollisionHit[] = [];
      const victims: Array<{ x: number; y: number }> = [];
      for (const { target } of whipTargets) {
        const dmg = applySkillDamage(target, ball, WELL_REEL.whipDamage);
        if (dmg) {
          hits.push(dmg);
        }
        lightPullToward(target, ball.x, ball.y, pullDist);
        target.gallopCharge = 0;
        resolveArenaObstacles(target);
        if (target.invincibleRemain <= 0) {
          target.vx = 0;
          target.vy = 0;
          applyPin(target, 0.9, undefined, true);
        }
        victims.push({ x: target.x, y: target.y });
      }
      const tip = whipTargets[0].target;
      spawnWellBurst({
        kind: 'reelSnap',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: tip.x,
        y1: tip.y,
        halfWidth,
        victims,
        remain: 0.38,
        life: 0.38,
      });
      return hits;
    }

    if (tryHookPoloBall(ball, dir.x, dir.y, whipRange)) {
      cds[3] = WELL_REEL.whipCd;
      spawnWellBurst({
        kind: 'reelSnap',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: ball.x + dir.x * whipRange,
        y1: ball.y + dir.y * whipRange,
        halfWidth,
        victims: [],
        remain: 0.32,
        life: 0.32,
      });
      return [];
    }

    cds[3] = WELL_REEL.failCd;
    triggerGearOnSkillMiss(ball, 4, WELL_REEL.cd);
    spawnWellBurst({
      kind: 'reelSnap',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      x1: ball.x + dir.x * (whipRange * 0.75),
      y1: ball.y + dir.y * (whipRange * 0.75),
      halfWidth,
      victims: [],
      remain: 0.24,
      life: 0.24,
    });
    return [];
  };

  type SpiderStrand = {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
  let activeUltNet: {
    x: number;
    y: number;
    remain: number;
    strands: SpiderStrand[];
    hitIcds: Map<number, number>;
  } | null = null;

  const buildSpiderStrands = (ball: BallBody, mx: number, my: number): SpiderStrand[] => {
    const w = arenaWidth();
    const h = arenaHeight();
    const clampPt = (x: number, y: number) => ({
      x: Math.max(0.5, Math.min(w - 0.5, x)),
      y: Math.max(0.5, Math.min(h - 0.5, y)),
    });
    const anchors: Array<{ x: number; y: number }> = [];
    // 1) 若启用场地矮柱且在 8.5 格内，优先锚定到矮柱形成天然封路蛛网
    if (arenaPillarsEnabled()) {
      for (const p of [LEFT_PILLAR, RIGHT_PILLAR]) {
        if (Math.hypot(p.x - mx, p.y - my) <= 8.5 && Math.hypot(p.x - mx, p.y - my) >= 1.4) {
          anchors.push({ x: p.x, y: p.y });
        }
      }
    }
    // 2) 向施法者方向锚定一根线
    const toSelf = unitVec(ball.x - mx, ball.y - my);
    if (toSelf) {
      anchors.push(clampPt(mx + toSelf.x * 6.2, my + toSelf.y * 6.2));
    }
    // 3) 补齐至 5 道对称放射蛛网线（半径 6.2 格锁死通道，完全区别于磁环的圆形吸拉井）
    const baseAngle = toSelf ? Math.atan2(toSelf.y, toSelf.x) : 0;
    const needed = 5;
    for (let i = 0; anchors.length < needed && i < 8; i += 1) {
      const ang = baseAngle + ((i + 1) * Math.PI * 2) / needed;
      const pt = clampPt(mx + Math.cos(ang) * 6.2, my + Math.sin(ang) * 6.2);
      const tooClose = anchors.some((a) => Math.hypot(a.x - pt.x, a.y - pt.y) < 1.8);
      if (!tooClose) {
        anchors.push(pt);
      }
    }
    return anchors.map((a) => ({
      x0: mx,
      y0: my,
      x1: a.x,
      y1: a.y,
    }));
  };

  const sweepSpiderStrands = (
    ball: BallBody,
    strands: SpiderStrand[],
    hitIcds: Map<number, number>,
    roster: readonly BallBody[],
    dt: number,
  ): CollisionHit[] => {
    const hits: CollisionHit[] = [];
    for (const [id, rem] of [...hitIcds.entries()]) {
      if (rem - dt <= 0) {
        hitIcds.delete(id);
      } else {
        hitIcds.set(id, rem - dt);
      }
    }
    for (const strand of strands) {
      const picked = pickEnemiesOnLine(ball, roster, strand.x0, strand.y0, strand.x1, strand.y1, 0.52);
      for (const { target } of picked) {
        if (hitIcds.has(target.id)) {
          continue;
        }
        // 全网共享 0.9s 单目标受击内冷，避免 5 道放射线在中心交汇处同帧叠伤 5×34=170 点
        hitIcds.set(target.id, 0.9);
        const dmg = applySkillDamage(target, ball, 34, {
          noUltCredit: true,
          allowOfflineSource: true,
        });
        if (dmg) {
          hits.push(dmg);
        }
        target.gallopCharge = 0;
        const scaled = applyHardCc(target, 0.9, now);
        target.vx = 0;
        target.vy = 0;
        applyPin(target, scaled, undefined, true);
      }
    }
    return hits;
  };

  const resolveUltNetOpen = (
    ball: BallBody,
    markX: number,
    markY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const stakeBranch = resolveTechBranch(getTechs?.(), 'wellStake');
    placeStake(ball, markX, markY, stakeBranch ?? undefined);
    const strands = buildSpiderStrands(ball, markX, markY);
    const webDuration = 3.6;
    const hitIcds = new Map<number, number>();
    activeUltNet = { x: markX, y: markY, remain: webDuration, strands, hitIcds };
    const hits = sweepSpiderStrands(ball, strands, hitIcds, roster, 0);
    spawnWellBurst({
      kind: 'ultNet',
      ownerId: ball.id,
      x: markX,
      y: markY,
      radius: 6.2,
      closing: false,
      strands: strands.map((s) => ({ x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1 })),
      remain: webDuration,
      life: webDuration,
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
    targetId: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    clearWellActiveFx(ball.id);
    if (blockedByTrap(ball, slot)) {
      punishDisplace(ball, slot);
      return [];
    }
    if (slot === 1) {
      return startBlast(ball, roster);
    }
    if (slot === 2) {
      return resolveSwap(ball, aimX, aimY, targetId, roster);
    }
    if (slot === 3) {
      return resolveStake(ball, markX, markY, roster);
    }
    if (slot === 5) {
      return resolveUltNetOpen(ball, markX, markY, roster);
    }
    return resolveReel(ball, aimX, aimY, roster);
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
      if (!canSpendUlt(ball, WELL_ULT.energyCost)) {
        aimingSlot = 0;
        return;
      }
    } else if (cds[slot - 1] > 0) {
      return;
    }
    if (blockedByTrap(ball, slot)) {
      punishDisplace(ball, slot);
      return;
    }
    if (slot === 5) {
      if (!spendUltEnergy(ball, WELL_ULT.energyCost)) {
        aimingSlot = 0;
        return;
      }
      const mark = wellPoint(ball, WELL_ULT.range, sample.pointerX, sample.pointerY, sample.hasPointer);
      const aim = aimOf(ball, sample);
      setFacingFrom(ball, aim.x, aim.y);
      aimingSlot = 0;
      const delay = wellWindup(5);
      effect = {
        kind: 'windup',
        slot: 5,
        remain: delay,
        aimX: ball.facingX,
        aimY: ball.facingY,
        markX: mark.x,
        markY: mark.y,
        targetId: -1,
      };
      syncActiveFx(ball);
      return;
    }
    if (slot === 2) {
      const swapBranch = resolveTechBranch(getTechs?.(), 'wellSwap');
      const swapRange = WELL_SWAP.range + (swapBranch === 'b' ? 1.8 : 0);
      const picked = pickNearestEnemy(ball, roster, swapRange);
      if (picked) {
        commitCast(ball, slot, sample, roster, picked.target.id, picked.target.x, picked.target.y);
        return;
      }
      if (swapBranch === 'b') {
        const stake = getStake(ball.id);
        if (stake && Math.hypot(stake.x - ball.x, stake.y - ball.y) <= WELL_SWAP.stakeSwapRange) {
          commitCast(
            ball,
            slot,
            sample,
            roster,
            STAKE_SWAP_TARGET_ID,
            stake.x,
            stake.y,
            WELL_SWAP.stakeSwapCd,
          );
          return;
        }
      }
      const aim = aimOf(ball, sample);
      setFacingFrom(ball, aim.x, aim.y);
      cds[1] = WELL_SWAP.failCd;
      triggerGearOnSkillMiss(ball, 2, WELL_SWAP.cd);
      aimingSlot = 0;
      spawnWellBurst({
        kind: 'swapLasso',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: ball.x + ball.facingX * (swapRange * 0.6),
        y1: ball.y + ball.facingY * (swapRange * 0.6),
        remain: 0.24,
        life: 0.24,
      });
      return;
    }
    if (slot === 3) {
      const mark = wellPoint(ball, WELL_STAKE.range, sample.pointerX, sample.pointerY, sample.hasPointer);
      commitCast(ball, slot, sample, roster, -1, mark.x, mark.y);
      return;
    }
    commitCast(ball, slot, sample, roster, -1, ball.x, ball.y);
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
      } else {
        const ready =
          sample.skillPress === 5
            ? canSpendUlt(ball, WELL_ULT.energyCost)
            : cds[sample.skillPress - 1] <= 0;
        if (ready && !effect) {
          aimingSlot = sample.skillPress;
        }
      }
    }
    if (sample.confirmRelease && aimingSlot !== 0) {
      tryRelease(ball, sample, roster);
    }
  };

  const tick = (ball: BallBody, dt: number, roster: readonly BallBody[]): CollisionHit[] => {
    const step = Math.max(0, dt);
    now += step;
    bindOwner(ball);
    if (consumeAimBreak(ball)) {
      aimingSlot = 0;
    }
    for (let i = 0; i < cds.length; i += 1) {
      cds[i] = Math.max(0, cds[i] - step);
    }
    if (reelDashStunRemain > 0) {
      reelDashStunRemain = Math.max(0, reelDashStunRemain - step);
    }
    ball.frictionMul = 1;
    ball.suppressCombat = false;
    const stakeBurnHits = tickStake(ball.id, step, ball, roster);
    tickBoomFlashes(ball.id, step);

    const hits: CollisionHit[] = [...stakeBurnHits, ...pendingHits];
    pendingHits = [];
    if (activeUltNet) {
      hits.push(...sweepSpiderStrands(ball, activeUltNet.strands, activeUltNet.hitIcds, roster, step));
      activeUltNet.remain -= step;
      if (activeUltNet.remain <= TIME_EPS) {
        activeUltNet = null;
      }
    }

    if (!ball.inPlay) {
      if (effect?.kind === 'blast') {
        finishBlast();
      }
      aimingSlot = 0;
      effect = null;
      pendingHits = [];
      reelDashStunRemain = 0;
      clearWellActiveFx(ball.id);
      return hits;
    }

    if (effect?.kind === 'windup') {
      effect.remain -= step;
      if (effect.remain <= TIME_EPS) {
        const { slot, aimX, aimY, markX, markY, targetId } = effect;
        effect = null;
        hits.push(...finishWindup(ball, slot, aimX, aimY, markX, markY, targetId, roster));
      }
    } else if (effect?.kind === 'blast') {
      effect.nextIn -= step;
      while (effect?.kind === 'blast' && effect.nextIn <= TIME_EPS) {
        hits.push(...resolveBlastPulse(ball, roster, effect.stakeX, effect.stakeY, effect.index + 1));
        effect.index += 1;
        if (effect.index >= WELL_BLAST.pulses) {
          finishBlast();
          break;
        }
        effect.nextIn += WELL_BLAST.interval;
      }
    }

    syncActiveFx(ball);
    return hits;
  };

  const afterPhysics = (
    ball: BallBody,
    _dt?: number,
    roster: readonly BallBody[] = [],
  ): CollisionHit[] => {
    bindOwner(ball);
    if (!ball.inPlay) {
      if (effect?.kind === 'blast') {
        finishBlast();
      }
      effect = null;
      reelDashStunRemain = 0;
      clearWellActiveFx(ball.id);
      return [];
    }
    if (reelDashStunRemain > 0) {
      for (const other of roster) {
        if (!other.inPlay || other.id === ball.id || other.invincibleRemain > 0) {
          continue;
        }
        if (other.team && ball.team && other.team === ball.team) {
          continue;
        }
        if (Math.hypot(other.x - ball.x, other.y - ball.y) <= ball.radius + other.radius + 0.45) {
          other.stunRemain = Math.max(other.stunRemain, 0.6);
          reelDashStunRemain = 0;
          break;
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
      activeUltNet = null;
      pendingHits = [];
      reelDashStunRemain = 0;
      now = 0;
      if (ownerId >= 0) {
        clearStake(ownerId);
        clearBoomFlashes(ownerId);
        clearWellActiveFx(ownerId);
      }
    },
    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getWindup: (): WindupInfo | null =>
      effect?.kind === 'windup'
        ? {
            slot: effect.slot,
            remain: effect.remain,
            markX: effect.markX,
            markY: effect.markY,
          }
        : null,
    getAimHint: (): AimHint | null => (aimingSlot === 0 ? null : { slot: aimingSlot, stage: 1 }),
    isHardBusy: () => !!effect,
    isDisplacing: () => !!effect && effect.kind === 'windup' && wellIsDisplace(effect.slot),
    capSkillCd(slot, maxRemain) {
      if (cds[slot - 1] > maxRemain) {
        cds[slot - 1] = Math.max(0, maxRemain);
      }
    },
    getHero: (): HeroId => 'well',
  };
}
