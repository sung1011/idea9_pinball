import { Graphics } from 'pixi.js';
import { createBallBody } from './ballBody';
import { listBoomFlashes } from './boomFlashes';
import { resetMatchFieldFx } from './matchFieldReset';
import { getStake, resolveAllStakes } from './ropeStakes';
import { createSkillCaster } from './skillCaster';
import {
  getWellActiveFx,
  listWellActiveFx,
  listWellBursts,
} from './wellSkillFx';
import { WELL_BLAST, WELL_STAKE, WELL_SWAP } from '../heroes/wellKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createWellSkillFxView } from '../render/wellSkillFxView';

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

/** 井绳四技能与索桩×索爆双心连环震专属特效自检：索桩泥尘圈与牵引绳/撞桩弹射、回索紧绷绊索与三圈麻绳捆缚、双心连环震火麻绳环、易位双 S 麻绳与双旋涡。 */
export function verifyWellSkillFx(): void {
  resetMatchFieldFx();
  const view = createWellSkillFxView();

  try {
    const caster = createSkillCaster('well');
    const red = createBallBody({
      x: 7,
      y: 8,
      color: 0xe24a4a,
      team: 'red',
      hero: 'well',
      facingX: 1,
      facingY: 0,
    });
    const ally = createBallBody({
      x: 13.8,
      y: 8,
      color: 0xe24a4a,
      team: 'red',
      hero: 'hook',
      vx: -5,
      vy: 0,
    });
    const blue = createBallBody({
      x: 10.5,
      y: 8,
      color: 0x3d7cf0,
      team: 'blue',
      hero: 'hook',
      facingX: -1,
      facingY: 0,
    });

    // 1) 3·索桩：抛投前摇 → 砸地泥尘圈 + 常驻金麻牵引绳 + 友军撞桩弹射金弧
    fire(caster, red, 3, [red, ally, blue], {
      pointerX: 13,
      pointerY: 8,
      hasPointer: true,
    });
    assert(getWellActiveFx(red.id)?.slot === 3, '井绳特效：索桩前摇应登记落点导引');
    caster.tick(red, WELL_STAKE.windup + 0.02, [red, ally, blue]);
    assert(
      !!getStake(red.id) && listWellBursts().some((b) => b.kind === 'stakeSlam'),
      '井绳特效：索桩落地应生成木桩与泥尘圈爆发',
    );
    view.sync([red, ally, blue], 0.016);
    assert(gfxInstructions(view.under) >= 4, '井绳特效：索桩激活期应绘制常驻牵引麻绳与砸地尘圈');

    ally.x = 13.5;
    ally.y = 8;
    const bounced = resolveAllStakes(ally);
    assert(
      bounced && listWellBursts().some((b) => b.kind === 'stakeBounce' && b.isAlly),
      '井绳特效：友军撞击索桩应触发黄金弹射主动撞闪弧',
    );

    // 2) 4·回索（瞬发 windup=0）：紧绷发光绊索 + 受缚敌军三圈粗麻绳捆绑
    fire(caster, red, 4, [red, blue]);
    assert(
      blue.pinRemain > 0 &&
        blue.pinLocked &&
        !blue.pinnedByTeam &&
        listWellBursts().some((b) => b.kind === 'reelSnap'),
      '井绳特效：回索应绷紧绊索并将线内敌军原地麻绳捆缚',
    );
    view.sync([red, blue], 0.016);
    assert(gfxInstructions(view.over) >= 8, '井绳特效：回索应绘制紧绷金白麻绳与敌军身上三道粗麻绳结');

    // 3) 1·索爆（含索桩双心连环震）：双心火麻绳盘环 + 黄金共鸣绳 + 保持 BoomFlash 兼容
    blue.pinRemain = 0;
    blue.pinLocked = false;
    fire(caster, red, 1, [red, blue]);
    caster.tick(red, WELL_BLAST.windup + 0.02, [red, blue]);
    const blast = listWellBursts().find((b) => b.kind === 'blastPulse');
    assert(
      blast?.kind === 'blastPulse' && blast.stakeX !== null && listBoomFlashes().length >= 2,
      '井绳特效：有桩索爆应触发双心连环震且保留 BoomFlash 兼容',
    );
    view.sync([red, blue], 0.016);
    assert(gfxInstructions(view.over) >= 10, '井绳特效：双心索爆应绘制双核火麻绳震圈与共鸣连绳');

    // 4) 2·易位：双 S 反向盘旋套索 + 两端琥珀风旋涡底盘
    caster.reset();
    resetMatchFieldFx();
    red.x = 7;
    red.y = 8;
    blue.x = 11;
    blue.y = 8;
    fire(caster, red, 2, [red, blue]);
    assert(getWellActiveFx(red.id)?.slot === 2, '井绳特效：易位前摇应登记锁定套索');
    caster.tick(red, WELL_SWAP.windup + 0.02, [red, blue]);
    assert(listWellBursts().some((b) => b.kind === 'swapLasso'), '井绳特效：易位应生成双 S 麻绳与双端旋涡');
    view.sync([red, blue], 0.016);
    assert(
      gfxInstructions(view.under) >= 2 && gfxInstructions(view.over) >= 4,
      '井绳特效：易位应同时绘制地面双端琥珀旋涡与空中双 S 拧股麻绳',
    );

    // 5) 场域重置零残留
    resetMatchFieldFx();
    blue.pinRemain = 0;
    blue.pinLocked = false;
    view.sync([red, blue], 0.016);
    assert(
      listWellActiveFx().length === 0 && listWellBursts().length === 0,
      '井绳特效：resetMatchFieldFx 后应完全清空',
    );
    assert(
      gfxInstructions(view.under) === 0 && gfxInstructions(view.over) === 0,
      '井绳特效：清空后上下渲染层应无残留图元',
    );
  } finally {
    resetMatchFieldFx();
    view.under.destroy({ children: true });
    view.over.destroy({ children: true });
  }
}
