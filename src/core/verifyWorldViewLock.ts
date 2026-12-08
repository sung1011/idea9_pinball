import {
  BALL_RADIUS,
  BLUE_SPAWNS,
  MAP_HEIGHT,
  MAP_WIDTH,
  RED_SPAWNS,
} from './constants';
import { createActionBus } from '../input/actionBus';
import { bindPcInput } from '../input/pcInput';
import {
  canLockWorldView,
  createVisibleLockGate,
  createWorldViewSession,
  enterWorldView,
  followWorldView,
  shiftWorldViewLayout,
  type WorldViewLayout,
} from '../render/worldViewLock';
import { logicalToScreen, screenToLogical } from '../render/worldTransform';
import {
  ARENA_WALL_MARGIN,
  applyStageVars,
  clientToHostLocal,
  computeLandscapeStage,
  visibleViewSize,
  type SafeInsets,
} from '../ui/stageLayout';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

const NONE: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

function near(a: number, b: number, eps = 1e-4): boolean {
  return Math.abs(a - b) < eps;
}

const PADDED_W = MAP_WIDTH + ARENA_WALL_MARGIN * 2;
const PADDED_H = MAP_HEIGHT + ARENA_WALL_MARGIN * 2;
const POLO_NET_OUTER_DEPTH = 0.46;

function assertFullArenaVisible(layout: WorldViewLayout, viewW: number, viewH: number, label: string, insets: SafeInsets = NONE): void {
  const leftEdge = logicalToScreen(-ARENA_WALL_MARGIN, 0, layout.transform).x;
  const rightEdge = logicalToScreen(MAP_WIDTH + ARENA_WALL_MARGIN, 0, layout.transform).x;
  const topEdge = logicalToScreen(0, -ARENA_WALL_MARGIN, layout.transform).y;
  const bottomEdge = logicalToScreen(0, MAP_HEIGHT + ARENA_WALL_MARGIN, layout.transform).y;

  assert(leftEdge >= insets.left - 0.5, `${label}：左侧边墙与红方球门不可被裁出屏幕（left=${leftEdge}）`);
  assert(rightEdge <= viewW - insets.right + 0.5, `${label}：右侧边墙与蓝方球门不可被裁出屏幕（right=${rightEdge} vs ${viewW}）`);
  assert(topEdge >= insets.top - 0.5, `${label}：上侧边墙不可被裁出屏幕（top=${topEdge}）`);
  assert(bottomEdge <= viewH - insets.bottom + 0.5, `${label}：下侧边墙不可被裁出屏幕（bottom=${bottomEdge} vs ${viewH}）`);

  // 验证皇家马球双侧球门深网底线与四角马厩出生点全部位于可见区内
  const redNetX = logicalToScreen(-POLO_NET_OUTER_DEPTH, MAP_HEIGHT / 2, layout.transform).x;
  const blueNetX = logicalToScreen(MAP_WIDTH + POLO_NET_OUTER_DEPTH, MAP_HEIGHT / 2, layout.transform).x;
  assert(redNetX >= insets.left && blueNetX <= viewW - insets.right, `${label}：皇家马球左右球网必须完整可见`);

  for (const spawn of [...RED_SPAWNS, ...BLUE_SPAWNS]) {
    const p = logicalToScreen(spawn.x, spawn.y, layout.transform);
    assert(
      p.x >= insets.left + layout.lock.scale * BALL_RADIUS &&
        p.x <= viewW - insets.right - layout.lock.scale * BALL_RADIUS &&
        p.y >= insets.top + layout.lock.scale * BALL_RADIUS &&
        p.y <= viewH - insets.bottom - layout.lock.scale * BALL_RADIUS,
      `${label}：四角出生马厩与英雄全身必须 100% 在屏幕可见区内`,
    );
  }
}

/** 全屏与动态窗口全视野 contain 验证：确保 MacBook 16:10 / PC 16:9 / 超宽屏 / 手机全分辨率下左右两侧边墙、马厩、球门 100% 完整可见。 */
export function verifyWorldViewLock(): void {
  assert(MAP_HEIGHT === 20, '全视野：世界高度应仍为 20');
  assert(MAP_WIDTH === (20 * 956) / 440, '全视野：世界宽度应仍为 20×956/440');
  assert(BALL_RADIUS === 1, '全视野：英雄半径应仍为 1');

  // 1. MacBook 16:10 全系列全屏（Air 13" 1440×900 / Pro 14" 1512×982 / Pro 16" 1728×1117）必须左右全宽贴齐、绝不裁掉两侧
  for (const [w, h, tag] of [
    [1440, 900, 'MacBook Air 13" 全屏 1440×900'],
    [1512, 982, 'MacBook Pro 14" 全屏 1512×982'],
    [1728, 1117, 'MacBook Pro 16" 全屏 1728×1117'],
  ] as const) {
    const mac = enterWorldView(w, h);
    assert(near(mac.lock.scale, w / PADDED_W), `${tag}：16:10 屏应按完整含墙总宽 contain 适配`);
    assertFullArenaVisible(mac, w, h, tag);
    const leftWallPx = logicalToScreen(-ARENA_WALL_MARGIN, MAP_HEIGHT / 2, mac.transform).x;
    const rightWallPx = logicalToScreen(MAP_WIDTH + ARENA_WALL_MARGIN, MAP_HEIGHT / 2, mac.transform).x;
    assert(near(leftWallPx, 0, 0.05) && near(rightWallPx, w, 0.05), `${tag}：左右围墙外缘应严丝合缝贴齐屏幕左右边`);
  }

  // 2. MacBook 普通窗口 → 点击浏览器全屏 → 退出全屏：followWorldView 与会话必须实时重算比例，绝不锁死旧窗口尺寸
  const macSession = createWorldViewSession();
  const windowed = macSession.enter(1180, 740);
  assertFullArenaVisible(windowed, 1180, 740, 'MacBook 窗口态 1180×740');
  const fullMac = macSession.follow(1512, 982);
  assert(fullMac.lock.scale > windowed.lock.scale, 'MacBook 切全屏后应实时放大铺满全屏宽度');
  assert(near(fullMac.lock.scale, 1512 / PADDED_W), 'MacBook 切全屏后 scale 应精确对齐 1512 全宽');
  assertFullArenaVisible(fullMac, 1512, 982, 'MacBook 窗口切全屏 1512×982');
  const backWin = macSession.follow(1180, 740);
  assert(near(backWin.lock.scale, windowed.lock.scale), '退出全屏回窗口后应实时缩回完整可见比例，不裁左右');
  assertFullArenaVisible(backWin, 1180, 740, 'MacBook 退出全屏 1180×740');

  // 3. PC 16:9（1920×1080 / 1280×720）与超宽屏（2560×1080 / 2340×1080）
  const enter1920 = enterWorldView(1920, 1080);
  const stage1920 = computeLandscapeStage(1920, 1080, NONE);
  assert(near(enter1920.lock.scale, stage1920.height / MAP_HEIGHT), '全视野：1920 进入应与 computeLandscapeStage 一致');
  assert(near(enter1920.lock.scale, 1920 / PADDED_W), '全视野：1920×1080 应按含墙全宽 contain 适配');
  assertFullArenaVisible(enter1920, 1920, 1080, 'PC 1920×1080');

  const shrink = followWorldView(1280, 720, enter1920.lock);
  assert(shrink.lock.scale < enter1920.lock.scale, '全视野：缩窗至 1280×720 应动态缩小以保持左右完整可见');
  assertFullArenaVisible(shrink, 1280, 720, '缩窗 1280×720');
  const shrinkMid = screenToLogical(640, 360, shrink.transform);
  assert(near(shrinkMid.x, MAP_WIDTH / 2, 0.05) && near(shrinkMid.y, MAP_HEIGHT / 2, 0.05), '全视野：缩窗后视口中点仍对准世界中心');

  const expand = followWorldView(2560, 1080, enter1920.lock);
  assert(near(expand.lock.scale, 1080 / PADDED_H), '全视野：2560×1080 超宽屏应按含墙全高适配，左右留观礼台木边');
  assert(expand.stage.x > 40 && near(expand.stage.width / expand.stage.height, MAP_WIDTH / MAP_HEIGHT), '全视野：超宽屏保持世界比例不拉伸');
  assertFullArenaVisible(expand, 2560, 1080, '超宽屏 2560×1080');
  const expandMid = screenToLogical(1280, 540, expand.transform);
  assert(near(expandMid.x, MAP_WIDTH / 2, 0.05) && near(expandMid.y, MAP_HEIGHT / 2, 0.05), '全视野：超宽屏视口中点对准世界中心');
  const expandBack = logicalToScreen(expandMid.x, expandMid.y, expand.transform);
  assert(near(expandBack.x, 1280, 0.5) && near(expandBack.y, 540, 0.5), '全视野：屏幕↔世界坐标双向对齐');

  // 4. 手机竖屏转横屏与独立窗可见盒门控
  assert(canLockWorldView(844, 390) && !canLockWorldView(390, 844), '全视野：宽≥高才算横屏');
  assert(canLockWorldView(800, 800), '全视野：正方窗按横屏处理');

  const phone = createWorldViewSession();
  const port = phone.enter(390, 844);
  assert(phone.getLock() === null, '全视野：竖窗不标横屏锁');
  assertFullArenaVisible(port, 390, 844, '手机竖窗 390×844');
  const land = phone.follow(844, 390);
  assert(phone.getLock() !== null, '全视野：转到横屏后标记已锁定横屏态');
  assertFullArenaVisible(land, 844, 390, '手机横屏 844×390');

  const se = createWorldViewSession();
  se.enter(375, 667);
  const seLand = se.follow(667, 375);
  assertFullArenaVisible(seLand, 667, 375, 'SE 横屏 667×375');

  // 5. visibleViewSize 与 shiftWorldViewLayout
  const visEq = visibleViewSize(1920, 1080, 1920, 1080, { width: 1920, height: 1080 });
  assert(visEq.width === 1920 && visEq.height === 1080 && visEq.x === 0 && visEq.y === 0, '可见盒：三边一致时应用该尺寸');
  const visMin = visibleViewSize(1920, 1200, 1920, 1201, { width: 1920, height: 900, offsetLeft: 0, offsetTop: 12 });
  assert(visMin.width === 1920 && visMin.height === 900 && visMin.y === 12, '可见盒：应取 inner/client/visualViewport 较小高，保留 offset');
  const visInner = visibleViewSize(1512, 982, 1920, 1200, null);
  assert(visInner.width === 1512 && visInner.height === 982, '可见盒：无 visualViewport 时应取 inner 与 client 较小边');

  const base1512 = enterWorldView(1512, 982);
  const shifted = shiftWorldViewLayout(base1512, 0, 20);
  assert(near(shifted.lock.scale, base1512.lock.scale), '可见盒原点：平移不得改 scale');
  assert(near(shifted.transform.offsetY, base1512.transform.offsetY + 20), '可见盒原点：offsetY 应加上 visualViewport.offsetTop');

  const appGate = createVisibleLockGate(true);
  const appSess = createWorldViewSession({ shouldLock: (w, h) => appGate.shouldLock(w, h) });
  appSess.enter(1512, 1100);
  assert(appSess.getLock() === null, '独立窗：orientation 就绪前不标横屏锁');
  appGate.markOrientReady();
  appSess.follow(1512, 982);
  const appLocked = appSess.follow(1512, 982);
  assert(appSess.getLock() !== null, '独立窗：稳定两帧后应完成锁定标记');
  assertFullArenaVisible(appLocked, 1512, 982, '独立窗 MacBook 1512×982');

  // 6. DOM 舞台变量与鼠标/触屏坐标投射校验
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:0;top:0;width:800px;height:400px';
  document.body.appendChild(host);
  try {
    applyStageVars(host, computeLandscapeStage(800, 400, NONE));
    assert(host.classList.contains('isShortHud'), '全视野：矮窗 HUD 标紧凑样式');
    host.style.width = '1512px';
    host.style.height = '982px';
    applyStageVars(host, fullMac.stage);
    assert(!host.classList.contains('isShortHud'), '全视野：MacBook 全屏不应误标矮窗');
  } finally {
    host.remove();
  }

  const aimHost = document.createElement('div');
  aimHost.style.cssText = 'position:fixed;left:0;top:0;width:1512px;height:982px';
  const canvas = document.createElement('canvas');
  canvas.width = 1512;
  canvas.height = 982;
  canvas.style.cssText = 'width:1512px;height:982px;display:block';
  aimHost.appendChild(canvas);
  document.body.appendChild(aimHost);
  const bus = createActionBus();
  const unbind = bindPcInput({
    bus,
    canvas,
    getTransform: () => fullMac.transform,
    getAimingSlot: () => 1,
  });
  try {
    const center = logicalToScreen(MAP_WIDTH / 2, MAP_HEIGHT / 2, fullMac.transform);
    const rect = aimHost.getBoundingClientRect();
    canvas.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: 'mouse',
        button: 0,
        clientX: rect.left + center.x,
        clientY: rect.top + center.y,
      }),
    );
    const sample = bus.sample(0, 0);
    const local = clientToHostLocal(aimHost, rect.left + center.x, rect.top + center.y);
    const world = screenToLogical(local.x, local.y, fullMac.transform);
    assert(near(world.x, MAP_WIDTH / 2, 0.08) && near(world.y, MAP_HEIGHT / 2, 0.08), '全视野：MacBook 全屏点击应对准实际画面世界坐标');
    assert(sample.hasAim, '全视野：MacBook 全屏鼠标仍应能精准瞄准');
    const touch = {
      bubbles: true,
      cancelable: true,
      pointerId: 9,
      pointerType: 'touch' as const,
      button: 0,
      clientX: rect.left + center.x,
      clientY: rect.top + center.y,
    };
    canvas.dispatchEvent(new PointerEvent('pointerdown', { ...touch, buttons: 1 }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { ...touch, buttons: 0 }));
    const released = bus.sample(0, 0);
    assert(released.confirmRelease, '全视野：触屏点空白仍应正常释放');
  } finally {
    unbind();
    aimHost.remove();
  }
}

