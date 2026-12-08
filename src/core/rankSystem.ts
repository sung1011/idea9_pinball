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
  techId?: HookTechId;
  knightTitle?: string;
  title: string;
  subtitle: string;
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
    subtitle: '初始出战骑士',
    arenaIndex: 0,
    arenaBanner: '见习草场',
  },
  {
    id: 'm_60_pull',
    trophies: 60,
    kind: 'tech',
    hero: 'hook',
    techId: 'hookPull',
    title: '远距钩矛',
    subtitle: '钩刺一技训练强化',
    arenaIndex: 0,
  },
  {
    id: 'm_120_ring',
    trophies: 120,
    kind: 'hero',
    hero: 'ring',
    title: '磁环',
    subtitle: '星角灵鹿 · 控场术士',
    arenaIndex: 0,
  },
  {
    id: 'm_150_stab',
    trophies: 150,
    kind: 'tech',
    hero: 'hook',
    techId: 'hookStab',
    title: '连刺流血',
    subtitle: '钩刺二技训练强化',
    arenaIndex: 1,
    arenaBanner: '橡木校场',
  },
  {
    id: 'm_240_chain',
    trophies: 240,
    kind: 'hero',
    hero: 'chain',
    title: '链生',
    subtitle: '白金狮鹫 · 圣链辅助',
    arenaIndex: 1,
  },
  {
    id: 'm_300_shove',
    trophies: 300,
    kind: 'tech',
    hero: 'hook',
    techId: 'hookShove',
    title: '盾冲护盾',
    subtitle: '钩刺三技训练强化',
    arenaIndex: 1,
  },
  {
    id: 'm_350_nail',
    trophies: 350,
    kind: 'hero',
    hero: 'nail',
    title: '钉壳',
    subtitle: '重甲野猪 · 破甲铁卫',
    arenaIndex: 2,
    arenaBanner: '白银比武场',
  },
  {
    id: 'm_450_brake',
    trophies: 450,
    kind: 'tech',
    hero: 'hook',
    techId: 'hookBrake',
    title: '蓄势携友',
    subtitle: '钩刺四技训练强化',
    arenaIndex: 2,
  },
  {
    id: 'm_550_arc',
    trophies: 550,
    kind: 'hero',
    hero: 'arc',
    title: '闪弧',
    subtitle: '暗夜猎豹 · 雷刃刺客',
    arenaIndex: 2,
  },
  {
    id: 'm_600_title',
    trophies: 600,
    kind: 'title',
    knightTitle: '赤金骑士',
    title: '赤金骑士',
    subtitle: '专属战书荣誉称号',
    arenaIndex: 3,
    arenaBanner: '赤金校阅场',
  },
  {
    id: 'm_750_well',
    trophies: 750,
    kind: 'hero',
    hero: 'well',
    title: '井绳',
    subtitle: '高地战羊 · 索桩猎手',
    arenaIndex: 3,
  },
  {
    id: 'm_900_mirror',
    trophies: 900,
    kind: 'hero',
    hero: 'mirror',
    title: '镜卫',
    subtitle: '水晶独角兽 · 圣镜骑士',
    arenaIndex: 4,
    arenaBanner: '皇家锦标赛',
  },
  {
    id: 'm_1250_legend',
    trophies: 1250,
    kind: 'title',
    knightTitle: '传奇王座',
    title: '传奇王座',
    subtitle: '至高段位荣誉冠冕',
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
    return `解锁英雄「${heroZh(m.hero)}」`;
  }
  if (m.kind === 'tech') {
    return `解锁训练「${m.title}」`;
  }
  return `获得称号「${m.knightTitle ?? m.title}」`;
}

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
