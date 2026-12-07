import { createBallBody, tickSpearCd } from './ballBody';
import {
  applyCollisionCombat,
  collisionDamage,
  selfCheckCollisionDamage,
} from './collisionDamage';
import { BALL_RADIUS, MAX_HP, SPEAR_TIP_CD, SPEAR_TIP_DIST } from './constants';

const SKIN = BALL_RADIUS / 0.5;
const SPEAR_HALF = BALL_RADIUS * 1.1;
import { applySkillDamage } from './skillHits';
import { stepPhysics } from './physicsStep';

function stepUntilHit(
  balls: ReturnType<typeof createBallBody>[],
  frames = 40,
): number {
  let count = 0;
  for (let i = 0; i < frames; i += 1) {
    count += stepPhysics(balls, 1 / 60).hits.length;
  }
  return count;
}

/** 公式 + 枪尖门闩 / 对撞 / 侧蹭 / 无门槛 / 普攻 CD 自检。 */
export function verifyM2(): void {
  if (BALL_RADIUS !== 1 || SPEAR_TIP_DIST !== 2.24) {
    throw new Error('M2：半径应为 1.0、枪尖距应为 2.24');
  }
  selfCheckCollisionDamage();

  const headA = createBallBody({
    x: 10 - SPEAR_HALF,
    y: 6,
    color: 0xe24a4a,
    label: 'A',
    vx: 8,
    vy: 0,
    facingX: 1,
    facingY: 0,
  });
  const headB = createBallBody({
    x: 10 + SPEAR_HALF,
    y: 6,
    color: 0x3d7cf0,
    label: 'B',
    vx: -8,
    vy: 0,
    facingX: -1,
    facingY: 0,
  });
  const headHits = stepUntilHit([headA, headB]);
  if (headHits === 0 || headA.hp >= MAX_HP || headB.hp >= MAX_HP) {
    throw new Error('M2：枪尖对戳应对双方掉血');
  }

  const scrapeA = createBallBody({
    x: 9.5,
    y: 4,
    color: 0xe24a4a,
    label: 'C',
    vx: 2.5,
    vy: 0,
    facingX: 1,
    facingY: 0,
  });
  const scrapeB = createBallBody({
    x: 9.5 + 0.85 * SKIN,
    y: 4 + 0.5 * SKIN,
    color: 0x3d7cf0,
    label: 'D',
    vx: 2.5,
    vy: 0,
    facingX: 1,
    facingY: 0,
  });
  stepUntilHit([scrapeA, scrapeB]);
  if (scrapeA.hp !== MAX_HP || scrapeB.hp !== MAX_HP) {
    throw new Error('M2：同向相对速度为 0 时伤≤0，不当命中');
  }

  const ramA = createBallBody({
    x: 10 - SPEAR_HALF,
    y: 8,
    color: 0xe24a4a,
    label: 'E',
    vx: 1.6,
    vy: 0,
    facingX: 1,
    facingY: 0,
  });
  const ramB = createBallBody({
    x: 10 + SPEAR_HALF,
    y: 8,
    color: 0x3d7cf0,
    label: 'F',
    vx: -1.6,
    vy: 0,
    facingX: -1,
    facingY: 0,
  });
  const ramHits = stepUntilHit([ramA, ramB]);
  if (ramHits === 0 || (ramA.hp >= MAX_HP && ramB.hp >= MAX_HP)) {
    throw new Error('M2：无门槛时相对速度 3.2 的枪尖戳中应掉血');
  }

  const sideA = createBallBody({
    x: 8.8,
    y: 5.3,
    color: 0xe24a4a,
    label: '侧A',
    vx: 8,
    vy: 0,
    facingX: 1,
    facingY: 0,
  });
  const sideB = createBallBody({
    x: 10.2,
    y: 6.6,
    color: 0x3d7cf0,
    label: '侧B',
    vx: 2,
    vy: 0,
    facingX: 1,
    facingY: 0,
  });
  let sideCollided = false;
  for (let i = 0; i < 40; i += 1) {
    const step = stepPhysics([sideA, sideB], 1 / 60);
    if (step.collidedIds.includes(sideA.id) && step.collidedIds.includes(sideB.id)) {
      sideCollided = true;
    }
  }
  if (!sideCollided) {
    throw new Error('M2：侧身圆蹭应发生身体碰撞');
  }
  if (sideA.hp !== MAX_HP || sideB.hp !== MAX_HP) {
    throw new Error('M2：侧身圆蹭无枪尖命中不应掉血');
  }

  const rubA = createBallBody({
    x: 10,
    y: 10 - SPEAR_HALF,
    color: 0xe24a4a,
    vx: 0,
    vy: 8,
    facingX: 1,
    facingY: 0,
  });
  const rubB = createBallBody({
    x: 10,
    y: 10 + SPEAR_HALF,
    color: 0x3d7cf0,
    vx: 0,
    vy: 0,
    facingX: 1,
    facingY: 0,
  });
  const rubHits = applyCollisionCombat(rubA, rubB, 0, 1, 8);
  if (rubHits.length !== 0 || rubA.hp !== MAX_HP || rubB.hp !== MAX_HP) {
    throw new Error('M2：身子相撞但枪尖未中不应掉血');
  }

  const stabA = createBallBody({
    x: 10 - SPEAR_HALF,
    y: 5,
    color: 0xe24a4a,
    label: '戳A',
    vx: 4,
    facingX: 1,
  });
  const stabB = createBallBody({
    x: 10 + SPEAR_HALF,
    y: 5,
    color: 0x3d7cf0,
    label: '戳B',
    vx: -4,
    facingX: 1,
  });
  const stabHits = applyCollisionCombat(stabA, stabB, 1, 0, 8);
  const stabbed = stabHits.find((hit) => hit.victimId === stabB.id);
  const reverse = stabHits.find((hit) => hit.victimId === stabA.id);
  if (!stabbed || reverse) {
    throw new Error('M2：仅被枪尖戳到的一方掉血');
  }
  if (stabA.hp !== MAX_HP || stabB.hp >= MAX_HP) {
    throw new Error('M2：单向枪尖命中只应扣受击方');
  }

  const frontA = createBallBody({
    x: 10 - SPEAR_HALF,
    y: 3,
    color: 0xe24a4a,
    vx: 4,
    facingX: 1,
  });
  const frontB = createBallBody({
    x: 10 + SPEAR_HALF,
    y: 3,
    color: 0x3d7cf0,
    vx: -4,
    facingX: -1,
  });
  const rearA = createBallBody({
    x: 10 - SPEAR_HALF,
    y: 2,
    color: 0xe24a4a,
    vx: 4,
    facingX: 1,
  });
  const rearB = createBallBody({
    x: 10 + SPEAR_HALF,
    y: 2,
    color: 0x3d7cf0,
    vx: -4,
    facingX: 1,
  });
  const frontHit = applyCollisionCombat(frontA, frontB, 1, 0, 8).find((hit) => hit.victimId === frontB.id);
  const rearHit = applyCollisionCombat(rearA, rearB, 1, 0, 8).find((hit) => hit.victimId === rearB.id);
  const expected = collisionDamage(8);
  if (!frontHit || !rearHit || Math.abs(frontHit.damage - rearHit.damage) > 1e-6) {
    throw new Error('M2：背刺伤害应与正戳相同，不再乘朝向');
  }
  if (Math.abs(frontHit.damage - expected) > 1e-6 || Math.abs(expected - 19.2) > 1e-6) {
    throw new Error('M2：等速对冲有效速 8 伤害应为 19.2，常驻 cap 22');
  }

  // 非对称冲刺 + 主动撞破限 + 拼枪优胜压制验证
  const joustFast = createBallBody({
    x: 10 - SPEAR_HALF,
    y: 9,
    color: 0xe24a4a,
    team: 'red',
    vx: 12,
    facingX: 1,
  });
  joustFast.activeRamRemain = 0.25;
  const joustSlow = createBallBody({
    x: 10 + SPEAR_HALF,
    y: 9,
    color: 0x3d7cf0,
    team: 'blue',
    vx: -2.5,
    facingX: -1,
  });
  const joustHits = applyCollisionCombat(joustFast, joustSlow, 1, 0, 14.5, 14.5, 0, 12, 2.5);
  const fastStrike = joustHits.find((hit) => hit.sourceId === joustFast.id);
  const slowStrike = joustHits.find((hit) => hit.sourceId === joustSlow.id);
  if (!fastStrike || !slowStrike) {
    throw new Error('M2：正面对戳双方均应结算命中');
  }
  if (Math.abs(fastStrike.damage - 34) > 1e-6 || fastStrike.damage < slowStrike.damage * 3) {
    throw new Error(`M2：主动高速冲锋应打出 34 破限伤并压制慢速反戳（实得 ${fastStrike.damage} vs ${slowStrike.damage}）`);
  }

  const slowA = createBallBody({
    x: 10 - SPEAR_HALF,
    y: 7,
    color: 0xe24a4a,
    vx: 1.5,
    facingX: 1,
  });
  const slowB = createBallBody({
    x: 10 + SPEAR_HALF,
    y: 7,
    color: 0x3d7cf0,
    vx: -1.5,
    facingX: -1,
  });
  const slowHits = applyCollisionCombat(slowA, slowB, 1, 0, 3);
  const slowHit = slowHits.find((hit) => hit.victimId === slowB.id);
  if (!slowHit || Math.abs(slowHit.damage - 7.2) > 1e-6) {
    throw new Error('M2：有效速度 3 的枪尖戳中应为 7.2，不再被门槛挡掉');
  }

  const cdA = createBallBody({
    x: 10 - SPEAR_HALF,
    y: 8,
    color: 0xe24a4a,
    vx: 4,
    facingX: 1,
  });
  const cdB = createBallBody({
    x: 10 + SPEAR_HALF,
    y: 8,
    color: 0x3d7cf0,
    vx: -4,
    facingX: -1,
  });
  const firstCd = applyCollisionCombat(cdA, cdB, 1, 0, 8);
  if (SPEAR_TIP_CD !== 1.5) {
    throw new Error('M2：枪尖普攻 CD 应为 1.5s，不是 1s 或 2s');
  }
  if (firstCd.length === 0 || cdA.spearCdRemain !== SPEAR_TIP_CD || cdB.spearCdRemain !== SPEAR_TIP_CD) {
    throw new Error('M2：枪尖成功掉血后应进 1.5s CD');
  }
  const hpA = cdA.hp;
  const hpB = cdB.hp;
  const duringCd = applyCollisionCombat(cdA, cdB, 1, 0, 8);
  const spearDuring = duringCd.filter((hit) => hit.relSpeed > 0);
  if (spearDuring.length !== 0 || cdA.hp !== hpA || cdB.hp !== hpB) {
    throw new Error('M2：CD 中枪尖戳中不应掉血');
  }
  if (cdA.spearCdRemain !== SPEAR_TIP_CD || cdB.spearCdRemain !== SPEAR_TIP_CD) {
    throw new Error('M2：CD 中戳中不应刷新 CD');
  }
  tickSpearCd(cdA, 0.4);
  tickSpearCd(cdB, 0.4);
  applyCollisionCombat(cdA, cdB, 1, 0, 8);
  if (Math.abs(cdA.spearCdRemain - 1.1) > 1e-6 || Math.abs(cdB.spearCdRemain - 1.1) > 1e-6) {
    throw new Error('M2：CD 未结束戳中仍不应刷新');
  }
  tickSpearCd(cdA, 1.1);
  tickSpearCd(cdB, 1.1);
  const afterCd = applyCollisionCombat(cdA, cdB, 1, 0, 8);
  if (afterCd.length === 0 || cdA.hp === hpA || cdB.hp === hpB) {
    throw new Error('M2：CD 结束后枪尖应能再掉血');
  }
  if (cdA.spearCdRemain !== SPEAR_TIP_CD || cdB.spearCdRemain !== SPEAR_TIP_CD) {
    throw new Error('M2：再次成功掉血应重新进 CD');
  }

  const skillSrc = createBallBody({
    x: 4,
    y: 4,
    color: 0xe24a4a,
    facingX: 1,
  });
  const skillVic = createBallBody({
    x: 6,
    y: 4,
    color: 0x3d7cf0,
    facingX: -1,
  });
  skillSrc.spearCdRemain = SPEAR_TIP_CD;
  const skillHit = applySkillDamage(skillVic, skillSrc, 10);
  if (!skillHit || Math.abs(skillHit.damage - 10) > 1e-6) {
    throw new Error('M2：技能直伤不应受枪尖普攻 CD 限制');
  }
}
