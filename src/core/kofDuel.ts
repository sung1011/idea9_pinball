import { nextRandom } from './rng';
import { HERO_IDS, heroZh, isHeroId, type HeroId } from '../heroes/heroIds';

export const KOF_LINEUP_SIZE = 3;
export const KOF_SLOT_LABELS = ['先锋', '中坚', '主将'] as const;
export type KofSlotIndex = 0 | 1 | 2;

export const KOF_DUEL_PLAY_SEC = 120;
export const KOF_DUEL_WIN_KILLS = 3;
export const KOF_DUEL_MATCH_POINT = 2;
export const KOF_RELAY_DELAY_SEC = 1.15;
export const KOF_VICTOR_HEAL = 48;
export const KOF_VICTOR_ULT_BONUS = 20;
export const KOF_CHALLENGER_START_ULT = 25;

const FALLBACK_HERO_ORDER: readonly HeroId[] = [
  'hook',
  'ring',
  'nail',
  'chain',
  'arc',
  'well',
  'mirror',
  'quake',
  'gale',
  'prism',
];

export type KofDuelSnapshot = {
  redLineup: readonly [HeroId, HeroId, HeroId];
  blueLineup: readonly [HeroId, HeroId, HeroId];
  redIndex: KofSlotIndex;
  blueIndex: KofSlotIndex;
  redDefeated: number;
  blueDefeated: number;
  roundNum: number;
  bannerText: string;
  bannerRemain: number;
};

export function kofSlotLabel(idx: number): string {
  return KOF_SLOT_LABELS[Math.max(0, Math.min(2, Math.floor(idx)))] ?? '先锋';
}

export function isKofHeroTrial(hero: HeroId, unlockedHeroes: readonly HeroId[]): boolean {
  return !unlockedHeroes.includes(hero);
}

/**
 * 计算三骑车轮擂可用候选池：
 * - 已解锁 >= 4 位骑士时，仅使用玩家已解锁骑士；
 * - 已解锁不足 4 位时，自动补齐至 4 位轮换助战候选，确保随时可凑齐 3 骑并支持点击任意槽位轮换顺位。
 */
export function kofAvailablePool(unlockedHeroes: readonly HeroId[]): HeroId[] {
  const pool: HeroId[] = [];
  for (const h of unlockedHeroes) {
    if (isHeroId(h) && !pool.includes(h)) {
      pool.push(h);
    }
  }
  const minPoolSize = Math.max(4, pool.length);
  for (const h of FALLBACK_HERO_ORDER) {
    if (pool.length >= minPoolSize) {
      break;
    }
    if (!pool.includes(h)) {
      pool.push(h);
    }
  }
  return pool;
}

/**
 * 规范化玩家三骑车轮擂出战顺位（先锋 / 中坚 / 主将）：
 * - 始终保证 3 位互不重复的合法骑士；
 * - 优先保留玩家已选顺位（含新手期轮换助战池），若玩家已解锁足够多骑士则自动剔除未解锁助战位。
 */
export function normalizeKofLineup(
  raw: readonly unknown[] | undefined,
  unlockedHeroes: readonly HeroId[],
  primaryHero: HeroId = 'hook',
): [HeroId, HeroId, HeroId] {
  const pool = kofAvailablePool(unlockedHeroes);
  const allowedSet = new Set<HeroId>(pool);
  const picked: HeroId[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (isHeroId(item) && allowedSet.has(item) && !picked.includes(item)) {
        picked.push(item);
        if (picked.length === 3) {
          break;
        }
      }
    }
  }

  if (allowedSet.has(primaryHero) && !picked.includes(primaryHero)) {
    if (picked.length < 3) {
      picked.unshift(primaryHero);
    }
  }

  for (const h of pool) {
    if (picked.length >= 3) {
      break;
    }
    if (!picked.includes(h)) {
      picked.push(h);
    }
  }

  for (const h of FALLBACK_HERO_ORDER) {
    if (picked.length >= 3) {
      break;
    }
    if (!picked.includes(h)) {
      picked.push(h);
    }
  }

  while (picked.length < 3) {
    const anyHero = HERO_IDS.find((h) => !picked.includes(h)) ?? 'hook';
    picked.push(anyHero);
  }

  return [picked[0], picked[1], picked[2]];
}

/** 点击切换某个车轮擂槽位的骑士：在可用池中顺次轮换为不重复骑士（若池子恰好 3 人则与下一槽位互换）。 */
export function cycleKofSlotHero(
  current: readonly [HeroId, HeroId, HeroId],
  slotIndex: KofSlotIndex,
  unlockedHeroes: readonly HeroId[],
): [HeroId, HeroId, HeroId] {
  const pool = kofAvailablePool(unlockedHeroes);
  if (pool.length <= 1) {
    return [...current] as [HeroId, HeroId, HeroId];
  }
  const curHero = current[slotIndex];
  const curPoolIdx = pool.indexOf(curHero);
  // 优先挑一个当前不在阵容里的已解锁英雄；若池子恰好只有 3 人则与下一位互换顺位
  for (let offset = 1; offset <= pool.length; offset += 1) {
    const candidate = pool[(curPoolIdx + offset + pool.length) % pool.length];
    if (!current.includes(candidate)) {
      const next: [HeroId, HeroId, HeroId] = [current[0], current[1], current[2]];
      next[slotIndex] = candidate;
      return next;
    }
  }
  const swapWith = ((slotIndex + 1) % 3) as KofSlotIndex;
  const next: [HeroId, HeroId, HeroId] = [current[0], current[1], current[2]];
  next[slotIndex] = current[swapWith];
  next[swapWith] = curHero;
  return next;
}

/** 为对手蓝方随机抽取 3 位互不重复的车轮战出战阵容。 */
export function buildOpponentKofLineup(
  seedFirst?: HeroId,
  random: () => number = nextRandom,
): [HeroId, HeroId, HeroId] {
  const bag = [...HERO_IDS];
  const out: HeroId[] = [];
  if (seedFirst && bag.includes(seedFirst)) {
    out.push(seedFirst);
    bag.splice(bag.indexOf(seedFirst), 1);
  }
  while (out.length < 3 && bag.length > 0) {
    const idx = Math.floor(random() * bag.length) % bag.length;
    out.push(bag.splice(idx, 1)[0]!);
  }
  while (out.length < 3) {
    out.push(FALLBACK_HERO_ORDER[out.length]!);
  }
  return [out[0], out[1], out[2]];
}

export function formatKofRelayBanner(
  team: 'red' | 'blue',
  slotIdx: KofSlotIndex,
  hero: HeroId,
): string {
  const side = team === 'red' ? '我方' : '敌方';
  return `${side}${kofSlotLabel(slotIdx)}【${heroZh(hero)}】披挂登场！`;
}
