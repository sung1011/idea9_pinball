import { HERO_IDS, heroZh, isHeroId, type HeroId } from '../heroes/heroIds';
import {
  isMatchModeId,
  isPveMode,
  MATCH_MODE_IDS,
  type MatchModeId,
  type PvpMatchModeId,
} from './matchMode';
import {
  CAMPAIGN_CHAPTER_IDS,
  CAMPAIGN_CHAPTERS,
  campaignChapterById,
  canChallengeCampaignChapter,
  prerequisiteChapterFor,
  type CampaignChapterId,
  type CampaignChapterMeta,
  type PveGrade,
} from './pveTypes';
import {
  ARENA_TIERS,
  CHEST_BONUS_TITLES,
  CROWN_CHEST_TARGET,
  PVP_CHOICE_UNLOCK_ORDER,
  TROPHY_MILESTONES,
  arenaForTrophies,
  computeMatchTrophyDelta,
  isPvpUnlockChoice,
  milestoneById,
  milestoneForTech,
  pvpChoiceLabel,
  type ArenaTier,
  type LobbyModeChoice,
  type PvpUnlockChoice,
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
import type { TechStorage } from './techSave';

export const META_SAVE_KEY = 'ks.metaSave';
/** v6 全服流程纪元：初始先过新手引导，全部英雄与全部 PvP 初始锁定；通关 PvE 逐章解锁对应英雄，首通第一章仅先开启「八杀」，后续按序各打 1 局解锁其余 PvP 模式。 */
export const META_SAVE_VERSION = 6;

export type PveChapterRecord = {
  clears: number;
  bestGrade: PveGrade | '';
  bestTimeSec: number;
  urgentClears: number;
};

export type PveRunSettlement = PveChapterRecord & {
  newlyUnlockedHero?: HeroId;
  newlyUnlockedPvp?: boolean;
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

export type NewableLobbyTabId = 'play' | 'campaign' | 'knights';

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
  playedPvpModes: readonly PvpMatchModeId[];
  seenHeroes: readonly HeroId[];
  seenPvpChoices: readonly PvpUnlockChoice[];
  seenChapters: readonly CampaignChapterId[];
  seenLobbyTabs: readonly NewableLobbyTabId[];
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
  newlyUnlockedPvpChoice?: PvpUnlockChoice;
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
  isPvpUnlocked: () => boolean;
  isPvpChoiceUnlocked: (choice: LobbyModeChoice) => boolean;
  isPvpChoiceNew: (choice: LobbyModeChoice) => boolean;
  markPvpChoiceSeen: (choice: LobbyModeChoice) => void;
  unlockedPvpChoices: () => PvpUnlockChoice[];
  pvpChoicePrerequisite: (choice: LobbyModeChoice) => PvpMatchModeId | null;
  isHeroUnlocked: (hero: HeroId) => boolean;
  isHeroNew: (hero: HeroId) => boolean;
  markHeroSeen: (hero: HeroId) => void;
  unlockedHeroes: () => HeroId[];
  isChapterCleared: (chapterId: CampaignChapterId) => boolean;
  chapterPrerequisite: (chapterId: CampaignChapterId) => CampaignChapterMeta | null;
  isChapterUnlocked: (chapterId: CampaignChapterId) => boolean;
  isChapterNew: (chapterId: CampaignChapterId) => boolean;
  markChapterSeen: (chapterId: CampaignChapterId) => void;
  isLobbyTabNew: (tab: NewableLobbyTabId) => boolean;
  markLobbyTabSeen: (tab: NewableLobbyTabId) => void;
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
  recordPveRun: (input: RecordPveInput) => PveRunSettlement;
  completeTutorial: () => MetaActionResult;
  gmAdjustTrophies: (delta: number) => MetaActionResult;
  gmUnlockAllHeroes: () => MetaActionResult;
  gmUnlockAllPvp: () => MetaActionResult;
  gmClearAllCampaigns: () => MetaActionResult;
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
  playedPvpModes?: unknown;
  seenHeroes?: unknown;
  seenPvpChoices?: unknown;
  seenChapters?: unknown;
  seenLobbyTabs?: unknown;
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
    unlockedHeroes: [],
    claimedIds: ['m_0_title'],
    disabledTechs: [],
    crownProgress: 0,
    chestsOpened: 0,
    doubleVoucherCount: 0,
    titles: ['见习骑士'],
    equippedTitle: '见习骑士',
    preferredMode: 'eightKill',
    playedPvpModes: [],
    seenHeroes: [],
    seenPvpChoices: [],
    seenChapters: [],
    seenLobbyTabs: [],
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

function choiceUnlockedWith(
  heroes: readonly HeroId[],
  playedModes: readonly PvpMatchModeId[],
  choice: LobbyModeChoice,
): boolean {
  if (heroes.length === 0 || !isPvpUnlockChoice(choice)) {
    return false;
  }
  const idx = PVP_CHOICE_UNLOCK_ORDER.indexOf(choice);
  if (idx < 0) {
    return false;
  }
  for (let i = 0; i < idx; i += 1) {
    const req = PVP_CHOICE_UNLOCK_ORDER[i];
    if (req === 'random' || !playedModes.includes(req)) {
      return false;
    }
  }
  return true;
}

function sanitizeMetaState(raw: RawMetaSave): MetaState {
  const trophies = nonNegInt(raw.trophies, 0);
  const bestTrophies = Math.max(trophies, nonNegInt(raw.bestTrophies, trophies));
  const wins = nonNegInt(raw.wins, 0);
  const losses = nonNegInt(raw.losses, 0);
  const draws = nonNegInt(raw.draws, 0);
  const pveRecords = parsePveRecords(raw.pveRecords);

  const unlockedHeroSet = new Set<HeroId>();
  if (Array.isArray(raw.unlockedHeroes)) {
    for (const h of raw.unlockedHeroes) {
      if (typeof h === 'string' && isHeroId(h)) {
        unlockedHeroSet.add(h);
      }
    }
  }
  for (const ch of CAMPAIGN_CHAPTERS) {
    if ((pveRecords[ch.id]?.clears ?? 0) > 0) {
      unlockedHeroSet.add(ch.hero);
    }
  }

  const claimedSet = new Set<string>(['m_0_title']);
  if (Array.isArray(raw.claimedIds)) {
    for (const id of raw.claimedIds) {
      if (typeof id !== 'string') {
        continue;
      }
      const m = milestoneById(id);
      if (m) {
        claimedSet.add(id);
      }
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
  const playedSet = new Set<PvpMatchModeId>();
  if (Array.isArray(raw.playedPvpModes)) {
    for (const m of raw.playedPvpModes) {
      if (typeof m === 'string' && isMatchModeId(m)) {
        playedSet.add(m);
      }
    }
  }
  for (const item of history) {
    if (isMatchModeId(item.mode)) {
      playedSet.add(item.mode);
    }
  }
  const playedPvpModes = MATCH_MODE_IDS.filter((m) => playedSet.has(m));
  const unlockedHeroes = HERO_IDS.filter((h) => unlockedHeroSet.has(h));
  const rawPreferred = parseModeChoice(raw.preferredMode);
  const preferredMode: LobbyModeChoice =
    unlockedHeroes.length > 0 && choiceUnlockedWith(unlockedHeroes, playedPvpModes, rawPreferred)
      ? rawPreferred
      : 'eightKill';
  const tutorialCompleted = raw.tutorialCompleted === true;

  const seenHeroSet = new Set<HeroId>();
  if (Array.isArray(raw.seenHeroes)) {
    for (const h of raw.seenHeroes) {
      if (typeof h === 'string' && isHeroId(h) && unlockedHeroSet.has(h)) {
        seenHeroSet.add(h);
      }
    }
  } else {
    for (const item of history) {
      if (unlockedHeroSet.has(item.hero)) {
        seenHeroSet.add(item.hero);
      }
    }
  }

  const seenChoiceSet = new Set<PvpUnlockChoice>();
  if (Array.isArray(raw.seenPvpChoices)) {
    for (const c of raw.seenPvpChoices) {
      if (
        typeof c === 'string' &&
        isPvpUnlockChoice(c as LobbyModeChoice) &&
        choiceUnlockedWith(unlockedHeroes, playedPvpModes, c as LobbyModeChoice)
      ) {
        seenChoiceSet.add(c as PvpUnlockChoice);
      }
    }
  } else {
    for (const m of playedPvpModes) {
      if (choiceUnlockedWith(unlockedHeroes, playedPvpModes, m)) {
        seenChoiceSet.add(m);
      }
    }
  }

  const isCampaignId = (v: string): v is CampaignChapterId =>
    (CAMPAIGN_CHAPTER_IDS as readonly string[]).includes(v);
  const seenChapterSet = new Set<CampaignChapterId>();
  if (Array.isArray(raw.seenChapters)) {
    for (const cid of raw.seenChapters) {
      if (typeof cid === 'string' && isCampaignId(cid)) {
        seenChapterSet.add(cid);
      }
    }
  }
  for (const ch of CAMPAIGN_CHAPTERS) {
    if ((pveRecords[ch.id]?.clears ?? 0) > 0) {
      seenChapterSet.add(ch.id);
    }
  }

  const validTabs: readonly NewableLobbyTabId[] = ['play', 'campaign', 'knights'];
  const seenTabSet = new Set<NewableLobbyTabId>();
  if (Array.isArray(raw.seenLobbyTabs)) {
    for (const t of raw.seenLobbyTabs) {
      if (typeof t === 'string' && (validTabs as readonly string[]).includes(t)) {
        seenTabSet.add(t as NewableLobbyTabId);
      }
    }
  }

  return {
    version: META_SAVE_VERSION,
    trophies,
    bestTrophies,
    winStreak: nonNegInt(raw.winStreak, 0),
    bestStreak: Math.max(nonNegInt(raw.winStreak, 0), nonNegInt(raw.bestStreak, 0)),
    wins,
    losses,
    draws,
    unlockedHeroes,
    claimedIds: [...claimedSet],
    disabledTechs: [...disabledSet],
    crownProgress: nonNegInt(raw.crownProgress, 0),
    chestsOpened: nonNegInt(raw.chestsOpened, 0),
    doubleVoucherCount: nonNegInt(raw.doubleVoucherCount, 0),
    titles,
    equippedTitle,
    preferredMode,
    playedPvpModes,
    seenHeroes: HERO_IDS.filter((h) => seenHeroSet.has(h)),
    seenPvpChoices: PVP_CHOICE_UNLOCK_ORDER.filter((c) => seenChoiceSet.has(c)),
    seenChapters: CAMPAIGN_CHAPTER_IDS.filter((c) => seenChapterSet.has(c)),
    seenLobbyTabs: validTabs.filter((t) => seenTabSet.has(t)),
    history,
    lastSettledMatchId: typeof raw.lastSettledMatchId === 'string' ? raw.lastSettledMatchId : '',
    pveRecords,
    tutorialCompleted,
  };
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
        if (parsed && typeof parsed === 'object' && parsed.version === META_SAVE_VERSION) {
          state = sanitizeMetaState(parsed);
        } else {
          // 低于当前全服初始化纪元（version < 5）的历史存档一律重置为初始新号
          state = defaultMetaState();
          try {
            storage.setItem(META_SAVE_KEY, JSON.stringify(state));
          } catch {
            // 只读存储或配额受限时保持内存态新档
          }
        }
      } catch {
        state = defaultMetaState();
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

  const isHeroUnlocked = (hero: HeroId): boolean => state.unlockedHeroes.includes(hero);

  const isHeroNew = (hero: HeroId): boolean =>
    isHeroUnlocked(hero) && !state.seenHeroes.includes(hero);

  const isPvpUnlocked = (): boolean => state.unlockedHeroes.length > 0;

  const isPvpChoiceUnlocked = (choice: LobbyModeChoice): boolean =>
    choiceUnlockedWith(state.unlockedHeroes, state.playedPvpModes, choice);

  const isPvpChoiceNew = (choice: LobbyModeChoice): boolean =>
    isPvpUnlockChoice(choice) &&
    isPvpChoiceUnlocked(choice) &&
    !state.seenPvpChoices.includes(choice);

  const isChapterClearedFn = (chapterId: CampaignChapterId): boolean =>
    (state.pveRecords[chapterId]?.clears ?? 0) > 0;

  const isChapterUnlockedFn = (chapterId: CampaignChapterId): boolean =>
    canChallengeCampaignChapter(chapterId, isChapterClearedFn);

  const hasAnyChapterClears = (): boolean =>
    CAMPAIGN_CHAPTERS.some((c) => isChapterClearedFn(c.id));

  const isChapterNew = (chapterId: CampaignChapterId): boolean =>
    (state.tutorialCompleted || hasAnyChapterClears()) &&
    isChapterUnlockedFn(chapterId) &&
    !isChapterClearedFn(chapterId) &&
    !state.seenChapters.includes(chapterId);

  const isLobbyTabNew = (tab: NewableLobbyTabId): boolean => {
    if (state.seenLobbyTabs.includes(tab)) {
      return false;
    }
    if (tab === 'play') {
      return (
        PVP_CHOICE_UNLOCK_ORDER.some((c) => isPvpChoiceNew(c)) ||
        HERO_IDS.some((h) => isHeroNew(h))
      );
    }
    if (tab === 'campaign') {
      return CAMPAIGN_CHAPTERS.some((c) => isChapterNew(c.id));
    }
    return HERO_IDS.some((h) => isHeroNew(h));
  };

  const unlockedPvpChoices = (): PvpUnlockChoice[] =>
    PVP_CHOICE_UNLOCK_ORDER.filter((c) => isPvpChoiceUnlocked(c));

  const pvpChoicePrerequisite = (choice: LobbyModeChoice): PvpMatchModeId | null => {
    if (!isPvpUnlockChoice(choice)) {
      return null;
    }
    const idx = PVP_CHOICE_UNLOCK_ORDER.indexOf(choice);
    if (idx <= 0) {
      return null;
    }
    const directPrev = PVP_CHOICE_UNLOCK_ORDER[idx - 1];
    if (directPrev !== 'random' && !state.playedPvpModes.includes(directPrev)) {
      return directPrev;
    }
    for (let i = 0; i < idx; i += 1) {
      const req = PVP_CHOICE_UNLOCK_ORDER[i];
      if (req !== 'random' && !state.playedPvpModes.includes(req)) {
        return req;
      }
    }
    return null;
  };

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
    quakeLeap: isTechEnabled('quakeLeap'),
    galeBlade: isTechEnabled('galeBlade'),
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
    isPvpUnlocked,
    isPvpChoiceUnlocked,
    isPvpChoiceNew,
    markPvpChoiceSeen(choice) {
      if (!isPvpUnlockChoice(choice) || !isPvpChoiceUnlocked(choice)) {
        return;
      }
      if (state.seenPvpChoices.includes(choice)) {
        return;
      }
      const nextSeen = PVP_CHOICE_UNLOCK_ORDER.filter(
        (c) => c === choice || state.seenPvpChoices.includes(c),
      );
      persist({ ...state, seenPvpChoices: nextSeen });
    },
    unlockedPvpChoices,
    pvpChoicePrerequisite,
    isHeroUnlocked,
    isHeroNew,
    markHeroSeen(hero) {
      if (!isHeroUnlocked(hero) || state.seenHeroes.includes(hero)) {
        return;
      }
      const nextSeen = HERO_IDS.filter((h) => h === hero || state.seenHeroes.includes(h));
      persist({ ...state, seenHeroes: nextSeen });
    },
    unlockedHeroes,
    isChapterCleared: isChapterClearedFn,
    chapterPrerequisite: (chapterId) => prerequisiteChapterFor(chapterId, isChapterClearedFn),
    isChapterUnlocked: isChapterUnlockedFn,
    isChapterNew,
    markChapterSeen(chapterId) {
      if (!isChapterUnlockedFn(chapterId) || state.seenChapters.includes(chapterId)) {
        return;
      }
      const nextSeen = CAMPAIGN_CHAPTER_IDS.filter(
        (c) => c === chapterId || state.seenChapters.includes(c),
      );
      persist({ ...state, seenChapters: nextSeen });
    },
    isLobbyTabNew,
    markLobbyTabSeen(tab) {
      if (state.seenLobbyTabs.includes(tab)) {
        return;
      }
      persist({ ...state, seenLobbyTabs: [...state.seenLobbyTabs, tab] });
    },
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
      const nextHeroSet = new Set<HeroId>(state.unlockedHeroes);
      if (m.kind === 'hero' && m.hero) {
        nextHeroSet.add(m.hero);
      }
      const nextTitles =
        m.kind === 'title' && m.knightTitle && !state.titles.includes(m.knightTitle)
          ? [...state.titles, m.knightTitle]
          : state.titles;
      const nextEquipped =
        m.kind === 'title' && m.knightTitle ? m.knightTitle : state.equippedTitle;
      const ok = persist({
        ...state,
        unlockedHeroes: HERO_IDS.filter((h) => nextHeroSet.has(h)),
        claimedIds: [...state.claimedIds, id],
        titles: nextTitles,
        equippedTitle: nextEquipped,
      });
      if (!ok) {
        return { ok: false, message: statusMessage || '保存失败' };
      }
      return {
        ok: true,
        message:
          m.kind === 'hero' && m.hero ? `已解锁新骑士「${heroZh(m.hero)}」！` : `已领取「${m.title}」`,
      };
    },
    claimAllMilestones() {
      const ready = claimableMilestones();
      if (ready.length === 0) {
        return { ok: false, count: 0, items: [] };
      }
      const claimed = new Set(state.claimedIds);
      const nextHeroSet = new Set<HeroId>(state.unlockedHeroes);
      const titles = new Set(state.titles);
      let equipped = state.equippedTitle;
      for (const m of ready) {
        claimed.add(m.id);
        if (m.kind === 'hero' && m.hero) {
          nextHeroSet.add(m.hero);
        } else if (m.kind === 'title' && m.knightTitle) {
          titles.add(m.knightTitle);
          equipped = m.knightTitle;
        }
      }
      const ok = persist({
        ...state,
        unlockedHeroes: HERO_IDS.filter((h) => nextHeroSet.has(h)),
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
      if (!isPvpChoiceUnlocked(mode) || mode === state.preferredMode) {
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
      const playedSet = new Set<PvpMatchModeId>(state.playedPvpModes);
      if (isMatchModeId(input.mode)) {
        playedSet.add(input.mode);
      }
      const nextPlayed = MATCH_MODE_IDS.filter((m) => playedSet.has(m));
      let newlyUnlockedPvpChoice: PvpUnlockChoice | undefined;
      for (const c of PVP_CHOICE_UNLOCK_ORDER) {
        if (
          !choiceUnlockedWith(state.unlockedHeroes, state.playedPvpModes, c) &&
          choiceUnlockedWith(state.unlockedHeroes, nextPlayed, c)
        ) {
          newlyUnlockedPvpChoice = c;
          break;
        }
      }

      const nextSeenChoices = isMatchModeId(input.mode)
        ? PVP_CHOICE_UNLOCK_ORDER.filter(
            (c) => c === input.mode || state.seenPvpChoices.includes(c),
          )
        : state.seenPvpChoices;
      const nextSeenHeroes = state.unlockedHeroes.includes(input.hero)
        ? HERO_IDS.filter((h) => h === input.hero || state.seenHeroes.includes(h))
        : state.seenHeroes;
      const nextSeenTabs = newlyUnlockedPvpChoice
        ? state.seenLobbyTabs.filter((t) => t !== 'play')
        : state.seenLobbyTabs;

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
        playedPvpModes: nextPlayed,
        seenHeroes: nextSeenHeroes,
        seenPvpChoices: nextSeenChoices,
        seenLobbyTabs: nextSeenTabs,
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
      if (newlyUnlockedPvpChoice) {
        parts.push(`已解锁新模式「${pvpChoiceLabel(newlyUnlockedPvpChoice)}」`);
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
        newlyUnlockedPvpChoice,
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
      const wasPvpUnlocked = state.unlockedHeroes.length > 0;
      const wasHeroUnlocked = state.unlockedHeroes.includes(chapter.hero);
      const nextHeroSet = new Set<HeroId>(state.unlockedHeroes);
      nextHeroSet.add(chapter.hero);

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
      };
      const nextPveRecords = {
        ...state.pveRecords,
        [input.chapterId]: nextRec,
      };
      const chIdx = CAMPAIGN_CHAPTERS.findIndex((c) => c.id === input.chapterId);
      const nextCh = chIdx >= 0 ? CAMPAIGN_CHAPTERS[chIdx + 1] : undefined;
      const nextChWasUnlocked = nextCh ? isChapterUnlockedFn(nextCh.id) : false;
      const nextChNowUnlocked = nextCh
        ? canChallengeCampaignChapter(nextCh.id, (id) => (nextPveRecords[id]?.clears ?? 0) > 0)
        : false;
      const nextSeenChapters = CAMPAIGN_CHAPTER_IDS.filter(
        (c) => c === input.chapterId || state.seenChapters.includes(c),
      );
      const wakeTabs = new Set<NewableLobbyTabId>();
      if (!wasHeroUnlocked) {
        wakeTabs.add('play');
        wakeTabs.add('knights');
      }
      if (!wasPvpUnlocked && nextHeroSet.size > 0) {
        wakeTabs.add('play');
      }
      if (!nextChWasUnlocked && nextChNowUnlocked) {
        wakeTabs.add('campaign');
      }
      persist({
        ...state,
        unlockedHeroes: HERO_IDS.filter((h) => nextHeroSet.has(h)),
        crownProgress: state.crownProgress + 1,
        lastSettledMatchId: input.matchId,
        seenChapters: nextSeenChapters,
        seenLobbyTabs: state.seenLobbyTabs.filter((t) => !wakeTabs.has(t)),
        pveRecords: nextPveRecords,
      });
      return {
        ...nextRec,
        newlyUnlockedHero: !wasHeroUnlocked ? chapter.hero : undefined,
        newlyUnlockedPvp: !wasPvpUnlocked && nextHeroSet.size > 0,
      };
    },
    completeTutorial() {
      if (state.tutorialCompleted) {
        return { ok: true, message: '新手引导已完成' };
      }
      const ok = persist({
        ...state,
        tutorialCompleted: true,
        seenLobbyTabs: state.seenLobbyTabs.filter((t) => t !== 'campaign'),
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
      const addedAny = HERO_IDS.some((h) => !state.unlockedHeroes.includes(h));
      const ok = persist({
        ...state,
        unlockedHeroes: [...HERO_IDS],
        seenLobbyTabs: addedAny
          ? state.seenLobbyTabs.filter((t) => t !== 'play' && t !== 'knights')
          : state.seenLobbyTabs,
      });
      return ok
        ? { ok: true, message: `已解锁全部 ${HERO_IDS.length} 位骑士英雄（已开启 PvP「八杀」）` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    gmUnlockAllPvp() {
      const hadHook = state.unlockedHeroes.length > 0;
      const nextHeroes: HeroId[] = hadHook ? [...state.unlockedHeroes] : ['hook'];
      const ok = persist({
        ...state,
        unlockedHeroes: nextHeroes,
        playedPvpModes: [...MATCH_MODE_IDS],
        seenLobbyTabs: state.seenLobbyTabs.filter(
          (t) => t !== 'play' && (hadHook || t !== 'knights'),
        ),
        tutorialCompleted: true,
      });
      return ok
        ? { ok: true, message: '已解锁全部 PvP 对战模式（含随机匹配）' }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    gmClearAllCampaigns() {
      const nextPveRecords: Record<string, PveChapterRecord> = { ...state.pveRecords };
      const nextHeroSet = new Set<HeroId>(state.unlockedHeroes);
      let addedHero = false;
      for (const ch of CAMPAIGN_CHAPTERS) {
        const prev = nextPveRecords[ch.id];
        nextPveRecords[ch.id] = {
          clears: Math.max(1, prev?.clears ?? 0),
          bestGrade: 'S',
          bestTimeSec: prev?.bestTimeSec && prev.bestTimeSec > 0 ? prev.bestTimeSec : 90,
          urgentClears: Math.max(1, prev?.urgentClears ?? 0),
        };
        if (!nextHeroSet.has(ch.hero)) {
          addedHero = true;
        }
        nextHeroSet.add(ch.hero);
      }
      const ok = persist({
        ...state,
        unlockedHeroes: HERO_IDS.filter((h) => nextHeroSet.has(h)),
        seenChapters: [...CAMPAIGN_CHAPTER_IDS],
        seenLobbyTabs: addedHero
          ? state.seenLobbyTabs.filter((t) => t !== 'play' && t !== 'knights')
          : state.seenLobbyTabs,
        pveRecords: nextPveRecords,
        tutorialCompleted: true,
      });
      return ok
        ? { ok: true, message: '英雄战役全章节已通关（对应骑士与 PvP「八杀」已解锁）' }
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
        playedPvpModes: [...MATCH_MODE_IDS],
        seenLobbyTabs: state.seenLobbyTabs.filter((t) => t !== 'play' && t !== 'knights'),
        tutorialCompleted: true,
      });
      return ok
        ? { ok: true, message: `已满段位（${maxCups} 荣耀杯，全骑士、全部 PvP 模式与荣耀大道强化已解锁）` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    resetToNewSave() {
      const fresh = defaultMetaState();
      const ok = persist(fresh);
      return ok ? { ok: true, message: '已重置为见习草场新档' } : { ok: false, message: statusMessage || '保存失败' };
    },
  };
}
