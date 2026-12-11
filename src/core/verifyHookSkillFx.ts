import { Graphics } from 'pixi.js';
import { createBallBody } from './ballBody';
import { listHookBleedTargets } from './hookBleed';
import { getHookActiveFx, listHookActiveFx, listHookBursts, resetHookSkillFx } from './hookSkillFx';
import { resetMatchFieldFx } from './matchFieldReset';
import { stepPhysics } from './physicsStep';
import { createHookCaster } from './skillCaster';
import { HOOK_BRAKE, HOOK_PULL, HOOK_SHOVE, HOOK_STAB, HOOK_ULT } from '../heroes/hookKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createHookSkillFxView } from '../render/hookSkillFxView';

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

function fire(
  caster: ReturnType<typeof createHookCaster>,
  ball: ReturnType<typeof createBallBody>,
  slot: SkillSlot,
  roster: readonly ReturnType<typeof createBallBody>[],
): void {
  caster.handleInput(ball, sample({ skillPress: slot }), roster);
  caster.handleInput(ball, sample({ skillPress: slot }), roster);
}

function gfxInstructions(container: { children: unknown[] }): number {
  const g = container.children.find((c): c is Graphics => c instanceof Graphics);
  return g ? g.context.instructions.length : 0;
}

/** 钩刺五技能与四科技专属特效自检：钩索、三连刺金星流血、撞盾犁沟、马蹄烙印、三步踏退破阵风锥均齐备，且清理无残留。 */
export function verifyHookSkillFx(): void {
  resetMatchFieldFx();
  const view = createHookSkillFxView();

  try {
    // 1) 1·钩矛：空钩甩出收回 & 远距命中咬合火花 + 紧绷绳索牵引
    const caster = createHookCaster(() => ({
      pull: true,
      stab: true,
      shove: true,
      brake: true,
      ringGlow: false,
      nailArmor: false,
      chainShield: false,
      arcStep: false,
      wellBlast: false,
      mirrorReflect: false,
    }));
    const red = createBallBody({ x: 4, y: 8, color: 0xe24a4a, team: 'red', hero: 'hook', facingX: 1, facingY: 0 });
    const blue = createBallBody({ x: 9.2, y: 8, color: 0x3d7cf0, team: 'blue', hero: 'ring', facingX: -1, facingY: 0 });

    // 空钩（目标在射程外）
    blue.x = 16;
    fire(caster, red, 1, [red, blue]);
    assert(getHookActiveFx(red.id)?.kind === 'windup', '钩刺特效：钩矛前摇应登记 windup');
    caster.tick(red, HOOK_PULL.windup + 0.01, [red, blue]);
    assert(listHookBursts().some((b) => b.kind === 'hookMiss'), '钩刺特效：空钩应生成甩出收回钩索特效');
    view.sync([red, blue], 0.02);
    assert(gfxInstructions(view.over) > 5, '钩刺特效：空钩应在空中层绘制钩矛与麻绳');

    // 远距命中（距离 >= HOOK_PULL.range * 0.7）
    caster.reset();
    resetHookSkillFx();
    red.x = 4;
    blue.x = 4 + HOOK_PULL.range * 0.85;
    fire(caster, red, 1, [red, blue]);
    caster.tick(red, HOOK_PULL.windup + 0.01, [red, blue]);
    const latch = listHookBursts().find((b) => b.kind === 'hookLatch');
    assert(!!latch && latch.kind === 'hookLatch' && latch.farTech, '钩刺特效：远距命中应触发咬合火花与远距科技金环');
    assert(getHookActiveFx(red.id)?.kind === 'hookYank', '钩刺特效：生擒收绳把敌骑拉回期间应登记 hookYank');
    view.sync([red, blue], 0.016);
    assert(
      gfxInstructions(view.over) >= 8 && view.over.getLocalBounds().width > 3.2,
      '钩刺特效：勾飞期间应实时绘制紧绷麻绳与牵引疾风纹',
    );

    // 2) 2·连刺：三连刺同屏扇面残影 + 第三刺金星眩晕与科技流血血珠
    caster.reset();
    resetMatchFieldFx();
    red.x = 6;
    red.y = 8;
    blue.x = 7.8;
    blue.y = 8;
    blue.hp = blue.maxHp;
    fire(caster, red, 2, [red, blue]);
    caster.tick(red, HOOK_STAB.windup + 0.01, [red, blue]);
    caster.tick(red, HOOK_STAB.interval + 0.005, [red, blue]);
    caster.tick(red, HOOK_STAB.interval + 0.005, [red, blue]);
    const stabs = listHookBursts().filter((b) => b.kind === 'stabThrust');
    assert(stabs.length === 3, '钩刺特效：三连刺终结瞬间应同时保留左/右/中三道枪影');
    assert(listHookBleedTargets().includes(blue.id), '钩刺特效：三下全中科技应挂上流血目标供渲染血珠');
    view.sync([red, blue], 0.016);
    assert(gfxInstructions(view.over) > 20, '钩刺特效：三连刺终结刺应绘出三枪残影、眩晕金星与流血血珠');

    // 3) 3·盾冲：前置重木撞盾弧、地面双道犁沟与撞飞音爆震波
    caster.reset();
    resetMatchFieldFx();
    red.x = 6;
    red.y = 8;
    blue.x = 8.6;
    blue.y = 8;
    fire(caster, red, 3, [red, blue]);
    caster.tick(red, HOOK_SHOVE.windup + 0.01, [red, blue]);
    assert(getHookActiveFx(red.id)?.kind === 'dash', '钩刺特效：盾冲冲刺中应挂载前置撞盾弧');
    for (let i = 0; i < 10; i += 1) {
      caster.tick(red, 1 / 60, [red, blue]);
      stepPhysics([red, blue], 1 / 60);
      caster.afterPhysics(red, 1 / 60, [red, blue], false);
      if (listHookBursts().some((b) => b.kind === 'shoveSlam')) {
        break;
      }
    }
    assert(listHookBursts().some((b) => b.kind === 'shoveFurrow'), '钩刺特效：盾冲应留下双道犁地辙印');
    assert(listHookBursts().some((b) => b.kind === 'shoveSlam'), '钩刺特效：盾冲撞敌应爆出定向音爆震波弧');

    // 4) 4·蓄势：急停张力火花圈 → 弹射发光马蹄铁地面烙印
    caster.reset();
    resetMatchFieldFx();
    red.x = 8;
    red.y = 8;
    red.vx = 6;
    red.vy = 0;
    fire(caster, red, 4, [red]);
    assert(getHookActiveFx(red.id)?.kind === 'brake', '钩刺特效：蓄势急停期应显示收缩张力圈与火花');
    view.sync([red], 0.016);
    assert(
      gfxInstructions(view.under) >= 4 && view.under.getLocalBounds().width > 2.4,
      '钩刺特效：蓄势急停应在地面层绘制张力环与马蹄火花',
    );
    caster.tick(red, HOOK_BRAKE.brakeTime + 0.02, [red]);
    assert(listHookBursts().some((b) => b.kind === 'brakeBrand'), '钩刺特效：蓄势弹出应在原地留下发光马蹄铁烙印');

    // 5) 5·无畏冲锋：三步递增踏退金环 → 破阵苍蓝鎏金风锥与横向破浪斩
    caster.reset();
    resetMatchFieldFx();
    red.x = 8;
    red.y = 8;
    red.ultEnergy = 100;
    blue.x = 10.5;
    blue.y = 8.2;
    blue.inPlay = true;
    blue.hp = blue.maxHp;
    fire(caster, red, 5, [red, blue]);
    assert(getHookActiveFx(red.id)?.kind === 'ultBack', '钩刺特效：必杀起手应进入三步踏退聚气态');
    for (let s = 0; s < HOOK_ULT.steps; s += 1) {
      caster.tick(red, HOOK_ULT.stepTime + 0.01, [red, blue]);
    }
    const stomps = listHookBursts().filter((b) => b.kind === 'ultStomp');
    assert(stomps.length === 3, '钩刺特效：必杀三步后撤应留下 3 道递增金色符文震地环');
    assert(getHookActiveFx(red.id)?.kind === 'ultCharge', '钩刺特效：三步踏毕应进入破阵风锥冲锋态');

    for (let i = 0; i < 30; i += 1) {
      caster.tick(red, 1 / 60, [red, blue]);
      stepPhysics([red, blue], 1 / 60);
      caster.afterPhysics(red, 1 / 60, [red, blue], false);
      if (listHookBursts().some((b) => b.kind === 'ultCleave')) {
        break;
      }
    }
    view.sync([red, blue], 0.016);
    assert(listHookBursts().some((b) => b.kind === 'ultCleave'), '钩刺特效：必杀穿刺挤开敌军应爆出横向破浪斩');
    assert(gfxInstructions(view.over) >= 10, '钩刺特效：必杀冲锋应在空中层绘出苍蓝鎏金风锥与音障金环');

    // 6) 场域重置零残留
    resetMatchFieldFx();
    view.sync([red, blue], 0.016);
    assert(listHookActiveFx().length === 0 && listHookBursts().length === 0, '钩刺特效：resetMatchFieldFx 后应完全清空');
    assert(gfxInstructions(view.under) === 0 && gfxInstructions(view.over) === 0, '钩刺特效：清空后上下渲染层应无残留图元');
  } finally {
    resetMatchFieldFx();
    view.under.destroy({ children: true });
    view.over.destroy({ children: true });
  }
}
