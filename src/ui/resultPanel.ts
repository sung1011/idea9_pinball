import {
  formatStatValue,
  statBarRatio,
  type CombatTableRow,
} from '../core/combatStats';
import {
  CREST_CORES,
  sigilDisplayName,
  type AstrolabeDropBonus,
} from '../core/crestAstrolabe';
import {
  GEAR_RARITY_META,
  GEAR_SLOT_META,
  GEAR_TEMPLATES,
  formatGearSubStat,
  type OwnedGearItem,
  type PendingLootDraft,
} from '../core/knightGear';
import {
  isBombTagMode,
  isBounty8Mode,
  isFourTeamsMode,
  isIronRallyMode,
  isIronRoyaleMode,
  isLargeMapMode,
  isPveMode,
  isRingTiltMode,
  isRoyalPinballMode,
} from '../core/matchMode';
import type { MatchSnapshot } from '../core/matchSession';
import type { MetaMatchSettlement, MetaStore, MountDropBonus } from '../core/metaSave';
import { MOUNT_TIER_META, mountDisplayTitle } from '../core/mountStable';
import { CROWN_CHEST_TARGET, pvpChoiceLabel } from '../core/rankSystem';
import { teamMetaOf } from '../core/teamMeta';
import { heroZh, type HeroId } from '../heroes/heroIds';
import { gearItemSvg, stardustIconSvg, waxSealSvg } from './gearIcons';
import { catalystHerbSvg, oatBundleSvg } from './mountIcons';

export type RallyPersonalRecordSummary = {
  finishSec: number | null;
  bestLapSec: number | null;
  bestFinishSec: number | null;
  bestEverLapSec: number | null;
  isNewFinishRecord: boolean;
  isNewLapRecord: boolean;
};

export type PinballPersonalRecordSummary = {
  bestScore: number;
  dailyBestScore: number;
  isNewBestScore: boolean;
  isNewDailyBest: boolean;
};

export type RingTiltPersonalRecordSummary = {
  bestScore: number;
  wins: number;
  championships: number;
  isNewBestScore: boolean;
};

export type ResultTechInfo = {
  practice?: boolean;
  granted?: boolean;
  amount?: number;
  balance?: number;
  note?: string;
  rank?: MetaMatchSettlement | null;
  lootDraft?: PendingLootDraft | null;
  rallyRecord?: RallyPersonalRecordSummary | null;
  pinballRecord?: PinballPersonalRecordSummary | null;
  ringTiltRecord?: RingTiltPersonalRecordSummary | null;
  mountBonus?: MountDropBonus | null;
  astrolabeBonus?: AstrolabeDropBonus | null;
};

export type ResultPanelOpts = {
  onReturnLobby?: () => void;
  meta?: MetaStore;
  getHero?: () => HeroId;
  onLootChanged?: () => void;
};

export type ResultPanel = {
  sync: (
    snap: MatchSnapshot,
    tech?: ResultTechInfo | null,
    statsRows?: readonly CombatTableRow[],
  ) => void;
};

function formatElapsed(sec: number): string {
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatPreciseSec(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = safe - m * 60;
  return m > 0 ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${s.toFixed(1)}s`;
}

function addScoreRow(
  host: HTMLElement,
  label: string,
  red: number | string,
  blue: number | string,
  strong = false,
): void {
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

  const title = document.createElement('h2');
  title.className = 'resultPanelTitle';
  const reason = document.createElement('p');
  reason.className = 'resultPanelReason';

  const rankBox = document.createElement('div');
  rankBox.className = 'resultRankBox';

  const lootBox = document.createElement('section');
  lootBox.className = 'resultLootBox';
  lootBox.hidden = true;
  lootBox.setAttribute('aria-label', '皇家火漆战利品翻牌');

  const scores = document.createElement('div');
  scores.className = 'resultPanelScores';

  const statsSection = document.createElement('section');
  statsSection.className = 'resultStatsSection';
  statsSection.hidden = true;
  const statsHead = document.createElement('div');
  statsHead.className = 'resultStatsHead';
  statsHead.textContent = '本局数据统计';
  const statsTableWrap = document.createElement('div');
  statsTableWrap.className = 'resultStatsTableWrap';
  const statsTable = document.createElement('table');
  statsTable.className = 'resultStatsTable';
  statsTableWrap.appendChild(statsTable);
  statsSection.append(statsHead, statsTableWrap);

  const elapsed = document.createElement('p');
  elapsed.className = 'resultPanelTime';

  const techLine = document.createElement('p');
  techLine.className = 'resultPanelTech';

  const actions = document.createElement('div');
  actions.className = opts.onReturnLobby ? 'resultPanelActions isDual' : 'resultPanelActions';

  let lastLootKey = '';
  let claimedDraftId = '';
  let claimedItem: OwnedGearItem | null = null;
  let claimedMeta = '';
  let claimedEquipped = false;

  const ensureClaimedBeforeExit = (): void => {
    if (opts.meta?.getState().pendingLootDraft) {
      opts.meta.autoClaimPendingLoot();
      opts.onLootChanged?.();
    }
  };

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
      ensureClaimedBeforeExit();
      opts.onReturnLobby?.();
    });
    actions.appendChild(lobbyBtn);
  }

  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'resultPanelAgain';
  again.textContent = '再来一局';
  actions.appendChild(again);

  card.append(burst, title, reason, rankBox, lootBox, scores, statsSection, elapsed, techLine, actions);
  overlay.appendChild(card);
  host.appendChild(overlay);

  let lastPhase: MatchSnapshot['phase'] | '' = '';

  const hide = (): void => {
    overlay.classList.remove('isOn');
  };

  const restartBurst = (): void => {
    burst.classList.remove('isBurst');
    void burst.offsetWidth;
    burst.classList.add('isBurst');
  };

  const addTextRow = (labelStr: string, valStr: string, strong = false): void => {
    const row = document.createElement('div');
    row.className = strong ? 'resultPanelRow isTextRow isTotal' : 'resultPanelRow isTextRow';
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

  const fill = (snap: MatchSnapshot, tech?: ResultTechInfo | null): void => {
    if (snap.mode === 'pveTutorial') {
      if (lobbyBtn) {
        lobbyBtn.textContent = '进入比武主大厅';
      }
      again.textContent = '再练一遍';
      title.textContent = '新骑授枪礼成！';
      title.classList.add('isWin');
      title.classList.remove('isLose');
      card.classList.add('isWin');
      card.classList.remove('isLose');
      reason.textContent = '已掌握【钩刺】五项战技与快捷键 1–5 + 鼠标瞄准实战心法';

      scores.replaceChildren();
      addTextRow('鼠标控马冲锋', '光标牵引战马 · 枪尖正面破敌', true);
      addTextRow('[1] 钩矛 · [2] 连刺', '越盾生擒拉至枪前 · 近身扇面三连刺');
      addTextRow('[3] 盾冲 · [4] 蓄势', '猛推破盾撞机关 · 急刹蓄弹破重甲');
      addTextRow('[5] 必杀·三步崩枪', '满 100 能量后撤蓄威 · 一枪贯阵');
      addTextRow('键鼠施法配合', '按 1–5 瞄准 · 左键释放 · 右键取消');

      elapsed.textContent = `特训用时 ${formatElapsed(snap.elapsedSec)}`;
      return;
    }
    if (lobbyBtn) {
      lobbyBtn.textContent = '返回大厅';
    }
    if (isPveMode(snap.mode) && snap.pve) {
      const pve = snap.pve;
      const win = snap.winner === 'red' || pve.cleared;
      again.textContent = '再次挑战本章';
      title.textContent = win ? `破阵大捷 · ${pve.grade}级战功` : '闯关惜败';
      title.classList.toggle('isWin', win);
      title.classList.toggle('isLose', !win);
      card.classList.toggle('isWin', win);
      card.classList.toggle('isLose', !win);
      reason.textContent = `${pve.chapterTitle} · ${heroZh(pve.hero)}`;

      scores.replaceChildren();
      addTextRow('战功评级', win ? `${pve.grade} 级` : '未通关', true);
      addTextRow('推进幕次', win ? '3 / 3 幕全破' : `第 ${pve.actIndex} / 3 幕`);
      addTextRow(
        pve.urgent?.resultLabel ?? '紧急军令·截杀传令骑',
        pve.urgent?.completed ? '★ 已达成' : pve.urgent ? '未达成' : '未触发',
      );
      addTextRow('总计斩敌 / 最高连破', `${pve.kills} 斩 / ${pve.maxCombo} 连`);
      addTextRow('剩余复活战旗', `♥ ${pve.livesLeft} / ${pve.maxLives}`);

      elapsed.textContent = `通关用时 ${formatElapsed(snap.elapsedSec)}`;
      return;
    }
    again.textContent = '再来一局';
    if (isRoyalPinballMode(snap.mode) && snap.royalPinball) {
      const pb = snap.royalPinball;
      const rank = pb.playerRank;
      const win = rank <= 2;
      title.textContent =
        rank === 1
          ? `弹珠夺魁 · ${pb.grade} 级!`
          : rank === 2
            ? `次席登榜 · ${pb.grade} 级`
            : `第 ${rank} 名 · ${pb.grade} 级`;
      title.classList.toggle('isWin', win);
      title.classList.toggle('isLose', !win);
      card.classList.toggle('isWin', win);
      card.classList.toggle('isLose', !win);
      reason.textContent = `今日台面「${pb.layoutName}」 · ${pb.score.toLocaleString()} 分`;

      scores.replaceChildren();
      const head = document.createElement('div');
      head.className = 'resultPanelRow isHead';
      const h1 = document.createElement('span');
      h1.textContent = '名次 · 骑士';
      const h2 = document.createElement('span');
      h2.className = 'resultPanelRed';
      h2.textContent = '得分';
      const h3 = document.createElement('span');
      h3.className = 'resultPanelBlue';
      h3.textContent = '连击 / 击破';
      head.append(h1, h2, h3);
      scores.appendChild(head);

      for (const item of pb.riders) {
        const row = document.createElement('div');
        row.className = item.isPlayer ? 'resultPanelRow isTotal isSelfRow' : 'resultPanelRow';
        const nameEl = document.createElement('span');
        nameEl.className = 'resultPanelLabel';
        const dot = document.createElement('i');
        dot.className = 'resultRankTeamDot';
        dot.style.background = teamMetaOf(item.team).css;
        const txt = document.createElement('span');
        txt.textContent = `#${item.rank} ${teamMetaOf(item.team).armyName}${item.isPlayer ? ' (我)' : ''}`;
        nameEl.append(dot, txt);

        const scoreEl = document.createElement('span');
        scoreEl.className = 'resultPanelRed';
        scoreEl.textContent = item.score.toLocaleString();

        const statEl = document.createElement('span');
        statEl.className = 'resultPanelBlue';
        statEl.textContent = `${item.maxCombo}连 · ⚔${item.kills}`;

        row.append(nameEl, scoreEl, statEl);
        scores.appendChild(row);
      }

      const pbRec = tech?.pinballRecord;
      const recWrap = document.createElement('div');
      recWrap.className = 'resultRoyaleBuild resultRallyRecord';
      const recTitle = document.createElement('div');
      recTitle.className = 'resultRoyaleBuildTitle';
      recTitle.textContent = pbRec?.isNewBestScore
        ? '★ 刷新历史弹珠最高分！（已更新金色幽灵车轨迹）'
        : pbRec?.isNewDailyBest
          ? '★ 刷新今日台面最高分！'
          : '本局弹珠与个人纪录';
      const chipRow = document.createElement('div');
      chipRow.className = 'resultRoyaleBuildChips';
      const addBadge = (text: string, highlight = false): void => {
        const chip = document.createElement('span');
        chip.className = highlight
          ? 'resultRoyalePerkChip is-legendary'
          : 'resultRoyalePerkChip is-rare';
        chip.textContent = text;
        chipRow.appendChild(chip);
      };
      addBadge(`FEVER ${pb.feverCount} 次 · 清组 ${pb.bankClears}`, pb.feverCount >= 2);
      addBadge(`圣箱 ${pb.jackpots} · 共振 ${pb.crossLoops}`, pb.jackpots >= 1);
      if (pbRec) {
        addBadge(`历史最高 ${pbRec.bestScore.toLocaleString()} 分`, pbRec.isNewBestScore);
        addBadge(`今日最佳 ${pbRec.dailyBestScore.toLocaleString()} 分`, pbRec.isNewDailyBest);
      }
      recWrap.append(recTitle, chipRow);
      scores.appendChild(recWrap);

      elapsed.textContent = `用时 ${formatElapsed(snap.elapsedSec)}`;
      return;
    }

    if (isRingTiltMode(snap.mode) && snap.ringTilt) {
      const rt = snap.ringTilt;
      const rank = rt.playerRank;
      const win = rank <= 2;
      title.textContent =
        rank === 1 ? '挑环夺魁 · 第 1 名!' : rank === 2 ? '次席登榜 · 获胜!' : `第 ${rank} 名 · 完赛`;
      title.classList.toggle('isWin', win);
      title.classList.toggle('isLose', !win);
      card.classList.toggle('isWin', win);
      card.classList.toggle('isLose', !win);
      reason.textContent = snap.finishReason || `皇家挑金环 · ${rt.playerScore} 分`;

      scores.replaceChildren();
      const head = document.createElement('div');
      head.className = 'resultPanelRow isHead';
      const h1 = document.createElement('span');
      h1.textContent = '名次 · 骑士';
      const h2 = document.createElement('span');
      h2.className = 'resultPanelRed';
      h2.textContent = '积分';
      const h3 = document.createElement('span');
      h3.className = 'resultPanelBlue';
      h3.textContent = '挑环 / 击破';
      head.append(h1, h2, h3);
      scores.appendChild(head);

      for (const item of rt.riders) {
        const row = document.createElement('div');
        row.className = item.isPlayer ? 'resultPanelRow isTotal isSelfRow' : 'resultPanelRow';
        const nameEl = document.createElement('span');
        nameEl.className = 'resultPanelLabel';
        const dot = document.createElement('i');
        dot.className = 'resultRankTeamDot';
        dot.style.background = teamMetaOf(item.team).css;
        const txt = document.createElement('span');
        txt.textContent = `#${item.rank} ${teamMetaOf(item.team).armyName}${item.isPlayer ? ' (我)' : ''}`;
        nameEl.append(dot, txt);

        const scoreEl = document.createElement('span');
        scoreEl.className = 'resultPanelRed';
        scoreEl.textContent = String(item.score);

        const statEl = document.createElement('span');
        statEl.className = 'resultPanelBlue';
        statEl.textContent = `${item.rings}环 · ⚔${item.kills}`;

        row.append(nameEl, scoreEl, statEl);
        scores.appendChild(row);
      }

      const wrap = document.createElement('div');
      wrap.className = 'resultRoyaleBuild';
      const bTitle = document.createElement('div');
      bTitle.className = 'resultRoyaleBuildTitle';
      bTitle.textContent = tech?.ringTiltRecord?.isNewBestScore
        ? '★ 刷新个人挑环最高分！'
        : '本局挑环技巧统计';
      const chipRow = document.createElement('div');
      chipRow.className = 'resultRoyaleBuildChips';
      const addChip = (text: string, cls: string): void => {
        const chip = document.createElement('span');
        chip.className = `resultRoyalePerkChip ${cls}`;
        chip.textContent = text;
        chipRow.appendChild(chip);
      };
      addChip(`心眼完美 ${rt.playerBullseyes} 次`, rt.playerBullseyes >= 4 ? 'is-legendary' : 'is-rare');
      addChip(`侧滑甩枪 ${rt.playerDriftTilts} 次`, rt.playerDriftTilts >= 2 ? 'is-epic' : 'is-rare');
      addChip(`最高 ${rt.playerMaxStreak} 连挑`, rt.playerMaxStreak >= 6 ? 'is-legendary' : 'is-common');
      if (tech?.ringTiltRecord) {
        addChip(`历史最高 ${tech.ringTiltRecord.bestScore} 分`, tech.ringTiltRecord.isNewBestScore ? 'is-legendary' : 'is-common');
      }
      wrap.append(bTitle, chipRow);
      scores.appendChild(wrap);

      elapsed.textContent = `用时 ${formatElapsed(snap.elapsedSec)}`;
      return;
    }

    if (isLargeMapMode(snap.mode) || isBombTagMode(snap.mode)) {
      const standings = snap.standings ?? [];
      const myEntry = standings.find((s) => s.isPlayerTeam);
      const rank = snap.playerRank ?? myEntry?.rank ?? (snap.winner === 'red' ? 1 : 4);
      const isWin = isFourTeamsMode(snap.mode) ? rank === 1 : rank <= 3;
      const isPodium = isFourTeamsMode(snap.mode) ? rank <= 2 : rank <= 4;

      const isRoyale = isIronRoyaleMode(snap.mode);
      const isRally = isIronRallyMode(snap.mode);
      const isBombTag = isBombTagMode(snap.mode);
      if (isFourTeamsMode(snap.mode)) {
        title.textContent = rank === 1 ? '夺魁胜利' : rank === 2 ? '次席完赛' : `第 ${rank} 名`;
      } else if (isBombTag) {
        title.textContent =
          rank === 1 ? '炙弹传劫 · 魁首!' : rank <= 3 ? `第 ${rank} 名 · 登榜胜` : `第 ${rank} 名 · 已引爆`;
      } else if (isRally) {
        title.textContent =
          rank === 1 ? '铁蹄夺魁 · 第 1 名!' : rank <= 3 ? `第 ${rank} 名 · 登榜胜` : `第 ${rank} 名`;
      } else if (isRoyale) {
        title.textContent =
          rank === 1 ? '铁骑夺魁 · 吃鸡!' : rank <= 3 ? `第 ${rank} 名 · 登榜胜` : `第 ${rank} 名 · 已淘汰`;
      } else {
        title.textContent =
          rank === 1 ? '赏金魁首' : rank <= 3 ? `第 ${rank} 名 · 登榜胜` : `第 ${rank} 名`;
      }
      title.classList.toggle('isWin', isWin || isPodium);
      title.classList.toggle('isLose', !isWin && !isPodium);
      card.classList.toggle('isWin', isWin || isPodium);
      card.classList.toggle('isLose', !isWin && !isPodium);

      const winnerLabel = snap.winner
        ? isBounty8Mode(snap.mode) || isRoyale || isRally || isBombTag
          ? `${teamMetaOf(snap.winner).armyName}夺魁`
          : `${teamMetaOf(snap.winner).armyName}胜`
        : '混战结束';
      reason.textContent = snap.finishReason ? `${winnerLabel} · ${snap.finishReason}` : winnerLabel;

      scores.replaceChildren();
      const head = document.createElement('div');
      head.className = 'resultPanelRow isHead';
      const headName = document.createElement('span');
      headName.textContent =
        isBounty8Mode(snap.mode) || isRoyale || isRally || isBombTag ? '名次 · 骑士' : '名次 · 军团';
      const headScore = document.createElement('span');
      headScore.className = 'resultPanelRed';
      headScore.textContent = isBombTag
        ? '甩锅'
        : isRally
          ? '用时·进度'
          : isRoyale
            ? '进化'
            : isBounty8Mode(snap.mode)
              ? '赏金'
              : '积分';
      const headKills = document.createElement('span');
      headKills.className = 'resultPanelBlue';
      headKills.textContent = isBombTag ? '压秒/存活' : '击破';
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

        const btRow = isBombTag
          ? snap.bombTag?.standings.find((s) => s.team === item.team)
          : undefined;
        const scoreEl = document.createElement('span');
        scoreEl.className = 'resultPanelRed';
        scoreEl.textContent = isBombTag
          ? `${btRow?.passCount ?? item.score}次`
          : isRally
            ? item.rallyFinished && item.rallyFinishSec
              ? formatElapsed(item.rallyFinishSec)
              : `第${item.rallyLap ?? 1}圈`
            : isRoyale
              ? `Lv.${item.perkCount ?? 0}`
              : String(item.score);

        const killEl = document.createElement('span');
        killEl.className = 'resultPanelBlue';
        killEl.textContent = isBombTag
          ? btRow && btRow.clutchPassCount > 0
            ? `⚡${btRow.clutchPassCount} · ${Math.round(btRow.survivedSec)}s`
            : `${Math.round(btRow?.survivedSec ?? snap.elapsedSec)}s`
          : String(item.kills);

        row.append(nameEl, scoreEl, killEl);
        scores.appendChild(row);
      }

      if (isRoyale && snap.ironRoyale && snap.ironRoyale.playerPerks.length > 0) {
        const buildWrap = document.createElement('div');
        buildWrap.className = 'resultRoyaleBuild';
        const buildTitle = document.createElement('div');
        buildTitle.className = 'resultRoyaleBuildTitle';
        buildTitle.textContent = `本局进化构筑（${snap.ironRoyale.playerPerks.length}/${snap.ironRoyale.playerMaxSlots}）`;
        const chipRow = document.createElement('div');
        chipRow.className = 'resultRoyaleBuildChips';
        for (const p of snap.ironRoyale.playerPerks) {
          const chip = document.createElement('span');
          chip.className = `resultRoyalePerkChip is-${p.rarity}`;
          chip.title = p.desc;
          chip.textContent = `${p.name} · ${p.rarityLabel}`;
          chipRow.appendChild(chip);
        }
        buildWrap.append(buildTitle, chipRow);
        scores.appendChild(buildWrap);
      }

      if (isRally && (tech?.rallyRecord || snap.ironRally)) {
        const rec = tech?.rallyRecord;
        const curBestLap = rec?.bestLapSec ?? snap.ironRally?.playerBestLapSec ?? null;
        const curFinish = rec?.finishSec ?? snap.ironRally?.playerFinishSec ?? null;
        const pbFinish = rec?.bestFinishSec ?? null;
        const pbLap = rec?.bestEverLapSec ?? null;
        const recWrap = document.createElement('div');
        recWrap.className = 'resultRoyaleBuild resultRallyRecord';
        const recTitle = document.createElement('div');
        recTitle.className = 'resultRoyaleBuildTitle';
        recTitle.textContent =
          rec?.isNewFinishRecord || rec?.isNewLapRecord
            ? '★ 刷新个人赛道纪录！（已保存最佳幽灵车轨迹）'
            : '赛道个人计时纪录';
        const chipRow = document.createElement('div');
        chipRow.className = 'resultRoyaleBuildChips';
        const addBadge = (text: string, highlight = false): void => {
          const chip = document.createElement('span');
          chip.className = highlight
            ? 'resultRoyalePerkChip is-legendary'
            : 'resultRoyalePerkChip is-rare';
          chip.textContent = text;
          chipRow.appendChild(chip);
        };
        if (curFinish !== null) {
          addBadge(
            `本局完赛 ${formatPreciseSec(curFinish)}${rec?.isNewFinishRecord ? ' ★新纪录' : ''}`,
            Boolean(rec?.isNewFinishRecord),
          );
        }
        if (curBestLap !== null) {
          addBadge(
            `本局最快单圈 ${formatPreciseSec(curBestLap)}${rec?.isNewLapRecord ? ' ★新纪录' : ''}`,
            Boolean(rec?.isNewLapRecord),
          );
        }
        if (pbFinish !== null) {
          addBadge(`历史最佳 3 圈 ${formatPreciseSec(pbFinish)}`, false);
        }
        if (pbLap !== null) {
          addBadge(`历史最快单圈 ${formatPreciseSec(pbLap)}`, false);
        }
        if (chipRow.childElementCount > 0) {
          recWrap.append(recTitle, chipRow);
          scores.appendChild(recWrap);
        }
      }

      if (isBombTag && snap.bombTag) {
        const bt = snap.bombTag;
        const wrap = document.createElement('div');
        wrap.className = 'resultRoyaleBuild';
        const bTitle = document.createElement('div');
        bTitle.className = 'resultRoyaleBuildTitle';
        bTitle.textContent = '炙弹传劫 · 个人甩锅战绩';
        const chipRow = document.createElement('div');
        chipRow.className = 'resultRoyaleBuildChips';
        const addChip = (text: string, cls: string): void => {
          const chip = document.createElement('span');
          chip.className = `resultRoyalePerkChip ${cls}`;
          chip.textContent = text;
          chipRow.appendChild(chip);
        };
        addChip(`甩锅传弹 ${bt.playerPassCount} 次`, bt.playerPassCount >= 3 ? 'is-legendary' : 'is-rare');
        if (bt.playerClutchCount > 0) {
          addChip(`⚡ 惊险压秒甩锅 ${bt.playerClutchCount} 次`, 'is-legendary');
        }
        addChip(`第 ${bt.round} 轮 · 最终 #${bt.playerRank}`, bt.playerRank <= 3 ? 'is-epic' : 'is-common');
        wrap.append(bTitle, chipRow);
        scores.appendChild(wrap);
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
    if (snap.mode === 'kofDuel') {
      addScoreRow(scores, '连破骑数', `${snap.redKills} / 3`, `${snap.blueKills} / 3`, true);
      if (snap.kofDuel) {
        addScoreRow(
          scores,
          '三骑阵容',
          snap.kofDuel.redLineup.map((h) => heroZh(h)).join('·'),
          snap.kofDuel.blueLineup.map((h) => heroZh(h)).join('·'),
        );
      }
    } else if (snap.mode === 'eightKill' || snap.mode === 'arenaBrawl') {
      addScoreRow(scores, '击杀', snap.redKills, snap.blueKills, true);
    } else if (snap.mode === 'royalPolo') {
      addScoreRow(scores, '进球', snap.redGoals ?? 0, snap.blueGoals ?? 0, true);
      addScoreRow(scores, '击杀', snap.redKills, snap.blueKills);
    } else {
      addScoreRow(scores, '推进进度', `${snap.redScore}%`, `${snap.blueScore}%`, true);
      addScoreRow(scores, '击杀', snap.redKills, snap.blueKills);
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
    const nonCombatCasual = rank.note.includes('休闲模式');
    cupFlow.textContent = rank.practice
      ? `练习不计杯（${rank.trophy.after}杯）`
      : nonCombatCasual
        ? `休闲模式 · 不扣荣耀杯（${rank.trophy.after}杯）`
        : `${rank.trophy.before} → ${rank.trophy.after} 杯`;

    const deltaPill = document.createElement('span');
    deltaPill.className =
      rank.trophy.delta > 0
        ? 'resultRankDelta isUp'
        : rank.trophy.delta < 0
          ? 'resultRankDelta isDown'
          : 'resultRankDelta isFlat';
    deltaPill.textContent = rank.practice ? '练习' : nonCombatCasual ? '免扣杯' : `${sign} 杯`;

    mainRow.append(arenaBadge, cupFlow, deltaPill);
    rankBox.appendChild(mainRow);

    if (rank.trophy.promoted) {
      const promo = document.createElement('p');
      promo.className = 'resultRankPromo';
      promo.textContent = `晋级新比武场：${rank.trophy.arenaAfter.name}！`;
      rankBox.appendChild(promo);
    }

    const subNotes: string[] = [];
    if (rank.grantedChest) {
      const mins = Math.max(1, Math.round(rank.grantedChest.durationSec / 60));
      subNotes.push(
        `★ 胜场宝箱：获得「${rank.grantedChest.chestName}」（解锁需 ${mins} 分钟 · 开启可得 ${rank.grantedChest.goldReward} 金币）`,
      );
    } else if (rank.chestSlotsFull) {
      subNotes.push('胜场宝箱位已满 (4/4)，请回大厅解锁开启');
    }
    if (rank.newlyUnlockedPve && rank.newlyUnlockedPvpChoice) {
      subNotes.push(`★ 已开启「英雄战役」与新对战模式：${pvpChoiceLabel(rank.newlyUnlockedPvpChoice)}`);
    } else if (rank.newlyUnlockedPve) {
      subNotes.push('★ 已开启「英雄战役」');
    } else if (rank.newlyUnlockedPvpChoice) {
      subNotes.push(`★ 已解锁新对战模式：${pvpChoiceLabel(rank.newlyUnlockedPvpChoice)}`);
    }
    if ((rank.outcome === 'loss' || rank.outcome === 'draw') && rank.trophy.delta > 0 && !rank.practice) {
      subNotes.push(`低段位历练奖励 +${rank.trophy.delta} 杯`);
    }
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
          ? `皇冠宝箱已满 (${rank.crownProgress}/${CROWN_CHEST_TARGET}) · 返回大厅自动开箱直领大量金币！`
          : `皇冠宝箱 ${rank.crownProgress}/${CROWN_CHEST_TARGET}${rank.crownEarned > 0 ? ' (+1)' : ''}`,
      );
    }
    if (rank.newlyClaimable > 0) {
      subNotes.push(`荣耀大道新增 ${rank.newlyClaimable} 项节点可用金币解锁`);
    }
    if (subNotes.length > 0) {
      const sub = document.createElement('p');
      sub.className = 'resultRankSub';
      sub.textContent = subNotes.join(' · ');
      rankBox.appendChild(sub);
    }
    return true;
  };

  const fillStatsTable = (
    snap: MatchSnapshot,
    rows: readonly CombatTableRow[] | undefined,
  ): void => {
    statsTable.replaceChildren();
    if (!rows || rows.length === 0 || snap.mode === 'pveTutorial') {
      statsSection.hidden = true;
      return;
    }
    statsSection.hidden = false;
    const pveOn = isPveMode(snap.mode);
    const maxDmg = rows.reduce((m, r) => Math.max(m, r.damage), 0);
    const maxTaken = rows.reduce((m, r) => Math.max(m, r.damageTaken), 0);

    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    const headers = [
      { text: '骑士', cls: 'isRiderCol' },
      { text: pveOn ? '斩敌/阵亡' : '击破/阵亡', cls: 'isNumCol' },
      { text: '输出', cls: 'isNumCol' },
      { text: '承伤', cls: 'isNumCol' },
      { text: '治疗', cls: 'isNumCol' },
    ] as const;
    for (const h of headers) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.className = h.cls;
      th.textContent = h.text;
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);

    const tbody = document.createElement('tbody');
    for (const row of rows) {
      const tr = document.createElement('tr');
      tr.className = row.isMe ? 'resultStatsRow isMe' : 'resultStatsRow';
      tr.dataset.unitId = String(row.unitId);
      tr.dataset.team = row.team ?? '';

      const tdRider = document.createElement('td');
      tdRider.className = 'resultStatsRiderCell';
      const dot = document.createElement('i');
      dot.className = 'resultRankTeamDot';
      dot.style.background = teamMetaOf(row.team ?? 'red').css;
      const heroName = heroZh(row.hero);
      const nameSpan = document.createElement('span');
      nameSpan.className = 'resultStatsRiderName';
      nameSpan.textContent =
        row.label.includes(heroName) ? row.label : `${row.label}·${heroName}`;
      tdRider.append(dot, nameSpan);
      if (row.isMe) {
        const meBadge = document.createElement('span');
        meBadge.className = 'resultStatsBadge isMeBadge';
        meBadge.textContent = '我';
        tdRider.appendChild(meBadge);
      }
      if (row.isMvp) {
        const mvpBadge = document.createElement('span');
        mvpBadge.className = 'resultStatsBadge isMvpBadge';
        mvpBadge.textContent = 'MVP';
        tdRider.appendChild(mvpBadge);
      }

      const tdKd = document.createElement('td');
      tdKd.className = 'resultStatsNumCell isKd';
      const killsShown = pveOn ? Math.max(row.kills, snap.pve?.kills ?? 0) : row.kills;
      const deathsShown = pveOn
        ? Math.max(row.deaths, snap.pve ? snap.pve.maxLives - snap.pve.livesLeft : 0)
        : row.deaths;
      tdKd.textContent = `${killsShown} / ${deathsShown}`;

      const makeBarNumCell = (val: number, maxVal: number, tone: 'dmg' | 'taken'): HTMLTableCellElement => {
        const td = document.createElement('td');
        td.className = `resultStatsNumCell is-${tone}`;
        const num = document.createElement('span');
        num.className = 'resultStatsNumText';
        num.textContent = formatStatValue(val);
        const barTrack = document.createElement('span');
        barTrack.className = 'resultStatsMiniTrack';
        const barFill = document.createElement('span');
        barFill.className = `resultStatsMiniFill is-${tone}`;
        barFill.style.width = `${(statBarRatio(val, maxVal) * 100).toFixed(1)}%`;
        barTrack.appendChild(barFill);
        td.append(num, barTrack);
        return td;
      };

      const tdDmg = makeBarNumCell(row.damage, maxDmg, 'dmg');
      const tdTaken = makeBarNumCell(row.damageTaken, maxTaken, 'taken');

      const tdHeal = document.createElement('td');
      tdHeal.className = 'resultStatsNumCell isHeal';
      tdHeal.textContent = formatStatValue(row.heal);

      tr.append(tdRider, tdKd, tdDmg, tdTaken, tdHeal);
      tbody.appendChild(tr);
    }

    statsTable.append(thead, tbody);
  };

  const fillTech = (snap: MatchSnapshot, tech: ResultTechInfo | null | undefined): void => {
    if (isPveMode(snap.mode)) {
      rankBox.replaceChildren();
      rankBox.classList.remove('isOn');
      if (snap.winner === 'red' || snap.pve?.cleared) {
        techLine.textContent = tech?.note || '破关战绩已记入英雄战役卷宗（已解锁本章骑士 · 王冠宝箱进度 +1）';
      } else {
        techLine.textContent = '战役试炼不扣除排位荣耀杯';
      }
      return;
    }
    const hasRank = fillRank(tech?.rank);
    if (hasRank) {
      techLine.textContent = '';
      return;
    }
    if (snap.practice || tech?.practice) {
      techLine.textContent = '练习对局不计排位荣耀杯';
      return;
    }
    techLine.textContent = tech?.note ?? '';
  };

  const fillLoot = (snap: MatchSnapshot, tech: ResultTechInfo | null | undefined): void => {
    if (snap.mode === 'pveTutorial' || snap.practice || tech?.practice || !opts.meta) {
      if (!lootBox.hidden) {
        lootBox.hidden = true;
        lootBox.replaceChildren();
        lastLootKey = '';
      }
      return;
    }
    const metaStore = opts.meta;
    const liveDraft = metaStore.getState().pendingLootDraft;
    const sourceDraft = liveDraft ?? tech?.rank?.lootDraft ?? tech?.lootDraft ?? null;
    const matchDraft =
      sourceDraft && (!snap.matchId || !sourceDraft.matchId || sourceDraft.matchId === snap.matchId)
        ? sourceDraft
        : null;

    const showClaimed = Boolean(!liveDraft && claimedItem && (!matchDraft || claimedDraftId === matchDraft.id));
    if (!liveDraft && !showClaimed) {
      if (!lootBox.hidden) {
        lootBox.hidden = true;
        lootBox.replaceChildren();
        lastLootKey = '';
      }
      return;
    }

    const activeHero = opts.getHero?.() ?? 'hook';
    const renderKey = liveDraft
      ? `draft:${liveDraft.id}:${liveDraft.revealed ? 1 : 0}:${activeHero}`
      : `claimed:${claimedDraftId}:${claimedItem?.uid ?? ''}:${claimedEquipped ? 1 : 0}:${activeHero}`;
    if (renderKey === lastLootKey) {
      return;
    }
    lastLootKey = renderKey;
    lootBox.hidden = false;
    lootBox.replaceChildren();

    if (showClaimed && claimedItem) {
      const item = claimedItem;
      const tpl = GEAR_TEMPLATES[item.templateId];
      const rm = GEAR_RARITY_META[item.rarity];
      const sm = GEAR_SLOT_META[item.slot];
      const head = document.createElement('div');
      head.className = 'resultLootHead';
      const titleEl = document.createElement('strong');
      titleEl.className = 'resultLootTitle';
      titleEl.textContent = '★ 战利品已收编入铁匠铺';
      const bonusEl = document.createElement('span');
      bonusEl.className = 'resultLootBonus';
      bonusEl.textContent = claimedMeta;
      head.append(titleEl, bonusEl);

      const claimedRow = document.createElement('div');
      claimedRow.className = `resultLootClaimedCard isRarity-${item.rarity}`;
      claimedRow.dataset.lootClaimedUid = item.uid;
      const iconBox = document.createElement('span');
      iconBox.className = 'resultLootClaimedIcon';
      iconBox.innerHTML = gearItemSvg(item.templateId, item.rarity, 34);
      const info = document.createElement('div');
      info.className = 'resultLootClaimedInfo';
      const nameRow = document.createElement('div');
      nameRow.className = 'resultLootCardNameRow';
      const rTag = document.createElement('span');
      rTag.className = `gearRarityBadge isRarity-${item.rarity}`;
      rTag.textContent = rm.label;
      const nameStrong = document.createElement('strong');
      nameStrong.textContent = `${tpl.name} · ${sm.label}`;
      nameRow.append(rTag, nameStrong);
      const desc = document.createElement('p');
      desc.className = 'resultLootCardDesc';
      desc.textContent = tpl.describe(item.rarity);
      info.append(nameRow, desc);
      if (item.subStats.length > 0) {
        const subRow = document.createElement('div');
        subRow.className = 'resultLootSubRow';
        for (const s of item.subStats) {
          const sp = document.createElement('span');
          sp.className = 'resultLootSubTag';
          sp.textContent = formatGearSubStat(s);
          subRow.appendChild(sp);
        }
        info.appendChild(subRow);
      }

      const eqBtn = document.createElement('button');
      eqBtn.type = 'button';
      eqBtn.className = claimedEquipped ? 'resultLootEquipBtn isDone' : 'resultLootEquipBtn';
      eqBtn.dataset.lootAction = 'equip-claimed';
      eqBtn.disabled = claimedEquipped;
      eqBtn.textContent = claimedEquipped ? `已装备·${heroZh(activeHero)}` : `立即装备给${heroZh(activeHero)}`;
      eqBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const res = metaStore.equipGear(activeHero, item.uid);
        if (res.ok) {
          claimedEquipped = true;
          lastLootKey = '';
          opts.onLootChanged?.();
          fillLoot(snap, tech);
        }
      });

      claimedRow.append(iconBox, info, eqBtn);
      lootBox.append(head, claimedRow);
      appendBonusBars(lootBox, tech);
      return;
    }

    if (!liveDraft) {
      return;
    }

    const head = document.createElement('div');
    head.className = 'resultLootHead';
    const titleEl = document.createElement('strong');
    titleEl.className = 'resultLootTitle';
    titleEl.textContent = liveDraft.headline;
    const bonusEl = document.createElement('span');
    bonusEl.className = 'resultLootBonus';
    bonusEl.textContent = `+${liveDraft.bonusGold} 金币 · +${liveDraft.bonusWax} 火漆`;
    head.append(titleEl, bonusEl);

    const sub = document.createElement('p');
    sub.className = 'resultLootSub';
    sub.textContent = liveDraft.subtitle;

    const grid = document.createElement('div');
    grid.className = `resultLootCards isCount-${liveDraft.candidates.length}`;

    for (let i = 0; i < liveDraft.candidates.length; i += 1) {
      const cand = liveDraft.candidates[i]!;
      const tpl = GEAR_TEMPLATES[cand.templateId];
      const rm = GEAR_RARITY_META[cand.rarity];
      const sm = GEAR_SLOT_META[cand.slot];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.lootCardIndex = String(i);
      btn.dataset.lootUid = cand.uid;
      btn.dataset.lootRevealed = liveDraft.revealed ? '1' : '0';

      if (!liveDraft.revealed) {
        btn.className = 'resultLootCard isSealed';
        const seal = document.createElement('span');
        seal.className = 'resultLootWaxSeal';
        seal.innerHTML = waxSealSvg(34);
        const cap = document.createElement('strong');
        cap.className = 'resultLootSealLabel';
        cap.textContent = liveDraft.pickCount === 1 ? '启封战利品' : `皇家火漆 #${i + 1}`;
        const hint = document.createElement('span');
        hint.className = 'resultLootSealHint';
        hint.textContent = '点击翻牌';
        btn.append(seal, cap, hint);
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          metaStore.revealPendingLoot();
          lastLootKey = '';
          opts.onLootChanged?.();
          fillLoot(snap, tech);
        });
      } else {
        btn.className = `resultLootCard isOpen isRarity-${cand.rarity}`;
        const topRow = document.createElement('div');
        topRow.className = 'resultLootCardTop';
        const rTag = document.createElement('span');
        rTag.className = `gearRarityBadge isRarity-${cand.rarity}`;
        rTag.textContent = rm.label;
        const slotTag = document.createElement('span');
        slotTag.className = 'resultLootSlotTag';
        slotTag.textContent = sm.label;
        topRow.append(rTag, slotTag);

        const iconWrap = document.createElement('span');
        iconWrap.className = 'resultLootCardIcon';
        iconWrap.innerHTML = gearItemSvg(cand.templateId, cand.rarity, 34);

        const nameEl = document.createElement('strong');
        nameEl.className = 'resultLootCardName';
        nameEl.textContent = tpl.name;

        const descEl = document.createElement('span');
        descEl.className = 'resultLootCardDesc';
        descEl.textContent = tpl.describe(cand.rarity);

        btn.append(topRow, iconWrap, nameEl, descEl);

        if (cand.subStats.length > 0) {
          const subRow = document.createElement('div');
          subRow.className = 'resultLootSubRow';
          for (const s of cand.subStats) {
            const sp = document.createElement('span');
            sp.className = 'resultLootSubTag';
            sp.textContent = formatGearSubStat(s);
            subRow.appendChild(sp);
          }
          btn.appendChild(subRow);
        }

        const pickCta = document.createElement('span');
        pickCta.className = 'resultLootPickCta';
        pickCta.textContent = liveDraft.pickCount === 1 ? '收下此战具' : '选择此件';
        btn.appendChild(pickCta);

        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const res = metaStore.claimPendingLoot(cand.uid);
          if (res.ok && res.item) {
            claimedDraftId = liveDraft.id;
            claimedItem = res.item;
            claimedMeta = `+${res.goldGranted} 金币 · +${res.waxGranted} 火漆`;
            claimedEquipped = false;
            lastLootKey = '';
            opts.onLootChanged?.();
            fillLoot(snap, tech);
          }
        });
      }
      grid.appendChild(btn);
    }

    lootBox.append(head, sub, grid);
    appendBonusBars(lootBox, tech);
  };

  function appendBonusBars(hostBox: HTMLElement, tech: ResultTechInfo | null | undefined): void {
    const mountBonus = tech?.mountBonus ?? tech?.rank?.mountBonus ?? null;
    if (mountBonus && (mountBonus.oats > 0 || mountBonus.catalysts > 0 || mountBonus.mount)) {
      const mBar = document.createElement('div');
      mBar.className = 'resultMountBonusBar';
      mBar.dataset.resultMountBonus = '1';
      const cap = document.createElement('span');
      cap.className = 'resultMountBonusCap';
      cap.textContent = '皇家马厩附赠';
      mBar.appendChild(cap);
      if (mountBonus.oats > 0) {
        const oatSpan = document.createElement('span');
        oatSpan.className = 'resultMountBonusPill isOat';
        oatSpan.innerHTML = `${oatBundleSvg(14)}<span>燕麦 +${mountBonus.oats}</span>`;
        mBar.appendChild(oatSpan);
      }
      if (mountBonus.catalysts > 0) {
        const catSpan = document.createElement('span');
        catSpan.className = 'resultMountBonusPill isCat';
        catSpan.innerHTML = `${catalystHerbSvg(14)}<span>灵犀草 +${mountBonus.catalysts}</span>`;
        mBar.appendChild(catSpan);
      }
      if (mountBonus.mount) {
        const m = mountBonus.mount;
        const foalSpan = document.createElement('span');
        foalSpan.className = `resultMountBonusPill isFoal isTier-${m.tier}`;
        foalSpan.textContent = `喜获 [${MOUNT_TIER_META[m.tier].short}]${mountDisplayTitle(m)}`;
        mBar.appendChild(foalSpan);
      }
      hostBox.appendChild(mBar);
    }
    const astroBonus = tech?.astrolabeBonus ?? tech?.rank?.astrolabeBonus ?? null;
    if (astroBonus && (astroBonus.stardust > 0 || astroBonus.sigil || astroBonus.unlockedCore)) {
      const aBar = document.createElement('div');
      aBar.className = 'resultAstrolabeBonusBar';
      aBar.dataset.resultAstrolabeBonus = '1';
      const cap = document.createElement('span');
      cap.className = 'resultAstrolabeBonusCap';
      cap.textContent = '圣印星盘附赠';
      aBar.appendChild(cap);
      if (astroBonus.stardust > 0) {
        const sdSpan = document.createElement('span');
        sdSpan.className = 'resultAstrolabeBonusPill isDust';
        sdSpan.innerHTML = `${stardustIconSvg(14)}<span>星尘 +${astroBonus.stardust}</span>`;
        aBar.appendChild(sdSpan);
      }
      if (astroBonus.sigil) {
        const sigSpan = document.createElement('span');
        sigSpan.className = 'resultAstrolabeBonusPill isSigil';
        sigSpan.textContent = `印石「${sigilDisplayName(astroBonus.sigil)}」`;
        aBar.appendChild(sigSpan);
      }
      if (astroBonus.unlockedCore) {
        const coreSpan = document.createElement('span');
        coreSpan.className = 'resultAstrolabeBonusPill isCore';
        coreSpan.textContent = `解锁圣徽核「${CREST_CORES[astroBonus.unlockedCore].name}」`;
        aBar.appendChild(coreSpan);
      }
      hostBox.appendChild(aBar);
    }
  }

  again.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    ensureClaimedBeforeExit();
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
    sync(snap, tech, statsRows) {
      if (snap.phase !== 'result') {
        lastPhase = snap.phase;
        lastLootKey = '';
        claimedDraftId = '';
        claimedItem = null;
        claimedMeta = '';
        claimedEquipped = false;
        hide();
        return;
      }
      if (lastPhase !== 'result') {
        lastLootKey = '';
        claimedDraftId = '';
        claimedItem = null;
        claimedMeta = '';
        claimedEquipped = false;
      }
      lastPhase = 'result';
      const justOpened = !overlay.classList.contains('isOn');
      fill(snap, tech);
      fillStatsTable(snap, statsRows);
      fillTech(snap, tech);
      fillLoot(snap, tech);
      overlay.classList.add('isOn');
      if (justOpened) {
        restartBurst();
      }
    },
  };
}
