import type { MatchModeId } from './matchMode';

export type DailyBountyId =
  | 'pvp_play_2'
  | 'pvp_win_1'
  | 'brawl_or_kof_1'
  | 'objective_or_pve_1'
  | 'crowns_2'
  | 'combat_feats_4';

export type DailyBountyTemplate = {
  id: DailyBountyId;
  slot: 0 | 1 | 2;
  title: string;
  desc: string;
  target: number;
  goldReward: number;
  /** 领取悬赏时直接削减当前/待解锁段位宝箱的秒数 */
  chestSpeedupSec: number;
};

export type DailyBountyProgress = {
  id: DailyBountyId;
  progress: number;
  claimed: boolean;
};

export type DailyBountyState = {
  dateKey: string;
  quests: readonly DailyBountyProgress[];
};

export type DailyBountyView = DailyBountyTemplate & {
  progress: number;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
};

export type ClaimDailyBountyResult = {
  ok: boolean;
  message: string;
  goldGranted: number;
  goldAfter: number;
  speedupAppliedSec: number;
  spedUpChestSlot: number | null;
  chestBecameReady: boolean;
};

const TIER_0_POOL: readonly DailyBountyTemplate[] = [
  {
    id: 'pvp_play_2',
    slot: 0,
    title: '比武出征',
    desc: '完成 2 局任意 PvP 对战（不论胜负）',
    target: 2,
    goldReward: 50,
    chestSpeedupSec: 10 * 60,
  },
  {
    id: 'pvp_win_1',
    slot: 0,
    title: '旗开得胜',
    desc: '赢得 1 局任意 PvP 对战胜利',
    target: 1,
    goldReward: 55,
    chestSpeedupSec: 10 * 60,
  },
];

const TIER_1_POOL: readonly DailyBountyTemplate[] = [
  {
    id: 'brawl_or_kof_1',
    slot: 1,
    title: '擂台争锋',
    desc: '完成 1 局「破阵擂台」或「三骑车轮擂」',
    target: 1,
    goldReward: 60,
    chestSpeedupSec: 10 * 60,
  },
  {
    id: 'objective_or_pve_1',
    slot: 1,
    title: '王庭试炼',
    desc: '完成 1 局马球/圣坛/大地图对战，或通关 1 章英雄战役',
    target: 1,
    goldReward: 60,
    chestSpeedupSec: 12 * 60,
  },
];

const TIER_2_POOL: readonly DailyBountyTemplate[] = [
  {
    id: 'crowns_2',
    slot: 2,
    title: '皇冠猎取',
    desc: '累计夺得 2 枚皇冠（PvP 获胜或战役通关均可）',
    target: 2,
    goldReward: 75,
    chestSpeedupSec: 15 * 60,
  },
  {
    id: 'combat_feats_4',
    slot: 2,
    title: '锋芒毕露',
    desc: '在对战中累计斩获 4 分（击破/进球/积分）或通关 1 章战役',
    target: 4,
    goldReward: 70,
    chestSpeedupSec: 15 * 60,
  },
];

export const ALL_DAILY_BOUNTY_TEMPLATES: Readonly<Record<DailyBountyId, DailyBountyTemplate>> = {
  pvp_play_2: TIER_0_POOL[0],
  pvp_win_1: TIER_0_POOL[1],
  brawl_or_kof_1: TIER_1_POOL[0],
  objective_or_pve_1: TIER_1_POOL[1],
  crowns_2: TIER_2_POOL[0],
  combat_feats_4: TIER_2_POOL[1],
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

function dateSeed(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** 根据日期键确定性抽取当日 3 项不重样骑士悬赏。 */
export function dailyBountyTemplatesForDate(
  dateKey: string,
): readonly [DailyBountyTemplate, DailyBountyTemplate, DailyBountyTemplate] {
  const seed = dateSeed(dateKey);
  const q0 = TIER_0_POOL[seed % TIER_0_POOL.length];
  const q1 = TIER_1_POOL[Math.floor(seed / 3) % TIER_1_POOL.length];
  const q2 = TIER_2_POOL[Math.floor(seed / 7) % TIER_2_POOL.length];
  return [q0, q1, q2];
}

export function createFreshDailyBountyState(dateKey: string): DailyBountyState {
  const templates = dailyBountyTemplatesForDate(dateKey);
  return {
    dateKey,
    quests: templates.map((t) => ({
      id: t.id,
      progress: 0,
      claimed: false,
    })),
  };
}

export function ensureDailyBountyState(
  cur: DailyBountyState | null | undefined,
  nowMs = Date.now(),
): DailyBountyState {
  const today = formatDailyDateKey(nowMs);
  const expected = dailyBountyTemplatesForDate(today);
  if (!cur || cur.dateKey !== today || cur.quests.length !== 3) {
    return createFreshDailyBountyState(today);
  }
  const normalized: DailyBountyProgress[] = expected.map((tpl) => {
    const existing = cur.quests.find((q) => q.id === tpl.id);
    if (!existing) {
      return { id: tpl.id, progress: 0, claimed: false };
    }
    return {
      id: tpl.id,
      progress: Math.max(0, Math.min(tpl.target, Math.floor(existing.progress))),
      claimed: Boolean(existing.claimed),
    };
  });
  return {
    dateKey: today,
    quests: normalized,
  };
}

/** 从对局战绩文案（如 `6:3`、`第1名 (12分)`、`72%:40%`）提取玩家本局贡献分值，至少保底 1（若获胜保底 2）。 */
export function parsePlayerMatchFeatPoints(
  mode: MatchModeId,
  scoreText: string,
  outcome: 'win' | 'loss' | 'draw',
): number {
  const colonMatch = scoreText.match(/^(\d+)\s*:\s*\d+/);
  if (colonMatch) {
    const left = Number(colonMatch[1] ?? 0);
    if (Number.isFinite(left) && left > 0) {
      return Math.min(8, left);
    }
  }
  const parenMatch = scoreText.match(/\((\d+)分\)/);
  if (parenMatch) {
    const pts = Number(parenMatch[1] ?? 0);
    if (Number.isFinite(pts) && pts > 0) {
      return Math.min(8, Math.max(1, Math.round(pts / 3)));
    }
  }
  if (mode === 'controlPoint') {
    return outcome === 'win' ? 4 : 2;
  }
  return outcome === 'win' ? 3 : 1;
}

export function advanceDailyBountiesOnPvp(
  state: DailyBountyState,
  opts: {
    mode: MatchModeId;
    outcome: 'win' | 'loss' | 'draw';
    crownEarned: number;
    scoreText: string;
    nowMs?: number;
  },
): { next: DailyBountyState; newlyCompleted: number } {
  const base = ensureDailyBountyState(state, opts.nowMs);
  let newlyCompleted = 0;
  const featPts = parsePlayerMatchFeatPoints(opts.mode, opts.scoreText, opts.outcome);

  const nextQuests = base.quests.map((q) => {
    const tpl = ALL_DAILY_BOUNTY_TEMPLATES[q.id];
    if (!tpl || q.claimed || q.progress >= tpl.target) {
      return q;
    }
    let add = 0;
    if (q.id === 'pvp_play_2') {
      add = 1;
    } else if (q.id === 'pvp_win_1') {
      add = opts.outcome === 'win' ? 1 : 0;
    } else if (q.id === 'brawl_or_kof_1') {
      add = opts.mode === 'arenaBrawl' || opts.mode === 'kofDuel' ? 1 : 0;
    } else if (q.id === 'objective_or_pve_1') {
      add =
        opts.mode === 'royalPolo' ||
        opts.mode === 'controlPoint' ||
        opts.mode === 'fourTeams' ||
        opts.mode === 'bounty8'
          ? 1
          : 0;
    } else if (q.id === 'crowns_2') {
      add = Math.max(0, opts.crownEarned);
    } else if (q.id === 'combat_feats_4') {
      add = featPts;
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

  return {
    next: { dateKey: base.dateKey, quests: nextQuests },
    newlyCompleted,
  };
}

export function advanceDailyBountiesOnPve(
  state: DailyBountyState,
  opts: {
    cleared: boolean;
    nowMs?: number;
  },
): { next: DailyBountyState; newlyCompleted: number } {
  const base = ensureDailyBountyState(state, opts.nowMs);
  if (!opts.cleared) {
    return { next: base, newlyCompleted: 0 };
  }
  let newlyCompleted = 0;
  const nextQuests = base.quests.map((q) => {
    const tpl = ALL_DAILY_BOUNTY_TEMPLATES[q.id];
    if (!tpl || q.claimed || q.progress >= tpl.target) {
      return q;
    }
    let add = 0;
    if (q.id === 'objective_or_pve_1') {
      add = 1;
    } else if (q.id === 'crowns_2') {
      add = 1;
    } else if (q.id === 'combat_feats_4') {
      add = 4;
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

  return {
    next: { dateKey: base.dateKey, quests: nextQuests },
    newlyCompleted,
  };
}

export function buildDailyBountyViews(state: DailyBountyState): DailyBountyView[] {
  return state.quests.map((q) => {
    const tpl = ALL_DAILY_BOUNTY_TEMPLATES[q.id];
    const progress = Math.max(0, Math.min(tpl.target, q.progress));
    const completed = progress >= tpl.target;
    return {
      ...tpl,
      progress,
      completed,
      claimed: q.claimed,
      claimable: completed && !q.claimed,
    };
  });
}
