import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS, FLOOR_SPEED, REST_SPEED, SPEED_CAP } from '../core/constants';
import { hookRiderRotation } from './hookRiderArt';
import { getHeroRiderArts, HERO_RIDER_SPECS, heroRiderJointLocal } from './heroRiderArt';
import { hookRiderJointLocal, HOOK_RIDER_RUN_JOINTS } from './hookRiderRunArt';

const HP_CLEAR_Y = -0.74 * (BALL_RADIUS / 0.5) + 0.1 * (BALL_RADIUS / 0.5);

/** 后蹄贴地扬尘：只视觉。同向少、侧滑中、反向多，再乘实际速度；近静止无尘。 */
export const HOOF_DUST = {
  cap: 160,
  ownerCap: 40,
  jumpClear: 1.6,
  rest: REST_SPEED,
  same: 0.3,
  side: 0.64,
  reverse: 1,
  emitPerSec: 38,
  minSize: 0.145,
  sizeSpan: 0.205,
  maxAlpha: 0.395,
  minLife: 0.4,
  lifeSpan: 0.22,
  colors: [0xe8d6ad, 0xd1b075, 0xb39058] as const,
  highlightColor: 0xfff4d9,
  shadowColor: 0x5c4324,
  rimColor: 0x3f2d17,
  clodColors: [0x543b1e, 0x3f6128] as const,
} as const;

export type HoofDustSample = {
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  hasAim?: boolean;
  aimX?: number;
  aimY?: number;
};

export type HoofDustView = {
  root: Container;
  sync: (balls: readonly BallBody[], dt: number) => void;
  clear: () => void;
  liveCount: () => number;
  ownerLive: (id: number) => number;
};

type Puff = {
  live: boolean;
  x: number;
  y: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  size: number;
  growth: number;
  life: number;
  age: number;
  alpha: number;
  intensity: number;
  color: number;
  lobeAng: number;
  spin: number;
  /** 0=无碎屑，1=深褐泥块，2=比武场草皮碎屑 */
  clodKind: 0 | 1 | 2;
  clodSide: number;
  /** 侧滑/反向/急刹贴地犁痕强度 0..1 */
  skid: number;
  owner: number;
  /** 坐骑血脉蹄印粒子色（0 表示普通尘土） */
  accentColor: number;
};

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
}

export function unitVec(x: number, y: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  if (len < 1e-6) {
    return { x: 0, y: 0 };
  }
  return { x: x / len, y: y / len };
}

export function hoofDustHeading(
  sample: Pick<HoofDustSample, 'facingX' | 'facingY' | 'hasAim' | 'aimX' | 'aimY'>,
): { x: number; y: number } {
  if (sample.hasAim) {
    return unitVec(sample.aimX ?? 0, sample.aimY ?? 0);
  }
  return unitVec(sample.facingX, sample.facingY);
}

/** 朝向与位移点积：1 同向，0 侧滑，-1 反向。 */
export function hoofDustAlong(sample: HoofDustSample): number {
  const speed = Math.hypot(sample.vx, sample.vy);
  if (speed <= HOOF_DUST.rest) {
    return 1;
  }
  const head = hoofDustHeading(sample);
  const vel = unitVec(sample.vx, sample.vy);
  return vel.x * head.x + vel.y * head.y;
}

/** 同向少、侧滑中、反向多。 */
export function hoofDustAlignFactor(along: number): number {
  const a = Math.max(-1, Math.min(1, along));
  if (a >= 0) {
    return HOOF_DUST.side + (HOOF_DUST.same - HOOF_DUST.side) * a;
  }
  return HOOF_DUST.side + (HOOF_DUST.reverse - HOOF_DUST.side) * -a;
}

/** 近静止无尘，低速减弱，高速才满。不单独看角度。 */
export function hoofDustSpeedFactor(speed: number): number {
  if (!(speed > HOOF_DUST.rest)) {
    return 0;
  }
  const rise = smoothstep(HOOF_DUST.rest, FLOOR_SPEED, speed);
  return rise * (0.52 + 0.48 * clamp01(speed / SPEED_CAP));
}

export function hoofDustIntensity(sample: HoofDustSample): number {
  const speed = Math.hypot(sample.vx, sample.vy);
  return hoofDustAlignFactor(hoofDustAlong(sample)) * hoofDustSpeedFactor(speed);
}

export function hoofDustPuffSize(intensity: number): number {
  return HOOF_DUST.minSize + HOOF_DUST.sizeSpan * clamp01(intensity);
}

export function hoofDustDragDir(vx: number, vy: number): { x: number; y: number } {
  const vel = unitVec(vx, vy);
  return { x: -vel.x, y: -vel.y };
}

function rotateLocal(lx: number, ly: number, rot: number): { x: number; y: number } {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return { x: lx * c - ly * s, y: lx * s + ly * c };
}

/** 后左/后右蹄在世界坐标，贴地、在马头反向。 */
export function hoofDustEmitOrigins(
  ball: Pick<BallBody, 'x' | 'y' | 'facingX' | 'facingY' | 'hasAim' | 'aimX' | 'aimY'> & { hero?: BallBody['hero'] },
): readonly [{ x: number; y: number }, { x: number; y: number }] {
  const head = hoofDustHeading(ball);
  const rot = hookRiderRotation(head.x, head.y);
  const hero = ball.hero;
  const useHeroSpec = Boolean(hero && getHeroRiderArts());
  const joints = useHeroSpec && hero ? HERO_RIDER_SPECS[hero].joints : HOOK_RIDER_RUN_JOINTS;
  const hl = useHeroSpec && hero ? heroRiderJointLocal(hero, joints.hl.x, joints.hl.y) : hookRiderJointLocal(joints.hl.x, joints.hl.y);
  const hr = useHeroSpec && hero ? heroRiderJointLocal(hero, joints.hr.x, joints.hr.y) : hookRiderJointLocal(joints.hr.x, joints.hr.y);
  const a = rotateLocal(hl.x, hl.y, rot);
  const b = rotateLocal(hr.x, hr.y, rot);
  return [
    { x: ball.x + a.x, y: ball.y + a.y },
    { x: ball.x + b.x, y: ball.y + b.y },
  ];
}

export function hoofDustBelowChrome(ballY: number, puffY: number): boolean {
  return puffY > ballY + HP_CLEAR_Y;
}

function hash01(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function makePuff(): Puff {
  return {
    live: false,
    x: 0,
    y: 0,
    ox: 0,
    oy: 0,
    vx: 0,
    vy: 0,
    size: 0,
    growth: 0,
    life: 0,
    age: 0,
    alpha: 0,
    intensity: 0,
    color: HOOF_DUST.colors[0],
    lobeAng: 0,
    spin: 0,
    clodKind: 0,
    clodSide: 0,
    skid: 0,
    owner: -1,
    accentColor: 0,
  };
}

/** 前段保持饱满团雾可读性，后段平滑散开的曲线 */
function puffEnvelope(t: number): number {
  if (t < 0.34) {
    return 0.78 + 0.22 * (t / 0.34);
  }
  const rest = clamp01((t - 0.34) / 0.66);
  return (1 - rest) * (1 - 0.45 * rest);
}

/**
 * 分层绘制马蹄扬尘（轻卡通高辨识草地对比度，且严格压低上沿不遮挡血条/倒三角）：
 * 1. 侧滑/反向/急刹时的贴地深褐+浅沙双色蹄铁犁痕；
 * 2. 贴地暗土影瓣 + 轻卡通柔边翻滚双子烟云团 + 受光暖沙亮冠；
 * 3. 铁蹄刨飞的深褐泥块与比武场草皮碎屑（短促微跳落草）；
 * 4. 伴骑血脉蹄印光尘（赤焰火星 / 星霜冰屑 / 青岚风叶 / 异变双色粒子）。
 */
function drawPuffs(g: Graphics, puffs: readonly Puff[]): void {
  g.clear();

  // 底层：高摩擦侧滑/急刹蹄铁擦地双层犁痕
  for (const puff of puffs) {
    if (!puff.live || puff.skid <= 0.02) {
      continue;
    }
    const t = clamp01(puff.age / puff.life);
    if (t >= 0.56) {
      continue;
    }
    const sf = (1 - t / 0.56) * puff.skid;
    const dx = puff.x - puff.ox;
    const dy = puff.y - puff.oy;
    if (dx * dx + dy * dy < 1e-4) {
      continue;
    }
    g.moveTo(puff.ox, puff.oy);
    g.lineTo(puff.x, puff.y);
    g.stroke({
      color: HOOF_DUST.rimColor,
      width: puff.size * 0.68 * sf,
      cap: 'round',
      alpha: Math.min(HOOF_DUST.maxAlpha, 0.34 * sf),
    });
    g.moveTo(puff.ox, puff.oy);
    g.lineTo(puff.x - dx * 0.15, puff.y - dy * 0.15);
    g.stroke({
      color: puff.accentColor || HOOF_DUST.colors[1],
      width: puff.size * 0.32 * sf,
      cap: 'round',
      alpha: Math.min(HOOF_DUST.maxAlpha, 0.28 * sf),
    });
  }

  // 主层：多瓣立体翻滚烟云与刨飞草泥碎屑
  for (const puff of puffs) {
    if (!puff.live) {
      continue;
    }
    const t = clamp01(puff.age / puff.life);
    const fade = puffEnvelope(t);
    const easeOut = 1 - (1 - t) * (1 - t);
    const radius = puff.size * (1 + puff.growth * easeOut);
    const baseAlpha = Math.min(HOOF_DUST.maxAlpha, puff.alpha * fade);

    const ang = puff.lobeAng + puff.spin * t;
    const lobeDist = radius * (0.34 + 0.14 * easeOut);
    const lx = puff.x + Math.cos(ang) * lobeDist;
    // 俯视贴地扁平压缩纵轴，避免向上溢出遮挡血条/金色倒三角
    const ly = puff.y + Math.sin(ang) * lobeDist * 0.46;

    // 1. 底层暗土体积影瓣（让浅色烟云在绿草坪上稳稳立住）
    g.circle(puff.x + radius * 0.1, puff.y + radius * 0.14, radius * 0.9);
    g.fill({ color: HOOF_DUST.shadowColor, alpha: baseAlpha * 0.62 });

    // 2. 主烟云团 + 翻滚副云瓣（带柔和深土边增强轻卡通轮廓感）
    g.circle(puff.x, puff.y, radius);
    g.fill({ color: puff.color, alpha: baseAlpha });
    g.stroke({ color: HOOF_DUST.rimColor, width: radius * 0.09, alpha: baseAlpha * 0.45 });

    g.circle(lx, ly, radius * 0.66);
    g.fill({ color: puff.color, alpha: baseAlpha * 0.92 });

    // 3. 受光暖沙亮冠（伴骑装备时混入血脉光泽）
    if (t < 0.68) {
      const hf = 1 - t / 0.68;
      g.circle(puff.x - radius * 0.18, puff.y - radius * 0.16, radius * 0.48);
      g.fill({
        color: puff.accentColor || HOOF_DUST.highlightColor,
        alpha: Math.min(HOOF_DUST.maxAlpha, baseAlpha * 0.82 * hf),
      });
    }

    // 4. 铁蹄刨飞的泥块、草皮或血脉火星碎屑
    if (puff.clodKind !== 0 && t < 0.82) {
      const ct = t / 0.82;
      const cf = 1 - ct * ct;
      const dx = puff.x - puff.ox;
      const dy = puff.y - puff.oy;
      const hop = 4 * ct * (1 - ct) * (0.035 + 0.04 * puff.intensity);
      const cx = puff.ox + dx * 1.24 - dy * puff.clodSide * 0.16;
      const cy = puff.oy + dy * 1.24 + dx * puff.clodSide * 0.16 - hop;
      const cr = Math.max(0.055, puff.size * (0.28 + 0.09 * puff.intensity) * (1 - 0.2 * ct));
      const clodColor = puff.accentColor || HOOF_DUST.clodColors[puff.clodKind - 1];
      const clodAlpha = Math.min(HOOF_DUST.maxAlpha, (0.33 + 0.065 * puff.intensity) * cf);
      g.ellipse(cx, cy, cr * 1.32, cr * 0.86);
      g.fill({ color: clodColor, alpha: clodAlpha });
      g.stroke({ color: HOOF_DUST.rimColor, width: 0.022, alpha: clodAlpha * 0.85 });
    }
  }
}

/** 世界层扬尘，画在骑装之下，不进残影、不改物理。 */
export function createHoofDustView(): HoofDustView {
  const root = new Container();
  root.eventMode = 'none';
  const gfx = new Graphics();
  gfx.eventMode = 'none';
  root.addChild(gfx);
  const puffs: Puff[] = Array.from({ length: HOOF_DUST.cap }, makePuff);
  const last = new Map<number, { x: number; y: number }>();
  const accrue = new Map<number, number>();
  let stamp = 1;

  const clearOwner = (owner: number): void => {
    for (const puff of puffs) {
      if (puff.owner === owner) {
        puff.live = false;
      }
    }
    accrue.set(owner, 0);
  };

  const ownerLive = (id: number): number => {
    let n = 0;
    for (const puff of puffs) {
      if (puff.live && puff.owner === id) {
        n += 1;
      }
    }
    return n;
  };

  const oldestOf = (id: number): Puff | null => {
    let oldest: Puff | null = null;
    let oldestAge = -1;
    for (const puff of puffs) {
      if (!puff.live || puff.owner !== id) {
        continue;
      }
      const age = puff.age / puff.life;
      if (age > oldestAge) {
        oldest = puff;
        oldestAge = age;
      }
    }
    return oldest;
  };

  const alloc = (owner: number): Puff | null => {
    for (const puff of puffs) {
      if (!puff.live) {
        return puff;
      }
    }
    const own = ownerLive(owner);
    if (own >= HOOF_DUST.ownerCap) {
      return oldestOf(owner);
    }
    if (own > 0) {
      return oldestOf(owner);
    }
    const counts = new Map<number, number>();
    for (const puff of puffs) {
      if (!puff.live) {
        continue;
      }
      counts.set(puff.owner, (counts.get(puff.owner) ?? 0) + 1);
    }
    let richest = -1;
    let richestN = 0;
    for (const [id, n] of counts) {
      if (n > richestN) {
        richest = id;
        richestN = n;
      }
    }
    if (richestN > HOOF_DUST.ownerCap) {
      return oldestOf(richest);
    }
    return null;
  };

  const emit = (ball: BallBody, intensity: number, drag: { x: number; y: number }, dt: number): void => {
    if (intensity <= 1e-4 || dt <= 0) {
      accrue.set(ball.id, 0);
      return;
    }
    const reining = clamp01(ball.reiningIntensity ?? 0);
    const braking = ball.frictionMul > 1.2 ? 1.2 : 1 + 0.48 * reining;
    const add = intensity * HOOF_DUST.emitPerSec * braking * dt;
    const next = (accrue.get(ball.id) ?? 0) + add;
    const n = Math.floor(next);
    accrue.set(ball.id, next - n);
    if (n <= 0) {
      return;
    }
    const origins = hoofDustEmitOrigins(ball);
    const size = hoofDustPuffSize(intensity);
    const speed = Math.hypot(ball.vx, ball.vy);
    const skidBase = ball.frictionMul > 1.2 ? 1 : Math.max(reining, clamp01((intensity - 0.4) / 0.46));

    for (let i = 0; i < n; i += 1) {
      stamp += 1;
      const hoofIdx = stamp & 1;
      const origin = origins[hoofIdx];
      const side = hash01(stamp) - 0.5;
      const along = 0.38 + 0.56 * hash01(stamp + 17);
      const puff = alloc(ball.id);
      if (!puff) {
        continue;
      }
      const spread = 0.08 + 0.11 * intensity;
      const ox = origin.x + drag.y * side * spread;
      const oy = origin.y - drag.x * side * spread;
      const driftMul = (0.5 + 0.96 * along) * (0.35 + 0.082 * speed) * (0.78 + 0.34 * intensity);

      puff.live = true;
      puff.owner = ball.id;
      puff.ox = ox;
      puff.oy = oy;
      puff.x = ox;
      puff.y = oy;
      puff.vx = drag.x * driftMul;
      puff.vy = drag.y * driftMul;
      puff.size = size * (0.8 + 0.28 * hash01(stamp + 3));
      puff.growth = 0.58 + 0.38 * intensity;
      puff.life = HOOF_DUST.minLife + HOOF_DUST.lifeSpan * intensity;
      puff.age = 0;
      puff.intensity = intensity;
      puff.alpha = Math.min(HOOF_DUST.maxAlpha, 0.28 + 0.115 * intensity);
      puff.color = HOOF_DUST.colors[stamp % HOOF_DUST.colors.length];
      puff.lobeAng = hash01(stamp * 5 + 11) * Math.PI * 2;
      puff.spin = (hoofIdx === 0 ? -1 : 1) * (2.4 + 2.4 * hash01(stamp * 7));
      puff.clodKind = stamp % 3 === 0 ? 0 : ((stamp % 2 === 0 ? 2 : 1) as 1 | 2);
      puff.clodSide = (hoofIdx === 0 ? -1 : 1) * (0.5 + 0.5 * hash01(stamp * 13));
      puff.skid = skidBase;
      const mountMods = ball.mountMods;
      if (mountMods && mountMods.tier >= 2) {
        const useSecond = (mountMods.isHybrid || mountMods.tier >= 4) && (stamp & 1) === 1;
        puff.accentColor = useSecond ? mountMods.secondaryColor : mountMods.primaryColor;
      } else {
        puff.accentColor = 0;
      }
    }
  };

  const sync = (balls: readonly BallBody[], dt: number): void => {
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    const seen = new Set<number>();
    for (const ball of balls) {
      seen.add(ball.id);
      const prev = last.get(ball.id);
      if (prev && Math.hypot(ball.x - prev.x, ball.y - prev.y) > HOOF_DUST.jumpClear) {
        clearOwner(ball.id);
      }
      last.set(ball.id, { x: ball.x, y: ball.y });
      if (!ball.inPlay) {
        clearOwner(ball.id);
        continue;
      }
      const baseIntensity = hoofDustIntensity(ball);
      const reiningBoost = clamp01(ball.reiningIntensity ?? 0) * 0.65;
      const chargeKick = (ball.gallopCharge ?? 0) > 0.72 ? (ball.gallopCharge - 0.72) * 0.55 : 0;
      const intensity =
        baseIntensity <= 1e-4 ? 0 : clamp01(Math.max(baseIntensity + reiningBoost, baseIntensity + chargeKick));
      emit(ball, intensity, hoofDustDragDir(ball.vx, ball.vy), step);
    }
    for (const id of [...last.keys()]) {
      if (!seen.has(id)) {
        clearOwner(id);
        last.delete(id);
        accrue.delete(id);
      }
    }
    for (const puff of puffs) {
      if (!puff.live) {
        continue;
      }
      puff.age += step;
      puff.x += puff.vx * step;
      puff.y += puff.vy * step;
      const damp = Math.exp(-5.2 * step);
      puff.vx *= damp;
      puff.vy *= damp;
      if (puff.age >= puff.life) {
        puff.live = false;
      }
    }
    drawPuffs(gfx, puffs);
  };

  const clear = (): void => {
    for (const puff of puffs) {
      puff.live = false;
    }
    last.clear();
    accrue.clear();
    gfx.clear();
  };

  const liveCount = (): number => puffs.reduce((n, puff) => n + (puff.live ? 1 : 0), 0);

  return { root, sync, clear, liveCount, ownerLive };
}
