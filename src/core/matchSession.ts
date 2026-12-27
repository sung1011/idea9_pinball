import { resolveRng } from './rng';
import {
  arenaCenter,
  setLargeArenaEnabled,
} from './arenaBounds';
import {
  applyHeroArchetype,
  clearKitAuras,
  clearPotionBuffs,
  grantInvincible,
  type BallBody,
  type TeamId,
} from './ballBody';
import { breakHookBrakeConvoyFor } from './hookBrakeConvoy';
import { applyHpLoss } from './hpLoss';
import { ALL_TEAM_IDS, TEAM_META } from './teamMeta';
import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import type { CollisionHit } from './collisionDamage';
import {
  ALTAR_MAX_X,
  ALTAR_MIN_X,
  ALTAR_RAIL_HALF_SPAN,
  CONTROL_POINT,
  DEBUG_CLOCK_SCALE,
  EIGHT_KILL_LIMIT,
  EIGHT_KILL_MATCH_POINT,
  EIGHT_KILL_RIFT_ENABLED,
  MAP_HEIGHT,
  MAP_WIDTH,
  MATCH_COUNTDOWN_SEC,
  MATCH_OVERTIME_SEC,
  MATCH_PLAY_SEC,
  MATCH_SCORE_LIMIT,
  OPENING_CHARGE_SEC,
  POLO_GOAL_LIMIT,
  POLO_MATCH_POINT,
  POLO_PLAY_SEC,
  RESPAWN_SEC,
  SPAWN_INVINCIBLE_SEC,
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
  type BombTagBotContext,
  type BombTagController,
  type BombTagSoundEvent,
} from './bombTagShared';
import {
  ROYALE_PLAY_MAX_SEC,
  type IronRoyaleController,
} from './ironRoyaleShared';
import {
  RALLY_PLAY_SEC,
  type IronRallyController,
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
  pinballGradeForScore,
  type PinballBotContext,
  type PinballSoundEvent,
  type RoyalPinballController,
} from './royalPinballShared';
import {
  RING_TILT_PLAY_SEC,
  type RingTiltBotContext,
  type RingTiltController,
  type RingTiltSoundEvent,
} from './ringTiltShared';
import type { PveChapter1Controller } from './pveChapterTypes';
import { setIronRallyTrackEnabled, setPinballTableWallEnabled } from './wallBounce';
import type { RoyalePerkDef } from './royalePerks';
import {
  buildOpponentKofLineup,
  KOF_CHALLENGER_START_ULT,
  KOF_DUEL_MATCH_POINT,
  KOF_DUEL_PLAY_SEC,
  KOF_DUEL_WIN_KILLS,
  KOF_RELAY_DELAY_SEC,
  kofSlotLabel,
  normalizeKofLineup,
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
} from './arenaBrawl';
import type { PveActId } from './pveTypes';
import type { HealPulse } from './combatFloat';
import { snapChargeFacing } from './openingCharge';
import { createPoloField } from './poloBall';
import { createPotionField, POTION_KIND_LABEL } from './potionField';
import { createRiftHazard } from './riftHazard';
import { stallsForBalls, type StallFence } from './stallFences';
import { clearHookBleeds } from './hookBleed';
import {
  BOUNTY8_ASSIST_GOLD,
  BOUNTY8_BASE_KILL_GOLD,
  BOUNTY8_BASE_STARS,
  BOUNTY8_ELO_K,
  BOUNTY8_ELO_SCALE,
  BOUNTY8_INIT_GOLD,
  BOUNTY8_KILL_HEAL,
  BOUNTY8_KILL_SPEED_SEC,
  BOUNTY8_KILL_ULT,
  BOUNTY8_LOSS_RATIO,
  BOUNTY8_MAX_STARS,
  BOUNTY8_MIN_GOLD,
  BOUNTY8_PLAY_SEC,
  BOUNTY8_RELIC_POINTS,
  BOUNTY8_SCORE_LIMIT,
  BOUNTY8_SHUTDOWN_HEAL,
  BOUNTY8_SHUTDOWN_SPEED_SEC,
  BOUNTY8_SHUTDOWN_ULT,
  FIRE_RING_END_SEC,
  FIRE_RING_MAX_RADIUS,
  FIRE_RING_MIN_RADIUS,
  FIRE_RING_START_SEC,
  FIRE_RING_TICK_DAMAGE,
  FIRE_RING_TICK_SEC,
  FOUR_TEAMS_PLAY_SEC,
  FOUR_TEAMS_SCORE_LIMIT,
  bountyTierStarsForGold,
  computeEloBountyExchange,
  countTeamInPoint,
  findAssistSource,
  findBountyCoHunter,
  inControlPoint,
  midpointHold,
  type AltarSnapshot,
  type BountyFloatNotice,
  type DamageMark,
  type EloBountyExchange,
  type FireRingSnapshot,
  type KnockoutNotice,
  type MatchConfig,
  type MatchEvent,
  type MatchPhase,
  type MatchSnapshot,
  type MatchWinner,
  type MidpointHold,
  type StandingEntry,
} from './match/types';
import {
  allocMatchId,
  createMatchRoster,
  createRosterForMode,
  facingTowardPoint,
  pickMatchRosterKits,
  resetBall,
  type MatchRosterKitOpts,
  type MatchRosterKits,
} from './match/rosterFactory';
import { createAltarEngine } from './match/altarEngine';
import {
  latestEnemyMarkWithin,
  processMatchKnockouts,
} from './match/knockoutResolver';
import {
  computeMatchFireRing,
  computeMatchStandings,
  syncBountyBallsOnBoard,
} from './match/standings';

export {
  BOUNTY8_ASSIST_GOLD,
  BOUNTY8_BASE_KILL_GOLD,
  BOUNTY8_BASE_STARS,
  BOUNTY8_ELO_K,
  BOUNTY8_ELO_SCALE,
  BOUNTY8_INIT_GOLD,
  BOUNTY8_KILL_HEAL,
  BOUNTY8_KILL_SPEED_SEC,
  BOUNTY8_KILL_ULT,
  BOUNTY8_LOSS_RATIO,
  BOUNTY8_MAX_STARS,
  BOUNTY8_MIN_GOLD,
  BOUNTY8_PLAY_SEC,
  BOUNTY8_RELIC_POINTS,
  BOUNTY8_SCORE_LIMIT,
  BOUNTY8_SHUTDOWN_HEAL,
  BOUNTY8_SHUTDOWN_SPEED_SEC,
  BOUNTY8_SHUTDOWN_ULT,
  FIRE_RING_END_SEC,
  FIRE_RING_MAX_RADIUS,
  FIRE_RING_MIN_RADIUS,
  FIRE_RING_START_SEC,
  FIRE_RING_TICK_DAMAGE,
  FIRE_RING_TICK_SEC,
  FOUR_TEAMS_PLAY_SEC,
  FOUR_TEAMS_SCORE_LIMIT,
  bountyTierStarsForGold,
  computeEloBountyExchange,
  countTeamInPoint,
  createMatchRoster,
  createRosterForMode,
  findAssistSource,
  findBountyCoHunter,
  inControlPoint,
  midpointHold,
  pickMatchRosterKits,
  type AltarSnapshot,
  type BountyFloatNotice,
  type EloBountyExchange,
  type FireRingSnapshot,
  type KnockoutNotice,
  type MatchConfig,
  type MatchEvent,
  type MatchPhase,
  type MatchRosterKitOpts,
  type MatchRosterKits,
  type MatchSnapshot,
  type MatchWinner,
  type MidpointHold,
  type StandingEntry,
};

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
  const rng = resolveRng({ random: config.random, seed: config.seed });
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
  const altar = createAltarEngine();
  let winner: MatchWinner = null;
  let now = 0;
  const respawns: Record<number, number> = {};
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

  const computeStandings = (): StandingEntry[] =>
    computeMatchStandings({
      balls,
      mode,
      elapsedSec,
      teamScores,
      teamKills,
      teamHp,
      getRally,
      getPinball,
      getRingTilt,
      getBombTag,
      getRoyale,
    });

  /** 将八骑赏金的实时单轨赏金与当前名次同步至每位骑手头顶，保证所见即所得。 */
  const syncBountyBalls = (): StandingEntry[] =>
    syncBountyBallsOnBoard(balls, mode, teamScores, computeStandings());

  const computeFireRing = (): FireRingSnapshot | null =>
    computeMatchFireRing(mode, phase, elapsedSec, getRoyale);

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

  const altarProgress = (): number => altar.progress();

  const syncAltarScores = (): void => {
    const pair = altar.computeScorePair();
    redScore = pair.redScore;
    blueScore = pair.blueScore;
    teamScores.red = redScore;
    teamScores.blue = blueScore;
    redHoldScore = redScore;
    blueHoldScore = blueScore;
    redBreakScore = 0;
    blueBreakScore = 0;
  };

  const tryFinishByAltar = (): boolean => {
    if (!isControlPointMode(mode) || suddenDeath) {
      return false;
    }
    const targetRatio = Math.max(0.05, Math.min(1, scoreLimit / MATCH_SCORE_LIMIT));
    const prog = altarProgress();
    if (prog >= targetRatio - 1e-6) {
      if (targetRatio >= 1 - 1e-6) {
        altar.setX(ALTAR_MAX_X);
      }
      syncAltarScores();
      finish('red', '圣坛推抵终线');
      return true;
    }
    if (prog <= -targetRatio + 1e-6) {
      if (targetRatio >= 1 - 1e-6) {
        altar.setX(ALTAR_MIN_X);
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
      const dx = altar.getX() - CONTROL_POINT.x;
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
    altar.clearAfterglow(ball.id);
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
    altar.clearAfterglow(ball.id);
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

  const processKnockouts = (hits: readonly CollisionHit[]): void => {
    processMatchKnockouts(
      {
        balls,
        mode,
        phase,
        suddenDeath,
        now,
        elapsedSec,
        marks,
        teamScores,
        teamKills,
        respawns,
        pitExecutions,
        potionHeals,
        knockouts,
        bountyFloats,
        getRedKills: () => redKills,
        getBlueKills: () => blueKills,
        addRedKills: (delta) => {
          redKills += delta;
        },
        addBlueKills: (delta) => {
          blueKills += delta;
        },
        setRedScore: (nextVal) => {
          redScore = nextVal;
        },
        setBlueScore: (nextVal) => {
          blueScore = nextVal;
        },
        setTeamScore,
        addScore,
        parkOut,
        pushEvent,
        finish,
        computeStandings,
        syncBountyBalls,
        tryFinishMultiMode,
        tryFinishByKills,
        tryFinishOtKill,
        getRally,
        getRingTilt,
        getPinball,
        getRoyale,
        onBrawlKnockoutDrop: (x, y, victimId, guaranteed) =>
          brawl.onKnockoutDrop(x, y, victimId, guaranteed),
        advanceKofSlot: (victimTeam) => {
          if (victimTeam === 'red') {
            kofRedIdx = Math.min(2, kofRedIdx + 1) as KofSlotIndex;
            return { nextSlot: kofRedIdx, nextHero: kofRedLineup[kofRedIdx] };
          }
          kofBlueIdx = Math.min(2, kofBlueIdx + 1) as KofSlotIndex;
          return { nextSlot: kofBlueIdx, nextHero: kofBlueLineup[kofBlueIdx] };
        },
        setKofBanner: (text, remain) => {
          kofBannerText = text;
          kofBannerRemain = remain;
        },
      },
      hits,
    );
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

  const tickMidpoint = (dt: number, bellRamIds: readonly number[] = []): void => {
    altar.tickMidpoint(dt, bellRamIds, {
      balls,
      mode,
      phase,
      suddenDeath,
      bountyFloats,
      pushEvent,
      syncAltarScores,
      tryFinishByAltar,
    });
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
        if (Math.abs(altar.getX() - CONTROL_POINT.x) > 0.04) {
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
        if (Math.abs(altar.getX() - CONTROL_POINT.x) > 0.04) {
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
    altar.reset();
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
              const recentHit = latestEnemyMarkWithin(
                marks,
                balls,
                v,
                now,
                ARENA_BRAWL_ROOKIE_PLAYER_PIT_WINDOW_SEC,
              );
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
              return (
                latestEnemyMarkWithin(
                  marks,
                  balls,
                  v,
                  now,
                  ARENA_BRAWL_MEADOW_PLAYER_PIT_WINDOW_SEC,
                ) !== null
              );
            }
            return (
              latestEnemyMarkWithin(
                marks,
                balls,
                v,
                now,
                ARENA_BRAWL_PIT_PUSH_WINDOW_SEC,
              ) !== null
            );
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
        midpoint: altar.getHold(),
        midpointAfterglow: altar.isAfterglow(),
        altar: altar.toSnapshot(mode),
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
        altar.shiftBy(shift);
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

