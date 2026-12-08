import { createBallBody } from './ballBody';
import { CONTROL_POINT, MAP_HEIGHT, MAP_WIDTH, POLO_BALL_RADIUS } from './constants';
import { createArenaView } from '../render/arenaView';
import { surfaceKindAt } from '../render/groundInteract';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(msg);
  }
}

export function verifyArenaGround(): void {
  const cx = MAP_WIDTH / 2;
  const cy = MAP_HEIGHT / 2;

  // 1. 三种玩法地表材质必须明确区分，不再全是绿地
  assert(surfaceKindAt('eightKill', cx, cy) === 'sand', '场地差异：八杀中场应为比武黄沙地');
  assert(surfaceKindAt('eightKill', 1.4, 1.4) === 'grass', '场地差异：八杀四角应保留野草边沿');
  assert(
    surfaceKindAt('controlPoint', CONTROL_POINT.x, CONTROL_POINT.y) === 'stone',
    '场地差异：占点中央应为古堡石庭石板',
  );
  assert(surfaceKindAt('controlPoint', cx, 1.6) === 'grass', '场地差异：占点南北两翼应为苍翠苔草地');
  assert(surfaceKindAt('royalPolo', cx, cy) === 'grass', '场地差异：皇家马球中场应为鲜草坪');
  assert(surfaceKindAt('royalPolo', 0.5, cy) === 'sand', '场地差异：皇家马球门前应有磨砂禁区');

  // 2. 三玩法切换时均有对应密度的交互草丛，且马球 > 占点 > 八杀 > 0
  const arena = createArenaView();
  arena.syncMode('eightKill');
  const eightStats = arena.getInteractStats();
  arena.syncMode('controlPoint');
  const cpStats = arena.getInteractStats();
  arena.syncMode('royalPolo');
  const poloStats = arena.getInteractStats();

  assert(eightStats.tuftCount > 15, '草地互动：八杀四角应有可交互野草簇');
  assert(
    cpStats.tuftCount > eightStats.tuftCount,
    '草地互动：占点苔草两翼草簇数量应多于八杀四角野草',
  );
  assert(
    poloStats.tuftCount > cpStats.tuftCount,
    '草地互动：皇家马球全场鲜草坪草簇数量应最多',
  );

  // 3. 骑士踩过皇家马球草坪：触发伏草偏折、踏草暗痕与微草叶溅起
  const rider = createBallBody({ color: 0xe86a5a, team: 'red', hero: 'hook', x: 8, y: 10 });
  rider.vx = 7.5;
  rider.vy = 0.6;
  for (let i = 0; i < 24; i += 1) {
    rider.x += rider.vx * (1 / 60);
    rider.y += rider.vy * (1 / 60);
    arena.syncInteract([rider], 1 / 60, null);
  }
  const grassStepStats = arena.getInteractStats();
  assert(grassStepStats.activeBentCount > 0, '草地互动：骑士踩过草坪时应压伏拨动附近草簇');
  assert(grassStepStats.liveTrackCount > 0, '草地互动：骑士跑过草坪应留下短暂踏草暗痕');
  assert(grassStepStats.liveFleckCount > 0, '草地互动：骑士跑过草坪应溅起微小草叶');

  // 4. 离开后伏草弹性回弹、暗痕与微草叶自然消散不泄漏
  rider.inPlay = false;
  for (let i = 0; i < 160; i += 1) {
    arena.syncInteract([rider], 1 / 60, null);
  }
  const recovered = arena.getInteractStats();
  assert(recovered.activeBentCount === 0, '草地互动：骑士离开后被踩草簇应弹性恢复直立');
  assert(recovered.liveTrackCount === 0, '草地互动：踏草暗痕应随时间自然消散');
  assert(recovered.liveFleckCount === 0, '草地互动：溅起草叶应随时间自然消散');

  // 5. 马球滚过草坪也能压伏附近草簇
  const poloBall = {
    inPlay: true,
    x: cx - 3,
    y: cy,
    vx: 11,
    vy: 0,
    radius: POLO_BALL_RADIUS,
    spin: 0,
    powerRemain: 0.5,
    powerTeam: 'red' as const,
    lastTouchTeam: 'red' as const,
    lastTouchHero: 'hook' as const,
    lastTouchId: rider.id,
    lastTouchLabel: '红1',
    lastTouchPower: true,
    resetRemain: 0,
  };
  for (let i = 0; i < 18; i += 1) {
    poloBall.x += poloBall.vx * (1 / 60);
    arena.syncInteract([], 1 / 60, poloBall);
  }
  assert(arena.getInteractStats().activeBentCount > 0, '草地互动：马球滚过草地应压伏附近草簇');

  // 6. 占点石庭与八杀沙地同样具备地面微互动且切换/清空稳定
  arena.syncMode('controlPoint');
  const stoneRider = createBallBody({ color: 0x6a9ae0, team: 'blue', hero: 'nail', x: cx - 5, y: cy });
  stoneRider.vx = 8.2;
  stoneRider.vy = 0;
  for (let i = 0; i < 20; i += 1) {
    stoneRider.x += stoneRider.vx * (1 / 60);
    arena.syncInteract([stoneRider], 1 / 60, null);
  }
  assert(arena.getInteractStats().liveTrackCount > 0, '古堡石庭：高速踏石应留下微擦痕');

  arena.syncMode('eightKill');
  const sandRider = createBallBody({ color: 0xe86a5a, team: 'red', hero: 'arc', x: cx - 4, y: cy });
  sandRider.vx = 8.5;
  sandRider.vy = 0;
  for (let i = 0; i < 20; i += 1) {
    sandRider.x += sandRider.vx * (1 / 60);
    arena.syncInteract([sandRider], 1 / 60, null);
  }
  assert(arena.getInteractStats().liveTrackCount > 0, '比武沙场：驰骋沙地应留下马蹄沙痕');
  assert(arena.getInteractStats().liveFleckCount > 0, '比武沙场：驰骋沙地应溅起细沙砾');

  arena.clearInteract();
  const cleared = arena.getInteractStats();
  assert(
    cleared.activeBentCount === 0 && cleared.liveTrackCount === 0 && cleared.liveFleckCount === 0,
    '场地互动：clearInteract 应彻底清空伏草、蹄痕与碎屑',
  );
}
