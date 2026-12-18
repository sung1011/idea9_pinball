import type { HeroId } from '../heroes/heroIds';

export const GEAR_SLOTS = ['lance', 'saddle', 'crest'] as const;
export type GearSlot = (typeof GEAR_SLOTS)[number];

export const GEAR_RARITIES = ['iron', 'steel', 'gilded', 'royal'] as const;
export type GearRarity = (typeof GEAR_RARITIES)[number];

export const GEAR_TEMPLATE_IDS = [
  'lance_siege',
  'lance_rapier',
  'lance_rebound',
  'lance_breaker',
  'saddle_ricochet',
  'saddle_nomad',
  'saddle_bastion',
  'saddle_spur',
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

export type OwnedGearItem = {
  uid: string;
  templateId: GearTemplateId;
  slot: GearSlot;
  rarity: GearRarity;
  subStats: readonly GearSubStat[];
  /** 鎏金/皇家传奇在铁匠铺重铸时可锁定 1 条副词条索引 */
  lockedSubIndex?: number;
  obtainedAt: number;
  isNew?: boolean;
};

export type HeroGearLoadout = Partial<Record<GearSlot, string>>;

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
  lance: { label: '枪锋', short: '枪', focus: '拼枪压制 · 破盾收割 · 枪尖节奏' },
  saddle: { label: '马具', short: '鞍', focus: '弹墙折返 · 压弯抓地 · 急刹蹬地' },
  crest: { label: '圣徽', short: '徽', focus: '必杀充能 · 击破续航 · 绝境反打' },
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
  saddle_ricochet: {
    id: 'saddle_ricochet',
    slot: 'saddle',
    name: '弹射金蹄铁',
    tag: '弹珠弹射',
    flavor: '刻有回弹符文的鎏金蹄铁，擦墙借力宛如离弦之箭。',
    tierValues: [1.3, 1.65, 2.0, 2.45],
    auxValues: [0.14, 0.19, 0.24, 0.3],
    describe: (r) => {
      const spd = tierAt([1.3, 1.65, 2.0, 2.45], r).toFixed(2);
      const ft = tierAt([0.14, 0.19, 0.24, 0.3], r).toFixed(2);
      return `撞墙或撞桩折返时瞬时爆发 +${spd} 格/秒超速弹射，且碰撞强拧窗口延长 +${ft}s`;
    },
  },
  saddle_nomad: {
    id: 'saddle_nomad',
    slot: 'saddle',
    name: '游牧轻骑鞍',
    tag: '灵动压弯',
    flavor: '轻皮革窄鞍，让战马在中圈绕桩与压弯时灵动如风。',
    tierValues: [0.14, 0.19, 0.24, 0.3],
    auxValues: [0.25, 0.35, 0.45, 0.6],
    describe: (r) => {
      const turn = Math.round(tierAt([0.14, 0.19, 0.24, 0.3], r) * 100);
      const flr = tierAt([0.25, 0.35, 0.45, 0.6], r).toFixed(2);
      return `战马压弯与修线转向角速度 +${turn}%，保底巡航速度提升 +${flr} 格/秒`;
    },
  },
  saddle_bastion: {
    id: 'saddle_bastion',
    slot: 'saddle',
    name: '重甲镇岳鞍',
    tag: '稳盘抗控',
    flavor: '玄铁铆接高背鞍，任敌骑狂冲猛推亦稳如泰山。',
    tierValues: [0.22, 0.28, 0.34, 0.4],
    auxValues: [0.16, 0.21, 0.26, 0.32],
    tradeoff: '直道助跑加速 -8%',
    describe: (r) => {
      const kb = Math.round(tierAt([0.22, 0.28, 0.34, 0.4], r) * 100);
      const cc = Math.round(tierAt([0.16, 0.21, 0.26, 0.32], r) * 100);
      return `所受击退冲量 -${kb}%，眩晕与沉默硬控时长 -${cc}%（代价：直道助跑加速度 -8%）`;
    },
  },
  saddle_spur: {
    id: 'saddle_spur',
    slot: 'saddle',
    name: '急刹响马刺',
    tag: '极速回马',
    flavor: '黄铜齿轮响马刺，急停拉缰回旋瞬间爆发惊人后蹄弹力。',
    tierValues: [0.35, 0.45, 0.58, 0.72],
    auxValues: [0.9, 1.2, 1.5, 1.85],
    describe: (r) => {
      const rate = Math.round(tierAt([0.35, 0.45, 0.58, 0.72], r) * 100);
      const burst = tierAt([0.9, 1.2, 1.5, 1.85], r).toFixed(2);
      return `大角度勒马掉头蓄弹速度 +${rate}%，回正蹬地起步额外迸发 +${burst} 格/秒瞬时冲势`;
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

export function gearScoreOf(item: OwnedGearItem): number {
  const rankScore = (GEAR_RARITY_META[item.rarity].rank + 1) * 100;
  const subScore = item.subStats.reduce((sum, s) => sum + Math.round(20 + s.rollQuality * 30), 0);
  return rankScore + subScore;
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
  rng: () => number = Math.random,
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
  rng: () => number = Math.random,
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

export function createGearUid(nowMs: number, rng: () => number = Math.random): string {
  gearSeq += 1;
  const tail = Math.floor(rng() * 0xffff)
    .toString(36)
    .padStart(3, '0');
  return `g_${nowMs.toString(36)}_${gearSeq.toString(36)}_${tail}`;
}

export function pickRarityWeighted(
  weights: readonly [number, number, number, number],
  rng: () => number = Math.random,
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
  const rng = opts.rng ?? Math.random;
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
  rng: () => number = Math.random,
): { item: OwnedGearItem; waxGranted: number } {
  const rarity = pickRarityWeighted(battleChestRarityWeights(arenaIndex), rng);
  const item = rollGearItem({ rarity, nowMs, rng, isNew: true });
  const waxGranted = Math.max(1, 1 + Math.floor(Math.max(0, arenaIndex) / 2));
  return { item, waxGranted };
}

export function rollCrownChestGear(
  arenaIndex: number,
  nowMs = Date.now(),
  rng: () => number = Math.random,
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
  const rng = opts.rng ?? Math.random;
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
  rng: () => number = Math.random,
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
export function temperGearItem(item: OwnedGearItem, rng: () => number = Math.random): OwnedGearItem | null {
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

/**
 * 将骑士已装备的战具三件套编译为实时战斗修正参数。
 * 见习草场（arenaIndex === 0）对副词条施加 0.75× 公平缓和系数，核心机制 100% 完整保留。
 */
export function compileGearModifiers(
  items: readonly (OwnedGearItem | null | undefined)[],
  arenaIndex = 2,
): GearCombatModifiers {
  const mods: GearCombatModifiers = { ...EMPTY_GEAR_MODS };
  const subScale = arenaIndex <= 0 ? 0.75 : 1;

  for (const item of items) {
    if (!item) {
      continue;
    }
    const def = GEAR_TEMPLATES[item.templateId];
    if (!def) {
      continue;
    }
    const v1 = tierAt(def.tierValues, item.rarity);
    const v2 = def.auxValues ? tierAt(def.auxValues, item.rarity) : 0;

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
      case 'saddle_ricochet':
        mods.wallBounceSpeed += v1;
        mods.fineTuneBonus += v2;
        break;
      case 'saddle_nomad':
        mods.turnRatePct += v1;
        mods.floorSpeedBonus += v2;
        break;
      case 'saddle_bastion':
        mods.kbResistPct += v1;
        mods.ccResistPct += v2;
        mods.accelScale *= 0.92;
        break;
      case 'saddle_spur':
        mods.haunchRateBonus += v1;
        mods.haunchLaunchBurst += v2;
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
        mods.aegisPushRadius = Math.max(mods.aegisPushRadius, v2);
        break;
      case 'crest_resonance':
        mods.ultCdRefundSec += v1;
        mods.postUltDmgPct += v2;
        break;
      case 'crest_echo':
        mods.missCdRefundRatio = Math.max(mods.missCdRefundRatio, v1);
        mods.missFollowDmgPct += v2;
        break;
    }

    for (const sub of item.subStats) {
      const sv = sub.value * subScale;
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

  mods.kbResistPct = Math.min(0.55, Math.max(0, mods.kbResistPct));
  mods.ccResistPct = Math.min(0.42, Math.max(0, mods.ccResistPct));
  mods.startUlt = Math.min(45, Math.max(0, Math.round(mods.startUlt)));
  mods.maxHpFlat = Math.min(72, Math.max(0, Math.round(mods.maxHpFlat)));
  return mods;
}

const HERO_BOT_GEAR_PREFS: Readonly<Record<HeroId, readonly [GearTemplateId, GearTemplateId, GearTemplateId]>> = {
  hook: ['lance_siege', 'saddle_spur', 'crest_warlord'],
  ring: ['lance_rebound', 'saddle_ricochet', 'crest_resonance'],
  nail: ['lance_breaker', 'saddle_bastion', 'crest_aegis'],
  chain: ['lance_rapier', 'saddle_nomad', 'crest_chalice'],
  arc: ['lance_rapier', 'saddle_ricochet', 'crest_chalice'],
  well: ['lance_rebound', 'saddle_nomad', 'crest_resonance'],
  mirror: ['lance_breaker', 'saddle_bastion', 'crest_aegis'],
  quake: ['lance_siege', 'saddle_bastion', 'crest_warlord'],
  gale: ['lance_rebound', 'saddle_spur', 'crest_chalice'],
  prism: ['lance_rebound', 'saddle_ricochet', 'crest_echo'],
};

/** 白银及以上段位为 AI 骑士装配与段位相称的战具，对阵卡透明可见。 */
export function generateBotGearLoadout(
  hero: HeroId,
  arenaIndex: number,
  rng: () => number = Math.random,
): OwnedGearItem[] {
  if (arenaIndex < 2) {
    return [];
  }
  const prefs = HERO_BOT_GEAR_PREFS[hero] ?? HERO_BOT_GEAR_PREFS.hook;
  const rarity: GearRarity = arenaIndex >= 5 ? 'royal' : arenaIndex >= 4 ? 'gilded' : arenaIndex >= 3 ? 'steel' : 'iron';
  const count = arenaIndex >= 3 ? 3 : 2;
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
  return {
    uid: obj.uid,
    templateId: tpl.id,
    slot: tpl.slot,
    rarity: obj.rarity,
    subStats,
    lockedSubIndex,
    obtainedAt: typeof obj.obtainedAt === 'number' && Number.isFinite(obj.obtainedAt) ? obj.obtainedAt : 0,
    isNew: Boolean(obj.isNew),
  };
}
