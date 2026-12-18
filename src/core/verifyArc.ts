import { applyEchoMark, createBallBody, type BallBody } from './ballBody';
import { applyCollisionCombat, collisionDamage } from './collisionDamage';
import { BALL_RADIUS, FLOOR_SPEED, MAX_HP, SPEAR_TIP_CD } from './constants';
import { ARC_GRAZE, ARC_MARK, ARC_PHASE, ARC_SIDESTEP, behindEnemyPos } from '../heroes/arcKit';
import { CHAIN_FAIL_CD, CHAIN_HEAL, CHAIN_SHIELD } from '../heroes/chainKit';
import { nextHero } from '../heroes/heroIds';
import { HOOK_PULL } from '../heroes/hookKit';
import { NAIL_ARMOR } from '../heroes/nailKit';
import { RING_FIELD, RING_TRAP } from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { stepPhysics } from './physicsStep';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot, type HookTechId, type TechBranch } from './techIds';
import { resetTrapZones, setTrapZone } from './trapZones';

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

function redBlue(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  redHero: 'arc' | 'hook' = 'arc',
): [BallBody, BallBody] {
  const a = createBallBody({
    x: x0,
    y: y0,
    color: 0xe24a4a,
    label: '红弧',
    team: 'red',
    facingX: 1,
    facingY: 0,
    hero: redHero,
  });
  const b = createBallBody({
    x: x1,
    y: y1,
    color: 0x3d7cf0,
    label: '蓝',
    team: 'blue',
    facingX: -1,
    facingY: 0,
    hero: 'hook',
  });
  return [a, b];
}

function fire(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  slot: SkillSlot,
  roster: readonly BallBody[] = [],
  extra: Partial<ActionSample> = {},
): void {
  caster.handleInput(ball, sample({ skillPress: slot, ...extra }), roster);
  caster.handleInput(ball, sample({ skillPress: slot, ...extra }), roster);
}

function play(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  roster: readonly BallBody[],
  dt: number,
): void {
  caster.tick(ball, dt, roster);
  const phys = stepPhysics(roster, dt);
  caster.afterPhysics(ball, dt, roster, phys.wallHitIds.includes(ball.id));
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

function dropTrapOn(ball: BallBody): void {
  setTrapZone({
    ownerId: 9000 + ball.id,
    ownerTeam: ball.team === 'red' ? 'blue' : 'red',
    x: ball.x,
    y: ball.y,
    radius: RING_TRAP.radius,
    remain: RING_TRAP.duration,
  });
}

import { getArcBeacon, resetTacticalMarkers } from './tacticalMarkers';

/** 闪弧四技能：侧闪三态（背刺/跃信标/雷闪踏步）、掠刃重置枪尖+22、回印雷击+空地雷影信标、虚影穿敌闪斩与困圈禁位移。 */
export function verifyArc(): void {
  resetTrapZones();
  resetTacticalMarkers();
  assert(ARC_SIDESTEP.cd === 7 && ARC_SIDESTEP.windup === 0.15, '闪弧：侧闪应为 CD7 / 前摇0.15');
  assert(ARC_SIDESTEP.fanDeg === 40 && ARC_SIDESTEP.range === 6 && ARC_SIDESTEP.backstabDamage === 14, '闪弧：侧闪应为扇 40° / 距 6 / 背刺14');
  assert(ARC_SIDESTEP.freeDashDist === 3.2 && ARC_SIDESTEP.freeDashCd === 4.5, '闪弧：无目标雷闪踏步应为 3.2 格 / 4.5s CD');
  assert(ARC_GRAZE.cd === 9 && ARC_GRAZE.duration === 8 && ARC_GRAZE.extra === 22, '闪弧：掠刃应为 CD9 / 荼毒 8s / +22');
  assert(ARC_MARK.cd === 11 && ARC_MARK.windup === 0.25 && ARC_MARK.range === 5, '闪弧：标记应为 CD11 / 前摇0.25 / 距5');
  assert(ARC_MARK.duration === 6 && ARC_MARK.openDamage === 14 && ARC_MARK.extra === 28, '闪弧：标记应为 6s / 雷击14 / 引爆28');
  assert(
    ARC_PHASE.cd === 14 && ARC_PHASE.duration === 2.4 && ARC_PHASE.minSpeed === 6 && ARC_PHASE.passDamage === 18,
    '闪弧：虚晃应为 CD14 / 2.4s / 穿敌闪斩18 / 结束速≥6',
  );
  assert(ARC_PHASE.ramWindow === 0.45 && ARC_PHASE.minHoldTime === 0.2, '闪弧：虚晃达标后撞窗应为 0.45s 并支持提前现身');
  assert(nextHero('hook') === 'ring' && nextHero('ring') === 'chain', '闪弧：英雄循环前段钩刺→磁环→链生');
  assert(nextHero('chain') === 'nail' && nextHero('nail') === 'arc', '闪弧：英雄循环应接到钉壳再接到闪弧');
  assert(nextHero('arc') === 'well', '闪弧：英雄循环闪弧后接到井绳');

  const behind = behindEnemyPos(12, 6, -1, 0, BALL_RADIUS, BALL_RADIUS);
  assert(Math.abs(behind.x - (12 + BALL_RADIUS + BALL_RADIUS + ARC_SIDESTEP.behindPad)) < 1e-6, '闪弧：贴背应在敌朝向反侧短距');
  assert(behind.faceX < 0 && Math.abs(behind.faceY) < 1e-6, '闪弧：贴背后应朝向敌人');

  resetTrapZones();
  const step = createSkillCaster('arc');
  const [stepRed, stepBlue] = redBlue(10, 6, 13, 6);
  stepRed.spearCdRemain = 2;
  stepBlue.facingX = -1;
  stepBlue.facingY = 0;
  fire(step, stepRed, 1, [stepRed, stepBlue], { aimX: 1, aimY: 0 });
  assert(step.getWindup()?.slot === 1, '闪弧：侧闪应走 0.15s 前摇');
  assert(step.isDisplacing(), '闪弧：侧闪前摇期间应为位移技');
  assert(Math.abs(step.getCds()[0] - ARC_SIDESTEP.cd) < 1e-6, '闪弧：侧闪命中敌应进 7s CD');
  assert(Math.abs(stepRed.x - 10) < 1e-6, '闪弧：前摇未结束不应瞬移');
  advance(step, stepRed, [stepRed, stepBlue], ARC_SIDESTEP.windup + 0.01);
  const expectBehind = behindEnemyPos(stepBlue.x, stepBlue.y, stepBlue.facingX, stepBlue.facingY, stepRed.radius, stepBlue.radius);
  assert(Math.abs(stepRed.x - expectBehind.x) < 0.25, '闪弧：侧闪应瞬移到敌背后');
  assert(Math.abs(stepBlue.hp - (MAX_HP - ARC_SIDESTEP.backstabDamage)) < 1e-5, '闪弧：侧闪绕背应造成 14 点背刺伤');
  assert(stepRed.facingX < 0, '闪弧：侧闪落地后应朝向敌人');
  assert(Math.hypot(stepRed.vx, stepRed.vy) >= ARC_SIDESTEP.minChaseSpeed - 0.35, '闪弧：侧闪落地应赋予保底追击初速');
  assert(stepRed.activeRamRemain === 0, '闪弧：基础侧闪落地不白送主动撞窗（归 1A 解锁）');
  assert(!step.isDisplacing(), '闪弧：侧闪结束后应解除位移');

  // 1A「伏雷侧闪」：绕背后开启主动撞窗并额外 +10 背刺伤
  const stepA = createSkillCaster('arc', { techs: withTech('arcStep', 'a') });
  const [stepARed, stepABlue] = redBlue(10, 6, 13, 6);
  stepARed.spearCdRemain = 2;
  stepABlue.facingX = -1;
  fire(stepA, stepARed, 1, [stepARed, stepABlue], { aimX: 1, aimY: 0 });
  advance(stepA, stepARed, [stepARed, stepABlue], ARC_SIDESTEP.windup + 0.01);
  assert(
    stepARed.activeRamRemain > 0.3 && Math.abs(stepABlue.hp - (MAX_HP - ARC_SIDESTEP.backstabDamage - 10)) < 1e-5,
    '闪弧：1A 侧闪落地应开主动撞窗并额外 +10 背刺伤',
  );

  // 基础侧闪空地无目标且无信标时：空放进半冷不免费瞬移；1B「双影连闪」解锁 3.2 格雷闪踏步（4.5s 短 CD）
  resetTrapZones();
  resetTacticalMarkers();
  const baseMissStep = createSkillCaster('arc');
  const [baseFlashMiss] = redBlue(18, 6, 26, 6);
  const baseMissY = baseFlashMiss.y;
  fire(baseMissStep, baseFlashMiss, 1, [baseFlashMiss], { aimX: 0, aimY: 1 });
  assert(
    Math.abs(baseMissStep.getCds()[0] - 2.5) < 1e-5 && Math.abs(baseFlashMiss.y - baseMissY) < 1e-5,
    '闪弧：基础侧闪扇内无敌时不应免费空地瞬移',
  );

  const missStep = createSkillCaster('arc', { techs: withTech('arcStep', 'b') });
  const [flashMiss] = redBlue(18, 6, 26, 6);
  const missY = flashMiss.y;
  fire(missStep, flashMiss, 1, [flashMiss], { aimX: 0, aimY: 1 });
  assert(Math.abs(missStep.getCds()[0] - ARC_SIDESTEP.freeDashCd) < 1e-6, '闪弧：1B 侧闪空地雷闪踏步应进 4.5s 短 CD');
  assert(missStep.getWindup()?.slot === 1, '闪弧：1B 雷闪踏步应走 0.15s 前摇');
  advance(missStep, flashMiss, [flashMiss], ARC_SIDESTEP.windup + 0.02);
  assert(flashMiss.y > missY + 2.8, '闪弧：1B 雷闪踏步应沿朝向瞬移约 3.2 格');

  resetTrapZones();
  const graze = createSkillCaster('arc');
  const [grazeRed, grazeBlue] = redBlue(10 - BALL_RADIUS * 1.1, 6, 10 + BALL_RADIUS * 1.1, 6);
  grazeRed.spearCdRemain = 1.1;
  fire(graze, grazeRed, 2, [grazeRed, grazeBlue]);
  assert(Math.abs(graze.getCds()[1] - ARC_GRAZE.cd) < 1e-6, '闪弧：掠刃应即放进 9s CD');
  assert(grazeRed.grazeRemain > ARC_GRAZE.duration - 0.05, '闪弧：掠刃应给自己荼毒 8s');
  assert(grazeRed.spearCdRemain === 0, '闪弧：掠刃开启瞬间应立即重置枪尖冷却');

  grazeRed.vx = 8;
  grazeBlue.vx = -8;
  const before = grazeBlue.hp;
  const hits = applyCollisionCombat(grazeRed, grazeBlue, 1, 0, 16);
  const raw = collisionDamage(16);
  const spear = hits.find((h) => h.victimId === grazeBlue.id);
  assert(!!spear, '闪弧：荼毒下枪尖仍应成功掉血');
  assert(Math.abs((spear?.damage ?? 0) - (raw + ARC_GRAZE.extra)) < 1e-6, '闪弧：成功枪尖应 +22');
  assert(Math.abs(grazeBlue.hp - (before - raw - ARC_GRAZE.extra)) < 0.08, '闪弧：荼毒加伤应加在那一次戳上');
  assert(grazeRed.grazeRemain === 0, '闪弧：触发后应清毒');
  assert(grazeRed.spearCdRemain > SPEAR_TIP_CD - 0.05, '闪弧：荼毒加伤仍走枪尖 1.5s CD');

  resetTrapZones();
  const [cdRed, cdBlue] = redBlue(10 - BALL_RADIUS * 1.1, 6, 10 + BALL_RADIUS * 1.1, 6);
  cdRed.grazeRemain = 8;
  cdRed.spearCdRemain = 0.5;
  cdRed.vx = 8;
  cdBlue.vx = -8;
  const blockedHp = cdBlue.hp;
  applyCollisionCombat(cdRed, cdBlue, 1, 0, 16);
  assert(Math.abs(cdBlue.hp - blockedHp) < 1e-6, '闪弧：枪尖 CD 中不应掉血也不吃荼毒');
  assert(cdRed.grazeRemain > 7.9, '闪弧：枪尖 CD 中不应消耗荼毒');

  resetTrapZones();
  const mark = createSkillCaster('arc');
  const [markRed, markBlue] = redBlue(8, 6, 12.2, 6);
  fire(mark, markRed, 3, [markRed, markBlue]);
  assert(mark.getWindup()?.slot === 3, '闪弧：标记回响应走 0.25s 前摇');
  assert(Math.abs(mark.getCds()[2] - ARC_MARK.cd) < 1e-6, '闪弧：标记回响应进 11s CD');
  advance(mark, markRed, [markRed, markBlue], 0.23);
  assert(markBlue.echoMarkRemain === 0 && markBlue.hp === MAX_HP, '闪弧：标记前摇未结束不应上印或出伤');
  advance(mark, markRed, [markRed, markBlue], 0.05);
  assert(markBlue.echoMarkRemain > ARC_MARK.duration - 0.1, '闪弧：距≤5 应上标记');
  assert(Math.abs(markBlue.hp - (MAX_HP - ARC_MARK.openDamage)) < 1e-5, '闪弧：回印落印应立即造成 14 点雷击伤害');

  const hpAfterMark = markBlue.hp;
  markRed.activeRamRemain = 0.25;
  markRed.vx = 5;
  markBlue.vx = -5;
  const ramHits = applyCollisionCombat(markRed, markBlue, 1, 0, 10, 10, 0);
  const bonus = ramHits.find((h) => Math.abs(h.damage - ARC_MARK.extra) < 1e-6);
  assert(!!bonus, '闪弧：标记后主动撞应额外 28');
  assert(markBlue.echoMarkRemain === 0, '闪弧：额外伤后应清标记');
  assert(markBlue.hp < hpAfterMark - 13, '闪弧：额外伤应扣在目标上');

  resetTrapZones();
  const [markGRed, markGBlue] = redBlue(10, 6, 10 + BALL_RADIUS * 2.2, 6);
  applyEchoMark(markGBlue, ARC_MARK.duration, markGRed.id);
  markGRed.spearCdRemain = 1.0;
  markGRed.activeRamRemain = 0;
  applyCollisionCombat(markGRed, markGBlue, 1, 0, 7, 0, 7);
  assert(markGBlue.echoMarkRemain > 0, '闪弧：无主动撞且枪尖冷却中的普通擦碰不应误触回印');
  markGRed.spearCdRemain = 0;
  markGRed.grazeRemain = 2;
  markGRed.vx = 6;
  const pokeHits = applyCollisionCombat(markGRed, markGBlue, 1, 0, 7, 7, 0);
  assert(markGBlue.echoMarkRemain === 0 && pokeHits.some((h) => Math.abs(h.damage - ARC_MARK.extra) < 1e-6), '闪弧：枪尖刺中（含掠刃毒刺）应能引爆回印 +28');

  // 基础回印空放不布信标；3B「雷影信标」解锁距>5 空放布下信标并支持 1·侧闪跃迁
  resetTrapZones();
  resetTacticalMarkers();
  const baseMiss = createSkillCaster('arc');
  const [baseMissRed, baseMissBlue] = redBlue(8, 6, 18, 6);
  fire(baseMiss, baseMissRed, 3, [baseMissRed, baseMissBlue], { aimX: 1, aimY: 0 });
  advance(baseMiss, baseMissRed, [baseMissRed, baseMissBlue], ARC_MARK.windup + 0.03);
  assert(!getArcBeacon(baseMissRed.id), '闪弧：基础回印空放不布下雷影信标（归 3B 解锁）');

  const miss = createSkillCaster('arc', { techs: withTech('arcMark', 'b') });
  const [missRed, missBlue] = redBlue(8, 6, 18, 6);
  fire(miss, missRed, 3, [missRed, missBlue], { aimX: 1, aimY: 0 });
  advance(miss, missRed, [missRed, missBlue], ARC_MARK.windup + 0.03);
  assert(missBlue.echoMarkRemain === 0, '闪弧：距>5 远敌不应直接上标记');
  const beacon = getArcBeacon(missRed.id);
  assert(!!beacon && miss.getCds()[2] <= ARC_MARK.beaconCd + 1e-5, '闪弧：3B 周围无敌时回印应布下雷影信标（8s CD）');
  fire(miss, missRed, 1, [missRed, missBlue], { aimX: 0, aimY: 1 });
  assert(Math.abs(miss.getCds()[0] - ARC_SIDESTEP.beaconBlinkCd) < 1e-5, '闪弧：有信标时侧闪应进入 5s 跃迁 CD');
  advance(miss, missRed, [missRed, missBlue], ARC_SIDESTEP.windup + 0.03);
  assert(!getArcBeacon(missRed.id) && missRed.x > 11.8, '闪弧：侧闪应消耗雷影信标并瞬移至信标坐标');
  resetTacticalMarkers();

  // 基础虚影仅做纯穿体无碰撞（不带穿敌闪斩、结束不白送主动撞窗）；4A 解锁现身开撞窗，4B 解锁穿敌雷影闪斩
  resetTrapZones();
  const basePhase = createSkillCaster('arc');
  const [basePhaseRed, basePhaseBlue] = redBlue(10, 6, 10.35, 6);
  basePhaseRed.vx = 7;
  basePhaseBlue.vx = -7;
  fire(basePhase, basePhaseRed, 4, [basePhaseRed, basePhaseBlue]);
  assert(Math.abs(basePhase.getCds()[3] - ARC_PHASE.cd) < 1e-6, '闪弧：虚晃应即放进 14s CD');
  assert(basePhase.isDisplacing(), '闪弧：虚晃应为位移技');
  assert(basePhaseRed.phaseRemain > ARC_PHASE.duration - 0.05, '闪弧：虚晃应开无碰撞窗');
  advance(basePhase, basePhaseRed, [basePhaseRed, basePhaseBlue], 0.2);
  assert(basePhaseRed.hp === MAX_HP && basePhaseBlue.hp === MAX_HP, '闪弧：基础虚影纯穿体不自损也不附送穿敌斩（归 4B）');
  advance(basePhase, basePhaseRed, [basePhaseRed, basePhaseBlue], ARC_PHASE.duration - 0.2 + 0.03);
  assert(basePhaseRed.phaseRemain === 0 && basePhaseRed.activeRamRemain === 0, '闪弧：基础虚影结束不白送撞窗（归 4A）');

  resetTrapZones();
  const phaseB = createSkillCaster('arc', { techs: withTech('arcPhase', 'b') });
  const [phaseRed, phaseBlue] = redBlue(10, 6, 10.35, 6);
  phaseRed.vx = 7;
  phaseBlue.vx = -7;
  fire(phaseB, phaseRed, 4, [phaseRed, phaseBlue]);
  advance(phaseB, phaseRed, [phaseRed, phaseBlue], 0.2);
  assert(
    phaseRed.hp === MAX_HP && phaseRed.vx > 7.2 && Math.abs(phaseBlue.hp - (MAX_HP - ARC_PHASE.passDamage)) < 1e-5,
    '闪弧：4B 虚影穿敌应对穿过的敌骑造成一次 18 点雷影闪斩并提速',
  );

  resetTrapZones();
  const phaseA = createSkillCaster('arc', { techs: withTech('arcPhase', 'a') });
  const [phaseARed] = redBlue(10, 6, 16, 6);
  phaseARed.vx = 7;
  fire(phaseA, phaseARed, 4, [phaseARed]);
  advance(phaseA, phaseARed, [phaseARed], ARC_PHASE.duration + 0.03);
  assert(
    phaseARed.phaseRemain === 0 && phaseARed.activeRamRemain > 0.35 && phaseARed.activeRamRemain <= ARC_PHASE.ramWindow + 1e-6,
    '闪弧：4A 结束速度≥6 应开 0.45s 撞窗',
  );

  resetTrapZones();
  const earlyPhase = createSkillCaster('arc', { techs: withTech('arcPhase', 'a') });
  const [earlyRed] = redBlue(10, 6, 16, 6);
  earlyRed.vx = 3;
  fire(earlyPhase, earlyRed, 4, [earlyRed]);
  advance(earlyPhase, earlyRed, [earlyRed], 0.3);
  assert(earlyRed.phaseRemain > 1.9, '闪弧：0.3s 时仍在虚影中');
  earlyPhase.handleInput(earlyRed, sample({ skillPress: 4, aimX: 1, aimY: 0 }), [earlyRed]);
  assert(earlyRed.phaseRemain === 0 && !earlyPhase.isDisplacing(), '闪弧：二段按 4 应立即提前现身');
  assert(Math.hypot(earlyRed.vx, earlyRed.vy) >= ARC_PHASE.minSpeed - 1e-6, '闪弧：二段提前现身应提速至 ≥6');
  assert(earlyRed.activeRamRemain > 0.4, '闪弧：4A 二段提前现身应开 0.45s 主动撞窗');

  resetTrapZones();
  const slowPhase = createSkillCaster('arc');
  const [slowRed] = redBlue(10, 6, 16, 6);
  slowRed.vx = 4;
  slowRed.vy = 0;
  fire(slowPhase, slowRed, 4, [slowRed]);
  advance(slowPhase, slowRed, [slowRed], ARC_PHASE.duration + 0.03);
  assert(slowRed.activeRamRemain === 0, '闪弧：结束速度<6 不应开撞窗');

  resetTrapZones();
  const trapStep = createSkillCaster('arc');
  const [trapRed] = redBlue(10, 6, 16, 6);
  dropTrapOn(trapRed);
  const y0 = trapRed.y;
  fire(trapStep, trapRed, 1, [trapRed], { aimX: 0, aimY: 1 });
  assert(Math.abs(trapStep.getCds()[0] - RING_TRAP.punishCd) < 0.05, '闪弧：困圈内侧移闪应失败并进 2s 短 CD');
  advance(trapStep, trapRed, [trapRed], 0.2);
  assert(Math.abs(trapRed.y - y0) < 1e-6, '闪弧：困圈内侧移闪不应横移');
  assert(!trapStep.isDisplacing(), '闪弧：困圈内侧移闪不应进入位移');

  resetTrapZones();
  const trapPhase = createSkillCaster('arc');
  const [trapP] = redBlue(10, 6, 16, 6);
  dropTrapOn(trapP);
  fire(trapPhase, trapP, 4, [trapP]);
  assert(Math.abs(trapPhase.getCds()[3] - RING_TRAP.punishCd) < 0.05, '闪弧：困圈内虚晃应失败并进 2s 短 CD');
  assert(trapP.phaseRemain === 0, '闪弧：困圈内虚晃不应进入无碰撞');
  assert(!trapPhase.isDisplacing(), '闪弧：困圈内虚晃不应进入位移');

  resetTrapZones();
  const grazeOk = createSkillCaster('arc');
  const [okRed] = redBlue(10, 6, 16, 6);
  dropTrapOn(okRed);
  fire(grazeOk, okRed, 2, [okRed]);
  assert(Math.abs(grazeOk.getCds()[1] - ARC_GRAZE.cd) < 1e-6, '闪弧：困圈内仍可放掠刃');
  assert(okRed.grazeRemain > 7.9, '闪弧：困圈内掠刃仍应上荼毒');

  resetTrapZones();
  const hookKeep = createSkillCaster('hook');
  const [hookRed, hookBlue] = redBlue(8, 6, 13, 6, 'hook');
  fire(hookKeep, hookRed, 1, [hookRed, hookBlue]);
  advance(hookKeep, hookRed, [hookRed, hookBlue], HOOK_PULL.windup + 0.03);
  assert(Math.abs(hookBlue.hp - (MAX_HP - HOOK_PULL.damage)) < 1e-6, '闪弧：钩刺 kit 不应被拆坏');
  assert(Math.hypot(hookRed.vx, hookRed.vy) + 1e-6 >= FLOOR_SPEED - 0.2, '闪弧：钩刺勾飞仍可动');

  resetTrapZones();
  const ringKeep = createSkillCaster('ring');
  const ringRed = createBallBody({ x: 10, y: 6, color: 0xe24a4a, team: 'red', facingX: 1, hero: 'ring' });
  fire(ringKeep, ringRed, 1, [ringRed]);
  assert(Math.abs(ringKeep.getCds()[0] - RING_FIELD.cd) < 1e-6, '闪弧：磁环 kit 不应被拆坏');
  assert(ringRed.fieldRemain > RING_FIELD.duration - 0.05, '闪弧：磁环磁场仍应即放');

  resetTrapZones();
  const chainKeep = createSkillCaster('chain');
  const chainRed = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1, hero: 'chain' });
  const chainBlue = createBallBody({ x: 11, y: 6, color: 0x3d7cf0, team: 'blue', facingX: -1, hero: 'hook' });
  fire(chainKeep, chainRed, 2, [chainRed, chainBlue]);
  assert(Math.abs(chainKeep.getCds()[1] - CHAIN_SHIELD.cd) < 1e-6, '闪弧：链生 kit 不应被拆坏');
  assert(chainRed.leechRemain > CHAIN_SHIELD.duration - 0.1, '闪弧：链生盾脉仍应贴敌吸血');
  assert(CHAIN_HEAL.cd === 10 && CHAIN_FAIL_CD === 2, '闪弧：链生愈链数值不应被改');

  resetTrapZones();
  const nailKeep = createSkillCaster('nail');
  const nailRed = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1, hero: 'nail', hp: 70 });
  fire(nailKeep, nailRed, 1, [nailRed]);
  assert(Math.abs(nailKeep.getCds()[0] - NAIL_ARMOR.cd) < 1e-6, '闪弧：钉壳 kit 不应被拆坏');
  assert(nailRed.armorRemain > 1.45, '闪弧：钉壳叠甲仍应即放');

  resetTrapZones();
  resetTacticalMarkers();
}
