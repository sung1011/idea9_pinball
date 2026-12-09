import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import { isBounty8Mode, isFourTeamsMode, type MatchModeId } from './matchMode';
import { BOUNTY8_TEAM_IDS, FOUR_TEAM_IDS, TEAM_META, type TeamId } from './teamMeta';
import type { HookTechId } from './techIds';

export type LobbyModeChoice = MatchModeId | 'random';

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
    drawDelta: 5,
    loseDelta: 0,
    streakBonus: 5,
    botIntervalScale: 1.45,
    botJitterScale: 1.35,
    desc: '新晋骑士试炼草场，败局不扣杯',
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
    drawDelta: 5,
    loseDelta: -10,
    streakBonus: 5,
    botIntervalScale: 1.2,
    botJitterScale: 1.15,
    desc: '踏入正式校场，轻度扣杯，胜场连胜加杯',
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

export type TrophyMilestone = {
  id: string;
  trophies: number;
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
    id: 'm_0_hook',
    trophies: 0,
    kind: 'hero',
    hero: 'hook',
    title: '钩刺',
    subtitle: '初始出战骑士 · 皇家骏马',
    desc: '初始直接解锁的王庭先锋枪骑，兼备【钩矛】远距飞索抓人与【连刺 / 盾冲 / 蓄势 / 三步崩枪】全能冲阵战技。',
    arenaIndex: 0,
    arenaBanner: '见习草场',
  },
  {
    id: 'm_60_pull',
    trophies: 60,
    kind: 'tech',
    hero: 'hook',
    slot: 1,
    techId: 'hookPull',
    title: '远距钩矛',
    subtitle: '钩刺 · 一技【钩矛】强化',
    desc: '钩矛飞行路径达到最大射程 70% 命中非无敌敌方时，立即返还本次完整冷却的 20%（每次释放最多触发 1 次）。',
    arenaIndex: 0,
  },
  {
    id: 'm_120_ring',
    trophies: 120,
    kind: 'hero',
    hero: 'ring',
    title: '磁环',
    subtitle: '新骑士解锁 · 星角灵鹿',
    desc: '驾驭星角灵鹿的磁力控场骑士，拥有【辉环】电磁光环、【斥波】推射、【壁行】沿墙加速、【囚环】困阵与【沉磁井】旋涡聚敌。',
    arenaIndex: 0,
  },
  {
    id: 'm_150_stab',
    trophies: 150,
    kind: 'tech',
    hero: 'hook',
    slot: 2,
    techId: 'hookStab',
    title: '连刺流血',
    subtitle: '钩刺 · 二技【连刺】强化',
    desc: '同一次三连刺全部有效命中敌方时，第 3 刺对目标附加 3 秒流血（每秒 6 点伤害，共 18 点伤害，再次触发刷新持续时间）。',
    arenaIndex: 1,
    arenaBanner: '橡木校场',
  },
  {
    id: 'm_210_ring_glow',
    trophies: 210,
    kind: 'tech',
    hero: 'ring',
    slot: 1,
    techId: 'ringGlow',
    title: '超导辉环',
    subtitle: '磁环 · 一技【辉环】强化',
    desc: '展开辉环瞬间的电磁脉冲爆发伤害提升 +8 点，且随身辉环磁场持续时间延长 +1.2 秒。',
    arenaIndex: 1,
  },
  {
    id: 'm_260_nail',
    trophies: 260,
    kind: 'hero',
    hero: 'nail',
    title: '钉壳',
    subtitle: '新骑士解锁 · 重甲战猪',
    desc: '跨乘重甲战猪的破阵铁卫，擅长【甲垒】高额减伤、【刺盾】刚体反伤、【钉锚】锁敌牵制与【碎甲崩山】重装碾压。',
    arenaIndex: 1,
  },
  {
    id: 'm_300_shove',
    trophies: 300,
    kind: 'tech',
    hero: 'hook',
    slot: 3,
    techId: 'hookShove',
    title: '盾冲护盾',
    subtitle: '钩刺 · 三技【盾冲】强化',
    desc: '盾冲实际撞中非无敌敌方后立即获得 20 点护盾，持续 2 秒（每次盾冲最多触发 1 次，再次触发刷新护盾值与时长）。',
    arenaIndex: 1,
  },
  {
    id: 'm_350_nail_armor',
    trophies: 350,
    kind: 'tech',
    hero: 'nail',
    slot: 1,
    techId: 'nailArmor',
    title: '重锻甲垒',
    subtitle: '钉壳 · 一技【甲垒】强化',
    desc: '披挂甲垒瞬间立即修缮回复 14 点生命值，且重甲高额减伤持续时间延长 +1.0 秒。',
    arenaIndex: 2,
    arenaBanner: '白银比武场',
  },
  {
    id: 'm_400_chain',
    trophies: 400,
    kind: 'hero',
    hero: 'chain',
    title: '链生',
    subtitle: '新骑士解锁 · 白金狮鹫',
    desc: '乘白金狮鹫巡弋战场的圣链统帅，可立【圣标】庇护友军、【盾脉】虹吸护航、【援勾】救友拉敌并施展【均血结界】逆转战局。',
    arenaIndex: 2,
  },
  {
    id: 'm_450_brake',
    trophies: 450,
    kind: 'tech',
    hero: 'hook',
    slot: 4,
    techId: 'hookBrake',
    title: '蓄势携友',
    subtitle: '钩刺 · 四技【蓄势】强化',
    desc: '有效蓄势弹出时沿途接触存活友军即可并骑携带冲锋（跟随本次 0.25 秒主动撞窗口协同破阵，可携带多名友军）。',
    arenaIndex: 2,
  },
  {
    id: 'm_500_chain_shield',
    trophies: 500,
    kind: 'tech',
    hero: 'chain',
    slot: 2,
    techId: 'chainShield',
    title: '圣律盾脉',
    subtitle: '链生 · 二技【盾脉】强化',
    desc: '盾脉粘附敌骑汲取与空域圣盾急行持续时间均延长 +0.8 秒，粘附期间每秒生命回复额外提升 +4 点。',
    arenaIndex: 2,
  },
  {
    id: 'm_550_arc',
    trophies: 550,
    kind: 'hero',
    hero: 'arc',
    title: '闪弧',
    subtitle: '新骑士解锁 · 暗夜猎豹',
    desc: '驱暗夜猎豹疾袭的雷刃刺客，精通【侧闪】瞬移绕背、【回印】雷印引爆、【虚影】无敌潜行、【掠刃】重置枪尖与【千雷穿影】连斩。',
    arenaIndex: 2,
  },
  {
    id: 'm_600_title',
    trophies: 600,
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
    kind: 'tech',
    hero: 'arc',
    slot: 1,
    techId: 'arcStep',
    title: '惊雷侧闪',
    subtitle: '闪弧 · 一技【侧闪】强化',
    desc: '侧闪锁定敌骑瞬移绕背时额外追加 +10 点惊雷背刺伤害，并将落地主动撞重击窗口延长 +0.25 秒。',
    arenaIndex: 3,
  },
  {
    id: 'm_760_well',
    trophies: 760,
    kind: 'hero',
    hero: 'well',
    title: '井绳',
    subtitle: '新骑士解锁 · 高地盘羊',
    desc: '驭高地盘羊设伏封路的索桩猎手，可砸下【索桩】架设【回索】绊马线、【换桩】奇袭易位、【索爆】双心共振并以【天罗绞杀】封锁全场。',
    arenaIndex: 3,
  },
  {
    id: 'm_840_well_blast',
    trophies: 840,
    kind: 'tech',
    hero: 'well',
    slot: 1,
    techId: 'wellBlast',
    title: '双震索爆',
    subtitle: '井绳 · 一技【索爆】强化',
    desc: '索爆每轮火麻绳震脉冲基础伤害提升 +4 点（4 轮共 +16 点，有索桩双心交叠时同步享受 +50% 共振增幅）。',
    arenaIndex: 3,
  },
  {
    id: 'm_900_mirror',
    trophies: 900,
    kind: 'hero',
    hero: 'mirror',
    title: '镜卫',
    subtitle: '新骑士解锁 · 水晶独角兽',
    desc: '跨水晶独角兽的圣堂棱镜骑士，以【折光】吸收伤害积攒账本、激发【反照】高额光束、架设【镜壁】折射敌骑并轰出【圣镜棱光】。',
    arenaIndex: 4,
    arenaBanner: '皇家锦标赛',
  },
  {
    id: 'm_960_quake',
    trophies: 960,
    kind: 'hero',
    hero: 'quake',
    title: '震锤',
    subtitle: '新骑士解锁 · 玄甲战犀',
    desc: '跨玄甲战犀的重锤破城统帅，借马速挥出【摆锤】重击、【裂地】一锤震碎敌障迸发余震、【踏岳】腾空越障跳劈，并以【怒铠】贯甲破盾、【陨星贯阵】顶敌碎墙。',
    arenaIndex: 4,
  },
  {
    id: 'm_1020_mirror_reflect',
    trophies: 1020,
    kind: 'tech',
    hero: 'mirror',
    slot: 2,
    techId: 'mirrorReflect',
    title: '棱镜反照',
    subtitle: '镜卫 · 二技【反照】强化',
    desc: '反照圣镜光束的基础保底伤害提升 +10 点（0 账本亦可轰出 34 点），且满账本单发伤害上限提升 +12 点至 90 点。',
    arenaIndex: 4,
  },
  {
    id: 'm_1080_quake_leap',
    trophies: 1080,
    kind: 'tech',
    hero: 'quake',
    slot: 3,
    techId: 'quakeLeap',
    title: '裂岳踏破',
    subtitle: '震锤 · 三技【踏岳】强化',
    desc: '踏岳腾空越过障碍物或落地命中敌骑时立即返还本次冷却的 25%，且落地重踏范围扩大 +0.4 格、伤害提升 +8 点。',
    arenaIndex: 4,
  },
  {
    id: 'm_1140_gale',
    trophies: 1140,
    kind: 'hero',
    hero: 'gale',
    title: '风镰',
    subtitle: '新骑士解锁 · 苍岚羽驹',
    desc: '驭苍岚羽驹驰骋的疾风游骑，投出【旋镰】随走位去回双斩并接刀刷冷却，铺设【风轨】破限加速高敏转弯，借【燕返】切刀环斩并以【龙卷】与【暴风骑阵】席卷战场。',
    arenaIndex: 4,
  },
  {
    id: 'm_1200_gale_blade',
    trophies: 1200,
    kind: 'tech',
    hero: 'gale',
    slot: 1,
    techId: 'galeBlade',
    title: '疾风接刃',
    subtitle: '风镰 · 一技【旋镰】强化',
    desc: '旋镰回程割裂伤害提升 +8 点，且骑马接住飞回的风镰时额外立即重置枪尖普攻冷却并延长疾风步 +0.8 秒。',
    arenaIndex: 4,
  },
  {
    id: 'm_1250_legend',
    trophies: 1250,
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

export function milestoneForHero(hero: HeroId): TrophyMilestone | undefined {
  return TROPHY_MILESTONES.find((item) => item.kind === 'hero' && item.hero === hero);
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
  const floorProtected = input.outcome === 'loss' && rawAfter < floor;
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

  if (opts.mode && isBounty8Mode(opts.mode)) {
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

/** 按荣耀大道解锁顺序列出全部七位骑士（钩刺初始解锁 -> 磁环 -> 钉壳 -> 链生 -> 闪弧 -> 井绳 -> 镜卫）。 */
export function allHeroesRankOrder(): readonly HeroId[] {
  const ordered: HeroId[] = [];
  for (const m of TROPHY_MILESTONES) {
    if (m.kind === 'hero' && m.hero && !ordered.includes(m.hero)) {
      ordered.push(m.hero);
    }
  }
  for (const h of HERO_IDS) {
    if (!ordered.includes(h)) {
      ordered.push(h);
    }
  }
  return ordered;
}
