import { nextRandom } from './rng';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import type { BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import type { TeamId } from './teamMeta';
import { gainUltEnergy } from './ultEnergy';
import {
  BOMB_TAG_BLAST_PUSH,
  BOMB_TAG_BLAST_RADIUS,
  BOMB_TAG_CLUTCH_MIN_FUSE_SEC,
  BOMB_TAG_CLUTCH_THRESHOLD_SEC,
  BOMB_TAG_CLUTCH_ULT_BONUS,
  BOMB_TAG_GRACE_SEC,
  BOMB_TAG_HAZARD_FUSE_RATE,
  BOMB_TAG_HAZARD_PUSH_ACCEL,
  BOMB_TAG_PASS_IMMUNE_SEC,
  BOMB_TAG_PASS_SEPARATION_SPEED,
  BOMB_TAG_PASS_ULT_BONUS,
  BOMB_TAG_PEEL_PUSH_SPEED,
  BOMB_TAG_REGEN_PER_SEC,
  bombTagSafeRectForEliminated,
  createBombTagRiderState,
  ensureBombTagState,
  type BombTagBannerEvent,
  type BombTagBlastFx,
  type BombTagBombSnapshot,
  type BombTagBotContext,
  type BombTagController,
  type BombTagFloatEvent,
  type BombTagKnockoutEvent,
  type BombTagPassFx,
  type BombTagSafeRect,
  type BombTagSnapshot,
  type BombTagSoundEvent,
  type BombTagStanding,
  type BombTagTickResult,
} from './bombTagShared';

type ActiveBomb = {
  id: number;
  holderId: number;
  fuseRemain: number;
  fuseTotal: number;
  lastTickMark: number;
};

const PASS_FX_LIFE = 0.42;
const BLAST_FX_LIFE = 0.78;
const CONTACT_TOUCH_PAD = 0.16;
const HAZARD_WARN_ICD = 1.25;

function fuseDurationForAlive(aliveCount: number): number {
  if (aliveCount >= 7) {
    return 11.0;
  }
  if (aliveCount >= 5) {
    return 10.0;
  }
  if (aliveCount === 4) {
    return 9.5;
  }
  if (aliveCount === 3) {
    return 9.0;
  }
  return 8.5;
}

function bombCountForAlive(aliveCount: number): number {
  return aliveCount >= 6 ? 2 : 1;
}

function isOutsideRect(ball: BallBody, rect: BombTagSafeRect): boolean {
  if (!rect.active) {
    return false;
  }
  return (
    ball.x - ball.radius < rect.minX ||
    ball.x + ball.radius > rect.maxX ||
    ball.y - ball.radius < rect.minY ||
    ball.y + ball.radius > rect.maxY
  );
}

/** 炙弹传劫（热山芋狂飙 · 8 人同屏高压甩锅淘汰）局内控制器 */
export function createBombTagController(random: () => number = nextRandom): BombTagController {
  let round = 0;
  let roundPhase: 'grace' | 'ticking' = 'grace';
  let graceRemain = BOMB_TAG_GRACE_SEC;
  let nextBombId = 1;
  let nextFxId = 1;
  let bombs: ActiveBomb[] = [];
  let passes: BombTagPassFx[] = [];
  let blasts: BombTagBlastFx[] = [];
  let lastIgnitedIds = new Set<number>();
  let safeRect: BombTagSafeRect = bombTagSafeRectForEliminated(0);
  const hazardWarnCd = new Map<number, number>();
  const eliminatedRankByTeam = new Map<TeamId, number>();
  const passCountByTeam = new Map<TeamId, number>();
  let totalCount = 8;

  const syncRiderBombFlags = (roster: readonly BallBody[]): void => {
    const byHolder = new Map<number, ActiveBomb>();
    for (const b of bombs) {
      byHolder.set(b.holderId, b);
    }
    for (const ball of roster) {
      const st = ensureBombTagState(ball);
      const held = byHolder.get(ball.id);
      if (held && ball.inPlay && !st.eliminated) {
        st.holdingBomb = true;
        st.bombId = held.id;
        st.fuseRemain = held.fuseRemain;
        st.fuseTotal = held.fuseTotal;
      } else {
        st.holdingBomb = false;
        st.bombId = 0;
        st.fuseRemain = 0;
        st.fuseTotal = 0;
      }
      if (ball.team) {
        passCountByTeam.set(ball.team, st.passCount);
      }
    }
  };

  const reset = (roster: readonly BallBody[]): void => {
    round = 0;
    roundPhase = 'grace';
    graceRemain = BOMB_TAG_GRACE_SEC;
    nextBombId = 1;
    nextFxId = 1;
    bombs = [];
    passes = [];
    blasts = [];
    lastIgnitedIds = new Set();
    safeRect = bombTagSafeRectForEliminated(0);
    hazardWarnCd.clear();
    eliminatedRankByTeam.clear();
    passCountByTeam.clear();
    totalCount = Math.max(2, roster.length);
    for (const ball of roster) {
      ball.bombTag = createBombTagRiderState();
      if (ball.team) {
        passCountByTeam.set(ball.team, 0);
      }
    }
  };

  const aliveRidersOf = (roster: readonly BallBody[]): BallBody[] =>
    roster.filter((b) => b.inPlay && !ensureBombTagState(b).eliminated);

  const canReceiveBomb = (target: BallBody, requirePhysical: boolean): boolean => {
    const st = ensureBombTagState(target);
    if (!target.inPlay || st.eliminated || st.holdingBomb) {
      return false;
    }
    if (st.passImmuneRemain > 1e-4 || target.invincibleRemain > 1e-4) {
      return false;
    }
    if (requirePhysical && (target.airborneRemain > 1e-4 || target.phaseRemain > 1e-4)) {
      return false;
    }
    return true;
  };

  const computeStandings = (roster: readonly BallBody[]): BombTagStanding[] => {
    const alive: BombTagStanding[] = [];
    const out: BombTagStanding[] = [];
    for (const ball of roster) {
      const team: TeamId = ball.team ?? 'red';
      const st = ensureBombTagState(ball);
      const item: BombTagStanding = {
        team,
        ballId: ball.id,
        label: ball.label,
        eliminated: st.eliminated,
        rank: st.eliminated ? Math.max(1, st.eliminationRank) : 1,
        passCount: st.passCount,
        clutchPassCount: st.clutchPassCount,
        survivedSec: st.survivedSec,
        holdingBomb: st.holdingBomb,
      };
      if (st.eliminated) {
        out.push(item);
      } else {
        alive.push(item);
      }
    }
    alive.sort((a, b) => {
      if (a.holdingBomb !== b.holdingBomb) {
        return a.holdingBomb ? 1 : -1;
      }
      if (b.passCount !== a.passCount) {
        return b.passCount - a.passCount;
      }
      if (b.clutchPassCount !== a.clutchPassCount) {
        return b.clutchPassCount - a.clutchPassCount;
      }
      return a.team === 'red' ? -1 : b.team === 'red' ? 1 : a.ballId - b.ballId;
    });
    for (let i = 0; i < alive.length; i += 1) {
      alive[i]!.rank = i + 1;
    }
    out.sort((a, b) => a.rank - b.rank);
    return [...alive, ...out];
  };

  const igniteRound = (
    roster: readonly BallBody[],
    rookieProtect: boolean,
    floats: BombTagFloatEvent[],
    banners: BombTagBannerEvent[],
    sounds: BombTagSoundEvent[],
  ): void => {
    const alive = aliveRidersOf(roster);
    if (alive.length <= 1) {
      return;
    }
    round += 1;
    roundPhase = 'ticking';
    const want = Math.min(bombCountForAlive(alive.length), Math.max(1, alive.length - 1));
    const fuse = fuseDurationForAlive(alive.length);
    const pool = alive.slice();
    // 尽量避免同一骑手连续两轮开局被随机点名；首胜保护第 1 轮先让玩家当逃生者看清规则
    const preferred = pool.filter((b) => {
      if (rookieProtect && round === 1 && b.team === 'red') {
        return false;
      }
      return !lastIgnitedIds.has(b.id);
    });
    const picked: BallBody[] = [];
    const pickFrom = (src: BallBody[]): void => {
      const copy = src.slice();
      while (picked.length < want && copy.length > 0) {
        const idx = Math.floor(Math.max(0, Math.min(0.999999, random())) * copy.length);
        const chosen = copy.splice(idx, 1)[0]!;
        if (!picked.some((p) => p.id === chosen.id)) {
          picked.push(chosen);
        }
      }
    };
    pickFrom(preferred);
    if (picked.length < want) {
      pickFrom(pool.filter((b) => !picked.some((p) => p.id === b.id)));
    }
    lastIgnitedIds = new Set(picked.map((b) => b.id));
    bombs = picked.map((holder) => ({
      id: nextBombId++,
      holderId: holder.id,
      fuseRemain: fuse,
      fuseTotal: fuse,
      lastTickMark: Math.ceil(fuse),
    }));
    syncRiderBombFlags(roster);
    sounds.push('ignite');
    for (const h of picked) {
      floats.push({
        x: h.x,
        y: h.y - 0.85,
        text: '🔥 火冠锁定!',
        color: 0xff6b2b,
        scaleMul: 1.28,
      });
    }
    const names = picked.map((h) => h.label).join('、');
    banners.push({
      text: `🔥 第 ${round} 轮引燃（${want} 枚炙弹 · ${fuse.toFixed(0)}s）→ 锁定【${names}】！`,
      team: picked[0]?.team ?? 'red',
    });
  };

  const transferBomb = (
    bomb: ActiveBomb,
    from: BallBody,
    to: BallBody,
    floats: BombTagFloatEvent[],
    sounds: BombTagSoundEvent[],
  ): void => {
    const fromSt = ensureBombTagState(from);
    const toSt = ensureBombTagState(to);
    const clutch = bomb.fuseRemain <= BOMB_TAG_CLUTCH_THRESHOLD_SEC;
    if (clutch) {
      bomb.fuseRemain = Math.max(bomb.fuseRemain, BOMB_TAG_CLUTCH_MIN_FUSE_SEC);
      bomb.lastTickMark = Math.ceil(bomb.fuseRemain);
      fromSt.clutchPassCount += 1;
    }
    bomb.holderId = to.id;
    fromSt.holdingBomb = false;
    fromSt.bombId = 0;
    fromSt.fuseRemain = 0;
    fromSt.fuseTotal = 0;
    fromSt.passImmuneRemain = BOMB_TAG_PASS_IMMUNE_SEC;
    fromSt.passCount += 1;

    toSt.holdingBomb = true;
    toSt.bombId = bomb.id;
    toSt.fuseRemain = bomb.fuseRemain;
    toSt.fuseTotal = bomb.fuseTotal;

    gainUltEnergy(from, clutch ? BOMB_TAG_CLUTCH_ULT_BONUS : BOMB_TAG_PASS_ULT_BONUS);

    // 拍肩甩锅清脆弹开，防止两人黏在一起反复擦边
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    const nx = dist > 1e-5 ? dx / dist : from.facingX || 1;
    const ny = dist > 1e-5 ? dy / dist : from.facingY || 0;
    from.vx = -nx * BOMB_TAG_PASS_SEPARATION_SPEED;
    from.vy = -ny * BOMB_TAG_PASS_SEPARATION_SPEED;
    to.vx = nx * (BOMB_TAG_PASS_SEPARATION_SPEED * 0.92);
    to.vy = ny * (BOMB_TAG_PASS_SEPARATION_SPEED * 0.92);
    from.allowOverCap = true;
    to.allowOverCap = true;

    passes.push({
      id: nextFxId++,
      fromX: from.x,
      fromY: from.y,
      toX: to.x,
      toY: to.y,
      clutch,
      remain: PASS_FX_LIFE,
      life: PASS_FX_LIFE,
    });
    floats.push({
      x: (from.x + to.x) * 0.5,
      y: (from.y + to.y) * 0.5 - 0.7,
      text: clutch ? '⚡ 惊险甩锅!' : '🔥 甩锅!',
      color: clutch ? 0xffd43b : 0xff7b29,
      scaleMul: clutch ? 1.42 : 1.18,
    });
    sounds.push(clutch ? 'clutchPass' : 'pass');
  };

  const tick = (
    dt: number,
    roster: readonly BallBody[],
    hits: readonly CollisionHit[],
    contactPairs: readonly [number, number][],
    elapsedSec: number,
    opts?: { rookieProtect?: boolean },
  ): BombTagTickResult => {
    const step = Math.max(0, dt);
    const floats: BombTagFloatEvent[] = [];
    const banners: BombTagBannerEvent[] = [];
    const knockouts: BombTagKnockoutEvent[] = [];
    const sounds: BombTagSoundEvent[] = [];
    const rookieProtect = Boolean(opts?.rookieProtect);

    // 更新传递弧光与爆炸余波寿命
    for (let i = passes.length - 1; i >= 0; i -= 1) {
      passes[i]!.remain -= step;
      if (passes[i]!.remain <= 0) {
        passes.splice(i, 1);
      }
    }
    for (let i = blasts.length - 1; i >= 0; i -= 1) {
      blasts[i]!.remain -= step;
      if (blasts[i]!.remain <= 0) {
        blasts.splice(i, 1);
      }
    }

    const eliminatedCount = roster.filter((b) => ensureBombTagState(b).eliminated).length;
    safeRect = bombTagSafeRectForEliminated(eliminatedCount);

    const byId = new Map<number, BallBody>();
    for (const ball of roster) {
      byId.set(ball.id, ball);
      const st = ensureBombTagState(ball);
      if (!ball.inPlay || st.eliminated) {
        continue;
      }
      st.survivedSec = elapsedSec;
      if (st.passImmuneRemain > 0) {
        st.passImmuneRemain = Math.max(0, st.passImmuneRemain - step);
      }
      // 温和自然回血：保证血条保持可读，普攻/技能不会造成非爆炸致死
      if (ball.hp < ball.maxHp) {
        ball.hp = Math.min(ball.maxHp, ball.hp + BOMB_TAG_REGEN_PER_SEC * step);
      }
      const prevWarn = hazardWarnCd.get(ball.id) ?? 0;
      if (prevWarn > 0) {
        hazardWarnCd.set(ball.id, Math.max(0, prevWarn - step));
      }
      if (isOutsideRect(ball, safeRect)) {
        const cx = MAP_WIDTH / 2;
        const cy = MAP_HEIGHT / 2;
        const dx = cx - ball.x;
        const dy = cy - ball.y;
        const d = Math.hypot(dx, dy);
        if (d > 1e-5) {
          ball.vx += (dx / d) * BOMB_TAG_HAZARD_PUSH_ACCEL * step;
          ball.vy += (dy / d) * BOMB_TAG_HAZARD_PUSH_ACCEL * step;
        }
        if ((hazardWarnCd.get(ball.id) ?? 0) <= 0) {
          hazardWarnCd.set(ball.id, HAZARD_WARN_ICD);
          floats.push({
            x: ball.x,
            y: ball.y - 0.75,
            text: st.holdingBomb ? '🔥 焰边引信加速!' : '🔥 远离焰边!',
            color: 0xff5722,
            scaleMul: 1.05,
          });
        }
      }
    }

    const aliveNow = aliveRidersOf(roster);
    if (aliveNow.length <= 1) {
      syncRiderBombFlags(roster);
      return {
        ended: true,
        winnerTeam: aliveNow[0]?.team ?? 'red',
        floats,
        banners,
        knockouts,
        sounds,
      };
    }

    // 1) 缓冲期 -> 自动引燃新一轮火药冠
    if (roundPhase === 'grace') {
      graceRemain = Math.max(0, graceRemain - step);
      if (graceRemain <= 1e-4) {
        igniteRound(roster, rookieProtect, floats, banners, sounds);
      }
      syncRiderBombFlags(roster);
      return { ended: false, winnerTeam: null, floats, banners, knockouts, sounds };
    }

    // 2) 传弹判定 A：持弹者通过技能或枪尖命中逃生者 -> 立即隔空/贴脸传弹；逃生者命中持弹者 -> 额外击退剥离
    const passedBombIds = new Set<number>();
    for (const hit of hits) {
      const src = byId.get(hit.sourceId);
      const vic = byId.get(hit.victimId);
      if (!src || !vic || src.id === vic.id) {
        continue;
      }
      const srcSt = ensureBombTagState(src);
      const vicSt = ensureBombTagState(vic);
      if (srcSt.holdingBomb && !passedBombIds.has(srcSt.bombId) && canReceiveBomb(vic, false)) {
        const bomb = bombs.find((b) => b.id === srcSt.bombId && b.holderId === src.id);
        if (bomb) {
          transferBomb(bomb, src, vic, floats, sounds);
          passedBombIds.add(bomb.id);
        }
      } else if (!srcSt.holdingBomb && vicSt.holdingBomb && vic.inPlay) {
        // 逃生者成功反制命中持弹者：额外强力推退，放大控场/击退技能价值
        const dx = vic.x - src.x;
        const dy = vic.y - src.y;
        const d = Math.hypot(dx, dy);
        if (d > 1e-5) {
          vic.vx += (dx / d) * BOMB_TAG_PEEL_PUSH_SPEED;
          vic.vy += (dy / d) * BOMB_TAG_PEEL_PUSH_SPEED;
          vic.allowOverCap = true;
        }
      }
    }

    // 3) 传弹判定 B：物理接触碰撞（含 sub-step contactPairs 与贴身兜底）
    const candidatePairs: Array<[BallBody, BallBody]> = [];
    const seenPair = new Set<string>();
    const pushPair = (a: BallBody, b: BallBody): void => {
      const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
      if (seenPair.has(key)) {
        return;
      }
      seenPair.add(key);
      candidatePairs.push([a, b]);
    };
    for (const [idA, idB] of contactPairs) {
      const a = byId.get(idA);
      const b = byId.get(idB);
      if (a && b) {
        pushPair(a, b);
      }
    }
    for (const bomb of bombs) {
      if (passedBombIds.has(bomb.id)) {
        continue;
      }
      const holder = byId.get(bomb.holderId);
      if (!holder || !holder.inPlay || holder.airborneRemain > 1e-4 || holder.phaseRemain > 1e-4) {
        continue;
      }
      for (const other of aliveNow) {
        if (other.id === holder.id) {
          continue;
        }
        const dist = Math.hypot(other.x - holder.x, other.y - holder.y);
        if (dist <= holder.radius + other.radius + CONTACT_TOUCH_PAD) {
          pushPair(holder, other);
        }
      }
    }

    for (const [a, b] of candidatePairs) {
      const stA = ensureBombTagState(a);
      const stB = ensureBombTagState(b);
      if (stA.holdingBomb && !stB.holdingBomb && !passedBombIds.has(stA.bombId)) {
        if (canReceiveBomb(b, true) && a.airborneRemain <= 1e-4 && a.phaseRemain <= 1e-4) {
          const bomb = bombs.find((item) => item.id === stA.bombId && item.holderId === a.id);
          if (bomb) {
            transferBomb(bomb, a, b, floats, sounds);
            passedBombIds.add(bomb.id);
          }
        }
      } else if (stB.holdingBomb && !stA.holdingBomb && !passedBombIds.has(stB.bombId)) {
        if (canReceiveBomb(a, true) && b.airborneRemain <= 1e-4 && b.phaseRemain <= 1e-4) {
          const bomb = bombs.find((item) => item.id === stB.bombId && item.holderId === b.id);
          if (bomb) {
            transferBomb(bomb, b, a, floats, sounds);
            passedBombIds.add(bomb.id);
          }
        }
      }
    }

    // 4) 引信倒计时推进与爆破淘汰
    const exploded: ActiveBomb[] = [];
    for (const bomb of bombs) {
      const holder = byId.get(bomb.holderId);
      if (!holder || !holder.inPlay || ensureBombTagState(holder).eliminated) {
        exploded.push(bomb);
        continue;
      }
      const fuseRate = isOutsideRect(holder, safeRect) ? BOMB_TAG_HAZARD_FUSE_RATE : 1;
      bomb.fuseRemain = Math.max(0, bomb.fuseRemain - step * fuseRate);

      // 最后 3 秒滴答警示音（越近 0 越急促）
      if (bomb.fuseRemain > 0 && bomb.fuseRemain <= 3.0) {
        const mark = bomb.fuseRemain <= 1.2 ? Math.ceil(bomb.fuseRemain * 2) : Math.ceil(bomb.fuseRemain);
        if (mark < bomb.lastTickMark) {
          bomb.lastTickMark = mark;
          sounds.push(bomb.fuseRemain <= 1.5 ? 'tickUrgent' : 'tick');
        }
      }
      if (bomb.fuseRemain <= 1e-4) {
        exploded.push(bomb);
      }
    }

    let playerEliminatedNow = false;
    if (exploded.length > 0) {
      const explodedIds = new Set(exploded.map((b) => b.id));
      bombs = bombs.filter((b) => !explodedIds.has(b.id));

      for (const bomb of exploded) {
        const victim = byId.get(bomb.holderId);
        if (!victim || ensureBombTagState(victim).eliminated) {
          continue;
        }
        const aliveBefore = aliveRidersOf(roster).length;
        const vst = ensureBombTagState(victim);
        vst.holdingBomb = false;
        vst.bombId = 0;
        vst.fuseRemain = 0;
        vst.fuseTotal = 0;
        vst.eliminated = true;
        vst.eliminationRank = aliveBefore;
        victim.hp = 0;
        victim.inPlay = false;
        victim.vx = 0;
        victim.vy = 0;
        const vTeam: TeamId = victim.team ?? 'red';
        eliminatedRankByTeam.set(vTeam, aliveBefore);
        if (vTeam === 'red') {
          playerEliminatedNow = true;
        }

        // 震飞周身围观骑手（纯粹物理冲击，不致死）
        for (const other of roster) {
          if (!other.inPlay || other.id === victim.id || ensureBombTagState(other).eliminated) {
            continue;
          }
          const dx = other.x - victim.x;
          const dy = other.y - victim.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= BOMB_TAG_BLAST_RADIUS) {
            const nx = dist > 1e-5 ? dx / dist : 1;
            const ny = dist > 1e-5 ? dy / dist : 0;
            const falloff = 1 - (dist / BOMB_TAG_BLAST_RADIUS) * 0.4;
            other.vx = nx * BOMB_TAG_BLAST_PUSH * falloff;
            other.vy = ny * BOMB_TAG_BLAST_PUSH * falloff;
            other.allowOverCap = true;
          }
        }

        blasts.push({
          id: nextFxId++,
          x: victim.x,
          y: victim.y,
          radius: BOMB_TAG_BLAST_RADIUS,
          victimTeam: vTeam,
          remain: BLAST_FX_LIFE,
          life: BLAST_FX_LIFE,
        });
        knockouts.push({
          victimId: victim.id,
          victimTeam: vTeam,
          victimLabel: victim.label,
          x: victim.x,
          y: victim.y,
          rank: aliveBefore,
        });
        floats.push({
          x: victim.x,
          y: victim.y - 0.6,
          text: `💥 轰爆淘汰 #${aliveBefore}`,
          color: 0xff3b30,
          scaleMul: 1.5,
        });
        const remainAfter = aliveRidersOf(roster).length;
        banners.push({
          text:
            remainAfter <= 1
              ? `💥 【${victim.label}】火冠引爆淘汰！胜负已定！`
              : `💥 【${victim.label}】引爆淘汰（第 ${aliveBefore} 名）· 剩余 ${remainAfter} 骑！`,
          team: vTeam,
        });
        sounds.push('explode');
      }

      const newElimCount = roster.filter((b) => ensureBombTagState(b).eliminated).length;
      const nextSafe = bombTagSafeRectForEliminated(newElimCount);
      if (nextSafe.stage > safeRect.stage && aliveRidersOf(roster).length > 1) {
        banners.push({
          text: `🔥 烈焰边界收缩（阶段 ${nextSafe.stage}）！贴边将加速引信燃烧！`,
          team: 'red',
        });
      }
      safeRect = nextSafe;
    }

    syncRiderBombFlags(roster);
    const remainAlive = aliveRidersOf(roster);
    if (remainAlive.length <= 1 || playerEliminatedNow) {
      const standings = computeStandings(roster);
      const topTeam = standings[0]?.team ?? remainAlive[0]?.team ?? 'red';
      return {
        ended: true,
        winnerTeam: topTeam,
        floats,
        banners,
        knockouts,
        sounds,
      };
    }

    if (bombs.length === 0) {
      roundPhase = 'grace';
      graceRemain = BOMB_TAG_GRACE_SEC;
    }

    return { ended: false, winnerTeam: null, floats, banners, knockouts, sounds };
  };

  const snapshot = (roster: readonly BallBody[]): BombTagSnapshot => {
    const byId = new Map<number, BallBody>();
    for (const b of roster) {
      byId.set(b.id, b);
    }
    const bombSnaps: BombTagBombSnapshot[] = [];
    let minFuse = Number.POSITIVE_INFINITY;
    for (const bomb of bombs) {
      const h = byId.get(bomb.holderId);
      if (!h || !h.inPlay) {
        continue;
      }
      minFuse = Math.min(minFuse, bomb.fuseRemain);
      bombSnaps.push({
        id: bomb.id,
        holderId: h.id,
        holderTeam: h.team ?? 'red',
        holderLabel: h.label,
        x: h.x,
        y: h.y,
        fuseRemain: bomb.fuseRemain,
        fuseTotal: bomb.fuseTotal,
        urgent: bomb.fuseRemain <= 2.8,
      });
    }
    const standings = computeStandings(roster);
    const player = roster.find((b) => b.team === 'red');
    const pSt = player ? ensureBombTagState(player) : createBombTagRiderState();
    const pStanding = standings.find((s) => s.team === 'red');
    const aliveCount = aliveRidersOf(roster).length;
    return {
      round,
      roundPhase,
      graceRemain,
      aliveCount,
      totalCount,
      playerRank: pStanding?.rank ?? Math.max(1, aliveCount),
      playerHoldingBomb: pSt.holdingBomb,
      playerFuseRemain: pSt.fuseRemain,
      playerFuseTotal: pSt.fuseTotal,
      playerPassImmuneRemain: pSt.passImmuneRemain,
      playerPassCount: pSt.passCount,
      playerClutchCount: pSt.clutchPassCount,
      playerEliminated: pSt.eliminated,
      minFuseRemain: Number.isFinite(minFuse) ? minFuse : 0,
      bombs: bombSnaps,
      safeRect: { ...safeRect },
      passes: passes.map((p) => ({ ...p })),
      blasts: blasts.map((b) => ({ ...b })),
      standings,
    };
  };

  const toBotContext = (roster: readonly BallBody[]): BombTagBotContext => {
    const byId = new Map<number, BallBody>();
    for (const b of roster) {
      byId.set(b.id, b);
    }
    const list: Array<{ holderId: number; x: number; y: number; fuseRemain: number }> = [];
    for (const bomb of bombs) {
      const h = byId.get(bomb.holderId);
      if (h && h.inPlay) {
        list.push({ holderId: h.id, x: h.x, y: h.y, fuseRemain: bomb.fuseRemain });
      }
    }
    return {
      roundPhase,
      bombs: list,
      safeRect: { ...safeRect },
    };
  };

  return {
    reset,
    tick,
    snapshot,
    toBotContext,
    isTeamEliminated(team) {
      return eliminatedRankByTeam.has(team);
    },
    placementOf(team) {
      return eliminatedRankByTeam.get(team) ?? 1;
    },
    passCountOf(team) {
      return passCountByTeam.get(team) ?? 0;
    },
  };
}
