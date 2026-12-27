import { grantInvincible, type BallBody, type TeamId } from '../ballBody';
import type { CollisionHit } from '../collisionDamage';
import type { HealPulse } from '../combatFloat';
import {
  ARENA_BRAWL_KILL_LIMIT,
  ARENA_BRAWL_PIT_PUSH_WINDOW_SEC,
} from '../arenaBrawl';
import {
  ASSIST_SCORE,
  BOUNTY_SHUTDOWN_SPEED_SEC,
  BOUNTY_SHUTDOWN_ULT,
  BOUNTY_STREAK_MIN,
  MAP_WIDTH,
  POTION_SPEED_CAP,
  RESPAWN_SEC,
  SPEED_CAP,
} from '../constants';
import { heroZh, type HeroId } from '../../heroes/heroIds';
import type { IronRallyController } from '../ironRallyShared';
import type { IronRoyaleController } from '../ironRoyaleShared';
import {
  formatKofRelayBanner,
  KOF_DUEL_WIN_KILLS,
  KOF_RELAY_DELAY_SEC,
  KOF_VICTOR_HEAL,
  KOF_VICTOR_ULT_BONUS,
  type KofSlotIndex,
} from '../kofDuel';
import {
  isArenaBrawlMode,
  isBombTagMode,
  isBounty8Mode,
  isEightKill,
  isFourTeamsMode,
  isIronRallyMode,
  isIronRoyaleMode,
  isKofDuelMode,
  isLargeMapMode,
  isRingTiltMode,
  isRoyalPinballMode,
  isRoyalPoloMode,
  type MatchModeId,
} from '../matchMode';
import type { RingTiltController } from '../ringTiltShared';
import type { RoyalPinballController } from '../royalPinballShared';
import { TEAM_META } from '../teamMeta';
import { ULT_ENERGY_MAX } from '../ultEnergy';
import {
  BOUNTY8_ASSIST_GOLD,
  BOUNTY8_INIT_GOLD,
  BOUNTY8_KILL_HEAL,
  BOUNTY8_KILL_SPEED_SEC,
  BOUNTY8_KILL_ULT,
  BOUNTY8_SHUTDOWN_HEAL,
  BOUNTY8_SHUTDOWN_SPEED_SEC,
  BOUNTY8_SHUTDOWN_ULT,
  computeEloBountyExchange,
  findAssistSource,
  findBountyCoHunter,
  type BountyFloatNotice,
  type DamageMark,
  type KnockoutNotice,
  type MatchEvent,
  type MatchPhase,
  type StandingEntry,
} from './types';

export type KnockoutSessionCtx = {
  balls: readonly BallBody[];
  mode: MatchModeId;
  phase: MatchPhase;
  suddenDeath: boolean;
  now: number;
  elapsedSec: number;
  marks: DamageMark[];
  teamScores: Record<TeamId, number>;
  teamKills: Record<TeamId, number>;
  respawns: Record<number, number>;
  pitExecutions: Set<number>;
  potionHeals: HealPulse[];
  knockouts: KnockoutNotice[];
  bountyFloats: BountyFloatNotice[];
  getRedKills: () => number;
  getBlueKills: () => number;
  addRedKills: (delta: number) => void;
  addBlueKills: (delta: number) => void;
  setRedScore: (nextVal: number) => void;
  setBlueScore: (nextVal: number) => void;
  setTeamScore: (team: TeamId, nextVal: number) => void;
  addScore: (team: TeamId, points: number, event: MatchEvent) => void;
  parkOut: (ball: BallBody) => void;
  pushEvent: (event: MatchEvent) => void;
  finish: (team: TeamId, reason: string) => void;
  computeStandings: () => StandingEntry[];
  syncBountyBalls: () => StandingEntry[];
  tryFinishMultiMode: () => boolean;
  tryFinishByKills: () => boolean;
  tryFinishOtKill: () => boolean;
  getRally: () => IronRallyController;
  getRingTilt: () => RingTiltController;
  getPinball: () => RoyalPinballController;
  getRoyale: () => IronRoyaleController;
  onBrawlKnockoutDrop: (x: number, y: number, victimId: number, guaranteed: boolean) => void;
  advanceKofSlot: (victimTeam: 'red' | 'blue') => { nextSlot: KofSlotIndex; nextHero: HeroId };
  setKofBanner: (text: string, remain: number) => void;
};

export function latestMarkSource(
  marks: readonly DamageMark[],
  balls: readonly BallBody[],
  victimId: number,
): BallBody | null {
  let best: DamageMark | null = null;
  for (const mark of marks) {
    if (mark.victimId !== victimId) {
      continue;
    }
    if (!best || mark.at > best.at) {
      best = mark;
    }
  }
  return best ? (balls.find((ball) => ball.id === best.sourceId) ?? null) : null;
}

export function latestEnemyMarkWithin(
  marks: readonly DamageMark[],
  balls: readonly BallBody[],
  victim: BallBody,
  now: number,
  windowSec: number,
): BallBody | null {
  let best: DamageMark | null = null;
  for (const mark of marks) {
    if (mark.victimId !== victim.id || now - mark.at > windowSec) {
      continue;
    }
    const candidate = balls.find((b) => b.id === mark.sourceId);
    if (!candidate || (victim.team && candidate.team === victim.team)) {
      continue;
    }
    if (!best || mark.at > best.at) {
      best = mark;
    }
  }
  return best ? (balls.find((ball) => ball.id === best.sourceId) ?? null) : null;
}

export function nearestOpposingRider(balls: readonly BallBody[], victim: BallBody): BallBody | null {
  let best: BallBody | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const other of balls) {
    if (other.id === victim.id || !other.team || other.team === victim.team) {
      continue;
    }
    const d = Math.hypot(other.x - victim.x, other.y - victim.y);
    if (d < bestD) {
      bestD = d;
      best = other;
    }
  }
  return best;
}

export function grantShutdownBounty(killer: BallBody): void {
  if (!killer.inPlay) {
    return;
  }
  killer.ultEnergy = Math.min(ULT_ENERGY_MAX, killer.ultEnergy + BOUNTY_SHUTDOWN_ULT);
  const freshSpeed = killer.potionSpeedRemain <= 0;
  killer.potionSpeedRemain = Math.max(killer.potionSpeedRemain, BOUNTY_SHUTDOWN_SPEED_SEC);
  if (freshSpeed) {
    const scale = POTION_SPEED_CAP / SPEED_CAP;
    killer.vx *= scale;
    killer.vy *= scale;
  }
}

/** 八骑赏金以战养战即时续航：每次杀敌均回血 + 必杀充能 + 轻提速，猎杀魁首/高赏金目标翻倍强化。 */
export function grantBountyKillSustain(
  killer: BallBody,
  isLeaderHunt: boolean,
  potionHeals: HealPulse[],
): void {
  if (!killer.inPlay || killer.hp <= 0) {
    return;
  }
  const healAmt = isLeaderHunt ? BOUNTY8_SHUTDOWN_HEAL : BOUNTY8_KILL_HEAL;
  const beforeHp = killer.hp;
  killer.hp = Math.min(killer.maxHp, killer.hp + healAmt);
  const actualHeal = killer.hp - beforeHp;
  if (actualHeal >= 1) {
    potionHeals.push({
      unitId: killer.id,
      amount: actualHeal,
      x: killer.x,
      y: killer.y,
      sourceId: killer.id,
    });
  }
  const ultAmt = isLeaderHunt ? BOUNTY8_SHUTDOWN_ULT : BOUNTY8_KILL_ULT;
  killer.ultEnergy = Math.min(ULT_ENERGY_MAX, killer.ultEnergy + ultAmt);
  const spdSec = isLeaderHunt ? BOUNTY8_SHUTDOWN_SPEED_SEC : BOUNTY8_KILL_SPEED_SEC;
  const freshSpeed = killer.potionSpeedRemain <= 0;
  killer.potionSpeedRemain = Math.max(killer.potionSpeedRemain, spdSec);
  if (freshSpeed) {
    const scale = POTION_SPEED_CAP / SPEED_CAP;
    killer.vx *= scale;
    killer.vy *= scale;
  }
}

export function resolveMatchKnockout(
  ctx: KnockoutSessionCtx,
  victim: BallBody,
  source: BallBody | null,
  seen: Set<number>,
): void {
  const {
    balls,
    mode,
    phase,
    suddenDeath,
    now,
    elapsedSec,
    marks,
    teamScores,
    teamKills,
    respawns,
    pitExecutions,
    potionHeals,
    knockouts,
    bountyFloats,
  } = ctx;
  if (phase === 'result' || !victim.inPlay || victim.hp > 0 || seen.has(victim.id)) {
    return;
  }
  seen.add(victim.id);
  const victimStreak = victim.killStreak;
  const koX = victim.x;
  const koY = victim.y;
  const killerTeam = source?.team ?? null;
  const victimTeam = victim.team ?? null;

  // 若为八骑赏金，先同步可能被外部测试写入的头顶赏金值并读取击破前名次
  let preVictimGold = BOUNTY8_INIT_GOLD;
  let preKillerGold = BOUNTY8_INIT_GOLD;
  let isBountyLeaderHunt = false;
  if (isBounty8Mode(mode) && victimTeam) {
    if (victim.bountyGold > 0 && victim.bountyGold !== teamScores[victimTeam]) {
      ctx.setTeamScore(victimTeam, victim.bountyGold);
    }
    if (source && killerTeam && source.bountyGold > 0 && source.bountyGold !== teamScores[killerTeam]) {
      ctx.setTeamScore(killerTeam, source.bountyGold);
    }
    const preBoard = ctx.computeStandings();
    const victimEntry = preBoard.find((s) => s.team === victimTeam);
    preVictimGold = teamScores[victimTeam] ?? BOUNTY8_INIT_GOLD;
    preKillerGold = killerTeam ? (teamScores[killerTeam] ?? BOUNTY8_INIT_GOLD) : BOUNTY8_INIT_GOLD;
    isBountyLeaderHunt =
      (victimEntry?.rank === 1 && preVictimGold >= 135) || preVictimGold >= 180;
  }

  const wasPitExec = pitExecutions.delete(victim.id);
  const bountyShutdown = Boolean(
    source &&
      killerTeam &&
      victimTeam &&
      killerTeam !== victimTeam &&
      (isBounty8Mode(mode) ? isBountyLeaderHunt : victimStreak >= BOUNTY_STREAK_MIN),
  );
  ctx.parkOut(victim);
  if (isBombTagMode(mode)) {
    return;
  }
  if (isIronRallyMode(mode)) {
    const validKiller =
      source && killerTeam && victimTeam && killerTeam !== victimTeam ? source : null;
    if (validKiller && killerTeam) {
      validKiller.killStreak += 1;
      teamKills[killerTeam] = (teamKills[killerTeam] ?? 0) + 1;
      if (killerTeam === 'red') {
        ctx.addRedKills(1);
        ctx.setRedScore(ctx.getRedKills());
      }
    }
    const outcome = ctx.getRally().handleKnockout(victim, validKiller);
    if (validKiller && outcome.killerHealed > 0) {
      potionHeals.push({
        unitId: validKiller.id,
        amount: outcome.killerHealed,
        x: validKiller.x,
        y: validKiller.y,
        sourceId: validKiller.id,
      });
    }
    if (validKiller) {
      bountyFloats.push({
        x: validKiller.x,
        y: validKiller.y - 0.9,
        text: '击破狂飙! +45HP',
        color: 0xfde047,
        scaleMul: 1.18,
      });
    }
    knockouts.push({
      victimId: victim.id,
      victimLabel: victim.label,
      victimTeam: victim.team,
      x: koX,
      y: koY,
      sourceId: validKiller ? validKiller.id : -1,
      sourceLabel: validKiller ? validKiller.label : '',
      sourceTeam: validKiller?.team,
      bountyShutdown: false,
      killerStreak: validKiller?.killStreak ?? 0,
    });
    victim.spawnX = outcome.respawnX;
    victim.spawnY = outcome.respawnY;
    respawns[victim.id] = outcome.delaySec;
    ctx.pushEvent({
      kind: 'knockout',
      team: validKiller?.team,
      text: validKiller
        ? `${validKiller.label}击破${victim.label}（3s 回档检查点 · 击破者狂飙）`
        : `${victim.label}遭熔岩击破（3s 回档检查点）`,
    });
    return;
  }
  if (isRingTiltMode(mode)) {
    const validKiller =
      source && killerTeam && victimTeam && killerTeam !== victimTeam ? source : null;
    if (validKiller && killerTeam) {
      validKiller.killStreak += 1;
      teamKills[killerTeam] = (teamKills[killerTeam] ?? 0) + 1;
      if (killerTeam === 'red') {
        ctx.addRedKills(1);
      } else if (killerTeam === 'blue') {
        ctx.addBlueKills(1);
      }
    }
    const rtKo = ctx.getRingTilt().handleKnockout(victim, validKiller, balls);
    if (validKiller && rtKo.killerHealed > 0) {
      potionHeals.push({
        unitId: validKiller.id,
        amount: rtKo.killerHealed,
        x: validKiller.x,
        y: validKiller.y,
        sourceId: validKiller.id,
      });
    }
    if (rtKo.floats.length > 0) {
      bountyFloats.push(...rtKo.floats);
    }
    knockouts.push({
      victimId: victim.id,
      victimLabel: victim.label,
      victimTeam: victim.team,
      x: koX,
      y: koY,
      sourceId: validKiller ? validKiller.id : -1,
      sourceLabel: validKiller ? validKiller.label : '',
      sourceTeam: validKiller?.team,
      bountyShutdown: false,
      killerStreak: validKiller?.killStreak ?? 0,
    });
    victim.spawnX = rtKo.reviveX;
    victim.spawnY = rtKo.reviveY;
    victim.facingX = rtKo.reviveFacingX;
    victim.facingY = rtKo.reviveFacingY;
    respawns[victim.id] = rtKo.delaySec;
    ctx.pushEvent({
      kind: 'knockout',
      team: validKiller?.team,
      text: validKiller
        ? `${validKiller.label}击破${victim.label}（3s快返场 · 掠夺+${rtKo.killerBonus}分）`
        : `${victim.label}失衡落马（3s快返场）`,
    });
    return;
  }
  if (isRoyalPinballMode(mode)) {
    const validKiller =
      source && killerTeam && victimTeam && killerTeam !== victimTeam ? source : null;
    if (validKiller && killerTeam) {
      validKiller.killStreak += 1;
      teamKills[killerTeam] = (teamKills[killerTeam] ?? 0) + 1;
      if (killerTeam === 'red') {
        ctx.addRedKills(1);
      } else if (killerTeam === 'blue') {
        ctx.addBlueKills(1);
      }
    }
    const pbKo = ctx.getPinball().handleKnockout(victim, validKiller, balls);
    if (validKiller && pbKo.killerHealed > 0) {
      potionHeals.push({
        unitId: validKiller.id,
        amount: pbKo.killerHealed,
        x: validKiller.x,
        y: validKiller.y,
        sourceId: validKiller.id,
      });
    }
    if (pbKo.floats.length > 0) {
      bountyFloats.push(...pbKo.floats);
    }
    knockouts.push({
      victimId: victim.id,
      victimLabel: victim.label,
      victimTeam: victim.team,
      x: koX,
      y: koY,
      sourceId: validKiller ? validKiller.id : -1,
      sourceLabel: validKiller ? validKiller.label : '',
      sourceTeam: validKiller?.team,
      bountyShutdown: false,
      killerStreak: validKiller?.killStreak ?? 0,
    });
    victim.spawnX = pbKo.reviveX;
    victim.spawnY = pbKo.reviveY;
    victim.facingX = pbKo.reviveFacingX;
    victim.facingY = pbKo.reviveFacingY;
    respawns[victim.id] = pbKo.delaySec;
    ctx.pushEvent({
      kind: 'knockout',
      team: validKiller?.team,
      text: validKiller
        ? `${validKiller.label}撞飞${victim.label}（3s快返场 · 掠夺+${pbKo.killerBonus}分）`
        : `${victim.label}失衡落马（3s快返场）`,
    });
    return;
  }
  if (isIronRoyaleMode(mode)) {
    const validKiller =
      source && killerTeam && victimTeam && killerTeam !== victimTeam ? source : null;
    if (validKiller && killerTeam) {
      validKiller.killStreak += 1;
      teamKills[killerTeam] = (teamKills[killerTeam] ?? 0) + 1;
      if (killerTeam === 'red') {
        ctx.addRedKills(1);
        ctx.setRedScore(ctx.getRedKills());
      }
    }
    const royale = ctx.getRoyale();
    const outcome = royale.handleKnockout(victim, validKiller, balls, elapsedSec);
    if (validKiller && outcome.killerHealed > 0) {
      potionHeals.push({
        unitId: validKiller.id,
        amount: outcome.killerHealed,
        x: validKiller.x,
        y: validKiller.y,
        sourceId: validKiller.id,
      });
    }
    knockouts.push({
      victimId: victim.id,
      victimLabel: victim.label,
      victimTeam: victim.team,
      x: koX,
      y: koY,
      sourceId: validKiller ? validKiller.id : -1,
      sourceLabel: validKiller ? validKiller.label : '',
      sourceTeam: validKiller?.team,
      bountyShutdown: false,
      killerStreak: validKiller?.killStreak ?? 0,
    });
    if (outcome.action === 'revive') {
      const pt = royale.pickSafeRevivePoint(elapsedSec);
      victim.spawnX = pt.x;
      victim.spawnY = pt.y;
      respawns[victim.id] = outcome.delaySec ?? 3.0;
      ctx.pushEvent({
        kind: 'knockout',
        team: validKiller?.team,
        text: validKiller
          ? `${validKiller.label}击破${victim.label}（断鞍救急 3s 返场 · 词条保留）`
          : `${victim.label}断鞍救急 3s 返场（词条保留）`,
      });
    } else {
      delete respawns[victim.id];
      const place = outcome.placement ?? 8;
      ctx.pushEvent({
        kind: 'knockout',
        team: validKiller?.team,
        text: validKiller
          ? `${validKiller.label}淘汰${victim.label}（第${place}名 · 剩余 ${outcome.aliveAfter} 骑）`
          : `${victim.label}被烈焰淘汰（第${place}名 · 剩余 ${outcome.aliveAfter} 骑）`,
      });
      const sole = royale.lastSurvivorTeam();
      if (sole) {
        ctx.finish(sole, sole === 'red' ? '铁骑夺魁 · 最终生还吃鸡！' : '最终生还夺魁');
      } else if (victim.team === 'red') {
        const board = ctx.computeStandings();
        const leader = board.find((s) => !s.eliminated)?.team ?? board[0]?.team ?? 'blue';
        ctx.finish(
          leader,
          place <= 3 ? `止步第 ${place} 名（前 3 登榜胜出）` : `已淘汰 · 最终第 ${place} 名`,
        );
      }
    }
    return;
  }
  if (!source) {
    knockouts.push({
      victimId: victim.id,
      victimLabel: victim.label,
      victimTeam: victim.team,
      x: koX,
      y: koY,
      sourceId: -1,
      sourceLabel: '',
      bountyShutdown: false,
      killerStreak: 0,
      pitKill: wasPitExec || undefined,
    });
    ctx.pushEvent({
      kind: 'knockout',
      text: isLargeMapMode(mode) ? `${victim.label}被战火吞没` : `${victim.label}被击破`,
    });
    return;
  }
  if (!killerTeam || !victimTeam || killerTeam === victimTeam) {
    knockouts.push({
      victimId: victim.id,
      victimLabel: victim.label,
      victimTeam: victim.team,
      x: koX,
      y: koY,
      sourceId: source.id,
      sourceLabel: source.label,
      sourceTeam: source.team,
      bountyShutdown: false,
      killerStreak: source.killStreak,
    });
    ctx.pushEvent({ kind: 'knockout', text: `${source.label}击破${victim.label}` });
    return;
  }

  source.killStreak += 1;
  teamKills[killerTeam] = (teamKills[killerTeam] ?? 0) + 1;

  if (isBounty8Mode(mode)) {
    const elo = computeEloBountyExchange(preKillerGold, preVictimGold);
    knockouts.push({
      victimId: victim.id,
      victimLabel: victim.label,
      victimTeam: victim.team,
      x: koX,
      y: koY,
      sourceId: source.id,
      sourceLabel: source.label,
      sourceTeam: source.team,
      bountyShutdown,
      killerStreak: source.killStreak,
      bountyGain: elo.killerGain,
    });
    if (elo.victimLoss > 0) {
      ctx.setTeamScore(victimTeam, preVictimGold - elo.victimLoss);
      bountyFloats.push({
        x: koX,
        y: koY,
        text: `-${elo.victimLoss}`,
        color: 0xff6b5b,
        scaleMul: 1.04,
      });
    }
    if (killerTeam === 'red') {
      ctx.addRedKills(1);
    } else if (killerTeam === 'blue') {
      ctx.addBlueKills(1);
    }
    const nextKillerGold = preKillerGold + elo.killerGain;
    ctx.addScore(killerTeam, elo.killerGain, {
      kind: 'knockout',
      team: killerTeam,
      points: elo.killerGain,
      text: isBountyLeaderHunt
        ? `${source.label}猎首${victim.label} 暴富+${elo.killerGain}（总赏金${nextKillerGold}）`
        : `${source.label}击破${victim.label} 赏金+${elo.killerGain}（总赏金${nextKillerGold}）`,
    });
    grantBountyKillSustain(source, isBountyLeaderHunt, potionHeals);
    bountyFloats.push({
      x: source.x,
      y: source.y,
      text: isBountyLeaderHunt ? `猎首 +${elo.killerGain}!` : `赏金 +${elo.killerGain}`,
      color: isBountyLeaderHunt ? 0xffe26a : 0xffc940,
      scaleMul: isBountyLeaderHunt ? 1.38 : 1.22,
    });

    const coHunter = findBountyCoHunter(marks, victim.id, source.id, now, balls);
    const coTeam = coHunter?.team ?? null;
    if (coHunter && coTeam && coTeam !== killerTeam && coTeam !== victimTeam) {
      ctx.addScore(coTeam, BOUNTY8_ASSIST_GOLD, {
        kind: 'assist',
        team: coTeam,
        points: BOUNTY8_ASSIST_GOLD,
        text: `${coHunter.label}协猎助攻 +${BOUNTY8_ASSIST_GOLD}赏金`,
      });
      bountyFloats.push({
        x: coHunter.x,
        y: coHunter.y,
        text: `协猎 +${BOUNTY8_ASSIST_GOLD}`,
        color: 0xffdf7a,
        scaleMul: 1.08,
      });
    }

    ctx.syncBountyBalls();
    ctx.tryFinishMultiMode();
    return;
  }

  knockouts.push({
    victimId: victim.id,
    victimLabel: victim.label,
    victimTeam: victim.team,
    x: koX,
    y: koY,
    sourceId: source.id,
    sourceLabel: source.label,
    sourceTeam: source.team,
    bountyShutdown,
    killerStreak: source.killStreak,
    pitKill: wasPitExec || undefined,
  });

  if (isFourTeamsMode(mode)) {
    const bonus = bountyShutdown ? 2 : 1;
    if (bountyShutdown) {
      grantShutdownBounty(source);
    }
    if (killerTeam === 'red') {
      ctx.addRedKills(1);
    } else if (killerTeam === 'blue') {
      ctx.addBlueKills(1);
    }
    ctx.addScore(killerTeam, bonus, {
      kind: 'knockout',
      team: killerTeam,
      points: bonus,
      text: bountyShutdown
        ? `${source.label}终结${victim.label} +${bonus}分（${TEAM_META[killerTeam].armyName} ${teamScores[killerTeam] + bonus}分）`
        : `${source.label}击破${victim.label} +1分（${TEAM_META[killerTeam].armyName} ${teamScores[killerTeam] + 1}分）`,
    });
    ctx.tryFinishMultiMode();
    return;
  }

  if (isKofDuelMode(mode)) {
    if (killerTeam === 'red') {
      ctx.addRedKills(1);
    } else {
      ctx.addBlueKills(1);
    }
    const rk = ctx.getRedKills();
    const bk = ctx.getBlueKills();
    ctx.setRedScore(rk);
    ctx.setBlueScore(bk);
    teamScores.red = rk;
    teamScores.blue = bk;
    const teamKillsVal = killerTeam === 'red' ? rk : bk;
    if (phase === 'overtime' || suddenDeath) {
      delete respawns[victim.id];
      ctx.pushEvent({
        kind: 'knockout',
        team: killerTeam,
        points: 1,
        text: `${source.label}【${heroZh(source.hero)}】加时绝杀【${heroZh(victim.hero)}】！`,
      });
      ctx.finish(killerTeam, '加时绝杀');
      return;
    }
    if (teamKillsVal >= KOF_DUEL_WIN_KILLS) {
      delete respawns[victim.id];
      bountyFloats.push({
        x: koX,
        y: koY - 0.85,
        text: '★ 连破三骑!',
        color: 0xffd43b,
        scaleMul: 1.42,
      });
      ctx.pushEvent({
        kind: 'knockout',
        team: killerTeam,
        points: 1,
        text: `${source.label}【${heroZh(source.hero)}】击破敌方主将【${heroZh(victim.hero)}】 · 连破三骑！`,
      });
      ctx.finish(killerTeam, '连破三骑');
      return;
    }

    const { nextSlot, nextHero } = ctx.advanceKofSlot(victimTeam === 'red' ? 'red' : 'blue');

    if (source.inPlay && source.hp > 0) {
      const beforeHp = source.hp;
      source.hp = Math.min(source.maxHp, source.hp + KOF_VICTOR_HEAL);
      const healed = source.hp - beforeHp;
      if (healed >= 1) {
        potionHeals.push({
          unitId: source.id,
          amount: healed,
          x: source.x,
          y: source.y,
          sourceId: source.id,
        });
      }
      source.ultEnergy = Math.min(ULT_ENERGY_MAX, source.ultEnergy + KOF_VICTOR_ULT_BONUS);
      grantInvincible(source, KOF_RELAY_DELAY_SEC + 0.55);
      const distToEnemySpawn = Math.hypot(source.x - victim.spawnX, source.y - victim.spawnY);
      if (distToEnemySpawn < 6.2) {
        source.vx = (MAP_WIDTH * 0.5 - source.x) * 1.15;
        source.vy *= 0.4;
      }
      bountyFloats.push({
        x: source.x,
        y: source.y - 0.65,
        text: `凯旋回气 +${KOF_VICTOR_HEAL}血`,
        color: 0x74f29c,
        scaleMul: 1.18,
      });
    }

    const bannerText = formatKofRelayBanner(victimTeam === 'red' ? 'red' : 'blue', nextSlot, nextHero);
    ctx.setKofBanner(bannerText, 2.6);
    ctx.pushEvent({
      kind: 'knockout',
      team: killerTeam,
      points: 1,
      text: `${source.label}【${heroZh(source.hero)}】破敌！${bannerText}`,
    });
    return;
  }

  if (isArenaBrawlMode(mode)) {
    ctx.onBrawlKnockoutDrop(koX, koY, victim.id, true);
    if (killerTeam === 'red') {
      ctx.addRedKills(1);
    } else {
      ctx.addBlueKills(1);
    }
    const rk = ctx.getRedKills();
    const bk = ctx.getBlueKills();
    ctx.setRedScore(rk);
    ctx.setBlueScore(bk);
    const teamKillsVal = killerTeam === 'red' ? rk : bk;
    const teamLabel = killerTeam === 'red' ? '红' : '蓝';
    if (wasPitExec) {
      source.ultEnergy = Math.min(ULT_ENERGY_MAX, source.ultEnergy + 24);
      bountyFloats.push({
        x: koX,
        y: koY - 0.85,
        text: '★ 破擂绝杀! +1',
        color: 0xffd43b,
        scaleMul: 1.44,
      });
      ctx.pushEvent({
        kind: 'knockout',
        team: killerTeam,
        points: 1,
        text: `${source.label}破擂绝杀${victim.label}！${teamLabel} ${teamKillsVal}/${ARENA_BRAWL_KILL_LIMIT}`,
      });
    } else if (victimStreak >= BOUNTY_STREAK_MIN) {
      grantShutdownBounty(source);
      ctx.pushEvent({
        kind: 'knockout',
        team: killerTeam,
        points: 1,
        text: `${source.label}终结${victim.label} · 悬赏+${BOUNTY_SHUTDOWN_ULT}能 · ${teamLabel} ${teamKillsVal}/${ARENA_BRAWL_KILL_LIMIT}`,
      });
    } else {
      const streakTag = source.killStreak >= BOUNTY_STREAK_MIN ? `(${source.killStreak}连杀)` : '';
      ctx.pushEvent({
        kind: 'knockout',
        team: killerTeam,
        points: 1,
        text: `${source.label}击破${victim.label}${streakTag} · ${teamLabel} ${teamKillsVal}/${ARENA_BRAWL_KILL_LIMIT}`,
      });
    }
    if (phase === 'overtime') {
      ctx.tryFinishOtKill();
      return;
    }
    ctx.tryFinishByKills();
    return;
  }

  if (isEightKill(mode)) {
    if (killerTeam === 'red') {
      ctx.addRedKills(1);
    } else {
      ctx.addBlueKills(1);
    }
    const teamKillsVal = killerTeam === 'red' ? ctx.getRedKills() : ctx.getBlueKills();
    const teamLabel = killerTeam === 'red' ? '红' : '蓝';
    if (victimStreak >= BOUNTY_STREAK_MIN) {
      grantShutdownBounty(source);
      ctx.pushEvent({
        kind: 'knockout',
        team: killerTeam,
        text: `${source.label}终结${victim.label} · 悬赏+${BOUNTY_SHUTDOWN_ULT}能 · ${teamLabel} ${teamKillsVal}杀`,
      });
    } else {
      const streakTag = source.killStreak >= BOUNTY_STREAK_MIN ? `(${source.killStreak}连杀)` : '';
      ctx.pushEvent({
        kind: 'knockout',
        team: killerTeam,
        text: `${source.label}击破${victim.label}${streakTag} · ${teamLabel} ${teamKillsVal}杀`,
      });
    }
    if (phase === 'overtime') {
      ctx.tryFinishOtKill();
      return;
    }
    ctx.tryFinishByKills();
    return;
  }

  if (isRoyalPoloMode(mode)) {
    if (killerTeam === 'red') {
      ctx.addRedKills(1);
    } else {
      ctx.addBlueKills(1);
    }
    ctx.pushEvent({
      kind: 'knockout',
      team: killerTeam,
      text: `${source.label}击破${victim.label}（${RESPAWN_SEC}s以多打少）`,
    });
    return;
  }

  if (killerTeam === 'red') {
    ctx.addRedKills(1);
  } else if (killerTeam === 'blue') {
    ctx.addBlueKills(1);
  }

  if (suddenDeath) {
    ctx.pushEvent({
      kind: 'knockout',
      text: `${source.label}击破${victim.label} · 加时定胜负`,
      team: killerTeam,
    });
    ctx.finish(killerTeam, '下次击破');
    return;
  }

  const assist = findAssistSource(marks, victim.id, source.id, killerTeam, now, balls);
  if (assist && assist.team === killerTeam && ASSIST_SCORE > 0) {
    ctx.addScore(killerTeam, ASSIST_SCORE, {
      kind: 'assist',
      team: killerTeam,
      points: ASSIST_SCORE,
      text: `${assist.label}助攻 +${ASSIST_SCORE}`,
    });
  }
  ctx.pushEvent({
    kind: 'knockout',
    team: killerTeam,
    points: 0,
    text: `${source.label}击破${victim.label}（${RESPAWN_SEC}s多打少推坛）`,
  });
}

export function processMatchKnockouts(ctx: KnockoutSessionCtx, hits: readonly CollisionHit[]): void {
  const { balls, mode, phase, now, marks } = ctx;
  for (const hit of hits) {
    if (hit.damage <= 0 || hit.environment) {
      continue;
    }
    marks.push({ victimId: hit.victimId, sourceId: hit.sourceId, at: now });
  }
  if (marks.length > 64) {
    marks.splice(0, marks.length - 64);
  }

  if (phase === 'countdown') {
    for (const ball of balls) {
      if (ball.hp <= 0) {
        ball.hp = ball.maxHp;
      }
    }
    return;
  }

  const seen = new Set<number>();
  for (const hit of hits) {
    const victim = balls.find((ball) => ball.id === hit.victimId);
    if (!victim) {
      continue;
    }
    if (hit.environment) {
      const creditSource =
        isArenaBrawlMode(mode) || isKofDuelMode(mode)
          ? (latestEnemyMarkWithin(marks, balls, victim, now, ARENA_BRAWL_PIT_PUSH_WINDOW_SEC) ??
            nearestOpposingRider(balls, victim))
          : isLargeMapMode(mode)
            ? latestMarkSource(marks, balls, victim.id)
            : null;
      resolveMatchKnockout(ctx, victim, creditSource, seen);
      continue;
    }
    const source = balls.find((ball) => ball.id === hit.sourceId);
    resolveMatchKnockout(ctx, victim, source ?? null, seen);
  }
  for (const ball of balls) {
    if (!ball.inPlay || ball.hp > 0) {
      continue;
    }
    const fallback = isKofDuelMode(mode)
      ? (latestMarkSource(marks, balls, ball.id) ?? nearestOpposingRider(balls, ball))
      : latestMarkSource(marks, balls, ball.id);
    resolveMatchKnockout(ctx, ball, fallback, seen);
  }
}
