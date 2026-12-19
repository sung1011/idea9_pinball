import {
  DAILY_BOUNTY_DIFFICULTY_LABEL,
  type DailyBountyBoardView,
  type DailyBountyStageId,
} from '../core/dailyBounties';
import type { MetaStore } from '../core/metaSave';
import { waxSealSvg } from './gearIcons';
import {
  bountyMilestoneChestSvg,
  el,
  goldCoinSvg,
  type BountyChestVisual,
} from './lobbyIcons';

export type RenderBountyModalParams = {
  meta: MetaStore;
  bountyBoard: DailyBountyBoardView;
  open: boolean;
  inspectStageId: DailyBountyStageId | null;
  onSetInspectStageId: (id: DailyBountyStageId | null) => void;
  onClose: () => void;
  onClaimSuccess: () => void;
  showToast: (msg: string) => void;
  render: () => void;
};

/** 精简居中「每日悬赏」弹窗：顶部 0~100 进度条 4 档宝箱节点 + 下方 2×3 精简任务卡。 */
export function buildBountyModalOverlay(params: RenderBountyModalParams): HTMLDivElement {
  const {
    meta,
    bountyBoard,
    open,
    inspectStageId,
    onSetInspectStageId,
    onClose,
    onClaimSuccess,
    showToast,
    render,
  } = params;
  const claimableStageCount = bountyBoard.claimableStageCount;

  const bountyModalOverlay = el(
    'div',
    open ? 'lobbyBountyModalOverlay isOpen' : 'lobbyBountyModalOverlay',
  );
  bountyModalOverlay.hidden = !open;
  bountyModalOverlay.dataset.bountyOverlay = '1';

  const bountyModal = el('section', 'lobbyBountyModal');
  bountyModal.dataset.bountyModal = '1';
  bountyModal.setAttribute('role', 'dialog');
  bountyModal.setAttribute('aria-modal', 'true');
  bountyModal.setAttribute('aria-label', '每日骑士悬赏');

  const bountyHead = el('div', 'lobbyBountyModalHead');
  const titleRow = el('div', 'lobbyBountyTitleRow');
  titleRow.append(
    el('strong', 'lobbyBountyTitle', '📜 每日悬赏'),
    el('span', 'lobbyBountySub', `零点刷新 · 任选凑满 ${bountyBoard.maxPoints}`),
  );

  const headRight = el('div', 'lobbyBountyHeadRight');
  if (claimableStageCount >= 2) {
    const claimAllBtn = el('button', 'lobbyBountyClaimAllBtn', `一键全领 (${claimableStageCount})`);
    claimAllBtn.type = 'button';
    claimAllBtn.dataset.claimAllBountyStages = '1';
    claimAllBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      onSetInspectStageId(null);
      const res = meta.claimAllDailyBountyStages();
      showToast(res.message);
      if (res.ok) {
        onClaimSuccess();
        render();
      }
    });
    headRight.appendChild(claimAllBtn);
  }
  const bountyClose = el('button', 'lobbySkillPopClose', '×');
  bountyClose.type = 'button';
  bountyClose.setAttribute('aria-label', '关闭每日悬赏');
  bountyClose.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    onClose();
    render();
  });
  headRight.appendChild(bountyClose);
  bountyHead.append(titleRow, headRight);

  // 顶部精简 0~100 进度条：4 档宝箱节点直接挂在进度条上（锁住→点击看详情；可领→高亮点击直领；已领→打开的宝箱）
  const trackCard = el('div', 'lobbyBountyTrackCard');
  const scorePill = el(
    'div',
    bountyBoard.points >= bountyBoard.maxPoints
      ? 'lobbyBountyScorePill isFull'
      : 'lobbyBountyScorePill',
  );
  scorePill.append(
    el('strong', 'lobbyBountyScoreVal', String(bountyBoard.points)),
    el('span', 'lobbyBountyScoreMax', `/${bountyBoard.maxPoints}`),
  );

  const barZone = el('div', 'lobbyBountyBarZone');
  const trackAxis = el('div', 'lobbyBountyTrackAxis');
  const trackRail = el('div', 'lobbyBountyTrackRail');
  const trackFill = el('div', 'lobbyBountyTrackFill');
  const fillPct = Math.max(
    0,
    Math.min(100, Math.round((bountyBoard.points / Math.max(1, bountyBoard.maxPoints)) * 100)),
  );
  trackFill.style.width = `${fillPct}%`;
  trackRail.appendChild(trackFill);
  trackAxis.appendChild(trackRail);

  for (let stageIdx = 0; stageIdx < bountyBoard.stages.length; stageIdx += 1) {
    const st = bountyBoard.stages[stageIdx]!;
    const stageState: 'claimed' | 'claimable' | 'locked' = st.claimed
      ? 'claimed'
      : st.claimable
        ? 'claimable'
        : 'locked';
    const chestVisual: BountyChestVisual =
      stageState === 'claimed' ? 'open' : stageState === 'claimable' ? 'ready' : 'locked';
    const isInspected = open && inspectStageId === st.id;

    const stageBtn = el(
      'button',
      [
        'lobbyBountyStageNode',
        `is-${stageState}`,
        st.doubleVoucher > 0 ? 'isGrand' : '',
        isInspected ? 'isInspected' : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    stageBtn.type = 'button';
    stageBtn.style.left = `${st.threshold}%`;
    stageBtn.dataset.bountyStage = st.id;
    stageBtn.dataset.stageThreshold = String(st.threshold);
    stageBtn.dataset.stageState = stageState;
    stageBtn.dataset.chestVisual = chestVisual;
    stageBtn.setAttribute(
      'aria-label',
      stageState === 'claimable'
        ? `${st.threshold} 进度「${st.title}」宝箱可领取，点击领奖`
        : stageState === 'claimed'
          ? `${st.threshold} 进度「${st.title}」宝箱已打开，点击查看奖励`
          : `${st.threshold} 进度「${st.title}」宝箱已锁住，点击查看奖励`,
    );
    stageBtn.title =
      stageState === 'claimable'
        ? `点击领取「${st.title}」宝箱`
        : `点击查看「${st.title}」宝箱奖励`;

    const chestIconWrap = el('span', 'lobbyBountyChestIcon');
    chestIconWrap.innerHTML = bountyMilestoneChestSvg(
      stageIdx,
      chestVisual,
      stageIdx === 3 ? 38 : 34,
    );
    const stageMark = el('span', 'lobbyBountyStageMark', String(st.threshold));
    stageBtn.append(chestIconWrap, stageMark);

    stageBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (stageState === 'claimable') {
        onSetInspectStageId(null);
        const res = meta.claimDailyBountyStage(st.id as DailyBountyStageId);
        showToast(res.message);
        if (res.ok) {
          onClaimSuccess();
          render();
        }
        return;
      }
      onSetInspectStageId(inspectStageId === st.id ? null : (st.id as DailyBountyStageId));
      render();
    });
    trackAxis.appendChild(stageBtn);
  }

  if (open && inspectStageId !== null) {
    const inspectedStage = bountyBoard.stages.find((s) => s.id === inspectStageId);
    if (inspectedStage) {
      const pop = el('div', `lobbyBountyChestPop is-pos-${inspectedStage.threshold}`);
      pop.dataset.bountyChestPop = inspectedStage.id;
      pop.setAttribute('role', 'tooltip');

      const popHead = el('div', 'lobbyBountyChestPopHead');
      popHead.append(
        el(
          'strong',
          'lobbyBountyChestPopTitle',
          `${inspectedStage.title} · ${inspectedStage.threshold} 进度`,
        ),
        el(
          'span',
          inspectedStage.claimed
            ? 'lobbyBountyPopStatus isClaimed'
            : 'lobbyBountyPopStatus isLocked',
          inspectedStage.claimed
            ? '已领取'
            : `差 ${Math.max(1, inspectedStage.threshold - bountyBoard.points)} 进度`,
        ),
      );

      const popRewards = el('div', 'lobbyBountyChestPopRewards');
      const goldChip = el('span', 'lobbyBountyRewardTag isGold');
      goldChip.innerHTML = `${goldCoinSvg(12)}<span>+${inspectedStage.goldReward} 金币</span>`;
      popRewards.appendChild(goldChip);

      if (inspectedStage.waxReward > 0) {
        const waxChip = el('span', 'lobbyBountyRewardTag isWax');
        waxChip.innerHTML = `${waxSealSvg(12)}<span>+${inspectedStage.waxReward} 火漆</span>`;
        popRewards.appendChild(waxChip);
      }

      popRewards.appendChild(
        el(
          'span',
          'lobbyBountyRewardTag isSpeed',
          `⏳ 加速 ${Math.round(inspectedStage.chestSpeedupSec / 60)}分`,
        ),
      );

      if (inspectedStage.doubleVoucher > 0) {
        popRewards.appendChild(
          el(
            'span',
            'lobbyBountyRewardTag isVoucher',
            `🎫 双倍券 ×${inspectedStage.doubleVoucher}`,
          ),
        );
      }
      if (inspectedStage.oatReward > 0) {
        popRewards.appendChild(
          el('span', 'lobbyBountyRewardTag isOat', `🌾 +${inspectedStage.oatReward} 燕麦`),
        );
      }
      if (inspectedStage.catalystReward > 0) {
        popRewards.appendChild(
          el('span', 'lobbyBountyRewardTag isCat', `🌿 +${inspectedStage.catalystReward} 灵犀草`),
        );
      }

      pop.append(popHead, popRewards);
      pop.addEventListener('click', (ev) => {
        ev.stopPropagation();
      });
      trackAxis.appendChild(pop);
    }
  }

  barZone.appendChild(trackAxis);
  trackCard.append(scorePill, barZone);

  const bountyGridEl = el('div', 'lobbyBountyGrid');
  for (const q of bountyBoard.quests) {
    const card = el(
      'div',
      `lobbyBountyCard is-diff-${q.difficulty}${q.completed ? ' isCompleted' : ''}`,
    );
    card.dataset.bountyId = q.id;
    card.dataset.difficulty = q.difficulty;
    card.dataset.bountyPoints = String(q.points);
    card.dataset.completed = q.completed ? '1' : '0';

    const cardTop = el('div', 'lobbyBountyCardHead');
    const ptsChip = el(
      'span',
      q.completed
        ? 'lobbyBountyPtsChip isDone'
        : `lobbyBountyPtsChip is-diff-${q.difficulty}`,
      q.completed ? `✓ +${q.points}` : `+${q.points}`,
    );
    ptsChip.title = `${DAILY_BOUNTY_DIFFICULTY_LABEL[q.difficulty]}悬赏 · 达成自动 +${q.points} 进度`;
    cardTop.append(el('strong', 'lobbyBountyQuestName', q.title), ptsChip);

    const descLine = el('p', 'lobbyBountyQuestDesc', q.desc);

    const footRow = el('div', 'lobbyBountyCardFoot');
    const progTrack = el('div', 'lobbyBountyProgTrack');
    const progFill = el('div', q.completed ? 'lobbyBountyProgFill isDone' : 'lobbyBountyProgFill');
    const pct = Math.max(0, Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100)));
    progFill.style.width = `${pct}%`;
    progTrack.appendChild(progFill);
    const progText = el(
      'span',
      q.completed ? 'lobbyBountyProgNum isDone' : 'lobbyBountyProgNum',
      q.completed ? '已达成' : `${q.progress}/${q.target}`,
    );
    footRow.append(progTrack, progText);

    card.append(cardTop, descLine, footRow);
    bountyGridEl.appendChild(card);
  }

  bountyModal.append(bountyHead, trackCard, bountyGridEl);
  bountyModal.addEventListener('click', (ev) => {
    if (inspectStageId === null) {
      return;
    }
    const target = ev.target;
    if (
      target instanceof Element &&
      (target.closest('.lobbyBountyStageNode') || target.closest('.lobbyBountyChestPop'))
    ) {
      return;
    }
    onSetInspectStageId(null);
    render();
  });
  bountyModalOverlay.appendChild(bountyModal);
  bountyModalOverlay.addEventListener('click', (ev) => {
    if (ev.target === bountyModalOverlay) {
      ev.preventDefault();
      ev.stopPropagation();
      onClose();
      render();
    }
  });

  return bountyModalOverlay;
}
