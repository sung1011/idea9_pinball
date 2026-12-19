import type { Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS, FLOOR_SPEED, SPEED_CAP } from '../core/constants';

const SKIN = BALL_RADIUS / 0.5;
const SPEAR_GOLD = 0xffe08a;
const WIND_IVORY = 0xfff8ea;
const WIND_AMBER = 0xf0b840;
const WIND_SHADE = 0x261a0e;

export const RUN_SPEED_FX = {
  /** 高于保底巡航速（2.5）一小段即渐显破风丝线，慢滑仍保持净空 */
  onsetSpeed: FLOOR_SPEED + 0.2,
  /** 开启连续尾流残影的速度门槛 */
  trailSpeed: 3.8,
  /** 开启前胸破风弓形气浪的冲刺门槛 */
  surgeSpeed: 6.4,
  /** 单帧大位移（闪现/换位/重开回场）立即断尾，防横跨地图拉线 */
  teleportJump: 1.8,
  trailMax: 12,
  trailMinStep: 0.13,
} as const;

export type SpeedFxState = {
  trail: Array<{ x: number; y: number }>;
  lastX: number;
  lastY: number;
  hasLast: boolean;
  windPhase: number;
};

export type SpeedFxMetrics = {
  active: boolean;
  speed: number;
  windFactor: number;
  trailFactor: number;
  surgeFactor: number;
  overFactor: number;
  forwardAlign: number;
  showBowWave: boolean;
};

export function createSpeedFxState(): SpeedFxState {
  return {
    trail: [],
    lastX: 0,
    lastY: 0,
    hasLast: false,
    windPhase: 0.22,
  };
}

export function resetSpeedFxState(state: SpeedFxState): void {
  state.trail.length = 0;
  state.hasLast = false;
  state.windPhase = 0.22;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / Math.max(1e-6, e1 - e0));
  return t * t * (3 - 2 * t);
}

function unit(x: number, y: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  if (len < 1e-6) {
    return { x: 1, y: 0 };
  }
  return { x: x / len, y: y / len };
}

/** 计算当前速度档位表现强度；纯函数便于自检核对。 */
export function evaluateSpeedFx(ball: BallBody, charging = false): SpeedFxMetrics {
  const speed = Math.hypot(ball.vx, ball.vy);
  const heading = ball.hasAim ? unit(ball.aimX, ball.aimY) : unit(ball.facingX, ball.facingY);
  const velDir = speed > 1e-5 ? unit(ball.vx, ball.vy) : heading;
  const forwardAlign = speed > 1e-5 ? velDir.x * heading.x + velDir.y * heading.y : 1;

  const ramBoost = ball.activeRamRemain > 0 ? 0.55 : 0;
  const potionBoost = ball.potionSpeedRemain > 0 && speed > FLOOR_SPEED + 0.15 ? 0.35 : 0;
  // 前段更快抬升，让对局常态中高速跑动也有清晰风感，而 <=2.7 保底慢滑仍为 0
  const rawWind = clamp01((speed - RUN_SPEED_FX.onsetSpeed) / (SPEED_CAP - RUN_SPEED_FX.onsetSpeed));
  const baseWind = Math.pow(rawWind, 0.72);
  const overFactor = clamp01((speed - SPEED_CAP) / 7.2);
  const windFactor = charging ? 1 : clamp01(baseWind + ramBoost * 0.7 + potionBoost + overFactor * 0.35);
  const trailFactor = charging
    ? 1
    : clamp01(smoothstep(RUN_SPEED_FX.trailSpeed, SPEED_CAP, speed) + ramBoost + overFactor * 0.42);
  const surgeRaw = charging
    ? 1
    : clamp01(
        smoothstep(RUN_SPEED_FX.surgeSpeed, SPEED_CAP + 0.8, speed) * 0.78 +
          (ball.activeRamRemain > 0 ? 0.72 : 0) +
          (ball.potionSpeedRemain > 0 && speed > 5.8 ? 0.42 : 0) +
          overFactor * 0.8,
      );
  const showBowWave =
    surgeRaw > 0.14 && (charging || (speed > FLOOR_SPEED + 0.5 && forwardAlign > 0.28));

  return {
    active: windFactor > 0.02 || trailFactor > 0.02 || charging,
    speed,
    windFactor,
    trailFactor,
    surgeFactor: surgeRaw,
    overFactor,
    forwardAlign,
    showBowWave,
  };
}

/**
 * 在单位底层 `fx` 绘制多档位奔跑速度感特效：
 * 1. 中高速（>2.7）：马肩与两胁向后流动滑掠的高对比羊皮暖白破风气流丝线；
 * 2. 疾驰档（>3.8 / 主动撞）：沿真实运动轨迹弯曲收束的阵营流线掠影带、渐隐残影与卷尘金星；
 * 3. 冲锋/超速档（>=6.4 / 开局冲锋 / 主动撞 / 技能超速）：马胸前方分开空气的新月破风弓形气浪弧（枪尖刺穿气浪中心）。
 */
export function syncBallSpeedFx(
  g: Graphics,
  state: SpeedFxState,
  ball: BallBody,
  opts: { charging?: boolean; dt?: number } = {},
): SpeedFxMetrics {
  const dt = Number.isFinite(opts.dt) ? Math.max(0, opts.dt ?? 0) : 0;
  const charging = opts.charging === true;

  if (state.hasLast) {
    const jump = Math.hypot(ball.x - state.lastX, ball.y - state.lastY);
    if (jump > RUN_SPEED_FX.teleportJump) {
      state.trail.length = 0;
    }
  }
  state.lastX = ball.x;
  state.lastY = ball.y;
  state.hasLast = true;

  const metrics = evaluateSpeedFx(ball, charging);
  if (dt > 0 && metrics.active) {
    state.windPhase = (state.windPhase + dt * (3.8 + metrics.speed * 0.82)) % 1;
  }

  if (metrics.trailFactor > 0.04) {
    const head = state.trail[0];
    if (
      !head ||
      Math.hypot(ball.x - head.x, ball.y - head.y) >= RUN_SPEED_FX.trailMinStep ||
      charging
    ) {
      state.trail.unshift({ x: ball.x, y: ball.y });
      if (state.trail.length > RUN_SPEED_FX.trailMax) {
        state.trail.length = RUN_SPEED_FX.trailMax;
      }
    }
  } else if (state.trail.length > 0) {
    state.trail.pop();
  }

  g.clear();
  if (!metrics.active && state.trail.length < 2) {
    return metrics;
  }

  const heading = ball.hasAim ? unit(ball.aimX, ball.aimY) : unit(ball.facingX, ball.facingY);
  const { x: fx, y: fy } = metrics.speed > 1e-5 ? unit(ball.vx, ball.vy) : heading;
  const px = -fy;
  const py = fx;

  // 层 1：弯曲历史轨迹尾流带 + 阵营掠影残像（随真实弹道拐弯）
  if (state.trail.length >= 2 && metrics.trailFactor > 0.03) {
    const tf = metrics.trailFactor;
    for (let i = 1; i < state.trail.length; i += 1) {
      const ratio = 1 - i / state.trail.length;
      const lx = state.trail[i].x - ball.x;
      const ly = state.trail[i].y - ball.y;
      const prevLx = state.trail[i - 1].x - ball.x;
      const prevLy = state.trail[i - 1].y - ball.y;

      g.moveTo(prevLx, prevLy);
      g.lineTo(lx, ly);
      g.stroke({
        color: ball.color,
        width: BALL_RADIUS * (0.78 * ratio + 0.16) * (0.68 + 0.32 * tf),
        cap: 'round',
        alpha: 0.2 * ratio * tf,
      });

      if (i % 2 === 1 || charging) {
        g.circle(lx, ly, BALL_RADIUS * (0.8 * ratio + 0.12));
        g.fill({ color: ball.color, alpha: 0.21 * ratio * tf });
      }
    }
  }

  // 层 2：马肩与两胁动态向后流淌的高对比破风气流丝线
  if (metrics.windFactor > 0.02) {
    const wf = metrics.windFactor;
    const of = metrics.overFactor;
    const lanes = [
      { side: -0.54, phaseOff: 0.0, lenMul: 1.12, startOff: 0.18, gold: false },
      { side: 0.54, phaseOff: 0.5, lenMul: 1.12, startOff: 0.18, gold: false },
      { side: -0.36, phaseOff: 0.24, lenMul: 1.28, startOff: -0.02, gold: true },
      { side: 0.36, phaseOff: 0.74, lenMul: 1.28, startOff: -0.02, gold: true },
      { side: -0.7, phaseOff: 0.38, lenMul: 0.92, startOff: 0.28, gold: false },
      { side: 0.7, phaseOff: 0.88, lenMul: 0.92, startOff: 0.28, gold: false },
    ] as const;

    const activeLanes = wf > 0.45 || of > 0.05 ? lanes.length : 4;
    for (let i = 0; i < activeLanes; i += 1) {
      const lane = lanes[i];
      const p = (state.windPhase + lane.phaseOff) % 1;
      const env = Math.sin(p * Math.PI);
      if (env <= 0.06) {
        continue;
      }
      const glide = (lane.startOff - p * (0.58 + 0.48 * wf + 0.38 * of)) * SKIN;
      const streakLen = (0.42 + 0.66 * wf + 0.52 * of) * lane.lenMul * (0.58 + 0.42 * env) * SKIN;
      const lat0 = lane.side * (0.94 + 0.08 * p) * SKIN;
      const lat1 = lane.side * (1.04 + 0.2 * p) * SKIN;

      const x0 = fx * glide + px * lat0;
      const y0 = fy * glide + py * lat0;
      const x1 = fx * (glide - streakLen) + px * lat1;
      const y1 = fy * (glide - streakLen) + py * lat1;
      const xm = (x0 + x1) * 0.5 + px * (lane.side * 0.06 * SKIN);
      const ym = (y0 + y1) * 0.5 + py * (lane.side * 0.06 * SKIN);

      // 轻卡通微暗底衬（让浅色破风线在草地上锐利跃出）
      g.moveTo(x0, y0);
      g.quadraticCurveTo(xm, ym, x1, y1);
      g.stroke({
        color: WIND_SHADE,
        width: (0.095 + 0.04 * wf) * env * SKIN,
        cap: 'round',
        alpha: (0.18 + 0.18 * wf) * env,
      });

      // 阵营/琥珀过渡边（T4+ 或加速触发态融入伴骑血脉流光）
      const mountMods = ball.mountMods;
      const useMountStream =
        Boolean(mountMods) &&
        (mountMods!.tier >= 4 ||
          mountMods!.isHybrid ||
          (ball.mountAccelBurstRemain ?? 0) > 0 ||
          (ball.mountFieryBurstRemain ?? 0) > 0);
      const streamColor = useMountStream
        ? lane.gold
          ? mountMods!.secondaryColor
          : mountMods!.primaryColor
        : lane.gold && (metrics.surgeFactor > 0.28 || of > 0.08)
          ? WIND_AMBER
          : ball.color;
      g.moveTo(x0, y0);
      g.quadraticCurveTo(xm, ym, x1, y1);
      g.stroke({
        color: streamColor,
        width: (0.072 + 0.036 * wf) * env * SKIN,
        cap: 'round',
        alpha: (0.38 + 0.34 * wf) * env,
      });

      // 羊皮暖白高光风芯
      g.moveTo(x0, y0);
      g.quadraticCurveTo(xm, ym, x1, y1);
      g.stroke({
        color: lane.gold && of > 0.18 ? SPEAR_GOLD : WIND_IVORY,
        width: (0.038 + 0.024 * wf) * env * SKIN,
        cap: 'round',
        alpha: (0.54 + 0.4 * wf) * env,
      });
    }
  }

  // 层 3：高速冲锋/超速时马胸前弓破风气浪弧（新月分风双翼，让开中心 2.24 枪尖）
  if (metrics.showBowWave) {
    const sf = metrics.surgeFactor;
    const pulse = 0.9 + 0.1 * Math.sin(state.windPhase * Math.PI * 4);
    const nose = (0.74 + 0.15 * metrics.overFactor) * pulse * SKIN;
    const wingBack = nose - (0.42 + 0.16 * sf) * SKIN;
    const wingSpan = (0.68 + 0.24 * sf) * SKIN;

    for (const side of [-1, 1] as const) {
      const sx = fx * nose + px * (side * 0.085 * SKIN);
      const sy = fy * nose + py * (side * 0.085 * SKIN);
      const cx = fx * (nose - 0.05 * SKIN) + px * (side * wingSpan * 0.64);
      const cy = fy * (nose - 0.05 * SKIN) + py * (side * wingSpan * 0.64);
      const ex = fx * wingBack + px * (side * wingSpan);
      const ey = fy * wingBack + py * (side * wingSpan);

      g.moveTo(sx, sy);
      g.quadraticCurveTo(cx, cy, ex, ey);
      g.stroke({
        color: WIND_SHADE,
        width: 0.105 * sf * SKIN,
        cap: 'round',
        alpha: 0.26 * sf,
      });

      g.moveTo(sx, sy);
      g.quadraticCurveTo(cx, cy, ex, ey);
      g.stroke({
        color: metrics.overFactor > 0.12 ? SPEAR_GOLD : ball.color,
        width: 0.078 * sf * SKIN,
        cap: 'round',
        alpha: 0.56 * sf,
      });

      g.moveTo(sx, sy);
      g.quadraticCurveTo(cx, cy, ex, ey);
      g.stroke({
        color: WIND_IVORY,
        width: 0.042 * sf * SKIN,
        cap: 'round',
        alpha: 0.88 * sf,
      });
    }
  }

  // 层 4：疾风尾流卷起的细碎金沙风星
  if (metrics.trailFactor > 0.22) {
    const mf = metrics.trailFactor;
    for (let i = 1; i <= 4; i += 1) {
      const p = (state.windPhase * 1.3 + i * 0.23) % 1;
      const env = Math.sin(p * Math.PI);
      const d = (0.4 + (i * 0.25 + p * 0.48) * (0.85 + 0.4 * metrics.overFactor)) * SKIN;
      const sway = (i % 2 === 0 ? 1 : -1) * (0.12 + 0.13 * p) * SKIN;
      const r = (0.044 + 0.026 * (1 - p)) * mf * SKIN;
      g.circle(-fx * d + px * sway, -fy * d + py * sway, r);
      g.fill({
        color: i % 2 === 0 ? SPEAR_GOLD : WIND_IVORY,
        alpha: 0.56 * mf * env,
      });
    }
  }

  return metrics;
}
