import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from '../arenaBounds';
import type { BallBody, TeamId } from '../ballBody';
import type { BombTagController } from '../bombTagShared';
import type { IronRallyController } from '../ironRallyShared';
import type { IronRoyaleController } from '../ironRoyaleShared';
import {
  isBombTagMode,
  isBounty8Mode,
  isFourTeamsMode,
  isIronRallyMode,
  isIronRoyaleMode,
  isRingTiltMode,
  isRoyalPinballMode,
  type MatchModeId,
} from '../matchMode';
import { RING_TILT_TEAM_IDS, type RingTiltController } from '../ringTiltShared';
import { PINBALL_TEAM_IDS, type RoyalPinballController } from '../royalPinballShared';
import { royalePerkCount } from '../royalePerks';
import { BOUNTY8_TEAM_IDS, FOUR_TEAM_IDS, TEAM_META } from '../teamMeta';
import {
  BOUNTY8_INIT_GOLD,
  BOUNTY8_MIN_GOLD,
  FIRE_RING_END_SEC,
  FIRE_RING_MAX_RADIUS,
  FIRE_RING_MIN_RADIUS,
  FIRE_RING_START_SEC,
  bountyTierStarsForGold,
  type FireRingSnapshot,
  type MatchPhase,
  type StandingEntry,
} from './types';

export type StandingsContext = {
  balls: readonly BallBody[];
  mode: MatchModeId;
  elapsedSec: number;
  teamScores: Record<TeamId, number>;
  teamKills: Record<TeamId, number>;
  teamHp: (team: TeamId) => number;
  getRally: () => IronRallyController;
  getPinball: () => RoyalPinballController;
  getRingTilt: () => RingTiltController;
  getBombTag: () => BombTagController;
  getRoyale: () => IronRoyaleController;
};

export function activeTeamsForMatch(balls: readonly BallBody[], mode: MatchModeId): TeamId[] {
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
}

export function computeMatchStandings(ctx: StandingsContext): StandingEntry[] {
  const { balls, mode, elapsedSec, teamScores, teamKills, teamHp } = ctx;
  const teams = activeTeamsForMatch(balls, mode);
  if (isIronRallyMode(mode)) {
    const entries = teams.map((team, idx) => {
      const member = balls.find((b) => b.team === team);
      const st = ctx.getRally().riderStatusOf(team);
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
    const pbSnap = ctx.getPinball().snapshot(elapsedSec, balls);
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
    const rtSnap = ctx.getRingTilt().snapshot(balls);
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
    const btSnap = ctx.getBombTag().snapshot(balls);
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
    const royale = ctx.getRoyale();
    const entries = teams.map((team) => {
      const member = balls.find((b) => b.team === team);
      const eliminated = royale.isTeamEliminated(team);
      const placement = royale.placementOf(team);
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
}

/** 将八骑赏金的实时单轨赏金与当前名次同步至每位骑手头顶，保证所见即所得。 */
export function syncBountyBallsOnBoard(
  balls: readonly BallBody[],
  mode: MatchModeId,
  teamScores: Record<TeamId, number>,
  board: StandingEntry[],
): StandingEntry[] {
  if (!isBounty8Mode(mode)) {
    for (const ball of balls) {
      ball.bountyGold = 0;
      ball.bountyRank = 0;
      ball.bountyStars = 0;
    }
    return board;
  }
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
}

export function computeMatchFireRing(
  mode: MatchModeId,
  phase: MatchPhase,
  elapsedSec: number,
  getRoyale: () => IronRoyaleController,
): FireRingSnapshot | null {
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
  const t = Math.max(
    0,
    Math.min(1, (elapsedSec - FIRE_RING_START_SEC) / (FIRE_RING_END_SEC - FIRE_RING_START_SEC)),
  );
  const radius = FIRE_RING_MAX_RADIUS - (FIRE_RING_MAX_RADIUS - FIRE_RING_MIN_RADIUS) * t;
  return { cx, cy, radius, maxRadius: FIRE_RING_MAX_RADIUS, active: true };
}
