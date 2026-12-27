import {
  canonicalToDisplaySlot,
  heroArchetypeOf,
  heroKitProfileOf,
  isHeroPassiveSlot,
} from '../heroes/heroArchetype';
import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import {
  crownChestIconUrl,
  heroAvatarUrl,
  heroStandeeUrl,
} from '../heroes/heroAvatars';
import { lobbySkillOverview } from '../heroes/kitLabels';
import { skillIconUrl } from '../heroes/skillIcons';
import type { SkillSlot } from '../input/actionTypes';
import type { DailyBountyStageId } from '../core/dailyBounties';
import { heroTechSlots } from '../core/heroTechSlots';
import { heroPlaystyles, techBranchSpec, techIdsForHero } from '../core/hookTech';
import { KOF_SLOT_LABELS, isKofHeroTrial, type KofSlotIndex } from '../core/kofDuel';
import type { MetaStore } from '../core/metaSave';
import {
  CHEST_SLOT_COUNT,
  CROWN_CHEST_TARGET,
  PVP_CHOICE_UNLOCK_ORDER,
  allHeroesRankOrder,
  arenaForTrophies,
  crownChestGoldForArena,
  isPvpUnlockChoice,
  nextArenaFor,
  pvpChoiceLabel,
  pvpModeBrief,
  type LobbyModeChoice,
  type PvpUnlockChoice,
} from '../core/rankSystem';
import {
  CAMPAIGN_CHAPTERS,
  campaignChapterForHero,
  type CampaignChapterId,
} from '../core/pveTypes';
import { DEFAULT_ROSTER_SKILL_SLOT } from '../core/skillDemoMeta';
import {
  GEAR_RARITY_META,
  GEAR_TEMPLATES,
  type OwnedGearItem,
} from '../core/knightGear';
import { computeOnboardingProfile } from '../core/onboardingStage';
import { forgeAnvilSvg, gearItemSvg, waxSealSvg } from './gearIcons';
import {
  renderChestDropModal,
  renderPlayGearRack,
  renderPlayMountCard,
  type ChestDropModalData,
} from './lobbyPlayCards';
import type { ForgeTabState } from './lobbyForgeTab';
import {
  HERO_ROLE_BRIEF,
  arenaBadgeCrestSvg,
  battleChestSvg,
  crossedSwordsSvg,
  crownIconSvg,
  crownSlotSvg,
  el,
  formatChestCountdown,
  gearSvg,
  goldCoinSvg,
  makeImg,
  makeNewBadge,
  modeEmblemSvg,
  mountSkillIcon,
  padlockSvg,
  targetGuideSvg,
  trophyGobletSvg,
} from './lobbyIcons';
import type { KnightsTabState } from './lobbyKnightsTab';
import type { RoadTabState } from './lobbyRoadTab';
import type { StableTabState } from './lobbyStableTab';
import {
  ensureLobbyTabLoaded,
  getCachedLobbyTabs,
  type LobbyLazyModuleKey,
} from './lobbyTabLoader';
import type { LobbySkillDemoBridge } from '../render/skillDemoSandbox';

export type LobbyTabId = 'play' | 'campaign' | 'knights' | 'forge' | 'stable' | 'road';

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

/** 皇家比武主大厅：匹配出战（钩刺与PvP初始解锁） / 英雄战役（免解锁满配试炼） / 骑士名册（介绍+技能+荣耀大道跳转） / 荣耀大道（其余骑士与强化解锁+全节点点击悬浮窗）。 */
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
  let crownBurstTimer = 0;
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
    subTab: 'detail',
    flashUid: null,
    flashMutated: false,
    pendingHybrid: null,
  };
  let chestDropModal: ChestDropModalData | null = null;

  const clearHeroSwitchAnim = (): void => {
    activeHeroSwitch = null;
    if (switchAnimTimer) {
      window.clearTimeout(switchAnimTimer);
      switchAnimTimer = 0;
    }
  };

  const clearCrownBurstAnim = (): void => {
    if (crownBurstTimer) {
      window.clearTimeout(crownBurstTimer);
      crownBurstTimer = 0;
    }
    if (goldPulseTimer) {
      window.clearTimeout(goldPulseTimer);
      goldPulseTimer = 0;
    }
    goldPulseActive = false;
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

  const toastEl = el('div', 'lobbyToast');
  toastEl.setAttribute('aria-live', 'polite');

  fieldBox.append(topBeam, stageBody, chestModalHost, crownBurstEl, toastEl);
  root.appendChild(fieldBox);
  host.appendChild(root);

  const playCrownAutoBurstAnim = (info: {
    totalGold: number;
    totalVouchers: number;
    totalWax: number;
    gearsGranted: readonly OwnedGearItem[];
    titlesUnlocked: readonly string[];
  }): void => {
    if (crownBurstTimer) {
      window.clearTimeout(crownBurstTimer);
      crownBurstTimer = 0;
    }
    crownBurstEl.replaceChildren();
    crownBurstEl.dataset.goldGranted = String(info.totalGold);
    crownBurstEl.dataset.vouchersGranted = String(info.totalVouchers);
    crownBurstEl.dataset.waxGranted = String(info.totalWax);
    crownBurstEl.dataset.gearCount = String(info.gearsGranted.length);

    const backdrop = el('span', 'crownAutoBackdropGlow');
    const sunburst = el('span', 'crownAutoSunburst');
    const coinsField = el('div', 'crownAutoCoinsField');
    const coinCount = 12;
    for (let i = 0; i < coinCount; i += 1) {
      const ang = (i / coinCount) * Math.PI * 2 - Math.PI * 0.5;
      const dist = 88 + (i % 3) * 26;
      const dx = Math.round(Math.cos(ang) * dist);
      const dy = Math.round(Math.sin(ang) * dist * 0.76 - 14);
      const coin = el('span', 'crownAutoFlyCoin');
      coin.style.setProperty('--coin-dx', `${dx}px`);
      coin.style.setProperty('--coin-dy', `${dy}px`);
      coin.style.setProperty('--coin-delay', `${(i % 4) * 45}ms`);
      coin.innerHTML = goldCoinSvg(20);
      coinsField.appendChild(coin);
    }

    const stageCard = el('div', 'crownAutoStageCard');
    const ribbon = el(
      'span',
      'crownAutoRibbon',
      `★ 皇冠宝箱满 ${CROWN_CHEST_TARGET}/${CROWN_CHEST_TARGET} 自动开启 ★`,
    );
    const chestWrap = el('div', 'crownAutoChestWrap');
    chestWrap.appendChild(makeImg(crownChestIconUrl(), 'crownAutoChestImg', '皇冠宝箱开启'));

    const rewardRow = el('div', 'crownAutoRewardRow');
    const bigCoin = el('span', 'crownAutoBigCoin');
    bigCoin.innerHTML = goldCoinSvg(26);
    rewardRow.append(bigCoin, el('strong', 'crownAutoGoldText', `金币 +${info.totalGold}`));
    if (info.totalWax > 0) {
      const waxTag = el('span', 'crownAutoWaxTag');
      waxTag.innerHTML = `${waxSealSvg(16)}<span>火漆 +${info.totalWax}</span>`;
      rewardRow.appendChild(waxTag);
    }

    const topGear = info.gearsGranted[info.gearsGranted.length - 1];
    const bonusParts: string[] = [`双倍奖杯券 +${info.totalVouchers}`];
    if (info.titlesUnlocked.length > 0) {
      bonusParts.push(`新称号「${info.titlesUnlocked.join(' / ')}」`);
    } else if (topGear) {
      bonusParts.push('战具已入铁匠铺军械库');
    } else {
      bonusParts.push('金币已直接入账');
    }
    const subLine = el('span', 'crownAutoBonusSub', bonusParts.join(' · '));

    stageCard.append(ribbon, chestWrap, rewardRow);
    if (topGear) {
      const tpl = GEAR_TEMPLATES[topGear.templateId];
      const rm = GEAR_RARITY_META[topGear.rarity];
      const gearStrip = el('div', `crownAutoGearStrip isRarity-${topGear.rarity}`);
      const gIcon = el('span', 'crownAutoGearIcon');
      gIcon.innerHTML = gearItemSvg(topGear.templateId, topGear.rarity, 28);
      const gText = el('span', 'crownAutoGearText');
      gText.append(
        el('span', `gearRarityBadge isMini isRarity-${topGear.rarity}`, rm.label),
        el('strong', '', tpl.name),
      );
      gearStrip.append(gIcon, gText);
      stageCard.appendChild(gearStrip);
    }
    stageCard.appendChild(subLine);
    crownBurstEl.append(backdrop, sunburst, coinsField, stageCard);

    crownBurstEl.classList.remove('isPlaying');
    void crownBurstEl.offsetWidth;
    crownBurstEl.classList.add('isPlaying');
    crownBurstTimer = window.setTimeout(() => {
      crownBurstEl.classList.remove('isPlaying');
      crownBurstTimer = 0;
    }, 2850);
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
    goldPulseActive = true;
    if (goldPulseTimer) {
      window.clearTimeout(goldPulseTimer);
    }
    goldPulseTimer = window.setTimeout(() => {
      goldPulseActive = false;
      goldPulseTimer = 0;
      const plaque = topBeam.querySelector<HTMLElement>('.lobbyGoldPlaque');
      plaque?.classList.remove('isGoldGainPulse');
    }, 1600);
    opts.onChanged?.();
    render();
    playCrownAutoBurstAnim({ totalGold, totalVouchers, totalWax, gearsGranted, titlesUnlocked });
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

  const switchNavTab = (nextTab: LobbyTabId): void => {
    openSkillSlot = null;
    modeDrawerOpen = false;
    bountyDrawerOpen = false;
    chestDropModal = null;
    forgeState.flashCraftUid = null;
    stableState.flashUid = null;
    stableState.pendingHybrid = null;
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
    } else if (nextTab === 'campaign' && prevTab !== 'campaign') {
      selectedChapterId = pickFrontierCampaignChapter();
      savedCampaignScrollTop = 0;
    }
    if (
      nextTab === 'play' ||
      nextTab === 'campaign' ||
      nextTab === 'knights' ||
      nextTab === 'forge' ||
      nextTab === 'stable'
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

  const renderTopBeam = (): void => {
    const state = opts.meta.getState();
    const arena = arenaForTrophies(state.trophies);
    const next = nextArenaFor(state.trophies);
    const unlockedList = opts.meta.unlockedHeroes();
    const pvpUnlocked = opts.meta.isPvpUnlocked();
    const equippedHero = opts.getHero();
    const showHero: HeroId =
      pvpUnlocked && opts.meta.isHeroUnlocked(equippedHero) ? equippedHero : (unlockedList[0] ?? 'hook');

    topBeam.replaceChildren();
    topBeam.classList.toggle('isPlayFloating', activeTab === 'play');

    let leftWidget: HTMLElement;
    if (activeTab === 'play') {
      const leftPlaque = el('button', 'lobbyTopPlaque isFloatingCardA');
      leftPlaque.type = 'button';
      leftPlaque.dataset.lobbyAction = 'open-road';
      leftPlaque.title = next
        ? `${arena.name} · 距${next.shortName}差 ${Math.max(0, next.minTrophies - state.trophies)} 杯（点击查看荣耀大道）`
        : `${arena.name} · 最高 ${state.bestTrophies} 杯（点击查看荣耀大道）`;

      const crestBox = el('span', 'lobbyCrestBoxA');
      crestBox.innerHTML = arenaBadgeCrestSvg(arena);

      const rankInfo = el('span', 'lobbyRankInfoA');
      const rankRow = el('span', 'lobbyRankRowA');
      rankRow.appendChild(el('strong', 'lobbyArenaCapsuleName', arena.name));
      const cupPill = el('span', 'lobbyCupBadgeA');
      const goblet = el('span', 'lobbyGobletIcon');
      goblet.innerHTML = trophyGobletSvg();
      cupPill.append(goblet, el('strong', 'lobbyCupNum', String(state.trophies)));
      rankRow.appendChild(cupPill);

      const progTrack = el('span', 'lobbyTopProgTrack');
      const progFill = el('span', 'lobbyTopProgFill');
      const pct = next
        ? Math.max(
            8,
            Math.min(
              100,
              ((state.trophies - arena.minTrophies) / Math.max(1, next.minTrophies - arena.minTrophies)) * 100,
            ),
          )
        : 100;
      progFill.style.width = `${pct}%`;
      progTrack.appendChild(progFill);
      rankInfo.append(rankRow, progTrack);

      leftPlaque.append(crestBox, rankInfo);
      leftPlaque.addEventListener('click', (ev) => {
        ev.preventDefault();
        switchNavTab('road');
      });
      leftWidget = leftPlaque;
    } else {
      const backBtn = el('button', 'lobbyBackHomeBtnA');
      backBtn.type = 'button';
      backBtn.dataset.lobbyNav = 'play';
      backBtn.dataset.lobbyAction = 'back-home';
      backBtn.title = '返回对战主界面 (Esc)';
      backBtn.append(
        el('span', 'lobbyBackArrowA', '←'),
        el('span', 'lobbyTabLabel', '返回主界面'),
      );
      backBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        switchNavTab('play');
      });
      leftWidget = backBtn;
    }

    // 顶部中轴：主大厅展示暖羊皮皇家出战铭牌（点击直达骑士名册换骑；已解锁 >= 2 人时左右附轻巧快切箭标）；二级页展示三大功能分页切换胶囊条
    let centerWidget: HTMLElement;
    if (activeTab === 'play') {
      const unlockedOrdered = allHeroesRankOrder().filter((id) => opts.meta.isHeroUnlocked(id));
      const hasNewHero = unlockedOrdered.some((id) => id !== showHero && opts.meta.isHeroNew(id));
      const canQuickCycle = pvpUnlocked && unlockedOrdered.length >= 2;

      const headerWrap = el('div', 'lobbyHeroHeaderWrap');
      headerWrap.dataset.unlockedCount = String(unlockedOrdered.length);
      headerWrap.dataset.totalCount = String(HERO_IDS.length);

      const cycleUnlockedHero = (dir: -1 | 1): void => {
        if (unlockedOrdered.length < 2) {
          return;
        }
        const curIdx = unlockedOrdered.indexOf(showHero);
        const safeIdx = curIdx >= 0 ? curIdx : 0;
        const nextIdx = (safeIdx + dir + unlockedOrdered.length) % unlockedOrdered.length;
        modeDrawerOpen = false;
        bountyDrawerOpen = false;
        tryPickBattleHero(unlockedOrdered[nextIdx], dir);
      };

      const prevBtn = el(
        'button',
        canQuickCycle ? 'lobbyHeroQuickArrow isPrev' : 'lobbyHeroQuickArrow isPrev isDisabled',
      );
      prevBtn.type = 'button';
      prevBtn.dataset.lobbyAction = 'prev-hero';
      prevBtn.disabled = !canQuickCycle;
      prevBtn.setAttribute('aria-label', canQuickCycle ? '切换上一位已解锁骑士' : '解锁更多骑士后可快捷切换');
      prevBtn.title = canQuickCycle ? '切换上一位已解锁骑士' : '初始仅解锁 1 位骑士，解锁更多骑士后即可快捷切换';
      prevBtn.innerHTML =
        '<svg width="10" height="14" viewBox="0 0 10 14" fill="none" aria-hidden="true"><path d="M7.8 2L2.6 7L7.8 12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      prevBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!canQuickCycle) {
          return;
        }
        cycleUnlockedHero(-1);
      });
      headerWrap.appendChild(prevBtn);

      const heroPill = el('button', 'lobbyHeroHeaderPill');
      heroPill.type = 'button';
      heroPill.dataset.lobbyAction = 'open-knights-roster';
      heroPill.dataset.isNew = hasNewHero ? '1' : '0';
      heroPill.title = '点击前往「骑士名册」切换出战骑士或查看技能演示';

      const nameRow = el('span', 'lobbyHeroPillText');
      const heroStyleMode = opts.meta.getHeroStyleMode(showHero);
      const heroStyles = heroPlaystyles(showHero);
      const heroAnyUnlocked = techIdsForHero(showHero).some(
        (tid) => opts.meta.isTechUnlocked(tid) && opts.meta.isTechEnabled(tid),
      );
      const activeStyleTag = heroAnyUnlocked
        ? heroStyleMode === 'a'
          ? heroStyles.a.name
          : heroStyleMode === 'b'
            ? heroStyles.b.name
            : '双派混搭'
        : HERO_ROLE_BRIEF[showHero];
      nameRow.append(
        el('strong', 'lobbyScrollHeroName', heroZh(showHero)),
        el('span', 'lobbyHeroPillDot', '·'),
        el(
          'span',
          'lobbyScrollMountTag',
          pvpUnlocked ? activeStyleTag : `${HERO_ROLE_BRIEF[showHero]} · 待解锁`,
        ),
      );

      const switchChip = el('span', 'lobbyHeroSwitchChip');
      switchChip.append(
        el('span', 'lobbyHeroSwitchArrows', '⇄'),
        el('span', 'lobbyHeroSwitchLabel', '换骑'),
        el('span', 'lobbyHeroSwitchCount', `${unlockedOrdered.length}/${HERO_IDS.length}`),
      );
      if (hasNewHero) {
        switchChip.appendChild(makeNewBadge('isPillChipBadge'));
      }

      heroPill.append(nameRow, switchChip);
      heroPill.addEventListener('click', (ev) => {
        ev.preventDefault();
        modeDrawerOpen = false;
        bountyDrawerOpen = false;
        switchNavTab('knights');
      });
      headerWrap.appendChild(heroPill);

      const nextBtn = el(
        'button',
        canQuickCycle ? 'lobbyHeroQuickArrow isNext' : 'lobbyHeroQuickArrow isNext isDisabled',
      );
      nextBtn.type = 'button';
      nextBtn.dataset.lobbyAction = 'next-hero';
      nextBtn.disabled = !canQuickCycle;
      nextBtn.setAttribute('aria-label', canQuickCycle ? '切换下一位已解锁骑士' : '解锁更多骑士后可快捷切换');
      nextBtn.title = canQuickCycle ? '切换下一位已解锁骑士' : '初始仅解锁 1 位骑士，解锁更多骑士后即可快捷切换';
      nextBtn.innerHTML =
        '<svg width="10" height="14" viewBox="0 0 10 14" fill="none" aria-hidden="true"><path d="M2.2 2L7.4 7L2.2 12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      nextBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!canQuickCycle) {
          return;
        }
        cycleUnlockedHero(1);
      });
      headerWrap.appendChild(nextBtn);

      centerWidget = headerWrap;
    } else {
      const claimCount = opts.meta.claimableMilestones().length;
      const unseenGear = opts.meta.unseenGearCount();
      const stableBadge =
        opts.meta.claimableMountCodexCount() + (opts.meta.mergeableMountPairCount() > 0 ? 1 : 0);
      const subNav = el('nav', 'lobbySubNavPill');
      subNav.setAttribute('aria-label', '大厅分页');
      const items: readonly { id: LobbyTabId; label: string; badge?: number }[] = [
        { id: 'knights', label: '骑士名册' },
        { id: 'forge', label: '铁匠铺', badge: unseenGear },
        { id: 'stable', label: '皇家马厩', badge: stableBadge },
        { id: 'campaign', label: '英雄战役' },
        { id: 'road', label: '荣耀大道', badge: claimCount },
      ];
      for (const item of items) {
        const tabBtn = el('button', 'lobbySubNavBtn');
        tabBtn.type = 'button';
        tabBtn.dataset.lobbyNav = item.id;
        tabBtn.classList.toggle('isOn', activeTab === item.id);
        const tabIsNew =
          activeTab !== item.id &&
          (item.id === 'campaign' || item.id === 'knights' || item.id === 'forge' || item.id === 'stable') &&
          opts.meta.isLobbyTabNew(item.id);
        tabBtn.dataset.isNew = tabIsNew ? '1' : '0';
        tabBtn.appendChild(el('span', 'lobbyTabLabel', item.label));
        if (item.badge && item.badge > 0) {
          tabBtn.appendChild(el('span', 'lobbyGoldOrbBadge isInlineSub', String(item.badge)));
        } else if (tabIsNew) {
          tabBtn.appendChild(makeNewBadge('isTabBadge'));
        }
        tabBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          if (item.id === 'campaign' && !opts.meta.isPveUnlocked()) {
            showToast('「英雄战役」未解锁 · 完成 1 局「破阵擂台」（不论胜负）即可开启英雄战役与皇家马球！');
            return;
          }
          switchNavTab(item.id);
        });
        subNav.appendChild(tabBtn);
      }
      centerWidget = subNav;
    }

    const rightControls = el('div', 'lobbyTopControls');

    const goldBtn = el(
      'button',
      goldPulseActive ? 'lobbyGoldPlaque isCoinPillA isGoldGainPulse' : 'lobbyGoldPlaque isCoinPillA',
    );
    goldBtn.type = 'button';
    goldBtn.dataset.lobbyAction = 'open-road-gold';
    goldBtn.title = '金币余额（PvP 获胜宝箱、战后翻牌与皇冠宝箱产出 · 用于荣耀大道解锁与铁匠铺重铸升品）';
    const coinIcon = el('span', 'lobbyGoldCoinIcon');
    coinIcon.innerHTML = goldCoinSvg(20);
    goldBtn.append(coinIcon, el('strong', 'lobbyGoldNum', String(state.gold)));
    goldBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      switchNavTab('road');
    });
    rightControls.appendChild(goldBtn);

    const onboardingTop = computeOnboardingProfile(state);
    root.dataset.onboardingStage = String(onboardingTop.stage);

    if (onboardingTop.showWaxInTopBar) {
      const waxBtn = el('button', 'lobbyWaxPlaque isWaxPillA');
      waxBtn.type = 'button';
      waxBtn.dataset.lobbyAction = 'open-forge-wax';
      waxBtn.title = `重铸火漆 ${state.reforgeWax}（开启宝箱、每日悬赏与战后翻牌产出 · 点击前往皇家铁匠铺重铸词条与淬火升品）`;
      const waxIcon = el('span', 'lobbyWaxIcon');
      waxIcon.innerHTML = waxSealSvg(17);
      waxBtn.append(waxIcon, el('strong', 'lobbyWaxNum', String(state.reforgeWax)));
      waxBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        switchNavTab('forge');
      });
      rightControls.appendChild(waxBtn);
    }

    const tutIsNew = opts.meta.isTutorialNew();
    const tutWrap = el('div', 'lobbyTutorialWrap');
    const tutBtn = el(
      'button',
      tutIsNew ? 'lobbyTutorialBtn isTutPillA isRecommended' : 'lobbyTutorialBtn isTutPillA',
    );
    tutBtn.type = 'button';
    tutBtn.dataset.lobbyAction = 'start-tutorial';
    tutBtn.dataset.isNew = tutIsNew ? '1' : '0';
    tutBtn.title = '【钩刺】五技与快捷键 1–5 + 鼠标瞄准操作引导';
    const tutIcon = el('span', 'lobbyTutSvgWrap');
    tutIcon.innerHTML = targetGuideSvg(16);
    tutBtn.append(tutIcon, el('span', 'lobbyTutorialLabel', '引导'));
    if (tutIsNew) {
      tutBtn.appendChild(makeNewBadge('isTutorialBadge'));
    }
    const triggerTutorial = (ev: Event): void => {
      ev.preventDefault();
      ev.stopPropagation();
      opts.meta.markTutorialSeen();
      if (opts.onStartTutorial) {
        opts.onStartTutorial();
      } else {
        render();
      }
    };
    tutBtn.addEventListener('click', triggerTutorial);
    tutWrap.appendChild(tutBtn);

    if (tutIsNew && activeTab === 'play' && !modeDrawerOpen && !bountyDrawerOpen) {
      const guideTip = el('button', 'lobbyTutorialGuideTip');
      guideTip.type = 'button';
      guideTip.dataset.tutorialGuide = '1';
      guideTip.setAttribute('aria-label', '点击进入新手引导');
      const pointerRow = el('span', 'lobbyTutorialGuideMain');
      pointerRow.append(
        el('span', 'lobbyTutorialGuideHand', '☝'),
        el('strong', 'lobbyTutorialGuideTitle', '新手推荐：1 分钟上手操作'),
      );
      const subRow = el('span', 'lobbyTutorialGuideSub', '亦可直接点右下「开始对战」');
      guideTip.append(pointerRow, subRow);
      guideTip.addEventListener('click', triggerTutorial);
      tutWrap.appendChild(guideTip);
    }
    rightControls.appendChild(tutWrap);

    const helpBtn = el('button', 'lobbySquareBtn isWoodIconA', '?');
    helpBtn.type = 'button';
    helpBtn.setAttribute('aria-label', '怎么玩');
    helpBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenHelp(inspectModeChoice ?? opts.meta.getState().preferredMode);
    });

    const gearBtn = el('button', 'lobbySquareBtn isWoodIconA');
    gearBtn.type = 'button';
    gearBtn.setAttribute('aria-label', '设置');
    gearBtn.innerHTML = gearSvg();
    gearBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenSettings();
    });

    rightControls.append(helpBtn, gearBtn);
    topBeam.append(leftWidget, centerWidget, rightControls);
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

    const grid = el('div', 'lobbyPlayStage lobbyPlayStageA');
    const switchingNow = activeHeroSwitch !== null && activeHeroSwitch.hero === showHero;

    // ========== 中轴主角：露天皇家校场石台 + 大立绘（点击直达骑士名册换骑）+ 5 技能徽章 ==========
    const centerCol = el('section', 'lobbyLeftShowcase lobbyCenterStageA');
    centerCol.classList.toggle('isSkillPopOpen', openSkillSlot !== null);
    if (switchingNow && activeHeroSwitch) {
      centerCol.classList.add('isHeroSwitching');
      centerCol.dataset.switchDir = activeHeroSwitch.dir > 0 ? 'next' : 'prev';
      centerCol.style.setProperty('--switch-dx', String(activeHeroSwitch.dir));
    }

    const pedestalStage = el('div', 'lobbyPedestalStageA');
    const stonePedestal = el('div', 'lobbyStonePedestalA');
    stonePedestal.setAttribute('aria-hidden', 'true');
    stonePedestal.appendChild(el('span', 'lobbyStonePedestalInnerA'));

    const standeeWrap = el(
      'button',
      pvpUnlocked ? 'lobbyStandeeWrap isOpenStageA' : 'lobbyStandeeWrap isOpenStageA isPreviewLocked',
    );
    standeeWrap.type = 'button';
    standeeWrap.dataset.lobbyAction = 'standee-open-knights';
    standeeWrap.setAttribute('aria-label', `${heroZh(showHero)}与坐骑，点击前往骑士名册切换出战骑士`);
    standeeWrap.title = '点击前往「骑士名册」切换出战骑士或查看技能演示';
    const standeeAura = el('span', 'lobbyStandeeAura');
    standeeAura.setAttribute('aria-hidden', 'true');
    const standeeImg = makeImg(heroStandeeUrl(showHero), 'lobbyStandeeImg isLargeA', `${heroZh(showHero)}与坐骑`);
    standeeWrap.append(standeeAura, standeeImg);
    standeeWrap.addEventListener('click', (ev) => {
      ev.preventDefault();
      modeDrawerOpen = false;
      bountyDrawerOpen = false;
      switchNavTab('knights');
    });

    pedestalStage.append(stonePedestal, standeeWrap);

    const hexWrap = el('div', 'lobbyHexWrap isSkillTrayA');
    const hexRow = el('div', 'lobbyHexRow');
    const techSlots = heroTechSlots(showHero);
    const heroProfile = heroKitProfileOf(showHero);
    const heroArch = heroArchetypeOf(showHero);
    // 主大厅底盘与技能条顺序：[P 常驻被动] + [1 / 2 / 3 主动技] + [4 必杀技]
    const allSlots: readonly SkillSlot[] = [
      heroProfile.passive.canonicalSlot,
      heroProfile.activeSlots[0],
      heroProfile.activeSlots[1],
      heroProfile.activeSlots[2],
      5,
    ];

    allSlots.forEach((slotNum, orderIdx) => {
      const overview = lobbySkillOverview(showHero, slotNum);
      const techSlot = slotNum <= 4 ? techSlots[slotNum - 1] : undefined;
      const isPassive = isHeroPassiveSlot(showHero, slotNum);
      const disp = canonicalToDisplaySlot(showHero, slotNum);
      const isEnhanced =
        techSlot?.kind === 'live' &&
        opts.meta.isTechUnlocked(techSlot.techId) &&
        opts.meta.isTechEnabled(techSlot.techId);
      const iconUrl = slotNum === 5 ? skillIconUrl(showHero, 5) : (techSlot?.iconUrl ?? skillIconUrl(showHero, slotNum));

      const hexBtn = el('button', 'lobbyHexBadge isSquareMedalA');
      hexBtn.type = 'button';
      hexBtn.dataset.lobbySkillSlot = String(slotNum);
      hexBtn.dataset.skillKind = slotNum === 5 ? 'ult' : isPassive ? 'passive' : 'active';
      hexBtn.setAttribute('aria-label', `${overview.name}${isEnhanced ? '（已加强）' : ''}`);
      hexBtn.setAttribute('aria-expanded', openSkillSlot === slotNum ? 'true' : 'false');
      hexBtn.classList.toggle('isLit', Boolean(isEnhanced));
      hexBtn.classList.toggle('isUlt', slotNum === 5);
      hexBtn.classList.toggle('isPassive', isPassive);
      hexBtn.classList.toggle('isActive', openSkillSlot === slotNum);
      hexBtn.style.setProperty('--skill-stagger', String(orderIdx));
      hexBtn.title = isPassive
        ? `常驻被动 · ${overview.name}（${heroArch.label} · 点击查看说明）`
        : isEnhanced
          ? `${overview.name}（已强化 · 点击查看说明）`
          : `${overview.name}（点击查看技能说明）`;

      const inner = el('span', 'lobbyHexInner');
      mountSkillIcon(inner, iconUrl, 'lobbyHexImg', showHero, slotNum, overview.name);
      const keyCap = el(
        'span',
        isPassive ? 'lobbySkillKeyCapA isPassiveCap' : 'lobbySkillKeyCapA',
        disp === 'P' ? 'P' : String(disp),
      );
      keyCap.setAttribute('aria-hidden', 'true');
      hexBtn.append(inner, keyCap);

      if (isEnhanced) {
        const star = el('span', 'lobbyHexBoostStar', '★');
        star.setAttribute('aria-hidden', 'true');
        hexBtn.appendChild(star);
      }

      hexBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        clearHeroSwitchAnim();
        modeDrawerOpen = false;
        bountyDrawerOpen = false;
        openSkillSlot = openSkillSlot === slotNum ? null : slotNum;
        render();
      });
      hexRow.appendChild(hexBtn);
    });
    hexWrap.appendChild(hexRow);

    if (openSkillSlot !== null) {
      const activeOverview = lobbySkillOverview(showHero, openSkillSlot);
      const activeTechSlot = openSkillSlot <= 4 ? techSlots[openSkillSlot - 1] : undefined;
      const activeEnhanced =
        activeTechSlot?.kind === 'live' &&
        opts.meta.isTechUnlocked(activeTechSlot.techId) &&
        opts.meta.isTechEnabled(activeTechSlot.techId);
      const activeIconUrl =
        openSkillSlot === 5
          ? skillIconUrl(showHero, 5)
          : (activeTechSlot?.iconUrl ?? skillIconUrl(showHero, openSkillSlot));

      const pop = el('div', 'lobbySkillPopover');
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', `${activeOverview.name}技能说明`);
      pop.dataset.skillSlot = String(openSkillSlot);
      pop.dataset.enhanced = activeEnhanced ? '1' : '0';
      const popOrderIdx = allSlots.indexOf(openSkillSlot);
      pop.style.setProperty('--pop-slot-offset', String((popOrderIdx >= 0 ? popOrderIdx : 2) - 2));

      const popHead = el('div', 'lobbySkillPopHead');
      const iconFrame = el('span', 'lobbySkillPopIconFrame');
      mountSkillIcon(
        iconFrame,
        activeIconUrl,
        'lobbySkillPopIcon',
        showHero,
        openSkillSlot,
        activeOverview.name,
      );

      const titleStack = el('div', 'lobbySkillPopTitleCol');
      const nameRow = el('div', 'lobbySkillPopNameRow');
      nameRow.append(
        el('strong', 'lobbySkillPopName', activeOverview.name),
        el('span', 'lobbySkillPopSlotTag', activeOverview.slotLabel),
        el('span', 'lobbySkillPopMetaTag', activeOverview.metaTag),
      );
      titleStack.appendChild(nameRow);
      if (activeEnhanced && activeTechSlot?.kind === 'live') {
        const activeBranch = opts.meta.getTechBranch(activeTechSlot.techId);
        const branchSpec = techBranchSpec(activeTechSlot.techId, activeBranch);
        titleStack.appendChild(
          el(
            'span',
            'lobbySkillPopBoostChip',
            `★ ${branchSpec.tag} · ${branchSpec.name}`,
          ),
        );
      }

      const closePopBtn = el('button', 'lobbySkillPopClose', '×');
      closePopBtn.type = 'button';
      closePopBtn.setAttribute('aria-label', '关闭技能说明');
      closePopBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        clearHeroSwitchAnim();
        openSkillSlot = null;
        render();
      });

      popHead.append(iconFrame, titleStack, closePopBtn);
      pop.appendChild(popHead);
      pop.appendChild(el('p', 'lobbySkillPopDesc', activeOverview.desc));

      if (activeEnhanced && activeTechSlot?.kind === 'live') {
        const activeBranch = opts.meta.getTechBranch(activeTechSlot.techId);
        const branchSpec = techBranchSpec(activeTechSlot.techId, activeBranch);
        const boostBox = el('div', 'lobbySkillPopBoost');
        boostBox.append(
          el(
            'div',
            'lobbySkillPopBoostTitle',
            `★ 加强说明 · 流派 ${activeBranch.toUpperCase()}「${branchSpec.name}」`,
          ),
          el('p', 'lobbySkillPopBoostText', branchSpec.effect),
        );
        pop.appendChild(boostBox);
      }

      hexWrap.appendChild(pop);
    }

    const skillBarRow = el('div', 'lobbySkillBarRow');
    skillBarRow.appendChild(hexWrap);
    centerCol.append(pedestalStage, skillBarRow);

    // ========== 左下军需与导航坞：双层宝箱匣（上眉栏 3 皇冠虚影变实体 + 下排 4 槽胜场宝箱） + 下排三大功能卡 ==========
    const bottomLeftDock = el(
      'aside',
      bountyDrawerOpen ? 'lobbyBottomLeftDockA isBountyOpen' : 'lobbyBottomLeftDockA',
    );

    const chestTray = el('div', 'lobbyBattleChestRack lobbyChestTrayA');
    chestTray.setAttribute('aria-label', '皇冠与胜场宝箱匣');

    const chestReady = state.crownProgress >= CROWN_CHEST_TARGET;
    const expectedCrownGold = crownChestGoldForArena(arena.index);
    const crownHeaderBtn = el(
      'button',
      chestReady
        ? 'lobbyChestPlaque isCrownHeaderA isReady'
        : 'lobbyChestPlaque isCrownHeaderA',
    );
    crownHeaderBtn.type = 'button';
    crownHeaderBtn.dataset.lobbyAction = 'open-chest';
    crownHeaderBtn.dataset.crownProgress = String(state.crownProgress);
    const remainCrowns = Math.max(0, CROWN_CHEST_TARGET - state.crownProgress);
    crownHeaderBtn.title = chestReady
      ? `皇冠已集满 ${CROWN_CHEST_TARGET}/${CROWN_CHEST_TARGET} · 点击开启皇冠宝箱领取 ${expectedCrownGold} 金币与双倍奖杯券`
      : `皇冠宝箱已集 ${state.crownProgress}/${CROWN_CHEST_TARGET} 冠 · 再集 ${remainCrowns} 冠出战斗后自动开箱，直接获得 ${expectedCrownGold} 金币与双倍奖杯券`;

    const crownPipsRow = el('span', 'lobbyCrownPipsRowA');
    for (let c = 0; c < CROWN_CHEST_TARGET; c += 1) {
      const filled = c < state.crownProgress;
      const pip = el('span', filled ? 'lobbyCrownPipA isFilled' : 'lobbyCrownPipA isGhost');
      pip.dataset.crownPip = String(c);
      pip.dataset.filled = filled ? '1' : '0';
      pip.innerHTML = crownSlotSvg(filled);
      crownPipsRow.appendChild(pip);
    }

    const crownEndGroup = el('span', 'lobbyCrownEndA');
    crownEndGroup.append(
      el('span', 'lobbyCrownArrowA', '▸'),
      makeImg(crownChestIconUrl(), 'lobbyChestArt isMiniCrownImg', '皇冠宝箱'),
    );

    const srCrownCount = el(
      'span',
      'lobbyChestCount lobbySrOnly',
      `${state.crownProgress}/${CROWN_CHEST_TARGET}`,
    );
    crownHeaderBtn.append(crownPipsRow, crownEndGroup, srCrownCount);
    crownHeaderBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (opts.meta.getState().crownProgress >= CROWN_CHEST_TARGET) {
        drainAndAnimateAutoCrownChest();
        return;
      }
      const curProgress = opts.meta.getState().crownProgress;
      const needMore = Math.max(0, CROWN_CHEST_TARGET - curProgress);
      showToast(
        `皇冠宝箱已点亮 ${curProgress}/${CROWN_CHEST_TARGET} 冠 · 再获 ${needMore} 冠出战斗后自动开箱，直接发放 ${expectedCrownGold} 金币！`,
      );
    });

    const bountyBoard = opts.meta.dailyBountyBoard();
    const claimableStageCount = bountyBoard.claimableStageCount;
    const allStagesClaimed =
      bountyBoard.stages.length > 0 && bountyBoard.stages.every((s) => s.claimed);
    const bountyToggleBtn = el(
      'button',
      [
        'lobbyBountyToggleBtn',
        bountyDrawerOpen ? 'isOpen' : '',
        claimableStageCount > 0 ? 'hasClaimable' : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    bountyToggleBtn.type = 'button';
    bountyToggleBtn.dataset.lobbyAction = 'toggle-bounties';
    bountyToggleBtn.dataset.claimableCount = String(claimableStageCount);
    bountyToggleBtn.dataset.bountyPoints = String(bountyBoard.points);
    bountyToggleBtn.setAttribute('aria-expanded', bountyDrawerOpen ? 'true' : 'false');
    bountyToggleBtn.title =
      claimableStageCount > 0
        ? `每日骑士悬赏（${bountyBoard.points}/${bountyBoard.maxPoints}）：${claimableStageCount} 档阶段奖励可领取！`
        : `每日骑士悬赏（今日进度 ${bountyBoard.points}/${bountyBoard.maxPoints}）：任选喜欢的任务凑满 100 领全部阶段大奖`;
    bountyToggleBtn.append(
      el('span', 'lobbyBountyToggleIcon', allStagesClaimed ? '✓' : '📜'),
      el('span', 'lobbyBountyToggleText', '悬赏'),
    );
    if (claimableStageCount > 0) {
      bountyToggleBtn.appendChild(
        el('span', 'lobbyGoldOrbBadge isBountyOrb', String(claimableStageCount)),
      );
    }
    bountyToggleBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openSkillSlot = null;
      modeDrawerOpen = false;
      inspectBountyStageId = null;
      bountyDrawerOpen = !bountyDrawerOpen;
      render();
    });

    const chestTopRow = el('div', 'lobbyChestTopRowA');
    chestTopRow.append(crownHeaderBtn, bountyToggleBtn);
    chestTray.appendChild(chestTopRow);

    const triggerGoldPulse = (): void => {
      goldPulseActive = true;
      if (goldPulseTimer) {
        window.clearTimeout(goldPulseTimer);
      }
      goldPulseTimer = window.setTimeout(() => {
        goldPulseActive = false;
        goldPulseTimer = 0;
        const plaque = topBeam.querySelector<HTMLElement>('.lobbyGoldPlaque');
        plaque?.classList.remove('isGoldGainPulse');
      }, 1500);
    };

    if (!bountyDrawerOpen) {
      inspectBountyStageId = null;
    }

    let bountyModalOverlay: HTMLElement | null = null;
    if (bountyDrawerOpen) {
      const buildBounty = getCachedLobbyTabs().bounty;
      if (buildBounty) {
        bountyModalOverlay = buildBounty({
          meta: opts.meta,
          bountyBoard,
          open: bountyDrawerOpen,
          inspectStageId: inspectBountyStageId,
          onSetInspectStageId: (id) => {
            inspectBountyStageId = id;
          },
          onClose: () => {
            bountyDrawerOpen = false;
            inspectBountyStageId = null;
          },
          onClaimSuccess: () => {
            triggerGoldPulse();
            opts.onChanged?.();
          },
          showToast,
          render,
        });
      } else {
        void ensureLobbyTabLoaded('bounty', () => {
          if (visible && bountyDrawerOpen) {
            render();
          }
        });
      }
    }

    const openChestWithModal = (slotIdx: number, fallbackName: string): void => {
      const opened = opts.meta.openBattleChest(slotIdx);
      showToast(opened.message);
      if (opened.ok) {
        if (opened.gearGranted) {
          chestDropModal = {
            chestName: opened.chestName ?? fallbackName,
            goldGranted: opened.goldGranted,
            waxGranted: opened.waxGranted ?? 1,
            gear: opened.gearGranted,
            mountBonus: opened.mountBonus,
          };
        }
        opts.onChanged?.();
        render();
      }
    };

    const chestSlotsRow = el('div', 'lobbyChestSlotsRowA');
    const anyUnlocking = opts.meta.hasUnlockingBattleChest();
    for (let slotIdx = 0; slotIdx < CHEST_SLOT_COUNT; slotIdx += 1) {
      const st = opts.meta.chestSlotStatus(slotIdx);
      const slotBtn = el('button', `lobbyBattleChestSlot isMiniChestA is-${st.state}`);
      slotBtn.type = 'button';
      slotBtn.dataset.battleChestSlot = String(slotIdx);
      slotBtn.dataset.chestState = st.state;

      if (!st.chest || st.state === 'empty') {
        slotBtn.append(
          el('span', 'miniChestPlusA', '+'),
          el('span', 'miniChestSubA', '空位'),
        );
        slotBtn.title = '空宝箱位 · PvP 获胜后掉落当前段位计时宝箱（开出金币、火漆与骑士战具）';
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          showToast('PvP 对战获胜即可获得段位宝箱，计时开启后产出金币、重铸火漆与骑士战具！');
        });
      } else if (st.state === 'sealed') {
        const mins = Math.max(1, Math.round(st.chest.durationSec / 60));
        const iconSpan = el('span', 'battleChestSvgWrap');
        iconSpan.innerHTML = battleChestSvg(st.chest.arenaIndex, false);
        const srName = el('span', 'lobbySrOnly', st.chest.chestName);
        slotBtn.append(iconSpan, el('span', 'miniChestSubA', `${mins}分`), srName);
        slotBtn.title = `${st.chest.chestName}（解锁需 ${mins} 分钟 · 开启可得 ${st.chest.goldReward} 金币、火漆与战具，${anyUnlocking ? '等待当前宝箱解锁' : '点击开始解锁'}）`;
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const got = opts.meta.startChestUnlock(slotIdx);
          showToast(got.message);
          if (got.ok) {
            render();
          }
        });
      } else if (st.state === 'unlocking') {
        const iconSpan = el('span', 'battleChestSvgWrap');
        iconSpan.innerHTML = battleChestSvg(st.chest.arenaIndex, false);
        const timerEl = el('strong', 'battleChestTimer miniChestSubA', formatChestCountdown(st.remainSec));
        timerEl.dataset.chestTimer = String(slotIdx);
        const progTrack = el('span', 'battleChestProgTrack');
        const progFill = el('span', 'battleChestProgFill');
        progFill.dataset.chestProg = String(slotIdx);
        progFill.style.width = `${Math.max(4, Math.round(st.progress * 100))}%`;
        progTrack.appendChild(progFill);
        slotBtn.append(iconSpan, timerEl, progTrack);
        slotBtn.title = `${st.chest.chestName}解锁中 · 开启可得 ${st.chest.goldReward} 金币、火漆与战具`;
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const cur = opts.meta.chestSlotStatus(slotIdx);
          if (cur.state === 'ready') {
            openChestWithModal(slotIdx, st.chest!.chestName);
            return;
          }
          showToast(
            `「${st.chest!.chestName}」解锁剩余 ${formatChestCountdown(cur.remainSec)}，完成后开启可得 ${st.chest!.goldReward} 金币、火漆与战具`,
          );
        });
      } else {
        const iconSpan = el('span', 'battleChestSvgWrap');
        iconSpan.innerHTML = battleChestSvg(st.chest.arenaIndex, false);
        slotBtn.append(iconSpan, el('strong', 'miniChestSubA isReadyText', '开启!'));
        slotBtn.title = `点击开启「${st.chest.chestName}」领取 ${st.chest.goldReward} 金币、火漆与骑士战具`;
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          openChestWithModal(slotIdx, st.chest!.chestName);
        });
      }
      chestSlotsRow.appendChild(slotBtn);
    }
    chestTray.appendChild(chestSlotsRow);

    const navDock = el('nav', 'lobbyNavDockA');
    navDock.setAttribute('aria-label', '主大厅功能入口');

    // 1) 骑士名册（展示当前出战头像 + 解锁数/New 提醒，直达全骑士换骑与技能演示）
    const knightsNew = opts.meta.isLobbyTabNew('knights');
    const knightsBtn = el('button', 'lobbyDockCardA');
    knightsBtn.type = 'button';
    knightsBtn.dataset.lobbyNav = 'knights';
    knightsBtn.dataset.isNew = knightsNew ? '1' : '0';
    knightsBtn.title = `骑士名册 · 已解锁 ${unlockedList.length}/${HERO_IDS.length}，点击切换出战骑士或查看技能`;
    knightsBtn.append(
      makeImg(heroAvatarUrl(showHero), 'lobbyDockAvatarThumb', heroZh(showHero)),
      el('span', 'lobbyTabLabel', '骑士名册'),
    );
    if (knightsNew) {
      knightsBtn.appendChild(makeNewBadge('isTabBadge'));
    } else {
      knightsBtn.appendChild(el('span', 'lobbyDockSubPill isCount', `${unlockedList.length}/${HERO_IDS.length}`));
    }
    knightsBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      switchNavTab('knights');
    });

    // 2) 皇家铁匠铺（骑士战具三件套装配、副词条重铸与淬火升品）
    const unseenGear = opts.meta.unseenGearCount();
    const forgeIsNew = opts.meta.isLobbyTabNew('forge');
    const forgeBtn = el(
      'button',
      onboarding.stage === 0 && state.gearInventory.length === 0
        ? 'lobbyDockCardA isForgeDockA isOnboardingSoft'
        : 'lobbyDockCardA isForgeDockA',
    );
    forgeBtn.type = 'button';
    forgeBtn.dataset.lobbyNav = 'forge';
    forgeBtn.dataset.isNew = unseenGear > 0 || forgeIsNew ? '1' : '0';
    forgeBtn.title = `皇家铁匠铺 · 已藏战具 ${state.gearInventory.length} 件，火漆 ${state.reforgeWax}，点击装配/重铸/升品`;
    const forgeIcon = el('span', 'lobbyDockSvgWrap');
    forgeIcon.innerHTML = forgeAnvilSvg(18);
    forgeBtn.append(forgeIcon, el('span', 'lobbyTabLabel', '铁匠铺'));
    if (unseenGear > 0) {
      forgeBtn.appendChild(el('span', 'lobbyGoldOrbBadge isDockOrb', String(unseenGear)));
    } else if (forgeIsNew) {
      forgeBtn.appendChild(makeNewBadge('isTabBadge'));
    } else if (state.gearInventory.length > 0) {
      forgeBtn.appendChild(el('span', 'lobbyDockSubPill isCount', `${state.gearInventory.length}件`));
    }
    forgeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      switchNavTab('forge');
    });

    // 3) 英雄战役
    const pveUnlocked = opts.meta.isPveUnlocked();
    const nextQuickChapter = !pveUnlocked
      ? CAMPAIGN_CHAPTERS[0]
      : (CAMPAIGN_CHAPTERS.find(
          (c) => opts.meta.isChapterUnlocked(c.id) && !opts.meta.isChapterCleared(c.id),
        ) ??
        [...CAMPAIGN_CHAPTERS].reverse().find((c) => opts.meta.isChapterUnlocked(c.id)) ??
        CAMPAIGN_CHAPTERS[0]);
    const quickIsNew = pveUnlocked && (opts.meta.isChapterNew(nextQuickChapter.id) || opts.meta.isLobbyTabNew('campaign'));
    const campaignBtn = el(
      'button',
      !pveUnlocked ? 'lobbyDockCardA lobbyPveQuickBtn isPveLocked' : 'lobbyDockCardA lobbyPveQuickBtn',
    );
    campaignBtn.type = 'button';
    campaignBtn.dataset.lobbyNav = 'campaign';
    campaignBtn.dataset.lobbyAction = 'open-campaign';
    campaignBtn.dataset.pveLocked = pveUnlocked ? '0' : '1';
    campaignBtn.dataset.isNew = quickIsNew ? '1' : '0';
    campaignBtn.title = !pveUnlocked
      ? '未解锁 · 完成 1 局「破阵擂台」（不论胜负）即可开启英雄战役'
      : `前往英雄战役 · ${nextQuickChapter.chapterNum}「${nextQuickChapter.title}」`;
    const swordsIcon = el('span', 'lobbyDockSvgWrap');
    swordsIcon.innerHTML = crossedSwordsSvg(18);
    campaignBtn.append(swordsIcon, el('span', 'lobbyTabLabel', '英雄战役'));
    if (!pveUnlocked) {
      const lockChip = el('span', 'lobbyDockSubPill isLock', '');
      lockChip.innerHTML = padlockSvg(11);
      campaignBtn.appendChild(lockChip);
    } else if (quickIsNew) {
      campaignBtn.appendChild(makeNewBadge('isQuickBadge'));
    } else {
      campaignBtn.appendChild(el('span', 'lobbyDockSubPill', nextQuickChapter.chapterNum));
    }
    campaignBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (!pveUnlocked) {
        showToast('「英雄战役」未解锁 · 完成 1 局「破阵擂台」（不论胜负）即可开启英雄战役与皇家马球！');
        return;
      }
      opts.meta.markLobbyTabSeen('campaign');
      jumpToCampaignChapter(nextQuickChapter.id);
    });

    // 4) 荣耀大道
    const claimCount = opts.meta.claimableMilestones().length;
    const roadBtn = el('button', 'lobbyDockCardA');
    roadBtn.type = 'button';
    roadBtn.dataset.lobbyNav = 'road';
    const crownIcon = el('span', 'lobbyDockSvgWrap');
    crownIcon.innerHTML = crownIconSvg(18);
    roadBtn.append(crownIcon, el('span', 'lobbyTabLabel', '荣耀大道'));
    if (claimCount > 0) {
      roadBtn.appendChild(el('span', 'lobbyGoldOrbBadge isDockOrb', String(claimCount)));
    }
    roadBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      switchNavTab('road');
    });

    navDock.append(knightsBtn, forgeBtn, campaignBtn, roadBtn);
    bottomLeftDock.append(chestTray, navDock);

    // ========== 右下黄金出战区：单张「当前玩法切换卡（点击展开 7 玩法抽屉）」+ 巨型鎏金【开始对战】 ==========
    const bottomRightCol = el(
      'section',
      modeDrawerOpen ? 'lobbyRightMatch lobbyBottomRightA isModeOpen' : 'lobbyRightMatch lobbyBottomRightA',
    );

    const activeChoice: LobbyModeChoice = opts.meta.isPvpChoiceUnlocked(state.preferredMode)
      ? state.preferredMode
      : 'arenaBrawl';
    const shownBriefChoice: PvpUnlockChoice =
      inspectModeChoice ?? (isPvpUnlockChoice(activeChoice) ? activeChoice : 'arenaBrawl');
    const activeBrief = pvpModeBrief(shownBriefChoice);
    const briefUnlocked = pvpUnlocked && opts.meta.isPvpChoiceUnlocked(shownBriefChoice);
    const cardBrief = isPvpUnlockChoice(activeChoice) ? pvpModeBrief(activeChoice) : null;

    const choices: readonly { id: PvpUnlockChoice; label: string; multiKind?: 'fourTeams' | 'bounty8' }[] =
      PVP_CHOICE_UNLOCK_ORDER.map((id) => ({
        id,
        label: pvpChoiceLabel(id),
        multiKind:
          id === 'fourTeams'
            ? ('fourTeams' as const)
            : id === 'bounty8' || id === 'ironRoyale' || id === 'ironRally' || id === 'bombTag'
              ? ('bounty8' as const)
              : undefined,
      }));
    const anyModeIsNew = choices.some(
      (item) => opts.meta.isPvpChoiceUnlocked(item.id) && opts.meta.isPvpChoiceNew(item.id),
    );

    const formatRallySec = (sec: number): string => {
      const s = Math.max(0, sec);
      if (s >= 60) {
        const mins = Math.floor(s / 60);
        const rem = s - mins * 60;
        return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
      }
      return `${s.toFixed(1)}s`;
    };
    const rallyRec = opts.meta.getRallyRecord();
    const pinballRec = opts.meta.getPinballRecord();
    const ringTiltRec = opts.meta.getRingTiltRecord();

    const modeSelectorWrap = el('div', 'lobbyModeSelectorWrapA');

    const modeCardBtn = el('button', modeDrawerOpen ? 'lobbyModeCardA isOpen' : 'lobbyModeCardA');
    modeCardBtn.type = 'button';
    modeCardBtn.dataset.lobbyAction = 'toggle-mode-drawer';
    modeCardBtn.setAttribute('aria-expanded', modeDrawerOpen ? 'true' : 'false');
    const modeLeft = el('span', 'lobbyModeCardLeftA');
    const emblemBox = el('span', `lobbyModeEmblemA is-${activeChoice}`);
    emblemBox.innerHTML = modeEmblemSvg(activeChoice);
    const modeTitles = el('span', 'lobbyModeTitlesA');
    const activeMetaText =
      activeChoice === 'ironRally' && rallyRec.bestFinishSec !== null
        ? `最佳 3 圈 ${formatRallySec(rallyRec.bestFinishSec)}`
        : activeChoice === 'royalPinball' && pinballRec.bestScore > 0
          ? `最高 ${pinballRec.bestScore.toLocaleString()} 分 (${pinballRec.bestGrade ?? 'C'})`
          : activeChoice === 'ringTilt' && ringTiltRec.bestScore > 0
            ? `最高 ${ringTiltRec.bestScore.toLocaleString()} 分 · 夺魁 ${ringTiltRec.championships} 次`
            : cardBrief
              ? `${cardBrief.scaleTag} · ${cardBrief.goalTag}`
              : '已解锁池 · 随机轮换';
    modeTitles.append(
      el('strong', 'lobbyModeNameA', pvpChoiceLabel(activeChoice)),
      el('span', 'lobbyModeMetaA', activeMetaText),
    );
    modeLeft.append(emblemBox, modeTitles);

    const switchChip = el('span', 'lobbyModeSwitchChipA', modeDrawerOpen ? '收起 ▴' : '切换 ▾');
    if (anyModeIsNew && !modeDrawerOpen) {
      switchChip.appendChild(makeNewBadge('isSwitchBadge'));
    }
    modeCardBtn.append(modeLeft, switchChip);
    modeCardBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openSkillSlot = null;
      bountyDrawerOpen = false;
      modeDrawerOpen = !modeDrawerOpen;
      render();
    });

    // 分组玩法弹出抽屉（经典对决 1v1/2v2 + 荒原大地图 8人）
    const modeDrawer = el('div', modeDrawerOpen ? 'lobbyModeDrawer isOpen' : 'lobbyModeDrawer');
    modeDrawer.hidden = !modeDrawerOpen;
    modeDrawer.setAttribute('role', 'dialog');
    modeDrawer.setAttribute('aria-label', '选择对战玩法');

    const drawerHead = el('div', 'lobbyModeDrawerHead');
    drawerHead.appendChild(el('strong', 'lobbyModeDrawerTitle', '选择对战玩法'));
    const drawerClose = el('button', 'lobbySkillPopClose', '×');
    drawerClose.type = 'button';
    drawerClose.setAttribute('aria-label', '收起玩法面板');
    drawerClose.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      modeDrawerOpen = false;
      render();
    });
    drawerHead.appendChild(drawerClose);

    const multiIconSvg = (kind: 'fourTeams' | 'bounty8'): string =>
      kind === 'fourTeams'
        ? `<svg viewBox="0 0 20 18" width="14" height="13" aria-hidden="true">
            <circle cx="5" cy="6.2" r="2.3" fill="currentColor" opacity="0.82"/>
            <path d="M1.4 14.5 C1.4 11.4 3 9.8 5 9.8 C6.3 9.8 7.4 10.4 8 11.5" fill="currentColor" opacity="0.82"/>
            <circle cx="15" cy="6.2" r="2.3" fill="currentColor" opacity="0.82"/>
            <path d="M18.6 14.5 C18.6 11.4 17 9.8 15 9.8 C13.7 9.8 12.6 10.4 12 11.5" fill="currentColor" opacity="0.82"/>
            <circle cx="10" cy="4.8" r="2.7" fill="currentColor"/>
            <path d="M5.2 15.6 C5.2 12 7.2 10 10 10 C12.8 10 14.8 12 14.8 15.6 Z" fill="currentColor"/>
          </svg>`
        : `<svg viewBox="0 0 20 18" width="14" height="13" aria-hidden="true">
            <path d="M6.4 3.4 L8.3 1.2 L10 3 L11.7 1.2 L13.6 3.4 Z" fill="currentColor"/>
            <circle cx="4.8" cy="7.2" r="2.1" fill="currentColor" opacity="0.82"/>
            <path d="M1.4 15.2 C1.4 12.2 2.9 10.6 4.8 10.6 C6.1 10.6 7.1 11.2 7.7 12.2" fill="currentColor" opacity="0.82"/>
            <circle cx="15.2" cy="7.2" r="2.1" fill="currentColor" opacity="0.82"/>
            <path d="M18.6 15.2 C18.6 12.2 17.1 10.6 15.2 10.6 C13.9 10.6 12.9 11.2 12.3 12.2" fill="currentColor" opacity="0.82"/>
            <circle cx="10" cy="6.3" r="2.5" fill="currentColor"/>
            <path d="M5.4 16 C5.4 12.6 7.3 10.8 10 10.8 C12.7 10.8 14.6 12.6 14.6 16 Z" fill="currentColor"/>
          </svg>`;

    const choiceById = new Map(choices.map((c) => [c.id, c]));
    const modeGroups: readonly {
      id: 'classic' | 'large' | 'festive';
      title: string;
      tag: string;
      rowClass: string;
      ids: readonly PvpUnlockChoice[];
    }[] = [
      {
        id: 'classic',
        title: '经典对决',
        tag: '1v1 / 2v2',
        rowClass: 'lobbyTurfModeRow isDrawerGridA',
        ids: ['arenaBrawl', 'royalPolo', 'controlPoint', 'eightKill', 'kofDuel', 'random'],
      },
      {
        id: 'large',
        title: '八骑乱斗',
        tag: '8人激战',
        rowClass: 'lobbyTurfModeRow isDrawerGridA isLargeGroupA',
        ids: ['bombTag', 'ironRoyale', 'bounty8', 'fourTeams'],
      },
      {
        id: 'festive',
        title: '娱乐玩法',
        tag: '趣味互坑 · 不扣杯',
        rowClass: 'lobbyTurfModeRow isDrawerGridA isFestiveGroupA',
        ids: ['ironRally', 'ringTilt', 'royalPinball'],
      },
    ];

    const buildModePill = (item: (typeof choices)[number]): HTMLButtonElement => {
      const choiceUnlocked = opts.meta.isPvpChoiceUnlocked(item.id);
      const modeIsNew = choiceUnlocked && opts.meta.isPvpChoiceNew(item.id);
      const prereq = opts.meta.pvpChoicePrerequisite(item.id);
      const itemBrief = pvpModeBrief(item.id);
      const isSelectedActive = choiceUnlocked && activeChoice === item.id;
      const pill = el('button', 'lobbyModePill isDrawerPillA');
      pill.type = 'button';
      pill.dataset.lobbyMode = item.id;
      pill.dataset.pvpLocked = choiceUnlocked ? '0' : '1';
      pill.dataset.isNew = modeIsNew ? '1' : '0';
      pill.classList.toggle('isOn', isSelectedActive);
      pill.classList.toggle('isInspecting', shownBriefChoice === item.id && !isSelectedActive);
      pill.classList.toggle('isPvpLocked', !choiceUnlocked);
      const lockReason = !pvpUnlocked
        ? '已锁定 · 先通关战役第一章解锁【钩刺】开启破阵擂台'
        : prereq
          ? `已锁定 · 完成 1 局「${pvpChoiceLabel(prereq)}」（不论胜负）解锁`
          : '已解锁';
      pill.title = !choiceUnlocked
        ? `${item.label}（${lockReason}）· ${itemBrief.summary}`
        : `${itemBrief.title}（${itemBrief.scaleTag} · ${itemBrief.goalTag}）· ${itemBrief.summary}`;
      if (item.multiKind) {
        pill.classList.add('isMulti', `is-${item.multiKind}`);
        pill.dataset.multiplayer = '8';
        const iconSpan = el('span', 'lobbyModeIcon');
        iconSpan.innerHTML = multiIconSvg(item.multiKind);
        const labelSpan = el('span', 'lobbyModeLabel', item.label);
        const tagSpan = el('span', 'lobbyModeMultiTag', '8人');
        tagSpan.setAttribute('aria-hidden', 'true');
        pill.append(iconSpan, labelSpan, tagSpan);
      } else {
        pill.appendChild(el('span', 'lobbyModeLabel', item.label));
        if (item.id === 'arenaBrawl' && onboarding.stage < 2) {
          pill.appendChild(el('span', 'lobbyModeRecTag', '推荐'));
        }
      }
      if (!choiceUnlocked) {
        const lockSpan = el('span', 'lobbyModeLock');
        lockSpan.setAttribute('aria-hidden', 'true');
        lockSpan.innerHTML = padlockSvg(11);
        pill.appendChild(lockSpan);
      } else if (modeIsNew) {
        pill.appendChild(makeNewBadge('isModeBadge'));
      }
      pill.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!pvpUnlocked) {
          inspectModeChoice = item.id;
          showToast('尚未解锁英雄 · 请先通关「英雄战役 · 第一章」解锁【钩刺】并开启 PvP「破阵擂台」！');
          render();
          return;
        }
        if (!choiceUnlocked) {
          inspectModeChoice = item.id;
          const req = prereq ?? 'arenaBrawl';
          showToast(`「${item.label}」未解锁 · 完成 1 局「${pvpChoiceLabel(req)}」（不论胜负）即可解锁！`);
          render();
          return;
        }
        clearHeroSwitchAnim();
        inspectModeChoice = item.id;
        opts.meta.markPvpChoiceSeen(item.id);
        opts.meta.setPreferredMode(item.id);
        render();
      });
      return pill;
    };

    const foldSecondary = onboarding.foldSecondaryModesByDefault && !modeSecondaryExpanded;
    const groupNodes: HTMLElement[] = [];
    let secondaryCount = 0;
    for (const grp of modeGroups) {
      if (grp.id !== 'classic') {
        secondaryCount += grp.ids.length;
      }
    }
    for (const grp of modeGroups) {
      if (grp.id === 'large' && foldSecondary) {
        const expandBtn = el(
          'button',
          'lobbyModeExpandBtn',
          `展开更多 8 人与娱乐玩法 (${secondaryCount}) ▾`,
        );
        expandBtn.type = 'button';
        expandBtn.dataset.lobbyAction = 'expand-secondary-modes';
        expandBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          modeSecondaryExpanded = true;
          render();
        });
        groupNodes.push(expandBtn);
      }
      const sec = el(
        'div',
        foldSecondary && grp.id !== 'classic' ? 'lobbyModeGroup isOnboardingFolded' : 'lobbyModeGroup',
      );
      sec.dataset.modeGroup = grp.id;
      const gHead = el('div', 'lobbyModeGroupHead');
      gHead.append(
        el('span', 'lobbyModeGroupTitle', grp.title),
        el('span', 'lobbyModeGroupTag', grp.tag),
      );
      const gRow = el('div', grp.rowClass);
      for (const id of grp.ids) {
        const item = choiceById.get(id);
        if (item) {
          gRow.appendChild(buildModePill(item));
        }
      }
      sec.append(gHead, gRow);
      groupNodes.push(sec);
    }

    const modeBriefCard = el(
      'div',
      briefUnlocked ? 'lobbyModeBriefCard isDrawerBriefA' : 'lobbyModeBriefCard isDrawerBriefA isLockedPreview',
    );
    modeBriefCard.dataset.modeBrief = activeBrief.choice;
    modeBriefCard.dataset.briefUnlocked = briefUnlocked ? '1' : '0';
    const briefHead = el('div', 'lobbyModeBriefHead');
    briefHead.append(
      el('strong', 'lobbyModeBriefTitle', activeBrief.title),
      el('span', 'lobbyModeBriefScale', activeBrief.scaleTag),
      el('span', 'lobbyModeBriefGoal', activeBrief.goalTag),
    );
    if (!briefUnlocked) {
      briefHead.appendChild(el('span', 'lobbyModeBriefLock', '未解锁预览'));
    }
    const briefDesc = el('p', 'lobbyModeBriefDesc', activeBrief.summary);
    modeBriefCard.append(briefHead, briefDesc);
    if (
      shownBriefChoice === 'ironRally' &&
      (rallyRec.bestFinishSec !== null || rallyRec.bestLapSec !== null)
    ) {
      const parts: string[] = [];
      if (rallyRec.bestFinishSec !== null) {
        const heroTag = rallyRec.bestHero ? `(${heroZh(rallyRec.bestHero)})` : '';
        parts.push(`最佳3圈 ${formatRallySec(rallyRec.bestFinishSec)}${heroTag}`);
      }
      if (rallyRec.bestLapSec !== null) {
        parts.push(`最快单圈 ${formatRallySec(rallyRec.bestLapSec)}`);
      }
      if (rallyRec.bestGhost.length >= 2) {
        parts.push('残影就绪');
      }
      modeBriefCard.appendChild(el('div', 'lobbyModeRecordLine', `🏁 个人纪录 · ${parts.join(' · ')}`));
    } else if (shownBriefChoice === 'royalPinball' && pinballRec.bestScore > 0) {
      const heroTag = pinballRec.bestHero ? `(${heroZh(pinballRec.bestHero)})` : '';
      const ghostTag = pinballRec.bestGhost.length >= 2 ? ' · 幽灵车就绪' : '';
      modeBriefCard.appendChild(
        el(
          'div',
          'lobbyModeRecordLine',
          `🔔 最高 ${pinballRec.bestScore.toLocaleString()} 分 [${pinballRec.bestGrade ?? 'C'}]${heroTag} · 最高 ${pinballRec.bestCombo} 连击${ghostTag}`,
        ),
      );
    } else if (shownBriefChoice === 'ringTilt' && ringTiltRec.bestScore > 0) {
      const heroTag = ringTiltRec.bestHero ? `(${heroZh(ringTiltRec.bestHero)})` : '';
      modeBriefCard.appendChild(
        el(
          'div',
          'lobbyModeRecordLine',
          `🎯 最高 ${ringTiltRec.bestScore.toLocaleString()} 分${heroTag} · 夺魁 ${ringTiltRec.championships} 次 · 最高 ${ringTiltRec.bestStreak} 连挑`,
        ),
      );
    }

    modeDrawer.append(drawerHead, ...groupNodes, modeBriefCard);
    modeSelectorWrap.append(modeCardBtn, modeDrawer);

    const startFocus = pvpUnlocked && onboarding.stage === 0 && activeChoice === 'arenaBrawl';
    const startFrame = el(
      'button',
      !pvpUnlocked
        ? 'lobbyOakMatchBtn lobbyStartCtaA isPvpLocked'
        : startFocus
          ? 'lobbyOakMatchBtn lobbyStartCtaA isOnboardingFocus'
          : 'lobbyOakMatchBtn lobbyStartCtaA',
    );
    startFrame.type = 'button';
    startFrame.dataset.lobbyAction = 'start-match';
    startFrame.dataset.pvpLocked = pvpUnlocked ? '0' : '1';
    const goldPlate = el('span', 'lobbyGoldMatchPlate isDirectGoldA');
    if (pvpUnlocked) {
      const isEntertainment =
        activeChoice === 'ironRally' || activeChoice === 'royalPinball' || activeChoice === 'ringTilt';
      if (isEntertainment) {
        const titleTxt =
          activeChoice === 'ironRally'
            ? '开始铁蹄竞速'
            : activeChoice === 'royalPinball'
              ? '开始弹珠乱斗'
              : '开始挑金环';
        goldPlate.append(
          el('span', 'lobbyMatchBtnTitle', titleTxt),
          el('span', 'lobbyMatchBtnStake', '娱乐玩法 · 不扣荣耀杯 · 照常赚奖励'),
        );
      } else {
        const stakeLose =
          arena.loseDelta > 0 && arena.drawDelta === arena.loseDelta
            ? `平/败 +${arena.loseDelta}`
            : arena.loseDelta > 0
              ? `败 +${arena.loseDelta}`
              : arena.loseDelta === 0
                ? '败局不掉杯'
                : `负 ${arena.loseDelta}`;
        const voucherNote = state.doubleVoucherCount > 0 ? ' · 双倍券生效中' : '';
        const ctaTitle =
          activeChoice === 'arenaBrawl' && onboarding.primaryCtaOverride
            ? onboarding.primaryCtaOverride
            : '开始对战';
        goldPlate.append(
          el('span', 'lobbyMatchBtnTitle', ctaTitle),
          el('span', 'lobbyMatchBtnStake', `胜 +${arena.winDelta} / ${stakeLose}${voucherNote}`),
        );
      }
    } else {
      goldPlate.append(
        el('span', 'lobbyMatchBtnTitle', '🔒 先闯战役解锁'),
        el('span', 'lobbyMatchBtnStake', '点击前往第一章解锁【钩刺】'),
      );
    }
    startFrame.appendChild(goldPlate);
    startFrame.addEventListener('click', (ev) => {
      ev.preventDefault();
      modeDrawerOpen = false;
      bountyDrawerOpen = false;
      if (!pvpUnlocked) {
        showToast('全部英雄与 PvP 初始锁定 · 请先通关「英雄战役 · 第一章」解锁【钩刺】并开启 PvP「破阵擂台」！');
        opts.meta.markChapterSeen('ch1_hook');
        opts.meta.markLobbyTabSeen('campaign');
        jumpToCampaignChapter('ch1_hook');
        return;
      }
      opts.meta.markPvpChoiceSeen(activeChoice);
      opts.meta.markHeroSeen(showHero);
      opts.onStartMatch(activeChoice);
    });

    if (activeChoice === 'kofDuel' && pvpUnlocked) {
      const lineup = opts.meta.getKofLineup(showHero);
      const kofBar = el('div', 'lobbyKofLineupBar');
      kofBar.dataset.kofLineupBar = '1';
      const kofHead = el('div', 'lobbyKofLineupHead');
      kofHead.append(
        el('strong', 'lobbyKofLineupTitle', '出战三骑顺位'),
        el('span', 'lobbyKofLineupHint', '点击槽位轮换'),
      );
      const kofSlotsRow = el('div', 'lobbyKofSlotsRow');
      lineup.forEach((heroId, idx) => {
        const slotIdx = idx as KofSlotIndex;
        const isTrial = isKofHeroTrial(heroId, unlockedList);
        const slotBtn = el('button', isTrial ? 'lobbyKofSlotBtn isTrial' : 'lobbyKofSlotBtn');
        slotBtn.type = 'button';
        slotBtn.dataset.kofSlot = String(slotIdx);
        slotBtn.dataset.kofHero = heroId;
        slotBtn.title = `${KOF_SLOT_LABELS[slotIdx]}【${heroZh(heroId)}】${isTrial ? '（轮换助战）' : ''} · 点击切换出战顺位`;
        slotBtn.append(
          el('span', 'lobbyKofRoleTag', KOF_SLOT_LABELS[slotIdx]),
          makeImg(heroAvatarUrl(heroId), 'lobbyKofAvatar', heroZh(heroId)),
          el('strong', 'lobbyKofHeroName', heroZh(heroId)),
        );
        if (isTrial) {
          slotBtn.appendChild(el('span', 'lobbyKofTrialChip', '助战'));
        }
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          modeDrawerOpen = false;
          bountyDrawerOpen = false;
          const nextLineup = opts.meta.cycleKofLineupSlot(slotIdx, showHero);
          if (slotIdx === 0 && opts.meta.isHeroUnlocked(nextLineup[0]) && nextLineup[0] !== showHero) {
            opts.onPickHero(nextLineup[0]);
          }
          showToast(
            `三骑顺位：先锋【${heroZh(nextLineup[0])}】· 中坚【${heroZh(nextLineup[1])}】· 主将【${heroZh(nextLineup[2])}】`,
          );
          render();
        });
        kofSlotsRow.appendChild(slotBtn);
      });
      kofBar.append(kofHead, kofSlotsRow);
      bottomRightCol.append(kofBar);
    }

    if (onboarding.banner && pvpUnlocked) {
      const strip = el('div', 'lobbyOnboardingStrip');
      strip.dataset.onboardingBanner = String(onboarding.stage);
      const headRow = el('div', 'lobbyOnboardingRow');
      headRow.append(
        el('span', 'lobbyOnboardingTag', onboarding.banner.stepTag),
        el('strong', 'lobbyOnboardingTitle', onboarding.banner.title),
      );
      strip.append(headRow, el('span', 'lobbyOnboardingHint', onboarding.banner.hint));
      bottomRightCol.append(strip);
    }

    bottomRightCol.append(modeSelectorWrap, startFrame);
    const openStableForHero = (targetHero: HeroId): void => {
      stableState.hero = targetHero;
      stableState.selectedUid = null;
      stableState.subTab = 'detail';
      stableState.pendingHybrid = null;
      switchNavTab('stable');
    };
    const playChildren: HTMLElement[] = [centerCol];
    if (onboarding.showPlayMountCard) {
      playChildren.push(
        renderPlayMountCard({
          meta: opts.meta,
          hero: showHero,
          onOpenStable: () => openStableForHero(showHero),
        }),
      );
    }
    if (onboarding.showPlayGearRack) {
      playChildren.push(
        renderPlayGearRack({
          meta: opts.meta,
          hero: showHero,
          onOpenForge: (slot) => {
            forgeState.hero = showHero;
            forgeState.filterSlot = slot;
            forgeState.selectedUid = opts.meta.getHeroGear(showHero)[slot]?.uid ?? null;
            switchNavTab('forge');
          },
          onOpenStable: () => openStableForHero(showHero),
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

  /**
   * 骑士名册：
   * 1) 承担全部骑士的出战切换（已解锁置顶排序，点击「出战此骑士」自动返回主大厅播放入场动效）与解锁来源展示；
   * 2) 展示每位骑士的背景流派介绍与全部 5 项技能说明及实时靶场演示；
   * 3) 展示技能对应的「荣耀大道强化」，点击直接跳转到荣耀大道对应节点并弹出悬浮说明窗。
   */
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
        stableState.pendingHybrid = null;
        switchNavTab('stable');
      },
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
    renderTopBeam();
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
      stableState.pendingHybrid = null;
      if (activeTab === 'forge') {
        opts.meta.markAllGearSeen();
      }
      if (activeTab === 'stable') {
        opts.meta.markAllMountsSeen();
      }
      if (
        activeTab === 'play' ||
        activeTab === 'campaign' ||
        activeTab === 'knights' ||
        activeTab === 'forge' ||
        activeTab === 'stable'
      ) {
        opts.meta.markLobbyTabSeen(activeTab);
      }
      visible = true;
      root.classList.add('isOn');
      if (!drainAndAnimateAutoCrownChest()) {
        render();
      }
      const migrationNotice = opts.meta.consumeSaddleMigrationNotice();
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
      stableState.pendingHybrid = null;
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
