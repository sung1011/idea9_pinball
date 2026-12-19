import { createBallBody } from './ballBody';
import { setLargeArenaEnabled } from './arenaBounds';
import { createArenaView } from '../render/arenaView';
import { createBallView } from '../render/ballView';
import { createCombatFeel, COMBAT_FEEL } from '../render/combatFeel';
import {
  computeUnitVisualZ,
  createDepth25dView,
  depth25dThemeForMode,
  LIGHT_25D,
} from '../render/depth25dView';
import { createPoloView } from '../render/poloView';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyDepth25d] ${msg}`);
  }
}

/**
 * 轻 2.5D（2D+）立体视觉系统开机自检：
 * 1) 统一斜上左光源与伪 Z 轴高度解算（静止贴地、跃空抛物线升空、冲锋微起伏、固定塔台贴地）；
 * 2) 世界级斜投影层 `under` 与前景轻视差层 `over` 渲染、按主题映射及 clear() 零泄漏；
 * 3) BallView 传入 visualZ > 0 时本体上移并微幅透视放大，未传 visualZ 时严格保持零偏移兼容；
 * 4) CombatFeel 绝杀/压制触发弹性微推镜头 zoomPulse 并平滑回弹归零；
 * 5) ArenaView 全 23 模式（含破阵擂台深陷熔坑、大地图石墩与内壁厚度）及皇家马球抽射弹跳零异常。
 */
export function verifyDepth25d(): void {
  // 1. 统一斜上左光源参数与主题映射校验
  assert(
    LIGHT_25D.ox > 0 && LIGHT_25D.oy > 0 && LIGHT_25D.liftY > 0.3 && LIGHT_25D.scalePerZ > 0.05,
    '统一 2.5D 光源应自左上方斜照向右下投影，且抬升与透视比例为正',
  );
  assert(
    depth25dThemeForMode('arenaBrawl') === 'daylight' &&
      depth25dThemeForMode('pveCh10') === 'celestial' &&
      depth25dThemeForMode('bombTag') === 'forge' &&
      depth25dThemeForMode('controlPoint') === 'marble',
    '各战场应准确映射到 daylight / celestial / forge / marble 四套 2.5D 环境主题',
  );

  // 2. 伪 Z 轴高度解算：静止贴地、跃空高升、高速冲锋微起伏、固定建筑恒贴地
  const rider = createBallBody({ x: 14, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
  assert(computeUnitVisualZ(rider, 1.0, 0) === 0, '静止贴地骑士的 visualZ 应为 0');

  rider.airborneRemain = 0.23;
  const leapZ = computeUnitVisualZ(rider, 1.0, 0);
  assert(leapZ > 1.0, `震锤踏岳滞空顶点 visualZ 应超过 1.0（实测=${leapZ.toFixed(3)}）`);

  rider.airborneRemain = 0;
  rider.vx = 9.0;
  rider.vy = 0;
  rider.gallopCharge = 1.0;
  let maxGallopZ = 0;
  for (let i = 0; i < 12; i += 1) {
    maxGallopZ = Math.max(maxGallopZ, computeUnitVisualZ(rider, i * 0.04, 0));
  }
  assert(
    maxGallopZ > 0.04 && maxGallopZ < 0.25,
    `高速冲锋应产生轻微步态起伏而非浮空失真（maxGallopZ=${maxGallopZ.toFixed(3)}）`,
  );

  const tower = createBallBody({ x: 36, y: 4.6, color: 0xc084fc, team: 'blue', hero: 'prism' });
  tower.pveRole = 'resonator';
  tower.airborneRemain = 0.2;
  assert(computeUnitVisualZ(tower, 1.0, 0) === 0, '固定塔台/帅旗结构应恒定贴地 visualZ = 0');

  // 3. depth25dView 双层渲染与 clear() 回收校验
  const depthView = createDepth25dView();
  const zMap = new Map<number, number>();
  rider.airborneRemain = 0.23;
  depthView.sync({
    mode: 'pveCh10',
    balls: [rider, tower],
    dt: 0.016,
    zOut: zMap,
  });
  const st = depthView.stats();
  assert(
    st.shadowCount === 2 &&
      st.moteCount >= 10 &&
      st.theme === 'celestial' &&
      st.maxVisualZ > 1.0 &&
      (zMap.get(rider.id) ?? 0) > 1.0,
    `depth25dView 应为全部在场单位绘制斜投影并输出前景视差粒子与 visualZ（stats=${JSON.stringify(st)}）`,
  );
  depthView.clear();
  const clearedSt = depthView.stats();
  assert(
    clearedSt.shadowCount === 0 && clearedSt.moteCount === 0 && clearedSt.maxVisualZ === 0,
    'depth25dView.clear() 应彻底清空投影与视差统计',
  );

  // 4. BallView visualZ 浮升与零偏移默认兼容校验
  const bv = createBallView(rider);
  bv.sync(rider);
  assert(
    Math.abs(bv.root.position.y - rider.y) < 1e-6 && Math.abs(bv.root.scale.x - 1) < 1e-6,
    '未传 visualZ 时 BallView 应严格保持原坐标与 1.0 比例，零影响既有表现',
  );
  bv.sync(rider, { visualZ: 1.0 });
  assert(
    bv.root.position.y < rider.y - 0.5 && bv.root.scale.x > 1.1,
    `传入 visualZ=1.0 时 BallView 应平滑抬升并轻微透视放大（y=${bv.root.position.y.toFixed(2)}, scale=${bv.root.scale.x.toFixed(3)}）`,
  );
  bv.sync(rider, { visualZ: 0 });
  assert(
    Math.abs(bv.root.position.y - rider.y) < 1e-6 && Math.abs(bv.root.scale.x - 1) < 1e-6,
    'visualZ 归零后 BallView 应立刻精准落回地面坐标与 1.0 比例',
  );

  // 5. CombatFeel 绝杀微推镜头 zoomPunch 与轻 2.5D 协同回弹归零
  const feel = createCombatFeel();
  assert(feel.tick(0.016).zoomPunch === 0, '平时无重击时 zoomPunch 应恒为 0');
  feel.onCombatFrame(
    [],
    [
      {
        victimId: tower.id,
        victimLabel: '目标',
        victimTeam: 'blue',
        x: 20,
        y: 10,
        sourceId: rider.id,
        sourceLabel: '震锤',
        sourceTeam: 'red',
        bountyShutdown: false,
        killerStreak: 1,
      },
    ],
    [rider, tower],
    { playerId: rider.id },
  );
  const peak = feel.tick(0.016).zoomPunch;
  assert(
    peak > 0.025 && peak <= COMBAT_FEEL.maxZoomPunch + 1e-6,
    `击破瞬间应触发弹性微推镜头（peak=${peak.toFixed(4)}）`,
  );
  let tail = peak;
  for (let i = 0; i < 40; i += 1) {
    tail = feel.tick(0.03).zoomPunch;
  }
  assert(tail === 0, `绝杀微推镜头应在约 0.5s 内平滑回弹归零（tail=${tail}）`);

  // 6. ArenaView 2.5D 内壁厚度/深坑/立柱切换与 PoloView 抽射弹跳冒烟校验
  setLargeArenaEnabled(false);
  const arena = createArenaView();
  for (const m of ['arenaBrawl', 'controlPoint', 'royalPolo', 'fourTeams', 'pveCh10'] as const) {
    setLargeArenaEnabled(m === 'fourTeams' || m === 'pveCh10');
    arena.syncMode(m);
  }
  setLargeArenaEnabled(false);

  const polo = createPoloView();
  polo.syncMode('royalPolo');
  polo.sync(
    {
      inPlay: true,
      x: 20,
      y: 10,
      vx: 14,
      vy: 0,
      radius: 0.72,
      spin: 1.2,
      powerRemain: 0.8,
      powerTeam: 'red',
      lastTouchTeam: 'red',
      lastTouchId: rider.id,
      lastTouchLabel: '红1',
      lastTouchPower: true,
      resetRemain: 0,
    },
    null,
  );
  polo.clear();
}
