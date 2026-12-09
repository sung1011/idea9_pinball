import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import { listEqualizeFlashes } from './chainEqualize';
import { spawnChainBurst } from './chainSkillFx';
import { applyHpLoss } from './hpLoss';
import type { PveChapter1Controller, PveChapter1TickOut } from './pveChapter1';
import type {
  PveActId,
  PveBlightPool,
  PveBossHudState,
  PveChainLink,
  PveGateLock,
  PveGrade,
  PveMiasmaRing,
  PveObjectiveMarker,
  PveTelegraph,
  PveUnitRole,
  PveUrgentState,
} from './pveTypes';
import { clearChainTotem, listChainTotems } from './tacticalMarkers';
import { TEAM_META } from './teamMeta';
import { ULT_ENERGY_MAX } from './ultEnergy';

export const PVE_CH4_POOL_SIZE = 30;
export const PVE_CH4_PLAYER_MAX_HP = 360;
export const PVE_CH4_MAX_LIVES = 3;
export const PVE_CH4_TIME_LIMIT_SEC = 300;

export const PVE_CH4_KNIGHT_TARGET = 3;
export const PVE_CH4_CANTOR_TARGET = 3;

/** 第一幕：三座暗蚀凋零死域（避开四象限战术石墩 26/58, 15/31；残血友军困于其中，需【3·援勾】拽出再以【1·愈链/圣链信标】唤醒） */
export const PVE_CH4_BASE_BLIGHT_POOLS: readonly Omit<PveBlightPool, 'purified'>[] = [
  { id: 'pool_west', label: '西翼暗蚀死域', x: 21.0, y: 23.0, radius: 2.8 },
  { id: 'pool_ne', label: '北殿暗蚀死域', x: 52.0, y: 11.0, radius: 2.8 },
  { id: 'pool_se', label: '南殿暗蚀死域', x: 52.0, y: 35.0, radius: 2.8 },
] as const;

const OATH_KNIGHT_NAMES = ['狮鹫圣骑·兰斯', '誓约圣骑·加文', '圣堂羽骑·艾琳'] as const;

/** 第二幕：三座暗影禁咒祭坛（外环噬魂暗雾环，需【2·盾脉】寄生暗影冥驹穿雾 + 【4·扰锋】沉默打断禁咒吟唱） */
export const PVE_CH4_CANTOR_ALTAR_SPOTS = [
  { x: 42.0, y: 9.5, label: '北坛禁咒主祭' },
  { x: 66.0, y: 23.0, label: '东坛禁咒主祭' },
  { x: 42.0, y: 36.5, label: '南坛禁咒主祭' },
] as const;

export const PVE_CH4_MIASMA_INNER = 2.5;
export const PVE_CH4_MIASMA_OUTER = 5.7;

/** 第二幕：暗影冥驹八角圣堂穿梭回路（全航段远离四座石墩，途经中庭与三座禁咒主祭坛供【2·盾脉】寄生搭车） */
const SHADOW_STEED_CIRCUIT = [
  { x: 20.0, y: 23.0 },
  { x: 35.0, y: 18.0 },
  { x: 42.0, y: 11.8 },
  { x: 49.0, y: 18.0 },
  { x: 63.5, y: 23.0 },
  { x: 49.0, y: 28.0 },
  { x: 42.0, y: 34.2 },
  { x: 35.0, y: 28.0 },
] as const;

/** 第二幕紧急军令：中轴双座受蚀圣泉（支持【1·愈链 / 圣链信标 / 4·扰锋】圣光秒净或直伤破壳） */
const CORRUPT_FONT_SPOTS = [
  { x: 31.5, y: 23.0, label: '西圣堂受蚀圣泉' },
  { x: 52.5, y: 23.0, label: '东圣堂受蚀圣泉' },
] as const;

type KnightStage = 'trapped' | 'rescued' | 'awakened';

type Ch4UnitMeta = {
  role: PveUnitRole;
  slotIndex: number;
  aiClock: number;
  attackCd: number;
  waypointIdx: number;
  knightStage: KnightStage;
  chanting: boolean;
  chantTimer: number;
  chantTotal: number;
  brokenRemain: number;
  silenceHandled: boolean;
  pactSevered: boolean;
};

type MordredMode = 'pactRitual' | 'slashWindup' | 'slashCharge' | 'darkChant' | 'broken';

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

export function createPveChapter4Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 34.0,
    y: 23.0,
    color: TEAM_META.red.main,
    label: '链生',
    facingX: -1,
    facingY: 0,
    hp: PVE_CH4_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 34.0,
    spawnY: 23.0,
    hero: 'chain',
  });
  player.maxHp = PVE_CH4_PLAYER_MAX_HP;
  player.hp = PVE_CH4_PLAYER_MAX_HP;
  balls.push(player);

  for (let i = 0; i < PVE_CH4_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `暗仆${i + 1}`,
      facingX: -1,
      facingY: 0,
      hp: 26,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 42,
      spawnY: 23,
      hero: 'chain',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

export function createPveChapter4Controller(): PveChapter1Controller {
  const metas = new Map<number, Ch4UnitMeta>();
  const emptyLocks: readonly PveGateLock[] = [];

  let act: PveActId = 'act1_redemption';
  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH4_MAX_LIVES;
  let playerRespawnRemain = 0;
  let waveTimer = 0;
  let actElapsed = 0;
  let miasmaToastIcd = 0;

  // 第一幕：3 座暗蚀凋零死域 + 3 名濒死誓约圣骑救援唤醒
  let poolPurified: [boolean, boolean, boolean] = [false, false, false];
  let knightsAwakened = 0;

  // 第二幕：3 名暗影禁咒主祭 + 暗影冥驹寄生回路 + 双座受蚀圣泉紧急军令
  let cantorsDefeated = 0;
  let silenceInterrupts = 0;
  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 28;

  // 第三幕：堕落圣裁官 · 莫德雷德 + 血契受缚赎罪骑 + 【5·均血】天平审判
  let bossId = -1;
  let bossMaxHp = 920;
  let bossPosture = 100;
  const bossMaxPosture = 100;
  let bossMode: MordredMode = 'pactRitual';
  let bossTimer = 0;
  let bossBrokenRemain = 0;
  let bossSilenceIcd = 0;
  let bossEqualizeIcd = 0;
  let bossSlashIcd = 0;
  let slashX0 = 54;
  let slashY0 = 23;
  let slashX1 = 36;
  let slashY1 = 23;
  let slashDirX = -1;
  let slashDirY = 0;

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
    const defaultRed = role === 'oathKnight' || role === 'martyr';
    b.team = opts.team ?? (defaultRed ? 'red' : 'blue');
    b.pveRole = role;
    b.x = clamp(x, 1.8, LARGE_MAP_WIDTH - 1.8);
    b.y = clamp(y, 1.8, LARGE_MAP_HEIGHT - 1.8);
    b.spawnX = b.x;
    b.spawnY = b.y;
    b.facingX = b.team === 'red' ? 1 : -1;
    b.facingY = 0;

    let maxHp = opts.maxHp ?? opts.hp ?? 28;
    let initHp = opts.hp ?? maxHp;
    if (role === 'minion') {
      b.radius = 0.55;
      maxHp = opts.maxHp ?? 26;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '暗蚀缚魂卒';
      b.color = 0x7048e8;
    } else if (role === 'oathKnight') {
      b.radius = 0.94;
      maxHp = opts.maxHp ?? 160;
      initHp = opts.hp ?? 40; // 25% 濒死残血 (<40%)，确保【3·援勾】原生触发 pullAlly 拽出死域！
      b.label = opts.label ?? '誓约圣骑';
      b.color = 0x40c057;
      b.pinLocked = false;
      b.pinRemain = 2.0;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'cantor') {
      b.radius = 1.06;
      maxHp = opts.maxHp ?? 220;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '暗影禁咒主祭';
      b.color = 0x7950f2;
      b.pveShieldIntact = true;
      b.pveHookPriority = 2;
      b.pinLocked = true;
      b.pinRemain = 999999;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'shadowSteed') {
      b.radius = 0.88;
      maxHp = opts.maxHp ?? 190;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '暗影冥驹';
      b.color = 0x5f3dc4;
      b.pveHookPriority = 1;
    } else if (role === 'corruptFont') {
      b.radius = 1.05;
      maxHp = opts.maxHp ?? 86;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '受蚀圣泉';
      b.color = 0x9c36b5;
      b.pveHookPriority = 2;
      b.pinLocked = true;
      b.pinRemain = 999999;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'martyr') {
      b.radius = 0.88;
      maxHp = opts.maxHp ?? 180;
      initHp = opts.hp ?? 26; // ~14.4% 极低生命比例，与高血首领同进【5·均血】圈即触发天平大审判！
      b.label = opts.label ?? '受缚赎罪骑';
      b.color = 0x69db7c;
      b.pinLocked = false;
      b.pinRemain = 2.0;
      b.pinX = b.x;
      b.pinY = b.y;
    } else if (role === 'boss') {
      b.radius = 1.56;
      maxHp = opts.maxHp ?? 920;
      initHp = opts.hp ?? maxHp;
      b.label = opts.label ?? '堕落圣裁官·莫德雷德';
      b.color = 0x862e9c;
      b.pveShieldIntact = true;
      b.pveHookPriority = 2;
    }

    b.maxHp = maxHp;
    b.hp = initHp;
    const slotIndex = opts.slotIndex ?? 0;
    metas.set(b.id, {
      role,
      slotIndex,
      aiClock: (b.id % 7) * 0.22,
      attackCd: 0.75,
      waypointIdx: opts.waypointIdx ?? 0,
      knightStage: 'trapped',
      chanting: role === 'cantor',
      chantTimer: role === 'cantor' ? 5.2 + slotIndex * 1.4 : 0,
      chantTotal: 5.2,
      brokenRemain: 0,
      silenceHandled: false,
      pactSevered: false,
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

  const currentBlightPools = (): PveBlightPool[] =>
    PVE_CH4_BASE_BLIGHT_POOLS.map((p, idx) => ({
      ...p,
      purified: poolPurified[idx] ?? false,
    }));

  const currentMiasmaRings = (roster: readonly BallBody[]): PveMiasmaRing[] => {
    if (act !== 'act2_silence') {
      return [];
    }
    return PVE_CH4_CANTOR_ALTAR_SPOTS.map((sp, idx) => {
      const liveCantor = roster.find(
        (u) => u.inPlay && u.pveRole === 'cantor' && metas.get(u.id)?.slotIndex === idx,
      );
      const active = Boolean(liveCantor && (metas.get(liveCantor.id)?.brokenRemain ?? 0) <= 0);
      return {
        x: sp.x,
        y: sp.y,
        innerRadius: PVE_CH4_MIASMA_INNER,
        outerRadius: PVE_CH4_MIASMA_OUTER,
        active,
      };
    });
  };

  const setupAct1 = (roster: BallBody[]): void => {
    act = 'act1_redemption';
    actElapsed = 0;
    waveTimer = 4.5;
    poolPurified = [false, false, false];
    knightsAwakened = 0;

    for (let k = 0; k < PVE_CH4_BASE_BLIGHT_POOLS.length; k += 1) {
      const pool = PVE_CH4_BASE_BLIGHT_POOLS[k];
      spawnUnit(roster, 'oathKnight', pool.x, pool.y, {
        label: OATH_KNIGHT_NAMES[k],
        slotIndex: k,
        team: 'red',
        maxHp: 160,
        hp: 40,
        important: true,
      });
      // 每处死域外侧有一名看守暗仆
      const guardAng = k === 0 ? 0 : k === 1 ? Math.PI * 0.75 : -Math.PI * 0.75;
      spawnUnit(
        roster,
        'minion',
        pool.x + Math.cos(guardAng) * 4.4,
        pool.y + Math.sin(guardAng) * 4.4,
      );
    }
  };

  const startAct2 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act2_silence';
    actElapsed = 0;
    waveTimer = 5.5;
    cantorsDefeated = 0;
    silenceInterrupts = 0;
    urgentTriggered = false;
    urgentActive = false;
    urgentCompleted = false;
    urgentFailed = false;
    urgentRemain = 0;

    for (let c = 0; c < PVE_CH4_CANTOR_ALTAR_SPOTS.length; c += 1) {
      const sp = PVE_CH4_CANTOR_ALTAR_SPOTS[c];
      spawnUnit(roster, 'cantor', sp.x, sp.y, {
        label: sp.label,
        slotIndex: c,
        important: true,
      });
    }

    // 三匹穿梭回廊的暗影冥驹（供【2·盾脉】寄生骑乘穿越噬魂暗雾直抵祭坛）
    for (let s = 0; s < 3; s += 1) {
      const wpIdx = (s * 3) % SHADOW_STEED_CIRCUIT.length;
      const wp = SHADOW_STEED_CIRCUIT[wpIdx];
      spawnUnit(roster, 'shadowSteed', wp.x, wp.y, {
        label: `暗影冥驹·${s + 1}`,
        slotIndex: s,
        waypointIdx: (wpIdx + 1) % SHADOW_STEED_CIRCUIT.length,
        important: true,
      });
    }

    const player = roster[0];
    if (player) {
      player.spawnX = 36.0;
      player.spawnY = 23.0;
      healAndChargePlayer(player, 90, 30);
    }

    if (out) {
      out.events.push({
        kind: 'phase',
        text: '第二幕：盾脉驭魔 — 对暗影冥驹放【2·盾脉】搭车穿暗雾，趁主祭吟唱放【4·扰锋】沉默破衣！',
        team: 'red',
      });
      if (player) {
        out.floats.push({
          x: player.x,
          y: player.y - 1.3,
          text: '第二幕 · 盾脉驭魔 & 扰锋断咏',
          color: 0x69db7c,
          scaleMul: 1.3,
        });
      }
    }
  };

  const triggerUrgentFonts = (roster: BallBody[], out: PveChapter1TickOut): void => {
    if (urgentTriggered) {
      return;
    }
    urgentTriggered = true;
    urgentActive = true;
    urgentRemain = urgentTotal;

    for (let idx = 0; idx < CORRUPT_FONT_SPOTS.length; idx += 1) {
      const sp = CORRUPT_FONT_SPOTS[idx];
      spawnUnit(roster, 'corruptFont', sp.x, sp.y, {
        label: sp.label,
        slotIndex: idx,
        important: true,
      });
    }

    out.events.push({
      kind: 'phase',
      text: '⚡紧急军令（28s）：用【1·愈链 / 圣链信标 / 4·扰锋】净化中庭 2 座受蚀圣泉，充满【均血】必杀！',
      team: 'blue',
    });
    const player = roster[0];
    if (player) {
      out.floats.push({
        x: player.x,
        y: player.y - 1.45,
        text: '⚡紧急：圣光净化 2 座受蚀圣泉!',
        color: 0x96f2d7,
        scaleMul: 1.28,
      });
    }
  };

  const spawnMartyrsNearBoss = (roster: BallBody[], bx: number, by: number): void => {
    const liveMartyrs = roster.filter((u) => u.inPlay && u.pveRole === 'martyr');
    if (liveMartyrs.length >= 2) {
      return;
    }
    const offsets = [
      { dx: -4.4, dy: -2.4, label: '北侧受缚赎罪骑' },
      { dx: -4.4, dy: 2.4, label: '南侧受缚赎罪骑' },
    ] as const;
    for (let k = liveMartyrs.length; k < 2; k += 1) {
      const off = offsets[k % offsets.length];
      spawnUnit(
        roster,
        'martyr',
        clamp(bx + off.dx, 5.0, LARGE_MAP_WIDTH - 5.0),
        clamp(by + off.dy, 5.0, LARGE_MAP_HEIGHT - 5.0),
        {
          label: off.label,
          slotIndex: k,
          team: 'red',
          maxHp: 180,
          hp: 25,
          important: true,
        },
      );
    }
  };

  const startAct3 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    urgentActive = false;
    act = 'act3_scales';
    actElapsed = 0;
    waveTimer = 7.0;

    bossMaxHp = urgentCompleted ? 760 : 920;
    bossPosture = bossMaxPosture;
    bossMode = 'pactRitual';
    bossTimer = 2.6;
    bossBrokenRemain = 0;
    bossSilenceIcd = 0;
    bossEqualizeIcd = 0;
    bossSlashIcd = 0;

    const player = roster[0];
    if (player) {
      player.spawnX = 36.0;
      player.spawnY = 23.0;
      if (player.x > 46) {
        player.x = 36.0;
        player.y = 23.0;
        player.vx = 0;
        player.vy = 0;
      }
      healAndChargePlayer(player, 130, 50);
    }

    const mordred = spawnUnit(roster, 'boss', 54.0, 23.0, {
      label: '堕落圣裁官·莫德雷德',
      hp: bossMaxHp,
      maxHp: bossMaxHp,
      important: true,
    });
    bossId = mordred?.id ?? -1;

    spawnMartyrsNearBoss(roster, 54.0, 23.0);

    if (out) {
      out.events.push({
        kind: 'phase',
        text: urgentCompleted
          ? '决战开启：圣泉已净，【莫德雷德】血契动摇（760 HP）！站入残血赎罪骑与首领间开【5·均血】一击破防！'
          : '决战开启：【堕落圣裁官·莫德雷德】降临！用【5·均血】天平审判或【4·扰锋 / 3·援勾】斩断血契！',
        team: 'red',
      });
      if (mordred) {
        out.floats.push({
          x: mordred.x,
          y: mordred.y - 1.9,
          text: '堕落圣裁官 · 莫德雷德 降临!',
          color: 0xda77f2,
          scaleMul: 1.36,
        });
      }
    }
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (!cleared) {
      return 'F';
    }
    const deaths = PVE_CH4_MAX_LIVES - livesLeft;
    if (deaths === 0 && urgentCompleted && elapsedSec <= 225) {
      return 'S';
    }
    if (deaths <= 1 && (urgentCompleted || elapsedSec <= 250)) {
      return 'A';
    }
    return 'B';
  };

  const breakMordredPosture = (
    boss: BallBody,
    player: BallBody,
    roster: BallBody[],
    out: PveChapter1TickOut,
    bannerText: string,
    bonusDmg: number,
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
    // 血契崩解后，所有在场赎罪骑脱困回血化为助战圣骑
    for (let i = 1; i < roster.length; i += 1) {
      const u = roster[i];
      if (!u.inPlay) {
        continue;
      }
      if (u.pveRole === 'martyr') {
        const um = metas.get(u.id);
        if (um) {
          um.knightStage = 'awakened';
          um.pactSevered = true;
        }
        u.hp = u.maxHp;
        u.pinRemain = 0;
      } else if (u.pveRole === 'minion' && Math.hypot(u.x - boss.x, u.y - boss.y) <= 8.0) {
        applyHpLoss(u, u.hp + 20);
      }
    }
    healAndChargePlayer(player, 40, 25);
    out.floats.push({
      x: boss.x,
      y: boss.y - 1.9,
      text: `${bannerText} 破防 6s (×2.25)!`,
      color: 0xffe066,
      scaleMul: 1.42,
    });
    out.events.push({
      kind: 'score',
      text: '噬魂血契崩裂！莫德雷德 6 秒内承受 ×2.25 伤害！',
      team: 'red',
    });
  };

  /** 友方已唤醒圣骑 AI：主动冲刺斩杀附近暗影杂兵/首领，并保持满血作为链生【3·援勾】隔场飞掠信标 */
  const stepAwakenedAllyKnight = (k: BallBody, meta: Ch4UnitMeta, roster: BallBody[], dt: number): void => {
    k.pinLocked = false;
    k.pinRemain = 0;
    k.hp = Math.max(k.maxHp * 0.65, Math.min(k.maxHp, k.hp + 12 * dt));
    meta.attackCd = Math.max(0, meta.attackCd - dt);

    let bestFoe: BallBody | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let j = 1; j < roster.length; j += 1) {
      const f = roster[j];
      if (!f.inPlay || f.team === 'red' || f.hp <= 0) {
        continue;
      }
      const d = Math.hypot(f.x - k.x, f.y - k.y);
      if (d < bestDist) {
        bestDist = d;
        bestFoe = f;
      }
    }
    if (bestFoe) {
      const mv = unitOf(bestFoe.x - k.x, bestFoe.y - k.y);
      k.vx = mv.x * 6.0;
      k.vy = mv.y * 6.0;
      k.facingX = mv.x;
      k.facingY = mv.y;
      if (bestDist <= k.radius + bestFoe.radius + 0.55 && meta.attackCd <= 0) {
        meta.attackCd = 0.95;
        applyHpLoss(bestFoe, bestFoe.pveRole === 'boss' ? 14 : 24);
      }
    } else {
      const p0 = roster[0];
      const orbitAng = actElapsed * 1.4 + meta.slotIndex * 2.1;
      const tx = (p0?.inPlay ? p0.x : 42) + Math.cos(orbitAng) * 4.2;
      const ty = (p0?.inPlay ? p0.y : 23) + Math.sin(orbitAng) * 4.2;
      const mv = unitOf(tx - k.x, ty - k.y);
      k.vx = mv.dist > 0.6 ? mv.x * 4.5 : 0;
      k.vy = mv.dist > 0.6 ? mv.y * 4.5 : 0;
      if (mv.dist > 0.6) {
        k.facingX = mv.x;
        k.facingY = mv.y;
      }
    }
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
      livesLeft = PVE_CH4_MAX_LIVES;
      playerRespawnRemain = 0;
      miasmaToastIcd = 0;
      cleared = false;
      failed = false;
      bossId = -1;

      const player = roster[0];
      if (player) {
        player.hero = 'chain';
        player.label = '链生';
        player.team = 'red';
        player.pveRole = undefined;
        player.maxHp = PVE_CH4_PLAYER_MAX_HP;
        player.hp = PVE_CH4_PLAYER_MAX_HP;
        player.x = 34.0;
        player.y = 23.0;
        player.spawnX = 34.0;
        player.spawnY = 23.0;
        player.vx = 0;
        player.vy = 0;
        player.facingX = -1;
        player.facingY = 0;
        player.inPlay = true;
        clearChainTotem(player.id);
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
      if (nextAct === 'act1_redemption') {
        for (let i = 1; i < roster.length; i += 1) {
          clearSlot(roster[i]);
        }
        setupAct1(roster);
      } else if (nextAct === 'act2_silence') {
        startAct2(roster);
      } else if (nextAct === 'act3_scales') {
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
      if (miasmaToastIcd > 0) {
        miasmaToastIcd = Math.max(0, miasmaToastIcd - dt);
      }
      if (bossSilenceIcd > 0) {
        bossSilenceIcd = Math.max(0, bossSilenceIcd - dt);
      }
      if (bossEqualizeIcd > 0) {
        bossEqualizeIcd = Math.max(0, bossEqualizeIcd - dt);
      }
      if (bossSlashIcd > 0) {
        bossSlashIcd = Math.max(0, bossSlashIcd - dt);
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
          out.finishReason = '沉沦圣堂失陷（3 面战旗耗尽）';
          return out;
        }
        playerRespawnRemain = 3.2;
        out.events.push({
          kind: 'knockout',
          text: `圣光护盾重塑中！剩余战旗 ${livesLeft} 面`,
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
            text: '圣链重铸!',
            color: 0x96f2d7,
            scaleMul: 1.2,
          });
        }
      }

      const totems = listChainTotems();
      const eqFlashes = listEqualizeFlashes();

      // ================= 2. 第一幕：圣链救赎 · 【3·援勾】拽出暗蚀死域 + 【1·愈链/信标】沐光唤醒 =================
      if (act === 'act1_redemption') {
        // 玩家踏入未净化暗蚀死域受轻微暗蚀，在已净化圣泉圈内享受持续回血与加速
        if (player.inPlay) {
          for (let pIdx = 0; pIdx < PVE_CH4_BASE_BLIGHT_POOLS.length; pIdx += 1) {
            const pool = PVE_CH4_BASE_BLIGHT_POOLS[pIdx];
            if (Math.hypot(player.x - pool.x, player.y - pool.y) <= pool.radius) {
              if (poolPurified[pIdx]) {
                player.potionSpeedRemain = Math.max(player.potionSpeedRemain, 0.45);
                healAndChargePlayer(player, 10 * dt, 6 * dt);
              } else if (player.shieldRemain <= 0 && player.invincibleRemain <= 0) {
                applyHpLoss(player, 4.5 * dt);
              }
            }
          }
        }

        for (let i = 1; i < roster.length; i += 1) {
          const k = roster[i];
          if (!k.inPlay || k.pveRole !== 'oathKnight') {
            continue;
          }
          const meta = metas.get(k.id);
          if (!meta) {
            continue;
          }
          const pool = PVE_CH4_BASE_BLIGHT_POOLS[meta.slotIndex % PVE_CH4_BASE_BLIGHT_POOLS.length];

          if (meta.knightStage === 'awakened') {
            stepAwakenedAllyKnight(k, meta, roster, dt);
            continue;
          }

          const distFromPool = Math.hypot(k.x - pool.x, k.y - pool.y);

          if (meta.knightStage === 'trapped') {
            // 检测是否刚被链生【3·援勾】(pullAlly) 拉动位移 -> 顺势滑出死域边缘一次脱困！
            const movedFromCenter = Math.hypot(k.x - pool.x, k.y - pool.y);
            const totemPurifying = totems.some(
              (t) => Math.hypot(t.x - k.x, t.y - k.y) <= t.radius + 0.65,
            );
            if (movedFromCenter >= 0.75) {
              const outDir = player.inPlay
                ? unitOf(player.x - pool.x, player.y - pool.y)
                : unitOf(k.x - pool.x, k.y - pool.y);
              if (distFromPool <= pool.radius + 0.45) {
                k.x = clamp(pool.x + outDir.x * (pool.radius + 0.65), 2.5, LARGE_MAP_WIDTH - 2.5);
                k.y = clamp(pool.y + outDir.y * (pool.radius + 0.65), 2.5, LARGE_MAP_HEIGHT - 2.5);
              }
              meta.knightStage = 'rescued';
              k.vx = 0;
              k.vy = 0;
              k.pinLocked = false;
              k.pinX = k.x;
              k.pinY = k.y;
              k.pinRemain = 2.0;
              k.pveChargeRatio = k.hp / k.maxHp;
              out.floats.push({
                x: k.x,
                y: k.y - 1.35,
                text: '⛓️已拽离死域! 用【1·愈链/信标】奶醒!',
                color: 0x69db7c,
                scaleMul: 1.28,
              });
              continue;
            }
            if (totemPurifying) {
              // 容许玩家直接在死域旁立【1·圣链信标】强行驱散诅咒转入 rescued
              meta.aiClock += dt;
              if (meta.aiClock >= 1.1) {
                const outDir = unitOf(34.0 - pool.x, 23.0 - pool.y);
                k.x = clamp(pool.x + outDir.x * (pool.radius + 0.6), 2.5, LARGE_MAP_WIDTH - 2.5);
                k.y = clamp(pool.y + outDir.y * (pool.radius + 0.6), 2.5, LARGE_MAP_HEIGHT - 2.5);
                meta.knightStage = 'rescued';
              }
            }
            // 困于死域内时：保持跪地静止，且诅咒锁血在 20%..36%（确保【3·援勾】永远判定为 <40% 残血友军拽出！）
            k.vx = 0;
            k.vy = 0;
            k.pinLocked = false;
            k.pinX = k.x;
            k.pinY = k.y;
            k.pinRemain = 2.0;
            k.hp = clamp(k.hp, 32, k.maxHp * 0.36);
            k.pveChargeRatio = k.hp / k.maxHp;
            continue;
          }

          if (meta.knightStage === 'rescued') {
            k.vx = 0;
            k.vy = 0;
            k.pinLocked = false;
            k.pinX = k.x;
            k.pinY = k.y;
            k.pinRemain = 2.0;
            k.hp = Math.max(36, k.hp);

            const nearTotem = totems.some((t) => Math.hypot(t.x - k.x, t.y - k.y) <= t.radius + 0.85);
            const hitByEqualize = eqFlashes.some(
              (f) => f.ownerId === player.id && Math.hypot(f.x - k.x, f.y - k.y) <= f.radius + 0.5,
            );
            if (hitByEqualize) {
              k.hp = k.maxHp;
            } else if (k.healRemain > 0 || nearTotem) {
              // 圣堂沐光共鸣：链生的【1·愈链】或【1·圣链信标】在圣堂内大幅放大对受创圣骑的复苏效率
              k.hp = Math.min(k.maxHp, k.hp + 96 * dt);
            }
            k.pveChargeRatio = k.hp / k.maxHp;

            if (k.hp >= k.maxHp * 0.85) {
              meta.knightStage = 'awakened';
              k.hp = k.maxHp;
              k.pinRemain = 0;
              k.pveChargeRatio = 1;
              poolPurified[meta.slotIndex % 3] = true;
              knightsAwakened += 1;
              healAndChargePlayer(player, 40, 32);
              spawnChainBurst({
                kind: 'towArrive',
                ownerId: player.id,
                x: k.x,
                y: k.y,
                remain: 0.45,
                life: 0.45,
              });
              out.floats.push({
                x: k.x,
                y: k.y - 1.45,
                text: `✨${k.label}苏醒参战! (${knightsAwakened}/3)`,
                color: 0xffe066,
                scaleMul: 1.36,
              });
              out.events.push({
                kind: 'score',
                text: `已救醒${k.label}（${knightsAwakened}/${PVE_CH4_KNIGHT_TARGET}）！可对其放【3·援勾】隔场飞掠！`,
                team: 'red',
              });
            }
          }
        }

        if (knightsAwakened >= PVE_CH4_KNIGHT_TARGET) {
          startAct2(roster, out);
          return out;
        }
      }

      // ================= 3. 第二幕：【2·盾脉】寄生暗影冥驹穿雾 & 【4·扰锋】沉默断咏破衣 =================
      if (act === 'act2_silence') {
        if (urgentActive) {
          urgentRemain = Math.max(0, urgentRemain - dt);
          for (let i = 1; i < roster.length; i += 1) {
            const font = roster[i];
            if (!font.inPlay || font.pveRole !== 'corruptFont' || font.hp <= 0) {
              continue;
            }
            const purifiedBySkill =
              font.burnRemain > 0 ||
              font.silenceRemain > 0 ||
              totems.some((t) => Math.hypot(t.x - font.x, t.y - font.y) <= t.radius + font.radius + 0.85) ||
              eqFlashes.some((f) => Math.hypot(f.x - font.x, f.y - font.y) <= f.radius + 0.5);
            if (purifiedBySkill) {
              applyHpLoss(font, font.hp + 20);
              out.floats.push({
                x: font.x,
                y: font.y - 1.3,
                text: '✨圣光净泉!',
                color: 0x96f2d7,
                scaleMul: 1.28,
              });
            }
          }

          const fontsLeft = roster.filter((u) => u.inPlay && u.pveRole === 'corruptFont' && u.hp > 0).length;
          if (fontsLeft === 0) {
            urgentActive = false;
            urgentCompleted = true;
            healAndChargePlayer(player, 100, 100);
            out.events.push({
              kind: 'score',
              text: '★ 紧急军令完成！双圣泉已净化：充满【5·均血】必杀，且莫德雷德血契削弱！',
              team: 'red',
            });
            out.floats.push({
              x: player.x,
              y: player.y - 1.5,
              text: '★圣泉净化 · 【5·均血】已满!',
              color: 0xffe066,
              scaleMul: 1.36,
            });
          } else if (urgentRemain <= 0) {
            urgentActive = false;
            urgentFailed = true;
            for (let i = 1; i < roster.length; i += 1) {
              if (roster[i].inPlay && roster[i].pveRole === 'corruptFont') {
                clearSlot(roster[i]);
              }
            }
            out.events.push({
              kind: 'phase',
              text: '紧急军令超时：受蚀圣泉枯竭，莫德雷德保留满额血契生命！',
              team: 'blue',
            });
          }
        }

        // 噬魂暗雾环：未开启【2·盾脉】（寄生或圣盾急行）硬闯主祭外围暗雾环将被大幅滞速
        if (player.inPlay && player.leechRemain <= 0 && player.shieldRemain <= 0) {
          for (let i = 1; i < roster.length; i += 1) {
            const c = roster[i];
            if (!c.inPlay || c.pveRole !== 'cantor') {
              continue;
            }
            const cm = metas.get(c.id);
            if (!cm || cm.brokenRemain > 0) {
              continue;
            }
            const d = Math.hypot(player.x - c.x, player.y - c.y);
            if (d >= PVE_CH4_MIASMA_INNER && d <= PVE_CH4_MIASMA_OUTER) {
              player.vx *= 0.78;
              player.vy *= 0.78;
              if (player.invincibleRemain <= 0) {
                applyHpLoss(player, 3.5 * dt);
              }
              if (miasmaToastIcd <= 0) {
                miasmaToastIcd = 3.6;
                out.floats.push({
                  x: player.x,
                  y: player.y - 1.3,
                  text: '🌫️暗雾滞速! 用【2·盾脉】寄生冥驹/急行穿越!',
                  color: 0xd0bfff,
                  scaleMul: 1.18,
                });
              }
              break;
            }
          }
        }

        // 暗影冥驹巡弋回路：当被玩家【2·盾脉】寄生吸附时，受惊加速直奔最近未破防主祭！
        const liveCantors = roster.filter((u) => u.inPlay && u.pveRole === 'cantor' && u.hp > 0);
        for (let i = 1; i < roster.length; i += 1) {
          const steed = roster[i];
          if (!steed.inPlay || steed.pveRole !== 'shadowSteed') {
            continue;
          }
          const sm = metas.get(steed.id);
          if (!sm) {
            continue;
          }
          const riddenByPlayer = player.inPlay && player.leechRemain > 0 && player.leechTargetId === steed.id;
          if (riddenByPlayer) {
            // 骑乘期间保护冥驹不被吸血吸死，令其高速载着链生直冲最近祭坛
            steed.hp = Math.max(45, steed.hp);
            const targetCantor =
              liveCantors.find((c) => (metas.get(c.id)?.brokenRemain ?? 0) <= 0) ?? liveCantors[0];
            if (targetCantor) {
              const mv = unitOf(targetCantor.x - steed.x, targetCantor.y - steed.y);
              if (mv.dist > 2.4) {
                steed.allowOverCap = true;
                steed.vx = mv.x * 11.2;
                steed.vy = mv.y * 11.2;
                steed.facingX = mv.x;
                steed.facingY = mv.y;
                continue;
              }
            }
          } else {
            steed.hp = Math.min(steed.maxHp, steed.hp + 15 * dt);
          }

          const wp = SHADOW_STEED_CIRCUIT[sm.waypointIdx % SHADOW_STEED_CIRCUIT.length];
          const mv = unitOf(wp.x - steed.x, wp.y - steed.y);
          if (mv.dist <= 1.4) {
            sm.waypointIdx = (sm.waypointIdx + 1) % SHADOW_STEED_CIRCUIT.length;
          } else if (steed.stunRemain <= 0 && steed.pinRemain <= 0) {
            steed.vx = mv.x * 6.8;
            steed.vy = mv.y * 6.8;
            steed.facingX = mv.x;
            steed.facingY = mv.y;
          }
        }

        // 暗影禁咒主祭吟唱读条 & 【4·扰锋】范围沉默反噬破衣判定
        for (const cantor of liveCantors) {
          const cm = metas.get(cantor.id);
          if (!cm) {
            continue;
          }
          cantor.x = cantor.pinX;
          cantor.y = cantor.pinY;

          if (cantor.silenceRemain <= 0) {
            cm.silenceHandled = false;
          }

          // 被链生【4·扰锋】赋予沉默 -> 立刻打断禁咒并引发反噬破衣（×2.4 易伤）！
          if (cantor.silenceRemain > 0 && !cm.silenceHandled) {
            cm.silenceHandled = true;
            silenceInterrupts += 1;
            const wasChanting = cm.chanting;
            cm.chanting = false;
            cm.brokenRemain = 6.0;
            cantor.pveShieldIntact = false;
            cantor.shieldRemain = 6.0;
            cantor.shieldMul = 2.4;

            const backlashDmg = urgentCompleted ? 115 : wasChanting ? 95 : 70;
            cantor.hp = Math.max(0, cantor.hp - backlashDmg);
            healAndChargePlayer(player, 24, 24);
            out.extraHits.push({
              victimId: cantor.id,
              sourceId: player.id,
              victimLabel: cantor.label,
              sourceLabel: player.label,
              damage: backlashDmg,
              knockback: 0,
              relSpeed: 0,
              threshold: 0,
              hitKind: 'skill',
              activeRamCrit: true,
            });
            out.floats.push({
              x: cantor.x,
              y: cantor.y - 1.5,
              text: `⚡扰锋断咏! 反噬 -${backlashDmg} & 易伤×2.4!`,
              color: 0xffe066,
              scaleMul: 1.34,
            });
            continue;
          }

          if (cm.brokenRemain > 0) {
            cm.brokenRemain = Math.max(0, cm.brokenRemain - dt);
            cantor.pveShieldIntact = false;
            cantor.shieldRemain = Math.max(0.2, cm.brokenRemain);
            cantor.shieldMul = 2.4;
            if (cm.brokenRemain <= 0) {
              cm.chanting = true;
              cm.chantTimer = cm.chantTotal;
              cantor.pveShieldIntact = true;
            }
            continue;
          }

          // 未被沉默破魔时：暗影圣咏法衣减伤 80%，持续吟唱禁咒
          cantor.pveShieldIntact = true;
          cantor.shieldRemain = 0.25;
          cantor.shieldMul = 0.2;
          cm.chanting = true;
          cm.chantTimer -= dt;
          if (cm.chantTimer <= 0) {
            cm.chantTimer = cm.chantTotal;
            if (
              player.inPlay &&
              player.invincibleRemain <= 0 &&
              Math.hypot(player.x - cantor.x, player.y - cantor.y) <= 8.5
            ) {
              const pulseTaken = Math.round(applyHpLoss(player, player.shieldRemain > 0 ? 14 : 28));
              if (pulseTaken > 0) {
                out.extraHits.push({
                  victimId: player.id,
                  sourceId: cantor.id,
                  victimLabel: player.label,
                  sourceLabel: cantor.label,
                  damage: pulseTaken,
                  knockback: 4,
                  relSpeed: 6,
                  threshold: 0,
                  hitKind: 'skill',
                });
              }
            }
            out.floats.push({
              x: cantor.x,
              y: cantor.y - 1.4,
              text: '暗影禁咒迸发! 用【4·扰锋】沉默断咏!',
              color: 0xe599f7,
              scaleMul: 1.18,
            });
          }
        }
      }

      // ================= 4. 第三幕：血契天平 · 堕落圣裁官【莫德雷德】 =================
      if (act === 'act3_scales') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay && u.hp > 0);
        if (boss) {
          // 推进场上受缚赎罪骑（14% 残血红队祭品：支持【5·均血】天平逆转、【3·援勾】拽离断契、【1·愈链】唤醒助战）
          for (let i = 1; i < roster.length; i += 1) {
            const m = roster[i];
            if (!m.inPlay || m.pveRole !== 'martyr') {
              continue;
            }
            const mm = metas.get(m.id);
            if (!mm) {
              continue;
            }
            if (mm.knightStage === 'awakened') {
              stepAwakenedAllyKnight(m, mm, roster, dt);
              continue;
            }

            const distBoss = Math.hypot(m.x - boss.x, m.y - boss.y);
            const nearTotem = totems.some((t) => Math.hypot(t.x - m.x, t.y - m.y) <= t.radius + 0.85);
            if (m.healRemain > 0 || nearTotem) {
              m.hp = Math.min(m.maxHp, m.hp + 92 * dt);
            } else {
              m.hp = Math.max(20, m.hp);
            }
            m.pveChargeRatio = m.hp / m.maxHp;

            // 若玩家用【3·援勾】将赎罪骑拽离莫德雷德 (>6.0 格) 或用【1·愈链/信标】将其奶醒 (>=75% 血) -> 扯断血契反噬 -50 架势！
            if (!mm.pactSevered && (distBoss >= 6.0 || m.hp >= m.maxHp * 0.75)) {
              mm.pactSevered = true;
              mm.knightStage = 'awakened';
              m.hp = m.maxHp;
              m.pinRemain = 0;
              healAndChargePlayer(player, 28, 36);
              if (bossBrokenRemain <= 0) {
                bossPosture = Math.max(0, bossPosture - 50);
                if (bossPosture <= 0) {
                  breakMordredPosture(boss, player, roster, out, '⛓️血契尽断反噬!', 85);
                } else {
                  out.floats.push({
                    x: boss.x,
                    y: boss.y - 1.75,
                    text: '⛓️血契扯断! 架势 -50 & 必杀+36!',
                    color: 0x69db7c,
                    scaleMul: 1.32,
                  });
                }
              }
              continue;
            }

            m.vx = 0;
            m.vy = 0;
            m.pinLocked = false;
            m.pinX = m.x;
            m.pinY = m.y;
            m.pinRemain = 2.0;
          }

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
              bossMode = 'pactRitual';
              bossTimer = 2.5;
              spawnMartyrsNearBoss(roster, boss.x, boss.y);
              out.floats.push({
                x: boss.x,
                y: boss.y - 1.8,
                text: '噬魂血契重结!',
                color: 0xda77f2,
                scaleMul: 1.22,
              });
            }
          } else {
            boss.pveBossBroken = false;
            boss.pveShieldIntact = true;
            boss.shieldRemain = 0.3;
            boss.shieldMul = 0.32;
            bossTimer -= dt;

            // 1) 王牌判定：【5·均血】天平神圣审判命中莫德雷德 -> 直接轰空 100 架势瞬间破防！
            const hitByEqualize =
              frameHits.some((h) => h.victimId === boss.id && h.sourceId === player.id && h.noUltCredit) ||
              eqFlashes.some(
                (f) => f.ownerId === player.id && Math.hypot(boss.x - f.x, boss.y - f.y) <= f.radius + 0.55,
              );
            if (hitByEqualize && bossEqualizeIcd <= 0) {
              bossEqualizeIcd = 1.2;
              breakMordredPosture(boss, player, roster, out, '⚖️均血天平圣裁!', 95);
            }

            // 2) 【4·扰锋】沉默命中莫德雷德 -> 打断暗蚀圣裁读条并重创 -55 架势！
            if (bossBrokenRemain <= 0 && boss.silenceRemain > 0 && bossSilenceIcd <= 0) {
              bossSilenceIcd = 2.6;
              bossPosture = Math.max(0, bossPosture - 55);
              healAndChargePlayer(player, 20, 26);
              if (bossMode === 'darkChant' || bossMode === 'slashWindup') {
                bossMode = 'pactRitual';
                bossTimer = 2.0;
                boss.vx = 0;
                boss.vy = 0;
              }
              if (bossPosture <= 0) {
                breakMordredPosture(boss, player, roster, out, '⚡扰锋破魔断契!', 80);
              } else {
                out.floats.push({
                  x: boss.x,
                  y: boss.y - 1.75,
                  text: '⚡扰锋沉默断契 · 架势 -55!',
                  color: 0xffe066,
                  scaleMul: 1.32,
                });
              }
            }

            if (bossBrokenRemain <= 0) {
              const distPlayer = player.inPlay ? Math.hypot(boss.x - player.x, boss.y - player.y) : 999;
              const playerLeechingBoss =
                player.inPlay && player.leechRemain > 0 && player.leechTargetId === boss.id;

              if (bossMode === 'pactRitual') {
                if (player.inPlay && !playerLeechingBoss) {
                  const mv = unitOf(player.x - boss.x, player.y - boss.y);
                  if (mv.dist > 4.2) {
                    boss.vx = mv.x * 3.4;
                    boss.vy = mv.y * 3.4;
                  } else {
                    boss.vx *= 0.8;
                    boss.vy *= 0.8;
                  }
                  boss.facingX = mv.x;
                  boss.facingY = mv.y;
                }
                if (bossTimer <= 0) {
                  const unseveredMartyrs = roster.filter(
                    (u) => u.inPlay && u.pveRole === 'martyr' && metas.get(u.id)?.knightStage !== 'awakened',
                  ).length;
                  if (unseveredMartyrs > 0) {
                    bossMode = 'darkChant';
                    bossTimer = 2.4;
                    boss.vx = 0;
                    boss.vy = 0;
                  } else {
                    const aimX = player.inPlay ? player.x : 36.0;
                    const aimY = player.inPlay ? player.y : 23.0;
                    const d = unitOf(aimX - boss.x, aimY - boss.y);
                    bossMode = 'slashWindup';
                    bossTimer = 1.25;
                    slashX0 = boss.x;
                    slashY0 = boss.y;
                    slashDirX = d.x;
                    slashDirY = d.y;
                    slashX1 = clamp(boss.x + d.x * 18.5, 3.2, LARGE_MAP_WIDTH - 3.2);
                    slashY1 = clamp(boss.y + d.y * 18.5, 3.2, LARGE_MAP_HEIGHT - 3.2);
                    boss.vx = 0;
                    boss.vy = 0;
                    boss.facingX = d.x;
                    boss.facingY = d.y;
                  }
                }
              } else if (bossMode === 'darkChant') {
                boss.vx = 0;
                boss.vy = 0;
                if (bossTimer <= 0) {
                  if (player.inPlay && !playerLeechingBoss && player.invincibleRemain <= 0 && distPlayer <= 6.2) {
                    const rawBlast = player.shieldRemain > 0 ? 16 : 36;
                    const taken = Math.round(applyHpLoss(player, rawBlast));
                    if (taken > 0) {
                      out.extraHits.push({
                        victimId: player.id,
                        sourceId: boss.id,
                        victimLabel: player.label,
                        sourceLabel: boss.label,
                        damage: taken,
                        knockback: 6,
                        relSpeed: 8,
                        threshold: 0,
                        hitKind: 'skill',
                      });
                    }
                  }
                  const aimX = player.inPlay ? player.x : 36.0;
                  const aimY = player.inPlay ? player.y : 23.0;
                  const d = unitOf(aimX - boss.x, aimY - boss.y);
                  bossMode = 'slashWindup';
                  bossTimer = 1.2;
                  slashX0 = boss.x;
                  slashY0 = boss.y;
                  slashDirX = d.x;
                  slashDirY = d.y;
                  slashX1 = clamp(boss.x + d.x * 18.5, 3.2, LARGE_MAP_WIDTH - 3.2);
                  slashY1 = clamp(boss.y + d.y * 18.5, 3.2, LARGE_MAP_HEIGHT - 3.2);
                }
              } else if (bossMode === 'slashWindup') {
                boss.vx *= 0.7;
                boss.vy *= 0.7;
                boss.facingX = slashDirX;
                boss.facingY = slashDirY;
                if (bossTimer <= 0) {
                  bossMode = 'slashCharge';
                  bossTimer = 1.15;
                  boss.allowOverCap = true;
                  boss.vx = slashDirX * 11.8;
                  boss.vy = slashDirY * 11.8;
                }
              } else if (bossMode === 'slashCharge') {
                boss.allowOverCap = true;
                boss.vx = slashDirX * 11.8;
                boss.vy = slashDirY * 11.8;
                boss.facingX = slashDirX;
                boss.facingY = slashDirY;

                // 若玩家正用【2·盾脉】寄生贴附在莫德雷德身上 -> 完全免疫冲斩伤害！
                if (
                  player.inPlay &&
                  !playerLeechingBoss &&
                  player.invincibleRemain <= 0 &&
                  distPlayer <= player.radius + boss.radius + 0.35 &&
                  bossSlashIcd <= 0
                ) {
                  bossSlashIcd = 0.9;
                  const slashDmg = player.shieldRemain > 0 ? 16 : 38;
                  const taken = Math.round(applyHpLoss(player, slashDmg));
                  player.vx += slashDirX * 7.0;
                  player.vy += slashDirY * 7.0;
                  if (taken > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: boss.id,
                      victimLabel: player.label,
                      sourceLabel: boss.label,
                      damage: taken,
                      knockback: 7,
                      relSpeed: 11,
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
                  bossMode = 'pactRitual';
                  bossTimer = 2.4;
                  boss.vx = 0;
                  boss.vy = 0;
                  spawnMartyrsNearBoss(roster, boss.x, boss.y);
                }
              }
            }
          }
        }
      }

      // ================= 5. 暗蚀缚魂卒简单 AI 与增援 =================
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
        const spd = m.silenceRemain > 0 ? 2.1 : 3.6;
        m.vx = mv.x * spd;
        m.vy = mv.y * spd;
        m.facingX = mv.x;
        m.facingY = mv.y;
      }

      if (waveTimer <= 0) {
        const liveMinions = roster.filter((u) => u.inPlay && u.pveRole === 'minion').length;
        if (act === 'act1_redemption') {
          waveTimer = 6.0;
          if (liveMinions < 4) {
            const p = PVE_CH4_BASE_BLIGHT_POOLS[Math.floor(actElapsed) % PVE_CH4_BASE_BLIGHT_POOLS.length];
            spawnUnit(roster, 'minion', clamp(p.x + 4.5, 4, LARGE_MAP_WIDTH - 4), p.y);
          }
        } else if (act === 'act2_silence') {
          waveTimer = 6.5;
          if (liveMinions < 3) {
            spawnUnit(roster, 'minion', 42.0, 23.0);
          }
        } else if (act === 'act3_scales') {
          waveTimer = 7.5;
          const boss = roster.find((u) => u.id === bossId && u.inPlay);
          if (boss && liveMinions < 3) {
            spawnUnit(roster, 'minion', clamp(boss.x + 3.8, 4, LARGE_MAP_WIDTH - 4), boss.y);
          }
        }
      }

      // ================= 6. 结算敌军阵亡、阶段推进与通关 =================
      for (let i = 1; i < roster.length; i += 1) {
        const u = roster[i];
        if (!u.inPlay || u.team === 'red' || u.hp > 0) {
          continue;
        }
        const role = u.pveRole ?? 'minion';
        // 保护骑乘巡逻中的暗影冥驹：若被误杀则在回路起点自动重生补位，保证【2·盾脉】搭车机制始终可用
        if (role === 'shadowSteed') {
          const sm = metas.get(u.id);
          const wpIdx = ((sm?.slotIndex ?? 0) * 3) % SHADOW_STEED_CIRCUIT.length;
          const wp = SHADOW_STEED_CIRCUIT[wpIdx];
          u.hp = u.maxHp;
          u.x = wp.x;
          u.y = wp.y;
          u.vx = 0;
          u.vy = 0;
          continue;
        }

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

        if (role === 'cantor') {
          cantorsDefeated += 1;
          healAndChargePlayer(player, 36, 28);
          out.events.push({
            kind: 'knockout',
            text: `讨伐${uLabel}（${cantorsDefeated}/${PVE_CH4_CANTOR_TARGET}）`,
            team: 'red',
          });
          if (cantorsDefeated === 1 && !urgentTriggered) {
            triggerUrgentFonts(roster, out);
          }
        } else if (role === 'corruptFont') {
          healAndChargePlayer(player, 24, 30);
        } else if (role === 'boss') {
          cleared = true;
          out.finished = 'win';
          out.finishReason = '堕落圣裁官·莫德雷德已伏诛，沉沦圣堂重归圣光！';
          out.events.push({
            kind: 'phase',
            text: '★ 第四章通关：圣链誓约重铸，堕落圣裁官·莫德雷德已被神圣天平裁决！',
            team: 'red',
          });
          return out;
        }
      }

      if (act === 'act2_silence' && cantorsDefeated >= PVE_CH4_CANTOR_TARGET) {
        startAct3(roster, out);
      }

      return out;
    },

    snapshot(roster, elapsedSec) {
      const markers: PveObjectiveMarker[] = [];
      const telegraphs: PveTelegraph[] = [];
      const links: PveChainLink[] = [];
      let bossHud: PveBossHudState | null = null;
      const p0 = roster[0];

      if (act === 'act1_redemption') {
        for (let i = 1; i < roster.length; i += 1) {
          const k = roster[i];
          if (!k.inPlay || k.pveRole !== 'oathKnight') {
            continue;
          }
          const km = metas.get(k.id);
          if (km?.knightStage !== 'awakened') {
            markers.push({
              id: `oath_${k.id}`,
              kind: 'oathKnight',
              label: k.label,
              x: k.x,
              y: k.y,
            });
          } else if (p0?.inPlay && Math.hypot(p0.x - k.x, p0.y - k.y) <= 9.0) {
            links.push({
              fromX: p0.x,
              fromY: p0.y,
              toX: k.x,
              toY: k.y,
              kind: 'holyBond',
            });
          }
        }
      } else if (act === 'act2_silence') {
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          if (!b.inPlay) {
            continue;
          }
          if (b.pveRole === 'cantor') {
            markers.push({
              id: `cantor_${b.id}`,
              kind: 'cantor',
              label: b.label,
              x: b.x,
              y: b.y,
            });
            const cm = metas.get(b.id);
            if (cm && cm.chanting && cm.brokenRemain <= 0) {
              telegraphs.push({
                kind: 'quake',
                x: b.x,
                y: b.y,
                radius: 5.2,
                progress: clamp(1 - cm.chantTimer / cm.chantTotal, 0, 1),
              });
            }
          } else if (b.pveRole === 'corruptFont') {
            markers.push({
              id: `font_${b.id}`,
              kind: 'corruptFont',
              label: b.label,
              x: b.x,
              y: b.y,
              urgent: true,
            });
          }
        }
      } else if (act === 'act3_scales') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay && u.hp > 0) ?? null;
        if (boss) {
          markers.push({
            id: `mordred_${boss.id}`,
            kind: 'boss',
            label: '堕落圣裁官·莫德雷德',
            x: boss.x,
            y: boss.y,
          });
          for (let i = 1; i < roster.length; i += 1) {
            const m = roster[i];
            if (!m.inPlay || m.pveRole !== 'martyr') {
              continue;
            }
            const mm = metas.get(m.id);
            if (mm?.knightStage !== 'awakened') {
              markers.push({
                id: `martyr_${m.id}`,
                kind: 'martyr',
                label: m.label,
                x: m.x,
                y: m.y,
              });
              if (bossBrokenRemain <= 0) {
                links.push({
                  fromX: boss.x,
                  fromY: boss.y,
                  toX: m.x,
                  toY: m.y,
                  kind: 'bloodPact',
                });
              }
            }
          }

          if (bossBrokenRemain <= 0) {
            if (bossMode === 'darkChant') {
              telegraphs.push({
                kind: 'quake',
                x: boss.x,
                y: boss.y,
                radius: 6.0,
                progress: clamp(1 - bossTimer / 2.4, 0, 1),
              });
            } else if (bossMode === 'slashWindup') {
              telegraphs.push({
                kind: 'corridor',
                x0: slashX0,
                y0: slashY0,
                x1: slashX1,
                y1: slashY1,
                halfWidth: 1.75,
                progress: clamp(1 - bossTimer / 1.25, 0, 1),
              });
            }
          }

          bossHud = {
            ballId: boss.id,
            name: '堕落圣裁官 · 莫德雷德',
            title: '沉沦圣堂噬魂血契统帅',
            hp: Math.max(0, Math.ceil(boss.hp)),
            maxHp: bossMaxHp,
            posture: bossBrokenRemain > 0 ? 0 : Math.round(bossPosture),
            maxPosture: bossMaxPosture,
            brokenRemain: bossBrokenRemain,
            stateTag:
              bossBrokenRemain > 0
                ? `★ 血契崩裂瘫痪 (${bossBrokenRemain.toFixed(1)}s) · 承受 ×2.25 伤害！`
                : bossMode === 'darkChant'
                  ? '⚠️ 暗蚀圣裁吟唱中！速放【4·扰锋】沉默断法（架势 -55）或开【5·均血】审判！'
                  : bossMode === 'slashWindup' || bossMode === 'slashCharge'
                    ? '⚠️ 堕落冲斩！按【2·盾脉】寄生贴附首领免伤吸血，二段爆裂反打！'
                    : '⚖️ 站入残血赎罪骑与首领之间开【5·均血】一击破满架势，或【3·援勾】拽人断契！',
          };
        }
      }

      const urgentSnap: PveUrgentState | null =
        urgentTriggered && (urgentActive || urgentCompleted || urgentFailed)
          ? {
              active: urgentActive,
              completed: urgentCompleted,
              failed: urgentFailed,
              title: '圣光净化中庭 2 座受蚀圣泉',
              remainSec: urgentRemain,
              totalSec: urgentTotal,
              hudActiveLabel: '⚡紧急：【愈链/信标/扰锋】净化 2 座受蚀圣泉',
              hudDoneLabel: '★ 双圣泉已净：【5·均血】已满 & 血契削弱',
              hudFailLabel: '圣泉枯竭：首领保留满额血契',
              resultLabel: '紧急军令·圣光净化受蚀圣泉',
            }
          : null;

      const actIndex: 1 | 2 | 3 = act === 'act1_redemption' ? 1 : act === 'act2_silence' ? 2 : 3;
      const actBadge =
        act === 'act1_redemption'
          ? '第一幕 · 圣链救赎'
          : act === 'act2_silence'
            ? '第二幕 · 盾脉断咏'
            : '第三幕 · 血契天平';
      const objectiveTone = act === 'act1_redemption' ? 'flag' : act === 'act2_silence' ? 'siege' : 'boss';
      const objectiveTitle =
        act === 'act1_redemption'
          ? '【援勾】拽出暗蚀死域并用【愈链/信标】唤醒 3 名誓约圣骑'
          : act === 'act2_silence'
            ? '【盾脉】寄生冥驹穿雾，【扰锋】沉默打断并讨伐 3 名禁咒主祭'
            : '以【均血】天平审判或【扰锋/援勾】断契击败【莫德雷德】';
      const objectiveCountText =
        act === 'act1_redemption'
          ? `${knightsAwakened} / ${PVE_CH4_KNIGHT_TARGET} 骑`
          : act === 'act2_silence'
            ? `${cantorsDefeated} / ${PVE_CH4_CANTOR_TARGET} 名`
            : cleared
              ? '已破关'
              : '血契决战';
      const objectiveProgress =
        act === 'act1_redemption'
          ? knightsAwakened
          : act === 'act2_silence'
            ? cantorsDefeated
            : cleared
              ? 1
              : 0;
      const objectiveTarget =
        act === 'act1_redemption'
          ? PVE_CH4_KNIGHT_TARGET
          : act === 'act2_silence'
            ? PVE_CH4_CANTOR_TARGET
            : 1;
      const hookTip =
        act === 'act1_redemption'
          ? '对死域内残血圣骑按【3·援勾】一把拽出毒圈，再放【1·愈链 / 圣链信标】奶醒助战（对满血圣骑放【援勾】可隔场瞬飞）！'
          : act === 'act2_silence'
            ? `对巡逻暗影冥驹按【2·盾脉】寄生搭车无视暗雾直冲祭坛，趁吟唱放【4·扰锋】沉默触发反噬破衣（已断咏 ${silenceInterrupts}）！`
            : '冲进残血赎罪骑与莫德雷德中间按【5·均血】一击轰空 100 架势破防，或用【4·扰锋】沉默 /【3·援勾】拽人断契！';

      return {
        chapterId: 'ch4_chain',
        chapterTitle: '第四章 · 圣链誓约',
        hero: 'chain',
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
        maxLives: PVE_CH4_MAX_LIVES,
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
        blightPools: act === 'act1_redemption' ? currentBlightPools() : undefined,
        miasmaRings: act === 'act2_silence' ? currentMiasmaRings(roster) : undefined,
      };
    },
  };
}
