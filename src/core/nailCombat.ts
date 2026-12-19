import { clearReflect, openActiveRam, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { NAIL_PIN, NAIL_THORN } from '../heroes/nailKit';
import { spawnNailBurst } from './nailSkillFx';
import { applySkillDamage } from './skillHits';
import { unitVec } from './skillQuery';

function pushAway(target: BallBody, from: BallBody, speed: number): void {
  const dir = unitVec(target.x - from.x, target.y - from.y);
  if (!dir) {
    return;
  }
  target.vx += dir.x * speed;
  target.vy += dir.y * speed;
  target.allowOverCap = true;
}

/** 反击刺：主动窗优先反 34 + 强推 + 开撞窗；否则被主动撞立刻反 18 + 小推。 */
export function applyNailReflect(
  victim: BallBody,
  source: BallBody,
  isActiveRam: boolean,
): CollisionHit | null {
  if (victim.reflectRemain > 0 && victim.reflectArmed) {
    const hit = applySkillDamage(source, victim, victim.reflectDamage);
    victim.pveLastParriedId = source.id;
    pushAway(source, victim, NAIL_THORN.activePush);
    if (victim.reflectHealOnCounter && victim.reflectHealOnCounter > 0 && victim.inPlay && victim.hp > 0) {
      victim.hp = Math.min(victim.maxHp, victim.hp + victim.reflectHealOnCounter);
    }
    if (victim.reflectSlowOnCounter && victim.reflectSlowOnCounter > 0) {
      const mul = Math.max(0.25, 1 - victim.reflectSlowOnCounter);
      source.vx *= mul;
      source.vy *= mul;
      source.gallopCharge = 0;
    }
    openActiveRam(victim);
    if (victim.reflectOnce) {
      clearReflect(victim);
      victim.reflectHealOnCounter = 0;
      victim.reflectSlowOnCounter = 0;
    }
    spawnNailBurst({
      kind: 'thornCounter',
      ownerId: victim.id,
      x0: victim.x,
      y0: victim.y,
      x1: source.x,
      y1: source.y,
      heavy: true,
      remain: 0.4,
      life: 0.4,
    });
    return hit;
  }
  if (victim.hero !== 'nail' || !isActiveRam) {
    return null;
  }
  const hit = applySkillDamage(source, victim, NAIL_THORN.passiveDamage);
  pushAway(source, victim, NAIL_THORN.passivePush);
  victim.reflectRemain = NAIL_THORN.passiveWindow;
  victim.reflectDamage = NAIL_THORN.passiveDamage;
  victim.reflectOnce = false;
  victim.reflectArmed = false;
  spawnNailBurst({
    kind: 'thornCounter',
    ownerId: victim.id,
    x0: victim.x,
    y0: victim.y,
    x1: source.x,
    y1: source.y,
    heavy: false,
    remain: 0.36,
    life: 0.36,
  });
  return hit;
}

/** 钉壳静态铁砧重甲反刺：启用英雄底盘且披挂重甲期间，3.8 格内敌方近身击中钉壳触发 12 点铁棘反伤（0.65s 内冷）。 */
export function applyNailAnvilSpikeReflect(
  victim: BallBody,
  source: BallBody,
): CollisionHit | null {
  if (!victim.archetypeApplied || victim.hero !== 'nail' || victim.armorRemain <= 0) {
    return null;
  }
  if (!victim.inPlay || !source.inPlay || source.id === victim.id || source.invincibleRemain > 0) {
    return null;
  }
  if (victim.team && source.team && victim.team === source.team) {
    return null;
  }
  if ((victim.nailAnvilReflectIcd ?? 0) > 0) {
    return null;
  }
  if (Math.hypot(source.x - victim.x, source.y - victim.y) > 3.8) {
    return null;
  }
  victim.nailAnvilReflectIcd = 0.65;
  const hit = applySkillDamage(source, victim, 12, { isReflect: true });
  spawnNailBurst({
    kind: 'thornCounter',
    ownerId: victim.id,
    x0: victim.x,
    y0: victim.y,
    x1: source.x,
    y1: source.y,
    heavy: false,
    remain: 0.28,
    life: 0.28,
  });
  return hit;
}

/** 定锚期间（流派A破锚处刑武装）被我方主动撞或钉壳自身枪尖刺中，触发破锚额外重伤。 */
export function applyPinRamBonus(
  victim: BallBody,
  source: BallBody,
  allowSoloSpear = false,
): CollisionHit | null {
  if (victim.pinRemain <= 0 || !victim.pinShatterArmed) {
    return null;
  }
  const samePinTeam = Boolean(victim.pinnedByTeam && source.team === victim.pinnedByTeam);
  const soloNailOwner = !victim.pinnedByTeam && !victim.pinLocked && source.hero === 'nail';
  if (!samePinTeam && !soloNailOwner) {
    return null;
  }
  const byActiveRam = source.activeRamRemain > 0;
  const bySoloSpear = allowSoloSpear && source.hero === 'nail' && !victim.pinShattered;
  if (!byActiveRam && !bySoloSpear) {
    return null;
  }
  victim.pinShattered = true;
  const hit = applySkillDamage(victim, source, NAIL_PIN.allyRamExtra);
  const dir = unitVec(victim.x - source.x, victim.y - source.y) ?? { x: 1, y: 0 };
  spawnNailBurst({
    kind: 'pinShatter',
    ownerId: source.id,
    x: victim.x,
    y: victim.y,
    dirX: dir.x,
    dirY: dir.y,
    remain: 0.48,
    life: 0.48,
  });
  return hit;
}
