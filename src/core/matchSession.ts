import {
  arenaCenter,
  LARGE_MAP_HEIGHT,
  LARGE_MAP_WIDTH,
  setLargeArenaEnabled,
} from './arenaBounds';
import {
  applyHeroArchetype,
  clearKitAuras,
  clearPotionBuffs,
  createBallBody,
  grantInvincible,
  type BallBody,
  type TeamId,
} from './ballBody';
import { breakHookBrakeConvoyFor } from './hookBrakeConvoy';
import { applyHpLoss } from './hpLoss';
import { ALL_TEAM_IDS, BOUNTY8_TEAM_IDS, FOUR_TEAM_IDS, TEAM_META } from './teamMeta';
import { clearUltEnergy, ULT_ENERGY_MAX } from './ultEnergy';
import { HERO_IDS, heroZh, pickRandomHero, type HeroId } from '../heroes/heroIds';
import type { CollisionHit } from './collisionDamage';
import {
  ALTAR_BELL_RADIUS,
  ALTAR_BELL_RAM_ICD,
  ALTAR_BELL_RAM_SHIFT,
  ALTAR_MAX_X,
  ALTAR_MIN_X,
  ALTAR_PUSH_SPEED_DUO,
  ALTAR_PUSH_SPEED_SOLO,
  ALTAR_RAIL_HALF_SPAN,
  ASSIST_SCORE,
  ASSIST_WINDOW_SEC,
  BALL_RADIUS,
  BLUE_SPAWNS,
  BOUNTY_SHUTDOWN_SPEED_SEC,
  BOUNTY_SHUTDOWN_ULT,
  BOUNTY_STREAK_MIN,
  CONTROL_AFTERGLOW_SEC,
  CONTROL_POINT,
  DEBUG_CLOCK_SCALE,
  EIGHT_KILL_LIMIT,
  EIGHT_KILL_MATCH_POINT,
  EIGHT_KILL_RIFT_ENABLED,
  facingTowardControl,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_HP,
  MATCH_COUNTDOWN_SEC,
  MATCH_OVERTIME_SEC,
  MATCH_PLAY_SEC,
  MATCH_SCORE_LIMIT,
  OPENING_CHARGE_SEC,
  POLO_GOAL_LIMIT,
  POLO_MATCH_POINT,
  POLO_PLAY_SEC,
  POTION_SPEED_CAP,
  RED_SPAWNS,
  RESPAWN_SEC,
  SPAWN_INVINCIBLE_SEC,
  SPEED_CAP,
} from './constants';
import {
  DEFAULT_MATCH_MODE,
  hasModeSkillHook,
  isArenaBrawlMode,
  isBombTagMode,
  isBounty8Mode,
  isControlPointMode,
  isEightKill,
  isFourTeamsMode,
  isIronRallyMode,
  isIronRoyaleMode,
  isKofDuelMode,
  isLargeMapMode,
  isPveMode,
  isRingTiltMode,
  isRoyalPinballMode,
  isRoyalPoloMode,
  type MatchModeId,
  type PveMatchModeId,
} from './matchMode';
import { createBombTagController } from './bombTag';
import {
  BOMB_TAG_PLAY_SEC,
  BOMB_TAG_SPAWN_RING,
  type BombTagBotContext,
  type BombTagController,
  type BombTagSnapshot,
  type BombTagSoundEvent,
} from './bombTagShared';
import {
  ROYALE_PLAY_MAX_SEC,
  type IronRoyaleController,
  type RoyaleFieldSnapshot,
} from './ironRoyaleShared';
import {
  RALLY_PLAY_SEC,
  RALLY_START_GRID,
  type IronRallyController,
  type RallyFieldSnapshot,
  type RallyGhostPoint,
  type RallySoundEvent,
} from './ironRallyShared';
import {
  getRegisteredIronRallyModule,
  getRegisteredIronRoyaleModule,
  getRegisteredPveModeModule,
  getRegisteredRingTiltModule,
  getRegisteredRoyalPinballModule,
} from './modeModuleRegistry';
import { clearNonCombatSkillHandler } from './nonCombatHooks';
import {
  PINBALL_PLAY_SEC,
  PINBALL_SPAWNS,
  PINBALL_TEAM_IDS,
  pinballGradeForScore,
  type PinballBotContext,
  type PinballSnapshot,
  type PinballSoundEvent,
  type RoyalPinballController,
} from './royalPinballShared';
import {
  RING_TILT_PLAY_SEC,
  RING_TILT_SPAWNS,
  RING_TILT_TEAM_IDS,
  type RingTiltBotContext,
  type RingTiltController,
  type RingTiltSnapshot,
  type RingTiltSoundEvent,
} from './ringTiltShared';
import type { PveChapter1Controller } from './pveChapterTypes';
import { setIronRallyTrackEnabled, setPinballTableWallEnabled } from './wallBounce';
import { royalePerkCount, type RoyalePerkDef } from './royalePerks';
import {
  buildOpponentKofLineup,
  formatKofRelayBanner,
  KOF_CHALLENGER_START_ULT,
  KOF_DUEL_MATCH_POINT,
  KOF_DUEL_PLAY_SEC,
  KOF_DUEL_WIN_KILLS,
  KOF_RELAY_DELAY_SEC,
  KOF_VICTOR_HEAL,
  KOF_VICTOR_ULT_BONUS,
  kofSlotLabel,
  normalizeKofLineup,
  type KofDuelSnapshot,
  type KofSlotIndex,
} from './kofDuel';
import {
  ARENA_BRAWL_KILL_LIMIT,
  ARENA_BRAWL_MATCH_POINT,
  ARENA_BRAWL_MEADOW_PLAYER_PIT_WINDOW_SEC,
  ARENA_BRAWL_PIT_PUSH_WINDOW_SEC,
  ARENA_BRAWL_PLAY_SEC,
  ARENA_BRAWL_RESPAWN_MIN_ULT,
  ARENA_BRAWL_RESPAWN_SEC,
  ARENA_BRAWL_ROOKIE_PLAYER_PIT_WINDOW_SEC,
  createArenaBrawlField,
  type ArenaBrawlRookieTier,
  type ArenaBrawlSnapshot,
} from './arenaBrawl';
import type { PveActId, PveSnapshot, PveUnitRole } from './pveTypes';
import type { HealPulse } from './combatFloat';
import { snapChargeFacing } from './openingCharge';
import { createPoloField, type PoloBallSnapshot, type PoloGoalBurst } from './poloBall';
import { createPotionField, POTION_KIND_LABEL, type PotionPickup, type PotionWarning } from './potionField';
import { createRiftHazard, type RiftSnapshot } from './riftHazard';
import { stallsForBalls, type StallFence } from './stallFences';
import { clearHookBleeds } from './hookBleed';

/** 四军争霸（大地图 4 队 2v2v2v2）：先夺 12 分获胜，正赛 150s，带战鼓烈焰缩圈 */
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

type DamageMark = {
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

export type MatchRosterKits = {
  player: HeroId;
  ally: HeroId;
  blue1: HeroId;
  blue2: HeroId;
};

export type MatchRosterKitOpts = Partial<MatchRosterKits>;

/** 红1 用玩家缺省；红2 / 蓝1 / 蓝2 从含镜卫全池均匀随机，允许同局重复。 */
export function pickMatchRosterKits(
  player: HeroId = 'hook',
  random: () => number = Math.random,
): MatchRosterKits {
  return {
    player,
    ally: pickRandomHero(random),
    blue1: pickRandomHero(random),
    blue2: pickRandomHero(random),
  };
}

/** 本机固定 2v2：红1 玩家 + 红2 简 bot vs 蓝1/蓝2 简 bot；未指定的 bot kit 开局随机。 */
export function createMatchRoster(
  kits: MatchRosterKitOpts = {},
  random: () => number = Math.random,
): BallBody[] {
  const resolved: MatchRosterKits = {
    player: kits.player ?? 'hook',
    ally: kits.ally ?? pickRandomHero(random),
    blue1: kits.blue1 ?? pickRandomHero(random),
    blue2: kits.blue2 ?? pickRandomHero(random),
  };
  const reds = RED_SPAWNS.map((spawn, i) =>
    createRosterBall({
      x: spawn.x,
      y: spawn.y,
      facingX: spawn.facingX,
      facingY: spawn.facingY,
      color: i === 0 ? 0xe24a4a : 0xc43d3d,
      label: `红${i + 1}`,
      team: 'red',
      teamSlot: i + 1,
      hero: i === 0 ? resolved.player : resolved.ally,
    }),
  );
  const blues = BLUE_SPAWNS.map((spawn, i) =>
    createRosterBall({
      x: spawn.x,
      y: spawn.y,
      facingX: spawn.facingX,
      facingY: spawn.facingY,
      color: i === 0 ? 0x3d7cf0 : 0x4f9bff,
      label: `蓝${i + 1}`,
      team: 'blue',
      teamSlot: i + 1,
      hero: i === 0 ? resolved.blue1 : resolved.blue2,
    }),
  );
  return [...reds, ...blues];
}

function facingTowardPoint(x: number, y: number, tx: number, ty: number): { x: number; y: number } {
  const dx = tx - x;
  const dy = ty - y;
  const len = Math.hypot(dx, dy);
  return len > 1e-6 ? { x: dx / len, y: dy / len } : { x: 1, y: 0 };
}

/**
 * 按玩法生成出战阵容：
 * - 经典 3 玩法：2v2 共 4 骑；
 * - 四军争霸（fourTeams）：大地图四角 4 队 × 2 骑 = 8 骑（红1 为本机玩家，红2 为友军）；
 * - 八骑赏金（bounty8）：大地图八门环列 8 名独立独狼骑手（红骑为本机玩家，每人初始 2★ 悬赏）。
 */
export function createRosterForMode(
  mode: MatchModeId,
  opts: { player?: HeroId; botHeroes?: readonly HeroId[] } = {},
  random: () => number = Math.random,
): BallBody[] {
  if (isPveMode(mode)) {
    const mod = getRegisteredPveModeModule(mode as PveMatchModeId);
    if (!mod) {
      throw new Error(`PvE 模式模块尚未加载: ${mode}`);
    }
    return mod.createRoster();
  }
  const playerHero = opts.player ?? 'hook';
  const botAt = (idx: number): HeroId => opts.botHeroes?.[idx] ?? pickRandomHero(random);
  if (isKofDuelMode(mode)) {
    const midY = MAP_HEIGHT * 0.5;
    return [
      createRosterBall({
        x: 4.4,
        y: midY,
        facingX: 1,
        facingY: 0,
        color: 0xe24a4a,
        label: '红1',
        team: 'red',
        teamSlot: 1,
        hero: playerHero,
      }),
      createRosterBall({
        x: MAP_WIDTH - 4.4,
        y: midY,
        facingX: -1,
        facingY: 0,
        color: 0x3d7cf0,
        label: '蓝1',
        team: 'blue',
        teamSlot: 1,
        hero: botAt(0),
      }),
    ];
  }
  if (isRoyalPinballMode(mode)) {
    return PINBALL_SPAWNS.map((sp, idx) => {
      const meta = TEAM_META[sp.team];
      return createRosterBall({
        x: sp.x,
        y: sp.y,
        facingX: sp.facingX,
        facingY: sp.facingY,
        color: meta.main,
        label: idx === 0 ? '红1' : `${meta.short}骑`,
        team: sp.team,
        teamSlot: idx + 1,
        hero: idx === 0 ? playerHero : botAt(idx - 1),
      });
    });
  }
  if (isRingTiltMode(mode)) {
    return RING_TILT_SPAWNS.map((sp, idx) => {
      const meta = TEAM_META[sp.team];
      return createRosterBall({
        x: sp.x,
        y: sp.y,
        facingX: sp.facingX,
        facingY: sp.facingY,
        color: meta.main,
        label: idx === 0 ? '红1' : `${meta.short}骑`,
        team: sp.team,
        teamSlot: idx + 1,
        hero: idx === 0 ? playerHero : botAt(idx - 1),
      });
    });
  }
  if (isBombTagMode(mode)) {
    return BOUNTY8_TEAM_IDS.map((team, idx) => {
      const sp = BOMB_TAG_SPAWN_RING[idx] ?? BOMB_TAG_SPAWN_RING[0]!;
      const meta = TEAM_META[team];
      return createRosterBall({
        x: sp.x,
        y: sp.y,
        facingX: sp.facingX,
        facingY: sp.facingY,
        color: meta.main,
        label: `${meta.short}骑`,
        team,
        teamSlot: idx + 1,
        hero: idx === 0 ? playerHero : botAt(idx - 1),
        bountyGold: 0,
        bountyRank: 0,
        bountyStars: 0,
      });
    });
  }
  if (!isLargeMapMode(mode)) {
    return createMatchRoster(
      {
        player: playerHero,
        ally: botAt(0),
        blue1: botAt(1),
        blue2: botAt(2),
      },
      random,
    );
  }

  const cx = LARGE_MAP_WIDTH * 0.5;
  const cy = LARGE_MAP_HEIGHT * 0.5;

  if (isFourTeamsMode(mode)) {
    const cornerSpawns: Record<'red' | 'blue' | 'gold' | 'jade', readonly [{ x: number; y: number }, { x: number; y: number }]> = {
      red: [
        { x: 7.5, y: 8.5 },
        { x: 11.4, y: 12.6 },
      ],
      gold: [
        { x: LARGE_MAP_WIDTH - 7.5, y: 8.5 },
        { x: LARGE_MAP_WIDTH - 11.4, y: 12.6 },
      ],
      jade: [
        { x: 7.5, y: LARGE_MAP_HEIGHT - 8.5 },
        { x: 11.4, y: LARGE_MAP_HEIGHT - 12.6 },
      ],
      blue: [
        { x: LARGE_MAP_WIDTH - 7.5, y: LARGE_MAP_HEIGHT - 8.5 },
        { x: LARGE_MAP_WIDTH - 11.4, y: LARGE_MAP_HEIGHT - 12.6 },
      ],
    };
    const out: BallBody[] = [];
    let botIdx = 0;
    for (const team of FOUR_TEAM_IDS as readonly ('red' | 'blue' | 'gold' | 'jade')[]) {
      const meta = TEAM_META[team];
      const pair = cornerSpawns[team];
      for (let slot = 0; slot < 2; slot += 1) {
        const sp = pair[slot];
        const face = facingTowardPoint(sp.x, sp.y, cx, cy);
        const isSelf = team === 'red' && slot === 0;
        out.push(
          createRosterBall({
            x: sp.x,
            y: sp.y,
            facingX: face.x,
            facingY: face.y,
            color: meta.main,
            label: `${meta.short}${slot + 1}`,
            team,
            teamSlot: slot + 1,
            hero: isSelf ? playerHero : botAt(botIdx++),
            bountyGold: 0,
            bountyRank: 0,
            bountyStars: 0,
          }),
        );
      }
    }
    return out;
  }

  // 铁蹄狂飙（ironRally）：8 骑按 2×4 错位发车格排布于南直道，齐朝正东，玩家默认第 5 位（下标 4）开局超车拼枪
  if (isIronRallyMode(mode)) {
    const slotOrder = [4, 0, 1, 2, 3, 5, 6, 7];
    return BOUNTY8_TEAM_IDS.map((team, idx) => {
      const grid = RALLY_START_GRID[slotOrder[idx] ?? idx] ?? RALLY_START_GRID[0]!;
      const meta = TEAM_META[team];
      return createRosterBall({
        x: grid.x,
        y: grid.y,
        facingX: 1,
        facingY: 0,
        color: meta.main,
        label: `${meta.short}骑`,
        team,
        teamSlot: idx + 1,
        hero: idx === 0 ? playerHero : botAt(idx - 1),
        bountyGold: 0,
        bountyRank: 0,
        bountyStars: 0,
      });
    });
  }

  // 八骑赏金（bounty8）与铁骑吃鸡（ironRoyale）：8 骑沿大地图椭圆八门环列，齐朝皇庭中心
  const isBounty = isBounty8Mode(mode);
  const rx = 33.5;
  const ry = 17.2;
  return BOUNTY8_TEAM_IDS.map((team, idx) => {
    const ang = Math.PI + idx * (Math.PI / 4);
    const sx = cx + Math.cos(ang) * rx;
    const sy = cy + Math.sin(ang) * ry;
    const face = facingTowardPoint(sx, sy, cx, cy);
    const meta = TEAM_META[team];
    return createRosterBall({
      x: sx,
      y: sy,
      facingX: face.x,
      facingY: face.y,
      color: meta.main,
      label: `${meta.short}骑`,
      team,
      teamSlot: idx + 1,
      hero: idx === 0 ? playerHero : botAt(idx - 1),
      bountyGold: isBounty ? BOUNTY8_INIT_GOLD : 0,
      bountyRank: isBounty ? idx + 1 : 0,
      bountyStars: isBounty ? BOUNTY8_BASE_STARS : 0,
    });
  });
}

function createRosterBall(init: {
  x: number;
  y: number;
  facingX: number;
  facingY: number;
  color: number;
  label: string;
  team: TeamId;
  teamSlot: number;
  hero?: HeroId;
  bountyGold?: number;
  bountyRank?: number;
  bountyStars?: number;
}): BallBody {
  const ball = createBallBody({
    x: init.x,
    y: init.y,
    facingX: init.facingX,
    facingY: init.facingY,
    color: init.color,
    label: init.label,
    team: init.team,
    teamSlot: init.teamSlot,
    spawnX: init.x,
    spawnY: init.y,
    hero: init.hero,
    bountyGold: init.bountyGold,
    bountyRank: init.bountyRank,
    bountyStars: init.bountyStars,
  });
  applyHeroArchetype(ball, ball.hero, { resetHp: true });
  return ball;
}

let nextMatchSeq = 1;

function allocMatchId(): string {
  const id = `m${nextMatchSeq}`;
  nextMatchSeq += 1;
  return id;
}

function resetBall(ball: BallBody, openingInvincible: number, roster: readonly BallBody[], mode: MatchModeId): void {
  breakHookBrakeConvoyFor(ball, roster);
  if (ball.royalePerks) {
    ball.royalePerks = undefined;
    ball.radius = BALL_RADIUS;
    ball.maxHp = MAX_HP;
  }
  ball.rallyBuff = undefined;
  ball.bombTag = undefined;
  ball.nonCombatNoDamage = undefined;
  ball.pinballBuff = undefined;
  ball.ringTiltBuff = undefined;
  ball.x = ball.spawnX;
  ball.y = ball.spawnY;
  ball.vx = 0;
  ball.vy = 0;
  ball.hp = ball.maxHp;
  ball.inPlay = true;
  ball.activeRamRemain = 0;
  ball.spearCdRemain = 0;
  ball.fineTuneRemain = 0;
  ball.invincibleRemain = openingInvincible;
  ball.stunRemain = 0;
  ball.lastHardCcAt = -1e9;
  ball.frictionMul = 1;
  ball.allowOverCap = false;
  ball.suppressCombat = false;
  ball.hasAim = false;
  ball.killStreak = 0;
  ball.bountyGold = isBounty8Mode(mode) ? BOUNTY8_INIT_GOLD : 0;
  ball.bountyRank = isBounty8Mode(mode) ? ball.teamSlot : 0;
  ball.bountyStars = isBounty8Mode(mode) ? BOUNTY8_BASE_STARS : 0;
  clearKitAuras(ball);
  clearPotionBuffs(ball);
  clearUltEnergy(ball);
  if (ball.gearMods && ball.gearMods.startUlt > 0) {
    ball.ultEnergy = Math.max(ball.ultEnergy, ball.gearMods.startUlt);
  }
  if (isIronRallyMode(mode)) {
    ball.facingX = 1;
    ball.facingY = 0;
    ball.aimX = 1;
    ball.aimY = 0;
  } else if (isLargeMapMode(mode)) {
    const c = arenaCenter();
    const face = facingTowardPoint(ball.x, ball.y, c.x, c.y);
    ball.facingX = face.x;
    ball.facingY = face.y;
    ball.aimX = face.x;
    ball.aimY = face.y;
  } else {
    const face = facingTowardControl(ball.x, ball.y);
    ball.facingX = face.facingX;
    ball.facingY = face.facingY;
    ball.aimX = face.facingX;
    ball.aimY = face.facingY;
  }
}

export function createMatchSession(balls: BallBody[], config: MatchConfig = {}) {
  const countdownSec = config.countdownSec ?? MATCH_COUNTDOWN_SEC;
  const overtimeSec = config.overtimeSec ?? MATCH_OVERTIME_SEC;
  const scoreLimit = config.scoreLimit ?? MATCH_SCORE_LIMIT;
  const clockScale = config.clockScale ?? DEBUG_CLOCK_SCALE;
  let mode: MatchModeId = config.mode ?? DEFAULT_MATCH_MODE;
  const pveTimeLimitOf = (): number => {
    const mod = isPveMode(mode) ? getRegisteredPveModeModule(mode as PveMatchModeId) : undefined;
    if (mod) {
      return mod.timeLimitSec;
    }
    return mode === 'pveTutorial' ? 999 : 300;
  };
  const playSecOf = (): number => {
    if (config.playSec !== undefined) {
      return config.playSec;
    }
    if (isPveMode(mode)) {
      return pveTimeLimitOf();
    }
    if (isArenaBrawlMode(mode)) {
      return ARENA_BRAWL_PLAY_SEC;
    }
    if (isKofDuelMode(mode)) {
      return KOF_DUEL_PLAY_SEC;
    }
    if (isRoyalPoloMode(mode)) {
      return POLO_PLAY_SEC;
    }
    if (isFourTeamsMode(mode)) {
      return FOUR_TEAMS_PLAY_SEC;
    }
    if (isBounty8Mode(mode)) {
      return BOUNTY8_PLAY_SEC;
    }
    if (isIronRoyaleMode(mode)) {
      return ROYALE_PLAY_MAX_SEC;
    }
    if (isIronRallyMode(mode)) {
      return RALLY_PLAY_SEC;
    }
    if (isBombTagMode(mode)) {
      return BOMB_TAG_PLAY_SEC;
    }
    if (isRoyalPinballMode(mode)) {
      return PINBALL_PLAY_SEC;
    }
    if (isRingTiltMode(mode)) {
      return RING_TILT_PLAY_SEC;
    }
    return MATCH_PLAY_SEC;
  };
  const multiScoreLimitOf = (): number => {
    if (config.scoreLimit !== undefined) {
      return config.scoreLimit;
    }
    return isFourTeamsMode(mode) ? FOUR_TEAMS_SCORE_LIMIT : BOUNTY8_SCORE_LIMIT;
  };
  let practice = !!config.practice;
  let brawlRookieTier: ArenaBrawlRookieTier = config.arenaBrawlRookieTier ?? 'standard';
  let matchId = allocMatchId();
  const rng = config.random ?? Math.random;
  const potions = createPotionField(rng);
  const rift = createRiftHazard(rng);
  const polo = createPoloField();
  const brawl = createArenaBrawlField(rng);
  let royaleCtrl: IronRoyaleController | null = null;
  let rallyCtrl: IronRallyController | null = null;
  let bombTagCtrl: BombTagController | null = null;
  let pinballCtrl: RoyalPinballController | null = null;
  let ringTiltCtrl: RingTiltController | null = null;
  const bombTagSounds: BombTagSoundEvent[] = [];
  let pendingRallyBestGhost: readonly RallyGhostPoint[] | null = null;
  let pendingPinballBestGhost: readonly RallyGhostPoint[] | null = null;
  let pendingPinballSeedKey: string | undefined;
  const getBombTag = (): BombTagController => {
    if (!bombTagCtrl) {
      bombTagCtrl = createBombTagController(rng);
    }
    return bombTagCtrl;
  };
  const getPinball = (): RoyalPinballController => {
    if (!pinballCtrl) {
      const mod = getRegisteredRoyalPinballModule();
      if (!mod) {
        throw new Error('圣殿弹珠台模块尚未加载');
      }
      pinballCtrl = mod.createController(rng);
      if (pendingPinballBestGhost) {
        pinballCtrl.setBestGhost(pendingPinballBestGhost);
      }
    }
    return pinballCtrl;
  };
  const getRingTilt = (): RingTiltController => {
    if (!ringTiltCtrl) {
      const mod = getRegisteredRingTiltModule();
      if (!mod) {
        throw new Error('疾驰挑金环模块尚未加载');
      }
      ringTiltCtrl = mod.createController(rng);
    }
    return ringTiltCtrl;
  };
  const getRoyale = (): IronRoyaleController => {
    if (!royaleCtrl) {
      const mod = getRegisteredIronRoyaleModule();
      if (!mod) {
        throw new Error('铁骑吃鸡模块尚未加载');
      }
      royaleCtrl = mod.createController(rng);
    }
    return royaleCtrl;
  };
  const getRally = (): IronRallyController => {
    if (!rallyCtrl) {
      const mod = getRegisteredIronRallyModule();
      if (!mod) {
        throw new Error('铁蹄狂飙模块尚未加载');
      }
      rallyCtrl = mod.createController();
      if (pendingRallyBestGhost !== null) {
        rallyCtrl.setBestGhost(pendingRallyBestGhost);
      }
    }
    return rallyCtrl;
  };
  const pitExecutions = new Set<number>();
  const pveControllers = new Map<PveMatchModeId, PveChapter1Controller>();
  const activePve = (): PveChapter1Controller => {
    const key = (isPveMode(mode) ? mode : 'pveCh1') as PveMatchModeId;
    let ctrl = pveControllers.get(key);
    if (!ctrl) {
      const mod = getRegisteredPveModeModule(key);
      if (!mod) {
        throw new Error(`PvE 模式模块尚未加载: ${key}`);
      }
      ctrl = mod.createController();
      pveControllers.set(key, ctrl);
    }
    return ctrl;
  };

  let hasExplicitKofLineup = Boolean(config.kofRedLineup || config.kofBlueLineup);
  let kofRedLineup: [HeroId, HeroId, HeroId] = normalizeKofLineup(
    config.kofRedLineup,
    HERO_IDS,
    balls.find((b) => b.team === 'red')?.hero ?? 'hook',
  );
  let kofBlueLineup: [HeroId, HeroId, HeroId] = config.kofBlueLineup
    ? [config.kofBlueLineup[0], config.kofBlueLineup[1], config.kofBlueLineup[2]]
    : buildOpponentKofLineup(balls.find((b) => b.team === 'blue')?.hero, rng);
  let kofRedIdx: KofSlotIndex = 0;
  let kofBlueIdx: KofSlotIndex = 0;
  let kofBannerText = '';
  let kofBannerRemain = 0;

  const initCountdown = mode === 'pveTutorial' ? 0 : countdownSec;
  let phase: MatchPhase = initCountdown > 0 ? 'countdown' : 'playing';
  let timeLeft = initCountdown > 0 ? initCountdown : playSecOf();
  let suddenDeath = false;
  let redScore = 0;
  let blueScore = 0;
  let redKills = 0;
  let blueKills = 0;
  let redGoals = 0;
  let blueGoals = 0;
  let redBreakScore = 0;
  let blueBreakScore = 0;
  let redHoldScore = 0;
  let blueHoldScore = 0;
  const teamScores: Record<TeamId, number> = {
    red: 0,
    blue: 0,
    gold: 0,
    jade: 0,
    purple: 0,
    orange: 0,
    cyan: 0,
    silver: 0,
  };
  const teamKills: Record<TeamId, number> = {
    red: 0,
    blue: 0,
    gold: 0,
    jade: 0,
    purple: 0,
    orange: 0,
    cyan: 0,
    silver: 0,
  };
  const origSpawns = new Map<number, { x: number; y: number }>();
  let fireRingAcc = 0;
  let fireRingAnnounced = false;
  let elapsedSec = 0;
  let finishReason = '';
  let hold: MidpointHold = 'none';
  let midpointAfterglow = false;
  let altarX = CONTROL_POINT.x;
  let altarContested = false;
  let bellRamIcd = 0;
  let bellPulseRemain = 0;
  let bellPulseTeam: MidpointHold = 'none';
  let winner: MatchWinner = null;
  let now = 0;
  const respawns: Record<number, number> = {};
  const afterglows: Record<number, number> = {};
  const marks: DamageMark[] = [];
  const recent: MatchEvent[] = [];
  const potionHeals: HealPulse[] = [];
  const extraHits: CollisionHit[] = [];
  const knockouts: KnockoutNotice[] = [];
  const bountyFloats: BountyFloatNotice[] = [];
  let openingStalls: StallFence[] = [];
  let openingChargeRemain = 0;

  const openingInvincible =
    countdownSec > 0 ? countdownSec : SPAWN_INVINCIBLE_SEC;

  const pushEvent = (event: MatchEvent): void => {
    recent.unshift(event);
    if (recent.length > 6) {
      recent.length = 6;
    }
  };

  const addBreakdown = (team: TeamId, points: number, kind: MatchEvent['kind']): void => {
    if (kind === 'knockout' || kind === 'assist') {
      if (team === 'red') {
        redBreakScore += points;
      } else {
        blueBreakScore += points;
      }
      return;
    }
    if (kind === 'midpoint') {
      if (team === 'red') {
        redHoldScore += points;
      } else {
        blueHoldScore += points;
      }
    }
  };

  const setTeamScore = (team: TeamId, nextVal: number): void => {
    const floor = isBounty8Mode(mode) ? BOUNTY8_MIN_GOLD : 0;
    const clamped = Math.max(floor, Math.round(nextVal));
    teamScores[team] = clamped;
    if (team === 'red') {
      redScore = clamped;
    } else if (team === 'blue') {
      blueScore = clamped;
    }
  };

  const addScore = (team: TeamId, points: number, event: MatchEvent): void => {
    if (points === 0) {
      return;
    }
    if (isLargeMapMode(mode)) {
      setTeamScore(team, (teamScores[team] ?? 0) + points);
    } else {
      teamScores[team] = Math.max(0, (teamScores[team] ?? 0) + points);
      if (team === 'red') {
        redScore += points;
      } else if (team === 'blue') {
        blueScore += points;
      }
    }
    addBreakdown(team, points, event.kind);
    pushEvent(event);
  };

  const teamOf = (ball: BallBody | undefined): TeamId | null => ball?.team ?? null;

  const teamHp = (team: TeamId): number => {
    let hp = 0;
    for (const ball of balls) {
      if (ball.team !== team) {
        continue;
      }
      hp += ball.inPlay ? Math.max(0, ball.hp) : 0;
    }
    return hp;
  };

  const activeTeamsInMatch = (): TeamId[] => {
    const seen = new Set<TeamId>();
    const list: TeamId[] = [];
    for (const ball of balls) {
      if (ball.team && !seen.has(ball.team)) {
        seen.add(ball.team);
        list.push(ball.team);
      }
    }
    if (list.length === 0) {
      return isFourTeamsMode(mode)
        ? [...FOUR_TEAM_IDS]
        : isRingTiltMode(mode)
          ? [...RING_TILT_TEAM_IDS]
          : isRoyalPinballMode(mode)
            ? [...PINBALL_TEAM_IDS]
            : isBounty8Mode(mode) || isIronRoyaleMode(mode) || isIronRallyMode(mode) || isBombTagMode(mode)
              ? [...BOUNTY8_TEAM_IDS]
              : ['red', 'blue'];
    }
    return list;
  };

  const computeStandings = (): StandingEntry[] => {
    const teams = activeTeamsInMatch();
    if (isIronRallyMode(mode)) {
      const entries = teams.map((team, idx) => {
        const member = balls.find((b) => b.team === team);
        const st = getRally().riderStatusOf(team);
        return {
          team,
          label: member?.label ?? TEAM_META[team].armyName,
          score: st?.passedSteps ?? 0,
          kills: teamKills[team] ?? st?.kills ?? 0,
          rallyLap: st?.lap ?? 1,
          rallyFinished: st?.finished ?? false,
          rallyFinishSec: st?.finishSec ?? 0,
          isPlayerTeam: team === 'red',
          rank: st?.rank ?? idx + 1,
        };
      });
      entries.sort((a, b) => a.rank - b.rank);
      return entries;
    }
    if (isRoyalPinballMode(mode)) {
      const pbSnap = getPinball().snapshot(elapsedSec, balls);
      return pbSnap.riders.map((st) => ({
        team: st.team,
        label: st.label,
        score: st.score,
        kills: teamKills[st.team] ?? st.kills,
        isPlayerTeam: st.isPlayer,
        rank: st.rank,
      }));
    }
    if (isRingTiltMode(mode)) {
      const rtSnap = getRingTilt().snapshot(balls);
      return rtSnap.riders.map((st) => ({
        team: st.team,
        label: st.label,
        score: st.score,
        kills: teamKills[st.team] ?? st.kills,
        isPlayerTeam: st.isPlayer,
        rank: st.rank,
      }));
    }
    if (isBombTagMode(mode)) {
      const btSnap = getBombTag().snapshot(balls);
      return btSnap.standings.map((st) => ({
        team: st.team,
        label: st.label,
        score: st.passCount,
        kills: 0,
        eliminated: st.eliminated,
        bombPasses: st.passCount,
        isPlayerTeam: st.team === 'red',
        rank: st.rank,
      }));
    }
    if (isIronRoyaleMode(mode)) {
      const entries = teams.map((team) => {
        const member = balls.find((b) => b.team === team);
        const eliminated = getRoyale().isTeamEliminated(team);
        const placement = getRoyale().placementOf(team);
        const kills = teamKills[team] ?? 0;
        const perks = member ? royalePerkCount(member) : 0;
        return {
          team,
          label: member?.label ?? TEAM_META[team].armyName,
          score: kills,
          kills,
          eliminated,
          placement,
          perkCount: perks,
          isPlayerTeam: team === 'red',
          hp: teamHp(team),
        };
      });
      entries.sort((a, b) => {
        if (a.eliminated !== b.eliminated) {
          return a.eliminated ? 1 : -1;
        }
        if (a.eliminated && b.eliminated && a.placement !== b.placement) {
          return a.placement - b.placement;
        }
        if (b.kills !== a.kills) {
          return b.kills - a.kills;
        }
        if (b.perkCount !== a.perkCount) {
          return b.perkCount - a.perkCount;
        }
        if (b.hp !== a.hp) {
          return b.hp - a.hp;
        }
        return a.team === 'red' ? -1 : b.team === 'red' ? 1 : 0;
      });
      return entries.map((item, idx) => ({
        team: item.team,
        label: item.label,
        score: item.score,
        kills: item.kills,
        eliminated: item.eliminated,
        perkCount: item.perkCount,
        isPlayerTeam: item.isPlayerTeam,
        rank: item.eliminated ? item.placement : idx + 1,
      }));
    }
    const entries = teams.map((team) => {
      const member = balls.find((b) => b.team === team);
      const label = isBounty8Mode(mode)
        ? (member?.label ?? TEAM_META[team].armyName)
        : isFourTeamsMode(mode)
          ? TEAM_META[team].armyName
          : `${TEAM_META[team].short}方`;
      const score = teamScores[team] ?? (isBounty8Mode(mode) ? BOUNTY8_INIT_GOLD : 0);
      return {
        team,
        label,
        score,
        kills: teamKills[team] ?? 0,
        bountyGold: isBounty8Mode(mode) ? score : undefined,
        bountyStars: isBounty8Mode(mode) ? bountyTierStarsForGold(score) : undefined,
        isPlayerTeam: team === 'red',
        hp: teamHp(team),
      };
    });
    entries.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      if (b.kills !== a.kills) {
        return b.kills - a.kills;
      }
      if (b.hp !== a.hp) {
        return b.hp - a.hp;
      }
      return a.team === 'red' ? -1 : b.team === 'red' ? 1 : 0;
    });
    return entries.map((item, idx) => ({
      team: item.team,
      label: item.label,
      score: item.score,
      kills: item.kills,
      bountyGold: item.bountyGold,
      bountyStars: item.bountyStars,
      isPlayerTeam: item.isPlayerTeam,
      rank: idx + 1,
    }));
  };

  /** 将八骑赏金的实时单轨赏金与当前名次同步至每位骑手头顶，保证所见即所得。 */
  const syncBountyBalls = (): StandingEntry[] => {
    if (!isBounty8Mode(mode)) {
      for (const ball of balls) {
        ball.bountyGold = 0;
        ball.bountyRank = 0;
        ball.bountyStars = 0;
      }
      return computeStandings();
    }
    const board = computeStandings();
    const rankByTeam = new Map<TeamId, number>();
    for (const entry of board) {
      rankByTeam.set(entry.team, entry.rank);
    }
    for (const ball of balls) {
      if (!ball.team) {
        continue;
      }
      const gold = Math.max(BOUNTY8_MIN_GOLD, Math.round(teamScores[ball.team] ?? BOUNTY8_INIT_GOLD));
      ball.bountyGold = gold;
      ball.bountyRank = rankByTeam.get(ball.team) ?? ball.teamSlot;
      ball.bountyStars = bountyTierStarsForGold(gold);
    }
    return board;
  };

  const computeFireRing = (): FireRingSnapshot | null => {
    if (isIronRoyaleMode(mode)) {
      const rr = getRoyale().computeFireRing(elapsedSec);
      const active = (phase === 'playing' || phase === 'overtime') && rr.active;
      return {
        cx: rr.cx,
        cy: rr.cy,
        radius: rr.radius,
        maxRadius: rr.maxRadius,
        nextRadius: rr.nextRadius,
        active,
      };
    }
    if (!isFourTeamsMode(mode)) {
      return null;
    }
    const cx = LARGE_MAP_WIDTH * 0.5;
    const cy = LARGE_MAP_HEIGHT * 0.5;
    const active = (phase === 'playing' || phase === 'overtime') && elapsedSec >= FIRE_RING_START_SEC;
    if (!active) {
      return { cx, cy, radius: FIRE_RING_MAX_RADIUS, maxRadius: FIRE_RING_MAX_RADIUS, active: false };
    }
    const t = Math.max(0, Math.min(1, (elapsedSec - FIRE_RING_START_SEC) / (FIRE_RING_END_SEC - FIRE_RING_START_SEC)));
    const radius = FIRE_RING_MAX_RADIUS - (FIRE_RING_MAX_RADIUS - FIRE_RING_MIN_RADIUS) * t;
    return { cx, cy, radius, maxRadius: FIRE_RING_MAX_RADIUS, active: true };
  };

  const finish = (team: TeamId, reason: string): void => {
    phase = 'result';
    winner = team;
    finishReason = reason;
    timeLeft = 0;
    suddenDeath = false;
    for (const ball of balls) {
      breakHookBrakeConvoyFor(ball, balls);
      if (ball.inPlay) {
        grantInvincible(ball, 60);
      }
    }
    const who =
      isBounty8Mode(mode) || isIronRoyaleMode(mode) || isIronRallyMode(mode) || isBombTagMode(mode)
        ? `${TEAM_META[team].short}骑夺魁`
        : isFourTeamsMode(mode)
          ? `${TEAM_META[team].armyName}胜`
          : `${team === 'red' ? '红' : '蓝'}方胜`;
    pushEvent({ kind: 'phase', text: `${who} · ${reason}`, team });
  };

  const tryFinishMultiMode = (): boolean => {
    if (!isLargeMapMode(mode)) {
      return false;
    }
    const board = syncBountyBalls();
    if (board.length < 2) {
      return false;
    }
    const top = board[0];
    const second = board[1];
    if (suddenDeath) {
      if (top.score > second.score) {
        finish(top.team, '决胜击破夺魁');
        return true;
      }
      return false;
    }
    const target = multiScoreLimitOf();
    if (top.score >= target && top.score > second.score) {
      finish(top.team, isBounty8Mode(mode) ? `先达${target}赏金` : `先满${target}分`);
      return true;
    }
    return false;
  };

  const altarProgress = (): number =>
    Math.max(-1, Math.min(1, (altarX - CONTROL_POINT.x) / ALTAR_RAIL_HALF_SPAN));

  const syncAltarScores = (): void => {
    const dx = altarX - CONTROL_POINT.x;
    const rawPct = Math.min(100, Math.round(Math.abs(altarProgress()) * 100));
    if (dx > 1e-5) {
      redScore = dx > 0.04 ? Math.max(1, rawPct) : rawPct;
      blueScore = 0;
    } else if (dx < -1e-5) {
      blueScore = dx < -0.04 ? Math.max(1, rawPct) : rawPct;
      redScore = 0;
    } else {
      redScore = 0;
      blueScore = 0;
    }
    teamScores.red = redScore;
    teamScores.blue = blueScore;
    redHoldScore = redScore;
    blueHoldScore = blueScore;
    redBreakScore = 0;
    blueBreakScore = 0;
  };

  const nudgeBallsFromBell = (): void => {
    for (const ball of balls) {
      if (!ball.inPlay || ball.pveRole || ball.airborneRemain > 0) {
        continue;
      }
      const dx = ball.x - altarX;
      const dy = ball.y - CONTROL_POINT.y;
      const dist = Math.hypot(dx, dy);
      const minDist = ball.radius + ALTAR_BELL_RADIUS;
      if (dist < minDist) {
        if (dist > 1e-6) {
          const s = (minDist + 0.02) / dist;
          ball.x = altarX + dx * s;
          ball.y = CONTROL_POINT.y + dy * s;
        } else {
          ball.y = CONTROL_POINT.y + minDist + 0.02;
        }
      }
    }
  };

  const tryFinishByAltar = (): boolean => {
    if (!isControlPointMode(mode) || suddenDeath) {
      return false;
    }
    const targetRatio = Math.max(0.05, Math.min(1, scoreLimit / MATCH_SCORE_LIMIT));
    const prog = altarProgress();
    if (prog >= targetRatio - 1e-6) {
      if (targetRatio >= 1 - 1e-6) {
        altarX = ALTAR_MAX_X;
      }
      syncAltarScores();
      finish('red', '圣坛推抵终线');
      return true;
    }
    if (prog <= -targetRatio + 1e-6) {
      if (targetRatio >= 1 - 1e-6) {
        altarX = ALTAR_MIN_X;
      }
      syncAltarScores();
      finish('blue', '圣坛推抵终线');
      return true;
    }
    return false;
  };

  const tryFinishByScore = (): boolean => {
    if (isLargeMapMode(mode)) {
      return tryFinishMultiMode();
    }
    if (isControlPointMode(mode)) {
      return tryFinishByAltar();
    }
    if (
      isEightKill(mode) ||
      isArenaBrawlMode(mode) ||
      isKofDuelMode(mode) ||
      isRoyalPoloMode(mode) ||
      suddenDeath
    ) {
      return false;
    }
    if (redScore === blueScore) {
      return false;
    }
    if (Math.max(redScore, blueScore) < scoreLimit) {
      return false;
    }
    finish(redScore > blueScore ? 'red' : 'blue', '先到分');
    return true;
  };

  const tryFinishByGoals = (): boolean => {
    if (!isRoyalPoloMode(mode)) {
      return false;
    }
    if (redGoals === blueGoals) {
      return false;
    }
    if (phase === 'overtime') {
      finish(redGoals > blueGoals ? 'red' : 'blue', '黄金入球');
      return true;
    }
    if (phase === 'playing' && Math.max(redGoals, blueGoals) >= POLO_GOAL_LIMIT) {
      finish(redGoals > blueGoals ? 'red' : 'blue', '先入3球');
      return true;
    }
    return false;
  };

  const tryFinishByKills = (): boolean => {
    if ((!isEightKill(mode) && !isArenaBrawlMode(mode) && !isKofDuelMode(mode)) || phase !== 'playing') {
      return false;
    }
    if (redKills === blueKills) {
      return false;
    }
    const limit = isKofDuelMode(mode)
      ? KOF_DUEL_WIN_KILLS
      : isArenaBrawlMode(mode)
        ? ARENA_BRAWL_KILL_LIMIT
        : EIGHT_KILL_LIMIT;
    if (Math.max(redKills, blueKills) < limit) {
      return false;
    }
    finish(
      redKills > blueKills ? 'red' : 'blue',
      isKofDuelMode(mode) ? '连破三骑' : isArenaBrawlMode(mode) ? '先夺6杀' : '先到8杀',
    );
    return true;
  };

  const tryFinishOtKill = (): boolean => {
    if ((!isEightKill(mode) && !isArenaBrawlMode(mode) && !isKofDuelMode(mode)) || phase !== 'overtime') {
      return false;
    }
    if (redKills === blueKills) {
      return false;
    }
    finish(redKills > blueKills ? 'red' : 'blue', '加时超前');
    return true;
  };

  const finishByHp = (): void => {
    if (isLargeMapMode(mode)) {
      const board = computeStandings();
      if (board.length >= 2 && (board[0].score > board[1].score || board[0].kills > board[1].kills || teamHp(board[0].team) > teamHp(board[1].team))) {
        finish(board[0].team, '加时决胜');
        return;
      }
    }
    const redHp = teamHp('red');
    const blueHp = teamHp('blue');
    if (redHp > blueHp) {
      finish('red', '剩余血量');
      return;
    }
    if (blueHp > redHp) {
      finish('blue', '剩余血量');
      return;
    }
    phase = 'result';
    winner = null;
    finishReason = '加时血量仍平';
    timeLeft = 0;
    suddenDeath = false;
    for (const ball of balls) {
      breakHookBrakeConvoyFor(ball, balls);
      if (ball.inPlay) {
        grantInvincible(ball, 60);
      }
    }
    pushEvent({ kind: 'phase', text: '平局 · 加时血量仍平' });
  };

  const finishByTime = (): void => {
    if (isLargeMapMode(mode)) {
      const board = computeStandings();
      if (board.length >= 2 && board[0].score > board[1].score) {
        finish(board[0].team, phase === 'overtime' ? '加时夺魁' : '时间到夺魁');
      }
      return;
    }
    if (isControlPointMode(mode)) {
      syncAltarScores();
      const dx = altarX - CONTROL_POINT.x;
      if (dx > 0.04) {
        finish('red', phase === 'overtime' ? '加时推进占优' : '推进距离占优');
        return;
      }
      if (dx < -0.04) {
        finish('blue', phase === 'overtime' ? '加时推进占优' : '推进距离占优');
      }
      return;
    }
    const redVal =
      isEightKill(mode) || isArenaBrawlMode(mode) || isKofDuelMode(mode)
        ? redKills
        : isRoyalPoloMode(mode)
          ? redGoals
          : redScore;
    const blueVal =
      isEightKill(mode) || isArenaBrawlMode(mode) || isKofDuelMode(mode)
        ? blueKills
        : isRoyalPoloMode(mode)
          ? blueGoals
          : blueScore;
    if (redVal > blueVal) {
      finish('red', phase === 'overtime' ? '加时' : '时间到');
      return;
    }
    if (blueVal > redVal) {
      finish('blue', phase === 'overtime' ? '加时' : '时间到');
    }
  };

  const parkOut = (ball: BallBody): void => {
    breakHookBrakeConvoyFor(ball, balls);
    delete afterglows[ball.id];
    ball.inPlay = false;
    ball.hp = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.activeRamRemain = 0;
    ball.spearCdRemain = 0;
    ball.fineTuneRemain = 0;
    ball.stunRemain = 0;
    ball.frictionMul = 1;
    ball.allowOverCap = false;
    ball.suppressCombat = false;
    ball.hasAim = false;
    ball.killStreak = 0;
    clearKitAuras(ball);
    clearPotionBuffs(ball);
    // 四军争霸火圈收缩后：将复活点向圈内安全缘动态内收，防止复活在烈焰中
    const ring = computeFireRing();
    const orig = origSpawns.get(ball.id);
    if (orig) {
      ball.spawnX = orig.x;
      ball.spawnY = orig.y;
    }
    if (ring && ring.active) {
      const dx = ball.spawnX - ring.cx;
      const dy = ball.spawnY - ring.cy;
      const dist = Math.hypot(dx, dy);
      const safeR = Math.max(5.5, ring.radius - 3.6);
      if (dist > safeR && dist > 1e-6) {
        ball.spawnX = ring.cx + (dx / dist) * safeR;
        ball.spawnY = ring.cy + (dy / dist) * safeR;
      }
    }
    respawns[ball.id] = isKofDuelMode(mode)
      ? KOF_RELAY_DELAY_SEC
      : isArenaBrawlMode(mode)
        ? ARENA_BRAWL_RESPAWN_SEC
        : RESPAWN_SEC;
  };

  const respawnBall = (ball: BallBody): void => {
    breakHookBrakeConvoyFor(ball, balls);
    delete respawns[ball.id];
    delete afterglows[ball.id];
    ball.x = ball.spawnX;
    ball.y = ball.spawnY;
    ball.vx = 0;
    ball.vy = 0;
    ball.hp = ball.maxHp;
    ball.inPlay = true;
    ball.activeRamRemain = 0;
    ball.spearCdRemain = 0;
    ball.fineTuneRemain = 0;
    ball.stunRemain = 0;
    ball.frictionMul = 1;
    ball.allowOverCap = false;
    ball.suppressCombat = false;
    ball.hasAim = false;
    if (isBounty8Mode(mode) && ball.team) {
      const gold = Math.max(BOUNTY8_MIN_GOLD, Math.round(teamScores[ball.team] ?? BOUNTY8_INIT_GOLD));
      ball.bountyGold = gold;
      ball.bountyStars = bountyTierStarsForGold(gold);
    }
    clearKitAuras(ball);
    clearPotionBuffs(ball);
    if (isKofDuelMode(mode)) {
      const slotIdx = ball.team === 'red' ? kofRedIdx : kofBlueIdx;
      const nextHero = ball.team === 'red' ? kofRedLineup[slotIdx] : kofBlueLineup[slotIdx];
      applyHeroArchetype(ball, nextHero, { resetHp: true });
      ball.ultEnergy = KOF_CHALLENGER_START_ULT;
      bountyFloats.push({
        x: ball.x,
        y: ball.y - 0.7,
        text: `${kofSlotLabel(slotIdx)} · ${heroZh(nextHero)}登场!`,
        color: ball.team === 'red' ? 0xff9e7d : 0x7cc4ff,
        scaleMul: 1.24,
      });
    } else if (isArenaBrawlMode(mode)) {
      ball.ultEnergy = Math.max(ball.ultEnergy, ARENA_BRAWL_RESPAWN_MIN_ULT);
    }
    if (ball.gearMods && ball.gearMods.startUlt > 0) {
      ball.ultEnergy = Math.max(ball.ultEnergy, ball.gearMods.startUlt);
    }
    grantInvincible(ball, SPAWN_INVINCIBLE_SEC);
    if (isIronRallyMode(mode)) {
      getRally().onRespawned(ball);
    } else if (isLargeMapMode(mode)) {
      const c = arenaCenter();
      const face = facingTowardPoint(ball.x, ball.y, c.x, c.y);
      ball.facingX = face.x;
      ball.facingY = face.y;
    } else if (ball.team === 'blue') {
      ball.facingX = -1;
      ball.facingY = 0;
    } else if (ball.team === 'red') {
      ball.facingX = 1;
      ball.facingY = 0;
    }
  };

  const latestMarkSource = (victimId: number): BallBody | null => {
    let best: DamageMark | null = null;
    for (const mark of marks) {
      if (mark.victimId !== victimId) {
        continue;
      }
      if (!best || mark.at > best.at) {
        best = mark;
      }
    }
    return best ? (balls.find((ball) => ball.id === best.sourceId) ?? null) : null;
  };

  const latestEnemyMarkWithin = (victim: BallBody, windowSec: number): BallBody | null => {
    let best: DamageMark | null = null;
    for (const mark of marks) {
      if (mark.victimId !== victim.id || now - mark.at > windowSec) {
        continue;
      }
      const candidate = balls.find((b) => b.id === mark.sourceId);
      if (!candidate || (victim.team && candidate.team === victim.team)) {
        continue;
      }
      if (!best || mark.at > best.at) {
        best = mark;
      }
    }
    return best ? (balls.find((ball) => ball.id === best.sourceId) ?? null) : null;
  };

  const nearestOpposingRider = (victim: BallBody): BallBody | null => {
    let best: BallBody | null = null;
    let bestD = Number.POSITIVE_INFINITY;
    for (const other of balls) {
      if (other.id === victim.id || !other.team || other.team === victim.team) {
        continue;
      }
      const d = Math.hypot(other.x - victim.x, other.y - victim.y);
      if (d < bestD) {
        bestD = d;
        best = other;
      }
    }
    return best;
  };

  const grantShutdownBounty = (killer: BallBody): void => {
    if (!killer.inPlay) {
      return;
    }
    killer.ultEnergy = Math.min(ULT_ENERGY_MAX, killer.ultEnergy + BOUNTY_SHUTDOWN_ULT);
    const freshSpeed = killer.potionSpeedRemain <= 0;
    killer.potionSpeedRemain = Math.max(killer.potionSpeedRemain, BOUNTY_SHUTDOWN_SPEED_SEC);
    if (freshSpeed) {
      const scale = POTION_SPEED_CAP / SPEED_CAP;
      killer.vx *= scale;
      killer.vy *= scale;
    }
  };

  /** 八骑赏金以战养战即时续航：每次杀敌均回血 + 必杀充能 + 轻提速，猎杀魁首/高赏金目标翻倍强化。 */
  const grantBountyKillSustain = (killer: BallBody, isLeaderHunt: boolean): void => {
    if (!killer.inPlay || killer.hp <= 0) {
      return;
    }
    const healAmt = isLeaderHunt ? BOUNTY8_SHUTDOWN_HEAL : BOUNTY8_KILL_HEAL;
    const beforeHp = killer.hp;
    killer.hp = Math.min(killer.maxHp, killer.hp + healAmt);
    const actualHeal = killer.hp - beforeHp;
    if (actualHeal >= 1) {
      potionHeals.push({
        unitId: killer.id,
        amount: actualHeal,
        x: killer.x,
        y: killer.y,
        sourceId: killer.id,
      });
    }
    const ultAmt = isLeaderHunt ? BOUNTY8_SHUTDOWN_ULT : BOUNTY8_KILL_ULT;
    killer.ultEnergy = Math.min(ULT_ENERGY_MAX, killer.ultEnergy + ultAmt);
    const spdSec = isLeaderHunt ? BOUNTY8_SHUTDOWN_SPEED_SEC : BOUNTY8_KILL_SPEED_SEC;
    const freshSpeed = killer.potionSpeedRemain <= 0;
    killer.potionSpeedRemain = Math.max(killer.potionSpeedRemain, spdSec);
    if (freshSpeed) {
      const scale = POTION_SPEED_CAP / SPEED_CAP;
      killer.vx *= scale;
      killer.vy *= scale;
    }
  };

  const resolveKnockout = (victim: BallBody, source: BallBody | null, seen: Set<number>): void => {
    if (phase === 'result' || !victim.inPlay || victim.hp > 0 || seen.has(victim.id)) {
      return;
    }
    seen.add(victim.id);
    const victimStreak = victim.killStreak;
    const koX = victim.x;
    const koY = victim.y;
    const killerTeam = teamOf(source ?? undefined);
    const victimTeam = teamOf(victim);

    // 若为八骑赏金，先同步可能被外部测试写入的头顶赏金值并读取击破前名次
    let preVictimGold = BOUNTY8_INIT_GOLD;
    let preKillerGold = BOUNTY8_INIT_GOLD;
    let isBountyLeaderHunt = false;
    if (isBounty8Mode(mode) && victimTeam) {
      if (victim.bountyGold > 0 && victim.bountyGold !== teamScores[victimTeam]) {
        setTeamScore(victimTeam, victim.bountyGold);
      }
      if (source && killerTeam && source.bountyGold > 0 && source.bountyGold !== teamScores[killerTeam]) {
        setTeamScore(killerTeam, source.bountyGold);
      }
      const preBoard = computeStandings();
      const victimEntry = preBoard.find((s) => s.team === victimTeam);
      preVictimGold = teamScores[victimTeam] ?? BOUNTY8_INIT_GOLD;
      preKillerGold = killerTeam ? (teamScores[killerTeam] ?? BOUNTY8_INIT_GOLD) : BOUNTY8_INIT_GOLD;
      isBountyLeaderHunt =
        (victimEntry?.rank === 1 && preVictimGold >= 135) || preVictimGold >= 180;
    }

    const wasPitExec = pitExecutions.delete(victim.id);
    const bountyShutdown = Boolean(
      source &&
        killerTeam &&
        victimTeam &&
        killerTeam !== victimTeam &&
        (isBounty8Mode(mode) ? isBountyLeaderHunt : victimStreak >= BOUNTY_STREAK_MIN),
    );
    parkOut(victim);
    if (isBombTagMode(mode)) {
      return;
    }
    if (isIronRallyMode(mode)) {
      const validKiller =
        source && killerTeam && victimTeam && killerTeam !== victimTeam ? source : null;
      if (validKiller && killerTeam) {
        validKiller.killStreak += 1;
        teamKills[killerTeam] = (teamKills[killerTeam] ?? 0) + 1;
        if (killerTeam === 'red') {
          redKills += 1;
          redScore = redKills;
        }
      }
      const outcome = getRally().handleKnockout(victim, validKiller);
      if (validKiller && outcome.killerHealed > 0) {
        potionHeals.push({
          unitId: validKiller.id,
          amount: outcome.killerHealed,
          x: validKiller.x,
          y: validKiller.y,
          sourceId: validKiller.id,
        });
      }
      if (validKiller) {
        bountyFloats.push({
          x: validKiller.x,
          y: validKiller.y - 0.9,
          text: '击破狂飙! +45HP',
          color: 0xfde047,
          scaleMul: 1.18,
        });
      }
      knockouts.push({
        victimId: victim.id,
        victimLabel: victim.label,
        victimTeam: victim.team,
        x: koX,
        y: koY,
        sourceId: validKiller ? validKiller.id : -1,
        sourceLabel: validKiller ? validKiller.label : '',
        sourceTeam: validKiller?.team,
        bountyShutdown: false,
        killerStreak: validKiller?.killStreak ?? 0,
      });
      victim.spawnX = outcome.respawnX;
      victim.spawnY = outcome.respawnY;
      respawns[victim.id] = outcome.delaySec;
      pushEvent({
        kind: 'knockout',
        team: validKiller?.team,
        text: validKiller
          ? `${validKiller.label}击破${victim.label}（3s 回档检查点 · 击破者狂飙）`
          : `${victim.label}遭熔岩击破（3s 回档检查点）`,
      });
      return;
    }
    if (isRingTiltMode(mode)) {
      const validKiller =
        source && killerTeam && victimTeam && killerTeam !== victimTeam ? source : null;
      if (validKiller && killerTeam) {
        validKiller.killStreak += 1;
        teamKills[killerTeam] = (teamKills[killerTeam] ?? 0) + 1;
        if (killerTeam === 'red') {
          redKills += 1;
        } else if (killerTeam === 'blue') {
          blueKills += 1;
        }
      }
      const rtKo = getRingTilt().handleKnockout(victim, validKiller, balls);
      if (validKiller && rtKo.killerHealed > 0) {
        potionHeals.push({
          unitId: validKiller.id,
          amount: rtKo.killerHealed,
          x: validKiller.x,
          y: validKiller.y,
          sourceId: validKiller.id,
        });
      }
      if (rtKo.floats.length > 0) {
        bountyFloats.push(...rtKo.floats);
      }
      knockouts.push({
        victimId: victim.id,
        victimLabel: victim.label,
        victimTeam: victim.team,
        x: koX,
        y: koY,
        sourceId: validKiller ? validKiller.id : -1,
        sourceLabel: validKiller ? validKiller.label : '',
        sourceTeam: validKiller?.team,
        bountyShutdown: false,
        killerStreak: validKiller?.killStreak ?? 0,
      });
      victim.spawnX = rtKo.reviveX;
      victim.spawnY = rtKo.reviveY;
      victim.facingX = rtKo.reviveFacingX;
      victim.facingY = rtKo.reviveFacingY;
      respawns[victim.id] = rtKo.delaySec;
      pushEvent({
        kind: 'knockout',
        team: validKiller?.team,
        text: validKiller
          ? `${validKiller.label}击破${victim.label}（3s快返场 · 掠夺+${rtKo.killerBonus}分）`
          : `${victim.label}失衡落马（3s快返场）`,
      });
      return;
    }
    if (isRoyalPinballMode(mode)) {
      const validKiller =
        source && killerTeam && victimTeam && killerTeam !== victimTeam ? source : null;
      if (validKiller && killerTeam) {
        validKiller.killStreak += 1;
        teamKills[killerTeam] = (teamKills[killerTeam] ?? 0) + 1;
        if (killerTeam === 'red') {
          redKills += 1;
        } else if (killerTeam === 'blue') {
          blueKills += 1;
        }
      }
      const pbKo = getPinball().handleKnockout(victim, validKiller, balls);
      if (validKiller && pbKo.killerHealed > 0) {
        potionHeals.push({
          unitId: validKiller.id,
          amount: pbKo.killerHealed,
          x: validKiller.x,
          y: validKiller.y,
          sourceId: validKiller.id,
        });
      }
      if (pbKo.floats.length > 0) {
        bountyFloats.push(...pbKo.floats);
      }
      knockouts.push({
        victimId: victim.id,
        victimLabel: victim.label,
        victimTeam: victim.team,
        x: koX,
        y: koY,
        sourceId: validKiller ? validKiller.id : -1,
        sourceLabel: validKiller ? validKiller.label : '',
        sourceTeam: validKiller?.team,
        bountyShutdown: false,
        killerStreak: validKiller?.killStreak ?? 0,
      });
      victim.spawnX = pbKo.reviveX;
      victim.spawnY = pbKo.reviveY;
      victim.facingX = pbKo.reviveFacingX;
      victim.facingY = pbKo.reviveFacingY;
      respawns[victim.id] = pbKo.delaySec;
      pushEvent({
        kind: 'knockout',
        team: validKiller?.team,
        text: validKiller
          ? `${validKiller.label}撞飞${victim.label}（3s快返场 · 掠夺+${pbKo.killerBonus}分）`
          : `${victim.label}失衡落马（3s快返场）`,
      });
      return;
    }
    if (isIronRoyaleMode(mode)) {
      const validKiller =
        source && killerTeam && victimTeam && killerTeam !== victimTeam ? source : null;
      if (validKiller && killerTeam) {
        validKiller.killStreak += 1;
        teamKills[killerTeam] = (teamKills[killerTeam] ?? 0) + 1;
        if (killerTeam === 'red') {
          redKills += 1;
          redScore = redKills;
        }
      }
      const outcome = getRoyale().handleKnockout(victim, validKiller, balls, elapsedSec);
      if (validKiller && outcome.killerHealed > 0) {
        potionHeals.push({
          unitId: validKiller.id,
          amount: outcome.killerHealed,
          x: validKiller.x,
          y: validKiller.y,
          sourceId: validKiller.id,
        });
      }
      knockouts.push({
        victimId: victim.id,
        victimLabel: victim.label,
        victimTeam: victim.team,
        x: koX,
        y: koY,
        sourceId: validKiller ? validKiller.id : -1,
        sourceLabel: validKiller ? validKiller.label : '',
        sourceTeam: validKiller?.team,
        bountyShutdown: false,
        killerStreak: validKiller?.killStreak ?? 0,
      });
      if (outcome.action === 'revive') {
        const pt = getRoyale().pickSafeRevivePoint(elapsedSec);
        victim.spawnX = pt.x;
        victim.spawnY = pt.y;
        respawns[victim.id] = outcome.delaySec ?? 3.0;
        pushEvent({
          kind: 'knockout',
          team: validKiller?.team,
          text: validKiller
            ? `${validKiller.label}击破${victim.label}（断鞍救急 3s 返场 · 词条保留）`
            : `${victim.label}断鞍救急 3s 返场（词条保留）`,
        });
      } else {
        delete respawns[victim.id];
        const place = outcome.placement ?? 8;
        pushEvent({
          kind: 'knockout',
          team: validKiller?.team,
          text: validKiller
            ? `${validKiller.label}淘汰${victim.label}（第${place}名 · 剩余 ${outcome.aliveAfter} 骑）`
            : `${victim.label}被烈焰淘汰（第${place}名 · 剩余 ${outcome.aliveAfter} 骑）`,
        });
        const sole = getRoyale().lastSurvivorTeam();
        if (sole) {
          finish(sole, sole === 'red' ? '铁骑夺魁 · 最终生还吃鸡！' : '最终生还夺魁');
        } else if (victim.team === 'red') {
          const board = computeStandings();
          const leader = board.find((s) => !s.eliminated)?.team ?? board[0]?.team ?? 'blue';
          finish(
            leader,
            place <= 3 ? `止步第 ${place} 名（前 3 登榜胜出）` : `已淘汰 · 最终第 ${place} 名`,
          );
        }
      }
      return;
    }
    if (!source) {
      knockouts.push({
        victimId: victim.id,
        victimLabel: victim.label,
        victimTeam: victim.team,
        x: koX,
        y: koY,
        sourceId: -1,
        sourceLabel: '',
        bountyShutdown: false,
        killerStreak: 0,
        pitKill: wasPitExec || undefined,
      });
      pushEvent({
        kind: 'knockout',
        text: isLargeMapMode(mode) ? `${victim.label}被战火吞没` : `${victim.label}被击破`,
      });
      return;
    }
    if (!killerTeam || !victimTeam || killerTeam === victimTeam) {
      knockouts.push({
        victimId: victim.id,
        victimLabel: victim.label,
        victimTeam: victim.team,
        x: koX,
        y: koY,
        sourceId: source.id,
        sourceLabel: source.label,
        sourceTeam: source.team,
        bountyShutdown: false,
        killerStreak: source.killStreak,
      });
      pushEvent({ kind: 'knockout', text: `${source.label}击破${victim.label}` });
      return;
    }

    source.killStreak += 1;
    teamKills[killerTeam] = (teamKills[killerTeam] ?? 0) + 1;

    if (isBounty8Mode(mode)) {
      const elo = computeEloBountyExchange(preKillerGold, preVictimGold);
      knockouts.push({
        victimId: victim.id,
        victimLabel: victim.label,
        victimTeam: victim.team,
        x: koX,
        y: koY,
        sourceId: source.id,
        sourceLabel: source.label,
        sourceTeam: source.team,
        bountyShutdown,
        killerStreak: source.killStreak,
        bountyGain: elo.killerGain,
      });
      if (elo.victimLoss > 0) {
        setTeamScore(victimTeam, preVictimGold - elo.victimLoss);
        bountyFloats.push({
          x: koX,
          y: koY,
          text: `-${elo.victimLoss}`,
          color: 0xff6b5b,
          scaleMul: 1.04,
        });
      }
      if (killerTeam === 'red') {
        redKills += 1;
      } else if (killerTeam === 'blue') {
        blueKills += 1;
      }
      const nextKillerGold = preKillerGold + elo.killerGain;
      addScore(killerTeam, elo.killerGain, {
        kind: 'knockout',
        team: killerTeam,
        points: elo.killerGain,
        text: isBountyLeaderHunt
          ? `${source.label}猎首${victim.label} 暴富+${elo.killerGain}（总赏金${nextKillerGold}）`
          : `${source.label}击破${victim.label} 赏金+${elo.killerGain}（总赏金${nextKillerGold}）`,
      });
      grantBountyKillSustain(source, isBountyLeaderHunt);
      bountyFloats.push({
        x: source.x,
        y: source.y,
        text: isBountyLeaderHunt ? `猎首 +${elo.killerGain}!` : `赏金 +${elo.killerGain}`,
        color: isBountyLeaderHunt ? 0xffe26a : 0xffc940,
        scaleMul: isBountyLeaderHunt ? 1.38 : 1.22,
      });

      const coHunter = findBountyCoHunter(marks, victim.id, source.id, now, balls);
      const coTeam = teamOf(coHunter ?? undefined);
      if (coHunter && coTeam && coTeam !== killerTeam && coTeam !== victimTeam) {
        addScore(coTeam, BOUNTY8_ASSIST_GOLD, {
          kind: 'assist',
          team: coTeam,
          points: BOUNTY8_ASSIST_GOLD,
          text: `${coHunter.label}协猎助攻 +${BOUNTY8_ASSIST_GOLD}赏金`,
        });
        bountyFloats.push({
          x: coHunter.x,
          y: coHunter.y,
          text: `协猎 +${BOUNTY8_ASSIST_GOLD}`,
          color: 0xffdf7a,
          scaleMul: 1.08,
        });
      }

      syncBountyBalls();
      tryFinishMultiMode();
      return;
    }

    knockouts.push({
      victimId: victim.id,
      victimLabel: victim.label,
      victimTeam: victim.team,
      x: koX,
      y: koY,
      sourceId: source.id,
      sourceLabel: source.label,
      sourceTeam: source.team,
      bountyShutdown,
      killerStreak: source.killStreak,
      pitKill: wasPitExec || undefined,
    });

    if (isFourTeamsMode(mode)) {
      const bonus = bountyShutdown ? 2 : 1;
      if (bountyShutdown) {
        grantShutdownBounty(source);
      }
      if (killerTeam === 'red') {
        redKills += 1;
      } else if (killerTeam === 'blue') {
        blueKills += 1;
      }
      addScore(killerTeam, bonus, {
        kind: 'knockout',
        team: killerTeam,
        points: bonus,
        text: bountyShutdown
          ? `${source.label}终结${victim.label} +${bonus}分（${TEAM_META[killerTeam].armyName} ${teamScores[killerTeam] + bonus}分）`
          : `${source.label}击破${victim.label} +1分（${TEAM_META[killerTeam].armyName} ${teamScores[killerTeam] + 1}分）`,
      });
      tryFinishMultiMode();
      return;
    }

    if (isKofDuelMode(mode)) {
      if (killerTeam === 'red') {
        redKills += 1;
      } else {
        blueKills += 1;
      }
      redScore = redKills;
      blueScore = blueKills;
      teamScores.red = redKills;
      teamScores.blue = blueKills;
      const teamKillsVal = killerTeam === 'red' ? redKills : blueKills;
      if (phase === 'overtime' || suddenDeath) {
        delete respawns[victim.id];
        pushEvent({
          kind: 'knockout',
          team: killerTeam,
          points: 1,
          text: `${source.label}【${heroZh(source.hero)}】加时绝杀【${heroZh(victim.hero)}】！`,
        });
        finish(killerTeam, '加时绝杀');
        return;
      }
      if (teamKillsVal >= KOF_DUEL_WIN_KILLS) {
        delete respawns[victim.id];
        bountyFloats.push({
          x: koX,
          y: koY - 0.85,
          text: '★ 连破三骑!',
          color: 0xffd43b,
          scaleMul: 1.42,
        });
        pushEvent({
          kind: 'knockout',
          team: killerTeam,
          points: 1,
          text: `${source.label}【${heroZh(source.hero)}】击破敌方主将【${heroZh(victim.hero)}】 · 连破三骑！`,
        });
        finish(killerTeam, '连破三骑');
        return;
      }

      let nextSlot: KofSlotIndex;
      let nextHero: HeroId;
      if (victimTeam === 'red') {
        kofRedIdx = Math.min(2, kofRedIdx + 1) as KofSlotIndex;
        nextSlot = kofRedIdx;
        nextHero = kofRedLineup[kofRedIdx];
      } else {
        kofBlueIdx = Math.min(2, kofBlueIdx + 1) as KofSlotIndex;
        nextSlot = kofBlueIdx;
        nextHero = kofBlueLineup[kofBlueIdx];
      }

      if (source.inPlay && source.hp > 0) {
        const beforeHp = source.hp;
        source.hp = Math.min(source.maxHp, source.hp + KOF_VICTOR_HEAL);
        const healed = source.hp - beforeHp;
        if (healed >= 1) {
          potionHeals.push({
            unitId: source.id,
            amount: healed,
            x: source.x,
            y: source.y,
            sourceId: source.id,
          });
        }
        source.ultEnergy = Math.min(ULT_ENERGY_MAX, source.ultEnergy + KOF_VICTOR_ULT_BONUS);
        grantInvincible(source, KOF_RELAY_DELAY_SEC + 0.55);
        const distToEnemySpawn = Math.hypot(source.x - victim.spawnX, source.y - victim.spawnY);
        if (distToEnemySpawn < 6.2) {
          source.vx = (MAP_WIDTH * 0.5 - source.x) * 1.15;
          source.vy *= 0.4;
        }
        bountyFloats.push({
          x: source.x,
          y: source.y - 0.65,
          text: `凯旋回气 +${KOF_VICTOR_HEAL}血`,
          color: 0x74f29c,
          scaleMul: 1.18,
        });
      }

      kofBannerText = formatKofRelayBanner(victimTeam === 'red' ? 'red' : 'blue', nextSlot, nextHero);
      kofBannerRemain = 2.6;
      pushEvent({
        kind: 'knockout',
        team: killerTeam,
        points: 1,
        text: `${source.label}【${heroZh(source.hero)}】破敌！${kofBannerText}`,
      });
      return;
    }

    if (isArenaBrawlMode(mode)) {
      brawl.onKnockoutDrop(koX, koY, victim.id, true);
      if (killerTeam === 'red') {
        redKills += 1;
      } else {
        blueKills += 1;
      }
      redScore = redKills;
      blueScore = blueKills;
      const teamKillsVal = killerTeam === 'red' ? redKills : blueKills;
      const teamLabel = killerTeam === 'red' ? '红' : '蓝';
      if (wasPitExec) {
        source.ultEnergy = Math.min(ULT_ENERGY_MAX, source.ultEnergy + 24);
        bountyFloats.push({
          x: koX,
          y: koY - 0.85,
          text: '★ 破擂绝杀! +1',
          color: 0xffd43b,
          scaleMul: 1.44,
        });
        pushEvent({
          kind: 'knockout',
          team: killerTeam,
          points: 1,
          text: `${source.label}破擂绝杀${victim.label}！${teamLabel} ${teamKillsVal}/${ARENA_BRAWL_KILL_LIMIT}`,
        });
      } else if (victimStreak >= BOUNTY_STREAK_MIN) {
        grantShutdownBounty(source);
        pushEvent({
          kind: 'knockout',
          team: killerTeam,
          points: 1,
          text: `${source.label}终结${victim.label} · 悬赏+${BOUNTY_SHUTDOWN_ULT}能 · ${teamLabel} ${teamKillsVal}/${ARENA_BRAWL_KILL_LIMIT}`,
        });
      } else {
        const streakTag = source.killStreak >= BOUNTY_STREAK_MIN ? `(${source.killStreak}连杀)` : '';
        pushEvent({
          kind: 'knockout',
          team: killerTeam,
          points: 1,
          text: `${source.label}击破${victim.label}${streakTag} · ${teamLabel} ${teamKillsVal}/${ARENA_BRAWL_KILL_LIMIT}`,
        });
      }
      if (phase === 'overtime') {
        tryFinishOtKill();
        return;
      }
      tryFinishByKills();
      return;
    }

    if (isEightKill(mode)) {
      if (killerTeam === 'red') {
        redKills += 1;
      } else {
        blueKills += 1;
      }
      const teamKillsVal = killerTeam === 'red' ? redKills : blueKills;
      const teamLabel = killerTeam === 'red' ? '红' : '蓝';
      if (victimStreak >= BOUNTY_STREAK_MIN) {
        grantShutdownBounty(source);
        pushEvent({
          kind: 'knockout',
          team: killerTeam,
          text: `${source.label}终结${victim.label} · 悬赏+${BOUNTY_SHUTDOWN_ULT}能 · ${teamLabel} ${teamKillsVal}杀`,
        });
      } else {
        const streakTag = source.killStreak >= BOUNTY_STREAK_MIN ? `(${source.killStreak}连杀)` : '';
        pushEvent({
          kind: 'knockout',
          team: killerTeam,
          text: `${source.label}击破${victim.label}${streakTag} · ${teamLabel} ${teamKillsVal}杀`,
        });
      }
      if (phase === 'overtime') {
        tryFinishOtKill();
        return;
      }
      tryFinishByKills();
      return;
    }

    if (isRoyalPoloMode(mode)) {
      if (killerTeam === 'red') {
        redKills += 1;
      } else {
        blueKills += 1;
      }
      pushEvent({
        kind: 'knockout',
        team: killerTeam,
        text: `${source.label}击破${victim.label}（${RESPAWN_SEC}s以多打少）`,
      });
      return;
    }

    if (killerTeam === 'red') {
      redKills += 1;
    } else if (killerTeam === 'blue') {
      blueKills += 1;
    }

    if (suddenDeath) {
      pushEvent({
        kind: 'knockout',
        text: `${source.label}击破${victim.label} · 加时定胜负`,
        team: killerTeam,
      });
      finish(killerTeam, '下次击破');
      return;
    }

    const assist = findAssistSource(marks, victim.id, source.id, killerTeam, now, balls);
    if (assist && assist.team === killerTeam && ASSIST_SCORE > 0) {
      addScore(killerTeam, ASSIST_SCORE, {
        kind: 'assist',
        team: killerTeam,
        points: ASSIST_SCORE,
        text: `${assist.label}助攻 +${ASSIST_SCORE}`,
      });
    }
    pushEvent({
      kind: 'knockout',
      team: killerTeam,
      points: 0,
      text: `${source.label}击破${victim.label}（${RESPAWN_SEC}s多打少推坛）`,
    });
  };

  const processKnockouts = (hits: readonly CollisionHit[]): void => {
    for (const hit of hits) {
      if (hit.damage <= 0 || hit.environment) {
        continue;
      }
      marks.push({ victimId: hit.victimId, sourceId: hit.sourceId, at: now });
    }
    if (marks.length > 64) {
      marks.splice(0, marks.length - 64);
    }

    if (phase === 'countdown') {
      for (const ball of balls) {
        if (ball.hp <= 0) {
          ball.hp = ball.maxHp;
        }
      }
      return;
    }

    const seen = new Set<number>();
    for (const hit of hits) {
      const victim = balls.find((ball) => ball.id === hit.victimId);
      if (!victim) {
        continue;
      }
      if (hit.environment) {
        const creditSource =
          isArenaBrawlMode(mode) || isKofDuelMode(mode)
            ? (latestEnemyMarkWithin(victim, ARENA_BRAWL_PIT_PUSH_WINDOW_SEC) ?? nearestOpposingRider(victim))
            : isLargeMapMode(mode)
              ? latestMarkSource(victim.id)
              : null;
        resolveKnockout(victim, creditSource, seen);
        continue;
      }
      const source = balls.find((ball) => ball.id === hit.sourceId);
      resolveKnockout(victim, source ?? null, seen);
    }
    for (const ball of balls) {
      if (!ball.inPlay || ball.hp > 0) {
        continue;
      }
      const fallback = isKofDuelMode(mode)
        ? (latestMarkSource(ball.id) ?? nearestOpposingRider(ball))
        : latestMarkSource(ball.id);
      resolveKnockout(ball, fallback, seen);
    }
  };

  const tickFireRing = (dt: number): CollisionHit[] => {
    if (isIronRoyaleMode(mode)) {
      return [];
    }
    const ring = computeFireRing();
    if (!ring || !ring.active || dt <= 0) {
      fireRingAcc = 0;
      return [];
    }
    if (!fireRingAnnounced) {
      fireRingAnnounced = true;
      pushEvent({ kind: 'phase', text: '战鼓烈焰收拢 · 速向皇庭中心集结！' });
    }
    fireRingAcc += dt;
    if (fireRingAcc < FIRE_RING_TICK_SEC) {
      return [];
    }
    const ticks = Math.floor(fireRingAcc / FIRE_RING_TICK_SEC);
    fireRingAcc -= ticks * FIRE_RING_TICK_SEC;
    const dmg = ticks * FIRE_RING_TICK_DAMAGE;
    const out: CollisionHit[] = [];
    for (const ball of balls) {
      if (!ball.inPlay || ball.invincibleRemain > 0) {
        continue;
      }
      const dist = Math.hypot(ball.x - ring.cx, ball.y - ring.cy);
      if (dist <= ring.radius) {
        continue;
      }
      const dealt = applyHpLoss(ball, dmg);
      if (dealt > 0) {
        out.push({
          victimId: ball.id,
          sourceId: -1,
          victimLabel: ball.label,
          sourceLabel: '烈焰战圈',
          damage: dealt,
          knockback: 0,
          relSpeed: 0,
          threshold: 0,
          hitKind: 'skill',
          environment: true,
        });
      }
    }
    return out;
  };

  const tickRespawns = (dt: number): void => {
    for (const ball of balls) {
      if (ball.inPlay) {
        continue;
      }
      const remain = (respawns[ball.id] ?? 0) - dt;
      if (remain > 0) {
        respawns[ball.id] = remain;
        continue;
      }
      respawnBall(ball);
    }
  };

  const refreshPhysicalAfterglows = (): { physRed: number; physBlue: number } => {
    const physRed = countTeamInPoint(balls, 'red', altarX, CONTROL_POINT.y);
    const physBlue = countTeamInPoint(balls, 'blue', altarX, CONTROL_POINT.y);
    for (const ball of balls) {
      if (!ball.inPlay || !ball.team) {
        delete afterglows[ball.id];
        continue;
      }
      const foeInCircle = ball.team === 'red' ? physBlue > 0 : physRed > 0;
      if (inControlPoint(ball, altarX, CONTROL_POINT.y)) {
        afterglows[ball.id] = CONTROL_AFTERGLOW_SEC;
      } else if (foeInCircle) {
        delete afterglows[ball.id];
      }
    }
    return { physRed, physBlue };
  };

  const countEffectivePresence = (minOutsideRemain = 1e-9): { effRed: number; effBlue: number } => {
    let effRed = 0;
    let effBlue = 0;
    for (const ball of balls) {
      if (!ball.inPlay || !ball.team) {
        continue;
      }
      const warm =
        inControlPoint(ball, altarX, CONTROL_POINT.y) ||
        (afterglows[ball.id] ?? 0) >= minOutsideRemain;
      if (!warm) {
        continue;
      }
      if (ball.team === 'red') {
        effRed += 1;
      } else if (ball.team === 'blue') {
        effBlue += 1;
      }
    }
    return { effRed, effBlue };
  };

  const decayOutsideAfterglows = (stepDt: number): void => {
    if (stepDt <= 0) {
      return;
    }
    for (const ball of balls) {
      if (!ball.inPlay || !ball.team || inControlPoint(ball, altarX, CONTROL_POINT.y)) {
        continue;
      }
      const prev = afterglows[ball.id] ?? 0;
      if (prev <= 0) {
        continue;
      }
      const next = prev - stepDt;
      if (next > 1e-9) {
        afterglows[ball.id] = next;
      } else {
        delete afterglows[ball.id];
      }
    }
  };

  const nextOutsideAfterglowExpiry = (): number => {
    let minRemain = Infinity;
    for (const ball of balls) {
      if (!ball.inPlay || !ball.team || inControlPoint(ball, altarX, CONTROL_POINT.y)) {
        continue;
      }
      const rem = afterglows[ball.id] ?? 0;
      if (rem > 1e-9 && rem < minRemain) {
        minRemain = rem;
      }
    }
    return minRemain;
  };

  const tickMidpoint = (dt: number, bellRamIds: readonly number[] = []): void => {
    if (
      isEightKill(mode) ||
      isArenaBrawlMode(mode) ||
      isKofDuelMode(mode) ||
      isRoyalPoloMode(mode) ||
      isLargeMapMode(mode)
    ) {
      hold = 'none';
      midpointAfterglow = false;
      altarContested = false;
      for (const key of Object.keys(afterglows)) {
        delete afterglows[Number(key)];
      }
      return;
    }

    if (bellRamIcd > 0) {
      bellRamIcd = Math.max(0, bellRamIcd - Math.max(0, dt));
    }
    if (bellPulseRemain > 0) {
      bellPulseRemain = Math.max(0, bellPulseRemain - Math.max(0, dt));
      if (bellPulseRemain <= 0) {
        bellPulseTeam = 'none';
      }
    }

    const scoring = phase === 'playing' || (phase === 'overtime' && !suddenDeath);
    if (!scoring) {
      const { physRed, physBlue } = refreshPhysicalAfterglows();
      decayOutsideAfterglows(dt);
      const { effRed, effBlue } = countEffectivePresence();
      hold = midpointHold(effRed, effBlue);
      altarContested = physRed > 0 && physBlue > 0 && hold === 'none';
      midpointAfterglow =
        (hold === 'red' && physRed === 0) || (hold === 'blue' && physBlue === 0);
      return;
    }

    // 先结算本帧高速撞击圣坛中央铜钟柱的「撞钟寸进」爆发推进
    if (bellRamIds.length > 0 && bellRamIcd <= 0) {
      refreshPhysicalAfterglows();
      const { effRed, effBlue } = countEffectivePresence();
      for (const ramId of bellRamIds) {
        const rider = balls.find((b) => b.id === ramId && b.inPlay && !b.pveRole);
        if (!rider || (rider.team !== 'red' && rider.team !== 'blue')) {
          continue;
        }
        const canJolt = rider.team === 'red' ? effRed >= effBlue : effBlue >= effRed;
        if (!canJolt) {
          continue;
        }
        const dir = rider.team === 'red' ? 1 : -1;
        const prevX = altarX;
        altarX = Math.max(ALTAR_MIN_X, Math.min(ALTAR_MAX_X, altarX + dir * ALTAR_BELL_RAM_SHIFT));
        const shifted = Math.abs(altarX - prevX);
        if (shifted > 1e-5) {
          bellRamIcd = ALTAR_BELL_RAM_ICD;
          bellPulseRemain = 0.55;
          bellPulseTeam = rider.team;
          nudgeBallsFromBell();
          syncAltarScores();
          const pctGain = Math.max(1, Math.round((shifted / ALTAR_RAIL_HALF_SPAN) * 100));
          bountyFloats.push({
            x: altarX,
            y: CONTROL_POINT.y - 0.55,
            text: `撞钟寸进 +${pctGain}%!`,
            color: rider.team === 'red' ? 0xffb36b : 0x7cc4ff,
            scaleMul: 1.24,
          });
          pushEvent({
            kind: 'midpoint',
            team: rider.team,
            points: pctGain,
            text: `${rider.label}撞钟寸进 +${pctGain}%`,
          });
          if (tryFinishByAltar()) {
            midpointAfterglow = false;
            altarContested = false;
            return;
          }
        }
        break;
      }
    }

    let remDt = Math.max(0, dt);
    if (remDt <= 1e-9) {
      const { physRed, physBlue } = refreshPhysicalAfterglows();
      const { effRed, effBlue } = countEffectivePresence();
      hold = midpointHold(effRed, effBlue);
      altarContested = physRed > 0 && physBlue > 0 && hold === 'none';
      midpointAfterglow =
        (hold === 'red' && physRed === 0) || (hold === 'blue' && physBlue === 0);
      syncAltarScores();
      return;
    }

    while (remDt > 1e-9) {
      refreshPhysicalAfterglows();
      const expiry = nextOutsideAfterglowExpiry();
      const sliceDt = Math.min(remDt, expiry, 0.1);
      const { effRed, effBlue } = countEffectivePresence(Math.max(1e-9, sliceDt * 0.5));
      const sliceHold = midpointHold(effRed, effBlue);
      decayOutsideAfterglows(sliceDt);
      remDt = Math.max(0, remDt - sliceDt);
      if (sliceHold !== 'none') {
        const netAdv = Math.abs(effRed - effBlue);
        const pushSpd = netAdv >= 2 ? ALTAR_PUSH_SPEED_DUO : ALTAR_PUSH_SPEED_SOLO;
        const dir = sliceHold === 'red' ? 1 : -1;
        altarX = Math.max(ALTAR_MIN_X, Math.min(ALTAR_MAX_X, altarX + dir * pushSpd * sliceDt));
        nudgeBallsFromBell();
        syncAltarScores();
        if (tryFinishByAltar()) {
          hold = sliceHold;
          midpointAfterglow = false;
          altarContested = false;
          return;
        }
      }
    }

    const { physRed, physBlue } = refreshPhysicalAfterglows();
    const { effRed, effBlue } = countEffectivePresence();
    hold = midpointHold(effRed, effBlue);
    altarContested = physRed > 0 && physBlue > 0 && hold === 'none';
    midpointAfterglow =
      (hold === 'red' && physRed === 0) || (hold === 'blue' && physBlue === 0);
    syncAltarScores();
  };

  const beginCharge = (): void => {
    if (isRoyalPinballMode(mode)) {
      openingChargeRemain = 0;
      for (const ball of balls) {
        if (!ball.inPlay || ball.pveRole) {
          continue;
        }
        ball.vx = ball.facingX * 7.2;
        ball.vy = ball.facingY * 7.2;
      }
      pushEvent({ kind: 'phase', text: '🔔 圣殿弹珠台 4 骑开战！连撞金钟翻牌抢分，撞飞对手掠夺 +400！' });
      return;
    }
    if (isRingTiltMode(mode)) {
      openingChargeRemain = 0;
      for (const ball of balls) {
        if (!ball.inPlay || ball.pveRole) {
          continue;
        }
        ball.vx = ball.facingX * 6.4;
        ball.vy = ball.facingY * 6.4;
      }
      pushEvent({ kind: 'phase', text: '🎯 疾驰挑金环开赛！枪尖顺箭挑穿彩环，侧滑甩枪加分！' });
      return;
    }
    if (isBombTagMode(mode)) {
      openingChargeRemain = 0;
      for (const ball of balls) {
        if (!ball.inPlay || ball.pveRole) {
          continue;
        }
        ball.invincibleRemain = Math.max(ball.invincibleRemain, 0.5);
      }
      pushEvent({ kind: 'phase', text: '🔥 炙弹传劫开战 · 全员散开，火药冠即将引燃！' });
      return;
    }
    if (isIronRallyMode(mode)) {
      openingChargeRemain = 0;
      const playerBall = balls.find((b) => b.team === 'red') ?? balls[0] ?? null;
      for (const ball of balls) {
        if (!ball.inPlay || ball.pveRole) {
          continue;
        }
        ball.invincibleRemain = Math.max(ball.invincibleRemain, 0.8);
        ball.facingX = 1;
        ball.facingY = 0;
      }
      const startFloats = getRally().onRaceStart(balls, playerBall);
      if (startFloats.length > 0) {
        bountyFloats.push(...startFloats);
      }
      pushEvent({ kind: 'phase', text: '铁蹄开闸 · 顺时针全速冲刺 3 圈！' });
      return;
    }
    openingChargeRemain = OPENING_CHARGE_SEC;
    for (const ball of balls) {
      if (!ball.inPlay || ball.pveRole) {
        continue;
      }
      ball.invincibleRemain = OPENING_CHARGE_SEC;
      snapChargeFacing(ball);
    }
  };

  const enterPlaying = (): void => {
    phase = 'playing';
    timeLeft = playSecOf();
    suddenDeath = false;
    beginCharge();
  };

  const skipOpening = (): boolean => {
    if (phase !== 'countdown') {
      return false;
    }
    enterPlaying();
    return true;
  };

  const enterOvertime = (): void => {
    phase = 'overtime';
    timeLeft = overtimeSec;
    suddenDeath = false;
    pushEvent({
      kind: 'phase',
      text:
        isEightKill(mode) || isArenaBrawlMode(mode) || isKofDuelMode(mode)
          ? '加时 30 秒 · 先超前 1 杀'
          : isRoyalPoloMode(mode)
          ? '加时 30 秒 · 黄金入球'
          : isLargeMapMode(mode)
            ? '加时 30 秒 · 榜首争锋'
            : '加时 30 秒 · 拔河推过中线占优',
    });
  };

  const enterSuddenDeath = (): void => {
    suddenDeath = true;
    timeLeft = 0;
    pushEvent({
      kind: 'phase',
      text: isRoyalPoloMode(mode)
        ? '黄金入球 · 下一球定胜负'
        : isLargeMapMode(mode)
          ? '榜首并列 · 下一分夺魁'
          : '加时再平 · 下次击破方胜',
    });
  };

  const tickPhase = (dt: number): void => {
    if (phase === 'result') {
      return;
    }
    if (phase === 'overtime' && suddenDeath) {
      return;
    }
    timeLeft = Math.max(0, timeLeft - dt);
    if (timeLeft > 0) {
      return;
    }
    if (phase === 'countdown') {
      enterPlaying();
      return;
    }
    if (phase === 'playing') {
      if (isLargeMapMode(mode)) {
        if (isIronRallyMode(mode)) {
          finish(getRally().leaderTeam() ?? 'red', '时间到 · 按赛道名次结算');
          return;
        }
        if (isIronRoyaleMode(mode)) {
          const board = computeStandings();
          finish(board[0]?.team ?? 'red', '时间到 · 按存活顺位结算');
          return;
        }
        const board = computeStandings();
        if (board.length >= 2 && board[0].score > board[1].score) {
          finishByTime();
          return;
        }
        enterSuddenDeath();
        return;
      }
      if (isRoyalPinballMode(mode)) {
        const pbSnap = getPinball().snapshot(elapsedSec, balls);
        const grade = pinballGradeForScore(pbSnap.score);
        const topTeam = pbSnap.leaderTeam ?? 'red';
        const myRank = pbSnap.playerRank;
        finish(
          topTeam,
          myRank <= 1
            ? `时间到 · 圣殿弹珠夺魁 (${pbSnap.score.toLocaleString()} 分 · ${grade} 级)`
            : `时间到 · 第 ${myRank} 名 (${pbSnap.score.toLocaleString()} 分 · ${grade} 级)`,
        );
        return;
      }
      if (isRingTiltMode(mode)) {
        const rtSnap = getRingTilt().snapshot(balls);
        const topTeam = rtSnap.leaderTeam ?? 'red';
        const myRank = rtSnap.playerRank;
        finish(
          topTeam,
          myRank <= 1
            ? `时间到 · 勇夺挑环桂冠 (${rtSnap.playerScore} 分)`
            : `时间到 · 按彩环积分结算（第 ${myRank} 名）`,
        );
        return;
      }
      if (isBombTagMode(mode)) {
        const board = computeStandings();
        finish(board[0]?.team ?? 'red', '时间到 · 按存活顺位结算');
        return;
      }
      if (isEightKill(mode) || isArenaBrawlMode(mode) || isKofDuelMode(mode)) {
        if (redKills !== blueKills) {
          finishByTime();
          return;
        }
        enterOvertime();
        return;
      }
      if (isRoyalPoloMode(mode)) {
        if (redGoals !== blueGoals) {
          finishByTime();
          return;
        }
        enterOvertime();
        return;
      }
      if (isControlPointMode(mode)) {
        syncAltarScores();
        if (Math.abs(altarX - CONTROL_POINT.x) > 0.04) {
          finishByTime();
          return;
        }
        enterOvertime();
        return;
      }
      if (redScore !== blueScore) {
        finishByTime();
        return;
      }
      enterOvertime();
      return;
    }
    if (phase === 'overtime') {
      if (isLargeMapMode(mode)) {
        finishByHp();
        return;
      }
      if (isEightKill(mode) || isArenaBrawlMode(mode) || isKofDuelMode(mode)) {
        if (redKills !== blueKills) {
          finishByTime();
          return;
        }
        finishByHp();
        return;
      }
      if (isRoyalPoloMode(mode)) {
        if (redGoals !== blueGoals) {
          finishByTime();
          return;
        }
        enterSuddenDeath();
        return;
      }
      if (isControlPointMode(mode)) {
        syncAltarScores();
        if (Math.abs(altarX - CONTROL_POINT.x) > 0.04) {
          finishByTime();
          return;
        }
        enterSuddenDeath();
        return;
      }
      if (redScore !== blueScore) {
        finishByTime();
        return;
      }
      enterSuddenDeath();
    }
  };

  const applyReset = (): void => {
    setLargeArenaEnabled(isLargeMapMode(mode));
    setIronRallyTrackEnabled(isIronRallyMode(mode));
    setPinballTableWallEnabled(isRoyalPinballMode(mode));
    if (!hasModeSkillHook(mode)) {
      clearNonCombatSkillHandler();
    }
    matchId = allocMatchId();
    clearHookBleeds();
    const effCountdown = mode === 'pveTutorial' ? 0 : countdownSec;
    phase = effCountdown > 0 ? 'countdown' : 'playing';
    timeLeft = effCountdown > 0 ? effCountdown : playSecOf();
    suddenDeath = false;
    const initBounty = isBounty8Mode(mode) ? BOUNTY8_INIT_GOLD : 0;
    redScore = initBounty;
    blueScore = initBounty;
    redKills = 0;
    blueKills = 0;
    redGoals = 0;
    blueGoals = 0;
    redBreakScore = 0;
    blueBreakScore = 0;
    redHoldScore = 0;
    blueHoldScore = 0;
    for (const t of ALL_TEAM_IDS) {
      teamScores[t] = initBounty;
      teamKills[t] = 0;
    }
    fireRingAcc = 0;
    fireRingAnnounced = false;
    for (const ball of balls) {
      if (!origSpawns.has(ball.id)) {
        origSpawns.set(ball.id, { x: ball.spawnX, y: ball.spawnY });
      } else {
        const orig = origSpawns.get(ball.id)!;
        ball.spawnX = orig.x;
        ball.spawnY = orig.y;
      }
    }
    openingStalls = hasModeSkillHook(mode)
      ? balls
          .filter((b) => Boolean(b.team))
          .map((b) => ({
            minX: Math.max(0.6, b.spawnX - 2.2),
            maxX: Math.min(MAP_WIDTH - 0.6, b.spawnX + 2.2),
            minY: Math.max(0.6, b.spawnY - 2.2),
            maxY: Math.min(MAP_HEIGHT - 0.6, b.spawnY + 2.2),
            team: b.team!,
            openToward: (b.spawnX <= MAP_WIDTH * 0.5 ? 1 : -1) as 1 | -1,
          }))
      : isPveMode(mode)
        ? stallsForBalls(balls.filter((b) => !b.pveRole))
        : stallsForBalls(balls);
    potions.reset();
    rift.reset();
    polo.reset();
    brawl.reset();
    pitExecutions.clear();
    polo.step(0, balls, isRoyalPoloMode(mode));
    elapsedSec = 0;
    finishReason = '';
    openingChargeRemain = 0;
    hold = 'none';
    midpointAfterglow = false;
    altarX = CONTROL_POINT.x;
    altarContested = false;
    bellRamIcd = 0;
    bellPulseRemain = 0;
    bellPulseTeam = 'none';
    winner = null;
    now = 0;
    marks.length = 0;
    recent.length = 0;
    potionHeals.length = 0;
    extraHits.length = 0;
    knockouts.length = 0;
    bountyFloats.length = 0;
    for (const key of Object.keys(respawns)) {
      delete respawns[Number(key)];
    }
    for (const key of Object.keys(afterglows)) {
      delete afterglows[Number(key)];
    }
    if (isPveMode(mode)) {
      if (balls[0]) {
        resetBall(balls[0], openingInvincible, [balls[0]], mode);
      }
      const pveCtrl = activePve();
      pveCtrl.reset(balls);
      const pve0 = pveCtrl.snapshot(balls, 0);
      redScore = pve0.kills;
      blueScore = pve0.livesLeft;
      kofRedIdx = 0;
      kofBlueIdx = 0;
      kofBannerText = '';
      kofBannerRemain = 0;
    } else {
      kofRedIdx = 0;
      kofBlueIdx = 0;
      kofBannerText = '';
      kofBannerRemain = 0;
      if (isKofDuelMode(mode)) {
        if (!hasExplicitKofLineup) {
          const redHero = balls.find((b) => b.team === 'red')?.hero ?? 'hook';
          const blueHero = balls.find((b) => b.team === 'blue')?.hero;
          kofRedLineup = normalizeKofLineup(undefined, HERO_IDS, redHero);
          kofBlueLineup = buildOpponentKofLineup(blueHero, rng);
        }
        for (const ball of balls) {
          if (ball.team === 'red') {
            applyHeroArchetype(ball, kofRedLineup[0], { resetHp: true });
          } else if (ball.team === 'blue') {
            applyHeroArchetype(ball, kofBlueLineup[0], { resetHp: true });
          }
        }
        kofBannerText = `先锋对决：${heroZh(kofRedLineup[0])} VS ${heroZh(kofBlueLineup[0])}`;
        kofBannerRemain = 2.6;
      }
      for (const ball of balls) {
        resetBall(ball, openingInvincible, balls, mode);
      }
      if (isIronRoyaleMode(mode)) {
        getRoyale().reset(balls);
      }
      if (isIronRallyMode(mode)) {
        getRally().reset(balls);
      }
      bombTagSounds.length = 0;
      if (isBombTagMode(mode)) {
        getBombTag().reset(balls);
      }
      if (isRoyalPinballMode(mode)) {
        getPinball().reset(balls, pendingPinballSeedKey ? { seedKey: pendingPinballSeedKey } : undefined);
      }
      if (isRingTiltMode(mode)) {
        getRingTilt().reset(balls);
      }
    }
    syncBountyBalls();
  };

  applyReset();

  return {
    tick(
      dt: number,
      hits: readonly CollisionHit[],
      bellRamIds: readonly number[] = [],
      wallHitIds: readonly number[] = [],
      contactPairs: readonly [number, number][] = [],
    ): MatchEvent[] {
      if (phase === 'result') {
        return [];
      }
      const clockDt = Math.max(0, dt) * Math.max(0, clockScale);
      const before = recent.length;
      now += clockDt;
      if (phase === 'playing' || phase === 'overtime') {
        elapsedSec += clockDt;
        if (kofBannerRemain > 0) {
          kofBannerRemain = Math.max(0, kofBannerRemain - clockDt);
        }
      }

      if (isPveMode(mode)) {
        if (phase === 'countdown') {
          tickPhase(clockDt);
        } else if (phase === 'playing') {
          if (openingChargeRemain > 0) {
            openingChargeRemain = Math.max(0, openingChargeRemain - clockDt);
          }
          const pveCtrl = activePve();
          const pveOut = pveCtrl.tick(balls, clockDt, hits, elapsedSec);
          if (pveOut.extraHits.length > 0) {
            extraHits.push(...pveOut.extraHits);
          }
          if (pveOut.knockouts.length > 0) {
            knockouts.push(...pveOut.knockouts);
          }
          if (pveOut.floats.length > 0) {
            bountyFloats.push(...pveOut.floats);
          }
          for (const ev of pveOut.events) {
            pushEvent(ev);
          }
          const playerBall = balls[0];
          if (playerBall) {
            const rem = pveCtrl.respawnRemainOf(playerBall.id);
            if (rem > 0) {
              respawns[playerBall.id] = rem;
            } else {
              delete respawns[playerBall.id];
            }
            for (const grab of potions.tick([playerBall], elapsedSec, mode !== 'pveTutorial')) {
              const label = POTION_KIND_LABEL[grab.kind];
              if (grab.healed > 0) {
                potionHeals.push({
                  unitId: grab.ball.id,
                  amount: grab.healed,
                  x: grab.ball.x,
                  y: grab.ball.y,
                });
              }
              pushEvent({
                kind: 'potion',
                team: 'red',
                text:
                  grab.kind === 'heal'
                    ? `${grab.ball.label}拾取${label} +${Math.round(grab.healed)}`
                    : `${grab.ball.label}拾取${label}`,
              });
            }
          }
          const pveSnap = pveCtrl.snapshot(balls, elapsedSec);
          redKills = pveSnap.kills;
          redScore = pveSnap.kills;
          blueScore = pveSnap.livesLeft;
          timeLeft = Math.max(0, pveTimeLimitOf() - elapsedSec);
          if (pveOut.finished === 'win') {
            finish('red', pveOut.finishReason);
          } else if (pveOut.finished === 'lose') {
            finish('blue', pveOut.finishReason);
          }
        }
        return recent.slice(0, Math.max(0, recent.length - before));
      }

      processKnockouts(hits);
      const brawlOn =
        isArenaBrawlMode(mode) && (phase === 'playing' || phase === 'overtime');
      if (brawlOn) {
        brawl.onCombatHits(hits, balls, true);
        const brawlStep = brawl.step(
          clockDt,
          balls,
          true,
          (v) => {
            if (v.team === 'red' && v.teamSlot === 1 && brawlRookieTier === 'rookie') {
              const recentHit = latestEnemyMarkWithin(v, ARENA_BRAWL_ROOKIE_PLAYER_PIT_WINDOW_SEC);
              if (!recentHit) {
                return false;
              }
              return (
                v.stunRemain > 0 ||
                v.hookYankRemain > 0 ||
                v.waveSlamRemain > 0 ||
                v.hp <= v.maxHp * 0.45
              );
            }
            if (v.team === 'red' && v.teamSlot === 1 && brawlRookieTier === 'meadow') {
              return latestEnemyMarkWithin(v, ARENA_BRAWL_MEADOW_PLAYER_PIT_WINDOW_SEC) !== null;
            }
            return latestEnemyMarkWithin(v, ARENA_BRAWL_PIT_PUSH_WINDOW_SEC) !== null;
          },
        );
        for (const pe of brawlStep.pitEvents) {
          if (pe.hit.damage > 0 || pe.lethal) {
            extraHits.push(pe.hit);
          }
          if (pe.lethal) {
            pitExecutions.add(pe.ball.id);
            processKnockouts([pe.hit]);
          } else {
            bountyFloats.push({
              x: pe.ball.x,
              y: pe.ball.y + (pe.pit.side === 'north' ? 0.85 : -0.85),
              text: '烈焰灼退!',
              color: 0xff922b,
              scaleMul: 1.08,
            });
          }
        }
        for (const heal of brawlStep.heals) {
          potionHeals.push(heal);
        }
        for (const pick of brawlStep.pickups) {
          bountyFloats.push({
            x: pick.x,
            y: pick.y - 0.55,
            text:
              pick.kind === 'mega'
                ? `战意沸腾! 怒+${pick.ultGain} · 冷却-3s`
                : `战意+${pick.ultGain} · 冷却-1.5s`,
            color: pick.kind === 'mega' ? 0xffe066 : 0xffd43b,
            scaleMul: pick.kind === 'mega' ? 1.26 : 1.08,
          });
          if (pick.kind === 'mega') {
            pushEvent({
              kind: 'potion',
              team: pick.ball.team,
              text: `${pick.ball.label}夺得战意金球（怒气+${pick.ultGain} · 全技能-3s）`,
            });
          }
        }
      }
      tickRespawns(clockDt);
      tickMidpoint(clockDt, bellRamIds);

      const poloOn = isRoyalPoloMode(mode);
      if (poloOn) {
        const poloDt =
          phase === 'playing' || phase === 'overtime'
            ? Math.max(0, dt) * (clockScale > 0 ? 1 : 0)
            : 0;
        const goal = polo.step(poloDt, balls, true);
        if (goal) {
          if (goal.scoringTeam === 'red') {
            redGoals += 1;
          } else {
            blueGoals += 1;
          }
          const shotTag = goal.ownGoal ? '乌龙入网' : goal.powerShot ? '重枪破门' : '破门';
          pushEvent({
            kind: 'goal',
            team: goal.scoringTeam,
            points: 1,
            text: `${goal.scorerLabel}${shotTag}！红 ${redGoals} : ${blueGoals} 蓝`,
          });
          tryFinishByGoals();
        }
      } else {
        polo.step(0, balls, false);
      }

      const fieldOn =
        (isEightKill(mode) || (isLargeMapMode(mode) && !isIronRallyMode(mode))) &&
        (phase === 'playing' || phase === 'overtime');
      const riftOn = isEightKill(mode) && fieldOn && EIGHT_KILL_RIFT_ENABLED;
      if (fieldOn) {
        for (const grab of potions.tick(balls, elapsedSec, true)) {
          const label = POTION_KIND_LABEL[grab.kind];
          if (grab.healed > 0) {
            potionHeals.push({
              unitId: grab.ball.id,
              amount: grab.healed,
              x: grab.ball.x,
              y: grab.ball.y,
            });
          }
          const grabTeam = grab.ball.team;
          if (isBounty8Mode(mode) && grabTeam) {
            addScore(grabTeam, BOUNTY8_RELIC_POINTS, {
              kind: 'potion',
              team: grabTeam,
              points: BOUNTY8_RELIC_POINTS,
              text: `${grab.ball.label}夺得赏金圣物（${label}）+${BOUNTY8_RELIC_POINTS}赏金`,
            });
            bountyFloats.push({
              x: grab.ball.x,
              y: grab.ball.y,
              text: `圣物 +${BOUNTY8_RELIC_POINTS}`,
              color: 0xffe066,
              scaleMul: 1.2,
            });
            syncBountyBalls();
            tryFinishMultiMode();
          } else if (isFourTeamsMode(mode) && grabTeam) {
            addScore(grabTeam, 1, {
              kind: 'potion',
              team: grabTeam,
              points: 1,
              text: `${grab.ball.label}夺得皇庭圣物（${label}）+1分`,
            });
            tryFinishMultiMode();
          } else {
            pushEvent({
              kind: 'potion',
              team: grab.ball.team,
              text:
                grab.kind === 'heal'
                  ? `${grab.ball.label}捡到${label} +${Math.round(grab.healed)}`
                  : `${grab.ball.label}捡到${label}`,
            });
          }
        }
      } else {
        potions.tick(balls, elapsedSec, false);
      }

      const fireHits = tickFireRing(clockDt);
      if (fireHits.length > 0) {
        extraHits.push(...fireHits);
        processKnockouts(fireHits);
      }

      if (isIronRoyaleMode(mode) && (phase === 'playing' || phase === 'overtime')) {
        const playerId = balls.find((b) => b.team === 'red')?.id ?? (balls[0]?.id ?? -1);
        const royCtrl = getRoyale();
        const post = royCtrl.applyPostCombatHits(hits, balls, playerId);
        if (post.heals.length > 0) {
          potionHeals.push(...post.heals);
        }
        if (post.floats.length > 0) {
          bountyFloats.push(...post.floats);
        }
        if (post.extraHits.length > 0) {
          extraHits.push(...post.extraHits);
          processKnockouts(post.extraHits);
        }
        const royOut = royCtrl.tick(clockDt, elapsedSec, balls, playerId, wallHitIds);
        if (royOut.heals.length > 0) {
          potionHeals.push(...royOut.heals);
        }
        if (royOut.floats.length > 0) {
          bountyFloats.push(...royOut.floats);
        }
        if (royOut.toast) {
          pushEvent({ kind: 'phase', text: royOut.toast });
        }
        if (royOut.hits.length > 0) {
          extraHits.push(...royOut.hits);
          processKnockouts(royOut.hits);
        }
      }

      if (isIronRallyMode(mode)) {
        const playerBall = balls.find((b) => b.team === 'red') ?? balls[0] ?? null;
        const rCtrl = getRally();
        if (phase === 'countdown') {
          rCtrl.tickCountdown(clockDt, Math.max(0, timeLeft - clockDt), playerBall);
        } else if (phase === 'playing' || phase === 'overtime') {
          const playerId = playerBall?.id ?? -1;
          const huntFloats = rCtrl.applyPostCombatHits(hits, balls, playerId);
          if (huntFloats.length > 0) {
            bountyFloats.push(...huntFloats);
          }
          const rallyOut = rCtrl.tick(clockDt, elapsedSec, balls, playerId);
          if (rallyOut.floats.length > 0) {
            bountyFloats.push(...rallyOut.floats);
          }
          if (rallyOut.toast) {
            pushEvent({ kind: 'phase', text: rallyOut.toast });
          }
          if (rallyOut.hits.length > 0) {
            extraHits.push(...rallyOut.hits);
            processKnockouts(rallyOut.hits);
          }
          if (rallyOut.finishedWinner) {
            finish(rallyOut.finishedWinner, rallyOut.finishReason);
          }
        }
      }

      if (isBombTagMode(mode) && (phase === 'playing' || phase === 'overtime')) {
        const btOut = getBombTag().tick(clockDt, balls, hits, contactPairs, elapsedSec, {
          rookieProtect: brawlRookieTier === 'rookie' && !practice,
        });
        if (btOut.floats.length > 0) {
          bountyFloats.push(...btOut.floats);
        }
        for (const banner of btOut.banners) {
          pushEvent({ kind: 'phase', text: banner.text, team: banner.team });
        }
        if (btOut.sounds.length > 0) {
          bombTagSounds.push(...btOut.sounds);
        }
        for (const ko of btOut.knockouts) {
          knockouts.push({
            victimId: ko.victimId,
            victimLabel: ko.victimLabel,
            victimTeam: ko.victimTeam,
            x: ko.x,
            y: ko.y,
            sourceId: -1,
            sourceLabel: '炙焰火冠',
            bountyShutdown: false,
            killerStreak: 0,
          });
        }
        if (btOut.ended) {
          const btSnap = getBombTag().snapshot(balls);
          const reason = btSnap.playerEliminated
            ? `火冠引爆淘汰（第 ${btSnap.playerRank} 名）`
            : '最后幸存夺魁！';
          finish(btOut.winnerTeam ?? 'red', reason);
        }
      }

      if (isRoyalPinballMode(mode) && (phase === 'playing' || phase === 'overtime')) {
        const pbOut = getPinball().tick(clockDt, elapsedSec, balls, wallHitIds);
        if (pbOut.floats.length > 0) {
          bountyFloats.push(...pbOut.floats);
        }
        if (pbOut.toast) {
          pushEvent({ kind: 'phase', text: pbOut.toast, team: 'red' });
        }
        if (pbOut.extraTimeSec > 0) {
          timeLeft += pbOut.extraTimeSec;
        }
        const pbSnap = getPinball().snapshot(elapsedSec, balls);
        redScore = pbSnap.score;
        blueScore = pbSnap.riders.find((r) => !r.isPlayer)?.score ?? 0;
      }

      if (isRingTiltMode(mode) && (phase === 'playing' || phase === 'overtime')) {
        const rtOut = getRingTilt().tick(clockDt, timeLeft, elapsedSec, balls);
        if (rtOut.floats.length > 0) {
          bountyFloats.push(...rtOut.floats);
        }
        if (rtOut.toast) {
          pushEvent({ kind: 'phase', text: rtOut.toast });
        }
        const rtSnap = getRingTilt().snapshot(balls);
        redScore = rtSnap.playerScore;
        blueScore = rtSnap.riders.find((r) => !r.isPlayer)?.score ?? 0;
      }

      const riftHits = rift.tick(clockDt, balls, elapsedSec, now, riftOn);
      extraHits.push(...riftHits);
      processKnockouts(riftHits);
      tickPhase(clockDt);
      if (phase === 'playing' && openingChargeRemain > 0) {
        openingChargeRemain = Math.max(0, openingChargeRemain - clockDt);
      }
      return recent.slice(0, Math.max(0, recent.length - before));
    },
    skipOpening,
    poloField: () => polo,
    setRallyBestGhost(ghost: readonly RallyGhostPoint[] | null): void {
      pendingRallyBestGhost = ghost;
      if (rallyCtrl) {
        rallyCtrl.setBestGhost(ghost);
      }
    },
    setPinballBestGhost(ghost: readonly RallyGhostPoint[] | null): void {
      pendingPinballBestGhost = ghost;
      if (pinballCtrl) {
        pinballCtrl.setBestGhost(ghost);
      }
    },
    setPinballSeedKey(seedKey?: string): void {
      pendingPinballSeedKey = seedKey;
    },
    takePinballSoundEvents(): PinballSoundEvent[] {
      return isRoyalPinballMode(mode) ? getPinball().takeSoundEvents() : [];
    },
    royalPinballBotContext(): PinballBotContext | null {
      return isRoyalPinballMode(mode) ? getPinball().toBotContext() : null;
    },
    getPinballPlayerTelemetry() {
      if (!pinballCtrl) {
        return null;
      }
      return pinballCtrl.getPlayerRunTelemetry();
    },
    takeRingTiltSoundEvents(): RingTiltSoundEvent[] {
      return isRingTiltMode(mode) ? getRingTilt().takeSoundEvents() : [];
    },
    ringTiltBotContext(): RingTiltBotContext | null {
      return isRingTiltMode(mode) ? getRingTilt().toBotContext() : null;
    },
    getRingTiltPlayerTelemetry() {
      if (!ringTiltCtrl) {
        return null;
      }
      return ringTiltCtrl.getPlayerRunTelemetry();
    },
    takeRallySoundEvents(): RallySoundEvent[] {
      return isIronRallyMode(mode) ? getRally().takeSoundEvents() : [];
    },
    takeBombTagSoundEvents(): BombTagSoundEvent[] {
      const out = bombTagSounds.slice();
      bombTagSounds.length = 0;
      return out;
    },
    bombTagBotContext(): BombTagBotContext | null {
      return isBombTagMode(mode) ? getBombTag().toBotContext(balls) : null;
    },
    getRallyPlayerTelemetry(): {
      finishSec: number | null;
      bestLapSec: number | null;
      ghost: RallyGhostPoint[];
    } {
      if (!rallyCtrl) {
        return { finishSec: null, bestLapSec: null, ghost: [] };
      }
      return rallyCtrl.getPlayerRunTelemetry();
    },
    chooseRoyaleDraft(index: 0 | 1 | 2): RoyalePerkDef | null {
      if (!isIronRoyaleMode(mode)) {
        return null;
      }
      const playerBall = balls.find((b) => b.team === 'red') ?? balls[0] ?? null;
      const chosen = getRoyale().chooseDraftOption(index, playerBall);
      if (chosen && playerBall) {
        bountyFloats.push({
          x: playerBall.x,
          y: playerBall.y - 1.0,
          text: `进化·${chosen.name}!`,
          color: chosen.rarity === 'legendary' ? 0xfbbf24 : chosen.rarity === 'epic' ? 0xc084fc : 0x60a5fa,
          scaleMul: chosen.rarity === 'legendary' ? 1.35 : 1.18,
        });
      }
      return chosen;
    },
    tickRoyaleDraft(rawDt: number): RoyalePerkDef | null {
      if (!isIronRoyaleMode(mode) || phase === 'result') {
        return null;
      }
      const playerBall = balls.find((b) => b.team === 'red') ?? balls[0] ?? null;
      const autoChosen = getRoyale().tickDraftTimer(rawDt, playerBall);
      if (autoChosen && playerBall) {
        bountyFloats.push({
          x: playerBall.x,
          y: playerBall.y - 1.0,
          text: `自动进化·${autoChosen.name}`,
          color: autoChosen.rarity === 'legendary' ? 0xfbbf24 : autoChosen.rarity === 'epic' ? 0xc084fc : 0x60a5fa,
          scaleMul: 1.16,
        });
      }
      return autoChosen;
    },
    isRoyaleSlowMo: (): boolean => isIronRoyaleMode(mode) && phase !== 'result' && getRoyale().isDraftSlowMoActive(),
    pveGateBarrierX: () => (isPveMode(mode) ? activePve().gateBarrierX() : null),
    debugForcePveAct: (nextAct: PveActId) => {
      if (isPveMode(mode)) {
        activePve().debugForceAct(balls, nextAct);
      }
    },
    takePotionHeals(): HealPulse[] {
      const out = potionHeals.slice();
      potionHeals.length = 0;
      return out;
    },
    takeExtraHits(): CollisionHit[] {
      const out = extraHits.slice();
      extraHits.length = 0;
      return out;
    },
    takeKnockouts(): KnockoutNotice[] {
      const out = knockouts.slice();
      knockouts.length = 0;
      return out;
    },
    takeBountyFloats(): BountyFloatNotice[] {
      const out = bountyFloats.slice();
      bountyFloats.length = 0;
      return out;
    },
    replaceRoster(nextBalls: readonly BallBody[]): void {
      origSpawns.clear();
      balls.splice(0, balls.length, ...nextBalls);
      for (const ball of balls) {
        origSpawns.set(ball.id, { x: ball.spawnX, y: ball.spawnY });
      }
      syncBountyBalls();
    },
    setMode(next: MatchModeId): void {
      mode = next;
      setLargeArenaEnabled(isLargeMapMode(next));
      setIronRallyTrackEnabled(isIronRallyMode(next));
      setPinballTableWallEnabled(isRoyalPinballMode(next));
      if (!hasModeSkillHook(next)) {
        clearNonCombatSkillHandler();
      }
    },
    setKofLineups(
      red: readonly [HeroId, HeroId, HeroId],
      blue?: readonly [HeroId, HeroId, HeroId],
    ): void {
      hasExplicitKofLineup = true;
      kofRedLineup = [red[0], red[1], red[2]];
      kofBlueLineup = blue ? [blue[0], blue[1], blue[2]] : buildOpponentKofLineup(undefined, rng);
    },
    setPractice(next: boolean): void {
      practice = !!next;
    },
    setArenaBrawlRookieTier(tier: ArenaBrawlRookieTier): void {
      brawlRookieTier = tier;
    },
    reset(): void {
      applyReset();
    },
    snapshot(): MatchSnapshot {
      const pveOn = isPveMode(mode);
      const isEightMp =
        (isEightKill(mode) &&
          phase === 'playing' &&
          (redKills >= EIGHT_KILL_MATCH_POINT || blueKills >= EIGHT_KILL_MATCH_POINT)) ||
        (isArenaBrawlMode(mode) &&
          phase === 'playing' &&
          (redKills >= ARENA_BRAWL_MATCH_POINT || blueKills >= ARENA_BRAWL_MATCH_POINT)) ||
        (isKofDuelMode(mode) &&
          phase === 'playing' &&
          (redKills >= KOF_DUEL_MATCH_POINT || blueKills >= KOF_DUEL_MATCH_POINT));
      const isPoloMp =
        isRoyalPoloMode(mode) &&
        ((phase === 'playing' &&
          (redGoals >= POLO_MATCH_POINT || blueGoals >= POLO_MATCH_POINT)) ||
          phase === 'overtime');
      const board = pveOn ? [] : syncBountyBalls();
      const topScore = board[0]?.score ?? 0;
      const rallyPlayerId = balls.find((b) => b.team === 'red')?.id ?? (balls[0]?.id ?? -1);
      const rallySnap = isIronRallyMode(mode) ? getRally().snapshot(balls, rallyPlayerId, elapsedSec) : null;
      const isMultiMp =
        !pveOn &&
        !isIronRallyMode(mode) &&
        !isIronRoyaleMode(mode) &&
        isLargeMapMode(mode) &&
        phase === 'playing' &&
        topScore >= multiScoreLimitOf() - (isBounty8Mode(mode) ? 40 : 2);
      const isRallyMp =
        Boolean(rallySnap) &&
        phase === 'playing' &&
        (rallySnap!.graceActive || rallySnap!.riders.some((r) => r.lap >= rallySnap!.totalLaps));
      const isControlMp =
        isControlPointMode(mode) &&
        (phase === 'playing' || phase === 'overtime') &&
        Math.abs(altarProgress()) >= 0.85;
      const selfEntry = board.find((s) => s.isPlayerTeam);
      return {
        phase,
        timeLeft,
        suddenDeath,
        mode,
        redScore,
        blueScore,
        redKills,
        blueKills,
        redGoals,
        blueGoals,
        redBreakScore,
        blueBreakScore,
        redHoldScore,
        blueHoldScore,
        elapsedSec,
        finishReason,
        midpoint: hold,
        midpointAfterglow,
        altar: isControlPointMode(mode)
          ? {
              x: altarX,
              y: CONTROL_POINT.y,
              radius: CONTROL_POINT.radius,
              bellRadius: ALTAR_BELL_RADIUS,
              minX: ALTAR_MIN_X,
              maxX: ALTAR_MAX_X,
              progress: altarProgress(),
              pushing: hold,
              contested: altarContested,
              bellPulseRemain,
              bellPulseTeam,
            }
          : null,
        matchPoint: isEightMp || isPoloMp || isMultiMp || isRallyMp || isControlMp,
        winner,
        events: [...recent],
        respawns: { ...respawns },
        stallsOn: phase === 'countdown',
        stalls: phase === 'countdown' ? openingStalls.map((fence) => ({ ...fence })) : [],
        openingChargeRemain,
        skillsLocked: phase === 'countdown' || openingChargeRemain > 0,
        potion: potions.snapshot(),
        potionWarn: potions.warningSnapshot(),
        poloBall: polo.snapshot(),
        poloBurst: polo.burstSnapshot(),
        arenaBrawl: brawl.snapshot(isArenaBrawlMode(mode)),
        kofDuel: isKofDuelMode(mode)
          ? {
              redLineup: kofRedLineup,
              blueLineup: kofBlueLineup,
              redIndex: kofRedIdx,
              blueIndex: kofBlueIdx,
              redDefeated: Math.min(KOF_DUEL_WIN_KILLS, blueKills),
              blueDefeated: Math.min(KOF_DUEL_WIN_KILLS, redKills),
              roundNum: Math.min(5, redKills + blueKills + 1),
              bannerText: kofBannerRemain > 0 ? kofBannerText : '',
              bannerRemain: kofBannerRemain,
            }
          : null,
        ironRoyale: isIronRoyaleMode(mode)
          ? getRoyale().snapshot(balls, rallyPlayerId, elapsedSec)
          : null,
        ironRally: rallySnap,
        bombTag: isBombTagMode(mode) ? getBombTag().snapshot(balls) : null,
        royalPinball: isRoyalPinballMode(mode) ? getPinball().snapshot(elapsedSec, balls) : null,
        ringTilt: isRingTiltMode(mode) ? getRingTilt().snapshot(balls) : null,
        rift: rift.snapshot(),
        standings: pveOn ? undefined : board,
        fireRing: computeFireRing(),
        pve: pveOn ? activePve().snapshot(balls, elapsedSec) : null,
        playerRank: selfEntry?.rank ?? 1,
        matchId,
        practice,
      };
    },
    debugAddScore(team: TeamId, points: number): void {
      if (phase === 'result') {
        return;
      }
      if (isLargeMapMode(mode)) {
        const floor = isBounty8Mode(mode) ? BOUNTY8_MIN_GOLD : 0;
        const cur = teamScores[team] ?? (isBounty8Mode(mode) ? BOUNTY8_INIT_GOLD : 0);
        const delta = points < 0 ? Math.max(points, floor - cur) : points;
        if (delta === 0) {
          return;
        }
        addScore(team, delta, {
          kind: 'score',
          team,
          points: delta,
          text: `调试 ${TEAM_META[team].short} ${delta > 0 ? '+' : ''}${delta}`,
        });
        syncBountyBalls();
        tryFinishMultiMode();
        return;
      }
      if (isRoyalPoloMode(mode)) {
        if (points < 0) {
          const current = team === 'red' ? redGoals : blueGoals;
          points = Math.max(points, -current);
        }
        if (points === 0) {
          return;
        }
        if (team === 'red') {
          redGoals += points;
        } else {
          blueGoals += points;
        }
        pushEvent({
          kind: 'goal',
          team,
          points,
          text: `调试 ${team === 'red' ? '红' : '蓝'} ${points > 0 ? '+' : ''}${points}球`,
        });
        tryFinishByGoals();
        return;
      }
      if (isEightKill(mode) || isArenaBrawlMode(mode) || isKofDuelMode(mode)) {
        if (points < 0) {
          const current = team === 'red' ? redKills : blueKills;
          points = Math.max(points, -current);
        }
        if (points === 0) {
          return;
        }
        if (team === 'red') {
          redKills += points;
        } else {
          blueKills += points;
        }
        if (isArenaBrawlMode(mode) || isKofDuelMode(mode)) {
          redScore = redKills;
          blueScore = blueKills;
        }
        if (isKofDuelMode(mode)) {
          kofBlueIdx = Math.min(2, Math.max(0, redKills)) as KofSlotIndex;
          kofRedIdx = Math.min(2, Math.max(0, blueKills)) as KofSlotIndex;
        }
        pushEvent({
          kind: 'score',
          team,
          points,
          text: `调试 ${team === 'red' ? '红' : '蓝'} ${points > 0 ? '+' : ''}${points}杀`,
        });
        if (phase === 'overtime') {
          tryFinishOtKill();
          return;
        }
        tryFinishByKills();
        return;
      }
      if (isControlPointMode(mode)) {
        if (points < 0) {
          const current = team === 'red' ? redScore : blueScore;
          points = Math.max(points, -current);
        }
        if (points === 0) {
          return;
        }
        const shift = (team === 'red' ? 1 : -1) * (points / MATCH_SCORE_LIMIT) * ALTAR_RAIL_HALF_SPAN;
        altarX = Math.max(ALTAR_MIN_X, Math.min(ALTAR_MAX_X, altarX + shift));
        syncAltarScores();
        pushEvent({
          kind: 'score',
          team,
          points,
          text: `调试 ${team === 'red' ? '红' : '蓝'}推进 ${points > 0 ? '+' : ''}${points}%`,
        });
        tryFinishByAltar();
        return;
      }
      if (points < 0) {
        const current = team === 'red' ? redScore : blueScore;
        points = Math.max(points, -current);
      }
      if (points === 0) {
        return;
      }
      addScore(team, points, {
        kind: 'score',
        team,
        points,
        text: `调试 ${team === 'red' ? '红' : '蓝'} ${points > 0 ? '+' : ''}${points}`,
      });
      tryFinishByScore();
    },
    debugAdvance(sec: number): void {
      let left = Math.max(0, sec);
      while (left > 0 && phase !== 'result') {
        const step = Math.min(0.25, left);
        this.tick(step, []);
        left -= step;
      }
    },
    debugJumpClock(sec: number): void {
      if (phase === 'result' || suddenDeath) {
        return;
      }
      timeLeft = Math.max(0.05, sec);
    },
    debugForceRespawn(): number {
      let n = 0;
      for (const ball of balls) {
        if (ball.inPlay) {
          continue;
        }
        respawnBall(ball);
        n += 1;
      }
      if (n > 0) {
        pushEvent({ kind: 'phase', text: `调试 立即回场 ×${n}` });
      }
      return n;
    },
  };
}

export type MatchSession = ReturnType<typeof createMatchSession>;
