import { Graphics } from 'pixi.js';
import { createBallBody } from './ballBody';
import { BALL_RADIUS } from './constants';
import { resetMatchFieldFx } from './matchFieldReset';
import { stepPhysics } from './physicsStep';
import {
  getRingSlideFx,
  getRingWindupFx,
  listRingBursts,
  listRingSlideFx,
  listRingWindupFx,
} from './ringSkillFx';
import { createSkillCaster } from './skillCaster';
import { RING_FIELD, RING_SLIDE, RING_TRAP, RING_ULT } from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createRingSkillFxView } from '../render/ringSkillFxView';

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
  caster: ReturnType<typeof createSkillCaster>,
  ball: ReturnType<typeof createBallBody>,
  slot: SkillSlot,
  roster: readonly ReturnType<typeof createBallBody>[],
  extra: Partial<ActionSample> = {},
): void {
  caster.handleInput(ball, sample({ skillPress: slot, ...extra }), roster);
  caster.handleInput(ball, sample({ skillPress: slot, ...extra }), roster);
}

function gfxInstructions(container: { children: unknown[] }): number {
  const g = container.children.find((c): c is Graphics => c instanceof Graphics);
  return g ? g.context.instructions.length : 0;
}

/** 磁环五技能专属特效自检：辉环电弧、斥波三重推浪、壁行飞翼擦墙火花、囚环锁链紫电撞壁、沉磁井旋涡与超新星雷暴。 */
export function verifyRingSkillFx(): void {
  resetMatchFieldFx();
  const view = createRingSkillFxView();

  try {
    const caster = createSkillCaster('ring');
    const red = createBallBody({
      x: 8,
      y: 8,
      color: 0xe24a4a,
      team: 'red',
      hero: 'ring',
      facingX: 1,
      facingY: 0,
    });
    const blue = createBallBody({
      x: 9.4,
      y: 8,
      color: 0x3d7cf0,
      team: 'blue',
      hero: 'hook',
      facingX: -1,
      facingY: 0,
    });

    // 1) 1·辉环：起手星盘激活波 + 地面逆旋星盘 + 空中对圈内敌军释放双色感应电弧
    fire(caster, red, 1, [red, blue]);
    assert(
      listRingBursts().some((b) => b.kind === 'fieldIgnite'),
      '磁环特效：辉环开启应生成星盘激活脉冲',
    );
    caster.tick(red, 0.05, [red, blue]);
    assert(red.fieldRemain > RING_FIELD.duration - 0.1, '磁环特效：辉环持续时间应正常激活');
    view.sync([red, blue], 0.016);
    assert(
      gfxInstructions(view.under) >= 4 && gfxInstructions(view.over) >= 4,
      '磁环特效：辉环应对圈内受击敌军绘制地面逆旋星盘与空中青金感应电弧',
    );

    // 2) 2·斥波：70°×4格三重同心黄铜青光推进弧波 + 命中敌军斥退磁闪
    caster.reset();
    resetMatchFieldFx();
    red.fieldRemain = 0;
    red.x = 8;
    red.y = 8;
    blue.x = 10.2;
    blue.y = 8;
    fire(caster, red, 2, [red, blue]);
    const wave = listRingBursts().find((b) => b.kind === 'repulseWave');
    assert(
      !!wave && wave.kind === 'repulseWave' && wave.targets.length === 1,
      '磁环特效：斥波应登记扇形推进波与受击目标坐标',
    );
    view.sync([red, blue], 0.04);
    assert(
      gfxInstructions(view.over) >= 10 && view.over.getLocalBounds().width > 1.8,
      '磁环特效：斥波应在空中层绘出三重同心黄铜青光推进弧波',
    );

    // 3) 3·壁行：双侧银青磁浮飞翼 + 贴墙滑行导轨金青火花 + 结束 8 速弹射破风弧
    caster.reset();
    resetMatchFieldFx();
    red.x = BALL_RADIUS + 0.45;
    red.y = 6;
    red.vx = -6;
    red.vy = 3;
    red.facingX = -1;
    red.facingY = 0;
    fire(caster, red, 3, [red], { aimX: -1, aimY: 0 });
    assert(getRingSlideFx(red.id) !== null, '磁环特效：壁行期间应挂载磁浮飞翼激活态');
    for (let i = 0; i < 15; i += 1) {
      caster.tick(red, 1 / 60, [red]);
      stepPhysics([red], 1 / 60);
      caster.afterPhysics(red, 1 / 60, [red], false);
      if (listRingBursts().some((b) => b.kind === 'wallRailSpark')) {
        break;
      }
    }
    assert(
      listRingBursts().some((b) => b.kind === 'wallRailSpark'),
      '磁环特效：壁行贴墙滑行应溅出金青导轨火花',
    );
    view.sync([red], 0.016);
    assert(
      gfxInstructions(view.under) >= 3 && gfxInstructions(view.over) >= 8,
      '磁环特效：壁行应同时绘出地面层流尾迹、双侧银青飞翼与墙沿火花',
    );
    caster.tick(red, RING_SLIDE.slideTime + 0.05, [red]);
    assert(
      listRingBursts().some((b) => b.kind === 'slidePop'),
      '磁环特效：壁行结束应爆出 8 速弹射破风弧',
    );

    // 4) 4·囚环：0.35s 前摇符印预警 → 紫电陀螺锁链拴敌 → 敌军撞边触发紫白结界闪光
    caster.reset();
    resetMatchFieldFx();
    red.x = 10;
    red.y = 8;
    red.vx = 0;
    red.vy = 0;
    blue.x = 12;
    blue.y = 8;
    blue.vx = 9;
    blue.vy = 0;
    fire(caster, red, 4, [red, blue], { pointerX: 12, pointerY: 8, hasPointer: true });
    assert(getRingWindupFx(red.id)?.slot === 4, '磁环特效：囚环前摇应登记投射符印预警');
    caster.tick(red, RING_TRAP.windup + 0.02, [red, blue]);
    assert(listRingBursts().some((b) => b.kind === 'trapCast'), '磁环特效：囚环落地应触发牢笼封锁闪光');
    for (let i = 0; i < 30; i += 1) {
      stepPhysics([red, blue], 1 / 60);
      if (listRingBursts().some((b) => b.kind === 'trapRimSlam')) {
        break;
      }
    }
    assert(
      listRingBursts().some((b) => b.kind === 'trapRimSlam'),
      '磁环特效：受困敌军冲撞囚环边缘应触发紫电结界反震闪光',
    );
    view.sync([red, blue], 0.016);
    assert(
      gfxInstructions(view.under) >= 8 && gfxInstructions(view.over) >= 4,
      '磁环特效：囚环应同时绘出受困紫电锁链与边缘撞环星芒',
    );

    // 5) 5·沉磁井：六臂紫青引力涡流与充能符石 → 3.0s 归零爆发超新星雷暴
    caster.reset();
    resetMatchFieldFx();
    red.x = 10;
    red.y = 8;
    red.vx = 0;
    red.vy = 0;
    red.pinLocked = false;
    red.pinRemain = 0;
    red.ultEnergy = 100;
    blue.x = 12.2;
    blue.y = 8;
    blue.vx = 0;
    blue.vy = 0;
    blue.pinLocked = false;
    blue.pinRemain = 0;
    blue.hp = blue.maxHp;
    fire(caster, red, 5, [red, blue], { pointerX: 11.5, pointerY: 8, hasPointer: true });
    assert(listRingBursts().some((b) => b.kind === 'ultDeploy'), '磁环特效：沉磁井投放应生成深渊落井波纹');
    red.pinLocked = true;
    red.pinRemain = 5;
    red.pinX = red.x;
    red.pinY = red.y;
    blue.pinLocked = true;
    blue.pinRemain = 5;
    blue.pinX = blue.x;
    blue.pinY = blue.y;
    view.sync([red, blue], 0.016);
    assert(
      gfxInstructions(view.under) >= 8,
      '磁环特效：沉磁井持续期应绘出六臂紫青旋涡流带与 N 枚充能符石',
    );
    let left = RING_ULT.duration + 0.05;
    while (left > 1e-6) {
      const dt = Math.min(1 / 60, left);
      stepPhysics([red, blue], dt);
      left -= dt;
    }
    const nova = listRingBursts().find((b) => b.kind === 'ultSupernova');
    assert(
      !!nova && nova.kind === 'ultSupernova' && nova.n >= 2,
      '磁环特效：沉磁井 3.0s 倒计时归零应爆出超新星雷暴特效',
    );
    view.sync([red, blue], 0.03);
    assert(
      gfxInstructions(view.over) >= 12 && view.over.getLocalBounds().width > 4.5,
      '磁环特效：沉磁井爆破应在空中层绘出大范围青紫金超新星震波与放射雷电',
    );

    // 6) 场域重置零残留
    resetMatchFieldFx();
    view.sync([red, blue], 0.016);
    assert(
      listRingSlideFx().length === 0 &&
        listRingWindupFx().length === 0 &&
        listRingBursts().length === 0,
      '磁环特效：resetMatchFieldFx 后应完全清空',
    );
    assert(
      gfxInstructions(view.under) === 0 && gfxInstructions(view.over) === 0,
      '磁环特效：清空后上下渲染层应无残留图元',
    );
  } finally {
    resetMatchFieldFx();
    view.under.destroy({ children: true });
    view.over.destroy({ children: true });
  }
}
