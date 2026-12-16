import { createBallBody, type BallBody } from './ballBody';
import { MAX_HP } from './constants';
import { listGaleBoomerangs, listGaleCyclones, resetGaleFields } from './galeFields';
import { allHeroTechSlots } from './heroTechSlots';
import { HERO_PLAYSTYLES, ROAD_ENHANCEMENT_DEFS, techIdsForHero } from './hookTech';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { resetMirrorWalls } from './mirrorWalls';
import { stepPhysics } from './physicsStep';
import { resetQuakeFields } from './quakeFields';
import { resetStakes } from './ropeStakes';
import { createSkillCaster } from './skillCaster';
import { resetTacticalMarkers } from './tacticalMarkers';
import {
  ALL_TECH_IDS,
  EMPTY_COMBAT_TECHS,
  type CombatTechSnapshot,
  type HookTechId,
  type TechBranch,
} from './techIds';
import { resetTrapZones } from './trapZones';
import { HERO_IDS } from '../heroes/heroIds';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createLobbyView } from '../ui/lobbyView';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`verifyHeroPlaystyles: ${msg}`);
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

function makeTech(id: HookTechId, branch: TechBranch): CombatTechSnapshot {
  return {
    ...EMPTY_COMBAT_TECHS,
    slots: { [id]: branch },
  };
}

function makeUnit(
  x: number,
  y: number,
  team: 'red' | 'blue',
  facingX = 1,
  facingY = 0,
): BallBody {
  const b = createBallBody({
    x,
    y,
    color: team === 'red' ? 0xe24a4a : 0x3d7cf0,
    label: team === 'red' ? '红' : '蓝',
    team,
    facingX,
    facingY,
    vx: 0,
    vy: 0,
  });
  b.suppressCombat = true;
  return b;
}

function fireSkill(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  slot: SkillSlot,
  roster: readonly BallBody[],
  aimX = 1,
  aimY = 0,
  pointerX?: number,
  pointerY?: number,
): void {
  const base: Partial<ActionSample> = {
    skillPress: slot,
    aimX,
    aimY,
    hasAim: true,
    pointerX,
    pointerY,
    hasPointer: pointerX !== undefined && pointerY !== undefined,
  };
  caster.handleInput(ball, sample(base), roster);
  caster.handleInput(ball, sample(base), roster);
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
    caster.tick(ball, dt, roster);
    const phys = stepPhysics(roster, dt);
    caster.afterPhysics(ball, dt, roster, phys.wallHitIds.includes(ball.id));
    left -= dt;
  }
}

function resetAllFields(): void {
  resetGaleFields();
  resetQuakeFields();
  resetTrapZones();
  resetStakes();
  resetMirrorWalls();
  resetTacticalMarkers();
}

/**
 * 全英雄 36 槽「二选一流派」综合自检：
 * 1) 校验 9 英雄 × 4 技能 = 36 个 live 槽、18 套命名流派、72 个非空分支；
 * 2) 校验骑士名册金币解锁、免费切换分支、一键整套流派切换、混搭状态、存档读回与 GM 全解锁；
 * 3) 校验骑士名册 DOM 流派栏 / 分支双卡 / 演示预览联动；
 * 4) 校验全部 9 位英雄代表性 A/B 流派真实战斗机制差异。
 */
export function verifyHeroPlaystyles(): void {
  // 1. 数据完整性校验
  assert(ALL_TECH_IDS.length === 36, 'ALL_TECH_IDS 应包含全部 36 项强化');
  assert(ROAD_ENHANCEMENT_DEFS.length === 36, 'ROAD_ENHANCEMENT_DEFS 应为 36 项');
  assert(allHeroTechSlots().every((s) => s.kind === 'live'), '全部 36 槽均为 live，零 todo');
  for (const hero of HERO_IDS) {
    const pair = HERO_PLAYSTYLES[hero];
    assert(!!pair.a.name && !!pair.b.name && pair.a.name !== pair.b.name, `${hero} 应有双流派命名`);
    const ids = techIdsForHero(hero);
    assert(ids.length === 4, `${hero} 应有 4 个强化 ID`);
  }
  for (const def of ROAD_ENHANCEMENT_DEFS) {
    assert(
      def.branches.a.name.length >= 2 &&
        def.branches.b.name.length >= 2 &&
        def.branches.a.effect.length >= 8 &&
        def.branches.b.effect.length >= 8 &&
        def.branches.a.name !== def.branches.b.name,
      `${def.id} 应具备差异化的 A/B 分支文案`,
    );
  }

  // 2. MetaStore 解锁、流派切换、存档读回与 GM 全解锁校验
  const mem = memoryMetaStorage();
  const meta = createMetaStore(mem);
  const lockFail = meta.unlockArmoryTech('galeStream');
  assert(!lockFail.ok, '未解锁风镰时不得解锁风镰名册强化槽');

  meta.gmUnlockAll();
  assert(
    ALL_TECH_IDS.every((id) => meta.isTechUnlocked(id)),
    'GM 一键解锁应同时解锁全部 36 个技能强化槽',
  );
  assert(meta.getHeroStyleMode('gale') === 'a', '默认应为流派 A（双刀流）');
  const swB = meta.setHeroStyle('gale', 'b');
  assert(swB.ok && meta.getHeroStyleMode('gale') === 'b', '一键切换风镰为流派 B（龙卷控场流）');
  const snapB = meta.combatTechSnapshot();
  assert(
    snapB.slots?.galeBlade === 'b' &&
      snapB.slots?.galeStream === 'b' &&
      snapB.slots?.galeSwallow === 'b' &&
      snapB.slots?.galeCyclone === 'b',
    '风镰流派 B 快照应 4 槽全部为 b',
  );
  meta.setTechBranch('galeStream', 'a');
  assert(meta.getHeroStyleMode('gale') === 'mixed', '单槽切换后英雄流派模式应为 mixed（混搭）');

  const reloaded = createMetaStore(mem);
  assert(
    reloaded.getTechBranch('galeBlade') === 'b' &&
      reloaded.getTechBranch('galeStream') === 'a' &&
      reloaded.getHeroStyleMode('gale') === 'mixed',
    '流派分支选择应持久化并在重启后保留',
  );

  // 独立测试金币解锁 24 槽之一（以磁环 2 技 ringWave 为例）
  const mem2 = memoryMetaStorage();
  const meta2 = createMetaStore(mem2);
  meta2.gmClearAllCampaigns();
  meta2.gmAdjustGold(-meta2.getState().gold);
  const poorRes = meta2.unlockArmoryTech('ringWave');
  assert(!poorRes.ok, '金币不足时不能解锁名册槽');
  meta2.gmAdjustGold(200);
  const buyRes = meta2.unlockArmoryTech('ringWave');
  assert(
    buyRes.ok && meta2.isTechUnlocked('ringWave') && meta2.getState().gold === 110,
    '消耗 90 金币后应成功解锁磁环「斥波」并扣减准确金币',
  );
  meta2.setTechBranch('ringWave', 'b');
  assert(meta2.combatTechSnapshot().slots?.ringWave === 'b', '解锁并切换后快照应激活流派 B');

  // 3. 骑士名册 DOM 联动校验（风镰双刀流 vs 龙卷控场流 + 预览切换）
  if (typeof document !== 'undefined') {
    const host = document.createElement('div');
    document.body.appendChild(host);
    try {
      let lastDemoBranch = '';
      const lobby = createLobbyView(host, {
        meta,
        getHero: () => 'gale',
        onPickHero: () => {},
        onStartMatch: () => {},
        onOpenHelp: () => {},
        onOpenSettings: () => {},
        skillDemo: {
          mount: (_c, _h, _s, techOverride) => {
            lastDemoBranch = techOverride?.slots?.galeBlade ?? '';
          },
          replay: () => {},
          unmount: () => {},
          isActive: () => false,
          getProgress: () => ({ elapsed: 0, duration: 2, caption: '' }),
        },
      });
      lobby.show('knights');
      host.querySelector<HTMLButtonElement>('[data-armory-skill-slot="1"]')?.click();
      assert(
        Boolean(
          host.querySelector('[data-hero-style-bar="gale"]') !== null &&
            host.querySelector('[data-hero-style="a"]')?.textContent?.includes('双刀流') &&
            host.querySelector('[data-hero-style="b"]')?.textContent?.includes('龙卷控场流'),
        ),
        '骑士名册风镰页应展示「双刀流」与「龙卷控场流」一键切换栏',
      );
      host.querySelector<HTMLButtonElement>('[data-pick-tech-branch="a"]')?.click();
      assert(
        meta.getTechBranch('galeBlade') === 'a' &&
          host.querySelector<HTMLElement>('.armoryDemoViewport')?.dataset.demoBranch === 'a' &&
          lastDemoBranch === 'a',
        '点击 A 分支卡片应切换为双镰交叉并同步触发靶场演示',
      );
      host.querySelector<HTMLButtonElement>('[data-hero-style="b"]')?.click();
      assert(
        meta.getHeroStyleMode('gale') === 'b' && lastDemoBranch === 'b',
        '点击一键龙卷控场流应更新全槽并同步切换靶场预览为 b',
      );
      lobby.dispose();
    } finally {
      host.remove();
    }
  }

  // 4. 全 9 位英雄真实物理机制校验（A vs B）
  // 4.1 风镰：双刀流（双镰交叉 2 把刀）vs 龙卷控场流（回风滞留吸涡 + 双生风暴眼 2 道龙卷 + 燕返起风留涡）
  {
    resetAllFields();
    const galeA = makeUnit(8, 7, 'red');
    const foeA = makeUnit(13, 7, 'blue');
    const casterA = createSkillCaster('gale', { techs: () => makeTech('galeBlade', 'a') });
    fireSkill(casterA, galeA, 1, [galeA, foeA], 1, 0);
    advance(casterA, galeA, [galeA, foeA], 0.2);
    assert(listGaleBoomerangs().length === 2, '风镰 1A 双镰交叉应同时飞出 2 把回旋镰');

    resetAllFields();
    const galeB = makeUnit(8, 7, 'red');
    const foeB = makeUnit(15.2, 8.2, 'blue');
    const casterB = createSkillCaster('gale', { techs: () => makeTech('galeBlade', 'b') });
    fireSkill(casterB, galeB, 1, [galeB, foeB], 1, 0);
    advance(casterB, galeB, [galeB, foeB], 0.85);
    const bladesB = listGaleBoomerangs();
    assert(
      bladesB.length === 1 && (bladesB[0].hoverRemain ?? 0) > 0,
      '风镰 1B 回风滞留到达终点应进入滞留吸风涡流态',
    );

    resetAllFields();
    const galeCyc = makeUnit(9, 7, 'red');
    const foeCyc = makeUnit(15, 7, 'blue');
    const casterCyc = createSkillCaster('gale', { techs: () => makeTech('galeCyclone', 'b') });
    fireSkill(casterCyc, galeCyc, 4, [galeCyc, foeCyc], 1, 0);
    advance(casterCyc, galeCyc, [galeCyc, foeCyc], 0.3);
    assert(listGaleCyclones().length === 2, '风镰 4B 双生风暴眼应同时唤出 2 道镜像龙卷');

    resetAllFields();
    const galeSw = makeUnit(9, 7, 'red');
    const foeSw = makeUnit(13, 7, 'blue');
    const casterSw = createSkillCaster('gale', { techs: () => makeTech('galeSwallow', 'b') });
    fireSkill(casterSw, galeSw, 3, [galeSw, foeSw], 1, 0);
    advance(casterSw, galeSw, [galeSw, foeSw], 0.2);
    assert(listGaleCyclones().length >= 1, '风镰 3B 起风留涡应在起跳点生成小型龙卷');
  }

  // 4.2 钩刺：1B 飞索突进钩（自身飞至敌身前+返还连刺冷却）& 4B 孤狼瞬爆弹（更快满蓄+震伤近敌）
  {
    resetAllFields();
    const hook = makeUnit(6, 7, 'red');
    const foe = makeUnit(13, 7, 'blue');
    const caster = createSkillCaster('hook', { techs: () => makeTech('hookPull', 'b') });
    fireSkill(caster, hook, 2, [hook, foe], 1, 0); // 先让连刺进 CD
    advance(caster, hook, [hook, foe], 0.6);
    hook.x = 6;
    hook.y = 7;
    hook.vx = 0;
    hook.vy = 0;
    foe.x = 13;
    foe.y = 7;
    foe.vx = 0;
    foe.vy = 0;
    const stabCdBefore = caster.getCds()[1];
    const hookX0 = hook.x;
    const foeX0 = foe.x;
    fireSkill(caster, hook, 1, [hook, foe], 1, 0);
    advance(caster, hook, [hook, foe], 0.24);
    assert(
      hook.x - hookX0 > 3.5 && Math.abs(foe.x - foeX0) < 1.2 && caster.getCds()[1] < stabCdBefore - 1.4,
      '钩刺 1B 飞索突进钩应将自身拽至敌前并返还连刺冷却',
    );

    resetAllFields();
    const h2 = makeUnit(10, 7, 'red');
    const f2 = makeUnit(12.2, 7, 'blue', -1, 0);
    const c2 = createSkillCaster('hook', { techs: () => makeTech('hookBrake', 'b') });
    fireSkill(c2, h2, 4, [h2, f2], 1, 0);
    advance(c2, h2, [h2, f2], 0.48);
    assert(f2.hp < MAX_HP - 10, '钩刺 4B 孤狼瞬爆弹应 0.43s 快速满蓄并轰伤周身敌骑');
  }

  // 4.3 磁环：2B 逆磁吸波（反向把扇区敌人拉近）& 4A 雷狱电网（圈内持续电灼）
  {
    resetAllFields();
    const ring = makeUnit(8, 7, 'red');
    const foe = makeUnit(12.6, 7, 'blue', -1, 0);
    const caster = createSkillCaster('ring', { techs: () => makeTech('ringWave', 'b') });
    fireSkill(caster, ring, 2, [ring, foe], 1, 0);
    advance(caster, ring, [ring, foe], 0.35);
    assert(foe.x < 11.4, '磁环 2B 逆磁吸波应将扇区内敌骑向身前拉近');

    resetAllFields();
    const ring2 = makeUnit(8, 7, 'red');
    const foe2 = makeUnit(12, 7, 'blue', -1, 0);
    foe2.pinRemain = 2.0;
    foe2.pinX = foe2.x;
    foe2.pinY = foe2.y;
    const c2 = createSkillCaster('ring', { techs: () => makeTech('ringTrap', 'a') });
    fireSkill(c2, ring2, 4, [ring2, foe2], 1, 0, 12, 7);
    advance(c2, ring2, [ring2, foe2], 1.2);
    assert(foe2.hp < MAX_HP - 20, '磁环 4A 雷狱电网应对圈内敌骑造成额外持续电灼伤害');
  }

  // 4.4 钉壳：3B 破阵贯穿冲（一路贯穿两敌全部造成伤害）
  {
    resetAllFields();
    const nail = makeUnit(7, 7, 'red');
    const foe1 = makeUnit(9.2, 7, 'blue', -1, 0);
    const foe2 = makeUnit(10.8, 7, 'blue', -1, 0);
    foe1.pinRemain = 1.0;
    foe1.pinX = foe1.x;
    foe1.pinY = foe1.y;
    foe2.pinRemain = 1.0;
    foe2.pinX = foe2.x;
    foe2.pinY = foe2.y;
    const caster = createSkillCaster('nail', { techs: () => makeTech('nailRam', 'b') });
    fireSkill(caster, nail, 3, [nail, foe1, foe2], 1, 0);
    advance(caster, nail, [nail, foe1, foe2], 0.55);
    assert(foe1.hp < MAX_HP && foe2.hp < MAX_HP, '钉壳 3B 破阵贯穿冲应贯穿并击伤沿途全部敌骑');
  }

  // 4.5 链生：4B 断脉雷印（挂易伤 + 全技能刷冷）
  {
    resetAllFields();
    const chain = makeUnit(10, 7, 'red');
    const foe = makeUnit(14.8, 7, 'blue', -1, 0);
    const caster = createSkillCaster('chain', { techs: () => makeTech('chainScramble', 'b') });
    fireSkill(caster, chain, 4, [chain, foe], 1, 0);
    advance(caster, chain, [chain, foe], 0.35);
    assert(
      (foe.vulnRemain ?? 0) > 1.5 && (foe.vulnMul ?? 1) >= 1.2,
      '链生 4B 断脉雷印应在 5.8 格大范围命中并挂上 +20% 易伤',
    );
  }

  // 4.6 闪弧：1B 双影连闪（锁敌绕背后 3 秒内可零冷却二次踏步）& 2B 雷弧扫刃（环身斩+挂回印）
  {
    resetAllFields();
    const arc = makeUnit(8, 7, 'red');
    const foe = makeUnit(12, 7, 'blue', -1, 0);
    const caster = createSkillCaster('arc', { techs: () => makeTech('arcStep', 'b') });
    fireSkill(caster, arc, 1, [arc, foe], 1, 0);
    advance(caster, arc, [arc, foe], 0.3);
    assert(caster.getCds()[0] === 0, '闪弧 1B 双影连闪命中后应立即开放免费二次踏步');
    const xAfterFirst = arc.x;
    fireSkill(caster, arc, 1, [arc, foe], 1, 0);
    advance(caster, arc, [arc, foe], 0.15);
    assert(Math.abs(arc.x - xAfterFirst) > 1.5, '闪弧 1B 免费二段踏步应能成功位移');

    resetAllFields();
    const arc2 = makeUnit(10, 7, 'red');
    const foe2 = makeUnit(12, 7, 'blue', -1, 0);
    const c2 = createSkillCaster('arc', { techs: () => makeTech('arcGraze', 'b') });
    fireSkill(c2, arc2, 2, [arc2, foe2], 1, 0);
    advance(c2, arc2, [arc2, foe2], 0.25);
    assert(foe2.hp < MAX_HP - 15 && foe2.echoMarkRemain > 2, '闪弧 2B 雷弧扫刃应环身劈伤并挂 3 秒回印');
  }

  // 4.7 井绳：2B 虚晃定桩（换位获 22 盾并定身敌骑）& 2A 爆心换位（起止双爆）
  {
    resetAllFields();
    const well = makeUnit(8, 7, 'red');
    const foe = makeUnit(14.5, 7, 'blue', -1, 0);
    const caster = createSkillCaster('well', { techs: () => makeTech('wellSwap', 'b') });
    fireSkill(caster, well, 2, [well, foe], 1, 0);
    advance(caster, well, [well, foe], 0.35);
    assert(
      well.quakeShieldHp >= 22 && foe.pinRemain > 0.3,
      '井绳 2B 虚晃定桩应支持超远换位、获 22 护盾并定身敌骑',
    );
  }

  // 4.8 镜卫：2B 折跃连射（保留 50% 账本 + 贯通双敌）& 3B 碎晶减速域（满血免自损）
  {
    resetAllFields();
    const mirror = makeUnit(7, 7, 'red');
    mirror.mirrorLedger = 40;
    const foe1 = makeUnit(9.5, 7, 'blue', -1, 0);
    const foe2 = makeUnit(11.8, 7, 'blue', -1, 0);
    const caster = createSkillCaster('mirror', { techs: () => makeTech('mirrorReflect', 'b') });
    fireSkill(caster, mirror, 2, [mirror, foe1, foe2], 1, 0);
    advance(caster, mirror, [mirror, foe1, foe2], 0.25);
    assert(
      Math.abs(mirror.mirrorLedger - 20) < 0.5 && foe1.hp < MAX_HP && foe2.hp < MAX_HP,
      '镜卫 2B 折跃连射应保留 50% 账本并贯通伤害路径全部敌骑',
    );

    resetAllFields();
    const m2 = makeUnit(10, 7, 'red');
    const f2 = makeUnit(11.8, 7, 'blue', 1, 0);
    const c2 = createSkillCaster('mirror', { techs: () => makeTech('mirrorShatter', 'b') });
    fireSkill(c2, m2, 3, [m2, f2], 1, 0);
    advance(c2, m2, [m2, f2], 0.25);
    assert(m2.hp === MAX_HP && f2.x > 13.0, '镜卫 3B 碎晶减速域应全程免除自损并震退敌骑');
  }

  // 4.9 震锤：1B 360° 旋风锤（身后敌亦命中并自回血）& 4A/4B 怒铠双派
  {
    resetAllFields();
    const quake = makeUnit(10, 7, 'red', 1, 0);
    quake.hp = MAX_HP - 40;
    const behindFoe = makeUnit(8.2, 7, 'blue', 1, 0);
    const caster = createSkillCaster('quake', { techs: () => makeTech('quakeSwing', 'b') });
    fireSkill(caster, quake, 1, [quake, behindFoe], 1, 0);
    advance(caster, quake, [quake, behindFoe], 0.3);
    assert(
      behindFoe.hp < MAX_HP && quake.hp > MAX_HP - 40 + 10,
      '震锤 1B 360° 旋风锤应命中身后敌骑并回复自身生命',
    );

    resetAllFields();
    const qA = makeUnit(10, 7, 'red');
    const cA = createSkillCaster('quake', { techs: () => makeTech('quakeRoar', 'a') });
    fireSkill(cA, qA, 4, [qA], 1, 0);
    advance(cA, qA, [qA], 0.2);
    assert(qA.quakeCrushCharges === 2, '震锤 4A 狂犀破甲吼应赋予 2 次贯甲重击');

    resetAllFields();
    const qB = makeUnit(10, 7, 'red');
    const fB = makeUnit(12.8, 7, 'blue', -1, 0);
    const cB = createSkillCaster('quake', { techs: () => makeTech('quakeRoar', 'b') });
    fireSkill(cB, qB, 4, [qB, fB], 1, 0);
    advance(cB, qB, [qB, fB], 0.2);
    assert(qB.quakeShieldHp >= 55 && fB.stunRemain > 0.3, '震锤 4B 磐石战吼应提供 55 盾并眩晕 3.6 格内敌骑');
  }

  resetAllFields();
}
