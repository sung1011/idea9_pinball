import type { SkillSlot } from '../input/actionTypes';
import type { HeroId } from './heroIds';

/** 7×4 普通技能：public/skillIcons 下 WebP，按英雄×槽显式映射。七英雄四键均为全幅插画 512 WebP。 */
export const SKILL_ICON_FILES: Record<HeroId, readonly [string, string, string, string]> = {
  hook: [
    'skill-hook-1-spear.webp',
    'skill-hook-2-thrust.webp',
    'skill-hook-3-charge.webp',
    'skill-hook-4-store.webp',
  ],
  ring: [
    'skill-ring-1-glow.webp',
    'skill-ring-2-repulse.webp',
    'skill-ring-3-wallrun.webp',
    'skill-ring-4-cage.webp',
  ],
  chain: [
    'skill-chain-1-heal.webp',
    'skill-chain-2-leech.webp',
    'skill-chain-3-yank.webp',
    'skill-chain-4-silence.webp',
  ],
  nail: [
    'skill-nail-1-armor.webp',
    'skill-nail-2-thorn.webp',
    'skill-nail-3-ram.webp',
    'skill-nail-4-anchor.webp',
  ],
  arc: [
    'skill-arc-1-blink.webp',
    'skill-arc-2-blade.webp',
    'skill-arc-3-mark.webp',
    'skill-arc-4-phase.webp',
  ],
  well: [
    'skill-well-1-burst.webp',
    'skill-well-2-swap.webp',
    'skill-well-3-stake.webp',
    'skill-well-4-bind.webp',
  ],
  mirror: [
    'skill-mirror-1-refract.webp',
    'skill-mirror-2-reflect.webp',
    'skill-mirror-3-crack.webp',
    'skill-mirror-4-wall.webp',
  ],
  quake: [
    'skill-quake-1-swing.webp',
    'skill-quake-2-fissure.webp',
    'skill-quake-3-leap.webp',
    'skill-quake-4-roar.webp',
  ],
  gale: [
    'skill-gale-1-boomerang.webp',
    'skill-gale-2-slipstream.webp',
    'skill-gale-3-swallow.webp',
    'skill-gale-4-cyclone.webp',
  ],
  prism: [
    'skill-prism-1-shuttle.webp',
    'skill-prism-2-lock.webp',
    'skill-prism-3-board.webp',
    'skill-prism-4-wall.webp',
  ],
};

/** 与文件一一对应：钩矛/连刺/盾冲/蓄势 … 震锤/风镰/折星 */
export const SKILL_ICON_LABELS: Record<HeroId, readonly [string, string, string, string]> = {
  hook: ['钩矛', '连刺', '盾冲', '蓄势'],
  ring: ['辉环', '斥波', '壁行', '囚环'],
  chain: ['愈链', '盾脉', '援勾', '扰锋'],
  nail: ['甲垒', '刺盾', '顶冲', '钉锚'],
  arc: ['侧闪', '掠刃', '回印', '虚影'],
  well: ['索爆', '易位', '索桩', '回索'],
  mirror: ['折光', '反照', '裂镜', '镜壁'],
  quake: ['摆锤', '裂地', '踏岳', '怒铠'],
  gale: ['旋镰', '风轨', '燕返', '龙卷'],
  prism: ['飞梭', '锁舵', '斜板', '弹壁'],
};

export const SKILL_ICON_COUNT = 40;
export const SKILL_ICON_BYTES = 1214214;

/** 钩刺第五键无畏冲锋：512 WebP 轻卡通徽章全幅插画，不改能量环。 */
export const HOOK_ULT_ICON_FILE = 'skill-hook-5-ult.webp';
export const HOOK_ULT_ICON_BYTES = 30574;

/** 磁环第五键沉磁井：512 WebP 轻卡通徽章全幅插画，不改能量环。 */
export const RING_ULT_ICON_FILE = 'skill-ring-5-ult.webp';
export const RING_ULT_ICON_BYTES = 39678;

/** 链生第五键均血：512 WebP 轻卡通徽章全幅插画，不改能量环。 */
export const CHAIN_ULT_ICON_FILE = 'skill-chain-5-ult.webp';
export const CHAIN_ULT_ICON_BYTES = 39614;

/** 钉壳第五键铁壁撼地：512 WebP 轻卡通徽章全幅插画。 */
export const NAIL_ULT_ICON_FILE = 'skill-nail-5-ult.webp';
export const NAIL_ULT_ICON_BYTES = 47836;

/** 闪弧第五键千雷穿影：512 WebP 轻卡通徽章全幅插画。 */
export const ARC_ULT_ICON_FILE = 'skill-arc-5-ult.webp';
export const ARC_ULT_ICON_BYTES = 45872;

/** 井绳第五键天罗绞杀：512 WebP 轻卡通徽章全幅插画。 */
export const WELL_ULT_ICON_FILE = 'skill-well-5-ult.webp';
export const WELL_ULT_ICON_BYTES = 54776;

/** 镜卫第五键圣镜棱光：512 WebP 轻卡通徽章全幅插画。 */
export const MIRROR_ULT_ICON_FILE = 'skill-mirror-5-ult.webp';
export const MIRROR_ULT_ICON_BYTES = 35498;

/** 震锤第五键陨星贯阵：512 WebP 轻卡通徽章全幅插画。 */
export const QUAKE_ULT_ICON_FILE = 'skill-quake-5-ult.webp';
export const QUAKE_ULT_ICON_BYTES = 40316;

/** 风镰第五键暴风骑阵：512 WebP 轻卡通徽章全幅插画。 */
export const GALE_ULT_ICON_FILE = 'skill-gale-5-ult.webp';
export const GALE_ULT_ICON_BYTES = 31314;

/** 折星第五键星轨狂飙：WebP 轻卡通徽章全幅插画。 */
export const PRISM_ULT_ICON_FILE = 'skill-prism-5-ult.webp';
export const PRISM_ULT_ICON_BYTES = 21464;

export function skillIconFile(hero: HeroId, slot: SkillSlot): string {
  if (slot === 5) {
    if (hero === 'hook') {
      return HOOK_ULT_ICON_FILE;
    }
    if (hero === 'ring') {
      return RING_ULT_ICON_FILE;
    }
    if (hero === 'chain') {
      return CHAIN_ULT_ICON_FILE;
    }
    if (hero === 'nail') {
      return NAIL_ULT_ICON_FILE;
    }
    if (hero === 'arc') {
      return ARC_ULT_ICON_FILE;
    }
    if (hero === 'well') {
      return WELL_ULT_ICON_FILE;
    }
    if (hero === 'mirror') {
      return MIRROR_ULT_ICON_FILE;
    }
    if (hero === 'quake') {
      return QUAKE_ULT_ICON_FILE;
    }
    if (hero === 'gale') {
      return GALE_ULT_ICON_FILE;
    }
    if (hero === 'prism') {
      return PRISM_ULT_ICON_FILE;
    }
    return '';
  }
  return SKILL_ICON_FILES[hero][slot - 1] ?? '';
}

export function skillIconUrl(hero: HeroId, slot: SkillSlot): string {
  const file = skillIconFile(hero, slot);
  if (!file) {
    return '';
  }
  const base = import.meta.env.BASE_URL || '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}skillIcons/${file}`;
}
