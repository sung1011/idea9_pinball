import { ARC_GRAZE, ARC_MARK } from '../heroes/arcKit';
import { spawnArcBurst } from './arcSkillFx';
import type { CollisionHit } from './collisionDamage';
import type { BallBody } from './ballBody';
import { outgoingDamageMul } from './ballBody';
import { applyHpLoss } from './hpLoss';
import { applySkillDamage } from './skillHits';
import { pickEnemiesAround, unitVec } from './skillQuery';
import { gainUltEnergy } from './ultEnergy';

/** 刀刃荼毒：下次枪尖普攻成功掉血后加 22（流派 A 绝命淬刃对半血下敌追加处决与自愈），然后清毒。 */
export function consumeBladeVenom(source: BallBody, victim: BallBody): number {
  if (source.grazeRemain <= 0) {
    return 0;
  }
  const execBonus = source.grazeExecBonus ?? 0;
  const execHeal = source.grazeExecHeal ?? 0;
  source.grazeRemain = 0;
  source.grazeLocks.length = 0;
  source.grazeExecBonus = 0;
  source.grazeExecHeal = 0;
  spawnArcBurst({
    kind: 'grazeSlash',
    ownerId: source.id,
    x0: source.x,
    y0: source.y,
    x1: victim.x,
    y1: victim.y,
    remain: 0.36,
    life: 0.36,
  });
  const lowHp = victim.hp < victim.maxHp * 0.5;
  const extra = ARC_GRAZE.extra + (lowHp ? execBonus : 0);
  const dealt = applyHpLoss(victim, extra * outgoingDamageMul(source));
  if (dealt > 0 && lowHp && execHeal > 0 && source.inPlay && source.hp > 0) {
    source.hp = Math.min(source.maxHp, source.hp + execHeal);
  }
  return dealt;
}

/** 标记回响：下一次主动撞或枪尖刺中额外 28，然后清标记（支持流派 A 刷侧闪/回能 与 流派 B 群体连锁炸伤）。 */
export function tryEchoMark(
  victim: BallBody,
  source: BallBody,
  trigger: boolean,
  roster?: readonly BallBody[],
  outExtraHits?: CollisionHit[],
): CollisionHit | null {
  if (!trigger || victim.echoMarkRemain <= 0) {
    return null;
  }
  const cdRefund = victim.echoMarkCdRefund ?? 0;
  const ultBonus = victim.echoMarkUltBonus ?? 0;
  const splashR = victim.echoMarkSplashRadius ?? 0;
  const splashD = victim.echoMarkSplashDamage ?? 0;
  const hit = applySkillDamage(victim, source, ARC_MARK.extra);
  victim.echoMarkRemain = 0;
  victim.echoMarkSourceId = -1;
  victim.echoMarkCdRefund = 0;
  victim.echoMarkUltBonus = 0;
  victim.echoMarkSplashRadius = 0;
  victim.echoMarkSplashDamage = 0;

  if (cdRefund > 0) {
    const slotRefunds = source.pendingSlotCdRefunds ?? [0, 0, 0, 0];
    slotRefunds[0] += cdRefund;
    source.pendingSlotCdRefunds = slotRefunds;
  }
  if (ultBonus > 0) {
    gainUltEnergy(source, ultBonus);
  }
  if (splashR > 0 && splashD > 0 && roster) {
    for (const { target } of pickEnemiesAround(source, roster, victim.x, victim.y, splashR)) {
      if (target.id === victim.id) {
        continue;
      }
      const sp = applySkillDamage(target, source, splashD);
      if (sp && outExtraHits) {
        outExtraHits.push(sp);
      }
    }
  }

  const dir = unitVec(victim.x - source.x, victim.y - source.y) ?? { x: 1, y: 0 };
  spawnArcBurst({
    kind: 'echoDetonate',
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

/** 碰撞结算后：主动撞窗或枪尖刺中（含掠刃毒刺）均可引爆标记回响。 */
export function applyArcOnCollision(
  a: BallBody,
  b: BallBody,
  aSpearHit = false,
  bSpearHit = false,
  roster?: readonly BallBody[],
): CollisionHit[] {
  const hits: CollisionHit[] = [];
  const markB = tryEchoMark(b, a, a.activeRamRemain > 0 || aSpearHit, roster, hits);
  if (markB) {
    hits.push(markB);
  }
  const markA = tryEchoMark(a, b, b.activeRamRemain > 0 || bSpearHit, roster, hits);
  if (markA) {
    hits.push(markA);
  }
  return hits;
}
