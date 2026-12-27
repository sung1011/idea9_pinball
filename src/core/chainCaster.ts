import {
  applyBurn,
  applyHealHot,
  applyShield,
  applySilence,
  consumeAimBreak,
  openActiveRam,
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
import { applyChainEqualize, takeChainEqualizeHits } from './chainEqualize';
import { clearChainActiveFx, setChainActiveFx, spawnChainBurst } from './chainSkillFx';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import { CHAIN_SHIELD_TECH } from './hookTech';
import { triggerGearOnSkillMiss } from './gearCombat';
import { tryHookPoloBall } from './poloBall';
import { applySkillDamage } from './skillHits';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';
import {
  pickEnemiesAround,
  pickEnemiesInRange,
  pickFanAllyOrEnemyConeBody,
  pickNearestAllyOrEnemy,
  pickNearestEnemy,
  unitVec,
} from './skillQuery';
import type { SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { setFacingFrom } from './skillStub';
import { clearChainTotem, placeChainTotem, raycastTerrainGrapple } from './tacticalMarkers';
import { resolveTechBranch } from './techIds';
import { flashEnemyTrapBlock, isInEnemyTrap } from './trapZones';
import { resolveArenaObstacles } from './wallBounce';

const TIME_EPS = 1e-7;
const ARRIVE_PAD = 0.08;

type Effect =
  | { kind: 'windup'; slot: SkillSlot; remain: number; aimX: number; aimY: number }
  | { kind: 'allyFly'; targetId: number }
  | { kind: 'grappleFly'; x: number; y: number; remain: number };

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

function boostForward(ball: BallBody, minSpeed: number): void {
  ball.gallopCharge = Math.max(ball.gallopCharge, 0.55);
  const cur = Math.hypot(ball.vx, ball.vy);
  if (cur > 0.1 && cur < minSpeed) {
    const dir = unitVec(ball.vx, ball.vy) ?? unitVec(ball.facingX, ball.facingY);
    if (dir) {
      ball.vx = dir.x * minSpeed;
      ball.vy = dir.y * minSpeed;
    }
  }
}

/** 链生施放：愈链全模式吸血/空地圣链信标、盾脉吸满/二段破脉爆裂开窗（无敌骑自盾疾进）、援勾锁敌回拽/地形抓钩、扰锋圣纹爆震、均血神圣裁决。 */
export function createChainCaster(
  getTechs?: () => import('./techIds').CombatTechSnapshot,
): SkillCaster {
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

  const detonateLeech = (
    ball: BallBody,
    roster: readonly BallBody[],
    aimDir?: { x: number; y: number } | null,
  ): CollisionHit[] => {
    const shieldBranch = resolveTechBranch(getTechs?.(), 'chainShield');
    const bound = roster.find((item) => item.id === leechTargetId && item.inPlay);
    clearLeech(ball, roster);
    if (!bound) {
      return [];
    }
    const hits: CollisionHit[] = [];
    if (shieldBranch === 'b') {
      for (const { target } of pickEnemiesAround(
        ball,
        roster,
        bound.x,
        bound.y,
        CHAIN_SHIELD_TECH.detonateRadius,
      )) {
        const detDmg = ball.archetypeApplied ? 26 : CHAIN_SHIELD_TECH.detonateDamage;
        const hit = applySkillDamage(target, ball, detDmg);
        if (hit) {
          hits.push(hit);
        }
        if (target.invincibleRemain <= 0) {
          target.stunRemain = Math.max(target.stunRemain, CHAIN_SHIELD_TECH.detonateStun);
        }
      }
    } else {
      const burstDmg = ball.archetypeApplied ? 16 : CHAIN_SHIELD.burstDamage;
      const hit = applySkillDamage(bound, ball, burstDmg);
      if (hit) {
        hits.push(hit);
      }
    }
    if (shieldBranch === 'a') {
      const allyPulseHeal = ball.archetypeApplied ? 10 : 16;
      for (const other of roster) {
        if (other.inPlay && other.id !== ball.id && sameTeam(ball, other)) {
          if (Math.hypot(other.x - ball.x, other.y - ball.y) <= 5.2 + other.radius) {
            other.hp = Math.min(other.maxHp, other.hp + allyPulseHeal);
          }
        }
      }
    }
    const launchDir =
      aimDir ?? unitVec(ball.x - bound.x, ball.y - bound.y) ?? unitVec(ball.facingX, ball.facingY);
    if (launchDir) {
      ball.facingX = launchDir.x;
      ball.facingY = launchDir.y;
      ball.vx = launchDir.x * CHAIN_SHIELD.recoilSpeed;
      ball.vy = launchDir.y * CHAIN_SHIELD.recoilSpeed;
      ball.allowOverCap = true;
    }
    if (shieldBranch === 'b') {
      openActiveRam(ball);
    }
    spawnChainBurst({
      kind: 'towSlamEnemy',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      x1: bound.x,
      y1: bound.y,
      dirX: launchDir?.x ?? 1,
      dirY: launchDir?.y ?? 0,
      remain: 0.36,
      life: 0.36,
    });
    return hits;
  };

  const resolveHeal = (ball: BallBody, aimX: number, aimY: number, roster: readonly BallBody[]): void => {
    const healBranch = resolveTechBranch(getTechs?.(), 'chainHeal');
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
      const totem = placeChainTotem(
        ball,
        ball.x + dir.x * CHAIN_HEAL.totemDist,
        ball.y + dir.y * CHAIN_HEAL.totemDist,
        healBranch ?? undefined,
      );
      cds[0] = Math.min(cds[0], CHAIN_HEAL.totemCd);
      spawnChainBurst({
        kind: 'healChainCast',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: totem.x,
        y1: totem.y,
        isAlly: true,
        remain: 0.45,
        life: 0.45,
      });
      return;
    }
    const ally = sameTeam(ball, picked.target);
    if (ally) {
      applyHealHot(picked.target, CHAIN_HEAL.allyDps, CHAIN_HEAL.duration, ball.id);
      if (healBranch === 'a') {
        const selfHot = ball.archetypeApplied ? CHAIN_HEAL.allyDps * 0.65 : CHAIN_HEAL.allyDps;
        applyHealHot(ball, selfHot, CHAIN_HEAL.duration, ball.id);
      }
      boostForward(picked.target, CHAIN_HEAL.allyBoostSpeed);
      boostForward(ball, CHAIN_HEAL.allyBoostSpeed);
    } else {
      const passiveEnemyScale = ball.archetypeApplied ? 0.55 : 1;
      const bBurn = ball.archetypeApplied ? 16 : 22;
      const burnDps = (healBranch === 'b' ? bBurn : CHAIN_HEAL.dps) * passiveEnemyScale;
      applyBurn(picked.target, burnDps, CHAIN_HEAL.duration, ball.id);
      if (healBranch === 'b') {
        picked.target.vx *= 0.75;
        picked.target.vy *= 0.75;
      }
      applyHealHot(ball, burnDps * CHAIN_HEAL.selfLeechMul, CHAIN_HEAL.duration, ball.id);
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
  };

  const startLeech = (ball: BallBody, target: BallBody): void => {
    const shieldBranch = resolveTechBranch(getTechs?.(), 'chainShield');
    const extraDur =
      shieldBranch === 'a' ? (ball.archetypeApplied ? 0.4 : CHAIN_SHIELD_TECH.extraDurationSec) : 0;
    const dur = CHAIN_SHIELD.duration + extraDur;
    const leechScale = ball.archetypeApplied ? 0.55 : 1;
    const off = bindOffset(ball, target);
    leechRemain = dur;
    leechElapsed = 0;
    leechTargetId = target.id;
    leechOffX = off.x;
    leechOffY = off.y;
    ball.leechRemain = leechRemain;
    ball.leechTargetId = target.id;
    target.leechRemain = leechRemain;
    applyHealHot(
      ball,
      (CHAIN_SHIELD.dps + (shieldBranch === 'a' ? CHAIN_SHIELD_TECH.extraDpsHeal : 0)) * leechScale,
      dur,
      ball.id,
    );
    applyShield(ball, ball.archetypeApplied ? 0.68 : CHAIN_SHIELD.shieldMul, dur);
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

  const resolveShield = (ball: BallBody, roster: readonly BallBody[]): void => {
    const picked = pickNearestEnemy(ball, roster, CHAIN_SHIELD.range);
    if (picked) {
      startLeech(ball, picked.target);
      return;
    }
    const shieldBranch = resolveTechBranch(getTechs?.(), 'chainShield');
    if (shieldBranch !== 'b') {
      cds[1] = Math.min(cds[1], CHAIN_SHIELD.cd * 0.5);
      triggerGearOnSkillMiss(ball, 2, CHAIN_SHIELD.cd);
      spawnChainBurst({
        kind: 'towArrive',
        ownerId: ball.id,
        x: ball.x,
        y: ball.y,
        remain: 0.24,
        life: 0.24,
      });
      return;
    }
    applyShield(ball, CHAIN_SHIELD.shieldMul, CHAIN_SHIELD.soloShieldSec);
    const dir = unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
    const spd = Math.max(Math.hypot(ball.vx, ball.vy), CHAIN_SHIELD.soloSurgeSpeed);
    ball.vx = dir.x * spd;
    ball.vy = dir.y * spd;
    ball.allowOverCap = true;
    openActiveRam(ball);
    cds[1] = CHAIN_SHIELD.soloCd;
    spawnChainBurst({
      kind: 'towArrive',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      remain: 0.32,
      life: 0.32,
    });
  };

  const grantAllyTowBlessing = (ball: BallBody, ally: BallBody): void => {
    const towBranch = resolveTechBranch(getTechs?.(), 'chainTow');
    const sec = CHAIN_TOW.allyShieldSec + (towBranch === 'a' ? (ball.archetypeApplied ? 0.8 : 1.2) : 0);
    const mul = ball.archetypeApplied ? 0.72 : CHAIN_TOW.allyShieldMul;
    applyShield(ally, mul, sec);
    applyShield(ball, mul, sec);
    if (towBranch === 'a') {
      const healAmt = ball.archetypeApplied ? 10 : 16;
      ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
      ball.hp = Math.min(ball.maxHp, ball.hp + healAmt);
    }
  };

  const finishGrappleArrive = (ball: BallBody, roster: readonly BallBody[]): CollisionHit[] => {
    const towBranch = resolveTechBranch(getTechs?.(), 'chainTow');
    openActiveRam(ball);
    ball.wallReboundReady = true;
    effect = null;
    const hits: CollisionHit[] = [];
    if (towBranch === 'a') {
      applyShield(ball, CHAIN_TOW.allyShieldMul, 1.5);
    } else if (towBranch === 'b') {
      for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, 2.8)) {
        const hit = applySkillDamage(target, ball, 18);
        if (hit) {
          hits.push(hit);
        }
      }
    }
    return hits;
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
    grantAllyTowBlessing(ball, ally);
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

  const yankEnemy = (ball: BallBody, enemy: BallBody): CollisionHit | null => {
    const towBranch = resolveTechBranch(getTechs?.(), 'chainTow');
    const toSelf = unitVec(ball.x - enemy.x, ball.y - enemy.y);
    if (!toSelf) {
      return null;
    }
    const baseTowDmg = ball.archetypeApplied ? 18 : CHAIN_TOW.damage;
    const dmgAmt = baseTowDmg + (towBranch === 'b' ? 10 : 0);
    const hit = applySkillDamage(enemy, ball, dmgAmt);
    const gap = Math.hypot(enemy.x - ball.x, enemy.y - ball.y);
    if (towBranch === 'b') {
      applySilence(enemy, 1.2);
      const minKeep = ball.radius + enemy.radius + 0.12;
      const pullStep = Math.max(0, Math.min(2.2, gap - minKeep));
      if (pullStep > 0) {
        enemy.x += toSelf.x * pullStep;
        enemy.y += toSelf.y * pullStep;
        resolveArenaObstacles(enemy);
      }
      enemy.vx = toSelf.x * CHAIN_TOW.enemyPullSpeed;
      enemy.vy = toSelf.y * CHAIN_TOW.enemyPullSpeed;
      enemy.allowOverCap = true;
      openActiveRam(ball);
    } else {
      // 基础援勾对敌改为「圣链栓锁」：减速并限制远离，把远距硬拉唯一权交还给钩刺
      enemy.vx *= 0.62;
      enemy.vy *= 0.62;
      enemy.gallopCharge = 0;
      enemy.chainTetherRemain = 2.2;
      enemy.chainTetherOwnerId = ball.id;
      enemy.chainTetherMaxDist = Math.max(2.6, Math.min(5.2, gap));
      if (towBranch === 'a' && ball.inPlay && ball.hp > 0) {
        ball.hp = Math.min(ball.maxHp, ball.hp + (ball.archetypeApplied ? 6 : 12));
      }
    }
    spawnChainBurst({
      kind: 'towSlamEnemy',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      x1: enemy.x,
      y1: enemy.y,
      dirX: -toSelf.x,
      dirY: -toSelf.y,
      remain: 0.4,
      life: 0.4,
    });
    return hit;
  };

  const pickTowTarget = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
    range: number,
  ) => {
    const dir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
    return (
      pickFanAllyOrEnemyConeBody(
        ball,
        roster,
        dir.x,
        dir.y,
        (CHAIN_TOW.aimFanDeg * Math.PI) / 360,
        range,
      ) ?? pickNearestAllyOrEnemy(ball, roster, range)
    );
  };

  const resolveTow = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): { ok: boolean; hits: CollisionHit[] } => {
    const towBranch = resolveTechBranch(getTechs?.(), 'chainTow');
    const range = CHAIN_TOW.range + (towBranch === 'b' ? 1.8 : 0);
    const dir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
    const picked = pickTowTarget(ball, dir.x, dir.y, roster, range);
    if (!picked) {
      if (tryHookPoloBall(ball, dir.x, dir.y, range)) {
        cds[2] = CHAIN_TOW.grappleCd;
        return { ok: true, hits: [] };
      }
      if (towBranch === 'b') {
        const grapple = raycastTerrainGrapple(ball.x, ball.y, dir.x, dir.y, range, 2.1);
        if (grapple) {
          cds[2] = CHAIN_TOW.grappleCd;
          effect = { kind: 'grappleFly', x: grapple.x, y: grapple.y, remain: 0.72 };
          spawnChainBurst({
            kind: 'towSlamEnemy',
            ownerId: ball.id,
            x0: ball.x,
            y0: ball.y,
            x1: grapple.hitX,
            y1: grapple.hitY,
            dirX: dir.x,
            dirY: dir.y,
            remain: 0.36,
            life: 0.36,
          });
          return { ok: true, hits: [] };
        }
      }
      triggerGearOnSkillMiss(ball, 3, CHAIN_TOW.cd);
      spawnChainBurst({
        kind: 'towSlamEnemy',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: ball.x + dir.x * (range * 0.62),
        y1: ball.y + dir.y * (range * 0.62),
        dirX: dir.x,
        dirY: dir.y,
        remain: 0.24,
        life: 0.24,
      });
      return { ok: false, hits: [] };
    }
    if (!sameTeam(ball, picked.target)) {
      const hit = yankEnemy(ball, picked.target);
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
      grantAllyTowBlessing(ball, picked.target);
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

  const resolveScramble = (ball: BallBody, roster: readonly BallBody[]): CollisionHit[] => {
    const scramBranch = resolveTechBranch(getTechs?.(), 'chainScramble');
    const range = scramBranch === 'b' ? 5.8 : CHAIN_SCRAMBLE.range;
    const victims: Array<{ x: number; y: number }> = [];
    const hits: CollisionHit[] = [];
    const scramDmg = ball.archetypeApplied ? 20 : CHAIN_SCRAMBLE.damage;
    const scramDur = ball.archetypeApplied ? 1.4 : CHAIN_SCRAMBLE.duration;
    const pickedEnemies = pickEnemiesInRange(ball, roster, range);
    for (const picked of pickedEnemies) {
      const dmg = applySkillDamage(picked.target, ball, scramDmg);
      if (dmg) {
        hits.push(dmg);
      }
      applySilence(picked.target, scramDur);
      picked.target.gallopCharge = 0;
      picked.target.activeRamRemain = 0;
      picked.target.vx *= CHAIN_SCRAMBLE.slowMul;
      picked.target.vy *= CHAIN_SCRAMBLE.slowMul;
      if (scramBranch === 'b') {
        picked.target.vulnRemain = Math.max(picked.target.vulnRemain ?? 0, 2.5);
        picked.target.vulnMul = Math.max(picked.target.vulnMul ?? 1, 1.2);
      }
      victims.push({ x: picked.target.x, y: picked.target.y });
    }
    if (scramBranch === 'a') {
      for (const other of roster) {
        if (!other.inPlay) {
          continue;
        }
        const isSelfOrAlly = other.id === ball.id || sameTeam(ball, other);
        if (!isSelfOrAlly) {
          continue;
        }
        if (Math.hypot(other.x - ball.x, other.y - ball.y) <= 5.0 + other.radius) {
          const healAmt = ball.archetypeApplied ? (other.id === ball.id ? 8 : 12) : 18;
          other.hp = Math.min(other.maxHp, other.hp + healAmt);
          other.burnRemain = 0;
          other.burnDps = 0;
          boostForward(other, 7.6);
        }
      }
    } else if (scramBranch === 'b' && pickedEnemies.length > 0) {
      const refund = 1.5 * pickedEnemies.length;
      for (let i = 0; i < cds.length; i += 1) {
        cds[i] = Math.max(0, cds[i] - refund);
      }
    }
    ball.gallopCharge = Math.max(ball.gallopCharge, 0.55);
    spawnChainBurst({
      kind: 'scrambleWave',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      radius: range,
      victims,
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
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
      return [];
    }
    if (slot === 1) {
      resolveHeal(ball, aimX, aimY, roster);
      return [];
    }
    if (slot === 2) {
      resolveShield(ball, roster);
      return [];
    }
    if (slot === 3) {
      const res = resolveTow(ball, aimX, aimY, roster);
      if (!res.ok) {
        failShort(slot);
      }
      return res.hits;
    }
    return resolveScramble(ball, roster);
  };

  const tryRelease = (ball: BallBody, sample: ActionSample, roster: readonly BallBody[]): void => {
    if (aimingSlot === 0 || (effect && effect.kind === 'windup') || skillsBlocked(ball)) {
      return;
    }
    const slot = aimingSlot;
    if (convoyBlocksSkillRelease(ball, slot)) {
      aimingSlot = 0;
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
      pendingHits.push(...takeChainEqualizeHits());
      return;
    }
    if (cds[slot - 1] > 0) {
      return;
    }
    const aim = aimOf(ball, sample);
    const isPassiveCast = slot === 1 && Boolean(ball.archetypeApplied);
    if (!isPassiveCast && !setFacingFrom(ball, aim.x, aim.y)) {
      return;
    }
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
      return;
    }
    startCd(slot);
    aimingSlot = 0;
    const delay = isPassiveCast ? 0 : chainWindup(slot);
    if (delay <= 0) {
      pendingHits.push(
        ...finishWindup(
          ball,
          slot,
          isPassiveCast ? aim.x : ball.facingX,
          isPassiveCast ? aim.y : ball.facingY,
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
        const aimDir = sample.hasAim ? unitVec(sample.aimX, sample.aimY) : null;
        pendingHits.push(...detonateLeech(ball, roster, aimDir));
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

  const applyAllyFly = (ball: BallBody, roster: readonly BallBody[], step: number): CollisionHit[] => {
    if (effect?.kind === 'grappleFly') {
      effect.remain -= step;
      const dist = Math.hypot(effect.x - ball.x, effect.y - ball.y);
      const dir = unitVec(effect.x - ball.x, effect.y - ball.y);
      if (!dir || dist <= ARRIVE_PAD + CHAIN_TOW.flySpeed / 60 || effect.remain <= TIME_EPS) {
        return finishGrappleArrive(ball, roster);
      }
      ball.vx = dir.x * CHAIN_TOW.flySpeed;
      ball.vy = dir.y * CHAIN_TOW.flySpeed;
      ball.facingX = dir.x;
      ball.facingY = dir.y;
      ball.allowOverCap = true;
      ball.frictionMul = 0;
      return [];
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
    const dir = unitVec(target.x - ball.x, target.y - ball.y);
    if (!dir) {
      effect = null;
      clearChainActiveFx(ball.id);
      return [];
    }
    ball.vx = dir.x * CHAIN_TOW.flySpeed;
    ball.vy = dir.y * CHAIN_TOW.flySpeed;
    ball.facingX = dir.x;
    ball.facingY = dir.y;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
    return [];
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
    const leechScale = ball.archetypeApplied ? 0.55 : 1;
    const dmg = applySkillDamage(target, ball, CHAIN_SHIELD.dps * leechScale * step);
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
      hits.push(...detonateLeech(ball, roster));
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

    hits.push(...applyAllyFly(ball, roster, step));
    hits.push(...tickLeech(ball, step, roster));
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
    if (effect?.kind === 'grappleFly') {
      if (wallHit || Math.hypot(effect.x - ball.x, effect.y - ball.y) <= 0.28) {
        return finishGrappleArrive(ball, roster);
      }
      return [];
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
      grantAllyTowBlessing(ball, target);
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
        clearChainTotem(ownerId);
      }
    },
    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getWindup: (): WindupInfo | null =>
      effect?.kind === 'windup' ? { slot: effect.slot, remain: effect.remain } : null,
    isHardBusy: () => effect?.kind === 'windup',
    isDisplacing: () =>
      effect?.kind === 'allyFly' || effect?.kind === 'grappleFly' || leechRemain > 0,
    capSkillCd(slot, maxRemain) {
      if (cds[slot - 1] > maxRemain) {
        cds[slot - 1] = Math.max(0, maxRemain);
      }
    },
    getHero: (): HeroId => 'chain',
  };
}
