import { nextRandom } from './rng';
import type { HeroId } from '../heroes/heroIds';
import type { BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { HealPulse } from './combatFloat';
import { MAP_HEIGHT, MAP_WIDTH, MAX_HP, POTION_SPEED_CAP, SPEED_CAP } from './constants';
import { applyHpLoss } from './hpLoss';
import { isArenaBrawlMode, type MatchModeId } from './matchMode';
import { ULT_ENERGY_MAX } from './ultEnergy';

/** 破阵擂台（2v2 首关街机乱斗）：先夺 6 杀获胜，3 秒极速复活，四边烈焰熔坑地形绝杀 + 战意金球减冷却快充大招 */
export const ARENA_BRAWL_KILL_LIMIT = 6;
export const ARENA_BRAWL_MATCH_POINT = 5;
export const ARENA_BRAWL_PLAY_SEC = 105;
export const ARENA_BRAWL_RESPAWN_SEC = 3;
export const ARENA_BRAWL_RESPAWN_MIN_ULT = 32;

export const ARENA_BRAWL_PIT_PUSH_WINDOW_SEC = 2.4;
export const ARENA_BRAWL_ROOKIE_PLAYER_PIT_WINDOW_SEC = 0.85;
export const ARENA_BRAWL_MEADOW_PLAYER_PIT_WINDOW_SEC = 1.35;
export const ARENA_BRAWL_MEGA_ULT = 38;
export const ARENA_BRAWL_MEGA_CD_REFUND = 3.0;
export const ARENA_BRAWL_MEGA_HEAL = 28;
export const ARENA_BRAWL_MEGA_SPEED_SEC = 2.2;

export const ARENA_BRAWL_SPARK_ULT = 18;
export const ARENA_BRAWL_SPARK_CD_REFUND = 1.5;
export const ARENA_BRAWL_SPARK_HEAL = 14;
export const ARENA_BRAWL_SPARK_SPEED_SEC = 1.2;

/** 破阵擂台见习阶段敌方英雄池：优先选用直观易读、无反伤折光陷阱的经典骑士，降低新骑上手挫败感 */
export const ARENA_BRAWL_ROOKIE_ENEMY_HEROES: readonly HeroId[] = [
  'hook',
  'ring',
  'chain',
  'arc',
] as const;

export function pickArenaBrawlRookieEnemyHero(random: () => number = nextRandom): HeroId {
  const idx = Math.floor(Math.max(0, Math.min(0.999999, random())) * ARENA_BRAWL_ROOKIE_ENEMY_HEROES.length);
  return ARENA_BRAWL_ROOKIE_ENEMY_HEROES[idx] ?? 'hook';
}

export type ArenaBrawlRookieTier = 'rookie' | 'meadow' | 'oak' | 'standard';

export type ArenaBrawlBotBehavior = {
  intervalScale: number;
  jitterScale: number;
  /** 转向速度提前量系数（0=直冲当前位置，1=完整预判提前量） */
  steerLeadRatio: number;
  /** 新手对手轻微走位晃动幅度（弧度），避免 60Hz 机器锁头 */
  steerWobbleRad: number;
  /** 满怒必杀释放概率（0..1） */
  ultCastChance: number;
  /** 战意金球争抢距离倍率（0..1，降低新手敌骑抢夺中央大金球频率） */
  orbSeekScale: number;
  /** 烈焰熔坑主动避障边距（格，0=不主动微操绕坑，方便新手练习推坑绝杀） */
  pitAvoidPad: number;
  /** 是否开启残血集火（新手敌骑关闭，防止两蓝 2v1 围殴残血新手） */
  focusLowHp: boolean;
};

export type ArenaBrawlBotTuning = {
  maxHp: number;
  damageScale: number;
  speedCapScale: number;
  behavior: ArenaBrawlBotBehavior | null;
};

/**
 * 破阵擂台新手平滑成长梯度：
 * - rookie（0~89 杯或总胜场 < 2，且未达白银）：新手首战保护，敌骑更易读、拼枪友好、少抢金球不围殴，队友稳健助战；
 * - meadow（90~149 杯且已胜 ≥ 2 场）：见习进阶，敌骑强度温和抬升；
 * - oak（150~349 杯 · 橡木校场）：平滑过渡至标准 PvP 强度；
 * - standard（350+ 杯 · 白银及以上，或非破阵擂台模式）：完全对称标准竞技强度。
 */
export function resolveArenaBrawlTier(input: {
  mode: MatchModeId;
  trophies: number;
  wins: number;
}): ArenaBrawlRookieTier {
  if (!isArenaBrawlMode(input.mode)) {
    return 'standard';
  }
  const cups = Math.max(0, Math.floor(input.trophies));
  const wins = Math.max(0, Math.floor(input.wins));
  if (cups >= 350) {
    return 'standard';
  }
  if (cups >= 150) {
    return 'oak';
  }
  if (cups < 90 || wins < 2) {
    return 'rookie';
  }
  return 'meadow';
}

export function arenaBrawlBotTuning(
  tier: ArenaBrawlRookieTier,
  role: 'ally' | 'enemy',
): ArenaBrawlBotTuning {
  if (tier === 'standard') {
    return { maxHp: MAX_HP, damageScale: 1, speedCapScale: 1, behavior: null };
  }
  if (role === 'ally') {
    if (tier === 'rookie') {
      return {
        maxHp: 280,
        damageScale: 0.7,
        speedCapScale: 0.92,
        behavior: {
          intervalScale: 1.75,
          jitterScale: 1.45,
          steerLeadRatio: 0.65,
          steerWobbleRad: 0.06,
          ultCastChance: 0.55,
          orbSeekScale: 0.35,
          pitAvoidPad: 1.55,
          focusLowHp: false,
        },
      };
    }
    if (tier === 'meadow') {
      return {
        maxHp: 290,
        damageScale: 0.88,
        speedCapScale: 0.97,
        behavior: {
          intervalScale: 1.32,
          jitterScale: 1.22,
          steerLeadRatio: 0.85,
          steerWobbleRad: 0.02,
          ultCastChance: 0.85,
          orbSeekScale: 0.58,
          pitAvoidPad: 1.55,
          focusLowHp: true,
        },
      };
    }
    return {
      maxHp: MAX_HP,
      damageScale: 0.96,
      speedCapScale: 1,
      behavior: {
        intervalScale: 1.18,
        jitterScale: 1.1,
        steerLeadRatio: 0.94,
        steerWobbleRad: 0,
        ultCastChance: 0.95,
        orbSeekScale: 0.85,
        pitAvoidPad: 1.55,
        focusLowHp: true,
      },
    };
  }

  // role === 'enemy'
  if (tier === 'rookie') {
    return {
      maxHp: 235,
      damageScale: 0.66,
      speedCapScale: 0.8,
      behavior: {
        intervalScale: 2.55,
        jitterScale: 2.1,
        steerLeadRatio: 0.1,
        steerWobbleRad: 0.22,
        ultCastChance: 0.3,
        orbSeekScale: 0.28,
        pitAvoidPad: 0.2,
        focusLowHp: false,
      },
    };
  }
  if (tier === 'meadow') {
    return {
      maxHp: 245,
      damageScale: 0.72,
      speedCapScale: 0.84,
      behavior: {
        intervalScale: 2.2,
        jitterScale: 1.8,
        steerLeadRatio: 0.25,
        steerWobbleRad: 0.15,
        ultCastChance: 0.45,
        orbSeekScale: 0.42,
        pitAvoidPad: 0.45,
        focusLowHp: false,
      },
    };
  }
  return {
    maxHp: 275,
    damageScale: 0.86,
    speedCapScale: 0.93,
    behavior: {
      intervalScale: 1.48,
      jitterScale: 1.28,
      steerLeadRatio: 0.65,
      steerWobbleRad: 0.06,
      ultCastChance: 0.78,
      orbSeekScale: 0.78,
      pitAvoidPad: 1.1,
      focusLowHp: true,
    },
  };
}

export type BrawlPitSpec = {
  id: number;
  x: number;
  y: number;
  radius: number;
  side: 'north' | 'south';
};

export const ARENA_BRAWL_PITS: readonly BrawlPitSpec[] = [
  { id: 0, x: MAP_WIDTH * 0.31, y: 1.38, radius: 1.62, side: 'north' },
  { id: 1, x: MAP_WIDTH * 0.69, y: 1.38, radius: 1.62, side: 'north' },
  { id: 2, x: MAP_WIDTH * 0.31, y: MAP_HEIGHT - 1.38, radius: 1.62, side: 'south' },
  { id: 3, x: MAP_WIDTH * 0.69, y: MAP_HEIGHT - 1.38, radius: 1.62, side: 'south' },
] as const;

export type BrawlOrbKind = 'mega' | 'spark';

export type BrawlOrb = {
  id: number;
  kind: BrawlOrbKind;
  x: number;
  y: number;
  radius: number;
  age: number;
  life: number;
  dropVictimId?: number;
};

export type BrawlPitBurst = {
  pitId: number;
  x: number;
  y: number;
  remain: number;
  life: number;
};

export type ArenaBrawlSnapshot = {
  pits: readonly BrawlPitSpec[];
  orbs: readonly BrawlOrb[];
  bursts: readonly BrawlPitBurst[];
};

export type BrawlOrbPickupNotice = {
  ball: BallBody;
  kind: BrawlOrbKind;
  ultGain: number;
  cdRefund: number;
  healed: number;
  x: number;
  y: number;
};

export type BrawlPitEventNotice = {
  ball: BallBody;
  pit: BrawlPitSpec;
  lethal: boolean;
  hit: CollisionHit;
};

export type ArenaBrawlStepResult = {
  pitEvents: BrawlPitEventNotice[];
  pickups: BrawlOrbPickupNotice[];
  heals: HealPulse[];
};

const MEGA_SPOTS = [
  { x: MAP_WIDTH * 0.5, y: MAP_HEIGHT * 0.5 },
  { x: MAP_WIDTH * 0.38, y: MAP_HEIGHT * 0.5 },
  { x: MAP_WIDTH * 0.62, y: MAP_HEIGHT * 0.5 },
] as const;

function clampSafeOrbPos(x: number, y: number): { x: number; y: number } {
  let cx = Math.max(3.2, Math.min(MAP_WIDTH - 3.2, x));
  let cy = Math.max(3.8, Math.min(MAP_HEIGHT - 3.8, y));
  for (const pit of ARENA_BRAWL_PITS) {
    const dx = cx - pit.x;
    const dy = cy - pit.y;
    const d = Math.hypot(dx, dy);
    const minD = pit.radius + 1.4;
    if (d < minD) {
      if (d < 1e-6) {
        cy = pit.side === 'north' ? pit.y + minD : pit.y - minD;
      } else {
        cx = pit.x + (dx / d) * minD;
        cy = pit.y + (dy / d) * minD;
      }
    }
  }
  return {
    x: Math.max(3.0, Math.min(MAP_WIDTH - 3.0, cx)),
    y: Math.max(3.6, Math.min(MAP_HEIGHT - 3.6, cy)),
  };
}

function grantOrbReward(ball: BallBody, kind: BrawlOrbKind): { ultGain: number; cdRefund: number; healed: number } {
  const ultAdd = kind === 'mega' ? ARENA_BRAWL_MEGA_ULT : ARENA_BRAWL_SPARK_ULT;
  const cdRefund = kind === 'mega' ? ARENA_BRAWL_MEGA_CD_REFUND : ARENA_BRAWL_SPARK_CD_REFUND;
  const healAdd = kind === 'mega' ? ARENA_BRAWL_MEGA_HEAL : ARENA_BRAWL_SPARK_HEAL;
  const speedSec = kind === 'mega' ? ARENA_BRAWL_MEGA_SPEED_SEC : ARENA_BRAWL_SPARK_SPEED_SEC;

  const beforeUlt = ball.ultEnergy;
  ball.ultEnergy = Math.min(ULT_ENERGY_MAX, ball.ultEnergy + ultAdd);
  const ultGain = Math.max(0, Math.round(ball.ultEnergy - beforeUlt));

  ball.pendingCdRefund = (ball.pendingCdRefund ?? 0) + cdRefund;

  const beforeHp = ball.hp;
  ball.hp = Math.min(ball.maxHp, ball.hp + healAdd);
  const healed = Math.max(0, ball.hp - beforeHp);

  const freshSpeed = ball.potionSpeedRemain <= 0;
  ball.potionSpeedRemain = Math.max(ball.potionSpeedRemain, speedSec);
  if (freshSpeed) {
    const scale = POTION_SPEED_CAP / SPEED_CAP;
    ball.vx *= scale;
    ball.vy *= scale;
  }

  return { ultGain, cdRefund, healed };
}

export type ArenaBrawlField = {
  reset: () => void;
  onCombatHits: (hits: readonly CollisionHit[], balls: readonly BallBody[], active: boolean) => void;
  onKnockoutDrop: (x: number, y: number, victimId: number, active: boolean) => void;
  step: (
    dt: number,
    balls: readonly BallBody[],
    active: boolean,
    isPushedByEnemy: (victim: BallBody) => boolean,
  ) => ArenaBrawlStepResult;
  spawnOrbAt: (kind: BrawlOrbKind, x: number, y: number, dropVictimId?: number) => BrawlOrb;
  snapshot: (active: boolean) => ArenaBrawlSnapshot | null;
};

export function createArenaBrawlField(random: () => number = nextRandom): ArenaBrawlField {
  let orbs: BrawlOrb[] = [];
  let bursts: BrawlPitBurst[] = [];
  let nextOrbId = 1;
  let megaTimer = 1.5;
  let megaSpotCursor = 0;
  const dropIcds = new Map<number, number>();
  const bounceIcds = new Map<number, number>();

  const spawnOrbAt = (kind: BrawlOrbKind, x: number, y: number, dropVictimId?: number): BrawlOrb => {
    const safe = kind === 'mega' ? { x, y } : clampSafeOrbPos(x, y);
    const orb: BrawlOrb = {
      id: nextOrbId,
      kind,
      x: safe.x,
      y: safe.y,
      radius: kind === 'mega' ? 0.66 : 0.44,
      age: 0,
      life: kind === 'mega' ? 22 : 14,
      dropVictimId,
    };
    nextOrbId += 1;
    orbs.push(orb);
    if (orbs.length > 9) {
      const idx = orbs.findIndex((o) => o.kind === 'spark');
      if (idx >= 0) {
        orbs.splice(idx, 1);
      } else {
        orbs.shift();
      }
    }
    return orb;
  };

  return {
    reset() {
      orbs = [];
      bursts = [];
      megaTimer = 1.5;
      megaSpotCursor = 0;
      dropIcds.clear();
      bounceIcds.clear();
    },

    spawnOrbAt,

    onCombatHits(hits, balls, active) {
      if (!active || hits.length === 0) {
        return;
      }
      for (const hit of hits) {
        if (hit.environment || hit.damage < 12 || hit.sourceId === hit.victimId) {
          continue;
        }
        if ((dropIcds.get(hit.victimId) ?? 0) > 0) {
          continue;
        }
        const victim = balls.find((b) => b.id === hit.victimId);
        if (!victim || !victim.inPlay) {
          continue;
        }
        dropIcds.set(hit.victimId, 1.35);
        const source = balls.find((b) => b.id === hit.sourceId);
        const baseAng = source
          ? Math.atan2(source.y - victim.y, source.x - victim.x) + (random() - 0.5) * 1.1
          : random() * Math.PI * 2;
        const dist = 1.45;
        spawnOrbAt(
          'spark',
          victim.x + Math.cos(baseAng) * dist,
          victim.y + Math.sin(baseAng) * dist,
          victim.id,
        );
      }
    },

    onKnockoutDrop(x, y, victimId, active) {
      if (!active) {
        return;
      }
      for (const sign of [-1, 1] as const) {
        const ang = (sign > 0 ? 0.25 : Math.PI - 0.25) + (random() - 0.5) * 0.5;
        spawnOrbAt('spark', x + Math.cos(ang) * 1.2, y + Math.sin(ang) * 0.9, victimId);
      }
    },

    step(dt, balls, active, isPushedByEnemy) {
      const pitEvents: BrawlPitEventNotice[] = [];
      const pickups: BrawlOrbPickupNotice[] = [];
      const heals: HealPulse[] = [];
      if (!active) {
        return { pitEvents, pickups, heals };
      }

      const stepDt = Math.max(0, dt);
      for (const [id, rem] of dropIcds.entries()) {
        if (rem - stepDt <= 0) {
          dropIcds.delete(id);
        } else {
          dropIcds.set(id, rem - stepDt);
        }
      }
      for (const [id, rem] of bounceIcds.entries()) {
        if (rem - stepDt <= 0) {
          bounceIcds.delete(id);
        } else {
          bounceIcds.set(id, rem - stepDt);
        }
      }
      bursts = bursts
        .map((b) => ({ ...b, remain: b.remain - stepDt }))
        .filter((b) => b.remain > 0);

      // 1) 定时在擂台中轴刷新「战意大金球」
      megaTimer -= stepDt;
      if (megaTimer <= 0) {
        const megaCount = orbs.filter((o) => o.kind === 'mega').length;
        if (megaCount < 2) {
          for (let attempt = 0; attempt < MEGA_SPOTS.length; attempt += 1) {
            const spot = MEGA_SPOTS[(megaSpotCursor + attempt) % MEGA_SPOTS.length]!;
            const occupied = orbs.some((o) => Math.hypot(o.x - spot.x, o.y - spot.y) < 1.6);
            if (!occupied) {
              spawnOrbAt('mega', spot.x, spot.y);
              megaSpotCursor = (megaSpotCursor + attempt + 1) % MEGA_SPOTS.length;
              break;
            }
          }
        }
        megaTimer = 6.8;
      }

      // 2) 四边烈焰熔坑地形判定：仅被敌骑推/钩/击退/控场入坑才触发地形绝杀；自己开加速/冲刺或无受击误触边缘则弹性灼退防误自杀
      for (const ball of balls) {
        if (!ball.inPlay || ball.hp <= 0 || ball.invincibleRemain > 0 || ball.airborneRemain > 0) {
          continue;
        }
        for (const pit of ARENA_BRAWL_PITS) {
          const dist = Math.hypot(ball.x - pit.x, ball.y - pit.y);
          if (dist > pit.radius) {
            continue;
          }
          const spd = Math.hypot(ball.vx, ball.vy);
          const forcedIn =
            isPushedByEnemy(ball) ||
            ball.stunRemain > 0 ||
            ball.leechTargetId > 0 ||
            ball.hookYankRemain > 0 ||
            ball.waveSlamRemain > 0;
          if (forcedIn) {
            const dealt = applyHpLoss(ball, ball.hp + 999);
            bursts.push({
              pitId: pit.id,
              x: pit.x,
              y: pit.y,
              remain: 0.58,
              life: 0.58,
            });
            const hit: CollisionHit = {
              victimId: ball.id,
              sourceId: -1,
              victimLabel: ball.label,
              sourceLabel: '烈焰熔坑',
              damage: Math.max(1, dealt),
              knockback: 0,
              relSpeed: spd,
              threshold: 0,
              hitKind: 'skill',
              environment: true,
            };
            pitEvents.push({ ball, pit, lethal: true, hit });
            break;
          }
          if ((bounceIcds.get(ball.id) ?? 0) <= 0) {
            bounceIcds.set(ball.id, 0.7);
            const pushInwardY = pit.side === 'north' ? 1 : -1;
            ball.y = pit.y + pushInwardY * (pit.radius + 0.24);
            ball.vy = pushInwardY * Math.max(6.4, Math.abs(ball.vy));
            const maxNonLethal = Math.max(0, ball.hp - 20);
            const singe = maxNonLethal > 0 ? applyHpLoss(ball, Math.min(12, maxNonLethal)) : 0;
            const hit: CollisionHit = {
              victimId: ball.id,
              sourceId: -1,
              victimLabel: ball.label,
              sourceLabel: '熔炉火沿',
              damage: singe,
              knockback: 6.4,
              relSpeed: spd,
              threshold: 0,
              hitKind: 'skill',
              environment: true,
            };
            pitEvents.push({ ball, pit, lethal: false, hit });
          }
          break;
        }
      }

      // 3) 战意金球寿命推进与骑手拾取
      const remainingOrbs: BrawlOrb[] = [];
      for (const orb of orbs) {
        const nextAge = orb.age + stepDt;
        if (nextAge >= orb.life) {
          continue;
        }
        let picker: BallBody | null = null;
        let bestDist = Number.POSITIVE_INFINITY;
        for (const ball of balls) {
          if (!ball.inPlay || ball.hp <= 0) {
            continue;
          }
          if (orb.dropVictimId === ball.id && nextAge < 0.45) {
            continue;
          }
          const reach = ball.radius + orb.radius + 0.28;
          const d = Math.hypot(ball.x - orb.x, ball.y - orb.y);
          if (d <= reach && d < bestDist) {
            bestDist = d;
            picker = ball;
          }
        }
        if (picker) {
          const reward = grantOrbReward(picker, orb.kind);
          if (reward.healed >= 1) {
            heals.push({
              unitId: picker.id,
              amount: reward.healed,
              x: picker.x,
              y: picker.y,
              sourceId: picker.id,
            });
          }
          pickups.push({
            ball: picker,
            kind: orb.kind,
            ultGain: reward.ultGain,
            cdRefund: reward.cdRefund,
            healed: reward.healed,
            x: orb.x,
            y: orb.y,
          });
        } else {
          remainingOrbs.push({ ...orb, age: nextAge });
        }
      }
      orbs = remainingOrbs;

      return { pitEvents, pickups, heals };
    },

    snapshot(active) {
      if (!active) {
        return null;
      }
      return {
        pits: ARENA_BRAWL_PITS,
        orbs: orbs.map((o) => ({ ...o })),
        bursts: bursts.map((b) => ({ ...b })),
      };
    },
  };
}
