import { LARGE_MAP_HEIGHT, LARGE_MAP_POSTS, LARGE_MAP_POST_RADIUS, LARGE_MAP_WIDTH } from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import { applyHpLoss } from './hpLoss';
import { listMagnetWells } from './magnetWells';
import type { PveChapter1Controller, PveChapter1TickOut } from './pveChapter1';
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
import { listTrapZones } from './trapZones';
import { ULT_ENERGY_MAX } from './ultEnergy';

export const PVE_CH2_POOL_SIZE = 30;
export const PVE_CH2_PLAYER_MAX_HP = 360;
export const PVE_CH2_MAX_LIVES = 3;
export const PVE_CH2_GATE_X = 63.5;
export const PVE_CH2_TIME_LIMIT_SEC = 300;

const PYLON_SPOTS = [
  { x: 24.5, y: 8.8, label: '北枢司南柱' },
  { x: 46.5, y: 11.2, label: '东璇司南柱' },
  { x: 24.5, y: 37.2, label: '南衡司南柱' },
  { x: 46.5, y: 34.8, label: '西玑司南柱' },
] as const;

const TURRET_LOCK_SPOTS = [
  { index: 0 as const, x: PVE_CH2_GATE_X - 0.3, y: 10.8 },
  { index: 1 as const, x: PVE_CH2_GATE_X - 0.3, y: 35.2 },
] as const;

const ORB_SPAWN_SPOTS = [
  { x: 40.5, y: 11.2 },
  { x: 40.5, y: 34.8 },
] as const;

const SHUTTLE_WAYPOINTS = [
  { x: 16.0, y: 8.2 },
  { x: 52.5, y: 7.8 },
  { x: 53.5, y: 38.2 },
  { x: 14.5, y: 38.2 },
  { x: 14.5, y: 21.0 },
] as const;

type Ch2UnitMeta = {
  role: PveUnitRole;
  campIndex: number;
  aiClock: number;
  attackCd: number;
  charge: number;
  waypointIdx: number;
  orbitSlot: number;
  trappedOnce: boolean;
};

type BeastBossMode = 'stalk' | 'polarWindup' | 'polarCharge' | 'starOrbit' | 'broken' | 'stagger';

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

function isInWaveCone(
  cast: NonNullable<BallBody['pveWaveCast']>,
  tx: number,
  ty: number,
  targetRadius: number,
): boolean {
  const dx = tx - cast.x;
  const dy = ty - cast.y;
  const dist = Math.hypot(dx, dy);
  if (dist > cast.range + targetRadius + 1.05) {
    return false;
  }
  if (dist < 0.25) {
    return true;
  }
  const cosAng = (dx / dist) * cast.dirX + (dy / dist) * cast.dirY;
  return cosAng >= Math.cos(cast.halfRad + 0.26);
}

export function createPveChapter2Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 11.0,
    y: 23.0,
    color: TEAM_META.red.main,
    label: '磁环',
    facingX: 1,
    facingY: 0,
    hp: PVE_CH2_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 11.0,
    spawnY: 23.0,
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

  let act: PveActId = 'act1_pylons';
  let pylonsLit = 0;
  const gateLocks: [PveGateLock, PveGateLock] = [
    { index: 0, x: TURRET_LOCK_SPOTS[0].x, y: TURRET_LOCK_SPOTS[0].y, broken: false },
    { index: 1, x: TURRET_LOCK_SPOTS[1].x, y: TURRET_LOCK_SPOTS[1].y, broken: false },
  ];
  let gateIntact = true;

  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH2_MAX_LIVES;
  let playerRespawnRemain = 0;
  let waveTimer = 0;
  let actElapsed = 0;

  // 第二幕远端星陨重弩台周期激光预警
  let turretLaserCd = 3.2;
  let turretAimRemain = 0;
  let turretLockIdx: 0 | 1 = 0;
  let turretDirX = -1;
  let turretDirY = 0;

  // 第二幕紧急军令：囚环截停失控星梭
  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 32;
  let shuttleBallId = -1;

  // 第三幕主帅 Boss：司南星兽
  let bossBallId = -1;
  let bossMode: BeastBossMode = 'stalk';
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
      orbitSlot?: number;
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

    let hp = opts.hp ?? 26;
    if (role === 'minion') {
      b.radius = 0.54;
      hp = opts.hp ?? 26;
      b.label = opts.label ?? '星铁傀儡';
      b.color = 0x3b82f6;
    } else if (role === 'pylon') {
      b.radius = 1.04;
      hp = 9999;
      b.label = opts.label ?? '司南导流柱';
      b.color = 0x20c997;
      b.pinLocked = true;
      b.pinRemain = 99999;
      b.pinX = b.x;
      b.pinY = b.y;
      b.pveChargeRatio = 0;
    } else if (role === 'resonator') {
      b.radius = 0.78;
      hp = opts.hp ?? 56;
      b.label = opts.label ?? '星磁谐振师';
      b.color = 0x4dabf7;
    } else if (role === 'orb') {
      b.radius = 0.94;
      hp = 9999;
      b.label = opts.label ?? '星陨磁球';
      b.color = 0x7950f2;
    } else if (role === 'shuttle') {
      b.radius = 0.78;
      hp = opts.hp ?? 92;
      b.label = opts.label ?? '失控星梭';
      b.color = 0x38d9a9;
    } else if (role === 'starCore') {
      b.radius = 0.74;
      hp = opts.hp ?? 18;
      b.label = opts.label ?? '星核浮游炮';
      b.color = 0xae3ec9;
    } else if (role === 'shield') {
      b.radius = 0.82;
      hp = opts.hp ?? 86;
      b.label = opts.label ?? '重磁镇卫';
      b.color = 0x495663;
      b.pveShieldIntact = true;
    } else if (role === 'boss') {
      b.radius = 1.68;
      hp = opts.hp ?? 780;
      b.label = opts.label ?? '司南星兽';
      b.color = 0x1c7ed6;
    }

    b.maxHp = hp;
    b.hp = hp;
    metas.set(b.id, {
      role,
      campIndex: opts.campIndex ?? -1,
      aiClock: (b.id % 7) * 0.21,
      attackCd: 0.65,
      charge: 0,
      waypointIdx: 1,
      orbitSlot: opts.orbitSlot ?? 0,
      trappedOnce: false,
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
    act = 'act1_pylons';
    actElapsed = 0;
    waveTimer = 3.6;
    pylonsLit = 0;

    for (let c = 0; c < PYLON_SPOTS.length; c += 1) {
      const spot = PYLON_SPOTS[c];
      spawnUnit(roster, 'pylon', spot.x, spot.y, {
        label: spot.label,
        campIndex: c,
        important: true,
      });

      // 东侧两座司南柱由星磁谐振师镇守（击破谐振师可直接向司南柱灌注巨额磁流！）
      if (c === 1 || c === 3) {
        const ry = c === 1 ? spot.y + 3.4 : spot.y - 3.4;
        spawnUnit(roster, 'resonator', spot.x + 2.8, ry, {
          label: '星磁谐振师',
          campIndex: c,
          important: true,
        });
      }

      // 护阵星铁机关傀儡群（供【辉环 / 壁行】磁浮电弧成片清扫）
      const offsets = [
        [-3.4, 0],
        [-2.0, c % 2 === 0 ? 2.4 : -2.4],
        [1.8, c < 2 ? 2.5 : -2.5],
      ] as const;
      for (const [ox, oy] of offsets) {
        spawnUnit(roster, 'minion', spot.x + ox, spot.y + oy, { campIndex: c });
      }
    }
  };

  const ensureAct2Orbs = (roster: BallBody[]): void => {
    const liveOrbs = roster.filter((b) => b.inPlay && b.pveRole === 'orb');
    const remainingLocks = gateLocks.filter((l) => !l.broken);
    if (liveOrbs.length < remainingLocks.length) {
      for (const lock of remainingLocks) {
        const spot = ORB_SPAWN_SPOTS[lock.index];
        const alreadyNear = liveOrbs.some((o) => Math.abs(o.y - spot.y) < 6.5);
        if (!alreadyNear) {
          const orb = spawnUnit(roster, 'orb', spot.x, spot.y, {
            label: '星陨磁球',
            important: true,
          });
          if (orb) {
            liveOrbs.push(orb);
          }
        }
        if (liveOrbs.length >= remainingLocks.length) {
          break;
        }
      }
    }
  };

  const enterAct2 = (roster: BallBody[], out: PveChapter1TickOut): void => {
    act = 'act2_orbs';
    actElapsed = 0;
    waveTimer = 3.0;
    turretLaserCd = 2.8;
    turretAimRemain = 0;

    for (let i = 1; i < roster.length; i += 1) {
      if (roster[i].inPlay) {
        clearSlot(roster[i]);
      }
    }
    ensureAct2Orbs(roster);

    spawnUnit(roster, 'resonator', 53.0, 15.5, { important: true });
    spawnUnit(roster, 'resonator', 53.0, 30.5, { important: true });
    for (const [mx, my] of [
      [46, 13.5],
      [47, 17.5],
      [46, 28.5],
      [47, 32.5],
      [43, 23],
      [50, 23],
    ] as const) {
      spawnUnit(roster, 'minion', mx, my);
    }

    const player = roster[0];
    healAndChargePlayer(player, 55, 34);
    out.events.push({
      kind: 'phase',
      text: '第二幕：用【斥波 / 壁行】弹射星陨磁球，轰塌东侧 2 座星陨重弩台！',
      team: 'red',
    });
    out.floats.push({
      x: player.x,
      y: player.y - 1.1,
      text: '第二幕 · 斥波轰弩!',
      color: 0x38d9a9,
      scaleMul: 1.34,
    });
  };

  const enterAct3 = (roster: BallBody[], out: PveChapter1TickOut): void => {
    act = 'act3_beast';
    actElapsed = 0;
    gateIntact = false;
    urgentActive = false;
    turretAimRemain = 0;
    waveTimer = 5.0;

    for (let i = 1; i < roster.length; i += 1) {
      if (roster[i].inPlay) {
        clearSlot(roster[i]);
      }
    }

    const bossHp = urgentCompleted ? 740 : 880;
    const boss = spawnUnit(roster, 'boss', 72.5, 23.0, {
      label: '司南星兽',
      hp: bossHp,
      important: true,
    });
    bossBallId = boss ? boss.id : -1;
    bossMode = 'stalk';
    bossTimer = 1.6;
    bossPosture = bossMaxPosture;
    bossBrokenRemain = 0;
    bossActionCycle = 0;

    for (const [mx, my] of [
      [66, 15],
      [66, 31],
      [68, 19],
      [68, 27],
    ] as const) {
      spawnUnit(roster, 'minion', mx, my);
    }
    if (!urgentCompleted) {
      spawnUnit(roster, 'resonator', 66.0, 23.0, { important: true });
    }

    const player = roster[0];
    healAndChargePlayer(player, 75, 40);
    out.events.push({
      kind: 'phase',
      text: '星磁天幕碎裂！主帅【司南星兽】苏醒！用【囚环】困断极光冲，或用【斥波/沉磁井】反震星核破防！',
      team: 'red',
    });
    out.floats.push({
      x: boss ? boss.x : 71,
      y: 21.5,
      text: '司南星兽 · 苏醒!',
      color: 0x4dabf7,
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
        color: 0x63e6be,
        scaleMul: 1.28,
      });
    }
    if (bossPosture <= 0) {
      bossPosture = 0;
      bossMode = 'broken';
      bossBrokenRemain = 6.0;
      boss.pveBossBroken = true;
      boss.shieldRemain = 0.5;
      boss.shieldMul = 2.25;
      boss.vx *= 0.2;
      boss.vy *= 0.2;
      for (let i = 1; i < roster.length; i += 1) {
        if (roster[i].inPlay && roster[i].pveRole === 'starCore') {
          clearSlot(roster[i]);
        }
      }
      const player = roster[0];
      if (player) {
        healAndChargePlayer(player, 0, 30);
      }
      out.events.push({
        kind: 'score',
        text: '司南星兽磁核过载瘫痪 6 秒（承受伤害 ×2.25）！速放【沉磁井 + 辉环】轰穿核心！',
        team: 'red',
      });
      out.floats.push({
        x: boss.x,
        y: boss.y - 1.9,
        text: '★ 磁核过载破防 · 伤害×2.25!',
        color: 0xffe066,
        scaleMul: 1.44,
      });
    }
  };

  const completePylon = (
    pylon: BallBody,
    meta: Ch2UnitMeta,
    player: BallBody,
    roster: BallBody[],
    out: PveChapter1TickOut,
  ): boolean => {
    const px = pylon.x;
    const py = pylon.y;
    const pLabel = pylon.label;
    const pCamp = meta.campIndex;
    clearSlot(pylon);
    pylonsLit += 1;
    bumpCombo(2);
    healAndChargePlayer(player, 38, 28);

    out.floats.push({
      x: px,
      y: py - 1.2,
      text: `点亮司南柱 (${pylonsLit}/4)!`,
      color: 0x38d9a9,
      scaleMul: 1.36,
    });
    out.events.push({
      kind: 'score',
      text: `${pLabel}导流点亮 (${pylonsLit}/4)！引雷清场 · 生命+38 · 必杀能量+28`,
      team: 'red',
    });
    out.knockouts.push({
      victimId: pylon.id,
      victimLabel: pLabel,
      victimTeam: 'blue',
      x: px,
      y: py,
      sourceId: player.id,
      sourceLabel: player.label,
      sourceTeam: 'red',
      bountyShutdown: true,
      killerStreak: Math.min(8, combo),
    });

    // 司南引雷脉冲：电击附近敌傀与本阵残余傀儡
    for (let k = 1; k < roster.length; k += 1) {
      const foe = roster[k];
      const fm = metas.get(foe.id);
      if (!foe.inPlay || !fm || fm.role === 'pylon') {
        continue;
      }
      if (fm.campIndex === pCamp && fm.role === 'minion') {
        clearSlot(foe);
        bumpCombo(1);
      } else if (Math.hypot(foe.x - px, foe.y - py) <= 6.5 && fm.role !== 'orb') {
        const zap = applyHpLoss(foe, 46);
        if (zap > 0) {
          out.extraHits.push({
            victimId: foe.id,
            sourceId: player.id,
            victimLabel: foe.label,
            sourceLabel: '司南引雷',
            damage: zap,
            knockback: 6,
            relSpeed: 9,
            threshold: 0,
            hitKind: 'skill',
          });
        }
      }
    }

    if (act === 'act1_pylons' && pylonsLit >= 4) {
      enterAct2(roster, out);
      return true;
    }
    return false;
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (!cleared) {
      return 'F';
    }
    const deaths = PVE_CH2_MAX_LIVES - livesLeft;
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
      act = 'act1_pylons';
      pylonsLit = 0;
      gateLocks[0].broken = false;
      gateLocks[1].broken = false;
      gateIntact = true;

      kills = 0;
      combo = 0;
      maxCombo = 0;
      comboDecayRemain = 0;

      livesLeft = PVE_CH2_MAX_LIVES;
      playerRespawnRemain = 0;
      waveTimer = 3.6;
      actElapsed = 0;

      turretLaserCd = 3.2;
      turretAimRemain = 0;
      turretLockIdx = 0;

      urgentTriggered = false;
      urgentActive = false;
      urgentCompleted = false;
      urgentFailed = false;
      urgentRemain = 0;
      shuttleBallId = -1;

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
        player.maxHp = PVE_CH2_PLAYER_MAX_HP;
        player.hp = PVE_CH2_PLAYER_MAX_HP;
        player.x = 11.0;
        player.y = 23.0;
        player.spawnX = 11.0;
        player.spawnY = 23.0;
        player.vx = 0;
        player.vy = 0;
        player.facingX = 1;
        player.facingY = 0;
        player.hero = 'ring';
        player.label = '磁环';
        player.inPlay = true;
        player.ultEnergy = 40;
        player.pveRole = undefined;
        player.pveHookCast = undefined;
        player.pveWaveCast = undefined;
        player.pveChargeRatio = undefined;
      }

      for (let i = 1; i < roster.length; i += 1) {
        clearSlot(roster[i]);
      }
      setupAct1(roster);
    },

    gateBarrierX() {
      return act === 'act3_beast' || !gateIntact ? null : PVE_CH2_GATE_X;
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
      if (nextAct === 'act2_siege' || nextAct === 'act2_orbs') {
        pylonsLit = 4;
        enterAct2(roster, dummyOut);
      } else if (nextAct === 'act3_boss' || nextAct === 'act3_beast') {
        pylonsLit = 4;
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
          sourceLabel: '星磁乱流',
          sourceTeam: 'blue',
          bountyShutdown: false,
          killerStreak: 1,
        });
        if (livesLeft <= 0) {
          failed = true;
          out.finished = 'lose';
          out.finishReason = '战旗耗尽 · 星阵迷失';
          return out;
        }
        playerRespawnRemain = 2.2;
        out.events.push({
          kind: 'knockout',
          text: `磁环受创！消耗 1 面复活战旗（剩余 ♥${livesLeft}）`,
          team: 'blue',
        });
      } else if (!player.inPlay && playerRespawnRemain > 0) {
        playerRespawnRemain = Math.max(0, playerRespawnRemain - dt);
        if (playerRespawnRemain <= 0) {
          player.inPlay = true;
          player.hp = player.maxHp;
          player.x = act === 'act3_beast' ? 46.0 : 14.0;
          player.y = 23.0;
          player.vx = 4.6;
          player.vy = 0;
          player.facingX = 1;
          player.facingY = 0;
          player.invincibleRemain = 2.0;
          player.stunRemain = 0;
          player.silenceRemain = 0;
          out.floats.push({
            x: player.x,
            y: player.y - 1.1,
            text: `重返星阵 · ♥${livesLeft}`,
            color: 0x63e6be,
            scaleMul: 1.2,
          });
        }
      }

      if (elapsedSec >= PVE_CH2_TIME_LIMIT_SEC) {
        failed = true;
        out.finished = 'lose';
        out.finishReason = '星轨闭合 · 军令超时';
        return out;
      }

      // 1) 统计本帧玩家对司南柱 / 星陨磁球 / 司南星兽的技能与撞击反馈
      let skillHitBoss = 0;
      const pylonsStruck = new Set<number>();
      const orbsStruck = new Set<number>();
      for (const h of frameHits) {
        if (h.sourceId === player.id) {
          if (h.victimId === bossBallId && h.hitKind === 'skill') {
            skillHitBoss += h.damage;
          }
          const victim = roster.find((b) => b.id === h.victimId);
          if (victim?.pveRole === 'pylon') {
            pylonsStruck.add(victim.id);
          } else if (victim?.pveRole === 'orb') {
            orbsStruck.add(victim.id);
          }
        }
      }

      const activeTraps = listTrapZones().filter((z) => z.ownerId === player.id && z.remain > 0);
      const activeWells = listMagnetWells().filter((w) => w.ownerId === player.id && w.remain > 0);
      const waveCast = player.pveWaveCast;

      // 1b) 第三幕【斥波 / 沉磁井 / 囚环】一键反震周天星核破防！
      if (act === 'act3_beast') {
        const boss = roster.find((u) => u.id === bossBallId && u.inPlay);
        const liveCores = roster.filter((u) => u.inPlay && u.pveRole === 'starCore');
        if (boss && liveCores.length > 0 && bossMode !== 'broken') {
          const hitByWave =
            Boolean(waveCast) &&
            (isInWaveCone(waveCast!, boss.x, boss.y, boss.radius) ||
              liveCores.some((c) => isInWaveCone(waveCast!, c.x, c.y, c.radius))) ||
            liveCores.some((c) => c.waveSlamRemain > 0);
          const hitByWell = activeWells.some(
            (w) =>
              Math.hypot(boss.x - w.x, boss.y - w.y) <= w.radius + boss.radius ||
              liveCores.some((c) => Math.hypot(c.x - w.x, c.y - w.y) <= w.radius + c.radius),
          );
          const hitByTrap = activeTraps.some(
            (z) =>
              Math.hypot(boss.x - z.x, boss.y - z.y) <= z.radius + boss.radius * 0.85 ||
              liveCores.some((c) => Math.hypot(c.x - z.x, c.y - z.y) <= z.radius + c.radius),
          );

          if (hitByWave || hitByWell || hitByTrap) {
            player.pveWaveCast = undefined;
            for (const c of liveCores) {
              const cx = c.x;
              const cy = c.y;
              const cid = c.id;
              const clabel = c.label;
              clearSlot(c);
              bumpCombo(1);
              out.knockouts.push({
                victimId: cid,
                victimLabel: clabel,
                victimTeam: 'blue',
                x: cx,
                y: cy,
                sourceId: player.id,
                sourceLabel: player.label,
                sourceTeam: 'red',
                bountyShutdown: true,
                killerStreak: Math.min(8, combo),
              });
            }
            const backlash = applyHpLoss(boss, 62);
            if (backlash > 0) {
              out.extraHits.push({
                victimId: boss.id,
                sourceId: player.id,
                victimLabel: boss.label,
                sourceLabel: hitByWell ? '沉磁井星核聚爆' : '斥波星核反震',
                damage: backlash,
                knockback: 6,
                relSpeed: 12,
                threshold: 0,
                hitKind: 'skill',
              });
            }
            healAndChargePlayer(player, 24, 24);
            out.events.push({
              kind: 'score',
              text: hitByWell
                ? '【沉磁井】聚爆周天星核！司南星兽磁甲崩解陷入破防！'
                : '【斥波】反震周天星核轰中本体！司南星兽磁甲崩解破防！',
              team: 'red',
            });
            damageBossPosture(
              boss,
              100,
              hitByWell ? '★ 磁井聚爆星核 · 破防!' : '★ 斥波反震星核 · 破防!',
              roster,
              out,
            );
          }
        }
      }

      // 2) 【磁浮震荡】磁环高速巡航 / 开启辉环 / 壁行滑行时直接弹散轻甲星铁傀儡
      if (player.inPlay) {
        const pSpd = Math.hypot(player.vx, player.vy);
        const canTrample =
          pSpd >= 3.3 || player.fieldRemain > 0 || player.slideWalls || player.activeRamRemain > 0;
        if (canTrample) {
          const pDir = unitOf(player.vx || player.facingX, player.vy || player.facingY);
          for (let i = 1; i < roster.length; i += 1) {
            const m = roster[i];
            if (!m.inPlay || m.pveRole !== 'minion' || (m.pveTumbleRemain ?? 0) > 0.15) {
              continue;
            }
            const gap = Math.hypot(m.x - player.x, m.y - player.y);
            if (gap <= player.radius + m.radius + 0.36) {
              const relX = m.x - player.x;
              const relY = m.y - player.y;
              const cross = pDir.x * relY - pDir.y * relX;
              const sideSign = cross >= 0 ? 1 : -1;
              const sideX = -pDir.y * sideSign;
              const sideY = pDir.x * sideSign;
              const launchDir = unitOf(pDir.x * 0.65 + sideX * 0.75, pDir.y * 0.65 + sideY * 0.75);
              const launchSpd = Math.max(9.6, pSpd * 1.3);
              m.vx = launchDir.x * launchSpd;
              m.vy = launchDir.y * launchSpd;
              m.allowOverCap = true;
              m.pveTumbleRemain = 0.45;

              const rawDmg = player.fieldRemain > 0 || player.slideWalls ? 36 : 30;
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
              player.ultEnergy = Math.min(ULT_ENERGY_MAX, player.ultEnergy + 1.8);
              if (!player.slideWalls && pSpd > 4.6) {
                player.vx *= 0.988;
                player.vy *= 0.988;
              }
            }
          }
        }
      }

      // 3) 翻滚星铁傀儡连环磁暴撞击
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
          if (!other.inPlay || other.pveRole === 'orb' || other.pveRole === 'pylon') {
            continue;
          }
          if (Math.hypot(other.x - flyer.x, other.y - flyer.y) <= flyer.radius + other.radius + 0.22) {
            const push = unitOf(other.x - flyer.x, other.y - flyer.y);
            if (other.pveRole === 'minion' && (other.pveTumbleRemain ?? 0) <= 0) {
              other.vx = push.x * 7.5;
              other.vy = push.y * 7.5;
              other.allowOverCap = true;
              other.pveTumbleRemain = 0.24;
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
            }
          }
        }
      }

      // 4) 遍历所有在场 PvE 实体：司南导流柱充能、星陨磁球弹射轰弩、失控星梭困锁与司南星兽 AI
      const aliveResonatorCamps = new Set<number>();
      for (let i = 1; i < roster.length; i += 1) {
        const b = roster[i];
        if (b.inPlay && b.pveRole === 'resonator' && b.hp > 0) {
          const m = metas.get(b.id);
          if (m && m.campIndex >= 0) {
            aliveResonatorCamps.add(m.campIndex);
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

        b.pveMoraleBuff =
          meta.role === 'minion' && meta.campIndex >= 0 && aliveResonatorCamps.has(meta.campIndex);

        // 第一幕核心机关：司南导流柱（靠近自动导流，开【辉环 / 壁行】或技能命中极速点亮！）
        if (meta.role === 'pylon') {
          b.hp = 9999;
          b.x = b.spawnX;
          b.y = b.spawnY;
          b.vx = 0;
          b.vy = 0;

          const suppressMul = aliveResonatorCamps.has(meta.campIndex) ? 0.58 : 1.0;
          let deltaCharge = 0;
          if (player.inPlay) {
            const dist = Math.hypot(player.x - b.x, player.y - b.y);
            if (dist <= 4.1) {
              const powered = player.fieldRemain > 0 || player.slideWalls;
              deltaCharge += (powered ? 0.94 : 0.32) * suppressMul * dt;
            }
          }
          if (
            pylonsStruck.has(b.id) ||
            (waveCast && isInWaveCone(waveCast, b.x, b.y, b.radius)) ||
            activeWells.some((w) => Math.hypot(b.x - w.x, b.y - w.y) <= w.radius + b.radius)
          ) {
            deltaCharge += 0.36 * suppressMul;
          }

          if (deltaCharge > 0) {
            meta.charge = Math.min(1, meta.charge + deltaCharge);
            b.pveChargeRatio = meta.charge;
            if (meta.charge >= 1) {
              if (completePylon(b, meta, player, roster, out)) {
                return out;
              }
              continue;
            }
          }
          b.pveChargeRatio = meta.charge;
          continue;
        }

        // 第二幕核心机关：星陨磁球（受【斥波 / 壁行 / 辉环】轰射化作超导磁暴球折射轰塌重弩台！）
        if (meta.role === 'orb') {
          b.hp = 9999;
          const distPlayer = player.inPlay ? Math.hypot(b.x - player.x, b.y - player.y) : 999;
          const hitByWave = Boolean(waveCast && isInWaveCone(waveCast, b.x, b.y, b.radius)) || b.waveSlamRemain > 0;
          const touchedByPlayer =
            hitByWave ||
            orbsStruck.has(b.id) ||
            (player.inPlay &&
              distPlayer <= player.radius + b.radius + 0.32 &&
              (Math.hypot(player.vx, player.vy) >= 3.0 ||
                player.slideWalls ||
                player.fieldRemain > 0 ||
                player.activeRamRemain > 0));

          if (touchedByPlayer && (b.pveBlazeRemain ?? 0) < 1.75) {
            let pushDir =
              hitByWave && waveCast
                ? { x: waveCast.dirX, y: waveCast.dirY, dist: 1 }
                : unitOf(b.x - player.x, b.y - player.y);
            const pVel = Math.hypot(player.vx, player.vy);
            if (!hitByWave && pVel > 3.8) {
              pushDir = unitOf(player.vx * 0.68 + pushDir.x * 0.32, player.vy * 0.68 + pushDir.y * 0.32);
            }
            const targetLock = gateLocks
              .filter((l) => !l.broken)
              .sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y))[0];
            if (targetLock) {
              const toLock = unitOf(targetLock.x - b.x, targetLock.y - b.y);
              const dot = pushDir.x * toLock.x + pushDir.y * toLock.y;
              if (dot > 0.15 || hitByWave) {
                pushDir = unitOf(pushDir.x * 0.32 + toLock.x * 0.68, pushDir.y * 0.32 + toLock.y * 0.68);
              }
            }
            b.vx = pushDir.x * 16.2;
            b.vy = pushDir.y * 16.2;
            b.allowOverCap = true;
            b.pveBlazeRemain = 2.15;
            b.waveSlamRemain = 0;
            out.floats.push({
              x: b.x,
              y: b.y - 1.1,
              text: hitByWave ? '⚡斥波超导弹射!' : '⚡磁轨弹射!',
              color: 0x63e6be,
              scaleMul: 1.24,
            });
          }

          if ((b.pveBlazeRemain ?? 0) > 0) {
            b.pveBlazeRemain = Math.max(0, (b.pveBlazeRemain ?? 0) - dt);
            b.allowOverCap = true;
            // 超导磁轨牵引：绕开司南石柱并持续微吸附向最近未破重弩台
            const targetLock = gateLocks
              .filter((l) => !l.broken)
              .sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y))[0];
            if (targetLock) {
              let steerX = b.vx * 0.84;
              let steerY = b.vy * 0.84;
              const toLock = unitOf(targetLock.x - b.x, targetLock.y - b.y);
              steerX += toLock.x * 15.6 * 0.16;
              steerY += toLock.y * 15.6 * 0.16;
              for (const post of LARGE_MAP_POSTS) {
                const away = unitOf(b.x - post.x, b.y - post.y);
                if (away.dist > 0 && away.dist <= b.radius + LARGE_MAP_POST_RADIUS + 1.35) {
                  steerX += away.x * 9.5;
                  steerY += away.y * 9.5;
                }
              }
              const steer = unitOf(steerX, steerY);
              b.vx = steer.x * 15.4;
              b.vy = steer.y * 15.4;
            }
            for (let j = 1; j < roster.length; j += 1) {
              const foe = roster[j];
              if (!foe.inPlay || foe.id === b.id || foe.pveRole === 'orb' || foe.pveRole === 'shuttle') {
                continue;
              }
              if (Math.hypot(foe.x - b.x, foe.y - b.y) <= b.radius + foe.radius + 0.38) {
                const shockDmg = applyHpLoss(foe, 68);
                const away = unitOf(foe.x - b.x, foe.y - b.y);
                foe.vx = away.x * 11;
                foe.vy = away.y * 11;
                foe.allowOverCap = true;
                foe.pveTumbleRemain = 0.4;
                if (shockDmg > 0) {
                  out.extraHits.push({
                    victimId: foe.id,
                    sourceId: player.id,
                    victimLabel: foe.label,
                    sourceLabel: '星陨磁球',
                    damage: shockDmg,
                    knockback: 10,
                    relSpeed: 13,
                    threshold: 0,
                    hitKind: 'skill',
                  });
                }
              }
            }
          } else {
            if (b.x < 18) {
              b.vx += 4.0 * dt;
            }
            if (b.y < 6) {
              b.vy += 4.0 * dt;
            } else if (b.y > LARGE_MAP_HEIGHT - 6) {
              b.vy -= 4.0 * dt;
            }
          }

          for (const lock of gateLocks) {
            if (!lock.broken && Math.hypot(b.x - lock.x, b.y - lock.y) <= 4.5) {
              lock.broken = true;
              clearSlot(b);
              bumpCombo(3);
              healAndChargePlayer(player, 36, 30);
              out.floats.push({
                x: lock.x - 1.4,
                y: lock.y - 1.0,
                text: '轰塌星陨重弩台!',
                color: 0x38d9a9,
                scaleMul: 1.38,
              });
              out.knockouts.push({
                victimId: b.id,
                victimLabel: '星陨重弩台',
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
                text: `星陨重弩台轰塌 (${brokenCount}/2)！再用【斥波】弹射最后一颗星陨磁球破除天幕！`,
                team: 'red',
              });
              ensureAct2Orbs(roster);
              break;
            }
          }
          continue;
        }

        // 紧急军令特质联动：失控星梭踏入【囚环】或【沉磁井】立即引擎短路重创定身！
        if (meta.role === 'shuttle' && !meta.trappedOnce && b.hp > 0) {
          const inPlayerCage =
            activeTraps.some((z) => Math.hypot(b.x - z.x, b.y - z.y) <= z.radius + 0.35) ||
            activeWells.some((w) => Math.hypot(b.x - w.x, b.y - w.y) <= w.radius);
          if (inPlayerCage) {
            meta.trappedOnce = true;
            const cageShock = applyHpLoss(b, 56);
            b.stunRemain = Math.max(b.stunRemain, 2.2);
            b.vx *= 0.15;
            b.vy *= 0.15;
            if (cageShock > 0) {
              out.extraHits.push({
                victimId: b.id,
                sourceId: player.id,
                victimLabel: b.label,
                sourceLabel: '囚环锁磁短路',
                damage: cageShock,
                knockback: 2,
                relSpeed: 6,
                threshold: 0,
                hitKind: 'skill',
              });
            }
            out.floats.push({
              x: b.x,
              y: b.y - 1.1,
              text: '★ 囚环锁梭 · 引擎短路!',
              color: 0xffe066,
              scaleMul: 1.3,
            });
          }
        }

        // 阵亡结算与特质奖励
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

          if (deadRole === 'resonator') {
            healAndChargePlayer(player, 28, 24);
            out.floats.push({
              x: deadX,
              y: deadY - 0.9,
              text: '破谐振 · 磁流过载!',
              color: 0x63e6be,
              scaleMul: 1.26,
            });
            // 击破谐振师直接向同阵司南导流柱灌注 +58% 磁能，并震晕周围傀儡！
            for (let k = 1; k < roster.length; k += 1) {
              const ally = roster[k];
              const am = metas.get(ally.id);
              if (!ally.inPlay || !am) {
                continue;
              }
              if (am.role === 'pylon' && am.campIndex === deadCamp) {
                am.charge = Math.min(1, am.charge + 0.58);
                ally.pveChargeRatio = am.charge;
                if (am.charge >= 1) {
                  if (completePylon(ally, am, player, roster, out)) {
                    return out;
                  }
                }
              } else if (am.campIndex === deadCamp && am.role === 'minion') {
                ally.stunRemain = Math.max(ally.stunRemain, 1.6);
                ally.pveMoraleBuff = false;
              }
            }
          } else if (deadRole === 'shuttle') {
            urgentActive = false;
            urgentCompleted = true;
            shuttleBallId = -1;
            healAndChargePlayer(player, 55, 40);
            out.floats.push({
              x: deadX,
              y: deadY - 1.1,
              text: '★ 截停星梭 · 星兽削甲!',
              color: 0xffe066,
              scaleMul: 1.36,
            });
            out.events.push({
              kind: 'score',
              text: '紧急军令达成！成功摧毁失控星梭，司南星兽失去外层星核护甲！',
              team: 'red',
            });
          } else if (deadRole === 'starCore') {
            const boss = roster.find((u) => u.id === bossBallId && u.inPlay);
            if (boss) {
              damageBossPosture(boss, 55, '星核碎裂 -55架势!', roster, out);
            }
          } else if (deadRole === 'boss') {
            cleared = true;
            for (let k = 1; k < roster.length; k += 1) {
              if (roster[k].inPlay) {
                clearSlot(roster[k]);
              }
            }
            const grade = computeGrade(elapsedSec);
            out.floats.push({
              x: deadX,
              y: deadY - 1.5,
              text: `星阵破局 · ${grade}级战功!`,
              color: 0xffe066,
              scaleMul: 1.48,
            });
            out.finished = 'win';
            out.finishReason = `击破司南星兽 · 战功评级 ${grade}`;
            return out;
          }
          continue;
        }

        if (b.stunRemain > 0) {
          continue;
        }

        // 各单位战术行为
        if (meta.role === 'minion') {
          if (player.inPlay) {
            const toP = unitOf(player.x - b.x, player.y - b.y);
            const spd = b.pveMoraleBuff ? 3.45 : 2.8;
            if ((b.pveTumbleRemain ?? 0) <= 0) {
              b.vx = b.vx * 0.84 + toP.x * spd * 0.16;
              b.vy = b.vy * 0.84 + toP.y * spd * 0.16;
              if (
                toP.dist <= player.radius + b.radius + 0.34 &&
                meta.attackCd <= 0 &&
                player.invincibleRemain <= 0
              ) {
                meta.attackCd = 1.4;
                const zap = applyHpLoss(player, 7);
                if (zap > 0) {
                  out.extraHits.push({
                    victimId: player.id,
                    sourceId: b.id,
                    victimLabel: player.label,
                    sourceLabel: b.label,
                    damage: zap,
                    knockback: 0.4,
                    relSpeed: 3,
                    threshold: 0,
                    hitKind: 'basic',
                  });
                }
              }
            }
          }
        } else if (meta.role === 'resonator') {
          const orbitAng = meta.aiClock * 1.4;
          const homeX = b.spawnX + Math.cos(orbitAng) * 0.9;
          const homeY = b.spawnY + Math.sin(orbitAng) * 0.9;
          b.vx = b.vx * 0.82 + (homeX - b.x) * 0.55;
          b.vy = b.vy * 0.82 + (homeY - b.y) * 0.55;
        } else if (meta.role === 'shuttle') {
          const wp = SHUTTLE_WAYPOINTS[Math.min(SHUTTLE_WAYPOINTS.length - 1, meta.waypointIdx)];
          const dir = unitOf(wp.x - b.x, wp.y - b.y);
          if (dir.dist <= 2.3) {
            if (meta.waypointIdx < SHUTTLE_WAYPOINTS.length - 1) {
              meta.waypointIdx += 1;
            } else {
              clearSlot(b);
              urgentActive = false;
              urgentFailed = true;
              shuttleBallId = -1;
              out.events.push({
                kind: 'phase',
                text: '失控星梭已充能汇入天枢！司南星兽将以满额星核护甲出战',
                team: 'blue',
              });
              continue;
            }
          }
          const runSpd = 4.35;
          b.vx = b.vx * 0.82 + dir.x * runSpd * 0.18;
          b.vy = b.vy * 0.82 + dir.y * runSpd * 0.18;
          b.facingX = dir.x;
          b.facingY = dir.y;
        } else if (meta.role === 'starCore') {
          const boss = roster.find((u) => u.id === bossBallId && u.inPlay);
          if (boss) {
            const ang = meta.aiClock * 1.25 + (meta.orbitSlot * Math.PI * 2) / 3;
            const tx = clamp(boss.x + Math.cos(ang) * 4.9, 4.0, LARGE_MAP_WIDTH - 4.0);
            const ty = clamp(boss.y + Math.sin(ang) * 4.9, 4.5, LARGE_MAP_HEIGHT - 4.5);
            b.vx = (tx - b.x) * 2.8;
            b.vy = (ty - b.y) * 2.8;
          }
        } else if (meta.role === 'boss') {
          // 第三幕主帅：司南星兽
          if (skillHitBoss > 0 && bossMode !== 'broken') {
            damageBossPosture(b, Math.min(28, Math.round(skillHitBoss * 0.45)), '', roster, out);
          }

          if (bossMode === 'broken') {
            b.shieldRemain = 0.25;
            b.shieldMul = 2.25;
            b.pveBossBroken = true;
            bossBrokenRemain = Math.max(0, bossBrokenRemain - dt);
            b.vx *= 0.9;
            b.vy *= 0.9;
            if (bossBrokenRemain <= 0) {
              bossMode = 'stalk';
              bossTimer = 1.4;
              bossPosture = bossMaxPosture;
              b.pveBossBroken = false;
              b.shieldRemain = 0.25;
              b.shieldMul = 0.48;
              out.floats.push({
                x: b.x,
                y: b.y - 1.6,
                text: '星磁外壳重聚!',
                color: 0x74c0fc,
                scaleMul: 1.18,
              });
            }
          } else {
            b.pveBossBroken = false;
            b.shieldRemain = 0.25;
            b.shieldMul = 0.48;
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
                b.vx = b.vx * 0.86 + toP.x * 3.35 * 0.14;
                b.vy = b.vy * 0.86 + toP.y * 3.35 * 0.14;
                b.facingX = toP.x;
                b.facingY = toP.y;
              }
              if (bossTimer <= 0 && player.inPlay) {
                bossActionCycle += 1;
                if (bossActionCycle % 2 === 1) {
                  // 招式 1：星轨极光冲（可用【囚环】直接困锁短路破防，或【壁行】诱其撞柱！）
                  const aim = unitOf(player.x - b.x, player.y - b.y);
                  bossChargeDirX = aim.x;
                  bossChargeDirY = aim.y;
                  bossMode = 'polarWindup';
                  bossTimer = 1.3;
                  b.vx = 0;
                  b.vy = 0;
                  out.floats.push({
                    x: b.x,
                    y: b.y - 1.7,
                    text: '星轨极光冲 · 放【囚环】困锁或诱撞石柱!',
                    color: 0x4dabf7,
                    scaleMul: 1.18,
                  });
                } else {
                  // 招式 2：周天星核阵（召唤 3 颗星核浮游炮，用【斥波 / 沉磁井】一键反震破防！）
                  bossMode = 'starOrbit';
                  bossTimer = 6.5;
                  b.vx = 0;
                  b.vy = 0;
                  for (let slot = 0; slot < 3; slot += 1) {
                    const ang = (slot * Math.PI * 2) / 3;
                    spawnUnit(
                      roster,
                      'starCore',
                      clamp(b.x + Math.cos(ang) * 4.8, 5, LARGE_MAP_WIDTH - 5),
                      clamp(b.y + Math.sin(ang) * 4.8, 5, LARGE_MAP_HEIGHT - 5),
                      { orbitSlot: slot, important: true },
                    );
                  }
                  out.floats.push({
                    x: b.x,
                    y: b.y - 1.7,
                    text: '周天星核 · 用【斥波 / 沉磁井】直接反震破防!',
                    color: 0xe599f7,
                    scaleMul: 1.22,
                  });
                }
              }
            } else if (bossMode === 'polarWindup') {
              b.vx = 0;
              b.vy = 0;
              b.facingX = bossChargeDirX;
              b.facingY = bossChargeDirY;
              const cagedInWindup = activeTraps.some(
                (z) => Math.hypot(b.x - z.x, b.y - z.y) <= z.radius + b.radius * 0.7,
              );
              if (cagedInWindup) {
                const shock = applyHpLoss(b, 65);
                if (shock > 0) {
                  out.extraHits.push({
                    victimId: b.id,
                    sourceId: player.id,
                    victimLabel: b.label,
                    sourceLabel: '囚环极光短路',
                    damage: shock,
                    knockback: 4,
                    relSpeed: 8,
                    threshold: 0,
                    hitKind: 'skill',
                  });
                }
                damageBossPosture(b, 100, '★ 囚环困兽 · 极光崩解!', roster, out);
              } else if (bossTimer <= 0) {
                bossMode = 'polarCharge';
                bossTimer = 1.35;
                b.vx = bossChargeDirX * 14.2;
                b.vy = bossChargeDirY * 14.2;
                b.allowOverCap = true;
              }
            } else if (bossMode === 'polarCharge') {
              const chargeSpd = 14.2;
              const hitCage = activeTraps.some(
                (z) => Math.hypot(b.x - z.x, b.y - z.y) <= z.radius + b.radius * 0.75,
              );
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

              if (!hitCage && !hitPillar && !hitHardWall) {
                b.vx = bossChargeDirX * chargeSpd;
                b.vy = bossChargeDirY * chargeSpd;
                b.allowOverCap = true;
                b.facingX = bossChargeDirX;
                b.facingY = bossChargeDirY;
              }

              if (
                !hitCage &&
                player.inPlay &&
                player.invincibleRemain <= 0 &&
                Math.hypot(player.x - b.x, player.y - b.y) <= b.radius + player.radius + 0.35
              ) {
                const slam = applyHpLoss(player, 38);
                const push = unitOf(player.x - b.x, player.y - b.y);
                player.vx = push.x * 10.2;
                player.vy = push.y * 10.2;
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

              if (hitCage) {
                b.vx = -bossChargeDirX * 3.0;
                b.vy = -bossChargeDirY * 3.0;
                const shock = applyHpLoss(b, 70);
                if (shock > 0) {
                  out.extraHits.push({
                    victimId: b.id,
                    sourceId: player.id,
                    victimLabel: b.label,
                    sourceLabel: '囚环电笼断冲',
                    damage: shock,
                    knockback: 5,
                    relSpeed: 12,
                    threshold: 0,
                    hitKind: 'skill',
                  });
                }
                damageBossPosture(b, 100, '★ 囚环断冲 · 极光崩解!', roster, out);
              } else if (hitPillar || hitHardWall) {
                b.vx = -bossChargeDirX * 3.5;
                b.vy = -bossChargeDirY * 3.5;
                bossMode = 'stagger';
                bossTimer = 1.7;
                const selfCrash = applyHpLoss(b, hitPillar ? 92 : 54);
                if (selfCrash > 0) {
                  out.extraHits.push({
                    victimId: b.id,
                    sourceId: player.id,
                    victimLabel: b.label,
                    sourceLabel: hitPillar ? '司南石柱反震' : '星坛石垣反震',
                    damage: selfCrash,
                    knockback: 4,
                    relSpeed: 12,
                    threshold: 0,
                    hitKind: 'skill',
                  });
                }
                damageBossPosture(
                  b,
                  hitPillar ? 58 : 38,
                  hitPillar ? '撞柱崩磁 -58架势!' : '撞垣震核 -38架势!',
                  roster,
                  out,
                );
              } else if (bossTimer <= 0) {
                bossMode = 'stalk';
                bossTimer = 1.6;
              }
            } else if (bossMode === 'starOrbit') {
              b.vx = 0;
              b.vy = 0;
              const coresLeft = roster.filter((u) => u.inPlay && u.pveRole === 'starCore').length;
              if (coresLeft === 0) {
                bossMode = 'stagger';
                bossTimer = 1.2;
              } else if (bossTimer <= 0) {
                const pulseRadius = 8.4;
                if (
                  player.inPlay &&
                  player.invincibleRemain <= 0 &&
                  Math.hypot(player.x - b.x, player.y - b.y) <= pulseRadius
                ) {
                  const pDmg = applyHpLoss(player, 34);
                  const push = unitOf(player.x - b.x, player.y - b.y);
                  player.vx = push.x * 9.2;
                  player.vy = push.y * 9.2;
                  player.allowOverCap = true;
                  if (pDmg > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: b.id,
                      victimLabel: player.label,
                      sourceLabel: '星磁脉冲震爆',
                      damage: pDmg,
                      knockback: 9,
                      relSpeed: 10,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                }
                for (let k = 1; k < roster.length; k += 1) {
                  if (roster[k].inPlay && roster[k].pveRole === 'starCore') {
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

      if (player.pveWaveCast) {
        player.pveWaveCast.remain -= dt;
        if (player.pveWaveCast.remain <= 0) {
          player.pveWaveCast = undefined;
        }
      }

      // 5) 第二幕远端重弩激光预警 & 紧急军令（失控星梭）
      if (act === 'act2_orbs') {
        ensureAct2Orbs(roster);

        const openLocks = gateLocks.filter((l) => !l.broken);
        if (openLocks.length > 0) {
          if (turretAimRemain > 0) {
            turretAimRemain -= dt;
            const shooter = gateLocks[turretLockIdx];
            if (shooter.broken) {
              turretAimRemain = 0;
              turretLaserCd = 2.6;
            } else if (turretAimRemain <= 0) {
              turretLaserCd = 4.6;
              if (player.inPlay && player.invincibleRemain <= 0) {
                const relX = player.x - shooter.x;
                const relY = player.y - shooter.y;
                const proj = relX * turretDirX + relY * turretDirY;
                const perp = Math.abs(relX * -turretDirY + relY * turretDirX);
                if (proj >= 0 && proj <= 27.5 && perp <= player.radius + 0.85) {
                  const bolt = applyHpLoss(player, 24);
                  if (bolt > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: -1,
                      victimLabel: player.label,
                      sourceLabel: '星陨重弩齐射',
                      damage: bolt,
                      knockback: 6,
                      relSpeed: 12,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                }
              }
            }
          } else {
            turretLaserCd -= dt;
            if (turretLaserCd <= 0 && player.inPlay) {
              const pick = openLocks[Math.floor(actElapsed) % openLocks.length];
              turretLockIdx = pick.index;
              const aim = unitOf(player.x - pick.x, player.y - pick.y);
              turretDirX = aim.x;
              turretDirY = aim.y;
              turretAimRemain = 1.35;
            }
          }
        }

        if (!urgentTriggered && actElapsed >= 3.5) {
          urgentTriggered = true;
          urgentActive = true;
          urgentRemain = urgentTotal;
          const shuttle = spawnUnit(roster, 'shuttle', SHUTTLE_WAYPOINTS[0].x, SHUTTLE_WAYPOINTS[0].y, {
            label: '失控星梭',
            important: true,
          });
          shuttleBallId = shuttle ? shuttle.id : -1;
          out.events.push({
            kind: 'phase',
            text: '【紧急军令】失控星梭在北轨现身！32秒内用【囚环】困锁短路将其击毁，削弱司南星兽护甲！',
            team: 'red',
          });
        }
        if (urgentActive) {
          urgentRemain = Math.max(0, urgentRemain - dt);
          if (urgentRemain <= 0) {
            urgentActive = false;
            urgentFailed = true;
            const sh = roster.find((u) => u.id === shuttleBallId && u.inPlay);
            if (sh) {
              clearSlot(sh);
            }
            shuttleBallId = -1;
          }
        }
      }

      // 周期刷出星铁机关傀儡供磁环清场积攒沉磁井必杀能量
      waveTimer -= dt;
      if (waveTimer <= 0) {
        const liveMinions = roster.filter((b) => b.inPlay && b.pveRole === 'minion').length;
        if (act === 'act1_pylons') {
          waveTimer = 4.6;
          if (liveMinions < 12) {
            for (let c = 0; c < PYLON_SPOTS.length; c += 1) {
              const pylonAlive = roster.some(
                (b) => b.inPlay && b.pveRole === 'pylon' && metas.get(b.id)?.campIndex === c,
              );
              if (pylonAlive) {
                spawnUnit(roster, 'minion', PYLON_SPOTS[c].x - 2.8, PYLON_SPOTS[c].y + (c < 2 ? 2.2 : -2.2), {
                  campIndex: c,
                });
              }
            }
          }
        } else if (act === 'act2_orbs') {
          waveTimer = 5.0;
          if (liveMinions < 9) {
            spawnUnit(roster, 'minion', 56.0, 18.0);
            spawnUnit(roster, 'minion', 56.0, 28.0);
          }
        } else if (act === 'act3_beast') {
          waveTimer = 5.5;
          if (liveMinions < 7) {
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

      if (act === 'act1_pylons') {
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          if (!b.inPlay) {
            continue;
          }
          if (b.pveRole === 'pylon') {
            const pct = Math.round((b.pveChargeRatio ?? 0) * 100);
            markers.push({
              id: `pylon_${b.id}`,
              kind: 'pylon',
              label: `${b.label}${pct > 0 ? ` ${pct}%` : ''}`,
              x: b.x,
              y: b.y,
            });
          } else if (b.pveRole === 'resonator') {
            const camp = metas.get(b.id)?.campIndex ?? -1;
            for (let k = 1; k < roster.length; k += 1) {
              const g = roster[k];
              if (g.inPlay && g.pveRole === 'pylon' && metas.get(g.id)?.campIndex === camp) {
                links.push({
                  fromX: b.x,
                  fromY: b.y,
                  toX: g.x,
                  toY: g.y,
                  kind: 'astralTether',
                });
              }
            }
          }
        }
      } else if (act === 'act2_orbs') {
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          if (!b.inPlay) {
            continue;
          }
          if (b.pveRole === 'orb') {
            markers.push({
              id: `orb_${b.id}`,
              kind: 'orb',
              label: '星陨磁球',
              x: b.x,
              y: b.y,
            });
          } else if (b.pveRole === 'shuttle') {
            markers.push({
              id: `shuttle_${b.id}`,
              kind: 'shuttle',
              label: '失控星梭!',
              x: b.x,
              y: b.y,
              urgent: true,
            });
          }
        }
        for (const lock of gateLocks) {
          if (!lock.broken) {
            markers.push({
              id: `turret_${lock.index}`,
              kind: 'gate',
              label: '星陨弩台',
              x: lock.x,
              y: lock.y,
            });
          }
        }
        if (turretAimRemain > 0 && !gateLocks[turretLockIdx].broken) {
          const shooter = gateLocks[turretLockIdx];
          telegraphs.push({
            kind: 'corridor',
            x0: shooter.x,
            y0: shooter.y,
            x1: shooter.x + turretDirX * 27.5,
            y1: shooter.y + turretDirY * 27.5,
            halfWidth: 0.9,
            progress: clamp(1 - turretAimRemain / 1.35, 0, 1),
          });
        }
      }

      let bossHud: PveBossHudState | null = null;
      if (act === 'act3_beast') {
        const boss = roster.find((b) => b.id === bossBallId && b.inPlay);
        if (boss) {
          markers.push({
            id: 'boss_beast',
            kind: 'boss',
            label: '司南星兽',
            x: boss.x,
            y: boss.y,
            urgent: true,
          });
          let stateTag = '星磁护甲 · 用【囚环】断极光冲或【斥波】反震星核破防';
          if (bossMode === 'broken') {
            stateTag = `★ 磁核过载破防 ${bossBrokenRemain.toFixed(1)}s · 伤害 ×2.25！`;
          } else if (bossMode === 'polarWindup') {
            stateTag = '星轨极光蓄力 · 速放【囚环】困锁或【壁行】诱撞石柱！';
            const progress = clamp(1 - bossTimer / 1.3, 0, 1);
            telegraphs.push({
              kind: 'corridor',
              x0: boss.x,
              y0: boss.y,
              x1: boss.x + bossChargeDirX * 19.5,
              y1: boss.y + bossChargeDirY * 19.5,
              halfWidth: boss.radius + 0.35,
              progress,
            });
          } else if (bossMode === 'polarCharge') {
            stateTag = '星轨极光突进中！';
          } else if (bossMode === 'starOrbit') {
            stateTag = '周天星核护阵 · 速用【斥波 / 沉磁井】一键反震星核破防！';
            const progress = clamp(1 - bossTimer / 6.5, 0, 1);
            telegraphs.push({
              kind: 'quake',
              x: boss.x,
              y: boss.y,
              radius: 8.4,
              progress,
            });
          } else if (bossMode === 'stagger') {
            stateTag = '磁极紊乱僵直中！';
          }

          for (let i = 1; i < roster.length; i += 1) {
            const g = roster[i];
            if (g.inPlay && g.pveRole === 'starCore') {
              links.push({
                fromX: g.x,
                fromY: g.y,
                toX: boss.x,
                toY: boss.y,
                kind: 'starCoreLink',
              });
              markers.push({
                id: `core_${g.id}`,
                kind: 'starCore',
                label: '斥波反震!',
                x: g.x,
                y: g.y,
                urgent: true,
              });
            }
          }

          bossHud = {
            ballId: boss.id,
            name: '司南星兽 · 天枢',
            title: '星磁迷阵镇坛巨兽',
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
      const actIndex: 1 | 2 | 3 = act === 'act1_pylons' ? 1 : act === 'act2_orbs' ? 2 : 3;
      const actBadge =
        act === 'act1_pylons'
          ? '第一幕 · 磁轨巡天'
          : act === 'act2_orbs'
            ? '第二幕 · 斥波归巢'
            : '第三幕 · 司南巨兽';
      const objectiveTone: PveSnapshot['objectiveTone'] =
        act === 'act1_pylons' ? 'flag' : act === 'act2_orbs' ? 'siege' : 'boss';
      const objectiveTitle =
        act === 'act1_pylons'
          ? '点亮 4 座司南导流柱'
          : act === 'act2_orbs'
            ? '推击星陨磁球轰塌远端弩台'
            : '击败主帅【司南星兽】';
      const objectiveCountText =
        act === 'act1_pylons'
          ? `${pylonsLit} / 4`
          : act === 'act2_orbs'
            ? `${brokenLocks} / 2`
            : cleared
              ? '已击破'
              : '主帅决战';
      const objectiveProgress =
        act === 'act1_pylons' ? pylonsLit : act === 'act2_orbs' ? brokenLocks : cleared ? 1 : 0;
      const objectiveTarget = act === 'act1_pylons' ? 4 : act === 'act2_orbs' ? 2 : 1;
      const hookTip =
        act === 'act1_pylons'
          ? '开【辉环 / 壁行】贴掠司南柱极速点亮 · 斩谐振师直接过载充能'
          : act === 'act2_orbs'
            ? '对准星陨磁球放【斥波 / 壁行】折射轰塌重弩台 · 【囚环】锁星梭'
            : '放【囚环】困断极光冲 或 用【斥波 / 沉磁井】一键反震星核破防！';

      const urgentSnap: PveUrgentState | null =
        urgentTriggered && (urgentActive || urgentCompleted || urgentFailed)
          ? {
              active: urgentActive,
              completed: urgentCompleted,
              failed: urgentFailed,
              title: '【紧急军令】困锁失控星梭（削弱星兽护甲）',
              remainSec: urgentRemain,
              totalSec: urgentTotal,
              hudActiveLabel: '⚡紧急：囚环截停失控星梭',
              hudDoneLabel: '★ 紧急军令已达成：星兽削甲',
              hudFailLabel: '紧急军令超时：星梭汇入天枢',
              resultLabel: '紧急军令·截停失控星梭',
            }
          : null;

      return {
        chapterId: 'ch2_ring',
        chapterTitle: '第二章 · 星磁迷阵',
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
        gateX: PVE_CH2_GATE_X,
        gateIntact,
        gateLocks: [{ ...gateLocks[0] }, { ...gateLocks[1] }],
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
