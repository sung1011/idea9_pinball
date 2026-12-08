import type { SkillSlot } from '../input/actionTypes';
import { ARC_KIT_DISPLAY_NAME, ARC_SKILL_NAMES, ARC_SKILL_SHORT } from './arcKit';
import { CHAIN_KIT_DISPLAY_NAME, CHAIN_SKILL_NAMES, CHAIN_SKILL_SHORT } from './chainKit';
import type { HeroId } from './heroIds';
import { HOOK_SKILL_NAMES, HOOK_SKILL_SHORT, KIT_DISPLAY_NAME } from './hookKit';
import { NAIL_KIT_DISPLAY_NAME, NAIL_SKILL_NAMES, NAIL_SKILL_SHORT } from './nailKit';
import { RING_KIT_DISPLAY_NAME, RING_SKILL_NAMES, RING_SKILL_SHORT } from './ringKit';
import { MIRROR_KIT_DISPLAY_NAME, MIRROR_SKILL_NAMES, MIRROR_SKILL_SHORT } from './mirrorKit';
import { WELL_KIT_DISPLAY_NAME, WELL_SKILL_NAMES, WELL_SKILL_SHORT } from './wellKit';

export function kitTitle(hero: HeroId): string {
  if (hero === 'ring') {
    return RING_KIT_DISPLAY_NAME;
  }
  if (hero === 'chain') {
    return CHAIN_KIT_DISPLAY_NAME;
  }
  if (hero === 'nail') {
    return NAIL_KIT_DISPLAY_NAME;
  }
  if (hero === 'arc') {
    return ARC_KIT_DISPLAY_NAME;
  }
  if (hero === 'well') {
    return WELL_KIT_DISPLAY_NAME;
  }
  if (hero === 'mirror') {
    return MIRROR_KIT_DISPLAY_NAME;
  }
  return KIT_DISPLAY_NAME;
}

export function skillShorts(hero: HeroId): readonly [string, string, string, string] {
  if (hero === 'ring') {
    return RING_SKILL_SHORT;
  }
  if (hero === 'chain') {
    return CHAIN_SKILL_SHORT;
  }
  if (hero === 'nail') {
    return NAIL_SKILL_SHORT;
  }
  if (hero === 'arc') {
    return ARC_SKILL_SHORT;
  }
  if (hero === 'well') {
    return WELL_SKILL_SHORT;
  }
  if (hero === 'mirror') {
    return MIRROR_SKILL_SHORT;
  }
  return HOOK_SKILL_SHORT;
}

export function skillNames(hero: HeroId): readonly [string, string, string, string] {
  if (hero === 'ring') {
    return RING_SKILL_NAMES;
  }
  if (hero === 'chain') {
    return CHAIN_SKILL_NAMES;
  }
  if (hero === 'nail') {
    return NAIL_SKILL_NAMES;
  }
  if (hero === 'arc') {
    return ARC_SKILL_NAMES;
  }
  if (hero === 'well') {
    return WELL_SKILL_NAMES;
  }
  if (hero === 'mirror') {
    return MIRROR_SKILL_NAMES;
  }
  return HOOK_SKILL_NAMES;
}

/** 设计表「效果」压成一行，给技能键长按浮层。 */
const HOOK_SKILL_TIPS = [
  '勾中后自己飞向目标贴脸',
  '朝向连捅三次，第三下硬直',
  '冲刺碰敌强推并开撞窗',
  '急停蓄力后按枪尖弹出（可再按提前弹出）；点亮科技可携带接触友军冲锋',
] as const;

const RING_SKILL_TIPS = [
  '身周磁场，敌持续掉血',
  '锥形击退并造成伤害',
  '沿墙滑行后按朝向强弹（可再按提前弹出）',
  '点地困圈，物理关死出不去',
] as const;

const CHAIN_SKILL_TIPS = [
  '扇内友持续回血，敌持续掉血',
  '粘敌吸血 3 秒并获减伤（可再按提前脱离）',
  '朝向优先拉友或重击击退敌人',
  '身周范围沉默，敌不能放技能',
] as const;

const NAIL_SKILL_TIPS = [
  '减免碰撞与技能伤，未破甲回 28 血',
  '被撞重反击推开并开撞窗',
  '短冲命中开主动撞窗',
  '钉住敌人 1.25 秒不能动，空放短冷却',
] as const;

const ARC_SKILL_TIPS = [
  '瞬移到瞄准扇内敌背后追击并开撞窗',
  '刀刃荼毒 8 秒，下次枪尖成功掉血 +18',
  '标记后下次枪尖刺中或主动撞引爆加伤',
  '无碰撞穿行，结束或再按提前现身开撞窗',
] as const;

const WELL_SKILL_TIPS = [
  '身周四次爆炸，有桩同步炸且保留索桩',
  '与敌人极速换位并开主动撞窗',
  '投桩当墙，己方撞桩开窗',
  '线上敌定身 2 秒不能动',
] as const;

const MIRROR_SKILL_TIPS = [
  '2.2 秒受伤减半入账，开启获保底账本',
  '消耗账本附保底伤害扇形打首敌',
  '自伤 16 入账 28，周围溅 30',
  '身前宽镜壁，敌弹开己开窗',
] as const;

export function skillTips(hero: HeroId): readonly [string, string, string, string] {
  if (hero === 'ring') {
    return RING_SKILL_TIPS;
  }
  if (hero === 'chain') {
    return CHAIN_SKILL_TIPS;
  }
  if (hero === 'nail') {
    return NAIL_SKILL_TIPS;
  }
  if (hero === 'arc') {
    return ARC_SKILL_TIPS;
  }
  if (hero === 'well') {
    return WELL_SKILL_TIPS;
  }
  if (hero === 'mirror') {
    return MIRROR_SKILL_TIPS;
  }
  return HOOK_SKILL_TIPS;
}

export type SkillTipCopy = {
  name: string;
  effect: string;
};

export const ULT_TODO_COPY = 'todo';

export function heroHasUlt(_hero: HeroId): boolean {
  return true;
}

export function ultShort(hero: HeroId): string {
  if (hero === 'hook') {
    return '无畏';
  }
  if (hero === 'ring') {
    return '沉磁';
  }
  if (hero === 'chain') {
    return '均血';
  }
  if (hero === 'nail') {
    return '撼地';
  }
  if (hero === 'arc') {
    return '雷穿';
  }
  if (hero === 'well') {
    return '天罗';
  }
  if (hero === 'mirror') {
    return '棱光';
  }
  return '必杀';
}

export function ultName(hero: HeroId): string {
  if (hero === 'hook') {
    return '无畏冲锋';
  }
  if (hero === 'ring') {
    return '沉磁井';
  }
  if (hero === 'chain') {
    return '均血';
  }
  if (hero === 'nail') {
    return '铁壁撼地';
  }
  if (hero === 'arc') {
    return '千雷穿影';
  }
  if (hero === 'well') {
    return '天罗绞杀';
  }
  if (hero === 'mirror') {
    return '圣镜棱光';
  }
  return '必杀';
}

export function ultTip(hero: HeroId): string {
  if (hero === 'hook') {
    return '后退三步后沿枪尖加速穿刺，碰敌不回头';
  }
  if (hero === 'ring') {
    return '前方选点落地后强吸 3 秒再爆炸，半径 4 格';
  }
  if (hero === 'chain') {
    return '以自身为圆心半径4格均血（不奶敌且限扣），我方再回10%';
  }
  if (hero === 'nail') {
    return '重锤撼地 4.2 格定锚敌人并叠铁壁重甲 3 秒';
  }
  if (hero === 'arc') {
    return '化身雷影三段瞬移穿刺斩击，末段引爆或挂回印';
  }
  if (hero === 'well') {
    return '选点立桩张开 4 格天罗绳阵拉敌，2.2 秒后收网定身';
  }
  if (hero === 'mirror') {
    return '赋予友军折光并按账本增幅齐射圣镜棱光（不耗账本）';
  }
  return ULT_TODO_COPY;
}

export function skillTipCopy(hero: HeroId, slot: SkillSlot): SkillTipCopy {
  if (slot === 5) {
    return { name: ultName(hero), effect: ultTip(hero) };
  }
  const names = skillNames(hero);
  const tips = skillTips(hero);
  return {
    name: names[slot - 1] ?? `技能${slot}`,
    effect: tips[slot - 1] ?? '',
  };
}

export function kitHudLine(hero: HeroId): string {
  const shorts = skillShorts(hero);
  return `${kitTitle(hero)}：1${shorts[0]} 2${shorts[1]} 3${shorts[2]} 4${shorts[3]} 5${ultShort(hero)} · 点地纠偏 · 同键或左键释放；触屏瞄准中点空白也可释放`;
}

export function kitHelpSkills(hero: HeroId): string {
  if (hero === 'ring') {
    return '技能 1–4：1 辉环（身周磁场） / 2 斥波 / 3 壁行 / 4 囚环（物理关死出不去）。第五键沉磁井（前方选点，最远 6 格，半径 4，落地即吸 3 秒后爆炸）。';
  }
  if (hero === 'chain') {
    return '技能 1–4：1 愈链（治疗链） / 2 盾脉 / 3 援勾 / 4 扰锋（范围沉默）。第五键均血（以自身为圆心半径 4，按百分比平均调血且不奶敌、限扣血，我方再回 10%）。';
  }
  if (hero === 'nail') {
    return '技能 1–4：1 甲垒（叠甲） / 2 刺盾 / 3 顶冲 / 4 钉锚（定锚）。第五键铁壁撼地（半径 4.2 格重锤震击定锚敌人，自身获 3 秒铁壁减伤）。';
  }
  if (hero === 'arc') {
    return '技能 1–4：1 侧闪（侧移闪） / 2 掠刃 / 3 回印（标记回响） / 4 虚影（虚晃）。第五键千雷穿影（半径 6.5 格内三段雷电瞬移斩击，末段引爆或补挂回印）。';
  }
  if (hero === 'well') {
    return '技能 1–4：1 索爆（身周四脉冲，有桩同步炸且保留索桩） / 2 易位 / 3 索桩 / 4 回索。第五键天罗绞杀（选点立桩展开 4 格绳阵向心拉敌，2.2 秒收网重击并定身）。';
  }
  if (hero === 'mirror') {
    return '技能 1–4：1 折光（受伤减半入账） / 2 反照 / 3 裂镜 / 4 镜壁。第五键圣镜棱光（赋予周围友军 2.2 秒折光，并按账本增幅向 6.2 格全敌齐射激光）。';
  }
  return '技能 1–4：1 钩矛 / 2 连刺×3 / 3 盾冲 / 4 蓄势（点亮科技后弹出可携带接触友军）。第五键无畏冲锋（满能量后退三步，每步 0.22 秒 / 0.65 格，再沿枪尖穿刺）。';
}

export function kitSettingsHint(hero: HeroId): string {
  if (hero === 'ring') {
    return '技能 1 辉环 / 2 斥波 / 3 壁行 / 4 囚环 / 5 沉磁井。按下进瞄，再按同键或左键释放。';
  }
  if (hero === 'chain') {
    return '技能 1 愈链 / 2 盾脉 / 3 援勾 / 4 扰锋 / 5 均血。按下进瞄，再按同键或左键释放。';
  }
  if (hero === 'nail') {
    return '技能 1 甲垒 / 2 刺盾 / 3 顶冲 / 4 钉锚 / 5 铁壁撼地。按下进瞄，再按同键或左键释放。';
  }
  if (hero === 'arc') {
    return '技能 1 侧闪 / 2 掠刃 / 3 回印 / 4 虚影 / 5 千雷穿影。按下进瞄，再按同键或左键释放。';
  }
  if (hero === 'well') {
    return '技能 1 索爆 / 2 易位 / 3 索桩 / 4 回索 / 5 天罗绞杀。按下进瞄，再按同键或左键释放。';
  }
  if (hero === 'mirror') {
    return '技能 1 折光 / 2 反照 / 3 裂镜 / 4 镜壁 / 5 圣镜棱光。按下进瞄，再按同键或左键释放。';
  }
  return '技能 1 钩矛 / 2 连刺 / 3 盾冲 / 4 蓄势 / 5 无畏冲锋。按下进瞄，再按同键或左键释放。';
}
