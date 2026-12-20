import type { HeroId } from '../heroes/heroIds';
import {
  MOUNT_SPECIES,
  MOUNT_TIER_META,
  mountSpriteHeroFor,
  type MountBaseLineage,
  type MountSpeciesId,
  type MountTier,
} from '../core/mountStable';
import { HERO_RIDER_SPECS } from '../render/heroRiderArt';
import { hookRiderArtUrl } from '../render/hookRiderArt';

/** 返回坐骑在局内对应的真实六层精灵本体（空鞍）URL，支持传 heroOverride 预览骑士本命战兽形态。 */
export function mountSpriteBodyUrl(
  speciesId: MountSpeciesId,
  tier: MountTier,
  heroOverride?: HeroId,
): string {
  const heroId = heroOverride ?? mountSpriteHeroFor(speciesId, tier);
  const spec = HERO_RIDER_SPECS[heroId];
  return hookRiderArtUrl(`${spec.filePrefix}RunBody.webp`);
}

export function oatBundleSvg(size = 18): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
    <path d="M7 20C9 15 11 10 12 4M12 20C12 14 13 9 16 5M17 20C15 15 14 11 9 6" stroke="#8a5210" stroke-width="2" stroke-linecap="round" fill="none"/>
    <ellipse cx="12" cy="5.5" rx="2.1" ry="3.2" fill="#facc15" stroke="#5a3408" stroke-width="1.2"/>
    <ellipse cx="8.5" cy="9" rx="1.9" ry="2.8" transform="rotate(-24 8.5 9)" fill="#fbbf24" stroke="#5a3408" stroke-width="1.2"/>
    <ellipse cx="15.5" cy="9" rx="1.9" ry="2.8" transform="rotate(24 15.5 9)" fill="#fde047" stroke="#5a3408" stroke-width="1.2"/>
    <ellipse cx="9.2" cy="13.5" rx="1.8" ry="2.5" transform="rotate(-18 9.2 13.5)" fill="#f59e0b" stroke="#5a3408" stroke-width="1.1"/>
    <ellipse cx="14.8" cy="13.5" rx="1.8" ry="2.5" transform="rotate(18 14.8 13.5)" fill="#fbbf24" stroke="#5a3408" stroke-width="1.1"/>
    <rect x="7.5" y="15.8" width="9" height="2.6" rx="1.3" fill="#dc2626" stroke="#450a0a" stroke-width="1.1"/>
  </svg>`;
}

export function catalystHerbSvg(size = 18): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
    <path d="M12 21V11" stroke="#0f766e" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M12 14C8 14 5.5 11 6.2 7.2C9.8 7 12 9.4 12 14Z" fill="#38bdf8" stroke="#1e293b" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M12 14C16 14 18.5 11 17.8 7.2C14.2 7 12 9.4 12 14Z" fill="#a855f7" stroke="#1e293b" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M12 11.5C9.4 8.2 9.8 4.4 12 2.4C14.2 4.4 14.6 8.2 12 11.5Z" fill="#67e8f9" stroke="#1e293b" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="12" cy="7.2" r="1.7" fill="#fffbeb"/>
  </svg>`;
}

export function mountEmblemSvg(size = 18): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" fill="#d97706" stroke="#3b1d0a" stroke-width="1.6"/>
    <circle cx="12" cy="12" r="7.2" fill="#fbbf24" stroke="#78350f" stroke-width="1.1"/>
    <path d="M8.5 8.5V13A3.5 3.5 0 0 0 15.5 13V8.5" fill="none" stroke="#451a03" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="8.5" cy="8.5" r="1.1" fill="#fffbeb"/>
    <circle cx="15.5" cy="8.5" r="1.1" fill="#fffbeb"/>
  </svg>`;
}

export function stableHorseshoeSvg(size = 22): string {
  return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
    <path d="M7.5 6.5V15C7.5 19.2 10.4 22.2 14 22.2C17.6 22.2 20.5 19.2 20.5 15V6.5" fill="none" stroke="#3a200d" stroke-width="6" stroke-linecap="round"/>
    <path d="M7.5 6.5V15C7.5 19.2 10.4 22.2 14 22.2C17.6 22.2 20.5 19.2 20.5 15V6.5" fill="none" stroke="#f5be49" stroke-width="3.6" stroke-linecap="round"/>
    <circle cx="8.2" cy="9.2" r="1.1" fill="#3a200d"/>
    <circle cx="8.8" cy="14.5" r="1.1" fill="#3a200d"/>
    <circle cx="19.8" cy="9.2" r="1.1" fill="#3a200d"/>
    <circle cx="19.2" cy="14.5" r="1.1" fill="#3a200d"/>
    <path d="M11 5.5L14 3L17 5.5L15.6 8.2H12.4Z" fill="#fde047" stroke="#3a200d" stroke-width="1.2" stroke-linejoin="round"/>
  </svg>`;
}

export function lineageCrestSvg(lineage: MountBaseLineage, size = 16): string {
  if (lineage === 'ember') {
    return `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">
      <path d="M10 2C12.8 5.2 15.6 7.8 15.6 11.6A5.6 5.6 0 0 1 4.4 11.6C4.4 9 5.9 6.9 7.6 5.4C7.7 7 8.4 8 9.2 8.2C8.8 6 9.3 3.7 10 2Z" fill="#f97316" stroke="#3b1506" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M10 9.5C11.4 11 12.2 12.2 12.2 13.7A2.2 2.2 0 0 1 7.8 13.7C7.8 12.1 8.8 10.8 10 9.5Z" fill="#fde047"/>
    </svg>`;
  }
  if (lineage === 'iron') {
    return `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">
      <path d="M10 2.2L16.8 5.2V10.6C16.8 14.3 13.9 16.9 10 18.2C6.1 16.9 3.2 14.3 3.2 10.6V5.2L10 2.2Z" fill="#d97706" stroke="#2c1808" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M10 5.4L13.5 7V10.5C13.5 12.7 12 14.2 10 15C8 14.2 6.5 12.7 6.5 10.5V7L10 5.4Z" fill="#e2e8f0" stroke="#475569" stroke-width="0.9"/>
    </svg>`;
  }
  if (lineage === 'gale') {
    return `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">
      <path d="M3 14.5C6 11 8.4 5.4 16.5 3.5C14.8 8.8 11.6 13.4 6.2 16.2L3 14.5Z" fill="#2dd4bf" stroke="#134e4a" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M5.5 13.5C8.5 10.6 11.2 8.2 14.5 5.8" stroke="#ecfeff" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">
    <path d="M10 2L12 7.5L17.6 10L12 12.5L10 18L8 12.5L2.4 10L8 7.5Z" fill="#38bdf8" stroke="#1e293b" stroke-width="1.3" stroke-linejoin="round"/>
    <circle cx="10" cy="10" r="2.2" fill="#f0f9ff"/>
  </svg>`;
}

/**
 * 构建展示真实战场坐骑实体的预览徽章节点：
 * 使用与局内完全一致的 RunBody.webp 贴图，叠加血脉柔光、T3+甲纹光环、T5金冠与异变双色翼辉。
 */
export function createMountVisualBadge(opts: {
  speciesId: MountSpeciesId;
  tier: MountTier;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  heroOverride?: HeroId;
}): HTMLElement {
  const { speciesId, tier, size = 'md', heroOverride } = opts;
  const spec = MOUNT_SPECIES[speciesId];
  const tierMeta = MOUNT_TIER_META[tier];

  const wrap = document.createElement('div');
  wrap.className = `mountVisualBadge isSize-${size} isTier-${tier}${spec.isHybrid ? ' isHybrid' : ''}`;
  wrap.style.setProperty('--m-primary', spec.accentCss);
  wrap.style.setProperty('--m-secondary', spec.secondaryCss);
  wrap.style.setProperty('--m-tier', tierMeta.accent);

  const aura = document.createElement('span');
  aura.className = 'mountVisualAura';
  wrap.appendChild(aura);

  if (spec.isHybrid || tier >= 6) {
    const wings = document.createElement('span');
    wings.className = 'mountVisualWings';
    wings.innerHTML = `<svg viewBox="0 0 64 44" aria-hidden="true">
      <path d="M26 24C14 14 6 10 3 22C7 28 15 32 26 29Z" fill="${spec.accentCss}" fill-opacity="0.58" stroke="#2c1709" stroke-width="1.6"/>
      <path d="M38 24C50 14 58 10 61 22C57 28 49 32 38 29Z" fill="${spec.secondaryCss}" fill-opacity="0.58" stroke="#2c1709" stroke-width="1.6"/>
    </svg>`;
    wrap.appendChild(wings);
  }

  const img = document.createElement('img');
  img.className = 'mountVisualSprite';
  img.src = mountSpriteBodyUrl(speciesId, tier, heroOverride);
  img.alt = spec.name;
  img.draggable = false;
  img.decoding = 'async';
  img.style.setProperty('--m-scale', String(tierMeta.visualScale));
  wrap.appendChild(img);

  if (tier >= 5) {
    const crown = document.createElement('span');
    crown.className = 'mountVisualCrown';
    crown.textContent = '♛';
    wrap.appendChild(crown);
  }

  return wrap;
}
