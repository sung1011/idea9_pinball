import { floorSpeedOf, resetWarhorseGait, speedCapOf, type BallBody } from './ballBody';
import { REST_SPEED, STRONG_STEER_RAD_PER_SEC } from './constants';

const EPS = 1e-8;
const DEG = Math.PI / 180;

/** 战马步态与转向调参：告别冰壶匀速滑行，还原「碎步蓄力 → 越跑越快的铁骑冲锋」与「压弯/勒马收步掉头 → 蹬地再冲」 */
export const WARHORSE_GAIT = {
  /** 主动骑乘驱动租约（秒）：每帧刷新，供物理步区分在骑战马与纯公式测试球 */
  driveLeaseSec: 0.08,
  /** 保持冲锋推进的前方锥角（32°）：在此角内微调矛线可不断档持续加速至极速 */
  chargeConeRad: 32 * DEG,
  /** 压弯转向与勒马急掉头的分界角（102°）：超过此角进入「勒马犁地急刹 + 后肢收步急旋」 */
  uTurnThresholdRad: 102 * DEG,
  /** 掉头锁向角（115°）与解锁角（66°）：防止 ±180° 摇杆/鼠标微颤导致马头左右摆动 */
  commitEnterRad: 115 * DEG,
  commitDeadbandRad: 146 * DEG,
  commitExitRad: 66 * DEG,
  /** 起步初段加速度（格/秒²）与中段奔袭峰值加成：形成前段沉稳蓄步、中后段越冲越猛的战马提速曲线 */
  accelBase: 2.15,
  accelMidSurge: 2.35,
  /** 勒马掉头回正后的后肢蹬地爆发加速度加成（格/秒²） */
  haunchLaunchAccel: 5.4,
  /** 勒马急收减速度区间（格/秒²）：高速拉缰掉头时四蹄犁地迅速收住前冲惯性 */
  brakeDecelMin: 12.2,
  brakeDecelMax: 17.4,
  /** 冲锋微调角速度（度/秒）：低速灵巧、极速沉稳有分量 */
  chargeTurnLowDeg: 106,
  chargeTurnHighDeg: 74,
  /** 压弯角速度（度/秒）：随马速下降自动收紧转弯半径 */
  bankTurnLowDeg: 168,
  bankTurnHighDeg: 96,
  /** 勒马收步后肢回旋角速度（度/秒）：高速初勒 118°/s，收步至慢速后达 238°/s（约 0.7s 完成 180° 回马掉头） */
  uTurnHighSpeedDeg: 118,
  uTurnCollectedDeg: 238,
  /** 马颈与骑枪相对马蹄航向的最大前导角：满速冲锋 68°、收步慢速 108°，彻底消除马身倒滑冰壶感 */
  neckLeadHighSpeedDeg: 68,
  neckLeadCollectedDeg: 108,
} as const;

export type WarhorseGaitInput = {
  dt: number;
  hasAim: boolean;
  aimX: number;
  aimY: number;
  /** 开局倒计时马厩围栏内：只原地碎步转向，不对栅门蓄满冲锋速 */
  stalled?: boolean;
  /** 正在瞄准/前摇技能时：保留 360° 原始技能指针朝向 */
  lockRawAim?: boolean;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function clamp01(v: number): number {
  return clamp(v, 0, 1);
}

export function wrapAngleRad(rad: number): number {
  let a = rad;
  while (a > Math.PI) {
    a -= Math.PI * 2;
  }
  while (a < -Math.PI) {
    a += Math.PI * 2;
  }
  return a;
}

/**
 * 推进单帧战马运动学（玩家与 AI 骑手共用）：
 * 1. 持续前进（含松开摇杆沿当前马头奔袭、或小角度微调矛线）时，速度按三段步态越跑越快直至极速冲锋；
 * 2. 中角度压弯时侧蹄抓地自然微收速、收紧转弯半径，消除冰壶式大圈侧漂；
 * 3. 大角度拉缰掉头（>102°）时自动「勒马急刹扬尘 → 后肢收步急旋 → 蹬地二次起冲」，且马头引颈前导绝不倒滑。
 */
export function stepWarhorseGait(ball: BallBody, input: WarhorseGaitInput): void {
  const dt = Number.isFinite(input.dt) ? Math.max(0, input.dt) : 0;
  if (!ball.inPlay || dt <= 0) {
    return;
  }
  if (ball.stunRemain > 0 || ball.pinRemain > 0) {
    resetWarhorseGait(ball);
    return;
  }

  const floor = floorSpeedOf(ball);
  const cap = speedCapOf(ball);
  const speedSpan = Math.max(0.1, cap - floor);

  // 确保起步具备基础碎步速度与有效朝向
  let speed = Math.hypot(ball.vx, ball.vy);
  let velAng: number;
  if (speed < EPS) {
    const fx = input.hasAim && Math.hypot(input.aimX, input.aimY) >= EPS ? input.aimX : ball.facingX;
    const fy = input.hasAim && Math.hypot(input.aimX, input.aimY) >= EPS ? input.aimY : ball.facingY;
    velAng = Math.hypot(fx, fy) >= EPS ? Math.atan2(fy, fx) : 0;
    speed = floor;
  } else {
    velAng = Math.atan2(ball.vy, ball.vx);
    if (speed < floor) {
      speed = floor;
    }
  }

  const aimLen = input.hasAim ? Math.hypot(input.aimX, input.aimY) : 0;
  const validAim = input.hasAim && aimLen >= EPS;
  const rawTargetAng = validAim ? Math.atan2(input.aimY, input.aimX) : velAng;
  const rawDelta = validAim ? wrapAngleRad(rawTargetAng - velAng) : 0;
  const absDelta = Math.abs(rawDelta);

  // 掉头旋向锁定：避免 ±180° 临界微抖导致掉头中途左右反复拧头
  let turnSign: -1 | 1 = rawDelta >= 0 ? 1 : -1;
  if (!validAim || absDelta < WARHORSE_GAIT.commitExitRad) {
    ball.turnCommitSign = 0;
  } else if (absDelta > WARHORSE_GAIT.commitEnterRad) {
    if (ball.turnCommitSign === 0) {
      ball.turnCommitSign = rawDelta >= 0 ? 1 : -1;
    } else if (absDelta <= WARHORSE_GAIT.commitDeadbandRad) {
      ball.turnCommitSign = rawDelta >= 0 ? 1 : -1;
    }
    turnSign = ball.turnCommitSign;
  } else if (ball.turnCommitSign !== 0) {
    turnSign = ball.turnCommitSign;
  }

  // 倒计时栅栏内：保持碎步灵活转向，不对闸门猛冲
  if (input.stalled) {
    ball.horseDriveRemain = 0;
    ball.gallopCharge = 0;
    ball.reiningIntensity = 0;
    ball.haunchSpring = 0;
    const stallStep = Math.min(absDelta, 165 * DEG * dt);
    const nextAng = validAim ? velAng + turnSign * stallStep : velAng;
    ball.vx = Math.cos(nextAng) * floor;
    ball.vy = Math.sin(nextAng) * floor;
    ball.facingX = Math.cos(nextAng);
    ball.facingY = Math.sin(nextAng);
    if (validAim) {
      ball.aimX = input.aimX / aimLen;
      ball.aimY = input.aimY / aimLen;
      ball.hasAim = true;
    } else {
      ball.hasAim = false;
    }
    return;
  }

  ball.horseDriveRemain = WARHORSE_GAIT.driveLeaseSec;
  const u = clamp01((speed - floor) / speedSpan);
  const fineTuneOn = ball.fineTuneRemain > 0;
  let nextSpeed = speed;
  let maxTurnStep = 0;

  // 若正处于勒马掉头的后肢收步蓄弹态（haunchSpring > 0.28）且尚未回正到冲锋锥角，延续收步快旋直至对准新航向
  const completingPivot = validAim && ball.haunchSpring > 0.28 && absDelta > WARHORSE_GAIT.chargeConeRad;

  if (!validAim || absDelta <= WARHORSE_GAIT.chargeConeRad) {
    // 【阶段一：持续奔袭渐进冲锋】小步蓄力 → 疾驰提速 → 极速铁骑冲锋
    const baseTurnRad =
      (WARHORSE_GAIT.chargeTurnLowDeg + (WARHORSE_GAIT.chargeTurnHighDeg - WARHORSE_GAIT.chargeTurnLowDeg) * u) * DEG;
    const turnRate = fineTuneOn ? Math.max(baseTurnRad, STRONG_STEER_RAD_PER_SEC) : baseTurnRad;
    maxTurnStep = validAim ? Math.min(absDelta, turnRate * dt) : 0;

    if (speed < cap) {
      // 凸型战马步态曲线：初段踏步沉稳（~2.15），跨入奔袭后中段猛烈提速（峰值 ~4.5），一路顶上满速冲锋
      const strideCurve = WARHORSE_GAIT.accelBase + WARHORSE_GAIT.accelMidSurge * Math.sin(Math.PI * Math.pow(u, 0.82));
      const springBoost = ball.haunchSpring > 0 ? ball.haunchSpring * WARHORSE_GAIT.haunchLaunchAccel : 0;
      const alignKeep = validAim ? Math.max(0.84, Math.cos(absDelta)) : 1;
      nextSpeed = Math.min(cap, speed + (strideCurve + springBoost) * alignKeep * dt);
    }
    ball.haunchSpring = Math.max(0, ball.haunchSpring - dt * 2.5);
    ball.reiningIntensity = Math.max(0, ball.reiningIntensity - dt * 6.5);
  } else if (absDelta <= WARHORSE_GAIT.uTurnThresholdRad && !completingPivot) {
    // 【阶段二：策马压弯】侧蹄抓地收紧转弯半径，自然微收速而不像冰壶横向漂移
    const severity =
      (absDelta - WARHORSE_GAIT.chargeConeRad) / (WARHORSE_GAIT.uTurnThresholdRad - WARHORSE_GAIT.chargeConeRad);
    const bankDeg =
      (WARHORSE_GAIT.bankTurnLowDeg + (WARHORSE_GAIT.bankTurnHighDeg - WARHORSE_GAIT.bankTurnLowDeg) * u) *
      (0.88 + 0.22 * severity);
    const turnRate = bankDeg * DEG * (fineTuneOn ? 1.25 : 1);
    maxTurnStep = Math.min(absDelta, turnRate * dt);

    const cornerTarget = cap - speedSpan * (0.18 + 0.36 * severity);
    if (speed <= cap + 0.05) {
      if (speed > cornerTarget) {
        const scrub = (2.5 + 3.9 * severity) * dt;
        nextSpeed = Math.max(cornerTarget, speed - scrub);
        ball.reiningIntensity = clamp01(Math.max(ball.reiningIntensity - dt * 2.5, 0.38 * severity));
      } else {
        const climb = 1.75 * (1 - 0.45 * severity) * dt;
        nextSpeed = Math.min(cornerTarget, speed + climb);
        ball.reiningIntensity = Math.max(0, ball.reiningIntensity - dt * 5.0);
      }
    }
    ball.haunchSpring = Math.min(0.62, ball.haunchSpring + severity * 0.95 * dt);
  } else {
    // 【阶段三：勒马收步掉头】四蹄犁地急刹收住旧惯性 → 后肢灵巧高速回旋 → 蓄满蹬地起冲弹力
    const uTurnT = clamp01(
      (absDelta - WARHORSE_GAIT.uTurnThresholdRad) / Math.max(0.1, Math.PI - WARHORSE_GAIT.uTurnThresholdRad),
    );
    const skipBrakeForWallRebound = ball.wallReboundReady && fineTuneOn;
    if (!skipBrakeForWallRebound && speed > floor && speed <= cap + 0.5) {
      const decel =
        WARHORSE_GAIT.brakeDecelMin + (WARHORSE_GAIT.brakeDecelMax - WARHORSE_GAIT.brakeDecelMin) * uTurnT;
      nextSpeed = Math.max(floor, speed - decel * dt);
      ball.reiningIntensity = clamp01(ball.reiningIntensity + dt * 9.5);
      ball.haunchSpring = clamp01(ball.haunchSpring + dt * 3.2);
    } else {
      ball.reiningIntensity = clamp01(Math.max(ball.reiningIntensity, 0.55));
      ball.haunchSpring = clamp01(ball.haunchSpring + dt * 2.2);
    }

    const uNext = clamp01((nextSpeed - floor) / speedSpan);
    const pivotDeg =
      WARHORSE_GAIT.uTurnHighSpeedDeg +
      (WARHORSE_GAIT.uTurnCollectedDeg - WARHORSE_GAIT.uTurnHighSpeedDeg) * (1 - uNext);
    const turnRate = pivotDeg * DEG * (fineTuneOn ? 1.22 : 1);
    maxTurnStep = Math.min(absDelta, turnRate * dt);
  }

  const nextVelAng = validAim ? wrapAngleRad(velAng + turnSign * maxTurnStep) : velAng;
  const cosV = Math.cos(nextVelAng);
  const sinV = Math.sin(nextVelAng);
  ball.vx = cosV * nextSpeed;
  ball.vy = sinV * nextSpeed;
  ball.facingX = cosV;
  ball.facingY = sinV;
  ball.gallopCharge = clamp01((nextSpeed - floor) / speedSpan);

  // 骑手与马尾压弯离心倾侧（平滑阻尼）
  const rawLean = validAim
    ? clamp((turnSign * Math.min(absDelta, 1.35)) / 1.05, -1, 1) * (0.35 + 0.65 * ball.gallopCharge)
    : 0;
  const leanK = 1 - Math.exp(-dt * 12);
  ball.turnLean += (rawLean - ball.turnLean) * leanK;
  if (Math.abs(ball.turnLean) < 1e-3) {
    ball.turnLean = 0;
  }

  // 马头与骑枪引颈前导：正前方宽扇区零延迟精准指哪刺哪；180° 急掉头初段限制马身瞬间倒转，杜绝倒滑冰壶感
  if (!validAim) {
    ball.hasAim = false;
    return;
  }
  if (input.lockRawAim || nextSpeed <= REST_SPEED + 1e-4) {
    ball.aimX = input.aimX / aimLen;
    ball.aimY = input.aimY / aimLen;
    ball.hasAim = true;
    return;
  }
  const remDelta = wrapAngleRad(rawTargetAng - nextVelAng);
  const maxNeckLead =
    (WARHORSE_GAIT.neckLeadHighSpeedDeg +
      (WARHORSE_GAIT.neckLeadCollectedDeg - WARHORSE_GAIT.neckLeadHighSpeedDeg) * (1 - ball.gallopCharge)) *
    DEG;
  if (Math.abs(remDelta) <= maxNeckLead) {
    ball.aimX = input.aimX / aimLen;
    ball.aimY = input.aimY / aimLen;
  } else {
    const leadSign = ball.turnCommitSign !== 0 ? ball.turnCommitSign : remDelta >= 0 ? 1 : -1;
    const clampedAimAng = nextVelAng + leadSign * maxNeckLead;
    ball.aimX = Math.cos(clampedAimAng);
    ball.aimY = Math.sin(clampedAimAng);
  }
  ball.hasAim = true;
}
