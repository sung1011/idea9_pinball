import type { ArenaTier, LobbyModeChoice } from '../core/rankSystem';
import type { HeroId } from '../heroes/heroIds';
import { skillShorts, ultShort } from '../heroes/kitLabels';
import type { SkillSlot } from '../input/actionTypes';

export const HERO_MOUNT_TAG: Record<HeroId, string> = {
  hook: '纯白重装战马 · 先锋突击骑士',
  ring: '霜灰星角灵鹿 · 司南控场术士',
  chain: '白金皇家狮鹫 · 圣链裁决祭司',
  nail: '黑铁重甲战猪 · 破甲矮人铁卫',
  arc: '暗夜流线黑豹 · 雷影双刃刺客',
  well: '高地盘角战羊 · 荒原套索猎手',
  mirror: '水晶镜甲独角兽 · 棱镜圣堂女骑',
  quake: '玄甲熔岩战犀 · 裂岳破城巨锤',
  gale: '苍岚青羽风驹 · 驭风双镰游骑',
  prism: '星璃灵狐 · 几何折射星骑',
};

export const HERO_ROLE_BRIEF: Record<HeroId, string> = {
  hook: '先锋突击骑',
  ring: '司南控场骑',
  chain: '圣链裁决骑',
  nail: '破甲重装骑',
  arc: '雷影突袭骑',
  well: '套索战术骑',
  mirror: '棱镜圣堂骑',
  quake: '裂岳巨锤骑',
  gale: '驭风双镰骑',
  prism: '折星几何骑',
};

export const HERO_BIO_INTRO: Record<HeroId, string> = {
  hook: '王城先锋重骑统领，驾驭披甲白马冲锋陷阵。擅长以远距倒钩长矛强行抓捕核心敌骑，衔接迅猛三连刺、举盾猛冲与蓄势爆发一举撕裂阵线。',
  ring: '北境司南星象术士，与霜灰灵鹿共鸣控场。以随身辉环减速灼敌、磁力斥波震退撞墙，更能借边墙超导疾行与囚环沉磁井主宰团战地形。',
  chain: '圣堂白金狮鹫祭司，执掌生命与破魔双极圣链。既可立起圣链信标与援勾护友，亦可粘附敌骑虹吸生命、释放破魔沉默并以均血结界一锤定音。',
  nail: '铁炉堡赤髯重甲铁卫，骑乘黑铁战猪横冲直撞。身披甲垒减伤回血、架起刺盾反震来敌，配合重盾顶冲与钉锚定身碎甲正面碾压一切强敌。',
  arc: '暗夜雷影猎豹刺客，来去如电的斩首猎手。可布下雷影信标远距折跃、侧闪瞬移绕背突刺，以虚影无伤穿阵并化身千雷残影收割战场。',
  well: '高地荒原盘角羊猎手，精于立桩布阵的战术大师。砸下索桩封路反震、双心共振连环索爆，更能跨场与索桩移形换位、张开天罗巨网缚敌。',
  mirror: '棱镜圣堂水晶女圣骑，以圣镜化守为攻。开启折光减伤蓄满反照账本，架设圣镜壁反弹敌骑并折射广域棱镜光束，满账齐射毁天灭地。',
  quake: '北境裂岳重装战锤统领，跨乘披挂黑曜玄甲的熔岩战犀。挥舞动量摆锤与裂地冲击一击轰碎敌方镜壁索桩，腾空踏岳跨越矮柱封锁，以陨星贯阵撞墙轰出毁灭余震。',
  gale: '苍岚风峡的高阶驭风女游骑，驾驭踏风疾行的青羽风驹。投出回旋巨镰穿风增幅并骑马接刃刷步，铺设顺风滑轨破限疾驰、随刀燕返切阵，召唤游走龙卷与暴风骑阵席卷全场。',
  prism: '星穹观象台的几何星骑，跨乘晶耳星璃灵狐驰骋赛场。擅长借边墙与自设弹力斜板折返充能「星棱」、打出台球式多段折射【折角飞梭】与【锁舵镖】逼敌撞壁，必杀【星轨狂飙】更可自动折射连弹清场！',
};

export function el<K extends keyof HTMLElementTagNameMap>(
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

export function makeImg(src: string, className: string, alt = ''): HTMLImageElement {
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

export function skillFallbackGlyph(hero: HeroId, slot: SkillSlot): string {
  if (slot === 5) {
    return ultShort(hero).slice(0, 2);
  }
  return skillShorts(hero)[slot - 1] ?? String(slot);
}

export function mountSkillIcon(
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

export function arenaBadgeCrestSvg(arena: ArenaTier): string {
  return `<svg viewBox="0 0 32 34" width="24" height="25" aria-hidden="true">
    <path d="M4 5 L16 2 L28 5 L26.5 19 C25 26 20 30 16 32.5 C12 30 7 26 5.5 19 Z" fill="${arena.color}" stroke="#24150B" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M7 7.5 L16 5 L25 7.5 L23.8 18.2 C22.8 23.5 19 26.8 16 28.8 Z" fill="${arena.accent}" opacity="0.45"/>
    <path d="M11 21 L21 11 M18 10 L22 14 M10 18 L14 22" stroke="#FFF8E7" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

export function trophyGobletSvg(): string {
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

export function gearSvg(): string {
  return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.07 7.07 0 0 0-1.63-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.49.42l-.36 2.54c-.59.22-1.14.53-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64L4.86 11.06c-.04.31-.06.63-.06.94s.02.63.06.94L2.83 14.52a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.4.31.64.22l2.39-.96c.49.4 1.04.72 1.63.94l.36 2.54c.05.24.26.42.49.42h3.8c.24 0 .44-.18.49-.42l.36-2.54c.59-.22 1.14-.53 1.63-.94l2.39.96c.24.1.51 0 .64-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"/></svg>';
}

export function padlockSvg(size = 16): string {
  return `<svg viewBox="0 0 24 26" width="${size}" height="${size + 1}" aria-hidden="true">
    <path d="M7.5 11 V7.8 C7.5 4.6 9.6 2.5 12 2.5 C14.4 2.5 16.5 4.6 16.5 7.8 V11" fill="none" stroke="#24150B" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M7.5 11 V7.8 C7.5 4.6 9.6 2.5 12 2.5 C14.4 2.5 16.5 4.6 16.5 7.8 V11" fill="none" stroke="#D7E0E8" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="4.5" y="10.5" width="15" height="12.5" rx="2.8" fill="#B8C4CE" stroke="#24150B" stroke-width="2.2"/>
    <circle cx="12" cy="15.8" r="1.6" fill="#24150B"/>
    <path d="M12 17 V20" stroke="#24150B" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

export function greenCheckSvg(): string {
  return `<svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
    <path d="M7 19 L14.5 26.5 L29.5 10" fill="none" stroke="#1D1209" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M7 19 L14.5 26.5 L29.5 10" fill="none" stroke="#5CE038" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

export function makeNewBadge(variant = ''): HTMLSpanElement {
  const badge = el('span', variant ? `lobbyNewBadge ${variant}` : 'lobbyNewBadge', 'New');
  badge.setAttribute('aria-hidden', 'true');
  return badge;
}

export function goldCoinSvg(size = 20): string {
  return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="14" cy="14" r="12" fill="#E69A10" stroke="#24150B" stroke-width="2.4"/>
    <circle cx="14" cy="13.5" r="9.4" fill="#FFD95E" stroke="#A66506" stroke-width="1.4"/>
    <path d="M14 7.8 L17.6 13.5 L14 19.2 L10.4 13.5 Z" fill="#FFF4B8" stroke="#8C5204" stroke-width="1.5" stroke-linejoin="round"/>
  </svg>`;
}

export function crossedSwordsSvg(size = 18): string {
  return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
    <path d="M6 21 L21 6 M16 5 L22 5 L22 11 M5 17 L10 22" fill="none" stroke="#24150B" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M6 21 L21 6" fill="none" stroke="#FFE07D" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M22 21 L7 6 M12 5 L6 5 L6 11 M23 17 L18 22" fill="none" stroke="#24150B" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M22 21 L7 6" fill="none" stroke="#F4A236" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}

export function crownIconSvg(size = 18): string {
  return `<svg viewBox="0 0 28 24" width="${size}" height="${Math.round((size * 24) / 28)}" aria-hidden="true">
    <path d="M3 19 L5.5 7 L11 12.5 L14 4.5 L17 12.5 L22.5 7 L25 19 Z" fill="#F5B82E" stroke="#24150B" stroke-width="2.3" stroke-linejoin="round"/>
    <rect x="4" y="18.5" width="20" height="3.2" rx="1.5" fill="#C98312" stroke="#24150B" stroke-width="1.8"/>
  </svg>`;
}

export function crownSlotSvg(filled: boolean): string {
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

export function targetGuideSvg(size = 16): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="12" cy="12" r="9" fill="#E8590C" stroke="#24150B" stroke-width="2.2"/>
    <circle cx="12" cy="12" r="5.4" fill="#FFF4E6" stroke="#24150B" stroke-width="1.6"/>
    <circle cx="12" cy="12" r="2.2" fill="#C92A2A"/>
  </svg>`;
}

export function modeEmblemSvg(choice: LobbyModeChoice): string {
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
  if (choice === 'bombTag') {
    return `<svg viewBox="0 0 26 26" width="20" height="20" aria-hidden="true">
      <path d="M15.4 6.2 C16.6 3.8 19.2 3.2 21.2 4.4" fill="none" stroke="#24150B" stroke-width="3.1" stroke-linecap="round"/>
      <path d="M15.4 6.2 C16.6 3.8 19.2 3.2 21.2 4.4" fill="none" stroke="#FDE047" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M21.4 2.2 L22.2 4.1 L24.2 4.5 L22.3 5.5 L22.1 7.4 L20.8 5.9 L18.9 6.3 L20.2 4.7 L19.6 2.9 L21.2 3.8 Z" fill="#FFF066"/>
      <circle cx="11.5" cy="15.2" r="7.8" fill="#1F1614" stroke="#24150B" stroke-width="2.2"/>
      <circle cx="11.5" cy="15.2" r="5.6" fill="#B91C1C"/>
      <path d="M7.8 16.4 L9.1 11.4 L11.5 13.5 L13.9 11.4 L15.2 16.4 Z" fill="#FDE047" stroke="#24150B" stroke-width="1.2" stroke-linejoin="round"/>
      <circle cx="8.4" cy="11.8" r="1.2" fill="#FFF8DC" opacity="0.8"/>
    </svg>`;
  }
  if (choice === 'royalPinball') {
    return `<svg viewBox="0 0 26 26" width="20" height="20" aria-hidden="true">
      <circle cx="13" cy="13" r="9.6" fill="#F5B726" stroke="#24150B" stroke-width="2.2"/>
      <circle cx="13" cy="13" r="6.2" fill="#FFF199" stroke="#7A480A" stroke-width="1.5"/>
      <path d="M13 6.6 L14.8 10.6 L19.1 11.1 L15.9 14 L16.7 18.2 L13 16.1 L9.3 18.2 L10.1 14 L6.9 11.1 L11.2 10.6 Z" fill="#F59E0B" stroke="#24150B" stroke-width="1.2" stroke-linejoin="round"/>
      <circle cx="19.8" cy="6.2" r="2.6" fill="#A5F3FC" stroke="#24150B" stroke-width="1.5"/>
    </svg>`;
  }
  if (choice === 'ringTilt') {
    return `<svg viewBox="0 0 26 26" width="20" height="20" aria-hidden="true">
      <circle cx="14.5" cy="12" r="7.2" fill="none" stroke="#24150B" stroke-width="4.2"/>
      <circle cx="14.5" cy="12" r="7.2" fill="none" stroke="#FFE066" stroke-width="2.2"/>
      <path d="M3.5 21.5 L20.8 6.4" stroke="#24150B" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M3.5 21.5 L20.8 6.4" stroke="#F8FAFC" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M17.2 5.4 L22.2 5.2 L20.4 9.8 Z" fill="#FFE066" stroke="#24150B" stroke-width="1.2" stroke-linejoin="round"/>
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

export function battleChestSvg(arenaIndex: number, empty = false): string {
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

export type BountyChestVisual = 'locked' | 'ready' | 'open';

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
export function bountyMilestoneChestSvg(
  stageIdx: number,
  visual: BountyChestVisual,
  size = 36,
): string {
  const pal =
    BOUNTY_CHEST_PALETTES[Math.max(0, Math.min(BOUNTY_CHEST_PALETTES.length - 1, stageIdx))];
  const isGrand = stageIdx >= 3;
  const h = Math.round((size * 40) / 44);

  if (visual === 'open') {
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

export function formatChestCountdown(remainSec: number): string {
  const safe = Math.max(0, Math.ceil(remainSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
