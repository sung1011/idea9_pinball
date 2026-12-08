import { isBounty8Mode, isFourTeamsMode, isLargeMapMode, isPveMode } from '../core/matchMode';
import type { MatchSnapshot } from '../core/matchSession';
import type { MetaMatchSettlement } from '../core/metaSave';
import { CROWN_CHEST_TARGET } from '../core/rankSystem';
import { teamMetaOf } from '../core/teamMeta';

export type ResultTechInfo = {
  practice?: boolean;
  granted?: boolean;
  amount?: number;
  balance?: number;
  note?: string;
  rank?: MetaMatchSettlement | null;
};

export type ResultPanelOpts = {
  onReturnLobby?: () => void;
};

export type ResultPanel = {
  sync: (snap: MatchSnapshot, tech?: ResultTechInfo | null) => void;
};

function formatElapsed(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function addScoreRow(host: HTMLElement, label: string, red: number, blue: number, strong = false): void {
  const row = document.createElement('div');
  row.className = strong ? 'resultPanelRow isTotal' : 'resultPanelRow';
  const name = document.createElement('span');
  name.className = 'resultPanelLabel';
  name.textContent = label;
  const redEl = document.createElement('span');
  redEl.className = 'resultPanelRed';
  redEl.textContent = String(red);
  const blueEl = document.createElement('span');
  blueEl.className = 'resultPanelBlue';
  blueEl.textContent = String(blue);
  row.append(name, redEl, blueEl);
  host.appendChild(row);
}

const SHARD_COUNT = 12;

function makeBurst(): HTMLDivElement {
  const burst = document.createElement('div');
  burst.className = 'resultPanelBurst';
  burst.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < SHARD_COUNT; i += 1) {
    const shard = document.createElement('span');
    shard.className = 'resultPanelShard';
    shard.dataset.i = String(i + 1);
    burst.appendChild(shard);
  }
  return burst;
}

/** 局结束弹出：胜/负、双方总分与分项、用时、荣耀杯/段位结算；再来一局与返回大厅。视觉为羊皮纸木框 + 热闹金矛碎裂。 */
export function createResultPanel(
  host: HTMLElement,
  onRestart: () => void,
  opts: ResultPanelOpts = {},
): ResultPanel {
  const overlay = document.createElement('div');
  overlay.className = 'resultOverlay';
  overlay.setAttribute('data-touch-control', '');

  const card = document.createElement('div');
  card.className = 'resultPanel';

  const burst = makeBurst();

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'resultPanelClose';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '关闭结算');

  const title = document.createElement('h2');
  title.className = 'resultPanelTitle';
  const reason = document.createElement('p');
  reason.className = 'resultPanelReason';

  const rankBox = document.createElement('div');
  rankBox.className = 'resultRankBox';

  const scores = document.createElement('div');
  scores.className = 'resultPanelScores';

  const elapsed = document.createElement('p');
  elapsed.className = 'resultPanelTime';

  const techLine = document.createElement('p');
  techLine.className = 'resultPanelTech';

  const actions = document.createElement('div');
  actions.className = opts.onReturnLobby ? 'resultPanelActions isDual' : 'resultPanelActions';

  let lobbyBtn: HTMLButtonElement | null = null;
  if (opts.onReturnLobby) {
    lobbyBtn = document.createElement('button');
    lobbyBtn.type = 'button';
    lobbyBtn.className = 'resultPanelLobby';
    lobbyBtn.dataset.resultAction = 'lobby';
    lobbyBtn.textContent = '返回大厅';
    lobbyBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      opts.onReturnLobby?.();
    });
    actions.appendChild(lobbyBtn);
  }

  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'resultPanelAgain';
  again.textContent = '再来一局';
  actions.appendChild(again);

  card.append(burst, closeBtn, title, reason, rankBox, scores, elapsed, techLine, actions);
  overlay.appendChild(card);
  host.appendChild(overlay);

  let dismissed = false;
  let lastPhase: MatchSnapshot['phase'] | '' = '';

  const hide = (): void => {
    overlay.classList.remove('isOn');
  };

  const close = (): void => {
    dismissed = true;
    hide();
  };

  const restartBurst = (): void => {
    burst.classList.remove('isBurst');
    void burst.offsetWidth;
    burst.classList.add('isBurst');
  };

  const addTextRow = (labelStr: string, valStr: string, strong = false): void => {
    const row = document.createElement('div');
    row.className = strong ? 'resultPanelRow isTotal' : 'resultPanelRow';
    const nameEl = document.createElement('span');
    nameEl.className = 'resultPanelLabel';
    nameEl.textContent = labelStr;
    const midEl = document.createElement('span');
    midEl.className = 'resultPanelRed';
    midEl.textContent = '';
    const valEl = document.createElement('span');
    valEl.className = 'resultPanelBlue';
    valEl.textContent = valStr;
    row.append(nameEl, midEl, valEl);
    scores.appendChild(row);
  };

  const fill = (snap: MatchSnapshot): void => {
    if (isPveMode(snap.mode) && snap.pve) {
      const pve = snap.pve;
      const win = snap.winner === 'red' || pve.cleared;
      again.textContent = '再次挑战本章';
      title.textContent = win ? `破阵大捷 · ${pve.grade}级战功` : '闯关惜败';
      title.classList.toggle('isWin', win);
      title.classList.toggle('isLose', !win);
      card.classList.toggle('isWin', win);
      card.classList.toggle('isLose', !win);
      reason.textContent = `${pve.chapterTitle}（指定英雄：钩刺） · ${snap.finishReason || (win ? '全歼敌帅' : '重整旗鼓')}`;

      scores.replaceChildren();
      addTextRow('战功评级', win ? `${pve.grade} 级` : '未通关', true);
      addTextRow('推进幕次', win ? '3 / 3 幕全破' : `第 ${pve.actIndex} / 3 幕`);
      addTextRow(
        '紧急军令·截杀传令骑',
        pve.urgent?.completed ? '★ 已达成' : pve.urgent ? '未达成' : '未触发',
      );
      addTextRow('总计斩敌 / 最高连破', `${pve.kills} 斩 / ${pve.maxCombo} 连`);
      addTextRow('剩余复活战旗', `♥ ${pve.livesLeft} / ${pve.maxLives}`);

      elapsed.textContent = `通关用时 ${formatElapsed(snap.elapsedSec)}`;
      return;
    }
    again.textContent = '再来一局';
    if (isLargeMapMode(snap.mode)) {
      const standings = snap.standings ?? [];
      const myEntry = standings.find((s) => s.isPlayerTeam);
      const rank = snap.playerRank ?? myEntry?.rank ?? (snap.winner === 'red' ? 1 : 4);
      const isWin = isFourTeamsMode(snap.mode) ? rank === 1 : rank <= 3;
      const isPodium = isFourTeamsMode(snap.mode) ? rank <= 2 : rank <= 4;

      if (isFourTeamsMode(snap.mode)) {
        title.textContent = rank === 1 ? '夺魁胜利' : rank === 2 ? '次席完赛' : `第 ${rank} 名`;
      } else {
        title.textContent =
          rank === 1 ? '赏金魁首' : rank <= 3 ? `第 ${rank} 名 · 登榜胜` : `第 ${rank} 名`;
      }
      title.classList.toggle('isWin', isWin || isPodium);
      title.classList.toggle('isLose', !isWin && !isPodium);
      card.classList.toggle('isWin', isWin || isPodium);
      card.classList.toggle('isLose', !isWin && !isPodium);

      const winnerLabel = snap.winner
        ? isBounty8Mode(snap.mode)
          ? `${teamMetaOf(snap.winner).armyName}夺魁`
          : `${teamMetaOf(snap.winner).armyName}胜`
        : '混战结束';
      reason.textContent = snap.finishReason ? `${winnerLabel} · ${snap.finishReason}` : winnerLabel;

      scores.replaceChildren();
      const head = document.createElement('div');
      head.className = 'resultPanelRow isHead';
      const headName = document.createElement('span');
      headName.textContent = isBounty8Mode(snap.mode) ? '名次 · 骑士' : '名次 · 军团';
      const headScore = document.createElement('span');
      headScore.className = 'resultPanelRed';
      headScore.textContent = isBounty8Mode(snap.mode) ? '赏金' : '积分';
      const headKills = document.createElement('span');
      headKills.className = 'resultPanelBlue';
      headKills.textContent = '击破';
      head.append(headName, headScore, headKills);
      scores.appendChild(head);

      const shown =
        standings.length <= 5
          ? standings
          : (() => {
              const top4 = standings.slice(0, 4);
              if (myEntry && !top4.some((s) => s.team === myEntry.team)) {
                return [...top4, myEntry];
              }
              return standings.slice(0, 5);
            })();

      for (const item of shown) {
        const row = document.createElement('div');
        row.className = item.isPlayerTeam ? 'resultPanelRow isTotal isSelfRow' : 'resultPanelRow';
        const nameEl = document.createElement('span');
        nameEl.className = 'resultPanelLabel';
        const dot = document.createElement('i');
        dot.className = 'resultRankTeamDot';
        dot.style.background = teamMetaOf(item.team).css;
        const txt = document.createElement('span');
        const suffix = item.isPlayerTeam ? ' (我)' : '';
        txt.textContent = `#${item.rank} ${teamMetaOf(item.team).armyName}${suffix}`;
        nameEl.append(dot, txt);

        const scoreEl = document.createElement('span');
        scoreEl.className = 'resultPanelRed';
        scoreEl.textContent = String(item.score);

        const killEl = document.createElement('span');
        killEl.className = 'resultPanelBlue';
        killEl.textContent = String(item.kills);

        row.append(nameEl, scoreEl, killEl);
        scores.appendChild(row);
      }

      elapsed.textContent = `用时 ${formatElapsed(snap.elapsedSec)}`;
      return;
    }

    const win = snap.winner === 'red';
    title.textContent = win ? '胜利' : '失败';
    title.classList.toggle('isWin', win);
    title.classList.toggle('isLose', !win);
    card.classList.toggle('isWin', win);
    card.classList.toggle('isLose', !win);
    const who = snap.winner === 'red' ? '红方胜' : snap.winner === 'blue' ? '蓝方胜' : '结束';
    reason.textContent = snap.finishReason ? `${who} · ${snap.finishReason}` : who;

    scores.replaceChildren();
    const head = document.createElement('div');
    head.className = 'resultPanelRow isHead';
    const headGap = document.createElement('span');
    const headRed = document.createElement('span');
    headRed.className = 'resultPanelRed';
    headRed.textContent = '红';
    const headBlue = document.createElement('span');
    headBlue.className = 'resultPanelBlue';
    headBlue.textContent = '蓝';
    head.append(headGap, headRed, headBlue);
    scores.appendChild(head);
    if (snap.mode === 'eightKill') {
      addScoreRow(scores, '击杀', snap.redKills, snap.blueKills, true);
    } else if (snap.mode === 'royalPolo') {
      addScoreRow(scores, '进球', snap.redGoals ?? 0, snap.blueGoals ?? 0, true);
      addScoreRow(scores, '击杀', snap.redKills, snap.blueKills);
    } else {
      addScoreRow(scores, '总分', snap.redScore, snap.blueScore, true);
      addScoreRow(scores, '击破', snap.redBreakScore, snap.blueBreakScore);
      addScoreRow(scores, '领地', snap.redHoldScore, snap.blueHoldScore);
      const redOther = snap.redScore - snap.redBreakScore - snap.redHoldScore;
      const blueOther = snap.blueScore - snap.blueBreakScore - snap.blueHoldScore;
      if (redOther !== 0 || blueOther !== 0) {
        addScoreRow(scores, '其他', redOther, blueOther);
      }
    }

    elapsed.textContent = `用时 ${formatElapsed(snap.elapsedSec)}`;
  };

  const fillRank = (rank: MetaMatchSettlement | null | undefined): boolean => {
    rankBox.replaceChildren();
    if (!rank) {
      rankBox.classList.remove('isOn');
      return false;
    }
    rankBox.classList.add('isOn');
    const mainRow = document.createElement('div');
    mainRow.className = 'resultRankMain';

    const arenaBadge = document.createElement('span');
    arenaBadge.className = 'resultRankArena';
    arenaBadge.textContent = rank.trophy.arenaAfter.name;

    const cupFlow = document.createElement('span');
    cupFlow.className = 'resultRankCups';
    const sign = rank.trophy.delta > 0 ? `+${rank.trophy.delta}` : `${rank.trophy.delta}`;
    cupFlow.textContent = rank.practice
      ? `练习不计杯（${rank.trophy.after}杯）`
      : `${rank.trophy.before} → ${rank.trophy.after} 杯`;

    const deltaPill = document.createElement('span');
    deltaPill.className =
      rank.trophy.delta > 0
        ? 'resultRankDelta isUp'
        : rank.trophy.delta < 0
          ? 'resultRankDelta isDown'
          : 'resultRankDelta isFlat';
    deltaPill.textContent = rank.practice ? '练习' : `${sign} 杯`;

    mainRow.append(arenaBadge, cupFlow, deltaPill);
    rankBox.appendChild(mainRow);

    if (rank.trophy.promoted) {
      const promo = document.createElement('p');
      promo.className = 'resultRankPromo';
      promo.textContent = `晋级新比武场：${rank.trophy.arenaAfter.name}！`;
      rankBox.appendChild(promo);
    }

    const subNotes: string[] = [];
    if (rank.trophy.streakBonus > 0) {
      subNotes.push(`连胜奖励 +${rank.trophy.streakBonus}`);
    }
    if (rank.trophy.voucherBonus > 0) {
      subNotes.push(`双倍奖杯券 +${rank.trophy.voucherBonus}`);
    }
    if (rank.trophy.floorProtected) {
      subNotes.push('段位底线保护生效');
    }
    if (!rank.practice) {
      subNotes.push(
        rank.chestReady
          ? `皇冠宝箱已满 (${rank.crownProgress}/${CROWN_CHEST_TARGET}) · 可回大厅开启`
          : `皇冠宝箱 ${rank.crownProgress}/${CROWN_CHEST_TARGET}${rank.crownEarned > 0 ? ' (+1)' : ''}`,
      );
    }
    if (rank.newlyClaimable > 0) {
      subNotes.push(`荣耀大道新增 ${rank.newlyClaimable} 项奖励可领取`);
    }
    if (subNotes.length > 0) {
      const sub = document.createElement('p');
      sub.className = 'resultRankSub';
      sub.textContent = subNotes.join(' · ');
      rankBox.appendChild(sub);
    }
    return true;
  };

  const fillTech = (snap: MatchSnapshot, tech: ResultTechInfo | null | undefined): void => {
    if (isPveMode(snap.mode)) {
      rankBox.replaceChildren();
      rankBox.classList.remove('isOn');
      techLine.textContent =
        snap.winner === 'red' ? '首通/破关战绩已记入英雄战役卷宗（王冠宝箱进度 +1）' : '战役试炼不扣除排位荣耀杯';
      return;
    }
    const hasRank = fillRank(tech?.rank);
    if (hasRank) {
      techLine.textContent = '';
      return;
    }
    if (snap.practice || tech?.practice) {
      techLine.textContent = '练习不发训练点';
      return;
    }
    if (tech?.note) {
      const amount = tech.amount ?? 0;
      const balance = tech.balance;
      if (tech.granted && amount > 0 && balance != null) {
        techLine.textContent = `训练点 +${amount} · 余额 ${balance}`;
        return;
      }
      techLine.textContent = tech.note;
      return;
    }
    techLine.textContent = '';
  };

  closeBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    close();
  });
  again.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    onRestart();
  });
  overlay.addEventListener('pointerdown', (ev) => {
    if (ev.target === overlay) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  });
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  });

  return {
    sync(snap, tech) {
      if (snap.phase !== 'result') {
        dismissed = false;
        lastPhase = snap.phase;
        hide();
        return;
      }
      if (lastPhase !== 'result') {
        dismissed = false;
      }
      lastPhase = 'result';
      if (dismissed) {
        hide();
        return;
      }
      const justOpened = !overlay.classList.contains('isOn');
      fill(snap);
      fillTech(snap, tech);
      overlay.classList.add('isOn');
      if (justOpened) {
        restartBurst();
      }
    },
  };
}
