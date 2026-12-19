import { createBallBody, type BallBody } from './ballBody';
import { FLOOR_SPEED, MAX_HP } from './constants';
import { ARC_SIDESTEP } from '../heroes/arcKit';
import { CHAIN_HEAL } from '../heroes/chainKit';
import { nextHero } from '../heroes/heroIds';
import { HOOK_PULL } from '../heroes/hookKit';
import { NAIL_ARMOR } from '../heroes/nailKit';
import { RING_FIELD, RING_TRAP } from '../heroes/ringKit';
import {
  WELL_BLAST,
  WELL_REEL,
  WELL_STAKE,
  WELL_SWAP,
  dropSpeedOneTier,
  nextSpeedTier,
} from '../heroes/wellKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { stepPhysics } from './physicsStep';
import { listBoomFlashes, resetBoomFlashes } from './boomFlashes';
import { getStake, listStakes, placeStake, resetStakes } from './ropeStakes';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot, type HookTechId, type TechBranch } from './techIds';
import { resetTrapZones, setTrapZone } from './trapZones';
import { ULT_ENERGY_MAX } from './ultEnergy';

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
  redHero: 'well' | 'hook' | 'arc' = 'well',
): [BallBody, BallBody] {
  const a = createBallBody({
    x: x0,
    y: y0,
    color: 0xe24a4a,
    label: '红井',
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

/** 井绳四技能：索爆四脉冲双心交叠、换位敌/桩双态、索桩砸地震伤+敌撞木刺反震、回索定身/顺索急掠/无桩猎马套索。 */
export function verifyWell(): void {
  resetTrapZones();
  resetStakes();
  resetBoomFlashes();
  assert(WELL_BLAST.cd === 11 && WELL_BLAST.windup === 0.2, '井绳：索爆应为 CD11 / 前摇0.2');
  assert(WELL_BLAST.pulses === 4 && WELL_BLAST.interval === 0.35, '井绳：索爆应为 4 脉冲 / 间隔0.35');
  assert(WELL_BLAST.radius === 3.1 && WELL_BLAST.damage === 14, '井绳：索爆应为半径3.1 / 伤14');
  assert(WELL_SWAP.cd === 12 && WELL_SWAP.failCd === 2 && WELL_SWAP.windup === 0.25 && WELL_SWAP.range === 5.8, '井绳：换位应为 CD12 / 空放2 / 前摇0.25 / 距5.8');
  assert(WELL_SWAP.damage === 24 && WELL_SWAP.speedKeep === 0.5 && WELL_SWAP.stakeSwapCd === 8, '井绳：换位应为伤24 / 速度50% / 换桩CD8');
  assert(WELL_STAKE.cd === 12 && WELL_STAKE.windup === 0.3 && WELL_STAKE.range === 6 && WELL_STAKE.slamDamage === 20, '井绳：弹索桩应为 CD12 / 前摇0.3 / 距6 / 砸地20');
  assert(WELL_STAKE.duration === 7 && WELL_STAKE.enemyBounceDamage === 12, '井绳：弹索桩应持续 7s 且敌撞刺伤 12');
  assert(WELL_REEL.cd === 9 && WELL_REEL.width === 1 && WELL_REEL.bodyPad === 0.55 && WELL_REEL.damage === 22, '井绳：收索应为 CD9 / 宽1+身位0.55 / 伤22');
  assert(WELL_REEL.duration === 2 && WELL_REEL.whipDamage === 20, '井绳：收索硬根应为 2s，无桩套索鞭击 20');
  assert(nextHero('hook') === 'ring' && nextHero('ring') === 'chain', '井绳：英雄循环前段钩刺→磁环→链生');
  assert(nextHero('chain') === 'nail' && nextHero('nail') === 'arc', '井绳：英雄循环应接到钉壳再接到闪弧');
  assert(nextHero('arc') === 'well' && nextHero('well') === 'mirror', '井绳：英雄循环闪弧→井绳→镜卫');
  assert(
    nextHero('mirror') === 'quake' &&
      nextHero('quake') === 'gale' &&
      nextHero('gale') === 'prism' &&
      nextHero('prism') === 'hook',
    '井绳：英雄循环镜卫→震锤→风镰→折星→钩刺',
  );
  assert(nextSpeedTier(9) === 8 && nextSpeedTier(8) === 5, '井绳：9 降到 8、8 降到 5');
  assert(nextSpeedTier(5) === FLOOR_SPEED && nextSpeedTier(2.5) === 0.4, '井绳：5 降到保底、保底降到爬行');
  const tierBall = { vx: 8, vy: 0 };
  dropSpeedOneTier(tierBall);
  assert(Math.abs(tierBall.vx - 5) < 1e-6, '井绳：降速一档 8→5');

  resetTrapZones();
  resetStakes();
  resetBoomFlashes();
  const miss = createSkillCaster('well');
  const [missRed, missBlue] = redBlue(8, 6, 16, 6);
  fire(miss, missRed, 1, [missRed, missBlue]);
  assert(miss.getAimingSlot() === 0, '井绳：索爆无目标也应释放');
  assert(Math.abs(miss.getCds()[0] - WELL_BLAST.cd) < 1e-6, '井绳：索爆无目标仍应进 11s CD');
  assert(miss.getAimHint?.()?.stage !== 2, '井绳：索爆不应进入两段锁定');
  assert(!miss.isDisplacing(), '井绳：索爆不是位移技');
  assert(missBlue.hp === MAX_HP, '井绳：圈外敌人不应吃到索爆');

  resetTrapZones();
  resetStakes();
  resetBoomFlashes();
  const blast = createSkillCaster('well');
  const [blastRed, blastBlue] = redBlue(8, 6, 10.6, 6);
  const blastAlly = createBallBody({
    x: 8.8,
    y: 6.4,
    color: 0xe24a4a,
    label: '红友',
    team: 'red',
    facingX: 1,
    hero: 'hook',
  });
  const farBlue = createBallBody({
    x: 12.5,
    y: 6,
    color: 0x3d7cf0,
    label: '远蓝',
    team: 'blue',
    facingX: -1,
    hero: 'hook',
  });
  for (const ball of [blastRed, blastBlue, blastAlly, farBlue]) {
    ball.vx = 0;
    ball.vy = 0;
  }
  fire(blast, blastRed, 1, [blastRed, blastBlue, blastAlly, farBlue]);
  assert(blast.getWindup()?.slot === 1, '井绳：索爆应走 0.2s 前摇');
  assert(Math.abs(blast.getCds()[0] - WELL_BLAST.cd) < 1e-6, '井绳：索爆应进 11s CD');
  assert(!blast.isDisplacing(), '井绳：索爆前摇期间不应算位移');
  assert(blast.isHardBusy(), '井绳：索爆前摇期间应占手');
  assert(blastBlue.hp === MAX_HP, '井绳：索爆前摇未结束不应出伤');
  blast.tick(blastRed, WELL_BLAST.windup + 0.01, [blastRed, blastBlue, blastAlly, farBlue]);
  assert(Math.abs(blastBlue.hp - (MAX_HP - WELL_BLAST.damage)) < 1e-6, '井绳：索爆第一脉冲应打 14 伤（覆盖 2.6 格马身圈）');
  assert(blastAlly.hp === MAX_HP, '井绳：索爆不应打友军');
  assert(farBlue.hp === MAX_HP, '井绳：半径外敌人不应吃第一脉冲');
  assert(Math.abs(blastRed.x - 8) < 1e-6 && Math.abs(blastRed.y - 6) < 1e-6, '井绳：索爆不应把自己打飞');
  blast.tick(blastRed, WELL_BLAST.interval, [blastRed, blastBlue, blastAlly, farBlue]);
  assert(Math.abs(blastBlue.hp - (MAX_HP - WELL_BLAST.damage * 2)) < 1e-6, '井绳：索爆第二脉冲应再打 14');
  blast.tick(blastRed, WELL_BLAST.interval, [blastRed, blastBlue, blastAlly, farBlue]);
  assert(Math.abs(blastBlue.hp - (MAX_HP - WELL_BLAST.damage * 3)) < 1e-6, '井绳：索爆第三脉冲应再打 14');
  blast.tick(blastRed, WELL_BLAST.interval, [blastRed, blastBlue, blastAlly, farBlue]);
  assert(Math.abs(blastBlue.hp - (MAX_HP - WELL_BLAST.damage * 4)) < 1e-6, '井绳：索爆四脉冲共 56 伤');
  assert(blastAlly.hp === MAX_HP, '井绳：四脉冲仍不应打友军');
  assert(farBlue.hp === MAX_HP, '井绳：半径外敌人四脉冲都不应中');
  assert(!blast.isHardBusy(), '井绳：四脉冲结束后应放手');

  resetTrapZones();
  resetStakes();
  resetBoomFlashes();
  const pegBlast = createSkillCaster('well');
  const [pegRed, pegNear] = redBlue(8, 6, 9.4, 6);
  const pegFar = createBallBody({
    x: 14,
    y: 6.6,
    color: 0x3d7cf0,
    label: '桩蓝',
    team: 'blue',
    facingX: -1,
    hero: 'hook',
  });
  for (const ball of [pegRed, pegNear, pegFar]) {
    ball.vx = 0;
    ball.vy = 0;
  }
  placeStake(pegRed, 14, 6);
  fire(pegBlast, pegRed, 1, [pegRed, pegNear, pegFar]);
  pegBlast.tick(pegRed, WELL_BLAST.windup + 0.01, [pegRed, pegNear, pegFar]);
  assert(Math.abs(pegNear.hp - (MAX_HP - WELL_BLAST.damage)) < 1e-6, '井绳：有桩时自身圈仍应炸');
  assert(Math.abs(pegFar.hp - (MAX_HP - WELL_BLAST.damage)) < 1e-6, '井绳：有桩时第一脉冲也应炸桩');
  assert(!!getStake(pegRed.id), '井绳：第一脉冲后桩应还在');
  pegBlast.tick(pegRed, WELL_BLAST.interval * 3 + 0.02, [pegRed, pegNear, pegFar]);
  assert(Math.abs(pegNear.hp - (MAX_HP - WELL_BLAST.damage * 4)) < 1e-6, '井绳：自身圈应炸满 4 次');
  assert(Math.abs(pegFar.hp - (MAX_HP - WELL_BLAST.damage * 4)) < 1e-6, '井绳：桩应同步炸满 4 次');
  assert(!!getStake(pegRed.id), '井绳：四脉冲结束后仍保留索桩供回索连招');
  fire(pegBlast, pegRed, 4, [pegRed, pegNear, pegFar]);
  assert(pegNear.pinLocked && Math.abs(pegBlast.getCds()[3] - WELL_REEL.cd) < 1e-6, '井绳：索爆后应可直接衔接 4·回索定身');

  resetTrapZones();
  resetStakes();
  const swapMiss = createSkillCaster('well');
  const [swapMissRed, swapMissBlue] = redBlue(8, 6, 16, 6);
  fire(swapMiss, swapMissRed, 2, [swapMissRed, swapMissBlue]);
  assert(Math.abs(swapMiss.getCds()[1] - WELL_SWAP.failCd) < 1e-6, '井绳：无敌且无桩时换位空放应进 2s 短 CD');

  // 基础换位无近敌时不换桩；2B「虚晃定桩」解锁与 12 格内己方索桩远距换位（8s CD）并震伤落点敌人
  const baseStakeSwap = createSkillCaster('well');
  const [bssRed, bssBlue] = redBlue(6, 6, 14.5, 6);
  placeStake(bssRed, 14, 6);
  fire(baseStakeSwap, bssRed, 2, [bssRed, bssBlue]);
  assert(Math.abs(baseStakeSwap.getCds()[1] - WELL_SWAP.failCd) < 1e-6 && Math.abs(bssRed.x - 6) < 1e-5, '井绳：基础换位不与索桩互换（归 2B 解锁）');
  resetStakes();

  const stakeSwap = createSkillCaster('well', { techs: withTech('wellSwap', 'b') });
  const [ssRed, ssBlue] = redBlue(6, 6, 14.5, 6);
  placeStake(ssRed, 14, 6);
  fire(stakeSwap, ssRed, 2, [ssRed, ssBlue]);
  assert(Math.abs(stakeSwap.getCds()[1] - WELL_SWAP.stakeSwapCd) < 1e-6, '井绳：2B 与己方索桩换位应进 8s 短 CD');
  stakeSwap.tick(ssRed, WELL_SWAP.windup + 0.02, [ssRed, ssBlue]);
  assert(
    Math.abs(ssRed.x - 14) < 0.2 &&
      Math.abs((getStake(ssRed.id)?.x ?? 0) - 6) < 0.2 &&
      Math.abs(ssBlue.hp - (MAX_HP - WELL_SWAP.stakeSwapDamage)) < 1e-5,
    '井绳：2B 无近敌时易位应与索桩互换位置并震伤落点敌军',
  );
  resetStakes();

  const swap = createSkillCaster('well');
  const [swapRed, swapBlue] = redBlue(8, 6, 12, 6);
  swapRed.vx = 6;
  swapRed.vy = 0;
  swapBlue.vx = -4;
  swapBlue.vy = 2;
  fire(swap, swapRed, 2, [swapRed, swapBlue]);
  assert(swap.getWindup()?.slot === 2, '井绳：换位应走 0.25s 前摇');
  assert(Math.abs(swap.getCds()[1] - WELL_SWAP.cd) < 1e-6, '井绳：换位应进 12s CD');
  assert(swap.isDisplacing(), '井绳：换位前摇期间应为位移技');
  swap.tick(swapRed, WELL_SWAP.windup + 0.01, [swapRed, swapBlue]);
  assert(Math.abs(swapRed.x - 12) < 0.12 && Math.abs(swapBlue.x - 8) < 0.12, '井绳：换位应交换位置');
  assert(Math.abs(swapRed.vx + 2) < 1e-6 && Math.abs(swapRed.vy - 1) < 1e-6, '井绳：自己应拿到对方速度的 50%');
  assert(Math.abs(swapBlue.vx - 3) < 1e-6 && Math.abs(swapBlue.vy) < 1e-6, '井绳：对方应拿到自己速度的 50%');
  assert(Math.abs(swapBlue.hp - (MAX_HP - WELL_SWAP.damage)) < 1e-6, '井绳：换位应打 24 伤');
  assert(swapRed.activeRamRemain === 0, '井绳：基础换位不再白送主动撞窗（归 2A 解锁）');

  // 基础索桩仅做纯粹立桩阻挡；3A「烈火共振桩」解锁落桩砸地爆炸推开
  resetTrapZones();
  resetStakes();
  const baseStake = createSkillCaster('well');
  const [baseStakeRed, baseSlamVictim] = redBlue(8, 6, 13.8, 7.5);
  fire(baseStake, baseStakeRed, 3, [baseStakeRed, baseSlamVictim], { pointerX: 12, pointerY: 6, hasPointer: true });
  assert(baseStake.getWindup()?.slot === 3, '井绳：弹索桩应走 0.3s 前摇');
  assert(Math.abs(baseStake.getCds()[2] - WELL_STAKE.cd) < 1e-6, '井绳：弹索桩应进 12s CD');
  advance(baseStake, baseStakeRed, [baseStakeRed, baseSlamVictim], WELL_STAKE.windup + 0.02);
  const peg = getStake(baseStakeRed.id);
  assert(!!peg && Math.abs(peg.x - 12) < 0.05 && Math.abs(peg.y - 6) < 0.05, '井绳：应在落点投出桩');
  assert(baseSlamVictim.hp === MAX_HP, '井绳：基础索桩砸地不免费爆炸（归 3A 解锁）');
  assert(peg !== null && peg.remain > 4.6, '井绳：桩应持续约 7s');
  placeStake(baseStakeRed, 14, 6);
  assert(listStakes().length === 1, '井绳：同时仅 1 桩');
  assert(Math.abs((getStake(baseStakeRed.id)?.x ?? 0) - 14) < 1e-6, '井绳：新桩应替换旧桩');

  resetStakes();
  const stakeA = createSkillCaster('well', { techs: withTech('wellStake', 'a') });
  const [stakeARed, slamVictim] = redBlue(8, 6, 13.8, 7.5);
  fire(stakeA, stakeARed, 3, [stakeARed, slamVictim], { pointerX: 12, pointerY: 6, hasPointer: true });
  advance(stakeA, stakeARed, [stakeARed, slamVictim], WELL_STAKE.windup + 0.02);
  assert(slamVictim.hp <= MAX_HP - 28 + 1e-5, '井绳：3A 索桩砸地应对落点 2.7 格内敌人造成 ≥28 震伤与烈火灼烧');

  // 3B「绞盘缠马桩」不再抄袭友军弹板，改为 3.0 格拖曳降速 + 敌骑撞桩 20 伤定身并返还【回索】3s 冷却
  resetTrapZones();
  resetStakes();
  const bounce = createSkillCaster('well', { techs: withTech('wellStake', 'b') });
  const [bounceRed, bounceFoe] = redBlue(8, 6, 16, 6);
  const bounceAlly = createBallBody({
    x: 10.1,
    y: 6,
    vx: 6,
    vy: 0,
    color: 0xe24a4a,
    team: 'red',
    hero: 'hook',
  });
  fire(bounce, bounceRed, 3, [bounceRed, bounceAlly, bounceFoe], { pointerX: 11, pointerY: 6, hasPointer: true });
  advance(bounce, bounceRed, [bounceRed, bounceAlly, bounceFoe], WELL_STAKE.windup + 0.02);
  bounceAlly.x = 10.1;
  bounceAlly.y = 6;
  bounceAlly.vx = 6;
  bounceAlly.vy = 0;
  bounceAlly.activeRamRemain = 0;
  advance(bounce, bounceRed, [bounceRed, bounceAlly, bounceFoe], 0.16);
  assert(bounceAlly.vx < 0 && bounceAlly.activeRamRemain === 0, '井绳：3B 友军撞桩按壁反弹但不白送弹板撞窗');
  bounceFoe.x = 10.1;
  bounceFoe.y = 6;
  bounceFoe.vx = 6;
  bounceFoe.vy = 0;
  bounceFoe.hp = MAX_HP;
  advance(bounce, bounceRed, [bounceRed, bounceFoe], 0.18);
  assert(
    bounceFoe.hp <= MAX_HP - (WELL_STAKE.enemyBounceDamage + 8) + 1e-4 && bounceFoe.pinRemain > 0.2,
    '井绳：3B 绞盘缠马桩敌骑撞桩应受 20 伤并定身 0.45 秒',
  );

  resetTrapZones();
  resetStakes();
  const enemyHit = createSkillCaster('well');
  const [hitRed, hitBlue] = redBlue(8, 6, 16, 6);
  fire(enemyHit, hitRed, 3, [hitRed, hitBlue], { pointerX: 11, pointerY: 6, hasPointer: true });
  advance(enemyHit, hitRed, [hitRed, hitBlue], WELL_STAKE.windup + 0.02);
  hitRed.x = 3;
  hitRed.vx = 0;
  hitBlue.x = 10.1;
  hitBlue.y = 6;
  hitBlue.vx = 6;
  hitBlue.vy = 0;
  hitBlue.activeRamRemain = 0;
  advance(enemyHit, hitRed, [hitRed, hitBlue], 0.2);
  assert(hitBlue.vx < 0, '井绳：敌方撞桩也应反弹');
  assert(Math.abs(hitBlue.hp - (MAX_HP - WELL_STAKE.enemyBounceDamage)) < 1e-5, '井绳：敌骑撞桩应受 12 点木刺反震伤');
  assert(hitBlue.activeRamRemain === 0, '井绳：敌方撞桩不应开主动撞窗');

  // 基础 4·回索严格依赖索桩与连线命中（无桩/线上无敌仅进 2s 短冷）；4B 解锁无桩猎马套索，4A/4B 解锁顺索急掠
  resetTrapZones();
  resetStakes();
  const baseNoReel = createSkillCaster('well');
  const [baseNoReelRed, baseWhipBlue] = redBlue(8, 6, 11.4, 6);
  fire(baseNoReel, baseNoReelRed, 4, [baseNoReelRed, baseWhipBlue], { aimX: 1, aimY: 0 });
  assert(
    Math.abs(baseNoReel.getCds()[3] - WELL_REEL.failCd) < 1e-6 && baseWhipBlue.hp === MAX_HP,
    '井绳：基础无桩回索严格空发进 2s 短冷（猎马套索归 4B）',
  );

  const noReel = createSkillCaster('well', { techs: withTech('wellReel', 'b') });
  const [noReelRed, whipBlue] = redBlue(8, 6, 11.4, 6);
  const whipStartX = whipBlue.x;
  fire(noReel, noReelRed, 4, [noReelRed, whipBlue], { aimX: 1, aimY: 0 });
  assert(Math.abs(noReel.getCds()[3] - WELL_REEL.whipCd) < 1e-6, '井绳：4B 无桩猎马套索命中敌人应进 7s CD');
  assert(
    Math.abs(whipBlue.hp - (MAX_HP - WELL_REEL.whipDamage)) < 1e-5 && whipBlue.x < whipStartX - 1.4,
    '井绳：4B 无桩猎马套索应对扇内敌人造成 20 伤并拽拉约 1.6 格',
  );

  // 4A 有桩但连线上无敌时按 4·回索：顺索急掠拉向索桩并开主动撞窗（6s CD）
  resetStakes();
  const dashReel = createSkillCaster('well', { techs: withTech('wellReel', 'a') });
  const [dashReelRed] = redBlue(8, 6, 18, 15);
  placeStake(dashReelRed, 14, 6);
  fire(dashReel, dashReelRed, 4, [dashReelRed]);
  assert(
    Math.abs(dashReel.getCds()[3] - WELL_REEL.dashToStakeCd) < 1e-6 &&
      Math.abs(dashReelRed.vx - WELL_REEL.dashToStakeSpeed) < 1e-5 &&
      dashReelRed.activeRamRemain > 0.2,
    '井绳：4A 有桩但线上无敌时回索应触发顺索急掠（12.5 速冲向索桩并开撞窗，6s CD）',
  );

  // 新必杀「天罗蛛网」：落桩并拉出 5 道放射绊索蛛网，敌骑跨线触网即受 34 伤并被定身
  resetTrapZones();
  resetStakes();
  const webCaster = createSkillCaster('well');
  const [webRed, webBlue] = redBlue(8, 6, 10.5, 6);
  webRed.ultEnergy = ULT_ENERGY_MAX;
  fire(webCaster, webRed, 5, [webRed, webBlue], { pointerX: 12, pointerY: 6, hasPointer: true });
  advance(webCaster, webRed, [webRed, webBlue], 0.45);
  assert(
    !!getStake(webRed.id) && webBlue.hp <= MAX_HP - 34 + 1e-5 && webBlue.pinLocked,
    '井绳：新必杀「天罗蛛网」应落桩布网，敌骑跨压蛛网绊线受 34 伤并定身',
  );

  resetTrapZones();
  resetStakes();
  const reel = createSkillCaster('well');
  const [reelRed, reelBlue] = redBlue(8, 6, 10, 6);
  placeStake(reelRed, 14, 6);
  reelBlue.vx = 8;
  reelBlue.vy = 0;
  const reelX = reelBlue.x;
  const reelY = reelBlue.y;
  fire(reel, reelRed, 4, [reelRed, reelBlue]);
  assert(Math.abs(reel.getCds()[3] - WELL_REEL.cd) < 1e-6, '井绳：收索应进 9s CD');
  assert(Math.abs(reelBlue.hp - (MAX_HP - WELL_REEL.damage)) < 1e-6, '井绳：收索应打 22 伤');
  assert(Math.abs(reelBlue.x - reelX) < 1e-6 && Math.abs(reelBlue.y - reelY) < 1e-6, '井绳：收索不应再轻拉位移');
  assert(Math.abs(reelBlue.vx) < 1e-6 && Math.abs(reelBlue.vy) < 1e-6, '井绳：收索应将速度归零');
  assert(reelBlue.stunRemain > 1.95 && reelBlue.pinRemain > 1.95, '井绳：收索应上 2s 硬根');
  assert(reelBlue.pinLocked, '井绳：收索应锁定位（不能自行离开）');
  const rooted = createSkillCaster('hook');
  rooted.handleInput(reelBlue, sample({ skillPress: 1, aimX: -1, aimY: 0 }), [reelRed, reelBlue]);
  assert(rooted.getAimingSlot() === 0, '井绳：定身期间不能进瞄/放技能');
  reelBlue.vx = 8;
  play(reel, reelRed, [reelRed, reelBlue], 1 / 60);
  assert(Math.abs(reelBlue.x - reelX) < 1e-6 && Math.abs(reelBlue.y - reelY) < 1e-6, '井绳：定身 2s 内不能离开钉点');
  assert(Math.abs(reelBlue.vx) < 1e-6 && Math.abs(reelBlue.vy) < 1e-6, '井绳：定身应持续把速度打回 0');
  const rammer = createBallBody({
    x: 9.05,
    y: 6,
    color: 0x3d7cf0,
    label: '撞',
    team: 'blue',
    facingX: 1,
    vx: 8,
    hero: 'hook',
  });
  play(reel, reelRed, [reelRed, reelBlue, rammer], 1 / 60);
  assert(Math.abs(reelBlue.x - reelX) < 1e-6 && Math.abs(reelBlue.y - reelY) < 1e-6, '井绳：定身仍可碰撞但自己不离开');
  assert(rammer.vx < 8, '井绳：定身目标仍可被撞到并弹开对方');
  advance(reel, reelRed, [reelRed, reelBlue], 1.85);
  assert(reelBlue.stunRemain > 0 && reelBlue.pinRemain > 0, '井绳：2s 硬根在约 1.9s 时仍应在');
  advance(reel, reelRed, [reelRed, reelBlue], 0.25);
  assert(reelBlue.stunRemain === 0 && reelBlue.pinRemain === 0 && !reelBlue.pinLocked, '井绳：2s 后应解开定身');

  resetTrapZones();
  resetStakes();
  const missLine = createSkillCaster('well');
  const [lineRed, lineBlue] = redBlue(8, 6, 11, 7.2);
  const grazeLineBlue = createBallBody({
    x: 11,
    y: 6.95,
    color: 0x3d7cf0,
    label: '擦线蓝',
    team: 'blue',
    facingX: -1,
    hero: 'hook',
  });
  placeStake(lineRed, 14, 6);
  const hpLine = lineBlue.hp;
  fire(missLine, lineRed, 4, [lineRed, lineBlue, grazeLineBlue]);
  assert(lineBlue.hp === hpLine, '井绳：线外敌人不应被收索');
  assert(grazeLineBlue.pinLocked && grazeLineBlue.hp === MAX_HP - WELL_REEL.damage, '井绳：马身跨压绳线（距 0.95 格）应稳定命中回索');

  resetTrapZones();
  resetStakes();
  resetBoomFlashes();
  const trapBlast = createSkillCaster('well');
  const [trapH, trapHb] = redBlue(8, 6, 9.5, 6);
  dropTrapOn(trapH);
  const hx = trapH.x;
  const hy = trapH.y;
  fire(trapBlast, trapH, 1, [trapH, trapHb]);
  assert(Math.abs(trapBlast.getCds()[0] - WELL_BLAST.cd) < 0.05, '井绳：困圈内索爆应正常进 11s CD');
  assert(!trapBlast.isDisplacing(), '井绳：困圈内索爆不应算位移');
  trapBlast.tick(trapH, WELL_BLAST.windup + 0.01, [trapH, trapHb]);
  assert(Math.abs(trapH.x - hx) < 1e-6 && Math.abs(trapH.y - hy) < 1e-6, '井绳：困圈内索爆不应把自己打飞');
  assert(Math.abs(trapHb.hp - (MAX_HP - WELL_BLAST.damage)) < 1e-6, '井绳：困圈内索爆仍应打到圈内敌');

  resetTrapZones();
  resetStakes();
  const trapSwap = createSkillCaster('well');
  const [trapS, trapSb] = redBlue(8, 6, 12, 6);
  dropTrapOn(trapS);
  fire(trapSwap, trapS, 2, [trapS, trapSb]);
  assert(Math.abs(trapSwap.getCds()[1] - RING_TRAP.punishCd) < 0.05, '井绳：困圈内换位应失败并进 2s 短 CD');
  assert(Math.abs(trapS.x - 8) < 1e-6 && Math.abs(trapSb.x - 12) < 1e-6, '井绳：困圈内换位不应交换位置');

  resetTrapZones();
  resetStakes();
  const trapStake = createSkillCaster('well');
  const [trapP] = redBlue(8, 6, 16, 6);
  dropTrapOn(trapP);
  fire(trapStake, trapP, 3, [trapP], { pointerX: 12, pointerY: 6, hasPointer: true });
  assert(Math.abs(trapStake.getCds()[2] - WELL_STAKE.cd) < 1e-6, '井绳：困圈内仍可投桩');
  advance(trapStake, trapP, [trapP], WELL_STAKE.windup + 0.03);
  assert(!!getStake(trapP.id), '井绳：困圈内桩仍应落下');

  resetTrapZones();
  resetStakes();
  const hookKeep = createSkillCaster('hook');
  const [hookK, hookKb] = redBlue(8, 6, 13, 6, 'hook');
  fire(hookKeep, hookK, 1, [hookK, hookKb]);
  advance(hookKeep, hookK, [hookK, hookKb], HOOK_PULL.windup + 0.03);
  assert(Math.abs(hookKb.hp - (MAX_HP - HOOK_PULL.damage)) < 1e-6, '井绳：钩刺 kit 不应被拆坏');
  assert(Math.hypot(hookK.vx, hookK.vy) + 1e-6 >= FLOOR_SPEED - 0.2, '井绳：钩刺勾飞仍可动');

  resetTrapZones();
  resetStakes();
  const ringKeep = createSkillCaster('ring');
  const ringRed = createBallBody({ x: 10, y: 6, color: 0xe24a4a, team: 'red', facingX: 1, hero: 'ring' });
  fire(ringKeep, ringRed, 1, [ringRed]);
  assert(Math.abs(ringKeep.getCds()[0] - RING_FIELD.cd) < 1e-6, '井绳：磁环 kit 不应被拆坏');
  assert(ringRed.fieldRemain > RING_FIELD.duration - 0.05, '井绳：磁环磁场仍应即放');

  resetTrapZones();
  resetStakes();
  const chainKeep = createSkillCaster('chain');
  const chainRed = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1, hero: 'chain' });
  const chainBlue = createBallBody({ x: 11, y: 6, color: 0x3d7cf0, team: 'blue', facingX: -1, hero: 'hook' });
  fire(chainKeep, chainRed, 2, [chainRed, chainBlue]);
  assert(Math.abs(chainKeep.getCds()[1] - 12) < 1e-6, '井绳：链生 kit 不应被拆坏');
  assert(chainRed.leechRemain > 2.9, '井绳：链生盾脉仍应贴敌吸血');
  assert(CHAIN_HEAL.cd === 10, '井绳：链生愈链数值不应被改');

  resetTrapZones();
  resetStakes();
  const nailKeep = createSkillCaster('nail');
  const nailRed = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1, hero: 'nail', hp: 70 });
  fire(nailKeep, nailRed, 1, [nailRed]);
  assert(Math.abs(nailKeep.getCds()[0] - NAIL_ARMOR.cd) < 1e-6, '井绳：钉壳 kit 不应被拆坏');
  assert(nailRed.armorRemain > 1.45, '井绳：钉壳叠甲仍应即放');

  resetTrapZones();
  resetStakes();
  const arcKeep = createSkillCaster('arc');
  const [arcRed, arcBlue] = redBlue(10, 6, 13, 6, 'arc');
  arcBlue.facingX = -1;
  fire(arcKeep, arcRed, 1, [arcRed, arcBlue], { aimX: 1, aimY: 0 });
  advance(arcKeep, arcRed, [arcRed, arcBlue], ARC_SIDESTEP.windup + 0.02);
  assert(arcRed.x > 13.4, '井绳：闪弧侧闪仍应闪到敌背后');

  resetTrapZones();
  resetStakes();

  const leftover = listBoomFlashes();
  assert(leftover.length >= 1, '井绳：困圈索爆自测应留下闪光，供收尾清理');
  assert(
    leftover.some(
      (flash) =>
        Math.abs(flash.x - 8) < 1e-6 &&
        Math.abs(flash.y - 6) < 1e-6 &&
        Math.abs(flash.radius - WELL_BLAST.radius) < 1e-6,
    ),
    '井绳：遗留索爆闪光应在 (8,6) 半径 2.2',
  );
  resetBoomFlashes();
  assert(listBoomFlashes().length === 0, '井绳：自测收尾不应留下索爆闪光');
}
