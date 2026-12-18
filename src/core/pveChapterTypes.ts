import type { BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { BountyFloatNotice, KnockoutNotice, MatchEvent } from './matchSession';
import type { PveActId, PveSnapshot } from './pveTypes';

export type PveChapter1TickOut = {
  extraHits: CollisionHit[];
  knockouts: KnockoutNotice[];
  floats: BountyFloatNotice[];
  events: MatchEvent[];
  playerDied: boolean;
  finished: 'win' | 'lose' | null;
  finishReason: string;
};

export type PveChapter1Controller = {
  reset: (roster: BallBody[]) => void;
  tick: (
    roster: BallBody[],
    dt: number,
    frameHits: readonly CollisionHit[],
    elapsedSec: number,
  ) => PveChapter1TickOut;
  snapshot: (roster: readonly BallBody[], elapsedSec: number) => PveSnapshot;
  gateBarrierX: () => number | null;
  respawnRemainOf: (playerId: number) => number;
  debugForceAct: (roster: BallBody[], act: PveActId) => void;
};
