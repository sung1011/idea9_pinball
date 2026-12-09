import { createBallBody, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import {
  ALTAR_BELL_RADIUS,
  ALTAR_BELL_RAM_ICD,
  ALTAR_BELL_RAM_MIN_SPEED,
  ALTAR_BELL_RAM_SHIFT,
  ALTAR_MAX_X,
  ALTAR_MIN_X,
  ALTAR_PUSH_SPEED_DUO,
  ALTAR_PUSH_SPEED_SOLO,
  ALTAR_RAIL_HALF_SPAN,
  ASSIST_SCORE,
  BALL_RADIUS,
  CONTROL_AFTERGLOW_SEC,
  CONTROL_POINT,
  FLOOR_SPEED,
  KNOCKOUT_SCORE,
  IPHONE_LANDSCAPE_LOGICAL_HEIGHT,
  IPHONE_LANDSCAPE_LOGICAL_WIDTH,
  IPHONE_LANDSCAPE_PHYSICAL_HEIGHT,
  IPHONE_LANDSCAPE_PHYSICAL_WIDTH,
  LEFT_PILLAR,
  MAP_HEIGHT,
  MAP_WIDTH,
  MATCH_COUNTDOWN_SEC,
  MATCH_SCORE_LIMIT,
  MAX_HP,
  OPENING_CHARGE_RAMP_SEC,
  OPENING_CHARGE_SEC,
  OPENING_CHARGE_SPEED,
  OPENING_CHARGE_START_SPEED,
  RESPAWN_SEC,
  RIGHT_PILLAR,
  SPAWN_INVINCIBLE_SEC,
  SPAWN_X_INSET,
  SPEED_CAP,
  STALL_DEPTH,
  WEAK_STEER_RAD_PER_SEC,
} from './constants';
import { createMatchHud } from '../ui/matchHud';
import { applyOpeningCharge, chargeSpeedAt } from './openingCharge';
import { isHeroId } from '../heroes/heroIds';
import {
  countTeamInPoint,
  createMatchRoster,
  createMatchSession,
  findAssistSource,
  inControlPoint,
  midpointHold,
  type MatchConfig,
} from './matchSession';
import { stepPhysics } from './physicsStep';
import { stallContains, stallForBall, stallsForBalls } from './stallFences';

function pointMatch(balls: BallBody[], config: MatchConfig = {}) {
  return createMatchSession(balls, { ...config, mode: 'controlPoint' });
}

function hit(
  victim: ReturnType<typeof createBallBody>,
  source: ReturnType<typeof createBallBody>,
  damage = 20,
): CollisionHit {
  return {
    victimId: victim.id,
    sourceId: source.id,
    victimLabel: victim.label,
    sourceLabel: source.label,
    damage,
    knockback: 0,
    relSpeed: 8,
    threshold: 4,
  };
}

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

/** 一局规则：击破/助攻、回场无敌、领地（3.6 格巡航半径 + 2s 掠阵余温）、加时与下次击破。 */
export function verifyM4(): void {
  assert(IPHONE_LANDSCAPE_LOGICAL_WIDTH === 956 && IPHONE_LANDSCAPE_LOGICAL_HEIGHT === 440, 'M4：应对齐 iPhone 18 Pro Max 横屏逻辑 956×440');
  assert(IPHONE_LANDSCAPE_PHYSICAL_WIDTH === 2868 && IPHONE_LANDSCAPE_PHYSICAL_HEIGHT === 1320, 'M4：应对齐 iPhone 18 Pro Max 横屏物理 2868×1320');
  assert(
    IPHONE_LANDSCAPE_PHYSICAL_WIDTH / IPHONE_LANDSCAPE_PHYSICAL_HEIGHT ===
      IPHONE_LANDSCAPE_LOGICAL_WIDTH / IPHONE_LANDSCAPE_LOGICAL_HEIGHT,
    'M4：物理与逻辑横屏比例应相同',
  );
  assert(MAP_HEIGHT === 20, 'M4：地图高度应为 20');
  assert(MAP_WIDTH === (20 * 956) / 440, 'M4：地图宽度应为 20×956/440');
  assert(BALL_RADIUS === 1, 'M4：玩家半径应为 1');
  assert(CONTROL_POINT.radius === 3.6, 'M4：领地半径应为 3.6（大于最小盘旋半径 3.18）');
  assert(CONTROL_POINT.radius > FLOOR_SPEED / WEAK_STEER_RAD_PER_SEC, 'M4：领地半径须大于保底速最小转弯半径');
  assert(CONTROL_AFTERGLOW_SEC === 2, 'M4：掠阵余温应为 2.0s');
  assert(RESPAWN_SEC === 8, 'M4：复活时间应为 8s');
  assert(
    KNOCKOUT_SCORE === 0 && ASSIST_SCORE === 0,
    'M4：占点拔河模式击破与助攻直接得分为 0，改为制造 8s 多打少推坛窗口',
  );
  assert(
    ALTAR_RAIL_HALF_SPAN === 14.2 &&
      Math.abs(ALTAR_MIN_X - (CONTROL_POINT.x - ALTAR_RAIL_HALF_SPAN)) < 1e-6 &&
      Math.abs(ALTAR_MAX_X - (CONTROL_POINT.x + ALTAR_RAIL_HALF_SPAN)) < 1e-6,
    'M4：拔河圣坛铁轨单侧行程应为 14.2 格',
  );
  assert(
    ALTAR_MIN_X - CONTROL_POINT.radius > STALL_DEPTH + 1.0 &&
      ALTAR_MAX_X + CONTROL_POINT.radius < MAP_WIDTH - STALL_DEPTH - 1.0,
    'M4：圣坛左右终线不得侵入双方底线出生栏',
  );
  assert(
    Math.abs(LEFT_PILLAR.y - CONTROL_POINT.y) > CONTROL_POINT.radius + 1.0 &&
      Math.abs(RIGHT_PILLAR.y - CONTROL_POINT.y) > CONTROL_POINT.radius + 1.0,
    'M4：斜对角木柱须完全让开中轴拔河圣坛铁轨',
  );
  assert(
    Math.abs(CONTROL_POINT.x - MAP_WIDTH / 2) < 1e-9 && CONTROL_POINT.y === MAP_HEIGHT / 2,
    'M4：圣坛初始圆心应在地图中心',
  );
  assert(midpointHold(2, 1) === 'red' && midpointHold(1, 1) === 'none', 'M4：领地须严格多数');
  const roster = createMatchRoster();
  assert(roster.length === 4, 'M4：本机固定 2v2，场上应为 4 球');
  assert(roster[0].y < roster[1].y && roster[2].y < roster[3].y, 'M4：同队应上下两出生');
  assert(Math.abs(roster[0].x - SPAWN_X_INSET) < 1e-9, 'M4：红出生应贴左底线');
  assert(Math.abs(roster[2].x - (MAP_WIDTH - SPAWN_X_INSET)) < 1e-9, 'M4：蓝出生应贴右底线');
  assert(roster[2].x > 20, 'M4：蓝出生应按新宽度居右，不得挤在旧宽 20 左侧');
  for (const ball of roster) {
    const dx = CONTROL_POINT.x - ball.x;
    const dy = CONTROL_POINT.y - ball.y;
    const len = Math.hypot(dx, dy);
    const aligned = (ball.facingX * dx + ball.facingY * dy) / len;
    assert(aligned > 0.99, `M4：${ball.label} facing 应朝领地`);
  }
  assert(roster[0].team === 'red' && roster[0].teamSlot === 1 && roster[0].hero === 'hook', 'M4：未指定时红1 缺省钩刺');
  assert(roster[1].team === 'red' && roster[1].teamSlot === 2 && isHeroId(roster[1].hero), 'M4：红2 应从全池随机');
  assert(roster[2].team === 'blue' && roster[2].teamSlot === 1 && isHeroId(roster[2].hero), 'M4：蓝1 应从全池随机');
  assert(roster[3].team === 'blue' && roster[3].teamSlot === 2 && isHeroId(roster[3].hero), 'M4：蓝2 应从全池随机');
  assert(
    roster[0].label === '红1' && roster[1].label === '红2' && roster[2].label === '蓝1' && roster[3].label === '蓝2',
    'M4：编号标签应为 红1/红2/蓝1/蓝2',
  );

  const scored = createMatchRoster();
  const [scoreRed1, scoreRed2, scoreBlue1, scoreBlue2] = scored;
  const scoredMatch = pointMatch(scored, { countdownSec: 0, playSec: 60 });
  for (const ball of scored) {
    ball.invincibleRemain = 0;
  }
  scoreBlue1.hp = 0;
  scoredMatch.tick(0, [hit(scoreBlue1, scoreRed2, 20), hit(scoreBlue1, scoreRed1, 8)]);
  assert(
    scoredMatch.snapshot().redScore === 0 && scoredMatch.snapshot().redKills === 1,
    'M4：占点拔河击破不直接加分，但计入击杀并制造 8s 多打少',
  );
  assert(scoreRed2.teamSlot === 2 && scoreRed1.teamSlot === 1, 'M4：击破后编号仍为 红1/红2');
  scoreRed1.x = CONTROL_POINT.x + 1.2;
  scoreRed1.y = CONTROL_POINT.y + 0.8;
  scoreRed2.x = CONTROL_POINT.x + 1.4;
  scoreRed2.y = CONTROL_POINT.y - 0.8;
  scoreBlue2.x = 2;
  scoreBlue2.y = 2;
  scoredMatch.tick(1, []);
  const duoSnap = scoredMatch.snapshot();
  assert(
    !!duoSnap.altar &&
      Math.abs(duoSnap.altar.x - (CONTROL_POINT.x + ALTAR_PUSH_SPEED_DUO)) < 0.03 &&
      duoSnap.redScore > 0,
    'M4：红方双人 2v0 入坛应按双人极速（1.08 格/秒）推进圣坛',
  );

  const redA = createBallBody({
    x: 9,
    y: 6,
    color: 0xe24a4a,
    label: '红A',
    team: 'red',
  });
  const redB = createBallBody({
    x: 8,
    y: 6,
    color: 0xc43d3d,
    label: '红B',
    team: 'red',
  });
  const blue = createBallBody({
    x: 11,
    y: 6,
    color: 0x3d7cf0,
    label: '蓝',
    team: 'blue',
  });
  const assistNow = 10;
  const marks = [
    { victimId: blue.id, sourceId: redA.id, at: assistNow - 1.2 },
    { victimId: blue.id, sourceId: redB.id, at: assistNow },
  ];
  const assist = findAssistSource(marks, blue.id, redB.id, 'red', assistNow, [redA, redB, blue]);
  assert(assist?.id === redA.id, 'M4：助攻应取击杀前 3s 内最近队友');
  const expired = findAssistSource(
    [{ victimId: blue.id, sourceId: redA.id, at: assistNow - 3.01 }],
    blue.id,
    redB.id,
    'red',
    assistNow,
    [redA, redB, blue],
  );
  assert(expired === null, 'M4：超过 3s 的碰撞伤不应助攻');

  const duo = [redA, redB, blue];
  for (const ball of duo) {
    ball.invincibleRemain = 0;
  }
  const assistMatch = pointMatch(duo, { countdownSec: 0, playSec: 60 });
  for (const ball of duo) {
    ball.invincibleRemain = 0;
  }
  blue.hp = 0;
  assistMatch.tick(0, [hit(blue, redA, 8), hit(blue, redB, 20)]);
  let snap = assistMatch.snapshot();
  assert(snap.redScore === 0 && snap.redBreakScore === 0, 'M4：拔河占点下击破与助攻不直接产分');
  assert(!blue.inPlay, 'M4：击破后应离场');
  assert(Math.abs((snap.respawns[blue.id] ?? 0) - 8) < 1e-6, 'M4：离场后回场应为 8s');

  assistMatch.tick(5, []);
  assert(!blue.inPlay, 'M4：5s 时不应提前回场，须满 8s');
  assistMatch.tick(RESPAWN_SEC - 5, []);
  snap = assistMatch.snapshot();
  assert(blue.inPlay, 'M4：8s 后应回场');
  assert(blue.hp === blue.maxHp, 'M4：回场应满血');
  assert(Math.abs(blue.invincibleRemain - SPAWN_INVINCIBLE_SEC) < 1e-6, 'M4：回场应 2s 无敌');
  assert(Math.hypot(blue.x - blue.spawnX, blue.y - blue.spawnY) < 1e-6, 'M4：应在己方出生点回场');
  stepPhysics([blue], 1 / 60);
  assert(Math.hypot(blue.vx, blue.vy) + 1e-6 >= FLOOR_SPEED - 0.1, 'M4：回场后应能保底移动');

  const strayRed = createBallBody({ x: 5, y: 6, color: 0xe24a4a, label: '红', team: 'red' });
  const strayBlue = createBallBody({ x: 15, y: 6, color: 0x3d7cf0, label: '蓝', team: 'blue' });
  const stray = pointMatch([strayRed, strayBlue], { countdownSec: 0, playSec: 30 });
  strayRed.invincibleRemain = 0;
  strayBlue.invincibleRemain = 0;
  strayBlue.hp = 0;
  stray.tick(0, []);
  assert(!strayBlue.inPlay, 'M4：0 血无当帧 hit 也应离场进回场');
  assert(Math.abs((stray.snapshot().respawns[strayBlue.id] ?? 0) - RESPAWN_SEC) < 1e-6, 'M4：扫到 0 血后回场仍为 8s');
  stray.tick(RESPAWN_SEC, []);
  assert(strayBlue.inPlay && strayBlue.hp === strayBlue.maxHp, 'M4：8s 后回场应有血');
  assert(strayBlue.invincibleRemain >= SPAWN_INVINCIBLE_SEC - 1e-6, 'M4：回场应 2s 无敌');
  stepPhysics([strayBlue], 1 / 60);
  assert(Math.hypot(strayBlue.vx, strayBlue.vy) + 1e-6 >= FLOOR_SPEED - 0.1, 'M4：回场后应可动');

  const soloRed = createBallBody({ x: 6, y: 6, color: 0xe24a4a, label: '红', team: 'red' });
  const soloBlue = createBallBody({ x: 14, y: 6, color: 0x3d7cf0, label: '蓝', team: 'blue' });
  const solo = pointMatch([soloRed, soloBlue], { countdownSec: 0, playSec: 60 });
  soloRed.invincibleRemain = 0;
  soloBlue.invincibleRemain = 0;
  soloBlue.hp = 0;
  solo.tick(0, [hit(soloBlue, soloRed)]);
  assert(solo.snapshot().redScore === 0 && solo.snapshot().redKills === 1, 'M4：单人击破不加比分仅计击杀');

  const invA = createBallBody({
    x: 10 - BALL_RADIUS * 1.1,
    y: 6,
    color: 0xe24a4a,
    label: '甲',
    team: 'red',
    vx: 8,
    facingX: 1,
  });
  const invB = createBallBody({
    x: 10 + BALL_RADIUS * 1.1,
    y: 6,
    color: 0x3d7cf0,
    label: '乙',
    team: 'blue',
    vx: -8,
    facingX: -1,
  });
  invA.invincibleRemain = 2;
  let invHits = 0;
  for (let i = 0; i < 20; i += 1) {
    invHits += stepPhysics([invA, invB], 1 / 60).hits.length;
  }
  assert(invHits === 0 && invA.hp === MAX_HP && invB.hp === MAX_HP, 'M4：无敌碰撞不应掉血');

  const midRed = createBallBody({
    x: CONTROL_POINT.x + 1.6,
    y: CONTROL_POINT.y,
    color: 0xe24a4a,
    label: '红',
    team: 'red',
  });
  const midBlue = createBallBody({
    x: 2,
    y: 2,
    color: 0x3d7cf0,
    label: '蓝',
    team: 'blue',
  });
  assert(inControlPoint(midRed) && !inControlPoint(midBlue), 'M4：区内判定应按圆心距');
  assert(countTeamInPoint([midRed, midBlue], 'red') === 1, 'M4：活人数应按在场且在圈');
  const midMatch = pointMatch([midRed, midBlue], { countdownSec: 0, playSec: 30 });
  midRed.invincibleRemain = 0;
  midBlue.invincibleRemain = 0;
  midMatch.tick(1, []);
  const afterSoloPush = midMatch.snapshot();
  assert(Math.abs(afterSoloPush.elapsedSec - 1) < 1e-6, 'M4：开战应用时应累加');
  assert(
    !!afterSoloPush.altar &&
      Math.abs(afterSoloPush.altar.x - (CONTROL_POINT.x + ALTAR_PUSH_SPEED_SOLO)) < 0.03,
    'M4：单人占坛应以 0.72 格/秒向右推进移动圣坛',
  );
  assert(afterSoloPush.redScore > 0 && afterSoloPush.redHoldScore === afterSoloPush.redScore, 'M4：推进进度应同步为红方百分比');
  assert(afterSoloPush.redBreakScore === 0, 'M4：推进进度不应记进击破');
  assert(afterSoloPush.midpoint === 'red', 'M4：HUD 领地归属应为红');

  // 蓝骑踏入移动后的新圣坛圆心：1v1 拔河僵持停驻
  const lockedAltarX = afterSoloPush.altar!.x;
  midBlue.x = lockedAltarX - 1.6;
  midBlue.y = CONTROL_POINT.y;
  midMatch.tick(1, []);
  const contestedSnap = midMatch.snapshot();
  assert(
    !!contestedSnap.altar &&
      contestedSnap.altar.contested &&
      Math.abs(contestedSnap.altar.x - lockedAltarX) < 1e-5,
    'M4：1v1 同在移动圣坛内应触发僵持停驻，圣坛不移动',
  );

  // 红骑被逼出圈、蓝骑独留坛内：立即吹灭红余温并将圣坛反向推回左半场
  midRed.x = 2;
  midRed.y = 18;
  midMatch.tick(2.2, []);
  const reversedSnap = midMatch.snapshot();
  assert(
    !!reversedSnap.altar &&
      reversedSnap.altar.x < CONTROL_POINT.x &&
      reversedSnap.blueScore > 0 &&
      reversedSnap.redScore === 0,
    'M4：蓝骑夺坛反推越过中线后，红方进度归零并转为蓝方推进进度',
  );

  // 掠阵余温（2.0s）：红穿掠出圈后无敌方在圈时仍保持 2.0s 推车余温；敌方实际入圈立即吹灭余温
  const glowRed = createBallBody({
    x: CONTROL_POINT.x + 1.6,
    y: CONTROL_POINT.y,
    color: 0xe24a4a,
    label: '红掠',
    team: 'red',
  });
  const glowBlue = createBallBody({
    x: 2,
    y: 2,
    color: 0x3d7cf0,
    label: '蓝远',
    team: 'blue',
  });
  const glowMatch = pointMatch([glowRed, glowBlue], { countdownSec: 0, playSec: 40 });
  glowRed.invincibleRemain = 0;
  glowBlue.invincibleRemain = 0;
  glowMatch.tick(1, []);
  const x1 = glowMatch.snapshot().altar!.x;
  assert(x1 > CONTROL_POINT.x + 0.65, 'M4：穿圈第 1 秒正常推进圣坛');
  assert(glowMatch.snapshot().midpointAfterglow === false, 'M4：人在圈内不属于纯余温态');
  glowRed.x = 3;
  glowRed.y = 3;
  glowMatch.tick(1, []);
  const x2 = glowMatch.snapshot().altar!.x;
  assert(
    x2 > x1 + 0.65 &&
      glowMatch.snapshot().midpoint === 'red' &&
      glowMatch.snapshot().midpointAfterglow === true,
    'M4：出圈第 1 秒应靠掠阵余温继续推坛并标余温态',
  );
  glowMatch.tick(1, []);
  const x3 = glowMatch.snapshot().altar!.x;
  assert(x3 > x2 + 0.65, 'M4：出圈满 2.0s 应吃满全部余温推进行程');
  glowMatch.tick(1, []);
  const x4 = glowMatch.snapshot().altar!.x;
  assert(
    Math.abs(x4 - x3) < 1e-5 &&
      glowMatch.snapshot().midpoint === 'none' &&
      glowMatch.snapshot().midpointAfterglow === false,
    'M4：超过 2.0s 余温消散后圣坛应停止空推',
  );
  // 再次掠入当前圣坛位置后出圈，敌方踏入当前移动圣坛：立即吹灭红方圈外余温并反向推车
  glowRed.x = x4 + 1.6;
  glowRed.y = CONTROL_POINT.y;
  glowMatch.tick(0.2, []);
  const xWarm = glowMatch.snapshot().altar!.x;
  glowRed.x = 3;
  glowRed.y = 3;
  glowBlue.x = xWarm - 1.6;
  glowBlue.y = CONTROL_POINT.y;
  glowMatch.tick(1, []);
  assert(
    glowMatch.snapshot().midpoint === 'blue' &&
      glowMatch.snapshot().altar!.x < xWarm - 0.65,
    'M4：敌方踏入移动圣坛新位置应立刻吹灭圈外余温并反向推回',
  );

  // 中央实体「撞钟铜柱」物理反弹 + 0.25s 折线撞窗 + 撞钟寸进爆发推进 + ICD 防连刷
  const ramRed = createBallBody({
    x: CONTROL_POINT.x - (BALL_RADIUS + ALTAR_BELL_RADIUS) - 0.04,
    y: CONTROL_POINT.y,
    vx: ALTAR_BELL_RAM_MIN_SPEED + 1.4,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    label: '红撞钟',
    team: 'red',
  });
  const farFoe = createBallBody({
    x: MAP_WIDTH - 2.5,
    y: 2.5,
    color: 0x3d7cf0,
    label: '蓝远',
    team: 'blue',
  });
  const bellMatch = pointMatch([ramRed, farFoe], { countdownSec: 0, playSec: 60 });
  ramRed.invincibleRemain = 0;
  farFoe.invincibleRemain = 0;
  ramRed.x = CONTROL_POINT.x - (BALL_RADIUS + ALTAR_BELL_RADIUS) - 0.04;
  ramRed.y = CONTROL_POINT.y;
  ramRed.vx = ALTAR_BELL_RAM_MIN_SPEED + 1.4;
  ramRed.vy = 0;
  const bellBefore = bellMatch.snapshot().altar!;
  const bellStep = stepPhysics([ramRed, farFoe], 1 / 60, {
    altarBell: { x: bellBefore.x, y: bellBefore.y, radius: bellBefore.bellRadius },
  });
  assert(
    bellStep.bellRamIds.includes(ramRed.id) && ramRed.vx < 0 && ramRed.activeRamRemain > 0.2,
    'M4：高速撞击圣坛中央铜钟柱应真实物理反弹、开启 0.25s 主动撞窗并记录撞钟骑手',
  );
  bellMatch.tick(1 / 60, bellStep.hits, bellStep.bellRamIds);
  const bellAfter = bellMatch.snapshot();
  assert(
    !!bellAfter.altar &&
      bellAfter.altar.x >= CONTROL_POINT.x + ALTAR_BELL_RAM_SHIFT - 0.02 &&
      bellAfter.altar.bellPulseRemain > 0 &&
      bellAfter.redScore >= 8,
    'M4：撞钟寸进应令圣坛瞬间前窜约 8% 行程并激发音波金环',
  );
  const xAfterFirstBell = bellAfter.altar!.x;
  bellMatch.tick(0.05, [], [ramRed.id]);
  assert(
    bellMatch.snapshot().altar!.x - xAfterFirstBell < ALTAR_PUSH_SPEED_SOLO * 0.05 + 0.05 &&
      ALTAR_BELL_RAM_ICD >= 1.5,
    'M4：撞钟寸进冷却期内不应重复触发瞬移寸进',
  );

  // 顶栏拔河进度条 HUD 联动校验
  const hudHost = document.createElement('div');
  const hud = createMatchHud(hudHost);
  hud.sync(bellAfter, [ramRed, farFoe], ramRed.id);
  const tugBar = hudHost.querySelector<HTMLElement>('.matchHudTugBar');
  const tugTag = hudHost.querySelector<HTMLElement>('.matchHudTugTag');
  assert(
    !!tugBar &&
      tugBar.classList.contains('isOn') &&
      tugBar.dataset.push === 'red' &&
      (tugTag?.textContent ?? '').includes('红推'),
    'M4：占点模式下顶栏应激活拔河铁轨进度条并指示推进方',
  );

  const deadRed = createBallBody({
    x: CONTROL_POINT.x + 1.6,
    y: CONTROL_POINT.y,
    color: 0xe24a4a,
    label: '红',
    team: 'red',
  });
  const liveBlue = createBallBody({
    x: CONTROL_POINT.x - 1.6,
    y: CONTROL_POINT.y,
    color: 0x3d7cf0,
    label: '蓝',
    team: 'blue',
  });
  const sameFrame = pointMatch([deadRed, liveBlue], { countdownSec: 0, playSec: 10 });
  deadRed.invincibleRemain = 0;
  liveBlue.invincibleRemain = 0;
  deadRed.hp = 0;
  sameFrame.tick(1, [hit(deadRed, liveBlue)]);
  const sameSnap = sameFrame.snapshot();
  assert(!deadRed.inPlay, 'M4：当帧击破应离场');
  assert(
    sameSnap.blueScore > 0 && sameSnap.blueBreakScore === 0 && sameSnap.blueHoldScore === sameSnap.blueScore,
    'M4：离场当帧不占圣坛人数，蓝方应立刻单人推坛前进',
  );

  const limitRed = createBallBody({ x: 4, y: 6, color: 0xe24a4a, label: '红', team: 'red' });
  const limitBlue = createBallBody({ x: 16, y: 6, color: 0x3d7cf0, label: '蓝', team: 'blue' });
  const limit = pointMatch([limitRed, limitBlue], { countdownSec: 0, playSec: 240 });
  limit.debugAddScore('red', MATCH_SCORE_LIMIT);
  const limitSnap = limit.snapshot();
  assert(limitSnap.phase === 'result' && limitSnap.winner === 'red', 'M4：圣坛推满 100% 应立即结束');
  assert(limitSnap.finishReason === '圣坛推抵终线', 'M4：推满终线结算原因应为圣坛推抵终线');

  const timeRed = createBallBody({ x: 4, y: 6, color: 0xe24a4a, label: '红', team: 'red' });
  const timeBlue = createBallBody({ x: 16, y: 6, color: 0x3d7cf0, label: '蓝', team: 'blue' });
  const timed = pointMatch([timeRed, timeBlue], { countdownSec: 0, playSec: 1.2 });
  timed.debugAddScore('blue', 6);
  timed.tick(1.3, []);
  assert(timed.snapshot().phase === 'result' && timed.snapshot().winner === 'blue', 'M4：到点应按圣坛推进距离占优判胜');

  const otRed = createBallBody({
    x: 4,
    y: 6,
    color: 0xe24a4a,
    label: '红',
    team: 'red',
  });
  const otBlue = createBallBody({
    x: 16,
    y: 2,
    color: 0x3d7cf0,
    label: '蓝',
    team: 'blue',
  });
  const ot = pointMatch([otRed, otBlue], { countdownSec: 0, playSec: 0.6, overtimeSec: 0.95 });
  otRed.invincibleRemain = 0;
  otBlue.invincibleRemain = 0;
  ot.tick(0.7, []);
  assert(ot.snapshot().phase === 'overtime', 'M4：到点圣坛居中 0:0 应进 30s 加时');
  otBlue.hp = 0;
  ot.tick(0, [hit(otBlue, otRed)]);
  assert(ot.snapshot().redScore === 0 && !otBlue.inPlay, 'M4：加时击破仍离场 8s 但不直接加分');
  otRed.x = CONTROL_POINT.x + 1.6;
  otRed.y = CONTROL_POINT.y;
  ot.tick(1, []);
  assert(ot.snapshot().redScore > 0 && ot.snapshot().redBreakScore === 0, 'M4：加时入坛推进产生推进进度');
  assert(ot.snapshot().phase === 'result' && ot.snapshot().winner === 'red', 'M4：加时结束按推进占优方获胜');

  const sdRed = createBallBody({ x: 6, y: 6, color: 0xe24a4a, label: '红', team: 'red' });
  const sdBlue = createBallBody({ x: 14, y: 6, color: 0x3d7cf0, label: '蓝', team: 'blue' });
  const sudden = pointMatch([sdRed, sdBlue], {
    countdownSec: 0,
    playSec: 0.4,
    overtimeSec: 0.4,
  });
  sdRed.invincibleRemain = 0;
  sdBlue.invincibleRemain = 0;
  sudden.tick(0.5, []);
  sudden.tick(0.5, []);
  assert(sudden.snapshot().phase === 'overtime' && sudden.snapshot().suddenDeath, 'M4：加时再平应进下次击破');
  sdBlue.hp = 0;
  sudden.tick(0, [hit(sdBlue, sdRed)]);
  assert(sudden.snapshot().phase === 'result' && sudden.snapshot().winner === 'red', 'M4：再平后下次击破方胜');

  const cdRed = createBallBody({ x: 4, y: 6, color: 0xe24a4a, label: '红', team: 'red' });
  const cdBlue = createBallBody({ x: 16, y: 6, color: 0x3d7cf0, label: '蓝', team: 'blue' });
  const counted = pointMatch([cdRed, cdBlue], { countdownSec: 0.5, playSec: 10 });
  assert(counted.snapshot().phase === 'countdown', 'M4：开局应为 Countdown');
  assert(counted.snapshot().stallsOn && counted.snapshot().skillsLocked, 'M4：Stall 倒计时应锁栏并禁技能');
  counted.tick(0.6, []);
  assert(counted.snapshot().phase === 'playing', 'M4：倒计时后应为 Playing');
  assert(cdRed.invincibleRemain > 0, 'M4：开局应无敌');
  assert(counted.snapshot().openingChargeRemain > 0, 'M4：倒计时后应进入冲锋');
  assert(!counted.snapshot().stallsOn, 'M4：冲锋时围栏应消失');

  const preRed = createBallBody({ x: 4, y: 6, color: 0xe24a4a, label: '红', team: 'red' });
  const preBlue = createBallBody({ x: 16, y: 6, color: 0x3d7cf0, label: '蓝', team: 'blue' });
  const pre = pointMatch([preRed, preBlue], { countdownSec: 2, playSec: 10 });
  preBlue.hp = 0;
  pre.tick(0, [hit(preBlue, preRed)]);
  assert(preBlue.inPlay && preBlue.hp === preBlue.maxHp, 'M4：Countdown 内击破不离场');
  assert(pre.snapshot().redScore === 0, 'M4：Countdown 内不计击破分');

  assert(MATCH_COUNTDOWN_SEC === 5 && OPENING_CHARGE_SEC === 1, 'M4：Stall 应为 5s、冲锋 1s');
  assert(OPENING_CHARGE_SPEED === 7.5 && SPEED_CAP === 8, 'M4：冲锋峰值应为 7.5，上限仍 8');
  assert(OPENING_CHARGE_RAMP_SEC === 0.2, 'M4：冲锋前段拉升应为 0.2s');
  assert(Math.abs(chargeSpeedAt(OPENING_CHARGE_SEC) - OPENING_CHARGE_START_SPEED) < 1e-6, 'M4：栏开瞬间应为起步速');
  assert(Math.abs(chargeSpeedAt(OPENING_CHARGE_SEC - OPENING_CHARGE_RAMP_SEC) - OPENING_CHARGE_SPEED) < 1e-6, 'M4：0.2s 后应到峰值');

  const ritualRoster = createMatchRoster();
  const ritualRed = ritualRoster[0];
  const ritualAlly = ritualRoster[1];
  const ritualBlue = ritualRoster.find((ball) => ball.team === 'blue');
  if (!ritualBlue) {
    throw new Error('M4：2v2 roster 应有蓝方');
  }
  const ritual = pointMatch(ritualRoster);
  const ritualSnap = ritual.snapshot();
  assert(ritualSnap.phase === 'countdown' && ritualSnap.stallsOn, 'M4：默认开局应在 Stall');
  assert(
    ritualRed.spawnX < STALL_DEPTH && ritualBlue.spawnX > MAP_WIDTH - STALL_DEPTH,
    'M4：出生应在各队半场底线',
  );
  const ritualStalls = stallsForBalls(ritualRoster);
  const redFence = stallForBall(ritualRed, ritualStalls);
  const blueFence = stallForBall(ritualBlue, ritualStalls);
  if (!redFence || !stallContains(redFence, ritualRed.x, ritualRed.y)) {
    throw new Error('M4：红应困在左底围栏');
  }
  if (!stallContains(redFence, ritualAlly.x, ritualAlly.y)) {
    throw new Error('M4：红2 也应困在左底围栏');
  }
  if (!blueFence || !stallContains(blueFence, ritualBlue.x, ritualBlue.y)) {
    throw new Error('M4：蓝应困在右底围栏');
  }
  assert(redFence.openToward === 1 && redFence.maxX <= STALL_DEPTH + 1e-6, 'M4：红栏应贴左底且开口朝右');
  assert(
    blueFence.openToward === -1 && blueFence.minX >= MAP_WIDTH - STALL_DEPTH - 1e-6,
    'M4：蓝栏应贴右底且开口朝左',
  );
  ritualRed.vx = -10;
  ritualRed.vy = 0;
  for (let i = 0; i < 24; i += 1) {
    stepPhysics(ritualRoster, 1 / 60, { stalls: ritualSnap.stalls });
  }
  assert(ritualRed.x >= redFence.minX + ritualRed.radius - 0.02, 'M4：栏内不可出');

  assert(ritual.skipOpening(), 'M4：应能跳过 Stall');
  const skipped = ritual.snapshot();
  assert(skipped.phase === 'playing' && !skipped.stallsOn, 'M4：跳过后应进 Playing 并清栏');
  assert(Math.abs(skipped.openingChargeRemain - OPENING_CHARGE_SEC) < 1e-6, 'M4：跳过后应进入 1s 冲锋');
  assert(Math.abs(ritualRed.invincibleRemain - OPENING_CHARGE_SEC) < 1e-6, 'M4：冲锋无敌应为 1s 而非叠成 4s');
  assert(
    skipped.events.every((event) => event.text !== '冲锋'),
    'M4：进入冲锋不应出说明 toast',
  );
  assert(Math.abs(Math.hypot(ritualRed.vx, ritualRed.vy) - OPENING_CHARGE_START_SPEED) < 0.08, 'M4：栏开瞬间应为起步速');
  assert(Math.abs(Math.hypot(ritualAlly.vx, ritualAlly.vy) - OPENING_CHARGE_START_SPEED) < 0.08, 'M4：红2 栏开也应起步');
  applyOpeningCharge(ritualRed, 0, OPENING_CHARGE_SEC - OPENING_CHARGE_RAMP_SEC);
  assert(Math.abs(Math.hypot(ritualRed.vx, ritualRed.vy) - OPENING_CHARGE_SPEED) < 0.08, 'M4：0.2s 后应拉到峰值 7.5');
  assert(Math.hypot(ritualRed.vx, ritualRed.vy) <= SPEED_CAP + 1e-6, 'M4：冲锋不得超过上限 8');

  for (let i = 0; i < 70; i += 1) {
    stepPhysics(ritualRoster, 1 / 60);
    ritual.tick(1 / 60, []);
  }
  assert(ritual.snapshot().openingChargeRemain === 0, 'M4：冲锋 1s 后应结束');
  assert(ritualRed.invincibleRemain < 0.08, 'M4：冲锋结束不应再叠一段开局无敌');
  assert(!ritual.snapshot().skillsLocked, 'M4：冲锋结束后技能应可用');
}
