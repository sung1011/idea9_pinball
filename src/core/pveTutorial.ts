import { consumeAimBreak, createBallBody, type BallBody } from './ballBody';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import { HOOK_SHOVE } from '../heroes/hookKit';
import { applyHpLoss } from './hpLoss';
import { registerPveModeModule } from './modeModuleRegistry';
import type { PveChapter1Controller, PveChapter1TickOut } from './pveChapterTypes';
import type {
  PveActId,
  PveObjectiveMarker,
  PveTutorialHudState,
  PveTutorialStepId,
  PveUnitRole,
} from './pveTypes';
import { TEAM_META } from './teamMeta';
import { ULT_ENERGY_MAX } from './ultEnergy';

export const PVE_TUTORIAL_POOL_SIZE = 12;
export const PVE_TUTORIAL_PLAYER_MAX_HP = 360;
export const PVE_TUTORIAL_TIME_LIMIT_SEC = 999;

export const TUT_SHOVE_PLAYER_X = 6.0;
export const TUT_SHOVE_SHIELD_X = 12.2;
export const TUT_SHOVE_BARREL_X = 22.8;

type TutUnitMeta = {
  role: PveUnitRole;
  homeX: number;
  homeY: number;
  skillOnly: boolean;
  latchedByHook: boolean;
  tipCd: number;
  skillDmg: number;
};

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

export function createPveTutorialRoster(): BallBody[] {
  const balls: BallBody[] = [];
  const player = createBallBody({
    x: 5.4,
    y: 10.0,
    color: TEAM_META.red.main,
    label: '钩刺',
    facingX: 1,
    facingY: 0,
    hp: PVE_TUTORIAL_PLAYER_MAX_HP,
    team: 'red',
    teamSlot: 1,
    spawnX: 5.4,
    spawnY: 10.0,
    hero: 'hook',
  });
  player.maxHp = PVE_TUTORIAL_PLAYER_MAX_HP;
  player.hp = PVE_TUTORIAL_PLAYER_MAX_HP;
  balls.push(player);

  for (let i = 0; i < PVE_TUTORIAL_POOL_SIZE; i += 1) {
    const slot = createBallBody({
      x: -20,
      y: -20,
      color: TEAM_META.blue.main,
      label: `靶桩${i + 1}`,
      facingX: -1,
      facingY: 0,
      hp: 30,
      team: 'blue',
      teamSlot: i + 1,
      spawnX: 14,
      spawnY: 10,
      hero: 'hook',
    });
    slot.inPlay = false;
    slot.pveRole = 'minion';
    balls.push(slot);
  }
  return balls;
}

const STEP_ACTS: readonly PveActId[] = [
  'tut_move',
  'tut_skill1',
  'tut_skill2',
  'tut_skill3',
  'tut_skill4',
  'tut_skill5',
] as const;

export function createPveTutorialController(): PveChapter1Controller {
  const metas = new Map<number, TutUnitMeta>();

  let stepIdx: PveTutorialStepId = 0;
  let kills = 0;
  let combo = 0;
  let maxCombo = 0;
  let cleared = false;
  let stepTargetTotal = 1;
  let stepElapsed = 0;
  let hintThrottleCd = 0;
  let brakeChargeRemain = 0;
  let step6UltCooldown = 0;

  const clearSlot = (b: BallBody): void => {
    b.inPlay = false;
    b.vx = 0;
    b.vy = 0;
    b.x = -25;
    b.y = -25;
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
    b.allowOverCap = false;
    b.hookYankRemain = 0;
    b.pveShieldIntact = false;
    b.pveMoraleBuff = false;
    b.pveTumbleRemain = 0;
    b.pveBlazeRemain = 0;
    b.pveBossBroken = false;
    b.pveHookPriority = 0;
    b.pveHookCast = undefined;
    b.pveWaveCast = undefined;
    metas.delete(b.id);
  };

  const clearAllDummies = (roster: BallBody[]): void => {
    for (let i = 1; i < roster.length; i += 1) {
      clearSlot(roster[i]);
    }
  };

  const spawnDummy = (
    roster: BallBody[],
    role: PveUnitRole,
    x: number,
    y: number,
    opts: {
      label?: string;
      hp?: number;
      pinned?: boolean;
      skillOnly?: boolean;
      shieldFront?: boolean;
      hookPriority?: number;
    } = {},
  ): BallBody | null => {
    let slot: BallBody | null = null;
    for (let i = 1; i < roster.length; i += 1) {
      if (!roster[i].inPlay) {
        slot = roster[i];
        break;
      }
    }
    if (!slot) {
      return null;
    }
    clearSlot(slot);
    slot.inPlay = true;
    slot.team = 'blue';
    slot.pveRole = role;
    slot.x = clamp(x, 1.8, MAP_WIDTH - 1.8);
    slot.y = clamp(y, 1.8, MAP_HEIGHT - 1.8);
    slot.spawnX = slot.x;
    slot.spawnY = slot.y;
    slot.facingX = -1;
    slot.facingY = 0;

    let hp = opts.hp ?? 24;
    if (role === 'strawDummy') {
      slot.radius = 0.78;
      hp = opts.hp ?? 14;
      slot.label = opts.label ?? '草人靶桩';
      slot.color = 0xd9a441;
    } else if (role === 'drummer') {
      slot.radius = 0.8;
      hp = opts.hp ?? 28;
      slot.label = opts.label ?? '后排战鼓靶';
      slot.color = 0xf59f00;
      slot.pveHookPriority = opts.hookPriority ?? 120;
    } else if (role === 'shield') {
      slot.radius = 0.84;
      hp = opts.hp ?? 240;
      slot.label = opts.label ?? '玄铁重盾靶';
      slot.color = 0x495663;
      slot.pveShieldIntact = opts.shieldFront ?? true;
    } else if (role === 'minion') {
      slot.radius = 0.64;
      hp = opts.hp ?? 24;
      slot.label = opts.label ?? '近卫轻甲靶';
      slot.color = 0xc92a2a;
    } else if (role === 'barrel') {
      slot.radius = 0.98;
      hp = 9999;
      slot.label = opts.label ?? '爆炎火药桶';
      slot.color = 0xe8590c;
    } else if (role === 'heavyDummy') {
      slot.radius = 1.02;
      hp = 9999;
      slot.label = opts.label ?? '重装玄甲靶';
      slot.color = 0xd99b26;
    } else if (role === 'boss') {
      slot.radius = 1.18;
      hp = opts.hp ?? 48;
      slot.label = opts.label ?? '校场统领靶';
      slot.color = 0x9c36b5;
    }

    if (opts.pinned) {
      slot.pinLocked = true;
      slot.pinRemain = 99999;
      slot.pinX = slot.x;
      slot.pinY = slot.y;
    }

    slot.maxHp = hp;
    slot.hp = hp;
    metas.set(slot.id, {
      role,
      homeX: slot.x,
      homeY: slot.y,
      skillOnly: opts.skillOnly ?? false,
      latchedByHook: false,
      tipCd: 0,
      skillDmg: 0,
    });
    return slot;
  };

  const placePlayer = (
    player: BallBody,
    x: number,
    y: number,
    vx = 0,
    vy = 0,
    ultEnergy = 0,
  ): void => {
    player.inPlay = true;
    player.maxHp = PVE_TUTORIAL_PLAYER_MAX_HP;
    player.hp = PVE_TUTORIAL_PLAYER_MAX_HP;
    player.x = x;
    player.y = y;
    player.spawnX = x;
    player.spawnY = y;
    player.vx = vx;
    player.vy = vy;
    player.facingX = 1;
    player.facingY = 0;
    player.stunRemain = 0;
    player.silenceRemain = 0;
    player.pinRemain = 0;
    player.pinLocked = false;
    player.spearCdRemain = 0;
    consumeAimBreak(player);
    player.activeRamRemain = 0;
    player.hookBrakeConvoyRemain = 0;
    player.hookBrakeConvoyIds = [];
    player.hookBrakeConvoyTouched = [];
    player.hookBrakeConvoyLeaderId = 0;
    player.ultEnergy = ultEnergy;
    player.hero = 'hook';
    player.label = '钩刺';
  };

  const setupStep = (
    nextStep: PveTutorialStepId,
    roster: BallBody[],
    out?: PveChapter1TickOut,
  ): void => {
    stepIdx = nextStep;
    stepElapsed = 0;
    clearAllDummies(roster);
    const player = roster[0];
    if (!player) {
      return;
    }

    if (nextStep === 0) {
      stepTargetTotal = 1;
      placePlayer(player, 5.4, 10.0, 0, 0, 0);
      spawnDummy(roster, 'strawDummy', 15.2, 10.0, {
        label: '草人靶桩',
        hp: 14,
        pinned: true,
      });
    } else if (nextStep === 1) {
      stepTargetTotal = 1;
      placePlayer(player, 7.0, 10.0, 0, 0, 0);
      // 三具前排重盾木偶封堵直线冲撞，迫使玩家用 1 技能【钩矛】越障锁杀后排战鼓靶
      for (const sy of [8.25, 10.0, 11.75] as const) {
        spawnDummy(roster, 'shield', 10.0, sy, {
          label: '前排重盾木偶',
          hp: 9999,
          pinned: true,
          shieldFront: true,
          hookPriority: -40,
        });
      }
      spawnDummy(roster, 'drummer', 12.6, 10.0, {
        label: '后排战鼓靶',
        hp: 28,
        pinned: false,
        hookPriority: 140,
      });
      out?.floats.push({
        x: player.x,
        y: player.y - 1.2,
        text: '第 2 课 · 按 [1] + 左键越盾将战鼓靶拉过来!',
        color: 0xffe066,
        scaleMul: 1.26,
      });
    } else if (nextStep === 2) {
      stepTargetTotal = 3;
      const px = clamp(player.x, 6.2, 13.5);
      const py = clamp(player.y, 7.0, 13.0);
      placePlayer(player, px, py, 0, 0, 20);
      // 3 具近卫轻甲靶在前方扇面围拢（马速未起时，一记 2 键【连刺】74° 踏前追刺即可全部横扫）
      const offsets = [
        [2.55, -0.75],
        [2.95, 0],
        [2.55, 0.75],
      ] as const;
      for (let k = 0; k < offsets.length; k += 1) {
        spawnDummy(roster, 'minion', px + offsets[k][0], py + offsets[k][1], {
          label: '近卫轻甲靶',
          hp: 14,
          skillOnly: true,
        });
      }
      out?.floats.push({
        x: player.x,
        y: player.y - 1.2,
        text: '第 3 课 · 按 [2] + 左键扇面三连刺!',
        color: 0xffe066,
        scaleMul: 1.26,
      });
    } else if (nextStep === 3) {
      stepTargetTotal = 1;
      placePlayer(player, TUT_SHOVE_PLAYER_X, 10.0, 0, 0, 45);
      // 正面架盾高血量玄铁塔盾靶 + 远端爆炎火药桶：拉开反应与滑行距离，且唯有 3 键【盾冲】强退可将其推撞引爆火药桶！
      spawnDummy(roster, 'shield', TUT_SHOVE_SHIELD_X, 10.0, {
        label: '玄铁塔盾靶',
        hp: 240,
        pinned: true,
        shieldFront: true,
      });
      spawnDummy(roster, 'barrel', TUT_SHOVE_BARREL_X, 10.0, {
        label: '爆炎火药桶',
        pinned: true,
      });
      out?.floats.push({
        x: player.x,
        y: player.y - 1.2,
        text: '第 4 课 · 按 [3] + 左键盾冲推爆火药桶!',
        color: 0xffb84d,
        scaleMul: 1.28,
      });
    } else if (nextStep === 4) {
      stepTargetTotal = 1;
      brakeChargeRemain = 0;
      // 赋予初始小跑马速，体验 4 键【蓄势】四蹄犁地急刹蓄力 + 鼠标转向超高速破甲弹射！
      placePlayer(player, 7.8, 10.0, 4.8, 0, 70);
      spawnDummy(roster, 'heavyDummy', 12.2, 10.0, {
        label: '重装玄甲靶',
        pinned: true,
      });
      out?.floats.push({
        x: player.x,
        y: player.y - 1.2,
        text: '第 5 课 · 按 [4] + 左键急刹蓄弹破重甲!',
        color: 0x63e6be,
        scaleMul: 1.28,
      });
    } else if (nextStep === 5) {
      stepTargetTotal = 1;
      step6UltCooldown = 0;
      // 满额 100 必杀能量！中轴纵列 3 铁卫 + 1 统领靶，用 5 键【必杀·三步崩枪】一枪贯穿千军！
      placePlayer(player, 5.4, 10.0, 0, 0, ULT_ENERGY_MAX);
      for (const gx of [10.4, 12.8, 15.2] as const) {
        spawnDummy(roster, 'minion', gx, 10.0, {
          label: '皇家铁卫靶',
          hp: 36,
          pinned: true,
          skillOnly: true,
        });
      }
      spawnDummy(roster, 'boss', 17.8, 10.0, {
        label: '校场统领靶',
        hp: 48,
        pinned: true,
        skillOnly: true,
      });
      out?.floats.push({
        x: Math.max(11.2, player.x),
        y: player.y - 1.55,
        text: '最终课 · 能量已满！按 [5] + 左键必杀贯穿!',
        color: 0xffd43b,
        scaleMul: 1.28,
      });
    }
  };

  return {
    reset(roster) {
      metas.clear();
      kills = 0;
      combo = 0;
      maxCombo = 0;
      cleared = false;
      hintThrottleCd = 0;
      setupStep(0, roster);
    },

    gateBarrierX() {
      return null;
    },

    respawnRemainOf() {
      return 0;
    },

    debugForceAct(roster, nextAct) {
      const idx = STEP_ACTS.indexOf(nextAct);
      if (idx >= 0 && idx <= 5) {
        setupStep(idx as PveTutorialStepId, roster);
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
      if (cleared || dt <= 0) {
        return out;
      }

      const player = roster[0];
      if (!player) {
        return out;
      }
      // 新手引导全程无敌安全保护，生命不低于满血，且木偶靶桩误碰不打断玩家的 1-5 技能瞄准扇面
      player.inPlay = true;
      player.hp = player.maxHp;
      consumeAimBreak(player);
      stepElapsed += dt;
      hintThrottleCd = Math.max(0, hintThrottleCd - dt);

      if (stepIdx === 5) {
        if (player.ultEnergy < 5 && step6UltCooldown <= 0) {
          step6UltCooldown = 5.2;
        }
        if (step6UltCooldown > 0) {
          step6UltCooldown = Math.max(0, step6UltCooldown - dt);
          if (step6UltCooldown <= 0) {
            player.ultEnergy = ULT_ENERGY_MAX;
          }
        } else if (player.ultEnergy < ULT_ENERGY_MAX) {
          player.ultEnergy = ULT_ENERGY_MAX;
        }
      }

      // 统计本帧技能命中与普攻误碰（对仅限技能击杀的靶桩直接按累计技能伤害结算生命，杜绝同帧擦枪返血复活）
      const skillHitVictims = new Set<number>();
      const nonSkillDmgByVictim = new Map<number, number>();
      for (const h of frameHits) {
        if (h.sourceId === player.id) {
          if (h.hitKind === 'skill') {
            skillHitVictims.add(h.victimId);
            const vm = metas.get(h.victimId);
            if (vm) {
              vm.skillDmg += h.damage;
            }
          } else {
            nonSkillDmgByVictim.set(h.victimId, (nonSkillDmgByVictim.get(h.victimId) ?? 0) + h.damage);
          }
        }
      }

      // ================= 按当前教学关卡判定过关与定制交互 =================
      if (stepIdx === 0) {
        const straw = roster.find((b) => b.inPlay && b.pveRole === 'strawDummy');
        if (
          straw &&
          (straw.hp <= 0 ||
            Math.hypot(player.x - straw.x, player.y - straw.y) <= player.radius + straw.radius + 0.24)
        ) {
          const sx = straw.x;
          const sy = straw.y;
          clearSlot(straw);
          kills += 1;
          combo += 1;
          maxCombo = Math.max(maxCombo, combo);
          out.knockouts.push({
            victimId: straw.id,
            victimLabel: '草人靶桩',
            victimTeam: 'blue',
            x: sx,
            y: sy,
            sourceId: player.id,
            sourceLabel: player.label,
            sourceTeam: 'red',
            bountyShutdown: false,
            killerStreak: 1,
          });
          out.events.push({
            kind: 'score',
            team: 'red',
            text: '控马冲撞通过！接下来学习【快捷键 1 + 鼠标左键】施放【钩矛】越盾拉敌！',
          });
          setupStep(1, roster, out);
          return out;
        }
      } else if (stepIdx === 1) {
        // 前排重盾木偶锁死不可损毁；后排战鼓靶被 1·钩矛越盾锁定并硬拽至自身枪尖前时一击斩碎！
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          const m = metas.get(b.id);
          if (!b.inPlay || !m) {
            continue;
          }
          if (m.role === 'shield') {
            b.x = m.homeX;
            b.y = m.homeY;
            b.vx = 0;
            b.vy = 0;
            b.hp = 9999;
          } else if (m.role === 'drummer') {
            if (
              player.pveHookCast?.targetId === b.id ||
              skillHitVictims.has(b.id) ||
              b.hookYankRemain > 0
            ) {
              m.latchedByHook = true;
            }
            if (!m.latchedByHook) {
              b.x = m.homeX;
              b.y = m.homeY;
              b.vx = 0;
              b.vy = 0;
              b.hp = b.maxHp;
            } else {
              const dist = Math.hypot(player.x - b.x, player.y - b.y);
              if (b.hp <= 0 || dist <= player.radius + b.radius + 0.55) {
                const dx = b.x;
                const dy = b.y;
                clearSlot(b);
                kills += 1;
                combo += 1;
                maxCombo = Math.max(maxCombo, combo);
                out.knockouts.push({
                  victimId: b.id,
                  victimLabel: '后排战鼓靶',
                  victimTeam: 'blue',
                  x: dx,
                  y: dy,
                  sourceId: player.id,
                  sourceLabel: player.label,
                  sourceTeam: 'red',
                  bountyShutdown: true,
                  killerStreak: 2,
                });
                out.events.push({
                  kind: 'score',
                  team: 'red',
                  text: '漂亮！【钩矛】越盾生擒拉回斩杀成功！现在用【快捷键 2 + 鼠标左键】横扫近身围敌！',
                });
                setupStep(2, roster, out);
                return out;
              }
            }
          }
        }
      } else if (stepIdx === 2) {
        // 第 3 课：2 键【连刺】近身三连快枪（3 名近卫轻甲靶始终伴随在玩家枪尖正前方扇面，防止玩家读提示时跑过头）
        let aliveCount = 0;
        const aimDir = player.hasAim
          ? unitOf(player.aimX, player.aimY)
          : unitOf(player.facingX, player.facingY);
        const fx = aimDir.dist > 1e-4 ? aimDir.x : 1;
        const fy = aimDir.dist > 1e-4 ? aimDir.y : 0;
        const nx = -fy;
        const ny = fx;
        const fanSlots = [
          { fwd: 2.55, side: -0.56 },
          { fwd: 2.8, side: 0 },
          { fwd: 2.55, side: 0.56 },
        ] as const;
        let slotCursor = 0;
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          const m = metas.get(b.id);
          if (!b.inPlay || !m) {
            continue;
          }
          b.hp = Math.max(0, b.maxHp - m.skillDmg);
          const bumpDmg = nonSkillDmgByVictim.get(b.id) ?? 0;
          if (bumpDmg > 0 && b.hp > 0 && !skillHitVictims.has(b.id) && hintThrottleCd <= 0) {
            hintThrottleCd = 1.6;
            out.floats.push({
              x: b.x,
              y: b.y - 0.9,
              text: '按 [2] + 鼠标左键施放【连刺】!',
              color: 0xffe066,
              scaleMul: 1.12,
            });
          }
          if (b.hp <= 0) {
            const mx = b.x;
            const my = b.y;
            clearSlot(b);
            kills += 1;
            combo += 1;
            maxCombo = Math.max(maxCombo, combo);
            out.knockouts.push({
              victimId: b.id,
              victimLabel: '近卫轻甲靶',
              victimTeam: 'blue',
              x: mx,
              y: my,
              sourceId: player.id,
              sourceLabel: player.label,
              sourceTeam: 'red',
              bountyShutdown: false,
              killerStreak: Math.min(8, combo),
            });
            continue;
          }
          const fs = fanSlots[slotCursor % fanSlots.length];
          slotCursor += 1;
          aliveCount += 1;
          const wantX = clamp(player.x + fx * fs.fwd + nx * fs.side, 2.2, MAP_WIDTH - 2.2);
          const wantY = clamp(player.y + fy * fs.fwd + ny * fs.side, 2.2, MAP_HEIGHT - 2.2);
          const lerp = Math.min(1, dt * 16);
          b.x += (wantX - b.x) * lerp;
          b.y += (wantY - b.y) * lerp;
          b.vx = player.vx;
          b.vy = player.vy;
          b.facingX = -fx;
          b.facingY = -fy;
        }
        if (aliveCount === 0) {
          out.events.push({
            kind: 'score',
            team: 'red',
            text: '三连快枪干净利落！接下来用【快捷键 3 + 鼠标左键】发动【盾冲】推敌撞爆火药桶！',
          });
          setupStep(3, roster, out);
          return out;
        }
      } else if (stepIdx === 3) {
        // 第 4 课：3 键【盾冲】将玄铁塔盾靶推撞上远端爆炎火药桶引爆（严格校验 3·盾冲命中，未放技能或普通马撞绝不误通关）
        const shield = roster.find((b) => b.inPlay && b.pveRole === 'shield');
        const barrel = roster.find((b) => b.inPlay && b.pveRole === 'barrel');
        if (barrel) {
          barrel.hp = 9999;
          barrel.x = TUT_SHOVE_BARREL_X;
          barrel.y = 10.0;
          barrel.vx = 0;
          barrel.vy = 0;
        }
        if (shield && barrel) {
          const sm = metas.get(shield.id);
          const shovePushSpd = Math.hypot(shield.vx, shield.vy);
          const hitByShove =
            stepElapsed >= 0.25 &&
            shovePushSpd >= HOOK_SHOVE.hitPush - 1.5 &&
            frameHits.some(
              (h) =>
                h.sourceId === player.id &&
                h.victimId === shield.id &&
                h.hitKind === 'skill' &&
                Math.abs(h.damage - HOOK_SHOVE.damage) < 1e-4,
            );
          if (sm && !sm.latchedByHook && hitByShove) {
            sm.latchedByHook = true;
            shield.pinLocked = false;
            shield.pinRemain = 0;
            const pushDir = unitOf(shield.vx, shield.vy);
            const toBarrel = unitOf(barrel.x - shield.x, barrel.y - shield.y);
            const dot = pushDir.x * toBarrel.x + pushDir.y * toBarrel.y;
            const dir =
              dot >= 0.84
                ? unitOf(pushDir.x * 0.32 + toBarrel.x * 0.68, pushDir.y * 0.32 + toBarrel.y * 0.68)
                : pushDir;
            const launchSpd = dot >= 0.84 ? 17.2 : 15.0;
            shield.vx = dir.x * launchSpd;
            shield.vy = dir.y * launchSpd;
            shield.allowOverCap = true;
          }
          shield.hp = Math.max(120, shield.hp);
          shield.facingX = -1;
          shield.facingY = 0;
          const distBarrel = Math.hypot(shield.x - barrel.x, shield.y - barrel.y);
          if (sm?.latchedByHook && distBarrel <= shield.radius + barrel.radius + 0.68) {
            const bx = barrel.x;
            const by = barrel.y;
            clearSlot(shield);
            clearSlot(barrel);
            kills += 2;
            combo += 2;
            maxCombo = Math.max(maxCombo, combo);
            out.floats.push({
              x: bx,
              y: by - 1.1,
              text: '🔥 盾冲轰爆火药桶!',
              color: 0xff922b,
              scaleMul: 1.38,
            });
            out.knockouts.push({
              victimId: shield.id,
              victimLabel: '玄铁塔盾靶',
              victimTeam: 'blue',
              x: bx,
              y: by,
              sourceId: player.id,
              sourceLabel: player.label,
              sourceTeam: 'red',
              bountyShutdown: true,
              killerStreak: 3,
            });
            out.events.push({
              kind: 'score',
              team: 'red',
              text: '轰然破盾！接下来体会常驻被动【蓄势弹射】：大角度拉反勒马急刹，回正对准玄甲靶自动弹射破甲！',
            });
            setupStep(4, roster, out);
            return out;
          }
          if (!sm?.latchedByHook) {
            shield.x = TUT_SHOVE_SHIELD_X;
            shield.y = 10.0;
            shield.vx = 0;
            shield.vy = 0;
            shield.pinLocked = true;
            shield.pinRemain = 99999;
            shield.pinX = TUT_SHOVE_SHIELD_X;
            shield.pinY = 10.0;
            const bumpGap = Math.hypot(player.x - shield.x, player.y - shield.y);
            const bumped =
              (nonSkillDmgByVictim.get(shield.id) ?? 0) > 0 ||
              bumpGap <= player.radius + shield.radius + 0.26;
            if (bumped) {
              const away = unitOf(player.x - shield.x, player.y - shield.y);
              const rx = away.dist > 1e-4 ? away.x : -1;
              const ry = away.dist > 1e-4 ? away.y : 0;
              player.vx = rx * 3.8;
              player.vy = ry * 3.8;
              if (hintThrottleCd <= 0) {
                hintThrottleCd = 1.5;
                out.floats.push({
                  x: shield.x,
                  y: shield.y - 1.15,
                  text: '塔盾稳如磐石 · 请用 [3] 技能【盾冲】猛推!',
                  color: 0xffe066,
                  scaleMul: 1.16,
                });
              }
            }
          } else if (Math.hypot(shield.vx, shield.vy) < 2.7) {
            sm.latchedByHook = false;
            shield.x = TUT_SHOVE_SHIELD_X;
            shield.y = 10.0;
            shield.vx = 0;
            shield.vy = 0;
            shield.pinLocked = true;
            shield.pinRemain = 99999;
            shield.pinX = TUT_SHOVE_SHIELD_X;
            shield.pinY = 10.0;
            if (hintThrottleCd <= 0) {
              hintThrottleCd = 1.2;
              out.floats.push({
                x: shield.x,
                y: shield.y - 1.15,
                text: '对准【塔盾靶 → 火药桶】直线再施放 [3] 盾冲!',
                color: 0xffb84d,
                scaleMul: 1.14,
              });
            }
          }
        }
      } else if (stepIdx === 4) {
        // 第 5 课：4 键【蓄势】超高速弹射一枪轰碎重装玄甲靶
        const curPlayerSpd = Math.hypot(player.vx, player.vy);
        if (curPlayerSpd >= 9.2 || player.activeRamRemain > 0) {
          brakeChargeRemain = 1.25;
        } else {
          brakeChargeRemain = Math.max(0, brakeChargeRemain - dt);
        }
        const heavy = roster.find((b) => b.inPlay && b.pveRole === 'heavyDummy');
        if (heavy) {
          const transferSpd = Math.hypot(heavy.vx, heavy.vy);
          const ramHit = frameHits.some((h) => h.sourceId === player.id && h.victimId === heavy.id);
          heavy.hp = 9999;
          heavy.x = 12.2;
          heavy.y = 10.0;
          heavy.vx = 0;
          heavy.vy = 0;
          const peakSpd = Math.max(curPlayerSpd, transferSpd);
          const gap = Math.hypot(player.x - heavy.x, player.y - heavy.y);
          if (ramHit || gap <= player.radius + heavy.radius + 0.55) {
            if (peakSpd >= 8.4 || player.activeRamRemain > 0 || brakeChargeRemain > 0) {
              const hx = heavy.x;
              const hy = heavy.y;
              clearSlot(heavy);
              kills += 1;
              combo += 2;
              maxCombo = Math.max(maxCombo, combo);
              out.floats.push({
                x: hx,
                y: hy - 1.2,
                text: '⚡ 蓄势雷霆破重甲!',
                color: 0x63e6be,
                scaleMul: 1.4,
              });
              out.knockouts.push({
                victimId: heavy.id,
                victimLabel: '重装玄甲靶',
                victimTeam: 'blue',
                x: hx,
                y: hy,
                sourceId: player.id,
                sourceLabel: player.label,
                sourceTeam: 'red',
                bountyShutdown: true,
                killerStreak: 4,
              });
              out.events.push({
                kind: 'score',
                team: 'red',
                text: '蓄势破甲一击必杀！最后一课：必杀能量已灌满，按【5 + 鼠标左键】施放【三步崩枪】贯穿全阵！',
              });
              setupStep(5, roster, out);
              return out;
            }
            if (hintThrottleCd <= 0) {
              hintThrottleCd = 1.5;
              const pushAway = unitOf(player.x - heavy.x, player.y - heavy.y);
              player.vx = pushAway.x * 4.2;
              player.vy = pushAway.y * 4.2;
              out.floats.push({
                x: heavy.x,
                y: heavy.y - 1.15,
                text: '常速难破重甲 · 按 [4]+左键急刹蓄弹!',
                color: 0xffe066,
                scaleMul: 1.16,
              });
            }
          }
        }
      } else if (stepIdx === 5) {
        // 第 6 课：5 键【必杀·三步崩枪】贯穿铁卫列阵与校场统领靶（释放必杀前驻留起跑白线西侧，确保一枪贯穿全列）
        if (step6UltCooldown <= 0 && player.ultEnergy >= ULT_ENERGY_MAX - 0.5 && player.x > 8.2) {
          player.x = 8.2;
          player.vx = Math.min(0, player.vx);
        }
        for (let i = 1; i < roster.length; i += 1) {
          const b = roster[i];
          const m = metas.get(b.id);
          if (!b.inPlay || !m) {
            continue;
          }
          b.x = m.homeX;
          b.y = m.homeY;
          b.vx = 0;
          b.vy = 0;
          b.hp = Math.max(0, b.maxHp - m.skillDmg);
          const bumpDmg = nonSkillDmgByVictim.get(b.id) ?? 0;
          if (bumpDmg > 0 && b.hp > 0 && !skillHitVictims.has(b.id) && hintThrottleCd <= 0) {
            hintThrottleCd = 1.5;
            out.floats.push({
              x: b.x,
              y: b.y - 1.1,
              text: '按 [5] + 鼠标左键用【必杀】一枪贯穿!',
              color: 0xffd43b,
              scaleMul: 1.16,
            });
          }
          if (b.hp <= 0) {
            const deadX = b.x;
            const deadY = b.y;
            const deadRole = m.role;
            const deadLabel = b.label;
            const deadId = b.id;
            clearSlot(b);
            kills += 1;
            combo += 1;
            maxCombo = Math.max(maxCombo, combo);
            out.knockouts.push({
              victimId: deadId,
              victimLabel: deadLabel,
              victimTeam: 'blue',
              x: deadX,
              y: deadY,
              sourceId: player.id,
              sourceLabel: player.label,
              sourceTeam: 'red',
              bountyShutdown: deadRole === 'boss',
              killerStreak: Math.min(8, combo),
            });
            if (deadRole === 'boss') {
              cleared = true;
              clearAllDummies(roster);
              out.floats.push({
                x: deadX,
                y: deadY - 1.4,
                text: '★ 新骑授枪礼成!',
                color: 0xffe066,
                scaleMul: 1.48,
              });
              out.finished = 'win';
              out.finishReason = '新骑授枪试炼圆满礼成';
              return out;
            }
          }
        }
      }

      if (player.pveHookCast) {
        player.pveHookCast.remain -= dt;
        if (player.pveHookCast.remain <= 0) {
          player.pveHookCast = undefined;
        }
      }

      void applyHpLoss;
      return out;
    },

    snapshot(roster) {
      const markers: PveObjectiveMarker[] = [];
      let targetRemain = 0;

      for (let i = 1; i < roster.length; i += 1) {
        const b = roster[i];
        if (!b.inPlay) {
          continue;
        }
        if (
          (stepIdx === 0 && b.pveRole === 'strawDummy') ||
          (stepIdx === 1 && b.pveRole === 'drummer') ||
          (stepIdx === 2 && b.pveRole === 'minion') ||
          (stepIdx === 3 && b.pveRole === 'shield') ||
          (stepIdx === 4 && b.pveRole === 'heavyDummy') ||
          (stepIdx === 5 && b.pveRole === 'boss')
        ) {
          targetRemain += 1;
        }
      }

      const tutorialMeta = ((): PveTutorialHudState => {
        if (stepIdx === 0) {
          return {
            stepIndex: 0,
            totalSteps: 6,
            badge: '新手引导 1/6 · 鼠标控马',
            title: '移动鼠标牵引战马，长枪冲撞击碎草人靶',
            keySlot: 0,
            keyLabel: '鼠标',
            skillName: '控马冲刺',
            step1Text: '移动【鼠标光标】指向右侧草人靶桩（触屏拖摇杆）',
            step2Text: '战马自动朝鼠标加速奔袭，马头枪尖命中即可破敌！',
            subTip: '心法：枪尖命中正面才出伤害，保持直线助跑马速越高冲撞越猛',
            targetRemain,
            targetTotal: stepTargetTotal,
          };
        }
        if (stepIdx === 1) {
          return {
            stepIndex: 1,
            totalSteps: 6,
            badge: '新手引导 2/6 · 快捷键 [1] 钩矛',
            title: '前排重盾封路！用【1 · 钩矛】越盾把后排战鼓靶勾拉至面前斩碎',
            keySlot: 1,
            keyLabel: '1',
            skillName: '钩矛',
            step1Text: '按键盘 [1] 键开启【钩矛】窄束瞄准走廊',
            step2Text: '移动鼠标锁定盾墙后的【后排战鼓靶】，点击 [鼠标左键] 将其生擒拉过来！（右键取消）',
            subTip: '钩刺特质：钩矛可越过前排肉盾将后排高价值目标硬拽至自身枪尖前，方便顺手接连刺或盾冲',
            targetRemain,
            targetTotal: stepTargetTotal,
          };
        }
        if (stepIdx === 2) {
          return {
            stepIndex: 2,
            totalSteps: 6,
            badge: '新手引导 3/6 · 快捷键 [2] 连刺',
            title: '近身遭群敌围拢！用【2 · 连刺】宽扇面三连快枪横扫',
            keySlot: 2,
            keyLabel: '2',
            skillName: '连刺',
            step1Text: '按键盘 [2] 键开启【连刺】宽幅扇面',
            step2Text: '移动鼠标罩住近身轻甲靶群，点击 [鼠标左键] 刺出三连快枪！（右键取消）',
            subTip: '钩刺特质：马速未起或近身缠斗时，连刺无需助跑即可打出三段群伤与尾击眩晕',
            targetRemain,
            targetTotal: stepTargetTotal,
          };
        }
        if (stepIdx === 3) {
          return {
            stepIndex: 3,
            totalSteps: 6,
            badge: '新手引导 4/6 · 快捷键 [3] 盾冲',
            title: '正面塔盾挡道！用【3 · 盾冲】将其猛推撞爆火药桶',
            keySlot: 3,
            keyLabel: '3',
            skillName: '盾冲',
            step1Text: '按键盘 [3] 键开启【盾冲】冲刺箭头',
            step2Text: '移动鼠标对准【塔盾靶 → 火药桶】直线，点击 [鼠标左键] 猛推引爆！',
            subTip: '钩刺特质：盾冲可将强敌狠狠撞退至墙体或机关上，命中同时为自身披上护盾',
            targetRemain,
            targetTotal: stepTargetTotal,
          };
        }
        if (stepIdx === 4) {
          return {
            stepIndex: 4,
            totalSteps: 6,
            badge: '新手引导 5/6 · 常驻被动 [P] 蓄势弹射',
            title: '常速难破玄甲！大角度勒马回正自动触发【被动·蓄势弹射】破甲',
            keySlot: 4,
            keyLabel: '被动',
            skillName: '被动·蓄势弹射',
            step1Text: '将鼠标/摇杆向反方向大角度拉动约 0.35 秒触发勒马急刹（无需按键）',
            step2Text: '再立刻回正对准【重装玄甲靶】，战马自动爆发 10.6 速蓄势弹射一枪破甲！',
            subTip: '钩刺常驻被动：大角度勒马回正或拼枪压制获胜时自动弹射并开启主动撞重击窗，且返还钩矛冷却',
            targetRemain,
            targetTotal: stepTargetTotal,
          };
        }
        return {
          stepIndex: 5,
          totalSteps: 6,
          badge: '新手引导 6/6 · 快捷键 [4] 必杀技',
          title: '必杀能量已满！用【4 · 无畏冲锋】一枪贯穿整列敌阵',
          keySlot: 5,
          keyLabel: '4',
          skillName: '必杀·无畏冲锋',
          step1Text: '按键盘 [4] / 空格键（或点击右下大必杀）开启鎏金枪线瞄准',
          step2Text: '移动鼠标对准中轴整列敌阵，点击 [鼠标左键] 释放三步崩枪贯穿统领！',
          subTip: '必杀心法：战斗攒满 100 能量亮起金环即可按 4 释放，三步后撤蓄势后极速穿刺千军',
          targetRemain,
          targetTotal: stepTargetTotal,
        };
      })();

      const act = STEP_ACTS[stepIdx];
      return {
        chapterId: 'ch1_hook',
        chapterTitle: '新骑校场 · 钩刺五技引导',
        hero: 'hook',
        act,
        actIndex: 1,
        actBadge: tutorialMeta.badge,
        objectiveTitle: tutorialMeta.title,
        objectiveTone: stepIdx === 5 ? 'boss' : stepIdx >= 3 ? 'siege' : 'flag',
        objectiveCountText: `${Math.max(0, stepTargetTotal - targetRemain)} / ${stepTargetTotal}`,
        objectiveProgress: Math.max(0, stepTargetTotal - targetRemain),
        objectiveTarget: stepTargetTotal,
        hookTip: tutorialMeta.subTip,
        kills,
        combo,
        maxCombo,
        livesLeft: 3,
        maxLives: 3,
        gateX: MAP_WIDTH + 5,
        gateIntact: false,
        gateLocks: [],
        urgent: null,
        boss: null,
        markers,
        telegraphs: [],
        links: [],
        grade: 'S',
        cleared,
        tutorial: tutorialMeta,
      };
    },
  };
}

registerPveModeModule('pveTutorial', {
  timeLimitSec: PVE_TUTORIAL_TIME_LIMIT_SEC,
  createRoster: createPveTutorialRoster,
  createController: createPveTutorialController,
});
