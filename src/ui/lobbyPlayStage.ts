import {
  canonicalToDisplaySlot,
  heroArchetypeOf,
  heroKitProfileOf,
  isHeroPassiveSlot,
} from '../heroes/heroArchetype';
import {
  crownChestIconUrl,
  heroAvatarUrl,
  heroStandeeUrl,
} from '../heroes/heroAvatars';
import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import { lobbySkillOverview } from '../heroes/kitLabels';
import { skillIconUrl } from '../heroes/skillIcons';
import type { SkillSlot } from '../input/actionTypes';
import type { DailyBountyStageId } from '../core/dailyBounties';
import { heroTechSlots } from '../core/heroTechSlots';
import { techBranchSpec } from '../core/hookTech';
import type { MetaStore } from '../core/metaSave';
import type { OnboardingProfile } from '../core/onboardingStage';
import { CAMPAIGN_CHAPTERS, type CampaignChapterId } from '../core/pveTypes';
import {
  CHEST_SLOT_COUNT,
  CROWN_CHEST_TARGET,
  crownChestGoldForArena,
  type ArenaTier,
} from '../core/rankSystem';
import { forgeAnvilSvg } from './gearIcons';
import {
  battleChestSvg,
  crossedSwordsSvg,
  crownIconSvg,
  crownSlotSvg,
  el,
  formatChestCountdown,
  makeImg,
  makeNewBadge,
  mountSkillIcon,
  padlockSvg,
} from './lobbyIcons';
import type { ChestDropModalData } from './lobbyPlayCards';
import { ensureLobbyTabLoaded, getCachedLobbyTabs } from './lobbyTabLoader';
import type { LobbyTabId } from './lobbyView';

export type LobbyCenterStageOpts = {
  meta: MetaStore;
  showHero: HeroId;
  pvpUnlocked: boolean;
  openSkillSlot: SkillSlot | null;
  activeHeroSwitch: { hero: HeroId; dir: -1 | 1 } | null;
  onOpenKnights: () => void;
  onToggleSkillSlot: (slot: SkillSlot | null) => void;
};

/** 渲染主大厅中轴石台、大立绘以及 5 槽技能徽章与点击说明气泡。 */
export function renderLobbyCenterStage(opts: LobbyCenterStageOpts): HTMLElement {
  const { meta, showHero, pvpUnlocked, openSkillSlot, activeHeroSwitch } = opts;
  const switchingNow = activeHeroSwitch !== null && activeHeroSwitch.hero === showHero;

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
    opts.onOpenKnights();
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
      meta.isTechUnlocked(techSlot.techId) &&
      meta.isTechEnabled(techSlot.techId);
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
      opts.onToggleSkillSlot(openSkillSlot === slotNum ? null : slotNum);
    });
    hexRow.appendChild(hexBtn);
  });
  hexWrap.appendChild(hexRow);

  if (openSkillSlot !== null) {
    const activeOverview = lobbySkillOverview(showHero, openSkillSlot);
    const activeTechSlot = openSkillSlot <= 4 ? techSlots[openSkillSlot - 1] : undefined;
    const activeEnhanced =
      activeTechSlot?.kind === 'live' &&
      meta.isTechUnlocked(activeTechSlot.techId) &&
      meta.isTechEnabled(activeTechSlot.techId);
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
      const activeBranch = meta.getTechBranch(activeTechSlot.techId);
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
      opts.onToggleSkillSlot(null);
    });

    popHead.append(iconFrame, titleStack, closePopBtn);
    pop.appendChild(popHead);
    pop.appendChild(el('p', 'lobbySkillPopDesc', activeOverview.desc));

    if (activeEnhanced && activeTechSlot?.kind === 'live') {
      const activeBranch = meta.getTechBranch(activeTechSlot.techId);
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
  return centerCol;
}

export type LobbyBottomLeftDockOpts = {
  meta: MetaStore;
  arena: ArenaTier;
  onboarding: OnboardingProfile;
  showHero: HeroId;
  unlockedList: readonly HeroId[];
  bountyDrawerOpen: boolean;
  inspectBountyStageId: DailyBountyStageId | null;
  isVisible: () => boolean;
  onSetInspectBountyStageId: (id: DailyBountyStageId | null) => void;
  onToggleBountyDrawer: (open: boolean) => void;
  onCloseBountyModal: () => void;
  onDrainAutoCrownChest: () => void;
  onTriggerGoldPulse: () => void;
  onSetChestDropModal: (modal: ChestDropModalData) => void;
  onSwitchNavTab: (tab: LobbyTabId) => void;
  onJumpToCampaignChapter: (chapterId: CampaignChapterId) => void;
  onChanged?: () => void;
  showToast: (msg: string) => void;
  render: () => void;
};

/** 渲染主大厅左下军需与导航坞（皇冠宝箱 + 悬赏弹窗入口 + 4 槽段位宝箱 + 4 大功能卡）。 */
export function renderLobbyBottomLeftDock(opts: LobbyBottomLeftDockOpts): {
  bottomLeftDock: HTMLElement;
  bountyModalOverlay: HTMLElement | null;
} {
  const { meta, arena, onboarding, showHero, unlockedList, bountyDrawerOpen } = opts;
  const state = meta.getState();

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
    if (meta.getState().crownProgress >= CROWN_CHEST_TARGET) {
      opts.onDrainAutoCrownChest();
      return;
    }
    const curProgress = meta.getState().crownProgress;
    const needMore = Math.max(0, CROWN_CHEST_TARGET - curProgress);
    opts.showToast(
      `皇冠宝箱已点亮 ${curProgress}/${CROWN_CHEST_TARGET} 冠 · 再获 ${needMore} 冠出战斗后自动开箱，直接发放 ${expectedCrownGold} 金币！`,
    );
  });

  const bountyBoard = meta.dailyBountyBoard();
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
    opts.onToggleBountyDrawer(!bountyDrawerOpen);
  });

  const chestTopRow = el('div', 'lobbyChestTopRowA');
  chestTopRow.append(crownHeaderBtn, bountyToggleBtn);
  chestTray.appendChild(chestTopRow);

  let bountyModalOverlay: HTMLElement | null = null;
  if (bountyDrawerOpen) {
    const buildBounty = getCachedLobbyTabs().bounty;
    if (buildBounty) {
      bountyModalOverlay = buildBounty({
        meta,
        bountyBoard,
        open: bountyDrawerOpen,
        inspectStageId: opts.inspectBountyStageId,
        onSetInspectStageId: opts.onSetInspectBountyStageId,
        onClose: opts.onCloseBountyModal,
        onClaimSuccess: () => {
          opts.onTriggerGoldPulse();
          opts.onChanged?.();
        },
        showToast: opts.showToast,
        render: opts.render,
      });
    } else {
      void ensureLobbyTabLoaded('bounty', () => {
        if (opts.isVisible()) {
          opts.render();
        }
      });
    }
  }

  const openChestWithModal = (slotIdx: number, fallbackName: string): void => {
    const opened = meta.openBattleChest(slotIdx);
    opts.showToast(opened.message);
    if (opened.ok) {
      if (opened.gearGranted) {
        opts.onSetChestDropModal({
          chestName: opened.chestName ?? fallbackName,
          goldGranted: opened.goldGranted,
          waxGranted: opened.waxGranted ?? 1,
          gear: opened.gearGranted,
          mountBonus: opened.mountBonus,
          astrolabeBonus: opened.astrolabeBonus,
        });
      }
      opts.onChanged?.();
      opts.render();
    }
  };

  const chestSlotsRow = el('div', 'lobbyChestSlotsRowA');
  const anyUnlocking = meta.hasUnlockingBattleChest();
  for (let slotIdx = 0; slotIdx < CHEST_SLOT_COUNT; slotIdx += 1) {
    const st = meta.chestSlotStatus(slotIdx);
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
        opts.showToast('PvP 对战获胜即可获得段位宝箱，计时开启后产出金币、重铸火漆与骑士战具！');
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
        const got = meta.startChestUnlock(slotIdx);
        opts.showToast(got.message);
        if (got.ok) {
          opts.render();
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
        const cur = meta.chestSlotStatus(slotIdx);
        if (cur.state === 'ready') {
          openChestWithModal(slotIdx, st.chest!.chestName);
          return;
        }
        opts.showToast(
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
  const knightsNew = meta.isLobbyTabNew('knights');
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
    opts.onSwitchNavTab('knights');
  });

  // 2) 皇家铁匠铺（骑士战具三件套装配、副词条重铸与淬火升品）
  const unseenGear = meta.unseenGearCount();
  const forgeIsNew = meta.isLobbyTabNew('forge');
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
    opts.onSwitchNavTab('forge');
  });

  // 3) 英雄战役
  const pveUnlocked = meta.isPveUnlocked();
  const nextQuickChapter = !pveUnlocked
    ? CAMPAIGN_CHAPTERS[0]
    : (CAMPAIGN_CHAPTERS.find(
        (c) => meta.isChapterUnlocked(c.id) && !meta.isChapterCleared(c.id),
      ) ??
      [...CAMPAIGN_CHAPTERS].reverse().find((c) => meta.isChapterUnlocked(c.id)) ??
      CAMPAIGN_CHAPTERS[0]);
  const quickIsNew = pveUnlocked && (meta.isChapterNew(nextQuickChapter.id) || meta.isLobbyTabNew('campaign'));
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
      opts.showToast('「英雄战役」未解锁 · 完成 1 局「破阵擂台」（不论胜负）即可开启英雄战役与皇家马球！');
      return;
    }
    meta.markLobbyTabSeen('campaign');
    opts.onJumpToCampaignChapter(nextQuickChapter.id);
  });

  // 4) 荣耀大道
  const claimCount = meta.claimableMilestones().length;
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
    opts.onSwitchNavTab('road');
  });

  navDock.append(knightsBtn, forgeBtn, campaignBtn, roadBtn);
  bottomLeftDock.append(chestTray, navDock);
  return { bottomLeftDock, bountyModalOverlay };
}
