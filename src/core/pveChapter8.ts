import { LARGE_MAP_HEIGHT, LARGE_MAP_POSTS, LARGE_MAP_POST_RADIUS, LARGE_MAP_WIDTH } from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import { applyHpLoss } from './hpLoss';
import { registerPveModeModule } from './modeModuleRegistry';
import type { PveChapter1Controller, PveChapter1TickOut } from './pveChapterTypes';
import type {
  PveActId,
  PveBossHudState,
  PveBunkerPad,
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

export const PVE_CH8_POOL_SIZE = 28;
export const PVE_CH8_PLAYER_MAX_HP = 420;
export const PVE_CH8_MAX_LIVES = 3;
export const PVE_CH8_TIME_LIMIT_SEC = 300;

export const PVE_CH8_BASTION_TARGET = 3;
export const PVE_CH8_CATAPULT_TARGET = 2;

export const PVE_CH8_BASTION_SPOTS = [
  { x: 31.0, y: 12.0, label: '北营玄铁拒马垒' },
  { x: 46.5, y: 23.0, label: '中关玄铁拒马垒' },
  { x: 31.0, y: 34.0, label: '南营玄铁拒马垒' },
] as const;

export const PVE_CH8_CATAPULT_SPOTS = [
  { x: 54.0, y: 12.5, trenchRadius: 4.2, label: '北壕重型投石巨台' },
  { x: 54.0, y: 33.5, trenchRadius: 4.2, label: '南壕重型投石巨台' },
] as const;

type Ch8UnitMeta = {
  role: PveUnitRole;
  slotIdx: number;
  bombCd: number;
  bombWindup: number;
  targetX: number;
  targetY: number;
  armorBroken: boolean;
};

type WarlordMode = 'stalk' | 'slamWindup' | 'bullCharge' | 'broken';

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

export function createPveChapter8Roster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 15.0,
    y: 23.0,
    color: TEAM_META.red.main,
    label: '撼地',
    facingX: 1,
    facingY: 0,
    hp: PVE_CH8_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 15.0,
    spawnY: 23.0,
    hero: 'quake',
  });
  player.maxHp = PVE_CH8_PLAYER_MAX_HP;
  player.hp = PVE_CH8_PLAYER_MAX_HP;
  balls.push(player);

  for (let i = 0; i < PVE_CH8_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `黑曜兵${i + 1}`,
      facingX: -1,
      facingY: 0,
      hp: 34,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 42,
      spawnY: 23,
      hero: 'quake',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

export function createPveChapter8Controller(): PveChapter1Controller {
  const metas = new Map<number, Ch8UnitMeta>();
  const emptyLocks: readonly PveGateLock[] = [];

  let act: PveActId = 'act1_fissure_line';
  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboDecayRemain = 0;

  let livesLeft = PVE_CH8_MAX_LIVES;
  let playerRespawnRemain = 0;
  let cleared = false;

  let bastionsDestroyed = 0;
  let catapultsDestroyed = 0;
  let prevPlayerAirborne = false;

  let urgentTriggered = false;
  let urgentActive = false;
  let urgentCompleted = false;
  let urgentFailed = false;
  let urgentRemain = 0;
  const urgentTotal = 26;
  let ramId = -1;

  let bossId = -1;
  let bossMode: WarlordMode = 'stalk';
  let bossTimer = 2.0;
  let bossPosture = 100;
  const bossMaxPosture = 100;
  let bossBrokenRemain = 0;
  let wallSlamIcd = 0;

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
      bombCd: 2.2 + (opts.slotIdx ?? 0) * 0.6,
      bombWindup: 0,
      targetX: 20,
      targetY: 23,
      armorBroken: !opts.shielded,
    });
    return slot;
  };

  const setupAct1 = (roster: BallBody[]): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act1_fissure_line';
    bastionsDestroyed = 0;
    PVE_CH8_BASTION_SPOTS.forEach((spot, idx) => {
      spawnUnit(roster, {
        role: 'bastion',
        label: spot.label,
        x: spot.x,
        y: spot.y,
        hp: 105,
        radius: 1.2,
        slotIdx: idx,
        pinned: true,
        color: 0xe67700,
      });
      spawnUnit(roster, {
        role: 'shield',
        label: '黑曜重盾卫',
        x: spot.x - 3.4,
        y: spot.y,
        hp: 42,
        shielded: true,
      });
    });
  };

  const startAct2 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act2_trench_leap';
    catapultsDestroyed = 0;
    urgentTriggered = false;
    urgentActive = false;
    urgentCompleted = false;
    urgentFailed = false;
    ramId = -1;

    PVE_CH8_CATAPULT_SPOTS.forEach((spot, idx) => {
      spawnUnit(roster, {
        role: 'cliffCannon',
        label: spot.label,
        x: spot.x,
        y: spot.y,
        hp: 135,
        radius: 1.25,
        slotIdx: idx,
        pinned: true,
        shielded: true,
        color: 0xd9480f,
      });
      spawnUnit(roster, {
        role: 'minion',
        label: '壕沟铁枪兵',
        x: spot.x - 4.8,
        y: spot.y + (idx === 0 ? 2.4 : -2.4),
        hp: 36,
      });
    });
    out?.events.push({
      kind: 'phase',
      text: '第二幕开启：施展【3·踏岳】飞越陷马深壕落地重踏破盾并触发【被动·怒铠】贯甲轰碎 2 座投石巨台！',
      team: 'red',
    });
  };

  const triggerUrgentRam = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    urgentTriggered = true;
    urgentActive = true;
    urgentRemain = urgentTotal;
    const ram = spawnUnit(roster, {
      role: 'siegeRam',
      label: '黑曜重甲冲车',
      x: 72.0,
      y: 23.0,
      hp: 92,
      radius: 1.18,
      color: 0xff922b,
    });
    ramId = ram ? ram.id : -1;
    out?.events.push({
      kind: 'phase',
      text: '⚡ 紧急军令：在黑曜重甲冲车突抵西关前以【横扫/战吼】将其轰碎！',
      team: 'red',
    });
  };

  const startAct3 = (roster: BallBody[], out?: PveChapter1TickOut): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
    act = 'act3_warlord';
    urgentActive = false;
    const boss = spawnUnit(roster, {
      role: 'boss',
      label: '黑曜熔岩督军',
      x: 62.0,
      y: 23.0,
      hp: urgentCompleted ? 520 : 640,
      radius: 1.5,
      color: 0xf76707,
    });
    bossId = boss ? boss.id : -1;
    bossMode = 'stalk';
    bossTimer = 2.0;
    bossPosture = bossMaxPosture;
    bossBrokenRemain = 0;
    wallSlamIcd = 0;
    if (roster[0]) {
      roster[0].ultEnergy = ULT_ENERGY_MAX;
    }
    out?.events.push({
      kind: 'phase',
      text: '第三幕决战：发动【4·陨星狂飙】或【1·横扫】将熔岩督军轰撞上城垣石柱触发碎壁破防！',
      team: 'red',
    });
  };

  const computeGrade = (elapsedSec: number): PveGrade => {
    if (!cleared) {
      return 'F';
    }
    const deaths = PVE_CH8_MAX_LIVES - livesLeft;
    if (deaths === 0 && (urgentCompleted || elapsedSec <= 195)) {
      return 'S';
    }
    if (deaths <= 1 && elapsedSec <= 255) {
      return 'A';
    }
    return 'B';
  };

  const isBossAgainstWallOrPillar = (boss: BallBody): boolean => {
    if (
      boss.x <= boss.radius + 0.9 ||
      boss.x >= LARGE_MAP_WIDTH - boss.radius - 0.9 ||
      boss.y <= boss.radius + 0.9 ||
      boss.y >= LARGE_MAP_HEIGHT - boss.radius - 0.9
    ) {
      return true;
    }
    for (const post of LARGE_MAP_POSTS) {
      if (Math.hypot(boss.x - post.x, boss.y - post.y) <= boss.radius + LARGE_MAP_POST_RADIUS + 0.65) {
        return true;
      }
    }
    return false;
  };

  return {
    reset(roster) {
      kills = 0;
      combo = 0;
      maxCombo = 0;
      comboDecayRemain = 0;
      livesLeft = PVE_CH8_MAX_LIVES;
      playerRespawnRemain = 0;
      cleared = false;
      prevPlayerAirborne = false;
      bossId = -1;
      const p = roster[0];
      if (p) {
        p.inPlay = true;
        p.hero = 'quake';
        p.maxHp = PVE_CH8_PLAYER_MAX_HP;
        p.hp = PVE_CH8_PLAYER_MAX_HP;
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
      if (nextAct === 'act1_fissure_line') {
        setupAct1(roster);
      } else if (nextAct === 'act2_trench_leap') {
        startAct2(roster);
      } else if (nextAct === 'act3_warlord') {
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
      if (wallSlamIcd > 0) {
        wallSlamIcd = Math.max(0, wallSlamIcd - dt);
      }

      // 玩家阵亡与重返战场
      if (!player.inPlay || player.hp <= 0) {
        if (player.inPlay && player.hp <= 0) {
          player.inPlay = false;
          livesLeft = Math.max(0, livesLeft - 1);
          out.playerDied = true;
          if (livesLeft <= 0) {
            out.finished = 'lose';
            out.finishReason = '撼地力竭倒下，北境铁关攻坚未竟';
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

      // 检测【3·踏岳】腾空落地瞬间：直接震碎附近投石巨台护甲！
      const airborneNow = player.inPlay && player.airborneRemain > 0;
      if (prevPlayerAirborne && !airborneNow && player.inPlay) {
        for (let i = 1; i < roster.length; i += 1) {
          const u = roster[i];
          if (u.inPlay && u.pveRole === 'cliffCannon' && Math.hypot(u.x - player.x, u.y - player.y) <= 5.2) {
            u.pveShieldIntact = false;
            const meta = metas.get(u.id);
            if (meta) {
              meta.armorBroken = true;
            }
            const leapCrush = applyHpLoss(u, 42);
            if (leapCrush > 0) {
              out.extraHits.push({
                victimId: u.id,
                sourceId: player.id,
                victimLabel: u.label,
                sourceLabel: player.label,
                damage: leapCrush,
                knockback: 0,
                relSpeed: 0,
                threshold: 0,
                hitKind: 'skill',
              });
            }
            out.floats.push({
              x: u.x,
              y: u.y - 1.35,
              text: '踏岳破台 -42!',
              color: 0xffd43b,
              scaleMul: 1.26,
            });
          }
        }
      }
      prevPlayerAirborne = airborneNow;

      // 第二幕陷马深壕减速（空中飞越【3·踏岳】完全无视深壕！）
      if (act === 'act2_trench_leap' && player.inPlay && player.airborneRemain <= 0) {
        for (const spot of PVE_CH8_CATAPULT_SPOTS) {
          const dist = Math.hypot(player.x - spot.x, player.y - spot.y);
          if (dist >= 2.2 && dist <= spot.trenchRadius) {
            player.vx *= Math.exp(-3.4 * dt);
            player.vy *= Math.exp(-3.4 * dt);
          }
        }
      }

      // 紧急军令计时与冲车突进
      if (urgentActive) {
        urgentRemain = Math.max(0, urgentRemain - dt);
        const ram = roster.find((u) => u.id === ramId && u.inPlay);
        if (urgentRemain <= 0 || (ram && ram.x <= 8.0)) {
          urgentActive = false;
          urgentFailed = true;
          if (ram) {
            clearSlot(ram);
          }
          out.events.push({ kind: 'phase', text: '✕ 黑曜重甲冲车已冲过西侧防线', team: 'blue' });
        }
      }

      // 撼地技能命中破盾与 Boss 碎壁削韧
      for (const h of frameHits) {
        if (h.sourceId !== player.id) {
          continue;
        }
        const vic = roster.find((u) => u.id === h.victimId && u.inPlay);
        if (!vic) {
          continue;
        }
        if ((vic.pveRole === 'cliffCannon' || vic.pveRole === 'shield') && h.hitKind === 'skill') {
          if (vic.pveShieldIntact) {
            vic.pveShieldIntact = false;
            out.floats.push({
              x: vic.x,
              y: vic.y - 1.25,
              text: '重锤震碎护甲!',
              color: 0xffb84d,
            });
          }
        } else if (vic.id === bossId && bossBrokenRemain <= 0) {
          const gain = h.hitKind === 'skill' ? Math.max(20, h.damage * 0.6) : 12;
          bossPosture = Math.max(0, bossPosture - gain);
          if (bossPosture <= 0) {
            bossBrokenRemain = 5.2;
            bossMode = 'broken';
            vic.pveBossBroken = true;
            vic.stunRemain = Math.max(vic.stunRemain, 2.2);
            out.floats.push({
              x: vic.x,
              y: vic.y - 1.5,
              text: '黑曜重铠崩碎!',
              color: 0xffe066,
              scaleMul: 1.32,
            });
          }
        }
      }

      // 敌军 AI 与 Boss 撞墙碎壁判定
      for (let i = 1; i < roster.length; i += 1) {
        const u = roster[i];
        if (!u.inPlay) {
          continue;
        }
        const meta = metas.get(u.id);
        if (!meta) {
          continue;
        }

        if (meta.role === 'minion' || meta.role === 'shield') {
          if (player.inPlay && u.stunRemain <= 0 && u.pinRemain <= 0) {
            const dir = unitOf(player.x - u.x, player.y - u.y);
            u.vx += (dir.x * 3.9 - u.vx) * Math.min(1, dt * 3.4);
            u.vy += (dir.y * 3.9 - u.vy) * Math.min(1, dt * 3.4);
            u.facingX = dir.x;
            u.facingY = dir.y;
          }
        } else if (meta.role === 'siegeRam') {
          if (u.stunRemain <= 0 && u.pinRemain <= 0) {
            u.vx = -2.8;
            u.vy = 0;
            u.facingX = -1;
            u.facingY = 0;
          }
        } else if (meta.role === 'bastion' || meta.role === 'cliffCannon') {
          u.pinLocked = true;
          u.pinRemain = 9999;
          if (meta.role === 'cliffCannon' && player.inPlay) {
            if (meta.bombWindup > 0) {
              meta.bombWindup -= dt;
              if (meta.bombWindup <= 0) {
                meta.bombCd = 3.4;
                if (
                  player.airborneRemain <= 0 &&
                  Math.hypot(player.x - meta.targetX, player.y - meta.targetY) <= 3.0
                ) {
                  const dealt = applyHpLoss(player, 20);
                  if (dealt > 0) {
                    out.extraHits.push({
                      victimId: player.id,
                      sourceId: u.id,
                      victimLabel: player.label,
                      sourceLabel: u.label,
                      damage: dealt,
                      knockback: 3,
                      relSpeed: 0,
                      threshold: 0,
                      hitKind: 'skill',
                    });
                  }
                }
              }
            } else {
              meta.bombCd -= dt;
              if (meta.bombCd <= 0) {
                meta.targetX = player.x;
                meta.targetY = player.y;
                meta.bombWindup = 1.25;
              }
            }
          }
        } else if (meta.role === 'boss') {
          // 熔岩督军被顶撞到城垣或石柱时立即触发巨额碎壁破防！
          if (
            wallSlamIcd <= 0 &&
            (Math.hypot(u.vx, u.vy) >= 5.2 || u.stunRemain > 0.1) &&
            isBossAgainstWallOrPillar(u)
          ) {
            wallSlamIcd = 2.0;
            bossPosture = 0;
            bossBrokenRemain = 5.5;
            bossMode = 'broken';
            u.pveBossBroken = true;
            u.stunRemain = Math.max(u.stunRemain, 2.4);
            const wallCrush = applyHpLoss(u, 72);
            if (wallCrush > 0) {
              out.extraHits.push({
                victimId: u.id,
                sourceId: player.id,
                victimLabel: u.label,
                sourceLabel: player.label,
                damage: wallCrush,
                knockback: 4,
                relSpeed: 9,
                threshold: 0,
                hitKind: 'skill',
              });
            }
            out.floats.push({
              x: u.x,
              y: u.y - 1.5,
              text: '撞城碎壁 -72!',
              color: 0xff922b,
              scaleMul: 1.35,
            });
          }

          if (bossBrokenRemain > 0) {
            bossBrokenRemain = Math.max(0, bossBrokenRemain - dt);
            u.vx *= 0.86;
            u.vy *= 0.86;
            if (bossBrokenRemain <= 0) {
              u.pveBossBroken = false;
              bossPosture = bossMaxPosture;
              bossMode = 'stalk';
              bossTimer = 1.9;
            }
          } else if (bossMode === 'stalk') {
            if (player.inPlay) {
              const dir = unitOf(player.x - u.x, player.y - u.y);
              u.vx += (dir.x * 4.2 - u.vx) * Math.min(1, dt * 3.2);
              u.vy += (dir.y * 4.2 - u.vy) * Math.min(1, dt * 3.2);
              u.facingX = dir.x;
              u.facingY = dir.y;
            }
            bossTimer -= dt;
            if (bossTimer <= 0) {
              bossMode = 'slamWindup';
              bossTimer = 1.2;
              u.vx = 0;
              u.vy = 0;
            }
          } else if (bossMode === 'slamWindup') {
            u.vx *= 0.8;
            u.vy *= 0.8;
            bossTimer -= dt;
            if (bossTimer <= 0) {
              if (player.inPlay && player.airborneRemain <= 0 && Math.hypot(player.x - u.x, player.y - u.y) <= 4.4) {
                const slamDmg = applyHpLoss(player, 24);
                if (slamDmg > 0) {
                  out.extraHits.push({
                    victimId: player.id,
                    sourceId: u.id,
                    victimLabel: player.label,
                    sourceLabel: u.label,
                    damage: slamDmg,
                    knockback: 5,
                    relSpeed: 0,
                    threshold: 0,
                    hitKind: 'skill',
                  });
                }
              }
              bossMode = 'bullCharge';
              bossTimer = 1.1;
              if (player.inPlay) {
                const dir = unitOf(player.x - u.x, player.y - u.y);
                u.vx = dir.x * 9.6;
                u.vy = dir.y * 9.6;
                u.facingX = dir.x;
                u.facingY = dir.y;
              }
            }
          } else if (bossMode === 'bullCharge') {
            bossTimer -= dt;
            if (bossTimer <= 0) {
              bossMode = 'stalk';
              bossTimer = 2.0;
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

        if (role === 'bastion') {
          bastionsDestroyed += 1;
          healAndChargePlayer(player, 32, 28);
          out.events.push({
            kind: 'knockout',
            text: `震塌${uLabel}（${bastionsDestroyed}/${PVE_CH8_BASTION_TARGET}）`,
            team: 'red',
          });
          if (bastionsDestroyed >= PVE_CH8_BASTION_TARGET) {
            startAct2(roster, out);
            return out;
          }
        } else if (role === 'cliffCannon') {
          catapultsDestroyed += 1;
          healAndChargePlayer(player, 42, 35);
          out.events.push({
            kind: 'knockout',
            text: `碾碎${uLabel}（${catapultsDestroyed}/${PVE_CH8_CATAPULT_TARGET}）`,
            team: 'red',
          });
          if (catapultsDestroyed === 1 && !urgentTriggered) {
            triggerUrgentRam(roster, out);
          }
          if (catapultsDestroyed >= PVE_CH8_CATAPULT_TARGET) {
            startAct3(roster, out);
            return out;
          }
        } else if (role === 'siegeRam') {
          urgentActive = false;
          urgentCompleted = true;
          healAndChargePlayer(player, 50, 100);
          out.events.push({
            kind: 'score',
            text: '★ 紧急军令达成：轰碎黑曜重甲冲车，【陨星狂飙】能量已满！',
            team: 'red',
          });
        } else if (role === 'boss') {
          cleared = true;
          out.finished = 'win';
          out.finishReason = '黑曜熔岩督军已被陨星重锤撞关击溃，北境铁关全线告捷！';
          out.events.push({
            kind: 'score',
            text: '★ 战役胜利！撼地一锤震塌北境黑曜铁关！',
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
      const bunkerPads: PveBunkerPad[] = [];

      for (let i = 1; i < roster.length; i += 1) {
        const u = roster[i];
        if (!u.inPlay) {
          continue;
        }
        const meta = metas.get(u.id);
        if (u.pveRole === 'bastion') {
          markers.push({ id: `bs-${u.id}`, kind: 'bastion', label: u.label, x: u.x, y: u.y });
        } else if (u.pveRole === 'cliffCannon') {
          markers.push({ id: `cp-${u.id}`, kind: 'cliffCannon', label: u.label, x: u.x, y: u.y });
          bunkerPads.push({ x: u.x, y: u.y, radius: 4.2, occupied: Boolean(u.pveShieldIntact) });
        } else if (u.pveRole === 'siegeRam') {
          markers.push({ id: `sr-${u.id}`, kind: 'siegeRam', label: u.label, x: u.x, y: u.y, urgent: true });
        }
        if (meta && meta.bombWindup > 0) {
          telegraphs.push({
            kind: 'quake',
            x: meta.targetX,
            y: meta.targetY,
            radius: 3.0,
            progress: clamp(1 - meta.bombWindup / 1.25, 0.08, 1),
          });
        }
      }

      let bossHud: PveBossHudState | null = null;
      if (act === 'act3_warlord') {
        const boss = roster.find((u) => u.id === bossId && u.inPlay);
        if (boss) {
          markers.push({ id: `boss-${boss.id}`, kind: 'boss', label: '黑曜熔岩督军', x: boss.x, y: boss.y });
          if (bossMode === 'slamWindup') {
            telegraphs.push({
              kind: 'quake',
              x: boss.x,
              y: boss.y,
              radius: 4.4,
              progress: clamp(1 - bossTimer / 1.2, 0.08, 1),
            });
          }
          bossHud = {
            ballId: boss.id,
            name: '黑曜熔岩督军 · 赫尔加',
            title: urgentCompleted ? '冲车已毁 · 孤关重将（受挫）' : '北境黑曜统帅 · 熔岩重铠',
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: Math.round(boss.maxHp),
            posture: Math.max(0, Math.round(bossPosture)),
            maxPosture: bossMaxPosture,
            brokenRemain: bossBrokenRemain,
            stateTag:
              bossBrokenRemain > 0
                ? '黑曜碎壁 · 眩晕易伤'
                : bossMode === 'slamWindup'
                  ? '熔岩震地蓄力 · 踏岳腾空!'
                  : '黑曜重铠 · 顶其撞墙破防',
          };
        }
      }

      const urgentHud: PveUrgentState | null = urgentTriggered
        ? {
            active: urgentActive,
            completed: urgentCompleted,
            failed: urgentFailed,
            title: '轰碎黑曜冲车',
            remainSec: urgentRemain,
            totalSec: urgentTotal,
            hudActiveLabel: '⚡ 轰碎黑曜冲车',
            hudDoneLabel: '★ 冲车已毁 · 必杀满',
            hudFailLabel: '✕ 冲车突围',
            resultLabel: '紧急军令·摧毁黑曜冲车',
          }
        : null;

      let actIndex: 1 | 2 | 3 = 1;
      let actBadge = '一幕 · 裂地';
      let objectiveTitle = '震塌 3 座玄铁拒马垒';
      let objectiveCountText = `${bastionsDestroyed} / ${PVE_CH8_BASTION_TARGET}`;
      let objectiveProgress = bastionsDestroyed;
      let objectiveTarget = PVE_CH8_BASTION_TARGET;
      let objectiveTone: 'flag' | 'siege' | 'boss' = 'flag';
      let hookTip = '【2·裂地】砸拒马与边墙余震，【1·横扫】清卫';

      if (act === 'act2_trench_leap') {
        actIndex = 2;
        actBadge = '二幕 · 越壕';
        objectiveTitle = '越壕摧毁 2 座投石巨台';
        objectiveCountText = `${catapultsDestroyed} / ${PVE_CH8_CATAPULT_TARGET}`;
        objectiveProgress = catapultsDestroyed;
        objectiveTarget = PVE_CH8_CATAPULT_TARGET;
        objectiveTone = 'siege';
        hookTip = '【3·踏岳】飞跃深壕破甲，触【被动·怒铠】贯甲重击';
      } else if (act === 'act3_warlord') {
        actIndex = 3;
        actBadge = '三幕 · 督军';
        objectiveTitle = '击败【黑曜熔岩督军】';
        objectiveCountText = cleared ? '已击溃' : '决战';
        objectiveProgress = cleared ? 1 : 0;
        objectiveTarget = 1;
        objectiveTone = 'boss';
        hookTip = '【4·陨星】顶撞城墙或石柱触发碎壁破防';
      }

      return {
        chapterId: 'ch8_quake',
        chapterTitle: '第八章：裂岳破城',
        hero: 'quake',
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
        maxLives: PVE_CH8_MAX_LIVES,
        gateX: LARGE_MAP_WIDTH,
        gateIntact: false,
        gateLocks: emptyLocks,
        urgent: urgentHud,
        boss: bossHud,
        markers,
        telegraphs,
        links,
        bunkerPads,
        grade: computeGrade(elapsedSec),
        cleared,
      };
    },
  };
}

registerPveModeModule('pveCh8', {
  timeLimitSec: PVE_CH8_TIME_LIMIT_SEC,
  createRoster: createPveChapter8Roster,
  createController: createPveChapter8Controller,
});
