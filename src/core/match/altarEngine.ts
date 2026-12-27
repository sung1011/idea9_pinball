import type { BallBody } from '../ballBody';
import {
  ALTAR_BELL_RADIUS,
  ALTAR_BELL_RAM_ICD,
  ALTAR_BELL_RAM_SHIFT,
  ALTAR_MAX_X,
  ALTAR_MIN_X,
  ALTAR_PUSH_SPEED_DUO,
  ALTAR_PUSH_SPEED_SOLO,
  ALTAR_RAIL_HALF_SPAN,
  CONTROL_AFTERGLOW_SEC,
  CONTROL_POINT,
} from '../constants';
import {
  isArenaBrawlMode,
  isControlPointMode,
  isEightKill,
  isKofDuelMode,
  isLargeMapMode,
  isRoyalPoloMode,
  type MatchModeId,
} from '../matchMode';
import {
  countTeamInPoint,
  inControlPoint,
  midpointHold,
  type AltarSnapshot,
  type BountyFloatNotice,
  type MatchEvent,
  type MatchPhase,
  type MidpointHold,
} from './types';

export type AltarTickHooks = {
  balls: readonly BallBody[];
  mode: MatchModeId;
  phase: MatchPhase;
  suddenDeath: boolean;
  bountyFloats: BountyFloatNotice[];
  pushEvent: (event: MatchEvent) => void;
  syncAltarScores: () => void;
  tryFinishByAltar: () => boolean;
};

export type AltarEngine = {
  reset: () => void;
  clearAfterglow: (ballId: number) => void;
  getX: () => number;
  setX: (nextX: number) => void;
  shiftBy: (delta: number) => void;
  getHold: () => MidpointHold;
  isAfterglow: () => boolean;
  progress: () => number;
  computeScorePair: () => { redScore: number; blueScore: number };
  nudgeBallsFromBell: (balls: readonly BallBody[]) => void;
  tickMidpoint: (dt: number, bellRamIds: readonly number[], hooks: AltarTickHooks) => void;
  toSnapshot: (mode: MatchModeId) => AltarSnapshot | null;
};

/** 圣坛推车与中央铜钟柱状态机：管理圣坛轨道坐标、掠阵余温、双骑加速与撞钟寸进。 */
export function createAltarEngine(): AltarEngine {
  let hold: MidpointHold = 'none';
  let midpointAfterglow = false;
  let altarX = CONTROL_POINT.x;
  let altarContested = false;
  let bellRamIcd = 0;
  let bellPulseRemain = 0;
  let bellPulseTeam: MidpointHold = 'none';
  const afterglows: Record<number, number> = {};

  const progress = (): number =>
    Math.max(-1, Math.min(1, (altarX - CONTROL_POINT.x) / ALTAR_RAIL_HALF_SPAN));

  const nudgeBallsFromBell = (balls: readonly BallBody[]): void => {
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

  const refreshPhysicalAfterglows = (balls: readonly BallBody[]): { physRed: number; physBlue: number } => {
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

  const countEffectivePresence = (
    balls: readonly BallBody[],
    minOutsideRemain = 1e-9,
  ): { effRed: number; effBlue: number } => {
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

  const decayOutsideAfterglows = (balls: readonly BallBody[], stepDt: number): void => {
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

  const nextOutsideAfterglowExpiry = (balls: readonly BallBody[]): number => {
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

  return {
    reset() {
      hold = 'none';
      midpointAfterglow = false;
      altarX = CONTROL_POINT.x;
      altarContested = false;
      bellRamIcd = 0;
      bellPulseRemain = 0;
      bellPulseTeam = 'none';
      for (const key of Object.keys(afterglows)) {
        delete afterglows[Number(key)];
      }
    },
    clearAfterglow(ballId) {
      delete afterglows[ballId];
    },
    getX: () => altarX,
    setX(nextX) {
      altarX = Math.max(ALTAR_MIN_X, Math.min(ALTAR_MAX_X, nextX));
    },
    shiftBy(delta) {
      altarX = Math.max(ALTAR_MIN_X, Math.min(ALTAR_MAX_X, altarX + delta));
    },
    getHold: () => hold,
    isAfterglow: () => midpointAfterglow,
    progress,
    computeScorePair() {
      const dx = altarX - CONTROL_POINT.x;
      const rawPct = Math.min(100, Math.round(Math.abs(progress()) * 100));
      if (dx > 1e-5) {
        return { redScore: dx > 0.04 ? Math.max(1, rawPct) : rawPct, blueScore: 0 };
      }
      if (dx < -1e-5) {
        return { redScore: 0, blueScore: dx < -0.04 ? Math.max(1, rawPct) : rawPct };
      }
      return { redScore: 0, blueScore: 0 };
    },
    nudgeBallsFromBell,
    tickMidpoint(dt, bellRamIds, hooks) {
      const { balls, mode, phase, suddenDeath, bountyFloats, pushEvent, syncAltarScores, tryFinishByAltar } = hooks;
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
        const { physRed, physBlue } = refreshPhysicalAfterglows(balls);
        decayOutsideAfterglows(balls, dt);
        const { effRed, effBlue } = countEffectivePresence(balls);
        hold = midpointHold(effRed, effBlue);
        altarContested = physRed > 0 && physBlue > 0 && hold === 'none';
        midpointAfterglow =
          (hold === 'red' && physRed === 0) || (hold === 'blue' && physBlue === 0);
        return;
      }

      // 先结算本帧高速撞击圣坛中央铜钟柱的「撞钟寸进」爆发推进
      if (bellRamIds.length > 0 && bellRamIcd <= 0) {
        refreshPhysicalAfterglows(balls);
        const { effRed, effBlue } = countEffectivePresence(balls);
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
            nudgeBallsFromBell(balls);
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
        const { physRed, physBlue } = refreshPhysicalAfterglows(balls);
        const { effRed, effBlue } = countEffectivePresence(balls);
        hold = midpointHold(effRed, effBlue);
        altarContested = physRed > 0 && physBlue > 0 && hold === 'none';
        midpointAfterglow =
          (hold === 'red' && physRed === 0) || (hold === 'blue' && physBlue === 0);
        syncAltarScores();
        return;
      }

      while (remDt > 1e-9) {
        refreshPhysicalAfterglows(balls);
        const expiry = nextOutsideAfterglowExpiry(balls);
        const sliceDt = Math.min(remDt, expiry, 0.1);
        const { effRed, effBlue } = countEffectivePresence(balls, Math.max(1e-9, sliceDt * 0.5));
        const sliceHold = midpointHold(effRed, effBlue);
        decayOutsideAfterglows(balls, sliceDt);
        remDt = Math.max(0, remDt - sliceDt);
        if (sliceHold !== 'none') {
          const netAdv = Math.abs(effRed - effBlue);
          const pushSpd = netAdv >= 2 ? ALTAR_PUSH_SPEED_DUO : ALTAR_PUSH_SPEED_SOLO;
          const dir = sliceHold === 'red' ? 1 : -1;
          altarX = Math.max(ALTAR_MIN_X, Math.min(ALTAR_MAX_X, altarX + dir * pushSpd * sliceDt));
          nudgeBallsFromBell(balls);
          syncAltarScores();
          if (tryFinishByAltar()) {
            hold = sliceHold;
            midpointAfterglow = false;
            altarContested = false;
            return;
          }
        }
      }

      const { physRed, physBlue } = refreshPhysicalAfterglows(balls);
      const { effRed, effBlue } = countEffectivePresence(balls);
      hold = midpointHold(effRed, effBlue);
      altarContested = physRed > 0 && physBlue > 0 && hold === 'none';
      midpointAfterglow =
        (hold === 'red' && physRed === 0) || (hold === 'blue' && physBlue === 0);
      syncAltarScores();
    },
    toSnapshot(mode) {
      if (!isControlPointMode(mode)) {
        return null;
      }
      return {
        x: altarX,
        y: CONTROL_POINT.y,
        radius: CONTROL_POINT.radius,
        bellRadius: ALTAR_BELL_RADIUS,
        minX: ALTAR_MIN_X,
        maxX: ALTAR_MAX_X,
        progress: progress(),
        pushing: hold,
        contested: altarContested,
        bellPulseRemain,
        bellPulseTeam,
      };
    },
  };
}
