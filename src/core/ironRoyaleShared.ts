import type { BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { HealPulse } from './combatFloat';
import type { RoyaleLootTier, RoyalePerkDef, RoyalePerkId } from './royalePerks';
import type { TeamId } from './teamMeta';

export const ROYALE_REVIVE_WINDOW_SEC = 35;
export const ROYALE_REVIVE_DELAY_SEC = 3.0;
export const ROYALE_FIRE_START_SEC = 35;
export const ROYALE_FIRE_MID_SEC = 85;
export const ROYALE_FIRE_FINAL_SEC = 115;
export const ROYALE_FIRE_MAX_RADIUS = 46;
export const ROYALE_FIRE_MID_RADIUS = 14;
export const ROYALE_FIRE_FINAL_RADIUS = 4.5;
export const ROYALE_FIRE_TICK_SEC = 0.5;
export const ROYALE_FIRE_BASE_DMG = 8;
export const ROYALE_FIRE_FINAL_DMG = 11;
export const ROYALE_PLAY_MAX_SEC = 180;
export const ROYALE_IRON_WAVE_SEC = 20;
export const ROYALE_AIRDROP_TIMES = [45, 70] as const;
export const ROYALE_AIRDROP_WARN_SEC = 8;
export const ROYALE_DRAFT_TIMEOUT_SEC = 5.0;
export const ROYALE_DRAFT_TIME_SCALE = 0.18;
export const ROYALE_WOOD_CRATE_HP = 45;
export const ROYALE_IRON_CRATE_HP = 85;
export const ROYALE_AIRDROP_CRATE_HP = 120;
export const ROYALE_AIRDROP_CAPTURE_SEC = 2.2;

export type RoyalePhaseStage = 'loot' | 'shrink' | 'showdown';
export type RoyaleCrateKind = 'wood' | 'iron' | 'airdrop';

export type RoyaleCrateSnapshot = {
  id: number;
  kind: RoyaleCrateKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  captureProgress: number;
  hitFlash: number;
};

export type RoyaleAirdropWarnSnapshot = {
  id: number;
  x: number;
  y: number;
  remain: number;
  total: number;
};

export type RoyaleLootOrbSnapshot = {
  id: number;
  tier: RoyaleLootTier;
  x: number;
  y: number;
  age: number;
};

export type RoyaleFxBurst =
  | {
      kind: 'shockwave';
      x: number;
      y: number;
      radius: number;
      color: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'lightning';
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'crateBreak';
      x: number;
      y: number;
      crateKind: RoyaleCrateKind;
      remain: number;
      life: number;
    };

export type RoyaleDraftPrompt = {
  tier: RoyaleLootTier;
  options: readonly RoyalePerkDef[];
  remainSec: number;
  maxSec: number;
  queueCount: number;
};

export type RoyaleRiderStatus = {
  ballId: number;
  team: TeamId;
  alive: boolean;
  eliminated: boolean;
  revivesLeft: number;
  placement: number;
  kills: number;
  perkIds: readonly RoyalePerkId[];
  hasLegendary: boolean;
};

export type RoyaleFloatTag = {
  x: number;
  y: number;
  text: string;
  color: number;
  scaleMul?: number;
};

export type RoyaleFireRing = {
  cx: number;
  cy: number;
  radius: number;
  maxRadius: number;
  nextRadius: number;
  active: boolean;
};

export type RoyaleFieldSnapshot = {
  stage: RoyalePhaseStage;
  reviveWindowRemain: number;
  aliveCount: number;
  totalCount: number;
  safeCx: number;
  safeCy: number;
  fireRing: RoyaleFireRing;
  crates: readonly RoyaleCrateSnapshot[];
  airdropWarns: readonly RoyaleAirdropWarnSnapshot[];
  orbs: readonly RoyaleLootOrbSnapshot[];
  fxBursts: readonly RoyaleFxBurst[];
  riders: readonly RoyaleRiderStatus[];
  pendingDraft: RoyaleDraftPrompt | null;
  playerPerks: readonly RoyalePerkDef[];
  playerMaxSlots: number;
  playerRevivesLeft: number;
  playerEliminated: boolean;
};

export type IronRoyaleKnockoutOutcome = {
  action: 'revive' | 'eliminated';
  delaySec?: number;
  placement?: number;
  killerHealed: number;
  aliveAfter: number;
};

export type IronRoyaleController = {
  reset: (roster: readonly BallBody[]) => void;
  tick: (
    dt: number,
    elapsedSec: number,
    roster: readonly BallBody[],
    playerId: number,
    wallHitIds: readonly number[],
  ) => {
    hits: CollisionHit[];
    heals: HealPulse[];
    floats: RoyaleFloatTag[];
    toast: string | null;
  };
  applyPostCombatHits: (
    hits: readonly CollisionHit[],
    roster: readonly BallBody[],
    playerId: number,
  ) => {
    extraHits: CollisionHit[];
    heals: HealPulse[];
    floats: RoyaleFloatTag[];
  };
  handleKnockout: (
    victim: BallBody,
    killer: BallBody | null,
    roster: readonly BallBody[],
    elapsedSec: number,
  ) => IronRoyaleKnockoutOutcome;
  pickSafeRevivePoint: (elapsedSec: number) => { x: number; y: number; faceX: number; faceY: number };
  tickDraftTimer: (rawDt: number, player: BallBody | null) => RoyalePerkDef | null;
  chooseDraftOption: (index: 0 | 1 | 2, player: BallBody | null) => RoyalePerkDef | null;
  isDraftSlowMoActive: () => boolean;
  snapshot: (roster: readonly BallBody[], playerId: number, elapsedSec: number) => RoyaleFieldSnapshot;
  computeFireRing: (elapsedSec: number) => RoyaleFireRing;
  aliveCount: () => number;
  lastSurvivorTeam: () => TeamId | undefined;
  placementOf: (team: TeamId) => number;
  isTeamEliminated: (team: TeamId) => boolean;
  revivesLeftOf: (team: TeamId) => number;
};
