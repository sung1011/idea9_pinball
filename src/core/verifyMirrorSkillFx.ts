import { Graphics } from 'pixi.js';
import { createBallBody } from './ballBody';
import { applyHpLoss } from './hpLoss';
import { resetMatchFieldFx } from './matchFieldReset';
import { listMirrorBursts } from './mirrorSkillFx';
import { getMirrorWall, resolveAllMirrorWalls } from './mirrorWalls';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS } from './techIds';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createMirrorSkillFxView } from '../render/mirrorSkillFxView';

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

/** 镜卫四技能与折光蓄账×反照满额贯射专属特效自检：八角折光穹顶与受击入账晶石、裂镜14刃飞晶、反照棱镜聚焦光束、镜壁八角金柱与友军黄金飞翼弹射。 */
export function verifyMirrorSkillFx(): void {
  resetMatchFieldFx();
  const view = createMirrorSkillFxView();

  try {
    const caster = createSkillCaster('mirror', {
      techs: () => ({ ...EMPTY_COMBAT_TECHS, slots: { mirrorWall: 'b' } }),
    });
    const red = createBallBody({
      x: 8,
      y: 8,
      color: 0xe24a4a,
      team: 'red',
      hero: 'mirror',
      facingX: 1,
      facingY: 0,
    });
    const ally = createBallBody({
      x: 9.2,
      y: 8,
      color: 0xe24a4a,
      team: 'red',
      hero: 'hook',
      vx: 5,
      vy: 0,
    });
    const blue = createBallBody({
      x: 9.8,
      y: 8,
      color: 0x3d7cf0,
      team: 'blue',
      hero: 'hook',
      facingX: -1,
      facingY: 0,
    });

    // 1) 1·折光 + 受击蓄账晶石：八角多切面冰晶穹顶 + 七彩折射光束 + 受击入账棱镜闪与环绕金晶
    fire(caster, red, 1, [red, blue]);
    assert(
      red.refractRemain > 0 && listMirrorBursts().some((b) => b.kind === 'refractOpen'),
      '镜卫特效：折光开启应生成八角圣晶穹顶与开盾闪光',
    );
    applyHpLoss(red, 40);
    assert(
      red.mirrorLedger === 20 && listMirrorBursts().some((b) => b.kind === 'refractAbsorb'),
      '镜卫特效：折光减免伤害入账时应触发棱镜弹反闪星',
    );
    view.sync([red, blue], 0.016);
    assert(
      gfxInstructions(view.under) >= 3 && gfxInstructions(view.over) >= 8,
      '镜卫特效：折光与账本非空时应同时绘制地面彩虹折射光、八角冰晶罩与环绕黄金晶石',
    );

    // 2) 3·裂镜：自伤入账 + 14 枚冰蓝长镜刃与黄金晶刺放射爆开
    fire(caster, red, 3, [red, blue]);
    caster.tick(red, 0.016, [red, blue]);
    assert(
      red.mirrorLedger === 48 && listMirrorBursts().some((b) => b.kind === 'shatterBurst'),
      '镜卫特效：裂镜应累计自伤账本并爆发 14 刃放射碎镜',
    );
    view.sync([red, blue], 0.016);
    assert(gfxInstructions(view.over) >= 14, '镜卫特效：裂镜应绘制密集放射冰蓝与黄金晶刃');

    // 3) 2·反照：消耗账本打出八角圣镜聚焦棱镜光束与命中碎晶大爆破
    fire(caster, red, 2, [red, blue], { aimX: 1, aimY: 0 });
    caster.tick(red, 0.016, [red, blue]);
    const beam = listMirrorBursts().find((b) => b.kind === 'reflectBeam');
    assert(
      beam?.kind === 'reflectBeam' && beam.spent === 48 && red.mirrorLedger === 0,
      '镜卫特效：反照应按消耗账本量生成聚焦棱镜贯射光束',
    );
    view.sync([red, blue], 0.016);
    assert(gfxInstructions(view.over) >= 12, '镜卫特效：反照应绘制八角聚焦透镜、金白七彩激光与命中碎晶');

    // 4) 4·镜壁：圣晶折墙展开 + 八角金框端柱 + 友军撞壁黄金飞翼加速
    red.refractRemain = 0;
    fire(caster, red, 4, [red, ally, blue], { aimX: 1, aimY: 0 });
    assert(
      !!getMirrorWall(red.id) && listMirrorBursts().some((b) => b.kind === 'wallConjure'),
      '镜卫特效：镜壁应生成展开冰晶弧面与八角鎏金端柱',
    );
    ally.x = 9.05;
    ally.y = 8;
    const hitWall = resolveAllMirrorWalls(ally);
    assert(
      hitWall &&
        ally.activeRamRemain > 0 &&
        listMirrorBursts().some((b) => b.kind === 'wallBounce' && b.isAlly),
      '镜卫特效：友军撞击镜壁开启主动撞窗时应触发黄金飞翼推进特效',
    );
    view.sync([red, ally, blue], 0.016);
    assert(gfxInstructions(view.over) >= 4, '镜卫特效：友军镜壁弹射应绘制双侧黄金飞翼羽片');

    // 5) 场域重置零残留
    resetMatchFieldFx();
    red.refractRemain = 0;
    red.mirrorLedger = 0;
    view.sync([red, ally, blue], 0.016);
    assert(listMirrorBursts().length === 0, '镜卫特效：resetMatchFieldFx 后应完全清空');
    assert(
      gfxInstructions(view.under) === 0 && gfxInstructions(view.over) === 0,
      '镜卫特效：清空后上下渲染层应无残留图元',
    );
  } finally {
    resetMatchFieldFx();
    view.under.destroy({ children: true });
    view.over.destroy({ children: true });
  }
}
