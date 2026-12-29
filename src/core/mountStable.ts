import { nextRandom } from './rng';
import type { HeroId } from '../heroes/heroIds';
import type { CampaignChapterId } from './pveTypes';

export const STABLE_GRID_COLS = 4;
export const STABLE_GRID_ROWS = 4;
export const STABLE_GRID_SIZE = STABLE_GRID_COLS * STABLE_GRID_ROWS;

export const MOUNT_SUMMON_OATS_COST = 2;
export const MOUNT_SUMMON_GOLD_COST = 90;
export const MOUNT_DAILY_FREE_SUMMON_LIMIT = 2;
export const MOUNT_PITY_MAX = 3;
export const MOUNT_GRAZING_CAP_HOURS = 12;
export const MOUNT_EMBLEM_T2_COST = 12;
export const MOUNT_EMBLEM_CATALYST_COST = 10;

export const MOUNT_BASE_LINEAGES = ['ember', 'iron', 'gale', 'frost'] as const;
export type MountBaseLineage = (typeof MOUNT_BASE_LINEAGES)[number];

export const MOUNT_HYBRID_SPECIES = [
  'phoenix_gryphon',
  'magma_rhino',
  'twin_unicorn',
  'storm_panther',
  'glacier_rhino',
  'aurora_gryphon',
] as const;
export type MountHybridSpeciesId = (typeof MOUNT_HYBRID_SPECIES)[number];

export const MOUNT_SPECIES_IDS = [
  ...MOUNT_BASE_LINEAGES,
  ...MOUNT_HYBRID_SPECIES,
] as const;
export type MountSpeciesId = (typeof MOUNT_SPECIES_IDS)[number];

export type MountTier = 1 | 2 | 3 | 4 | 5 | 6;

export const MOUNT_GENE_IDS = [
  'fiery',
  'steady',
  'keen',
  'valiant',
  'lucky',
  'bountiful',
  'precocious',
  'pureblood',
] as const;
export type MountGeneId = (typeof MOUNT_GENE_IDS)[number];

export type MountTraitId =
  | 'ember_trail'
  | 'iron_quake'
  | 'gale_vanguard'
  | 'frost_veil'
  | 'phoenix_feather'
  | 'magma_counter'
  | 'frostfire_ring'
  | 'storm_sweep'
  | 'glacier_bastion'
  | 'aurora_glide';

export type MountGeneCategory = 'combat' | 'pasture' | 'merge';

export type MountGeneDef = {
  id: MountGeneId;
  name: string;
  short: string;
  category: MountGeneCategory;
  accent: string;
  desc: string;
};

export const MOUNT_GENE_DEFS: Readonly<Record<MountGeneId, MountGeneDef>> = {
  fiery: {
    id: 'fiery',
    name: '烈性',
    short: '烈',
    category: 'combat',
    accent: '#ef6c35',
    desc: '触发血脉特技后 1.2s 内策马提速 +4%',
  },
  steady: {
    id: 'steady',
    name: '沉稳',
    short: '稳',
    category: 'combat',
    accent: '#7c8ca3',
    desc: '急刹掉头或受重击时特技冷却额外 -0.6s',
  },
  keen: {
    id: 'keen',
    name: '灵犀',
    short: '灵',
    category: 'combat',
    accent: '#38bdf8',
    desc: '每次触发血脉特技额外回复 2 点必杀能量',
  },
  valiant: {
    id: 'valiant',
    name: '铁胆',
    short: '胆',
    category: 'combat',
    accent: '#f59e0b',
    desc: '血量低于 40% 时血脉特技冷却恢复 +25%',
  },
  lucky: {
    id: 'lucky',
    name: '招财',
    short: '财',
    category: 'pasture',
    accent: '#eab308',
    desc: '留在牧场放牧时，金币产出 +40%',
  },
  bountiful: {
    id: 'bountiful',
    name: '丰草',
    short: '草',
    category: 'pasture',
    accent: '#22c55e',
    desc: '放牧收获时额外积累金穗燕麦',
  },
  precocious: {
    id: 'precocious',
    name: '早熟',
    short: '熟',
    category: 'merge',
    accent: '#ec4899',
    desc: '参与升阶或杂交时 20% 概率触发【繁育暴击】返还 1 匹同系 T1 幼驹',
  },
  pureblood: {
    id: 'pureblood',
    name: '灵血',
    short: '血',
    category: 'merge',
    accent: '#a855f7',
    desc: '参与跨系杂交时，隐藏异变概率额外 +18%',
  },
};

export type MountTierMeta = {
  tier: MountTier;
  label: string;
  short: string;
  accent: string;
  border: string;
  visualScale: number;
  /** 战斗特技强度系数（T5 即达 1.00 封顶，T6 与 T5 严格平齐守住竞技公平） */
  combatPower: number;
  /** 特技冷却倍率（越低越快，T5/T6 相同） */
  cdMul: number;
  grazingGoldPerHour: number;
  retireGold: number;
  retireEmblems: number;
  armorDesc: string;
};

export const MOUNT_TIER_META: Readonly<Record<MountTier, MountTierMeta>> = {
  1: {
    tier: 1,
    label: '幼驹',
    short: 'T1',
    accent: '#94a3b8',
    border: '#64748b',
    visualScale: 0.9,
    combatPower: 0.68,
    cdMul: 1.24,
    grazingGoldPerHour: 6,
    retireGold: 35,
    retireEmblems: 2,
    armorDesc: '轻巧幼驹形态',
  },
  2: {
    tier: 2,
    label: '良驹',
    short: 'T2',
    accent: '#4f98e8',
    border: '#2563eb',
    visualScale: 0.97,
    combatPower: 0.78,
    cdMul: 1.15,
    grazingGoldPerHour: 14,
    retireGold: 75,
    retireEmblems: 4,
    armorDesc: '成年良驹皮鞍',
  },
  3: {
    tier: 3,
    label: '战驹',
    short: 'T3',
    accent: '#34d399',
    border: '#059669',
    visualScale: 1.0,
    combatPower: 0.87,
    cdMul: 1.07,
    grazingGoldPerHour: 30,
    retireGold: 150,
    retireEmblems: 8,
    armorDesc: '银铁额甲 · 解锁跨系杂交',
  },
  4: {
    tier: 4,
    label: '名驹',
    short: 'T4',
    accent: '#a855f7',
    border: '#7c3aed',
    visualScale: 1.03,
    combatPower: 0.94,
    cdMul: 1.02,
    grazingGoldPerHour: 65,
    retireGold: 290,
    retireEmblems: 14,
    armorDesc: '鎏金甲纹 · 满速血脉流光 + 双基因',
  },
  5: {
    tier: 5,
    label: '传奇',
    short: 'T5',
    accent: '#f59e0b',
    border: '#d97706',
    visualScale: 1.06,
    combatPower: 1.0,
    cdMul: 0.96,
    grazingGoldPerHour: 130,
    retireGold: 520,
    retireEmblems: 24,
    armorDesc: '皇家金冠额饰 · 竞技战力封顶',
  },
  6: {
    tier: 6,
    label: '神话',
    short: 'T6',
    accent: '#fb7185',
    border: '#e11d48',
    visualScale: 1.09,
    combatPower: 1.0,
    cdMul: 0.96,
    grazingGoldPerHour: 260,
    retireGold: 920,
    retireEmblems: 42,
    armorDesc: '圣殿光翼异象 · 与 T5 公平同战力',
  },
};

export type MountSpeciesSpec = {
  id: MountSpeciesId;
  name: string;
  shortName: string;
  lineage: MountBaseLineage;
  isHybrid: boolean;
  parents?: readonly [MountBaseLineage, MountBaseLineage];
  /** 低阶(T1-T2)与高阶(T3-T6)分别映射到的真实六层奔跑坐骑精灵源 */
  spriteHeroLow: HeroId;
  spriteHeroHigh: HeroId;
  /** 坐骑本体轻度血脉色染（0xffffff 表示保留原生贴图色彩） */
  coatTint: number;
  primaryColor: number;
  secondaryColor: number;
  accentCss: string;
  secondaryCss: string;
  traitId: MountTraitId;
  traitName: string;
  baseCdSec: number;
  traitSummary: string;
  /** 首次点亮该物种图鉴时的里程碑奖励 */
  codexGold: number;
  codexOats: number;
  codexCatalysts: number;
  /** T1~T6 阶位专属称谓后缀 */
  tierTitles: readonly [string, string, string, string, string, string];
};

export const MOUNT_SPECIES: Readonly<Record<MountSpeciesId, MountSpeciesSpec>> = {
  ember: {
    id: 'ember',
    name: '赤焰烈鬃',
    shortName: '赤焰驹',
    lineage: 'ember',
    isHybrid: false,
    spriteHeroLow: 'hook',
    spriteHeroHigh: 'hook',
    coatTint: 0xffd7ba,
    primaryColor: 0xff6b2b,
    secondaryColor: 0xffc145,
    accentCss: '#f97316',
    secondaryCss: '#fbbf24',
    traitId: 'ember_trail',
    traitName: '踏火灼径',
    baseCdSec: 8.6,
    traitSummary: '满速直冲 0.55s 后拖出 1.9s 灼热蹄火带，灼伤并轻缓穿行敌骑',
    codexGold: 120,
    codexOats: 3,
    codexCatalysts: 0,
    tierTitles: ['赤焰马驹', '烈鬃骏马', '赤铁炎驹', '鎏金烈马', '焚天战驹', '赤阳神驹'],
  },
  iron: {
    id: 'iron',
    name: '玄铁重蹄',
    shortName: '玄铁兽',
    lineage: 'iron',
    isHybrid: false,
    spriteHeroLow: 'well',
    spriteHeroHigh: 'nail',
    coatTint: 0xe7dfd5,
    primaryColor: 0xd4a24c,
    secondaryColor: 0x94a3b8,
    accentCss: '#d97706',
    secondaryCss: '#94a3b8',
    traitId: 'iron_quake',
    traitName: '勒马震岳',
    baseCdSec: 8.4,
    traitSummary: '高速拉缰急刹 ≥0.32s 瞬间震出玄铁微震波，弹开贴脸敌骑并获 0.5s 稳态',
    codexGold: 120,
    codexOats: 3,
    codexCatalysts: 0,
    tierTitles: ['铁角幼羊', '重蹄战羊', '玄甲战猪', '鎏金铁彘', '镇岳铁兽', '玄皇战兽'],
  },
  gale: {
    id: 'gale',
    name: '苍岚疾羽',
    shortName: '苍岚驹',
    lineage: 'gale',
    isHybrid: false,
    spriteHeroLow: 'gale',
    spriteHeroHigh: 'gale',
    coatTint: 0xffffff,
    primaryColor: 0x2dd4bf,
    secondaryColor: 0xa7f3d0,
    accentCss: '#14b8a6',
    secondaryCss: '#6ee7b7',
    traitId: 'gale_vanguard',
    traitName: '御风先驱',
    baseCdSec: 8.2,
    traitSummary: '开闸与脱战松缰 2.1s 后触发御风疾驰，显著加快直道起冲蓄势',
    codexGold: 120,
    codexOats: 3,
    codexCatalysts: 0,
    tierTitles: ['风羽幼驹', '青羽疾驹', '苍岚战驹', '乘风名驹', '御风神驹', '青冥圣驹'],
  },
  frost: {
    id: 'frost',
    name: '星霜辉角',
    shortName: '星霜鹿',
    lineage: 'frost',
    isHybrid: false,
    spriteHeroLow: 'ring',
    spriteHeroHigh: 'ring',
    coatTint: 0xe6f4ff,
    primaryColor: 0x38bdf8,
    secondaryColor: 0xc4b5fd,
    accentCss: '#0ea5e9',
    secondaryCss: '#a78bfa',
    traitId: 'frost_veil',
    traitName: '霜弧凝纱',
    baseCdSec: 8.8,
    traitSummary: '高速压弯持续 ≥0.70s 后凝结 2.0s 霜光护纱，抵挡擦伤并回复必杀能量',
    codexGold: 120,
    codexOats: 3,
    codexCatalysts: 0,
    tierTitles: ['霜林幼鹿', '星角灵鹿', '寒银灵鹿', '星辉名鹿', '北境圣鹿', '星穹神鹿'],
  },
  phoenix_gryphon: {
    id: 'phoenix_gryphon',
    name: '炽羽天鹫',
    shortName: '炽羽鹫',
    lineage: 'ember',
    isHybrid: true,
    parents: ['ember', 'gale'],
    spriteHeroLow: 'chain',
    spriteHeroHigh: 'chain',
    coatTint: 0xffe4c4,
    primaryColor: 0xff6b2b,
    secondaryColor: 0x2dd4bf,
    accentCss: '#fb923c',
    secondaryCss: '#2dd4bf',
    traitId: 'phoenix_feather',
    traitName: '流火先驱',
    baseCdSec: 8.2,
    traitSummary: '起冲疾驰提速，冲至满速瞬间展翼铺开双色炽羽灼痕',
    codexGold: 260,
    codexOats: 4,
    codexCatalysts: 1,
    tierTitles: ['炽羽雏鹫', '炽羽鹫', '炽羽战鹫', '炽羽天鹫', '焚风圣鹫', '赤霄神鹫'],
  },
  magma_rhino: {
    id: 'magma_rhino',
    name: '熔炉战犀',
    shortName: '熔炉犀',
    lineage: 'iron',
    isHybrid: true,
    parents: ['ember', 'iron'],
    spriteHeroLow: 'quake',
    spriteHeroHigh: 'quake',
    coatTint: 0xffd5b8,
    primaryColor: 0xf97316,
    secondaryColor: 0xd4a24c,
    accentCss: '#ea580c',
    secondaryCss: '#f59e0b',
    traitId: 'magma_counter',
    traitName: '炽铁回马',
    baseCdSec: 8.4,
    traitSummary: '高速急刹掉头震退近身敌骑，同时在脚下点燃熔岩余烬带',
    codexGold: 260,
    codexOats: 4,
    codexCatalysts: 1,
    tierTitles: ['熔炉幼犀', '熔炉犀', '玄火战犀', '熔炉战犀', '焚岳魔犀', '熔皇圣犀'],
  },
  twin_unicorn: {
    id: 'twin_unicorn',
    name: '冰焰独角兽',
    shortName: '冰焰兽',
    lineage: 'frost',
    isHybrid: true,
    parents: ['ember', 'frost'],
    spriteHeroLow: 'mirror',
    spriteHeroHigh: 'mirror',
    coatTint: 0xf4f0ff,
    primaryColor: 0x38bdf8,
    secondaryColor: 0xff6b2b,
    accentCss: '#38bdf8',
    secondaryCss: '#fb923c',
    traitId: 'frostfire_ring',
    traitName: '霜火变奏',
    baseCdSec: 8.5,
    traitSummary: '满速切入压弯时绽放霜火双环，自身获霜纱护体并轻灼近敌',
    codexGold: 260,
    codexOats: 4,
    codexCatalysts: 1,
    tierTitles: ['冰焰幼兽', '冰焰驹', '棱焰灵兽', '冰焰独角兽', '双极圣兽', '穹辉神兽'],
  },
  storm_panther: {
    id: 'storm_panther',
    name: '罡风暗豹',
    shortName: '罡风豹',
    lineage: 'gale',
    isHybrid: true,
    parents: ['iron', 'gale'],
    spriteHeroLow: 'arc',
    spriteHeroHigh: 'arc',
    coatTint: 0xdff7f4,
    primaryColor: 0x2dd4bf,
    secondaryColor: 0xf59e0b,
    accentCss: '#14b8a6',
    secondaryCss: '#eab308',
    traitId: 'storm_sweep',
    traitName: '旋风稳步',
    baseCdSec: 8.1,
    traitSummary: '脱战提速起冲，且急刹瞬间卷出罡风旋流将贴脸敌骑甩偏',
    codexGold: 260,
    codexOats: 4,
    codexCatalysts: 1,
    tierTitles: ['罡风幼豹', '暗风豹', '裂风战豹', '罡风暗豹', '雷岚影豹', '天煞神豹'],
  },
  glacier_rhino: {
    id: 'glacier_rhino',
    name: '曜冰铁犀',
    shortName: '曜冰犀',
    lineage: 'frost',
    isHybrid: true,
    parents: ['iron', 'frost'],
    spriteHeroLow: 'quake',
    spriteHeroHigh: 'quake',
    coatTint: 0xcbe9ff,
    primaryColor: 0x60a5fa,
    secondaryColor: 0xe2e8f0,
    accentCss: '#3b82f6',
    secondaryCss: '#cbd5e1',
    traitId: 'glacier_bastion',
    traitName: '冰甲镇岳',
    baseCdSec: 8.7,
    traitSummary: '压弯或急刹时凝结曜冰护盾并释放冷霜微震，稳住阵脚并回充能量',
    codexGold: 260,
    codexOats: 4,
    codexCatalysts: 1,
    tierTitles: ['曜冰幼犀', '霜铁犀', '寒甲战犀', '曜冰铁犀', '极冰巨犀', '永冻神犀'],
  },
  aurora_gryphon: {
    id: 'aurora_gryphon',
    name: '极光圣鹫',
    shortName: '极光鹫',
    lineage: 'gale',
    isHybrid: true,
    parents: ['gale', 'frost'],
    spriteHeroLow: 'chain',
    spriteHeroHigh: 'chain',
    coatTint: 0xdbf8ff,
    primaryColor: 0x22d3ee,
    secondaryColor: 0xc084fc,
    accentCss: '#06b6d4',
    secondaryCss: '#c084fc',
    traitId: 'aurora_glide',
    traitName: '极光疾弧',
    baseCdSec: 8.3,
    traitSummary: '脱战起冲与高速压弯联动触发极光羽纱，顺滑切弯并额外回复必杀能量',
    codexGold: 260,
    codexOats: 4,
    codexCatalysts: 1,
    tierTitles: ['极光雏鹫', '星羽鹫', '流光战鹫', '极光圣鹫', '天穹星鹫', '苍穹神鹫'],
  },
};

export const HERO_DEFAULT_MOUNT_LINEAGE: Readonly<Record<HeroId, MountBaseLineage>> = {
  hook: 'ember',
  ring: 'frost',
  nail: 'iron',
  chain: 'gale',
  arc: 'gale',
  well: 'iron',
  mirror: 'frost',
  quake: 'iron',
  gale: 'gale',
  prism: 'frost',
};

export const HERO_DEFAULT_MOUNT_GENE: Readonly<Record<HeroId, MountGeneId>> = {
  hook: 'fiery',
  ring: 'keen',
  nail: 'steady',
  chain: 'valiant',
  arc: 'fiery',
  well: 'steady',
  mirror: 'keen',
  quake: 'valiant',
  gale: 'fiery',
  prism: 'keen',
};

export type MountHandlingMods = {
  /** 赤焰血统（急刹响马刺）：大角度勒马掉头蓄弹速度增幅 */
  haunchRateBonus: number;
  /** 赤焰血统（急刹响马刺）：回正蹬地起步爆发速度（格/秒） */
  haunchLaunchBurst: number;
  /** 玄铁血统（重甲镇岳鞍）：所受击退冲量减免比例 */
  kbResistPct: number;
  /** 玄铁血统（重甲镇岳鞍）：所受硬控/沉默时长减免比例 */
  ccResistPct: number;
  /** 玄铁血统（重甲镇岳鞍）：直道加速度倍率（纯玄铁 0.95 / 异变含玄铁 0.97 / 其余 1） */
  accelScale: number;
  /** 苍岚血统（游牧轻骑鞍）：战马压弯/修线转向角速度增益比例 */
  turnRatePct: number;
  /** 苍岚血统（游牧轻骑鞍）：保底巡航速度增量（格/秒） */
  floorSpeedBonus: number;
  /** 星霜血统（弹射金蹄铁）：撞墙/撞桩瞬时超速弹射增量（格/秒） */
  wallBounceSpeed: number;
  /** 星霜血统（弹射金蹄铁）：碰撞强拧窗口延长（秒） */
  fineTuneBonus: number;
};

export const MOUNT_LINEAGE_HANDLING_LABEL: Readonly<
  Record<MountBaseLineage, { title: string; focus: string }>
> = {
  ember: { title: '急刹响马刺手感', focus: '急刹快速蓄弹 · 回正起步爆发冲势' },
  iron: { title: '重甲镇岳鞍手感', focus: '高额抗击退稳盘 · 缩减硬控与沉默' },
  gale: { title: '游牧轻骑鞍手感', focus: '灵动压弯转向 · 提升保底巡航速度' },
  frost: { title: '弹射金蹄铁手感', focus: '弹墙超速折返 · 延长撞后强拧窗' },
};

export type OwnedMount = {
  uid: string;
  speciesId: MountSpeciesId;
  tier: MountTier;
  primaryGene: MountGeneId;
  secondaryGene?: MountGeneId;
  /** 0..15 表示位于 4×4 繁育牧场格位；-1 表示已与某位骑士结契出栏（不占 4×4 繁育格） */
  slotIndex: number;
  locked?: boolean;
  obtainedAt: number;
  isNew?: boolean;
  /** 结契坐骑局内是否幻化为该血统/异变物种精灵；默认 false 保留骑士本命战兽剪影 */
  useSpeciesSprite?: boolean;
  /** 仅运行时标记：该坐骑由「御厩共鸣」保底生成，不写入持久存档 */
  isResonant?: boolean;
};

export type MountCombatModifiers = MountHandlingMods & {
  uid: string;
  speciesId: MountSpeciesId;
  speciesName: string;
  displayTitle: string;
  lineage: MountBaseLineage;
  isHybrid: boolean;
  tier: MountTier;
  /** 实际局内六层坐骑精灵归属（默认保留英雄本命战兽，开启幻化异兽后切换至物种精灵） */
  spriteHeroId: HeroId;
  /** 该物种自身的六层精灵归属（用于图鉴/马厩展示或开启幻化时） */
  speciesSpriteHeroId: HeroId;
  coatTint: number;
  primaryColor: number;
  secondaryColor: number;
  visualScale: number;
  traitId: MountTraitId;
  traitName: string;
  traitCdSec: number;
  /** 经竞技场公平折算后的有效战力系数 (0.49..1.00) */
  powerScale: number;
  /** 是否为「御厩共鸣」保底加持状态 */
  isResonant: boolean;
  primaryGene: MountGeneId;
  secondaryGene?: MountGeneId;
  /** 战斗基因聚合标记 */
  hasFiery: boolean;
  hasSteady: boolean;
  hasKeen: boolean;
  hasValiant: boolean;
};

export type CrossBreedPreview = {
  canMerge: boolean;
  mode: 'same' | 'hybrid' | 'blocked';
  reason?: string;
  source: OwnedMount;
  target: OwnedMount;
  nextTier: MountTier;
  hybridSpeciesId?: MountHybridSpeciesId;
  baseMutationRate: number;
  purebloodBonus: number;
  catalystBonus: number;
  finalMutationRate: number;
  pityGuaranteed: boolean;
  keptPrimaryGene: MountGeneId;
  inheritedSecondaryGene?: MountGeneId;
};

export type MergeMountsOutcome = {
  ok: boolean;
  message: string;
  resultMount?: OwnedMount;
  mutated?: boolean;
  precociousBonusMount?: OwnedMount | null;
  usedCatalyst?: boolean;
  codexUnlocked?: boolean;
};

export function isMountSpeciesId(v: unknown): v is MountSpeciesId {
  return typeof v === 'string' && (MOUNT_SPECIES_IDS as readonly string[]).includes(v);
}

export function isMountBaseLineage(v: unknown): v is MountBaseLineage {
  return typeof v === 'string' && (MOUNT_BASE_LINEAGES as readonly string[]).includes(v);
}

export function isMountGeneId(v: unknown): v is MountGeneId {
  return typeof v === 'string' && (MOUNT_GENE_IDS as readonly string[]).includes(v);
}

export function clampMountTier(v: unknown): MountTier {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n <= 1) return 1;
  if (n >= 6) return 6;
  return n as MountTier;
}

export function mountSpriteHeroFor(speciesId: MountSpeciesId, tier: MountTier): HeroId {
  const spec = MOUNT_SPECIES[speciesId];
  return tier >= 3 ? spec.spriteHeroHigh : spec.spriteHeroLow;
}

export function mountDisplayTitle(mount: Pick<OwnedMount, 'speciesId' | 'tier'>): string {
  const spec = MOUNT_SPECIES[mount.speciesId];
  return spec.tierTitles[mount.tier - 1] ?? spec.name;
}

export function mountSpeciesLineage(speciesId: MountSpeciesId): MountBaseLineage {
  return MOUNT_SPECIES[speciesId].lineage;
}

/** 查询两大基础血统对应的隐藏异变神驹配方（顺序无关） */
export function hybridSpeciesForLineages(
  a: MountBaseLineage,
  b: MountBaseLineage,
): MountHybridSpeciesId | null {
  if (a === b) return null;
  for (const id of MOUNT_HYBRID_SPECIES) {
    const parents = MOUNT_SPECIES[id].parents;
    if (!parents) continue;
    if ((parents[0] === a && parents[1] === b) || (parents[0] === b && parents[1] === a)) {
      return id;
    }
  }
  return null;
}

/** 英雄战役各章对应的首通/S 级主题坐骑血统 */
export function mountLineageForCampaignChapter(chapterId: CampaignChapterId): MountBaseLineage {
  switch (chapterId) {
    case 'ch1_hook':
    case 'ch3_nail':
    case 'ch8_quake':
      return 'iron';
    case 'ch2_ring':
    case 'ch4_chain':
    case 'ch7_mirror':
    case 'ch10_prism':
      return 'frost';
    case 'ch5_arc':
    case 'ch6_well':
    case 'ch9_gale':
      return 'gale';
    default:
      return 'ember';
  }
}

export function rollRandomBaseLineage(rng: () => number = nextRandom): MountBaseLineage {
  const idx = Math.floor(rng() * MOUNT_BASE_LINEAGES.length) % MOUNT_BASE_LINEAGES.length;
  return MOUNT_BASE_LINEAGES[Math.max(0, idx)] ?? 'ember';
}

export function rollRandomGene(rng: () => number = nextRandom): MountGeneId {
  const idx = Math.floor(rng() * MOUNT_GENE_IDS.length) % MOUNT_GENE_IDS.length;
  return MOUNT_GENE_IDS[Math.max(0, idx)] ?? 'fiery';
}

export function createOwnedMount(opts: {
  speciesId: MountSpeciesId;
  tier: MountTier;
  slotIndex: number;
  primaryGene?: MountGeneId;
  secondaryGene?: MountGeneId;
  now?: number;
  rng?: () => number;
  isNew?: boolean;
  useSpeciesSprite?: boolean;
}): OwnedMount {
  const now = opts.now ?? Date.now();
  const rng = opts.rng ?? nextRandom;
  const uid = `mnt_${now.toString(36)}_${Math.floor(rng() * 1e7).toString(36)}`;
  const primaryGene = opts.primaryGene ?? rollRandomGene(rng);
  const secondaryGene =
    opts.tier >= 4 && opts.secondaryGene && opts.secondaryGene !== primaryGene
      ? opts.secondaryGene
      : undefined;
  const slotIndex =
    opts.slotIndex < 0 ? -1 : Math.max(0, Math.min(STABLE_GRID_SIZE - 1, Math.floor(opts.slotIndex)));
  return {
    uid,
    speciesId: opts.speciesId,
    tier: clampMountTier(opts.tier),
    primaryGene,
    ...(secondaryGene ? { secondaryGene } : {}),
    slotIndex,
    obtainedAt: now,
    isNew: opts.isNew ?? true,
    ...(opts.useSpeciesSprite ? { useSpeciesSprite: true } : {}),
  };
}

export function sanitizeOwnedMount(raw: unknown, usedSlots: Set<number>): OwnedMount | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.uid !== 'string' || !rec.uid.trim()) return null;
  if (!isMountSpeciesId(rec.speciesId)) return null;
  const tier = clampMountTier(rec.tier);
  const primaryGene = isMountGeneId(rec.primaryGene) ? rec.primaryGene : 'fiery';
  const secondaryGene =
    tier >= 4 && isMountGeneId(rec.secondaryGene) && rec.secondaryGene !== primaryGene
      ? rec.secondaryGene
      : undefined;
  let slotIndex = typeof rec.slotIndex === 'number' && Number.isFinite(rec.slotIndex)
    ? Math.max(0, Math.min(STABLE_GRID_SIZE - 1, Math.floor(rec.slotIndex)))
    : -1;
  if (slotIndex < 0 || usedSlots.has(slotIndex)) {
    slotIndex = findFirstFreeSlot(usedSlots);
  }
  if (slotIndex < 0) return null;
  usedSlots.add(slotIndex);
  return {
    uid: rec.uid.trim(),
    speciesId: rec.speciesId,
    tier,
    primaryGene,
    ...(secondaryGene ? { secondaryGene } : {}),
    slotIndex,
    locked: rec.locked === true,
    obtainedAt: typeof rec.obtainedAt === 'number' && Number.isFinite(rec.obtainedAt) ? rec.obtainedAt : 0,
    isNew: rec.isNew === true,
    ...(rec.useSpeciesSprite === true ? { useSpeciesSprite: true } : {}),
  };
}

/** 校验已与特定骑士结契出栏的专属坐骑（不占用 4×4 繁育格，slotIndex 恒为 -1） */
export function sanitizeBoundHeroMount(raw: unknown): OwnedMount | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (typeof rec.uid !== 'string' || !rec.uid.trim()) return null;
  if (!isMountSpeciesId(rec.speciesId)) return null;
  const tier = clampMountTier(rec.tier);
  const primaryGene = isMountGeneId(rec.primaryGene) ? rec.primaryGene : 'fiery';
  const secondaryGene =
    tier >= 4 && isMountGeneId(rec.secondaryGene) && rec.secondaryGene !== primaryGene
      ? rec.secondaryGene
      : undefined;
  return {
    uid: rec.uid.trim(),
    speciesId: rec.speciesId,
    tier,
    primaryGene,
    ...(secondaryGene ? { secondaryGene } : {}),
    slotIndex: -1,
    locked: rec.locked === true,
    obtainedAt: typeof rec.obtainedAt === 'number' && Number.isFinite(rec.obtainedAt) ? rec.obtainedAt : 0,
    isNew: rec.isNew === true,
    ...(rec.useSpeciesSprite === true ? { useSpeciesSprite: true } : {}),
  };
}

export function findFirstFreeSlot(usedSlots: ReadonlySet<number>): number {
  for (let i = 0; i < STABLE_GRID_SIZE; i += 1) {
    if (!usedSlots.has(i)) return i;
  }
  return -1;
}

export function mountUsedSlotSet(mounts: readonly OwnedMount[]): Set<number> {
  const s = new Set<number>();
  for (const m of mounts) {
    if (m.slotIndex >= 0 && m.slotIndex < STABLE_GRID_SIZE) {
      s.add(m.slotIndex);
    }
  }
  return s;
}

/** 初始新手马厩体验包：赠送 2 匹同系 T1 赤焰幼驹（进马厩即可立刻拖拽体验首次二合一！）+ 1 匹 T1 苍岚幼驹。 */
export function createStarterStableMounts(now = Date.now()): OwnedMount[] {
  return [
    {
      uid: 'mnt_starter_ember_1',
      speciesId: 'ember',
      tier: 1,
      primaryGene: 'fiery',
      slotIndex: 0,
      obtainedAt: now,
      isNew: true,
    },
    {
      uid: 'mnt_starter_ember_2',
      speciesId: 'ember',
      tier: 1,
      primaryGene: 'precocious',
      slotIndex: 1,
      obtainedAt: now + 1,
      isNew: true,
    },
    {
      uid: 'mnt_starter_gale_1',
      speciesId: 'gale',
      tier: 1,
      primaryGene: 'lucky',
      slotIndex: 2,
      obtainedAt: now + 2,
      isNew: true,
    },
  ];
}

export function mountHasGene(mount: Pick<OwnedMount, 'primaryGene' | 'secondaryGene'>, gene: MountGeneId): boolean {
  return mount.primaryGene === gene || mount.secondaryGene === gene;
}

/** 计算单匹马每小时牧场放牧产出金币（含招财基因加成） */
export function mountGrazingGoldPerHour(mount: OwnedMount): number {
  const base = MOUNT_TIER_META[mount.tier].grazingGoldPerHour;
  return mountHasGene(mount, 'lucky') ? Math.round(base * 1.4) : base;
}

/** 计算整个马厩（含 4×4 牧场 + 骑士专属契约坐骑）每小时总放牧金币产出与丰草基因数量 */
export function stableGrazingRates(
  mounts: readonly OwnedMount[],
  extraBoundMounts: readonly OwnedMount[] = [],
): {
  goldPerHour: number;
  bountifulCount: number;
} {
  let goldPerHour = 0;
  let bountifulCount = 0;
  for (const m of mounts) {
    goldPerHour += mountGrazingGoldPerHour(m);
    if (mountHasGene(m, 'bountiful')) {
      bountifulCount += 1;
    }
  }
  for (const m of extraBoundMounts) {
    goldPerHour += mountGrazingGoldPerHour(m);
    if (mountHasGene(m, 'bountiful')) {
      bountifulCount += 1;
    }
  }
  return { goldPerHour, bountifulCount };
}

/** 计算从 lastHarvestAt 到 now 之间新积累的牧场金币与燕麦 */
export function computeGrazingAccrual(
  mounts: readonly OwnedMount[],
  elapsedMs: number,
  extraBoundMounts: readonly OwnedMount[] = [],
): { gold: number; oats: number } {
  if (mounts.length + extraBoundMounts.length === 0 || elapsedMs <= 0) {
    return { gold: 0, oats: 0 };
  }
  const cappedHours = Math.min(MOUNT_GRAZING_CAP_HOURS, elapsedMs / 3_600_000);
  const { goldPerHour, bountifulCount } = stableGrazingRates(mounts, extraBoundMounts);
  const gold = Math.floor(goldPerHour * cappedHours);
  const oats = bountifulCount > 0 ? Math.floor(bountifulCount * cappedHours * 0.45) : 0;
  return { gold, oats };
}

/** 预览两匹马之间的合成规则（同系升阶 / T3+ 跨系杂交异变 / 不可合成） */
export function previewMountMerge(opts: {
  source: OwnedMount;
  target: OwnedMount;
  pityCount: number;
  useCatalyst: boolean;
}): CrossBreedPreview {
  const { source, target, pityCount, useCatalyst } = opts;
  const base: CrossBreedPreview = {
    canMerge: false,
    mode: 'blocked',
    source,
    target,
    nextTier: target.tier,
    baseMutationRate: 0,
    purebloodBonus: 0,
    catalystBonus: 0,
    finalMutationRate: 0,
    pityGuaranteed: false,
    keptPrimaryGene: target.primaryGene,
  };

  if (source.uid === target.uid) {
    return { ...base, reason: '同一匹坐骑无法自我升阶' };
  }
  if (source.locked) {
    return { ...base, reason: '该材料坐骑已上锁，请先解锁后再消耗' };
  }
  if (source.tier !== target.tier) {
    return { ...base, reason: '需要两匹相同阶位（T1~T5）的坐骑才能升阶或杂交' };
  }
  if (source.tier >= 6) {
    return { ...base, reason: 'T6 神话神驹已达最高进化阶位' };
  }

  const nextTier = clampMountTier(target.tier + 1);
  const keptPrimaryGene = target.primaryGene;
  const candidateSecondary =
    nextTier >= 4
      ? target.secondaryGene && target.secondaryGene !== keptPrimaryGene
        ? target.secondaryGene
        : source.primaryGene !== keptPrimaryGene
          ? source.primaryGene
          : source.secondaryGene && source.secondaryGene !== keptPrimaryGene
            ? source.secondaryGene
            : undefined
      : undefined;

  // 1. 同物种二合一：100% 稳定升阶
  if (source.speciesId === target.speciesId) {
    return {
      ...base,
      canMerge: true,
      mode: 'same',
      nextTier,
      keptPrimaryGene,
      inheritedSecondaryGene: candidateSecondary,
    };
  }

  // 2. 跨血统秘典杂交：T3 及以上、两个不同基础血统可合出对应隐藏异变神驹
  const linA = mountSpeciesLineage(source.speciesId);
  const linB = mountSpeciesLineage(target.speciesId);
  if (source.tier < 3) {
    return {
      ...base,
      reason: '不同血统的跨系秘典杂交需在 T3（战驹）及以上解锁',
    };
  }

  const hybridId = hybridSpeciesForLineages(linA, linB);
  if (!hybridId) {
    // 相同主血统但一个是异变种一个是基础种：允许作为高阶升阶材料，按目标物种稳升
    return {
      ...base,
      canMerge: true,
      mode: 'same',
      nextTier,
      keptPrimaryGene,
      inheritedSecondaryGene: candidateSecondary,
    };
  }

  const baseMutationRate = 0.3;
  const purebloodCount =
    (mountHasGene(source, 'pureblood') ? 1 : 0) + (mountHasGene(target, 'pureblood') ? 1 : 0);
  const purebloodBonus = purebloodCount * 0.18;
  const catalystBonus = useCatalyst ? 0.45 : 0;
  const pityGuaranteed = pityCount >= MOUNT_PITY_MAX;
  const finalMutationRate = pityGuaranteed
    ? 1
    : Math.min(1, baseMutationRate + purebloodBonus + catalystBonus);

  return {
    canMerge: true,
    mode: 'hybrid',
    source,
    target,
    nextTier,
    hybridSpeciesId: hybridId,
    baseMutationRate,
    purebloodBonus,
    catalystBonus,
    finalMutationRate,
    pityGuaranteed,
    keptPrimaryGene,
    inheritedSecondaryGene: candidateSecondary,
  };
}

/** 执行一次坐骑合成（纯函数返回新坐骑、是否触发异变、是否触发早熟返驹） */
export function resolveMountMerge(opts: {
  source: OwnedMount;
  target: OwnedMount;
  pityCount: number;
  useCatalyst: boolean;
  freeSlotForBonus: number;
  now?: number;
  rng?: () => number;
}): {
  preview: CrossBreedPreview;
  resultMount: OwnedMount | null;
  mutated: boolean;
  nextPityCount: number;
  bonusMount: OwnedMount | null;
} {
  const rng = opts.rng ?? nextRandom;
  const now = opts.now ?? Date.now();
  const preview = previewMountMerge({
    source: opts.source,
    target: opts.target,
    pityCount: opts.pityCount,
    useCatalyst: opts.useCatalyst,
  });
  if (!preview.canMerge) {
    return {
      preview,
      resultMount: null,
      mutated: false,
      nextPityCount: opts.pityCount,
      bonusMount: null,
    };
  }

  let resultSpecies: MountSpeciesId = opts.target.speciesId;
  let mutated = false;
  let nextPityCount = opts.pityCount;

  if (preview.mode === 'hybrid' && preview.hybridSpeciesId) {
    const roll = rng();
    if (preview.pityGuaranteed || roll < preview.finalMutationRate) {
      resultSpecies = preview.hybridSpeciesId;
      mutated = true;
      nextPityCount = 0;
    } else {
      resultSpecies = rng() < 0.65 ? opts.target.speciesId : opts.source.speciesId;
      mutated = false;
      nextPityCount = Math.min(MOUNT_PITY_MAX, opts.pityCount + 1);
    }
  }

  const resultMount = createOwnedMount({
    speciesId: resultSpecies,
    tier: preview.nextTier,
    slotIndex: opts.target.slotIndex,
    primaryGene: preview.keptPrimaryGene,
    secondaryGene: preview.inheritedSecondaryGene,
    now,
    rng,
    isNew: true,
    useSpeciesSprite: opts.target.useSpeciesSprite,
  });
  if (opts.target.locked) {
    resultMount.locked = true;
  }

  let bonusMount: OwnedMount | null = null;
  const precociousTrigger =
    (mountHasGene(opts.source, 'precocious') || mountHasGene(opts.target, 'precocious')) &&
    opts.freeSlotForBonus >= 0 &&
    rng() < 0.2;
  if (precociousTrigger) {
    bonusMount = createOwnedMount({
      speciesId: mountSpeciesLineage(resultSpecies),
      tier: 1,
      slotIndex: opts.freeSlotForBonus,
      now: now + 1,
      rng,
      isNew: true,
    });
  }

  return {
    preview,
    resultMount,
    mutated,
    nextPityCount,
    bonusMount,
  };
}

/** 竞技场低段位公平折算（见习草场 0.72 / 橡木校场 0.85 / 白银及以上 1.00） */
export function arenaMountFairnessScale(arenaIndex: number): number {
  if (arenaIndex <= 0) return 0.72;
  if (arenaIndex === 1) return 0.85;
  return 1.0;
}

/**
 * 将四大马具物理手感完整融入四大坐骑基础血统（T5/T6 平齐封顶），
 * 六大跨系异变神兽双亲各继承 60% 物理手感，形成「纯血专精 vs 异变双修」策略深度。
 */
export function compileMountHandling(
  speciesId: MountSpeciesId,
  powerScale: number,
): MountHandlingMods {
  const spec = MOUNT_SPECIES[speciesId];
  const mods: MountHandlingMods = {
    haunchRateBonus: 0,
    haunchLaunchBurst: 0,
    kbResistPct: 0,
    ccResistPct: 0,
    accelScale: 1,
    turnRatePct: 0,
    floorSpeedBonus: 0,
    wallBounceSpeed: 0,
    fineTuneBonus: 0,
  };

  const applyLineage = (lineage: MountBaseLineage, weight: number): void => {
    const k = powerScale * weight;
    switch (lineage) {
      case 'ember':
        mods.haunchRateBonus += Number((0.48 * k).toFixed(3));
        mods.haunchLaunchBurst += Number((1.25 * k).toFixed(2));
        break;
      case 'iron':
        mods.kbResistPct += Number((0.26 * k).toFixed(3));
        mods.ccResistPct += Number((0.22 * k).toFixed(3));
        mods.accelScale = weight >= 0.99 ? 0.95 : 0.97;
        break;
      case 'gale':
        mods.turnRatePct += Number((0.2 * k).toFixed(3));
        mods.floorSpeedBonus += Number((0.42 * k).toFixed(2));
        break;
      case 'frost':
        mods.wallBounceSpeed += Number((1.65 * k).toFixed(2));
        mods.fineTuneBonus += Number((0.2 * k).toFixed(2));
        break;
    }
  };

  if (spec.isHybrid && spec.parents) {
    applyLineage(spec.parents[0], 0.6);
    applyLineage(spec.parents[1], 0.6);
  } else {
    applyLineage(spec.lineage, 1.0);
  }
  return mods;
}

/** 面向大厅与马厩 UI 的坐骑马具物理手感摘要条目 */
export function describeMountHandling(mods: MountHandlingMods): string[] {
  const lines: string[] = [];
  if (mods.haunchRateBonus > 0 || mods.haunchLaunchBurst > 0) {
    lines.push(
      `急刹蓄弹 +${Math.round(mods.haunchRateBonus * 100)}% · 回正爆发 +${mods.haunchLaunchBurst.toFixed(2)} 格/秒`,
    );
  }
  if (mods.kbResistPct > 0 || mods.ccResistPct > 0) {
    const penalty = mods.accelScale < 0.999 ? `（直道加速 -${Math.round((1 - mods.accelScale) * 100)}%）` : '';
    lines.push(
      `抗击退 +${Math.round(mods.kbResistPct * 100)}% · 硬控/沉默减免 ${Math.round(mods.ccResistPct * 100)}%${penalty}`,
    );
  }
  if (mods.turnRatePct > 0 || mods.floorSpeedBonus > 0) {
    lines.push(
      `压弯转向 +${Math.round(mods.turnRatePct * 100)}% · 巡航保底 +${mods.floorSpeedBonus.toFixed(2)} 格/秒`,
    );
  }
  if (mods.wallBounceSpeed > 0 || mods.fineTuneBonus > 0) {
    lines.push(
      `弹墙提速 +${mods.wallBounceSpeed.toFixed(2)} 格/秒 · 撞后强拧 +${mods.fineTuneBonus.toFixed(2)}s`,
    );
  }
  return lines;
}

/**
 * 计算「御厩共鸣」全营地保底阶位（0..4）：
 * - 单主养至 T2/T3-T4/T5+ 分别给全营地提供 T1/T2/T3 保底；
 * - 任两位骑士主养至 T4+/T5+ 分别抬升至 T3/T4（94% 竞技封顶战力），彻底消除换英雄惩罚。
 */
export function computeStableResonanceTier(
  heroMounts: Readonly<Partial<Record<HeroId, OwnedMount>>>,
): 0 | 1 | 2 | 3 | 4 {
  const tiers = Object.values(heroMounts)
    .filter((m): m is OwnedMount => Boolean(m))
    .map((m) => m.tier)
    .sort((a, b) => b - a);
  const top1 = tiers[0] ?? 0;
  const top2 = tiers[1] ?? 0;
  const fromTop1 = top1 >= 5 ? 3 : top1 >= 3 ? 2 : top1 >= 2 ? 1 : 0;
  const fromTop2 = top2 >= 5 ? 4 : top2 >= 4 ? 3 : top2 >= 3 ? 2 : top2 >= 2 ? 1 : 0;
  return Math.max(fromTop1, fromTop2) as 0 | 1 | 2 | 3 | 4;
}

/** 为尚未单独结契的骑士生成对应本命血统的「御厩共鸣」保底伴骑（运行时对象，不写入存档） */
export function createResonantMountForHero(hero: HeroId, tier: MountTier): OwnedMount {
  const speciesId = HERO_DEFAULT_MOUNT_LINEAGE[hero] ?? 'ember';
  const primaryGene = HERO_DEFAULT_MOUNT_GENE[hero] ?? 'fiery';
  return {
    uid: `res_${hero}_t${tier}`,
    speciesId,
    tier: clampMountTier(tier),
    primaryGene,
    slotIndex: -1,
    obtainedAt: 0,
    isResonant: true,
  };
}

export type CompileMountOpts = {
  /** 出战骑士 ID；传入后默认保留骑士本命战兽剪影，除非坐骑显式开启 useSpeciesSprite */
  hero?: HeroId;
  /** 是否保留骑士本命战兽剪影（默认在提供 hero 时为 true） */
  preserveNativeBeast?: boolean;
  /** 可选覆盖有效战斗阶位（例如低阶结契坐骑受到御厩共鸣增幅） */
  effectiveTier?: MountTier;
  /** 是否处于御厩共鸣增幅/保底状态 */
  isResonant?: boolean;
};

/** 将坐骑实体编译为局内战斗、马具物理手感与视觉进化渲染参数（T5 即达战力上限，T6 零数值溢价） */
export function compileMountModifiers(
  mount: OwnedMount | null | undefined,
  arenaIndex = 2,
  opts: CompileMountOpts = {},
): MountCombatModifiers | undefined {
  if (!mount) return undefined;
  const effectiveTier = opts.effectiveTier ? clampMountTier(Math.max(mount.tier, opts.effectiveTier)) : mount.tier;
  const spec = MOUNT_SPECIES[mount.speciesId];
  const tierMeta = MOUNT_TIER_META[effectiveTier];
  const fair = arenaMountFairnessScale(arenaIndex);
  const powerScale = Number((tierMeta.combatPower * fair).toFixed(3));
  const traitCdSec = Number((spec.baseCdSec * tierMeta.cdMul).toFixed(2));
  const handling = compileMountHandling(mount.speciesId, powerScale);
  const speciesSpriteHeroId = mountSpriteHeroFor(mount.speciesId, effectiveTier);
  const keepNative =
    Boolean(opts.hero) &&
    opts.preserveNativeBeast !== false &&
    mount.useSpeciesSprite !== true;
  const spriteHeroId = keepNative && opts.hero ? opts.hero : speciesSpriteHeroId;
  return {
    uid: mount.uid,
    speciesId: mount.speciesId,
    speciesName: spec.name,
    displayTitle: mountDisplayTitle({ speciesId: mount.speciesId, tier: effectiveTier }),
    lineage: spec.lineage,
    isHybrid: spec.isHybrid,
    tier: effectiveTier,
    spriteHeroId,
    speciesSpriteHeroId,
    coatTint: spec.coatTint,
    primaryColor: spec.primaryColor,
    secondaryColor: spec.secondaryColor,
    visualScale: tierMeta.visualScale,
    traitId: spec.traitId,
    traitName: spec.traitName,
    traitCdSec,
    powerScale,
    isResonant: Boolean(opts.isResonant || mount.isResonant),
    primaryGene: mount.primaryGene,
    secondaryGene: mount.secondaryGene,
    hasFiery: mountHasGene(mount, 'fiery'),
    hasSteady: mountHasGene(mount, 'steady'),
    hasKeen: mountHasGene(mount, 'keen'),
    hasValiant: mountHasGene(mount, 'valiant'),
    ...handling,
  };
}

/** 为白银及以上段位 AI 生成对等阶位坐骑（见习/橡木段位 AI 不穿高阶坐骑） */
export function generateBotMountForArena(
  arenaIndex: number,
  seed: number,
): OwnedMount | null {
  if (arenaIndex <= 0) return null;
  const s = Math.abs(Math.floor(seed)) || 1;
  const pick = (n: number, offset: number): number => Math.abs((s * 1103515245 + offset * 12345) >> 8) % n;
  const tier: MountTier =
    arenaIndex === 1 ? 1 : arenaIndex === 2 ? 2 : arenaIndex === 3 ? 3 : arenaIndex === 4 ? 4 : 5;
  const useHybrid = tier >= 4 && pick(100, 7) < 42;
  const speciesId: MountSpeciesId = useHybrid
    ? MOUNT_HYBRID_SPECIES[pick(MOUNT_HYBRID_SPECIES.length, 19)]
    : MOUNT_BASE_LINEAGES[pick(MOUNT_BASE_LINEAGES.length, 23)];
  const combatGenes: readonly MountGeneId[] = ['fiery', 'steady', 'keen', 'valiant'];
  const primaryGene = combatGenes[pick(combatGenes.length, 31)];
  const secondaryGene = tier >= 4 ? combatGenes[(pick(combatGenes.length, 41) + 1) % combatGenes.length] : undefined;
  return {
    uid: `bot_mnt_${s}`,
    speciesId,
    tier,
    primaryGene,
    ...(secondaryGene && secondaryGene !== primaryGene ? { secondaryGene } : {}),
    slotIndex: -1,
    obtainedAt: 0,
  };
}

/** 快捷判断牧场内（及与指定骑士专属坐骑之间）是否存在可合成对（给大厅红点/提示用） */
export function countMergeablePairs(
  mounts: readonly OwnedMount[],
  boundMounts: readonly OwnedMount[] = [],
): number {
  let pairs = 0;
  for (let i = 0; i < mounts.length; i += 1) {
    for (let j = i + 1; j < mounts.length; j += 1) {
      const a = mounts[i];
      const b = mounts[j];
      if (a.tier !== b.tier || a.tier >= 6) continue;
      if (a.locked && b.locked) continue;
      if (a.speciesId === b.speciesId || a.tier >= 3) {
        pairs += 1;
      }
    }
  }
  for (const bound of boundMounts) {
    if (bound.tier >= 6) continue;
    for (const m of mounts) {
      if (m.locked || m.tier !== bound.tier) continue;
      if (m.speciesId === bound.speciesId || m.tier >= 3) {
        pairs += 1;
      }
    }
  }
  return pairs;
}

export function mountScoreOf(mount: OwnedMount): number {
  const hybridBonus = MOUNT_SPECIES[mount.speciesId].isHybrid ? 18 : 0;
  const geneBonus = mount.secondaryGene ? 6 : 0;
  return mount.tier * 25 + hybridBonus + geneBonus;
}
