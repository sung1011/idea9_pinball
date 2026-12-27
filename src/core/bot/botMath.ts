import { arenaCenter, arenaHeight, arenaWidth } from '../arenaBounds';
import type { BallBody } from '../ballBody';
import type { BombTagBotContext } from '../bombTagShared';
import {
  BOT_INTERVAL_JITTER_SEC,
  BOT_INTERVAL_SEC,
  BOUNTY_STREAK_MIN,
} from '../constants';
import type { RingTiltBotContext } from '../ringTiltShared';
import type { PinballBotContext } from '../royalPinballShared';
import { ULT_ENERGY_MAX } from '../ultEnergy';
import type { ActionSample, SkillSlot } from '../../input/actionTypes';

export type SimpleBotTickContext = {
  potion?: { x: number; y: number } | null;
  potionWarn?: { x: number; y: number; remain: number } | null;
  poloBall?: { inPlay: boolean; x: number; y: number; vx: number; vy: number } | null;
  fireRing?: { cx: number; cy: number; radius: number; active: boolean } | null;
  altar?: {
    x: number;
    y: number;
    radius: number;
    bellRadius: number;
    pushing: 'red' | 'blue' | 'none';
    contested: boolean;
  } | null;
  brawlOrbs?: readonly { x: number; y: number; kind: 'mega' | 'spark' }[];
  brawlPits?: readonly { x: number; y: number; radius: number; side: 'north' | 'south' }[];
  royale?: {
    stage: 'loot' | 'shrink' | 'showdown';
    crates: readonly { x: number; y: number; kind: 'wood' | 'iron' | 'airdrop' }[];
    orbs: readonly { x: number; y: number; tier: 'wood' | 'iron' | 'kill' | 'airdrop' }[];
    airdropWarns: readonly { x: number; y: number; remain: number }[];
  } | null;
  rally?: {
    lavaPhase: 'idle' | 'warn' | 'burst';
    riders: readonly { ballId: number; nextCpIndex: number; finished: boolean }[];
  } | null;
  bombTag?: BombTagBotContext | null;
  ringTilt?: RingTiltBotContext | null;
  royalPinball?: PinballBotContext | null;
};

export function normVec(x: number, y: number, fbX: number, fbY: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  if (len > 1e-5) {
    return { x: x / len, y: y / len };
  }
  return { x: fbX, y: fbY };
}

export function nextWait(random: () => number, scale = 1): number {
  return (BOT_INTERVAL_SEC + random() * BOT_INTERVAL_JITTER_SEC) * scale;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function nearestAlly(bot: BallBody, roster: readonly BallBody[]): BallBody | null {
  let best: BallBody | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const other of roster) {
    if (!other.inPlay || other.id === bot.id || other.team !== bot.team) {
      continue;
    }
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < bestD) {
      bestD = d;
      best = other;
    }
  }
  return best;
}

/** 战术优先选敌：综合距离 + 残血斩杀倾向 + 连杀金冠/高赏金星加权 */
export function pickPriorityEnemy(
  bot: BallBody,
  roster: readonly BallBody[],
  focusLowHp = true,
  focusBounty = true,
): BallBody | null {
  let best: BallBody | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const other of roster) {
    if (!other.inPlay || other.id === bot.id || other.team === bot.team) {
      continue;
    }
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    const hpRatio = other.maxHp > 0 ? other.hp / other.maxHp : 1;
    const executeBonus = focusLowHp ? (hpRatio < 0.35 ? 3.2 : hpRatio < 0.6 ? 1.4 : 0) : 0;
    const streakBonus = other.killStreak >= BOUNTY_STREAK_MIN ? 2.6 : 0;
    const starBonus = other.bountyStars > 2 ? (other.bountyStars - 2) * 1.45 : 0;
    const goldBonus = other.bountyGold > 100 ? Math.min(5.2, (other.bountyGold - 100) / 26) : 0;
    const bountyBias = focusBounty ? Math.max(streakBonus, starBonus, goldBonus) : 0;
    const score = d - executeBonus - bountyBias;
    if (score < bestScore) {
      bestScore = score;
      best = other;
    }
  }
  return best;
}

/** 计算远程/指向技能的速度提前量落点，夹紧在场地安全范围内 */
export function leadTargetPos(
  bot: Pick<BallBody, 'x' | 'y'>,
  enemy: Pick<BallBody, 'x' | 'y' | 'vx' | 'vy'>,
): { x: number; y: number } {
  const dist = Math.hypot(enemy.x - bot.x, enemy.y - bot.y);
  const leadSec = clamp(dist / 13.5, 0, 0.34);
  return {
    x: clamp(enemy.x + enemy.vx * leadSec, 1.5, arenaWidth() - 1.5),
    y: clamp(enemy.y + enemy.vy * leadSec, 1.5, arenaHeight() - 1.5),
  };
}

export function idleSample(
  aimX: number,
  aimY: number,
  pointerX?: number,
  pointerY?: number,
): ActionSample {
  return {
    aimX,
    aimY,
    hasAim: true,
    steerAim: true,
    skillPress: 0,
    confirmRelease: false,
    cancelAim: false,
    pointerX,
    pointerY,
    hasPointer: pointerX !== undefined && pointerY !== undefined,
  };
}

export function castSample(
  slot: SkillSlot,
  aimX: number,
  aimY: number,
  pointerX?: number,
  pointerY?: number,
): ActionSample {
  return {
    aimX,
    aimY,
    hasAim: true,
    steerAim: true,
    skillPress: slot,
    confirmRelease: true,
    cancelAim: false,
    pointerX,
    pointerY,
    hasPointer: pointerX !== undefined && pointerY !== undefined,
  };
}

export function pickApproachAim(
  bot: BallBody,
  enemy: BallBody | null,
  seekMid: boolean,
  midOverride?: { x: number; y: number } | null,
): { x: number; y: number; enemyD: number; midD: number } {
  const mid = midOverride ?? arenaCenter();
  const toMidX = mid.x - bot.x;
  const toMidY = mid.y - bot.y;
  const midD = Math.hypot(toMidX, toMidY);
  const enemyD = enemy ? Math.hypot(enemy.x - bot.x, enemy.y - bot.y) : Number.POSITIVE_INFINITY;
  let aimX = toMidX;
  let aimY = toMidY;
  if (!seekMid && enemy) {
    aimX = enemy.x - bot.x;
    aimY = enemy.y - bot.y;
  } else if (enemy && (enemyD < midD || midD < 1.2)) {
    aimX = enemy.x - bot.x;
    aimY = enemy.y - bot.y;
  }
  return { x: aimX, y: aimY, enemyD, midD };
}

export function nearWall(bot: BallBody): boolean {
  return bot.x < 2.2 || bot.x > arenaWidth() - 2.2 || bot.y < 2.2 || bot.y > arenaHeight() - 2.2;
}

export function ultReady(bot: BallBody): boolean {
  return bot.ultEnergy + 1e-6 >= ULT_ENERGY_MAX;
}

export function distToNearestWall(ball: Pick<BallBody, 'x' | 'y'>): number {
  const w = arenaWidth();
  const h = arenaHeight();
  return Math.min(ball.x, w - ball.x, ball.y, h - ball.y);
}

export function nearestWallDir(bot: BallBody): { x: number; y: number } {
  const w = arenaWidth();
  const h = arenaHeight();
  const dists = [
    { d: bot.x, x: -1, y: 0 },
    { d: w - bot.x, x: 1, y: 0 },
    { d: bot.y, x: 0, y: -1 },
    { d: h - bot.y, x: 0, y: 1 },
  ];
  dists.sort((a, b) => a.d - b.d);
  return { x: dists[0]!.x, y: dists[0]!.y };
}
