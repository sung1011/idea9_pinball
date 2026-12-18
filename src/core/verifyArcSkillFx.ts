import { Graphics } from 'pixi.js';
import { consumeBladeVenom, tryEchoMark } from './arcCombat';
import {
  getArcActiveFx,
  listArcActiveFx,
  listArcBursts,
} from './arcSkillFx';
import { createBallBody } from './ballBody';
import { resetMatchFieldFx } from './matchFieldReset';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS } from './techIds';
import { ARC_MARK, ARC_PHASE, ARC_SIDESTEP } from '../heroes/arcKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createArcSkillFxView } from '../render/arcSkillFxView';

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

/** 闪弧四技能与雷响破印专属特效自检：侧闪残像银羽+绕背闪电双斩、掠刃双新月风镰+斩击闪、回印四芒雷星+雷响爆印、虚影三阶幻影丝带。 */
export function verifyArcSkillFx(): void {
  resetMatchFieldFx();
  const view = createArcSkillFxView();

  try {
    const caster = createSkillCaster('arc', {
      techs: () => ({ ...EMPTY_COMBAT_TECHS, slots: { arcPhase: 'a' } }),
    });
    const red = createBallBody({
      x: 8,
      y: 8,
      color: 0xe24a4a,
      team: 'red',
      hero: 'arc',
      facingX: 1,
      facingY: 0,
    });
    const blue = createBallBody({
      x: 11,
      y: 8,
      color: 0x3d7cf0,
      team: 'blue',
      hero: 'hook',
      facingX: 1,
      facingY: 0,
    });

    // 1) 1·侧闪：原地幻影银羽 + 曲弧闪电绕背 + 双层新月斩
    fire(caster, red, 1, [red, blue], { aimX: 1, aimY: 0 });
    assert(getArcActiveFx(red.id)?.slot === 1, '闪弧特效：侧闪前摇应登记锁定目标');
    caster.tick(red, ARC_SIDESTEP.windup + 0.02, [red, blue]);
    assert(listArcBursts().some((b) => b.kind === 'sidestepBlink'), '闪弧特效：侧闪瞬移应生成曲弧闪电与残羽特效');
    view.sync([red, blue], 0.02);
    assert(
      gfxInstructions(view.under) >= 2 && gfxInstructions(view.over) >= 4,
      '闪弧特效：侧闪应同时绘制地面起点幻影银羽与空中曲弧闪电背斩',
    );

    // 2) 2·掠刃：双翼弧形风镰 + 普攻触发亮青新月斩
    caster.reset();
    resetMatchFieldFx();
    red.x = 8;
    red.y = 8;
    blue.x = 9.5;
    blue.y = 8;
    fire(caster, red, 2, [red, blue]);
    assert(red.grazeRemain > 0, '闪弧特效：掠刃应进入武装窗');
    view.sync([red, blue], 0.016);
    assert(gfxInstructions(view.over) >= 5, '闪弧特效：掠刃武装期应绘制两侧双新月风镰与枪杆金电');
    consumeBladeVenom(red, blue);
    assert(listArcBursts().some((b) => b.kind === 'grazeSlash'), '闪弧特效：掠刃命中应爆出亮青白核新月斩');

    // 3) 3·回印 + 雷响破印：四芒金青雷星标记 → 主动撞引爆放射黄雷与亮青震波
    caster.reset();
    resetMatchFieldFx();
    blue.x = 10.5;
    blue.y = 8;
    fire(caster, red, 3, [red, blue]);
    caster.tick(red, ARC_MARK.windup + 0.02, [red, blue]);
    assert(blue.echoMarkRemain > 0 && listArcBursts().some((b) => b.kind === 'markCast'), '闪弧特效：回印应挂上四芒雷星印');
    view.sync([red, blue], 0.016);
    assert(gfxInstructions(view.over) >= 4, '闪弧特效：受标记敌军应持续显示旋转四芒金青雷星');
    tryEchoMark(blue, red, true);
    assert(listArcBursts().some((b) => b.kind === 'echoDetonate'), '闪弧特效：引爆回印应触发雷响破印大爆破');
    view.sync([red, blue], 0.02);
    assert(gfxInstructions(view.over) >= 8, '闪弧特效：雷响破印应绘制四芒十字星、放射黄雷与亮青震波环');

    // 4) 4·虚影：三阶灵体幻象残影 + 高速出虚影破风闪
    caster.reset();
    resetMatchFieldFx();
    red.vx = 7.5;
    red.vy = 0;
    fire(caster, red, 4, [red]);
    assert(red.phaseRemain > 0, '闪弧特效：虚影应开启灵体穿行态');
    view.sync([red], 0.016);
    assert(
      listArcBursts().some((b) => b.kind === 'phaseEcho') && gfxInstructions(view.under) >= 3,
      '闪弧特效：虚影穿行期应留下灵体幻象残影与交织风带',
    );
    caster.tick(red, ARC_PHASE.duration + 0.02, [red]);
    assert(
      listArcBursts().some((b) => b.kind === 'phaseExitRam'),
      '闪弧特效：高速脱离虚影开启主动撞窗时应爆出破风弧',
    );

    // 5) 场域重置零残留
    resetMatchFieldFx();
    red.grazeRemain = 0;
    red.phaseRemain = 0;
    blue.echoMarkRemain = 0;
    view.sync([red, blue], 0.016);
    assert(
      listArcActiveFx().length === 0 && listArcBursts().length === 0,
      '闪弧特效：resetMatchFieldFx 后应完全清空',
    );
    assert(
      gfxInstructions(view.under) === 0 && gfxInstructions(view.over) === 0,
      '闪弧特效：清空后上下渲染层应无残留图元',
    );
  } finally {
    resetMatchFieldFx();
    view.under.destroy({ children: true });
    view.over.destroy({ children: true });
  }
}
