import { HERO_IDS, isHeroId, type HeroId } from '../../heroes/heroIds';
import {
  DEFAULT_DAILY_BOUNTY_ELIGIBILITY,
  createFreshDailyBountyState,
  ensureDailyBountyState,
  formatDailyDateKey,
  isDailyBountyId,
  isDailyBountyStageId,
  type DailyBountyEligibility,
  type DailyBountyProgress,
  type DailyBountyStageId,
  type DailyBountyState,
} from '../dailyBounties';
import {
  RALLY_GHOST_MAX_POINTS,
  type RallyGhostPoint,
  type RallyPersonalRecord,
} from '../ironRallyShared';
import { normalizeKofLineup } from '../kofDuel';
import { MATCH_MODE_IDS, isMatchModeId, type PvpMatchModeId } from '../matchMode';
import {
  PINBALL_GHOST_MAX_POINTS,
  pinballGradeForScore,
  type PinballGrade,
  type PinballPersonalRecord,
} from '../royalPinballShared';
import type { RingTiltPersonalRecord } from '../ringTiltShared';
import {
  CAMPAIGN_CHAPTER_IDS,
  CAMPAIGN_CHAPTERS,
  type CampaignChapterId,
  type PveGrade,
} from '../pveTypes';
import {
  CHEST_SLOT_COUNT,
  PVP_CHOICE_UNLOCK_ORDER,
  chestSpecForArena,
  isPvpUnlockChoice,
  milestoneById,
  type LobbyModeChoice,
  type PvpUnlockChoice,
} from '../rankSystem';
import { HOOK_TECH_IDS, isHookTechId, isTechBranch, type HookTechId, type TechBranch } from '../techIds';
import {
  LEGACY_CREST_SCHOOL,
  LEGACY_SADDLE_LINEAGE,
  isGearRarity,
  isGearSlot,
  isLegacyCrestTemplateId,
  isLegacySaddleTemplateId,
  sanitizeOwnedGearItem,
  type GearRarity,
  type HeroGearLoadout,
  type LegacyCrestTemplateId,
  type LootDraftSource,
  type OwnedGearItem,
  type PendingLootDraft,
} from '../knightGear';
import {
  ASTROLABE_INITIAL_UNLOCKED_SLOTS,
  ASTROLABE_SLOT_COUNT,
  CREST_CORE_IDS,
  createSigilStone,
  createStarterSigils,
  isCrestCoreId,
  sanitizeHeroAstrolabeLoadout,
  sanitizeOwnedSigilStone,
  type AstrolabeSchoolId,
  type CrestCoreId,
  type HeroAstrolabeLoadout,
  type OwnedSigilStone,
  type SigilTier,
} from '../crestAstrolabe';
import {
  HERO_DEFAULT_MOUNT_GENE,
  MOUNT_DAILY_FREE_SUMMON_LIMIT,
  MOUNT_PITY_MAX,
  MOUNT_SPECIES_IDS,
  createOwnedMount,
  createStarterStableMounts,
  findFirstFreeSlot,
  isMountSpeciesId,
  mountUsedSlotSet,
  sanitizeBoundHeroMount,
  sanitizeOwnedMount,
  type MountBaseLineage,
  type MountSpeciesId,
  type MountTier,
  type OwnedMount,
} from '../mountStable';
import {
  META_SAVE_VERSION,
  type BattleChest,
  type MatchHistoryItem,
  type MetaState,
  type NewableLobbyTabId,
  type PveChapterRecord,
  type RawMetaSave,
} from './types';

export function emptyChestSlots(): (BattleChest | null)[] {
  return Array.from({ length: CHEST_SLOT_COUNT }, () => null);
}

export function defaultRallyRecord(): RallyPersonalRecord {
  return {
    bestFinishSec: null,
    bestLapSec: null,
    bestHero: null,
    bestGhost: [],
  };
}

export function defaultPinballRecord(): PinballPersonalRecord {
  return {
    bestScore: 0,
    bestCombo: 0,
    bestGrade: null,
    bestHero: null,
    bestGhost: [],
    dailySeed: '',
    dailyBestScore: 0,
    plays: 0,
  };
}

export function defaultRingTiltRecord(): RingTiltPersonalRecord {
  return {
    bestScore: 0,
    bestStreak: 0,
    wins: 0,
    championships: 0,
    bestHero: null,
    plays: 0,
  };
}

export function defaultMetaState(): MetaState {
  const now = Date.now();
  return {
    version: META_SAVE_VERSION,
    trophies: 0,
    bestTrophies: 0,
    gold: 0,
    chestSlots: emptyChestSlots(),
    winStreak: 0,
    bestStreak: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    unlockedHeroes: ['hook'],
    claimedIds: ['m_0_title'],
    unlockedArmoryTechs: [],
    techBranches: {},
    disabledTechs: [],
    crownProgress: 0,
    chestsOpened: 0,
    doubleVoucherCount: 0,
    titles: ['见习骑士'],
    equippedTitle: '见习骑士',
    preferredMode: 'arenaBrawl',
    playedPvpModes: [],
    wonPvpModes: [],
    seenHeroes: ['hook'],
    seenPvpChoices: ['arenaBrawl', 'ironRoyale', 'ironRally', 'bombTag', 'royalPinball', 'ringTilt'],
    seenChapters: [],
    seenLobbyTabs: [],
    history: [],
    lastSettledMatchId: '',
    pveRecords: {},
    dailyBounties: createFreshDailyBountyState(formatDailyDateKey()),
    kofLineup: normalizeKofLineup(undefined, ['hook'], 'hook'),
    tutorialCompleted: false,
    tutorialSeen: false,
    gearInventory: [],
    equippedGear: {},
    reforgeWax: 3,
    gearPityCounter: 0,
    pendingLootDraft: null,
    rallyRecord: defaultRallyRecord(),
    pinballRecord: defaultPinballRecord(),
    ringTiltRecord: defaultRingTiltRecord(),
    stableMounts: createStarterStableMounts(now),
    heroMounts: {},
    equippedMounts: {},
    mountOats: 8,
    mountCatalysts: 1,
    mountEmblems: 0,
    mountPityCount: 0,
    mountCodex: ['ember', 'gale'],
    mountCodexClaimed: [],
    mountLastHarvestAt: now,
    mountGrazingBankGold: 24,
    mountGrazingBankOats: 0,
    mountDailyFreeSummonDate: '',
    mountDailyFreeSummonCount: 0,
    astrolabeCores: ['crest_warlord'],
    astrolabeUnlockedSlots: ASTROLABE_INITIAL_UNLOCKED_SLOTS,
    astrolabeStardust: 30,
    astrolabeSigils: createStarterSigils(now),
    heroAstrolabes: {},
  };
}


function nonNegInt(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function parseRallyRecord(raw: unknown): RallyPersonalRecord {
  if (!raw || typeof raw !== 'object') {
    return defaultRallyRecord();
  }
  const r = raw as Record<string, unknown>;
  const bestFinishSec =
    typeof r.bestFinishSec === 'number' &&
    Number.isFinite(r.bestFinishSec) &&
    r.bestFinishSec >= 1 &&
    r.bestFinishSec <= 3600
      ? Math.round(r.bestFinishSec * 100) / 100
      : null;
  const bestLapSec =
    typeof r.bestLapSec === 'number' &&
    Number.isFinite(r.bestLapSec) &&
    r.bestLapSec >= 0.5 &&
    r.bestLapSec <= 1800
      ? Math.round(r.bestLapSec * 100) / 100
      : null;
  const bestHero = typeof r.bestHero === 'string' && isHeroId(r.bestHero) ? r.bestHero : null;
  const bestGhost: RallyGhostPoint[] = [];
  if (Array.isArray(r.bestGhost)) {
    for (const pt of r.bestGhost) {
      if (bestGhost.length >= RALLY_GHOST_MAX_POINTS) {
        break;
      }
      if (
        Array.isArray(pt) &&
        pt.length >= 4 &&
        typeof pt[0] === 'number' &&
        Number.isFinite(pt[0]) &&
        typeof pt[1] === 'number' &&
        Number.isFinite(pt[1]) &&
        typeof pt[2] === 'number' &&
        Number.isFinite(pt[2]) &&
        typeof pt[3] === 'number' &&
        Number.isFinite(pt[3])
      ) {
        bestGhost.push([
          Math.max(0, Math.round(pt[0])),
          Math.round(pt[1]),
          Math.round(pt[2]),
          Math.round(pt[3]),
        ]);
      }
    }
  }
  return {
    bestFinishSec,
    bestLapSec,
    bestHero,
    bestGhost,
  };
}

const TACTICAL_BOUNTY_MODES: readonly PvpMatchModeId[] = [
  'royalPolo',
  'controlPoint',
  'fourTeams',
  'bounty8',
];

export function bountyEligibilityFor(
  heroes: readonly HeroId[],
  playedModes: readonly PvpMatchModeId[],
  pveRecs: Readonly<Record<string, PveChapterRecord>>,
): DailyBountyEligibility {
  const hasPve =
    playedModes.length > 0 || CAMPAIGN_CHAPTERS.some((c) => (pveRecs[c.id]?.clears ?? 0) > 0);
  const hasTactical = TACTICAL_BOUNTY_MODES.some((m) => choiceUnlockedWith(heroes, playedModes, m));
  return {
    unlockedHeroCount: heroes.length,
    pveUnlocked: hasPve,
    unlockedTacticalModes: hasTactical,
  };
}

function parseDailyBounties(
  raw: unknown,
  eligibility: DailyBountyEligibility = DEFAULT_DAILY_BOUNTY_ELIGIBILITY,
): DailyBountyState {
  if (!raw || typeof raw !== 'object') {
    return createFreshDailyBountyState(formatDailyDateKey(), eligibility);
  }
  const r = raw as Record<string, unknown>;
  const dateKey =
    typeof r.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dateKey) ? r.dateKey : '';
  if (!dateKey || !Array.isArray(r.quests)) {
    return createFreshDailyBountyState(formatDailyDateKey(), eligibility);
  }
  const quests: DailyBountyProgress[] = [];
  for (const item of r.quests) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const q = item as Record<string, unknown>;
    if (!isDailyBountyId(q.id)) {
      continue;
    }
    quests.push({
      id: q.id,
      progress: nonNegInt(q.progress, 0),
    });
  }
  const claimedStages: DailyBountyStageId[] = [];
  if (Array.isArray(r.claimedStages)) {
    for (const s of r.claimedStages) {
      if (isDailyBountyStageId(s) && !claimedStages.includes(s)) {
        claimedStages.push(s);
      }
    }
  }
  const usedHeroes: HeroId[] = [];
  if (Array.isArray(r.usedHeroes)) {
    for (const h of r.usedHeroes) {
      if (typeof h === 'string' && isHeroId(h) && !usedHeroes.includes(h)) {
        usedHeroes.push(h);
      }
    }
  }
  return ensureDailyBountyState({ dateKey, quests, claimedStages, usedHeroes }, Date.now(), eligibility);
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
  return typeof v === 'string' && isMatchModeId(v) ? v : 'arenaBrawl';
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

function parsePinballRecord(raw: unknown): PinballPersonalRecord {
  if (!raw || typeof raw !== 'object') {
    return defaultPinballRecord();
  }
  const r = raw as Record<string, unknown>;
  const bestScore = nonNegInt(r.bestScore, 0);
  const bestCombo = nonNegInt(r.bestCombo, 0);
  const bestGrade: PinballGrade | null =
    bestScore > 0 ? pinballGradeForScore(bestScore) : null;
  const bestHero = typeof r.bestHero === 'string' && isHeroId(r.bestHero) ? r.bestHero : null;
  const bestGhost: RallyGhostPoint[] = [];
  if (Array.isArray(r.bestGhost)) {
    for (const pt of r.bestGhost) {
      if (bestGhost.length >= PINBALL_GHOST_MAX_POINTS) {
        break;
      }
      if (
        Array.isArray(pt) &&
        pt.length >= 4 &&
        typeof pt[0] === 'number' &&
        Number.isFinite(pt[0]) &&
        typeof pt[1] === 'number' &&
        Number.isFinite(pt[1]) &&
        typeof pt[2] === 'number' &&
        Number.isFinite(pt[2]) &&
        typeof pt[3] === 'number' &&
        Number.isFinite(pt[3])
      ) {
        bestGhost.push([
          Math.max(0, Math.round(pt[0])),
          Math.round(pt[1]),
          Math.round(pt[2]),
          Math.round(pt[3]),
        ]);
      }
    }
  }
  return {
    bestScore,
    bestCombo,
    bestGrade,
    bestHero,
    bestGhost,
    dailySeed: typeof r.dailySeed === 'string' ? r.dailySeed.slice(0, 16) : '',
    dailyBestScore: nonNegInt(r.dailyBestScore, 0),
    plays: nonNegInt(r.plays, 0),
  };
}

function parseRingTiltRecord(raw: unknown): RingTiltPersonalRecord {
  if (!raw || typeof raw !== 'object') {
    return defaultRingTiltRecord();
  }
  const r = raw as Record<string, unknown>;
  return {
    bestScore: nonNegInt(r.bestScore, 0),
    bestStreak: nonNegInt(r.bestStreak, 0),
    wins: nonNegInt(r.wins, 0),
    championships: nonNegInt(r.championships, 0),
    bestHero: typeof r.bestHero === 'string' && isHeroId(r.bestHero) ? r.bestHero : null,
    plays: nonNegInt(r.plays, 0),
  };
}

export function choiceUnlockedWith(
  heroes: readonly HeroId[],
  playedModes: readonly PvpMatchModeId[],
  choice: LobbyModeChoice,
): boolean {
  if (heroes.length === 0 || !isPvpUnlockChoice(choice)) {
    return false;
  }
  if (
    choice === 'ironRoyale' ||
    choice === 'ironRally' ||
    choice === 'bombTag' ||
    choice === 'royalPinball' ||
    choice === 'ringTilt'
  ) {
    return true;
  }
  const idx = PVP_CHOICE_UNLOCK_ORDER.indexOf(choice);
  if (idx < 0) {
    return false;
  }
  for (let i = 0; i < idx; i += 1) {
    const req = PVP_CHOICE_UNLOCK_ORDER[i];
    if (
      req === 'ironRoyale' ||
      req === 'ironRally' ||
      req === 'bombTag' ||
      req === 'royalPinball' ||
      req === 'ringTilt'
    ) {
      continue;
    }
    if (req === 'random' || !playedModes.includes(req)) {
      return false;
    }
  }
  return true;
}

export function sanitizeMetaState(raw: RawMetaSave): MetaState {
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
  const wonSet = new Set<PvpMatchModeId>();
  if (Array.isArray(raw.wonPvpModes)) {
    for (const m of raw.wonPvpModes) {
      if (typeof m === 'string' && isMatchModeId(m)) {
        wonSet.add(m);
      }
    }
  }
  for (const item of history) {
    if (item.outcome === 'win' && isMatchModeId(item.mode)) {
      wonSet.add(item.mode);
    }
  }
  const wonPvpModes = MATCH_MODE_IDS.filter((m) => wonSet.has(m));
  const unlockedHeroes = HERO_IDS.filter((h) => unlockedHeroSet.has(h));
  const rawPreferred = parseModeChoice(raw.preferredMode);
  const preferredMode: LobbyModeChoice =
    unlockedHeroes.length > 0 && choiceUnlockedWith(unlockedHeroes, playedPvpModes, rawPreferred)
      ? rawPreferred
      : 'arenaBrawl';
  const tutorialCompleted = raw.tutorialCompleted === true;

  const seenHeroSet = new Set<HeroId>();
  if (Array.isArray(raw.seenHeroes)) {
    for (const h of raw.seenHeroes) {
      if (typeof h === 'string' && isHeroId(h) && unlockedHeroSet.has(h)) {
        seenHeroSet.add(h);
      }
    }
  } else {
    seenHeroSet.add('hook');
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
    if (playedPvpModes.length === 0) {
      seenChoiceSet.add('arenaBrawl');
      seenChoiceSet.add('ironRoyale');
      seenChoiceSet.add('ironRally');
      seenChoiceSet.add('bombTag');
      seenChoiceSet.add('royalPinball');
      seenChoiceSet.add('ringTilt');
    }
  } else {
    seenChoiceSet.add('arenaBrawl');
    seenChoiceSet.add('ironRoyale');
    seenChoiceSet.add('ironRally');
    seenChoiceSet.add('bombTag');
    seenChoiceSet.add('royalPinball');
    seenChoiceSet.add('ringTilt');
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

  const validTabs: readonly NewableLobbyTabId[] = [
    'play',
    'campaign',
    'knights',
    'forge',
    'stable',
    'astrolabe',
  ];
  const seenTabSet = new Set<NewableLobbyTabId>();
  if (Array.isArray(raw.seenLobbyTabs)) {
    for (const t of raw.seenLobbyTabs) {
      if (typeof t === 'string' && (validTabs as readonly string[]).includes(t)) {
        seenTabSet.add(t as NewableLobbyTabId);
      }
    }
  }

  const chestSlots = emptyChestSlots();
  if (Array.isArray(raw.chestSlots)) {
    let foundActiveUnlock = false;
    for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
      const slotRaw = raw.chestSlots[i];
      if (!slotRaw || typeof slotRaw !== 'object') {
        continue;
      }
      const r = slotRaw as Record<string, unknown>;
      const spec = chestSpecForArena(nonNegInt(r.arenaIndex, 0));
      const durationSec = Math.max(1, nonNegInt(r.durationSec, spec.unlockDurationSec));
      const goldReward = Math.max(1, nonNegInt(r.goldReward, spec.goldReward));
      let unlockStartedAt =
        typeof r.unlockStartedAt === 'number' && Number.isFinite(r.unlockStartedAt) && r.unlockStartedAt >= 0
          ? Math.floor(r.unlockStartedAt)
          : null;
      if (unlockStartedAt !== null) {
        if (foundActiveUnlock && Date.now() < unlockStartedAt + durationSec * 1000) {
          unlockStartedAt = null;
        } else if (Date.now() < unlockStartedAt + durationSec * 1000) {
          foundActiveUnlock = true;
        }
      }
      chestSlots[i] = {
        id: typeof r.id === 'string' && r.id ? r.id : `chest_${i}`,
        arenaIndex: spec.arenaIndex,
        chestName: typeof r.chestName === 'string' && r.chestName ? r.chestName : spec.chestName,
        durationSec,
        goldReward,
        obtainedAt: nonNegInt(r.obtainedAt, 0),
        unlockStartedAt,
      };
    }
  }

  const armoryTechSet = new Set<HookTechId>();
  if (Array.isArray(raw.unlockedArmoryTechs)) {
    for (const id of raw.unlockedArmoryTechs) {
      if (typeof id === 'string' && isHookTechId(id)) {
        armoryTechSet.add(id);
      }
    }
  }
  const techBranches: Partial<Record<HookTechId, TechBranch>> = {};
  if (raw.techBranches && typeof raw.techBranches === 'object') {
    for (const [k, v] of Object.entries(raw.techBranches as Record<string, unknown>)) {
      if (isHookTechId(k) && isTechBranch(v)) {
        techBranches[k] = v;
      }
    }
  }

  type LegacySaddleInfo = {
    uid: string;
    lineage: MountBaseLineage;
    rarity: GearRarity;
  };
  type LegacyCrestInfo = {
    uid: string;
    coreId: LegacyCrestTemplateId;
    school: AstrolabeSchoolId;
    rarity: GearRarity;
    attuneLevel: number;
  };
  const legacySaddlesByUid = new Map<string, LegacySaddleInfo>();
  const legacyCrestsByUid = new Map<string, LegacyCrestInfo>();
  let legacyCompGold = 0;
  let legacyCompOats = 0;
  let legacyCompEmblems = 0;
  let legacyCompCatalysts = 0;
  let legacyCrestStardust = 0;
  const legacyCrestSigils: OwnedSigilStone[] = [];
  const legacyCrestUnlockCores = new Set<CrestCoreId>();

  const gearInventory: OwnedGearItem[] = [];
  const seenGearUid = new Set<string>();
  const nowMigrate = Date.now();
  if (Array.isArray(raw.gearInventory)) {
    for (const entry of raw.gearInventory) {
      if (entry && typeof entry === 'object') {
        const rec = entry as Record<string, unknown>;
        if (
          typeof rec.uid === 'string' &&
          rec.uid &&
          isLegacySaddleTemplateId(rec.templateId) &&
          !legacySaddlesByUid.has(rec.uid)
        ) {
          const rarity: GearRarity = isGearRarity(rec.rarity) ? rec.rarity : 'iron';
          const lineage = LEGACY_SADDLE_LINEAGE[rec.templateId];
          legacySaddlesByUid.set(rec.uid, { uid: rec.uid, lineage, rarity });
          if (rarity === 'royal') {
            legacyCompGold += 260;
            legacyCompOats += 14;
            legacyCompEmblems += 18;
            legacyCompCatalysts += 1;
          } else if (rarity === 'gilded') {
            legacyCompGold += 140;
            legacyCompOats += 9;
            legacyCompEmblems += 10;
          } else if (rarity === 'steel') {
            legacyCompGold += 70;
            legacyCompOats += 5;
            legacyCompEmblems += 5;
          } else {
            legacyCompGold += 35;
            legacyCompOats += 3;
            legacyCompEmblems += 2;
          }
          continue;
        }
        if (
          typeof rec.uid === 'string' &&
          rec.uid &&
          isLegacyCrestTemplateId(rec.templateId) &&
          !legacyCrestsByUid.has(rec.uid)
        ) {
          const rarity: GearRarity = isGearRarity(rec.rarity) ? rec.rarity : 'iron';
          const school = LEGACY_CREST_SCHOOL[rec.templateId];
          const attuneLevel =
            typeof rec.attuneLevel === 'number' && Number.isFinite(rec.attuneLevel) && rec.attuneLevel > 0
              ? Math.min(3, Math.floor(rec.attuneLevel))
              : 0;
          legacyCrestsByUid.set(rec.uid, {
            uid: rec.uid,
            coreId: rec.templateId,
            school,
            rarity,
            attuneLevel,
          });
          legacyCrestUnlockCores.add(rec.templateId);
          const baseDust =
            rarity === 'royal' ? 75 : rarity === 'gilded' ? 45 : rarity === 'steel' ? 25 : 15;
          const baseTier: SigilTier = rarity === 'royal' ? 3 : rarity === 'gilded' ? 2 : 1;
          legacyCrestStardust += baseDust + attuneLevel * 25;
          legacyCrestSigils.push(
            createSigilStone({
              school,
              tier: baseTier,
              nowMs: nowMigrate + legacyCrestSigils.length,
              isNew: true,
            }),
          );
          for (let a = 0; a < attuneLevel; a += 1) {
            legacyCrestSigils.push(
              createSigilStone({
                school,
                tier: 2,
                nowMs: nowMigrate + legacyCrestSigils.length,
                isNew: true,
              }),
            );
          }
          continue;
        }
      }
      const clean = sanitizeOwnedGearItem(entry);
      if (clean && !seenGearUid.has(clean.uid)) {
        seenGearUid.add(clean.uid);
        gearInventory.push(clean);
      }
    }
  }
  const gearByUid = new Map<string, OwnedGearItem>(gearInventory.map((g) => [g.uid, g]));
  const equippedGear: Partial<Record<HeroId, HeroGearLoadout>> = {};
  const legacyEquippedSaddleByHero: Partial<Record<HeroId, LegacySaddleInfo>> = {};
  const legacyEquippedCrestByHero: Partial<Record<HeroId, LegacyCrestInfo>> = {};
  if (raw.equippedGear && typeof raw.equippedGear === 'object') {
    for (const [heroKey, rawLoadout] of Object.entries(raw.equippedGear as Record<string, unknown>)) {
      if (!isHeroId(heroKey) || !rawLoadout || typeof rawLoadout !== 'object') {
        continue;
      }
      const loadout: HeroGearLoadout = {};
      for (const [slotKey, uidVal] of Object.entries(rawLoadout as Record<string, unknown>)) {
        if (slotKey === 'saddle' && typeof uidVal === 'string') {
          const legacyInfo = legacySaddlesByUid.get(uidVal);
          if (legacyInfo) {
            legacyEquippedSaddleByHero[heroKey] = legacyInfo;
          }
          continue;
        }
        if (slotKey === 'crest' && typeof uidVal === 'string') {
          const legCrest = legacyCrestsByUid.get(uidVal);
          if (legCrest) {
            legacyEquippedCrestByHero[heroKey] = legCrest;
          }
          continue;
        }
        if (slotKey === 'crestSub') {
          continue;
        }
        if (!isGearSlot(slotKey) || typeof uidVal !== 'string') {
          continue;
        }
        const item = gearByUid.get(uidVal);
        if (item && item.slot === slotKey) {
          loadout[slotKey] = item.uid;
        }
      }
      if (Object.keys(loadout).length > 0) {
        equippedGear[heroKey] = loadout;
      }
    }
  }

  let pendingLootDraft: PendingLootDraft | null = null;
  if (raw.pendingLootDraft && typeof raw.pendingLootDraft === 'object') {
    const d = raw.pendingLootDraft as Record<string, unknown>;
    const rawCands = Array.isArray(d.candidates) ? d.candidates : [];
    const cands = rawCands.map((c) => sanitizeOwnedGearItem(c)).filter((c): c is OwnedGearItem => c !== null);
    if (cands.length > 0 && typeof d.id === 'string' && !d.claimedUid) {
      const pickCount: 1 | 2 | 3 = cands.length >= 3 ? 3 : cands.length === 2 ? 2 : 1;
      const src =
        d.source === 'pvp_loss' ||
        d.source === 'pvp_win' ||
        d.source === 'pvp_feat' ||
        d.source === 'pve_clear' ||
        d.source === 'pve_s'
          ? (d.source as LootDraftSource)
          : 'pvp_win';
      pendingLootDraft = {
        id: d.id,
        matchId: typeof d.matchId === 'string' ? d.matchId : '',
        source: src,
        headline: typeof d.headline === 'string' ? d.headline : '皇家火漆战利品',
        subtitle: typeof d.subtitle === 'string' ? d.subtitle : '翻开火漆卡挑走 1 件战具',
        pickCount,
        bonusWax: nonNegInt(d.bonusWax, 1),
        bonusGold: nonNegInt(d.bonusGold, 10),
        featReason: typeof d.featReason === 'string' ? d.featReason : undefined,
        candidates: cands,
        revealed: Boolean(d.revealed),
      };
    }
  }

  const hasStableField = raw.stableMounts !== undefined;
  const hasHeroMountsField = raw.heroMounts !== undefined;
  const nowSanitize = Date.now();
  const stableMounts: OwnedMount[] = [];
  const usedMountSlots = new Set<number>();
  const seenMountUid = new Set<string>();
  if (Array.isArray(raw.stableMounts)) {
    for (const entry of raw.stableMounts) {
      const clean = sanitizeOwnedMount(entry, usedMountSlots);
      if (clean && !seenMountUid.has(clean.uid)) {
        seenMountUid.add(clean.uid);
        stableMounts.push(clean);
      }
    }
  } else if (!hasStableField) {
    for (const starter of createStarterStableMounts(nowSanitize)) {
      stableMounts.push(starter);
      usedMountSlots.add(starter.slotIndex);
      seenMountUid.add(starter.uid);
    }
  }

  // 读取新版每骑士专属离格坐骑 heroMounts；若为旧版共用存档，则将首名骑手坐骑迁出棋盘至专属槽
  const heroMounts: Partial<Record<HeroId, OwnedMount>> = {};
  const boundUidSet = new Set<string>();
  if (raw.heroMounts && typeof raw.heroMounts === 'object') {
    for (const [heroKey, rawBound] of Object.entries(raw.heroMounts as Record<string, unknown>)) {
      if (!isHeroId(heroKey)) continue;
      const cleanBound = sanitizeBoundHeroMount(rawBound);
      if (cleanBound && !boundUidSet.has(cleanBound.uid)) {
        boundUidSet.add(cleanBound.uid);
        heroMounts[heroKey] = cleanBound;
      }
    }
    // 防御性清理：若某 uid 同时存在于 heroMounts 与 stableMounts，保留专属契约版并从棋盘移除
    if (boundUidSet.size > 0) {
      for (let i = stableMounts.length - 1; i >= 0; i -= 1) {
        if (boundUidSet.has(stableMounts[i]!.uid)) {
          stableMounts.splice(i, 1);
        }
      }
    }
  } else if (raw.equippedMounts && typeof raw.equippedMounts === 'object') {
    let sharedGraceOats = 0;
    const claimedLegacyUids = new Set<string>();
    for (const [heroKey, uidVal] of Object.entries(raw.equippedMounts as Record<string, unknown>)) {
      if (!isHeroId(heroKey) || typeof uidVal !== 'string') continue;
      const idx = stableMounts.findIndex((m) => m.uid === uidVal);
      if (idx >= 0 && !claimedLegacyUids.has(uidVal)) {
        const [moved] = stableMounts.splice(idx, 1);
        claimedLegacyUids.add(uidVal);
        boundUidSet.add(moved.uid);
        heroMounts[heroKey] = { ...moved, slotIndex: -1 };
      } else if (claimedLegacyUids.has(uidVal)) {
        // 旧档多英雄共用同一匹马：其余英雄享御厩共鸣保底，并额外补发燕麦助其养成专属坐骑
        sharedGraceOats = Math.min(16, sharedGraceOats + 4);
      }
    }
    legacyCompOats += sharedGraceOats;
  }

  // 旧版已穿戴的精钢/鎏金/皇家传奇马具：为该英雄直接赠予对应血统 T2/T3/T4 专属契约坐骑
  let giftedHeroMountCount = 0;
  for (const h of HERO_IDS) {
    const leg = legacyEquippedSaddleByHero[h];
    if (!leg || leg.rarity === 'iron') continue;
    const giftTier: MountTier = leg.rarity === 'royal' ? 4 : leg.rarity === 'gilded' ? 3 : 2;
    const existing = heroMounts[h];
    if (!existing || existing.tier < giftTier) {
      const gifted = createOwnedMount({
        speciesId: leg.lineage,
        tier: giftTier,
        slotIndex: -1,
        primaryGene: HERO_DEFAULT_MOUNT_GENE[h],
        secondaryGene: giftTier >= 4 ? 'valiant' : undefined,
        now: nowSanitize + giftedHeroMountCount,
        isNew: true,
      });
      // 若该骑士原有更低阶坐骑且棋盘有空位，送回牧场不丢马
      if (existing) {
        const freeSlot = findFirstFreeSlot(mountUsedSlotSet(stableMounts));
        if (freeSlot >= 0) {
          stableMounts.push({ ...existing, slotIndex: freeSlot });
        }
      }
      heroMounts[h] = gifted;
      giftedHeroMountCount += 1;
    }
  }

  const equippedMounts: Partial<Record<HeroId, string>> = {};
  for (const h of HERO_IDS) {
    const bm = heroMounts[h];
    if (bm) {
      equippedMounts[h] = bm.uid;
    }
  }

  const mountCodexSet = new Set<MountSpeciesId>();
  if (Array.isArray(raw.mountCodex)) {
    for (const s of raw.mountCodex) {
      if (isMountSpeciesId(s)) {
        mountCodexSet.add(s);
      }
    }
  }
  for (const m of stableMounts) {
    mountCodexSet.add(m.speciesId);
  }
  for (const bm of Object.values(heroMounts)) {
    if (bm) {
      mountCodexSet.add(bm.speciesId);
    }
  }
  const mountCodexClaimedSet = new Set<MountSpeciesId>();
  if (Array.isArray(raw.mountCodexClaimed)) {
    for (const s of raw.mountCodexClaimed) {
      if (isMountSpeciesId(s) && mountCodexSet.has(s)) {
        mountCodexClaimedSet.add(s);
      }
    }
  }
  const mountLastHarvestAt =
    typeof raw.mountLastHarvestAt === 'number' &&
    Number.isFinite(raw.mountLastHarvestAt) &&
    raw.mountLastHarvestAt > 0
      ? Math.floor(raw.mountLastHarvestAt)
      : nowSanitize;

  const rawFreeDate =
    typeof raw.mountDailyFreeSummonDate === 'string' ? raw.mountDailyFreeSummonDate : '';
  const mountDailyFreeSummonCount =
    typeof raw.mountDailyFreeSummonCount === 'number' && Number.isFinite(raw.mountDailyFreeSummonCount)
      ? Math.min(MOUNT_DAILY_FREE_SUMMON_LIMIT, Math.max(0, Math.floor(raw.mountDailyFreeSummonCount)))
      : rawFreeDate
        ? 1
        : 0;

  let saddleMigrationNotice =
    typeof raw.saddleMigrationNotice === 'string' && raw.saddleMigrationNotice.trim()
      ? raw.saddleMigrationNotice.trim()
      : undefined;
  if (legacySaddlesByUid.size > 0) {
    const giftTxt = giftedHeroMountCount > 0 ? ` · 直赠 ${giftedHeroMountCount} 匹专属契约战驹` : '';
    const catTxt = legacyCompCatalysts > 0 ? ` · 灵犀草 +${legacyCompCatalysts}` : '';
    saddleMigrationNotice = `马具已全面进化并入皇家马厩！旧版 ${legacySaddlesByUid.size} 件马具已无损转化：+${legacyCompGold} 金币 · +${legacyCompOats} 燕麦 · +${legacyCompEmblems} 徽印${catTxt}${giftTxt}`;
  } else if (!hasHeroMountsField && Object.keys(heroMounts).length > 0 && legacyCompOats > 0) {
    saddleMigrationNotice = `皇家马厩升级为「每位骑士专属坐骑契约 + 御厩共鸣保底」！已释放 4×4 繁育格并额外补发 +${legacyCompOats} 燕麦`;
  }

  // ==================== 王庭圣印星盘状态清洗 + 旧版圣徽无损迁移 ====================
  const hasAstrolabeField =
    raw.astrolabeCores !== undefined || raw.astrolabeSigils !== undefined;
  const astrolabeCoreSet = new Set<CrestCoreId>(['crest_warlord']);
  if (Array.isArray(raw.astrolabeCores)) {
    for (const c of raw.astrolabeCores) {
      if (isCrestCoreId(c)) {
        astrolabeCoreSet.add(c);
      }
    }
  }
  for (const c of legacyCrestUnlockCores) {
    astrolabeCoreSet.add(c);
  }
  const astrolabeCores = CREST_CORE_IDS.filter((c) => astrolabeCoreSet.has(c));

  const astrolabeUnlockedSlots = Math.max(
    ASTROLABE_INITIAL_UNLOCKED_SLOTS,
    Math.min(
      ASTROLABE_SLOT_COUNT,
      nonNegInt(raw.astrolabeUnlockedSlots, ASTROLABE_INITIAL_UNLOCKED_SLOTS),
    ),
  );

  const astrolabeSigils: OwnedSigilStone[] = [];
  const seenSigilUid = new Set<string>();
  if (Array.isArray(raw.astrolabeSigils)) {
    for (const entry of raw.astrolabeSigils) {
      const clean = sanitizeOwnedSigilStone(entry);
      if (clean && !seenSigilUid.has(clean.uid)) {
        seenSigilUid.add(clean.uid);
        astrolabeSigils.push(clean);
      }
    }
  } else if (!hasAstrolabeField) {
    for (const starter of createStarterSigils(nowSanitize)) {
      seenSigilUid.add(starter.uid);
      astrolabeSigils.push(starter);
    }
  }
  for (const migratedSigil of legacyCrestSigils) {
    if (!seenSigilUid.has(migratedSigil.uid)) {
      seenSigilUid.add(migratedSigil.uid);
      astrolabeSigils.push(migratedSigil);
    }
  }

  const heroAstrolabes: Partial<Record<HeroId, HeroAstrolabeLoadout>> = {};
  if (raw.heroAstrolabes && typeof raw.heroAstrolabes === 'object') {
    for (const [heroKey, rawAstro] of Object.entries(
      raw.heroAstrolabes as Record<string, unknown>,
    )) {
      if (!isHeroId(heroKey)) continue;
      const cleanAstro = sanitizeHeroAstrolabeLoadout(
        rawAstro,
        astrolabeCoreSet,
        seenSigilUid,
        astrolabeUnlockedSlots,
      );
      if (cleanAstro) {
        heroAstrolabes[heroKey] = cleanAstro;
      }
    }
  }

  // 若旧档某英雄原已装备铁匠铺圣徽，自动将其主圣徽装配到该英雄的圣印星盘中央并镶嵌前几颗迁移铭石
  for (const h of HERO_IDS) {
    const leg = legacyEquippedCrestByHero[h];
    if (!leg || heroAstrolabes[h]) continue;
    const pickedSockets: (string | null)[] = Array.from(
      { length: ASTROLABE_SLOT_COUNT },
      (_, idx) => (idx < astrolabeUnlockedSlots ? (legacyCrestSigils[idx]?.uid ?? null) : null),
    );
    heroAstrolabes[h] = {
      coreId: leg.coreId,
      sockets: pickedSockets,
      wheelStep: 0,
    };
  }

  const astrolabeStardust =
    nonNegInt(raw.astrolabeStardust, hasAstrolabeField ? 0 : 30) + legacyCrestStardust;

  let crestMigrationNotice =
    typeof raw.crestMigrationNotice === 'string' && raw.crestMigrationNotice.trim()
      ? raw.crestMigrationNotice.trim()
      : undefined;
  if (legacyCrestsByUid.size > 0) {
    crestMigrationNotice = `圣徽已独立进化为「王庭圣印星盘」！旧版 ${legacyCrestsByUid.size} 枚圣徽已无损转化：永久解锁 ${legacyCrestUnlockCores.size} 款中央徽核 · 获 ${legacyCrestSigils.length} 颗星纹铭石 · +${legacyCrestStardust} 星尘`;
  }

  return {
    version: META_SAVE_VERSION,
    trophies,
    bestTrophies,
    gold: nonNegInt(raw.gold, 0) + legacyCompGold,
    chestSlots,
    winStreak: nonNegInt(raw.winStreak, 0),
    bestStreak: Math.max(nonNegInt(raw.winStreak, 0), nonNegInt(raw.bestStreak, 0)),
    wins,
    losses,
    draws,
    unlockedHeroes,
    claimedIds: [...claimedSet],
    unlockedArmoryTechs: HOOK_TECH_IDS.filter((id) => armoryTechSet.has(id)),
    techBranches,
    disabledTechs: [...disabledSet],
    crownProgress: nonNegInt(raw.crownProgress, 0),
    chestsOpened: nonNegInt(raw.chestsOpened, 0),
    doubleVoucherCount: nonNegInt(raw.doubleVoucherCount, 0),
    titles,
    equippedTitle,
    preferredMode,
    playedPvpModes,
    wonPvpModes,
    seenHeroes: HERO_IDS.filter((h) => seenHeroSet.has(h)),
    seenPvpChoices: PVP_CHOICE_UNLOCK_ORDER.filter((c) => seenChoiceSet.has(c)),
    seenChapters: CAMPAIGN_CHAPTER_IDS.filter((c) => seenChapterSet.has(c)),
    seenLobbyTabs: validTabs.filter((t) => seenTabSet.has(t)),
    history,
    lastSettledMatchId: typeof raw.lastSettledMatchId === 'string' ? raw.lastSettledMatchId : '',
    pveRecords,
    dailyBounties: parseDailyBounties(
      raw.dailyBounties,
      bountyEligibilityFor(unlockedHeroes, playedPvpModes, pveRecords),
    ),
    kofLineup: normalizeKofLineup(
      Array.isArray(raw.kofLineup) ? raw.kofLineup : undefined,
      unlockedHeroes,
      unlockedHeroes[0] ?? 'hook',
    ),
    tutorialCompleted,
    tutorialSeen: tutorialCompleted || raw.tutorialSeen === true,
    gearInventory,
    equippedGear,
    reforgeWax: nonNegInt(raw.reforgeWax, 3),
    gearPityCounter: nonNegInt(raw.gearPityCounter, 0),
    pendingLootDraft,
    rallyRecord: parseRallyRecord(raw.rallyRecord),
    pinballRecord: parsePinballRecord(raw.pinballRecord),
    ringTiltRecord: parseRingTiltRecord(raw.ringTiltRecord),
    stableMounts,
    heroMounts,
    equippedMounts,
    mountOats: nonNegInt(raw.mountOats, hasStableField ? 0 : 8) + legacyCompOats,
    mountCatalysts: nonNegInt(raw.mountCatalysts, hasStableField ? 0 : 1) + legacyCompCatalysts,
    mountEmblems: nonNegInt(raw.mountEmblems, 0) + legacyCompEmblems,
    mountPityCount: Math.min(MOUNT_PITY_MAX, nonNegInt(raw.mountPityCount, 0)),
    mountCodex: MOUNT_SPECIES_IDS.filter((s) => mountCodexSet.has(s)),
    mountCodexClaimed: MOUNT_SPECIES_IDS.filter((s) => mountCodexClaimedSet.has(s)),
    mountLastHarvestAt,
    mountGrazingBankGold: nonNegInt(raw.mountGrazingBankGold, hasStableField ? 0 : 24),
    mountGrazingBankOats: nonNegInt(raw.mountGrazingBankOats, 0),
    mountDailyFreeSummonDate: rawFreeDate,
    mountDailyFreeSummonCount,
    ...(saddleMigrationNotice ? { saddleMigrationNotice } : {}),
    astrolabeCores,
    astrolabeUnlockedSlots,
    astrolabeStardust,
    astrolabeSigils,
    heroAstrolabes,
    ...(crestMigrationNotice ? { crestMigrationNotice } : {}),
  };
}

