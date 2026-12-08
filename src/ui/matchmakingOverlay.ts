import { heroZh, type HeroId } from '../heroes/heroIds';
import { heroAvatarUrl } from '../heroes/heroAvatars';
import { MATCH_MODE_IDS, MATCH_MODE_LABEL, type MatchModeId } from '../core/matchMode';
import { pickMatchRosterKits } from '../core/matchSession';
import {
  arenaForTrophies,
  generateMatchCardRoster,
  type LobbyModeChoice,
  type MatchCardParticipant,
} from '../core/rankSystem';

export type MatchPlan = {
  mode: MatchModeId;
  allyHero: HeroId;
  blue1Hero: HeroId;
  blue2Hero: HeroId;
  roster: MatchCardParticipant[];
};

export type MatchmakingOverlay = {
  start: (opts: StartMatchmakingOpts) => void;
  cancel: () => void;
  isActive: () => boolean;
  dispose: () => void;
};

export type StartMatchmakingOpts = {
  modeChoice: LobbyModeChoice;
  playerHero: HeroId;
  playerTrophies: number;
  playerTitle: string;
  onReady: (plan: MatchPlan) => void;
  onCancel?: () => void;
  /** 可选自定义等待毫秒（单测用），默认队列 1150ms + 对战卡 1550ms。 */
  queueMs?: number;
  versusMs?: number;
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function makePortrait(hero: HeroId, team: 'red' | 'blue'): HTMLImageElement {
  const img = document.createElement('img');
  img.className = `mmCardAvatar is-${team}`;
  img.alt = heroZh(hero);
  img.draggable = false;
  img.decoding = 'async';
  img.onerror = () => {
    img.hidden = true;
  };
  img.src = heroAvatarUrl(hero);
  return img;
}

function resolveMode(choice: LobbyModeChoice): MatchModeId {
  if (choice !== 'random') {
    return choice;
  }
  const idx = Math.floor(Math.random() * MATCH_MODE_IDS.length);
  return MATCH_MODE_IDS[idx] ?? 'eightKill';
}

const MODE_GOAL_TAG: Record<MatchModeId, string> = {
  eightKill: '先到 8 杀获胜',
  controlPoint: '领地积分先到 100',
  royalPolo: '战球先入 3 球获胜',
};

/** 匹配队列 + 2v2 战书对战卡浮层：先寻敌 1/4→4/4（可取消），随后展示双方阵容后入场。 */
export function createMatchmakingOverlay(host: HTMLElement): MatchmakingOverlay {
  let active = false;
  let timers: number[] = [];
  let cancelCb: (() => void) | null = null;
  let readyPlan: MatchPlan | null = null;
  let readyCb: ((plan: MatchPlan) => void) | null = null;
  let stage: 'idle' | 'queue' | 'versus' = 'idle';

  const overlay = el('div', 'mmOverlay');
  overlay.setAttribute('data-touch-control', '');
  const card = el('section', 'mmPanel');
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  overlay.appendChild(card);
  host.appendChild(overlay);

  const clearTimers = (): void => {
    for (const id of timers) {
      window.clearTimeout(id);
    }
    timers = [];
  };

  const finishToBattle = (): void => {
    if (!active || !readyPlan || !readyCb) {
      return;
    }
    const plan = readyPlan;
    const cb = readyCb;
    clearTimers();
    active = false;
    stage = 'idle';
    readyPlan = null;
    readyCb = null;
    cancelCb = null;
    overlay.classList.remove('isOn');
    overlay.dataset.mmStage = 'idle';
    cb(plan);
  };

  const cancel = (): void => {
    if (!active) {
      return;
    }
    const cb = cancelCb;
    clearTimers();
    active = false;
    stage = 'idle';
    readyPlan = null;
    readyCb = null;
    cancelCb = null;
    overlay.classList.remove('isOn');
    overlay.dataset.mmStage = 'idle';
    cb?.();
  };

  const renderQueue = (arenaName: string, cups: number, modeLabel: string, count: number): void => {
    stage = 'queue';
    overlay.dataset.mmStage = 'queue';
    card.className = 'mmPanel isQueue';
    card.replaceChildren();

    const seal = el('div', 'mmSeal', '⚔');
    const title = el('h2', 'mmTitle', '正在匹配旗鼓相当的骑士...');
    const sub = el('p', 'mmSub', `${arenaName} · ${cups} 荣耀杯 · ${modeLabel}`);

    const slots = el('div', 'mmSlotRow');
    for (let i = 1; i <= 4; i += 1) {
      const pip = el('span', i <= count ? 'mmSlotPip isFilled' : 'mmSlotPip', i <= count ? '✓' : String(i));
      slots.appendChild(pip);
    }
    const counter = el('p', 'mmCounter', `已就绪 ${count} / 4`);

    const cancelBtn = el('button', 'mmCancelBtn', '取消匹配');
    cancelBtn.type = 'button';
    cancelBtn.dataset.mmAction = 'cancel';
    cancelBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      cancel();
    });

    card.append(seal, title, sub, slots, counter, cancelBtn);
  };

  const makeTeamRow = (p: MatchCardParticipant): HTMLElement => {
    const row = el('div', p.isPlayer ? 'mmKnightRow isSelf' : 'mmKnightRow');
    const portrait = makePortrait(p.hero, p.team);
    const info = el('div', 'mmKnightInfo');
    info.append(
      el('strong', 'mmKnightName', p.name),
      el('span', 'mmKnightMeta', `${p.title} · ${heroZh(p.hero)} · ${p.trophies}杯`),
    );
    row.append(portrait, info);
    return row;
  };

  const renderVersus = (plan: MatchPlan, arenaName: string): void => {
    stage = 'versus';
    overlay.dataset.mmStage = 'versus';
    card.className = 'mmPanel isVersus';
    card.replaceChildren();

    const header = el('div', 'mmVersusHead');
    header.append(
      el('span', 'mmVersusArena', arenaName),
      el('strong', 'mmVersusMode', `${MATCH_MODE_LABEL[plan.mode]} · ${MODE_GOAL_TAG[plan.mode]}`),
    );

    const grid = el('div', 'mmVersusGrid');
    const redCol = el('div', 'mmTeamCol isRed');
    redCol.appendChild(el('div', 'mmTeamBadge isRed', '红方阵营'));
    for (const p of plan.roster.filter((item) => item.team === 'red')) {
      redCol.appendChild(makeTeamRow(p));
    }

    const vsMid = el('div', 'mmVsBadge', 'VS');

    const blueCol = el('div', 'mmTeamCol isBlue');
    blueCol.appendChild(el('div', 'mmTeamBadge isBlue', '蓝方阵营'));
    for (const p of plan.roster.filter((item) => item.team === 'blue')) {
      blueCol.appendChild(makeTeamRow(p));
    }

    grid.append(redCol, vsMid, blueCol);
    const hint = el('p', 'mmVersusHint', '马厩即将开闸 · 点击任意处立刻进场');
    card.append(header, grid, hint);
  };

  card.addEventListener('click', (ev) => {
    if (stage === 'versus' && !(ev.target instanceof HTMLButtonElement)) {
      finishToBattle();
    }
  });

  return {
    start(opts) {
      clearTimers();
      active = true;
      cancelCb = opts.onCancel ?? null;
      readyCb = opts.onReady;

      const mode = resolveMode(opts.modeChoice);
      const kits = pickMatchRosterKits(opts.playerHero);
      const roster = generateMatchCardRoster({
        playerTrophies: opts.playerTrophies,
        playerTitle: opts.playerTitle,
        playerHero: opts.playerHero,
        allyHero: kits.ally,
        blue1Hero: kits.blue1,
        blue2Hero: kits.blue2,
      });
      readyPlan = {
        mode,
        allyHero: kits.ally,
        blue1Hero: kits.blue1,
        blue2Hero: kits.blue2,
        roster,
      };

      const arena = arenaForTrophies(opts.playerTrophies);
      const modeLabel = opts.modeChoice === 'random' ? '随机轮换' : MATCH_MODE_LABEL[mode];
      const queueMs = opts.queueMs ?? 1150;
      const versusMs = opts.versusMs ?? 1550;

      overlay.classList.add('isOn');
      renderQueue(arena.name, opts.playerTrophies, modeLabel, 1);

      if (queueMs <= 0 && versusMs <= 0) {
        finishToBattle();
        return;
      }

      const step1 = Math.max(80, Math.round(queueMs * 0.32));
      const step2 = Math.max(160, Math.round(queueMs * 0.66));
      timers.push(
        window.setTimeout(() => {
          if (active && stage === 'queue') {
            renderQueue(arena.name, opts.playerTrophies, modeLabel, 2);
          }
        }, step1),
      );
      timers.push(
        window.setTimeout(() => {
          if (active && stage === 'queue') {
            renderQueue(arena.name, opts.playerTrophies, modeLabel, 3);
          }
        }, step2),
      );
      timers.push(
        window.setTimeout(() => {
          if (!active || !readyPlan) {
            return;
          }
          renderVersus(readyPlan, arena.name);
          timers.push(
            window.setTimeout(() => {
              finishToBattle();
            }, versusMs),
          );
        }, queueMs),
      );
    },
    cancel,
    isActive: () => active,
    dispose() {
      clearTimers();
      overlay.remove();
    },
  };
}
