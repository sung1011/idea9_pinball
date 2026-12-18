import { Graphics } from 'pixi.js';
import { createBallBody, openActiveRam } from './ballBody';
import { resetMatchFieldFx } from './matchFieldReset';
import { applyNailReflect } from './nailCombat';
import {
  getNailActiveFx,
  listNailActiveFx,
  listNailBursts,
} from './nailSkillFx';
import { stepPhysics } from './physicsStep';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS } from './techIds';
import { NAIL_ARMOR, NAIL_PIN } from '../heroes/nailKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createNailSkillFxView } from '../render/nailSkillFxView';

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

/** 钉壳四技能与碎甲连携专属特效自检：八片乌铁重甲+修缮脉冲、十二棘刺与赤金反刺爆闪、三刺黑铁塔盾顶冲、四角地桩黄金交叉锁链与碎甲破片大爆破。 */
export function verifyNailSkillFx(): void {
  resetMatchFieldFx();
  const view = createNailSkillFxView();

  try {
    const caster = createSkillCaster('nail', {
      techs: () => ({ ...EMPTY_COMBAT_TECHS, slots: { nailArmor: 'a', nailPin: 'a' } }),
    });
    const red = createBallBody({
      x: 8,
      y: 8,
      color: 0xe24a4a,
      team: 'red',
      hero: 'nail',
      facingX: 1,
      facingY: 0,
    });
    const blue = createBallBody({
      x: 10.6,
      y: 8,
      color: 0x3d7cf0,
      team: 'blue',
      hero: 'hook',
      facingX: -1,
      facingY: 0,
    });

    // 1) 1·甲垒：八片乌铁鎏金重甲环 + 3.5s 结束翠金修缮回血脉冲
    red.hp = red.maxHp - 20;
    fire(caster, red, 1, [red]);
    assert(listNailBursts().some((b) => b.kind === 'armorForge'), '钉壳特效：甲垒开启应生成铆接锻甲金星');
    view.sync([red], 0.016);
    assert(
      gfxInstructions(view.under) >= 1 && gfxInstructions(view.over) >= 8,
      '钉壳特效：甲垒持续期应绘制八片乌铁鎏金重甲环与翠金底晕',
    );
    let left = NAIL_ARMOR.duration + 1.05;
    while (left > 1e-6) {
      const dt = Math.min(1 / 60, left);
      stepPhysics([red], dt);
      left -= dt;
    }
    assert(
      listNailBursts().some((b) => b.kind === 'armorMend'),
      '钉壳特效：甲垒结束回血瞬间应触发翠金修缮光环脉冲',
    );

    // 2) 2·刺盾：12枚乌金长棘刺 + 被撞触发赤红亮金放射反刺穿孔爆闪
    caster.reset();
    resetMatchFieldFx();
    red.x = 8;
    red.y = 8;
    blue.x = 9.5;
    blue.y = 8;
    fire(caster, red, 2, [red, blue]);
    assert(red.reflectArmed && red.reflectRemain > 0, '钉壳特效：刺盾开启应武装主动反刺窗');
    view.sync([red, blue], 0.016);
    assert(gfxInstructions(view.over) >= 12, '钉壳特效：刺盾武装期应绘制12枚放射乌金长刺');
    openActiveRam(blue);
    applyNailReflect(red, blue, true);
    const counter = listNailBursts().find((b) => b.kind === 'thornCounter');
    assert(!!counter && counter.kind === 'thornCounter' && counter.heavy, '钉壳特效：主动反刺触发应爆出重型赤金放射尖刺');

    // 3) 3·顶冲 + 4·钉锚碎甲连携：四角地桩黄金交叉锁链 → 三刺黑铁塔盾冲撞触发碎甲破片大爆破
    caster.reset();
    resetMatchFieldFx();
    red.x = 8;
    red.y = 8;
    red.vx = 0;
    red.vy = 0;
    blue.x = 10.4;
    blue.y = 8;
    blue.vx = 0;
    blue.vy = 0;
    blue.hp = blue.maxHp;
    fire(caster, red, 4, [red, blue], { aimX: 1, aimY: 0 });
    assert(getNailActiveFx(red.id)?.kind === 'windup', '钉壳特效：钉锚前摇应登记聚气态');
    caster.tick(red, NAIL_PIN.windup + 0.02, [red, blue]);
    assert(blue.pinRemain > 0 && blue.pinnedByTeam === 'red', '钉壳特效：钉锚命中应钉死敌军');
    view.sync([red, blue], 0.016);
    assert(gfxInstructions(view.under) >= 8, '钉壳特效：受钉死敌军四周应绘制四角地桩与黄金交叉锁链');

    // 接 3·顶冲撞击受钉锚目标，验证塔盾、犁地辙印、顶冲撞击与碎甲连携大爆破同出！
    fire(caster, red, 3, [red, blue], { aimX: 1, aimY: 0 });
    assert(getNailActiveFx(red.id)?.kind === 'ramDash', '钉壳特效：顶冲期间应挂载三刺黑铁重型塔盾');
    view.sync([red, blue], 0.01);
    assert(gfxInstructions(view.over) >= 8, '钉壳特效：顶冲中应在空中层绘制三刺黑铁攻城塔盾');
    for (let i = 0; i < 18; i += 1) {
      caster.tick(red, 1 / 60, [red, blue]);
      stepPhysics([red, blue], 1 / 60);
      caster.afterPhysics(red, 1 / 60, [red, blue], false);
      if (listNailBursts().some((b) => b.kind === 'pinShatter')) {
        break;
      }
    }
    assert(listNailBursts().some((b) => b.kind === 'ramFurrow'), '钉壳特效：顶冲应留下重铁双道辙印');
    assert(listNailBursts().some((b) => b.kind === 'ramImpact'), '钉壳特效：顶冲撞敌应爆出琥珀冲击芒');
    assert(
      listNailBursts().some((b) => b.kind === 'pinShatter'),
      '钉壳特效：顶冲撞击受钉锚敌军应触发碎甲破片大爆破连携特效',
    );
    view.sync([red, blue], 0.016);
    assert(gfxInstructions(view.over) >= 16, '钉壳特效：碎甲连携应绘制放射金芒与12枚飞散乌铁碎片');

    // 4) 场域重置零残留
    resetMatchFieldFx();
    red.armorRemain = 0;
    red.reflectRemain = 0;
    blue.pinLocked = false;
    blue.pinRemain = 0;
    blue.pinnedByTeam = undefined;
    view.sync([red, blue], 0.016);
    assert(
      listNailActiveFx().length === 0 && listNailBursts().length === 0,
      '钉壳特效：resetMatchFieldFx 后应完全清空',
    );
    assert(
      gfxInstructions(view.under) === 0 && gfxInstructions(view.over) === 0,
      '钉壳特效：清空后上下渲染层应无残留图元',
    );
  } finally {
    resetMatchFieldFx();
    view.under.destroy({ children: true });
    view.over.destroy({ children: true });
  }
}
