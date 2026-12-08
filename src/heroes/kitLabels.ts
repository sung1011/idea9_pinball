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
  '急停蓄力后按枪尖弹出（可再按提前弹出）；点亮训练可携带接触友军冲锋',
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

export type LobbySkillOverview = {
  slotLabel: string;
  name: string;
  metaTag: string;
  desc: string;
};

const LOBBY_SKILL_OVERVIEWS: Record<HeroId, readonly [
  { meta: string; desc: string },
  { meta: string; desc: string },
  { meta: string; desc: string },
  { meta: string; desc: string },
  { meta: string; desc: string },
]> = {
  hook: [
    { meta: '冷却 8s', desc: '向瞄准扇区投出 6 格钩矛造成 16 点伤害，命中敌人后自身高速飞向目标贴脸追击（未命中仅 4s 短冷却）。' },
    { meta: '冷却 6s', desc: '向枪尖扇区迅猛连刺 3 次（14/14/22 伤）并微追滞敌，第 3 刺附带 0.4 秒硬直打断。' },
    { meta: '冷却 10s', desc: '举盾冲刺 4.5 格，撞中敌骑造成 22 点伤害并强力击退，同时开启主动撞重击窗口。' },
    { meta: '冷却 12s', desc: '急停勒马蓄力（最长 2.6 秒，可再按同键提前弹出），松势后沿枪尖方向爆发高速冲刺。' },
    { meta: '满能必杀', desc: '踏地后退三步蓄满破阵威势，随后沿枪尖方向加速贯穿冲锋，穿透敌骑造成 56 点高额伤害。' },
  ],
  ring: [
    { meta: '冷却 11s', desc: '展开半径 3.4 格的随身辉光磁场持续 5 秒，对场内敌军造成每秒 10 点持续伤害。' },
    { meta: '冷却 9s', desc: '向前方扇形释放 4 格磁力斥波，对范围内敌骑造成 18 点伤害并强力震退。' },
    { meta: '冷却 12s', desc: '吸附场地边墙顺滑巡航（最长 4 秒），可随时再按同键朝瞄准方向高速弹射出击。' },
    { meta: '冷却 12s', desc: '在前方 4 格内布下半径 2.5 格的磁力囚环持续 3 秒，封锁圈内敌骑物理走位与位移技。' },
    { meta: '满能必杀', desc: '在前方 6 格内召出半径 4 格的沉磁井，持续向心牵引敌军 3 秒后引爆（人越多爆炸伤害越高）。' },
  ],
  chain: [
    { meta: '冷却 10s', desc: '向扇区内目标牵起 6 格圣链持续 4 秒：连接友军每秒回复 10 血，连接敌军每秒造成 10 伤。' },
    { meta: '冷却 12s', desc: '贴附 5 格内敌骑汲取生命 3 秒（每秒 13 伤并回血），期间自身获高额减伤，可再按提前脱离。' },
    { meta: '冷却 8s', desc: '向 8 格内目标射出援护圣链：优先牵引残血友军脱险，若命中敌骑则造成 16 点伤害并重击震退。' },
    { meta: '冷却 15s', desc: '释放半径 5 格的圣纹脉冲，使周围敌军陷入 3 秒沉默，期间无法施放任何技能。' },
    { meta: '满能必杀', desc: '以自身为圆心展开 4 格圣庭结界，平衡结界内单位生命比例（不反向奶敌且限扣），并为我方额外回复 10% 生命。' },
  ],
  nail: [
    { meta: '冷却 10s', desc: '披挂重甲持续 3.5 秒，大幅减免所受冲撞与技能伤害；持续期满若护甲未破则恢复 28 点生命。' },
    { meta: '冷却 9s', desc: '架起反击刺盾：开启窗口内遭敌方冲撞时自动震开来敌并反弹高达 34 点伤害，同时开启主动撞窗。' },
    { meta: '冷却 8s', desc: '压低重甲向前迅猛顶冲 3 格，撞击敌军造成 20 点伤害并立即开启主动撞重击窗口。' },
    { meta: '冷却 13s', desc: '向前方 5 格投出重铁钉锚造成 18 点伤害并将敌骑死死钉地 1.25 秒（队友冲撞被钉目标可触发破锚额外重伤）。' },
    { meta: '满能必杀', desc: '重锤猛击地面震荡 4.2 格范围，造成 42 点伤害并定锚周围敌军 1.1 秒，同时自身获得 3 秒铁壁减伤。' },
  ],
  arc: [
    { meta: '冷却 7s', desc: '锁定前方 6 格扇区内敌骑，瞬间闪烁至其背后发起追击并开启主动撞重击窗口（空放仅 2s 短冷却）。' },
    { meta: '冷却 9s', desc: '为枪刃淬炼雷毒持续 8 秒，使下一次枪尖普攻成功命中时额外追加 18 点爆发伤害。' },
    { meta: '冷却 11s', desc: '对 5 格内敌骑烙下雷电回印持续 6 秒，下次枪尖刺中或主动撞击该目标时引爆印记追加 28 点伤害。' },
    { meta: '冷却 14s', desc: '化为无碰撞雷影疾行最长 2.4 秒（可再按提前现身），现身瞬间爆发提速并开启主动撞窗口。' },
    { meta: '满能必杀', desc: '化身千雷残影在 6.5 格范围内连续发动 3 段瞬移斩击（每段 24 伤），末段自动引爆或补挂回印。' },
  ],
  well: [
    { meta: '冷却 11s', desc: '在自身周围 3.1 格连续引爆 4 次绳阵脉冲（每次 13 伤）；若场上有索桩则同步共振引爆且不消耗索桩。' },
    { meta: '冷却 12s', desc: '锁定 5.8 格内敌骑瞬间与其互换位置，对其造成 22 点伤害并使自身进入主动撞窗口。' },
    { meta: '冷却 12s', desc: '在前方 6 格内钉入坚固索桩持续 7 秒，可阻挡弹道与走位，我方撞击索桩可借力开启强拧与撞窗。' },
    { meta: '冷却 9s', desc: '瞬间绷紧自身与索桩之间的绊马索，对连线上的全部敌骑造成 18 点伤害并定身 2 秒。' },
    { meta: '满能必杀', desc: '在 6 格内立起主桩张开 4 格天罗绳阵持续拉扯敌军（开阵 24 伤），2.2 秒后强力收网造成 32 伤并定身 1.2 秒。' },
  ],
  mirror: [
    { meta: '冷却 9s', desc: '开启圣镜折光 2.2 秒（立即获 14 点保底账本），期间所受伤害减半并将减免量记入圣镜账本。' },
    { meta: '冷却 8s', desc: '向 5.5 格扇区倾泻圣镜账本能量，对首名敌骑造成 16 点基础伤害加全额账本增幅伤害（最高 75 点）。' },
    { meta: '冷却 10s', desc: '震碎表层镜甲自损 16 血向账本注入 28 点能量，同时对周围 3.3 格敌军溅射 30 点伤害。' },
    { meta: '冷却 12s', desc: '在身前召唤宽 3.5 格的实体圣镜壁持续 3.4 秒，弹开来袭敌骑与马球，我方触壁可借力开窗。' },
    { meta: '满能必杀', desc: '为周围 4.4 格友军赋予 2.2 秒折光护佑，并按当前账本增幅（不消耗账本）向 6.2 格内全体敌军齐射圣镜棱光。' },
  ],
};

const SLOT_LABELS: readonly [string, string, string, string, string] = [
  '一技能',
  '二技能',
  '三技能',
  '四技能',
  '必杀技',
];

/** 大厅「匹配出战」点击技能图标悬浮窗使用的纯净基础技能说明（强化说明由大厅按实际激活状态单独拼接展示）。 */
export function lobbySkillOverview(hero: HeroId, slot: SkillSlot): LobbySkillOverview {
  const idx = slot - 1;
  const entry = LOBBY_SKILL_OVERVIEWS[hero][idx];
  const name = slot === 5 ? ultName(hero) : (skillNames(hero)[idx] ?? `技能${slot}`);
  return {
    slotLabel: SLOT_LABELS[idx] ?? `技能${slot}`,
    name,
    metaTag: entry.meta,
    desc: entry.desc,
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
  return '技能 1–4：1 钩矛 / 2 连刺×3 / 3 盾冲 / 4 蓄势（点亮训练后弹出可携带接触友军）。第五键无畏冲锋（满能量后退三步，每步 0.22 秒 / 0.65 格，再沿枪尖穿刺）。';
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
