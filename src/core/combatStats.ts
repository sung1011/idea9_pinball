import type { HeroId } from '../heroes/heroIds';
import type { BallBody, TeamId } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { HealPulse } from './combatFloat';

export type CombatStatTab = 'damage' | 'heal';

export type CombatStatTotals = {
  damage: number;
  damageTaken: number;
  heal: number;
  kills: number;
  deaths: number;
};

export type CombatStatRow = {
  unitId: number;
  label: string;
  team: TeamId | undefined;
  teamSlot: number;
  isMe: boolean;
  order: number;
  damage: number;
  heal: number;
  value: number;
};

export type CombatTableRow = {
  unitId: number;
  label: string;
  hero: HeroId;
  team: TeamId | undefined;
  teamSlot: number;
  isMe: boolean;
  order: number;
  kills: number;
  deaths: number;
  damage: number;
  damageTaken: number;
  heal: number;
  isMvp: boolean;
};

export type CombatKnockoutRecord = {
  victimId: number;
  sourceId: number;
  victimTeam?: TeamId;
  sourceTeam?: TeamId;
};

export type CombatStats = {
  applyHits: (hits: readonly CollisionHit[]) => void;
  applyHeals: (pulses: readonly HealPulse[]) => void;
  applyKnockouts: (knockouts: readonly CombatKnockoutRecord[]) => void;
  totalsOf: (unitId: number) => CombatStatTotals;
  snapshot: (balls: readonly BallBody[], playerId: number, tab: CombatStatTab) => CombatStatRow[];
  tableSnapshot: (balls: readonly BallBody[], playerId: number) => CombatTableRow[];
  reset: () => void;
};

function emptyTotals(): CombatStatTotals {
  return { damage: 0, damageTaken: 0, heal: 0, kills: 0, deaths: 0 };
}

function credit(
  map: Map<number, CombatStatTotals>,
  sourceId: number,
  key: keyof CombatStatTotals,
  amount: number,
): void {
  if (sourceId < 0 || amount <= 0) {
    return;
  }
  let row = map.get(sourceId);
  if (!row) {
    row = emptyTotals();
    map.set(sourceId, row);
  }
  row[key] += amount;
}

/** 本局实际扣血 / 实际回血账本：过量与无施法者不入账；自伤与环境不算输出。 */
export function createCombatStats(): CombatStats {
  const totals = new Map<number, CombatStatTotals>();

  return {
    applyHits(hits) {
      for (const hit of hits) {
        if (hit.damage <= 0) {
          continue;
        }
        credit(totals, hit.victimId, 'damageTaken', hit.damage);
        if (hit.environment || hit.sourceId === hit.victimId) {
          continue;
        }
        credit(totals, hit.sourceId, 'damage', hit.damage);
      }
    },
    applyHeals(pulses) {
      for (const pulse of pulses) {
        if (pulse.amount <= 0 || pulse.sourceId == null) {
          continue;
        }
        credit(totals, pulse.sourceId, 'heal', pulse.amount);
      }
    },
    applyKnockouts(knockouts) {
      for (const ko of knockouts) {
        credit(totals, ko.victimId, 'deaths', 1);
        if (
          ko.sourceId >= 0 &&
          ko.sourceId !== ko.victimId &&
          (!ko.victimTeam || !ko.sourceTeam || ko.victimTeam !== ko.sourceTeam)
        ) {
          credit(totals, ko.sourceId, 'kills', 1);
        }
      }
    },
    totalsOf(unitId) {
      const row = totals.get(unitId);
      return row
        ? {
            damage: row.damage,
            damageTaken: row.damageTaken,
            heal: row.heal,
            kills: row.kills,
            deaths: row.deaths,
          }
        : emptyTotals();
    },
    snapshot(balls, playerId, tab) {
      const rows: CombatStatRow[] = balls.map((ball, order) => {
        const got = totals.get(ball.id) ?? emptyTotals();
        return {
          unitId: ball.id,
          label: ball.label,
          team: ball.team,
          teamSlot: ball.teamSlot,
          isMe: ball.id === playerId,
          order,
          damage: got.damage,
          heal: got.heal,
          value: tab === 'heal' ? got.heal : got.damage,
        };
      });
      rows.sort((a, b) => {
        if (b.value !== a.value) {
          return b.value - a.value;
        }
        return a.order - b.order;
      });
      return rows;
    },
    tableSnapshot(balls, playerId) {
      let mvpId = -1;
      let bestMvpScore = -Infinity;
      let hasAnyAction = false;
      const rows: CombatTableRow[] = balls.map((ball, order) => {
        const got = totals.get(ball.id) ?? emptyTotals();
        if (got.kills > 0 || got.damage > 0 || got.heal > 0) {
          hasAnyAction = true;
        }
        const mvpScore = got.kills * 110 + got.damage + got.heal * 0.85 - got.deaths * 30;
        if (mvpScore > bestMvpScore) {
          bestMvpScore = mvpScore;
          mvpId = ball.id;
        }
        return {
          unitId: ball.id,
          label: ball.label,
          hero: ball.hero,
          team: ball.team,
          teamSlot: ball.teamSlot,
          isMe: ball.id === playerId,
          order,
          kills: got.kills,
          deaths: got.deaths,
          damage: got.damage,
          damageTaken: got.damageTaken,
          heal: got.heal,
          isMvp: false,
        };
      });
      if (hasAnyAction && rows.length > 1) {
        for (const r of rows) {
          if (r.unitId === mvpId) {
            r.isMvp = true;
            break;
          }
        }
      }
      rows.sort((a, b) => {
        const scoreA = a.kills * 80 + a.damage + a.heal * 0.6;
        const scoreB = b.kills * 80 + b.damage + b.heal * 0.6;
        if (Math.abs(scoreB - scoreA) > 1e-6) {
          return scoreB - scoreA;
        }
        return a.order - b.order;
      });
      return rows;
    },
    reset() {
      totals.clear();
    },
  };
}

export function formatStatLabel(label: string): string {
  return label;
}

export function formatStatValue(amount: number): string {
  return String(Math.round(amount));
}

export function statBarRatio(value: number, maxValue: number): number {
  if (maxValue <= 0 || value <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, value / maxValue));
}
