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
import { tryHookPoloBall } from './poloBall';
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
import { clearChainTotem, placeChainTotem, raycastTerrainGrapple } from './tacticalMarkers';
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
  ): CollisionHit | null => {
    const bound = roster.find((item) => item.id === leechTargetId && item.inPlay);
    clearLeech(ball, roster);
    if (!bound) {
      return null;
    }
    const hit = applySkillDamage(bound, ball, CHAIN_SHIELD.burstDamage);
    const launchDir =
      aimDir ?? unitVec(ball.x - bound.x, ball.y - bound.y) ?? unitVec(ball.facingX, ball.facingY);
    if (launchDir) {
      ball.facingX = launchDir.x;
      ball.facingY = launchDir.y;
      ball.vx = launchDir.x * CHAIN_SHIELD.recoilSpeed;
      ball.vy = launchDir.y * CHAIN_SHIELD.recoilSpeed;
      ball.allowOverCap = true;
    }
    openActiveRam(ball);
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
    return hit;
  };

  const resolveHeal = (ball: BallBody, aimX: number, aimY: number, roster: readonly BallBody[]): void => {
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
      // 前方无单位：在空地锚定「圣链信标」（自身/友军靠近回血提速，敌骑靠近灼烧）
      const totem = placeChainTotem(
        ball,
        ball.x + dir.x * CHAIN_HEAL.totemDist,
        ball.y + dir.y * CHAIN_HEAL.totemDist,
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
      boostForward(picked.target, CHAIN_HEAL.allyBoostSpeed);
      boostForward(ball, CHAIN_HEAL.allyBoostSpeed);
    } else {
      applyBurn(picked.target, CHAIN_HEAL.dps, CHAIN_HEAL.duration, ball.id);
      applyHealHot(ball, CHAIN_HEAL.dps * CHAIN_HEAL.selfLeechMul, CHAIN_HEAL.duration, ball.id);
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
    const shieldBoost = !!getTechs?.().chainShield;
    const dur = CHAIN_SHIELD.duration + (shieldBoost ? 0.8 : 0);
    const off = bindOffset(ball, target);
    leechRemain = dur;
    leechElapsed = 0;
    leechTargetId = target.id;
    leechOffX = off.x;
    leechOffY = off.y;
    ball.leechRemain = leechRemain;
    ball.leechTargetId = target.id;
    target.leechRemain = leechRemain;
    applyHealHot(ball, CHAIN_SHIELD.dps + (shieldBoost ? 4 : 0), dur, ball.id);
    applyShield(ball, CHAIN_SHIELD.shieldMul, dur);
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
    // 5 格内无敌骑：开启「圣盾急行」（自身获得短时减伤盾与前冲提速并开启主动撞窗，短冷却）
    const shieldBoost = !!getTechs?.().chainShield;
    applyShield(ball, CHAIN_SHIELD.shieldMul, CHAIN_SHIELD.soloShieldSec + (shieldBoost ? 0.8 : 0));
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
    applyShield(ally, CHAIN_TOW.allyShieldMul, CHAIN_TOW.allyShieldSec);
    applyShield(ball, CHAIN_TOW.allyShieldMul, CHAIN_TOW.allyShieldSec);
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
    const toSelf = unitVec(ball.x - enemy.x, ball.y - enemy.y);
    if (!toSelf) {
      return null;
    }
    const hit = applySkillDamage(enemy, ball, CHAIN_TOW.damage);
    const gap = Math.hypot(enemy.x - ball.x, enemy.y - ball.y);
    const minKeep = ball.radius + enemy.radius + 0.12;
    const pullStep = Math.max(0, Math.min(CHAIN_TOW.enemyPullDist, gap - minKeep));
    if (pullStep > 0) {
      enemy.x += toSelf.x * pullStep;
      enemy.y += toSelf.y * pullStep;
      resolveArenaObstacles(enemy);
    }
    enemy.vx = toSelf.x * CHAIN_TOW.enemyPullSpeed;
    enemy.vy = toSelf.y * CHAIN_TOW.enemyPullSpeed;
    enemy.allowOverCap = true;
    openActiveRam(ball);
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
    const dir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
    const picked = pickTowTarget(ball, dir.x, dir.y, roster);
    if (!picked) {
      if (tryHookPoloBall(ball, dir.x, dir.y, CHAIN_TOW.range)) {
        cds[2] = CHAIN_TOW.grappleCd;
        return { ok: true, hits: [] };
      }
      const grapple = raycastTerrainGrapple(ball.x, ball.y, dir.x, dir.y, CHAIN_TOW.range, 2.1);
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
      spawnChainBurst({
        kind: 'towSlamEnemy',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: ball.x + dir.x * (CHAIN_TOW.range * 0.62),
        y1: ball.y + dir.y * (CHAIN_TOW.range * 0.62),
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
      applyShield(picked.target, CHAIN_TOW.allyShieldMul, CHAIN_TOW.allyShieldSec);
      applyShield(ball, CHAIN_TOW.allyShieldMul, CHAIN_TOW.allyShieldSec);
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
    const victims: Array<{ x: number; y: number }> = [];
    const hits: CollisionHit[] = [];
    for (const picked of pickEnemiesInRange(ball, roster, CHAIN_SCRAMBLE.range)) {
      const dmg = applySkillDamage(picked.target, ball, CHAIN_SCRAMBLE.damage);
      if (dmg) {
        hits.push(dmg);
      }
      applySilence(picked.target, CHAIN_SCRAMBLE.duration);
      picked.target.gallopCharge = 0;
      picked.target.activeRamRemain = 0;
      picked.target.vx *= CHAIN_SCRAMBLE.slowMul;
      picked.target.vy *= CHAIN_SCRAMBLE.slowMul;
      victims.push({ x: picked.target.x, y: picked.target.y });
    }
    ball.gallopCharge = Math.max(ball.gallopCharge, 0.55);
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
    if (!setFacingFrom(ball, aim.x, aim.y)) {
      return;
    }
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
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
        const aimDir = sample.hasAim ? unitVec(sample.aimX, sample.aimY) : null;
        const burstHit = detonateLeech(ball, roster, aimDir);
        if (burstHit) {
          pendingHits.push(burstHit);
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

  const applyAllyFly = (ball: BallBody, roster: readonly BallBody[], step: number): void => {
    if (effect?.kind === 'grappleFly') {
      effect.remain -= step;
      const dist = Math.hypot(effect.x - ball.x, effect.y - ball.y);
      const dir = unitVec(effect.x - ball.x, effect.y - ball.y);
      if (!dir || dist <= ARRIVE_PAD + CHAIN_TOW.flySpeed / 60 || effect.remain <= TIME_EPS) {
        openActiveRam(ball);
        ball.wallReboundReady = true;
        effect = null;
        return;
      }
      ball.vx = dir.x * CHAIN_TOW.flySpeed;
      ball.vy = dir.y * CHAIN_TOW.flySpeed;
      ball.facingX = dir.x;
      ball.facingY = dir.y;
      ball.allowOverCap = true;
      ball.frictionMul = 0;
      return;
    }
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
      const burstHit = detonateLeech(ball, roster);
      if (burstHit) {
        hits.push(burstHit);
      }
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

    applyAllyFly(ball, roster, step);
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
        openActiveRam(ball);
        ball.wallReboundReady = true;
        effect = null;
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
      applyShield(target, CHAIN_TOW.allyShieldMul, CHAIN_TOW.allyShieldSec);
      applyShield(ball, CHAIN_TOW.allyShieldMul, CHAIN_TOW.allyShieldSec);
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
