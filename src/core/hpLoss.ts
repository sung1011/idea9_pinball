import type { BallBody } from './ballBody';
import { BOMB_TAG_NONLETHAL_HP_RATIO } from './bombTagShared';
import type { HealPulse } from './combatFloat';
import { absorbWithShieldLayers } from './hookShield';
import { spawnMirrorRefractAbsorb } from './mirrorSkillFx';
import { royaleIncomingDamageMul } from './royalePerks';

export type HpLossOpts = {
  /** 裂镜自伤：不吃折光，避免和「自伤 24 入账」双算 */
  skipRefract?: boolean;
  /** 裂镜自伤入账量；与折光减免分路，互不叠加 */
  shatterCredit?: number;
  /** 贯甲重击：无视部分折光减伤比例（0..1） */
  penetrateRefractRatio?: number;
};

const shieldAbsorbs: HealPulse[] = [];

export function takeShieldAbsorbs(): HealPulse[] {
  if (shieldAbsorbs.length === 0) {
    return [];
  }
  const out = shieldAbsorbs.slice();
  shieldAbsorbs.length = 0;
  return out;
}

/**
 * 统一掉血：折光按「无折光会掉多少 − 实际掉多少」入账。
 * 护盾 / 叠甲应先乘进 incoming，这里只记折光自己的差额。
 * 药水护盾在折光之后吸收，不记入反照账本。
 */
export function applyHpLoss(victim: BallBody, incoming: number, opts: HpLossOpts = {}): number {
  if (victim.nonCombatNoDamage) {
    if (opts.shatterCredit != null && opts.shatterCredit > 0) {
      victim.mirrorLedger += opts.shatterCredit;
    }
    return 0;
  }
  if (incoming <= 0 || !victim.inPlay) {
    return 0;
  }
  const mitigatedIncoming = opts.skipRefract ? incoming : incoming * royaleIncomingDamageMul(victim);
  const before = victim.hp;
  const vulnMul = victim.vulnRemain && victim.vulnRemain > 0 ? (victim.vulnMul ?? 1.2) : 1;
  const scaledIncoming = mitigatedIncoming * vulnMul;
  const wouldLose = Math.min(before, scaledIncoming);
  let applied = scaledIncoming;
  if (!opts.skipRefract && victim.refractRemain > 0) {
    const pen = Math.max(0, Math.min(1, opts.penetrateRefractRatio ?? 0));
    const reduction = 0.5 * (1 - pen);
    applied = scaledIncoming * (1 - reduction);
  }
  if (opts.shatterCredit != null && opts.shatterCredit > 0) {
    victim.mirrorLedger += opts.shatterCredit;
  } else if (victim.refractRemain > 0) {
    const mitigated = wouldLose - Math.min(before, applied);
    if (mitigated > 0) {
      const ledgerCredit = mitigated * (victim.refractLedgerMul ?? 1);
      victim.mirrorLedger += ledgerCredit;
      spawnMirrorRefractAbsorb(victim.id, victim.x, victim.y, ledgerCredit);
    }
  }
  const absorbed = absorbWithShieldLayers(victim, applied);
  applied = absorbed.applied;
  if (absorbed.absorbed > 0) {
    shieldAbsorbs.push({ unitId: victim.id, amount: absorbed.absorbed, x: victim.x, y: victim.y });
  }
  const hpFloor =
    victim.bombTag && !victim.bombTag.eliminated
      ? Math.max(1, Math.round(victim.maxHp * BOMB_TAG_NONLETHAL_HP_RATIO))
      : 0;
  victim.hp = Math.max(hpFloor, victim.hp - applied);
  return before - victim.hp;
}

export function consumeMirrorLedger(ball: BallBody, cap: number): number {
  const spent = Math.min(Math.max(0, ball.mirrorLedger), Math.max(0, cap));
  ball.mirrorLedger = 0;
  return spent;
}
