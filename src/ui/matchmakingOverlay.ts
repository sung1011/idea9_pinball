import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import { heroAvatarUrl } from '../heroes/heroAvatars';
import {
  buildOpponentKofLineup,
  KOF_SLOT_LABELS,
  normalizeKofLineup,
} from '../core/kofDuel';
import {
  isBombTagMode,
  isBounty8Mode,
  isEntertainmentMode,
  isFourTeamsMode,
  isIronRallyMode,
  isIronRoyaleMode,
  isKofDuelMode,
  isRingTiltMode,
  isRoyalPinballMode,
  MATCH_MODE_IDS,
  MATCH_MODE_LABEL,
  modeRiderCount,
  type MatchModeId,
} from '../core/matchMode';
import { pickArenaBrawlRookieEnemyHero } from '../core/arenaBrawl';
import { pickMatchRosterKits } from '../core/matchSession';
import {
  arenaForTrophies,
  generateMatchCardRoster,
  isPvpUnlockChoice,
  pvpModeBrief,
  type LobbyModeChoice,
  type MatchCardParticipant,
} from '../core/rankSystem';
import {
  CREST_CORES,
  botCrestCoreForArena,
  type CrestCoreId,
} from '../core/crestAstrolabe';
import {
  GEAR_RARITY_META,
  GEAR_SLOT_META,
  GEAR_TEMPLATES,
  generateBotGearLoadout,
  type OwnedGearItem,
} from '../core/knightGear';
import {
  MOUNT_SPECIES,
  MOUNT_TIER_META,
  generateBotMountForArena,
  mountDisplayTitle,
  type OwnedMount,
} from '../core/mountStable';
import { FOUR_TEAM_IDS, teamMetaOf, type TeamId } from '../core/teamMeta';

export type MatchPlan = {
  mode: MatchModeId;
  allyHero: HeroId;
  blue1Hero: HeroId;
  blue2Hero: HeroId;
  botHeroes: HeroId[];
  roster: MatchCardParticipant[];
  playerGear?: readonly OwnedGearItem[];
  botGearList?: readonly (readonly OwnedGearItem[])[];
  playerMount?: OwnedMount | null;
  botMounts?: readonly (OwnedMount | null)[];
  playerCrestCore?: CrestCoreId | null;
  botCrestCores?: readonly (CrestCoreId | null)[];
  kofRedLineup?: readonly [HeroId, HeroId, HeroId];
  kofBlueLineup?: readonly [HeroId, HeroId, HeroId];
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
  playerGear?: readonly OwnedGearItem[];
  playerMount?: OwnedMount | null;
  playerCrestCore?: CrestCoreId | null;
  kofRedLineup?: readonly [HeroId, HeroId, HeroId];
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

function makePortrait(hero: HeroId, team: TeamId): HTMLImageElement {
  const img = document.createElement('img');
  img.className = `mmCardAvatar is-${team}`;
  img.style.borderColor = teamMetaOf(team).css;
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
  const combatPool = MATCH_MODE_IDS.filter((m) => !isEntertainmentMode(m));
  const idx = Math.floor(Math.random() * combatPool.length);
  return combatPool[idx] ?? 'arenaBrawl';
}

const MODE_GOAL_TAG: Record<MatchModeId, string> = {
  arenaBrawl: '熔坑秒杀 · 金球快充 · 先夺 6 杀胜',
  kofDuel: '1v1 三骑车轮战 · 胜者残血回气 · 连破 3 骑胜',
  eightKill: '先到 8 杀获胜',
  controlPoint: '拔河推坛抵终线获胜',
  royalPolo: '战球先入 3 球获胜',
  fourTeams: '大地图四军夺 12 分 · 烈焰缩圈',
  bounty8: '大地图八骑 Elo 猎赏 · 先达 300 夺魁',
  ironRoyale: '大地图八骑开箱进化 · 烈焰缩圈吃鸡（前 3 胜）',
  ironRally: '大地图八骑娱乐竞速 3 圈 · 弹墙漂移互坑冲线（前 3 胜 · 不扣杯）',
  bombTag: '8 骑同屏热山芋 · 撞击/技能甩锅 · 火冠引爆即淘汰（前 3 胜）',
  royalPinball: '4 骑同台弹珠乱斗 · 撞钟翻牌互坑抢分 · FEVER 双球（前 2 胜 · 不扣杯）',
  ringTilt: '4 骑抢环互坑 · 枪尖顺箭挑环 · 击破 3 秒返场掠分（前 2 胜 · 不扣杯）',
  pveCh1: '英雄战役 · 第一章：铁索断关',
  pveCh2: '英雄战役 · 第二章：星磁双极',
  pveCh3: '英雄战役 · 第三章：玄甲孤城',
  pveCh4: '英雄战役 · 第四章：圣链誓约',
  pveCh5: '英雄战役 · 第五章：暗夜惊雷',
  pveCh6: '英雄战役 · 第六章：荒原猎阵',
  pveCh7: '英雄战役 · 第七章：棱镜圣堂',
  pveCh8: '英雄战役 · 第八章：裂岳破城',
  pveCh9: '英雄战役 · 第九章：苍岚风峡',
  pveCh10: '英雄战役 · 第十章：星穹折镜',
  pveTutorial: '新骑校场 · 钩刺五技与键鼠实战引导',
};

/** 匹配队列 + 战书对战卡浮层：支持经典 2v2（4 骑）与大地图四军/八骑（8 骑）。 */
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

  const renderQueue = (
    arenaName: string,
    cups: number,
    modeLabel: string,
    modeChoice: LobbyModeChoice,
    count: number,
    totalSlots: number,
  ): void => {
    stage = 'queue';
    overlay.dataset.mmStage = 'queue';
    card.className = 'mmPanel isQueue';
    card.replaceChildren();

    const seal = el('div', 'mmSeal', '⚔');
    const title = el('h2', 'mmTitle', '正在匹配旗鼓相当的骑士...');
    const sub = el('p', 'mmSub', `${arenaName} · ${cups} 荣耀杯 · ${modeLabel}`);
    const brief = pvpModeBrief(modeChoice);
    const briefLine = el('p', 'mmModeBrief', `${brief.title}：${brief.summary}`);

    const slots = el('div', totalSlots > 4 ? 'mmSlotRow isEight' : 'mmSlotRow');
    for (let i = 1; i <= totalSlots; i += 1) {
      const pip = el(
        'span',
        i <= count ? 'mmSlotPip isFilled' : 'mmSlotPip',
        i <= count ? '✓' : String(i),
      );
      slots.appendChild(pip);
    }
    const counter = el('p', 'mmCounter', `已就绪 ${count} / ${totalSlots}`);

    const cancelBtn = el('button', 'mmCancelBtn', '取消匹配');
    cancelBtn.type = 'button';
    cancelBtn.dataset.mmAction = 'cancel';
    cancelBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      cancel();
    });

    card.append(seal, title, sub, briefLine, slots, counter, cancelBtn);
  };

  const makeTeamRow = (
    p: MatchCardParticipant,
    extraTag?: string,
    gear?: readonly OwnedGearItem[],
    mount?: OwnedMount | null,
    crestCore?: CrestCoreId | null,
  ): HTMLElement => {
    const row = el('div', p.isPlayer ? 'mmKnightRow isSelf' : 'mmKnightRow');
    const portrait = makePortrait(p.hero, p.team);
    const info = el('div', 'mmKnightInfo');
    const metaStr = extraTag
      ? `${heroZh(p.hero)} · ${p.trophies}杯 · ${extraTag}`
      : `${p.title} · ${heroZh(p.hero)} · ${p.trophies}杯`;
    info.append(el('strong', 'mmKnightName', p.name), el('span', 'mmKnightMeta', metaStr));
    if ((gear && gear.length > 0) || mount || crestCore) {
      const pips = el('div', 'mmGearPips');
      if (gear) {
        for (const item of gear) {
          const tpl = GEAR_TEMPLATES[item.templateId];
          const sm = GEAR_SLOT_META[item.slot];
          const rm = GEAR_RARITY_META[item.rarity];
          const pip = el('span', `mmGearPip isRarity-${item.rarity}`, `${sm.short}·${tpl.name.slice(0, 2)}`);
          pip.title = `[${rm.label}] ${tpl.name}（${sm.label}）`;
          pips.appendChild(pip);
        }
      }
      if (mount) {
        const mSpec = MOUNT_SPECIES[mount.speciesId];
        const tMeta = MOUNT_TIER_META[mount.tier];
        const mPip = el(
          'span',
          `mmMountPip isTier-${mount.tier}${mSpec.isHybrid ? ' isHybrid' : ''}${mount.isResonant ? ' isResonant' : ''}`,
          mount.isResonant
            ? `驹·共${tMeta.short}${mSpec.shortName.slice(0, 2)}`
            : `驹·${tMeta.short}${mSpec.shortName.slice(0, 2)}`,
        );
        mPip.title = `${mount.isResonant ? '御厩共鸣保底' : '专属契约坐骑'} [${tMeta.short}] ${mountDisplayTitle(mount)} · ${mSpec.traitName}`;
        pips.appendChild(mPip);
      }
      if (crestCore) {
        const core = CREST_CORES[crestCore];
        const cPip = el('span', `mmCrestPip isSchool-${core.school}`, `印·${core.name.slice(0, 2)}`);
        cPip.title = `圣印星盘主徽核：${core.name}（${core.tag}）`;
        pips.appendChild(cPip);
      }
      info.appendChild(pips);
    }
    row.append(portrait, info);
    return row;
  };

  const renderVersus = (plan: MatchPlan, arenaName: string): void => {
    stage = 'versus';
    overlay.dataset.mmStage = 'versus';
    card.className = 'mmPanel isVersus';
    card.replaceChildren();

    const gearByParticipant = new Map<MatchCardParticipant, readonly OwnedGearItem[]>();
    const mountByParticipant = new Map<MatchCardParticipant, OwnedMount | null>();
    const crestByParticipant = new Map<MatchCardParticipant, CrestCoreId | null>();
    let botCursor = 0;
    for (const p of plan.roster) {
      if (p.isPlayer) {
        gearByParticipant.set(p, plan.playerGear ?? []);
        mountByParticipant.set(p, plan.playerMount ?? null);
        crestByParticipant.set(p, plan.playerCrestCore ?? null);
      } else {
        gearByParticipant.set(p, plan.botGearList?.[botCursor] ?? []);
        mountByParticipant.set(p, plan.botMounts?.[botCursor] ?? null);
        crestByParticipant.set(p, plan.botCrestCores?.[botCursor] ?? null);
        botCursor += 1;
      }
    }

    const header = el('div', 'mmVersusHead');
    header.append(
      el('span', 'mmVersusArena', arenaName),
      el('strong', 'mmVersusMode', `${MATCH_MODE_LABEL[plan.mode]} · ${MODE_GOAL_TAG[plan.mode]}`),
    );
    if (isPvpUnlockChoice(plan.mode)) {
      header.appendChild(el('p', 'mmVersusBrief', pvpModeBrief(plan.mode).summary));
    }

    if (isFourTeamsMode(plan.mode)) {
      const grid = el('div', 'mmVersusGrid isFourTeams');
      for (const team of FOUR_TEAM_IDS) {
        const meta = teamMetaOf(team);
        const col = el('div', `mmTeamCol is-${team}`);
        const badge = el('div', `mmTeamBadge is-${team}`, meta.armyName);
        badge.style.background = meta.css;
        badge.style.color = '#fff8ea';
        col.appendChild(badge);
        for (const p of plan.roster.filter((item) => item.team === team)) {
          col.appendChild(
            makeTeamRow(
              p,
              undefined,
              gearByParticipant.get(p),
              mountByParticipant.get(p),
              crestByParticipant.get(p),
            ),
          );
        }
        grid.appendChild(col);
      }
      const hint = el('p', 'mmVersusHint', '四方大营即将开闸 · 点击任意处立刻进场');
      card.append(header, grid, hint);
      return;
    }

    if (isRoyalPinballMode(plan.mode)) {
      const grid = el('div', 'mmVersusGrid isBounty8');
      for (const p of plan.roster) {
        grid.appendChild(
          makeTeamRow(
            p,
            '弹珠乱斗',
            gearByParticipant.get(p),
            mountByParticipant.get(p),
            crestByParticipant.get(p),
          ),
        );
      }
      const hint = el('p', 'mmVersusHint', '圣殿弹珠台即将启幕 · 娱乐互坑不扣荣耀杯 · 点击任意处立刻进场');
      card.append(header, grid, hint);
      return;
    }

    if (isRingTiltMode(plan.mode)) {
      const grid = el('div', 'mmVersusGrid isBounty8');
      for (const p of plan.roster) {
        grid.appendChild(
          makeTeamRow(
            p,
            '挑环互坑',
            gearByParticipant.get(p),
            mountByParticipant.get(p),
            crestByParticipant.get(p),
          ),
        );
      }
      const hint = el('p', 'mmVersusHint', '疾驰挑金环草场即将开闸 · 娱乐互坑不扣荣耀杯 · 点击任意处立刻进场');
      card.append(header, grid, hint);
      return;
    }

    if (
      isBounty8Mode(plan.mode) ||
      isIronRoyaleMode(plan.mode) ||
      isIronRallyMode(plan.mode) ||
      isBombTagMode(plan.mode)
    ) {
      const grid = el('div', 'mmVersusGrid isBounty8');
      const badge = isBombTagMode(plan.mode)
        ? '热山芋甩锅'
        : isIronRallyMode(plan.mode)
          ? '3圈竞速'
          : isIronRoyaleMode(plan.mode)
            ? '开箱进化'
            : '赏金 100';
      for (const p of plan.roster) {
        grid.appendChild(
          makeTeamRow(
            p,
            badge,
            gearByParticipant.get(p),
            mountByParticipant.get(p),
            crestByParticipant.get(p),
          ),
        );
      }
      const hint = el(
        'p',
        'mmVersusHint',
        isBombTagMode(plan.mode)
          ? '炙焰角斗场即将开闸 · 撞人甩锅别被炸飞 · 点击任意处立刻进场'
          : isIronRallyMode(plan.mode)
            ? '荒原赛道即将开闸 · 点击任意处立刻进场'
            : isIronRoyaleMode(plan.mode)
              ? '荒原吃鸡战场即将开闸 · 点击任意处立刻进场'
              : '八门猎场即将开闸 · 点击任意处立刻进场',
      );
      card.append(header, grid, hint);
      return;
    }

    if (isKofDuelMode(plan.mode) && plan.kofRedLineup && plan.kofBlueLineup) {
      const grid = el('div', 'mmVersusGrid isKofDuel');
      const makeKofCol = (
        team: 'red' | 'blue',
        badgeText: string,
        p: MatchCardParticipant | undefined,
        lineup: readonly [HeroId, HeroId, HeroId],
      ): HTMLElement => {
        const col = el('div', team === 'red' ? 'mmTeamCol isRed' : 'mmTeamCol isBlue');
        col.appendChild(el('div', team === 'red' ? 'mmTeamBadge isRed' : 'mmTeamBadge isBlue', badgeText));
        if (p) {
          col.appendChild(
            makeTeamRow(
              p,
              '三骑车轮',
              gearByParticipant.get(p),
              mountByParticipant.get(p),
              crestByParticipant.get(p),
            ),
          );
        }
        const strip = el('div', 'mmKofLineupRow');
        lineup.forEach((hero, idx) => {
          const chip = el('div', 'mmKofSlotChip');
          const port = makePortrait(hero, team);
          port.classList.add('isMini');
          chip.append(
            el('span', 'mmKofSlotRole', KOF_SLOT_LABELS[idx] ?? '先锋'),
            port,
            el('strong', 'mmKofSlotHero', heroZh(hero)),
          );
          strip.appendChild(chip);
        });
        col.appendChild(strip);
        return col;
      };
      const redP = plan.roster.find((r) => r.team === 'red');
      const blueP = plan.roster.find((r) => r.team === 'blue');
      grid.append(
        makeKofCol('red', '我方三骑顺位', redP, plan.kofRedLineup),
        el('div', 'mmVsBadge', '1v1'),
        makeKofCol('blue', '敌方三骑顺位', blueP, plan.kofBlueLineup),
      );
      const hint = el('p', 'mmVersusHint', '车轮擂即将开闸 · 点击任意处立刻进场');
      card.append(header, grid, hint);
      return;
    }

    const grid = el('div', 'mmVersusGrid');
    const redCol = el('div', 'mmTeamCol isRed');
    redCol.appendChild(el('div', 'mmTeamBadge isRed', '红方阵营'));
    for (const p of plan.roster.filter((item) => item.team === 'red')) {
      redCol.appendChild(
        makeTeamRow(
          p,
          undefined,
          gearByParticipant.get(p),
          mountByParticipant.get(p),
          crestByParticipant.get(p),
        ),
      );
    }

    const vsMid = el('div', 'mmVsBadge', 'VS');

    const blueCol = el('div', 'mmTeamCol isBlue');
    blueCol.appendChild(el('div', 'mmTeamBadge isBlue', '蓝方阵营'));
    for (const p of plan.roster.filter((item) => item.team === 'blue')) {
      blueCol.appendChild(
        makeTeamRow(
          p,
          undefined,
          gearByParticipant.get(p),
          mountByParticipant.get(p),
          crestByParticipant.get(p),
        ),
      );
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
      const totalSlots = modeRiderCount(mode);
      const kofOn = isKofDuelMode(mode);
      const redLineup = kofOn
        ? normalizeKofLineup(opts.kofRedLineup, HERO_IDS, opts.playerHero)
        : undefined;
      const effectivePlayerHero = redLineup ? redLineup[0] : opts.playerHero;
      const kits = pickMatchRosterKits(effectivePlayerHero);
      const rookieBrawl = mode === 'arenaBrawl' && opts.playerTrophies < 150;
      const blue1Hero = rookieBrawl ? pickArenaBrawlRookieEnemyHero() : kits.blue1;
      const blue2Hero = rookieBrawl ? pickArenaBrawlRookieEnemyHero() : kits.blue2;
      const roster = generateMatchCardRoster({
        mode,
        playerTrophies: opts.playerTrophies,
        playerTitle: opts.playerTitle,
        playerHero: effectivePlayerHero,
        allyHero: kits.ally,
        blue1Hero,
        blue2Hero,
      });
      const blueLineup = kofOn
        ? buildOpponentKofLineup(roster.find((r) => !r.isPlayer)?.hero)
        : undefined;
      if (blueLineup) {
        const opp = roster.find((r) => !r.isPlayer);
        if (opp) {
          opp.hero = blueLineup[0];
        }
      }
      const arena = arenaForTrophies(opts.playerTrophies);
      const botHeroes = roster.filter((r) => !r.isPlayer).map((r) => r.hero);
      const botGearList = botHeroes.map((hero) => generateBotGearLoadout(hero, arena.index));
      const botMounts = botHeroes.map((hero, idx) =>
        generateBotMountForArena(
          arena.index,
          opts.playerTrophies + idx * 97 + hero.charCodeAt(0) * 31,
        ),
      );
      const botCrestCores = botHeroes.map((hero) => botCrestCoreForArena(hero, arena.index));
      readyPlan = {
        mode,
        allyHero: botHeroes[0] ?? kits.ally,
        blue1Hero: botHeroes[1] ?? kits.blue1,
        blue2Hero: botHeroes[2] ?? kits.blue2,
        botHeroes,
        roster,
        playerGear: opts.playerGear ?? [],
        botGearList,
        playerMount: opts.playerMount ?? null,
        botMounts,
        playerCrestCore: opts.playerCrestCore ?? null,
        botCrestCores,
        kofRedLineup: redLineup,
        kofBlueLineup: blueLineup,
      };

      const modeLabel = opts.modeChoice === 'random' ? '随机轮换' : MATCH_MODE_LABEL[mode];
      const queueMs = isRoyalPinballMode(mode) ? 0 : (opts.queueMs ?? 1150);
      const versusMs = opts.versusMs ?? (isRoyalPinballMode(mode) ? 950 : 1550);

      overlay.classList.add('isOn');
      if (isRoyalPinballMode(mode)) {
        renderVersus(readyPlan, arena.name);
        if (versusMs <= 0) {
          finishToBattle();
          return;
        }
        timers.push(window.setTimeout(() => finishToBattle(), versusMs));
        return;
      }
      renderQueue(arena.name, opts.playerTrophies, modeLabel, opts.modeChoice, 1, totalSlots);

      if (queueMs <= 0 && versusMs <= 0) {
        finishToBattle();
        return;
      }

      const step1 = Math.max(80, Math.round(queueMs * 0.32));
      const step2 = Math.max(160, Math.round(queueMs * 0.66));
      const mid1 = totalSlots > 4 ? 4 : 2;
      const mid2 = totalSlots > 4 ? 7 : 3;
      timers.push(
        window.setTimeout(() => {
          if (active && stage === 'queue') {
            renderQueue(arena.name, opts.playerTrophies, modeLabel, opts.modeChoice, mid1, totalSlots);
          }
        }, step1),
      );
      timers.push(
        window.setTimeout(() => {
          if (active && stage === 'queue') {
            renderQueue(arena.name, opts.playerTrophies, modeLabel, opts.modeChoice, mid2, totalSlots);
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
