import { heroZh, type HeroId } from '../heroes/heroIds';
import {
  crownChestIconUrl,
  heroAvatarUrl,
  heroStandeeUrl,
  tournamentCrestUrl,
} from '../heroes/heroAvatars';
import { lobbySkillOverview } from '../heroes/kitLabels';
import { skillIconUrl } from '../heroes/skillIcons';
import type { SkillSlot } from '../input/actionTypes';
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
  type ArenaTier,
  type LobbyModeChoice,
  type TrophyMilestone,
} from '../core/rankSystem';
import {
  CAMPAIGN_CHAPTERS,
  campaignChapterById,
  type CampaignChapterId,
} from '../core/pveTypes';

export type LobbyTabId = 'play' | 'campaign' | 'knights' | 'road';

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
  onStartCampaign?: (chapterId: CampaignChapterId) => void;
  onOpenHelp: () => void;
  onOpenSettings: () => void;
  onChanged?: () => void;
};

const HERO_MOUNT_TAG: Record<HeroId, string> = {
  hook: '纯白重装战马 · 先锋突击骑士',
  ring: '霜灰星角灵鹿 · 司南控场术士',
  chain: '白金皇家狮鹫 · 圣链护卫祭司',
  nail: '黑铁重甲战猪 · 破甲矮人铁卫',
  arc: '暗夜流线黑豹 · 雷影双刃刺客',
  well: '高地盘角战羊 · 荒原套索猎手',
  mirror: '水晶镜甲独角兽 · 棱镜圣堂女骑',
};

const HERO_ROLE_DESC: Record<HeroId, string> = {
  hook: '远距钩矛拉扯、三连刺流血、盾冲突进与无畏冲锋',
  ring: '辉环电弧、斥波推敌、壁行弹射与沉磁井聚爆',
  chain: '愈链护友、盾脉虹吸、援勾牵引与皇家均血',
  nail: '甲垒叠甲、刺盾反伤、重盾顶冲与钉锚碎甲',
  arc: '侧闪贴背、掠刃荼毒、回印落雷与千雷穿影',
  well: '索爆双震、易位换点、索桩弹射与天罗绞杀',
  mirror: '折光蓄镜、反照贯射、裂镜爆刺与圣镜棱光',
};

const ARENA_BANNER_PALETTE: Record<
  ArenaTier['id'],
  { clothMain: string; clothDark: string; flank: string; trim: string }
> = {
  meadow: { clothMain: '#3F7E36', clothDark: '#2B5924', flank: '#4B6344', trim: '#E8BC44' },
  oak: { clothMain: '#9C5B25', clothDark: '#6E3D15', flank: '#5B4B3A', trim: '#EEBE4A' },
  silver: { clothMain: '#C03631', clothDark: '#8B211E', flank: '#536B82', trim: '#F0C348' },
  crimsonGold: { clothMain: '#B83227', clothDark: '#7D1D16', flank: '#6B3626', trim: '#F7CE52' },
  royal: { clothMain: '#7E2448', clothDark: '#52142D', flank: '#3E4D73', trim: '#F7D25C' },
  legend: { clothMain: '#C78B14', clothDark: '#8C5B08', flank: '#632626', trim: '#FFF08E' },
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

function goldenHelmShieldSvg(): string {
  return `<svg viewBox="0 0 56 64" width="46" height="52" aria-hidden="true">
    <defs>
      <linearGradient id="helmGoldA" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FFE98A"/>
        <stop offset="50%" stop-color="#E5AA22"/>
        <stop offset="100%" stop-color="#A8700C"/>
      </linearGradient>
      <linearGradient id="helmGoldB" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFF4BE"/>
        <stop offset="100%" stop-color="#C88A16"/>
      </linearGradient>
    </defs>
    <path d="M6 8 L28 3 L50 8 L48 34 C46 48 36 56 28 61 C20 56 10 48 8 34 Z" fill="url(#helmGoldA)" stroke="#24150B" stroke-width="3" stroke-linejoin="round"/>
    <path d="M11 12 L28 8 L45 12 L43.5 33 C42 44 34 50.5 28 55 C22 50.5 14 44 12.5 33 Z" fill="none" stroke="#FFF3B8" stroke-width="1.6" opacity="0.75"/>
    <path d="M20 23 C20 17 36 17 36 23 L37 37 L28 42 L19 37 Z" fill="url(#helmGoldB)" stroke="#2A190C" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M21 27 H35 M28 23 V39" stroke="#2A190C" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M25 14 C28 11 33 12 35 16" fill="none" stroke="#C43832" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

function arenaBadgeCrestSvg(arena: ArenaTier): string {
  return `<svg viewBox="0 0 32 34" width="24" height="25" aria-hidden="true">
    <path d="M4 5 L16 2 L28 5 L26.5 19 C25 26 20 30 16 32.5 C12 30 7 26 5.5 19 Z" fill="${arena.color}" stroke="#24150B" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M7 7.5 L16 5 L25 7.5 L23.8 18.2 C22.8 23.5 19 26.8 16 28.8 Z" fill="${arena.accent}" opacity="0.45"/>
    <path d="M11 21 L21 11 M18 10 L22 14 M10 18 L14 22" stroke="#FFF8E7" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

function trophyGobletSvg(): string {
  return `<svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true">
    <defs>
      <linearGradient id="cupG" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FFF099"/>
        <stop offset="55%" stop-color="#E5A51D"/>
        <stop offset="100%" stop-color="#A66D0A"/>
      </linearGradient>
    </defs>
    <path d="M7 6 H3.5 C3.5 11.5 6 14 9 14.5 M21 6 H24.5 C24.5 11.5 22 14 19 14.5" fill="none" stroke="#2A190C" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M7 6 H3.8 C4 10.8 6.2 13.2 8.8 13.8 M21 6 H24.2 C24 10.8 21.8 13.2 19.2 13.8" fill="none" stroke="#F4BE37" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M7 4 H21 L19.8 13.5 C19.2 17.2 16.8 19 14 19 C11.2 19 8.8 17.2 8.2 13.5 Z" fill="url(#cupG)" stroke="#24150B" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M12.2 19 H15.8 V22.5 H12.2 Z" fill="#D49517" stroke="#24150B" stroke-width="2"/>
    <path d="M8.5 22.5 H19.5 L20.5 25.5 H7.5 Z" fill="url(#cupG)" stroke="#24150B" stroke-width="2" stroke-linejoin="round"/>
  </svg>`;
}

function gearSvg(): string {
  return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.07 7.07 0 0 0-1.63-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.49.42l-.36 2.54c-.59.22-1.14.53-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64L4.86 11.06c-.04.31-.06.63-.06.94s.02.63.06.94L2.83 14.52a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.4.31.64.22l2.39-.96c.49.4 1.04.72 1.63.94l.36 2.54c.05.24.26.42.49.42h3.8c.24 0 .44-.18.49-.42l.36-2.54c.59-.22 1.14-.53 1.63-.94l2.39.96c.24.1.51 0 .64-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"/></svg>';
}

function padlockSvg(size = 16): string {
  return `<svg viewBox="0 0 24 26" width="${size}" height="${size + 1}" aria-hidden="true">
    <path d="M7.5 11 V7.8 C7.5 4.6 9.6 2.5 12 2.5 C14.4 2.5 16.5 4.6 16.5 7.8 V11" fill="none" stroke="#24150B" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M7.5 11 V7.8 C7.5 4.6 9.6 2.5 12 2.5 C14.4 2.5 16.5 4.6 16.5 7.8 V11" fill="none" stroke="#D7E0E8" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="4.5" y="10.5" width="15" height="12.5" rx="2.8" fill="#B8C4CE" stroke="#24150B" stroke-width="2.2"/>
    <circle cx="12" cy="15.8" r="1.6" fill="#24150B"/>
    <path d="M12 17 V20" stroke="#24150B" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

function greenCheckSvg(): string {
  return `<svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
    <path d="M7 19 L14.5 26.5 L29.5 10" fill="none" stroke="#1D1209" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M7 19 L14.5 26.5 L29.5 10" fill="none" stroke="#5CE038" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function hangingArenaBannerSvg(arena: ArenaTier): string {
  const pal = ARENA_BANNER_PALETTE[arena.id];
  return `<svg class="lobbyWarBannerSvg" viewBox="0 0 250 152" width="226" height="136" aria-hidden="true">
    <defs>
      <linearGradient id="bannerCloth" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${pal.clothMain}"/>
        <stop offset="100%" stop-color="${pal.clothDark}"/>
      </linearGradient>
      <linearGradient id="shieldSplitL" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFF0DE"/>
        <stop offset="100%" stop-color="#D7C3A3"/>
      </linearGradient>
    </defs>
    <!-- 左右斜挂副旗 -->
    <path d="M26 24 L76 24 L82 94 L52 108 L40 85 Z" fill="${pal.flank}" stroke="#23140A" stroke-width="3" stroke-linejoin="round"/>
    <path d="M224 24 L174 24 L168 94 L198 108 L210 85 Z" fill="${pal.flank}" stroke="#23140A" stroke-width="3" stroke-linejoin="round"/>
    <!-- 副旗纹样：左交叉骑枪 / 右战马剪影 -->
    <path d="M46 46 L68 78 M68 46 L46 78" stroke="#D8E2EC" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
    <path d="M188 50 C196 46 204 52 203 62 L198 76 L184 74 L187 60 Z" fill="#D8E2EC" opacity="0.6"/>
    <!-- 顶部橡木横梁与黄铜端头 -->
    <rect x="34" y="13" width="182" height="10" rx="4" fill="#7C4E25" stroke="#23140A" stroke-width="2.8"/>
    <polygon points="34,10 20,18 34,26" fill="#D99F26" stroke="#23140A" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="216,10 230,18 216,26" fill="#D99F26" stroke="#23140A" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- 主战旗垂布（双燕尾中世纪纹章旗） -->
    <path d="M68 11 H182 L175 118 L150 136 L138 118 L125 138 L112 118 L100 136 L75 118 Z" fill="${pal.trim}" stroke="#23140A" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M75 14 H175 L169 112 L149 127 L138 110 L125 128 L112 110 L101 127 L81 112 Z" fill="url(#bannerCloth)" stroke="#23140A" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- 中央双色骑士盾徽 -->
    <path d="M97 38 L125 32 L153 38 L150 76 C148 93 136 103 125 109 C114 103 102 93 100 76 Z" fill="url(#shieldSplitL)" stroke="#23140A" stroke-width="3" stroke-linejoin="round"/>
    <path d="M125 35 L150 40 L147.5 75 C145.5 90 135 99 125 105 Z" fill="${pal.clothMain}" opacity="0.88"/>
    <path d="M102 42 L125 37 L148 42 L145.5 75 C143.8 89 134 97.5 125 103 C116 97.5 106.2 89 104.5 75 Z" fill="none" stroke="#23140A" stroke-width="2"/>
    <!-- 盾心鎏金骑士头盔剪影 -->
    <path d="M114 60 C114 50 136 50 136 60 L138 78 L125 86 L112 78 Z" fill="#F4C23A" stroke="#23140A" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M116 65 H134 M125 60 V81" stroke="#23140A" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

/** 皇家比武主大厅（v0.0.93 重制）：忠实还原概念设计图——裸露绿茵比武场 + 羊皮卷轴英雄坐骑立绘展台 + 专属英雄头像轮盘 + 垂挂纹章战旗 + 连续金轨荣耀大道。 */
export function createLobbyView(host: HTMLElement, opts: LobbyViewOpts): LobbyView {
  let activeTab: LobbyTabId = 'play';
  let inspectHero: HeroId = opts.getHero();
  let selectedChapterId: CampaignChapterId = 'ch1_hook';
  let openSkillSlot: SkillSlot | null = null;
  let visible = false;
  let toastMsg = '';
  let toastTimer = 0;

  const root = el('div', 'lobbyRoot');
  root.setAttribute('data-touch-control', '');
  root.dataset.lobbyTab = activeTab;

  const topBeam = el('header', 'lobbyTopBeam');
  const stageBody = el('main', 'lobbyStageBody');
  const bottomBeam = el('footer', 'lobbyBottomBeam');
  const navBar = el('nav', 'lobbyTabsRow');
  navBar.setAttribute('aria-label', '大厅分页');
  bottomBeam.appendChild(navBar);

  const toastEl = el('div', 'lobbyToast');
  toastEl.setAttribute('aria-live', 'polite');

  root.append(topBeam, stageBody, bottomBeam, toastEl);
  host.appendChild(root);

  root.addEventListener('click', (ev) => {
    if (openSkillSlot === null) {
      return;
    }
    const target = ev.target;
    if (
      target instanceof Element &&
      (target.closest('.lobbySkillPopover') || target.closest('.lobbyHexBadge'))
    ) {
      return;
    }
    openSkillSlot = null;
    render();
  });

  const showToast = (msg: string): void => {
    toastMsg = msg;
    toastEl.textContent = msg;
    if (msg) {
      toastEl.classList.remove('isOn');
      void toastEl.offsetWidth;
      toastEl.classList.add('isOn');
    } else {
      toastEl.classList.remove('isOn');
    }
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

  const renderTopBeam = (): void => {
    const state = opts.meta.getState();
    const arena = arenaForTrophies(state.trophies);
    const next = nextArenaFor(state.trophies);
    const chestReady = state.crownProgress >= CROWN_CHEST_TARGET;

    topBeam.replaceChildren();

    // 左上羊皮纸镶木段位牌（带下探鎏金骑士盾）
    const leftPlaque = el('button', 'lobbyTopPlaque');
    leftPlaque.type = 'button';
    leftPlaque.dataset.lobbyAction = 'open-road';

    const helmShield = el('span', 'lobbyHelmShield');
    helmShield.innerHTML = goldenHelmShieldSvg();

    const arenaCapsule = el('span', 'lobbyArenaCapsule');
    const miniCrest = el('span', 'lobbyMiniCrest');
    miniCrest.innerHTML = arenaBadgeCrestSvg(arena);
    arenaCapsule.append(miniCrest, el('strong', 'lobbyArenaCapsuleName', arena.name));

    const trophyCol = el('span', 'lobbyTrophyCol');
    const cupCapsule = el('span', 'lobbyCupCapsule');
    const goblet = el('span', 'lobbyGobletIcon');
    goblet.innerHTML = trophyGobletSvg();
    cupCapsule.append(goblet, el('strong', 'lobbyCupNum', String(state.trophies)));

    const progTrack = el('span', 'lobbyTopProgTrack');
    const progFill = el('span', 'lobbyTopProgFill');
    const pct = next
      ? Math.max(
          6,
          Math.min(100, ((state.trophies - arena.minTrophies) / Math.max(1, next.minTrophies - arena.minTrophies)) * 100),
        )
      : 100;
    progFill.style.width = `${pct}%`;
    progTrack.appendChild(progFill);
    trophyCol.append(cupCapsule, progTrack);

    leftPlaque.append(helmShield, arenaCapsule, trophyCol);
    leftPlaque.addEventListener('click', (ev) => {
      ev.preventDefault();
      openSkillSlot = null;
      activeTab = 'road';
      render();
    });

    // 右上木梁区：手绘皇冠宝箱牌 + 双倍券印章 + ? + ⚙
    const rightControls = el('div', 'lobbyTopControls');

    const chestBtn = el('button', chestReady ? 'lobbyChestPlaque isReady' : 'lobbyChestPlaque');
    chestBtn.type = 'button';
    chestBtn.dataset.lobbyAction = 'open-chest';
    const chestImg = makeImg(crownChestIconUrl(), 'lobbyChestArt', '皇冠宝箱');
    const chestText = el('span', 'lobbyChestText');
    chestText.append(
      el('strong', 'lobbyChestTitle', chestReady ? '开启宝箱' : '皇冠宝箱'),
      el('span', 'lobbyChestCount', `${state.crownProgress}/${CROWN_CHEST_TARGET}`),
    );
    chestBtn.append(chestImg, chestText);
    chestBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const got = opts.meta.openCrownChest();
      showToast(got.message);
      if (got.ok) {
        render();
      }
    });
    rightControls.appendChild(chestBtn);

    if (state.doubleVoucherCount > 0) {
      const voucher = el('span', 'lobbyVoucherSeal', `双倍券 ×${state.doubleVoucherCount}`);
      voucher.title = `下场排位胜局额外 +${DOUBLE_VOUCHER_BONUS} 荣耀杯`;
      rightControls.appendChild(voucher);
    }

    const helpBtn = el('button', 'lobbySquareBtn', '?');
    helpBtn.type = 'button';
    helpBtn.setAttribute('aria-label', '怎么玩');
    helpBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenHelp();
    });

    const gearBtn = el('button', 'lobbySquareBtn');
    gearBtn.type = 'button';
    gearBtn.setAttribute('aria-label', '设置');
    gearBtn.innerHTML = gearSvg();
    gearBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenSettings();
    });

    rightControls.append(helpBtn, gearBtn);
    topBeam.append(leftPlaque, rightControls);
  };

  /**
   * 主界面选英雄：选中的英雄即为实际出战英雄；
   * - 已解锁：立即切换为当前出战英雄；
   * - 已达里程碑待领取：自动免费领取解锁并切换为出战英雄；
   * - 未解锁：保持当前出战英雄不变，并弹出未解锁条件 tips 提示。
   */
  const tryPickBattleHero = (id: HeroId): void => {
    const unlocked = opts.meta.isHeroUnlocked(id);
    const m = milestoneForHero(id);
    const claimable = m ? opts.meta.isMilestoneReached(m.id) && !opts.meta.isMilestoneClaimed(m.id) : false;
    if (unlocked) {
      if (opts.getHero() !== id) {
        openSkillSlot = null;
      }
      inspectHero = id;
      opts.onPickHero(id);
      render();
      return;
    }
    if (claimable && m) {
      const got = opts.meta.claimMilestone(m.id);
      showToast(got.message);
      if (got.ok) {
        openSkillSlot = null;
        inspectHero = id;
        opts.onPickHero(id);
        opts.onChanged?.();
      }
      render();
      return;
    }
    const state = opts.meta.getState();
    const needCups = m?.trophies ?? 0;
    const diff = Math.max(1, needCups - state.bestTrophies);
    showToast(`「${heroZh(id)}」未解锁 · 达到 ${needCups} 荣耀杯解锁（还差 ${diff} 杯）`);
    const orb = root.querySelector<HTMLElement>(`.lobbyAvatarOrb[data-lobby-hero="${id}"]`);
    if (orb) {
      orb.classList.remove('isDeniedShake');
      void orb.offsetWidth;
      orb.classList.add('isDeniedShake');
    }
  };

  const renderPlayTab = (): void => {
    const state = opts.meta.getState();
    const arena = arenaForTrophies(state.trophies);
    const next = nextArenaFor(state.trophies);
    const floor = arenaFloorFor(state.bestTrophies);
    const equippedHero = opts.getHero();
    const showHero = equippedHero;

    const grid = el('div', 'lobbyPlayStage');

    // ========== 左列：展开羊皮卷轴展台 + 英雄头像轮盘与技能六角徽章 ==========
    const leftCol = el('section', 'lobbyLeftShowcase');

    const scroll = el('div', 'lobbyScroll');
    const rollLeft = el('div', 'lobbyScrollRoller isLeft');
    const rollRight = el('div', 'lobbyScrollRoller isRight');
    const sheet = el('div', 'lobbyScrollSheet');

    const scrollHeader = el('div', 'lobbyScrollHeader');
    const nameGroup = el('div', 'lobbyScrollNameGroup');
    nameGroup.append(
      el('strong', 'lobbyScrollHeroName', heroZh(showHero)),
      el('span', 'lobbyScrollMountTag', HERO_MOUNT_TAG[showHero]),
    );
    scrollHeader.appendChild(nameGroup);
    scrollHeader.appendChild(
      el('span', 'lobbyScrollActionTag isReady', `${state.equippedTitle} · 出战就绪`),
    );

    const standeeWrap = el('div', 'lobbyStandeeWrap');
    const standeeImg = makeImg(heroStandeeUrl(showHero), 'lobbyStandeeImg', `${heroZh(showHero)}与坐骑`);
    standeeWrap.appendChild(standeeImg);

    sheet.append(scrollHeader, standeeWrap);
    scroll.append(rollLeft, sheet, rollRight);

    // 卷轴下方控制条：◀ [英雄专属圆形头像轮盘] | [英雄五技能六角徽章（点击弹出技能与加强悬浮窗）] ▶
    const heroBar = el('div', 'lobbyHeroBar');
    const ordered = allHeroesRankOrder();
    const centerIdx = Math.max(0, ordered.indexOf(showHero));

    const stepBattleHero = (dir: -1 | 1): void => {
      for (let step = 1; step < ordered.length; step += 1) {
        const cand = ordered[(centerIdx + dir * step + ordered.length * 2) % ordered.length];
        const m = milestoneForHero(cand);
        const canEquip =
          opts.meta.isHeroUnlocked(cand) ||
          (!!m && opts.meta.isMilestoneReached(m.id) && !opts.meta.isMilestoneClaimed(m.id));
        if (canEquip) {
          tryPickBattleHero(cand);
          return;
        }
      }
      const adj = ordered[(centerIdx + dir + ordered.length) % ordered.length];
      tryPickBattleHero(adj);
    };

    const prevBtn = el('button', 'lobbyTriArrow isPrev');
    prevBtn.type = 'button';
    prevBtn.setAttribute('aria-label', '上一位英雄');
    prevBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      stepBattleHero(-1);
    });

    const nextBtn = el('button', 'lobbyTriArrow isNext');
    nextBtn.type = 'button';
    nextBtn.setAttribute('aria-label', '下一位英雄');
    nextBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      stepBattleHero(1);
    });

    // 居中展示 5 枚专属圆形英雄头像（中心放大金环高亮，左右相邻英雄一键切换）
    const avatarStrip = el('div', 'lobbyAvatarCarousel');
    const offsets = [-2, -1, 0, 1, 2];
    for (const off of offsets) {
      const idx = (centerIdx + off + ordered.length) % ordered.length;
      const id = ordered[idx];
      const unlocked = opts.meta.isHeroUnlocked(id);
      const m = milestoneForHero(id);
      const claimable = m ? opts.meta.isMilestoneReached(m.id) && !opts.meta.isMilestoneClaimed(m.id) : false;

      const btn = el('button', 'lobbyAvatarOrb');
      btn.type = 'button';
      btn.dataset.lobbyHero = id;
      btn.title = unlocked ? heroZh(id) : `${heroZh(id)}（${m?.trophies ?? 0}杯解锁）`;
      if (off === 0) {
        btn.classList.add('isCenter');
      } else if (Math.abs(off) === 2) {
        btn.classList.add('isEdge');
      }
      if (id === equippedHero) {
        btn.classList.add('isEquipped');
      }
      if (!unlocked) {
        btn.classList.add('isLocked');
      }
      if (claimable) {
        btn.classList.add('isClaimable');
      }

      const frame = el('span', 'lobbyAvatarFrame');
      frame.appendChild(makeImg(heroAvatarUrl(id), 'lobbyAvatarImg', heroZh(id)));
      btn.appendChild(frame);

      if (claimable) {
        btn.appendChild(el('span', 'lobbyAvatarTag isClaim', '领'));
      } else if (!unlocked) {
        const lockEl = el('span', 'lobbyAvatarLock');
        lockEl.innerHTML = padlockSvg(12);
        btn.appendChild(lockEl);
      }

      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        tryPickBattleHero(id);
      });
      avatarStrip.appendChild(btn);
    }

    const divider = el('span', 'lobbyBarDivider');

    // 右侧六角形英雄五技能徽章（点击在原位弹出技能说明悬浮窗；若该技能已被训练加强，则一并展示加强说明）
    const hexWrap = el('div', 'lobbyHexWrap');
    const hexRow = el('div', 'lobbyHexRow');
    const techSlots = heroTechSlots(showHero);
    const allSlots: readonly SkillSlot[] = [1, 2, 3, 4, 5];

    for (const slotNum of allSlots) {
      const overview = lobbySkillOverview(showHero, slotNum);
      const techSlot = slotNum <= 4 ? techSlots[slotNum - 1] : undefined;
      const isEnhanced =
        techSlot?.kind === 'live' &&
        opts.meta.isTechUnlocked(techSlot.techId) &&
        opts.meta.isTechEnabled(techSlot.techId);
      const iconUrl = slotNum === 5 ? skillIconUrl(showHero, 5) : (techSlot?.iconUrl ?? skillIconUrl(showHero, slotNum));

      const hexBtn = el('button', 'lobbyHexBadge');
      hexBtn.type = 'button';
      hexBtn.dataset.lobbySkillSlot = String(slotNum);
      hexBtn.setAttribute('aria-label', `${overview.name}${isEnhanced ? '（已加强）' : ''}`);
      hexBtn.setAttribute('aria-expanded', openSkillSlot === slotNum ? 'true' : 'false');
      hexBtn.classList.toggle('isLit', Boolean(isEnhanced));
      hexBtn.classList.toggle('isUlt', slotNum === 5);
      hexBtn.classList.toggle('isActive', openSkillSlot === slotNum);
      hexBtn.title = isEnhanced ? `${overview.name}（已训练加强 · 点击查看说明）` : `${overview.name}（点击查看技能说明）`;

      const inner = el('span', 'lobbyHexInner');
      inner.appendChild(makeImg(iconUrl, 'lobbyHexImg', overview.name));
      hexBtn.appendChild(inner);

      if (isEnhanced) {
        const star = el('span', 'lobbyHexBoostStar', '★');
        star.setAttribute('aria-hidden', 'true');
        hexBtn.appendChild(star);
      }

      hexBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openSkillSlot = openSkillSlot === slotNum ? null : slotNum;
        render();
      });
      hexRow.appendChild(hexBtn);
    }
    hexWrap.appendChild(hexRow);

    if (openSkillSlot !== null) {
      const activeOverview = lobbySkillOverview(showHero, openSkillSlot);
      const activeTechSlot = openSkillSlot <= 4 ? techSlots[openSkillSlot - 1] : undefined;
      const activeEnhanced =
        activeTechSlot?.kind === 'live' &&
        opts.meta.isTechUnlocked(activeTechSlot.techId) &&
        opts.meta.isTechEnabled(activeTechSlot.techId);
      const activeIconUrl =
        openSkillSlot === 5
          ? skillIconUrl(showHero, 5)
          : (activeTechSlot?.iconUrl ?? skillIconUrl(showHero, openSkillSlot));

      const pop = el('div', 'lobbySkillPopover');
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', `${activeOverview.name}技能说明`);
      pop.dataset.skillSlot = String(openSkillSlot);
      pop.dataset.enhanced = activeEnhanced ? '1' : '0';
      pop.style.setProperty('--pop-arrow-index', String(5 - openSkillSlot));

      const popHead = el('div', 'lobbySkillPopHead');
      const iconFrame = el('span', 'lobbySkillPopIconFrame');
      iconFrame.appendChild(makeImg(activeIconUrl, 'lobbySkillPopIcon', activeOverview.name));

      const titleStack = el('div', 'lobbySkillPopTitleCol');
      const nameRow = el('div', 'lobbySkillPopNameRow');
      nameRow.append(
        el('strong', 'lobbySkillPopName', activeOverview.name),
        el('span', 'lobbySkillPopSlotTag', activeOverview.slotLabel),
        el('span', 'lobbySkillPopMetaTag', activeOverview.metaTag),
      );
      titleStack.appendChild(nameRow);
      if (activeEnhanced) {
        titleStack.appendChild(el('span', 'lobbySkillPopBoostChip', '★ 训练已加强'));
      }

      const closePopBtn = el('button', 'lobbySkillPopClose', '×');
      closePopBtn.type = 'button';
      closePopBtn.setAttribute('aria-label', '关闭技能说明');
      closePopBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openSkillSlot = null;
        render();
      });

      popHead.append(iconFrame, titleStack, closePopBtn);
      pop.appendChild(popHead);
      pop.appendChild(el('p', 'lobbySkillPopDesc', activeOverview.desc));

      if (activeEnhanced && activeTechSlot?.kind === 'live') {
        const mile = milestoneForTech(activeTechSlot.techId);
        const boostBox = el('div', 'lobbySkillPopBoost');
        boostBox.append(
          el('div', 'lobbySkillPopBoostTitle', `★ 加强说明 · ${mile?.title ?? activeTechSlot.name}`),
          el('p', 'lobbySkillPopBoostText', activeTechSlot.effect),
        );
        pop.appendChild(boostBox);
      }

      hexWrap.appendChild(pop);
    }

    heroBar.append(prevBtn, avatarStrip, divider, hexWrap, nextBtn);
    leftCol.append(scroll, heroBar);

    // ========== 右列：垂挂纹章战旗 + 草地胶囊模式条 + 橡木金匾【开始匹配】 ==========
    const rightCol = el('section', 'lobbyRightMatch');

    const bannerBox = el('div', 'lobbyBannerBox');
    const svgHolder = el('div', 'lobbyBannerArt');
    svgHolder.innerHTML = hangingArenaBannerSvg(arena);
    const ribbon = el('div', 'lobbyBannerRibbon');
    const ribbonText = next
      ? `${arena.name} · 距${next.shortName}差 ${Math.max(0, next.minTrophies - state.trophies)}杯`
      : `${arena.name} · 最高 ${state.bestTrophies}杯`;
    ribbon.appendChild(el('span', 'lobbyBannerRibbonText', ribbonText));
    if (state.winStreak >= 2) {
      ribbon.appendChild(el('span', 'lobbyStreakFlame', `${state.winStreak}连胜`));
    } else if (floor > 0) {
      ribbon.appendChild(el('span', 'lobbyFloorChip', `保底${floor}`));
    }
    bannerBox.append(svgHolder, ribbon);

    // 草地悬浮玩法胶囊排（四军争霸 / 八骑赏金带多人纹章图标、专属紫金配色与 8人 角标）
    const modeRow = el('div', 'lobbyTurfModeRow');
    const choices: readonly { id: LobbyModeChoice; label: string; multiKind?: 'fourTeams' | 'bounty8' }[] = [
      ...MATCH_MODE_IDS.map((id) => ({
        id,
        label: MATCH_MODE_LABEL[id],
        multiKind: id === 'fourTeams' ? ('fourTeams' as const) : id === 'bounty8' ? ('bounty8' as const) : undefined,
      })),
      { id: 'random', label: '随机' },
    ];
    const multiIconSvg = (kind: 'fourTeams' | 'bounty8'): string =>
      kind === 'fourTeams'
        ? `<svg viewBox="0 0 20 18" width="14" height="13" aria-hidden="true">
            <circle cx="5" cy="6.2" r="2.3" fill="currentColor" opacity="0.82"/>
            <path d="M1.4 14.5 C1.4 11.4 3 9.8 5 9.8 C6.3 9.8 7.4 10.4 8 11.5" fill="currentColor" opacity="0.82"/>
            <circle cx="15" cy="6.2" r="2.3" fill="currentColor" opacity="0.82"/>
            <path d="M18.6 14.5 C18.6 11.4 17 9.8 15 9.8 C13.7 9.8 12.6 10.4 12 11.5" fill="currentColor" opacity="0.82"/>
            <circle cx="10" cy="4.8" r="2.7" fill="currentColor"/>
            <path d="M5.2 15.6 C5.2 12 7.2 10 10 10 C12.8 10 14.8 12 14.8 15.6 Z" fill="currentColor"/>
          </svg>`
        : `<svg viewBox="0 0 20 18" width="14" height="13" aria-hidden="true">
            <path d="M6.4 3.4 L8.3 1.2 L10 3 L11.7 1.2 L13.6 3.4 Z" fill="currentColor"/>
            <circle cx="4.8" cy="7.2" r="2.1" fill="currentColor" opacity="0.82"/>
            <path d="M1.4 15.2 C1.4 12.2 2.9 10.6 4.8 10.6 C6.1 10.6 7.1 11.2 7.7 12.2" fill="currentColor" opacity="0.82"/>
            <circle cx="15.2" cy="7.2" r="2.1" fill="currentColor" opacity="0.82"/>
            <path d="M18.6 15.2 C18.6 12.2 17.1 10.6 15.2 10.6 C13.9 10.6 12.9 11.2 12.3 12.2" fill="currentColor" opacity="0.82"/>
            <circle cx="10" cy="6.3" r="2.5" fill="currentColor"/>
            <path d="M5.4 16 C5.4 12.6 7.3 10.8 10 10.8 C12.7 10.8 14.6 12.6 14.6 16 Z" fill="currentColor"/>
          </svg>`;

    for (const item of choices) {
      const pill = el('button', 'lobbyModePill');
      pill.type = 'button';
      pill.dataset.lobbyMode = item.id;
      pill.classList.toggle('isOn', state.preferredMode === item.id);
      if (item.multiKind) {
        pill.classList.add('isMulti', `is-${item.multiKind}`);
        pill.dataset.multiplayer = '8';
        pill.title =
          item.multiKind === 'fourTeams'
            ? '四军争霸 · 8人四队大地图多人混战'
            : '八骑赏金 · 8人各自为战大地图多人猎赏';
        const iconSpan = el('span', 'lobbyModeIcon');
        iconSpan.innerHTML = multiIconSvg(item.multiKind);
        const labelSpan = el('span', 'lobbyModeLabel', item.label);
        const tagSpan = el('span', 'lobbyModeMultiTag', '8人');
        tagSpan.setAttribute('aria-hidden', 'true');
        pill.append(iconSpan, labelSpan, tagSpan);
      } else {
        pill.appendChild(el('span', 'lobbyModeLabel', item.label));
      }
      pill.addEventListener('click', (ev) => {
        ev.preventDefault();
        opts.meta.setPreferredMode(item.id);
        render();
      });
      modeRow.appendChild(pill);
    }

    // 橡木外框 + 鎏金内匾【开始匹配】大按钮
    const startFrame = el('button', 'lobbyOakMatchBtn');
    startFrame.type = 'button';
    startFrame.dataset.lobbyAction = 'start-match';
    const goldPlate = el('span', 'lobbyGoldMatchPlate');
    const stakeLose = arena.loseDelta === 0 ? '败局不掉杯' : `负 ${arena.loseDelta}`;
    const voucherNote = state.doubleVoucherCount > 0 ? ` · 双倍+${DOUBLE_VOUCHER_BONUS}` : '';
    goldPlate.append(
      el('span', 'lobbyMatchBtnTitle', '开始匹配'),
      el('span', 'lobbyMatchBtnStake', `胜 +${arena.winDelta} / ${stakeLose}${voucherNote}`),
    );
    startFrame.appendChild(goldPlate);
    startFrame.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onStartMatch(state.preferredMode);
    });

    const pveQuickBtn = el('button', 'lobbyPveQuickBtn');
    pveQuickBtn.type = 'button';
    pveQuickBtn.dataset.lobbyAction = 'open-campaign';
    const ch1Rec = state.pveRecords['ch1_hook'];
    const recBadgeText = ch1Rec?.bestGrade ? `${ch1Rec.bestGrade}级通关` : '新玩法 · 免解锁出战';
    pveQuickBtn.append(
      el('span', 'lobbyPveQuickTag', 'PvE 战役'),
      el('strong', 'lobbyPveQuickTitle', '第一章 · 铁索断关（钩刺篇）'),
      el('span', 'lobbyPveQuickBadge', recBadgeText),
    );
    pveQuickBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      openSkillSlot = null;
      activeTab = 'campaign';
      render();
    });

    rightCol.append(bannerBox, modeRow, startFrame, pveQuickBtn);
    grid.append(leftCol, rightCol);
    stageBody.appendChild(grid);
  };

  const renderKnightsTab = (): void => {
    const state = opts.meta.getState();
    const curHero = opts.getHero();
    const board = el('div', 'lobbyOakBoard');
    const sheet = el('div', 'lobbyParchmentInner isKnights');

    // 左侧 7 英雄专属头像名册
    const rosterCol = el('aside', 'armoryRosterCol');
    rosterCol.appendChild(
      el('div', 'armoryColTitle', `骑士团名册 (${opts.meta.unlockedHeroes().length}/7)`),
    );
    const list = el('div', 'armoryRosterList');
    for (const id of allHeroesRankOrder()) {
      const unlocked = opts.meta.isHeroUnlocked(id);
      const m = milestoneForHero(id);
      const claimable = m ? opts.meta.isMilestoneReached(m.id) && !opts.meta.isMilestoneClaimed(m.id) : false;

      const row = el('button', 'lobbyRosterItem');
      row.type = 'button';
      row.dataset.knightHero = id;
      row.classList.toggle('isSelected', inspectHero === id);
      row.classList.toggle('isLocked', !unlocked);
      row.classList.toggle('isClaimable', claimable);

      const avatarWrap = el('span', 'armoryAvatarWrap');
      avatarWrap.appendChild(makeImg(heroAvatarUrl(id), 'armoryAvatarImg', heroZh(id)));
      const meta = el('span', 'armoryHeroMeta');
      meta.append(
        el('strong', 'armoryHeroName', heroZh(id)),
        el(
          'span',
          'armoryHeroSub',
          id === curHero
            ? '当前出战'
            : unlocked
              ? '已解锁'
              : claimable
                ? '可领取解锁！'
                : `${m?.trophies ?? 0} 杯解锁`,
        ),
      );
      row.append(avatarWrap, meta);
      row.addEventListener('click', (ev) => {
        ev.preventDefault();
        inspectHero = id;
        render();
      });
      list.appendChild(row);
    }
    rosterCol.appendChild(list);

    // 右侧：英雄+坐骑立绘横幅 + 2×2 段位技能科技卡
    const detailCol = el('section', 'armoryDetailCol');
    const heroUnlocked = opts.meta.isHeroUnlocked(inspectHero);
    const heroMile = milestoneForHero(inspectHero);
    const heroClaimable = heroMile
      ? opts.meta.isMilestoneReached(heroMile.id) && !opts.meta.isMilestoneClaimed(heroMile.id)
      : false;

    const heroBanner = el('div', 'armoryHeroBanner');
    const standeeThumb = makeImg(heroStandeeUrl(inspectHero), 'armoryStandeeImg', heroZh(inspectHero));
    const infoBox = el('div', 'armoryHeroInfo');
    infoBox.append(
      el('div', 'armoryHeroMount', HERO_MOUNT_TAG[inspectHero]),
      el('h3', 'armoryHeroTitle', heroZh(inspectHero)),
      el('p', 'armoryHeroDesc', HERO_ROLE_DESC[inspectHero]),
    );
    const actBox = el('div', 'armoryHeroAct');
    if (heroUnlocked) {
      const btn = el(
        'button',
        curHero === inspectHero ? 'armoryBtn isEquipped' : 'armoryBtn isPrimary',
        curHero === inspectHero ? '已出战' : '设为出战',
      );
      btn.type = 'button';
      btn.disabled = curHero === inspectHero;
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        opts.onPickHero(inspectHero);
        showToast(`已切换出战骑士：${heroZh(inspectHero)}`);
        render();
      });
      actBox.appendChild(btn);
    } else if (heroClaimable && heroMile) {
      const btn = el('button', 'armoryBtn isGold', '领取解锁');
      btn.type = 'button';
      btn.dataset.claimMilestone = heroMile.id;
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const got = opts.meta.claimMilestone(heroMile.id);
        showToast(got.message);
        if (got.ok) {
          opts.onPickHero(inspectHero);
          opts.onChanged?.();
          render();
        }
      });
      actBox.appendChild(btn);
    } else {
      actBox.appendChild(
        el(
          'span',
          'armoryLockPill',
          `需 ${heroMile?.trophies ?? 0} 杯（差 ${Math.max(0, (heroMile?.trophies ?? 0) - state.bestTrophies)} 杯）`,
        ),
      );
    }
    heroBanner.append(standeeThumb, infoBox, actBox);

    const techGrid = el('div', 'armoryTechGrid');
    for (const slot of heroTechSlots(inspectHero)) {
      const card = el('div', 'armoryTechPlaque');
      const head = el('div', 'armoryTechHead');
      const iconBox = el('span', 'armoryTechIconFrame');
      iconBox.appendChild(makeImg(slot.iconUrl, 'armoryTechIcon', slot.name));
      const titleCol = el('div', 'armoryTechTitleCol');
      titleCol.appendChild(el('strong', 'armoryTechName', slot.name));

      if (slot.kind === 'live') {
        const m = milestoneForTech(slot.techId);
        const unlocked = opts.meta.isTechUnlocked(slot.techId);
        const enabled = opts.meta.isTechEnabled(slot.techId);
        const claimable = m ? opts.meta.isMilestoneReached(m.id) && !opts.meta.isMilestoneClaimed(m.id) : false;
        card.classList.toggle('isLit', enabled);
        card.classList.toggle('isClaimable', claimable);
        titleCol.appendChild(
          el(
            'span',
            'armoryTechSub',
            unlocked ? (enabled ? '段位训练 · 已启用' : '段位训练 · 已暂停') : `${m?.trophies ?? 0} 荣耀杯解锁`,
          ),
        );
        let actionNode: HTMLElement;
        if (unlocked) {
          const btn = el('button', enabled ? 'armoryMiniBtn isOn' : 'armoryMiniBtn', enabled ? '已启用' : '已暂停');
          btn.type = 'button';
          btn.dataset.toggleTech = slot.techId;
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const got = opts.meta.toggleTech(slot.techId);
            showToast(got.message);
            opts.onChanged?.();
            render();
          });
          actionNode = btn;
        } else if (claimable && m) {
          const btn = el('button', 'armoryMiniBtn isGold', '可领取');
          btn.type = 'button';
          btn.dataset.claimMilestone = m.id;
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const got = opts.meta.claimMilestone(m.id);
            showToast(got.message);
            opts.onChanged?.();
            render();
          });
          actionNode = btn;
        } else {
          actionNode = el('span', 'armoryNeedTag', `${m?.trophies ?? 0}杯`);
        }
        head.append(iconBox, titleCol, actionNode);
        card.append(head, el('p', 'armoryTechDesc', slot.effect));
      } else {
        titleCol.appendChild(el('span', 'armoryTechSub', '核心战技 · 高段训练预留'));
        head.append(iconBox, titleCol, el('span', 'armoryNeedTag', '预留'));
        card.append(
          head,
          el('p', 'armoryTechDesc', '该骑士基础战技已完整实装，专属高段强化分支将在后续赛季开放。'),
        );
      }
      techGrid.appendChild(card);
    }

    detailCol.append(heroBanner, techGrid);
    sheet.append(rosterCol, detailCol);
    board.appendChild(sheet);
    stageBody.appendChild(board);
  };

  /** 计算玩家当前杯数在 13 个等宽里程碑节点上的连续进度百分比（0..100）。 */
  const computeRailFillPercent = (cups: number): number => {
    const n = TROPHY_MILESTONES.length;
    if (n <= 1) {
      return 100;
    }
    const lastCups = TROPHY_MILESTONES[n - 1].trophies;
    if (cups >= lastCups) {
      return 100;
    }
    for (let i = 0; i < n - 1; i += 1) {
      const c0 = TROPHY_MILESTONES[i].trophies;
      const c1 = TROPHY_MILESTONES[i + 1].trophies;
      if (cups >= c0 && cups <= c1) {
        const segT = (cups - c0) / Math.max(1, c1 - c0);
        // 第 i 节点中心位于 (i + 0.5) / n
        const pos = (i + 0.5 + segT) / n;
        return Math.max(4, Math.min(100, pos * 100));
      }
    }
    return 4;
  };

  const makeRoadSquareIcon = (m: TrophyMilestone, claimed: boolean, reached: boolean): HTMLElement => {
    const box = el('div', 'roadIconSquare');
    if (m.kind === 'hero' && m.hero) {
      box.appendChild(makeImg(heroAvatarUrl(m.hero), 'roadSquareImg', m.title));
    } else if (m.kind === 'tech' && m.hero && m.techId) {
      const slot = heroTechSlots(m.hero).find((s) => s.kind === 'live' && s.techId === m.techId);
      if (slot) {
        box.appendChild(makeImg(slot.iconUrl, 'roadSquareImg', m.title));
      }
    } else {
      box.appendChild(makeImg(tournamentCrestUrl(), 'roadSquareImg isCrest', m.title));
    }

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
  };

  const renderRoadTab = (): void => {
    const state = opts.meta.getState();
    const claimable = opts.meta.claimableMilestones();
    const total = state.wins + state.losses + state.draws;
    const winRate = total > 0 ? Math.round((state.wins / total) * 100) : 0;

    const board = el('div', 'lobbyOakBoard');
    const sheet = el('div', 'lobbyParchmentInner isRoad');

    // 顶栏：战绩摘要 + 近期战绩胶囊 + 称号佩戴 + 一键领取
    const headBar = el('div', 'roadHeaderBar');
    const leftStats = el('div', 'roadStatsRow');
    leftStats.append(
      el('span', 'roadStatBadge', `最高 ${state.bestTrophies}杯`),
      el('span', 'roadStatBadge', `${state.wins}胜 ${state.losses}负 (${winRate}%)`),
    );
    for (const h of state.history.slice(0, 2)) {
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
      const got = opts.meta.equipTitle(titleSelect.value);
      showToast(got.message);
      render();
    });
    rightAct.appendChild(titleSelect);

    if (claimable.length > 0) {
      const claimAllBtn = el('button', 'armoryBtn isGold', `一键领取 (${claimable.length})`);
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
      rightAct.appendChild(claimAllBtn);
    }

    headBar.append(leftStats, rightAct);

    // 卷轴横向里程碑牌 + 底部连续鎏金进度铁轨（忠实还原荣耀大道概念图）
    const scroller = el('div', 'roadScroller');
    const stageTrack = el('div', 'roadTrackStage');
    const cardsRow = el('div', 'roadCardsRow');

    for (const m of TROPHY_MILESTONES) {
      const reached = opts.meta.isMilestoneReached(m.id);
      const claimed = opts.meta.isMilestoneClaimed(m.id);
      const canClaim = reached && !claimed;

      const plaque = el('div', 'roadNode');
      plaque.dataset.roadNode = m.id;
      plaque.classList.toggle('isReached', reached);
      plaque.classList.toggle('isClaimed', claimed);
      plaque.classList.toggle('isClaimable', canClaim);
      plaque.classList.toggle('isLocked', !reached);

      const cupTitle = el('strong', 'roadPlaqueCup', `${m.trophies}杯`);
      const arenaSub = el(
        'span',
        m.arenaBanner ? 'roadPlaqueArena isMajor' : 'roadPlaqueArena',
        m.arenaBanner ?? (m.kind === 'hero' ? '新英雄解锁' : m.kind === 'tech' ? '段位训练' : '荣誉冠冕'),
      );
      const squareIcon = makeRoadSquareIcon(m, claimed, reached);

      let bottomSlot: HTMLElement;
      if (canClaim) {
        const btn = el('button', 'roadClaimGoldBtn', '可领取');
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
        bottomSlot = btn;
      } else {
        bottomSlot = el('strong', 'roadPlaqueRewardName', m.title);
      }

      const pointer = el('span', 'roadPlaquePointer');
      plaque.append(cupTitle, arenaSub, squareIcon, bottomSlot, pointer);
      cardsRow.appendChild(plaque);
    }

    // 底部连续鎏金进度条（左端菱形枪尖 + 节点锁扣徽章）
    const railContainer = el('div', 'roadRailContainer');
    const spearFinial = el('span', 'roadRailFinial');
    const railBar = el('div', 'roadRailBar');
    const railFill = el('div', 'roadRailFill');
    railFill.style.width = `${computeRailFillPercent(state.bestTrophies)}%`;
    railBar.appendChild(railFill);

    const railNodes = el('div', 'roadRailNodes');
    for (const m of TROPHY_MILESTONES) {
      const reached = opts.meta.isMilestoneReached(m.id);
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
    board.appendChild(sheet);
    stageBody.appendChild(board);
  };

  const formatClearSec = (sec: number): string => {
    if (!sec || sec <= 0) {
      return '--:--';
    }
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const renderCampaignTab = (): void => {
    const state = opts.meta.getState();
    const chapter = campaignChapterById(selectedChapterId);
    const rec = state.pveRecords[chapter.id];

    const board = el('div', 'lobbyOakBoard');
    const sheet = el('div', 'lobbyParchmentInner isCampaign');

    // 左列：英雄传记章节目录（第一章钩刺 / 第二章磁环 / 第三章钉壳）
    const listCol = el('aside', 'campaignListCol');
    listCol.appendChild(el('div', 'armoryColTitle', '英雄列传战役 · 免解锁试炼'));

    const chList = el('div', 'campaignChapterList');
    for (const item of CAMPAIGN_CHAPTERS) {
      const itemRec = state.pveRecords[item.id];
      const row = el('button', 'campaignChapterItem');
      row.type = 'button';
      row.dataset.campaignChapter = item.id;
      row.classList.toggle('isSelected', item.id === chapter.id);
      row.classList.toggle('isLocked', !item.available);

      const avWrap = el('span', 'armoryAvatarWrap');
      avWrap.appendChild(makeImg(heroAvatarUrl(item.hero), 'armoryAvatarImg', heroZh(item.hero)));

      const meta = el('span', 'campaignItemMeta');
      meta.append(
        el('strong', 'campaignItemTitle', `${item.chapterNum} · ${item.title}`),
        el('span', 'campaignItemSub', `指定英雄：${heroZh(item.hero)}`),
      );

      const statusChip = el(
        'span',
        item.available
          ? itemRec?.bestGrade
            ? 'campaignStatusChip isCleared'
            : 'campaignStatusChip isOpen'
          : 'campaignStatusChip isSoon',
        item.available ? (itemRec?.bestGrade ? `${itemRec.bestGrade}级` : '可出征') : '筹备中',
      );

      row.append(avWrap, meta, statusChip);
      row.addEventListener('click', (ev) => {
        ev.preventDefault();
        selectedChapterId = item.id;
        render();
      });
      chList.appendChild(row);
    }
    listCol.appendChild(chList);

    // 右列：当前章节三幕新颖关卡说明、指定英雄特质与出征按钮
    const detailCol = el('section', 'campaignDetailCol');

    const heroHeader = el('div', 'campaignHeroHeader');
    const standeeBox = el('div', 'campaignStandeeBox');
    standeeBox.appendChild(
      makeImg(heroStandeeUrl(chapter.hero), 'campaignStandeeImg', heroZh(chapter.hero)),
    );

    const headInfo = el('div', 'campaignHeadInfo');
    const topLine = el('div', 'campaignTitleRow');
    topLine.append(
      el('span', 'campaignChapterBadge', chapter.chapterNum),
      el('h2', 'campaignDetailTitle', chapter.title),
      el('span', 'campaignHeroDesignation', `指定出战：${heroZh(chapter.hero)}`),
    );

    const subtitleEl = el('p', 'campaignDetailSub', chapter.subtitle);
    const traitBanner = el('div', 'campaignTraitRibbon', `★ ${chapter.traitNote}`);

    const recLine = el(
      'div',
      'campaignRecordRow',
      rec && rec.clears > 0
        ? `最佳评级：${rec.bestGrade} 级 · 最快用时 ${formatClearSec(rec.bestTimeSec)} · 累计破关 ${rec.clears} 次`
        : '最佳战绩：尚未破关（通关不扣荣耀杯，胜利推进皇冠宝箱）',
    );

    headInfo.append(topLine, subtitleEl, traitBanner, recLine);
    heroHeader.append(standeeBox, headInfo);

    // 三幕不重复关卡机制卡片排
    const actsGrid = el('div', 'campaignActsGrid');
    for (const act of chapter.acts) {
      const actCard = el('div', 'campaignActCard');
      actCard.append(
        el('span', 'campaignActBadge', act.badge),
        el('strong', 'campaignActTitle', act.title),
        el('p', 'campaignActDesc', act.desc),
      );
      actsGrid.appendChild(actCard);
    }

    // 本章默认指定英雄五技能特配一览条（直观展现关卡如何呼应英雄特质）
    const loadoutBar = el('div', 'campaignLoadoutStrip');
    loadoutBar.appendChild(
      el(
        'span',
        'campaignLoadoutLabel',
        `本章特配战技（${heroZh(chapter.hero)} · 免解锁满训）：`,
      ),
    );
    const loadoutPills = el('div', 'campaignLoadoutPills');
    const cSlots: readonly SkillSlot[] = [1, 2, 3, 4, 5];
    for (const sNum of cSlots) {
      const ov = lobbySkillOverview(chapter.hero, sNum);
      const pill = el('span', sNum === 5 ? 'campaignSkillChip isUlt' : 'campaignSkillChip');
      pill.append(
        makeImg(skillIconUrl(chapter.hero, sNum), 'campaignSkillChipImg', ov.name),
        el('strong', 'campaignSkillChipName', `${sNum === 5 ? '必杀' : `${sNum}技`}·${ov.name}`),
      );
      if (sNum <= 4 && chapter.hero === 'hook') {
        pill.appendChild(el('span', 'campaignSkillChipStar', '★满训'));
      }
      loadoutPills.appendChild(pill);
    }
    loadoutBar.appendChild(loadoutPills);

    // 底部出征操作栏
    const footerBar = el('div', 'campaignActionRow');
    const launchBtn = el(
      'button',
      chapter.available ? 'campaignLaunchBtn' : 'campaignLaunchBtn isDisabled',
    );
    launchBtn.type = 'button';
    launchBtn.dataset.lobbyAction = 'start-campaign';
    launchBtn.dataset.campaignId = chapter.id;
    launchBtn.textContent = chapter.available
      ? `单骑出征 · ${chapter.chapterNum}（${heroZh(chapter.hero)}）`
      : `${chapter.chapterNum}（${heroZh(chapter.hero)}篇）筹备中 · 请先挑战第一章`;
    launchBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (!chapter.available) {
        showToast(`${chapter.chapterNum}「${chapter.title}」正在筹备，请先体验第一章·钩刺篇！`);
        return;
      }
      opts.onStartCampaign?.(chapter.id);
    });
    footerBar.appendChild(launchBtn);

    detailCol.append(heroHeader, actsGrid, loadoutBar, footerBar);
    sheet.append(listCol, detailCol);
    board.appendChild(sheet);
    stageBody.appendChild(board);
  };

  const renderBottomTabs = (): void => {
    const claimCount = opts.meta.claimableMilestones().length;
    const tabs: readonly { id: LobbyTabId; label: string; badge?: number }[] = [
      { id: 'play', label: '匹配出战' },
      { id: 'campaign', label: '英雄战役' },
      { id: 'knights', label: '骑士与训练' },
      { id: 'road', label: '荣耀大道', badge: claimCount },
    ];
    navBar.replaceChildren();
    for (const item of tabs) {
      const btn = el('button', 'lobbyParchmentTab');
      btn.type = 'button';
      btn.dataset.lobbyNav = item.id;
      btn.classList.toggle('isOn', activeTab === item.id);
      btn.appendChild(el('span', 'lobbyTabLabel', item.label));
      if (item.badge && item.badge > 0) {
        btn.appendChild(el('span', 'lobbyGoldOrbBadge', String(item.badge)));
      }
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        openSkillSlot = null;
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
    renderTopBeam();
    stageBody.replaceChildren();
    if (activeTab === 'play') {
      renderPlayTab();
    } else if (activeTab === 'campaign') {
      renderCampaignTab();
    } else if (activeTab === 'knights') {
      renderKnightsTab();
    } else {
      renderRoadTab();
    }
    renderBottomTabs();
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
      openSkillSlot = null;
      inspectHero = opts.getHero();
      visible = true;
      root.classList.add('isOn');
      render();
    },
    hide() {
      openSkillSlot = null;
      visible = false;
      root.classList.remove('isOn');
    },
    isVisible: () => visible,
    setTab(tab) {
      openSkillSlot = null;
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
