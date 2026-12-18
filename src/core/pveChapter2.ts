import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import { applyHpLoss } from './hpLoss';
import { listMagnetWells } from './magnetWells';
import type { KnockoutNotice } from './matchSession';
import { registerPveModeModule } from './modeModuleRegistry';
import type { PveChapter1Controller, PveChapter1TickOut } from './pveChapterTypes';
import type {
  PveActId,
  PveBossHudState,
  PveChainLink,
  PveEscortHudState,
  PveGateLock,
  PveGrade,
  PveObjectiveMarker,
  PveTelegraph,
  PveUnitRole,
  PveUrgentState,
  PveVoidPit,
} from './pveTypes';
import { TEAM_META } from './teamMeta';
import { listTrapZones } from './trapZones';
import { ULT_ENERGY_MAX } from './ultEnergy';

export const PVE_CH2_POOL_SIZE = 30;
export const PVE_CH2_PLAYER_MAX_HP = 360;
export const PVE_CH2_MAX_LIVES = 3;
export const PVE_CH2_TIME_LIMIT_SEC = 300;
export const PVE_CH2_PERIMETER_RAIL_PAD = 5.2;

export const PVE_CH2_ASTROLABE_START_X = 14.0;
export const PVE_CH2_ASTROLABE_GOAL_X = 68.0;
export const PVE_CH2_ASTROLABE_Y = 23.0;
export const PVE_CH2_ASTROLABE_MAX_HP = 420;

/** 四座虚空磁渊（避开四象限战术石墩 26/58,15/31，对称护卫中轴星轨与天枢星盘，推敌入渊即刻地形秒杀） */
export const PVE_CH2_VOID_PITS: readonly PveVoidPit[] = [
  { x: 34.0, y: 14.2, radius: 3.1 },
  { x: 34.0, y: 31.8, radius: 3.1 },
  { x: 50.0, y: 14.2, radius: 3.1 },
  { x: 50.0, y: 31.8, radius: 3.1 },
] as const;

/** 外环超导磁轨顺时针巡航路点（距外墙 2.6 格） */
const RAIL_LOOP_WAYPOINTS = [
  { x: 10.0, y: 2.6 },
  { x: 42.0, y: 2.6 },
  { x: 77.5, y: 2.6 },
  { x: 81.4, y: 6.5 },
  { x: 81.4, y: 23.0 },
  { x: 81.4, y: 39.5 },
  { x: 77.5, y: 43.4 },
  { x: 42.0, y: 43.4 },
  { x: 6.5, y: 43.4 },
  { x: 2.6, y: 39.5 },
  { x: 2.6, y: 23.0 },
  { x: 2.6, y: 6.5 },
] as const;

const INITIAL_RAIL_CARTS = [
  { wpIdx: 1, x: 26.0, y: 2.6, label: '北轨磁暴车' },
  { wpIdx: 4, x: 81.4, y: 16.0, label: '东轨磁暴车' },
  { wpIdx: 7, x: 58.0, y: 43.4, label: '南轨磁暴车' },
  { wpIdx: 10, x: 2.6, y: 30.0, label: '西轨磁暴车' },
] as const;

const JAMMER_SPOTS = [
  { x: 42.0, y: 7.4, label: '北翼逆磁塔' },
  { x: 42.0, y: 38.6, label: '南翼逆磁塔' },
] as const;

type Ch2UnitMeta = {
  role: PveUnitRole;
  campIndex: number;
  aiClock: number;
  attackCd: number;
  waypointIdx: number;
  trappedOnce: boolean;
  pushRemain: number;
  pitShockIcd: number;
};

type TwinsMode = 'orbit' | 'collapseWindup' | 'collapseDash' | 'broken';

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

function isInWaveCone(
  cast: NonNullable<BallBody['pveWaveCast']>,
  tx: number,
  ty: number,
  targetRadius: number,
): boolean {
  const dx = tx - cast.x;
  const dy = ty - cast.y;
  const dist = Math.hypot(dx, dy);
  if (dist > cast.range + targetRadius + 1.15) {
    return false;
  }
  if (dist < 0.25) {
    return true;
  }
  const cosAng = (dx / dist) * cast.dirX + (dy / dist) * cast.dirY;
  return cosAng >= Math.cos(cast.halfRad + 0.28);
}

export function isOnCh2PerimeterRail(x: number, y: number): boolean {
  return (
    x <= PVE_CH2_PERIMETER_RAIL_PAD ||
    x >= LARGE_MAP_WIDTH - PVE_CH2_PERIMETER_RAIL_PAD ||
    y <= PVE_CH2_PERIMETER_RAIL_PAD ||
    y >= LARGE_MAP_HEIGHT - PVE_CH2_PERIMETER_RAIL_PAD
  );
}

export function createPveChapter2Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 8.5,
    y: 4.8,
    color: TEAM_META.red.main,
    label: '磁环',
    facingX: 1,
    facingY: 0,
    hp: PVE_CH2_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 8.5,
    spawnY: 4.8,
    hero: 'ring',
  });
  player.maxHp = PVE_CH2_PLAYER_MAX_HP;
  player.hp = PVE_CH2_PLAYER_MAX_HP;
  balls.push(player);

  for (let i = 0; i < PVE_CH2_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `星傀${i + 1}`,
      facingX: -1,
      facingY: 0,
      hp: 26,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 42,
      spawnY: 23,
      hero: 'ring',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

export function createPveChapter2Controller(): PveChapter1Controller {
  const metas = new Map<number, Ch2UnitMeta>();

  let act: PveActId = 'act1_wallrace';
  let cartsDestroyed = 0;
  const emptyLocks: readonly PveGateLock[] = [];

  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH2_MAX_LIVES;
  let playerRespawnRemain = 0;
  let waveTimer = 0;
  let actElapsed = 0;

  // 第二幕：司南星盘车护航 + 虚空磁渊坠渊计数 + 逆磁干扰塔紧急军令
  let astrolabeBallId = -1;
  let astrolabeX = PVE_CH2_ASTROLABE_START_X;
  let astrolabeHp = PVE_CH2_ASTROLABE_MAX_HP;
  let astrolabeBoosted = false;
  let astrolabeRepairRemain = 0;
  let pitKills = 0;

  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 28;

  // 第三幕：阴阳磁极双子统领（阳极 + / 阴极 −）
  let yangBossId = -1;
  let yinBossId = -1;
  let twinsMaxTotalHp = 880;
  let twinsMode: TwinsMode = 'orbit';
  let twinsTimer = 0;
  let twinsBrokenRemain = 0;
  let twinsArcIcd = 0;
  let collapseAx = 42;
  let collapseAy = 16;
  let collapseBx = 42;
  let collapseBy = 30;

  let cleared = false;
  let failed = false;

  const clearSlot = (b: BallBody): void => {
    b.inPlay = false;
    b.team = 'blue';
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
    b.waveSlamRemain = 0;
    b.waveSlamSourceId = -1;
    b.allowOverCap = false;
    b.pveShieldIntact = false;
    b.pveMoraleBuff = false;
    b.pveTumbleRemain = 0;
    b.pveBlazeRemain = 0;
    b.pveBossBroken = false;
    b.pveHookPriority = 0;
    b.pveChargeRatio = undefined;
    b.pveHookCast = undefined;
    b.pveWaveCast = undefined;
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
      waypointIdx?: number;
      team?: 'red' | 'blue';
      important?: boolean;
    } = {},
  ): BallBody | null => {
    const b = allocSlot(roster, opts.important ?? role !== 'minion');
    if (!b) {
      return null;
    }
    clearSlot(b);
    b.inPlay = true;
    b.team = opts.team ?? (role === 'astrolabe' ? 'red' : 'blue');
    b.pveRole = role;
    b.x = clamp(x, 1.8, LARGE_MAP_WIDTH - 1.8);
    b.y = clamp(y, 1.8, LARGE_MAP_HEIGHT - 1.8);
    b.spawnX = b.x;
    b.spawnY = b.y;
    b.facingX = b.team === 'red' ? 1 : -1;
    b.facingY = 0;

    let hp = opts.hp ?? 28;
    if (role === 'minion') {
      b.radius = 0.54;
      hp = opts.hp ?? 26;
      b.label = opts.label ?? '星铁傀儡';
      b.color = 0x3b82f6;
    } else if (role === 'railCart') {
      b.radius = 1.05;
      hp = opts.hp ?? 120;
      b.label = opts.label ?? '环城磁暴车';
      b.color = 0x20c997;
    } else if (role === 'astrolabe') {
      b.radius = 1.24;
      hp = opts.hp ?? PVE_CH2_ASTROLABE_MAX_HP;
      b.label = opts.label ?? '司南星盘车';
      b.color = 0xffd43b;
      b.pinLocked = true;
      b.pinRemain = 999999;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'raider') {
      b.radius = 0.86;
      hp = opts.hp ?? 135;
      b.label = opts.label ?? '重甲劫掠骑';
      b.color = 0x5f3dc4;
      b.pveShieldIntact = true;
    } else if (role === 'jammer') {
      b.radius = 1.02;
      hp = opts.hp ?? 74;
      b.label = opts.label ?? '逆磁干扰塔';
      b.color = 0xae3ec9;
      b.pinLocked = true;
      b.pinRemain = 999999;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'resonator') {
      b.radius = 0.78;
      hp = opts.hp ?? 56;
      b.label = opts.label ?? '星磁谐振师';
      b.color = 0x4dabf7;
    } else if (role === 'boss') {
      b.radius = 1.52;
      hp = opts.hp ?? 440;
      b.label = opts.label ?? '阳极·赤磁统领';
      b.color = 0xf76707;
    } else if (role === 'polarityTwin') {
      b.radius = 1.52;
      hp = opts.hp ?? 440;
      b.label = opts.label ?? '阴极·苍磁统领';
      b.color = 0x15aabf;
    }

    b.maxHp = hp;
    b.hp = hp;
    metas.set(b.id, {
      role,
      campIndex: opts.campIndex ?? -1,
      aiClock: (b.id % 7) * 0.23,
      attackCd: 0.75,
      waypointIdx: opts.waypointIdx ?? 0,
      trappedOnce: false,
      pushRemain: 0,
      pitShockIcd: 0,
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
    act = 'act1_wallrace';
    actElapsed = 0;
    waveTimer = 4.5;
    cartsDestroyed = 0;

    for (let c = 0; c < INITIAL_RAIL_CARTS.length; c += 1) {
      const cfg = INITIAL_RAIL_CARTS[c];
      const cart = spawnUnit(roster, 'railCart', cfg.x, cfg.y, {
        label: cfg.label,
        campIndex: c,
        waypointIdx: cfg.wpIdx,
        important: true,
      });
      const wp = RAIL_LOOP_WAYPOINTS[cfg.wpIdx];
      if (cart) {
        const dir = unitOf(wp.x - cart.x, wp.y - cart.y);
        cart.facingX = dir.x;
        cart.facingY = dir.y;
        // 每列磁暴车尾部跟 2 具护航磁偶
        for (let k = 1; k <= 2; k += 1) {
          spawnUnit(roster, 'minion', cart.x - dir.x * (1.8 * k), cart.y - dir.y * (1.8 * k), {
            campIndex: c,
            waypointIdx: cfg.wpIdx,
          });
        }
      }
    }
  };

  const spawnEscortRaiderWave = (roster: BallBody[], centerX: number): void => {
    const liveEnemies = roster.filter((b) => b.inPlay && b.team === 'blue').length;
    if (liveEnemies >= 16) {
      return;
    }
    // 南北两翼紧贴四座虚空磁渊边缘刷出重甲劫掠骑与星傀，方便玩家一发【斥波 / 沉磁井】整队推入磁渊秒杀
    const nearPitX = Math.abs(centerX - 34.0) < Math.abs(centerX - 50.0) ? 34.0 : 50.0;
    const spawnX = clamp(nearPitX + (centerX > nearPitX ? 2.6 : -2.6), 18.0, 64.0);
    spawnUnit(roster, 'raider', spawnX, 18.6, { important: true });
    spawnUnit(roster, 'raider', spawnX, 27.4, { important: true });
    spawnUnit(roster, 'minion', spawnX - 1.8, 19.6);
    spawnUnit(roster, 'minion', spawnX + 1.8, 26.4);
  };

  const enterAct2 = (roster: BallBody[], out: PveChapter1TickOut): void => {
    act = 'act2_escort';
    actElapsed = 0;
    waveTimer = 2.6;
    pitKills = 0;
    urgentTriggered = false;
    urgentActive = false;
    urgentCompleted = false;
    urgentFailed = false;
    urgentRemain = 0;

    for (let i = 1; i < roster.length; i += 1) {
      if (roster[i].inPlay) {
        clearSlot(roster[i]);
      }
    }

    astrolabeX = PVE_CH2_ASTROLABE_START_X;
    astrolabeHp = PVE_CH2_ASTROLABE_MAX_HP;
    astrolabeBoosted = false;
    astrolabeRepairRemain = 0;
    const astrolabe = spawnUnit(roster, 'astrolabe', astrolabeX, PVE_CH2_ASTROLABE_Y, {
      label: '司南星盘车',
      hp: PVE_CH2_ASTROLABE_MAX_HP,
      team: 'red',
      important: true,
    });
    astrolabeBallId = astrolabe ? astrolabe.id : -1;

    // 初始两翼劫掠前锋（位于虚空磁渊与中轴星轨之间）
    spawnUnit(roster, 'raider', 27.5, 19.2, { important: true });
    spawnUnit(roster, 'raider', 27.5, 26.8, { important: true });
    spawnUnit(roster, 'minion', 24.5, 20.4);
    spawnUnit(roster, 'minion', 24.5, 25.6);
    spawnUnit(roster, 'minion', 32.0, 18.8);
    spawnUnit(roster, 'minion', 32.0, 27.2);

    const player = roster[0];
    if (player.inPlay) {
      player.x = 12.0;
      player.y = 23.0;
      player.vx = 3.2;
      player.vy = 0;
      player.facingX = 1;
      player.facingY = 0;
      player.slideWalls = false;
    }
    healAndChargePlayer(player, 70, 38);

    out.events.push({
      kind: 'phase',
      text: '第二幕：开【辉环】罩护司南星盘车超导提速，用【斥波 / 沉磁井】将重甲敌骑推落南北「虚空磁渊」秒杀！',
      team: 'red',
    });
    out.floats.push({
      x: player.x,
      y: player.y - 1.2,
      text: '第二幕 · 天枢护航!',
      color: 0xffd43b,
      scaleMul: 1.36,
    });
  };

  const enterAct3 = (roster: BallBody[], out: PveChapter1TickOut): void => {
    act = 'act3_twins';
    actElapsed = 0;
    urgentActive = false;
    waveTimer = 6.5;

    for (let i = 1; i < roster.length; i += 1) {
      if (roster[i].inPlay) {
        clearSlot(roster[i]);
      }
    }
    astrolabeBallId = -1;

    const eachHp = urgentCompleted ? 370 : 440;
    twinsMaxTotalHp = eachHp * 2;
    const yang = spawnUnit(roster, 'boss', 42.8, 16.8, {
      label: '阳极·赤磁统领',
      hp: eachHp,
      important: true,
    });
    const yin = spawnUnit(roster, 'polarityTwin', 42.8, 29.2, {
      label: '阴极·苍磁统领',
      hp: eachHp,
      important: true,
    });
    yangBossId = yang ? yang.id : -1;
    yinBossId = yin ? yin.id : -1;
    twinsMode = 'orbit';
    twinsTimer = 5.5;
    twinsBrokenRemain = 0;
    twinsArcIcd = 0;

    const player = roster[0];
    if (player.inPlay) {
      player.x = 35.8;
      player.y = 23.0;
      player.vx = 2.4;
      player.vy = 0;
      player.facingX = 1;
      player.facingY = 0;
      player.slideWalls = false;
    }
    healAndChargePlayer(player, 85, urgentCompleted ? 100 : 48);

    out.events.push({
      kind: 'phase',
      text: '第三幕：【阴阳磁极双子】降临中央太极星盘！用【斥波】猛推或【沉磁井】聚吸令阳极(+)与阴极(−)相撞触发湮灭巨爆破防！',
      team: 'red',
    });
    out.floats.push({
      x: 42.8,
      y: 22.0,
      text: '阴阳磁极双子 · 降临!',
      color: 0xff6b6b,
      scaleMul: 1.42,
    });
  };

  const makeEnemyKo = (
    victimId: number,
    victimLabel: string,
    x: number,
    y: number,
    player: BallBody,
  ): KnockoutNotice => ({
    victimId,
    victimLabel,
    victimTeam: 'blue',
    x,
    y,
    sourceId: player.id,
    sourceLabel: player.label,
    sourceTeam: 'red',
    bountyShutdown: false,
    killerStreak: Math.max(1, combo),
  });

  const destroyRailCart = (
    cart: BallBody,
    player: BallBody,
    roster: BallBody[],
    out: PveChapter1TickOut,
    reasonTag: string,
  ): void => {
    if (!cart.inPlay) {
      return;
    }
    const cartId = cart.id;
    const cx = cart.x;
    const cy = cart.y;
    const cLabel = cart.label;
    const campIdx = metas.get(cartId)?.campIndex ?? -1;
    clearSlot(cart);
    cartsDestroyed += 1;
    bumpCombo(2);
    healAndChargePlayer(player, 26, 28);

    // 连带震碎该车队的护航星傀
    for (let i = 1; i < roster.length; i += 1) {
      const m = roster[i];
      if (!m.inPlay || m.pveRole !== 'minion') {
        continue;
      }
      if (metas.get(m.id)?.campIndex === campIdx || Math.hypot(m.x - cx, m.y - cy) <= 5.2) {
        out.knockouts.push(makeEnemyKo(m.id, m.label, m.x, m.y, player));
        clearSlot(m);
        bumpCombo(1);
      }
    }

    out.knockouts.push(makeEnemyKo(cartId, cLabel, cx, cy, player));
    out.floats.push({
      x: cx,
      y: cy - 0.8,
      text: `${reasonTag} (${cartsDestroyed}/4)!`,
      color: 0x63e6be,
      scaleMul: 1.38,
    });
    out.events.push({
      kind: 'score',
      text: `击毁${cLabel} (${cartsDestroyed}/4)！生命+26 · 必杀能量+28`,
      team: 'red',
    });

    if (act === 'act1_wallrace' && cartsDestroyed >= 4) {
      enterAct2(roster, out);
    }
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (failed && !cleared) {
      return 'F';
    }
    const lostLives = PVE_CH2_MAX_LIVES - livesLeft;
    if (lostLives === 0 && (urgentCompleted || elapsedSec <= 185)) {
      return 'S';
    }
    if (lostLives <= 1 && elapsedSec <= 255) {
      return 'A';
    }
    return 'B';
  };

  return {
    reset(roster) {
      metas.clear();
      for (let i = 1; i < roster.length; i += 1) {
        clearSlot(roster[i]);
      }
      act = 'act1_wallrace';
      cartsDestroyed = 0;

      kills = 0;
      combo = 0;
      maxCombo = 0;
      comboDecayRemain = 0;

      livesLeft = PVE_CH2_MAX_LIVES;
      playerRespawnRemain = 0;
      waveTimer = 0;
      actElapsed = 0;

      astrolabeBallId = -1;
      astrolabeX = PVE_CH2_ASTROLABE_START_X;
      astrolabeHp = PVE_CH2_ASTROLABE_MAX_HP;
      astrolabeBoosted = false;
      astrolabeRepairRemain = 0;
      pitKills = 0;

      urgentTriggered = false;
      urgentActive = false;
      urgentCompleted = false;
      urgentFailed = false;
      urgentRemain = 0;

      yangBossId = -1;
      yinBossId = -1;
      twinsMaxTotalHp = 880;
      twinsMode = 'orbit';
      twinsTimer = 0;
      twinsBrokenRemain = 0;
      twinsArcIcd = 0;

      cleared = false;
      failed = false;

      const player = roster[0];
      if (player) {
        player.hero = 'ring';
        player.team = 'red';
        player.maxHp = PVE_CH2_PLAYER_MAX_HP;
        player.hp = PVE_CH2_PLAYER_MAX_HP;
        player.inPlay = true;
        player.x = 8.5;
        player.y = 4.8;
        player.spawnX = 8.5;
        player.spawnY = 4.8;
        player.vx = 0;
        player.vy = 0;
        player.facingX = 1;
        player.facingY = 0;
        player.invincibleRemain = 1.2;
        player.ultEnergy = 25;
      }

      setupAct1(roster);
    },

    gateBarrierX() {
      // 第二章全图 84×46 从第 1 秒起完全无门锁开放，彻底告别东门屏障！
      return null;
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
      if (nextAct === 'act2_siege' || nextAct === 'act2_escort') {
        cartsDestroyed = 4;
        enterAct2(roster, dummyOut);
      } else if (nextAct === 'act3_boss' || nextAct === 'act3_twins') {
        cartsDestroyed = 4;
        enterAct3(roster, dummyOut);
      }
    },

    tick(roster, dt, _frameHits, elapsedSec) {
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
      if (twinsArcIcd > 0) {
        twinsArcIcd = Math.max(0, twinsArcIcd - dt);
      }

      if (elapsedSec >= PVE_CH2_TIME_LIMIT_SEC) {
        failed = true;
        out.finished = 'lose';
        out.finishReason = '星盘试炼超时，磁暴吞没天枢';
        return out;
      }

      if (combo > 0) {
        comboDecayRemain -= dt;
        if (comboDecayRemain <= 0) {
          combo = 0;
        }
      }

      // ================= 1. 玩家阵亡与战旗复活 =================
      if (player.inPlay && player.hp <= 0) {
        player.inPlay = false;
        player.vx = 0;
        player.vy = 0;
        out.playerDied = true;
        out.knockouts.push({
          victimId: player.id,
          victimLabel: player.label,
          victimTeam: 'red',
          x: player.x,
          y: player.y,
          sourceId: yangBossId > 0 ? yangBossId : yinBossId > 0 ? yinBossId : -1,
          sourceLabel: '星磁敌阵',
          sourceTeam: 'blue',
          bountyShutdown: false,
          killerStreak: 1,
        });
        livesLeft = Math.max(0, livesLeft - 1);
        combo = 0;
        if (livesLeft <= 0) {
          failed = true;
          out.finished = 'lose';
          out.finishReason = '三面复活战旗尽毁，试炼未竟';
          return out;
        }
        playerRespawnRemain = 3.0;
        out.events.push({
          kind: 'knockout',
          text: `磁环落马！3 秒后重返星轨（剩余战旗 ♥×${livesLeft}）`,
          team: 'blue',
        });
      } else if (!player.inPlay && playerRespawnRemain > 0) {
        playerRespawnRemain = Math.max(0, playerRespawnRemain - dt);
        if (playerRespawnRemain <= 0) {
          player.inPlay = true;
          player.maxHp = PVE_CH2_PLAYER_MAX_HP;
          player.hp = PVE_CH2_PLAYER_MAX_HP;
          if (act === 'act1_wallrace') {
            player.x = 10.0;
            player.y = 4.6;
          } else if (act === 'act2_escort') {
            player.x = clamp(astrolabeX - 3.2, 8.0, 64.0);
            player.y = PVE_CH2_ASTROLABE_Y;
          } else {
            player.x = 32.0;
            player.y = 23.0;
          }
          player.vx = 2.6;
          player.vy = 0;
          player.facingX = 1;
          player.facingY = 0;
          player.invincibleRemain = 2.4;
          out.floats.push({
            x: player.x,
            y: player.y - 0.9,
            text: '星鹿重返!',
            color: 0x63e6be,
            scaleMul: 1.24,
          });
        }
      }

      // ================= 2. 外环超导磁轨共鸣加速（【3·壁行】贴外环飙车） =================
      if (player.inPlay && isOnCh2PerimeterRail(player.x, player.y) && (player.slideWalls || player.activeRamRemain > 0)) {
        const curSpd = Math.hypot(player.vx, player.vy);
        const targetSpd = player.slideWalls ? 13.4 : Math.max(curSpd, 11.4);
        const dir =
          curSpd > 0.35
            ? { x: player.vx / curSpd, y: player.vy / curSpd }
            : { x: player.facingX || 1, y: player.facingY || 0 };
        player.vx = dir.x * targetSpd;
        player.vy = dir.y * targetSpd;
        player.facingX = dir.x;
        player.facingY = dir.y;
        player.allowOverCap = true;
        player.activeRamRemain = Math.max(player.activeRamRemain, 0.28);
      }

      // ================= 3. 【2·斥波】扇面命中特殊反馈（推车撞外墙 / 推劫掠骑坠渊 / 推双子互撞） =================
      const waveCast = player.pveWaveCast;
      if (waveCast && waveCast.remain > 0) {
        player.pveWaveCast = undefined;
        const yang = roster.find((u) => u.id === yangBossId && u.inPlay);
        const yin = roster.find((u) => u.id === yinBossId && u.inPlay);
        const hitTwins: BallBody[] = [];

        for (let i = 1; i < roster.length; i += 1) {
          const foe = roster[i];
          const fm = metas.get(foe.id);
          if (!foe.inPlay || !fm || foe.team === 'red') {
            continue;
          }
          if (!isInWaveCone(waveCast, foe.x, foe.y, foe.radius)) {
            continue;
          }
          if (fm.role === 'railCart') {
            // 斥波将环城磁暴车震撞向紧邻外墙，造成高额壁震伤（若已被囚环短路则直接粉碎！）
            const dmg = foe.stunRemain > 0 ? foe.hp + 50 : 62;
            applyHpLoss(foe, dmg);
            out.floats.push({
              x: foe.x,
              y: foe.y - 0.85,
              text: foe.hp <= 0 ? '⚡斥波震爆!' : '斥波撞墙 -62!',
              color: 0x63e6be,
              scaleMul: 1.24,
            });
          } else if (fm.role === 'raider' || fm.role === 'minion') {
            // 强化斥波向最近虚空磁渊的推射速度，令地形杀爽快精准
            let pushX = waveCast.dirX;
            let pushY = waveCast.dirY;
            for (const pit of PVE_CH2_VOID_PITS) {
              const toPit = unitOf(pit.x - foe.x, pit.y - foe.y);
              if (toPit.dist <= 9.5 && toPit.x * pushX + toPit.y * pushY >= 0.35) {
                const blend = unitOf(pushX * 0.52 + toPit.x * 0.48, pushY * 0.52 + toPit.y * 0.48);
                pushX = blend.x;
                pushY = blend.y;
                break;
              }
            }
            foe.vx = pushX * 12.2;
            foe.vy = pushY * 12.2;
            foe.allowOverCap = true;
            foe.waveSlamRemain = 0.75;
            fm.pushRemain = 0.75;
          } else if ((fm.role === 'boss' || fm.role === 'polarityTwin') && twinsBrokenRemain <= 0) {
            hitTwins.push(foe);
          }
        }

        if (hitTwins.length > 0) {
          hitTwins.sort(
            (a, b) =>
              Math.hypot(a.x - waveCast.x, a.y - waveCast.y) -
              Math.hypot(b.x - waveCast.x, b.y - waveCast.y),
          );
          const primary = hitTwins[0];
          const pm = metas.get(primary.id);
          const partner = primary.pveRole === 'boss' ? yin : yang;
          let pushX = waveCast.dirX;
          let pushY = waveCast.dirY;
          if (partner && partner.inPlay) {
            const toPartner = unitOf(partner.x - primary.x, partner.y - primary.y);
            if (toPartner.x * pushX + toPartner.y * pushY >= 0.05) {
              const blend = unitOf(pushX * 0.36 + toPartner.x * 0.64, pushY * 0.36 + toPartner.y * 0.64);
              pushX = blend.x;
              pushY = blend.y;
            }
            if (hitTwins.length >= 2) {
              // 若远端另一尊双子也恰在扇面远缘，反向异极牵引驻停而非同向推走，确保前尊精准撞上后尊！
              partner.vx = -toPartner.x * 2.5;
              partner.vy = -toPartner.y * 2.5;
              const partMeta = metas.get(partner.id);
              if (partMeta) {
                partMeta.pushRemain = 0.65;
              }
            }
          }
          primary.vx = pushX * 15.8;
          primary.vy = pushY * 15.8;
          primary.allowOverCap = true;
          if (pm) {
            pm.pushRemain = 0.85;
          }
          out.floats.push({
            x: primary.x,
            y: primary.y - 1.1,
            text: '⚡斥波强推!',
            color: 0x63e6be,
            scaleMul: 1.24,
          });
        }
      }

      // ================= 4. 第一幕：外环超导猎车（【壁行】一击撞爆 / 【囚环】短路急停） =================
      const traps = listTrapZones().filter((z) => z.ownerTeam === 'red' && z.remain > 0);
      const wells = listMagnetWells().filter((w) => w.ownerTeam === 'red' && w.remain > 0);

      if (act === 'act1_wallrace') {
        const pSpd = Math.hypot(player.vx, player.vy);
        const superRam = player.inPlay && (player.slideWalls || pSpd >= 8.8 || player.activeRamRemain > 0);

        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          const meta = metas.get(b.id);
          if (!b.inPlay || !meta || meta.role !== 'railCart') {
            continue;
          }
          if (b.hp <= 0) {
            destroyRailCart(b, player, roster, out, '⚡击毁磁暴车');
            if (act !== 'act1_wallrace') {
              break;
            }
            continue;
          }

          // 【4·囚环】封轨短路急停
          for (const z of traps) {
            if (Math.hypot(b.x - z.x, b.y - z.y) <= z.radius + b.radius * 0.75) {
              if (!meta.trappedOnce) {
                meta.trappedOnce = true;
                applyHpLoss(b, 46);
                b.stunRemain = 3.5;
                b.vx = 0;
                b.vy = 0;
                out.floats.push({
                  x: b.x,
                  y: b.y - 0.9,
                  text: '⚡囚环短路急停!',
                  color: 0xffe066,
                  scaleMul: 1.32,
                });
              } else {
                b.stunRemain = Math.max(b.stunRemain, 1.2);
                b.vx = 0;
                b.vy = 0;
              }
            }
          }

          if (b.hp <= 0) {
            destroyRailCart(b, player, roster, out, '⚡囚环过载破车');
            if (act !== 'act1_wallrace') {
              break;
            }
            continue;
          }

          // 玩家超导【壁行】或高速冲撞或撞击已急停磁暴车 -> 一击粉碎！
          if (player.inPlay) {
            const dist = Math.hypot(player.x - b.x, player.y - b.y);
            if (dist <= player.radius + b.radius + 0.82 && (superRam || b.stunRemain > 0)) {
              destroyRailCart(
                b,
                player,
                roster,
                out,
                player.slideWalls ? '⚡壁行超导破车' : '⚡高速撞爆磁暴车',
              );
              if (act !== 'act1_wallrace') {
                break;
              }
              continue;
            }
          }

          // 环城磁暴车沿外环超导磁轨顺时针高速飞驰
          if (b.stunRemain <= 0) {
            let wp = RAIL_LOOP_WAYPOINTS[meta.waypointIdx % RAIL_LOOP_WAYPOINTS.length];
            if (Math.hypot(wp.x - b.x, wp.y - b.y) <= 2.2) {
              meta.waypointIdx = (meta.waypointIdx + 1) % RAIL_LOOP_WAYPOINTS.length;
              wp = RAIL_LOOP_WAYPOINTS[meta.waypointIdx];
            }
            const dir = unitOf(wp.x - b.x, wp.y - b.y);
            const cartSpd = 6.5;
            b.vx = dir.x * cartSpd;
            b.vy = dir.y * cartSpd;
            b.facingX = dir.x;
            b.facingY = dir.y;
            b.allowOverCap = true;
          } else {
            b.vx = 0;
            b.vy = 0;
          }
        }
      }

      // ================= 5. 四座「虚空磁渊」旋涡引力与地形秒杀判定 =================
      for (let i = 1; i < roster.length; i += 1) {
        const foe = roster[i];
        const fm = metas.get(foe.id);
        if (!foe.inPlay || !fm || foe.team === 'red') {
          continue;
        }
        if (fm.pitShockIcd > 0) {
          fm.pitShockIcd = Math.max(0, fm.pitShockIcd - dt);
        }
        if (fm.pushRemain > 0) {
          fm.pushRemain = Math.max(0, fm.pushRemain - dt);
        }

        if (fm.role === 'minion' || fm.role === 'raider' || fm.role === 'resonator') {
          for (const pit of PVE_CH2_VOID_PITS) {
            const dx = pit.x - foe.x;
            const dy = pit.y - foe.y;
            const dist = Math.hypot(dx, dy);
            const captureRange = pit.radius + (foe.waveSlamRemain > 0 || fm.pushRemain > 0 ? 2.1 : 1.15);
            if (dist <= pit.radius - 0.1) {
              // 坠入虚空磁渊：无视血量护甲即刻地形秒杀！
              pitKills += 1;
              bumpCombo(fm.role === 'raider' ? 2 : 1);
              healAndChargePlayer(player, fm.role === 'raider' ? 12 : 6, fm.role === 'raider' ? 18 : 10);
              out.knockouts.push(
                makeEnemyKo(
                  foe.id,
                  foe.label,
                  pit.x + (foe.x - pit.x) * 0.35,
                  pit.y + (foe.y - pit.y) * 0.35,
                  player,
                ),
              );
              out.floats.push({
                x: pit.x,
                y: pit.y - 0.7,
                text: fm.role === 'raider' ? '⚡重骑坠渊秒杀!' : '⚡坠入磁渊!',
                color: 0xd0bfff,
                scaleMul: fm.role === 'raider' ? 1.34 : 1.16,
              });
              clearSlot(foe);
              break;
            } else if (dist <= captureRange && dist > 1e-4) {
              const pull = foe.waveSlamRemain > 0 || fm.pushRemain > 0 ? 18.0 : 10.5;
              foe.vx += (dx / dist) * pull * dt;
              foe.vy += (dy / dist) * pull * dt;
              foe.allowOverCap = true;
            }
          }
        } else if ((fm.role === 'boss' || fm.role === 'polarityTwin') && fm.pitShockIcd <= 0) {
          for (const pit of PVE_CH2_VOID_PITS) {
            const dist = Math.hypot(foe.x - pit.x, foe.y - pit.y);
            if (dist <= pit.radius + 0.45) {
              fm.pitShockIcd = 1.6;
              applyHpLoss(foe, 56);
              const bounce = unitOf(44.0 - foe.x, 23.0 - foe.y);
              foe.vx = bounce.x * 7.5;
              foe.vy = bounce.y * 7.5;
              out.floats.push({
                x: foe.x,
                y: foe.y - 1.15,
                text: '⚡磁渊电震 -56!',
                color: 0xd0bfff,
                scaleMul: 1.28,
              });
              break;
            }
          }
        }
      }

      // ================= 6. 第二幕：司南星盘车护航推进 & 逆磁干扰塔紧急军令 =================
      if (act === 'act2_escort') {
        const astrolabe = roster.find((u) => u.id === astrolabeBallId && u.inPlay);
        if (astrolabe) {
          let blockers = 0;
          let dpsTaken = 0;
          for (let i = 1; i < roster.length; i += 1) {
            const foe = roster[i];
            if (!foe.inPlay || foe.team === 'red' || foe.pveRole === 'jammer') {
              continue;
            }
            const d = Math.hypot(foe.x - astrolabeX, foe.y - PVE_CH2_ASTROLABE_Y);
            if (d <= astrolabe.radius + foe.radius + 1.15) {
              blockers += 1;
              dpsTaken += foe.pveRole === 'raider' ? 13 : 5;
            }
          }

          const distPlayer = player.inPlay
            ? Math.hypot(player.x - astrolabeX, player.y - PVE_CH2_ASTROLABE_Y)
            : 999;
          const auraResonance = player.inPlay && player.fieldRemain > 0 && distPlayer <= 4.7;
          astrolabeBoosted = auraResonance && !urgentActive && astrolabeRepairRemain <= 0;

          if (astrolabeRepairRemain > 0) {
            astrolabeRepairRemain = Math.max(0, astrolabeRepairRemain - dt);
            astrolabeHp = Math.min(
              PVE_CH2_ASTROLABE_MAX_HP,
              astrolabeHp + (PVE_CH2_ASTROLABE_MAX_HP * 0.65 * dt) / 3.0,
            );
          } else {
            if (auraResonance) {
              astrolabeHp = Math.min(PVE_CH2_ASTROLABE_MAX_HP, astrolabeHp + 22 * dt);
            }
            if (dpsTaken > 0) {
              astrolabeHp -= dpsTaken * dt;
              if (astrolabeHp <= 1) {
                astrolabeHp = 10;
                astrolabeRepairRemain = 3.0;
                out.floats.push({
                  x: astrolabeX,
                  y: PVE_CH2_ASTROLABE_Y - 1.4,
                  text: '星盘护盾过载 · 自修 3s!',
                  color: 0xff922b,
                  scaleMul: 1.24,
                });
              }
            }

            let speed = auraResonance ? 4.65 : distPlayer <= 4.7 ? 2.75 : 1.7;
            speed = Math.max(0.45, speed - blockers * 0.55);
            if (urgentActive) {
              speed = Math.min(speed, 1.15);
            }
            astrolabeX = Math.min(PVE_CH2_ASTROLABE_GOAL_X, astrolabeX + speed * dt);
          }

          astrolabe.x = astrolabeX;
          astrolabe.y = PVE_CH2_ASTROLABE_Y;
          astrolabe.pinX = astrolabeX;
          astrolabe.pinY = PVE_CH2_ASTROLABE_Y;
          astrolabe.maxHp = PVE_CH2_ASTROLABE_MAX_HP;
          astrolabe.hp = Math.max(1, Math.round(astrolabeHp));
          astrolabe.pveChargeRatio = clamp(
            (astrolabeX - PVE_CH2_ASTROLABE_START_X) /
              (PVE_CH2_ASTROLABE_GOAL_X - PVE_CH2_ASTROLABE_START_X),
            0,
            1,
          );

          // 推进至 35% 时触发紧急军令：南北两翼降下 2 座逆磁干扰塔
          if (!urgentTriggered && astrolabeX >= 33.0) {
            urgentTriggered = true;
            urgentActive = true;
            urgentRemain = urgentTotal;
            for (const spot of JAMMER_SPOTS) {
              spawnUnit(roster, 'jammer', spot.x, spot.y, {
                label: spot.label,
                hp: 72,
                important: true,
              });
            }
            out.events.push({
              kind: 'phase',
              text: '⚡紧急军令：南北两翼降下 2 座【逆磁干扰塔】锁死超导！28 秒内击破双塔可获满能跃迁并削弱双子首领！',
              team: 'blue',
            });
            out.floats.push({
              x: astrolabeX,
              y: PVE_CH2_ASTROLABE_Y - 1.6,
              text: '⚡紧急：拔除南北逆磁塔!',
              color: 0xffd43b,
              scaleMul: 1.32,
            });
          }

          if (urgentActive) {
            urgentRemain = Math.max(0, urgentRemain - dt);
            const jammersLeft = roster.filter((u) => u.inPlay && u.pveRole === 'jammer' && u.hp > 0).length;
            if (jammersLeft === 0) {
              urgentActive = false;
              urgentCompleted = true;
              astrolabeX = Math.min(PVE_CH2_ASTROLABE_GOAL_X, astrolabeX + 5.2);
              healAndChargePlayer(player, 45, 100);
              out.events.push({
                kind: 'score',
                text: '★ 紧急军令完成！逆磁双塔拔除，星盘车超导跃迁 + 必杀能量充满 + 第三幕双子生命削减 16%！',
                team: 'red',
              });
              out.floats.push({
                x: player.x,
                y: player.y - 1.2,
                text: '★逆磁破除! 满必杀能量!',
                color: 0xffe066,
                scaleMul: 1.38,
              });
            } else if (urgentRemain <= 0) {
              urgentActive = false;
              urgentFailed = true;
              for (let i = 1; i < roster.length; i += 1) {
                if (roster[i].inPlay && roster[i].pveRole === 'jammer') {
                  clearSlot(roster[i]);
                }
              }
              out.events.push({
                kind: 'phase',
                text: '逆磁干扰塔充能完毕自行隐退，双子首领将以满额磁盾迎战！',
                team: 'blue',
              });
            }
          }

          if (astrolabeX >= PVE_CH2_ASTROLABE_GOAL_X - 0.05) {
            enterAct3(roster, out);
          }
        }
      }

      // ================= 7. 常规敌军结算死亡与基础 AI 移动 =================
      for (let i = 1; i < roster.length; i += 1) {
        const b = roster[i];
        const meta = metas.get(b.id);
        if (!b.inPlay || !meta || b.team === 'red') {
          continue;
        }
        if (meta.role === 'railCart') {
          continue;
        }

        if (b.hp <= 0) {
          const deadRole = meta.role;
          const dx = b.x;
          const dy = b.y;
          out.knockouts.push(makeEnemyKo(b.id, b.label, dx, dy, player));
          clearSlot(b);

          if (deadRole === 'jammer') {
            bumpCombo(2);
            healAndChargePlayer(player, 24, 30);
            out.floats.push({
              x: dx,
              y: dy - 0.7,
              text: '逆磁塔击破!',
              color: 0xffe066,
              scaleMul: 1.28,
            });
          } else if (deadRole === 'boss' || deadRole === 'polarityTwin') {
            bumpCombo(5);
            healAndChargePlayer(player, 40, 40);
            if (deadRole === 'boss') {
              yangBossId = -1;
            } else {
              yinBossId = -1;
            }
            const survivor = roster.find(
              (u) => u.inPlay && (u.id === yangBossId || u.id === yinBossId) && u.hp > 0,
            );
            if (survivor) {
              survivor.pveBossBroken = true;
              survivor.shieldMul = 1.85;
              out.floats.push({
                x: survivor.x,
                y: survivor.y - 1.3,
                text: '孤极失衡 · 护罩永久瓦解!',
                color: 0xffe066,
                scaleMul: 1.36,
              });
            }
          } else {
            bumpCombo(1);
            healAndChargePlayer(player, deadRole === 'raider' ? 10 : 4, deadRole === 'raider' ? 12 : 5);
          }
          continue;
        }

        if (meta.role === 'jammer' || meta.role === 'boss' || meta.role === 'polarityTwin') {
          continue;
        }

        if (b.stunRemain > 0 || b.pinRemain > 0 || meta.pushRemain > 0 || b.waveSlamRemain > 0) {
          continue;
        }

        meta.aiClock += dt;
        if (act === 'act1_wallrace') {
          // 护航磁偶跟随所属车队路点巡游，车毁则追向玩家
          const leader = roster.find(
            (u) => u.inPlay && u.pveRole === 'railCart' && metas.get(u.id)?.campIndex === meta.campIndex,
          );
          const tx = leader ? leader.x : player.x;
          const ty = leader ? leader.y : player.y;
          const dir = unitOf(tx - b.x, ty - b.y);
          const spd = leader ? 6.2 : 4.2;
          b.vx += (dir.x * spd - b.vx) * Math.min(1, dt * 4.5);
          b.vy += (dir.y * spd - b.vy) * Math.min(1, dt * 4.5);
        } else if (act === 'act2_escort') {
          // 第二幕重甲劫掠骑优先冲向司南星盘车阻截，杂兵兼顾骚扰玩家与星盘车
          const targetX = meta.role === 'raider' || b.id % 2 === 0 ? astrolabeX : player.x;
          const targetY = meta.role === 'raider' || b.id % 2 === 0 ? PVE_CH2_ASTROLABE_Y : player.y;
          const dir = unitOf(targetX - b.x, targetY - b.y);
          const spd = meta.role === 'raider' ? 4.35 : 3.95;
          b.vx += (dir.x * spd - b.vx) * Math.min(1, dt * 4.2);
          b.vy += (dir.y * spd - b.vy) * Math.min(1, dt * 4.2);
          if (meta.role === 'raider' && b.pveShieldIntact) {
            b.shieldMul = 0.55;
          }
        } else {
          const dir = unitOf(player.x - b.x, player.y - b.y);
          b.vx += (dir.x * 4.1 - b.vx) * Math.min(1, dt * 4.0);
          b.vy += (dir.y * 4.1 - b.vy) * Math.min(1, dt * 4.0);
        }
      }

      // ================= 8. 第三幕：阴阳磁极双子统领（推吸对撞正负湮灭巨爆） =================
      if (act === 'act3_twins') {
        const yang = roster.find((u) => u.id === yangBossId && u.inPlay && u.hp > 0) ?? null;
        const yin = roster.find((u) => u.id === yinBossId && u.inPlay && u.hp > 0) ?? null;

        if (!yang && !yin) {
          cleared = true;
          out.finished = 'win';
          out.finishReason = '促成阴阳磁极双子湮灭并荡平天枢星坛';
          return out;
        }

        // 【5·沉磁井】对阴阳双子施加额外向心聚变吸力，一发大招即可把双子拉到一起对撞！
        for (const bossUnit of [yang, yin]) {
          if (!bossUnit) {
            continue;
          }
          for (const w of wells) {
            const dx = w.x - bossUnit.x;
            const dy = w.y - bossUnit.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= 9.2 && dist > 0.35) {
              bossUnit.vx += (dx / dist) * 21.0 * dt;
              bossUnit.vy += (dy / dist) * 21.0 * dt;
              bossUnit.allowOverCap = true;
            }
          }
          // 【4·囚环】困锁固定其中一尊双子，方便玩家推另一尊撞上来
          for (const z of traps) {
            if (Math.hypot(bossUnit.x - z.x, bossUnit.y - z.y) <= z.radius + 0.55) {
              bossUnit.vx *= Math.pow(0.06, dt);
              bossUnit.vy *= Math.pow(0.06, dt);
            }
          }
        }

        if (yang && yin) {
          if (twinsBrokenRemain > 0) {
            twinsBrokenRemain = Math.max(0, twinsBrokenRemain - dt);
            twinsMode = 'broken';
            for (const u of [yang, yin]) {
              u.pveBossBroken = true;
              u.shieldMul = 2.25;
              u.vx *= Math.pow(0.08, dt);
              u.vy *= Math.pow(0.08, dt);
            }
            if (twinsBrokenRemain <= 0) {
              twinsMode = 'orbit';
              twinsTimer = 5.6;
              // 恢复双极排斥姿态，略微弹开避免原地二次连爆
              const sep = unitOf(yang.x - yin.x, yang.y - yin.y);
              const ny = sep.dist < 0.2 ? { x: 0, y: -1 } : sep;
              yang.vx = ny.x * 7.2;
              yang.vy = ny.y * 7.2;
              yin.vx = -ny.x * 7.2;
              yin.vy = -ny.y * 7.2;
              yang.pveBossBroken = false;
              yin.pveBossBroken = false;
              yang.shieldMul = 0.4;
              yin.shieldMul = 0.4;
            }
          } else {
            yang.pveBossBroken = false;
            yin.pveBossBroken = false;
            yang.shieldMul = 0.4;
            yin.shieldMul = 0.4;

            // 检测阴阳双子正负碰撞 -> 触发「⚡阴阳磁极湮灭！」巨爆破防！
            const pairDist = Math.hypot(yang.x - yin.x, yang.y - yin.y);
            if (pairDist <= yang.radius + yin.radius + 1.15) {
              const midX = (yang.x + yin.x) * 0.5;
              const midY = (yang.y + yin.y) * 0.5;

              applyHpLoss(yang, 115);
              applyHpLoss(yin, 115);
              healAndChargePlayer(player, 36, 45);

              // 湮灭冲击波瞬间蒸发周围杂兵
              for (let k = 1; k < roster.length; k += 1) {
                const m = roster[k];
                if (m.inPlay && m.pveRole === 'minion' && Math.hypot(m.x - midX, m.y - midY) <= 9.0) {
                  out.knockouts.push(makeEnemyKo(m.id, m.label, m.x, m.y, player));
                  clearSlot(m);
                  bumpCombo(1);
                }
              }

              out.events.push({
                kind: 'score',
                text: '⚡阴阳磁极相撞湮灭！双子各受 115 真伤并瘫痪破防 6 秒（承受 ×2.25 伤害）！',
                team: 'red',
              });
              out.floats.push({
                x: midX,
                y: midY - 1.35,
                text: '⚡阴阳湮灭 -115×2! 破防!',
                color: 0xffe066,
                scaleMul: 1.48,
              });

              if (yang.hp <= 0) {
                out.knockouts.push(makeEnemyKo(yang.id, yang.label, yang.x, yang.y, player));
                clearSlot(yang);
                yangBossId = -1;
                bumpCombo(5);
              }
              if (yin.hp <= 0) {
                out.knockouts.push(makeEnemyKo(yin.id, yin.label, yin.x, yin.y, player));
                clearSlot(yin);
                yinBossId = -1;
                bumpCombo(5);
              }

              if (yangBossId < 0 && yinBossId < 0) {
                cleared = true;
                out.finished = 'win';
                out.finishReason = '阴阳磁极相撞湮灭，一举荡平双子统领';
                return out;
              }

              twinsBrokenRemain = 6.0;
              twinsMode = 'broken';
              for (const surv of [yang, yin]) {
                if (surv.inPlay) {
                  surv.pveBossBroken = true;
                  surv.shieldMul = 2.25;
                  surv.stunRemain = 6.0;
                  surv.vx = 0;
                  surv.vy = 0;
                }
              }
            } else {
              // 双子连接电弧碰触玩家电震伤害
              if (player.inPlay && player.invincibleRemain <= 0 && twinsArcIcd <= 0) {
                const dLine = distPointToSegment(player.x, player.y, yang.x, yang.y, yin.x, yin.y);
                if (dLine <= player.radius + 0.42) {
                  twinsArcIcd = 0.95;
                  applyHpLoss(player, 11);
                  out.floats.push({
                    x: player.x,
                    y: player.y - 0.9,
                    text: '磁弧电灼 -11',
                    color: 0xff8787,
                    scaleMul: 1.1,
                  });
                }
              }

              // 双子战术循环：环绕夹击 <-> 异极引力坍缩对冲（玩家闪开即令双子自己撞自己！）
              twinsTimer -= dt;
              const yangMeta = metas.get(yang.id);
              const yinMeta = metas.get(yin.id);

              if (twinsMode === 'orbit') {
                const cx = clamp(player.inPlay ? player.x : 46.0, 22.0, 66.0);
                const cy = clamp(player.inPlay ? player.y : 23.0, 12.0, 34.0);
                const orbitAng = actElapsed * 0.72;
                const rOrbit = 6.2;

                if ((yangMeta?.pushRemain ?? 0) <= 0) {
                  const tx1 = clamp(cx + Math.cos(orbitAng) * rOrbit, 12.0, 74.0);
                  const ty1 = clamp(cy + Math.sin(orbitAng) * rOrbit, 6.0, 40.0);
                  const d1 = unitOf(tx1 - yang.x, ty1 - yang.y);
                  yang.vx += (d1.x * 4.4 - yang.vx) * Math.min(1, dt * 3.5);
                  yang.vy += (d1.y * 4.4 - yang.vy) * Math.min(1, dt * 3.5);
                }
                if ((yinMeta?.pushRemain ?? 0) <= 0) {
                  const tx2 = clamp(cx - Math.cos(orbitAng) * rOrbit, 12.0, 74.0);
                  const ty2 = clamp(cy - Math.sin(orbitAng) * rOrbit, 6.0, 40.0);
                  const d2 = unitOf(tx2 - yin.x, ty2 - yin.y);
                  yin.vx += (d2.x * 4.4 - yin.vx) * Math.min(1, dt * 3.5);
                  yin.vy += (d2.y * 4.4 - yin.vy) * Math.min(1, dt * 3.5);
                }

                if (twinsTimer <= 0) {
                  twinsMode = 'collapseWindup';
                  twinsTimer = 1.35;
                  collapseAx = yang.x;
                  collapseAy = yang.y;
                  collapseBx = yin.x;
                  collapseBy = yin.y;
                  yang.vx = 0;
                  yang.vy = 0;
                  yin.vx = 0;
                  yin.vy = 0;
                  out.floats.push({
                    x: (yang.x + yin.x) * 0.5,
                    y: (yang.y + yin.y) * 0.5 - 1.1,
                    text: '⚠️异极坍缩夹击! 闪避令双子互撞!',
                    color: 0xff8787,
                    scaleMul: 1.26,
                  });
                }
              } else if (twinsMode === 'collapseWindup') {
                collapseAx = yang.x;
                collapseAy = yang.y;
                collapseBx = yin.x;
                collapseBy = yin.y;
                if (twinsTimer <= 0) {
                  twinsMode = 'collapseDash';
                  twinsTimer = 0.88;
                  const toYin = unitOf(yin.x - yang.x, yin.y - yang.y);
                  yang.vx = toYin.x * 11.4;
                  yang.vy = toYin.y * 11.4;
                  yin.vx = -toYin.x * 11.4;
                  yin.vy = -toYin.y * 11.4;
                  yang.allowOverCap = true;
                  yin.allowOverCap = true;
                }
              } else if (twinsMode === 'collapseDash') {
                if (twinsTimer <= 0) {
                  twinsMode = 'orbit';
                  twinsTimer = 5.4;
                }
              }
            }
          }
        } else {
          // 仅剩单尊独苗首领：护罩永久破碎（承受 ×1.85 伤害），主动追击玩家做最终决战
          const solo = (yang ?? yin)!;
          solo.pveBossBroken = true;
          solo.shieldMul = 1.85;
          const sm = metas.get(solo.id);
          if ((sm?.pushRemain ?? 0) <= 0 && solo.stunRemain <= 0) {
            const dir = unitOf(player.x - solo.x, player.y - solo.y);
            solo.vx += (dir.x * 5.0 - solo.vx) * Math.min(1, dt * 4.0);
            solo.vy += (dir.y * 5.0 - solo.vy) * Math.min(1, dt * 4.0);
          }
        }
      }

      // ================= 9. 阶段兵潮定时补充 =================
      waveTimer -= dt;
      if (waveTimer <= 0) {
        if (act === 'act1_wallrace') {
          waveTimer = 5.5;
          const liveMinions = roster.filter((u) => u.inPlay && u.pveRole === 'minion').length;
          if (liveMinions < 6) {
            const cart = roster.find((u) => u.inPlay && u.pveRole === 'railCart');
            if (cart) {
              spawnUnit(roster, 'minion', cart.x - cart.facingX * 2.2, cart.y - cart.facingY * 2.2, {
                campIndex: metas.get(cart.id)?.campIndex ?? 0,
              });
            }
          }
        } else if (act === 'act2_escort') {
          waveTimer = 5.2;
          spawnEscortRaiderWave(roster, astrolabeX);
        } else if (act === 'act3_twins') {
          waveTimer = 7.5;
          const liveMinions = roster.filter((u) => u.inPlay && u.pveRole === 'minion').length;
          if (liveMinions < 4) {
            spawnUnit(roster, 'minion', 38.0, 10.0);
            spawnUnit(roster, 'minion', 38.0, 36.0);
          }
        }
      }

      return out;
    },

    snapshot(roster, elapsedSec) {
      const markers: PveObjectiveMarker[] = [];
      const telegraphs: PveTelegraph[] = [];
      const links: PveChainLink[] = [];
      let bossHud: PveBossHudState | null = null;
      let escortHud: PveEscortHudState | null = null;

      if (act === 'act1_wallrace') {
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          if (b.inPlay && b.pveRole === 'railCart') {
            markers.push({
              id: `railCart_${b.id}`,
              kind: 'railCart',
              label: b.label,
              x: b.x,
              y: b.y,
            });
          }
        }
      } else if (act === 'act2_escort') {
        const progress = clamp(
          (astrolabeX - PVE_CH2_ASTROLABE_START_X) /
            (PVE_CH2_ASTROLABE_GOAL_X - PVE_CH2_ASTROLABE_START_X),
          0,
          1,
        );
        escortHud = {
          x: astrolabeX,
          y: PVE_CH2_ASTROLABE_Y,
          startX: PVE_CH2_ASTROLABE_START_X,
          goalX: PVE_CH2_ASTROLABE_GOAL_X,
          progress,
          hp: Math.max(1, Math.round(astrolabeHp)),
          maxHp: PVE_CH2_ASTROLABE_MAX_HP,
          boosted: astrolabeBoosted,
          jammed: urgentActive,
          repairing: astrolabeRepairRemain > 0,
        };
        markers.push({
          id: 'astrolabe_escort',
          kind: 'astrolabe',
          label: '司南星盘车',
          x: astrolabeX,
          y: PVE_CH2_ASTROLABE_Y,
        });
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          if (b.inPlay && b.pveRole === 'jammer') {
            markers.push({
              id: `jammer_${b.id}`,
              kind: 'jammer',
              label: b.label,
              x: b.x,
              y: b.y,
              urgent: true,
            });
            links.push({
              fromX: b.x,
              fromY: b.y,
              toX: astrolabeX,
              toY: PVE_CH2_ASTROLABE_Y,
              kind: 'jamBeam',
            });
          }
        }
      } else if (act === 'act3_twins') {
        const yang = roster.find((u) => u.id === yangBossId && u.inPlay && u.hp > 0) ?? null;
        const yin = roster.find((u) => u.id === yinBossId && u.inPlay && u.hp > 0) ?? null;

        if (yang) {
          markers.push({
            id: `yang_${yang.id}`,
            kind: 'boss',
            label: '阳极·赤磁统领(+)',
            x: yang.x,
            y: yang.y,
          });
        }
        if (yin) {
          markers.push({
            id: `yin_${yin.id}`,
            kind: 'polarityTwin',
            label: '阴极·苍磁统领(−)',
            x: yin.x,
            y: yin.y,
          });
        }

        if (yang && yin && twinsBrokenRemain <= 0) {
          links.push({
            fromX: yang.x,
            fromY: yang.y,
            toX: yin.x,
            toY: yin.y,
            kind: 'polarityArc',
          });
          if (twinsMode === 'collapseWindup') {
            telegraphs.push({
              kind: 'corridor',
              x0: collapseAx,
              y0: collapseAy,
              x1: collapseBx,
              y1: collapseBy,
              halfWidth: 1.65,
              progress: clamp(1 - twinsTimer / 1.35, 0, 1),
            });
          }
        }

        const totalHp = Math.max(0, Math.ceil((yang?.hp ?? 0) + (yin?.hp ?? 0)));
        const bothAlive = Boolean(yang && yin);
        const brokenNow = twinsBrokenRemain > 0 || !bothAlive;
        bossHud = {
          ballId: yang?.id ?? yin?.id ?? -1,
          name: bothAlive
            ? '阴阳磁极双子 · 赤磁(+) & 苍磁(−)'
            : yang
              ? '阳极天枢 · 赤磁统领 (+)'
              : '阴极地轴 · 苍磁统领 (−)',
          title: '星磁天枢双极统帅',
          hp: totalHp,
          maxHp: twinsMaxTotalHp,
          posture: brokenNow ? 0 : 100,
          maxPosture: 100,
          brokenRemain: brokenNow ? Math.max(0.5, twinsBrokenRemain) : 0,
          stateTag:
            twinsBrokenRemain > 0
              ? `★ 湮灭破防 ${twinsBrokenRemain.toFixed(1)}s · 伤×2.25`
              : !bothAlive
                ? '★ 孤极破防 · 伤×1.85'
                : twinsMode === 'collapseWindup' || twinsMode === 'collapseDash'
                  ? '异极对冲 · 【壁行】闪开令其互撞'
                  : '【斥波/沉磁井】令双子相撞破防',
        };
      }

      const urgentSnap: PveUrgentState | null =
        urgentTriggered && (urgentActive || urgentCompleted || urgentFailed)
          ? {
              active: urgentActive,
              completed: urgentCompleted,
              failed: urgentFailed,
              title: '拔除 2 座逆磁干扰塔',
              remainSec: urgentRemain,
              totalSec: urgentTotal,
              hudActiveLabel: '⚡ 拔除 2 座干扰塔',
              hudDoneLabel: '★ 双塔已破 · 必杀满',
              hudFailLabel: '✕ 干扰塔超时',
              resultLabel: '紧急军令·拔除干扰塔',
            }
          : null;

      const escortPct = escortHud ? Math.round(escortHud.progress * 100) : act === 'act3_twins' ? 100 : 0;
      const actIndex: 1 | 2 | 3 = act === 'act1_wallrace' ? 1 : act === 'act2_escort' ? 2 : 3;
      const actBadge =
        act === 'act1_wallrace'
          ? '一幕 · 猎车'
          : act === 'act2_escort'
            ? '二幕 · 护航'
            : '三幕 · 双子';
      const objectiveTone = act === 'act1_wallrace' ? 'flag' : act === 'act2_escort' ? 'siege' : 'boss';
      const objectiveTitle =
        act === 'act1_wallrace'
          ? '追猎 4 列环城磁暴车'
          : act === 'act2_escort'
            ? '护送星盘车抵坛'
            : '撞爆并击败【阴阳双子】';
      const objectiveCountText =
        act === 'act1_wallrace'
          ? `${cartsDestroyed} / 4`
          : act === 'act2_escort'
            ? `${escortPct}%`
            : cleared
              ? '已破关'
              : '决战';
      const objectiveProgress =
        act === 'act1_wallrace' ? cartsDestroyed : act === 'act2_escort' ? escortPct : cleared ? 1 : 0;
      const objectiveTarget = act === 'act1_wallrace' ? 4 : act === 'act2_escort' ? 100 : 1;
      const hookTip =
        act === 'act1_wallrace'
          ? '贴外墙开【壁行】撞爆，【囚环】急停'
          : act === 'act2_escort'
            ? `【辉环】加速，【斥波】推敌坠渊 (${pitKills})`
            : '【斥波/沉磁井】推吸双子相撞破防';

      return {
        chapterId: 'ch2_ring',
        chapterTitle: '第二章 · 星磁双极',
        hero: 'ring',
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
        maxLives: PVE_CH2_MAX_LIVES,
        gateX: LARGE_MAP_WIDTH,
        gateIntact: false,
        gateLocks: emptyLocks,
        urgent: urgentSnap,
        boss: bossHud,
        markers,
        telegraphs,
        links,
        grade: computeGrade(elapsedSec),
        cleared,
        voidPits: PVE_CH2_VOID_PITS,
        escort: escortHud,
      };
    },
  };
}

registerPveModeModule('pveCh2', {
  timeLimitSec: PVE_CH2_TIME_LIMIT_SEC,
  createRoster: createPveChapter2Roster,
  createController: createPveChapter2Controller,
});
