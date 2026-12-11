import { LARGE_MAP_WIDTH } from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import { applyHpLoss } from './hpLoss';
import { getMirrorWall } from './mirrorWalls';
import { spawnMirrorBurst } from './mirrorSkillFx';
import type { PveChapter1Controller, PveChapter1TickOut } from './pveChapter1';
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
import { distToSegment } from './skillQuery';
import { TEAM_META } from './teamMeta';
import { ULT_ENERGY_MAX } from './ultEnergy';

export const PVE_CH7_POOL_SIZE = 28;
export const PVE_CH7_PLAYER_MAX_HP = 380;
export const PVE_CH7_MAX_LIVES = 3;
export const PVE_CH7_TIME_LIMIT_SEC = 300;

export const PVE_CH7_PRISM_TARGET = 3;
export const PVE_CH7_BARRIER_TARGET = 2;

export const PVE_CH7_PRISM_SPOTS = [
  { x: 31.5, y: 12.0, label: '北殿魔能棱晶塔' },
  { x: 47.5, y: 23.0, label: '中庭圣辉棱晶塔' },
  { x: 31.5, y: 34.0, label: '南殿魔能棱晶塔' },
] as const;

export const PVE_CH7_BARRIER_SPOTS = [
  { x: 54.0, y: 13.5, label: '北翼魔晶圣盾塔' },
  { x: 54.0, y: 32.5, label: '南翼魔晶圣盾塔' },
] as const;

const COURIER_WAYPOINTS = [
  { x: 24.0, y: 8.5 },
  { x: 64.0, y: 8.5 },
  { x: 64.0, y: 37.5 },
  { x: 24.0, y: 37.5 },
] as const;

type Ch7UnitMeta = {
  role: PveUnitRole;
  slotIdx: number;
  laserCd: number;
  laserWindup: number;
  aimX: number;
  aimY: number;
  shieldBrokenRemain: number;
  wpIdx: number;
};

type GolemMode = 'march' | 'beamWindup' | 'chargeDash' | 'broken';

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

export function createPveChapter7Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 15.0,
    y: 23.0,
    color: TEAM_META.red.main,
    label: '镜卫',
    facingX: 1,
    facingY: 0,
    hp: PVE_CH7_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 15.0,
    spawnY: 23.0,
    hero: 'mirror',
  });
  player.maxHp = PVE_CH7_PLAYER_MAX_HP;
  player.hp = PVE_CH7_PLAYER_MAX_HP;
  player.mirrorLedger = 28;
  balls.push(player);

  for (let i = 0; i < PVE_CH7_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `魔晶卫${i + 1}`,
      facingX: -1,
      facingY: 0,
      hp: 30,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 42,
      spawnY: 23,
      hero: 'mirror',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

export function createPveChapter7Controller(): PveChapter1Controller {
  const metas = new Map<number, Ch7UnitMeta>();
  const emptyLocks: readonly PveGateLock[] = [];

  let act: PveActId = 'act1_prism';
  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH7_MAX_LIVES;
  let playerRespawnRemain = 0;
  let cleared = false;

  let prismsDestroyed = 0;
  let barriersDestroyed = 0;

  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 26;
  let courierId = -1;

  let bossId = -1;
  let bossMode: GolemMode = 'march';
  let bossTimer = 2.2;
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
    player.mirrorLedger = Math.min(78, player.mirrorLedger + 18);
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
      laserCd: 1.8 + (opts.slotIdx ?? 0) * 0.65,
      laserWindup: 0,
      aimX: -1,
      aimY: 0,
      shieldBrokenRemain: 0,
      wpIdx: 1,
    });
    return slot;
  };

  const setupAct1 = (roster: BallBody[]): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act1_prism';
    prismsDestroyed = 0;
    PVE_CH7_PRISM_SPOTS.forEach((spot, idx) => {
      spawnUnit(roster, {
        role: 'resonator',
        label: spot.label,
        x: spot.x,
        y: spot.y,
        hp: 95,
        radius: 1.15,
        slotIdx: idx,
        pinned: true,
        color: 0x74c0fc,
      });
      spawnUnit(roster, {
        role: 'minion',
        label: '棱殿护卫',
        x: spot.x - 3.6,
        y: spot.y + (idx === 1 ? -2.4 : 2.2),
        hp: 34,
      });
    });
  };

  const startAct2 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act2_refract_gate';
    barriersDestroyed = 0;
    urgentTriggered = false;
    urgentActive = false;
    urgentCompleted = false;
    urgentFailed = false;
    courierId = -1;

    PVE_CH7_BARRIER_SPOTS.forEach((spot, idx) => {
      spawnUnit(roster, {
        role: 'shieldBallista',
        label: spot.label,
        x: spot.x,
        y: spot.y,
        hp: 135,
        radius: 1.22,
        slotIdx: idx,
        pinned: true,
        shielded: true,
        color: 0x4dabf7,
      });
      spawnUnit(roster, {
        role: 'raider',
        label: '魔晶突袭骑',
        x: spot.x - 6.5,
        y: spot.y,
        hp: 46,
      });
    });
    out?.events.push({
      kind: 'phase',
      text: '第二幕开启：架设【4·镜壁】弹反或折射【2·反照】轰碎 2 座魔晶圣盾塔！',
      team: 'red',
    });
  };

  const triggerUrgentCourier = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    urgentTriggered = true;
    urgentActive = true;
    urgentRemain = urgentTotal;
    const c = spawnUnit(roster, {
      role: 'shadowCourier',
      label: '秘银棱晶信使',
      x: COURIER_WAYPOINTS[0].x,
      y: COURIER_WAYPOINTS[0].y,
      hp: 72,
      color: 0xffd43b,
    });
    courierId = c ? c.id : -1;
    out?.events.push({
      kind: 'phase',
      text: '⚡ 紧急军令：26s 内以【反照/裂镜】截杀巡回的【秘银棱晶信使】！',
      team: 'red',
    });
  };

  const startAct3 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act3_golem';
    urgentActive = false;
    const boss = spawnUnit(roster, {
      role: 'boss',
      label: '圣堂审判魔像',
      x: 58.0,
      y: 23.0,
      hp: urgentCompleted ? 500 : 600,
      radius: 1.48,
      color: 0x3bc9db,
    });
    bossId = boss ? boss.id : -1;
    bossMode = 'march';
    bossTimer = 2.0;
    bossPosture = bossMaxPosture;
    bossBrokenRemain = 0;
    if (roster[0]) {
      roster[0].ultEnergy = ULT_ENERGY_MAX;
      roster[0].mirrorLedger = 60;
    }
    out?.events.push({
      kind: 'phase',
      text: '第三幕决战：以【1·折光 / 4·镜壁】拦住审判魔像冲锋并倾泻【5·圣镜棱光】审判破关！',
      team: 'red',
    });
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (!cleared) {
      return 'F';
    }
    const deaths = PVE_CH7_MAX_LIVES - livesLeft;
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
      livesLeft = PVE_CH7_MAX_LIVES;
      playerRespawnRemain = 0;
      cleared = false;
      bossId = -1;
      const p = roster[0];
      if (p) {
        p.inPlay = true;
        p.hero = 'mirror';
        p.maxHp = PVE_CH7_PLAYER_MAX_HP;
        p.hp = PVE_CH7_PLAYER_MAX_HP;
        p.x = 15.0;
        p.y = 23.0;
        p.vx = 0;
        p.vy = 0;
        p.mirrorLedger = 32;
        p.ultEnergy = 50;
      }
      setupAct1(roster);
    },

    gateBarrierX: () => null,

    respawnRemainOf(playerId) {
      return playerId > 0 ? playerRespawnRemain : 0;
    },

    debugForceAct(roster, nextAct) {
      if (nextAct === 'act1_prism') {
        setupAct1(roster);
      } else if (nextAct === 'act2_refract_gate') {
        startAct2(roster);
      } else if (nextAct === 'act3_golem') {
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
            out.finishReason = '镜卫力竭倒下，圣镜棱殿试炼未竟';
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
            player.mirrorLedger = Math.max(player.mirrorLedger, 36);
          }
        }
      }

      const ownWall = player.inPlay ? getMirrorWall(player.id) : null;

      // 紧急军令计时
      if (urgentActive) {
        urgentRemain = Math.max(0, urgentRemain - dt);
        if (urgentRemain <= 0) {
          urgentActive = false;
          urgentFailed = true;
          const c = roster.find((u) => u.id === courierId && u.inPlay);
          if (c) {
            clearSlot(c);
          }
          out.events.push({ kind: 'phase', text: '✕ 秘银棱晶信使已遁走', team: 'blue' });
        }
      }

      // 镜卫技能命中圣盾塔或 Boss 的破盾/削韧加成
      for (const h of frameHits) {
        if (h.sourceId !== player.id) {
          continue;
        }
        const vic = roster.find((u) => u.id === h.victimId && u.inPlay);
        if (!vic) {
          continue;
        }
        const meta = metas.get(vic.id);
        if (vic.pveRole === 'shieldBallista' && meta) {
          if (h.hitKind === 'skill' || ownWall !== null) {
            if (vic.pveShieldIntact) {
              vic.pveShieldIntact = false;
              meta.shieldBrokenRemain = 6.5;
              out.floats.push({
                x: vic.x,
                y: vic.y - 1.3,
                text: '棱光破盾!',
                color: 0x74c0fc,
                scaleMul: 1.25,
              });
            }
          }
        } else if (vic.id === bossId && bossBrokenRemain <= 0) {
          const postureDmg = h.hitKind === 'skill' ? Math.max(18, h.damage * 0.55) : 10;
          bossPosture = Math.max(0, bossPosture - postureDmg);
          if (bossPosture <= 0) {
            bossBrokenRemain = 5.2;
            bossMode = 'broken';
            vic.pveBossBroken = true;
            vic.stunRemain = Math.max(vic.stunRemain, 2.2);
            out.floats.push({
              x: vic.x,
              y: vic.y - 1.5,
              text: '圣镜审判·破防!',
              color: 0xffe066,
              scaleMul: 1.32,
            });
          }
        }
      }

      // 敌军 AI 与圣光射线机制
      for (let i = 1; i < roster.length; i += 1) {
        const u = roster[i];
        if (!u.inPlay) {
          continue;
        }
        const meta = metas.get(u.id);
        if (!meta) {
          continue;
        }

        if (meta.role === 'minion' || meta.role === 'raider') {
          if (player.inPlay && u.stunRemain <= 0 && u.pinRemain <= 0) {
            const dir = unitOf(player.x - u.x, player.y - u.y);
            const spd = meta.role === 'raider' ? 5.2 : 3.8;
            u.vx += (dir.x * spd - u.vx) * Math.min(1, dt * 3.5);
            u.vy += (dir.y * spd - u.vy) * Math.min(1, dt * 3.5);
            u.facingX = dir.x;
            u.facingY = dir.y;
          }
        } else if (meta.role === 'shadowCourier') {
          const wp = COURIER_WAYPOINTS[meta.wpIdx % COURIER_WAYPOINTS.length];
          const dir = unitOf(wp.x - u.x, wp.y - u.y);
          if (dir.dist < 1.8) {
            meta.wpIdx = (meta.wpIdx + 1) % COURIER_WAYPOINTS.length;
          }
          u.vx = dir.x * 5.8;
          u.vy = dir.y * 5.8;
          u.facingX = dir.x;
          u.facingY = dir.y;
        } else if (meta.role === 'resonator' || meta.role === 'shieldBallista') {
          u.pinLocked = true;
          u.pinRemain = 9999;
          if (meta.shieldBrokenRemain > 0) {
            meta.shieldBrokenRemain = Math.max(0, meta.shieldBrokenRemain - dt);
            if (meta.shieldBrokenRemain <= 0 && meta.role === 'shieldBallista') {
              u.pveShieldIntact = true;
            }
          }
          if (player.inPlay) {
            if (meta.laserWindup > 0) {
              meta.laserWindup -= dt;
              if (meta.laserWindup <= 0) {
                meta.laserCd = 3.2;
                const endX = u.x + meta.aimX * 22;
                const endY = u.y + meta.aimY * 22;
                // 若射线撞上玩家架设的【4·镜壁】，直接反射重创塔体并破盾！
                const wx = ownWall ? (ownWall.x0 + ownWall.x1) * 0.5 : -999;
                const wy = ownWall ? (ownWall.y0 + ownWall.y1) * 0.5 : -999;
                if (ownWall && distToSegment(wx, wy, u.x, u.y, endX, endY) <= 2.2) {
                  u.pveShieldIntact = false;
                  meta.shieldBrokenRemain = 7.0;
                  const refl = applyHpLoss(u, 52);
                  player.mirrorLedger = Math.min(78, player.mirrorLedger + 24);
                  spawnMirrorBurst({
                    kind: 'reflectBeam',
                    ownerId: player.id,
                    x0: wx,
                    y0: wy,
                    x1: u.x,
                    y1: u.y,
                    spent: 36,
                    cap: 78,
                    remain: 0.5,
                    life: 0.5,
                  });
                  if (refl > 0) {
                    out.extraHits.push({
                      victimId: u.id,
                      sourceId: player.id,
                      victimLabel: u.label,
                      sourceLabel: player.label,
                      damage: refl,
                      knockback: 0,
                      relSpeed: 0,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                  out.floats.push({
                    x: u.x,
                    y: u.y - 1.3,
                    text: '镜壁反弹 -52!',
                    color: 0xffe066,
                    scaleMul: 1.24,
                  });
                } else if (distToSegment(player.x, player.y, u.x, u.y, endX, endY) <= player.radius + 0.95) {
                  // 命中玩家：若开启【1·折光】，减半承伤并暴涨账本反震棱晶塔！
                  const refractOn = player.refractRemain > 0;
                  const dealt = applyHpLoss(player, refractOn ? 10 : 18);
                  player.mirrorLedger = Math.min(78, player.mirrorLedger + (refractOn ? 30 : 12));
                  if (dealt > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: u.id,
                      victimLabel: player.label,
                      sourceLabel: u.label,
                      damage: dealt,
                      knockback: 0,
                      relSpeed: 0,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                  if (refractOn) {
                    const counter = applyHpLoss(u, 36);
                    if (counter > 0) {
                      out.extraHits.push({
                        victimId: u.id,
                        sourceId: player.id,
                        victimLabel: u.label,
                        sourceLabel: player.label,
                        damage: counter,
                        knockback: 0,
                        relSpeed: 0,
                        threshold: 0,
                        hitKind: 'skill',
                      });
                    }
                    out.floats.push({
                      x: player.x,
                      y: player.y - 1.2,
                      text: '折光记账+反震!',
                      color: 0xa5d8ff,
                    });
                  }
                }
              }
            } else {
              meta.laserCd -= dt;
              if (meta.laserCd <= 0) {
                const dir = unitOf(player.x - u.x, player.y - u.y);
                meta.aimX = dir.x;
                meta.aimY = dir.y;
                meta.laserWindup = 1.15;
              }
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
              bossMode = 'march';
              bossTimer = 1.8;
            }
          } else if (bossMode === 'march') {
            if (player.inPlay) {
              const dir = unitOf(player.x - u.x, player.y - u.y);
              u.vx += (dir.x * 3.8 - u.vx) * Math.min(1, dt * 3.0);
              u.vy += (dir.y * 3.8 - u.vy) * Math.min(1, dt * 3.0);
              u.facingX = dir.x;
              u.facingY = dir.y;
            }
            bossTimer -= dt;
            if (bossTimer <= 0 && player.inPlay) {
              const dir = unitOf(player.x - u.x, player.y - u.y);
              bossAimX = dir.x;
              bossAimY = dir.y;
              bossMode = 'beamWindup';
              bossTimer = 1.25;
              u.vx = 0;
              u.vy = 0;
            }
          } else if (bossMode === 'beamWindup') {
            u.vx *= 0.8;
            u.vy *= 0.8;
            bossTimer -= dt;
            if (bossTimer <= 0) {
              bossMode = 'chargeDash';
              bossTimer = 0.85;
              u.vx = bossAimX * 11.8;
              u.vy = bossAimY * 11.8;
              u.facingX = bossAimX;
              u.facingY = bossAimY;
            }
          } else if (bossMode === 'chargeDash') {
            u.vx = bossAimX * 11.2;
            u.vy = bossAimY * 11.2;
            // 若魔像冲锋撞上玩家的【4·镜壁】，直接满破防眩晕！
            if (ownWall && distToSegment(u.x, u.y, ownWall.x0, ownWall.y0, ownWall.x1, ownWall.y1) <= u.radius + 0.65) {
              bossPosture = 0;
              bossBrokenRemain = 5.5;
              bossMode = 'broken';
              u.pveBossBroken = true;
              u.vx = -bossAimX * 5.0;
              u.vy = -bossAimY * 5.0;
              u.stunRemain = 2.4;
              const wallReflect = applyHpLoss(u, 64);
              player.mirrorLedger = Math.min(78, player.mirrorLedger + 32);
              if (wallReflect > 0) {
                out.extraHits.push({
                  victimId: u.id,
                  sourceId: player.id,
                  victimLabel: u.label,
                  sourceLabel: player.label,
                  damage: wallReflect,
                  knockback: 5,
                  relSpeed: 11,
                  threshold: 0,
                  hitKind: 'skill',
                });
              }
              out.floats.push({
                x: u.x,
                y: u.y - 1.5,
                text: '圣镜壁撞崩破防!',
                color: 0xffe066,
                scaleMul: 1.35,
              });
            } else {
              bossTimer -= dt;
              if (bossTimer <= 0) {
                bossMode = 'march';
                bossTimer = 2.1;
              }
            }
          }
        }
      }

      // 结算击破与幕次切换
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
          prismsDestroyed += 1;
          healAndChargePlayer(player, 30, 28);
          out.events.push({
            kind: 'knockout',
            text: `摧毁${uLabel}（${prismsDestroyed}/${PVE_CH7_PRISM_TARGET}）`,
            team: 'red',
          });
          if (prismsDestroyed >= PVE_CH7_PRISM_TARGET) {
            startAct2(roster, out);
            return out;
          }
        } else if (role === 'shieldBallista') {
          barriersDestroyed += 1;
          healAndChargePlayer(player, 40, 35);
          out.events.push({
            kind: 'knockout',
            text: `轰碎${uLabel}（${barriersDestroyed}/${PVE_CH7_BARRIER_TARGET}）`,
            team: 'red',
          });
          if (barriersDestroyed === 1 && !urgentTriggered) {
            triggerUrgentCourier(roster, out);
          }
          if (barriersDestroyed >= PVE_CH7_BARRIER_TARGET) {
            startAct3(roster, out);
            return out;
          }
        } else if (role === 'shadowCourier') {
          urgentActive = false;
          urgentCompleted = true;
          healAndChargePlayer(player, 45, 100);
          out.events.push({
            kind: 'score',
            text: '★ 紧急军令达成：截获秘银棱晶，必杀与账本已充盈！',
            team: 'red',
          });
        } else if (role === 'boss') {
          cleared = true;
          out.finished = 'win';
          out.finishReason = '圣堂审判魔像已被圣镜棱光净化，圣镜棱殿试炼完成！';
          out.events.push({
            kind: 'score',
            text: '★ 战役胜利！镜卫以圣镜棱光审判失控魔像！',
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
        const meta = metas.get(u.id);
        if (u.pveRole === 'resonator') {
          markers.push({ id: `pr-${u.id}`, kind: 'resonator', label: u.label, x: u.x, y: u.y });
        } else if (u.pveRole === 'shieldBallista') {
          markers.push({ id: `sb-${u.id}`, kind: 'shieldBallista', label: u.label, x: u.x, y: u.y });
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
        if (meta && meta.laserWindup > 0) {
          telegraphs.push({
            kind: 'corridor',
            x0: u.x,
            y0: u.y,
            x1: u.x + meta.aimX * 22,
            y1: u.y + meta.aimY * 22,
            halfWidth: 0.95,
            progress: clamp(1 - meta.laserWindup / 1.15, 0.08, 1),
          });
        }
      }

      let bossHud: PveBossHudState | null = null;
      if (act === 'act3_golem') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay);
        if (boss) {
          markers.push({ id: `boss-${boss.id}`, kind: 'boss', label: '圣堂审判魔像', x: boss.x, y: boss.y });
          if (bossMode === 'beamWindup') {
            telegraphs.push({
              kind: 'corridor',
              x0: boss.x,
              y0: boss.y,
              x1: boss.x + bossAimX * 18,
              y1: boss.y + bossAimY * 18,
              halfWidth: 1.55,
              progress: clamp(1 - bossTimer / 1.25, 0.08, 1),
            });
          }
          bossHud = {
            ballId: boss.id,
            name: '圣堂审判魔像 · 奥利哈刚',
            title: urgentCompleted ? '秘银破核 · 棱晶守卫（受挫）' : '失控圣堂巨像 · 棱光重铠',
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: Math.round(boss.maxHp),
            posture: Math.max(0, Math.round(bossPosture)),
            maxPosture: bossMaxPosture,
            brokenRemain: bossBrokenRemain,
            stateTag:
              bossBrokenRemain > 0
                ? '棱甲崩解 · 易伤破防'
                : bossMode === 'beamWindup'
                  ? '审判冲锋蓄力 · 速立镜壁!'
                  : '棱光重铠巡戈',
          };
        }
      }

      const urgentHud: PveUrgentState | null = urgentTriggered
        ? {
            active: urgentActive,
            completed: urgentCompleted,
            failed: urgentFailed,
            title: '截杀巡回的【秘银棱晶信使】',
            remainSec: urgentRemain,
            totalSec: urgentTotal,
            hudActiveLabel: '⚡ 紧急军令：截杀【秘银棱晶信使】夺取满账本能量',
            hudDoneLabel: '★ 紧急军令完成：秘银棱晶已夺取 · 必杀已满',
            hudFailLabel: '✕ 紧急军令超时：信使已遁走',
            resultLabel: '紧急军令（截获秘银棱晶信使）',
          }
        : null;

      let actIndex: 1 | 2 | 3 = 1;
      let actBadge = '第一幕 · 折光化刃';
      let objectiveTitle = '开启【1·折光】吸收射线记账并以【2·反照/3·裂镜】摧毁 3 座棱晶塔';
      let objectiveCountText = `${prismsDestroyed} / ${PVE_CH7_PRISM_TARGET}`;
      let objectiveProgress = prismsDestroyed;
      let objectiveTarget = PVE_CH7_PRISM_TARGET;
      let objectiveTone: 'flag' | 'siege' | 'boss' = 'flag';
      let hookTip =
        '迎着棱晶塔红线预警开启【1·折光】可减半承伤并直接反震塔体 + 暴涨账本，再用【2·反照】轰杀棱晶塔！';

      if (act === 'act2_refract_gate') {
        actIndex = 2;
        actBadge = '第二幕 · 镜壁折跃';
        objectiveTitle = '立【4·镜壁】反射激光或对镜壁轰出【2·反照】击碎 2 座魔晶圣盾塔';
        objectiveCountText = `${barriersDestroyed} / ${PVE_CH7_BARRIER_TARGET}`;
        objectiveProgress = barriersDestroyed;
        objectiveTarget = PVE_CH7_BARRIER_TARGET;
        objectiveTone = 'siege';
        hookTip =
          '在圣盾塔激光路径上架设【4·镜壁】可将激光原路弹回破盾重创，或对着己方镜壁发射【2·反照】触发广域折射！';
      } else if (act === 'act3_golem') {
        actIndex = 3;
        actBadge = '第三幕 · 圣镜棱光';
        objectiveTitle = '架设【4·镜壁】拦崩魔像冲锋并倾泻【5·圣镜棱光】击败【圣堂审判魔像】';
        objectiveCountText = cleared ? '已净化' : '决战中';
        objectiveProgress = cleared ? 1 : 0;
        objectiveTarget = 1;
        objectiveTone = 'boss';
        hookTip =
          '见审判魔像拉出冲锋预警时在身前立【4·镜壁】，魔像撞壁即刻满破防眩晕，趁机释放【5·圣镜棱光】与【2·反照】重创！';
      }

      return {
        chapterId: 'ch7_mirror',
        chapterTitle: '第七章：棱镜圣堂',
        hero: 'mirror',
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
        maxLives: PVE_CH7_MAX_LIVES,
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
