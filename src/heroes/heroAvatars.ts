import type { HeroId } from './heroIds';

/** 七英雄专属头像（256×256 WebP），独立于技能图标，用于大厅选人、骑士名册、荣耀大道、2v2对战卡与科技面板。 */
export const HERO_AVATAR_FILES: Record<HeroId, string> = {
  hook: 'avatar-hook.webp',
  ring: 'avatar-ring.webp',
  chain: 'avatar-chain.webp',
  nail: 'avatar-nail.webp',
  arc: 'avatar-arc.webp',
  well: 'avatar-well.webp',
  mirror: 'avatar-mirror.webp',
  quake: 'avatar-quake.webp',
  gale: 'avatar-gale.webp',
  prism: 'avatar-prism.webp',
};

/** 十英雄与专属坐骑 3/4 立绘展台插画（540×340 透明底 WebP），用于主大厅羊皮卷轴与骑士详情页。 */
export const HERO_STANDEE_FILES: Record<HeroId, string> = {
  hook: 'standee-hook.webp',
  ring: 'standee-ring.webp',
  chain: 'standee-chain.webp',
  nail: 'standee-nail.webp',
  arc: 'standee-arc.webp',
  well: 'standee-well.webp',
  mirror: 'standee-mirror.webp',
  quake: 'standee-quake.webp',
  gale: 'standee-gale.webp',
  prism: 'standee-prism.webp',
};

function publicBasePrefix(): string {
  const base = import.meta.env.BASE_URL || '/';
  return base.endsWith('/') ? base : `${base}/`;
}

export function heroAvatarUrl(hero: HeroId): string {
  return `${publicBasePrefix()}heroAvatars/${HERO_AVATAR_FILES[hero]}`;
}

export function heroStandeeUrl(hero: HeroId): string {
  return `${publicBasePrefix()}heroStandees/${HERO_STANDEE_FILES[hero]}`;
}

export function crownChestIconUrl(): string {
  return `${publicBasePrefix()}heroAvatars/crown-chest.webp`;
}

export function tournamentCrestUrl(): string {
  return `${publicBasePrefix()}heroStandees/tournament-crest.webp`;
}
