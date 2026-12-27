import { nextRandom } from './rng';
import { openFineTune, type BallBody } from './ballBody';
import { spearAimDir, spearTipPos } from './collisionDamage';
import {
  EIGHT_KILL_POST_RADIUS,
  LEFT_JOUST_POST,
  MAP_HEIGHT,
  MAP_WIDTH,
  RIGHT_JOUST_POST,
} from './constants';
import { registerRingTiltModule } from './modeModuleRegistry';
import {
  clearNonCombatSkillHandler,
  registerNonCombatSkillHandler,
  type NonCombatSkillCastEvent,
  type NonCombatSkillHandler,
} from './nonCombatHooks';
import {
  createRingTiltRiderBuff,
  RING_TILT_BULLSEYE_COS,
  RING_TILT_BULLSEYE_OFFSET,
  RING_TILT_DRIFT_COS,
  RING_TILT_FINALE_RINGS,
  RING_TILT_FINALE_SEC,
  RING_TILT_KILL_BONUS_SCORE,
  RING_TILT_KILL_HEAL,
  RING_TILT_KILL_ULT,
  RING_TILT_MAX_SPEED_CAP,
  RING_TILT_MIN_SPEED,
  RING_TILT_PASS_COS,
  RING_TILT_REVIVE_DELAY_SEC,
  RING_TILT_ROYAL_INTERVAL_SEC,
  RING_TILT_ROYAL_WARN_SEC,
  RING_TILT_SPAWNS,
  RING_TILT_STREAK_WINDOW_SEC,
  RING_TILT_TARGET_RINGS,
  RING_TILT_VICTIM_LOSE_SCORE,
  ringTiltStreakMul,
  type RingTiltBotContext,
  type RingTiltController,
  type RingTiltFloatTag,
  type RingTiltSnapshot,
  type RingTiltSoundEvent,
  type TiltRibbonBurstSnap,
  type TiltRiderStatus,
  type TiltRingKind,
} from './ringTiltShared';
import { teamMetaOf, type TeamId } from './teamMeta';
import { gainUltEnergy } from './ultEnergy';

export * from './ringTiltShared';

const EPS = 1e-8;
const BASE_RING_RADIUS = 1.2;
const ROYAL_RING_RADIUS = 1.38;

type RingInternal = {
  id: number;
  kind: TiltRingKind;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  radius: number;
  basePoints: number;
  bidirectional: boolean;
  gilded: boolean;
  arcGroupId: number;
  arcOrder: number;
  wobbleRemain: number;
  age: number;
  orbitPhase: number;
  orbitCenterX: number;
  orbitCenterY: number;
  orbitRx: number;
  orbitRy: number;
  orbitSpeed: number;
};

type RiderInternal = {
  ballId: number;
  team: TeamId;
  score: number;
  rings: number;
  bullseyes: number;
  driftTilts: number;
  arcSweeps: number;
  streak: number;
  streakRemain: number;
  maxStreak: number;
  kills: number;
  rank: number;
  prevTipX: number;
  prevTipY: number;
  hasPrevTip: boolean;
  arcHits: Map<number, number>;
  backWobbleIcd: Map<number, number>;
};

type BurstInternal = {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  color: number;
  bullseye: boolean;
  drift: boolean;
  remain: number;
  life: number;
};

type RoyalWarnInternal = {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  remain: number;
  total: number;
};

type ArcPreset = ReadonlyArray<{ x: number; y: number; dx: number; dy: number }>;

const CX = MAP_WIDTH * 0.5;
const CY = MAP_HEIGHT * 0.5;

/** 6 组贴合场地与双折返桩的优雅弧线三连环预设 */
const RIBBON_ARC_PRESETS: readonly ArcPreset[] = [
  // 北弧顺时针
  [
    { x: 11.5, y: 5.2, dx: 0.94, dy: -0.34 },
    { x: CX, y: 3.8, dx: 1, dy: 0 },
    { x: MAP_WIDTH - 11.5, y: 5.2, dx: 0.94, dy: 0.34 },
  ],
  // 南弧逆时针
  [
    { x: MAP_WIDTH - 11.5, y: MAP_HEIGHT - 5.2, dx: -0.94, dy: 0.34 },
    { x: CX, y: MAP_HEIGHT - 3.8, dx: -1, dy: 0 },
    { x: 11.5, y: MAP_HEIGHT - 5.2, dx: -0.94, dy: -0.34 },
  ],
  // 左折返桩外切弯
  [
    { x: 8.2, y: 10.2, dx: 0.3, dy: -0.95 },
    { x: 11.4, y: 3.6, dx: 0.96, dy: -0.28 },
    { x: 19.0, y: 5.8, dx: 0.84, dy: 0.54 },
  ],
  // 右折返桩外切弯
  [
    { x: MAP_WIDTH - 8.2, y: 9.8, dx: -0.3, dy: 0.95 },
    { x: MAP_WIDTH - 11.4, y: MAP_HEIGHT - 3.6, dx: -0.96, dy: 0.28 },
    { x: MAP_WIDTH - 19.0, y: MAP_HEIGHT - 5.8, dx: -0.84, dy: -0.54 },
  ],
  // 中轴斜贯东北
  [
    { x: 11.8, y: 15.2, dx: 0.88, dy: -0.47 },
    { x: CX, y: CY, dx: 0.88, dy: -0.47 },
    { x: MAP_WIDTH - 11.8, y: 4.8, dx: 0.88, dy: -0.47 },
  ],
  // 中轴斜贯东南
  [
    { x: 11.8, y: 4.8, dx: 0.88, dy: 0.47 },
    { x: CX, y: CY, dx: 0.88, dy: 0.47 },
    { x: MAP_WIDTH - 11.8, y: 15.2, dx: 0.88, dy: 0.47 },
  ],
];

function unit(x: number, y: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  return len > EPS ? { x: x / len, y: y / len } : { x: 1, y: 0 };
}

function distPointToSeg(
  px: number,
  py: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= EPS) {
    return Math.hypot(px - x0, py - y0);
  }
  const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / lenSq));
  return Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t));
}

function ringColorOf(kind: TiltRingKind): number {
  if (kind === 'royal') {
    return 0xffe45c;
  }
  if (kind === 'wind') {
    return 0x62f2e0;
  }
  if (kind === 'festive') {
    return 0xff7a7a;
  }
  return 0xe5a44d;
}

export function createRingTiltController(
  random: () => number = nextRandom,
): RingTiltController {
  let rings: RingInternal[] = [];
  let riders = new Map<number, RiderInternal>();
  let bursts: BurstInternal[] = [];
  let royalWarn: RoyalWarnInternal | null = null;
  let nextRingId = 1;
  let nextArcGroupId = 1;
  let nextRoyalAt = 9.5;
  let finaleActive = false;
  let pendingFloats: RingTiltFloatTag[] = [];
  let pendingToast: string | null = null;
  let soundQueue: RingTiltSoundEvent[] = [];

  const isSpotClear = (x: number, y: number, minGap = 4.2): boolean => {
    if (x < 5.2 || x > MAP_WIDTH - 5.2 || y < 3.2 || y > MAP_HEIGHT - 3.2) {
      return false;
    }
    if (
      Math.hypot(x - LEFT_JOUST_POST.x, y - LEFT_JOUST_POST.y) < EIGHT_KILL_POST_RADIUS + 2.4 ||
      Math.hypot(x - RIGHT_JOUST_POST.x, y - RIGHT_JOUST_POST.y) < EIGHT_KILL_POST_RADIUS + 2.4
    ) {
      return false;
    }
    for (const r of rings) {
      if (Math.hypot(x - r.x, y - r.y) < minGap) {
        return false;
      }
    }
    return true;
  };

  const pickFreeSpot = (minGap = 4.4): { x: number; y: number } => {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const x = 6.0 + random() * (MAP_WIDTH - 12.0);
      const y = 3.5 + random() * (MAP_HEIGHT - 7.0);
      if (isSpotClear(x, y, minGap)) {
        return { x, y };
      }
    }
    return {
      x: 7.5 + random() * (MAP_WIDTH - 15.0),
      y: 4.2 + random() * (MAP_HEIGHT - 8.4),
    };
  };

  const spawnSingleRing = (kind: TiltRingKind, custom?: { x: number; y: number; dirX: number; dirY: number }): void => {
    const spot = custom ?? pickFreeSpot(4.4);
    let dirX = custom?.dirX ?? 1;
    let dirY = custom?.dirY ?? 0;
    if (!custom) {
      // 偏向指向场地中心切线，保证每枚环都有舒畅的入弯航道
      const toCx = CX - spot.x;
      const toCy = CY - spot.y;
      const baseAng = Math.atan2(toCy, toCx) + (random() - 0.5) * 1.4;
      dirX = Math.cos(baseAng);
      dirY = Math.sin(baseAng);
    }
    const u = unit(dirX, dirY);
    const isWind = kind === 'wind';
    rings.push({
      id: nextRingId++,
      kind,
      x: spot.x,
      y: spot.y,
      dirX: u.x,
      dirY: u.y,
      radius: kind === 'royal' ? ROYAL_RING_RADIUS : BASE_RING_RADIUS,
      basePoints: kind === 'royal' ? 300 : kind === 'wind' ? 220 : kind === 'festive' ? 180 : 100,
      bidirectional: kind === 'festive',
      gilded: false,
      arcGroupId: 0,
      arcOrder: 0,
      wobbleRemain: 0,
      age: 0,
      orbitPhase: random() * Math.PI * 2,
      orbitCenterX: isWind ? CX + (random() - 0.5) * 8 : spot.x,
      orbitCenterY: isWind ? CY + (random() - 0.5) * 3.5 : spot.y,
      orbitRx: isWind ? 5.2 : 0,
      orbitRy: isWind ? 2.6 : 0,
      orbitSpeed: isWind ? (random() > 0.5 ? 0.82 : -0.82) : 0,
    });
  };

  const spawnRibbonArc = (): boolean => {
    const startIdx = Math.floor(random() * RIBBON_ARC_PRESETS.length);
    for (let k = 0; k < RIBBON_ARC_PRESETS.length; k += 1) {
      const preset = RIBBON_ARC_PRESETS[(startIdx + k) % RIBBON_ARC_PRESETS.length]!;
      const clear = preset.every((p) => isSpotClear(p.x, p.y, 3.2));
      if (!clear) {
        continue;
      }
      const groupId = nextArcGroupId++;
      preset.forEach((p, idx) => {
        const u = unit(p.dx, p.dy);
        rings.push({
          id: nextRingId++,
          kind: finaleActive ? 'festive' : 'bronze',
          x: p.x,
          y: p.y,
          dirX: u.x,
          dirY: u.y,
          radius: BASE_RING_RADIUS,
          basePoints: finaleActive ? 180 : 100,
          bidirectional: finaleActive,
          gilded: false,
          arcGroupId: groupId,
          arcOrder: idx + 1,
          wobbleRemain: 0,
          age: 0,
          orbitPhase: 0,
          orbitCenterX: p.x,
          orbitCenterY: p.y,
          orbitRx: 0,
          orbitRy: 0,
          orbitSpeed: 0,
        });
      });
      return true;
    }
    return false;
  };

  const maintainRings = (): void => {
    const desired = finaleActive ? RING_TILT_FINALE_RINGS : RING_TILT_TARGET_RINGS;
    const hasWind = rings.some((r) => r.kind === 'wind');
    if (!hasWind && rings.length < desired) {
      spawnSingleRing('wind');
    }
    const hasArc = rings.some((r) => r.arcGroupId > 0);
    if (!hasArc && rings.length <= desired - 3) {
      spawnRibbonArc();
    }
    while (rings.length < desired) {
      const kind: TiltRingKind = finaleActive && random() < 0.72 ? 'festive' : 'bronze';
      spawnSingleRing(kind);
    }
  };

  const recomputeRanks = (): void => {
    const arr = [...riders.values()].sort(
      (a, b) =>
        b.score - a.score ||
        b.bullseyes - a.bullseyes ||
        b.rings - a.rings ||
        a.ballId - b.ballId,
    );
    arr.forEach((r, idx) => {
      r.rank = idx + 1;
    });
  };

  const awardRing = (
    ball: BallBody,
    ring: RingInternal,
    opts: { bullseye: boolean; drift: boolean; skillTag?: string },
  ): void => {
    const st = riders.get(ball.id);
    if (!st) {
      return;
    }
    const idx = rings.findIndex((r) => r.id === ring.id);
    if (idx < 0) {
      return;
    }
    rings.splice(idx, 1);

    st.rings += 1;
    st.streak += 1;
    st.streakRemain = RING_TILT_STREAK_WINDOW_SEC;
    if (st.streak > st.maxStreak) {
      st.maxStreak = st.streak;
    }

    const base = ring.basePoints * (ring.gilded ? 2 : 1);
    const streakMul = ringTiltStreakMul(st.streak);
    const bullseyeMul = opts.bullseye ? 1.5 : 1.0;
    const driftBonus = opts.drift ? 0.5 : 0;
    const total = Math.round(base * streakMul * (bullseyeMul + driftBonus));
    st.score += total;

    let ultGain = ring.kind === 'royal' ? 18 : 9;
    if (opts.bullseye) {
      st.bullseyes += 1;
      ultGain += 5;
      if (ball.ringTiltBuff) {
        ball.ringTiltBuff.bullseyeBoostRemain = Math.max(ball.ringTiltBuff.bullseyeBoostRemain, 1.25);
      }
      const curSpd = Math.hypot(ball.vx, ball.vy);
      if (curSpd > EPS) {
        const nextSpd = Math.min(RING_TILT_MAX_SPEED_CAP, curSpd + 1.2);
        ball.vx = (ball.vx / curSpd) * nextSpd;
        ball.vy = (ball.vy / curSpd) * nextSpd;
        ball.allowOverCap = true;
      }
    }
    if (opts.drift) {
      st.driftTilts += 1;
      ultGain += 4;
    }
    gainUltEnergy(ball, ultGain);
    openFineTune(ball);

    const isPlayer = ball.team === 'red';
    bursts.push({
      x: ring.x,
      y: ring.y,
      dirX: ring.dirX,
      dirY: ring.dirY,
      color: ringColorOf(ring.kind),
      bullseye: opts.bullseye,
      drift: opts.drift,
      remain: 0.52,
      life: 0.52,
    });
    if (bursts.length > 24) {
      bursts.shift();
    }

    if (isPlayer) {
      if (ring.kind === 'royal') {
        soundQueue.push('royalPass');
      } else if (opts.drift) {
        soundQueue.push('driftTilt');
      } else if (opts.bullseye) {
        soundQueue.push('bullseye');
      } else {
        soundQueue.push('ringPass');
      }
      const prefix = opts.skillTag
        ? opts.skillTag
        : opts.drift && opts.bullseye
          ? '侧滑心眼!'
          : opts.drift
            ? '侧滑绝技!'
            : opts.bullseye
              ? '心眼挑穿!'
              : ring.kind === 'royal'
                ? '皇家金环!'
                : '';
      pendingFloats.push({
        x: ring.x,
        y: ring.y - 0.9,
        text: prefix ? `${prefix} +${total}` : `+${total}`,
        color:
          ring.kind === 'royal'
            ? 0xfff072
            : opts.drift
              ? 0x7ef7ff
              : opts.bullseye
                ? 0xffdc64
                : 0xf4e3b2,
        scaleMul: ring.kind === 'royal' || opts.drift ? 1.25 : opts.bullseye ? 1.15 : 1.0,
      });
    } else if (ring.kind === 'royal') {
      pendingToast = `👑 ${teamMetaOf(ball.team ?? 'blue').short}骑抢下皇家金环 (+${total})！`;
    }

    // 弧线三连环满贯检查
    if (ring.arcGroupId > 0) {
      const cnt = (st.arcHits.get(ring.arcGroupId) ?? 0) + 1;
      st.arcHits.set(ring.arcGroupId, cnt);
      if (cnt >= 3) {
        st.arcSweeps += 1;
        const bonus = 250;
        st.score += bonus;
        gainUltEnergy(ball, 14);
        if (isPlayer) {
          soundQueue.push('arcSweep');
          pendingFloats.push({
            x: ball.x,
            y: ball.y - 1.5,
            text: `连环满贯 +${bonus}`,
            color: 0x7bffb5,
            scaleMul: 1.28,
          });
          pendingToast = '🎀 弧线三连环满贯！额外 +250 分！';
        }
      }
    }

    recomputeRanks();
  };

  const handleSkillCast = (ev: NonCombatSkillCastEvent): void => {
    const { caster, slot, aimX, aimY, roster } = ev;
    if (!caster.inPlay || !caster.ringTiltBuff) {
      return;
    }
    const buff = caster.ringTiltBuff;
    const u = unit(aimX, aimY);

    const harvestRingsInCircle = (
      cx: number,
      cy: number,
      radius: number,
      maxCount: number,
      tag?: string,
      bullseye = false,
    ): number => {
      const hits = rings
        .filter((r) => Math.hypot(r.x - cx, r.y - cy) <= radius + r.radius * 0.5)
        .sort((a, b) => b.basePoints - a.basePoints)
        .slice(0, maxCount);
      for (const r of hits) {
        awardRing(caster, r, { bullseye, drift: false, skillTag: tag });
      }
      return hits.length;
    };

    const harvestRingsAlongRay = (
      range: number,
      halfWidth: number,
      maxCount: number,
      tag?: string,
      bullseye = false,
    ): number => {
      const x1 = caster.x + u.x * range;
      const y1 = caster.y + u.y * range;
      const hits = rings
        .filter((r) => distPointToSeg(r.x, r.y, caster.x, caster.y, x1, y1) <= r.radius * 0.75 + halfWidth)
        .sort((a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y))
        .slice(0, maxCount);
      for (const r of hits) {
        awardRing(caster, r, { bullseye, drift: false, skillTag: tag });
      }
      return hits.length;
    };

    const pushRivalsInCone = (range: number, cosMin: number, pushSpeed: number): void => {
      for (const other of roster) {
        if (!other.inPlay || other.id === caster.id) {
          continue;
        }
        if (other.ringTiltBuff && other.ringTiltBuff.steadfastRemain > 0) {
          continue;
        }
        const dx = other.x - caster.x;
        const dy = other.y - caster.y;
        const d = Math.hypot(dx, dy);
        if (d > EPS && d <= range && (dx * u.x + dy * u.y) / d >= cosMin) {
          other.vx = (dx / d) * pushSpeed;
          other.vy = (dy / d) * pushSpeed;
          other.allowOverCap = true;
        }
      }
    };

    switch (caster.hero) {
      case 'hook': {
        if (slot === 1) {
          // 钩矛隔空 10 格直接钓走 1 枚悬空彩环！
          const cand = rings
            .filter((r) => {
              const dx = r.x - caster.x;
              const dy = r.y - caster.y;
              const d = Math.hypot(dx, dy);
              return d > 0.4 && d <= 10.5 && (dx * u.x + dy * u.y) / d >= 0.78;
            })
            .sort((a, b) => b.basePoints - a.basePoints)[0];
          if (cand) {
            awardRing(caster, cand, { bullseye: false, drift: false, skillTag: '神钩钓环!' });
          }
        } else if (slot === 2) {
          buff.wideLanceRemain = Math.max(buff.wideLanceRemain, 0.85);
        } else if (slot === 3) {
          buff.bullseyeBoostRemain = Math.max(buff.bullseyeBoostRemain, 1.3);
        } else if (slot === 5) {
          buff.omniAuraRemain = Math.max(buff.omniAuraRemain, 2.8);
          harvestRingsAlongRay(16.0, 1.3, 4, '无畏穿环!', true);
        }
        break;
      }
      case 'ring': {
        if (slot === 2) {
          pushRivalsInCone(5.0, 0.55, 8.8);
        } else if (slot === 3) {
          buff.bullseyeBoostRemain = Math.max(buff.bullseyeBoostRemain, 1.8);
        } else if (slot === 4) {
          // 囚环轻推阻近敌，己方加速
          buff.bullseyeBoostRemain = Math.max(buff.bullseyeBoostRemain, 1.4);
        } else if (slot === 5) {
          // 沉磁井：将 6.5 格内所有彩环聚拢成一枪多环礼包
          const cx = Math.max(5.5, Math.min(MAP_WIDTH - 5.5, caster.x + u.x * 5.0));
          const cy = Math.max(3.5, Math.min(MAP_HEIGHT - 3.5, caster.y + u.y * 5.0));
          let pulled = 0;
          for (const r of rings) {
            const d = Math.hypot(r.x - cx, r.y - cy);
            if (d <= 8.5) {
              const angle = (pulled * Math.PI * 2) / 3;
              r.x = cx + Math.cos(angle) * 0.9;
              r.y = cy + Math.sin(angle) * 0.9;
              r.dirX = u.x;
              r.dirY = u.y;
              r.bidirectional = true;
              pulled += 1;
            }
          }
          if (caster.team === 'red' && pulled > 0) {
            pendingFloats.push({ x: cx, y: cy - 1.2, text: `磁聚 ${pulled} 环!`, color: 0x7ef2ff, scaleMul: 1.2 });
          }
        }
        break;
      }
      case 'chain': {
        if (slot === 2) {
          buff.bullseyeBoostRemain = Math.max(buff.bullseyeBoostRemain, 1.6);
        } else if (slot === 3) {
          // 援勾抓折返桩疾掠
          const posts = [LEFT_JOUST_POST, RIGHT_JOUST_POST];
          const nearPost = posts
            .filter((p) => Math.hypot(p.x - caster.x, p.y - caster.y) <= 10.0)
            .sort((a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y))[0];
          if (nearPost) {
            const d = unit(nearPost.x - caster.x, nearPost.y - caster.y);
            caster.vx = d.x * 10.2;
            caster.vy = d.y * 10.2;
            caster.allowOverCap = true;
          }
        } else if (slot === 4) {
          // 扰锋：轻微减速近敌并点亮最近 1 枚彩环为双倍金光
          for (const other of roster) {
            if (other.inPlay && other.id !== caster.id && Math.hypot(other.x - caster.x, other.y - caster.y) <= 5.0) {
              if (other.ringTiltBuff) {
                other.ringTiltBuff.slowRemain = Math.max(other.ringTiltBuff.slowRemain, 1.4);
              }
            }
          }
          const nearRing = [...rings].sort(
            (a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y),
          )[0];
          if (nearRing) {
            nearRing.gilded = true;
          }
        } else if (slot === 5) {
          // 圣庭裁决：5 秒圣光导引（全环无视方向且判定+40%，必出心眼完美！）
          buff.omniAuraRemain = Math.max(buff.omniAuraRemain, 5.0);
          if (caster.team === 'red') {
            pendingFloats.push({ x: caster.x, y: caster.y - 1.3, text: '圣光导引 5s!', color: 0xfff07a, scaleMul: 1.2 });
          }
        }
        break;
      }
      case 'nail': {
        if (slot === 2) {
          buff.steadfastRemain = Math.max(buff.steadfastRemain, 2.5);
          // 飞钉远戳 1 枚青铜常环
          const cand = rings
            .filter((r) => r.kind === 'bronze' && Math.hypot(r.x - caster.x, r.y - caster.y) <= 6.2)
            .sort((a, b) => Math.hypot(a.x - caster.x, a.y - caster.y) - Math.hypot(b.x - caster.x, b.y - caster.y))[0];
          if (cand) {
            awardRing(caster, cand, { bullseye: false, drift: false, skillTag: '飞钉挑环!' });
          }
        } else if (slot === 3) {
          buff.bullseyeBoostRemain = Math.max(buff.bullseyeBoostRemain, 1.2);
          buff.wideLanceRemain = Math.max(buff.wideLanceRemain, 0.7);
        } else if (slot === 5) {
          buff.steadfastRemain = Math.max(buff.steadfastRemain, 3.0);
          harvestRingsInCircle(caster.x, caster.y, 5.0, 3, '撼地收环!', false);
          pushRivalsInCone(5.0, -1, 7.6);
        }
        break;
      }
      case 'arc': {
        if (slot === 1) {
          buff.wideLanceRemain = Math.max(buff.wideLanceRemain, 0.75);
        } else if (slot === 4) {
          buff.bullseyeBoostRemain = Math.max(buff.bullseyeBoostRemain, 2.0);
        } else if (slot === 5) {
          // 千雷穿影：自动三段瞬穿 6.5 格内最多 3 枚彩环
          const picks = [...rings]
            .filter((r) => Math.hypot(r.x - caster.x, r.y - caster.y) <= 8.5)
            .sort((a, b) => b.basePoints - a.basePoints)
            .slice(0, 3);
          for (const r of picks) {
            caster.x = Math.max(1.5, Math.min(MAP_WIDTH - 1.5, r.x));
            caster.y = Math.max(1.5, Math.min(MAP_HEIGHT - 1.5, r.y));
            awardRing(caster, r, { bullseye: true, drift: false, skillTag: '千雷瞬穿!' });
          }
        }
        break;
      }
      case 'well': {
        if (slot === 2) {
          // 易位：优先与离皇家金环（或高分环）最近的对手换位截胡！
          const royal = rings.find((r) => r.kind === 'royal') ?? rings[0];
          if (royal) {
            const rival = roster
              .filter((b) => b.inPlay && b.id !== caster.id && Math.hypot(b.x - caster.x, b.y - caster.y) <= 9.5)
              .sort((a, b) => Math.hypot(a.x - royal.x, a.y - royal.y) - Math.hypot(b.x - royal.x, b.y - royal.y))[0];
            if (rival) {
              const tx = caster.x;
              const ty = caster.y;
              caster.x = rival.x;
              caster.y = rival.y;
              rival.x = tx;
              rival.y = ty;
              if (caster.team === 'red') {
                pendingFloats.push({ x: caster.x, y: caster.y - 1.2, text: '易位截胡!', color: 0xffd252, scaleMul: 1.2 });
              }
            }
          }
        } else if (slot === 4) {
          harvestRingsAlongRay(7.5, 1.1, 2, '套索收环!', false);
        } else if (slot === 5) {
          const cx = caster.x + u.x * 4.5;
          const cy = caster.y + u.y * 4.5;
          harvestRingsInCircle(cx, cy, 4.8, 3, '天罗收环!', false);
        }
        break;
      }
      case 'mirror': {
        if (slot === 2) {
          harvestRingsAlongRay(12.5, 0.95, 2, '棱光穿环!', true);
        } else if (slot === 3) {
          buff.bullseyeBoostRemain = Math.max(buff.bullseyeBoostRemain, 1.5);
        } else if (slot === 5) {
          harvestRingsInCircle(caster.x, caster.y, 7.2, 3, '圣镜齐射!', true);
        }
        break;
      }
      case 'quake': {
        if (slot === 1) {
          // 宽扇扫挑近身彩环 + 推开抢道对手
          pushRivalsInCone(4.2, 0.3, 8.6);
          const near = rings
            .filter((r) => {
              const dx = r.x - caster.x;
              const dy = r.y - caster.y;
              const d = Math.hypot(dx, dy);
              return d <= 4.0 && (d < EPS || (dx * u.x + dy * u.y) / d >= 0.32);
            })
            .slice(0, 2);
          for (const r of near) {
            awardRing(caster, r, { bullseye: false, drift: false, skillTag: '重锤扫环!' });
          }
        } else if (slot === 3) {
          buff.bullseyeBoostRemain = Math.max(buff.bullseyeBoostRemain, 1.4);
        } else if (slot === 5) {
          buff.steadfastRemain = Math.max(buff.steadfastRemain, 2.2);
          harvestRingsAlongRay(10.0, 1.8, 3, '陨星吞环!', true);
        }
        break;
      }
      case 'gale': {
        if (slot === 1) {
          harvestRingsAlongRay(7.5, 1.1, 2, '旋镰割环!', false);
        } else if (slot === 2) {
          buff.bullseyeBoostRemain = Math.max(buff.bullseyeBoostRemain, 2.2);
        } else if (slot === 3) {
          buff.wideLanceRemain = Math.max(buff.wideLanceRemain, 0.8);
        } else if (slot === 5) {
          harvestRingsInCircle(caster.x, caster.y, 5.0, 4, '暴风卷环!', true);
        }
        break;
      }
      case 'prism': {
        if (slot === 1) {
          harvestRingsAlongRay(9.2, 1.0, 2, '飞梭串环!', false);
        } else if (slot === 2) {
          pushRivalsInCone(6.5, 0.72, 7.4);
          buff.bullseyeBoostRemain = Math.max(buff.bullseyeBoostRemain, 1.8);
        } else if (slot === 3) {
          buff.wideLanceRemain = Math.max(buff.wideLanceRemain, 1.6);
        } else if (slot === 5) {
          harvestRingsAlongRay(10.8, 1.65, 4, '星轨连环!', true);
        }
        break;
      }
    }
  };

  const skillHandler: NonCombatSkillHandler = {
    onSkillCast: handleSkillCast,
  };

  return {
    reset(roster) {
      rings = [];
      riders.clear();
      bursts = [];
      royalWarn = null;
      nextRingId = 1;
      nextArcGroupId = 1;
      nextRoyalAt = 9.5;
      finaleActive = false;
      pendingFloats = [];
      pendingToast = null;
      soundQueue = [];

      for (const ball of roster) {
        ball.nonCombatNoDamage = undefined;
        ball.ringTiltBuff = createRingTiltRiderBuff();
        const tip = spearTipPos(ball);
        riders.set(ball.id, {
          ballId: ball.id,
          team: ball.team ?? 'red',
          score: 0,
          rings: 0,
          bullseyes: 0,
          driftTilts: 0,
          arcSweeps: 0,
          streak: 0,
          streakRemain: 0,
          maxStreak: 0,
          kills: 0,
          rank: 1,
          prevTipX: tip.x,
          prevTipY: tip.y,
          hasPrevTip: true,
          arcHits: new Map(),
          backWobbleIcd: new Map(),
        });
      }

      // 开局铺设 1 组 3 连环 + 1 游环 + 1 常环
      spawnRibbonArc();
      maintainRings();
      recomputeRanks();
      registerNonCombatSkillHandler(skillHandler);
    },

    tick(dt, timeLeft, elapsedSec, roster) {
      const step = Math.max(0, dt);
      pendingFloats = [];
      pendingToast = null;

      // 最后 25 秒进入庆典高潮
      if (!finaleActive && timeLeft <= RING_TILT_FINALE_SEC && timeLeft > 0) {
        finaleActive = true;
        soundQueue.push('finaleStart');
        pendingToast = '🎉 最后 25 秒庆典高潮！双面彩绸环大量涌现！';
        for (const r of rings) {
          if (r.kind === 'bronze') {
            r.kind = 'festive';
            r.bidirectional = true;
            r.basePoints = 180;
          }
        }
      }

      // 皇家金环定时预告与降临
      if (!royalWarn && elapsedSec >= nextRoyalAt && !rings.some((r) => r.kind === 'royal')) {
        const spot = pickFreeSpot(4.0);
        const dir = unit(CX - spot.x + (random() - 0.5) * 4, CY - spot.y + (random() - 0.5) * 4);
        royalWarn = {
          x: spot.x,
          y: spot.y,
          dirX: dir.x,
          dirY: dir.y,
          remain: RING_TILT_ROYAL_WARN_SEC,
          total: RING_TILT_ROYAL_WARN_SEC,
        };
        soundQueue.push('royalWarn');
        pendingToast = '👑 皇家金环 2 秒后降临！抢占正向航道！';
      }
      if (royalWarn) {
        royalWarn.remain -= step;
        if (royalWarn.remain <= 0) {
          spawnSingleRing('royal', {
            x: royalWarn.x,
            y: royalWarn.y,
            dirX: royalWarn.dirX,
            dirY: royalWarn.dirY,
          });
          royalWarn = null;
          nextRoyalAt = elapsedSec + RING_TILT_ROYAL_INTERVAL_SEC;
        }
      }

      // 更新彩环动画与游环巡航
      for (const r of rings) {
        r.age += step;
        r.wobbleRemain = Math.max(0, r.wobbleRemain - step);
        if (r.kind === 'wind' && r.orbitSpeed !== 0) {
          r.orbitPhase += r.orbitSpeed * step;
          const nx = r.orbitCenterX + Math.cos(r.orbitPhase) * r.orbitRx;
          const ny = r.orbitCenterY + Math.sin(r.orbitPhase) * r.orbitRy;
          const vx = -Math.sin(r.orbitPhase) * r.orbitRx * r.orbitSpeed;
          const vy = Math.cos(r.orbitPhase) * r.orbitRy * r.orbitSpeed;
          r.x = Math.max(5.5, Math.min(MAP_WIDTH - 5.5, nx));
          r.y = Math.max(3.5, Math.min(MAP_HEIGHT - 3.5, ny));
          const u = unit(vx, vy);
          r.dirX = u.x;
          r.dirY = u.y;
        }
      }

      for (let i = bursts.length - 1; i >= 0; i -= 1) {
        bursts[i]!.remain -= step;
        if (bursts[i]!.remain <= 0) {
          bursts.splice(i, 1);
        }
      }

      // 逐骑结算：开放战斗互坑同时控制短控上限、更新 buff、检测枪尖正向挑穿 / 侧滑绝技 / 背面轻晃
      for (const ball of roster) {
        const st = riders.get(ball.id);
        if (!ball.inPlay) {
          if (st) {
            st.hasPrevTip = false;
          }
          continue;
        }
        // 娱乐互坑保留轻硬控打断手感，但上限钳制防长时间罚站
        if (ball.stunRemain > 0.55) {
          ball.stunRemain = 0.55;
        }
        if (ball.silenceRemain > 0.6) {
          ball.silenceRemain = 0.6;
        }
        if (ball.pinRemain > 0.55) {
          ball.pinRemain = 0.55;
          ball.pinLocked = false;
        }

        if (!ball.ringTiltBuff) {
          ball.ringTiltBuff = createRingTiltRiderBuff();
        }
        const rb = ball.ringTiltBuff;
        rb.bullseyeBoostRemain = Math.max(0, rb.bullseyeBoostRemain - step);
        rb.omniAuraRemain = Math.max(0, rb.omniAuraRemain - step);
        rb.wideLanceRemain = Math.max(0, rb.wideLanceRemain - step);
        rb.steadfastRemain = Math.max(0, rb.steadfastRemain - step);
        rb.slowRemain = Math.max(0, rb.slowRemain - step);

        if (!st) {
          continue;
        }
        if (st.streak > 0) {
          st.streakRemain -= step;
          if (st.streakRemain <= 0) {
            st.streak = 0;
            st.streakRemain = 0;
          }
        }
        for (const [rid, rem] of st.backWobbleIcd) {
          if (rem - step <= 0) {
            st.backWobbleIcd.delete(rid);
          } else {
            st.backWobbleIcd.set(rid, rem - step);
          }
        }

        const tip = spearTipPos(ball);
        const aim = spearAimDir(ball);
        const spd = Math.hypot(ball.vx, ball.vy);
        const velDir = spd > EPS ? { x: ball.vx / spd, y: ball.vy / spd } : aim;
        const omni = rb.omniAuraRemain > 0;
        const radiusMul = (omni ? 1.4 : 1.0) * (rb.wideLanceRemain > 0 ? 1.25 : 1.0);

        const prevX = st.hasPrevTip ? st.prevTipX : tip.x;
        const prevY = st.hasPrevTip ? st.prevTipY : tip.y;

        // 从后向前遍历以便安全 splice
        for (let i = rings.length - 1; i >= 0; i -= 1) {
          const ring = rings[i]!;
          const effR = ring.radius * radiusMul;
          const tanX = -ring.dirY;
          const tanY = ring.dirX;

          // 检查枪尖线段（上一帧枪尖→本帧枪尖 或 马心→枪尖）是否穿过环面开口
          const tipSegDist = distPointToSeg(ring.x, ring.y, prevX, prevY, tip.x, tip.y);
          const lanceSegDist = distPointToSeg(ring.x, ring.y, ball.x, ball.y, tip.x, tip.y);
          const minApproach = Math.min(tipSegDist, lanceSegDist);
          if (minApproach > effR + 0.15) {
            continue;
          }

          const relX = tip.x - ring.x;
          const relY = tip.y - ring.y;
          const perpDist = Math.abs(relX * tanX + relY * tanY);
          const alongDist = Math.abs(relX * ring.dirX + relY * ring.dirY);
          const crossedPlane =
            ((prevX - ring.x) * ring.dirX + (prevY - ring.y) * ring.dirY) *
              (relX * ring.dirX + relY * ring.dirY) <=
            0;

          const inOpening =
            (perpDist <= effR && alongDist <= 1.25) ||
            (crossedPlane && tipSegDist <= effR) ||
            lanceSegDist <= effR * 0.85;
          if (!inOpening) {
            continue;
          }

          const aimDot = aim.x * ring.dirX + aim.y * ring.dirY;
          const forwardOk =
            omni || ring.bidirectional
              ? Math.abs(aimDot) >= RING_TILT_PASS_COS || omni
              : aimDot >= RING_TILT_PASS_COS;
          const speedOk = omni || spd >= RING_TILT_MIN_SPEED;

          if (forwardOk && speedOk) {
            const bullseye =
              omni ||
              (minApproach <= RING_TILT_BULLSEYE_OFFSET &&
                Math.abs(aimDot) >= RING_TILT_BULLSEYE_COS);
            const driftDot = velDir.x * aim.x + velDir.y * aim.y;
            const drift = spd >= 4.0 && driftDot <= RING_TILT_DRIFT_COS;
            awardRing(ball, ring, { bullseye, drift });
          } else if (!ring.bidirectional && !omni && aimDot <= -0.35 && !st.backWobbleIcd.has(ring.id)) {
            ring.wobbleRemain = 0.45;
            st.backWobbleIcd.set(ring.id, 0.75);
            if (ball.team === 'red') {
              soundQueue.push('backWobble');
              pendingFloats.push({
                x: ring.x,
                y: ring.y - 0.8,
                text: '逆向穿环!',
                color: 0xd9c2a3,
                scaleMul: 0.88,
              });
            }
          }
        }

        st.prevTipX = tip.x;
        st.prevTipY = tip.y;
        st.hasPrevTip = true;
      }

      maintainRings();
      recomputeRanks();

      return {
        floats: pendingFloats,
        toast: pendingToast,
      };
    },

    takeSoundEvents() {
      if (soundQueue.length === 0) {
        return [];
      }
      const out = soundQueue.slice();
      soundQueue.length = 0;
      return out;
    },

    toBotContext(): RingTiltBotContext {
      return {
        rings: rings.map((r) => ({
          id: r.id,
          kind: r.kind,
          x: r.x,
          y: r.y,
          dirX: r.dirX,
          dirY: r.dirY,
          radius: r.radius,
          bidirectional: r.bidirectional,
          basePoints: r.basePoints,
        })),
        royalWarn: royalWarn ? { ...royalWarn } : null,
        finaleActive,
      };
    },

    handleKnockout(victim, killer, roster) {
      const floats: RingTiltFloatTag[] = [];
      const vSt = riders.get(victim.id);
      let victimLost = 0;
      if (vSt) {
        const hadStreak = vSt.streak >= 2;
        vSt.streak = 0;
        vSt.streakRemain = 0;
        vSt.hasPrevTip = false;
        victimLost = Math.min(vSt.score, RING_TILT_VICTIM_LOSE_SCORE);
        vSt.score = Math.max(0, vSt.score - victimLost);
        if (victimLost > 0 || hadStreak) {
          floats.push({
            x: victim.x,
            y: victim.y - 0.85,
            text: victimLost > 0 ? `断连 -${victimLost}` : '连挑中断!',
            color: 0xff7b7b,
            scaleMul: 1.08,
          });
        }
      }

      let killerHealed = 0;
      let killerBonus = 0;
      if (killer && killer.id !== victim.id && killer.inPlay) {
        const kSt = riders.get(killer.id);
        if (kSt) {
          kSt.kills += 1;
          killerBonus = RING_TILT_KILL_BONUS_SCORE;
          kSt.score += killerBonus;
        }
        const beforeHp = killer.hp;
        killer.hp = Math.min(killer.maxHp, killer.hp + RING_TILT_KILL_HEAL);
        killerHealed = Math.max(0, killer.hp - beforeHp);
        gainUltEnergy(killer, RING_TILT_KILL_ULT);
        floats.push({
          x: killer.x,
          y: killer.y - 1.1,
          text: `击破掠分 +${RING_TILT_KILL_BONUS_SCORE}!`,
          color: 0xffe45c,
          scaleMul: 1.24,
        });
      }

      // 从 4 处对称发车位选距其余活骑最远的安全点作为 3s 快返场点
      let bestSpawn = RING_TILT_SPAWNS[0]!;
      let bestMinDist = -1;
      for (const sp of RING_TILT_SPAWNS) {
        let minD = 999;
        for (const other of roster) {
          if (other.id === victim.id || !other.inPlay) {
            continue;
          }
          const d = Math.hypot(other.x - sp.x, other.y - sp.y);
          if (d < minD) {
            minD = d;
          }
        }
        if (minD > bestMinDist) {
          bestMinDist = minD;
          bestSpawn = sp;
        }
      }

      recomputeRanks();
      return {
        reviveX: bestSpawn.x,
        reviveY: bestSpawn.y,
        reviveFacingX: bestSpawn.facingX,
        reviveFacingY: bestSpawn.facingY,
        delaySec: RING_TILT_REVIVE_DELAY_SEC,
        killerHealed,
        killerBonus,
        victimLost,
        floats,
      };
    },

    getPlayerRunTelemetry() {
      const me = [...riders.values()].find((r) => r.team === 'red');
      return {
        score: me?.score ?? 0,
        rank: me?.rank ?? 4,
        maxStreak: me?.maxStreak ?? 0,
        bullseyes: me?.bullseyes ?? 0,
        driftTilts: me?.driftTilts ?? 0,
        rings: me?.rings ?? 0,
      };
    },

    snapshot(roster): RingTiltSnapshot {
      recomputeRanks();
      const riderList: TiltRiderStatus[] = [...riders.values()]
        .sort((a, b) => a.rank - b.rank)
        .map((r) => {
          const ball = roster.find((b) => b.id === r.ballId);
          return {
            ballId: r.ballId,
            team: r.team,
            label: ball?.label ?? `${teamMetaOf(r.team).short}骑`,
            hero: ball?.hero ?? 'hook',
            score: r.score,
            rings: r.rings,
            bullseyes: r.bullseyes,
            driftTilts: r.driftTilts,
            arcSweeps: r.arcSweeps,
            streak: r.streak,
            maxStreak: r.maxStreak,
            kills: r.kills,
            rank: r.rank,
            isPlayer: r.team === 'red',
          };
        });
      const me = riderList.find((r) => r.isPlayer);
      const myInternal = me ? riders.get(me.ballId) : undefined;
      const myBall = me ? roster.find((b) => b.id === me.ballId) : undefined;
      return {
        finaleActive,
        rings: rings.map((r) => ({
          id: r.id,
          kind: r.kind,
          x: r.x,
          y: r.y,
          dirX: r.dirX,
          dirY: r.dirY,
          radius: r.radius,
          basePoints: r.basePoints,
          bidirectional: r.bidirectional,
          gilded: r.gilded,
          arcGroupId: r.arcGroupId,
          arcOrder: r.arcOrder,
          wobbleRemain: r.wobbleRemain,
          age: r.age,
        })),
        royalWarn: royalWarn ? { ...royalWarn } : null,
        bursts: bursts.map((b): TiltRibbonBurstSnap => ({ ...b })),
        riders: riderList,
        playerScore: me?.score ?? 0,
        playerRank: me?.rank ?? 1,
        playerStreak: me?.streak ?? 0,
        playerStreakRemain: myInternal?.streakRemain ?? 0,
        playerMaxStreak: me?.maxStreak ?? 0,
        playerBullseyes: me?.bullseyes ?? 0,
        playerDriftTilts: me?.driftTilts ?? 0,
        playerOmniRemain: myBall?.ringTiltBuff?.omniAuraRemain ?? 0,
        leaderTeam: riderList[0]?.team,
      };
    },
  };
}

export function disposeRingTiltHooks(): void {
  clearNonCombatSkillHandler();
}

registerRingTiltModule({
  createController: (random) => createRingTiltController(random),
});
