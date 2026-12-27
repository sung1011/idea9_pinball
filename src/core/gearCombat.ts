import { grantBonusShield, heroBaseMaxHp, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { HealPulse } from './combatFloat';
import type { KnockoutNotice } from './matchSession';
import { gainUltEnergy } from './ultEnergy';
import type { GearCombatModifiers } from './knightGear';

export type GearCombatFloatTag = {
  x: number;
  y: number;
  text: string;
  color: number;
  scaleMul?: number;
};

export type GearCombatFrameOut = {
  heals: HealPulse[];
  tags: GearCombatFloatTag[];
};

/**
 * 将已编译好的战具战斗修正挂载到战马身上（非 PvE 杂兵单位同步应用最大血量与初始必杀能量）。
 */
export function attachGearModsToBall(
  ball: BallBody,
  mods: GearCombatModifiers | undefined,
  opts: { resetHp?: boolean; applyStartUlt?: boolean } = {},
): void {
  ball.gearMods = mods;
  ball.gearReboundCritRemain = 0;
  ball.gearUltBuffRemain = 0;
  ball.gearAegisUsed = false;
  if (!ball.pveRole) {
    const nextMaxHp = heroBaseMaxHp(ball) + (mods?.maxHpFlat ?? 0);
    ball.maxHp = nextMaxHp;
    if (opts.resetHp) {
      ball.hp = nextMaxHp;
    } else if (ball.hp > nextMaxHp) {
      ball.hp = nextMaxHp;
    }
  }
  if (opts.applyStartUlt && mods && mods.startUlt > 0) {
    ball.ultEnergy = Math.max(ball.ultEnergy, mods.startUlt);
  }
}

/**
 * 结算每帧战斗事件对应的圣徽战具机制：
 * 1) 战神怒火徽：单次受 ≥20 伤害时激怒回充必杀能量；
 * 2) 不屈荆棘章：每条命首次跌破 35% 血量时自动震退周身敌骑并获得应急护盾；
 * 3) 凯旋饮血爵：击破敌骑立即回血并赋 2.2s 凯旋护盾。
 */
export function processGearCombatFrame(
  balls: readonly BallBody[],
  hits: readonly CollisionHit[],
  knockouts: readonly KnockoutNotice[],
): GearCombatFrameOut {
  const heals: HealPulse[] = [];
  const tags: GearCombatFloatTag[] = [];
  const live = balls.filter((b) => b.inPlay);

  // 1) 受击激怒回能（战神怒火徽）
  for (const hit of hits) {
    if (hit.damage < 20 || hit.sourceId === hit.victimId) {
      continue;
    }
    const victim = balls.find((b) => b.id === hit.victimId);
    const wrath = victim?.gearMods?.wrathUltOnHit ?? 0;
    if (victim && victim.inPlay && wrath > 0) {
      gainUltEnergy(victim, wrath);
    }
  }

  // 2) 首次跌破 35% 血量应急荆棘盾（不屈荆棘章）
  for (const ball of live) {
    const mods = ball.gearMods;
    if (!mods || mods.aegisShieldHp <= 0 || ball.gearAegisUsed) {
      continue;
    }
    if (ball.hp > 0 && ball.hp <= ball.maxHp * 0.35) {
      ball.gearAegisUsed = true;
      grantBonusShield(ball, mods.aegisShieldHp, 1.8);
      const radius = Math.max(2.4, mods.aegisPushRadius);
      for (const other of live) {
        if (other.id === ball.id || other.invincibleRemain > 0) {
          continue;
        }
        if (ball.team && other.team && ball.team === other.team) {
          continue;
        }
        const dx = other.x - ball.x;
        const dy = other.y - ball.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= radius + other.radius) {
          const nx = dist > 1e-6 ? dx / dist : 1;
          const ny = dist > 1e-6 ? dy / dist : 0;
          const kbResist = Math.min(
            0.55,
            (other.gearMods?.kbResistPct ?? 0) + (other.mountMods?.kbResistPct ?? 0),
          );
          const push = 4.6 * (1 - kbResist);
          other.vx += nx * push;
          other.vy += ny * push;
        }
      }
      tags.push({
        x: ball.x,
        y: ball.y - 0.5,
        text: `不屈护盾 +${Math.round(mods.aegisShieldHp)}`,
        color: 0xffd166,
        scaleMul: 1.15,
      });
    }
  }

  // 3) 击破回血与凯旋护盾（凯旋饮血爵）
  for (const ko of knockouts) {
    if (ko.sourceId < 0 || ko.sourceId === ko.victimId) {
      continue;
    }
    const killer = balls.find((b) => b.id === ko.sourceId);
    const mods = killer?.gearMods;
    if (!killer || !killer.inPlay || !mods || mods.killHealHp <= 0) {
      continue;
    }
    const before = killer.hp;
    killer.hp = Math.min(killer.maxHp, killer.hp + mods.killHealHp);
    const gained = killer.hp - before;
    if (mods.killShieldHp > 0) {
      grantBonusShield(killer, mods.killShieldHp, 2.2);
    }
    if (gained > 0) {
      heals.push({
        unitId: killer.id,
        amount: gained,
        x: killer.x,
        y: killer.y,
        sourceId: killer.id,
        noUltCredit: true,
      });
    }
    tags.push({
      x: killer.x,
      y: killer.y - 0.55,
      text: `饮血 +${Math.round(mods.killHealHp)}`,
      color: 0x6ee7b7,
      scaleMul: 1.12,
    });
  }

  return { heals, tags };
}

/** 施放必杀技瞬间触发余震共鸣石 / 炽星协鸣：全普通技能回冷 + 3.5s 枪尖增伤。 */
export function triggerGearOnUltCast(ball: BallBody): GearCombatFloatTag | null {
  const mods = ball.gearMods;
  if (!ball.inPlay || !mods || (mods.ultCdRefundSec <= 0 && mods.postUltDmgPct <= 0)) {
    return null;
  }
  if (mods.ultCdRefundSec > 0) {
    ball.pendingCdRefund += mods.ultCdRefundSec;
  }
  if (mods.postUltDmgPct > 0 || mods.ultCdRefundSec > 0) {
    ball.gearUltBuffRemain = Math.max(ball.gearUltBuffRemain ?? 0, 3.5);
  }
  return {
    x: ball.x,
    y: ball.y - 0.55,
    text:
      mods.ultCdRefundSec > 0
        ? `余震 -${mods.ultCdRefundSec.toFixed(1)}s`
        : `炽星增伤 +${Math.round(mods.postUltDmgPct * 100)}%`,
    color: 0xc4b5fd,
    scaleMul: 1.15,
  };
}

/** 主动技能挥空/未命中敌骑时触发余韵返冷章：按比例返还该槽位冷却，并武装 3s 下次枪尖追击增伤。 */
export function triggerGearOnSkillMiss(
  ball: BallBody,
  slot: 1 | 2 | 3 | 4,
  fullCdSec: number,
): number {
  const mods = ball.gearMods;
  if (!ball.inPlay || !mods || mods.missCdRefundRatio <= 0 || fullCdSec <= 0) {
    return 0;
  }
  const refund = fullCdSec * mods.missCdRefundRatio;
  const q = ball.pendingSlotCdRefunds ?? [0, 0, 0, 0];
  q[slot - 1] += refund;
  ball.pendingSlotCdRefunds = q;
  if (mods.missFollowDmgPct > 0) {
    ball.gearMissFollowRemain = Math.max(ball.gearMissFollowRemain ?? 0, 3.0);
  }
  return refund;
}
