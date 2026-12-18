import { createBallBody } from './ballBody';
import { MAX_HP } from './constants';
import {
  getGaleBoomerang,
  listGaleCyclones,
  listGaleSlipstreams,
  listGaleStormUlts,
} from './galeFields';
import { resetMatchFieldFx } from './matchFieldReset';
import { stepPhysics } from './physicsStep';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot, type HookTechId, type TechBranch } from './techIds';
import { ULT_ENERGY_MAX } from './ultEnergy';

function withTech(id: HookTechId, branch: TechBranch): () => CombatTechSnapshot {
  return () => ({ ...EMPTY_COMBAT_TECHS, slots: { [id]: branch } });
}
import { nextHero } from '../heroes/heroIds';
import {
  GALE_BOOMERANG,
  GALE_CYCLONE,
  GALE_SLIPSTREAM,
  GALE_SWALLOW,
  GALE_ULT,
} from '../heroes/galeKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyGale] ${msg}`);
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

export function verifyGale(): void {
  assert(
    GALE_BOOMERANG.cd === 7.5 &&
      GALE_SLIPSTREAM.cd === 10 &&
      GALE_SWALLOW.cd === 9 &&
      GALE_CYCLONE.cd === 12 &&
      GALE_ULT.energyCost === 100,
    '风镰：技能冷却与能量消耗常量校验',
  );
  assert(
    nextHero('quake') === 'gale' && nextHero('gale') === 'prism' && nextHero('prism') === 'hook',
    '风镰：英雄循环震锤→风镰→折星→钩刺',
  );

  resetMatchFieldFx();

  try {
    // 1. 【1·旋镰】去程 + 回程双段割裂；1A 骑马接刀返还冷却并重置枪尖；1B 回程拉近敌人
    const g1 = createBallBody({ x: 10, y: 10, color: 0xe24a4a, team: 'red', hero: 'gale' });
    g1.spearCdRemain = 1.4;
    const foe1 = createBallBody({ x: 14.2, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
    const caster = createSkillCaster('gale', {
      techs: () => ({ ...EMPTY_COMBAT_TECHS, galeBlade: true }),
    });

    caster.handleInput(g1, fireCast(1, 1, 0), [g1, foe1]);
    let caughtResetSpear = false;
    for (let i = 0; i < 45; i += 1) {
      g1.vx = 0;
      g1.vy = 0;
      caster.tick(g1, 0.04, [g1, foe1]);
      stepPhysics([g1, foe1], 0.04);
      if (i >= 6 && getGaleBoomerang(g1.id) === null) {
        caughtResetSpear = g1.spearCdRemain === 0;
        break;
      }
    }
    const cdRemain = caster.getCds()[0];
    assert(
      getGaleBoomerang(g1.id) === null &&
        foe1.hp <= MAX_HP - (GALE_BOOMERANG.outDamage + GALE_BOOMERANG.returnDamage + 8) + 0.5 &&
        caughtResetSpear &&
        cdRemain < GALE_BOOMERANG.cd - 1.5 - 1.5,
      `旋镰：1A 应打出去程+回程双段伤害，接刀返还冷却且重置枪尖 (hp=${foe1.hp}, spearReset=${caughtResetSpear}, cd=${cdRemain})`,
    );

    // 2. 【2·风轨】基础纯顺风跑道加速（不伤敌）；2B「逆风裂道」解锁敌方逆风受割裂伤害
    resetMatchFieldFx();
    const baseCaster = createSkillCaster('gale');
    const g2 = createBallBody({ x: 8, y: 10, color: 0xe24a4a, team: 'red', hero: 'gale' });
    g2.vx = 4.5;
    g2.vy = 0;
    const windFoe = createBallBody({ x: 14.2, y: 10.8, color: 0x3d7cf0, team: 'blue', hero: 'nail' });
    baseCaster.handleInput(g2, fireCast(2, 1, 0), [g2, windFoe]);
    baseCaster.tick(g2, 0.05, [g2, windFoe]);
    for (let i = 0; i < 9; i += 1) {
      stepPhysics([g2, windFoe], 0.04);
    }
    assert(
      listGaleSlipstreams().length === 1 &&
        Math.hypot(g2.vx, g2.vy) > 8.6 &&
        g2.galeStreamRemain > 0 &&
        windFoe.hp === MAX_HP,
      `风轨：基础风轨我方突破 8.0 上限提速 (${Math.hypot(g2.vx, g2.vy).toFixed(2)})，不再白送敌方割裂伤（归 2B 解锁）`,
    );

    resetMatchFieldFx();
    const streamCasterB = createSkillCaster('gale', { techs: withTech('galeStream', 'b') });
    const g2B = createBallBody({ x: 8, y: 10, color: 0xe24a4a, team: 'red', hero: 'gale' });
    const windFoeB = createBallBody({ x: 14.2, y: 10.8, color: 0x3d7cf0, team: 'blue', hero: 'nail' });
    streamCasterB.handleInput(g2B, fireCast(2, 1, 0), [g2B, windFoeB]);
    streamCasterB.tick(g2B, 0.05, [g2B, windFoeB]);
    for (let i = 0; i < 9; i += 1) {
      stepPhysics([g2B, windFoeB], 0.04);
    }
    assert(windFoeB.hp <= MAX_HP - GALE_SLIPSTREAM.enemyDamage + 0.5, '风轨：2B 敌方入轨应受逆风割裂伤');

    // 3. 【3·燕返】基础仅在有旋镰时瞬跃刀位环斩（不白送撞窗）；3A 解锁撞窗+回声斩；3B 解锁无旋镰滑步+破风刃
    resetMatchFieldFx();
    baseCaster.reset();
    const g3 = createBallBody({ x: 10, y: 10, color: 0xe24a4a, team: 'red', hero: 'gale' });
    const nearBladeFoe = createBallBody({ x: 15.2, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
    baseCaster.handleInput(g3, fireCast(1, 1, 0), [g3, nearBladeFoe]);
    for (let i = 0; i < 10; i += 1) {
      baseCaster.tick(g3, 0.04, [g3, nearBladeFoe]);
      stepPhysics([g3, nearBladeFoe], 0.04);
    }
    assert(getGaleBoomerang(g3.id) !== null, '燕返测前旋镰应在空中');
    const hpBeforeBlink = nearBladeFoe.hp;
    baseCaster.handleInput(g3, fireCast(3, 1, 0), [g3, nearBladeFoe]);
    baseCaster.tick(g3, 0.04, [g3, nearBladeFoe]);
    assert(
      g3.x > 13.2 &&
        getGaleBoomerang(g3.id) === null &&
        nearBladeFoe.hp <= hpBeforeBlink - GALE_SWALLOW.blinkSlashDamage + 0.5 &&
        g3.activeRamRemain === 0,
      '燕返（基础有镰态）：应瞬间折跃至旋镰坐标挥出环斩，不白送主动撞窗（归 3A 解锁）',
    );

    // 基础无旋镰态严格空发（不免费滑步射破风刃）；3B「起风留涡」解锁滑步 + 破风刃
    resetMatchFieldFx();
    baseCaster.reset();
    const g3BaseSolo = createBallBody({ x: 12, y: 10, color: 0xe24a4a, team: 'red', hero: 'gale' });
    const baseKiteFoe = createBallBody({ x: 16.2, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
    baseCaster.handleInput(g3BaseSolo, fireCast(3, -1, 0), [g3BaseSolo, baseKiteFoe]);
    assert(Math.abs(g3BaseSolo.x - 12) < 1e-5 && baseKiteFoe.hp === MAX_HP, '燕返：基础无旋镰不应免费滑步射破风刃（归 3B）');

    resetMatchFieldFx();
    const swallowCasterB = createSkillCaster('gale', { techs: withTech('galeSwallow', 'b') });
    const g3Solo = createBallBody({ x: 12, y: 10, color: 0xe24a4a, team: 'red', hero: 'gale' });
    const kiteFoe = createBallBody({ x: 16.2, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
    swallowCasterB.handleInput(g3Solo, fireCast(3, -1, 0), [g3Solo, kiteFoe]);
    for (let i = 0; i < 7; i += 1) {
      swallowCasterB.tick(g3Solo, 0.04, [g3Solo, kiteFoe]);
      stepPhysics([g3Solo, kiteFoe], 0.04);
    }
    assert(
      g3Solo.x < 9.5 && kiteFoe.hp <= MAX_HP - GALE_SWALLOW.windBoltDamage + 0.5,
      `燕返（3B 无镰态）：应向后灵巧拉扯滑步并向敌人射出破风刃造成伤害 (x=${g3Solo.x}, foeHp=${kiteFoe.hp})`,
    );

    // 4. 【4·龙卷】偏转敌骑直线冲刺朝向 + 强化穿过龙卷的【旋镰】
    resetMatchFieldFx();
    baseCaster.reset();
    const g4 = createBallBody({ x: 10, y: 10, color: 0xe24a4a, team: 'red', hero: 'gale' });
    const charger = createBallBody({ x: 14.0, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'hook' });
    charger.vx = -2.6;
    charger.vy = 0;
    baseCaster.handleInput(g4, fireCast(4, 1, 0), [g4, charger]);
    for (let i = 0; i < 16; i += 1) {
      g4.vx = 0;
      g4.vy = 0;
      baseCaster.tick(g4, 0.04, [g4, charger]);
      stepPhysics([g4, charger], 0.04);
    }
    assert(
      listGaleCyclones().length === 1 && Math.abs(charger.vy) > 0.35 && charger.hp < MAX_HP,
      `龙卷：应持续割裂敌骑并偏转打歪其直线冲锋航向 (vy=${charger.vy}, hp=${charger.hp})`,
    );
    // 投出旋镰穿过龙卷 -> 自动升级为狂风巨镰 empowered=true
    baseCaster.handleInput(g4, fireCast(1, 1, 0), [g4, charger]);
    for (let i = 0; i < 9; i += 1) {
      g4.vx = 0;
      g4.vy = 0;
      baseCaster.tick(g4, 0.04, [g4, charger]);
      stepPhysics([g4, charger], 0.04);
    }
    assert(
      getGaleBoomerang(g4.id)?.empowered === true,
      '龙卷联动：旋镰飞穿己方龙卷时应卷起狂风升级为增幅巨镰',
    );

    // 5. 【5·暴风骑阵】三镰公转切割 + 8.8 破限巡航 + 终结齐射风爆
    resetMatchFieldFx();
    baseCaster.reset();
    const g5 = createBallBody({ x: 15, y: 10, color: 0xe24a4a, team: 'red', hero: 'gale' });
    g5.ultEnergy = ULT_ENERGY_MAX;
    const stormVictim = createBallBody({ x: 17.8, y: 10, color: 0x3d7cf0, team: 'blue', hero: 'nail' });
    baseCaster.handleInput(g5, fireCast(5, 1, 0), [g5, stormVictim]);
    baseCaster.tick(g5, 0.04, [g5, stormVictim]);
    assert(listGaleStormUlts().length === 1, '暴风骑阵：释放后应激活飓风眼公转刀阵');
    for (let i = 0; i < 85; i += 1) {
      g5.x = 15;
      g5.y = 10;
      stormVictim.x = 17.8;
      stormVictim.y = 10;
      baseCaster.tick(g5, 0.04, [g5, stormVictim]);
      stepPhysics([g5, stormVictim], 0.04);
    }
    assert(
      listGaleStormUlts().length === 0 &&
        stormVictim.hp <= MAX_HP - (GALE_ULT.bladeDamage + GALE_ULT.finaleDamage),
      `暴风骑阵：公转飞镰与终结风爆应连续重创范围内敌人 (hp=${stormVictim.hp})`,
    );
  } finally {
    resetMatchFieldFx();
  }
}
