import type { SkillSlot } from '../input/actionTypes';
import { ARC_KIT_DISPLAY_NAME, ARC_SKILL_NAMES, ARC_SKILL_SHORT } from './arcKit';
import { CHAIN_KIT_DISPLAY_NAME, CHAIN_SKILL_NAMES, CHAIN_SKILL_SHORT } from './chainKit';
import { GALE_KIT_DISPLAY_NAME, GALE_SKILL_NAMES, GALE_SKILL_SHORT } from './galeKit';
import type { HeroId } from './heroIds';
import { HOOK_SKILL_NAMES, HOOK_SKILL_SHORT, KIT_DISPLAY_NAME } from './hookKit';
import { NAIL_KIT_DISPLAY_NAME, NAIL_SKILL_NAMES, NAIL_SKILL_SHORT } from './nailKit';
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
  return HOOK_SKILL_NAMES;
}

/** 设计表「效果」压成一行，给技能键长按浮层。 */
const HOOK_SKILL_TIPS = [
  '窄扇远距出钩将敌骑硬拽至自身枪尖前贴脸留人（远距伤害更高）；空钩可拉回战球',
  '朝向连捅三次，第三下硬直',
  '冲刺碰敌强推并开撞窗',
  '急停蓄力后按枪尖弹出（可再按提前弹出）；点亮训练可携带接触友军冲锋',
] as const;

const RING_SKILL_TIPS = [
  '开场震荡并展开身周磁场，敌持续掉血减速',
  '锥形磁波击退重伤，撞墙追加壁震伤害',
  '平地悬浮疾行或贴墙超导蓄压，按朝向强弹重撞（可再按提前弹出）',
  '点地爆破困圈，物理关死出不去，触壁电震且友军穿环加速',
] as const;

const CHAIN_SKILL_TIPS = [
  '扇内友回血提速、敌灼烧吸取；空地立圣链信标持续回血灼敌',
  '粘敌吸血 3 秒结束爆裂震退（可提前引爆）；空域施放获圣盾冲刺',
  '拉友赋盾脱险、拽敌重创拉近开撞窗，空向可勾球或抓地形飞掠',
  '身周脉冲重创并范围沉默 2.5 秒，敌减速且不能放技能',
] as const;

const NAIL_SKILL_TIPS = [
  '披甲震退提速并减免伤害，期满回 28 血并迸发碎甲铁雨',
  '被撞重反击推开开撞窗；未挨撞再按或期满轰出锥形刺盾飞钉',
  '重甲短冲重创开主动撞窗，甲垒期间冲距更远',
  '钉住敌人 1.25 秒（自刺或友撞皆可破锚加伤），空放钉入铁锚路障',
] as const;

const ARC_SKILL_TIPS = [
  '闪至敌背刺伤开撞窗；无敌时可跃向雷影信标或向前雷闪踏步',
  '重置枪尖并突进淬毒 8 秒，下次枪尖成功掉血 +22',
  '雷击挂印（枪尖或主动撞引爆 +28）；空地布下雷影信标感应烙印',
  '无碰撞穿行，穿过敌骑造成闪斩并提速，结束或再按现身开撞窗',
] as const;

const WELL_SKILL_TIPS = [
  '身周四次爆炸，有桩同步双心连爆且保留索桩',
  '与敌换位重创开撞窗；周围无敌时可远距与己方索桩换位震击',
  '砸地震伤立桩当墙，敌撞受刺伤、己方撞桩借力开窗',
  '有桩连线定身敌人 2 秒（线空则顺索急掠）；无桩挥出猎马套索抽拉',
] as const;

const MIRROR_SKILL_TIPS = [
  '2.2 秒受伤减半入账（获保底账本），结束迸发棱镜回闪',
  '0 账本亦可激发保底光束，耗账本增幅贯射；照向己方镜壁折射群爆',
  '注入 28 账本并向周身溅射 34 伤（命中回血，残血免自损）',
  '身前立宽镜壁，敌撞受震伤入账，己方撞壁提速开窗',
] as const;

const QUAKE_SKILL_TIPS = [
  '宽扇横扫重锤（马速越快伤害越高）抽飞敌人，砸墙借力反冲开撞窗',
  '轰出岩裂震波减速伤敌，命中矮柱或震碎敌方路障迸发大范围余震',
  '策犀腾空越过矮柱与陷阱跳劈落地，重创震晕周围敌人并保留冲势',
  '怒吼震退获 40 护盾并拉满极速，下次枪尖或摆锤升级为无视半数减伤的贯甲重击',
] as const;

const GALE_SKILL_TIPS = [
  '投出回旋巨镰去回双段割裂拉拽，骑马接住返刀立减冷却并获疾风提速',
  '铺开顺风滑轨，我方顺风破限飙至 9.6 速且转向翻倍，敌逆风受割裂推阻',
  '场上有旋镰时瞬跃至刀位环斩开撞窗；无镰时灵巧滑步并射出风刃破敌',
  '释放游走龙卷持续割裂并偏转敌马冲锋朝向，旋镰穿风可卷起巨刃增幅',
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
  if (hero === 'quake') {
    return '陨星贯阵';
  }
  if (hero === 'gale') {
    return '暴风骑阵';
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
    return '选点立桩张开 4 格天罗绳阵拉敌，2.2 秒后收网定身';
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
    { meta: '冷却 8s', desc: '向 18° 窄瞄准扇区远距投出 10 格钩矛：勾中敌骑造成 16 点伤害（远距 ≥7 格神钩提升至 26 伤），并将其强制拽至自身枪尖正前方踉跄留人 0.35 秒（稳接连刺或盾冲）；未中敌骑时可远程将战球勾拉向自身（挥空返还 4 秒短冷却）。' },
    { meta: '冷却 6s', desc: '向枪尖扇区迅猛连刺 3 次（14/14/22 伤）并微追滞敌，第 3 刺附带 0.4 秒硬直打断。' },
    { meta: '冷却 10s', desc: '举盾冲刺 4.5 格，撞中敌骑造成 22 点伤害并强力击退，同时开启主动撞重击窗口。' },
    { meta: '冷却 12s', desc: '急停勒马短蓄力（最长 0.66 秒，满 0.2 秒可再按提前弹出），松势后沿枪尖方向爆发高速冲刺。' },
    { meta: '满能必杀', desc: '沉稳踏地后退三步（共约 2.6 秒，期间可随时转向校准枪线）蓄满破阵威势，随后沿枪尖方向加速贯穿冲锋，穿透敌骑造成 56 点高额伤害。' },
  ],
  ring: [
    { meta: '冷却 11s', desc: '立即爆发 14 点磁震伤害并展开 3.4 格随身辉环 5 秒，场内敌军每秒受 12 点伤害并受磁阻减速。' },
    { meta: '冷却 9s', desc: '向前方扇形轰出 4 格磁力斥波，造成 24 点伤害并强力震退（0.45 秒内撞墙追加 16 点壁震重伤，可远程轰射战球）。' },
    { meta: '冷却 12s', desc: '平地即可开启 7.4 速悬浮疾行，贴触边墙自动充能超导态；弹出时爆发 12.5/14.2 极速冲刺，撞敌追加 22/30 点磁暴冲击。' },
    { meta: '冷却 12s', desc: '在前方 4 格布下 2.5 格囚环（开阵 16 伤，持续 3 秒）：封死敌军走位与位移（撞环电震 14 伤），我方穿环获 9.2 速电磁弹射与撞窗。' },
    { meta: '满能必杀', desc: '在前方 6 格内召出半径 4 格的沉磁井，持续向心牵引敌军 3 秒后引爆（人越多爆炸伤害越高）。' },
  ],
  chain: [
    { meta: '冷却 10s', desc: '牵起 6 格圣链 4 秒：连友每秒回 14 血并提速，连敌每秒灼 15 伤并转化 50% 回自身；朝空地施放则立起圣链信标（7s 冷却）持续回血灼敌。' },
    { meta: '冷却 12s', desc: '粘附 5 格内敌骑汲取生命 3 秒（每秒 18 伤并回血、自身高额减伤），结束或再按提前引爆造成 24 点脉冲震退；周围无敌时开启 1.8 秒圣盾冲刺（6s 冷却）。' },
    { meta: '冷却 8s', desc: '射出 8 格圣链：拉回友军并赋予护盾，命中敌骑造成 26 点重伤并拽近开启主动撞窗；空向施放可远程勾球或抓地形突进（5s 冷却）。' },
    { meta: '冷却 12s', desc: '释放半径 5 格的破魔圣环，立即造成 28 点伤害、清空敌马冲势并施加 2.5 秒沉默与减速。' },
    { meta: '满能必杀', desc: '展开 4 格圣庭裁决结界：平衡敌我血线且绝不损己无友之血，对敌保底造成 42 点可斩杀裁决伤（最高扣 90），并为我方额外回复 10% 生命。' },
  ],
  nail: [
    { meta: '冷却 10s', desc: '披挂重甲震退贴身敌人并提速冲锋（3.5 秒高额减伤）；护甲结束时回复 28 血（未破甲）并向 3.2 格迸发 24 点碎甲铁雨。' },
    { meta: '冷却 9s', desc: '架起反击刺盾：遭敌冲撞自动震退来敌并反击 36 点伤害；若未挨撞，再按同键或期满自动向前方扇形轰出 26 点刺盾飞钉（可轰击战球）。' },
    { meta: '冷却 8s', desc: '压低重甲向前迅猛顶冲 3 格（甲垒期间增至 3.75 格），撞击敌军造成 26 点伤害并立即开启主动撞重击窗口。' },
    { meta: '冷却 13s', desc: '投出 5 格重铁钉锚造成 24 点伤害并钉地 1.25 秒（自身枪尖刺击或我方主动撞均可触发 +26 破锚重伤）；未中敌骑则在地面钉入铁锚路障（6s 冷却）。' },
    { meta: '满能必杀', desc: '重锤猛击地面震荡 4.2 格范围，造成 42 点伤害并定锚周围敌军 1.1 秒，同时自身获得 3 秒铁壁减伤。' },
  ],
  arc: [
    { meta: '冷却 7s', desc: '锁定扇区敌骑瞬移绕背造成 14 点背刺伤并开撞窗；若扇内无敌，可远距跃迁至己方雷影信标（5s 冷却）或向前发动 3.2 格雷闪踏步（4.5s 冷却）。' },
    { meta: '冷却 9s', desc: '立即重置枪尖冷却、爆发突进并为枪刃淬毒 8 秒，使下一次枪尖普攻命中额外追加 22 点爆发伤害。' },
    { meta: '冷却 11s', desc: '对 5 格内敌骑降下 14 点雷击并烙下回印 6 秒（枪尖或主动撞引爆 +28 伤）；周围无敌时在前方布下雷影信标（8s 冷却），敌踩中自动受创挂印。' },
    { meta: '冷却 14s', desc: '化为无碰撞雷影疾行最长 2.4 秒（可再按提前现身）：穿过敌骑身体时触发 18 点雷影闪斩并提速，现身瞬间开启主动撞窗口。' },
    { meta: '满能必杀', desc: '化身千雷残影在 6.5 格范围内连续发动 3 段瞬移斩击（每段 24 伤），末段自动引爆或补挂回印。' },
  ],
  well: [
    { meta: '冷却 11s', desc: '在自身周围 3.1 格连续引爆 4 次绳阵脉冲（每次 14 伤）；场上有索桩时同步双心共振连爆（双圈交叠额外 +50% 伤）且保留索桩。' },
    { meta: '冷却 12s', desc: '与 5.8 格内敌骑瞬间换位造成 24 点伤害并开撞窗；若周围无敌且场上有索桩，可跨 12 格与索桩换位突袭落点敌军（8s 冷却）。' },
    { meta: '冷却 12s', desc: '向 6 格内砸下索桩持续 7 秒：落地对 2 格内敌军造成 20 点震伤推开；敌撞桩受 12 点木刺反震，我方撞桩借力开撞窗。' },
    { meta: '冷却 9s', desc: '有桩时绷紧绊马索对线上敌骑造成 22 伤并定身 2 秒（线上无敌则顺索急掠拉向索桩，6s 冷却）；无桩时挥出猎马套索扇形抽击 20 伤并拽近敌人（7s 冷却）。' },
    { meta: '满能必杀', desc: '在 6 格内立起主桩张开 4 格天罗绳阵持续拉扯敌军（开阵 24 伤），2.2 秒后强力收网造成 32 伤并定身 1.2 秒。' },
  ],
  mirror: [
    { meta: '冷却 9s', desc: '开启圣镜折光 2.2 秒（立即获 16 点保底账本），所受伤害减半并记入账本；折光结束瞬间迸发 3 格 18 点棱镜回闪并提速。' },
    { meta: '冷却 8s', desc: '无需蓄账即可随时发射（24 点保底伤 + 全额账本增幅，最高 78 点，可轰射战球）；若光束照向己方镜壁，将触发 3.8 格棱镜折射群爆并延长镜壁寿命！' },
    { meta: '冷却 10s', desc: '向账本注入 28 点能量并对周围 3.3 格溅射 34 点伤害：每命中一名敌骑回复 10 血，且自身生命 ≤25% 时免除 16 点自损血量。' },
    { meta: '冷却 12s', desc: '在身前立起 3.5 格圣镜壁持续 3.4 秒：敌骑撞壁受 22 点震伤并为镜卫记入 14 点账本，我方触壁获 7.2 速折跃推进与主动撞窗。' },
    { meta: '满能必杀', desc: '为周围 4.4 格友军赋予 2.2 秒折光护佑，并按当前账本增幅（不消耗账本）向 6.2 格内全体敌军齐射圣镜棱光。' },
  ],
  quake: [
    { meta: '冷却 7s', desc: '坐骑不减速横扫前方 120° 宽扇（半径 3.6 格），造成 24 点基础伤 + 当前马速动量加成（满速约 42 伤）并大力抽飞敌人或战球；锤击墙壁/矮柱可借反作用力向后反冲至 7.5 速并开撞窗。' },
    { meta: '冷却 10s', desc: '向前砸出 6.5 格岩裂冲击波（28 伤并留裂隙减速）：若命中场地矮柱/边墙或敌方路障（镜壁/索桩/信标/铁锚），直接一锤震碎敌障并额外迸发 3.4 格 24 点碎石余震！' },
    { meta: '冷却 11s', desc: '策动战犀腾空跨越 4.5 格（滞空期间无视矮柱、镜壁、囚环边缘与路障），落地重踏 2.8 格圆域造成 30 点伤害与 0.6 秒震晕，落地保留 6.5 冲势。' },
    { meta: '冷却 12s', desc: '怒吼震退周围 2.6 格敌骑（16 伤），获得 40 点战意护盾（3 秒）并瞬间拉满 8.0 极速；同时武装 4 秒【贯甲重击】，下次枪尖或摆锤额外 +18 伤且无视目标 50% 减伤效果。' },
    { meta: '满能必杀', desc: '化作重锤陨星狂飙 7.5 格，将沿途撞到的敌骑顶在锤头一路推行，抵达终点或撞墙时轰出 4.0 格 54 点大地震（顶敌撞墙/撞柱额外追加 26 点碎壁重伤与 1.1 秒眩晕）并留碎石减速带。' },
  ],
  gale: [
    { meta: '冷却 7.5s', desc: '投出巨型弯刀飞出 6.5 格悬停后朝风镰实时新位置飞回（去程 22 伤，回程 28 伤并拉拽敌人/战球 1.4 格）；骑马亲手接住飞回的风镰立即返还 25% 冷却并获 7.4 速疾风步！' },
    { meta: '冷却 10s', desc: '在前方铺开 7 格青岚顺风轨（持续 4 秒）：我方顺风驶入直接提速至 9.6 破限风速且转向灵敏度翻倍、开启撞窗；敌骑逆风闯入受 18 点割裂伤与逆风推阻。' },
    { meta: '冷却 9s', desc: '场上有飞行中的旋镰时，瞬间顺风折跃至弯刀位置挥出 2.6 格 26 点环斩并开撞窗；场上无弯刀时，向瞄准方向灵巧滑步 3.4 格并射出一道 5.5 格 22 点破风刃。' },
    { meta: '冷却 12s', desc: '释放向前游走 2.8 秒的龙卷风眼（半径 2.2 格），每秒割裂敌骑 16 伤并持续偏转打歪其冲锋朝向；若旋镰飞穿己方龙卷，将卷起狂风扩大刀刃 +60% 并追加 14 点撕裂伤！' },
    { meta: '满能必杀', desc: '唤起持续 3.2 秒、半径 4.2 格的随身飓风眼（移速提升至 8.8 破限巡航），三柄巨型风镰环绕马身高速公转切割（每击 18 伤，内圈弹开刺客、外圈卷吸敌人），终结时三刃齐射迸发 36 点风爆。' },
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
  if (hero === 'quake') {
    return '技能 1–4：1 摆锤（借马速横扫重锤） / 2 裂地（碎障激发余震） / 3 踏岳（腾空越障跳劈） / 4 怒铠（战吼护盾+贯甲重击）。第五键陨星贯阵（顶推敌骑轰出巨震，撞墙追加碎壁眩晕）。';
  }
  if (hero === 'gale') {
    return '技能 1–4：1 旋镰（去回双斩，接刀刷冷却） / 2 风轨（顺风破限 9.6 速高敏滑轨） / 3 燕返（切刀环斩或滑步射刃） / 4 龙卷（偏转敌向并强化旋镰）。第五键暴风骑阵（三镰环身公转切割并齐射风爆）。';
  }
  return '技能 1–4：1 钩矛 / 2 连刺×3 / 3 盾冲 / 4 蓄势（0.66 秒急停弹射，荣耀大道强化后弹出可携带接触友军）。第五键无畏冲锋（满能量后退三步，每步 0.87 秒 / 0.65 格，共约 2.6 秒蓄威后沿枪尖穿刺）。';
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
  if (hero === 'quake') {
    return '技能 1 摆锤 / 2 裂地 / 3 踏岳 / 4 怒铠 / 5 陨星贯阵。按下进瞄，再按同键或左键释放。';
  }
  if (hero === 'gale') {
    return '技能 1 旋镰 / 2 风轨 / 3 燕返 / 4 龙卷 / 5 暴风骑阵。按下进瞄，再按同键或左键释放。';
  }
  return '技能 1 钩矛 / 2 连刺 / 3 盾冲 / 4 蓄势 / 5 无畏冲锋。按下进瞄，再按同键或左键释放。';
}
