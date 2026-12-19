import {
  LARGE_MAP_HEIGHT,
  LARGE_MAP_POST_RADIUS,
  LARGE_MAP_POSTS,
  LARGE_MAP_WIDTH,
} from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import { registerPveModeModule } from './modeModuleRegistry';
import {
  getPrismUltState,
  listPrismBoards,
  listPrismShuttles,
  type PrismBoard,
} from './prismFields';
import type { PveChapter1Controller, PveChapter1TickOut } from './pveChapterTypes';
import type {
  PveActId,
  PveBossHudState,
  PveChainLink,
  PveGateLock,
  PveGrade,
  PveObjectiveMarker,
  PveTelegraph,
  PveUnitRole,
  PveUrgentState,
} from './pveTypes';
import { applySkillDamage } from './skillHits';
import { distToSegment } from './skillQuery';
import { TEAM_META } from './teamMeta';
import { ULT_ENERGY_MAX } from './ultEnergy';

export const PVE_CH10_POOL_SIZE = 28;
export const PVE_CH10_PLAYER_MAX_HP = 380;
export const PVE_CH10_MAX_LIVES = 3;
export const PVE_CH10_TIME_LIMIT_SEC = 300;

export const PVE_CH10_TOWER_TARGET = 3;
export const PVE_CH10_RIDER_TARGET = 3;

/** 第一幕 3 座【星棱光塔】：紧贴北壁、南壁与东北星柱，天然提供折角飞梭与弹力斜板黄金反射角。 */
export const PVE_CH10_TOWER_SPOTS = [
  { x: 36.0, y: 4.6, label: '北壁星棱光塔' },
  { x: 36.0, y: 41.4, label: '南壁星棱光塔' },
  { x: 55.5, y: 19.5, label: '东庭星棱光塔' },
] as const;

/** 第二幕 3 骑【星轨铁骑】沿壁与石柱巡航路线：便于【2·锁舵镖】锁直撞壁或撞【3·弹力斜板】碎甲。 */
const ASTRAL_RIDER_LOOPS: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>> = [
  [
    { x: 24.0, y: 8.5 },
    { x: 64.0, y: 8.5 },
    { x: 64.0, y: 15.5 },
    { x: 24.0, y: 15.5 },
  ],
  [
    { x: 66.0, y: 23.0 },
    { x: 28.0, y: 23.0 },
  ],
  [
    { x: 24.0, y: 37.5 },
    { x: 64.0, y: 37.5 },
    { x: 64.0, y: 30.5 },
    { x: 24.0, y: 30.5 },
  ],
];

/** 紧急军令【星穹流光鹿】折角星轨巡游路线。 */
const STAR_STAG_WAYPOINTS = [
  { x: 26.0, y: 11.0 },
  { x: 62.0, y: 11.0 },
  { x: 62.0, y: 35.0 },
  { x: 26.0, y: 35.0 },
] as const;

type Ch10UnitMeta = {
  role: PveUnitRole;
  slotIdx: number;
  wpIdx: number;
  shieldRegenRemain: number;
  crashIcd: number;
  skillArmorHits: number;
};

type AstralBossMode = 'orbit' | 'astralWindup' | 'astralCharge' | 'broken';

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

function checkObstacleCrash(
  u: BallBody,
  boards: readonly PrismBoard[],
): 'board' | 'wall' | 'post' | null {
  for (const b of boards) {
    if (b.remain <= 1e-5) {
      continue;
    }
    const d = distToSegment(u.x, u.y, b.x0, b.y0, b.x1, b.y1);
    if (d <= u.radius + b.halfWidth + 0.55) {
      return 'board';
    }
  }
  for (const post of LARGE_MAP_POSTS) {
    if (Math.hypot(u.x - post.x, u.y - post.y) <= u.radius + LARGE_MAP_POST_RADIUS + 0.55) {
      return 'post';
    }
  }
  const wallPad = u.radius + 0.65;
  if (
    u.x <= wallPad ||
    u.x >= LARGE_MAP_WIDTH - wallPad ||
    u.y <= wallPad ||
    u.y >= LARGE_MAP_HEIGHT - wallPad
  ) {
    return 'wall';
  }
  return null;
}

export function createPveChapter10Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 14.0,
    y: 23.0,
    color: TEAM_META.red.main,
    label: '折星',
    facingX: 1,
    facingY: 0,
    hp: PVE_CH10_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 14.0,
    spawnY: 23.0,
    hero: 'prism',
  });
  player.maxHp = PVE_CH10_PLAYER_MAX_HP;
  player.hp = PVE_CH10_PLAYER_MAX_HP;
  balls.push(player);

  for (let i = 0; i < PVE_CH10_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `星穹卫${i + 1}`,
      facingX: -1,
      facingY: 0,
      hp: 34,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 42,
      spawnY: 23,
      hero: 'prism',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

export function createPveChapter10Controller(): PveChapter1Controller {
  const metas = new Map<number, Ch10UnitMeta>();
  const emptyLocks: readonly PveGateLock[] = [];

  let act: PveActId = 'act1_ricochet_targets';
  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH10_MAX_LIVES;
  let playerRespawnRemain = 0;
  let cleared = false;

  let towersDestroyed = 0;
  let ridersDestroyed = 0;

  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 28;
  let stagId = -1;

  let bossId = -1;
  let bossMode: AstralBossMode = 'orbit';
  let bossTimer = 1.9;
  let bossPosture = 100;
  const bossMaxPosture = 100;
  let bossBrokenRemain = 0;
  let bossCrashIcd = 0;
  let bossAimX = -1;
  let bossAimY = 0;

  const clearSlot = (b: BallBody): void => {
    b.inPlay = false;
    b.vx = 0;
    b.vy = 0;
    b.x = -20;
    b.y = -20;
    b.pinRemain = 0;
    b.pinLocked = false;
    b.stunRemain = 0;
    b.shieldMul = 1;
    b.shieldRemain = 0;
    b.steerLockRemain = 0;
    b.steerLockSlamDamage = 0;
    b.steerLockSlamStun = 0;
    b.pveShieldIntact = false;
    b.pveBossBroken = false;
    metas.delete(b.id);
  };

  const allocSlot = (roster: BallBody[]): BallBody | null => {
    for (let i = 1; i < roster.length; i += 1) {
      if (!roster[i].inPlay) {
        return roster[i];
      }
    }
    return null;
  };

  const bumpCombo = (n = 1): void => {
    kills += n;
    combo += n;
    if (combo > maxCombo) {
      maxCombo = combo;
    }
    comboDecayRemain = 6.0;
  };

  const healAndChargePlayer = (player: BallBody, heal: number, ultGain: number): void => {
    if (!player.inPlay) {
      return;
    }
    player.hp = Math.min(player.maxHp, player.hp + heal);
    player.ultEnergy = Math.min(ULT_ENERGY_MAX, player.ultEnergy + ultGain);
  };

  const spawnUnit = (
    roster: BallBody[],
    opts: {
      role: PveUnitRole;
      label: string;
      x: number;
      y: number;
      hp: number;
      radius?: number;
      slotIdx?: number;
      pinned?: boolean;
      shielded?: boolean;
      shieldMul?: number;
      color?: number;
    },
  ): BallBody | null => {
    const slot = allocSlot(roster);
    if (!slot) {
      return null;
    }
    slot.inPlay = true;
    slot.pveRole = opts.role;
    slot.label = opts.label;
    slot.x = opts.x;
    slot.y = opts.y;
    slot.spawnX = opts.x;
    slot.spawnY = opts.y;
    slot.vx = 0;
    slot.vy = 0;
    slot.facingX = -1;
    slot.facingY = 0;
    slot.radius = opts.radius ?? 1.0;
    slot.maxHp = opts.hp;
    slot.hp = opts.hp;
    slot.color = opts.color ?? TEAM_META.blue.main;
    slot.invincibleRemain = 0;
    slot.stunRemain = 0;
    slot.silenceRemain = 0;
    slot.steerLockRemain = 0;
    slot.steerLockSlamDamage = 0;
    slot.steerLockSlamStun = 0;
    slot.pinLocked = Boolean(opts.pinned);
    slot.pinRemain = opts.pinned ? 9999 : 0;
    slot.pinX = opts.x;
    slot.pinY = opts.y;
    slot.pveShieldIntact = Boolean(opts.shielded);
    slot.pveBossBroken = false;
    slot.shieldMul = opts.shieldMul ?? (opts.shielded ? 0.45 : 1);
    slot.shieldRemain = opts.shielded || (opts.shieldMul !== undefined && opts.shieldMul !== 1) ? 9999 : 0;
    slot.pveHookPriority = opts.role === 'minion' ? 0 : 2;
    metas.set(slot.id, {
      role: opts.role,
      slotIdx: opts.slotIdx ?? 0,
      wpIdx: 1,
      shieldRegenRemain: 0,
      crashIcd: 0,
      skillArmorHits: 0,
    });
    return slot;
  };

  const breakBossPosture = (
    boss: BallBody,
    out: PveChapter1TickOut,
    bannerText = '星穹护壳溃散·破防!',
  ): void => {
    bossPosture = 0;
    bossBrokenRemain = 5.4;
    bossMode = 'broken';
    boss.pveBossBroken = true;
    boss.pveShieldIntact = false;
    boss.shieldMul = 2.25;
    boss.shieldRemain = bossBrokenRemain;
    boss.stunRemain = Math.max(boss.stunRemain, 2.4);
    boss.vx *= 0.25;
    boss.vy *= 0.25;
    out.floats.push({
      x: boss.x,
      y: boss.y - 1.55,
      text: bannerText,
      color: 0xffe066,
      scaleMul: 1.34,
    });
  };

  const setupAct1 = (roster: BallBody[]): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act1_ricochet_targets';
    towersDestroyed = 0;
    PVE_CH10_TOWER_SPOTS.forEach((spot, idx) => {
      spawnUnit(roster, {
        role: 'resonator',
        label: spot.label,
        x: spot.x,
        y: spot.y,
        hp: 140,
        radius: 1.24,
        slotIdx: idx,
        pinned: true,
        shielded: true,
        shieldMul: 0.45,
        color: 0xc084fc,
      });
    });
    spawnUnit(roster, {
      role: 'minion',
      label: '星穹游哨',
      x: 32.0,
      y: 17.5,
      hp: 34,
      color: 0x845ef7,
    });
    spawnUnit(roster, {
      role: 'minion',
      label: '星穹游哨',
      x: 32.0,
      y: 28.5,
      hp: 34,
      color: 0x845ef7,
    });
  };

  const startAct2 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act2_steer_lock';
    ridersDestroyed = 0;
    urgentTriggered = false;
    urgentActive = false;
    urgentCompleted = false;
    urgentFailed = false;
    stagId = -1;

    ASTRAL_RIDER_LOOPS.forEach((loop, idx) => {
      spawnUnit(roster, {
        role: 'outlawRider',
        label: idx === 0 ? '北轨星穹铁骑' : idx === 1 ? '中庭星穹铁骑' : '南轨星穹铁骑',
        x: loop[0].x,
        y: loop[0].y,
        hp: 145,
        radius: 1.06,
        slotIdx: idx,
        shielded: true,
        shieldMul: 0.48,
        color: 0x9775fa,
      });
    });
    out?.events.push({
      kind: 'phase',
      text: '第二幕开启：对【星轨铁骑】射出【2·锁舵镖】迫其直撞边墙/【3·弹力斜板】碎甲破防！',
      team: 'red',
    });
  };

  const triggerUrgentStag = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    urgentTriggered = true;
    urgentActive = true;
    urgentRemain = urgentTotal;
    const stag = spawnUnit(roster, {
      role: 'goldenStag',
      label: '星穹流光鹿',
      x: STAR_STAG_WAYPOINTS[0].x,
      y: STAR_STAG_WAYPOINTS[0].y,
      hp: 78,
      color: 0xe599f7,
    });
    stagId = stag ? stag.id : -1;
    out?.events.push({
      kind: 'phase',
      text: '⚡ 紧急军令：折角追猎【星穹流光鹿】夺取满额【星轨狂飙】能量并削弱终章首领！',
      team: 'red',
    });
  };

  const startAct3 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act3_astral_king';
    urgentActive = false;
    const boss = spawnUnit(roster, {
      role: 'boss',
      label: '星穹裁决者·阿斯特拉',
      x: 58.0,
      y: 23.0,
      hp: urgentCompleted ? 510 : 640,
      radius: 1.48,
      shielded: true,
      shieldMul: 0.72,
      color: 0x9c36b5,
    });
    bossId = boss ? boss.id : -1;
    bossMode = 'orbit';
    bossTimer = 1.9;
    bossPosture = bossMaxPosture;
    bossBrokenRemain = 0;
    bossCrashIcd = 0;
    if (roster[0]) {
      roster[0].ultEnergy = ULT_ENERGY_MAX;
    }
    out?.events.push({
      kind: 'phase',
      text: '终章决战：以【3·弹力斜板 / 2·锁舵镖】反震首领星冲破防，开启【4·星轨狂飙】台球式连弹斩首！',
      team: 'red',
    });
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (!cleared) {
      return 'F';
    }
    const deaths = PVE_CH10_MAX_LIVES - livesLeft;
    if (deaths === 0 && (urgentCompleted || elapsedSec <= 195)) {
      return 'S';
    }
    if (deaths <= 1 && elapsedSec <= 255) {
      return 'A';
    }
    return 'B';
  };

  return {
    reset(roster) {
      kills = 0;
      combo = 0;
      maxCombo = 0;
      comboDecayRemain = 0;
      livesLeft = PVE_CH10_MAX_LIVES;
      playerRespawnRemain = 0;
      cleared = false;
      bossId = -1;
      bossBrokenRemain = 0;
      bossCrashIcd = 0;
      urgentTriggered = false;
      urgentActive = false;
      urgentCompleted = false;
      urgentFailed = false;
      stagId = -1;
      const p = roster[0];
      if (p) {
        p.inPlay = true;
        p.hero = 'prism';
        p.label = '折星';
        p.maxHp = PVE_CH10_PLAYER_MAX_HP;
        p.hp = PVE_CH10_PLAYER_MAX_HP;
        p.x = 14.0;
        p.y = 23.0;
        p.vx = 0;
        p.vy = 0;
        p.ultEnergy = 55;
      }
      setupAct1(roster);
    },

    gateBarrierX: () => null,

    respawnRemainOf(playerId) {
      return playerId > 0 ? playerRespawnRemain : 0;
    },

    debugForceAct(roster, nextAct) {
      if (nextAct === 'act1_ricochet_targets') {
        setupAct1(roster);
      } else if (nextAct === 'act2_steer_lock') {
        startAct2(roster);
      } else if (nextAct === 'act3_astral_king') {
        startAct3(roster);
      }
    },

    tick(roster, dt, frameHits) {
      const out: PveChapter1TickOut = {
        extraHits: [],
        knockouts: [],
        floats: [],
        events: [],
        playerDied: false,
        finished: null,
        finishReason: '',
      };
      if (cleared || dt <= 0 || roster.length === 0) {
        return out;
      }

      const player = roster[0];
      if (comboDecayRemain > 0) {
        comboDecayRemain = Math.max(0, comboDecayRemain - dt);
        if (comboDecayRemain <= 0) {
          combo = 0;
        }
      }
      if (bossCrashIcd > 0) {
        bossCrashIcd = Math.max(0, bossCrashIcd - dt);
      }

      // 玩家阵亡与重返战场
      if (!player.inPlay || player.hp <= 0) {
        if (player.inPlay && player.hp <= 0) {
          player.inPlay = false;
          livesLeft = Math.max(0, livesLeft - 1);
          out.playerDied = true;
          if (livesLeft <= 0) {
            out.finished = 'lose';
            out.finishReason = '折星力竭退却，星穹折镜试炼未竟';
            return out;
          }
          playerRespawnRemain = 2.5;
        } else {
          playerRespawnRemain = Math.max(0, playerRespawnRemain - dt);
          if (playerRespawnRemain <= 0) {
            player.inPlay = true;
            player.hp = player.maxHp;
            player.x = 15.0;
            player.y = 23.0;
            player.vx = 0;
            player.vy = 0;
            player.invincibleRemain = 2.0;
          }
        }
      }

      // 紧急军令计时
      if (urgentActive) {
        urgentRemain = Math.max(0, urgentRemain - dt);
        if (urgentRemain <= 0) {
          urgentActive = false;
          urgentFailed = true;
          const stag = roster.find((u) => u.id === stagId && u.inPlay);
          if (stag) {
            clearSlot(stag);
          }
          out.events.push({ kind: 'phase', text: '✕ 星穹流光鹿已化光远遁', team: 'blue' });
        }
      }

      const activeShuttles = listPrismShuttles();
      const activeBoards = listPrismBoards();
      const playerUlt = getPrismUltState(player.id);

      // 折星技能/折射/蓄锋命中触发破盾、碎甲与削韧
      for (const h of frameHits) {
        if (h.sourceId !== player.id) {
          continue;
        }
        const vic = roster.find((u) => u.id === h.victimId && u.inPlay);
        if (!vic) {
          continue;
        }
        const meta = metas.get(vic.id);
        const bouncedHit = activeShuttles.some(
          (s) =>
            s.ownerId === player.id &&
            s.bounces >= 1 &&
            (s.hitIds.has(vic.id) ||
              Math.hypot(s.x - vic.x, s.y - vic.y) <= vic.radius + s.radius + 1.5),
        );
        const ultHit = playerUlt !== null && h.hitKind === 'skill';

        if (vic.pveRole === 'resonator' && meta) {
          if (vic.pveShieldIntact && (h.hitKind === 'skill' || (player.prismWallStacks ?? 0) > 0)) {
            vic.pveShieldIntact = false;
            const bonusRicochet = bouncedHit || ultHit || (player.prismWallStacks ?? 0) > 0;
            meta.shieldRegenRemain = bonusRicochet ? 8.5 : 6.5;
            vic.shieldMul = bonusRicochet ? 2.25 : 1.85;
            vic.shieldRemain = meta.shieldRegenRemain;
            if (bonusRicochet) {
              const frac = applySkillDamage(vic, player, 24, { allowOfflineSource: true });
              if (frac) {
                out.extraHits.push(frac);
              }
            }
            out.floats.push({
              x: vic.x,
              y: vic.y - 1.35,
              text: bonusRicochet ? '✦ 折角破盾!' : '星梭破盾!',
              color: bonusRicochet ? 0xffe066 : 0xe599f7,
              scaleMul: bonusRicochet ? 1.3 : 1.18,
            });
          } else if (bouncedHit && !vic.pveShieldIntact) {
            const extra = applySkillDamage(vic, player, 18, { allowOfflineSource: true });
            if (extra) {
              out.extraHits.push(extra);
            }
            out.floats.push({
              x: vic.x,
              y: vic.y - 1.25,
              text: '折光追击!',
              color: 0xe599f7,
            });
          }
        } else if (vic.pveRole === 'outlawRider' && meta && vic.pveShieldIntact) {
          if (h.hitKind === 'skill') {
            meta.skillArmorHits += 1;
            if (meta.skillArmorHits >= 2 || ultHit) {
              vic.pveShieldIntact = false;
              meta.shieldRegenRemain = 7.5;
              vic.shieldMul = 1.95;
              vic.shieldRemain = meta.shieldRegenRemain;
              out.floats.push({
                x: vic.x,
                y: vic.y - 1.3,
                text: '星锋裂甲!',
                color: 0xe599f7,
                scaleMul: 1.2,
              });
            }
          }
        } else if (vic.id === bossId && bossBrokenRemain <= 0) {
          const gain = bouncedHit
            ? 28
            : ultHit
              ? 24
              : h.hitKind === 'skill'
                ? Math.max(18, h.damage * 0.65)
                : 11;
          bossPosture = Math.max(0, bossPosture - gain);
          if (bouncedHit) {
            const extra = applySkillDamage(vic, player, 24, { allowOfflineSource: true });
            if (extra) {
              out.extraHits.push(extra);
            }
            out.floats.push({
              x: vic.x,
              y: vic.y - 1.35,
              text: '✦ 折星破韧!',
              color: 0xe599f7,
              scaleMul: 1.24,
            });
          }
          if (bossPosture <= 0) {
            breakBossPosture(vic, out);
          }
        }
      }

      // 敌军 AI、锁舵撞壁/撞板破甲与终章首领循环
      for (let i = 1; i < roster.length; i += 1) {
        const u = roster[i];
        if (!u.inPlay) {
          continue;
        }
        const meta = metas.get(u.id);
        if (!meta) {
          continue;
        }
        if (meta.crashIcd > 0) {
          meta.crashIcd = Math.max(0, meta.crashIcd - dt);
        }

        if (meta.role === 'resonator') {
          u.pinLocked = true;
          u.pinRemain = 9999;
          if (meta.shieldRegenRemain > 0) {
            meta.shieldRegenRemain = Math.max(0, meta.shieldRegenRemain - dt);
            if (meta.shieldRegenRemain <= 0) {
              u.pveShieldIntact = true;
              u.shieldMul = 0.45;
              u.shieldRemain = 9999;
            }
          }
        } else if (meta.role === 'outlawRider') {
          if (meta.shieldRegenRemain > 0) {
            meta.shieldRegenRemain = Math.max(0, meta.shieldRegenRemain - dt);
            if (meta.shieldRegenRemain <= 0) {
              u.pveShieldIntact = true;
              u.shieldMul = 0.48;
              u.shieldRemain = 9999;
              meta.skillArmorHits = 0;
            }
          }
          const isSteerLocked = (u.steerLockRemain ?? 0) > 0;
          const crashKind = meta.crashIcd <= 0 ? checkObstacleCrash(u, activeBoards) : null;
          if (crashKind && (isSteerLocked || crashKind === 'board')) {
            meta.crashIcd = 1.15;
            u.pveShieldIntact = false;
            meta.shieldRegenRemain = 8.0;
            u.shieldMul = 2.35;
            u.shieldRemain = 8.0;
            u.stunRemain = Math.max(u.stunRemain, 1.6);
            const crashDmg = applySkillDamage(u, player, 28, { allowOfflineSource: true });
            if (crashDmg) {
              out.extraHits.push(crashDmg);
            }
            out.floats.push({
              x: u.x,
              y: u.y - 1.4,
              text: crashKind === 'board' ? '✦ 斜板折震·破甲!' : '💥 锁舵碎壁·破甲!',
              color: 0xffe066,
              scaleMul: 1.32,
            });
          } else if (u.stunRemain <= 0 && u.pinRemain <= 0) {
            if (isSteerLocked) {
              // 锁舵期间绝不拐弯回巡航点：沿当前直线惯性高速猛冲，直撞边墙/柱/斜板！
              const cur = unitOf(u.vx, u.vy);
              const lockSpd = Math.max(cur.dist, 7.8);
              const hx = cur.dist > 0.2 ? cur.x : u.facingX;
              const hy = cur.dist > 0.2 ? cur.y : u.facingY;
              u.vx = hx * lockSpd;
              u.vy = hy * lockSpd;
              u.facingX = hx;
              u.facingY = hy;
            } else {
              const loop = ASTRAL_RIDER_LOOPS[meta.slotIdx % ASTRAL_RIDER_LOOPS.length];
              const wp = loop[meta.wpIdx % loop.length];
              const dir = unitOf(wp.x - u.x, wp.y - u.y);
              if (dir.dist < 1.8) {
                meta.wpIdx = (meta.wpIdx + 1) % loop.length;
              }
              u.vx += (dir.x * 6.5 - u.vx) * Math.min(1, dt * 4.2);
              u.vy += (dir.y * 6.5 - u.vy) * Math.min(1, dt * 4.2);
              u.facingX = dir.x;
              u.facingY = dir.y;
            }
          }
        } else if (meta.role === 'goldenStag') {
          if ((u.steerLockRemain ?? 0) <= 0 && u.stunRemain <= 0 && u.pinRemain <= 0) {
            const wp = STAR_STAG_WAYPOINTS[meta.wpIdx % STAR_STAG_WAYPOINTS.length];
            const dir = unitOf(wp.x - u.x, wp.y - u.y);
            if (dir.dist < 1.8) {
              meta.wpIdx = (meta.wpIdx + 1) % STAR_STAG_WAYPOINTS.length;
            }
            u.vx = dir.x * 6.8;
            u.vy = dir.y * 6.8;
            u.facingX = dir.x;
            u.facingY = dir.y;
          }
        } else if (meta.role === 'minion') {
          if (player.inPlay && u.stunRemain <= 0 && u.pinRemain <= 0 && (u.steerLockRemain ?? 0) <= 0) {
            const dir = unitOf(player.x - u.x, player.y - u.y);
            u.vx += (dir.x * 4.0 - u.vx) * Math.min(1, dt * 3.5);
            u.vy += (dir.y * 4.0 - u.vy) * Math.min(1, dt * 3.5);
            u.facingX = dir.x;
            u.facingY = dir.y;
          }
        } else if (meta.role === 'boss') {
          if (bossBrokenRemain > 0) {
            bossBrokenRemain = Math.max(0, bossBrokenRemain - dt);
            u.vx *= 0.85;
            u.vy *= 0.85;
            if (bossBrokenRemain <= 0) {
              u.pveBossBroken = false;
              u.pveShieldIntact = true;
              u.shieldMul = 0.72;
              u.shieldRemain = 9999;
              bossPosture = bossMaxPosture;
              bossMode = 'orbit';
              bossTimer = 1.8;
            }
          } else {
            const isBossLocked = (u.steerLockRemain ?? 0) > 0;
            const crashKind =
              bossCrashIcd <= 0 && (bossMode === 'astralCharge' || isBossLocked)
                ? checkObstacleCrash(u, activeBoards)
                : null;
            if (crashKind) {
              bossCrashIcd = 1.25;
              const counterDmg = applySkillDamage(u, player, 36, { allowOfflineSource: true });
              if (counterDmg) {
                out.extraHits.push(counterDmg);
              }
              bossPosture = Math.max(0, bossPosture - 55);
              if (bossPosture <= 0) {
                breakBossPosture(
                  u,
                  out,
                  crashKind === 'board' ? '✦ 星板反震·破防!' : '💥 撞壁碎甲·破防!',
                );
              } else {
                bossMode = 'orbit';
                bossTimer = 1.6;
                u.stunRemain = Math.max(u.stunRemain, 0.9);
                out.floats.push({
                  x: u.x,
                  y: u.y - 1.5,
                  text: crashKind === 'board' ? '✦ 星板反震 -55韧!' : '💥 锁舵撞壁 -55韧!',
                  color: 0xffe066,
                  scaleMul: 1.26,
                });
              }
            } else if (bossMode === 'orbit') {
              if (player.inPlay && !isBossLocked) {
                const dir = unitOf(player.x - u.x, player.y - u.y);
                const tx = dir.x * 0.7 - dir.y * 0.71;
                const ty = dir.y * 0.7 + dir.x * 0.71;
                u.vx += (tx * 5.6 - u.vx) * Math.min(1, dt * 3.6);
                u.vy += (ty * 5.6 - u.vy) * Math.min(1, dt * 3.6);
                u.facingX = dir.x;
                u.facingY = dir.y;
              }
              bossTimer -= dt;
              if (bossTimer <= 0 && player.inPlay) {
                const dir = unitOf(player.x - u.x, player.y - u.y);
                bossAimX = dir.x;
                bossAimY = dir.y;
                bossMode = 'astralWindup';
                bossTimer = 1.2;
                u.vx *= 0.3;
                u.vy *= 0.3;
              }
            } else if (bossMode === 'astralWindup') {
              u.vx *= 0.8;
              u.vy *= 0.8;
              bossTimer -= dt;
              if (bossTimer <= 0) {
                bossMode = 'astralCharge';
                bossTimer = 0.92;
                u.vx = bossAimX * 12.6;
                u.vy = bossAimY * 12.6;
                u.facingX = bossAimX;
                u.facingY = bossAimY;
              }
            } else if (bossMode === 'astralCharge') {
              bossTimer -= dt;
              if (bossTimer <= 0) {
                bossMode = 'orbit';
                bossTimer = 1.9;
              }
            }
          }
        }
      }

      // 结算击破与阶段推进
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

        if (role === 'resonator') {
          towersDestroyed += 1;
          healAndChargePlayer(player, 34, 30);
          out.events.push({
            kind: 'knockout',
            text: `击碎${uLabel}（${towersDestroyed}/${PVE_CH10_TOWER_TARGET}）`,
            team: 'red',
          });
          if (towersDestroyed >= PVE_CH10_TOWER_TARGET) {
            startAct2(roster, out);
            return out;
          }
        } else if (role === 'outlawRider') {
          ridersDestroyed += 1;
          healAndChargePlayer(player, 38, 34);
          out.events.push({
            kind: 'knockout',
            text: `击毁${uLabel}（${ridersDestroyed}/${PVE_CH10_RIDER_TARGET}）`,
            team: 'red',
          });
          if (ridersDestroyed === 1 && !urgentTriggered) {
            triggerUrgentStag(roster, out);
          }
          if (ridersDestroyed >= PVE_CH10_RIDER_TARGET) {
            startAct3(roster, out);
            return out;
          }
        } else if (role === 'goldenStag') {
          urgentActive = false;
          urgentCompleted = true;
          healAndChargePlayer(player, 50, 100);
          out.events.push({
            kind: 'score',
            text: '★ 紧急军令达成：捕获星穹流光鹿，【星轨狂飙】能量已满且首领削弱！',
            team: 'red',
          });
        } else if (role === 'boss') {
          cleared = true;
          out.finished = 'win';
          out.finishReason = '星穹裁决者已被星轨连弹击碎，十骑列传终章圆满告捷！';
          out.events.push({
            kind: 'score',
            text: '★ 终章大捷！折星平定星穹折镜，十大骑士全部集结！',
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

      for (let i = 1; i < roster.length; i += 1) {
        const u = roster[i];
        if (!u.inPlay) {
          continue;
        }
        if (u.pveRole === 'resonator') {
          markers.push({ id: `pr-${u.id}`, kind: 'resonator', label: u.label, x: u.x, y: u.y });
        } else if (u.pveRole === 'outlawRider') {
          markers.push({ id: `ar-${u.id}`, kind: 'outlawRider', label: u.label, x: u.x, y: u.y });
        } else if (u.pveRole === 'goldenStag') {
          markers.push({ id: `ss-${u.id}`, kind: 'goldenStag', label: u.label, x: u.x, y: u.y, urgent: true });
        }
      }

      let bossHud: PveBossHudState | null = null;
      if (act === 'act3_astral_king') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay);
        if (boss) {
          markers.push({ id: `boss-${boss.id}`, kind: 'boss', label: '星穹裁决者', x: boss.x, y: boss.y });
          if (bossMode === 'astralWindup') {
            telegraphs.push({
              kind: 'corridor',
              x0: boss.x,
              y0: boss.y,
              x1: boss.x + bossAimX * 19,
              y1: boss.y + bossAimY * 19,
              halfWidth: 1.55,
              progress: clamp(1 - bossTimer / 1.2, 0.08, 1),
            });
          }
          bossHud = {
            ballId: boss.id,
            name: '星穹裁决者 · 阿斯特拉',
            title: urgentCompleted ? '星核裂隙 · 折镜霸主（受挫）' : '星穹观象台主宰 · 折光星甲',
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: Math.round(boss.maxHp),
            posture: Math.max(0, Math.round(bossPosture)),
            maxPosture: bossMaxPosture,
            brokenRemain: bossBrokenRemain,
            stateTag:
              bossBrokenRemain > 0
                ? '星甲溃散 · ×2.25 破防'
                : bossMode === 'astralWindup'
                  ? '星轨突刺蓄力 · 斜板/锁舵反震!'
                  : '折光星甲 · 折角飞梭/斜板削韧',
          };
        }
      }

      const urgentHud: PveUrgentState | null = urgentTriggered
        ? {
            active: urgentActive,
            completed: urgentCompleted,
            failed: urgentFailed,
            title: '截获星穹流光鹿',
            remainSec: urgentRemain,
            totalSec: urgentTotal,
            hudActiveLabel: '⚡ 截获星穹流光鹿',
            hudDoneLabel: '★ 流光鹿已获 · 必杀满',
            hudFailLabel: '✕ 流光鹿遁走',
            resultLabel: '紧急军令·追获星穹流光鹿',
          }
        : null;

      let actIndex: 1 | 2 | 3 = 1;
      let actBadge = '一幕 · 折梭';
      let objectiveTitle = '折角击碎 3 座星棱光塔';
      let objectiveCountText = `${towersDestroyed} / ${PVE_CH10_TOWER_TARGET}`;
      let objectiveProgress = towersDestroyed;
      let objectiveTarget = PVE_CH10_TOWER_TARGET;
      let objectiveTone: 'flag' | 'siege' | 'boss' = 'flag';
      let hookTip = '对墙/柱/【3·斜板】折射【1·飞梭】破盾，【被动·弹壁】蓄锋';

      if (act === 'act2_steer_lock') {
        actIndex = 2;
        actBadge = '二幕 · 锁舵';
        objectiveTitle = '锁舵撞毁 3 骑星轨铁骑';
        objectiveCountText = `${ridersDestroyed} / ${PVE_CH10_RIDER_TARGET}`;
        objectiveProgress = ridersDestroyed;
        objectiveTarget = PVE_CH10_RIDER_TARGET;
        objectiveTone = 'siege';
        hookTip = '【2·锁舵】锁死敌骑撞墙/【3·斜板】碎甲破防';
      } else if (act === 'act3_astral_king') {
        actIndex = 3;
        actBadge = '三幕 · 星王';
        objectiveTitle = '击败【星穹裁决者】';
        objectiveCountText = cleared ? '已斩落' : '决战';
        objectiveProgress = cleared ? 1 : 0;
        objectiveTarget = 1;
        objectiveTone = 'boss';
        hookTip = '星冲立【3·斜板】或【2·锁舵】反震破防，开【4·星轨】';
      }

      return {
        chapterId: 'ch10_prism',
        chapterTitle: '第十章：星穹折镜',
        hero: 'prism',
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
        maxLives: PVE_CH10_MAX_LIVES,
        gateX: LARGE_MAP_WIDTH,
        gateIntact: false,
        gateLocks: emptyLocks,
        urgent: urgentHud,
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

registerPveModeModule('pveCh10', {
  timeLimitSec: PVE_CH10_TIME_LIMIT_SEC,
  createRoster: createPveChapter10Roster,
  createController: createPveChapter10Controller,
});
