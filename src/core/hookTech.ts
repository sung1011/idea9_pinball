import { HOOK_SKILL_NAMES } from '../heroes/hookKit';
import type { HeroId } from '../heroes/heroIds';
import { skillNames } from '../heroes/kitLabels';
import type { HookTechId } from './techIds';

/** 荣耀大道技能强化：只加条件/数值增益，不改基础技能既定常量。 */
export const HOOK_PULL_TECH = {
  id: 'hookPull' as const,
  cost: 30,
  farPathRatio: 0.7,
  cdRefundRatio: 0.2,
} as const;

export const HOOK_STAB_TECH = {
  id: 'hookStab' as const,
  cost: 30,
  ticks: 3,
  interval: 1,
  damage: 6,
} as const;

export const HOOK_SHOVE_TECH = {
  id: 'hookShove' as const,
  cost: 50,
  shieldHp: 20,
  shieldSec: 2,
} as const;

export const HOOK_BRAKE_TECH = {
  id: 'hookBrake' as const,
  cost: 50,
} as const;

export const RING_GLOW_TECH = {
  id: 'ringGlow' as const,
  openBonusDamage: 8,
  extraDurationSec: 1.2,
} as const;

export const NAIL_ARMOR_TECH = {
  id: 'nailArmor' as const,
  openHeal: 14,
  extraDurationSec: 1.0,
} as const;

export const CHAIN_SHIELD_TECH = {
  id: 'chainShield' as const,
  extraDpsHeal: 4,
  extraDurationSec: 0.8,
} as const;

export const ARC_STEP_TECH = {
  id: 'arcStep' as const,
  bonusBackstabDamage: 10,
  extraRamSec: 0.25,
} as const;

export const WELL_BLAST_TECH = {
  id: 'wellBlast' as const,
  bonusPulseDamage: 4,
} as const;

export const MIRROR_REFLECT_TECH = {
  id: 'mirrorReflect' as const,
  bonusBaseDamage: 10,
  bonusCap: 12,
} as const;

export const QUAKE_LEAP_TECH = {
  id: 'quakeLeap' as const,
  cdRefundRatio: 0.25,
  bonusLandDamage: 8,
  extraLandRadius: 0.4,
} as const;

export const GALE_BLADE_TECH = {
  id: 'galeBlade' as const,
  bonusReturnDamage: 8,
  extraCatchBoostSec: 0.8,
} as const;

export type HookTechDef = {
  id: HookTechId;
  hero: HeroId;
  slot: 1 | 2 | 3 | 4;
  cost: number;
  title: string;
  name: string;
  effect: string;
};

export const HOOK_TECH_DEFS: readonly HookTechDef[] = [
  {
    id: HOOK_PULL_TECH.id,
    hero: 'hook',
    slot: 1,
    cost: HOOK_PULL_TECH.cost,
    title: '远距钩矛',
    name: HOOK_SKILL_NAMES[0],
    effect:
      '钩矛飞行路径达到最大射程 70% 命中非无敌敌方时，立即返还本次完整冷却的 20%（每次释放最多触发 1 次）。',
  },
  {
    id: HOOK_STAB_TECH.id,
    hero: 'hook',
    slot: 2,
    cost: HOOK_STAB_TECH.cost,
    title: '连刺流血',
    name: HOOK_SKILL_NAMES[1],
    effect:
      '同一次三连刺全部有效命中敌方时，第 3 刺对目标附加 3 秒流血（每秒 6 点伤害，共 18 点伤害，再次触发刷新持续时间）。',
  },
  {
    id: HOOK_SHOVE_TECH.id,
    hero: 'hook',
    slot: 3,
    cost: HOOK_SHOVE_TECH.cost,
    title: '盾冲护盾',
    name: HOOK_SKILL_NAMES[2],
    effect:
      '盾冲实际撞中非无敌敌方后立即获得 20 点护盾，持续 2 秒（每次盾冲最多触发 1 次，再次触发刷新护盾值与时长）。',
  },
  {
    id: HOOK_BRAKE_TECH.id,
    hero: 'hook',
    slot: 4,
    cost: HOOK_BRAKE_TECH.cost,
    title: '蓄势携友',
    name: HOOK_SKILL_NAMES[3],
    effect:
      '有效蓄势弹出时沿途接触存活友军即可并骑携带冲锋（跟随本次 0.25 秒主动撞窗口协同破阵，可携带多名友军）。',
  },
];

export const ROAD_ENHANCEMENT_DEFS: readonly HookTechDef[] = [
  ...HOOK_TECH_DEFS,
  {
    id: RING_GLOW_TECH.id,
    hero: 'ring',
    slot: 1,
    cost: 50,
    title: '超导辉环',
    name: skillNames('ring')[0],
    effect:
      '展开辉环瞬间的电磁脉冲爆发伤害提升 +8 点，且随身辉环磁场持续时间延长 +1.2 秒。',
  },
  {
    id: NAIL_ARMOR_TECH.id,
    hero: 'nail',
    slot: 1,
    cost: 50,
    title: '重锻甲垒',
    name: skillNames('nail')[0],
    effect:
      '披挂甲垒瞬间立即修缮回复 14 点生命值，且重甲高额减伤持续时间延长 +1.0 秒。',
  },
  {
    id: CHAIN_SHIELD_TECH.id,
    hero: 'chain',
    slot: 2,
    cost: 50,
    title: '圣律盾脉',
    name: skillNames('chain')[1],
    effect:
      '盾脉粘附敌骑汲取与空域圣盾急行持续时间均延长 +0.8 秒，粘附期间每秒生命回复额外提升 +4 点。',
  },
  {
    id: ARC_STEP_TECH.id,
    hero: 'arc',
    slot: 1,
    cost: 50,
    title: '惊雷侧闪',
    name: skillNames('arc')[0],
    effect:
      '侧闪锁定敌骑瞬移绕背时额外追加 +10 点惊雷背刺伤害，并将落地主动撞重击窗口延长 +0.25 秒。',
  },
  {
    id: WELL_BLAST_TECH.id,
    hero: 'well',
    slot: 1,
    cost: 50,
    title: '双震索爆',
    name: skillNames('well')[0],
    effect:
      '索爆每轮火麻绳震脉冲基础伤害提升 +4 点（4 轮共 +16 点，有索桩双心交叠时同步享受 +50% 共振增幅）。',
  },
  {
    id: MIRROR_REFLECT_TECH.id,
    hero: 'mirror',
    slot: 2,
    cost: 50,
    title: '棱镜反照',
    name: skillNames('mirror')[1],
    effect:
      '反照圣镜光束的基础保底伤害提升 +10 点（0 账本亦可轰出 34 点），且满账本单发伤害上限提升 +12 点至 90 点。',
  },
  {
    id: QUAKE_LEAP_TECH.id,
    hero: 'quake',
    slot: 3,
    cost: 50,
    title: '裂岳踏破',
    name: skillNames('quake')[2],
    effect:
      '踏岳腾空越过障碍物或落地命中敌骑时立即返还本次冷却的 25%，且落地重踏范围扩大 +0.4 格、伤害提升 +8 点。',
  },
  {
    id: GALE_BLADE_TECH.id,
    hero: 'gale',
    slot: 1,
    cost: 50,
    title: '疾风接刃',
    name: skillNames('gale')[0],
    effect:
      '旋镰回程割裂伤害提升 +8 点，且骑马接住飞回的风镰时额外立即重置枪尖普攻冷却并延长疾风步 +0.8 秒。',
  },
];

export function hookTechDef(id: HookTechId): HookTechDef {
  return ROAD_ENHANCEMENT_DEFS.find((item) => item.id === id) ?? HOOK_TECH_DEFS[0];
}

export function roadEnhancementForSkill(hero: HeroId, slot: number): HookTechDef | undefined {
  return ROAD_ENHANCEMENT_DEFS.find((item) => item.hero === hero && item.slot === slot);
}
