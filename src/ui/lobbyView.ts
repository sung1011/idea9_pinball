import { HERO_RIDER_SPECS } from '../render/heroRiderArt';
import { heroZh, type HeroId } from '../heroes/heroIds';
import { skillIconUrl } from '../heroes/skillIcons';
import { heroTechSlots } from '../core/heroTechSlots';
import { MATCH_MODE_IDS, MATCH_MODE_LABEL } from '../core/matchMode';
import type { MetaStore } from '../core/metaSave';
import {
  CROWN_CHEST_TARGET,
  DOUBLE_VOUCHER_BONUS,
  TROPHY_MILESTONES,
  allHeroesRankOrder,
  arenaFloorFor,
  arenaForTrophies,
  milestoneForHero,
  milestoneForTech,
  nextArenaFor,
  type LobbyModeChoice,
  type TrophyMilestone,
} from '../core/rankSystem';

export type LobbyTabId = 'play' | 'knights' | 'road';

export type LobbyView = {
  show: (tab?: LobbyTabId) => void;
  hide: () => void;
  isVisible: () => boolean;
  setTab: (tab: LobbyTabId) => void;
  getTab: () => LobbyTabId;
  sync: () => void;
  dispose: () => void;
};

export type LobbyViewOpts = {
  meta: MetaStore;
  getHero: () => HeroId;
  onPickHero: (hero: HeroId) => void;
  onStartMatch: (choice: LobbyModeChoice) => void;
  onOpenHelp: () => void;
  onOpenSettings: () => void;
  onChanged?: () => void;
};

const MODE_BRIEF: Record<LobbyModeChoice, string> = {
  eightKill: '先到 8 杀获胜 · 含折返双桩、圣杯神符与连杀金冠悬赏',
  controlPoint: '抢占中圈圆坛积 100 分 · 掠阵余温控点，团队攻防博弈',
  royalPolo: '重枪抽射包铁战球攻入敌门 · 先入 3 球获胜，全技能联动',
  random: '从八杀 / 占点 / 皇家马球中随机匹配一场正式 2v2 对局',
};

const HERO_ROLE_DESC: Record<HeroId, string> = {
  hook: '纯白重装战马 · 远距钩矛拉扯、盾冲突进与无畏冲锋',
  ring: '星角灵鹿女术士 · 斥波推敌、壁行弹射与沉磁井聚爆',
  chain: '白金狮鹫女祭司 · 愈链护友、盾脉虹吸与皇家均血',
  nail: '重甲野猪铁卫 · 甲垒叠甲、刺盾反伤与钉锚碎甲连携',
  arc: '暗夜猎豹女刺客 · 侧闪贴背、掠刃荼毒与雷响破印',
  well: '高地战羊猎手 · 索桩牵引、易位换点与双心连环索爆',
  mirror: '水晶独角兽圣骑 · 折光蓄镜、反照贯射与镜壁弹射',
};

export function heroPortraitUrl(hero: HeroId, team: 'red' | 'blue' = 'red'): string {
  const base = import.meta.env.BASE_URL || './';
  const spec = HERO_RIDER_SPECS[hero];
  const prefix = spec?.filePrefix ?? 'hookV2';
  const suffix = team === 'red' ? '-body-red.webp' : '-body.webp';
  return `${base}rider/${prefix}${suffix}`;
}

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

function makeImg(src: string, className: string, alt = ''): HTMLImageElement {
  const img = document.createElement('img');
  img.className = className;
  img.alt = alt;
  img.draggable = false;
  img.decoding = 'async';
  img.onerror = () => {
    img.hidden = true;
  };
  img.src = src;
  return img;
}

function trophySvg(): string {
  return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M18 4h2a1 1 0 0 1 1 1v2a4 4 0 0 1-3.35 3.95A6.02 6.02 0 0 1 13 14.92V17h3a1 1 0 0 1 1 1v2H7v-2a1 1 0 0 1 1-1h3v-2.08a6.02 6.02 0 0 1-4.65-3.97A4 4 0 0 1 3 7V5a1 1 0 0 1 1-1h2V3h12v1ZM5 6v1a2 2 0 0 0 1.24 1.85A6.1 6.1 0 0 1 6 7V6H5Zm14 0h-1v1c0 .65-.09 1.27-.24 1.85A2 2 0 0 0 19 7V6Z"/></svg>';
}

function crownSvg(): string {
  return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M3 18h18v2H3v-2Zm0-2L5 7l4.5 4L12 5l2.5 6L19 7l2 9H3Z"/></svg>';
}

function gearSvg(): string {
  return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.07 7.07 0 0 0-1.63-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.49.42l-.36 2.54c-.59.22-1.14.53-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64L4.86 11.06c-.04.31-.06.63-.06.94s.02.63.06.94L2.83 14.52a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.4.31.64.22l2.39-.96c.49.4 1.04.72 1.63.94l.36 2.54c.05.24.26.42.49.42h3.8c.24 0 .44-.18.49-.42l.36-2.54c.59-.22 1.14-.53 1.63-.94l2.39.96c.24.1.51 0 .64-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"/></svg>';
}

/** 皇家比武主大厅：横屏羊皮纸木框三分页（匹配出战 / 骑士与科技 / 荣耀大道）。 */
export function createLobbyView(host: HTMLElement, opts: LobbyViewOpts): LobbyView {
  let activeTab: LobbyTabId = 'play';
  let inspectHero: HeroId = opts.getHero();
  let visible = false;
  let toastMsg = '';
  let toastTimer = 0;

  const root = el('div', 'lobbyRoot');
  root.setAttribute('data-touch-control', '');
  root.dataset.lobbyTab = activeTab;

  const shell = el('div', 'lobbyShell');
  const topBar = el('header', 'lobbyTopBar');
  const mainBody = el('main', 'lobbyBody');
  const navBar = el('nav', 'lobbyNav');
  navBar.setAttribute('aria-label', '大厅分页');
  const toastEl = el('div', 'lobbyToast');
  toastEl.setAttribute('aria-live', 'polite');

  shell.append(topBar, mainBody, navBar, toastEl);
  root.appendChild(shell);
  host.appendChild(root);

  const showToast = (msg: string): void => {
    toastMsg = msg;
    toastEl.textContent = msg;
    toastEl.classList.toggle('isOn', Boolean(msg));
    if (toastTimer) {
      window.clearTimeout(toastTimer);
    }
    if (msg) {
      toastTimer = window.setTimeout(() => {
        toastMsg = '';
        toastEl.classList.remove('isOn');
      }, 2600);
    }
  };

  const renderTopBar = (): void => {
    const state = opts.meta.getState();
    const arena = arenaForTrophies(state.trophies);
    const next = nextArenaFor(state.trophies);
    const chestReady = state.crownProgress >= CROWN_CHEST_TARGET;

    topBar.replaceChildren();

    // 左侧段位盾牌按钮（点直达荣耀大道）
    const rankBtn = el('button', 'lobbyRankPill');
    rankBtn.type = 'button';
    rankBtn.dataset.lobbyAction = 'open-road';
    const emblem = el('span', 'lobbyArenaCrest', arena.emblem);
    emblem.style.setProperty('--arena-color', arena.color);
    emblem.style.setProperty('--arena-accent', arena.accent);
    const rankText = el('span', 'lobbyRankText');
    const row1 = el('span', 'lobbyRankNameRow');
    row1.append(
      el('strong', 'lobbyRankArena', arena.name),
      el('span', 'lobbyRankTitleTag', state.equippedTitle),
    );
    const row2 = el('span', 'lobbyRankCupRow');
    const cupIcon = el('span', 'lobbyCupIcon');
    cupIcon.innerHTML = trophySvg();
    const cupVal = el(
      'span',
      'lobbyCupVal',
      next ? `${state.trophies} / ${next.minTrophies}` : `${state.trophies} MAX`,
    );
    const bar = el('span', 'lobbyMiniBar');
    const fill = el('span', 'lobbyMiniBarFill');
    const pct = next
      ? Math.max(
          0,
          Math.min(100, ((state.trophies - arena.minTrophies) / Math.max(1, next.minTrophies - arena.minTrophies)) * 100),
        )
      : 100;
    fill.style.width = `${pct}%`;
    bar.appendChild(fill);
    row2.append(cupIcon, cupVal, bar);
    rankText.append(row1, row2);
    rankBtn.append(emblem, rankText);
    rankBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      activeTab = 'road';
      render();
    });

    // 右侧：皇冠宝箱 + 双倍券 + 帮助 + 设置
    const rightGroup = el('div', 'lobbyTopRight');

    const chestBtn = el('button', chestReady ? 'lobbyChestBtn isReady' : 'lobbyChestBtn');
    chestBtn.type = 'button';
    chestBtn.dataset.lobbyAction = 'open-chest';
    const cIcon = el('span', 'lobbyCrownIcon');
    cIcon.innerHTML = crownSvg();
    const cLabel = el(
      'span',
      'lobbyChestLabel',
      chestReady ? `开启宝箱 (${state.crownProgress}/${CROWN_CHEST_TARGET})` : `皇冠宝箱 ${state.crownProgress}/${CROWN_CHEST_TARGET}`,
    );
    chestBtn.append(cIcon, cLabel);
    chestBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const got = opts.meta.openCrownChest();
      showToast(got.message);
      if (got.ok) {
        render();
      }
    });
    rightGroup.appendChild(chestBtn);

    if (state.doubleVoucherCount > 0) {
      const voucher = el('span', 'lobbyVoucherChip', `双倍券 ×${state.doubleVoucherCount}`);
      voucher.title = `下场排位胜局额外 +${DOUBLE_VOUCHER_BONUS} 荣耀杯`;
      rightGroup.appendChild(voucher);
    }

    const helpBtn = el('button', 'lobbyIconBtn', '?');
    helpBtn.type = 'button';
    helpBtn.setAttribute('aria-label', '怎么玩');
    helpBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenHelp();
    });

    const gearBtn = el('button', 'lobbyIconBtn');
    gearBtn.type = 'button';
    gearBtn.setAttribute('aria-label', '设置');
    gearBtn.innerHTML = gearSvg();
    gearBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenSettings();
    });

    rightGroup.append(helpBtn, gearBtn);
    topBar.append(rankBtn, rightGroup);
  };

  const renderPlayTab = (): void => {
    const state = opts.meta.getState();
    const arena = arenaForTrophies(state.trophies);
    const next = nextArenaFor(state.trophies);
    const floor = arenaFloorFor(state.bestTrophies);
    const curHero = opts.getHero();
    const layout = el('div', 'lobbyPlayGrid');

    // 左列：出战骑士展示台 + 快捷切换条
    const heroStage = el('section', 'lobbyCard lobbyHeroStage');
    const heroHeader = el('div', 'lobbyHeroStageHead');
    heroHeader.append(
      el('span', 'lobbyHeroName', heroZh(curHero)),
      el('span', 'lobbyHeroTag', curHero === 'hook' ? '科技强化已就绪' : '专属技能骑士'),
    );

    const pedestal = el('div', 'lobbyPedestal');
    const turfRing = el('div', 'lobbyPedestalRing');
    const portrait = makeImg(heroPortraitUrl(curHero, 'red'), 'lobbyPedestalSprite', heroZh(curHero));
    pedestal.append(turfRing, portrait);

    const heroDesc = el('p', 'lobbyHeroBrief', HERO_ROLE_DESC[curHero]);

    // 4 技能小图标排（钩刺标出已启用科技绿点）
    const skillStrip = el('div', 'lobbyHeroSkills');
    for (const slot of heroTechSlots(curHero)) {
      const chip = el('span', 'lobbySkillChip');
      const icon = makeImg(slot.iconUrl, 'lobbySkillChipImg', slot.name);
      chip.append(icon, el('span', 'lobbySkillChipName', slot.name));
      if (slot.kind === 'live') {
        const enabled = opts.meta.isTechEnabled(slot.techId);
        const unlocked = opts.meta.isTechUnlocked(slot.techId);
        chip.classList.toggle('isTechOn', enabled);
        chip.title = unlocked
          ? `${slot.name}（科技${enabled ? '已启用' : '已关闭'}）：${slot.effect}`
          : `${slot.name}：${milestoneForTech(slot.techId)?.trophies ?? 0}杯解锁科技`;
      }
      skillStrip.appendChild(chip);
    }

    // 7 英雄横向快捷切换条
    const picker = el('div', 'lobbyHeroStrip');
    for (const id of allHeroesRankOrder()) {
      const unlocked = opts.meta.isHeroUnlocked(id);
      const m = milestoneForHero(id);
      const claimable = m ? opts.meta.isMilestoneReached(m.id) && !opts.meta.isMilestoneClaimed(m.id) : false;
      const btn = el('button', 'lobbyHeroMini');
      btn.type = 'button';
      btn.dataset.lobbyHero = id;
      btn.classList.toggle('isActive', id === curHero);
      btn.classList.toggle('isLocked', !unlocked);
      btn.classList.toggle('isClaimable', claimable);
      const img = makeImg(skillIconUrl(id, 1), 'lobbyHeroMiniIcon', heroZh(id));
      const label = el('span', 'lobbyHeroMiniName', heroZh(id));
      btn.append(img, label);
      if (!unlocked) {
        btn.appendChild(
          el('span', 'lobbyHeroMiniLock', claimable ? '可领' : `${m?.trophies ?? 0}杯`),
        );
      }
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (unlocked) {
          opts.onPickHero(id);
          inspectHero = id;
          render();
          return;
        }
        if (claimable && m) {
          const got = opts.meta.claimMilestone(m.id);
          showToast(got.message);
          if (got.ok) {
            opts.onPickHero(id);
            inspectHero = id;
            opts.onChanged?.();
            render();
          }
          return;
        }
        inspectHero = id;
        activeTab = 'knights';
        showToast(`${heroZh(id)} 需达到 ${m?.trophies ?? 0} 荣耀杯解锁`);
        render();
      });
      picker.appendChild(btn);
    }

    heroStage.append(heroHeader, pedestal, heroDesc, skillStrip, picker);

    // 右列：当前比武场横幅 + 玩法选择 + 开始匹配大按钮
    const matchPanel = el('section', 'lobbyCard lobbyMatchPanel');

    const arenaCard = el('div', 'lobbyArenaBanner');
    arenaCard.style.setProperty('--arena-color', arena.color);
    arenaCard.style.setProperty('--arena-accent', arena.accent);
    const bigCrest = el('div', 'lobbyArenaBigCrest', arena.emblem);
    const arenaInfo = el('div', 'lobbyArenaInfo');
    const arenaTop = el('div', 'lobbyArenaTopLine');
    arenaTop.append(
      el('strong', 'lobbyArenaTitle', arena.name),
      el('span', 'lobbyArenaCupBadge', `${state.trophies} 荣耀杯`),
    );
    const arenaSub = el(
      'p',
      'lobbyArenaSub',
      next
        ? `距「${next.name}」还差 ${Math.max(0, next.minTrophies - state.trophies)} 杯 · 底线保护 ${floor} 杯`
        : `已登顶传奇王座 · 最高纪录 ${state.bestTrophies} 杯`,
    );
    arenaInfo.append(arenaTop, arenaSub);
    if (state.winStreak >= 2) {
      arenaInfo.appendChild(el('span', 'lobbyStreakPill', `连胜 ×${state.winStreak}`));
    }
    arenaCard.append(bigCrest, arenaInfo);

    // 玩法选择
    const modeSection = el('div', 'lobbyModeSection');
    modeSection.appendChild(el('div', 'lobbySectionLabel', '选择匹配玩法'));
    const modeGrid = el('div', 'lobbyModeGrid');
    const choices: readonly { id: LobbyModeChoice; label: string }[] = [
      ...MATCH_MODE_IDS.map((id) => ({ id, label: MATCH_MODE_LABEL[id] })),
      { id: 'random', label: '随机轮换' },
    ];
    for (const item of choices) {
      const btn = el('button', 'lobbyModePill', item.label);
      btn.type = 'button';
      btn.dataset.lobbyMode = item.id;
      btn.classList.toggle('isOn', state.preferredMode === item.id);
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        opts.meta.setPreferredMode(item.id);
        render();
      });
      modeGrid.appendChild(btn);
    }
    const modeHint = el('p', 'lobbyModeBrief', MODE_BRIEF[state.preferredMode]);
    modeSection.append(modeGrid, modeHint);

    // 开始匹配主按钮
    const startBtn = el('button', 'lobbyStartBtn');
    startBtn.type = 'button';
    startBtn.dataset.lobbyAction = 'start-match';
    const stakeLose = arena.loseDelta === 0 ? '败局不掉杯' : `负 ${arena.loseDelta}`;
    const voucherNote = state.doubleVoucherCount > 0 ? ` · 双倍券+${DOUBLE_VOUCHER_BONUS}` : '';
    startBtn.append(
      el('span', 'lobbyStartMain', '开始匹配 · 2v2'),
      el('span', 'lobbyStartSub', `胜 +${arena.winDelta} / ${stakeLose}${voucherNote}`),
    );
    startBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onStartMatch(state.preferredMode);
    });

    matchPanel.append(arenaCard, modeSection, startBtn);
    layout.append(heroStage, matchPanel);
    mainBody.appendChild(layout);
  };

  const renderKnightsTab = (): void => {
    const state = opts.meta.getState();
    const curHero = opts.getHero();
    const layout = el('div', 'lobbyKnightsGrid');

    // 左侧 7 英雄列表
    const rosterCol = el('section', 'lobbyCard lobbyRosterCol');
    rosterCol.appendChild(el('div', 'lobbySectionLabel', `骑士名册 (${opts.meta.unlockedHeroes().length}/7)`));
    const list = el('div', 'lobbyRosterList');
    for (const id of allHeroesRankOrder()) {
      const unlocked = opts.meta.isHeroUnlocked(id);
      const m = milestoneForHero(id);
      const claimable = m ? opts.meta.isMilestoneReached(m.id) && !opts.meta.isMilestoneClaimed(m.id) : false;
      const item = el('button', 'lobbyRosterItem');
      item.type = 'button';
      item.dataset.knightHero = id;
      item.classList.toggle('isSelected', inspectHero === id);
      item.classList.toggle('isLocked', !unlocked);
      const thumb = makeImg(skillIconUrl(id, 1), 'lobbyRosterThumb', heroZh(id));
      const metaCol = el('span', 'lobbyRosterMeta');
      metaCol.append(
        el('strong', 'lobbyRosterName', heroZh(id)),
        el(
          'span',
          'lobbyRosterStatus',
          id === curHero
            ? '当前出战'
            : unlocked
              ? '已解锁'
              : claimable
                ? '荣耀大道可领取！'
                : `${m?.trophies ?? 0} 荣耀杯解锁`,
        ),
      );
      item.append(thumb, metaCol);
      item.addEventListener('click', (ev) => {
        ev.preventDefault();
        inspectHero = id;
        render();
      });
      list.appendChild(item);
    }
    rosterCol.appendChild(list);

    // 右侧英雄详情 + 4 技能科技段位解锁卡
    const detailCol = el('section', 'lobbyCard lobbyKnightDetail');
    const heroUnlocked = opts.meta.isHeroUnlocked(inspectHero);
    const heroMile = milestoneForHero(inspectHero);
    const heroClaimable = heroMile
      ? opts.meta.isMilestoneReached(heroMile.id) && !opts.meta.isMilestoneClaimed(heroMile.id)
      : false;

    const head = el('div', 'lobbyDetailHead');
    const avatar = makeImg(heroPortraitUrl(inspectHero, 'red'), 'lobbyDetailSprite', heroZh(inspectHero));
    const headInfo = el('div', 'lobbyDetailInfo');
    headInfo.append(
      el('h3', 'lobbyDetailTitle', heroZh(inspectHero)),
      el('p', 'lobbyDetailDesc', HERO_ROLE_DESC[inspectHero]),
    );
    const headAct = el('div', 'lobbyDetailActions');
    if (heroUnlocked) {
      const equipBtn = el(
        'button',
        curHero === inspectHero ? 'lobbySmallBtn isDone' : 'lobbySmallBtn isPrimary',
        curHero === inspectHero ? '已出战' : '设为出战',
      );
      equipBtn.type = 'button';
      equipBtn.disabled = curHero === inspectHero;
      equipBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        opts.onPickHero(inspectHero);
        showToast(`已切换出战骑士：${heroZh(inspectHero)}`);
        render();
      });
      headAct.appendChild(equipBtn);
    } else if (heroClaimable && heroMile) {
      const claimBtn = el('button', 'lobbySmallBtn isGold', '领取解锁');
      claimBtn.type = 'button';
      claimBtn.dataset.claimMilestone = heroMile.id;
      claimBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const got = opts.meta.claimMilestone(heroMile.id);
        showToast(got.message);
        if (got.ok) {
          opts.onPickHero(inspectHero);
          opts.onChanged?.();
          render();
        }
      });
      headAct.appendChild(claimBtn);
    } else {
      headAct.appendChild(
        el(
          'span',
          'lobbyLockBadge',
          `需 ${heroMile?.trophies ?? 0} 杯（差 ${Math.max(0, (heroMile?.trophies ?? 0) - state.bestTrophies)} 杯）`,
        ),
      );
    }
    head.append(avatar, headInfo, headAct);

    const techGrid = el('div', 'lobbyTechGrid');
    for (const slot of heroTechSlots(inspectHero)) {
      const card = el('div', 'lobbyTechCard');
      const top = el('div', 'lobbyTechCardHead');
      top.append(makeImg(slot.iconUrl, 'lobbyTechIcon', slot.name));
      const titleBox = el('div', 'lobbyTechTitleBox');
      titleBox.appendChild(el('strong', 'lobbyTechName', slot.name));
      if (slot.kind === 'live') {
        const m = milestoneForTech(slot.techId);
        const unlocked = opts.meta.isTechUnlocked(slot.techId);
        const enabled = opts.meta.isTechEnabled(slot.techId);
        const claimable = m ? opts.meta.isMilestoneReached(m.id) && !opts.meta.isMilestoneClaimed(m.id) : false;
        card.classList.toggle('isLit', enabled);
        card.classList.toggle('isClaimable', claimable);
        titleBox.appendChild(
          el(
            'span',
            'lobbyTechReq',
            unlocked ? (enabled ? '已启用 · 段位科技' : '已暂停 · 点击启用') : `${m?.trophies ?? 0} 荣耀杯解锁`,
          ),
        );
        top.appendChild(titleBox);
        card.append(top, el('p', 'lobbyTechEffect', slot.effect));
        if (unlocked) {
          const toggle = el(
            'button',
            enabled ? 'lobbyTechToggle isOn' : 'lobbyTechToggle',
            enabled ? '已启用' : '已关闭',
          );
          toggle.type = 'button';
          toggle.dataset.toggleTech = slot.techId;
          toggle.addEventListener('click', (ev) => {
            ev.preventDefault();
            const got = opts.meta.toggleTech(slot.techId);
            showToast(got.message);
            opts.onChanged?.();
            render();
          });
          card.appendChild(toggle);
        } else if (claimable && m) {
          const claimBtn = el('button', 'lobbyTechToggle isGold', '领取解锁');
          claimBtn.type = 'button';
          claimBtn.dataset.claimMilestone = m.id;
          claimBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const got = opts.meta.claimMilestone(m.id);
            showToast(got.message);
            opts.onChanged?.();
            render();
          });
          card.appendChild(claimBtn);
        } else {
          const reqBtn = el('span', 'lobbyTechLockTag', `差 ${Math.max(0, (m?.trophies ?? 0) - state.bestTrophies)} 杯`);
          card.appendChild(reqBtn);
        }
      } else {
        titleBox.appendChild(el('span', 'lobbyTechReq', '基础技能 · 高段科技预留'));
        top.appendChild(titleBox);
        card.append(
          top,
          el('p', 'lobbyTechEffect', '该英雄本体技能已完整可用，专属段位科技分支将在后续赛季开放。'),
          el('span', 'lobbyTechLockTag', '预留槽位'),
        );
      }
      techGrid.appendChild(card);
    }

    detailCol.append(head, techGrid);
    layout.append(rosterCol, detailCol);
    mainBody.appendChild(layout);
  };

  const makeMilestoneVisual = (m: TrophyMilestone): HTMLElement => {
    const box = el('div', 'roadNodeArt');
    if (m.kind === 'hero' && m.hero) {
      box.appendChild(makeImg(heroPortraitUrl(m.hero, 'red'), 'roadNodeSprite', m.title));
    } else if (m.kind === 'tech' && m.hero && m.techId) {
      const slot = heroTechSlots(m.hero).find((s) => s.kind === 'live' && s.techId === m.techId);
      if (slot) {
        box.appendChild(makeImg(slot.iconUrl, 'roadNodeSkillIcon', m.title));
      }
    } else {
      const crown = el('span', 'roadNodeCrown');
      crown.innerHTML = crownSvg();
      box.appendChild(crown);
    }
    return box;
  };

  const renderRoadTab = (): void => {
    const state = opts.meta.getState();
    const claimable = opts.meta.claimableMilestones();
    const total = state.wins + state.losses + state.draws;
    const winRate = total > 0 ? Math.round((state.wins / total) * 100) : 0;

    const wrap = el('div', 'lobbyRoadWrap');

    // 顶部战绩与称号摘要条
    const summary = el('section', 'lobbyCard lobbyRecordBar');
    const stats = el('div', 'lobbyRecordStats');
    stats.append(
      el('span', 'lobbyStatPill', `最高 ${state.bestTrophies} 杯`),
      el('span', 'lobbyStatPill', `战绩 ${state.wins}胜 ${state.losses}负`),
      el('span', 'lobbyStatPill', `胜率 ${winRate}%`),
      el('span', 'lobbyStatPill', `最佳连胜 ${state.bestStreak}`),
    );

    const rightControls = el('div', 'lobbyRecordControls');
    const titleSelect = document.createElement('select');
    titleSelect.className = 'lobbyTitleSelect';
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
      const got = opts.meta.equipTitle(titleSelect.value);
      showToast(got.message);
      render();
    });
    rightControls.appendChild(titleSelect);

    if (claimable.length > 0) {
      const claimAllBtn = el('button', 'lobbySmallBtn isGold', `一键领取 (${claimable.length})`);
      claimAllBtn.type = 'button';
      claimAllBtn.dataset.lobbyAction = 'claim-all';
      claimAllBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const got = opts.meta.claimAllMilestones();
        if (got.ok && got.count > 0) {
          showToast(`成功领取 ${got.count} 项荣耀大道奖励！`);
          opts.onChanged?.();
          render();
        }
      });
      rightControls.appendChild(claimAllBtn);
    }

    summary.append(stats, rightControls);

    // 横向单排荣耀大道轨道
    const trackCard = el('section', 'lobbyCard lobbyRoadTrackCard');
    const scroller = el('div', 'lobbyRoadScroller');
    const track = el('div', 'lobbyRoadTrack');

    for (const m of TROPHY_MILESTONES) {
      const reached = opts.meta.isMilestoneReached(m.id);
      const claimed = opts.meta.isMilestoneClaimed(m.id);
      const canClaim = reached && !claimed;

      const node = el('div', 'roadNode');
      node.dataset.roadNode = m.id;
      node.classList.toggle('isReached', reached);
      node.classList.toggle('isClaimed', claimed);
      node.classList.toggle('isClaimable', canClaim);

      if (m.arenaBanner) {
        node.appendChild(el('span', 'roadArenaFlag', m.arenaBanner));
      } else {
        node.appendChild(el('span', 'roadArenaSpacer'));
      }

      const cupHead = el('div', 'roadNodeCup');
      cupHead.innerHTML = `${trophySvg()}<span>${m.trophies}</span>`;
      const visual = makeMilestoneVisual(m);
      const title = el('strong', 'roadNodeTitle', m.title);
      const sub = el('span', 'roadNodeSub', m.subtitle);

      let footer: HTMLElement;
      if (canClaim) {
        const btn = el('button', 'roadClaimBtn', '领取');
        btn.type = 'button';
        btn.dataset.claimMilestone = m.id;
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const got = opts.meta.claimMilestone(m.id);
          showToast(got.message);
          if (got.ok) {
            opts.onChanged?.();
            render();
          }
        });
        footer = btn;
      } else if (claimed) {
        footer = el('span', 'roadStateDone', '✓ 已领取');
      } else {
        footer = el('span', 'roadStateLock', `差 ${Math.max(0, m.trophies - state.bestTrophies)} 杯`);
      }

      node.append(cupHead, visual, title, sub, footer);
      track.appendChild(node);
    }

    scroller.appendChild(track);
    trackCard.appendChild(scroller);

    // 最近战绩精简条
    const recentStrip = el('div', 'lobbyRecentStrip');
    if (state.history.length === 0) {
      recentStrip.appendChild(el('span', 'lobbyRecentEmpty', '暂无排位记录，点击「匹配出战」打响第一场皇家比武！'));
    } else {
      recentStrip.appendChild(el('span', 'lobbyRecentLabel', '近期战绩'));
      for (const h of state.history.slice(0, 4)) {
        const sign = h.delta > 0 ? `+${h.delta}` : `${h.delta}`;
        const tag = el(
          'span',
          `lobbyRecentChip is-${h.outcome}`,
          `${h.outcome === 'win' ? '胜' : h.outcome === 'draw' ? '平' : '负'} ${sign} · ${MATCH_MODE_LABEL[h.mode]} · ${heroZh(h.hero)}`,
        );
        recentStrip.appendChild(tag);
      }
    }

    wrap.append(summary, trackCard, recentStrip);
    mainBody.appendChild(wrap);
  };

  const renderNavBar = (): void => {
    const claimCount = opts.meta.claimableMilestones().length;
    const tabs: readonly { id: LobbyTabId; label: string; badge?: number }[] = [
      { id: 'play', label: '匹配出战' },
      { id: 'knights', label: '骑士与科技' },
      { id: 'road', label: '荣耀大道', badge: claimCount },
    ];
    navBar.replaceChildren();
    for (const item of tabs) {
      const btn = el('button', 'lobbyNavBtn');
      btn.type = 'button';
      btn.dataset.lobbyNav = item.id;
      btn.classList.toggle('isOn', activeTab === item.id);
      btn.appendChild(el('span', 'lobbyNavText', item.label));
      if (item.badge && item.badge > 0) {
        btn.appendChild(el('span', 'lobbyBadge', String(item.badge)));
      }
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        activeTab = item.id;
        if (item.id === 'knights') {
          inspectHero = opts.getHero();
        }
        render();
      });
      navBar.appendChild(btn);
    }
  };

  const render = (): void => {
    root.dataset.lobbyTab = activeTab;
    renderTopBar();
    mainBody.replaceChildren();
    if (activeTab === 'play') {
      renderPlayTab();
    } else if (activeTab === 'knights') {
      renderKnightsTab();
    } else {
      renderRoadTab();
    }
    renderNavBar();
    if (toastMsg) {
      toastEl.textContent = toastMsg;
      toastEl.classList.add('isOn');
    }
  };

  const unsub = opts.meta.subscribe(() => {
    if (visible) {
      render();
    }
  });

  return {
    show(tab) {
      if (tab) {
        activeTab = tab;
      }
      inspectHero = opts.getHero();
      visible = true;
      root.classList.add('isOn');
      render();
    },
    hide() {
      visible = false;
      root.classList.remove('isOn');
    },
    isVisible: () => visible,
    setTab(tab) {
      activeTab = tab;
      if (visible) {
        render();
      }
    },
    getTab: () => activeTab,
    sync() {
      if (visible) {
        render();
      }
    },
    dispose() {
      unsub();
      if (toastTimer) {
        window.clearTimeout(toastTimer);
      }
      root.remove();
    },
  };
}
