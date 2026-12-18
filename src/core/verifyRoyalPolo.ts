import { createBallBody } from './ballBody';
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  POLO_BALL_RADIUS,
  POLO_FIELD_OBSTACLES,
  POLO_GOAL_LIMIT,
  POLO_GOAL_POSTS,
  POLO_GOAL_RESET_SEC,
  POLO_MATCH_POINT,
  POLO_PLAY_SEC,
  POLO_POST_RADIUS,
  POLO_SPEAR_SHOT_BASE,
  POLO_SPEAR_SHOT_MAX,
  SPEAR_TIP_DIST,
} from './constants';
import { isRoyalPoloMode, MATCH_MODE_IDS, MATCH_MODE_LABEL } from './matchMode';
import { createMatchSession } from './matchSession';
import { placeMirrorWall, resetMirrorWalls } from './mirrorWalls';
import { createPoloField, tryHookPoloBall, tryWavePoloBall } from './poloBall';
import { createSimpleBot } from './simpleBot';
import { planMatchTechReward } from './techReward';
import { TECH_REWARD_LOSE, TECH_REWARD_WIN } from './techIds';
import {
  resolveArenaObstacles,
  royalPoloPostsEnabled,
  setRoyalPoloPostsEnabled,
} from './wallBounce';
import { createPoloView } from '../render/poloView';
import { HELP_ROYAL_POLO_LINE, helpLines } from '../ui/helpCard';
import { createMatchHud } from '../ui/matchHud';
import { createResultPanel } from '../ui/resultPanel';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

/** 皇家马球自检：球场与球门柱物理、2.24 重枪抽射、英雄技能联动（镜壁/钩矛/斥波）、先入3球与黄金入球加时。 */
export function verifyRoyalPolo(): void {
  assert(
    MATCH_MODE_IDS.join('/') ===
      'arenaBrawl/royalPolo/fourTeams/controlPoint/bounty8/eightKill/kofDuel/ironRoyale/ironRally/bombTag/royalPinball/ringTilt',
    '皇家马球：玩法列表应包含全部 PvP 匹配模式',
  );
  assert(MATCH_MODE_LABEL.royalPolo === '皇家马球' && isRoyalPoloMode('royalPolo'), '皇家马球：文案与模式断言');
  assert(
    POLO_GOAL_LIMIT === 3 && POLO_MATCH_POINT === 2 && POLO_PLAY_SEC === 180,
    '皇家马球：先入 3 球、2 球赛点、180s 正赛',
  );
  assert(POLO_BALL_RADIUS === 0.86 && POLO_GOAL_POSTS.length === 4, '皇家马球：战球半径 0.86 与四根球门立柱');
  assert(
    POLO_FIELD_OBSTACLES.length === 4 &&
      POLO_FIELD_OBSTACLES.filter((o) => o.kind === 'shield').length === 2 &&
      POLO_FIELD_OBSTACLES.filter((o) => o.kind === 'wing').length === 2,
    '皇家马球：应配置 2 座禁区护门盾柱与 2 根中场对角折返桩',
  );

  // 1. 中场开球、上下墙折线反弹与 2.24 枪尖「重枪抽射」
  const field = createPoloField();
  field.reset();
  field.step(0, [], true);
  const initSnap = field.snapshot();
  assert(
    !!initSnap &&
      initSnap.inPlay &&
      Math.abs(initSnap.x - MAP_WIDTH / 2) < 1e-6 &&
      Math.abs(initSnap.y - MAP_HEIGHT / 2) < 1e-6,
    '皇家马球：开局战球应置于球场正中',
  );

  // 上边墙折线反弹（支持借墙死角射门）
  field.setStateForTest({ x: 20, y: POLO_BALL_RADIUS + 0.05, vx: 8, vy: -6 });
  field.step(1 / 30, [], true);
  const banked = field.snapshot()!;
  assert(banked.vy > 4.5 && banked.vx > 7, '皇家马球：战球撞上下边墙应高弹性折线反弹');

  // 骑手 2.24 枪尖精准抽射：触发重枪抽射高速与金焰尾迹，且不占用战斗普攻 CD
  field.reset();
  field.setStateForTest({ x: 20, y: 10, vx: 0, vy: 0 });
  const striker = createBallBody({
    x: 20 - SPEAR_TIP_DIST - POLO_BALL_RADIUS + 0.08,
    y: 10,
    vx: 6,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    label: '红1',
    team: 'red',
  });
  field.step(1 / 60, [striker], true);
  const shot = field.snapshot()!;
  assert(
    shot.vx >= POLO_SPEAR_SHOT_BASE && shot.powerRemain > 0.7,
    `皇家马球：2.24 枪尖触球应触发重枪抽射（vx=${shot.vx.toFixed(2)}）与金焰尾迹`,
  );
  assert(striker.spearCdRemain === 0 && striker.fineTuneRemain > 0.2, '皇家马球：抽射战球不扣普攻枪尖CD并给0.3s强拧随动');

  // 2. 英雄技能化学反应：钩刺·钩矛门线拉球、磁环·斥波远程轰门、镜卫·镜壁门前折射挡球
  const hooker = createBallBody({ x: 6, y: 10, facingX: -1, facingY: 0, color: 0xe24a4a, team: 'red' });
  field.setStateForTest({ x: 1.4, y: 10, vx: -7, vy: 0 });
  assert(tryHookPoloBall(hooker, -1, 0, 6), '皇家马球：钩刺钩矛应能钩住射程内战球');
  assert(field.snapshot()!.vx > 9.5, '皇家马球：钩矛应把门线危球猛拉回场内');

  const ringer = createBallBody({ x: 22, y: 10, facingX: 1, facingY: 0, color: 0xe24a4a, team: 'red' });
  field.setStateForTest({ x: 25.5, y: 10, vx: 0, vy: 0 });
  assert(tryWavePoloBall(ringer, 1, 0, Math.PI / 5, 5), '皇家马球：磁环斥波应能隔空轰击战球');
  assert(field.snapshot()!.vx > 11.5 && field.snapshot()!.powerRemain > 0.7, '皇家马球：斥波轰球应获重炮初速');

  try {
    resetMirrorWalls();
    const goalie = createBallBody({ x: 3, y: 10, color: 0xe24a4a, team: 'red', hero: 'mirror' });
    placeMirrorWall(goalie, 2.2, 8.0, 2.2, 12.0);
    field.setStateForTest({ x: 2.9, y: 10, vx: -10, vy: 0 });
    field.step(1 / 30, [], true);
    assert(field.snapshot()!.vx > 7.5, '皇家马球：镜卫在门前立镜壁应能将射门折射弹回');
  } finally {
    resetMirrorWalls();
    field.step(0, [], false);
  }

  // 3. 中场正中重炮被护门盾柱拦回（防一脚直进） + 骑手撞球门柱/护门盾柱/折返桩弹性反弹
  field.reset();
  field.setStateForTest({ x: MAP_WIDTH / 2, y: MAP_HEIGHT / 2, vx: POLO_SPEAR_SHOT_MAX, vy: 0 });
  let straightScored = false;
  for (let i = 0; i < 150; i += 1) {
    if (field.step(1 / 60, [], true)) {
      straightScored = true;
      break;
    }
  }
  const deflected = field.snapshot()!;
  const rightShield = POLO_FIELD_OBSTACLES.find((o) => o.kind === 'shield' && o.side === 'blue')!;
  assert(
    !straightScored && deflected.vx < 0 && deflected.x < rightShield.x,
    `皇家马球：中场沿中轴满速直抽应被护门盾柱拦截弹回（x=${deflected.x.toFixed(2)}, vx=${deflected.vx.toFixed(2)}）`,
  );

  const prevPoloPosts = royalPoloPostsEnabled();
  try {
    setRoyalPoloPostsEnabled(true);
    const post = POLO_GOAL_POSTS[0];
    const rider = createBallBody({
      x: post.x + POLO_POST_RADIUS + 0.7,
      y: post.y,
      vx: -5,
      vy: 0,
      color: 0xe24a4a,
      team: 'red',
    });
    assert(resolveArenaObstacles(rider) && rider.vx > 4.5, '皇家马球：骑手撞球门铁柱应弹性弹开');

    for (const obs of POLO_FIELD_OBSTACLES) {
      const testRider = createBallBody({
        x: obs.x + obs.radius + 0.7,
        y: obs.y,
        vx: -5,
        vy: 0,
        color: 0xe24a4a,
        team: 'red',
      });
      assert(
        resolveArenaObstacles(testRider) && testRider.vx > 4.5,
        `皇家马球：骑手撞${obs.kind === 'shield' ? '护门盾柱' : '折返圆桩'}应弹性弹开`,
      );
    }
  } finally {
    setRoyalPoloPostsEnabled(prevPoloPosts);
  }

  // 4. 会话规则：破门记分、1.3s 庆典后中场重开球、2球赛点、先入3球获胜、平局黄金入球加时
  const red1 = createBallBody({ x: 8, y: 5, color: 0xe24a4a, label: '红1', team: 'red', teamSlot: 1 });
  const blue1 = createBallBody({ x: MAP_WIDTH - 8, y: 15, color: 0x3d7cf0, label: '蓝1', team: 'blue', teamSlot: 1 });
  const match = createMatchSession([red1, blue1], { mode: 'royalPolo', countdownSec: 0 });
  assert(Math.abs(match.snapshot().timeLeft - POLO_PLAY_SEC) < 1e-6, '皇家马球：缺省正赛时长应为 180s');
  assert(match.snapshot().poloBall?.inPlay === true, '皇家马球：开战即刷出战球');

  // 红方攻入右端蓝门第 1 球
  match.poloField().setStateForTest({ x: MAP_WIDTH - 0.5, y: 10, vx: 12, vy: 0 });
  match.tick(0.05, []);
  let snap = match.snapshot();
  assert(snap.redGoals === 1 && snap.blueGoals === 0, '皇家马球：攻入右端蓝门应记红方 +1 球');
  assert(!!snap.poloBurst && snap.poloBall?.inPlay === false, '皇家马球：破门后应进入庆典爆炸暂歇');
  match.tick(POLO_GOAL_RESET_SEC + 0.05, []);
  snap = match.snapshot();
  assert(
    snap.poloBall?.inPlay === true && Math.abs((snap.poloBall?.x ?? 0) - MAP_WIDTH / 2) < 1e-5,
    '皇家马球：庆典结束后战球应回到中圈重新开球',
  );

  // 第 2 球进赛点，第 3 球直接获胜
  match.debugAddScore('red', 1);
  assert(match.snapshot().redGoals === 2 && match.snapshot().matchPoint === true, '皇家马球：2 球应激活赛点警示');
  match.poloField().setStateForTest({ x: MAP_WIDTH - 0.4, y: 10, vx: 11, vy: 0 });
  match.tick(0.05, []);
  snap = match.snapshot();
  assert(
    snap.phase === 'result' && snap.winner === 'red' && snap.finishReason === '先入3球',
    '皇家马球：先攻入 3 球应立即获胜',
  );

  // 平局进加时 → 黄金入球一球定胜负
  const otMatch = createMatchSession([red1, blue1], {
    mode: 'royalPolo',
    countdownSec: 0,
    playSec: 0.4,
    overtimeSec: 0.4,
  });
  otMatch.tick(0.5, []);
  assert(otMatch.snapshot().phase === 'overtime' && !otMatch.snapshot().suddenDeath, '皇家马球：平分到点应进 30s 黄金入球加时');
  otMatch.tick(0.5, []);
  assert(otMatch.snapshot().phase === 'overtime' && otMatch.snapshot().suddenDeath, '皇家马球：加时未进球应进入无限时黄金入球');
  otMatch.poloField().setStateForTest({ x: 0.4, y: 10, vx: -11, vy: 0 });
  otMatch.tick(0.05, []);
  assert(
    otMatch.snapshot().phase === 'result' &&
      otMatch.snapshot().winner === 'blue' &&
      otMatch.snapshot().finishReason === '黄金入球',
    '皇家马球：黄金入球阶段攻入左端红门应判蓝方立即获胜',
  );

  // 5. Bot 追球射门 AI、HUD/结算面板/说明卡/科技奖励与 PoloView 渲染自检
  const botBall = createBallBody({ x: 10, y: 10, color: 0xe24a4a, team: 'red', teamSlot: 1 });
  const bot = createSimpleBot(botBall, { random: () => 0.5 });
  bot.tick(1 / 30, [botBall], 'playing', 0, false, {
    poloBall: { inPlay: true, x: 18, y: 10, vx: 0, vy: 0 },
  });
  assert(botBall.hasAim && botBall.aimX > 0.9, '皇家马球：AI 应主动朝战球后方射门线转向推进');

  assert(helpLines('royalPolo')[4] === HELP_ROYAL_POLO_LINE, '皇家马球：说明卡末条应匹配皇家马球文案');
  assert(
    planMatchTechReward({ mode: 'royalPolo', winner: 'red', playerTeam: 'red' }).amount === TECH_REWARD_WIN &&
      planMatchTechReward({ mode: 'royalPolo', winner: 'blue', playerTeam: 'red' }).amount === TECH_REWARD_LOSE,
    '皇家马球：正式局科技点奖励应按胜 20 / 负 10 发放',
  );

  const host = document.createElement('div');
  const hud = createMatchHud(host);
  const res = createResultPanel(host, () => {});
  hud.sync(otMatch.snapshot(), [red1, blue1], red1.id);
  res.sync(otMatch.snapshot());
  assert(
    host.querySelector('.matchHudBlue .matchHudScoreVal')?.textContent === '1',
    '皇家马球：HUD 应显示进球数',
  );
  assert(
    (host.querySelector('.resultPanelScores')?.textContent ?? '').includes('进球'),
    '皇家马球：结算面板应展示进球分项',
  );

  const view = createPoloView();
  view.syncMode('royalPolo');
  assert(view.under.visible && view.over.visible, '皇家马球：切至皇家马球应显示球门与战球层');
  view.sync(match.poloField().snapshot(), otMatch.snapshot().poloBurst ?? null, 1 / 60);
  view.syncMode('eightKill');
  assert(!view.under.visible && !view.over.visible, '皇家马球：切回其他模式应隐藏球门与战球层');
}
