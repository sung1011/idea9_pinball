import { heroAvatarUrl } from '../heroes/heroAvatars';
import { heroZh, type HeroId } from '../heroes/heroIds';
import { KOF_SLOT_LABELS, isKofHeroTrial, type KofSlotIndex } from '../core/kofDuel';
import type { MetaStore } from '../core/metaSave';
import type { OnboardingProfile } from '../core/onboardingStage';
import type { CampaignChapterId } from '../core/pveTypes';
import {
  PVP_CHOICE_UNLOCK_ORDER,
  isPvpUnlockChoice,
  pvpChoiceLabel,
  pvpModeBrief,
  type ArenaTier,
  type LobbyModeChoice,
  type PvpUnlockChoice,
} from '../core/rankSystem';
import {
  el,
  makeImg,
  makeNewBadge,
  modeEmblemSvg,
  padlockSvg,
} from './lobbyIcons';

export type LobbyModeDeckOpts = {
  meta: MetaStore;
  arena: ArenaTier;
  onboarding: OnboardingProfile;
  showHero: HeroId;
  unlockedList: readonly HeroId[];
  pvpUnlocked: boolean;
  modeDrawerOpen: boolean;
  modeSecondaryExpanded: boolean;
  inspectModeChoice: PvpUnlockChoice | null;
  onSetModeDrawerOpen: (open: boolean) => void;
  onSetModeSecondaryExpanded: (expanded: boolean) => void;
  onSetInspectModeChoice: (choice: PvpUnlockChoice | null) => void;
  onClearHeroSwitchAnim: () => void;
  onCloseOtherPopups: () => void;
  onPickHero: (hero: HeroId) => void;
  onStartMatch: (choice: LobbyModeChoice) => void;
  onJumpToCampaignChapter: (chapterId: CampaignChapterId) => void;
  showToast: (msg: string) => void;
  render: () => void;
};

function formatRallySec(sec: number): string {
  const s = Math.max(0, sec);
  if (s >= 60) {
    const mins = Math.floor(s / 60);
    const rem = s - mins * 60;
    return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
  }
  return `${s.toFixed(1)}s`;
}

function multiIconSvg(kind: 'fourTeams' | 'bounty8'): string {
  return kind === 'fourTeams'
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
}

/** 渲染主大厅右下出战区（玩法切换卡 + 分组玩法抽屉 + KOF 三骑顺位条 + 新手提示带 + 鎏金出战 CTA）。 */
export function renderLobbyModeDeck(opts: LobbyModeDeckOpts): HTMLElement {
  const {
    meta,
    arena,
    onboarding,
    showHero,
    unlockedList,
    pvpUnlocked,
    modeDrawerOpen,
    modeSecondaryExpanded,
    inspectModeChoice,
  } = opts;
  const state = meta.getState();

  const bottomRightCol = el(
    'section',
    modeDrawerOpen ? 'lobbyRightMatch lobbyBottomRightA isModeOpen' : 'lobbyRightMatch lobbyBottomRightA',
  );

  const activeChoice: LobbyModeChoice = meta.isPvpChoiceUnlocked(state.preferredMode)
    ? state.preferredMode
    : 'arenaBrawl';
  const shownBriefChoice: PvpUnlockChoice =
    inspectModeChoice ?? (isPvpUnlockChoice(activeChoice) ? activeChoice : 'arenaBrawl');
  const activeBrief = pvpModeBrief(shownBriefChoice);
  const briefUnlocked = pvpUnlocked && meta.isPvpChoiceUnlocked(shownBriefChoice);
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
    (item) => meta.isPvpChoiceUnlocked(item.id) && meta.isPvpChoiceNew(item.id),
  );

  const rallyRec = meta.getRallyRecord();
  const pinballRec = meta.getPinballRecord();
  const ringTiltRec = meta.getRingTiltRecord();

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
    opts.onCloseOtherPopups();
    opts.onSetModeDrawerOpen(!modeDrawerOpen);
    opts.render();
  });

  // 分组玩法弹出抽屉（经典对决 1v1/2v2 + 八骑乱斗 8人 + 娱乐玩法）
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
    opts.onSetModeDrawerOpen(false);
    opts.render();
  });
  drawerHead.appendChild(drawerClose);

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
    const choiceUnlocked = meta.isPvpChoiceUnlocked(item.id);
    const modeIsNew = choiceUnlocked && meta.isPvpChoiceNew(item.id);
    const prereq = meta.pvpChoicePrerequisite(item.id);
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
        opts.onSetInspectModeChoice(item.id);
        opts.showToast('尚未解锁英雄 · 请先通关「英雄战役 · 第一章」解锁【钩刺】并开启 PvP「破阵擂台」！');
        opts.render();
        return;
      }
      if (!choiceUnlocked) {
        opts.onSetInspectModeChoice(item.id);
        const req = prereq ?? 'arenaBrawl';
        opts.showToast(`「${item.label}」未解锁 · 完成 1 局「${pvpChoiceLabel(req)}」（不论胜负）即可解锁！`);
        opts.render();
        return;
      }
      opts.onClearHeroSwitchAnim();
      opts.onSetInspectModeChoice(item.id);
      meta.markPvpChoiceSeen(item.id);
      meta.setPreferredMode(item.id);
      opts.render();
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
        opts.onSetModeSecondaryExpanded(true);
        opts.render();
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
    opts.onCloseOtherPopups();
    opts.onSetModeDrawerOpen(false);
    if (!pvpUnlocked) {
      opts.showToast('全部英雄与 PvP 初始锁定 · 请先通关「英雄战役 · 第一章」解锁【钩刺】并开启 PvP「破阵擂台」！');
      meta.markChapterSeen('ch1_hook');
      meta.markLobbyTabSeen('campaign');
      opts.onJumpToCampaignChapter('ch1_hook');
      return;
    }
    meta.markPvpChoiceSeen(activeChoice);
    meta.markHeroSeen(showHero);
    opts.onStartMatch(activeChoice);
  });

  if (activeChoice === 'kofDuel' && pvpUnlocked) {
    const lineup = meta.getKofLineup(showHero);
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
        opts.onCloseOtherPopups();
        opts.onSetModeDrawerOpen(false);
        const nextLineup = meta.cycleKofLineupSlot(slotIdx, showHero);
        if (slotIdx === 0 && meta.isHeroUnlocked(nextLineup[0]) && nextLineup[0] !== showHero) {
          opts.onPickHero(nextLineup[0]);
        }
        opts.showToast(
          `三骑顺位：先锋【${heroZh(nextLineup[0])}】· 中坚【${heroZh(nextLineup[1])}】· 主将【${heroZh(nextLineup[2])}】`,
        );
        opts.render();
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
  return bottomRightCol;
}
