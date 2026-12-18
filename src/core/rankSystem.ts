import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import {
  isBombTagMode,
  isBounty8Mode,
  isFourTeamsMode,
  isIronRallyMode,
  isIronRoyaleMode,
  isKofDuelMode,
  isRingTiltMode,
  isRoyalPinballMode,
  MATCH_MODE_LABEL,
  type MatchModeId,
  type PvpMatchModeId,
} from './matchMode';
import { RING_TILT_TEAM_IDS } from './ringTiltShared';
import { BOUNTY8_TEAM_IDS, FOUR_TEAM_IDS, TEAM_META, type TeamId } from './teamMeta';
import type { HookTechId } from './techIds';

export type LobbyModeChoice = MatchModeId | 'random';
export type PvpUnlockChoice = PvpMatchModeId | 'random';

/** PvP 玩法按序解锁链（铁骑吃鸡、铁蹄狂飙、炙弹传劫、圣殿弹珠台、疾驰挑金环默认即刻解锁） */
export const PVP_CHOICE_UNLOCK_ORDER: readonly PvpUnlockChoice[] = [
  'arenaBrawl',
  'royalPolo',
  'fourTeams',
  'controlPoint',
  'bounty8',
  'eightKill',
  'kofDuel',
  'ironRoyale',
  'ironRally',
  'bombTag',
  'royalPinball',
  'ringTilt',
  'random',
] as const;

export function isPvpUnlockChoice(choice: LobbyModeChoice): choice is PvpUnlockChoice {
  return choice === 'random' || (PVP_CHOICE_UNLOCK_ORDER as readonly string[]).includes(choice);
}

export function pvpChoiceLabel(choice: LobbyModeChoice): string {
  return choice === 'random' ? '随机' : MATCH_MODE_LABEL[choice];
}

export type PvpModeBrief = {
  choice: PvpUnlockChoice;
  title: string;
  scaleTag: string;
  goalTag: string;
  summary: string;
};

/** 大厅 PvP 玩法入口各自独立的简明规则说明 */
export const PVP_MODE_BRIEFS: Readonly<Record<PvpUnlockChoice, PvpModeBrief>> = {
  arenaBrawl: {
    choice: 'arenaBrawl',
    title: '破阵擂台',
    scaleTag: '2v2 破擂',
    goalTag: '先夺 6 杀胜',
    summary: '击破敌骑或将其推入四边烈焰熔坑直接秒杀，拾取战意金球减冷却并快充必杀，先夺 6 分获胜（3 秒极速返场）。',
  },
  controlPoint: {
    choice: 'controlPoint',
    title: '圣坛',
    scaleTag: '2v2 推坛',
    goalTag: '推抵敌线即胜',
    summary: '站圈占领或高速撞钟将圣坛推向敌门，推抵终线立即获胜，到时比推进距离。',
  },
  fourTeams: {
    choice: 'fourTeams',
    title: '四军争霸',
    scaleTag: '8人 4队',
    goalTag: '先夺 12 分胜',
    summary: '大地图 4 支双人队混战并伴随烈焰缩圈，击破敌骑与夺取圣物先达 12 分获胜。',
  },
  eightKill: {
    choice: 'eightKill',
    title: '八杀',
    scaleTag: '2v2 死斗',
    goalTag: '先达 8 杀胜',
    summary: '双人小队正面交锋，率先累计完成 8 次击破立即获胜，时间到比总击破数。',
  },
  bounty8: {
    choice: 'bounty8',
    title: '八骑赏金',
    scaleTag: '8人 乱斗',
    goalTag: '300赏金 / 前3胜',
    summary: '8 骑各自为战（初始 100 赏金），击破高赏敌骑掠夺赏金，先达 300 夺魁（前 3 获胜）。',
  },
  royalPolo: {
    choice: 'royalPolo',
    title: '皇家马球',
    scaleTag: '2v2 球赛',
    goalTag: '先入 3 球胜',
    summary: '骑乘冲撞或枪尖抽射战球攻入敌方球门，率先攻入 3 球获胜，到时比进球数。',
  },
  kofDuel: {
    choice: 'kofDuel',
    title: '三骑车轮擂',
    scaleTag: '1v1 车轮',
    goalTag: '连破 3 骑胜',
    summary: '双方各排先锋、中坚、主将按序 1v1 单挑，胜者残血回气迎战下一骑，连破敌方 3 骑获胜。',
  },
  ironRoyale: {
    choice: 'ironRoyale',
    title: '铁骑吃鸡',
    scaleTag: '8人 吃鸡',
    goalTag: '末骑吃鸡 / 前3胜',
    summary: '8 骑开箱猎杀触发三选一进化，前 35 秒享 1 次复活，随后烈焰缩圈空投金箱一命决战！',
  },
  ironRally: {
    choice: 'ironRally',
    title: '铁蹄狂飙',
    scaleTag: '8人 竞速',
    goalTag: '3圈冲线 / 前3胜',
    summary: '8 骑环形赛道竞速 3 圈，贴金铆弹墙漂移加速，技能互坑击破 3 秒检查点回档，率先冲线夺魁！',
  },
  bombTag: {
    choice: 'bombTag',
    title: '炙弹传劫',
    scaleTag: '8人 同屏派对',
    goalTag: '甩锅淘汰 / 前3胜',
    summary: '8 骑同屏热山芋！持火冠享移速压弯加成，撞人或技能命中瞬间甩锅，倒计时归零引爆淘汰，末骑夺魁！',
  },
  royalPinball: {
    choice: 'royalPinball',
    title: '圣殿弹珠台',
    scaleTag: '单骑 非战斗',
    goalTag: '90秒连击冲榜',
    summary: '零伤害弹珠冲榜！撞响金钟翻牌叠倍率、清组续秒，引爆 FEVER 召白银副弹珠轰圣箱（不扣杯）。',
  },
  ringTilt: {
    choice: 'ringTilt',
    title: '疾驰挑金环',
    scaleTag: '4骑 非战斗',
    goalTag: '挑环竞分 / 前2胜',
    summary: '4 骑无伤技巧比武！枪尖顺箭挑穿彩环，侧滑甩枪与心眼挑穿享高倍分，技能抢环零掉血（不扣杯）。',
  },
  random: {
    choice: 'random',
    title: '随机',
    scaleTag: '随机战场',
    goalTag: '全玩法抽取',
    summary: '从对战玩法池中随机抽取一种开战，按当局规则结算荣耀杯与胜场宝箱。',
  },
};

export function pvpModeBrief(choice: LobbyModeChoice): PvpModeBrief {
  if (isPvpUnlockChoice(choice)) {
    return PVP_MODE_BRIEFS[choice];
  }
  return PVP_MODE_BRIEFS.arenaBrawl;
}

export type ArenaTier = {
  index: number;
  id: 'meadow' | 'oak' | 'silver' | 'crimsonGold' | 'royal' | 'legend';
  name: string;
  shortName: string;
  emblem: string;
  minTrophies: number;
  color: string;
  accent: string;
  winDelta: number;
  drawDelta: number;
  loseDelta: number;
  streakBonus: number;
  botIntervalScale: number;
  botJitterScale: number;
  desc: string;
};

export const ARENA_TIERS: readonly ArenaTier[] = [
  {
    index: 0,
    id: 'meadow',
    name: '见习草场',
    shortName: '见习',
    emblem: '草',
    minTrophies: 0,
    color: '#4E8742',
    accent: '#A9D67A',
    winDelta: 30,
    drawDelta: 15,
    loseDelta: 15,
    streakBonus: 5,
    botIntervalScale: 1.45,
    botJitterScale: 1.35,
    desc: '新晋骑士试炼草场，平局与战败亦可获得 15 荣耀杯',
  },
  {
    index: 1,
    id: 'oak',
    name: '橡木校场',
    shortName: '橡木',
    emblem: '橡',
    minTrophies: 150,
    color: '#8B5A2B',
    accent: '#E0AE46',
    winDelta: 30,
    drawDelta: 10,
    loseDelta: 10,
    streakBonus: 5,
    botIntervalScale: 1.2,
    botJitterScale: 1.15,
    desc: '初入橡木校场，平局与战败仍获 10 历练杯，连胜额外加杯',
  },
  {
    index: 2,
    id: 'silver',
    name: '白银比武场',
    shortName: '白银',
    emblem: '银',
    minTrophies: 350,
    color: '#5C728A',
    accent: '#D0DFEE',
    winDelta: 30,
    drawDelta: 0,
    loseDelta: -15,
    streakBonus: 5,
    botIntervalScale: 1.0,
    botJitterScale: 1.0,
    desc: '白银骑士会武，策略与技能连携初显锋芒',
  },
  {
    index: 3,
    id: 'crimsonGold',
    name: '赤金校阅场',
    shortName: '赤金',
    emblem: '金',
    minTrophies: 600,
    color: '#B54B27',
    accent: '#F0C94A',
    winDelta: 28,
    drawDelta: 0,
    loseDelta: -20,
    streakBonus: 4,
    botIntervalScale: 0.86,
    botJitterScale: 0.85,
    desc: '赤金御前校阅，强敌出手迅捷果决',
  },
  {
    index: 4,
    id: 'royal',
    name: '皇家锦标赛',
    shortName: '皇家',
    emblem: '皇',
    minTrophies: 900,
    color: '#8A2848',
    accent: '#F6D365',
    winDelta: 26,
    drawDelta: 0,
    loseDelta: -24,
    streakBonus: 3,
    botIntervalScale: 0.74,
    botJitterScale: 0.72,
    desc: '全英雄尽出，王城锦标赛巅峰角逐',
  },
  {
    index: 5,
    id: 'legend',
    name: '传奇王座',
    shortName: '传奇',
    emblem: '王',
    minTrophies: 1250,
    color: '#9B7010',
    accent: '#FFE680',
    winDelta: 25,
    drawDelta: 0,
    loseDelta: -25,
    streakBonus: 0,
    botIntervalScale: 0.64,
    botJitterScale: 0.6,
    desc: '至高王座积分殿堂，强者胜负一战定荣',
  },
];

export type MilestoneRewardKind = 'hero' | 'tech' | 'title';

export const CHEST_SLOT_COUNT = 4;

export type ArenaChestSpec = {
  arenaIndex: number;
  chestName: string;
  unlockDurationSec: number;
  goldReward: number;
};

/** 各段位 PvP 胜场掉落宝箱配置：段位越低解锁耗时越短，初始见习草场需 5 分钟（300 秒）。 */
export const ARENA_CHEST_SPECS: readonly ArenaChestSpec[] = [
  { arenaIndex: 0, chestName: '见习木箱', unlockDurationSec: 5 * 60, goldReward: 60 },
  { arenaIndex: 1, chestName: '橡木铁箱', unlockDurationSec: 10 * 60, goldReward: 95 },
  { arenaIndex: 2, chestName: '白银纹箱', unlockDurationSec: 15 * 60, goldReward: 135 },
  { arenaIndex: 3, chestName: '赤金战箱', unlockDurationSec: 25 * 60, goldReward: 185 },
  { arenaIndex: 4, chestName: '皇家秘箱', unlockDurationSec: 40 * 60, goldReward: 250 },
  { arenaIndex: 5, chestName: '传奇圣箱', unlockDurationSec: 60 * 60, goldReward: 340 },
];

export function chestSpecForArena(arenaIndex: number): ArenaChestSpec {
  const clamped = Math.max(0, Math.min(ARENA_CHEST_SPECS.length - 1, Math.floor(arenaIndex)));
  return ARENA_CHEST_SPECS[clamped];
}

export type TrophyMilestone = {
  id: string;
  trophies: number;
  goldCost: number;
  kind: MilestoneRewardKind;
  hero?: HeroId;
  slot?: 1 | 2 | 3 | 4;
  techId?: HookTechId;
  knightTitle?: string;
  title: string;
  subtitle: string;
  desc: string;
  arenaIndex: number;
  arenaBanner?: string;
};

export const TROPHY_MILESTONES: readonly TrophyMilestone[] = [
  {
    id: 'm_0_title',
    trophies: 0,
    goldCost: 0,
    kind: 'title',
    knightTitle: '见习骑士',
    title: '见习骑士',
    subtitle: '初入王庭荣誉徽记',
    desc: '踏入见习草场授予的初始骑士头衔，可佩戴于皇家比武大厅与对战战书之上。',
    arenaIndex: 0,
    arenaBanner: '见习草场',
  },
  {
    id: 'm_60_pull',
    trophies: 60,
    goldCost: 60,
    kind: 'tech',
    hero: 'hook',
    slot: 1,
    techId: 'hookPull',
    title: '远距钩矛 · 双派',
    subtitle: '钩刺 · 一技【钩矛】二选一流派',
    desc: '解锁【钩矛】双流派：破阵锁链（远距≥70%命中返还20%冷却）或孤骑处决（改为飞索贴脸突进开撞窗并减连刺冷却2秒）。',
    arenaIndex: 0,
  },
  {
    id: 'm_150_stab',
    trophies: 150,
    goldCost: 90,
    kind: 'tech',
    hero: 'hook',
    slot: 2,
    techId: 'hookStab',
    title: '连刺流血 · 双派',
    subtitle: '钩刺 · 二技【连刺】二选一流派',
    desc: '解锁【连刺】双流派：破阵锁链（三刺全中附加3秒18点流血）或孤骑处决（射程+0.7格，末刺无视50%减伤并对半血下敌追加+14斩杀伤）。',
    arenaIndex: 1,
    arenaBanner: '橡木校场',
  },
  {
    id: 'm_210_ring_glow',
    trophies: 210,
    goldCost: 110,
    kind: 'tech',
    hero: 'ring',
    slot: 1,
    techId: 'ringGlow',
    title: '超导辉环 · 双派',
    subtitle: '磁环 · 一技【辉环】二选一流派',
    desc: '解锁【辉环】双流派：超导磁暴（开场爆发+8伤且持续+1.2秒）或引力控场（展开瞬间将4.2格内敌骑向心强拉1.3格并翻倍减速）。',
    arenaIndex: 1,
  },
  {
    id: 'm_300_shove',
    trophies: 300,
    goldCost: 130,
    kind: 'tech',
    hero: 'hook',
    slot: 3,
    techId: 'hookShove',
    title: '盾冲护盾 · 双派',
    subtitle: '钩刺 · 三技【盾冲】二选一流派',
    desc: '解锁【盾冲】双流派：破阵锁链（撞敌获20点护盾2秒）或孤骑处决（击退+45%，目标撞壁追加18点壁震伤并眩晕0.5秒）。',
    arenaIndex: 1,
  },
  {
    id: 'm_350_nail_armor',
    trophies: 350,
    goldCost: 150,
    kind: 'tech',
    hero: 'nail',
    slot: 1,
    techId: 'nailArmor',
    title: '重锻甲垒 · 双派',
    subtitle: '钉壳 · 一技【甲垒】二选一流派',
    desc: '解锁【甲垒】双流派：重甲反伤（瞬回14血且减伤+1.0秒）或破城攻城（3.6格开场震伤16点并提速至7.8冲阵）。',
    arenaIndex: 2,
    arenaBanner: '白银比武场',
  },
  {
    id: 'm_450_brake',
    trophies: 450,
    goldCost: 170,
    kind: 'tech',
    hero: 'hook',
    slot: 4,
    techId: 'hookBrake',
    title: '蓄势携友 · 双派',
    subtitle: '钩刺 · 四技【蓄势】二选一流派',
    desc: '解锁【蓄势】双流派：破阵锁链（弹出并骑携带沿途友军冲锋）或孤骑处决（蓄力加快35%，弹出向周身轰出18点踏震并延撞窗）。',
    arenaIndex: 2,
  },
  {
    id: 'm_500_chain_shield',
    trophies: 500,
    goldCost: 190,
    kind: 'tech',
    hero: 'chain',
    slot: 2,
    techId: 'chainShield',
    title: '圣律盾脉 · 双派',
    subtitle: '链生 · 二技【盾脉】二选一流派',
    desc: '解锁【盾脉】双流派：圣律护佑（持续+0.8秒且每秒回血+4）或锁魂裁决（爆裂范围扩至3.6格、38伤并眩晕0.5秒）。',
    arenaIndex: 2,
  },
  {
    id: 'm_600_title',
    trophies: 600,
    goldCost: 200,
    kind: 'title',
    knightTitle: '赤金骑士',
    title: '赤金骑士',
    subtitle: '专属战书荣誉称号',
    desc: '晋升赤金校阅场授予的精锐荣誉头衔，解锁后可在荣耀大道顶栏随时切换佩戴。',
    arenaIndex: 3,
    arenaBanner: '赤金校阅场',
  },
  {
    id: 'm_680_arc_step',
    trophies: 680,
    goldCost: 220,
    kind: 'tech',
    hero: 'arc',
    slot: 1,
    techId: 'arcStep',
    title: '惊雷侧闪 · 双派',
    subtitle: '闪弧 · 一技【侧闪】二选一流派',
    desc: '解锁【侧闪】双流派：一闪背刺（绕背追加+10伤与+0.25秒撞窗）或雷影穿梭（命中后3秒内获一次零冷却免费雷闪踏步）。',
    arenaIndex: 3,
  },
  {
    id: 'm_840_well_blast',
    trophies: 840,
    goldCost: 250,
    kind: 'tech',
    hero: 'well',
    slot: 1,
    techId: 'wellBlast',
    title: '双震索爆 · 双派',
    subtitle: '井绳 · 一技【索爆】二选一流派',
    desc: '解锁【索爆】双流派：双心连爆（每轮脉冲+4伤且享双心+50%共振）或猎马套索（前两轮拉拢聚敌、末轮扩域震晕0.45秒）。',
    arenaIndex: 3,
  },
  {
    id: 'm_1020_mirror_reflect',
    trophies: 1020,
    goldCost: 280,
    kind: 'tech',
    hero: 'mirror',
    slot: 2,
    techId: 'mirrorReflect',
    title: '棱镜反照 · 双派',
    subtitle: '镜卫 · 二技【反照】二选一流派',
    desc: '解锁【反照】双流派：棱镜重炮（保底+10伤、上限升至90点）或光幕阵列（仅耗半账、直线贯通全体并照壁返还3秒冷却）。',
    arenaIndex: 4,
    arenaBanner: '皇家锦标赛',
  },
  {
    id: 'm_1080_quake_leap',
    trophies: 1080,
    goldCost: 310,
    kind: 'tech',
    hero: 'quake',
    slot: 3,
    techId: 'quakeLeap',
    title: '裂岳踏破 · 双派',
    subtitle: '震锤 · 三技【踏岳】二选一流派',
    desc: '解锁【踏岳】双流派：陨星破阵（越障或命中返25%冷却且加伤扩域）或崩山震地（跃距延至5.6格、震晕1秒并留3秒碎石减速带）。',
    arenaIndex: 4,
  },
  {
    id: 'm_1200_gale_blade',
    trophies: 1200,
    goldCost: 340,
    kind: 'tech',
    hero: 'gale',
    slot: 1,
    techId: 'galeBlade',
    title: '疾风旋镰 · 双派',
    subtitle: '风镰 · 一技【旋镰】二选一流派',
    desc: '解锁【旋镰】双流派：双刀流（主镰增伤接刀刷枪尖并错角齐飞副风镰夹击）或龙卷控场流（终点滞留1.2秒化作吸风涡流持续牵引割裂）。',
    arenaIndex: 4,
  },
  {
    id: 'm_1250_legend',
    trophies: 1250,
    goldCost: 380,
    kind: 'title',
    knightTitle: '传奇王座',
    title: '传奇王座',
    subtitle: '至高段位荣誉冠冕',
    desc: '登顶 1250 荣耀杯传奇王座殿堂授予的至高荣誉冠冕，彰显王城比武巅峰战绩。',
    arenaIndex: 5,
    arenaBanner: '传奇王座',
  },
];

export const DOUBLE_VOUCHER_BONUS = 15;
export const CROWN_CHEST_TARGET = 3;

/** 皇冠宝箱满 3 次自动开启发放的大量金币（按当前比武场段位递增，远高于普通单局胜场宝箱）。 */
export const CROWN_CHEST_GOLD_BY_ARENA: readonly number[] = [200, 280, 360, 460, 580, 720];

export function crownChestGoldForArena(arenaIndex: number): number {
  const clamped = Math.max(
    0,
    Math.min(CROWN_CHEST_GOLD_BY_ARENA.length - 1, Math.floor(arenaIndex)),
  );
  return CROWN_CHEST_GOLD_BY_ARENA[clamped];
}

export const CHEST_BONUS_TITLES: readonly string[] = [
  '破阵先锋',
  '鎏金枪客',
  '铁蹄猎风',
  '王庭徽记',
  '星辉骑手',
];

export function arenaForTrophies(trophies: number): ArenaTier {
  const safe = Math.max(0, Math.floor(trophies));
  let cur = ARENA_TIERS[0];
  for (const tier of ARENA_TIERS) {
    if (safe >= tier.minTrophies) {
      cur = tier;
    }
  }
  return cur;
}

export function nextArenaFor(trophies: number): ArenaTier | null {
  const cur = arenaForTrophies(trophies);
  return ARENA_TIERS[cur.index + 1] ?? null;
}

/** 段位底线保护：到达过某比武场后，连败不会跌穿该比武场的最低杯数线。 */
export function arenaFloorFor(bestTrophies: number): number {
  return arenaForTrophies(bestTrophies).minTrophies;
}

export function milestoneById(id: string): TrophyMilestone | undefined {
  return TROPHY_MILESTONES.find((item) => item.id === id);
}

/** 英雄解锁已统一归于英雄战役逐章破关；荣耀大道仅保留技能强化与称号，此函数返回 undefined。 */
export function milestoneForHero(_hero: HeroId): TrophyMilestone | undefined {
  return undefined;
}

export function milestoneForTech(techId: HookTechId): TrophyMilestone | undefined {
  return TROPHY_MILESTONES.find((item) => item.kind === 'tech' && item.techId === techId);
}

export function milestoneForHeroSkill(hero: HeroId, slot: number): TrophyMilestone | undefined {
  return TROPHY_MILESTONES.find((item) => item.kind === 'tech' && item.hero === hero && item.slot === slot);
}

export type TrophyDeltaInput = {
  trophies: number;
  bestTrophies: number;
  winStreak: number;
  outcome: 'win' | 'loss' | 'draw';
  hasDoubleVoucher?: boolean;
};

export type TrophyDeltaResult = {
  before: number;
  after: number;
  delta: number;
  baseDelta: number;
  streakBonus: number;
  voucherBonus: number;
  consumedVoucher: boolean;
  floor: number;
  floorProtected: boolean;
  nextWinStreak: number;
  arenaBefore: ArenaTier;
  arenaAfter: ArenaTier;
  promoted: boolean;
};

export function computeMatchTrophyDelta(input: TrophyDeltaInput): TrophyDeltaResult {
  const before = Math.max(0, Math.floor(input.trophies));
  const best = Math.max(before, Math.floor(input.bestTrophies));
  const arenaBefore = arenaForTrophies(before);
  const floor = arenaFloorFor(best);

  let baseDelta = 0;
  let streakBonus = 0;
  let voucherBonus = 0;
  let consumedVoucher = false;
  let nextWinStreak = 0;

  if (input.outcome === 'win') {
    baseDelta = arenaBefore.winDelta;
    nextWinStreak = input.winStreak + 1;
    if (nextWinStreak >= 3 && arenaBefore.streakBonus > 0) {
      streakBonus = arenaBefore.streakBonus;
    }
    if (input.hasDoubleVoucher) {
      voucherBonus = DOUBLE_VOUCHER_BONUS;
      consumedVoucher = true;
    }
  } else if (input.outcome === 'draw') {
    baseDelta = arenaBefore.drawDelta;
    nextWinStreak = 0;
  } else {
    baseDelta = arenaBefore.loseDelta;
    nextWinStreak = 0;
  }

  const rawAfter = before + baseDelta + streakBonus + voucherBonus;
  const clampedAfter = input.outcome === 'loss' ? Math.max(floor, rawAfter) : Math.max(0, rawAfter);
  const floorProtected = input.outcome === 'loss' && baseDelta < 0 && rawAfter < floor;
  const delta = clampedAfter - before;
  const arenaAfter = arenaForTrophies(clampedAfter);

  return {
    before,
    after: clampedAfter,
    delta,
    baseDelta,
    streakBonus,
    voucherBonus,
    consumedVoucher,
    floor,
    floorProtected,
    nextWinStreak,
    arenaBefore,
    arenaAfter,
    promoted: arenaAfter.index > arenaBefore.index,
  };
}

const RIVAL_NAMES: readonly string[] = [
  '北境铁骑·阿兰',
  '白桦枪手·格雷',
  '橡木盾卫·罗兰',
  '鎏金翎羽·埃琳',
  '深谷猎手·巴顿',
  '银湖星骑·塞琳',
  '王庭近卫·莱昂',
  '风崖矛客·希尔',
  '赤岩重甲·托尔',
  '霜林逐风·维拉',
  '晨曦骑侍·诺亚',
  '石桥游侠·凯恩',
];

export type MatchCardParticipant = {
  slot: string;
  team: TeamId;
  name: string;
  title: string;
  hero: HeroId;
  trophies: number;
  isPlayer: boolean;
};

export function generateMatchCardRoster(opts: {
  mode?: MatchModeId;
  playerTrophies: number;
  playerTitle: string;
  playerHero: HeroId;
  allyHero: HeroId;
  blue1Hero: HeroId;
  blue2Hero: HeroId;
  extraHeroes?: readonly HeroId[];
  random?: () => number;
}): MatchCardParticipant[] {
  const rand = opts.random ?? Math.random;
  const pool = [...RIVAL_NAMES];
  const takeName = (): string => {
    const idx = Math.floor(rand() * pool.length);
    return pool.splice(idx, 1)[0] ?? '皇家游骑';
  };
  const nearTrophies = (): number => {
    const jitter = Math.round((rand() * 2 - 1) * 38);
    return Math.max(0, Math.round(opts.playerTrophies + jitter));
  };
  const titleFor = (cups: number): string => {
    const tier = arenaForTrophies(cups);
    return `${tier.shortName}骑士`;
  };
  const pickHero = (idx: number): HeroId => {
    if (opts.extraHeroes && opts.extraHeroes[idx]) {
      return opts.extraHeroes[idx];
    }
    return HERO_IDS[Math.floor(rand() * HERO_IDS.length) % HERO_IDS.length];
  };

  if (opts.mode && isFourTeamsMode(opts.mode)) {
    const out: MatchCardParticipant[] = [];
    const botPool: HeroId[] = [
      opts.allyHero,
      opts.blue1Hero,
      opts.blue2Hero,
      pickHero(0),
      pickHero(1),
      pickHero(2),
      pickHero(3),
    ];
    let botIdx = 0;
    for (const team of FOUR_TEAM_IDS) {
      for (let s = 1; s <= 2; s += 1) {
        if (team === 'red' && s === 1) {
          out.push({
            slot: 'red1',
            team: 'red',
            name: '我方主骑',
            title: opts.playerTitle || '见习骑士',
            hero: opts.playerHero,
            trophies: opts.playerTrophies,
            isPlayer: true,
          });
        } else {
          const cups = nearTrophies();
          out.push({
            slot: `${team}${s}`,
            team,
            name: takeName(),
            title: titleFor(cups),
            hero: botPool[botIdx++] ?? pickHero(botIdx),
            trophies: cups,
            isPlayer: false,
          });
        }
      }
    }
    return out;
  }

  if (
    opts.mode &&
    (isBounty8Mode(opts.mode) || isIronRoyaleMode(opts.mode) || isIronRallyMode(opts.mode) || isBombTagMode(opts.mode))
  ) {
    const botPool: HeroId[] = [
      opts.allyHero,
      opts.blue1Hero,
      opts.blue2Hero,
      pickHero(0),
      pickHero(1),
      pickHero(2),
      pickHero(3),
    ];
    return BOUNTY8_TEAM_IDS.map((team, idx) => {
      if (idx === 0) {
        return {
          slot: 'bounty1',
          team,
          name: '我方主骑',
          title: opts.playerTitle || '见习骑士',
          hero: opts.playerHero,
          trophies: opts.playerTrophies,
          isPlayer: true,
        };
      }
      const cups = nearTrophies();
      return {
        slot: `bounty${idx + 1}`,
        team,
        name: `${TEAM_META[team].short}·${takeName().split('·').pop() ?? '游骑'}`,
        title: titleFor(cups),
        hero: botPool[idx - 1] ?? pickHero(idx),
        trophies: cups,
        isPlayer: false,
      };
    });
  }

  if (opts.mode && isRoyalPinballMode(opts.mode)) {
    return [
      {
        slot: 'player',
        team: 'red',
        name: '我方主骑',
        title: opts.playerTitle || '见习骑士',
        hero: opts.playerHero,
        trophies: opts.playerTrophies,
        isPlayer: true,
      },
    ];
  }

  if (opts.mode && isRingTiltMode(opts.mode)) {
    const botPool: HeroId[] = [opts.blue1Hero, opts.allyHero, opts.blue2Hero];
    return RING_TILT_TEAM_IDS.map((team, idx) => {
      if (idx === 0) {
        return {
          slot: 'tilt1',
          team,
          name: '我方主骑',
          title: opts.playerTitle || '见习骑士',
          hero: opts.playerHero,
          trophies: opts.playerTrophies,
          isPlayer: true,
        };
      }
      const cups = nearTrophies();
      return {
        slot: `tilt${idx + 1}`,
        team,
        name: `${TEAM_META[team].short}·${takeName().split('·').pop() ?? '游骑'}`,
        title: titleFor(cups),
        hero: botPool[idx - 1] ?? pickHero(idx),
        trophies: cups,
        isPlayer: false,
      };
    });
  }

  if (opts.mode && isKofDuelMode(opts.mode)) {
    const b1Cups = nearTrophies();
    return [
      {
        slot: 'player',
        team: 'red',
        name: '我方主骑',
        title: opts.playerTitle || '见习骑士',
        hero: opts.playerHero,
        trophies: opts.playerTrophies,
        isPlayer: true,
      },
      {
        slot: 'blue1',
        team: 'blue',
        name: takeName(),
        title: titleFor(b1Cups),
        hero: opts.blue1Hero,
        trophies: b1Cups,
        isPlayer: false,
      },
    ];
  }

  const allyCups = nearTrophies();
  const b1Cups = nearTrophies();
  const b2Cups = nearTrophies();
  return [
    {
      slot: 'player',
      team: 'red',
      name: '我方主骑',
      title: opts.playerTitle || '见习骑士',
      hero: opts.playerHero,
      trophies: opts.playerTrophies,
      isPlayer: true,
    },
    {
      slot: 'ally',
      team: 'red',
      name: takeName(),
      title: titleFor(allyCups),
      hero: opts.allyHero,
      trophies: allyCups,
      isPlayer: false,
    },
    {
      slot: 'blue1',
      team: 'blue',
      name: takeName(),
      title: titleFor(b1Cups),
      hero: opts.blue1Hero,
      trophies: b1Cups,
      isPlayer: false,
    },
    {
      slot: 'blue2',
      team: 'blue',
      name: takeName(),
      title: titleFor(b2Cups),
      hero: opts.blue2Hero,
      trophies: b2Cups,
      isPlayer: false,
    },
  ];
}

export function describeMilestone(m: TrophyMilestone): string {
  if (m.kind === 'hero' && m.hero) {
    return `解锁骑士「${heroZh(m.hero)}」`;
  }
  if (m.kind === 'tech') {
    const owner = m.hero ? `${heroZh(m.hero)}·` : '';
    return `解锁${owner}强化「${m.title}」`;
  }
  return `获得称号「${m.knightTitle ?? m.title}」`;
}

/** 按英雄战役第 1–9 章破关解锁顺序列出全部九位骑士。 */
const CAMPAIGN_HERO_ORDER: readonly HeroId[] = [
  'hook',
  'ring',
  'nail',
  'chain',
  'arc',
  'well',
  'mirror',
  'quake',
  'gale',
];

export function allHeroesRankOrder(): readonly HeroId[] {
  const ordered: HeroId[] = [...CAMPAIGN_HERO_ORDER];
  for (const h of HERO_IDS) {
    if (!ordered.includes(h)) {
      ordered.push(h);
    }
  }
  return ordered;
}
