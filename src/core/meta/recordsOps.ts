import {
  RALLY_GHOST_MAX_POINTS,
  type RallyGhostPoint,
  type RallyPersonalRecord,
} from '../ironRallyShared';
import {
  PINBALL_GHOST_MAX_POINTS,
  pinballGradeForScore,
  type PinballPersonalRecord,
} from '../royalPinballShared';
import type { RingTiltPersonalRecord } from '../ringTiltShared';
import type { MetaDomainCtx, MetaStore } from './types';

export type RecordsDomainOps = Pick<
  MetaStore,
  | 'getRallyRecord'
  | 'recordRallyRun'
  | 'getPinballRecord'
  | 'recordPinballRun'
  | 'getRingTiltRecord'
  | 'recordRingTiltRun'
>;

export function createRecordsDomainOps(ctx: MetaDomainCtx): RecordsDomainOps {
  return {
    getRallyRecord() {
      return ctx.getState().rallyRecord;
    },
    recordRallyRun(input) {
      const prev = ctx.getState().rallyRecord;
      const finishSec =
        typeof input.finishSec === 'number' &&
        Number.isFinite(input.finishSec) &&
        input.finishSec >= 1 &&
        input.finishSec <= 3600
          ? Math.round(input.finishSec * 100) / 100
          : null;
      const bestLapSec =
        typeof input.bestLapSec === 'number' &&
        Number.isFinite(input.bestLapSec) &&
        input.bestLapSec >= 0.5 &&
        input.bestLapSec <= 1800
          ? Math.round(input.bestLapSec * 100) / 100
          : null;
      const isNewFinishRecord =
        finishSec !== null && (prev.bestFinishSec === null || finishSec < prev.bestFinishSec - 0.005);
      const isNewLapRecord =
        bestLapSec !== null && (prev.bestLapSec === null || bestLapSec < prev.bestLapSec - 0.005);
      if (!isNewFinishRecord && !isNewLapRecord) {
        return {
          isNewFinishRecord: false,
          isNewLapRecord: false,
          record: prev,
        };
      }
      const nextGhost: RallyGhostPoint[] =
        isNewFinishRecord && input.ghost.length >= 2
          ? input.ghost.slice(0, RALLY_GHOST_MAX_POINTS).map((pt) => [
              Math.max(0, Math.round(pt[0])),
              Math.round(pt[1]),
              Math.round(pt[2]),
              Math.round(pt[3]),
            ])
          : [...prev.bestGhost];
      const nextRecord: RallyPersonalRecord = {
        bestFinishSec: isNewFinishRecord && finishSec !== null ? finishSec : prev.bestFinishSec,
        bestLapSec: isNewLapRecord && bestLapSec !== null ? bestLapSec : prev.bestLapSec,
        bestHero: isNewFinishRecord ? input.hero : (prev.bestHero ?? (isNewLapRecord ? input.hero : null)),
        bestGhost: nextGhost,
      };
      ctx.persist({
        ...ctx.getState(),
        rallyRecord: nextRecord,
      });
      return {
        isNewFinishRecord,
        isNewLapRecord,
        record: nextRecord,
      };
    },
    getPinballRecord() {
      return ctx.getState().pinballRecord;
    },
    recordPinballRun(input) {
      const prev = ctx.getState().pinballRecord;
      const runScore = Math.max(0, Math.round(input.score));
      const runCombo = Math.max(0, Math.round(input.maxCombo));
      const isNewBestScore = runScore > prev.bestScore;
      const sameDay = prev.dailySeed === input.seedKey;
      const prevDailyBest = sameDay ? prev.dailyBestScore : 0;
      const isNewDailyBest = runScore > prevDailyBest;
      const nextBestScore = isNewBestScore ? runScore : prev.bestScore;
      const nextGhost: RallyGhostPoint[] =
        isNewBestScore && input.ghost.length >= 2
          ? input.ghost.slice(0, PINBALL_GHOST_MAX_POINTS).map((pt) => [
              Math.max(0, Math.round(pt[0])),
              Math.round(pt[1]),
              Math.round(pt[2]),
              Math.round(pt[3]),
            ])
          : [...prev.bestGhost];
      const nextRecord: PinballPersonalRecord = {
        bestScore: nextBestScore,
        bestCombo: Math.max(prev.bestCombo, runCombo),
        bestGrade: nextBestScore > 0 ? pinballGradeForScore(nextBestScore) : prev.bestGrade,
        bestHero: isNewBestScore ? input.hero : prev.bestHero,
        bestGhost: nextGhost,
        dailySeed: input.seedKey,
        dailyBestScore: isNewDailyBest ? runScore : prevDailyBest,
        plays: prev.plays + 1,
      };
      ctx.persist({
        ...ctx.getState(),
        pinballRecord: nextRecord,
      });
      return {
        isNewBestScore,
        isNewDailyBest,
        record: nextRecord,
      };
    },
    getRingTiltRecord() {
      return ctx.getState().ringTiltRecord;
    },
    recordRingTiltRun(input) {
      const prev = ctx.getState().ringTiltRecord;
      const runScore = Math.max(0, Math.round(input.score));
      const runStreak = Math.max(0, Math.round(input.maxStreak));
      const isNewBestScore = runScore > prev.bestScore;
      const nextRecord: RingTiltPersonalRecord = {
        bestScore: isNewBestScore ? runScore : prev.bestScore,
        bestStreak: Math.max(prev.bestStreak, runStreak),
        wins: prev.wins + (input.rank <= 2 ? 1 : 0),
        championships: prev.championships + (input.rank <= 1 ? 1 : 0),
        bestHero: isNewBestScore ? input.hero : prev.bestHero,
        plays: prev.plays + 1,
      };
      ctx.persist({
        ...ctx.getState(),
        ringTiltRecord: nextRecord,
      });
      return {
        isNewBestScore,
        record: nextRecord,
      };
    },
  };
}
