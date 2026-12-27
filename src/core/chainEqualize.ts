import type { BallBody } from './ballBody';
import { spawnChainBurst } from './chainSkillFx';
import type { CollisionHit } from './collisionDamage';
import type { HealPulse } from './combatFloat';
import { CHAIN_ULT } from '../heroes/chainKit';

const EPS = 1e-8;
const TIME_EPS = 1e-7;
const FLASH_LIFE = 0.22;

export type EqualizeFlash = {
  ownerId: number;
  x: number;
  y: number;
  radius: number;
  remain: number;
  life: number;
};

const flashes: EqualizeFlash[] = [];
const pendingHeals: HealPulse[] = [];
const pendingHits: CollisionHit[] = [];

export function resetChainEqualize(): void {
  flashes.length = 0;
  pendingHeals.length = 0;
  pendingHits.length = 0;
}

export function listEqualizeFlashes(): EqualizeFlash[] {
  return flashes.filter((flash) => flash.remain > TIME_EPS);
}

export function tickEqualizeFlashes(dt: number): void {
  const step = Math.max(0, dt);
  if (step <= 0 || flashes.length === 0) {
    return;
  }
  for (let i = flashes.length - 1; i >= 0; i -= 1) {
    flashes[i].remain -= step;
    if (flashes[i].remain <= TIME_EPS) {
      flashes.splice(i, 1);
    }
  }
}

/** 额外 10% 实际回血脉冲；均血调生命本身不走这里。 */
export function takeChainEqualizeHeals(): HealPulse[] {
  if (pendingHeals.length === 0) {
    return [];
  }
  const out = pendingHeals.slice();
  pendingHeals.length = 0;
  return out;
}

/** 均血神圣裁决对敌实际扣血事件（支持直接斩杀结算击杀/赏金，且标 noUltCredit 不自回充）。 */
export function takeChainEqualizeHits(): CollisionHit[] {
  if (pendingHits.length === 0) {
    return [];
  }
  const out = pendingHits.slice();
  pendingHits.length = 0;
  return out;
}

export function isChainUltParticipant(
  caster: Pick<BallBody, 'x' | 'y'>,
  ball: Pick<BallBody, 'x' | 'y' | 'inPlay' | 'hp' | 'invincibleRemain'>,
): boolean {
  if (!ball.inPlay || ball.hp <= 0) {
    return false;
  }
  if (ball.invincibleRemain > 0) {
    return false;
  }
  return Math.hypot(ball.x - caster.x, ball.y - caster.y) <= CHAIN_ULT.radius + EPS;
}

export function chainHpRatio(ball: Pick<BallBody, 'hp' | 'maxHp'>): number {
  if (ball.maxHp <= 0) {
    return 0;
  }
  return ball.hp / ball.maxHp;
}

/** 百分比算术平均，不按最大生命加权。 */
export function chainEqualizeAvg(ratios: readonly number[]): number {
  if (ratios.length === 0) {
    return 0;
  }
  let sum = 0;
  for (const ratio of ratios) {
    sum += ratio;
  }
  return sum / ratios.length;
}

function isAllyOf(caster: Pick<BallBody, 'id' | 'team'>, ball: Pick<BallBody, 'id' | 'team'>): boolean {
  if (ball.id === caster.id) {
    return true;
  }
  return !!caster.team && !!ball.team && caster.team === ball.team;
}

function spawnFlash(caster: Pick<BallBody, 'id' | 'x' | 'y'>): void {
  flashes.push({
    ownerId: caster.id,
    x: caster.x,
    y: caster.y,
    radius: CHAIN_ULT.radius,
    remain: FLASH_LIFE,
    life: FLASH_LIFE,
  });
}

/**
 * 以施法者当前位置为圆心立刻结算一次：
 * 1. 先快照百分比求均血线：若圈内存在生命比例低于均血线的我方单位，则我方共享均血；若无受援低血友军（单挑/赏金混战），我方绝不自损掉血；
 * 2. 敌方单位：取「均血下调扣血（上限 90）」与「保底神圣裁决直伤（42）」中的较高扣血量，直接穿盾扣减生命（可直接打到 0 血斩杀并记入击杀归属，不触发受击反伤，不自回充必杀能量）；
 * 3. 最后为圈内我方含本人回复 10% 最大生命（截满）。
 */
export function applyChainEqualize(caster: BallBody, roster: readonly BallBody[]): HealPulse[] {
  spawnFlash(caster);
  const participants = roster.filter((ball) => isChainUltParticipant(caster, ball));
  spawnChainBurst({
    kind: 'ultEqualize',
    ownerId: caster.id,
    x: caster.x,
    y: caster.y,
    radius: CHAIN_ULT.radius,
    participants: participants.map((ball) => ({
      x: ball.x,
      y: ball.y,
      isAlly: isAllyOf(caster, ball),
    })),
    remain: 0.56,
    life: 0.56,
  });
  const avg = chainEqualizeAvg(participants.map(chainHpRatio));
  const allies = participants.filter((ball) => isAllyOf(caster, ball));
  const hasLowerAlly = allies.some((ball) => chainHpRatio(ball) + EPS < avg);

  const maxEnemyDrop = caster.archetypeApplied ? 65 : CHAIN_ULT.maxEnemyDrop;
  const minEnemyDamage = caster.archetypeApplied ? 32 : CHAIN_ULT.minEnemyDamage;
  const allyHealRatio = caster.archetypeApplied ? 0.06 : CHAIN_ULT.allyHealRatio;

  for (const ball of participants) {
    const avgHp = Math.min(ball.maxHp, Math.max(0, ball.maxHp * avg));
    if (isAllyOf(caster, ball)) {
      ball.hp = hasLowerAlly ? avgHp : Math.max(ball.hp, avgHp);
    } else {
      const before = ball.hp;
      const eqDrop = Math.min(maxEnemyDrop, Math.max(0, before - avgHp));
      const drop = Math.min(before, Math.max(minEnemyDamage, eqDrop));
      ball.hp = Math.max(0, before - drop);
      const actualLost = before - ball.hp;
      if (actualLost > 0) {
        pendingHits.push({
          victimId: ball.id,
          sourceId: caster.id,
          victimLabel: ball.label,
          sourceLabel: caster.label,
          damage: actualLost,
          knockback: 0,
          relSpeed: 0,
          threshold: 0,
          hitKind: 'skill',
          noUltCredit: true,
        });
      }
    }
  }
  const heals: HealPulse[] = [];
  for (const ball of participants) {
    if (!isAllyOf(caster, ball)) {
      continue;
    }
    const before = ball.hp;
    ball.hp = Math.min(ball.maxHp, ball.hp + ball.maxHp * allyHealRatio);
    const gained = ball.hp - before;
    if (gained > 0) {
      heals.push({
        unitId: ball.id,
        amount: gained,
        x: ball.x,
        y: ball.y,
        sourceId: caster.id,
        noUltCredit: true,
      });
    }
  }
  pendingHeals.push(...heals);
  return heals;
}
