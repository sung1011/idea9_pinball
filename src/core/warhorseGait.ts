import { heroArchetypeOf } from '../heroes/heroArchetype';
import { BOMB_TAG_CARRIER_TURN_MUL } from './bombTagShared';
import { floorSpeedOf, resetWarhorseGait, speedCapOf, type BallBody } from './ballBody';
import { REST_SPEED, STRONG_STEER_RAD_PER_SEC } from './constants';
import { royaleAccelMul } from './royalePerks';

const EPS = 1e-8;
const DEG = Math.PI / 180;

/**
 * 战马步态与转向调参（重骑惯性平衡版）：
 * 既告别冰壶死板滑行，又保留重装战马「冲起来有巨大惯性、急转掉头有真实缓冲破绽」的走位博弈。
 */
export const WARHORSE_GAIT = {
  /** 主动骑乘驱动租约（秒）：每帧刷新，供物理步区分在骑战马与纯公式测试球 */
  driveLeaseSec: 0.08,
  /** 保持冲锋推进的前方窄锥角（26°）：仅小幅修矛线可不断档蓄冲锋，大拐弯必掉冲锋势头 */
  chargeConeRad: 26 * DEG,
  /** 压弯转向与勒马急掉头的分界角（105°）：超过此角进入「勒马犁地缓冲 + 收步回旋」 */
  uTurnThresholdRad: 105 * DEG,
  /** 掉头锁向角（118°）与解锁角（64°）：防止 ±180° 摇杆/鼠标微颤导致马头左右摆动 */
  commitEnterRad: 118 * DEG,
  commitDeadbandRad: 148 * DEG,
  commitExitRad: 64 * DEG,
  /** 起步初段加速度与中段奔袭加成（格/秒²）：约需 2.4s 完整直道助跑才冲至 8.0 极速，满速冲锋更具分量 */
  accelBase: 1.48,
  accelMidSurge: 1.62,
  /** 松开方向输入（松缰巡航）时的温和自然收步减速度（格/秒²）：不自动踩满油门，也不像冰壶瞬间刹死 */
  coastEaseBase: 1.15,
  coastEaseHigh: 0.65,
  /** 勒马掉头回正后的后肢轻蹬辅助（格/秒²）：克制爆发，掉头后仍需重新助跑蓄满冲锋 */
  haunchLaunchAccel: 2.15,
  /** 勒马急收减速度区间（格/秒²）：高速拉缰掉头需约 0.55s 犁地滑步缓冲，体现重骑惯性 */
  brakeDecelMin: 7.6,
  brakeDecelMax: 10.6,
  /** 冲锋微调角速度（度/秒）：低速 78°/s 便于起跑对线，极速收紧至 46°/s（冲起来惯性沉重、不易随便拐弯） */
  chargeTurnLowDeg: 78,
  chargeTurnHighDeg: 46,
  /** 压弯角速度（度/秒）：极速仅 54°/s，随侧蹄抓地掉速渐开至 112°/s */
  bankTurnLowDeg: 112,
  bankTurnHighDeg: 54,
  /** 勒马掉头回旋角速度（度/秒）：高速初勒 66°/s，收步至慢速后 148°/s（约 1.35–1.45s 完成 180° 掉头） */
  uTurnHighSpeedDeg: 66,
  uTurnCollectedDeg: 148,
  /** 马颈与骑枪相对马蹄航向的最大前导角：极速 48°、收步 82°，增强人马一体重骑感并杜绝倒滑 */
  neckLeadHighSpeedDeg: 48,
  neckLeadCollectedDeg: 82,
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
 * 推进单帧战马运动学（重骑惯性平衡版，玩家与 AI 骑手共用）：
 * 1. 主动朝前方窄锥（±26°）策马推进时，按三段步态越跑越快（约 2.4s 助跑达极速），极速下转向收紧至 46°/s 极具冲击惯性；
 * 2. 松开方向输入（!hasAim）时自然松缰缓降巡航，不再自动满油门狂奔；
 * 3. 中角度压弯明显损耗冲锋速度以换取转向；大角度拉缰掉头（>105°）需经历约 0.55s 犁地急刹与 ~1.4s 收步回旋，既有真实战马动态又保留冲锋落空的博弈破绽。
 */
export function stepWarhorseGait(ball: BallBody, input: WarhorseGaitInput): void {
  const dt = Number.isFinite(input.dt) ? Math.max(0, input.dt) : 0;
  if (!ball.inPlay || dt <= 0) {
    return;
  }
  if (ball.stunRemain > 0 || ball.pinRemain > 0 || ball.hookYankRemain > 0) {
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

  // 倒计时栅栏内：保持碎步转向，不对闸门猛冲
  if (input.stalled) {
    ball.horseDriveRemain = 0;
    ball.gallopCharge = 0;
    ball.reiningIntensity = 0;
    ball.haunchSpring = 0;
    const stallStep = Math.min(absDelta, 125 * DEG * dt);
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

  const completingPivot = validAim && ball.haunchSpring > 0.26 && absDelta > WARHORSE_GAIT.chargeConeRad;

  const gm = ball.gearMods;
  const mm = ball.mountMods;
  const arch = ball.archetypeApplied ? heroArchetypeOf(ball.hero) : null;
  const archTurnMul = arch
    ? arch.lowSpeedTurnScale + (arch.turnScale - arch.lowSpeedTurnScale) * u
    : 1;
  const archBrakeScale = arch ? arch.uTurnBrakeScale : 1;
  const galeWindTurnMul =
    (ball.galeWindRemain ?? 0) > 0 && (ball.galeWindStacks ?? 0) > 0
      ? 1 + 0.08 * Math.min(3, ball.galeWindStacks ?? 0)
      : 1;
  const wellNearTurnMul = ball.wellStakeNear ? 1.18 : 1;
  const bombCarrierTurnMul = ball.bombTag?.holdingBomb ? BOMB_TAG_CARRIER_TURN_MUL : 1;
  const turnRatePct = (gm?.turnRatePct ?? 0) + (mm?.turnRatePct ?? 0);
  const turnGearMul =
    (1 + turnRatePct) * archTurnMul * galeWindTurnMul * wellNearTurnMul * bombCarrierTurnMul;
  const mountAccelMul = (ball.mountAccelBurstRemain ?? 0) > 0 ? 1.48 : 1;
  const accelGearScale = (gm?.accelScale ?? 1) * (mm?.accelScale ?? 1) * mountAccelMul;
  const haunchRateBonus = (gm?.haunchRateBonus ?? 0) + (mm?.haunchRateBonus ?? 0);
  const haunchRateMul = (1 + haunchRateBonus) * archBrakeScale;
  const haunchLaunchBurst = (gm?.haunchLaunchBurst ?? 0) + (mm?.haunchLaunchBurst ?? 0);

  if ((ball.steerLockRemain ?? 0) > 0) {
    // 锁舵状态：转向角速度归零，只能按当前惯性直冲（但保持直道推进，易撞墙）
    if (speed < cap && speed > 0.2) {
      const stride = WARHORSE_GAIT.accelBase * 0.75 * dt;
      const lockedSpd = Math.min(cap, speed + stride);
      ball.vx = (ball.vx / speed) * lockedSpd;
      ball.vy = (ball.vy / speed) * lockedSpd;
    }
    ball.reiningIntensity = 0;
    ball.haunchSpring = 0;
    return;
  }

  if (!validAim) {
    // 【松缰缓行】松开方向输入时不再自动补油门，战马按自然步幅平缓收速（远柔和于旧版冰壶急降）
    if (speed <= cap) {
      const ease = WARHORSE_GAIT.coastEaseBase + WARHORSE_GAIT.coastEaseHigh * u;
      nextSpeed = Math.max(floor, speed - ease * dt);
    }
    ball.haunchSpring = Math.max(0, ball.haunchSpring - dt * 2.8);
    ball.reiningIntensity = Math.max(0, ball.reiningIntensity - dt * 6.0);
  } else if (absDelta <= WARHORSE_GAIT.chargeConeRad) {
    // 【阶段一：策马直道渐进冲锋】越冲越快，同时满速下角速度收紧至 46°/s，体现重骑冲锋惯性
    const baseTurnRad =
      (WARHORSE_GAIT.chargeTurnLowDeg + (WARHORSE_GAIT.chargeTurnHighDeg - WARHORSE_GAIT.chargeTurnLowDeg) * u) *
      DEG *
      turnGearMul;
    const turnRate = fineTuneOn ? Math.max(baseTurnRad, STRONG_STEER_RAD_PER_SEC) : baseTurnRad;
    maxTurnStep = Math.min(absDelta, turnRate * dt);

    if (ball.haunchSpring >= 0.42) {
      if (gm && gm.reboundCritSec > 0) {
        ball.gearReboundCritRemain = Math.max(ball.gearReboundCritRemain ?? 0, gm.reboundCritSec);
      }
      if (haunchLaunchBurst > 0 && speed < cap + haunchLaunchBurst) {
        nextSpeed = Math.min(cap + haunchLaunchBurst, speed + haunchLaunchBurst);
        if (nextSpeed > cap) {
          ball.allowOverCap = true;
        }
        ball.haunchSpring = 0.2;
      }
    }

    if (nextSpeed < cap) {
      const strideCurve =
        (WARHORSE_GAIT.accelBase + WARHORSE_GAIT.accelMidSurge * Math.sin(Math.PI * Math.pow(u, 0.82))) *
        accelGearScale *
        royaleAccelMul(ball);
      const springBoost = ball.haunchSpring > 0 ? ball.haunchSpring * WARHORSE_GAIT.haunchLaunchAccel : 0;
      const alignKeep = Math.max(0.78, Math.cos(absDelta * 1.25));
      nextSpeed = Math.min(cap, nextSpeed + (strideCurve + springBoost) * alignKeep * dt);
    }
    ball.haunchSpring = Math.max(0, ball.haunchSpring - dt * 2.8);
    ball.reiningIntensity = Math.max(0, ball.reiningIntensity - dt * 6.0);
  } else if (absDelta <= WARHORSE_GAIT.uTurnThresholdRad && !completingPivot) {
    // 【阶段二：重骑压弯】高速难拐急弯，必须借侧蹄抓地卸掉冲锋速度后转弯半径才逐步收拢
    const severity =
      (absDelta - WARHORSE_GAIT.chargeConeRad) / (WARHORSE_GAIT.uTurnThresholdRad - WARHORSE_GAIT.chargeConeRad);
    const bankDeg =
      (WARHORSE_GAIT.bankTurnLowDeg + (WARHORSE_GAIT.bankTurnHighDeg - WARHORSE_GAIT.bankTurnLowDeg) * u) *
      turnGearMul;
    const turnRate = bankDeg * DEG * (fineTuneOn ? 1.18 : 1);
    maxTurnStep = Math.min(absDelta, turnRate * dt);

    const cornerTarget = cap - speedSpan * (0.3 + 0.42 * severity);
    if (speed <= cap + 0.05) {
      if (speed > cornerTarget) {
        const scrub = (3.4 + 4.8 * severity) * dt;
        nextSpeed = Math.max(cornerTarget, speed - scrub);
        ball.reiningIntensity = clamp01(Math.max(ball.reiningIntensity - dt * 2.5, 0.42 * severity));
      } else {
        const climb = 0.82 * (1 - 0.6 * severity) * dt;
        nextSpeed = Math.min(cornerTarget, speed + climb);
        ball.reiningIntensity = Math.max(0, ball.reiningIntensity - dt * 5.0);
      }
    }
    ball.haunchSpring = Math.min(0.45, ball.haunchSpring + severity * 0.55 * haunchRateMul * dt);
  } else {
    // 【阶段三：勒马缓冲掉头】约 0.55s 四蹄犁地滑步卸力 + 收步回旋（总计约 1.35–1.45s 完成 180° 掉头）
    const uTurnT = clamp01(
      (absDelta - WARHORSE_GAIT.uTurnThresholdRad) / Math.max(0.1, Math.PI - WARHORSE_GAIT.uTurnThresholdRad),
    );
    const skipBrakeForWallRebound = ball.wallReboundReady && fineTuneOn;
    if (!skipBrakeForWallRebound && speed > floor && speed <= cap + 0.5) {
      const decel =
        (WARHORSE_GAIT.brakeDecelMin + (WARHORSE_GAIT.brakeDecelMax - WARHORSE_GAIT.brakeDecelMin) * uTurnT) *
        archBrakeScale;
      nextSpeed = Math.max(floor, speed - decel * dt);
      ball.reiningIntensity = clamp01(ball.reiningIntensity + dt * 7.5);
      ball.haunchSpring = Math.min(0.85, ball.haunchSpring + dt * 1.9 * haunchRateMul);
    } else {
      ball.reiningIntensity = clamp01(Math.max(ball.reiningIntensity, 0.48));
      ball.haunchSpring = Math.min(0.75, ball.haunchSpring + dt * 1.4);
    }

    const uNext = clamp01((nextSpeed - floor) / speedSpan);
    const pivotDeg =
      (WARHORSE_GAIT.uTurnHighSpeedDeg +
        (WARHORSE_GAIT.uTurnCollectedDeg - WARHORSE_GAIT.uTurnHighSpeedDeg) * Math.pow(1 - uNext, 1.15)) *
      turnGearMul;
    const turnRate = pivotDeg * DEG * (fineTuneOn ? 1.16 : 1);
    maxTurnStep = Math.min(absDelta, turnRate * dt);
  }

  if (ball.galeStreamRemain > 0 && validAim) {
    maxTurnStep = Math.min(absDelta, maxTurnStep * 2.0);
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
    ? clamp((turnSign * Math.min(absDelta, 1.35)) / 1.1, -1, 1) * (0.3 + 0.7 * ball.gallopCharge)
    : 0;
  const leanK = 1 - Math.exp(-dt * 10);
  ball.turnLean += (rawLean - ball.turnLean) * leanK;
  if (Math.abs(ball.turnLean) < 1e-3) {
    ball.turnLean = 0;
  }

  // 马头与骑枪引颈前导：极速收紧至 ±48°，既消除倒滑冰壶感，又要求骑手真正把马头对准冲刺线才能刺中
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
