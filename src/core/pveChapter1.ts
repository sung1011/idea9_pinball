import { LARGE_MAP_HEIGHT, LARGE_MAP_POSTS, LARGE_MAP_POST_RADIUS, LARGE_MAP_WIDTH } from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { applyHpLoss } from './hpLoss';
import type { BountyFloatNotice, KnockoutNotice, MatchEvent } from './matchSession';
import type {
  PveActId,
  PveBossHudState,
  PveChainLink,
  PveGateLock,
  PveGrade,
  PveObjectiveMarker,
  PveSnapshot,
  PveTelegraph,
  PveUnitRole,
  PveUrgentState,
} from './pveTypes';
import { TEAM_META } from './teamMeta';
import { ULT_ENERGY_MAX } from './ultEnergy';

export const PVE_CH1_POOL_SIZE = 30;
export const PVE_CH1_PLAYER_MAX_HP = 420;
export const PVE_CH1_MAX_LIVES = 3;
export const PVE_CH1_GATE_X = 63.5;
export const PVE_CH1_TIME_LIMIT_SEC = 300;

const FLAG_SPOTS = [
  { x: 29.5, y: 12.0, label: '北营帅旗' },
  { x: 46.5, y: 23.0, label: '中军帅旗' },
  { x: 31.0, y: 34.0, label: '南营帅旗' },
] as const;

const GATE_LOCK_SPOTS = [
  { index: 0 as const, x: PVE_CH1_GATE_X - 0.3, y: 16.5 },
  { index: 1 as const, x: PVE_CH1_GATE_X - 0.3, y: 29.5 },
] as const;

const CART_SPAWN_SPOTS = [
  { x: 37.5, y: 16.0 },
  { x: 37.5, y: 30.0 },
] as const;

const SCOUT_WAYPOINTS = [
  { x: 14.0, y: 39.0 },
  { x: 14.5, y: 9.5 },
  { x: 36.0, y: 7.5 },
  { x: 57.5, y: 7.5 },
] as const;

type UnitMeta = {
  role: PveUnitRole;
  campIndex: number;
  aiClock: number;
  attackCd: number;
  shieldDirX: number;
  shieldDirY: number;
  waypointIdx: number;
};

type BossMode = 'stalk' | 'bullWindup' | 'bullCharge' | 'chainRitual' | 'broken' | 'stagger';

export type PveChapter1TickOut = {
  extraHits: CollisionHit[];
  knockouts: KnockoutNotice[];
  floats: BountyFloatNotice[];
  events: MatchEvent[];
  playerDied: boolean;
  finished: 'win' | 'lose' | null;
  finishReason: string;
};

export type PveChapter1Controller = {
  reset: (roster: BallBody[]) => void;
  tick: (roster: BallBody[], dt: number, frameHits: readonly CollisionHit[], elapsedSec: number) => PveChapter1TickOut;
  snapshot: (roster: readonly BallBody[], elapsedSec: number) => PveSnapshot;
  gateBarrierX: () => number | null;
  respawnRemainOf: (playerId: number) => number;
  debugForceAct: (roster: BallBody[], act: PveActId) => void;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function unitOf(dx: number, dy: number): { x: number; y: number; dist: number } {
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) {
    return { x: 1, y: 0, dist: 0 };
  }
  return { x: dx / dist, y: dy / dist, dist };
}

function distPointToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-9) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const cross = (ox: number, oy: number, px: number, py: number, qx: number, qy: number) =>
    (px - ox) * (qy - oy) - (py - oy) * (qx - ox);
  const d1 = cross(cx, cy, dx, dy, ax, ay);
  const d2 = cross(cx, cy, dx, dy, bx, by);
  const d3 = cross(ax, ay, bx, by, cx, cy);
  const d4 = cross(ax, ay, bx, by, dx, dy);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function distSegmentToSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): number {
  if (segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy)) {
    return 0;
  }
  return Math.min(
    distPointToSegment(ax, ay, cx, cy, dx, dy),
    distPointToSegment(bx, by, cx, cy, dx, dy),
    distPointToSegment(cx, cy, ax, ay, bx, by),
    distPointToSegment(dx, dy, ax, ay, bx, by),
  );
}

export function createPveChapter1Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 11.0,
    y: 23.0,
    color: TEAM_META.red.main,
    label: '钩刺',
    facingX: 1,
    facingY: 0,
    hp: PVE_CH1_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 11.0,
    spawnY: 23.0,
    hero: 'hook',
  });
  player.maxHp = PVE_CH1_PLAYER_MAX_HP;
  player.hp = PVE_CH1_PLAYER_MAX_HP;
  balls.push(player);

  for (let i = 0; i < PVE_CH1_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `敌兵${i + 1}`,
      facingX: -1,
      facingY: 0,
      hp: 30,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 42,
      spawnY: 23,
      hero: 'hook',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

export function createPveChapter1Controller(): PveChapter1Controller {
  const metas = new Map<number, UnitMeta>();

  let act: PveActId = 'act1_flags';
  let flagsDestroyed = 0;
  let flagIds: number[] = [];
  const gateLocks: [PveGateLock, PveGateLock] = [
    { index: 0, x: GATE_LOCK_SPOTS[0].x, y: GATE_LOCK_SPOTS[0].y, broken: false },
    { index: 1, x: GATE_LOCK_SPOTS[1].x, y: GATE_LOCK_SPOTS[1].y, broken: false },
  ];
  let gateIntact = true;

  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH1_MAX_LIVES;
  let playerRespawnRemain = 0;
  let waveTimer = 0;
  let actElapsed = 0;

  // 第二幕紧急军令：截杀赤羽传令快马
  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 32;
  let scoutBallId = -1;

  // 第三幕主帅 Boss：重锤督军 · 铁屠
  let bossBallId = -1;
  let bossMode: BossMode = 'stalk';
  let bossTimer = 0;
  let bossPosture = 100;
  const bossMaxPosture = 100;
  let bossBrokenRemain = 0;
  let bossChargeDirX = -1;
  let bossChargeDirY = 0;
  let bossActionCycle = 0;

  let cleared = false;
  let failed = false;

  const clearSlot = (b: BallBody): void => {
    b.inPlay = false;
    b.vx = 0;
    b.vy = 0;
    b.x = -30;
    b.y = -30;
    b.stunRemain = 0;
    b.silenceRemain = 0;
    b.pinRemain = 0;
    b.pinLocked = false;
    b.shieldRemain = 0;
    b.shieldMul = 1;
    b.armorRemain = 0;
    b.armorMul = 1;
    b.burnRemain = 0;
    b.invincibleRemain = 0;
    b.allowOverCap = false;
    b.hookYankRemain = 0;
    b.pveShieldIntact = false;
    b.pveMoraleBuff = false;
    b.pveTumbleRemain = 0;
    b.pveBlazeRemain = 0;
    b.pveBossBroken = false;
    b.pveHookPriority = 0;
    b.pveHookCast = undefined;
    metas.delete(b.id);
  };

  const allocSlot = (roster: BallBody[], preferMinionSteal = false): BallBody | null => {
    for (let i = 1; i < roster.length; i += 1) {
      if (!roster[i].inPlay) {
        return roster[i];
      }
    }
    if (preferMinionSteal) {
      for (let i = 1; i < roster.length; i += 1) {
        if (roster[i].inPlay && roster[i].pveRole === 'minion') {
          clearSlot(roster[i]);
          return roster[i];
        }
      }
    }
    return null;
  };

  const spawnUnit = (
    roster: BallBody[],
    role: PveUnitRole,
    x: number,
    y: number,
    opts: {
      label?: string;
      hp?: number;
      campIndex?: number;
      important?: boolean;
    } = {},
  ): BallBody | null => {
    const b = allocSlot(roster, opts.important ?? role !== 'minion');
    if (!b) {
      return null;
    }
    clearSlot(b);
    b.inPlay = true;
    b.team = 'blue';
    b.pveRole = role;
    b.x = clamp(x, 2.0, LARGE_MAP_WIDTH - 2.0);
    b.y = clamp(y, 2.0, LARGE_MAP_HEIGHT - 2.0);
    b.spawnX = b.x;
    b.spawnY = b.y;
    b.facingX = -1;
    b.facingY = 0;

    let hp = opts.hp ?? 20;
    if (role === 'minion') {
      b.radius = 0.54;
      hp = opts.hp ?? 20;
      b.label = opts.label ?? '刀盾步卒';
      b.color = 0xb83b2e;
      b.pveHookPriority = -1;
    } else if (role === 'shield') {
      b.radius = 0.82;
      hp = opts.hp ?? 68;
      b.label = opts.label ?? '玄铁重盾卫';
      b.color = 0x56697e;
      b.pveShieldIntact = true;
      b.pveHookPriority = 0;
    } else if (role === 'drummer') {
      b.radius = 0.76;
      hp = opts.hp ?? 48;
      b.label = opts.label ?? '战鼓护旗官';
      b.color = 0xe09f24;
      b.pveHookPriority = 3;
    } else if (role === 'flag') {
      b.radius = 1.06;
      hp = opts.hp ?? 100;
      b.label = opts.label ?? '敌营帅旗';
      b.color = 0xc92a2a;
      b.pinLocked = true;
      b.pinRemain = 99999;
      b.pinX = b.x;
      b.pinY = b.y;
      b.pveHookPriority = 1;
    } else if (role === 'cart') {
      b.radius = 0.96;
      hp = 9999;
      b.label = opts.label ?? '爆炎火油车';
      b.color = 0xe86f1c;
      b.pveHookPriority = 2;
    } else if (role === 'scout') {
      b.radius = 0.78;
      hp = opts.hp ?? 58;
      b.label = opts.label ?? '赤羽传令骑';
      b.color = 0xf59f00;
      b.pveHookPriority = 4;
    } else if (role === 'chainGuard') {
      b.radius = 0.76;
      hp = opts.hp ?? 16;
      b.label = opts.label ?? '护法铁链卫';
      b.color = 0x9c36b5;
      b.pveHookPriority = 4;
    } else if (role === 'boss') {
      b.radius = 1.65;
      hp = opts.hp ?? 640;
      b.label = opts.label ?? '重锤督军·铁屠';
      b.color = 0x7a1c1c;
      b.pveHookPriority = 2;
    }

    b.maxHp = hp;
    b.hp = hp;
    metas.set(b.id, {
      role,
      campIndex: opts.campIndex ?? -1,
      aiClock: (b.id % 7) * 0.19,
      attackCd: 0.6,
      shieldDirX: -1,
      shieldDirY: 0,
      waypointIdx: 1,
    });
    return b;
  };

  const healAndChargePlayer = (player: BallBody, hpGain: number, ultGain: number): void => {
    if (player.inPlay && hpGain > 0) {
      player.hp = Math.min(player.maxHp, player.hp + hpGain);
    }
    if (ultGain > 0) {
      player.ultEnergy = Math.min(ULT_ENERGY_MAX, player.ultEnergy + ultGain);
    }
  };

  const bumpCombo = (count = 1): void => {
    kills += count;
    combo += count;
    if (combo > maxCombo) {
      maxCombo = combo;
    }
    comboDecayRemain = 5.5;
  };

  const setupAct1 = (roster: BallBody[]): void => {
    act = 'act1_flags';
    actElapsed = 0;
    waveTimer = 3.5;
    flagsDestroyed = 0;
    flagIds = [];

    for (let c = 0; c < FLAG_SPOTS.length; c += 1) {
      const spot = FLAG_SPOTS[c];
      const flag = spawnUnit(roster, 'flag', spot.x, spot.y, {
        label: spot.label,
        hp: 100,
        campIndex: c,
        important: true,
      });
      if (flag) {
        flagIds.push(flag.id);
      }
      // 后排战鼓护旗官（钩矛越阵斩首目标）
      spawnUnit(roster, 'drummer', spot.x + 2.8, spot.y, {
        label: '战鼓护旗官',
        campIndex: c,
        important: true,
      });
      // 正面两尊玄铁重盾卫护住帅旗前侧
      spawnUnit(roster, 'shield', spot.x - 2.9, spot.y - 1.5, {
        campIndex: c,
        important: true,
      });
      spawnUnit(roster, 'shield', spot.x - 2.9, spot.y + 1.5, {
        campIndex: c,
        important: true,
      });
      // 轻甲步卒小阵（供铁骑冲阵践踏）
      const offsets = [
        [-5.2, -1.9],
        [-5.6, 0],
        [-5.2, 1.9],
      ] as const;
      for (const [ox, oy] of offsets) {
        spawnUnit(roster, 'minion', spot.x + ox, spot.y + oy, { campIndex: c });
      }
    }
  };

  const ensureAct2Carts = (roster: BallBody[]): void => {
    const liveCarts = roster.filter((b) => b.inPlay && b.pveRole === 'cart');
    const remainingLocks = gateLocks.filter((l) => !l.broken);
    if (liveCarts.length < remainingLocks.length) {
      for (const lock of remainingLocks) {
        const spot = CART_SPAWN_SPOTS[lock.index];
        const alreadyNear = liveCarts.some((c) => Math.abs(c.y - spot.y) < 6.5);
        if (!alreadyNear) {
          const cart = spawnUnit(roster, 'cart', spot.x, spot.y, {
            label: '爆炎火油车',
            important: true,
          });
          if (cart) {
            liveCarts.push(cart);
          }
        }
        if (liveCarts.length >= remainingLocks.length) {
          break;
        }
      }
    }
  };

  const enterAct2 = (roster: BallBody[], out: PveChapter1TickOut): void => {
    act = 'act2_siege';
    actElapsed = 0;
    waveTimer = 2.8;
    // 清退第一幕残余普通杂兵，为攻城推车腾出清爽关隘战场
    for (let i = 1; i < roster.length; i += 1) {
      const b = roster[i];
      if (b.inPlay) {
        clearSlot(b);
      }
    }
    ensureAct2Carts(roster);
    // 守门重盾卫与步卒小队
    spawnUnit(roster, 'shield', 52.0, 16.5, { important: true });
    spawnUnit(roster, 'shield', 52.0, 29.5, { important: true });
    for (const [mx, my] of [
      [46, 16],
      [46, 30],
      [43, 23],
      [49, 23],
    ] as const) {
      spawnUnit(roster, 'minion', mx, my);
    }

    const player = roster[0];
    healAndChargePlayer(player, 100, 35);
    out.events.push({
      kind: 'phase',
      text: '第二幕：用【盾冲/蓄势】猛推爆炎火油车轰破东门铁索！',
      team: 'red',
    });
    out.floats.push({
      x: player.x,
      y: player.y - 1.1,
      text: '第二幕 · 爆炎轰门!',
      color: 0xffd43b,
      scaleMul: 1.32,
    });
  };

  const enterAct3 = (roster: BallBody[], out: PveChapter1TickOut): void => {
    act = 'act3_boss';
    actElapsed = 0;
    gateIntact = false;
    urgentActive = false;
    waveTimer = 5.0;

    for (let i = 1; i < roster.length; i += 1) {
      if (roster[i].inPlay) {
        clearSlot(roster[i]);
      }
    }

    const bossHp = urgentCompleted ? 560 : 640;
    const boss = spawnUnit(roster, 'boss', 72.5, 23.0, {
      label: '重锤督军·铁屠',
      hp: bossHp,
      important: true,
    });
    bossBallId = boss ? boss.id : -1;
    bossMode = 'stalk';
    bossTimer = 1.8;
    bossPosture = bossMaxPosture;
    bossBrokenRemain = 0;
    bossActionCycle = 0;

    // 亲卫步卒助威阵（紧急军令失败不再额外增刷重盾卫，仅保留温和血量差）
    for (const [mx, my] of [
      [67, 17],
      [67, 29],
    ] as const) {
      spawnUnit(roster, 'minion', mx, my);
    }

    const player = roster[0];
    healAndChargePlayer(player, 130, 40);
    out.events.push({
      kind: 'phase',
      text: '玄铁营门轰破！主帅【重锤督军·铁屠】出阵！引诱撞柱或钩断铁链破其霸体！',
      team: 'red',
    });
    out.floats.push({
      x: boss ? boss.x : 70,
      y: 21.5,
      text: '主帅降临 · 铁屠!',
      color: 0xff6b6b,
      scaleMul: 1.4,
    });
  };

  const damageBossPosture = (
    boss: BallBody,
    amount: number,
    tagText: string,
    roster: BallBody[],
    out: PveChapter1TickOut,
  ): void => {
    if (bossMode === 'broken' || amount <= 0 || !boss.inPlay) {
      return;
    }
    bossPosture = Math.max(0, bossPosture - amount);
    if (tagText) {
      out.floats.push({
        x: boss.x,
        y: boss.y - 1.5,
        text: tagText,
        color: 0xffe066,
        scaleMul: 1.28,
      });
    }
    if (bossPosture <= 0) {
      bossPosture = 0;
      bossMode = 'broken';
      bossBrokenRemain = 6.8;
      boss.pveBossBroken = true;
      boss.shieldRemain = 0.5;
      boss.shieldMul = 2.15;
      boss.vx *= 0.2;
      boss.vy *= 0.2;
      // 清除场上残余铁链卫
      for (let i = 1; i < roster.length; i += 1) {
        if (roster[i].inPlay && roster[i].pveRole === 'chainGuard') {
          clearSlot(roster[i]);
        }
      }
      out.events.push({
        kind: 'score',
        text: '铁屠玄铁重甲崩裂！落马破防 6.8 秒（承受伤害 ×2.15）！',
        team: 'red',
      });
      out.floats.push({
        x: boss.x,
        y: boss.y - 1.9,
        text: '★ 落马破防 · 伤害×2.15!',
        color: 0xffd43b,
        scaleMul: 1.44,
      });
    }
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (!cleared) {
      return 'F';
    }
    const deaths = PVE_CH1_MAX_LIVES - livesLeft;
    if (deaths === 0 && (urgentCompleted || elapsedSec <= 185)) {
      return 'S';
    }
    if (urgentCompleted && deaths <= 1 && elapsedSec <= 230) {
      return 'S';
    }
    if (deaths <= 1 || urgentCompleted) {
      return 'A';
    }
    return 'B';
  };

  return {
    reset(roster) {
      metas.clear();
      act = 'act1_flags';
      flagsDestroyed = 0;
      flagIds = [];
      gateLocks[0].broken = false;
      gateLocks[1].broken = false;
      gateIntact = true;

      kills = 0;
      combo = 0;
      maxCombo = 0;
      comboDecayRemain = 0;

      livesLeft = PVE_CH1_MAX_LIVES;
      playerRespawnRemain = 0;
      waveTimer = 3.5;
      actElapsed = 0;

      urgentTriggered = false;
      urgentActive = false;
      urgentCompleted = false;
      urgentFailed = false;
      urgentRemain = 0;
      scoutBallId = -1;

      bossBallId = -1;
      bossMode = 'stalk';
      bossTimer = 0;
      bossPosture = bossMaxPosture;
      bossBrokenRemain = 0;
      bossActionCycle = 0;

      cleared = false;
      failed = false;

      const player = roster[0];
      if (player) {
        player.maxHp = PVE_CH1_PLAYER_MAX_HP;
        player.hp = PVE_CH1_PLAYER_MAX_HP;
        player.x = 11.0;
        player.y = 23.0;
        player.spawnX = 11.0;
        player.spawnY = 23.0;
        player.vx = 0;
        player.vy = 0;
        player.facingX = 1;
        player.facingY = 0;
        player.hero = 'hook';
        player.inPlay = true;
        player.ultEnergy = 36;
        player.pveRole = undefined;
        player.pveHookCast = undefined;
      }

      for (let i = 1; i < roster.length; i += 1) {
        clearSlot(roster[i]);
      }
      setupAct1(roster);
    },

    gateBarrierX() {
      return act === 'act3_boss' || !gateIntact ? null : PVE_CH1_GATE_X;
    },

    respawnRemainOf(playerId) {
      void playerId;
      return playerRespawnRemain;
    },

    debugForceAct(roster, nextAct) {
      const dummyOut: PveChapter1TickOut = {
        extraHits: [],
        knockouts: [],
        floats: [],
        events: [],
        playerDied: false,
        finished: null,
        finishReason: '',
      };
      if (nextAct === 'act2_siege') {
        flagsDestroyed = 3;
        enterAct2(roster, dummyOut);
      } else if (nextAct === 'act3_boss') {
        flagsDestroyed = 3;
        gateLocks[0].broken = true;
        gateLocks[1].broken = true;
        enterAct3(roster, dummyOut);
      }
    },

    tick(roster, dt, frameHits, elapsedSec) {
      const out: PveChapter1TickOut = {
        extraHits: [],
        knockouts: [],
        floats: [],
        events: [],
        playerDied: false,
        finished: null,
        finishReason: '',
      };
      if (cleared || failed || dt <= 0) {
        return out;
      }

      const player = roster[0];
      actElapsed += dt;

      if (comboDecayRemain > 0) {
        comboDecayRemain = Math.max(0, comboDecayRemain - dt);
        if (comboDecayRemain <= 0) {
          combo = 0;
        }
      }

      // 0) 玩家阵亡与 3 命战旗复活管理
      if (player.inPlay && player.hp <= 0) {
        player.inPlay = false;
        player.vx = 0;
        player.vy = 0;
        livesLeft = Math.max(0, livesLeft - 1);
        combo = 0;
        out.playerDied = true;
        out.knockouts.push({
          victimId: player.id,
          victimLabel: player.label,
          victimTeam: 'red',
          x: player.x,
          y: player.y,
          sourceId: bossBallId > 0 ? bossBallId : -1,
          sourceLabel: '敌军重围',
          sourceTeam: 'blue',
          bountyShutdown: false,
          killerStreak: 1,
        });
        if (livesLeft <= 0) {
          failed = true;
          out.finished = 'lose';
          out.finishReason = '战旗耗尽 · 闯关惜败';
          return out;
        }
        playerRespawnRemain = 2.2;
        out.events.push({
          kind: 'knockout',
          text: `重骑受挫！消耗 1 面复活战旗（剩余 ♥${livesLeft}）`,
          team: 'blue',
        });
      } else if (!player.inPlay && playerRespawnRemain > 0) {
        playerRespawnRemain = Math.max(0, playerRespawnRemain - dt);
        if (playerRespawnRemain <= 0) {
          player.inPlay = true;
          player.hp = player.maxHp;
          player.x = act === 'act3_boss' ? 46.0 : 14.0;
          player.y = 23.0;
          player.vx = 4.5;
          player.vy = 0;
          player.facingX = 1;
          player.facingY = 0;
          player.invincibleRemain = 2.0;
          player.stunRemain = 0;
          player.silenceRemain = 0;
          out.floats.push({
            x: player.x,
            y: player.y - 1.1,
            text: `重返战场 · ♥${livesLeft}`,
            color: 0x69db7c,
            scaleMul: 1.2,
          });
        }
      }

      if (elapsedSec >= PVE_CH1_TIME_LIMIT_SEC) {
        failed = true;
        out.finished = 'lose';
        out.finishReason = '军令超时 · 敌军合围';
        return out;
      }

      // 1) 统计本帧玩家对重盾卫/火油车/主帅 Boss 的技能命中反馈
      const hitMap = new Map<number, number>();
      const skillHitIds = new Set<number>();
      let skillHitBoss = 0;
      const cartsStruck = new Set<number>();
      for (const h of frameHits) {
        if (h.sourceId === player.id) {
          hitMap.set(h.victimId, (hitMap.get(h.victimId) ?? 0) + h.damage);
          if (h.hitKind === 'skill') {
            skillHitIds.add(h.victimId);
            if (h.victimId === bossBallId) {
              skillHitBoss += h.damage;
            }
          }
          const victim = roster.find((b) => b.id === h.victimId);
          if (victim && victim.pveRole === 'cart') {
            cartsStruck.add(victim.id);
          }
        }
      }

      // 1b) 【钩矛】一键扯断锁魂铁链：无论锁定护法铁链卫、主帅本人，还是钩索扫过紫色锁魂铁链，立即一键扯断铁链并令铁屠落马破防！
      if (player.pveHookCast) {
        const cast = player.pveHookCast;
        if (act === 'act3_boss') {
          const boss = roster.find((u) => u.id === bossBallId && u.inPlay);
          const liveGuards = roster.filter((u) => u.inPlay && u.pveRole === 'chainGuard');
          if (boss && liveGuards.length > 0 && bossMode !== 'broken') {
            const snapped =
              cast.targetId === boss.id ||
              liveGuards.some(
                (g) =>
                  g.id === cast.targetId ||
                  distSegmentToSegment(cast.x0, cast.y0, cast.x1, cast.y1, g.x, g.y, boss.x, boss.y) <= 1.85,
              );
            if (snapped) {
              player.pveHookCast = undefined;
              for (const g of liveGuards) {
                const gx = g.x;
                const gy = g.y;
                const gid = g.id;
                const glabel = g.label;
                clearSlot(g);
                bumpCombo(1);
                out.knockouts.push({
                  victimId: gid,
                  victimLabel: glabel,
                  victimTeam: 'blue',
                  x: gx,
                  y: gy,
                  sourceId: player.id,
                  sourceLabel: player.label,
                  sourceTeam: 'red',
                  bountyShutdown: true,
                  killerStreak: Math.min(8, combo),
                });
              }
              healAndChargePlayer(player, 24, 20);
              out.events.push({
                kind: 'score',
                text: '【钩矛】扯断锁魂铁链！重锤督军铁屠重甲崩裂落马破防！',
                team: 'red',
              });
              damageBossPosture(boss, 100, '★ 钩矛扯断铁链 · 破防!', roster, out);
            }
          }
        }
        if (player.pveHookCast) {
          player.pveHookCast.remain -= dt;
          if (player.pveHookCast.remain <= 0) {
            player.pveHookCast = undefined;
          }
        }
      }

      // 2) 【铁骑践踏】玩家高速冲过轻甲杂兵时直接保龄球式犁飞 + 多米诺连环撞击
      if (player.inPlay) {
        const pSpd = Math.hypot(player.vx, player.vy);
        const canTrample = pSpd >= 3.3 || player.activeRamRemain > 0 || player.suppressCombat;
        if (canTrample) {
          const pDir = unitOf(player.vx || player.facingX, player.vy || player.facingY);
          for (let i = 1; i < roster.length; i += 1) {
            const m = roster[i];
            if (!m.inPlay || m.pveRole !== 'minion' || (m.pveTumbleRemain ?? 0) > 0.15) {
              continue;
            }
            const gap = Math.hypot(m.x - player.x, m.y - player.y);
            if (gap <= player.radius + m.radius + 0.34) {
              // 侧抛扇面向量：将小兵沿马头两侧高抛踹飞！
              const relX = m.x - player.x;
              const relY = m.y - player.y;
              const cross = pDir.x * relY - pDir.y * relX;
              const sideSign = cross >= 0 ? 1 : -1;
              const sideX = -pDir.y * sideSign;
              const sideY = pDir.x * sideSign;
              const launchDir = unitOf(pDir.x * 0.72 + sideX * 0.68, pDir.y * 0.72 + sideY * 0.68);
              const launchSpd = Math.max(9.5, pSpd * 1.32);
              m.vx = launchDir.x * launchSpd;
              m.vy = launchDir.y * launchSpd;
              m.allowOverCap = true;
              m.pveTumbleRemain = 0.46;

              const rawDmg = m.pveMoraleBuff ? 22 : 34;
              const dealt = applyHpLoss(m, rawDmg);
              if (dealt > 0) {
                out.extraHits.push({
                  victimId: m.id,
                  sourceId: player.id,
                  victimLabel: m.label,
                  sourceLabel: player.label,
                  damage: dealt,
                  knockback: launchSpd,
                  relSpeed: pSpd,
                  threshold: 0,
                  hitKind: 'skill',
                });
              }
              player.ultEnergy = Math.min(ULT_ENERGY_MAX, player.ultEnergy + 1.6);
              // 玩家仅极轻微磨损马速，保持冲阵爽感
              if (!player.suppressCombat && pSpd > 4.6) {
                player.vx *= 0.985;
                player.vy *= 0.985;
              }
            }
          }
        }
      }

      // 3) 翻滚保龄球小兵/破盾卫多米诺连环撞伤其他敌兵
      for (let i = 1; i < roster.length; i += 1) {
        const flyer = roster[i];
        if (!flyer.inPlay || (flyer.pveTumbleRemain ?? 0) <= 0) {
          continue;
        }
        flyer.pveTumbleRemain = Math.max(0, (flyer.pveTumbleRemain ?? 0) - dt);
        for (let j = 1; j < roster.length; j += 1) {
          if (i === j) {
            continue;
          }
          const other = roster[j];
          if (!other.inPlay || other.pveRole === 'cart' || other.pveRole === 'flag') {
            continue;
          }
          const d = Math.hypot(other.x - flyer.x, other.y - flyer.y);
          if (d <= flyer.radius + other.radius + 0.22) {
            const push = unitOf(other.x - flyer.x, other.y - flyer.y);
            if (other.pveRole === 'minion' && (other.pveTumbleRemain ?? 0) <= 0) {
              other.vx = push.x * 7.5;
              other.vy = push.y * 7.5;
              other.allowOverCap = true;
              other.pveTumbleRemain = 0.25;
              const domino = applyHpLoss(other, 18);
              if (domino > 0) {
                out.extraHits.push({
                  victimId: other.id,
                  sourceId: player.id,
                  victimLabel: other.label,
                  sourceLabel: player.label,
                  damage: domino,
                  knockback: 6,
                  relSpeed: 7,
                  threshold: 0,
                  hitKind: 'skill',
                });
              }
            } else if (other.pveRole === 'boss' && flyer.pveRole === 'shield') {
              damageBossPosture(other, 20, '重盾砸击 -20架势!', roster, out);
            }
          }
        }
      }

      // 4) 遍历所有在场 PvE 实体执行特质行为、重盾判定、火油车冲城与阵亡结算
      const aliveDrummerCamps = new Set<number>();
      for (let i = 1; i < roster.length; i += 1) {
        const b = roster[i];
        if (b.inPlay && b.pveRole === 'drummer' && b.hp > 0) {
          const m = metas.get(b.id);
          if (m && m.campIndex >= 0) {
            aliveDrummerCamps.add(m.campIndex);
          }
        }
      }

      for (let i = 1; i < roster.length; i += 1) {
        const b = roster[i];
        if (!b.inPlay) {
          continue;
        }
        const meta = metas.get(b.id);
        if (!meta) {
          continue;
        }
        meta.aiClock += dt;
        meta.attackCd = Math.max(0, meta.attackCd - dt);

        // 帅旗固定锚点不漂移
        if (meta.role === 'flag') {
          b.x = b.spawnX;
          b.y = b.spawnY;
          b.vx = 0;
          b.vy = 0;
        }

        // 战鼓士气金环：同营护旗官存活时小兵与重盾卫获士气加持
        b.pveMoraleBuff =
          (meta.role === 'minion' || meta.role === 'shield') &&
          meta.campIndex >= 0 &&
          aliveDrummerCamps.has(meta.campIndex);

        // 爆炎火油车物理：免疫死亡，受玩家钩矛/盾冲/冲撞点燃后高速冲向东侧铁索锁柱！
        if (meta.role === 'cart') {
          b.hp = 9999;
          const distPlayer = player.inPlay ? Math.hypot(b.x - player.x, b.y - player.y) : 999;
          const touchedByPlayer =
            cartsStruck.has(b.id) ||
            (player.inPlay &&
              distPlayer <= player.radius + b.radius + 0.26 &&
              (Math.hypot(player.vx, player.vy) >= 3.2 || player.activeRamRemain > 0));

          if (touchedByPlayer && (b.pveBlazeRemain ?? 0) < 1.55) {
            // 计算推击方向，并对东侧未破锁柱施加顺势辅助吸附导引（±24°内自动校准锁头）
            let pushDir = unitOf(b.x - player.x, b.y - player.y);
            const pVel = Math.hypot(player.vx, player.vy);
            if (pVel > 4.0) {
              pushDir = unitOf(player.vx * 0.72 + pushDir.x * 0.28, player.vy * 0.72 + pushDir.y * 0.28);
            }
            const targetLock = gateLocks
              .filter((l) => !l.broken)
              .sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y))[0];
            if (targetLock) {
              const toLock = unitOf(targetLock.x - b.x, targetLock.y - b.y);
              const dot = pushDir.x * toLock.x + pushDir.y * toLock.y;
              if (dot > 0.35) {
                pushDir = unitOf(pushDir.x * 0.45 + toLock.x * 0.55, pushDir.y * 0.45 + toLock.y * 0.55);
              }
            }
            b.vx = pushDir.x * 15.2;
            b.vy = pushDir.y * 15.2;
            b.allowOverCap = true;
            b.pveBlazeRemain = 1.85;
            out.floats.push({
              x: b.x,
              y: b.y - 1.1,
              text: '爆炎冲城!',
              color: 0xff922b,
              scaleMul: 1.22,
            });
          }

          if ((b.pveBlazeRemain ?? 0) > 0) {
            b.pveBlazeRemain = Math.max(0, (b.pveBlazeRemain ?? 0) - dt);
            b.allowOverCap = true;
            // 保持高速滚轮惯性并碾炸沿途敌兵
            const cSpd = Math.hypot(b.vx, b.vy);
            if (cSpd > 2.0 && cSpd < 12.5) {
              const s = 12.5 / cSpd;
              b.vx *= s;
              b.vy *= s;
            }
            for (let j = 1; j < roster.length; j += 1) {
              const foe = roster[j];
              if (!foe.inPlay || foe.id === b.id || foe.pveRole === 'cart' || foe.pveRole === 'scout') {
                continue;
              }
              if (Math.hypot(foe.x - b.x, foe.y - b.y) <= b.radius + foe.radius + 0.35) {
                const burnDmg = applyHpLoss(foe, 65);
                const away = unitOf(foe.x - b.x, foe.y - b.y);
                foe.vx = away.x * 11;
                foe.vy = away.y * 11;
                foe.allowOverCap = true;
                foe.pveTumbleRemain = 0.4;
                if (burnDmg > 0) {
                  out.extraHits.push({
                    victimId: foe.id,
                    sourceId: player.id,
                    victimLabel: foe.label,
                    sourceLabel: '爆炎火油车',
                    damage: burnDmg,
                    knockback: 10,
                    relSpeed: 12,
                    threshold: 0,
                    hitKind: 'skill',
                  });
                }
              }
            }
          } else {
            // 防止火油车卡在西侧墙边，轻柔回弹向关隘中道
            if (b.x < 18) {
              b.vx += 4.0 * dt;
            }
            if (b.y < 6) {
              b.vy += 4.0 * dt;
            } else if (b.y > LARGE_MAP_HEIGHT - 6) {
              b.vy -= 4.0 * dt;
            }
          }

          // 检测爆炎火油车是否轰中东侧玄铁锁链营门锁柱！
          for (const lock of gateLocks) {
            if (!lock.broken && Math.hypot(b.x - lock.x, b.y - lock.y) <= 4.4) {
              lock.broken = true;
              clearSlot(b);
              bumpCombo(3);
              healAndChargePlayer(player, 35, 28);
              out.floats.push({
                x: lock.x - 1.2,
                y: lock.y - 1.0,
                text: '轰碎铁索锁柱!',
                color: 0xff922b,
                scaleMul: 1.38,
              });
              out.knockouts.push({
                victimId: b.id,
                victimLabel: '玄铁锁柱',
                victimTeam: 'blue',
                x: lock.x,
                y: lock.y,
                sourceId: player.id,
                sourceLabel: player.label,
                sourceTeam: 'red',
                bountyShutdown: true,
                killerStreak: 2,
              });
              const brokenCount = gateLocks.filter((l) => l.broken).length;
              if (brokenCount >= 2) {
                enterAct3(roster, out);
                return out;
              }
              out.events.push({
                kind: 'score',
                text: `玄铁锁链轰断 (${brokenCount}/2)！再推最后一辆爆炎火油车破门！`,
                team: 'red',
              });
              ensureAct2Carts(roster);
              break;
            }
          }
          continue;
        }

        // 阵亡判定与特质奖励
        if (b.hp <= 0) {
          const deadX = b.x;
          const deadY = b.y;
          const deadRole = meta.role;
          const deadCamp = meta.campIndex;
          const deadLabel = b.label;
          const deadId = b.id;
          clearSlot(b);
          bumpCombo(1);

          out.knockouts.push({
            victimId: deadId,
            victimLabel: deadLabel,
            victimTeam: 'blue',
            x: deadX,
            y: deadY,
            sourceId: player.id,
            sourceLabel: player.label,
            sourceTeam: 'red',
            bountyShutdown: deadRole !== 'minion',
            killerStreak: Math.min(8, combo),
          });

          if (deadRole === 'drummer') {
            healAndChargePlayer(player, 30, 24);
            out.floats.push({
              x: deadX,
              y: deadY - 0.9,
              text: '斩旗官 · 敌阵动摇!',
              color: 0xffd43b,
              scaleMul: 1.26,
            });
            // 同营守军失去战鼓加持并集体震慑眩晕 1.6s
            for (let k = 1; k < roster.length; k += 1) {
              const ally = roster[k];
              const am = metas.get(ally.id);
              if (ally.inPlay && am && am.campIndex === deadCamp && am.role !== 'flag') {
                ally.stunRemain = Math.max(ally.stunRemain, 1.6);
                ally.pveMoraleBuff = false;
              }
            }
          } else if (deadRole === 'flag') {
            flagsDestroyed += 1;
            healAndChargePlayer(player, 46, 32);
            out.floats.push({
              x: deadX,
              y: deadY - 1.2,
              text: `拔除帅旗 (${flagsDestroyed}/3)!`,
              color: 0xffd43b,
              scaleMul: 1.35,
            });
            out.events.push({
              kind: 'score',
              text: `拔除${deadLabel} (${flagsDestroyed}/3)！生命+46 · 必杀能量+32`,
              team: 'red',
            });
            // 帅旗倒塌震飞本营残存步卒
            for (let k = 1; k < roster.length; k += 1) {
              const straggler = roster[k];
              const sm = metas.get(straggler.id);
              if (straggler.inPlay && sm && sm.campIndex === deadCamp && sm.role === 'minion') {
                clearSlot(straggler);
                bumpCombo(1);
              }
            }
            if (act === 'act1_flags' && flagsDestroyed >= 3) {
              enterAct2(roster, out);
              return out;
            }
          } else if (deadRole === 'scout') {
            urgentActive = false;
            urgentCompleted = true;
            scoutBallId = -1;
            healAndChargePlayer(player, 55, 40);
            out.floats.push({
              x: deadX,
              y: deadY - 1.1,
              text: '★ 截杀传令骑 · 敌帅断援!',
              color: 0xffe066,
              scaleMul: 1.36,
            });
            out.events.push({
              kind: 'score',
              text: '紧急军令达成！成功截杀赤羽传令骑，主帅铁屠失去亲卫重盾援军！',
              team: 'red',
            });
          } else if (deadRole === 'chainGuard') {
            const boss = roster.find((u) => u.id === bossBallId && u.inPlay);
            if (boss) {
              damageBossPosture(boss, 60, '扯断铁链 -60架势!', roster, out);
            }
          } else if (deadRole === 'boss') {
            cleared = true;
            // 震散全场残余敌兵
            for (let k = 1; k < roster.length; k += 1) {
              if (roster[k].inPlay) {
                clearSlot(roster[k]);
              }
            }
            const grade = computeGrade(elapsedSec);
            out.floats.push({
              x: deadX,
              y: deadY - 1.5,
              text: `破阵大捷 · ${grade}级战功!`,
              color: 0xffe066,
              scaleMul: 1.48,
            });
            out.finished = 'win';
            out.finishReason = `斩杀重锤督军·铁屠 · 战功评级 ${grade}`;
            return out;
          }
          continue;
        }

        if (b.stunRemain > 0) {
          continue;
        }

        // 各兵种独立战术 AI
        if (meta.role === 'minion') {
          if (player.inPlay) {
            const toP = unitOf(player.x - b.x, player.y - b.y);
            const spd = b.pveMoraleBuff ? 3.5 : 2.85;
            if ((b.pveTumbleRemain ?? 0) <= 0) {
              b.vx = b.vx * 0.84 + toP.x * spd * 0.16;
              b.vy = b.vy * 0.84 + toP.y * spd * 0.16;
              if (toP.dist <= player.radius + b.radius + 0.35 && meta.attackCd <= 0 && player.invincibleRemain <= 0) {
                meta.attackCd = 1.6;
                const bite = applyHpLoss(player, 4);
                if (bite > 0) {
                  out.extraHits.push({
                    victimId: player.id,
                    sourceId: b.id,
                    victimLabel: player.label,
                    sourceLabel: b.label,
                    damage: bite,
                    knockback: 0.4,
                    relSpeed: 3,
                    threshold: 0,
                    hitKind: 'basic',
                  });
                }
              }
            }
          }
        } else if (meta.role === 'shield') {
          // 玄铁重盾卫：缓慢转向面朝玩家；正面±62°内减伤 45%，任意技能命中或中速击飞即可破盾！
          if (
            b.pveShieldIntact &&
            (skillHitIds.has(b.id) || (b.allowOverCap && Math.hypot(b.vx, b.vy) >= 7.5))
          ) {
            b.pveShieldIntact = false;
            b.shieldRemain = 0;
            b.shieldMul = 1;
            b.pveTumbleRemain = 0.55;
            applyHpLoss(b, 26);
            out.floats.push({
              x: b.x,
              y: b.y - 1.0,
              text: '破盾重创!',
              color: 0xffd43b,
              scaleMul: 1.24,
            });
          } else if (player.inPlay) {
            const toP = unitOf(player.x - b.x, player.y - b.y);
            // 重盾转向有惯性（方便钩刺高速绕后或急刹背刺！）
            const curAng = Math.atan2(meta.shieldDirY, meta.shieldDirX);
            const wantAng = Math.atan2(toP.y, toP.x);
            let diff = wantAng - curAng;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxTurn = 1.55 * dt;
            const nextAng = curAng + clamp(diff, -maxTurn, maxTurn);
            meta.shieldDirX = Math.cos(nextAng);
            meta.shieldDirY = Math.sin(nextAng);
            b.facingX = meta.shieldDirX;
            b.facingY = meta.shieldDirY;

            if (b.pveShieldIntact) {
              const dotFront = meta.shieldDirX * toP.x + meta.shieldDirY * toP.y;
              if (dotFront >= 0.46) {
                b.shieldRemain = 0.25;
                b.shieldMul = 0.55;
              } else {
                // 玩家绕到侧后方，塔盾失效！
                b.shieldRemain = 0;
                b.shieldMul = 1;
              }
            }
            if ((b.pveTumbleRemain ?? 0) <= 0 && toP.dist > 2.2 && toP.dist < 16) {
              b.vx = b.vx * 0.88 + toP.x * 2.1 * 0.12;
              b.vy = b.vy * 0.88 + toP.y * 2.1 * 0.12;
            }
          }
        } else if (meta.role === 'drummer') {
          // 战鼓官守在帅旗后方擂鼓；被钩矛拉拽或受击踉跄期间不强行拉回原位
          if ((b.pveTumbleRemain ?? 0) <= 0 && b.hookYankRemain <= 0) {
            const homeDx = b.spawnX - b.x;
            const homeDy = b.spawnY - b.y;
            b.vx = b.vx * 0.85 + homeDx * 0.35;
            b.vy = b.vy * 0.85 + homeDy * 0.35;
          }
        } else if (meta.role === 'scout') {
          // 赤羽传令快马：沿外圈山道飞奔向北门烽火台报信（被钩矛生擒拉回期间打断奔逃）
          const wp = SCOUT_WAYPOINTS[Math.min(SCOUT_WAYPOINTS.length - 1, meta.waypointIdx)];
          const dir = unitOf(wp.x - b.x, wp.y - b.y);
          if (dir.dist <= 2.2) {
            if (meta.waypointIdx < SCOUT_WAYPOINTS.length - 1) {
              meta.waypointIdx += 1;
            } else {
              // 传令骑逃脱报信
              clearSlot(b);
              urgentActive = false;
              urgentFailed = true;
              scoutBallId = -1;
              out.events.push({
                kind: 'phase',
                text: '赤羽传令骑已报信脱逃！主帅铁屠将携重盾亲卫出战',
                team: 'blue',
              });
              continue;
            }
          }
          if ((b.pveTumbleRemain ?? 0) <= 0 && b.hookYankRemain <= 0) {
            const runSpd = 3.3;
            b.vx = b.vx * 0.82 + dir.x * runSpd * 0.18;
            b.vy = b.vy * 0.82 + dir.y * runSpd * 0.18;
            b.facingX = dir.x;
            b.facingY = dir.y;
          }
        } else if (meta.role === 'chainGuard') {
          const boss = roster.find((u) => u.id === bossBallId && u.inPlay);
          if (boss) {
            const ang = meta.aiClock * 1.15 + (b.teamSlot % 2 === 0 ? 0 : Math.PI);
            const tx = boss.x + Math.cos(ang) * 5.2;
            const ty = clamp(boss.y + Math.sin(ang) * 5.2, 4.5, LARGE_MAP_HEIGHT - 4.5);
            b.vx = (tx - b.x) * 2.6;
            b.vy = (ty - b.y) * 2.6;
          }
        } else if (meta.role === 'boss') {
          // 第三幕主帅：重锤督军 · 铁屠
          if (skillHitBoss > 0 && bossMode !== 'broken') {
            damageBossPosture(b, Math.min(26, Math.round(skillHitBoss * 0.42)), '', roster, out);
          }

          if (bossMode === 'broken') {
            b.shieldRemain = 0.25;
            b.shieldMul = 2.15;
            b.pveBossBroken = true;
            bossBrokenRemain = Math.max(0, bossBrokenRemain - dt);
            b.vx *= 0.9;
            b.vy *= 0.9;
            if (bossBrokenRemain <= 0) {
              bossMode = 'stalk';
              bossTimer = 1.5;
              bossPosture = bossMaxPosture;
              b.pveBossBroken = false;
              b.shieldRemain = 0.25;
              b.shieldMul = 0.75;
              out.floats.push({
                x: b.x,
                y: b.y - 1.6,
                text: '玄铁重甲重铸!',
                color: 0xff8787,
                scaleMul: 1.18,
              });
            }
          } else {
            b.pveBossBroken = false;
            b.shieldRemain = 0.25;
            b.shieldMul = 0.75;
            bossTimer -= dt;

            if (bossMode === 'stagger') {
              b.vx *= 0.85;
              b.vy *= 0.85;
              if (bossTimer <= 0) {
                bossMode = 'stalk';
                bossTimer = 1.3;
              }
            } else if (bossMode === 'stalk') {
              if (player.inPlay) {
                const toP = unitOf(player.x - b.x, player.y - b.y);
                b.vx = b.vx * 0.86 + toP.x * 3.4 * 0.14;
                b.vy = b.vy * 0.86 + toP.y * 3.4 * 0.14;
                b.facingX = toP.x;
                b.facingY = toP.y;
              }
              if (bossTimer <= 0 && player.inPlay) {
                bossActionCycle += 1;
                if (bossActionCycle % 2 === 1) {
                  // 招式 1：蛮牛裂地狂冲（锁定玩家方向拉出红毯预警，诱其撞击石柱一次即破防！）
                  const aim = unitOf(player.x - b.x, player.y - b.y);
                  bossChargeDirX = aim.x;
                  bossChargeDirY = aim.y;
                  bossMode = 'bullWindup';
                  bossTimer = 1.75;
                  b.vx = 0;
                  b.vy = 0;
                  out.floats.push({
                    x: b.x,
                    y: b.y - 1.7,
                    text: '蛮牛狂冲 · 躲石柱后诱其撞柱!',
                    color: 0xff6b6b,
                    scaleMul: 1.18,
                  });
                } else {
                  // 招式 2：锁魂护法阵（召唤 2 名护法铁链卫，使用【钩矛】即可一键扯断铁链直接破防！）
                  bossMode = 'chainRitual';
                  bossTimer = 6.2;
                  b.vx = 0;
                  b.vy = 0;
                  spawnUnit(roster, 'chainGuard', b.x - 4.8, clamp(b.y - 4.2, 5, LARGE_MAP_HEIGHT - 5), {
                    important: true,
                  });
                  spawnUnit(roster, 'chainGuard', b.x - 4.8, clamp(b.y + 4.2, 5, LARGE_MAP_HEIGHT - 5), {
                    important: true,
                  });
                  out.floats.push({
                    x: b.x,
                    y: b.y - 1.7,
                    text: '锁魂铁链 · 用【钩矛】直接扯断!',
                    color: 0xe599f7,
                    scaleMul: 1.22,
                  });
                }
              }
            } else if (bossMode === 'bullWindup') {
              b.vx = 0;
              b.vy = 0;
              b.facingX = bossChargeDirX;
              b.facingY = bossChargeDirY;
              if (bossTimer <= 0) {
                bossMode = 'bullCharge';
                bossTimer = 1.55;
                b.vx = bossChargeDirX * 12.0;
                b.vy = bossChargeDirY * 12.0;
                b.allowOverCap = true;
              }
            } else if (bossMode === 'bullCharge') {
              const chargeSpd = 12.0;
              // 先检测上一物理步是否因撞击石柱或外墙发生反弹掉速
              let hitPillar = false;
              for (const post of LARGE_MAP_POSTS) {
                if (Math.hypot(b.x - post.x, b.y - post.y) <= b.radius + LARGE_MAP_POST_RADIUS + 0.68) {
                  hitPillar = true;
                  break;
                }
              }
              const forwardProj = b.vx * bossChargeDirX + b.vy * bossChargeDirY;
              const hitHardWall =
                b.x <= b.radius + 0.55 ||
                b.x >= LARGE_MAP_WIDTH - b.radius - 0.55 ||
                b.y <= b.radius + 0.55 ||
                b.y >= LARGE_MAP_HEIGHT - b.radius - 0.55 ||
                (bossTimer < 1.3 && forwardProj < 5.0);

              if (!hitPillar && !hitHardWall) {
                b.vx = bossChargeDirX * chargeSpd;
                b.vy = bossChargeDirY * chargeSpd;
                b.allowOverCap = true;
                b.facingX = bossChargeDirX;
                b.facingY = bossChargeDirY;
              }

              // 撞击玩家重创
              if (
                player.inPlay &&
                player.invincibleRemain <= 0 &&
                Math.hypot(player.x - b.x, player.y - b.y) <= b.radius + player.radius + 0.35
              ) {
                const slam = applyHpLoss(player, 25);
                const push = unitOf(player.x - b.x, player.y - b.y);
                player.vx = push.x * 10.5;
                player.vy = push.y * 10.5;
                player.allowOverCap = true;
                player.invincibleRemain = 0.55;
                if (slam > 0) {
                  out.extraHits.push({
                    victimId: player.id,
                    sourceId: b.id,
                    victimLabel: player.label,
                    sourceLabel: b.label,
                    damage: slam,
                    knockback: 10,
                    relSpeed: chargeSpd,
                    threshold: 0,
                    hitKind: 'skill',
                  });
                }
              }

              if (hitPillar || hitHardWall) {
                b.vx = -bossChargeDirX * 3.5;
                b.vy = -bossChargeDirY * 3.5;
                bossMode = 'stagger';
                bossTimer = 1.7;
                const selfCrash = applyHpLoss(b, hitPillar ? 95 : 55);
                if (selfCrash > 0) {
                  out.extraHits.push({
                    victimId: b.id,
                    sourceId: player.id,
                    victimLabel: b.label,
                    sourceLabel: hitPillar ? '关隘石柱反震' : '城垣反震',
                    damage: selfCrash,
                    knockback: 4,
                    relSpeed: 12,
                    threshold: 0,
                    hitKind: 'skill',
                  });
                }
                damageBossPosture(
                  b,
                  hitPillar ? 100 : 60,
                  hitPillar ? '★ 撞柱崩甲 · 一击破防!' : '撞墙震甲 -60架势!',
                  roster,
                  out,
                );
              } else if (bossTimer <= 0) {
                bossMode = 'stalk';
                bossTimer = 1.6;
              }
            } else if (bossMode === 'chainRitual') {
              b.vx = 0;
              b.vy = 0;
              const guardsLeft = roster.filter((u) => u.inPlay && u.pveRole === 'chainGuard').length;
              if (guardsLeft === 0) {
                // 两名铁链卫均被斩断！
                bossMode = 'stagger';
                bossTimer = 1.2;
              } else if (bossTimer <= 0) {
                // 震地重锤爆发
                const quakeRadius = 8.6;
                if (
                  player.inPlay &&
                  player.invincibleRemain <= 0 &&
                  Math.hypot(player.x - b.x, player.y - b.y) <= quakeRadius
                ) {
                  const qDmg = applyHpLoss(player, 22);
                  const push = unitOf(player.x - b.x, player.y - b.y);
                  player.vx = push.x * 9.5;
                  player.vy = push.y * 9.5;
                  player.allowOverCap = true;
                  if (qDmg > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: b.id,
                      victimLabel: player.label,
                      sourceLabel: '裂地重锤',
                      damage: qDmg,
                      knockback: 9,
                      relSpeed: 10,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                }
                for (let k = 1; k < roster.length; k += 1) {
                  if (roster[k].inPlay && roster[k].pveRole === 'chainGuard') {
                    clearSlot(roster[k]);
                  }
                }
                bossMode = 'stalk';
                bossTimer = 1.8;
              }
            }
          }
        }
      }

      // 5) 第二幕紧急军令触发（轰断第 1 根锁柱后再刷传令骑，避免开场双线过载）& 各幕动态步卒增援波次
      if (act === 'act2_siege') {
        ensureAct2Carts(roster);
        const brokenLocksNow = gateLocks.filter((l) => l.broken).length;
        if (!urgentTriggered && (brokenLocksNow >= 1 || actElapsed >= 18.0)) {
          urgentTriggered = true;
          urgentActive = true;
          urgentRemain = urgentTotal;
          const scout = spawnUnit(roster, 'scout', SCOUT_WAYPOINTS[0].x, SCOUT_WAYPOINTS[0].y, {
            label: '赤羽传令骑',
            important: true,
          });
          scoutBallId = scout ? scout.id : -1;
          out.events.push({
            kind: 'phase',
            text: '【紧急军令】赤羽传令骑在西南道出现！32秒内追截可削弱主帅铁屠生命！',
            team: 'red',
          });
        }
        if (urgentActive) {
          urgentRemain = Math.max(0, urgentRemain - dt);
          if (urgentRemain <= 0) {
            urgentActive = false;
            urgentFailed = true;
            const sc = roster.find((u) => u.id === scoutBallId && u.inPlay);
            if (sc) {
              clearSlot(sc);
            }
            scoutBallId = -1;
          }
        }
      }

      // 周期刷出适量轻甲步卒供玩家冲阵割草攒必杀能量
      waveTimer -= dt;
      if (waveTimer <= 0) {
        const liveMinions = roster.filter((b) => b.inPlay && b.pveRole === 'minion').length;
        if (act === 'act1_flags') {
          waveTimer = 6.8;
          if (liveMinions < 8) {
            for (let c = 0; c < FLAG_SPOTS.length; c += 1) {
              const flagAlive = roster.some(
                (b) => b.inPlay && b.pveRole === 'flag' && metas.get(b.id)?.campIndex === c,
              );
              if (flagAlive) {
                spawnUnit(roster, 'minion', FLAG_SPOTS[c].x - 3.2, FLAG_SPOTS[c].y + (c - 1) * 1.4, {
                  campIndex: c,
                });
              }
            }
          }
        } else if (act === 'act2_siege') {
          waveTimer = 7.2;
          if (liveMinions < 6) {
            spawnUnit(roster, 'minion', 56.0, 18.0);
            spawnUnit(roster, 'minion', 56.0, 28.0);
          }
        } else if (act === 'act3_boss') {
          waveTimer = 8.0;
          if (liveMinions < 4) {
            spawnUnit(roster, 'minion', 76.0, 16.0);
            spawnUnit(roster, 'minion', 76.0, 30.0);
          }
        }
      }

      return out;
    },

    snapshot(roster, elapsedSec) {
      const markers: PveObjectiveMarker[] = [];
      const telegraphs: PveTelegraph[] = [];
      const links: PveChainLink[] = [];

      if (act === 'act1_flags') {
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          if (!b.inPlay) {
            continue;
          }
          if (b.pveRole === 'flag') {
            markers.push({
              id: `flag_${b.id}`,
              kind: 'flag',
              label: b.label,
              x: b.x,
              y: b.y,
            });
          } else if (b.pveRole === 'drummer') {
            const camp = metas.get(b.id)?.campIndex ?? -1;
            for (let k = 1; k < roster.length; k += 1) {
              const g = roster[k];
              if (
                g.inPlay &&
                (g.pveRole === 'shield' || g.pveRole === 'flag') &&
                metas.get(g.id)?.campIndex === camp
              ) {
                links.push({
                  fromX: b.x,
                  fromY: b.y,
                  toX: g.x,
                  toY: g.y,
                  kind: 'morale',
                });
              }
            }
          }
        }
      } else if (act === 'act2_siege') {
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          if (!b.inPlay) {
            continue;
          }
          if (b.pveRole === 'cart') {
            markers.push({
              id: `cart_${b.id}`,
              kind: 'cart',
              label: '火油车',
              x: b.x,
              y: b.y,
            });
          } else if (b.pveRole === 'scout') {
            markers.push({
              id: `scout_${b.id}`,
              kind: 'scout',
              label: '传令骑!',
              x: b.x,
              y: b.y,
              urgent: true,
            });
          }
        }
        for (const lock of gateLocks) {
          if (!lock.broken) {
            markers.push({
              id: `gate_${lock.index}`,
              kind: 'gate',
              label: '铁索门',
              x: lock.x,
              y: lock.y,
            });
          }
        }
      }

      let bossHud: PveBossHudState | null = null;
      if (act === 'act3_boss') {
        const boss = roster.find((b) => b.id === bossBallId && b.inPlay);
        if (boss) {
          markers.push({
            id: 'boss_main',
            kind: 'boss',
            label: '督军铁屠',
            x: boss.x,
            y: boss.y,
            urgent: true,
          });
          let stateTag = '霸体 · 撞柱或【钩矛】断链破防';
          if (bossMode === 'broken') {
            stateTag = `★ 破防 ${bossBrokenRemain.toFixed(1)}s · 伤×2.15`;
          } else if (bossMode === 'bullWindup') {
            stateTag = '蛮牛蓄力 · 躲柱后诱撞';
            const progress = clamp(1 - bossTimer / 1.75, 0, 1);
            telegraphs.push({
              kind: 'corridor',
              x0: boss.x,
              y0: boss.y,
              x1: boss.x + bossChargeDirX * 19.5,
              y1: boss.y + bossChargeDirY * 19.5,
              halfWidth: boss.radius + 0.35,
              progress,
            });
          } else if (bossMode === 'bullCharge') {
            stateTag = '蛮牛狂冲中！';
          } else if (bossMode === 'chainRitual') {
            stateTag = '铁链护体 · 【钩矛】扯断破防';
            const progress = clamp(1 - bossTimer / 6.2, 0, 1);
            telegraphs.push({
              kind: 'quake',
              x: boss.x,
              y: boss.y,
              radius: 8.6,
              progress,
            });
          } else if (bossMode === 'stagger') {
            stateTag = '撞柱僵直！';
          }

          for (let i = 1; i < roster.length; i += 1) {
            const g = roster[i];
            if (g.inPlay && g.pveRole === 'chainGuard') {
              links.push({
                fromX: g.x,
                fromY: g.y,
                toX: boss.x,
                toY: boss.y,
                kind: 'bossChain',
              });
              markers.push({
                id: `chain_${g.id}`,
                kind: 'chain',
                label: '钩矛断链!',
                x: g.x,
                y: g.y,
                urgent: true,
              });
            }
          }

          bossHud = {
            ballId: boss.id,
            name: '重锤督军 · 铁屠',
            title: '铁索关主帅',
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: boss.maxHp,
            posture: Math.max(0, Math.round(bossPosture)),
            maxPosture: bossMaxPosture,
            brokenRemain: bossBrokenRemain,
            stateTag,
          };
        }
      }

      const brokenLocks = gateLocks.filter((l) => l.broken).length;
      const actIndex: 1 | 2 | 3 = act === 'act1_flags' ? 1 : act === 'act2_siege' ? 2 : 3;
      const actBadge =
        act === 'act1_flags'
          ? '一幕 · 拔旗'
          : act === 'act2_siege'
            ? '二幕 · 轰门'
            : '三幕 · 铁屠';
      const objectiveTone: PveSnapshot['objectiveTone'] =
        act === 'act1_flags' ? 'flag' : act === 'act2_siege' ? 'siege' : 'boss';
      const objectiveTitle =
        act === 'act1_flags'
          ? '拔除 3 座敌营帅旗'
          : act === 'act2_siege'
            ? '推火油车轰碎玄铁营门'
            : '击败主帅【铁屠】';
      const objectiveCountText =
        act === 'act1_flags'
          ? `${flagsDestroyed} / 3`
          : act === 'act2_siege'
            ? `${brokenLocks} / 2`
            : cleared
              ? '已斩首'
              : '决战';
      const objectiveProgress =
        act === 'act1_flags' ? flagsDestroyed : act === 'act2_siege' ? brokenLocks : cleared ? 1 : 0;
      const objectiveTarget = act === 'act1_flags' ? 3 : act === 'act2_siege' ? 2 : 1;
      const hookTip =
        act === 'act1_flags'
          ? '【钩矛】越盾勾鼓官，【盾冲】破重盾'
          : act === 'act2_siege'
            ? '【盾冲/蓄势】推火油车轰破门锁'
            : '诱撞石柱，或【钩矛】扯断护法铁链';

      const urgentSnap: PveUrgentState | null =
        urgentTriggered && (urgentActive || urgentCompleted || urgentFailed)
          ? {
              active: urgentActive,
              completed: urgentCompleted,
              failed: urgentFailed,
              title: '截杀赤羽传令骑',
              remainSec: urgentRemain,
              totalSec: urgentTotal,
              hudActiveLabel: '⚡ 截杀赤羽传令骑',
              hudDoneLabel: '★ 传令骑伏诛 · 断援',
              hudFailLabel: '✕ 传令骑脱逃',
            }
          : null;

      return {
        chapterId: 'ch1_hook',
        chapterTitle: '第一章 · 铁索断关',
        hero: 'hook',
        act,
        actIndex,
        actBadge,
        objectiveTitle,
        objectiveTone,
        objectiveCountText,
        objectiveProgress,
        objectiveTarget,
        hookTip,
        kills,
        combo,
        maxCombo,
        livesLeft,
        maxLives: PVE_CH1_MAX_LIVES,
        gateX: PVE_CH1_GATE_X,
        gateIntact,
        gateLocks: [
          { ...gateLocks[0] },
          { ...gateLocks[1] },
        ],
        urgent: urgentSnap,
        boss: bossHud,
        markers,
        telegraphs,
        links,
        grade: computeGrade(elapsedSec),
        cleared,
      };
    },
  };
}
