import {
  applyBurn,
  applyHealHot,
  applyShield,
  applySilence,
  consumeAimBreak,
  skillsBlocked,
  type BallBody,
} from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { HeroId } from '../heroes/heroIds';
import {
  CHAIN_FAIL_CD,
  CHAIN_HEAL,
  CHAIN_SCRAMBLE,
  CHAIN_SHIELD,
  CHAIN_TOW,
  CHAIN_ULT,
  chainIsDisplace,
  chainSkillCd,
  chainWindup,
} from '../heroes/chainKit';
import { RING_TRAP } from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { applyChainEqualize } from './chainEqualize';
import { clearChainActiveFx, setChainActiveFx, spawnChainBurst } from './chainSkillFx';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import { applySkillDamage } from './skillHits';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';
import {
  pickEnemiesInRange,
  pickFanAllyOrEnemyConeBody,
  pickNearestAllyOrEnemy,
  pickNearestEnemy,
  unitVec,
} from './skillQuery';
import type { SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { setFacingFrom } from './skillStub';
import { flashEnemyTrapBlock, isInEnemyTrap } from './trapZones';
import { resolveArenaObstacles } from './wallBounce';

const TIME_EPS = 1e-7;
const ARRIVE_PAD = 0.08;

type Effect =
  | { kind: 'windup'; slot: SkillSlot; remain: number; aimX: number; aimY: number }
  | { kind: 'allyFly'; targetId: number };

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

function sameTeam(a: BallBody, b: BallBody): boolean {
  return !!a.team && !!b.team && a.team === b.team;
}

function stickTo(caster: BallBody, target: BallBody, ox: number, oy: number): void {
  caster.x = target.x + ox;
  caster.y = target.y + oy;
  caster.vx = target.vx;
  caster.vy = target.vy;
  const dir = unitVec(target.x - caster.x, target.y - caster.y);
  if (dir) {
    caster.facingX = dir.x;
    caster.facingY = dir.y;
  }
  resolveArenaObstacles(caster);
}

function bindOffset(caster: BallBody, target: BallBody): { x: number; y: number } {
  const dx = caster.x - target.x;
  const dy = caster.y - target.y;
  const dist = Math.hypot(dx, dy);
  const gap = caster.radius + target.radius;
  if (dist < TIME_EPS) {
    const face = unitVec(target.facingX, target.facingY) ?? { x: 1, y: 0 };
    return { x: face.x * gap, y: face.y * gap };
  }
  const s = gap / dist;
  return { x: dx * s, y: dy * s };
}

/** 链生施放：按下进瞄可无限持有；释放后才走前摇，再出效果。 */
export function createChainCaster(): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let leechRemain = 0;
  let leechElapsed = 0;
  let leechTargetId = -1;
  let leechOffX = 0;
  let leechOffY = 0;
  let ownerId = -1;
  let pendingHits: CollisionHit[] = [];

  const bindOwner = (ball: BallBody): void => {
    ownerId = ball.id;
  };

  const startCd = (slot: SkillSlot): void => {
    cds[slot - 1] = chainSkillCd(slot);
  };

  const failShort = (slot: SkillSlot): void => {
    cds[slot - 1] = CHAIN_FAIL_CD;
    aimingSlot = 0;
    if (effect?.kind === 'windup') {
      effect = null;
      if (ownerId >= 0) {
        clearChainActiveFx(ownerId);
      }
    }
  };

  const punishDisplace = (slot: SkillSlot, ball?: BallBody): void => {
    cds[slot - 1] = RING_TRAP.punishCd;
    aimingSlot = 0;
    effect = null;
    if (ownerId >= 0) {
      clearChainActiveFx(ownerId);
    }
    if (ball) {
      flashEnemyTrapBlock(ball);
    }
  };

  const blockedByTrap = (ball: BallBody, slot: SkillSlot): boolean => {
    return chainIsDisplace(slot) && isInEnemyTrap(ball);
  };

  const clearLeech = (ball?: BallBody, roster: readonly BallBody[] = []): void => {
    if (ball) {
      ball.leechRemain = 0;
      ball.leechTargetId = -1;
      ball.healRemain = 0;
      ball.healDps = 0;
      ball.shieldRemain = 0;
      ball.shieldMul = 1;
    }
    const bound = roster.find((item) => item.id === leechTargetId);
    if (bound) {
      bound.leechRemain = 0;
    }
    leechRemain = 0;
    leechElapsed = 0;
    leechTargetId = -1;
    leechOffX = 0;
    leechOffY = 0;
  };

  const resolveHeal = (ball: BallBody, aimX: number, aimY: number, roster: readonly BallBody[]): boolean => {
    const dir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
    const picked = pickFanAllyOrEnemyConeBody(
      ball,
      roster,
      dir.x,
      dir.y,
      (CHAIN_HEAL.fanDeg * Math.PI) / 360,
      CHAIN_HEAL.range,
    );
    if (!picked) {
      return false;
    }
    const ally = sameTeam(ball, picked.target);
    if (ally) {
      applyHealHot(picked.target, CHAIN_HEAL.dps, CHAIN_HEAL.duration, ball.id);
    } else {
      applyBurn(picked.target, CHAIN_HEAL.dps, CHAIN_HEAL.duration, ball.id);
      if (ball.bountyGold > 0 || ball.bountyStars > 0) {
        applyHealHot(ball, CHAIN_HEAL.dps * 0.55, CHAIN_HEAL.duration, ball.id);
      }
    }
    spawnChainBurst({
      kind: 'healChainCast',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      x1: picked.target.x,
      y1: picked.target.y,
      isAlly: ally,
      remain: 0.45,
      life: 0.45,
    });
    return true;
  };

  const startLeech = (ball: BallBody, target: BallBody): void => {
    const off = bindOffset(ball, target);
    leechRemain = CHAIN_SHIELD.duration;
    leechElapsed = 0;
    leechTargetId = target.id;
    leechOffX = off.x;
    leechOffY = off.y;
    ball.leechRemain = leechRemain;
    ball.leechTargetId = target.id;
    target.leechRemain = leechRemain;
    applyHealHot(ball, CHAIN_SHIELD.dps, CHAIN_SHIELD.duration, ball.id);
    applyShield(ball, CHAIN_SHIELD.shieldMul, CHAIN_SHIELD.duration);
    ball.suppressCombat = true;
    stickTo(ball, target, leechOffX, leechOffY);
    spawnChainBurst({
      kind: 'leechLatch',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      x1: target.x,
      y1: target.y,
      remain: 0.34,
      life: 0.34,
    });
  };

  const resolveShield = (ball: BallBody, roster: readonly BallBody[]): boolean => {
    const picked = pickNearestEnemy(ball, roster, CHAIN_SHIELD.range);
    if (!picked) {
      return false;
    }
    startLeech(ball, picked.target);
    return true;
  };

  const pullAlly = (ball: BallBody, ally: BallBody): void => {
    const startX = ally.x;
    const startY = ally.y;
    const dir = unitVec(ball.x - ally.x, ball.y - ally.y);
    if (!dir) {
      return;
    }
    ally.x += dir.x * CHAIN_TOW.pullDist;
    ally.y += dir.y * CHAIN_TOW.pullDist;
    resolveArenaObstacles(ally);
    spawnChainBurst({
      kind: 'towPullAlly',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      allyStartX: startX,
      allyStartY: startY,
      allyEndX: ally.x,
      allyEndY: ally.y,
      remain: 0.42,
      life: 0.42,
    });
  };

  const knockEnemy = (ball: BallBody, enemy: BallBody): CollisionHit | null => {
    const dir = unitVec(enemy.x - ball.x, enemy.y - ball.y);
    if (!dir) {
      return null;
    }
    const hit = applySkillDamage(enemy, ball, CHAIN_TOW.damage);
    enemy.vx = dir.x * CHAIN_TOW.knockback;
    enemy.vy = dir.y * CHAIN_TOW.knockback;
    enemy.allowOverCap = true;
    spawnChainBurst({
      kind: 'towSlamEnemy',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      x1: enemy.x,
      y1: enemy.y,
      dirX: dir.x,
      dirY: dir.y,
      remain: 0.4,
      life: 0.4,
    });
    return hit;
  };

  const pickTowTarget = (ball: BallBody, aimX: number, aimY: number, roster: readonly BallBody[]) => {
    const dir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
    return (
      pickFanAllyOrEnemyConeBody(
        ball,
        roster,
        dir.x,
        dir.y,
        (CHAIN_TOW.aimFanDeg * Math.PI) / 360,
        CHAIN_TOW.range,
      ) ?? pickNearestAllyOrEnemy(ball, roster, CHAIN_TOW.range)
    );
  };

  const resolveTow = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): { ok: boolean; hits: CollisionHit[] } => {
    const picked = pickTowTarget(ball, aimX, aimY, roster);
    if (!picked) {
      return { ok: false, hits: [] };
    }
    if (!sameTeam(ball, picked.target)) {
      const hit = knockEnemy(ball, picked.target);
      return { ok: true, hits: hit ? [hit] : [] };
    }
    const low = picked.target.hp < picked.target.maxHp * CHAIN_TOW.lowHpRatio;
    if (low) {
      pullAlly(ball, picked.target);
      return { ok: true, hits: [] };
    }
    const gap = Math.hypot(picked.target.x - ball.x, picked.target.y - ball.y);
    const touch = ball.radius + picked.target.radius;
    if (gap <= touch + ARRIVE_PAD) {
      spawnChainBurst({
        kind: 'towArrive',
        ownerId: ball.id,
        x: ball.x,
        y: ball.y,
        remain: 0.3,
        life: 0.3,
      });
      return { ok: true, hits: [] };
    }
    effect = { kind: 'allyFly', targetId: picked.target.id };
    setChainActiveFx(ball.id, {
      kind: 'allyFly',
      ballId: ball.id,
      team: ball.team,
      targetId: picked.target.id,
    });
    return { ok: true, hits: [] };
  };

  const resolveScramble = (ball: BallBody, roster: readonly BallBody[]): void => {
    const victims: Array<{ x: number; y: number }> = [];
    for (const picked of pickEnemiesInRange(ball, roster, CHAIN_SCRAMBLE.range)) {
      applySilence(picked.target, CHAIN_SCRAMBLE.duration);
      victims.push({ x: picked.target.x, y: picked.target.y });
    }
    spawnChainBurst({
      kind: 'scrambleWave',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      radius: CHAIN_SCRAMBLE.range,
      victims,
      remain: 0.46,
      life: 0.46,
    });
  };

  const finishWindup = (
    ball: BallBody,
    slot: SkillSlot,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
      return [];
    }
    if (slot === 1) {
      if (!resolveHeal(ball, aimX, aimY, roster)) {
        failShort(slot);
      }
      return [];
    }
    if (slot === 2) {
      if (!resolveShield(ball, roster)) {
        failShort(slot);
      }
      return [];
    }
    if (slot === 3) {
      const res = resolveTow(ball, aimX, aimY, roster);
      if (!res.ok) {
        failShort(slot);
      }
      return res.hits;
    }
    resolveScramble(ball, roster);
    return [];
  };

  const hasTarget = (
    ball: BallBody,
    slot: SkillSlot,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): boolean => {
    if (slot === 1) {
      return !!pickFanAllyOrEnemyConeBody(
        ball,
        roster,
        aimX,
        aimY,
        (CHAIN_HEAL.fanDeg * Math.PI) / 360,
        CHAIN_HEAL.range,
      );
    }
    if (slot === 2) {
      return !!pickNearestEnemy(ball, roster, CHAIN_SHIELD.range);
    }
    if (slot === 3) {
      return !!pickTowTarget(ball, aimX, aimY, roster);
    }
    return true;
  };

  const tryRelease = (ball: BallBody, sample: ActionSample, roster: readonly BallBody[]): void => {
    if (aimingSlot === 0 || (effect && effect.kind === 'windup') || skillsBlocked(ball)) {
      return;
    }
    const slot = aimingSlot;
    if (convoyBlocksSkillRelease(ball, slot)) {
      return;
    }
    if (slot === 5) {
      if (!canSpendUlt(ball, CHAIN_ULT.energyCost)) {
        return;
      }
      const aim = aimOf(ball, sample);
      if (!setFacingFrom(ball, aim.x, aim.y)) {
        return;
      }
      if (!spendUltEnergy(ball, CHAIN_ULT.energyCost)) {
        return;
      }
      aimingSlot = 0;
      applyChainEqualize(ball, roster);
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
    if (!hasTarget(ball, slot, ball.facingX, ball.facingY, roster)) {
      failShort(slot);
      return;
    }
    startCd(slot);
    aimingSlot = 0;
    const delay = chainWindup(slot);
    if (delay <= 0) {
      pendingHits.push(...finishWindup(ball, slot, ball.facingX, ball.facingY, roster));
      return;
    }
    effect = {
      kind: 'windup',
      slot,
      remain: delay,
      aimX: ball.facingX,
      aimY: ball.facingY,
    };
    setChainActiveFx(ball.id, {
      kind: 'windup',
      ballId: ball.id,
      team: ball.team,
      slot,
      remain: delay,
      total: delay,
      aimX: ball.facingX,
      aimY: ball.facingY,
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
        sample.skillPress === 2 &&
        leechRemain > 0 &&
        leechElapsed >= CHAIN_SHIELD.minHoldTime &&
        !(effect && effect.kind === 'windup')
      ) {
        const bound = roster.find((item) => item.id === leechTargetId);
        clearLeech(ball, roster);
        if (bound) {
          const away = unitVec(ball.x - bound.x, ball.y - bound.y);
          if (away) {
            ball.vx = away.x * 4.5;
            ball.vy = away.y * 4.5;
          }
        }
        return;
      } else if (sample.skillPress === 5) {
        if (canSpendUlt(ball, CHAIN_ULT.energyCost) && !(effect && effect.kind === 'windup')) {
          aimingSlot = 5;
        }
      } else if (cds[sample.skillPress - 1] <= 0 && !(effect && effect.kind === 'windup')) {
        aimingSlot = sample.skillPress;
      }
    }
    if (sample.confirmRelease && aimingSlot !== 0) {
      tryRelease(ball, sample, roster);
    }
  };

  const applyAllyFly = (ball: BallBody, roster: readonly BallBody[]): void => {
    if (effect?.kind !== 'allyFly') {
      return;
    }
    const fly = effect;
    const target = roster.find((other) => other.id === fly.targetId);
    if (!target || !target.inPlay) {
      effect = null;
      clearChainActiveFx(ball.id);
      return;
    }
    const dir = unitVec(target.x - ball.x, target.y - ball.y);
    if (!dir) {
      effect = null;
      clearChainActiveFx(ball.id);
      return;
    }
    ball.vx = dir.x * CHAIN_TOW.flySpeed;
    ball.vy = dir.y * CHAIN_TOW.flySpeed;
    ball.facingX = dir.x;
    ball.facingY = dir.y;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
  };

  const tickLeech = (ball: BallBody, dt: number, roster: readonly BallBody[]): CollisionHit[] => {
    if (leechRemain <= 0) {
      ball.leechRemain = 0;
      return [];
    }
    const target = roster.find((item) => item.id === leechTargetId);
    if (!target || !target.inPlay) {
      clearLeech(ball, roster);
      return [];
    }
    const step = Math.min(dt, leechRemain);
    leechElapsed += step;
    const hits: CollisionHit[] = [];
    const dmg = applySkillDamage(target, ball, CHAIN_SHIELD.dps * step);
    if (dmg) {
      hits.push(dmg);
    }
    leechRemain = Math.max(0, leechRemain - step);
    ball.leechRemain = leechRemain;
    ball.leechTargetId = leechTargetId;
    target.leechRemain = leechRemain;
    ball.frictionMul = 0;
    ball.suppressCombat = true;
    if (leechRemain <= TIME_EPS) {
      clearLeech(ball, roster);
    }
    return hits;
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
    ball.frictionMul = 1;
    ball.suppressCombat = false;

    if (!ball.inPlay) {
      aimingSlot = 0;
      effect = null;
      pendingHits = [];
      clearChainActiveFx(ball.id);
      clearLeech(ball, roster);
      return [];
    }

    const hits: CollisionHit[] = pendingHits;
    pendingHits = [];
    if (effect?.kind === 'windup') {
      effect.remain -= step;
      if (effect.remain <= TIME_EPS) {
        const { slot, aimX, aimY } = effect;
        effect = null;
        clearChainActiveFx(ball.id);
        hits.push(...finishWindup(ball, slot, aimX, aimY, roster));
      } else {
        setChainActiveFx(ball.id, {
          kind: 'windup',
          ballId: ball.id,
          team: ball.team,
          slot: effect.slot,
          remain: effect.remain,
          total: chainWindup(effect.slot),
          aimX: effect.aimX,
          aimY: effect.aimY,
        });
      }
    }

    applyAllyFly(ball, roster);
    hits.push(...tickLeech(ball, step, roster));
    return hits;
  };

  const afterPhysics = (ball: BallBody, _dt: number, roster: readonly BallBody[]): CollisionHit[] => {
    bindOwner(ball);
    if (!ball.inPlay) {
      effect = null;
      clearChainActiveFx(ball.id);
      clearLeech(ball, roster);
      return [];
    }
    if (leechRemain > 0) {
      const target = roster.find((item) => item.id === leechTargetId);
      if (!target || !target.inPlay) {
        clearLeech(ball, roster);
        return [];
      }
      stickTo(ball, target, leechOffX, leechOffY);
    }
    if (effect?.kind !== 'allyFly') {
      return [];
    }
    const fly = effect;
    const target = roster.find((other) => other.id === fly.targetId);
    if (!target || !target.inPlay) {
      effect = null;
      clearChainActiveFx(ball.id);
      return [];
    }
    const dist = Math.hypot(target.x - ball.x, target.y - ball.y);
    if (dist <= ball.radius + target.radius + ARRIVE_PAD) {
      effect = null;
      clearChainActiveFx(ball.id);
      spawnChainBurst({
        kind: 'towArrive',
        ownerId: ball.id,
        x: ball.x,
        y: ball.y,
        remain: 0.3,
        life: 0.3,
      });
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
      leechRemain = 0;
      leechElapsed = 0;
      leechTargetId = -1;
      leechOffX = 0;
      leechOffY = 0;
      if (ownerId >= 0) {
        clearChainActiveFx(ownerId);
      }
    },
    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getWindup: (): WindupInfo | null =>
      effect?.kind === 'windup' ? { slot: effect.slot, remain: effect.remain } : null,
    isHardBusy: () => effect?.kind === 'windup',
    isDisplacing: () => effect?.kind === 'allyFly' || leechRemain > 0,
    getHero: (): HeroId => 'chain',
  };
}
