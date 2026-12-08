import { Graphics } from 'pixi.js';
import { createBallBody } from './ballBody';
import {
  applyCollisionCombat,
  applySpearReachCombat,
  spearTipHitsBody,
} from './collisionDamage';
import { floatsFromHits } from './combatFloat';
import { BALL_RADIUS, FINE_TUNE_WINDOW, SPEAR_TIP_CD, SPEED_CAP } from './constants';
import { createMatchSession } from './matchSession';
import { stepPhysics } from './physicsStep';
import { createSimpleBot, leadTargetPos } from './simpleBot';
import { createSkillCaster } from './skillCaster';
import { ULT_ENERGY_MAX } from './ultEnergy';
import { resolveBallBall } from './wallBounce';
import { createPlayerControl } from '../input/playerControl';
import type { ActionSample } from '../input/actionTypes';
import { createBallView } from '../render/ballView';
import { createCombatFeel } from '../render/combatFeel';
import { createCombatHitFxView } from '../render/combatHitFx';
import { createFieldOverlay } from '../render/fieldOverlay';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function sample(partial: Partial<ActionSample> = {}): ActionSample {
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

/** 战斗综合升级自检（1 枪尖胶囊与中距穿刺 / 2 打击感 / 3 拼枪显性 / 4 缓冲折返协同 / 5 AI / 6 四必杀与击破预告） */
export function verifyCombatOverhaul(): void {
  // 1. 枪刃胶囊防穿模 + 中距独立先手穿刺
  const poker = createBallBody({
    x: 6,
    y: 8,
    vx: 7,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    team: 'red',
  });
  const midTarget = createBallBody({
    x: 8.9,
    y: 8,
    vx: 0,
    vy: 0,
    facingX: -1,
    facingY: 0,
    color: 0x3d7cf0,
    team: 'blue',
  });
  // 圆心距 2.9 > 2.0（身子未撞），但枪尖 2.24+0.2+1.0=3.44 已扎入敌体
  assert(spearTipHitsBody(poker, midTarget), '战斗升级：2.9 格中距长枪应判定扎入敌体');
  const reachHits = applySpearReachCombat(poker, midTarget);
  assert(
    reachHits.length === 1 && reachHits[0].spearReach === true && midTarget.hp < midTarget.maxHp,
    '战斗升级：中距枪尖先手穿刺应直接生效且标 spearReach',
  );

  // 2 & 3. 拼枪压制显性标记 + 主动撞重击 + CombatFeel 顿帧/震屏/闪白/寒光 + 击破破甲
  const jFast = createBallBody({
    x: 10 - BALL_RADIUS * 1.05,
    y: 9,
    vx: 11,
    vy: 0,
    facingX: 1,
    color: 0xe24a4a,
    team: 'red',
  });
  jFast.activeRamRemain = 0.25;
  const jSlow = createBallBody({
    x: 10 + BALL_RADIUS * 1.05,
    y: 9,
    vx: -2.5,
    vy: 0,
    facingX: -1,
    color: 0x3d7cf0,
    team: 'blue',
  });
  const jHits = applyCollisionCombat(jFast, jSlow, 1, 0, 13.5, 13.5, 0, 11, 2.5);
  const winHit = jHits.find((h) => h.sourceId === jFast.id);
  const loseHit = jHits.find((h) => h.sourceId === jSlow.id);
  assert(
    winHit?.joustResult === 'win' && loseHit?.joustResult === 'lose' && winHit.activeRamCrit === true,
    '战斗升级：拼枪胜负与主动撞重击应透出显性元标记',
  );
  const floats = floatsFromHits(jHits, [jFast, jSlow]);
  assert(
    floats.some((f) => f.tag === '破势!'),
    '战斗升级：拼枪压制胜出应携带「破势!」飘字徽标',
  );

  const feel = createCombatFeel();
  feel.onCombatFrame(jHits, [], [jFast, jSlow]);
  assert(feel.hurtFlashOf(jSlow.id) > 0.5, '战斗升级：受击方应激活受击闪白');
  const duringStop = feel.tick(0.016);
  assert(duringStop.simDt === 0, '战斗升级：拼枪胜出应触发短促顿帧');
  assert(Math.hypot(duringStop.shakeX, duringStop.shakeY) > 0.05, '战斗升级：拼枪胜出应触发方向性微震');

  // 枪尖 CD 刚转好触发寒光
  jFast.spearCdRemain = 0.1;
  feel.trackSpearReady([jFast]);
  jFast.spearCdRemain = 0;
  feel.trackSpearReady([jFast]);
  assert(feel.spearReadyOf(jFast.id) > 0.8, '战斗升级：枪尖 CD 归零瞬间应触发矛尖寒光');

  const bv = createBallView(jFast);
  bv.sync(jFast, { hurtFlash: 0.8, spearReady: 0.7 });
  const bodyGfx = bv.root.children.filter((c): c is Graphics => c instanceof Graphics)[2];
  assert(bodyGfx.context.instructions.length > 0, '战斗升级：受击闪白与矛尖寒光应真实绘制');

  const hitFx = createCombatHitFxView();
  hitFx.spawnFromHits(jHits, [jFast, jSlow]);
  hitFx.spawnKnockouts([{ x: jSlow.x, y: jSlow.y, victimTeam: 'blue', bountyShutdown: true }]);
  const fxGfx = hitFx.root.children[0] as Graphics;
  assert(fxGfx.context.instructions.length > 0, '战斗升级：拼枪交锋与击破破甲溃散应绘制特效');

  // 4. 输入缓冲 + 借墙折返轻提速 + 2v2 友军顺滑并骑
  const ctl = createPlayerControl('hook');
  const p = createBallBody({ x: 8, y: 8, vx: 3, vy: 0, facingX: 1, color: 0xe24a4a, team: 'red', hero: 'hook' });
  p.silenceRemain = 0.05;
  ctl.tick(p, sample({ skillPress: 3 }), 0.016, [p]);
  assert(ctl.getAimingSlot() === 0, '战斗升级：被沉默瞬间按键不应立刻进瞄');
  p.silenceRemain = 0;
  ctl.tick(p, sample({ skillPress: 0 }), 0.016, [p]);
  assert(ctl.getAimingSlot() === 3, '战斗升级：沉默解除后 140ms 输入缓冲应自动补发进瞄');

  const wallTurn = createBallBody({ x: 8, y: 8, vx: 3.5, vy: 0, facingX: 1, color: 0xe24a4a, team: 'red' });
  wallTurn.fineTuneRemain = FINE_TUNE_WINDOW;
  wallTurn.wallReboundReady = true;
  const spdBeforeTurn = Math.hypot(wallTurn.vx, wallTurn.vy);
  ctl.tick(wallTurn, sample({ aimX: -1, aimY: 0 }), 0.016, [wallTurn]);
  assert(
    Math.hypot(wallTurn.vx, wallTurn.vy) > spdBeforeTurn + 0.8 && !wallTurn.wallReboundReady,
    '战斗升级：撞墙强拧窗大角度折返应触发一次性借力轻提速',
  );

  const allyA = createBallBody({ x: 10, y: 10, vx: 5, vy: 0.4, color: 0xe24a4a, team: 'red' });
  const allyB = createBallBody({ x: 11.7, y: 10, vx: 3.5, vy: 0.4, color: 0xc43d3d, team: 'red' });
  resolveBallBall(allyA, allyB);
  assert(allyA.vx > 0 && allyB.vx <= SPEED_CAP + 1e-6, '战斗升级：2v2 友军同向并骑擦碰不应弹飞反向');

  // 5. AI：镜卫专属决策 + 磁环必杀 + 提前量预判
  const mirrorBotBall = createBallBody({ x: 10, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'mirror' });
  const mirrorFoe = createBallBody({ x: 12.2, y: 10, color: 0xe24a4a, team: 'red', hero: 'hook' });
  mirrorBotBall.mirrorLedger = 40;
  const mirrorBot = createSimpleBot(mirrorBotBall, { random: () => 0, hero: 'mirror' });
  for (let i = 0; i < 60; i += 1) {
    mirrorBot.tick(1 / 60, [mirrorBotBall, mirrorFoe], 'playing');
  }
  assert(
    mirrorBot.getCds().some((c) => c > 0),
    '战斗升级：镜卫 AI 应走专属技能决策并正常施放技能',
  );

  const ringBotBall = createBallBody({ x: 10, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'ring' });
  ringBotBall.ultEnergy = ULT_ENERGY_MAX;
  const ringFoe = createBallBody({ x: 13.5, y: 10, color: 0xe24a4a, team: 'red', hero: 'hook' });
  const ringBot = createSimpleBot(ringBotBall, { random: () => 0, hero: 'ring' });
  for (let i = 0; i < 50; i += 1) {
    ringBot.tick(1 / 60, [ringBotBall, ringFoe], 'playing');
  }
  assert(ringBotBall.ultEnergy < ULT_ENERGY_MAX, '战斗升级：磁环 AI 满能量应主动施放沉磁井必杀');

  const lead = leadTargetPos({ x: 5, y: 5 }, { x: 12, y: 5, vx: 0, vy: 8 });
  assert(lead.y > 6, '战斗升级：AI 应按目标速度计算提前量预判');

  // 6. 四位英雄（钉壳/闪弧/井绳/镜卫）第 5 键必杀闭环 + 击破通知与复活预告
  for (const hero of ['nail', 'arc', 'well', 'mirror'] as const) {
    const caster = createSkillCaster(hero);
    const heroBall = createBallBody({ x: 18, y: 5, color: 0xe24a4a, team: 'red', hero, facingX: 1 });
    const foe = createBallBody({ x: 20.6, y: 5, color: 0x3d7cf0, team: 'blue', hero: 'hook', facingX: -1 });
    heroBall.ultEnergy = ULT_ENERGY_MAX;
    const ptr = sample({ skillPress: 5, pointerX: foe.x, pointerY: foe.y, hasPointer: true });
    caster.handleInput(heroBall, ptr, [heroBall, foe]);
    assert(caster.getAimingSlot() === 5, `战斗升级：${hero} 满能点第 5 键应进瞄`);
    caster.handleInput(heroBall, ptr, [heroBall, foe]);
    assert(heroBall.ultEnergy === 0, `战斗升级：${hero} 必杀确认应消耗 100 能量`);
    assert(caster.getCds().every((c) => c === 0), `战斗升级：${hero} 必杀不应写入四技能 CD`);
    let totalDmg = 0;
    for (let i = 0; i < 45; i += 1) {
      const hs = caster.tick(heroBall, 1 / 60, [heroBall, foe]);
      for (const h of hs) {
        totalDmg += h.damage;
      }
      stepPhysics([heroBall, foe], 1 / 60);
      caster.afterPhysics(heroBall, 1 / 60, [heroBall, foe], false);
    }
    assert(totalDmg > 0 && foe.hp < foe.maxHp, `战斗升级：${hero} 第 5 键必杀应造成真实伤害`);
  }

  // 击破通知与复活预告法阵
  const koA = createBallBody({ x: 8, y: 8, color: 0xe24a4a, team: 'red' });
  const koB = createBallBody({ x: 11, y: 8, color: 0x3d7cf0, team: 'blue', hp: 10 });
  const session = createMatchSession([koA, koB], { countdownSec: 0, playSec: 60 });
  koA.invincibleRemain = 0;
  koB.invincibleRemain = 0;
  koB.hp = 0;
  session.tick(0.016, [
    {
      victimId: koB.id,
      sourceId: koA.id,
      victimLabel: koB.label,
      sourceLabel: koA.label,
      damage: 10,
      knockback: 0,
      relSpeed: 6,
      threshold: 0,
      hitKind: 'basic',
    },
  ]);
  const notices = session.takeKnockouts();
  assert(notices.length === 1 && notices[0].victimId === koB.id, '战斗升级：击破应产出 KnockoutNotice');
  assert(session.takeKnockouts().length === 0, '战斗升级：takeKnockouts 应清空队列');

  const overlay = createFieldOverlay();
  overlay.sync([koA, koB], { respawns: { [koB.id]: 0.9 } });
  const overlayGfx = overlay.root.children[0] as Graphics;
  assert(overlayGfx.context.instructions.length > 0, '战斗升级：复活剩余 <=1.4s 应绘制落点预告法阵');
  assert(SPEAR_TIP_CD === 1.5, '战斗升级：枪尖普攻 CD 锁定 1.5s 不变');

  // 7a. 钩刺 2·连刺 实战命中升级：真实非重叠枪距(3.2格) + 侧滑敌骑智能微追吃满三连刺
  const stabCaster = createSkillCaster('hook');
  const stabHero = createBallBody({ x: 16, y: 14, color: 0xe24a4a, team: 'red', hero: 'hook', facingX: 1 });
  const stabFoe = createBallBody({ x: 19.2, y: 14.3, color: 0x3d7cf0, team: 'blue', hero: 'hook', facingX: -1 });
  stabHero.suppressCombat = true;
  stabFoe.suppressCombat = true;
  stabFoe.vx = 0.6;
  stabFoe.vy = 2.4;
  const stabAim = sample({ skillPress: 2, aimX: 1, aimY: 0 });
  stabCaster.handleInput(stabHero, stabAim, [stabHero, stabFoe]);
  stabCaster.handleInput(stabHero, stabAim, [stabHero, stabFoe]);
  for (let i = 0; i < 36; i += 1) {
    stabCaster.tick(stabHero, 1 / 60, [stabHero, stabFoe]);
    stepPhysics([stabHero, stabFoe], 1 / 60);
    stabCaster.afterPhysics(stabHero, 1 / 60, [stabHero, stabFoe], false);
  }
  assert(
    stabFoe.hp <= stabFoe.maxHp - 50 + 1e-6,
    `连刺升级：3.2 格侧滑敌骑应吃满三连刺 50 伤（当前剩血 ${stabFoe.hp}）`,
  );

  // 7b. 2v2 扇面多目标横扫：同时命中前方扇区两名非重叠敌骑
  const cleaveCaster = createSkillCaster('hook');
  const cleaveHero = createBallBody({ x: 16, y: 14, color: 0xe24a4a, team: 'red', hero: 'hook', facingX: 1 });
  const cleaveA = createBallBody({ x: 18.6, y: 15.05, color: 0x3d7cf0, team: 'blue', hero: 'hook', facingX: -1 });
  const cleaveB = createBallBody({ x: 18.6, y: 12.95, color: 0x3d7cf0, team: 'blue', hero: 'nail', facingX: -1 });
  cleaveHero.suppressCombat = true;
  cleaveA.suppressCombat = true;
  cleaveB.suppressCombat = true;
  cleaveCaster.handleInput(cleaveHero, stabAim, [cleaveHero, cleaveA, cleaveB]);
  cleaveCaster.handleInput(cleaveHero, stabAim, [cleaveHero, cleaveA, cleaveB]);
  for (let i = 0; i < 36; i += 1) {
    cleaveCaster.tick(cleaveHero, 1 / 60, [cleaveHero, cleaveA, cleaveB]);
    stepPhysics([cleaveHero, cleaveA, cleaveB], 1 / 60);
    cleaveCaster.afterPhysics(cleaveHero, 1 / 60, [cleaveHero, cleaveA, cleaveB], false);
  }
  assert(
    cleaveA.hp < cleaveA.maxHp && cleaveB.hp < cleaveB.maxHp,
    `连刺升级：2v2 扇面横扫应同时命中两名近敌（A=${cleaveA.hp}, B=${cleaveB.hp}）`,
  );
}
