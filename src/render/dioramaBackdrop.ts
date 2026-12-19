import { Container, Graphics } from 'pixi.js';
import {
  isArenaBrawlMode,
  isBombTagMode,
  isRoyalPinballMode,
  type MatchModeId,
} from '../core/matchMode';

export type DioramaBackdrop = {
  root: Container;
  sync: (opts: {
    screenW: number;
    screenH: number;
    mode: MatchModeId;
    tilt: number;
    dt: number;
    /** 透视后球场北缘屏幕 Y 坐标（用于把天际线与远山精准锚定到球场后方） */
    horizonY: number;
  }) => void;
};

type SkyTheme = {
  skyTop: number;
  skyMid: number;
  horizon: number;
  hillsFar: number;
  hillsNear: number;
  groundOuter: number;
  groundDeep: number;
  roofA: number;
  roofB: number;
  stars: boolean;
  embers: boolean;
};

function lerpColor(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

function themeForMode(mode: MatchModeId): SkyTheme {
  if (mode === 'pveCh10' || isRoyalPinballMode(mode)) {
    return {
      skyTop: 0x0d0a22,
      skyMid: 0x1e1748,
      horizon: 0x3b2a6e,
      hillsFar: 0x221a47,
      hillsNear: 0x171133,
      groundOuter: 0x130f29,
      groundDeep: 0x0b0818,
      roofA: 0xa855f7,
      roofB: 0xf59e0b,
      stars: true,
      embers: false,
    };
  }
  if (isArenaBrawlMode(mode) || isBombTagMode(mode) || mode === 'pveCh8') {
    return {
      skyTop: 0x24100c,
      skyMid: 0x4f2114,
      horizon: 0x994a24,
      hillsFar: 0x3c1b12,
      hillsNear: 0x29130e,
      groundOuter: 0x1f120d,
      groundDeep: 0x120907,
      roofA: 0xd94826,
      roofB: 0xd99b26,
      stars: false,
      embers: true,
    };
  }
  if (mode === 'pveCh2' || mode === 'pveCh5' || mode === 'pveCh7') {
    return {
      skyTop: 0x0f1f30,
      skyMid: 0x1d3b54,
      horizon: 0x4b778e,
      hillsFar: 0x1a3345,
      hillsNear: 0x142634,
      groundOuter: 0x15262a,
      groundDeep: 0x0d191c,
      roofA: 0x38bdf8,
      roofB: 0xe2e8f0,
      stars: true,
      embers: false,
    };
  }
  if (mode === 'pveCh3' || mode === 'pveCh6') {
    return {
      skyTop: 0x261f1a,
      skyMid: 0x523f2f,
      horizon: 0x8c6f4e,
      hillsFar: 0x433426,
      hillsNear: 0x31261b,
      groundOuter: 0x251d14,
      groundDeep: 0x17120c,
      roofA: 0xc26d24,
      roofB: 0xd6d3d1,
      stars: false,
      embers: false,
    };
  }
  // 晴日皇家锦标赛暖阳蓝天与苍翠外野（致敬 pinball_godot 氛围）
  return {
    skyTop: 0x3868aa,
    skyMid: 0x679bcf,
    horizon: 0xc5dac8,
    hillsFar: 0x4c794a,
    hillsNear: 0x365c31,
    groundOuter: 0x274220,
    groundDeep: 0x172914,
    roofA: 0xc83c36,
    roofB: 0x3569b8,
    stars: false,
    embers: false,
  };
}

/**
 * 2.5D 立体沙盘远景背景层：
 * - 18 阶平滑天空渐变（无明显色带断层）、柔和日光/星穹、双层远山与左右中世纪观礼望楼剪影；
 * - 旗帜统一交由立体北墙垛口绘制，避免双排叠旗杂乱；
 * - 下半段铺设由暖到深的桌面氛围底，衬托悬浮比武台面。
 */
export function createDioramaBackdrop(): DioramaBackdrop {
  const root = new Container();
  root.eventMode = 'none';
  const staticGfx = new Graphics();
  const animGfx = new Graphics();
  root.addChild(staticGfx, animGfx);

  let lastW = 0;
  let lastH = 0;
  let lastHorizon = 0;
  let lastMode: MatchModeId | null = null;
  let clock = 0;

  const paintStatic = (w: number, h: number, horizonY: number, theme: SkyTheme): void => {
    staticGfx.clear();
    const hy = Math.max(h * 0.08, Math.min(h * 0.32, horizonY));

    // 18 阶平滑渐变天空（消除生硬横带）
    const steps = 18;
    const skyH = hy + 34;
    const sliceH = skyH / steps;
    for (let i = 0; i < steps; i += 1) {
      const t = i / (steps - 1);
      const col =
        t < 0.55
          ? lerpColor(theme.skyTop, theme.skyMid, t / 0.55)
          : lerpColor(theme.skyMid, theme.horizon, (t - 0.55) / 0.45);
      staticGfx.rect(0, i * sliceH - 0.5, w, sliceH + 1.5);
      staticGfx.fill({ color: col });
    }

    // 柔和天际日光晕或繁星点点
    if (!theme.stars) {
      const sunX = w * 0.78;
      const sunY = hy * 0.42;
      const rBase = Math.min(w, h) * 0.16;
      for (const [mul, a] of [
        [1.45, 0.045],
        [1.0, 0.07],
        [0.62, 0.11],
        [0.32, 0.17],
      ] as const) {
        staticGfx.circle(sunX, sunY, rBase * mul);
        staticGfx.fill({ color: 0xfff5d6, alpha: a });
      }
    } else {
      for (let i = 0; i < 36; i += 1) {
        const sx = ((i * 197.3 + 13) % 100) * 0.01 * w;
        const sy = ((i * 73.7 + 7) % 100) * 0.01 * (hy * 0.88);
        const r = 0.9 + (i % 3) * 0.55;
        staticGfx.circle(sx, sy, r);
        staticGfx.fill({ color: 0xf8fafc, alpha: 0.3 + (i % 4) * 0.15 });
      }
    }

    // 远景柔和山脊
    staticGfx.moveTo(0, hy + 24);
    const hillSteps = 18;
    for (let i = 0; i <= hillSteps; i += 1) {
      const t = i / hillSteps;
      const px = t * w;
      const ridge =
        Math.sin(t * Math.PI * 2.2 + 0.4) * 14 +
        Math.cos(t * Math.PI * 4.8 + 0.9) * 6;
      staticGfx.lineTo(px, hy - 6 + ridge);
    }
    staticGfx.lineTo(w, hy + 30);
    staticGfx.lineTo(0, hy + 30);
    staticGfx.closePath();
    staticGfx.fill({ color: theme.hillsFar, alpha: 0.78 });

    // 近景低丘剪影
    staticGfx.moveTo(0, hy + 26);
    for (let i = 0; i <= hillSteps; i += 1) {
      const t = i / hillSteps;
      const px = t * w;
      const ridge = Math.sin(t * Math.PI * 3.5 + 1.9) * 8 + Math.cos(t * Math.PI * 6.4) * 3.5;
      staticGfx.lineTo(px, hy + 4 + ridge);
    }
    staticGfx.lineTo(w, hy + 30);
    staticGfx.lineTo(0, hy + 30);
    staticGfx.closePath();
    staticGfx.fill({ color: theme.hillsNear, alpha: 0.86 });

    // 远景左右双皇家尖顶望楼（置于天际较远位置，柔和融入背景，不抢主战场视线）
    for (const frac of [0.135, 0.865]) {
      const tx = w * frac;
      const tw = Math.max(18, w * 0.024);
      const th = Math.max(24, h * 0.056);
      staticGfx.rect(tx - tw * 0.5, hy - th + 6, tw, th + 16);
      staticGfx.fill({ color: theme.hillsNear, alpha: 0.9 });
      staticGfx.moveTo(tx - tw * 0.64, hy - th + 6);
      staticGfx.lineTo(tx, hy - th - tw * 0.68 + 6);
      staticGfx.lineTo(tx + tw * 0.64, hy - th + 6);
      staticGfx.closePath();
      staticGfx.fill({ color: frac < 0.5 ? theme.roofA : theme.roofB, alpha: 0.78 });
    }

    // 桌台外围渐变底（10 阶过渡，柔和衬托立体沙盘边缘阴影）
    const groundSteps = 10;
    const gStart = hy + 10;
    const gSpan = Math.max(10, h - gStart);
    const gSlice = gSpan / groundSteps;
    for (let i = 0; i < groundSteps; i += 1) {
      const t = i / (groundSteps - 1);
      const col = lerpColor(theme.groundOuter, theme.groundDeep, t);
      staticGfx.rect(0, gStart + i * gSlice - 0.5, w, gSlice + 1.5);
      staticGfx.fill({ color: col });
    }
  };

  const paintAnimated = (w: number, h: number, horizonY: number, theme: SkyTheme): void => {
    animGfx.clear();
    const hy = Math.max(h * 0.08, Math.min(h * 0.32, horizonY));
    if (theme.embers) {
      for (let i = 0; i < 16; i += 1) {
        const phase = (clock * 0.24 + i * 0.163) % 1;
        const ex = (((i * 89.1 + Math.sin(clock * 1.4 + i) * 20) % w) + w) % w;
        const ey = hy + 16 - phase * (hy + 22);
        animGfx.circle(ex, ey, 1.3 + (i % 3) * 0.55);
        animGfx.fill({ color: 0xfbbf24, alpha: (1 - phase) * 0.65 });
      }
    } else if (theme.stars) {
      for (let i = 0; i < 10; i += 1) {
        const tw = 0.4 + 0.6 * Math.sin(clock * 2.6 + i * 1.7);
        const sx = ((i * 113.7 + 19) % 100) * 0.01 * w;
        const sy = ((i * 41.3 + 11) % 100) * 0.01 * (hy * 0.78);
        animGfx.circle(sx, sy, 1.4);
        animGfx.fill({ color: 0xe9d5ff, alpha: 0.45 * tw });
      }
    }
  };

  return {
    root,
    sync({ screenW, screenH, mode, tilt, dt, horizonY }) {
      if (tilt <= 1e-4) {
        root.visible = false;
        return;
      }
      root.visible = true;
      root.alpha = Math.min(1, tilt * 1.15);
      clock += Math.max(0, Math.min(dt, 0.05));

      const theme = themeForMode(mode);
      const w = Math.max(64, Math.round(screenW));
      const h = Math.max(64, Math.round(screenH));
      const hy = Math.round(horizonY);
      if (w !== lastW || h !== lastH || Math.abs(hy - lastHorizon) >= 2 || mode !== lastMode) {
        lastW = w;
        lastH = h;
        lastHorizon = hy;
        lastMode = mode;
        paintStatic(w, h, hy, theme);
      }
      paintAnimated(w, h, hy, theme);
    },
  };
}
