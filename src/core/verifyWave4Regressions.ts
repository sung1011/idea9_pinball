import { applyHeroArchetype, createBallBody } from './ballBody';
import { pickQuakeAction } from './bot/botHeroActions';
import { computeHeroPersonalityAim } from './bot/botPersonality';
import {
  ALTAR_BELL_RAM_SHIFT,
  CONTROL_AFTERGLOW_SEC,
  CONTROL_POINT,
} from './constants';
import { createAltarEngine } from './match/altarEngine';
import { computeMatchStandings } from './match/standings';
import type { BountyFloatNotice, MatchEvent } from './match/types';
import { resetMatchFieldFx } from './matchFieldReset';
import { createSkillCaster } from './skillCaster';
import {
  EMPTY_COMBAT_TECHS,
  type CombatTechSnapshot,
  type HookTechId,
  type TechBranch,
} from './techIds';
import { MIRROR_ULT } from '../heroes/mirrorKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(`[verifyWave4Regressions] ${msg}`);
  }
}

function makeTech(id: HookTechId, branch: TechBranch): () => CombatTechSnapshot {
  return () => ({ ...EMPTY_COMBAT_TECHS, slots: { [id]: branch } });
}

function fireCast(
  slot: SkillSlot,
  aimX = 1,
  aimY = 0,
  pointer?: { x: number; y: number },
): ActionSample {
  return {
    aimX,
    aimY,
    hasAim: true,
    steerAim: true,
    skillPress: slot,
    confirmRelease: true,
    cancelAim: false,
    ...(pointer ? { pointerX: pointer.x, pointerY: pointer.y, hasPointer: true } : {}),
  };
}

const IDLE_SAMPLE: ActionSample = {
  aimX: 0,
  aimY: 0,
  hasAim: false,
  steerAim: false,
  skillPress: 0,
  confirmRelease: false,
  cancelAim: false,
};

/**
 * Wave 4 平衡与工程重构核心回归单测：
 * 1) 井绳必杀【蛛网漫天】5 线共享 0.9s 受击内冷（防中心交汇处同帧 5×34=170 叠伤回归）；
 * 2) 震锤 AI `pickQuakeAction` 在走位侧绕蓄势（~51°）时仍以预判敌骑直线释放技能；
 * 3) 镜卫必杀 2v2 多敌棱镜分光（0.78× 光束伤害 + 0.6× 友军折光），1v1 全额不受影响；
 * 4) 闪弧 1A 实战底盘侧闪落点赋予 24 点 / 1.5s 惊雷护体盾；
 * 5) 钩刺 1·钩矛破阵协同护盾（自身 10 点 + 7.5 格内友军 22 点，超距友军不获盾）；
 * 6) 无环拆解子模块 `createAltarEngine`（推车、掠阵余温、撞钟寸进与防连撞内冷）与 `computeMatchStandings`。
 */
export function verifyWave4Regressions(): void {
  resetMatchFieldFx();
  try {
    // ========== 1) 井绳必杀 5 根蛛网线共享受击内冷（防 5×34=170 同帧叠伤） ==========
    {
      resetMatchFieldFx();
      const well = createBallBody({
        x: 6,
        y: 7,
        vx: 0,
        vy: 0,
        facingX: 1,
        facingY: 0,
        color: 1,
        team: 'red',
        hero: 'well',
      });
      applyHeroArchetype(well, 'well', { resetHp: true });
      well.ultEnergy = 100;
      const foe = createBallBody({
        x: 10,
        y: 7,
        vx: 0,
        vy: 0,
        color: 2,
        team: 'blue',
        hero: 'nail',
      });
      applyHeroArchetype(foe, 'nail', { resetHp: true });
      const hpBefore = foe.hp;
      const roster = [well, foe];
      const caster = createSkillCaster('well');

      // 朝敌骑正中坐标 (10, 7) 展开 5 线蛛网，敌骑正位于 5 道线交汇圆心
      caster.handleInput(well, fireCast(5, 1, 0, { x: foe.x, y: foe.y }), roster);
      let openHits = 0;
      for (let i = 0; i < 40; i += 1) {
        const hits = caster.tick(well, 0.02, roster);
        openHits += hits.filter((h) => h.victimId === foe.id).length;
        if (openHits > 0) {
          break;
        }
      }
      const lostInitial = hpBefore - foe.hp;
      assert(
        openHits === 1 && lostInitial >= 24 && lostInitial <= 40,
        `井绳必杀圆心 5 线交汇处应仅吃 1 次 34 伤而非 5×34=170 叠伤（hits=${openHits}, lost=${lostInitial.toFixed(1)}）`,
      );

      // 0.9s 内冷期间继续滞留圆心不得触发额外伤害
      const hpAfterFirst = foe.hp;
      let midHits = 0;
      for (let i = 0; i < 20; i += 1) {
        foe.x = 10;
        foe.y = 7;
        midHits += caster.tick(well, 0.02, roster).filter((h) => h.victimId === foe.id).length;
      }
      assert(
        midHits === 0 && Math.abs(foe.hp - hpAfterFirst) < 1e-6,
        `井绳蛛网 0.9s 共享内冷期内不得叠伤（midHits=${midHits}, hpDelta=${(hpAfterFirst - foe.hp).toFixed(1)}）`,
      );

      // 渡过 0.9s 后应再次仅触发单次伤害
      let secondHits = 0;
      for (let i = 0; i < 35; i += 1) {
        foe.x = 10;
        foe.y = 7;
        secondHits += caster.tick(well, 0.02, roster).filter((h) => h.victimId === foe.id).length;
        if (secondHits > 0) {
          break;
        }
      }
      assert(
        secondHits === 1,
        `井绳蛛网内冷转好后应触发下一次单段伤害（secondHits=${secondHits}）`,
      );
    }

    // ========== 2) 震锤 AI 侧绕走位不拖偏技能瞄准 ==========
    {
      const quake = createBallBody({
        x: 8,
        y: 7,
        vx: 1,
        vy: 0,
        color: 1,
        team: 'red',
        hero: 'quake',
      });
      applyHeroArchetype(quake, 'quake', { resetHp: true });
      quake.gallopCharge = 0;
      const foe = createBallBody({
        x: 10.6,
        y: 7,
        vx: 0,
        vy: 0,
        color: 2,
        team: 'blue',
        hero: 'hook',
      });
      applyHeroArchetype(foe, 'hook', { resetHp: true });

      const steer = computeHeroPersonalityAim(quake, foe, null, [quake, foe], 1, 0, 2.6, [0, 0, 0, 0]);
      assert(
        Math.abs(steer.y) > 0.35,
        `震锤未蓄满奔袭近敌时走位应保留侧绕蓄势特征（steer=(${steer.x.toFixed(2)}, ${steer.y.toFixed(2)})）`,
      );

      const act = pickQuakeAction(quake, foe, 2.6, [0, 0, 0, 0], steer.x, steer.y, foe.x, foe.y);
      assert(act !== null && act.skillPress > 0, '震锤近身冷却就绪应释放技能');
      const dot = act.aimX * 1 + act.aimY * 0;
      assert(
        dot > 0.98,
        `震锤技能瞄准应直指预判敌骑而非沿用 51° 侧绕走位（aim=(${act.aimX.toFixed(2)}, ${act.aimY.toFixed(2)}), dot=${dot.toFixed(3)}）`,
      );
    }

    // ========== 3) 镜卫必杀 2v2 多敌棱镜分光（0.78×）与友军折光（0.6×） ==========
    {
      // 1v1 场景：单体全额伤害
      resetMatchFieldFx();
      const mirror1 = createBallBody({ x: 9, y: 7, color: 1, team: 'red', hero: 'mirror' });
      applyHeroArchetype(mirror1, 'mirror', { resetHp: true });
      mirror1.ultEnergy = 100;
      mirror1.mirrorLedger = 0;
      const foeSolo = createBallBody({ x: 12, y: 7, color: 2, team: 'blue', hero: 'hook' });
      applyHeroArchetype(foeSolo, 'hook', { resetHp: true });
      const hpSoloBefore = foeSolo.hp;
      const caster1 = createSkillCaster('mirror');
      caster1.handleInput(mirror1, fireCast(5, 1, 0), [mirror1, foeSolo]);
      for (let i = 0; i < 30; i += 1) {
        caster1.tick(mirror1, 0.02, [mirror1, foeSolo]);
        if (foeSolo.hp < hpSoloBefore) {
          break;
        }
      }
      const dmg1v1 = hpSoloBefore - foeSolo.hp;
      assert(dmg1v1 > 30, `镜卫 1v1 必杀应命中造成全额光束伤（dmg1v1=${dmg1v1.toFixed(1)}）`);

      // 2v2 场景：2 敌骑同时在光束范围内 → 0.78× 分光；友军折光取 0.6× 时长
      resetMatchFieldFx();
      const mirror2 = createBallBody({ x: 9, y: 7, color: 1, team: 'red', hero: 'mirror' });
      applyHeroArchetype(mirror2, 'mirror', { resetHp: true });
      mirror2.ultEnergy = 100;
      mirror2.mirrorLedger = 0;
      const ally = createBallBody({ x: 7.5, y: 7, color: 1, team: 'red', hero: 'hook' });
      applyHeroArchetype(ally, 'hook', { resetHp: true });
      const foeA = createBallBody({ x: 12, y: 6.4, color: 2, team: 'blue', hero: 'hook' });
      const foeB = createBallBody({ x: 12, y: 7.6, color: 2, team: 'blue', hero: 'hook' });
      applyHeroArchetype(foeA, 'hook', { resetHp: true });
      applyHeroArchetype(foeB, 'hook', { resetHp: true });
      const hpABefore = foeA.hp;
      const roster2 = [mirror2, ally, foeA, foeB];
      const caster2 = createSkillCaster('mirror');
      caster2.handleInput(mirror2, fireCast(5, 1, 0), roster2);
      for (let i = 0; i < 30; i += 1) {
        caster2.tick(mirror2, 0.02, roster2);
        if (foeA.hp < hpABefore) {
          break;
        }
      }
      const dmg2v2 = hpABefore - foeA.hp;
      const ratio = dmg2v2 / dmg1v1;
      assert(
        Math.abs(ratio - 0.78) < 0.025,
        `镜卫 2v2 同时照射 2 敌骑应触发 0.78× 棱镜分光（ratio=${ratio.toFixed(3)}, 1v1=${dmg1v1.toFixed(1)}, 2v2=${dmg2v2.toFixed(1)}）`,
      );
      const expectedAllyRefract = MIRROR_ULT.refractDuration * 0.6;
      assert(
        Math.abs(ally.refractRemain - expectedAllyRefract) < 0.08,
        `镜卫 2v2 必杀友军折光持续应按 0.6× 缩放（got=${ally.refractRemain.toFixed(2)}, expect=${expectedAllyRefract.toFixed(2)}）`,
      );
    }

    // ========== 4) 闪弧 1A 侧闪落点惊雷护体盾（24 点 / 1.5s） ==========
    {
      resetMatchFieldFx();
      const arc = createBallBody({ x: 8, y: 7, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'arc' });
      applyHeroArchetype(arc, 'arc', { resetHp: true });
      const foe = createBallBody({ x: 11.8, y: 7, facingX: 1, facingY: 0, color: 2, team: 'blue', hero: 'hook' });
      applyHeroArchetype(foe, 'hook', { resetHp: true });
      const roster = [arc, foe];
      const caster = createSkillCaster('arc', { techs: makeTech('arcStep', 'a') });
      caster.handleInput(arc, fireCast(1, 1, 0), roster);
      for (let i = 0; i < 30; i += 1) {
        caster.tick(arc, 0.02, roster);
        if (arc.quakeShieldHp > 0) {
          break;
        }
      }
      assert(
        arc.quakeShieldHp >= 23.9 && arc.quakeShieldRemain >= 1.4,
        `闪弧 1A 实战侧闪绕背应获得 24 点/1.5s 惊雷护体盾（shield=${arc.quakeShieldHp.toFixed(1)}, rem=${arc.quakeShieldRemain.toFixed(2)}）`,
      );
    }

    // ========== 5) 钩刺 1·钩矛破阵协同护盾（近友 22 点 + 自身 10 点，远友 0 点） ==========
    {
      resetMatchFieldFx();
      const hook = createBallBody({ x: 8, y: 7, facingX: 1, facingY: 0, color: 1, team: 'red', hero: 'hook' });
      applyHeroArchetype(hook, 'hook', { resetHp: true });
      const nearAlly = createBallBody({ x: 5, y: 7, color: 1, team: 'red', hero: 'gale' });
      const farAlly = createBallBody({ x: 0.2, y: 1, color: 1, team: 'red', hero: 'prism' });
      const foe = createBallBody({ x: 12.2, y: 7, color: 2, team: 'blue', hero: 'quake' });
      applyHeroArchetype(nearAlly, 'gale', { resetHp: true });
      applyHeroArchetype(farAlly, 'prism', { resetHp: true });
      applyHeroArchetype(foe, 'quake', { resetHp: true });
      const roster = [hook, nearAlly, farAlly, foe];
      const caster = createSkillCaster('hook');
      caster.handleInput(hook, fireCast(1, 1, 0), roster);
      for (let i = 0; i < 35; i += 1) {
        caster.handleInput(hook, IDLE_SAMPLE, roster);
        caster.tick(hook, 0.02, roster);
        if (hook.quakeShieldHp > 0) {
          break;
        }
      }
      assert(
        hook.quakeShieldHp >= 9.9 && nearAlly.quakeShieldHp >= 21.9 && farAlly.quakeShieldHp === 0,
        `钩刺钩矛命中应给自身 10 盾、7.5 格内友军 22 盾、超距友军 0 盾（self=${hook.quakeShieldHp}, near=${nearAlly.quakeShieldHp}, far=${farAlly.quakeShieldHp}）`,
      );
    }

    // ========== 6) 无环子模块 createAltarEngine 与 computeMatchStandings ==========
    {
      const altar = createAltarEngine();
      const red = createBallBody({
        x: CONTROL_POINT.x,
        y: CONTROL_POINT.y + 1.1,
        color: 1,
        team: 'red',
        hero: 'hook',
        label: '红一',
      });
      const blue = createBallBody({
        x: 18,
        y: 12,
        color: 2,
        team: 'blue',
        hero: 'quake',
        label: '蓝一',
      });
      const balls = [red, blue];
      const floats: BountyFloatNotice[] = [];
      const events: MatchEvent[] = [];
      let synced = 0;
      const hooks = {
        balls,
        mode: 'controlPoint' as const,
        phase: 'playing' as const,
        suddenDeath: false,
        bountyFloats: floats,
        pushEvent: (ev: MatchEvent) => {
          events.push(ev);
        },
        syncAltarScores: () => {
          synced += 1;
        },
        tryFinishByAltar: () => false,
      };

      // 红骑入圈推进圣坛
      altar.tickMidpoint(0.5, [], hooks);
      const afterPushX = altar.getX();
      assert(
        afterPushX > CONTROL_POINT.x + 0.05 && altar.getHold() === 'red' && !altar.isAfterglow() && synced > 0,
        `红骑占圈应推动圣坛右移（x=${afterPushX.toFixed(3)}, hold=${altar.getHold()}）`,
      );

      // 红骑离圈触发掠阵余温，衰减超时后回归 none
      red.x = 1.5;
      red.y = 1.5;
      altar.tickMidpoint(0.2, [], hooks);
      assert(
        altar.getHold() === 'red' && altar.isAfterglow(),
        `红骑刚离开圣坛圈时应维持掠阵余温（hold=${altar.getHold()}, afterglow=${altar.isAfterglow()}）`,
      );
      altar.tickMidpoint(CONTROL_AFTERGLOW_SEC + 0.3, [], hooks);
      assert(
        altar.getHold() === 'none' && !altar.isAfterglow(),
        `掠阵余温超时后应归零（hold=${altar.getHold()}, afterglow=${altar.isAfterglow()}）`,
      );

      // 撞钟寸进脉冲 + 防连撞内冷
      red.x = altar.getX();
      red.y = CONTROL_POINT.y + 1.1;
      const beforeRamX = altar.getX();
      altar.tickMidpoint(0.016, [red.id], hooks);
      const afterRamX = altar.getX();
      assert(
        afterRamX >= beforeRamX + ALTAR_BELL_RAM_SHIFT - 0.01 &&
          floats.some((f) => f.text.includes('撞钟寸进')) &&
          events.length >= 1,
        `撞钟寸进应瞬推圣坛并产生飘字与播报（delta=${(afterRamX - beforeRamX).toFixed(3)}）`,
      );
      const floatCountBeforeSecondRam = floats.length;
      altar.tickMidpoint(0.016, [red.id], hooks);
      assert(
        floats.length === floatCountBeforeSecondRam,
        '撞钟寸进处于内冷期间不得连续两帧重复触发',
      );

      // computeMatchStandings 四阵营排序（按分数 > 击倒 > 剩余血量）
      const tRed = createBallBody({ x: 4, y: 4, color: 1, team: 'red', hero: 'hook' });
      const tBlue = createBallBody({ x: 8, y: 4, color: 2, team: 'blue', hero: 'nail' });
      const tGold = createBallBody({ x: 12, y: 4, color: 3, team: 'gold', hero: 'arc' });
      const tJade = createBallBody({ x: 16, y: 4, color: 4, team: 'jade', hero: 'well' });
      tGold.hp = 120;
      tJade.hp = 260;
      const standings = computeMatchStandings({
        balls: [tRed, tBlue, tGold, tJade],
        mode: 'fourTeams',
        elapsedSec: 20,
        teamScores: {
          red: 30,
          blue: 50,
          gold: 50,
          jade: 50,
          purple: 0,
          orange: 0,
          cyan: 0,
          silver: 0,
        },
        teamKills: {
          red: 2,
          blue: 4,
          gold: 3,
          jade: 3,
          purple: 0,
          orange: 0,
          cyan: 0,
          silver: 0,
        },
        teamHp: (team) =>
          [tRed, tBlue, tGold, tJade].find((b) => b.team === team)?.hp ?? 0,
        getRally: () => {
          throw new Error('unexpected rally call');
        },
        getPinball: () => {
          throw new Error('unexpected pinball call');
        },
        getRingTilt: () => {
          throw new Error('unexpected ringTilt call');
        },
        getBombTag: () => {
          throw new Error('unexpected bombTag call');
        },
        getRoyale: () => {
          throw new Error('unexpected royale call');
        },
      });
      const order = standings.map((s) => s.team).join(',');
      assert(
        order === 'blue,jade,gold,red',
        `四阵营排位应严格按 分数→击倒→血量 排序（got=${order}）`,
      );
    }
  } finally {
    resetMatchFieldFx();
  }
}
