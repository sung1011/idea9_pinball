import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import { spawnArcBurst } from './arcSkillFx';
import { applyHpLoss } from './hpLoss';
import type { PveChapter1Controller, PveChapter1TickOut } from './pveChapter1';
import type {
  PveActId,
  PveBossHudState,
  PveChainLink,
  PveGateLock,
  PveGrade,
  PveObjectiveMarker,
  PveSweepCone,
  PveTelegraph,
  PveUnitRole,
  PveUrgentState,
} from './pveTypes';
import { clearArcBeacon } from './tacticalMarkers';
import { TEAM_META } from './teamMeta';
import { ULT_ENERGY_MAX } from './ultEnergy';

export const PVE_CH5_POOL_SIZE = 30;
export const PVE_CH5_PLAYER_MAX_HP = 340;
export const PVE_CH5_MAX_LIVES = 3;
export const PVE_CH5_TIME_LIMIT_SEC = 300;

export const PVE_CH5_BEACON_TARGET = 3;
export const PVE_CH5_BALLISTA_TARGET = 3;

/** 第一幕：三座暗哨雷烽台（远离四象限战术石墩 26/58, 15/31；外围配有旋转雷网扫射扇与巡天滚雷球） */
export const PVE_CH5_WATCH_SPOTS = [
  { id: 'watch_north', label: '北林暗哨雷烽台', x: 38.0, y: 10.5, initAngle: Math.PI },
  { id: 'watch_east', label: '东苑暗哨雷烽台', x: 66.0, y: 23.0, initAngle: Math.PI },
  { id: 'watch_south', label: '南林暗哨雷烽台', x: 38.0, y: 35.5, initAngle: Math.PI },
] as const;

export const PVE_CH5_SWEEP_RADIUS = 6.8;
export const PVE_CH5_SWEEP_INNER_SAFE = 2.85;
export const PVE_CH5_SWEEP_HALF_RAD = 0.44;
export const PVE_CH5_ROLLER_ORBIT_R = 4.15;

/** 第二幕：三辆玄盾连弩车（正面玄铁巨盾 88% 减伤，车尾暴露雷晶弱点，供【1·侧闪】绕背 + 【3·回印 + 2·掠刃】双刺爆印） */
export const PVE_CH5_BALLISTA_SPOTS = [
  { x: 42.0, y: 11.0, label: '北阵玄盾连弩车' },
  { x: 65.0, y: 23.0, label: '东阵玄盾连弩车' },
  { x: 42.0, y: 35.0, label: '南阵玄盾连弩车' },
] as const;

/** 第二幕紧急军令：南北双路影刃传令骑巡航走廊 */
const COURIER_LANES = [
  { y: 7.5, xA: 24.0, xB: 62.0, startX: 28.0, label: '北径影刃传令骑' },
  { y: 38.5, xA: 62.0, xB: 24.0, startX: 56.0, label: '南径影刃传令骑' },
] as const;

type Ch5UnitMeta = {
  role: PveUnitRole;
  slotIndex: number;
  aiClock: number;
  attackCd: number;
  sweepAngle: number;
  orbitAngle: number;
  alertRemain: number;
  everAlerted: boolean;
  phaseRewardIcd: number;
  turretAngle: number;
  brokenRemain: number;
  hadEchoMark: boolean;
  backstabIcd: number;
  laneDir: 1 | -1;
};

type KageBossMode = 'stalk' | 'mirageSplit' | 'dashWindup' | 'dashSlash' | 'broken';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) {
    a -= Math.PI * 2;
  }
  while (a < -Math.PI) {
    a += Math.PI * 2;
  }
  return a;
}

function unitOf(dx: number, dy: number): { x: number; y: number; dist: number } {
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) {
    return { x: 1, y: 0, dist: 0 };
  }
  return { x: dx / dist, y: dy / dist, dist };
}

export function createPveChapter5Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 16.0,
    y: 23.0,
    color: TEAM_META.red.main,
    label: '闪弧',
    facingX: 1,
    facingY: 0,
    hp: PVE_CH5_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 16.0,
    spawnY: 23.0,
    hero: 'arc',
  });
  player.maxHp = PVE_CH5_PLAYER_MAX_HP;
  player.hp = PVE_CH5_PLAYER_MAX_HP;
  balls.push(player);

  for (let i = 0; i < PVE_CH5_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `影卒${i + 1}`,
      facingX: -1,
      facingY: 0,
      hp: 24,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 42,
      spawnY: 23,
      hero: 'arc',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

export function createPveChapter5Controller(): PveChapter1Controller {
  const metas = new Map<number, Ch5UnitMeta>();
  const emptyLocks: readonly PveGateLock[] = [];

  let act: PveActId = 'act1_infiltrate';
  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH5_MAX_LIVES;
  let playerRespawnRemain = 0;
  let waveTimer = 0;
  let actElapsed = 0;

  // 第一幕：3 座暗哨雷烽台 + 旋转雷网扫射扇 + 巡天滚雷球
  let beaconsDestroyed = 0;
  let stealthAssassinations = 0;

  // 第二幕：3 辆玄盾连弩车 + 影刃传令骑紧急军令
  let ballistasDestroyed = 0;
  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 26;

  // 第三幕：暗夜影刃统领 · 影牙 + 三影分身阵 + 暗夜疾闪斩
  let bossId = -1;
  let bossMaxHp = 940;
  let bossPosture = 100;
  const bossMaxPosture = 100;
  let bossMode: KageBossMode = 'stalk';
  let bossTimer = 0;
  let bossBrokenRemain = 0;
  let bossHadEchoMark = false;
  let bossRearIcd = 0;
  let bossDashHitIcd = 0;
  let bossPhaseDodgeIcd = 0;
  let dashX0 = 54;
  let dashY0 = 23;
  let dashX1 = 32;
  let dashY1 = 23;
  let dashDirX = -1;
  let dashDirY = 0;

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
    b.healRemain = 0;
    b.healDps = 0;
    b.burnRemain = 0;
    b.burnDps = 0;
    b.echoMarkRemain = 0;
    b.echoMarkSourceId = -1;
    b.grazeRemain = 0;
    b.phaseRemain = 0;
    b.leechRemain = 0;
    b.leechTargetId = -1;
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
    b.pveLastParriedId = -1;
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
      maxHp?: number;
      slotIndex?: number;
      sweepAngle?: number;
      orbitAngle?: number;
      turretAngle?: number;
      laneDir?: 1 | -1;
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
    b.x = clamp(x, 1.8, LARGE_MAP_WIDTH - 1.8);
    b.y = clamp(y, 1.8, LARGE_MAP_HEIGHT - 1.8);
    b.spawnX = b.x;
    b.spawnY = b.y;
    const initAng = opts.turretAngle ?? Math.PI;
    b.facingX = Math.cos(initAng);
    b.facingY = Math.sin(initAng);

    let maxHp = opts.maxHp ?? opts.hp ?? 26;
    let initHp = opts.hp ?? maxHp;
    if (role === 'minion') {
      b.radius = 0.54;
      maxHp = opts.maxHp ?? 24;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '影刃夜袭卒';
      b.color = 0x5c7cfa;
    } else if (role === 'watchBeacon') {
      b.radius = 1.05;
      maxHp = opts.maxHp ?? 110;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '暗哨雷烽台';
      b.color = 0x3bc9db;
      b.pveHookPriority = 2;
      b.pinLocked = true;
      b.pinRemain = 999999;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'thunderRoller') {
      b.radius = 0.84;
      maxHp = 999;
      initHp = 999;
      b.label = opts.label ?? '巡天滚雷球';
      b.color = 0x22b8cf;
      b.pveHookPriority = -1;
      // 置为常驻无敌机关体：既不会抢夺【1·侧闪 / 3·回印】锁定，也不会踩掉玩家布置的【雷影信标】
      b.invincibleRemain = 999999;
    } else if (role === 'shieldBallista') {
      b.radius = 1.12;
      maxHp = opts.maxHp ?? 230;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '玄盾连弩车';
      b.color = 0x4c6ef5;
      b.pveShieldIntact = true;
      b.pveHookPriority = 2;
      b.pinLocked = true;
      b.pinRemain = 999999;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'shadowCourier') {
      b.radius = 0.82;
      maxHp = opts.maxHp ?? 84;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '影刃传令骑';
      b.color = 0x9775fa;
      b.pveHookPriority = 2;
    } else if (role === 'phantomClone') {
      b.radius = 1.26;
      maxHp = opts.maxHp ?? 36;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '影刃幻象';
      b.color = 0x7950f2;
      b.pveHookPriority = 2;
      b.pinLocked = true;
      b.pinRemain = 999999;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'boss') {
      b.radius = 1.48;
      maxHp = opts.maxHp ?? 940;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '暗夜影刃统领·影牙';
      b.color = 0x6741d9;
      b.pveShieldIntact = true;
      b.pveHookPriority = 2;
    }

    b.maxHp = maxHp;
    b.hp = initHp;

    metas.set(b.id, {
      role,
      slotIndex: opts.slotIndex ?? 0,
      aiClock: (b.id % 7) * 0.25,
      attackCd: 1.6 + (opts.slotIndex ?? 0) * 0.55,
      sweepAngle: opts.sweepAngle ?? Math.PI,
      orbitAngle: opts.orbitAngle ?? 0,
      alertRemain: 0,
      everAlerted: false,
      phaseRewardIcd: 0,
      turretAngle: initAng,
      brokenRemain: 0,
      hadEchoMark: false,
      backstabIcd: 0,
      laneDir: opts.laneDir ?? 1,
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

  const currentSweepCones = (roster: readonly BallBody[]): PveSweepCone[] => {
    if (act !== 'act1_infiltrate') {
      return [];
    }
    const cones: PveSweepCone[] = [];
    for (let i = 1; i < roster.length; i += 1) {
      const wb = roster[i];
      if (!wb.inPlay || wb.pveRole !== 'watchBeacon' || wb.hp <= 0) {
        continue;
      }
      const wm = metas.get(wb.id);
      if (!wm) {
        continue;
      }
      cones.push({
        x: wb.x,
        y: wb.y,
        radius: PVE_CH5_SWEEP_RADIUS,
        dirX: Math.cos(wm.sweepAngle),
        dirY: Math.sin(wm.sweepAngle),
        halfAngleRad: PVE_CH5_SWEEP_HALF_RAD,
        alerted: wm.alertRemain > 0,
      });
    }
    return cones;
  };

  const setupAct1 = (roster: BallBody[]): void => {
    act = 'act1_infiltrate';
    actElapsed = 0;
    waveTimer = 5.0;
    beaconsDestroyed = 0;
    stealthAssassinations = 0;

    for (let idx = 0; idx < PVE_CH5_WATCH_SPOTS.length; idx += 1) {
      const sp = PVE_CH5_WATCH_SPOTS[idx];
      const sweepAng = sp.initAngle + idx * 1.95;
      const orbitAng = sweepAng + Math.PI;
      spawnUnit(roster, 'watchBeacon', sp.x, sp.y, {
        label: sp.label,
        slotIndex: idx,
        sweepAngle: sweepAng,
        turretAngle: Math.PI,
        important: true,
      });
      spawnUnit(
        roster,
        'thunderRoller',
        sp.x + Math.cos(orbitAng) * PVE_CH5_ROLLER_ORBIT_R,
        sp.y + Math.sin(orbitAng) * PVE_CH5_ROLLER_ORBIT_R,
        {
          label: `巡天滚雷·${idx + 1}`,
          slotIndex: idx,
          orbitAngle: orbitAng,
          important: true,
        },
      );
      spawnUnit(roster, 'minion', sp.x - 5.2, clamp(sp.y + (idx === 1 ? -3.0 : 0), 4, LARGE_MAP_HEIGHT - 4));
    }
  };

  const startAct2 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act2_backstab';
    actElapsed = 0;
    waveTimer = 5.8;
    ballistasDestroyed = 0;
    urgentTriggered = false;
    urgentActive = false;
    urgentCompleted = false;
    urgentFailed = false;
    urgentRemain = 0;

    const player = roster[0];
    if (player) {
      player.spawnX = 22.0;
      player.spawnY = 23.0;
      healAndChargePlayer(player, 80, 28);
    }

    for (let idx = 0; idx < PVE_CH5_BALLISTA_SPOTS.length; idx += 1) {
      const sp = PVE_CH5_BALLISTA_SPOTS[idx];
      const aimDir = player
        ? Math.atan2(player.y - sp.y, player.x - sp.x)
        : Math.PI;
      spawnUnit(roster, 'shieldBallista', sp.x, sp.y, {
        label: sp.label,
        slotIndex: idx,
        turretAngle: aimDir,
        important: true,
      });
    }

    if (out) {
      out.events.push({
        kind: 'phase',
        text: '第二幕：绕背破盾 — 玄盾连弩车正面减伤 88%！用【1·侧闪】瞬闪车尾弱点破甲，接【3·回印 + 2·掠刃】双刺爆印！',
        team: 'red',
      });
      if (player) {
        out.floats.push({
          x: player.x,
          y: player.y - 1.35,
          text: '第二幕 · 侧闪绕背 & 掠刃爆印',
          color: 0x66d9e8,
          scaleMul: 1.3,
        });
      }
    }
  };

  const triggerUrgentCouriers = (roster: BallBody[], out: PveChapter1TickOut): void => {
    if (urgentTriggered) {
      return;
    }
    urgentTriggered = true;
    urgentActive = true;
    urgentRemain = urgentTotal;

    for (let idx = 0; idx < COURIER_LANES.length; idx += 1) {
      const lane = COURIER_LANES[idx];
      const dir: 1 | -1 = lane.xB >= lane.xA ? 1 : -1;
      spawnUnit(roster, 'shadowCourier', lane.startX, lane.y, {
        label: lane.label,
        slotIndex: idx,
        laneDir: dir,
        turretAngle: dir > 0 ? 0 : Math.PI,
        important: true,
      });
    }

    out.events.push({
      kind: 'phase',
      text: '⚡紧急军令（26s）：南北林道出现 2 名高速影刃传令骑！用【1·侧闪】追身背刺配【2·掠刃/3·回印】截杀，充满【千雷穿影】！',
      team: 'blue',
    });
    const player = roster[0];
    if (player) {
      out.floats.push({
        x: player.x,
        y: player.y - 1.45,
        text: '⚡紧急：侧闪追袭 2 名影刃传令骑!',
        color: 0xe599f7,
        scaleMul: 1.28,
      });
    }
  };

  const clearPhantomClones = (roster: BallBody[]): number => {
    let removed = 0;
    for (let i = 1; i < roster.length; i += 1) {
      if (roster[i].inPlay && roster[i].pveRole === 'phantomClone') {
        clearSlot(roster[i]);
        removed += 1;
      }
    }
    return removed;
  };

  const enterMirageSplit = (boss: BallBody, roster: BallBody[], out?: PveChapter1TickOut): void => {
    clearPhantomClones(roster);
    bossMode = 'mirageSplit';
    bossTimer = 5.6;

    const cx = 50.0;
    const cy = 23.0;
    const triRadius = 3.2;
    const baseAng = -Math.PI / 3 + ((Math.floor(actElapsed * 10) % 3) * (Math.PI * 2)) / 3;
    const player = roster[0];

    // 顶点 0 放置真身，顶点 1、2 放置影刃幻象（三顶点两两间距 5.54 格 < 6.5 格，完美契合【5·千雷穿影】三连全收！）
    const bx = clamp(cx + Math.cos(baseAng) * triRadius, 8, LARGE_MAP_WIDTH - 8);
    const by = clamp(cy + Math.sin(baseAng) * triRadius, 7, LARGE_MAP_HEIGHT - 7);
    boss.x = bx;
    boss.y = by;
    boss.vx = 0;
    boss.vy = 0;
    boss.pinLocked = true;
    boss.pinRemain = 999999;
    boss.pinX = bx;
    boss.pinY = by;
    const faceToPlayer = player?.inPlay
      ? unitOf(player.x - bx, player.y - by)
      : { x: -1, y: 0, dist: 1 };
    boss.facingX = faceToPlayer.x;
    boss.facingY = faceToPlayer.y;

    for (let k = 1; k <= 2; k += 1) {
      const ang = baseAng + (k * Math.PI * 2) / 3;
      const px = clamp(cx + Math.cos(ang) * triRadius, 8, LARGE_MAP_WIDTH - 8);
      const py = clamp(cy + Math.sin(ang) * triRadius, 7, LARGE_MAP_HEIGHT - 7);
      const cFace = player?.inPlay ? Math.atan2(player.y - py, player.x - px) : Math.PI;
      spawnUnit(roster, 'phantomClone', px, py, {
        label: '影刃幻象',
        slotIndex: k,
        turretAngle: cFace,
        important: true,
      });
    }

    spawnArcBurst({
      kind: 'phaseEcho',
      ownerId: boss.id,
      x: boss.x,
      y: boss.y,
      dirX: boss.facingX,
      dirY: boss.facingY,
      remain: 0.45,
      life: 0.45,
    });

    if (out) {
      out.floats.push({
        x: cx,
        y: cy - 2.2,
        text: '⚡三影分身阵! 开【5·千雷穿影 / 4·虚影】或认准雷核真身背刺!',
        color: 0xe599f7,
        scaleMul: 1.24,
      });
    }
  };

  const startAct3 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    urgentActive = false;
    act = 'act3_phantom';
    actElapsed = 0;
    waveTimer = 7.5;

    bossMaxHp = urgentCompleted ? 760 : 940;
    bossPosture = bossMaxPosture;
    bossMode = 'stalk';
    bossTimer = 1.4;
    bossBrokenRemain = 0;
    bossHadEchoMark = false;
    bossRearIcd = 0;
    bossDashHitIcd = 0;
    bossPhaseDodgeIcd = 0;

    const player = roster[0];
    if (player) {
      player.spawnX = 32.0;
      player.spawnY = 23.0;
      if (player.x > 44) {
        player.x = 32.0;
        player.y = 23.0;
        player.vx = 0;
        player.vy = 0;
      }
      healAndChargePlayer(player, 120, 45);
    }

    const kage = spawnUnit(roster, 'boss', 54.0, 23.0, {
      label: '暗夜影刃统领·影牙',
      hp: bossMaxHp,
      maxHp: bossMaxHp,
      turretAngle: Math.PI,
      important: true,
    });
    bossId = kage?.id ?? -1;
    if (kage) {
      enterMirageSplit(kage, roster);
    }

    if (out) {
      out.events.push({
        kind: 'phase',
        text: urgentCompleted
          ? '决战开启：密令已破，【影牙】真身雷频暴露（760 HP）！冲入三影阵开【5·千雷穿影】一击横扫破防！'
          : '决战开启：【暗夜影刃统领·影牙】结成三影分身阵！开【千雷穿影 / 虚影】或识破真身【侧闪】背刺！',
        team: 'red',
      });
      if (kage) {
        out.floats.push({
          x: kage.x,
          y: kage.y - 1.9,
          text: '暗夜影刃统领 · 影牙 现身!',
          color: 0xb197fc,
          scaleMul: 1.36,
        });
      }
    }
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (!cleared) {
      return 'F';
    }
    const deaths = PVE_CH5_MAX_LIVES - livesLeft;
    if (deaths === 0 && urgentCompleted && elapsedSec <= 225) {
      return 'S';
    }
    if (deaths <= 1 && (urgentCompleted || elapsedSec <= 250)) {
      return 'A';
    }
    return 'B';
  };

  const breakKagePosture = (
    boss: BallBody,
    player: BallBody,
    roster: BallBody[],
    out: PveChapter1TickOut,
    bannerText: string,
    bonusDmg: number,
  ): void => {
    clearPhantomClones(roster);
    bossPosture = 0;
    bossMode = 'broken';
    bossBrokenRemain = 6.0;
    bossTimer = 6.0;
    boss.pinLocked = false;
    boss.pinRemain = 0;
    boss.pveBossBroken = true;
    boss.pveShieldIntact = false;
    boss.vx = 0;
    boss.vy = 0;
    boss.stunRemain = 6.0;
    boss.shieldRemain = 6.0;
    boss.shieldMul = 2.3;

    const applied = Math.round(applyHpLoss(boss, bonusDmg));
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
    healAndChargePlayer(player, 35, 25);
    spawnArcBurst({
      kind: 'echoDetonate',
      ownerId: player.id,
      x: boss.x,
      y: boss.y,
      dirX: player.facingX,
      dirY: player.facingY,
      remain: 0.5,
      life: 0.5,
    });
    out.floats.push({
      x: boss.x,
      y: boss.y - 1.9,
      text: `${bannerText} 破防 6s (×2.3)!`,
      color: 0xffe066,
      scaleMul: 1.42,
    });
    out.events.push({
      kind: 'score',
      text: '影刃护体崩碎！影牙真身暴露，6 秒内承受 ×2.3 伤害（用【回印+掠刃】连刺收割）！',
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
      livesLeft = PVE_CH5_MAX_LIVES;
      playerRespawnRemain = 0;
      cleared = false;
      failed = false;
      bossId = -1;

      const player = roster[0];
      if (player) {
        player.hero = 'arc';
        player.label = '闪弧';
        player.team = 'red';
        player.pveRole = undefined;
        player.maxHp = PVE_CH5_PLAYER_MAX_HP;
        player.hp = PVE_CH5_PLAYER_MAX_HP;
        player.x = 16.0;
        player.y = 23.0;
        player.spawnX = 16.0;
        player.spawnY = 23.0;
        player.vx = 0;
        player.vy = 0;
        player.facingX = 1;
        player.facingY = 0;
        player.inPlay = true;
        clearArcBeacon(player.id);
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
      if (nextAct === 'act1_infiltrate') {
        for (let i = 1; i < roster.length; i += 1) {
          clearSlot(roster[i]);
        }
        setupAct1(roster);
      } else if (nextAct === 'act2_backstab') {
        startAct2(roster);
      } else if (nextAct === 'act3_phantom') {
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
      if (bossRearIcd > 0) {
        bossRearIcd = Math.max(0, bossRearIcd - dt);
      }
      if (bossDashHitIcd > 0) {
        bossDashHitIcd = Math.max(0, bossDashHitIcd - dt);
      }
      if (bossPhaseDodgeIcd > 0) {
        bossPhaseDodgeIcd = Math.max(0, bossPhaseDodgeIcd - dt);
      }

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
        out.playerDied = true;
        livesLeft = Math.max(0, livesLeft - 1);
        combo = 0;
        if (livesLeft <= 0) {
          failed = true;
          out.finished = 'lose';
          out.finishReason = '夜幕雷林潜袭失利（3 面战旗耗尽）';
          return out;
        }
        playerRespawnRemain = 3.2;
        out.events.push({
          kind: 'knockout',
          text: `雷影遁形重整中！剩余战旗 ${livesLeft} 面`,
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
            text: '雷影现身!',
            color: 0x66d9e8,
            scaleMul: 1.2,
          });
        }
      }

      const playerPhased = player.inPlay && player.phaseRemain > 0;

      // ================= 2. 第一幕：雷影潜袭 · 【4·虚影】穿雷网/滚雷 & 【3·信标 + 1·侧闪】折跃拔哨 =================
      if (act === 'act1_infiltrate') {
        for (let i = 1; i < roster.length; i += 1) {
          const wb = roster[i];
          if (!wb.inPlay || wb.pveRole !== 'watchBeacon' || wb.hp <= 0) {
            continue;
          }
          const wm = metas.get(wb.id);
          if (!wm) {
            continue;
          }
          wb.x = wb.pinX;
          wb.y = wb.pinY;
          wm.sweepAngle = wrapAngle(wm.sweepAngle + 1.22 * dt);
          if (wm.phaseRewardIcd > 0) {
            wm.phaseRewardIcd = Math.max(0, wm.phaseRewardIcd - dt);
          }

          if (wm.alertRemain > 0) {
            wm.alertRemain = Math.max(0, wm.alertRemain - dt);
            wb.pveShieldIntact = true;
            wb.shieldRemain = Math.max(0.2, wm.alertRemain);
            wb.shieldMul = 0.45;
          } else {
            wb.pveShieldIntact = false;
            wb.shieldRemain = 0;
            wb.shieldMul = 1.0;
          }

          // 回印爆鸣增伤：若雷烽台上的【3·回印】刚被引爆 -> 额外造成雷核过载 -38 HP！
          if (wb.echoMarkRemain > 0) {
            wm.hadEchoMark = true;
          } else if (
            wm.hadEchoMark &&
            frameHits.some((h) => h.victimId === wb.id && h.sourceId === player.id)
          ) {
            wm.hadEchoMark = false;
            applyHpLoss(wb, 38);
            out.floats.push({
              x: wb.x,
              y: wb.y - 1.4,
              text: '⚡回印碎塔 -38!',
              color: 0xffe066,
              scaleMul: 1.28,
            });
          }

          // 旋转雷网扫射扇检测：实体闯入触发警报电击弹开；【4·虚影】潜行穿过获蓄能奖励；【3·信标+1·侧闪】可直接折跃跳过！
          if (player.inPlay) {
            const dx = player.x - wb.x;
            const dy = player.y - wb.y;
            const dist = Math.hypot(dx, dy);
            if (dist >= PVE_CH5_SWEEP_INNER_SAFE && dist <= PVE_CH5_SWEEP_RADIUS) {
              const angToPlayer = Math.atan2(dy, dx);
              const diff = Math.abs(wrapAngle(angToPlayer - wm.sweepAngle));
              if (diff <= PVE_CH5_SWEEP_HALF_RAD) {
                if (playerPhased) {
                  if (wm.phaseRewardIcd <= 0) {
                    wm.phaseRewardIcd = 2.6;
                    healAndChargePlayer(player, 10, 14);
                    out.floats.push({
                      x: player.x,
                      y: player.y - 1.3,
                      text: '👻虚影潜越雷网! 必杀+14!',
                      color: 0x66d9e8,
                      scaleMul: 1.22,
                    });
                  }
                } else if (player.invincibleRemain <= 0 && wm.alertRemain <= 1.2) {
                  wm.alertRemain = 2.6;
                  wm.everAlerted = true;
                  const push = unitOf(dx, dy);
                  player.vx = push.x * 7.2;
                  player.vy = push.y * 7.2;
                  const zap = Math.round(applyHpLoss(player, 18));
                  if (zap > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: wb.id,
                      victimLabel: player.label,
                      sourceLabel: wb.label,
                      damage: zap,
                      knockback: 6,
                      relSpeed: 7,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                  out.floats.push({
                    x: wb.x,
                    y: wb.y - 1.45,
                    text: '🚨雷网警报! 开【4·虚影】或【3·信标+1·侧闪】潜入!',
                    color: 0xff8787,
                    scaleMul: 1.22,
                  });
                }
              }
            }
          }

          // 驱动绑定于该雷烽台的巡天滚雷球环绕运转
          for (let j = 1; j < roster.length; j += 1) {
            const roller = roster[j];
            if (!roller.inPlay || roller.pveRole !== 'thunderRoller') {
              continue;
            }
            const rm = metas.get(roller.id);
            if (!rm || rm.slotIndex !== wm.slotIndex) {
              continue;
            }
            if (rm.phaseRewardIcd > 0) {
              rm.phaseRewardIcd = Math.max(0, rm.phaseRewardIcd - dt);
            }
            rm.orbitAngle = wrapAngle(rm.orbitAngle - 1.55 * dt);
            const tx = wb.x + Math.cos(rm.orbitAngle) * PVE_CH5_ROLLER_ORBIT_R;
            const ty = wb.y + Math.sin(rm.orbitAngle) * PVE_CH5_ROLLER_ORBIT_R;
            roller.x = clamp(tx, 2.2, LARGE_MAP_WIDTH - 2.2);
            roller.y = clamp(ty, 2.2, LARGE_MAP_HEIGHT - 2.2);
            roller.vx = -Math.sin(rm.orbitAngle) * -1.55 * PVE_CH5_ROLLER_ORBIT_R;
            roller.vy = Math.cos(rm.orbitAngle) * -1.55 * PVE_CH5_ROLLER_ORBIT_R;
            roller.invincibleRemain = 999999;

            if (player.inPlay) {
              const dPlayer = Math.hypot(player.x - roller.x, player.y - roller.y);
              if (dPlayer <= player.radius + roller.radius + 0.25) {
                if (playerPhased) {
                  if (rm.phaseRewardIcd <= 0) {
                    rm.phaseRewardIcd = 2.0;
                    const pDir = unitOf(player.vx, player.vy);
                    const nextSpd = Math.max(Math.hypot(player.vx, player.vy), 7.8);
                    player.vx = pDir.x * nextSpd;
                    player.vy = pDir.y * nextSpd;
                    player.allowOverCap = true;
                    healAndChargePlayer(player, 8, 14);
                    spawnArcBurst({
                      kind: 'grazeSlash',
                      ownerId: player.id,
                      x0: player.x,
                      y0: player.y,
                      x1: roller.x,
                      y1: roller.y,
                      remain: 0.34,
                      life: 0.34,
                    });
                    out.floats.push({
                      x: roller.x,
                      y: roller.y - 1.2,
                      text: '⚡虚影穿雷提速!',
                      color: 0x99e9f2,
                      scaleMul: 1.22,
                    });
                  }
                } else if (player.invincibleRemain <= 0 && rm.phaseRewardIcd <= 0) {
                  rm.phaseRewardIcd = 0.85;
                  const push = unitOf(player.x - roller.x, player.y - roller.y);
                  player.vx = push.x * 7.5;
                  player.vy = push.y * 7.5;
                  const shock = Math.round(applyHpLoss(player, 20));
                  if (shock > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: roller.id,
                      victimLabel: player.label,
                      sourceLabel: roller.label,
                      damage: shock,
                      knockback: 7,
                      relSpeed: 8,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                }
              }
            }
          }
        }
      }

      // ================= 3. 第二幕：绕背破盾 · 【1·侧闪】车尾破甲 + 【3·回印 + 2·掠刃】双刺爆印 =================
      if (act === 'act2_backstab') {
        if (urgentActive) {
          urgentRemain = Math.max(0, urgentRemain - dt);
          for (let i = 1; i < roster.length; i += 1) {
            const c = roster[i];
            if (!c.inPlay || c.pveRole !== 'shadowCourier' || c.hp <= 0) {
              continue;
            }
            const cm = metas.get(c.id);
            if (!cm) {
              continue;
            }
            const lane = COURIER_LANES[cm.slotIndex % COURIER_LANES.length];
            const loX = Math.min(lane.xA, lane.xB);
            const hiX = Math.max(lane.xA, lane.xB);
            if (c.x >= hiX) {
              cm.laneDir = -1;
            } else if (c.x <= loX) {
              cm.laneDir = 1;
            }
            if (c.stunRemain <= 0 && c.pinRemain <= 0) {
              const targetY = lane.y;
              const dy = targetY - c.y;
              const vx = cm.laneDir * 6.3;
              const vy = clamp(dy * 2.5, -3.2, 3.2);
              const u = unitOf(vx, vy);
              c.vx = vx;
              c.vy = vy;
              c.facingX = u.x;
              c.facingY = u.y;
            }
            // 对传令骑触发回印爆破或侧闪背刺追加致命伤害
            if (c.echoMarkRemain > 0) {
              cm.hadEchoMark = true;
            } else if (
              cm.hadEchoMark &&
              frameHits.some((h) => h.victimId === c.id && h.sourceId === player.id)
            ) {
              cm.hadEchoMark = false;
              applyHpLoss(c, 45);
            }
          }

          const couriersLeft = roster.filter(
            (u) => u.inPlay && u.pveRole === 'shadowCourier' && u.hp > 0,
          ).length;
          if (couriersLeft === 0) {
            urgentActive = false;
            urgentCompleted = true;
            healAndChargePlayer(player, 95, 100);
            out.events.push({
              kind: 'score',
              text: '★ 紧急军令完成！双路传令骑伏诛：充满【5·千雷穿影】必杀，且识破影牙真身雷频！',
              team: 'red',
            });
            out.floats.push({
              x: player.x,
              y: player.y - 1.5,
              text: '★传令截获 · 【5·千雷穿影】已满!',
              color: 0xffe066,
              scaleMul: 1.36,
            });
          } else if (urgentRemain <= 0) {
            urgentActive = false;
            urgentFailed = true;
            for (let i = 1; i < roster.length; i += 1) {
              if (roster[i].inPlay && roster[i].pveRole === 'shadowCourier') {
                clearSlot(roster[i]);
              }
            }
            out.events.push({
              kind: 'phase',
              text: '紧急军令超时：影刃传令骑遁入夜林，影牙维持满额戒备生命！',
              team: 'blue',
            });
          }
        }

        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          if (!b.inPlay || b.pveRole !== 'shieldBallista' || b.hp <= 0) {
            continue;
          }
          const bm = metas.get(b.id);
          if (!bm) {
            continue;
          }
          b.x = b.pinX;
          b.y = b.pinY;
          if (bm.backstabIcd > 0) {
            bm.backstabIcd = Math.max(0, bm.backstabIcd - dt);
          }

          const toPlayer = player.inPlay
            ? unitOf(player.x - b.x, player.y - b.y)
            : { x: -1, y: 0, dist: 99 };
          const frontDot = toPlayer.x * Math.cos(bm.turretAngle) + toPlayer.y * Math.sin(bm.turretAngle);
          const playerAtRear = player.inPlay && frontDot < -0.12;
          const hitThisFrame = frameHits.some((h) => h.victimId === b.id && h.sourceId === player.id);

          // 检测【3·回印】是否在本帧刚被枪尖/掠刃/侧闪撞窗引爆
          let detonatedEcho = false;
          if (b.echoMarkRemain > 0) {
            bm.hadEchoMark = true;
          } else if (bm.hadEchoMark && hitThisFrame) {
            bm.hadEchoMark = false;
            detonatedEcho = true;
          }

          // 【1·侧闪】瞬移至车尾背刺命中 -> 直接震瘫转向枢机 5s，暴露 ×2.3 车尾雷晶弱点！
          if (playerAtRear && hitThisFrame && bm.brokenRemain <= 0 && bm.backstabIcd <= 0) {
            bm.backstabIcd = 0.8;
            bm.brokenRemain = 5.0;
            b.pveShieldIntact = false;
            b.shieldRemain = 5.0;
            b.shieldMul = 2.3;
            const backstabBonus = Math.round(applyHpLoss(b, 48));
            healAndChargePlayer(player, 18, 22);
            if (backstabBonus > 0) {
              out.extraHits.push({
                victimId: b.id,
                sourceId: player.id,
                victimLabel: b.label,
                sourceLabel: player.label,
                damage: backstabBonus,
                knockback: 0,
                relSpeed: 0,
                threshold: 0,
                hitKind: 'skill',
                activeRamCrit: true,
              });
            }
            out.floats.push({
              x: b.x,
              y: b.y - 1.5,
              text: '⚡侧闪绕背破盾! 弱点易伤×2.3!',
              color: 0x66d9e8,
              scaleMul: 1.34,
            });
          }

          if (detonatedEcho) {
            const echoBurst = playerAtRear || bm.brokenRemain > 0 ? 84 : 42;
            if (playerAtRear && bm.brokenRemain <= 0) {
              bm.brokenRemain = 5.0;
              b.pveShieldIntact = false;
            }
            const appliedEcho = Math.round(applyHpLoss(b, echoBurst));
            healAndChargePlayer(player, 14, 20);
            if (appliedEcho > 0) {
              out.extraHits.push({
                victimId: b.id,
                sourceId: player.id,
                victimLabel: b.label,
                sourceLabel: player.label,
                damage: appliedEcho,
                knockback: 0,
                relSpeed: 0,
                threshold: 0,
                hitKind: 'skill',
                activeRamCrit: true,
              });
            }
            out.floats.push({
              x: b.x,
              y: b.y - 1.75,
              text: `⚡惊雷破印 -${appliedEcho}!`,
              color: 0xffe066,
              scaleMul: 1.36,
            });
          }

          if (bm.brokenRemain > 0) {
            bm.brokenRemain = Math.max(0, bm.brokenRemain - dt);
            b.pveShieldIntact = false;
            b.shieldRemain = Math.max(0.2, bm.brokenRemain);
            b.shieldMul = 2.3;
            b.facingX = Math.cos(bm.turretAngle);
            b.facingY = Math.sin(bm.turretAngle);
            if (bm.brokenRemain <= 0) {
              b.pveShieldIntact = true;
              bm.attackCd = 1.6;
            }
            continue;
          }

          // 未破盾态：缓慢转向追踪玩家（限速 1.12 rad/s），正面玄铁巨盾 88% 减伤，车尾无盾直露
          if (player.inPlay) {
            const desired = Math.atan2(player.y - b.y, player.x - b.x);
            const diff = wrapAngle(desired - bm.turretAngle);
            const maxStep = 1.12 * dt;
            bm.turretAngle = wrapAngle(bm.turretAngle + clamp(diff, -maxStep, maxStep));
          }
          b.facingX = Math.cos(bm.turretAngle);
          b.facingY = Math.sin(bm.turretAngle);
          b.pveShieldIntact = true;
          b.shieldRemain = 0.25;
          b.shieldMul = playerAtRear ? 1.85 : 0.12;

          // 正面连弩齐射：若玩家滞留正面扇区且未开【4·虚影】，周期发射三连劲弩
          bm.attackCd -= dt;
          if (bm.attackCd <= 0) {
            bm.attackCd = 2.7;
            if (
              player.inPlay &&
              !playerPhased &&
              player.invincibleRemain <= 0 &&
              toPlayer.dist <= 8.2 &&
              frontDot >= 0.45
            ) {
              const boltDmg = Math.round(applyHpLoss(player, 22));
              player.vx += b.facingX * 5.2;
              player.vy += b.facingY * 5.2;
              if (boltDmg > 0) {
                out.extraHits.push({
                  victimId: player.id,
                  sourceId: b.id,
                  victimLabel: player.label,
                  sourceLabel: b.label,
                  damage: boltDmg,
                  knockback: 5,
                  relSpeed: 7,
                  threshold: 0,
                  hitKind: 'skill',
                });
              }
              out.floats.push({
                x: b.x,
                y: b.y - 1.4,
                text: '🛡️正面玄盾连弩! 用【1·侧闪】瞬闪车尾背刺!',
                color: 0xffa94d,
                scaleMul: 1.18,
              });
            }
          }
        }
      }

      // ================= 4. 第三幕：千雷破幻 · 暗夜影刃统领【影牙】 =================
      if (act === 'act3_phantom') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay && u.hp > 0);
        if (boss) {
          // 推进场上影刃幻象分身：【4·虚影】滑过秒破假身 (-35 架势)；【5·千雷穿影】横扫清场；普通正面误击假身触发替身电麻
          for (let i = 1; i < roster.length; i += 1) {
            const clone = roster[i];
            if (!clone.inPlay || clone.pveRole !== 'phantomClone') {
              continue;
            }
            clone.x = clone.pinX;
            clone.y = clone.pinY;

            const touchedInPhase =
              playerPhased &&
              Math.hypot(player.x - clone.x, player.y - clone.y) <= player.radius + clone.radius + 0.35;
            const cloneHits = frameHits.filter(
              (h) => h.victimId === clone.id && h.sourceId === player.id,
            );
            const hitByUlt = cloneHits.some((h) => Boolean(h.noUltCredit));

            if (touchedInPhase || hitByUlt) {
              clearSlot(clone);
              healAndChargePlayer(player, 10, 16);
              spawnArcBurst({
                kind: 'phaseEcho',
                ownerId: player.id,
                x: clone.x,
                y: clone.y,
                dirX: player.facingX,
                dirY: player.facingY,
                remain: 0.38,
                life: 0.38,
              });
              if (bossBrokenRemain <= 0) {
                bossPosture = Math.max(0, bossPosture - 38);
                if (bossPosture <= 0) {
                  breakKagePosture(boss, player, roster, out, '⚡虚影破尽幻身!', 80);
                } else {
                  out.floats.push({
                    x: boss.x,
                    y: boss.y - 1.75,
                    text: '👻虚影识破幻象 · 架势 -38!',
                    color: 0x66d9e8,
                    scaleMul: 1.26,
                  });
                }
              }
              continue;
            }

            if (cloneHits.length > 0 || clone.hp <= 0) {
              const cx = clone.x;
              const cy = clone.y;
              clearSlot(clone);
              if (player.inPlay && !playerPhased && player.invincibleRemain <= 0) {
                const decoyZap = Math.round(applyHpLoss(player, 10));
                if (decoyZap > 0) {
                  out.extraHits.push({
                    victimId: player.id,
                    sourceId: boss.id,
                    victimLabel: player.label,
                    sourceLabel: '影刃替身雷符',
                    damage: decoyZap,
                    knockback: 3,
                    relSpeed: 5,
                    threshold: 0,
                    hitKind: 'skill',
                  });
                }
              }
              out.floats.push({
                x: cx,
                y: cy - 1.35,
                text: '💨误击幻象替身! 认准脚下雷核真身或开【千雷/虚影】!',
                color: 0xd0bfff,
                scaleMul: 1.2,
              });
            }
          }

          if (bossBrokenRemain > 0) {
            bossBrokenRemain = Math.max(0, bossBrokenRemain - dt);
            boss.pinLocked = false;
            boss.pinRemain = 0;
            boss.pveBossBroken = true;
            boss.pveShieldIntact = false;
            boss.shieldRemain = Math.max(0.2, bossBrokenRemain);
            boss.shieldMul = 2.3;
            boss.vx *= 0.65;
            boss.vy *= 0.65;

            // 破防窗口内引爆【3·回印】（配合【2·掠刃】重置枪尖连刺）追加高额雷暴斩杀伤害
            const hitBossBroken = frameHits.some(
              (h) => h.victimId === boss.id && h.sourceId === player.id,
            );
            if (boss.echoMarkRemain > 0) {
              bossHadEchoMark = true;
            } else if (bossHadEchoMark && hitBossBroken) {
              bossHadEchoMark = false;
              const burst = Math.round(applyHpLoss(boss, 75));
              if (burst > 0) {
                out.extraHits.push({
                  victimId: boss.id,
                  sourceId: player.id,
                  victimLabel: boss.label,
                  sourceLabel: player.label,
                  damage: burst,
                  knockback: 0,
                  relSpeed: 0,
                  threshold: 0,
                  hitKind: 'skill',
                  activeRamCrit: true,
                });
              }
              out.floats.push({
                x: boss.x,
                y: boss.y - 1.85,
                text: `⚡掠刃爆印追斩 -${burst}!`,
                color: 0xffe066,
                scaleMul: 1.34,
              });
            }

            if (bossBrokenRemain <= 0) {
              boss.pveBossBroken = false;
              boss.pveShieldIntact = true;
              boss.shieldMul = 0.3;
              boss.shieldRemain = 0.3;
              bossPosture = bossMaxPosture;
              enterMirageSplit(boss, roster, out);
            }
          } else {
            boss.pveBossBroken = false;
            boss.pveShieldIntact = true;
            bossTimer -= dt;

            const toPlayer = player.inPlay
              ? unitOf(player.x - boss.x, player.y - boss.y)
              : { x: -1, y: 0, dist: 99 };
            const frontDot = toPlayer.x * boss.facingX + toPlayer.y * boss.facingY;
            const playerBehindBoss = player.inPlay && frontDot < -0.15;
            boss.shieldRemain = 0.3;
            boss.shieldMul = playerBehindBoss ? 1.5 : 0.28;

            const bossHits = frameHits.filter(
              (h) => h.victimId === boss.id && h.sourceId === player.id,
            );
            const hitByOmnislash = bossHits.some((h) => Boolean(h.noUltCredit));

            let detonatedBossEcho = false;
            if (boss.echoMarkRemain > 0) {
              bossHadEchoMark = true;
            } else if (bossHadEchoMark && bossHits.length > 0) {
              bossHadEchoMark = false;
              detonatedBossEcho = true;
            }

            // 1) 王牌判定：【5·千雷穿影】三段瞬斩命中影牙真身 -> 横扫一切幻象直接轰空 100 架势满破防！
            if (hitByOmnislash) {
              breakKagePosture(boss, player, roster, out, '⚡千雷穿影·一闪破幻!', 90);
            } else {
              // 2) 看穿真身【1·侧闪】背刺 或 【3·回印】雷印爆破 -> 瞬间震散全部假身并重创架势！
              let postureDrop = 0;
              let reasonText = '';
              if (playerBehindBoss && bossHits.length > 0 && bossRearIcd <= 0) {
                bossRearIcd = 1.0;
                postureDrop += bossMode === 'mirageSplit' ? 60 : 48;
                reasonText =
                  bossMode === 'mirageSplit' ? '⚡看破真身·侧闪背刺!' : '⚡侧闪绕背突袭!';
              }
              if (detonatedBossEcho) {
                postureDrop += 55;
                reasonText = postureDrop >= 100 ? '⚡背刺惊雷爆印·满破!' : '⚡惊雷回印爆破!';
              }
              if (postureDrop > 0) {
                const dispelled = clearPhantomClones(roster);
                if (dispelled > 0 && bossMode === 'mirageSplit') {
                  boss.pinLocked = false;
                  boss.pinRemain = 0;
                  bossMode = 'stalk';
                  bossTimer = 1.8;
                }
                healAndChargePlayer(player, 18, 24);
                bossPosture = Math.max(0, bossPosture - postureDrop);
                if (bossPosture <= 0) {
                  breakKagePosture(boss, player, roster, out, reasonText, 85);
                } else {
                  out.floats.push({
                    x: boss.x,
                    y: boss.y - 1.8,
                    text: `${reasonText} 架势 -${postureDrop}!`,
                    color: 0x66d9e8,
                    scaleMul: 1.34,
                  });
                }
              }
            }

            // 推进未破防态下影牙的分身结印 / 潜行追猎 / 暗夜一闪疾斩循环
            if (bossBrokenRemain <= 0) {
              if (bossMode === 'mirageSplit') {
                boss.x = boss.pinX;
                boss.y = boss.pinY;
                const liveClones = roster.filter(
                  (u) => u.inPlay && u.pveRole === 'phantomClone',
                ).length;
                if (liveClones === 0) {
                  boss.pinLocked = false;
                  boss.pinRemain = 0;
                  bossMode = 'dashWindup';
                  bossTimer = 1.2;
                  const aim = player.inPlay ? unitOf(player.x - boss.x, player.y - boss.y) : { x: -1, y: 0, dist: 1 };
                  dashX0 = boss.x;
                  dashY0 = boss.y;
                  dashDirX = aim.x;
                  dashDirY = aim.y;
                  dashX1 = clamp(boss.x + aim.x * 19.0, 3.2, LARGE_MAP_WIDTH - 3.2);
                  dashY1 = clamp(boss.y + aim.y * 19.0, 3.2, LARGE_MAP_HEIGHT - 3.2);
                  boss.facingX = aim.x;
                  boss.facingY = aim.y;
                } else if (bossTimer <= 0) {
                  // 三影合击雷暴释放后转入暗夜疾斩
                  clearPhantomClones(roster);
                  boss.pinLocked = false;
                  boss.pinRemain = 0;
                  if (player.inPlay && !playerPhased && player.invincibleRemain <= 0 && toPlayer.dist <= 9.5) {
                    const stormDmg = Math.round(applyHpLoss(player, 28));
                    if (stormDmg > 0) {
                      out.extraHits.push({
                        victimId: player.id,
                        sourceId: boss.id,
                        victimLabel: player.label,
                        sourceLabel: boss.label,
                        damage: stormDmg,
                        knockback: 6,
                        relSpeed: 8,
                        threshold: 0,
                        hitKind: 'skill',
                      });
                    }
                  }
                  const aim = player.inPlay ? unitOf(player.x - boss.x, player.y - boss.y) : { x: -1, y: 0, dist: 1 };
                  bossMode = 'dashWindup';
                  bossTimer = 1.25;
                  dashX0 = boss.x;
                  dashY0 = boss.y;
                  dashDirX = aim.x;
                  dashDirY = aim.y;
                  dashX1 = clamp(boss.x + aim.x * 19.0, 3.2, LARGE_MAP_WIDTH - 3.2);
                  dashY1 = clamp(boss.y + aim.y * 19.0, 3.2, LARGE_MAP_HEIGHT - 3.2);
                  boss.facingX = aim.x;
                  boss.facingY = aim.y;
                }
              } else if (bossMode === 'stalk') {
                boss.pinLocked = false;
                boss.pinRemain = 0;
                if (player.inPlay) {
                  const mv = unitOf(player.x - boss.x, player.y - boss.y);
                  if (mv.dist > 4.2) {
                    boss.vx = mv.x * 4.2;
                    boss.vy = mv.y * 4.2;
                  } else {
                    boss.vx *= 0.8;
                    boss.vy *= 0.8;
                  }
                  // 限制转身速率供玩家【1·侧闪】绕背
                  const curAng = Math.atan2(boss.facingY, boss.facingX);
                  const desAng = Math.atan2(mv.y, mv.x);
                  const nextAng = wrapAngle(curAng + clamp(wrapAngle(desAng - curAng), -1.6 * dt, 1.6 * dt));
                  boss.facingX = Math.cos(nextAng);
                  boss.facingY = Math.sin(nextAng);
                }
                if (bossTimer <= 0) {
                  enterMirageSplit(boss, roster, out);
                }
              } else if (bossMode === 'dashWindup') {
                boss.vx = 0;
                boss.vy = 0;
                boss.facingX = dashDirX;
                boss.facingY = dashDirY;
                if (bossTimer <= 0) {
                  bossMode = 'dashSlash';
                  bossTimer = 1.05;
                  boss.allowOverCap = true;
                  boss.vx = dashDirX * 12.6;
                  boss.vy = dashDirY * 12.6;
                }
              } else if (bossMode === 'dashSlash') {
                boss.allowOverCap = true;
                boss.vx = dashDirX * 12.6;
                boss.vy = dashDirY * 12.6;
                boss.facingX = dashDirX;
                boss.facingY = dashDirY;

                const dPlayer = player.inPlay ? Math.hypot(player.x - boss.x, player.y - boss.y) : 99;
                if (playerPhased && dPlayer <= player.radius + boss.radius + 0.9 && bossPhaseDodgeIcd <= 0) {
                  bossPhaseDodgeIcd = 1.4;
                  healAndChargePlayer(player, 12, 26);
                  bossPosture = Math.max(0, bossPosture - 35);
                  if (bossPosture <= 0) {
                    breakKagePosture(boss, player, roster, out, '👻虚影穿刃反破!', 80);
                  } else {
                    out.floats.push({
                      x: player.x,
                      y: player.y - 1.35,
                      text: '👻虚影穿刃! 必杀+26 & 架势-35!',
                      color: 0x66d9e8,
                      scaleMul: 1.28,
                    });
                  }
                } else if (
                  player.inPlay &&
                  !playerPhased &&
                  player.invincibleRemain <= 0 &&
                  dPlayer <= player.radius + boss.radius + 0.35 &&
                  bossDashHitIcd <= 0
                ) {
                  bossDashHitIcd = 0.85;
                  const slashTaken = Math.round(applyHpLoss(player, 34));
                  player.vx += dashDirX * 7.2;
                  player.vy += dashDirY * 7.2;
                  if (slashTaken > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: boss.id,
                      victimLabel: player.label,
                      sourceLabel: boss.label,
                      damage: slashTaken,
                      knockback: 7,
                      relSpeed: 12,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                }

                if (
                  bossTimer <= 0 ||
                  boss.x <= 4.0 ||
                  boss.x >= LARGE_MAP_WIDTH - 4.0 ||
                  boss.y <= 4.0 ||
                  boss.y >= LARGE_MAP_HEIGHT - 4.0
                ) {
                  bossMode = 'stalk';
                  bossTimer = 2.2;
                  boss.vx = 0;
                  boss.vy = 0;
                }
              }
            }
          }
        }
      }

      // ================= 5. 影刃夜袭卒简单 AI 与增援 =================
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
        const mv = unitOf(player.x - m.x, player.y - m.y);
        m.vx = mv.x * 3.8;
        m.vy = mv.y * 3.8;
        m.facingX = mv.x;
        m.facingY = mv.y;
      }

      if (waveTimer <= 0) {
        const liveMinions = roster.filter((u) => u.inPlay && u.pveRole === 'minion').length;
        if (act === 'act1_infiltrate') {
          waveTimer = 6.2;
          if (liveMinions < 3) {
            const sp = PVE_CH5_WATCH_SPOTS[Math.floor(actElapsed) % PVE_CH5_WATCH_SPOTS.length];
            spawnUnit(roster, 'minion', clamp(sp.x - 5.5, 4, LARGE_MAP_WIDTH - 4), sp.y);
          }
        } else if (act === 'act2_backstab') {
          waveTimer = 6.8;
          if (liveMinions < 3) {
            spawnUnit(roster, 'minion', 48.0, 23.0);
          }
        } else if (act === 'act3_phantom') {
          waveTimer = 8.0;
          const boss = roster.find((u) => u.id === bossId && u.inPlay);
          if (boss && liveMinions < 2) {
            spawnUnit(roster, 'minion', clamp(boss.x + 4.2, 4, LARGE_MAP_WIDTH - 4), boss.y);
          }
        }
      }

      // ================= 6. 结算敌军阵亡、阶段推进与通关 =================
      for (let i = 1; i < roster.length; i += 1) {
        const u = roster[i];
        if (!u.inPlay || u.hp > 0) {
          continue;
        }
        const role = u.pveRole ?? 'minion';
        if (role === 'thunderRoller') {
          u.hp = u.maxHp;
          continue;
        }

        const um = metas.get(u.id);
        const ux = u.x;
        const uy = u.y;
        const uLabel = u.label;
        const slotIdx = um?.slotIndex ?? 0;
        const cleanStealth = role === 'watchBeacon' && !(um?.everAlerted ?? false);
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
          bountyShutdown: role !== 'minion' && role !== 'phantomClone',
          killerStreak: combo,
        });

        if (role === 'watchBeacon') {
          beaconsDestroyed += 1;
          // 同步销毁隶属该雷烽台的巡天滚雷球
          for (let j = 1; j < roster.length; j += 1) {
            if (
              roster[j].inPlay &&
              roster[j].pveRole === 'thunderRoller' &&
              metas.get(roster[j].id)?.slotIndex === slotIdx
            ) {
              clearSlot(roster[j]);
            }
          }
          if (cleanStealth) {
            stealthAssassinations += 1;
            healAndChargePlayer(player, 36, 36);
            out.floats.push({
              x: ux,
              y: uy - 1.4,
              text: `⚡幽影零警报拔哨! (${beaconsDestroyed}/3) 必杀+36!`,
              color: 0x66d9e8,
              scaleMul: 1.34,
            });
          } else {
            healAndChargePlayer(player, 22, 22);
          }
          out.events.push({
            kind: 'knockout',
            text: `拔除${uLabel}（${beaconsDestroyed}/${PVE_CH5_BEACON_TARGET}）`,
            team: 'red',
          });
          if (beaconsDestroyed >= PVE_CH5_BEACON_TARGET) {
            startAct2(roster, out);
            return out;
          }
        } else if (role === 'shieldBallista') {
          ballistasDestroyed += 1;
          healAndChargePlayer(player, 35, 28);
          out.events.push({
            kind: 'knockout',
            text: `摧毁${uLabel}（${ballistasDestroyed}/${PVE_CH5_BALLISTA_TARGET}）`,
            team: 'red',
          });
          if (ballistasDestroyed === 1 && !urgentTriggered) {
            triggerUrgentCouriers(roster, out);
          }
          if (ballistasDestroyed >= PVE_CH5_BALLISTA_TARGET) {
            startAct3(roster, out);
            return out;
          }
        } else if (role === 'shadowCourier') {
          healAndChargePlayer(player, 24, 32);
        } else if (role === 'boss') {
          clearPhantomClones(roster);
          cleared = true;
          out.finished = 'win';
          out.finishReason = '暗夜影刃统领·影牙已伏诛，夜幕雷林肃清！';
          out.events.push({
            kind: 'score',
            text: '★ 战役胜利！闪弧以千雷残影斩落暗夜影刃统领【影牙】！',
            team: 'red',
          });
          return out;
        }
      }

      return out;
    },

    snapshot(roster, elapsedSec) {
      const markers: PveObjectiveMarker[] = [];
      const telegraphs: PveTelegraph[] = [];
      const links: PveChainLink[] = [];

      if (act === 'act1_infiltrate') {
        for (let i = 1; i < roster.length; i += 1) {
          const u = roster[i];
          if (u.inPlay && u.pveRole === 'watchBeacon') {
            markers.push({
              id: `wb-${u.id}`,
              kind: 'watchBeacon',
              label: u.label,
              x: u.x,
              y: u.y,
            });
          }
        }
      } else if (act === 'act2_backstab') {
        for (let i = 1; i < roster.length; i += 1) {
          const u = roster[i];
          if (!u.inPlay) {
            continue;
          }
          if (u.pveRole === 'shieldBallista') {
            markers.push({
              id: `sb-${u.id}`,
              kind: 'shieldBallista',
              label: u.label,
              x: u.x,
              y: u.y,
            });
          } else if (u.pveRole === 'shadowCourier') {
            markers.push({
              id: `sc-${u.id}`,
              kind: 'shadowCourier',
              label: u.label,
              x: u.x,
              y: u.y,
              urgent: true,
            });
          }
        }
      }

      let bossHud: PveBossHudState | null = null;
      if (act === 'act3_phantom') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay);
        if (boss) {
          markers.push({
            id: `boss-${boss.id}`,
            kind: 'boss',
            label: '影牙·真身',
            x: boss.x,
            y: boss.y,
          });
          for (let i = 1; i < roster.length; i += 1) {
            const c = roster[i];
            if (c.inPlay && c.pveRole === 'phantomClone') {
              links.push({
                fromX: c.x,
                fromY: c.y,
                toX: boss.x,
                toY: boss.y,
                kind: 'mirageTether',
              });
            }
          }
          if (bossMode === 'dashWindup') {
            telegraphs.push({
              kind: 'corridor',
              x0: dashX0,
              y0: dashY0,
              x1: dashX1,
              y1: dashY1,
              halfWidth: 1.45,
              progress: clamp(1 - bossTimer / 1.25, 0.08, 1),
            });
          } else if (bossMode === 'mirageSplit') {
            telegraphs.push({
              kind: 'quake',
              x: 50.0,
              y: 23.0,
              radius: 5.8,
              progress: clamp(1 - bossTimer / 5.6, 0.08, 1),
            });
          }

          const stateTag =
            bossBrokenRemain > 0
              ? `破防眩晕 ${bossBrokenRemain.toFixed(1)}s (×2.3 易伤)`
              : bossMode === 'mirageSplit'
                ? '三影分身阵（开【千雷穿影/虚影】或认准雷核真身背刺）'
                : bossMode === 'dashWindup'
                  ? '暗夜一闪蓄力（开【4·虚影】无伤穿刃反破）'
                  : bossMode === 'dashSlash'
                    ? '暗夜一闪疾斩中！'
                    : '影步游猎（【1·侧闪】绕背 + 【回印+掠刃】破防）';

          bossHud = {
            ballId: boss.id,
            name: '暗夜影刃统领 · 影牙',
            title: urgentCompleted ? '雷频已被识破 · 三影分身主帅' : '夜幕影刃宗主 · 三影分身主帅',
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: Math.round(boss.maxHp),
            posture: Math.max(0, Math.round(bossPosture)),
            maxPosture: bossMaxPosture,
            brokenRemain: bossBrokenRemain,
            stateTag,
          };
        }
      }

      const urgentHud: PveUrgentState | null = urgentTriggered
        ? {
            active: urgentActive,
            completed: urgentCompleted,
            failed: urgentFailed,
            title: '截杀南北 2 名影刃传令骑（【1·侧闪】追身背刺）',
            remainSec: urgentRemain,
            totalSec: urgentTotal,
            hudActiveLabel: '⚡ 紧急军令：侧闪截杀 2 名影刃传令骑',
            hudDoneLabel: '★ 紧急军令完成：双传令骑伏诛 · 【千雷穿影】已满',
            hudFailLabel: '✕ 紧急军令超时：影刃传令骑已脱逃',
            resultLabel: '紧急军令（侧闪截杀传令骑）',
          }
        : null;

      let actIndex: 1 | 2 | 3 = 1;
      let actBadge = '第一幕 · 雷影潜袭';
      let objectiveTitle = '开【虚影】穿雷网或【信标+侧闪】折跃拔除 3 座暗哨雷烽台';
      let objectiveCountText = `${beaconsDestroyed} / ${PVE_CH5_BEACON_TARGET}`;
      let objectiveProgress = beaconsDestroyed;
      let objectiveTarget = PVE_CH5_BEACON_TARGET;
      let objectiveTone: 'flag' | 'siege' | 'boss' = 'flag';
      let hookTip =
        '按【4·虚影】无伤穿过雷网扫射扇与滚雷球，或朝阵内空地放【3·回印】立雷影信标接【1·侧闪】远距折跃拔哨！';

      if (act === 'act2_backstab') {
        actIndex = 2;
        actBadge = '第二幕 · 绕背破盾';
        objectiveTitle = '【1·侧闪】瞬移绕背并【3·回印+2·掠刃】摧毁 3 辆玄盾连弩车';
        objectiveCountText = `${ballistasDestroyed} / ${PVE_CH5_BALLISTA_TARGET}`;
        objectiveProgress = ballistasDestroyed;
        objectiveTarget = PVE_CH5_BALLISTA_TARGET;
        objectiveTone = 'siege';
        hookTip =
          '正面巨盾减伤 88%！对连弩车放【1·侧闪】瞬移车尾震瘫护盾（×2.3 易伤），衔接【3·回印 + 2·掠刃】重置枪尖连刺爆印！';
      } else if (act === 'act3_phantom') {
        actIndex = 3;
        actBadge = '第三幕 · 千雷破幻';
        objectiveTitle = '看穿真身背刺或开【5·千雷穿影 / 4·虚影】破幻击败【影牙】';
        objectiveCountText = cleared ? '已讨伐' : '决战中';
        objectiveProgress = cleared ? 1 : 0;
        objectiveTarget = 1;
        objectiveTone = 'boss';
        hookTip =
          '三影分身时冲入阵心开【5·千雷穿影】三连全收一击满破防，或开【4·虚影】滑破假身、认准脚下雷核真身【1·侧闪】背刺！';
      }

      return {
        chapterId: 'ch5_arc',
        chapterTitle: '第五章：暗夜惊雷',
        hero: 'arc',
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
        maxLives: PVE_CH5_MAX_LIVES,
        gateX: LARGE_MAP_WIDTH,
        gateIntact: false,
        gateLocks: emptyLocks,
        urgent: urgentHud,
        boss: bossHud,
        markers,
        telegraphs,
        links,
        sweepCones: currentSweepCones(roster),
        grade: computeGrade(elapsedSec),
        cleared,
      };
    },
  };
}
