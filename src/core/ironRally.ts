import { openActiveRam, openFineTune, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { SPEED_CAP } from './constants';
import { applyHpLoss } from './hpLoss';
import {
  clearRallyBumperSparks,
  createRallyRiderBuff,
  ensureRallyBuff,
  isRallyTacticalHero,
  RALLY_BOOST_PADS,
  RALLY_CHECKPOINTS,
  RALLY_DRAFT_CAP,
  RALLY_DRAFT_CHARGE_SEC,
  RALLY_DRAFT_COS,
  RALLY_DRAFT_MAX_DIST,
  RALLY_DRAFT_MIN_DIST,
  RALLY_FINISH_GRACE_SEC,
  RALLY_GHOST_MAX_POINTS,
  RALLY_GHOST_SAMPLE_SEC,
  RALLY_HUNT_BOOST_ADD,
  RALLY_HUNT_BOOST_CAP,
  RALLY_HUNT_BOOST_CD,
  RALLY_HUNT_BOOST_SEC,
  RALLY_KILL_HEAL,
  RALLY_KILL_SURGE_CAP,
  RALLY_KILL_SURGE_SEC,
  RALLY_KILL_ULT,
  RALLY_LAPS,
  RALLY_LAVA_VENT,
  RALLY_LEADER_CROWN_GAP,
  RALLY_MAX_SPEED_CAP,
  RALLY_MUD_ZONE,
  RALLY_PAD_BOOST_SEC,
  RALLY_PAD_TARGET_SPEED,
  RALLY_PERFECT_START_BOOST_SEC,
  RALLY_PERFECT_START_COS,
  RALLY_PERFECT_START_SPEED,
  RALLY_PERFECT_START_WINDOW_SEC,
  RALLY_REVIVE_DELAY_SEC,
  RALLY_REVIVE_SPEED,
  RALLY_TACTICAL_DRAFT_CAP,
  RALLY_TACTICAL_DRAFT_CHARGE_SEC,
  RALLY_WRONG_WAY_COS,
  RALLY_WRONG_WAY_HOLD_SEC,
  rallyForwardDirAt,
  snapshotRallyBumperSparks,
  takeRallyBumperAudioBallIds,
  tickRallyBumperSparks,
  type IronRallyController,
  type RallyCheckpointDef,
  type RallyFieldSnapshot,
  type RallyFloatTag,
  type RallyGhostPoint,
  type RallyGhostPose,
  type RallyLavaSnapshot,
  type RallyRiderRaceStatus,
  type RallySoundEvent,
} from './ironRallyShared';
import { registerIronRallyModule } from './modeModuleRegistry';
import type { TeamId } from './teamMeta';

export * from './ironRallyShared';

function pointCrossedCheckpoint(
  cp: RallyCheckpointDef,
  prevX: number,
  prevY: number,
  curX: number,
  curY: number,
): boolean {
  const pad = 1.6;
  if (cp.axis === 'x') {
    const inSpan =
      (curY >= cp.minSpan - pad && curY <= cp.maxSpan + pad) ||
      (prevY >= cp.minSpan - pad && prevY <= cp.maxSpan + pad);
    if (!inSpan) {
      return false;
    }
    if (cp.crossDir > 0) {
      return prevX < cp.pos && curX >= cp.pos;
    }
    return prevX > cp.pos && curX <= cp.pos;
  }
  const inSpan =
    (curX >= cp.minSpan - pad && curX <= cp.maxSpan + pad) ||
    (prevX >= cp.minSpan - pad && prevX <= cp.maxSpan + pad);
  if (!inSpan) {
    return false;
  }
  if (cp.crossDir > 0) {
    return prevY < cp.pos && curY >= cp.pos;
  }
  return prevY > cp.pos && curY <= cp.pos;
}

function distToCheckpoint(cp: RallyCheckpointDef, x: number, y: number): number {
  if (cp.axis === 'x') {
    const cy = Math.max(cp.minSpan, Math.min(cp.maxSpan, y));
    return Math.hypot(x - cp.pos, y - cy);
  }
  const cx = Math.max(cp.minSpan, Math.min(cp.maxSpan, x));
  return Math.hypot(x - cx, y - cp.pos);
}

type RiderRaceInternal = {
  ballId: number;
  team: TeamId;
  lap: number;
  nextCpIndex: number;
  lastCpIndex: number;
  passedSteps: number;
  progressScore: number;
  rank: number;
  finished: boolean;
  finishSec: number;
  kills: number;
  prevX: number;
  prevY: number;
  wrongWayHold: number;
  wrongWay: boolean;
};

function interpolateGhostPose(
  ghost: readonly RallyGhostPoint[],
  elapsedSec: number,
): RallyGhostPose | null {
  if (ghost.length < 2 || elapsedSec <= 0) {
    return null;
  }
  const t10 = elapsedSec * 10;
  const first = ghost[0]!;
  const last = ghost[ghost.length - 1]!;
  if (t10 >= last[0]) {
    const rad = (last[3] * Math.PI) / 180;
    return { x: last[1] / 10, y: last[2] / 10, fx: Math.cos(rad), fy: Math.sin(rad), active: false };
  }
  if (t10 <= first[0]) {
    const rad = (first[3] * Math.PI) / 180;
    return { x: first[1] / 10, y: first[2] / 10, fx: Math.cos(rad), fy: Math.sin(rad), active: true };
  }
  let lo = 0;
  let hi = ghost.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (ghost[mid]![0] <= t10) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const a = ghost[lo]!;
  const b = ghost[hi]!;
  const span = Math.max(0.001, b[0] - a[0]);
  const f = Math.max(0, Math.min(1, (t10 - a[0]) / span));
  const x = (a[1] + (b[1] - a[1]) * f) / 10;
  const y = (a[2] + (b[2] - a[2]) * f) / 10;
  let dAng = b[3] - a[3];
  while (dAng > 180) dAng -= 360;
  while (dAng < -180) dAng += 360;
  const rad = ((a[3] + dAng * f) * Math.PI) / 180;
  return { x, y, fx: Math.cos(rad), fy: Math.sin(rad), active: true };
}

export function createIronRallyController(): IronRallyController {
  let riders = new Map<number, RiderRaceInternal>();
  let riderByTeam = new Map<TeamId, RiderRaceInternal>();
  let finishedCount = 0;
  let graceActive = false;
  let graceRemain = 0;
  let lavaClock = 0;
  let lavaBurstVisual = 0;
  let lavaBurstDoneInCycle = false;
  let perfectStartArmed = false;
  let playerLapStartSec = 0;
  let playerBestLapSec: number | null = null;
  let playerLastElapsedSec = 0;
  let ghostSampleAcc = 0;
  let recordedGhost: RallyGhostPoint[] = [];
  let bestGhost: readonly RallyGhostPoint[] = [];
  const pendingSounds: RallySoundEvent[] = [];

  const reset = (roster: readonly BallBody[]): void => {
    clearRallyBumperSparks();
    riders = new Map();
    riderByTeam = new Map();
    finishedCount = 0;
    graceActive = false;
    graceRemain = 0;
    lavaClock = 0;
    lavaBurstVisual = 0;
    lavaBurstDoneInCycle = false;
    perfectStartArmed = false;
    playerLapStartSec = 0;
    playerBestLapSec = null;
    playerLastElapsedSec = 0;
    ghostSampleAcc = 0;
    recordedGhost = [];
    pendingSounds.length = 0;

    for (const ball of roster) {
      ball.rallyBuff = createRallyRiderBuff();
      if (!ball.team) {
        continue;
      }
      const rec: RiderRaceInternal = {
        ballId: ball.id,
        team: ball.team,
        lap: 1,
        nextCpIndex: 1,
        lastCpIndex: 0,
        passedSteps: 0,
        progressScore: 0,
        rank: ball.teamSlot,
        finished: false,
        finishSec: 0,
        kills: 0,
        prevX: ball.x,
        prevY: ball.y,
        wrongWayHold: 0,
        wrongWay: false,
      };
      riders.set(ball.id, rec);
      riderByTeam.set(ball.team, rec);
    }
    updateRankings(roster);
  };

  const updateRankings = (roster: readonly BallBody[]): void => {
    const byId = new Map<number, BallBody>(roster.map((b) => [b.id, b]));
    const list = [...riders.values()];
    for (const rec of list) {
      const ball = byId.get(rec.ballId);
      if (rec.finished) {
        rec.progressScore = RALLY_LAPS * RALLY_CHECKPOINTS.length * 100 + (1000 - rec.finishSec);
      } else if (ball) {
        const nextCp = RALLY_CHECKPOINTS[rec.nextCpIndex] ?? RALLY_CHECKPOINTS[0];
        const dist = distToCheckpoint(nextCp, ball.x, ball.y);
        rec.progressScore = rec.passedSteps * 100 + Math.max(0, 60 - dist);
      }
    }
    list.sort((a, b) => {
      if (a.finished !== b.finished) {
        return a.finished ? -1 : 1;
      }
      if (a.finished && b.finished && a.finishSec !== b.finishSec) {
        return a.finishSec - b.finishSec;
      }
      if (b.progressScore !== a.progressScore) {
        return b.progressScore - a.progressScore;
      }
      if (b.kills !== a.kills) {
        return b.kills - a.kills;
      }
      return a.team === 'red' ? -1 : b.team === 'red' ? 1 : 0;
    });

    const leadGap =
      list.length >= 2 && !list[0].finished
        ? list[0].progressScore - list[1].progressScore
        : 0;

    list.forEach((rec, idx) => {
      rec.rank = idx + 1;
      const ball = byId.get(rec.ballId);
      if (ball?.rallyBuff) {
        ball.rallyBuff.catchupActive = !rec.finished && rec.rank >= 5;
        ball.rallyBuff.isLeaderCrown = !rec.finished && rec.rank === 1 && leadGap >= RALLY_LEADER_CROWN_GAP;
      }
    });
  };

  const tickCountdown = (_dt: number, countdownRemain: number, player: BallBody | null): void => {
    if (!player || countdownRemain > RALLY_PERFECT_START_WINDOW_SEC || countdownRemain < 0) {
      perfectStartArmed = false;
      return;
    }
    const ax = player.hasAim ? player.aimX : player.facingX;
    const ay = player.hasAim ? player.aimY : player.facingY;
    const len = Math.hypot(ax, ay);
    perfectStartArmed = len > 1e-5 && ax / len >= RALLY_PERFECT_START_COS;
  };

  const pushGhostSample = (ball: BallBody, elapsedSec: number): void => {
    if (recordedGhost.length >= RALLY_GHOST_MAX_POINTS) {
      return;
    }
    const angDeg = Math.round((Math.atan2(ball.facingY, ball.facingX) * 180) / Math.PI);
    recordedGhost.push([
      Math.round(elapsedSec * 10),
      Math.round(ball.x * 10),
      Math.round(ball.y * 10),
      angDeg,
    ]);
  };

  const onRaceStart = (roster: readonly BallBody[], player: BallBody | null): RallyFloatTag[] => {
    const floats: RallyFloatTag[] = [];
    for (const ball of roster) {
      const rec = riders.get(ball.id);
      if (rec) {
        rec.prevX = ball.x;
        rec.prevY = ball.y;
      }
    }
    if (player && player.inPlay) {
      recordedGhost = [];
      pushGhostSample(player, 0);
    }
    if (player && player.inPlay && perfectStartArmed) {
      const rb = ensureRallyBuff(player);
      rb.startBoostRemain = RALLY_PERFECT_START_BOOST_SEC;
      player.vx = RALLY_PERFECT_START_SPEED;
      player.vy = 0;
      player.gallopCharge = 0.75;
      openActiveRam(player);
      pendingSounds.push('perfectStart');
      floats.push({
        x: player.x,
        y: player.y - 1.0,
        text: '★ 战马腾跃 · 完美起步!',
        color: 0xfde047,
        scaleMul: 1.32,
      });
    }
    perfectStartArmed = false;
    return floats;
  };

  /** 竞速平衡：击中排名领先于自己的前车时触发追猎提速（让控场/重装英雄干扰收益直接转化为超车优势）。 */
  const applyPostCombatHits = (
    hits: readonly CollisionHit[],
    roster: readonly BallBody[],
    playerId: number,
  ): RallyFloatTag[] => {
    const floats: RallyFloatTag[] = [];
    if (hits.length === 0) {
      return floats;
    }
    const byId = new Map<number, BallBody>(roster.map((b) => [b.id, b]));
    for (const hit of hits) {
      if (hit.damage < 6 || hit.environment || hit.sourceId === hit.victimId) {
        continue;
      }
      const source = byId.get(hit.sourceId);
      const victim = byId.get(hit.victimId);
      if (!source || !victim || !source.inPlay) {
        continue;
      }
      const sRec = riders.get(source.id);
      const vRec = riders.get(victim.id);
      if (!sRec || !vRec || vRec.rank >= sRec.rank) {
        continue;
      }
      const srb = ensureRallyBuff(source);
      if (srb.huntBoostCd > 0) {
        continue;
      }
      srb.huntBoostRemain = RALLY_HUNT_BOOST_SEC;
      srb.huntBoostCd = RALLY_HUNT_BOOST_CD;
      const spd = Math.hypot(source.vx, source.vy);
      if (spd > 0.3 && spd < RALLY_HUNT_BOOST_CAP) {
        const nextSpd = Math.min(RALLY_HUNT_BOOST_CAP, spd + RALLY_HUNT_BOOST_ADD);
        const sc = nextSpd / spd;
        source.vx *= sc;
        source.vy *= sc;
        source.allowOverCap = true;
      }
      if (source.id === playerId) {
        pendingSounds.push('huntBoost');
        floats.push({
          x: source.x,
          y: source.y - 0.9,
          text: '追猎提速!',
          color: 0x67e8f9,
          scaleMul: 1.12,
        });
      }
    }
    return floats;
  };

  const lavaStateOf = (): RallyLavaSnapshot => {
    if (lavaBurstVisual > 0) {
      return {
        x: RALLY_LAVA_VENT.x,
        y: RALLY_LAVA_VENT.y,
        radius: RALLY_LAVA_VENT.radius,
        phase: 'burst',
        remain: lavaBurstVisual,
        total: RALLY_LAVA_VENT.burstVisualSec,
      };
    }
    const untilBurst = RALLY_LAVA_VENT.cycleSec - lavaClock;
    if (untilBurst <= RALLY_LAVA_VENT.warnSec) {
      return {
        x: RALLY_LAVA_VENT.x,
        y: RALLY_LAVA_VENT.y,
        radius: RALLY_LAVA_VENT.radius,
        phase: 'warn',
        remain: Math.max(0, untilBurst),
        total: RALLY_LAVA_VENT.warnSec,
      };
    }
    return {
      x: RALLY_LAVA_VENT.x,
      y: RALLY_LAVA_VENT.y,
      radius: RALLY_LAVA_VENT.radius,
      phase: 'idle',
      remain: Math.max(0, untilBurst - RALLY_LAVA_VENT.warnSec),
      total: RALLY_LAVA_VENT.cycleSec - RALLY_LAVA_VENT.warnSec,
    };
  };

  const tick = (
    dt: number,
    elapsedSec: number,
    roster: readonly BallBody[],
    playerId: number,
  ): {
    hits: CollisionHit[];
    floats: RallyFloatTag[];
    toast: string | null;
    finishedWinner: TeamId | null;
    finishReason: string;
  } => {
    const step = Math.max(0, dt);
    const hits: CollisionHit[] = [];
    const floats: RallyFloatTag[] = [];
    let toast: string | null = null;
    playerLastElapsedSec = elapsedSec;

    // 1. 衰减弹墙火花并收集玩家弹墙音效
    const audioBallIds = takeRallyBumperAudioBallIds();
    if (audioBallIds.length > 0 && audioBallIds.includes(playerId)) {
      pendingSounds.push('bumper');
    }
    tickRallyBumperSparks(step);

    // 2. 熔岩险径喷发调度
    if (lavaBurstVisual > 0) {
      lavaBurstVisual = Math.max(0, lavaBurstVisual - step);
    }
    lavaClock += step;
    if (lavaClock >= RALLY_LAVA_VENT.cycleSec) {
      lavaClock -= RALLY_LAVA_VENT.cycleSec;
      lavaBurstDoneInCycle = false;
    }
    if (!lavaBurstDoneInCycle && lavaClock < 0.25 && elapsedSec >= RALLY_LAVA_VENT.cycleSec - 0.1) {
      lavaBurstDoneInCycle = true;
      lavaBurstVisual = RALLY_LAVA_VENT.burstVisualSec;
      for (const ball of roster) {
        if (!ball.inPlay || ball.invincibleRemain > 0 || ball.phaseRemain > 0 || ball.airborneRemain > 0) {
          continue;
        }
        const d = Math.hypot(ball.x - RALLY_LAVA_VENT.x, ball.y - RALLY_LAVA_VENT.y);
        if (d > RALLY_LAVA_VENT.radius + ball.radius * 0.4) {
          continue;
        }
        const lost = applyHpLoss(ball, RALLY_LAVA_VENT.damage);
        const rb = ensureRallyBuff(ball);
        rb.lavaSlowRemain = RALLY_LAVA_VENT.slowSec;
        if (lost > 0) {
          hits.push({
            victimId: ball.id,
            sourceId: -1,
            victimLabel: ball.label,
            sourceLabel: '熔岩地裂',
            damage: lost,
            knockback: 0,
            relSpeed: 0,
            threshold: 0,
            hitKind: 'skill',
            environment: true,
          });
        }
      }
    }

    // 3. 逐骑更新增益计时、加速带、泥地、尾流、逆行与检查点计圈
    for (const ball of roster) {
      const rb = ensureRallyBuff(ball);
      if (rb.bumperBoostRemain > 0) {
        rb.bumperBoostRemain = Math.max(0, rb.bumperBoostRemain - step);
      }
      if (rb.bumperCd > 0) {
        rb.bumperCd = Math.max(0, rb.bumperCd - step);
      }
      if (rb.padBoostRemain > 0) {
        rb.padBoostRemain = Math.max(0, rb.padBoostRemain - step);
      }
      if (rb.killSurgeRemain > 0) {
        rb.killSurgeRemain = Math.max(0, rb.killSurgeRemain - step);
      }
      if (rb.startBoostRemain > 0) {
        rb.startBoostRemain = Math.max(0, rb.startBoostRemain - step);
      }
      if (rb.mirrorBoostRemain > 0) {
        rb.mirrorBoostRemain = Math.max(0, rb.mirrorBoostRemain - step);
      }
      if (rb.huntBoostRemain > 0) {
        rb.huntBoostRemain = Math.max(0, rb.huntBoostRemain - step);
      }
      if (rb.huntBoostCd > 0) {
        rb.huntBoostCd = Math.max(0, rb.huntBoostCd - step);
      }
      if (rb.lavaSlowRemain > 0) {
        rb.lavaSlowRemain = Math.max(0, rb.lavaSlowRemain - step);
      }

      const rec = riders.get(ball.id);
      if (!ball.inPlay || !rec) {
        rb.mudSlow = false;
        rb.drafting = false;
        rb.draftTime = 0;
        continue;
      }

      // 3a. 泥地区域检测
      rb.mudSlow =
        ball.airborneRemain <= 0 &&
        ball.phaseRemain <= 0 &&
        ball.x >= RALLY_MUD_ZONE.minX &&
        ball.x <= RALLY_MUD_ZONE.maxX &&
        ball.y >= RALLY_MUD_ZONE.minY &&
        ball.y <= RALLY_MUD_ZONE.maxY;

      // 3b. 青岚顺风加速带检测
      for (const pad of RALLY_BOOST_PADS) {
        if (
          ball.x >= pad.minX &&
          ball.x <= pad.maxX &&
          ball.y >= pad.minY &&
          ball.y <= pad.maxY
        ) {
          const spd = Math.hypot(ball.vx, ball.vy);
          const align = spd > 0.2 ? (ball.vx * pad.dirX + ball.vy * pad.dirY) / spd : 1;
          if (align >= 0.2) {
            const wasFresh = rb.padBoostRemain <= 0.1;
            rb.padBoostRemain = RALLY_PAD_BOOST_SEC;
            const targetSpd = Math.min(RALLY_MAX_SPEED_CAP, RALLY_PAD_TARGET_SPEED);
            if (spd < targetSpd) {
              if (spd > 0.2) {
                const s = targetSpd / spd;
                ball.vx *= s;
                ball.vy *= s;
              } else {
                ball.vx = pad.dirX * targetSpd;
                ball.vy = pad.dirY * targetSpd;
              }
            }
            ball.allowOverCap = true;
            openActiveRam(ball);
            if (wasFresh && ball.id === playerId) {
              pendingSounds.push('pad');
              floats.push({ x: ball.x, y: ball.y - 0.9, text: '顺风加速!', color: 0x38bdf8, scaleMul: 1.15 });
            }
          }
          break;
        }
      }

      // 3c. 破风尾流检测（重装/控场系蓄力 0.35s 且上限 9.8，普通高机动系 0.45s / 9.4）
      let behindAny = false;
      const bSpd = Math.hypot(ball.vx, ball.vy);
      if (bSpd >= 2.2) {
        const bDirX = ball.vx / bSpd;
        const bDirY = ball.vy / bSpd;
        for (const other of roster) {
          if (!other.inPlay || other.id === ball.id) {
            continue;
          }
          const dx = other.x - ball.x;
          const dy = other.y - ball.y;
          const dist = Math.hypot(dx, dy);
          if (dist < RALLY_DRAFT_MIN_DIST || dist > RALLY_DRAFT_MAX_DIST) {
            continue;
          }
          const toOtherDot = (dx * bDirX + dy * bDirY) / dist;
          if (toOtherDot < RALLY_DRAFT_COS) {
            continue;
          }
          const oSpd = Math.hypot(other.vx, other.vy);
          if (oSpd > 1.5 && (other.vx * bDirX + other.vy * bDirY) / oSpd > 0.5) {
            behindAny = true;
            break;
          }
        }
      }
      const tacticalDraft = isRallyTacticalHero(ball.hero);
      const draftNeedSec = tacticalDraft ? RALLY_TACTICAL_DRAFT_CHARGE_SEC : RALLY_DRAFT_CHARGE_SEC;
      const draftCap = tacticalDraft ? RALLY_TACTICAL_DRAFT_CAP : RALLY_DRAFT_CAP;
      if (behindAny) {
        rb.draftTime = Math.min(1.5, rb.draftTime + step);
        if (rb.draftTime >= draftNeedSec) {
          rb.drafting = true;
          if (bSpd > 0.5 && bSpd < draftCap) {
            const add = Math.min(draftCap - bSpd, (tacticalDraft ? 2.6 : 2.2) * step);
            const s = (bSpd + add) / bSpd;
            ball.vx *= s;
            ball.vy *= s;
          }
        }
      } else {
        rb.draftTime = Math.max(0, rb.draftTime - step * 2.5);
        rb.drafting = false;
      }

      // 3d. 逆行检测
      const fwd = rallyForwardDirAt(ball.x, ball.y);
      const headingX = bSpd > 0.5 ? ball.vx / bSpd : ball.facingX;
      const headingY = bSpd > 0.5 ? ball.vy / bSpd : ball.facingY;
      const dotFwd = headingX * fwd.x + headingY * fwd.y;
      if (!rec.finished && dotFwd < RALLY_WRONG_WAY_COS) {
        rec.wrongWayHold += step;
        if (rec.wrongWayHold >= RALLY_WRONG_WAY_HOLD_SEC) {
          rec.wrongWay = true;
        }
      } else {
        rec.wrongWayHold = Math.max(0, rec.wrongWayHold - step * 2.5);
        if (rec.wrongWayHold <= 0.05) {
          rec.wrongWay = false;
        }
      }

      // 3e. 严格顺序检查点穿越检测
      if (!rec.finished) {
        const expectedCp = RALLY_CHECKPOINTS[rec.nextCpIndex];
        if (expectedCp && pointCrossedCheckpoint(expectedCp, rec.prevX, rec.prevY, ball.x, ball.y)) {
          rec.lastCpIndex = expectedCp.index;
          rec.passedSteps += 1;
          if (expectedCp.index === 0) {
            // 穿过起终点拱门完成一圈
            if (ball.id === playerId) {
              const lapDur = Math.max(0.1, elapsedSec - playerLapStartSec);
              playerLapStartSec = elapsedSec;
              if (playerBestLapSec === null || lapDur < playerBestLapSec) {
                playerBestLapSec = lapDur;
              }
            }
            if (rec.lap >= RALLY_LAPS) {
              rec.finished = true;
              rec.finishSec = Math.max(0.1, elapsedSec);
              finishedCount += 1;
              if (!graceActive) {
                graceActive = true;
                graceRemain = RALLY_FINISH_GRACE_SEC;
                toast = `${ball.label}率先冲线夺魁！${RALLY_FINISH_GRACE_SEC} 秒收官冲刺开启`;
              }
              if (ball.id === playerId) {
                pushGhostSample(ball, elapsedSec);
                pendingSounds.push('finish');
                floats.push({
                  x: ball.x,
                  y: ball.y - 1.1,
                  text: '★ 冲线完赛!',
                  color: 0xfde047,
                  scaleMul: 1.4,
                });
              }
            } else {
              rec.lap += 1;
              rec.nextCpIndex = 1;
              if (ball.id === playerId) {
                updateRankings(roster);
                pendingSounds.push(rec.lap === RALLY_LAPS ? 'finalLap' : 'lap');
                toast =
                  rec.lap === RALLY_LAPS
                    ? `最后一圈！当前第 ${rec.rank} 名，全速冲刺！`
                    : `第 ${rec.lap}/${RALLY_LAPS} 圈！当前第 ${rec.rank} 名`;
                floats.push({
                  x: ball.x,
                  y: ball.y - 1.0,
                  text: rec.lap === RALLY_LAPS ? '最后一圈!' : `第 ${rec.lap} 圈`,
                  color: 0xfde047,
                  scaleMul: 1.3,
                });
              }
            }
          } else {
            rec.nextCpIndex = (expectedCp.index + 1) % RALLY_CHECKPOINTS.length;
          }
        }
      }

      // 3f. 玩家历史最佳幽灵车轨迹采样（每 0.25s 一帧）
      if (ball.id === playerId && !rec.finished) {
        ghostSampleAcc += step;
        if (ghostSampleAcc >= RALLY_GHOST_SAMPLE_SEC) {
          ghostSampleAcc -= RALLY_GHOST_SAMPLE_SEC;
          pushGhostSample(ball, elapsedSec);
        }
      }

      rec.prevX = ball.x;
      rec.prevY = ball.y;
    }

    updateRankings(roster);

    // 4. 完赛收官倒计时判定
    let finishedWinner: TeamId | null = null;
    let finishReason = '';
    if (graceActive) {
      graceRemain = Math.max(0, graceRemain - step);
      const playerRec = riders.get(playerId);
      const allDone = finishedCount >= riders.size;
      const playerDoneEnough = Boolean(playerRec?.finished) && finishedCount >= 3;
      if (allDone || playerDoneEnough || graceRemain <= 0) {
        const winnerRec = [...riders.values()].find((r) => r.rank === 1);
        finishedWinner = winnerRec?.team ?? 'red';
        finishReason = allDone ? '全员冲线完赛' : '率先完成 3 圈冲线';
      }
    }

    return { hits, floats, toast, finishedWinner, finishReason };
  };

  const handleKnockout = (
    victim: BallBody,
    killer: BallBody | null,
  ): {
    respawnX: number;
    respawnY: number;
    faceX: number;
    faceY: number;
    delaySec: number;
    killerHealed: number;
  } => {
    let killerHealed = 0;
    if (killer && killer.inPlay && killer.id !== victim.id) {
      const kRec = riders.get(killer.id);
      if (kRec) {
        kRec.kills += 1;
      }
      const before = killer.hp;
      killer.hp = Math.min(killer.maxHp, killer.hp + RALLY_KILL_HEAL);
      killerHealed = killer.hp - before;
      killer.ultEnergy = Math.min(100, killer.ultEnergy + RALLY_KILL_ULT);
      const krb = ensureRallyBuff(killer);
      krb.killSurgeRemain = RALLY_KILL_SURGE_SEC;
      const spd = Math.hypot(killer.vx, killer.vy);
      if (spd > 0.3 && spd < RALLY_KILL_SURGE_CAP) {
        const s = Math.min(RALLY_KILL_SURGE_CAP, spd + 2.0) / spd;
        killer.vx *= s;
        killer.vy *= s;
        killer.allowOverCap = true;
      }
    }

    const vRec = riders.get(victim.id);
    const cp = RALLY_CHECKPOINTS[vRec?.lastCpIndex ?? 0] ?? RALLY_CHECKPOINTS[0];
    return {
      respawnX: cp.respawnX,
      respawnY: cp.respawnY,
      faceX: cp.dirX,
      faceY: cp.dirY,
      delaySec: RALLY_REVIVE_DELAY_SEC,
      killerHealed,
    };
  };

  const onRespawned = (ball: BallBody): void => {
    const rec = riders.get(ball.id);
    const cp = RALLY_CHECKPOINTS[rec?.lastCpIndex ?? 0] ?? RALLY_CHECKPOINTS[0];
    ball.x = cp.respawnX;
    ball.y = cp.respawnY;
    ball.facingX = cp.dirX;
    ball.facingY = cp.dirY;
    ball.aimX = cp.dirX;
    ball.aimY = cp.dirY;
    ball.vx = cp.dirX * RALLY_REVIVE_SPEED;
    ball.vy = cp.dirY * RALLY_REVIVE_SPEED;
    ball.gallopCharge = 0.45;
    openFineTune(ball);
    if (rec) {
      rec.prevX = ball.x;
      rec.prevY = ball.y;
      rec.wrongWay = false;
      rec.wrongWayHold = 0;
    }
  };

  const setBestGhost = (ghost: readonly RallyGhostPoint[] | null): void => {
    bestGhost = ghost && ghost.length >= 2 ? ghost.slice(0, RALLY_GHOST_MAX_POINTS) : [];
  };

  const takeSoundEvents = (): RallySoundEvent[] => {
    if (pendingSounds.length === 0) {
      return [];
    }
    const out = pendingSounds.slice();
    pendingSounds.length = 0;
    return out;
  };

  const getPlayerRunTelemetry = (): {
    finishSec: number | null;
    bestLapSec: number | null;
    ghost: RallyGhostPoint[];
  } => {
    const pRec = riderByTeam.get('red');
    return {
      finishSec: pRec?.finished && pRec.finishSec > 0 ? pRec.finishSec : null,
      bestLapSec: playerBestLapSec,
      ghost: recordedGhost.slice(),
    };
  };

  const snapshot = (
    roster: readonly BallBody[],
    playerId: number,
    elapsedSec = playerLastElapsedSec,
  ): RallyFieldSnapshot => {
    const byId = new Map<number, BallBody>(roster.map((b) => [b.id, b]));
    const riderViews: RallyRiderRaceStatus[] = [...riders.values()]
      .sort((a, b) => a.rank - b.rank)
      .map((rec) => {
        const b = byId.get(rec.ballId);
        return {
          ballId: rec.ballId,
          team: rec.team,
          lap: rec.lap,
          nextCpIndex: rec.nextCpIndex,
          lastCpIndex: rec.lastCpIndex,
          passedSteps: rec.passedSteps,
          progressScore: rec.progressScore,
          rank: rec.rank,
          finished: rec.finished,
          finishSec: rec.finishSec,
          kills: rec.kills,
          drafting: Boolean(b?.rallyBuff?.drafting),
          catchupActive: Boolean(b?.rallyBuff?.catchupActive),
          isLeaderCrown: Boolean(b?.rallyBuff?.isLeaderCrown),
        };
      });

    const pRec = riders.get(playerId);
    const pBall = byId.get(playerId);
    return {
      totalLaps: RALLY_LAPS,
      finishedCount,
      graceRemain,
      graceActive,
      lava: lavaStateOf(),
      riders: riderViews,
      bumperSparks: snapshotRallyBumperSparks(),
      playerLap: pRec?.lap ?? 1,
      playerRank: pRec?.rank ?? 1,
      playerNextCpIndex: pRec?.nextCpIndex ?? 1,
      playerWrongWay: Boolean(pRec?.wrongWay),
      playerDrafting: Boolean(pBall?.rallyBuff?.drafting),
      playerCatchup: Boolean(pBall?.rallyBuff?.catchupActive),
      playerPerfectStartReady: perfectStartArmed,
      playerLapSec: Math.max(0, elapsedSec - playerLapStartSec),
      playerBestLapSec,
      playerFinishSec: pRec?.finished && pRec.finishSec > 0 ? pRec.finishSec : null,
      ghostPose: interpolateGhostPose(bestGhost, elapsedSec),
      leaderTeam: riderViews[0]?.team,
    };
  };

  const rankOf = (team: TeamId): number => riderByTeam.get(team)?.rank ?? 8;

  const riderStatusOf = (team: TeamId): RallyRiderRaceStatus | undefined => {
    const rec = riderByTeam.get(team);
    if (!rec) {
      return undefined;
    }
    return {
      ballId: rec.ballId,
      team: rec.team,
      lap: rec.lap,
      nextCpIndex: rec.nextCpIndex,
      lastCpIndex: rec.lastCpIndex,
      passedSteps: rec.passedSteps,
      progressScore: rec.progressScore,
      rank: rec.rank,
      finished: rec.finished,
      finishSec: rec.finishSec,
      kills: rec.kills,
      drafting: false,
      catchupActive: rec.rank >= 5 && !rec.finished,
      isLeaderCrown: rec.rank === 1 && !rec.finished,
    };
  };

  const leaderTeam = (): TeamId | undefined => {
    for (const r of riders.values()) {
      if (r.rank === 1) {
        return r.team;
      }
    }
    return undefined;
  };

  return {
    reset,
    tickCountdown,
    onRaceStart,
    applyPostCombatHits,
    tick,
    handleKnockout,
    onRespawned,
    setBestGhost,
    takeSoundEvents,
    getPlayerRunTelemetry,
    snapshot,
    rankOf,
    riderStatusOf,
    leaderTeam,
  };
}

/** 仅供外部校验：竞速模式基础移速常数检查 */
export const RALLY_BASE_SPEED_REF = SPEED_CAP;

registerIronRallyModule({ createController: createIronRallyController });
