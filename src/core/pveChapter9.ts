import { LARGE_MAP_WIDTH } from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import { listGaleBoomerangs, listGaleCyclones, listGaleStormUlts } from './galeFields';
import { registerPveModeModule } from './modeModuleRegistry';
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
import { TEAM_META } from './teamMeta';
import { ULT_ENERGY_MAX } from './ultEnergy';

export const PVE_CH9_POOL_SIZE = 28;
export const PVE_CH9_PLAYER_MAX_HP = 370;
export const PVE_CH9_MAX_LIVES = 3;
export const PVE_CH9_TIME_LIMIT_SEC = 300;

export const PVE_CH9_RIDER_TARGET = 3;
export const PVE_CH9_TOWER_TARGET = 2;

const WIND_RIDER_LOOPS: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>> = [
  [
    { x: 24.0, y: 11.5 },
    { x: 64.0, y: 11.5 },
    { x: 64.0, y: 18.0 },
    { x: 24.0, y: 18.0 },
  ],
  [
    { x: 66.0, y: 23.0 },
    { x: 26.0, y: 23.0 },
  ],
  [
    { x: 24.0, y: 34.5 },
    { x: 64.0, y: 34.5 },
    { x: 64.0, y: 28.0 },
    { x: 24.0, y: 28.0 },
  ],
];

export const PVE_CH9_TOWER_SPOTS = [
  { x: 52.0, y: 12.5, gustRadius: 4.3, label: '北峡风暴风眼塔' },
  { x: 52.0, y: 33.5, gustRadius: 4.3, label: '南峡风暴风眼塔' },
] as const;

const STAG_WAYPOINTS = [
  { x: 34.0, y: 9.0 },
  { x: 68.0, y: 14.0 },
  { x: 68.0, y: 32.0 },
  { x: 34.0, y: 37.0 },
] as const;

type Ch9UnitMeta = {
  role: PveUnitRole;
  slotIdx: number;
  wpIdx: number;
  gustShieldRemain: number;
  pulseCd: number;
};

type StormBossMode = 'glide' | 'tempestWindup' | 'bladeCharge' | 'broken';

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

export function createPveChapter9Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 15.0,
    y: 23.0,
    color: TEAM_META.red.main,
    label: '疾岚',
    facingX: 1,
    facingY: 0,
    hp: PVE_CH9_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 15.0,
    spawnY: 23.0,
    hero: 'gale',
  });
  player.maxHp = PVE_CH9_PLAYER_MAX_HP;
  player.hp = PVE_CH9_PLAYER_MAX_HP;
  balls.push(player);

  for (let i = 0; i < PVE_CH9_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `苍岚骑${i + 1}`,
      facingX: -1,
      facingY: 0,
      hp: 32,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 42,
      spawnY: 23,
      hero: 'gale',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

export function createPveChapter9Controller(): PveChapter1Controller {
  const metas = new Map<number, Ch9UnitMeta>();
  const emptyLocks: readonly PveGateLock[] = [];

  let act: PveActId = 'act1_slipstream_hunt';
  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH9_MAX_LIVES;
  let playerRespawnRemain = 0;
  let cleared = false;

  let ridersIntercepted = 0;
  let towersDestroyed = 0;

  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 26;
  let stagId = -1;

  let bossId = -1;
  let bossMode: StormBossMode = 'glide';
  let bossTimer = 2.0;
  let bossPosture = 100;
  const bossMaxPosture = 100;
  let bossBrokenRemain = 0;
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
    slot.pinLocked = Boolean(opts.pinned);
    slot.pinRemain = opts.pinned ? 9999 : 0;
    slot.pveShieldIntact = Boolean(opts.shielded);
    slot.pveBossBroken = false;
    slot.pveHookPriority = opts.role === 'minion' ? 0 : 2;
    metas.set(slot.id, {
      role: opts.role,
      slotIdx: opts.slotIdx ?? 0,
      wpIdx: 1,
      gustShieldRemain: 0,
      pulseCd: 2.4 + (opts.slotIdx ?? 0) * 0.5,
    });
    return slot;
  };

  const setupAct1 = (roster: BallBody[]): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act1_slipstream_hunt';
    ridersIntercepted = 0;
    WIND_RIDER_LOOPS.forEach((loop, idx) => {
      spawnUnit(roster, {
        role: 'outlawRider',
        label: idx === 0 ? '北峡疾风传令骑' : idx === 1 ? '中峡疾风传令骑' : '南峡疾风传令骑',
        x: loop[0].x,
        y: loop[0].y,
        hp: 84,
        slotIdx: idx,
        color: 0x38d9a9,
      });
    });
    spawnUnit(roster, {
      role: 'minion',
      label: '苍岚游哨',
      x: 36.0,
      y: 18.0,
      hp: 32,
    });
    spawnUnit(roster, {
      role: 'minion',
      label: '苍岚游哨',
      x: 36.0,
      y: 28.0,
      hp: 32,
    });
  };

  const startAct2 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act2_cyclone_towers';
    towersDestroyed = 0;
    urgentTriggered = false;
    urgentActive = false;
    urgentCompleted = false;
    urgentFailed = false;
    stagId = -1;

    PVE_CH9_TOWER_SPOTS.forEach((spot, idx) => {
      spawnUnit(roster, {
        role: 'watchBeacon',
        label: spot.label,
        x: spot.x,
        y: spot.y,
        hp: 130,
        radius: 1.2,
        slotIdx: idx,
        pinned: true,
        shielded: true,
        color: 0x20c997,
      });
      spawnUnit(roster, {
        role: 'raider',
        label: '风暴护塔骑',
        x: spot.x - 5.5,
        y: spot.y,
        hp: 44,
      });
    });
    out?.events.push({
      kind: 'phase',
      text: '第二幕开启：以【1·旋镰 / 3·燕返 / 被动·卷刃龙卷】远程撕裂逆风护罩，拔除 2 座风暴风眼塔！',
      team: 'red',
    });
  };

  const triggerUrgentStag = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    urgentTriggered = true;
    urgentActive = true;
    urgentRemain = urgentTotal;
    const stag = spawnUnit(roster, {
      role: 'goldenStag',
      label: '苍岚金羽灵鹿',
      x: STAG_WAYPOINTS[0].x,
      y: STAG_WAYPOINTS[0].y,
      hp: 76,
      color: 0xffd43b,
    });
    stagId = stag ? stag.id : -1;
    out?.events.push({
      kind: 'phase',
      text: '⚡ 紧急军令：铺【2·风轨】追猎【苍岚金羽灵鹿】夺取满额飓风必杀！',
      team: 'red',
    });
  };

  const startAct3 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act3_stormlord';
    urgentActive = false;
    const boss = spawnUnit(roster, {
      role: 'boss',
      label: '苍岚飓风领主',
      x: 58.0,
      y: 23.0,
      hp: urgentCompleted ? 500 : 620,
      radius: 1.46,
      color: 0x12b886,
    });
    bossId = boss ? boss.id : -1;
    bossMode = 'glide';
    bossTimer = 1.9;
    bossPosture = bossMaxPosture;
    bossBrokenRemain = 0;
    if (roster[0]) {
      roster[0].ultEnergy = ULT_ENERGY_MAX;
    }
    out?.events.push({
      kind: 'phase',
      text: '终章决战：开启【4·飓风眼】三柄环身风镰与【1·旋镰】双斩击败【苍岚飓风领主】！',
      team: 'red',
    });
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (!cleared) {
      return 'F';
    }
    const deaths = PVE_CH9_MAX_LIVES - livesLeft;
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
      livesLeft = PVE_CH9_MAX_LIVES;
      playerRespawnRemain = 0;
      cleared = false;
      bossId = -1;
      const p = roster[0];
      if (p) {
        p.inPlay = true;
        p.hero = 'gale';
        p.maxHp = PVE_CH9_PLAYER_MAX_HP;
        p.hp = PVE_CH9_PLAYER_MAX_HP;
        p.x = 15.0;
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
      if (nextAct === 'act1_slipstream_hunt') {
        setupAct1(roster);
      } else if (nextAct === 'act2_cyclone_towers') {
        startAct2(roster);
      } else if (nextAct === 'act3_stormlord') {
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

      // 玩家阵亡与重返战场
      if (!player.inPlay || player.hp <= 0) {
        if (player.inPlay && player.hp <= 0) {
          player.inPlay = false;
          livesLeft = Math.max(0, livesLeft - 1);
          out.playerDied = true;
          if (livesLeft <= 0) {
            out.finished = 'lose';
            out.finishReason = '疾岚力竭退却，苍岚风峡试炼未竟';
            return out;
          }
          playerRespawnRemain = 2.5;
        } else {
          playerRespawnRemain = Math.max(0, playerRespawnRemain - dt);
          if (playerRespawnRemain <= 0) {
            player.inPlay = true;
            player.hp = player.maxHp;
            player.x = 16.0;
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
          out.events.push({ kind: 'phase', text: '✕ 苍岚金羽灵鹿已乘风远遁', team: 'blue' });
        }
      }

      const activeBoomerangs = listGaleBoomerangs();
      const activeCyclones = listGaleCyclones();
      const activeStorms = listGaleStormUlts();

      // 疾岚技能命中风眼塔破罩 & Boss 削风罡韧性
      for (const h of frameHits) {
        if (h.sourceId !== player.id) {
          continue;
        }
        const vic = roster.find((u) => u.id === h.victimId && u.inPlay);
        if (!vic) {
          continue;
        }
        const meta = metas.get(vic.id);
        if (vic.pveRole === 'watchBeacon' && meta && h.hitKind === 'skill') {
          if (vic.pveShieldIntact) {
            vic.pveShieldIntact = false;
            meta.gustShieldRemain = 7.0;
            out.floats.push({
              x: vic.x,
              y: vic.y - 1.3,
              text: '风刃破罩!',
              color: 0x63e6be,
              scaleMul: 1.24,
            });
          }
        } else if (vic.id === bossId && bossBrokenRemain <= 0) {
          const gain = h.hitKind === 'skill' ? Math.max(18, h.damage * 0.65) : 11;
          bossPosture = Math.max(0, bossPosture - gain);
          if (bossPosture <= 0) {
            bossBrokenRemain = 5.2;
            bossMode = 'broken';
            vic.pveBossBroken = true;
            vic.stunRemain = Math.max(vic.stunRemain, 2.2);
            out.floats.push({
              x: vic.x,
              y: vic.y - 1.5,
              text: '风罡溃散·破防!',
              color: 0xffe066,
              scaleMul: 1.32,
            });
          }
        }
      }

      // 旋镰/风眼/飓风眼靠近风眼塔自动撕裂逆风护罩
      if (act === 'act2_cyclone_towers') {
        for (let i = 1; i < roster.length; i += 1) {
          const u = roster[i];
          if (!u.inPlay || u.pveRole !== 'watchBeacon' || !u.pveShieldIntact) {
            continue;
          }
          const hitByField =
            activeBoomerangs.some((b) => Math.hypot(b.x - u.x, b.y - u.y) <= 2.4) ||
            activeCyclones.some((c) => Math.hypot(c.x - u.x, c.y - u.y) <= c.radius + 1.4) ||
            activeStorms.some((s) => Math.hypot(s.x - u.x, s.y - u.y) <= 4.6);
          if (hitByField) {
            u.pveShieldIntact = false;
            const meta = metas.get(u.id);
            if (meta) {
              meta.gustShieldRemain = 7.0;
            }
            out.floats.push({
              x: u.x,
              y: u.y - 1.3,
              text: '狂岚撕裂护罩!',
              color: 0x63e6be,
            });
          }
        }
      }

      // 敌军 AI 与风眼塔逆风斥力场
      for (let i = 1; i < roster.length; i += 1) {
        const u = roster[i];
        if (!u.inPlay) {
          continue;
        }
        const meta = metas.get(u.id);
        if (!meta) {
          continue;
        }

        if (meta.role === 'outlawRider') {
          if (u.stunRemain <= 0 && u.pinRemain <= 0) {
            const loop = WIND_RIDER_LOOPS[meta.slotIdx % WIND_RIDER_LOOPS.length];
            const wp = loop[meta.wpIdx % loop.length];
            const dir = unitOf(wp.x - u.x, wp.y - u.y);
            if (dir.dist < 1.8) {
              meta.wpIdx = (meta.wpIdx + 1) % loop.length;
            }
            u.vx += (dir.x * 6.4 - u.vx) * Math.min(1, dt * 4.2);
            u.vy += (dir.y * 6.4 - u.vy) * Math.min(1, dt * 4.2);
            u.facingX = dir.x;
            u.facingY = dir.y;
          }
        } else if (meta.role === 'goldenStag') {
          const wp = STAG_WAYPOINTS[meta.wpIdx % STAG_WAYPOINTS.length];
          const dir = unitOf(wp.x - u.x, wp.y - u.y);
          if (dir.dist < 1.8) {
            meta.wpIdx = (meta.wpIdx + 1) % STAG_WAYPOINTS.length;
          }
          u.vx = dir.x * 6.6;
          u.vy = dir.y * 6.6;
          u.facingX = dir.x;
          u.facingY = dir.y;
        } else if (meta.role === 'minion' || meta.role === 'raider') {
          if (player.inPlay && u.stunRemain <= 0 && u.pinRemain <= 0) {
            const dir = unitOf(player.x - u.x, player.y - u.y);
            const spd = meta.role === 'raider' ? 5.2 : 3.9;
            u.vx += (dir.x * spd - u.vx) * Math.min(1, dt * 3.5);
            u.vy += (dir.y * spd - u.vy) * Math.min(1, dt * 3.5);
            u.facingX = dir.x;
            u.facingY = dir.y;
          }
        } else if (meta.role === 'watchBeacon') {
          u.pinLocked = true;
          u.pinRemain = 9999;
          if (meta.gustShieldRemain > 0) {
            meta.gustShieldRemain = Math.max(0, meta.gustShieldRemain - dt);
            if (meta.gustShieldRemain <= 0) {
              u.pveShieldIntact = true;
            }
          }
          // 逆风护罩完好时轻推近身玩家（鼓励先用旋镰/燕返/风眼破罩）
          if (u.pveShieldIntact && player.inPlay) {
            const away = unitOf(player.x - u.x, player.y - u.y);
            if (away.dist > 0.2 && away.dist <= 4.3) {
              player.vx += away.x * 9.5 * dt;
              player.vy += away.y * 9.5 * dt;
            }
          }
        } else if (meta.role === 'boss') {
          if (bossBrokenRemain > 0) {
            bossBrokenRemain = Math.max(0, bossBrokenRemain - dt);
            u.vx *= 0.85;
            u.vy *= 0.85;
            if (bossBrokenRemain <= 0) {
              u.pveBossBroken = false;
              bossPosture = bossMaxPosture;
              bossMode = 'glide';
              bossTimer = 1.8;
            }
          } else if (bossMode === 'glide') {
            if (player.inPlay) {
              const dir = unitOf(player.x - u.x, player.y - u.y);
              // 飓风领主环绕游走切击
              const tx = dir.x * 0.72 - dir.y * 0.68;
              const ty = dir.y * 0.72 + dir.x * 0.68;
              u.vx += (tx * 5.8 - u.vx) * Math.min(1, dt * 3.6);
              u.vy += (ty * 5.8 - u.vy) * Math.min(1, dt * 3.6);
              u.facingX = dir.x;
              u.facingY = dir.y;
            }
            bossTimer -= dt;
            if (bossTimer <= 0 && player.inPlay) {
              const dir = unitOf(player.x - u.x, player.y - u.y);
              bossAimX = dir.x;
              bossAimY = dir.y;
              bossMode = 'tempestWindup';
              bossTimer = 1.15;
              u.vx *= 0.3;
              u.vy *= 0.3;
            }
          } else if (bossMode === 'tempestWindup') {
            u.vx *= 0.8;
            u.vy *= 0.8;
            bossTimer -= dt;
            if (bossTimer <= 0) {
              bossMode = 'bladeCharge';
              bossTimer = 0.85;
              u.vx = bossAimX * 12.2;
              u.vy = bossAimY * 12.2;
              u.facingX = bossAimX;
              u.facingY = bossAimY;
            }
          } else if (bossMode === 'bladeCharge') {
            bossTimer -= dt;
            if (bossTimer <= 0) {
              bossMode = 'glide';
              bossTimer = 1.9;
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

        if (role === 'outlawRider') {
          ridersIntercepted += 1;
          healAndChargePlayer(player, 30, 28);
          out.events.push({
            kind: 'knockout',
            text: `截杀${uLabel}（${ridersIntercepted}/${PVE_CH9_RIDER_TARGET}）`,
            team: 'red',
          });
          if (ridersIntercepted >= PVE_CH9_RIDER_TARGET) {
            startAct2(roster, out);
            return out;
          }
        } else if (role === 'watchBeacon') {
          towersDestroyed += 1;
          healAndChargePlayer(player, 40, 36);
          out.events.push({
            kind: 'knockout',
            text: `拔除${uLabel}（${towersDestroyed}/${PVE_CH9_TOWER_TARGET}）`,
            team: 'red',
          });
          if (towersDestroyed === 1 && !urgentTriggered) {
            triggerUrgentStag(roster, out);
          }
          if (towersDestroyed >= PVE_CH9_TOWER_TARGET) {
            startAct3(roster, out);
            return out;
          }
        } else if (role === 'goldenStag') {
          urgentActive = false;
          urgentCompleted = true;
          healAndChargePlayer(player, 48, 100);
          out.events.push({
            kind: 'score',
            text: '★ 紧急军令达成：追获金羽灵鹿，【飓风眼】能量已满！',
            team: 'red',
          });
        } else if (role === 'boss') {
          cleared = true;
          out.finished = 'win';
          out.finishReason = '苍岚飓风领主已被暴风骑阵斩落，第九章苍岚风峡圆满告捷！';
          out.events.push({
            kind: 'score',
            text: '★ 破关大捷！疾岚平定苍岚风峡，已开启第十章「星穹折镜」！',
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
        if (u.pveRole === 'outlawRider') {
          markers.push({ id: `wr-${u.id}`, kind: 'outlawRider', label: u.label, x: u.x, y: u.y });
        } else if (u.pveRole === 'watchBeacon') {
          markers.push({ id: `wb-${u.id}`, kind: 'watchBeacon', label: u.label, x: u.x, y: u.y });
        } else if (u.pveRole === 'goldenStag') {
          markers.push({ id: `gs-${u.id}`, kind: 'goldenStag', label: u.label, x: u.x, y: u.y, urgent: true });
        }
      }

      let bossHud: PveBossHudState | null = null;
      if (act === 'act3_stormlord') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay);
        if (boss) {
          markers.push({ id: `boss-${boss.id}`, kind: 'boss', label: '苍岚飓风领主', x: boss.x, y: boss.y });
          if (bossMode === 'tempestWindup') {
            telegraphs.push({
              kind: 'corridor',
              x0: boss.x,
              y0: boss.y,
              x1: boss.x + bossAimX * 18,
              y1: boss.y + bossAimY * 18,
              halfWidth: 1.5,
              progress: clamp(1 - bossTimer / 1.15, 0.08, 1),
            });
          }
          bossHud = {
            ballId: boss.id,
            name: '苍岚飓风领主 · 塞菲尔',
            title: urgentCompleted ? '风羽折翼 · 苍岚霸主（受挫）' : '苍岚风峡之王 · 飓风剑罡',
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: Math.round(boss.maxHp),
            posture: Math.max(0, Math.round(bossPosture)),
            maxPosture: bossMaxPosture,
            brokenRemain: bossBrokenRemain,
            stateTag:
              bossBrokenRemain > 0
                ? '风罡溃散 · 易伤破防'
                : bossMode === 'tempestWindup'
                  ? '疾风突刺蓄力 · 燕返闪避!'
                  : '飓风护体 · 旋镰/飓风眼削韧',
          };
        }
      }

      const urgentHud: PveUrgentState | null = urgentTriggered
        ? {
            active: urgentActive,
            completed: urgentCompleted,
            failed: urgentFailed,
            title: '截获金羽灵鹿',
            remainSec: urgentRemain,
            totalSec: urgentTotal,
            hudActiveLabel: '⚡ 截获金羽灵鹿',
            hudDoneLabel: '★ 灵鹿已获 · 必杀满',
            hudFailLabel: '✕ 灵鹿遁走',
            resultLabel: '紧急军令·追获金羽灵鹿',
          }
        : null;

      let actIndex: 1 | 2 | 3 = 1;
      let actBadge = '一幕 · 掠峡';
      let objectiveTitle = '风轨截杀 3 骑传令骑';
      let objectiveCountText = `${ridersIntercepted} / ${PVE_CH9_RIDER_TARGET}`;
      let objectiveProgress = ridersIntercepted;
      let objectiveTarget = PVE_CH9_RIDER_TARGET;
      let objectiveTone: 'flag' | 'siege' | 'boss' = 'flag';
      let hookTip = '铺【2·风轨】飙速追击，【1·旋镰】拉拽接刃';

      if (act === 'act2_cyclone_towers') {
        actIndex = 2;
        actBadge = '二幕 · 风塔';
        objectiveTitle = '破盾拔除 2 座风眼塔';
        objectiveCountText = `${towersDestroyed} / ${PVE_CH9_TOWER_TARGET}`;
        objectiveProgress = towersDestroyed;
        objectiveTarget = PVE_CH9_TOWER_TARGET;
        objectiveTone = 'siege';
        hookTip = '圈外【3·燕返/1·旋镰/被动·卷刃】破罩，贴身碎核';
      } else if (act === 'act3_stormlord') {
        actIndex = 3;
        actBadge = '三幕 · 领主';
        objectiveTitle = '击败【苍岚飓风领主】';
        objectiveCountText = cleared ? '已斩落' : '决战';
        objectiveProgress = cleared ? 1 : 0;
        objectiveTarget = 1;
        objectiveTone = 'boss';
        hookTip = '开【4·飓风眼】贴身绞杀，【3·燕返】躲突刺';
      }

      return {
        chapterId: 'ch9_gale',
        chapterTitle: '第九章：苍岚风峡',
        hero: 'gale',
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
        maxLives: PVE_CH9_MAX_LIVES,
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

registerPveModeModule('pveCh9', {
  timeLimitSec: PVE_CH9_TIME_LIMIT_SEC,
  createRoster: createPveChapter9Roster,
  createController: createPveChapter9Controller,
});
