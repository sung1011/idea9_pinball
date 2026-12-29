import type { HeroId } from '../../heroes/heroIds';
import type {
  ClaimDailyBountyStageResult,
  DailyBountyBoardView,
  DailyBountyStageId,
  DailyBountyState,
  DailyBountyView,
} from '../dailyBounties';
import type { RallyGhostPoint, RallyPersonalRecord } from '../ironRallyShared';
import type { KofSlotIndex } from '../kofDuel';
import type { MatchModeId, PvpMatchModeId } from '../matchMode';
import type { PinballPersonalRecord } from '../royalPinballShared';
import type { RingTiltPersonalRecord } from '../ringTiltShared';
import type { CampaignChapterId, CampaignChapterMeta, PveGrade } from '../pveTypes';
import type {
  ArenaTier,
  LobbyModeChoice,
  PvpUnlockChoice,
  TrophyDeltaResult,
  TrophyMilestone,
} from '../rankSystem';
import type { CombatTechSnapshot, HookTechId, TechBranch } from '../techIds';
import type {
  AstrolabeDropBonus,
  AstrolabeEvaluation,
  CrestCoreId,
  HeroAstrolabeLoadout,
  OwnedSigilStone,
  SigilTemplateId,
} from '../crestAstrolabe';
import type {
  GearCombatModifiers,
  GearSlot,
  HeroGearLoadout,
  LanceEngravingId,
  OwnedGearItem,
  PendingLootDraft,
} from '../knightGear';
import type {
  MergeMountsOutcome,
  MountBaseLineage,
  MountCombatModifiers,
  MountSpeciesId,
  MountTier,
  OwnedMount,
} from '../mountStable';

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

export type LanceMasteryGainNote = {
  uid: string;
  name: string;
  xpGained: number;
  levelBefore: number;
  levelAfter: number;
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
  astrolabeBonus?: AstrolabeDropBonus;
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
  astrolabeBonus?: AstrolabeDropBonus;
  lanceMastery?: LanceMasteryGainNote;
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

export type NewableLobbyTabId = 'play' | 'campaign' | 'knights' | 'forge' | 'stable' | 'astrolabe';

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
  /** 皇家铁匠铺枪锋军械库（马具已并入皇家马厩，圣徽已独立进化为王庭圣印星盘） */
  gearInventory: readonly OwnedGearItem[];
  /** 按英雄独立记忆的铁匠铺枪锋穿戴 */
  equippedGear: Readonly<Partial<Record<HeroId, HeroGearLoadout>>>;
  /** 重铸火漆：100% 专注用于皇家铁匠铺枪锋重铸、淬火升品与百炼铭刻 */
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
  /** 王庭圣印星盘：已永久解锁的中央圣徽核列表 */
  astrolabeCores: readonly CrestCoreId[];
  /** 王庭圣印星盘：已解封的外圈星轨孔位数量（初始 4，最高 6） */
  astrolabeUnlockedSlots: number;
  /** 王庭圣印星盘：圣印星尘（专用于开孔与铭铸圣徽核，与铁匠铺火漆完全解耦） */
  astrolabeStardust: number;
  /** 王庭圣印星盘：星纹铭石库（固定数值，三合一凝练 I→II→III） */
  astrolabeSigils: readonly OwnedSigilStone[];
  /** 按英雄独立记忆的圣印星盘配装（中央徽核 + 6 孔铭石 + 旋转校准角） */
  heroAstrolabes: Readonly<Partial<Record<HeroId, HeroAstrolabeLoadout>>>;
  /** 旧版铁匠铺圣徽进化为圣印星盘后的一次性无损迁移提示 */
  crestMigrationNotice?: string;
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
  winner: import('../teamMeta').TeamId | 'draw' | null;
  playerTeam: import('../teamMeta').TeamId;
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
  astrolabeBonus?: AstrolabeDropBonus;
  lanceMastery?: LanceMasteryGainNote;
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
  astrolabeBonus?: AstrolabeDropBonus;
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
  /** 皇家铁匠铺 · 枪锋锻造（品质淬火、锁条洗练、实战百炼熟练度与 4 选 1 战术铭刻） */
  getHeroGear: (hero: HeroId) => Record<GearSlot, OwnedGearItem | null>;
  getHeroGearList: (hero: HeroId) => OwnedGearItem[];
  /** 合并枪锋（铁匠铺）与圣徽（圣印星盘）的完整战斗修正快照 */
  getHeroGearMods: (hero: HeroId) => GearCombatModifiers;
  unseenGearCount: () => number;
  markAllGearSeen: () => void;
  isGearEquippedByAny: (uid: string) => HeroId[];
  equipGear: (hero: HeroId, uid: string) => MetaActionResult;
  unequipGear: (hero: HeroId, slot: GearSlot) => MetaActionResult;
  honeLanceMastery: (uid: string) => GearCraftResult;
  engraveLance: (uid: string, engravingId: LanceEngravingId) => GearCraftResult;
  toggleGearSubLock: (uid: string, subIndex: number) => MetaActionResult;
  reforgeGear: (uid: string, rng?: () => number) => GearCraftResult;
  temperGear: (uid: string, rng?: () => number) => GearCraftResult;
  salvageGear: (uid: string) => GearSalvageResult;
  salvageRedundantGear: () => GearSalvageResult;
  revealPendingLoot: () => PendingLootDraft | null;
  claimPendingLoot: (uid: string, equipToHero?: HeroId) => ClaimLootDraftResult;
  autoClaimPendingLoot: () => ClaimLootDraftResult;
  /** 王庭圣印星盘 · 圣徽独立强化系统（六芒嵌纹、相邻圣阵、对角星弦、60°旋转对齐坐骑指针、三合一凝练） */
  getHeroAstrolabe: (hero: HeroId) => HeroAstrolabeLoadout;
  getHeroAstrolabeEval: (hero: HeroId) => AstrolabeEvaluation;
  getHeroAstrolabeMods: (hero: HeroId) => GearCombatModifiers;
  unseenAstrolabeCount: () => number;
  condensableSigilCount: () => number;
  markAllAstrolabeSeen: () => void;
  consumeCrestMigrationNotice: () => string | null;
  isSigilSocketedByAny: (uid: string) => HeroId[];
  unlockCrestCore: (coreId: CrestCoreId) => MetaActionResult;
  equipHeroCrestCore: (hero: HeroId, coreId: CrestCoreId | null) => MetaActionResult;
  socketHeroSigil: (hero: HeroId, slotIndex: number, sigilUid: string | null) => MetaActionResult;
  rotateHeroAstrolabe: (hero: HeroId, deltaStep: number) => MetaActionResult;
  unlockNextAstrolabeSlot: () => MetaActionResult;
  condenseSigilGroup: (
    templateId?: SigilTemplateId,
    tier?: 1 | 2,
    nowMs?: number,
    rng?: () => number,
  ) => { ok: boolean; message: string; promoted?: OwnedSigilStone };
  salvageSigilStone: (uid: string) => { ok: boolean; message: string; stardustGained: number };
  clearHeroAstrolabeSockets: (hero: HeroId) => MetaActionResult;
  gmGrantAstrolabePack: () => MetaActionResult;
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
  flushSave: () => boolean;
  exportSaveJson: () => string;
  importSaveJson: (rawJson: string) => MetaActionResult;
  resetToNewSave: () => MetaActionResult;
};

export type RawMetaSave = {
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
  astrolabeCores?: unknown;
  astrolabeUnlockedSlots?: unknown;
  astrolabeStardust?: unknown;
  astrolabeSigils?: unknown;
  heroAstrolabes?: unknown;
  crestMigrationNotice?: unknown;
};


export type MetaDomainCtx = {
  getState: () => MetaState;
  persist: (next: MetaState) => boolean;
  getStatusMessage: () => string;
};
