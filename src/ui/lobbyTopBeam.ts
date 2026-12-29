import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import { heroPlaystyles, techIdsForHero } from '../core/hookTech';
import type { MetaStore } from '../core/metaSave';
import { computeOnboardingProfile } from '../core/onboardingStage';
import {
  allHeroesRankOrder,
  arenaForTrophies,
  nextArenaFor,
  type LobbyModeChoice,
  type PvpUnlockChoice,
} from '../core/rankSystem';
import { waxSealSvg } from './gearIcons';
import {
  HERO_ROLE_BRIEF,
  arenaBadgeCrestSvg,
  el,
  gearSvg,
  goldCoinSvg,
  makeNewBadge,
  targetGuideSvg,
  trophyGobletSvg,
} from './lobbyIcons';
import type { LobbyTabId } from './lobbyView';

export type LobbyTopBeamOpts = {
  root: HTMLElement;
  topBeam: HTMLElement;
  meta: MetaStore;
  activeTab: LobbyTabId;
  equippedHero: HeroId;
  goldPulseActive: boolean;
  modeDrawerOpen: boolean;
  bountyDrawerOpen: boolean;
  inspectModeChoice: PvpUnlockChoice | null;
  onSwitchNavTab: (nextTab: LobbyTabId) => void;
  onTryPickBattleHero: (id: HeroId, dir?: -1 | 1) => void;
  onClosePlayDrawers: () => void;
  onStartTutorial?: () => void;
  onOpenHelp: (inspectMode?: LobbyModeChoice) => void;
  onOpenSettings: () => void;
  showToast: (msg: string) => void;
  render: () => void;
};

/** 渲染主大厅顶部悬浮光束（段位奖杯铭牌 / 返回主界面 + 中轴骑士快切或二级分页条 + 金币/火漆/引导/帮助/设置）。 */
export function renderLobbyTopBeam(opts: LobbyTopBeamOpts): void {
  const { root, topBeam, activeTab } = opts;
  const state = opts.meta.getState();
  const arena = arenaForTrophies(state.trophies);
  const next = nextArenaFor(state.trophies);
  const unlockedList = opts.meta.unlockedHeroes();
  const pvpUnlocked = opts.meta.isPvpUnlocked();
  const showHero: HeroId =
    pvpUnlocked && opts.meta.isHeroUnlocked(opts.equippedHero)
      ? opts.equippedHero
      : (unlockedList[0] ?? 'hook');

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
      opts.onSwitchNavTab('road');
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
      opts.onSwitchNavTab('play');
    });
    leftWidget = backBtn;
  }

  // 顶部中轴：主大厅展示暖羊皮皇家出战铭牌（点击直达骑士名册换骑；已解锁 >= 2 人时左右附轻巧快切箭标）；二级页展示五大功能分页切换胶囊条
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
      opts.onClosePlayDrawers();
      opts.onTryPickBattleHero(unlockedOrdered[nextIdx], dir);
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
      opts.onClosePlayDrawers();
      opts.onSwitchNavTab('knights');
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
    const astroBadge =
      opts.meta.condensableSigilCount() + opts.meta.unseenAstrolabeCount();
    const subNav = el('nav', 'lobbySubNavPill');
    subNav.setAttribute('aria-label', '大厅分页');
    const items: readonly { id: LobbyTabId; label: string; badge?: number }[] = [
      { id: 'knights', label: '骑士名册' },
      { id: 'forge', label: '铁匠铺', badge: unseenGear },
      { id: 'stable', label: '皇家马厩', badge: stableBadge },
      { id: 'astrolabe', label: '圣印星盘', badge: astroBadge },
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
        (item.id === 'campaign' ||
          item.id === 'knights' ||
          item.id === 'forge' ||
          item.id === 'stable' ||
          item.id === 'astrolabe') &&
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
          opts.showToast('「英雄战役」未解锁 · 完成 1 局「破阵擂台」（不论胜负）即可开启英雄战役与皇家马球！');
          return;
        }
        opts.onSwitchNavTab(item.id);
      });
      subNav.appendChild(tabBtn);
    }
    centerWidget = subNav;
  }

  const rightControls = el('div', 'lobbyTopControls');

  const goldBtn = el(
    'button',
    opts.goldPulseActive ? 'lobbyGoldPlaque isCoinPillA isGoldGainPulse' : 'lobbyGoldPlaque isCoinPillA',
  );
  goldBtn.type = 'button';
  goldBtn.dataset.lobbyAction = 'open-road-gold';
  goldBtn.title = '金币余额（PvP 获胜宝箱、战后翻牌与皇冠宝箱产出 · 用于荣耀大道解锁与铁匠铺重铸升品）';
  const coinIcon = el('span', 'lobbyGoldCoinIcon');
  coinIcon.innerHTML = goldCoinSvg(20);
  goldBtn.append(coinIcon, el('strong', 'lobbyGoldNum', String(state.gold)));
  goldBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    opts.onSwitchNavTab('road');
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
      opts.onSwitchNavTab('forge');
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
      opts.render();
    }
  };
  tutBtn.addEventListener('click', triggerTutorial);
  tutWrap.appendChild(tutBtn);

  if (tutIsNew && activeTab === 'play' && !opts.modeDrawerOpen && !opts.bountyDrawerOpen) {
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
    opts.onOpenHelp(opts.inspectModeChoice ?? opts.meta.getState().preferredMode);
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
}
