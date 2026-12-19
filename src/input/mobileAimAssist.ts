import type { BallBody } from '../core/ballBody';
import type { ActionSample, SkillSlot } from './actionTypes';

/** 触屏技能滑拖软磁吸半角（度）：±17° 内温和吸附最近敌骑，超出即自由脱锁 */
export const TOUCH_AIM_ASSIST_CONE_DEG = 17;
export const TOUCH_AIM_ASSIST_COS_MIN = Math.cos((TOUCH_AIM_ASSIST_CONE_DEG * Math.PI) / 180);
/** 触屏软磁吸有效侦测半径（世界格） */
export const TOUCH_AIM_ASSIST_MAX_RANGE = 13.5;
/** 软磁吸最大方向混合权重（柔和纠偏而非生硬锁死，保留玩家手动提前量掌控感） */
export const TOUCH_AIM_ASSIST_MAX_BLEND = 0.62;
/** 轻度移动目标提前量预测时长（秒）与最大提前格数 */
const TOUCH_AIM_ASSIST_LEAD_SEC = 0.16;
const TOUCH_AIM_ASSIST_LEAD_CAP = 1.25;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * 移动端触屏技能软磁吸瞄准辅助（纯函数，绝不影响 PC 键鼠精度）：
 * - 仅在触屏技能滑拖（aimSource === 'skillDrag'）或持左手摇杆且正处于技能预瞄态时生效；
 * - 自由骑行转向绝不干扰，鼠标输入原样透传；
 * - 在 ±17° 锥角与 13.5 格内选取角度最贴合的存活敌骑，做轻度速度提前量并按二次曲线温和混向；
 * - 同时将落点型技能的虚拟 pointer 距离贴合至目标距离（上限 6 格），显著降低手机单手技能放空率。
 */
export function applyMobileAimAssist(
  player: BallBody,
  sample: ActionSample,
  aimingSlot: SkillSlot | 0,
  roster: readonly BallBody[],
): ActionSample {
  if (!sample.hasAim || !player.inPlay) {
    return sample;
  }
  const isTouchSkillAim =
    sample.aimSource === 'skillDrag' || (sample.aimSource === 'stick' && aimingSlot !== 0);
  if (!isTouchSkillAim) {
    return sample;
  }
  const rawLen = Math.hypot(sample.aimX, sample.aimY);
  if (rawLen <= 1e-5) {
    return sample;
  }
  const rx = sample.aimX / rawLen;
  const ry = sample.aimY / rawLen;

  let best: {
    tx: number;
    ty: number;
    ux: number;
    uy: number;
    dist: number;
    cosAng: number;
    score: number;
  } | null = null;

  for (const unit of roster) {
    if (!unit.inPlay || unit.id === player.id || unit.team === player.team) {
      continue;
    }
    const leadX = clamp(unit.vx * TOUCH_AIM_ASSIST_LEAD_SEC, -TOUCH_AIM_ASSIST_LEAD_CAP, TOUCH_AIM_ASSIST_LEAD_CAP);
    const leadY = clamp(unit.vy * TOUCH_AIM_ASSIST_LEAD_SEC, -TOUCH_AIM_ASSIST_LEAD_CAP, TOUCH_AIM_ASSIST_LEAD_CAP);
    const predX = unit.x + leadX;
    const predY = unit.y + leadY;
    const dx = predX - player.x;
    const dy = predY - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.75 || dist > TOUCH_AIM_ASSIST_MAX_RANGE) {
      continue;
    }
    const ux = dx / dist;
    const uy = dy / dist;
    const cosAng = rx * ux + ry * uy;
    if (cosAng < TOUCH_AIM_ASSIST_COS_MIN) {
      continue;
    }
    // 角度贴合为主，略微偏好近距威胁
    const score = (1 - cosAng) * 4.5 + dist * 0.008;
    if (!best || score < best.score) {
      best = { tx: unit.x, ty: unit.y, ux, uy, dist, cosAng, score };
    }
  }

  if (!best) {
    return sample;
  }

  const coneT = clamp(
    (best.cosAng - TOUCH_AIM_ASSIST_COS_MIN) / Math.max(1e-5, 1 - TOUCH_AIM_ASSIST_COS_MIN),
    0,
    1,
  );
  const blend = TOUCH_AIM_ASSIST_MAX_BLEND * (coneT * (2 - coneT));
  const mx = rx * (1 - blend) + best.ux * blend;
  const my = ry * (1 - blend) + best.uy * blend;
  const mLen = Math.hypot(mx, my);
  if (mLen <= 1e-5) {
    return sample;
  }
  const ax = mx / mLen;
  const ay = my / mLen;
  const castDist = clamp(best.dist, 1.8, 6.2);

  return {
    ...sample,
    aimX: ax,
    aimY: ay,
    pointerX: player.x + ax * castDist,
    pointerY: player.y + ay * castDist,
    hasPointer: true,
    magnetTarget: { x: best.tx, y: best.ty },
  };
}
