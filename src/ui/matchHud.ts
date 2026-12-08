import type { MatchSnapshot } from '../core/matchSession';
import type { BallBody } from '../core/ballBody';
import {
  isBounty8Mode,
  isEightKill,
  isLargeMapMode,
  isPveMode,
  isRoyalPoloMode,
} from '../core/matchMode';
import { teamMetaOf } from '../core/teamMeta';

export type MatchHud = {
  sync: (snap: MatchSnapshot, balls: readonly BallBody[], selfId?: number) => void;
};

const HELMET_SVG =
  '<svg class="matchHudMarkSvg" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3c-3.2 0-6 1.7-7.4 4.2L3 11.2c.8.4 1.4 1.1 1.7 2V16c0 1.4 1.1 2.6 2.5 2.8l1.3.2v1.5h2.2v-1.7h2.6V20.5h2.2v-1.5l1.3-.2c1.4-.2 2.5-1.4 2.5-2.8v-2.8c.3-.9.9-1.6 1.7-2l-1.6-4C18 4.7 15.2 3 12 3Zm0 2c2.3 0 4.3 1.1 5.5 2.8L18.4 10H5.6L6.5 7.8C7.7 6.1 9.7 5 12 5Zm-3.2 7.2a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Zm6.4 0a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Z"/></svg>';

/** Stall / 自身复活秒：与开局倒计时同一套 ceil，至少显示 1。 */
export function formatHudCount(remain: number): string {
  return String(Math.max(1, Math.ceil(remain)));
}

/** 自身阵亡倒计时完整句，X 为真实剩余向上取整。 */
export function formatRespawnNeed(remain: number): string {
  return `复活还需 ${formatHudCount(remain)} 秒`;
}

function formatClock(snap: MatchSnapshot): string {
  if (snap.phase === 'countdown') {
    const n = `开战 ${Math.max(1, Math.ceil(snap.timeLeft))}`;
    return snap.practice ? `练习 ${n}` : n;
  }
  if (snap.phase === 'result') {
    if (isPveMode(snap.mode)) {
      return snap.winner === 'red' ? '破阵大捷' : '闯关惜败';
    }
    if (!isLargeMapMode(snap.mode)) {
      if (snap.winner === 'red') {
        return snap.practice ? '练习 红方胜' : '红方胜';
      }
      if (snap.winner === 'blue') {
        return snap.practice ? '练习 蓝方胜' : '蓝方胜';
      }
      return snap.practice ? '练习 结束' : '结束';
    }
    if (snap.winner) {
      const tag = isBounty8Mode(snap.mode)
        ? `${teamMetaOf(snap.winner).armyName}夺魁`
        : `${teamMetaOf(snap.winner).armyName}胜`;
      return snap.practice ? `练习 ${tag}` : tag;
    }
    return snap.practice ? '练习 结束' : '结束';
  }
  if (snap.phase === 'overtime' && snap.suddenDeath) {
    return isRoyalPoloMode(snap.mode) ? '黄金入球' : '下次击破';
  }
  const total = Math.max(0, Math.ceil(snap.timeLeft));
  const m = Math.floor(total / 60);
  const s = total % 60;
  const clock = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  const label = snap.phase === 'overtime' ? `加时 ${clock}` : clock;
  return snap.practice ? `练习 ${label}` : label;
}

function makeSep(): HTMLSpanElement {
  const sep = document.createElement('span');
  sep.className = 'matchHudSep';
  sep.setAttribute('aria-hidden', 'true');
  return sep;
}

function makeScoreSide(team: 'red' | 'blue'): { root: HTMLSpanElement; value: HTMLSpanElement } {
  const root = document.createElement('span');
  root.className = `matchHudSide matchHud${team === 'red' ? 'Red' : 'Blue'}`;
  const mark = document.createElement('span');
  mark.className = 'matchHudMark';
  mark.innerHTML = HELMET_SVG;
  const value = document.createElement('span');
  value.className = 'matchHudScoreVal';
  value.textContent = '0';
  if (team === 'red') {
    root.append(mark, value);
  } else {
    root.append(value, mark);
  }
  return { root, value };
}

/** 顶中比分胶囊贴窗顶。大地图四军/八骑模式下在胶囊下方附紧凑实时积分榜条。 */
export function createMatchHud(host: HTMLElement): MatchHud {
  const root = document.createElement('div');
  root.className = 'matchHud';

  const cluster = document.createElement('div');
  cluster.className = 'matchHudCluster';
  const red = makeScoreSide('red');
  const clock = document.createElement('div');
  clock.className = 'matchHudClock';
  const blue = makeScoreSide('blue');
  cluster.append(red.root, makeSep(), clock, makeSep(), blue.root);

  const standingsRow = document.createElement('div');
  standingsRow.className = 'matchHudStandings';

  const toast = document.createElement('div');
  toast.className = 'matchHudToast';

  const opening = document.createElement('div');
  opening.className = 'openingHud';
  const openingNum = document.createElement('div');
  openingNum.className = 'openingHudNum';
  const openingHint = document.createElement('div');
  openingHint.className = 'openingHudHint';
  opening.append(openingNum, openingHint);

  root.append(cluster, standingsRow, toast);
  host.append(root, opening);

  return {
    sync(snap, balls, selfId) {
      root.hidden = snap.mode === 'pveTutorial';
      cluster.hidden = snap.mode === 'pveTutorial';
      const large = isLargeMapMode(snap.mode);
      let redVal: number;
      let blueVal: number;
      if (isPveMode(snap.mode)) {
        redVal = snap.pve ? snap.pve.kills : snap.redKills;
        blueVal = snap.pve ? snap.pve.livesLeft : snap.blueScore;
      } else if (large && snap.standings && snap.standings.length > 0) {
        const myEntry = snap.standings.find((s) => s.isPlayerTeam);
        const topRival = snap.standings.find((s) => !s.isPlayerTeam);
        redVal = myEntry ? myEntry.score : snap.redScore;
        blueVal = topRival ? topRival.score : snap.blueScore;
      } else {
        redVal = isEightKill(snap.mode)
          ? snap.redKills
          : isRoyalPoloMode(snap.mode)
            ? (snap.redGoals ?? 0)
            : snap.redScore;
        blueVal = isEightKill(snap.mode)
          ? snap.blueKills
          : isRoyalPoloMode(snap.mode)
            ? (snap.blueGoals ?? 0)
            : snap.blueScore;
      }
      red.value.textContent = String(redVal);
      blue.value.textContent = String(blueVal);
      clock.textContent = formatClock(snap);
      clock.classList.toggle('isOvertime', snap.phase === 'overtime');
      clock.classList.toggle('isResult', snap.phase === 'result');
      cluster.dataset.hold =
        large || isEightKill(snap.mode) || isRoyalPoloMode(snap.mode) ? 'none' : snap.midpoint;
      cluster.dataset.mode = snap.mode;
      cluster.classList.toggle('isMatchPoint', !!snap.matchPoint);

      if (large && snap.standings && snap.standings.length > 0) {
        standingsRow.classList.add('isOn');
        const top4 = snap.standings.slice(0, 4);
        const myEntry = snap.standings.find((s) => s.isPlayerTeam);
        const shown =
          myEntry && !top4.some((s) => s.team === myEntry.team)
            ? [...top4.slice(0, 3), myEntry]
            : top4;
        standingsRow.replaceChildren();
        for (const item of shown) {
          const chip = document.createElement('span');
          chip.className = item.isPlayerTeam ? 'matchHudRankChip isSelf' : 'matchHudRankChip';
          const dot = document.createElement('i');
          dot.className = 'matchHudRankDot';
          dot.style.background = teamMetaOf(item.team).css;
          const text = document.createElement('span');
          const name = isBounty8Mode(snap.mode)
            ? item.isPlayerTeam
              ? '我'
              : teamMetaOf(item.team).short
            : teamMetaOf(item.team).short;
          const crown = isBounty8Mode(snap.mode) && item.rank === 1 && item.score >= 135 ? '👑' : '';
          text.textContent = `#${item.rank} ${crown}${name} ${item.score}`;
          chip.append(dot, text);
          standingsRow.appendChild(chip);
        }
      } else {
        standingsRow.classList.remove('isOn');
        if (standingsRow.childElementCount > 0) {
          standingsRow.replaceChildren();
        }
      }

      const waiting = balls
        .filter((ball) => !ball.inPlay && !ball.pveRole && ball.id !== selfId && (!large || ball.team === 'red'))
        .map((ball) => {
          const left = snap.respawns[ball.id] ?? 0;
          return `${ball.label}回场 ${left.toFixed(1)}s`;
        });
      const charging = snap.openingChargeRemain > 0;
      const tip = snap.events.find(
        (event) =>
          event.kind === 'goal' ||
          event.kind === 'knockout' ||
          event.kind === 'assist' ||
          event.kind === 'potion' ||
          (event.kind === 'phase' && !charging),
      );
      toast.textContent = tip?.text ?? (waiting.length > 0 ? waiting.join(' · ') : '');

      const counting = snap.phase === 'countdown';
      const self = selfId !== undefined ? balls.find((ball) => ball.id === selfId) : undefined;
      const selfRemain = self && !self.inPlay ? (snap.respawns[self.id] ?? 0) : 0;
      const selfRespawn =
        !counting && snap.phase !== 'result' && !!self && !self.inPlay && selfRemain > 0;
      opening.classList.toggle('isOn', counting || selfRespawn);
      opening.classList.toggle('isRespawn', selfRespawn);
      if (counting) {
        opening.dataset.kind = 'stall';
        openingNum.textContent = formatHudCount(snap.timeLeft);
        openingHint.textContent = '栏内待命 · Esc / 点空白跳过';
      } else if (selfRespawn) {
        opening.dataset.kind = 'respawn';
        openingNum.textContent = formatRespawnNeed(selfRemain);
        openingHint.textContent = '';
      } else {
        delete opening.dataset.kind;
        openingNum.textContent = '';
        openingHint.textContent = '';
      }
    },
  };
}
