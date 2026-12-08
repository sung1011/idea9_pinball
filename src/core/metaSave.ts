import { HERO_IDS, isHeroId, type HeroId } from '../heroes/heroIds';
import { isMatchModeId, isPveMode, type MatchModeId } from './matchMode';
import {
  CAMPAIGN_CHAPTERS,
  campaignChapterById,
  type CampaignChapterId,
  type PveGrade,
} from './pveTypes';
import {
  ARENA_TIERS,
  CHEST_BONUS_TITLES,
  CROWN_CHEST_TARGET,
  TROPHY_MILESTONES,
  arenaForTrophies,
  computeMatchTrophyDelta,
  milestoneById,
  milestoneForTech,
  type ArenaTier,
  type LobbyModeChoice,
  type TrophyDeltaResult,
  type TrophyMilestone,
} from './rankSystem';
import {
  EMPTY_COMBAT_TECHS,
  HOOK_TECH_IDS,
  isHookTechId,
  type CombatTechSnapshot,
  type HookTechId,
} from './techIds';
import { TECH_SAVE_KEY, type TechStorage } from './techSave';

export const META_SAVE_KEY = 'ks.metaSave';
export const META_SAVE_VERSION = 4;

const LEGACY_CLAIMED_HERO_MAP: Readonly<Record<string, HeroId>> = {
  m_0_hook: 'hook',
  m_120_ring: 'ring',
  m_240_chain: 'chain',
  m_350_nail: 'nail',
  m_550_arc: 'arc',
  m_750_well: 'well',
  m_900_mirror: 'mirror',
};

export type PveChapterRecord = {
  clears: number;
  bestGrade: PveGrade | '';
  bestTimeSec: number;
  urgentClears: number;
  newlyUnlockedHero?: HeroId;
};

export type MatchHistoryItem = {
  matchId: string;
  mode: MatchModeId;
  hero: HeroId;
  outcome: 'win' | 'loss' | 'draw';
  delta: number;
  trophiesAfter: number;
  scoreText: string;
  at: number;
};

export type MetaState = {
  version: number;
  trophies: number;
  bestTrophies: number;
  winStreak: number;
  bestStreak: number;
  wins: number;
  losses: number;
  draws: number;
  unlockedHeroes: readonly HeroId[];
  claimedIds: readonly string[];
  disabledTechs: readonly HookTechId[];
  crownProgress: number;
  chestsOpened: number;
  doubleVoucherCount: number;
  titles: readonly string[];
  equippedTitle: string;
  preferredMode: LobbyModeChoice;
  history: readonly MatchHistoryItem[];
  lastSettledMatchId: string;
  pveRecords: Readonly<Record<string, PveChapterRecord>>;
  tutorialCompleted: boolean;
};

export type MetaActionResult = {
  ok: boolean;
  message: string;
};

export type RecordMatchInput = {
  matchId: string;
  mode: MatchModeId;
  hero: HeroId;
  winner: import('./teamMeta').TeamId | 'draw' | null;
  playerTeam: import('./teamMeta').TeamId;
  placement?: number;
  practice: boolean;
  scoreText: string;
};

export type RecordPveInput = {
  matchId: string;
  chapterId: CampaignChapterId;
  cleared: boolean;
  grade: PveGrade;
  elapsedSec: number;
  urgentCompleted: boolean;
};

export type MetaMatchSettlement = {
  settled: boolean;
  duplicate: boolean;
  practice: boolean;
  outcome: 'win' | 'loss' | 'draw';
  trophy: TrophyDeltaResult;
  crownEarned: number;
  crownProgress: number;
  chestReady: boolean;
  newlyClaimable: number;
  note: string;
};

export type OpenChestResult = {
  ok: boolean;
  message: string;
  voucherGranted: number;
  bonusTitle?: string;
};

export type MetaStore = {
  getState: () => MetaState;
  status: () => { writable: boolean; message: string };
  subscribe: (listener: () => void) => () => void;
  currentArena: () => ArenaTier;
  isHeroUnlocked: (hero: HeroId) => boolean;
  unlockedHeroes: () => HeroId[];
  isTechUnlocked: (techId: HookTechId) => boolean;
  isTechEnabled: (techId: HookTechId) => boolean;
  isMilestoneReached: (id: string) => boolean;
  isMilestoneClaimed: (id: string) => boolean;
  claimableMilestones: () => TrophyMilestone[];
  claimMilestone: (id: string) => MetaActionResult;
  claimAllMilestones: () => { ok: boolean; count: number; items: TrophyMilestone[] };
  toggleTech: (techId: HookTechId) => MetaActionResult;
  combatTechSnapshot: () => CombatTechSnapshot;
  setPreferredMode: (mode: LobbyModeChoice) => void;
  equipTitle: (title: string) => MetaActionResult;
  openCrownChest: () => OpenChestResult;
  recordMatch: (input: RecordMatchInput) => MetaMatchSettlement;
  recordPveRun: (input: RecordPveInput) => PveChapterRecord;
  completeTutorial: () => MetaActionResult;
  gmAdjustTrophies: (delta: number) => MetaActionResult;
  gmUnlockAllHeroes: () => MetaActionResult;
  gmUnlockAll: () => MetaActionResult;
  resetToNewSave: () => MetaActionResult;
};

type RawMetaSave = {
  version?: unknown;
  trophies?: unknown;
  bestTrophies?: unknown;
  winStreak?: unknown;
  bestStreak?: unknown;
  wins?: unknown;
  losses?: unknown;
  draws?: unknown;
  unlockedHeroes?: unknown;
  claimedIds?: unknown;
  disabledTechs?: unknown;
  crownProgress?: unknown;
  chestsOpened?: unknown;
  doubleVoucherCount?: unknown;
  titles?: unknown;
  equippedTitle?: unknown;
  preferredMode?: unknown;
  history?: unknown;
  lastSettledMatchId?: unknown;
  pveRecords?: unknown;
  tutorialCompleted?: unknown;
};

function defaultMetaState(): MetaState {
  return {
    version: META_SAVE_VERSION,
    trophies: 0,
    bestTrophies: 0,
    winStreak: 0,
    bestStreak: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    unlockedHeroes: ['hook'],
    claimedIds: ['m_0_title'],
    disabledTechs: [],
    crownProgress: 0,
    chestsOpened: 0,
    doubleVoucherCount: 0,
    titles: ['见习骑士'],
    equippedTitle: '见习骑士',
    preferredMode: 'eightKill',
    history: [],
    lastSettledMatchId: '',
    pveRecords: {},
    tutorialCompleted: false,
  };
}

function browserMetaStorage(): TechStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function memoryMetaStorage(initial: Record<string, string> = {}): TechStorage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

function nonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function parsePveRecords(raw: unknown): Record<string, PveChapterRecord> {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const out: Record<string, PveChapterRecord> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== 'object') {
      continue;
    }
    const r = val as Record<string, unknown>;
    const g = r.bestGrade;
    const bestGrade: PveGrade | '' = g === 'S' || g === 'A' || g === 'B' || g === 'F' ? g : '';
    out[key] = {
      clears: nonNegInt(r.clears, 0),
      bestGrade,
      bestTimeSec: nonNegInt(r.bestTimeSec, 0),
      urgentClears: nonNegInt(r.urgentClears, 0),
    };
  }
  return out;
}

function parseModeChoice(v: unknown): LobbyModeChoice {
  if (v === 'random') {
    return 'random';
  }
  return typeof v === 'string' && isMatchModeId(v) ? v : 'eightKill';
}

function parseHistory(raw: unknown): MatchHistoryItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const list: MatchHistoryItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const row = item as Record<string, unknown>;
    const mode = typeof row.mode === 'string' && isMatchModeId(row.mode) ? row.mode : 'eightKill';
    const hero = typeof row.hero === 'string' && isHeroId(row.hero) ? row.hero : 'hook';
    const outcome = row.outcome === 'win' || row.outcome === 'loss' || row.outcome === 'draw' ? row.outcome : 'loss';
    list.push({
      matchId: typeof row.matchId === 'string' ? row.matchId : '',
      mode,
      hero,
      outcome,
      delta: typeof row.delta === 'number' && Number.isFinite(row.delta) ? Math.round(row.delta) : 0,
      trophiesAfter: nonNegInt(row.trophiesAfter, 0),
      scoreText: typeof row.scoreText === 'string' ? row.scoreText : '',
      at: nonNegInt(row.at, 0),
    });
  }
  return list.slice(0, 10);
}

function sanitizeMetaState(raw: RawMetaSave): MetaState {
  const trophies = nonNegInt(raw.trophies, 0);
  const bestTrophies = Math.max(trophies, nonNegInt(raw.bestTrophies, trophies));
  const wins = nonNegInt(raw.wins, 0);
  const losses = nonNegInt(raw.losses, 0);
  const draws = nonNegInt(raw.draws, 0);
  const pveRecords = parsePveRecords(raw.pveRecords);

  const unlockedHeroSet = new Set<HeroId>(['hook']);
  if (Array.isArray(raw.unlockedHeroes)) {
    for (const h of raw.unlockedHeroes) {
      if (typeof h === 'string' && isHeroId(h)) {
        unlockedHeroSet.add(h);
      }
    }
  }

  const claimedSet = new Set<string>(['m_0_title']);
  if (Array.isArray(raw.claimedIds)) {
    for (const id of raw.claimedIds) {
      if (typeof id !== 'string') {
        continue;
      }
      if (milestoneById(id)) {
        claimedSet.add(id);
      }
      const legacyHero = LEGACY_CLAIMED_HERO_MAP[id];
      if (legacyHero) {
        unlockedHeroSet.add(legacyHero);
      }
    }
  }

  for (const ch of CAMPAIGN_CHAPTERS) {
    if ((pveRecords[ch.id]?.clears ?? 0) > 0) {
      unlockedHeroSet.add(ch.hero);
    }
  }

  const disabledSet = new Set<HookTechId>();
  if (Array.isArray(raw.disabledTechs)) {
    for (const id of raw.disabledTechs) {
      if (typeof id === 'string' && isHookTechId(id)) {
        disabledSet.add(id);
      }
    }
  }
  const titleSet = new Set<string>(['见习骑士']);
  if (Array.isArray(raw.titles)) {
    for (const t of raw.titles) {
      if (typeof t === 'string' && t.trim()) {
        titleSet.add(t.trim());
      }
    }
  }
  for (const id of claimedSet) {
    const m = milestoneById(id);
    if (m?.kind === 'title' && m.knightTitle) {
      titleSet.add(m.knightTitle);
    }
  }
  const titles = [...titleSet];
  const equippedRaw = typeof raw.equippedTitle === 'string' ? raw.equippedTitle.trim() : '';
  const equippedTitle = titles.includes(equippedRaw) ? equippedRaw : titles[0];

  const history = parseHistory(raw.history);
  const hasPlayedBefore =
    trophies > 0 ||
    bestTrophies > 0 ||
    wins + losses + draws > 0 ||
    history.length > 0 ||
    Object.keys(pveRecords).length > 0 ||
    unlockedHeroSet.size > 1;
  const tutorialCompleted =
    typeof raw.tutorialCompleted === 'boolean' ? raw.tutorialCompleted : hasPlayedBefore;

  return {
    version: META_SAVE_VERSION,
    trophies,
    bestTrophies,
    winStreak: nonNegInt(raw.winStreak, 0),
    bestStreak: Math.max(nonNegInt(raw.winStreak, 0), nonNegInt(raw.bestStreak, 0)),
    wins,
    losses,
    draws,
    unlockedHeroes: HERO_IDS.filter((h) => unlockedHeroSet.has(h)),
    claimedIds: [...claimedSet],
    disabledTechs: [...disabledSet],
    crownProgress: nonNegInt(raw.crownProgress, 0),
    chestsOpened: nonNegInt(raw.chestsOpened, 0),
    doubleVoucherCount: nonNegInt(raw.doubleVoucherCount, 0),
    titles,
    equippedTitle,
    preferredMode: parseModeChoice(raw.preferredMode),
    history,
    lastSettledMatchId: typeof raw.lastSettledMatchId === 'string' ? raw.lastSettledMatchId : '',
    pveRecords,
    tutorialCompleted,
  };
}

/** 若老玩家只有旧版 ks.techSave 且曾解锁额外英雄或强化，无损迁移为段位存档。 */
function migrateFromLegacyTechSave(storage: TechStorage | null): MetaState | null {
  if (!storage) {
    return null;
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(TECH_SAVE_KEY);
  } catch {
    return null;
  }
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as { unlockedHeroes?: unknown; litTechs?: unknown };
    const unlockedSet = new Set<HeroId>();
    const claimed = new Set<string>(['m_0_title']);
    let minTrophies = 0;
    if (Array.isArray(parsed.unlockedHeroes)) {
      for (const h of parsed.unlockedHeroes) {
        if (typeof h === 'string' && isHeroId(h)) {
          unlockedSet.add(h);
        }
      }
    }
    if (Array.isArray(parsed.litTechs)) {
      for (const t of parsed.litTechs) {
        if (typeof t === 'string' && isHookTechId(t)) {
          const m = milestoneForTech(t);
          if (m) {
            claimed.add(m.id);
            minTrophies = Math.max(minTrophies, m.trophies);
          }
        }
      }
    }
    const hasExtraHero = [...unlockedSet].some((h) => h !== 'hook');
    if (minTrophies === 0 && claimed.size <= 1 && !hasExtraHero) {
      return null;
    }
    unlockedSet.add('hook');
    const base = defaultMetaState();
    return {
      ...base,
      trophies: minTrophies,
      bestTrophies: minTrophies,
      unlockedHeroes: HERO_IDS.filter((h) => unlockedSet.has(h)),
      claimedIds: [...claimed],
      tutorialCompleted: true,
    };
  } catch {
    return null;
  }
}

export function createMetaStore(storage: TechStorage | null = browserMetaStorage()): MetaStore {
  let writable = storage !== null;
  let statusMessage = storage ? '' : '本机存储不可用，段位进度仅本会话生效。';
  let state = defaultMetaState();
  const listeners = new Set<() => void>();

  const emit = (): void => {
    for (const listener of listeners) {
      listener();
    }
  };

  const persist = (next: MetaState): boolean => {
    if (!storage) {
      state = next;
      writable = false;
      emit();
      return true;
    }
    try {
      storage.setItem(META_SAVE_KEY, JSON.stringify(next));
      state = next;
      writable = true;
      statusMessage = '';
      emit();
      return true;
    } catch {
      writable = false;
      statusMessage = '本机存储写入失败，进度无法保存。';
      return false;
    }
  };

  if (storage) {
    let raw: string | null = null;
    try {
      raw = storage.getItem(META_SAVE_KEY);
    } catch {
      writable = false;
      statusMessage = '本机存储读取失败，段位进度以新档运行。';
    }
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as RawMetaSave;
        if (parsed && typeof parsed === 'object') {
          state = sanitizeMetaState(parsed);
        }
      } catch {
        state = defaultMetaState();
      }
    } else {
      const migrated = migrateFromLegacyTechSave(storage);
      if (migrated) {
        state = migrated;
        persist(state);
      }
    }
  }

  const isMilestoneReached = (id: string): boolean => {
    const m = milestoneById(id);
    return !!m && state.bestTrophies >= m.trophies;
  };

  const isMilestoneClaimed = (id: string): boolean => state.claimedIds.includes(id);

  const claimableMilestones = (): TrophyMilestone[] =>
    TROPHY_MILESTONES.filter((m) => state.bestTrophies >= m.trophies && !state.claimedIds.includes(m.id));

  const isHeroUnlocked = (hero: HeroId): boolean =>
    hero === 'hook' || state.unlockedHeroes.includes(hero);

  const isTechUnlocked = (techId: HookTechId): boolean => {
    const m = milestoneForTech(techId);
    return m ? state.claimedIds.includes(m.id) : false;
  };

  const isTechEnabled = (techId: HookTechId): boolean =>
    isTechUnlocked(techId) && !state.disabledTechs.includes(techId);

  const combatTechSnapshot = (): CombatTechSnapshot => ({
    ...EMPTY_COMBAT_TECHS,
    pull: isTechEnabled('hookPull'),
    stab: isTechEnabled('hookStab'),
    shove: isTechEnabled('hookShove'),
    brake: isTechEnabled('hookBrake'),
    ringGlow: isTechEnabled('ringGlow'),
    nailArmor: isTechEnabled('nailArmor'),
    chainShield: isTechEnabled('chainShield'),
    arcStep: isTechEnabled('arcStep'),
    wellBlast: isTechEnabled('wellBlast'),
    mirrorReflect: isTechEnabled('mirrorReflect'),
  });

  const unlockedHeroes = (): HeroId[] => HERO_IDS.filter((hero) => isHeroUnlocked(hero));

  return {
    getState: () => state,
    status: () => ({ writable, message: statusMessage }),
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    currentArena: () => arenaForTrophies(state.trophies),
    isHeroUnlocked,
    unlockedHeroes,
    isTechUnlocked,
    isTechEnabled,
    isMilestoneReached,
    isMilestoneClaimed,
    claimableMilestones,
    claimMilestone(id) {
      const m = milestoneById(id);
      if (!m) {
        return { ok: false, message: '未知荣耀节点' };
      }
      if (state.claimedIds.includes(id)) {
        return { ok: false, message: '该节点已领取' };
      }
      if (state.bestTrophies < m.trophies) {
        return { ok: false, message: `需达到 ${m.trophies} 荣耀杯解锁` };
      }
      const nextTitles =
        m.kind === 'title' && m.knightTitle && !state.titles.includes(m.knightTitle)
          ? [...state.titles, m.knightTitle]
          : state.titles;
      const nextEquipped =
        m.kind === 'title' && m.knightTitle ? m.knightTitle : state.equippedTitle;
      const ok = persist({
        ...state,
        claimedIds: [...state.claimedIds, id],
        titles: nextTitles,
        equippedTitle: nextEquipped,
      });
      return ok
        ? { ok: true, message: `已领取「${m.title}」` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    claimAllMilestones() {
      const ready = claimableMilestones();
      if (ready.length === 0) {
        return { ok: false, count: 0, items: [] };
      }
      const claimed = new Set(state.claimedIds);
      const titles = new Set(state.titles);
      let equipped = state.equippedTitle;
      for (const m of ready) {
        claimed.add(m.id);
        if (m.kind === 'title' && m.knightTitle) {
          titles.add(m.knightTitle);
          equipped = m.knightTitle;
        }
      }
      const ok = persist({
        ...state,
        claimedIds: [...claimed],
        titles: [...titles],
        equippedTitle: equipped,
      });
      return { ok, count: ok ? ready.length : 0, items: ok ? ready : [] };
    },
    toggleTech(techId) {
      if (!HOOK_TECH_IDS.includes(techId)) {
        return { ok: false, message: '未知强化项' };
      }
      if (!isTechUnlocked(techId)) {
        const m = milestoneForTech(techId);
        return { ok: false, message: `需达到 ${m?.trophies ?? 0} 荣耀杯并领取解锁` };
      }
      const disabled = state.disabledTechs.includes(techId);
      const nextDisabled = disabled
        ? state.disabledTechs.filter((id) => id !== techId)
        : [...state.disabledTechs, techId];
      const ok = persist({
        ...state,
        disabledTechs: nextDisabled,
      });
      return ok
        ? { ok: true, message: disabled ? '已启用技能强化' : '已暂停该技能强化' }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    combatTechSnapshot,
    setPreferredMode(mode) {
      if (mode === state.preferredMode) {
        return;
      }
      persist({ ...state, preferredMode: mode });
    },
    equipTitle(title) {
      if (!state.titles.includes(title)) {
        return { ok: false, message: '尚未获得该称号' };
      }
      const ok = persist({ ...state, equippedTitle: title });
      return ok ? { ok: true, message: `已佩戴称号「${title}」` } : { ok: false, message: '保存失败' };
    },
    openCrownChest() {
      if (state.crownProgress < CROWN_CHEST_TARGET) {
        return {
          ok: false,
          message: `还需 ${CROWN_CHEST_TARGET - state.crownProgress} 枚皇冠才可开启`,
          voucherGranted: 0,
        };
      }
      const lockedTitle = CHEST_BONUS_TITLES.find((t) => !state.titles.includes(t));
      const nextTitles = lockedTitle ? [...state.titles, lockedTitle] : state.titles;
      const ok = persist({
        ...state,
        crownProgress: state.crownProgress - CROWN_CHEST_TARGET,
        chestsOpened: state.chestsOpened + 1,
        doubleVoucherCount: state.doubleVoucherCount + 1,
        titles: nextTitles,
      });
      if (!ok) {
        return { ok: false, message: statusMessage || '保存失败', voucherGranted: 0 };
      }
      return {
        ok: true,
        message: lockedTitle
          ? `开启皇冠宝箱！获得「双倍奖杯券 ×1」与称号「${lockedTitle}」`
          : '开启皇冠宝箱！获得「双倍奖杯券 ×1」（下场胜局额外 +15 杯）',
        voucherGranted: 1,
        bonusTitle: lockedTitle,
      };
    },
    recordMatch(input) {
      let outcome: 'win' | 'loss' | 'draw' =
        input.winner === input.playerTeam ? 'win' : input.winner === 'draw' || input.winner === null ? 'draw' : 'loss';
      if (input.mode === 'fourTeams' && input.placement !== undefined) {
        outcome = input.placement <= 1 ? 'win' : input.placement === 2 ? 'draw' : 'loss';
      } else if (input.mode === 'bounty8' && input.placement !== undefined) {
        outcome = input.placement <= 3 ? 'win' : input.placement === 4 ? 'draw' : 'loss';
      }
      if (input.practice || isPveMode(input.mode)) {
        const fake = computeMatchTrophyDelta({
          trophies: state.trophies,
          bestTrophies: state.bestTrophies,
          winStreak: state.winStreak,
          outcome: 'draw',
        });
        return {
          settled: false,
          duplicate: false,
          practice: true,
          outcome,
          trophy: { ...fake, delta: 0, baseDelta: 0, after: state.trophies, promoted: false },
          crownEarned: 0,
          crownProgress: state.crownProgress,
          chestReady: state.crownProgress >= CROWN_CHEST_TARGET,
          newlyClaimable: 0,
          note: isPveMode(input.mode) ? '英雄战役不计排位荣耀杯' : '练习模式不结算荣耀杯',
        };
      }
      if (input.matchId && input.matchId === state.lastSettledMatchId) {
        const snap = computeMatchTrophyDelta({
          trophies: state.trophies,
          bestTrophies: state.bestTrophies,
          winStreak: state.winStreak,
          outcome: 'draw',
        });
        return {
          settled: false,
          duplicate: true,
          practice: false,
          outcome,
          trophy: { ...snap, delta: 0, baseDelta: 0, after: state.trophies, promoted: false },
          crownEarned: 0,
          crownProgress: state.crownProgress,
          chestReady: state.crownProgress >= CROWN_CHEST_TARGET,
          newlyClaimable: 0,
          note: '本局荣耀杯已结算',
        };
      }

      const prevClaimable = claimableMilestones().length;
      const trophy = computeMatchTrophyDelta({
        trophies: state.trophies,
        bestTrophies: state.bestTrophies,
        winStreak: state.winStreak,
        outcome,
        hasDoubleVoucher: state.doubleVoucherCount > 0,
      });
      const nextBest = Math.max(state.bestTrophies, trophy.after);
      const crownEarned = outcome === 'win' ? 1 : 0;
      const nextCrown = state.crownProgress + crownEarned;
      const nextVouchers = Math.max(0, state.doubleVoucherCount - (trophy.consumedVoucher ? 1 : 0));
      const historyItem: MatchHistoryItem = {
        matchId: input.matchId,
        mode: input.mode,
        hero: input.hero,
        outcome,
        delta: trophy.delta,
        trophiesAfter: trophy.after,
        scoreText: input.scoreText,
        at: Date.now(),
      };
      const nextState: MetaState = {
        ...state,
        trophies: trophy.after,
        bestTrophies: nextBest,
        winStreak: trophy.nextWinStreak,
        bestStreak: Math.max(state.bestStreak, trophy.nextWinStreak),
        wins: state.wins + (outcome === 'win' ? 1 : 0),
        losses: state.losses + (outcome === 'loss' ? 1 : 0),
        draws: state.draws + (outcome === 'draw' ? 1 : 0),
        crownProgress: nextCrown,
        doubleVoucherCount: nextVouchers,
        history: [historyItem, ...state.history].slice(0, 10),
        lastSettledMatchId: input.matchId,
      };
      const ok = persist(nextState);
      const nextClaimable = claimableMilestones().length;
      const newlyClaimable = Math.max(0, nextClaimable - prevClaimable);

      const parts: string[] = [];
      const sign = trophy.delta > 0 ? `+${trophy.delta}` : `${trophy.delta}`;
      parts.push(`荣耀杯 ${sign}（当前 ${trophy.after}）`);
      if (trophy.streakBonus > 0) {
        parts.push(`连胜 +${trophy.streakBonus}`);
      }
      if (trophy.voucherBonus > 0) {
        parts.push(`双倍券 +${trophy.voucherBonus}`);
      }
      if (trophy.floorProtected) {
        parts.push(`${arenaForTrophies(trophy.floor).shortName}底线保护`);
      }

      return {
        settled: ok,
        duplicate: false,
        practice: false,
        outcome,
        trophy,
        crownEarned,
        crownProgress: nextCrown,
        chestReady: nextCrown >= CROWN_CHEST_TARGET,
        newlyClaimable,
        note: parts.join(' · '),
      };
    },
    recordPveRun(input) {
      const prev = state.pveRecords[input.chapterId] ?? {
        clears: 0,
        bestGrade: '',
        bestTimeSec: 0,
        urgentClears: 0,
      };
      if (!input.cleared || (input.matchId && input.matchId === state.lastSettledMatchId)) {
        return prev;
      }
      const chapter = campaignChapterById(input.chapterId);
      const wasUnlocked = isHeroUnlocked(chapter.hero);
      const unlockedSet = new Set<HeroId>([...state.unlockedHeroes, chapter.hero]);

      const gradeRank = (g: PveGrade | ''): number =>
        g === 'S' ? 4 : g === 'A' ? 3 : g === 'B' ? 2 : g === 'F' ? 1 : 0;
      const bestGrade: PveGrade | '' =
        gradeRank(input.grade) >= gradeRank(prev.bestGrade) ? input.grade : prev.bestGrade;
      const sec = Math.max(1, Math.round(input.elapsedSec));
      const bestTimeSec = prev.bestTimeSec > 0 ? Math.min(prev.bestTimeSec, sec) : sec;
      const nextRec: PveChapterRecord = {
        clears: prev.clears + 1,
        bestGrade,
        bestTimeSec,
        urgentClears: prev.urgentClears + (input.urgentCompleted ? 1 : 0),
        newlyUnlockedHero: wasUnlocked ? undefined : chapter.hero,
      };
      persist({
        ...state,
        unlockedHeroes: HERO_IDS.filter((h) => unlockedSet.has(h)),
        crownProgress: state.crownProgress + 1,
        lastSettledMatchId: input.matchId,
        pveRecords: {
          ...state.pveRecords,
          [input.chapterId]: {
            clears: nextRec.clears,
            bestGrade: nextRec.bestGrade,
            bestTimeSec: nextRec.bestTimeSec,
            urgentClears: nextRec.urgentClears,
          },
        },
      });
      return nextRec;
    },
    completeTutorial() {
      if (state.tutorialCompleted) {
        return { ok: true, message: '新手引导已完成' };
      }
      const ok = persist({
        ...state,
        tutorialCompleted: true,
      });
      return ok
        ? { ok: true, message: '已完成新手实战引导' }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    gmAdjustTrophies(delta) {
      const nextTrophies = Math.max(0, Math.floor(state.trophies + delta));
      const nextBest = Math.max(state.bestTrophies, nextTrophies);
      const ok = persist({
        ...state,
        trophies: nextTrophies,
        bestTrophies: nextBest,
      });
      return ok
        ? { ok: true, message: `荣耀杯调整为 ${nextTrophies}` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    gmUnlockAllHeroes() {
      const nextPveRecords: Record<string, PveChapterRecord> = { ...state.pveRecords };
      for (const ch of CAMPAIGN_CHAPTERS) {
        const prev = nextPveRecords[ch.id];
        if (!prev || prev.clears <= 0) {
          nextPveRecords[ch.id] = {
            clears: 1,
            bestGrade: prev?.bestGrade || 'S',
            bestTimeSec: prev?.bestTimeSec && prev.bestTimeSec > 0 ? prev.bestTimeSec : 90,
            urgentClears: Math.max(1, prev?.urgentClears ?? 0),
          };
        }
      }
      const ok = persist({
        ...state,
        unlockedHeroes: [...HERO_IDS],
        pveRecords: nextPveRecords,
      });
      return ok
        ? { ok: true, message: '已通关PVE，解锁全部 7 位骑士英雄' }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    gmUnlockAll() {
      const maxCups = Math.max(state.trophies, ARENA_TIERS[ARENA_TIERS.length - 1].minTrophies + 50);
      const allIds = TROPHY_MILESTONES.map((m) => m.id);
      const titles = new Set(state.titles);
      for (const m of TROPHY_MILESTONES) {
        if (m.kind === 'title' && m.knightTitle) {
          titles.add(m.knightTitle);
        }
      }
      const ok = persist({
        ...state,
        trophies: maxCups,
        bestTrophies: Math.max(state.bestTrophies, maxCups),
        unlockedHeroes: [...HERO_IDS],
        claimedIds: allIds,
        disabledTechs: [],
        titles: [...titles],
        equippedTitle: '传奇王座',
        tutorialCompleted: true,
      });
      return ok
        ? { ok: true, message: `已满段位（${maxCups} 荣耀杯，全骑士与荣耀大道强化已解锁）` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    resetToNewSave() {
      const fresh = defaultMetaState();
      const ok = persist(fresh);
      return ok ? { ok: true, message: '已重置为见习草场新档' } : { ok: false, message: statusMessage || '保存失败' };
    },
  };
}
