import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from './arenaBounds';
import {
  applyPin,
  clearReflect,
  createBallBody,
  openActiveRam,
  type BallBody,
} from './ballBody';
import { applyHpLoss } from './hpLoss';
import { spawnNailBurst } from './nailSkillFx';
import type { PveChapter1Controller, PveChapter1TickOut } from './pveChapter1';
import type {
  PveActId,
  PveBastionHudState,
  PveBossHudState,
  PveChainLink,
  PveGateLock,
  PveGrade,
  PveMagmaKiln,
  PveObjectiveMarker,
  PveTelegraph,
  PveUnitRole,
  PveUrgentState,
} from './pveTypes';
import { clearNailAnchor, listNailAnchors } from './tacticalMarkers';
import { TEAM_META } from './teamMeta';
import { ULT_ENERGY_MAX } from './ultEnergy';

export const PVE_CH3_POOL_SIZE = 30;
export const PVE_CH3_PLAYER_MAX_HP = 380;
export const PVE_CH3_MAX_LIVES = 3;
export const PVE_CH3_TIME_LIMIT_SEC = 300;

export const PVE_CH3_BASTION = {
  x: 42.0,
  y: 23.0,
  radius: 3.6,
  maxHp: 380,
} as const;

export const PVE_CH3_WOLF_TARGET = 6;
export const PVE_CH3_RAM_TARGET = 3;

/** 三座赤焰熔铁火壕（避开四象限战术石墩 26/58, 15/31，分别横跨西翼、北庭、东翼三条攻城槌铁轨） */
export const PVE_CH3_BASE_KILNS: readonly Omit<PveMagmaKiln, 'superheated' | 'quenched'>[] = [
  { id: 'kiln_west', label: '西翼熔铁火壕', x: 20.0, y: 23.0, radius: 3.8 },
  { id: 'kiln_north', label: '北庭熔铁火壕', x: 42.0, y: 12.0, radius: 3.8 },
  { id: 'kiln_east', label: '东翼熔铁火壕', x: 64.0, y: 23.0, radius: 3.8 },
] as const;

/** 第一幕：六方破城狼骑突袭阵位（均避开四座石墩，向中央孤城铁砧发起红毯直线狂飙） */
const WOLF_BREACH_SPOTS = [
  { x: 61.5, y: 23.0, label: '东路破城狼骑' },
  { x: 22.5, y: 23.0, label: '西路破城狼骑' },
  { x: 42.0, y: 7.2, label: '北路破城狼骑' },
  { x: 42.0, y: 38.8, label: '南路破城狼骑' },
  { x: 55.5, y: 8.6, label: '东北破城狼骑' },
  { x: 28.5, y: 37.4, label: '西南破城狼骑' },
] as const;

/** 第二幕：三辆玄铁重型攻城槌往返巡航路线（每条路线正中均穿过一座赤焰熔铁火壕） */
const SIEGE_RAM_TRACKS = [
  {
    label: '西路重型攻城槌',
    kilnIdx: 0,
    waypoints: [
      { x: 20.0, y: 9.0 },
      { x: 20.0, y: 37.0 },
    ],
    spawnX: 20.0,
    spawnY: 11.5,
  },
  {
    label: '北路重型攻城槌',
    kilnIdx: 1,
    waypoints: [
      { x: 28.5, y: 12.0 },
      { x: 55.5, y: 12.0 },
    ],
    spawnX: 30.5,
    spawnY: 12.0,
  },
  {
    label: '东路重型攻城槌',
    kilnIdx: 2,
    waypoints: [
      { x: 64.0, y: 37.0 },
      { x: 64.0, y: 9.0 },
    ],
    spawnX: 64.0,
    spawnY: 34.5,
  },
] as const;

/** 第二幕紧急军令：南翼双座淬火鼓风炉 */
const BELLOWS_SPOTS = [
  { x: 34.0, y: 35.5, label: '西淬火鼓风炉' },
  { x: 50.0, y: 35.5, label: '东淬火鼓风炉' },
] as const;

type WolfPhase = 'approach' | 'windup' | 'charging' | 'stagger';

type Ch3UnitMeta = {
  role: PveUnitRole;
  slotIndex: number;
  aiClock: number;
  attackCd: number;
  waypointIdx: number;
  wolfPhase: WolfPhase;
  phaseTimer: number;
  chargeX0: number;
  chargeY0: number;
  chargeX1: number;
  chargeY1: number;
  chargeDirX: number;
  chargeDirY: number;
  superheatedRemain: number;
  shatterIcd: number;
};

type ColossusMode = 'stalk' | 'overdriveWindup' | 'overdriveCharge' | 'stompWindup' | 'ventWindow' | 'broken';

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

export function isInsideCh3MagmaKiln(x: number, y: number, extraPad = 0): PveMagmaKiln | null {
  for (const k of PVE_CH3_BASE_KILNS) {
    if (Math.hypot(x - k.x, y - k.y) <= k.radius + extraPad) {
      return {
        ...k,
        superheated: false,
        quenched: false,
      };
    }
  }
  return null;
}

export function createPveChapter3Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 37.5,
    y: 23.0,
    color: TEAM_META.red.main,
    label: '钉壳',
    facingX: 1,
    facingY: 0,
    hp: PVE_CH3_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 37.5,
    spawnY: 23.0,
    hero: 'nail',
  });
  player.maxHp = PVE_CH3_PLAYER_MAX_HP;
  player.hp = PVE_CH3_PLAYER_MAX_HP;
  balls.push(player);

  for (let i = 0; i < PVE_CH3_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `铁卒${i + 1}`,
      facingX: -1,
      facingY: 0,
      hp: 28,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 42,
      spawnY: 23,
      hero: 'nail',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

export function createPveChapter3Controller(): PveChapter1Controller {
  const metas = new Map<number, Ch3UnitMeta>();
  const emptyLocks: readonly PveGateLock[] = [];

  let act: PveActId = 'act1_anvil';
  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH3_MAX_LIVES;
  let playerRespawnRemain = 0;
  let waveTimer = 0;
  let actElapsed = 0;
  let forgeToastIcd = 0;

  // 第一幕：孤城铁砧防卫 + 6 骑破城冲锋狼骑弹反
  let bastionBallId = -1;
  let bastionHp: number = PVE_CH3_BASTION.maxHp;
  let bastionFortified = false;
  let bastionRepairRemain = 0;
  let wolvesSpawned = 0;
  let wolvesDefeated = 0;
  let parriesCount = 0;

  // 第二幕：3 座赤焰熔铁火壕 + 3 辆重型攻城槌钉锚破槌 + 淬火鼓风炉紧急军令
  let ramsDestroyed = 0;
  let kilnsSuperheated = false;
  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 28;

  // 第三幕：破城玄铁巨像 · 玄罡
  let bossId = -1;
  let bossMaxHp = 940;
  let bossPosture = 100;
  const bossMaxPosture = 100;
  let bossMode: ColossusMode = 'stalk';
  let bossTimer = 0;
  let bossBrokenRemain = 0;
  let bossParryIcd = 0;
  let bossChargeX0 = 52;
  let bossChargeY0 = 23;
  let bossChargeX1 = 36;
  let bossChargeY1 = 23;
  let bossChargeDirX = -1;
  let bossChargeDirY = 0;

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
    b.pinShattered = false;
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
    b.pveThornRefund = false;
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
      slotIndex?: number;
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
    b.team = opts.team ?? (role === 'bastion' ? 'red' : 'blue');
    b.pveRole = role;
    b.x = clamp(x, 1.8, LARGE_MAP_WIDTH - 1.8);
    b.y = clamp(y, 1.8, LARGE_MAP_HEIGHT - 1.8);
    b.spawnX = b.x;
    b.spawnY = b.y;
    b.facingX = b.team === 'red' ? 1 : -1;
    b.facingY = 0;

    let hp = opts.hp ?? 28;
    if (role === 'minion') {
      b.radius = 0.56;
      hp = opts.hp ?? 28;
      b.label = opts.label ?? '黑曜工兵';
      b.color = 0x868e96;
    } else if (role === 'bastion') {
      b.radius = 1.36;
      hp = opts.hp ?? PVE_CH3_BASTION.maxHp;
      b.label = opts.label ?? '孤城铁砧核心';
      b.color = 0xf59f00;
      b.pinLocked = true;
      b.pinRemain = 999999;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'wolfChariot') {
      b.radius = 0.96;
      hp = opts.hp ?? 115;
      b.label = opts.label ?? '破城冲锋狼骑';
      b.color = 0xe03131;
      b.pveShieldIntact = true;
      b.pveHookPriority = 2;
    } else if (role === 'siegeRam') {
      b.radius = 1.18;
      hp = opts.hp ?? 255;
      b.label = opts.label ?? '重型攻城槌';
      b.color = 0xd9480f;
      b.pveShieldIntact = true;
      b.pveHookPriority = 2;
    } else if (role === 'bellows') {
      b.radius = 1.04;
      hp = opts.hp ?? 78;
      b.label = opts.label ?? '淬火鼓风炉';
      b.color = 0x3bc9db;
      b.pinLocked = true;
      b.pinRemain = 999999;
      b.pinX = b.x;
      b.pinY = b.y;
      b.pveHookPriority = 1;
    } else if (role === 'boss') {
      b.radius = 1.64;
      hp = opts.hp ?? 940;
      b.label = opts.label ?? '破城巨像·玄罡';
      b.color = 0xe8590c;
      b.pveShieldIntact = true;
      b.pveHookPriority = 2;
    }

    b.maxHp = hp;
    b.hp = hp;
    const slotIndex = opts.slotIndex ?? 0;
    const dirToCenter = unitOf(PVE_CH3_BASTION.x - b.x, PVE_CH3_BASTION.y - b.y);
    metas.set(b.id, {
      role,
      slotIndex,
      aiClock: (b.id % 7) * 0.21,
      attackCd: 0.7,
      waypointIdx: opts.waypointIdx ?? 1,
      wolfPhase: 'windup',
      phaseTimer: 1.35 + (slotIndex % 2) * 0.35,
      chargeX0: b.x,
      chargeY0: b.y,
      chargeX1: PVE_CH3_BASTION.x,
      chargeY1: PVE_CH3_BASTION.y,
      chargeDirX: dirToCenter.x,
      chargeDirY: dirToCenter.y,
      superheatedRemain: 0,
      shatterIcd: 0,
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

  const currentKilns = (): PveMagmaKiln[] =>
    PVE_CH3_BASE_KILNS.map((k) => ({
      ...k,
      superheated: kilnsSuperheated,
      quenched: urgentActive,
    }));

  const spawnNextWolfWave = (roster: BallBody[]): void => {
    const liveWolves = roster.filter((u) => u.inPlay && u.pveRole === 'wolfChariot').length;
    const needed = Math.min(2 - liveWolves, PVE_CH3_WOLF_TARGET - wolvesSpawned);
    for (let k = 0; k < needed; k += 1) {
      const idx = wolvesSpawned % WOLF_BREACH_SPOTS.length;
      const spot = WOLF_BREACH_SPOTS[idx];
      const w = spawnUnit(roster, 'wolfChariot', spot.x, spot.y, {
        label: spot.label,
        slotIndex: wolvesSpawned,
        important: true,
      });
      if (w) {
        const d = unitOf(PVE_CH3_BASTION.x - w.x, PVE_CH3_BASTION.y - w.y);
        w.facingX = d.x;
        w.facingY = d.y;
        wolvesSpawned += 1;
      }
    }
  };

  const setupAct1 = (roster: BallBody[]): void => {
    act = 'act1_anvil';
    actElapsed = 0;
    waveTimer = 4.2;
    wolvesSpawned = 0;
    wolvesDefeated = 0;
    parriesCount = 0;
    bastionHp = PVE_CH3_BASTION.maxHp;
    bastionFortified = false;
    bastionRepairRemain = 0;

    const bas = spawnUnit(roster, 'bastion', PVE_CH3_BASTION.x, PVE_CH3_BASTION.y, {
      label: '孤城铁砧核心',
      hp: PVE_CH3_BASTION.maxHp,
      team: 'red',
      important: true,
    });
    bastionBallId = bas?.id ?? -1;

    spawnNextWolfWave(roster);
    spawnUnit(roster, 'minion', 52.0, 19.5);
    spawnUnit(roster, 'minion', 32.0, 26.5);
  };

  const startAct2 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    bastionBallId = -1;
    act = 'act2_kilns';
    actElapsed = 0;
    waveTimer = 5.0;
    ramsDestroyed = 0;
    kilnsSuperheated = false;
    urgentTriggered = false;
    urgentActive = false;
    urgentCompleted = false;
    urgentFailed = false;
    urgentRemain = 0;

    for (let r = 0; r < SIEGE_RAM_TRACKS.length; r += 1) {
      const trk = SIEGE_RAM_TRACKS[r];
      const ram = spawnUnit(roster, 'siegeRam', trk.spawnX, trk.spawnY, {
        label: trk.label,
        slotIndex: r,
        waypointIdx: 1,
        important: true,
      });
      if (ram) {
        const d = unitOf(trk.waypoints[1].x - ram.x, trk.waypoints[1].y - ram.y);
        ram.facingX = d.x;
        ram.facingY = d.y;
      }
    }

    const player = roster[0];
    if (player) {
      player.spawnX = 32.0;
      player.spawnY = 23.0;
      healAndChargePlayer(player, 95, 30);
    }

    if (out) {
      out.events.push({
        kind: 'phase',
        text: '第二幕：熔壕断槌 — 趁攻城槌驶入赤焰火壕用【钉锚】锁死，接【顶冲】破锚轰碎！',
        team: 'red',
      });
      if (player) {
        out.floats.push({
          x: player.x,
          y: player.y - 1.3,
          text: '第二幕 · 熔壕断槌',
          color: 0xff922b,
          scaleMul: 1.32,
        });
      }
    }
  };

  const triggerUrgentBellows = (roster: BallBody[], out: PveChapter1TickOut): void => {
    if (urgentTriggered) {
      return;
    }
    urgentTriggered = true;
    urgentActive = true;
    urgentRemain = urgentTotal;

    for (let idx = 0; idx < BELLOWS_SPOTS.length; idx += 1) {
      const sp = BELLOWS_SPOTS[idx];
      spawnUnit(roster, 'bellows', sp.x, sp.y, {
        label: sp.label,
        slotIndex: idx,
        important: true,
      });
    }

    out.events.push({
      kind: 'phase',
      text: '⚡紧急军令（28s）：拔除南翼 2 座淬火鼓风炉，令全火壕超温并削弱破城巨像！',
      team: 'blue',
    });
    const player = roster[0];
    if (player) {
      out.floats.push({
        x: player.x,
        y: player.y - 1.45,
        text: '⚡紧急：轰碎 2 座淬火鼓风炉!',
        color: 0x66d9e8,
        scaleMul: 1.28,
      });
    }
  };

  const startAct3 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    urgentActive = false;
    act = 'act3_colossus';
    actElapsed = 0;
    waveTimer = 6.5;

    bossMaxHp = urgentCompleted ? 780 : 940;
    bossPosture = bossMaxPosture;
    bossMode = 'overdriveWindup';
    bossBrokenRemain = 0;
    bossParryIcd = 0;

    const player = roster[0];
    if (player) {
      player.spawnX = 32.0;
      player.spawnY = 23.0;
      if (player.x > 46) {
        player.x = 34.0;
        player.y = 23.0;
        player.vx = 0;
        player.vy = 0;
      }
      healAndChargePlayer(player, 140, 45);
    }

    const colossus = spawnUnit(roster, 'boss', 54.0, 23.0, {
      label: '破城巨像·玄罡',
      hp: bossMaxHp,
      important: true,
    });
    bossId = colossus?.id ?? -1;

    const aimTargetX = player?.inPlay ? player.x : 34.0;
    const aimTargetY = player?.inPlay ? player.y : 23.0;
    const d = unitOf(aimTargetX - 54.0, aimTargetY - 23.0);
    bossChargeX0 = 54.0;
    bossChargeY0 = 23.0;
    bossChargeDirX = d.x;
    bossChargeDirY = d.y;
    bossChargeX1 = clamp(54.0 + d.x * 20.0, 3.2, LARGE_MAP_WIDTH - 3.2);
    bossChargeY1 = clamp(23.0 + d.y * 20.0, 3.2, LARGE_MAP_HEIGHT - 3.2);
    bossTimer = 1.45;
    if (colossus) {
      colossus.facingX = d.x;
      colossus.facingY = d.y;
    }

    spawnUnit(roster, 'minion', 48.0, 15.5);
    spawnUnit(roster, 'minion', 48.0, 30.5);

    if (out) {
      out.events.push({
        kind: 'phase',
        text: urgentCompleted
          ? '决战开启：鼓风炉已破，【破城巨像·玄罡】熔核受损（780 HP）！用【刺盾】正面弹反碾冲！'
          : '决战开启：【破城巨像·玄罡】压境（940 HP）！用【刺盾】弹反碾冲或【钉锚+顶冲】碎甲！',
        team: 'red',
      });
      if (colossus) {
        out.floats.push({
          x: colossus.x,
          y: colossus.y - 1.9,
          text: '破城玄铁巨像 · 玄罡 降临!',
          color: 0xff6b35,
          scaleMul: 1.36,
        });
      }
    }
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (!cleared) {
      return 'F';
    }
    const deaths = PVE_CH3_MAX_LIVES - livesLeft;
    if (deaths === 0 && urgentCompleted && elapsedSec <= 225) {
      return 'S';
    }
    if (deaths <= 1 && (urgentCompleted || elapsedSec <= 250)) {
      return 'A';
    }
    return 'B';
  };

  const breakColossusPosture = (
    boss: BallBody,
    player: BallBody,
    roster: BallBody[],
    out: PveChapter1TickOut,
    bannerText: string,
    bonusTrueDmg: number,
  ): void => {
    bossPosture = 0;
    bossMode = 'broken';
    bossBrokenRemain = 6.0;
    bossTimer = 6.0;
    boss.pveBossBroken = true;
    boss.pveShieldIntact = false;
    boss.vx = 0;
    boss.vy = 0;
    boss.stunRemain = 6.0;
    boss.shieldRemain = 6.0;
    boss.shieldMul = 2.25;

    const applied = Math.round(applyHpLoss(boss, bonusTrueDmg));
    if (applied > 0) {
      out.extraHits.push({
        victimId: boss.id,
        sourceId: player.id,
        victimLabel: boss.label,
        sourceLabel: player.label,
        damage: applied,
        knockback: 0,
        relSpeed: 0,
        threshold: 0,
        hitKind: 'skill',
        activeRamCrit: true,
      });
    }
    // 破防震波清扫近身杂兵
    for (let i = 1; i < roster.length; i += 1) {
      const m = roster[i];
      if (m.inPlay && m.pveRole === 'minion' && Math.hypot(m.x - boss.x, m.y - boss.y) <= 8.0) {
        applyHpLoss(m, m.hp + 20);
      }
    }
    healAndChargePlayer(player, 36, 28);
    out.floats.push({
      x: boss.x,
      y: boss.y - 1.9,
      text: `${bannerText} 巨像破防 6s (×2.25)!`,
      color: 0xffe066,
      scaleMul: 1.42,
    });
    out.events.push({
      kind: 'score',
      text: '破城巨像核心崩裂！6 秒内承受 ×2.25 伤害，全力轰击！',
      team: 'red',
    });
  };

  return {
    reset(roster) {
      metas.clear();
      for (let i = 1; i < roster.length; i += 1) {
        clearSlot(roster[i]);
      }
      kills = 0;
      combo = 0;
      maxCombo = 0;
      comboDecayRemain = 0;
      livesLeft = PVE_CH3_MAX_LIVES;
      playerRespawnRemain = 0;
      forgeToastIcd = 0;
      cleared = false;
      failed = false;
      bossId = -1;

      const player = roster[0];
      if (player) {
        player.hero = 'nail';
        player.label = '钉壳';
        player.team = 'red';
        player.pveRole = undefined;
        player.maxHp = PVE_CH3_PLAYER_MAX_HP;
        player.hp = PVE_CH3_PLAYER_MAX_HP;
        player.x = 37.5;
        player.y = 23.0;
        player.spawnX = 37.5;
        player.spawnY = 23.0;
        player.vx = 0;
        player.vy = 0;
        player.facingX = 1;
        player.facingY = 0;
        player.inPlay = true;
        player.pveThornRefund = false;
        player.pveLastParriedId = -1;
        clearNailAnchor(player.id);
      }

      setupAct1(roster);
    },

    gateBarrierX() {
      return null;
    },

    respawnRemainOf() {
      return playerRespawnRemain;
    },

    debugForceAct(roster, nextAct) {
      if (nextAct === 'act1_anvil') {
        for (let i = 1; i < roster.length; i += 1) {
          clearSlot(roster[i]);
        }
        setupAct1(roster);
      } else if (nextAct === 'act2_kilns') {
        startAct2(roster);
      } else if (nextAct === 'act3_colossus') {
        startAct3(roster);
      }
    },

    tick(roster, rawDt, frameHits, _elapsedSec) {
      const dt = Math.max(0, Math.min(rawDt, 0.1));
      const out: PveChapter1TickOut = {
        extraHits: [],
        knockouts: [],
        floats: [],
        events: [],
        playerDied: false,
        finished: null,
        finishReason: '',
      };
      if (cleared || failed || roster.length === 0) {
        return out;
      }

      const player = roster[0];
      actElapsed += dt;
      waveTimer -= dt;
      if (forgeToastIcd > 0) {
        forgeToastIcd = Math.max(0, forgeToastIcd - dt);
      }
      if (bossParryIcd > 0) {
        bossParryIcd = Math.max(0, bossParryIcd - dt);
      }

      const parriedTargetThisFrame = player.pveLastParriedId ?? -1;
      player.pveLastParriedId = -1;

      if (comboDecayRemain > 0) {
        comboDecayRemain = Math.max(0, comboDecayRemain - dt);
        if (comboDecayRemain <= 0) {
          combo = 0;
        }
      }

      // ================= 1. 玩家阵亡与战旗重整判定 =================
      if (player.inPlay && player.hp <= 0) {
        player.inPlay = false;
        player.vx = 0;
        player.vy = 0;
        player.pveLastParriedId = -1;
        out.playerDied = true;
        livesLeft = Math.max(0, livesLeft - 1);
        combo = 0;
        if (livesLeft <= 0) {
          failed = true;
          out.finished = 'lose';
          out.finishReason = '玄甲孤城失守（3 面战旗耗尽）';
          return out;
        }
        playerRespawnRemain = 3.2;
        out.events.push({
          kind: 'knockout',
          text: `重甲受损重整！剩余战旗 ${livesLeft} 面`,
          team: 'blue',
        });
      } else if (!player.inPlay && playerRespawnRemain > 0) {
        playerRespawnRemain = Math.max(0, playerRespawnRemain - dt);
        if (playerRespawnRemain <= 0) {
          player.inPlay = true;
          player.hp = player.maxHp;
          player.x = player.spawnX;
          player.y = player.spawnY;
          player.vx = 0;
          player.vy = 0;
          player.stunRemain = 0;
          player.silenceRemain = 0;
          player.pinRemain = 0;
          player.invincibleRemain = 2.2;
          out.floats.push({
            x: player.x,
            y: player.y - 1.2,
            text: '披甲再战!',
            color: 0xffe066,
            scaleMul: 1.2,
          });
        }
      }

      // ================= 2. 第二/三幕：赤焰熔铁火壕与【1·甲垒】「熔火淬甲」联动 =================
      if (act === 'act2_kilns' || act === 'act3_colossus') {
        if (player.inPlay) {
          const inPlayerKiln = PVE_CH3_BASE_KILNS.some(
            (k) => Math.hypot(player.x - k.x, player.y - k.y) <= k.radius + 0.35,
          );
          if (inPlayerKiln) {
            if (player.armorRemain > 0) {
              // 钉壳特质：开启【1·甲垒】踏入熔铁火壕不仅免疫灼烧，还触发「熔火淬甲」加速、回血与蓄必杀！
              player.potionSpeedRemain = Math.max(player.potionSpeedRemain, 0.55);
              healAndChargePlayer(player, 11 * dt, 10 * dt);
              if (forgeToastIcd <= 0) {
                forgeToastIcd = 3.5;
                out.floats.push({
                  x: player.x,
                  y: player.y - 1.35,
                  text: '🔥熔火淬甲 · 极速蓄能!',
                  color: 0xffbe0b,
                  scaleMul: 1.22,
                });
              }
            } else if (player.invincibleRemain <= 0) {
              applyHpLoss(player, 3.5 * dt);
            }
          }
        }

        // 敌方普通工兵踏入赤焰火壕持续受熔岩灼烧
        for (let i = 1; i < roster.length; i += 1) {
          const m = roster[i];
          if (!m.inPlay || m.pveRole !== 'minion') {
            continue;
          }
          if (PVE_CH3_BASE_KILNS.some((k) => Math.hypot(m.x - k.x, m.y - k.y) <= k.radius)) {
            applyHpLoss(m, 20 * dt);
          }
        }
      }

      const anchors = listNailAnchors();

      // ================= 3. 第一幕：孤城铁砧迎锋 · 【2·刺盾】弹反与【4·钉锚】绊马截停 =================
      if (act === 'act1_anvil') {
        const bastion = roster.find((u) => u.id === bastionBallId && u.inPlay);
        if (bastion) {
          bastion.x = PVE_CH3_BASTION.x;
          bastion.y = PVE_CH3_BASTION.y;
          bastion.vx = 0;
          bastion.vy = 0;

          const nearBastion =
            player.inPlay &&
            Math.hypot(player.x - PVE_CH3_BASTION.x, player.y - PVE_CH3_BASTION.y) <= PVE_CH3_BASTION.radius + 1.6;
          bastionFortified = Boolean(nearBastion && player.armorRemain > 0);

          if (bastionRepairRemain > 0) {
            bastionRepairRemain = Math.max(0, bastionRepairRemain - dt);
            bastionHp = Math.min(
              PVE_CH3_BASTION.maxHp,
              bastionHp + (PVE_CH3_BASTION.maxHp * 0.6 * dt) / 3.2,
            );
          } else if (bastionFortified) {
            bastionHp = Math.min(PVE_CH3_BASTION.maxHp, bastionHp + 20 * dt);
          }
          bastion.hp = Math.max(1, bastionHp);
        }

        for (let i = 1; i < roster.length; i += 1) {
          const w = roster[i];
          if (!w.inPlay || w.pveRole !== 'wolfChariot' || w.hp <= 0) {
            continue;
          }
          const meta = metas.get(w.id);
          if (!meta) {
            continue;
          }

          // 检测是否刚被【4·钉锚】定身或踩中地面铁锚路障 -> 立刻绊马破甲！
          const hitAnchor = anchors.find(
            (a) => Math.hypot(w.x - a.x, w.y - a.y) <= w.radius + a.radius + 0.6,
          );
          const anchorHitInFrame = frameHits.some(
            (h) => h.victimId === w.id && h.sourceId === player.id && h.hitKind === 'skill' && w.pinRemain <= 0 && hitAnchor,
          );
          if (
            meta.wolfPhase !== 'stagger' &&
            (w.pinRemain > 0 || Boolean(hitAnchor) || anchorHitInFrame)
          ) {
            if (hitAnchor) {
              clearNailAnchor(hitAnchor.ownerId);
              applyPin(w, 1.5, 'red');
            }
            meta.wolfPhase = 'stagger';
            meta.phaseTimer = 2.6;
            w.vx = 0;
            w.vy = 0;
            w.pveShieldIntact = false;
            w.stunRemain = Math.max(w.stunRemain, 2.2);
            w.shieldRemain = 2.6;
            w.shieldMul = 2.0;
            spawnNailBurst({
              kind: 'pinShatter',
              ownerId: player.id,
              x: w.x,
              y: w.y,
              dirX: -meta.chargeDirX,
              dirY: -meta.chargeDirY,
              remain: 0.42,
              life: 0.42,
            });
            out.floats.push({
              x: w.x,
              y: w.y - 1.35,
              text: '⚓铁锚绊马! 破甲 ×2.0!',
              color: 0xffe066,
              scaleMul: 1.26,
            });
          }

          if (meta.wolfPhase === 'stagger') {
            meta.phaseTimer -= dt;
            w.pveShieldIntact = false;
            w.shieldRemain = Math.max(w.shieldRemain, 0.2);
            w.shieldMul = 2.0;
            if (meta.phaseTimer <= 0) {
              meta.wolfPhase = 'approach';
              meta.phaseTimer = 1.1;
            }
            continue;
          }

          if (meta.wolfPhase === 'approach') {
            w.pveShieldIntact = true;
            w.shieldRemain = 0.25;
            w.shieldMul = 0.55;
            const outVec = unitOf(w.x - PVE_CH3_BASTION.x, w.y - PVE_CH3_BASTION.y);
            const targetDist = 17.5;
            const tx = clamp(PVE_CH3_BASTION.x + outVec.x * targetDist, 4.0, LARGE_MAP_WIDTH - 4.0);
            const ty = clamp(PVE_CH3_BASTION.y + outVec.y * targetDist, 4.0, LARGE_MAP_HEIGHT - 4.0);
            const mv = unitOf(tx - w.x, ty - w.y);
            if (mv.dist > 1.2 && meta.phaseTimer > 0) {
              w.vx = mv.x * 6.0;
              w.vy = mv.y * 6.0;
              w.facingX = -outVec.x;
              w.facingY = -outVec.y;
              meta.phaseTimer -= dt;
            } else {
              w.vx = 0;
              w.vy = 0;
              const aim = unitOf(PVE_CH3_BASTION.x - w.x, PVE_CH3_BASTION.y - w.y);
              meta.wolfPhase = 'windup';
              meta.phaseTimer = 1.35;
              meta.chargeX0 = w.x;
              meta.chargeY0 = w.y;
              meta.chargeX1 = PVE_CH3_BASTION.x;
              meta.chargeY1 = PVE_CH3_BASTION.y;
              meta.chargeDirX = aim.x;
              meta.chargeDirY = aim.y;
              w.facingX = aim.x;
              w.facingY = aim.y;
            }
            continue;
          }

          if (meta.wolfPhase === 'windup') {
            w.pveShieldIntact = true;
            w.shieldRemain = 0.25;
            w.shieldMul = 0.45;
            w.vx *= 0.8;
            w.vy *= 0.8;
            w.facingX = meta.chargeDirX;
            w.facingY = meta.chargeDirY;
            meta.phaseTimer -= dt;
            if (meta.phaseTimer <= 0) {
              meta.wolfPhase = 'charging';
              meta.phaseTimer = 1.85;
              w.allowOverCap = true;
              w.vx = meta.chargeDirX * 11.6;
              w.vy = meta.chargeDirY * 11.6;
            }
            continue;
          }

          if (meta.wolfPhase === 'charging') {
            w.pveShieldIntact = true;
            w.shieldRemain = 0.25;
            w.shieldMul = 0.35;
            w.allowOverCap = true;
            w.vx = meta.chargeDirX * 11.6;
            w.vy = meta.chargeDirY * 11.6;
            w.facingX = meta.chargeDirX;
            w.facingY = meta.chargeDirY;
            meta.phaseTimer -= dt;

            // 1) 检测玩家【2·刺盾】正面弹反（包含本帧碰撞刚触发过 applyNailReflect 或进入贴身弹反圈）
            const distPlayer = player.inPlay ? Math.hypot(w.x - player.x, w.y - player.y) : 999;
            const reflectedInPhysics = parriedTargetThisFrame === w.id;
            const activeParryTouch =
              player.inPlay &&
              player.reflectArmed &&
              player.reflectRemain > 0 &&
              distPlayer <= player.radius + w.radius + 0.65;

            if (reflectedInPhysics || activeParryTouch) {
              if (activeParryTouch) {
                clearReflect(player);
                openActiveRam(player);
                spawnNailBurst({
                  kind: 'thornCounter',
                  ownerId: player.id,
                  x0: player.x,
                  y0: player.y,
                  x1: w.x,
                  y1: w.y,
                  heavy: true,
                  remain: 0.45,
                  life: 0.45,
                });
              }
              parriesCount += 1;
              player.pveThornRefund = true;
              w.pveShieldIntact = false;
              w.shieldMul = 1;
              w.shieldRemain = 0;
              w.pveTumbleRemain = 0.85;
              w.vx = -meta.chargeDirX * 12.0;
              w.vy = -meta.chargeDirY * 12.0;
              const parryDmg = Math.round(applyHpLoss(w, w.hp + 25));
              out.extraHits.push({
                victimId: w.id,
                sourceId: player.id,
                victimLabel: w.label,
                sourceLabel: player.label,
                damage: Math.max(115, parryDmg),
                knockback: 12,
                relSpeed: 12,
                threshold: 0,
                hitKind: 'skill',
                activeRamCrit: true,
              });
              // 弹反飞出的狼骑残骸顺带震碎沿途黑曜工兵
              for (let mIdx = 1; mIdx < roster.length; mIdx += 1) {
                const m = roster[mIdx];
                if (m.inPlay && m.pveRole === 'minion' && Math.hypot(m.x - w.x, m.y - w.y) <= 4.5) {
                  applyHpLoss(m, m.hp + 15);
                }
              }
              healAndChargePlayer(player, 20, 24);
              out.floats.push({
                x: w.x,
                y: w.y - 1.4,
                text: '🛡️刺盾弹反秒崩!',
                color: 0xffe066,
                scaleMul: 1.38,
              });
              continue;
            }

            // 2) 检测玩家开启【1·甲垒】+【3·顶冲】正面硬顶破冲
            const armoredRamClash =
              player.inPlay &&
              (player.armorRemain > 0 || player.suppressCombat || player.activeRamRemain > 0) &&
              distPlayer <= player.radius + w.radius + 0.55 &&
              (player.suppressCombat || player.activeRamRemain > 0);
            if (armoredRamClash) {
              meta.wolfPhase = 'stagger';
              meta.phaseTimer = 2.6;
              w.pveShieldIntact = false;
              w.shieldMul = 2.0;
              w.shieldRemain = 2.6;
              w.stunRemain = 2.2;
              w.vx = -meta.chargeDirX * 5.0;
              w.vy = -meta.chargeDirY * 5.0;
              const clashDmg = Math.round(applyHpLoss(w, 72));
              if (clashDmg > 0) {
                out.extraHits.push({
                  victimId: w.id,
                  sourceId: player.id,
                  victimLabel: w.label,
                  sourceLabel: player.label,
                  damage: clashDmg,
                  knockback: 6,
                  relSpeed: 10,
                  threshold: 0,
                  hitKind: 'skill',
                });
              }
              out.floats.push({
                x: w.x,
                y: w.y - 1.3,
                text: '💥顶冲破锋! 易伤 ×2.0!',
                color: 0xffbe0b,
                scaleMul: 1.24,
              });
              continue;
            }

            // 3) 狼骑冲抵中央孤城铁砧核心 -> 撞击铁砧扣血并弹回重新蓄力（不算击破）
            const distBastion = Math.hypot(w.x - PVE_CH3_BASTION.x, w.y - PVE_CH3_BASTION.y);
            if (distBastion <= PVE_CH3_BASTION.radius * 0.72 || meta.phaseTimer <= 0) {
              if (distBastion <= PVE_CH3_BASTION.radius * 0.78 && bastionRepairRemain <= 0) {
                const bastionLoss = bastionFortified ? 18 : 48;
                bastionHp -= bastionLoss;
                if (bastionHp <= 1) {
                  bastionHp = 12;
                  bastionRepairRemain = 3.2;
                  out.floats.push({
                    x: PVE_CH3_BASTION.x,
                    y: PVE_CH3_BASTION.y - 1.7,
                    text: '铁砧护罩过载 · 自修 3s!',
                    color: 0xff6b6b,
                    scaleMul: 1.24,
                  });
                } else {
                  out.floats.push({
                    x: PVE_CH3_BASTION.x,
                    y: PVE_CH3_BASTION.y - 1.5,
                    text: bastionFortified ? `甲垒护城 -${bastionLoss}` : `铁砧受创 -${bastionLoss}!`,
                    color: bastionFortified ? 0xffd43b : 0xff6b6b,
                    scaleMul: 1.15,
                  });
                }
              }
              meta.wolfPhase = 'approach';
              meta.phaseTimer = 1.25;
              w.vx = -meta.chargeDirX * 6.5;
              w.vy = -meta.chargeDirY * 6.5;
            }
          }
        }
      }

      // ================= 4. 第二幕：赤焰火壕【4·钉锚】锁车烧脆 & 【3·顶冲】破锚巨爆 =================
      if (act === 'act2_kilns') {
        if (urgentActive) {
          urgentRemain = Math.max(0, urgentRemain - dt);
          const bellowsLeft = roster.filter((u) => u.inPlay && u.pveRole === 'bellows' && u.hp > 0).length;
          if (bellowsLeft === 0) {
            urgentActive = false;
            urgentCompleted = true;
            kilnsSuperheated = true;
            healAndChargePlayer(player, 90, 100);
            out.events.push({
              kind: 'score',
              text: '★ 紧急军令完成！双鼓风炉已毁：全火壕超温、充满必杀，且破城巨像熔核受损！',
              team: 'red',
            });
            out.floats.push({
              x: player.x,
              y: player.y - 1.5,
              text: '★全火壕超温 & 必杀已满!',
              color: 0xffe066,
              scaleMul: 1.34,
            });
          } else if (urgentRemain <= 0) {
            urgentActive = false;
            urgentFailed = true;
            for (let i = 1; i < roster.length; i += 1) {
              if (roster[i].inPlay && roster[i].pveRole === 'bellows') {
                clearSlot(roster[i]);
              }
            }
            out.events.push({
              kind: 'phase',
              text: '紧急军令超时：淬火鼓风炉撤离，破城巨像保留满额玄铁重甲！',
              team: 'blue',
            });
          }
        }

        for (let i = 1; i < roster.length; i += 1) {
          const ram = roster[i];
          if (!ram.inPlay || ram.pveRole !== 'siegeRam' || ram.hp <= 0) {
            continue;
          }
          const meta = metas.get(ram.id);
          if (!meta) {
            continue;
          }
          if (meta.shatterIcd > 0) {
            meta.shatterIcd = Math.max(0, meta.shatterIcd - dt);
          }

          const trk = SIEGE_RAM_TRACKS[meta.slotIndex % SIEGE_RAM_TRACKS.length];
          const kiln = PVE_CH3_BASE_KILNS[trk.kilnIdx];
          const triggerPad = kilnsSuperheated ? 0.95 : 0.65;
          const inKiln = Math.hypot(ram.x - kiln.x, ram.y - kiln.y) <= kiln.radius + triggerPad;
          ram.pveChargeRatio = inKiln || meta.superheatedRemain > 0 ? 1 : 0;

          // 检查是否在火壕内被【4·钉锚 / 5·铁壁撼地】定身，或踩中火壕内的地面铁锚路障
          const kilnAnchor = inKiln
            ? anchors.find((a) => Math.hypot(ram.x - a.x, ram.y - a.y) <= ram.radius + a.radius + 0.65)
            : undefined;

          if (inKiln && meta.superheatedRemain <= 0 && (ram.pinRemain > 0 || Boolean(kilnAnchor))) {
            if (kilnAnchor) {
              clearNailAnchor(kilnAnchor.ownerId);
              applyPin(ram, 2.0, 'red');
            }
            meta.superheatedRemain = 5.8;
            ram.pveShieldIntact = false;
            ram.vx = 0;
            ram.vy = 0;
            ram.stunRemain = Math.max(ram.stunRemain, 3.8);
            ram.shieldRemain = 5.8;
            ram.shieldMul = 2.4;

            const kilnBlastRaw = kilnsSuperheated ? 110 : urgentActive ? 68 : 88;
            const kilnApplied = Math.round(applyHpLoss(ram, kilnBlastRaw / 2.4));
            // 注：刚设了 shieldMul=2.4，直接结算固定熔火灼穿真伤
            const extraBurn = Math.max(0, kilnBlastRaw - kilnApplied);
            if (extraBurn > 0 && ram.hp > 1) {
              ram.hp = Math.max(1, ram.hp - extraBurn);
            }
            out.extraHits.push({
              victimId: ram.id,
              sourceId: player.id,
              victimLabel: ram.label,
              sourceLabel: '赤焰火壕',
              damage: kilnBlastRaw,
              knockback: 0,
              relSpeed: 0,
              threshold: 0,
              hitKind: 'skill',
              activeRamCrit: true,
            });
            out.floats.push({
              x: ram.x,
              y: ram.y - 1.5,
              text: '🔥钉锁火壕! 熔火脆化 ×2.4!',
              color: 0xff922b,
              scaleMul: 1.32,
            });
          }

          if (meta.superheatedRemain > 0) {
            meta.superheatedRemain = Math.max(0, meta.superheatedRemain - dt);
            ram.pveShieldIntact = false;
            ram.shieldRemain = Math.max(0.2, meta.superheatedRemain);
            ram.shieldMul = 2.4;
            ram.vx *= 0.5;
            ram.vy *= 0.5;

            // 检测玩家【3·顶冲】或破锚重击命中已烧脆的攻城槌 -> 触发「破锚巨爆」直接轰穿！
            const distP = player.inPlay ? Math.hypot(ram.x - player.x, ram.y - player.y) : 999;
            const ramDashTouch =
              player.inPlay &&
              (player.suppressCombat || player.activeRamRemain > 0 || ram.pinShattered) &&
              (distP <= player.radius + ram.radius + 0.65 ||
                frameHits.some((h) => h.victimId === ram.id && h.sourceId === player.id));

            if (ramDashTouch && meta.shatterIcd <= 0) {
              meta.shatterIcd = 1.2;
              const detonateDmg = kilnsSuperheated ? 155 : 125;
              ram.hp = Math.max(0, ram.hp - detonateDmg);
              spawnNailBurst({
                kind: 'pinShatter',
                ownerId: player.id,
                x: ram.x,
                y: ram.y,
                dirX: player.facingX,
                dirY: player.facingY,
                remain: 0.48,
                life: 0.48,
              });
              out.extraHits.push({
                victimId: ram.id,
                sourceId: player.id,
                victimLabel: ram.label,
                sourceLabel: player.label,
                damage: detonateDmg,
                knockback: 8,
                relSpeed: 12,
                threshold: 0,
                hitKind: 'skill',
                activeRamCrit: true,
              });
              out.floats.push({
                x: ram.x,
                y: ram.y - 1.55,
                text: `💥破锚巨爆 -${detonateDmg}!`,
                color: 0xffe066,
                scaleMul: 1.38,
              });
            }
            continue;
          }

          // 未在火壕内被钉锁时：寒铁重甲减伤 75%，沿铁轨巡航往返
          ram.pveShieldIntact = true;
          ram.shieldRemain = 0.25;
          ram.shieldMul = inKiln ? 0.65 : 0.25;

          const wp = trk.waypoints[meta.waypointIdx % trk.waypoints.length];
          const mv = unitOf(wp.x - ram.x, wp.y - ram.y);
          if (mv.dist <= 1.2) {
            meta.waypointIdx = (meta.waypointIdx + 1) % trk.waypoints.length;
          } else if (ram.stunRemain <= 0 && ram.pinRemain <= 0) {
            const spd = inKiln ? 3.5 : 4.6;
            ram.vx = mv.x * spd;
            ram.vy = mv.y * spd;
            ram.facingX = mv.x;
            ram.facingY = mv.y;
          }
        }
      }

      // ================= 5. 第三幕：破城玄铁巨像 · 玄罡（刺盾硬撼弹反 & 甲垒抗震 & 钉锚破核） =================
      if (act === 'act3_colossus') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay && u.hp > 0);
        if (boss) {
          if (bossBrokenRemain > 0) {
            bossBrokenRemain = Math.max(0, bossBrokenRemain - dt);
            boss.pveBossBroken = true;
            boss.pveShieldIntact = false;
            boss.shieldRemain = Math.max(0.2, bossBrokenRemain);
            boss.shieldMul = 2.25;
            boss.vx *= 0.65;
            boss.vy *= 0.65;

            if (bossBrokenRemain <= 0) {
              boss.pveBossBroken = false;
              boss.pveShieldIntact = true;
              boss.shieldMul = 0.32;
              boss.shieldRemain = 0.3;
              bossPosture = bossMaxPosture;
              bossMode = 'stalk';
              bossTimer = 2.0;
              out.floats.push({
                x: boss.x,
                y: boss.y - 1.8,
                text: '玄铁重甲重铸!',
                color: 0xff922b,
                scaleMul: 1.2,
              });
            }
          } else {
            boss.pveBossBroken = false;
            boss.pveShieldIntact = bossMode !== 'ventWindow';
            boss.shieldRemain = 0.3;
            boss.shieldMul = bossMode === 'ventWindow' ? 0.75 : 0.32;
            bossTimer -= dt;

            // 任意时刻：若巨像被【4·钉锚 / 5·铁壁撼地】定身 + 【3·顶冲】破锚连携命中 -> 大幅削减架势！
            const distPlayer = player.inPlay ? Math.hypot(boss.x - player.x, boss.y - player.y) : 999;
            const bossHitAnchor = anchors.find(
              (a) => Math.hypot(boss.x - a.x, boss.y - a.y) <= boss.radius + a.radius + 0.65,
            );
            if (bossHitAnchor) {
              clearNailAnchor(bossHitAnchor.ownerId);
              applyPin(boss, 1.4, 'red');
              bossPosture = Math.max(0, bossPosture - 35);
              out.floats.push({
                x: boss.x,
                y: boss.y - 1.7,
                text: '⚓铁锚锁足 · 架势 -35!',
                color: 0xffe066,
                scaleMul: 1.24,
              });
              if (bossMode === 'overdriveCharge') {
                bossMode = 'ventWindow';
                bossTimer = 2.2;
                boss.vx = 0;
                boss.vy = 0;
              }
            }

            if (
              boss.pinRemain > 0 &&
              player.inPlay &&
              (player.suppressCombat || player.activeRamRemain > 0 || boss.pinShattered) &&
              (distPlayer <= player.radius + boss.radius + 0.7 ||
                frameHits.some((h) => h.victimId === boss.id && h.sourceId === player.id)) &&
              bossParryIcd <= 0
            ) {
              bossParryIcd = 0.9;
              bossPosture = Math.max(0, bossPosture - 60);
              spawnNailBurst({
                kind: 'pinShatter',
                ownerId: player.id,
                x: boss.x,
                y: boss.y,
                dirX: player.facingX,
                dirY: player.facingY,
                remain: 0.48,
                life: 0.48,
              });
              if (bossPosture <= 0) {
                breakColossusPosture(boss, player, roster, out, '💥钉锚顶冲碎甲!', 85);
              } else {
                out.floats.push({
                  x: boss.x,
                  y: boss.y - 1.75,
                  text: '💥破锚重击 · 架势 -60!',
                  color: 0xffe066,
                  scaleMul: 1.3,
                });
              }
            }

            if (bossBrokenRemain <= 0) {
              if (bossMode === 'stalk') {
                if (player.inPlay) {
                  const mv = unitOf(player.x - boss.x, player.y - boss.y);
                  boss.vx = mv.x * 3.8;
                  boss.vy = mv.y * 3.8;
                  boss.facingX = mv.x;
                  boss.facingY = mv.y;
                }
                if (bossTimer <= 0) {
                  const aimX = player.inPlay ? player.x : 42.0;
                  const aimY = player.inPlay ? player.y : 23.0;
                  const d = unitOf(aimX - boss.x, aimY - boss.y);
                  bossMode = 'overdriveWindup';
                  bossTimer = 1.35;
                  bossChargeX0 = boss.x;
                  bossChargeY0 = boss.y;
                  bossChargeDirX = d.x;
                  bossChargeDirY = d.y;
                  bossChargeX1 = clamp(boss.x + d.x * 20.0, 3.2, LARGE_MAP_WIDTH - 3.2);
                  bossChargeY1 = clamp(boss.y + d.y * 20.0, 3.2, LARGE_MAP_HEIGHT - 3.2);
                  boss.vx = 0;
                  boss.vy = 0;
                  boss.facingX = d.x;
                  boss.facingY = d.y;
                }
              } else if (bossMode === 'overdriveWindup') {
                boss.vx *= 0.7;
                boss.vy *= 0.7;
                boss.facingX = bossChargeDirX;
                boss.facingY = bossChargeDirY;
                if (bossTimer <= 0) {
                  bossMode = 'overdriveCharge';
                  bossTimer = 1.35;
                  boss.allowOverCap = true;
                  boss.vx = bossChargeDirX * 12.4;
                  boss.vy = bossChargeDirY * 12.4;
                }
              } else if (bossMode === 'overdriveCharge') {
                boss.allowOverCap = true;
                boss.vx = bossChargeDirX * 12.4;
                boss.vy = bossChargeDirY * 12.4;
                boss.facingX = bossChargeDirX;
                boss.facingY = bossChargeDirY;

                // 检测玩家【2·刺盾】正面硬撼弹反巨像！
                const reflectedInPhysics = parriedTargetThisFrame === boss.id;
                const activeParryTouch =
                  player.inPlay &&
                  player.reflectArmed &&
                  player.reflectRemain > 0 &&
                  distPlayer <= player.radius + boss.radius + 0.75;

                if ((reflectedInPhysics || activeParryTouch) && bossParryIcd <= 0) {
                  bossParryIcd = 1.0;
                  if (activeParryTouch) {
                    clearReflect(player);
                    openActiveRam(player);
                    spawnNailBurst({
                      kind: 'thornCounter',
                      ownerId: player.id,
                      x0: player.x,
                      y0: player.y,
                      x1: boss.x,
                      y1: boss.y,
                      heavy: true,
                      remain: 0.5,
                      life: 0.5,
                    });
                  }
                  // 披【1·甲垒】同步【2·刺盾】弹反 -> 「玄铁双绝弹反」一击直接打空 100 架势破防！
                  player.pveThornRefund = true;
                  const dualFortressParry = player.armorRemain > 0;
                  const postureBreakAmt = dualFortressParry ? 100 : 65;
                  bossPosture = Math.max(0, bossPosture - postureBreakAmt);
                  boss.vx = -bossChargeDirX * 4.5;
                  boss.vy = -bossChargeDirY * 4.5;

                  if (bossPosture <= 0) {
                    breakColossusPosture(
                      boss,
                      player,
                      roster,
                      out,
                      dualFortressParry ? '🛡️甲垒+刺盾·双绝弹反!' : '🛡️刺盾硬撼弹反!',
                      dualFortressParry ? 105 : 75,
                    );
                  } else {
                    bossMode = 'ventWindow';
                    bossTimer = 2.3;
                    const counterDmg = Math.round(applyHpLoss(boss, 58 / 0.32));
                    if (counterDmg > 0) {
                      out.extraHits.push({
                        victimId: boss.id,
                        sourceId: player.id,
                        victimLabel: boss.label,
                        sourceLabel: player.label,
                        damage: counterDmg,
                        knockback: 6,
                        relSpeed: 12,
                        threshold: 0,
                        hitKind: 'skill',
                        activeRamCrit: true,
                      });
                    }
                    healAndChargePlayer(player, 22, 22);
                    out.floats.push({
                      x: boss.x,
                      y: boss.y - 1.8,
                      text: `🛡️刺盾硬撼! 架势 -${postureBreakAmt}!`,
                      color: 0xffe066,
                      scaleMul: 1.36,
                    });
                  }
                } else if (
                  player.inPlay &&
                  player.invincibleRemain <= 0 &&
                  distPlayer <= player.radius + boss.radius + 0.35 &&
                  bossParryIcd <= 0
                ) {
                  bossParryIcd = 0.9;
                  const rawCrush = player.armorRemain > 0 ? 16 : 42;
                  const taken = Math.round(applyHpLoss(player, rawCrush));
                  player.vx += bossChargeDirX * 7.5 + -bossChargeDirY * 3.5;
                  player.vy += bossChargeDirY * 7.5 + bossChargeDirX * 3.5;
                  if (taken > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: boss.id,
                      victimLabel: player.label,
                      sourceLabel: boss.label,
                      damage: taken,
                      knockback: 7.5,
                      relSpeed: 12,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                }

                if (
                  bossMode === 'overdriveCharge' &&
                  (bossTimer <= 0 ||
                    boss.x <= 3.6 ||
                    boss.x >= LARGE_MAP_WIDTH - 3.6 ||
                    boss.y <= 3.6 ||
                    boss.y >= LARGE_MAP_HEIGHT - 3.6)
                ) {
                  bossMode = 'stompWindup';
                  bossTimer = 1.25;
                  boss.vx = 0;
                  boss.vy = 0;
                }
              } else if (bossMode === 'stompWindup') {
                boss.vx = 0;
                boss.vy = 0;
                if (bossTimer <= 0) {
                  // 熔炉重踏落地：若玩家开着【1·甲垒】在圈内硬抗，触发重甲抗震反冲 -45 架势！
                  if (player.inPlay && distPlayer <= 6.4) {
                    if (player.armorRemain > 0) {
                      bossPosture = Math.max(0, bossPosture - 45);
                      spawnNailBurst({
                        kind: 'armorForge',
                        ownerId: player.id,
                        x: player.x,
                        y: player.y,
                        remain: 0.4,
                        life: 0.4,
                      });
                      if (bossPosture <= 0) {
                        breakColossusPosture(boss, player, roster, out, '🛡️甲垒抗震崩甲!', 80);
                      } else {
                        out.floats.push({
                          x: boss.x,
                          y: boss.y - 1.75,
                          text: '🛡️甲垒抗震反冲 · 架势 -45!',
                          color: 0xffe066,
                          scaleMul: 1.28,
                        });
                      }
                    } else if (player.invincibleRemain <= 0) {
                      const stompTaken = Math.round(applyHpLoss(player, 34));
                      const push = unitOf(player.x - boss.x, player.y - boss.y);
                      player.vx += push.x * 8.0;
                      player.vy += push.y * 8.0;
                      if (stompTaken > 0) {
                        out.extraHits.push({
                          victimId: player.id,
                          sourceId: boss.id,
                          victimLabel: player.label,
                          sourceLabel: boss.label,
                          damage: stompTaken,
                          knockback: 8,
                          relSpeed: 8,
                          threshold: 0,
                          hitKind: 'skill',
                        });
                      }
                    }
                  }
                  if (bossBrokenRemain <= 0) {
                    bossMode = 'ventWindow';
                    bossTimer = 2.2;
                  }
                }
              } else if (bossMode === 'ventWindow') {
                boss.vx *= 0.7;
                boss.vy *= 0.7;
                if (bossTimer <= 0) {
                  bossMode = 'stalk';
                  bossTimer = 2.1;
                }
              }
            }
          }
        }
      }

      // ================= 6. 普通黑曜工兵简单追击 AI 与定期增援 =================
      for (let i = 1; i < roster.length; i += 1) {
        const m = roster[i];
        if (!m.inPlay || m.pveRole !== 'minion' || m.hp <= 0) {
          continue;
        }
        if ((m.pveTumbleRemain ?? 0) > 0) {
          m.pveTumbleRemain = Math.max(0, (m.pveTumbleRemain ?? 0) - dt);
          continue;
        }
        if (m.stunRemain > 0 || m.pinRemain > 0) {
          continue;
        }
        const targetX =
          act === 'act1_anvil' && (!player.inPlay || Math.hypot(player.x - m.x, player.y - m.y) > 12)
            ? PVE_CH3_BASTION.x
            : player.x;
        const targetY =
          act === 'act1_anvil' && (!player.inPlay || Math.hypot(player.x - m.x, player.y - m.y) > 12)
            ? PVE_CH3_BASTION.y
            : player.y;
        const mv = unitOf(targetX - m.x, targetY - m.y);
        m.vx = mv.x * 3.7;
        m.vy = mv.y * 3.7;
        m.facingX = mv.x;
        m.facingY = mv.y;
      }

      if (waveTimer <= 0) {
        const liveMinions = roster.filter((u) => u.inPlay && u.pveRole === 'minion').length;
        if (act === 'act1_anvil') {
          waveTimer = 5.5;
          if (liveMinions < 4) {
            const ang = actElapsed * 1.3;
            spawnUnit(
              roster,
              'minion',
              PVE_CH3_BASTION.x + Math.cos(ang) * 18,
              PVE_CH3_BASTION.y + Math.sin(ang) * 14,
            );
          }
        } else if (act === 'act2_kilns') {
          waveTimer = 6.2;
          if (liveMinions < 4) {
            const k = PVE_CH3_BASE_KILNS[Math.floor(actElapsed) % PVE_CH3_BASE_KILNS.length];
            spawnUnit(roster, 'minion', k.x + 5.2, k.y);
          }
        } else if (act === 'act3_colossus') {
          waveTimer = 7.5;
          const boss = roster.find((u) => u.id === bossId && u.inPlay);
          if (boss && liveMinions < 3) {
            spawnUnit(roster, 'minion', boss.x + 3.5, clamp(boss.y + 4.5, 4, LARGE_MAP_HEIGHT - 4));
          }
        }
      }

      // ================= 7. 结算全部阵亡敌军、阶段推进与通关胜利 =================
      for (let i = 1; i < roster.length; i += 1) {
        const u = roster[i];
        if (!u.inPlay || u.team === 'red' || u.hp > 0) {
          continue;
        }
        const role = u.pveRole ?? 'minion';
        const ux = u.x;
        const uy = u.y;
        const uLabel = u.label;
        clearSlot(u);
        bumpCombo(1);

        out.knockouts.push({
          victimId: u.id,
          victimLabel: uLabel,
          victimTeam: 'blue',
          x: ux,
          y: uy,
          sourceId: player.id,
          sourceLabel: player.label,
          sourceTeam: 'red',
          bountyShutdown: role !== 'minion',
          killerStreak: combo,
        });

        if (role === 'wolfChariot') {
          wolvesDefeated += 1;
          healAndChargePlayer(player, 24, 18);
          out.events.push({
            kind: 'knockout',
            text: `击溃${uLabel}（${wolvesDefeated}/${PVE_CH3_WOLF_TARGET}）`,
            team: 'red',
          });
          if (wolvesDefeated < PVE_CH3_WOLF_TARGET) {
            spawnNextWolfWave(roster);
          }
        } else if (role === 'siegeRam') {
          ramsDestroyed += 1;
          healAndChargePlayer(player, 38, 28);
          out.events.push({
            kind: 'knockout',
            text: `轰碎${uLabel}（${ramsDestroyed}/${PVE_CH3_RAM_TARGET}）`,
            team: 'red',
          });
          if (ramsDestroyed === 1 && !urgentTriggered) {
            triggerUrgentBellows(roster, out);
          }
        } else if (role === 'bellows') {
          healAndChargePlayer(player, 22, 25);
          out.floats.push({
            x: ux,
            y: uy - 1.1,
            text: `击毁${uLabel}!`,
            color: 0x66d9e8,
            scaleMul: 1.24,
          });
        } else if (role === 'boss') {
          cleared = true;
          out.finished = 'win';
          out.finishReason = '破城玄铁巨像·玄罡已轰然崩塌，玄甲孤城大捷！';
          out.events.push({
            kind: 'phase',
            text: '★ 第三章通关：玄甲孤城屹立不倒，破城巨像·玄罡已被彻底粉碎！',
            team: 'red',
          });
          return out;
        }
      }

      if (act === 'act1_anvil' && wolvesDefeated >= PVE_CH3_WOLF_TARGET) {
        startAct2(roster, out);
      } else if (act === 'act2_kilns' && ramsDestroyed >= PVE_CH3_RAM_TARGET) {
        startAct3(roster, out);
      }

      return out;
    },

    snapshot(roster, elapsedSec) {
      const markers: PveObjectiveMarker[] = [];
      const telegraphs: PveTelegraph[] = [];
      const links: PveChainLink[] = [];
      let bossHud: PveBossHudState | null = null;
      let bastionHud: PveBastionHudState | null = null;

      if (act === 'act1_anvil') {
        bastionHud = {
          x: PVE_CH3_BASTION.x,
          y: PVE_CH3_BASTION.y,
          radius: PVE_CH3_BASTION.radius,
          hp: Math.max(1, Math.round(bastionHp)),
          maxHp: PVE_CH3_BASTION.maxHp,
          fortified: bastionFortified,
        };
        markers.push({
          id: 'bastion_core',
          kind: 'bastion',
          label: '孤城铁砧核心',
          x: PVE_CH3_BASTION.x,
          y: PVE_CH3_BASTION.y,
        });

        for (let i = 1; i < roster.length; i += 1) {
          const w = roster[i];
          if (!w.inPlay || w.pveRole !== 'wolfChariot') {
            continue;
          }
          markers.push({
            id: `wolf_${w.id}`,
            kind: 'wolfChariot',
            label: w.label,
            x: w.x,
            y: w.y,
          });
          const meta = metas.get(w.id);
          if (meta && meta.wolfPhase === 'windup') {
            telegraphs.push({
              kind: 'corridor',
              x0: meta.chargeX0,
              y0: meta.chargeY0,
              x1: meta.chargeX1,
              y1: meta.chargeY1,
              halfWidth: 1.45,
              progress: clamp(1 - meta.phaseTimer / 1.35, 0, 1),
            });
          }
        }
      } else if (act === 'act2_kilns') {
        const rams = roster.filter((u) => u.inPlay && u.pveRole === 'siegeRam');
        for (const ram of rams) {
          markers.push({
            id: `siegeRam_${ram.id}`,
            kind: 'siegeRam',
            label: ram.label,
            x: ram.x,
            y: ram.y,
          });
        }
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          if (b.inPlay && b.pveRole === 'bellows') {
            markers.push({
              id: `bellows_${b.id}`,
              kind: 'bellows',
              label: b.label,
              x: b.x,
              y: b.y,
              urgent: true,
            });
            const targetRam = rams[0];
            if (targetRam) {
              links.push({
                fromX: b.x,
                fromY: b.y,
                toX: targetRam.x,
                toY: targetRam.y,
                kind: 'quenchBeam',
              });
            }
          }
        }
      } else if (act === 'act3_colossus') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay && u.hp > 0) ?? null;
        if (boss) {
          markers.push({
            id: `colossus_${boss.id}`,
            kind: 'boss',
            label: '破城巨像·玄罡',
            x: boss.x,
            y: boss.y,
          });
          if (bossBrokenRemain <= 0) {
            if (bossMode === 'overdriveWindup') {
              telegraphs.push({
                kind: 'corridor',
                x0: bossChargeX0,
                y0: bossChargeY0,
                x1: bossChargeX1,
                y1: bossChargeY1,
                halfWidth: 1.85,
                progress: clamp(1 - bossTimer / 1.35, 0, 1),
              });
            } else if (bossMode === 'stompWindup') {
              telegraphs.push({
                kind: 'quake',
                x: boss.x,
                y: boss.y,
                radius: 6.2,
                progress: clamp(1 - bossTimer / 1.25, 0, 1),
              });
            }
          }
          bossHud = {
            ballId: boss.id,
            name: '破城玄铁巨像 · 玄罡',
            title: '北境熔炉重装攻城巨兵',
            hp: Math.max(0, Math.ceil(boss.hp)),
            maxHp: bossMaxHp,
            posture: bossBrokenRemain > 0 ? 0 : Math.round(bossPosture),
            maxPosture: bossMaxPosture,
            brokenRemain: bossBrokenRemain,
            stateTag:
              bossBrokenRemain > 0
                ? `★ 核心崩裂瘫痪 (${bossBrokenRemain.toFixed(1)}s) · 承受 ×2.25 伤害！`
                : bossMode === 'overdriveWindup' || bossMode === 'overdriveCharge'
                  ? '⚠️ 巨像狂暴碾冲！迎面开启【2·刺盾】硬撼弹反崩甲（披【甲垒】直接破满架势）！'
                  : bossMode === 'stompWindup'
                    ? '⚠️ 熔炉重踏蓄力！开【1·甲垒】在圈内硬抗反震 -45 架势！'
                    : bossMode === 'ventWindow'
                      ? '🔥 活塞过热散热中！速放【4·钉锚】接【3·顶冲】破锚碎甲！'
                      : '🛡️ 玄铁重甲护体：诱其碾冲用【刺盾】正面弹反，或【钉锚+顶冲】削空架势！',
          };
        }
      }

      const urgentSnap: PveUrgentState | null =
        urgentTriggered && (urgentActive || urgentCompleted || urgentFailed)
          ? {
              active: urgentActive,
              completed: urgentCompleted,
              failed: urgentFailed,
              title: '拔除南翼 2 座淬火鼓风炉',
              remainSec: urgentRemain,
              totalSec: urgentTotal,
              hudActiveLabel: '⚡紧急：轰碎南翼 2 座淬火鼓风炉',
              hudDoneLabel: '★ 鼓风双炉已破：全火壕超温 & 满必杀',
              hudFailLabel: '鼓风炉撤离：巨像保留满额重甲',
              resultLabel: '紧急军令·拔除淬火鼓风炉',
            }
          : null;

      const actIndex: 1 | 2 | 3 = act === 'act1_anvil' ? 1 : act === 'act2_kilns' ? 2 : 3;
      const actBadge =
        act === 'act1_anvil'
          ? '第一幕 · 铁砧迎锋'
          : act === 'act2_kilns'
            ? '第二幕 · 熔壕断槌'
            : '第三幕 · 破城巨像';
      const objectiveTone = act === 'act1_anvil' ? 'flag' : act === 'act2_kilns' ? 'siege' : 'boss';
      const objectiveTitle =
        act === 'act1_anvil'
          ? '护卫孤城铁砧，【刺盾/钉锚】反震击溃 6 骑破城狼骑'
          : act === 'act2_kilns'
            ? '在赤焰火壕内【钉锚】锁住并轰碎 3 辆重型攻城槌'
            : '【刺盾】弹反碾冲或【钉锚+顶冲】破甲击败【破城巨像·玄罡】';
      const objectiveCountText =
        act === 'act1_anvil'
          ? `${wolvesDefeated} / ${PVE_CH3_WOLF_TARGET} 骑`
          : act === 'act2_kilns'
            ? `${ramsDestroyed} / ${PVE_CH3_RAM_TARGET} 辆`
            : cleared
              ? '已破关'
              : '巨像决战';
      const objectiveProgress =
        act === 'act1_anvil' ? wolvesDefeated : act === 'act2_kilns' ? ramsDestroyed : cleared ? 1 : 0;
      const objectiveTarget =
        act === 'act1_anvil' ? PVE_CH3_WOLF_TARGET : act === 'act2_kilns' ? PVE_CH3_RAM_TARGET : 1;
      const hookTip =
        act === 'act1_anvil'
          ? `站在红毯冲锋线上开【2·刺盾】正面弹反秒崩狼骑（已弹反 ${parriesCount}），或投【4·钉锚】绊马接【3·顶冲】！`
          : act === 'act2_kilns'
            ? '开【1·甲垒】入火壕获熔火淬甲；等攻城槌进火壕按【4·钉锚 / 5·铁壁撼地】烧脆，接【3·顶冲】破锚巨爆！'
            : '迎着巨像碾冲开【2·刺盾】（配合【1·甲垒】一击满破防），或重踏散热时【4·钉锚 + 3·顶冲】碎核！';

      return {
        chapterId: 'ch3_nail',
        chapterTitle: '第三章 · 玄甲孤城',
        hero: 'nail',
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
        maxLives: PVE_CH3_MAX_LIVES,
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
        magmaKilns: act === 'act2_kilns' || act === 'act3_colossus' ? currentKilns() : undefined,
        bastion: bastionHud,
      };
    },
  };
}
