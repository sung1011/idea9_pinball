import { Graphics } from 'pixi.js';
import { createBallBody } from './ballBody';
import {
  getChainActiveFx,
  listChainActiveFx,
  listChainBursts,
} from './chainSkillFx';
import { resetMatchFieldFx } from './matchFieldReset';
import { createSkillCaster } from './skillCaster';
import { CHAIN_HEAL, CHAIN_SCRAMBLE } from '../heroes/chainKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createChainSkillFxView } from '../render/chainSkillFxView';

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

/** 链生五技能专属特效自检：双极愈链（愈友翠叶/灼敌熔铁）、盾脉六边圣盾虹吸、援勾三态（拉残友/飞满友/流星锤退敌）、扰锋紫链金锁、均血天平誓约链束。 */
export function verifyChainSkillFx(): void {
  resetMatchFieldFx();
  const view = createChainSkillFxView();

  try {
    const caster = createSkillCaster('chain');
    const red = createBallBody({
      x: 8,
      y: 8,
      color: 0xe24a4a,
      team: 'red',
      hero: 'chain',
      facingX: 1,
      facingY: 0,
    });
    const ally = createBallBody({
      x: 11,
      y: 8,
      color: 0xc43d3d,
      team: 'red',
      hero: 'hook',
      facingX: 1,
      facingY: 0,
    });
    const blue = createBallBody({
      x: 11.2,
      y: 8,
      color: 0x3d7cf0,
      team: 'blue',
      hero: 'ring',
      facingX: -1,
      facingY: 0,
    });

    // 1a) 1·愈链（对友翠金圣链 + 飘叶回春）
    fire(caster, red, 1, [red, ally], { aimX: 1, aimY: 0 });
    assert(getChainActiveFx(red.id)?.kind === 'windup', '链生特效：愈链前摇应登记枪尖聚气态');
    caster.tick(red, CHAIN_HEAL.windup + 0.02, [red, ally]);
    const healBurst = listChainBursts().find((b) => b.kind === 'healChainCast');
    assert(!!healBurst && healBurst.kind === 'healChainCast' && healBurst.isAlly, '链生特效：对友愈链应标记 isAlly');
    view.sync([red, ally], 0.02);
    assert(gfxInstructions(view.over) >= 8, '链生特效：对友愈链应绘制翠金圣链与环绕圣叶');

    // 1b) 1·愈链（对敌熔岩赤焰链 + 灼烧余烬）
    caster.reset();
    resetMatchFieldFx();
    fire(caster, red, 1, [red, blue], { aimX: 1, aimY: 0 });
    caster.tick(red, CHAIN_HEAL.windup + 0.02, [red, blue]);
    const burnBurst = listChainBursts().find((b) => b.kind === 'healChainCast');
    assert(!!burnBurst && burnBurst.kind === 'healChainCast' && !burnBurst.isAlly, '链生特效：对敌愈链应标记灼烧链');
    view.sync([red, blue], 0.02);
    assert(gfxInstructions(view.over) >= 8, '链生特效：对敌愈链应绘制熔岩赤焰链与灼烧火星');

    // 2) 2·盾脉：六边形翠金圣盾 + 环抱咬合锁链 + 赤金生命虹吸流
    caster.reset();
    resetMatchFieldFx();
    blue.burnRemain = 0;
    blue.x = 11;
    blue.y = 8;
    fire(caster, red, 2, [red, blue]);
    assert(red.leechRemain > 0 && red.leechTargetId === blue.id, '链生特效：盾脉应贴附最近敌军');
    view.sync([red, blue], 0.016);
    assert(
      gfxInstructions(view.under) >= 2 && gfxInstructions(view.over) >= 10,
      '链生特效：盾脉持续期应绘制地面六边形圣盾与空中咬合锁链/虹吸流',
    );

    // 3) 3·援勾三态：残血友军锚拉 / 满血友军飞驰 / 最近敌军流星锤击退
    caster.reset();
    resetMatchFieldFx();
    red.leechRemain = 0;
    red.leechTargetId = -1;
    blue.leechRemain = 0;
    red.x = 6;
    red.y = 8;
    ally.x = 11.5;
    ally.y = 8;
    ally.hp = ally.maxHp * 0.25;
    fire(caster, red, 3, [red, ally]);
    assert(
      listChainBursts().some((b) => b.kind === 'towPullAlly'),
      '链生特效：援勾残血友军应生成圣锚拉回特效',
    );

    caster.reset();
    resetMatchFieldFx();
    ally.x = 12;
    ally.y = 8;
    ally.hp = ally.maxHp;
    fire(caster, red, 3, [red, ally]);
    assert(getChainActiveFx(red.id)?.kind === 'allyFly', '链生特效：援勾满血友军应挂载飞翼锁链牵引态');
    view.sync([red, ally], 0.016);
    assert(gfxInstructions(view.over) >= 6, '链生特效：援勾飞行中应绘制紧绷铁链与救援飞翼');

    caster.reset();
    resetMatchFieldFx();
    blue.x = 9.5;
    blue.y = 8;
    fire(caster, red, 3, [red, blue]);
    assert(
      listChainBursts().some((b) => b.kind === 'towSlamEnemy'),
      '链生特效：援勾最近为敌时应触发重铜流星锤与黄金新月震波',
    );

    // 4) 4·扰锋：24节乌铜紫电锁链波 + 受击敌军黄金挂锁沉默印
    caster.reset();
    resetMatchFieldFx();
    red.x = 8;
    red.y = 8;
    blue.x = 10.5;
    blue.y = 8;
    fire(caster, red, 4, [red, blue]);
    caster.tick(red, CHAIN_SCRAMBLE.windup + 0.02, [red, blue]);
    const wave = listChainBursts().find((b) => b.kind === 'scrambleWave');
    assert(!!wave && wave.kind === 'scrambleWave' && wave.victims.length === 1, '链生特效：扰锋应登记受击沉默目标');
    view.sync([red, blue], 0.02);
    assert(
      gfxInstructions(view.over) >= 8 && blue.silenceRemain > 0,
      '链生特效：扰锋应绘制扩散锁链波与敌军头顶交叉紫链黄金挂锁',
    );

    // 5) 5·均血：中心皇家黄金天平圣印 + 射向参战单位的翠金均血神圣链束
    caster.reset();
    resetMatchFieldFx();
    red.x = 10;
    red.y = 8;
    red.hp = red.maxHp * 0.4;
    red.ultEnergy = 100;
    ally.x = 12.2;
    ally.y = 8;
    ally.hp = ally.maxHp * 0.5;
    blue.x = 8.2;
    blue.y = 8;
    blue.hp = blue.maxHp;
    blue.silenceRemain = 0;
    fire(caster, red, 5, [red, ally, blue]);
    const eq = listChainBursts().find((b) => b.kind === 'ultEqualize');
    assert(
      !!eq && eq.kind === 'ultEqualize' && eq.participants.length === 3,
      '链生特效：均血应生成天平誓约爆发并记录圈内全部参战单位',
    );
    view.sync([red, ally, blue], 0.03);
    assert(
      gfxInstructions(view.under) >= 2 && gfxInstructions(view.over) >= 14,
      '链生特效：均血应在地面与空中层绘制圣光辐射、黄金天平圣徽与参战者翠金链束',
    );

    // 6) 场域重置零残留
    resetMatchFieldFx();
    red.healRemain = 0;
    ally.healRemain = 0;
    blue.burnRemain = 0;
    blue.silenceRemain = 0;
    view.sync([red, ally, blue], 0.016);
    assert(
      listChainActiveFx().length === 0 && listChainBursts().length === 0,
      '链生特效：resetMatchFieldFx 后应完全清空',
    );
    assert(
      gfxInstructions(view.under) === 0 && gfxInstructions(view.over) === 0,
      '链生特效：清空后上下渲染层应无残留图元',
    );
  } finally {
    resetMatchFieldFx();
    view.under.destroy({ children: true });
    view.over.destroy({ children: true });
  }
}
