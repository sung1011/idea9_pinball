import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import {
  crownChestIconUrl,
  heroAvatarUrl,
  heroStandeeUrl,
  tournamentCrestUrl,
} from '../heroes/heroAvatars';
import { lobbySkillOverview, skillShorts, ultShort } from '../heroes/kitLabels';
import { skillIconUrl } from '../heroes/skillIcons';
import type { SkillSlot } from '../input/actionTypes';
import { heroTechSlots } from '../core/heroTechSlots';
import { MATCH_MODE_LABEL } from '../core/matchMode';
import type { MetaStore } from '../core/metaSave';
import {
  CHEST_SLOT_COUNT,
  CROWN_CHEST_TARGET,
  DOUBLE_VOUCHER_BONUS,
  PVP_CHOICE_UNLOCK_ORDER,
  TROPHY_MILESTONES,
  allHeroesRankOrder,
  arenaFloorFor,
  arenaForTrophies,
  crownChestGoldForArena,
  isPvpUnlockChoice,
  milestoneById,
  milestoneForHeroSkill,
  milestoneForTech,
  nextArenaFor,
  pvpChoiceLabel,
  pvpModeBrief,
  type ArenaTier,
  type LobbyModeChoice,
  type PvpUnlockChoice,
  type TrophyMilestone,
} from '../core/rankSystem';
import {
  CAMPAIGN_CHAPTERS,
  campaignChapterById,
  campaignChapterForHero,
  type CampaignChapterId,
} from '../core/pveTypes';
import {
  DEFAULT_ROSTER_SKILL_SLOT,
  KNIGHT_ROSTER_SKILL_ORDER,
  SKILL_DEMO_SPECS,
} from '../core/skillDemoScripts';
import type { LobbySkillDemoBridge } from '../render/skillDemoSandbox';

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
  onStartTutorial?: () => void;
  onOpenHelp: (inspectMode?: LobbyModeChoice) => void;
  onOpenSettings: () => void;
  onChanged?: () => void;
  skillDemo?: LobbySkillDemoBridge;
};

const HERO_MOUNT_TAG: Record<HeroId, string> = {
  hook: '纯白重装战马 · 先锋突击骑士',
  ring: '霜灰星角灵鹿 · 司南控场术士',
  chain: '白金皇家狮鹫 · 圣链裁决祭司',
  nail: '黑铁重甲战猪 · 破甲矮人铁卫',
  arc: '暗夜流线黑豹 · 雷影双刃刺客',
  well: '高地盘角战羊 · 荒原套索猎手',
  mirror: '水晶镜甲独角兽 · 棱镜圣堂女骑',
  quake: '玄甲熔岩战犀 · 裂岳破城巨锤',
  gale: '苍岚青羽风驹 · 驭风双镰游骑',
};

const HERO_BIO_INTRO: Record<HeroId, string> = {
  hook: '王城先锋重骑统领，驾驭披甲白马冲锋陷阵。擅长以远距倒钩长矛强行抓捕核心敌骑，衔接迅猛三连刺、举盾猛冲与蓄势爆发一举撕裂阵线。',
  ring: '北境司南星象术士，与霜灰灵鹿共鸣控场。以随身辉环减速灼敌、磁力斥波震退撞墙，更能借边墙超导疾行与囚环沉磁井主宰团战地形。',
  chain: '圣堂白金狮鹫祭司，执掌生命与破魔双极圣链。既可立起圣链信标与援勾护友，亦可粘附敌骑虹吸生命、释放破魔沉默并以均血结界一锤定音。',
  nail: '铁炉堡赤髯重甲铁卫，骑乘黑铁战猪横冲直撞。身披甲垒减伤回血、架起刺盾反震来敌，配合重盾顶冲与钉锚定身碎甲正面碾压一切强敌。',
  arc: '暗夜雷影猎豹刺客，来去如电的斩首猎手。可布下雷影信标远距折跃、侧闪瞬移绕背突刺，以虚影无伤穿阵并化身千雷残影收割战场。',
  well: '高地荒原盘角羊猎手，精于立桩布阵的战术大师。砸下索桩封路反震、双心共振连环索爆，更能跨场与索桩移形换位、张开天罗巨网缚敌。',
  mirror: '棱镜圣堂水晶女圣骑，以圣镜化守为攻。开启折光减伤蓄满反照账本，架设圣镜壁反弹敌骑并折射广域棱镜光束，满账齐射毁天灭地。',
  quake: '北境裂岳重装战锤统领，跨乘披挂黑曜玄甲的熔岩战犀。挥舞动量摆锤与裂地冲击一击轰碎敌方镜壁索桩，腾空踏岳跨越矮柱封锁，以陨星贯阵撞墙轰出毁灭余震。',
  gale: '苍岚风峡的高阶驭风女游骑，驾驭踏风疾行的青羽风驹。投出回旋巨镰穿风增幅并骑马接刃刷步，铺设顺风滑轨破限疾驰、随刀燕返切阵，召唤游走龙卷与暴风骑阵席卷全场。',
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
  if (!src) {
    img.hidden = true;
    return img;
  }
  img.onerror = () => {
    img.hidden = true;
  };
  img.src = src;
  return img;
}

function skillFallbackGlyph(hero: HeroId, slot: SkillSlot): string {
  if (slot === 5) {
    return ultShort(hero).slice(0, 2);
  }
  return skillShorts(hero)[slot - 1] ?? String(slot);
}

function mountSkillIcon(
  box: HTMLElement,
  src: string,
  imgClass: string,
  hero: HeroId,
  slot: SkillSlot,
  alt: string,
): void {
  const fallback = el(
    'span',
    slot === 5 ? 'lobbySkillIconFallback isUlt' : 'lobbySkillIconFallback',
    skillFallbackGlyph(hero, slot),
  );
  fallback.setAttribute('aria-hidden', 'true');
  if (!src) {
    box.appendChild(fallback);
    return;
  }
  fallback.hidden = true;
  const img = document.createElement('img');
  img.className = imgClass;
  img.alt = alt;
  img.draggable = false;
  img.decoding = 'async';
  img.onerror = () => {
    img.hidden = true;
    fallback.hidden = false;
  };
  img.src = src;
  box.append(img, fallback);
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

function makeNewBadge(variant = ''): HTMLSpanElement {
  const badge = el('span', variant ? `lobbyNewBadge ${variant}` : 'lobbyNewBadge', 'New');
  badge.setAttribute('aria-hidden', 'true');
  return badge;
}

function goldCoinSvg(size = 20): string {
  return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="14" cy="14" r="12" fill="#E69A10" stroke="#24150B" stroke-width="2.4"/>
    <circle cx="14" cy="13.5" r="9.4" fill="#FFD95E" stroke="#A66506" stroke-width="1.4"/>
    <path d="M14 7.8 L17.6 13.5 L14 19.2 L10.4 13.5 Z" fill="#FFF4B8" stroke="#8C5204" stroke-width="1.5" stroke-linejoin="round"/>
  </svg>`;
}

const BATTLE_CHEST_PALETTES: readonly { lid: string; body: string; band: string; gem: string }[] = [
  { lid: '#B97A3E', body: '#855123', band: '#D6A448', gem: '#8FE06C' },
  { lid: '#8F6438', body: '#614020', band: '#B8C4D0', gem: '#F0B642' },
  { lid: '#7B93AB', body: '#52687E', band: '#E2ECF5', gem: '#7CD4FF' },
  { lid: '#C84B2A', body: '#8D2D16', band: '#F5C445', gem: '#FFE278' },
  { lid: '#9B2E54', body: '#691936', band: '#F7CE56', gem: '#FF9AD5' },
  { lid: '#D49E1A', body: '#9B6B0A', band: '#FFF0A0', gem: '#7CF8FF' },
];

function battleChestSvg(arenaIndex: number, empty = false): string {
  if (empty) {
    return `<svg viewBox="0 0 36 32" width="24" height="21" aria-hidden="true">
      <rect x="4" y="9" width="28" height="19" rx="4" fill="none" stroke="rgba(226,205,168,0.34)" stroke-width="2" stroke-dasharray="3 2.5"/>
      <path d="M4 15 H32" stroke="rgba(226,205,168,0.26)" stroke-width="1.6"/>
    </svg>`;
  }
  const pal = BATTLE_CHEST_PALETTES[Math.max(0, Math.min(BATTLE_CHEST_PALETTES.length - 1, arenaIndex))];
  return `<svg viewBox="0 0 36 32" width="25" height="22" aria-hidden="true">
    <path d="M5 13 C5 8 9 5.5 18 5.5 C27 5.5 31 8 31 13 Z" fill="${pal.lid}" stroke="#23140A" stroke-width="2.3" stroke-linejoin="round"/>
    <rect x="5" y="13" width="26" height="14.5" rx="3" fill="${pal.body}" stroke="#23140A" stroke-width="2.3"/>
    <rect x="15" y="5.5" width="6" height="22" fill="${pal.band}" stroke="#23140A" stroke-width="1.8"/>
    <rect x="5" y="12" width="26" height="3.2" fill="${pal.band}" stroke="#23140A" stroke-width="1.6"/>
    <circle cx="18" cy="14.5" r="2.6" fill="${pal.gem}" stroke="#23140A" stroke-width="1.5"/>
  </svg>`;
}

function formatChestCountdown(remainSec: number): string {
  const safe = Math.max(0, Math.ceil(remainSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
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
    <path d="M26 24 L76 24 L82 94 L52 108 L40 85 Z" fill="${pal.flank}" stroke="#23140A" stroke-width="3" stroke-linejoin="round"/>
    <path d="M224 24 L174 24 L168 94 L198 108 L210 85 Z" fill="${pal.flank}" stroke="#23140A" stroke-width="3" stroke-linejoin="round"/>
    <path d="M46 46 L68 78 M68 46 L46 78" stroke="#D8E2EC" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
    <path d="M188 50 C196 46 204 52 203 62 L198 76 L184 74 L187 60 Z" fill="#D8E2EC" opacity="0.6"/>
    <rect x="34" y="13" width="182" height="10" rx="4" fill="#7C4E25" stroke="#23140A" stroke-width="2.8"/>
    <polygon points="34,10 20,18 34,26" fill="#D99F26" stroke="#23140A" stroke-width="2.6" stroke-linejoin="round"/>
    <polygon points="216,10 230,18 216,26" fill="#D99F26" stroke="#23140A" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M68 11 H182 L175 118 L150 136 L138 118 L125 138 L112 118 L100 136 L75 118 Z" fill="${pal.trim}" stroke="#23140A" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M75 14 H175 L169 112 L149 127 L138 110 L125 128 L112 110 L101 127 L81 112 Z" fill="url(#bannerCloth)" stroke="#23140A" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M97 38 L125 32 L153 38 L150 76 C148 93 136 103 125 109 C114 103 102 93 100 76 Z" fill="url(#shieldSplitL)" stroke="#23140A" stroke-width="3" stroke-linejoin="round"/>
    <path d="M125 35 L150 40 L147.5 75 C145.5 90 135 99 125 105 Z" fill="${pal.clothMain}" opacity="0.88"/>
    <path d="M102 42 L125 37 L148 42 L145.5 75 C143.8 89 134 97.5 125 103 C116 97.5 106.2 89 104.5 75 Z" fill="none" stroke="#23140A" stroke-width="2"/>
    <path d="M114 60 C114 50 136 50 136 60 L138 78 L125 86 L112 78 Z" fill="#F4C23A" stroke="#23140A" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M116 65 H134 M125 60 V81" stroke="#23140A" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

/** 皇家比武主大厅：匹配出战（钩刺与PvP初始解锁） / 英雄战役（免解锁满配试炼） / 骑士名册（介绍+技能+荣耀大道跳转） / 荣耀大道（其余骑士与强化解锁+全节点点击悬浮窗）。 */
export function createLobbyView(host: HTMLElement, opts: LobbyViewOpts): LobbyView {
  let activeTab: LobbyTabId = 'play';
  let inspectHero: HeroId = opts.getHero();
  let inspectSkillSlot: SkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
  let inspectModeChoice: PvpUnlockChoice | null = null;
  let selectedChapterId: CampaignChapterId = 'ch1_hook';
  let openSkillSlot: SkillSlot | null = null;
  let openRoadMilestoneId: string | null = null;
  let focusedRoadMilestoneId: string | null = null;
  let pendingScrollRoadId: string | null = null;
  let savedRoadScrollLeft = 0;
  let visible = false;
  let toastMsg = '';
  let toastTimer = 0;
  let activeHeroSwitch: { hero: HeroId; dir: -1 | 1 } | null = null;
  let switchAnimTimer = 0;
  let crownBurstTimer = 0;
  let goldPulseActive = false;
  let goldPulseTimer = 0;

  const clearHeroSwitchAnim = (): void => {
    activeHeroSwitch = null;
    if (switchAnimTimer) {
      window.clearTimeout(switchAnimTimer);
      switchAnimTimer = 0;
    }
  };

  const clearCrownBurstAnim = (): void => {
    if (crownBurstTimer) {
      window.clearTimeout(crownBurstTimer);
      crownBurstTimer = 0;
    }
    if (goldPulseTimer) {
      window.clearTimeout(goldPulseTimer);
      goldPulseTimer = 0;
    }
    goldPulseActive = false;
  };

  const root = el('div', 'lobbyRoot');
  root.setAttribute('data-touch-control', '');
  root.dataset.lobbyTab = activeTab;

  const topBeam = el('header', 'lobbyTopBeam');
  const stageBody = el('main', 'lobbyStageBody');
  const bottomBeam = el('footer', 'lobbyBottomBeam');
  const navBar = el('nav', 'lobbyTabsRow');
  navBar.setAttribute('aria-label', '大厅分页');
  bottomBeam.appendChild(navBar);

  const crownBurstEl = el('div', 'lobbyCrownAutoBurst');
  crownBurstEl.setAttribute('aria-live', 'polite');
  crownBurstEl.dataset.crownAutoAnim = '1';

  const toastEl = el('div', 'lobbyToast');
  toastEl.setAttribute('aria-live', 'polite');

  root.append(topBeam, stageBody, bottomBeam, crownBurstEl, toastEl);
  host.appendChild(root);

  const playCrownAutoBurstAnim = (info: {
    totalGold: number;
    totalVouchers: number;
    titlesUnlocked: readonly string[];
  }): void => {
    if (crownBurstTimer) {
      window.clearTimeout(crownBurstTimer);
      crownBurstTimer = 0;
    }
    crownBurstEl.replaceChildren();
    crownBurstEl.dataset.goldGranted = String(info.totalGold);
    crownBurstEl.dataset.vouchersGranted = String(info.totalVouchers);

    const backdrop = el('span', 'crownAutoBackdropGlow');
    const sunburst = el('span', 'crownAutoSunburst');
    const coinsField = el('div', 'crownAutoCoinsField');
    const coinCount = 12;
    for (let i = 0; i < coinCount; i += 1) {
      const ang = (i / coinCount) * Math.PI * 2 - Math.PI * 0.5;
      const dist = 88 + (i % 3) * 26;
      const dx = Math.round(Math.cos(ang) * dist);
      const dy = Math.round(Math.sin(ang) * dist * 0.76 - 14);
      const coin = el('span', 'crownAutoFlyCoin');
      coin.style.setProperty('--coin-dx', `${dx}px`);
      coin.style.setProperty('--coin-dy', `${dy}px`);
      coin.style.setProperty('--coin-delay', `${(i % 4) * 45}ms`);
      coin.innerHTML = goldCoinSvg(20);
      coinsField.appendChild(coin);
    }

    const stageCard = el('div', 'crownAutoStageCard');
    const ribbon = el(
      'span',
      'crownAutoRibbon',
      `★ 皇冠宝箱满 ${CROWN_CHEST_TARGET}/${CROWN_CHEST_TARGET} 自动开启 ★`,
    );
    const chestWrap = el('div', 'crownAutoChestWrap');
    chestWrap.appendChild(makeImg(crownChestIconUrl(), 'crownAutoChestImg', '皇冠宝箱开启'));

    const rewardRow = el('div', 'crownAutoRewardRow');
    const bigCoin = el('span', 'crownAutoBigCoin');
    bigCoin.innerHTML = goldCoinSvg(26);
    rewardRow.append(bigCoin, el('strong', 'crownAutoGoldText', `金币 +${info.totalGold}`));

    const bonusText =
      info.titlesUnlocked.length > 0
        ? `双倍奖杯券 +${info.totalVouchers} · 新称号「${info.titlesUnlocked.join(' / ')}」`
        : `双倍奖杯券 +${info.totalVouchers} · 金币已直接入账`;
    const subLine = el('span', 'crownAutoBonusSub', bonusText);

    stageCard.append(ribbon, chestWrap, rewardRow, subLine);
    crownBurstEl.append(backdrop, sunburst, coinsField, stageCard);

    crownBurstEl.classList.remove('isPlaying');
    void crownBurstEl.offsetWidth;
    crownBurstEl.classList.add('isPlaying');
    crownBurstTimer = window.setTimeout(() => {
      crownBurstEl.classList.remove('isPlaying');
      crownBurstTimer = 0;
    }, 2650);
  };

  /** 出战斗返回大厅时自动判定皇冠宝箱是否满 3 次：满则无需点击直接发大量金币并播放开箱动画。 */
  const drainAndAnimateAutoCrownChest = (): boolean => {
    if (opts.meta.getState().crownProgress < CROWN_CHEST_TARGET) {
      return false;
    }
    let totalGold = 0;
    let totalVouchers = 0;
    let openedCount = 0;
    const titlesUnlocked: string[] = [];
    while (opts.meta.getState().crownProgress >= CROWN_CHEST_TARGET) {
      const got = opts.meta.openCrownChest();
      if (!got.ok) {
        break;
      }
      openedCount += 1;
      totalGold += got.goldGranted;
      totalVouchers += got.voucherGranted;
      if (got.bonusTitle) {
        titlesUnlocked.push(got.bonusTitle);
      }
    }
    if (openedCount <= 0) {
      return false;
    }
    goldPulseActive = true;
    if (goldPulseTimer) {
      window.clearTimeout(goldPulseTimer);
    }
    goldPulseTimer = window.setTimeout(() => {
      goldPulseActive = false;
      goldPulseTimer = 0;
      const plaque = topBeam.querySelector<HTMLElement>('.lobbyGoldPlaque');
      plaque?.classList.remove('isGoldGainPulse');
    }, 1600);
    opts.onChanged?.();
    render();
    playCrownAutoBurstAnim({ totalGold, totalVouchers, titlesUnlocked });
    return true;
  };

  root.addEventListener('click', (ev) => {
    const target = ev.target;
    if (openSkillSlot !== null) {
      const keepSkill =
        target instanceof Element &&
        (target.closest('.lobbySkillPopover') || target.closest('.lobbyHexBadge'));
      if (!keepSkill) {
        clearHeroSwitchAnim();
        openSkillSlot = null;
        render();
        return;
      }
    }
    if (openRoadMilestoneId !== null) {
      const keepRoad =
        target instanceof Element &&
        (target.closest('.roadMilestonePopover') ||
          target.closest('.roadNode') ||
          target.closest('[data-goto-road-milestone]'));
      if (!keepRoad) {
        openRoadMilestoneId = null;
        focusedRoadMilestoneId = null;
        render();
      }
    }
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

  const jumpToRoadMilestone = (milestoneId: string): void => {
    openSkillSlot = null;
    activeTab = 'road';
    focusedRoadMilestoneId = milestoneId;
    openRoadMilestoneId = milestoneId;
    pendingScrollRoadId = milestoneId;
    render();
  };

  const jumpToCampaignChapter = (chapterId: CampaignChapterId): void => {
    openSkillSlot = null;
    openRoadMilestoneId = null;
    focusedRoadMilestoneId = null;
    selectedChapterId = chapterId;
    activeTab = 'campaign';
    render();
  };

  const renderTopBeam = (): void => {
    const state = opts.meta.getState();
    const arena = arenaForTrophies(state.trophies);
    const next = nextArenaFor(state.trophies);
    const chestReady = state.crownProgress >= CROWN_CHEST_TARGET;

    topBeam.replaceChildren();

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

    const rightControls = el('div', 'lobbyTopControls');

    const goldBtn = el(
      'button',
      goldPulseActive ? 'lobbyGoldPlaque isGoldGainPulse' : 'lobbyGoldPlaque',
    );
    goldBtn.type = 'button';
    goldBtn.dataset.lobbyAction = 'open-road-gold';
    goldBtn.title = '金币余额（PvP 获胜宝箱与皇冠宝箱产出 · 用于解锁荣耀大道节点）';
    const coinIcon = el('span', 'lobbyGoldCoinIcon');
    coinIcon.innerHTML = goldCoinSvg(20);
    const goldText = el('span', 'lobbyGoldText');
    goldText.append(
      el('span', 'lobbyGoldLabel', '金币'),
      el('strong', 'lobbyGoldNum', String(state.gold)),
    );
    goldBtn.append(coinIcon, goldText);
    goldBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      openSkillSlot = null;
      activeTab = 'road';
      render();
    });
    rightControls.appendChild(goldBtn);

    const expectedCrownGold = crownChestGoldForArena(arena.index);
    const chestBtn = el('button', chestReady ? 'lobbyChestPlaque isReady' : 'lobbyChestPlaque');
    chestBtn.type = 'button';
    chestBtn.dataset.lobbyAction = 'open-chest';
    chestBtn.title = `满 ${CROWN_CHEST_TARGET} 枚皇冠出战斗后自动开箱，直接获得 ${expectedCrownGold} 金币与双倍奖杯券`;
    const chestImg = makeImg(crownChestIconUrl(), 'lobbyChestArt', '皇冠宝箱');
    const chestText = el('span', 'lobbyChestText');
    chestText.append(
      el('strong', 'lobbyChestTitle', '皇冠宝箱'),
      el('span', 'lobbyChestCount', `${state.crownProgress}/${CROWN_CHEST_TARGET}`),
    );
    chestBtn.append(chestImg, chestText);
    chestBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (opts.meta.getState().crownProgress >= CROWN_CHEST_TARGET) {
        drainAndAnimateAutoCrownChest();
        return;
      }
      showToast(
        `皇冠宝箱进度 ${state.crownProgress}/${CROWN_CHEST_TARGET} · 满 ${CROWN_CHEST_TARGET} 次出战斗后自动开箱，直接发放 ${expectedCrownGold} 金币！`,
      );
    });
    rightControls.appendChild(chestBtn);

    if (state.doubleVoucherCount > 0) {
      const voucher = el('span', 'lobbyVoucherSeal', `双倍券 ×${state.doubleVoucherCount}`);
      voucher.title = `下场排位胜局额外 +${DOUBLE_VOUCHER_BONUS} 荣耀杯`;
      rightControls.appendChild(voucher);
    }

    const tutIsNew = opts.meta.isTutorialNew();
    const tutWrap = el('div', 'lobbyTutorialWrap');
    const tutBtn = el(
      'button',
      tutIsNew ? 'lobbyTutorialBtn isRecommended' : 'lobbyTutorialBtn',
    );
    tutBtn.type = 'button';
    tutBtn.dataset.lobbyAction = 'start-tutorial';
    tutBtn.dataset.isNew = tutIsNew ? '1' : '0';
    tutBtn.title = '【钩刺】五技与快捷键 1–5 + 鼠标瞄准操作引导';
    tutBtn.appendChild(el('span', 'lobbyTutorialLabel', '新手引导'));
    if (tutIsNew) {
      tutBtn.appendChild(makeNewBadge('isTutorialBadge'));
    }
    const triggerTutorial = (ev: Event): void => {
      ev.preventDefault();
      ev.stopPropagation();
      opts.meta.markTutorialSeen();
      if (opts.onStartTutorial) {
        opts.onStartTutorial();
      } else {
        render();
      }
    };
    tutBtn.addEventListener('click', triggerTutorial);
    tutWrap.appendChild(tutBtn);

    if (tutIsNew && activeTab === 'play') {
      const guideTip = el('button', 'lobbyTutorialGuideTip');
      guideTip.type = 'button';
      guideTip.dataset.tutorialGuide = '1';
      guideTip.setAttribute('aria-label', '点击进入新手引导');
      const pointerRow = el('span', 'lobbyTutorialGuideMain');
      pointerRow.append(
        el('span', 'lobbyTutorialGuideHand', '☝'),
        el('strong', 'lobbyTutorialGuideTitle', '新手推荐：点此 1 分钟上手操作'),
      );
      const subRow = el('span', 'lobbyTutorialGuideSub', '亦可直接点下方「开始匹配」对战');
      guideTip.append(pointerRow, subRow);
      guideTip.addEventListener('click', triggerTutorial);
      tutWrap.appendChild(guideTip);
    }
    rightControls.appendChild(tutWrap);

    const helpBtn = el('button', 'lobbySquareBtn', '?');
    helpBtn.type = 'button';
    helpBtn.setAttribute('aria-label', '怎么玩');
    helpBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenHelp(inspectModeChoice ?? opts.meta.getState().preferredMode);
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
   * - 未解锁：保持当前出战英雄不变，并提示前往英雄战役逐章解锁对应骑士。
   */
  const tryPickBattleHero = (id: HeroId, hintDir?: -1 | 1): void => {
    const unlocked = opts.meta.isHeroUnlocked(id);
    if (unlocked) {
      opts.meta.markHeroSeen(id);
      const prevHero = opts.getHero();
      if (prevHero !== id) {
        openSkillSlot = null;
        const ordered = allHeroesRankOrder();
        const prevIdx = ordered.indexOf(prevHero);
        const nextIdx = ordered.indexOf(id);
        let resolvedDir: -1 | 1 = hintDir ?? 1;
        if (hintDir === undefined && prevIdx >= 0 && nextIdx >= 0 && ordered.length > 0) {
          const diff = (nextIdx - prevIdx + ordered.length) % ordered.length;
          resolvedDir = diff <= ordered.length / 2 ? 1 : -1;
        }
        activeHeroSwitch = { hero: id, dir: resolvedDir };
        if (switchAnimTimer) {
          window.clearTimeout(switchAnimTimer);
        }
        switchAnimTimer = window.setTimeout(() => {
          activeHeroSwitch = null;
          switchAnimTimer = 0;
        }, 480);
      }
      inspectHero = id;
      opts.onPickHero(id);
      render();
      return;
    }
    const ch = campaignChapterForHero(id);
    if (!ch.available) {
      showToast(`「${heroZh(id)}」未解锁 · 对应「英雄战役 · ${ch.chapterNum}」试炼筹备中`);
    } else if (!opts.meta.isPveUnlocked()) {
      showToast(`「${heroZh(id)}」未解锁 · 先完成 1 局「破阵擂台」开启「英雄战役」，再逐章通关至${ch.chapterNum}「${ch.title}」解锁`);
    } else {
      showToast(`「${heroZh(id)}」未解锁 · 请在「英雄战役」逐章通关至${ch.chapterNum}「${ch.title}」解锁`);
    }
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
    const unlockedList = opts.meta.unlockedHeroes();
    const pvpUnlocked = opts.meta.isPvpUnlocked();
    const equippedHero = opts.getHero();
    const showHero: HeroId =
      pvpUnlocked && opts.meta.isHeroUnlocked(equippedHero) ? equippedHero : (unlockedList[0] ?? 'hook');

    const grid = el('div', 'lobbyPlayStage');

    // ========== 左列：展开羊皮卷轴展台 + 英雄头像轮盘与技能六角徽章 ==========
    const leftCol = el('section', 'lobbyLeftShowcase');
    const switchingNow = activeHeroSwitch !== null && activeHeroSwitch.hero === showHero;
    if (switchingNow && activeHeroSwitch) {
      leftCol.classList.add('isHeroSwitching');
      leftCol.dataset.switchDir = activeHeroSwitch.dir > 0 ? 'next' : 'prev';
      leftCol.style.setProperty('--switch-dx', String(activeHeroSwitch.dir));
    }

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
      pvpUnlocked
        ? el('span', 'lobbyScrollActionTag isReady', `${state.equippedTitle} · 出战就绪`)
        : el('span', 'lobbyScrollActionTag isLocked', '未解锁 · 先闯战役第一章'),
    );

    const standeeWrap = el('div', pvpUnlocked ? 'lobbyStandeeWrap' : 'lobbyStandeeWrap isPreviewLocked');
    const standeeAura = el('span', 'lobbyStandeeAura');
    standeeAura.setAttribute('aria-hidden', 'true');
    const standeeImg = makeImg(heroStandeeUrl(showHero), 'lobbyStandeeImg', `${heroZh(showHero)}与坐骑`);
    standeeWrap.append(standeeAura, standeeImg);

    sheet.append(scrollHeader, standeeWrap);
    scroll.append(rollLeft, sheet, rollRight);

    const heroBar = el('div', 'lobbyHeroBar');
    const ordered = allHeroesRankOrder();
    const centerIdx = Math.max(0, ordered.indexOf(showHero));

    const stepBattleHero = (dir: -1 | 1): void => {
      for (let step = 1; step < ordered.length; step += 1) {
        const cand = ordered[(centerIdx + dir * step + ordered.length * 2) % ordered.length];
        if (opts.meta.isHeroUnlocked(cand)) {
          tryPickBattleHero(cand, dir);
          return;
        }
      }
      const adj = ordered[(centerIdx + dir + ordered.length) % ordered.length];
      tryPickBattleHero(adj, dir);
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

    const avatarStrip = el('div', 'lobbyAvatarCarousel');
    const visibleHeroIds = new Set<HeroId>();
    const offsets = [-2, -1, 0, 1, 2];
    for (const off of offsets) {
      const idx = (centerIdx + off + ordered.length) % ordered.length;
      const id = ordered[idx];
      visibleHeroIds.add(id);
      const unlocked = opts.meta.isHeroUnlocked(id);
      const heroIsNew = unlocked && opts.meta.isHeroNew(id);
      const ch = campaignChapterForHero(id);

      const btn = el('button', 'lobbyAvatarOrb');
      btn.type = 'button';
      btn.dataset.lobbyHero = id;
      btn.dataset.isNew = heroIsNew ? '1' : '0';
      btn.title = unlocked
        ? heroZh(id)
        : ch.available
          ? `${heroZh(id)}（英雄战役 · ${ch.chapterNum}通关解锁）`
          : `${heroZh(id)}（英雄战役 · ${ch.chapterNum}筹备中）`;
      if (off === 0) {
        btn.classList.add('isCenter');
      } else if (Math.abs(off) === 2) {
        btn.classList.add('isEdge');
      }
      if (pvpUnlocked && unlocked && id === showHero) {
        btn.classList.add('isEquipped');
      }
      if (!unlocked) {
        btn.classList.add('isLocked');
      }

      const ringInner = el('span', 'lobbyAvatarInner');
      ringInner.appendChild(makeImg(heroAvatarUrl(id), 'lobbyAvatarImg', heroZh(id)));
      btn.appendChild(ringInner);

      if (!unlocked) {
        const lockEl = el('span', 'lobbyAvatarLock');
        lockEl.innerHTML = padlockSvg(12);
        btn.appendChild(lockEl);
      } else if (heroIsNew) {
        btn.appendChild(makeNewBadge('isOrbBadge'));
      }

      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        tryPickBattleHero(id, off < 0 ? -1 : off > 0 ? 1 : undefined);
      });
      avatarStrip.appendChild(btn);
    }

    const hasOffCarouselNewHero = ordered.some(
      (h) => !visibleHeroIds.has(h) && opts.meta.isHeroNew(h),
    );
    if (hasOffCarouselNewHero) {
      nextBtn.dataset.isNew = '1';
      nextBtn.appendChild(makeNewBadge('isArrowBadge'));
    }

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
      hexBtn.style.setProperty('--skill-stagger', String(slotNum - 1));
      hexBtn.title = isEnhanced ? `${overview.name}（荣耀大道已强化 · 点击查看说明）` : `${overview.name}（点击查看技能说明）`;

      const inner = el('span', 'lobbyHexInner');
      mountSkillIcon(inner, iconUrl, 'lobbyHexImg', showHero, slotNum, overview.name);
      hexBtn.appendChild(inner);

      if (isEnhanced) {
        const star = el('span', 'lobbyHexBoostStar', '★');
        star.setAttribute('aria-hidden', 'true');
        hexBtn.appendChild(star);
      }

      hexBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        clearHeroSwitchAnim();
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
      pop.style.setProperty('--pop-slot-offset', String(openSkillSlot - 3));

      const popHead = el('div', 'lobbySkillPopHead');
      const iconFrame = el('span', 'lobbySkillPopIconFrame');
      mountSkillIcon(
        iconFrame,
        activeIconUrl,
        'lobbySkillPopIcon',
        showHero,
        openSkillSlot,
        activeOverview.name,
      );

      const titleStack = el('div', 'lobbySkillPopTitleCol');
      const nameRow = el('div', 'lobbySkillPopNameRow');
      nameRow.append(
        el('strong', 'lobbySkillPopName', activeOverview.name),
        el('span', 'lobbySkillPopSlotTag', activeOverview.slotLabel),
        el('span', 'lobbySkillPopMetaTag', activeOverview.metaTag),
      );
      titleStack.appendChild(nameRow);
      if (activeEnhanced) {
        titleStack.appendChild(el('span', 'lobbySkillPopBoostChip', '★ 荣耀大道已强化'));
      }

      const closePopBtn = el('button', 'lobbySkillPopClose', '×');
      closePopBtn.type = 'button';
      closePopBtn.setAttribute('aria-label', '关闭技能说明');
      closePopBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        clearHeroSwitchAnim();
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
          el('div', 'lobbySkillPopBoostTitle', `★ 加强说明 · ${mile?.title ?? activeTechSlot.title}`),
          el('p', 'lobbySkillPopBoostText', activeTechSlot.effect),
        );
        pop.appendChild(boostBox);
      }

      hexWrap.appendChild(pop);
    }

    const heroPickerRow = el('div', 'lobbyHeroPickerRow');
    heroPickerRow.append(prevBtn, avatarStrip, nextBtn);

    const skillBarRow = el('div', 'lobbySkillBarRow');
    skillBarRow.appendChild(hexWrap);

    heroBar.append(heroPickerRow, skillBarRow);
    leftCol.append(scroll, heroBar);

    // ========== 右列：垂挂纹章战旗 + 草地胶囊模式条 + 橡木金匾【开始匹配】 + PvE 快捷入口 ==========
    const rightCol = el('section', 'lobbyRightMatch');

    const bannerBox = el('div', 'lobbyBannerBox');
    const svgHolder = el('div', 'lobbyBannerArt');
    svgHolder.innerHTML = hangingArenaBannerSvg(arena);
    const ribbon = el('div', 'lobbyBannerRibbon');
    const ribbonText = !pvpUnlocked
      ? '初入军帐 · 通关战役第一章开启 PvP「破阵擂台」'
      : next
        ? `${arena.name} · 距${next.shortName}差 ${Math.max(0, next.minTrophies - state.trophies)}杯`
        : `${arena.name} · 最高 ${state.bestTrophies}杯`;
    ribbon.appendChild(el('span', 'lobbyBannerRibbonText', ribbonText));
    if (pvpUnlocked && state.winStreak >= 2) {
      ribbon.appendChild(el('span', 'lobbyStreakFlame', `${state.winStreak}连胜`));
    } else if (pvpUnlocked && floor > 0) {
      ribbon.appendChild(el('span', 'lobbyFloorChip', `保底${floor}`));
    }
    bannerBox.append(svgHolder, ribbon);

    const activeChoice: LobbyModeChoice = opts.meta.isPvpChoiceUnlocked(state.preferredMode)
      ? state.preferredMode
      : 'arenaBrawl';
    const shownBriefChoice: PvpUnlockChoice =
      inspectModeChoice ?? (isPvpUnlockChoice(activeChoice) ? activeChoice : 'arenaBrawl');
    const activeBrief = pvpModeBrief(shownBriefChoice);
    const briefUnlocked = pvpUnlocked && opts.meta.isPvpChoiceUnlocked(shownBriefChoice);

    const modeRow = el('div', 'lobbyTurfModeRow');
    const choices: readonly { id: PvpUnlockChoice; label: string; multiKind?: 'fourTeams' | 'bounty8' }[] =
      PVP_CHOICE_UNLOCK_ORDER.map((id) => ({
        id,
        label: pvpChoiceLabel(id),
        multiKind: id === 'fourTeams' ? ('fourTeams' as const) : id === 'bounty8' ? ('bounty8' as const) : undefined,
      }));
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

    for (const [choiceIdx, item] of choices.entries()) {
      const choiceUnlocked = opts.meta.isPvpChoiceUnlocked(item.id);
      const modeIsNew = choiceUnlocked && opts.meta.isPvpChoiceNew(item.id);
      const directPrev = choiceIdx > 0 ? choices[choiceIdx - 1]!.id : null;
      const itemBrief = pvpModeBrief(item.id);
      const isSelectedActive = choiceUnlocked && activeChoice === item.id;
      const pill = el('button', 'lobbyModePill');
      pill.type = 'button';
      pill.dataset.lobbyMode = item.id;
      pill.dataset.pvpLocked = choiceUnlocked ? '0' : '1';
      pill.dataset.isNew = modeIsNew ? '1' : '0';
      pill.classList.toggle('isOn', isSelectedActive);
      pill.classList.toggle('isInspecting', shownBriefChoice === item.id && !isSelectedActive);
      pill.classList.toggle('isPvpLocked', !choiceUnlocked);
      const lockReason = !pvpUnlocked
        ? '已锁定 · 先通关战役第一章解锁【钩刺】开启破阵擂台'
        : directPrev
          ? `已锁定 · 完成 1 局「${pvpChoiceLabel(directPrev)}」（不论胜负）解锁`
          : '已解锁';
      pill.title = !choiceUnlocked
        ? `${item.label}（${lockReason}）· ${itemBrief.summary}`
        : `${itemBrief.title}（${itemBrief.scaleTag} · ${itemBrief.goalTag}）· ${itemBrief.summary}`;
      if (item.multiKind) {
        pill.classList.add('isMulti', `is-${item.multiKind}`);
        pill.dataset.multiplayer = '8';
        const iconSpan = el('span', 'lobbyModeIcon');
        iconSpan.innerHTML = multiIconSvg(item.multiKind);
        const labelSpan = el('span', 'lobbyModeLabel', item.label);
        const tagSpan = el('span', 'lobbyModeMultiTag', '8人');
        tagSpan.setAttribute('aria-hidden', 'true');
        pill.append(iconSpan, labelSpan, tagSpan);
      } else {
        pill.appendChild(el('span', 'lobbyModeLabel', item.label));
      }
      if (!choiceUnlocked) {
        const lockSpan = el('span', 'lobbyModeLock');
        lockSpan.setAttribute('aria-hidden', 'true');
        lockSpan.innerHTML = padlockSvg(11);
        pill.appendChild(lockSpan);
      } else if (modeIsNew) {
        pill.appendChild(makeNewBadge('isModeBadge'));
      }
      pill.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (!pvpUnlocked) {
          inspectModeChoice = item.id;
          showToast('尚未解锁英雄 · 请先通关「英雄战役 · 第一章」解锁【钩刺】并开启 PvP「破阵擂台」！');
          render();
          return;
        }
        if (!choiceUnlocked) {
          inspectModeChoice = item.id;
          const prereq = directPrev ?? opts.meta.pvpChoicePrerequisite(item.id) ?? 'arenaBrawl';
          showToast(`「${item.label}」未解锁 · 完成 1 局「${pvpChoiceLabel(prereq)}」（不论胜负）即可解锁！`);
          render();
          return;
        }
        clearHeroSwitchAnim();
        inspectModeChoice = item.id;
        opts.meta.markPvpChoiceSeen(item.id);
        opts.meta.setPreferredMode(item.id);
        render();
      });
      modeRow.appendChild(pill);
    }

    const modeBriefCard = el(
      'div',
      briefUnlocked ? 'lobbyModeBriefCard' : 'lobbyModeBriefCard isLockedPreview',
    );
    modeBriefCard.dataset.modeBrief = activeBrief.choice;
    modeBriefCard.dataset.briefUnlocked = briefUnlocked ? '1' : '0';
    const briefHead = el('div', 'lobbyModeBriefHead');
    briefHead.append(
      el('strong', 'lobbyModeBriefTitle', activeBrief.title),
      el('span', 'lobbyModeBriefScale', activeBrief.scaleTag),
      el('span', 'lobbyModeBriefGoal', activeBrief.goalTag),
    );
    if (!briefUnlocked) {
      briefHead.appendChild(el('span', 'lobbyModeBriefLock', '未解锁预览'));
    }
    const briefDesc = el('p', 'lobbyModeBriefDesc', activeBrief.summary);
    modeBriefCard.append(briefHead, briefDesc);

    const startFrame = el('button', pvpUnlocked ? 'lobbyOakMatchBtn' : 'lobbyOakMatchBtn isPvpLocked');
    startFrame.type = 'button';
    startFrame.dataset.lobbyAction = 'start-match';
    startFrame.dataset.pvpLocked = pvpUnlocked ? '0' : '1';
    const goldPlate = el('span', 'lobbyGoldMatchPlate');
    if (pvpUnlocked) {
      const stakeLose =
        arena.loseDelta > 0 && arena.drawDelta === arena.loseDelta
          ? `平/败 +${arena.loseDelta}`
          : arena.loseDelta > 0
            ? `败 +${arena.loseDelta}`
            : arena.loseDelta === 0
              ? '败局不掉杯'
              : `负 ${arena.loseDelta}`;
      const voucherNote = state.doubleVoucherCount > 0 ? ` · 双倍+${DOUBLE_VOUCHER_BONUS}` : '';
      goldPlate.append(
        el('span', 'lobbyMatchBtnTitle', '开始匹配'),
        el('span', 'lobbyMatchBtnStake', `胜 +${arena.winDelta} / ${stakeLose}${voucherNote}`),
      );
    } else {
      goldPlate.append(
        el('span', 'lobbyMatchBtnTitle', '🔒 先闯战役解锁英雄与破阵擂台'),
        el('span', 'lobbyMatchBtnStake', '全部英雄与 PvP 初始锁定 · 点击前往第一章解锁【钩刺】'),
      );
    }
    startFrame.appendChild(goldPlate);
    startFrame.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (!pvpUnlocked) {
        showToast('全部英雄与 PvP 初始锁定 · 请先通关「英雄战役 · 第一章」解锁【钩刺】并开启 PvP「破阵擂台」！');
        opts.meta.markChapterSeen('ch1_hook');
        opts.meta.markLobbyTabSeen('campaign');
        jumpToCampaignChapter('ch1_hook');
        return;
      }
      opts.meta.markPvpChoiceSeen(activeChoice);
      opts.meta.markHeroSeen(showHero);
      opts.onStartMatch(activeChoice);
    });

    const pveUnlocked = opts.meta.isPveUnlocked();
    const nextQuickChapter = !pveUnlocked
      ? CAMPAIGN_CHAPTERS[0]
      : (CAMPAIGN_CHAPTERS.find(
          (c) => opts.meta.isChapterUnlocked(c.id) && !opts.meta.isChapterCleared(c.id),
        ) ??
        [...CAMPAIGN_CHAPTERS].reverse().find((c) => opts.meta.isChapterUnlocked(c.id)) ??
        CAMPAIGN_CHAPTERS[0]);
    const quickIsNew = pveUnlocked && opts.meta.isChapterNew(nextQuickChapter.id);
    const pveQuickBtn = el(
      'button',
      !pveUnlocked
        ? 'lobbyPveQuickBtn isPveLocked'
        : pvpUnlocked
          ? 'lobbyPveQuickBtn'
          : 'lobbyPveQuickBtn isMustPlay',
    );
    pveQuickBtn.type = 'button';
    pveQuickBtn.dataset.lobbyAction = 'open-campaign';
    pveQuickBtn.dataset.pveLocked = pveUnlocked ? '0' : '1';
    pveQuickBtn.dataset.isNew = quickIsNew ? '1' : '0';
    const quickRec = state.pveRecords[nextQuickChapter.id];
    const recBadgeText = !pveUnlocked
      ? '🔒 打 1 局破阵擂台开启'
      : quickRec?.bestGrade
        ? `${quickRec.bestGrade}级通关`
        : opts.meta.isHeroUnlocked(nextQuickChapter.hero)
          ? '通关开启第二章'
          : `通关解锁${heroZh(nextQuickChapter.hero)}`;
    pveQuickBtn.append(
      el('span', 'lobbyPveQuickTag', 'PvE 战役'),
      el(
        'strong',
        'lobbyPveQuickTitle',
        `${nextQuickChapter.chapterNum} · ${nextQuickChapter.title}（${heroZh(nextQuickChapter.hero)}篇）`,
      ),
      el('span', 'lobbyPveQuickBadge', recBadgeText),
    );
    if (quickIsNew) {
      pveQuickBtn.appendChild(makeNewBadge('isQuickBadge'));
    }
    pveQuickBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (!pveUnlocked) {
        showToast('「英雄战役」未解锁 · 完成 1 局「破阵擂台」（不论胜负）即可开启英雄战役与皇家马球！');
        return;
      }
      opts.meta.markChapterSeen(nextQuickChapter.id);
      opts.meta.markLobbyTabSeen('campaign');
      jumpToCampaignChapter(nextQuickChapter.id);
    });

    // 皇室战争式 4 槽位胜场计时宝箱栏：PvP 获胜掉落段位宝箱（初始 5 分钟，段位越高耗时越长、产出金币越多）
    const chestRack = el('div', 'lobbyBattleChestRack');
    chestRack.setAttribute('aria-label', '胜场宝箱槽');
    const anyUnlocking = opts.meta.hasUnlockingBattleChest();
    for (let slotIdx = 0; slotIdx < CHEST_SLOT_COUNT; slotIdx += 1) {
      const st = opts.meta.chestSlotStatus(slotIdx);
      const slotBtn = el('button', `lobbyBattleChestSlot is-${st.state}`);
      slotBtn.type = 'button';
      slotBtn.dataset.battleChestSlot = String(slotIdx);
      slotBtn.dataset.chestState = st.state;

      if (!st.chest || st.state === 'empty') {
        const iconSpan = el('span', 'battleChestSvgWrap isEmpty');
        iconSpan.innerHTML = battleChestSvg(0, true);
        slotBtn.append(
          iconSpan,
          el('span', 'battleChestEmptyTitle', '宝箱位'),
          el('span', 'battleChestEmptySub', '胜场掉落'),
        );
        slotBtn.title = '空宝箱位 · PvP 获胜后掉落当前段位计时宝箱';
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          showToast('PvP 对战获胜即可获得段位宝箱，计时开启后获得金币用于解锁荣耀大道节点！');
        });
      } else if (st.state === 'sealed') {
        const mins = Math.max(1, Math.round(st.chest.durationSec / 60));
        const durChip = el('span', 'battleChestDurTag', `${mins}分`);
        const iconSpan = el('span', 'battleChestSvgWrap');
        iconSpan.innerHTML = battleChestSvg(st.chest.arenaIndex, false);
        slotBtn.append(
          durChip,
          iconSpan,
          el('strong', 'battleChestName', st.chest.chestName),
          el('span', 'battleChestAct', anyUnlocking ? '等待解锁' : '点击解锁'),
        );
        slotBtn.title = `${st.chest.chestName}（解锁需 ${mins} 分钟 · 开启可得 ${st.chest.goldReward} 金币）`;
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const got = opts.meta.startChestUnlock(slotIdx);
          showToast(got.message);
          if (got.ok) {
            render();
          }
        });
      } else if (st.state === 'unlocking') {
        const durChip = el('span', 'battleChestDurTag isTicking', '解锁中');
        const iconSpan = el('span', 'battleChestSvgWrap');
        iconSpan.innerHTML = battleChestSvg(st.chest.arenaIndex, false);
        const timerEl = el('strong', 'battleChestTimer', formatChestCountdown(st.remainSec));
        timerEl.dataset.chestTimer = String(slotIdx);
        const progTrack = el('span', 'battleChestProgTrack');
        const progFill = el('span', 'battleChestProgFill');
        progFill.dataset.chestProg = String(slotIdx);
        progFill.style.width = `${Math.max(4, Math.round(st.progress * 100))}%`;
        progTrack.appendChild(progFill);
        slotBtn.append(durChip, iconSpan, timerEl, progTrack);
        slotBtn.title = `${st.chest.chestName}解锁中 · 开启可得 ${st.chest.goldReward} 金币`;
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const cur = opts.meta.chestSlotStatus(slotIdx);
          if (cur.state === 'ready') {
            const opened = opts.meta.openBattleChest(slotIdx);
            showToast(opened.message);
            if (opened.ok) {
              opts.onChanged?.();
              render();
            }
            return;
          }
          showToast(
            `「${st.chest!.chestName}」解锁剩余 ${formatChestCountdown(cur.remainSec)}，完成后开启可得 ${st.chest!.goldReward} 金币`,
          );
        });
      } else {
        const rewardChip = el('span', 'battleChestDurTag isReadyTag', `+${st.chest.goldReward}金`);
        const iconSpan = el('span', 'battleChestSvgWrap');
        iconSpan.innerHTML = battleChestSvg(st.chest.arenaIndex, false);
        slotBtn.append(
          rewardChip,
          iconSpan,
          el('strong', 'battleChestName isReadyTitle', '点击开启!'),
          el('span', 'battleChestAct isReadyAct', st.chest.chestName),
        );
        slotBtn.title = `点击开启「${st.chest.chestName}」领取 ${st.chest.goldReward} 金币`;
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const got = opts.meta.openBattleChest(slotIdx);
          showToast(got.message);
          if (got.ok) {
            opts.onChanged?.();
            render();
          }
        });
      }
      chestRack.appendChild(slotBtn);
    }

    rightCol.append(bannerBox, chestRack, modeRow, modeBriefCard, startFrame, pveQuickBtn);
    grid.append(leftCol, rightCol);
    stageBody.appendChild(grid);
  };

  /**
   * 骑士名册：
   * 1) 展示每位骑士的背景流派介绍与荣耀大道解锁来源（钩刺初始直接解锁，其余骑士通过荣耀大道解锁）；
   * 2) 展示该骑士全部 5 项技能说明；
   * 3) 展示技能对应的「荣耀大道强化」，点击直接跳转到荣耀大道对应节点并弹出悬浮说明窗。
   */
  const renderKnightsTab = (): void => {
    const curHero = opts.getHero();
    const pvpUnlocked = opts.meta.isPvpUnlocked();
    const board = el('div', 'lobbyOakBoard');
    const sheet = el('div', 'lobbyParchmentInner isKnights');

    const rosterCol = el('aside', 'armoryRosterCol');
    rosterCol.appendChild(
      el('div', 'armoryColTitle', `骑士名册 (${opts.meta.unlockedHeroes().length}/${HERO_IDS.length})`),
    );
    const list = el('div', 'armoryRosterList');
    for (const id of allHeroesRankOrder()) {
      const unlocked = opts.meta.isHeroUnlocked(id);
      const heroIsNew = unlocked && opts.meta.isHeroNew(id);
      const ch = campaignChapterForHero(id);

      const row = el('button', 'lobbyRosterItem');
      row.type = 'button';
      row.dataset.knightHero = id;
      row.dataset.isNew = heroIsNew ? '1' : '0';
      row.classList.toggle('isSelected', inspectHero === id);
      row.classList.toggle('isLocked', !unlocked);

      const avatarWrap = el('span', 'armoryAvatarWrap');
      avatarWrap.appendChild(makeImg(heroAvatarUrl(id), 'armoryAvatarImg', heroZh(id)));
      const meta = el('span', 'armoryHeroMeta');
      meta.append(
        el('strong', 'armoryHeroName', heroZh(id)),
        el(
          'span',
          'armoryHeroSub',
          unlocked && pvpUnlocked && id === curHero
            ? '当前出战'
            : unlocked
              ? id === 'hook'
                ? '已解锁 · 初始骑士'
                : `已解锁 · ${ch.chapterNum}`
              : ch.available
                ? `战役${ch.chapterNum}解锁`
                : `${ch.chapterNum}筹备中`,
        ),
      );
      row.append(avatarWrap, meta);
      if (heroIsNew) {
        row.appendChild(makeNewBadge('isInline'));
      }
      row.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (unlocked) {
          opts.meta.markHeroSeen(id);
        }
        if (inspectHero !== id) {
          inspectHero = id;
          inspectSkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
        }
        render();
      });
      list.appendChild(row);
    }
    rosterCol.appendChild(list);

    const detailCol = el('section', 'armoryDetailCol');
    const heroUnlocked = opts.meta.isHeroUnlocked(inspectHero);
    const heroCh = campaignChapterForHero(inspectHero);

    const heroBanner = el('div', 'armoryHeroBanner');
    const standeeThumb = makeImg(heroStandeeUrl(inspectHero), 'armoryStandeeImg', heroZh(inspectHero));
    const infoBox = el('div', 'armoryHeroInfo');

    const titleLine = el('div', 'armoryHeroTitleLine');
    titleLine.append(
      el('h3', 'armoryHeroTitle', heroZh(inspectHero)),
      el('span', 'armoryHeroMount', HERO_MOUNT_TAG[inspectHero]),
      el(
        'span',
        heroUnlocked ? 'armoryUnlockOrigin isUnlocked' : 'armoryUnlockOrigin isLocked',
        heroUnlocked
          ? inspectHero === 'hook'
            ? '已解锁（初始出战骑士）'
            : `已解锁（英雄战役 · ${heroCh.chapterNum}通关）`
          : heroCh.available
            ? `未解锁 · 通关英雄战役${heroCh.chapterNum}「${heroCh.title}」解锁`
            : `未解锁 · 英雄战役${heroCh.chapterNum}筹备中`,
      ),
    );
    infoBox.append(titleLine, el('p', 'armoryHeroDesc', HERO_BIO_INTRO[inspectHero]));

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
        opts.meta.markHeroSeen(inspectHero);
        opts.onPickHero(inspectHero);
        showToast(`已切换出战骑士：${heroZh(inspectHero)}`);
        render();
      });
      actBox.appendChild(btn);
    } else {
      const gotoPveBtn = el(
        'button',
        'armoryBtn isGold',
        heroCh.available ? `前往英雄战役（${heroCh.chapterNum}）→` : `查看战役（${heroCh.chapterNum}）→`,
      );
      gotoPveBtn.type = 'button';
      gotoPveBtn.dataset.gotoCampaignChapter = heroCh.id;
      gotoPveBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        jumpToCampaignChapter(heroCh.id);
      });
      actBox.appendChild(gotoPveBtn);
    }
    heroBanner.append(standeeThumb, infoBox, actBox);

    // 5 技能横向页签（固定排序：必杀技 -> 技能1 -> 技能2 -> 技能3 -> 技能4，默认必杀技）+ 下方「左描述 · 右真实释放演示」
    const activeSlot: SkillSlot = KNIGHT_ROSTER_SKILL_ORDER.includes(inspectSkillSlot)
      ? inspectSkillSlot
      : DEFAULT_ROSTER_SKILL_SLOT;
    inspectSkillSlot = activeSlot;

    const tabsBar = el('div', 'armorySkillTabsBar');
    tabsBar.setAttribute('role', 'tablist');
    tabsBar.setAttribute('aria-label', '骑士技能切换页签');

    const tabSlotTag = (slotNum: SkillSlot): string =>
      slotNum === 5 ? '必杀技' : `技能${slotNum}`;

    for (const slotNum of KNIGHT_ROSTER_SKILL_ORDER) {
      const ov = lobbySkillOverview(inspectHero, slotNum);
      const roadMile = milestoneForHeroSkill(inspectHero, slotNum);
      const isSelected = slotNum === activeSlot;
      const techEnhanced = Boolean(
        roadMile?.techId &&
          opts.meta.isTechUnlocked(roadMile.techId) &&
          opts.meta.isTechEnabled(roadMile.techId),
      );

      const tabBtn = el(
        'button',
        [
          'armorySkillTabBtn',
          slotNum === 5 ? 'isUltTab' : '',
          isSelected ? 'isActive' : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      tabBtn.type = 'button';
      tabBtn.setAttribute('role', 'tab');
      tabBtn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      tabBtn.dataset.armorySkillSlot = String(slotNum);

      const tabIconWrap = el('span', 'armorySkillTabIconWrap');
      mountSkillIcon(
        tabIconWrap,
        skillIconUrl(inspectHero, slotNum),
        'armorySkillTabIcon',
        inspectHero,
        slotNum,
        ov.name,
      );
      if (techEnhanced) {
        tabIconWrap.appendChild(el('span', 'armorySkillTabStar', '★'));
      }

      const tabTextCol = el('span', 'armorySkillTabText');
      tabTextCol.append(
        el('span', 'armorySkillTabKind', tabSlotTag(slotNum)),
        el('strong', 'armorySkillTabName', ov.name),
      );

      tabBtn.append(tabIconWrap, tabTextCol);
      tabBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (inspectSkillSlot !== slotNum) {
          inspectSkillSlot = slotNum;
          render();
        } else {
          opts.skillDemo?.replay();
        }
      });
      tabsBar.appendChild(tabBtn);
    }

    const activeOv = lobbySkillOverview(inspectHero, activeSlot);
    const activeMile = milestoneForHeroSkill(inspectHero, activeSlot);
    const demoSpec = SKILL_DEMO_SPECS[inspectHero][activeSlot];
    const activeEnhanced = Boolean(
      activeMile?.techId &&
        opts.meta.isTechUnlocked(activeMile.techId) &&
        opts.meta.isTechEnabled(activeMile.techId),
    );

    const tabPanel = el(
      'div',
      activeSlot === 5 ? 'armorySkillTabPanel isUlt' : 'armorySkillTabPanel',
    );
    tabPanel.setAttribute('role', 'tabpanel');
    tabPanel.dataset.activeSkillSlot = String(activeSlot);

    // 左栏：当前技能详细描述 + 荣耀大道强化单行状态/跳转
    const descPane = el('div', 'armorySkillDescPane');
    const headRow = el('div', 'armorySkillDetailHead');
    const bigIconBox = el('span', 'armoryTechIconFrame isLarge');
    mountSkillIcon(
      bigIconBox,
      skillIconUrl(inspectHero, activeSlot),
      'armoryTechIcon',
      inspectHero,
      activeSlot,
      activeOv.name,
    );
    const headLine = el('div', 'armorySkillHeadLine');
    headLine.append(
      el('strong', 'armoryTechName isLarge', activeOv.name),
      el('span', 'armorySkillSlotBadge', tabSlotTag(activeSlot)),
      el('span', 'armorySkillCdBadge', activeOv.metaTag),
    );
    headRow.append(bigIconBox, headLine);

    const descText = el('p', 'armorySkillBaseDesc isPanelDesc', activeOv.desc);
    descPane.append(headRow, descText);

    if (activeMile && activeMile.techId) {
      const unlocked = opts.meta.isTechUnlocked(activeMile.techId);
      const enabled = opts.meta.isTechEnabled(activeMile.techId);
      const reached = opts.meta.isMilestoneReached(activeMile.id);
      const affordable = opts.meta.isMilestoneAffordable(activeMile.id);
      const claimable = reached && !unlocked && affordable;
      const cannotUnlock = reached && !unlocked && !affordable;
      const stateKey: 'unlocked' | 'claimable' | 'cannot' | 'locked' = unlocked
        ? 'unlocked'
        : claimable
          ? 'claimable'
          : cannotUnlock
            ? 'cannot'
            : 'locked';

      const statusText =
        stateKey === 'unlocked'
          ? enabled
            ? '已解锁'
            : '已解锁(已暂停)'
          : stateKey === 'claimable'
            ? '可解锁'
            : stateKey === 'cannot'
              ? '不可解锁'
              : '未解锁';

      const jumpBtn = el('button', `armoryRoadJumpBtn is-state-${stateKey}`);
      jumpBtn.type = 'button';
      jumpBtn.dataset.gotoRoadMilestone = activeMile.id;
      jumpBtn.dataset.upgradeState = stateKey;
      jumpBtn.classList.toggle('isUnlocked', unlocked && enabled);
      jumpBtn.classList.toggle('isClaimable', claimable);
      jumpBtn.classList.toggle('isCannotUnlock', cannotUnlock);
      jumpBtn.classList.toggle('isLocked', stateKey === 'locked');
      jumpBtn.title = '点击跳转到荣耀大道对应强化位置并查看详细描述';

      const jumpTop = el('span', 'armoryRoadJumpHead');
      jumpTop.append(
        el('strong', 'armoryRoadJumpTitle', `★ 荣耀大道强化：${activeMile.title}`),
        el(
          'span',
          `armoryRoadJumpStatus is-state-${stateKey}`,
          `${activeMile.trophies}杯/${activeMile.goldCost}金 · ${statusText}`,
        ),
        el('span', 'armoryRoadJumpArrow', '前往荣耀大道 →'),
      );
      jumpBtn.appendChild(jumpTop);

      jumpBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        jumpToRoadMilestone(activeMile.id);
      });
      descPane.appendChild(jumpBtn);
    } else {
      const ultHint = el(
        'div',
        'armoryUltEnergyNote',
        '★ 必杀充能：随时间自动充能，对敌造成伤害或治疗友军可加速积满 100 能量释放',
      );
      descPane.appendChild(ultHint);
    }

    // 右栏：微缩静音靶场真实释放演示视窗
    const demoPane = el('div', 'armorySkillDemoPane');
    const demoViewport = el('div', 'armoryDemoViewport');
    demoViewport.dataset.demoHero = inspectHero;
    demoViewport.dataset.demoSlot = String(activeSlot);

    const demoCanvas = document.createElement('canvas');
    demoCanvas.className = 'armoryDemoCanvas';
    demoCanvas.setAttribute('aria-label', `${heroZh(inspectHero)} · ${activeOv.name} 实时释放演示`);

    const topHud = el('div', 'armoryDemoTopHud');
    const liveBadge = el(
      'span',
      activeEnhanced ? 'armoryDemoLiveBadge isEnhanced' : 'armoryDemoLiveBadge',
      activeEnhanced ? '● 实时释放 · 含强化' : '● 实时释放演示',
    );
    const replayBtn = el('button', 'armoryDemoReplayBtn', '↻ 重播');
    replayBtn.type = 'button';
    replayBtn.dataset.demoAction = 'replay';
    replayBtn.title = '重新从头播放本次技能释放';
    replayBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      opts.skillDemo?.replay();
    });
    topHud.append(liveBadge, replayBtn);

    const captionBar = el('div', 'armoryDemoCaption', demoSpec.caption);
    demoViewport.append(demoCanvas, topHud, captionBar);
    demoPane.appendChild(demoViewport);

    tabPanel.append(descPane, demoPane);
    detailCol.append(heroBanner, tabsBar, tabPanel);
    sheet.append(rosterCol, detailCol);
    board.appendChild(sheet);
    stageBody.appendChild(board);

    opts.skillDemo?.mount(demoCanvas, inspectHero, activeSlot);
  };

  /** 计算玩家当前杯数在等宽里程碑节点上的连续进度百分比（0..100）。 */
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
        const pos = (i + 0.5 + segT) / n;
        return Math.max(4, Math.min(100, pos * 100));
      }
    }
    return 4;
  };

  const milestoneIconUrl = (m: TrophyMilestone): string => {
    if (m.kind === 'hero' && m.hero) {
      return heroAvatarUrl(m.hero);
    }
    if (m.kind === 'tech' && m.hero && m.slot) {
      return skillIconUrl(m.hero, m.slot);
    }
    return tournamentCrestUrl();
  };

  const makeRoadSquareIcon = (m: TrophyMilestone, claimed: boolean, reached: boolean): HTMLElement => {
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
  };

  const renderRoadTab = (): void => {
    const state = opts.meta.getState();
    const claimable = opts.meta.claimableMilestones();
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
      const got = opts.meta.equipTitle(titleSelect.value);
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
        const got = opts.meta.claimAllMilestones();
        if (got.ok && got.count > 0) {
          showToast(`成功消耗金币解锁 ${got.count} 项荣耀大道节点！`);
          opts.onChanged?.();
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
      const reached = opts.meta.isMilestoneReached(m.id);
      const claimed = opts.meta.isMilestoneClaimed(m.id);
      const affordable = opts.meta.isMilestoneAffordable(m.id);
      const readyToUnlock = reached && !claimed;
      const canClaim = readyToUnlock && affordable;
      const needGold = readyToUnlock && !affordable;
      const isPopOpen = openRoadMilestoneId === m.id;
      const isFocused = focusedRoadMilestoneId === m.id || isPopOpen;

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
          const got = opts.meta.claimMilestone(m.id);
          showToast(got.message);
          if (got.ok) {
            openRoadMilestoneId = m.id;
            focusedRoadMilestoneId = m.id;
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

      const togglePopover = (): void => {
        if (openRoadMilestoneId === m.id) {
          openRoadMilestoneId = null;
          focusedRoadMilestoneId = null;
        } else {
          openRoadMilestoneId = m.id;
          focusedRoadMilestoneId = m.id;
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

    // 荣耀大道悬浮说明窗：不论该节点是否解锁，点击均可查看骑士/强化项/称号完整描述
    let syncRoadPopoverPos = (): void => {};
    if (openRoadMilestoneId !== null) {
      const activeM = milestoneById(openRoadMilestoneId);
      if (activeM) {
        const reached = opts.meta.isMilestoneReached(activeM.id);
        const claimed = opts.meta.isMilestoneClaimed(activeM.id);
        const affordable = opts.meta.isMilestoneAffordable(activeM.id);
        const readyToUnlock = reached && !claimed;
        const canClaim = readyToUnlock && affordable;
        const techEnabled =
          activeM.kind === 'tech' && activeM.techId ? opts.meta.isTechEnabled(activeM.techId) : false;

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
          openRoadMilestoneId = null;
          focusedRoadMilestoneId = null;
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
            const got = opts.meta.claimMilestone(activeM.id);
            showToast(got.message);
            if (got.ok) {
              opts.onChanged?.();
              render();
            }
          });
          actRow.appendChild(claimBtn);
        } else if (claimed && activeM.kind === 'hero' && activeM.hero && opts.getHero() !== activeM.hero) {
          const heroId = activeM.hero;
          const equipBtn = el('button', 'armoryMiniBtn isGold', '设为出战');
          equipBtn.type = 'button';
          equipBtn.dataset.popoverEquipHero = heroId;
          equipBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            opts.onPickHero(heroId);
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
            const got = opts.meta.toggleTech(techId);
            showToast(got.message);
            opts.onChanged?.();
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
            openRoadMilestoneId = null;
            focusedRoadMilestoneId = null;
            inspectHero = targetHero;
            activeTab = 'knights';
            render();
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
            savedRoadScrollLeft = scroller.scrollLeft;
            syncRoadPopoverPos();
          },
          { passive: true },
        );
      }
    } else {
      scroller.addEventListener(
        'scroll',
        () => {
          savedRoadScrollLeft = scroller.scrollLeft;
        },
        { passive: true },
      );
    }

    board.appendChild(sheet);
    stageBody.appendChild(board);

    if (pendingScrollRoadId) {
      const targetId = pendingScrollRoadId;
      pendingScrollRoadId = null;
      const targetNode = cardsRow.querySelector<HTMLElement>(`[data-road-node="${targetId}"]`);
      if (targetNode) {
        const scrollerW = scroller.clientWidth || 720;
        const desired = targetNode.offsetLeft - scrollerW * 0.5 + targetNode.offsetWidth * 0.5;
        scroller.scrollLeft = Math.max(0, desired);
        savedRoadScrollLeft = scroller.scrollLeft;
      }
    } else {
      scroller.scrollLeft = savedRoadScrollLeft;
      if (openRoadMilestoneId) {
        const activeNode = cardsRow.querySelector<HTMLElement>(`[data-road-node="${openRoadMilestoneId}"]`);
        const scrollerW = scroller.clientWidth;
        if (activeNode && scrollerW > 40) {
          if (activeNode.offsetLeft < scroller.scrollLeft) {
            scroller.scrollLeft = Math.max(0, activeNode.offsetLeft - 12);
          } else if (activeNode.offsetLeft + activeNode.offsetWidth > scroller.scrollLeft + scrollerW) {
            scroller.scrollLeft = activeNode.offsetLeft + activeNode.offsetWidth - scrollerW + 12;
          }
          savedRoadScrollLeft = scroller.scrollLeft;
        }
      }
    }
    syncRoadPopoverPos();
    if (typeof window !== 'undefined' && openRoadMilestoneId) {
      window.requestAnimationFrame(syncRoadPopoverPos);
    }
  };

  const formatClearSec = (sec: number): string => {
    if (!sec || sec <= 0) {
      return '--:--';
    }
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const pickFrontierCampaignChapter = (): CampaignChapterId => {
    const frontier = CAMPAIGN_CHAPTERS.find(
      (c) => opts.meta.isChapterUnlocked(c.id) && !opts.meta.isChapterCleared(c.id),
    );
    if (frontier) {
      return frontier.id;
    }
    const unlocked = CAMPAIGN_CHAPTERS.filter((c) => opts.meta.isChapterUnlocked(c.id));
    return unlocked[unlocked.length - 1]?.id ?? CAMPAIGN_CHAPTERS[0].id;
  };

  const renderCampaignTab = (): void => {
    const state = opts.meta.getState();
    const pveUnlocked = opts.meta.isPveUnlocked();
    const chapter = campaignChapterById(selectedChapterId);
    const rec = state.pveRecords[chapter.id];
    const prereq = opts.meta.chapterPrerequisite(chapter.id);
    const canLaunch = opts.meta.isChapterUnlocked(chapter.id);

    const board = el('div', 'lobbyOakBoard');
    const sheet = el('div', 'lobbyParchmentInner isCampaign');

    // 左列：英雄列传 9 章目录（完成首局破阵擂台后开启，须按章节顺序逐章破关推进，不可跳章）
    const listCol = el('aside', 'campaignListCol');
    listCol.appendChild(el('div', 'armoryColTitle', '英雄战役 · 九骑列传试炼'));

    const chList = el('div', 'campaignChapterList');
    for (const item of CAMPAIGN_CHAPTERS) {
      const itemRec = state.pveRecords[item.id];
      const itemPrereq = opts.meta.chapterPrerequisite(item.id);
      const itemUnlocked = opts.meta.isChapterUnlocked(item.id);
      const itemIsNew = itemUnlocked && opts.meta.isChapterNew(item.id);
      const itemCleared = (itemRec?.clears ?? 0) > 0;
      const row = el('button', 'campaignChapterItem');
      row.type = 'button';
      row.dataset.campaignChapter = item.id;
      row.dataset.campaignUnlocked = itemUnlocked ? '1' : '0';
      row.dataset.isNew = itemIsNew ? '1' : '0';
      row.classList.toggle('isSelected', item.id === chapter.id);
      row.classList.toggle('isLocked', !itemUnlocked);

      const avWrap = el('span', 'armoryAvatarWrap');
      avWrap.appendChild(makeImg(heroAvatarUrl(item.hero), 'armoryAvatarImg', heroZh(item.hero)));

      const subLabel = !item.available
        ? `解锁：${heroZh(item.hero)} · 试炼筹备中`
        : !pveUnlocked
          ? item.id === 'ch1_hook'
            ? '需先完成 1 局「破阵擂台」（不论胜负）开启'
            : `解锁：${heroZh(item.hero)} · 先打 1 局破阵擂台开启战役`
          : itemPrereq
            ? `解锁：${heroZh(item.hero)} · 需先完成${itemPrereq.chapterNum}`
            : itemCleared
              ? `已解锁骑士：${heroZh(item.hero)}`
              : item.id === 'ch1_hook'
                ? '通关开启第二章（磁环试炼）'
                : `通关解锁骑士：${heroZh(item.hero)}`;

      const meta = el('span', 'campaignItemMeta');
      meta.append(
        el('strong', 'campaignItemTitle', `${item.chapterNum} · ${item.title}`),
        el('span', 'campaignItemSub', subLabel),
      );

      const chipClass = !item.available
        ? 'campaignStatusChip isSoon'
        : !pveUnlocked || itemPrereq
          ? 'campaignStatusChip isPrereq'
          : itemCleared && itemRec?.bestGrade
            ? 'campaignStatusChip isCleared'
            : 'campaignStatusChip isOpen';
      const chipText = !item.available
        ? '筹备中'
        : !pveUnlocked
          ? '先打破阵擂台'
          : itemPrereq
            ? '先破前章'
            : itemCleared && itemRec?.bestGrade
              ? `${itemRec.bestGrade}级`
              : '可出征';
      const statusChip = el('span', chipClass, chipText);

      if (itemIsNew) {
        row.append(avWrap, meta, makeNewBadge('isInline'), statusChip);
      } else {
        row.append(avWrap, meta, statusChip);
      }
      row.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (itemUnlocked) {
          opts.meta.markChapterSeen(item.id);
        }
        selectedChapterId = item.id;
        render();
      });
      chList.appendChild(row);
    }
    listCol.appendChild(chList);

    const detailCol = el('section', 'campaignDetailCol');

    const heroHeader = el('div', 'campaignHeroHeader');
    const standeeBox = el('div', 'campaignStandeeBox');
    standeeBox.appendChild(
      makeImg(heroStandeeUrl(chapter.hero), 'campaignStandeeImg', heroZh(chapter.hero)),
    );

    const headInfo = el('div', 'campaignHeadInfo');
    const topLine = el('div', 'campaignTitleRow');
    const heroOwned = opts.meta.isHeroUnlocked(chapter.hero);
    topLine.append(
      el('span', 'campaignChapterBadge', chapter.chapterNum),
      el('h2', 'campaignDetailTitle', chapter.title),
      el('span', 'campaignHeroDesignation', `指定出战：${heroZh(chapter.hero)}`),
      el(
        'span',
        heroOwned ? 'campaignUnlockChip isOwned' : 'campaignUnlockChip',
        heroOwned
          ? `★ 已解锁骑士：${heroZh(chapter.hero)}`
          : `★ 通关本章解锁骑士：${heroZh(chapter.hero)}`,
      ),
    );

    const subtitleEl = el('p', 'campaignDetailSub', chapter.subtitle);
    const traitBanner = el('div', 'campaignTraitRibbon', `★ ${chapter.traitNote}`);

    const recLine = el(
      'div',
      !pveUnlocked ? 'campaignRecordRow isFirstGate' : 'campaignRecordRow',
      !chapter.available
        ? '章节状态：试炼关卡筹备中（敬请期待）'
        : !pveUnlocked
          ? '★ 开启条件：先完成 1 局 PvP「破阵擂台」（不论胜负）即可开启英雄战役，逐章通关解锁其余骑士！'
          : rec && rec.clears > 0
            ? `最佳评级：${rec.bestGrade} 级 · 最快用时 ${formatClearSec(rec.bestTimeSec)} · 累计破关 ${rec.clears} 次`
            : prereq
              ? `挑战条件：需先完成${prereq.chapterNum}「${prereq.title}」挑战后开启`
              : chapter.id === 'ch1_hook'
                ? '最佳战绩：尚未破关（通关开启第二章【磁环】试炼，皇冠宝箱 +1）'
                : `最佳战绩：尚未破关（通关永久解锁骑士【${heroZh(chapter.hero)}】，皇冠宝箱 +1）`,
    );

    headInfo.append(topLine, subtitleEl, traitBanner, recLine);
    heroHeader.append(standeeBox, headInfo);

    const actsGrid = el('div', 'campaignActsGrid');
    for (const act of chapter.acts) {
      const actCard = el('div', `campaignActCard is-tone-${act.goalTone}`);
      const goalBanner = el('div', `campaignActGoal is-${act.goalTone}`);
      goalBanner.append(
        el('span', 'campaignActGoalTag', '主目标'),
        el('strong', 'campaignActGoalText', act.goal),
      );
      actCard.append(
        el('span', 'campaignActBadge', act.badge),
        el('strong', 'campaignActTitle', act.title),
        goalBanner,
        el('p', 'campaignActDesc', act.desc),
      );
      actsGrid.appendChild(actCard);
    }

    const loadoutBar = el('div', 'campaignLoadoutStrip');
    loadoutBar.appendChild(
      el(
        'span',
        'campaignLoadoutLabel',
        `本章特配战技（${heroZh(chapter.hero)} · 关卡内满强化出战）：`,
      ),
    );
    const loadoutPills = el('div', 'campaignLoadoutPills');
    const cSlots: readonly SkillSlot[] = [1, 2, 3, 4, 5];
    for (const sNum of cSlots) {
      const ov = lobbySkillOverview(chapter.hero, sNum);
      const hasRoadBoost = Boolean(milestoneForHeroSkill(chapter.hero, sNum));
      const pill = el('span', sNum === 5 ? 'campaignSkillChip isUlt' : 'campaignSkillChip');
      const chipIconWrap = el('span', 'campaignSkillChipIconWrap');
      mountSkillIcon(
        chipIconWrap,
        skillIconUrl(chapter.hero, sNum),
        'campaignSkillChipImg',
        chapter.hero,
        sNum,
        ov.name,
      );
      pill.append(
        chipIconWrap,
        el('strong', 'campaignSkillChipName', `${sNum === 5 ? '必杀' : `${sNum}技`}·${ov.name}`),
      );
      if (hasRoadBoost) {
        pill.appendChild(el('span', 'campaignSkillChipStar', '★满强化'));
      }
      loadoutPills.appendChild(pill);
    }
    loadoutBar.appendChild(loadoutPills);

    const footerBar = el('div', 'campaignActionRow');
    const launchBtn = el(
      'button',
      canLaunch ? 'campaignLaunchBtn' : 'campaignLaunchBtn isDisabled',
    );
    launchBtn.type = 'button';
    launchBtn.dataset.lobbyAction = 'start-campaign';
    launchBtn.dataset.campaignId = chapter.id;
    launchBtn.textContent = canLaunch
      ? `单骑出征 · ${chapter.chapterNum}（${heroZh(chapter.hero)}）`
      : !chapter.available
        ? `${chapter.chapterNum}（${heroZh(chapter.hero)}篇）筹备中`
        : !pveUnlocked
          ? '需先完成 1 局「破阵擂台」（不论胜负）开启英雄战役'
          : `需先完成${prereq!.chapterNum}「${prereq!.title}」挑战`;
    launchBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (!chapter.available) {
        showToast(`${chapter.chapterNum}「${chapter.title}」正在筹备中，请按章节顺序推进！`);
        return;
      }
      if (!pveUnlocked) {
        showToast('「英雄战役」未解锁 · 请先完成 1 局「破阵擂台」（不论胜负）开启英雄战役！');
        return;
      }
      if (prereq) {
        showToast(`请先完成${prereq.chapterNum}「${prereq.title}」挑战，再挑战${chapter.chapterNum}！`);
        return;
      }
      opts.meta.markChapterSeen(chapter.id);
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
      { id: 'knights', label: '骑士名册' },
      { id: 'road', label: '荣耀大道', badge: claimCount },
    ];
    navBar.replaceChildren();
    for (const item of tabs) {
      const btn = el('button', 'lobbyParchmentTab');
      btn.type = 'button';
      btn.dataset.lobbyNav = item.id;
      btn.classList.toggle('isOn', activeTab === item.id);
      const tabIsNew =
        activeTab !== item.id &&
        (item.id === 'play' || item.id === 'campaign' || item.id === 'knights') &&
        opts.meta.isLobbyTabNew(item.id);
      btn.dataset.isNew = tabIsNew ? '1' : '0';
      btn.appendChild(el('span', 'lobbyTabLabel', item.label));
      if (item.badge && item.badge > 0) {
        btn.appendChild(el('span', 'lobbyGoldOrbBadge', String(item.badge)));
      } else if (tabIsNew) {
        btn.appendChild(makeNewBadge('isTabBadge'));
      }
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (item.id === 'play' || item.id === 'campaign' || item.id === 'knights') {
          opts.meta.markLobbyTabSeen(item.id);
        }
        openSkillSlot = null;
        if (item.id !== 'road') {
          openRoadMilestoneId = null;
          focusedRoadMilestoneId = null;
        }
        const prevTab = activeTab;
        activeTab = item.id;
        if (item.id === 'knights') {
          inspectHero = opts.getHero();
        } else if (item.id === 'campaign' && prevTab !== 'campaign') {
          selectedChapterId = pickFrontierCampaignChapter();
        }
        render();
      });
      navBar.appendChild(btn);
    }
  };

  const render = (): void => {
    const prevRoadScroller = stageBody.querySelector<HTMLElement>('.roadScroller');
    if (prevRoadScroller) {
      savedRoadScrollLeft = prevRoadScroller.scrollLeft;
    }
    root.dataset.lobbyTab = activeTab;
    renderTopBeam();
    if (activeTab !== 'knights') {
      opts.skillDemo?.unmount();
    }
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

  const chestTickTimer = window.setInterval(() => {
    if (!visible) {
      return;
    }
    if (activeTab === 'play') {
      let flippedReady = false;
      for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
        const slotEl = stageBody.querySelector<HTMLElement>(`[data-battle-chest-slot="${i}"]`);
        if (!slotEl || slotEl.dataset.chestState !== 'unlocking') {
          continue;
        }
        const st = opts.meta.chestSlotStatus(i);
        if (st.state === 'ready') {
          flippedReady = true;
          break;
        }
        const timerNode = slotEl.querySelector<HTMLElement>(`[data-chest-timer="${i}"]`);
        if (timerNode) {
          timerNode.textContent = formatChestCountdown(st.remainSec);
        }
        const progNode = slotEl.querySelector<HTMLElement>(`[data-chest-prog="${i}"]`);
        if (progNode) {
          progNode.style.width = `${Math.max(4, Math.round(st.progress * 100))}%`;
        }
      }
      if (flippedReady) {
        render();
      }
    }
  }, 1000);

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
      if (activeTab === 'campaign') {
        selectedChapterId = pickFrontierCampaignChapter();
      }
      clearHeroSwitchAnim();
      openSkillSlot = null;
      inspectModeChoice = null;
      openRoadMilestoneId = null;
      focusedRoadMilestoneId = null;
      inspectHero = opts.getHero();
      inspectSkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
      visible = true;
      root.classList.add('isOn');
      if (!drainAndAnimateAutoCrownChest()) {
        render();
      }
    },
    hide() {
      clearHeroSwitchAnim();
      clearCrownBurstAnim();
      crownBurstEl.classList.remove('isPlaying');
      openSkillSlot = null;
      inspectModeChoice = null;
      openRoadMilestoneId = null;
      focusedRoadMilestoneId = null;
      opts.skillDemo?.unmount();
      visible = false;
      root.classList.remove('isOn');
    },
    isVisible: () => visible,
    setTab(tab) {
      clearHeroSwitchAnim();
      openSkillSlot = null;
      inspectModeChoice = null;
      if (tab !== 'road') {
        openRoadMilestoneId = null;
        focusedRoadMilestoneId = null;
      }
      if (tab === 'knights' && activeTab !== 'knights') {
        inspectSkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
      }
      if (tab === 'campaign' && activeTab !== 'campaign') {
        selectedChapterId = pickFrontierCampaignChapter();
      }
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
      opts.skillDemo?.unmount();
      window.clearInterval(chestTickTimer);
      clearHeroSwitchAnim();
      clearCrownBurstAnim();
      if (toastTimer) {
        window.clearTimeout(toastTimer);
      }
      root.remove();
    },
  };
}
