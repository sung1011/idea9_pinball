import { nextRandom } from './rng';
import type { HeroId } from '../heroes/heroIds';

export const GEAR_SLOTS = ['lance', 'crest'] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];

export const GEAR_RARITIES = ['iron', 'steel', 'gilded', 'royal'] as const;
export type GearRarity = (typeof GEAR_RARITIES)[number];

/** 已并入「皇家马厩坐骑合成系统」的旧版马具模板与四大血统无损映射表（供老存档迁移补偿用） */
export const LEGACY_SADDLE_LINEAGE = {
  saddle_spur: 'ember',
  saddle_bastion: 'iron',
  saddle_nomad: 'gale',
  saddle_ricochet: 'frost',
} as const;
export type LegacySaddleTemplateId = keyof typeof LEGACY_SADDLE_LINEAGE;

export function isLegacySaddleTemplateId(v: unknown): v is LegacySaddleTemplateId {
  return typeof v === 'string' && v in LEGACY_SADDLE_LINEAGE;
}

export const GEAR_TEMPLATE_IDS = [
  'lance_siege',
  'lance_rapier',
  'lance_rebound',
  'lance_breaker',
  'crest_warlord',
  'crest_chalice',
  'crest_aegis',
  'crest_resonance',
  'crest_echo',
] as const;
export type GearTemplateId = (typeof GEAR_TEMPLATE_IDS)[number];

export const GEAR_SUB_STAT_KINDS = [
  'spearDmgPct',
  'spearCdFlat',
  'wallBounceSpeed',
  'fineTuneBonus',
  'turnRatePct',
  'kbResistPct',
  'startUlt',
  'maxHpFlat',
] as const;
export type GearSubStatKind = (typeof GEAR_SUB_STAT_KINDS)[number];

export type GearSubStat = {
  kind: GearSubStatKind;
  /** 已按展示精度规整的数值（例如百分比用 0.05 表示 +5%，秒数用 0.08 表示 -0.08s/+0.08s） */
  value: number;
  /** 本档位内掷出的品质比例 0..1，用于展示满值金星 */
  rollQuality: number;
};

export const LANCE_MASTERY_MAX_LEVEL = 5;
/** 枪锋百炼熟练度阶梯（Lv.1 见习 → Lv.5 宗师；实战自动累积，亦可铁匠铺淬锋加速） */
export const LANCE_MASTERY_XP_THRESHOLDS = [0, 60, 160, 320, 560] as const;
export const LANCE_MASTERY_TITLES = ['见习', '熟手', '骁锐', '贯甲', '宗师'] as const;
export const LANCE_ENGRAVING_UNLOCK_LEVEL = 2;
export const LANCE_HONE_XP_GAIN = 55;
export const LANCE_HONE_GOLD_COST = 45;
export const LANCE_HONE_WAX_COST = 1;
export const LANCE_ENGRAVE_GOLD_COST = 40;
export const LANCE_ENGRAVE_WAX_COST = 1;

export const LANCE_ENGRAVING_IDS = [
  'keen_edge',
  'swift_tempo',
  'ricochet_crest',
  'heavy_press',
] as const;
export type LanceEngravingId = (typeof LANCE_ENGRAVING_IDS)[number];

export type LanceEngravingDef = {
  id: LanceEngravingId;
  name: string;
  short: string;
  icon: string;
  desc: string;
  accent: string;
};

export const LANCE_ENGRAVINGS: Readonly<Record<LanceEngravingId, LanceEngravingDef>> = {
  keen_edge: {
    id: 'keen_edge',
    name: '锐锋破甲',
    short: '锐锋',
    icon: '🗡️',
    desc: '枪尖刺击伤 +5%，破盾与残血穿透 +10%',
    accent: '#ef4444',
  },
  swift_tempo: {
    id: 'swift_tempo',
    name: '疾刺回气',
    short: '疾刺',
    icon: '⚡',
    desc: '枪尖冷却 -0.10s，强拧窗刺中额外 +3 必杀能量',
    accent: '#3b82f6',
  },
  ricochet_crest: {
    id: 'ricochet_crest',
    name: '折锋借势',
    short: '折锋',
    icon: '🌀',
    desc: '弹墙折返提速 +0.55 格/秒，撞后强拧延长 +0.08s',
    accent: '#14b8a6',
  },
  heavy_press: {
    id: 'heavy_press',
    name: '镇军重势',
    short: '重势',
    icon: '🔨',
    desc: '满冲锋伤害 +7%，拼枪压制动量 +1.0',
    accent: '#f59e0b',
  },
};

export const CREST_SCHOOL_IDS = ['crimson_oath', 'bastion_vow', 'astral_echo'] as const;
export type CrestSchoolId = (typeof CREST_SCHOOL_IDS)[number];

export type CrestSchoolDef = {
  id: CrestSchoolId;
  name: string;
  short: string;
  icon: string;
  accent: string;
  mountLineages: readonly ('ember' | 'iron' | 'gale' | 'frost')[];
  mountResonanceName: string;
  mountResonanceDesc: string;
};

export const CREST_SCHOOLS: Readonly<Record<CrestSchoolId, CrestSchoolDef>> = {
  crimson_oath: {
    id: 'crimson_oath',
    name: '炽战圣印',
    short: '炽战',
    icon: '🔥',
    accent: '#e04f3e',
    mountLineages: ['ember'],
    mountResonanceName: '炎枪炽徽 · 三柱共振',
    mountResonanceDesc: '配赤焰血统坐骑：满冲锋伤 +5%、开局必杀 +4',
  },
  bastion_vow: {
    id: 'bastion_vow',
    name: '铁壁誓印',
    short: '铁壁',
    icon: '🛡️',
    accent: '#3b82f6',
    mountLineages: ['iron'],
    mountResonanceName: '铁骑金盾 · 三柱共振',
    mountResonanceDesc: '配玄铁血统坐骑：最大生命 +14、抗击退 +6%',
  },
  astral_echo: {
    id: 'astral_echo',
    name: '星穹回响印',
    short: '星穹',
    icon: '✨',
    accent: '#8b5cf6',
    mountLineages: ['gale', 'frost'],
    mountResonanceName: '风霜星轨 · 三柱共振',
    mountResonanceDesc: '配苍岚/星霜坐骑：弹墙 +0.35 格/秒、强拧 +0.05s、大招缩冷 +0.3s',
  },
};

export const CREST_TEMPLATE_SCHOOL: Readonly<Record<string, CrestSchoolId>> = {
  crest_warlord: 'crimson_oath',
  crest_chalice: 'crimson_oath',
  crest_aegis: 'bastion_vow',
  crest_resonance: 'astral_echo',
  crest_echo: 'astral_echo',
};

export const CREST_ATTUNE_MAX_LEVEL = 3;
export const CREST_ATTUNE_COSTS: readonly { gold: number; wax: number }[] = [
  { gold: 70, wax: 2 },
  { gold: 140, wax: 4 },
  { gold: 240, wax: 6 },
];
/** 圣徽注灵各阶位对本徽主机制的增幅（0/1/2/3 阶） */
export const CREST_ATTUNE_SCALE = [1, 1.08, 1.16, 1.25] as const;

export type OwnedGearItem = {
  uid: string;
  templateId: GearTemplateId;
  slot: GearSlot;
  rarity: GearRarity;
  subStats: readonly GearSubStat[];
  /** 鎏金/皇家传奇在铁匠铺重铸时可锁定 1 条副词条索引 */
  lockedSubIndex?: number;
  /** 枪锋专属：百炼实战熟练度经验（Lv.1→Lv.5） */
  masteryXp?: number;
  /** 枪锋专属：Lv.2 解锁的 4 选 1 战术铭刻 */
  engravingId?: LanceEngravingId;
  /** 圣徽专属：圣印祭坛注灵阶位（0..3） */
  attuneLevel?: number;
  obtainedAt: number;
  isNew?: boolean;
};

export type HeroGearLoadout = Partial<Record<GearSlot, string>> & {
  /** 圣印祭坛副共鸣圣徽（须与主圣徽不同模板，用于点亮双印套装共鸣） */
  crestSub?: string;
};

export type LootDraftSource = 'pvp_loss' | 'pvp_win' | 'pvp_feat' | 'pve_clear' | 'pve_s';

export type PendingLootDraft = {
  id: string;
  matchId: string;
  source: LootDraftSource;
  headline: string;
  subtitle: string;
  /** 1 = 校场保底直领；2 = 胜场二选一；3 = 战勋暴击三选一 */
  pickCount: 1 | 2 | 3;
  bonusWax: number;
  bonusGold: number;
  featReason?: string;
  candidates: readonly OwnedGearItem[];
  revealed: boolean;
  claimedUid?: string;
};

export type GearRarityMeta = {
  id: GearRarity;
  label: string;
  short: string;
  rank: number;
  subCount: number;
  accent: string;
  border: string;
  bgTint: string;
  salvageGold: number;
  salvageWax: number;
  reforgeGold: number;
  reforgeWax: number;
  lockExtraGold: number;
  lockExtraWax: number;
  temperNext?: GearRarity;
  temperGold: number;
  temperWax: number;
};

export const GEAR_SLOT_META: Readonly<Record<GearSlot, { label: string; short: string; focus: string }>> = {
  lance: { label: '枪锋', short: '枪', focus: '百炼熟练度 · 战术铭刻 · 枪尖压制' },
  crest: { label: '圣徽', short: '徽', focus: '双印套装共鸣 · 圣印注灵 · 三柱共振' },
};

export const GEAR_RARITY_META: Readonly<Record<GearRarity, GearRarityMeta>> = {
  iron: {
    id: 'iron',
    label: '生铁',
    short: '铁',
    rank: 0,
    subCount: 0,
    accent: '#94A1AD',
    border: '#5E6B76',
    bgTint: 'rgba(136, 150, 162, 0.2)',
    salvageGold: 25,
    salvageWax: 1,
    reforgeGold: 0,
    reforgeWax: 0,
    lockExtraGold: 0,
    lockExtraWax: 0,
    temperNext: 'steel',
    temperGold: 80,
    temperWax: 2,
  },
  steel: {
    id: 'steel',
    label: '精钢',
    short: '钢',
    rank: 1,
    subCount: 1,
    accent: '#4F98E8',
    border: '#2B6CB0',
    bgTint: 'rgba(79, 152, 232, 0.2)',
    salvageGold: 45,
    salvageWax: 2,
    reforgeGold: 55,
    reforgeWax: 1,
    lockExtraGold: 0,
    lockExtraWax: 0,
    temperNext: 'gilded',
    temperGold: 160,
    temperWax: 4,
  },
  gilded: {
    id: 'gilded',
    label: '鎏金',
    short: '鎏',
    rank: 2,
    subCount: 2,
    accent: '#B56BF2',
    border: '#7C3AED',
    bgTint: 'rgba(168, 85, 247, 0.2)',
    salvageGold: 85,
    salvageWax: 4,
    reforgeGold: 95,
    reforgeWax: 2,
    lockExtraGold: 55,
    lockExtraWax: 2,
    temperNext: 'royal',
    temperGold: 300,
    temperWax: 8,
  },
  royal: {
    id: 'royal',
    label: '皇家传奇',
    short: '传',
    rank: 3,
    subCount: 2,
    accent: '#F5A623',
    border: '#C96A04',
    bgTint: 'rgba(245, 166, 35, 0.24)',
    salvageGold: 160,
    salvageWax: 8,
    reforgeGold: 140,
    reforgeWax: 3,
    lockExtraGold: 80,
    lockExtraWax: 2,
    temperGold: 0,
    temperWax: 0,
  },
};

export type GearTemplateDef = {
  id: GearTemplateId;
  slot: GearSlot;
  name: string;
  tag: string;
  flavor: string;
  /** 随品质（0=生铁, 1=精钢, 2=鎏金, 3=皇家传奇）递进的核心机制数值 */
  tierValues: readonly [number, number, number, number];
  /** 第二组随品质递进参数（如护盾值/穿透率/延长时间） */
  auxValues?: readonly [number, number, number, number];
  tradeoff?: string;
  describe: (rarity: GearRarity) => string;
};

function tierAt(values: readonly [number, number, number, number], rarity: GearRarity): number {
  return values[GEAR_RARITY_META[rarity].rank] ?? values[0];
}

export const GEAR_TEMPLATES: Readonly<Record<GearTemplateId, GearTemplateDef>> = {
  lance_siege: {
    id: 'lance_siege',
    slot: 'lance',
    name: '破城重矛',
    tag: '蓄势压制',
    flavor: '重铸实心玄铁枪锋，策马满冲锋时势如破竹。',
    tierValues: [0.16, 0.2, 0.24, 0.28],
    auxValues: [1.6, 1.9, 2.2, 2.6],
    tradeoff: '枪尖冷却 +0.15s',
    describe: (r) => {
      const dmg = Math.round(tierAt([0.16, 0.2, 0.24, 0.28], r) * 100);
      const pow = tierAt([1.6, 1.9, 2.2, 2.6], r).toFixed(1);
      return `满速冲锋时枪尖刺击伤害 +${dmg}%，拼枪压制动量 +${pow}（代价：枪尖基础冷却 +0.15s）`;
    },
  },
  lance_rapier: {
    id: 'lance_rapier',
    slot: 'lance',
    name: '迅捷刺剑',
    tag: '快刺连戳',
    flavor: '轻灵镂空护手刺枪，近身缠斗出枪如电。',
    tierValues: [0.22, 0.28, 0.33, 0.38],
    auxValues: [4, 5, 6, 8],
    describe: (r) => {
      const cd = tierAt([0.22, 0.28, 0.33, 0.38], r).toFixed(2);
      const ult = tierAt([4, 5, 6, 8], r);
      return `枪尖普攻冷却缩短 -${cd}s；碰撞强拧窗内戳中敌骑额外回充 +${ult} 必杀能量`;
    },
  },
  lance_rebound: {
    id: 'lance_rebound',
    slot: 'lance',
    name: '回马银枪',
    tag: '折返破限',
    flavor: '秘银流苏长枪，专精弹墙折返与急刹回马绝杀。',
    tierValues: [1.1, 1.3, 1.5, 1.75],
    auxValues: [0.06, 0.09, 0.12, 0.16],
    describe: (r) => {
      const sec = tierAt([1.1, 1.3, 1.5, 1.75], r).toFixed(2);
      const bonus = Math.round(tierAt([0.06, 0.09, 0.12, 0.16], r) * 100);
      return `撞墙折返或勒马急刹回弹后 ${sec}s 内，下次枪尖命中按主动撞破限（×1.35）结算且增伤 +${bonus}%`;
    },
  },
  lance_breaker: {
    id: 'lance_breaker',
    slot: 'lance',
    name: '碎盾锥枪',
    tag: '破防穿甲',
    flavor: '三棱破甲枪簇，专为撕裂重盾与收割残血锻造。',
    tierValues: [0.16, 0.21, 0.26, 0.32],
    auxValues: [0.22, 0.28, 0.34, 0.42],
    describe: (r) => {
      const dmg = Math.round(tierAt([0.16, 0.21, 0.26, 0.32], r) * 100);
      const pen = Math.round(tierAt([0.22, 0.28, 0.34, 0.42], r) * 100);
      return `对护盾/叠甲/折光或血量低于 45% 的敌骑枪尖增伤 +${dmg}%，并穿透 ${pen}% 护体与折光减伤`;
    },
  },
  crest_warlord: {
    id: 'crest_warlord',
    slot: 'crest',
    name: '战神怒火徽',
    tag: '速大开团',
    flavor: '战神赤金狮首徽记，开闸即蓄满战意，愈战愈勇。',
    tierValues: [14, 18, 22, 28],
    auxValues: [4, 5, 6, 8],
    describe: (r) => {
      const start = tierAt([14, 18, 22, 28], r);
      const hit = tierAt([4, 5, 6, 8], r);
      return `开局与每次复活自带 +${start} 必杀能量；单次承受 ≥20 重击时额外激怒回充 +${hit} 能量`;
    },
  },
  crest_chalice: {
    id: 'crest_chalice',
    slot: 'crest',
    name: '凯旋饮血爵',
    tag: '杀敌续航',
    flavor: '圣杯银爵徽记，每破一敌皆化战果为生机与护佑。',
    tierValues: [24, 30, 38, 46],
    auxValues: [16, 22, 28, 36],
    describe: (r) => {
      const heal = tierAt([24, 30, 38, 46], r);
      const sh = tierAt([16, 22, 28, 36], r);
      return `击破敌骑立即回复 ${heal} 点生命，并获得持续 2.2s 的 ${sh} 点凯旋护盾`;
    },
  },
  crest_aegis: {
    id: 'crest_aegis',
    slot: 'crest',
    name: '不屈荆棘章',
    tag: '绝境反打',
    flavor: '王庭荆棘盾章，濒危之际迸发冲击震退群敌。',
    tierValues: [36, 46, 56, 68],
    auxValues: [2.6, 3.0, 3.4, 3.8],
    describe: (r) => {
      const sh = tierAt([36, 46, 56, 68], r);
      const rad = tierAt([2.6, 3.0, 3.4, 3.8], r).toFixed(1);
      return `每条命首次跌破 35% 血量时，震退身周 ${rad} 格敌骑并立即获得 1.8s 的 ${sh} 点应急护盾`;
    },
  },
  crest_resonance: {
    id: 'crest_resonance',
    slot: 'crest',
    name: '余震共鸣石',
    tag: '大招刷新',
    flavor: '嵌于领口的鸣雷水晶，释放必杀后回荡余威迅速重整战技。',
    tierValues: [1.1, 1.5, 1.9, 2.4],
    auxValues: [0.08, 0.11, 0.14, 0.18],
    describe: (r) => {
      const cd = tierAt([1.1, 1.5, 1.9, 2.4], r).toFixed(1);
      const dmg = Math.round(tierAt([0.08, 0.11, 0.14, 0.18], r) * 100);
      return `施放必杀技瞬间缩短全部普通技能冷却 ${cd}s，并在 3.5s 内枪尖伤害 +${dmg}%`;
    },
  },
  crest_echo: {
    id: 'crest_echo',
    slot: 'crest',
    name: '余韵返冷章',
    tag: '失手补救',
    flavor: '校场老将佩戴的青铜回环章，即便一招挥空亦能迅速收势重来。',
    tierValues: [0.22, 0.28, 0.34, 0.4],
    auxValues: [0.08, 0.11, 0.14, 0.18],
    describe: (r) => {
      const pct = Math.round(tierAt([0.22, 0.28, 0.34, 0.4], r) * 100);
      const follow = Math.round(tierAt([0.08, 0.11, 0.14, 0.18], r) * 100);
      return `主动技能挥空/未命中敌骑时，立即返还该技能 ${pct}% 冷却，并使 3s 内下次枪尖普攻增伤 +${follow}%`;
    },
  },
};

export type GearSubStatDef = {
  kind: GearSubStatKind;
  label: string;
  /** 按品质（steel/gilded/royal）设定副词条取值区间 */
  ranges: Readonly<Record<GearRarity, readonly [number, number]>>;
  step: number;
  format: (value: number) => string;
};

export const GEAR_SUB_STAT_DEFS: Readonly<Record<GearSubStatKind, GearSubStatDef>> = {
  spearDmgPct: {
    kind: 'spearDmgPct',
    label: '枪尖刺击伤害',
    ranges: { iron: [0.02, 0.04], steel: [0.03, 0.05], gilded: [0.04, 0.07], royal: [0.05, 0.09] },
    step: 0.01,
    format: (v) => `+${Math.round(v * 100)}%`,
  },
  spearCdFlat: {
    kind: 'spearCdFlat',
    label: '枪尖冷却缩短',
    ranges: { iron: [0.04, 0.06], steel: [0.05, 0.08], gilded: [0.07, 0.11], royal: [0.09, 0.14] },
    step: 0.01,
    format: (v) => `-${v.toFixed(2)}s`,
  },
  wallBounceSpeed: {
    kind: 'wallBounceSpeed',
    label: '弹墙折返提速',
    ranges: { iron: [0.3, 0.5], steel: [0.4, 0.65], gilded: [0.55, 0.85], royal: [0.7, 1.1] },
    step: 0.05,
    format: (v) => `+${v.toFixed(2)} 格/秒`,
  },
  fineTuneBonus: {
    kind: 'fineTuneBonus',
    label: '撞后强拧延长',
    ranges: { iron: [0.04, 0.06], steel: [0.05, 0.08], gilded: [0.07, 0.11], royal: [0.09, 0.15] },
    step: 0.01,
    format: (v) => `+${v.toFixed(2)}s`,
  },
  turnRatePct: {
    kind: 'turnRatePct',
    label: '战马压弯转向',
    ranges: { iron: [0.04, 0.06], steel: [0.05, 0.08], gilded: [0.07, 0.11], royal: [0.09, 0.14] },
    step: 0.01,
    format: (v) => `+${Math.round(v * 100)}%`,
  },
  kbResistPct: {
    kind: 'kbResistPct',
    label: '抗击退稳盘',
    ranges: { iron: [0.05, 0.08], steel: [0.06, 0.1], gilded: [0.08, 0.13], royal: [0.1, 0.16] },
    step: 0.01,
    format: (v) => `+${Math.round(v * 100)}%`,
  },
  startUlt: {
    kind: 'startUlt',
    label: '初始必杀能量',
    ranges: { iron: [3, 5], steel: [4, 6], gilded: [6, 9], royal: [8, 12] },
    step: 1,
    format: (v) => `+${Math.round(v)}`,
  },
  maxHpFlat: {
    kind: 'maxHpFlat',
    label: '战马最大生命',
    ranges: { iron: [8, 12], steel: [10, 16], gilded: [14, 22], royal: [18, 28] },
    step: 2,
    format: (v) => `+${Math.round(v)}`,
  },
};

export function isGearSlot(v: unknown): v is GearSlot {
  return typeof v === 'string' && (GEAR_SLOTS as readonly string[]).includes(v);
}

export function isGearRarity(v: unknown): v is GearRarity {
  return typeof v === 'string' && (GEAR_RARITIES as readonly string[]).includes(v);
}

export function isGearTemplateId(v: unknown): v is GearTemplateId {
  return typeof v === 'string' && (GEAR_TEMPLATE_IDS as readonly string[]).includes(v);
}

export function isGearSubStatKind(v: unknown): v is GearSubStatKind {
  return typeof v === 'string' && (GEAR_SUB_STAT_KINDS as readonly string[]).includes(v);
}

export function templatesForSlot(slot: GearSlot): readonly GearTemplateDef[] {
  return GEAR_TEMPLATE_IDS.map((id) => GEAR_TEMPLATES[id]).filter((t) => t.slot === slot);
}

export function formatGearSubStat(stat: GearSubStat): string {
  const def = GEAR_SUB_STAT_DEFS[stat.kind];
  return `${def.label} ${def.format(stat.value)}`;
}

export function isLanceEngravingId(v: unknown): v is LanceEngravingId {
  return typeof v === 'string' && (LANCE_ENGRAVING_IDS as readonly string[]).includes(v);
}

export function isCrestSchoolId(v: unknown): v is CrestSchoolId {
  return typeof v === 'string' && (CREST_SCHOOL_IDS as readonly string[]).includes(v);
}

export function lanceMasteryXpOf(item: OwnedGearItem | null | undefined): number {
  if (!item || item.slot !== 'lance') {
    return 0;
  }
  const raw = item.masteryXp ?? 0;
  return Number.isFinite(raw) && raw > 0 ? Math.min(99999, Math.floor(raw)) : 0;
}

export function lanceMasteryLevelForXp(xp: number): 1 | 2 | 3 | 4 | 5 {
  const safe = Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
  let lv: 1 | 2 | 3 | 4 | 5 = 1;
  for (let i = 1; i < LANCE_MASTERY_XP_THRESHOLDS.length; i += 1) {
    if (safe >= LANCE_MASTERY_XP_THRESHOLDS[i]!) {
      lv = (i + 1) as 1 | 2 | 3 | 4 | 5;
    }
  }
  return lv;
}

export type LanceMasterySnapshot = {
  level: 1 | 2 | 3 | 4 | 5;
  title: string;
  xp: number;
  floorXp: number;
  nextXp: number | null;
  progress: number;
  isMax: boolean;
  engravingUnlocked: boolean;
  /** 宗师（Lv.5）令已铭刻战术效果额外增强 1.25× */
  masterworkBonus: boolean;
  spearDmgBonusPct: number;
  joustPowerBonus: number;
};

export function lanceMasterySnapshotOf(item: OwnedGearItem | null | undefined): LanceMasterySnapshot {
  const xp = lanceMasteryXpOf(item);
  const level = lanceMasteryLevelForXp(xp);
  const thresholds: readonly number[] = LANCE_MASTERY_XP_THRESHOLDS;
  const floorXp = thresholds[level - 1] ?? 0;
  const nextXp = level < LANCE_MASTERY_MAX_LEVEL ? (thresholds[level] ?? null) : null;
  const progress =
    nextXp === null
      ? 1
      : Math.max(0, Math.min(1, (xp - floorXp) / Math.max(1, nextXp - floorXp)));
  const bonusRank = level - 1;
  return {
    level,
    title: LANCE_MASTERY_TITLES[level - 1] ?? '见习',
    xp,
    floorXp,
    nextXp,
    progress,
    isMax: level >= LANCE_MASTERY_MAX_LEVEL,
    engravingUnlocked: level >= LANCE_ENGRAVING_UNLOCK_LEVEL,
    masterworkBonus: level >= LANCE_MASTERY_MAX_LEVEL,
    spearDmgBonusPct: Number((bonusRank * 0.02).toFixed(2)),
    joustPowerBonus: Number((bonusRank * 0.25).toFixed(2)),
  };
}

export function crestSchoolOf(templateId: GearTemplateId): CrestSchoolId | null {
  return CREST_TEMPLATE_SCHOOL[templateId] ?? null;
}

export function crestAttuneLevelOf(item: OwnedGearItem | null | undefined): 0 | 1 | 2 | 3 {
  if (!item || item.slot !== 'crest') {
    return 0;
  }
  const raw = item.attuneLevel ?? 0;
  if (!Number.isFinite(raw) || raw <= 0) {
    return 0;
  }
  return Math.min(CREST_ATTUNE_MAX_LEVEL, Math.floor(raw)) as 0 | 1 | 2 | 3;
}

export function crestAttuneCostFor(level: number): { gold: number; wax: number } | null {
  if (level < 0 || level >= CREST_ATTUNE_MAX_LEVEL) {
    return null;
  }
  return CREST_ATTUNE_COSTS[level] ?? null;
}

export type CrestResonanceSetId =
  | 'crimson_2pc'
  | 'astral_2pc'
  | 'crimson_bastion'
  | 'crimson_astral'
  | 'bastion_astral';

export type CrestResonanceSummary = {
  primarySchool: CrestSchoolId | null;
  subSchool: CrestSchoolId | null;
  setId: CrestResonanceSetId | null;
  setName: string;
  setKind: 'none' | 'pure' | 'hybrid';
  setDesc: string;
  /** 注灵共鸣增幅倍率（主圣徽每注灵 1 阶使套装共鸣再 +10%） */
  attuneScale: number;
  mountHarmonyActive: boolean;
  mountHarmonyName: string;
  mountHarmonyDesc: string;
};

const CREST_SET_META: Readonly<
  Record<CrestResonanceSetId, { name: string; kind: 'pure' | 'hybrid'; desc: string }>
> = {
  crimson_2pc: {
    name: '炽战双印 · 赤炎战魂',
    kind: 'pure',
    desc: '同源双印：开局必杀 +6，击破敌骑额外回血 +14 并获 +10 护盾',
  },
  astral_2pc: {
    name: '星穹双印 · 星轨永动',
    kind: 'pure',
    desc: '同源双印：放必杀额外缩冷 0.6s，技能挥空返冷 +8%，强拧窗 +0.06s',
  },
  crimson_bastion: {
    name: '赤壁协鸣 · 血战铁壁',
    kind: 'hybrid',
    desc: '跨派双印：最大生命 +18，受重击额外回能 +2，濒危护盾 +14',
  },
  crimson_astral: {
    name: '炽星协鸣 · 烈焰回响',
    kind: 'hybrid',
    desc: '跨派双印：开局必杀 +5，枪尖伤 +4%，放必杀后 3.5s 枪尖伤 +7%',
  },
  bastion_astral: {
    name: '壁星协鸣 · 守望星盾',
    kind: 'hybrid',
    desc: '跨派双印：最大生命 +16，抗击退 +8%，硬控减免 +8%，放必杀缩冷 +0.4s',
  },
};

export function evaluateCrestResonance(
  primaryCrest: OwnedGearItem | null | undefined,
  subCrest: OwnedGearItem | null | undefined,
  mountLineages?: readonly ('ember' | 'iron' | 'gale' | 'frost')[],
): CrestResonanceSummary {
  const primarySchool =
    primaryCrest && primaryCrest.slot === 'crest' ? crestSchoolOf(primaryCrest.templateId) : null;
  const validSub =
    primaryCrest &&
    subCrest &&
    subCrest.slot === 'crest' &&
    subCrest.uid !== primaryCrest.uid &&
    subCrest.templateId !== primaryCrest.templateId
      ? subCrest
      : null;
  const subSchool = validSub ? crestSchoolOf(validSub.templateId) : null;

  let setId: CrestResonanceSetId | null = null;
  if (primarySchool && subSchool) {
    if (primarySchool === 'crimson_oath' && subSchool === 'crimson_oath') {
      setId = 'crimson_2pc';
    } else if (primarySchool === 'astral_echo' && subSchool === 'astral_echo') {
      setId = 'astral_2pc';
    } else {
      const pair = [primarySchool, subSchool].sort().join('+');
      if (pair === 'bastion_vow+crimson_oath') {
        setId = 'crimson_bastion';
      } else if (pair === 'astral_echo+crimson_oath') {
        setId = 'crimson_astral';
      } else if (pair === 'astral_echo+bastion_vow') {
        setId = 'bastion_astral';
      }
    }
  }

  const attuneLv = crestAttuneLevelOf(primaryCrest);
  const attuneScale = Number((1 + attuneLv * 0.1).toFixed(2));
  const setMeta = setId ? CREST_SET_META[setId] : null;
  const schoolDef = primarySchool ? CREST_SCHOOLS[primarySchool] : null;
  const mountHarmonyActive = Boolean(
    schoolDef &&
      mountLineages &&
      mountLineages.some((lin) => schoolDef.mountLineages.includes(lin)),
  );

  return {
    primarySchool,
    subSchool,
    setId,
    setName: setMeta?.name ?? '未激活双印共鸣',
    setKind: setMeta?.kind ?? 'none',
    setDesc: setMeta?.desc ?? '在圣印祭坛装配第 2 枚不同模板圣徽即可激活双印套装共鸣',
    attuneScale,
    mountHarmonyActive,
    mountHarmonyName: schoolDef?.mountResonanceName ?? '三柱血脉共振',
    mountHarmonyDesc: schoolDef?.mountResonanceDesc ?? '装备主圣徽并与契合血统坐骑同行即可激活',
  };
}

export function gearScoreOf(item: OwnedGearItem): number {
  const rankScore = (GEAR_RARITY_META[item.rarity].rank + 1) * 100;
  const subScore = item.subStats.reduce((sum, s) => sum + Math.round(20 + s.rollQuality * 30), 0);
  const masteryBonus =
    item.slot === 'lance'
      ? (lanceMasteryLevelForXp(lanceMasteryXpOf(item)) - 1) * 28 + (item.engravingId ? 24 : 0)
      : crestAttuneLevelOf(item) * 35;
  return rankScore + subScore + masteryBonus;
}

function quantize(val: number, step: number): number {
  const inv = Math.round(1 / step);
  if (inv >= 1 && Math.abs(inv * step - 1) < 1e-6) {
    return Math.round(val * inv) / inv;
  }
  return Math.round(val / step) * step;
}

export function rollSubStat(
  kind: GearSubStatKind,
  rarity: GearRarity,
  rng: () => number = nextRandom,
): GearSubStat {
  const def = GEAR_SUB_STAT_DEFS[kind];
  const [lo, hi] = def.ranges[rarity];
  const q = Math.max(0, Math.min(1, rng()));
  const raw = lo + (hi - lo) * q;
  const value = Math.max(lo, Math.min(hi, quantize(raw, def.step)));
  const actualQ = hi > lo ? Math.max(0, Math.min(1, (value - lo) / (hi - lo))) : 1;
  return { kind, value, rollQuality: Number(actualQ.toFixed(2)) };
}

export function rollSubStatsForRarity(
  rarity: GearRarity,
  rng: () => number = nextRandom,
  keepSub?: { index: number; stat: GearSubStat },
): GearSubStat[] {
  const count = GEAR_RARITY_META[rarity].subCount;
  if (count <= 0) {
    return [];
  }
  const pool = [...GEAR_SUB_STAT_KINDS];
  const result: GearSubStat[] = new Array(count);
  const used = new Set<GearSubStatKind>();
  if (keepSub && keepSub.index >= 0 && keepSub.index < count) {
    result[keepSub.index] = { ...keepSub.stat };
    used.add(keepSub.stat.kind);
  }
  for (let i = 0; i < count; i += 1) {
    if (result[i]) {
      continue;
    }
    const avail = pool.filter((k) => !used.has(k));
    const pickIdx = Math.min(avail.length - 1, Math.floor(rng() * avail.length));
    const kind = avail[pickIdx] ?? 'spearDmgPct';
    used.add(kind);
    result[i] = rollSubStat(kind, rarity, rng);
  }
  return result;
}

let gearSeq = 1;

export function createGearUid(nowMs: number, rng: () => number = nextRandom): string {
  gearSeq += 1;
  const tail = Math.floor(rng() * 0xffff)
    .toString(36)
    .padStart(3, '0');
  return `g_${nowMs.toString(36)}_${gearSeq.toString(36)}_${tail}`;
}

export function pickRarityWeighted(
  weights: readonly [number, number, number, number],
  rng: () => number = nextRandom,
): GearRarity {
  const total = weights[0] + weights[1] + weights[2] + weights[3];
  if (total <= 0) {
    return 'iron';
  }
  let roll = rng() * total;
  for (let i = 0; i < GEAR_RARITIES.length; i += 1) {
    roll -= weights[i] ?? 0;
    if (roll <= 0) {
      return GEAR_RARITIES[i]!;
    }
  }
  return 'royal';
}

export function rollGearItem(opts: {
  rarity?: GearRarity;
  slot?: GearSlot;
  templateId?: GearTemplateId;
  nowMs?: number;
  rng?: () => number;
  isNew?: boolean;
}): OwnedGearItem {
  const rng = opts.rng ?? nextRandom;
  const nowMs = opts.nowMs ?? Date.now();
  const rarity = opts.rarity ?? 'steel';
  let template: GearTemplateDef;
  if (opts.templateId) {
    template = GEAR_TEMPLATES[opts.templateId];
  } else {
    const slot = opts.slot ?? GEAR_SLOTS[Math.min(GEAR_SLOTS.length - 1, Math.floor(rng() * GEAR_SLOTS.length))]!;
    const candidates = templatesForSlot(slot);
    template = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))]!;
  }
  return {
    uid: createGearUid(nowMs, rng),
    templateId: template.id,
    slot: template.slot,
    rarity,
    subStats: rollSubStatsForRarity(rarity, rng),
    obtainedAt: nowMs,
    isNew: opts.isNew ?? true,
  };
}

/** 根据段位与宝箱类型生成宝箱战具品质权重（铁/钢/鎏/传）。 */
export function battleChestRarityWeights(arenaIndex: number): readonly [number, number, number, number] {
  const idx = Math.max(0, Math.min(5, arenaIndex));
  if (idx <= 0) return [35, 48, 14, 3];
  if (idx === 1) return [22, 48, 24, 6];
  if (idx === 2) return [12, 42, 34, 12];
  if (idx === 3) return [6, 34, 42, 18];
  if (idx === 4) return [0, 26, 48, 26];
  return [0, 18, 48, 34];
}

export function crownChestRarityWeights(arenaIndex: number): readonly [number, number, number, number] {
  const idx = Math.max(0, Math.min(5, arenaIndex));
  // 皇冠宝箱保底鎏金，随段位显著提升皇家传奇概率
  const royal = Math.min(60, 26 + idx * 7);
  return [0, 0, 100 - royal, royal];
}

export function rollBattleChestGear(
  arenaIndex: number,
  nowMs = Date.now(),
  rng: () => number = nextRandom,
): { item: OwnedGearItem; waxGranted: number } {
  const rarity = pickRarityWeighted(battleChestRarityWeights(arenaIndex), rng);
  const item = rollGearItem({ rarity, nowMs, rng, isNew: true });
  const waxGranted = Math.max(1, 1 + Math.floor(Math.max(0, arenaIndex) / 2));
  return { item, waxGranted };
}

export function rollCrownChestGear(
  arenaIndex: number,
  nowMs = Date.now(),
  rng: () => number = nextRandom,
): { item: OwnedGearItem; waxGranted: number } {
  const rarity = pickRarityWeighted(crownChestRarityWeights(arenaIndex), rng);
  const item = rollGearItem({ rarity, nowMs, rng, isNew: true });
  return { item, waxGranted: 3 };
}

/** 战后火漆战利品翻牌生成（含连续 3 局未出鎏金以上的幸运保底）。 */
export function createPostBattleLootDraft(opts: {
  matchId: string;
  arenaIndex: number;
  source: LootDraftSource;
  pityCounter: number;
  featReason?: string;
  nowMs?: number;
  rng?: () => number;
}): { draft: PendingLootDraft; nextPity: number } {
  const rng = opts.rng ?? nextRandom;
  const nowMs = opts.nowMs ?? Date.now();
  const idx = Math.max(0, Math.min(5, opts.arenaIndex));

  const pickCount: 1 | 2 | 3 =
    opts.source === 'pvp_feat' || opts.source === 'pve_s'
      ? 3
      : opts.source === 'pvp_win' || opts.source === 'pve_clear'
        ? 2
        : 1;

  const baseWeights: [number, number, number, number] =
    opts.source === 'pvp_feat' || opts.source === 'pve_s'
      ? [0, Math.max(18, 42 - idx * 5), 42, Math.min(40, 16 + idx * 5)]
      : opts.source === 'pvp_win' || opts.source === 'pve_clear'
        ? [Math.max(8, 28 - idx * 4), 48, 20 + idx * 2, Math.min(20, 4 + idx * 3)]
        : [Math.max(25, 52 - idx * 5), 36, 10 + idx * 2, Math.min(10, 2 + idx)];

  const candidates: OwnedGearItem[] = [];
  const usedTemplates = new Set<GearTemplateId>();
  const slotsPool: GearSlot[] = [...GEAR_SLOTS];
  const pityTriggered = opts.pityCounter >= 2;

  for (let i = 0; i < pickCount; i += 1) {
    let rarity = pickRarityWeighted(baseWeights, rng);
    if (i === 0 && pityTriggered && GEAR_RARITY_META[rarity].rank < 2) {
      rarity = rng() < 0.25 + idx * 0.05 ? 'royal' : 'gilded';
    }
    const slot = slotsPool[(i + Math.floor(rng() * slotsPool.length)) % slotsPool.length]!;
    const slotTpls = templatesForSlot(slot).filter((t) => !usedTemplates.has(t.id));
    const chosenTpl =
      slotTpls[Math.min(slotTpls.length - 1, Math.floor(rng() * slotTpls.length))] ?? templatesForSlot(slot)[0]!;
    usedTemplates.add(chosenTpl.id);
    candidates.push(
      rollGearItem({
        rarity,
        templateId: chosenTpl.id,
        nowMs: nowMs + i,
        rng,
        isNew: true,
      }),
    );
  }

  const hasHigh = candidates.some((c) => GEAR_RARITY_META[c.rarity].rank >= 2);
  const nextPity = hasHigh ? 0 : opts.pityCounter + 1;

  const bonusWax = pickCount === 3 ? 2 : 1;
  const bonusGold = pickCount === 3 ? 35 : pickCount === 2 ? 20 : 10;

  const headline =
    opts.source === 'pvp_feat'
      ? '战勋嘉奖 · 皇家火漆三选一'
      : opts.source === 'pve_s'
        ? 'S 级破关嘉奖 · 皇家火漆三选一'
        : opts.source === 'pvp_win'
          ? '凯旋战利品 · 翻牌二选一'
          : opts.source === 'pve_clear'
            ? '战役战利品 · 翻牌二选一'
            : '校场战备补给 · 火漆战利品';

  const subtitle =
    opts.featReason
      ? `${opts.featReason} · 稀有品质概率翻倍，翻牌任选 1 件带入铁匠铺`
      : pickCount === 1
        ? pityTriggered
          ? '幸运保底已触发！点击翻开火漆战具卡收入军械库'
          : `点击翻开战利品收入军械库（再累积 ${Math.max(1, 3 - nextPity)} 局保底鎏金以上）`
        : '点击火漆卡翻开全部战利品，亲手挑走 1 件最合心意的战具';

  return {
    draft: {
      id: `draft_${opts.matchId || nowMs}`,
      matchId: opts.matchId,
      source: opts.source,
      headline,
      subtitle,
      pickCount,
      bonusWax,
      bonusGold,
      featReason: opts.featReason,
      candidates,
      revealed: false,
    },
    nextPity,
  };
}

/** 重铸副词条（支持鎏金/皇家传奇锁定 1 条副词条）。 */
export function reforgeGearItem(
  item: OwnedGearItem,
  lockIndex: number | undefined,
  rng: () => number = nextRandom,
): OwnedGearItem {
  const canLock = GEAR_RARITY_META[item.rarity].subCount >= 2;
  const validLock =
    canLock && lockIndex !== undefined && lockIndex >= 0 && lockIndex < item.subStats.length
      ? lockIndex
      : undefined;
  const keepSub =
    validLock !== undefined && item.subStats[validLock]
      ? { index: validLock, stat: item.subStats[validLock]! }
      : undefined;
  const nextSubs = rollSubStatsForRarity(item.rarity, rng, keepSub);
  return {
    ...item,
    subStats: nextSubs,
    lockedSubIndex: validLock,
    isNew: false,
  };
}

/** 淬火升品：生铁 → 精钢 → 鎏金 → 皇家传奇，保留已有副词条并随新品质小幅拔高、补齐新词条槽。 */
export function temperGearItem(item: OwnedGearItem, rng: () => number = nextRandom): OwnedGearItem | null {
  const nextRarity = GEAR_RARITY_META[item.rarity].temperNext;
  if (!nextRarity) {
    return null;
  }
  const targetSubCount = GEAR_RARITY_META[nextRarity].subCount;
  const upgradedExisting: GearSubStat[] = item.subStats.slice(0, targetSubCount).map((s) => {
    const def = GEAR_SUB_STAT_DEFS[s.kind];
    const [lo, hi] = def.ranges[nextRarity];
    const q = Math.max(0.25, Math.min(1, s.rollQuality));
    const val = Math.max(lo, Math.min(hi, quantize(lo + (hi - lo) * q, def.step)));
    return { kind: s.kind, value: val, rollQuality: Number(((val - lo) / Math.max(1e-6, hi - lo)).toFixed(2)) };
  });
  const used = new Set<GearSubStatKind>(upgradedExisting.map((s) => s.kind));
  while (upgradedExisting.length < targetSubCount) {
    const avail = GEAR_SUB_STAT_KINDS.filter((k) => !used.has(k));
    const kind = avail[Math.min(avail.length - 1, Math.floor(rng() * avail.length))] ?? 'spearDmgPct';
    used.add(kind);
    upgradedExisting.push(rollSubStat(kind, nextRarity, rng));
  }
  return {
    ...item,
    rarity: nextRarity,
    subStats: upgradedExisting,
    isNew: false,
  };
}

/** 战局内实时读取的零分配战具数值快照，全为空值即保持 100% 原始物理公式。 */
export type GearCombatModifiers = {
  /** 满冲锋（gallopCharge >= 0.78）增伤比例 */
  fullGallopDmgPct: number;
  /** 满冲锋拼枪压制动量加值 */
  joustPowerBonus: number;
  /** 常规枪尖增伤比例（来自副词条） */
  spearDmgPct: number;
  /** 枪尖普攻冷却变化（秒；负数为缩短，破城重矛带 +0.15s 代价） */
  spearCdDelta: number;
  /** 碰撞强拧窗内戳中敌骑额外回充必杀能量 */
  fineTuneUltGain: number;
  /** 撞墙折返/急刹蹬地后触发「主动撞破限」的武装窗口秒数 */
  reboundCritSec: number;
  /** 回马破限额外增伤比例 */
  reboundCritDmgPct: number;
  /** 碎盾锥枪对护盾/叠甲/折光/残血目标增伤与穿透率 */
  breakerDmgPct: number;
  breakerPenRatio: number;
  /** 撞墙/撞桩瞬时超速弹射增量（格/秒） */
  wallBounceSpeed: number;
  /** 碰撞强拧窗口延长（秒） */
  fineTuneBonus: number;
  /** 战马压弯/修线转向角速度增益比例 */
  turnRatePct: number;
  /** 保底巡航速度增量（格/秒） */
  floorSpeedBonus: number;
  /** 受到击退冲量减免比例（上限 0.52） */
  kbResistPct: number;
  /** 受到硬控/沉默时长减免比例（上限 0.4） */
  ccResistPct: number;
  /** 直道加速度倍率（镇岳鞍 0.92） */
  accelScale: number;
  /** 急刹蓄弹速度倍率增幅与回正起步爆发速度 */
  haunchRateBonus: number;
  haunchLaunchBurst: number;
  /** 开局与复活保底必杀能量 */
  startUlt: number;
  /** 单次受 ≥20 重击时额外回充必杀能量 */
  wrathUltOnHit: number;
  /** 击破敌骑回血与临时护盾 */
  killHealHp: number;
  killShieldHp: number;
  /** 首次跌破 35% 血量时应急护盾与震退半径 */
  aegisShieldHp: number;
  aegisPushRadius: number;
  /** 施放必杀技缩短全部普通技能冷却秒数与后续 3.5s 枪尖增伤 */
  ultCdRefundSec: number;
  postUltDmgPct: number;
  /** 主动技挥空/未命中敌骑时返还该技能冷却比例与 3s 内下次普攻增伤 */
  missCdRefundRatio: number;
  missFollowDmgPct: number;
  /** 最大生命加值 */
  maxHpFlat: number;
};

export const EMPTY_GEAR_MODS: Readonly<GearCombatModifiers> = Object.freeze({
  fullGallopDmgPct: 0,
  joustPowerBonus: 0,
  spearDmgPct: 0,
  spearCdDelta: 0,
  fineTuneUltGain: 0,
  reboundCritSec: 0,
  reboundCritDmgPct: 0,
  breakerDmgPct: 0,
  breakerPenRatio: 0,
  wallBounceSpeed: 0,
  fineTuneBonus: 0,
  turnRatePct: 0,
  floorSpeedBonus: 0,
  kbResistPct: 0,
  ccResistPct: 0,
  accelScale: 1,
  haunchRateBonus: 0,
  haunchLaunchBurst: 0,
  startUlt: 0,
  wrathUltOnHit: 0,
  killHealHp: 0,
  killShieldHp: 0,
  aegisShieldHp: 0,
  aegisPushRadius: 0,
  ultCdRefundSec: 0,
  postUltDmgPct: 0,
  missCdRefundRatio: 0,
  missFollowDmgPct: 0,
  maxHpFlat: 0,
});

export type CompileGearOpts = {
  /** 圣印祭坛副共鸣圣徽（与主圣徽不同模板时激活双印套装共鸣并继承 45% 副词条） */
  crestSub?: OwnedGearItem | null;
  /** 当前骑士生效坐骑的血统列表（含异变神兽双亲），用于判定三柱血脉共振 */
  mountLineages?: readonly ('ember' | 'iron' | 'gale' | 'frost')[];
};

function applyGearSubStats(
  mods: GearCombatModifiers,
  subStats: readonly GearSubStat[],
  scale: number,
): void {
  for (const sub of subStats) {
    const sv = sub.value * scale;
    switch (sub.kind) {
      case 'spearDmgPct':
        mods.spearDmgPct += sv;
        break;
      case 'spearCdFlat':
        mods.spearCdDelta -= sv;
        break;
      case 'wallBounceSpeed':
        mods.wallBounceSpeed += sv;
        break;
      case 'fineTuneBonus':
        mods.fineTuneBonus += sv;
        break;
      case 'turnRatePct':
        mods.turnRatePct += sv;
        break;
      case 'kbResistPct':
        mods.kbResistPct += sv;
        break;
      case 'startUlt':
        mods.startUlt += sv;
        break;
      case 'maxHpFlat':
        mods.maxHpFlat += sv;
        break;
    }
  }
}

/**
 * 将骑士已装备的战具（枪锋百炼熟练度/铭刻 + 圣徽主副双印套装共鸣/注灵 + 坐骑三柱血脉共振）编译为实时战斗修正参数。
 * 见习草场（arenaIndex === 0）对副词条与养成增幅施加 0.75× 公平缓和系数，核心机制 100% 完整保留。
 */
export function compileGearModifiers(
  items: readonly (OwnedGearItem | null | undefined)[],
  arenaIndex = 2,
  opts?: CompileGearOpts,
): GearCombatModifiers {
  const mods: GearCombatModifiers = { ...EMPTY_GEAR_MODS };
  const subScale = arenaIndex <= 0 ? 0.75 : 1;
  let primaryCrest: OwnedGearItem | null = null;

  for (const item of items) {
    if (!item) {
      continue;
    }
    const def = GEAR_TEMPLATES[item.templateId];
    if (!def) {
      continue;
    }
    const attuneLv = item.slot === 'crest' ? crestAttuneLevelOf(item) : 0;
    const attuneMul = item.slot === 'crest' ? (CREST_ATTUNE_SCALE[attuneLv] ?? 1) : 1;
    const v1 = tierAt(def.tierValues, item.rarity) * attuneMul;
    const v2 = (def.auxValues ? tierAt(def.auxValues, item.rarity) : 0) * attuneMul;

    if (item.slot === 'crest' && !primaryCrest) {
      primaryCrest = item;
    }

    switch (item.templateId) {
      case 'lance_siege':
        mods.fullGallopDmgPct += v1;
        mods.joustPowerBonus += v2;
        mods.spearCdDelta += 0.15;
        break;
      case 'lance_rapier':
        mods.spearCdDelta -= v1;
        mods.fineTuneUltGain += v2;
        break;
      case 'lance_rebound':
        mods.reboundCritSec = Math.max(mods.reboundCritSec, v1);
        mods.reboundCritDmgPct += v2;
        break;
      case 'lance_breaker':
        mods.breakerDmgPct += v1;
        mods.breakerPenRatio = Math.max(mods.breakerPenRatio, v2);
        break;
      case 'crest_warlord':
        mods.startUlt += v1;
        mods.wrathUltOnHit += v2;
        break;
      case 'crest_chalice':
        mods.killHealHp += v1;
        mods.killShieldHp += v2;
        break;
      case 'crest_aegis':
        mods.aegisShieldHp += v1;
        mods.aegisPushRadius = Math.max(
          mods.aegisPushRadius,
          (def.auxValues ? tierAt(def.auxValues, item.rarity) : 2.6) + attuneLv * 0.15,
        );
        break;
      case 'crest_resonance':
        mods.ultCdRefundSec += v1;
        mods.postUltDmgPct += v2;
        break;
      case 'crest_echo':
        mods.missCdRefundRatio = Math.max(mods.missCdRefundRatio, Math.min(0.48, v1));
        mods.missFollowDmgPct += v2;
        break;
    }

    // 枪锋专属养成：百炼熟练度（Lv.2~Lv.5）+ 战术铭刻（Lv.2 解锁，Lv.5 宗师 1.25× 共振）
    if (item.slot === 'lance') {
      const mSnap = lanceMasterySnapshotOf(item);
      if (mSnap.level > 1) {
        mods.spearDmgPct += mSnap.spearDmgBonusPct * subScale;
        mods.joustPowerBonus += mSnap.joustPowerBonus * subScale;
      }
      if (mSnap.engravingUnlocked && item.engravingId) {
        const engScale = (mSnap.masterworkBonus ? 1.25 : 1) * subScale;
        switch (item.engravingId) {
          case 'keen_edge':
            mods.spearDmgPct += 0.05 * engScale;
            mods.breakerPenRatio = Math.min(0.55, mods.breakerPenRatio + 0.1 * engScale);
            break;
          case 'swift_tempo':
            mods.spearCdDelta -= 0.1 * engScale;
            mods.fineTuneUltGain += Math.round(3 * engScale);
            break;
          case 'ricochet_crest':
            mods.wallBounceSpeed += 0.55 * engScale;
            mods.fineTuneBonus += 0.08 * engScale;
            break;
          case 'heavy_press':
            mods.fullGallopDmgPct += 0.07 * engScale;
            mods.joustPowerBonus += 1.0 * engScale;
            break;
        }
      }
    }

    applyGearSubStats(mods, item.subStats, subScale);
  }

  // 圣徽专属养成：辅共鸣圣徽（继承 45% 副词条）+ 双印套装共鸣 + 三柱血脉共振
  const validSub =
    primaryCrest &&
    opts?.crestSub &&
    opts.crestSub.slot === 'crest' &&
    opts.crestSub.uid !== primaryCrest.uid &&
    opts.crestSub.templateId !== primaryCrest.templateId
      ? opts.crestSub
      : null;

  if (validSub) {
    applyGearSubStats(mods, validSub.subStats, subScale * 0.45);
  }

  const resonance = evaluateCrestResonance(primaryCrest, validSub, opts?.mountLineages);
  if (resonance.setId) {
    const rs = resonance.attuneScale * subScale;
    switch (resonance.setId) {
      case 'crimson_2pc':
        mods.startUlt += 6 * rs;
        mods.killHealHp += 14 * rs;
        mods.killShieldHp += 10 * rs;
        break;
      case 'astral_2pc':
        mods.ultCdRefundSec += 0.6 * rs;
        mods.missCdRefundRatio = Math.min(0.52, mods.missCdRefundRatio + 0.08 * rs);
        mods.fineTuneBonus += 0.06 * rs;
        break;
      case 'crimson_bastion':
        mods.maxHpFlat += 18 * rs;
        mods.wrathUltOnHit += 2 * rs;
        mods.aegisShieldHp += 14 * rs;
        break;
      case 'crimson_astral':
        mods.startUlt += 5 * rs;
        mods.spearDmgPct += 0.04 * rs;
        mods.postUltDmgPct += 0.07 * rs;
        break;
      case 'bastion_astral':
        mods.maxHpFlat += 16 * rs;
        mods.kbResistPct += 0.08 * rs;
        mods.ccResistPct += 0.08 * rs;
        mods.ultCdRefundSec += 0.4 * rs;
        break;
    }
  }

  if (resonance.mountHarmonyActive && resonance.primarySchool) {
    switch (resonance.primarySchool) {
      case 'crimson_oath':
        mods.fullGallopDmgPct += 0.05 * subScale;
        mods.startUlt += 4 * subScale;
        break;
      case 'bastion_vow':
        mods.maxHpFlat += 14 * subScale;
        mods.kbResistPct += 0.06 * subScale;
        break;
      case 'astral_echo':
        mods.wallBounceSpeed += 0.35 * subScale;
        mods.fineTuneBonus += 0.05 * subScale;
        mods.ultCdRefundSec += 0.3 * subScale;
        break;
    }
  }

  mods.kbResistPct = Math.min(0.55, Math.max(0, mods.kbResistPct));
  mods.ccResistPct = Math.min(0.42, Math.max(0, mods.ccResistPct));
  mods.breakerPenRatio = Math.min(0.55, Math.max(0, mods.breakerPenRatio));
  mods.missCdRefundRatio = Math.min(0.52, Math.max(0, mods.missCdRefundRatio));
  mods.startUlt = Math.min(48, Math.max(0, Math.round(mods.startUlt)));
  mods.maxHpFlat = Math.min(84, Math.max(0, Math.round(mods.maxHpFlat)));
  return mods;
}

const HERO_BOT_GEAR_PREFS: Readonly<Record<HeroId, readonly [GearTemplateId, GearTemplateId]>> = {
  hook: ['lance_siege', 'crest_warlord'],
  ring: ['lance_rebound', 'crest_resonance'],
  nail: ['lance_breaker', 'crest_aegis'],
  chain: ['lance_rapier', 'crest_chalice'],
  arc: ['lance_rapier', 'crest_chalice'],
  well: ['lance_rebound', 'crest_resonance'],
  mirror: ['lance_breaker', 'crest_aegis'],
  quake: ['lance_siege', 'crest_warlord'],
  gale: ['lance_rebound', 'crest_chalice'],
  prism: ['lance_rebound', 'crest_echo'],
};

/** 白银及以上段位为 AI 骑士装配与段位相称的枪锋与圣徽（马具已并入坐骑，避免 AI 双重叠加）。 */
export function generateBotGearLoadout(
  hero: HeroId,
  arenaIndex: number,
  rng: () => number = nextRandom,
): OwnedGearItem[] {
  if (arenaIndex < 2) {
    return [];
  }
  const prefs = HERO_BOT_GEAR_PREFS[hero] ?? HERO_BOT_GEAR_PREFS.hook;
  const rarity: GearRarity = arenaIndex >= 5 ? 'royal' : arenaIndex >= 4 ? 'gilded' : arenaIndex >= 3 ? 'steel' : 'iron';
  const count = arenaIndex >= 3 ? 2 : 1;
  const out: OwnedGearItem[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(
      rollGearItem({
        templateId: prefs[i]!,
        rarity,
        nowMs: 1000 + i,
        rng,
        isNew: false,
      }),
    );
  }
  return out;
}

/** 校验并清洗本地存储读取出的战具对象。 */
export function sanitizeOwnedGearItem(raw: unknown): OwnedGearItem | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.uid !== 'string' || !obj.uid || !isGearTemplateId(obj.templateId) || !isGearRarity(obj.rarity)) {
    return null;
  }
  const tpl = GEAR_TEMPLATES[obj.templateId];
  const rawSubs = Array.isArray(obj.subStats) ? obj.subStats : [];
  const subStats: GearSubStat[] = [];
  const seen = new Set<GearSubStatKind>();
  const maxSubs = GEAR_RARITY_META[obj.rarity].subCount;
  for (const s of rawSubs) {
    if (subStats.length >= maxSubs || !s || typeof s !== 'object') {
      continue;
    }
    const so = s as Record<string, unknown>;
    if (!isGearSubStatKind(so.kind) || seen.has(so.kind) || typeof so.value !== 'number' || !Number.isFinite(so.value)) {
      continue;
    }
    const def = GEAR_SUB_STAT_DEFS[so.kind];
    const [lo, hi] = def.ranges[obj.rarity];
    const clamped = Math.max(lo, Math.min(hi, so.value));
    const q = typeof so.rollQuality === 'number' && Number.isFinite(so.rollQuality)
      ? Math.max(0, Math.min(1, so.rollQuality))
      : hi > lo
        ? (clamped - lo) / (hi - lo)
        : 1;
    seen.add(so.kind);
    subStats.push({ kind: so.kind, value: clamped, rollQuality: Number(q.toFixed(2)) });
  }
  const lockedSubIndex =
    typeof obj.lockedSubIndex === 'number' &&
    Number.isInteger(obj.lockedSubIndex) &&
    obj.lockedSubIndex >= 0 &&
    obj.lockedSubIndex < subStats.length
      ? obj.lockedSubIndex
      : undefined;
  const masteryXp =
    tpl.slot === 'lance' && typeof obj.masteryXp === 'number' && Number.isFinite(obj.masteryXp) && obj.masteryXp > 0
      ? Math.min(99999, Math.floor(obj.masteryXp))
      : undefined;
  const engravingId =
    tpl.slot === 'lance' && isLanceEngravingId(obj.engravingId) ? obj.engravingId : undefined;
  const attuneLevel =
    tpl.slot === 'crest' &&
    typeof obj.attuneLevel === 'number' &&
    Number.isFinite(obj.attuneLevel) &&
    obj.attuneLevel > 0
      ? Math.min(CREST_ATTUNE_MAX_LEVEL, Math.floor(obj.attuneLevel))
      : undefined;
  return {
    uid: obj.uid,
    templateId: tpl.id,
    slot: tpl.slot,
    rarity: obj.rarity,
    subStats,
    lockedSubIndex,
    ...(masteryXp !== undefined ? { masteryXp } : {}),
    ...(engravingId !== undefined ? { engravingId } : {}),
    ...(attuneLevel !== undefined ? { attuneLevel } : {}),
    obtainedAt: typeof obj.obtainedAt === 'number' && Number.isFinite(obj.obtainedAt) ? obj.obtainedAt : 0,
    isNew: Boolean(obj.isNew),
  };
}
