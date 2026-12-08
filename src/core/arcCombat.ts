import { ARC_GRAZE, ARC_MARK } from '../heroes/arcKit';
import { spawnArcBurst } from './arcSkillFx';
import type { CollisionHit } from './collisionDamage';
import type { BallBody } from './ballBody';
import { outgoingDamageMul } from './ballBody';
import { applyHpLoss } from './hpLoss';
import { applySkillDamage } from './skillHits';
import { unitVec } from './skillQuery';

/** 刀刃荼毒：下次枪尖普攻成功掉血后加 6，然后清毒。未成功戳中不消耗。 */
export function consumeBladeVenom(source: BallBody, victim: BallBody): number {
  if (source.grazeRemain <= 0) {
    return 0;
  }
  source.grazeRemain = 0;
  source.grazeLocks.length = 0;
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
  return applyHpLoss(victim, ARC_GRAZE.extra * outgoingDamageMul(source));
}

/** 标记回响：下一次主动撞或擦伤额外 14，然后清标记。 */
export function tryEchoMark(
  victim: BallBody,
  source: BallBody,
  trigger: boolean,
): CollisionHit | null {
  if (!trigger || victim.echoMarkRemain <= 0) {
    return null;
  }
  const hit = applySkillDamage(victim, source, ARC_MARK.extra);
  victim.echoMarkRemain = 0;
  victim.echoMarkSourceId = -1;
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
): CollisionHit[] {
  const hits: CollisionHit[] = [];
  const markB = tryEchoMark(b, a, a.activeRamRemain > 0 || aSpearHit);
  if (markB) {
    hits.push(markB);
  }
  const markA = tryEchoMark(a, b, b.activeRamRemain > 0 || bSpearHit);
  if (markA) {
    hits.push(markA);
  }
  return hits;
}
