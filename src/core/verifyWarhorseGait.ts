import { createBallBody, type BallBody } from './ballBody';
import { FLOOR_SPEED, MAP_HEIGHT, POTION_SPEED_CAP, SPEED_CAP } from './constants';
import { stepPhysics } from './physicsStep';
import { arenaPillarsEnabled, setArenaPillarsEnabled } from './wallBounce';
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
  const prevPillars = arenaPillarsEnabled();
  setArenaPillarsEnabled(false);
  try {
    runVerifyWarhorseGait();
  } finally {
    setArenaPillarsEnabled(prevPillars);
  }
}

function runVerifyWarhorseGait(): void {
  const dt = 1 / 60;

  // 1. 保持前进时越跑越快的重骑冲锋（约 2.4s 直道助跑渐进冲满 8 速，前段沉稳蓄步、中段加速更猛）
  const charger = createBallBody({ x: 3.5, y: 3.5, color: 0xe24a4a, team: 'red', facingX: 1, facingY: 0 });
  const ctl = createPlayerControl('hook');
  let spdAt045 = 0;
  let spdAt090 = 0;
  let spdAt160 = 0;
  for (let i = 1; i <= 150; i += 1) {
    stepFrame(ctl, charger, makeSample({ aimX: 1, aimY: 0 }), dt);
    const t = i * dt;
    const spd = Math.hypot(charger.vx, charger.vy);
    if (Math.abs(t - 0.45) < dt * 0.6) {
      spdAt045 = spd;
    }
    if (Math.abs(t - 0.9) < dt * 0.6) {
      spdAt090 = spd;
    }
    if (Math.abs(t - 1.6) < dt * 0.6) {
      spdAt160 = spd;
    }
  }
  const fullSpd = Math.hypot(charger.vx, charger.vy);
  const gainEarly = spdAt045 - FLOOR_SPEED;
  const gainMid = spdAt090 - spdAt045;
  assert(
    spdAt045 > 3.05 && spdAt045 < 3.8 && spdAt090 > 4.15 && spdAt160 > 6.1 && fullSpd >= SPEED_CAP - 0.25,
    `直道持续策马应约 2.5s 渐进冲至极速 8（0.45s=${spdAt045.toFixed(2)}, 0.9s=${spdAt090.toFixed(2)}, 1.6s=${spdAt160.toFixed(2)}, 2.5s=${fullSpd.toFixed(2)}）`,
  );
  assert(
    gainMid > gainEarly * 1.12,
    `跨入奔袭中段提速应比初段起步更猛（初段+${gainEarly.toFixed(2)} vs 中段+${gainMid.toFixed(2)}）`,
  );

  // 松开摇杆（!hasAim 松缰巡航）：不再自动满油门，但也远柔和于旧版冰壶急刹（1.0s 后仍保有 >5.8 中高速余势，同时确实在缓降）
  const beforeCoast = Math.hypot(charger.vx, charger.vy);
  for (let i = 0; i < 60; i += 1) {
    stepFrame(ctl, charger, makeSample({ hasAim: false, steerAim: false }), dt);
  }
  const afterCoast1s = Math.hypot(charger.vx, charger.vy);
  assert(
    afterCoast1s < beforeCoast - 0.9 && afterCoast1s > 5.6,
    `松缰滑行应平缓收速（不自动满速也不像冰壶骤停，1s 后=${afterCoast1s.toFixed(2)}）`,
  );

  // 加速药水期间持续策马可攀升至 10 速档
  const potionCharger = createBallBody({
    x: 3.5,
    y: 16.5,
    vx: 7.5,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    team: 'red',
  });
  potionCharger.potionSpeedRemain = 3;
  for (let i = 0; i < 75; i += 1) {
    stepFrame(ctl, potionCharger, makeSample({ aimX: 1, aimY: 0 }), dt);
  }
  assert(
    Math.hypot(potionCharger.vx, potionCharger.vy) >= POTION_SPEED_CAP - 0.3,
    '加速药水生效时战马持续策马应能攀升至 10 速档',
  );

  // 2. 重骑极速惯性约束：8 速满冲锋下转向角速度沉稳（0.3s 内 25° 转向未完全追上，体现冲锋惯性；15° 小幅修矛线在 0.38s 可平稳对准并保速）
  const heavyFast = createBallBody({
    x: 6,
    y: 3.5,
    vx: 7.9,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    team: 'red',
  });
  const carveAng = (14 * Math.PI) / 180;
  const carveAim = makeSample({ aimX: Math.cos(carveAng), aimY: Math.sin(carveAng) });
  for (let i = 0; i < 23; i += 1) {
    stepFrame(ctl, heavyFast, carveAim, dt);
  }
  const carvedSpd = Math.hypot(heavyFast.vx, heavyFast.vy);
  const carvedErr = Math.abs(Math.atan2(heavyFast.vy, heavyFast.vx) - carveAng);
  assert(
    carvedSpd > 7.5 && carvedErr < 0.06,
    `小幅 14° 修矛线应平稳对准且保持冲锋速（spd=${carvedSpd.toFixed(2)}, err=${carvedErr.toFixed(3)}）`,
  );

  // 中大角度（75°）压弯必须显著损耗冲锋马速，不可满速急拐
  const banker = createBallBody({
    x: 10,
    y: 3.5,
    vx: 8,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    team: 'red',
  });
  const bankAng = (75 * Math.PI) / 180;
  for (let i = 0; i < 36; i += 1) {
    stepFrame(ctl, banker, makeSample({ aimX: Math.cos(bankAng), aimY: Math.sin(bankAng) }), dt);
  }
  assert(
    Math.hypot(banker.vx, banker.vy) < 6.2,
    `满速 75° 大压弯应显著损耗冲锋马速（实测 ${Math.hypot(banker.vx, banker.vy).toFixed(2)}）`,
  );

  // 3. 180° 勒马缓冲掉头：既有真实重骑刹车滑步与约 1.2–1.6s 掉头窗口（不过于灵巧），又比旧版 4.0s 冰壶倒滑干脆真实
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
  for (let i = 1; i <= 108; i += 1) {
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
    if (uTurner.vx > 5.4) {
      assert(uTurner.aimX > -0.45, '高速初勒掉头瞬间马头前导受限，不应瞬间 180° 倒转倒滑');
    }
    if (reversedAtSec < 0 && uTurner.vx < -2.2 && Math.abs(uTurner.vy) < Math.abs(uTurner.vx) * 0.42) {
      reversedAtSec = i * dt;
    }
  }
  const skidDist = maxOvershootX - startX;
  assert(peakReining > 0.65 && minPivotSpeed < 3.2, '180° 掉头应触发勒马犁地减速收步');
  assert(
    skidDist > 1.5 && skidDist < 3.4,
    `重骑高速勒马应有真实犁地缓冲滑步（实测 ${skidDist.toFixed(2)} 格）`,
  );
  assert(
    reversedAtSec >= 1.0 && reversedAtSec <= 1.75,
    `180° 勒马掉头应兼具重骑惯性破绽与战马回旋真实感（实测 ${reversedAtSec.toFixed(2)}s，旧版冰壶 4.0s）`,
  );
  assert(
    uTurner.vx < -3.0 && Math.hypot(uTurner.vx, uTurner.vy) < 5.6,
    `掉头完成后应温和蹬地起跑而非瞬间满速弹射（实测 vx=${uTurner.vx.toFixed(2)}）`,
  );

  // 4. 极浅角（~11°）擦栏轻耗速顺滑导向 + 倒计时栅栏内保持碎步
  const grazer = createBallBody({
    x: 10,
    y: 1.01,
    vx: 7.5,
    vy: -1.4,
    facingX: 1,
    facingY: -0.18,
    color: 0xe24a4a,
    team: 'red',
  });
  ctl.tick(grazer, makeSample({ aimX: 1, aimY: -0.18 }), dt, [grazer]);
  const grazePhys = stepPhysics([grazer], dt);
  assert(
    grazePhys.wallHitIds.includes(grazer.id) && grazer.vx > 5.5 && grazer.vx < 7.2 && Math.abs(grazer.vy) < 0.8 && grazer.y < MAP_HEIGHT * 0.5,
    `战马极浅角擦栏应轻耗速顺栏过渡（vx=${grazer.vx.toFixed(2)}, vy=${grazer.vy.toFixed(2)}）`,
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
