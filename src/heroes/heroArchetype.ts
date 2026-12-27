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
  /** 枪尖有效长度倍率（默认 1.0，异能控场 0.90 凸显“枪短技强”） */
  spearRangeMul?: number;
  /** 技能伤害/治疗回充必杀能量倍率（默认 1.0，异能控场 1.25） */
  skillUltGainMul?: number;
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
    tagline: '急转极灵 + 技能回能 +25%，枪短但普攻附异能交互，靠技能连招主导战场',
    maxHp: 280,
    mass: 0.9,
    radius: 0.96,
    speedCap: 7.7,
    turnScale: 1.18,
    lowSpeedTurnScale: 1.32,
    uTurnBrakeScale: 1.2,
    spearCd: 1.55,
    spearDamageCap: 18,
    activeRamCap: 27,
    knockbackTakenMul: 1.04,
    joustPowerBonus: -0.1,
    spearRangeMul: 0.9,
    skillUltGainMul: 1.25,
    bars: { armor: 58, speed: 68, agility: 92 },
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
      summary: '勒马急刹回正自动爆发高速冲刺开撞窗',
      detail:
        '大角度勒马急刹 ≥0.32 秒后回正出枪，自动沿朝向爆发高速冲刺并开启主动撞重击窗口（内冷 6 秒）。强化流派可解锁沿途携带友军同步冲锋或缩短蓄势时间并迸发踏震。',
    },
    spearTrait: '同帧拼枪压制优胜立即触发蓄势弹射（流派 A 额外返还钩矛冷却）',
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
      icdSec: 5.5,
      summary: '撞墙/撞柱折返自动展开随身减速磁环与磁盾',
      detail:
        '仅在撞击边墙或矮柱折返瞬间，自动爆发磁震、凝结磁护盾并展开随身辉环磁场（持续磁灼并减速敌军，内冷 5.5 秒）。强化流派可升级超导过载或聚磁涡旋拉扯。',
    },
    spearTrait: '枪尖戳中额外附加可观磁斥推力，利于把敌推向边墙',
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
      icdSec: 9.5,
      summary: '自动向近旁伤友牵起圣链回血（无友则微灼敌骑）',
      detail:
        '自动向 6.2 格内最虚弱友军牵起圣光愈链持续回血（无伤友时自动连向最近敌骑微灼吸取，内冷 9.5 秒）。强化流派可解锁双人自愈/圣泉信标或裁决炎链火柱。',
    },
    spearTrait: '枪尖戳中敌骑同时脉冲治疗近旁最虚弱友军',
  },
  nail: {
    hero: 'nail',
    archetype: 'heavy',
    activeSlots: [2, 3, 4],
    ultSlot: 5,
    passive: {
      canonicalSlot: 1,
      name: '玄甲铁砧',
      short: '甲垒',
      icdSec: 12.0,
      summary: '低速阵地减伤 15%，披甲近身反刺 12，受重击自动披甲',
      detail:
        '静态铁砧姿态：移速 ≤3.8 时减免 15% 所受伤害；单次承受 ≥18 重击自动披挂重甲（内冷 12 秒），披甲期间 3.8 格内敌方击中钉壳反震 12 点铁棘伤。冲锋蓄势 ≥60% 首撞减免 50% 弹退。',
    },
    spearTrait: '枪尖戳中定身或低速（<3.5）敌骑额外 +6 钝击伤并穿 35% 减伤',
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
      summary: '静默刷新枪尖淬毒与侧背刺 1.25× 暴击',
      detail:
        '每 5.5 秒或施放【侧闪 / 虚影】后静默重置枪尖冷却并为枪刃淬毒（不干扰走位朝向），下次枪尖命中额外 +22 爆发伤；从敌骑侧后方 ±75° 戳中触发 1.25× 背刺暴击。',
    },
    spearTrait: '高频快刺 + 侧背刺 ±75° 触发 1.25× 暴击与短提速',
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
      icdSec: 10.5,
      summary: '近桩游猎加速，立桩/易位/回索触发双心共振爆破',
      detail:
        '身处己方索桩 5.5 格内移速与转向大幅提升；施放立桩、易位或回索绊敌时，在自身与索桩处同步引爆双心绳阵脉冲（内冷 10.5 秒）。强化流派可深化共振增伤或聚心震晕。',
    },
    spearTrait: '枪尖命中挂 2.5s 牵绳标记，削弱敌冲势并朝己方索桩微牵偏转',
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
      icdSec: 10.5,
      summary: '受单次重伤自动折光减半承伤并记入账本',
      detail:
        '天生持有反照账本：单次承受 ≥20 重击时自动触发 2.2 秒圣镜折光，期间所受伤害减半并记入账本供【反照】倾泻（内冷 10.5 秒）。强化流派可解锁保底回闪或群体折光提速。',
    },
    spearTrait: '枪尖命中稳定 +6 账本；账本 ≥24 化为【高账圣光刃】，枪长延伸至最高 3.5 格且穿透 30% 减伤',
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
      summary: '持续满势冲锋自动凝结 40 点战意护盾',
      detail:
        '动能狂犀：战犀持续满势冲锋 ≥0.55 秒时，自动获得 40 点战意护盾（3 秒，内冷 8 秒），满势（≥72%）摆锤与踏岳额外 +12% 动能重伤。强化流派可升级双次贯甲或群体战吼眩晕。',
    },
    spearTrait: '满冲势枪尖追加 +12 动能重击伤（低速 <30% 刮擦削减至 ×0.78）',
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
      summary: '接刀/风轨/普攻叠风势，满层下次施法顺向卷龙卷',
      detail:
        '接住返刀、驶入风轨或枪尖命中叠加「风势」（最高 3 层，每层 +4% 极速与 +8% 转向）；叠满 3 层后，下次施放任意主动技顺向卷出一道游走龙卷偏转敌向（内冷 7 秒）。',
    },
    spearTrait: '【侧舷弧形镰扫】高速或含风势时展开 ±72° 侧舷风镰弧，漂移掠身即可劈斩并叠风势',
  },
  prism: {
    hero: 'prism',
    archetype: 'arcane',
    activeSlots: [1, 2, 3],
    ultSlot: 5,
    passive: {
      canonicalSlot: 4,
      name: '弹壁蓄锋',
      short: '弹壁',
      icdSec: 1.5,
      summary: '撞墙/柱/斜板不掉速并叠星棱（最多 2 层，强化下击 +30%/层）',
      detail:
        '每次撞击边墙、矮柱或己方弹力斜板折返时不损失速度，并叠加 1 层「星棱」（最多 2 层，持续 4.5 秒），使下一次星镖或【折角飞梭】伤害每层 +30%。强化流派可升至 3 层极光爆伤或顺壁获盾减冷。',
    },
    spearTrait: '【折射星镖】中距 5.2 格直发星光镖，并可借边墙/己方斜板一次镜面折射绕后命中（折弹 +25% 伤）',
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
