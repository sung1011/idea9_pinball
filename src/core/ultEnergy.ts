import { heroArchetypeOf } from '../heroes/heroArchetype';
import type { BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { HealPulse } from './combatFloat';
import { royaleUltChargeMul } from './royalePerks';
import { rallyUltChargeMul } from './ironRallyShared';

export const ULT_ENERGY_MAX = 100;
export const ULT_ENERGY_PASSIVE_PER_SEC = 2;
export const ULT_ENERGY_BONUS_PER_DAMAGE = 0.1;
export const ULT_ENERGY_BONUS_CAP_PER_SEC = 2;
export const ULT_ENERGY_TOTAL_CAP_PER_SEC = 4;

const EPS = 1e-8;

export function clearUltEnergy(ball: BallBody): void {
  ball.ultEnergy = 0;
  ball.ultCombatCredit = 0;
}

export function canSpendUlt(ball: BallBody, cost = ULT_ENERGY_MAX): boolean {
  return ball.ultEnergy + EPS >= cost;
}

export function spendUltEnergy(ball: BallBody, cost = ULT_ENERGY_MAX): boolean {
  if (!canSpendUlt(ball, cost)) {
    return false;
  }
  ball.ultEnergy = Math.max(0, ball.ultEnergy - cost);
  return true;
}

/** 技能流派直接返还/回复必杀能量（无视常规每秒回复上限，仍受满值封顶）。 */
export function gainUltEnergy(ball: BallBody, amount: number): void {
  if (!ball.inPlay || amount <= 0) {
    return;
  }
  ball.ultEnergy = Math.min(ULT_ENERGY_MAX, ball.ultEnergy + amount);
}

/** 在场才回复；死亡暂停、能量保留。战斗加成 1/10 且每秒最多 +2，总回复封顶 4/s。 */
export function tickUltEnergy(ball: BallBody, dt: number): void {
  const step = Math.max(0, dt);
  if (step <= 0 || !ball.inPlay) {
    return;
  }
  const mul = royaleUltChargeMul(ball) * rallyUltChargeMul(ball);
  const passive = ULT_ENERGY_PASSIVE_PER_SEC * step;
  const wantBonus = ball.ultCombatCredit * ULT_ENERGY_BONUS_PER_DAMAGE;
  const bonus = Math.min(wantBonus, ULT_ENERGY_BONUS_CAP_PER_SEC * step);
  ball.ultCombatCredit = Math.max(0, ball.ultCombatCredit - bonus / ULT_ENERGY_BONUS_PER_DAMAGE);
  const gain = Math.min(passive + bonus, ULT_ENERGY_TOTAL_CAP_PER_SEC * step) * mul;
  ball.ultEnergy = Math.min(ULT_ENERGY_MAX, ball.ultEnergy + gain);
}

/** 有效伤害/治疗入账：环境、自伤、无施法者不计；药水治疗不走这里。 */
export function creditUltCombat(balls: readonly BallBody[], hits: readonly CollisionHit[], heals: readonly HealPulse[] = []): void {
  for (const hit of hits) {
    if (hit.damage <= 0 || hit.environment || hit.noUltCredit || hit.sourceId === hit.victimId) {
      continue;
    }
    const source = balls.find((ball) => ball.id === hit.sourceId);
    if (source) {
      const archSkillMul =
        source.archetypeApplied && hit.hitKind === 'skill'
          ? (heroArchetypeOf(source.hero).skillUltGainMul ?? 1)
          : 1;
      source.ultCombatCredit += hit.damage * archSkillMul;
    }
  }
  for (const heal of heals) {
    if (heal.amount <= 0 || heal.sourceId == null || heal.sourceId < 0 || heal.noUltCredit) {
      continue;
    }
    const source = balls.find((ball) => ball.id === heal.sourceId);
    if (source) {
      const archSkillMul = source.archetypeApplied
        ? (heroArchetypeOf(source.hero).skillUltGainMul ?? 1)
        : 1;
      source.ultCombatCredit += heal.amount * archSkillMul;
    }
  }
}
