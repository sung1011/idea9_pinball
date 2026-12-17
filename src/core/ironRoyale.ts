import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from './arenaBounds';
import { openActiveRam, type BallBody } from './ballBody';
import { resolveHitAttackKind, spearTipHitsBody, type CollisionHit } from './collisionDamage';
import type { HealPulse } from './combatFloat';
import { applyHpLoss } from './hpLoss';
import {
  applyRoyaleOverflowBoost,
  ensureRoyalePerks,
  grantRoyalePerk,
  hasRoyalePerk,
  onRoyaleCrateBroken,
  perkDefOf,
  pickBotRoyalePerk,
  rollRoyaleDraftOptions,
  ROYALE_AEGIS_BURST_DAMAGE,
  ROYALE_AEGIS_BURST_RADIUS,
  ROYALE_AEGIS_CD,
  ROYALE_AEGIS_HP,
  ROYALE_ANCHOR_CD,
  ROYALE_ANCHOR_GALLOP_STRIP,
  ROYALE_ANCHOR_PULL_VEL,
  ROYALE_REBOUND_DAMAGE,
  ROYALE_REBOUND_RADIUS,
  ROYALE_SNARE_BONUS_DMG,
  ROYALE_SNARE_SLOW_SEC,
  ROYALE_SNARE_SPEED_MIN,
  ROYALE_THUNDER_DAMAGE,
  ROYALE_THUNDER_MAX_TARGETS,
  ROYALE_THUNDER_RADIUS,
  royaleCanEquipMore,
  royaleCrateDamageMul,
  royaleFireBurnMul,
  royaleHasLegendary,
  royaleIsCcImmune,
  royalePerkCount,
  type RoyaleLootTier,
  type RoyalePerkDef,
  type RoyalePerkId,
} from './royalePerks';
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

type CrateInternal = {
  id: number;
  kind: RoyaleCrateKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  captureProgress: number;
  captureTeam?: TeamId;
  hitFlash: number;
  hitCooldowns: Map<number, number>;
};

type AirdropPlan = {
  id: number;
  dropAtSec: number;
  x: number;
  y: number;
  warned: boolean;
  dropped: boolean;
};

type OrbInternal = {
  id: number;
  tier: RoyaleLootTier;
  x: number;
  y: number;
  age: number;
  ownerHintId: number;
};

type RiderInternal = {
  ballId: number;
  team: TeamId;
  eliminated: boolean;
  revivesLeft: number;
  placement: number;
  kills: number;
};

type QueuedDraft = {
  tier: RoyaleLootTier;
  options: RoyalePerkDef[];
};

const WOOD_CRATE_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 10, y: 8 },
  { x: 24, y: 7 },
  { x: 60, y: 7 },
  { x: 74, y: 8 },
  { x: 9, y: 23 },
  { x: 75, y: 23 },
  { x: 10, y: 38 },
  { x: 24, y: 39 },
  { x: 60, y: 39 },
  { x: 74, y: 38 },
  { x: 42, y: 8 },
  { x: 42, y: 38 },
];

const IRON_CRATE_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 42, y: 14 },
  { x: 42, y: 32 },
  { x: 20, y: 23 },
  { x: 64, y: 23 },
  { x: 34, y: 23 },
  { x: 50, y: 23 },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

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

export function createIronRoyaleController(
  random: () => number = Math.random,
): IronRoyaleController {
  let nextId = 1;
  let safeCx = LARGE_MAP_WIDTH * 0.5;
  let safeCy = LARGE_MAP_HEIGHT * 0.5;
  let ironSpawned = false;
  let fireAnnounced = false;
  let showdownAnnounced = false;
  let fireTickAcc = 0;
  let crates: CrateInternal[] = [];
  let airdrops: AirdropPlan[] = [];
  let orbs: OrbInternal[] = [];
  let fxBursts: RoyaleFxBurst[] = [];
  let riders = new Map<number, RiderInternal>();
  let riderByTeam = new Map<TeamId, RiderInternal>();
  let draftQueue: QueuedDraft[] = [];
  let activeDraft: (QueuedDraft & { remainSec: number }) | null = null;

  const spawnCrate = (kind: RoyaleCrateKind, x: number, y: number): void => {
    const maxHp =
      kind === 'airdrop'
        ? ROYALE_AIRDROP_CRATE_HP
        : kind === 'iron'
          ? ROYALE_IRON_CRATE_HP
          : ROYALE_WOOD_CRATE_HP;
    const radius = kind === 'airdrop' ? 1.35 : kind === 'iron' ? 1.15 : 1.05;
    crates.push({
      id: nextId++,
      kind,
      x,
      y,
      radius,
      hp: maxHp,
      maxHp,
      captureProgress: 0,
      hitFlash: 0,
      hitCooldowns: new Map(),
    });
  };

  const spawnOrb = (tier: RoyaleLootTier, x: number, y: number, ownerHintId = -1): void => {
    orbs.push({
      id: nextId++,
      tier,
      x: clamp(x, 3, LARGE_MAP_WIDTH - 3),
      y: clamp(y, 3, LARGE_MAP_HEIGHT - 3),
      age: 0,
      ownerHintId,
    });
  };

  const computeFireRing = (elapsedSec: number): RoyaleFireRing => {
    if (elapsedSec < ROYALE_FIRE_START_SEC) {
      return {
        cx: safeCx,
        cy: safeCy,
        radius: ROYALE_FIRE_MAX_RADIUS,
        maxRadius: ROYALE_FIRE_MAX_RADIUS,
        nextRadius: ROYALE_FIRE_MID_RADIUS,
        active: false,
      };
    }
    if (elapsedSec < ROYALE_FIRE_MID_SEC) {
      const t = (elapsedSec - ROYALE_FIRE_START_SEC) / (ROYALE_FIRE_MID_SEC - ROYALE_FIRE_START_SEC);
      const radius = ROYALE_FIRE_MAX_RADIUS - (ROYALE_FIRE_MAX_RADIUS - ROYALE_FIRE_MID_RADIUS) * t;
      return {
        cx: safeCx,
        cy: safeCy,
        radius,
        maxRadius: ROYALE_FIRE_MAX_RADIUS,
        nextRadius: ROYALE_FIRE_MID_RADIUS,
        active: true,
      };
    }
    const t = clamp(
      (elapsedSec - ROYALE_FIRE_MID_SEC) / (ROYALE_FIRE_FINAL_SEC - ROYALE_FIRE_MID_SEC),
      0,
      1,
    );
    const radius = ROYALE_FIRE_MID_RADIUS - (ROYALE_FIRE_MID_RADIUS - ROYALE_FIRE_FINAL_RADIUS) * t;
    return {
      cx: safeCx,
      cy: safeCy,
      radius,
      maxRadius: ROYALE_FIRE_MAX_RADIUS,
      nextRadius: ROYALE_FIRE_FINAL_RADIUS,
      active: true,
    };
  };

  const stageOf = (elapsedSec: number): RoyalePhaseStage => {
    if (elapsedSec < ROYALE_FIRE_START_SEC) {
      return 'loot';
    }
    if (elapsedSec < ROYALE_FIRE_MID_SEC) {
      return 'shrink';
    }
    return 'showdown';
  };

  const promoteNextDraft = (): void => {
    if (activeDraft || draftQueue.length === 0) {
      return;
    }
    const next = draftQueue.shift()!;
    activeDraft = {
      tier: next.tier,
      options: next.options,
      remainSec: ROYALE_DRAFT_TIMEOUT_SEC,
    };
  };

  const enqueuePlayerDraft = (player: BallBody, tier: RoyaleLootTier): boolean => {
    if (!royaleCanEquipMore(player)) {
      return false;
    }
    const options = rollRoyaleDraftOptions(player, tier, random);
    if (options.length === 0) {
      return false;
    }
    draftQueue.push({ tier, options });
    promoteNextDraft();
    return true;
  };

  const reset = (roster: readonly BallBody[]): void => {
    nextId = 1;
    safeCx = LARGE_MAP_WIDTH * 0.5 + (random() * 2 - 1) * 10;
    safeCy = LARGE_MAP_HEIGHT * 0.5 + (random() * 2 - 1) * 8;
    safeCx = clamp(safeCx, 22, LARGE_MAP_WIDTH - 22);
    safeCy = clamp(safeCy, 14, LARGE_MAP_HEIGHT - 14);
    ironSpawned = false;
    fireAnnounced = false;
    showdownAnnounced = false;
    fireTickAcc = 0;
    crates = [];
    orbs = [];
    fxBursts = [];
    draftQueue = [];
    activeDraft = null;
    riders = new Map();
    riderByTeam = new Map();

    for (const ball of roster) {
      ball.royalePerks = undefined;
      ensureRoyalePerks(ball);
      if (ball.team) {
        const rec: RiderInternal = {
          ballId: ball.id,
          team: ball.team,
          eliminated: false,
          revivesLeft: 1,
          placement: 1,
          kills: 0,
        };
        riders.set(ball.id, rec);
        riderByTeam.set(ball.team, rec);
      }
    }

    for (const spot of WOOD_CRATE_SPOTS) {
      const jitterX = (random() * 2 - 1) * 1.4;
      const jitterY = (random() * 2 - 1) * 1.2;
      spawnCrate('wood', clamp(spot.x + jitterX, 5, LARGE_MAP_WIDTH - 5), clamp(spot.y + jitterY, 5, LARGE_MAP_HEIGHT - 5));
    }

    airdrops = ROYALE_AIRDROP_TIMES.map((dropAtSec, idx) => {
      const ang = random() * Math.PI * 2;
      const dist = idx === 0 ? 4 + random() * 6 : 2 + random() * 4;
      return {
        id: nextId++,
        dropAtSec,
        x: clamp(safeCx + Math.cos(ang) * dist, 10, LARGE_MAP_WIDTH - 10),
        y: clamp(safeCy + Math.sin(ang) * dist, 8, LARGE_MAP_HEIGHT - 8),
        warned: false,
        dropped: false,
      };
    });
  };

  const aliveCount = (): number => {
    let n = 0;
    for (const r of riders.values()) {
      if (!r.eliminated) {
        n += 1;
      }
    }
    return n;
  };

  const lastSurvivorTeam = (): TeamId | undefined => {
    let found: TeamId | undefined;
    let count = 0;
    for (const r of riders.values()) {
      if (!r.eliminated) {
        found = r.team;
        count += 1;
      }
    }
    return count === 1 ? found : undefined;
  };

  const breakCrate = (
    crate: CrateInternal,
    breaker: BallBody | null,
    heals: HealPulse[],
    floats: RoyaleFloatTag[],
  ): void => {
    fxBursts.push({
      kind: 'crateBreak',
      x: crate.x,
      y: crate.y,
      crateKind: crate.kind,
      remain: 0.48,
      life: 0.48,
    });
    const tier: RoyaleLootTier =
      crate.kind === 'airdrop' ? 'airdrop' : crate.kind === 'iron' ? 'iron' : 'wood';
    spawnOrb(tier, crate.x, crate.y, breaker?.id ?? -1);
    if (breaker && breaker.inPlay) {
      onRoyaleCrateBroken(breaker);
      if (crate.kind === 'wood') {
        const before = breaker.hp;
        breaker.hp = Math.min(breaker.maxHp, breaker.hp + 20);
        const h = breaker.hp - before;
        if (h > 0) {
          heals.push({ unitId: breaker.id, amount: h, x: breaker.x, y: breaker.y, noUltCredit: true });
        }
      } else if (crate.kind === 'iron') {
        breaker.ultEnergy = Math.min(100, breaker.ultEnergy + 25);
        floats.push({ x: crate.x, y: crate.y - 0.8, text: '铁箱破! +25怒', color: 0x93c5fd, scaleMul: 1.08 });
      } else {
        const before = breaker.hp;
        breaker.hp = Math.min(breaker.maxHp, breaker.hp + breaker.maxHp * 0.5);
        const h = breaker.hp - before;
        if (h > 0) {
          heals.push({ unitId: breaker.id, amount: h, x: breaker.x, y: breaker.y, noUltCredit: true });
        }
        breaker.ultEnergy = Math.min(100, breaker.ultEnergy + 50);
        floats.push({ x: crate.x, y: crate.y - 1.0, text: '★ 圣王金箱开启!', color: 0xfbbf24, scaleMul: 1.32 });
      }
    }
  };

  const tick = (
    dt: number,
    elapsedSec: number,
    roster: readonly BallBody[],
    playerId: number,
    wallHitIds: readonly number[],
  ): {
    hits: CollisionHit[];
    heals: HealPulse[];
    floats: RoyaleFloatTag[];
    toast: string | null;
  } => {
    const step = Math.max(0, dt);
    const hits: CollisionHit[] = [];
    const heals: HealPulse[] = [];
    const floats: RoyaleFloatTag[] = [];
    let toast: string | null = null;

    // 1. 阶段切换 & 刷箱 / 空投调度
    if (!ironSpawned && elapsedSec >= ROYALE_IRON_WAVE_SEC) {
      ironSpawned = true;
      for (const spot of IRON_CRATE_SPOTS) {
        spawnCrate('iron', spot.x, spot.y);
      }
      toast = '中圈秘银铁箱已刷新！破箱赢取史诗进化';
    }

    if (elapsedSec >= ROYALE_REVIVE_WINDOW_SEC) {
      for (const r of riders.values()) {
        r.revivesLeft = 0;
      }
      if (!fireAnnounced) {
        fireAnnounced = true;
        toast = '复活保护结束！烈焰缩圈启动，进入一命淘汰';
      }
    }

    if (!showdownAnnounced && elapsedSec >= ROYALE_FIRE_MID_SEC) {
      showdownAnnounced = true;
      toast = '王座决死圈收束！最后 1 骑夺魁吃鸡';
    }

    for (const plan of airdrops) {
      const until = plan.dropAtSec - elapsedSec;
      if (!plan.warned && until <= ROYALE_AIRDROP_WARN_SEC && until > 0) {
        plan.warned = true;
        toast = '★ 圣王金箱 8 秒后空投！查看雷达金光争夺传说进化';
      }
      if (!plan.dropped && elapsedSec >= plan.dropAtSec) {
        plan.dropped = true;
        spawnCrate('airdrop', plan.x, plan.y);
        fxBursts.push({
          kind: 'shockwave',
          x: plan.x,
          y: plan.y,
          radius: 4.5,
          color: 0xfbbf24,
          remain: 0.65,
          life: 0.65,
        });
        toast = '★ 圣王金箱已落地！破箱或站圈夺取传说核心进化';
      }
    }

    // 2. 烈焰缩圈灼烧 + 烈焰行者状态更新
    const ring = computeFireRing(elapsedSec);
    for (const ball of roster) {
      const st = ball.royalePerks;
      if (!st) {
        continue;
      }
      const dist = Math.hypot(ball.x - ring.cx, ball.y - ring.cy);
      st.inFireOut = ring.active && ball.inPlay && dist > ring.radius;
    }

    if (ring.active) {
      fireTickAcc += step;
      if (fireTickAcc >= ROYALE_FIRE_TICK_SEC) {
        const ticks = Math.floor(fireTickAcc / ROYALE_FIRE_TICK_SEC);
        fireTickAcc -= ticks * ROYALE_FIRE_TICK_SEC;
        const baseTickDmg = elapsedSec >= ROYALE_FIRE_MID_SEC ? ROYALE_FIRE_FINAL_DMG : ROYALE_FIRE_BASE_DMG;
        for (const ball of roster) {
          if (!ball.inPlay || ball.invincibleRemain > 0) {
            continue;
          }
          const dist = Math.hypot(ball.x - ring.cx, ball.y - ring.cy);
          if (dist <= ring.radius) {
            continue;
          }
          const dmg = ticks * baseTickDmg * royaleFireBurnMul(ball);
          const lost = applyHpLoss(ball, dmg);
          if (lost > 0) {
            hits.push({
              victimId: ball.id,
              sourceId: -1,
              victimLabel: ball.label,
              sourceLabel: '战鼓烈焰',
              damage: lost,
              knockback: 0,
              relSpeed: 0,
              threshold: 0,
              hitKind: 'skill',
              environment: true,
            });
          }
        }
      }
    }

    // 3. 战利品词条定时状态推进（不屈圣盾、倒钩流血、秘术疾行、狂暴、回马震波）
    for (const ball of roster) {
      const st = ball.royalePerks;
      if (!st) {
        continue;
      }
      if (st.arcaneStrideRemain > 0) {
        st.arcaneStrideRemain = Math.max(0, st.arcaneStrideRemain - step);
      }
      if (st.frenzyRemain > 0) {
        st.frenzyRemain = Math.max(0, st.frenzyRemain - step);
      }
      if (st.bleedSlowRemain > 0) {
        st.bleedSlowRemain = Math.max(0, st.bleedSlowRemain - step);
      }
      if (st.snareSlowRemain > 0) {
        st.snareSlowRemain = Math.max(0, st.snareSlowRemain - step);
      }
      if (st.gravityAnchorCd > 0) {
        st.gravityAnchorCd = Math.max(0, st.gravityAnchorCd - step);
      }
      if (st.reboundShockCd > 0) {
        st.reboundShockCd = Math.max(0, st.reboundShockCd - step);
      }

      if (!ball.inPlay) {
        continue;
      }

      // 倒钩撕裂流血结算
      if (st.bleedRemain > 0 && st.bleedDps > 0) {
        const tickDt = Math.min(step, st.bleedRemain);
        st.bleedRemain = Math.max(0, st.bleedRemain - step);
        const bleedDmg = st.bleedDps * tickDt;
        const lost = applyHpLoss(ball, bleedDmg);
        if (lost > 0) {
          const src = roster.find((b) => b.id === st.bleedSourceId);
          hits.push({
            victimId: ball.id,
            sourceId: src ? src.id : -1,
            victimLabel: ball.label,
            sourceLabel: src ? src.label : '倒钩撕裂',
            damage: lost,
            knockback: 0,
            relSpeed: 0,
            threshold: 0,
            hitKind: 'skill',
          });
        }
      }

      // 不屈圣盾：每 12 秒生成 80 圣盾；被击碎时轰出 3.6 格 34 伤震退波
      if (st.perks.includes('aegisShield')) {
        if (st.aegisWasUp && st.aegisHp <= 1e-4) {
          st.aegisWasUp = false;
          st.aegisCooldown = ROYALE_AEGIS_CD;
          fxBursts.push({
            kind: 'shockwave',
            x: ball.x,
            y: ball.y,
            radius: ROYALE_AEGIS_BURST_RADIUS,
            color: 0x38bdf8,
            remain: 0.42,
            life: 0.42,
          });
          floats.push({ x: ball.x, y: ball.y - 1.0, text: '圣盾碎爆!', color: 0x38bdf8, scaleMul: 1.18 });
          for (const other of roster) {
            if (!other.inPlay || other.id === ball.id || other.invincibleRemain > 0) {
              continue;
            }
            const dx = other.x - ball.x;
            const dy = other.y - ball.y;
            const dist = Math.hypot(dx, dy);
            if (dist > ROYALE_AEGIS_BURST_RADIUS) {
              continue;
            }
            const nx = dist > 1e-5 ? dx / dist : 1;
            const ny = dist > 1e-5 ? dy / dist : 0;
            const lost = applyHpLoss(other, ROYALE_AEGIS_BURST_DAMAGE);
            other.vx += nx * 7.5;
            other.vy += ny * 7.5;
            if (lost > 0) {
              hits.push({
                victimId: other.id,
                sourceId: ball.id,
                victimLabel: other.label,
                sourceLabel: ball.label,
                damage: lost,
                knockback: 7.5,
                relSpeed: 0,
                threshold: 0,
                hitKind: 'skill',
              });
            }
          }
        } else if (st.aegisHp <= 1e-4) {
          st.aegisCooldown = Math.max(0, st.aegisCooldown - step);
          if (st.aegisCooldown <= 0) {
            st.aegisHp = ROYALE_AEGIS_HP;
            st.aegisWasUp = true;
            floats.push({ x: ball.x, y: ball.y - 0.9, text: '圣盾就绪', color: 0x38bdf8, scaleMul: 1.05 });
          }
        }
      }

      // 回马震波：撞墙或撞石墩触发强拧折返时迸发 3.4 格 28 伤震波并开 0.45s 主动撞窗
      if (
        wallHitIds.includes(ball.id) &&
        st.perks.includes('reboundShock') &&
        st.reboundShockCd <= 0
      ) {
        st.reboundShockCd = 1.2;
        ball.activeRamRemain = Math.max(ball.activeRamRemain, 0.45);
        fxBursts.push({
          kind: 'shockwave',
          x: ball.x,
          y: ball.y,
          radius: ROYALE_REBOUND_RADIUS,
          color: 0xc084fc,
          remain: 0.36,
          life: 0.36,
        });
        for (const other of roster) {
          if (!other.inPlay || other.id === ball.id || other.invincibleRemain > 0) {
            continue;
          }
          const dx = other.x - ball.x;
          const dy = other.y - ball.y;
          const dist = Math.hypot(dx, dy);
          if (dist > ROYALE_REBOUND_RADIUS) {
            continue;
          }
          const nx = dist > 1e-5 ? dx / dist : 1;
          const ny = dist > 1e-5 ? dy / dist : 0;
          const lost = applyHpLoss(other, ROYALE_REBOUND_DAMAGE);
          other.vx += nx * 5.2;
          other.vy += ny * 5.2;
          if (lost > 0) {
            hits.push({
              victimId: other.id,
              sourceId: ball.id,
              victimLabel: other.label,
              sourceLabel: ball.label,
              damage: lost,
              knockback: 5.2,
              relSpeed: 0,
              threshold: 0,
              hitKind: 'skill',
            });
          }
        }
      }
    }

    // 4. 宝箱受击、站圈开启与击碎掉落
    const remainingCrates: CrateInternal[] = [];
    for (const crate of crates) {
      if (crate.hitFlash > 0) {
        crate.hitFlash = Math.max(0, crate.hitFlash - step);
      }
      for (const [bid, cd] of crate.hitCooldowns) {
        const nextCd = cd - step;
        if (nextCd <= 0) {
          crate.hitCooldowns.delete(bid);
        } else {
          crate.hitCooldowns.set(bid, nextCd);
        }
      }

      let brokenBy: BallBody | null = null;
      let capturer: BallBody | null = null;
      let capturerCount = 0;

      for (const ball of roster) {
        if (!ball.inPlay) {
          continue;
        }
        const dx = ball.x - crate.x;
        const dy = ball.y - crate.y;
        const dist = Math.hypot(dx, dy);
        const touchDist = ball.radius + crate.radius;

        if (crate.kind === 'airdrop' && dist <= crate.radius + 2.6) {
          capturer = ball;
          capturerCount += 1;
        }

        const spearHit = spearTipHitsBody(ball, { x: crate.x, y: crate.y, radius: crate.radius });
        const bodyHit = dist < touchDist;

        if (bodyHit && dist > 1e-5) {
          const nx = dx / dist;
          const ny = dy / dist;
          const push = touchDist - dist;
          ball.x += nx * push;
          ball.y += ny * push;
          const vn = ball.vx * nx + ball.vy * ny;
          if (vn < 0) {
            ball.vx -= 1.35 * vn * nx;
            ball.vy -= 1.35 * vn * ny;
          }
        }

        if ((spearHit || bodyHit) && !crate.hitCooldowns.has(ball.id)) {
          const spd = Math.hypot(ball.vx, ball.vy);
          const baseDmg = Math.max(18, spd * 3.8 + (ball.activeRamRemain > 0 ? 12 : 0));
          const dmg = baseDmg * royaleCrateDamageMul(ball);
          crate.hp = Math.max(0, crate.hp - dmg);
          crate.hitFlash = 0.16;
          crate.hitCooldowns.set(ball.id, 0.36);
          if (crate.hp <= 0) {
            brokenBy = ball;
            break;
          }
        }
      }

      // 圣王金箱也支持单人站圈 2.2 秒强拆开启
      if (!brokenBy && crate.kind === 'airdrop') {
        if (capturerCount === 1 && capturer) {
          if (crate.captureTeam !== capturer.team) {
            crate.captureTeam = capturer.team;
            crate.captureProgress = 0;
          }
          crate.captureProgress = Math.min(1, crate.captureProgress + step / ROYALE_AIRDROP_CAPTURE_SEC);
          if (crate.captureProgress >= 1) {
            crate.hp = 0;
            brokenBy = capturer;
          }
        } else if (capturerCount === 0) {
          crate.captureProgress = Math.max(0, crate.captureProgress - step * 0.4);
          if (crate.captureProgress <= 0) {
            crate.captureTeam = undefined;
          }
        }
      }

      if (crate.hp <= 0) {
        breakCrate(crate, brokenBy, heals, floats);
      } else {
        remainingCrates.push(crate);
      }
    }
    crates = remainingCrates;

    // 5. 掉落战利品印记磁吸与拾取（玩家触发三选一，AI 自动进化）
    const remainingOrbs: OrbInternal[] = [];
    for (const orb of orbs) {
      orb.age += step;
      let picker: BallBody | null = null;
      let nearest: BallBody | null = null;
      let nearestDist = Number.POSITIVE_INFINITY;
      for (const ball of roster) {
        if (!ball.inPlay) {
          continue;
        }
        const d = Math.hypot(ball.x - orb.x, ball.y - orb.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = ball;
        }
        if (d <= ball.radius + 0.65) {
          picker = ball;
          break;
        }
      }
      if (!picker && nearest && nearestDist <= 3.6) {
        const pullSpeed = orb.ownerHintId === nearest.id && orb.age < 1.2 ? 9.5 : 5.8;
        const dx = nearest.x - orb.x;
        const dy = nearest.y - orb.y;
        const len = Math.max(1e-5, nearestDist);
        orb.x += (dx / len) * pullSpeed * step;
        orb.y += (dy / len) * pullSpeed * step;
        if (Math.hypot(nearest.x - orb.x, nearest.y - orb.y) <= nearest.radius + 0.65) {
          picker = nearest;
        }
      }

      if (!picker) {
        remainingOrbs.push(orb);
        continue;
      }

      if (picker.id === playerId) {
        const queued = enqueuePlayerDraft(picker, orb.tier);
        if (!queued) {
          const healed = applyRoyaleOverflowBoost(picker);
          if (healed > 0) {
            heals.push({ unitId: picker.id, amount: healed, x: picker.x, y: picker.y, noUltCredit: true });
          }
          floats.push({ x: picker.x, y: picker.y - 1.0, text: '满槽狂暴! +20%', color: 0xf59e0b, scaleMul: 1.2 });
        }
      } else {
        if (royaleCanEquipMore(picker)) {
          const opts = rollRoyaleDraftOptions(picker, orb.tier, random);
          const pick = pickBotRoyalePerk(picker, opts, random);
          if (pick) {
            grantRoyalePerk(picker, pick.id, random);
            floats.push({
              x: picker.x,
              y: picker.y - 0.9,
              text: `进化·${pick.shortTag}`,
              color: pick.rarity === 'legendary' ? 0xfbbf24 : pick.rarity === 'epic' ? 0xc084fc : 0x60a5fa,
              scaleMul: 1.05,
            });
          }
        } else {
          const healed = applyRoyaleOverflowBoost(picker);
          if (healed > 0) {
            heals.push({ unitId: picker.id, amount: healed, x: picker.x, y: picker.y, noUltCredit: true });
          }
        }
      }
    }
    orbs = remainingOrbs;

    // 6. 衰减特效
    fxBursts = fxBursts.filter((fx) => {
      fx.remain -= step;
      return fx.remain > 0;
    });

    return { hits, heals, floats, toast };
  };

  /** 战斗命中后触发猩红圣印吸血、荆棘铠甲反伤、倒钩撕裂流血、猎血追魂刷 CD、雷霆贯枪连锁电弧。 */
  const applyPostCombatHits = (
    hits: readonly CollisionHit[],
    roster: readonly BallBody[],
    _playerId: number,
  ): {
    extraHits: CollisionHit[];
    heals: HealPulse[];
    floats: RoyaleFloatTag[];
  } => {
    const extraHits: CollisionHit[] = [];
    const heals: HealPulse[] = [];
    const floats: RoyaleFloatTag[] = [];
    const byId = new Map<number, BallBody>(roster.map((b) => [b.id, b]));

    for (const hit of hits) {
      if (hit.damage <= 0 || hit.environment || hit.sourceId === hit.victimId) {
        continue;
      }
      const source = byId.get(hit.sourceId);
      const victim = byId.get(hit.victimId);
      if (!source || !victim) {
        continue;
      }
      const kind = resolveHitAttackKind(hit);

      // 1) 猩红圣印：22% 吸血
      if (source.inPlay && hasRoyalePerk(source, 'crimsonSigil')) {
        const want = hit.damage * 0.22;
        const before = source.hp;
        source.hp = Math.min(source.maxHp, source.hp + want);
        const gained = source.hp - before;
        if (gained >= 0.8) {
          heals.push({ unitId: source.id, amount: gained, x: source.x, y: source.y, noUltCredit: true });
        }
      }

      // 2) 荆棘铠甲：反弹 32% 伤害 + 近身轻击退
      if (victim.inPlay && source.inPlay && source.invincibleRemain <= 0 && hasRoyalePerk(victim, 'thornMail')) {
        const reflectDmg = hit.damage * 0.32;
        const lost = applyHpLoss(source, reflectDmg);
        const dx = source.x - victim.x;
        const dy = source.y - victim.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 1e-5 && dist < 4.5) {
          source.vx += (dx / dist) * 3.8;
          source.vy += (dy / dist) * 3.8;
        }
        if (lost > 0) {
          extraHits.push({
            victimId: source.id,
            sourceId: victim.id,
            victimLabel: source.label,
            sourceLabel: victim.label,
            damage: lost,
            knockback: dist < 4.5 ? 3.8 : 0,
            relSpeed: 0,
            threshold: 0,
            hitKind: 'skill',
          });
        }
      }

      // 2b) 铁蒺藜绊：普攻或技能命中高速敌骑（移速 ≥6.2）额外 +10 伤并施加 1.1 秒 35% 断蹄减速
      if (
        source.inPlay &&
        victim.inPlay &&
        victim.invincibleRemain <= 0 &&
        hasRoyalePerk(source, 'ironSnare') &&
        Math.hypot(victim.vx, victim.vy) >= ROYALE_SNARE_SPEED_MIN
      ) {
        const bonusLost = applyHpLoss(victim, ROYALE_SNARE_BONUS_DMG);
        if (!royaleIsCcImmune(victim)) {
          const vst = ensureRoyalePerks(victim);
          vst.snareSlowRemain = Math.max(vst.snareSlowRemain, ROYALE_SNARE_SLOW_SEC);
        }
        floats.push({ x: victim.x, y: victim.y - 0.9, text: '铁蒺藜断蹄!', color: 0x38bdf8, scaleMul: 1.08 });
        if (bonusLost > 0) {
          extraHits.push({
            victimId: victim.id,
            sourceId: source.id,
            victimLabel: victim.label,
            sourceLabel: source.label,
            damage: bonusLost,
            knockback: 0,
            relSpeed: 0,
            threshold: 0,
            hitKind: 'skill',
          });
        }
      }

      // 2c) 重锚锁域：技能命中敌骑时将目标向自身回扯并削去 35% 冲锋蓄势（每 3.5 秒触发一次）
      if (
        kind !== 'basic' &&
        source.inPlay &&
        victim.inPlay &&
        victim.invincibleRemain <= 0 &&
        hasRoyalePerk(source, 'gravityAnchor')
      ) {
        const sst = ensureRoyalePerks(source);
        if (sst.gravityAnchorCd <= 0 && !royaleIsCcImmune(victim)) {
          sst.gravityAnchorCd = ROYALE_ANCHOR_CD;
          const dx = source.x - victim.x;
          const dy = source.y - victim.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 1e-4) {
            victim.vx += (dx / dist) * ROYALE_ANCHOR_PULL_VEL;
            victim.vy += (dy / dist) * ROYALE_ANCHOR_PULL_VEL;
          }
          victim.gallopCharge *= 1 - ROYALE_ANCHOR_GALLOP_STRIP;
          fxBursts.push({
            kind: 'shockwave',
            x: victim.x,
            y: victim.y,
            radius: 2.2,
            color: 0xa855f7,
            remain: 0.32,
            life: 0.32,
          });
          floats.push({ x: victim.x, y: victim.y - 0.95, text: '重锚回扯!', color: 0xc084fc, scaleMul: 1.12 });
        }
      }

      if (kind !== 'basic') {
        continue;
      }

      // 3) 倒钩撕裂：枪尖命中挂 3 秒流血（8 DPS）并减速 18%
      if (hasRoyalePerk(source, 'barbedBleed') && victim.inPlay) {
        const vst = ensureRoyalePerks(victim);
        vst.bleedRemain = 3.0;
        vst.bleedDps = 8;
        vst.bleedSourceId = source.id;
        vst.bleedSlowRemain = 1.6;
      }

      // 4) 猎血追魂：枪尖命中 <45% 残血返还 70% 枪尖 CD
      if (
        hasRoyalePerk(source, 'bloodHunter') &&
        victim.maxHp > 0 &&
        victim.hp / victim.maxHp < 0.45
      ) {
        source.spearCdRemain *= 0.3;
      }

      // 5) 雷霆贯枪：向周围 3.2 格最多 2 名敌骑弹射 28 雷伤
      if (hasRoyalePerk(source, 'thunderLance')) {
        const candidates = roster
          .filter(
            (b) =>
              b.inPlay &&
              b.id !== source.id &&
              b.id !== victim.id &&
              b.invincibleRemain <= 0 &&
              Math.hypot(b.x - victim.x, b.y - victim.y) <= ROYALE_THUNDER_RADIUS,
          )
          .sort(
            (a, b) =>
              Math.hypot(a.x - victim.x, a.y - victim.y) -
              Math.hypot(b.x - victim.x, b.y - victim.y),
          )
          .slice(0, ROYALE_THUNDER_MAX_TARGETS);

        for (const arcTarget of candidates) {
          const lost = applyHpLoss(arcTarget, ROYALE_THUNDER_DAMAGE);
          fxBursts.push({
            kind: 'lightning',
            x0: victim.x,
            y0: victim.y,
            x1: arcTarget.x,
            y1: arcTarget.y,
            remain: 0.28,
            life: 0.28,
          });
          if (lost > 0) {
            extraHits.push({
              victimId: arcTarget.id,
              sourceId: source.id,
              victimLabel: arcTarget.label,
              sourceLabel: source.label,
              damage: lost,
              knockback: 0,
              relSpeed: 0,
              threshold: 0,
              hitKind: 'skill',
            });
          }
        }
      }
    }

    return { extraHits, heals, floats };
  };

  const handleKnockout = (
    victim: BallBody,
    killer: BallBody | null,
    _roster: readonly BallBody[],
    elapsedSec: number,
  ): IronRoyaleKnockoutOutcome => {
    spawnOrb('kill', victim.x, victim.y, killer?.id ?? -1);

    let killerHealed = 0;
    if (killer && killer.inPlay && killer.id !== victim.id) {
      const kRec = riders.get(killer.id);
      if (kRec) {
        kRec.kills += 1;
      }
      const healAmount = hasRoyalePerk(killer, 'twinDestiny') ? 120 : 60;
      const before = killer.hp;
      killer.hp = Math.min(killer.maxHp, killer.hp + healAmount);
      killerHealed = killer.hp - before;
      killer.pendingCdRefund += 3.0;
      if (hasRoyalePerk(killer, 'breakerReset')) {
        const kst = ensureRoyalePerks(killer);
        kst.pendingCdPercentRefund = Math.max(kst.pendingCdPercentRefund, 0.55);
        killer.ultEnergy = Math.min(100, killer.ultEnergy + 35);
      }
    }

    const vRec = riders.get(victim.id);
    if (!vRec) {
      return { action: 'eliminated', placement: 8, killerHealed, aliveAfter: aliveCount() };
    }

    if (elapsedSec < ROYALE_REVIVE_WINDOW_SEC && vRec.revivesLeft > 0) {
      vRec.revivesLeft = 0;
      return {
        action: 'revive',
        delaySec: ROYALE_REVIVE_DELAY_SEC,
        killerHealed,
        aliveAfter: aliveCount(),
      };
    }

    const placement = Math.max(1, aliveCount());
    vRec.eliminated = true;
    vRec.revivesLeft = 0;
    vRec.placement = placement;

    const remaining = aliveCount();
    if (remaining === 1) {
      for (const r of riders.values()) {
        if (!r.eliminated) {
          r.placement = 1;
        }
      }
    }

    return {
      action: 'eliminated',
      placement,
      killerHealed,
      aliveAfter: remaining,
    };
  };

  const pickSafeRevivePoint = (
    elapsedSec: number,
  ): { x: number; y: number; faceX: number; faceY: number } => {
    const ring = computeFireRing(elapsedSec);
    const ang = random() * Math.PI * 2;
    const dist = Math.min(ring.radius * 0.65, 18);
    const x = clamp(ring.cx + Math.cos(ang) * dist, 6, LARGE_MAP_WIDTH - 6);
    const y = clamp(ring.cy + Math.sin(ang) * dist, 6, LARGE_MAP_HEIGHT - 6);
    const dx = ring.cx - x;
    const dy = ring.cy - y;
    const len = Math.hypot(dx, dy) || 1;
    return { x, y, faceX: dx / len, faceY: dy / len };
  };

  const chooseDraftOption = (index: 0 | 1 | 2, player: BallBody | null): RoyalePerkDef | null => {
    if (!activeDraft || !player) {
      return null;
    }
    const chosen = activeDraft.options[index] ?? activeDraft.options[0];
    activeDraft = null;
    if (chosen) {
      grantRoyalePerk(player, chosen.id, random);
      openActiveRam(player);
    }
    promoteNextDraft();
    return chosen ?? null;
  };

  const tickDraftTimer = (rawDt: number, player: BallBody | null): RoyalePerkDef | null => {
    if (!activeDraft) {
      return null;
    }
    if (!player || !player.inPlay) {
      return chooseDraftOption(0, player);
    }
    activeDraft.remainSec = Math.max(0, activeDraft.remainSec - Math.max(0, rawDt));
    if (activeDraft.remainSec <= 0) {
      return chooseDraftOption(0, player);
    }
    return null;
  };

  const isDraftSlowMoActive = (): boolean => activeDraft !== null;

  const snapshot = (
    roster: readonly BallBody[],
    playerId: number,
    elapsedSec: number,
  ): RoyaleFieldSnapshot => {
    const ring = computeFireRing(elapsedSec);
    const playerBall = roster.find((b) => b.id === playerId) ?? null;
    const pRec = playerBall ? riders.get(playerBall.id) : undefined;
    const riderViews: RoyaleRiderStatus[] = [];
    for (const ball of roster) {
      const rec = riders.get(ball.id);
      if (!rec) {
        continue;
      }
      riderViews.push({
        ballId: ball.id,
        team: rec.team,
        alive: !rec.eliminated && ball.inPlay,
        eliminated: rec.eliminated,
        revivesLeft: rec.revivesLeft,
        placement: rec.eliminated ? rec.placement : 1,
        kills: rec.kills,
        perkIds: ball.royalePerks ? [...ball.royalePerks.perks] : [],
        hasLegendary: royaleHasLegendary(ball),
      });
    }

    const airdropWarns: RoyaleAirdropWarnSnapshot[] = airdrops
      .filter((a) => !a.dropped && a.dropAtSec - elapsedSec <= ROYALE_AIRDROP_WARN_SEC)
      .map((a) => ({
        id: a.id,
        x: a.x,
        y: a.y,
        remain: Math.max(0, a.dropAtSec - elapsedSec),
        total: ROYALE_AIRDROP_WARN_SEC,
      }));

    return {
      stage: stageOf(elapsedSec),
      reviveWindowRemain: Math.max(0, ROYALE_REVIVE_WINDOW_SEC - elapsedSec),
      aliveCount: aliveCount(),
      totalCount: riders.size,
      safeCx,
      safeCy,
      fireRing: ring,
      crates: crates.map((c) => ({
        id: c.id,
        kind: c.kind,
        x: c.x,
        y: c.y,
        radius: c.radius,
        hp: c.hp,
        maxHp: c.maxHp,
        captureProgress: c.captureProgress,
        hitFlash: c.hitFlash,
      })),
      airdropWarns,
      orbs: orbs.map((o) => ({
        id: o.id,
        tier: o.tier,
        x: o.x,
        y: o.y,
        age: o.age,
      })),
      fxBursts: fxBursts.map((f) => ({ ...f })),
      riders: riderViews,
      pendingDraft: activeDraft
        ? {
            tier: activeDraft.tier,
            options: activeDraft.options,
            remainSec: activeDraft.remainSec,
            maxSec: ROYALE_DRAFT_TIMEOUT_SEC,
            queueCount: draftQueue.length,
          }
        : null,
      playerPerks: playerBall?.royalePerks
        ? playerBall.royalePerks.perks.map((id) => perkDefOf(id))
        : [],
      playerMaxSlots: playerBall?.royalePerks?.maxSlots ?? 6,
      playerRevivesLeft: pRec?.revivesLeft ?? 0,
      playerEliminated: pRec?.eliminated ?? false,
    };
  };

  const placementOf = (team: TeamId): number => {
    const rec = riderByTeam.get(team);
    if (!rec) {
      return 8;
    }
    return rec.eliminated ? rec.placement : 1;
  };

  const isTeamEliminated = (team: TeamId): boolean => Boolean(riderByTeam.get(team)?.eliminated);
  const revivesLeftOf = (team: TeamId): number => riderByTeam.get(team)?.revivesLeft ?? 0;

  return {
    reset,
    tick,
    applyPostCombatHits,
    handleKnockout,
    pickSafeRevivePoint,
    tickDraftTimer,
    chooseDraftOption,
    isDraftSlowMoActive,
    snapshot,
    computeFireRing,
    aliveCount,
    lastSurvivorTeam,
    placementOf,
    isTeamEliminated,
    revivesLeftOf,
  };
}

/** 供渲染与雷达判断进化星级档位（0..3）：0=白铁、1=翠玉(2-3)、2=紫晶(4-5)、3=圣金霸主(6或含传说)。 */
export function royalePowerTierOf(ball: Pick<BallBody, 'royalePerks'>): 0 | 1 | 2 | 3 {
  const count = royalePerkCount(ball);
  if (count >= 6 || royaleHasLegendary(ball)) {
    return 3;
  }
  if (count >= 4) {
    return 2;
  }
  if (count >= 2) {
    return 1;
  }
  return 0;
}
