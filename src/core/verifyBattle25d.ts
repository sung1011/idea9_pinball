import { Container, Graphics } from 'pixi.js';
import { createBallBody } from './ballBody';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createActionBus } from '../input/actionBus';
import { bindPcInput } from '../input/pcInput';
import { createBallView } from '../render/ballView';
import {
  computeVisibleWorldTrapezoid,
  createBattle25DController,
  projectLogicalToScreen,
  unprojectScreenToLogical,
  type Projection25DParams,
} from '../render/battle25d';
import { createCombatFloatView } from '../render/combatFloatView';
import { createDioramaBackdrop } from '../render/dioramaBackdrop';
import { createDioramaExtrusion } from '../render/dioramaExtrusion';
import { enterWorldView } from '../render/worldViewLock';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function near(a: number, b: number, eps = 1e-3): boolean {
  return Math.abs(a - b) <= eps;
}

/** 方案 B · Pixi 2.5D 立体沙盘全链路自检：针孔投影/逆射线、四角不裁切、7 层 Z 轴错位与腾空离地、立体挤出与热键切换。 */
export function verifyBattle25d(): void {
  // 1. 针孔投影与解析逆投影在 16:9 / 16:10 / 手机矮横屏 956×440 上双向误差 < 1e-3 格，且四角全部落在视口内
  const viewports = [
    [1920, 1080, 'PC 16:9'],
    [1512, 982, 'MacBook 16:10'],
    [956, 440, '手机矮横屏'],
  ] as const;

  for (const [w, h, label] of viewports) {
    const layout = enterWorldView(w, h);
    const params: Projection25DParams = { screenW: w, screenH: h, tilt: 1, largeMap: false };

    const tl = projectLogicalToScreen(0, 0, 0, layout.transform, params);
    const tr = projectLogicalToScreen(MAP_WIDTH, 0, 0, layout.transform, params);
    const br = projectLogicalToScreen(MAP_WIDTH, MAP_HEIGHT, 0, layout.transform, params);
    const bl = projectLogicalToScreen(0, MAP_HEIGHT, 0, layout.transform, params);

    const topSpan = tr.x - tl.x;
    const botSpan = br.x - bl.x;
    assert(topSpan > 100 && botSpan > topSpan * 1.12, `${label}：2.5D 应呈现明显近大远小梯形收敛`);
    assert(tl.depthScale < bl.depthScale, `${label}：远端深度缩放应小于近端`);

    for (const [pt, name] of [
      [tl, '左上'],
      [tr, '右上'],
      [br, '右下'],
      [bl, '左下'],
    ] as const) {
      assert(
        pt.x >= -2 && pt.x <= w + 2 && pt.y >= -2 && pt.y <= h + 2,
        `${label}：2.5D 球场${name}角不得裁出视口 (${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`,
      );
    }

    // 高度 Z 轴正值必须严格向屏幕上方 (-Y) 抬升
    const midGround = projectLogicalToScreen(MAP_WIDTH * 0.5, MAP_HEIGHT * 0.5, 0, layout.transform, params);
    const midHigh = projectLogicalToScreen(MAP_WIDTH * 0.5, MAP_HEIGHT * 0.5, 1.5, layout.transform, params);
    assert(midHigh.y < midGround.y - 6, `${label}：世界高度 z=1.5 应明显向上抬升`);

    // 25 点网格双向投影/逆投影往返精度校验
    for (let gx = 0; gx <= 4; gx += 1) {
      for (let gy = 0; gy <= 4; gy += 1) {
        const wx = (MAP_WIDTH * gx) / 4;
        const wy = (MAP_HEIGHT * gy) / 4;
        const scr = projectLogicalToScreen(wx, wy, 0, layout.transform, params);
        const back = unprojectScreenToLogical(scr.x, scr.y, layout.transform, params);
        assert(
          near(back.x, wx, 1e-3) && near(back.y, wy, 1e-3),
          `${label}：2.5D 双向逆投影精度偏差过大 (${wx},${wy}) -> (${back.x},${back.y})`,
        );
      }
    }

    // 大地图梯形视锥 4 顶点校验
    const largeParams: Projection25DParams = { screenW: w, screenH: h, tilt: 1, largeMap: true };
    const quad = computeVisibleWorldTrapezoid(layout.transform, largeParams);
    assert(quad.length === 4, `${label}：梯形视锥应含 4 顶点`);
    const topWorldW = quad[1].x - quad[0].x;
    const botWorldW = quad[2].x - quad[3].x;
    assert(topWorldW > botWorldW * 1.1, `${label}：透视视锥远端世界跨度应大于近端`);
  }

  // 2. 控制器过渡动画与开关状态
  const ctrl = createBattle25DController(true);
  assert(ctrl.isEnabled() && ctrl.getTilt() === 0, '2.5D 控制器：初始大厅倾角应为 0');
  ctrl.setInBattle(true);
  const midTilt = ctrl.tick(0.21);
  assert(midTilt > 0.3 && midTilt < 0.99, '2.5D 控制器：进战斗应平滑过渡俯倾');
  const fullTilt = ctrl.tick(0.5);
  assert(near(fullTilt, 1, 1e-4), '2.5D 控制器：过渡完成后应稳定在 1');
  ctrl.setInBattle(false, true);
  assert(ctrl.getTilt() === 0, '2.5D 控制器：回大厅应瞬时归 0 保持平展');

  // 3. BallView 7 层 Z 轴错位、腾空离地与还原 2D 兼容
  const knight = createBallBody({ x: 18, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
  const bv = createBallView(knight, { selfMark: true });
  const mark = bv.root.children[0] as Graphics;
  const fx = bv.root.children[1] as Graphics;
  const hpBar = bv.root.children.filter((c): c is Graphics => c instanceof Graphics)[6];
  assert(Boolean(mark && fx && hpBar), '2.5D BallView：原有图层结构与索引必须保持不变');

  bv.sync(knight, {
    selfMark: true,
    view25d: { tilt: 1, screenX: 640, screenY: 360, worldPxScale: 28, ySquash: 0.85 },
  });
  assert(near(bv.root.x, 640, 0.1) && near(bv.root.y, 360, 0.1), '2.5D BallView：应定位至透视投影点');
  assert(near(bv.root.scale.x, 28, 0.05), '2.5D BallView：应按深度缩放');
  const groundedMarkY = mark.y;
  const groundedHpY = hpBar.y;
  assert(groundedMarkY < -0.5 && groundedHpY < -0.5, '2.5D BallView：头顶血条与本人金标应沿 -Y 抬升');
  assert(fx.getLocalBounds().width > 1.2, '2.5D BallView：地面应绘出接触阴影与阵营基环');

  knight.airborneRemain = 0.35;
  bv.sync(knight, {
    selfMark: true,
    view25d: { tilt: 1, screenX: 640, screenY: 360, worldPxScale: 28, ySquash: 0.85 },
  });
  assert(hpBar.y < groundedHpY - 0.5, '2.5D BallView：腾空时骑士与血条应显著高于地面态');

  knight.airborneRemain = 0;
  bv.sync(knight, { selfMark: true, view25d: null });
  assert(near(bv.root.x, 18, 1e-4) && near(bv.root.y, 10, 1e-4) && near(bv.root.scale.x, 1, 1e-4), '2.5D BallView：切回 2D 后坐标与缩放应完全还原');
  assert(near(mark.y, 0, 1e-4) && near(hpBar.y, 0, 1e-4), '2.5D BallView：切回 2D 后 Z 抬升偏移应归零');

  // 4. CombatFloatView 正交 2.5D 飘字投影
  const floats = createCombatFloatView();
  floats.setProjector((wx, wy, wz) => ({ x: wx * 10, y: wy * 10 - wz * 15, scale: 25 }));
  floats.spawnTag(12, 8, '破势!', 0xffe066, 1.2, 1);
  assert(floats.root.children.length === 1, '2.5D 飘字：应成功生成标签');
  const tagNode = floats.root.children[0];
  assert(tagNode.x === 120 && tagNode.y < 80, '2.5D 飘字：应按 2.5D 投影点向上抬升');
  floats.setProjector(null);
  floats.clear();

  // 5. 远景背景层与立体障碍挤出层多玩法校验
  const backdrop = createDioramaBackdrop();
  const extrusion = createDioramaExtrusion();
  const dioramaLayer = new Container();
  dioramaLayer.sortableChildren = true;
  extrusion.mountTo(dioramaLayer);

  const layout1280 = enterWorldView(1280, 720);
  const modes = ['eightKill', 'controlPoint', 'royalPolo', 'arenaBrawl'] as const;
  for (const mode of modes) {
    const roster = createRosterForMode(mode, { player: 'hook' });
    const session = createMatchSession(roster, { mode });
    const snap = session.snapshot();
    const p25: Projection25DParams = { screenW: 1280, screenH: 720, tilt: 1, largeMap: false };
    backdrop.sync({ screenW: 1280, screenH: 720, mode, tilt: 1, dt: 0.016, horizonY: 110 });
    extrusion.sync({ snap, transform: layout1280.transform, params: p25, dt: 0.016 });
    assert(backdrop.root.visible && dioramaLayer.children.length >= 3, `2.5D 立体场景：${mode} 应渲染背景与立体围墙/障碍`);
  }
  extrusion.setVisible(false);
  backdrop.sync({ screenW: 1280, screenH: 720, mode: 'eightKill', tilt: 0, dt: 0.016, horizonY: 0 });
  assert(!backdrop.root.visible, '2.5D 背景：tilt=0 时应完全隐藏');

  // 6. pcInput 2.5D 逆投影鼠标瞄准 + V 键镜头切换
  const aimHost = document.createElement('div');
  aimHost.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px';
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  canvas.style.cssText = 'width:1280px;height:720px;display:block';
  aimHost.appendChild(canvas);
  document.body.appendChild(aimHost);
  const bus = createActionBus();
  let toggled = 0;
  const p25Input: Projection25DParams = { screenW: 1280, screenH: 720, tilt: 1, largeMap: false };
  const unbind = bindPcInput({
    bus,
    canvas,
    getTransform: () => layout1280.transform,
    screenToLogicalOverride: (sx, sy) => unprojectScreenToLogical(sx, sy, layout1280.transform, p25Input),
    onToggleCamera25D: () => {
      toggled += 1;
    },
    getAimingSlot: () => 0,
  });
  try {
    const targetWx = 32.5;
    const targetWy = 4.2;
    const projected = projectLogicalToScreen(targetWx, targetWy, 0, layout1280.transform, p25Input);
    const rect = aimHost.getBoundingClientRect();
    canvas.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: 'mouse',
        clientX: rect.left + projected.x,
        clientY: rect.top + projected.y,
      }),
    );
    const sampled = bus.sample(10, 10);
    assert(sampled.hasAim, '2.5D 鼠标逆投影：应成功采集瞄准方向');
    const expDx = targetWx - 10;
    const expDy = targetWy - 10;
    const expLen = Math.hypot(expDx, expDy);
    assert(
      near(sampled.aimX, expDx / expLen, 0.02) && near(sampled.aimY, expDy / expLen, 0.02),
      '2.5D 鼠标逆投影：点击透视位置应精准瞄向目标逻辑世界点',
    );

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true, cancelable: true }));
    assert(toggled === 1, '2.5D 快捷键：按 V 键应触发镜头视角切换回调');
  } finally {
    unbind();
    aimHost.remove();
  }
}
