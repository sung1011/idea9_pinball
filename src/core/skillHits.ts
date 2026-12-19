import { NAIL_ARMOR } from '../heroes/nailKit';
import { outgoingDamageMul, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { applyHpLoss, type HpLossOpts } from './hpLoss';
import { spawnNailBurst } from './nailSkillFx';
import { royaleSkillDamageMul } from './royalePerks';

export type SkillDamageOpts = HpLossOpts & {
  /** 裂镜自伤：允许打自己，仍走无敌 / 击破 / 回场。 */
  allowSelf?: boolean;
  /** 沉磁井等独立场圈：施法者阵亡/无敌仍可结算，只看受击方无敌。 */
  allowOfflineSource?: boolean;
  /** 必杀直伤：不给施法者回充能量 */
  noUltCredit?: boolean;
  /** 贯甲重击：无视目标护盾/叠甲/折光减伤比例（0..1） */
  penetrateMitigationRatio?: number;
  /** 反伤标记：避免反伤彼此递归 */
  isReflect?: boolean;
};

/** 技能直伤：不走枪尖门闩 / 碰撞公式。无敌或同队不结算（自伤除外）；吃护盾减伤与钉壳叠甲技能减伤（不判破甲）。 */
export function applySkillDamage(
  victim: BallBody,
  source: BallBody,
  damage: number,
  opts: SkillDamageOpts = {},
): CollisionHit | null {
  if (damage <= 0 || !victim.inPlay) {
    return null;
  }
  if (!opts.allowOfflineSource && !source.inPlay) {
    return null;
  }
  if (victim.invincibleRemain > 0) {
    return null;
  }
  if (!opts.allowOfflineSource && source.invincibleRemain > 0) {
    return null;
  }
  const selfHit = victim.id === source.id;
  if (selfHit && !opts.allowSelf) {
    return null;
  }
  if (!selfHit && victim.team && source.team && victim.team === source.team) {
    return null;
  }
  const pen = Math.max(0, Math.min(1, opts.penetrateMitigationRatio ?? 0));
  const rawShieldMul = !selfHit && victim.shieldRemain > 0 ? victim.shieldMul : 1;
  const shieldMul = 1 - (1 - rawShieldMul) * (1 - pen);
  const rawArmorSkillMul =
    !selfHit && victim.armorRemain > 0
      ? 1 - (1 - victim.armorMul) * NAIL_ARMOR.skillReductionScale
      : 1;
  const armorSkillMul = 1 - (1 - rawArmorSkillMul) * (1 - pen);
  const nailAnvilMul =
    !selfHit &&
    !opts.isReflect &&
    victim.archetypeApplied &&
    victim.hero === 'nail' &&
    Math.hypot(victim.vx, victim.vy) <= 3.8
      ? 0.85
      : 1;
  const applied = applyHpLoss(
    victim,
    damage *
      shieldMul *
      armorSkillMul *
      nailAnvilMul *
      outgoingDamageMul(source) *
      (selfHit ? 1 : royaleSkillDamageMul(source, victim)),
    pen > 0 ? { ...opts, penetrateRefractRatio: pen } : opts,
  );
  if (applied <= 0) {
    return null;
  }
  // 钉壳静态铁砧重甲反刺：披甲期间遭 3.8 格内敌方近身技能命中反震 12 点铁棘伤（0.65s 内冷）
  if (
    !opts.isReflect &&
    !selfHit &&
    victim.archetypeApplied &&
    victim.hero === 'nail' &&
    victim.armorRemain > 0 &&
    source.inPlay &&
    source.invincibleRemain <= 0 &&
    (victim.nailAnvilReflectIcd ?? 0) <= 0 &&
    Math.hypot(source.x - victim.x, source.y - victim.y) <= 3.8
  ) {
    victim.nailAnvilReflectIcd = 0.65;
    applyHpLoss(source, 12);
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
  }
  return {
    victimId: victim.id,
    sourceId: source.id,
    victimLabel: victim.label,
    sourceLabel: source.label,
    damage: applied,
    knockback: 0,
    relSpeed: 0,
    threshold: 0,
    hitKind: 'skill',
    noUltCredit: opts.noUltCredit || undefined,
  };
}
