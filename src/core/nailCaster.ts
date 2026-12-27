import {
  applyArmor,
  applyPin,
  applyReflectWindow,
  clearReflect,
  consumeAimBreak,
  grantBonusShield,
  openActiveRam,
  skillsBlocked,
  type BallBody,
} from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { HeroId } from '../heroes/heroIds';
import {
  NAIL_ARMOR,
  NAIL_PIN,
  NAIL_RAM,
  NAIL_THORN,
  NAIL_ULT,
  nailIsDisplace,
  nailSkillCd,
  nailWindup,
} from '../heroes/nailKit';
import { RING_TRAP } from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { NAIL_ARMOR_TECH } from './hookTech';
import { triggerGearOnSkillMiss } from './gearCombat';
import { applyNailReflect, applyPinRamBonus } from './nailCombat';
import { clearNailActiveFx, setNailActiveFx, spawnNailBurst } from './nailSkillFx';
import { applyHardCc, scaleHardCc } from './hardCc';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import { tryWavePoloBall } from './poloBall';
import type { SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { applySkillDamage } from './skillHits';
import { pickEnemiesAround, pickFanEnemiesWithRadius, pickFanEnemyConeBody, unitVec } from './skillQuery';
import { setFacingFrom } from './skillStub';
import { clearNailAnchor, placeNailAnchor } from './tacticalMarkers';
import { resolveTechBranch } from './techIds';
import { flashEnemyTrapBlock, isInEnemyTrap } from './trapZones';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';
import { resolveArenaObstacles } from './wallBounce';

const EPS = 1e-8;
const TIME_EPS = 1e-7;
const TOUCH_PAD = 0.12;

type Effect =
  | { kind: 'windup'; slot: SkillSlot; remain: number; aimX: number; aimY: number }
  | {
      kind: 'dash';
      dirX: number;
      dirY: number;
      remainTime: number;
      remainDist: number;
      speed: number;
      lastX: number;
      lastY: number;
      trampledIds: Set<number>;
      pierceAll: boolean;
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

/** 钉壳施放：甲垒震退提速+碎甲铁雨、刺盾被撞反击或二段/期满破片轰击、披甲强化顶冲、钉锚单人破锚与未中铁锚路障。 */
export function createNailCaster(
  getTechs?: () => import('./techIds').CombatTechSnapshot,
): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let now = 0;
  let ownerId = -1;
  let thornElapsed = 0;
  let thornBurstPending = false;
  let pendingHits: CollisionHit[] = [];

  const bindOwner = (ball: BallBody): void => {
    ownerId = ball.id;
  };

  const startCd = (slot: SkillSlot): void => {
    cds[slot - 1] = nailSkillCd(slot);
  };

  const punishDisplace = (slot: SkillSlot, ball?: BallBody): void => {
    cds[slot - 1] = RING_TRAP.punishCd;
    aimingSlot = 0;
    effect = null;
    if (ownerId >= 0) {
      clearNailActiveFx(ownerId);
    }
    if (ball) {
      flashEnemyTrapBlock(ball);
    }
  };

  const blockedByTrap = (ball: BallBody, slot: SkillSlot): boolean => {
    return nailIsDisplace(slot) && isInEnemyTrap(ball);
  };

  const resolveArmor = (ball: BallBody, roster: readonly BallBody[]): CollisionHit[] => {
    const armorBranch = resolveTechBranch(getTechs?.(), 'nailArmor');
    const armorMul = ball.archetypeApplied ? 0.5 : NAIL_ARMOR.mul;
    const baseDur = ball.archetypeApplied ? 2.8 : NAIL_ARMOR.duration;
    const extraDur = armorBranch === 'a' ? (ball.archetypeApplied ? 0.6 : NAIL_ARMOR_TECH.extraDurationSec) : 0;
    applyArmor(ball, armorMul, baseDur + extraDur);
    if (armorBranch === 'a' && ball.inPlay) {
      const openHeal = ball.archetypeApplied ? 8 : NAIL_ARMOR_TECH.openHeal;
      ball.hp = Math.min(ball.maxHp, ball.hp + openHeal);
    }
    ball.nailArmorMendArmed = armorBranch === 'a';
    ball.armorBurstArmed = armorBranch === 'b';
    ball.armorBurstRadiusOverride = armorBranch === 'b' ? 4.2 : 0;
    const hits: CollisionHit[] = [];
    if (armorBranch === 'b') {
      ball.gallopCharge = Math.max(ball.gallopCharge, 0.55);
      const boostSpd = NAIL_ARMOR_TECH.siegeSpeed;
      const curSpd = Math.hypot(ball.vx, ball.vy);
      if (curSpd > 0.1 && curSpd < boostSpd) {
        const dir = unitVec(ball.vx, ball.vy) ?? unitVec(ball.facingX, ball.facingY);
        if (dir) {
          ball.vx = dir.x * boostSpd;
          ball.vy = dir.y * boostSpd;
          ball.allowOverCap = true;
        }
      }
      for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, NAIL_ARMOR_TECH.siegeRadius)) {
        const h = applySkillDamage(target, ball, NAIL_ARMOR_TECH.siegeOpenDamage);
        if (h) {
          hits.push(h);
        }
        const pushDir = unitVec(target.x - ball.x, target.y - ball.y);
        if (pushDir) {
          target.vx += pushDir.x * NAIL_ARMOR.openPushSpeed;
          target.vy += pushDir.y * NAIL_ARMOR.openPushSpeed;
          target.allowOverCap = true;
        }
      }
    }
    spawnNailBurst({
      kind: 'armorForge',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      remain: 0.38,
      life: 0.38,
    });
    return hits;
  };

  const resolveThorn = (ball: BallBody): void => {
    const thornBranch = resolveTechBranch(getTechs?.(), 'nailThorn');
    const win = NAIL_THORN.activeWindow + (thornBranch === 'a' ? 0.6 : 0);
    const activeDmg = ball.archetypeApplied ? 28 : NAIL_THORN.activeDamage;
    applyReflectWindow(ball, activeDmg, win, true);
    ball.reflectHealOnCounter = thornBranch === 'a' ? (ball.archetypeApplied ? 8 : 16) : 0;
    ball.reflectSlowOnCounter = thornBranch === 'a' ? 0.45 : 0;
    thornElapsed = 0;
    thornBurstPending = true;
    spawnNailBurst({
      kind: 'thornArm',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      remain: 0.32,
      life: 0.32,
    });
  };

  const fireThornShrapnel = (
    ball: BallBody,
    dirX: number,
    dirY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const thornBranch = resolveTechBranch(getTechs?.(), 'nailThorn');
    thornBurstPending = false;
    thornElapsed = 0;
    clearReflect(ball);
    const dir = unitVec(dirX, dirY) ?? unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
    const fanDeg = thornBranch === 'b' ? 95 : NAIL_THORN.burstFanDeg;
    const range = NAIL_THORN.burstRange + (thornBranch === 'b' ? 1.6 : 0);
    const halfRad = (fanDeg * Math.PI) / 360;
    const picked = pickFanEnemiesWithRadius(
      ball,
      roster,
      dir.x,
      dir.y,
      halfRad,
      range,
      0.55,
      false,
    );
    const hits: CollisionHit[] = [];
    for (const { target } of picked) {
      const dmg = applySkillDamage(target, ball, NAIL_THORN.burstDamage);
      if (dmg) {
        hits.push(dmg);
      }
      target.vx += dir.x * NAIL_THORN.burstPush;
      target.vy += dir.y * NAIL_THORN.burstPush;
      if (thornBranch === 'b') {
        target.vx *= 0.55;
        target.vy *= 0.55;
      } else {
        target.allowOverCap = true;
      }
    }
    tryWavePoloBall(ball, dir.x, dir.y, halfRad, range);
    spawnNailBurst({
      kind: 'pinShatter',
      ownerId: ball.id,
      x: ball.x + dir.x * 1.15,
      y: ball.y + dir.y * 1.15,
      dirX: dir.x,
      dirY: dir.y,
      remain: 0.42,
      life: 0.42,
    });
    return hits;
  };

  const startDash = (ball: BallBody, aimX: number, aimY: number): void => {
    const dir = unitVec(aimX, aimY);
    if (!dir) {
      return;
    }
    const ramBranch = resolveTechBranch(getTechs?.(), 'nailRam');
    let dist: number = ball.armorRemain > 0 ? NAIL_RAM.armoredDashDist : NAIL_RAM.dashDist;
    if (ramBranch === 'b') {
      dist = Math.max(dist, 4.6);
    }
    const speed = dist / NAIL_RAM.dashTime;
    effect = {
      kind: 'dash',
      dirX: dir.x,
      dirY: dir.y,
      remainTime: NAIL_RAM.dashTime,
      remainDist: dist,
      speed,
      lastX: ball.x,
      lastY: ball.y,
      trampledIds: new Set<number>(),
      pierceAll: ramBranch === 'b',
    };
    setNailActiveFx(ball.id, {
      kind: 'ramDash',
      ballId: ball.id,
      team: ball.team,
      dirX: dir.x,
      dirY: dir.y,
      remain: NAIL_RAM.dashTime,
      total: NAIL_RAM.dashTime,
    });
    ball.vx = dir.x * speed;
    ball.vy = dir.y * speed;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
    ball.suppressCombat = true;
    ball.passThroughEnemies = ramBranch === 'b';
  };

  const resolvePin = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const pinBranch = resolveTechBranch(getTechs?.(), 'nailPin');
    const dir = unitVec(aimX, aimY) ?? { x: ball.facingX, y: ball.facingY };
    const picked = pickFanEnemyConeBody(
      ball,
      roster,
      dir.x,
      dir.y,
      (NAIL_PIN.fanDeg * Math.PI) / 360,
      NAIL_PIN.range,
      false,
    );
    if (!picked) {
      if (pinBranch === 'b') {
        const hazard = placeNailAnchor(
          ball,
          ball.x + dir.x * NAIL_PIN.hazardDist,
          ball.y + dir.y * NAIL_PIN.hazardDist,
          pinBranch,
        );
        spawnNailBurst({
          kind: 'pinLaunch',
          ownerId: ball.id,
          x0: ball.x,
          y0: ball.y,
          x1: hazard.x,
          y1: hazard.y,
          hit: false,
          remain: 0.34,
          life: 0.34,
        });
        return [];
      }
      triggerGearOnSkillMiss(ball, 4, NAIL_PIN.cd);
      spawnNailBurst({
        kind: 'pinLaunch',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: ball.x + dir.x * NAIL_PIN.range,
        y1: ball.y + dir.y * NAIL_PIN.range,
        hit: false,
        remain: 0.28,
        life: 0.28,
      });
      return [];
    }
    const lastAt = picked.target.lastHardCcAt;
    const dmg = scaleHardCc(NAIL_PIN.damage, lastAt, now);
    const baseDur = pinBranch === 'a' ? 1.65 : NAIL_PIN.duration;
    const scaled = applyHardCc(picked.target, baseDur, now);
    if (pinBranch === 'b') {
      if (!picked.target.pinLocked && picked.target.pveRole !== 'boss') {
        const dx = ball.x - picked.target.x;
        const dy = ball.y - picked.target.y;
        const dist = Math.hypot(dx, dy);
        const minGap = ball.radius + picked.target.radius + 0.15;
        if (dist > minGap) {
          const pull = Math.min(1.8, dist - minGap);
          picked.target.x += (dx / dist) * pull;
          picked.target.y += (dy / dist) * pull;
          resolveArenaObstacles(picked.target);
        }
      }
      cds[2] = Math.max(0, cds[2] - 3.0);
    }
    picked.target.vx = 0;
    picked.target.vy = 0;
    applyPin(picked.target, scaled, ball.team);
    picked.target.pinShatterArmed = pinBranch === 'a';
    spawnNailBurst({
      kind: 'pinLaunch',
      ownerId: ball.id,
      x0: ball.x,
      y0: ball.y,
      x1: picked.target.x,
      y1: picked.target.y,
      hit: true,
      remain: 0.36,
      life: 0.36,
    });
    const hit = applySkillDamage(picked.target, ball, dmg);
    return hit ? [hit] : [];
  };

  const resolveUltQuake = (ball: BallBody, roster: readonly BallBody[]): CollisionHit[] => {
    const hits: CollisionHit[] = [];
    applyArmor(ball, NAIL_ULT.armorMul, NAIL_ULT.armorDuration);
    const enemies = pickEnemiesAround(ball, roster, ball.x, ball.y, NAIL_ULT.radius);
    for (const { target } of enemies) {
      const dmg = applySkillDamage(target, ball, NAIL_ULT.damage, { noUltCredit: true });
      if (dmg) {
        hits.push(dmg);
      }
      const scaled = applyHardCc(target, NAIL_ULT.pinDuration, now);
      const dx = target.x - ball.x;
      const dy = target.y - ball.y;
      const len = Math.hypot(dx, dy);
      if (len > EPS) {
        target.vx = (dx / len) * (NAIL_ULT.pushSpeed * 0.35);
        target.vy = (dy / len) * (NAIL_ULT.pushSpeed * 0.35);
      } else {
        target.vx = 0;
        target.vy = 0;
      }
      applyPin(target, scaled, ball.team);
    }
    spawnNailBurst({
      kind: 'ultQuake',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      radius: NAIL_ULT.radius,
      remain: 0.62,
      life: 0.62,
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
      return resolveArmor(ball, roster);
    }
    if (slot === 2) {
      resolveThorn(ball);
      return [];
    }
    if (slot === 3) {
      startDash(ball, aimX, aimY);
      return [];
    }
    if (slot === 5) {
      return resolveUltQuake(ball, roster);
    }
    return resolvePin(ball, aimX, aimY, roster);
  };

  const tryRelease = (ball: BallBody, sample: ActionSample, roster: readonly BallBody[]): void => {
    if (aimingSlot === 0 || (effect && effect.kind === 'windup') || skillsBlocked(ball)) {
      return;
    }
    if (effect && effect.kind === 'dash') {
      return;
    }
    const slot = aimingSlot;
    if (convoyBlocksSkillRelease(ball, slot)) {
      aimingSlot = 0;
      return;
    }
    if (slot === 5) {
      if (!canSpendUlt(ball, NAIL_ULT.energyCost)) {
        aimingSlot = 0;
        return;
      }
    } else if (cds[slot - 1] > 0) {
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
    if (slot === 5) {
      if (!spendUltEnergy(ball, NAIL_ULT.energyCost)) {
        aimingSlot = 0;
        return;
      }
    } else {
      startCd(slot);
    }
    aimingSlot = 0;
    const delay = nailWindup(slot);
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
    setNailActiveFx(ball.id, {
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
      const thornMinHold =
        resolveTechBranch(getTechs?.(), 'nailThorn') === 'b' ? 0.15 : NAIL_THORN.minHoldTime;
      if (aimingSlot === sample.skillPress) {
        tryRelease(ball, sample, roster);
      } else if (
        sample.skillPress === 2 &&
        resolveTechBranch(getTechs?.(), 'nailThorn') === 'b' &&
        thornBurstPending &&
        ball.reflectArmed &&
        ball.reflectRemain > 0 &&
        thornElapsed >= thornMinHold &&
        !(effect && (effect.kind === 'windup' || effect.kind === 'dash'))
      ) {
        const aim = aimOf(ball, sample);
        setFacingFrom(ball, aim.x, aim.y);
        pendingHits.push(...fireThornShrapnel(ball, aim.x, aim.y, roster));
        return;
      } else {
        const ready =
          sample.skillPress === 5
            ? canSpendUlt(ball, NAIL_ULT.energyCost)
            : cds[sample.skillPress - 1] <= 0;
        if (ready && !(effect && (effect.kind === 'windup' || effect.kind === 'dash'))) {
          aimingSlot = sample.skillPress;
        }
      }
    }
    if (sample.confirmRelease && aimingSlot !== 0) {
      tryRelease(ball, sample, roster);
    }
  };

  const applyDashVel = (ball: BallBody): void => {
    if (effect?.kind !== 'dash') {
      return;
    }
    // 铁砧顿撞冲锋期间免控霸体（区别于钩刺盾冲）
    ball.stunRemain = 0;
    ball.vx = effect.dirX * effect.speed;
    ball.vy = effect.dirY * effect.speed;
    ball.facingX = effect.dirX;
    ball.facingY = effect.dirY;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
    ball.suppressCombat = true;
    ball.passThroughEnemies = effect.pierceAll;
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
    if (ball.pveThornRefund) {
      ball.pveThornRefund = false;
      cds[1] = Math.min(cds[1], 1.0);
    }
    ball.frictionMul = 1;
    ball.suppressCombat = false;
    ball.passThroughEnemies = false;

    if (!ball.inPlay) {
      aimingSlot = 0;
      effect = null;
      pendingHits = [];
      thornBurstPending = false;
      thornElapsed = 0;
      clearNailActiveFx(ball.id);
      return [];
    }

    const hits: CollisionHit[] = pendingHits;
    pendingHits = [];

    if (thornBurstPending) {
      if (!ball.reflectArmed) {
        // 已被敌人碰撞触发 36 伤重型反刺
        thornBurstPending = false;
        thornElapsed = 0;
      } else {
        thornElapsed += step;
        if (ball.reflectRemain <= step + TIME_EPS) {
          if (resolveTechBranch(getTechs?.(), 'nailThorn') === 'b') {
            hits.push(...fireThornShrapnel(ball, ball.facingX, ball.facingY, roster));
          } else {
            thornBurstPending = false;
            thornElapsed = 0;
            clearReflect(ball);
            triggerGearOnSkillMiss(ball, 2, NAIL_THORN.cd);
          }
        }
      }
    }

    if (effect?.kind === 'windup') {
      effect.remain -= step;
      if (effect.remain <= TIME_EPS) {
        const { slot, aimX, aimY } = effect;
        effect = null;
        clearNailActiveFx(ball.id);
        hits.push(...finishWindup(ball, slot, aimX, aimY, roster));
      } else {
        setNailActiveFx(ball.id, {
          kind: 'windup',
          ballId: ball.id,
          team: ball.team,
          slot: effect.slot,
          remain: effect.remain,
          total: nailWindup(effect.slot),
          aimX: effect.aimX,
          aimY: effect.aimY,
        });
      }
    }

    applyDashVel(ball);
    return hits;
  };

  const afterPhysics = (
    ball: BallBody,
    dt: number,
    roster: readonly BallBody[],
    wallHit: boolean,
  ): CollisionHit[] => {
    bindOwner(ball);
    if (!ball.inPlay) {
      effect = null;
      thornBurstPending = false;
      clearNailActiveFx(ball.id);
      return [];
    }
    if (effect?.kind !== 'dash') {
      return [];
    }
    const moved = Math.hypot(ball.x - effect.lastX, ball.y - effect.lastY);
    if (moved > 0.04) {
      spawnNailBurst({
        kind: 'ramFurrow',
        ownerId: ball.id,
        x0: effect.lastX,
        y0: effect.lastY,
        x1: ball.x,
        y1: ball.y,
        dirX: effect.dirX,
        dirY: effect.dirY,
        remain: 0.52,
        life: 0.52,
      });
      effect.lastX = ball.x;
      effect.lastY = ball.y;
    }
    const ramBranch = resolveTechBranch(getTechs?.(), 'nailRam');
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
      if (dist > ball.radius + other.radius + TOUCH_PAD) {
        continue;
      }
      if (other.pveRole === 'minion' || effect.pierceAll) {
        if (!effect.trampledIds.has(other.id)) {
          effect.trampledIds.add(other.id);
          const mHit = applySkillDamage(other, ball, NAIL_RAM.damage);
          if (mHit) {
            hits.push(mHit);
          }
          other.vx += effect.dirX * 8.5;
          other.vy += effect.dirY * 8.5;
          other.allowOverCap = true;
          if (other.pveRole === 'minion') {
            other.pveTumbleRemain = Math.max(other.pveTumbleRemain ?? 0, 0.55);
          } else {
            spawnNailBurst({
              kind: 'ramImpact',
              ownerId: ball.id,
              x: (ball.x + other.x) * 0.5,
              y: (ball.y + other.y) * 0.5,
              dirX: effect.dirX,
              dirY: effect.dirY,
              remain: 0.36,
              life: 0.36,
            });
            openActiveRam(ball);
            const extra = applyPinRamBonus(other, ball, true);
            if (extra) {
              hits.push(extra);
            }
            const reflect = applyNailReflect(other, ball, true);
            if (reflect) {
              hits.push(reflect);
            }
          }
        }
        continue;
      }
      if (dist < best) {
        best = dist;
        touched = other;
      }
    }
    if (touched) {
      const dmg = applySkillDamage(touched, ball, NAIL_RAM.damage);
      if (dmg) {
        hits.push(dmg);
      }
      // 铁砧顿撞（区分钩刺长击退盾冲）：将敌骑顿停钉在钉壳身前 0.55 秒并清零冲势，方便接刺盾/定锚反打
      touched.vx = effect.dirX * 1.4;
      touched.vy = effect.dirY * 1.4;
      touched.gallopCharge = 0;
      if (touched.invincibleRemain <= 0) {
        applyPin(touched, ramBranch === 'a' ? 0.65 : 0.55, ball.team);
      }
      if (ramBranch === 'a') {
        grantBonusShield(ball, ball.archetypeApplied ? 16 : 26, ball.archetypeApplied ? 2.2 : 2.4);
        if (ball.armorRemain > 0) {
          const ext = ball.archetypeApplied ? 0.8 : 1.5;
          const cap = ball.archetypeApplied ? 4.2 : 6.0;
          ball.armorRemain = Math.min(cap, ball.armorRemain + ext);
        }
        for (const { target } of pickEnemiesAround(ball, roster, touched.x, touched.y, 3.0)) {
          if (target.id === touched.id || target.invincibleRemain > 0) {
            continue;
          }
          target.vx *= 0.25;
          target.vy *= 0.25;
          target.gallopCharge = 0;
          applyPin(target, 0.65, ball.team);
        }
      }
      spawnNailBurst({
        kind: 'ramImpact',
        ownerId: ball.id,
        x: (ball.x + touched.x) * 0.5,
        y: (ball.y + touched.y) * 0.5,
        dirX: effect.dirX,
        dirY: effect.dirY,
        remain: 0.38,
        life: 0.38,
      });
      openActiveRam(ball);
      const extra = applyPinRamBonus(touched, ball, true);
      if (extra) {
        hits.push(extra);
      }
      const reflect = applyNailReflect(touched, ball, true);
      if (reflect) {
        hits.push(reflect);
      }
      effect = null;
      ball.passThroughEnemies = false;
      clearNailActiveFx(ball.id);
      return hits;
    }
    if (wallHit) {
      effect = null;
      ball.passThroughEnemies = false;
      clearNailActiveFx(ball.id);
      return hits;
    }
    effect.remainTime -= Math.max(0, dt);
    effect.remainDist -= effect.speed * Math.max(0, dt);
    if (effect.remainTime <= TIME_EPS || effect.remainDist <= EPS) {
      effect = null;
      ball.passThroughEnemies = false;
      clearNailActiveFx(ball.id);
    } else {
      setNailActiveFx(ball.id, {
        kind: 'ramDash',
        ballId: ball.id,
        team: ball.team,
        dirX: effect.dirX,
        dirY: effect.dirY,
        remain: effect.remainTime,
        total: NAIL_RAM.dashTime,
      });
    }
    return hits;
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
      thornElapsed = 0;
      thornBurstPending = false;
      now = 0;
      if (ownerId >= 0) {
        clearNailActiveFx(ownerId);
        clearNailAnchor(ownerId);
      }
    },
    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getWindup: (): WindupInfo | null =>
      effect?.kind === 'windup' ? { slot: effect.slot, remain: effect.remain } : null,
    isHardBusy: () => !!effect && (effect.kind === 'windup' || effect.kind === 'dash'),
    isDisplacing: () => effect?.kind === 'dash',
    capSkillCd(slot, maxRemain) {
      if (cds[slot - 1] > maxRemain) {
        cds[slot - 1] = Math.max(0, maxRemain);
      }
    },
    getHero: (): HeroId => 'nail',
  };
}
