import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import { setLargeArenaEnabled } from './arenaBounds';
import { createCombatStats } from './combatStats';
import { FIXED_SIM_DT } from './fixedTimestep';
import { resetMatchFieldFx } from './matchFieldReset';
import { createMatchSession, createRosterForMode } from './matchSession';
import { stepPhysics } from './physicsStep';
import { createSeededRng, deriveSubSeed, setDefaultRngSeed } from './rng';
import { createSimpleBot } from './simpleBot';
import {
  buildAllBranchTechs,
  EMPTY_COMBAT_TECHS,
  type CombatTechSnapshot,
} from './techIds';
import { creditUltCombat } from './ultEnergy';
import {
  setArenaPillarsEnabled,
  setEightKillPostsEnabled,
  setIronRallyTrackEnabled,
  setPinballTableWallEnabled,
  setRoyalPoloPostsEnabled,
} from './wallBounce';

export type BalanceSimMode = 'duel' | 'brawl';
export type BalanceTechPreset = 'none' | 'a' | 'b';
export type BalanceTierFlag = 'OVERPOWERED' | 'STRONG' | 'BALANCED' | 'WEAK' | 'UNDERPOWERED';

export type BalanceSimOptions = {
  /** 'duel' = 1v1 三回合镜像对决（全两两组合）；'brawl' = 2v2 破阵擂台乱斗 */
  mode?: BalanceSimMode;
  /** 技能强化分支预设：none（裸基础技）/ a（A 流派满配）/ b（B 流派满配） */
  branch?: BalanceTechPreset;
  /** 参与测试的骑士列表（默认全 10 位） */
  heroes?: readonly HeroId[];
  /** duel 模式下每对组合（单向）对局数（实际会双向镜像 ×2 消除先后手偏差）；brawl 模式下每位骑士主位局数 */
  matchesPerPair?: number;
  /** 单局最大仿真时长（秒，超时判当前领先方胜或平） */
  maxMatchSec?: number;
  /** 主随机种子（相同参数与种子保证结果 100% 逐位可复现） */
  seed?: number;
};

export type HeroMatchupStat = {
  opponent: HeroId;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
};

export type HeroBalanceSummary = {
  hero: HeroId;
  name: string;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  avgKills: number;
  avgDeaths: number;
  kdRatio: number;
  avgDamageDealt: number;
  avgDamageTaken: number;
  avgDurationSec: number;
  flag: BalanceTierFlag;
  bestMatchup: HeroMatchupStat | null;
  worstMatchup: HeroMatchupStat | null;
};

export type BalanceSimulationReport = {
  mode: BalanceSimMode;
  branch: BalanceTechPreset;
  seed: number;
  totalMatches: number;
  elapsedMs: number;
  winRateStdDev: number;
  spreadPct: number;
  outliers: readonly { hero: HeroId; name: string; winRate: number; flag: BalanceTierFlag }[];
  heroes: readonly HeroBalanceSummary[];
};

type HeroAcc = {
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  kills: number;
  deaths: number;
  damageDealt: number;
  damageTaken: number;
  totalDurationSec: number;
  vs: Map<HeroId, { wins: number; losses: number; draws: number }>;
};

function makeHeroAcc(): HeroAcc {
  return {
    matches: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    kills: 0,
    deaths: 0,
    damageDealt: 0,
    damageTaken: 0,
    totalDurationSec: 0,
    vs: new Map(),
  };
}

function techSnapshotFor(preset: BalanceTechPreset): CombatTechSnapshot {
  if (preset === 'a') return buildAllBranchTechs('a');
  if (preset === 'b') return buildAllBranchTechs('b');
  return EMPTY_COMBAT_TECHS;
}

function classifyBalanceFlag(winRate: number): BalanceTierFlag {
  if (winRate >= 0.65) return 'OVERPOWERED';
  if (winRate >= 0.58) return 'STRONG';
  if (winRate <= 0.35) return 'UNDERPOWERED';
  if (winRate <= 0.42) return 'WEAK';
  return 'BALANCED';
}

function resetStandardArenaFlags(): void {
  setLargeArenaEnabled(false);
  setArenaPillarsEnabled(false);
  setEightKillPostsEnabled(false);
  setRoyalPoloPostsEnabled(false);
  setIronRallyTrackEnabled(false);
  setPinballTableWallEnabled(false);
  resetMatchFieldFx();
}

type SingleMatchResult = {
  winner: 'red' | 'blue' | 'draw';
  durationSec: number;
  redKills: number;
  blueKills: number;
  perBall: readonly {
    hero: HeroId;
    team: 'red' | 'blue';
    kills: number;
    deaths: number;
    damageDealt: number;
    damageTaken: number;
  }[];
};

function runSingleSimulatedMatch(opts: {
  mode: BalanceSimMode;
  redHeroes: readonly HeroId[];
  blueHeroes: readonly HeroId[];
  techs: CombatTechSnapshot;
  maxMatchSec: number;
  seed: number;
}): SingleMatchResult {
  const { mode, redHeroes, blueHeroes, techs, maxMatchSec, seed } = opts;
  resetStandardArenaFlags();
  setDefaultRngSeed(seed);
  try {
    const rosterRng = createSeededRng(deriveSubSeed(seed, 'roster'));
    const isDuel = mode === 'duel';
    const matchMode = isDuel ? 'eightKill' : 'arenaBrawl';
    const balls = isDuel
      ? createRosterForMode(
          'kofDuel',
          { player: redHeroes[0]!, botHeroes: [blueHeroes[0]!] },
          rosterRng,
        )
      : createRosterForMode(
          'arenaBrawl',
          {
            player: redHeroes[0]!,
            botHeroes: [redHeroes[1] ?? redHeroes[0]!, blueHeroes[0]!, blueHeroes[1] ?? blueHeroes[0]!],
          },
          rosterRng,
        );

    const session = createMatchSession(balls, {
      mode: matchMode,
      seed,
    });
    const duelTargetKills = 3;
    const stats = createCombatStats();
    const bots = balls.map((ball, idx) => ({
      ball,
      ai: createSimpleBot(ball, {
        seed: deriveSubSeed(seed, `bot-${idx}`),
        techs: () => techs,
      }),
    }));

    const maxSteps = Math.max(60, Math.round(maxMatchSec / FIXED_SIM_DT));
    let elapsedSec = 0;

    for (let stepIdx = 0; stepIdx < maxSteps; stepIdx += 1) {
      const snap = session.snapshot();
      if (snap.phase === 'result') {
        break;
      }
      if (isDuel && (snap.redKills >= duelTargetKills || snap.blueKills >= duelTargetKills)) {
        break;
      }
      const skillHits = [];
      for (const { ai } of bots) {
        skillHits.push(
          ...ai.tick(FIXED_SIM_DT, balls, snap.phase, snap.openingChargeRemain, false, {
            brawlOrbs: snap.arenaBrawl?.orbs,
            brawlPits: snap.arenaBrawl?.pits,
          }),
        );
      }
      const phys = stepPhysics(balls, FIXED_SIM_DT, {});
      for (const { ball, ai } of bots) {
        skillHits.push(...ai.afterPhysics(FIXED_SIM_DT, balls, phys.wallHitIds.includes(ball.id)));
      }
      const allHits = [...phys.hits, ...skillHits];
      if (allHits.length > 0) {
        creditUltCombat(balls, allHits);
        stats.applyHits(allHits);
      }
      session.tick(
        FIXED_SIM_DT,
        allHits,
        phys.bellRamIds,
        phys.wallHitIds,
        phys.contactPairs,
      );
      const knockouts = session.takeKnockouts();
      if (knockouts.length > 0) {
        stats.applyKnockouts(knockouts);
      }
      elapsedSec += FIXED_SIM_DT;
      const nextSnap = session.snapshot();
      if (nextSnap.phase === 'result') {
        break;
      }
      if (isDuel && (nextSnap.redKills >= duelTargetKills || nextSnap.blueKills >= duelTargetKills)) {
        break;
      }
    }

    const finalSnap = session.snapshot();
    let winner: 'red' | 'blue' | 'draw' = 'draw';
    if (isDuel) {
      if (finalSnap.redKills > finalSnap.blueKills) {
        winner = 'red';
      } else if (finalSnap.blueKills > finalSnap.redKills) {
        winner = 'blue';
      } else {
        const redHp = balls.filter((b) => b.team === 'red').reduce((s, b) => s + Math.max(0, b.hp), 0);
        const blueHp = balls.filter((b) => b.team === 'blue').reduce((s, b) => s + Math.max(0, b.hp), 0);
        if (redHp > blueHp + 5) winner = 'red';
        else if (blueHp > redHp + 5) winner = 'blue';
      }
    } else if (finalSnap.winner === 'red' || finalSnap.winner === 'blue') {
      winner = finalSnap.winner;
    } else if (finalSnap.redScore > finalSnap.blueScore) {
      winner = 'red';
    } else if (finalSnap.blueScore > finalSnap.redScore) {
      winner = 'blue';
    } else {
      const redHp = balls.filter((b) => b.team === 'red').reduce((s, b) => s + Math.max(0, b.hp), 0);
      const blueHp = balls.filter((b) => b.team === 'blue').reduce((s, b) => s + Math.max(0, b.hp), 0);
      if (redHp > blueHp + 5) winner = 'red';
      else if (blueHp > redHp + 5) winner = 'blue';
    }

    return {
      winner,
      durationSec: Number(elapsedSec.toFixed(1)),
      redKills: finalSnap.redScore,
      blueKills: finalSnap.blueScore,
      perBall: balls.map((b) => {
        const row = stats.totalsOf(b.id);
        return {
          hero: b.hero,
          team: b.team === 'blue' ? 'blue' : 'red',
          kills: row.kills,
          deaths: row.deaths,
          damageDealt: row.damage,
          damageTaken: row.damageTaken,
        };
      }),
    };
  } finally {
    setDefaultRngSeed(null);
    resetMatchFieldFx();
  }
}

/**
 * 确定性 10 骑士蒙特卡洛平衡性压测引擎：
 * - `duel` 模式：全两两组合镜像 1v1 对决，消除先后手与左右出生位偏差，精准评估单挑强度与克制关系；
 * - `brawl` 模式：真实 2v2 破阵擂台乱斗，均衡采样搭档与对手评估团战胜率与输出。
 */
export function runHeroBalanceSimulation(opts: BalanceSimOptions = {}): BalanceSimulationReport {
  const t0 = Date.now();
  const mode: BalanceSimMode = opts.mode ?? 'duel';
  const branch: BalanceTechPreset = opts.branch ?? 'a';
  const heroes: readonly HeroId[] =
    opts.heroes && opts.heroes.length >= 2 ? opts.heroes : HERO_IDS;
  const matchesPerPair = Math.max(1, Math.floor(opts.matchesPerPair ?? 1));
  const maxMatchSec = Math.max(15, opts.maxMatchSec ?? (mode === 'duel' ? 55 : 70));
  const seed = opts.seed ?? 20261227;
  const techs = techSnapshotFor(branch);

  const accMap = new Map<HeroId, HeroAcc>();
  for (const h of heroes) {
    accMap.set(h, makeHeroAcc());
  }

  let totalMatches = 0;

  const recordOutcome = (res: SingleMatchResult): void => {
    totalMatches += 1;
    for (const row of res.perBall) {
      const acc = accMap.get(row.hero);
      if (!acc) continue;
      acc.matches += 1;
      acc.kills += row.kills;
      acc.deaths += row.deaths;
      acc.damageDealt += row.damageDealt;
      acc.damageTaken += row.damageTaken;
      acc.totalDurationSec += res.durationSec;
      const teamWon = res.winner === row.team;
      const teamDraw = res.winner === 'draw';
      if (teamWon) acc.wins += 1;
      else if (teamDraw) acc.draws += 1;
      else acc.losses += 1;

      const opps = res.perBall.filter((o) => o.team !== row.team);
      for (const opp of opps) {
        let cell = acc.vs.get(opp.hero);
        if (!cell) {
          cell = { wins: 0, losses: 0, draws: 0 };
          acc.vs.set(opp.hero, cell);
        }
        if (teamWon) cell.wins += 1;
        else if (teamDraw) cell.draws += 1;
        else cell.losses += 1;
      }
    }
  };

  if (mode === 'duel') {
    let seq = 0;
    for (let i = 0; i < heroes.length; i += 1) {
      for (let j = i + 1; j < heroes.length; j += 1) {
        const a = heroes[i]!;
        const b = heroes[j]!;
        for (let r = 0; r < matchesPerPair; r += 1) {
          seq += 1;
          recordOutcome(
            runSingleSimulatedMatch({
              mode: 'duel',
              redHeroes: [a],
              blueHeroes: [b],
              techs,
              maxMatchSec,
              seed: deriveSubSeed(seed, `duel-${a}-${b}-${r}-ab-${seq}`),
            }),
          );
          seq += 1;
          recordOutcome(
            runSingleSimulatedMatch({
              mode: 'duel',
              redHeroes: [b],
              blueHeroes: [a],
              techs,
              maxMatchSec,
              seed: deriveSubSeed(seed, `duel-${b}-${a}-${r}-ba-${seq}`),
            }),
          );
        }
      }
    }
  } else {
    const pickerRng = createSeededRng(deriveSubSeed(seed, 'brawl-schedule'));
    const rounds = Math.max(2, matchesPerPair * 4);
    for (let r = 0; r < rounds; r += 1) {
      for (let i = 0; i < heroes.length; i += 1) {
        const focus = heroes[i]!;
        const others = heroes.filter((h) => h !== focus);
        const pickOther = (): HeroId =>
          others[Math.min(others.length - 1, Math.floor(pickerRng() * others.length))] ?? focus;
        const ally = pickOther();
        const b1 = pickOther();
        const b2 = pickOther();
        const redSide = r % 2 === 0;
        recordOutcome(
          runSingleSimulatedMatch({
            mode: 'brawl',
            redHeroes: redSide ? [focus, ally] : [b1, b2],
            blueHeroes: redSide ? [b1, b2] : [focus, ally],
            techs,
            maxMatchSec,
            seed: deriveSubSeed(seed, `brawl-${focus}-${r}-${i}`),
          }),
        );
      }
    }
  }

  const summaries: HeroBalanceSummary[] = heroes.map((h) => {
    const a = accMap.get(h)!;
    const m = Math.max(1, a.matches);
    const winRate = Number(((a.wins + a.draws * 0.5) / m).toFixed(4));
    const matchups: HeroMatchupStat[] = [];
    for (const [opp, c] of a.vs.entries()) {
      const total = c.wins + c.losses + c.draws;
      if (total <= 0) continue;
      matchups.push({
        opponent: opp,
        wins: c.wins,
        losses: c.losses,
        draws: c.draws,
        winRate: Number(((c.wins + c.draws * 0.5) / total).toFixed(4)),
      });
    }
    matchups.sort((x, y) => y.winRate - x.winRate);
    return {
      hero: h,
      name: heroZh(h),
      matches: a.matches,
      wins: a.wins,
      losses: a.losses,
      draws: a.draws,
      winRate,
      avgKills: Number((a.kills / m).toFixed(2)),
      avgDeaths: Number((a.deaths / m).toFixed(2)),
      kdRatio: Number((a.kills / Math.max(1, a.deaths)).toFixed(2)),
      avgDamageDealt: Math.round(a.damageDealt / m),
      avgDamageTaken: Math.round(a.damageTaken / m),
      avgDurationSec: Number((a.totalDurationSec / m).toFixed(1)),
      flag: classifyBalanceFlag(winRate),
      bestMatchup: matchups[0] ?? null,
      worstMatchup: matchups[matchups.length - 1] ?? null,
    };
  });

  summaries.sort((a, b) => b.winRate - a.winRate || b.kdRatio - a.kdRatio);

  const meanWr = summaries.reduce((s, x) => s + x.winRate, 0) / Math.max(1, summaries.length);
  const variance =
    summaries.reduce((s, x) => s + (x.winRate - meanWr) ** 2, 0) / Math.max(1, summaries.length);
  const winRateStdDev = Number(Math.sqrt(variance).toFixed(4));
  const spreadPct =
    summaries.length >= 2
      ? Number(((summaries[0]!.winRate - summaries[summaries.length - 1]!.winRate) * 100).toFixed(1))
      : 0;

  const outliers = summaries
    .filter((s) => s.flag === 'OVERPOWERED' || s.flag === 'UNDERPOWERED')
    .map((s) => ({ hero: s.hero, name: s.name, winRate: s.winRate, flag: s.flag }));

  return {
    mode,
    branch,
    seed,
    totalMatches,
    elapsedMs: Date.now() - t0,
    winRateStdDev,
    spreadPct,
    outliers,
    heroes: summaries,
  };
}

export function formatBalanceReport(report: BalanceSimulationReport): string {
  const modeLabel = report.mode === 'duel' ? '1v1 三回合镜像对决' : '2v2 破阵擂台乱斗';
  const branchLabel =
    report.branch === 'a' ? '流派 A 满配' : report.branch === 'b' ? '流派 B 满配' : '基础裸装';
  const lines: string[] = [
    `================ 骑士冲杀 · 自动化平衡性蒙特卡洛压测报告 ================`,
    `模式: ${modeLabel} | 流派: ${branchLabel} | 种子: ${report.seed} | 总局数: ${report.totalMatches} | 耗时: ${(report.elapsedMs / 1000).toFixed(2)}s`,
    `胜率标准差: ${(report.winRateStdDev * 100).toFixed(1)}% | 极差(最高-最低): ${report.spreadPct.toFixed(1)}% | 异常离群: ${report.outliers.length} 位`,
    `------------------------------------------------------------------------`,
    `骑士    | 胜率    | 战绩(胜-负-平) | K/D  | 场均伤害 | 状态         | 最优/最劣对位`,
  ];
  for (const h of report.heroes) {
    const wr = `${(h.winRate * 100).toFixed(1)}%`.padStart(6);
    const rec = `${h.wins}-${h.losses}-${h.draws}`.padEnd(11);
    const kd = h.kdRatio.toFixed(2).padStart(4);
    const dmg = String(h.avgDamageDealt).padStart(6);
    const flag = h.flag.padEnd(12);
    const best = h.bestMatchup ? `克${heroZh(h.bestMatchup.opponent)}(${Math.round(h.bestMatchup.winRate * 100)}%)` : '-';
    const worst = h.worstMatchup ? `惧${heroZh(h.worstMatchup.opponent)}(${Math.round(h.worstMatchup.winRate * 100)}%)` : '-';
    lines.push(`${h.name.padEnd(4)}   | ${wr} | ${rec}    | ${kd} | ${dmg}   | ${flag} | ${best} / ${worst}`);
  }
  lines.push(`========================================================================`);
  return lines.join('\n');
}
