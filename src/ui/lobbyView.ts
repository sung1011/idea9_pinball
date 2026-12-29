import { heroZh, type HeroId } from '../heroes/heroIds';
import type { SkillSlot } from '../input/actionTypes';
import type { DailyBountyStageId } from '../core/dailyBounties';
import type { OwnedGearItem } from '../core/knightGear';
import type { MetaStore } from '../core/metaSave';
import { computeOnboardingProfile } from '../core/onboardingStage';
import {
  CAMPAIGN_CHAPTERS,
  campaignChapterForHero,
  type CampaignChapterId,
} from '../core/pveTypes';
import {
  CHEST_SLOT_COUNT,
  CROWN_CHEST_TARGET,
  allHeroesRankOrder,
  arenaForTrophies,
  type LobbyModeChoice,
  type PvpUnlockChoice,
} from '../core/rankSystem';
import { DEFAULT_ROSTER_SKILL_SLOT } from '../core/skillDemoMeta';
import type { LobbySkillDemoBridge } from '../render/skillDemoSandbox';
import type { AstrolabeTabState } from './lobbyAstrolabeTab';
import { createCrownBurstPlayer } from './lobbyCrownBurst';
import type { ForgeTabState } from './lobbyForgeTab';
import { el, formatChestCountdown } from './lobbyIcons';
import type { KnightsTabState } from './lobbyKnightsTab';
import { renderLobbyModeDeck } from './lobbyModeDeck';
import {
  renderChestDropModal,
  renderPlayGearRack,
  type ChestDropModalData,
} from './lobbyPlayCards';
import {
  renderLobbyBottomLeftDock,
  renderLobbyCenterStage,
} from './lobbyPlayStage';
import type { RoadTabState } from './lobbyRoadTab';
import type { StableTabState } from './lobbyStableTab';
import {
  ensureLobbyTabLoaded,
  getCachedLobbyTabs,
  type LobbyLazyModuleKey,
} from './lobbyTabLoader';
import { renderLobbyTopBeam } from './lobbyTopBeam';

export type LobbyTabId = 'play' | 'campaign' | 'knights' | 'forge' | 'stable' | 'astrolabe' | 'road';

export type LobbyView = {
  show: (tab?: LobbyTabId) => void;
  hide: () => void;
  isVisible: () => boolean;
  setTab: (tab: LobbyTabId) => void;
  getTab: () => LobbyTabId;
  sync: () => void;
  dispose: () => void;
};

export type LobbyViewOpts = {
  meta: MetaStore;
  getHero: () => HeroId;
  onPickHero: (hero: HeroId) => void;
  onStartMatch: (choice: LobbyModeChoice) => void;
  onStartCampaign?: (chapterId: CampaignChapterId) => void;
  onStartTutorial?: () => void;
  onOpenHelp: (inspectMode?: LobbyModeChoice) => void;
  onOpenSettings: () => void;
  onChanged?: () => void;
  skillDemo?: LobbySkillDemoBridge;
};

/** 皇家比武主大厅：状态统筹与顶栏/主舞台/玩法区/各二级分页编排。 */
export function createLobbyView(host: HTMLElement, opts: LobbyViewOpts): LobbyView {
  let activeTab: LobbyTabId = 'play';
  const knightsState: KnightsTabState = {
    inspectHero: opts.getHero(),
    inspectSkillSlot: DEFAULT_ROSTER_SKILL_SLOT,
    savedScrollTop: 0,
  };
  let inspectModeChoice: PvpUnlockChoice | null = null;
  let modeDrawerOpen = false;
  let modeSecondaryExpanded = false;
  let bountyDrawerOpen = false;
  let inspectBountyStageId: DailyBountyStageId | null = null;
  let selectedChapterId: CampaignChapterId = 'ch1_hook';
  let openSkillSlot: SkillSlot | null = null;
  const roadState: RoadTabState = {
    openMilestoneId: null,
    focusedMilestoneId: null,
    pendingScrollId: null,
    savedScrollLeft: 0,
  };
  let savedCampaignScrollTop = 0;
  let visible = false;
  let toastMsg = '';
  let toastTimer = 0;
  let activeHeroSwitch: { hero: HeroId; dir: -1 | 1 } | null = null;
  let switchAnimTimer = 0;
  let goldPulseActive = false;
  let goldPulseTimer = 0;
  const forgeState: ForgeTabState = {
    filterSlot: 'all',
    selectedUid: null,
    hero: opts.getHero(),
    flashCraftUid: null,
  };
  const stableState: StableTabState = {
    hero: opts.getHero(),
    selectedUid: null,
    selectedHeroBound: false,
    subTab: 'detail',
    flashUid: null,
    flashMutated: false,
    pickAction: null,
  };
  const astrolabeState: AstrolabeTabState = {
    hero: opts.getHero(),
    selectedSlot: 0,
    filterSchool: 'all',
    salvageMode: false,
    prevWheelStepByHero: {},
  };
  let chestDropModal: ChestDropModalData | null = null;

  const clearHeroSwitchAnim = (): void => {
    activeHeroSwitch = null;
    if (switchAnimTimer) {
      window.clearTimeout(switchAnimTimer);
      switchAnimTimer = 0;
    }
  };

  const root = el('div', 'lobbyRoot');
  root.setAttribute('data-touch-control', '');
  root.dataset.lobbyTab = activeTab;

  const fieldBox = el('div', 'lobbyFieldBox');
  const topBeam = el('header', 'lobbyTopBeam');
  const stageBody = el('main', 'lobbyStageBody');
  const chestModalHost = el('div', 'lobbyChestModalHost');

  const crownBurstEl = el('div', 'lobbyCrownAutoBurst');
  crownBurstEl.setAttribute('aria-live', 'polite');
  crownBurstEl.dataset.crownAutoAnim = '1';
  const crownBurstPlayer = createCrownBurstPlayer(crownBurstEl);

  const toastEl = el('div', 'lobbyToast');
  toastEl.setAttribute('aria-live', 'polite');

  fieldBox.append(topBeam, stageBody, chestModalHost, crownBurstEl, toastEl);
  root.appendChild(fieldBox);
  host.appendChild(root);

  const clearCrownBurstAnim = (): void => {
    crownBurstPlayer.clear();
    if (goldPulseTimer) {
      window.clearTimeout(goldPulseTimer);
      goldPulseTimer = 0;
    }
    goldPulseActive = false;
  };

  const triggerGoldPulse = (durationMs = 1500): void => {
    goldPulseActive = true;
    if (goldPulseTimer) {
      window.clearTimeout(goldPulseTimer);
    }
    goldPulseTimer = window.setTimeout(() => {
      goldPulseActive = false;
      goldPulseTimer = 0;
      const plaque = topBeam.querySelector<HTMLElement>('.lobbyGoldPlaque');
      plaque?.classList.remove('isGoldGainPulse');
    }, durationMs);
  };

  /** 出战斗返回大厅时自动判定皇冠宝箱是否满 3 次：满则无需点击直接发大量金币+火漆+高品战具并播放开箱动画。 */
  const drainAndAnimateAutoCrownChest = (): boolean => {
    if (opts.meta.getState().crownProgress < CROWN_CHEST_TARGET) {
      return false;
    }
    let totalGold = 0;
    let totalVouchers = 0;
    let totalWax = 0;
    let openedCount = 0;
    const titlesUnlocked: string[] = [];
    const gearsGranted: OwnedGearItem[] = [];
    while (opts.meta.getState().crownProgress >= CROWN_CHEST_TARGET) {
      const got = opts.meta.openCrownChest();
      if (!got.ok) {
        break;
      }
      openedCount += 1;
      totalGold += got.goldGranted;
      totalVouchers += got.voucherGranted;
      totalWax += got.waxGranted ?? 0;
      if (got.bonusTitle) {
        titlesUnlocked.push(got.bonusTitle);
      }
      if (got.gearGranted) {
        gearsGranted.push(got.gearGranted);
      }
    }
    if (openedCount <= 0) {
      return false;
    }
    triggerGoldPulse(1600);
    opts.onChanged?.();
    render();
    crownBurstPlayer.play({ totalGold, totalVouchers, totalWax, gearsGranted, titlesUnlocked });
    return true;
  };

  root.addEventListener('click', (ev) => {
    const target = ev.target;
    if (bountyDrawerOpen) {
      const keepBounty =
        target instanceof Element &&
        (target.closest('.lobbyBountyModal') || target.closest('.lobbyBountyToggleBtn'));
      if (!keepBounty) {
        bountyDrawerOpen = false;
        inspectBountyStageId = null;
        render();
        return;
      }
    }
    if (modeDrawerOpen) {
      const keepDrawer =
        target instanceof Element &&
        (target.closest('.lobbyModeDrawer') || target.closest('.lobbyModeCardA'));
      if (!keepDrawer) {
        modeDrawerOpen = false;
        render();
        return;
      }
    }
    if (openSkillSlot !== null) {
      const keepSkill =
        target instanceof Element &&
        (target.closest('.lobbySkillPopover') || target.closest('.lobbyHexBadge'));
      if (!keepSkill) {
        clearHeroSwitchAnim();
        openSkillSlot = null;
        render();
        return;
      }
    }
    if (roadState.openMilestoneId !== null) {
      const keepRoad =
        target instanceof Element &&
        (target.closest('.roadMilestonePopover') ||
          target.closest('.roadNode') ||
          target.closest('[data-goto-road-milestone]'));
      if (!keepRoad) {
        roadState.openMilestoneId = null;
        roadState.focusedMilestoneId = null;
        render();
        return;
      }
    }
    if (
      activeTab !== 'play' &&
      (target === root || target === fieldBox || target === stageBody)
    ) {
      switchNavTab('play');
    }
  });

  const onWindowKeyDown = (ev: KeyboardEvent): void => {
    if (!visible || ev.key !== 'Escape') {
      return;
    }
    if (document.querySelector('.settingsOverlay.isOn, .helpOverlay.isOn')) {
      return;
    }
    if (chestDropModal !== null) {
      ev.preventDefault();
      chestDropModal = null;
      render();
      return;
    }
    if (activeTab === 'play') {
      if (inspectBountyStageId !== null) {
        ev.preventDefault();
        inspectBountyStageId = null;
        render();
        return;
      }
      if (bountyDrawerOpen || modeDrawerOpen || openSkillSlot !== null) {
        ev.preventDefault();
        bountyDrawerOpen = false;
        inspectBountyStageId = null;
        modeDrawerOpen = false;
        openSkillSlot = null;
        render();
      }
      return;
    }
    ev.preventDefault();
    if (roadState.openMilestoneId !== null) {
      roadState.openMilestoneId = null;
      roadState.focusedMilestoneId = null;
      render();
      return;
    }
    switchNavTab('play');
  };
  window.addEventListener('keydown', onWindowKeyDown);

  const showToast = (msg: string): void => {
    toastMsg = msg;
    toastEl.textContent = msg;
    if (msg) {
      toastEl.classList.remove('isOn');
      void toastEl.offsetWidth;
      toastEl.classList.add('isOn');
    } else {
      toastEl.classList.remove('isOn');
    }
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    if (msg) {
      toastTimer = window.setTimeout(() => {
        toastMsg = '';
        toastEl.classList.remove('isOn');
      }, 2600);
    }
  };

  const jumpToRoadMilestone = (milestoneId: string): void => {
    openSkillSlot = null;
    modeDrawerOpen = false;
    bountyDrawerOpen = false;
    chestDropModal = null;
    activeTab = 'road';
    roadState.focusedMilestoneId = milestoneId;
    roadState.openMilestoneId = milestoneId;
    roadState.pendingScrollId = milestoneId;
    render();
  };

  const jumpToCampaignChapter = (chapterId: CampaignChapterId): void => {
    openSkillSlot = null;
    modeDrawerOpen = false;
    bountyDrawerOpen = false;
    chestDropModal = null;
    roadState.openMilestoneId = null;
    roadState.focusedMilestoneId = null;
    selectedChapterId = chapterId;
    activeTab = 'campaign';
    render();
  };

  const pickFrontierCampaignChapter = (): CampaignChapterId => {
    const frontier = CAMPAIGN_CHAPTERS.find(
      (c) => opts.meta.isChapterUnlocked(c.id) && !opts.meta.isChapterCleared(c.id),
    );
    if (frontier) {
      return frontier.id;
    }
    const unlocked = CAMPAIGN_CHAPTERS.filter((c) => opts.meta.isChapterUnlocked(c.id));
    return unlocked[unlocked.length - 1]?.id ?? CAMPAIGN_CHAPTERS[0].id;
  };

  const switchNavTab = (nextTab: LobbyTabId): void => {
    openSkillSlot = null;
    modeDrawerOpen = false;
    bountyDrawerOpen = false;
    chestDropModal = null;
    forgeState.flashCraftUid = null;
    stableState.flashUid = null;
    stableState.pickAction = null;
    stableState.selectedHeroBound = false;
    if (nextTab !== 'road') {
      roadState.openMilestoneId = null;
      roadState.focusedMilestoneId = null;
    }
    const prevTab = activeTab;
    activeTab = nextTab;
    if (nextTab === 'knights') {
      knightsState.inspectHero = opts.getHero();
      if (prevTab !== 'knights') {
        knightsState.savedScrollTop = 0;
      }
    } else if (nextTab === 'forge') {
      const unlocked = opts.meta.unlockedHeroes();
      const curHero = opts.getHero();
      forgeState.hero = unlocked.includes(curHero) ? curHero : (unlocked[0] ?? 'hook');
      opts.meta.markAllGearSeen();
    } else if (nextTab === 'stable') {
      const unlocked = opts.meta.unlockedHeroes();
      const curHero = opts.getHero();
      stableState.hero = unlocked.includes(curHero) ? curHero : (unlocked[0] ?? 'hook');
      opts.meta.markAllMountsSeen();
    } else if (nextTab === 'astrolabe') {
      const unlocked = opts.meta.unlockedHeroes();
      const curHero = opts.getHero();
      astrolabeState.hero = unlocked.includes(curHero) ? curHero : (unlocked[0] ?? 'hook');
      astrolabeState.salvageMode = false;
      opts.meta.markAllAstrolabeSeen();
    } else if (nextTab === 'campaign' && prevTab !== 'campaign') {
      selectedChapterId = pickFrontierCampaignChapter();
      savedCampaignScrollTop = 0;
    }
    if (
      nextTab === 'play' ||
      nextTab === 'campaign' ||
      nextTab === 'knights' ||
      nextTab === 'forge' ||
      nextTab === 'stable' ||
      nextTab === 'astrolabe'
    ) {
      opts.meta.markLobbyTabSeen(nextTab);
    }
    render();
  };

  const attachBoardCloseBtn = (board: HTMLElement): void => {
    const closeBtn = el('button', 'lobbyBoardCloseBtnA', '×');
    closeBtn.type = 'button';
    closeBtn.dataset.lobbyAction = 'close-board';
    closeBtn.setAttribute('aria-label', '关闭并返回主界面');
    closeBtn.title = '返回主界面 (Esc)';
    closeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      switchNavTab('play');
    });
    board.appendChild(closeBtn);
  };

  /**
   * 主界面选英雄：选中的英雄即为实际出战英雄；
   * - 已解锁：立即切换为当前出战英雄；
   * - 未解锁：保持当前出战英雄不变，并提示前往英雄战役逐章解锁对应骑士。
   */
  const tryPickBattleHero = (id: HeroId, hintDir?: -1 | 1): void => {
    const unlocked = opts.meta.isHeroUnlocked(id);
    if (unlocked) {
      opts.meta.markHeroSeen(id);
      const prevHero = opts.getHero();
      if (prevHero !== id) {
        openSkillSlot = null;
        const ordered = allHeroesRankOrder();
        const prevIdx = ordered.indexOf(prevHero);
        const nextIdx = ordered.indexOf(id);
        let resolvedDir: -1 | 1 = hintDir ?? 1;
        if (hintDir === undefined && prevIdx >= 0 && nextIdx >= 0) {
          resolvedDir = nextIdx >= prevIdx ? 1 : -1;
        }
        activeHeroSwitch = { hero: id, dir: resolvedDir };
        if (switchAnimTimer) {
          window.clearTimeout(switchAnimTimer);
        }
        switchAnimTimer = window.setTimeout(() => {
          activeHeroSwitch = null;
          switchAnimTimer = 0;
        }, 480);
      }
      knightsState.inspectHero = id;
      opts.onPickHero(id);
      render();
      return;
    }
    const ch = campaignChapterForHero(id);
    if (!ch.available) {
      showToast(`「${heroZh(id)}」未解锁 · 对应「英雄战役 · ${ch.chapterNum}」试炼筹备中`);
    } else if (!opts.meta.isPveUnlocked()) {
      showToast(`「${heroZh(id)}」未解锁 · 先完成 1 局「破阵擂台」开启「英雄战役」，再逐章通关至${ch.chapterNum}「${ch.title}」解锁`);
    } else {
      showToast(`「${heroZh(id)}」未解锁 · 请在「英雄战役」逐章通关至${ch.chapterNum}「${ch.title}」解锁`);
    }
    const orb = root.querySelector<HTMLElement>(`.lobbyAvatarOrb[data-lobby-hero="${id}"]`);
    if (orb) {
      orb.classList.remove('isDeniedShake');
      void orb.offsetWidth;
      orb.classList.add('isDeniedShake');
    }
  };

  const renderPlayTab = (): void => {
    const state = opts.meta.getState();
    const onboarding = computeOnboardingProfile(state);
    const arena = arenaForTrophies(state.trophies);
    const unlockedList = opts.meta.unlockedHeroes();
    const pvpUnlocked = opts.meta.isPvpUnlocked();
    const equippedHero = opts.getHero();
    const showHero: HeroId =
      pvpUnlocked && opts.meta.isHeroUnlocked(equippedHero) ? equippedHero : (unlockedList[0] ?? 'hook');

    if (!bountyDrawerOpen) {
      inspectBountyStageId = null;
    }

    const grid = el('div', 'lobbyPlayStage lobbyPlayStageA');

    const centerCol = renderLobbyCenterStage({
      meta: opts.meta,
      showHero,
      pvpUnlocked,
      openSkillSlot,
      activeHeroSwitch,
      onOpenKnights: () => {
        modeDrawerOpen = false;
        bountyDrawerOpen = false;
        switchNavTab('knights');
      },
      onToggleSkillSlot: (nextSlot) => {
        clearHeroSwitchAnim();
        modeDrawerOpen = false;
        bountyDrawerOpen = false;
        openSkillSlot = nextSlot;
        render();
      },
    });

    const { bottomLeftDock, bountyModalOverlay } = renderLobbyBottomLeftDock({
      meta: opts.meta,
      arena,
      onboarding,
      showHero,
      unlockedList,
      bountyDrawerOpen,
      inspectBountyStageId,
      isVisible: () => visible && bountyDrawerOpen,
      onSetInspectBountyStageId: (id) => {
        inspectBountyStageId = id;
      },
      onToggleBountyDrawer: (open) => {
        openSkillSlot = null;
        modeDrawerOpen = false;
        inspectBountyStageId = null;
        bountyDrawerOpen = open;
        render();
      },
      onCloseBountyModal: () => {
        bountyDrawerOpen = false;
        inspectBountyStageId = null;
      },
      onDrainAutoCrownChest: () => {
        drainAndAnimateAutoCrownChest();
      },
      onTriggerGoldPulse: () => {
        triggerGoldPulse(1500);
      },
      onSetChestDropModal: (modal) => {
        chestDropModal = modal;
      },
      onSwitchNavTab: switchNavTab,
      onJumpToCampaignChapter: jumpToCampaignChapter,
      onChanged: opts.onChanged,
      showToast,
      render,
    });

    const bottomRightCol = renderLobbyModeDeck({
      meta: opts.meta,
      arena,
      onboarding,
      showHero,
      unlockedList,
      pvpUnlocked,
      modeDrawerOpen,
      modeSecondaryExpanded,
      inspectModeChoice,
      onSetModeDrawerOpen: (open) => {
        modeDrawerOpen = open;
      },
      onSetModeSecondaryExpanded: (expanded) => {
        modeSecondaryExpanded = expanded;
      },
      onSetInspectModeChoice: (choice) => {
        inspectModeChoice = choice;
      },
      onClearHeroSwitchAnim: clearHeroSwitchAnim,
      onCloseOtherPopups: () => {
        openSkillSlot = null;
        bountyDrawerOpen = false;
      },
      onPickHero: opts.onPickHero,
      onStartMatch: opts.onStartMatch,
      onJumpToCampaignChapter: jumpToCampaignChapter,
      showToast,
      render,
    });

    const playChildren: HTMLElement[] = [centerCol];
    if (onboarding.showPlayGearRack) {
      playChildren.push(
        renderPlayGearRack({
          meta: opts.meta,
          hero: showHero,
          showMountAlert: onboarding.showPlayMountCard,
          onOpenForge: (slot) => {
            forgeState.hero = showHero;
            forgeState.filterSlot = slot;
            forgeState.selectedUid = opts.meta.getHeroGear(showHero)[slot]?.uid ?? null;
            switchNavTab('forge');
          },
          onOpenStable: () => openStableForHero(showHero),
          onOpenAstrolabe: () => openAstrolabeForHero(showHero),
        }),
      );
    }
    playChildren.push(bottomLeftDock, bottomRightCol);
    if (bountyModalOverlay) {
      playChildren.push(bountyModalOverlay);
    }
    grid.append(...playChildren);
    stageBody.appendChild(grid);
  };

  const openStableForHero = (targetHero: HeroId): void => {
    stableState.hero = targetHero;
    stableState.selectedUid = null;
    stableState.subTab = 'detail';
    stableState.pickAction = null;
    stableState.selectedHeroBound = false;
    switchNavTab('stable');
  };

  const openAstrolabeForHero = (targetHero: HeroId): void => {
    astrolabeState.hero = targetHero;
    astrolabeState.salvageMode = false;
    switchNavTab('astrolabe');
  };

  const renderLazyTabPlaceholder = (key: LobbyLazyModuleKey, label: string): void => {
    const board = el('div', 'lobbyOakBoard');
    const sheet = el('div', 'lobbyParchmentInner');
    sheet.style.display = 'grid';
    sheet.style.placeItems = 'center';
    sheet.style.minHeight = '220px';
    sheet.appendChild(el('p', 'lobbyToastMsg', `正在开启${label}…`));
    board.appendChild(sheet);
    attachBoardCloseBtn(board);
    stageBody.appendChild(board);
    void ensureLobbyTabLoaded(key, () => {
      if (visible && activeTab === key) {
        render();
      }
    });
  };

  const renderKnightsTab = (): void => {
    const fn = getCachedLobbyTabs().knights;
    if (!fn) {
      renderLazyTabPlaceholder('knights', '骑士名册');
      return;
    }
    fn({
      meta: opts.meta,
      stageBody,
      knightsState,
      getHero: opts.getHero,
      skillDemo: opts.skillDemo,
      onDeployHeroToPlay: (target) => {
        opts.skillDemo?.unmount();
        activeTab = 'play';
        tryPickBattleHero(target);
        showToast(`已切换出战骑士：${heroZh(target)}`);
      },
      onOpenStable: (targetHero) => {
        opts.skillDemo?.unmount();
        openStableForHero(targetHero);
      },
      onJumpToCampaignChapter: (chapterId) => jumpToCampaignChapter(chapterId),
      onJumpToRoadMilestone: (milestoneId) => jumpToRoadMilestone(milestoneId),
      onChanged: opts.onChanged,
      attachBoardCloseBtn,
      showToast,
      render,
    });
  };

  const renderRoadTab = (): void => {
    const fn = getCachedLobbyTabs().road;
    if (!fn) {
      renderLazyTabPlaceholder('road', '荣耀大道');
      return;
    }
    fn({
      meta: opts.meta,
      stageBody,
      roadState,
      getHero: opts.getHero,
      onPickHero: opts.onPickHero,
      onJumpToKnight: (targetHero) => {
        knightsState.inspectHero = targetHero;
        activeTab = 'knights';
        render();
      },
      onChanged: opts.onChanged,
      attachBoardCloseBtn,
      showToast,
      render,
    });
  };

  const renderCampaignTab = (): void => {
    const fn = getCachedLobbyTabs().campaign;
    if (!fn) {
      renderLazyTabPlaceholder('campaign', '英雄战役');
      return;
    }
    fn({
      meta: opts.meta,
      stageBody,
      selectedChapterId,
      savedScrollTop: savedCampaignScrollTop,
      onSaveScrollTop: (top) => {
        savedCampaignScrollTop = top;
      },
      onSelectChapter: (id) => {
        selectedChapterId = id;
      },
      onStartCampaign: opts.onStartCampaign,
      attachBoardCloseBtn,
      showToast,
      render,
    });
  };

  const renderForgeBoard = (): void => {
    const fn = getCachedLobbyTabs().forge;
    if (!fn) {
      renderLazyTabPlaceholder('forge', '皇家铁匠铺');
      return;
    }
    const board = el('div', 'lobbyOakBoard');
    const sheet = el('div', 'lobbyParchmentInner isForge');
    fn({
      body: sheet,
      meta: opts.meta,
      forgeState,
      showToast,
      onChanged: () => opts.onChanged?.(),
      onRerender: () => render(),
      onSwitchHero: (nextHero) => {
        if (opts.meta.isHeroUnlocked(nextHero)) {
          opts.onPickHero(nextHero);
        }
      },
      onOpenStable: () => {
        stableState.hero = forgeState.hero;
        stableState.selectedUid = null;
        stableState.subTab = 'detail';
        stableState.pickAction = null;
        stableState.selectedHeroBound = false;
        switchNavTab('stable');
      },
      onOpenAstrolabe: () => openAstrolabeForHero(forgeState.hero),
    });
    board.appendChild(sheet);
    attachBoardCloseBtn(board);
    stageBody.appendChild(board);
  };

  const renderStableBoard = (): void => {
    const fn = getCachedLobbyTabs().stable;
    if (!fn) {
      renderLazyTabPlaceholder('stable', '皇家马厩');
      return;
    }
    const board = el('div', 'lobbyOakBoard');
    const sheet = el('div', 'lobbyParchmentInner isStable');
    fn({
      body: sheet,
      meta: opts.meta,
      stableState,
      showToast,
      onChanged: () => opts.onChanged?.(),
      onRerender: () => render(),
      onSwitchHero: (nextHero) => {
        if (opts.meta.isHeroUnlocked(nextHero)) {
          opts.onPickHero(nextHero);
        }
      },
    });
    board.appendChild(sheet);
    attachBoardCloseBtn(board);
    stageBody.appendChild(board);
  };

  const renderAstrolabeBoard = (): void => {
    const fn = getCachedLobbyTabs().astrolabe;
    if (!fn) {
      renderLazyTabPlaceholder('astrolabe', '王庭圣印星盘');
      return;
    }
    const board = el('div', 'lobbyOakBoard');
    const sheet = el('div', 'lobbyParchmentInner isAstrolabe');
    fn({
      body: sheet,
      meta: opts.meta,
      astrolabeState,
      showToast,
      onChanged: () => opts.onChanged?.(),
      onRerender: () => render(),
      onSwitchHero: (nextHero) => {
        if (opts.meta.isHeroUnlocked(nextHero)) {
          opts.onPickHero(nextHero);
        }
      },
      onOpenForge: () => {
        forgeState.hero = astrolabeState.hero;
        forgeState.filterSlot = 'lance';
        forgeState.selectedUid = opts.meta.getHeroGear(astrolabeState.hero).lance?.uid ?? null;
        switchNavTab('forge');
      },
      onOpenStable: () => openStableForHero(astrolabeState.hero),
    });
    board.appendChild(sheet);
    attachBoardCloseBtn(board);
    stageBody.appendChild(board);
  };

  const render = (): void => {
    const prevRoadScroller = stageBody.querySelector<HTMLElement>('.roadScroller');
    if (prevRoadScroller) {
      roadState.savedScrollLeft = prevRoadScroller.scrollLeft;
    }
    const prevRosterList = stageBody.querySelector<HTMLElement>('.armoryRosterList');
    if (prevRosterList) {
      knightsState.savedScrollTop = prevRosterList.scrollTop;
    }
    const prevCampaignList = stageBody.querySelector<HTMLElement>('.campaignChapterList');
    if (prevCampaignList) {
      savedCampaignScrollTop = prevCampaignList.scrollTop;
    }
    root.dataset.lobbyTab = activeTab;
    root.classList.toggle(
      'hasPopupOpen',
      chestDropModal !== null ||
        (activeTab === 'play' && (modeDrawerOpen || bountyDrawerOpen || openSkillSlot !== null)),
    );
    renderLobbyTopBeam({
      root,
      topBeam,
      meta: opts.meta,
      activeTab,
      equippedHero: opts.getHero(),
      goldPulseActive,
      modeDrawerOpen,
      bountyDrawerOpen,
      inspectModeChoice,
      onSwitchNavTab: switchNavTab,
      onTryPickBattleHero: tryPickBattleHero,
      onClosePlayDrawers: () => {
        modeDrawerOpen = false;
        bountyDrawerOpen = false;
      },
      onStartTutorial: opts.onStartTutorial,
      onOpenHelp: opts.onOpenHelp,
      onOpenSettings: opts.onOpenSettings,
      showToast,
      render,
    });
    if (activeTab !== 'knights') {
      opts.skillDemo?.unmount();
    }
    stageBody.replaceChildren();
    if (activeTab === 'play') {
      renderPlayTab();
    } else if (activeTab === 'campaign') {
      renderCampaignTab();
    } else if (activeTab === 'knights') {
      renderKnightsTab();
    } else if (activeTab === 'forge') {
      renderForgeBoard();
    } else if (activeTab === 'stable') {
      renderStableBoard();
    } else if (activeTab === 'astrolabe') {
      renderAstrolabeBoard();
    } else {
      renderRoadTab();
    }
    chestModalHost.replaceChildren();
    if (chestDropModal) {
      const activeHero = opts.getHero();
      const modalData = chestDropModal;
      chestModalHost.appendChild(
        renderChestDropModal({
          data: modalData,
          hero: activeHero,
          onEquipNow: () => {
            const res = opts.meta.equipGear(activeHero, modalData.gear.uid);
            showToast(res.message);
            if (res.ok) {
              modalData.equippedToHero = activeHero;
              opts.onChanged?.();
              render();
            }
          },
          onGoForge: () => {
            forgeState.hero = activeHero;
            forgeState.filterSlot = modalData.gear.slot;
            forgeState.selectedUid = modalData.gear.uid;
            chestDropModal = null;
            switchNavTab('forge');
          },
          onClose: () => {
            chestDropModal = null;
            render();
          },
        }),
      );
    }
    if (toastMsg) {
      toastEl.textContent = toastMsg;
      toastEl.classList.add('isOn');
    }
  };

  const chestTickTimer = window.setInterval(() => {
    if (!visible) {
      return;
    }
    if (activeTab === 'play') {
      let flippedReady = false;
      for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
        const slotEl = stageBody.querySelector<HTMLElement>(`[data-battle-chest-slot="${i}"]`);
        if (!slotEl || slotEl.dataset.chestState !== 'unlocking') {
          continue;
        }
        const st = opts.meta.chestSlotStatus(i);
        if (st.state === 'ready') {
          flippedReady = true;
          break;
        }
        const timerNode = slotEl.querySelector<HTMLElement>(`[data-chest-timer="${i}"]`);
        if (timerNode) {
          timerNode.textContent = formatChestCountdown(st.remainSec);
        }
        const progNode = slotEl.querySelector<HTMLElement>(`[data-chest-prog="${i}"]`);
        if (progNode) {
          progNode.style.width = `${Math.max(4, Math.round(st.progress * 100))}%`;
        }
      }
      if (flippedReady) {
        render();
      }
    }
  }, 1000);

  const unsub = opts.meta.subscribe(() => {
    if (visible) {
      render();
    }
  });

  return {
    show(tab) {
      if (tab) {
        activeTab = tab;
      }
      if (activeTab === 'campaign') {
        selectedChapterId = pickFrontierCampaignChapter();
      }
      clearHeroSwitchAnim();
      openSkillSlot = null;
      modeDrawerOpen = false;
      chestDropModal = null;
      inspectModeChoice = null;
      roadState.openMilestoneId = null;
      roadState.focusedMilestoneId = null;
      knightsState.inspectHero = opts.getHero();
      knightsState.savedScrollTop = 0;
      savedCampaignScrollTop = 0;
      forgeState.hero = opts.getHero();
      forgeState.flashCraftUid = null;
      knightsState.inspectSkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
      stableState.hero = opts.getHero();
      stableState.flashUid = null;
      stableState.pickAction = null;
      stableState.selectedHeroBound = false;
      astrolabeState.hero = opts.getHero();
      astrolabeState.salvageMode = false;
      if (activeTab === 'forge') {
        opts.meta.markAllGearSeen();
      }
      if (activeTab === 'stable') {
        opts.meta.markAllMountsSeen();
      }
      if (activeTab === 'astrolabe') {
        opts.meta.markAllAstrolabeSeen();
      }
      if (
        activeTab === 'play' ||
        activeTab === 'campaign' ||
        activeTab === 'knights' ||
        activeTab === 'forge' ||
        activeTab === 'stable' ||
        activeTab === 'astrolabe'
      ) {
        opts.meta.markLobbyTabSeen(activeTab);
      }
      visible = true;
      root.classList.add('isOn');
      if (!drainAndAnimateAutoCrownChest()) {
        render();
      }
      const saddleMigration = opts.meta.consumeSaddleMigrationNotice();
      const crestMigration = opts.meta.consumeCrestMigrationNotice();
      const migrationNotice = [crestMigration, saddleMigration].filter(Boolean).join(' · ');
      if (migrationNotice) {
        showToast(migrationNotice);
      }
    },
    hide() {
      clearHeroSwitchAnim();
      clearCrownBurstAnim();
      crownBurstEl.classList.remove('isPlaying');
      openSkillSlot = null;
      modeDrawerOpen = false;
      chestDropModal = null;
      chestModalHost.replaceChildren();
      inspectModeChoice = null;
      roadState.openMilestoneId = null;
      roadState.focusedMilestoneId = null;
      opts.skillDemo?.unmount();
      visible = false;
      root.classList.remove('isOn', 'hasPopupOpen');
    },
    isVisible: () => visible,
    setTab(tab) {
      clearHeroSwitchAnim();
      openSkillSlot = null;
      modeDrawerOpen = false;
      chestDropModal = null;
      forgeState.flashCraftUid = null;
      stableState.flashUid = null;
      stableState.pickAction = null;
      stableState.selectedHeroBound = false;
      astrolabeState.salvageMode = false;
      inspectModeChoice = null;
      if (tab !== 'road') {
        roadState.openMilestoneId = null;
        roadState.focusedMilestoneId = null;
      }
      if (tab === 'knights' && activeTab !== 'knights') {
        knightsState.inspectSkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
        knightsState.savedScrollTop = 0;
      }
      if (tab === 'forge') {
        forgeState.hero = opts.getHero();
        opts.meta.markAllGearSeen();
        opts.meta.markLobbyTabSeen('forge');
      }
      if (tab === 'stable') {
        stableState.hero = opts.getHero();
        opts.meta.markAllMountsSeen();
        opts.meta.markLobbyTabSeen('stable');
      }
      if (tab === 'astrolabe') {
        astrolabeState.hero = opts.getHero();
        opts.meta.markAllAstrolabeSeen();
        opts.meta.markLobbyTabSeen('astrolabe');
      }
      if (tab === 'campaign' && activeTab !== 'campaign') {
        selectedChapterId = pickFrontierCampaignChapter();
        savedCampaignScrollTop = 0;
      }
      activeTab = tab;
      if (visible) {
        render();
      }
    },
    getTab: () => activeTab,
    sync() {
      if (visible) {
        render();
      }
    },
    dispose() {
      unsub();
      window.removeEventListener('keydown', onWindowKeyDown);
      opts.skillDemo?.unmount();
      window.clearInterval(chestTickTimer);
      clearHeroSwitchAnim();
      clearCrownBurstAnim();
      if (toastTimer) {
        window.clearTimeout(toastTimer);
      }
      root.remove();
    },
  };
}
