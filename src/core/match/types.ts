import type { BallBody, TeamId } from '../ballBody';
import type { HeroId } from '../../heroes/heroIds';
import { ASSIST_WINDOW_SEC, CONTROL_POINT } from '../constants';
import type { MatchModeId } from '../matchMode';
import type { BombTagSnapshot } from '../bombTagShared';
import type { RoyaleFieldSnapshot } from '../ironRoyaleShared';
import type { RallyFieldSnapshot } from '../ironRallyShared';
import type { PinballSnapshot } from '../royalPinballShared';
import type { RingTiltSnapshot } from '../ringTiltShared';
import type { KofDuelSnapshot } from '../kofDuel';
import type { ArenaBrawlRookieTier, ArenaBrawlSnapshot } from '../arenaBrawl';
import type { PveSnapshot, PveUnitRole } from '../pveTypes';
import type { PoloBallSnapshot, PoloGoalBurst } from '../poloBall';
import type { PotionPickup, PotionWarning } from '../potionField';
import type { RiftSnapshot } from '../riftHazard';
import type { StallFence } from '../stallFences';

export const FOUR_TEAMS_SCORE_LIMIT = 12;
export const FOUR_TEAMS_PLAY_SEC = 150;
export const FIRE_RING_START_SEC = 24;
export const FIRE_RING_END_SEC = 132;
export const FIRE_RING_MAX_RADIUS = 46;
export const FIRE_RING_MIN_RADIUS = 15.5;
export const FIRE_RING_TICK_SEC = 0.5;
export const FIRE_RING_TICK_DAMAGE = 7;

/**
 * 八骑赏金（大地图 8 骑各自为战 · 单轨实时头顶赏金 + 正和改良 Elo 算法）：
 * - 每骑开局初始头顶赏金 100（所见即所得，头顶赏金数 = 实时总赏金）；
 * - 击破按双方当前头顶赏金分差走 Elo 期望公式：保底 15 + round(40 × (1 - E_killer))，死者折算 55% 掉落（保底 60）；
 * - 4s 内非尾刀参与者获 +10 协猎助攻赏金，拾取黄金圣物 +25 赏金，击破附带即时回血与必杀充能；
 * - 率先达到 300 赏金立即夺魁结算，或 135s 时间到按实时赏金排定 1~8 名。
 */
export const BOUNTY8_INIT_GOLD = 100;
export const BOUNTY8_MIN_GOLD = 60;
export const BOUNTY8_SCORE_LIMIT = 300;
export const BOUNTY8_PLAY_SEC = 135;
export const BOUNTY8_ELO_SCALE = 120;
export const BOUNTY8_ELO_K = 40;
export const BOUNTY8_BASE_KILL_GOLD = 15;
export const BOUNTY8_LOSS_RATIO = 0.55;
export const BOUNTY8_ASSIST_GOLD = 10;
export const BOUNTY8_RELIC_POINTS = 25;
export const BOUNTY8_KILL_HEAL = 22;
export const BOUNTY8_KILL_ULT = 20;
export const BOUNTY8_KILL_SPEED_SEC = 1.2;
export const BOUNTY8_SHUTDOWN_HEAL = 38;
export const BOUNTY8_SHUTDOWN_ULT = 40;
export const BOUNTY8_SHUTDOWN_SPEED_SEC = 2.2;
export const BOUNTY8_BASE_STARS = 2;
export const BOUNTY8_MAX_STARS = 7;

export function bountyTierStarsForGold(gold: number): number {
  if (gold >= 210) {
    return 5;
  }
  if (gold >= 150) {
    return 4;
  }
  if (gold >= 120) {
    return 3;
  }
  return 2;
}

export type EloBountyExchange = {
  expected: number;
  killerGain: number;
  victimLoss: number;
};

/** 正和改良 Elo 赏金结算：保底击杀奖 + 按双方头顶赏金差浮动的悬赏，死者按 55% 折算掉落且不低于保底线 60。 */
export function computeEloBountyExchange(killerGold: number, victimGold: number): EloBountyExchange {
  const kGold = Math.max(BOUNTY8_MIN_GOLD, killerGold);
  const vGold = Math.max(BOUNTY8_MIN_GOLD, victimGold);
  const expected = 1 / (1 + Math.pow(10, (vGold - kGold) / BOUNTY8_ELO_SCALE));
  const eloBonus = BOUNTY8_ELO_K * (1 - expected);
  const killerGain = Math.max(
    BOUNTY8_BASE_KILL_GOLD,
    BOUNTY8_BASE_KILL_GOLD + Math.round(eloBonus),
  );
  const rawLoss = Math.round(BOUNTY8_LOSS_RATIO * eloBonus);
  const maxDrop = Math.max(0, Math.round(vGold) - BOUNTY8_MIN_GOLD);
  const victimLoss = Math.max(0, Math.min(maxDrop, rawLoss));
  return { expected, killerGain, victimLoss };
}

export type MatchPhase = 'countdown' | 'playing' | 'overtime' | 'result';
export type MidpointHold = 'red' | 'blue' | 'none';
export type MatchWinner = TeamId | null;

export type StandingEntry = {
  team: TeamId;
  label: string;
  score: number;
  kills: number;
  bountyGold?: number;
  bountyStars?: number;
  eliminated?: boolean;
  perkCount?: number;
  rallyLap?: number;
  rallyFinished?: boolean;
  rallyFinishSec?: number;
  bombPasses?: number;
  isPlayerTeam: boolean;
  rank: number;
};

export type FireRingSnapshot = {
  cx: number;
  cy: number;
  radius: number;
  maxRadius: number;
  nextRadius?: number;
  active: boolean;
};

export type MatchConfig = {
  countdownSec?: number;
  playSec?: number;
  overtimeSec?: number;
  scoreLimit?: number;
  clockScale?: number;
  mode?: MatchModeId;
  random?: () => number;
  /** 可选确定性随机种子：提供时整局随机器可完全复现 */
  seed?: number;
  practice?: boolean;
  arenaBrawlRookieTier?: ArenaBrawlRookieTier;
  kofRedLineup?: readonly [HeroId, HeroId, HeroId];
  kofBlueLineup?: readonly [HeroId, HeroId, HeroId];
};

export type MatchEvent = {
  kind: 'knockout' | 'assist' | 'midpoint' | 'phase' | 'score' | 'potion' | 'goal';
  text: string;
  team?: TeamId;
  points?: number;
};

export type KnockoutNotice = {
  victimId: number;
  victimLabel: string;
  victimTeam?: TeamId;
  victimPveRole?: PveUnitRole;
  x: number;
  y: number;
  sourceId: number;
  sourceLabel: string;
  sourceTeam?: TeamId;
  bountyShutdown: boolean;
  killerStreak: number;
  bountyGain?: number;
  pitKill?: boolean;
};

export type BountyFloatNotice = {
  x: number;
  y: number;
  text: string;
  color: number;
  scaleMul?: number;
};

export type AltarSnapshot = {
  x: number;
  y: number;
  radius: number;
  bellRadius: number;
  minX: number;
  maxX: number;
  /** 推进归一化进度（-1 蓝方推抵左端终线 .. 0 中央起始点 .. +1 红方推抵右端终线） */
  progress: number;
  pushing: MidpointHold;
  contested: boolean;
  bellPulseRemain: number;
  bellPulseTeam: MidpointHold;
};

export type MatchSnapshot = {
  phase: MatchPhase;
  timeLeft: number;
  suddenDeath: boolean;
  mode: MatchModeId;
  redScore: number;
  blueScore: number;
  redKills: number;
  blueKills: number;
  redGoals?: number;
  blueGoals?: number;
  redBreakScore: number;
  blueBreakScore: number;
  redHoldScore: number;
  blueHoldScore: number;
  elapsedSec: number;
  finishReason: string;
  midpoint: MidpointHold;
  midpointAfterglow?: boolean;
  altar?: AltarSnapshot | null;
  matchPoint?: boolean;
  winner: MatchWinner;
  events: MatchEvent[];
  respawns: Record<number, number>;
  stallsOn: boolean;
  stalls: StallFence[];
  openingChargeRemain: number;
  skillsLocked: boolean;
  potion: PotionPickup | null;
  potionWarn?: PotionWarning | null;
  poloBall?: PoloBallSnapshot | null;
  poloBurst?: PoloGoalBurst | null;
  arenaBrawl?: ArenaBrawlSnapshot | null;
  kofDuel?: KofDuelSnapshot | null;
  ironRoyale?: RoyaleFieldSnapshot | null;
  ironRally?: RallyFieldSnapshot | null;
  bombTag?: BombTagSnapshot | null;
  royalPinball?: PinballSnapshot | null;
  ringTilt?: RingTiltSnapshot | null;
  rift: RiftSnapshot | null;
  standings?: readonly StandingEntry[];
  fireRing?: FireRingSnapshot | null;
  pve?: PveSnapshot | null;
  playerRank?: number;
  matchId: string;
  practice: boolean;
};

export type DamageMark = {
  victimId: number;
  sourceId: number;
  at: number;
};

export function inControlPoint(ball: BallBody, cx = CONTROL_POINT.x, cy = CONTROL_POINT.y): boolean {
  const dx = ball.x - cx;
  const dy = ball.y - cy;
  return Math.hypot(dx, dy) <= CONTROL_POINT.radius;
}

export function countTeamInPoint(
  balls: readonly BallBody[],
  team: TeamId,
  cx = CONTROL_POINT.x,
  cy = CONTROL_POINT.y,
): number {
  let n = 0;
  for (const ball of balls) {
    if (ball.inPlay && ball.team === team && inControlPoint(ball, cx, cy)) {
      n += 1;
    }
  }
  return n;
}

export function midpointHold(redCount: number, blueCount: number): MidpointHold {
  if (redCount > blueCount) {
    return 'red';
  }
  if (blueCount > redCount) {
    return 'blue';
  }
  return 'none';
}

export function findAssistSource(
  marks: readonly DamageMark[],
  victimId: number,
  killerId: number,
  killerTeam: TeamId,
  now: number,
  balls: readonly BallBody[],
  windowSec = ASSIST_WINDOW_SEC,
): BallBody | null {
  let best: DamageMark | null = null;
  for (const mark of marks) {
    if (mark.victimId !== victimId || mark.sourceId === killerId) {
      continue;
    }
    if (now - mark.at > windowSec || now - mark.at < 0) {
      continue;
    }
    const source = balls.find((ball) => ball.id === mark.sourceId);
    if (!source || source.team !== killerTeam) {
      continue;
    }
    if (!best || mark.at > best.at) {
      best = mark;
    }
  }
  return best ? (balls.find((ball) => ball.id === best.sourceId) ?? null) : null;
}

/** 八骑赏金独狼混战协猎助攻：4s 内曾伤害过目标的最近一名第三方骑手可分得协猎赏金。 */
export function findBountyCoHunter(
  marks: readonly DamageMark[],
  victimId: number,
  killerId: number,
  now: number,
  balls: readonly BallBody[],
  windowSec = ASSIST_WINDOW_SEC,
): BallBody | null {
  let best: DamageMark | null = null;
  for (const mark of marks) {
    if (mark.victimId !== victimId || mark.sourceId === killerId || mark.sourceId === victimId) {
      continue;
    }
    if (now - mark.at > windowSec || now - mark.at < 0) {
      continue;
    }
    const source = balls.find((ball) => ball.id === mark.sourceId);
    if (!source) {
      continue;
    }
    if (!best || mark.at > best.at) {
      best = mark;
    }
  }
  return best ? (balls.find((ball) => ball.id === best.sourceId) ?? null) : null;
}

