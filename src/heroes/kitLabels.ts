import type { SkillSlot } from '../input/actionTypes';
import {
  canonicalSlotKeyLabel,
  canonicalToDisplaySlot,
  heroArchetypeOf,
  heroKitProfileOf,
  isHeroPassiveSlot,
} from './heroArchetype';
import { ARC_KIT_DISPLAY_NAME, ARC_SKILL_NAMES, ARC_SKILL_SHORT } from './arcKit';
import { CHAIN_KIT_DISPLAY_NAME, CHAIN_SKILL_NAMES, CHAIN_SKILL_SHORT } from './chainKit';
import { GALE_KIT_DISPLAY_NAME, GALE_SKILL_NAMES, GALE_SKILL_SHORT } from './galeKit';
import type { HeroId } from './heroIds';
import { HOOK_SKILL_NAMES, HOOK_SKILL_SHORT, KIT_DISPLAY_NAME } from './hookKit';
import { NAIL_KIT_DISPLAY_NAME, NAIL_SKILL_NAMES, NAIL_SKILL_SHORT } from './nailKit';
import { PRISM_KIT_DISPLAY_NAME, PRISM_SKILL_NAMES, PRISM_SKILL_SHORT } from './prismKit';
import { QUAKE_KIT_DISPLAY_NAME, QUAKE_SKILL_NAMES, QUAKE_SKILL_SHORT } from './quakeKit';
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
  if (hero === 'quake') {
    return QUAKE_KIT_DISPLAY_NAME;
  }
  if (hero === 'gale') {
    return GALE_KIT_DISPLAY_NAME;
  }
  if (hero === 'prism') {
    return PRISM_KIT_DISPLAY_NAME;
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
  if (hero === 'quake') {
    return QUAKE_SKILL_SHORT;
  }
  if (hero === 'gale') {
    return GALE_SKILL_SHORT;
  }
  if (hero === 'prism') {
    return PRISM_SKILL_SHORT;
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
  if (hero === 'quake') {
    return QUAKE_SKILL_NAMES;
  }
  if (hero === 'gale') {
    return GALE_SKILL_NAMES;
  }
  if (hero === 'prism') {
    return PRISM_SKILL_NAMES;
  }
  return HOOK_SKILL_NAMES;
}

/** 设计表「效果」压成一行，给技能键长按浮层（基础技单一明确，额外联动与补救归属流派强化）。 */
const HOOK_SKILL_TIPS = [
  '窄扇远距出钩将敌骑拽至枪尖前留人',
  '朝向迅猛三连刺',
  '举盾短冲撞敌击退并开撞窗',
  '勒马蓄势回正自动弹射开撞窗',
] as const;

const RING_SKILL_TIPS = [
  '撞墙折返自动展开随身减速磁环',
  '锥形磁波击退重伤敌骑',
  '贴墙充能超导弹出高速重撞开撞窗',
  '落点布下物理电笼关死敌骑',
] as const;

const CHAIN_SKILL_TIPS = [
  '自动牵连近旁伤友回血（无友则微灼敌骑）',
  '粘附 5 格内敌骑吸血 3 秒并爆裂',
  '拉友救援赋盾，命中敌骑施以圣链栓锁限距减速',
  '身周 5 格脉冲重创并沉默 2.5 秒',
] as const;

const NAIL_SKILL_TIPS = [
  '低速铁砧减伤 15%，受重击自动披挂重甲并近身反刺',
  '架起反击刺盾，遭敌冲撞自动重反击推开开撞窗',
  '霸体短冲铁砧顿撞，重创并将敌骑原地顿停定身 0.55 秒',
  '5 格投掷铁锚定身敌骑 1.25 秒',
] as const;

const ARC_SKILL_TIPS = [
  '锁定扇区敌骑瞬移绕背造成背刺伤害',
  '静默刷新枪尖淬毒，下次枪尖命中追加 22 伤',
  '锁定 5 格内敌骑降雷挂印，枪尖戳中引爆 +28 伤',
  '化作无碰撞雷影穿行 2.4 秒脱险绕后',
] as const;

const WELL_SKILL_TIPS = [
  '立桩/易位/回索时自身与索桩双心共振爆破',
  '与 5.8 格内敌骑瞬间互换位置并造伤',
  '6 格内砸下木桩物理阻挡敌骑',
  '需场上有桩：绷紧绊马索定身线上敌骑 2 秒',
] as const;

const MIRROR_SKILL_TIPS = [
  '受单次重伤自动折光 2.2 秒减半承伤并记账',
  '消耗全部账本朝前方轰出直线光束',
  '自损 16 血注账 28 点并向周身溅射 34 伤',
  '身前立起镜壁阻挡敌骑，敌撞壁受损入账',
] as const;

const QUAKE_SKILL_TIPS = [
  '不减速横扫 120° 宽扇重锤，马速越快伤害越高',
  '向前砸出 6.5 格岩裂震波造伤并留减速裂隙',
  '策犀腾空越过矮柱跳劈落地震晕敌骑',
  '持续满势冲锋自动获得 40 点战意护盾',
] as const;

const GALE_SKILL_TIPS = [
  '投出回旋巨镰去回两段割裂敌人',
  '铺开 7 格顺风滑轨，我方顺风极速飙行转向翻倍',
  '需刀在空中：瞬跃至飞行旋镰位置挥出环斩',
  '连击叠满 3 层风势，下次施法顺向卷出游走龙卷',
] as const;

const PRISM_SKILL_TIPS = [
  '射出可借墙与斜板折返 2 次的贯穿星梭',
  '射出锁舵镖造伤并锁死敌骑转向 1.5 秒',
  '架设实体弹力斜板，触板按镜面法线 ×1.25 速弹射',
  '撞墙/柱/斜板不掉速并叠星棱强化下击',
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
  if (hero === 'quake') {
    return QUAKE_SKILL_TIPS;
  }
  if (hero === 'gale') {
    return GALE_SKILL_TIPS;
  }
  if (hero === 'prism') {
    return PRISM_SKILL_TIPS;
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
  if (hero === 'quake') {
    return '陨星';
  }
  if (hero === 'gale') {
    return '暴风';
  }
  if (hero === 'prism') {
    return '星轨';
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
    return '天罗蛛网';
  }
  if (hero === 'mirror') {
    return '圣镜棱光';
  }
  if (hero === 'quake') {
    return '陨星贯阵';
  }
  if (hero === 'gale') {
    return '暴风骑阵';
  }
  if (hero === 'prism') {
    return '星轨狂飙';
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
    return '半径4格圣链裁决均血（敌至少受42重创且单挑不损己血），我方再回10%';
  }
  if (hero === 'nail') {
    return '重锤撼地 4.2 格定锚敌人并叠铁壁重甲 3 秒';
  }
  if (hero === 'arc') {
    return '化身雷影三段瞬移穿刺斩击，末段引爆或挂回印';
  }
  if (hero === 'well') {
    return '选点立主桩向矮柱与周身张开 5 道金麻绊马蛛网 3.6 秒，敌触线即重伤定身';
  }
  if (hero === 'mirror') {
    return '赋予友军折光并按账本增幅齐射圣镜棱光（不耗账本）';
  }
  if (hero === 'quake') {
    return '化作重锤陨星狂飙顶推敌骑，落地轰出巨震，顶敌撞墙追加碎壁重伤与眩晕';
  }
  if (hero === 'gale') {
    return '唤起随身飓风眼高速驰骋，三柄巨镰环身公转切割并终结齐射风爆';
  }
  if (hero === 'prism') {
    return '化身星梭高速穿敌 3.5 秒，每次撞壁自动折射瞄准最近敌骑连弹贯穿';
  }
  return ULT_TODO_COPY;
}

export function skillTipCopy(hero: HeroId, slot: SkillSlot): SkillTipCopy {
  if (slot === 5) {
    return { name: ultName(hero), effect: ultTip(hero) };
  }
  const profile = heroKitProfileOf(hero);
  if (slot === profile.passive.canonicalSlot) {
    return {
      name: `被动 · ${profile.passive.name}`,
      effect: profile.passive.detail,
    };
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
    { meta: '冷却 8s', desc: '向 18° 窄扇区投出 10 格钩矛：勾中敌骑造成 16 点伤害并将其强制拽至枪尖前踉跄 0.35 秒（唯一远距强拉；空钩不返冷，远距神钩/空钩返冷在流派中解锁）。' },
    { meta: '冷却 6s', desc: '朝向迅猛连刺 3 次（14/14/22 伤），前两刺微滞敌骑（流血、打断与空挥补距在流派中解锁）。' },
    { meta: '冷却 10s', desc: '举盾冲刺 4.5 格，撞中敌骑造成 22 点伤害并强力击退，同时开启主动撞重击窗口。' },
    { meta: '被动 · 6s', desc: '勒马急刹 ≥0.32 秒回正自动爆发高速冲刺开撞窗。' },
    { meta: '满能必杀', desc: '沉稳后退三步蓄满破阵威势，沿枪尖方向高速贯穿冲锋，穿透敌骑造成 56 点高额伤害。' },
  ],
  ring: [
    { meta: '被动 · 7.5s', desc: '撞墙/撞柱折返自动展开 3.4 格随身辉环磁场，持续磁灼并减速场内敌骑。' },
    { meta: '冷却 9s', desc: '向前方扇形轰出 4 格磁力斥波，造成 24 点伤害并强力震退敌骑（撞壁二段伤与逆磁吸波在流派中解锁）。' },
    { meta: '冷却 12s', desc: '滑行贴触边墙或矮柱即可充能超导态，弹出爆发 14.2 极速冲刺开撞窗（未贴墙则无超导；平地磁浮在流派 B 解锁）。' },
    { meta: '冷却 12s', desc: '在前方 4 格布下 2.5 格物理囚环 3 秒（开阵 16 伤），彻底关死敌骑且敌触壁电震 14 伤（友军穿环弹射在流派 B 解锁）。' },
    { meta: '满能必杀', desc: '在前方 6 格内召出半径 4 格沉磁井，持续向心牵引敌军 3 秒后引爆（人越多伤害越高）。' },
  ],
  chain: [
    { meta: '被动 · 6.5s', desc: '自动向 6.2 格内最虚弱友军牵起圣链回血（无伤友时微灼最近敌骑）。' },
    { meta: '冷却 12s', desc: '粘附 5 格内敌骑汲取生命 3 秒并减伤，结束或再按引爆造成 24 点伤害（周围无敌不可冲刺，空域圣盾冲刺在流派 B 解锁）。' },
    { meta: '冷却 8s', desc: '射出 8 格圣链：中友则拉回/飞友赋盾；中敌造成 26 伤并施以 2.2 秒「圣链栓锁」减速限距（地形抓墙在流派 B 解锁）。' },
    { meta: '冷却 12s', desc: '释放半径 5 格破魔圣环，立即造成 28 点伤害、清空敌马冲势并施加 2.5 秒沉默与减速。' },
    { meta: '满能必杀', desc: '展开 4 格圣庭裁决结界：平衡敌我血线且绝不损己无友之血，对敌保底造成 42 点裁决伤并回我方 10% 生命。' },
  ],
  nail: [
    { meta: '被动 · 8.5s', desc: '受单次 ≥14 重击自动披挂重甲减伤 3.5 秒（期满回血与碎甲铁雨在流派中解锁）。' },
    { meta: '冷却 9s', desc: '架起反击刺盾 1.6 秒：遭敌冲撞自动震退来敌并反击 36 点伤害开撞窗（未挨撞无飞钉，散射飞钉炮在流派 B 解锁）。' },
    { meta: '冷却 8s', desc: '压低重甲向前迅猛顶冲 3 格，撞击敌骑造成 26 点伤害并立即开启主动撞重击窗口。' },
    { meta: '冷却 13s', desc: '向 5 格内投出重铁钉锚造成 24 点伤害并定身敌骑 1.25 秒（破锚重伤在流派 A 解锁，空放铁锚路障在流派 B 解锁）。' },
    { meta: '满能必杀', desc: '重锤猛击地面震荡 4.2 格范围，造成 42 点伤害并定锚周围敌军 1.1 秒，同时自身获得 3 秒铁壁减伤。' },
  ],
  arc: [
    { meta: '冷却 7s', desc: '锁定扇区敌骑瞬移绕背造成 14 点背刺伤害（必须锁敌才可瞬移；无敌踏步与二连闪在流派 B 解锁）。' },
    { meta: '被动 · 5.5s', desc: '静默刷新枪尖冷却并淬毒，下次枪尖命中额外 +22 爆发伤（绝不干扰骑行方向）。' },
    { meta: '冷却 11s', desc: '锁定 5 格内敌骑降下 14 点雷击并烙下 6 秒回印，枪尖戳中引爆追加 +28 伤（空地雷影信标在流派 B 解锁）。' },
    { meta: '冷却 14s', desc: '化为无碰撞雷影穿行 2.4 秒脱险或绕后（现身破影斩在流派 A 解锁，穿敌闪斩在流派 B 解锁）。' },
    { meta: '满能必杀', desc: '化身千雷残影在 6.5 格内连续发动 3 段瞬移斩击（每段 24 伤），末段自动引爆或补挂回印。' },
  ],
  well: [
    { meta: '被动 · 7s', desc: '近桩 5.5 格移速与转向大增；立桩/易位/回索时触发自身与索桩双心共振爆破。' },
    { meta: '冷却 12s', desc: '与 5.8 格内敌骑瞬间互换位置并造成 24 点伤害（与索桩远距换位在流派 B 解锁）。' },
    { meta: '冷却 12s', desc: '向 6 格内砸下木桩持续 7 秒阻挡路径，敌骑撞桩受 12 点木刺反震（落桩爆炸在流派 A，己撞弹射在流派 B 解锁）。' },
    { meta: '冷却 9s', desc: '需场上有己方索桩：绷紧自身与索桩间绊马索，对线上敌骑造成 22 伤并定身 2 秒（无桩猎马套索在流派 B 解锁）。' },
    { meta: '满能必杀', desc: '在前方立起天罗主桩并向周围矮柱与通道放射 5 道高压金麻蛛网线持续 3.6 秒：敌骑触碰任意蛛网线即受 34 点切割重伤、清空冲势并定身 0.9 秒！' },
  ],
  mirror: [
    { meta: '被动 · 7s', desc: '单次承受 ≥20 重击自动折光 2.2 秒，所受伤害减半并记入反照账本。' },
    { meta: '冷却 8s', desc: '消耗全部反照账本朝前方发射直线光束（0 账本仅 10 点微光，满账最高 78 点；照镜壁折射群爆在流派中解锁）。' },
    { meta: '冷却 10s', desc: '自损 16 点生命向账本注入 28 点能量，并向周围 3.3 格溅射 34 点伤害（命中回血在流派 A，免自损在流派 B 解锁）。' },
    { meta: '冷却 12s', desc: '在身前立起 3.5 格圣镜壁持续 3.4 秒阻挡敌骑：敌撞壁受 22 伤并为镜卫记入 14 账本（我方触壁光门加速在流派 B 解锁）。' },
    { meta: '满能必杀', desc: '为周围 4.4 格友军赋予 2.2 秒折光护佑，并按当前账本增幅（不耗账本）向 6.2 格内全体敌军齐射圣镜棱光。' },
  ],
  quake: [
    { meta: '冷却 7s', desc: '坐骑不减速横扫前方 120° 宽扇重锤抽飞敌骑，马速越快伤害越高（满速约 42 伤；挥空敲墙反冲在流派 B 解锁）。' },
    { meta: '冷却 10s', desc: '向前砸出 6.5 格岩裂冲击波造成 28 伤并留减速裂隙（碎障撞柱大余震在流派 B 解锁）。' },
    { meta: '冷却 11s', desc: '策动战犀腾空跨越 4.5 格无视矮柱与陷阱，落地重踏 2.8 格造成 30 伤与 0.6 秒震晕。' },
    { meta: '被动 · 8s', desc: '战犀持续满势冲锋 0.55 秒自动获得 40 点战意护盾（贯甲重击在流派 A，群体战吼眩晕在流派 B 解锁）。' },
    { meta: '满能必杀', desc: '化作重锤陨星狂飙 7.5 格顶推沿途敌骑，抵达终点轰出 4.0 格 54 点大地震（顶敌撞墙追加 26 伤与 1.1 秒眩晕）。' },
  ],
  gale: [
    { meta: '冷却 7.5s', desc: '投出巨型弯刀飞出 6.5 格后朝风镰实时位置飞回（去程 22 伤，回程 28 伤；接刀返冷在流派 A，回程拉拽在流派 B 解锁）。' },
    { meta: '冷却 10s', desc: '在前方铺开 7 格青岚顺风轨 4 秒，我方顺风驶入飙至 9.6 极速且转向翻倍（敌逆风割裂推阻在流派 B 解锁）。' },
    { meta: '冷却 9s', desc: '需场上有飞行中的旋镰：瞬间折跃至弯刀位置挥出 2.6 格 26 点环斩（无镰滑步破风刃在流派 B 解锁）。' },
    { meta: '被动 · 7s', desc: '连击叠满 3 层风势后，下次施放主动技顺向卷出一道游走龙卷持续割裂偏转敌向。' },
    { meta: '满能必杀', desc: '唤起持续 3.2 秒随身飓风眼高速巡航，三柄巨型风镰环绕公转切割，终结时三刃齐射迸发 36 点风爆。' },
  ],
  prism: [
    { meta: '冷却 7s', desc: '发射贯穿水晶星梭（22 伤），遇到边墙、矮柱或己方弹力斜板时按镜面反射最多折返 2 次（连弹倍增在流派 A，未中钉壁召回在流派 B 解锁）。' },
    { meta: '冷却 8.5s', desc: '向前方 7 格射出锁舵镖造成 16 伤并锁死目标转向 1.5 秒，迫使其直冲边墙或陷阱（撞壁碎舵在流派 A，空镖折返在流派 B 解锁）。' },
    { meta: '冷却 10.5s', desc: '在前方架设 3.6 格实体弹力斜板持续 4.5 秒，任意骑手撞板严格按反射角 ×1.25 速弹出（飞梭三散射在流派 A，友军冲能撞窗在流派 B 解锁）。' },
    { meta: '被动 · 1.5s', desc: '撞击边墙、矮柱或弹力斜板不掉速并叠加「星棱」（最多 2 层），使下一次枪尖或折角飞梭伤害每层 +30%。' },
    { meta: '满能必杀', desc: '化作高速星轨彗星 3.5 秒（10.8 速，穿敌每段 32 伤），每次撞壁或斜板自动折射瞄准最近敌骑实现台球式连弹贯穿！' },
  ],
};

const ACTIVE_DISPLAY_LABELS: readonly [string, string, string] = [
  '一技能',
  '二技能',
  '三技能',
];

/** 大厅「匹配出战」点击技能图标悬浮窗使用的纯净基础技能说明（区分 3 主动技 + 1 必杀 + 1 常驻被动）。 */
export function lobbySkillOverview(hero: HeroId, slot: SkillSlot): LobbySkillOverview {
  const idx = slot - 1;
  const entry = LOBBY_SKILL_OVERVIEWS[hero][idx];
  const profile = heroKitProfileOf(hero);
  if (slot === 5) {
    return {
      slotLabel: '必杀技',
      name: ultName(hero),
      metaTag: entry.meta,
      desc: entry.desc,
    };
  }
  if (isHeroPassiveSlot(hero, slot)) {
    return {
      slotLabel: '常驻被动',
      name: profile.passive.name,
      metaTag: `0按键 · 内冷 ${profile.passive.icdSec}s`,
      desc: profile.passive.detail,
    };
  }
  const mapped = canonicalToDisplaySlot(hero, slot);
  const displayIdx = typeof mapped === 'number' ? mapped - 1 : 0;
  const name = skillNames(hero)[idx] ?? `技能${slot}`;
  return {
    slotLabel: ACTIVE_DISPLAY_LABELS[displayIdx] ?? '主动技',
    name,
    metaTag: entry.meta,
    desc: entry.desc,
  };
}

export function kitHudLine(hero: HeroId): string {
  const shorts = skillShorts(hero);
  const profile = heroKitProfileOf(hero);
  const arch = heroArchetypeOf(hero);
  const activeText = profile.activeSlots
    .map((s, i) => `${i + 1}${shorts[s - 1] ?? ''}`)
    .join(' ');
  return `${kitTitle(hero)}[${arch.label}]：${activeText} 4${ultShort(hero)} · 被动:${profile.passive.short} · 点地纠偏 · 同键或左键释放`;
}

export function kitHelpSkills(hero: HeroId): string {
  const profile = heroKitProfileOf(hero);
  const arch = heroArchetypeOf(hero);
  const names = skillNames(hero);
  const activeDesc = profile.activeSlots
    .map((s, i) => `${i + 1} ${names[s - 1] ?? ''}`)
    .join(' / ');
  return `[${arch.label} · 血量${arch.maxHp} · 极速${arch.speedCap}] 主动技 1–3：${activeDesc}；4/Space 必杀「${ultName(hero)}」；常驻被动「${profile.passive.name}」：${profile.passive.summary}。`;
}

export function kitSettingsHint(hero: HeroId): string {
  const profile = heroKitProfileOf(hero);
  const names = skillNames(hero);
  const activeDesc = profile.activeSlots
    .map((s, i) => `${i + 1} ${names[s - 1] ?? ''}`)
    .join(' / ');
  return `3 主动：${activeDesc} / 4 必杀 ${ultName(hero)} · 常驻被动：${profile.passive.name}（自动触发）。键位 ${canonicalSlotKeyLabel(hero, profile.activeSlots[0])}-${canonicalSlotKeyLabel(hero, profile.activeSlots[2])} 与 4/Space。`;
}
