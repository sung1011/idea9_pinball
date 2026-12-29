import { nextRandom } from './rng';
import { HERO_IDS, heroZh, isHeroId, type HeroId } from '../heroes/heroIds';
import { LAST_HERO_STORAGE_KEY } from '../heroes/lastHeroId';
import {
  advanceDailyBountiesOnPve,
  advanceDailyBountiesOnPvp,
} from './dailyBounties';
import { cycleKofSlotHero, normalizeKofLineup } from './kofDuel';
import { LAST_MODE_STORAGE_KEY } from './lastModeId';
import { MATCH_MODE_IDS, isEntertainmentMode, isMatchModeId, isPveMode, type PvpMatchModeId } from './matchMode';
import {
  CAMPAIGN_CHAPTER_IDS,
  CAMPAIGN_CHAPTERS,
  campaignChapterById,
  canChallengeCampaignChapter,
  prerequisiteChapterFor,
  type CampaignChapterId,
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
  type LobbyModeChoice,
  type PvpUnlockChoice,
  type TrophyMilestone,
} from './rankSystem';
import { ROAD_ENHANCEMENT_DEFS, heroPlaystyles, hookTechDef, techIdsForHero } from './hookTech';
import {
  EMPTY_COMBAT_TECHS,
  HOOK_TECH_IDS,
  isTechBranch,
  TECH_SAVE_KEY,
  type CombatTechSnapshot,
  type HookTechId,
  type TechBranch,
} from './techIds';
import {
  GEAR_RARITY_META,
  GEAR_TEMPLATES,
  LANCE_MASTERY_XP_THRESHOLDS,
  createPostBattleLootDraft,
  lanceMasteryLevelForXp,
  lanceMasteryXpOf,
  rollBattleChestGear,
  rollCrownChestGear,
  rollGearItem,
  type LootDraftSource,
  type OwnedGearItem,
} from './knightGear';
import {
  MOUNT_SPECIES_IDS,
  MOUNT_TIER_META,
  createOwnedMount,
  mountDisplayTitle,
  mountLineageForCampaignChapter,
  rollRandomBaseLineage,
  stableGrazingRates,
  type MountSpeciesId,
  type MountTier,
  type OwnedMount,
} from './mountStable';
import type { TechStorage } from './techSave';
import {
  browserMetaStorage,
  createDebouncedMetaStorage,
  isDebouncedMetaStorage,
  memoryMetaStorage,
  parseMetaSaveImport,
  SAVE_DEBOUNCE_MS,
  SAVE_EXPORT_FORMAT,
  serializeMetaSaveExport,
  type DebouncedMetaStorage,
  type ExportedMetaSaveEnvelope,
} from './meta/persistence';
import {
  ARMORY_HERO_GOLD_COST,
  META_SAVE_KEY,
  META_SAVE_VERSION,
  isArmoryRecruitHero,
  type BattleChest,
  type BattleChestSlotStatus,
  type ClaimLootDraftResult,
  type GearCraftResult,
  type GearSalvageResult,
  type HeroEffectiveMount,
  type HeroStyleMode,
  type LanceMasteryGainNote,
  type MatchHistoryItem,
  type MetaActionResult,
  type MetaDomainCtx,
  type MetaMatchSettlement,
  type MetaState,
  type MetaStore,
  type MountDropBonus,
  type NewableLobbyTabId,
  type OpenBattleChestResult,
  type OpenChestResult,
  type PveChapterRecord,
  type PveRunSettlement,
  type RawMetaSave,
  type RecordMatchInput,
  type RecordPinballRunInput,
  type RecordPinballRunResult,
  type RecordPveInput,
  type RecordRallyRunInput,
  type RecordRallyRunResult,
  type RecordRingTiltRunInput,
  type RecordRingTiltRunResult,
} from './meta/types';
import {
  bountyEligibilityFor,
  choiceUnlockedWith,
  defaultMetaState,
  sanitizeMetaState,
} from './meta/sanitize';
import {
  ASTROLABE_SLOT_COUNT,
  CREST_CORE_IDS,
  createSigilStone,
  type CrestCoreId,
  type HeroAstrolabeLoadout,
  type OwnedSigilStone,
} from './crestAstrolabe';
import { createAstrolabeDomainOps, rollAstrolabeReward } from './meta/astrolabeOps';
import { createBountyDomainOps } from './meta/bountyOps';
import { createGearDomainOps, pickBestCandidateFromDraft } from './meta/gearOps';
import {
  createStableDomainOps,
  grantMountOrOats,
  syncEquippedMountsMap,
} from './meta/stableOps';
import { createRecordsDomainOps } from './meta/recordsOps';

export {
  ARMORY_HERO_GOLD_COST,
  META_SAVE_KEY,
  META_SAVE_VERSION,
  SAVE_DEBOUNCE_MS,
  SAVE_EXPORT_FORMAT,
  browserMetaStorage,
  createDebouncedMetaStorage,
  isArmoryRecruitHero,
  memoryMetaStorage,
  parseMetaSaveImport,
  serializeMetaSaveExport,
  type BattleChest,
  type BattleChestSlotStatus,
  type ClaimLootDraftResult,
  type DebouncedMetaStorage,
  type ExportedMetaSaveEnvelope,
  type GearCraftResult,
  type GearSalvageResult,
  type HeroEffectiveMount,
  type HeroStyleMode,
  type LanceMasteryGainNote,
  type MatchHistoryItem,
  type MetaActionResult,
  type MetaMatchSettlement,
  type MetaState,
  type MetaStore,
  type MountDropBonus,
  type NewableLobbyTabId,
  type OpenBattleChestResult,
  type OpenChestResult,
  type PveChapterRecord,
  type PveRunSettlement,
  type RecordMatchInput,
  type RecordPinballRunInput,
  type RecordPinballRunResult,
  type RecordPveInput,
  type RecordRallyRunInput,
  type RecordRallyRunResult,
  type RecordRingTiltRunInput,
  type RecordRingTiltRunResult,
};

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
          if (
            state.saddleMigrationNotice ||
            state.crestMigrationNotice ||
            parsed.heroMounts === undefined ||
            parsed.astrolabeCores === undefined
          ) {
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
    if (tab === 'astrolabe') {
      return state.astrolabeSigils.some((s) => Boolean(s.isNew));
    }
    return HERO_IDS.some((h) => isHeroNew(h));
  };

  const domainCtx: MetaDomainCtx = {
    getState: () => state,
    persist,
    getStatusMessage: () => statusMessage,
  };
  const bountyOps = createBountyDomainOps(domainCtx);
  const stableOps = createStableDomainOps(domainCtx);
  const astrolabeOps = createAstrolabeDomainOps(domainCtx, stableOps.getHeroEffectiveMount);
  const gearOps = createGearDomainOps(domainCtx, astrolabeOps.getHeroAstrolabeMods);
  const recordsOps = createRecordsDomainOps(domainCtx);

  const grantLanceBattleMastery = (
    inventory: OwnedGearItem[],
    hero: HeroId,
    xpDelta: number,
  ): { nextInventory: OwnedGearItem[]; gain?: LanceMasteryGainNote } => {
    const lanceUid = state.equippedGear[hero]?.lance;
    if (!lanceUid || xpDelta <= 0) {
      return { nextInventory: inventory };
    }
    const idx = inventory.findIndex((g) => g.uid === lanceUid && g.slot === 'lance');
    if (idx < 0) {
      return { nextInventory: inventory };
    }
    const target = inventory[idx]!;
    const maxXp = LANCE_MASTERY_XP_THRESHOLDS[LANCE_MASTERY_XP_THRESHOLDS.length - 1]!;
    const prevXp = lanceMasteryXpOf(target);
    if (prevXp >= maxXp) {
      return { nextInventory: inventory };
    }
    const nextXp = Math.min(maxXp, prevXp + xpDelta);
    const levelBefore = lanceMasteryLevelForXp(prevXp);
    const levelAfter = lanceMasteryLevelForXp(nextXp);
    const updated: OwnedGearItem = { ...target, masteryXp: nextXp };
    const nextInventory = inventory.slice();
    nextInventory[idx] = updated;
    return {
      nextInventory,
      gain: {
        uid: updated.uid,
        name: GEAR_TEMPLATES[updated.templateId].name,
        xpGained: nextXp - prevXp,
        levelBefore,
        levelAfter,
      },
    };
  };

  const boundHeroMountList = (
    map: Readonly<Partial<Record<HeroId, OwnedMount>>> = state.heroMounts,
  ): OwnedMount[] =>
    HERO_IDS.map((h) => map[h]).filter((m): m is OwnedMount => Boolean(m));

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
      const foalTier: MountTier = st.chest.arenaIndex >= 3 && nextRandom() < 0.35 ? 2 : 1;
      const mountGrant = grantMountOrOats(state.stableMounts, state.mountCodex, {
        speciesId: rollRandomBaseLineage(),
        tier: foalTier,
        nowMs,
      });
      const totalOats = baseOats + mountGrant.overflowOats;
      const astroRoll = rollAstrolabeReward({
        unlockedCores: state.astrolabeCores,
        source: 'battle_chest',
        arenaIndex: st.chest.arenaIndex,
        nowMs,
      });
      const nextSigils = astroRoll.addedSigil
        ? [astroRoll.addedSigil, ...state.astrolabeSigils]
        : state.astrolabeSigils;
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
        astrolabeCores: astroRoll.nextCores,
        astrolabeStardust: state.astrolabeStardust + astroRoll.bonus.stardust,
        astrolabeSigils: nextSigils,
        seenLobbyTabs: state.seenLobbyTabs.filter(
          (t) => t !== 'forge' && t !== 'stable' && t !== 'astrolabe',
        ),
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
      const astroText = astroRoll.bonus.note
        ? ` · 星尘 +${astroRoll.bonus.stardust} · ${astroRoll.bonus.note}`
        : ` · 星尘 +${astroRoll.bonus.stardust}`;
      return {
        ok: true,
        message: `开启「${st.chest.chestName}」！获得 ${st.chest.goldReward} 金币 · 重铸火漆 +${drop.waxGranted} · [${rLabel}]${gName}${mountText}${astroText}`,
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
        astrolabeBonus: astroRoll.bonus,
      };
    },
    ...bountyOps,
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
      const astroRoll = rollAstrolabeReward({
        unlockedCores: state.astrolabeCores,
        source: 'crown_chest',
        arenaIndex: arenaIdx,
        nowMs,
      });
      const nextSigils = astroRoll.addedSigil
        ? [astroRoll.addedSigil, ...state.astrolabeSigils]
        : state.astrolabeSigils;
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
        astrolabeCores: astroRoll.nextCores,
        astrolabeStardust: state.astrolabeStardust + astroRoll.bonus.stardust,
        astrolabeSigils: nextSigils,
        seenLobbyTabs: state.seenLobbyTabs.filter(
          (t) => t !== 'forge' && t !== 'stable' && t !== 'astrolabe',
        ),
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
      const astroTxt = astroRoll.bonus.note
        ? ` · 星尘 +${astroRoll.bonus.stardust} · ${astroRoll.bonus.note}`
        : ` · 星尘 +${astroRoll.bonus.stardust}`;
      return {
        ok: true,
        message: lockedTitle
          ? `皇冠宝箱开启！+${goldGranted} 金币 · 火漆 +${drop.waxGranted} · [${rLabel}]${gName}${mountTxt}${astroTxt} · 称号「${lockedTitle}」`
          : `皇冠宝箱开启！+${goldGranted} 金币 · 火漆 +${drop.waxGranted} · [${rLabel}]${gName}${mountTxt}${astroTxt}`,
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
        astrolabeBonus: astroRoll.bonus,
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
      // 枪锋百炼熟练度：实战自动累积经验（胜 +45 / 平 +32 / 负 +25 + 击破加分）
      const lanceXpDelta =
        (outcome === 'win' ? 45 : outcome === 'draw' ? 32 : 25) +
        Math.min(30, Math.max(0, Math.floor(input.kills ?? 0)) * 5);
      const lanceMasteryRes = grantLanceBattleMastery(carryingInventory, input.hero, lanceXpDelta);
      carryingInventory = lanceMasteryRes.nextInventory;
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
        draftSource === 'pvp_feat' || (draftSource === 'pvp_win' && nextRandom() < 0.65);
      const foalTier: MountTier = draftSource === 'pvp_feat' && nextRandom() < 0.35 ? 2 : 1;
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
      const astroRoll = rollAstrolabeReward({
        unlockedCores: state.astrolabeCores,
        source: draftSource,
        arenaIndex: trophy.arenaBefore.index,
        nowMs,
      });
      const nextAstroSigils = astroRoll.addedSigil
        ? [astroRoll.addedSigil, ...state.astrolabeSigils]
        : state.astrolabeSigils;
      let matchSeenTabs = mountDrop.hatched
        ? nextSeenTabs.filter((t) => t !== 'stable')
        : nextSeenTabs;
      if (astroRoll.addedSigil || astroRoll.bonus.unlockedCore) {
        matchSeenTabs = matchSeenTabs.filter((t) => t !== 'astrolabe');
      }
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
        seenLobbyTabs: matchSeenTabs,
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
        astrolabeCores: astroRoll.nextCores,
        astrolabeStardust: state.astrolabeStardust + astroRoll.bonus.stardust,
        astrolabeSigils: nextAstroSigils,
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
      if (lanceMasteryRes.gain && lanceMasteryRes.gain.xpGained > 0) {
        const g = lanceMasteryRes.gain;
        parts.push(
          g.levelAfter > g.levelBefore
            ? `枪锋熟练 +${g.xpGained}（晋升 Lv.${g.levelAfter}${g.levelAfter === 2 ? '·解锁铭刻' : ''}）`
            : `枪锋熟练 +${g.xpGained}`,
        );
      }
      parts.push(
        mountDrop.hatched
          ? `马厩附赠 燕麦 +${matchOats} · [${MOUNT_TIER_META[mountDrop.hatched.tier].short}]${mountDisplayTitle(mountDrop.hatched)}`
          : `马厩附赠 燕麦 +${matchOats}`,
      );
      parts.push(
        astroRoll.bonus.note
          ? `星盘附赠 星尘 +${astroRoll.bonus.stardust} · ${astroRoll.bonus.note}`
          : `星盘附赠 星尘 +${astroRoll.bonus.stardust}`,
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
        astrolabeBonus: astroRoll.bonus,
        lanceMastery: lanceMasteryRes.gain,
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
      const pveLanceMastery = grantLanceBattleMastery(
        carryingInventory,
        input.hero ?? chapter.hero,
        input.grade === 'S' ? 50 : 35,
      );
      carryingInventory = pveLanceMastery.nextInventory;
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
      const pveAstroRoll = rollAstrolabeReward({
        unlockedCores: state.astrolabeCores,
        source: input.grade === 'S' ? 'pve_s' : 'pve_clear',
        arenaIndex: pveArenaTier,
        nowMs: pveNowMs,
      });
      if (pveAstroRoll.addedSigil || pveAstroRoll.bonus.unlockedCore) {
        wakeTabs.add('astrolabe');
      }
      const nextPveSigils = pveAstroRoll.addedSigil
        ? [pveAstroRoll.addedSigil, ...state.astrolabeSigils]
        : state.astrolabeSigils;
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
        astrolabeCores: pveAstroRoll.nextCores,
        astrolabeStardust: state.astrolabeStardust + pveAstroRoll.bonus.stardust,
        astrolabeSigils: nextPveSigils,
      });
      return {
        ...nextRec,
        newlyUnlockedHero: !wasHeroUnlocked ? chapter.hero : undefined,
        newlyUnlockedPvp: !wasPvpUnlocked && nextHeroSet.size > 0,
        lootDraft: pveLootDraft,
        mountBonus: pveMountBonus,
        astrolabeBonus: pveAstroRoll.bonus,
        lanceMastery: pveLanceMastery.gain,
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
    ...gearOps,
    ...astrolabeOps,
    ...stableOps,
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
              {
                ...rollGearItem({ templateId: 'lance_rebound', rarity: 'royal', nowMs: now + 1, isNew: true }),
                masteryXp: 210,
                engravingId: 'ricochet_crest' as const,
              },
              {
                ...rollGearItem({ templateId: 'lance_siege', rarity: 'gilded', nowMs: now + 2, isNew: true }),
                masteryXp: 90,
                engravingId: 'heavy_press' as const,
              },
              rollGearItem({ templateId: 'lance_rapier', rarity: 'steel', nowMs: now + 3, isNew: true }),
              rollGearItem({ templateId: 'lance_breaker', rarity: 'iron', nowMs: now + 4, isNew: true }),
            ];
      const ensuredAstrolabeSigils: OwnedSigilStone[] =
        state.astrolabeSigils.length >= 9
          ? [...state.astrolabeSigils]
          : [
              createSigilStone({ templateId: 'crimson_wrath', tier: 2, nowMs: now + 21, isNew: true }),
              createSigilStone({ templateId: 'crimson_edge', tier: 2, nowMs: now + 22, isNew: true }),
              createSigilStone({ templateId: 'crimson_charge', tier: 2, nowMs: now + 23, isNew: true }),
              createSigilStone({ templateId: 'bastion_hp', tier: 2, nowMs: now + 24, isNew: true }),
              createSigilStone({ templateId: 'bastion_kb', tier: 2, nowMs: now + 25, isNew: true }),
              createSigilStone({ templateId: 'bastion_cc', tier: 2, nowMs: now + 26, isNew: true }),
              createSigilStone({ templateId: 'astral_bounce', tier: 2, nowMs: now + 27, isNew: true }),
              createSigilStone({ templateId: 'astral_tune', tier: 2, nowMs: now + 28, isNew: true }),
              createSigilStone({ templateId: 'astral_cd', tier: 2, nowMs: now + 29, isNew: true }),
              ...state.astrolabeSigils,
            ];
      const ensuredHeroAstrolabes: Partial<Record<HeroId, HeroAstrolabeLoadout>> = {
        ...state.heroAstrolabes,
      };
      if (!ensuredHeroAstrolabes.hook?.coreId && ensuredAstrolabeSigils.length >= 6) {
        ensuredHeroAstrolabes.hook = {
          coreId: 'crest_warlord' as CrestCoreId,
          sockets: [
            ensuredAstrolabeSigils[0]!.uid,
            ensuredAstrolabeSigils[1]!.uid,
            ensuredAstrolabeSigils[2]!.uid,
            ensuredAstrolabeSigils[3]!.uid,
            ensuredAstrolabeSigils[6]!.uid,
            ensuredAstrolabeSigils[4]!.uid,
          ],
          wheelStep: 0,
        };
      }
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
        astrolabeCores: [...CREST_CORE_IDS],
        astrolabeUnlockedSlots: ASTROLABE_SLOT_COUNT,
        astrolabeStardust: Math.max(state.astrolabeStardust, 220),
        astrolabeSigils: ensuredAstrolabeSigils,
        heroAstrolabes: ensuredHeroAstrolabes,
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
            t !== 'astrolabe' &&
            (wasPve || t !== 'campaign'),
        ),
        tutorialCompleted: true,
        tutorialSeen: true,
      });
      return ok
        ? {
            ok: true,
            message: `已满段位（${maxCups} 荣耀杯，全 ${HERO_IDS.length} 骑士、全部 PvP 模式、全 ${HOOK_TECH_IDS.length} 槽双流派强化、全枪锋、全圣印星盘与高阶异变神驹已解锁）`,
          }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    ...recordsOps,
    flushSave() {
      if (isDebouncedMetaStorage(storage)) {
        return storage.flush();
      }
      return true;
    },
    exportSaveJson() {
      return serializeMetaSaveExport(state, META_SAVE_VERSION);
    },
    importSaveJson(rawJson) {
      const parsed = parseMetaSaveImport(rawJson, META_SAVE_VERSION);
      if (!parsed.ok) {
        return { ok: false, message: parsed.message };
      }
      const migrated = sanitizeMetaState({
        ...(parsed.rawState as RawMetaSave),
        version: META_SAVE_VERSION,
      });
      const ok = persist(migrated);
      if (ok && isDebouncedMetaStorage(storage)) {
        storage.flush();
      }
      return ok
        ? {
            ok: true,
            message: `存档导入成功（v${parsed.schemaVersion} → 当前段位 ${migrated.trophies} 杯 · ${migrated.gold} 金币）`,
          }
        : { ok: false, message: statusMessage || '保存失败' };
    },
    resetToNewSave() {
      const fresh = defaultMetaState();
      const ok = persist(fresh);
      if (ok) {
        wipeLegacyAuxKeys();
        if (isDebouncedMetaStorage(storage)) {
          storage.flush();
        }
      }
      return ok ? { ok: true, message: '已重置为见习草场新档' } : { ok: false, message: statusMessage || '保存失败' };
    },
  };
}
