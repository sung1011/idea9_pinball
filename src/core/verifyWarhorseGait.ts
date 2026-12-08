import { createBallBody, type BallBody } from './ballBody';
import { FLOOR_SPEED, MAP_HEIGHT, POTION_SPEED_CAP, SPEED_CAP } from './constants';
import { stepPhysics } from './physicsStep';
import { createPlayerControl } from '../input/playerControl';
import type { ActionSample } from '../input/actionTypes';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`战马步态自检失败：${msg}`);
  }
}

function makeSample(partial: Partial<ActionSample> = {}): ActionSample {
  return {
    aimX: 1,
    aimY: 0,
    hasAim: true,
    steerAim: true,
    skillPress: 0,
    confirmRelease: false,
    cancelAim: false,
    ...partial,
  };
}

function stepFrame(
  ctl: ReturnType<typeof createPlayerControl>,
  ball: BallBody,
  sample: ActionSample,
  dt = 1 / 60,
  stalled = false,
): void {
  ctl.tick(ball, sample, dt, [ball], { stalled });
  const phys = stepPhysics([ball], dt);
  ctl.afterPhysics(ball, dt, [ball], phys.wallHitIds.includes(ball.id));
}

export function verifyWarhorseGait(): void {
  const dt = 1 / 60;

  // 1. 保持前进时越跑越快的战马冲锋（含前慢中猛的步态提速曲线 + 松手沿马头持续奔袭不掉回 2.5）
  const charger = createBallBody({ x: 3.5, y: 3.5, color: 0xe24a4a, team: 'red', facingX: 1, facingY: 0 });
  const ctl = createPlayerControl('hook');
  let spdAt035 = 0;
  let spdAt070 = 0;
  let spdAt120 = 0;
  for (let i = 1; i <= 112; i += 1) {
    stepFrame(ctl, charger, makeSample({ aimX: 1, aimY: 0 }), dt);
    const t = i * dt;
    const spd = Math.hypot(charger.vx, charger.vy);
    if (Math.abs(t - 0.35) < dt * 0.6) {
      spdAt035 = spd;
    }
    if (Math.abs(t - 0.7) < dt * 0.6) {
      spdAt070 = spd;
    }
    if (Math.abs(t - 1.2) < dt * 0.6) {
      spdAt120 = spd;
    }
  }
  const fullSpd = Math.hypot(charger.vx, charger.vy);
  const gainEarly = spdAt035 - FLOOR_SPEED;
  const gainMid = spdAt070 - spdAt035;
  assert(
    spdAt035 > 3.1 && spdAt070 > 4.2 && spdAt120 > 6.1 && fullSpd >= SPEED_CAP - 0.25,
    `持续前进应由碎步渐进冲至极速 8（0.35s=${spdAt035.toFixed(2)}, 0.7s=${spdAt070.toFixed(2)}, 1.2s=${spdAt120.toFixed(2)}, 1.86s=${fullSpd.toFixed(2)}）`,
  );
  assert(
    gainMid > gainEarly * 1.08,
    `跨入奔袭中段提速应比初段起步更猛（初段+${gainEarly.toFixed(2)} vs 中段+${gainMid.toFixed(2)}）`,
  );

  // 松开摇杆直行奔袭：不应像冰壶一样被摩擦拖回 2.5，而应维持铁骑冲锋
  for (let i = 0; i < 48; i += 1) {
    stepFrame(ctl, charger, makeSample({ hasAim: false, steerAim: false }), dt);
  }
  assert(
    Math.hypot(charger.vx, charger.vy) >= SPEED_CAP - 0.15,
    '松手保持直行奔袭时战马应维持极速冲锋，不退化为冰壶减速滑行',
  );

  // 加速药水期间冲锋上限同步扩至 10
  charger.potionSpeedRemain = 3;
  for (let i = 0; i < 45; i += 1) {
    stepFrame(ctl, charger, makeSample({ aimX: 1, aimY: 0 }), dt);
  }
  assert(
    Math.hypot(charger.vx, charger.vy) >= POTION_SPEED_CAP - 0.3,
    '加速药水生效时战马持续冲锋应能攀升至 10 速档',
  );

  // 2. 冲锋小角度微调矛线：精准跟向且不掉冲锋速
  const carver = createBallBody({
    x: 6,
    y: 3.5,
    vx: 7.8,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    team: 'red',
  });
  const carveAng = (18 * Math.PI) / 180;
  const carveAim = makeSample({ aimX: Math.cos(carveAng), aimY: Math.sin(carveAng) });
  for (let i = 0; i < 20; i += 1) {
    stepFrame(ctl, carver, carveAim, dt);
  }
  const carvedSpd = Math.hypot(carver.vx, carver.vy);
  const carvedHeadingErr = Math.abs(Math.atan2(carver.vy, carver.vx) - carveAng);
  assert(
    carvedSpd > 7.5 && carvedHeadingErr < 0.08,
    `小角度微调应迅速对准且保持冲锋极速（spd=${carvedSpd.toFixed(2)}, err=${carvedHeadingErr.toFixed(3)}）`,
  );

  // 3. 180° 勒马收步掉头（带 ±180° 微抖抗摆 + 引颈前导防倒滑 + 急刹短滑距 + 蹬地二次起冲）
  const uTurner = createBallBody({
    x: 22,
    y: 3.5,
    vx: 8,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    team: 'red',
  });
  const startX = uTurner.x;
  let maxOvershootX = startX;
  let minPivotSpeed = 8;
  let peakReining = 0;
  let reversedAtSec = -1;
  for (let i = 1; i <= 78; i += 1) {
    // 模拟玩家在正左 ±180° 临界轻微抖动摇杆，检验旋向锁定不左右摇摆
    const jitterY = i % 2 === 0 ? 0.025 : -0.025;
    const len = Math.hypot(-1, jitterY);
    stepFrame(ctl, uTurner, makeSample({ aimX: -1 / len, aimY: jitterY / len }), dt);
    if (uTurner.x > maxOvershootX) {
      maxOvershootX = uTurner.x;
    }
    const spd = Math.hypot(uTurner.vx, uTurner.vy);
    if (spd < minPivotSpeed) {
      minPivotSpeed = spd;
    }
    if (uTurner.reiningIntensity > peakReining) {
      peakReining = uTurner.reiningIntensity;
    }
    // 高速初勒阶段（仍向右 >5.4 速）：马头应引颈前导而非瞬间 180° 倒转形成冰壶倒滑
    if (uTurner.vx > 5.4) {
      assert(uTurner.aimX > -0.6, '高速初勒掉头瞬间马身不应瞬间 180° 倒转倒滑');
    }
    if (reversedAtSec < 0 && uTurner.vx < -2.2 && Math.abs(uTurner.vy) < Math.abs(uTurner.vx) * 0.42) {
      reversedAtSec = i * dt;
    }
  }
  const postTurnSpd = Math.hypot(uTurner.vx, uTurner.vy);
  assert(peakReining > 0.65 && minPivotSpeed < 3.4, '180° 掉头应触发勒马急刹收步与扬尘强度');
  assert(
    maxOvershootX - startX < 2.1,
    `勒马掉头前冲刹车距离应紧凑（实测 ${(maxOvershootX - startX).toFixed(2)} 格）`,
  );
  assert(
    reversedAtSec > 0 && reversedAtSec < 0.85,
    `180° 勒马掉头应在 0.85s 内干脆完成回马转向（实测 ${reversedAtSec.toFixed(2)}s，旧版需 4.0s）`,
  );
  assert(
    uTurner.vx < -4.4 && postTurnSpd > 4.4,
    `完成掉头后应借后肢蓄弹力迅速蹬地起冲（实测 vx=${uTurner.vx.toFixed(2)}）`,
  );

  // 4. 贴栏小角度掠行顺滑导向 + 倒计时栅栏内保持碎步不猛冲
  const grazer = createBallBody({
    x: 10,
    y: 1.015,
    vx: 7.4,
    vy: -1.8,
    facingX: 1,
    facingY: -0.24,
    color: 0xe24a4a,
    team: 'red',
  });
  ctl.tick(grazer, makeSample({ aimX: 1, aimY: -0.24 }), dt, [grazer]);
  const grazePhys = stepPhysics([grazer], dt);
  assert(
    grazePhys.wallHitIds.includes(grazer.id) && grazer.vx > 6.4 && Math.abs(grazer.vy) < 0.6 && grazer.y < MAP_HEIGHT * 0.5,
    `战马小角度擦碰围栏应顺栏掠行保持冲锋，而非像桌球大角度弹飞（vx=${grazer.vx.toFixed(2)}, vy=${grazer.vy.toFixed(2)}）`,
  );

  const stalledHorse = createBallBody({ x: 3, y: 3.5, color: 0xe24a4a, team: 'red', facingX: 1, facingY: 0 });
  for (let i = 0; i < 40; i += 1) {
    stepFrame(ctl, stalledHorse, makeSample({ aimX: 1, aimY: 0 }), dt, true);
  }
  assert(
    Math.abs(Math.hypot(stalledHorse.vx, stalledHorse.vy) - FLOOR_SPEED) < 0.08,
    '开局倒计时马厩围栏内应保持基础碎步，不提前冲顶栅门',
  );
}
