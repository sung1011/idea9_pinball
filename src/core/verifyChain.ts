import { createBallBody, tickBurn, tickHeal, tickShield, tickSilence, type BallBody } from './ballBody';
import { BALL_RADIUS, FLOOR_SPEED, MAX_HP } from './constants';
import { CHAIN_FAIL_CD, CHAIN_HEAL, CHAIN_SCRAMBLE, CHAIN_SHIELD, CHAIN_TOW } from '../heroes/chainKit';
import { HOOK_PULL } from '../heroes/hookKit';
import { RING_FIELD } from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { stepPhysics } from './physicsStep';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot, type HookTechId, type TechBranch } from './techIds';
import { resetTrapZones } from './trapZones';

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

function redAllyBlue(
  x0: number,
  y0: number,
  xAlly: number,
  yAlly: number,
  x1: number,
  y1: number,
): [BallBody, BallBody, BallBody] {
  const a = createBallBody({
    x: x0,
    y: y0,
    color: 0xe24a4a,
    label: '红链',
    team: 'red',
    facingX: 1,
    facingY: 0,
    hero: 'chain',
  });
  const ally = createBallBody({
    x: xAlly,
    y: yAlly,
    color: 0xc43d3d,
    label: '红友',
    team: 'red',
    facingX: 1,
    facingY: 0,
    hero: 'hook',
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
  return [a, ally, b];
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
  stepPhysics(roster, dt);
  caster.afterPhysics(ball, dt, roster, false);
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

function tickPinned(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  roster: readonly BallBody[],
  sec: number,
): void {
  let left = sec;
  while (left > 1e-9) {
    const dt = Math.min(1 / 60, left);
    for (const item of roster) {
      item.vx = 0;
      item.vy = 0;
    }
    caster.tick(ball, dt, roster);
    for (const item of roster) {
      tickHeal(item, dt);
      const src = roster.find((other) => other.id === item.burnSourceId);
      tickBurn(item, dt, src);
      tickShield(item, dt);
      tickSilence(item, dt);
    }
    left -= dt;
  }
}

import { listChainTotems, resetTacticalMarkers } from './tacticalMarkers';

/** 链生四技能：愈链友HOT/敌DoT吸血/空地圣链信标、盾脉贴敌吸血爆裂/空域圣盾急行、援勾拉友赋盾/锁敌回拽/地形抓钩、扰锋伤害脉冲+沉默。 */
export function verifyChain(): void {
  resetTrapZones();
  resetTacticalMarkers();
  assert(
    CHAIN_HEAL.cd === 10 && CHAIN_HEAL.allyDps === 14 && CHAIN_HEAL.dps === 15 && CHAIN_HEAL.duration === 4,
    '链生：愈链应为 CD10 / 友14 / 敌15 / 4s',
  );
  assert(CHAIN_HEAL.windup === 0.3 && CHAIN_HEAL.fanDeg === 40 && CHAIN_HEAL.range === 6, '链生：愈链应为前摇0.3 / ±40° / 距6');
  assert(
    CHAIN_SHIELD.cd === 12 && CHAIN_SHIELD.dps === 18 && CHAIN_SHIELD.burstDamage === 24 && CHAIN_SHIELD.duration === 3,
    '链生：盾脉应为 CD12 / 每秒18 / 爆裂24 / 3s',
  );
  assert(CHAIN_SHIELD.shieldMul === 0.55 && CHAIN_SHIELD.minHoldTime === 0.25, '链生：盾脉应附带 45% 减伤并支持提前脱离引爆');
  assert(CHAIN_TOW.cd === 8 && CHAIN_TOW.lowHpRatio === 0.4 && CHAIN_TOW.pullDist === 2.2, '链生：援勾应为 CD8 / 残血40% / 轻拉2.2');
  assert(CHAIN_TOW.damage === 26 && CHAIN_TOW.enemyPullDist === 1.5, '链生：援勾对敌造成 26 伤并回拽 1.5 格');
  assert(CHAIN_FAIL_CD === 2, '链生：无目标短 CD 应为 2s');
  assert(
    CHAIN_SCRAMBLE.cd === 12 &&
      CHAIN_SCRAMBLE.windup === 0.2 &&
      CHAIN_SCRAMBLE.range === 5 &&
      CHAIN_SCRAMBLE.duration === 2.5 &&
      CHAIN_SCRAMBLE.damage === 28,
    '链生：扰锋应为 CD12 / 前摇0.2 / 半径5 / 伤28 / 沉默2.5s',
  );

  const [healRed, healAlly, healBlue] = redAllyBlue(8, 6, 10.5, 6, 14, 6);
  healRed.hp = 70;
  healAlly.hp = 70;
  healBlue.hp = 70;
  const heal = createSkillCaster('chain');
  fire(heal, healRed, 1, [healRed, healAlly, healBlue]);
  assert(heal.getWindup()?.slot === 1, '链生：治疗链应走 0.3s 前摇');
  assert(Math.abs(heal.getCds()[0] - CHAIN_HEAL.cd) < 1e-6, '链生：愈链应进 10s CD');
  tickPinned(heal, healRed, [healRed, healAlly, healBlue], 0.28);
  assert(Math.abs(healRed.hp - 70) < 1e-6 && Math.abs(healAlly.hp - 70) < 1e-6, '链生：前摇未结束不应 HOT');
  tickPinned(heal, healRed, [healRed, healAlly, healBlue], 0.05);
  assert(healAlly.healRemain > CHAIN_HEAL.duration - 0.1, '链生：扇内最近友应上 HOT');
  assert(healRed.healRemain === 0, '链生：愈链对友不应再给自己 HOT');
  assert(healBlue.healRemain === 0 && healBlue.burnRemain === 0, '链生：更远的敌不应被选中');
  tickPinned(heal, healRed, [healRed, healAlly, healBlue], 1);
  assert(Math.abs(healRed.hp - 70) < 0.35, '链生：愈链对友 1s 己不应回血');
  assert(Math.abs(healAlly.hp - (70 + CHAIN_HEAL.allyDps)) < 0.55, '链生：愈链 1s 友应回约 14');
  tickPinned(heal, healRed, [healRed, healAlly, healBlue], CHAIN_HEAL.duration);
  const afterHeal = healAlly.hp;
  tickPinned(heal, healRed, [healRed, healAlly, healBlue], 0.4);
  assert(Math.abs(healAlly.hp - afterHeal) < 1e-6, '链生：HOT 结束后应停回血');

  resetTrapZones();
  resetTacticalMarkers();
  const [burnRed, burnAlly, burnBlue] = redAllyBlue(8, 6, 5, 6, 11, 6);
  burnRed.hp = 70;
  burnAlly.hp = 70;
  const burn = createSkillCaster('chain');
  fire(burn, burnRed, 1, [burnRed, burnAlly, burnBlue], { aimX: 1, aimY: 0 });
  tickPinned(burn, burnRed, [burnRed, burnAlly, burnBlue], CHAIN_HEAL.windup + 0.05);
  assert(burnBlue.burnRemain > CHAIN_HEAL.duration - 0.1, '链生：扇内最近敌应上 DoT');
  assert(burnAlly.healRemain === 0, '链生：扇外友不应 HOT');
  assert(burnRed.healRemain > CHAIN_HEAL.duration - 0.1, '链生：对敌愈链应同步给予自身 50% 汲取回血');
  const burnHp = burnBlue.hp;
  const selfHpBefore = burnRed.hp;
  tickPinned(burn, burnRed, [burnRed, burnAlly, burnBlue], 1);
  assert(Math.abs(burnBlue.hp - (burnHp - CHAIN_HEAL.dps)) < 0.55, '链生：愈链 1s 敌应掉约 15');
  assert(
    Math.abs(burnRed.hp - (selfHpBefore + CHAIN_HEAL.dps * CHAIN_HEAL.selfLeechMul)) < 0.55,
    '链生：对敌愈链 1s 自身应吸回约 7.5 血',
  );

  // 空地释放 1·愈链：不再废招，落地生成圣链信标（7s CD）持续治疗自身/灼烧敌人
  resetTrapZones();
  resetTacticalMarkers();
  const missHeal = createSkillCaster('chain');
  const [missRed, , totemFoe] = redAllyBlue(8, 6, 8, 16, 11.6, 6);
  missRed.hp = 120;
  fire(missHeal, missRed, 1, [missRed], { aimX: 1, aimY: 0 });
  assert(missHeal.getWindup()?.slot === 1, '链生：空地愈链应走前摇投出圣链信标');
  tickPinned(missHeal, missRed, [missRed], CHAIN_HEAL.windup + 0.03);
  assert(missHeal.getCds()[0] <= CHAIN_HEAL.totemCd + 1e-5, '链生：空地圣链信标应享 7s 短 CD');
  assert(listChainTotems().length === 1, '链生：空地愈链应在前方立起圣链信标');
  const totem = listChainTotems()[0];
  missRed.x = totem.x - 1.25;
  missRed.y = totem.y;
  missRed.facingX = -1;
  totemFoe.x = totem.x + 1.25;
  totemFoe.y = totem.y;
  totemFoe.facingX = 1;
  advance(missHeal, missRed, [missRed, totemFoe], 0.5);
  assert(missRed.hp > 122 && totemFoe.hp < MAX_HP - 2, '链生：圣链信标应治疗己方并灼烧进圈敌人');
  resetTacticalMarkers();

  resetTrapZones();
  const [shieldRed, shieldAlly, shieldFar] = redAllyBlue(8, 6, 6, 6, 11, 6);
  shieldRed.hp = 70;
  const shield = createSkillCaster('chain');
  fire(shield, shieldRed, 2, [shieldRed, shieldAlly, shieldFar]);
  assert(Math.abs(shield.getCds()[1] - CHAIN_SHIELD.cd) < 1e-6, '链生：盾脉应即放进 12s CD');
  assert(shieldRed.leechRemain > CHAIN_SHIELD.duration - 0.05, '链生：盾脉应对距内敌人贴附');
  assert(
    shieldRed.shieldRemain > CHAIN_SHIELD.duration - 0.05 &&
      Math.abs(shieldRed.shieldMul - CHAIN_SHIELD.shieldMul) < 1e-6,
    '链生：盾脉粘附期间应给自身 45% 护盾减伤',
  );
  assert(shieldFar.leechRemain > CHAIN_SHIELD.duration - 0.05, '链生：被贴附的敌人应同步计时');
  assert(shieldAlly.leechRemain === 0, '链生：盾脉不应贴友');
  const leechSelf = shieldRed.hp;
  const leechEnemy = shieldFar.hp;
  advance(shield, shieldRed, [shieldRed, shieldAlly, shieldFar], 1);
  assert(Math.abs(shieldRed.hp - (leechSelf + CHAIN_SHIELD.dps)) < 0.65, '链生：盾脉 1s 己应回约 18');
  assert(Math.abs(shieldFar.hp - (leechEnemy - CHAIN_SHIELD.dps)) < 0.65, '链生：盾脉 1s 敌应掉约 18');
  assert(
    Math.hypot(shieldRed.x - shieldFar.x, shieldRed.y - shieldFar.y) < BALL_RADIUS * 2 + 0.25,
    '链生：盾脉期间应贴在敌身侧',
  );
  advance(shield, shieldRed, [shieldRed, shieldAlly, shieldFar], CHAIN_SHIELD.duration);
  assert(shieldRed.leechRemain === 0 && shieldFar.leechRemain === 0, '链生：盾脉 3s 后应解开');
  assert(shieldRed.shieldRemain === 0 && shieldRed.shieldMul === 1, '链生：盾脉结束后应卸除护盾减伤');
  assert(
    shieldFar.hp <= MAX_HP - CHAIN_SHIELD.dps * CHAIN_SHIELD.duration - CHAIN_SHIELD.burstDamage + 1.2,
    '链生：盾脉期满脱离应追加 24 破脉爆裂伤',
  );

  const [detachRed, , detachBlue] = redAllyBlue(8, 6, 4, 6, 10.5, 6);
  const detach = createSkillCaster('chain');
  fire(detach, detachRed, 2, [detachRed, detachBlue]);
  advance(detach, detachRed, [detachRed, detachBlue], 0.4);
  assert(detachRed.leechRemain > 2.4, '链生：0.4s 时仍在粘附');
  const hpBeforeDetach = detachBlue.hp;
  detach.handleInput(detachRed, sample({ skillPress: 2, aimX: -1, aimY: 0 }), [detachRed, detachBlue]);
  assert(detachRed.leechRemain === 0 && detachRed.shieldRemain === 0, '链生：二段按 2 应提前脱离并卸盾');
  assert(
    Math.abs(detachBlue.hp - (hpBeforeDetach - CHAIN_SHIELD.burstDamage)) < 1e-5 && detachRed.activeRamRemain === 0,
    '链生：基础二段提前脱离引爆 24 脉冲伤，不再白送主动撞窗（归 2B 解锁）',
  );

  // 基础无敌时放 2·盾脉：空发半冷不白送护盾突进；2B「圣盾急行」解锁 1.8s 护盾 + 6.8 突进 + 撞窗
  resetTrapZones();
  const baseLone = createSkillCaster('chain');
  const baseLoneBall = createBallBody({
    x: 8,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    facingX: 1,
    hero: 'chain',
  });
  fire(baseLone, baseLoneBall, 2, [baseLoneBall]);
  assert(
    Math.abs(baseLone.getCds()[1] - CHAIN_SHIELD.cd * 0.5) < 1e-6 &&
      baseLoneBall.shieldRemain === 0 &&
      baseLoneBall.activeRamRemain === 0,
    '链生：基础盾脉周围无敌不应免费圣盾突进',
  );

  resetTrapZones();
  const lone = createSkillCaster('chain', { techs: withTech('chainShield', 'b') });
  const loneBall = createBallBody({
    x: 8,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    facingX: 1,
    hero: 'chain',
  });
  fire(lone, loneBall, 2, [loneBall]);
  assert(Math.abs(lone.getCds()[1] - CHAIN_SHIELD.soloCd) < 1e-6, '链生：2B 盾脉无敌人应进 6s 圣盾急行 CD');
  assert(loneBall.leechRemain === 0 && loneBall.shieldRemain > 1.7, '链生：2B 无敌人时盾脉应给自身开启 1.8s 减伤护盾');
  assert(
    Math.hypot(loneBall.vx, loneBall.vy) >= CHAIN_SHIELD.soloSurgeSpeed - 1e-5 && loneBall.activeRamRemain > 0,
    '链生：2B 圣盾急行应获得突进速度与主动撞窗',
  );

  resetTrapZones();
  const [towRed, towAlly] = redAllyBlue(8, 6, 12, 6, 16, 6);
  const tow = createSkillCaster('chain');
  fire(tow, towRed, 3, [towRed, towAlly]);
  assert(tow.isDisplacing(), '链生：勾友满血应拉自己向友');
  assert(towRed.activeRamRemain === 0, '链生：勾友不应开对敌主动撞窗');
  advance(tow, towRed, [towRed, towAlly], 0.35);
  assert(towRed.x > 9.5, '链生：勾友应把自己拉向友军');
  assert(towRed.activeRamRemain === 0, '链生：勾友飞行中仍不应开主动撞');

  resetTrapZones();
  const [aimTowRed, aimTowAlly, behindEnemy] = redAllyBlue(8, 6, 13, 6, 5.5, 6);
  const aimTow = createSkillCaster('chain');
  fire(aimTow, aimTowRed, 3, [aimTowRed, aimTowAlly, behindEnemy], { aimX: 1, aimY: 0 });
  assert(aimTow.isDisplacing() && behindEnemy.hp === MAX_HP, '链生：援勾应优先命中瞄准方向内的友军而非背后更近敌人');

  resetTrapZones();
  const [pullRed, pullAlly] = redAllyBlue(8, 6, 12, 6, 16, 6);
  pullAlly.hp = 35;
  const startAllyX = pullAlly.x;
  const pull = createSkillCaster('chain');
  fire(pull, pullRed, 3, [pullRed, pullAlly]);
  assert(!pull.isDisplacing(), '链生：残血勾友应轻拉友而非自己飞');
  assert(Math.abs(startAllyX - pullAlly.x - CHAIN_TOW.pullDist) < 0.08, '链生：残血友应被轻拉向己约 2.2 格');
  assert(pullAlly.shieldRemain > 1.7 && pullRed.shieldRemain > 1.7, '链生：援勾救友应为双方赋予短时减伤护盾');
  assert(pullRed.activeRamRemain === 0, '链生：残血勾友不算主动撞');

  // 基础援勾对敌：施加「圣链栓锁」（减速并限制远离，不硬拉、不开撞窗）；3B「锁敌断脉钩」解锁短拉 + 沉默 + 撞窗 + 空钩抓墙
  resetTrapZones();
  const [shoveRed, , shoveBlue] = redAllyBlue(8, 6, 4, 6, 12, 6);
  const shove = createSkillCaster('chain');
  fire(shove, shoveRed, 3, [shoveRed, shoveBlue]);
  const shoveHits = shove.tick(shoveRed, 0, [shoveRed, shoveBlue]);
  assert(!shove.isDisplacing(), '链生：援勾对敌应即刻锁栓而非自己飞');
  assert(
    (shoveBlue.chainTetherRemain ?? 0) > 2.0 &&
      shoveBlue.chainTetherOwnerId === shoveRed.id &&
      shoveRed.activeRamRemain === 0,
    '链生：基础援勾对敌应挂圣链栓锁且不白送主动撞窗',
  );
  assert(Math.abs(shoveBlue.hp - (MAX_HP - CHAIN_TOW.damage)) < 1e-6, '链生：援勾对敌应打 26 伤');
  assert(shoveHits.some((h) => h.victimId === shoveBlue.id && Math.abs(h.damage - CHAIN_TOW.damage) < 1e-6), '链生：援勾对敌伤害应入战斗结算');

  resetTrapZones();
  const [yankBRed, , yankBBlue] = redAllyBlue(8, 6, 4, 6, 12, 6);
  const enemyStartX = yankBBlue.x;
  const yankB = createSkillCaster('chain', { techs: withTech('chainTow', 'b') });
  fire(yankB, yankBRed, 3, [yankBRed, yankBBlue]);
  assert(
    yankBBlue.x < enemyStartX - 1.2 &&
      yankBBlue.vx < -CHAIN_TOW.enemyPullSpeed + 0.5 &&
      yankBBlue.silenceRemain > 1.0 &&
      yankBRed.activeRamRemain > 0.2,
    '链生：3B 援勾对敌应短距回拽、附带 1.2s 沉默并开启主动撞窗',
  );

  // 援勾无单位时：基础不抓墙（进 2s 短 CD）；3B 朝近墙/立柱触发地形抓钩飞掠（5s CD）
  resetTrapZones();
  const missTow = createSkillCaster('chain');
  const missTowBall = createBallBody({
    x: 18,
    y: 15,
    color: 0xe24a4a,
    team: 'red',
    facingX: 1,
    hero: 'chain',
  });
  fire(missTow, missTowBall, 3, [missTowBall], { aimX: 1, aimY: 0 });
  assert(Math.abs(missTow.getCds()[2] - CHAIN_FAIL_CD) < 1e-6, '链生：援勾空旷无目标应进 2s 短 CD');

  const baseWallTow = createSkillCaster('chain');
  const baseWallBall = createBallBody({ x: 5, y: 6, color: 0xe24a4a, team: 'red', facingX: -1, hero: 'chain' });
  fire(baseWallTow, baseWallBall, 3, [baseWallBall], { aimX: -1, aimY: 0 });
  assert(!baseWallTow.isDisplacing() && Math.abs(baseWallTow.getCds()[2] - CHAIN_FAIL_CD) < 1e-6, '链生：基础援勾空钩不抓墙');

  const grappleTow = createSkillCaster('chain', { techs: withTech('chainTow', 'b') });
  const grappleBall = createBallBody({
    x: 5,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    facingX: -1,
    hero: 'chain',
  });
  fire(grappleTow, grappleBall, 3, [grappleBall], { aimX: -1, aimY: 0 });
  assert(
    Math.abs(grappleTow.getCds()[2] - CHAIN_TOW.grappleCd) < 1e-6 && grappleTow.isDisplacing(),
    '链生：3B 援勾射向射程内边墙应触发地形抓钩飞掠（5s CD）',
  );

  resetTrapZones();
  const [scrRed, scrAlly, scrBlue] = redAllyBlue(8, 6, 6, 6, 10.5, 6);
  const scrFar = createBallBody({
    x: 16,
    y: 6,
    color: 0x3d7cf0,
    label: '蓝远',
    team: 'blue',
    facingX: -1,
    hero: 'hook',
  });
  const scrNear = createBallBody({
    x: 8,
    y: 9,
    color: 0x3d7cf0,
    label: '蓝近',
    team: 'blue',
    facingX: -1,
    hero: 'hook',
  });
  scrBlue.facingX = 1;
  scrBlue.facingY = 0;
  scrBlue.vx = 2.5;
  scrBlue.vy = 0;
  const scrRoster = [scrRed, scrAlly, scrBlue, scrFar, scrNear];
  const scramble = createSkillCaster('chain');
  const victimAim = createSkillCaster('hook');
  victimAim.handleInput(scrBlue, sample({ skillPress: 1, aimX: -1, aimY: 0 }), scrRoster);
  assert(victimAim.getAimingSlot() === 1, '链生：扰锋前目标应在短瞄准');
  fire(scramble, scrRed, 4, scrRoster);
  assert(scramble.getWindup()?.slot === 4, '链生：扰锋应走 0.2s 前摇');
  assert(Math.abs(scramble.getCds()[3] - CHAIN_SCRAMBLE.cd) < 1e-6, '链生：扰锋应进 12s CD');
  tickPinned(scramble, scrRed, scrRoster, 0.18);
  assert(scrBlue.silenceRemain === 0 && scrBlue.hp === MAX_HP, '链生：扰锋前摇未结束不应沉默');
  tickPinned(scramble, scrRed, scrRoster, 0.05);
  assert(Math.abs(scrBlue.hp - (MAX_HP - CHAIN_SCRAMBLE.damage)) < 1e-6, '链生：扰锋应造成 28 点圣纹爆震伤害');
  assert(scrBlue.facingX > 0.9 && Math.abs(scrBlue.facingY) < 0.12, '链生：扰锋不应拧朝向');
  assert(scrBlue.stunRemain === 0, '链生：沉默不是硬直');
  assert(scrBlue.silenceRemain > 2.4 && scrBlue.silenceRemain <= 2.5, '链生：半径内敌人应沉默 2.5s');
  assert(scrNear.silenceRemain > 2.4 && scrNear.hp === MAX_HP - CHAIN_SCRAMBLE.damage, '链生：半径内另一敌人也应受创沉默');
  assert(scrAlly.silenceRemain === 0 && scrAlly.hp === MAX_HP, '链生：友军不受扰锋影响');
  assert(scrFar.silenceRemain === 0 && scrFar.hp === MAX_HP, '链生：半径外敌人不应受影响');
  victimAim.tick(scrBlue, 1 / 60, scrRoster);
  assert(victimAim.getAimingSlot() === 0, '链生：扰锋应打断短瞄准');
  assert(!scrBlue.aimBreak, '链生：瞄准打断标记应被施放器吃掉');
  victimAim.handleInput(scrBlue, sample({ skillPress: 1, aimX: -1, aimY: 0 }), scrRoster);
  assert(victimAim.getAimingSlot() === 0, '链生：沉默中不能进瞄');
  const slideX = scrBlue.x;
  scrBlue.vx = 2.5;
  scrBlue.vy = 0;
  stepPhysics([scrBlue], 1 / 20);
  assert(scrBlue.x > slideX + 0.08, '链生：沉默后仍可滑');
  tickPinned(scramble, scrRed, scrRoster, 2.3);
  assert(scrBlue.silenceRemain > 0, '链生：沉默约 2.4s 后仍应在');
  victimAim.handleInput(scrBlue, sample({ skillPress: 1, aimX: -1, aimY: 0 }), scrRoster);
  assert(victimAim.getAimingSlot() === 0, '链生：沉默未结束仍不能进瞄');
  tickPinned(scramble, scrRed, scrRoster, 0.25);
  assert(scrBlue.silenceRemain === 0, '链生：沉默 2.5s 后应结束');
  victimAim.handleInput(scrBlue, sample({ skillPress: 1, aimX: -1, aimY: 0 }), scrRoster);
  assert(victimAim.getAimingSlot() === 1, '链生：沉默结束后应能再进瞄');

  resetTrapZones();
  const hookKeep = createSkillCaster('hook');
  const hookRed = createBallBody({
    x: 8,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    facingX: 1,
    hero: 'hook',
  });
  const hookBlue = createBallBody({
    x: 13,
    y: 6,
    color: 0x3d7cf0,
    team: 'blue',
    facingX: -1,
    hero: 'hook',
  });
  fire(hookKeep, hookRed, 1, [hookRed, hookBlue]);
  advance(hookKeep, hookRed, [hookRed, hookBlue], HOOK_PULL.windup + 0.03);
  assert(Math.abs(hookBlue.hp - (MAX_HP - HOOK_PULL.damage)) < 1e-6, '链生：钩刺 kit 不应被拆坏');
  assert(Math.hypot(hookRed.vx, hookRed.vy) + 1e-6 >= FLOOR_SPEED - 0.2, '链生：钩刺勾飞仍可动');

  resetTrapZones();
  const ringKeep = createSkillCaster('ring');
  const ringRed = createBallBody({
    x: 10,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    facingX: 1,
    hero: 'ring',
  });
  fire(ringKeep, ringRed, 1, [ringRed]);
  assert(Math.abs(ringKeep.getCds()[0] - RING_FIELD.cd) < 1e-6, '链生：磁环 kit 不应被拆坏');
  assert(ringRed.fieldRemain > RING_FIELD.duration - 0.05, '链生：磁环磁场仍应即放');

  resetTrapZones();
  resetTacticalMarkers();
}
