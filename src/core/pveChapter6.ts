import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import { applyHpLoss } from './hpLoss';
import type { PveChapter1Controller, PveChapter1TickOut } from './pveChapter1';
import type {
  PveActId,
  PveBossHudState,
  PveBunkerPad,
  PveChainLink,
  PveGateLock,
  PveGrade,
  PveHunterTrap,
  PveObjectiveMarker,
  PveTelegraph,
  PveUnitRole,
  PveUrgentState,
} from './pveTypes';
import { clearStake, getStake } from './ropeStakes';
import { TEAM_META } from './teamMeta';
import { ULT_ENERGY_MAX } from './ultEnergy';
import { spawnWellBurst } from './wellSkillFx';

export const PVE_CH6_POOL_SIZE = 30;
export const PVE_CH6_PLAYER_MAX_HP = 360;
export const PVE_CH6_MAX_LIVES = 3;
export const PVE_CH6_TIME_LIMIT_SEC = 300;

export const PVE_CH6_OUTLAW_TARGET = 6;
export const PVE_CH6_CANNON_TARGET = 3;
export const PVE_CH6_ESCAPE_X = 78.0;

/** 第一幕：西峡突围掠夺骑三条冲锋走廊（避开四象限战术石墩 26/58, 15/31） */
const OUTLAW_LANES_Y = [19.6, 23.0, 26.4] as const;

/** 第二幕：三组「金铁拒马堡圈 ↔ 荒原捕兽铁夹坑」（间距 4.6 格 < 【2·易位】5.8 格射程，供玩家踏上铁夹坑一键换位诱捕！） */
export const PVE_CH6_ACT2_SETUPS = [
  {
    id: 'trap_north',
    cannonLabel: '北崖铁障重炮官',
    trapLabel: '北崖捕兽铁夹坑',
    bunkerX: 41.0,
    bunkerY: 10.5,
    bunkerRadius: 2.5,
    trapX: 36.4,
    trapY: 10.5,
    trapRadius: 2.35,
  },
  {
    id: 'trap_east',
    cannonLabel: '东谷铁障重炮官',
    trapLabel: '东谷捕兽铁夹坑',
    bunkerX: 68.0,
    bunkerY: 23.0,
    bunkerRadius: 2.5,
    trapX: 63.4,
    trapY: 23.0,
    trapRadius: 2.35,
  },
  {
    id: 'trap_south',
    cannonLabel: '南崖铁障重炮官',
    trapLabel: '南崖捕兽铁夹坑',
    bunkerX: 41.0,
    bunkerY: 35.5,
    bunkerRadius: 2.5,
    trapX: 36.4,
    trapY: 35.5,
    trapRadius: 2.35,
  },
] as const;

/** 第三幕：围猎狂暴巨角兽王的三座可自动重装巨型缚兽铁夹坑 */
export const PVE_CH6_ACT3_TRAPS = [
  { id: 'boss_trap_nw', label: '北猎场缚兽铁夹', x: 40.0, y: 11.5, radius: 2.45 },
  { id: 'boss_trap_e', label: '东猎场缚兽铁夹', x: 64.0, y: 23.0, radius: 2.45 },
  { id: 'boss_trap_sw', label: '南猎场缚兽铁夹', x: 40.0, y: 34.5, radius: 2.45 },
] as const;

/** 第二幕紧急军令：荒原金角灵兽巡回航点 */
const GOLDEN_STAG_LOOP = [
  { x: 44.0, y: 18.5 },
  { x: 54.0, y: 18.5 },
  { x: 54.0, y: 27.5 },
  { x: 44.0, y: 27.5 },
] as const;

type Ch6UnitMeta = {
  role: PveUnitRole;
  slotIndex: number;
  aiClock: number;
  attackCd: number;
  laneY: number;
  waypointIdx: number;
  brokenRemain: number;
  tripHandled: boolean;
  leftBunkerNotified: boolean;
};

type BeastBossMode = 'prowl' | 'stampedeWindup' | 'stampedeCharge' | 'broken';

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

export function createPveChapter6Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 34.0,
    y: 23.0,
    color: TEAM_META.red.main,
    label: '井绳',
    facingX: -1,
    facingY: 0,
    hp: PVE_CH6_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 34.0,
    spawnY: 23.0,
    hero: 'well',
  });
  player.maxHp = PVE_CH6_PLAYER_MAX_HP;
  player.hp = PVE_CH6_PLAYER_MAX_HP;
  balls.push(player);

  for (let i = 0; i < PVE_CH6_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `猎匪${i + 1}`,
      facingX: 1,
      facingY: 0,
      hp: 26,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 42,
      spawnY: 23,
      hero: 'well',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

export function createPveChapter6Controller(): PveChapter1Controller {
  const metas = new Map<number, Ch6UnitMeta>();
  const emptyLocks: readonly PveGateLock[] = [];

  let act: PveActId = 'act1_canyon';
  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH6_MAX_LIVES;
  let playerRespawnRemain = 0;
  let waveTimer = 0;
  let actElapsed = 0;

  // 第一幕：拦截 6 骑向东突围的荒原掠夺骑
  let outlawsIntercepted = 0;
  let outlawSpawnTimer = 0;
  let outlawWaveSeq = 0;

  // 第二幕：3 名金铁堡圈内的铁障重炮官 + 3 座捕兽铁夹坑 + 金角灵兽紧急军令
  let cannonsDefeated = 0;
  let act2TrapArmed: [boolean, boolean, boolean] = [true, true, true];
  let act2TrapRearm: [number, number, number] = [0, 0, 0];
  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 26;

  // 第三幕：狂暴巨角兽王 · 饕鬃 + 3 座重型缚兽铁夹坑
  let bossId = -1;
  let bossMaxHp = 960;
  let bossPosture = 100;
  const bossMaxPosture = 100;
  let bossMode: BeastBossMode = 'prowl';
  let bossTimer = 0;
  let bossBrokenRemain = 0;
  let bossReelIcd = 0;
  let bossResonanceIcd = 0;
  let bossChargeHitIcd = 0;
  let act3TrapArmed: [boolean, boolean, boolean] = [true, true, true];
  let act3TrapRearm: [number, number, number] = [0, 0, 0];
  let chargeX0 = 56;
  let chargeY0 = 23;
  let chargeX1 = 30;
  let chargeY1 = 23;
  let chargeDirX = -1;
  let chargeDirY = 0;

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
      laneY?: number;
      waypointIdx?: number;
      facingX?: number;
      facingY?: number;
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
    b.facingX = opts.facingX ?? -1;
    b.facingY = opts.facingY ?? 0;

    let maxHp = opts.maxHp ?? opts.hp ?? 26;
    let initHp = opts.hp ?? maxHp;
    if (role === 'minion') {
      b.radius = 0.55;
      maxHp = opts.maxHp ?? 26;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '荒原猎匪';
      b.color = 0xd97706;
    } else if (role === 'outlawRider') {
      b.radius = 0.9;
      maxHp = opts.maxHp ?? 132;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '突围掠夺骑';
      b.color = 0xe8590c;
      b.pveShieldIntact = true;
      b.pveHookPriority = 2;
      b.facingX = 1;
      b.facingY = 0;
    } else if (role === 'cliffCannon') {
      b.radius = 1.08;
      maxHp = opts.maxHp ?? 235;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '铁障重炮官';
      b.color = 0xc92a2a;
      b.pveShieldIntact = true;
      b.pveHookPriority = 2;
      b.pinLocked = true;
      b.pinRemain = 999999;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'goldenStag') {
      b.radius = 0.85;
      maxHp = opts.maxHp ?? 88;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '荒原金角灵兽';
      b.color = 0xfab005;
      b.pveHookPriority = 2;
    } else if (role === 'boss') {
      b.radius = 1.58;
      maxHp = opts.maxHp ?? 960;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '狂暴巨角兽王·饕鬃';
      b.color = 0xb45309;
      b.pveShieldIntact = true;
      b.pveHookPriority = 2;
    }

    b.maxHp = maxHp;
    b.hp = initHp;

    metas.set(b.id, {
      role,
      slotIndex: opts.slotIndex ?? 0,
      aiClock: (b.id % 7) * 0.25,
      attackCd: 2.2 + (opts.slotIndex ?? 0) * 0.65,
      laneY: opts.laneY ?? b.y,
      waypointIdx: opts.waypointIdx ?? 0,
      brokenRemain: 0,
      tripHandled: false,
      leftBunkerNotified: false,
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

  const spawnOutlawPairIfNeeded = (roster: BallBody[]): void => {
    const neededTotal = PVE_CH6_OUTLAW_TARGET - outlawsIntercepted;
    const targetLive = Math.min(2, neededTotal);
    while (
      roster.filter((u) => u.inPlay && u.pveRole === 'outlawRider' && u.hp > 0).length < targetLive
    ) {
      const idx = outlawWaveSeq;
      outlawWaveSeq += 1;
      const laneY = OUTLAW_LANES_Y[idx % OUTLAW_LANES_Y.length];
      const sx = 9.0 + (idx % 2) * 3.8;
      const rider = spawnUnit(roster, 'outlawRider', sx, laneY, {
        label: `突围掠夺骑·${(idx % 6) + 1}`,
        slotIndex: idx,
        laneY,
        facingX: 1,
        facingY: 0,
        important: true,
      });
      if (!rider) {
        break;
      }
      rider.vx = 7.1;
      rider.vy = 0;
    }
  };

  const currentHunterTraps = (): PveHunterTrap[] => {
    if (act === 'act2_swaptrap') {
      return PVE_CH6_ACT2_SETUPS.map((sp, idx) => ({
        id: sp.id,
        label: sp.trapLabel,
        x: sp.trapX,
        y: sp.trapY,
        radius: sp.trapRadius,
        armed: act2TrapArmed[idx] ?? false,
        rearmRemain: act2TrapRearm[idx] ?? 0,
      }));
    }
    if (act === 'act3_beastking') {
      return PVE_CH6_ACT3_TRAPS.map((tr, idx) => ({
        id: tr.id,
        label: tr.label,
        x: tr.x,
        y: tr.y,
        radius: tr.radius,
        armed: act3TrapArmed[idx] ?? false,
        rearmRemain: act3TrapRearm[idx] ?? 0,
      }));
    }
    return [];
  };

  const currentBunkerPads = (roster: readonly BallBody[]): PveBunkerPad[] => {
    if (act !== 'act2_swaptrap') {
      return [];
    }
    return PVE_CH6_ACT2_SETUPS.map((sp, idx) => {
      const cannon = roster.find(
        (u) => u.inPlay && u.pveRole === 'cliffCannon' && metas.get(u.id)?.slotIndex === idx,
      );
      const occupied = Boolean(
        cannon && Math.hypot(cannon.x - sp.bunkerX, cannon.y - sp.bunkerY) <= sp.bunkerRadius,
      );
      return {
        x: sp.bunkerX,
        y: sp.bunkerY,
        radius: sp.bunkerRadius,
        occupied,
      };
    });
  };

  const setupAct1 = (roster: BallBody[]): void => {
    act = 'act1_canyon';
    actElapsed = 0;
    waveTimer = 5.5;
    outlawsIntercepted = 0;
    outlawSpawnTimer = 0.6;
    outlawWaveSeq = 0;

    spawnOutlawPairIfNeeded(roster);
    spawnUnit(roster, 'minion', 44.0, 17.5);
    spawnUnit(roster, 'minion', 44.0, 28.5);
  };

  const startAct2 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act2_swaptrap';
    actElapsed = 0;
    waveTimer = 6.0;
    cannonsDefeated = 0;
    act2TrapArmed = [true, true, true];
    act2TrapRearm = [0, 0, 0];
    urgentTriggered = false;
    urgentActive = false;
    urgentCompleted = false;
    urgentFailed = false;
    urgentRemain = 0;

    const player = roster[0];
    if (player) {
      player.spawnX = 28.0;
      player.spawnY = 23.0;
      healAndChargePlayer(player, 85, 30);
    }

    for (let idx = 0; idx < PVE_CH6_ACT2_SETUPS.length; idx += 1) {
      const sp = PVE_CH6_ACT2_SETUPS[idx];
      spawnUnit(roster, 'cliffCannon', sp.bunkerX, sp.bunkerY, {
        label: sp.cannonLabel,
        slotIndex: idx,
        facingX: -1,
        facingY: 0,
        important: true,
      });
    }

    if (out) {
      out.events.push({
        kind: 'phase',
        text: '第二幕：移形易位 — 重炮官在金铁堡圈内减伤 90%！踏上堡外捕兽铁夹坑按【2·易位】将其直接换进巨夹碎甲！',
        team: 'red',
      });
      if (player) {
        out.floats.push({
          x: player.x,
          y: player.y - 1.35,
          text: '第二幕 · 踏夹【2·易位】诱捕重炮官',
          color: 0xffd43b,
          scaleMul: 1.3,
        });
      }
    }
  };

  const triggerUrgentStags = (roster: BallBody[], out: PveChapter1TickOut): void => {
    if (urgentTriggered) {
      return;
    }
    urgentTriggered = true;
    urgentActive = true;
    urgentRemain = urgentTotal;

    for (let k = 0; k < 2; k += 1) {
      const wpIdx = (k * 2) % GOLDEN_STAG_LOOP.length;
      const wp = GOLDEN_STAG_LOOP[wpIdx];
      spawnUnit(roster, 'goldenStag', wp.x, wp.y, {
        label: k === 0 ? '荒原金角灵兽·奔雷' : '荒原金角灵兽·逐日',
        slotIndex: k,
        waypointIdx: (wpIdx + 1) % GOLDEN_STAG_LOOP.length,
        important: true,
      });
    }

    out.events.push({
      kind: 'phase',
      text: '⚡紧急军令（26s）：中谷闯入 2 头荒原金角灵兽！用【3·索桩+4·回索】绊倒或【2·易位】换入铁夹生擒，充满【天罗锁井】！',
      team: 'blue',
    });
    const player = roster[0];
    if (player) {
      out.floats.push({
        x: player.x,
        y: player.y - 1.45,
        text: '⚡紧急：绊马索生擒 2 头金角灵兽!',
        color: 0xffd43b,
        scaleMul: 1.28,
      });
    }
  };

  const startAct3 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    urgentActive = false;
    act = 'act3_beastking';
    actElapsed = 0;
    waveTimer = 7.8;

    bossMaxHp = urgentCompleted ? 780 : 960;
    bossPosture = bossMaxPosture;
    bossMode = 'stampedeWindup';
    bossTimer = 1.45;
    bossBrokenRemain = 0;
    bossReelIcd = 0;
    bossResonanceIcd = 0;
    bossChargeHitIcd = 0;
    act3TrapArmed = [true, true, true];
    act3TrapRearm = [0, 0, 0];

    const player = roster[0];
    if (player) {
      player.spawnX = 30.0;
      player.spawnY = 23.0;
      if (player.x > 44) {
        player.x = 30.0;
        player.y = 23.0;
        player.vx = 0;
        player.vy = 0;
      }
      healAndChargePlayer(player, 120, 45);
    }

    const beast = spawnUnit(roster, 'boss', 56.0, 23.0, {
      label: '狂暴巨角兽王·饕鬃',
      hp: bossMaxHp,
      maxHp: bossMaxHp,
      facingX: -1,
      facingY: 0,
      important: true,
    });
    bossId = beast?.id ?? -1;

    chargeX0 = 56.0;
    chargeY0 = 23.0;
    chargeDirX = -1;
    chargeDirY = 0;
    chargeX1 = 30.0;
    chargeY1 = 23.0;

    if (out) {
      out.events.push({
        kind: 'phase',
        text: urgentCompleted
          ? '决战开启：灵兽驯服，【狂暴巨角兽王·饕鬃】兽威受挫（780 HP）！投【5·天罗锁井】或横拉【索桩+回索】掀翻冲锋！'
          : '决战开启：【狂暴巨角兽王·饕鬃】冲出兽栏！用【5·天罗锁井】、【索桩+回索】绊马或踏铁夹【2·易位】破甲！',
        team: 'red',
      });
      if (beast) {
        out.floats.push({
          x: beast.x,
          y: beast.y - 1.9,
          text: '狂暴巨角兽王 · 饕鬃 咆哮出阵!',
          color: 0xff922b,
          scaleMul: 1.36,
        });
      }
    }
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (!cleared) {
      return 'F';
    }
    const deaths = PVE_CH6_MAX_LIVES - livesLeft;
    if (deaths === 0 && urgentCompleted && elapsedSec <= 225) {
      return 'S';
    }
    if (deaths <= 1 && (urgentCompleted || elapsedSec <= 250)) {
      return 'A';
    }
    return 'B';
  };

  const breakBeastPosture = (
    boss: BallBody,
    player: BallBody,
    out: PveChapter1TickOut,
    bannerText: string,
    bonusDmg: number,
  ): void => {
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
    boss.shieldMul = 2.35;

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
    healAndChargePlayer(player, 36, 25);
    spawnWellBurst({
      kind: 'ultNet',
      ownerId: player.id,
      x: boss.x,
      y: boss.y,
      radius: 2.8,
      closing: true,
      remain: 0.45,
      life: 0.45,
    });
    out.floats.push({
      x: boss.x,
      y: boss.y - 1.9,
      text: `${bannerText} 破防 6s (×2.35)!`,
      color: 0xffe066,
      scaleMul: 1.42,
    });
    out.events.push({
      kind: 'score',
      text: '巨兽石甲崩裂！饕鬃倒地 6 秒承受 ×2.35 伤害（贴桩开【1·索爆】双心轰杀）！',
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
      livesLeft = PVE_CH6_MAX_LIVES;
      playerRespawnRemain = 0;
      cleared = false;
      failed = false;
      bossId = -1;

      const player = roster[0];
      if (player) {
        player.hero = 'well';
        player.label = '井绳';
        player.team = 'red';
        player.pveRole = undefined;
        player.maxHp = PVE_CH6_PLAYER_MAX_HP;
        player.hp = PVE_CH6_PLAYER_MAX_HP;
        player.x = 34.0;
        player.y = 23.0;
        player.spawnX = 34.0;
        player.spawnY = 23.0;
        player.vx = 0;
        player.vy = 0;
        player.facingX = -1;
        player.facingY = 0;
        player.inPlay = true;
        clearStake(player.id);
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
      if (nextAct === 'act1_canyon') {
        for (let i = 1; i < roster.length; i += 1) {
          clearSlot(roster[i]);
        }
        setupAct1(roster);
      } else if (nextAct === 'act2_swaptrap') {
        startAct2(roster);
      } else if (nextAct === 'act3_beastking') {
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
      if (bossReelIcd > 0) {
        bossReelIcd = Math.max(0, bossReelIcd - dt);
      }
      if (bossResonanceIcd > 0) {
        bossResonanceIcd = Math.max(0, bossResonanceIcd - dt);
      }
      if (bossChargeHitIcd > 0) {
        bossChargeHitIcd = Math.max(0, bossChargeHitIcd - dt);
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
          out.finishReason = '断崖猎谷失守（3 面战旗耗尽）';
          return out;
        }
        playerRespawnRemain = 3.2;
        out.events.push({
          kind: 'knockout',
          text: `荒原猎阵重整中！剩余战旗 ${livesLeft} 面`,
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
            text: '猎索重张!',
            color: 0xffd43b,
            scaleMul: 1.2,
          });
        }
      }

      const playerStake = getStake(player.id);

      // ================= 2. 第一幕：绊马锁峡 · 【3·索桩 + 4·回索】跨道绊翻突围骑 + 【1·索爆】双心清场 =================
      if (act === 'act1_canyon') {
        outlawSpawnTimer -= dt;
        if (outlawSpawnTimer <= 0) {
          outlawSpawnTimer = 1.6;
          spawnOutlawPairIfNeeded(roster);
        }

        for (let i = 1; i < roster.length; i += 1) {
          const rider = roster[i];
          if (!rider.inPlay || rider.pveRole !== 'outlawRider' || rider.hp <= 0) {
            continue;
          }
          const rm = metas.get(rider.id);
          if (!rm) {
            continue;
          }

          // 检测是否被【4·回索】绊马线拉紧定身、或撞上了【3·索桩】路障、或被【5·天罗锁井】困锁！
          const clotheslinedByReel = rider.pinLocked && rider.pinRemain > 0;
          const trippedOnStake = Boolean(
            playerStake &&
              Math.hypot(rider.x - playerStake.x, rider.y - playerStake.y) <=
                rider.radius + playerStake.radius + 0.36,
          );

          if ((clotheslinedByReel || trippedOnStake) && !rm.tripHandled) {
            rm.tripHandled = true;
            rm.brokenRemain = 4.8;
            rider.pveShieldIntact = false;
            rider.shieldRemain = 4.8;
            rider.shieldMul = 2.4;
            rider.vx = 0;
            rider.vy = 0;
            rider.pinLocked = true;
            rider.pinRemain = Math.max(rider.pinRemain, 2.4);
            rider.pinX = rider.x;
            rider.pinY = rider.y;

            const fallDmg = Math.round(applyHpLoss(rider, clotheslinedByReel ? 44 : 28));
            healAndChargePlayer(player, 14, 18);
            if (fallDmg > 0) {
              out.extraHits.push({
                victimId: rider.id,
                sourceId: player.id,
                victimLabel: rider.label,
                sourceLabel: player.label,
                damage: fallDmg,
                knockback: 0,
                relSpeed: 0,
                threshold: 0,
                hitKind: 'skill',
                activeRamCrit: true,
              });
            }
            out.floats.push({
              x: rider.x,
              y: rider.y - 1.4,
              text: clotheslinedByReel
                ? '⛓️回索绊马落鞍! 易伤×2.4 · 接【1·索爆】!'
                : '🪵撞桩翻马! 易伤×2.4!',
              color: 0xffe066,
              scaleMul: 1.32,
            });
          }

          if (rm.brokenRemain > 0) {
            rm.brokenRemain = Math.max(0, rm.brokenRemain - dt);
            rider.pveShieldIntact = false;
            rider.shieldRemain = Math.max(0.2, rm.brokenRemain);
            rider.shieldMul = 2.4;
            if (rider.pinRemain <= 0) {
              rider.pinLocked = false;
              rider.vx = 2.2;
              rider.vy = 0;
            }
            if (rm.brokenRemain <= 0) {
              rm.tripHandled = false;
              rider.pinLocked = false;
              rider.pinRemain = 0;
              rider.pveShieldIntact = true;
            }
            continue;
          }

          // 未被绊倒时：披狂奔兽皮甲（减伤 80%）一心朝东侧逃亡山口狂飙突围
          rider.pveShieldIntact = true;
          rider.shieldRemain = 0.25;
          rider.shieldMul = 0.2;
          const vy = clamp((rm.laneY - rider.y) * 2.0, -2.6, 2.6);
          rider.vx = 7.1;
          rider.vy = vy;
          const u = unitOf(rider.vx, rider.vy);
          rider.facingX = u.x;
          rider.facingY = u.y;

          if (rider.x >= PVE_CH6_ESCAPE_X) {
            clearSlot(rider);
            outlawSpawnTimer = Math.min(outlawSpawnTimer, 0.5);
            out.floats.push({
              x: PVE_CH6_ESCAPE_X - 2.5,
              y: rm.laneY - 1.2,
              text: '⚠️掠夺骑脱逃! 横投【3·索桩】按【4·回索】拦路绊马!',
              color: 0xff8787,
              scaleMul: 1.2,
            });
          }
        }
      }

      // ================= 3. 第二幕：移形易位 · 踏上捕兽铁夹坑施放【2·易位】将铁障重炮官直接换入巨夹 =================
      if (act === 'act2_swaptrap') {
        for (let t = 0; t < 3; t += 1) {
          if (!act2TrapArmed[t] && act2TrapRearm[t] > 0) {
            act2TrapRearm[t] = Math.max(0, act2TrapRearm[t] - dt);
            if (act2TrapRearm[t] <= 0) {
              act2TrapArmed[t] = true;
            }
          }
        }

        if (urgentActive) {
          urgentRemain = Math.max(0, urgentRemain - dt);
          for (let i = 1; i < roster.length; i += 1) {
            const stag = roster[i];
            if (!stag.inPlay || stag.pveRole !== 'goldenStag' || stag.hp <= 0) {
              continue;
            }
            const sm = metas.get(stag.id);
            if (!sm) {
              continue;
            }
            // 检测金角灵兽是否被【3·索桩+4·回索】绊马定身或被【2·易位】换进捕兽铁夹坑
            const pinnedByReel = stag.pinLocked && stag.pinRemain > 0;
            let hitTrapIdx = -1;
            for (let t = 0; t < PVE_CH6_ACT2_SETUPS.length; t += 1) {
              const tr = PVE_CH6_ACT2_SETUPS[t];
              if (
                act2TrapArmed[t] &&
                Math.hypot(stag.x - tr.trapX, stag.y - tr.trapY) <= tr.trapRadius + 0.35
              ) {
                hitTrapIdx = t;
                break;
              }
            }
            if ((pinnedByReel || hitTrapIdx >= 0) && !sm.tripHandled) {
              sm.tripHandled = true;
              if (hitTrapIdx >= 0) {
                act2TrapArmed[hitTrapIdx] = false;
                act2TrapRearm[hitTrapIdx] = 6.0;
              }
              applyHpLoss(stag, 60);
              out.floats.push({
                x: stag.x,
                y: stag.y - 1.3,
                text: '⛓️套索缚灵兽 -60!',
                color: 0xffe066,
                scaleMul: 1.28,
              });
            }

            if (stag.pinRemain <= 0 && stag.stunRemain <= 0) {
              const wp = GOLDEN_STAG_LOOP[sm.waypointIdx % GOLDEN_STAG_LOOP.length];
              const mv = unitOf(wp.x - stag.x, wp.y - stag.y);
              if (mv.dist <= 1.2) {
                sm.waypointIdx = (sm.waypointIdx + 1) % GOLDEN_STAG_LOOP.length;
              } else {
                stag.vx = mv.x * 6.2;
                stag.vy = mv.y * 6.2;
                stag.facingX = mv.x;
                stag.facingY = mv.y;
              }
            }
          }

          const stagsLeft = roster.filter(
            (u) => u.inPlay && u.pveRole === 'goldenStag' && u.hp > 0,
          ).length;
          if (stagsLeft === 0) {
            urgentActive = false;
            urgentCompleted = true;
            healAndChargePlayer(player, 100, 100);
            out.events.push({
              kind: 'score',
              text: '★ 紧急军令完成！双头金角灵兽已生擒：充满【5·天罗锁井】必杀，且兽王饕鬃威势受挫！',
              team: 'red',
            });
            out.floats.push({
              x: player.x,
              y: player.y - 1.5,
              text: '★灵兽生擒 · 【5·天罗锁井】已满!',
              color: 0xffe066,
              scaleMul: 1.36,
            });
          } else if (urgentRemain <= 0) {
            urgentActive = false;
            urgentFailed = true;
            for (let i = 1; i < roster.length; i += 1) {
              if (roster[i].inPlay && roster[i].pveRole === 'goldenStag') {
                clearSlot(roster[i]);
              }
            }
            out.events.push({
              kind: 'phase',
              text: '紧急军令超时：金角灵兽跃崖遁走，兽王饕鬃保留满额狂暴血量！',
              team: 'blue',
            });
          }
        }

        for (let i = 1; i < roster.length; i += 1) {
          const c = roster[i];
          if (!c.inPlay || c.pveRole !== 'cliffCannon' || c.hp <= 0) {
            continue;
          }
          const cm = metas.get(c.id);
          if (!cm) {
            continue;
          }
          // 同步 pinX/pinY 到最新坐标（既阻止普通碰撞推挤，又完整保留【2·易位】互换后的新落点！）
          c.vx = 0;
          c.vy = 0;
          c.pinLocked = true;
          c.pinRemain = 999999;
          c.pinX = c.x;
          c.pinY = c.y;
          if (player.inPlay) {
            const aim = unitOf(player.x - c.x, player.y - c.y);
            c.facingX = aim.x;
            c.facingY = aim.y;
          }

          const setup = PVE_CH6_ACT2_SETUPS[cm.slotIndex % PVE_CH6_ACT2_SETUPS.length];
          const inHomeBunker =
            Math.hypot(c.x - setup.bunkerX, c.y - setup.bunkerY) <= setup.bunkerRadius;

          // 检测是否刚被【2·易位】（或拉拽）送进任一上膛捕兽铁夹坑！
          let triggeredTrapIdx = -1;
          for (let t = 0; t < PVE_CH6_ACT2_SETUPS.length; t += 1) {
            const tr = PVE_CH6_ACT2_SETUPS[t];
            if (
              act2TrapArmed[t] &&
              Math.hypot(c.x - tr.trapX, c.y - tr.trapY) <= tr.trapRadius + c.radius * 0.45
            ) {
              triggeredTrapIdx = t;
              break;
            }
          }

          if (triggeredTrapIdx >= 0) {
            act2TrapArmed[triggeredTrapIdx] = false;
            act2TrapRearm[triggeredTrapIdx] = 7.5;
            cm.brokenRemain = 6.5;
            cm.leftBunkerNotified = true;
            c.pveShieldIntact = false;
            c.shieldRemain = 6.5;
            c.shieldMul = 2.5;

            const jawDmg = Math.round(applyHpLoss(c, 105));
            healAndChargePlayer(player, 24, 28);
            if (jawDmg > 0) {
              out.extraHits.push({
                victimId: c.id,
                sourceId: player.id,
                victimLabel: c.label,
                sourceLabel: '荒原捕兽铁夹',
                damage: jawDmg,
                knockback: 0,
                relSpeed: 0,
                threshold: 0,
                hitKind: 'skill',
                activeRamCrit: true,
              });
            }
            out.floats.push({
              x: c.x,
              y: c.y - 1.55,
              text: `🪤易位入夹! 巨齿咬碎护甲 -${jawDmg} & 易伤×2.5!`,
              color: 0xffe066,
              scaleMul: 1.38,
            });
          } else if (!inHomeBunker && cm.brokenRemain <= 0) {
            // 即便没站准铁夹坑，只要用【2·易位】把重炮官换出金铁堡圈，亦立即解除其 90% 堡垒护盾！
            cm.brokenRemain = 5.5;
            c.pveShieldIntact = false;
            c.shieldRemain = 5.5;
            c.shieldMul = 1.95;
            if (!cm.leftBunkerNotified) {
              cm.leftBunkerNotified = true;
              healAndChargePlayer(player, 14, 18);
              out.floats.push({
                x: c.x,
                y: c.y - 1.45,
                text: '🔄易位离堡! 铁障解除 (易伤×1.95)!',
                color: 0x66d9e8,
                scaleMul: 1.28,
              });
            }
          }

          if (cm.brokenRemain > 0) {
            if (!inHomeBunker) {
              // 只要仍在堡圈外，维持破甲态不重刷 90% 铁障
              cm.brokenRemain = Math.max(1.5, cm.brokenRemain - dt);
            } else {
              cm.brokenRemain = Math.max(0, cm.brokenRemain - dt);
            }
            c.pveShieldIntact = false;
            c.shieldRemain = Math.max(0.25, cm.brokenRemain);
            c.shieldMul = Math.max(c.shieldMul, 1.95);
            continue;
          }

          // 驻守金铁堡圈内：90% 铁障减伤并周期轰击玩家
          c.pveShieldIntact = true;
          c.shieldRemain = 0.25;
          c.shieldMul = 0.1;
          cm.attackCd -= dt;
          if (cm.attackCd <= 0) {
            cm.attackCd = 3.1;
            const dPlayer = player.inPlay ? Math.hypot(player.x - c.x, player.y - c.y) : 99;
            if (player.inPlay && player.invincibleRemain <= 0 && dPlayer <= 9.5) {
              const shellDmg = Math.round(applyHpLoss(player, 20));
              const push = unitOf(player.x - c.x, player.y - c.y);
              player.vx += push.x * 5.0;
              player.vy += push.y * 5.0;
              if (shellDmg > 0) {
                out.extraHits.push({
                  victimId: player.id,
                  sourceId: c.id,
                  victimLabel: player.label,
                  sourceLabel: c.label,
                  damage: shellDmg,
                  knockback: 5,
                  relSpeed: 7,
                  threshold: 0,
                  hitKind: 'skill',
                });
              }
              out.floats.push({
                x: c.x,
                y: c.y - 1.45,
                text: '🏰金铁堡圈减伤90%! 站上铁夹坑按【2·易位】换他入夹!',
                color: 0xffa94d,
                scaleMul: 1.18,
              });
            }
          }
        }
      }

      // ================= 4. 第三幕：天罗缚兽 · 狂暴巨角兽王【饕鬃】 =================
      if (act === 'act3_beastking') {
        for (let t = 0; t < 3; t += 1) {
          if (!act3TrapArmed[t] && act3TrapRearm[t] > 0) {
            act3TrapRearm[t] = Math.max(0, act3TrapRearm[t] - dt);
            if (act3TrapRearm[t] <= 0) {
              act3TrapArmed[t] = true;
            }
          }
        }

        const boss = roster.find((u) => u.id === bossId && u.inPlay && u.hp > 0);
        if (boss) {
          const bossHits = frameHits.filter(
            (h) => h.victimId === boss.id && h.sourceId === player.id,
          );
          // 双心共振【1·索爆】判定：兽王同时处于井绳 (3.1) 与索桩 (3.1) 爆炸交叠区内受击
          const inDualBlastZone = Boolean(
            playerStake &&
              bossHits.length > 0 &&
              Math.hypot(boss.x - player.x, boss.y - player.y) <= 3.3 &&
              Math.hypot(boss.x - playerStake.x, boss.y - playerStake.y) <= 3.3,
          );

          if (bossBrokenRemain > 0) {
            bossBrokenRemain = Math.max(0, bossBrokenRemain - dt);
            boss.pinLocked = false;
            boss.pinRemain = 0;
            boss.pveBossBroken = true;
            boss.pveShieldIntact = false;
            boss.shieldRemain = Math.max(0.2, bossBrokenRemain);
            boss.shieldMul = 2.35;
            boss.vx *= 0.65;
            boss.vy *= 0.65;

            if (inDualBlastZone && bossResonanceIcd <= 0) {
              bossResonanceIcd = 0.3;
              const resDmg = Math.round(applyHpLoss(boss, 24));
              if (resDmg > 0) {
                out.floats.push({
                  x: boss.x,
                  y: boss.y - 1.85,
                  text: `💥双心索爆共鸣 -${resDmg}!`,
                  color: 0xffe066,
                  scaleMul: 1.26,
                });
              }
            }

            if (bossBrokenRemain <= 0) {
              boss.pveBossBroken = false;
              boss.pveShieldIntact = true;
              boss.shieldMul = 0.3;
              boss.shieldRemain = 0.3;
              bossPosture = bossMaxPosture;
              bossMode = 'prowl';
              bossTimer = 2.2;
              out.floats.push({
                x: boss.x,
                y: boss.y - 1.8,
                text: '饕鬃震吼起身!',
                color: 0xff922b,
                scaleMul: 1.22,
              });
            }
          } else {
            boss.pveBossBroken = false;
            boss.pveShieldIntact = true;
            boss.shieldRemain = 0.3;
            boss.shieldMul = 0.3;
            bossTimer -= dt;

            const hitByUltNet = bossHits.some((h) => Boolean(h.noUltCredit));
            const clotheslinedBoss =
              boss.pinLocked &&
              boss.pinRemain > 0 &&
              bossHits.some((h) => !h.noUltCredit) &&
              bossReelIcd <= 0;

            // 检测兽王是否被【2·易位】换进（或被引诱踏入）任一上膛缚兽铁夹坑
            let bossTrapIdx = -1;
            for (let t = 0; t < PVE_CH6_ACT3_TRAPS.length; t += 1) {
              const tr = PVE_CH6_ACT3_TRAPS[t];
              if (
                act3TrapArmed[t] &&
                Math.hypot(boss.x - tr.x, boss.y - tr.y) <= tr.radius + 0.45
              ) {
                bossTrapIdx = t;
                break;
              }
            }

            // 1) 王牌判定：【5·天罗锁井】巨网罩住兽王 -> 瞬间轰空 100 架势满破防！
            if (hitByUltNet) {
              breakBeastPosture(boss, player, out, '🕸️天罗锁井·巨网缚王!', 90);
            } else if (clotheslinedBoss) {
              // 2) 【3·索桩 + 4·回索】绊马索拉中兽王：若正处蓄力/狂奔冲撞态 -> 当场掀翻一击满破防！常规游猎态亦重削 60 架势！
              bossReelIcd = 1.4;
              boss.pinLocked = false;
              if (bossMode === 'stampedeCharge' || bossMode === 'stampedeWindup') {
                breakBeastPosture(boss, player, out, '⛓️回索绊马·掀翻狂奔兽王!', 95);
              } else {
                healAndChargePlayer(player, 18, 25);
                bossPosture = Math.max(0, bossPosture - 60);
                if (bossPosture <= 0) {
                  breakBeastPosture(boss, player, out, '⛓️回索锁蹄破甲!', 85);
                } else {
                  out.floats.push({
                    x: boss.x,
                    y: boss.y - 1.75,
                    text: '⛓️回索绊蹄! 架势 -60 & 必杀+25!',
                    color: 0xffe066,
                    scaleMul: 1.32,
                  });
                }
              }
            } else if (bossTrapIdx >= 0) {
              // 3) 踏铁夹施放【2·易位】（或诱引）令兽王踩中巨型缚兽铁夹 -> 咬碎蹄甲 -65 架势 & -70 生命！
              act3TrapArmed[bossTrapIdx] = false;
              act3TrapRearm[bossTrapIdx] = 8.0;
              const jawHit = Math.round(applyHpLoss(boss, 70));
              healAndChargePlayer(player, 20, 28);
              if (jawHit > 0) {
                out.extraHits.push({
                  victimId: boss.id,
                  sourceId: player.id,
                  victimLabel: boss.label,
                  sourceLabel: '荒原缚兽铁夹',
                  damage: jawHit,
                  knockback: 0,
                  relSpeed: 0,
                  threshold: 0,
                  hitKind: 'skill',
                  activeRamCrit: true,
                });
              }
              bossPosture = Math.max(0, bossPosture - 65);
              if (bossPosture <= 0) {
                breakBeastPosture(boss, player, out, '🪤巨夹碎蹄·兽甲崩裂!', 85);
              } else {
                out.floats.push({
                  x: boss.x,
                  y: boss.y - 1.8,
                  text: `🪤易位入夹! -${jawHit} & 架势 -65!`,
                  color: 0xffe066,
                  scaleMul: 1.36,
                });
              }
            } else if (inDualBlastZone && bossResonanceIcd <= 0) {
              // 4) 双心【1·索爆】重叠共振持续削韧
              bossResonanceIcd = 0.32;
              bossPosture = Math.max(0, bossPosture - 16);
              if (bossPosture <= 0) {
                breakBeastPosture(boss, player, out, '💥双心索爆震裂兽甲!', 80);
              }
            }

            // 推进未破防态下兽王饕鬃的追猎与直线狂奔冲撞
            if (bossBrokenRemain <= 0) {
              if (bossMode === 'prowl') {
                if (player.inPlay) {
                  const mv = unitOf(player.x - boss.x, player.y - boss.y);
                  boss.vx = mv.x * 4.1;
                  boss.vy = mv.y * 4.1;
                  boss.facingX = mv.x;
                  boss.facingY = mv.y;
                }
                if (bossTimer <= 0) {
                  const aim = player.inPlay
                    ? unitOf(player.x - boss.x, player.y - boss.y)
                    : { x: -1, y: 0, dist: 1 };
                  bossMode = 'stampedeWindup';
                  bossTimer = 1.35;
                  chargeX0 = boss.x;
                  chargeY0 = boss.y;
                  chargeDirX = aim.x;
                  chargeDirY = aim.y;
                  chargeX1 = clamp(boss.x + aim.x * 21.0, 3.4, LARGE_MAP_WIDTH - 3.4);
                  chargeY1 = clamp(boss.y + aim.y * 21.0, 3.4, LARGE_MAP_HEIGHT - 3.4);
                  boss.vx = 0;
                  boss.vy = 0;
                  boss.facingX = aim.x;
                  boss.facingY = aim.y;
                }
              } else if (bossMode === 'stampedeWindup') {
                boss.vx *= 0.65;
                boss.vy *= 0.65;
                boss.facingX = chargeDirX;
                boss.facingY = chargeDirY;
                if (bossTimer <= 0) {
                  bossMode = 'stampedeCharge';
                  bossTimer = 1.2;
                  boss.allowOverCap = true;
                  boss.vx = chargeDirX * 12.6;
                  boss.vy = chargeDirY * 12.6;
                }
              } else if (bossMode === 'stampedeCharge') {
                boss.allowOverCap = true;
                boss.vx = chargeDirX * 12.6;
                boss.vy = chargeDirY * 12.6;
                boss.facingX = chargeDirX;
                boss.facingY = chargeDirY;

                const dPlayer = player.inPlay ? Math.hypot(player.x - boss.x, player.y - boss.y) : 99;
                if (
                  player.inPlay &&
                  player.invincibleRemain <= 0 &&
                  dPlayer <= player.radius + boss.radius + 0.35 &&
                  bossChargeHitIcd <= 0
                ) {
                  bossChargeHitIcd = 0.85;
                  const hornDmg = Math.round(applyHpLoss(player, 36));
                  player.vx += chargeDirX * 7.8;
                  player.vy += chargeDirY * 7.8;
                  if (hornDmg > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: boss.id,
                      victimLabel: player.label,
                      sourceLabel: boss.label,
                      damage: hornDmg,
                      knockback: 8,
                      relSpeed: 12,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                }

                if (
                  bossTimer <= 0 ||
                  boss.x <= 4.2 ||
                  boss.x >= LARGE_MAP_WIDTH - 4.2 ||
                  boss.y <= 4.2 ||
                  boss.y >= LARGE_MAP_HEIGHT - 4.2
                ) {
                  bossMode = 'prowl';
                  bossTimer = 2.4;
                  boss.vx = 0;
                  boss.vy = 0;
                }
              }
            }
          }
        }
      }

      // ================= 5. 荒原猎匪简单 AI 与增援 =================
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
        m.vx = mv.x * 3.7;
        m.vy = mv.y * 3.7;
        m.facingX = mv.x;
        m.facingY = mv.y;
      }

      if (waveTimer <= 0) {
        const liveMinions = roster.filter((u) => u.inPlay && u.pveRole === 'minion').length;
        if (act === 'act1_canyon') {
          waveTimer = 6.5;
          if (liveMinions < 3) {
            spawnUnit(roster, 'minion', 46.0, actElapsed % 2 < 1 ? 16.5 : 29.5);
          }
        } else if (act === 'act2_swaptrap') {
          waveTimer = 7.0;
          if (liveMinions < 3) {
            spawnUnit(roster, 'minion', 48.0, 23.0);
          }
        } else if (act === 'act3_beastking') {
          waveTimer = 8.2;
          const boss = roster.find((u) => u.id === bossId && u.inPlay);
          if (boss && liveMinions < 2) {
            spawnUnit(roster, 'minion', clamp(boss.x + 4.0, 4, LARGE_MAP_WIDTH - 4), boss.y);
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

        if (role === 'outlawRider') {
          outlawsIntercepted += 1;
          healAndChargePlayer(player, 24, 20);
          out.events.push({
            kind: 'knockout',
            text: `绊杀突围掠夺骑（${outlawsIntercepted}/${PVE_CH6_OUTLAW_TARGET}）`,
            team: 'red',
          });
          if (outlawsIntercepted >= PVE_CH6_OUTLAW_TARGET) {
            startAct2(roster, out);
            return out;
          }
          spawnOutlawPairIfNeeded(roster);
        } else if (role === 'cliffCannon') {
          cannonsDefeated += 1;
          healAndChargePlayer(player, 35, 28);
          out.events.push({
            kind: 'knockout',
            text: `拔除${uLabel}（${cannonsDefeated}/${PVE_CH6_CANNON_TARGET}）`,
            team: 'red',
          });
          if (cannonsDefeated === 1 && !urgentTriggered) {
            triggerUrgentStags(roster, out);
          }
          if (cannonsDefeated >= PVE_CH6_CANNON_TARGET) {
            startAct3(roster, out);
            return out;
          }
        } else if (role === 'goldenStag') {
          healAndChargePlayer(player, 25, 34);
        } else if (role === 'boss') {
          cleared = true;
          out.finished = 'win';
          out.finishReason = '狂暴巨角兽王·饕鬃已被天罗缚伏，断崖猎谷平定！';
          out.events.push({
            kind: 'score',
            text: '★ 战役胜利！井绳以天罗猎阵降伏狂暴巨角兽王【饕鬃】！',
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

      if (act === 'act1_canyon') {
        for (let i = 1; i < roster.length; i += 1) {
          const u = roster[i];
          if (u.inPlay && u.pveRole === 'outlawRider') {
            markers.push({
              id: `or-${u.id}`,
              kind: 'outlawRider',
              label: u.label,
              x: u.x,
              y: u.y,
            });
          }
        }
      } else if (act === 'act2_swaptrap') {
        for (let i = 1; i < roster.length; i += 1) {
          const u = roster[i];
          if (!u.inPlay) {
            continue;
          }
          if (u.pveRole === 'cliffCannon') {
            markers.push({
              id: `cc-${u.id}`,
              kind: 'cliffCannon',
              label: u.label,
              x: u.x,
              y: u.y,
            });
          } else if (u.pveRole === 'goldenStag') {
            markers.push({
              id: `gs-${u.id}`,
              kind: 'goldenStag',
              label: u.label,
              x: u.x,
              y: u.y,
              urgent: true,
            });
          }
        }
      }

      let bossHud: PveBossHudState | null = null;
      if (act === 'act3_beastking') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay);
        if (boss) {
          markers.push({
            id: `boss-${boss.id}`,
            kind: 'boss',
            label: '巨角兽王·饕鬃',
            x: boss.x,
            y: boss.y,
          });
          if (bossMode === 'stampedeWindup') {
            telegraphs.push({
              kind: 'corridor',
              x0: chargeX0,
              y0: chargeY0,
              x1: chargeX1,
              y1: chargeY1,
              halfWidth: 1.65,
              progress: clamp(1 - bossTimer / 1.35, 0.08, 1),
            });
          }

          const stateTag =
            bossBrokenRemain > 0
              ? `破防倒地 ${bossBrokenRemain.toFixed(1)}s (×2.35 易伤 · 贴桩开【索爆】!)`
              : bossMode === 'stampedeWindup'
                ? '巨角冲锋蓄势（横投【3·索桩】按【4·回索】一击绊翻满破!）'
                : bossMode === 'stampedeCharge'
                  ? '狂奔冲撞中（【4·回索】绊马或【5·天罗锁井】困锁!）'
                  : '荒原游猎（投【5·天罗锁井】或站铁夹坑按【2·易位】换夹!）';

          bossHud = {
            ballId: boss.id,
            name: '狂暴巨角兽王 · 饕鬃',
            title: urgentCompleted ? '灵兽已驯 · 断崖霸主（受挫）' : '荒原万兽之主 · 重甲巨兽',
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
            title: '生擒 2 头荒原金角灵兽（【索桩+回索】或【易位】入夹）',
            remainSec: urgentRemain,
            totalSec: urgentTotal,
            hudActiveLabel: '⚡ 紧急军令：套索生擒 2 头荒原金角灵兽',
            hudDoneLabel: '★ 紧急军令完成：灵兽已擒 · 【天罗锁井】已满',
            hudFailLabel: '✕ 紧急军令超时：金角灵兽已遁走',
            resultLabel: '紧急军令（套索生擒金角灵兽）',
          }
        : null;

      let actIndex: 1 | 2 | 3 = 1;
      let actBadge = '第一幕 · 绊马锁峡';
      let objectiveTitle = '横投【3·索桩】拉紧【4·回索】绊马线拦截全歼 6 骑突围掠夺骑';
      let objectiveCountText = `${outlawsIntercepted} / ${PVE_CH6_OUTLAW_TARGET}`;
      let objectiveProgress = outlawsIntercepted;
      let objectiveTarget = PVE_CH6_OUTLAW_TARGET;
      let objectiveTone: 'flag' | 'siege' | 'boss' = 'flag';
      let hookTip =
        '突围骑东逃且冲势减伤 80%！朝峡道对侧投【3·索桩】，待敌骑过线按【4·回索】一把绊翻破甲，接【1·索爆】双心共振清场！';

      if (act === 'act2_swaptrap') {
        actIndex = 2;
        actBadge = '第二幕 · 易位诱捕';
        objectiveTitle = '踏上捕兽铁夹坑施放【2·易位】诱捕拔除 3 名铁障重炮官';
        objectiveCountText = `${cannonsDefeated} / ${PVE_CH6_CANNON_TARGET}`;
        objectiveProgress = cannonsDefeated;
        objectiveTarget = PVE_CH6_CANNON_TARGET;
        objectiveTone = 'siege';
        hookTip =
          '重炮官驻守堡圈减伤 90%！骑马站上堡外捕兽铁夹坑按【2·易位】与他互换坐标，将其直接换进巨夹咬碎护甲（×2.5 易伤）！';
      } else if (act === 'act3_beastking') {
        actIndex = 3;
        actBadge = '第三幕 · 天罗缚兽';
        objectiveTitle = '投【5·天罗锁井】、【4·回索】绊翻冲锋或【2·易位】换夹击败【饕鬃】';
        objectiveCountText = cleared ? '已降伏' : '围猎中';
        objectiveProgress = cleared ? 1 : 0;
        objectiveTarget = 1;
        objectiveTone = 'boss';
        hookTip =
          '投【5·天罗锁井】巨网锁王满破防，或趁兽王直线冲撞横拉【3·索桩+4·回索】将其当场绊翻满破，再开【1·索爆】双心轰杀！';
      }

      return {
        chapterId: 'ch6_well',
        chapterTitle: '第六章：荒原猎阵',
        hero: 'well',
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
        maxLives: PVE_CH6_MAX_LIVES,
        gateX: LARGE_MAP_WIDTH,
        gateIntact: false,
        gateLocks: emptyLocks,
        urgent: urgentHud,
        boss: bossHud,
        markers,
        telegraphs,
        links,
        hunterTraps: currentHunterTraps(),
        bunkerPads: currentBunkerPads(roster),
        grade: computeGrade(elapsedSec),
        cleared,
      };
    },
  };
}
