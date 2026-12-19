import { Container, PerspectiveMesh, RenderTexture, type Application } from 'pixi.js';
import { logicalToScreen, screenToLogical, type WorldTransform } from './worldTransform';

export type Camera25DPrefs = {
  enabled: boolean;
};

export type Point25D = {
  /** 屏幕像素 X */
  x: number;
  /** 屏幕像素 Y */
  y: number;
  /** 透视深度缩放系数（近大远小，tilt=0 时恒为 1） */
  depthScale: number;
  /** 该深度处地面 Y 轴视觉压扁比（tilt=0 时恒为 1，满倾角约 0.78~0.92） */
  ySquash: number;
  /** 每 1 逻辑世界高度单位在当前深度对应抬升的屏幕像素数 */
  liftPxPerUnit: number;
};

export type Projection25DParams = {
  screenW: number;
  screenH: number;
  /** 0 = 纯正俯视 2D，1 = 完整 2.5D 斜俯视（支持丝滑插值过渡） */
  tilt: number;
  /** 是否处于大地图模式（决定更紧凑的倾角与更大的四周外扩缓冲，防止梯形露黑边） */
  largeMap: boolean;
};

const STORAGE_KEY = 'ks_camera_25d_v1';

/**
 * 2.5D 针孔斜俯视参数（对标 pinball_godot 斜角台面，并针对 43.45×20 宽场与 956×440 手机矮横屏校准）：
 * - 满倾角约 24.5°（经典）/ 22.5°（大地图），顶部宽度收敛至底部约 77%，远近纵深鲜明；
 * - 底部四角严格钳制在屏幕边界内，确保 16:9 / 16:10 / 手机横屏四角马厩与马球球门 100% 完整可见；
 * - 顶部留出约 12% 天际与中世纪比武看台氛围带，底部保留约 4% 立体木台边厚度。
 */
const MAX_PITCH_CLASSIC_RAD = (24.5 * Math.PI) / 180;
const MAX_PITCH_LARGE_RAD = (22.0 * Math.PI) / 180;
const FOCAL_D_CLASSIC = 3.15;
const FOCAL_D_LARGE = 3.35;
const PIVOT_V = 0.16;
const V_SHIFT_CLASSIC = 0.085;
const V_SHIFT_LARGE = 0.04;
/** 离屏渲染外扩比例：确保梯形顶角收缩时仍用真实大地图/草坡填满视口，零黑边露馅 */
const OVERSCAN_X = 0.2;
const OVERSCAN_TOP = 0.24;
const OVERSCAN_BOT = 0.12;

export function loadCamera25DPrefs(): Camera25DPrefs {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) {
      return { enabled: true };
    }
    const parsed = JSON.parse(raw) as { enabled?: unknown };
    return { enabled: parsed.enabled !== false };
  } catch {
    return { enabled: true };
  }
}

export function saveCamera25DPrefs(prefs: Camera25DPrefs): void {
  try {
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ enabled: Boolean(prefs.enabled) }));
  } catch {
    // 隐私模式或受限环境忽略写入失败
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function easeOutCubic(t: number): number {
  const k = 1 - clamp(t, 0, 1);
  return 1 - k * k * k;
}

type DerivedRig = {
  sinP: number;
  cosP: number;
  focalD: number;
  fitD: number;
  vShift: number;
  halfW: number;
  halfH: number;
  tilt: number;
};

function deriveRig(params: Projection25DParams): DerivedRig {
  const w = Math.max(1, params.screenW);
  const h = Math.max(1, params.screenH);
  const tilt = clamp(params.tilt, 0, 1);
  const maxPitch = params.largeMap ? MAX_PITCH_LARGE_RAD : MAX_PITCH_CLASSIC_RAD;
  const focalD = params.largeMap ? FOCAL_D_LARGE : FOCAL_D_CLASSIC;
  const pitch = maxPitch * tilt;
  const sinP = Math.sin(pitch);
  const cosP = Math.cos(pitch);
  // 底部边缘 v = +1 的相机深度：令底部左右角最大宽度严格落在 ±0.992 内，杜绝任何宽屏/窄屏裁角
  const zBottom = focalD - (1 - PIVOT_V) * sinP;
  // 轻微自适应矮横屏（如 956×440 宽高比 > 2.0 时略微收紧纵向压缩，保护底部触控空间）
  const aspect = w / h;
  const shortBoost = aspect > 1.95 ? 0.995 : 0.985;
  const fitD = focalD + (zBottom * shortBoost - focalD) * tilt;
  const vShift = (params.largeMap ? V_SHIFT_LARGE : V_SHIFT_CLASSIC) * tilt;
  return {
    sinP,
    cosP,
    focalD,
    fitD,
    vShift,
    halfW: w * 0.5,
    halfH: h * 0.5,
    tilt,
  };
}

/**
 * 精确 3D 针孔投影：把平展 2D 画布像素点 (fx, fy) 与垂直高度 heightWorld（逻辑格）
 * 映射到 2.5D 斜俯视屏幕像素坐标。
 */
export function projectFlatToScreen(
  fx: number,
  fy: number,
  heightWorld: number,
  worldScale: number,
  params: Projection25DParams,
): Point25D {
  const tilt = clamp(params.tilt, 0, 1);
  if (tilt <= 1e-5) {
    return {
      x: fx,
      y: fy - heightWorld * worldScale * 0,
      depthScale: 1,
      ySquash: 1,
      liftPxPerUnit: 0,
    };
  }
  const rig = deriveRig(params);
  const u = (fx - rig.halfW) / rig.halfW;
  const v = (fy - rig.halfH) / rig.halfH;
  const dy = v - PIVOT_V;
  // 把逻辑高度（以世界格为单位）换算为与归一化 v 同量纲的垂直法向高度 hNorm
  const hNorm = (heightWorld * Math.max(1, worldScale)) / rig.halfH;

  const yCam = dy * rig.cosP - hNorm * rig.sinP;
  const zCam = Math.max(0.35, rig.focalD - dy * rig.sinP - hNorm * rig.cosP);
  const projScale = rig.fitD / zCam;

  const uOut = u * projScale;
  const vOut = rig.vShift + yCam * projScale;

  // 该点在地面上的局部 Y 轴导数（dv'/dv）作为地面阴影压扁系数
  const zGround = Math.max(0.35, rig.focalD - dy * rig.sinP);
  const depthScale = rig.fitD / zGround;
  const ySquash = clamp(
    (rig.fitD * (rig.cosP * zGround + dy * rig.cosP * rig.sinP)) / (zGround * zGround),
    0.58,
    1.15,
  );
  // 单位高度（+1 世界格）在当前深度向屏幕上方 (-Y) 抬升的像素数
  const liftPxPerUnit = Math.max(1, worldScale) * depthScale * rig.sinP;

  return {
    x: rig.halfW + uOut * rig.halfW,
    y: rig.halfH + vOut * rig.halfH,
    depthScale,
    ySquash,
    liftPxPerUnit,
  };
}

/**
 * 精确解析逆投影：把屏幕鼠标/点击像素 (sx, sy) 反求射线与地面 z=0 的交点，
 * 还原回平展 2D 画布像素坐标 (fx, fy)。零迭代误差 < 1e-9。
 */
export function unprojectScreenToFlat(
  sx: number,
  sy: number,
  params: Projection25DParams,
): { x: number; y: number } {
  const tilt = clamp(params.tilt, 0, 1);
  if (tilt <= 1e-5) {
    return { x: sx, y: sy };
  }
  const rig = deriveRig(params);
  const uOut = (sx - rig.halfW) / rig.halfW;
  const vOut = (sy - rig.halfH) / rig.halfH;
  const vp = vOut - rig.vShift;

  // 由 vp = (dy * cosP * fitD) / (focalD - dy * sinP) 解析解出 dy：
  // vp * focalD = dy * (cosP * fitD + vp * sinP)
  const denom = rig.cosP * rig.fitD + vp * rig.sinP;
  const safeDenom = Math.abs(denom) < 0.08 ? (denom >= 0 ? 0.08 : -0.08) : denom;
  const dy = (vp * rig.focalD) / safeDenom;
  const zGround = Math.max(0.35, rig.focalD - dy * rig.sinP);
  const u = (uOut * zGround) / rig.fitD;
  const v = PIVOT_V + dy;

  return {
    x: rig.halfW + u * rig.halfW,
    y: rig.halfH + v * rig.halfH,
  };
}

export function projectLogicalToScreen(
  wx: number,
  wy: number,
  wz: number,
  transform: WorldTransform,
  params: Projection25DParams,
): Point25D {
  const flat = logicalToScreen(wx, wy, transform);
  return projectFlatToScreen(flat.x, flat.y, wz, transform.scale, params);
}

export function unprojectScreenToLogical(
  sx: number,
  sy: number,
  transform: WorldTransform,
  params: Projection25DParams,
): { x: number; y: number } {
  const flat = unprojectScreenToFlat(sx, sy, params);
  return screenToLogical(flat.x, flat.y, transform);
}

/** 计算当前屏幕可视四角在逻辑世界中的梯形视锥（供大地图小地图白框与边缘预警使用） */
export function computeVisibleWorldTrapezoid(
  transform: WorldTransform,
  params: Projection25DParams,
): [
  { x: number; y: number },
  { x: number; y: number },
  { x: number; y: number },
  { x: number; y: number },
] {
  const w = Math.max(1, params.screenW);
  const h = Math.max(1, params.screenH);
  return [
    unprojectScreenToLogical(0, 0, transform, params),
    unprojectScreenToLogical(w, 0, transform, params),
    unprojectScreenToLogical(w, h, transform, params),
    unprojectScreenToLogical(0, h, transform, params),
  ];
}

export type Battle25DController = {
  isEnabled: () => boolean;
  setEnabled: (enabled: boolean) => void;
  toggle: () => boolean;
  /** 进入/退出战斗时调用：进战斗从 0 平滑俯倾至 1（若启用），回大厅立即归 0 */
  setInBattle: (inBattle: boolean, snap?: boolean) => void;
  setLargeMap: (largeMap: boolean) => void;
  tick: (dt: number) => number;
  getTilt: () => number;
  isActive: () => boolean;
  getParams: (screenW: number, screenH: number) => Projection25DParams;
  subscribe: (listener: (enabled: boolean) => void) => () => void;
};

const TILT_TRANSITION_SEC = 0.42;

export function createBattle25DController(initialEnabled?: boolean): Battle25DController {
  let enabled = initialEnabled ?? loadCamera25DPrefs().enabled;
  let inBattle = false;
  let largeMap = false;
  let rawProgress = 0;
  let tilt = 0;
  const listeners = new Set<(enabled: boolean) => void>();

  const notify = (): void => {
    for (const fn of listeners) {
      fn(enabled);
    }
  };

  return {
    isEnabled: () => enabled,
    setEnabled(next: boolean) {
      const val = Boolean(next);
      if (enabled === val) {
        return;
      }
      enabled = val;
      saveCamera25DPrefs({ enabled });
      notify();
    },
    toggle() {
      this.setEnabled(!enabled);
      return enabled;
    },
    setInBattle(nextInBattle: boolean, snap = false) {
      if (inBattle === nextInBattle && !snap) {
        return;
      }
      inBattle = nextInBattle;
      if (!inBattle) {
        rawProgress = 0;
        tilt = 0;
      } else if (snap) {
        rawProgress = enabled ? 1 : 0;
        tilt = rawProgress;
      } else if (enabled && rawProgress <= 0.01) {
        // 开战进入 2.5D：从 0 开始平滑俯倾入场，仪式感拉满
        rawProgress = 0;
        tilt = 0;
      }
    },
    setLargeMap(nextLarge: boolean) {
      largeMap = nextLarge;
    },
    tick(dt: number) {
      const target = inBattle && enabled ? 1 : 0;
      const step = Math.max(0, dt) / TILT_TRANSITION_SEC;
      if (rawProgress < target) {
        rawProgress = Math.min(target, rawProgress + step);
      } else if (rawProgress > target) {
        rawProgress = Math.max(target, rawProgress - step * 1.2);
      }
      tilt = rawProgress <= 1e-4 ? 0 : rawProgress >= 0.9999 ? 1 : easeOutCubic(rawProgress);
      return tilt;
    },
    getTilt: () => tilt,
    isActive: () => tilt > 1e-4,
    getParams(screenW: number, screenH: number): Projection25DParams {
      return { screenW, screenH, tilt, largeMap };
    },
    subscribe(listener: (enabled: boolean) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type Battle25DCompositor = {
  /** 挂载在 app.stage 上、位于 world 之后与 impactOverlay 之前的 2.5D 合成根节点 */
  root: Container;
  /** 2.5D 立体中景实体层（sortableChildren=true，挂载立体围墙/立柱/铜钟与动态 Y-Sorted 骑士） */
  dioramaLayer: Container;
  /** 2.5D 外景天空/看台插槽 */
  backdropSlot: Container;
  /** 2.5D 清晰正交浮字层（伤害飘字不经透视压扁） */
  screenFloatSlot: Container;
  /** 执行本帧 2.5D 离屏地面 + 空中技能双通道透视合成 */
  composeFrame: (opts: {
    app: Application;
    world: Container;
    worldTransform: WorldTransform;
    params: Projection25DParams;
    groundContainers: readonly Container[];
    overContainers: readonly Container[];
    ballsLayer: Container;
    knightEntries: readonly { y: number; root: Container }[];
    combatFloatsRoot: Container;
  }) => void;
  /** 当退出 2.5D（回到大厅/经典俯视/技能演示沙盒）时，无损还原 world 子树结构 */
  restoreFlatWorld: (opts: {
    world: Container;
    ballsLayer: Container;
    ballsOrigIndex: number;
    knightRoots: readonly Container[];
    combatFloatsRoot: Container;
  }) => void;
  dispose: () => void;
};

/**
 * 方案 B · PixiJS 8 混合 2.5D 立体沙盘合成器：
 * - Pass 1 (groundMesh)：把地面/草皮/战痕/马蹄尘/贴地法阵/瞄准线渲染至外扩离屏纹理并做 22×16 细分透视投影；
 * - Layer 2 (dioramaLayer)：原生 WebGL 锐利绘制立体挤出围墙/柱桩/铜钟 + 7 层 Z 轴抬升与腾空离地的 Y-Sorted 骑士；
 * - Pass 3 (overMesh)：把空中技能特效/飞镖/闪电/命中火花微抬升 z=0.14 做同步透视叠加，零改写全 10 英雄特效；
 * - Layer 4 (screenFloatSlot)：1:1 锐利屏幕正交飘字。
 */
export function createBattle25DCompositor(): Battle25DCompositor {
  const root = new Container();
  root.visible = false;
  root.eventMode = 'none';

  const backdropSlot = new Container();
  backdropSlot.eventMode = 'none';

  const dioramaLayer = new Container();
  dioramaLayer.sortableChildren = true;
  dioramaLayer.eventMode = 'none';

  const screenFloatSlot = new Container();
  screenFloatSlot.eventMode = 'none';

  let groundRT: RenderTexture | null = null;
  let overRT: RenderTexture | null = null;
  let groundMesh: PerspectiveMesh | null = null;
  let overMesh: PerspectiveMesh | null = null;
  let rtW = 0;
  let rtH = 0;
  let rtRes = 0;
  let mounted25D = false;
  const borrowedKnights = new Set<Container>();

  root.addChild(backdropSlot);
  root.addChild(dioramaLayer);
  root.addChild(screenFloatSlot);

  const ensureTargets = (app: Application, screenW: number, screenH: number): {
    padLeft: number;
    padTop: number;
    texW: number;
    texH: number;
  } => {
    const w = Math.max(64, Math.round(screenW));
    const h = Math.max(64, Math.round(screenH));
    const padLeft = Math.round(w * OVERSCAN_X);
    const padRight = padLeft;
    const padTop = Math.round(h * OVERSCAN_TOP);
    const padBot = Math.round(h * OVERSCAN_BOT);
    const texW = w + padLeft + padRight;
    const texH = h + padTop + padBot;
    const res = Math.min(1.75, Math.max(1, app.renderer.resolution || 1));

    if (!groundRT || !overRT || !groundMesh || !overMesh || rtW !== texW || rtH !== texH || rtRes !== res) {
      groundRT?.destroy(true);
      overRT?.destroy(true);
      if (groundMesh) {
        groundMesh.removeFromParent();
        groundMesh.destroy();
      }
      if (overMesh) {
        overMesh.removeFromParent();
        overMesh.destroy();
      }

      groundRT = RenderTexture.create({ width: texW, height: texH, resolution: res });
      overRT = RenderTexture.create({
        width: texW,
        height: texH,
        resolution: Math.min(1.4, res),
      });

      groundMesh = new PerspectiveMesh({
        texture: groundRT,
        verticesX: 22,
        verticesY: 16,
        x0: 0,
        y0: 0,
        x1: texW,
        y1: 0,
        x2: texW,
        y2: texH,
        x3: 0,
        y3: texH,
      });
      groundMesh.eventMode = 'none';

      overMesh = new PerspectiveMesh({
        texture: overRT,
        verticesX: 20,
        verticesY: 14,
        x0: 0,
        y0: 0,
        x1: texW,
        y1: 0,
        x2: texW,
        y2: texH,
        x3: 0,
        y3: texH,
      });
      overMesh.eventMode = 'none';

      // 插入顺序：backdropSlot -> groundMesh -> dioramaLayer -> overMesh -> screenFloatSlot
      root.addChildAt(groundMesh, 1);
      root.addChildAt(overMesh, 3);
      rtW = texW;
      rtH = texH;
      rtRes = res;
    }

    return { padLeft, padTop, texW, texH };
  };

  const composeFrame: Battle25DCompositor['composeFrame'] = ({
    app,
    world,
    worldTransform,
    params,
    groundContainers,
    overContainers,
    ballsLayer,
    knightEntries,
    combatFloatsRoot,
  }) => {
    const { padLeft, padTop, texW, texH } = ensureTargets(app, params.screenW, params.screenH);
    if (!groundRT || !overRT || !groundMesh || !overMesh) {
      return;
    }

    mounted25D = true;

    // 把每个存活/在场骑士节点直接挂到 sortable dioramaLayer，与立体柱桩/铜钟/宝箱逐个体 Y-Sort 穿插遮挡
    const activeRoots = new Set<Container>();
    for (const entry of knightEntries) {
      activeRoots.add(entry.root);
      if (entry.root.parent !== dioramaLayer) {
        dioramaLayer.addChild(entry.root);
      }
      entry.root.zIndex = entry.y;
      borrowedKnights.add(entry.root);
    }
    // 清理上一局被重建淘汰的旧骑士引用，避免遗留在 dioramaLayer 上
    for (const stale of borrowedKnights) {
      if (!activeRoots.has(stale)) {
        if (stale.parent === dioramaLayer) {
          stale.removeFromParent();
        }
        borrowedKnights.delete(stale);
      }
    }

    if (combatFloatsRoot.parent !== screenFloatSlot) {
      screenFloatSlot.addChild(combatFloatsRoot);
    }

    // 记录原始可见状态与 world 变换
    const prevWorldX = world.x;
    const prevWorldY = world.y;
    const prevWorldSx = world.scale.x;
    const prevWorldSy = world.scale.y;
    const prevBallsVis = ballsLayer.visible;

    const groundVis = groundContainers.map((c) => c.visible);
    const overVis = overContainers.map((c) => c.visible);

    world.visible = true;
    ballsLayer.visible = false;
    world.position.set(worldTransform.offsetX + padLeft, worldTransform.offsetY + padTop);
    world.scale.set(worldTransform.scale);

    // Pass 1：仅渲染贴地层到 groundRT
    for (let i = 0; i < groundContainers.length; i += 1) {
      groundContainers[i].visible = groundVis[i];
    }
    for (let i = 0; i < overContainers.length; i += 1) {
      overContainers[i].visible = false;
    }
    app.renderer.render({ container: world, target: groundRT, clear: true });

    // Pass 2：仅渲染空中技能/火花/飞行物层到 overRT
    for (let i = 0; i < groundContainers.length; i += 1) {
      groundContainers[i].visible = false;
    }
    for (let i = 0; i < overContainers.length; i += 1) {
      overContainers[i].visible = overVis[i];
    }
    app.renderer.render({ container: world, target: overRT, clear: true });

    // 还原 world 内各子层可见性并隐藏原始平面 world
    for (let i = 0; i < groundContainers.length; i += 1) {
      groundContainers[i].visible = groundVis[i];
    }
    for (let i = 0; i < overContainers.length; i += 1) {
      overContainers[i].visible = overVis[i];
    }
    ballsLayer.visible = prevBallsVis;
    world.position.set(prevWorldX, prevWorldY);
    world.scale.set(prevWorldSx, prevWorldSy);
    world.visible = false;

    // 同步透视四边形四角（与 projectFlatToScreen 数学完全同一套针孔投影）
    const fx0 = -padLeft;
    const fy0 = -padTop;
    const fx1 = texW - padLeft;
    const fy1 = texH - padTop;

    const gTL = projectFlatToScreen(fx0, fy0, 0, worldTransform.scale, params);
    const gTR = projectFlatToScreen(fx1, fy0, 0, worldTransform.scale, params);
    const gBR = projectFlatToScreen(fx1, fy1, 0, worldTransform.scale, params);
    const gBL = projectFlatToScreen(fx0, fy1, 0, worldTransform.scale, params);
    groundMesh.setCorners(gTL.x, gTL.y, gTR.x, gTR.y, gBR.x, gBR.y, gBL.x, gBL.y);

    // 空中特效层微抬升 z = 0.14 逻辑格（约 5~6px，既具层次又不偏移判定感）
    const overZ = 0.14;
    const oTL = projectFlatToScreen(fx0, fy0, overZ, worldTransform.scale, params);
    const oTR = projectFlatToScreen(fx1, fy0, overZ, worldTransform.scale, params);
    const oBR = projectFlatToScreen(fx1, fy1, overZ, worldTransform.scale, params);
    const oBL = projectFlatToScreen(fx0, fy1, overZ, worldTransform.scale, params);
    overMesh.setCorners(oTL.x, oTL.y, oTR.x, oTR.y, oBR.x, oBR.y, oBL.x, oBL.y);

    root.visible = true;
  };

  const restoreFlatWorld: Battle25DCompositor['restoreFlatWorld'] = ({
    world,
    ballsLayer,
    ballsOrigIndex,
    knightRoots,
    combatFloatsRoot,
  }) => {
    root.visible = false;
    world.visible = true;
    if (!mounted25D && borrowedKnights.size === 0) {
      return;
    }
    mounted25D = false;
    for (const kr of knightRoots) {
      kr.zIndex = 0;
      kr.scale.set(1);
      if (kr.parent !== ballsLayer) {
        ballsLayer.addChild(kr);
      }
      borrowedKnights.delete(kr);
    }
    for (const leftover of borrowedKnights) {
      if (leftover.parent === dioramaLayer) {
        leftover.removeFromParent();
      }
    }
    borrowedKnights.clear();

    if (ballsLayer.parent !== world) {
      const idx = Math.max(0, Math.min(world.children.length, ballsOrigIndex));
      world.addChildAt(ballsLayer, idx);
    }
    ballsLayer.visible = true;
    ballsLayer.sortableChildren = false;
    if (combatFloatsRoot.parent !== world) {
      world.addChild(combatFloatsRoot);
    }
  };

  const dispose = (): void => {
    borrowedKnights.clear();
    groundRT?.destroy(true);
    overRT?.destroy(true);
    groundMesh?.destroy();
    overMesh?.destroy();
    root.destroy({ children: false });
  };

  return {
    root,
    dioramaLayer,
    backdropSlot,
    screenFloatSlot,
    composeFrame,
    restoreFlatWorld,
    dispose,
  };
}
