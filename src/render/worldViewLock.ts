import { MAP_HEIGHT, MAP_WIDTH } from '../core/constants';
import { computeLandscapeStage, isPortraitViewport, type SafeInsets, type StageRect } from '../ui/stageLayout';
import {
  captureWorldViewLock,
  fitWorldToBox,
  type WorldTransform,
  type WorldViewLock,
} from './worldTransform';

export type WorldViewLayout = {
  transform: WorldTransform;
  lock: WorldViewLock;
  stage: StageRect;
};

const NONE: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

function stageOf(transform: WorldTransform, lock: WorldViewLock): StageRect {
  return {
    x: transform.offsetX,
    y: transform.offsetY,
    width: lock.pixelW,
    height: lock.pixelH,
  };
}

/** 宽≥高视为稳定横屏（含正方）；竖窗不永久锁比例。 */
export function canLockWorldView(viewW: number, viewH: number): boolean {
  return !isPortraitViewport(viewW, viewH);
}

/** 进入/刷新/全屏切换：按当前可见安全区 contain 完整装入全部左右与上下战场（含边墙与球门）。 */
export function enterWorldView(viewW: number, viewH: number, insets: SafeInsets = NONE): WorldViewLayout {
  const stageBox = computeLandscapeStage(viewW, viewH, insets);
  const transform = fitWorldToBox(stageBox.x, stageBox.y, stageBox.width, stageBox.height, MAP_WIDTH, MAP_HEIGHT);
  const lock = captureWorldViewLock(transform, MAP_WIDTH, MAP_HEIGHT);
  return { transform, lock, stage: stageOf(transform, lock) };
}

/** 窗口缩放 / 进入或退出全屏：实时重算 contain 适配，确保缩窗或全屏切换后左右两侧始终 100% 可见。 */
export function followWorldView(
  viewW: number,
  viewH: number,
  _prevLock?: WorldViewLock,
  insets: SafeInsets = NONE,
): WorldViewLayout {
  return enterWorldView(viewW, viewH, insets);
}

export type WorldViewSession = {
  enter: (viewW: number, viewH: number, insets?: SafeInsets) => WorldViewLayout;
  follow: (viewW: number, viewH: number, insets?: SafeInsets) => WorldViewLayout;
  getLock: () => WorldViewLock | null;
};

export type WorldViewSessionOpts = {
  shouldLock?: (viewW: number, viewH: number) => boolean;
};

/** 把相对可见盒的布局平移到宿主坐标（visualViewport.offset）。不改 scale。 */
export function shiftWorldViewLayout(layout: WorldViewLayout, originX: number, originY: number): WorldViewLayout {
  if (originX === 0 && originY === 0) {
    return layout;
  }
  return {
    transform: {
      scale: layout.transform.scale,
      offsetX: layout.transform.offsetX + originX,
      offsetY: layout.transform.offsetY + originY,
    },
    lock: layout.lock,
    stage: {
      x: layout.stage.x + originX,
      y: layout.stage.y + originY,
      width: layout.stage.width,
      height: layout.stage.height,
    },
  };
}

export function createVisibleLockGate(standalone: boolean, stableNeeded = 2): {
  markOrientReady: () => void;
  shouldLock: (viewW: number, viewH: number) => boolean;
} {
  let lastW = Number.NaN;
  let lastH = Number.NaN;
  let same = 0;
  let orientReady = !standalone;
  return {
    markOrientReady: () => {
      orientReady = true;
    },
    shouldLock: (viewW, viewH) => {
      if (!standalone) {
        return true;
      }
      if (!orientReady) {
        return false;
      }
      if (viewW === lastW && viewH === lastH) {
        same += 1;
      } else {
        lastW = viewW;
        lastH = viewH;
        same = 1;
      }
      return same >= stableNeeded;
    },
  };
}

/**
 * 动态全视野会话：无论直接进入、窗口拉伸、还是 MacBook 切换浏览器全屏，
 * 始终保持整座比武场（左右边墙、四角马厩、马球双门）100% 落在可见区内。
 */
export function createWorldViewSession(opts: WorldViewSessionOpts = {}): WorldViewSession {
  let lock: WorldViewLock | null = null;
  const allowLock = (viewW: number, viewH: number): boolean =>
    canLockWorldView(viewW, viewH) && (opts.shouldLock?.(viewW, viewH) ?? true);
  return {
    enter: (viewW, viewH, insets = NONE) => {
      const layout = enterWorldView(viewW, viewH, insets);
      lock = allowLock(viewW, viewH) ? layout.lock : null;
      return layout;
    },
    follow: (viewW, viewH, insets = NONE) => {
      const layout = enterWorldView(viewW, viewH, insets);
      lock = allowLock(viewW, viewH) ? layout.lock : null;
      return layout;
    },
    getLock: () => lock,
  };
}
