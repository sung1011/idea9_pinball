import { applyArmor, applyHeroArchetype, createBallBody } from './ballBody';
import {
  applyCollisionCombat,
  applyPrismBasicDart,
  applySpearReachCombat,
  spearTipHitsBody,
  spearTipReachOf,
} from './collisionDamage';
import { resetMatchFieldFx } from './matchFieldReset';
import { placeMirrorWall } from './mirrorWalls';
import { stepPhysics } from './physicsStep';
import { launchPrismShuttle, listPrismShuttles } from './prismFields';
import { setStake } from './ropeStakes';
import { computeHeroPersonalityAim, heroBotPersonalityOf } from './simpleBot';
import { createSkillCaster } from './skillCaster';
import { applySkillDamage } from './skillHits';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot, type HookTechId, type TechBranch } from './techIds';
import { HERO_IDS } from '../heroes/heroIds';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(`[verifyHeroIdentity] ${msg}`);
  }
}

function makeTech(id: HookTechId, branch: TechBranch): () => CombatTechSnapshot {
  return () => ({ ...EMPTY_COMBAT_TECHS, slots: { [id]: branch } });
}

function fireCast(slot: SkillSlot, aimX = 1, aimY = 0): ActionSample {
  return {
    aimX,
    aimY,
    hasAim: true,
    steerAim: true,
    skillPress: slot,
    confirmRelease: true,
    cancelAim: false,
  };
}

/**
 * 反同质化四项核心升级自检：
 * 1) 异化普攻形态（折星折射星镖直飞+1次折壁 / 风镰侧舷弧形镰扫 / 镜卫高账圣光刃）；
 * 2) 英雄定位解耦（镜卫4B圣光吸弹壁截飞梭疗友反击 / 钉壳静态铁砧减伤+披甲反刺+铁砧顿撞定身 vs 震锤动能狂犀）；
 * 3) B 分支真博弈取舍（钩刺1B破盾重击 / 磁环2B易伤吸波无空返冷）；
 * 4) 5 类英雄专属 AI 走位人格（弹壁借势 / 侧背游击 / 护阵游走 / 阵地锚点 / 动能冲锋）。
 */
export function verifyHeroIdentity(): void {
  resetMatchFieldFx();
  try {
    // ========== 任务 1：异化普攻形态 ==========
    // 1A) 折星【折射星镖】：中距直飞命中 + 一次借边墙镜面折射绕后命中（折弹 +25% 伤）
    {
      resetMatchFieldFx();
      const prism = createBallBody({ x: 8, y: 7, vx: 5, vy: 0, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'prism' });
      applyHeroArchetype(prism, 'prism', { resetHp: true });
      const foe = createBallBody({ x: 12.2, y: 7, vx: 0, vy: 0, color: 2, team: 'blue', hero: 'hook' });
      applyHeroArchetype(foe, 'hook', { resetHp: true });
      const directHits = applyPrismBasicDart(prism, [prism, foe]);
      assert(
        directHits.length === 1 && directHits[0]!.hitKind === 'basic' && directHits[0]!.damage >= 14 && prism.spearCdRemain > 1.2,
        `折星【折射星镖】4.2 格直飞应命中造成普攻伤害并进枪尖 CD（hits=${directHits.length}, dmg=${directHits[0]?.damage ?? 0}）`,
      );
      const directDmg = directHits[0]!.damage;

      // 一次借上墙折射命中：折星位于 (10, 2.0) 朝右上 (1, -1) 射向上墙 (y=0) 反弹至 (14, 2.0) 处敌骑
      prism.x = 10;
      prism.y = 2.0;
      prism.vx = 5;
      prism.vy = 0;
      prism.facingX = Math.SQRT1_2;
      prism.facingY = -Math.SQRT1_2;
      prism.hasAim = false;
      prism.spearCdRemain = 0;
      foe.x = 14;
      foe.y = 2.0;
      foe.hp = foe.maxHp;
      const bankHits = applyPrismBasicDart(prism, [prism, foe]);
      assert(
        bankHits.length === 1 && bankHits[0]!.damage > directDmg * 1.15,
        `折星【折射星镖】借边墙一次折射命中应触发 +25% 折弹增伤（direct=${directDmg.toFixed(1)}, bank=${bankHits[0]?.damage.toFixed(1) ?? 0}）`,
      );
    }

    // 1B) 风镰【侧舷弧形镰扫】：高速侧舷 55° 掠身命中（普通直枪无法命中侧方 55°）
    {
      resetMatchFieldFx();
      const gale = createBallBody({ x: 10, y: 7, vx: 7.2, vy: 0, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'gale' });
      applyHeroArchetype(gale, 'gale', { resetHp: true });
      const hookRef = createBallBody({ x: 10, y: 7, vx: 7.2, vy: 0, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'hook' });
      applyHeroArchetype(hookRef, 'hook', { resetHp: true });
      // 放在前方偏侧 58°、圆心距 2.85 格处
      const rad = (58 * Math.PI) / 180;
      const foe = createBallBody({
        x: 10 + Math.cos(rad) * 2.85,
        y: 7 + Math.sin(rad) * 2.85,
        vx: 0,
        vy: 0,
        color: 2,
        team: 'blue',
        hero: 'hook',
      });
      applyHeroArchetype(foe, 'hook', { resetHp: true });
      assert(!spearTipHitsBody(hookRef, foe), '普通长枪不应命中 58° 侧舷目标');
      assert(spearTipHitsBody(gale, foe), '风镰高速【侧舷弧形镰扫】应覆盖 ±72° 侧舷目标');
      const slashHits = applySpearReachCombat(gale, foe, [gale, foe]);
      assert(
        slashHits.length >= 1 && slashHits[0]!.damage > 8 && (gale.galeWindStacks ?? 0) >= 1,
        `风镰侧舷弧形镰扫应造成切向劈斩伤害并叠风势（dmg=${slashHits[0]?.damage ?? 0}, stacks=${gale.galeWindStacks ?? 0}）`,
      );
    }

    // 1C) 镜卫【高账圣光刃】：账本 ≥24 枪长延伸至 >3.0 格，且穿透 30% 重甲减伤
    {
      resetMatchFieldFx();
      const lowMirror = createBallBody({ x: 10, y: 7, vx: 5, vy: 0, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'mirror' });
      applyHeroArchetype(lowMirror, 'mirror', { resetHp: true });
      lowMirror.mirrorLedger = 0;

      const highMirror = createBallBody({ x: 10, y: 7, vx: 5, vy: 0, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'mirror' });
      applyHeroArchetype(highMirror, 'mirror', { resetHp: true });
      highMirror.mirrorLedger = 60;

      assert(
        spearTipReachOf(highMirror) > spearTipReachOf(lowMirror) + 1.0 && spearTipReachOf(highMirror) > 3.1,
        `镜卫高账本应延伸【高账圣光刃】枪长（low=${spearTipReachOf(lowMirror).toFixed(2)}, high=${spearTipReachOf(highMirror).toFixed(2)}）`,
      );
      const armoredFoe1 = createBallBody({ x: 11.9, y: 7, vx: 0, vy: 0, color: 2, team: 'blue', hero: 'nail' });
      applyHeroArchetype(armoredFoe1, 'nail', { resetHp: true });
      applyArmor(armoredFoe1, 0.4, 3);
      const lowHits = applyCollisionCombat(lowMirror, armoredFoe1, 1, 0, 6);

      const armoredFoe2 = createBallBody({ x: 11.9, y: 7, vx: 0, vy: 0, color: 2, team: 'blue', hero: 'nail' });
      applyHeroArchetype(armoredFoe2, 'nail', { resetHp: true });
      applyArmor(armoredFoe2, 0.4, 3);
      const highHits = applyCollisionCombat(highMirror, armoredFoe2, 1, 0, 6);
      assert(
        (highHits[0]?.damage ?? 0) > (lowHits[0]?.damage ?? 0) * 1.45,
        `镜卫【高账圣光刃】穿透 30% 减伤与圣光加伤应显著高于低账普攻（low=${lowHits[0]?.damage.toFixed(1)}, high=${highHits[0]?.damage.toFixed(1)}）`,
      );
    }

    // ========== 任务 2：英雄定位解耦 ==========
    // 2A) 镜卫 4B【圣光吸弹壁】直接拦截敌方折星飞梭、脉冲疗友 +16、入账 +24 并反击 20 伤光束
    {
      resetMatchFieldFx();
      const mirror = createBallBody({ x: 8, y: 7, color: 1, team: 'red', hero: 'mirror' });
      const ally = createBallBody({ x: 8.5, y: 8.2, color: 1, team: 'red', hero: 'hook' });
      ally.hp = 200;
      const enemyPrism = createBallBody({ x: 15, y: 7, color: 2, team: 'blue', hero: 'prism' });
      placeMirrorWall(mirror, 10.5, 4.8, 10.5, 9.2, 0.25, 'b');
      launchPrismShuttle(enemyPrism, -1, 0, null, null);
      for (let i = 0; i < 30; i += 1) {
        stepPhysics([mirror, ally, enemyPrism], 0.02);
      }
      assert(
        listPrismShuttles().length === 0 &&
          mirror.mirrorLedger >= 24 &&
          ally.hp >= 216 &&
          enemyPrism.hp <= enemyPrism.maxHp - 20 + 0.1,
        `镜卫 4B【圣光吸弹壁】应拦截摧毁敌方飞梭、入账 24、疗友 16 并反击 20 伤（shuttles=${listPrismShuttles().length}, ledger=${mirror.mirrorLedger}, allyHp=${ally.hp}, foeHp=${enemyPrism.hp}）`,
      );
    }

    // 2B) 钉壳静态铁砧（低速减伤 15% + 披甲近身反刺 12 + 3技能铁砧顿撞原地定身）vs 震锤动能狂犀（高/低冲势差值扩大）
    {
      resetMatchFieldFx();
      const dmgSource = createBallBody({ x: 18, y: 7, color: 2, team: 'blue', hero: 'hook' });
      const slowNail = createBallBody({ x: 10, y: 7, vx: 2.5, vy: 0, color: 1, team: 'red', hero: 'nail' });
      applyHeroArchetype(slowNail, 'nail', { resetHp: true });
      const fastNail = createBallBody({ x: 10, y: 7, vx: 6.8, vy: 0, color: 1, team: 'red', hero: 'nail' });
      applyHeroArchetype(fastNail, 'nail', { resetHp: true });
      const lostSlow = applySkillDamage(slowNail, dmgSource, 100)?.damage ?? 0;
      const lostFast = applySkillDamage(fastNail, dmgSource, 100)?.damage ?? 0;
      assert(
        Math.abs(lostSlow - 85) < 0.01 && Math.abs(lostFast - 100) < 0.01,
        `钉壳低速静态铁砧应减免 15% 伤害（slow=${lostSlow}, fast=${lostFast}）`,
      );

      // 披甲近身反刺 12
      const armoredNail = createBallBody({ x: 10, y: 7, vx: 0, vy: 0, facingX: -1, color: 1, team: 'red', hero: 'nail' });
      applyHeroArchetype(armoredNail, 'nail', { resetHp: true });
      applyArmor(armoredNail, 0.4, 3);
      const attacker = createBallBody({ x: 12.0, y: 7, vx: -6, vy: 0, facingX: -1, color: 2, team: 'blue', hero: 'hook' });
      applyHeroArchetype(attacker, 'hook', { resetHp: true });
      const attHpBefore = attacker.hp;
      applyCollisionCombat(armoredNail, attacker, 1, 0, 6);
      assert(
        attacker.hp <= attHpBefore - 12 + 0.1,
        `钉壳披甲期间遭近身攻击应反震 12 点铁棘伤（lost=${(attHpBefore - attacker.hp).toFixed(1)}）`,
      );

      // 钉壳 3·铁砧顿撞：将敌骑原地顿停定身而非像钩刺盾冲一样远距撞飞
      const slamNail = createBallBody({ x: 8, y: 7, facingX: 1, color: 1, team: 'red', hero: 'nail' });
      const slamFoe = createBallBody({ x: 10.2, y: 7, vx: -5, vy: 0, color: 2, team: 'blue', hero: 'hook' });
      slamFoe.gallopCharge = 0.9;
      const nailCaster = createSkillCaster('nail');
      nailCaster.handleInput(slamNail, fireCast(3, 1, 0), [slamNail, slamFoe]);
      for (let i = 0; i < 16 && slamFoe.pinRemain <= 0; i += 1) {
        nailCaster.tick(slamNail, 1 / 60, [slamNail, slamFoe]);
        const phys = stepPhysics([slamNail, slamFoe], 1 / 60);
        nailCaster.afterPhysics(slamNail, 1 / 60, [slamNail, slamFoe], phys.wallHitIds.includes(slamNail.id));
      }
      assert(
        slamFoe.pinRemain > 0.3 && Math.hypot(slamFoe.vx, slamFoe.vy) < 3.5 && slamFoe.gallopCharge === 0,
        `钉壳【铁砧顿撞】应原地定身敌骑并清零冲势（pin=${slamFoe.pinRemain.toFixed(2)}, spd=${Math.hypot(slamFoe.vx, slamFoe.vy).toFixed(2)}）`,
      );

      // 震锤满冲势 vs 低冲势普攻伤害显著分化
      const qHigh = createBallBody({ x: 10, y: 7, vx: 6, vy: 0, facingX: 1, color: 1, team: 'red', hero: 'quake' });
      applyHeroArchetype(qHigh, 'quake', { resetHp: true });
      qHigh.gallopCharge = 0.9;
      const qLow = createBallBody({ x: 10, y: 7, vx: 6, vy: 0, facingX: 1, color: 1, team: 'red', hero: 'quake' });
      applyHeroArchetype(qLow, 'quake', { resetHp: true });
      qLow.gallopCharge = 0.1;
      const qVic1 = createBallBody({ x: 12.0, y: 7, color: 2, team: 'blue', hero: 'hook' });
      const qVic2 = createBallBody({ x: 12.0, y: 7, color: 2, team: 'blue', hero: 'hook' });
      const hHigh = applyCollisionCombat(qHigh, qVic1, 1, 0, 6);
      const hLow = applyCollisionCombat(qLow, qVic2, 1, 0, 6);
      assert(
        (hHigh[0]?.damage ?? 0) >= (hLow[0]?.damage ?? 0) + 14,
        `震锤满势重压应大幅超越低势刮擦（high=${hHigh[0]?.damage.toFixed(1)}, low=${hLow[0]?.damage.toFixed(1)}）`,
      );
    }

    // ========== 任务 3：去套路化 B 分支真博弈取舍 ==========
    {
      resetMatchFieldFx();
      // 钩刺 1B 飞索破盾突进：削减目标 35% 护盾/重甲并追加 12 点穿甲飞撞重击
      const hook = createBallBody({ x: 8, y: 7, facingX: 1, color: 1, team: 'red', hero: 'hook' });
      const shieldedFoe = createBallBody({ x: 13, y: 7, facingX: -1, color: 2, team: 'blue', hero: 'quake' });
      shieldedFoe.quakeShieldHp = 100;
      shieldedFoe.quakeShieldRemain = 3;
      const hookB = createSkillCaster('hook', { techs: makeTech('hookPull', 'b') });
      hookB.handleInput(hook, fireCast(1, 1, 0), [hook, shieldedFoe]);
      for (let i = 0; i < 20; i += 1) {
        hookB.tick(hook, 0.02, [hook, shieldedFoe]);
      }
      assert(
        shieldedFoe.quakeShieldHp < 55,
        `钩刺 1B【飞索破盾突进】命中应削盾并追加 12 点穿甲重击（余盾=${shieldedFoe.quakeShieldHp.toFixed(1)}）`,
      );

      // 磁环 2B 逆磁引力波：命中施加 1.8s 易伤，挥空不再白送 35% 返冷
      const ring = createBallBody({ x: 8, y: 7, facingX: 1, color: 1, team: 'red', hero: 'ring' });
      const foe = createBallBody({ x: 11.5, y: 7, facingX: -1, color: 2, team: 'blue', hero: 'hook' });
      const ringB = createSkillCaster('ring', { techs: makeTech('ringWave', 'b') });
      ringB.handleInput(ring, fireCast(2, 1, 0), [ring, foe]);
      for (let i = 0; i < 15; i += 1) {
        ringB.tick(ring, 0.02, [ring, foe]);
      }
      assert(
        (foe.vulnRemain ?? 0) > 1.2 && (foe.vulnMul ?? 1) >= 1.15,
        '磁环 2B【逆磁引力波】拉敌应施加 1.8s 磁感易伤',
      );
      const ringWhiff = createSkillCaster('ring', { techs: makeTech('ringWave', 'b') });
      ringWhiff.handleInput(ring, fireCast(2, -1, 0), [ring]);
      for (let i = 0; i < 15; i += 1) {
        ringWhiff.tick(ring, 0.02, [ring]);
      }
      assert(ringWhiff.getCds()[1] > 6.5, '磁环 2B 挥空不应再白送 35% 冷却');
    }

    // ========== 任务 4：5 类英雄 AI 走位人格 ==========
    {
      resetMatchFieldFx();
      const seenPersonalities = new Set(HERO_IDS.map((h) => heroBotPersonalityOf(h)));
      assert(
        seenPersonalities.size === 5,
        `十位英雄应完整覆盖 5 类 AI 走位人格（实测=${seenPersonalities.size}）`,
      );

      // 闪弧（flank_backstab）：面对正面朝向自己的敌骑，应偏向侧后绕背而非直线怼头
      const arcBot = createBallBody({ x: 10, y: 7, vx: 5, vy: 0, facingX: 1, color: 1, team: 'red', hero: 'arc' });
      const foeFacingLeft = createBallBody({ x: 14, y: 7, vx: -2, vy: 0, facingX: -1, facingY: 0, color: 2, team: 'blue', hero: 'hook' });
      const arcAim = computeHeroPersonalityAim(arcBot, foeFacingLeft, null, [arcBot, foeFacingLeft], 1, 0, 4, [0, 0, 0, 0]);
      assert(Math.abs(arcAim.y) > 0.25, `闪弧 AI 迎敌正面应侧绕切背而非直线怼头（aim=${arcAim.x.toFixed(2)},${arcAim.y.toFixed(2)}）`);

      // 折星（wall_ricochet）：0 层星棱靠近上墙时应主动偏向墙面弹壁蓄锋
      const prismBot = createBallBody({ x: 10, y: 2.2, vx: 5, vy: 0, facingX: 1, color: 1, team: 'red', hero: 'prism' });
      const farFoe = createBallBody({ x: 18, y: 7, color: 2, team: 'blue', hero: 'hook' });
      const prismAim = computeHeroPersonalityAim(prismBot, farFoe, null, [prismBot, farFoe], 1, 0, 9, [0, 0, 0, 0]);
      assert(prismAim.y < -0.45, `折星 0 星棱近墙时 AI 应偏向墙面弹壁蓄锋（aimY=${prismAim.y.toFixed(2)}）`);

      // 井绳（zone_anchor）：远离己方索桩超过 4.8 格时应收拢回桩圈保持熟地加速
      const wellBot = createBallBody({ x: 16, y: 7, color: 1, team: 'red', hero: 'well' });
      setStake({ ownerId: wellBot.id, ownerTeam: 'red', x: 8, y: 7, radius: 0.55, remain: 6 });
      const wellFoe = createBallBody({ x: 20, y: 7, color: 2, team: 'blue', hero: 'hook' });
      const wellAim = computeHeroPersonalityAim(wellBot, wellFoe, null, [wellBot, wellFoe], 1, 0, 4, [0, 0, 0, 0]);
      assert(wellAim.x < -0.2, `井绳脱离索桩圈时 AI 应回拢己方索桩（aimX=${wellAim.x.toFixed(2)}）`);

      // 链生（guard_support）：队友残血且距离 >3.6 格时应主动靠拢护航伤友
      const chainBot = createBallBody({ x: 10, y: 7, color: 1, team: 'red', hero: 'chain' });
      const hurtAlly = createBallBody({ x: 10, y: 12, color: 1, team: 'red', hero: 'hook' });
      hurtAlly.hp = 120;
      const chainFoe = createBallBody({ x: 16, y: 7, color: 2, team: 'blue', hero: 'hook' });
      const chainAim = computeHeroPersonalityAim(chainBot, chainFoe, hurtAlly, [chainBot, hurtAlly, chainFoe], 1, 0, 6, [0, 0, 0, 0]);
      assert(chainAim.y > 0.7, `链生 AI 发现伤友时应转向贴身护航（aimY=${chainAim.y.toFixed(2)}）`);
    }
  } finally {
    resetMatchFieldFx();
  }
}
