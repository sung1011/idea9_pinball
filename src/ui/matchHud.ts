import type { MatchSnapshot } from '../core/matchSession';
import type { BallBody } from '../core/ballBody';
import { KOF_SLOT_LABELS } from '../core/kofDuel';
import {
  isArenaBrawlMode,
  isBombTagMode,
  isBounty8Mode,
  isControlPointMode,
  isEightKill,
  isEntertainmentMode,
  isIronRallyMode,
  isIronRoyaleMode,
  isKofDuelMode,
  isLargeMapMode,
  isPveMode,
  isRingTiltMode,
  isRoyalPinballMode,
  isRoyalPoloMode,
} from '../core/matchMode';
import { teamMetaOf } from '../core/teamMeta';
import { heroZh } from '../heroes/heroIds';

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
    if (isRoyalPinballMode(snap.mode)) {
      return snap.royalPinball ? `${snap.royalPinball.grade} 级完赛` : '弹珠结算';
    }
    if (isRingTiltMode(snap.mode)) {
      return snap.ringTilt?.playerRank === 1 ? '挑环夺魁' : '挑环结算';
    }
    if (!isLargeMapMode(snap.mode) && !isBombTagMode(snap.mode)) {
      if (snap.winner === 'red') {
        return snap.practice ? '练习 红方胜' : '红方胜';
      }
      if (snap.winner === 'blue') {
        return snap.practice ? '练习 蓝方胜' : '蓝方胜';
      }
      return snap.practice ? '练习 结束' : '结束';
    }
    if (snap.winner) {
      const tag =
        isBounty8Mode(snap.mode) ||
        isIronRoyaleMode(snap.mode) ||
        isIronRallyMode(snap.mode) ||
        isBombTagMode(snap.mode)
          ? `${teamMetaOf(snap.winner).armyName}夺魁`
          : `${teamMetaOf(snap.winner).armyName}胜`;
      return snap.practice ? `练习 ${tag}` : tag;
    }
    return snap.practice ? '练习 结束' : '结束';
  }
  if (snap.phase === 'overtime' && snap.suddenDeath) {
    return isRoyalPoloMode(snap.mode) ? '黄金入球' : '下次击破';
  }
  if (isIronRoyaleMode(snap.mode) && snap.ironRoyale) {
    const rr = snap.ironRoyale;
    if (rr.stage === 'loot') {
      const sec = Math.max(1, Math.ceil(rr.reviveWindowRemain));
      return `护命 ${String(sec).padStart(2, '0')}s`;
    }
    if (rr.stage === 'shrink') {
      return `缩圈 存${rr.aliveCount}`;
    }
    return `决死 存${rr.aliveCount}`;
  }
  if (isBombTagMode(snap.mode) && snap.bombTag) {
    const bt = snap.bombTag;
    if (bt.roundPhase === 'grace') {
      return `火冠降临 ${bt.graceRemain.toFixed(1)}s`;
    }
    if (bt.playerHoldingBomb) {
      return `🔥 持弹 ${bt.playerFuseRemain.toFixed(1)}s`;
    }
    return `R${bt.round} · ${bt.minFuseRemain.toFixed(1)}s`;
  }
  if (isIronRallyMode(snap.mode) && snap.ironRally?.graceActive) {
    const sec = Math.max(1, Math.ceil(snap.ironRally.graceRemain));
    return `收官 ${String(sec).padStart(2, '0')}s`;
  }
  if (isRoyalPinballMode(snap.mode) && snap.royalPinball?.feverActive) {
    return `✨ FEVER ${snap.royalPinball.feverRemain.toFixed(1)}s`;
  }
  const total = Math.max(0, Math.ceil(snap.timeLeft));
  const m = Math.floor(total / 60);
  const s = total % 60;
  const clock = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  if (isRingTiltMode(snap.mode) && snap.ringTilt?.finaleActive) {
    return `🎉 ${clock}`;
  }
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

  const tugBar = document.createElement('div');
  tugBar.className = 'matchHudTugBar';
  const tugLeftCap = document.createElement('span');
  tugLeftCap.className = 'matchHudTugCap isRedGate';
  tugLeftCap.textContent = '红门';
  const tugTrack = document.createElement('div');
  tugTrack.className = 'matchHudTugTrack';
  const tugFill = document.createElement('div');
  tugFill.className = 'matchHudTugFill';
  const tugCenter = document.createElement('span');
  tugCenter.className = 'matchHudTugCenter';
  const tugPip = document.createElement('span');
  tugPip.className = 'matchHudTugPip';
  tugTrack.append(tugFill, tugCenter, tugPip);
  const tugRightCap = document.createElement('span');
  tugRightCap.className = 'matchHudTugCap isBlueGate';
  tugRightCap.textContent = '蓝门';
  const tugTag = document.createElement('span');
  tugTag.className = 'matchHudTugTag';
  tugBar.append(tugLeftCap, tugTrack, tugRightCap, tugTag);

  const toast = document.createElement('div');
  toast.className = 'matchHudToast';

  const opening = document.createElement('div');
  opening.className = 'openingHud';
  const openingNum = document.createElement('div');
  openingNum.className = 'openingHudNum';
  const openingHint = document.createElement('div');
  openingHint.className = 'openingHudHint';
  opening.append(openingNum, openingHint);

  root.append(cluster, standingsRow, tugBar, toast);
  host.append(root, opening);

  return {
    sync(snap, balls, selfId) {
      root.hidden = snap.mode === 'pveTutorial';
      cluster.hidden = snap.mode === 'pveTutorial';
      const large = isLargeMapMode(snap.mode);
      let redText = '';
      let blueText = '';
      if (isBombTagMode(snap.mode) && snap.bombTag) {
        redText = `存${snap.bombTag.aliveCount}/8`;
        blueText = `甩${snap.bombTag.playerPassCount}锅`;
      } else if (isRoyalPinballMode(snap.mode) && snap.royalPinball) {
        const pb = snap.royalPinball;
        redText = pb.score.toLocaleString();
        blueText = pb.combo > 0 ? `#${pb.playerRank} · ${pb.combo}连` : `#${pb.playerRank}/4 · ${pb.grade}`;
      } else if (isRingTiltMode(snap.mode) && snap.ringTilt) {
        const rt = snap.ringTilt;
        redText = String(rt.playerScore);
        blueText = `#${rt.playerRank}/4`;
      } else if (isIronRallyMode(snap.mode) && snap.ironRally) {
        redText = `#${snap.ironRally.playerRank}`;
        blueText = `${snap.ironRally.playerLap}/${snap.ironRally.totalLaps}圈`;
      } else {
        let redVal: number;
        let blueVal: number;
        if (isPveMode(snap.mode)) {
          redVal = snap.pve ? snap.pve.kills : snap.redKills;
          blueVal = snap.pve ? snap.pve.livesLeft : snap.blueScore;
        } else if (isIronRoyaleMode(snap.mode) && snap.ironRoyale) {
          redVal = snap.redKills;
          blueVal = snap.ironRoyale.aliveCount;
        } else if (large && snap.standings && snap.standings.length > 0) {
          const myEntry = snap.standings.find((s) => s.isPlayerTeam);
          const topRival = snap.standings.find((s) => !s.isPlayerTeam);
          redVal = myEntry ? myEntry.score : snap.redScore;
          blueVal = topRival ? topRival.score : snap.blueScore;
        } else {
          redVal =
            isEightKill(snap.mode) || isArenaBrawlMode(snap.mode) || isKofDuelMode(snap.mode)
              ? snap.redKills
              : isRoyalPoloMode(snap.mode)
                ? (snap.redGoals ?? 0)
                : snap.redScore;
          blueVal =
            isEightKill(snap.mode) || isArenaBrawlMode(snap.mode) || isKofDuelMode(snap.mode)
              ? snap.blueKills
              : isRoyalPoloMode(snap.mode)
                ? (snap.blueGoals ?? 0)
                : snap.blueScore;
        }
        redText = String(redVal);
        blueText = String(blueVal);
      }
      const controlTug = isControlPointMode(snap.mode);
      red.value.textContent = redText;
      blue.value.textContent = blueText;
      clock.textContent = formatClock(snap);
      clock.classList.toggle('isOvertime', snap.phase === 'overtime');
      clock.classList.toggle('isResult', snap.phase === 'result');
      const bombUrgent =
        isBombTagMode(snap.mode) &&
        snap.phase === 'playing' &&
        Boolean(
          snap.bombTag &&
            snap.bombTag.roundPhase === 'ticking' &&
            (snap.bombTag.playerHoldingBomb || snap.bombTag.minFuseRemain <= 2.4),
        );
      clock.classList.toggle('isBombUrgent', bombUrgent);
      cluster.dataset.hold =
        large ||
        isBombTagMode(snap.mode) ||
        isEntertainmentMode(snap.mode) ||
        isEightKill(snap.mode) ||
        isArenaBrawlMode(snap.mode) ||
        isKofDuelMode(snap.mode) ||
        isRoyalPoloMode(snap.mode)
          ? 'none'
          : snap.midpoint;
      cluster.dataset.mode = snap.mode;
      cluster.classList.toggle('isMatchPoint', !!snap.matchPoint);

      if (controlTug && snap.altar) {
        tugBar.classList.add('isOn');
        const prog = Math.max(-1, Math.min(1, snap.altar.progress));
        const pipPct = 50 + prog * 50;
        tugPip.style.left = `${pipPct.toFixed(1)}%`;
        if (prog > 0.005) {
          tugFill.style.left = '50%';
          tugFill.style.width = `${(prog * 50).toFixed(1)}%`;
          tugFill.dataset.lead = 'red';
        } else if (prog < -0.005) {
          tugFill.style.left = `${(50 + prog * 50).toFixed(1)}%`;
          tugFill.style.width = `${(-prog * 50).toFixed(1)}%`;
          tugFill.dataset.lead = 'blue';
        } else {
          tugFill.style.left = '50%';
          tugFill.style.width = '0%';
          tugFill.dataset.lead = 'none';
        }
        const pushState = snap.altar.contested
          ? 'contested'
          : snap.altar.pushing !== 'none'
            ? snap.altar.pushing
            : 'idle';
        tugBar.dataset.push = pushState;
        tugTag.textContent =
          pushState === 'contested'
            ? '僵持'
            : pushState === 'red'
              ? '红推▶'
              : pushState === 'blue'
                ? '◀蓝推'
                : '拔河';
      } else {
        tugBar.classList.remove('isOn');
        delete tugBar.dataset.push;
      }

      if (isKofDuelMode(snap.mode) && snap.kofDuel) {
        standingsRow.classList.add('isOn');
        standingsRow.replaceChildren();
        const kof = snap.kofDuel;
        const makeSidePips = (
          team: 'red' | 'blue',
          lineup: readonly [import('../heroes/heroIds').HeroId, import('../heroes/heroIds').HeroId, import('../heroes/heroIds').HeroId],
          activeIdx: number,
          defeatedCount: number,
        ): void => {
          lineup.forEach((hero, idx) => {
            const defeated = idx < defeatedCount;
            const active = !defeated && idx === activeIdx;
            const chip = document.createElement('span');
            chip.className = [
              'matchHudRankChip',
              'isKofPip',
              team === 'red' ? 'isSelf' : 'isFoe',
              defeated ? 'isDefeated' : active ? 'isActive' : 'isWaiting',
            ].join(' ');
            chip.textContent = `${KOF_SLOT_LABELS[idx]}·${heroZh(hero)}${defeated ? '✕' : active ? '⚔' : ''}`;
            standingsRow.appendChild(chip);
          });
        };
        makeSidePips('red', kof.redLineup, kof.redIndex, kof.redDefeated);
        const vsSep = document.createElement('span');
        vsSep.className = 'matchHudKofVs';
        vsSep.textContent = 'VS';
        standingsRow.appendChild(vsSep);
        makeSidePips('blue', kof.blueLineup, kof.blueIndex, kof.blueDefeated);
      } else if (isRoyalPinballMode(snap.mode) && snap.royalPinball) {
        const pb = snap.royalPinball;
        standingsRow.classList.add('isOn');
        standingsRow.replaceChildren();
        for (const item of pb.riders) {
          const chip = document.createElement('span');
          chip.className = item.isPlayer ? 'matchHudRankChip isSelf' : 'matchHudRankChip';
          const dot = document.createElement('i');
          dot.className = 'matchHudRankDot';
          dot.style.background = teamMetaOf(item.team).css;
          const text = document.createElement('span');
          const name = item.isPlayer ? '我' : teamMetaOf(item.team).short;
          const comboTag = item.isPlayer && item.combo >= 3 ? ` ×${pb.multiplier}` : '';
          text.textContent = `#${item.rank} ${name} ${item.score.toLocaleString()}${comboTag}`;
          chip.append(dot, text);
          standingsRow.appendChild(chip);
        }
        const statusChip = document.createElement('span');
        statusChip.className = pb.feverActive || pb.shrine.active ? 'matchHudRankChip isSelf' : 'matchHudRankChip';
        statusChip.textContent = pb.feverActive
          ? `✨ 双球 ${pb.feverRemain.toFixed(1)}s`
          : pb.shrine.active
            ? `👑 圣箱 ${pb.shrine.hits}/${pb.shrine.hitsNeeded}`
            : `FEVER ${Math.round(pb.feverCharge)}%`;
        standingsRow.appendChild(statusChip);
      } else if (isRingTiltMode(snap.mode) && snap.ringTilt && snap.ringTilt.riders.length > 0) {
        standingsRow.classList.add('isOn');
        standingsRow.replaceChildren();
        for (const item of snap.ringTilt.riders) {
          const chip = document.createElement('span');
          chip.className = item.isPlayer ? 'matchHudRankChip isSelf' : 'matchHudRankChip';
          const dot = document.createElement('i');
          dot.className = 'matchHudRankDot';
          dot.style.background = teamMetaOf(item.team).css;
          const text = document.createElement('span');
          const name = item.isPlayer ? '我' : teamMetaOf(item.team).short;
          const streakTxt = item.isPlayer && item.streak >= 3 ? ` 🔥${item.streak}` : '';
          text.textContent = `#${item.rank} ${name} ${item.score}${streakTxt}`;
          chip.append(dot, text);
          standingsRow.appendChild(chip);
        }
      } else if (isBombTagMode(snap.mode) && snap.bombTag && snap.bombTag.standings.length > 0) {
        standingsRow.classList.add('isOn');
        const btStand = snap.bombTag.standings;
        const top4 = btStand.slice(0, 4);
        const mySt = btStand.find((s) => s.team === 'red');
        const shown =
          mySt && !top4.some((s) => s.team === mySt.team)
            ? [...top4.slice(0, 3), mySt]
            : top4;
        standingsRow.replaceChildren();
        for (const item of shown) {
          const isMe = item.team === 'red';
          const chip = document.createElement('span');
          chip.className = isMe ? 'matchHudRankChip isSelf' : 'matchHudRankChip';
          const dot = document.createElement('i');
          dot.className = 'matchHudRankDot';
          dot.style.background = teamMetaOf(item.team).css;
          const text = document.createElement('span');
          const name = isMe ? '我' : teamMetaOf(item.team).short;
          const badge = item.eliminated
            ? '✕'
            : item.holdingBomb
              ? '🔥'
              : `甩${item.passCount}`;
          text.textContent = `#${item.rank} ${name} ${badge}`;
          chip.append(dot, text);
          standingsRow.appendChild(chip);
        }
      } else if (large && snap.standings && snap.standings.length > 0) {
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
          const name =
            isBounty8Mode(snap.mode) || isIronRoyaleMode(snap.mode) || isIronRallyMode(snap.mode)
              ? item.isPlayerTeam
                ? '我'
                : teamMetaOf(item.team).short
              : teamMetaOf(item.team).short;
          const crown =
            (isBounty8Mode(snap.mode) && item.rank === 1 && item.score >= 135) ||
            (isIronRallyMode(snap.mode) && item.rank === 1)
              ? '👑'
              : '';
          text.textContent = isIronRoyaleMode(snap.mode)
            ? `#${item.rank} ${name} ${item.eliminated ? '✕' : `Lv.${item.perkCount ?? 0}`}`
            : isIronRallyMode(snap.mode)
              ? `#${item.rank} ${crown}${name} ${item.rallyFinished ? '完赛' : `${item.rallyLap ?? 1}圈`}`
              : `#${item.rank} ${crown}${name} ${item.score}`;
          chip.append(dot, text);
          standingsRow.appendChild(chip);
        }
      } else {
        standingsRow.classList.remove('isOn');
        if (standingsRow.childElementCount > 0) {
          standingsRow.replaceChildren();
        }
      }

      const waiting = isBombTagMode(snap.mode)
        ? []
        : balls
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
      const rallyWrongWay = isIronRallyMode(snap.mode) && Boolean(snap.ironRally?.playerWrongWay);
      const bombCarryWarn =
        isBombTagMode(snap.mode) &&
        snap.phase === 'playing' &&
        Boolean(snap.bombTag?.playerHoldingBomb);
      const bombImmuneNotice =
        isBombTagMode(snap.mode) &&
        snap.phase === 'playing' &&
        !bombCarryWarn &&
        (snap.bombTag?.playerPassImmuneRemain ?? 0) > 0.12
          ? `🛡 传弹免疫 ${(snap.bombTag?.playerPassImmuneRemain ?? 0).toFixed(1)}s · 速速拉远`
          : '';
      toast.classList.toggle('isRallyWarn', rallyWrongWay || bombCarryWarn);
      toast.textContent =
        (rallyWrongWay ? '⚠ 逆行！请沿顺时针调转方向' : '') ||
        (bombCarryWarn
          ? `🔥 你正持有火冠（${(snap.bombTag?.playerFuseRemain ?? 0).toFixed(1)}s）！立刻撞人或放技能甩锅！`
          : '') ||
        (snap.kofDuel?.bannerText ? snap.kofDuel.bannerText : '') ||
        tip?.text ||
        bombImmuneNotice ||
        (isRingTiltMode(snap.mode) && (snap.ringTilt?.playerOmniRemain ?? 0) > 0.1
          ? `✨ 圣光导引 ${(snap.ringTilt?.playerOmniRemain ?? 0).toFixed(1)}s · 全向完美挑环！`
          : '') ||
        (isIronRallyMode(snap.mode) && snap.ironRally?.playerDrafting ? '💨 破风尾流加速中' : '') ||
        (waiting.length > 0 ? waiting.join(' · ') : '');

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
        openingHint.textContent = isIronRallyMode(snap.mode)
          ? snap.ironRally?.playerPerfectStartReady
            ? '★ 完美起步就绪！保持朝东冲刺！'
            : '朝东瞄准触发完美起步 · Esc / 点空白跳过'
          : '栏内待命 · Esc / 点空白跳过';
      } else if (selfRespawn) {
        opening.dataset.kind = 'respawn';
        openingNum.textContent = isKofDuelMode(snap.mode)
          ? `下一骑披挂登场 ${formatHudCount(selfRemain)} 秒`
          : isIronRallyMode(snap.mode)
            ? `检查点回档 ${formatHudCount(selfRemain)} 秒`
            : formatRespawnNeed(selfRemain);
        openingHint.textContent = '';
      } else {
        delete opening.dataset.kind;
        openingNum.textContent = '';
        openingHint.textContent = '';
      }
    },
  };
}
