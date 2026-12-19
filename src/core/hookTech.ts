import { HOOK_SKILL_NAMES } from '../heroes/hookKit';
import type { HeroId } from '../heroes/heroIds';
import { skillNames } from '../heroes/kitLabels';
import type { HookTechId, TechBranch } from './techIds';

/** 技能强化常数（流派 A 保持既有荣耀大道基准校验兼容，流派 B 开辟截然不同的玩法分支）。 */
export const HOOK_PULL_TECH = {
  id: 'hookPull' as const,
  cost: 30,
  farPathRatio: 0.7,
  cdRefundRatio: 0.2,
  zipStabCdRefund: 2.0,
} as const;

export const HOOK_STAB_TECH = {
  id: 'hookStab' as const,
  cost: 30,
  ticks: 3,
  interval: 1,
  damage: 6,
  execExtraRange: 0.7,
  execLowHpBonus: 20,
  execPenRatio: 0.5,
} as const;

export const HOOK_SHOVE_TECH = {
  id: 'hookShove' as const,
  cost: 50,
  shieldHp: 20,
  shieldSec: 2,
  slamPushMul: 1.5,
  slamWindow: 0.6,
  slamWallBonus: 24,
  slamWallStun: 0.65,
} as const;

export const HOOK_BRAKE_TECH = {
  id: 'hookBrake' as const,
  cost: 50,
  fastChargeMul: 0.65,
  popBurstRadius: 2.8,
  popBurstDamage: 18,
  popExtraRamSec: 0.25,
} as const;

export const RING_GLOW_TECH = {
  id: 'ringGlow' as const,
  openBonusDamage: 8,
  extraDurationSec: 1.2,
  vortexRadius: 4.2,
  vortexPullDist: 1.3,
} as const;

export const NAIL_ARMOR_TECH = {
  id: 'nailArmor' as const,
  openHeal: 14,
  extraDurationSec: 1.0,
  siegeRadius: 3.6,
  siegeOpenDamage: 16,
  siegeSpeed: 7.8,
} as const;

export const CHAIN_SHIELD_TECH = {
  id: 'chainShield' as const,
  extraDpsHeal: 4,
  extraDurationSec: 0.8,
  detonateRadius: 3.6,
  detonateDamage: 38,
  detonateStun: 0.5,
} as const;

export const ARC_STEP_TECH = {
  id: 'arcStep' as const,
  bonusBackstabDamage: 10,
  extraRamSec: 0.25,
  freeEchoWindowSec: 3.0,
} as const;

export const WELL_BLAST_TECH = {
  id: 'wellBlast' as const,
  bonusPulseDamage: 4,
  pullDist: 0.7,
  finaleExtraRadius: 0.7,
  finaleStun: 0.45,
} as const;

export const MIRROR_REFLECT_TECH = {
  id: 'mirrorReflect' as const,
  bonusBaseDamage: 10,
  bonusCap: 12,
  wallCdRefund: 3.0,
} as const;

export const QUAKE_LEAP_TECH = {
  id: 'quakeLeap' as const,
  cdRefundRatio: 0.25,
  bonusLandDamage: 8,
  extraLandRadius: 0.4,
  bLeapDist: 5.6,
  bLandStun: 1.0,
  bRubbleRadius: 3.2,
  bRubbleDuration: 3.0,
} as const;

export const GALE_BLADE_TECH = {
  id: 'galeBlade' as const,
  bonusReturnDamage: 8,
  extraCatchBoostSec: 0.8,
  twinAngleDeg: 18,
  twinDamageMul: 0.6,
  vortexHoverSec: 1.2,
  vortexRadius: 2.6,
  vortexPullAccel: 14.5,
  vortexDps: 14,
} as const;

export type HeroPlaystyleMeta = {
  name: string;
  tag: string;
  summary: string;
};

export type HeroPlaystylePair = {
  a: HeroPlaystyleMeta;
  b: HeroPlaystyleMeta;
};

/** 9 位骑士专属「二选一流派」定义（流派 A vs 流派 B）。 */
export const HERO_PLAYSTYLES: Record<HeroId, HeroPlaystylePair> = {
  hook: {
    a: { name: '破阵锁链流', tag: '稳控协同', summary: '神钩返冷、连刺流血、护盾持阵与蓄势携友冲锋' },
    b: { name: '孤骑处决流', tag: '高危突杀', summary: '飞索破盾、截脉处决、重撞碎墙与瞬爆破阵' },
  },
  ring: {
    a: { name: '超导磁暴流', tag: '高压爆发', summary: '强脉冲磁环、撞壁双爆、超导溅射与高压雷狱' },
    b: { name: '引力控场流', tag: '聚敌共鸣', summary: '聚磁吸拉、易伤吸波、磁浮残轨与双极共鸣笼' },
  },
  nail: {
    a: { name: '重甲反伤流', tag: '铁砧阵地', summary: '重锻自愈、荆棘回血、铁砧镇岳与破锚处刑' },
    b: { name: '破城攻城流', tag: '贯穿突阵', summary: '攻城尖甲、散射飞钉、贯穿冲阵与铁锚布雷强拽' },
  },
  chain: {
    a: { name: '圣律护佑流', tag: '续航庇护', summary: '圣泉双链、持久汲盾、护佑铁索与净域群体驱散' },
    b: { name: '锁魂裁决流', tag: '强攻封杀', summary: '裁决炎链、爆脉眩晕、沉默重钩与断脉易伤刷冷' },
  },
  arc: {
    a: { name: '一闪背刺流', tag: '单体秒杀', summary: '惊雷背刺、残血斩杀、爆印刷闪与现身破影斩' },
    b: { name: '雷影穿梭流', tag: '连闪游击', summary: '双影二连闪、环身雷弧、连锁雷阵与穿敌续影' },
  },
  well: {
    a: { name: '双心连爆流', tag: '共振轰炸', summary: '双震索爆、爆心双响、烈火灼桩与绊索震爆' },
    b: { name: '猎马套索流', tag: '缠桩强控', summary: '聚心震晕、虚晃换桩、绞盘缠马桩与追魂套索' },
  },
  mirror: {
    a: { name: '棱镜重炮流', tag: '蓄账核爆', summary: '蓄能高账、重炮上限、血镜刷炮与增幅棱镜群爆' },
    b: { name: '光幕阵列流', tag: '护阵反弹', summary: '群体折光、半账贯射、碎晶控距与圣光吸弹壁' },
  },
  quake: {
    a: { name: '陨星破阵流', tag: '狂飙秒杀', summary: '疾驰重锤、裂隙飙速、裂岳刷冷与双次贯甲狂吼' },
    b: { name: '崩山震地流', tag: '铁壁控场', summary: '全向旋风锤、连环崩岩晕、撼岳碎石区与群体战盾' },
  },
  gale: {
    a: { name: '双刀流', tag: '多刃连斩', summary: '双镰交叉夹击、疾刃滑道刷冷、残影二段斩与刃涡追猎' },
    b: { name: '龙卷控场流', tag: '风暴压制', summary: '回风滞留吸涡、逆风封路墙、起风留涡与双生风暴眼' },
  },
  prism: {
    a: { name: '折星连弹流', tag: '几何核爆', summary: '连弹倍增飞梭、撞壁碎舵、棱镜三散射与三层极光蓄锋' },
    b: { name: '回锋诡变流', tag: '诡道控向', summary: '钉壁回斩飞梭、反舵夺向镖、独占弹射板与顺壁滑跃' },
  },
};

export type TechBranchSpec = {
  name: string;
  tag: string;
  effect: string;
};

export type HookTechDef = {
  id: HookTechId;
  hero: HeroId;
  slot: 1 | 2 | 3 | 4;
  /** 兼容旧科技商店点数 */
  cost: number;
  /** 骑士名册直接解锁所需金币（荣耀大道节点同步标注其金币门槛） */
  goldCost: number;
  /** 'road' 表示归属荣耀大道里程碑；'armory' 表示在骑士名册使用金币解锁 */
  source: 'road' | 'armory';
  title: string;
  name: string;
  effect: string;
  branches: {
    a: TechBranchSpec;
    b: TechBranchSpec;
  };
};

export const HOOK_TECH_DEFS: readonly HookTechDef[] = [
  {
    id: HOOK_PULL_TECH.id,
    hero: 'hook',
    slot: 1,
    cost: HOOK_PULL_TECH.cost,
    goldCost: 60,
    source: 'road',
    title: '钩矛双派',
    name: HOOK_SKILL_NAMES[0],
    effect:
      '钩矛飞行路径达到最大射程 70% 命中非无敌敌方时，立即返还本次完整冷却的 20%（每次释放最多触发 1 次）。',
    branches: {
      a: {
        name: '远距神钩',
        tag: '破阵锁链',
        effect: '钩矛飞行 ≥7 格触发神钩（伤害升至 26 并返还 20% 冷却），且拼枪压制获胜额外返还【钩矛】1.5 秒冷却。',
      },
      b: {
        name: '飞索破盾突进',
        tag: '孤骑处决',
        effect: '高投入突脸：勾中敌骑飞索贴脸开撞窗、削减目标 35% 护盾与重甲、追加 12 点穿甲飞撞重击并返【连刺】2 秒冷！',
      },
    },
  },
  {
    id: HOOK_STAB_TECH.id,
    hero: 'hook',
    slot: 2,
    cost: HOOK_STAB_TECH.cost,
    goldCost: 90,
    source: 'road',
    title: '连刺双派',
    name: HOOK_SKILL_NAMES[1],
    effect:
      '同一次三连刺全部有效命中敌方时，第 3 刺对目标附加 3 秒流血（每秒 6 点伤害，共 18 点伤害，再次触发刷新持续时间）。',
    branches: {
      a: {
        name: '连刺流血',
        tag: '破阵锁链',
        effect: '同一次三连刺全部命中敌骑时，第 3 刺附加 3 秒流血（共 18 伤，再次触发刷新时长）。',
      },
      b: {
        name: '截脉处决刺',
        tag: '孤骑处决',
        effect: '高危斩杀：第 3 刺射程 +0.7 格、附带 0.4 秒硬直打断并穿透 50% 减伤，命中半血以下目标重创追加 +20 处决伤！',
      },
    },
  },
  {
    id: HOOK_SHOVE_TECH.id,
    hero: 'hook',
    slot: 3,
    cost: HOOK_SHOVE_TECH.cost,
    goldCost: 130,
    source: 'road',
    title: '盾冲双派',
    name: HOOK_SKILL_NAMES[2],
    effect:
      '盾冲实际撞中非无敌敌方后立即获得 20 点护盾，持续 2 秒（每次盾冲最多触发 1 次，再次触发刷新护盾值与时长）。',
    branches: {
      a: {
        name: '盾冲护盾',
        tag: '破阵锁链',
        effect: '盾冲撞中非无敌敌骑立即获得 20 点护盾（2 秒），正面对撞换血更稳健。',
      },
      b: {
        name: '震墙碎盾冲',
        tag: '孤骑处决',
        effect: '重推壁杀：击退速度 +50% 并挂 0.6 秒撞墙印记，撞上边墙/矮柱追加 24 点碎盾重伤并眩晕 0.65 秒！',
      },
    },
  },
  {
    id: HOOK_BRAKE_TECH.id,
    hero: 'hook',
    slot: 4,
    cost: HOOK_BRAKE_TECH.cost,
    goldCost: 170,
    source: 'road',
    title: '蓄势双派',
    name: HOOK_SKILL_NAMES[3],
    effect:
      '有效蓄势弹出时沿途接触存活友军即可并骑携带冲锋（跟随本次 0.25 秒主动撞窗口协同破阵，可携带多名友军）。',
    branches: {
      a: {
        name: '蓄势携友',
        tag: '破阵锁链',
        effect: '有效蓄势弹出时沿途接触存活友军即可并骑携带冲锋（跟随主动撞窗协同破阵）。',
      },
      b: {
        name: '孤狼瞬爆弹',
        tag: '孤骑处决',
        effect: '勒马蓄势门槛缩短 35%（0.21 秒满蓄），弹出瞬间轰出 2.8 格 18 点踏震推敌并延长主动撞窗 +0.25 秒！',
      },
    },
  },
];

export const ROAD_ENHANCEMENT_DEFS: readonly HookTechDef[] = [
  ...HOOK_TECH_DEFS,

  // ==================== 磁环 (ring) ====================
  {
    id: 'ringGlow',
    hero: 'ring',
    slot: 1,
    cost: 50,
    goldCost: 110,
    source: 'road',
    title: '辉环双派',
    name: skillNames('ring')[0],
    effect: '展开辉环瞬间的电磁脉冲爆发伤害提升 +8 点，且随身辉环磁场持续时间延长 +1.2 秒。',
    branches: {
      a: {
        name: '超导辉环',
        tag: '超导磁暴',
        effect: '撞墙展开辉环脉冲爆发伤害 +8 点，随身磁场持续延长 +1.2 秒。',
      },
      b: {
        name: '聚磁涡旋',
        tag: '引力控场',
        effect: '施放主动技亦可自动触发辉环，展开瞬间将 4.2 格敌骑向心拉拽 1.3 格并使敌磁阻减速翻倍！',
      },
    },
  },
  {
    id: 'ringWave',
    hero: 'ring',
    slot: 2,
    cost: 50,
    goldCost: 90,
    source: 'armory',
    title: '斥波双派',
    name: skillNames('ring')[1],
    effect: '解锁撞墙二段壁震重伤并返冷，或切换为剥夺冲势且附加易伤的逆磁引力波。',
    branches: {
      a: {
        name: '震壁双爆',
        tag: '超导磁暴',
        effect: '解锁壁震联动：斥波轰敌撞击边墙/矮柱追加 30 点壁震重伤，并立即返还 2 秒冷却！',
      },
      b: {
        name: '逆磁引力波',
        tag: '引力控场',
        effect: '射程 +1.2 格反转为引力吸波拉回敌骑，清零目标冲势并施加 1.8 秒 +18% 磁感易伤！',
      },
    },
  },
  {
    id: 'ringSlide',
    hero: 'ring',
    slot: 3,
    cost: 50,
    goldCost: 110,
    source: 'armory',
    title: '壁行双派',
    name: skillNames('ring')[2],
    effect: '贴壁超导追加连锁电弧穿甲，或解锁无墙平地全速磁浮弹出。',
    branches: {
      a: {
        name: '超导雷弹',
        tag: '超导磁暴',
        effect: '贴壁超导弹出撞中敌骑时向 3.0 格内溅射 18 点连锁电弧，且无视目标 40% 减伤！',
      },
      b: {
        name: '平地磁浮轨',
        tag: '引力控场',
        effect: '无墙地形补救：无需贴墙即可 8.6 速磁浮并弹出满额磁暴与撞窗，起点弹开追兵助推友军！',
      },
    },
  },
  {
    id: 'ringTrap',
    hero: 'ring',
    slot: 4,
    cost: 50,
    goldCost: 130,
    source: 'armory',
    title: '囚环双派',
    name: skillNames('ring')[3],
    effect: '囚环升级高压雷狱持续电灼，或升级为撞壁传导连锁电弧并向心吸拢的双极共鸣笼。',
    branches: {
      a: {
        name: '雷狱电网',
        tag: '超导磁暴',
        effect: '囚环持续延长 +0.8 秒，圈内敌骑每秒额外受 10 点高压电灼，撞壁电震升至 22 点！',
      },
      b: {
        name: '双极共鸣笼',
        tag: '引力控场',
        effect: '囚环扩大 +0.6 格，圈内敌骑撞壁触电时向 3.8 格周围敌骑溅射 18 点电弧并将 4.6 格内敌骑向笼心拉拢 1.2 格！',
      },
    },
  },

  // ==================== 钉壳 (nail) ====================
  {
    id: 'nailArmor',
    hero: 'nail',
    slot: 1,
    cost: 50,
    goldCost: 150,
    source: 'road',
    title: '甲垒双派',
    name: skillNames('nail')[0],
    effect: '披甲立即自愈并解锁期满未破回血 28 点，或解锁攻城震退与破甲碎甲铁雨。',
    branches: {
      a: {
        name: '重锻自愈甲',
        tag: '重甲反伤',
        effect: '披挂立回 14 血、延长 +1.0 秒，并解锁护甲期满未破时自动修缮回复 28 点生命！',
      },
      b: {
        name: '攻城尖甲雨',
        tag: '破城攻城',
        effect: '披挂瞬间 3.6 格震退 16 伤并提速 7.8，且解锁破甲或期满迸发 4.2 格 24 伤碎甲铁雨！',
      },
    },
  },
  {
    id: 'nailThorn',
    hero: 'nail',
    slot: 2,
    cost: 50,
    goldCost: 90,
    source: 'armory',
    title: '刺盾双派',
    name: skillNames('nail')[1],
    effect: '刺盾延长反击窗并反刺回血，或解锁未挨撞二段轰出宽扇飞钉炮。',
    branches: {
      a: {
        name: '荆棘回敬',
        tag: '重甲反伤',
        effect: '刺盾反击窗口延长 +0.6 秒；遭敌冲撞反刺时立即回复自身 16 点生命并使目标减速 45%！',
      },
      b: {
        name: '散射飞钉炮',
        tag: '破城攻城',
        effect: '未受击补救：满 0.15 秒可再按或期满自动轰出 95° 宽扇远射 26 伤破片飞钉炮并强减速！',
      },
    },
  },
  {
    id: 'nailRam',
    hero: 'nail',
    slot: 3,
    cost: 50,
    goldCost: 110,
    source: 'armory',
    title: '顶冲双派',
    name: skillNames('nail')[2],
    effect: '强化铁砧镇岳护盾与周围震定，或切换为穿透全线的破阵贯穿冲锋。',
    branches: {
      a: {
        name: '铁砧镇岳撞',
        tag: '重甲反伤',
        effect: '顿撞撞中敌骑立即获得 26 点重甲护盾（2.4 秒）、延长当前重甲 +1.5 秒，并震定 3.0 格内周围敌骑 0.65 秒！',
      },
      b: {
        name: '破阵贯穿冲',
        tag: '破城攻城',
        effect: '顶冲不再撞首敌即停——强行贯穿冲阵 4.6 格，对沿途全部敌骑造成顶冲伤害并一路顶飞！',
      },
    },
  },
  {
    id: 'nailPin',
    hero: 'nail',
    slot: 4,
    cost: 50,
    goldCost: 130,
    source: 'armory',
    title: '钉锚双派',
    name: skillNames('nail')[3],
    effect: '延长定锚并解锁破锚重伤联动，或解锁空地布雷铁锚路障与命中强拽刷顿撞。',
    branches: {
      a: {
        name: '破锚处刑',
        tag: '重甲反伤',
        effect: '钉住敌骑延长至 1.65 秒，并解锁【破锚重伤】：自身枪尖或我方主动撞击定锚目标追加 +26 重伤！',
      },
      b: {
        name: '铁锚路障链',
        tag: '破城攻城',
        effect: '战术布雷：投向空地钉入实体铁锚陷阱封路（敌踩受 22 伤滞速定身 0.5 秒）；直中敌骑强拽 1.8 格进铁砧区并返【顶冲】3 秒冷！',
      },
    },
  },

  // ==================== 链生 (chain) ====================
  {
    id: 'chainHeal',
    hero: 'chain',
    slot: 1,
    cost: 50,
    goldCost: 90,
    source: 'armory',
    title: '愈链双派',
    name: skillNames('chain')[0],
    effect: '连友双愈并在无目标时脚下立圣泉信标，或优先锁敌灼烧并在无目标时立火柱。',
    branches: {
      a: {
        name: '圣泉双链',
        tag: '圣律护佑',
        effect: '牵链友军时自身同步等额回血；周围无目标时自动在脚下立起扩大持久的圣链回血信标！',
      },
      b: {
        name: '裁决炎链',
        tag: '锁魂裁决',
        effect: '优先锁敌强灼（22 伤/秒并减速 25%）；周围无敌时自动立起灼敌火柱每 1.2 秒脉冲灼伤近敌！',
      },
    },
  },
  {
    id: 'chainShield',
    hero: 'chain',
    slot: 2,
    cost: 50,
    goldCost: 190,
    source: 'road',
    title: '盾脉双派',
    name: skillNames('chain')[1],
    effect: '延长粘附吸血并回血近旁友军，或解锁无目标圣盾冲刺与大范围眩晕爆脉。',
    branches: {
      a: {
        name: '圣律盾脉',
        tag: '圣律护佑',
        effect: '粘附持续延长 +0.8 秒、每秒回血 +4，结束瞬间额外为 5.2 格内友军回复 16 点生命！',
      },
      b: {
        name: '爆脉圣盾冲',
        tag: '锁魂裁决',
        effect: '无敌补救：周围无敌时化作 1.8 秒圣盾冲刺（6s 短冷）；粘敌引爆扩至 3.6 格 38 伤、开撞窗并眩晕 0.5 秒！',
      },
    },
  },
  {
    id: 'chainTow',
    hero: 'chain',
    slot: 3,
    cost: 50,
    goldCost: 110,
    source: 'armory',
    title: '援勾双派',
    name: skillNames('chain')[2],
    effect: '强化拉友回血护盾与栓敌自愈，或解锁沉默短拽与空钩抓墙飞掠。',
    branches: {
      a: {
        name: '护佑铁索',
        tag: '圣律护佑',
        effect: '拉友/飞友护盾延长 +1.2 秒且双方回 16 血；圣链栓锁敌骑时同步为自身回复 12 血！',
      },
      b: {
        name: '绞索抓墙钩',
        tag: '锁魂裁决',
        effect: '射程 +1.8 格，中敌额外 +10 伤、短拽拉近并沉默 1.2 秒；空钩命中边墙/矮柱可抓地形飞掠落地震伤 18 点！',
      },
    },
  },
  {
    id: 'chainScramble',
    hero: 'chain',
    slot: 4,
    cost: 50,
    goldCost: 130,
    source: 'armory',
    title: '扰锋双派',
    name: skillNames('chain')[3],
    effect: '破魔圣环群体净化回血，或切换为大范围断脉易伤刷冷。',
    branches: {
      a: {
        name: '净域圣环',
        tag: '圣律护佑',
        effect: '破魔圣环同时为 5 格内友军与自身回复 18 点生命、清除流血并提速至 7.6 冲刺！',
      },
      b: {
        name: '断脉雷印',
        tag: '锁魂裁决',
        effect: '沉默范围扩大至 5.8 格，受沉默敌骑 2.5 秒内易伤 +20%，每命中 1 敌立即返还全技能 1.5 秒冷却！',
      },
    },
  },

  // ==================== 闪弧 (arc) ====================
  {
    id: 'arcStep',
    hero: 'arc',
    slot: 1,
    cost: 50,
    goldCost: 220,
    source: 'road',
    title: '侧闪双派',
    name: skillNames('arc')[0],
    effect: '侧闪绕背追加高伤并解锁落地主动撞窗，或解锁无敌踏步与二连闪。',
    branches: {
      a: {
        name: '惊雷背刺',
        tag: '一闪背刺',
        effect: '侧闪锁敌绕背额外追加 +10 点惊雷背刺伤，并解锁落地主动撞重击窗口（+0.25 秒）！',
      },
      b: {
        name: '双影连闪步',
        tag: '雷影穿梭',
        effect: '无目标补救：无敌时可向前 3.2 格雷闪踏步；命中敌骑或跃迁信标后 3 秒内获 1 次免费二次踏步！',
      },
    },
  },
  {
    id: 'arcGraze',
    hero: 'arc',
    slot: 2,
    cost: 50,
    goldCost: 90,
    source: 'armory',
    title: '掠刃双派',
    name: skillNames('arc')[1],
    effect: '淬毒枪尖斩杀残血回血，或武装瞬间迸发环身雷弧群挂回印。',
    branches: {
      a: {
        name: '绝命淬刃',
        tag: '一闪背刺',
        effect: '淬毒枪尖命中生命 <50% 敌骑额外追加 +14 斩杀伤并回复自身 14 血！',
      },
      b: {
        name: '雷弧扫刃',
        tag: '雷影穿梭',
        effect: '触发淬毒瞬间向周身 3.2 格爆发 18 点环身雷斩，并为所有命中敌骑直接挂上 3 秒【回印】！',
      },
    },
  },
  {
    id: 'arcMark',
    hero: 'arc',
    slot: 3,
    cost: 50,
    goldCost: 110,
    source: 'armory',
    title: '回印双派',
    name: skillNames('arc')[2],
    effect: '挂印减速且爆印刷侧闪与能量，或解锁空地布设雷影信标与连锁爆印。',
    branches: {
      a: {
        name: '聚雷爆印',
        tag: '一闪背刺',
        effect: '挂印瞬间减速目标 35%；引爆回印时立即返还【侧闪】3 秒冷却并回复 15 点必杀能量！',
      },
      b: {
        name: '雷影信标阵',
        tag: '雷影穿梭',
        effect: '空放补救：无敌时在前方布下雷影感应信标（敌踩中自动挂印且供侧闪跃迁），爆印连锁炸伤 2.6 格 18 伤！',
      },
    },
  },
  {
    id: 'arcPhase',
    hero: 'arc',
    slot: 4,
    cost: 50,
    goldCost: 130,
    source: 'armory',
    title: '虚影双派',
    name: skillNames('arc')[3],
    effect: '现身劈出破影斩开撞窗，或解锁虚影穿敌闪斩续时刷侧闪。',
    branches: {
      a: {
        name: '暗影现身斩',
        tag: '一闪背刺',
        effect: '虚影结束或提前现身瞬间开启主动撞窗，向身前 2.8 格劈出 22 点破影斩并重置枪尖冷却！',
      },
      b: {
        name: '雷影穿斩',
        tag: '雷影穿梭',
        effect: '解锁虚影穿敌触发 18 点雷影闪斩，每穿过 1 敌延长虚影 +0.45 秒、减【侧闪】2 秒并提速至 9.2！',
      },
    },
  },

  // ==================== 井绳 (well) ====================
  {
    id: 'wellBlast',
    hero: 'well',
    slot: 1,
    cost: 50,
    goldCost: 250,
    source: 'road',
    title: '索爆双派',
    name: skillNames('well')[0],
    effect: '深化双心共振脉冲突伤，或升级聚心吸拢终爆震晕。',
    branches: {
      a: {
        name: '双震索爆',
        tag: '双心连爆',
        effect: '每轮火麻绳震脉冲基础伤害 +4 点（4 轮共 +16 点，双心交叠同步享 +50% 共振增幅）。',
      },
      b: {
        name: '聚心震爆',
        tag: '猎马套索',
        effect: '前两轮脉冲将敌骑向爆心拉拢 0.7 格，第 4 轮终爆范围 +0.7 格并震晕 0.45 秒！',
      },
    },
  },
  {
    id: 'wellSwap',
    hero: 'well',
    slot: 2,
    cost: 50,
    goldCost: 90,
    source: 'armory',
    title: '易位双派',
    name: skillNames('well')[1],
    effect: '换位起止双爆开撞窗，或解锁无敌时跨 12 格与己方索桩换位。',
    branches: {
      a: {
        name: '爆心换位',
        tag: '双心连爆',
        effect: '与敌骑换位瞬间开启主动撞窗，并在起止两点各迸发 2.6 格 16 点绳爆震波！',
      },
      b: {
        name: '虚晃换桩',
        tag: '猎马套索',
        effect: '无敌补救：无敌时可跨 12 格与己方索桩换位突袭；换敌射程 +1.8 格、自身获 22 盾并定身目标 0.7 秒！',
      },
    },
  },
  {
    id: 'wellStake',
    hero: 'well',
    slot: 3,
    cost: 50,
    goldCost: 110,
    source: 'armory',
    title: '索桩双派',
    name: skillNames('well')[2],
    effect: '解锁落桩砸地爆炸与灼烧，或升级为持续拖曳减速、敌撞定身刷回索的绞盘缠马桩。',
    branches: {
      a: {
        name: '烈火共振桩',
        tag: '双心连爆',
        effect: '解锁落桩砸地 2.7 格 28 伤推开，索桩延寿 +2.5 秒并持续灼烧贴近 2.2 格敌骑！',
      },
      b: {
        name: '绞盘缠马桩',
        tag: '猎马套索',
        effect: '缠桩强控：3.0 格内敌骑受绞盘持续拖曳降速与向桩拉扯；敌骑撞桩伤升至 20、定身 0.45 秒并立返【回索】3 秒冷却！',
      },
    },
  },
  {
    id: 'wellReel',
    hero: 'well',
    slot: 4,
    cost: 50,
    goldCost: 130,
    source: 'armory',
    title: '回索双派',
    name: skillNames('well')[3],
    effect: '绷线定身引爆索桩且线空可顺索突进，或解锁无桩猎马套索拉人。',
    branches: {
      a: {
        name: '绊索震爆',
        tag: '双心连爆',
        effect: '有桩绷线定身敌骑时以索桩为中心引爆 18 伤震波；线上无敌时可顺索急掠拉向索桩！',
      },
      b: {
        name: '无桩猎马套索',
        tag: '猎马套索',
        effect: '无桩补救：场上无桩时可挥出猎马套索扇形强拽 2.6 格并定身 0.9 秒；有桩顺索撞敌震晕 0.6 秒！',
      },
    },
  },

  // ==================== 镜卫 (mirror) ====================
  {
    id: 'mirrorRefract',
    hero: 'mirror',
    slot: 1,
    cost: 50,
    goldCost: 90,
    source: 'armory',
    title: '折光双派',
    name: skillNames('mirror')[0],
    effect: '高保底账本与解锁结束棱镜回闪，或解锁群体折光与结束提速。',
    branches: {
      a: {
        name: '蓄能圣镜',
        tag: '棱镜重炮',
        effect: '触发即获 28 保底账本、吸伤 125% 入账，并解锁折光结束迸发 28 点棱镜回闪！',
      },
      b: {
        name: '折光护阵',
        tag: '光幕阵列',
        effect: '赋予 4.2 格友军 1.8 秒折光护佑，并解锁折光结束瞬间为全队提速至 8.2 速！',
      },
    },
  },
  {
    id: 'mirrorReflect',
    hero: 'mirror',
    slot: 2,
    cost: 50,
    goldCost: 280,
    source: 'road',
    title: '反照双派',
    name: skillNames('mirror')[1],
    effect: '解锁高保底与照镜壁折射群爆，或解锁半账贯通连射照壁刷冷。',
    branches: {
      a: {
        name: '棱镜折射炮',
        tag: '棱镜重炮',
        effect: '保底伤升至 30、上限升至 90，并解锁光束照射己方镜壁触发棱镜折射群爆并延寿镜壁！',
      },
      b: {
        name: '折跃连射',
        tag: '光幕阵列',
        effect: '仅耗 50% 账本保留余量且光束贯通全部敌骑；照中己方镜壁折射群爆并立返 3 秒冷却！',
      },
    },
  },
  {
    id: 'mirrorShatter',
    hero: 'mirror',
    slot: 3,
    cost: 50,
    goldCost: 110,
    source: 'armory',
    title: '裂镜双派',
    name: skillNames('mirror')[2],
    effect: '扩大裂镜注账并解锁命中回血刷反照，或解锁零自损安全碎晶减速。',
    branches: {
      a: {
        name: '血镜狂潮',
        tag: '棱镜重炮',
        effect: '范围扩至 4.0 格、注账 40 点，解锁每命中 1 敌回复 15 血并返还【反照】2.5 秒冷却！',
      },
      b: {
        name: '碎晶护身域',
        tag: '光幕阵列',
        effect: '自损补救：全程免除自损血量，命中将敌震退 1.6 格并强减速 50% 安全拉距！',
      },
    },
  },
  {
    id: 'mirrorWall',
    hero: 'mirror',
    slot: 4,
    cost: 50,
    goldCost: 130,
    source: 'armory',
    title: '镜壁双派',
    name: skillNames('mirror')[3],
    effect: '加宽棱镜壁暴增吸账与折射群爆，或升级为吸收敌方弹道并脉冲疗友的圣光吸弹壁。',
    branches: {
      a: {
        name: '增幅棱壁',
        tag: '棱镜重炮',
        effect: '镜壁加宽 +1.0 格、敌撞入账升至 22 点；反照折射群爆扩至 4.8 格且额外 +16 伤！',
      },
      b: {
        name: '圣光吸弹壁',
        tag: '光幕阵列',
        effect: '护阵圣壁：镜壁延寿 +1.8 秒，拦截吸收敌方飞梭/风镰/光束并反击 20 伤光束；拦弹或敌撞壁时为镜卫入账 24 点并为 4.2 格友军脉冲回 16 血！',
      },
    },
  },

  // ==================== 震锤 (quake) ====================
  {
    id: 'quakeSwing',
    hero: 'quake',
    slot: 1,
    cost: 50,
    goldCost: 90,
    source: 'armory',
    title: '摆锤双派',
    name: skillNames('quake')[0],
    effect: '倍增马速动量巨伤并挂碎壁伤，或升级 360° 旋风锤且挥空砸墙反冲。',
    branches: {
      a: {
        name: '疾驰重锤',
        tag: '陨星破阵',
        effect: '摆锤动量加成上限翻倍（满速 54 伤），抽飞挂 0.5 秒撞壁标记撞墙追加 16 点碎壁伤！',
      },
      b: {
        name: '借壁旋风锤',
        tag: '崩山震地',
        effect: '升级 360° 全向环扫且命中回 14 血返 1.5 秒冷；挥空补救：砸中边墙/矮柱借力高速反冲开撞窗！',
      },
    },
  },
  {
    id: 'quakeFissure',
    hero: 'quake',
    slot: 2,
    cost: 50,
    goldCost: 110,
    source: 'armory',
    title: '裂地双派',
    name: skillNames('quake')[1],
    effect: '超长裂隙追击加速并刷枪尖，或解锁碎障撞柱与末端必爆余震。',
    branches: {
      a: {
        name: '裂隙追袭',
        tag: '陨星破阵',
        effect: '裂地冲击波延至 8.2 格、命中重置枪尖冷却，震锤踏入己方裂隙飙至 8.4 速冲锋！',
      },
      b: {
        name: '碎障崩岩波',
        tag: '崩山震地',
        effect: '解锁破障联动：震碎敌方路障或命中矮柱迸发 3.4 格 24 伤并眩晕 0.65 秒；末端无障碍亦自动余震！',
      },
    },
  },
  {
    id: 'quakeLeap',
    hero: 'quake',
    slot: 3,
    cost: 50,
    goldCost: 310,
    source: 'road',
    title: '踏岳双派',
    name: skillNames('quake')[2],
    effect: '越障/命中返冷并解锁落地开撞窗，或延远跃距并铺碎石强减速区。',
    branches: {
      a: {
        name: '裂岳踏破',
        tag: '陨星破阵',
        effect: '腾空越障或落地命中返 25% 冷却，范围 +0.4 格、伤害 +8 并解锁落地开启主动撞窗！',
      },
      b: {
        name: '撼岳震穹',
        tag: '崩山震地',
        effect: '跃距延至 5.6 格、落地眩晕延至 1.0 秒，落点铺出 3.2 格碎石强减速区 3 秒锁死敌阵！',
      },
    },
  },
  {
    id: 'quakeRoar',
    hero: 'quake',
    slot: 4,
    cost: 50,
    goldCost: 130,
    source: 'armory',
    title: '怒铠双派',
    name: skillNames('quake')[3],
    effect: '解锁双次 75% 穿甲贯甲重击刷摆锤，或解锁踏岳落地群体战吼眩晕。',
    branches: {
      a: {
        name: '狂犀破甲吼',
        tag: '陨星破阵',
        effect: '解锁【贯甲重击】连发 2 次（+18 伤且无视 75% 减伤）、开启撞窗并返还【摆锤】3 秒冷却！',
      },
      b: {
        name: '磐石战吼',
        tag: '崩山震地',
        effect: '护盾升至 55 点，踏岳落地亦可触发战吼：3.6 格震退眩晕 0.55 秒并赋予友军 25 盾！',
      },
    },
  },

  // ==================== 风镰 (gale) ====================
  {
    id: 'galeBlade',
    hero: 'gale',
    slot: 1,
    cost: 50,
    goldCost: 340,
    source: 'road',
    title: '旋镰双派',
    name: skillNames('gale')[0],
    effect: '解锁双镰交叉与骑马接刀返冷提速，或解锁滞留吸风涡流与回程拉拽。',
    branches: {
      a: {
        name: '双镰接刀流',
        tag: '双刀流',
        effect: '错角 18° 飞出副镰，解锁骑马接住返刀立返 25% 冷却、重置枪尖、疾风步开撞窗且回程 +8 伤！',
      },
      b: {
        name: '回风滞留拉拽',
        tag: '龙卷控场流',
        effect: '旋镰终点滞留 1.2 秒化作吸风涡流割裂吸敌，并解锁回程拉拽敌骑 1.6 格！',
      },
    },
  },
  {
    id: 'galeStream',
    hero: 'gale',
    slot: 2,
    cost: 50,
    goldCost: 90,
    source: 'armory',
    title: '风轨双派',
    name: skillNames('gale')[1],
    effect: '踏轨开撞窗刷旋镰/燕返冷，或解锁敌逆风闯入割裂推阻封路墙。',
    branches: {
      a: {
        name: '疾刃滑道',
        tag: '双刀流',
        effect: '驶入顺风轨开启主动撞窗、返【旋镰】【燕返】各 1.5 秒冷，贴近轨内敌骑追加 16 伤！',
      },
      b: {
        name: '逆风封路墙',
        tag: '龙卷控场流',
        effect: '风轨加宽 +50%、延寿 +1.5 秒，解锁敌骑闯入受 18 伤割裂与强逆风推阻偏转！',
      },
    },
  },
  {
    id: 'galeSwallow',
    hero: 'gale',
    slot: 3,
    cost: 50,
    goldCost: 110,
    source: 'armory',
    title: '燕返双派',
    name: skillNames('gale')[2],
    effect: '瞬跃旋镰开撞窗并二段风影爆斩，或解锁无镰滑步破风刃与起风留涡。',
    branches: {
      a: {
        name: '残影二段斩',
        tag: '双刀流',
        effect: '瞬跃旋镰后开启撞窗、重置枪尖，并于 0.32 秒后在落点触发二次 18 点风影爆斩！',
      },
      b: {
        name: '无镰风刃步',
        tag: '龙卷控场流',
        effect: '无刀补救：场上无旋镰时可滑步 3.4 格并射出 5.5 格破风刃；起跳原位留 2.2 秒小型龙卷！',
      },
    },
  },
  {
    id: 'galeCyclone',
    hero: 'gale',
    slot: 4,
    cost: 50,
    goldCost: 130,
    source: 'armory',
    title: '龙卷双派',
    name: skillNames('gale')[3],
    effect: '龙卷高速锁敌追猎并进化旋镰，或唤出双生镜像风暴眼封路。',
    branches: {
      a: {
        name: '刃涡追猎',
        tag: '双刀流',
        effect: '龙卷提速 +65% 自动追猎最近敌骑并喷射风刃，瞬间进化场上全部旋镰为狂风巨刃！',
      },
      b: {
        name: '双生风暴眼',
        tag: '龙卷控场流',
        effect: '左右对称唤出两道扩大持久的镜像游走龙卷，双风眼联手封锁全场！',
      },
    },
  },

  // ==================== 折星 (prism) ====================
  {
    id: 'prismShuttle',
    hero: 'prism',
    slot: 1,
    cost: 50,
    goldCost: 90,
    source: 'armory',
    title: '飞梭双派',
    name: skillNames('prism')[0],
    effect: '每次折返倍增伤害并多弹一次，或解锁未中钉壁二次召回高伤定身贯穿。',
    branches: {
      a: {
        name: '连弹倍增',
        tag: '折星连弹流',
        effect: '最大折射次数升至 3 次，每次弹墙或弹板伤害 +40% 且判定半径加宽，几何连弹爆发拉满！',
      },
      b: {
        name: '钉壁回斩梭',
        tag: '回锋诡变流',
        effect: '伏击陷阱：飞梭未命中敌骑时钉在终点 3 秒，再按 1 键立刻召回直线贯穿敌骑造成 30 伤、减速 45% 并定身 0.4 秒！',
      },
    },
  },
  {
    id: 'prismLock',
    hero: 'prism',
    slot: 2,
    cost: 50,
    goldCost: 90,
    source: 'armory',
    title: '锁舵双派',
    name: skillNames('prism')[1],
    effect: '被锁舵敌骑撞墙引爆碎舵重伤眩晕，或切换为命中劫持航向撞壁的反舵夺向镖。',
    branches: {
      a: {
        name: '撞壁碎舵',
        tag: '折星连弹流',
        effect: '锁舵期间敌骑撞上边墙、矮柱或斜板额外引爆 26 点碎舵重伤并眩晕 0.6 秒！',
      },
      b: {
        name: '反舵夺向镖',
        tag: '回锋诡变流',
        effect: '强迫撞墙：命中敌骑瞬间强行劫持其航向，将其以 7.8 速掰向最近边墙或己方斜板并锁死转向 1.5 秒！',
      },
    },
  },
  {
    id: 'prismBoard',
    hero: 'prism',
    slot: 3,
    cost: 50,
    goldCost: 110,
    source: 'armory',
    title: '斜板双派',
    name: skillNames('prism')[2],
    effect: '飞梭触己方斜板分裂成三道扇形棱镜光梭，或将斜板升级为全游独占冲能弹射板。',
    branches: {
      a: {
        name: '棱镜三散射',
        tag: '折星连弹流',
        effect: '己方【折角飞梭】撞上弹力斜板瞬间折射分裂为 3 道扇形飞梭（各 65% 伤）并延长斜板 1.2 秒！',
      },
      b: {
        name: '冲能弹射板',
        tag: '回锋诡变流',
        effect: '独占弹板：友军撞板立即获 9.6 极速与主动撞窗；敌骑撞板受 16 伤、减速 40%、削半冲势并锁舵 0.45 秒！',
      },
    },
  },
  {
    id: 'prismWall',
    hero: 'prism',
    slot: 4,
    cost: 50,
    goldCost: 130,
    source: 'armory',
    title: '弹壁双派',
    name: skillNames('prism')[3],
    effect: '星棱层数升至 3 层并追加极光爆伤，或撞壁瞬间获盾并缩减全主动冷却。',
    branches: {
      a: {
        name: '极光折射锋',
        tag: '折星连弹流',
        effect: '「星棱」上限升至 3 层（最高 +90% 增伤），消耗星棱命中时额外追加 +12 点极光折射爆伤！',
      },
      b: {
        name: '顺壁滑跃',
        tag: '回锋诡变流',
        effect: '撞墙、矮柱或弹力斜板折返立即获得 18 点星盾（1.8 秒），并削减 1/2/3 技能各 1.2 秒冷却（4 秒内冷）！',
      },
    },
  },
];

export function heroPlaystyles(hero: HeroId): HeroPlaystylePair {
  return HERO_PLAYSTYLES[hero];
}

export function hookTechDef(id: HookTechId): HookTechDef {
  return ROAD_ENHANCEMENT_DEFS.find((item) => item.id === id) ?? HOOK_TECH_DEFS[0];
}

export function roadEnhancementForSkill(hero: HeroId, slot: number): HookTechDef | undefined {
  return ROAD_ENHANCEMENT_DEFS.find((item) => item.hero === hero && item.slot === slot);
}

export function techIdsForHero(hero: HeroId): HookTechId[] {
  return ROAD_ENHANCEMENT_DEFS.filter((item) => item.hero === hero)
    .sort((a, b) => a.slot - b.slot)
    .map((item) => item.id);
}

export function techBranchSpec(id: HookTechId, branch: TechBranch): TechBranchSpec {
  const def = hookTechDef(id);
  return branch === 'b' ? def.branches.b : def.branches.a;
}
