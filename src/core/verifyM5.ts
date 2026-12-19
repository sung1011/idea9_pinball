import { createBallBody, type BallBody } from './ballBody';
import { applySkillDamage } from './skillHits';
import {
  ACTIVE_RAM_WINDOW,
  FLOOR_SPEED,
  FRICTION,
  HARD_CC_DIMINISH_WINDOW,
  LEFT_PILLAR,
  MAP_WIDTH,
  MAX_HP,
  RESPAWN_SEC,
  SPAWN_INVINCIBLE_SEC,
} from './constants';
import { spearAimDir } from './collisionDamage';
import { HOOK_BRAKE, HOOK_PULL, HOOK_SHOVE, HOOK_STAB } from '../heroes/hookKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createPlayerControl } from '../input/playerControl';
import { createMatchSession } from './matchSession';
import { resetHookSkillFx, takeHookPullTags } from './hookSkillFx';
import { applyHardCc, createSkillCaster, scaleHardCc } from './skillCaster';
import { segmentBlocked } from './skillQuery';
import { createSimpleBot } from './simpleBot';
import { stepPhysics } from './physicsStep';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot, type HookTechId, type TechBranch } from './techIds';

function withTech(id: HookTechId, branch: TechBranch): () => CombatTechSnapshot {
  return () => ({ ...EMPTY_COMBAT_TECHS, slots: { [id]: branch } });
}

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function sample(partial: Partial<ActionSample>): ActionSample {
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

function redBlue(x0: number, y0: number, x1: number, y1: number): [BallBody, BallBody] {
  const a = createBallBody({
    x: x0,
    y: y0,
    color: 0xe24a4a,
    label: '红',
    team: 'red',
    facingX: 1,
    facingY: 0,
  });
  const b = createBallBody({
    x: x1,
    y: y1,
    color: 0x3d7cf0,
    label: '蓝',
    team: 'blue',
    facingX: -1,
    facingY: 0,
  });
  return [a, b];
}

function fire(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  slot: SkillSlot,
  aimX = 1,
  aimY = 0,
  roster: readonly BallBody[] = [ball],
): void {
  caster.handleInput(ball, sample({ skillPress: slot, aimX, aimY }), roster);
  caster.handleInput(ball, sample({ skillPress: slot, aimX, aimY }), roster);
}

function play(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  roster: readonly BallBody[],
  dt: number,
): number {
  const hits = caster.tick(ball, dt, roster);
  for (const other of roster) {
    if (other.id !== ball.id) {
      other.frictionMul = 0;
    }
  }
  const phys = stepPhysics(roster, dt);
  hits.push(...caster.afterPhysics(ball, dt, roster, phys.wallHitIds.includes(ball.id)));
  return hits.length + phys.hits.length;
}

function advance(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  roster: readonly BallBody[],
  sec: number,
): void {
  let left = sec;
  while (left > 1e-9) {
    const dt = Math.min(1 / 60, left);
    play(caster, ball, roster, dt);
    left -= dt;
  }
}

function controlPlay(
  ctl: ReturnType<typeof createPlayerControl>,
  ball: BallBody,
  input: ActionSample,
  dt: number,
): void {
  ctl.tick(ball, input, dt, [ball]);
  const phys = stepPhysics([ball], dt);
  ctl.afterPhysics(ball, dt, [ball], phys.wallHitIds.includes(ball.id));
}

function assertPopAlongSpear(ball: BallBody, expectX: number, expectY: number, label: string): void {
  const speed = Math.hypot(ball.vx, ball.vy);
  assert(Math.abs(speed - HOOK_BRAKE.popSpeed) < 0.55, `${label}：弹出速度应为 16.5`);
  const spear = spearAimDir(ball);
  const len = Math.hypot(expectX, expectY) || 1;
  const nx = expectX / len;
  const ny = expectY / len;
  assert(Math.abs(spear.x - nx) < 0.08 && Math.abs(spear.y - ny) < 0.08, `${label}：当刻可见枪尖应沿期望方向`);
  assert(Math.abs(ball.vx / speed - spear.x) < 0.08, `${label}：弹出应与当刻可见枪尖同向`);
  assert(Math.abs(ball.vy / speed - spear.y) < 0.08, `${label}：弹出应与当刻可见枪尖同向`);
}

/** 钩刺四技能：释放后前摇、未中短 CD、连捅、冲刺、急停，以及简化 bot。 */
export function verifyM5(): void {
  assert(HOOK_PULL.cd === 8 && HOOK_PULL.missCd === 4, 'M5：勾过来 CD 应为 8/未中 4');
  assert(HOOK_STAB.cd === 6 && HOOK_SHOVE.cd === 10 && HOOK_BRAKE.cd === 12, 'M5：捅/推/急停 CD 应为 6/10/12');
  assert(scaleHardCc(0.25, 0, 0.2) === 0.125, 'M5：1.5s 内二次硬控应减半');
  assert(scaleHardCc(0.25, 0, HARD_CC_DIMINISH_WINDOW + 0.01) === 0.25, 'M5：超过 1.5s 硬控不衰减');

  const hold = createSkillCaster();
  const [holdRed, holdBlue] = redBlue(8, 6, 12, 6);
  hold.handleInput(holdRed, sample({ skillPress: 1 }));
  assert(hold.getAimingSlot() === 1, 'M5：按下应进瞄');
  let holdLeft = 5;
  while (holdLeft > 1e-9) {
    const dt = Math.min(1 / 60, holdLeft);
    hold.tick(holdRed, dt, [holdRed, holdBlue]);
    holdLeft -= dt;
  }
  assert(hold.getAimingSlot() === 1, 'M5：瞄准可无限持有');
  assert(holdBlue.hp === MAX_HP && hold.getCds()[0] === 0, 'M5：未释放不应出勾或进 CD');

  const [windRed, windBlue] = redBlue(8, 6, 12.5, 6);
  const wind = createSkillCaster();
  fire(wind, windRed, 1, 1, 0, [windRed, windBlue]);
  advance(wind, windRed, [windRed, windBlue], HOOK_PULL.windup - 0.02);
  assert(windBlue.hp === MAX_HP, 'M5：释放后前摇未结束不应出勾');
  advance(wind, windRed, [windRed, windBlue], 0.04);
  assert(Math.abs(windBlue.hp - (MAX_HP - HOOK_PULL.damage)) < 1e-6, 'M5：近中距勾中应造成 16 伤');
  assert(
    !wind.isDisplacing() && windBlue.vx < -(HOOK_PULL.pullSpeed - 2.5) && windBlue.hookYankRemain > 0,
    'M5：勾中后自身不前扑，而应将敌骑高速向自身枪尖前猛拽',
  );
  let arrivedRam = false;
  let flyLeft = 0.36;
  while (flyLeft > 1e-9) {
    const dt = Math.min(1 / 60, flyLeft);
    play(wind, windRed, [windRed, windBlue], dt);
    flyLeft -= dt;
    if (windRed.activeRamRemain > 0 && windBlue.hookYankRemain === 0) {
      arrivedRam = true;
      break;
    }
  }
  assert(
    arrivedRam &&
      windRed.x < 9.6 &&
      windBlue.x < 11.6 &&
      Math.hypot(windBlue.x - windRed.x, windBlue.y - windRed.y) <= windRed.radius + windBlue.radius + 0.48 &&
      windBlue.pinRemain > 0.15,
    'M5：敌骑应被生擒拉抵自身枪尖正前方并短暂踉跄留人，同时为钩刺开启主动撞窗',
  );

  // 基础空钩不返冷（承担完整 8s 冷却成本）；装备 1B「飞索突进钩」后空钩退还至 4s 短冷却
  const miss = createSkillCaster();
  const missBall = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1 });
  fire(miss, missBall, 1, 1, 0);
  advance(miss, missBall, [missBall], HOOK_PULL.windup + 0.05);
  assert(
    Math.abs(miss.getCds()[0] - (HOOK_PULL.cd - HOOK_PULL.windup - 0.05)) < 0.15,
    'M5：基础未勾中应承担完整 8s 冷却',
  );

  const missB = createSkillCaster('hook', { techs: withTech('hookPull', 'b') });
  const missBallB = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1 });
  fire(missB, missBallB, 1, 1, 0);
  advance(missB, missBallB, [missBallB], HOOK_PULL.windup + 0.05);
  assert(
    Math.abs(missB.getCds()[0] - (HOOK_PULL.cd - HOOK_PULL.windup - 0.05)) < 0.15,
    'M5：1B 飞索破盾突进挥空不再白送 50% 冷却，应承担完整 8s 冷却',
  );

  // 钩矛射向近处边墙/立柱（未中敌骑）：不再触发抓墙自飞且承担完整冷却
  const terrain = createSkillCaster('hook', { techs: withTech('hookPull', 'b') });
  const terrainBall = createBallBody({ x: 5, y: 6, color: 0xe24a4a, team: 'red', facingX: -1 });
  fire(terrain, terrainBall, 1, -1, 0);
  advance(terrain, terrainBall, [terrainBall], HOOK_PULL.windup + 0.03);
  assert(
    !terrain.isDisplacing() &&
      terrainBall.vx > -5 &&
      terrain.getCds()[0] > HOOK_PULL.missCd + 2,
    'M5：钩矛射向近墙不再抓墙自飞，1B 挥空亦承担完整冷却',
  );

  // 基础远距钩仅造成 16 伤（无免费 26 狙击加成）；装备 1A「远距神钩」后解锁 26 伤 + 金字提示！
  const baseFar = createSkillCaster();
  const [baseFarRed, baseFarBlue] = redBlue(8, 6, 16.6, 6);
  fire(baseFar, baseFarRed, 1, 1, 0, [baseFarRed, baseFarBlue]);
  advance(baseFar, baseFarRed, [baseFarRed, baseFarBlue], HOOK_PULL.windup + 0.02);
  assert(Math.abs(baseFarBlue.hp - (MAX_HP - HOOK_PULL.damage)) < 1e-6, 'M5：基础远距钩仅造成 16 基础伤');

  // 18° 窄束远距狙击钩（1A 强化 + 2B 强化连招）：偏轴 ~30° 敌骑不再误吸，轴线 8.6 格远敌命中爆 26 伤并越过前排阻挡生擒拉至枪尖前
  resetHookSkillFx();
  const snipe = createSkillCaster('hook', {
    techs: () => ({ ...EMPTY_COMBAT_TECHS, slots: { hookPull: 'a', hookStab: 'b' } }),
  });
  const [snipeRed, farSnipeBlue] = redBlue(8, 6, 16.6, 6);
  const blockerBlue = createBallBody({
    x: 12.6,
    y: 6,
    color: 0x3d7cf0,
    label: '前盾',
    team: 'blue',
    facingX: -1,
  });
  blockerBlue.pveRole = 'shield';
  blockerBlue.pveHookPriority = -40;
  blockerBlue.pinLocked = true;
  blockerBlue.pinRemain = 999;
  blockerBlue.pinX = blockerBlue.x;
  blockerBlue.pinY = blockerBlue.y;
  farSnipeBlue.pveHookPriority = 100;
  const offAxisBlue = createBallBody({ x: 14, y: 9.5, color: 0x3d7cf0, label: '偏蓝', team: 'blue', facingX: -1 });
  const snipeRoster = [snipeRed, blockerBlue, offAxisBlue, farSnipeBlue];
  snipe.handleInput(snipeRed, sample({ skillPress: 1, aimX: 1, aimY: 0 }), snipeRoster);
  const lockHint = snipe.getAimHint?.() ?? null;
  assert(
    lockHint?.slot === 1 && lockHint.stage === 2 && Math.abs((lockHint.lockX ?? 0) - farSnipeBlue.x) < 1e-6,
    'M5：18° 窄束瞄准压中远敌时应返回 stage=2 实时锁定坐标，且不误锁 30° 偏轴敌',
  );
  snipe.handleInput(snipeRed, sample({ aimX: 0, aimY: -1 }), snipeRoster);
  assert(snipe.getAimHint?.()?.stage === 1, 'M5：窄束移开目标后锁定提示应回退为 stage=1');
  snipe.handleInput(snipeRed, sample({ skillPress: 1, aimX: 1, aimY: 0 }), snipeRoster);
  advance(snipe, snipeRed, snipeRoster, HOOK_PULL.windup + 0.02);
  assert(offAxisBlue.hp === MAX_HP, 'M5：18° 窄扇不应误勾 ~30° 偏轴敌骑');
  assert(Math.abs(farSnipeBlue.hp - (MAX_HP - HOOK_PULL.farDamage)) < 1e-6, 'M5：≥7 格远距神钩应造成 26 爆发伤害');
  assert(
    takeHookPullTags().some((t) => t.text.includes('远距神钩')),
    'M5：≥7 格远距神钩命中应弹出「★ 远距神钩!」金字提示',
  );
  // 推进至收绳拉抵枪尖前瞬间：farSnipeBlue 应穿过中间前排重盾被硬拽至 snipeRed 枪尖正前方并留人，且不占用硬控衰减时间窗
  let yankLeft = 0.45;
  while (yankLeft > 1e-9 && farSnipeBlue.hookYankRemain > 0) {
    const dt = Math.min(1 / 60, yankLeft);
    play(snipe, snipeRed, snipeRoster, dt);
    yankLeft -= dt;
  }
  assert(
    snipeRed.x < 10.2 &&
      farSnipeBlue.x < blockerBlue.x - 0.5 &&
      Math.hypot(farSnipeBlue.x - snipeRed.x, farSnipeBlue.y - snipeRed.y) <=
        snipeRed.radius + farSnipeBlue.radius + 0.5 &&
      farSnipeBlue.pinRemain > 0.2 &&
      farSnipeBlue.lastHardCcAt < 0,
    'M5：远敌应越过途中阻挡被拉至钩刺枪尖前踉跄留人，且不占硬控衰减窗',
  );
  // 紧接 2·连刺 + 3·盾冲 闭环连招：三连刺打满眩晕后，3·盾冲将其反向猛轰飞出！
  const hpAfterPull = farSnipeBlue.hp;
  fire(snipe, snipeRed, 2, 1, 0, snipeRoster);
  advance(snipe, snipeRed, snipeRoster, HOOK_STAB.windup + HOOK_STAB.interval * 2 + 0.04);
  assert(
    farSnipeBlue.hp <= hpAfterPull - 45 && farSnipeBlue.stunRemain > 0.25,
    'M5：1·钩矛把敌拉到嘴边后接 2·连刺应稳稳打满三刺爆发与未衰减硬直眩晕',
  );
  blockerBlue.inPlay = false;
  const xBeforeShove = farSnipeBlue.x;
  fire(snipe, snipeRed, 3, 1, 0, snipeRoster);
  advance(snipe, snipeRed, snipeRoster, HOOK_SHOVE.windup + 0.22);
  assert(
    farSnipeBlue.x > xBeforeShove + 1.4 && farSnipeBlue.vx > 8,
    'M5：1拉→2刺后再接 3·盾冲应将面前敌骑强力轰飞（一拉一推完全互补）',
  );
  resetHookSkillFx();

  assert(
    segmentBlocked(LEFT_PILLAR.x, LEFT_PILLAR.y - 2, LEFT_PILLAR.x, LEFT_PILLAR.y + 2),
    'M5：穿矮柱勾索应被墙挡',
  );
  const [wallRed, wallBlue] = redBlue(LEFT_PILLAR.x, LEFT_PILLAR.y - 2, LEFT_PILLAR.x, LEFT_PILLAR.y + 2);
  const wall = createSkillCaster('hook', { techs: withTech('hookPull', 'b') });
  fire(wall, wallRed, 1, 0, 1, [wallRed, wallBlue]);
  advance(wall, wallRed, [wallRed, wallBlue], HOOK_PULL.windup + 0.05);
  assert(wallBlue.hp === MAX_HP, 'M5：墙挡勾索不应命中');
  assert(wall.getCds()[0] > HOOK_PULL.missCd + 2, 'M5：1B 墙挡挥空应承担完整冷却');

  const allyA = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1 });
  const allyB = createBallBody({ x: 12, y: 6, color: 0xc43d3d, team: 'red', facingX: -1 });
  const ally = createSkillCaster('hook', { techs: withTech('hookPull', 'b') });
  fire(ally, allyA, 1, 1, 0, [allyA, allyB]);
  advance(ally, allyA, [allyA, allyB], HOOK_PULL.windup + 0.05);
  assert(allyB.hp === MAX_HP, 'M5：不勾友军');
  assert(ally.getCds()[0] > HOOK_PULL.missCd + 2, 'M5：1B 勾友军挥空应承担完整冷却');

  const inv = createSkillCaster();
  const [invRed, invBlue] = redBlue(8, 6, 12, 6);
  invBlue.invincibleRemain = 2;
  fire(inv, invRed, 1, 1, 0, [invRed, invBlue]);
  advance(inv, invRed, [invRed, invBlue], HOOK_PULL.windup + 0.05);
  assert(invBlue.hp === MAX_HP, 'M5：无敌目标不受勾伤');

  const hookSlide = (
    label: string,
    vx: number,
    dist: number,
    shouldHit: boolean,
  ): void => {
    const caster = createSkillCaster();
    const [red, blue] = redBlue(8, 6, 8 + dist, 6);
    red.vx = vx;
    red.vy = 0;
    fire(caster, red, 1, 1, 0, [red, blue]);
    assert(caster.getAimingSlot() === 0 && caster.getWindup()?.slot === 1, `M5：${label} 二次点击应释放进前摇`);
    advance(caster, red, [red, blue], HOOK_PULL.windup + 0.02);
    if (shouldHit) {
      assert(Math.abs(blue.hp - (MAX_HP - HOOK_PULL.damage)) < 1e-6, `M5：${label} 圈内敌应勾中`);
      assert(
        blue.hookYankRemain > 0 || blue.vx < -12 || red.activeRamRemain > 0,
        `M5：${label} 勾中后应将目标向自身枪尖前猛拽或已拉抵开撞窗`,
      );
    } else {
      assert(blue.hp === MAX_HP, `M5：${label} 瞄准外不应误放`);
      assert(caster.getCds()[0] > 3.5 && caster.getCds()[0] <= HOOK_PULL.missCd + 1e-6, `M5：${label} 未中应变短 CD`);
    }
  };
  hookSlide('后退滑动', -8, 5.5, true);
  hookSlide('前进滑动', 4, 5.2, true);
  hookSlide('近静止', 0.2, 4, true);

  const outside = createSkillCaster();
  const [outRed, outBlue] = redBlue(8, 6, 11, 10);
  outRed.vx = 0;
  outRed.vy = 0;
  outBlue.vx = 0;
  outBlue.vy = -8;
  fire(outside, outRed, 1, 1, 0, [outRed, outBlue]);
  assert(outside.getWindup()?.slot === 1, 'M5：瞄准外二次点击仍应释放（可挥空）');
  advance(outside, outRed, [outRed, outBlue], HOOK_PULL.windup + 0.02);
  assert(outBlue.hp === MAX_HP, 'M5：确认时不在扇内的敌前摇中走进扇区也不应勾中');

  const backCtl = createPlayerControl();
  const [backRed, backBlue] = redBlue(8, 6, 13.4, 6);
  backRed.vx = -8;
  backRed.vy = 0;
  backCtl.tick(backRed, sample({ skillPress: 1, aimX: 1, aimY: 0 }), 0, [backRed, backBlue]);
  backCtl.tick(backRed, sample({ skillPress: 1, aimX: 1, aimY: 0 }), 1 / 60, [backRed, backBlue]);
  assert(backCtl.getAimingSlot() === 0 && backCtl.getWindup()?.slot === 1, 'M5：拧向后退中同键二次应释放钩爪');
  let backLeft = HOOK_PULL.windup + 0.05;
  while (backLeft > 1e-9) {
    const dt = Math.min(1 / 60, backLeft);
    backCtl.tick(backRed, sample({ aimX: 1, aimY: 0 }), dt, [backRed, backBlue]);
    const phys = stepPhysics([backRed, backBlue], dt);
    backCtl.afterPhysics(backRed, dt, [backRed, backBlue], phys.wallHitIds.includes(backRed.id));
    backLeft -= dt;
  }
  assert(Math.abs(backBlue.hp - (MAX_HP - HOOK_PULL.damage)) < 1e-6, 'M5：拧向后退中圈内敌应勾中');

  const [stabRed, stabBlue] = redBlue(8, 6, 9.6, 6);
  const stab = createSkillCaster();
  const startX = stabRed.x;
  stabRed.suppressCombat = true;
  stabBlue.suppressCombat = true;
  fire(stab, stabRed, 2);
  advance(stab, stabRed, [stabRed, stabBlue], HOOK_STAB.windup + 0.001);
  assert(Math.abs(stabBlue.hp - (MAX_HP - 14)) < 1e-6, 'M5：第一捅应为 14');
  assert(stabRed.x > startX + HOOK_STAB.selfPush * 0.5, 'M5：捅时应自推');
  advance(stab, stabRed, [stabRed, stabBlue], HOOK_STAB.interval);
  assert(Math.abs(stabBlue.hp - (MAX_HP - 28)) < 1e-6, 'M5：第二捅应为 14');
  advance(stab, stabRed, [stabRed, stabBlue], HOOK_STAB.interval);
  assert(Math.abs(stabBlue.hp - (MAX_HP - 50)) < 1e-6, 'M5：第三捅应为 22（共 50）');
  assert(stabBlue.stunRemain === 0, 'M5：基础三连刺不再白送硬直眩晕（归 2B 解锁）');
  assert(Math.abs((stab.getCds()[1] ?? 0) - (HOOK_STAB.cd - HOOK_STAB.windup - 2 * HOOK_STAB.interval)) < 0.08, 'M5：挥空与命中均进捅 CD');

  // 2B 破甲眩晕刺：第三刺附带 0.45s 硬直；前两刺挥空时第三刺补救突进并退 25% CD
  const [stabBRed, stabBBlue] = redBlue(8, 6, 9.6, 6);
  stabBRed.suppressCombat = true;
  stabBBlue.suppressCombat = true;
  const stabB = createSkillCaster('hook', { techs: withTech('hookStab', 'b') });
  fire(stabB, stabBRed, 2, 1, 0, [stabBRed, stabBBlue]);
  advance(stabB, stabBRed, [stabBRed, stabBBlue], HOOK_STAB.windup + 2 * HOOK_STAB.interval + 0.01);
  assert(stabBBlue.stunRemain > 0.2, 'M5：2B 第三下应上硬直');

  const whiff = createSkillCaster();
  const whiffBall = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1 });
  fire(whiff, whiffBall, 2);
  advance(whiff, whiffBall, [whiffBall], HOOK_STAB.windup + 2 * HOOK_STAB.interval + 0.02);
  assert(whiff.getCds()[1] > 5, 'M5：挥空仍进捅 CD');
  assert(whiffBall.x > 8 + HOOK_STAB.selfPush * 2, 'M5：挥空仍应三段自推');

  const dimTarget = createBallBody({ x: 10, y: 6, color: 0x3d7cf0, team: 'blue' });
  applyHardCc(dimTarget, HOOK_STAB.thirdStun, 0);
  dimTarget.stunRemain = 0;
  const second = applyHardCc(dimTarget, HOOK_STAB.thirdStun, 0.4);
  assert(Math.abs(second - HOOK_STAB.thirdStun * 0.5) < 1e-9, 'M5：二次硬直时长应减半');

  const dash = createSkillCaster();
  const dashBall = createBallBody({ x: 4, y: 6, color: 0xe24a4a, team: 'red', facingX: 1 });
  fire(dash, dashBall, 3);
  advance(dash, dashBall, [dashBall], HOOK_SHOVE.windup + HOOK_SHOVE.dashTime);
  const dashExpect = 4 + FLOOR_SPEED * HOOK_SHOVE.windup + HOOK_SHOVE.dashDist;
  assert(Math.abs(dashBall.x - dashExpect) < 0.7, 'M5：推过去应冲约 4.5 格');

  const [shoveRed, shoveBlue] = redBlue(8, 6, 12, 6);
  const shove = createSkillCaster();
  fire(shove, shoveRed, 3);
  let shoveHit = false;
  let shoveLeft = HOOK_SHOVE.windup + HOOK_SHOVE.dashTime;
  while (shoveLeft > 1e-9 && !shoveHit) {
    const dt = Math.min(1 / 60, shoveLeft);
    play(shove, shoveRed, [shoveRed, shoveBlue], dt);
    shoveLeft -= dt;
    if (shoveBlue.hp < MAX_HP) {
      shoveHit = true;
      assert(Math.abs(shoveBlue.hp - (MAX_HP - HOOK_SHOVE.damage)) < 1e-6, 'M5：推过去碰敌应伤 22');
      assert(Math.abs(shoveBlue.vx - HOOK_SHOVE.hitPush) < 0.35, 'M5：目标应沿冲刺向初速 12');
      const keep = (HOOK_SHOVE.dashDist / HOOK_SHOVE.dashTime) * HOOK_SHOVE.keepSpeed;
      assert(Math.abs(shoveRed.vx - keep) < 0.8, 'M5：自己应保留 70% 剩余速');
      assert(Math.abs(shoveRed.activeRamRemain - ACTIVE_RAM_WINDOW) < 0.08, 'M5：推中后应开 0.25s 撞窗');
    }
  }
  assert(shoveHit, 'M5：推过去应在冲刺途中碰敌');

  const wallDash = createSkillCaster();
  const wallDashBall = createBallBody({
    x: MAP_WIDTH - 1.4,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    facingX: 1,
  });
  fire(wallDash, wallDashBall, 3);
  advance(wallDash, wallDashBall, [wallDashBall], HOOK_SHOVE.windup + 0.12);
  assert(wallDashBall.x < MAP_WIDTH - 0.3, 'M5：冲刺撞墙应提前结束');
  assert(!wallDash.isDisplacing(), 'M5：撞墙后不应继续冲刺');

  const brake = createSkillCaster();
  const brakeBall = createBallBody({
    x: 8,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    vx: 8,
    facingX: 1,
  });
  fire(brake, brakeBall, 4);
  assert(brake.getWindup() === null, 'M5：急停应即放');
  assert(Math.abs(brake.getCds()[3] - HOOK_BRAKE.cd) < 1e-6, 'M5：急停 CD 应为 12');
  advance(brake, brakeBall, [brakeBall], 0.3);
  const mid = Math.hypot(brakeBall.vx, brakeBall.vy);
  const expectMid = 8 * Math.exp(-FRICTION * HOOK_BRAKE.frictionMul * 0.3);
  assert(Math.abs(mid - expectMid) < 0.15, 'M5：急停期间摩擦应为 ×10');
  let popped = false;
  let popLeft = HOOK_BRAKE.brakeTime - 0.3 + 0.08;
  while (popLeft > 1e-9 && !popped) {
    const dt = Math.min(1 / 60, popLeft);
    play(brake, brakeBall, [brakeBall], dt);
    popLeft -= dt;
    const speed = Math.hypot(brakeBall.vx, brakeBall.vy);
    if (speed > 8) {
      popped = true;
      assert(Math.abs(speed - HOOK_BRAKE.popSpeed) < 0.55, 'M5：急停结束应按朝向 16.5 速弹出');
      assert(brakeBall.activeRamRemain > 0.2, 'M5：弹出后应开主动撞窗');
      assertPopAlongSpear(brakeBall, 1, 0, 'M5：不转向蓄势');
    }
  }
  assert(popped, 'M5：急停结束应弹出');
  assert(HOOK_BRAKE.popSpeed === 16.5, 'M5：蓄势弹出速应为 16.5（约 1.5 倍旧 11）');
  assert(
    HOOK_BRAKE.brakeTime === 0.66 && HOOK_BRAKE.frictionMul === 10 && HOOK_BRAKE.cd === 12,
    'M5：蓄势时长 0.66s / 摩擦 ×10 / CD 12',
  );
  const xPop = brakeBall.x;
  const coast = 0.5;
  advance(brake, brakeBall, [brakeBall], coast);
  const traveled = brakeBall.x - xPop;
  const expectTravel = (HOOK_BRAKE.popSpeed / FRICTION) * (1 - Math.exp(-FRICTION * coast));
  const oldTravel = (11 / FRICTION) * (1 - Math.exp(-FRICTION * coast));
  assert(Math.abs(traveled - expectTravel) < 0.45, 'M5：蓄势弹出 0.5s 位移应随 16.5 速');
  assert(traveled > oldTravel * 1.35, 'M5：蓄势弹出位移应约为旧 11 速的 1.5 倍');

  const steerCaster = createSkillCaster();
  const steerBall = createBallBody({
    x: 8,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    vx: 8,
    facingX: 1,
    facingY: 0,
  });
  fire(steerCaster, steerBall, 4, 1, 0);
  steerBall.hasAim = true;
  steerBall.aimX = 0;
  steerBall.aimY = 1;
  advance(steerCaster, steerBall, [steerBall], 0.4);
  assert(steerBall.vx > 0 && Math.abs(steerBall.vy) < 0.4, 'M5：蓄势期间转向不应改刹车速度方向');
  let steerPopped = false;
  let steerLeft = HOOK_BRAKE.brakeTime - 0.4 + 0.08;
  while (steerLeft > 1e-9 && !steerPopped) {
    const dt = Math.min(1 / 60, steerLeft);
    play(steerCaster, steerBall, [steerBall], dt);
    steerLeft -= dt;
    const speed = Math.hypot(steerBall.vx, steerBall.vy);
    if (speed > 8) {
      steerPopped = true;
      assertPopAlongSpear(steerBall, 0, 1, 'M5：蓄势中转向后弹出');
      assert(Math.abs(steerBall.vx) < 0.5 && steerBall.vy > 8, 'M5：蓄势弹出应沿转向后的枪尖而非起步朝向');
    }
  }
  assert(steerPopped, 'M5：蓄势中转向后仍应弹出');
  assert(Math.abs((steerCaster.getCds()[3] ?? 0) - (HOOK_BRAKE.cd - HOOK_BRAKE.brakeTime)) < 0.15, 'M5：蓄势 CD 仍为 12');

  const liveCtl = createPlayerControl();
  const liveBall = createBallBody({
    x: 8,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    vx: 8,
    facingX: 1,
    facingY: 0,
  });
  controlPlay(liveCtl, liveBall, sample({ skillPress: 4, aimX: 1, aimY: 0 }), 0);
  controlPlay(liveCtl, liveBall, sample({ skillPress: 4, aimX: 1, aimY: 0 }), 1 / 60);
  assert(Math.abs((liveCtl.getSkillCds()[3] ?? 0) - HOOK_BRAKE.cd) < 0.05, 'M5：控制层蓄势 CD 应为 12');
  let livePopped = false;
  let liveLeft = HOOK_BRAKE.brakeTime + 0.08;
  while (liveLeft > 1e-9 && !livePopped) {
    const dt = Math.min(1 / 60, liveLeft);
    controlPlay(liveCtl, liveBall, sample({ aimX: 0, aimY: 1 }), dt);
    liveLeft -= dt;
    const speed = Math.hypot(liveBall.vx, liveBall.vy);
    if (speed > 8 && liveBall.activeRamRemain > 0.2) {
      livePopped = true;
      assertPopAlongSpear(liveBall, 0, 1, 'M5：控制层蓄势转向弹出');
      assert(Math.abs(liveBall.vx) < 0.5 && liveBall.vy > 8, 'M5：控制层弹出应沿当刻枪尖 B 而非起步 A');
    }
  }
  assert(livePopped, 'M5：控制层蓄势转向后应弹出');

  const stillCtl = createPlayerControl();
  const stillBall = createBallBody({
    x: 8,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    vx: 8,
    facingX: 1,
    facingY: 0,
  });
  controlPlay(stillCtl, stillBall, sample({ skillPress: 4, aimX: 1, aimY: 0, hasAim: false }), 0);
  controlPlay(stillCtl, stillBall, sample({ skillPress: 4, aimX: 1, aimY: 0, hasAim: false }), 1 / 60);
  let stillPopped = false;
  let stillLeft = HOOK_BRAKE.brakeTime + 0.08;
  while (stillLeft > 1e-9 && !stillPopped) {
    const dt = Math.min(1 / 60, stillLeft);
    controlPlay(stillCtl, stillBall, sample({ aimX: 1, aimY: 0, hasAim: false }), dt);
    stillLeft -= dt;
    const speed = Math.hypot(stillBall.vx, stillBall.vy);
    if (speed > 8 && stillBall.activeRamRemain > 0.2) {
      stillPopped = true;
      assertPopAlongSpear(stillBall, 1, 0, 'M5：控制层不转向蓄势');
    }
  }
  assert(stillPopped, 'M5：控制层不转向仍应沿起步枪尖弹出');

  const earlyBrake = createSkillCaster();
  const earlyBall = createBallBody({
    x: 8,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    vx: 8,
    facingX: 1,
    facingY: 0,
  });
  fire(earlyBrake, earlyBall, 4, 1, 0);
  advance(earlyBrake, earlyBall, [earlyBall], 0.38);
  assert(Math.hypot(earlyBall.vx, earlyBall.vy) < 4, 'M5：0.38s 时蓄势应已明显减速');
  earlyBrake.handleInput(earlyBall, sample({ skillPress: 4, aimX: 0, aimY: 1 }), [earlyBall]);
  const earlySpd = Math.hypot(earlyBall.vx, earlyBall.vy);
  assert(
    earlySpd >= HOOK_BRAKE.minPopSpeed - 0.1 &&
      earlySpd < HOOK_BRAKE.popSpeed &&
      earlyBall.vy > 11 &&
      earlyBall.activeRamRemain > 0.2,
    'M5：蓄势满 minHoldTime 后再按 4 应按当前瞄准提前弹性弹出并开主动撞窗',
  );

  const cds = createSkillCaster();
  const cdsBall = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1 });
  fire(cds, cdsBall, 4);
  cds.handleInput(cdsBall, sample({ skillPress: 1 }));
  assert(cds.getAimingSlot() === 1, 'M5：四槽 CD 独立，急停后仍可瞄勾');

  const combo = createSkillCaster();
  const [comboRed, comboBlue] = redBlue(8, 6, 12, 6);
  fire(combo, comboRed, 4);
  fire(combo, comboRed, 1, 1, 0, [comboRed, comboBlue]);
  assert(combo.getWindup()?.slot === 1, 'M5：急停后应能接勾前摇');
  advance(combo, comboRed, [comboRed, comboBlue], HOOK_PULL.windup + 0.35);
  fire(combo, comboRed, 2);
  assert(combo.getWindup()?.slot === 2 || combo.isHardBusy(), 'M5：勾后应能接捅');
  advance(combo, comboRed, [comboRed, comboBlue], HOOK_STAB.windup + HOOK_STAB.interval * 2 + 0.05);
  fire(combo, comboRed, 3);
  assert(combo.getWindup()?.slot === 3 || combo.isDisplacing(), 'M5：捅后应能接推过去');

  const ctl = createPlayerControl();
  const [ctlRed] = redBlue(8, 6, 14, 6);
  ctl.tick(ctlRed, sample({ skillPress: 1 }), 0);
  ctl.tick(ctlRed, sample({ confirmRelease: true }), 0);
  assert(ctl.getWindup()?.slot === 1, 'M5：点地确认仍释放当前技能');

  const botBall = createBallBody({
    x: 14,
    y: 6,
    color: 0x3d7cf0,
    label: '蓝',
    team: 'blue',
    facingX: -1,
  });
  const prey = createBallBody({
    x: 10,
    y: 6,
    color: 0xe24a4a,
    label: '红',
    team: 'red',
    facingX: 1,
  });
  const bot = createSimpleBot(botBall, { random: () => 0, hookChance: 1 });
  for (let i = 0; i < 90; i += 1) {
    bot.tick(1 / 60, [prey, botBall], 'playing');
    stepPhysics([prey, botBall], 1 / 60);
    bot.afterPhysics(1 / 60, [prey, botBall], false);
  }
  assert(bot.getCds()[0] > 0, 'M5：近距简化 bot 应偶勾');
  assert(bot.getCds()[1] === 0, 'M5：简化 bot 不应打捅×3 连招');

  const approachBotBall = createBallBody({
    x: 16,
    y: 3,
    color: 0x4f9bff,
    label: '蓝2',
    team: 'blue',
    facingX: -1,
    vx: 0,
  });
  const farPrey = createBallBody({
    x: 4,
    y: 3,
    color: 0xe24a4a,
    team: 'red',
  });
  const approachBot = createSimpleBot(approachBotBall, { random: () => 0.99, hookChance: 0.01 });
  for (let i = 0; i < 120; i += 1) {
    approachBot.tick(1 / 60, [farPrey, approachBotBall], 'playing');
    stepPhysics([farPrey, approachBotBall], 1 / 60);
    approachBot.afterPhysics(1 / 60, [farPrey, approachBotBall], false);
  }
  assert(approachBot.getCds()[2] > 0 || approachBot.getCds()[3] > 0, 'M5：远距简化 bot 应急停或靠近');
  assert(approachBot.getCds()[1] === 0, 'M5：靠近路径也不应使用方向捅');

  const [koRed, koBlue] = redBlue(6, 6, 14, 6);
  const ko = createMatchSession([koRed, koBlue], { countdownSec: 0, playSec: 40 });
  koRed.invincibleRemain = 0;
  koBlue.invincibleRemain = 0;
  koBlue.hp = HOOK_PULL.damage;
  const skillHit = applySkillDamage(koBlue, koRed, HOOK_PULL.damage);
  assert(skillHit !== null && koBlue.hp === 0, 'M5：技能应能击破到 0 血');
  ko.tick(0, skillHit ? [skillHit] : []);
  assert(!koBlue.inPlay, 'M5：技能击破后应离场');
  assert(RESPAWN_SEC === 8, 'M5：回场等待常量应为 8s');
  assert(Math.abs((ko.snapshot().respawns[koBlue.id] ?? 0) - RESPAWN_SEC) < 1e-6, 'M5：击破后回场倒计时 8s');
  ko.tick(RESPAWN_SEC, []);
  assert(koBlue.inPlay && koBlue.hp === koBlue.maxHp, 'M5：8s 后应回场有血');
  assert(koBlue.invincibleRemain >= SPAWN_INVINCIBLE_SEC - 1e-6, 'M5：回场应 2s 无敌');
  stepPhysics([koBlue], 1 / 60);
  assert(Math.hypot(koBlue.vx, koBlue.vy) + 1e-6 >= FLOOR_SPEED - 0.1, 'M5：回场后应可动');
}
