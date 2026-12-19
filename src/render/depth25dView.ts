import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from '../core/arenaBounds';
import { BALL_RADIUS, MAP_HEIGHT, MAP_WIDTH } from '../core/constants';
import { isLargeMapMode, type MatchModeId } from '../core/matchMode';
import type { BattleCameraSnapshot } from './battleCamera';

/**
 * 全场统一的轻 2.5D 斜上左光照与伪 Z 轴投影参数（纯表现层，绝不改逻辑碰撞与 1:1 平面几何）：
 * - 光源来自左上方，地面斜投影统一向右下方 (+ox, +oy) 投射；
 * - 单位升空 visualZ > 0 时，本体向屏幕上移 (-liftY * z) 并微幅透视放大 (1 + scalePerZ * z)，
 *   同时地面投影沿光照方向拉远、缩小并柔和淡化，形成一眼可辨的立体高度感。
 */
export const LIGHT_25D = {
  ox: 0.24,
  oy: 0.32,
  liftY: 0.56,
  scalePerZ: 0.135,
  shadowDriftX: 0.38,
  shadowDriftY: 0.48,
} as const;

export type Depth25dTheme = 'daylight' | 'celestial' | 'forge' | 'marble';

export type Depth25dStats = {
  shadowCount: number;
  moteCount: number;
  maxVisualZ: number;
  theme: Depth25dTheme;
};

export type Depth25dSyncOpts = {
  mode: MatchModeId;
  balls: readonly BallBody[];
  camSnap?: BattleCameraSnapshot | null;
  dt: number;
  hurtFlashOf?: (ballId: number) => number;
  zOut?: Map<number, number>;
};

export type Depth25dView = {
  /** 挂载于所有单位与 PvE 建筑正下方的统一地面斜投影层 */
  under: Container;
  /** 挂载于战斗特效之上、飘字之下的轻视差环境光与前景微尘/云影层 */
  over: Container;
  sync: (opts: Depth25dSyncOpts) => void;
  clear: () => void;
  stats: () => Depth25dStats;
};

const PINNED_STRUCTURE_ROLES = new Set<NonNullable<BallBody['pveRole']>>([
  'flag',
  'resonator',
  'bastion',
  'watchBeacon',
  'cliffCannon',
  'shieldBallista',
  'corruptFont',
  'cart',
  'railCart',
  'astrolabe',
  'siegeRam',
]);

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function hash01(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** 按玩法与战役章节映射 2.5D 环境光影主题（晴日草场 / 星穹暗夜 / 熔岩铁城 / 圣殿大理石）。 */
export function depth25dThemeForMode(mode: MatchModeId): Depth25dTheme {
  if (mode === 'pveCh2' || mode === 'pveCh5' || mode === 'pveCh7' || mode === 'pveCh10') {
    return 'celestial';
  }
  if (mode === 'bombTag' || mode === 'pveCh3' || mode === 'pveCh8') {
    return 'forge';
  }
  if (mode === 'controlPoint' || mode === 'royalPinball') {
    return 'marble';
  }
  return 'daylight';
}

/**
 * 纯表现伪 Z 轴高度解算（单位：逻辑格，0 = 贴地，~1.25 = 跃空顶点）：
 * 1) 滞空（如震锤 3·踏岳、跨壕跃击）输出平滑抛物线高跃弧；
 * 2) 虚影穿行（闪弧 phaseRemain）输出轻盈悬浮弧；
 * 3) 高速冲锋叠加细微步态起伏 + 受击轻震浮，消除纯平面滑行感；
 * 4) 固定建筑（帅旗/光塔/弩车/堡垒）恒定贴地 z = 0。
 */
export function computeUnitVisualZ(ball: BallBody, clock: number, hurtFlash = 0): number {
  if (!ball.inPlay) {
    return 0;
  }
  if (ball.pveRole && PINNED_STRUCTURE_ROLES.has(ball.pveRole)) {
    return 0;
  }

  let z = 0;
  if (ball.airborneRemain > 1e-4) {
    const dur = ball.airborneRemain > 0.48 ? 0.68 : 0.46;
    const phase = clamp(ball.airborneRemain / dur, 0.04, 0.96);
    z = Math.sin(phase * Math.PI) * 1.24;
  } else {
    if (ball.phaseRemain > 1e-4) {
      z = Math.max(z, 0.24 + 0.05 * Math.sin(clock * 11 + ball.id));
    }
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 2.2) {
      const gallop = clamp(ball.gallopCharge ?? 0, 0, 1);
      const strideAmp = clamp((speed - 2.2) / 7.5, 0, 1) * (0.068 + gallop * 0.052);
      z += Math.abs(Math.sin(clock * (7.2 + speed * 0.72) + ball.id * 1.37)) * strideAmp;
    }
  }

  const hurt = clamp(hurtFlash, 0, 1);
  if (hurt > 0.01) {
    z += Math.sin(hurt * Math.PI) * 0.14;
  }
  return z;
}

type ParallaxMote = {
  seedX: number;
  seedY: number;
  driftVx: number;
  driftVy: number;
  size: number;
  phase: number;
  kind: 'cloud' | 'mote';
};

function buildMotes(count: number, cloudCount: number): ParallaxMote[] {
  const out: ParallaxMote[] = [];
  for (let i = 0; i < cloudCount; i += 1) {
    out.push({
      seedX: hash01(i * 41.7 + 3.1),
      seedY: hash01(i * 67.3 + 9.4),
      driftVx: 0.45 + hash01(i * 19.1 + 2.2) * 0.35,
      driftVy: 0.14 + hash01(i * 29.7 + 5.1) * 0.14,
      size: 4.8 + hash01(i * 53.1 + 7.7) * 4.2,
      phase: hash01(i * 83.9) * Math.PI * 2,
      kind: 'cloud',
    });
  }
  for (let i = 0; i < count; i += 1) {
    out.push({
      seedX: hash01(i * 23.3 + 17.2),
      seedY: hash01(i * 37.9 + 29.5),
      driftVx: 0.32 + hash01(i * 13.7 + 1.9) * 0.55,
      driftVy: -0.22 + hash01(i * 31.1 + 8.3) * 0.44,
      size: 0.08 + hash01(i * 47.3 + 4.4) * 0.11,
      phase: hash01(i * 71.3) * Math.PI * 2,
      kind: 'mote',
    });
  }
  return out;
}

function wrap01(v: number): number {
  const m = v % 1;
  return m < 0 ? m + 1 : m;
}

function drawOrientedOval(
  g: Graphics,
  cx: number,
  cy: number,
  ux: number,
  uy: number,
  rx: number,
  ry: number,
  color: number,
  alpha: number,
): void {
  const px = -uy;
  const py = ux;
  const steps = 12;
  for (let i = 0; i < steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const ca = Math.cos(a) * rx;
    const sa = Math.sin(a) * ry;
    const x = cx + ux * ca + px * sa;
    const y = cy + uy * ca + py * sa;
    if (i === 0) {
      g.moveTo(x, y);
    } else {
      g.lineTo(x, y);
    }
  }
  g.closePath();
  g.fill({ color, alpha });
}

/**
 * 轻 2.5D（2D+）全局斜投影、伪 Z 轴浮升与前景轻视差视图：
 * - `under`：挂载在所有骑手与建筑正下方，消除骑手间阴影互压穿帮；
 * - `over`：极通透斜光柔罩 + 主题云影/星尘/火星轻视差（1.09× 镜头视差，不挡视野）。
 */
export function createDepth25dView(): Depth25dView {
  const under = new Container();
  under.eventMode = 'none';
  const shadowGfx = new Graphics();
  shadowGfx.eventMode = 'none';
  under.addChild(shadowGfx);

  const over = new Container();
  over.eventMode = 'none';
  const atmoGfx = new Graphics();
  atmoGfx.eventMode = 'none';
  over.addChild(atmoGfx);

  const motes = buildMotes(14, 4);
  let clock = 0;
  let lastShadowCount = 0;
  let lastMoteCount = 0;
  let lastMaxZ = 0;
  let lastTheme: Depth25dTheme = 'daylight';

  return {
    under,
    over,
    sync({ mode, balls, camSnap, dt, hurtFlashOf, zOut }) {
      const step = Math.max(0, Math.min(dt, 0.05));
      clock += step;
      shadowGfx.clear();
      atmoGfx.clear();
      zOut?.clear();

      const theme = depth25dThemeForMode(mode);
      lastTheme = theme;
      const large = isLargeMapMode(mode);
      const worldW = large ? LARGE_MAP_WIDTH : MAP_WIDTH;
      const worldH = large ? LARGE_MAP_HEIGHT : MAP_HEIGHT;

      const minX = camSnap ? camSnap.viewMinX - 3.2 : -2;
      const maxX = camSnap ? camSnap.viewMaxX + 3.2 : worldW + 2;
      const minY = camSnap ? camSnap.viewMinY - 3.2 : -2;
      const maxY = camSnap ? camSnap.viewMaxY + 3.2 : worldH + 2;

      const shadowColor =
        theme === 'celestial'
          ? 0x090518
          : theme === 'forge'
            ? 0x160a06
            : theme === 'marble'
              ? 0x1e1a14
              : 0x14220d;

      let shadowCount = 0;
      let maxVisualZ = 0;

      for (let i = 0; i < balls.length; i += 1) {
        const b = balls[i];
        if (!b.inPlay) {
          continue;
        }
        const hurt = hurtFlashOf ? hurtFlashOf(b.id) : 0;
        const z = computeUnitVisualZ(b, clock, hurt);
        zOut?.set(b.id, z);
        if (z > maxVisualZ) {
          maxVisualZ = z;
        }
        if (b.x < minX || b.x > maxX || b.y < minY || b.y > maxY) {
          continue;
        }

        const r = b.radius > 0 ? b.radius : BALL_RADIUS;
        const zScale = Math.max(0.56, 1 - z * 0.24);
        const zFade = Math.max(0.32, 1 - z * 0.42);
        const sx = b.x + LIGHT_25D.ox * r + z * LIGHT_25D.shadowDriftX;
        const sy = b.y + LIGHT_25D.oy * r + z * LIGHT_25D.shadowDriftY;

        const isStructure = Boolean(b.pveRole && PINNED_STRUCTURE_ROLES.has(b.pveRole));
        const isBoss = b.pveRole === 'boss';

        if (isStructure) {
          // 立体塔台/帅旗/堡垒斜向长投影（紧贴底盘，向右下延伸）
          shadowGfx.ellipse(sx + r * 0.22, sy + r * 0.28, r * 1.28, r * 0.94);
          shadowGfx.fill({ color: shadowColor, alpha: 0.2 });
          shadowGfx.ellipse(sx + r * 0.04, sy + r * 0.06, r * 1.02, r * 0.84);
          shadowGfx.fill({ color: shadowColor, alpha: 0.34 });
        } else if (isBoss) {
          // 终章首领巨型双层压迫感斜投影
          shadowGfx.ellipse(sx + 0.16, sy + 0.2, r * 1.32 * zScale, r * 1.02 * zScale);
          shadowGfx.fill({ color: shadowColor, alpha: 0.22 * zFade });
          shadowGfx.ellipse(sx, sy, r * 1.04 * zScale, r * 0.82 * zScale);
          shadowGfx.fill({ color: shadowColor, alpha: 0.38 * zFade });
        } else {
          // 骑士与坐骑/灵鹿：沿坐骑朝向延展的柔和双层斜投影 + 长枪细影
          const fLen = Math.hypot(b.facingX, b.facingY);
          const ux = fLen > 1e-4 ? b.facingX / fLen : 1;
          const uy = fLen > 1e-4 ? b.facingY / fLen : 0;
          const phaseAlpha = b.phaseRemain > 1e-4 ? 0.55 : 1;
          const rx = r * 1.18 * zScale;
          const ry = r * 0.78 * zScale;
          drawOrientedOval(
            shadowGfx,
            sx + 0.06,
            sy + 0.08,
            ux,
            uy,
            rx * 1.18,
            ry * 1.18,
            shadowColor,
            0.16 * zFade * phaseAlpha,
          );
          drawOrientedOval(
            shadowGfx,
            sx,
            sy,
            ux,
            uy,
            rx * 0.9,
            ry * 0.88,
            shadowColor,
            0.3 * zFade * phaseAlpha,
          );
          if (!b.pveRole) {
            // 骑枪斜投影细线（随升空平滑拉远）
            shadowGfx.moveTo(sx + ux * r * 0.45, sy + uy * r * 0.45);
            shadowGfx.lineTo(sx + ux * (r * 2.05 * zScale), sy + uy * (r * 2.05 * zScale));
            shadowGfx.stroke({
              color: shadowColor,
              width: 0.11 * zScale,
              cap: 'round',
              alpha: 0.2 * zFade * phaseAlpha,
            });
          }
        }
        shadowCount += 1;
      }

      // 前景轻视差（1.09× 镜头偏移：大地图驰骋时浮云影/星尘/火星提供清晰纵深流动感）
      const camX = camSnap ? camSnap.camX : worldW * 0.5;
      const camY = camSnap ? camSnap.camY : worldH * 0.5;
      const parX = (camX - worldW * 0.5) * 0.09;
      const parY = (camY - worldH * 0.5) * 0.09;
      const spanW = camSnap ? Math.max(24, camSnap.viewMaxX - camSnap.viewMinX + 10) : worldW + 8;
      const spanH = camSnap ? Math.max(16, camSnap.viewMaxY - camSnap.viewMinY + 8) : worldH + 6;
      const originX = camX - spanW * 0.5;
      const originY = camY - spanH * 0.5;

      let moteCount = 0;
      for (let i = 0; i < motes.length; i += 1) {
        const m = motes[i];
        if (m.kind === 'cloud') {
          if (theme !== 'daylight' && theme !== 'marble') {
            continue;
          }
          const nx = wrap01(m.seedX + (clock * m.driftVx - parX * 0.5) / spanW);
          const ny = wrap01(m.seedY + (clock * m.driftVy - parY * 0.5) / spanH);
          const cx = originX + nx * spanW;
          const cy = originY + ny * spanH;
          const alpha = theme === 'marble' ? 0.032 : 0.046;
          atmoGfx.ellipse(cx, cy, m.size, m.size * 0.56);
          atmoGfx.fill({ color: 0x0f202c, alpha });
          atmoGfx.ellipse(cx + m.size * 0.34, cy - m.size * 0.14, m.size * 0.68, m.size * 0.42);
          atmoGfx.fill({ color: 0x0f202c, alpha: alpha * 0.75 });
          moteCount += 1;
          continue;
        }

        const speedMul = theme === 'forge' ? 1.45 : theme === 'celestial' ? 0.72 : 1;
        const nx = wrap01(m.seedX + (clock * m.driftVx * speedMul - parX) / spanW);
        const ny = wrap01(
          m.seedY +
            (clock * (theme === 'forge' ? -0.58 : m.driftVy) * speedMul - parY) / spanH,
        );
        const mx = originX + nx * spanW;
        const my = originY + ny * spanH;
        const twinkle = 0.52 + 0.48 * Math.sin(clock * 2.4 + m.phase);

        if (theme === 'celestial') {
          const col = i % 3 === 0 ? 0xffe066 : i % 2 === 0 ? 0xe599f7 : 0x74e8ff;
          atmoGfx.circle(mx, my, m.size * (0.9 + 0.35 * twinkle));
          atmoGfx.fill({ color: col, alpha: 0.34 * twinkle });
          atmoGfx.circle(mx, my, m.size * 2.1);
          atmoGfx.fill({ color: col, alpha: 0.08 * twinkle });
        } else if (theme === 'forge') {
          const col = i % 2 === 0 ? 0xff922b : 0xffe066;
          atmoGfx.ellipse(mx, my, m.size * 1.45, m.size * 0.72);
          atmoGfx.fill({ color: col, alpha: 0.38 * twinkle });
        } else if (theme === 'marble') {
          atmoGfx.circle(mx, my, m.size * 1.1);
          atmoGfx.fill({ color: 0xfff3c4, alpha: 0.24 * twinkle });
        } else {
          const col = i % 3 === 0 ? 0xfff8dc : 0xd8f5a2;
          atmoGfx.ellipse(mx, my, m.size * 1.35, m.size * 0.65);
          atmoGfx.fill({ color: col, alpha: 0.22 * twinkle });
        }
        moteCount += 1;
      }

      lastShadowCount = shadowCount;
      lastMoteCount = moteCount;
      lastMaxZ = maxVisualZ;
    },
    clear() {
      shadowGfx.clear();
      atmoGfx.clear();
      lastShadowCount = 0;
      lastMoteCount = 0;
      lastMaxZ = 0;
    },
    stats() {
      return {
        shadowCount: lastShadowCount,
        moteCount: lastMoteCount,
        maxVisualZ: lastMaxZ,
        theme: lastTheme,
      };
    },
  };
}
