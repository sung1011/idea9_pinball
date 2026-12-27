import { nextRandom } from './rng';
import { heroArchetypeOf } from '../heroes/heroArchetype';
import { openActiveRam, openFineTune, type BallBody } from './ballBody';
import { spearAimDir, spearTipPos } from './collisionDamage';
import { BALL_RADIUS, MAP_HEIGHT, MAP_WIDTH, SPEAR_TIP_RADIUS } from './constants';
import type { RallyGhostPoint, RallyGhostPose } from './ironRallyShared';
import { applyMagnetWellPull } from './magnetWells';
import { resolveAllMirrorWalls } from './mirrorWalls';
import { resolveAllPrismBoards } from './prismFields';
import { registerRoyalPinballModule } from './modeModuleRegistry';
import {
  clearNonCombatSkillHandler,
  registerNonCombatSkillHandler,
  type NonCombatSkillCastEvent,
  type NonCombatSkillHandler,
} from './nonCombatHooks';
import { resolveAllStakes } from './ropeStakes';
import {
  createPinballRiderBuff,
  PINBALL_BANK_CLEAR_TIME_BONUS,
  PINBALL_BUMPER_BOOST_ADD,
  PINBALL_BUMPER_MIN_BOUNCE_SPEED,
  PINBALL_BUMPER_RADIUS,
  PINBALL_COMBO_WINDOW_SEC,
  PINBALL_FEVER_CHARGE_MAX,
  PINBALL_FEVER_COMBO_WINDOW_SEC,
  PINBALL_FEVER_DURATION_SEC,
  PINBALL_FEVER_MIN_BOUNCE_SPEED,
  PINBALL_FINE_TUNE_SEC,
  PINBALL_GHOST_MAX_POINTS,
  PINBALL_GHOST_SAMPLE_SEC,
  PINBALL_KILL_BONUS_SCORE,
  PINBALL_KILL_FEVER_BONUS,
  PINBALL_KILL_HEAL,
  PINBALL_KILL_ULT,
  PINBALL_LAYOUTS,
  PINBALL_MAX_TIME_SEC,
  PINBALL_MULTIBALL_RADIUS,
  PINBALL_ORB_RADIUS,
  PINBALL_PLAY_SEC,
  PINBALL_RAMP_TARGET_SPEED,
  PINBALL_REVIVE_DELAY_SEC,
  PINBALL_SAME_BUMPER_ICD,
  PINBALL_SHRINE_RADIUS,
  PINBALL_SPAWNS,
  PINBALL_SPEED_CAP,
  PINBALL_TARGET_RADIUS,
  pinballDailySeedKey,
  pinballGradeForScore,
  pinballLayoutIndexForSeed,
  pinballMultiplierForCombo,
  type PinballBotContext,
  type PinballFloatTag,
  type PinballRiderStatus,
  type PinballSnapshot,
  type PinballSoundEvent,
  type RoyalPinballController,
} from './royalPinballShared';
import { teamMetaOf, type TeamId } from './teamMeta';
import { resolveTrapCages } from './trapZones';
import { gainUltEnergy } from './ultEnergy';

export * from './royalPinballShared';

const EPS = 1e-8;
const MAX_EXTRA_TIME_SEC = PINBALL_MAX_TIME_SEC - PINBALL_PLAY_SEC;

type BumperInternal = {
  id: number;
  x: number;
  y: number;
  radius: number;
  isLead: boolean;
  hitFlash: number;
  hitCount: number;
  riderIcds: Map<number, number>;
  multiIcd: number;
};

type PinballRiderInternal = {
  ballId: number;
  team: TeamId;
  score: number;
  combo: number;
  maxCombo: number;
  comboRemain: number;
  bankClears: number;
  jackpots: number;
  crossLoops: number;
  lastRampId: number;
  lastRampAt: number;
  kills: number;
  rank: number;
};

type DropTargetInternal = {
  id: number;
  bankIndex: number;
  x: number;
  y: number;
  nx: number;
  ny: number;
  down: boolean;
  gilded: boolean;
  flash: number;
  resetCd: number;
};

type RampOrbInternal = {
  x: number;
  y: number;
  taken: boolean;
  respawnRemain: number;
};

type RampInternal = {
  id: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  halfWidth: number;
  dirX: number;
  dirY: number;
  len: number;
  activeFlash: number;
  riderTriggerCds: Map<number, number>;
  orbs: RampOrbInternal[];
};

type CoinOrbInternal = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  remain: number;
  kind: 'coin' | 'star';
};

type SparkInternal = {
  x: number;
  y: number;
  color: number;
  radius: number;
  remain: number;
  life: number;
};

type MultiballInternal = {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  spin: number;
  riderTouchCd: number;
  trail: Array<{ x: number; y: number }>;
};

function distPointToSeg(
  px: number,
  py: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { dist: number; t: number } {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= EPS) {
    return { dist: Math.hypot(px - x0, py - y0), t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / lenSq));
  return { dist: Math.hypot(px - (x0 + dx * t), py - (y0 + dy * t)), t };
}

function interpolateGhost(
  ghost: readonly RallyGhostPoint[] | null,
  elapsedSec: number,
): RallyGhostPose | null {
  if (!ghost || ghost.length < 2) {
    return null;
  }
  const t10 = elapsedSec * 10;
  const last = ghost[ghost.length - 1]!;
  if (t10 > last[0] + 5) {
    return null;
  }
  if (t10 <= ghost[0]![0]) {
    const p = ghost[0]!;
    const rad = (p[3] * Math.PI) / 180;
    return { x: p[1] / 10, y: p[2] / 10, fx: Math.cos(rad), fy: Math.sin(rad), active: true };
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
  const span = Math.max(1e-5, b[0] - a[0]);
  const u = Math.max(0, Math.min(1, (t10 - a[0]) / span));
  const x = (a[1] + (b[1] - a[1]) * u) / 10;
  const y = (a[2] + (b[2] - a[2]) * u) / 10;
  let da = b[3] - a[3];
  if (da > 180) {
    da -= 360;
  } else if (da < -180) {
    da += 360;
  }
  const rad = ((a[3] + da * u) * Math.PI) / 180;
  return { x, y, fx: Math.cos(rad), fy: Math.sin(rad), active: true };
}

function clampInsideArena(x: number, y: number, r: number): { x: number; y: number } {
  return {
    x: Math.max(r + 0.1, Math.min(MAP_WIDTH - r - 0.1, x)),
    y: Math.max(r + 0.1, Math.min(MAP_HEIGHT - r - 0.1, y)),
  };
}

export function createRoyalPinballController(
  random: () => number = nextRandom,
): RoyalPinballController {
  let seedKey = pinballDailySeedKey();
  let layoutIndex: 0 | 1 | 2 = pinballLayoutIndexForSeed(seedKey);
  let layoutName = PINBALL_LAYOUTS[layoutIndex].name;

  let feverCharge = 0;
  let feverActive = false;
  let feverRemain = 0;
  let feverCount = 0;
  let timeBonusSec = 0;
  let nextOrbId = 1;
  let shrineProgress = 0;

  let riders = new Map<number, PinballRiderInternal>();
  let lastRoster: readonly BallBody[] = [];

  let bumpers: BumperInternal[] = [];
  let targets: DropTargetInternal[] = [];
  let ramps: RampInternal[] = [];
  let orbs: CoinOrbInternal[] = [];
  let sparks: SparkInternal[] = [];
  let pendingFloats: PinballFloatTag[] = [];
  let pendingToast: string | null = null;
  let pendingExtraTime = 0;
  let soundQueue: PinballSoundEvent[] = [];

  let shrine = {
    x: MAP_WIDTH * 0.5,
    y: MAP_HEIGHT * 0.5,
    radius: PINBALL_SHRINE_RADIUS,
    active: false,
    remain: 0,
    total: 8.0,
    hits: 0,
    hitsNeeded: 3,
    hitCd: 0,
    flash: 0,
  };

  let multiball: MultiballInternal = {
    active: false,
    x: MAP_WIDTH * 0.5,
    y: MAP_HEIGHT * 0.5,
    vx: 0,
    vy: 0,
    radius: PINBALL_MULTIBALL_RADIUS,
    spin: 0,
    riderTouchCd: 0,
    trail: [],
  };

  let bestGhost: readonly RallyGhostPoint[] | null = null;
  let runGhost: RallyGhostPoint[] = [];
  let nextGhostSampleAt = 0;

  let activePlayer: BallBody | null = null;
  let clockSec = 0;

  const ensureRider = (ball: BallBody): PinballRiderInternal => {
    let st = riders.get(ball.id);
    if (!st) {
      st = {
        ballId: ball.id,
        team: ball.team ?? 'red',
        score: 0,
        combo: 0,
        maxCombo: 0,
        comboRemain: 0,
        bankClears: 0,
        jackpots: 0,
        crossLoops: 0,
        lastRampId: -1,
        lastRampAt: -99,
        kills: 0,
        rank: 1,
      };
      riders.set(ball.id, st);
    }
    return st;
  };

  const playerState = (): PinballRiderInternal | undefined => {
    if (activePlayer) {
      return riders.get(activePlayer.id);
    }
    return [...riders.values()].find((r) => r.team === 'red');
  };

  const recomputeRanks = (): void => {
    const list = [...riders.values()].sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      if (b.maxCombo !== a.maxCombo) {
        return b.maxCombo - a.maxCombo;
      }
      if (b.kills !== a.kills) {
        return b.kills - a.kills;
      }
      return a.team === 'red' ? -1 : b.team === 'red' ? 1 : a.ballId - b.ballId;
    });
    list.forEach((r, idx) => {
      r.rank = idx + 1;
    });
  };

  const currentComboWindow = (): number =>
    feverActive ? PINBALL_FEVER_COMBO_WINDOW_SEC : PINBALL_COMBO_WINDOW_SEC;

  const pushSpark = (x: number, y: number, color: number, radius = 1.6, life = 0.36): void => {
    sparks.push({ x, y, color, radius, remain: life, life });
    if (sparks.length > 42) {
      sparks.shift();
    }
  };

  const pushFloat = (x: number, y: number, text: string, color: number, scaleMul = 1): void => {
    pendingFloats.push({ x, y, text, color, scaleMul });
  };

  const addScoreFor = (
    scorer: BallBody | null | undefined,
    basePoints: number,
    x: number,
    y: number,
    opts: {
      incrementCombo?: boolean;
      feverGain?: number;
      ultGain?: number;
      label?: string;
      color?: number;
      scaleMul?: number;
      important?: boolean;
    } = {},
  ): number => {
    const target = scorer ?? activePlayer;
    if (!target) {
      return 0;
    }
    const st = ensureRider(target);
    const isMe = target.team === 'red';
    if (opts.incrementCombo !== false) {
      st.combo += 1;
      if (st.combo > st.maxCombo) {
        st.maxCombo = st.combo;
      }
      st.comboRemain = currentComboWindow();
    } else if (st.combo > 0) {
      st.comboRemain = Math.max(st.comboRemain, currentComboWindow() * 0.75);
    }
    const mult = pinballMultiplierForCombo(st.combo) * (feverActive ? 2 : 1);
    const gained = Math.round(basePoints * mult);
    st.score += gained;

    if (isMe && opts.feverGain && opts.feverGain > 0 && !feverActive) {
      feverCharge = Math.min(PINBALL_FEVER_CHARGE_MAX, feverCharge + opts.feverGain);
      if (feverCharge >= PINBALL_FEVER_CHARGE_MAX) {
        triggerFever();
      }
    }
    if (opts.ultGain && opts.ultGain > 0 && target.inPlay) {
      gainUltEnergy(target, opts.ultGain);
    }
    if (isMe || opts.important) {
      const prefix = !isMe && opts.label ? `${target.label}·${opts.label}` : opts.label;
      const text = prefix ? `${prefix} +${gained}` : `+${gained}`;
      pushFloat(x, y, text, opts.color ?? (feverActive ? 0xffe46b : 0xffd252), opts.scaleMul ?? (isMe ? 1 : 0.92));
    }
    return gained;
  };

  const openShrine = (reason?: string): void => {
    shrine.active = true;
    shrine.remain = shrine.total;
    shrine.hits = 0;
    shrine.hitCd = 0;
    shrine.flash = 0.55;
    shrineProgress = 0;
    pushSpark(shrine.x, shrine.y, 0xffd452, 3.0, 0.55);
    if (reason) {
      pendingToast = reason;
    }
  };

  const spawnMultiball = (): void => {
    const px = activePlayer?.x ?? MAP_WIDTH * 0.25;
    const py = activePlayer?.y ?? MAP_HEIGHT * 0.5;
    const sx = MAP_WIDTH * 0.5 + (px > MAP_WIDTH * 0.5 ? -3.4 : 3.4);
    const sy = MAP_HEIGHT * 0.5 + (py > MAP_HEIGHT * 0.5 ? -2.2 : 2.2);
    const ang = random() * Math.PI * 2;
    const spd = 8.4;
    multiball = {
      active: true,
      x: sx,
      y: sy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      radius: PINBALL_MULTIBALL_RADIUS,
      spin: 0,
      riderTouchCd: 0.3,
      trail: [{ x: sx, y: sy }],
    };
    pushSpark(sx, sy, 0xd8f3ff, 2.4, 0.45);
  };

  const triggerFever = (): void => {
    feverActive = true;
    feverRemain = PINBALL_FEVER_DURATION_SEC;
    feverCharge = PINBALL_FEVER_CHARGE_MAX;
    feverCount += 1;
    const pSt = playerState();
    if (pSt) {
      pSt.comboRemain = PINBALL_FEVER_COMBO_WINDOW_SEC;
    }
    for (const b of bumpers) {
      b.isLead = true;
      b.hitFlash = 0.5;
    }
    if (activePlayer?.pinballBuff) {
      activePlayer.pinballBuff.feverActive = true;
    }
    if (!multiball.active) {
      spawnMultiball();
    }
    if (!shrine.active) {
      openShrine();
    }
    soundQueue.push({ kind: 'feverStart' });
    pendingToast = '✨ 皇家狂热 FEVER！全钟变金 ×2 · 白银副弹珠入场！';
  };

  const jumpLeadBellFrom = (fromId: number): void => {
    if (feverActive || bumpers.length <= 1) {
      return;
    }
    const from = bumpers.find((b) => b.id === fromId);
    let best: BumperInternal | null = null;
    let bestScore = -1;
    for (const b of bumpers) {
      b.isLead = false;
      if (b.id === fromId) {
        continue;
      }
      const dist = from ? Math.hypot(b.x - from.x, b.y - from.y) : 10;
      const cand = dist + random() * 6.5;
      if (cand > bestScore) {
        bestScore = cand;
        best = b;
      }
    }
    if (best) {
      best.isLead = true;
      best.hitFlash = Math.max(best.hitFlash, 0.25);
    }
  };

  const spawnCoinBurst = (cx: number, cy: number, count: number, value: number): void => {
    for (let i = 0; i < count; i += 1) {
      const ang = (i / count) * Math.PI * 2 + random() * 0.35;
      const spd = 4.5 + random() * 3.8;
      orbs.push({
        id: nextOrbId++,
        x: cx + Math.cos(ang) * 0.9,
        y: cy + Math.sin(ang) * 0.9,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        value,
        remain: 11.0,
        kind: 'coin',
      });
    }
    if (orbs.length > 28) {
      orbs.splice(0, orbs.length - 28);
    }
  };

  const hitBumper = (
    bumper: BumperInternal,
    hitter: 'rider' | 'multiball' | 'skill',
    rider?: BallBody,
  ): void => {
    const actor = rider ?? activePlayer ?? undefined;
    if (hitter === 'rider' && actor && (bumper.riderIcds.get(actor.id) ?? 0) > 0) {
      return;
    }
    if (hitter === 'multiball' && bumper.multiIcd > 0) {
      return;
    }
    if (hitter === 'rider' && actor) {
      bumper.riderIcds.set(actor.id, PINBALL_SAME_BUMPER_ICD);
    } else if (hitter === 'multiball') {
      bumper.multiIcd = 0.22;
    }
    const wasLead = bumper.isLead || feverActive;
    bumper.hitFlash = 0.42;
    bumper.hitCount += 1;
    const heavyBonus = Boolean(actor?.pinballBuff?.heavyBonus);
    const base = Math.round((wasLead ? 250 : 100) * (heavyBonus ? 1.2 : 1));
    addScoreFor(actor, base, bumper.x, bumper.y - 0.9, {
      incrementCombo: true,
      feverGain: wasLead ? 12 : 8,
      ultGain: wasLead ? 10 : 7,
      label: wasLead ? '金钟鸣响' : undefined,
      color: wasLead ? 0xffe46b : 0xffbe55,
      scaleMul: wasLead ? 1.15 : 1,
    });
    if (!actor || actor.team === 'red' || hitter === 'multiball') {
      const pCombo = playerState()?.combo ?? 1;
      soundQueue.push({ kind: 'bumper', combo: pCombo, lead: wasLead });
    }
    pushSpark(bumper.x, bumper.y, wasLead ? 0xffe46b : 0xffb347, heavyBonus ? 2.6 : 1.9, 0.38);

    // 重装骑士重锤余震：撞钟顺带震倒 3.6 格内邻近翻牌
    if (heavyBonus && hitter === 'rider') {
      for (const t of targets) {
        if (!t.down && Math.hypot(t.x - bumper.x, t.y - bumper.y) <= 3.6) {
          hitDropTarget(t, 'skill', actor);
        }
      }
    }
    if (wasLead && !feverActive) {
      jumpLeadBellFrom(bumper.id);
    }
  };

  const hitDropTarget = (
    target: DropTargetInternal,
    _source: 'rider' | 'multiball' | 'skill',
    rider?: BallBody,
  ): void => {
    if (target.down) {
      return;
    }
    const actor = rider ?? activePlayer ?? undefined;
    const isMe = !actor || actor.team === 'red';
    target.down = true;
    target.flash = 0.42;
    const base = target.gilded ? 300 : 150;
    addScoreFor(actor, base, target.x, target.y - 0.7, {
      incrementCombo: true,
      feverGain: 7,
      ultGain: 6,
      label: target.gilded ? '金标翻牌' : undefined,
      color: target.gilded ? 0xffe67a : 0x7ef2c8,
    });
    target.gilded = false;
    if (isMe) {
      soundQueue.push({ kind: 'target' });
    }
    pushSpark(target.x, target.y, 0x7ef2c8, 1.35, 0.3);

    // 检查同组是否全部击倒（Bank Clear）
    const bankTargets = targets.filter((t) => t.bankIndex === target.bankIndex);
    if (bankTargets.every((t) => t.down)) {
      if (actor) {
        ensureRider(actor).bankClears += 1;
      }
      shrineProgress += 1;
      const canAddTime = Math.max(0, MAX_EXTRA_TIME_SEC - timeBonusSec);
      const timeAdd = Math.min(PINBALL_BANK_CLEAR_TIME_BONUS, canAddTime);
      if (timeAdd > 0) {
        timeBonusSec += timeAdd;
        pendingExtraTime += timeAdd;
      }
      const bankLabel = PINBALL_LAYOUTS[layoutIndex].banks[target.bankIndex]?.name ?? '圣徽翻牌';
      addScoreFor(actor, 800, target.x, target.y - 1.4, {
        incrementCombo: false,
        feverGain: 20,
        ultGain: 18,
        label: timeAdd > 0 ? `清组 +${timeAdd}s` : '清组满分',
        color: 0x62f5a8,
        scaleMul: 1.25,
        important: true,
      });
      soundQueue.push({ kind: 'bankClear' });
      const who = actor && actor.team !== 'red' ? `${actor.label}` : '';
      pendingToast =
        timeAdd > 0
          ? `🎯 ${who}${bankLabel} 全清！全场续时 +${timeAdd}s`
          : `🎯 ${who}${bankLabel} 全清！分数狂飙`;
      for (const bt of bankTargets) {
        bt.resetCd = 0.85;
      }
      if (shrineProgress >= 2 && !shrine.active) {
        openShrine('👑 中央圣殿宝箱降临！连撞 3 次爆开 Jackpot！');
      }
    }
  };

  const hitShrine = (x: number, y: number, heavy = false, rider?: BallBody): void => {
    if (!shrine.active || shrine.hitCd > 0) {
      return;
    }
    const actor = rider ?? activePlayer ?? undefined;
    shrine.hitCd = 0.25;
    shrine.hits += heavy ? 2 : 1;
    shrine.flash = 0.4;
    if (shrine.hits >= shrine.hitsNeeded) {
      shrine.active = false;
      shrine.remain = 0;
      shrine.hits = 0;
      if (actor) {
        ensureRider(actor).jackpots += 1;
      }
      addScoreFor(actor, 2500, shrine.x, shrine.y - 1.2, {
        incrementCombo: true,
        feverGain: 25,
        ultGain: 24,
        label: '👑 JACKPOT',
        color: 0xfff078,
        scaleMul: 1.42,
        important: true,
      });
      spawnCoinBurst(shrine.x, shrine.y, 8, 120);
      soundQueue.push({ kind: 'jackpot' });
      pushSpark(shrine.x, shrine.y, 0xfff078, 3.8, 0.55);
      const who = actor && actor.team !== 'red' ? `${actor.label}轰开` : '圣殿';
      pendingToast = `👑 ${who} JACKPOT！喷射 8 枚皇家金币珠！`;
    } else {
      addScoreFor(actor, 320, x, y - 0.8, {
        incrementCombo: true,
        feverGain: 8,
        ultGain: 8,
        label: `圣箱 ${shrine.hits}/${shrine.hitsNeeded}`,
        color: 0xffe46b,
        scaleMul: 1.12,
      });
      if (!actor || actor.team === 'red') {
        soundQueue.push({ kind: 'shrineHit' });
      }
      pushSpark(x, y, 0xffe46b, 2.2, 0.35);
    }
  };

  const handleSkillCast = (ev: NonCombatSkillCastEvent): void => {
    const { caster, slot, aimX, aimY } = ev;
    if (!caster.inPlay || !caster.pinballBuff) {
      return;
    }
    const buff = caster.pinballBuff;
    buff.skillSurgeRemain = Math.max(buff.skillSurgeRemain, 1.3);
    openFineTune(caster);
    caster.fineTuneRemain = Math.max(caster.fineTuneRemain, PINBALL_FINE_TUNE_SEC);

    const aLen = Math.hypot(aimX, aimY) || 1;
    const ux = aimX / aLen;
    const uy = aimY / aLen;

    const triggerTargetsInCircle = (cx: number, cy: number, radius: number, maxCount = 99): number => {
      let hit = 0;
      for (const t of targets) {
        if (!t.down && Math.hypot(t.x - cx, t.y - cy) <= radius) {
          hitDropTarget(t, 'skill', caster);
          hit += 1;
          if (hit >= maxCount) {
            break;
          }
        }
      }
      return hit;
    };

    const triggerBumpersInCircle = (cx: number, cy: number, radius: number, maxCount = 99): number => {
      let hit = 0;
      for (const b of bumpers) {
        if (Math.hypot(b.x - cx, b.y - cy) <= radius + b.radius) {
          hitBumper(b, 'skill', caster);
          hit += 1;
          if (hit >= maxCount) {
            break;
          }
        }
      }
      return hit;
    };

    const triggerCone = (range: number, cosMin: number): void => {
      for (const b of bumpers) {
        const dx = b.x - caster.x;
        const dy = b.y - caster.y;
        const d = Math.hypot(dx, dy);
        if (d > EPS && d <= range + b.radius && (dx * ux + dy * uy) / d >= cosMin) {
          hitBumper(b, 'skill', caster);
        }
      }
      for (const t of targets) {
        if (t.down) {
          continue;
        }
        const dx = t.x - caster.x;
        const dy = t.y - caster.y;
        const d = Math.hypot(dx, dy);
        if (d > EPS && d <= range + PINBALL_TARGET_RADIUS && (dx * ux + dy * uy) / d >= cosMin) {
          hitDropTarget(t, 'skill', caster);
        }
      }
      if (shrine.active) {
        const dx = shrine.x - caster.x;
        const dy = shrine.y - caster.y;
        const d = Math.hypot(dx, dy);
        if (d > EPS && d <= range + shrine.radius && (dx * ux + dy * uy) / d >= cosMin) {
          hitShrine(shrine.x, shrine.y, false, caster);
        }
      }
      if (multiball.active) {
        const dx = multiball.x - caster.x;
        const dy = multiball.y - caster.y;
        const d = Math.hypot(dx, dy);
        if (d > EPS && d <= range + multiball.radius && (dx * ux + dy * uy) / d >= cosMin) {
          multiball.vx = ux * 12.2;
          multiball.vy = uy * 12.2;
          pushSpark(multiball.x, multiball.y, 0xd8f3ff, 1.8, 0.3);
        }
      }
    };

    const triggerBeam = (range: number, halfWidth: number): void => {
      const x1 = caster.x + ux * range;
      const y1 = caster.y + uy * range;
      for (const b of bumpers) {
        if (distPointToSeg(b.x, b.y, caster.x, caster.y, x1, y1).dist <= b.radius + halfWidth) {
          hitBumper(b, 'skill', caster);
        }
      }
      for (const t of targets) {
        if (!t.down && distPointToSeg(t.x, t.y, caster.x, caster.y, x1, y1).dist <= PINBALL_TARGET_RADIUS + halfWidth) {
          hitDropTarget(t, 'skill', caster);
        }
      }
      if (shrine.active && distPointToSeg(shrine.x, shrine.y, caster.x, caster.y, x1, y1).dist <= shrine.radius + halfWidth) {
        hitShrine(shrine.x, shrine.y, false, caster);
      }
    };

    const collectOrbsInCircle = (cx: number, cy: number, radius: number): void => {
      for (let i = orbs.length - 1; i >= 0; i -= 1) {
        const o = orbs[i]!;
        if (Math.hypot(o.x - cx, o.y - cy) <= radius) {
          addScoreFor(caster, o.value, o.x, o.y, {
            incrementCombo: false,
            feverGain: 3,
            ultGain: 3,
            color: 0xffe46b,
          });
          if (caster.team === 'red') {
            soundQueue.push({ kind: 'orb' });
          }
          orbs.splice(i, 1);
        }
      }
    };

    switch (caster.hero) {
      case 'hook': {
        if (slot === 1) {
          // 钩矛：优先勾住扇区金钟把自身拉向金钟爆弹，或远程勾翻牌/拉回白银副弹珠
          let hookedBell: BumperInternal | null = null;
          let bestDist = 11.5;
          for (const b of bumpers) {
            const dx = b.x - caster.x;
            const dy = b.y - caster.y;
            const d = Math.hypot(dx, dy);
            if (d > 1.5 && d < bestDist && (dx * ux + dy * uy) / d >= 0.72) {
              bestDist = d;
              hookedBell = b;
            }
          }
          if (hookedBell) {
            const dx = hookedBell.x - caster.x;
            const dy = hookedBell.y - caster.y;
            const d = Math.hypot(dx, dy) || 1;
            caster.vx = (dx / d) * 10.6;
            caster.vy = (dy / d) * 10.6;
            caster.allowOverCap = true;
            openActiveRam(caster);
            pushFloat(caster.x, caster.y - 1.1, '钩钟飞弹!', 0xffe46b);
          } else {
            triggerCone(10.0, 0.78);
            if (multiball.active) {
              const dx = multiball.x - caster.x;
              const dy = multiball.y - caster.y;
              const d = Math.hypot(dx, dy) || 1;
              if (d <= 10.5 && (dx * ux + dy * uy) / d >= 0.68) {
                multiball.vx = (-dx / d) * 11.0;
                multiball.vy = (-dy / d) * 11.0;
              }
            }
          }
        } else if (slot === 2) {
          triggerCone(3.4, 0.55);
        } else if (slot === 3) {
          buff.bumperBoostRemain = Math.max(buff.bumperBoostRemain, 1.4);
          triggerCone(4.8, 0.6);
        } else if (slot === 5) {
          triggerBeam(18.0, 1.35);
          collectOrbsInCircle(caster.x + ux * 8, caster.y + uy * 8, 5.5);
        }
        break;
      }
      case 'ring': {
        if (slot === 2) {
          triggerCone(5.4, 0.52);
        } else if (slot === 3) {
          buff.rampBoostRemain = Math.max(buff.rampBoostRemain, 1.8);
        } else if (slot === 4) {
          const cx = caster.x + ux * 4.0;
          const cy = caster.y + uy * 4.0;
          triggerTargetsInCircle(cx, cy, 3.0);
          triggerBumpersInCircle(cx, cy, 2.6);
        } else if (slot === 5) {
          const cx = Math.max(2.5, Math.min(MAP_WIDTH - 2.5, caster.x + ux * 5.2));
          const cy = Math.max(2.5, Math.min(MAP_HEIGHT - 2.5, caster.y + uy * 5.2));
          triggerBumpersInCircle(cx, cy, 4.6);
          triggerTargetsInCircle(cx, cy, 4.6);
          collectOrbsInCircle(cx, cy, 8.5);
          if (shrine.active && Math.hypot(shrine.x - cx, shrine.y - cy) <= 5.5) {
            hitShrine(shrine.x, shrine.y, true, caster);
          }
          if (multiball.active) {
            const dx = cx - multiball.x;
            const dy = cy - multiball.y;
            const d = Math.hypot(dx, dy) || 1;
            multiball.vx = (dx / d) * 11.5;
            multiball.vy = (dy / d) * 11.5;
          }
        }
        break;
      }
      case 'chain': {
        if (slot === 2) {
          buff.bumperBoostRemain = Math.max(buff.bumperBoostRemain, 1.5);
        } else if (slot === 3) {
          // 援勾抓金钟飞掠
          let targetBell: BumperInternal | null = null;
          let bestD = 9.5;
          for (const b of bumpers) {
            const d = Math.hypot(b.x - caster.x, b.y - caster.y);
            if (d > 1.4 && d < bestD) {
              bestD = d;
              targetBell = b;
            }
          }
          if (targetBell) {
            const dx = targetBell.x - caster.x;
            const dy = targetBell.y - caster.y;
            const d = Math.hypot(dx, dy) || 1;
            caster.vx = (dx / d) * 10.2;
            caster.vy = (dy / d) * 10.2;
            caster.allowOverCap = true;
          }
        } else if (slot === 4) {
          triggerBumpersInCircle(caster.x, caster.y, 5.2);
          triggerTargetsInCircle(caster.x, caster.y, 5.2);
          collectOrbsInCircle(caster.x, caster.y, 5.2);
        } else if (slot === 5) {
          // 圣律共鸣：重置冷却 + 点亮全场翻牌为双倍金标
          caster.pendingCdRefund = Math.max(caster.pendingCdRefund, 16);
          for (const t of targets) {
            if (!t.down) {
              t.gilded = true;
              t.flash = 0.5;
            }
          }
          triggerBumpersInCircle(caster.x, caster.y, 6.2);
          pushFloat(caster.x, caster.y - 1.3, '圣律共鸣 · 全靶鎏金!', 0x9cf7e0, 1.2);
        }
        break;
      }
      case 'nail': {
        if (slot === 2) {
          triggerCone(5.6, 0.58);
          buff.bumperBoostRemain = Math.max(buff.bumperBoostRemain, 1.1);
        } else if (slot === 3) {
          buff.bumperBoostRemain = Math.max(buff.bumperBoostRemain, 1.2);
          triggerCone(3.8, 0.5);
        } else if (slot === 4) {
          const ax = caster.x + ux * 4.2;
          const ay = caster.y + uy * 4.2;
          triggerTargetsInCircle(ax, ay, 2.6);
          triggerBumpersInCircle(ax, ay, 2.2);
        } else if (slot === 5) {
          triggerBumpersInCircle(caster.x, caster.y, 5.0);
          triggerTargetsInCircle(caster.x, caster.y, 5.0);
          if (shrine.active && Math.hypot(shrine.x - caster.x, shrine.y - caster.y) <= 5.5) {
            hitShrine(shrine.x, shrine.y, true, caster);
          }
        }
        break;
      }
      case 'arc': {
        if (slot === 1) {
          // 侧闪：若附近有领鸣钟顺势闪掠触发
          const lead = bumpers.find((b) => b.isLead);
          if (lead && Math.hypot(lead.x - caster.x, lead.y - caster.y) <= 6.5) {
            hitBumper(lead, 'skill', caster);
          }
          triggerTargetsInCircle(caster.x, caster.y, 2.8);
        } else if (slot === 3) {
          triggerTargetsInCircle(caster.x + ux * 3.5, caster.y + uy * 3.5, 2.8);
        } else if (slot === 4) {
          buff.rampBoostRemain = Math.max(buff.rampBoostRemain, 1.6);
          triggerTargetsInCircle(caster.x, caster.y, 3.0);
        } else if (slot === 5) {
          // 千雷穿影：3 连击自动敲响 6.5 格内最多 3 座机关
          let struck = triggerBumpersInCircle(caster.x, caster.y, 7.5, 2);
          struck += triggerTargetsInCircle(caster.x, caster.y, 7.5, 3 - Math.min(2, struck));
          if (struck === 0 && bumpers[0]) {
            hitBumper(bumpers[0], 'skill', caster);
          }
        }
        break;
      }
      case 'well': {
        if (slot === 2) {
          triggerBumpersInCircle(caster.x, caster.y, 4.2);
          triggerTargetsInCircle(caster.x, caster.y, 4.2);
        } else if (slot === 3) {
          const sx = caster.x + ux * 4.5;
          const sy = caster.y + uy * 4.5;
          triggerTargetsInCircle(sx, sy, 2.8);
          triggerBumpersInCircle(sx, sy, 2.4);
        } else if (slot === 4) {
          triggerBeam(8.0, 1.25);
          collectOrbsInCircle(caster.x + ux * 4, caster.y + uy * 4, 4.5);
        } else if (slot === 5) {
          const cx = caster.x + ux * 4.8;
          const cy = caster.y + uy * 4.8;
          triggerBumpersInCircle(cx, cy, 4.8);
          triggerTargetsInCircle(cx, cy, 4.8);
          collectOrbsInCircle(cx, cy, 6.0);
        }
        break;
      }
      case 'mirror': {
        if (slot === 2) {
          triggerBeam(13.5, 1.0);
        } else if (slot === 3) {
          triggerBumpersInCircle(caster.x, caster.y, 3.8);
          triggerTargetsInCircle(caster.x, caster.y, 3.8);
        } else if (slot === 4) {
          buff.bumperBoostRemain = Math.max(buff.bumperBoostRemain, 1.2);
        } else if (slot === 5) {
          // 圣镜棱光：远程折射敲响最近 3 座金钟 + 周围翻牌
          const sorted = [...bumpers].sort(
            (a, b) =>
              Math.hypot(a.x - caster.x, a.y - caster.y) -
              Math.hypot(b.x - caster.x, b.y - caster.y),
          );
          for (const b of sorted.slice(0, 3)) {
            hitBumper(b, 'skill', caster);
          }
          triggerTargetsInCircle(caster.x, caster.y, 6.2, 3);
        }
        break;
      }
      case 'quake': {
        if (slot === 1) {
          triggerCone(4.4, 0.35);
        } else if (slot === 2) {
          triggerBeam(7.6, 1.2);
        } else if (slot === 3) {
          const lx = Math.max(2, Math.min(MAP_WIDTH - 2, caster.x + ux * 4.5));
          const ly = Math.max(2, Math.min(MAP_HEIGHT - 2, caster.y + uy * 4.5));
          triggerBumpersInCircle(lx, ly, 3.4);
          triggerTargetsInCircle(lx, ly, 3.4);
          if (shrine.active && Math.hypot(shrine.x - lx, shrine.y - ly) <= 3.8) {
            hitShrine(shrine.x, shrine.y, true, caster);
          }
        } else if (slot === 5) {
          // 陨星贯阵：全屏震荡波震响全部金钟与沿线靶牌
          for (const b of bumpers) {
            hitBumper(b, 'skill', caster);
          }
          triggerBeam(9.5, 1.8);
          if (shrine.active) {
            hitShrine(shrine.x, shrine.y, true, caster);
          }
        }
        break;
      }
      case 'gale': {
        if (slot === 1) {
          triggerBeam(7.5, 1.15);
          collectOrbsInCircle(caster.x + ux * 4.0, caster.y + uy * 4.0, 3.5);
        } else if (slot === 2) {
          buff.rampBoostRemain = Math.max(buff.rampBoostRemain, 2.2);
        } else if (slot === 3) {
          triggerTargetsInCircle(caster.x + ux * 3.4, caster.y + uy * 3.4, 3.0);
        } else if (slot === 5) {
          triggerBumpersInCircle(caster.x, caster.y, 5.2);
          triggerTargetsInCircle(caster.x, caster.y, 5.2);
          collectOrbsInCircle(caster.x, caster.y, 8.0);
        }
        break;
      }
      case 'prism': {
        if (slot === 1) {
          triggerBeam(9.2, 1.1);
        } else if (slot === 2) {
          triggerBeam(7.0, 0.9);
          collectOrbsInCircle(caster.x + ux * 3.6, caster.y + uy * 3.6, 2.8);
        } else if (slot === 3) {
          buff.rampBoostRemain = Math.max(buff.rampBoostRemain, 2.4);
        } else if (slot === 5) {
          for (const b of bumpers) {
            if (Math.hypot(b.x - caster.x, b.y - caster.y) <= 7.5) {
              hitBumper(b, 'skill', caster);
            }
          }
          triggerBeam(10.5, 1.4);
          collectOrbsInCircle(caster.x, caster.y, 7.2);
        }
        break;
      }
    }
  };

  const skillHandler: NonCombatSkillHandler = {
    onSkillCast: handleSkillCast,
  };

  const buildLayout = (seed: string): void => {
    seedKey = seed;
    layoutIndex = pinballLayoutIndexForSeed(seedKey);
    const def = PINBALL_LAYOUTS[layoutIndex];
    layoutName = def.name;

    bumpers = def.bumpers.map((b, idx) => ({
      id: idx + 1,
      x: b.x,
      y: b.y,
      radius: PINBALL_BUMPER_RADIUS,
      isLead: idx === 0,
      hitFlash: 0,
      hitCount: 0,
      riderIcds: new Map(),
      multiIcd: 0,
    }));

    targets = [];
    let tid = 1;
    def.banks.forEach((bank, bankIdx) => {
      for (const t of bank.targets) {
        targets.push({
          id: tid++,
          bankIndex: bankIdx,
          x: t.x,
          y: t.y,
          nx: t.nx,
          ny: t.ny,
          down: false,
          gilded: false,
          flash: 0,
          resetCd: 0,
        });
      }
    });

    ramps = def.ramps.map((r) => {
      const dx = r.x1 - r.x0;
      const dy = r.y1 - r.y0;
      const len = Math.hypot(dx, dy) || 1;
      const dirX = dx / len;
      const dirY = dy / len;
      const rampOrbs: RampOrbInternal[] = [0.22, 0.52, 0.82].map((u) => ({
        x: r.x0 + dx * u,
        y: r.y0 + dy * u,
        taken: false,
        respawnRemain: 0,
      }));
      return {
        id: r.id,
        x0: r.x0,
        y0: r.y0,
        x1: r.x1,
        y1: r.y1,
        halfWidth: r.halfWidth,
        dirX,
        dirY,
        len,
        activeFlash: 0,
        riderTriggerCds: new Map(),
        orbs: rampOrbs,
      };
    });

    shrine = {
      x: def.shrine.x,
      y: def.shrine.y,
      radius: PINBALL_SHRINE_RADIUS,
      active: false,
      remain: 0,
      total: 8.0,
      hits: 0,
      hitsNeeded: 3,
      hitCd: 0,
      flash: 0,
    };
  };

  const stepMultiball = (dt: number, player: BallBody | null): void => {
    if (!multiball.active) {
      return;
    }
    multiball.riderTouchCd = Math.max(0, multiball.riderTouchCd - dt);

    // 复用沉磁井吸力与障碍反弹
    const fakeBody = {
      id: -9001,
      x: multiball.x,
      y: multiball.y,
      vx: multiball.vx,
      vy: multiball.vy,
      radius: multiball.radius,
      team: player?.team,
      inPlay: true,
      phaseRemain: 0,
      airborneRemain: 0,
    } as BallBody;
    applyMagnetWellPull([fakeBody], dt);
    multiball.vx = fakeBody.vx;
    multiball.vy = fakeBody.vy;

    multiball.x += multiball.vx * dt;
    multiball.y += multiball.vy * dt;

    // 轻阻尼 + 保底巡航速度，让白银副弹珠持续活跃
    const damp = Math.exp(-0.22 * dt);
    multiball.vx *= damp;
    multiball.vy *= damp;
    const spd = Math.hypot(multiball.vx, multiball.vy);
    if (spd < 5.6 && spd > EPS) {
      const s = 5.6 / spd;
      multiball.vx *= s;
      multiball.vy *= s;
    } else if (spd > 13.5) {
      const s = 13.5 / spd;
      multiball.vx *= s;
      multiball.vy *= s;
    }

    // 墙面反弹
    const r = multiball.radius;
    const minX = r;
    const maxX = MAP_WIDTH - r;
    const minY = r;
    const maxY = MAP_HEIGHT - r;
    if (multiball.x < minX) {
      multiball.x = minX;
      multiball.vx = Math.abs(multiball.vx) * 0.96;
    } else if (multiball.x > maxX) {
      multiball.x = maxX;
      multiball.vx = -Math.abs(multiball.vx) * 0.96;
    }
    if (multiball.y < minY) {
      multiball.y = minY;
      multiball.vy = Math.abs(multiball.vy) * 0.96;
    } else if (multiball.y > maxY) {
      multiball.y = maxY;
      multiball.vy = -Math.abs(multiball.vy) * 0.96;
    }

    // 镜壁 / 索桩 / 囚环交互
    fakeBody.x = multiball.x;
    fakeBody.y = multiball.y;
    fakeBody.vx = multiball.vx;
    fakeBody.vy = multiball.vy;
    resolveAllMirrorWalls(fakeBody);
    resolveAllPrismBoards(fakeBody);
    resolveAllStakes(fakeBody);
    resolveTrapCages([fakeBody]);
    multiball.x = fakeBody.x;
    multiball.y = fakeBody.y;
    multiball.vx = fakeBody.vx;
    multiball.vy = fakeBody.vy;

    // 撞金钟
    for (const b of bumpers) {
      const dx = multiball.x - b.x;
      const dy = multiball.y - b.y;
      const d = Math.hypot(dx, dy);
      const minD = multiball.radius + b.radius;
      if (d < minD) {
        const nx = d > EPS ? dx / d : 1;
        const ny = d > EPS ? dy / d : 0;
        multiball.x = b.x + nx * minD;
        multiball.y = b.y + ny * minD;
        const vn = multiball.vx * nx + multiball.vy * ny;
        if (vn < 0) {
          multiball.vx -= 1.96 * vn * nx;
          multiball.vy -= 1.96 * vn * ny;
        }
        const curSpd = Math.hypot(multiball.vx, multiball.vy);
        const targetSpd = Math.min(13.0, Math.max(8.8, curSpd + 1.4));
        if (curSpd > EPS) {
          multiball.vx = (multiball.vx / curSpd) * targetSpd;
          multiball.vy = (multiball.vy / curSpd) * targetSpd;
        }
        hitBumper(b, 'multiball', player ?? undefined);
      }
    }

    // 撞翻牌靶
    for (const t of targets) {
      if (t.down) {
        continue;
      }
      if (Math.hypot(multiball.x - t.x, multiball.y - t.y) <= multiball.radius + PINBALL_TARGET_RADIUS + 0.12) {
        hitDropTarget(t, 'multiball', player ?? undefined);
      }
    }

    // 撞中央圣箱
    if (shrine.active) {
      const dx = multiball.x - shrine.x;
      const dy = multiball.y - shrine.y;
      const d = Math.hypot(dx, dy);
      const minD = multiball.radius + shrine.radius;
      if (d < minD) {
        const nx = d > EPS ? dx / d : 1;
        const ny = d > EPS ? dy / d : 0;
        multiball.x = shrine.x + nx * minD;
        multiball.y = shrine.y + ny * minD;
        const vn = multiball.vx * nx + multiball.vy * ny;
        if (vn < 0) {
          multiball.vx -= 1.9 * vn * nx;
          multiball.vy -= 1.9 * vn * ny;
        }
        hitShrine(multiball.x, multiball.y, false, player ?? undefined);
      }
    }

    // 骑士身体或枪尖击打副弹珠
    if (player && player.inPlay && multiball.riderTouchCd <= 0) {
      const tip = spearTipPos(player);
      const aim = spearAimDir(player);
      const tipDist = Math.hypot(multiball.x - tip.x, multiball.y - tip.y);
      const bodyDist = Math.hypot(multiball.x - player.x, multiball.y - player.y);
      if (tipDist <= multiball.radius + SPEAR_TIP_RADIUS + 0.28) {
        const pSpd = Math.hypot(player.vx, player.vy);
        const shotSpd = Math.min(13.2, Math.max(9.5, pSpd + 3.2));
        multiball.vx = aim.x * shotSpd;
        multiball.vy = aim.y * shotSpd;
        multiball.riderTouchCd = 0.22;
        pushSpark(multiball.x, multiball.y, 0xd8f3ff, 1.6, 0.28);
      } else if (bodyDist < multiball.radius + (player.radius || BALL_RADIUS)) {
        const nx = bodyDist > EPS ? (multiball.x - player.x) / bodyDist : aim.x;
        const ny = bodyDist > EPS ? (multiball.y - player.y) / bodyDist : aim.y;
        const minD = multiball.radius + (player.radius || BALL_RADIUS);
        multiball.x = player.x + nx * minD;
        multiball.y = player.y + ny * minD;
        const pSpd = Math.hypot(player.vx, player.vy);
        const launch = Math.min(12.6, Math.max(8.4, pSpd + 2.4));
        multiball.vx = nx * launch;
        multiball.vy = ny * launch;
        multiball.riderTouchCd = 0.18;
        pushSpark(multiball.x, multiball.y, 0xd8f3ff, 1.4, 0.25);
      }
    }

    multiball.spin += Math.hypot(multiball.vx, multiball.vy) * dt * 1.4;
    multiball.trail.push({ x: multiball.x, y: multiball.y });
    if (multiball.trail.length > 12) {
      multiball.trail.shift();
    }
  };

  return {
    reset(roster, opts) {
      buildLayout(opts?.seedKey ?? pinballDailySeedKey());
      riders.clear();
      lastRoster = roster;
      feverCharge = 0;
      feverActive = false;
      feverRemain = 0;
      feverCount = 0;
      timeBonusSec = 0;
      shrineProgress = 0;
      orbs = [];
      sparks = [];
      pendingFloats = [];
      pendingToast = null;
      pendingExtraTime = 0;
      soundQueue = [];
      runGhost = [];
      nextGhostSampleAt = 0;
      clockSec = 0;
      multiball = {
        active: false,
        x: MAP_WIDTH * 0.5,
        y: MAP_HEIGHT * 0.5,
        vx: 0,
        vy: 0,
        radius: PINBALL_MULTIBALL_RADIUS,
        spin: 0,
        riderTouchCd: 0,
        trail: [],
      };
      activePlayer = roster.find((b) => b.team === 'red') ?? roster[0] ?? null;
      for (const ball of roster) {
        ball.nonCombatNoDamage = undefined;
        const isHeavy = heroArchetypeOf(ball.hero).id === 'heavy';
        ball.pinballBuff = createPinballRiderBuff(isHeavy);
        ensureRider(ball);
      }
      recomputeRanks();
      registerNonCombatSkillHandler(skillHandler);
    },

    setBestGhost(ghost) {
      bestGhost = ghost && ghost.length >= 2 ? ghost : null;
    },

    tick(dt, elapsedSec, roster, wallHitIds) {
      const step = Math.max(0, dt);
      clockSec = elapsedSec;
      lastRoster = roster;
      pendingFloats = [];
      pendingToast = null;
      pendingExtraTime = 0;

      const player = roster.find((b) => b.team === 'red') ?? roster[0] ?? null;
      activePlayer = player;

      // 推进所有骑手 buff、短控上限与连击窗口
      for (const ball of roster) {
        const st = ensureRider(ball);
        if (st.combo > 0) {
          st.comboRemain -= step;
          if (st.comboRemain <= 0) {
            st.combo = 0;
            st.comboRemain = 0;
          }
        }
        if (!ball.pinballBuff) {
          ball.pinballBuff = createPinballRiderBuff(heroArchetypeOf(ball.hero).id === 'heavy');
        }
        ball.pinballBuff.bumperBoostRemain = Math.max(0, ball.pinballBuff.bumperBoostRemain - step);
        ball.pinballBuff.rampBoostRemain = Math.max(0, ball.pinballBuff.rampBoostRemain - step);
        ball.pinballBuff.skillSurgeRemain = Math.max(0, ball.pinballBuff.skillSurgeRemain - step);
        ball.pinballBuff.feverActive = feverActive && ball.team === 'red';
        if (ball.inPlay) {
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
        }
      }

      if (feverActive) {
        feverRemain -= step;
        feverCharge = Math.max(0, (feverRemain / PINBALL_FEVER_DURATION_SEC) * PINBALL_FEVER_CHARGE_MAX);
        if (feverRemain <= 0) {
          feverActive = false;
          feverRemain = 0;
          feverCharge = 0;
          multiball.active = false;
          if (player?.pinballBuff) {
            player.pinballBuff.feverActive = false;
          }
          // 恢复单一黄金领鸣钟
          bumpers.forEach((b, idx) => {
            b.isLead = idx === Math.floor(random() * bumpers.length);
          });
        }
      }

      for (const b of bumpers) {
        b.hitFlash = Math.max(0, b.hitFlash - step);
        b.multiIcd = Math.max(0, b.multiIcd - step);
        for (const [rid, rem] of b.riderIcds) {
          if (rem - step <= 0) {
            b.riderIcds.delete(rid);
          } else {
            b.riderIcds.set(rid, rem - step);
          }
        }
      }
      for (const t of targets) {
        t.flash = Math.max(0, t.flash - step);
        if (t.resetCd > 0) {
          t.resetCd -= step;
          if (t.resetCd <= 0) {
            t.down = false;
            t.flash = 0.35;
          }
        }
      }
      for (const r of ramps) {
        r.activeFlash = Math.max(0, r.activeFlash - step);
        for (const [rid, rem] of r.riderTriggerCds) {
          if (rem - step <= 0) {
            r.riderTriggerCds.delete(rid);
          } else {
            r.riderTriggerCds.set(rid, rem - step);
          }
        }
        for (const orb of r.orbs) {
          if (orb.taken) {
            orb.respawnRemain -= step;
            if (orb.respawnRemain <= 0) {
              orb.taken = false;
            }
          }
        }
      }
      if (shrine.active) {
        shrine.remain -= step;
        shrine.hitCd = Math.max(0, shrine.hitCd - step);
        shrine.flash = Math.max(0, shrine.flash - step);
        if (shrine.remain <= 0) {
          shrine.active = false;
          shrine.remain = 0;
        }
      }
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        sparks[i]!.remain -= step;
        if (sparks[i]!.remain <= 0) {
          sparks.splice(i, 1);
        }
      }

      // 全场 4 骑共同与台面机关交互
      for (const rider of roster) {
        if (!rider.inPlay) {
          continue;
        }
        const pr = rider.radius || BALL_RADIUS;
        const tip = spearTipPos(rider);
        const st = ensureRider(rider);
        const isMe = rider.team === 'red';

        // 0. 外墙金铆反弹火花与金角折弹
        if (wallHitIds.includes(rider.id)) {
          const cornerNear =
            (rider.x <= 4.2 || rider.x >= MAP_WIDTH - 4.2) &&
            (rider.y <= 4.2 || rider.y >= MAP_HEIGHT - 4.2);
          pushSpark(rider.x, rider.y, cornerNear ? 0xffe46b : 0xf4c46d, cornerNear ? 1.7 : 1.15, 0.28);
          if (isMe) {
            soundQueue.push({ kind: 'wallRivet' });
          }
          if (cornerNear) {
            addScoreFor(rider, 60, rider.x, rider.y - 0.7, {
              incrementCombo: false,
              feverGain: 3,
              ultGain: 3,
              label: '金角折弹',
              color: 0xffd252,
              scaleMul: 0.92,
            });
          }
        }

        // 1. 皇家金钟物理碰撞 + 高弹性弹射
        for (const b of bumpers) {
          const dx = rider.x - b.x;
          const dy = rider.y - b.y;
          const d = Math.hypot(dx, dy);
          const minD = pr + b.radius;
          if (d < minD && rider.airborneRemain <= 0) {
            const nx = d > EPS ? dx / d : 1;
            const ny = d > EPS ? dy / d : 0;
            rider.x = b.x + nx * minD;
            rider.y = b.y + ny * minD;
            const vn = rider.vx * nx + rider.vy * ny;
            if (vn < 0) {
              const tx = rider.vx - vn * nx;
              const ty = rider.vy - vn * ny;
              rider.vx = tx * 0.99 - 0.96 * vn * nx;
              rider.vy = ty * 0.99 - 0.96 * vn * ny;
            }
            const curSpd = Math.hypot(rider.vx, rider.vy);
            const floorSpd = feverActive ? PINBALL_FEVER_MIN_BOUNCE_SPEED : PINBALL_BUMPER_MIN_BOUNCE_SPEED;
            const targetSpd = Math.min(PINBALL_SPEED_CAP, Math.max(floorSpd, curSpd + PINBALL_BUMPER_BOOST_ADD));
            if (curSpd > EPS) {
              rider.vx = (rider.vx / curSpd) * targetSpd;
              rider.vy = (rider.vy / curSpd) * targetSpd;
            } else {
              rider.vx = nx * targetSpd;
              rider.vy = ny * targetSpd;
            }
            rider.allowOverCap = true;
            rider.fineTuneRemain = Math.max(rider.fineTuneRemain, PINBALL_FINE_TUNE_SEC);
            rider.wallReboundReady = true;
            openActiveRam(rider);
            if (rider.pinballBuff) {
              rider.pinballBuff.bumperBoostRemain = Math.max(rider.pinballBuff.bumperBoostRemain, 0.95);
            }
            hitBumper(b, 'rider', rider);
          } else if (Math.hypot(tip.x - b.x, tip.y - b.y) <= b.radius + SPEAR_TIP_RADIUS + 0.14) {
            hitBumper(b, 'rider', rider);
          }
        }

        // 2. 圣徽翻牌靶（枪尖线段或身体擦撞）
        for (const t of targets) {
          if (t.down) {
            continue;
          }
          const segDist = distPointToSeg(t.x, t.y, rider.x, rider.y, tip.x, tip.y).dist;
          const bodyDist = Math.hypot(rider.x - t.x, rider.y - t.y);
          if (
            segDist <= PINBALL_TARGET_RADIUS + SPEAR_TIP_RADIUS + 0.22 ||
            bodyDist <= pr + PINBALL_TARGET_RADIUS + 0.08
          ) {
            hitDropTarget(t, 'rider', rider);
          }
        }

        // 3. 青岚弹射轨（顺向破限飙速 + 星辉珠 + 交替双环共振）
        const rSpd = Math.hypot(rider.vx, rider.vy);
        for (const r of ramps) {
          const proj = distPointToSeg(rider.x, rider.y, r.x0, r.y0, r.x1, r.y1);
          if (proj.dist <= r.halfWidth + pr * 0.45) {
            const align = rSpd > EPS ? (rider.vx * r.dirX + rider.vy * r.dirY) / rSpd : 1;
            if (align >= 0.35) {
              const targetSpd = Math.min(PINBALL_SPEED_CAP, Math.max(rSpd, PINBALL_RAMP_TARGET_SPEED));
              rider.vx = r.dirX * targetSpd;
              rider.vy = r.dirY * targetSpd;
              rider.allowOverCap = true;
              rider.fineTuneRemain = Math.max(rider.fineTuneRemain, PINBALL_FINE_TUNE_SEC);
              if (rider.pinballBuff) {
                rider.pinballBuff.rampBoostRemain = Math.max(rider.pinballBuff.rampBoostRemain, 1.15);
              }
              r.activeFlash = 0.45;
              if ((r.riderTriggerCds.get(rider.id) ?? 0) <= 0) {
                r.riderTriggerCds.set(rider.id, 1.25);
                const isCrossLoop =
                  st.lastRampId >= 0 && st.lastRampId !== r.id && elapsedSec - st.lastRampAt <= 9.0;
                st.lastRampId = r.id;
                st.lastRampAt = elapsedSec;
                if (isMe) {
                  soundQueue.push({ kind: 'ramp', crossLoop: isCrossLoop });
                }
                if (isCrossLoop) {
                  st.crossLoops += 1;
                  addScoreFor(rider, 600, rider.x, rider.y - 1.1, {
                    incrementCombo: true,
                    feverGain: 15,
                    ultGain: 14,
                    label: '双轨共振!',
                    color: 0x62f2ff,
                    scaleMul: 1.2,
                  });
                }
              }
            }
          }
          // 吃轨上星辉珠
          for (const orb of r.orbs) {
            if (!orb.taken && Math.hypot(rider.x - orb.x, rider.y - orb.y) <= pr + PINBALL_ORB_RADIUS + 0.35) {
              orb.taken = true;
              orb.respawnRemain = 4.2;
              addScoreFor(rider, 80, orb.x, orb.y - 0.5, {
                incrementCombo: false,
                feverGain: 3.5,
                ultGain: 3,
                color: 0x7ef2ff,
                scaleMul: 0.9,
              });
              if (isMe) {
                soundQueue.push({ kind: 'orb' });
              }
            }
          }
        }

        // 4. 中央圣殿宝箱轮盘
        if (shrine.active) {
          const dx = rider.x - shrine.x;
          const dy = rider.y - shrine.y;
          const d = Math.hypot(dx, dy);
          const minD = pr + shrine.radius;
          const tipD = Math.hypot(tip.x - shrine.x, tip.y - shrine.y);
          if (d < minD) {
            const nx = d > EPS ? dx / d : 1;
            const ny = d > EPS ? dy / d : 0;
            rider.x = shrine.x + nx * minD;
            rider.y = shrine.y + ny * minD;
            const vn = rider.vx * nx + rider.vy * ny;
            if (vn < 0) {
              rider.vx -= 1.9 * vn * nx;
              rider.vy -= 1.9 * vn * ny;
            }
            const curS = Math.hypot(rider.vx, rider.vy);
            if (curS > EPS && curS < 7.2) {
              rider.vx = (rider.vx / curS) * 7.2;
              rider.vy = (rider.vy / curS) * 7.2;
            }
            rider.fineTuneRemain = Math.max(rider.fineTuneRemain, PINBALL_FINE_TUNE_SEC);
            hitShrine(shrine.x + nx * shrine.radius, shrine.y + ny * shrine.radius, rider.activeRamRemain > 0, rider);
          } else if (tipD <= shrine.radius + SPEAR_TIP_RADIUS + 0.15) {
            hitShrine(tip.x, tip.y, false, rider);
          }
        }
      }

      // 5. 散落金币珠运动与最近活骑磁吸拾取
      for (let i = orbs.length - 1; i >= 0; i -= 1) {
        const o = orbs[i]!;
        o.remain -= step;
        if (o.remain <= 0) {
          orbs.splice(i, 1);
          continue;
        }
        const damp = Math.exp(-2.2 * step);
        o.vx *= damp;
        o.vy *= damp;
        o.x += o.vx * step;
        o.y += o.vy * step;
        const clamped = clampInsideArena(o.x, o.y, PINBALL_ORB_RADIUS);
        o.x = clamped.x;
        o.y = clamped.y;

        let nearest: BallBody | null = null;
        let bestD = Infinity;
        for (const r of roster) {
          if (!r.inPlay) {
            continue;
          }
          const d = Math.hypot(r.x - o.x, r.y - o.y);
          if (d < bestD) {
            bestD = d;
            nearest = r;
          }
        }
        if (nearest) {
          const nr = nearest.radius || BALL_RADIUS;
          if (bestD <= nr + PINBALL_ORB_RADIUS + 0.5) {
            addScoreFor(nearest, o.value, o.x, o.y - 0.5, {
              incrementCombo: false,
              feverGain: 2.5,
              ultGain: 3,
              color: 0xffe46b,
              scaleMul: 0.92,
            });
            if (nearest.team === 'red') {
              soundQueue.push({ kind: 'orb' });
            }
            orbs.splice(i, 1);
          } else if (bestD <= 4.2 && bestD > EPS) {
            const pull = (1 - bestD / 4.2) * 14.0 * step;
            o.vx += ((nearest.x - o.x) / bestD) * pull;
            o.vy += ((nearest.y - o.y) / bestD) * pull;
          }
        }
      }

      // 玩家幽灵车采样
      if (player && player.inPlay && elapsedSec >= nextGhostSampleAt && runGhost.length < PINBALL_GHOST_MAX_POINTS) {
        const deg = Math.round((Math.atan2(player.facingY, player.facingX) * 180) / Math.PI);
        runGhost.push([
          Math.round(elapsedSec * 10),
          Math.round(player.x * 10),
          Math.round(player.y * 10),
          deg,
        ]);
        nextGhostSampleAt = elapsedSec + PINBALL_GHOST_SAMPLE_SEC;
      }

      stepMultiball(step, player);
      recomputeRanks();

      return {
        floats: pendingFloats,
        toast: pendingToast,
        extraTimeSec: pendingExtraTime,
      };
    },

    handleKnockout(victim, killer, roster) {
      const floats: PinballFloatTag[] = [];
      const vSt = ensureRider(victim);
      const hadCombo = vSt.combo >= 3;
      vSt.combo = 0;
      vSt.comboRemain = 0;
      if (hadCombo) {
        floats.push({
          x: victim.x,
          y: victim.y - 0.85,
          text: '连击中断!',
          color: 0xff7b7b,
          scaleMul: 1.06,
        });
      }

      let killerHealed = 0;
      let killerBonus = 0;
      if (killer && killer.id !== victim.id && killer.inPlay) {
        const kSt = ensureRider(killer);
        kSt.kills += 1;
        killerBonus = PINBALL_KILL_BONUS_SCORE;
        kSt.score += killerBonus;
        const beforeHp = killer.hp;
        killer.hp = Math.min(killer.maxHp, killer.hp + PINBALL_KILL_HEAL);
        killerHealed = Math.max(0, killer.hp - beforeHp);
        gainUltEnergy(killer, PINBALL_KILL_ULT);
        if (killer.team === 'red' && !feverActive) {
          feverCharge = Math.min(PINBALL_FEVER_CHARGE_MAX, feverCharge + PINBALL_KILL_FEVER_BONUS);
          if (feverCharge >= PINBALL_FEVER_CHARGE_MAX) {
            triggerFever();
          }
        }
        floats.push({
          x: killer.x,
          y: killer.y - 1.15,
          text: `撞飞掠分 +${PINBALL_KILL_BONUS_SCORE}!`,
          color: 0xffe46b,
          scaleMul: 1.26,
        });
      }

      let bestSpawn = PINBALL_SPAWNS[0]!;
      let bestMinDist = -1;
      for (const sp of PINBALL_SPAWNS) {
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
        delaySec: PINBALL_REVIVE_DELAY_SEC,
        killerHealed,
        killerBonus,
        floats,
      };
    },

    toBotContext(): PinballBotContext {
      return {
        bumpers: bumpers.map((b) => ({ x: b.x, y: b.y, isLead: b.isLead || feverActive })),
        targets: targets.map((t) => ({ x: t.x, y: t.y, down: t.down, gilded: t.gilded })),
        ramps: ramps.map((r) => ({ x0: r.x0, y0: r.y0, dirX: r.dirX, dirY: r.dirY })),
        shrine: { x: shrine.x, y: shrine.y, active: shrine.active },
        orbs: orbs.map((o) => ({ x: o.x, y: o.y })),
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

    getPlayerRunTelemetry() {
      recomputeRanks();
      const me = playerState();
      const myScore = me?.score ?? 0;
      return {
        score: myScore,
        rank: me?.rank ?? 1,
        maxCombo: me?.maxCombo ?? 0,
        grade: pinballGradeForScore(myScore),
        bankClears: me?.bankClears ?? 0,
        jackpots: me?.jackpots ?? 0,
        feverCount,
        seedKey,
        ghost: runGhost.slice(),
      };
    },

    snapshot(elapsedSec = clockSec, roster = lastRoster): PinballSnapshot {
      recomputeRanks();
      const riderList: PinballRiderStatus[] = [...riders.values()]
        .sort((a, b) => a.rank - b.rank)
        .map((r) => {
          const ball = roster.find((b) => b.id === r.ballId);
          return {
            ballId: r.ballId,
            team: r.team,
            label: ball?.label ?? `${teamMetaOf(r.team).short}骑`,
            hero: ball?.hero ?? 'hook',
            score: r.score,
            combo: r.combo,
            maxCombo: r.maxCombo,
            kills: r.kills,
            rank: r.rank,
            isPlayer: r.team === 'red',
          };
        });
      const me = playerState();
      const myScore = me?.score ?? 0;
      const myCombo = me?.combo ?? 0;
      return {
        score: myScore,
        combo: myCombo,
        maxCombo: me?.maxCombo ?? 0,
        comboRemain: me?.comboRemain ?? 0,
        comboWindow: currentComboWindow(),
        multiplier: pinballMultiplierForCombo(myCombo) * (feverActive ? 2 : 1),
        feverCharge,
        feverActive,
        feverRemain,
        feverTotal: PINBALL_FEVER_DURATION_SEC,
        feverCount,
        bankClears: me?.bankClears ?? 0,
        jackpots: me?.jackpots ?? 0,
        crossLoops: me?.crossLoops ?? 0,
        timeBonusSec,
        grade: pinballGradeForScore(myScore),
        playerRank: me?.rank ?? 1,
        leaderTeam: riderList[0]?.team,
        riders: riderList,
        seedKey,
        layoutIndex,
        layoutName,
        bumpers: bumpers.map((b) => ({
          id: b.id,
          x: b.x,
          y: b.y,
          radius: b.radius,
          isLead: b.isLead || feverActive,
          hitFlash: b.hitFlash,
          hitCount: b.hitCount,
        })),
        targets: targets.map((t) => ({
          id: t.id,
          bankIndex: t.bankIndex,
          x: t.x,
          y: t.y,
          nx: t.nx,
          ny: t.ny,
          down: t.down,
          gilded: t.gilded,
          flash: t.flash,
        })),
        ramps: ramps.map((r) => ({
          id: r.id,
          x0: r.x0,
          y0: r.y0,
          x1: r.x1,
          y1: r.y1,
          halfWidth: r.halfWidth,
          dirX: r.dirX,
          dirY: r.dirY,
          activeFlash: r.activeFlash,
          orbs: r.orbs.map((o) => ({ x: o.x, y: o.y, taken: o.taken })),
        })),
        shrine: {
          x: shrine.x,
          y: shrine.y,
          radius: shrine.radius,
          active: shrine.active,
          remain: shrine.remain,
          total: shrine.total,
          hits: shrine.hits,
          hitsNeeded: shrine.hitsNeeded,
          chargeRatio: shrine.active ? 1 : Math.min(1, shrineProgress / 2),
          flash: shrine.flash,
        },
        orbs: orbs.map((o) => ({ ...o })),
        multiball: {
          active: multiball.active,
          x: multiball.x,
          y: multiball.y,
          vx: multiball.vx,
          vy: multiball.vy,
          radius: multiball.radius,
          spin: multiball.spin,
          trail: multiball.trail.map((p) => ({ ...p })),
        },
        sparks: sparks.map((s) => ({ ...s })),
        ghostPose: interpolateGhost(bestGhost, elapsedSec),
      };
    },
  };
}

export function disposeRoyalPinballHooks(): void {
  clearNonCombatSkillHandler();
}

registerRoyalPinballModule({
  createController: (random) => createRoyalPinballController(random),
});
