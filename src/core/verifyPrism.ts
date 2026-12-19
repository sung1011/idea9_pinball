import { applyHeroArchetype, createBallBody, type BallBody } from './ballBody';
import { MAP_WIDTH, MAX_HP } from './constants';
import { resetMatchFieldFx } from './matchFieldReset';
import { ARMORY_HERO_GOLD_COST, createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import {
  getPinnedPrismShuttle,
  getPrismBoard,
  getPrismUltState,
  listPrismShuttles,
} from './prismFields';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot } from './techIds';
import { ULT_ENERGY_MAX } from './ultEnergy';
import { stepWarhorseGait } from './warhorseGait';
import { heroArchetypeOf, heroPassiveSlot } from '../heroes/heroArchetype';
import { heroZh, nextHero } from '../heroes/heroIds';
import {
  PRISM_BOARD,
  PRISM_LOCK,
  PRISM_SHUTTLE,
  PRISM_ULT,
  PRISM_WALL,
} from '../heroes/prismKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`verifyPrism: ${message}`);
  }
}

function fireCast(
  slot: SkillSlot,
  aimX = 1,
  aimY = 0,
  pointerX?: number,
  pointerY?: number,
): ActionSample {
  return {
    aimX,
    aimY,
    hasAim: true,
    steerAim: true,
    skillPress: slot,
    confirmRelease: true,
    cancelAim: false,
    pointerX,
    pointerY,
    hasPointer: pointerX !== undefined && pointerY !== undefined,
  };
}

function makeTech(
  patch: Partial<NonNullable<CombatTechSnapshot['slots']>>,
): () => CombatTechSnapshot {
  return () => ({
    ...EMPTY_COMBAT_TECHS,
    slots: patch,
  });
}

function stepPair(
  caster: ReturnType<typeof createSkillCaster>,
  owner: BallBody,
  roster: BallBody[],
  steps: number,
  dt = 0.02,
): void {
  for (let i = 0; i < steps; i += 1) {
    caster.tick(owner, dt, roster);
    const phys = stepPhysics(roster, dt);
    caster.afterPhysics(owner, dt, roster, phys.wallHitIds.includes(owner.id));
  }
}

export function verifyPrism(): void {
  assert(
    heroZh('prism') === '折星' &&
      heroArchetypeOf('prism').id === 'arcane' &&
      heroPassiveSlot('prism') === 4 &&
      nextHero('gale') === 'prism' &&
      nextHero('prism') === 'hook',
    '折星：基础身份、秘术底盘、4号被动槽与十英雄循环校验',
  );
  assert(
    PRISM_SHUTTLE.cd === 7.0 &&
      PRISM_LOCK.cd === 8.5 &&
      PRISM_BOARD.cd === 10.5 &&
      PRISM_WALL.cd === 1.5 &&
      PRISM_ULT.energyCost === 100,
    '折星：四技能冷却与必杀能量消耗常量校验',
  );

  resetMatchFieldFx();

  try {
    // 1. 【1·折角飞梭】基础穿敌 + 撞墙镜面反射二段命中；1A 连弹倍增（+40%/弹）；1B 空梭钉壁再按召回返冷
    {
      resetMatchFieldFx();
      const p = createBallBody({ x: MAP_WIDTH - 6.2, y: 7, color: 0xe24a4a, team: 'red', hero: 'prism' });
      const foe = createBallBody({ x: MAP_WIDTH - 2.6, y: 7, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
      const caster = createSkillCaster('prism');
      caster.handleInput(p, fireCast(1, 1, 0), [p, foe]);
      stepPair(caster, p, [p, foe], 36, 0.02);
      const baseLost = MAX_HP - foe.hp;
      assert(
        baseLost >= PRISM_SHUTTLE.damage * 2 - 0.5,
        `折星 1·飞梭基础应穿敌并撞墙折返打出二段伤害（实测=${baseLost.toFixed(1)}）`,
      );
    }

    {
      resetMatchFieldFx();
      const pA = createBallBody({ x: MAP_WIDTH - 6.2, y: 7, color: 0xe24a4a, team: 'red', hero: 'prism' });
      const foeA = createBallBody({ x: MAP_WIDTH - 2.6, y: 7, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
      const casterA = createSkillCaster('prism', { techs: makeTech({ prismShuttle: 'a' }) });
      casterA.handleInput(pA, fireCast(1, 1, 0), [pA, foeA]);
      stepPair(casterA, pA, [pA, foeA], 36, 0.02);
      const aLost = MAX_HP - foeA.hp;
      assert(
        aLost >= PRISM_SHUTTLE.damage * (1 + 1.4) - 0.5,
        `折星 1A 连弹倍增每弹应+40%伤（实测=${aLost.toFixed(1)}）`,
      );
    }

    {
      resetMatchFieldFx();
      const pB = createBallBody({ x: 8, y: 7, color: 0xe24a4a, team: 'red', hero: 'prism' });
      const foeB = createBallBody({ x: 14, y: 7, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
      // 先朝空处射出飞梭使其跑满射程后钉壁
      const casterB = createSkillCaster('prism', { techs: makeTech({ prismShuttle: 'b' }) });
      casterB.handleInput(pB, fireCast(1, 0, -1), [pB, foeB]);
      stepPair(casterB, pB, [pB, foeB], 55, 0.02);
      const pinned = getPinnedPrismShuttle(pB.id);
      assert(pinned !== null && pinned.pinnedRemain > 0.5, '折星 1B 未命中应钉壁待召回');
      // 将敌人挪到钉壁飞梭与折星之间，再按 1 召回高伤定身贯穿敌骑（无免费返冷）
      foeB.x = (pB.x + pinned!.x) * 0.5;
      foeB.y = (pB.y + pinned!.y) * 0.5;
      const cdBefore = casterB.getCds()[0];
      casterB.handleInput(pB, fireCast(1, 1, 0), [pB, foeB]);
      const cdAfter = casterB.getCds()[0];
      assert(
        Math.abs(cdBefore - cdAfter) < 0.05,
        '折星 1B 召回钉壁飞梭应为伏击陷阱而非白送 35% 冷却',
      );
      let sawRecallPin = false;
      for (let i = 0; i < 35; i += 1) {
        stepPair(casterB, pB, [pB, foeB], 1, 0.02);
        if (foeB.pinRemain > 0.1) {
          sawRecallPin = true;
        }
      }
      assert(
        MAX_HP - foeB.hp >= PRISM_SHUTTLE.branchBRecallDamage - 0.5 && sawRecallPin,
        `折星 1B 召回飞梭应沿途穿透敌骑造成 30 伤并定身（实测=${(MAX_HP - foeB.hp).toFixed(1)}, sawPin=${sawRecallPin}）`,
      );
    }

    // 2. 【2·锁舵镖】命中锁死转向 1.5s；2A 撞壁碎舵 +26 伤 +0.6s 晕；2B 反舵夺向镖劫持航向撞壁
    {
      resetMatchFieldFx();
      const p2 = createBallBody({ x: 10, y: 7, color: 0xe24a4a, team: 'red', hero: 'prism' });
      const foe2 = createBallBody({
        x: 14,
        y: 7,
        vx: 6,
        vy: 0,
        facingX: 1,
        facingY: 0,
        color: 0x3d7cf0,
        team: 'blue',
        hero: 'hook',
      });
      const caster2 = createSkillCaster('prism');
      caster2.handleInput(p2, fireCast(2, 1, 0), [p2, foe2]);
      stepPair(caster2, p2, [p2, foe2], 8, 0.02);
      assert(
        MAX_HP - foe2.hp >= PRISM_LOCK.damage - 0.5 && (foe2.steerLockRemain ?? 0) > 1.2,
        '折星 2·锁舵镖基础应造成 16 伤并施加 1.5s 锁舵',
      );
      // 锁舵期间猛打 90° 方向盘应完全无法转向
      const beforeVy = foe2.vy;
      stepWarhorseGait(foe2, { dt: 0.05, hasAim: true, aimX: 0, aimY: 1, stalled: false });
      assert(Math.abs(foe2.vy - beforeVy) < 1e-4, '折星 2·锁舵期间敌骑应完全锁死转向无法拐弯');
    }

    {
      resetMatchFieldFx();
      const p2A = createBallBody({ x: MAP_WIDTH - 6.0, y: 7, color: 0xe24a4a, team: 'red', hero: 'prism' });
      const foe2A = createBallBody({
        x: MAP_WIDTH - 2.4,
        y: 7,
        vx: 7.5,
        vy: 0,
        facingX: 1,
        facingY: 0,
        color: 0x3d7cf0,
        team: 'blue',
        hero: 'hook',
      });
      const caster2A = createSkillCaster('prism', { techs: makeTech({ prismLock: 'a' }) });
      caster2A.handleInput(p2A, fireCast(2, 1, 0), [p2A, foe2A]);
      stepPair(caster2A, p2A, [p2A, foe2A], 25, 0.02);
      assert(
        MAX_HP - foe2A.hp >= PRISM_LOCK.damage + PRISM_LOCK.branchASlamDamage - 0.5 &&
          foe2A.stunRemain > 0.1,
        '折星 2A 锁舵撞壁应追加 26 伤与 0.6s 眩晕',
      );
    }

    {
      resetMatchFieldFx();
      // 2B 反舵夺向镖：靠近上墙的敌骑原本水平行进，命中瞬间航向被劫持向上墙并以 ≥7.8 速锁舵撞壁
      const p2B = createBallBody({
        x: 10,
        y: 3.2,
        vx: 4,
        vy: 0,
        facingX: 1,
        facingY: 0,
        color: 0xe24a4a,
        team: 'red',
        hero: 'prism',
      });
      const foe2B = createBallBody({
        x: 13.5,
        y: 2.2,
        vx: 5,
        vy: 0,
        facingX: 1,
        facingY: 0,
        color: 0x3d7cf0,
        team: 'blue',
        hero: 'hook',
      });
      const caster2B = createSkillCaster('prism', { techs: makeTech({ prismLock: 'b' }) });
      caster2B.handleInput(p2B, fireCast(2, 1, -0.28), [p2B, foe2B]);
      stepPair(caster2B, p2B, [p2B, foe2B], 6, 0.02);
      assert(
        foe2B.vy < -5.0 && (foe2B.steerLockRemain ?? 0) > 1.2,
        `折星 2B 反舵夺向镖命中应将敌骑强行掰向最近边墙并锁舵（vy=${foe2B.vy.toFixed(2)}, lock=${foe2B.steerLockRemain ?? 0}）`,
      );
    }

    // 3. 【3·弹力斜板】基础纯 1.25× 镜面反弹（不附带免费伤害/冲撞）；3A 飞梭三散射；3B 独占弹射板
    {
      resetMatchFieldFx();
      const p3 = createBallBody({ x: 8, y: 7, color: 0xe24a4a, team: 'red', hero: 'prism' });
      p3.spearCdRemain = 5;
      const foe3 = createBallBody({ x: 14, y: 7, vx: -6.5, vy: 0, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
      foe3.spearCdRemain = 5;
      const caster3 = createSkillCaster('prism');
      caster3.handleInput(p3, fireCast(3, 1, 0, 11.4, 7), [p3, foe3]);
      stepPair(caster3, p3, [p3, foe3], 9, 0.02);
      assert(getPrismBoard(p3.id) !== null, '折星 3·弹力斜板应立起实体板');
      let maxBounceVx = 0;
      for (let i = 0; i < 30; i += 1) {
        stepPair(caster3, p3, [p3, foe3], 1, 0.02);
        if (foe3.vx > maxBounceVx) {
          maxBounceVx = foe3.vx;
        }
      }
      assert(
        maxBounceVx >= PRISM_BOARD.bounceSpeedMin - 0.5 && foe3.hp === MAX_HP,
        `折星 3·基础斜板应将冲来的敌骑 1.25× 反弹且不附带免费伤害（maxVx=${maxBounceVx.toFixed(2)}, hp=${foe3.hp}）`,
      );
    }

    {
      resetMatchFieldFx();
      const p3A = createBallBody({ x: 8, y: 7, color: 0xe24a4a, team: 'red', hero: 'prism' });
      const foe3A = createBallBody({ x: 20, y: 7, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
      const caster3A = createSkillCaster('prism', { techs: makeTech({ prismBoard: 'a' }) });
      caster3A.handleInput(p3A, fireCast(3, 1, 0, 11.2, 7), [p3A, foe3A]);
      stepPair(caster3A, p3A, [p3A, foe3A], 10, 0.02);
      caster3A.handleInput(p3A, fireCast(1, 1, 0), [p3A, foe3A]);
      let maxShuttles = 0;
      for (let i = 0; i < 20; i += 1) {
        stepPair(caster3A, p3A, [p3A, foe3A], 1, 0.02);
        maxShuttles = Math.max(maxShuttles, listPrismShuttles().length);
      }
      assert(maxShuttles >= 3, `折星 3A 飞梭撞己方斜板应分裂为 3 道扇形飞梭（实测=${maxShuttles}）`);
    }

    {
      resetMatchFieldFx();
      const p3B = createBallBody({ x: 8, y: 7, color: 0xe24a4a, team: 'red', hero: 'prism' });
      p3B.spearCdRemain = 5;
      const ally3B = createBallBody({ x: 13.8, y: 5.9, vx: -6.5, vy: 0, color: 0xe24a4a, team: 'red', hero: 'hook' });
      const foe3B = createBallBody({ x: 13.8, y: 8.1, vx: -6.5, vy: 0, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
      foe3B.spearCdRemain = 5;
      foe3B.gallopCharge = 1.0;
      const caster3B = createSkillCaster('prism', { techs: makeTech({ prismBoard: 'b' }) });
      caster3B.handleInput(p3B, fireCast(3, 1, 0, 11.4, 7), [p3B, ally3B, foe3B]);
      let sawAllyRam = false;
      let sawFoeSteerLock = false;
      for (let i = 0; i < 30; i += 1) {
        stepPair(caster3B, p3B, [p3B, ally3B, foe3B], 1, 0.02);
        if (ally3B.activeRamRemain > 0) {
          sawAllyRam = true;
        }
        if ((foe3B.steerLockRemain ?? 0) > 0.1) {
          sawFoeSteerLock = true;
        }
      }
      assert(
        sawAllyRam &&
          ally3B.quakeShieldHp === 0 &&
          sawFoeSteerLock &&
          foe3B.hp <= MAX_HP - PRISM_BOARD.branchBEnemyDamage + 0.5,
        `折星 3B 独占弹射板应赋予友军主动撞窗（不再白送护盾），并对撞板敌骑造成 16 伤与锁舵（ram=${sawAllyRam}, sh=${ally3B.quakeShieldHp}, lock=${sawFoeSteerLock}, foeHp=${foe3B.hp}）`,
      );
    }

    // 4. 【4·弹壁蓄锋(被动)】撞壁保速并叠层（基础上限 2 层 / A 派上限 3 层+12 伤 / B 派 18 盾+减冷）
    {
      resetMatchFieldFx();
      const p4 = createBallBody({ x: 1.4, y: 7, vx: -7.5, vy: 0, color: 0xe24a4a, team: 'red', hero: 'prism' });
      applyHeroArchetype(p4, 'prism', { resetHp: true });
      const foe4 = createBallBody({ x: 18, y: 7, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
      const caster4 = createSkillCaster('prism', { techs: makeTech({ prismWall: 'b' }) });
      // 先让 1 技能进入冷却以验证 4B 减冷
      caster4.handleInput(p4, fireCast(1, 0, 1), [p4, foe4]);
      const cdBeforeWall = caster4.getCds()[0];
      p4.x = 1.05;
      p4.vx = -8.0;
      p4.vy = 0;
      stepPair(caster4, p4, [p4, foe4], 2, 0.02);
      assert(
        (p4.prismWallStacks ?? 0) >= 1 &&
          Math.hypot(p4.vx, p4.vy) >= 7.2 &&
          p4.quakeShieldHp >= PRISM_WALL.branchBShield - 0.5 &&
          caster4.getCds()[0] <= cdBeforeWall - PRISM_WALL.branchBCdRefundSec + 0.35,
        `折星被动弹壁蓄锋（含 4B）撞壁应不掉速、叠加星棱、给 18 盾并缩减主动技冷却（stacks=${p4.prismWallStacks}, spd=${Math.hypot(p4.vx, p4.vy).toFixed(2)}, sh=${p4.quakeShieldHp}, cd=${caster4.getCds()[0].toFixed(2)}）`,
      );
    }

    // 5. 【5·星轨狂飙(必杀)】10.8 极速穿敌 32 伤 + 撞壁自动折射追踪最近存活敌骑
    {
      resetMatchFieldFx();
      const p5 = createBallBody({ x: MAP_WIDTH - 4.8, y: 7, color: 0xe24a4a, team: 'red', hero: 'prism' });
      p5.ultEnergy = ULT_ENERGY_MAX;
      const foe5A = createBallBody({ x: MAP_WIDTH - 2.3, y: 7, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
      const foe5B = createBallBody({ x: MAP_WIDTH - 3.6, y: 3.8, color: 0x3d7cf0, team: 'blue', hero: 'nail' });
      const caster5 = createSkillCaster('prism');
      caster5.handleInput(p5, fireCast(5, 1, 0), [p5, foe5A, foe5B]);
      stepPair(caster5, p5, [p5, foe5A, foe5B], 45, 0.02);
      const st = getPrismUltState(p5.id);
      assert(
        st !== null &&
          st.bounceCount >= 1 &&
          MAX_HP - foe5A.hp >= PRISM_ULT.damage - 0.5 &&
          MAX_HP - foe5B.hp >= PRISM_ULT.damage - 0.5,
        `折星 5·星轨狂飙应穿敌撞墙后自动折射追击第二目标（bounces=${st?.bounceCount ?? 0}, dA=${(MAX_HP - foe5A.hp).toFixed(1)}, dB=${(MAX_HP - foe5B.hp).toFixed(1)}）`,
      );
    }

    // 6. 骑士名册星穹金币招募折星闭环
    {
      const meta = createMetaStore(memoryMetaStorage());
      assert(!meta.isHeroUnlocked('prism'), '折星初始不应免费解锁');
      const failPoor = meta.unlockArmoryHero('prism');
      assert(!failPoor.ok, '金币不足时不能招募折星');
      meta.gmAdjustGold(ARMORY_HERO_GOLD_COST + 40);
      const okBuy = meta.unlockArmoryHero('prism');
      assert(
        okBuy.ok && meta.isHeroUnlocked('prism') && meta.getState().gold === 40,
        '消耗 160 金币应成功招募折星并准确扣费',
      );
    }
  } finally {
    resetMatchFieldFx();
  }
}
