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
  execLowHpBonus: 14,
  execPenRatio: 0.5,
} as const;

export const HOOK_SHOVE_TECH = {
  id: 'hookShove' as const,
  cost: 50,
  shieldHp: 20,
  shieldSec: 2,
  slamPushMul: 1.45,
  slamWindow: 0.55,
  slamWallBonus: 18,
  slamWallStun: 0.5,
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
    b: { name: '孤骑处决流', tag: '突脸斩杀', summary: '飞索贴脸、破甲斩杀、重推撞墙与瞬爆破阵' },
  },
  ring: {
    a: { name: '超导磁暴流', tag: '高压爆发', summary: '强脉冲磁环、撞壁双爆、超导溅射与高压雷狱' },
    b: { name: '引力控场流', tag: '聚敌调度', summary: '聚磁吸拉、逆向吸波、残轨助推与护盾弹射光环' },
  },
  nail: {
    a: { name: '重甲反伤流', tag: '铁壁阵地', summary: '重锻自愈、荆棘回血、震荡护盾与铁锚要塞封路' },
    b: { name: '破城攻城流', tag: '贯穿突阵', summary: '攻城尖甲、散射飞钉、贯穿冲阵与锁链连锚追杀' },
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
    b: { name: '猎马套索流', tag: '拉扯强控', summary: '聚心震晕、虚晃定桩、弹射绞桩与追魂远拽' },
  },
  mirror: {
    a: { name: '棱镜重炮流', tag: '蓄账核爆', summary: '蓄能高账、重炮上限、血镜刷炮与增幅棱镜群爆' },
    b: { name: '光幕阵列流', tag: '连射护阵', summary: '群体折光、半账贯射、碎晶控距与光门折跃护盾' },
  },
  quake: {
    a: { name: '陨星破阵流', tag: '狂飙秒杀', summary: '疾驰重锤、裂隙飙速、裂岳刷冷与双次贯甲狂吼' },
    b: { name: '崩山震地流', tag: '铁壁控场', summary: '全向旋风锤、连环崩岩晕、撼岳碎石区与群体战盾' },
  },
  gale: {
    a: { name: '双刀流', tag: '多刃连斩', summary: '双镰交叉夹击、疾刃滑道刷冷、残影二段斩与刃涡追猎' },
    b: { name: '龙卷控场流', tag: '风暴压制', summary: '回风滞留吸涡、逆风封路墙、起风留涡与双生风暴眼' },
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
        name: '远距钩矛',
        tag: '破阵锁链',
        effect: '钩矛飞行路径达到最大射程 70% 命中非无敌敌骑时，立即返还本次完整冷却的 20%，远程拉人节奏更快。',
      },
      b: {
        name: '飞索突进钩',
        tag: '孤骑处决',
        effect: '勾中敌骑改为将自身瞬间飞跃拽至目标身前贴脸开启主动撞窗，并立即返还【连刺】冷却 2 秒！',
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
        effect: '同一次三连刺全部命中敌骑时，第 3 刺附加 3 秒流血（每秒 6 伤，共 18 伤，再次触发刷新时长）。',
      },
      b: {
        name: '破甲处决刺',
        tag: '孤骑处决',
        effect: '连刺射程延长 +0.7 格；第 3 刺无视目标 50% 减伤，对生命低于 50% 的敌骑额外追加 +14 点处决伤！',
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
        effect: '盾冲撞中非无敌敌骑立即获得 20 点护盾，持续 2 秒，正面对撞换血更稳健。',
      },
      b: {
        name: '震墙碎盾冲',
        tag: '孤骑处决',
        effect: '盾冲击退速度提升 +45% 并挂上 0.55 秒撞墙印记，目标撞壁/撞柱时追加 18 点壁震重伤并眩晕 0.5 秒！',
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
        effect: '有效蓄势弹出时沿途接触存活友军即可并骑携带冲锋（跟随 0.25 秒主动撞窗协同破阵）。',
      },
      b: {
        name: '孤狼瞬爆弹',
        tag: '孤骑处决',
        effect: '蓄势时长缩短 35%（0.43 秒满蓄），弹出瞬间向周身 2.8 格轰出 18 点踏震推开贴身敌骑并延长主动撞窗 +0.25 秒！',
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
        effect: '展开辉环瞬间脉冲爆发伤害 +8 点，且随身辉环磁场持续时间延长 +1.2 秒。',
      },
      b: {
        name: '聚磁涡旋',
        tag: '引力控场',
        effect: '展开辉环瞬间将 4.2 格内敌骑强力向心拉拽 1.3 格并清空冲势，辉环期间敌方磁阻减速翻倍！',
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
    effect: '斥波轰敌撞壁追加双倍壁震重伤并返还冷却，或切换为逆磁吸波聚敌。',
    branches: {
      a: {
        name: '震壁双爆',
        tag: '超导磁暴',
        effect: '斥波将敌骑轰撞边墙/矮柱时壁震伤翻倍至 30 点，并立即返还 2 秒斥波冷却！',
      },
      b: {
        name: '逆磁吸波',
        tag: '引力控场',
        effect: '磁波射程延长 +1.2 格并反转为引力吸波：将扇区内敌骑与战球强力拉回身前 2 格，顺接辉环/囚环锁杀！',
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
    effect: '壁行弹出追加连锁电弧溅射与穿甲，或切换为高速残轨控场。',
    branches: {
      a: {
        name: '超导雷弹',
        tag: '超导磁暴',
        effect: '壁行弹出撞中敌骑时向 3.0 格内溅射 18 点连锁电弧，且超导撞击无视目标 40% 减伤！',
      },
      b: {
        name: '磁浮残轨',
        tag: '引力控场',
        effect: '壁行巡航与弹出速度提升 +18%，并在弹出起点迸发斥磁脉冲弹开追兵、助推周围友军提速！',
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
    effect: '囚环升级为高压雷狱电网持续电灼，或切换为大口径护盾弹射光环。',
    branches: {
      a: {
        name: '雷狱电网',
        tag: '超导磁暴',
        effect: '囚环持续延长 +0.8 秒，圈内敌骑每秒额外受 10 点高压电灼，撞壁电震伤害提升至 22 点！',
      },
      b: {
        name: '弹射光环',
        tag: '引力控场',
        effect: '囚环半径扩大 +0.6 格；己方或友军穿越囚环时额外获得 18 点护盾（2.2 秒）并立即刷新枪尖冷却！',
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
    effect: '披挂甲垒瞬间立即修缮回复 14 点生命值，且重甲高额减伤持续时间延长 +1.0 秒。',
    branches: {
      a: {
        name: '重锻甲垒',
        tag: '重甲反伤',
        effect: '披挂甲垒瞬间立即回复 14 点生命值，且重甲高额减伤持续时间延长 +1.0 秒。',
      },
      b: {
        name: '攻城尖甲',
        tag: '破城攻城',
        effect: '披挂瞬间震退扩大至 3.6 格并造成 16 点重震伤，甲垒期间直接提速至 7.8 速并延长碎甲范围！',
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
    effect: '刺盾延长反击窗并反刺回血，或切换为宽扇远射破片飞钉炮。',
    branches: {
      a: {
        name: '荆棘回敬',
        tag: '重甲反伤',
        effect: '刺盾反击窗口延长 +0.6 秒；遭敌冲撞反刺时立即回复自身 16 点生命并使目标减速 45%！',
      },
      b: {
        name: '散射飞钉炮',
        tag: '破城攻城',
        effect: '最短蓄势缩至 0.15 秒随时二段齐射，飞钉射程 +1.6 格、扇角扩大至 95° 并附带强减速！',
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
    effect: '顶冲命中获盾震退，或切换为穿透全线的破阵贯穿冲锋。',
    branches: {
      a: {
        name: '铁壁震荡冲',
        tag: '重甲反伤',
        effect: '顶冲撞中敌骑立即获得 22 点重甲护盾（2.2 秒），并在撞击点震退周围 2.6 格敌人！',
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
    effect: '延长定锚与强化铁锚路障，或切换为钉中回拽并刷新顶冲的连招链锚。',
    branches: {
      a: {
        name: '铁锚要塞',
        tag: '重甲反伤',
        effect: '钉住敌骑延长至 1.65 秒；未中钉下的铁锚路障更宽更久，敌撞路障受 22 伤并追加 0.5 秒定身！',
      },
      b: {
        name: '锁链连锚',
        tag: '破城攻城',
        effect: '钉锚命中敌骑立即将其朝自身拽回 1.5 格，并立即返还【顶冲】冷却 3 秒顺接贯穿破锚！',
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
    effect: '连友同步自愈并扩大信标，或切换为高频灼烧减速炎链。',
    branches: {
      a: {
        name: '圣泉双链',
        tag: '圣律护佑',
        effect: '牵链友军时自身同步获等额回血，空地圣链信标半径扩大 +0.8 格、持续延长 +2 秒！',
      },
      b: {
        name: '裁决炎链',
        tag: '锁魂裁决',
        effect: '连敌灼烧提升至每秒 22 伤并减速 25%；空地信标改为灼敌火柱，每 1.2 秒脉冲灼伤近敌 12 点！',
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
    effect: '盾脉粘附敌骑汲取与空域圣盾急行持续时间均延长 +0.8 秒，粘附期间每秒生命回复额外提升 +4 点。',
    branches: {
      a: {
        name: '圣律盾脉',
        tag: '圣律护佑',
        effect: '盾脉粘附敌骑汲取与空域圣盾急行持续均延长 +0.8 秒，粘附期间每秒生命回复额外 +4 点。',
      },
      b: {
        name: '爆脉震裂',
        tag: '锁魂裁决',
        effect: '盾脉引爆或结束时爆裂范围扩至 3.6 格、伤害升至 38 点并眩晕周围敌人 0.5 秒！',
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
    effect: '强化拉友回血护盾，或切换为超远沉默重钩与抓地爆震。',
    branches: {
      a: {
        name: '护佑铁索',
        tag: '圣律护佑',
        effect: '拉友/飞友提供的护盾延长 +1.2 秒并立即为双方回复 16 点生命，抓地形落地同样获 1.5 秒护盾！',
      },
      b: {
        name: '绞杀重钩',
        tag: '锁魂裁决',
        effect: '援勾射程延长 +1.8 格，勾敌额外 +10 伤并沉默 1.2 秒；抓地形落地向周围 2.8 格震荡 18 点伤！',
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
    effect: '侧闪锁定敌骑瞬移绕背时额外追加 +10 点惊雷背刺伤害，并将落地主动撞重击窗口延长 +0.25 秒。',
    branches: {
      a: {
        name: '惊雷背刺',
        tag: '一闪背刺',
        effect: '侧闪锁敌绕背额外追加 +10 点惊雷背刺伤，落地主动撞重击窗口延长 +0.25 秒。',
      },
      b: {
        name: '双影连闪',
        tag: '雷影穿梭',
        effect: '侧闪命中敌骑或跃迁至信标后，3 秒内获 1 次免费【雷闪踏步】（零冷却二次突进或撤离）！',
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
    effect: '淬毒斩杀低血回血，或切换为起手环身雷弧群挂回印。',
    branches: {
      a: {
        name: '绝命淬刃',
        tag: '一闪背刺',
        effect: '突进提速至 8.8；淬毒枪尖命中生命 <50% 的敌骑额外追加 +14 斩杀伤并回复自身 14 血！',
      },
      b: {
        name: '雷弧扫刃',
        tag: '雷影穿梭',
        effect: '开启掠刃瞬间向周身 3.2 格爆发 18 点环身雷斩，并为所有命中敌骑直接挂上 3 秒【回印】！',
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
    effect: '挂印减速且爆印刷侧闪与能量，或切换为群体连锁爆印与脉冲信标。',
    branches: {
      a: {
        name: '聚雷爆印',
        tag: '一闪背刺',
        effect: '挂印瞬间减速目标 35%；引爆回印时立即返还【侧闪】3 秒冷却并回复 15 点必杀能量！',
      },
      b: {
        name: '连锁雷阵',
        tag: '雷影穿梭',
        effect: '引爆回印时同步炸伤周围 2.6 格内敌骑（18 伤）；空地雷影信标扩大感应范围并持续电击挂印！',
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
    effect: '现身劈出高伤破影斩，或切换为穿敌续时提速刷侧闪的游击残影。',
    branches: {
      a: {
        name: '暗影现身斩',
        tag: '一闪背刺',
        effect: '虚影结束或提前现身瞬间，向身前 2.8 格劈出 22 点破影斩击并立即重置枪尖冷却！',
      },
      b: {
        name: '雷影残踪',
        tag: '雷影穿梭',
        effect: '虚影每穿过一名敌骑，延长虚影 +0.45 秒、缩减【侧闪】冷却 2 秒并将疾行提速至 9.2！',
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
    effect: '索爆每轮火麻绳震脉冲基础伤害提升 +4 点（4 轮共 +16 点，有索桩双心交叠时同步享受 +50% 共振增幅）。',
    branches: {
      a: {
        name: '双震索爆',
        tag: '双心连爆',
        effect: '每轮火麻绳震脉冲基础伤害提升 +4 点（4 轮共 +16 点，双心交叠同步享 +50% 共振增幅）。',
      },
      b: {
        name: '聚心震爆',
        tag: '猎马套索',
        effect: '前两轮脉冲命中会将敌骑向爆心拉拢 0.7 格，第 4 轮终爆范围扩大 +0.7 格并震晕 0.45 秒！',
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
    effect: '换位在新旧两点迸发双爆，或切换为超远换位获盾定身。',
    branches: {
      a: {
        name: '爆心换位',
        tag: '双心连爆',
        effect: '与敌骑或索桩换位瞬间，在起止两点各迸发 2.6 格 16 点绳爆震波，换入桩旁触发双响轰炸！',
      },
      b: {
        name: '虚晃定桩',
        tag: '猎马套索',
        effect: '换位射程延长 +1.8 格，与敌骑换位后自身获 22 点护盾（2 秒）并使被换敌骑原地定身 0.7 秒！',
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
    effect: '砸地重伤并令索桩持续灼烧周围敌骑，或切换为高速弹射绞桩。',
    branches: {
      a: {
        name: '烈火共振桩',
        tag: '双心连爆',
        effect: '索桩砸地半径扩至 2.7 格、砸伤升至 28；索桩持续延长 +2.5 秒并持续灼烧贴近 2.2 格敌骑！',
      },
      b: {
        name: '弹射绞桩',
        tag: '猎马套索',
        effect: '己方撞击索桩直接弹射至 9.4 破限极速，并立即返还【回索】冷却 3 秒高速拉扯！',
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
    effect: '绷线定身同步引爆索桩，或切换为超远追魂强拽套索。',
    branches: {
      a: {
        name: '绊索震爆',
        tag: '双心连爆',
        effect: '有桩绷线定身敌骑时立即以索桩为中心引爆 18 点震波；无桩套索范围 +1.0 格并重置枪尖冷却！',
      },
      b: {
        name: '追魂套索',
        tag: '猎马套索',
        effect: '无桩猎马套索射程 +1.8 格，命中强拽 2.6 格并定身 0.9 秒；有桩顺索急掠撞敌震晕 0.6 秒！',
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
    effect: '高保底账本与增幅回闪，或切换为团队折光护阵与群体提速。',
    branches: {
      a: {
        name: '蓄能圣镜',
        tag: '棱镜重炮',
        effect: '折光保底账本提升至 28 点，期间吸伤按 125% 入账，折光结束回闪伤害提升至 28 点！',
      },
      b: {
        name: '折光护阵',
        tag: '光幕阵列',
        effect: '开启折光同时赋予 4.2 格内友军 1.8 秒折光护佑，结束瞬间为自身与周围友军加速至 8.2 速！',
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
    effect: '反照圣镜光束的基础保底伤害提升 +10 点（0 账本亦可轰出 34 点），且满账本单发伤害上限提升 +12 点至 90 点。',
    branches: {
      a: {
        name: '棱镜重炮',
        tag: '棱镜重炮',
        effect: '反照保底伤害 +10（0 账本即 34 伤），单发伤害上限提升 +12 点至 90 点一炮定乾坤！',
      },
      b: {
        name: '折跃连射',
        tag: '光幕阵列',
        effect: '仅消耗 50% 账本保留余量供连发，光束变为贯通路径全部敌骑；照中己方镜壁立减 3 秒冷却！',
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
    effect: '扩大裂镜半径、暴涨账本与刷新反照，或切换为免自损碎晶减速域。',
    branches: {
      a: {
        name: '血镜狂潮',
        tag: '棱镜重炮',
        effect: '裂镜范围扩至 4.0 格、注账升至 40 点，每命中 1 敌回 15 血并立即缩减【反照】冷却 2.5 秒！',
      },
      b: {
        name: '碎晶减速域',
        tag: '光幕阵列',
        effect: '裂镜全程免除自损血量，命中敌骑将其震退 1.6 格并强减速 50%，安全拉距持续压制！',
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
    effect: '加宽棱镜壁并暴增折射群爆，或切换为护盾加速光门壁。',
    branches: {
      a: {
        name: '增幅棱壁',
        tag: '棱镜重炮',
        effect: '镜壁宽度加长 +1.0 格；反照光束照射镜壁触发的群爆半径扩大至 4.8 格、伤害额外 +16 点！',
      },
      b: {
        name: '光门折跃壁',
        tag: '光幕阵列',
        effect: '镜壁持续延长 +1.8 秒；我方触壁提速至 9.2 并获 20 点护盾（2 秒），敌骑撞壁眩晕 0.5 秒！',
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
    effect: '倍增马速动量巨伤并挂碎壁伤，或切换为 360° 全向回血旋风锤。',
    branches: {
      a: {
        name: '疾驰重锤',
        tag: '陨星破阵',
        effect: '摆锤动量加成上限翻倍（满速轰出 54 伤），抽飞敌骑挂 0.5 秒撞壁标记撞墙追加 16 点碎壁伤！',
      },
      b: {
        name: '360° 旋风锤',
        tag: '崩山震地',
        effect: '横扫由 120° 升级为 360° 全向环扫，命中任意敌骑立即回复 14 点生命并返还 1.5 秒冷却！',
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
    effect: '超长裂隙追击加速并刷枪尖，或切换为必爆末端余震与范围震晕。',
    branches: {
      a: {
        name: '裂隙追袭',
        tag: '陨星破阵',
        effect: '裂地冲击波延长至 8.2 格、命中立即重置枪尖冷却，震锤踏入己方裂隙直接提速至 8.4 速冲锋！',
      },
      b: {
        name: '连环崩岩',
        tag: '崩山震地',
        effect: '裂地末端无障碍也会自动迸发 3.4 格 24 点余震；震碎障碍或撞柱则附加 0.65 秒群体眩晕！',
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
    effect: '踏岳腾空越过障碍物或落地命中敌骑时立即返还本次冷却的 25%，且落地重踏范围扩大 +0.4 格、伤害提升 +8 点。',
    branches: {
      a: {
        name: '裂岳踏破',
        tag: '陨星破阵',
        effect: '腾空越过障碍或落地命中返还 25% 冷却，且落地重踏范围扩大 +0.4 格、伤害提升 +8 点。',
      },
      b: {
        name: '撼岳震穹',
        tag: '崩山震地',
        effect: '跃距延长至 5.6 格、落地眩晕延至 1.0 秒，并在落点铺出 3.2 格碎石强减速区（3 秒）锁死敌阵！',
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
    effect: '双次高穿甲贯甲重击并刷摆锤，或切换为巨额群体护盾与怒吼眩晕。',
    branches: {
      a: {
        name: '狂犀破甲吼',
        tag: '陨星破阵',
        effect: '【贯甲重击】升级为连发 2 次且无视目标 75% 减伤，开启瞬间立即返还【摆锤】冷却 3 秒！',
      },
      b: {
        name: '磐石战吼',
        tag: '崩山震地',
        effect: '战意护盾升至 55 点（3.8 秒）、怒吼扩大至 3.6 格并眩晕周围敌骑 0.55 秒，同时为友军赋予 25 盾！',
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
    effect: '双刀流投出主副交叉双镰接刀刷枪尖，或龙卷控场流令旋镰终点滞留 1.2 秒形成吸风涡流！',
    branches: {
      a: {
        name: '双镰交叉',
        tag: '双刀流',
        effect: '主镰回程 +8 伤且接刀重置枪尖冷却与延长疾风步 +0.8 秒；同时错角 18° 飞出副风镰双刃夹击（60% 伤）！',
      },
      b: {
        name: '回风滞留',
        tag: '龙卷控场流',
        effect: '旋镰飞至终点原地高速滞留 1.2 秒化作吸风涡流，持续将 2.6 格内敌骑拉向刀心割裂再拽回！',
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
    effect: '踏轨刷旋镰/燕返冷却并附风刃割裂，或切换为超宽持久逆风封路墙。',
    branches: {
      a: {
        name: '疾刃滑道',
        tag: '双刀流',
        effect: '风镰驶入顺风轨立即返还【旋镰】与【燕返】各 1.5 秒冷却，顺风期间对轨内贴近敌骑额外追加 16 点风刃伤！',
      },
      b: {
        name: '逆风封路墙',
        tag: '龙卷控场流',
        effect: '风轨宽度扩大 +50%、持续延长 +1.5 秒，敌骑闯入持续受强力逆风掀退与航向偏转！',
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
    effect: '瞬跃残影二段环斩/无镰交叉双风刃，或切换为起跳原位留小型龙卷控场。',
    branches: {
      a: {
        name: '残影二段斩',
        tag: '双刀流',
        effect: '瞬跃旋镰后重置枪尖并在 0.32 秒后于落点触发二次 18 点风影爆斩；无镰滑步改为交叉齐射两道破风刃！',
      },
      b: {
        name: '起风留涡',
        tag: '龙卷控场流',
        effect: '燕返瞬跃或滑步瞬间，在起跳原位卷起一枚持续 2.2 秒的小型游走龙卷持续偏转拉扯追兵！',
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
    effect: '龙卷高速锁敌追猎并即时进化场内旋镰，或切换为双生镜像风暴眼大范围封路。',
    branches: {
      a: {
        name: '刃涡追猎',
        tag: '双刀流',
        effect: '龙卷提速 +65% 自动转向追猎最近敌骑，接触时喷射风刃追加爆发，并瞬间进化场上全部旋镰为狂风巨刃！',
      },
      b: {
        name: '双生风暴眼',
        tag: '龙卷控场流',
        effect: '单次施放左右对称唤出两道镜像游走龙卷（半径各 +0.4 格、持续 +0.8 秒），双风眼联手封锁全场！',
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
