import {
  canonicalToDisplaySlot,
  displaySlotToCanonical,
  HERO_ARCHETYPES,
  heroActiveSlots,
  heroArchetypeOf,
  heroKitProfileOf,
  heroPassiveSlot,
} from '../heroes/heroArchetype';
import { HERO_IDS } from '../heroes/heroIds';
import { createActionBus } from '../input/actionBus';
import { bindPcInput } from '../input/pcInput';
import { createTouchPad } from '../input/touchPad';
import { applyHeroArchetype, createBallBody, speedCapOf } from './ballBody';
import { applyCollisionCombat } from './collisionDamage';
import { resetStakes, setStake } from './ropeStakes';
import { createSkillCaster } from './skillCaster';
import { resolveBallBall } from './wallBounce';
import { stepWarhorseGait } from './warhorseGait';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(`[verifyHeroArchetypes] ${msg}`);
  }
}

export function verifyHeroArchetypes(): void {
  // 1) 全 9 骑士 3 主动 + 1 必杀 + 1 常驻被动映射完备性
  for (const hero of HERO_IDS) {
    const profile = heroKitProfileOf(hero);
    const arch = heroArchetypeOf(hero);
    assert(Boolean(HERO_ARCHETYPES[arch.id]) && profile.passive.icdSec > 0, `英雄 ${hero} 应映射到合法底盘原型且含被动内置冷却`);
    const pSlot = heroPassiveSlot(hero);
    const actives = heroActiveSlots(hero);
    const union = new Set<number>([pSlot, ...actives]);
    assert(
      actives.length === 3 && union.size === 4 && [1, 2, 3, 4].every((s) => union.has(s)),
      `英雄 ${hero} 的 3 主动槽与 1 被动槽应互不重复且完整覆盖 1..4 规范槽`,
    );
    for (const d of [1, 2, 3] as const) {
      const c = displaySlotToCanonical(hero, d);
      assert(
        canonicalToDisplaySlot(hero, c) === d,
        `英雄 ${hero} 显示键 ${d} -> 规范槽 ${c} 双向映射应一致`,
      );
    }
    assert(
      displaySlotToCanonical(hero, 4) === 5 &&
        canonicalToDisplaySlot(hero, 5) === 4 &&
        canonicalToDisplaySlot(hero, pSlot) === 'P',
      `英雄 ${hero} 必杀应映射至 4 键、被动槽 ${pSlot} 应映射至 P`,
    );
  }

  // 2) 四型物理底盘参数差异（纯公式测试球保持默认基线不侵入）
  const bareBall = createBallBody({ x: 5, y: 5, color: 0xff0000, hero: 'quake' });
  assert(
    !bareBall.archetypeApplied && bareBall.maxHp === 300 && bareBall.mass === 1 && bareBall.radius === 1,
    '未启用底盘的纯公式测试球应保持默认 300 血 / 质量 1 / 半径 1',
  );

  const heavy = createBallBody({ x: 10, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
  applyHeroArchetype(heavy, 'quake', { resetHp: true });
  const light = createBallBody({ x: 11.8, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'arc' });
  applyHeroArchetype(light, 'arc', { resetHp: true });
  const balanced = createBallBody({ x: 6, y: 6, color: 0xe24a4a, team: 'red', hero: 'hook' });
  applyHeroArchetype(balanced, 'hook', { resetHp: true });
  const arcane = createBallBody({ x: 6, y: 14, color: 0x3d7cf0, team: 'blue', hero: 'mirror' });
  applyHeroArchetype(arcane, 'mirror', { resetHp: true });

  assert(
    heavy.maxHp === 355 &&
      heavy.mass === 1.35 &&
      heavy.radius === 1.08 &&
      speedCapOf(heavy) === 7.4 &&
      light.maxHp === 260 &&
      light.mass === 0.78 &&
      light.radius === 0.94 &&
      speedCapOf(light) === 8.7 &&
      balanced.maxHp === 300 &&
      balanced.mass === 1 &&
      arcane.maxHp === 280 &&
      arcane.mass === 0.9,
    '四型底盘（重装/轻骑/均衡/异能）应正确写入血量、质量、半径与极速上限',
  );

  // 3) 非对称质量球球碰撞：等速对撞时重装战犀回退显著小于疾速轻骑
  heavy.x = 10;
  heavy.y = 10;
  heavy.vx = 6;
  heavy.vy = 0;
  light.x = 11.9;
  light.y = 10;
  light.vx = -6;
  light.vy = 0;
  const ov = resolveBallBall(heavy, light);
  assert(ov !== null, '重装与轻骑重叠应触发质量碰撞分离');
  const heavyDv = Math.abs(heavy.vx - 6);
  const lightDv = Math.abs(light.vx - -6);
  assert(
    lightDv > heavyDv * 1.5,
    `质量碰撞下轻骑速度变化应显著大于重装（heavyDv=${heavyDv.toFixed(2)}, lightDv=${lightDv.toFixed(2)}）`,
  );

  // 4) 战马步态转向差异 + 枪尖 CD 与异能普攻特质
  const heavyTurn = createBallBody({ x: 10, y: 10, vx: 6, vy: 0, facingX: 1, facingY: 0, color: 1, hero: 'quake' });
  applyHeroArchetype(heavyTurn, 'quake', { resetHp: true });
  const lightTurn = createBallBody({ x: 10, y: 10, vx: 6, vy: 0, facingX: 1, facingY: 0, color: 2, hero: 'gale' });
  applyHeroArchetype(lightTurn, 'gale', { resetHp: true });
  for (let i = 0; i < 12; i += 1) {
    stepWarhorseGait(heavyTurn, { dt: 1 / 60, hasAim: true, aimX: 0, aimY: 1 });
    stepWarhorseGait(lightTurn, { dt: 1 / 60, hasAim: true, aimX: 0, aimY: 1 });
  }
  assert(
    lightTurn.facingY > heavyTurn.facingY * 1.25,
    `轻骑压弯转向角速度应显著快于重装战犀（lightY=${lightTurn.facingY.toFixed(3)}, heavyY=${heavyTurn.facingY.toFixed(3)}）`,
  );

  // 镜卫普攻稳步蓄账 + 轻骑短枪 CD + 闪弧背刺加伤 + 链生普攻疗友
  const mAtt = createBallBody({ x: 10, y: 10, vx: 7, vy: 0, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'mirror' });
  applyHeroArchetype(mAtt, 'mirror', { resetHp: true });
  const mVic = createBallBody({ x: 11.9, y: 10, vx: 0, vy: 0, facingX: -1, facingY: 0, color: 2, team: 'blue', hero: 'hook' });
  applyHeroArchetype(mVic, 'hook', { resetHp: true });
  mAtt.mirrorLedger = 0;
  applyCollisionCombat(mAtt, mVic, 1, 0, 7);
  assert(mAtt.mirrorLedger >= 6, `镜卫普攻命中应稳定 +6 反照账本，实际 ${mAtt.mirrorLedger}`);

  const cAtt = createBallBody({ x: 10, y: 10, vx: 7, vy: 0, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'chain' });
  applyHeroArchetype(cAtt, 'chain', { resetHp: true });
  const cAlly = createBallBody({ x: 10, y: 13, color: 1, team: 'red', hero: 'hook' });
  applyHeroArchetype(cAlly, 'hook', { resetHp: true });
  cAlly.hp = 150;
  const cVic = createBallBody({ x: 11.9, y: 10, vx: 0, vy: 0, facingX: -1, facingY: 0, color: 2, team: 'blue', hero: 'hook' });
  applyHeroArchetype(cVic, 'hook', { resetHp: true });
  applyCollisionCombat(cAtt, cVic, 1, 0, 7, 7, 0, 7, 0, false, [cAtt, cAlly, cVic]);
  assert(cAlly.hp >= 160, `链生普攻命中敌骑应同步脉冲治疗近旁伤友 +10，实际 ${cAlly.hp}`);

  const aFront = createBallBody({ x: 10, y: 10, vx: 7, vy: 0, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'arc' });
  applyHeroArchetype(aFront, 'arc', { resetHp: true });
  const vFace = createBallBody({ x: 11.9, y: 10, vx: 0, vy: 0, facingX: -1, facingY: 0, color: 2, team: 'blue', hero: 'hook' });
  applyHeroArchetype(vFace, 'hook', { resetHp: true });
  const frontHits = applyCollisionCombat(aFront, vFace, 1, 0, 7);
  assert(Math.abs(aFront.spearCdRemain - 1.15) < 0.05, `闪弧轻骑枪尖冷却应为 1.15s，实际 ${aFront.spearCdRemain}`);

  const aRear = createBallBody({ x: 10, y: 10, vx: 7, vy: 0, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'arc' });
  applyHeroArchetype(aRear, 'arc', { resetHp: true });
  const vBack = createBallBody({ x: 11.9, y: 10, vx: 0, vy: 0, facingX: 1, facingY: 0, color: 2, team: 'blue', hero: 'hook' });
  applyHeroArchetype(vBack, 'hook', { resetHp: true });
  const rearHits = applyCollisionCombat(aRear, vBack, 1, 0, 7);
  assert(
    (rearHits[0]?.damage ?? 0) > (frontHits[0]?.damage ?? 0) * 1.15,
    '闪弧从敌骑背后戳中应触发雷刃背刺加伤',
  );

  // 5) 9 骑士 0 按键常驻被动自动触发核验
  // 5a) 钩刺：勒马急刹 >=0.32s 回正自动触发蓄势弹射
  const pHook = createBallBody({ x: 10, y: 10, vx: 3, vy: 0, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'hook' });
  applyHeroArchetype(pHook, 'hook', { resetHp: true });
  const hookCaster = createSkillCaster('hook');
  pHook.reiningIntensity = 0.65;
  hookCaster.tick(pHook, 0.36, [pHook]);
  pHook.reiningIntensity = 0.05;
  hookCaster.tick(pHook, 0.02, [pHook]);
  assert(
    Math.hypot(pHook.vx, pHook.vy) >= 9.5 && pHook.activeRamRemain > 0 && (pHook.passiveIcdRemain ?? 0) > 0,
    '钩刺被动「蓄势弹射」应在勒马回正后自动爆发高速冲刺与主动撞窗',
  );

  // 5b) 磁环：撞墙自动展开随身磁环
  const pRing = createBallBody({ x: 10, y: 10, color: 1, team: 'red', hero: 'ring' });
  applyHeroArchetype(pRing, 'ring', { resetHp: true });
  const ringCaster = createSkillCaster('ring');
  ringCaster.afterPhysics(pRing, 0.016, [pRing], true);
  ringCaster.tick(pRing, 0.016, [pRing]);
  assert(pRing.fieldRemain > 0, '磁环被动「超导辉环」应在撞墙后自动展开随身磁场');

  // 5c) 钉壳：受到重击自动披甲
  const pNail = createBallBody({ x: 10, y: 10, color: 1, team: 'red', hero: 'nail' });
  applyHeroArchetype(pNail, 'nail', { resetHp: true });
  const nailCaster = createSkillCaster('nail');
  nailCaster.tick(pNail, 0.016, [pNail]);
  pNail.hp -= 24;
  nailCaster.tick(pNail, 0.016, [pNail]);
  assert(pNail.armorRemain > 0, '钉壳被动「玄甲铁垒」应在受重击后自动披挂重甲');

  // 5d) 链生：近旁伤友自动牵起愈链
  const pChain = createBallBody({ x: 10, y: 10, color: 1, team: 'red', hero: 'chain' });
  applyHeroArchetype(pChain, 'chain', { resetHp: true });
  const pChainAlly = createBallBody({ x: 13, y: 10, color: 1, team: 'red', hero: 'hook' });
  applyHeroArchetype(pChainAlly, 'hook', { resetHp: true });
  pChainAlly.hp = 160;
  const chainCaster = createSkillCaster('chain');
  chainCaster.tick(pChain, 0.016, [pChain, pChainAlly]);
  assert(pChainAlly.healRemain > 0, '链生被动「圣律愈链」应自动向近旁伤友牵起回血圣链');

  // 5e) 闪弧：自动淬毒武装掠刃
  const pArc = createBallBody({ x: 10, y: 10, color: 1, team: 'red', hero: 'arc' });
  applyHeroArchetype(pArc, 'arc', { resetHp: true });
  const arcCaster = createSkillCaster('arc');
  arcCaster.tick(pArc, 0.016, [pArc]);
  assert(pArc.grazeRemain > 0, '闪弧被动「雷刃淬毒」应自动武装枪刃淬毒');

  // 5f) 井绳：近桩 5.5 格触发熟地加速
  resetStakes();
  const pWell = createBallBody({ x: 10, y: 10, color: 1, team: 'red', hero: 'well' });
  applyHeroArchetype(pWell, 'well', { resetHp: true });
  const wellCaster = createSkillCaster('well');
  setStake({ ownerId: pWell.id, ownerTeam: 'red', x: 12.5, y: 10, radius: 5.5, remain: 6 });
  wellCaster.tick(pWell, 0.016, [pWell]);
  assert(
    pWell.wellStakeNear === true && speedCapOf(pWell) > 8.8,
    '井绳身处己方索桩 5.5 格内应激活被动游猎加速',
  );
  resetStakes();

  // 5g) 镜卫：单次受重伤自动触发折光
  const pMirror = createBallBody({ x: 10, y: 10, color: 1, team: 'red', hero: 'mirror' });
  applyHeroArchetype(pMirror, 'mirror', { resetHp: true });
  const mirrorCaster = createSkillCaster('mirror');
  mirrorCaster.tick(pMirror, 0.016, [pMirror]);
  pMirror.hp -= 24;
  mirrorCaster.tick(pMirror, 0.016, [pMirror]);
  assert(pMirror.refractRemain > 0, '镜卫被动「圣镜折光」应在单次受重创后自动触发折光');

  // 5h) 震锤：持续满势冲锋自动触发战犀怒铠（基础提供纯战意护盾，贯甲重击归 4A 解锁）
  const pQuake = createBallBody({ x: 10, y: 10, color: 1, team: 'red', hero: 'quake' });
  applyHeroArchetype(pQuake, 'quake', { resetHp: true });
  const quakeCaster = createSkillCaster('quake');
  pQuake.gallopCharge = 0.85;
  quakeCaster.tick(pQuake, 0.6, [pQuake]);
  assert(
    pQuake.quakeShieldRemain > 0 && pQuake.quakeCrushRemain === 0,
    '震锤被动「战犀怒铠」应在满势冲锋后自动获得战意护盾（贯甲重击归 4A 解锁）',
  );

  // 5i) 风镰：满 3 层风势提速并备弹旋风，下次主动施法沿玩家朝向放出龙卷（不再自动索敌当炮台）
  const pGale = createBallBody({ x: 10, y: 10, color: 1, team: 'red', hero: 'gale' });
  applyHeroArchetype(pGale, 'gale', { resetHp: true });
  const pGaleFoe = createBallBody({ x: 14, y: 10, color: 2, team: 'blue', hero: 'hook' });
  applyHeroArchetype(pGaleFoe, 'hook', { resetHp: true });
  pGale.galeWindStacks = 3;
  pGale.galeWindRemain = 4;
  assert(speedCapOf(pGale) > 9.5, '风镰 3 层风势应显著提升极速上限');
  const galeCaster = createSkillCaster('gale');
  galeCaster.tick(pGale, 0.016, [pGale, pGaleFoe]);
  assert(pGale.galeCycloneArmed === true && (pGale.passiveIcdRemain ?? 0) === 0, '风镰满 3 层风势应先备弹旋风而非自动朝近敌开火');
  galeCaster.handleInput(
    pGale,
    { aimX: 1, aimY: 0, hasAim: true, steerAim: true, skillPress: 1, confirmRelease: true, cancelAim: false },
    [pGale, pGaleFoe],
  );
  galeCaster.tick(pGale, 0.12, [pGale, pGaleFoe]);
  galeCaster.tick(pGale, 0.05, [pGale, pGaleFoe]);
  assert((pGale.passiveIcdRemain ?? 0) > 0 && !pGale.galeCycloneArmed, '风镰备弹后施放主动技能应沿朝向放出龙卷并进入内冷');

  // 6) 战斗 3 主动 + 1 必杀 + 1 被动微章 UI 与 PC 键位映射核验
  const host = document.createElement('div');
  document.body.appendChild(host);
  try {
    const bus = createActionBus();
    const pad = createTouchPad(host, bus, { holdMs: 0 });
    pad.sync({
      aimingSlot: 0,
      skillCds: [0, 0, 0, 0],
      fineTuneOn: false,
      hero: 'ring',
      energy: 100,
    });
    const activeBtns = host.querySelectorAll<HTMLButtonElement>('button.touchSkillBtn');
    const ultBtn = host.querySelector<HTMLButtonElement>('button.touchUltBtn');
    const passiveBadge = host.querySelector<HTMLElement>('[data-passive-badge="1"]');
    assert(
      activeBtns.length === 3 &&
        ultBtn !== null &&
        passiveBadge !== null &&
        activeBtns[0]?.dataset.slot === '2' &&
        activeBtns[1]?.dataset.slot === '3' &&
        activeBtns[2]?.dataset.slot === '4',
      '磁环战斗轮盘应呈现 3 主动（规范槽 2/3/4）+ 1 必杀 + 1 常驻被动微章',
    );
    activeBtns[0]!.click();
    assert(bus.sample(0, 0).skillPress === 2, '磁环点击主动 1 键应触发规范槽 2（斥波）');

    const canvas = document.createElement('canvas');
    host.appendChild(canvas);
    const unbind = bindPcInput({
      bus,
      canvas,
      getTransform: () => ({ scale: 20, offsetX: 0, offsetY: 0 }),
      getAimingSlot: () => 0,
      getHero: () => 'ring',
    });
    try {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', cancelable: true }));
      assert(bus.sample(0, 0).skillPress === 2, 'PC 按 1 键对磁环应映射至规范槽 2');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '4', cancelable: true }));
      assert(bus.sample(0, 0).skillPress === 5, 'PC 按 4 键应映射至必杀规范槽 5');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', cancelable: true }));
      assert(bus.sample(0, 0).skillPress === 5, 'PC 按空格键应映射至必杀规范槽 5');
    } finally {
      unbind();
    }
  } finally {
    host.remove();
  }
}
