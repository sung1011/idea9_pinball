import { HERO_IDS, heroZh, isHeroId, type HeroId } from '../heroes/heroIds';
import { LAST_HERO_STORAGE_KEY } from '../heroes/lastHeroId';
import {
  DAILY_BOUNTY_STAGE_IDS,
  DEFAULT_DAILY_BOUNTY_ELIGIBILITY,
  advanceDailyBountiesOnPve,
  advanceDailyBountiesOnPvp,
  buildDailyBountyBoardView,
  createFreshDailyBountyState,
  dailyBountyStageById,
  ensureDailyBountyState,
  formatDailyDateKey,
  isDailyBountyId,
  isDailyBountyStageId,
  type ClaimDailyBountyStageResult,
  type DailyBountyBoardView,
  type DailyBountyEligibility,
  type DailyBountyProgress,
  type DailyBountyStageId,
  type DailyBountyState,
  type DailyBountyView,
} from './dailyBounties';
import {
  RALLY_GHOST_MAX_POINTS,
  type RallyGhostPoint,
  type RallyPersonalRecord,
} from './ironRallyShared';
import {
  cycleKofSlotHero,
  normalizeKofLineup,
  type KofSlotIndex,
} from './kofDuel';
import { LAST_MODE_STORAGE_KEY } from './lastModeId';
import {
  isEntertainmentMode,
  isMatchModeId,
  isPveMode,
  MATCH_MODE_IDS,
  type MatchModeId,
  type PvpMatchModeId,
} from './matchMode';
import {
  PINBALL_GHOST_MAX_POINTS,
  pinballGradeForScore,
  type PinballGrade,
  type PinballPersonalRecord,
} from './royalPinballShared';
import type { RingTiltPersonalRecord } from './ringTiltShared';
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
  CHEST_SLOT_COUNT,
  CROWN_CHEST_TARGET,
  PVP_CHOICE_UNLOCK_ORDER,
  TROPHY_MILESTONES,
  arenaFloorFor,
  arenaForTrophies,
  chestSpecForArena,
  computeMatchTrophyDelta,
  crownChestGoldForArena,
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
  heroPlaystyles,
  hookTechDef,
  ROAD_ENHANCEMENT_DEFS,
  techIdsForHero,
} from './hookTech';
import {
  EMPTY_COMBAT_TECHS,
  HOOK_TECH_IDS,
  isHookTechId,
  isTechBranch,
  TECH_SAVE_KEY,
  type CombatTechSnapshot,
  type HookTechId,
  type TechBranch,
} from './techIds';
import {
  GEAR_RARITY_META,
  GEAR_SLOTS,
  GEAR_TEMPLATES,
  LEGACY_SADDLE_LINEAGE,
  compileGearModifiers,
  createPostBattleLootDraft,
  gearScoreOf,
  isGearRarity,
  isGearSlot,
  isLegacySaddleTemplateId,
  reforgeGearItem,
  rollBattleChestGear,
  rollCrownChestGear,
  rollGearItem,
  sanitizeOwnedGearItem,
  temperGearItem,
  type GearCombatModifiers,
  type GearRarity,
  type GearSlot,
  type HeroGearLoadout,
  type LootDraftSource,
  type OwnedGearItem,
  type PendingLootDraft,
} from './knightGear';
import {
  HERO_DEFAULT_MOUNT_GENE,
  MOUNT_DAILY_FREE_SUMMON_LIMIT,
  MOUNT_EMBLEM_CATALYST_COST,
  MOUNT_EMBLEM_T2_COST,
  MOUNT_GENE_DEFS,
  MOUNT_PITY_MAX,
  MOUNT_SPECIES,
  MOUNT_SPECIES_IDS,
  MOUNT_SUMMON_GOLD_COST,
  MOUNT_SUMMON_OATS_COST,
  MOUNT_TIER_META,
  STABLE_GRID_SIZE,
  compileMountModifiers,
  computeGrazingAccrual,
  computeStableResonanceTier,
  countMergeablePairs,
  createOwnedMount,
  createResonantMountForHero,
  createStarterStableMounts,
  findFirstFreeSlot,
  isMountSpeciesId,
  mountDisplayTitle,
  mountLineageForCampaignChapter,
  mountUsedSlotSet,
  resolveMountMerge,
  rollRandomBaseLineage,
  sanitizeBoundHeroMount,
  sanitizeOwnedMount,
  stableGrazingRates,
  type MergeMountsOutcome,
  type MountBaseLineage,
  type MountCombatModifiers,
  type MountSpeciesId,
  type MountTier,
  type OwnedMount,
} from './mountStable';
import type { TechStorage } from './techSave';

export const META_SAVE_KEY = 'ks.metaSave';
/** 骑士名册金币直接招募英雄售价（星穹招募：折星） */
export const ARMORY_HERO_GOLD_COST = 160;

export function isArmoryRecruitHero(hero: HeroId): boolean {
  return hero === 'prism';
}
/** v10 全服流程纪元：启动时将旧存档一次性初始化为全新初始号（初始直接进入主大厅，仅解锁【钩刺】与首关 PvP「破阵擂台」，按 破阵擂台→皇家马球→四军争霸→圣坛→八骑赏金→八杀→随机 依次解锁），后续游玩进度正常持久化保存。 */
export const META_SAVE_VERSION = 10;

export type BattleChest = {
  id: string;
  arenaIndex: number;
  chestName: string;
  durationSec: number;
  goldReward: number;
  obtainedAt: number;
  unlockStartedAt: number | null;
};

export type BattleChestSlotStatus = {
  slotIndex: number;
  state: 'empty' | 'sealed' | 'unlocking' | 'ready';
  chest: BattleChest | null;
  remainSec: number;
  progress: number;
};

export type MountDropBonus = {
  oats: number;
  catalysts: number;
  mount?: OwnedMount | null;
  note?: string;
};

export type OpenBattleChestResult = {
  ok: boolean;
  message: string;
  goldGranted: number;
  goldAfter: number;
  chestName?: string;
  gearGranted?: OwnedGearItem;
  waxGranted?: number;
  mountBonus?: MountDropBonus;
};

export type PveChapterRecord = {
  clears: number;
  bestGrade: PveGrade | '';
  bestTimeSec: number;
  urgentClears: number;
};

export type PveRunSettlement = PveChapterRecord & {
  newlyUnlockedHero?: HeroId;
  newlyUnlockedPvp?: boolean;
  lootDraft?: PendingLootDraft | null;
  mountBonus?: MountDropBonus;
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

export type NewableLobbyTabId = 'play' | 'campaign' | 'knights' | 'forge' | 'stable';

export type MetaState = {
  version: number;
  trophies: number;
  bestTrophies: number;
  gold: number;
  chestSlots: readonly (BattleChest | null)[];
  winStreak: number;
  bestStreak: number;
  wins: number;
  losses: number;
  draws: number;
  unlockedHeroes: readonly HeroId[];
  claimedIds: readonly string[];
  /** 骑士名册使用金币解锁的 24 项技能强化 ID */
  unlockedArmoryTechs: readonly HookTechId[];
  /** 每个技能强化槽选定的流派分支（'a' | 'b'，未记录默认 'a'） */
  techBranches: Readonly<Partial<Record<HookTechId, TechBranch>>>;
  disabledTechs: readonly HookTechId[];
  crownProgress: number;
  chestsOpened: number;
  doubleVoucherCount: number;
  titles: readonly string[];
  equippedTitle: string;
  preferredMode: LobbyModeChoice;
  playedPvpModes: readonly PvpMatchModeId[];
  wonPvpModes: readonly PvpMatchModeId[];
  seenHeroes: readonly HeroId[];
  seenPvpChoices: readonly PvpUnlockChoice[];
  seenChapters: readonly CampaignChapterId[];
  seenLobbyTabs: readonly NewableLobbyTabId[];
  history: readonly MatchHistoryItem[];
  lastSettledMatchId: string;
  pveRecords: Readonly<Record<string, PveChapterRecord>>;
  dailyBounties: DailyBountyState;
  kofLineup: readonly [HeroId, HeroId, HeroId];
  tutorialCompleted: boolean;
  tutorialSeen: boolean;
  /** 骑士战具军械库（枪锋 / 圣徽；马具已整体进化并入皇家马厩） */
  gearInventory: readonly OwnedGearItem[];
  /** 按英雄独立记忆的 2 槽铁匠铺战具穿戴（枪锋 / 圣徽） */
  equippedGear: Readonly<Partial<Record<HeroId, HeroGearLoadout>>>;
  /** 重铸火漆：用于铁匠铺副词条重铸、锁条洗练与淬火升品 */
  reforgeWax: number;
  /** 战后翻牌连续未出鎏金及以上品质的幸运保底计数 */
  gearPityCounter: number;
  /** 待翻开/领取的战后火漆战利品翻牌 */
  pendingLootDraft: PendingLootDraft | null;
  rallyRecord: RallyPersonalRecord;
  pinballRecord: PinballPersonalRecord;
  ringTiltRecord: RingTiltPersonalRecord;
  /** 皇家马厩 4×4 繁育牧场棋盘中的坐骑实体 */
  stableMounts: readonly OwnedMount[];
  /** 每位骑士专属结契出栏的独立战马（存储在 4×4 牧场棋盘之外，不挤占 16 格合成空间） */
  heroMounts: Readonly<Partial<Record<HeroId, OwnedMount>>>;
  /** 兼容快照：与 heroMounts 同步映射 hero -> boundMount.uid */
  equippedMounts: Readonly<Partial<Record<HeroId, string>>>;
  /** 金穗燕麦：每 2 份可在食槽呼唤 1 匹幼驹 */
  mountOats: number;
  /** 星霜灵犀草：T3+ 跨系杂交催化剂，大幅提升隐藏异变概率 */
  mountCatalysts: number;
  /** 良驹徽印：退役多余坐骑返还，可在皇家马驿定向兑换指定血统 T2 种驹或灵犀草 */
  mountEmblems: number;
  /** 跨系杂交灵犀保底计数（0..3，满 3 次后下次杂交 100% 必出异变神驹） */
  mountPityCount: number;
  /** 百骏图鉴已点亮物种列表 */
  mountCodex: readonly MountSpeciesId[];
  /** 已领取首合里程碑奖励的物种列表 */
  mountCodexClaimed: readonly MountSpeciesId[];
  /** 上次收获草场放牧收益的时间戳 */
  mountLastHarvestAt: number;
  /** 额外沉淀的待收放牧金币（含单局战后即时牧场推进） */
  mountGrazingBankGold: number;
  /** 额外沉淀的待收放牧燕麦（丰草基因） */
  mountGrazingBankOats: number;
  /** 上次领取每日免费食槽呼唤的日期键 */
  mountDailyFreeSummonDate: string;
  /** 今日已使用的免费食槽呼唤次数（上限 MOUNT_DAILY_FREE_SUMMON_LIMIT = 2） */
  mountDailyFreeSummonCount: number;
  /** 旧版马具并入皇家马厩后的一次性无损补偿提示 */
  saddleMigrationNotice?: string;
};

export type HeroEffectiveMount = {
  mount: OwnedMount | null;
  /** 是否拥有该骑士自己独立结契的专属坐骑 */
  isBound: boolean;
  /** 是否正享受「御厩共鸣」保底或阶位增幅 */
  isResonant: boolean;
  /** 局内实际生效阶位（若专属坐骑低于共鸣底线，则按共鸣底线增幅） */
  effectiveTier: MountTier | 0;
  /** 当前全营地御厩共鸣保底阶位 (0..4) */
  resonanceTier: 0 | 1 | 2 | 3 | 4;
};

export type MetaActionResult = {
  ok: boolean;
  message: string;
};

export type GearCraftResult = {
  ok: boolean;
  message: string;
  item?: OwnedGearItem;
  goldSpent: number;
  waxSpent: number;
};

export type GearSalvageResult = {
  ok: boolean;
  message: string;
  count: number;
  goldGained: number;
  waxGained: number;
};

export type ClaimLootDraftResult = {
  ok: boolean;
  message: string;
  item?: OwnedGearItem;
  goldGranted: number;
  waxGranted: number;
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
  /** 是否达成高光战勋（MVP / 连破 / 马球双响等），触发三选一暴击翻牌 */
  highFeat?: boolean;
  featReason?: string;
  kills?: number;
  damage?: number;
  deaths?: number;
  isMvp?: boolean;
  nowMs?: number;
};

export type RecordPveInput = {
  matchId: string;
  chapterId: CampaignChapterId;
  cleared: boolean;
  grade: PveGrade;
  elapsedSec: number;
  urgentCompleted: boolean;
  hero?: HeroId;
  kills?: number;
  damage?: number;
  nowMs?: number;
};

export type RecordRallyRunInput = {
  finishSec: number | null;
  bestLapSec: number | null;
  hero: HeroId;
  ghost: readonly RallyGhostPoint[];
};

export type RecordRallyRunResult = {
  isNewFinishRecord: boolean;
  isNewLapRecord: boolean;
  record: RallyPersonalRecord;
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
  newlyUnlockedPve?: boolean;
  grantedChest?: BattleChest | null;
  chestSlotIndex?: number;
  chestSlotsFull?: boolean;
  lootDraft?: PendingLootDraft | null;
  mountBonus?: MountDropBonus;
  note: string;
};

export type OpenChestResult = {
  ok: boolean;
  message: string;
  goldGranted: number;
  goldAfter: number;
  voucherGranted: number;
  bonusTitle?: string;
  gearGranted?: OwnedGearItem;
  waxGranted?: number;
  mountBonus?: MountDropBonus;
};

export type RecordPinballRunInput = {
  score: number;
  maxCombo: number;
  hero: HeroId;
  seedKey: string;
  ghost: readonly RallyGhostPoint[];
};

export type RecordPinballRunResult = {
  isNewBestScore: boolean;
  isNewDailyBest: boolean;
  record: PinballPersonalRecord;
};

export type RecordRingTiltRunInput = {
  score: number;
  maxStreak: number;
  rank: number;
  hero: HeroId;
};

export type RecordRingTiltRunResult = {
  isNewBestScore: boolean;
  record: RingTiltPersonalRecord;
};

export type HeroStyleMode = 'a' | 'b' | 'mixed';

export type MetaStore = {
  getState: () => MetaState;
  status: () => { writable: boolean; message: string };
  subscribe: (listener: () => void) => () => void;
  currentArena: () => ArenaTier;
  isPvpUnlocked: () => boolean;
  isPveUnlocked: () => boolean;
  hasWonPvpMode: (mode: MatchModeId) => boolean;
  isPvpModeFirstWinProtected: (mode: MatchModeId) => boolean;
  isPvpChoiceUnlocked: (choice: LobbyModeChoice) => boolean;
  isPvpChoiceNew: (choice: LobbyModeChoice) => boolean;
  markPvpChoiceSeen: (choice: LobbyModeChoice) => void;
  unlockedPvpChoices: () => PvpUnlockChoice[];
  pvpChoicePrerequisite: (choice: LobbyModeChoice) => PvpMatchModeId | null;
  isHeroUnlocked: (hero: HeroId) => boolean;
  unlockArmoryHero: (hero: HeroId) => MetaActionResult;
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
  isTutorialNew: () => boolean;
  markTutorialSeen: () => void;
  chestSlotStatus: (slotIndex: number, nowMs?: number) => BattleChestSlotStatus;
  hasUnlockingBattleChest: (nowMs?: number) => boolean;
  hasReadyBattleChest: (nowMs?: number) => boolean;
  startChestUnlock: (slotIndex: number, nowMs?: number) => MetaActionResult;
  openBattleChest: (slotIndex: number, nowMs?: number) => OpenBattleChestResult;
  dailyBountyBoard: (nowMs?: number) => DailyBountyBoardView;
  dailyBounties: (nowMs?: number) => DailyBountyView[];
  claimableDailyBountyCount: (nowMs?: number) => number;
  claimDailyBountyStage: (stageId: DailyBountyStageId, nowMs?: number) => ClaimDailyBountyStageResult;
  claimAllDailyBountyStages: (nowMs?: number) => ClaimDailyBountyStageResult;
  getKofLineup: (primaryHero?: HeroId) => [HeroId, HeroId, HeroId];
  cycleKofLineupSlot: (slotIndex: KofSlotIndex, primaryHero?: HeroId) => [HeroId, HeroId, HeroId];
  isTechUnlocked: (techId: HookTechId) => boolean;
  isTechEnabled: (techId: HookTechId) => boolean;
  unlockArmoryTech: (techId: HookTechId) => MetaActionResult;
  getTechBranch: (techId: HookTechId) => TechBranch;
  setTechBranch: (techId: HookTechId, branch: TechBranch) => MetaActionResult;
  getHeroStyleMode: (hero: HeroId) => HeroStyleMode;
  setHeroStyle: (hero: HeroId, branch: TechBranch) => MetaActionResult;
  isMilestoneReached: (id: string) => boolean;
  isMilestoneAffordable: (id: string) => boolean;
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
  getRallyRecord: () => RallyPersonalRecord;
  recordRallyRun: (input: RecordRallyRunInput) => RecordRallyRunResult;
  getPinballRecord: () => PinballPersonalRecord;
  recordPinballRun: (input: RecordPinballRunInput) => RecordPinballRunResult;
  getRingTiltRecord: () => RingTiltPersonalRecord;
  recordRingTiltRun: (input: RecordRingTiltRunInput) => RecordRingTiltRunResult;
  completeTutorial: () => MetaActionResult;
  /** 骑士战具三件套与皇家铁匠铺 */
  getHeroGear: (hero: HeroId) => Record<GearSlot, OwnedGearItem | null>;
  getHeroGearList: (hero: HeroId) => OwnedGearItem[];
  getHeroGearMods: (hero: HeroId) => GearCombatModifiers;
  unseenGearCount: () => number;
  markAllGearSeen: () => void;
  isGearEquippedByAny: (uid: string) => HeroId[];
  equipGear: (hero: HeroId, uid: string) => MetaActionResult;
  unequipGear: (hero: HeroId, slot: GearSlot) => MetaActionResult;
  toggleGearSubLock: (uid: string, subIndex: number) => MetaActionResult;
  reforgeGear: (uid: string, rng?: () => number) => GearCraftResult;
  temperGear: (uid: string, rng?: () => number) => GearCraftResult;
  salvageGear: (uid: string) => GearSalvageResult;
  salvageRedundantGear: () => GearSalvageResult;
  revealPendingLoot: () => PendingLootDraft | null;
  claimPendingLoot: (uid: string, equipToHero?: HeroId) => ClaimLootDraftResult;
  autoClaimPendingLoot: () => ClaimLootDraftResult;
  /** 皇家马厩 · 坐骑合成培养系统（马具全面升级为专属契约伴骑） */
  getHeroMount: (hero: HeroId) => OwnedMount | null;
  getHeroEffectiveMount: (hero: HeroId) => HeroEffectiveMount;
  getStableResonanceTier: () => 0 | 1 | 2 | 3 | 4;
  getHeroMountMods: (hero: HeroId) => MountCombatModifiers | undefined;
  isMountEquippedByAny: (uid: string) => HeroId[];
  getStableGrazingPending: (nowMs?: number) => { gold: number; oats: number; goldPerHour: number };
  remainingDailyFreeMountSummons: (nowMs?: number) => number;
  hasDailyFreeMountSummon: (nowMs?: number) => boolean;
  claimableMountCodexCount: () => number;
  mergeableMountPairCount: () => number;
  unseenMountCount: () => number;
  markAllMountsSeen: () => void;
  consumeSaddleMigrationNotice: () => string | null;
  harvestStableGrazing: (nowMs?: number) => {
    ok: boolean;
    message: string;
    goldGained: number;
    oatsGained: number;
  };
  summonStableMount: (
    payMode: 'free' | 'oats' | 'gold',
    nowMs?: number,
    rng?: () => number,
  ) => { ok: boolean; message: string; mount?: OwnedMount };
  mergeStableMounts: (
    sourceUid: string,
    targetUid: string,
    useCatalyst?: boolean,
    nowMs?: number,
    rng?: () => number,
  ) => MergeMountsOutcome;
  /** 将 4×4 繁育牧场中的坐骑直接融合进指定骑士的专属契约坐骑，原地升阶/异变 */
  mergePaddockIntoHeroMount: (
    hero: HeroId,
    sourceUid: string,
    useCatalyst?: boolean,
    nowMs?: number,
    rng?: () => number,
  ) => MergeMountsOutcome;
  moveStableMount: (uid: string, toSlot: number) => MetaActionResult;
  quickMergeStableT1: (
    nowMs?: number,
    rng?: () => number,
  ) => { ok: boolean; message: string; mergedCount: number };
  toggleMountLock: (uid: string) => MetaActionResult;
  equipHeroMount: (hero: HeroId, uid: string | null) => MetaActionResult;
  toggleHeroMountAppearance: (hero: HeroId) => MetaActionResult;
  retireStableMount: (uid: string) => {
    ok: boolean;
    message: string;
    goldGained: number;
    emblemsGained: number;
  };
  redeemStableEmblem: (
    kind: MountBaseLineage | 'catalyst',
    nowMs?: number,
    rng?: () => number,
  ) => { ok: boolean; message: string; mount?: OwnedMount };
  claimMountCodex: (speciesId: MountSpeciesId) => {
    ok: boolean;
    message: string;
    goldGained: number;
    oatsGained: number;
    catalystsGained: number;
  };
  gmGrantStablePack: () => MetaActionResult;
  gmGrantGearPack: () => MetaActionResult;
  gmAdjustTrophies: (delta: number) => MetaActionResult;
  gmAdjustGold: (delta: number) => MetaActionResult;
  gmInstantReadyChests: (nowMs?: number) => MetaActionResult;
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
  gold?: unknown;
  chestSlots?: unknown;
  winStreak?: unknown;
  bestStreak?: unknown;
  wins?: unknown;
  losses?: unknown;
  draws?: unknown;
  unlockedHeroes?: unknown;
  claimedIds?: unknown;
  unlockedArmoryTechs?: unknown;
  techBranches?: unknown;
  disabledTechs?: unknown;
  crownProgress?: unknown;
  chestsOpened?: unknown;
  doubleVoucherCount?: unknown;
  titles?: unknown;
  equippedTitle?: unknown;
  preferredMode?: unknown;
  playedPvpModes?: unknown;
  wonPvpModes?: unknown;
  seenHeroes?: unknown;
  seenPvpChoices?: unknown;
  seenChapters?: unknown;
  seenLobbyTabs?: unknown;
  history?: unknown;
  lastSettledMatchId?: unknown;
  pveRecords?: unknown;
  dailyBounties?: unknown;
  kofLineup?: unknown;
  tutorialCompleted?: unknown;
  tutorialSeen?: unknown;
  gearInventory?: unknown;
  equippedGear?: unknown;
  reforgeWax?: unknown;
  gearPityCounter?: unknown;
  pendingLootDraft?: unknown;
  rallyRecord?: unknown;
  pinballRecord?: unknown;
  ringTiltRecord?: unknown;
  stableMounts?: unknown;
  heroMounts?: unknown;
  equippedMounts?: unknown;
  mountOats?: unknown;
  mountCatalysts?: unknown;
  mountEmblems?: unknown;
  mountPityCount?: unknown;
  mountCodex?: unknown;
  mountCodexClaimed?: unknown;
  mountLastHarvestAt?: unknown;
  mountGrazingBankGold?: unknown;
  mountGrazingBankOats?: unknown;
  mountDailyFreeSummonDate?: unknown;
  mountDailyFreeSummonCount?: unknown;
  saddleMigrationNotice?: unknown;
};

function emptyChestSlots(): (BattleChest | null)[] {
  return Array.from({ length: CHEST_SLOT_COUNT }, () => null);
}

function defaultRallyRecord(): RallyPersonalRecord {
  return {
    bestFinishSec: null,
    bestLapSec: null,
    bestHero: null,
    bestGhost: [],
  };
}

function defaultPinballRecord(): PinballPersonalRecord {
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

function defaultRingTiltRecord(): RingTiltPersonalRecord {
  return {
    bestScore: 0,
    bestStreak: 0,
    wins: 0,
    championships: 0,
    bestHero: null,
    plays: 0,
  };
}

function defaultMetaState(): MetaState {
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
  };
}

function browserMetaStorage(): TechStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function memoryMetaStorage(
  initial: Record<string, string> = {},
): TechStorage & { removeItem: (key: string) => void } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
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

function bountyEligibilityFor(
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

function choiceUnlockedWith(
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

  const validTabs: readonly NewableLobbyTabId[] = ['play', 'campaign', 'knights', 'forge', 'stable'];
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
  const legacySaddlesByUid = new Map<string, LegacySaddleInfo>();
  let legacyCompGold = 0;
  let legacyCompOats = 0;
  let legacyCompEmblems = 0;
  let legacyCompCatalysts = 0;

  const gearInventory: OwnedGearItem[] = [];
  const seenGearUid = new Set<string>();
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

  const wipeLegacyAuxKeys = (): void => {
    if (!storage || !('removeItem' in storage)) {
      return;
    }
    const bag = storage as TechStorage & { removeItem?: (key: string) => void };
    if (typeof bag.removeItem !== 'function') {
      return;
    }
    for (const k of [LAST_HERO_STORAGE_KEY, LAST_MODE_STORAGE_KEY, TECH_SAVE_KEY]) {
      try {
        bag.removeItem(k);
      } catch {
        // ignore quota / readonly storage
      }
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
          if (state.saddleMigrationNotice || parsed.heroMounts === undefined) {
            try {
              storage.setItem(META_SAVE_KEY, JSON.stringify(state));
            } catch {
              // ignore readonly storage
            }
          }
        } else {
          // 低于当前全服初始化纪元（version < 9）的历史存档一律清空当前进度并初始化为新号
          state = defaultMetaState();
          wipeLegacyAuxKeys();
          try {
            storage.setItem(META_SAVE_KEY, JSON.stringify(state));
          } catch {
            // 只读存储或配额受限时保持内存态新档
          }
        }
      } catch {
        state = defaultMetaState();
        wipeLegacyAuxKeys();
        try {
          storage.setItem(META_SAVE_KEY, JSON.stringify(state));
        } catch {
          // 只读存储或配额受限时保持内存态新档
        }
      }
    } else {
      state = defaultMetaState();
      wipeLegacyAuxKeys();
      try {
        storage.setItem(META_SAVE_KEY, JSON.stringify(state));
      } catch {
        // 只读存储或配额受限时保持内存态新档
      }
    }
  }

  const isMilestoneReached = (id: string): boolean => {
    const m = milestoneById(id);
    return !!m && state.bestTrophies >= m.trophies;
  };

  const isMilestoneAffordable = (id: string): boolean => {
    const m = milestoneById(id);
    return !!m && state.gold >= m.goldCost;
  };

  const isMilestoneClaimed = (id: string): boolean => state.claimedIds.includes(id);

  const claimableMilestones = (): TrophyMilestone[] =>
    TROPHY_MILESTONES.filter(
      (m) =>
        state.bestTrophies >= m.trophies &&
        !state.claimedIds.includes(m.id) &&
        state.gold >= m.goldCost,
    );

  const chestSlotStatus = (slotIndex: number, nowMs = Date.now()): BattleChestSlotStatus => {
    if (slotIndex < 0 || slotIndex >= CHEST_SLOT_COUNT) {
      return { slotIndex, state: 'empty', chest: null, remainSec: 0, progress: 0 };
    }
    const chest = state.chestSlots[slotIndex] ?? null;
    if (!chest) {
      return { slotIndex, state: 'empty', chest: null, remainSec: 0, progress: 0 };
    }
    if (chest.unlockStartedAt === null) {
      return {
        slotIndex,
        state: 'sealed',
        chest,
        remainSec: chest.durationSec,
        progress: 0,
      };
    }
    const elapsedMs = Math.max(0, nowMs - chest.unlockStartedAt);
    const totalMs = Math.max(1, chest.durationSec * 1000);
    if (elapsedMs >= totalMs) {
      return { slotIndex, state: 'ready', chest, remainSec: 0, progress: 1 };
    }
    const remainSec = Math.max(1, Math.ceil((totalMs - elapsedMs) / 1000));
    const progress = Math.max(0, Math.min(1, elapsedMs / totalMs));
    return { slotIndex, state: 'unlocking', chest, remainSec, progress };
  };

  const hasUnlockingBattleChest = (nowMs = Date.now()): boolean => {
    for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
      if (chestSlotStatus(i, nowMs).state === 'unlocking') {
        return true;
      }
    }
    return false;
  };

  const hasReadyBattleChest = (nowMs = Date.now()): boolean => {
    for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
      if (chestSlotStatus(i, nowMs).state === 'ready') {
        return true;
      }
    }
    return false;
  };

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

  const hasAnyChapterClearsWith = (
    recs: Readonly<Record<string, PveChapterRecord>>,
  ): boolean => CAMPAIGN_CHAPTERS.some((c) => (recs[c.id]?.clears ?? 0) > 0);

  const pveUnlockedWith = (
    playedModes: readonly PvpMatchModeId[],
    recs: Readonly<Record<string, PveChapterRecord>>,
  ): boolean => playedModes.length > 0 || hasAnyChapterClearsWith(recs);

  const isPveUnlocked = (): boolean => pveUnlockedWith(state.playedPvpModes, state.pveRecords);

  const isChapterUnlockedFn = (chapterId: CampaignChapterId): boolean =>
    isPveUnlocked() && canChallengeCampaignChapter(chapterId, isChapterClearedFn);

  const isChapterNew = (chapterId: CampaignChapterId): boolean =>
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
    if (tab === 'forge') {
      return state.gearInventory.some((g) => Boolean(g.isNew));
    }
    if (tab === 'stable') {
      return (
        state.stableMounts.some((m) => Boolean(m.isNew)) ||
        Object.values(state.heroMounts).some((m) => Boolean(m?.isNew)) ||
        state.mountCodex.some((s) => !state.mountCodexClaimed.includes(s))
      );
    }
    return HERO_IDS.some((h) => isHeroNew(h));
  };

  const gearByUid = (uid: string | undefined): OwnedGearItem | null => {
    if (!uid) {
      return null;
    }
    return state.gearInventory.find((g) => g.uid === uid) ?? null;
  };

  const getHeroGear = (hero: HeroId): Record<GearSlot, OwnedGearItem | null> => {
    const loadout = state.equippedGear[hero];
    return {
      lance: gearByUid(loadout?.lance),
      crest: gearByUid(loadout?.crest),
    };
  };

  const getHeroGearList = (hero: HeroId): OwnedGearItem[] => {
    const rec = getHeroGear(hero);
    const out: OwnedGearItem[] = [];
    for (const slot of GEAR_SLOTS) {
      if (rec[slot]) {
        out.push(rec[slot]!);
      }
    }
    return out;
  };

  const getHeroGearMods = (hero: HeroId): GearCombatModifiers =>
    compileGearModifiers(getHeroGearList(hero), arenaForTrophies(state.trophies).index);

  const isGearEquippedByAny = (uid: string): HeroId[] => {
    const owners: HeroId[] = [];
    for (const h of HERO_IDS) {
      const loadout = state.equippedGear[h];
      if (loadout && (loadout.lance === uid || loadout.crest === uid)) {
        owners.push(h);
      }
    }
    return owners;
  };

  const boundHeroMountList = (
    map: Readonly<Partial<Record<HeroId, OwnedMount>>> = state.heroMounts,
  ): OwnedMount[] =>
    HERO_IDS.map((h) => map[h]).filter((m): m is OwnedMount => Boolean(m));

  const syncEquippedMountsMap = (
    map: Readonly<Partial<Record<HeroId, OwnedMount>>>,
  ): Partial<Record<HeroId, string>> => {
    const out: Partial<Record<HeroId, string>> = {};
    for (const h of HERO_IDS) {
      const bm = map[h];
      if (bm) {
        out[h] = bm.uid;
      }
    }
    return out;
  };

  const mountByUid = (uid: string | undefined): OwnedMount | null => {
    if (!uid) return null;
    return state.stableMounts.find((m) => m.uid === uid) ?? null;
  };

  const getStableResonanceTier = (): 0 | 1 | 2 | 3 | 4 =>
    computeStableResonanceTier(state.heroMounts);

  const getHeroMount = (hero: HeroId): OwnedMount | null => state.heroMounts[hero] ?? null;

  const getHeroEffectiveMount = (hero: HeroId): HeroEffectiveMount => {
    const bound = state.heroMounts[hero] ?? null;
    const resonanceTier = getStableResonanceTier();
    if (bound) {
      const boosted = resonanceTier > bound.tier;
      const effectiveTier = (boosted ? resonanceTier : bound.tier) as MountTier;
      return {
        mount: bound,
        isBound: true,
        isResonant: boosted,
        effectiveTier,
        resonanceTier,
      };
    }
    if (resonanceTier >= 1) {
      const resonant = createResonantMountForHero(hero, resonanceTier as MountTier);
      return {
        mount: resonant,
        isBound: false,
        isResonant: true,
        effectiveTier: resonanceTier as MountTier,
        resonanceTier,
      };
    }
    return {
      mount: null,
      isBound: false,
      isResonant: false,
      effectiveTier: 0,
      resonanceTier,
    };
  };

  const getHeroMountMods = (hero: HeroId): MountCombatModifiers | undefined => {
    const eff = getHeroEffectiveMount(hero);
    if (!eff.mount || eff.effectiveTier <= 0) {
      return undefined;
    }
    return compileMountModifiers(eff.mount, arenaForTrophies(state.trophies).index, {
      hero,
      preserveNativeBeast: true,
      effectiveTier: eff.effectiveTier as MountTier,
      isResonant: eff.isResonant,
    });
  };

  const isMountEquippedByAny = (uid: string): HeroId[] => {
    const owners: HeroId[] = [];
    for (const h of HERO_IDS) {
      if (state.heroMounts[h]?.uid === uid) {
        owners.push(h);
      }
    }
    return owners;
  };

  const withCodexSpecies = (
    codex: readonly MountSpeciesId[],
    speciesId: MountSpeciesId,
  ): readonly MountSpeciesId[] => {
    if (codex.includes(speciesId)) return codex;
    return MOUNT_SPECIES_IDS.filter((s) => s === speciesId || codex.includes(s));
  };

  /** 若马厩有空位则直接入栏，若满栏则折算为等值金穗燕麦（绝不吞掉战利品！） */
  const grantMountOrOats = (
    mounts: readonly OwnedMount[],
    codex: readonly MountSpeciesId[],
    opts: {
      speciesId: MountSpeciesId;
      tier: MountTier;
      nowMs: number;
      rng?: () => number;
    },
  ): {
    nextMounts: readonly OwnedMount[];
    nextCodex: readonly MountSpeciesId[];
    hatched: OwnedMount | null;
    overflowOats: number;
  } => {
    const freeSlot = findFirstFreeSlot(mountUsedSlotSet(mounts));
    if (freeSlot < 0) {
      return {
        nextMounts: mounts,
        nextCodex: codex,
        hatched: null,
        overflowOats: opts.tier >= 3 ? 6 : opts.tier === 2 ? 4 : 3,
      };
    }
    const created = createOwnedMount({
      speciesId: opts.speciesId,
      tier: opts.tier,
      slotIndex: freeSlot,
      now: opts.nowMs,
      rng: opts.rng,
      isNew: true,
    });
    return {
      nextMounts: [...mounts, created],
      nextCodex: withCodexSpecies(codex, created.speciesId),
      hatched: created,
      overflowOats: 0,
    };
  };

  const getStableGrazingPending = (nowMs = Date.now()): {
    gold: number;
    oats: number;
    goldPerHour: number;
  } => {
    const elapsed = Math.max(0, nowMs - state.mountLastHarvestAt);
    const bound = boundHeroMountList();
    const accrued = computeGrazingAccrual(state.stableMounts, elapsed, bound);
    const { goldPerHour } = stableGrazingRates(state.stableMounts, bound);
    return {
      gold: state.mountGrazingBankGold + accrued.gold,
      oats: state.mountGrazingBankOats + accrued.oats,
      goldPerHour,
    };
  };

  const pickBestCandidateFromDraft = (draft: PendingLootDraft): OwnedGearItem | null => {
    if (draft.candidates.length === 0) {
      return null;
    }
    return [...draft.candidates].sort((a, b) => gearScoreOf(b) - gearScoreOf(a))[0] ?? draft.candidates[0] ?? null;
  };

  const unlockedPvpChoices = (): PvpUnlockChoice[] =>
    PVP_CHOICE_UNLOCK_ORDER.filter((c) => isPvpChoiceUnlocked(c));

  const pvpChoicePrerequisite = (choice: LobbyModeChoice): PvpMatchModeId | null => {
    if (
      !isPvpUnlockChoice(choice) ||
      choice === 'ironRoyale' ||
      choice === 'ironRally' ||
      choice === 'bombTag' ||
      choice === 'royalPinball' ||
      choice === 'ringTilt'
    ) {
      return null;
    }
    const idx = PVP_CHOICE_UNLOCK_ORDER.indexOf(choice);
    if (idx <= 0) {
      return null;
    }
    for (let i = idx - 1; i >= 0; i -= 1) {
      const req = PVP_CHOICE_UNLOCK_ORDER[i];
      if (
        req !== 'random' &&
        req !== 'ironRoyale' &&
        req !== 'ironRally' &&
        req !== 'bombTag' &&
        req !== 'royalPinball' &&
        req !== 'ringTilt' &&
        !state.playedPvpModes.includes(req)
      ) {
        return req;
      }
    }
    return null;
  };

  const isTechUnlocked = (techId: HookTechId): boolean => {
    const m = milestoneForTech(techId);
    if (m) {
      return state.claimedIds.includes(m.id);
    }
    return state.unlockedArmoryTechs.includes(techId);
  };

  const isTechEnabled = (techId: HookTechId): boolean =>
    isTechUnlocked(techId) && !state.disabledTechs.includes(techId);

  const getTechBranch = (techId: HookTechId): TechBranch =>
    state.techBranches[techId] === 'b' ? 'b' : 'a';

  const getHeroStyleMode = (hero: HeroId): HeroStyleMode => {
    const ids = techIdsForHero(hero);
    let aCount = 0;
    let bCount = 0;
    for (const id of ids) {
      if (getTechBranch(id) === 'b') {
        bCount += 1;
      } else {
        aCount += 1;
      }
    }
    if (bCount === 0) {
      return 'a';
    }
    if (aCount === 0) {
      return 'b';
    }
    return 'mixed';
  };

  const combatTechSnapshot = (): CombatTechSnapshot => {
    const slots: Partial<Record<HookTechId, TechBranch>> = {};
    for (const id of HOOK_TECH_IDS) {
      if (isTechEnabled(id)) {
        slots[id] = getTechBranch(id);
      }
    }
    return {
      ...EMPTY_COMBAT_TECHS,
      pull: slots.hookPull != null,
      stab: slots.hookStab != null,
      shove: slots.hookShove != null,
      brake: slots.hookBrake != null,
      ringGlow: slots.ringGlow != null,
      nailArmor: slots.nailArmor != null,
      chainShield: slots.chainShield != null,
      arcStep: slots.arcStep != null,
      wellBlast: slots.wellBlast != null,
      mirrorReflect: slots.mirrorReflect != null,
      quakeLeap: slots.quakeLeap != null,
      galeBlade: slots.galeBlade != null,
      slots,
    };
  };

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
    isPveUnlocked,
    hasWonPvpMode: (mode) => !isMatchModeId(mode) || state.wonPvpModes.includes(mode),
    isPvpModeFirstWinProtected: (mode) =>
      isMatchModeId(mode) && !state.wonPvpModes.includes(mode),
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
    unlockArmoryHero(hero) {
      if (!isArmoryRecruitHero(hero)) {
        return { ok: false, message: `「${heroZh(hero)}」需通过英雄战役解锁` };
      }
      if (isHeroUnlocked(hero)) {
        return { ok: false, message: `已拥有骑士「${heroZh(hero)}」` };
      }
      if (state.gold < ARMORY_HERO_GOLD_COST) {
        return {
          ok: false,
          message: `金币不足（需 ${ARMORY_HERO_GOLD_COST} 金币，当前 ${state.gold} 金币 · PvP 开宝箱可得金币）`,
        };
      }
      const nextHeroes = HERO_IDS.filter((h) => h === hero || state.unlockedHeroes.includes(h));
      const nextSeen = state.seenHeroes.includes(hero) ? state.seenHeroes : [...state.seenHeroes, hero];
      const ok = persist({
        ...state,
        gold: state.gold - ARMORY_HERO_GOLD_COST,
        unlockedHeroes: nextHeroes,
        seenHeroes: nextSeen,
        kofLineup: normalizeKofLineup(state.kofLineup, nextHeroes, nextHeroes[0] ?? 'hook'),
      });
      return ok
        ? {
            ok: true,
            message: `消耗 ${ARMORY_HERO_GOLD_COST} 金币，已招募新骑士【${heroZh(hero)}】！`,
          }
        : { ok: false, message: statusMessage || '保存失败' };
    },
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
    isTutorialNew: () => !state.tutorialCompleted && !state.tutorialSeen,
    markTutorialSeen() {
      if (state.tutorialSeen) {
        return;
      }
      persist({ ...state, tutorialSeen: true });
    },
    chestSlotStatus,
    hasUnlockingBattleChest,
    hasReadyBattleChest,
    startChestUnlock(slotIndex, nowMs = Date.now()) {
      if (slotIndex < 0 || slotIndex >= CHEST_SLOT_COUNT) {
        return { ok: false, message: '无效宝箱位' };
      }
      const st = chestSlotStatus(slotIndex, nowMs);
      if (!st.chest || st.state === 'empty') {
        return { ok: false, message: '该宝箱位为空，PvP 获胜即可掉落段位宝箱' };
      }
      if (st.state === 'ready') {
        return { ok: false, message: `「${st.chest.chestName}」已解锁完成，点击即可开启` };
      }
      if (st.state === 'unlocking') {
        return { ok: false, message: `「${st.chest.chestName}」正在解锁倒计时中` };
      }
      if (hasUnlockingBattleChest(nowMs)) {
        return { ok: false, message: '已有其他宝箱正在解锁中，每次仅可同时解锁 1 个宝箱' };
      }
      const nextSlots = [...state.chestSlots];
      nextSlots[slotIndex] = {
        ...st.chest,
        unlockStartedAt: nowMs,
      };
      const ok = persist({
        ...state,
        chestSlots: nextSlots,
      });
      if (!ok) {
        return { ok: false, message: statusMessage || '保存失败' };
      }
      const mins = Math.max(1, Math.round(st.chest.durationSec / 60));
      return {
        ok: true,
        message: `开始解锁「${st.chest.chestName}」（耗时 ${mins} 分钟，开启可得 ${st.chest.goldReward} 金币）`,
      };
    },
    openBattleChest(slotIndex, nowMs = Date.now()) {
      if (slotIndex < 0 || slotIndex >= CHEST_SLOT_COUNT) {
        return { ok: false, message: '无效宝箱位', goldGranted: 0, goldAfter: state.gold };
      }
      const st = chestSlotStatus(slotIndex, nowMs);
      if (!st.chest || st.state === 'empty') {
        return { ok: false, message: '该宝箱位为空', goldGranted: 0, goldAfter: state.gold };
      }
      if (st.state === 'sealed') {
        const mins = Math.max(1, Math.round(st.chest.durationSec / 60));
        return {
          ok: false,
          message: `请先点击开始解锁「${st.chest.chestName}」（需 ${mins} 分钟）`,
          goldGranted: 0,
          goldAfter: state.gold,
        };
      }
      if (st.state === 'unlocking') {
        return {
          ok: false,
          message: `「${st.chest.chestName}」正在解锁中，还剩 ${st.remainSec} 秒`,
          goldGranted: 0,
          goldAfter: state.gold,
        };
      }
      const nextSlots = [...state.chestSlots];
      nextSlots[slotIndex] = null;
      const nextGold = state.gold + st.chest.goldReward;
      const drop = rollBattleChestGear(st.chest.arenaIndex, nowMs);
      const nextInventory = [drop.item, ...state.gearInventory];
      const nextWax = state.reforgeWax + drop.waxGranted;
      const baseOats = 4 + Math.min(4, st.chest.arenaIndex);
      const foalTier: MountTier = st.chest.arenaIndex >= 3 && Math.random() < 0.35 ? 2 : 1;
      const mountGrant = grantMountOrOats(state.stableMounts, state.mountCodex, {
        speciesId: rollRandomBaseLineage(),
        tier: foalTier,
        nowMs,
      });
      const totalOats = baseOats + mountGrant.overflowOats;
      const ok = persist({
        ...state,
        gold: nextGold,
        chestSlots: nextSlots,
        chestsOpened: state.chestsOpened + 1,
        gearInventory: nextInventory,
        reforgeWax: nextWax,
        stableMounts: mountGrant.nextMounts,
        mountCodex: mountGrant.nextCodex,
        mountOats: state.mountOats + totalOats,
        seenLobbyTabs: state.seenLobbyTabs.filter((t) => t !== 'forge' && t !== 'stable'),
      });
      if (!ok) {
        return {
          ok: false,
          message: statusMessage || '保存失败',
          goldGranted: 0,
          goldAfter: state.gold,
        };
      }
      const rLabel = GEAR_RARITY_META[drop.item.rarity].label;
      const gName = GEAR_TEMPLATES[drop.item.templateId].name;
      const mountText = mountGrant.hatched
        ? ` · 燕麦 +${totalOats} · 喜获 [${MOUNT_TIER_META[mountGrant.hatched.tier].short}]${mountDisplayTitle(mountGrant.hatched)}`
        : ` · 燕麦 +${totalOats}（马厩满栏自动折燕麦）`;
      return {
        ok: true,
        message: `开启「${st.chest.chestName}」！获得 ${st.chest.goldReward} 金币 · 重铸火漆 +${drop.waxGranted} · [${rLabel}]${gName}${mountText}`,
        goldGranted: st.chest.goldReward,
        goldAfter: nextGold,
        chestName: st.chest.chestName,
        gearGranted: drop.item,
        waxGranted: drop.waxGranted,
        mountBonus: {
          oats: totalOats,
          catalysts: 0,
          mount: mountGrant.hatched,
          note: mountGrant.hatched ? '已送入皇家马厩' : '马厩已满，折为燕麦',
        },
      };
    },
    dailyBountyBoard(nowMs = Date.now()) {
      const elig = bountyEligibilityFor(state.unlockedHeroes, state.playedPvpModes, state.pveRecords);
      return buildDailyBountyBoardView(ensureDailyBountyState(state.dailyBounties, nowMs, elig));
    },
    dailyBounties(nowMs = Date.now()) {
      const elig = bountyEligibilityFor(state.unlockedHeroes, state.playedPvpModes, state.pveRecords);
      return buildDailyBountyBoardView(ensureDailyBountyState(state.dailyBounties, nowMs, elig)).quests;
    },
    claimableDailyBountyCount(nowMs = Date.now()) {
      const elig = bountyEligibilityFor(state.unlockedHeroes, state.playedPvpModes, state.pveRecords);
      return buildDailyBountyBoardView(ensureDailyBountyState(state.dailyBounties, nowMs, elig))
        .claimableStageCount;
    },
    claimDailyBountyStage(stageId, nowMs = Date.now()) {
      const elig = bountyEligibilityFor(state.unlockedHeroes, state.playedPvpModes, state.pveRecords);
      const curDaily = ensureDailyBountyState(state.dailyBounties, nowMs, elig);
      const board = buildDailyBountyBoardView(curDaily);
      const stageView = board.stages.find((s) => s.id === stageId);
      if (!stageView) {
        return {
          ok: false,
          message: '未知的悬赏阶段',
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: state.gold,
          waxGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }
      if (stageView.claimed) {
        return {
          ok: false,
          message: `「${stageView.title}」阶段奖励已领取`,
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: state.gold,
          waxGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }
      if (!stageView.reached) {
        return {
          ok: false,
          message: `悬赏进度不足（需 ${stageView.threshold} 进度，当前 ${board.points}/${board.maxPoints}）`,
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: state.gold,
          waxGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }

      const nextSlots = state.chestSlots.map((c) => (c ? { ...c } : null));
      const statusOfSlot = (idx: number): { state: 'empty' | 'sealed' | 'unlocking' | 'ready'; remainSec: number } => {
        const chest = nextSlots[idx];
        if (!chest) {
          return { state: 'empty', remainSec: 0 };
        }
        if (chest.unlockStartedAt === null) {
          return { state: 'sealed', remainSec: chest.durationSec };
        }
        const elapsedMs = Math.max(0, nowMs - chest.unlockStartedAt);
        const totalMs = Math.max(1, chest.durationSec * 1000);
        if (elapsedMs >= totalMs) {
          return { state: 'ready', remainSec: 0 };
        }
        return { state: 'unlocking', remainSec: Math.max(1, Math.ceil((totalMs - elapsedMs) / 1000)) };
      };

      let remainSpeedupSec = Math.max(0, Math.floor(stageView.chestSpeedupSec));
      let speedupAppliedSec = 0;
      const spedUpChestSlots: number[] = [];
      let chestsBecameReady = 0;

      while (remainSpeedupSec > 0) {
        let targetIdx = -1;
        for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
          if (statusOfSlot(i).state === 'unlocking') {
            targetIdx = i;
            break;
          }
        }
        if (targetIdx < 0) {
          for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
            if (statusOfSlot(i).state === 'sealed') {
              targetIdx = i;
              break;
            }
          }
        }
        if (targetIdx < 0) {
          break;
        }
        const stBefore = statusOfSlot(targetIdx);
        const chest = nextSlots[targetIdx]!;
        const consumeSec = Math.min(stBefore.remainSec, remainSpeedupSec);
        const baseStart = chest.unlockStartedAt !== null ? chest.unlockStartedAt : nowMs;
        const nextStart =
          consumeSec >= stBefore.remainSec
            ? Math.max(0, nowMs - chest.durationSec * 1000)
            : Math.max(0, baseStart - consumeSec * 1000);
        nextSlots[targetIdx] = {
          ...chest,
          unlockStartedAt: nextStart,
        };
        speedupAppliedSec += consumeSec;
        remainSpeedupSec -= consumeSec;
        if (!spedUpChestSlots.includes(targetIdx)) {
          spedUpChestSlots.push(targetIdx);
        }
        if (statusOfSlot(targetIdx).state === 'ready') {
          chestsBecameReady += 1;
        } else {
          break;
        }
      }

      const nextClaimed = DAILY_BOUNTY_STAGE_IDS.filter(
        (id) => id === stageView.id || curDaily.claimedStages.includes(id),
      );
      const nextGold = state.gold + stageView.goldReward;
      const waxGranted = stageView.waxReward;
      const oatsGranted = stageView.oatReward;
      const catalystsGranted = stageView.catalystReward;
      const nextVouchers = state.doubleVoucherCount + stageView.doubleVoucher;
      const ok = persist({
        ...state,
        gold: nextGold,
        reforgeWax: state.reforgeWax + waxGranted,
        mountOats: state.mountOats + oatsGranted,
        mountCatalysts: state.mountCatalysts + catalystsGranted,
        doubleVoucherCount: nextVouchers,
        chestSlots: nextSlots,
        dailyBounties: {
          ...curDaily,
          claimedStages: nextClaimed,
        },
      });
      if (!ok) {
        return {
          ok: false,
          message: statusMessage || '保存失败',
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: state.gold,
          waxGranted: 0,
          oatsGranted: 0,
          catalystsGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }
      const rewardParts: string[] = [`+${stageView.goldReward} 金币`];
      if (waxGranted > 0) {
        rewardParts.push(`火漆 +${waxGranted}`);
      }
      if (oatsGranted > 0) {
        rewardParts.push(`燕麦 +${oatsGranted}`);
      }
      if (catalystsGranted > 0) {
        rewardParts.push(`星霜灵犀草 +${catalystsGranted}`);
      }
      if (stageView.doubleVoucher > 0) {
        rewardParts.push(`双倍奖杯券 ×${stageView.doubleVoucher}`);
      }
      const mins = Math.max(1, Math.round(stageView.chestSpeedupSec / 60));
      if (spedUpChestSlots.length === 0) {
        rewardParts.push('当前暂无待解锁宝箱');
      } else if (chestsBecameReady > 0 && spedUpChestSlots.length > chestsBecameReady) {
        rewardParts.push(`秒开 ${chestsBecameReady} 箱并顺延加速下 1 箱`);
      } else if (chestsBecameReady > 0) {
        rewardParts.push(`加速完成 ${chestsBecameReady} 个宝箱，可立即开启！`);
      } else {
        rewardParts.push(`宝箱解锁加速 ${mins} 分钟`);
      }
      return {
        ok: true,
        message: `领取 ${stageView.threshold} 进度「${stageView.title}」：${rewardParts.join(' · ')}`,
        claimedStageIds: [stageView.id],
        goldGranted: stageView.goldReward,
        goldAfter: nextGold,
        waxGranted,
        oatsGranted,
        catalystsGranted,
        voucherGranted: stageView.doubleVoucher,
        speedupAppliedSec,
        spedUpChestSlots,
        chestsBecameReady,
      };
    },
    claimAllDailyBountyStages(nowMs = Date.now()) {
      const elig = bountyEligibilityFor(state.unlockedHeroes, state.playedPvpModes, state.pveRecords);
      const curDaily = ensureDailyBountyState(state.dailyBounties, nowMs, elig);
      const board = buildDailyBountyBoardView(curDaily);
      const targets = board.stages.filter((s) => s.claimable);
      if (targets.length === 0) {
        return {
          ok: false,
          message: '当前暂无可领取的悬赏阶段奖励',
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: state.gold,
          waxGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }

      const totalGold = targets.reduce((acc, s) => acc + s.goldReward, 0);
      const totalWax = targets.reduce((acc, s) => acc + s.waxReward, 0);
      const totalOats = targets.reduce((acc, s) => acc + s.oatReward, 0);
      const totalCatalysts = targets.reduce((acc, s) => acc + s.catalystReward, 0);
      const totalVoucher = targets.reduce((acc, s) => acc + s.doubleVoucher, 0);
      const totalSpeedup = targets.reduce((acc, s) => acc + s.chestSpeedupSec, 0);
      const nextSlots = state.chestSlots.map((c) => (c ? { ...c } : null));
      const statusOfSlot = (idx: number): { state: 'empty' | 'sealed' | 'unlocking' | 'ready'; remainSec: number } => {
        const chest = nextSlots[idx];
        if (!chest) {
          return { state: 'empty', remainSec: 0 };
        }
        if (chest.unlockStartedAt === null) {
          return { state: 'sealed', remainSec: chest.durationSec };
        }
        const elapsedMs = Math.max(0, nowMs - chest.unlockStartedAt);
        const totalMs = Math.max(1, chest.durationSec * 1000);
        if (elapsedMs >= totalMs) {
          return { state: 'ready', remainSec: 0 };
        }
        return { state: 'unlocking', remainSec: Math.max(1, Math.ceil((totalMs - elapsedMs) / 1000)) };
      };

      let remainSpeedupSec = Math.max(0, Math.floor(totalSpeedup));
      let speedupAppliedSec = 0;
      const spedUpChestSlots: number[] = [];
      let chestsBecameReady = 0;

      while (remainSpeedupSec > 0) {
        let targetIdx = -1;
        for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
          if (statusOfSlot(i).state === 'unlocking') {
            targetIdx = i;
            break;
          }
        }
        if (targetIdx < 0) {
          for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
            if (statusOfSlot(i).state === 'sealed') {
              targetIdx = i;
              break;
            }
          }
        }
        if (targetIdx < 0) {
          break;
        }
        const stBefore = statusOfSlot(targetIdx);
        const chest = nextSlots[targetIdx]!;
        const consumeSec = Math.min(stBefore.remainSec, remainSpeedupSec);
        const baseStart = chest.unlockStartedAt !== null ? chest.unlockStartedAt : nowMs;
        const nextStart =
          consumeSec >= stBefore.remainSec
            ? Math.max(0, nowMs - chest.durationSec * 1000)
            : Math.max(0, baseStart - consumeSec * 1000);
        nextSlots[targetIdx] = {
          ...chest,
          unlockStartedAt: nextStart,
        };
        speedupAppliedSec += consumeSec;
        remainSpeedupSec -= consumeSec;
        if (!spedUpChestSlots.includes(targetIdx)) {
          spedUpChestSlots.push(targetIdx);
        }
        if (statusOfSlot(targetIdx).state === 'ready') {
          chestsBecameReady += 1;
        } else {
          break;
        }
      }

      const claimedIds = targets.map((t) => t.id);
      const nextClaimed = DAILY_BOUNTY_STAGE_IDS.filter(
        (id) => claimedIds.includes(id) || curDaily.claimedStages.includes(id),
      );
      const nextGold = state.gold + totalGold;
      const nextVouchers = state.doubleVoucherCount + totalVoucher;
      const ok = persist({
        ...state,
        gold: nextGold,
        reforgeWax: state.reforgeWax + totalWax,
        mountOats: state.mountOats + totalOats,
        mountCatalysts: state.mountCatalysts + totalCatalysts,
        doubleVoucherCount: nextVouchers,
        chestSlots: nextSlots,
        dailyBounties: {
          ...curDaily,
          claimedStages: nextClaimed,
        },
      });
      if (!ok) {
        return {
          ok: false,
          message: statusMessage || '保存失败',
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: state.gold,
          waxGranted: 0,
          oatsGranted: 0,
          catalystsGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }
      const parts: string[] = [`+${totalGold} 金币`];
      if (totalWax > 0) {
        parts.push(`火漆 +${totalWax}`);
      }
      if (totalOats > 0) {
        parts.push(`燕麦 +${totalOats}`);
      }
      if (totalCatalysts > 0) {
        parts.push(`星霜灵犀草 +${totalCatalysts}`);
      }
      if (totalVoucher > 0) {
        parts.push(`双倍奖杯券 ×${totalVoucher}`);
      }
      if (spedUpChestSlots.length === 0) {
        parts.push('当前暂无待解锁宝箱');
      } else if (chestsBecameReady > 0 && spedUpChestSlots.length > chestsBecameReady) {
        parts.push(`秒开 ${chestsBecameReady} 箱并顺延加速下 1 箱`);
      } else if (chestsBecameReady > 0) {
        parts.push(`加速完成 ${chestsBecameReady} 个宝箱！`);
      } else {
        parts.push(`宝箱加速 ${Math.max(1, Math.round(totalSpeedup / 60))} 分钟`);
      }
      const lastStage = dailyBountyStageById(claimedIds[claimedIds.length - 1]!);
      return {
        ok: true,
        message: `一键领取 ${targets.length} 档悬赏奖励（至 ${lastStage.threshold} 进度）：${parts.join(' · ')}`,
        claimedStageIds: claimedIds,
        goldGranted: totalGold,
        goldAfter: nextGold,
        waxGranted: totalWax,
        oatsGranted: totalOats,
        catalystsGranted: totalCatalysts,
        voucherGranted: totalVoucher,
        speedupAppliedSec,
        spedUpChestSlots,
        chestsBecameReady,
      };
    },
    getKofLineup(primaryHero) {
      return normalizeKofLineup(
        state.kofLineup,
        state.unlockedHeroes,
        primaryHero ?? state.unlockedHeroes[0] ?? 'hook',
      );
    },
    cycleKofLineupSlot(slotIndex, primaryHero) {
      const cur = normalizeKofLineup(
        state.kofLineup,
        state.unlockedHeroes,
        primaryHero ?? state.unlockedHeroes[0] ?? 'hook',
      );
      const next = cycleKofSlotHero(cur, slotIndex, state.unlockedHeroes);
      persist({
        ...state,
        kofLineup: next,
      });
      return next;
    },
    isTechUnlocked,
    isTechEnabled,
    unlockArmoryTech(techId) {
      if (!HOOK_TECH_IDS.includes(techId)) {
        return { ok: false, message: '未知强化项' };
      }
      if (isTechUnlocked(techId)) {
        return { ok: false, message: '该技能流派强化已解锁' };
      }
      const m = milestoneForTech(techId);
      if (m) {
        return {
          ok: false,
          message: `该核心强化归属荣耀大道（${m.trophies} 杯 / ${m.goldCost} 金币），请前往荣耀大道解锁`,
        };
      }
      const def = hookTechDef(techId);
      if (!isHeroUnlocked(def.hero)) {
        return { ok: false, message: `需先通关对应战役解锁「${heroZh(def.hero)}」` };
      }
      if (state.gold < def.goldCost) {
        return {
          ok: false,
          message: `金币不足（需 ${def.goldCost} 金币，当前 ${state.gold} 金币 · PvP 开宝箱可得金币）`,
        };
      }
      const nextArmory = HOOK_TECH_IDS.filter(
        (id) => id === techId || state.unlockedArmoryTechs.includes(id),
      );
      const ok = persist({
        ...state,
        gold: state.gold - def.goldCost,
        unlockedArmoryTechs: nextArmory,
      });
      return ok
        ? {
            ok: true,
            message: `消耗 ${def.goldCost} 金币，已解锁「${heroZh(def.hero)} · ${def.name}」二选一流派强化！`,
          }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    getTechBranch,
    setTechBranch(techId, branch) {
      if (!HOOK_TECH_IDS.includes(techId) || !isTechBranch(branch)) {
        return { ok: false, message: '未知流派分支' };
      }
      const def = hookTechDef(techId);
      const spec = branch === 'b' ? def.branches.b : def.branches.a;
      if (getTechBranch(techId) === branch && !state.disabledTechs.includes(techId)) {
        return { ok: true, message: `当前已是「${spec.name}」` };
      }
      const nextBranches: Partial<Record<HookTechId, TechBranch>> = {
        ...state.techBranches,
        [techId]: branch,
      };
      const nextDisabled = state.disabledTechs.filter((id) => id !== techId);
      const ok = persist({
        ...state,
        techBranches: nextBranches,
        disabledTechs: nextDisabled,
      });
      return ok
        ? { ok: true, message: `${def.name}已切换为【${spec.tag} · ${spec.name}】` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    getHeroStyleMode,
    setHeroStyle(hero, branch) {
      if (!isHeroId(hero) || !isTechBranch(branch)) {
        return { ok: false, message: '未知骑士或流派' };
      }
      const ids = techIdsForHero(hero);
      const nextBranches: Partial<Record<HookTechId, TechBranch>> = {
        ...state.techBranches,
      };
      for (const id of ids) {
        nextBranches[id] = branch;
      }
      const nextDisabled = state.disabledTechs.filter((id) => !ids.includes(id));
      const styleMeta = branch === 'b' ? heroPlaystyles(hero).b : heroPlaystyles(hero).a;
      const ok = persist({
        ...state,
        techBranches: nextBranches,
        disabledTechs: nextDisabled,
      });
      return ok
        ? { ok: true, message: `${heroZh(hero)}已切换为「${styleMeta.name}」（${styleMeta.tag}）` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    isMilestoneReached,
    isMilestoneAffordable,
    isMilestoneClaimed,
    claimableMilestones,
    claimMilestone(id) {
      const m = milestoneById(id);
      if (!m) {
        return { ok: false, message: '未知荣耀节点' };
      }
      if (state.claimedIds.includes(id)) {
        return { ok: false, message: '该节点已解锁' };
      }
      if (state.bestTrophies < m.trophies) {
        return { ok: false, message: `需达到 ${m.trophies} 荣耀杯解锁` };
      }
      if (state.gold < m.goldCost) {
        return {
          ok: false,
          message: `金币不足（需 ${m.goldCost} 金币，当前 ${state.gold} 金币 · PvP 获胜开宝箱可得金币）`,
        };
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
      const nextGold = state.gold - m.goldCost;
      const ok = persist({
        ...state,
        gold: nextGold,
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
          m.kind === 'hero' && m.hero
            ? `已解锁新骑士「${heroZh(m.hero)}」！`
            : m.goldCost > 0
              ? `消耗 ${m.goldCost} 金币，已解锁「${m.title}」！`
              : `已解锁「${m.title}」`,
      };
    },
    claimAllMilestones() {
      let runningGold = state.gold;
      const claimed = new Set(state.claimedIds);
      const nextHeroSet = new Set<HeroId>(state.unlockedHeroes);
      const titles = new Set(state.titles);
      let equipped = state.equippedTitle;
      const unlockedItems: TrophyMilestone[] = [];
      for (const m of TROPHY_MILESTONES) {
        if (state.bestTrophies >= m.trophies && !claimed.has(m.id) && runningGold >= m.goldCost) {
          runningGold -= m.goldCost;
          claimed.add(m.id);
          unlockedItems.push(m);
          if (m.kind === 'hero' && m.hero) {
            nextHeroSet.add(m.hero);
          } else if (m.kind === 'title' && m.knightTitle) {
            titles.add(m.knightTitle);
            equipped = m.knightTitle;
          }
        }
      }
      if (unlockedItems.length === 0) {
        return { ok: false, count: 0, items: [] };
      }
      const ok = persist({
        ...state,
        gold: runningGold,
        unlockedHeroes: HERO_IDS.filter((h) => nextHeroSet.has(h)),
        claimedIds: [...claimed],
        titles: [...titles],
        equippedTitle: equipped,
      });
      return { ok, count: ok ? unlockedItems.length : 0, items: ok ? unlockedItems : [] };
    },
    toggleTech(techId) {
      if (!HOOK_TECH_IDS.includes(techId)) {
        return { ok: false, message: '未知强化项' };
      }
      if (!isTechUnlocked(techId)) {
        const m = milestoneForTech(techId);
        if (m) {
          return { ok: false, message: `需达到 ${m.trophies} 荣耀杯并领取解锁` };
        }
        const def = hookTechDef(techId);
        return { ok: false, message: `需先在骑士名册消耗 ${def.goldCost} 金币解锁` };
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
          message: `还需 ${CROWN_CHEST_TARGET - state.crownProgress} 枚皇冠自动开启`,
          goldGranted: 0,
          goldAfter: state.gold,
          voucherGranted: 0,
        };
      }
      const arenaIdx = arenaForTrophies(state.trophies).index;
      const goldGranted = crownChestGoldForArena(arenaIdx);
      const nextGold = state.gold + goldGranted;
      const lockedTitle = CHEST_BONUS_TITLES.find((t) => !state.titles.includes(t));
      const nextTitles = lockedTitle ? [...state.titles, lockedTitle] : state.titles;
      const drop = rollCrownChestGear(arenaIdx);
      const nowMs = Date.now();
      const mountGrant = grantMountOrOats(state.stableMounts, state.mountCodex, {
        speciesId: rollRandomBaseLineage(),
        tier: 2,
        nowMs,
      });
      const totalOats = 6 + mountGrant.overflowOats;
      const catalystsGranted = 1;
      const ok = persist({
        ...state,
        gold: nextGold,
        crownProgress: state.crownProgress - CROWN_CHEST_TARGET,
        chestsOpened: state.chestsOpened + 1,
        doubleVoucherCount: state.doubleVoucherCount + 1,
        titles: nextTitles,
        gearInventory: [drop.item, ...state.gearInventory],
        reforgeWax: state.reforgeWax + drop.waxGranted,
        stableMounts: mountGrant.nextMounts,
        mountCodex: mountGrant.nextCodex,
        mountOats: state.mountOats + totalOats,
        mountCatalysts: state.mountCatalysts + catalystsGranted,
        seenLobbyTabs: state.seenLobbyTabs.filter((t) => t !== 'forge' && t !== 'stable'),
      });
      if (!ok) {
        return {
          ok: false,
          message: statusMessage || '保存失败',
          goldGranted: 0,
          goldAfter: state.gold,
          voucherGranted: 0,
        };
      }
      const rLabel = GEAR_RARITY_META[drop.item.rarity].label;
      const gName = GEAR_TEMPLATES[drop.item.templateId].name;
      const mountTxt = mountGrant.hatched
        ? ` · 喜获 [T2]${mountDisplayTitle(mountGrant.hatched)} · 灵犀草 +1`
        : ` · 燕麦 +${totalOats} · 灵犀草 +1`;
      return {
        ok: true,
        message: lockedTitle
          ? `皇冠宝箱开启！+${goldGranted} 金币 · 火漆 +${drop.waxGranted} · [${rLabel}]${gName}${mountTxt} · 称号「${lockedTitle}」`
          : `皇冠宝箱开启！+${goldGranted} 金币 · 火漆 +${drop.waxGranted} · [${rLabel}]${gName}${mountTxt}`,
        goldGranted,
        goldAfter: nextGold,
        voucherGranted: 1,
        bonusTitle: lockedTitle,
        gearGranted: drop.item,
        waxGranted: drop.waxGranted,
        mountBonus: {
          oats: totalOats,
          catalysts: catalystsGranted,
          mount: mountGrant.hatched,
          note: mountGrant.hatched ? '皇冠保底 T2 良驹已入栏' : '马厩已满，折为燕麦',
        },
      };
    },
    recordMatch(input) {
      let outcome: 'win' | 'loss' | 'draw' =
        input.winner === input.playerTeam ? 'win' : input.winner === 'draw' || input.winner === null ? 'draw' : 'loss';
      if (input.mode === 'royalPinball') {
        outcome =
          input.placement !== undefined
            ? input.placement <= 2
              ? 'win'
              : 'loss'
            : input.winner === input.playerTeam
              ? 'win'
              : 'draw';
      } else if (input.mode === 'ringTilt' && input.placement !== undefined) {
        outcome = input.placement <= 2 ? 'win' : 'loss';
      } else if (input.mode === 'fourTeams' && input.placement !== undefined) {
        outcome = input.placement <= 1 ? 'win' : input.placement === 2 ? 'draw' : 'loss';
      } else if (
        (input.mode === 'bounty8' ||
          input.mode === 'ironRoyale' ||
          input.mode === 'ironRally' ||
          input.mode === 'bombTag') &&
        input.placement !== undefined
      ) {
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
      const entertainment = isEntertainmentMode(input.mode);
      const curArena = arenaForTrophies(state.trophies);
      const trophy = entertainment
        ? {
            before: state.trophies,
            after: state.trophies,
            delta: 0,
            baseDelta: 0,
            streakBonus: 0,
            voucherBonus: 0,
            consumedVoucher: false,
            nextWinStreak: state.winStreak,
            arenaBefore: curArena,
            arenaAfter: curArena,
            promoted: false,
            floorProtected: false,
            floor: arenaFloorFor(state.trophies),
          }
        : computeMatchTrophyDelta({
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
      const wasPveUnlocked = isPveUnlocked();
      const playedSet = new Set<PvpMatchModeId>(state.playedPvpModes);
      if (isMatchModeId(input.mode)) {
        playedSet.add(input.mode);
      }
      const nextPlayed = MATCH_MODE_IDS.filter((m) => playedSet.has(m));
      const wonSet = new Set<PvpMatchModeId>(state.wonPvpModes);
      if (outcome === 'win' && isMatchModeId(input.mode)) {
        wonSet.add(input.mode);
      }
      const nextWon = MATCH_MODE_IDS.filter((m) => wonSet.has(m));
      const newlyUnlockedPve = !wasPveUnlocked && pveUnlockedWith(nextPlayed, state.pveRecords);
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
      const wakeTabs = new Set<NewableLobbyTabId>();
      if (newlyUnlockedPvpChoice) {
        wakeTabs.add('play');
      }
      if (newlyUnlockedPve) {
        wakeTabs.add('campaign');
      }
      const nextSeenTabs =
        wakeTabs.size > 0
          ? state.seenLobbyTabs.filter((t) => !wakeTabs.has(t))
          : state.seenLobbyTabs;

      const nowMs =
        typeof input.nowMs === 'number' && Number.isFinite(input.nowMs) ? Math.floor(input.nowMs) : Date.now();
      const nextChestSlots = [...state.chestSlots];
      let grantedChest: BattleChest | null = null;
      let chestSlotIndex: number | undefined;
      let chestSlotsFull = false;
      if (outcome === 'win') {
        const emptyIdx = nextChestSlots.findIndex((s) => s === null);
        if (emptyIdx >= 0) {
          const spec = chestSpecForArena(trophy.arenaBefore.index);
          grantedChest = {
            id: `chest_${input.matchId || nowMs}_${emptyIdx}`,
            arenaIndex: spec.arenaIndex,
            chestName: spec.chestName,
            durationSec: spec.unlockDurationSec,
            goldReward: spec.goldReward,
            obtainedAt: nowMs,
            unlockStartedAt: null,
          };
          nextChestSlots[emptyIdx] = grantedChest;
          chestSlotIndex = emptyIdx;
        } else {
          chestSlotsFull = true;
        }
      }

      const historyItem: MatchHistoryItem = {
        matchId: input.matchId,
        mode: input.mode,
        hero: input.hero,
        outcome,
        delta: trophy.delta,
        trophiesAfter: trophy.after,
        scoreText: input.scoreText,
        at: nowMs,
      };
      const bountyAdvance = advanceDailyBountiesOnPvp(state.dailyBounties, {
        mode: input.mode,
        hero: input.hero,
        outcome,
        crownEarned,
        scoreText: input.scoreText,
        kills: input.kills,
        damage: input.damage,
        deaths: input.deaths,
        isMvp: input.isMvp,
        winStreakAfter: trophy.nextWinStreak,
        nowMs,
        eligibility: bountyEligibilityFor(state.unlockedHeroes, state.playedPvpModes, state.pveRecords),
      });
      // 若上一局残留未领的翻牌，先静默收编最高品，确保战利品永不丢失
      let carryingInventory = [...state.gearInventory];
      let carryingWax = state.reforgeWax;
      if (state.pendingLootDraft && !state.pendingLootDraft.claimedUid) {
        const autoItem = pickBestCandidateFromDraft(state.pendingLootDraft);
        if (autoItem) {
          carryingInventory = [autoItem, ...carryingInventory];
          carryingWax += state.pendingLootDraft.bonusWax;
        }
      }
      const draftSource: LootDraftSource =
        input.highFeat && outcome === 'win'
          ? 'pvp_feat'
          : outcome === 'win'
            ? 'pvp_win'
            : 'pvp_loss';
      const { draft: lootDraft, nextPity } = createPostBattleLootDraft({
        matchId: input.matchId,
        arenaIndex: trophy.arenaBefore.index,
        source: draftSource,
        pityCounter: state.gearPityCounter,
        featReason: input.featReason,
        nowMs,
      });
      const baseOats = draftSource === 'pvp_feat' ? 5 : draftSource === 'pvp_win' ? 4 : 3;
      const shouldDropFoal =
        draftSource === 'pvp_feat' || (draftSource === 'pvp_win' && Math.random() < 0.65);
      const foalTier: MountTier = draftSource === 'pvp_feat' && Math.random() < 0.35 ? 2 : 1;
      const mountDrop = shouldDropFoal
        ? grantMountOrOats(state.stableMounts, state.mountCodex, {
            speciesId: rollRandomBaseLineage(),
            tier: foalTier,
            nowMs,
          })
        : {
            nextMounts: state.stableMounts,
            nextCodex: state.mountCodex,
            hatched: null,
            overflowOats: 0,
          };
      const matchOats = baseOats + mountDrop.overflowOats;
      const boundForGraze = boundHeroMountList();
      const { goldPerHour, bountifulCount } = stableGrazingRates(mountDrop.nextMounts, boundForGraze);
      const pastureTickGold =
        mountDrop.nextMounts.length + boundForGraze.length > 0
          ? Math.max(4, Math.round(goldPerHour * 0.12))
          : 0;
      const pastureTickOats = bountifulCount > 0 && outcome === 'win' ? 1 : 0;
      const mountBonus: MountDropBonus = {
        oats: matchOats,
        catalysts: 0,
        mount: mountDrop.hatched,
        note: mountDrop.hatched
          ? `已入栏 [${MOUNT_TIER_META[mountDrop.hatched.tier].short}]${mountDisplayTitle(mountDrop.hatched)}`
          : shouldDropFoal
            ? '马厩已满，幼驹已折算为金穗燕麦'
            : undefined,
      };
      const nextState: MetaState = {
        ...state,
        trophies: trophy.after,
        bestTrophies: nextBest,
        chestSlots: nextChestSlots,
        winStreak: trophy.nextWinStreak,
        bestStreak: Math.max(state.bestStreak, trophy.nextWinStreak),
        wins: state.wins + (outcome === 'win' ? 1 : 0),
        losses: state.losses + (outcome === 'loss' ? 1 : 0),
        draws: state.draws + (outcome === 'draw' ? 1 : 0),
        crownProgress: nextCrown,
        doubleVoucherCount: nextVouchers,
        playedPvpModes: nextPlayed,
        wonPvpModes: nextWon,
        seenHeroes: nextSeenHeroes,
        seenPvpChoices: nextSeenChoices,
        seenLobbyTabs: mountDrop.hatched
          ? nextSeenTabs.filter((t) => t !== 'stable')
          : nextSeenTabs,
        history: [historyItem, ...state.history].slice(0, 10),
        lastSettledMatchId: input.matchId,
        dailyBounties: bountyAdvance.next,
        gearInventory: carryingInventory,
        reforgeWax: carryingWax,
        gearPityCounter: nextPity,
        pendingLootDraft: lootDraft,
        stableMounts: mountDrop.nextMounts,
        mountCodex: mountDrop.nextCodex,
        mountOats: state.mountOats + matchOats,
        mountGrazingBankGold: state.mountGrazingBankGold + pastureTickGold,
        mountGrazingBankOats: state.mountGrazingBankOats + pastureTickOats,
      };
      const ok = persist(nextState);
      const nextClaimable = claimableMilestones().length;
      const newlyClaimable = Math.max(0, nextClaimable - prevClaimable);

      const parts: string[] = [];
      if (entertainment) {
        parts.push('娱乐玩法 · 不扣荣耀杯');
      } else {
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
      }
      if (grantedChest) {
        parts.push(
          `获得「${grantedChest.chestName}」（解锁需 ${Math.max(1, Math.round(grantedChest.durationSec / 60))} 分钟 · +${grantedChest.goldReward} 金币）`,
        );
      } else if (chestSlotsFull) {
        parts.push('宝箱位已满 (4/4)');
      }
      if (newlyUnlockedPve && newlyUnlockedPvpChoice) {
        parts.push(`已开启「英雄战役」与新模式「${pvpChoiceLabel(newlyUnlockedPvpChoice)}」`);
      } else if (newlyUnlockedPve) {
        parts.push('已开启「英雄战役」');
      } else if (newlyUnlockedPvpChoice) {
        parts.push(`已解锁新模式「${pvpChoiceLabel(newlyUnlockedPvpChoice)}」`);
      }
      if (bountyAdvance.newlyReachedStages > 0) {
        parts.push(`悬赏阶段奖励可领 +${bountyAdvance.newlyReachedStages}`);
      } else if (bountyAdvance.pointsGained > 0) {
        parts.push(`悬赏进度 +${bountyAdvance.pointsGained}`);
      }
      parts.push(
        mountDrop.hatched
          ? `马厩附赠 燕麦 +${matchOats} · [${MOUNT_TIER_META[mountDrop.hatched.tier].short}]${mountDisplayTitle(mountDrop.hatched)}`
          : `马厩附赠 燕麦 +${matchOats}`,
      );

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
        newlyUnlockedPve: newlyUnlockedPve || undefined,
        grantedChest,
        chestSlotIndex,
        chestSlotsFull: chestSlotsFull || undefined,
        lootDraft,
        mountBonus,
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
      const nextUnlockedHeroes = HERO_IDS.filter((h) => nextHeroSet.has(h));
      const pveBountyAdvance = advanceDailyBountiesOnPve(state.dailyBounties, {
        cleared: input.cleared,
        grade: input.grade,
        hero: input.hero ?? chapter.hero,
        kills: input.kills,
        damage: input.damage,
        nowMs: input.nowMs,
        eligibility: bountyEligibilityFor(state.unlockedHeroes, state.playedPvpModes, state.pveRecords),
      });
      let carryingInventory = [...state.gearInventory];
      let carryingWax = state.reforgeWax;
      if (state.pendingLootDraft && !state.pendingLootDraft.claimedUid) {
        const autoItem = pickBestCandidateFromDraft(state.pendingLootDraft);
        if (autoItem) {
          carryingInventory = [autoItem, ...carryingInventory];
          carryingWax += state.pendingLootDraft.bonusWax;
        }
      }
      const pveArenaTier = Math.max(arenaForTrophies(state.trophies).index, Math.min(4, Math.floor(chIdx / 2)));
      const pveNowMs = input.nowMs ?? Date.now();
      const { draft: pveLootDraft, nextPity } = createPostBattleLootDraft({
        matchId: input.matchId,
        arenaIndex: pveArenaTier,
        source: input.grade === 'S' ? 'pve_s' : 'pve_clear',
        pityCounter: state.gearPityCounter,
        featReason: input.grade === 'S' ? `${chapter.chapterNum} S 级战功` : undefined,
        nowMs: pveNowMs,
      });
      const firstClear = prev.clears === 0;
      const firstS = prev.bestGrade !== 'S' && input.grade === 'S';
      const chapterLineage = mountLineageForCampaignChapter(input.chapterId);
      const rewardTier: MountTier | null = firstS ? 3 : firstClear ? 2 : null;
      const pveMountGrant = rewardTier
        ? grantMountOrOats(state.stableMounts, state.mountCodex, {
            speciesId: chapterLineage,
            tier: rewardTier,
            nowMs: pveNowMs,
          })
        : {
            nextMounts: state.stableMounts,
            nextCodex: state.mountCodex,
            hatched: null,
            overflowOats: 0,
          };
      const pveOats = (input.grade === 'S' ? 3 : 2) + pveMountGrant.overflowOats;
      const pveCatalysts = firstS ? 1 : 0;
      const { goldPerHour: pveGph } = stableGrazingRates(pveMountGrant.nextMounts);
      const pvePastureGold =
        pveMountGrant.nextMounts.length > 0 ? Math.max(4, Math.round(pveGph * 0.12)) : 0;
      if (pveMountGrant.hatched) {
        wakeTabs.add('stable');
      }
      const pveMountBonus: MountDropBonus = {
        oats: pveOats,
        catalysts: pveCatalysts,
        mount: pveMountGrant.hatched,
        note: pveMountGrant.hatched
          ? firstS
            ? `S 级首达特赐 [${MOUNT_TIER_META[pveMountGrant.hatched.tier].short}]${mountDisplayTitle(pveMountGrant.hatched)}`
            : `章节首通特赐 [${MOUNT_TIER_META[pveMountGrant.hatched.tier].short}]${mountDisplayTitle(pveMountGrant.hatched)}`
          : undefined,
      };
      persist({
        ...state,
        unlockedHeroes: nextUnlockedHeroes,
        crownProgress: state.crownProgress + 1,
        lastSettledMatchId: input.matchId,
        seenChapters: nextSeenChapters,
        seenLobbyTabs: state.seenLobbyTabs.filter((t) => !wakeTabs.has(t)),
        pveRecords: nextPveRecords,
        dailyBounties: pveBountyAdvance.next,
        kofLineup: normalizeKofLineup(state.kofLineup, nextUnlockedHeroes, chapter.hero),
        gearInventory: carryingInventory,
        reforgeWax: carryingWax,
        gearPityCounter: nextPity,
        pendingLootDraft: pveLootDraft,
        stableMounts: pveMountGrant.nextMounts,
        mountCodex: pveMountGrant.nextCodex,
        mountOats: state.mountOats + pveOats,
        mountCatalysts: state.mountCatalysts + pveCatalysts,
        mountGrazingBankGold: state.mountGrazingBankGold + pvePastureGold,
      });
      return {
        ...nextRec,
        newlyUnlockedHero: !wasHeroUnlocked ? chapter.hero : undefined,
        newlyUnlockedPvp: !wasPvpUnlocked && nextHeroSet.size > 0,
        lootDraft: pveLootDraft,
        mountBonus: pveMountBonus,
      };
    },
    completeTutorial() {
      if (state.tutorialCompleted && state.tutorialSeen) {
        return { ok: true, message: '新手引导已完成' };
      }
      const ok = persist({
        ...state,
        tutorialCompleted: true,
        tutorialSeen: true,
      });
      return ok
        ? { ok: true, message: '已完成新手实战引导' }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    getHeroGear,
    getHeroGearList,
    getHeroGearMods,
    unseenGearCount: () => state.gearInventory.filter((g) => Boolean(g.isNew)).length,
    markAllGearSeen() {
      if (!state.gearInventory.some((g) => g.isNew) && state.seenLobbyTabs.includes('forge')) {
        return;
      }
      persist({
        ...state,
        gearInventory: state.gearInventory.map((g) => (g.isNew ? { ...g, isNew: false } : g)),
        seenLobbyTabs: state.seenLobbyTabs.includes('forge')
          ? state.seenLobbyTabs
          : [...state.seenLobbyTabs, 'forge'],
      });
    },
    isGearEquippedByAny,
    equipGear(hero, uid) {
      if (!isHeroId(hero)) {
        return { ok: false, message: '未知骑士' };
      }
      const item = gearByUid(uid);
      if (!item) {
        return { ok: false, message: '未找到该战具' };
      }
      const prevLoadout = state.equippedGear[hero] ?? {};
      const nextLoadout: HeroGearLoadout = { ...prevLoadout, [item.slot]: item.uid };
      const nextEquipped = { ...state.equippedGear, [hero]: nextLoadout };
      const nextInventory = item.isNew
        ? state.gearInventory.map((g) => (g.uid === item.uid ? { ...g, isNew: false } : g))
        : state.gearInventory;
      const ok = persist({
        ...state,
        equippedGear: nextEquipped,
        gearInventory: nextInventory,
      });
      const tpl = GEAR_TEMPLATES[item.templateId];
      return ok
        ? { ok: true, message: `${heroZh(hero)}已装备 [${GEAR_RARITY_META[item.rarity].label}]${tpl.name}` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    unequipGear(hero, slot) {
      if (!isHeroId(hero) || !isGearSlot(slot)) {
        return { ok: false, message: '无效部位' };
      }
      const prevLoadout = state.equippedGear[hero];
      if (!prevLoadout || !prevLoadout[slot]) {
        return { ok: false, message: '该部位当前未装备战具' };
      }
      const nextLoadout: HeroGearLoadout = { ...prevLoadout };
      delete nextLoadout[slot];
      const nextEquipped = { ...state.equippedGear, [hero]: nextLoadout };
      const ok = persist({ ...state, equippedGear: nextEquipped });
      return ok
        ? { ok: true, message: `已卸下${heroZh(hero)}的${slot === 'lance' ? '枪锋' : '圣徽'}` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    toggleGearSubLock(uid, subIndex) {
      const item = gearByUid(uid);
      if (!item) {
        return { ok: false, message: '未找到该战具' };
      }
      if (GEAR_RARITY_META[item.rarity].subCount < 2) {
        return { ok: false, message: '仅「鎏金 / 皇家传奇」双词条战具支持锁条重铸' };
      }
      if (!Number.isInteger(subIndex) || subIndex < 0 || subIndex >= item.subStats.length) {
        return { ok: false, message: '无效词条序号' };
      }
      const nextLock = item.lockedSubIndex === subIndex ? undefined : subIndex;
      const nextInventory = state.gearInventory.map((g) =>
        g.uid === uid ? { ...g, lockedSubIndex: nextLock, isNew: false } : g,
      );
      const ok = persist({ ...state, gearInventory: nextInventory });
      return ok
        ? { ok: true, message: nextLock === undefined ? '已解除副词条锁定' : '已锁定该条副词条（下次重铸将保留）' }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    reforgeGear(uid, rng = Math.random) {
      const item = gearByUid(uid);
      if (!item) {
        return { ok: false, message: '未找到该战具', goldSpent: 0, waxSpent: 0 };
      }
      const rm = GEAR_RARITY_META[item.rarity];
      if (rm.subCount <= 0) {
        return {
          ok: false,
          message: '生铁品质暂无副词条，请先「淬火升品」至精钢以上再重铸',
          goldSpent: 0,
          waxSpent: 0,
        };
      }
      const hasLock =
        rm.subCount >= 2 &&
        item.lockedSubIndex !== undefined &&
        item.lockedSubIndex >= 0 &&
        item.lockedSubIndex < item.subStats.length;
      const goldCost = rm.reforgeGold + (hasLock ? rm.lockExtraGold : 0);
      const waxCost = rm.reforgeWax + (hasLock ? rm.lockExtraWax : 0);
      if (state.gold < goldCost) {
        return {
          ok: false,
          message: `金币不足（重铸需 ${goldCost} 金币，当前 ${state.gold} 金币）`,
          goldSpent: 0,
          waxSpent: 0,
        };
      }
      if (state.reforgeWax < waxCost) {
        return {
          ok: false,
          message: `重铸火漆不足（需 ${waxCost} 枚，当前 ${state.reforgeWax} 枚 · 熔炼战具/开箱/每日悬赏可得）`,
          goldSpent: 0,
          waxSpent: 0,
        };
      }
      const forged = reforgeGearItem(item, hasLock ? item.lockedSubIndex : undefined, rng);
      const nextInventory = state.gearInventory.map((g) => (g.uid === uid ? forged : g));
      const ok = persist({
        ...state,
        gold: state.gold - goldCost,
        reforgeWax: state.reforgeWax - waxCost,
        gearInventory: nextInventory,
      });
      return ok
        ? {
            ok: true,
            message: hasLock
              ? `锁条重铸成功！保留锁定词条并重锻其余词条（-${goldCost} 金币 · -${waxCost} 火漆）`
              : `副词条重铸成功！（-${goldCost} 金币 · -${waxCost} 火漆）`,
            item: forged,
            goldSpent: goldCost,
            waxSpent: waxCost,
          }
        : { ok: false, message: statusMessage || '保存失败', goldSpent: 0, waxSpent: 0 };
    },
    temperGear(uid, rng = Math.random) {
      const item = gearByUid(uid);
      if (!item) {
        return { ok: false, message: '未找到该战具', goldSpent: 0, waxSpent: 0 };
      }
      const rm = GEAR_RARITY_META[item.rarity];
      if (!rm.temperNext) {
        return { ok: false, message: '已达最高「皇家传奇」品质，无需继续升品', goldSpent: 0, waxSpent: 0 };
      }
      if (state.gold < rm.temperGold) {
        return {
          ok: false,
          message: `金币不足（淬火升品需 ${rm.temperGold} 金币，当前 ${state.gold} 金币）`,
          goldSpent: 0,
          waxSpent: 0,
        };
      }
      if (state.reforgeWax < rm.temperWax) {
        return {
          ok: false,
          message: `重铸火漆不足（淬火升品需 ${rm.temperWax} 枚，当前 ${state.reforgeWax} 枚）`,
          goldSpent: 0,
          waxSpent: 0,
        };
      }
      const tempered = temperGearItem(item, rng);
      if (!tempered) {
        return { ok: false, message: '无法继续升品', goldSpent: 0, waxSpent: 0 };
      }
      const nextInventory = state.gearInventory.map((g) => (g.uid === uid ? tempered : g));
      const ok = persist({
        ...state,
        gold: state.gold - rm.temperGold,
        reforgeWax: state.reforgeWax - rm.temperWax,
        gearInventory: nextInventory,
      });
      const nextLabel = GEAR_RARITY_META[tempered.rarity].label;
      const gName = GEAR_TEMPLATES[tempered.templateId].name;
      return ok
        ? {
            ok: true,
            message: `淬火成功！「${gName}」晋升为【${nextLabel}】品质！`,
            item: tempered,
            goldSpent: rm.temperGold,
            waxSpent: rm.temperWax,
          }
        : { ok: false, message: statusMessage || '保存失败', goldSpent: 0, waxSpent: 0 };
    },
    salvageGear(uid) {
      const item = gearByUid(uid);
      if (!item) {
        return { ok: false, message: '未找到该战具', count: 0, goldGained: 0, waxGained: 0 };
      }
      const owners = isGearEquippedByAny(uid);
      if (owners.length > 0) {
        return {
          ok: false,
          message: `该战具正由 ${owners.map((h) => heroZh(h)).join('、')} 装备中，请先卸下再熔炼`,
          count: 0,
          goldGained: 0,
          waxGained: 0,
        };
      }
      const rm = GEAR_RARITY_META[item.rarity];
      const nextInventory = state.gearInventory.filter((g) => g.uid !== uid);
      const ok = persist({
        ...state,
        gold: state.gold + rm.salvageGold,
        reforgeWax: state.reforgeWax + rm.salvageWax,
        gearInventory: nextInventory,
      });
      return ok
        ? {
            ok: true,
            message: `熔炼完成！获得 +${rm.salvageGold} 金币 · 重铸火漆 +${rm.salvageWax}`,
            count: 1,
            goldGained: rm.salvageGold,
            waxGained: rm.salvageWax,
          }
        : { ok: false, message: statusMessage || '保存失败', count: 0, goldGained: 0, waxGained: 0 };
    },
    salvageRedundantGear() {
      // 保留所有已装备件 + 每种模板评分最高的 1 件（且不自动熔炼皇家传奇），一键熔炼其余冗余件
      const keepUids = new Set<string>();
      for (const h of HERO_IDS) {
        const l = state.equippedGear[h];
        if (l?.lance) keepUids.add(l.lance);
        if (l?.crest) keepUids.add(l.crest);
      }
      const bestByTemplate = new Map<string, OwnedGearItem>();
      for (const item of state.gearInventory) {
        if (item.rarity === 'royal') {
          keepUids.add(item.uid);
        }
        const prev = bestByTemplate.get(item.templateId);
        if (!prev || gearScoreOf(item) > gearScoreOf(prev)) {
          bestByTemplate.set(item.templateId, item);
        }
      }
      for (const best of bestByTemplate.values()) {
        keepUids.add(best.uid);
      }
      const toMelt = state.gearInventory.filter((g) => !keepUids.has(g.uid));
      if (toMelt.length === 0) {
        return {
          ok: false,
          message: '暂无可安全熔炼的冗余低品战具（已保护已装备件、传奇件与各款最佳件）',
          count: 0,
          goldGained: 0,
          waxGained: 0,
        };
      }
      let goldGained = 0;
      let waxGained = 0;
      for (const item of toMelt) {
        const rm = GEAR_RARITY_META[item.rarity];
        goldGained += rm.salvageGold;
        waxGained += rm.salvageWax;
      }
      const nextInventory = state.gearInventory.filter((g) => keepUids.has(g.uid));
      const ok = persist({
        ...state,
        gold: state.gold + goldGained,
        reforgeWax: state.reforgeWax + waxGained,
        gearInventory: nextInventory,
      });
      return ok
        ? {
            ok: true,
            message: `一键熔炼 ${toMelt.length} 件冗余战具：获得 +${goldGained} 金币 · 重铸火漆 +${waxGained}`,
            count: toMelt.length,
            goldGained,
            waxGained,
          }
        : { ok: false, message: statusMessage || '保存失败', count: 0, goldGained: 0, waxGained: 0 };
    },
    revealPendingLoot() {
      if (!state.pendingLootDraft) {
        return null;
      }
      if (state.pendingLootDraft.revealed) {
        return state.pendingLootDraft;
      }
      const nextDraft: PendingLootDraft = { ...state.pendingLootDraft, revealed: true };
      persist({ ...state, pendingLootDraft: nextDraft });
      return nextDraft;
    },
    claimPendingLoot(uid, equipToHero) {
      const draft = state.pendingLootDraft;
      if (!draft || draft.claimedUid) {
        return { ok: false, message: '当前暂无待领战利品', goldGranted: 0, waxGranted: 0 };
      }
      const picked = draft.candidates.find((c) => c.uid === uid) ?? pickBestCandidateFromDraft(draft);
      if (!picked) {
        return { ok: false, message: '战利品卡无效', goldGranted: 0, waxGranted: 0 };
      }
      const itemToStore: OwnedGearItem = equipToHero ? { ...picked, isNew: false } : { ...picked, isNew: true };
      const nextInventory = [itemToStore, ...state.gearInventory];
      const nextEquipped = { ...state.equippedGear };
      if (equipToHero && isHeroId(equipToHero)) {
        nextEquipped[equipToHero] = { ...(nextEquipped[equipToHero] ?? {}), [itemToStore.slot]: itemToStore.uid };
      }
      const ok = persist({
        ...state,
        gold: state.gold + draft.bonusGold,
        reforgeWax: state.reforgeWax + draft.bonusWax,
        gearInventory: nextInventory,
        equippedGear: nextEquipped,
        pendingLootDraft: null,
        seenLobbyTabs: equipToHero
          ? state.seenLobbyTabs
          : state.seenLobbyTabs.filter((t) => t !== 'forge'),
      });
      const rLabel = GEAR_RARITY_META[itemToStore.rarity].label;
      const gName = GEAR_TEMPLATES[itemToStore.templateId].name;
      return ok
        ? {
            ok: true,
            message: equipToHero
              ? `已收编并装备 [${rLabel}]${gName}（+${draft.bonusGold} 金币 · +${draft.bonusWax} 火漆）`
              : `已将 [${rLabel}]${gName} 收入铁匠铺（+${draft.bonusGold} 金币 · +${draft.bonusWax} 火漆）`,
            item: itemToStore,
            goldGranted: draft.bonusGold,
            waxGranted: draft.bonusWax,
          }
        : { ok: false, message: statusMessage || '保存失败', goldGranted: 0, waxGranted: 0 };
    },
    autoClaimPendingLoot() {
      const draft = state.pendingLootDraft;
      if (!draft || draft.claimedUid) {
        return { ok: false, message: '无待领战利品', goldGranted: 0, waxGranted: 0 };
      }
      const best = pickBestCandidateFromDraft(draft);
      if (!best) {
        return { ok: false, message: '无战利品可领', goldGranted: 0, waxGranted: 0 };
      }
      const itemToStore: OwnedGearItem = { ...best, isNew: true };
      const ok = persist({
        ...state,
        gold: state.gold + draft.bonusGold,
        reforgeWax: state.reforgeWax + draft.bonusWax,
        gearInventory: [itemToStore, ...state.gearInventory],
        pendingLootDraft: null,
        seenLobbyTabs: state.seenLobbyTabs.filter((t) => t !== 'forge'),
      });
      return ok
        ? {
            ok: true,
            message: `已自动收编 [${GEAR_RARITY_META[itemToStore.rarity].label}]${GEAR_TEMPLATES[itemToStore.templateId].name}`,
            item: itemToStore,
            goldGranted: draft.bonusGold,
            waxGranted: draft.bonusWax,
          }
        : { ok: false, message: '保存失败', goldGranted: 0, waxGranted: 0 };
    },
    getHeroMount,
    getHeroEffectiveMount,
    getStableResonanceTier,
    getHeroMountMods,
    isMountEquippedByAny,
    getStableGrazingPending,
    remainingDailyFreeMountSummons(nowMs = Date.now()) {
      const today = formatDailyDateKey(nowMs);
      const used = state.mountDailyFreeSummonDate === today ? state.mountDailyFreeSummonCount : 0;
      return Math.max(0, MOUNT_DAILY_FREE_SUMMON_LIMIT - used);
    },
    hasDailyFreeMountSummon(nowMs = Date.now()) {
      const today = formatDailyDateKey(nowMs);
      const used = state.mountDailyFreeSummonDate === today ? state.mountDailyFreeSummonCount : 0;
      return used < MOUNT_DAILY_FREE_SUMMON_LIMIT;
    },
    claimableMountCodexCount() {
      return state.mountCodex.filter((s) => !state.mountCodexClaimed.includes(s)).length;
    },
    mergeableMountPairCount() {
      return countMergeablePairs(state.stableMounts, boundHeroMountList());
    },
    unseenMountCount() {
      return (
        state.stableMounts.filter((m) => Boolean(m.isNew)).length +
        boundHeroMountList().filter((m) => Boolean(m.isNew)).length
      );
    },
    markAllMountsSeen() {
      const hasNewPaddock = state.stableMounts.some((m) => m.isNew);
      const hasNewBound = boundHeroMountList().some((m) => m.isNew);
      if (!hasNewPaddock && !hasNewBound && state.seenLobbyTabs.includes('stable')) {
        return;
      }
      const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {};
      for (const h of HERO_IDS) {
        const bm = state.heroMounts[h];
        if (bm) {
          nextHeroMounts[h] = bm.isNew ? { ...bm, isNew: false } : bm;
        }
      }
      persist({
        ...state,
        stableMounts: state.stableMounts.map((m) => (m.isNew ? { ...m, isNew: false } : m)),
        heroMounts: nextHeroMounts,
        seenLobbyTabs: state.seenLobbyTabs.includes('stable')
          ? state.seenLobbyTabs
          : [...state.seenLobbyTabs, 'stable'],
      });
    },
    consumeSaddleMigrationNotice() {
      const msg = state.saddleMigrationNotice ?? null;
      if (!msg) return null;
      const next = { ...state };
      delete next.saddleMigrationNotice;
      persist(next);
      return msg;
    },
    harvestStableGrazing(nowMs = Date.now()) {
      const pending = getStableGrazingPending(nowMs);
      if (pending.gold <= 0 && pending.oats <= 0) {
        return { ok: false, message: '草场尚在放牧积蓄中，稍后再来收获', goldGained: 0, oatsGained: 0 };
      }
      const ok = persist({
        ...state,
        gold: state.gold + pending.gold,
        mountOats: state.mountOats + pending.oats,
        mountLastHarvestAt: nowMs,
        mountGrazingBankGold: 0,
        mountGrazingBankOats: 0,
      });
      if (!ok) {
        return { ok: false, message: statusMessage || '保存失败', goldGained: 0, oatsGained: 0 };
      }
      const oatStr = pending.oats > 0 ? ` · 金穗燕麦 +${pending.oats}` : '';
      return {
        ok: true,
        message: `放牧大丰收！获得 +${pending.gold} 金币${oatStr}`,
        goldGained: pending.gold,
        oatsGained: pending.oats,
      };
    },
    summonStableMount(payMode, nowMs = Date.now(), rng = Math.random) {
      const freeSlot = findFirstFreeSlot(mountUsedSlotSet(state.stableMounts));
      if (freeSlot < 0) {
        return { ok: false, message: `牧场已满 (${STABLE_GRID_SIZE}/${STABLE_GRID_SIZE})，请先合成或退役多余坐骑` };
      }
      const today = formatDailyDateKey(nowMs);
      const usedToday = state.mountDailyFreeSummonDate === today ? state.mountDailyFreeSummonCount : 0;
      let nextGold = state.gold;
      let nextOats = state.mountOats;
      let nextFreeDate = state.mountDailyFreeSummonDate;
      let nextFreeCount = state.mountDailyFreeSummonCount;

      if (payMode === 'free') {
        if (usedToday >= MOUNT_DAILY_FREE_SUMMON_LIMIT) {
          return { ok: false, message: `今日 ${MOUNT_DAILY_FREE_SUMMON_LIMIT} 次免费召驹已领完，可用燕麦或金币继续呼唤` };
        }
        nextFreeDate = today;
        nextFreeCount = usedToday + 1;
      } else if (payMode === 'oats') {
        if (state.mountOats < MOUNT_SUMMON_OATS_COST) {
          return { ok: false, message: `金穗燕麦不足（需 ${MOUNT_SUMMON_OATS_COST} 份，当前 ${state.mountOats}）` };
        }
        nextOats = state.mountOats - MOUNT_SUMMON_OATS_COST;
      } else {
        if (state.gold < MOUNT_SUMMON_GOLD_COST) {
          return { ok: false, message: `金币不足（需 ${MOUNT_SUMMON_GOLD_COST} 金币）` };
        }
        nextGold = state.gold - MOUNT_SUMMON_GOLD_COST;
      }

      const species = rollRandomBaseLineage(rng);
      const tier: MountTier = rng() < 0.18 ? 2 : 1;
      const summoned = createOwnedMount({
        speciesId: species,
        tier,
        slotIndex: freeSlot,
        now: nowMs,
        rng,
        isNew: true,
      });
      const ok = persist({
        ...state,
        gold: nextGold,
        mountOats: nextOats,
        mountDailyFreeSummonDate: nextFreeDate,
        mountDailyFreeSummonCount: nextFreeCount,
        stableMounts: [...state.stableMounts, summoned],
        mountCodex: withCodexSpecies(state.mountCodex, summoned.speciesId),
      });
      if (!ok) {
        return { ok: false, message: statusMessage || '保存失败' };
      }
      const geneName = MOUNT_GENE_DEFS[summoned.primaryGene].name;
      return {
        ok: true,
        message: `呼唤成功！迎来 [${MOUNT_TIER_META[summoned.tier].short}]${mountDisplayTitle(summoned)}（${geneName}）`,
        mount: summoned,
      };
    },
    mergePaddockIntoHeroMount(hero, sourceUid, useCatalyst = false, nowMs = Date.now(), rng = Math.random) {
      if (!isHeroId(hero)) {
        return { ok: false, message: '未知骑士' };
      }
      const source = mountByUid(sourceUid);
      const target = state.heroMounts[hero];
      if (!source || !target) {
        return { ok: false, message: '未找到可融合的牧场坐骑或骑士专属坐骑' };
      }
      const wantCatalyst = useCatalyst && state.mountCatalysts > 0;
      const remaining = state.stableMounts.filter((m) => m.uid !== source.uid);
      const freeSlotForBonus = findFirstFreeSlot(mountUsedSlotSet(remaining));
      const resolved = resolveMountMerge({
        source,
        target,
        pityCount: state.mountPityCount,
        useCatalyst: wantCatalyst,
        freeSlotForBonus,
        now: nowMs,
        rng,
      });
      if (!resolved.preview.canMerge || !resolved.resultMount) {
        return { ok: false, message: resolved.preview.reason ?? '当前两匹坐骑无法融合升阶' };
      }
      const actuallyUsedCatalyst = resolved.preview.mode === 'hybrid' && wantCatalyst;
      const upgradedBound: OwnedMount = {
        ...resolved.resultMount,
        slotIndex: -1,
        isNew: false,
      };
      const nextMounts: OwnedMount[] = [...remaining];
      if (resolved.bonusMount) {
        nextMounts.push(resolved.bonusMount);
      }
      const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {
        ...state.heroMounts,
        [hero]: upgradedBound,
      };
      const hadCodexBefore = state.mountCodex.includes(upgradedBound.speciesId);
      let nextCodex = withCodexSpecies(state.mountCodex, upgradedBound.speciesId);
      if (resolved.bonusMount) {
        nextCodex = withCodexSpecies(nextCodex, resolved.bonusMount.speciesId);
      }
      const ok = persist({
        ...state,
        stableMounts: nextMounts,
        heroMounts: nextHeroMounts,
        equippedMounts: syncEquippedMountsMap(nextHeroMounts),
        mountPityCount: resolved.nextPityCount,
        mountCatalysts: Math.max(0, state.mountCatalysts - (actuallyUsedCatalyst ? 1 : 0)),
        mountCodex: nextCodex,
      });
      if (!ok) {
        return { ok: false, message: statusMessage || '保存失败' };
      }
      const title = mountDisplayTitle(upgradedBound);
      const tShort = MOUNT_TIER_META[upgradedBound.tier].short;
      const bonusTxt = resolved.bonusMount ? ' · 触发【早熟】额外返还 1 匹幼驹！' : '';
      const msg = resolved.mutated
        ? `${heroZh(hero)} 契约神兽血脉异变！晋升 [${tShort}]${title}！${bonusTxt}`
        : resolved.preview.mode === 'hybrid'
          ? `${heroZh(hero)} 契约坐骑秘典融育升阶为 [${tShort}]${title}（灵犀保底 ${resolved.nextPityCount}/${MOUNT_PITY_MAX}）${bonusTxt}`
          : `${heroZh(hero)} 专属坐骑融合升阶为 [${tShort}]${title}！${bonusTxt}`;
      return {
        ok: true,
        message: msg,
        resultMount: upgradedBound,
        mutated: resolved.mutated,
        precociousBonusMount: resolved.bonusMount,
        usedCatalyst: actuallyUsedCatalyst,
        codexUnlocked: !hadCodexBefore,
      };
    },
    mergeStableMounts(sourceUid, targetUid, useCatalyst = false, nowMs = Date.now(), rng = Math.random) {
      // 若 targetUid 指向某位骑士的离格专属契约坐骑，自动路由至原地融合升阶
      const boundTargetHero = HERO_IDS.find((h) => state.heroMounts[h]?.uid === targetUid);
      if (boundTargetHero) {
        const source = mountByUid(sourceUid);
        const target = state.heroMounts[boundTargetHero]!;
        if (!source) {
          return { ok: false, message: '未找到待融合的牧场坐骑' };
        }
        const wantCatalyst = useCatalyst && state.mountCatalysts > 0;
        const remaining = state.stableMounts.filter((m) => m.uid !== source.uid);
        const freeSlotForBonus = findFirstFreeSlot(mountUsedSlotSet(remaining));
        const resolved = resolveMountMerge({
          source,
          target,
          pityCount: state.mountPityCount,
          useCatalyst: wantCatalyst,
          freeSlotForBonus,
          now: nowMs,
          rng,
        });
        if (!resolved.preview.canMerge || !resolved.resultMount) {
          return { ok: false, message: resolved.preview.reason ?? '当前两匹坐骑无法合成' };
        }
        const actuallyUsedCatalyst = resolved.preview.mode === 'hybrid' && wantCatalyst;
        const upgradedBound: OwnedMount = { ...resolved.resultMount, slotIndex: -1, isNew: false };
        const nextMounts = resolved.bonusMount ? [...remaining, resolved.bonusMount] : remaining;
        const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {
          ...state.heroMounts,
          [boundTargetHero]: upgradedBound,
        };
        const hadCodexBefore = state.mountCodex.includes(upgradedBound.speciesId);
        let nextCodex = withCodexSpecies(state.mountCodex, upgradedBound.speciesId);
        if (resolved.bonusMount) {
          nextCodex = withCodexSpecies(nextCodex, resolved.bonusMount.speciesId);
        }
        const ok = persist({
          ...state,
          stableMounts: nextMounts,
          heroMounts: nextHeroMounts,
          equippedMounts: syncEquippedMountsMap(nextHeroMounts),
          mountPityCount: resolved.nextPityCount,
          mountCatalysts: Math.max(0, state.mountCatalysts - (actuallyUsedCatalyst ? 1 : 0)),
          mountCodex: nextCodex,
        });
        if (!ok) {
          return { ok: false, message: statusMessage || '保存失败' };
        }
        const title = mountDisplayTitle(upgradedBound);
        const tShort = MOUNT_TIER_META[upgradedBound.tier].short;
        const bonusTxt = resolved.bonusMount ? ' · 触发【早熟】额外返还 1 匹幼驹！' : '';
        return {
          ok: true,
          message: resolved.mutated
            ? `${heroZh(boundTargetHero)} 契约神兽异变！诞下 [${tShort}]${title}！${bonusTxt}`
            : `${heroZh(boundTargetHero)} 专属坐骑融合升阶为 [${tShort}]${title}！${bonusTxt}`,
          resultMount: upgradedBound,
          mutated: resolved.mutated,
          precociousBonusMount: resolved.bonusMount,
          usedCatalyst: actuallyUsedCatalyst,
          codexUnlocked: !hadCodexBefore,
        };
      }

      const source = mountByUid(sourceUid);
      const target = mountByUid(targetUid);
      if (!source || !target) {
        return { ok: false, message: '未找到待合成的坐骑' };
      }
      const wantCatalyst = useCatalyst && state.mountCatalysts > 0;
      const usedSlotsAfter = mountUsedSlotSet(state.stableMounts.filter((m) => m.uid !== source.uid));
      const freeSlotForBonus = findFirstFreeSlot(usedSlotsAfter);
      const resolved = resolveMountMerge({
        source,
        target,
        pityCount: state.mountPityCount,
        useCatalyst: wantCatalyst,
        freeSlotForBonus,
        now: nowMs,
        rng,
      });
      if (!resolved.preview.canMerge || !resolved.resultMount) {
        return { ok: false, message: resolved.preview.reason ?? '当前两匹坐骑无法合成' };
      }
      const actuallyUsedCatalyst = resolved.preview.mode === 'hybrid' && wantCatalyst;
      const remaining = state.stableMounts.filter((m) => m.uid !== source.uid && m.uid !== target.uid);
      const nextMounts: OwnedMount[] = [...remaining, resolved.resultMount];
      if (resolved.bonusMount) {
        nextMounts.push(resolved.bonusMount);
      }
      const hadCodexBefore = state.mountCodex.includes(resolved.resultMount.speciesId);
      let nextCodex = withCodexSpecies(state.mountCodex, resolved.resultMount.speciesId);
      if (resolved.bonusMount) {
        nextCodex = withCodexSpecies(nextCodex, resolved.bonusMount.speciesId);
      }
      const ok = persist({
        ...state,
        stableMounts: nextMounts,
        mountPityCount: resolved.nextPityCount,
        mountCatalysts: Math.max(0, state.mountCatalysts - (actuallyUsedCatalyst ? 1 : 0)),
        mountCodex: nextCodex,
      });
      if (!ok) {
        return { ok: false, message: statusMessage || '保存失败' };
      }
      const title = mountDisplayTitle(resolved.resultMount);
      const tShort = MOUNT_TIER_META[resolved.resultMount.tier].short;
      const bonusTxt = resolved.bonusMount ? ` · 触发【早熟】额外返还 1 匹幼驹！` : '';
      const msg = resolved.mutated
        ? `血脉共鸣异变！诞下稀世神兽 [${tShort}]${title}！${bonusTxt}`
        : resolved.preview.mode === 'hybrid'
          ? `秘典融育升阶为 [${tShort}]${title}（灵犀保底 ${resolved.nextPityCount}/${MOUNT_PITY_MAX}）${bonusTxt}`
          : `合成进化成功！获得 [${tShort}]${title}${bonusTxt}`;
      return {
        ok: true,
        message: msg,
        resultMount: resolved.resultMount,
        mutated: resolved.mutated,
        precociousBonusMount: resolved.bonusMount,
        usedCatalyst: actuallyUsedCatalyst,
        codexUnlocked: !hadCodexBefore,
      };
    },
    moveStableMount(uid, toSlot) {
      const targetSlot = Math.floor(toSlot);
      if (targetSlot < 0 || targetSlot >= STABLE_GRID_SIZE) {
        return { ok: false, message: '无效牧场格位' };
      }
      const source = mountByUid(uid);
      if (!source) {
        return { ok: false, message: '未找到坐骑' };
      }
      if (source.slotIndex === targetSlot) {
        return { ok: true, message: '位置未变' };
      }
      const occupant = state.stableMounts.find((m) => m.slotIndex === targetSlot);
      const nextMounts = state.stableMounts.map((m) => {
        if (m.uid === source.uid) {
          return { ...m, slotIndex: targetSlot };
        }
        if (occupant && m.uid === occupant.uid) {
          return { ...m, slotIndex: source.slotIndex };
        }
        return m;
      });
      const ok = persist({ ...state, stableMounts: nextMounts });
      return ok ? { ok: true, message: '已调整牧场站位' } : { ok: false, message: '保存失败' };
    },
    quickMergeStableT1(nowMs = Date.now(), rng = Math.random) {
      const working = [...state.stableMounts];
      let nextCodex = state.mountCodex;
      let mergedCount = 0;

      // 仅自动合并牧场内未锁定的同系 T1 幼驹，保留 T2+ 与策略决策权
      let progressed = true;
      while (progressed) {
        progressed = false;
        for (let i = 0; i < working.length; i += 1) {
          const a = working[i];
          if (a.tier !== 1 || a.locked) continue;
          const j = working.findIndex(
            (b, idx) => idx > i && b.tier === 1 && !b.locked && b.speciesId === a.speciesId,
          );
          if (j < 0) continue;
          const b = working[j];
          const used = mountUsedSlotSet(working.filter((m) => m.uid !== b.uid));
          const resolved = resolveMountMerge({
            source: b,
            target: a,
            pityCount: state.mountPityCount,
            useCatalyst: false,
            freeSlotForBonus: findFirstFreeSlot(used),
            now: nowMs + mergedCount * 3,
            rng,
          });
          if (!resolved.resultMount) continue;
          working.splice(j, 1);
          working.splice(i, 1, resolved.resultMount);
          if (resolved.bonusMount) {
            working.push(resolved.bonusMount);
          }
          nextCodex = withCodexSpecies(nextCodex, resolved.resultMount.speciesId);
          mergedCount += 1;
          progressed = true;
          break;
        }
      }
      if (mergedCount === 0) {
        return { ok: false, message: '当前没有可一键快合的未锁定同系 T1 幼驹', mergedCount: 0 };
      }
      const ok = persist({
        ...state,
        stableMounts: working,
        mountCodex: nextCodex,
      });
      return ok
        ? { ok: true, message: `一键快合完成！共合出 ${mergedCount} 匹 T2 良驹`, mergedCount }
        : { ok: false, message: '保存失败', mergedCount: 0 };
    },
    toggleMountLock(uid) {
      const m = mountByUid(uid);
      if (m) {
        const nextLocked = !m.locked;
        const ok = persist({
          ...state,
          stableMounts: state.stableMounts.map((item) =>
            item.uid === uid ? { ...item, locked: nextLocked, isNew: false } : item,
          ),
        });
        return ok
          ? { ok: true, message: nextLocked ? `已上锁「${mountDisplayTitle(m)}」，防止误合与误退役` : `已解锁「${mountDisplayTitle(m)}」` }
          : { ok: false, message: '保存失败' };
      }
      const ownerHero = HERO_IDS.find((h) => state.heroMounts[h]?.uid === uid);
      if (ownerHero) {
        const bm = state.heroMounts[ownerHero]!;
        const nextLocked = !bm.locked;
        const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {
          ...state.heroMounts,
          [ownerHero]: { ...bm, locked: nextLocked, isNew: false },
        };
        const ok = persist({ ...state, heroMounts: nextHeroMounts });
        return ok
          ? { ok: true, message: nextLocked ? `已上锁「${mountDisplayTitle(bm)}」` : `已解锁「${mountDisplayTitle(bm)}」` }
          : { ok: false, message: '保存失败' };
      }
      return { ok: false, message: '未找到坐骑' };
    },
    equipHeroMount(hero, uid) {
      if (!isHeroId(hero)) return { ok: false, message: '未知骑士' };
      const prevBound = state.heroMounts[hero] ?? null;

      // 解契回栏：移回 4×4 繁育牧场空位
      if (!uid) {
        if (!prevBound) {
          return { ok: true, message: `${heroZh(hero)} 当前已使用本命默认战兽` };
        }
        const freeSlot = findFirstFreeSlot(mountUsedSlotSet(state.stableMounts));
        if (freeSlot < 0) {
          return {
            ok: false,
            message: `4×4 繁育牧场已满 (${STABLE_GRID_SIZE}/${STABLE_GRID_SIZE})，请先合成或退役 1 匹牧场坐骑再解契回栏`,
          };
        }
        const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = { ...state.heroMounts };
        delete nextHeroMounts[hero];
        const returned: OwnedMount = { ...prevBound, slotIndex: freeSlot, isNew: false };
        const ok = persist({
          ...state,
          stableMounts: [...state.stableMounts, returned],
          heroMounts: nextHeroMounts,
          equippedMounts: syncEquippedMountsMap(nextHeroMounts),
        });
        return ok
          ? { ok: true, message: `${heroZh(hero)} 已解契，「${mountDisplayTitle(prevBound)}」已回到 4×4 牧场` }
          : { ok: false, message: '保存失败' };
      }

      if (prevBound && prevBound.uid === uid) {
        return { ok: true, message: `${heroZh(hero)} 已与该坐骑缔结专属契约` };
      }
      const otherOwner = HERO_IDS.find((h) => h !== hero && state.heroMounts[h]?.uid === uid);
      if (otherOwner) {
        return {
          ok: false,
          message: `该坐骑已与「${heroZh(otherOwner)}」缔结专属契约，请先解契回栏后再结契`,
        };
      }
      const m = mountByUid(uid);
      if (!m) return { ok: false, message: '牧场中未找到该坐骑' };

      // 结契出栏（若该英雄已有旧契约马，则与新马原子互换站位，哪怕 16/16 满栏也能秒换！）
      const nextMounts = state.stableMounts.filter((item) => item.uid !== m.uid);
      if (prevBound) {
        nextMounts.push({ ...prevBound, slotIndex: m.slotIndex, isNew: false });
      }
      const nextBound: OwnedMount = { ...m, slotIndex: -1, isNew: false };
      const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {
        ...state.heroMounts,
        [hero]: nextBound,
      };
      const prevRes = computeStableResonanceTier(state.heroMounts);
      const nextRes = computeStableResonanceTier(nextHeroMounts);
      const ok = persist({
        ...state,
        stableMounts: nextMounts,
        heroMounts: nextHeroMounts,
        equippedMounts: syncEquippedMountsMap(nextHeroMounts),
      });
      if (!ok) return { ok: false, message: '保存失败' };
      const resTip = nextRes > prevRes ? ` · 御厩共鸣升至 T${nextRes}！` : '';
      return {
        ok: true,
        message: prevBound
          ? `${heroZh(hero)} 已换契 [${MOUNT_TIER_META[m.tier].short}]${mountDisplayTitle(m)}（旧骑已回栏）${resTip}`
          : `${heroZh(hero)} 已与 [${MOUNT_TIER_META[m.tier].short}]${mountDisplayTitle(m)} 缔结专属契约（已腾出牧场格）！${resTip}`,
      };
    },
    toggleHeroMountAppearance(hero) {
      if (!isHeroId(hero)) return { ok: false, message: '未知骑士' };
      const bm = state.heroMounts[hero];
      if (!bm) {
        return { ok: false, message: `${heroZh(hero)} 尚未缔结专属坐骑契约` };
      }
      const nextUseSpecies = !bm.useSpeciesSprite;
      const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {
        ...state.heroMounts,
        [hero]: { ...bm, useSpeciesSprite: nextUseSpecies },
      };
      const ok = persist({ ...state, heroMounts: nextHeroMounts });
      return ok
        ? {
            ok: true,
            message: nextUseSpecies
              ? `${heroZh(hero)} 局内已切换为「幻化异兽形态」（${MOUNT_SPECIES[bm.speciesId].name}）`
              : `${heroZh(hero)} 局内已恢复「本命战兽形态」（保留血脉甲饰与光翼）`,
          }
        : { ok: false, message: '保存失败' };
    },
    retireStableMount(uid) {
      const m = mountByUid(uid);
      if (!m) {
        const ownerHero = HERO_IDS.find((h) => state.heroMounts[h]?.uid === uid);
        if (ownerHero) {
          return {
            ok: false,
            message: `该坐骑正与「${heroZh(ownerHero)}」缔结契约，请先点击「解契回栏」后再退役`,
            goldGained: 0,
            emblemsGained: 0,
          };
        }
        return { ok: false, message: '未找到坐骑', goldGained: 0, emblemsGained: 0 };
      }
      if (m.locked) {
        return { ok: false, message: '该坐骑已上锁，请先解锁后再送往马驿退役', goldGained: 0, emblemsGained: 0 };
      }
      const meta = MOUNT_TIER_META[m.tier];
      const hybridMul = MOUNT_SPECIES[m.speciesId].isHybrid ? 1.5 : 1;
      const goldGained = Math.round(meta.retireGold * hybridMul);
      const emblemsGained = Math.round(meta.retireEmblems * hybridMul);
      const ok = persist({
        ...state,
        gold: state.gold + goldGained,
        mountEmblems: state.mountEmblems + emblemsGained,
        stableMounts: state.stableMounts.filter((item) => item.uid !== uid),
      });
      return ok
        ? {
            ok: true,
            message: `「${mountDisplayTitle(m)}」光荣退役！返还 +${goldGained} 金币 · 良驹徽印 +${emblemsGained}`,
            goldGained,
            emblemsGained,
          }
        : { ok: false, message: '保存失败', goldGained: 0, emblemsGained: 0 };
    },
    redeemStableEmblem(kind, nowMs = Date.now(), rng = Math.random) {
      if (kind === 'catalyst') {
        if (state.mountEmblems < MOUNT_EMBLEM_CATALYST_COST) {
          return { ok: false, message: `良驹徽印不足（需 ${MOUNT_EMBLEM_CATALYST_COST} 枚）` };
        }
        const ok = persist({
          ...state,
          mountEmblems: state.mountEmblems - MOUNT_EMBLEM_CATALYST_COST,
          mountCatalysts: state.mountCatalysts + 1,
        });
        return ok
          ? { ok: true, message: '马驿兑换成功！获得 星霜灵犀草 ×1' }
          : { ok: false, message: '保存失败' };
      }
      if (state.mountEmblems < MOUNT_EMBLEM_T2_COST) {
        return { ok: false, message: `良驹徽印不足（需 ${MOUNT_EMBLEM_T2_COST} 枚）` };
      }
      const freeSlot = findFirstFreeSlot(mountUsedSlotSet(state.stableMounts));
      if (freeSlot < 0) {
        return { ok: false, message: `牧场已满 (${STABLE_GRID_SIZE}/${STABLE_GRID_SIZE})，请先腾出空位` };
      }
      const created = createOwnedMount({
        speciesId: kind,
        tier: 2,
        slotIndex: freeSlot,
        now: nowMs,
        rng,
        isNew: true,
      });
      const ok = persist({
        ...state,
        mountEmblems: state.mountEmblems - MOUNT_EMBLEM_T2_COST,
        stableMounts: [...state.stableMounts, created],
        mountCodex: withCodexSpecies(state.mountCodex, created.speciesId),
      });
      return ok
        ? { ok: true, message: `马驿定向兑换成功！迎来 [T2]${mountDisplayTitle(created)}`, mount: created }
        : { ok: false, message: '保存失败' };
    },
    claimMountCodex(speciesId) {
      if (!state.mountCodex.includes(speciesId)) {
        return { ok: false, message: '尚未解锁该坐骑物种图鉴', goldGained: 0, oatsGained: 0, catalystsGained: 0 };
      }
      if (state.mountCodexClaimed.includes(speciesId)) {
        return { ok: false, message: '该物种图鉴奖励已领取', goldGained: 0, oatsGained: 0, catalystsGained: 0 };
      }
      const spec = MOUNT_SPECIES[speciesId];
      const ok = persist({
        ...state,
        gold: state.gold + spec.codexGold,
        mountOats: state.mountOats + spec.codexOats,
        mountCatalysts: state.mountCatalysts + spec.codexCatalysts,
        mountCodexClaimed: MOUNT_SPECIES_IDS.filter(
          (s) => s === speciesId || state.mountCodexClaimed.includes(s),
        ),
      });
      if (!ok) {
        return { ok: false, message: '保存失败', goldGained: 0, oatsGained: 0, catalystsGained: 0 };
      }
      const extra = spec.codexCatalysts > 0 ? ` · 灵犀草 +${spec.codexCatalysts}` : '';
      return {
        ok: true,
        message: `领取「${spec.name}」图鉴赏赐：+${spec.codexGold} 金币 · 燕麦 +${spec.codexOats}${extra}`,
        goldGained: spec.codexGold,
        oatsGained: spec.codexOats,
        catalystsGained: spec.codexCatalysts,
      };
    },
    gmGrantStablePack() {
      const now = Date.now();
      const used = mountUsedSlotSet(state.stableMounts);
      const nextMounts = [...state.stableMounts];
      let nextCodex = state.mountCodex;
      const samples: Array<{
        speciesId: MountSpeciesId;
        tier: MountTier;
        primaryGene: import('./mountStable').MountGeneId;
        secondaryGene?: import('./mountStable').MountGeneId;
      }> = [
        { speciesId: 'phoenix_gryphon', tier: 5, primaryGene: 'fiery', secondaryGene: 'keen' },
        { speciesId: 'magma_rhino', tier: 4, primaryGene: 'steady', secondaryGene: 'valiant' },
        { speciesId: 'ember', tier: 3, primaryGene: 'pureblood' },
        { speciesId: 'gale', tier: 3, primaryGene: 'precocious' },
        { speciesId: 'iron', tier: 3, primaryGene: 'lucky' },
        { speciesId: 'frost', tier: 3, primaryGene: 'bountiful' },
      ];
      let added = 0;
      for (const s of samples) {
        const slot = findFirstFreeSlot(used);
        if (slot < 0) break;
        used.add(slot);
        const created = createOwnedMount({
          speciesId: s.speciesId,
          tier: s.tier,
          slotIndex: slot,
          primaryGene: s.primaryGene,
          secondaryGene: s.secondaryGene,
          now: now + added,
          isNew: true,
        });
        nextMounts.push(created);
        nextCodex = withCodexSpecies(nextCodex, created.speciesId);
        added += 1;
      }
      const ok = persist({
        ...state,
        stableMounts: nextMounts,
        mountCodex: nextCodex,
        mountOats: state.mountOats + 24,
        mountCatalysts: state.mountCatalysts + 5,
        mountEmblems: state.mountEmblems + 30,
        mountGrazingBankGold: state.mountGrazingBankGold + 180,
        seenLobbyTabs: state.seenLobbyTabs.filter((t) => t !== 'stable'),
      });
      return ok
        ? { ok: true, message: `皇家御厩大礼包已送达！+${added} 匹高阶/异变神驹 · 燕麦 +24 · 灵犀草 +5 · 徽印 +30！` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    gmGrantGearPack() {
      const now = Date.now();
      const pack: OwnedGearItem[] = [
        rollGearItem({ templateId: 'lance_rebound', rarity: 'royal', nowMs: now + 1, isNew: true }),
        rollGearItem({ templateId: 'lance_siege', rarity: 'gilded', nowMs: now + 2, isNew: true }),
        rollGearItem({ templateId: 'lance_rapier', rarity: 'steel', nowMs: now + 3, isNew: true }),
        rollGearItem({ templateId: 'lance_breaker', rarity: 'iron', nowMs: now + 4, isNew: true }),
        rollGearItem({ templateId: 'crest_warlord', rarity: 'royal', nowMs: now + 5, isNew: true }),
        rollGearItem({ templateId: 'crest_aegis', rarity: 'gilded', nowMs: now + 6, isNew: true }),
        rollGearItem({ templateId: 'crest_chalice', rarity: 'steel', nowMs: now + 7, isNew: true }),
        rollGearItem({ templateId: 'crest_resonance', rarity: 'gilded', nowMs: now + 8, isNew: true }),
        rollGearItem({ templateId: 'crest_echo', rarity: 'iron', nowMs: now + 9, isNew: true }),
      ];
      const ok = persist({
        ...state,
        gold: state.gold + 800,
        reforgeWax: state.reforgeWax + 30,
        gearInventory: [...pack, ...state.gearInventory],
        seenLobbyTabs: state.seenLobbyTabs.filter((t) => t !== 'forge'),
      });
      return ok
        ? { ok: true, message: `已赐予 9 件多品质枪锋与圣徽（含 2 件皇家传奇）、+800 金币与 +30 重铸火漆！` }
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
    gmAdjustGold(delta) {
      const nextGold = Math.max(0, Math.floor(state.gold + delta));
      const ok = persist({
        ...state,
        gold: nextGold,
      });
      return ok
        ? { ok: true, message: `金币调整为 ${nextGold}` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    gmInstantReadyChests(nowMs = Date.now()) {
      let touched = 0;
      const nextSlots = state.chestSlots.map((chest) => {
        if (!chest) {
          return null;
        }
        touched += 1;
        return {
          ...chest,
          unlockStartedAt: Math.max(0, nowMs - chest.durationSec * 1000 - 1000),
        };
      });
      const ok = persist({
        ...state,
        chestSlots: nextSlots,
      });
      return ok
        ? { ok: true, message: touched > 0 ? `已秒开完成 ${touched} 个宝箱倒计时` : '当前无待解锁宝箱' }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    gmUnlockAllHeroes() {
      const addedAny = HERO_IDS.some((h) => !state.unlockedHeroes.includes(h));
      const ok = persist({
        ...state,
        unlockedHeroes: [...HERO_IDS],
        kofLineup: normalizeKofLineup(state.kofLineup, HERO_IDS, state.unlockedHeroes[0] ?? 'hook'),
        seenLobbyTabs: addedAny
          ? state.seenLobbyTabs.filter((t) => t !== 'play' && t !== 'knights')
          : state.seenLobbyTabs,
      });
      return ok
        ? { ok: true, message: `已解锁全部 ${HERO_IDS.length} 位骑士英雄（已开启 PvP「破阵擂台」）` }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    gmUnlockAllPvp() {
      const wasPve = isPveUnlocked();
      const hadHook = state.unlockedHeroes.length > 0;
      const nextHeroes: HeroId[] = hadHook ? [...state.unlockedHeroes] : ['hook'];
      const ok = persist({
        ...state,
        unlockedHeroes: nextHeroes,
        playedPvpModes: [...MATCH_MODE_IDS],
        seenLobbyTabs: state.seenLobbyTabs.filter(
          (t) => t !== 'play' && (wasPve || t !== 'campaign') && (hadHook || t !== 'knights'),
        ),
        tutorialCompleted: true,
      });
      return ok
        ? { ok: true, message: '已解锁全部 PvP 对战模式（含随机匹配与英雄战役）' }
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
      const nextHeroes = HERO_IDS.filter((h) => nextHeroSet.has(h));
      const ok = persist({
        ...state,
        unlockedHeroes: nextHeroes,
        kofLineup: normalizeKofLineup(state.kofLineup, nextHeroes, state.unlockedHeroes[0] ?? 'hook'),
        seenChapters: [...CAMPAIGN_CHAPTER_IDS],
        seenLobbyTabs: addedHero
          ? state.seenLobbyTabs.filter((t) => t !== 'play' && t !== 'knights')
          : state.seenLobbyTabs,
        pveRecords: nextPveRecords,
        tutorialCompleted: true,
      });
      return ok
        ? { ok: true, message: '英雄战役全章节已通关（对应骑士与 PvP「破阵擂台」已解锁）' }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    gmUnlockAll() {
      const wasPve = isPveUnlocked();
      const maxCups = Math.max(state.trophies, ARENA_TIERS[ARENA_TIERS.length - 1].minTrophies + 50);
      const allIds = TROPHY_MILESTONES.map((m) => m.id);
      const titles = new Set(state.titles);
      for (const m of TROPHY_MILESTONES) {
        if (m.kind === 'title' && m.knightTitle) {
          titles.add(m.knightTitle);
        }
      }
      const allArmoryTechs = ROAD_ENHANCEMENT_DEFS.filter((d) => d.source === 'armory').map((d) => d.id);
      const now = Date.now();
      const ensuredGear =
        state.gearInventory.length > 0
          ? state.gearInventory
          : [
              rollGearItem({ templateId: 'lance_rebound', rarity: 'royal', nowMs: now + 1, isNew: true }),
              rollGearItem({ templateId: 'crest_warlord', rarity: 'royal', nowMs: now + 2, isNew: true }),
              rollGearItem({ templateId: 'lance_siege', rarity: 'gilded', nowMs: now + 3, isNew: true }),
              rollGearItem({ templateId: 'crest_aegis', rarity: 'gilded', nowMs: now + 4, isNew: true }),
              rollGearItem({ templateId: 'lance_rapier', rarity: 'steel', nowMs: now + 5, isNew: true }),
              rollGearItem({ templateId: 'crest_echo', rarity: 'gilded', nowMs: now + 6, isNew: true }),
            ];
      const ensuredHeroMounts: Partial<Record<HeroId, OwnedMount>> = { ...state.heroMounts };
      if (!ensuredHeroMounts.hook || ensuredHeroMounts.hook.tier < 5) {
        ensuredHeroMounts.hook = createOwnedMount({
          speciesId: 'phoenix_gryphon',
          tier: 5,
          slotIndex: -1,
          primaryGene: 'fiery',
          secondaryGene: 'keen',
          now: now + 11,
          isNew: false,
        });
      }
      if (!ensuredHeroMounts.ring || ensuredHeroMounts.ring.tier < 4) {
        ensuredHeroMounts.ring = createOwnedMount({
          speciesId: 'twin_unicorn',
          tier: 4,
          slotIndex: -1,
          primaryGene: 'valiant',
          secondaryGene: 'steady',
          now: now + 12,
          isNew: false,
        });
      }
      const ensuredMounts: OwnedMount[] =
        state.stableMounts.some((m) => m.tier >= 3)
          ? [...state.stableMounts]
          : [
              ...state.stableMounts.slice(0, 6),
              createOwnedMount({ speciesId: 'ember', tier: 3, slotIndex: 6, primaryGene: 'pureblood', now: now + 13, isNew: true }),
              createOwnedMount({ speciesId: 'gale', tier: 3, slotIndex: 7, primaryGene: 'precocious', now: now + 14, isNew: true }),
              createOwnedMount({ speciesId: 'iron', tier: 3, slotIndex: 8, primaryGene: 'lucky', now: now + 15, isNew: true }),
              createOwnedMount({ speciesId: 'frost', tier: 3, slotIndex: 9, primaryGene: 'bountiful', now: now + 16, isNew: true }),
            ];
      const ensuredCodex = new Set<MountSpeciesId>(state.mountCodex);
      for (const m of ensuredMounts) {
        ensuredCodex.add(m.speciesId);
      }
      for (const bm of Object.values(ensuredHeroMounts)) {
        if (bm) ensuredCodex.add(bm.speciesId);
      }
      const ok = persist({
        ...state,
        trophies: maxCups,
        bestTrophies: Math.max(state.bestTrophies, maxCups),
        gold: Math.max(state.gold, 5000),
        reforgeWax: Math.max(state.reforgeWax, 35),
        gearInventory: ensuredGear,
        stableMounts: ensuredMounts,
        heroMounts: ensuredHeroMounts,
        equippedMounts: syncEquippedMountsMap(ensuredHeroMounts),
        mountCodex: MOUNT_SPECIES_IDS.filter((s) => ensuredCodex.has(s)),
        mountOats: Math.max(state.mountOats, 18),
        mountCatalysts: Math.max(state.mountCatalysts, 4),
        mountEmblems: Math.max(state.mountEmblems, 24),
        mountGrazingBankGold: Math.max(state.mountGrazingBankGold, 160),
        unlockedHeroes: [...HERO_IDS],
        kofLineup: normalizeKofLineup(state.kofLineup, HERO_IDS, state.unlockedHeroes[0] ?? 'hook'),
        claimedIds: allIds,
        unlockedArmoryTechs: allArmoryTechs,
        disabledTechs: [],
        titles: [...titles],
        equippedTitle: '传奇王座',
        playedPvpModes: [...MATCH_MODE_IDS],
        seenLobbyTabs: state.seenLobbyTabs.filter(
          (t) =>
            t !== 'play' &&
            t !== 'knights' &&
            t !== 'forge' &&
            t !== 'stable' &&
            (wasPve || t !== 'campaign'),
        ),
        tutorialCompleted: true,
        tutorialSeen: true,
      });
      return ok
        ? {
            ok: true,
            message: `已满段位（${maxCups} 荣耀杯，全 ${HERO_IDS.length} 骑士、全部 PvP 模式、全 ${HOOK_TECH_IDS.length} 槽双流派强化、全战具与高阶异变神驹已解锁）`,
          }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    getRallyRecord() {
      return state.rallyRecord;
    },
    recordRallyRun(input) {
      const prev = state.rallyRecord;
      const finishSec =
        typeof input.finishSec === 'number' &&
        Number.isFinite(input.finishSec) &&
        input.finishSec >= 1 &&
        input.finishSec <= 3600
          ? Math.round(input.finishSec * 100) / 100
          : null;
      const bestLapSec =
        typeof input.bestLapSec === 'number' &&
        Number.isFinite(input.bestLapSec) &&
        input.bestLapSec >= 0.5 &&
        input.bestLapSec <= 1800
          ? Math.round(input.bestLapSec * 100) / 100
          : null;
      const isNewFinishRecord =
        finishSec !== null && (prev.bestFinishSec === null || finishSec < prev.bestFinishSec - 0.005);
      const isNewLapRecord =
        bestLapSec !== null && (prev.bestLapSec === null || bestLapSec < prev.bestLapSec - 0.005);
      if (!isNewFinishRecord && !isNewLapRecord) {
        return {
          isNewFinishRecord: false,
          isNewLapRecord: false,
          record: prev,
        };
      }
      const nextGhost: RallyGhostPoint[] =
        isNewFinishRecord && input.ghost.length >= 2
          ? input.ghost.slice(0, RALLY_GHOST_MAX_POINTS).map((pt) => [
              Math.max(0, Math.round(pt[0])),
              Math.round(pt[1]),
              Math.round(pt[2]),
              Math.round(pt[3]),
            ])
          : [...prev.bestGhost];
      const nextRecord: RallyPersonalRecord = {
        bestFinishSec: isNewFinishRecord && finishSec !== null ? finishSec : prev.bestFinishSec,
        bestLapSec: isNewLapRecord && bestLapSec !== null ? bestLapSec : prev.bestLapSec,
        bestHero: isNewFinishRecord ? input.hero : (prev.bestHero ?? (isNewLapRecord ? input.hero : null)),
        bestGhost: nextGhost,
      };
      persist({
        ...state,
        rallyRecord: nextRecord,
      });
      return {
        isNewFinishRecord,
        isNewLapRecord,
        record: nextRecord,
      };
    },
    getPinballRecord() {
      return state.pinballRecord;
    },
    recordPinballRun(input) {
      const prev = state.pinballRecord;
      const runScore = Math.max(0, Math.round(input.score));
      const runCombo = Math.max(0, Math.round(input.maxCombo));
      const isNewBestScore = runScore > prev.bestScore;
      const sameDay = prev.dailySeed === input.seedKey;
      const prevDailyBest = sameDay ? prev.dailyBestScore : 0;
      const isNewDailyBest = runScore > prevDailyBest;
      const nextBestScore = isNewBestScore ? runScore : prev.bestScore;
      const nextGhost: RallyGhostPoint[] =
        isNewBestScore && input.ghost.length >= 2
          ? input.ghost.slice(0, PINBALL_GHOST_MAX_POINTS).map((pt) => [
              Math.max(0, Math.round(pt[0])),
              Math.round(pt[1]),
              Math.round(pt[2]),
              Math.round(pt[3]),
            ])
          : [...prev.bestGhost];
      const nextRecord: PinballPersonalRecord = {
        bestScore: nextBestScore,
        bestCombo: Math.max(prev.bestCombo, runCombo),
        bestGrade: nextBestScore > 0 ? pinballGradeForScore(nextBestScore) : prev.bestGrade,
        bestHero: isNewBestScore ? input.hero : prev.bestHero,
        bestGhost: nextGhost,
        dailySeed: input.seedKey,
        dailyBestScore: isNewDailyBest ? runScore : prevDailyBest,
        plays: prev.plays + 1,
      };
      persist({
        ...state,
        pinballRecord: nextRecord,
      });
      return {
        isNewBestScore,
        isNewDailyBest,
        record: nextRecord,
      };
    },
    getRingTiltRecord() {
      return state.ringTiltRecord;
    },
    recordRingTiltRun(input) {
      const prev = state.ringTiltRecord;
      const runScore = Math.max(0, Math.round(input.score));
      const runStreak = Math.max(0, Math.round(input.maxStreak));
      const isNewBestScore = runScore > prev.bestScore;
      const nextRecord: RingTiltPersonalRecord = {
        bestScore: isNewBestScore ? runScore : prev.bestScore,
        bestStreak: Math.max(prev.bestStreak, runStreak),
        wins: prev.wins + (input.rank <= 2 ? 1 : 0),
        championships: prev.championships + (input.rank <= 1 ? 1 : 0),
        bestHero: isNewBestScore ? input.hero : prev.bestHero,
        plays: prev.plays + 1,
      };
      persist({
        ...state,
        ringTiltRecord: nextRecord,
      });
      return {
        isNewBestScore,
        record: nextRecord,
      };
    },
    resetToNewSave() {
      const fresh = defaultMetaState();
      const ok = persist(fresh);
      if (ok) {
        wipeLegacyAuxKeys();
      }
      return ok ? { ok: true, message: '已重置为见习草场新档' } : { ok: false, message: statusMessage || '保存失败' };
    },
  };
}
