import type { MetaStore } from '../core/metaSave';
import {
  CAMPAIGN_CHAPTERS,
  campaignChapterById,
  type CampaignChapterId,
} from '../core/pveTypes';
import { milestoneForHeroSkill } from '../core/rankSystem';
import { heroAvatarUrl, heroStandeeUrl } from '../heroes/heroAvatars';
import { heroZh } from '../heroes/heroIds';
import { lobbySkillOverview } from '../heroes/kitLabels';
import { skillIconUrl } from '../heroes/skillIcons';
import type { SkillSlot } from '../input/actionTypes';
import { el, makeImg, makeNewBadge, mountSkillIcon } from './lobbyIcons';

export type RenderCampaignTabParams = {
  meta: MetaStore;
  stageBody: HTMLElement;
  selectedChapterId: CampaignChapterId;
  savedScrollTop: number;
  onSaveScrollTop: (top: number) => void;
  onSelectChapter: (id: CampaignChapterId) => void;
  onStartCampaign?: (chapterId: CampaignChapterId) => void;
  attachBoardCloseBtn: (board: HTMLElement) => void;
  showToast: (msg: string) => void;
  render: () => void;
};

function formatClearSec(sec: number): string {
  if (!sec || sec <= 0) {
    return '--:--';
  }
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export function renderCampaignTabView(params: RenderCampaignTabParams): void {
  const {
    meta,
    stageBody,
    selectedChapterId,
    savedScrollTop,
    onSaveScrollTop,
    onSelectChapter,
    onStartCampaign,
    attachBoardCloseBtn,
    showToast,
    render,
  } = params;

  const state = meta.getState();
  const pveUnlocked = meta.isPveUnlocked();
  const chapter = campaignChapterById(selectedChapterId);
  const rec = state.pveRecords[chapter.id];
  const prereq = meta.chapterPrerequisite(chapter.id);
  const canLaunch = meta.isChapterUnlocked(chapter.id);

  const board = el('div', 'lobbyOakBoard');
  const sheet = el('div', 'lobbyParchmentInner isCampaign');

  // 左列：英雄战役 9 章目录（单行极简信息，状态交给右侧徽章）
  const listCol = el('aside', 'campaignListCol');
  listCol.appendChild(el('div', 'armoryColTitle', '英雄战役'));

  const chList = el('div', 'campaignChapterList');
  chList.addEventListener(
    'scroll',
    () => {
      onSaveScrollTop(chList.scrollTop);
    },
    { passive: true },
  );
  for (const item of CAMPAIGN_CHAPTERS) {
    const itemRec = state.pveRecords[item.id];
    const itemPrereq = meta.chapterPrerequisite(item.id);
    const itemUnlocked = meta.isChapterUnlocked(item.id);
    const itemIsNew = itemUnlocked && meta.isChapterNew(item.id);
    const itemCleared = (itemRec?.clears ?? 0) > 0;
    const itemHeroOwned = meta.isHeroUnlocked(item.hero);
    const row = el('button', 'campaignChapterItem');
    row.type = 'button';
    row.dataset.campaignChapter = item.id;
    row.dataset.campaignUnlocked = itemUnlocked ? '1' : '0';
    row.dataset.isNew = itemIsNew ? '1' : '0';
    row.classList.toggle('isSelected', item.id === chapter.id);
    row.classList.toggle('isLocked', !itemUnlocked);

    const avWrap = el('span', 'armoryAvatarWrap');
    avWrap.appendChild(makeImg(heroAvatarUrl(item.hero), 'armoryAvatarImg', heroZh(item.hero)));

    const subLabel =
      item.id === 'ch1_hook'
        ? `出战：${heroZh(item.hero)}`
        : itemCleared || itemHeroOwned
          ? `已解锁：${heroZh(item.hero)}`
          : `解锁：${heroZh(item.hero)}`;

    const itemMeta = el('span', 'campaignItemMeta');
    itemMeta.append(
      el('strong', 'campaignItemTitle', `${item.chapterIndex}·${item.title}`),
      el('span', 'campaignItemSub', subLabel),
    );

    const chipClass = !item.available
      ? 'campaignStatusChip isSoon'
      : !pveUnlocked || itemPrereq
        ? 'campaignStatusChip isPrereq'
        : itemCleared && itemRec?.bestGrade
          ? 'campaignStatusChip isCleared'
          : 'campaignStatusChip isOpen';
    const chipText = !item.available
      ? '筹备中'
      : !pveUnlocked
        ? '先打1局'
        : itemPrereq
          ? '需前章'
          : itemCleared && itemRec?.bestGrade
            ? `${itemRec.bestGrade}级`
            : '可出征';
    const statusChip = el('span', chipClass, chipText);

    if (itemIsNew) {
      row.append(avWrap, itemMeta, makeNewBadge('isInline'), statusChip);
    } else {
      row.append(avWrap, itemMeta, statusChip);
    }
    row.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (itemUnlocked) {
        meta.markChapterSeen(item.id);
      }
      onSelectChapter(item.id);
      render();
    });
    chList.appendChild(row);
  }
  listCol.appendChild(chList);

  const detailCol = el('section', 'campaignDetailCol');

  const heroHeader = el('div', 'campaignHeroHeader');
  const standeeBox = el('div', 'campaignStandeeBox');
  standeeBox.appendChild(
    makeImg(heroStandeeUrl(chapter.hero), 'campaignStandeeImg', heroZh(chapter.hero)),
  );

  const headInfo = el('div', 'campaignHeadInfo');
  const topLine = el('div', 'campaignTitleRow');
  const heroOwned = meta.isHeroUnlocked(chapter.hero);
  topLine.append(
    el('span', 'campaignChapterBadge', chapter.chapterNum),
    el('h2', 'campaignDetailTitle', chapter.title),
    el('span', 'campaignHeroDesignation', `出战：${heroZh(chapter.hero)}`),
    el(
      'span',
      heroOwned ? 'campaignUnlockChip isOwned' : 'campaignUnlockChip',
      heroOwned ? '已解锁' : '通关解锁',
    ),
  );

  const subtitleEl = el('p', 'campaignDetailSub', chapter.subtitle);

  const recLine = el(
    'div',
    !pveUnlocked ? 'campaignRecordRow isFirstGate' : 'campaignRecordRow',
    !chapter.available
      ? '试炼筹备中'
      : !pveUnlocked
        ? '先打 1 局「破阵擂台」开启'
        : rec && rec.clears > 0
          ? `最佳 ${rec.bestGrade} 级 · ${formatClearSec(rec.bestTimeSec)} · 破关 ${rec.clears} 次`
          : prereq
            ? `先通关${prereq.chapterNum}开启`
            : chapter.id === 'ch1_hook'
              ? '未破关 · 通关皇冠 +1'
              : `未破关 · 通关解锁${heroZh(chapter.hero)} · 皇冠 +1`,
  );

  headInfo.append(topLine, subtitleEl, recLine);
  heroHeader.append(standeeBox, headInfo);

  const appendSkillRichText = (target: HTMLElement, raw: string): void => {
    const parts = raw.split(/(【[^】]+】)/g);
    for (const part of parts) {
      if (!part) continue;
      if (part.startsWith('【') && part.endsWith('】')) {
        target.appendChild(el('span', 'campaignSkillHl', part));
      } else {
        target.appendChild(document.createTextNode(part));
      }
    }
  };

  const actsGrid = el('div', 'campaignActsGrid');
  for (const act of chapter.acts) {
    const actCard = el('div', `campaignActCard is-tone-${act.goalTone}`);
    const actHead = el('div', 'campaignActHead');
    actHead.append(
      el('span', 'campaignActBadge', act.badge),
      el('strong', 'campaignActTitle', act.title),
    );
    const goalBanner = el('div', `campaignActGoal is-${act.goalTone}`);
    goalBanner.append(
      el('span', 'campaignActGoalTag', '目标'),
      el('strong', 'campaignActGoalText', act.goal),
    );
    const descEl = el('p', 'campaignActDesc');
    appendSkillRichText(descEl, act.desc);
    actCard.append(actHead, goalBanner, descEl);
    actsGrid.appendChild(actCard);
  }

  const loadoutBar = el('div', 'campaignLoadoutStrip');
  loadoutBar.appendChild(el('span', 'campaignLoadoutLabel', '满强化战技'));
  const loadoutPills = el('div', 'campaignLoadoutPills');
  const cSlots: readonly SkillSlot[] = [1, 2, 3, 4, 5];
  for (const sNum of cSlots) {
    const ov = lobbySkillOverview(chapter.hero, sNum);
    const hasRoadBoost = Boolean(milestoneForHeroSkill(chapter.hero, sNum));
    const pill = el('span', sNum === 5 ? 'campaignSkillChip isUlt' : 'campaignSkillChip');
    const chipIconWrap = el('span', 'campaignSkillChipIconWrap');
    mountSkillIcon(
      chipIconWrap,
      skillIconUrl(chapter.hero, sNum),
      'campaignSkillChipImg',
      chapter.hero,
      sNum,
      ov.name,
    );
    pill.append(
      chipIconWrap,
      el('strong', 'campaignSkillChipName', `${sNum === 5 ? '大' : sNum}·${ov.name}`),
    );
    if (hasRoadBoost) {
      pill.appendChild(el('span', 'campaignSkillChipStar', '★'));
    }
    loadoutPills.appendChild(pill);
  }
  loadoutBar.appendChild(loadoutPills);

  const footerBar = el('div', 'campaignActionRow');
  const launchBtn = el(
    'button',
    canLaunch ? 'campaignLaunchBtn' : 'campaignLaunchBtn isDisabled',
  );
  launchBtn.type = 'button';
  launchBtn.dataset.lobbyAction = 'start-campaign';
  launchBtn.dataset.campaignId = chapter.id;
  launchBtn.textContent = canLaunch
    ? `出征 · ${chapter.chapterNum}（${heroZh(chapter.hero)}）`
    : !chapter.available
      ? `${chapter.chapterNum}筹备中`
      : !pveUnlocked
        ? '先打 1 局「破阵擂台」开启'
        : `先通关${prereq!.chapterNum}开启`;
  launchBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (!chapter.available) {
      showToast(`${chapter.chapterNum}筹备中`);
      return;
    }
    if (!pveUnlocked) {
      showToast('请先完成 1 局「破阵擂台」开启英雄战役');
      return;
    }
    if (prereq) {
      showToast(`请先通关${prereq.chapterNum}「${prereq.title}」`);
      return;
    }
    meta.markChapterSeen(chapter.id);
    onStartCampaign?.(chapter.id);
  });
  footerBar.appendChild(launchBtn);

  detailCol.append(heroHeader, actsGrid, loadoutBar, footerBar);
  sheet.append(listCol, detailCol);
  board.appendChild(sheet);
  attachBoardCloseBtn(board);
  stageBody.appendChild(board);
  chList.scrollTop = savedScrollTop;
}
