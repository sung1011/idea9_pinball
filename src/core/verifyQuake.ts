import { applyArmor, applyRefract, createBallBody } from './ballBody';
import { applyCollisionCombat } from './collisionDamage';
import { LEFT_PILLAR, MAX_HP } from './constants';
import { resetMatchFieldFx } from './matchFieldReset';
import { getMirrorWall, placeMirrorWall } from './mirrorWalls';
import { stepPhysics } from './physicsStep';
import { listQuakeFissures, listQuakeRubbles } from './quakeFields';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot, type HookTechId, type TechBranch } from './techIds';
import { ULT_ENERGY_MAX } from './ultEnergy';

function withTech(id: HookTechId, branch: TechBranch): () => CombatTechSnapshot {
  return () => ({ ...EMPTY_COMBAT_TECHS, slots: { [id]: branch } });
}
import { setArenaPillarsEnabled } from './wallBounce';
import { nextHero } from '../heroes/heroIds';
import {
  QUAKE_FISSURE,
  QUAKE_LEAP,
  QUAKE_ROAR,
  QUAKE_SWING,
  QUAKE_ULT,
} from '../heroes/quakeKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyQuake] ${msg}`);
  }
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

export function verifyQuake(): void {
  assert(
    QUAKE_SWING.cd === 7 &&
      QUAKE_FISSURE.cd === 10 &&
      QUAKE_LEAP.cd === 11 &&
      QUAKE_ROAR.cd === 12 &&
      QUAKE_ULT.energyCost === 100,
    '震锤：技能冷却与能量消耗常量校验',
  );
  assert(nextHero('mirror') === 'quake' && nextHero('quake') === 'gale', '震锤：英雄循环镜卫→震锤→风镰');

  resetMatchFieldFx();
  setArenaPillarsEnabled(true);

  try {
    // 1. 【1·摆锤】马速动量加成伤害 + 击飞；无敌砸墙反冲提速开主动撞窗
    const q1 = createBallBody({ x: 14, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
    const f1 = createBallBody({ x: 16.5, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
    const fSlow = createBallBody({ x: 16.5, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
    const caster = createSkillCaster('quake');

    // 低速摆锤 vs 满速摆锤
    q1.vx = 0;
    q1.vy = 0;
    caster.handleInput(q1, fireCast(1, 1, 0), [q1, fSlow]);
    const slowHits = caster.tick(q1, 0.2, [q1, fSlow]);
    const slowDmg = slowHits.reduce((s, h) => s + h.damage, 0);

    caster.reset();
    q1.vx = 8.0;
    q1.vy = 0;
    caster.handleInput(q1, fireCast(1, 1, 0), [q1, f1]);
    const fastHits = caster.tick(q1, 0.2, [q1, f1]);
    const fastDmg = fastHits.reduce((s, h) => s + h.damage, 0);
    assert(
      fastDmg > slowDmg + 12 && f1.vx >= 8.0,
      `摆锤：满速动量伤 (${fastDmg}) 应显著高于静止摆锤 (${slowDmg}) 并大力抽飞敌人`,
    );

    // 基础摆锤空挥砸墙不再免费反冲；1B「旋风重锤」解锁借壁反冲弹射 + 撞窗
    caster.reset();
    const qBaseWall = createBallBody({ x: 1.8, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
    caster.handleInput(qBaseWall, fireCast(1, -1, 0), [qBaseWall]);
    caster.tick(qBaseWall, 0.2, [qBaseWall]);
    assert(qBaseWall.activeRamRemain === 0, '摆锤：基础空挥砸墙不白送反冲撞窗（归 1B 解锁）');

    const wallCasterB = createSkillCaster('quake', { techs: withTech('quakeSwing', 'b') });
    const qWall = createBallBody({ x: 1.8, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
    wallCasterB.handleInput(qWall, fireCast(1, -1, 0), [qWall]);
    wallCasterB.tick(qWall, 0.2, [qWall]);
    assert(
      qWall.vx >= 7.4 && qWall.activeRamRemain > 0,
      `摆锤：1B 空挥砸中边墙应借反作用力弹冲至 7.5 速并开启撞窗 (vx=${qWall.vx})`,
    );

    // 2. 【2·裂地】基础仅留裂隙震伤；2B「撼柱拆障波」解锁震碎敌方镜壁并触发 3.4 格余震追加伤害
    caster.reset();
    resetMatchFieldFx();
    const q2Base = createBallBody({ x: 14, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
    const mBaseEnemy = createBallBody({ x: 22, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'mirror' });
    placeMirrorWall(mBaseEnemy, 18, 8.5, 18, 11.5);
    caster.handleInput(q2Base, fireCast(2, 1, 0), [q2Base, mBaseEnemy]);
    caster.tick(q2Base, 0.25, [q2Base, mBaseEnemy]);
    assert(getMirrorWall(mBaseEnemy.id) !== null, '裂地：基础不拆障爆余震（归 2B 解锁）');

    resetMatchFieldFx();
    const fissureCasterB = createSkillCaster('quake', { techs: withTech('quakeFissure', 'b') });
    const q2 = createBallBody({ x: 14, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
    const mirrorEnemy = createBallBody({ x: 22, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'mirror' });
    const sideVictim = createBallBody({ x: 18, y: 12.2, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
    placeMirrorWall(mirrorEnemy, 18, 8.5, 18, 11.5);
    assert(getMirrorWall(mirrorEnemy.id) !== null, '裂地测前应存在敌方镜壁');

    fissureCasterB.handleInput(q2, fireCast(2, 1, 0), [q2, mirrorEnemy, sideVictim]);
    const fisHits = fissureCasterB.tick(q2, 0.25, [q2, mirrorEnemy, sideVictim]);
    assert(
      getMirrorWall(mirrorEnemy.id) === null &&
        sideVictim.hp < MAX_HP &&
        fisHits.some((h) => h.victimId === sideVictim.id) &&
        listQuakeFissures().length === 1,
      '裂地：2B 应直接一锤震碎敌方镜壁并触发余震炸伤侧翼敌人',
    );

    // 3. 【3·踏岳】腾空越过场地矮柱与镜壁落地重踏眩晕 + 荣耀大道【裂岳踏破】冷却返还
    resetMatchFieldFx();
    let leapTechOn = true;
    const leapCaster = createSkillCaster('quake', {
      techs: () => ({ ...EMPTY_COMBAT_TECHS, quakeLeap: leapTechOn }),
    });
    const q3 = createBallBody({
      x: LEFT_PILLAR.x - 2.2,
      y: LEFT_PILLAR.y,
      color: 0xe24a4a,
      team: 'red',
      hero: 'quake',
    });
    const landFoe = createBallBody({
      x: LEFT_PILLAR.x + 2.3,
      y: LEFT_PILLAR.y,
      color: 0x3d7cf0,
      team: 'blue',
      hero: 'hook',
    });
    leapCaster.handleInput(q3, fireCast(3, 1, 0), [q3, landFoe]);
    let landHitsTotal = 0;
    for (let i = 0; i < 14; i += 1) {
      const h1 = leapCaster.tick(q3, 0.04, [q3, landFoe]);
      const pRes = stepPhysics([q3, landFoe], 0.04);
      const h2 = leapCaster.afterPhysics(q3, 0.04, [q3, landFoe], pRes.wallHitIds.includes(q3.id));
      landHitsTotal += h1.length + h2.length;
    }
    const cdAfterLeap = leapCaster.getCds()[2];
    assert(
      q3.x > LEFT_PILLAR.x + 1.2 &&
        landHitsTotal > 0 &&
        landFoe.hp <= MAX_HP - (QUAKE_LEAP.landDamage + 8) + 0.5 &&
        landFoe.stunRemain > 0 &&
        cdAfterLeap < QUAKE_LEAP.cd - 2.0,
      `踏岳：应无视矮柱腾空跨越至柱后重踏震晕敌人，且【裂岳踏破】强化返还冷却 (x=${q3.x}, cd=${cdAfterLeap})`,
    );
    leapTechOn = false;

    // 4. 【4·怒铠】基础纯提供 40 护盾 + 满势（不含免费贯甲破甲）；4A「狂犀破甲吼」解锁 2 次 75% 穿甲贯甲重击
    caster.reset();
    const q4Base = createBallBody({ x: 14, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
    caster.handleInput(q4Base, fireCast(4, 1, 0), [q4Base]);
    caster.tick(q4Base, 0.05, [q4Base]);
    assert(
      q4Base.quakeShieldHp === QUAKE_ROAR.shieldHp && q4Base.quakeCrushRemain === 0,
      '怒铠：基础怒铠纯提供 40 战意护盾（贯甲破甲归 4A 解锁）',
    );

    const roarCasterA = createSkillCaster('quake', { techs: withTech('quakeRoar', 'a') });
    const q4 = createBallBody({ x: 14, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
    const tankFoe = createBallBody({ x: 15.8, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'nail' });
    applyArmor(tankFoe, 3.5, 0.4); // 正常碰撞仅受 40% 伤，4A 贯甲重击无视 75% 减伤
    applyRefract(tankFoe, 2.2);
    roarCasterA.handleInput(q4, fireCast(4, 1, 0), [q4]);
    roarCasterA.tick(q4, 0.05, [q4]);
    assert(
      q4.quakeShieldHp === QUAKE_ROAR.shieldHp &&
        q4.quakeCrushRemain > 3.5 &&
        q4.quakeCrushCharges === 2 &&
        Math.hypot(q4.vx, q4.vy) >= 7.9,
      '怒铠：4A 应立即获得 40 战意护盾、8.0 满速冲锋与 2 次贯甲重击状态',
    );
    q4.facingX = 1;
    q4.facingY = 0;
    q4.hasAim = false;
    const crushHits = applyCollisionCombat(q4, tankFoe, 1, 0, 8);
    assert(
      crushHits.length > 0 && crushHits[0].damage >= 24 && q4.quakeCrushCharges === 1,
      `怒铠：4A 贯甲重击枪尖应穿透重甲+折光打出高额破甲伤并消耗 1 层 (dmg=${crushHits[0]?.damage})`,
    );

    // 5. 【5·陨星贯阵】顶推沿途敌骑撞墙触发 54+26 碎壁巨伤与 1.1s 眩晕
    caster.reset();
    resetMatchFieldFx();
    const q5 = createBallBody({ x: 5.5, y: 10, color: 0xe24a4a, team: 'red', hero: 'quake' });
    q5.ultEnergy = ULT_ENERGY_MAX;
    const victim5 = createBallBody({ x: 3.6, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
    caster.handleInput(q5, fireCast(5, -1, 0), [q5, victim5]);
    for (let i = 0; i < 20; i += 1) {
      caster.tick(q5, 0.04, [q5, victim5]);
      const pRes = stepPhysics([q5, victim5], 0.04);
      caster.afterPhysics(q5, 0.04, [q5, victim5], pRes.wallHitIds.includes(q5.id));
    }
    assert(
      victim5.hp <= MAX_HP - (QUAKE_ULT.baseDamage + QUAKE_ULT.wallSlamBonus) + 0.5 &&
        victim5.stunRemain > 0.3 &&
        listQuakeRubbles().length >= 1,
      `陨星贯阵：顶敌撞墙应造成 80 点碎壁巨伤、眩晕并留下碎石减速带 (hp=${victim5.hp}, stun=${victim5.stunRemain})`,
    );
  } finally {
    resetMatchFieldFx();
    setArenaPillarsEnabled(false);
  }
}
