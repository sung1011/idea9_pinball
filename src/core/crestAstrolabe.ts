import { nextRandom } from './rng';
import type { HeroId } from '../heroes/heroIds';
import { EMPTY_GEAR_MODS, type GearCombatModifiers } from './knightGear';
import type { MountBaseLineage } from './mountStable';

export const ASTROLABE_SLOT_COUNT = 6;
export const ASTROLABE_INITIAL_UNLOCKED_SLOTS = 4;
/** 孔位 #5（索引 4）与 #6（索引 5）的星尘解封消耗 */
export const ASTROLABE_SLOT_UNLOCK_COSTS: Readonly<Record<number, number>> = {
  4: 45,
  5: 75,
};

/** 圣印星盘三大学派（对应坐骑四大血统） */
export const ASTROLABE_SCHOOL_IDS = ['crimson', 'bastion', 'astral'] as const;
export type AstrolabeSchoolId = (typeof ASTROLABE_SCHOOL_IDS)[number];

export type AstrolabeSchoolDef = {
  id: AstrolabeSchoolId;
  name: string;
  short: string;
  icon: string;
  color: string;
  glow: string;
  soft: string;
  border: string;
  mountLineages: readonly MountBaseLineage[];
  linkDesc: string;
  mountResName: string;
  mountResDesc: string;
};

export const ASTROLABE_SCHOOLS: Readonly<Record<AstrolabeSchoolId, AstrolabeSchoolDef>> = {
  crimson: {
    id: 'crimson',
    name: '炽战',
    short: '炽红',
    icon: '🔥',
    color: '#ef4444',
    glow: '#ff6b57',
    soft: 'rgba(239, 68, 68, 0.18)',
    border: 'rgba(239, 68, 68, 0.56)',
    mountLineages: ['ember'],
    linkDesc: '枪尖伤 +2%',
    mountResName: '炎枪炽徽 · 三柱共振',
    mountResDesc: '配赤焰坐骑：满冲锋伤 +5%、开局必杀 +4',
  },
  bastion: {
    id: 'bastion',
    name: '铁壁',
    short: '铁蓝',
    icon: '🛡️',
    color: '#3b82f6',
    glow: '#60a5fa',
    soft: 'rgba(59, 130, 246, 0.18)',
    border: 'rgba(59, 130, 246, 0.56)',
    mountLineages: ['iron'],
    linkDesc: '最大生命 +6',
    mountResName: '铁骑金盾 · 三柱共振',
    mountResDesc: '配玄铁坐骑：最大生命 +14、抗击退 +6%',
  },
  astral: {
    id: 'astral',
    name: '星穹',
    short: '星紫',
    icon: '✨',
    color: '#a855f7',
    glow: '#c084fc',
    soft: 'rgba(168, 85, 247, 0.18)',
    border: 'rgba(168, 85, 247, 0.56)',
    mountLineages: ['gale', 'frost'],
    linkDesc: '弹墙提速 +0.15 格/s',
    mountResName: '风霜星轨 · 三柱共振',
    mountResDesc: '配苍岚/星霜坐骑：弹墙 +0.35 格/s、强拧 +0.05s、大招缩冷 +0.3s',
  },
};

export const CREST_CORE_IDS = [
  'crest_warlord',
  'crest_chalice',
  'crest_aegis',
  'crest_resonance',
  'crest_echo',
] as const;
export type CrestCoreId = (typeof CREST_CORE_IDS)[number];

export type CrestCoreDef = {
  id: CrestCoreId;
  school: AstrolabeSchoolId;
  name: string;
  tag: string;
  flavor: string;
  /** 用星尘直接铭铸解锁该徽核所需星尘（亦可在宝箱/战利品中免费解锁） */
  unlockStardustCost: number;
  describe: (coreMul?: number) => string;
};

export const CREST_CORES: Readonly<Record<CrestCoreId, CrestCoreDef>> = {
  crest_warlord: {
    id: 'crest_warlord',
    school: 'crimson',
    name: '战神怒火徽',
    tag: '速大开团',
    flavor: '战神赤金狮首徽核，开闸即蓄满战意，愈战愈勇。',
    unlockStardustCost: 0,
    describe: (mul = 1) => {
      const start = Math.round(20 * mul);
      const hit = Math.round(6 * mul);
      return `开局与每次复活自带 +${start} 必杀能量；单次承受 ≥20 重击时额外激怒回充 +${hit} 能量`;
    },
  },
  crest_chalice: {
    id: 'crest_chalice',
    school: 'crimson',
    name: '凯旋饮血爵',
    tag: '杀敌续航',
    flavor: '圣杯银爵徽核，每破一敌皆化战果为生机与护佑。',
    unlockStardustCost: 60,
    describe: (mul = 1) => {
      const heal = Math.round(36 * mul);
      const sh = Math.round(28 * mul);
      return `击破敌骑立即回复 ${heal} 点生命，并获得持续 2.2s 的 ${sh} 点凯旋护盾`;
    },
  },
  crest_aegis: {
    id: 'crest_aegis',
    school: 'bastion',
    name: '不屈荆棘章',
    tag: '绝境反打',
    flavor: '王庭荆棘盾章徽核，濒危之际迸发冲击震退群敌。',
    unlockStardustCost: 60,
    describe: (mul = 1) => {
      const sh = Math.round(56 * mul);
      const rad = (3.4 + (mul - 1) * 1.4).toFixed(1);
      return `每条命首次跌破 35% 血量时，震退身周 ${rad} 格敌骑并立即获得 1.8s 的 ${sh} 点应急护盾`;
    },
  },
  crest_resonance: {
    id: 'crest_resonance',
    school: 'astral',
    name: '余震共鸣石',
    tag: '大招刷新',
    flavor: '嵌于星盘中央的鸣雷晶核，施放必杀后回荡余威重整战技。',
    unlockStardustCost: 60,
    describe: (mul = 1) => {
      const cd = (1.8 * mul).toFixed(2);
      const dmg = Math.round(14 * mul);
      return `施放必杀技瞬间缩短全部普通技能冷却 ${cd}s，并在 3.5s 内枪尖伤害 +${dmg}%`;
    },
  },
  crest_echo: {
    id: 'crest_echo',
    school: 'astral',
    name: '余韵返冷章',
    tag: '失手补救',
    flavor: '校场老将的青铜回环星核，一招挥空亦能迅速收势重来。',
    unlockStardustCost: 60,
    describe: (mul = 1) => {
      const pct = Math.min(48, Math.round(34 * mul));
      const follow = Math.round(14 * mul);
      return `主动技能挥空/未命中敌骑时，立即返还该技能 ${pct}% 冷却，并使 3s 内下次枪尖增伤 +${follow}%`;
    },
  },
};

export const SIGIL_TEMPLATE_IDS = [
  'crimson_wrath',
  'crimson_edge',
  'crimson_charge',
  'bastion_hp',
  'bastion_kb',
  'bastion_cc',
  'astral_bounce',
  'astral_tune',
  'astral_cd',
] as const;
export type SigilTemplateId = (typeof SIGIL_TEMPLATE_IDS)[number];

export type SigilTier = 1 | 2 | 3;

export const SIGIL_TIER_ROMAN: Readonly<Record<SigilTier, string>> = {
  1: 'I',
  2: 'II',
  3: 'III',
};

export const SIGIL_SALVAGE_STARDUST: Readonly<Record<SigilTier, number>> = {
  1: 10,
  2: 24,
  3: 55,
};

export type SigilStatKey =
  | 'startUlt'
  | 'spearDmgPct'
  | 'fullGallopDmgPct'
  | 'maxHpFlat'
  | 'kbResistPct'
  | 'ccResistPct'
  | 'wallBounceSpeed'
  | 'fineTuneBonus'
  | 'spearCdFlat';

export type SigilTemplateDef = {
  id: SigilTemplateId;
  school: AstrolabeSchoolId;
  name: string;
  short: string;
  statKey: SigilStatKey;
  /** 固定透明数值（I / II / III 阶），杜绝随机洗词条 */
  values: readonly [number, number, number];
  format: (value: number) => string;
};

export const SIGIL_TEMPLATES: Readonly<Record<SigilTemplateId, SigilTemplateDef>> = {
  crimson_wrath: {
    id: 'crimson_wrath',
    school: 'crimson',
    name: '炽怒铭石',
    short: '炽怒',
    statKey: 'startUlt',
    values: [4, 6, 9],
    format: (v) => `开局必杀 +${Math.round(v)}`,
  },
  crimson_edge: {
    id: 'crimson_edge',
    school: 'crimson',
    name: '烈锋铭石',
    short: '烈锋',
    statKey: 'spearDmgPct',
    values: [0.03, 0.05, 0.07],
    format: (v) => `枪尖伤 +${Math.round(v * 100)}%`,
  },
  crimson_charge: {
    id: 'crimson_charge',
    school: 'crimson',
    name: '破阵铭石',
    short: '破阵',
    statKey: 'fullGallopDmgPct',
    values: [0.04, 0.06, 0.09],
    format: (v) => `满冲锋伤 +${Math.round(v * 100)}%`,
  },
  bastion_hp: {
    id: 'bastion_hp',
    school: 'bastion',
    name: '坚壁铭石',
    short: '坚壁',
    statKey: 'maxHpFlat',
    values: [10, 16, 24],
    format: (v) => `最大生命 +${Math.round(v)}`,
  },
  bastion_kb: {
    id: 'bastion_kb',
    school: 'bastion',
    name: '磐石铭石',
    short: '磐石',
    statKey: 'kbResistPct',
    values: [0.05, 0.08, 0.12],
    format: (v) => `抗击退 +${Math.round(v * 100)}%`,
  },
  bastion_cc: {
    id: 'bastion_cc',
    school: 'bastion',
    name: '镇心铭石',
    short: '镇心',
    statKey: 'ccResistPct',
    values: [0.05, 0.08, 0.12],
    format: (v) => `硬控减免 +${Math.round(v * 100)}%`,
  },
  astral_bounce: {
    id: 'astral_bounce',
    school: 'astral',
    name: '星轨铭石',
    short: '星轨',
    statKey: 'wallBounceSpeed',
    values: [0.35, 0.55, 0.8],
    format: (v) => `弹墙 +${v.toFixed(2)}格/s`,
  },
  astral_tune: {
    id: 'astral_tune',
    school: 'astral',
    name: '灵拧铭石',
    short: '灵拧',
    statKey: 'fineTuneBonus',
    values: [0.04, 0.07, 0.1],
    format: (v) => `强拧 +${v.toFixed(2)}s`,
  },
  astral_cd: {
    id: 'astral_cd',
    school: 'astral',
    name: '回响铭石',
    short: '回响',
    statKey: 'spearCdFlat',
    values: [0.04, 0.07, 0.1],
    format: (v) => `枪冷 -${v.toFixed(2)}s`,
  },
};

export type DiagonalChordId = 'crimson_bastion' | 'crimson_astral' | 'bastion_astral';

export type DiagonalChordDef = {
  id: DiagonalChordId;
  pairKey: string;
  name: string;
  color: string;
  desc: string;
};

export const DIAGONAL_CHORD_DEFS: Readonly<Record<DiagonalChordId, DiagonalChordDef>> = {
  crimson_bastion: {
    id: 'crimson_bastion',
    pairKey: 'bastion+crimson',
    name: '赤壁协鸣 · 血战铁壁',
    color: '#fb923c',
    desc: '最大生命 +18 · 受重击回能 +2 · 濒危盾 +14',
  },
  crimson_astral: {
    id: 'crimson_astral',
    pairKey: 'astral+crimson',
    name: '炽星协鸣 · 烈焰回响',
    color: '#f472b6',
    desc: '开局必杀 +5 · 枪尖伤 +4% · 放必杀后枪伤 +7%',
  },
  bastion_astral: {
    id: 'bastion_astral',
    pairKey: 'astral+bastion',
    name: '壁星协鸣 · 守望星盾',
    color: '#38bdf8',
    desc: '最大生命 +16 · 抗击退 +8% · 硬控减免 +8% · 放必杀缩冷 +0.4s',
  },
};

export type OwnedSigilStone = {
  uid: string;
  templateId: SigilTemplateId;
  tier: SigilTier;
  obtainedAt: number;
  isNew?: boolean;
};

export type HeroAstrolabeLoadout = {
  coreId: CrestCoreId | null;
  /** 6 孔外圈镶嵌铭石 uid 列表（长度固定为 6） */
  sockets: readonly (string | null)[];
  /** 外圈旋转步数（每 +1 顺时针 60°） */
  wheelStep: number;
};

export type AstrolabeDropBonus = {
  stardust: number;
  sigil?: OwnedSigilStone | null;
  unlockedCore?: CrestCoreId | null;
  note?: string;
};

export function isAstrolabeSchoolId(v: unknown): v is AstrolabeSchoolId {
  return typeof v === 'string' && (ASTROLABE_SCHOOL_IDS as readonly string[]).includes(v);
}

export function isCrestCoreId(v: unknown): v is CrestCoreId {
  return typeof v === 'string' && (CREST_CORE_IDS as readonly string[]).includes(v);
}

export function isSigilTemplateId(v: unknown): v is SigilTemplateId {
  return typeof v === 'string' && (SIGIL_TEMPLATE_IDS as readonly string[]).includes(v);
}

export function isSigilTier(v: unknown): v is SigilTier {
  return v === 1 || v === 2 || v === 3;
}

export function sigilTemplatesForSchool(school: AstrolabeSchoolId): readonly SigilTemplateDef[] {
  return SIGIL_TEMPLATE_IDS.map((id) => SIGIL_TEMPLATES[id]).filter((t) => t.school === school);
}

export function astrolabeSchoolsForMountLineages(
  mountLineages: readonly MountBaseLineage[] | undefined,
): AstrolabeSchoolId[] {
  if (!mountLineages || mountLineages.length === 0) {
    return [];
  }
  const out: AstrolabeSchoolId[] = [];
  for (const scId of ASTROLABE_SCHOOL_IDS) {
    const def = ASTROLABE_SCHOOLS[scId];
    if (mountLineages.some((lin) => def.mountLineages.includes(lin))) {
      out.push(scId);
    }
  }
  return out;
}

export function emptyHeroAstrolabeLoadout(): HeroAstrolabeLoadout {
  return {
    coreId: null,
    sockets: [null, null, null, null, null, null],
    wheelStep: 0,
  };
}

export function slotAtTopPointer(wheelStep: number): number {
  const safe = Number.isFinite(wheelStep) ? Math.trunc(wheelStep) : 0;
  return (((-safe) % ASTROLABE_SLOT_COUNT) + ASTROLABE_SLOT_COUNT) % ASTROLABE_SLOT_COUNT;
}

let sigilSeq = 1;

export function createSigilUid(nowMs: number, rng: () => number = nextRandom): string {
  sigilSeq += 1;
  const tail = Math.floor(rng() * 0xffff)
    .toString(36)
    .padStart(3, '0');
  return `sg_${nowMs.toString(36)}_${sigilSeq.toString(36)}_${tail}`;
}

export function createSigilStone(opts: {
  templateId?: SigilTemplateId;
  school?: AstrolabeSchoolId;
  tier?: SigilTier;
  nowMs?: number;
  rng?: () => number;
  isNew?: boolean;
}): OwnedSigilStone {
  const rng = opts.rng ?? nextRandom;
  const nowMs = opts.nowMs ?? Date.now();
  const tier: SigilTier = opts.tier ?? 1;
  let templateId: SigilTemplateId;
  if (opts.templateId) {
    templateId = opts.templateId;
  } else if (opts.school) {
    const pool = sigilTemplatesForSchool(opts.school);
    templateId = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]!.id;
  } else {
    templateId = SIGIL_TEMPLATE_IDS[Math.min(SIGIL_TEMPLATE_IDS.length - 1, Math.floor(rng() * SIGIL_TEMPLATE_IDS.length))]!;
  }
  return {
    uid: createSigilUid(nowMs, rng),
    templateId,
    tier,
    obtainedAt: nowMs,
    isNew: opts.isNew ?? true,
  };
}

/** 新档初始赠送的 3 颗三学派 I 阶星纹铭石，方便首次打开圣印星盘即刻拼装体验。 */
export function createStarterSigils(nowMs = Date.now(), rng: () => number = nextRandom): OwnedSigilStone[] {
  return [
    createSigilStone({ templateId: 'crimson_wrath', tier: 1, nowMs, rng, isNew: false }),
    createSigilStone({ templateId: 'bastion_hp', tier: 1, nowMs: nowMs + 1, rng, isNew: false }),
    createSigilStone({ templateId: 'astral_bounce', tier: 1, nowMs: nowMs + 2, rng, isNew: false }),
  ];
}

export function sigilDisplayName(sigil: Pick<OwnedSigilStone, 'templateId' | 'tier'>): string {
  const tpl = SIGIL_TEMPLATES[sigil.templateId];
  return `${tpl.name} ${SIGIL_TIER_ROMAN[sigil.tier]}阶`;
}

export function sigilStatText(sigil: Pick<OwnedSigilStone, 'templateId' | 'tier'>, mul = 1): string {
  const tpl = SIGIL_TEMPLATES[sigil.templateId];
  return tpl.format(tpl.values[sigil.tier - 1] * mul);
}

export type SlottedSigilEntry = {
  slotIdx: number;
  sigil: OwnedSigilStone;
  tpl: SigilTemplateDef;
  school: AstrolabeSchoolId;
};

export type AstrolabeAdjacentLink = {
  a: number;
  b: number;
  school: AstrolabeSchoolId;
};

export type AstrolabeTriadArc = {
  slots: readonly number[];
  school: AstrolabeSchoolId;
  isFullSix: boolean;
};

export type AstrolabeDiagonalChord = {
  a: number;
  b: number;
  def: DiagonalChordDef;
  duplicate: boolean;
};

export type AstrolabeEvaluation = {
  core: CrestCoreDef | null;
  topSlot: number;
  unlockedSlots: number;
  slotted: readonly (SlottedSigilEntry | null)[];
  adjacentLinks: readonly AstrolabeAdjacentLink[];
  triadArcs: readonly AstrolabeTriadArc[];
  allSameSchool: boolean;
  coreMul: number;
  coreMulLabel: string;
  diagonalChords: readonly AstrolabeDiagonalChord[];
  mountSchools: readonly AstrolabeSchoolId[];
  pointerMatched: boolean;
  matchedMountSchool: AstrolabeSchoolId | null;
  topEntry: SlottedSigilEntry | null;
  score: number;
};

export function evaluateHeroAstrolabe(
  loadout: HeroAstrolabeLoadout | null | undefined,
  sigils: readonly OwnedSigilStone[],
  unlockedSlots = ASTROLABE_INITIAL_UNLOCKED_SLOTS,
  mountLineages?: readonly MountBaseLineage[],
): AstrolabeEvaluation {
  const safeSlots = Math.max(
    ASTROLABE_INITIAL_UNLOCKED_SLOTS,
    Math.min(ASTROLABE_SLOT_COUNT, Math.floor(unlockedSlots)),
  );
  const byUid = new Map<string, OwnedSigilStone>(sigils.map((s) => [s.uid, s]));
  const core = loadout?.coreId && isCrestCoreId(loadout.coreId) ? CREST_CORES[loadout.coreId] : null;
  const wheelStep = loadout?.wheelStep ?? 0;
  const topSlot = slotAtTopPointer(wheelStep);

  const slotted: (SlottedSigilEntry | null)[] = Array.from({ length: ASTROLABE_SLOT_COUNT }, (_, idx) => {
    if (idx >= safeSlots) {
      return null;
    }
    const uid = loadout?.sockets?.[idx] ?? null;
    if (!uid) {
      return null;
    }
    const sg = byUid.get(uid);
    if (!sg) {
      return null;
    }
    const tpl = SIGIL_TEMPLATES[sg.templateId];
    return { slotIdx: idx, sigil: sg, tpl, school: tpl.school };
  });

  // 1) 相邻同色光弧
  const adjacentLinks: AstrolabeAdjacentLink[] = [];
  for (let i = 0; i < ASTROLABE_SLOT_COUNT; i += 1) {
    const j = (i + 1) % ASTROLABE_SLOT_COUNT;
    const a = slotted[i];
    const b = slotted[j];
    if (a && b && a.school === b.school) {
      adjacentLinks.push({ a: i, b: j, school: a.school });
    }
  }

  // 2) 三连同色圣阵（或全 6 孔同色「纯印六星大阵」）
  const triadArcs: AstrolabeTriadArc[] = [];
  const filledCount = slotted.filter(Boolean).length;
  const allSameSchool =
    filledCount === ASTROLABE_SLOT_COUNT &&
    slotted.every((s) => s !== null && s.school === slotted[0]!.school);
  const seenTriadSchools = new Set<AstrolabeSchoolId>();
  if (allSameSchool) {
    const sc = slotted[0]!.school;
    triadArcs.push({ slots: [0, 1, 2, 3, 4, 5], school: sc, isFullSix: true });
    seenTriadSchools.add(sc);
  } else {
    for (let start = 0; start < ASTROLABE_SLOT_COUNT; start += 1) {
      const s0 = slotted[start];
      const s1 = slotted[(start + 1) % ASTROLABE_SLOT_COUNT];
      const s2 = slotted[(start + 2) % ASTROLABE_SLOT_COUNT];
      if (s0 && s1 && s2 && s0.school === s1.school && s1.school === s2.school) {
        if (!seenTriadSchools.has(s0.school)) {
          seenTriadSchools.add(s0.school);
          triadArcs.push({
            slots: [start, (start + 1) % ASTROLABE_SLOT_COUNT, (start + 2) % ASTROLABE_SLOT_COUNT],
            school: s0.school,
            isFullSix: false,
          });
        }
      }
    }
  }

  let coreMul = 1;
  let coreMulLabel = '未成圣阵';
  if (core) {
    if (allSameSchool) {
      coreMul = 1.35;
      coreMulLabel = '纯印六星大阵 ×1.35';
    } else if (triadArcs.length > 0) {
      const matchCore = triadArcs.some((t) => t.school === core.school);
      coreMul = matchCore ? 1.3 : 1.25;
      coreMulLabel = matchCore ? '本源三连圣阵 ×1.30' : '三连圣阵 ×1.25';
    }
  }

  // 3) 对角异色星弦（0↔3, 1↔4, 2↔5）
  const diagonalChords: AstrolabeDiagonalChord[] = [];
  const activeChordIds = new Set<DiagonalChordId>();
  const pairToChord: Record<string, DiagonalChordId> = {
    'bastion+crimson': 'crimson_bastion',
    'astral+crimson': 'crimson_astral',
    'astral+bastion': 'bastion_astral',
  };
  for (let i = 0; i < 3; i += 1) {
    const j = i + 3;
    const a = slotted[i];
    const b = slotted[j];
    if (a && b && a.school !== b.school) {
      const pairKey = [a.school, b.school].sort().join('+');
      const chordId = pairToChord[pairKey];
      if (chordId) {
        const duplicate = activeChordIds.has(chordId);
        activeChordIds.add(chordId);
        diagonalChords.push({ a: i, b: j, def: DIAGONAL_CHORD_DEFS[chordId], duplicate });
      }
    }
  }

  // 4) 12 点钟「坐骑血统指针」校验（异变双亲神兽可匹配双亲任一学派！）
  const mountSchools = astrolabeSchoolsForMountLineages(mountLineages);
  const topEntry = slotted[topSlot] ?? null;
  const pointerMatched = Boolean(topEntry && mountSchools.includes(topEntry.school));
  const matchedMountSchool = pointerMatched && topEntry ? topEntry.school : null;

  const sigilPts = slotted.reduce((sum, s) => sum + (s ? s.sigil.tier * 28 : 0), 0);
  const score =
    (core ? 120 : 0) +
    sigilPts +
    adjacentLinks.length * 18 +
    triadArcs.length * 55 +
    (allSameSchool ? 35 : 0) +
    diagonalChords.filter((c) => !c.duplicate).length * 42 +
    (pointerMatched ? 48 : 0);

  return {
    core,
    topSlot,
    unlockedSlots: safeSlots,
    slotted,
    adjacentLinks,
    triadArcs,
    allSameSchool,
    coreMul,
    coreMulLabel,
    diagonalChords,
    mountSchools,
    pointerMatched,
    matchedMountSchool,
    topEntry,
    score,
  };
}

function applySigilStat(mods: GearCombatModifiers, key: SigilStatKey, value: number): void {
  switch (key) {
    case 'startUlt':
      mods.startUlt += value;
      break;
    case 'spearDmgPct':
      mods.spearDmgPct += value;
      break;
    case 'fullGallopDmgPct':
      mods.fullGallopDmgPct += value;
      break;
    case 'maxHpFlat':
      mods.maxHpFlat += value;
      break;
    case 'kbResistPct':
      mods.kbResistPct += value;
      break;
    case 'ccResistPct':
      mods.ccResistPct += value;
      break;
    case 'wallBounceSpeed':
      mods.wallBounceSpeed += value;
      break;
    case 'fineTuneBonus':
      mods.fineTuneBonus += value;
      break;
    case 'spearCdFlat':
      mods.spearCdDelta -= value;
      break;
  }
}

export function applyCrestCoreToMods(
  mods: GearCombatModifiers,
  coreId: CrestCoreId,
  coreMul = 1,
): void {
  switch (coreId) {
    case 'crest_warlord':
      mods.startUlt += 20 * coreMul;
      mods.wrathUltOnHit += 6 * coreMul;
      break;
    case 'crest_chalice':
      mods.killHealHp += 36 * coreMul;
      mods.killShieldHp += 28 * coreMul;
      break;
    case 'crest_aegis':
      mods.aegisShieldHp += 56 * coreMul;
      mods.aegisPushRadius = Math.max(mods.aegisPushRadius, 3.4 + (coreMul - 1) * 1.4);
      break;
    case 'crest_resonance':
      mods.ultCdRefundSec += 1.8 * coreMul;
      mods.postUltDmgPct += 0.14 * coreMul;
      break;
    case 'crest_echo':
      mods.missCdRefundRatio = Math.max(mods.missCdRefundRatio, Math.min(0.48, 0.34 * coreMul));
      mods.missFollowDmgPct += 0.14 * coreMul;
      break;
  }
}

/**
 * 将圣印星盘编译为战斗修正快照（见习草场 arenaIndex <= 0 对铭石与共鸣施加 0.75× 缓和保护，主徽核完整保留）。
 */
export function compileAstrolabeModifiers(
  evalRes: AstrolabeEvaluation,
  arenaIndex = 2,
): GearCombatModifiers {
  const mods: GearCombatModifiers = { ...EMPTY_GEAR_MODS };
  const subScale = arenaIndex <= 0 ? 0.75 : 1;

  // 1) 中央圣徽核机制（受三连圣阵/六星大阵放大）
  if (evalRes.core) {
    const effMul = 1 + (evalRes.coreMul - 1) * subScale;
    applyCrestCoreToMods(mods, evalRes.core.id, effMul);
  }

  // 2) 外圈 6 孔星纹铭石（对齐 12 点钟坐骑指针的那颗享 ×1.5！）
  for (const entry of evalRes.slotted) {
    if (!entry) continue;
    const baseVal = entry.tpl.values[entry.sigil.tier - 1];
    const ptrMul = evalRes.pointerMatched && entry.slotIdx === evalRes.topSlot ? 1.5 : 1;
    applySigilStat(mods, entry.tpl.statKey, baseVal * ptrMul * subScale);
  }

  // 3) 相邻同色光弧（最多取前 4 条贡献以保持上限稳定）
  for (const lk of evalRes.adjacentLinks.slice(0, 4)) {
    if (lk.school === 'crimson') {
      mods.spearDmgPct += 0.02 * subScale;
    } else if (lk.school === 'bastion') {
      mods.maxHpFlat += 6 * subScale;
    } else if (lk.school === 'astral') {
      mods.wallBounceSpeed += 0.15 * subScale;
    }
  }

  // 4) 对角异色星弦（同组合至多生效 1 次）
  for (const ch of evalRes.diagonalChords) {
    if (ch.duplicate) continue;
    switch (ch.def.id) {
      case 'crimson_bastion':
        mods.maxHpFlat += 18 * subScale;
        mods.wrathUltOnHit += 2 * subScale;
        mods.aegisShieldHp += 14 * subScale;
        break;
      case 'crimson_astral':
        mods.startUlt += 5 * subScale;
        mods.spearDmgPct += 0.04 * subScale;
        mods.postUltDmgPct += 0.07 * subScale;
        break;
      case 'bastion_astral':
        mods.maxHpFlat += 16 * subScale;
        mods.kbResistPct += 0.08 * subScale;
        mods.ccResistPct += 0.08 * subScale;
        mods.ultCdRefundSec += 0.4 * subScale;
        break;
    }
  }

  // 5) 12 点钟坐骑血统指针 · 三柱共振
  if (evalRes.pointerMatched && evalRes.matchedMountSchool) {
    switch (evalRes.matchedMountSchool) {
      case 'crimson':
        mods.fullGallopDmgPct += 0.05 * subScale;
        mods.startUlt += 4 * subScale;
        break;
      case 'bastion':
        mods.maxHpFlat += 14 * subScale;
        mods.kbResistPct += 0.06 * subScale;
        break;
      case 'astral':
        mods.wallBounceSpeed += 0.35 * subScale;
        mods.fineTuneBonus += 0.05 * subScale;
        mods.ultCdRefundSec += 0.3 * subScale;
        break;
    }
  }

  return clampGearCombatModifiers(mods);
}

export function clampGearCombatModifiers(mods: GearCombatModifiers): GearCombatModifiers {
  mods.kbResistPct = Math.min(0.55, Math.max(0, mods.kbResistPct));
  mods.ccResistPct = Math.min(0.42, Math.max(0, mods.ccResistPct));
  mods.breakerPenRatio = Math.min(0.55, Math.max(0, mods.breakerPenRatio));
  mods.missCdRefundRatio = Math.min(0.52, Math.max(0, mods.missCdRefundRatio));
  mods.startUlt = Math.min(48, Math.max(0, Math.round(mods.startUlt)));
  mods.maxHpFlat = Math.min(84, Math.max(0, Math.round(mods.maxHpFlat)));
  return mods;
}

export function mergeGearCombatModifiers(
  a: GearCombatModifiers,
  b: GearCombatModifiers,
): GearCombatModifiers {
  return clampGearCombatModifiers({
    fullGallopDmgPct: a.fullGallopDmgPct + b.fullGallopDmgPct,
    joustPowerBonus: a.joustPowerBonus + b.joustPowerBonus,
    spearDmgPct: a.spearDmgPct + b.spearDmgPct,
    spearCdDelta: a.spearCdDelta + b.spearCdDelta,
    fineTuneUltGain: a.fineTuneUltGain + b.fineTuneUltGain,
    reboundCritSec: Math.max(a.reboundCritSec, b.reboundCritSec),
    reboundCritDmgPct: a.reboundCritDmgPct + b.reboundCritDmgPct,
    breakerDmgPct: a.breakerDmgPct + b.breakerDmgPct,
    breakerPenRatio: Math.max(a.breakerPenRatio, b.breakerPenRatio),
    wallBounceSpeed: a.wallBounceSpeed + b.wallBounceSpeed,
    fineTuneBonus: a.fineTuneBonus + b.fineTuneBonus,
    turnRatePct: a.turnRatePct + b.turnRatePct,
    floorSpeedBonus: a.floorSpeedBonus + b.floorSpeedBonus,
    kbResistPct: a.kbResistPct + b.kbResistPct,
    ccResistPct: a.ccResistPct + b.ccResistPct,
    accelScale: a.accelScale * b.accelScale,
    haunchRateBonus: a.haunchRateBonus + b.haunchRateBonus,
    haunchLaunchBurst: a.haunchLaunchBurst + b.haunchLaunchBurst,
    startUlt: a.startUlt + b.startUlt,
    wrathUltOnHit: a.wrathUltOnHit + b.wrathUltOnHit,
    killHealHp: a.killHealHp + b.killHealHp,
    killShieldHp: a.killShieldHp + b.killShieldHp,
    aegisShieldHp: a.aegisShieldHp + b.aegisShieldHp,
    aegisPushRadius: Math.max(a.aegisPushRadius, b.aegisPushRadius),
    ultCdRefundSec: a.ultCdRefundSec + b.ultCdRefundSec,
    postUltDmgPct: a.postUltDmgPct + b.postUltDmgPct,
    missCdRefundRatio: Math.max(a.missCdRefundRatio, b.missCdRefundRatio),
    missFollowDmgPct: a.missFollowDmgPct + b.missFollowDmgPct,
    maxHpFlat: a.maxHpFlat + b.maxHpFlat,
  });
}

export type CondensableSigilGroup = {
  templateId: SigilTemplateId;
  tier: 1 | 2;
  items: readonly OwnedSigilStone[];
};

/** 查找所有可进行「三合一凝练升阶（I→II / II→III）」的同款同阶铭石组。 */
export function findCondensableSigilGroups(
  sigils: readonly OwnedSigilStone[],
): CondensableSigilGroup[] {
  const buckets = new Map<string, OwnedSigilStone[]>();
  for (const s of sigils) {
    if (s.tier >= 3) continue;
    const key = `${s.templateId}:${s.tier}`;
    const list = buckets.get(key) ?? [];
    list.push(s);
    buckets.set(key, list);
  }
  const groups: CondensableSigilGroup[] = [];
  for (const list of buckets.values()) {
    if (list.length >= 3) {
      groups.push({
        templateId: list[0]!.templateId,
        tier: list[0]!.tier as 1 | 2,
        items: list,
      });
    }
  }
  groups.sort((a, b) => b.tier - a.tier || a.templateId.localeCompare(b.templateId));
  return groups;
}

const HERO_BOT_CREST_PREFS: Readonly<Record<HeroId, CrestCoreId>> = {
  hook: 'crest_warlord',
  ring: 'crest_resonance',
  nail: 'crest_aegis',
  chain: 'crest_chalice',
  arc: 'crest_chalice',
  well: 'crest_resonance',
  mirror: 'crest_aegis',
  quake: 'crest_warlord',
  gale: 'crest_chalice',
  prism: 'crest_echo',
};

/** 黄金及以上段位为 AI 骑士激活契合圣徽核（与段位相称的星盘强度，守住竞技平衡）。 */
export function botCrestCoreForArena(hero: HeroId, arenaIndex: number): CrestCoreId | null {
  if (arenaIndex < 3) {
    return null;
  }
  return HERO_BOT_CREST_PREFS[hero] ?? 'crest_warlord';
}

export function compileBotAstrolabeModifiers(hero: HeroId, arenaIndex: number): GearCombatModifiers {
  const coreId = botCrestCoreForArena(hero, arenaIndex);
  if (!coreId) {
    return { ...EMPTY_GEAR_MODS };
  }
  const mods: GearCombatModifiers = { ...EMPTY_GEAR_MODS };
  const coreMul = arenaIndex >= 5 ? 1.25 : arenaIndex >= 4 ? 1.12 : 1;
  applyCrestCoreToMods(mods, coreId, coreMul);
  return clampGearCombatModifiers(mods);
}

export function sanitizeOwnedSigilStone(raw: unknown): OwnedSigilStone | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.uid !== 'string' ||
    !obj.uid ||
    !isSigilTemplateId(obj.templateId) ||
    !isSigilTier(obj.tier)
  ) {
    return null;
  }
  return {
    uid: obj.uid,
    templateId: obj.templateId,
    tier: obj.tier,
    obtainedAt:
      typeof obj.obtainedAt === 'number' && Number.isFinite(obj.obtainedAt) ? obj.obtainedAt : 0,
    isNew: Boolean(obj.isNew),
  };
}

export function sanitizeHeroAstrolabeLoadout(
  raw: unknown,
  unlockedCores: ReadonlySet<CrestCoreId>,
  sigilUids: ReadonlySet<string>,
  unlockedSlots: number,
): HeroAstrolabeLoadout | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const coreId =
    isCrestCoreId(obj.coreId) && unlockedCores.has(obj.coreId) ? obj.coreId : null;
  const rawSockets = Array.isArray(obj.sockets) ? obj.sockets : [];
  const usedInHero = new Set<string>();
  const sockets: (string | null)[] = Array.from({ length: ASTROLABE_SLOT_COUNT }, (_, idx) => {
    if (idx >= unlockedSlots) return null;
    const val = rawSockets[idx];
    if (typeof val === 'string' && sigilUids.has(val) && !usedInHero.has(val)) {
      usedInHero.add(val);
      return val;
    }
    return null;
  });
  const wheelStep =
    typeof obj.wheelStep === 'number' && Number.isFinite(obj.wheelStep)
      ? Math.trunc(obj.wheelStep)
      : 0;
  if (!coreId && sockets.every((s) => s === null) && wheelStep === 0) {
    return null;
  }
  return { coreId, sockets, wheelStep };
}
