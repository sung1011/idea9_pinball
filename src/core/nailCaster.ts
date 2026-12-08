import {
  applyArmor,
  applyPin,
  applyReflectWindow,
  consumeAimBreak,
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
import { applyNailReflect, applyPinRamBonus } from './nailCombat';
import { clearNailActiveFx, setNailActiveFx, spawnNailBurst } from './nailSkillFx';
import { applyHardCc, scaleHardCc } from './hardCc';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import type { SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { applySkillDamage } from './skillHits';
import { pickEnemiesAround, pickFanEnemyConeBody, unitVec } from './skillQuery';
import { setFacingFrom } from './skillStub';
import { flashEnemyTrapBlock, isInEnemyTrap } from './trapZones';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';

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

/** 钉壳施放：按下进瞄可无限持有；释放后才走前摇，再出效果。 */
export function createNailCaster(): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let now = 0;
  let ownerId = -1;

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

  const resolveArmor = (ball: BallBody): void => {
    applyArmor(ball, NAIL_ARMOR.mul, NAIL_ARMOR.duration);
    spawnNailBurst({
      kind: 'armorForge',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      remain: 0.38,
      life: 0.38,
    });
  };

  const resolveThorn = (ball: BallBody): void => {
    applyReflectWindow(ball, NAIL_THORN.activeDamage, NAIL_THORN.activeWindow, true);
    spawnNailBurst({
      kind: 'thornArm',
      ownerId: ball.id,
      x: ball.x,
      y: ball.y,
      remain: 0.32,
      life: 0.32,
    });
  };

  const startDash = (ball: BallBody, aimX: number, aimY: number): void => {
    const dir = unitVec(aimX, aimY);
    if (!dir) {
      return;
    }
    const speed = NAIL_RAM.dashDist / NAIL_RAM.dashTime;
    effect = {
      kind: 'dash',
      dirX: dir.x,
      dirY: dir.y,
      remainTime: NAIL_RAM.dashTime,
      remainDist: NAIL_RAM.dashDist,
      speed,
      lastX: ball.x,
      lastY: ball.y,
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
  };

  const resolvePin = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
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
      cds[3] = Math.min(cds[3], NAIL_PIN.missCd);
      spawnNailBurst({
        kind: 'pinLaunch',
        ownerId: ball.id,
        x0: ball.x,
        y0: ball.y,
        x1: ball.x + dir.x * (NAIL_PIN.range * 0.55),
        y1: ball.y + dir.y * (NAIL_PIN.range * 0.55),
        hit: false,
        remain: 0.28,
        life: 0.28,
      });
      return [];
    }
    const lastAt = picked.target.lastHardCcAt;
    const dmg = scaleHardCc(NAIL_PIN.damage, lastAt, now);
    const scaled = applyHardCc(picked.target, NAIL_PIN.duration, now);
    picked.target.vx = 0;
    picked.target.vy = 0;
    applyPin(picked.target, scaled, ball.team);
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
      resolveArmor(ball);
      return [];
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
      finishWindup(ball, slot, ball.facingX, ball.facingY, roster);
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
      if (aimingSlot === sample.skillPress) {
        tryRelease(ball, sample, roster);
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
    ball.vx = effect.dirX * effect.speed;
    ball.vy = effect.dirY * effect.speed;
    ball.facingX = effect.dirX;
    ball.facingY = effect.dirY;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
    ball.suppressCombat = true;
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
    ball.frictionMul = 1;
    ball.suppressCombat = false;

    if (!ball.inPlay) {
      aimingSlot = 0;
      effect = null;
      clearNailActiveFx(ball.id);
      return [];
    }

    const hits: CollisionHit[] = [];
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
      const dmg = applySkillDamage(touched, ball, NAIL_RAM.damage);
      if (dmg) {
        hits.push(dmg);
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
      const extra = applyPinRamBonus(touched, ball);
      if (extra) {
        hits.push(extra);
      }
      const reflect = applyNailReflect(touched, ball, true);
      if (reflect) {
        hits.push(reflect);
      }
      effect = null;
      clearNailActiveFx(ball.id);
      return hits;
    }
    if (wallHit) {
      effect = null;
      clearNailActiveFx(ball.id);
      return [];
    }
    effect.remainTime -= Math.max(0, dt);
    effect.remainDist -= effect.speed * Math.max(0, dt);
    if (effect.remainTime <= TIME_EPS || effect.remainDist <= EPS) {
      effect = null;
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
      now = 0;
      if (ownerId >= 0) {
        clearNailActiveFx(ownerId);
      }
    },
    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getWindup: (): WindupInfo | null =>
      effect?.kind === 'windup' ? { slot: effect.slot, remain: effect.remain } : null,
    isHardBusy: () => !!effect && (effect.kind === 'windup' || effect.kind === 'dash'),
    isDisplacing: () => effect?.kind === 'dash',
    getHero: (): HeroId => 'nail',
  };
}
