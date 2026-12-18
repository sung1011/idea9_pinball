import { MATCH_MODE_LABEL } from '../core/matchMode';
import type { MetaStore } from '../core/metaSave';
import {
  TROPHY_MILESTONES,
  milestoneById,
  type TrophyMilestone,
} from '../core/rankSystem';
import { heroAvatarUrl, tournamentCrestUrl } from '../heroes/heroAvatars';
import { heroZh, type HeroId } from '../heroes/heroIds';
import { skillIconUrl } from '../heroes/skillIcons';
import { el, greenCheckSvg, makeImg, padlockSvg } from './lobbyIcons';

export type RoadTabState = {
  openMilestoneId: string | null;
  focusedMilestoneId: string | null;
  pendingScrollId: string | null;
  savedScrollLeft: number;
};

export type RenderRoadTabParams = {
  meta: MetaStore;
  stageBody: HTMLElement;
  roadState: RoadTabState;
  getHero: () => HeroId;
  onPickHero: (hero: HeroId) => void;
  onJumpToKnight: (hero: HeroId) => void;
  onChanged?: () => void;
  attachBoardCloseBtn: (board: HTMLElement) => void;
  showToast: (msg: string) => void;
  render: () => void;
};

/** 计算玩家当前杯数在等宽里程碑节点上的连续进度百分比（0..100）。 */
function computeRailFillPercent(cups: number): number {
  const n = TROPHY_MILESTONES.length;
  if (n <= 1) {
    return 100;
  }
  const lastCups = TROPHY_MILESTONES[n - 1]!.trophies;
  if (cups >= lastCups) {
    return 100;
  }
  for (let i = 0; i < n - 1; i += 1) {
    const c0 = TROPHY_MILESTONES[i]!.trophies;
    const c1 = TROPHY_MILESTONES[i + 1]!.trophies;
    if (cups >= c0 && cups <= c1) {
      const segT = (cups - c0) / Math.max(1, c1 - c0);
      const pos = (i + 0.5 + segT) / n;
      return Math.max(4, Math.min(100, pos * 100));
    }
  }
  return 4;
}

function milestoneIconUrl(m: TrophyMilestone): string {
  if (m.kind === 'hero' && m.hero) {
    return heroAvatarUrl(m.hero);
  }
  if (m.kind === 'tech' && m.hero && m.slot) {
    return skillIconUrl(m.hero, m.slot);
  }
  return tournamentCrestUrl();
}

function makeRoadSquareIcon(m: TrophyMilestone, claimed: boolean, reached: boolean): HTMLElement {
  const box = el('div', 'roadIconSquare');
  box.appendChild(
    makeImg(
      milestoneIconUrl(m),
      m.kind === 'title' ? 'roadSquareImg isCrest' : 'roadSquareImg',
      m.title,
    ),
  );

  if (claimed) {
    const check = el('span', 'roadCheckMark');
    check.innerHTML = greenCheckSvg();
    box.appendChild(check);
  } else if (!reached) {
    const lock = el('span', 'roadLockMark');
    lock.innerHTML = padlockSvg(20);
    box.appendChild(lock);
  }
  return box;
}

export function renderRoadTabView(params: RenderRoadTabParams): void {
  const {
    meta,
    stageBody,
    roadState,
    getHero,
    onPickHero,
    onJumpToKnight,
    onChanged,
    attachBoardCloseBtn,
    showToast,
    render,
  } = params;

  const state = meta.getState();
  const claimable = meta.claimableMilestones();
  const total = state.wins + state.losses + state.draws;
  const winRate = total > 0 ? Math.round((state.wins / total) * 100) : 0;

  const board = el('div', 'lobbyOakBoard');
  const sheet = el('div', 'lobbyParchmentInner isRoad');

  const headBar = el('div', 'roadHeaderBar');
  const leftStats = el('div', 'roadStatsRow');
  leftStats.append(
    el('span', 'roadStatBadge isGoldStat', `金币 ${state.gold}`),
    el('span', 'roadStatBadge', `最高 ${state.bestTrophies}杯`),
    el('span', 'roadStatBadge', `${state.wins}胜 ${state.losses}负 (${winRate}%)`),
    el('span', 'roadHintChip', 'PvP 胜场开宝箱得金币 · 达标杯数后用金币解锁节点'),
  );
  for (const h of state.history.slice(0, 1)) {
    const sign = h.delta > 0 ? `+${h.delta}` : `${h.delta}`;
    leftStats.appendChild(
      el(
        'span',
        `roadHistoryChip is-${h.outcome}`,
        `${h.outcome === 'win' ? '胜' : h.outcome === 'draw' ? '平' : '负'}${sign} · ${MATCH_MODE_LABEL[h.mode]}`,
      ),
    );
  }

  const rightAct = el('div', 'roadHeaderActions');
  const titleSelect = document.createElement('select');
  titleSelect.className = 'roadTitleSelect';
  titleSelect.setAttribute('aria-label', '佩戴称号');
  for (const t of state.titles) {
    const opt = document.createElement('option');
    opt.value = t;
    opt.textContent = `称号：${t}`;
    titleSelect.appendChild(opt);
  }
  titleSelect.value = state.equippedTitle;
  titleSelect.addEventListener('change', (ev) => {
    ev.stopPropagation();
    const got = meta.equipTitle(titleSelect.value);
    showToast(got.message);
    render();
  });
  rightAct.appendChild(titleSelect);

  if (claimable.length > 0) {
    const claimAllBtn = el('button', 'armoryBtn isGold', `一键解锁 (${claimable.length})`);
    claimAllBtn.type = 'button';
    claimAllBtn.dataset.lobbyAction = 'claim-all';
    claimAllBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const got = meta.claimAllMilestones();
      if (got.ok && got.count > 0) {
        showToast(`成功消耗金币解锁 ${got.count} 项荣耀大道节点！`);
        onChanged?.();
        render();
      }
    });
    rightAct.appendChild(claimAllBtn);
  }

  headBar.append(leftStats, rightAct);

  const scroller = el('div', 'roadScroller');
  const stageTrack = el('div', 'roadTrackStage');
  const cardsRow = el('div', 'roadCardsRow');

  for (const m of TROPHY_MILESTONES) {
    const reached = meta.isMilestoneReached(m.id);
    const claimed = meta.isMilestoneClaimed(m.id);
    const affordable = meta.isMilestoneAffordable(m.id);
    const readyToUnlock = reached && !claimed;
    const canClaim = readyToUnlock && affordable;
    const needGold = readyToUnlock && !affordable;
    const isPopOpen = roadState.openMilestoneId === m.id;
    const isFocused = roadState.focusedMilestoneId === m.id || isPopOpen;

    const plaque = el('div', m.kind === 'hero' ? 'roadNode isHeroNode' : 'roadNode');
    plaque.dataset.roadNode = m.id;
    plaque.dataset.roadKind = m.kind;
    plaque.setAttribute('role', 'button');
    plaque.tabIndex = 0;
    plaque.setAttribute('aria-expanded', isPopOpen ? 'true' : 'false');
    plaque.title = `${m.title}（点击查看详情）`;
    plaque.classList.toggle('isReached', reached);
    plaque.classList.toggle('isClaimed', claimed);
    plaque.classList.toggle('isClaimable', canClaim);
    plaque.classList.toggle('isNeedGold', needGold);
    plaque.classList.toggle('isLocked', !reached);
    plaque.classList.toggle('isFocused', isFocused);

    const cupTitle = el('strong', 'roadPlaqueCup', `${m.trophies}杯`);
    const arenaSubText =
      m.arenaBanner ??
      (m.kind === 'hero'
        ? m.trophies === 0
          ? '初始骑士'
          : '新骑士解锁'
        : m.kind === 'tech' && m.hero
          ? `${heroZh(m.hero)}强化`
          : '荣誉冠冕');
    const arenaSub = el(
      'span',
      m.arenaBanner || m.kind === 'hero' ? 'roadPlaqueArena isMajor' : 'roadPlaqueArena',
      arenaSubText,
    );
    const squareIcon = makeRoadSquareIcon(m, claimed, reached);

    let bottomSlot: HTMLElement;
    if (readyToUnlock) {
      const btnLabel =
        m.goldCost > 0
          ? affordable
            ? `${m.goldCost}金 解锁`
            : `${m.goldCost}金币`
          : '可解锁';
      const btn = el(
        'button',
        canClaim ? 'roadClaimGoldBtn' : 'roadClaimGoldBtn isInsufficient',
        btnLabel,
      );
      btn.type = 'button';
      btn.dataset.claimMilestone = m.id;
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const got = meta.claimMilestone(m.id);
        showToast(got.message);
        if (got.ok) {
          roadState.openMilestoneId = m.id;
          roadState.focusedMilestoneId = m.id;
          onChanged?.();
          render();
        }
      });
      bottomSlot = btn;
    } else {
      bottomSlot = el('strong', 'roadPlaqueRewardName', m.title);
    }

    const pointer = el('span', 'roadPlaquePointer');
    plaque.append(cupTitle, arenaSub, squareIcon, bottomSlot, pointer);

    const togglePopover = (): void => {
      if (roadState.openMilestoneId === m.id) {
        roadState.openMilestoneId = null;
        roadState.focusedMilestoneId = null;
      } else {
        roadState.openMilestoneId = m.id;
        roadState.focusedMilestoneId = m.id;
      }
      render();
    };
    plaque.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      togglePopover();
    });
    plaque.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        togglePopover();
      }
    });

    cardsRow.appendChild(plaque);
  }

  const railContainer = el('div', 'roadRailContainer');
  const spearFinial = el('span', 'roadRailFinial');
  const railBar = el('div', 'roadRailBar');
  const railFill = el('div', 'roadRailFill');
  railFill.style.width = `${computeRailFillPercent(state.bestTrophies)}%`;
  railBar.appendChild(railFill);

  const railNodes = el('div', 'roadRailNodes');
  for (const m of TROPHY_MILESTONES) {
    const reached = meta.isMilestoneReached(m.id);
    const marker = el('span', reached ? 'roadRailPip isReached' : 'roadRailPip isLocked');
    if (!reached) {
      marker.innerHTML = padlockSvg(13);
    }
    railNodes.appendChild(marker);
  }

  railContainer.append(spearFinial, railBar, railNodes);
  stageTrack.append(cardsRow, railContainer);
  scroller.appendChild(stageTrack);
  sheet.append(headBar, scroller);

  // 荣耀大道悬浮说明窗：不论该节点是否解锁，点击均可查看骑士/强化项/称号完整描述
  let syncRoadPopoverPos = (): void => {};
  if (roadState.openMilestoneId !== null) {
    const activeM = milestoneById(roadState.openMilestoneId);
    if (activeM) {
      const reached = meta.isMilestoneReached(activeM.id);
      const claimed = meta.isMilestoneClaimed(activeM.id);
      const affordable = meta.isMilestoneAffordable(activeM.id);
      const readyToUnlock = reached && !claimed;
      const canClaim = readyToUnlock && affordable;
      const techEnabled =
        activeM.kind === 'tech' && activeM.techId ? meta.isTechEnabled(activeM.techId) : false;

      const pop = el('div', 'roadMilestonePopover');
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', `${activeM.title}详情`);
      pop.dataset.roadPopover = activeM.id;
      pop.dataset.unlocked = claimed ? '1' : '0';

      const popHead = el('div', 'roadPopoverHead');
      const popIcon = el('span', 'roadPopoverIconWrap');
      popIcon.appendChild(makeImg(milestoneIconUrl(activeM), 'roadPopoverIcon', activeM.title));

      const titleCol = el('div', 'roadPopoverTitleCol');
      const titleRow = el('div', 'roadPopoverTitleRow');
      titleRow.append(
        el('strong', 'roadPopoverTitle', activeM.title),
        el('span', 'roadPopoverCupBadge', `${activeM.trophies} 荣耀杯`),
        el(
          'span',
          'roadPopoverGoldBadge',
          activeM.goldCost > 0 ? `${activeM.goldCost} 金币` : '初始免费',
        ),
      );

      const statusStr = claimed
        ? activeM.kind === 'tech'
          ? techEnabled
            ? '★ 已解锁 · 生效中'
            : '已解锁 · 已暂停'
          : activeM.kind === 'hero'
            ? '★ 骑士已解锁'
            : '★ 已解锁'
        : canClaim
          ? '✨ 可解锁（杯数与金币已达标）'
          : readyToUnlock
            ? `不可解锁 · 还差 ${Math.max(1, activeM.goldCost - state.gold)} 金币`
            : `未解锁 · 还差 ${Math.max(1, activeM.trophies - state.bestTrophies)} 杯（需 ${activeM.goldCost} 金币）`;
      const statusClass = claimed
        ? 'roadPopoverStatus isUnlocked'
        : canClaim
          ? 'roadPopoverStatus isClaimable'
          : readyToUnlock
            ? 'roadPopoverStatus isCannotUnlock'
            : 'roadPopoverStatus isLocked';

      const subRow = el('div', 'roadPopoverSubRow');
      subRow.append(
        el('span', 'roadPopoverSub', activeM.subtitle),
        el('span', statusClass, statusStr),
      );
      titleCol.append(titleRow, subRow);

      const closeBtn = el('button', 'roadPopoverClose', '×');
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', '关闭说明');
      closeBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        roadState.openMilestoneId = null;
        roadState.focusedMilestoneId = null;
        render();
      });

      popHead.append(popIcon, titleCol, closeBtn);
      pop.append(popHead, el('p', 'roadPopoverDesc', activeM.desc));

      const actRow = el('div', 'roadPopoverActions');
      if (readyToUnlock) {
        const claimBtn = el(
          'button',
          canClaim ? 'armoryMiniBtn isGold' : 'armoryMiniBtn isNeedGoldBtn',
          activeM.goldCost > 0 ? `消耗 ${activeM.goldCost} 金币解锁` : '立即解锁',
        );
        claimBtn.type = 'button';
        claimBtn.dataset.popoverClaim = activeM.id;
        claimBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const got = meta.claimMilestone(activeM.id);
          showToast(got.message);
          if (got.ok) {
            onChanged?.();
            render();
          }
        });
        actRow.appendChild(claimBtn);
      } else if (claimed && activeM.kind === 'hero' && activeM.hero && getHero() !== activeM.hero) {
        const heroId = activeM.hero;
        const equipBtn = el('button', 'armoryMiniBtn isGold', '设为出战');
        equipBtn.type = 'button';
        equipBtn.dataset.popoverEquipHero = heroId;
        equipBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          onPickHero(heroId);
          showToast(`已切换出战骑士：${heroZh(heroId)}`);
          render();
        });
        actRow.appendChild(equipBtn);
      } else if (claimed && activeM.kind === 'tech' && activeM.techId) {
        const techId = activeM.techId;
        const toggleBtn = el(
          'button',
          techEnabled ? 'armoryMiniBtn isOn' : 'armoryMiniBtn',
          techEnabled ? '已启用（点击暂停）' : '已暂停（点击启用）',
        );
        toggleBtn.type = 'button';
        toggleBtn.dataset.toggleTech = techId;
        toggleBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const got = meta.toggleTech(techId);
          showToast(got.message);
          onChanged?.();
          render();
        });
        actRow.appendChild(toggleBtn);
      }

      if (activeM.hero) {
        const targetHero = activeM.hero;
        const knightBtn = el('button', 'armoryMiniBtn', `查看「${heroZh(targetHero)}」名册`);
        knightBtn.type = 'button';
        knightBtn.dataset.popoverGotoKnight = targetHero;
        knightBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          roadState.openMilestoneId = null;
          roadState.focusedMilestoneId = null;
          onJumpToKnight(targetHero);
        });
        actRow.appendChild(knightBtn);
      }

      if (actRow.childElementCount > 0) {
        pop.appendChild(actRow);
      }

      sheet.appendChild(pop);

      syncRoadPopoverPos = (): void => {
        const targetNode = cardsRow.querySelector<HTMLElement>(`[data-road-node="${activeM.id}"]`);
        if (!targetNode) {
          return;
        }
        const sheetRect = sheet.getBoundingClientRect();
        const scrollerRect = scroller.getBoundingClientRect();
        const nodeRect = targetNode.getBoundingClientRect();
        if (
          scrollerRect.width > 40 &&
          (nodeRect.right < scrollerRect.left + 8 || nodeRect.left > scrollerRect.right - 8)
        ) {
          pop.style.display = 'none';
          return;
        }
        pop.style.display = '';
        const popW = pop.offsetWidth || 310;
        if (sheetRect.width > 40) {
          const centerX = nodeRect.left - sheetRect.left + nodeRect.width * 0.5;
          const clampedLeft = Math.max(10, Math.min(sheetRect.width - popW - 10, centerX - popW * 0.5));
          pop.style.left = `${Math.round(clampedLeft)}px`;
        }
      };
      scroller.addEventListener(
        'scroll',
        () => {
          roadState.savedScrollLeft = scroller.scrollLeft;
          syncRoadPopoverPos();
        },
        { passive: true },
      );
    }
  } else {
    scroller.addEventListener(
      'scroll',
      () => {
        roadState.savedScrollLeft = scroller.scrollLeft;
      },
      { passive: true },
    );
  }

  board.appendChild(sheet);
  attachBoardCloseBtn(board);
  stageBody.appendChild(board);

  if (roadState.pendingScrollId) {
    const targetId = roadState.pendingScrollId;
    roadState.pendingScrollId = null;
    const targetNode = cardsRow.querySelector<HTMLElement>(`[data-road-node="${targetId}"]`);
    if (targetNode) {
      const scrollerW = scroller.clientWidth || 720;
      const desired = targetNode.offsetLeft - scrollerW * 0.5 + targetNode.offsetWidth * 0.5;
      scroller.scrollLeft = Math.max(0, desired);
      roadState.savedScrollLeft = scroller.scrollLeft;
    }
  } else {
    scroller.scrollLeft = roadState.savedScrollLeft;
    if (roadState.openMilestoneId) {
      const activeNode = cardsRow.querySelector<HTMLElement>(
        `[data-road-node="${roadState.openMilestoneId}"]`,
      );
      const scrollerW = scroller.clientWidth;
      if (activeNode && scrollerW > 40) {
        if (activeNode.offsetLeft < scroller.scrollLeft) {
          scroller.scrollLeft = Math.max(0, activeNode.offsetLeft - 12);
        } else if (activeNode.offsetLeft + activeNode.offsetWidth > scroller.scrollLeft + scrollerW) {
          scroller.scrollLeft = activeNode.offsetLeft + activeNode.offsetWidth - scrollerW + 12;
        }
        roadState.savedScrollLeft = scroller.scrollLeft;
      }
    }
  }
  syncRoadPopoverPos();
  if (typeof window !== 'undefined' && roadState.openMilestoneId) {
    window.requestAnimationFrame(syncRoadPopoverPos);
  }
}
