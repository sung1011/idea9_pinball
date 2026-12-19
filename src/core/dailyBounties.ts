import { isHeroId, type HeroId } from '../heroes/heroIds';
import type { MatchModeId } from './matchMode';
import type { PveGrade } from './pveTypes';

export type DailyBountyDifficulty = 'easy' | 'normal' | 'hard';

export const DAILY_BOUNTY_DIFFICULTY_POINTS: Readonly<Record<DailyBountyDifficulty, number>> = {
  easy: 20,
  normal: 25,
  hard: 35,
};

export const DAILY_BOUNTY_DIFFICULTY_LABEL: Readonly<Record<DailyBountyDifficulty, string>> = {
  easy: '简单',
  normal: '普通',
  hard: '困难',
};

export const DAILY_BOUNTY_MAX_POINTS = 100;
export const DAILY_BOUNTY_ACTIVE_COUNT = 6;
/** 每日 2 简单(×20) + 2 普通(×25) + 2 困难(×35) = 160 点总冗余进度 */
export const DAILY_BOUNTY_TOTAL_POOL_POINTS = 160;

export type DailyBountyId =
  | 'easy_pvp_play_2'
  | 'easy_pvp_win_1'
  | 'easy_damage_600'
  | 'easy_kills_3'
  | 'easy_crown_1'
  | 'norm_duel_brawl_2'
  | 'norm_tactical_or_pve_2'
  | 'norm_two_heroes'
  | 'norm_damage_1500'
  | 'norm_kills_6'
  | 'norm_crowns_2'
  | 'hard_wins_3'
  | 'hard_mvp_or_s'
  | 'hard_streak_or_flawless'
  | 'hard_crowns_3'
  | 'hard_onslaught';

export type DailyBountyStageId = 'stage_25' | 'stage_50' | 'stage_75' | 'stage_100';

export type DailyBountyStageSpec = {
  id: DailyBountyStageId;
  threshold: number;
  title: string;
  goldReward: number;
  /** 领取该阶段奖励时赠送的重铸火漆枚数（衔接皇家铁匠铺词条重铸与淬火升品） */
  waxReward: number;
  /** 领取该阶段奖励时赠送的金穗燕麦份数（衔接皇家马厩幼驹召唤） */
  oatReward: number;
  /** 领取该阶段奖励时赠送的星霜灵犀草株数（提高跨系杂交隐藏异变概率） */
  catalystReward: number;
  /** 领取该阶段奖励时削减段位宝箱倒计时的秒数（超出单箱剩余时自动顺延至下一待解锁宝箱） */
  chestSpeedupSec: number;
  doubleVoucher: number;
};

export const DAILY_BOUNTY_STAGES: readonly DailyBountyStageSpec[] = [
  {
    id: 'stage_25',
    threshold: 25,
    title: '初露锋芒',
    goldReward: 50,
    waxReward: 1,
    oatReward: 2,
    catalystReward: 0,
    chestSpeedupSec: 10 * 60,
    doubleVoucher: 0,
  },
  {
    id: 'stage_50',
    threshold: 50,
    title: '势如破竹',
    goldReward: 70,
    waxReward: 1,
    oatReward: 6,
    catalystReward: 0,
    chestSpeedupSec: 15 * 60,
    doubleVoucher: 0,
  },
  {
    id: 'stage_75',
    threshold: 75,
    title: '骁勇善战',
    goldReward: 90,
    waxReward: 1,
    oatReward: 4,
    catalystReward: 0,
    chestSpeedupSec: 20 * 60,
    doubleVoucher: 0,
  },
  {
    id: 'stage_100',
    threshold: 100,
    title: '王庭满勋',
    goldReward: 140,
    waxReward: 1,
    oatReward: 6,
    catalystReward: 1,
    chestSpeedupSec: 30 * 60,
    doubleVoucher: 1,
  },
] as const;

export const DAILY_BOUNTY_STAGE_IDS: readonly DailyBountyStageId[] = DAILY_BOUNTY_STAGES.map(
  (s) => s.id,
);

export function isDailyBountyStageId(v: unknown): v is DailyBountyStageId {
  return typeof v === 'string' && (DAILY_BOUNTY_STAGE_IDS as readonly string[]).includes(v);
}

export function dailyBountyStageById(id: DailyBountyStageId): DailyBountyStageSpec {
  return DAILY_BOUNTY_STAGES.find((s) => s.id === id) ?? DAILY_BOUNTY_STAGES[0];
}

export type DailyBountyTemplate = {
  id: DailyBountyId;
  difficulty: DailyBountyDifficulty;
  points: number;
  title: string;
  desc: string;
  target: number;
  requiresHeroCount?: number;
  requiresTacticalOrPve?: boolean;
};

export type DailyBountyEligibility = {
  unlockedHeroCount: number;
  pveUnlocked: boolean;
  unlockedTacticalModes: boolean;
};

export const DEFAULT_DAILY_BOUNTY_ELIGIBILITY: DailyBountyEligibility = {
  unlockedHeroCount: 1,
  pveUnlocked: false,
  unlockedTacticalModes: false,
};

export type DailyBountyProgress = {
  id: DailyBountyId;
  progress: number;
};

export type DailyBountyState = {
  dateKey: string;
  quests: readonly DailyBountyProgress[];
  claimedStages: readonly DailyBountyStageId[];
  usedHeroes: readonly HeroId[];
};

export type DailyBountyView = DailyBountyTemplate & {
  progress: number;
  completed: boolean;
};

export type DailyBountyStageView = DailyBountyStageSpec & {
  reached: boolean;
  claimed: boolean;
  claimable: boolean;
};

export type DailyBountyBoardView = {
  dateKey: string;
  /** 封顶 100 的当前阶段有效进度 */
  points: number;
  maxPoints: number;
  /** 不封顶的累计已完成任务总分（最高 160） */
  rawTotalPoints: number;
  /** 当日全部任务合计可提供总进度（160） */
  maxPossiblePoints: number;
  completedQuestCount: number;
  quests: DailyBountyView[];
  stages: DailyBountyStageView[];
  claimableStageCount: number;
};

export type ClaimDailyBountyStageResult = {
  ok: boolean;
  message: string;
  claimedStageIds: DailyBountyStageId[];
  goldGranted: number;
  goldAfter: number;
  waxGranted: number;
  oatsGranted?: number;
  catalystsGranted?: number;
  voucherGranted: number;
  speedupAppliedSec: number;
  spedUpChestSlots: number[];
  chestsBecameReady: number;
};

const EASY_POOL: readonly DailyBountyTemplate[] = [
  {
    id: 'easy_pvp_play_2',
    difficulty: 'easy',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.easy,
    title: '比武出征',
    desc: '完成 2 局任意 PvP 对战（不论胜负）',
    target: 2,
  },
  {
    id: 'easy_pvp_win_1',
    difficulty: 'easy',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.easy,
    title: '旗开得胜',
    desc: '赢得 1 局任意 PvP 对战胜利',
    target: 1,
  },
  {
    id: 'easy_damage_600',
    difficulty: 'easy',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.easy,
    title: '初试锋芒',
    desc: '对战累计造成 600 点伤害，或通关 1 章战役',
    target: 600,
  },
  {
    id: 'easy_kills_3',
    difficulty: 'easy',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.easy,
    title: '破敌立威',
    desc: '对战累计完成 3 次击破，或通关 1 章战役',
    target: 3,
  },
  {
    id: 'easy_crown_1',
    difficulty: 'easy',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.easy,
    title: '首冠入囊',
    desc: '夺得 1 枚皇冠（PvP 获胜或战役通关均可）',
    target: 1,
  },
];

const NORMAL_POOL: readonly DailyBountyTemplate[] = [
  {
    id: 'norm_duel_brawl_2',
    difficulty: 'normal',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.normal,
    title: '死斗擂台',
    desc: '完成 2 局「破阵擂台 / 八杀 / 三骑车轮擂」',
    target: 2,
  },
  {
    id: 'norm_tactical_or_pve_2',
    difficulty: 'normal',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.normal,
    title: '王庭战术',
    desc: '完成 2 局马球/圣坛/四军/八骑，或通关 1 章战役',
    target: 2,
    requiresTacticalOrPve: true,
  },
  {
    id: 'norm_two_heroes',
    difficulty: 'normal',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.normal,
    title: '双骑轮战',
    desc: '本日使用 2 位不同出战骑士完成对战',
    target: 2,
    requiresHeroCount: 2,
  },
  {
    id: 'norm_damage_1500',
    difficulty: 'normal',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.normal,
    title: '重枪破阵',
    desc: '对战累计造成 1500 点伤害，或通关 1 章战役',
    target: 1500,
  },
  {
    id: 'norm_kills_6',
    difficulty: 'normal',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.normal,
    title: '连斩强敌',
    desc: '对战累计完成 6 次击破，或通关 1 章战役',
    target: 6,
  },
  {
    id: 'norm_crowns_2',
    difficulty: 'normal',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.normal,
    title: '梅开二度',
    desc: '累计夺得 2 枚皇冠（PvP 获胜或战役通关均可）',
    target: 2,
  },
];

const HARD_POOL: readonly DailyBountyTemplate[] = [
  {
    id: 'hard_wins_3',
    difficulty: 'hard',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.hard,
    title: '百战百胜',
    desc: '赢得 3 局 PvP 对战，或通关 2 章英雄战役',
    target: 3,
  },
  {
    id: 'hard_mvp_or_s',
    difficulty: 'hard',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.hard,
    title: '全场焦点',
    desc: '对战斩获 1 次全场 MVP，或 S 级通关 1 章战役',
    target: 1,
  },
  {
    id: 'hard_streak_or_flawless',
    difficulty: 'hard',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.hard,
    title: '势如破竹',
    desc: '达成 2 连胜，或零阵亡完胜 1 局对战',
    target: 1,
  },
  {
    id: 'hard_crowns_3',
    difficulty: 'hard',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.hard,
    title: '皇冠猎手',
    desc: '累计夺得 3 枚皇冠（PvP 获胜或战役通关均可）',
    target: 3,
  },
  {
    id: 'hard_onslaught',
    difficulty: 'hard',
    points: DAILY_BOUNTY_DIFFICULTY_POINTS.hard,
    title: '横扫千军',
    desc: '对战累计造成 2600 伤害（每次击破额外折算 260）',
    target: 2600,
  },
];

export const ALL_DAILY_BOUNTY_TEMPLATES: Readonly<Record<DailyBountyId, DailyBountyTemplate>> = {
  easy_pvp_play_2: EASY_POOL[0],
  easy_pvp_win_1: EASY_POOL[1],
  easy_damage_600: EASY_POOL[2],
  easy_kills_3: EASY_POOL[3],
  easy_crown_1: EASY_POOL[4],
  norm_duel_brawl_2: NORMAL_POOL[0],
  norm_tactical_or_pve_2: NORMAL_POOL[1],
  norm_two_heroes: NORMAL_POOL[2],
  norm_damage_1500: NORMAL_POOL[3],
  norm_kills_6: NORMAL_POOL[4],
  norm_crowns_2: NORMAL_POOL[5],
  hard_wins_3: HARD_POOL[0],
  hard_mvp_or_s: HARD_POOL[1],
  hard_streak_or_flawless: HARD_POOL[2],
  hard_crowns_3: HARD_POOL[3],
  hard_onslaught: HARD_POOL[4],
};

export function isDailyBountyId(v: unknown): v is DailyBountyId {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(ALL_DAILY_BOUNTY_TEMPLATES, v);
}

/** 按本地时区生成每日刷新键 `YYYY-MM-DD`。 */
export function formatDailyDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function dateSeed(dateKey: string, salt = ''): number {
  let h = 2166136261;
  const text = salt ? `${dateKey}:${salt}` : dateKey;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function isTemplateEligible(
  tpl: DailyBountyTemplate,
  elig: DailyBountyEligibility,
): boolean {
  if (tpl.requiresHeroCount && elig.unlockedHeroCount < tpl.requiresHeroCount) {
    return false;
  }
  if (tpl.requiresTacticalOrPve && !elig.pveUnlocked && !elig.unlockedTacticalModes) {
    return false;
  }
  return true;
}

function pickTwoDistinct(
  pool: readonly DailyBountyTemplate[],
  seed: number,
): [DailyBountyTemplate, DailyBountyTemplate] {
  if (pool.length <= 1) {
    const only = pool[0]!;
    return [only, only];
  }
  const idxA = seed % pool.length;
  const step = 1 + (Math.floor(seed / pool.length) % (pool.length - 1));
  const idxB = (idxA + step) % pool.length;
  return [pool[idxA]!, pool[idxB]!];
}

/**
 * 根据日期键与玩家当前已解锁池，确定性抽取当日 6 项悬赏：
 * 2 简单（×20） + 2 普通（×25） + 2 困难（×35） = 共 160 点总冗余进度。
 */
export function dailyBountyTemplatesForDate(
  dateKey: string,
  eligibility: DailyBountyEligibility = DEFAULT_DAILY_BOUNTY_ELIGIBILITY,
): readonly DailyBountyTemplate[] {
  const easyCandidates = EASY_POOL.filter((t) => isTemplateEligible(t, eligibility));
  const normalCandidates = NORMAL_POOL.filter((t) => isTemplateEligible(t, eligibility));
  const hardCandidates = HARD_POOL.filter((t) => isTemplateEligible(t, eligibility));

  const [e1, e2] = pickTwoDistinct(
    easyCandidates.length >= 2 ? easyCandidates : EASY_POOL,
    dateSeed(dateKey, 'easy'),
  );
  const [n1, n2] = pickTwoDistinct(
    normalCandidates.length >= 2 ? normalCandidates : NORMAL_POOL,
    dateSeed(dateKey, 'normal'),
  );
  const [h1, h2] = pickTwoDistinct(
    hardCandidates.length >= 2 ? hardCandidates : HARD_POOL,
    dateSeed(dateKey, 'hard'),
  );
  return [e1, e2, n1, n2, h1, h2];
}

export function createFreshDailyBountyState(
  dateKey: string,
  eligibility: DailyBountyEligibility = DEFAULT_DAILY_BOUNTY_ELIGIBILITY,
): DailyBountyState {
  const templates = dailyBountyTemplatesForDate(dateKey, eligibility);
  return {
    dateKey,
    quests: templates.map((t) => ({
      id: t.id,
      progress: 0,
    })),
    claimedStages: [],
    usedHeroes: [],
  };
}

export function ensureDailyBountyState(
  cur: DailyBountyState | null | undefined,
  nowMs = Date.now(),
  eligibility: DailyBountyEligibility = DEFAULT_DAILY_BOUNTY_ELIGIBILITY,
): DailyBountyState {
  const today = formatDailyDateKey(nowMs);
  if (!cur || cur.dateKey !== today || cur.quests.length !== DAILY_BOUNTY_ACTIVE_COUNT) {
    return createFreshDailyBountyState(today, eligibility);
  }
  const seenIds = new Set<DailyBountyId>();
  const normalized: DailyBountyProgress[] = [];
  for (const q of cur.quests) {
    if (!isDailyBountyId(q.id) || seenIds.has(q.id)) {
      return createFreshDailyBountyState(today, eligibility);
    }
    seenIds.add(q.id);
    const tpl = ALL_DAILY_BOUNTY_TEMPLATES[q.id];
    normalized.push({
      id: q.id,
      progress: Math.max(0, Math.min(tpl.target, Math.floor(q.progress))),
    });
  }
  const claimedSet = new Set<DailyBountyStageId>();
  if (Array.isArray(cur.claimedStages)) {
    for (const s of cur.claimedStages) {
      if (isDailyBountyStageId(s)) {
        claimedSet.add(s);
      }
    }
  }
  const heroSet = new Set<HeroId>();
  if (Array.isArray(cur.usedHeroes)) {
    for (const h of cur.usedHeroes) {
      if (isHeroId(h)) {
        heroSet.add(h);
      }
    }
  }
  return {
    dateKey: today,
    quests: normalized,
    claimedStages: DAILY_BOUNTY_STAGE_IDS.filter((id) => claimedSet.has(id)),
    usedHeroes: [...heroSet],
  };
}

/** 从对局战绩文案（如 `6:3`、`第1名 (12分)`、`72%:40%`）提取玩家本局贡献分值，用于未传入实战数据时的兜底估算。 */
export function parsePlayerMatchFeatPoints(
  mode: MatchModeId,
  scoreText: string,
  outcome: 'win' | 'loss' | 'draw',
): number {
  const colonMatch = scoreText.match(/^(\d+)\s*:\s*\d+/);
  if (colonMatch) {
    const left = Number(colonMatch[1] ?? 0);
    if (Number.isFinite(left) && left > 0) {
      return Math.min(10, left);
    }
  }
  const parenMatch = scoreText.match(/\((\d+)分\)/);
  if (parenMatch) {
    const pts = Number(parenMatch[1] ?? 0);
    if (Number.isFinite(pts) && pts > 0) {
      return Math.min(10, Math.max(1, Math.round(pts / 3)));
    }
  }
  if (mode === 'controlPoint') {
    return outcome === 'win' ? 4 : 2;
  }
  return outcome === 'win' ? 3 : 1;
}

export function computeDailyBountyPoints(state: DailyBountyState): {
  rawTotalPoints: number;
  points: number;
  maxPossiblePoints: number;
  completedQuestCount: number;
} {
  let rawTotalPoints = 0;
  let maxPossiblePoints = 0;
  let completedQuestCount = 0;
  for (const q of state.quests) {
    const tpl = ALL_DAILY_BOUNTY_TEMPLATES[q.id];
    if (!tpl) {
      continue;
    }
    maxPossiblePoints += tpl.points;
    if (q.progress >= tpl.target) {
      rawTotalPoints += tpl.points;
      completedQuestCount += 1;
    }
  }
  return {
    rawTotalPoints,
    points: Math.min(DAILY_BOUNTY_MAX_POINTS, rawTotalPoints),
    maxPossiblePoints,
    completedQuestCount,
  };
}

export function buildDailyBountyBoardView(state: DailyBountyState): DailyBountyBoardView {
  const quests: DailyBountyView[] = state.quests.map((q) => {
    const tpl = ALL_DAILY_BOUNTY_TEMPLATES[q.id];
    const progress = Math.max(0, Math.min(tpl.target, q.progress));
    return {
      ...tpl,
      progress,
      completed: progress >= tpl.target,
    };
  });
  const totals = computeDailyBountyPoints(state);
  const stages: DailyBountyStageView[] = DAILY_BOUNTY_STAGES.map((spec) => {
    const reached = totals.points >= spec.threshold;
    const claimed = state.claimedStages.includes(spec.id);
    return {
      ...spec,
      reached,
      claimed,
      claimable: reached && !claimed,
    };
  });
  return {
    dateKey: state.dateKey,
    points: totals.points,
    maxPoints: DAILY_BOUNTY_MAX_POINTS,
    rawTotalPoints: totals.rawTotalPoints,
    maxPossiblePoints: totals.maxPossiblePoints,
    completedQuestCount: totals.completedQuestCount,
    quests,
    stages,
    claimableStageCount: stages.filter((s) => s.claimable).length,
  };
}

export function buildDailyBountyViews(state: DailyBountyState): DailyBountyView[] {
  return buildDailyBountyBoardView(state).quests;
}

export function advanceDailyBountiesOnPvp(
  state: DailyBountyState,
  opts: {
    mode: MatchModeId;
    hero: HeroId;
    outcome: 'win' | 'loss' | 'draw';
    crownEarned: number;
    scoreText: string;
    kills?: number;
    damage?: number;
    deaths?: number;
    isMvp?: boolean;
    winStreakAfter?: number;
    nowMs?: number;
    eligibility?: DailyBountyEligibility;
  },
): { next: DailyBountyState; newlyCompleted: number; pointsGained: number; newlyReachedStages: number } {
  const base = ensureDailyBountyState(state, opts.nowMs, opts.eligibility);
  const prevTotals = computeDailyBountyPoints(base);
  const prevBoard = buildDailyBountyBoardView(base);

  const featPts = parsePlayerMatchFeatPoints(opts.mode, opts.scoreText, opts.outcome);
  const resolvedKills =
    typeof opts.kills === 'number' && Number.isFinite(opts.kills) && opts.kills >= 0
      ? Math.floor(opts.kills)
      : featPts;
  const resolvedDamage =
    typeof opts.damage === 'number' && Number.isFinite(opts.damage) && opts.damage >= 0
      ? Math.round(opts.damage)
      : Math.max(180, resolvedKills * 220 + (opts.outcome === 'win' ? 180 : 80));
  const resolvedMvp =
    typeof opts.isMvp === 'boolean' ? opts.isMvp : opts.outcome === 'win' && resolvedKills >= 4;
  const flawlessWin =
    opts.outcome === 'win' && typeof opts.deaths === 'number' && opts.deaths === 0;
  const streakReached = (opts.winStreakAfter ?? 0) >= 2;

  const nextUsedHeroes = base.usedHeroes.includes(opts.hero)
    ? base.usedHeroes
    : [...base.usedHeroes, opts.hero];

  let newlyCompleted = 0;
  const nextQuests = base.quests.map((q) => {
    const tpl = ALL_DAILY_BOUNTY_TEMPLATES[q.id];
    if (!tpl || q.progress >= tpl.target) {
      return q;
    }
    if (q.id === 'norm_two_heroes') {
      const nextProg = Math.min(tpl.target, nextUsedHeroes.length);
      if (q.progress < tpl.target && nextProg >= tpl.target) {
        newlyCompleted += 1;
      }
      return { ...q, progress: nextProg };
    }
    let add = 0;
    switch (q.id) {
      case 'easy_pvp_play_2':
        add = 1;
        break;
      case 'easy_pvp_win_1':
      case 'hard_wins_3':
        add = opts.outcome === 'win' ? 1 : 0;
        break;
      case 'easy_damage_600':
      case 'norm_damage_1500':
        add = resolvedDamage;
        break;
      case 'easy_kills_3':
      case 'norm_kills_6':
        add = resolvedKills;
        break;
      case 'easy_crown_1':
      case 'norm_crowns_2':
      case 'hard_crowns_3':
        add = Math.max(0, opts.crownEarned);
        break;
      case 'norm_duel_brawl_2':
        add =
          opts.mode === 'arenaBrawl' || opts.mode === 'eightKill' || opts.mode === 'kofDuel'
            ? 1
            : 0;
        break;
      case 'norm_tactical_or_pve_2':
        add =
          opts.mode === 'royalPolo' ||
          opts.mode === 'controlPoint' ||
          opts.mode === 'fourTeams' ||
          opts.mode === 'bounty8'
            ? 1
            : 0;
        break;
      case 'hard_mvp_or_s':
        add = resolvedMvp ? 1 : 0;
        break;
      case 'hard_streak_or_flawless':
        add = streakReached || flawlessWin ? 1 : 0;
        break;
      case 'hard_onslaught':
        add = Math.max(resolvedDamage, resolvedKills * 260);
        break;
    }
    if (add <= 0) {
      return q;
    }
    const nextProg = Math.min(tpl.target, q.progress + add);
    if (q.progress < tpl.target && nextProg >= tpl.target) {
      newlyCompleted += 1;
    }
    return { ...q, progress: nextProg };
  });

  const nextState: DailyBountyState = {
    dateKey: base.dateKey,
    quests: nextQuests,
    claimedStages: base.claimedStages,
    usedHeroes: nextUsedHeroes,
  };
  const nextTotals = computeDailyBountyPoints(nextState);
  const nextBoard = buildDailyBountyBoardView(nextState);
  return {
    next: nextState,
    newlyCompleted,
    pointsGained: Math.max(0, nextTotals.points - prevTotals.points),
    newlyReachedStages: Math.max(0, nextBoard.claimableStageCount - prevBoard.claimableStageCount),
  };
}

export function advanceDailyBountiesOnPve(
  state: DailyBountyState,
  opts: {
    cleared: boolean;
    grade?: PveGrade;
    hero?: HeroId;
    kills?: number;
    damage?: number;
    nowMs?: number;
    eligibility?: DailyBountyEligibility;
  },
): { next: DailyBountyState; newlyCompleted: number; pointsGained: number; newlyReachedStages: number } {
  const base = ensureDailyBountyState(state, opts.nowMs, opts.eligibility);
  if (!opts.cleared) {
    return { next: base, newlyCompleted: 0, pointsGained: 0, newlyReachedStages: 0 };
  }
  const prevTotals = computeDailyBountyPoints(base);
  const prevBoard = buildDailyBountyBoardView(base);

  const nextUsedHeroes =
    opts.hero && !base.usedHeroes.includes(opts.hero)
      ? [...base.usedHeroes, opts.hero]
      : base.usedHeroes;

  let newlyCompleted = 0;
  const nextQuests = base.quests.map((q) => {
    const tpl = ALL_DAILY_BOUNTY_TEMPLATES[q.id];
    if (!tpl || q.progress >= tpl.target) {
      return q;
    }
    if (q.id === 'norm_two_heroes') {
      const nextProg = Math.min(tpl.target, nextUsedHeroes.length);
      if (q.progress < tpl.target && nextProg >= tpl.target) {
        newlyCompleted += 1;
      }
      return { ...q, progress: nextProg };
    }
    let add = 0;
    switch (q.id) {
      case 'easy_damage_600':
        add = 600;
        break;
      case 'easy_kills_3':
        add = 3;
        break;
      case 'easy_crown_1':
      case 'norm_crowns_2':
      case 'hard_crowns_3':
        add = 1;
        break;
      case 'norm_tactical_or_pve_2':
        add = 2;
        break;
      case 'norm_damage_1500':
        add = 1500;
        break;
      case 'norm_kills_6':
        add = 6;
        break;
      case 'hard_wins_3':
        add = 2;
        break;
      case 'hard_mvp_or_s':
        add = opts.grade === 'S' ? 1 : 0;
        break;
      case 'hard_onslaught':
        add = Math.max(opts.damage ?? 0, (opts.kills ?? 0) * 260, 1300);
        break;
      default:
        add = 0;
        break;
    }
    if (add <= 0) {
      return q;
    }
    const nextProg = Math.min(tpl.target, q.progress + add);
    if (q.progress < tpl.target && nextProg >= tpl.target) {
      newlyCompleted += 1;
    }
    return { ...q, progress: nextProg };
  });

  const nextState: DailyBountyState = {
    dateKey: base.dateKey,
    quests: nextQuests,
    claimedStages: base.claimedStages,
    usedHeroes: nextUsedHeroes,
  };
  const nextTotals = computeDailyBountyPoints(nextState);
  const nextBoard = buildDailyBountyBoardView(nextState);
  return {
    next: nextState,
    newlyCompleted,
    pointsGained: Math.max(0, nextTotals.points - prevTotals.points),
    newlyReachedStages: Math.max(0, nextBoard.claimableStageCount - prevBoard.claimableStageCount),
  };
}
