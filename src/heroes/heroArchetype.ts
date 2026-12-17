import type { SkillSlot } from '../input/actionTypes';
import type { HeroId } from './heroIds';

export type HeroArchetypeId = 'heavy' | 'light' | 'balanced' | 'arcane';

export type NormalSkillSlot = 1 | 2 | 3 | 4;
export type DisplayActiveSlot = 1 | 2 | 3;

export type HeroArchetypeSpec = {
  id: HeroArchetypeId;
  label: string;
  shortLabel: string;
  tagline: string;
  /** 基础满血（格/点） */
  maxHp: number;
  /** 物理碰撞质量权重（1.0 为基准，决定球球互撞时的速度交换与推挤占比） */
  mass: number;
  /** 身体碰撞圆半径（格，1.0 为基准） */
  radius: number;
  /** 常态极速上限（格/秒，8.0 为基准） */
  speedCap: number;
  /** 高速冲锋/压弯转向角速度倍率 */
  turnScale: number;
  /** 低速/收步转向角速度倍率 */
  lowSpeedTurnScale: number;
  /** 大角度勒马急刹缓冲速率倍率（>1 掉头更干脆，<1 重骑更沉稳） */
  uTurnBrakeScale: number;
  /** 基础枪尖普攻冷却（秒） */
  spearCd: number;
  /** 常规枪尖普攻单次伤害上限 */
  spearDamageCap: number;
  /** 主动撞窗内枪尖破限伤害上限 */
  activeRamCap: number;
  /** 承受敌方普攻击退倍率（<1 抗击退，>1 更易被重骑弹开） */
  knockbackTakenMul: number;
  /** 同帧拼枪压制额外动量加权 */
  joustPowerBonus: number;
  /** 选人界面三项可视化底盘条（0..100） */
  bars: {
    armor: number;
    speed: number;
    agility: number;
  };
};

export const HERO_ARCHETYPES: Readonly<Record<HeroArchetypeId, HeroArchetypeSpec>> = {
  heavy: {
    id: 'heavy',
    label: '重装战犀',
    shortLabel: '重装',
    tagline: '高血量重甲大质量，正面撞飞轻骑且天然抗击退',
    maxHp: 355,
    mass: 1.35,
    radius: 1.08,
    speedCap: 7.4,
    turnScale: 0.85,
    lowSpeedTurnScale: 0.9,
    uTurnBrakeScale: 0.9,
    spearCd: 1.7,
    spearDamageCap: 27,
    activeRamCap: 38,
    knockbackTakenMul: 0.75,
    joustPowerBonus: 0.85,
    bars: { armor: 94, speed: 56, agility: 52 },
  },
  light: {
    id: 'light',
    label: '疾速轻骑',
    shortLabel: '轻骑',
    tagline: '高极速快掉头与高频轻刺，绕背游击拉扯拉满',
    maxHp: 260,
    mass: 0.78,
    radius: 0.94,
    speedCap: 8.7,
    turnScale: 1.35,
    lowSpeedTurnScale: 1.35,
    uTurnBrakeScale: 1.25,
    spearCd: 1.15,
    spearDamageCap: 18,
    activeRamCap: 29,
    knockbackTakenMul: 1.12,
    joustPowerBonus: -0.25,
    bars: { armor: 48, speed: 95, agility: 94 },
  },
  balanced: {
    id: 'balanced',
    label: '均衡枪骑',
    shortLabel: '均衡',
    tagline: '经典骑士标杆身板与标准冲锋节奏，拼枪全能稳健',
    maxHp: 300,
    mass: 1.0,
    radius: 1.0,
    speedCap: 8.0,
    turnScale: 1.0,
    lowSpeedTurnScale: 1.0,
    uTurnBrakeScale: 1.0,
    spearCd: 1.45,
    spearDamageCap: 22,
    activeRamCap: 34,
    knockbackTakenMul: 1.0,
    joustPowerBonus: 0.4,
    bars: { armor: 72, speed: 76, agility: 72 },
  },
  arcane: {
    id: 'arcane',
    label: '异能控场',
    shortLabel: '异能',
    tagline: '低速灵巧走位 + 普攻附带职业异能特效，擅控场与连锁反应',
    maxHp: 285,
    mass: 0.92,
    radius: 0.98,
    speedCap: 7.9,
    turnScale: 1.05,
    lowSpeedTurnScale: 1.2,
    uTurnBrakeScale: 1.08,
    spearCd: 1.5,
    spearDamageCap: 19,
    activeRamCap: 30,
    knockbackTakenMul: 1.0,
    joustPowerBonus: 0,
    bars: { armor: 64, speed: 72, agility: 82 },
  },
};

export type HeroPassiveSpec = {
  /** 对应原 1..4 规范槽位（无损复用原图标、流派 TechId 与双分支配置） */
  canonicalSlot: NormalSkillSlot;
  name: string;
  short: string;
  icdSec: number;
  summary: string;
  detail: string;
};

export type HeroKitProfile = {
  hero: HeroId;
  archetype: HeroArchetypeId;
  /** 战斗界面 1 / 2 / 3 键对应的底层规范技能槽位 */
  activeSlots: readonly [NormalSkillSlot, NormalSkillSlot, NormalSkillSlot];
  /** 必杀底层规范槽位（恒为 5，界面快捷键为 4 / Space） */
  ultSlot: 5;
  passive: HeroPassiveSpec;
  /** 异能/职业普攻附带特性简述 */
  spearTrait: string;
};

export const HERO_KIT_PROFILES: Readonly<Record<HeroId, HeroKitProfile>> = {
  hook: {
    hero: 'hook',
    archetype: 'balanced',
    activeSlots: [1, 2, 3],
    ultSlot: 5,
    passive: {
      canonicalSlot: 4,
      name: '蓄势弹射',
      short: '蓄势',
      icdSec: 6.0,
      summary: '勒马回正或拼枪获胜自动弹射开撞窗',
      detail:
        '大角度勒马急刹 ≥0.32 秒后回正出枪，或同帧拼枪压制获胜时，自动爆发高速冲刺并开启主动撞重击窗口（内冷 6 秒；拼枪获胜额外返还【钩矛】1.5 秒冷却）。双流派同步赋予携带友军冲锋或孤狼瞬爆弹。',
    },
    spearTrait: '拼枪压制优胜额外返还【钩矛】1.5s 冷却',
  },
  ring: {
    hero: 'ring',
    archetype: 'arcane',
    activeSlots: [2, 3, 4],
    ultSlot: 5,
    passive: {
      canonicalSlot: 1,
      name: '超导辉环',
      short: '辉环',
      icdSec: 7.5,
      summary: '撞墙折返或施法自动展开随身磁环',
      detail:
        '撞墙/撞柱折返或施放任意主动技能时，自动爆发磁震并展开随身辉环磁场（持续磁灼并磁阻减速敌军，内冷 7.5 秒）。双流派同步切换为超导强脉冲或聚磁涡旋吸拉。',
    },
    spearTrait: '枪尖戳中额外附加微磁斥推',
  },
  chain: {
    hero: 'chain',
    archetype: 'arcane',
    activeSlots: [2, 3, 4],
    ultSlot: 5,
    passive: {
      canonicalSlot: 1,
      name: '圣律愈链',
      short: '愈链',
      icdSec: 6.5,
      summary: '自动牵连近旁友军回血或灼烧敌骑',
      detail:
        '自动向 6.2 格内最虚弱友军（持续回血提速）或最近敌骑（持续灼烧并转化生命回自身）牵起圣光愈链（内冷 6.5 秒）。双流派同步切换为圣泉双链或裁决炎链。',
    },
    spearTrait: '枪尖戳中敌骑同时脉冲治疗近旁友军',
  },
  nail: {
    hero: 'nail',
    archetype: 'heavy',
    activeSlots: [2, 3, 4],
    ultSlot: 5,
    passive: {
      canonicalSlot: 1,
      name: '玄甲铁垒',
      short: '甲垒',
      icdSec: 8.5,
      summary: '高速首撞免退，受重创自动披甲迸铁雨',
      detail:
        '冲锋蓄势 ≥60% 时首次对抗减免 50% 撞击弹退；受到敌方重击或施放主动技时自动披挂重甲减伤，结束回血并迸发碎甲铁雨（内冷 8.5 秒）。双流派同步切换为重锻自愈或攻城尖甲。',
    },
    spearTrait: '重甲蓄势压制，高单次破限重击',
  },
  arc: {
    hero: 'arc',
    archetype: 'light',
    activeSlots: [1, 3, 4],
    ultSlot: 5,
    passive: {
      canonicalSlot: 2,
      name: '雷刃淬毒',
      short: '掠刃',
      icdSec: 5.5,
      summary: '施放位移或每 5.5s 刷新枪尖淬毒背刺',
      detail:
        '每 5.5 秒或施放【侧闪 / 虚影】后自动重置枪尖冷却并为枪刃淬毒，下次枪尖命中额外 +22 爆发伤；从敌骑侧后方 ±75° 戳中更触发背刺暴击与短加速。双流派同步赋予残血斩杀或环身雷弧。',
    },
    spearTrait: '高频快刺 + 侧背刺触发额外暴击',
  },
  well: {
    hero: 'well',
    archetype: 'balanced',
    activeSlots: [2, 3, 4],
    ultSlot: 5,
    passive: {
      canonicalSlot: 1,
      name: '双心索爆',
      short: '索爆',
      icdSec: 7.0,
      summary: '立桩/易位/绊马自动双心共振爆破',
      detail:
        '身处己方索桩 5.5 格内移速与转向大增；每当立起索桩、完成易位或回索绊倒敌骑时，在自身与索桩处自动引爆双心绳阵脉冲爆炸（双圈交叠额外 +50% 伤，内冷 7 秒）。双流派同步切换双震轰炸或聚心震晕。',
    },
    spearTrait: '近桩 5.5 格常驻游猎加速与高敏转向',
  },
  mirror: {
    hero: 'mirror',
    archetype: 'arcane',
    activeSlots: [2, 3, 4],
    ultSlot: 5,
    passive: {
      canonicalSlot: 1,
      name: '圣镜折光',
      short: '折光',
      icdSec: 7.0,
      summary: '受重伤自动折光减半入账并回闪',
      detail:
        '天生持有反照账本：单次承受 ≥18 伤害时自动触发 2.2 秒圣镜折光（承伤减半记入账本，结束迸发棱镜回闪，内冷 7 秒），普攻命中亦稳步蓄账。双流派同步切换高倍率蓄账或群体折光加速。',
    },
    spearTrait: '枪尖命中稳定 +6 反照账本',
  },
  quake: {
    hero: 'quake',
    archetype: 'heavy',
    activeSlots: [1, 2, 3],
    ultSlot: 5,
    passive: {
      canonicalSlot: 4,
      name: '战犀怒铠',
      short: '怒铠',
      icdSec: 8.0,
      summary: '满势冲锋或踏岳落地自动获盾贯甲',
      detail:
        '战犀持续满势冲锋 0.55 秒或完成【踏岳】跳劈落地时，自动震退贴身敌骑、获得战意护盾并武装【贯甲重击】（下次枪尖或摆锤 +18 伤且穿 50% 减伤，内冷 8 秒）。双流派同步赋予双次贯甲或群体战盾。',
    },
    spearTrait: '满势战犀冲锋重压与高频贯甲破防',
  },
  gale: {
    hero: 'gale',
    archetype: 'light',
    activeSlots: [1, 2, 3],
    ultSlot: 5,
    passive: {
      canonicalSlot: 4,
      name: '疾风卷刃',
      short: '卷刃',
      icdSec: 7.0,
      summary: '接镰/连击叠风势，满层自动唤龙卷',
      detail:
        '接住返刀、驶入风轨或枪尖命中叠加「风势」（最高 3 层，每层 +4% 极速与 +8% 转向）；叠满 3 层或施放【旋镰】接刀时自动唤出游走龙卷割裂偏转敌向（旋镰穿风依旧触发巨刃增幅，内冷 7 秒）。双流派同步切换刃涡追猎或双生风暴眼。',
    },
    spearTrait: '枪尖连击叠加风势（最高 +12% 极速 / +24% 转向）',
  },
};

export function heroKitProfileOf(hero: HeroId): HeroKitProfile {
  return HERO_KIT_PROFILES[hero] ?? HERO_KIT_PROFILES.hook;
}

export function heroArchetypeOf(hero: HeroId): HeroArchetypeSpec {
  const id = heroKitProfileOf(hero).archetype;
  return HERO_ARCHETYPES[id];
}

export function heroActiveSlots(
  hero: HeroId,
): readonly [NormalSkillSlot, NormalSkillSlot, NormalSkillSlot] {
  return heroKitProfileOf(hero).activeSlots;
}

export function heroPassiveSlot(hero: HeroId): NormalSkillSlot {
  return heroKitProfileOf(hero).passive.canonicalSlot;
}

export function isHeroPassiveSlot(hero: HeroId, slot: number): boolean {
  return heroPassiveSlot(hero) === slot;
}

/** 将玩家界面的 3 主动（1/2/3）与必杀（4）映射为底层规范槽位（1..5）。 */
export function displaySlotToCanonical(hero: HeroId, displaySlot: 1 | 2 | 3 | 4): SkillSlot {
  if (displaySlot === 4) {
    return 5;
  }
  const active = heroActiveSlots(hero);
  return active[displaySlot - 1] ?? 1;
}

/** 将底层规范槽位（1..5）映射为玩家界面显示位（1/2/3 主动、4 必杀、P 被动）。 */
export function canonicalToDisplaySlot(hero: HeroId, canonicalSlot: SkillSlot): 1 | 2 | 3 | 4 | 'P' {
  if (canonicalSlot === 5) {
    return 4;
  }
  const profile = heroKitProfileOf(hero);
  if (canonicalSlot === profile.passive.canonicalSlot) {
    return 'P';
  }
  const idx = profile.activeSlots.indexOf(canonicalSlot);
  return idx >= 0 ? ((idx + 1) as 1 | 2 | 3) : 1;
}

export function canonicalSlotKeyLabel(hero: HeroId, canonicalSlot: SkillSlot): string {
  const mapped = canonicalToDisplaySlot(hero, canonicalSlot);
  return mapped === 'P' ? '被动' : String(mapped);
}
