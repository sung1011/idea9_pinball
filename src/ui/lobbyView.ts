import {
  canonicalToDisplaySlot,
  heroArchetypeOf,
  heroKitProfileOf,
  isHeroPassiveSlot,
} from '../heroes/heroArchetype';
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
import {
  DAILY_BOUNTY_DIFFICULTY_LABEL,
  type DailyBountyStageId,
} from '../core/dailyBounties';
import { heroTechSlots } from '../core/heroTechSlots';
import {
  heroPlaystyles,
  roadEnhancementForSkill,
  techBranchSpec,
  techIdsForHero,
} from '../core/hookTech';
import { KOF_SLOT_LABELS, isKofHeroTrial, type KofSlotIndex } from '../core/kofDuel';
import { MATCH_MODE_LABEL } from '../core/matchMode';
import type { MetaStore } from '../core/metaSave';
import {
  copyCombatTechs,
  type CombatTechSnapshot,
  type HookTechId,
  type TechBranch,
} from '../core/techIds';
import {
  CHEST_SLOT_COUNT,
  CROWN_CHEST_TARGET,
  PVP_CHOICE_UNLOCK_ORDER,
  TROPHY_MILESTONES,
  allHeroesRankOrder,
  arenaForTrophies,
  crownChestGoldForArena,
  isPvpUnlockChoice,
  milestoneById,
  milestoneForHeroSkill,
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
  SKILL_DEMO_SPECS,
} from '../core/skillDemoScripts';
import {
  GEAR_RARITY_META,
  GEAR_TEMPLATES,
  type OwnedGearItem,
} from '../core/knightGear';
import { forgeAnvilSvg, gearItemSvg, waxSealSvg } from './gearIcons';
import {
  renderChestDropModal,
  renderForgeTab,
  renderPlayGearRack,
  type ChestDropModalData,
  type ForgeTabState,
} from './lobbyForgeTab';
import type { LobbySkillDemoBridge } from '../render/skillDemoSandbox';

export type LobbyTabId = 'play' | 'campaign' | 'knights' | 'forge' | 'road';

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

const HERO_ROLE_BRIEF: Record<HeroId, string> = {
  hook: '先锋突击骑',
  ring: '司南控场骑',
  chain: '圣链裁决骑',
  nail: '破甲重装骑',
  arc: '雷影突袭骑',
  well: '套索战术骑',
  mirror: '棱镜圣堂骑',
  quake: '裂岳巨锤骑',
  gale: '驭风双镰骑',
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
  let retries = 0;
  img.onerror = () => {
    if (retries < 2) {
      retries += 1;
      const attempt = retries;
      const sep = src.includes('?') ? '&' : '?';
      window.setTimeout(() => {
        img.src = `${src}${sep}_r=${attempt}`;
      }, attempt * 700);
      return;
    }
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

function crossedSwordsSvg(size = 18): string {
  return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
    <path d="M6 21 L21 6 M16 5 L22 5 L22 11 M5 17 L10 22" fill="none" stroke="#24150B" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M6 21 L21 6" fill="none" stroke="#FFE07D" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M22 21 L7 6 M12 5 L6 5 L6 11 M23 17 L18 22" fill="none" stroke="#24150B" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M22 21 L7 6" fill="none" stroke="#F4A236" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}

function crownIconSvg(size = 18): string {
  return `<svg viewBox="0 0 28 24" width="${size}" height="${Math.round((size * 24) / 28)}" aria-hidden="true">
    <path d="M3 19 L5.5 7 L11 12.5 L14 4.5 L17 12.5 L22.5 7 L25 19 Z" fill="#F5B82E" stroke="#24150B" stroke-width="2.3" stroke-linejoin="round"/>
    <rect x="4" y="18.5" width="20" height="3.2" rx="1.5" fill="#C98312" stroke="#24150B" stroke-width="1.8"/>
  </svg>`;
}

function crownSlotSvg(filled: boolean): string {
  if (!filled) {
    return `<svg viewBox="0 0 28 24" width="22" height="19" aria-hidden="true">
      <path d="M4.2 18.2 L3.4 8.2 L9.8 13 L14 5.4 L18.2 13 L24.6 8.2 L23.8 18.2 Z" fill="rgba(255, 226, 158, 0.06)" stroke="rgba(236, 204, 144, 0.52)" stroke-width="1.5" stroke-linejoin="round" stroke-dasharray="2.3 1.7"/>
      <circle cx="3.4" cy="7.2" r="1.5" fill="none" stroke="rgba(236, 204, 144, 0.5)" stroke-width="1.3"/>
      <circle cx="14" cy="4.2" r="1.7" fill="none" stroke="rgba(236, 204, 144, 0.55)" stroke-width="1.3"/>
      <circle cx="24.6" cy="7.2" r="1.5" fill="none" stroke="rgba(236, 204, 144, 0.5)" stroke-width="1.3"/>
      <rect x="4.2" y="18.2" width="19.6" height="2.8" rx="1.3" fill="rgba(255, 226, 158, 0.06)" stroke="rgba(236, 204, 144, 0.45)" stroke-width="1.3"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 28 24" width="22" height="19" aria-hidden="true">
    <path d="M4.2 18.2 L3.2 8 L9.8 12.8 L14 5 L18.2 12.8 L24.8 8 L23.8 18.2 Z" fill="#FFD43B" stroke="#7C4805" stroke-width="1.35" stroke-linejoin="round"/>
    <path d="M6 17.2 L5.3 10.6 L10.1 14 L14 7.6 L17.9 14 L22.7 10.6 L22 17.2 Z" fill="#FFF3B0" opacity="0.62"/>
    <circle cx="3.2" cy="6.8" r="1.7" fill="#FFF099" stroke="#7C4805" stroke-width="1.2"/>
    <circle cx="14" cy="3.8" r="1.95" fill="#FFF3B0" stroke="#7C4805" stroke-width="1.2"/>
    <circle cx="24.8" cy="6.8" r="1.7" fill="#FFF099" stroke="#7C4805" stroke-width="1.2"/>
    <rect x="4" y="18" width="20" height="3.2" rx="1.4" fill="#E59A16" stroke="#7C4805" stroke-width="1.3"/>
    <circle cx="14" cy="14.6" r="1.75" fill="#E03131" stroke="#5C1908" stroke-width="1"/>
  </svg>`;
}

function targetGuideSvg(size = 16): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="#E8590C" stroke="#24150B" stroke-width="2.2"/>
    <circle cx="12" cy="12" r="5.4" fill="#FFF4E6" stroke="#24150B" stroke-width="1.6"/>
    <circle cx="12" cy="12" r="2.2" fill="#C92A2A"/>
  </svg>`;
}

function modeEmblemSvg(choice: LobbyModeChoice): string {
  if (choice === 'arenaBrawl') {
    return `<svg viewBox="0 0 26 28" width="20" height="22" aria-hidden="true">
      <path d="M13.5 2.5 C15 8 21.5 10.5 21.5 17.5 C21.5 22.8 17.6 25.8 13 25.8 C8.4 25.8 4.5 22.5 4.5 17.2 C4.5 13 7.2 10 8.8 8.2 C8.4 11 10.2 12.4 11.2 11.8 C10.4 8.2 11.5 4.8 13.5 2.5 Z" fill="#FF922B" stroke="#24150B" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M13 12.5 C14.5 15 17 16.4 17 19.5 C17 22 15.2 23.6 13 23.6 C10.8 23.6 9.2 22 9.2 19.5 C9.2 17.2 11.2 15.2 13 12.5 Z" fill="#FFE066"/>
    </svg>`;
  }
  if (choice === 'royalPolo') {
    return `<svg viewBox="0 0 26 26" width="20" height="20" aria-hidden="true">
      <circle cx="13" cy="13" r="9.5" fill="#FFE066" stroke="#24150B" stroke-width="2.3"/>
      <path d="M7.5 13 H18.5 M13 7.5 V18.5" stroke="#B4620A" stroke-width="2" stroke-linecap="round"/>
      <circle cx="13" cy="13" r="3" fill="#FFF8DB" stroke="#24150B" stroke-width="1.6"/>
    </svg>`;
  }
  if (choice === 'fourTeams') {
    return `<svg viewBox="0 0 26 26" width="20" height="20" aria-hidden="true">
      <rect x="3.5" y="3.5" width="8.5" height="8.5" rx="2" fill="#E04F3E" stroke="#24150B" stroke-width="2"/>
      <rect x="14" y="3.5" width="8.5" height="8.5" rx="2" fill="#4A89F3" stroke="#24150B" stroke-width="2"/>
      <rect x="3.5" y="14" width="8.5" height="8.5" rx="2" fill="#3FB950" stroke="#24150B" stroke-width="2"/>
      <rect x="14" y="14" width="8.5" height="8.5" rx="2" fill="#F2B830" stroke="#24150B" stroke-width="2"/>
    </svg>`;
  }
  if (choice === 'controlPoint') {
    return `<svg viewBox="0 0 26 26" width="20" height="20" aria-hidden="true">
      <path d="M13 3.5 C8.8 3.5 6.5 6.8 6.5 11.5 V17 L4.5 19.5 H21.5 L19.5 17 V11.5 C19.5 6.8 17.2 3.5 13 3.5 Z" fill="#F2B830" stroke="#24150B" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="13" cy="21.5" r="2.2" fill="#C97D0C" stroke="#24150B" stroke-width="1.8"/>
    </svg>`;
  }
  if (choice === 'bounty8') {
    return crownIconSvg(20);
  }
  if (choice === 'eightKill') {
    return crossedSwordsSvg(20);
  }
  if (choice === 'kofDuel') {
    return `<svg viewBox="0 0 26 26" width="20" height="20" aria-hidden="true">
      <path d="M4 19 L6.2 8.5 L10.2 13 L13 5 L15.8 13 L19.8 8.5 L22 19 Z" fill="#FF6B4A" stroke="#24150B" stroke-width="2.1" stroke-linejoin="round"/>
      <circle cx="8" cy="15.5" r="1.7" fill="#FFE066" stroke="#24150B" stroke-width="1.1"/>
      <circle cx="13" cy="14.2" r="2.0" fill="#FFF3BF" stroke="#24150B" stroke-width="1.2"/>
      <circle cx="18" cy="15.5" r="1.7" fill="#FFE066" stroke="#24150B" stroke-width="1.1"/>
      <rect x="4.5" y="18.8" width="17" height="3" rx="1.3" fill="#E5A51D" stroke="#24150B" stroke-width="1.7"/>
    </svg>`;
  }
  if (choice === 'ironRoyale') {
    return `<svg viewBox="0 0 26 26" width="20" height="20" aria-hidden="true">
      <path d="M13 2.6 L15.8 7.8 L21.4 6.2 L19.2 12.2 L22.2 18.2 L16.2 18.8 L13 23.4 L9.8 18.8 L3.8 18.2 L6.8 12.2 L4.6 6.2 L10.2 7.8 Z" fill="#F59E0B" stroke="#24150B" stroke-width="2" stroke-linejoin="round"/>
      <path d="M9.4 15.6 L10.8 10 L13 12.5 L15.2 10 L16.6 15.6 Z" fill="#FFF3BF" stroke="#24150B" stroke-width="1.4" stroke-linejoin="round"/>
    </svg>`;
  }
  if (choice === 'ironRally') {
    return `<svg viewBox="0 0 26 26" width="20" height="20" aria-hidden="true">
      <path d="M5.5 22 V5.5" stroke="#24150B" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M5.5 22 V5.5" stroke="#FFE07D" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M6.8 5.5 C10.5 3.6 15.5 7.4 21.5 5.2 V14.6 C15.5 16.8 10.5 13.0 6.8 14.9 Z" fill="#FFF8E7" stroke="#24150B" stroke-width="2" stroke-linejoin="round"/>
      <path d="M7.6 6.2 L11.4 5.9 V9.9 L7.6 10.2 Z M15.2 6.8 L19.2 6.0 V10.0 L15.2 10.8 Z M11.4 10.1 L15.2 10.6 V14.3 L11.4 13.8 Z" fill="#24150B"/>
      <path d="M14.5 19.5 L22.5 19.5 M18.5 17.2 L22.5 19.5 L18.5 21.8" fill="none" stroke="#38BDF8" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 26 26" width="20" height="20" aria-hidden="true">
    <rect x="4" y="4" width="18" height="18" rx="4" fill="#FFF3C4" stroke="#24150B" stroke-width="2.3"/>
    <circle cx="9.2" cy="9.2" r="1.8" fill="#24150B"/>
    <circle cx="13" cy="13" r="1.8" fill="#C92A2A"/>
    <circle cx="16.8" cy="16.8" r="1.8" fill="#24150B"/>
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

type BountyChestVisual = 'locked' | 'ready' | 'open';

const BOUNTY_CHEST_PALETTES: readonly {
  lid: string;
  body: string;
  band: string;
  gem: string;
  glow: string;
}[] = [
  { lid: '#BA7B3E', body: '#855123', band: '#D9A74A', gem: '#8FE06C', glow: '#FFE066' },
  { lid: '#7E96AE', body: '#52687E', band: '#E4EEF7', gem: '#7CD4FF', glow: '#9BE2FF' },
  { lid: '#CC4E2C', body: '#8E2E17', band: '#F5C445', gem: '#FFE278', glow: '#FFD43B' },
  { lid: '#E3AA1C', body: '#A56F0C', band: '#FFF0A0', gem: '#7CF8FF', glow: '#FFF08A' },
];

/** 每日悬赏进度条四档里程碑宝箱（锁住 / 可领高亮 / 已打开）。 */
function bountyMilestoneChestSvg(
  stageIdx: number,
  visual: BountyChestVisual,
  size = 36,
): string {
  const pal =
    BOUNTY_CHEST_PALETTES[Math.max(0, Math.min(BOUNTY_CHEST_PALETTES.length - 1, stageIdx))];
  const isGrand = stageIdx >= 3;
  const h = Math.round((size * 40) / 44);

  if (visual === 'open') {
    // 打开的宝箱：盒盖向左上方掀起 22°，清晰露出敞开的中空箱口与底部箱身
    return `<svg viewBox="0 0 44 40" width="${size}" height="${h}" aria-hidden="true">
      <g transform="rotate(-22 10 17.5)">
        <path d="M9 17.2 C9 11.4 13.2 9.4 22 9.4 C30.8 9.4 35 11.4 35 17.2 Z" fill="${pal.lid}" stroke="#23140A" stroke-width="2.1" stroke-linejoin="round"/>
        <rect x="18.8" y="9.5" width="6.4" height="7.8" fill="${pal.band}" stroke="#23140A" stroke-width="1.5"/>
        <path d="M9.4 17.2 H34.6 L33.2 20 H10.8 Z" fill="#4A2B14" stroke="#23140A" stroke-width="1.5" stroke-linejoin="round"/>
      </g>
      <path d="M7.5 22.4 L10.2 16.8 H33.8 L36.5 22.4 Z" fill="#1E1006" stroke="#23140A" stroke-width="2.1" stroke-linejoin="round"/>
      <path d="M11.6 21.1 L13.2 18.2 H30.8 L32.4 21.1 Z" fill="#5A371B" opacity="0.72"/>
      <rect x="7" y="22" width="30" height="13.5" rx="2.8" fill="${pal.body}" stroke="#23140A" stroke-width="2.2"/>
      <rect x="18.6" y="22" width="6.8" height="13.5" fill="${pal.band}" stroke="#23140A" stroke-width="1.6"/>
      <rect x="7" y="21.4" width="30" height="3" fill="${pal.band}" stroke="#23140A" stroke-width="1.6"/>
      <rect x="19.6" y="22.6" width="4.8" height="3.2" rx="1" fill="#23140A"/>
    </svg>`;
  }

  const crownCrest = isGrand
    ? `<path d="M15.6 9.5 L17 4.8 L19.8 7.4 L22 3.6 L24.2 7.4 L27 4.8 L28.4 9.5 Z" fill="#FFD43B" stroke="#23140A" stroke-width="1.7" stroke-linejoin="round"/>`
    : '';

  if (visual === 'ready') {
    return `<svg viewBox="0 0 44 40" width="${size}" height="${h}" aria-hidden="true">
      <ellipse cx="22" cy="22" rx="19" ry="14" fill="${pal.glow}" opacity="0.26"/>
      ${crownCrest}
      <path d="M7 18.5 C7 11.8 11.5 8.8 22 8.8 C32.5 8.8 37 11.8 37 18.5 Z" fill="${pal.lid}" stroke="#23140A" stroke-width="2.2" stroke-linejoin="round"/>
      <rect x="7" y="18.5" width="30" height="15.5" rx="3" fill="${pal.body}" stroke="#23140A" stroke-width="2.2"/>
      <rect x="18.5" y="8.8" width="7" height="25.2" fill="${pal.band}" stroke="#23140A" stroke-width="1.7"/>
      <rect x="7" y="17" width="30" height="3.6" fill="${pal.band}" stroke="#23140A" stroke-width="1.6"/>
      <circle cx="22" cy="19.4" r="3.4" fill="${pal.gem}" stroke="#23140A" stroke-width="1.6"/>
      <circle cx="20.9" cy="18.3" r="1.1" fill="#FFFFFF" opacity="0.92"/>
      <path d="M5.5 7 L6.6 9.6 L9.2 10.7 L6.6 11.8 L5.5 14.4 L4.4 11.8 L1.8 10.7 L4.4 9.6 Z" fill="#FFF3B0"/>
      <path d="M38.5 6.5 L39.4 8.6 L41.5 9.5 L39.4 10.4 L38.5 12.5 L37.6 10.4 L35.5 9.5 L37.6 8.6 Z" fill="#FFF3B0"/>
    </svg>`;
  }

  return `<svg viewBox="0 0 44 40" width="${size}" height="${h}" aria-hidden="true">
    ${crownCrest}
    <path d="M7 18.5 C7 11.8 11.5 8.8 22 8.8 C32.5 8.8 37 11.8 37 18.5 Z" fill="${pal.lid}" stroke="#23140A" stroke-width="2.2" stroke-linejoin="round"/>
    <rect x="7" y="18.5" width="30" height="15.5" rx="3" fill="${pal.body}" stroke="#23140A" stroke-width="2.2"/>
    <rect x="18.5" y="8.8" width="7" height="25.2" fill="${pal.band}" stroke="#23140A" stroke-width="1.7"/>
    <rect x="7" y="17" width="30" height="3.6" fill="${pal.band}" stroke="#23140A" stroke-width="1.6"/>
    <path d="M18.6 19.6 V16.4 C18.6 13.8 20.1 12.3 22 12.3 C23.9 12.3 25.4 13.8 25.4 16.4 V19.6" fill="none" stroke="#23140A" stroke-width="4" stroke-linecap="round"/>
    <path d="M18.6 19.6 V16.4 C18.6 13.8 20.1 12.3 22 12.3 C23.9 12.3 25.4 13.8 25.4 16.4 V19.6" fill="none" stroke="#DFE7EE" stroke-width="1.9" stroke-linecap="round"/>
    <rect x="15.8" y="19" width="12.4" height="10.2" rx="2.3" fill="#B8C4CE" stroke="#23140A" stroke-width="2"/>
    <circle cx="22" cy="23.1" r="1.4" fill="#23140A"/>
    <path d="M22 24.1 V26.6" stroke="#23140A" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}

function formatChestCountdown(remainSec: number): string {
  const safe = Math.max(0, Math.ceil(remainSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/** 皇家比武主大厅：匹配出战（钩刺与PvP初始解锁） / 英雄战役（免解锁满配试炼） / 骑士名册（介绍+技能+荣耀大道跳转） / 荣耀大道（其余骑士与强化解锁+全节点点击悬浮窗）。 */
export function createLobbyView(host: HTMLElement, opts: LobbyViewOpts): LobbyView {
  let activeTab: LobbyTabId = 'play';
  let inspectHero: HeroId = opts.getHero();
  let inspectSkillSlot: SkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
  let inspectModeChoice: PvpUnlockChoice | null = null;
  let modeDrawerOpen = false;
  let bountyDrawerOpen = false;
  let inspectBountyStageId: DailyBountyStageId | null = null;
  let selectedChapterId: CampaignChapterId = 'ch1_hook';
  let openSkillSlot: SkillSlot | null = null;
  let openRoadMilestoneId: string | null = null;
  let focusedRoadMilestoneId: string | null = null;
  let pendingScrollRoadId: string | null = null;
  let savedRoadScrollLeft = 0;
  let savedRosterScrollTop = 0;
  let savedCampaignScrollTop = 0;
  let visible = false;
  let toastMsg = '';
  let toastTimer = 0;
  let activeHeroSwitch: { hero: HeroId; dir: -1 | 1 } | null = null;
  let switchAnimTimer = 0;
  let crownBurstTimer = 0;
  let goldPulseActive = false;
  let goldPulseTimer = 0;
  const forgeState: ForgeTabState = {
    filterSlot: 'all',
    selectedUid: null,
    hero: opts.getHero(),
    flashCraftUid: null,
  };
  let chestDropModal: ChestDropModalData | null = null;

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

  const fieldBox = el('div', 'lobbyFieldBox');
  const topBeam = el('header', 'lobbyTopBeam');
  const stageBody = el('main', 'lobbyStageBody');
  const chestModalHost = el('div', 'lobbyChestModalHost');

  const crownBurstEl = el('div', 'lobbyCrownAutoBurst');
  crownBurstEl.setAttribute('aria-live', 'polite');
  crownBurstEl.dataset.crownAutoAnim = '1';

  const toastEl = el('div', 'lobbyToast');
  toastEl.setAttribute('aria-live', 'polite');

  fieldBox.append(topBeam, stageBody, chestModalHost, crownBurstEl, toastEl);
  root.appendChild(fieldBox);
  host.appendChild(root);

  const playCrownAutoBurstAnim = (info: {
    totalGold: number;
    totalVouchers: number;
    totalWax: number;
    gearsGranted: readonly OwnedGearItem[];
    titlesUnlocked: readonly string[];
  }): void => {
    if (crownBurstTimer) {
      window.clearTimeout(crownBurstTimer);
      crownBurstTimer = 0;
    }
    crownBurstEl.replaceChildren();
    crownBurstEl.dataset.goldGranted = String(info.totalGold);
    crownBurstEl.dataset.vouchersGranted = String(info.totalVouchers);
    crownBurstEl.dataset.waxGranted = String(info.totalWax);
    crownBurstEl.dataset.gearCount = String(info.gearsGranted.length);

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
    if (info.totalWax > 0) {
      const waxTag = el('span', 'crownAutoWaxTag');
      waxTag.innerHTML = `${waxSealSvg(16)}<span>火漆 +${info.totalWax}</span>`;
      rewardRow.appendChild(waxTag);
    }

    const topGear = info.gearsGranted[info.gearsGranted.length - 1];
    const bonusParts: string[] = [`双倍奖杯券 +${info.totalVouchers}`];
    if (info.titlesUnlocked.length > 0) {
      bonusParts.push(`新称号「${info.titlesUnlocked.join(' / ')}」`);
    } else if (topGear) {
      bonusParts.push('战具已入铁匠铺军械库');
    } else {
      bonusParts.push('金币已直接入账');
    }
    const subLine = el('span', 'crownAutoBonusSub', bonusParts.join(' · '));

    stageCard.append(ribbon, chestWrap, rewardRow);
    if (topGear) {
      const tpl = GEAR_TEMPLATES[topGear.templateId];
      const rm = GEAR_RARITY_META[topGear.rarity];
      const gearStrip = el('div', `crownAutoGearStrip isRarity-${topGear.rarity}`);
      const gIcon = el('span', 'crownAutoGearIcon');
      gIcon.innerHTML = gearItemSvg(topGear.templateId, topGear.rarity, 28);
      const gText = el('span', 'crownAutoGearText');
      gText.append(
        el('span', `gearRarityBadge isMini isRarity-${topGear.rarity}`, rm.label),
        el('strong', '', tpl.name),
      );
      gearStrip.append(gIcon, gText);
      stageCard.appendChild(gearStrip);
    }
    stageCard.appendChild(subLine);
    crownBurstEl.append(backdrop, sunburst, coinsField, stageCard);

    crownBurstEl.classList.remove('isPlaying');
    void crownBurstEl.offsetWidth;
    crownBurstEl.classList.add('isPlaying');
    crownBurstTimer = window.setTimeout(() => {
      crownBurstEl.classList.remove('isPlaying');
      crownBurstTimer = 0;
    }, 2850);
  };

  /** 出战斗返回大厅时自动判定皇冠宝箱是否满 3 次：满则无需点击直接发大量金币+火漆+高品战具并播放开箱动画。 */
  const drainAndAnimateAutoCrownChest = (): boolean => {
    if (opts.meta.getState().crownProgress < CROWN_CHEST_TARGET) {
      return false;
    }
    let totalGold = 0;
    let totalVouchers = 0;
    let totalWax = 0;
    let openedCount = 0;
    const titlesUnlocked: string[] = [];
    const gearsGranted: OwnedGearItem[] = [];
    while (opts.meta.getState().crownProgress >= CROWN_CHEST_TARGET) {
      const got = opts.meta.openCrownChest();
      if (!got.ok) {
        break;
      }
      openedCount += 1;
      totalGold += got.goldGranted;
      totalVouchers += got.voucherGranted;
      totalWax += got.waxGranted ?? 0;
      if (got.bonusTitle) {
        titlesUnlocked.push(got.bonusTitle);
      }
      if (got.gearGranted) {
        gearsGranted.push(got.gearGranted);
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
    playCrownAutoBurstAnim({ totalGold, totalVouchers, totalWax, gearsGranted, titlesUnlocked });
    return true;
  };

  root.addEventListener('click', (ev) => {
    const target = ev.target;
    if (bountyDrawerOpen) {
      const keepBounty =
        target instanceof Element &&
        (target.closest('.lobbyBountyModal') || target.closest('.lobbyBountyToggleBtn'));
      if (!keepBounty) {
        bountyDrawerOpen = false;
        inspectBountyStageId = null;
        render();
        return;
      }
    }
    if (modeDrawerOpen) {
      const keepDrawer =
        target instanceof Element &&
        (target.closest('.lobbyModeDrawer') || target.closest('.lobbyModeCardA'));
      if (!keepDrawer) {
        modeDrawerOpen = false;
        render();
        return;
      }
    }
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
        return;
      }
    }
    if (
      activeTab !== 'play' &&
      (target === root || target === fieldBox || target === stageBody)
    ) {
      switchNavTab('play');
    }
  });

  const onWindowKeyDown = (ev: KeyboardEvent): void => {
    if (!visible || ev.key !== 'Escape') {
      return;
    }
    if (document.querySelector('.settingsOverlay.isOn, .helpOverlay.isOn')) {
      return;
    }
    if (chestDropModal !== null) {
      ev.preventDefault();
      chestDropModal = null;
      render();
      return;
    }
    if (activeTab === 'play') {
      if (inspectBountyStageId !== null) {
        ev.preventDefault();
        inspectBountyStageId = null;
        render();
        return;
      }
      if (bountyDrawerOpen || modeDrawerOpen || openSkillSlot !== null) {
        ev.preventDefault();
        bountyDrawerOpen = false;
        inspectBountyStageId = null;
        modeDrawerOpen = false;
        openSkillSlot = null;
        render();
      }
      return;
    }
    ev.preventDefault();
    if (openRoadMilestoneId !== null) {
      openRoadMilestoneId = null;
      focusedRoadMilestoneId = null;
      render();
      return;
    }
    switchNavTab('play');
  };
  window.addEventListener('keydown', onWindowKeyDown);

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
    modeDrawerOpen = false;
    bountyDrawerOpen = false;
    chestDropModal = null;
    activeTab = 'road';
    focusedRoadMilestoneId = milestoneId;
    openRoadMilestoneId = milestoneId;
    pendingScrollRoadId = milestoneId;
    render();
  };

  const jumpToCampaignChapter = (chapterId: CampaignChapterId): void => {
    openSkillSlot = null;
    modeDrawerOpen = false;
    bountyDrawerOpen = false;
    chestDropModal = null;
    openRoadMilestoneId = null;
    focusedRoadMilestoneId = null;
    selectedChapterId = chapterId;
    activeTab = 'campaign';
    render();
  };

  const switchNavTab = (nextTab: LobbyTabId): void => {
    openSkillSlot = null;
    modeDrawerOpen = false;
    bountyDrawerOpen = false;
    chestDropModal = null;
    forgeState.flashCraftUid = null;
    if (nextTab !== 'road') {
      openRoadMilestoneId = null;
      focusedRoadMilestoneId = null;
    }
    const prevTab = activeTab;
    activeTab = nextTab;
    if (nextTab === 'knights') {
      inspectHero = opts.getHero();
      if (prevTab !== 'knights') {
        savedRosterScrollTop = 0;
      }
    } else if (nextTab === 'forge') {
      const unlocked = opts.meta.unlockedHeroes();
      const curHero = opts.getHero();
      forgeState.hero = unlocked.includes(curHero) ? curHero : (unlocked[0] ?? 'hook');
      opts.meta.markAllGearSeen();
    } else if (nextTab === 'campaign' && prevTab !== 'campaign') {
      selectedChapterId = pickFrontierCampaignChapter();
      savedCampaignScrollTop = 0;
    }
    if (nextTab === 'play' || nextTab === 'campaign' || nextTab === 'knights' || nextTab === 'forge') {
      opts.meta.markLobbyTabSeen(nextTab);
    }
    render();
  };

  const attachBoardCloseBtn = (board: HTMLElement): void => {
    const closeBtn = el('button', 'lobbyBoardCloseBtnA', '×');
    closeBtn.type = 'button';
    closeBtn.dataset.lobbyAction = 'close-board';
    closeBtn.setAttribute('aria-label', '关闭并返回主界面');
    closeBtn.title = '返回主界面 (Esc)';
    closeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      switchNavTab('play');
    });
    board.appendChild(closeBtn);
  };

  const renderTopBeam = (): void => {
    const state = opts.meta.getState();
    const arena = arenaForTrophies(state.trophies);
    const next = nextArenaFor(state.trophies);
    const unlockedList = opts.meta.unlockedHeroes();
    const pvpUnlocked = opts.meta.isPvpUnlocked();
    const equippedHero = opts.getHero();
    const showHero: HeroId =
      pvpUnlocked && opts.meta.isHeroUnlocked(equippedHero) ? equippedHero : (unlockedList[0] ?? 'hook');

    topBeam.replaceChildren();
    topBeam.classList.toggle('isPlayFloating', activeTab === 'play');

    let leftWidget: HTMLElement;
    if (activeTab === 'play') {
      const leftPlaque = el('button', 'lobbyTopPlaque isFloatingCardA');
      leftPlaque.type = 'button';
      leftPlaque.dataset.lobbyAction = 'open-road';
      leftPlaque.title = next
        ? `${arena.name} · 距${next.shortName}差 ${Math.max(0, next.minTrophies - state.trophies)} 杯（点击查看荣耀大道）`
        : `${arena.name} · 最高 ${state.bestTrophies} 杯（点击查看荣耀大道）`;

      const crestBox = el('span', 'lobbyCrestBoxA');
      crestBox.innerHTML = arenaBadgeCrestSvg(arena);

      const rankInfo = el('span', 'lobbyRankInfoA');
      const rankRow = el('span', 'lobbyRankRowA');
      rankRow.appendChild(el('strong', 'lobbyArenaCapsuleName', arena.name));
      const cupPill = el('span', 'lobbyCupBadgeA');
      const goblet = el('span', 'lobbyGobletIcon');
      goblet.innerHTML = trophyGobletSvg();
      cupPill.append(goblet, el('strong', 'lobbyCupNum', String(state.trophies)));
      rankRow.appendChild(cupPill);

      const progTrack = el('span', 'lobbyTopProgTrack');
      const progFill = el('span', 'lobbyTopProgFill');
      const pct = next
        ? Math.max(
            8,
            Math.min(
              100,
              ((state.trophies - arena.minTrophies) / Math.max(1, next.minTrophies - arena.minTrophies)) * 100,
            ),
          )
        : 100;
      progFill.style.width = `${pct}%`;
      progTrack.appendChild(progFill);
      rankInfo.append(rankRow, progTrack);

      leftPlaque.append(crestBox, rankInfo);
      leftPlaque.addEventListener('click', (ev) => {
        ev.preventDefault();
        switchNavTab('road');
      });
      leftWidget = leftPlaque;
    } else {
      const backBtn = el('button', 'lobbyBackHomeBtnA');
      backBtn.type = 'button';
      backBtn.dataset.lobbyNav = 'play';
      backBtn.dataset.lobbyAction = 'back-home';
      backBtn.title = '返回对战主界面 (Esc)';
      backBtn.append(
        el('span', 'lobbyBackArrowA', '←'),
        el('span', 'lobbyTabLabel', '返回主界面'),
      );
      backBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        switchNavTab('play');
      });
      leftWidget = backBtn;
    }

    // 顶部中轴：主大厅展示暖羊皮皇家出战铭牌（点击直达骑士名册换骑；已解锁 >= 2 人时左右附轻巧快切箭标）；二级页展示三大功能分页切换胶囊条
    let centerWidget: HTMLElement;
    if (activeTab === 'play') {
      const unlockedOrdered = allHeroesRankOrder().filter((id) => opts.meta.isHeroUnlocked(id));
      const hasNewHero = unlockedOrdered.some((id) => id !== showHero && opts.meta.isHeroNew(id));
      const canQuickCycle = pvpUnlocked && unlockedOrdered.length >= 2;

      const headerWrap = el('div', 'lobbyHeroHeaderWrap');
      headerWrap.dataset.unlockedCount = String(unlockedOrdered.length);
      headerWrap.dataset.totalCount = String(HERO_IDS.length);

      const cycleUnlockedHero = (dir: -1 | 1): void => {
        if (unlockedOrdered.length < 2) {
          return;
        }
        const curIdx = unlockedOrdered.indexOf(showHero);
        const safeIdx = curIdx >= 0 ? curIdx : 0;
        const nextIdx = (safeIdx + dir + unlockedOrdered.length) % unlockedOrdered.length;
        modeDrawerOpen = false;
        bountyDrawerOpen = false;
        tryPickBattleHero(unlockedOrdered[nextIdx], dir);
      };

      const prevBtn = el(
        'button',
        canQuickCycle ? 'lobbyHeroQuickArrow isPrev' : 'lobbyHeroQuickArrow isPrev isDisabled',
      );
      prevBtn.type = 'button';
      prevBtn.dataset.lobbyAction = 'prev-hero';
      prevBtn.disabled = !canQuickCycle;
      prevBtn.setAttribute('aria-label', canQuickCycle ? '切换上一位已解锁骑士' : '解锁更多骑士后可快捷切换');
      prevBtn.title = canQuickCycle ? '切换上一位已解锁骑士' : '初始仅解锁 1 位骑士，解锁更多骑士后即可快捷切换';
      prevBtn.innerHTML =
        '<svg width="10" height="14" viewBox="0 0 10 14" fill="none" aria-hidden="true"><path d="M7.8 2L2.6 7L7.8 12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      prevBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!canQuickCycle) {
          return;
        }
        cycleUnlockedHero(-1);
      });
      headerWrap.appendChild(prevBtn);

      const heroPill = el('button', 'lobbyHeroHeaderPill');
      heroPill.type = 'button';
      heroPill.dataset.lobbyAction = 'open-knights-roster';
      heroPill.dataset.isNew = hasNewHero ? '1' : '0';
      heroPill.title = '点击前往「骑士名册」切换出战骑士或查看技能演示';

      const nameRow = el('span', 'lobbyHeroPillText');
      const heroStyleMode = opts.meta.getHeroStyleMode(showHero);
      const heroStyles = heroPlaystyles(showHero);
      const heroAnyUnlocked = techIdsForHero(showHero).some(
        (tid) => opts.meta.isTechUnlocked(tid) && opts.meta.isTechEnabled(tid),
      );
      const activeStyleTag = heroAnyUnlocked
        ? heroStyleMode === 'a'
          ? heroStyles.a.name
          : heroStyleMode === 'b'
            ? heroStyles.b.name
            : '双派混搭'
        : HERO_ROLE_BRIEF[showHero];
      nameRow.append(
        el('strong', 'lobbyScrollHeroName', heroZh(showHero)),
        el('span', 'lobbyHeroPillDot', '·'),
        el(
          'span',
          'lobbyScrollMountTag',
          pvpUnlocked ? activeStyleTag : `${HERO_ROLE_BRIEF[showHero]} · 待解锁`,
        ),
      );

      const switchChip = el('span', 'lobbyHeroSwitchChip');
      switchChip.append(
        el('span', 'lobbyHeroSwitchArrows', '⇄'),
        el('span', 'lobbyHeroSwitchLabel', '换骑'),
        el('span', 'lobbyHeroSwitchCount', `${unlockedOrdered.length}/${HERO_IDS.length}`),
      );
      if (hasNewHero) {
        switchChip.appendChild(makeNewBadge('isPillChipBadge'));
      }

      heroPill.append(nameRow, switchChip);
      heroPill.addEventListener('click', (ev) => {
        ev.preventDefault();
        modeDrawerOpen = false;
        bountyDrawerOpen = false;
        switchNavTab('knights');
      });
      headerWrap.appendChild(heroPill);

      const nextBtn = el(
        'button',
        canQuickCycle ? 'lobbyHeroQuickArrow isNext' : 'lobbyHeroQuickArrow isNext isDisabled',
      );
      nextBtn.type = 'button';
      nextBtn.dataset.lobbyAction = 'next-hero';
      nextBtn.disabled = !canQuickCycle;
      nextBtn.setAttribute('aria-label', canQuickCycle ? '切换下一位已解锁骑士' : '解锁更多骑士后可快捷切换');
      nextBtn.title = canQuickCycle ? '切换下一位已解锁骑士' : '初始仅解锁 1 位骑士，解锁更多骑士后即可快捷切换';
      nextBtn.innerHTML =
        '<svg width="10" height="14" viewBox="0 0 10 14" fill="none" aria-hidden="true"><path d="M2.2 2L7.4 7L2.2 12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      nextBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (!canQuickCycle) {
          return;
        }
        cycleUnlockedHero(1);
      });
      headerWrap.appendChild(nextBtn);

      centerWidget = headerWrap;
    } else {
      const claimCount = opts.meta.claimableMilestones().length;
      const unseenGear = opts.meta.unseenGearCount();
      const subNav = el('nav', 'lobbySubNavPill');
      subNav.setAttribute('aria-label', '大厅分页');
      const items: readonly { id: LobbyTabId; label: string; badge?: number }[] = [
        { id: 'knights', label: '骑士名册' },
        { id: 'forge', label: '铁匠铺', badge: unseenGear },
        { id: 'campaign', label: '英雄战役' },
        { id: 'road', label: '荣耀大道', badge: claimCount },
      ];
      for (const item of items) {
        const tabBtn = el('button', 'lobbySubNavBtn');
        tabBtn.type = 'button';
        tabBtn.dataset.lobbyNav = item.id;
        tabBtn.classList.toggle('isOn', activeTab === item.id);
        const tabIsNew =
          activeTab !== item.id &&
          (item.id === 'campaign' || item.id === 'knights' || item.id === 'forge') &&
          opts.meta.isLobbyTabNew(item.id);
        tabBtn.dataset.isNew = tabIsNew ? '1' : '0';
        tabBtn.appendChild(el('span', 'lobbyTabLabel', item.label));
        if (item.badge && item.badge > 0) {
          tabBtn.appendChild(el('span', 'lobbyGoldOrbBadge isInlineSub', String(item.badge)));
        } else if (tabIsNew) {
          tabBtn.appendChild(makeNewBadge('isTabBadge'));
        }
        tabBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          if (item.id === 'campaign' && !opts.meta.isPveUnlocked()) {
            showToast('「英雄战役」未解锁 · 完成 1 局「破阵擂台」（不论胜负）即可开启英雄战役与皇家马球！');
            return;
          }
          switchNavTab(item.id);
        });
        subNav.appendChild(tabBtn);
      }
      centerWidget = subNav;
    }

    const rightControls = el('div', 'lobbyTopControls');

    const goldBtn = el(
      'button',
      goldPulseActive ? 'lobbyGoldPlaque isCoinPillA isGoldGainPulse' : 'lobbyGoldPlaque isCoinPillA',
    );
    goldBtn.type = 'button';
    goldBtn.dataset.lobbyAction = 'open-road-gold';
    goldBtn.title = '金币余额（PvP 获胜宝箱、战后翻牌与皇冠宝箱产出 · 用于荣耀大道解锁与铁匠铺重铸升品）';
    const coinIcon = el('span', 'lobbyGoldCoinIcon');
    coinIcon.innerHTML = goldCoinSvg(20);
    goldBtn.append(coinIcon, el('strong', 'lobbyGoldNum', String(state.gold)));
    goldBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      switchNavTab('road');
    });
    rightControls.appendChild(goldBtn);

    const waxBtn = el('button', 'lobbyWaxPlaque isWaxPillA');
    waxBtn.type = 'button';
    waxBtn.dataset.lobbyAction = 'open-forge-wax';
    waxBtn.title = `重铸火漆 ${state.reforgeWax}（开启宝箱、每日悬赏与战后翻牌产出 · 点击前往皇家铁匠铺重铸词条与淬火升品）`;
    const waxIcon = el('span', 'lobbyWaxIcon');
    waxIcon.innerHTML = waxSealSvg(17);
    waxBtn.append(waxIcon, el('strong', 'lobbyWaxNum', String(state.reforgeWax)));
    waxBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      switchNavTab('forge');
    });
    rightControls.appendChild(waxBtn);

    const tutIsNew = opts.meta.isTutorialNew();
    const tutWrap = el('div', 'lobbyTutorialWrap');
    const tutBtn = el(
      'button',
      tutIsNew ? 'lobbyTutorialBtn isTutPillA isRecommended' : 'lobbyTutorialBtn isTutPillA',
    );
    tutBtn.type = 'button';
    tutBtn.dataset.lobbyAction = 'start-tutorial';
    tutBtn.dataset.isNew = tutIsNew ? '1' : '0';
    tutBtn.title = '【钩刺】五技与快捷键 1–5 + 鼠标瞄准操作引导';
    const tutIcon = el('span', 'lobbyTutSvgWrap');
    tutIcon.innerHTML = targetGuideSvg(16);
    tutBtn.append(tutIcon, el('span', 'lobbyTutorialLabel', '引导'));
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

    if (tutIsNew && activeTab === 'play' && !modeDrawerOpen && !bountyDrawerOpen) {
      const guideTip = el('button', 'lobbyTutorialGuideTip');
      guideTip.type = 'button';
      guideTip.dataset.tutorialGuide = '1';
      guideTip.setAttribute('aria-label', '点击进入新手引导');
      const pointerRow = el('span', 'lobbyTutorialGuideMain');
      pointerRow.append(
        el('span', 'lobbyTutorialGuideHand', '☝'),
        el('strong', 'lobbyTutorialGuideTitle', '新手推荐：1 分钟上手操作'),
      );
      const subRow = el('span', 'lobbyTutorialGuideSub', '亦可直接点右下「开始对战」');
      guideTip.append(pointerRow, subRow);
      guideTip.addEventListener('click', triggerTutorial);
      tutWrap.appendChild(guideTip);
    }
    rightControls.appendChild(tutWrap);

    const helpBtn = el('button', 'lobbySquareBtn isWoodIconA', '?');
    helpBtn.type = 'button';
    helpBtn.setAttribute('aria-label', '怎么玩');
    helpBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenHelp(inspectModeChoice ?? opts.meta.getState().preferredMode);
    });

    const gearBtn = el('button', 'lobbySquareBtn isWoodIconA');
    gearBtn.type = 'button';
    gearBtn.setAttribute('aria-label', '设置');
    gearBtn.innerHTML = gearSvg();
    gearBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenSettings();
    });

    rightControls.append(helpBtn, gearBtn);
    topBeam.append(leftWidget, centerWidget, rightControls);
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
        if (hintDir === undefined && prevIdx >= 0 && nextIdx >= 0) {
          resolvedDir = nextIdx >= prevIdx ? 1 : -1;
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
    const unlockedList = opts.meta.unlockedHeroes();
    const pvpUnlocked = opts.meta.isPvpUnlocked();
    const equippedHero = opts.getHero();
    const showHero: HeroId =
      pvpUnlocked && opts.meta.isHeroUnlocked(equippedHero) ? equippedHero : (unlockedList[0] ?? 'hook');

    const grid = el('div', 'lobbyPlayStage lobbyPlayStageA');
    const switchingNow = activeHeroSwitch !== null && activeHeroSwitch.hero === showHero;

    // ========== 中轴主角：露天皇家校场石台 + 大立绘（点击直达骑士名册换骑）+ 5 技能徽章 ==========
    const centerCol = el('section', 'lobbyLeftShowcase lobbyCenterStageA');
    centerCol.classList.toggle('isSkillPopOpen', openSkillSlot !== null);
    if (switchingNow && activeHeroSwitch) {
      centerCol.classList.add('isHeroSwitching');
      centerCol.dataset.switchDir = activeHeroSwitch.dir > 0 ? 'next' : 'prev';
      centerCol.style.setProperty('--switch-dx', String(activeHeroSwitch.dir));
    }

    const pedestalStage = el('div', 'lobbyPedestalStageA');
    const stonePedestal = el('div', 'lobbyStonePedestalA');
    stonePedestal.setAttribute('aria-hidden', 'true');
    stonePedestal.appendChild(el('span', 'lobbyStonePedestalInnerA'));

    const standeeWrap = el(
      'button',
      pvpUnlocked ? 'lobbyStandeeWrap isOpenStageA' : 'lobbyStandeeWrap isOpenStageA isPreviewLocked',
    );
    standeeWrap.type = 'button';
    standeeWrap.dataset.lobbyAction = 'standee-open-knights';
    standeeWrap.setAttribute('aria-label', `${heroZh(showHero)}与坐骑，点击前往骑士名册切换出战骑士`);
    standeeWrap.title = '点击前往「骑士名册」切换出战骑士或查看技能演示';
    const standeeAura = el('span', 'lobbyStandeeAura');
    standeeAura.setAttribute('aria-hidden', 'true');
    const standeeImg = makeImg(heroStandeeUrl(showHero), 'lobbyStandeeImg isLargeA', `${heroZh(showHero)}与坐骑`);
    standeeWrap.append(standeeAura, standeeImg);
    standeeWrap.addEventListener('click', (ev) => {
      ev.preventDefault();
      modeDrawerOpen = false;
      bountyDrawerOpen = false;
      switchNavTab('knights');
    });

    pedestalStage.append(stonePedestal, standeeWrap);

    const hexWrap = el('div', 'lobbyHexWrap isSkillTrayA');
    const hexRow = el('div', 'lobbyHexRow');
    const techSlots = heroTechSlots(showHero);
    const heroProfile = heroKitProfileOf(showHero);
    const heroArch = heroArchetypeOf(showHero);
    // 主大厅底盘与技能条顺序：[P 常驻被动] + [1 / 2 / 3 主动技] + [4 必杀技]
    const allSlots: readonly SkillSlot[] = [
      heroProfile.passive.canonicalSlot,
      heroProfile.activeSlots[0],
      heroProfile.activeSlots[1],
      heroProfile.activeSlots[2],
      5,
    ];

    allSlots.forEach((slotNum, orderIdx) => {
      const overview = lobbySkillOverview(showHero, slotNum);
      const techSlot = slotNum <= 4 ? techSlots[slotNum - 1] : undefined;
      const isPassive = isHeroPassiveSlot(showHero, slotNum);
      const disp = canonicalToDisplaySlot(showHero, slotNum);
      const isEnhanced =
        techSlot?.kind === 'live' &&
        opts.meta.isTechUnlocked(techSlot.techId) &&
        opts.meta.isTechEnabled(techSlot.techId);
      const iconUrl = slotNum === 5 ? skillIconUrl(showHero, 5) : (techSlot?.iconUrl ?? skillIconUrl(showHero, slotNum));

      const hexBtn = el('button', 'lobbyHexBadge isSquareMedalA');
      hexBtn.type = 'button';
      hexBtn.dataset.lobbySkillSlot = String(slotNum);
      hexBtn.dataset.skillKind = slotNum === 5 ? 'ult' : isPassive ? 'passive' : 'active';
      hexBtn.setAttribute('aria-label', `${overview.name}${isEnhanced ? '（已加强）' : ''}`);
      hexBtn.setAttribute('aria-expanded', openSkillSlot === slotNum ? 'true' : 'false');
      hexBtn.classList.toggle('isLit', Boolean(isEnhanced));
      hexBtn.classList.toggle('isUlt', slotNum === 5);
      hexBtn.classList.toggle('isPassive', isPassive);
      hexBtn.classList.toggle('isActive', openSkillSlot === slotNum);
      hexBtn.style.setProperty('--skill-stagger', String(orderIdx));
      hexBtn.title = isPassive
        ? `常驻被动 · ${overview.name}（${heroArch.label} · 点击查看说明）`
        : isEnhanced
          ? `${overview.name}（已强化 · 点击查看说明）`
          : `${overview.name}（点击查看技能说明）`;

      const inner = el('span', 'lobbyHexInner');
      mountSkillIcon(inner, iconUrl, 'lobbyHexImg', showHero, slotNum, overview.name);
      const keyCap = el(
        'span',
        isPassive ? 'lobbySkillKeyCapA isPassiveCap' : 'lobbySkillKeyCapA',
        disp === 'P' ? 'P' : String(disp),
      );
      keyCap.setAttribute('aria-hidden', 'true');
      hexBtn.append(inner, keyCap);

      if (isEnhanced) {
        const star = el('span', 'lobbyHexBoostStar', '★');
        star.setAttribute('aria-hidden', 'true');
        hexBtn.appendChild(star);
      }

      hexBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        clearHeroSwitchAnim();
        modeDrawerOpen = false;
        bountyDrawerOpen = false;
        openSkillSlot = openSkillSlot === slotNum ? null : slotNum;
        render();
      });
      hexRow.appendChild(hexBtn);
    });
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
      const popOrderIdx = allSlots.indexOf(openSkillSlot);
      pop.style.setProperty('--pop-slot-offset', String((popOrderIdx >= 0 ? popOrderIdx : 2) - 2));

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
      if (activeEnhanced && activeTechSlot?.kind === 'live') {
        const activeBranch = opts.meta.getTechBranch(activeTechSlot.techId);
        const branchSpec = techBranchSpec(activeTechSlot.techId, activeBranch);
        titleStack.appendChild(
          el(
            'span',
            'lobbySkillPopBoostChip',
            `★ ${branchSpec.tag} · ${branchSpec.name}`,
          ),
        );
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
        const activeBranch = opts.meta.getTechBranch(activeTechSlot.techId);
        const branchSpec = techBranchSpec(activeTechSlot.techId, activeBranch);
        const boostBox = el('div', 'lobbySkillPopBoost');
        boostBox.append(
          el(
            'div',
            'lobbySkillPopBoostTitle',
            `★ 加强说明 · 流派 ${activeBranch.toUpperCase()}「${branchSpec.name}」`,
          ),
          el('p', 'lobbySkillPopBoostText', branchSpec.effect),
        );
        pop.appendChild(boostBox);
      }

      hexWrap.appendChild(pop);
    }

    const skillBarRow = el('div', 'lobbySkillBarRow');
    skillBarRow.appendChild(hexWrap);
    centerCol.append(pedestalStage, skillBarRow);

    // ========== 左下军需与导航坞：双层宝箱匣（上眉栏 3 皇冠虚影变实体 + 下排 4 槽胜场宝箱） + 下排三大功能卡 ==========
    const bottomLeftDock = el(
      'aside',
      bountyDrawerOpen ? 'lobbyBottomLeftDockA isBountyOpen' : 'lobbyBottomLeftDockA',
    );

    const chestTray = el('div', 'lobbyBattleChestRack lobbyChestTrayA');
    chestTray.setAttribute('aria-label', '皇冠与胜场宝箱匣');

    const chestReady = state.crownProgress >= CROWN_CHEST_TARGET;
    const expectedCrownGold = crownChestGoldForArena(arena.index);
    const crownHeaderBtn = el(
      'button',
      chestReady
        ? 'lobbyChestPlaque isCrownHeaderA isReady'
        : 'lobbyChestPlaque isCrownHeaderA',
    );
    crownHeaderBtn.type = 'button';
    crownHeaderBtn.dataset.lobbyAction = 'open-chest';
    crownHeaderBtn.dataset.crownProgress = String(state.crownProgress);
    const remainCrowns = Math.max(0, CROWN_CHEST_TARGET - state.crownProgress);
    crownHeaderBtn.title = chestReady
      ? `皇冠已集满 ${CROWN_CHEST_TARGET}/${CROWN_CHEST_TARGET} · 点击开启皇冠宝箱领取 ${expectedCrownGold} 金币与双倍奖杯券`
      : `皇冠宝箱已集 ${state.crownProgress}/${CROWN_CHEST_TARGET} 冠 · 再集 ${remainCrowns} 冠出战斗后自动开箱，直接获得 ${expectedCrownGold} 金币与双倍奖杯券`;

    const crownPipsRow = el('span', 'lobbyCrownPipsRowA');
    for (let c = 0; c < CROWN_CHEST_TARGET; c += 1) {
      const filled = c < state.crownProgress;
      const pip = el('span', filled ? 'lobbyCrownPipA isFilled' : 'lobbyCrownPipA isGhost');
      pip.dataset.crownPip = String(c);
      pip.dataset.filled = filled ? '1' : '0';
      pip.innerHTML = crownSlotSvg(filled);
      crownPipsRow.appendChild(pip);
    }

    const crownEndGroup = el('span', 'lobbyCrownEndA');
    crownEndGroup.append(
      el('span', 'lobbyCrownArrowA', '▸'),
      makeImg(crownChestIconUrl(), 'lobbyChestArt isMiniCrownImg', '皇冠宝箱'),
    );

    const srCrownCount = el(
      'span',
      'lobbyChestCount lobbySrOnly',
      `${state.crownProgress}/${CROWN_CHEST_TARGET}`,
    );
    crownHeaderBtn.append(crownPipsRow, crownEndGroup, srCrownCount);
    crownHeaderBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (opts.meta.getState().crownProgress >= CROWN_CHEST_TARGET) {
        drainAndAnimateAutoCrownChest();
        return;
      }
      const curProgress = opts.meta.getState().crownProgress;
      const needMore = Math.max(0, CROWN_CHEST_TARGET - curProgress);
      showToast(
        `皇冠宝箱已点亮 ${curProgress}/${CROWN_CHEST_TARGET} 冠 · 再获 ${needMore} 冠出战斗后自动开箱，直接发放 ${expectedCrownGold} 金币！`,
      );
    });

    const bountyBoard = opts.meta.dailyBountyBoard();
    const claimableStageCount = bountyBoard.claimableStageCount;
    const allStagesClaimed =
      bountyBoard.stages.length > 0 && bountyBoard.stages.every((s) => s.claimed);
    const bountyToggleBtn = el(
      'button',
      [
        'lobbyBountyToggleBtn',
        bountyDrawerOpen ? 'isOpen' : '',
        claimableStageCount > 0 ? 'hasClaimable' : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    bountyToggleBtn.type = 'button';
    bountyToggleBtn.dataset.lobbyAction = 'toggle-bounties';
    bountyToggleBtn.dataset.claimableCount = String(claimableStageCount);
    bountyToggleBtn.dataset.bountyPoints = String(bountyBoard.points);
    bountyToggleBtn.setAttribute('aria-expanded', bountyDrawerOpen ? 'true' : 'false');
    bountyToggleBtn.title =
      claimableStageCount > 0
        ? `每日骑士悬赏（${bountyBoard.points}/${bountyBoard.maxPoints}）：${claimableStageCount} 档阶段奖励可领取！`
        : `每日骑士悬赏（今日进度 ${bountyBoard.points}/${bountyBoard.maxPoints}）：任选喜欢的任务凑满 100 领全部阶段大奖`;
    bountyToggleBtn.append(
      el('span', 'lobbyBountyToggleIcon', allStagesClaimed ? '✓' : '📜'),
      el('span', 'lobbyBountyToggleText', '悬赏'),
    );
    if (claimableStageCount > 0) {
      bountyToggleBtn.appendChild(
        el('span', 'lobbyGoldOrbBadge isBountyOrb', String(claimableStageCount)),
      );
    }
    bountyToggleBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openSkillSlot = null;
      modeDrawerOpen = false;
      inspectBountyStageId = null;
      bountyDrawerOpen = !bountyDrawerOpen;
      render();
    });

    const chestTopRow = el('div', 'lobbyChestTopRowA');
    chestTopRow.append(crownHeaderBtn, bountyToggleBtn);
    chestTray.appendChild(chestTopRow);

    const triggerGoldPulse = (): void => {
      goldPulseActive = true;
      if (goldPulseTimer) {
        window.clearTimeout(goldPulseTimer);
      }
      goldPulseTimer = window.setTimeout(() => {
        goldPulseActive = false;
        goldPulseTimer = 0;
        const plaque = topBeam.querySelector<HTMLElement>('.lobbyGoldPlaque');
        plaque?.classList.remove('isGoldGainPulse');
      }, 1500);
    };

    if (!bountyDrawerOpen) {
      inspectBountyStageId = null;
    }

    const bountyModalOverlay = el(
      'div',
      bountyDrawerOpen ? 'lobbyBountyModalOverlay isOpen' : 'lobbyBountyModalOverlay',
    );
    bountyModalOverlay.hidden = !bountyDrawerOpen;
    bountyModalOverlay.dataset.bountyOverlay = '1';

    const bountyModal = el('section', 'lobbyBountyModal');
    bountyModal.dataset.bountyModal = '1';
    bountyModal.setAttribute('role', 'dialog');
    bountyModal.setAttribute('aria-modal', 'true');
    bountyModal.setAttribute('aria-label', '每日骑士悬赏');

    const bountyHead = el('div', 'lobbyBountyModalHead');
    const titleRow = el('div', 'lobbyBountyTitleRow');
    titleRow.append(
      el('strong', 'lobbyBountyTitle', '📜 每日悬赏'),
      el('span', 'lobbyBountySub', `零点刷新 · 任选凑满 ${bountyBoard.maxPoints}`),
    );

    const headRight = el('div', 'lobbyBountyHeadRight');
    if (claimableStageCount >= 2) {
      const claimAllBtn = el('button', 'lobbyBountyClaimAllBtn', `一键全领 (${claimableStageCount})`);
      claimAllBtn.type = 'button';
      claimAllBtn.dataset.claimAllBountyStages = '1';
      claimAllBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        inspectBountyStageId = null;
        const res = opts.meta.claimAllDailyBountyStages();
        showToast(res.message);
        if (res.ok) {
          triggerGoldPulse();
          opts.onChanged?.();
          render();
        }
      });
      headRight.appendChild(claimAllBtn);
    }
    const bountyClose = el('button', 'lobbySkillPopClose', '×');
    bountyClose.type = 'button';
    bountyClose.setAttribute('aria-label', '关闭每日悬赏');
    bountyClose.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      bountyDrawerOpen = false;
      inspectBountyStageId = null;
      render();
    });
    headRight.appendChild(bountyClose);
    bountyHead.append(titleRow, headRight);

    // 顶部精简 0~100 进度条：4 档宝箱节点直接挂在进度条上（锁住→点击看详情；可领→高亮点击直领；已领→打开的宝箱）
    const trackCard = el('div', 'lobbyBountyTrackCard');
    const scorePill = el(
      'div',
      bountyBoard.points >= bountyBoard.maxPoints
        ? 'lobbyBountyScorePill isFull'
        : 'lobbyBountyScorePill',
    );
    scorePill.append(
      el('strong', 'lobbyBountyScoreVal', String(bountyBoard.points)),
      el('span', 'lobbyBountyScoreMax', `/${bountyBoard.maxPoints}`),
    );

    const barZone = el('div', 'lobbyBountyBarZone');
    const trackAxis = el('div', 'lobbyBountyTrackAxis');
    const trackRail = el('div', 'lobbyBountyTrackRail');
    const trackFill = el('div', 'lobbyBountyTrackFill');
    const fillPct = Math.max(
      0,
      Math.min(100, Math.round((bountyBoard.points / Math.max(1, bountyBoard.maxPoints)) * 100)),
    );
    trackFill.style.width = `${fillPct}%`;
    trackRail.appendChild(trackFill);
    trackAxis.appendChild(trackRail);

    for (let stageIdx = 0; stageIdx < bountyBoard.stages.length; stageIdx += 1) {
      const st = bountyBoard.stages[stageIdx]!;
      const stageState: 'claimed' | 'claimable' | 'locked' = st.claimed
        ? 'claimed'
        : st.claimable
          ? 'claimable'
          : 'locked';
      const chestVisual: BountyChestVisual =
        stageState === 'claimed' ? 'open' : stageState === 'claimable' ? 'ready' : 'locked';
      const isInspected = bountyDrawerOpen && inspectBountyStageId === st.id;

      const stageBtn = el(
        'button',
        [
          'lobbyBountyStageNode',
          `is-${stageState}`,
          st.doubleVoucher > 0 ? 'isGrand' : '',
          isInspected ? 'isInspected' : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      stageBtn.type = 'button';
      stageBtn.style.left = `${st.threshold}%`;
      stageBtn.dataset.bountyStage = st.id;
      stageBtn.dataset.stageThreshold = String(st.threshold);
      stageBtn.dataset.stageState = stageState;
      stageBtn.dataset.chestVisual = chestVisual;
      stageBtn.setAttribute(
        'aria-label',
        stageState === 'claimable'
          ? `${st.threshold} 进度「${st.title}」宝箱可领取，点击领奖`
          : stageState === 'claimed'
            ? `${st.threshold} 进度「${st.title}」宝箱已打开，点击查看奖励`
            : `${st.threshold} 进度「${st.title}」宝箱已锁住，点击查看奖励`,
      );
      stageBtn.title =
        stageState === 'claimable'
          ? `点击领取「${st.title}」宝箱`
          : `点击查看「${st.title}」宝箱奖励`;

      const chestIconWrap = el('span', 'lobbyBountyChestIcon');
      chestIconWrap.innerHTML = bountyMilestoneChestSvg(
        stageIdx,
        chestVisual,
        stageIdx === 3 ? 38 : 34,
      );
      const stageMark = el('span', 'lobbyBountyStageMark', String(st.threshold));
      stageBtn.append(chestIconWrap, stageMark);

      stageBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (stageState === 'claimable') {
          inspectBountyStageId = null;
          const res = opts.meta.claimDailyBountyStage(st.id as DailyBountyStageId);
          showToast(res.message);
          if (res.ok) {
            triggerGoldPulse();
            opts.onChanged?.();
            render();
          }
          return;
        }
        inspectBountyStageId =
          inspectBountyStageId === st.id ? null : (st.id as DailyBountyStageId);
        render();
      });
      trackAxis.appendChild(stageBtn);
    }

    if (bountyDrawerOpen && inspectBountyStageId !== null) {
      const inspectedStage = bountyBoard.stages.find((s) => s.id === inspectBountyStageId);
      if (inspectedStage) {
        const pop = el('div', `lobbyBountyChestPop is-pos-${inspectedStage.threshold}`);
        pop.dataset.bountyChestPop = inspectedStage.id;
        pop.setAttribute('role', 'tooltip');

        const popHead = el('div', 'lobbyBountyChestPopHead');
        popHead.append(
          el('strong', 'lobbyBountyChestPopTitle', `${inspectedStage.title} · ${inspectedStage.threshold} 进度`),
          el(
            'span',
            inspectedStage.claimed
              ? 'lobbyBountyPopStatus isClaimed'
              : 'lobbyBountyPopStatus isLocked',
            inspectedStage.claimed
              ? '已领取'
              : `差 ${Math.max(1, inspectedStage.threshold - bountyBoard.points)} 进度`,
          ),
        );

        const popRewards = el('div', 'lobbyBountyChestPopRewards');
        const goldChip = el('span', 'lobbyBountyRewardTag isGold');
        goldChip.innerHTML = `${goldCoinSvg(12)}<span>+${inspectedStage.goldReward} 金币</span>`;
        popRewards.appendChild(goldChip);

        if (inspectedStage.waxReward > 0) {
          const waxChip = el('span', 'lobbyBountyRewardTag isWax');
          waxChip.innerHTML = `${waxSealSvg(12)}<span>+${inspectedStage.waxReward} 火漆</span>`;
          popRewards.appendChild(waxChip);
        }

        popRewards.appendChild(
          el(
            'span',
            'lobbyBountyRewardTag isSpeed',
            `⏳ 加速 ${Math.round(inspectedStage.chestSpeedupSec / 60)}分`,
          ),
        );

        if (inspectedStage.doubleVoucher > 0) {
          popRewards.appendChild(
            el(
              'span',
              'lobbyBountyRewardTag isVoucher',
              `🎫 双倍券 ×${inspectedStage.doubleVoucher}`,
            ),
          );
        }

        pop.append(popHead, popRewards);
        pop.addEventListener('click', (ev) => {
          ev.stopPropagation();
        });
        trackAxis.appendChild(pop);
      }
    }

    barZone.appendChild(trackAxis);
    trackCard.append(scorePill, barZone);

    // 下方精简 2 × 3 任务卡（去冗余标签，以左侧色条 + 右上分值区分难度）
    const bountyGridEl = el('div', 'lobbyBountyGrid');
    for (const q of bountyBoard.quests) {
      const card = el(
        'div',
        `lobbyBountyCard is-diff-${q.difficulty}${q.completed ? ' isCompleted' : ''}`,
      );
      card.dataset.bountyId = q.id;
      card.dataset.difficulty = q.difficulty;
      card.dataset.bountyPoints = String(q.points);
      card.dataset.completed = q.completed ? '1' : '0';

      const cardTop = el('div', 'lobbyBountyCardHead');
      const ptsChip = el(
        'span',
        q.completed
          ? 'lobbyBountyPtsChip isDone'
          : `lobbyBountyPtsChip is-diff-${q.difficulty}`,
        q.completed ? `✓ +${q.points}` : `+${q.points}`,
      );
      ptsChip.title = `${DAILY_BOUNTY_DIFFICULTY_LABEL[q.difficulty]}悬赏 · 达成自动 +${q.points} 进度`;
      cardTop.append(el('strong', 'lobbyBountyQuestName', q.title), ptsChip);

      const descLine = el('p', 'lobbyBountyQuestDesc', q.desc);

      const footRow = el('div', 'lobbyBountyCardFoot');
      const progTrack = el('div', 'lobbyBountyProgTrack');
      const progFill = el('div', q.completed ? 'lobbyBountyProgFill isDone' : 'lobbyBountyProgFill');
      const pct = Math.max(0, Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100)));
      progFill.style.width = `${pct}%`;
      progTrack.appendChild(progFill);
      const progText = el(
        'span',
        q.completed ? 'lobbyBountyProgNum isDone' : 'lobbyBountyProgNum',
        q.completed ? '已达成' : `${q.progress}/${q.target}`,
      );
      footRow.append(progTrack, progText);

      card.append(cardTop, descLine, footRow);
      bountyGridEl.appendChild(card);
    }

    bountyModal.append(bountyHead, trackCard, bountyGridEl);
    bountyModal.addEventListener('click', (ev) => {
      if (inspectBountyStageId === null) {
        return;
      }
      const target = ev.target;
      if (
        target instanceof Element &&
        (target.closest('.lobbyBountyStageNode') || target.closest('.lobbyBountyChestPop'))
      ) {
        return;
      }
      inspectBountyStageId = null;
      render();
    });
    bountyModalOverlay.appendChild(bountyModal);
    bountyModalOverlay.addEventListener('click', (ev) => {
      if (ev.target === bountyModalOverlay) {
        ev.preventDefault();
        ev.stopPropagation();
        bountyDrawerOpen = false;
        inspectBountyStageId = null;
        render();
      }
    });

    const openChestWithModal = (slotIdx: number, fallbackName: string): void => {
      const opened = opts.meta.openBattleChest(slotIdx);
      showToast(opened.message);
      if (opened.ok) {
        if (opened.gearGranted) {
          chestDropModal = {
            chestName: opened.chestName ?? fallbackName,
            goldGranted: opened.goldGranted,
            waxGranted: opened.waxGranted ?? 1,
            gear: opened.gearGranted,
          };
        }
        opts.onChanged?.();
        render();
      }
    };

    const chestSlotsRow = el('div', 'lobbyChestSlotsRowA');
    const anyUnlocking = opts.meta.hasUnlockingBattleChest();
    for (let slotIdx = 0; slotIdx < CHEST_SLOT_COUNT; slotIdx += 1) {
      const st = opts.meta.chestSlotStatus(slotIdx);
      const slotBtn = el('button', `lobbyBattleChestSlot isMiniChestA is-${st.state}`);
      slotBtn.type = 'button';
      slotBtn.dataset.battleChestSlot = String(slotIdx);
      slotBtn.dataset.chestState = st.state;

      if (!st.chest || st.state === 'empty') {
        slotBtn.append(
          el('span', 'miniChestPlusA', '+'),
          el('span', 'miniChestSubA', '空位'),
        );
        slotBtn.title = '空宝箱位 · PvP 获胜后掉落当前段位计时宝箱（开出金币、火漆与骑士战具）';
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          showToast('PvP 对战获胜即可获得段位宝箱，计时开启后产出金币、重铸火漆与骑士战具！');
        });
      } else if (st.state === 'sealed') {
        const mins = Math.max(1, Math.round(st.chest.durationSec / 60));
        const iconSpan = el('span', 'battleChestSvgWrap');
        iconSpan.innerHTML = battleChestSvg(st.chest.arenaIndex, false);
        const srName = el('span', 'lobbySrOnly', st.chest.chestName);
        slotBtn.append(iconSpan, el('span', 'miniChestSubA', `${mins}分`), srName);
        slotBtn.title = `${st.chest.chestName}（解锁需 ${mins} 分钟 · 开启可得 ${st.chest.goldReward} 金币、火漆与战具，${anyUnlocking ? '等待当前宝箱解锁' : '点击开始解锁'}）`;
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const got = opts.meta.startChestUnlock(slotIdx);
          showToast(got.message);
          if (got.ok) {
            render();
          }
        });
      } else if (st.state === 'unlocking') {
        const iconSpan = el('span', 'battleChestSvgWrap');
        iconSpan.innerHTML = battleChestSvg(st.chest.arenaIndex, false);
        const timerEl = el('strong', 'battleChestTimer miniChestSubA', formatChestCountdown(st.remainSec));
        timerEl.dataset.chestTimer = String(slotIdx);
        const progTrack = el('span', 'battleChestProgTrack');
        const progFill = el('span', 'battleChestProgFill');
        progFill.dataset.chestProg = String(slotIdx);
        progFill.style.width = `${Math.max(4, Math.round(st.progress * 100))}%`;
        progTrack.appendChild(progFill);
        slotBtn.append(iconSpan, timerEl, progTrack);
        slotBtn.title = `${st.chest.chestName}解锁中 · 开启可得 ${st.chest.goldReward} 金币、火漆与战具`;
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const cur = opts.meta.chestSlotStatus(slotIdx);
          if (cur.state === 'ready') {
            openChestWithModal(slotIdx, st.chest!.chestName);
            return;
          }
          showToast(
            `「${st.chest!.chestName}」解锁剩余 ${formatChestCountdown(cur.remainSec)}，完成后开启可得 ${st.chest!.goldReward} 金币、火漆与战具`,
          );
        });
      } else {
        const iconSpan = el('span', 'battleChestSvgWrap');
        iconSpan.innerHTML = battleChestSvg(st.chest.arenaIndex, false);
        slotBtn.append(iconSpan, el('strong', 'miniChestSubA isReadyText', '开启!'));
        slotBtn.title = `点击开启「${st.chest.chestName}」领取 ${st.chest.goldReward} 金币、火漆与骑士战具`;
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          openChestWithModal(slotIdx, st.chest!.chestName);
        });
      }
      chestSlotsRow.appendChild(slotBtn);
    }
    chestTray.appendChild(chestSlotsRow);

    const navDock = el('nav', 'lobbyNavDockA');
    navDock.setAttribute('aria-label', '主大厅功能入口');

    // 1) 骑士名册（展示当前出战头像 + 解锁数/New 提醒，直达全骑士换骑与技能演示）
    const knightsNew = opts.meta.isLobbyTabNew('knights');
    const knightsBtn = el('button', 'lobbyDockCardA');
    knightsBtn.type = 'button';
    knightsBtn.dataset.lobbyNav = 'knights';
    knightsBtn.dataset.isNew = knightsNew ? '1' : '0';
    knightsBtn.title = `骑士名册 · 已解锁 ${unlockedList.length}/${HERO_IDS.length}，点击切换出战骑士或查看技能`;
    knightsBtn.append(
      makeImg(heroAvatarUrl(showHero), 'lobbyDockAvatarThumb', heroZh(showHero)),
      el('span', 'lobbyTabLabel', '骑士名册'),
    );
    if (knightsNew) {
      knightsBtn.appendChild(makeNewBadge('isTabBadge'));
    } else {
      knightsBtn.appendChild(el('span', 'lobbyDockSubPill isCount', `${unlockedList.length}/${HERO_IDS.length}`));
    }
    knightsBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      switchNavTab('knights');
    });

    // 2) 皇家铁匠铺（骑士战具三件套装配、副词条重铸与淬火升品）
    const unseenGear = opts.meta.unseenGearCount();
    const forgeIsNew = opts.meta.isLobbyTabNew('forge');
    const forgeBtn = el('button', 'lobbyDockCardA isForgeDockA');
    forgeBtn.type = 'button';
    forgeBtn.dataset.lobbyNav = 'forge';
    forgeBtn.dataset.isNew = unseenGear > 0 || forgeIsNew ? '1' : '0';
    forgeBtn.title = `皇家铁匠铺 · 已藏战具 ${state.gearInventory.length} 件，火漆 ${state.reforgeWax}，点击装配/重铸/升品`;
    const forgeIcon = el('span', 'lobbyDockSvgWrap');
    forgeIcon.innerHTML = forgeAnvilSvg(18);
    forgeBtn.append(forgeIcon, el('span', 'lobbyTabLabel', '铁匠铺'));
    if (unseenGear > 0) {
      forgeBtn.appendChild(el('span', 'lobbyGoldOrbBadge isDockOrb', String(unseenGear)));
    } else if (forgeIsNew) {
      forgeBtn.appendChild(makeNewBadge('isTabBadge'));
    } else if (state.gearInventory.length > 0) {
      forgeBtn.appendChild(el('span', 'lobbyDockSubPill isCount', `${state.gearInventory.length}件`));
    }
    forgeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      switchNavTab('forge');
    });

    // 3) 英雄战役
    const pveUnlocked = opts.meta.isPveUnlocked();
    const nextQuickChapter = !pveUnlocked
      ? CAMPAIGN_CHAPTERS[0]
      : (CAMPAIGN_CHAPTERS.find(
          (c) => opts.meta.isChapterUnlocked(c.id) && !opts.meta.isChapterCleared(c.id),
        ) ??
        [...CAMPAIGN_CHAPTERS].reverse().find((c) => opts.meta.isChapterUnlocked(c.id)) ??
        CAMPAIGN_CHAPTERS[0]);
    const quickIsNew = pveUnlocked && (opts.meta.isChapterNew(nextQuickChapter.id) || opts.meta.isLobbyTabNew('campaign'));
    const campaignBtn = el(
      'button',
      !pveUnlocked ? 'lobbyDockCardA lobbyPveQuickBtn isPveLocked' : 'lobbyDockCardA lobbyPveQuickBtn',
    );
    campaignBtn.type = 'button';
    campaignBtn.dataset.lobbyNav = 'campaign';
    campaignBtn.dataset.lobbyAction = 'open-campaign';
    campaignBtn.dataset.pveLocked = pveUnlocked ? '0' : '1';
    campaignBtn.dataset.isNew = quickIsNew ? '1' : '0';
    campaignBtn.title = !pveUnlocked
      ? '未解锁 · 完成 1 局「破阵擂台」（不论胜负）即可开启英雄战役'
      : `前往英雄战役 · ${nextQuickChapter.chapterNum}「${nextQuickChapter.title}」`;
    const swordsIcon = el('span', 'lobbyDockSvgWrap');
    swordsIcon.innerHTML = crossedSwordsSvg(18);
    campaignBtn.append(swordsIcon, el('span', 'lobbyTabLabel', '英雄战役'));
    if (!pveUnlocked) {
      const lockChip = el('span', 'lobbyDockSubPill isLock', '');
      lockChip.innerHTML = padlockSvg(11);
      campaignBtn.appendChild(lockChip);
    } else if (quickIsNew) {
      campaignBtn.appendChild(makeNewBadge('isQuickBadge'));
    } else {
      campaignBtn.appendChild(el('span', 'lobbyDockSubPill', nextQuickChapter.chapterNum));
    }
    campaignBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (!pveUnlocked) {
        showToast('「英雄战役」未解锁 · 完成 1 局「破阵擂台」（不论胜负）即可开启英雄战役与皇家马球！');
        return;
      }
      opts.meta.markLobbyTabSeen('campaign');
      jumpToCampaignChapter(nextQuickChapter.id);
    });

    // 4) 荣耀大道
    const claimCount = opts.meta.claimableMilestones().length;
    const roadBtn = el('button', 'lobbyDockCardA');
    roadBtn.type = 'button';
    roadBtn.dataset.lobbyNav = 'road';
    const crownIcon = el('span', 'lobbyDockSvgWrap');
    crownIcon.innerHTML = crownIconSvg(18);
    roadBtn.append(crownIcon, el('span', 'lobbyTabLabel', '荣耀大道'));
    if (claimCount > 0) {
      roadBtn.appendChild(el('span', 'lobbyGoldOrbBadge isDockOrb', String(claimCount)));
    }
    roadBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      switchNavTab('road');
    });

    navDock.append(knightsBtn, forgeBtn, campaignBtn, roadBtn);
    bottomLeftDock.append(chestTray, navDock);

    // ========== 右下黄金出战区：单张「当前玩法切换卡（点击展开 7 玩法抽屉）」+ 巨型鎏金【开始对战】 ==========
    const bottomRightCol = el('section', 'lobbyRightMatch lobbyBottomRightA');

    const activeChoice: LobbyModeChoice = opts.meta.isPvpChoiceUnlocked(state.preferredMode)
      ? state.preferredMode
      : 'arenaBrawl';
    const shownBriefChoice: PvpUnlockChoice =
      inspectModeChoice ?? (isPvpUnlockChoice(activeChoice) ? activeChoice : 'arenaBrawl');
    const activeBrief = pvpModeBrief(shownBriefChoice);
    const briefUnlocked = pvpUnlocked && opts.meta.isPvpChoiceUnlocked(shownBriefChoice);
    const cardBrief = isPvpUnlockChoice(activeChoice) ? pvpModeBrief(activeChoice) : null;

    const choices: readonly { id: PvpUnlockChoice; label: string; multiKind?: 'fourTeams' | 'bounty8' }[] =
      PVP_CHOICE_UNLOCK_ORDER.map((id) => ({
        id,
        label: pvpChoiceLabel(id),
        multiKind:
          id === 'fourTeams'
            ? ('fourTeams' as const)
            : id === 'bounty8' || id === 'ironRoyale' || id === 'ironRally'
              ? ('bounty8' as const)
              : undefined,
      }));
    const anyModeIsNew = choices.some(
      (item) => opts.meta.isPvpChoiceUnlocked(item.id) && opts.meta.isPvpChoiceNew(item.id),
    );

    const formatRallySec = (sec: number): string => {
      const s = Math.max(0, sec);
      if (s >= 60) {
        const mins = Math.floor(s / 60);
        const rem = s - mins * 60;
        return `${mins}:${rem.toFixed(1).padStart(4, '0')}`;
      }
      return `${s.toFixed(1)}s`;
    };
    const rallyRec = opts.meta.getRallyRecord();

    const modeSelectorWrap = el('div', 'lobbyModeSelectorWrapA');

    const modeCardBtn = el('button', modeDrawerOpen ? 'lobbyModeCardA isOpen' : 'lobbyModeCardA');
    modeCardBtn.type = 'button';
    modeCardBtn.dataset.lobbyAction = 'toggle-mode-drawer';
    modeCardBtn.setAttribute('aria-expanded', modeDrawerOpen ? 'true' : 'false');
    const modeLeft = el('span', 'lobbyModeCardLeftA');
    const emblemBox = el('span', `lobbyModeEmblemA is-${activeChoice}`);
    emblemBox.innerHTML = modeEmblemSvg(activeChoice);
    const modeTitles = el('span', 'lobbyModeTitlesA');
    const activeMetaText =
      activeChoice === 'ironRally' && rallyRec.bestFinishSec !== null
        ? `最佳 3 圈 ${formatRallySec(rallyRec.bestFinishSec)}`
        : cardBrief
          ? `${cardBrief.scaleTag} · ${cardBrief.goalTag}`
          : '已解锁池 · 随机轮换';
    modeTitles.append(
      el('strong', 'lobbyModeNameA', pvpChoiceLabel(activeChoice)),
      el('span', 'lobbyModeMetaA', activeMetaText),
    );
    modeLeft.append(emblemBox, modeTitles);

    const switchChip = el('span', 'lobbyModeSwitchChipA', modeDrawerOpen ? '收起 ▴' : '切换 ▾');
    if (anyModeIsNew && !modeDrawerOpen) {
      switchChip.appendChild(makeNewBadge('isSwitchBadge'));
    }
    modeCardBtn.append(modeLeft, switchChip);
    modeCardBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openSkillSlot = null;
      bountyDrawerOpen = false;
      modeDrawerOpen = !modeDrawerOpen;
      render();
    });

    // 分组玩法弹出抽屉（经典对决 1v1/2v2 + 荒原大地图 8人）
    const modeDrawer = el('div', modeDrawerOpen ? 'lobbyModeDrawer isOpen' : 'lobbyModeDrawer');
    modeDrawer.hidden = !modeDrawerOpen;
    modeDrawer.setAttribute('role', 'dialog');
    modeDrawer.setAttribute('aria-label', '选择对战玩法');

    const drawerHead = el('div', 'lobbyModeDrawerHead');
    drawerHead.appendChild(el('strong', 'lobbyModeDrawerTitle', '选择对战玩法'));
    const drawerClose = el('button', 'lobbySkillPopClose', '×');
    drawerClose.type = 'button';
    drawerClose.setAttribute('aria-label', '收起玩法面板');
    drawerClose.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      modeDrawerOpen = false;
      render();
    });
    drawerHead.appendChild(drawerClose);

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

    const choiceById = new Map(choices.map((c) => [c.id, c]));
    const modeGroups: readonly {
      id: 'classic' | 'large';
      title: string;
      tag: string;
      rowClass: string;
      ids: readonly PvpUnlockChoice[];
    }[] = [
      {
        id: 'classic',
        title: '经典对决',
        tag: '1v1 / 2v2',
        rowClass: 'lobbyTurfModeRow isDrawerGridA',
        ids: ['arenaBrawl', 'royalPolo', 'controlPoint', 'eightKill', 'kofDuel', 'random'],
      },
      {
        id: 'large',
        title: '荒原大地图',
        tag: '8人激战',
        rowClass: 'lobbyTurfModeRow isDrawerGridA isLargeGroupA',
        ids: ['ironRoyale', 'ironRally', 'bounty8', 'fourTeams'],
      },
    ];

    const buildModePill = (item: (typeof choices)[number]): HTMLButtonElement => {
      const choiceUnlocked = opts.meta.isPvpChoiceUnlocked(item.id);
      const modeIsNew = choiceUnlocked && opts.meta.isPvpChoiceNew(item.id);
      const prereq = opts.meta.pvpChoicePrerequisite(item.id);
      const itemBrief = pvpModeBrief(item.id);
      const isSelectedActive = choiceUnlocked && activeChoice === item.id;
      const pill = el('button', 'lobbyModePill isDrawerPillA');
      pill.type = 'button';
      pill.dataset.lobbyMode = item.id;
      pill.dataset.pvpLocked = choiceUnlocked ? '0' : '1';
      pill.dataset.isNew = modeIsNew ? '1' : '0';
      pill.classList.toggle('isOn', isSelectedActive);
      pill.classList.toggle('isInspecting', shownBriefChoice === item.id && !isSelectedActive);
      pill.classList.toggle('isPvpLocked', !choiceUnlocked);
      const lockReason = !pvpUnlocked
        ? '已锁定 · 先通关战役第一章解锁【钩刺】开启破阵擂台'
        : prereq
          ? `已锁定 · 完成 1 局「${pvpChoiceLabel(prereq)}」（不论胜负）解锁`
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
        ev.stopPropagation();
        if (!pvpUnlocked) {
          inspectModeChoice = item.id;
          showToast('尚未解锁英雄 · 请先通关「英雄战役 · 第一章」解锁【钩刺】并开启 PvP「破阵擂台」！');
          render();
          return;
        }
        if (!choiceUnlocked) {
          inspectModeChoice = item.id;
          const req = prereq ?? 'arenaBrawl';
          showToast(`「${item.label}」未解锁 · 完成 1 局「${pvpChoiceLabel(req)}」（不论胜负）即可解锁！`);
          render();
          return;
        }
        clearHeroSwitchAnim();
        inspectModeChoice = item.id;
        opts.meta.markPvpChoiceSeen(item.id);
        opts.meta.setPreferredMode(item.id);
        modeDrawerOpen = false;
        render();
      });
      return pill;
    };

    const groupNodes: HTMLElement[] = [];
    for (const grp of modeGroups) {
      const sec = el('div', 'lobbyModeGroup');
      sec.dataset.modeGroup = grp.id;
      const gHead = el('div', 'lobbyModeGroupHead');
      gHead.append(
        el('span', 'lobbyModeGroupTitle', grp.title),
        el('span', 'lobbyModeGroupTag', grp.tag),
      );
      const gRow = el('div', grp.rowClass);
      for (const id of grp.ids) {
        const item = choiceById.get(id);
        if (item) {
          gRow.appendChild(buildModePill(item));
        }
      }
      sec.append(gHead, gRow);
      groupNodes.push(sec);
    }

    const modeBriefCard = el(
      'div',
      briefUnlocked ? 'lobbyModeBriefCard isDrawerBriefA' : 'lobbyModeBriefCard isDrawerBriefA isLockedPreview',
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
    if (
      shownBriefChoice === 'ironRally' &&
      (rallyRec.bestFinishSec !== null || rallyRec.bestLapSec !== null)
    ) {
      const parts: string[] = [];
      if (rallyRec.bestFinishSec !== null) {
        const heroTag = rallyRec.bestHero ? `(${heroZh(rallyRec.bestHero)})` : '';
        parts.push(`最佳3圈 ${formatRallySec(rallyRec.bestFinishSec)}${heroTag}`);
      }
      if (rallyRec.bestLapSec !== null) {
        parts.push(`最快单圈 ${formatRallySec(rallyRec.bestLapSec)}`);
      }
      if (rallyRec.bestGhost.length >= 2) {
        parts.push('残影就绪');
      }
      modeBriefCard.appendChild(el('div', 'lobbyModeRecordLine', `🏁 个人纪录 · ${parts.join(' · ')}`));
    }

    modeDrawer.append(drawerHead, ...groupNodes, modeBriefCard);
    modeSelectorWrap.append(modeCardBtn, modeDrawer);

    const startFrame = el(
      'button',
      pvpUnlocked ? 'lobbyOakMatchBtn lobbyStartCtaA' : 'lobbyOakMatchBtn lobbyStartCtaA isPvpLocked',
    );
    startFrame.type = 'button';
    startFrame.dataset.lobbyAction = 'start-match';
    startFrame.dataset.pvpLocked = pvpUnlocked ? '0' : '1';
    const goldPlate = el('span', 'lobbyGoldMatchPlate isDirectGoldA');
    if (pvpUnlocked) {
      const stakeLose =
        arena.loseDelta > 0 && arena.drawDelta === arena.loseDelta
          ? `平/败 +${arena.loseDelta}`
          : arena.loseDelta > 0
            ? `败 +${arena.loseDelta}`
            : arena.loseDelta === 0
              ? '败局不掉杯'
              : `负 ${arena.loseDelta}`;
      const voucherNote = state.doubleVoucherCount > 0 ? ' · 双倍券生效中' : '';
      goldPlate.append(
        el('span', 'lobbyMatchBtnTitle', '开始对战'),
        el('span', 'lobbyMatchBtnStake', `胜 +${arena.winDelta} / ${stakeLose}${voucherNote}`),
      );
    } else {
      goldPlate.append(
        el('span', 'lobbyMatchBtnTitle', '🔒 先闯战役解锁'),
        el('span', 'lobbyMatchBtnStake', '点击前往第一章解锁【钩刺】'),
      );
    }
    startFrame.appendChild(goldPlate);
    startFrame.addEventListener('click', (ev) => {
      ev.preventDefault();
      modeDrawerOpen = false;
      bountyDrawerOpen = false;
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

    if (activeChoice === 'kofDuel' && pvpUnlocked) {
      const lineup = opts.meta.getKofLineup(showHero);
      const kofBar = el('div', 'lobbyKofLineupBar');
      kofBar.dataset.kofLineupBar = '1';
      const kofHead = el('div', 'lobbyKofLineupHead');
      kofHead.append(
        el('strong', 'lobbyKofLineupTitle', '出战三骑顺位'),
        el('span', 'lobbyKofLineupHint', '点击槽位轮换'),
      );
      const kofSlotsRow = el('div', 'lobbyKofSlotsRow');
      lineup.forEach((heroId, idx) => {
        const slotIdx = idx as KofSlotIndex;
        const isTrial = isKofHeroTrial(heroId, unlockedList);
        const slotBtn = el('button', isTrial ? 'lobbyKofSlotBtn isTrial' : 'lobbyKofSlotBtn');
        slotBtn.type = 'button';
        slotBtn.dataset.kofSlot = String(slotIdx);
        slotBtn.dataset.kofHero = heroId;
        slotBtn.title = `${KOF_SLOT_LABELS[slotIdx]}【${heroZh(heroId)}】${isTrial ? '（轮换助战）' : ''} · 点击切换出战顺位`;
        slotBtn.append(
          el('span', 'lobbyKofRoleTag', KOF_SLOT_LABELS[slotIdx]),
          makeImg(heroAvatarUrl(heroId), 'lobbyKofAvatar', heroZh(heroId)),
          el('strong', 'lobbyKofHeroName', heroZh(heroId)),
        );
        if (isTrial) {
          slotBtn.appendChild(el('span', 'lobbyKofTrialChip', '助战'));
        }
        slotBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          modeDrawerOpen = false;
          bountyDrawerOpen = false;
          const nextLineup = opts.meta.cycleKofLineupSlot(slotIdx, showHero);
          if (slotIdx === 0 && opts.meta.isHeroUnlocked(nextLineup[0]) && nextLineup[0] !== showHero) {
            opts.onPickHero(nextLineup[0]);
          }
          showToast(
            `三骑顺位：先锋【${heroZh(nextLineup[0])}】· 中坚【${heroZh(nextLineup[1])}】· 主将【${heroZh(nextLineup[2])}】`,
          );
          render();
        });
        kofSlotsRow.appendChild(slotBtn);
      });
      kofBar.append(kofHead, kofSlotsRow);
      bottomRightCol.append(kofBar);
    }

    bottomRightCol.append(modeSelectorWrap, startFrame);
    const gearRack = renderPlayGearRack({
      meta: opts.meta,
      hero: showHero,
      onOpenForge: (slot) => {
        forgeState.hero = showHero;
        forgeState.filterSlot = slot;
        forgeState.selectedUid = opts.meta.getHeroGear(showHero)[slot]?.uid ?? null;
        switchNavTab('forge');
      },
    });
    grid.append(centerCol, gearRack, bottomLeftDock, bottomRightCol, bountyModalOverlay);
    stageBody.appendChild(grid);
  };

  /**
   * 骑士名册：
   * 1) 承担全部骑士的出战切换（已解锁置顶排序，点击「出战此骑士」自动返回主大厅播放入场动效）与解锁来源展示；
   * 2) 展示每位骑士的背景流派介绍与全部 5 项技能说明及实时靶场演示；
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
    const allOrdered = allHeroesRankOrder();
    const unlockedOrdered = allOrdered.filter((id) => opts.meta.isHeroUnlocked(id));
    const lockedOrdered = allOrdered.filter((id) => !opts.meta.isHeroUnlocked(id));
    // 已解锁骑士置顶（当前出战排在首位），方便英雄扩至 20+ 时一秒直选
    const sortedUnlocked =
      pvpUnlocked && unlockedOrdered.includes(curHero)
        ? [curHero, ...unlockedOrdered.filter((id) => id !== curHero)]
        : unlockedOrdered;

    const appendRosterRow = (id: HeroId): void => {
      const unlocked = opts.meta.isHeroUnlocked(id);
      const heroIsNew = unlocked && opts.meta.isHeroNew(id);
      const ch = campaignChapterForHero(id);

      const isRowEquipped = unlocked && pvpUnlocked && id === curHero;
      const row = el('div', 'lobbyRosterItem');
      row.setAttribute('role', 'button');
      row.tabIndex = 0;
      row.dataset.knightHero = id;
      row.dataset.isNew = heroIsNew ? '1' : '0';
      row.classList.toggle('isSelected', inspectHero === id);
      row.classList.toggle('isEquipped', isRowEquipped);
      row.classList.toggle('isLocked', !unlocked);

      const avatarWrap = el('span', 'armoryAvatarWrap');
      avatarWrap.appendChild(makeImg(heroAvatarUrl(id), 'armoryAvatarImg', heroZh(id)));
      if (heroIsNew) {
        avatarWrap.appendChild(makeNewBadge('isAvatarCorner'));
      }
      const meta = el('span', 'armoryHeroMeta');
      meta.append(
        el('strong', 'armoryHeroName', heroZh(id)),
        el(
          'span',
          'armoryHeroSub',
          isRowEquipped
            ? '当前出战'
            : unlocked
              ? id === 'hook'
                ? '初始骑士'
                : `${ch.chapterNum}解锁`
              : ch.available
                ? `战役${ch.chapterNum}解锁`
                : `${ch.chapterNum}筹备中`,
        ),
      );
      row.append(avatarWrap, meta);

      if (isRowEquipped) {
        row.appendChild(el('span', 'armoryRowEquippedTag', '出战中'));
      } else if (unlocked && pvpUnlocked) {
        const rowEquipBtn = el('button', 'armoryRowEquipBtn', '出战');
        rowEquipBtn.type = 'button';
        rowEquipBtn.dataset.knightRowEquip = id;
        rowEquipBtn.title = `一键出战【${heroZh(id)}】并返回主大厅`;
        rowEquipBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          opts.skillDemo?.unmount();
          activeTab = 'play';
          tryPickBattleHero(id);
          showToast(`已切换出战骑士：${heroZh(id)}`);
        });
        row.appendChild(rowEquipBtn);
      }

      const selectRow = (): void => {
        if (unlocked) {
          opts.meta.markHeroSeen(id);
        }
        if (inspectHero !== id) {
          inspectHero = id;
          inspectSkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
        }
        render();
      };
      row.addEventListener('click', (ev) => {
        ev.preventDefault();
        selectRow();
      });
      row.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          selectRow();
        }
      });
      list.appendChild(row);
    };

    for (const id of sortedUnlocked) {
      appendRosterRow(id);
    }
    if (sortedUnlocked.length > 0 && lockedOrdered.length > 0) {
      list.appendChild(
        el('div', 'armoryRosterGroupDivider', `未解锁骑士 (${lockedOrdered.length})`),
      );
    }
    for (const id of lockedOrdered) {
      appendRosterRow(id);
    }
    list.addEventListener(
      'scroll',
      () => {
        savedRosterScrollTop = list.scrollTop;
      },
      { passive: true },
    );
    rosterCol.appendChild(list);

    const detailCol = el('section', 'armoryDetailCol');
    const heroUnlocked = opts.meta.isHeroUnlocked(inspectHero);
    const heroCh = campaignChapterForHero(inspectHero);

    const heroBanner = el('div', 'armoryHeroBanner');
    const standeeThumb = makeImg(heroStandeeUrl(inspectHero), 'armoryStandeeImg', heroZh(inspectHero));
    const infoBox = el('div', 'armoryHeroInfo');

    const inspectProfile = heroKitProfileOf(inspectHero);
    const inspectArch = heroArchetypeOf(inspectHero);
    const titleLine = el('div', 'armoryHeroTitleLine');
    titleLine.append(
      el('h3', 'armoryHeroTitle', heroZh(inspectHero)),
      el('span', `armoryArchetypeChip is-${inspectArch.id}`, inspectArch.label),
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
    const chassisStrip = el('div', 'armoryChassisStrip');
    chassisStrip.dataset.heroArchetype = inspectArch.id;
    const makeBar = (label: string, val: number, meta: string, cls: string): HTMLElement => {
      const cell = el('div', `armoryChassisBar ${cls}`);
      const head = el('div', 'armoryChassisBarHead');
      head.append(el('span', 'armoryChassisBarLabel', label), el('span', 'armoryChassisBarVal', meta));
      const track = el('div', 'armoryChassisTrack');
      const fill = el('span', 'armoryChassisFill');
      fill.style.width = `${val}%`;
      track.appendChild(fill);
      cell.append(head, track);
      return cell;
    };
    chassisStrip.append(
      makeBar('身板', inspectArch.bars.armor, `${inspectArch.maxHp}血`, 'isArmor'),
      makeBar('极速', inspectArch.bars.speed, `${inspectArch.speedCap.toFixed(1)}速`, 'isSpeed'),
      makeBar('灵巧', inspectArch.bars.agility, `${inspectArch.spearCd.toFixed(2)}s枪`, 'isAgility'),
    );
    const traitLine = el(
      'div',
      'armoryTraitLine',
      `被动【${inspectProfile.passive.name}】：${inspectProfile.passive.summary} · ${inspectProfile.spearTrait}`,
    );
    infoBox.append(titleLine, chassisStrip, traitLine, el('p', 'armoryHeroDesc', HERO_BIO_INTRO[inspectHero]));

    const actBox = el('div', 'armoryHeroAct');
    if (heroUnlocked) {
      const isCur = curHero === inspectHero;
      const btn = el(
        'button',
        isCur ? 'armoryBtn isEquipped' : 'armoryBtn isPrimary',
        isCur ? '当前出战' : '出战此骑士',
      );
      btn.type = 'button';
      btn.dataset.knightAction = 'equip';
      btn.disabled = isCur;
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const target = inspectHero;
        opts.skillDemo?.unmount();
        activeTab = 'play';
        tryPickBattleHero(target);
        showToast(`已切换出战骑士：${heroZh(target)}`);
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

    // 流派构筑横条：一键切换全技能流派 A / 流派 B（例如风镰「双刀流」vs「龙卷控场流」），亦可在下方单技能自由混搭
    const heroStyles = heroPlaystyles(inspectHero);
    const heroSlotIds = techIdsForHero(inspectHero);
    const unlockedSlotCount = heroSlotIds.filter((id) => opts.meta.isTechUnlocked(id)).length;
    const styleMode = opts.meta.getHeroStyleMode(inspectHero);

    const styleBar = el('div', 'armoryStyleBar');
    styleBar.dataset.heroStyleBar = inspectHero;
    styleBar.dataset.heroStyleMode = styleMode;
    const styleLabel = el('span', 'armoryStyleBarLabel');
    styleLabel.append(
      el('strong', 'armoryStyleBarTitle', '二选一流派'),
      el('span', 'armoryStyleBarCount', `${unlockedSlotCount}/4`),
    );
    const styleBtns = el('div', 'armoryStyleBarBtns');
    for (const branch of ['a', 'b'] as const) {
      const meta = branch === 'a' ? heroStyles.a : heroStyles.b;
      const isSelected = styleMode === branch;
      const btn = el(
        'button',
        `armoryStylePresetBtn is-branch-${branch}${isSelected ? ' isActive' : ''}`,
      );
      btn.type = 'button';
      btn.dataset.heroStyle = branch;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      btn.title = `${meta.name}（${meta.tag}）：${meta.summary} · 点击一键切为全${meta.name}`;
      btn.append(
        el('span', 'armoryStylePresetBadge', branch.toUpperCase()),
        el('strong', 'armoryStylePresetName', meta.name),
        el('span', 'armoryStylePresetTag', meta.tag),
      );
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const res = opts.meta.setHeroStyle(inspectHero, branch);
        if (res.ok) {
          showToast(`【${heroZh(inspectHero)}】已一键切换为「${meta.name}」（流派 ${branch.toUpperCase()}）`);
          opts.onChanged?.();
          render();
        }
      });
      styleBtns.appendChild(btn);
    }
    if (styleMode === 'mixed') {
      styleBtns.appendChild(el('span', 'armoryStyleMixedChip', '混搭'));
    }
    styleBar.append(styleLabel, styleBtns);

    // 5 技能横向页签（固定排序：必杀技 -> 常驻被动 -> 技能1 -> 技能2 -> 技能3，默认必杀技）+ 下方「左描述与流派 · 右真实释放演示」
    const rosterSkillOrder: readonly SkillSlot[] = [
      5,
      inspectProfile.passive.canonicalSlot,
      inspectProfile.activeSlots[0],
      inspectProfile.activeSlots[1],
      inspectProfile.activeSlots[2],
    ];
    const activeSlot: SkillSlot = rosterSkillOrder.includes(inspectSkillSlot)
      ? inspectSkillSlot
      : DEFAULT_ROSTER_SKILL_SLOT;
    inspectSkillSlot = activeSlot;

    const tabsBar = el('div', 'armorySkillTabsBar');
    tabsBar.setAttribute('role', 'tablist');
    tabsBar.setAttribute('aria-label', '骑士技能切换页签');

    const tabSlotTag = (slotNum: SkillSlot): string => {
      if (slotNum === 5) {
        return '必杀技';
      }
      if (isHeroPassiveSlot(inspectHero, slotNum)) {
        return '常驻被动';
      }
      const disp = canonicalToDisplaySlot(inspectHero, slotNum);
      return `技能${disp}`;
    };

    for (const slotNum of rosterSkillOrder) {
      const ov = lobbySkillOverview(inspectHero, slotNum);
      const slotDef = slotNum <= 4 ? roadEnhancementForSkill(inspectHero, slotNum) : undefined;
      const isSelected = slotNum === activeSlot;
      const isPassiveTab = isHeroPassiveSlot(inspectHero, slotNum);
      const techEnhanced = Boolean(
        slotDef &&
          opts.meta.isTechUnlocked(slotDef.id) &&
          opts.meta.isTechEnabled(slotDef.id),
      );
      const slotBranch = slotDef ? opts.meta.getTechBranch(slotDef.id) : null;

      const tabBtn = el(
        'button',
        [
          'armorySkillTabBtn',
          slotNum === 5 ? 'isUltTab' : '',
          isPassiveTab ? 'isPassiveTab' : '',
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
      if (techEnhanced && slotBranch) {
        tabIconWrap.appendChild(
          el('span', `armorySkillTabStar is-branch-${slotBranch}`, slotBranch.toUpperCase()),
        );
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
    const activeDef = activeSlot <= 4 ? roadEnhancementForSkill(inspectHero, activeSlot) : undefined;
    const activeMile = milestoneForHeroSkill(inspectHero, activeSlot);
    const demoSpec = SKILL_DEMO_SPECS[inspectHero][activeSlot];
    const activeUnlocked = Boolean(activeDef && opts.meta.isTechUnlocked(activeDef.id));
    const activeEnabled = Boolean(activeDef && opts.meta.isTechEnabled(activeDef.id));
    const activeEnhanced = activeUnlocked && activeEnabled;
    const activeBranch: TechBranch = activeDef ? opts.meta.getTechBranch(activeDef.id) : 'a';
    const activeBranchSpec = activeDef ? techBranchSpec(activeDef.id, activeBranch) : null;

    const buildPreviewTechs = (): CombatTechSnapshot => {
      const snap = copyCombatTechs(opts.meta.combatTechSnapshot());
      if (activeDef) {
        const slots = { ...(snap.slots ?? {}), [activeDef.id]: activeBranch };
        snap.slots = slots;
        const setLegacy = (id: HookTechId, b: TechBranch): void => {
          const isA = b === 'a';
          if (id === 'hookPull') snap.pull = isA;
          else if (id === 'hookStab') snap.stab = isA;
          else if (id === 'hookShove') snap.shove = isA;
          else if (id === 'hookBrake') snap.brake = isA;
          else if (id === 'ringGlow') snap.ringGlow = isA;
          else if (id === 'nailArmor') snap.nailArmor = isA;
          else if (id === 'chainShield') snap.chainShield = isA;
          else if (id === 'arcStep') snap.arcStep = isA;
          else if (id === 'wellBlast') snap.wellBlast = isA;
          else if (id === 'mirrorReflect') snap.mirrorReflect = isA;
          else if (id === 'quakeLeap') snap.quakeLeap = isA;
          else if (id === 'galeBlade') snap.galeBlade = isA;
        };
        setLegacy(activeDef.id, activeBranch);
      }
      return snap;
    };
    const previewTechs = buildPreviewTechs();

    const tabPanel = el(
      'div',
      activeSlot === 5 ? 'armorySkillTabPanel isUlt' : 'armorySkillTabPanel',
    );
    tabPanel.setAttribute('role', 'tabpanel');
    tabPanel.dataset.activeSkillSlot = String(activeSlot);

    // 左栏：基础技能描述 + 解锁/开关条 + 「二选一流派」A/B 双卡片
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

    if (activeDef) {
      if (activeMile && activeDef.source === 'road') {
        const unlocked = activeUnlocked;
        const enabled = activeEnabled;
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

        const roadRow = el('div', 'armoryRoadActionRow');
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
          el('strong', 'armoryRoadJumpTitle', `★ 荣耀大道：${activeMile.title}`),
          el(
            'span',
            `armoryRoadJumpStatus is-state-${stateKey}`,
            `${activeMile.trophies}杯/${activeMile.goldCost}金 · ${statusText}`,
          ),
          el('span', 'armoryRoadJumpArrow', '前往 →'),
        );
        jumpBtn.appendChild(jumpTop);
        jumpBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          jumpToRoadMilestone(activeMile.id);
        });
        roadRow.appendChild(jumpBtn);

        if (unlocked) {
          const toggleBtn = el(
            'button',
            enabled ? 'armoryToggleTechBtn isEnabled' : 'armoryToggleTechBtn isPaused',
            enabled ? '启用中' : '已暂停',
          );
          toggleBtn.type = 'button';
          toggleBtn.dataset.toggleTech = activeDef.id;
          toggleBtn.title = enabled ? '点击暂时停用该技能强化' : '点击重新启用该技能强化';
          toggleBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const res = opts.meta.toggleTech(activeDef.id);
            showToast(res.message);
            if (res.ok) {
              opts.onChanged?.();
              render();
            }
          });
          roadRow.appendChild(toggleBtn);
        }
        descPane.appendChild(roadRow);
      } else {
        const curGold = opts.meta.getState().gold;
        const canAfford = curGold >= activeDef.goldCost;
        const strip = el(
          'div',
          activeUnlocked
            ? 'armoryUnlockStrip isUnlocked'
            : heroUnlocked && canAfford
              ? 'armoryUnlockStrip isClaimable'
              : 'armoryUnlockStrip isLocked',
        );
        strip.dataset.armorySlotTech = activeDef.id;
        strip.dataset.upgradeState = activeUnlocked
          ? 'unlocked'
          : !heroUnlocked
            ? 'locked'
            : canAfford
              ? 'claimable'
              : 'cannot';

        if (activeUnlocked) {
          strip.appendChild(
            el('span', 'armoryUnlockStripText', '★ 骑士名册双派已解锁 · 自由切换无损耗'),
          );
          const toggleBtn = el(
            'button',
            activeEnabled ? 'armoryToggleTechBtn isEnabled' : 'armoryToggleTechBtn isPaused',
            activeEnabled ? '启用中' : '已暂停',
          );
          toggleBtn.type = 'button';
          toggleBtn.dataset.toggleTech = activeDef.id;
          toggleBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const res = opts.meta.toggleTech(activeDef.id);
            showToast(res.message);
            if (res.ok) {
              opts.onChanged?.();
              render();
            }
          });
          strip.appendChild(toggleBtn);
        } else {
          strip.appendChild(
            el(
              'span',
              'armoryUnlockStripText',
              `★ 骑士名册双派强化 · ${activeDef.goldCost} 金解锁`,
            ),
          );
          const unlockBtn = el(
            'button',
            heroUnlocked && canAfford ? 'armoryUnlockGoldBtn isReady' : 'armoryUnlockGoldBtn isDisabled',
            !heroUnlocked
              ? `需先解锁${heroZh(inspectHero)}`
              : canAfford
                ? `消耗 ${activeDef.goldCost} 金解锁`
                : `金币不足 (${curGold}/${activeDef.goldCost})`,
          );
          unlockBtn.type = 'button';
          unlockBtn.dataset.unlockArmoryTech = activeDef.id;
          unlockBtn.disabled = !heroUnlocked || !canAfford;
          unlockBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const res = opts.meta.unlockArmoryTech(activeDef.id);
            showToast(res.message);
            if (res.ok) {
              opts.onChanged?.();
              render();
            }
          });
          strip.appendChild(unlockBtn);
        }
        descPane.appendChild(strip);
      }

      // 二选一流派 A/B 卡片
      const branchGrid = el('div', 'armoryBranchGrid');
      branchGrid.dataset.branchGridTech = activeDef.id;
      for (const b of ['a', 'b'] as const) {
        const spec = techBranchSpec(activeDef.id, b);
        const isPicked = activeBranch === b;
        const isLive = activeEnhanced && isPicked;
        const card = el(
          'button',
          [
            'armoryBranchCard',
            `is-branch-${b}`,
            isPicked ? 'isSelected' : '',
            isLive ? 'isLive' : '',
            !activeUnlocked ? 'isLockedPreview' : '',
          ]
            .filter(Boolean)
            .join(' '),
        );
        card.type = 'button';
        card.dataset.pickTechBranch = b;
        card.dataset.techId = activeDef.id;
        card.setAttribute('aria-pressed', isPicked ? 'true' : 'false');

        const cardHead = el('span', 'armoryBranchCardHead');
        cardHead.append(
          el('span', `armoryBranchBadge is-branch-${b}`, b.toUpperCase()),
          el('strong', 'armoryBranchName', spec.name),
          el(
            'span',
            'armoryBranchStatePill',
            isLive ? '生效中' : isPicked ? (activeUnlocked ? '已选(暂停)' : '预览中') : '切换',
          ),
        );
        const cardTag = el('span', 'armoryBranchArchTag', spec.tag);
        const cardDesc = el('span', 'armoryBranchEffect', spec.effect);
        card.append(cardHead, cardTag, cardDesc);

        card.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const res = opts.meta.setTechBranch(activeDef.id, b);
          if (res.ok) {
            if (!activeUnlocked) {
              showToast(`预选「${spec.name}」· 解锁后即生效（右侧靶场已实时演示）`);
            } else {
              showToast(`【${activeDef.name}】切换为流派 ${b.toUpperCase()}「${spec.name}」`);
            }
            opts.onChanged?.();
            render();
          }
        });
        branchGrid.appendChild(card);
      }
      descPane.appendChild(branchGrid);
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
    if (activeDef) {
      demoViewport.dataset.demoBranch = activeBranch;
    }

    const demoCanvas = document.createElement('canvas');
    demoCanvas.className = 'armoryDemoCanvas';
    demoCanvas.setAttribute('aria-label', `${heroZh(inspectHero)} · ${activeOv.name} 实时释放演示`);

    const topHud = el('div', 'armoryDemoTopHud');
    const liveBadgeText = activeBranchSpec
      ? activeEnhanced
        ? `● 实演 · ${activeBranchSpec.name} [${activeBranch.toUpperCase()}]`
        : `● 预览 · ${activeBranchSpec.name} [${activeBranch.toUpperCase()}]`
      : '● 实时释放演示';
    const liveBadge = el(
      'span',
      activeEnhanced ? 'armoryDemoLiveBadge isEnhanced' : 'armoryDemoLiveBadge',
      liveBadgeText,
    );
    const replayBtn = el('button', 'armoryDemoReplayBtn', '↻ 重播');
    replayBtn.type = 'button';
    replayBtn.dataset.demoAction = 'replay';
    replayBtn.title = '重新从头播放本次技能释放';
    replayBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      opts.skillDemo?.replay(previewTechs);
    });
    topHud.append(liveBadge, replayBtn);

    const captionBar = el('div', 'armoryDemoCaption', demoSpec.caption);
    demoViewport.append(demoCanvas, topHud, captionBar);
    demoPane.appendChild(demoViewport);

    tabPanel.append(descPane, demoPane);
    detailCol.append(heroBanner, styleBar, tabsBar, tabPanel);
    sheet.append(rosterCol, detailCol);
    board.appendChild(sheet);
    attachBoardCloseBtn(board);
    stageBody.appendChild(board);
    list.scrollTop = savedRosterScrollTop;

    opts.skillDemo?.mount(demoCanvas, inspectHero, activeSlot, previewTechs);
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
    attachBoardCloseBtn(board);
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

    // 左列：英雄战役 9 章目录（单行极简信息，状态交给右侧徽章）
    const listCol = el('aside', 'campaignListCol');
    listCol.appendChild(el('div', 'armoryColTitle', '英雄战役'));

    const chList = el('div', 'campaignChapterList');
    chList.addEventListener(
      'scroll',
      () => {
        savedCampaignScrollTop = chList.scrollTop;
      },
      { passive: true },
    );
    for (const item of CAMPAIGN_CHAPTERS) {
      const itemRec = state.pveRecords[item.id];
      const itemPrereq = opts.meta.chapterPrerequisite(item.id);
      const itemUnlocked = opts.meta.isChapterUnlocked(item.id);
      const itemIsNew = itemUnlocked && opts.meta.isChapterNew(item.id);
      const itemCleared = (itemRec?.clears ?? 0) > 0;
      const itemHeroOwned = opts.meta.isHeroUnlocked(item.hero);
      const row = el('button', 'campaignChapterItem');
      row.type = 'button';
      row.dataset.campaignChapter = item.id;
      row.dataset.campaignUnlocked = itemUnlocked ? '1' : '0';
      row.dataset.isNew = itemIsNew ? '1' : '0';
      row.classList.toggle('isSelected', item.id === chapter.id);
      row.classList.toggle('isLocked', !itemUnlocked);

      const avWrap = el('span', 'armoryAvatarWrap');
      avWrap.appendChild(makeImg(heroAvatarUrl(item.hero), 'armoryAvatarImg', heroZh(item.hero)));

      const subLabel =
        item.id === 'ch1_hook'
          ? `出战：${heroZh(item.hero)}`
          : itemCleared || itemHeroOwned
            ? `已解锁：${heroZh(item.hero)}`
            : `解锁：${heroZh(item.hero)}`;

      const meta = el('span', 'campaignItemMeta');
      meta.append(
        el('strong', 'campaignItemTitle', `${item.chapterIndex}·${item.title}`),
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
          ? '先打1局'
          : itemPrereq
            ? '需前章'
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
      el('span', 'campaignHeroDesignation', `出战：${heroZh(chapter.hero)}`),
      el(
        'span',
        heroOwned ? 'campaignUnlockChip isOwned' : 'campaignUnlockChip',
        heroOwned ? '已解锁' : '通关解锁',
      ),
    );

    const subtitleEl = el('p', 'campaignDetailSub', chapter.subtitle);

    const recLine = el(
      'div',
      !pveUnlocked ? 'campaignRecordRow isFirstGate' : 'campaignRecordRow',
      !chapter.available
        ? '试炼筹备中'
        : !pveUnlocked
          ? '先打 1 局「破阵擂台」开启'
          : rec && rec.clears > 0
            ? `最佳 ${rec.bestGrade} 级 · ${formatClearSec(rec.bestTimeSec)} · 破关 ${rec.clears} 次`
            : prereq
              ? `先通关${prereq.chapterNum}开启`
              : chapter.id === 'ch1_hook'
                ? '未破关 · 通关皇冠 +1'
                : `未破关 · 通关解锁${heroZh(chapter.hero)} · 皇冠 +1`,
    );

    headInfo.append(topLine, subtitleEl, recLine);
    heroHeader.append(standeeBox, headInfo);

    const appendSkillRichText = (target: HTMLElement, raw: string): void => {
      const parts = raw.split(/(【[^】]+】)/g);
      for (const part of parts) {
        if (!part) continue;
        if (part.startsWith('【') && part.endsWith('】')) {
          target.appendChild(el('span', 'campaignSkillHl', part));
        } else {
          target.appendChild(document.createTextNode(part));
        }
      }
    };

    const actsGrid = el('div', 'campaignActsGrid');
    for (const act of chapter.acts) {
      const actCard = el('div', `campaignActCard is-tone-${act.goalTone}`);
      const actHead = el('div', 'campaignActHead');
      actHead.append(
        el('span', 'campaignActBadge', act.badge),
        el('strong', 'campaignActTitle', act.title),
      );
      const goalBanner = el('div', `campaignActGoal is-${act.goalTone}`);
      goalBanner.append(
        el('span', 'campaignActGoalTag', '目标'),
        el('strong', 'campaignActGoalText', act.goal),
      );
      const descEl = el('p', 'campaignActDesc');
      appendSkillRichText(descEl, act.desc);
      actCard.append(actHead, goalBanner, descEl);
      actsGrid.appendChild(actCard);
    }

    const loadoutBar = el('div', 'campaignLoadoutStrip');
    loadoutBar.appendChild(el('span', 'campaignLoadoutLabel', '满强化战技'));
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
        el('strong', 'campaignSkillChipName', `${sNum === 5 ? '大' : sNum}·${ov.name}`),
      );
      if (hasRoadBoost) {
        pill.appendChild(el('span', 'campaignSkillChipStar', '★'));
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
      ? `出征 · ${chapter.chapterNum}（${heroZh(chapter.hero)}）`
      : !chapter.available
        ? `${chapter.chapterNum}筹备中`
        : !pveUnlocked
          ? '先打 1 局「破阵擂台」开启'
          : `先通关${prereq!.chapterNum}开启`;
    launchBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (!chapter.available) {
        showToast(`${chapter.chapterNum}筹备中`);
        return;
      }
      if (!pveUnlocked) {
        showToast('请先完成 1 局「破阵擂台」开启英雄战役');
        return;
      }
      if (prereq) {
        showToast(`请先通关${prereq.chapterNum}「${prereq.title}」`);
        return;
      }
      opts.meta.markChapterSeen(chapter.id);
      opts.onStartCampaign?.(chapter.id);
    });
    footerBar.appendChild(launchBtn);

    detailCol.append(heroHeader, actsGrid, loadoutBar, footerBar);
    sheet.append(listCol, detailCol);
    board.appendChild(sheet);
    attachBoardCloseBtn(board);
    stageBody.appendChild(board);
    chList.scrollTop = savedCampaignScrollTop;
  };

  const renderForgeBoard = (): void => {
    const board = el('div', 'lobbyOakBoard');
    const sheet = el('div', 'lobbyParchmentInner isForge');
    renderForgeTab({
      body: sheet,
      meta: opts.meta,
      forgeState,
      showToast,
      onChanged: () => opts.onChanged?.(),
      onRerender: () => render(),
      onSwitchHero: (nextHero) => {
        if (opts.meta.isHeroUnlocked(nextHero)) {
          opts.onPickHero(nextHero);
        }
      },
    });
    board.appendChild(sheet);
    attachBoardCloseBtn(board);
    stageBody.appendChild(board);
  };

  const render = (): void => {
    const prevRoadScroller = stageBody.querySelector<HTMLElement>('.roadScroller');
    if (prevRoadScroller) {
      savedRoadScrollLeft = prevRoadScroller.scrollLeft;
    }
    const prevRosterList = stageBody.querySelector<HTMLElement>('.armoryRosterList');
    if (prevRosterList) {
      savedRosterScrollTop = prevRosterList.scrollTop;
    }
    const prevCampaignList = stageBody.querySelector<HTMLElement>('.campaignChapterList');
    if (prevCampaignList) {
      savedCampaignScrollTop = prevCampaignList.scrollTop;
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
    } else if (activeTab === 'forge') {
      renderForgeBoard();
    } else {
      renderRoadTab();
    }
    chestModalHost.replaceChildren();
    if (chestDropModal) {
      const activeHero = opts.getHero();
      const modalData = chestDropModal;
      chestModalHost.appendChild(
        renderChestDropModal({
          data: modalData,
          hero: activeHero,
          onEquipNow: () => {
            const res = opts.meta.equipGear(activeHero, modalData.gear.uid);
            showToast(res.message);
            if (res.ok) {
              modalData.equippedToHero = activeHero;
              opts.onChanged?.();
              render();
            }
          },
          onGoForge: () => {
            forgeState.hero = activeHero;
            forgeState.filterSlot = modalData.gear.slot;
            forgeState.selectedUid = modalData.gear.uid;
            chestDropModal = null;
            switchNavTab('forge');
          },
          onClose: () => {
            chestDropModal = null;
            render();
          },
        }),
      );
    }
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
      modeDrawerOpen = false;
      chestDropModal = null;
      inspectModeChoice = null;
      openRoadMilestoneId = null;
      focusedRoadMilestoneId = null;
      inspectHero = opts.getHero();
      savedRosterScrollTop = 0;
      savedCampaignScrollTop = 0;
      forgeState.hero = opts.getHero();
      forgeState.flashCraftUid = null;
      inspectSkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
      if (activeTab === 'forge') {
        opts.meta.markAllGearSeen();
      }
      if (activeTab === 'play' || activeTab === 'campaign' || activeTab === 'knights' || activeTab === 'forge') {
        opts.meta.markLobbyTabSeen(activeTab);
      }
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
      modeDrawerOpen = false;
      chestDropModal = null;
      chestModalHost.replaceChildren();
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
      modeDrawerOpen = false;
      chestDropModal = null;
      forgeState.flashCraftUid = null;
      inspectModeChoice = null;
      if (tab !== 'road') {
        openRoadMilestoneId = null;
        focusedRoadMilestoneId = null;
      }
      if (tab === 'knights' && activeTab !== 'knights') {
        inspectSkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
        savedRosterScrollTop = 0;
      }
      if (tab === 'forge') {
        forgeState.hero = opts.getHero();
        opts.meta.markAllGearSeen();
        opts.meta.markLobbyTabSeen('forge');
      }
      if (tab === 'campaign' && activeTab !== 'campaign') {
        selectedChapterId = pickFrontierCampaignChapter();
        savedCampaignScrollTop = 0;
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
      window.removeEventListener('keydown', onWindowKeyDown);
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
