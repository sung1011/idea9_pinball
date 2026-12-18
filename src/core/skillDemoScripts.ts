import { setLargeArenaEnabled } from './arenaBounds';
import { createBallBody, type BallBody } from './ballBody';
import { resolveHitAttackKind, type CollisionHit } from './collisionDamage';
import {
  floatsFromHits,
  floatsFromShield,
  takeHealFloats,
  type CombatFloatEvent,
  type HealPulse,
} from './combatFloat';
import { CONTROL_POINT, MAP_HEIGHT, MAP_WIDTH, MAX_HP } from './constants';
import { takeHookPullTags } from './hookSkillFx';
import { takeHookShieldGrants } from './hookShield';
import { takeShieldAbsorbs } from './hpLoss';
import { resetMatchFieldFx } from './matchFieldReset';
import type { KnockoutNotice } from './matchSession';
import { stepPhysics } from './physicsStep';
import { setStake } from './ropeStakes';
import { launchGaleBoomerang } from './galeFields';
import { listPrismBoards, listPrismShuttles } from './prismFields';
import { isInEnemyTrap } from './trapZones';
import { stepWarhorseGait } from './warhorseGait';
import {
  setArenaPillarsEnabled,
  setEightKillPostsEnabled,
  setRoyalPoloPostsEnabled,
} from './wallBounce';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot } from './techIds';
import { TEAM_META } from './teamMeta';
import { ULT_ENERGY_MAX } from './ultEnergy';
import type { HeroId } from '../heroes/heroIds';
import { WELL_STAKE } from '../heroes/wellKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createPlayerControl } from '../input/playerControl';
import { DEFAULT_ROSTER_SKILL_SLOT, KNIGHT_ROSTER_SKILL_ORDER } from './skillDemoMeta';
export { DEFAULT_ROSTER_SKILL_SLOT, KNIGHT_ROSTER_SKILL_ORDER };

type DummyMotion = 'hold' | 'chargeCaster' | 'chargeAfterCast' | 'fleeAfterTrap' | 'escortRight';

type ActorSetup = {
  dx: number;
  dy: number;
  vx?: number;
  vy?: number;
  facingX?: number;
  facingY?: number;
  hp?: number;
  maxHp?: number;
  team?: 'red' | 'blue';
  hero?: HeroId;
  motion?: DummyMotion;
  motionStartSec?: number;
  mirrorLedger?: number;
};

export type SkillDemoSpec = {
  caption: string;
  durationSec: number;
  anchorX?: number;
  anchorY?: number;
  spanW?: number;
  spanH?: number;
  aimAtSec?: number;
  releaseAtSec?: number;
  recastAtSec?: number;
  /** 起手释放前施法者驻马原地瞄准，避免未施法先滑入目标身位 */
  casterHoldBeforeRelease?: boolean;
  /** 远程/阵地型技能释放完毕后施法者驻马观摩，避免冲进沉磁井/囚环/天罗阵把木桩撞出圈外 */
  casterHoldAfterRelease?: boolean;
  caster: ActorSetup;
  dummy1: ActorSetup;
  dummy2?: ActorSetup;
  /** 指向型技能（沉磁井 / 囚环 / 索桩 / 天罗绞杀等）落点相对锚点偏移，未设则指向 dummy1 */
  pointerOffset?: { dx: number; dy: number };
  /** 释放后施法者骑乘追击朝向：默认追向 dummy1，也可固定朝向 */
  postAimDir?: { x: number; y: number } | 'dummy1' | 'ally';
  /** 井绳双心索爆 / 绊马回索演示预置索桩偏移 */
  presetStakeOffset?: { dx: number; dy: number };
  /** 疾岚燕返演示预置空中回旋镰 */
  presetGaleBoomerang?: boolean;
};

const CX = CONTROL_POINT.x;
const CY = CONTROL_POINT.y;
const RIGHT_WALL_ANCHOR_X = MAP_WIDTH - 6.8;

export const SKILL_DEMO_SPECS: Readonly<Record<HeroId, Readonly<Record<SkillSlot, SkillDemoSpec>>>> = {
  hook: {
    5: {
      caption: '三步后退蓄威 · 沿枪线高速贯穿破阵',
      durationSec: 4.3,
      spanW: 15.6,
      spanH: 9.2,
      aimAtSec: 0.1,
      releaseAtSec: 0.28,
      casterHoldBeforeRelease: true,
      caster: { dx: -0.6, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.85, dy: -0.58, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 130, maxHp: 130 },
      dummy2: { dx: 3.75, dy: 0.25, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 130, maxHp: 130 },
      postAimDir: { x: 1, y: 0 },
    },
    1: {
      caption: '窄束远距狙钩 · 将敌骑生擒猛拽至枪尖前追刺',
      durationSec: 3.4,
      spanW: 15.8,
      spanH: 8.8,
      releaseAtSec: 0.52,
      casterHoldBeforeRelease: true,
      caster: { dx: -4.2, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 3.6, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 130, maxHp: 130 },
    },
    2: {
      caption: '枪尖迅猛三连刺 · 末刺附带硬直眩晕',
      durationSec: 3.3,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -1.25, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.05, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    3: {
      caption: '举盾突进撞击 · 强力震退并开主动撞窗',
      durationSec: 3.3,
      casterHoldBeforeRelease: true,
      caster: { dx: -2.2, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.25, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 130, maxHp: 130 },
    },
    4: {
      caption: '勒马急停蓄力 · 爆发极速冲锋破敌',
      durationSec: 3.5,
      aimAtSec: 0.08,
      releaseAtSec: 0.24,
      caster: { dx: -3.6, dy: 0, vx: 6.2, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.9, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 130, maxHp: 130 },
      dummy2: {
        dx: -2.7,
        dy: 1.1,
        vx: 4.2,
        vy: 0,
        facingX: 1,
        facingY: 0,
        team: 'red',
        hero: 'nail',
        motion: 'escortRight',
      },
    },
  },
  ring: {
    5: {
      caption: '召唤沉磁井向心强吸 3 秒 · 聚敌引爆超新星',
      durationSec: 4.5,
      spanW: 16.4,
      spanH: 9.8,
      aimAtSec: 0.08,
      releaseAtSec: 0.22,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      pointerOffset: { dx: 1.55, dy: 0 },
      caster: { dx: -4.25, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: -0.15, dy: -2.15, vx: 0, vy: 0, facingX: 1, facingY: 0.6, hp: 140, maxHp: 140 },
      dummy2: { dx: 3.25, dy: 2.15, vx: 0, vy: 0, facingX: -1, facingY: -0.6, hp: 140, maxHp: 140 },
    },
    1: {
      caption: '开场磁震爆发 · 随身辉环持续灼伤减速',
      durationSec: 3.7,
      casterHoldBeforeRelease: true,
      caster: { dx: -1.15, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.05, dy: -0.5, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
      dummy2: { dx: 1.3, dy: 0.95, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    2: {
      caption: '扇形斥波震飞 · 轰敌撞墙追加壁震重伤',
      durationSec: 3.3,
      anchorX: RIGHT_WALL_ANCHOR_X,
      anchorY: CY,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: 0.8, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 3.3, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    3: {
      caption: '贴壁充能超导态 · 二段弹射极速磁暴冲撞',
      durationSec: 3.6,
      anchorX: CX,
      anchorY: 4.5,
      aimAtSec: 0.08,
      releaseAtSec: 0.22,
      recastAtSec: 0.98,
      caster: { dx: -3.2, dy: -3.2, vx: 6.4, vy: -1.2, facingX: 1, facingY: -0.2 },
      dummy1: { dx: 2.1, dy: 0.2, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    4: {
      caption: '点地布设电磁囚环 · 封死走位撞环连续电震',
      durationSec: 3.9,
      aimAtSec: 0.1,
      releaseAtSec: 0.28,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      pointerOffset: { dx: 1.05, dy: 0 },
      caster: { dx: -2.65, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: {
        dx: 1.05,
        dy: 0,
        vx: 0,
        vy: 0,
        facingX: 1,
        facingY: 0.25,
        hp: 140,
        maxHp: 140,
        motion: 'fleeAfterTrap',
        motionStartSec: 0.72,
      },
    },
  },
  nail: {
    5: {
      caption: '重锤撼地大范围定锚 · 自身披挂铁壁减伤',
      durationSec: 3.5,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -0.8, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.75, dy: -0.95, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
      dummy2: { dx: 1.65, dy: 1.05, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    1: {
      caption: '披甲震退抗伤减免 60% · 迎敌碎甲迸发铁雨重伤',
      durationSec: 3.6,
      aimAtSec: 0.06,
      releaseAtSec: 0.18,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -1.35, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0, hp: 82, maxHp: MAX_HP },
      dummy1: {
        dx: 2.35,
        dy: -0.12,
        vx: -5.8,
        vy: 0,
        facingX: -1,
        facingY: 0,
        hp: 150,
        maxHp: 150,
        motion: 'chargeCaster',
      },
      dummy2: { dx: 0.55, dy: 0.95, vx: 0, vy: 0, facingX: 1, facingY: 0, hp: 150, maxHp: 150 },
    },
    2: {
      caption: '架盾迎击冲锋敌骑 · 弹反震退高额反伤',
      durationSec: 3.4,
      aimAtSec: 0.06,
      releaseAtSec: 0.18,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -1.3, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: {
        dx: 2.7,
        dy: 0,
        vx: -7.2,
        vy: 0,
        facingX: -1,
        facingY: 0,
        hp: 140,
        maxHp: 140,
        motion: 'chargeCaster',
      },
    },
    3: {
      caption: '压甲短距迅猛顶冲 · 重创敌骑开主动撞窗',
      durationSec: 3.3,
      casterHoldBeforeRelease: true,
      caster: { dx: -1.85, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 0.85, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    4: {
      caption: '投掷重锚钉地定身 · 追刺触发破锚重伤',
      durationSec: 3.7,
      casterHoldBeforeRelease: true,
      caster: { dx: -2.6, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.15, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 150, maxHp: 150 },
    },
  },
  chain: {
    5: {
      caption: '圣庭裁决平衡血线 · 重创满血敌骑并回血护友',
      durationSec: 3.5,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -1.0, dy: -0.2, vx: 0, vy: 0, facingX: 1, facingY: 0, hp: 46, maxHp: MAX_HP },
      dummy1: { dx: 1.55, dy: -0.1, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 100, maxHp: 100 },
      dummy2: {
        dx: -1.45,
        dy: 1.5,
        vx: 0,
        vy: 0,
        facingX: 1,
        facingY: 0,
        hp: 40,
        maxHp: MAX_HP,
        team: 'red',
        hero: 'hook',
        motion: 'hold',
      },
    },
    1: {
      caption: '圣链连友持续治疗提速 · 连敌灼烧汲取生命',
      durationSec: 3.9,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -2.2, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0, hp: 66, maxHp: MAX_HP },
      dummy1: { dx: 1.4, dy: 0.36, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
      dummy2: {
        dx: 1.1,
        dy: -0.34,
        vx: 0,
        vy: 0,
        facingX: 1,
        facingY: 0,
        hp: 42,
        maxHp: MAX_HP,
        team: 'red',
        hero: 'hook',
        motion: 'hold',
      },
    },
    2: {
      caption: '盾脉粘敌持续汲血减伤 · 期满爆裂脉冲震退',
      durationSec: 4.1,
      aimAtSec: 0.08,
      releaseAtSec: 0.24,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -1.8, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0, hp: 64, maxHp: MAX_HP },
      dummy1: { dx: 1.35, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 150, maxHp: 150 },
    },
    3: {
      caption: '远距圣链重创拽敌 · 拉入近身开启撞窗',
      durationSec: 3.4,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -2.9, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 2.35, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    4: {
      caption: '破魔圣环范围重创 · 断敌冲势并沉默 2.5 秒',
      durationSec: 3.5,
      aimAtSec: 0.08,
      releaseAtSec: 0.24,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -1.1, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: {
        dx: 1.85,
        dy: -0.95,
        vx: -4.5,
        vy: 0.4,
        facingX: -1,
        facingY: 0,
        hp: 140,
        maxHp: 140,
        motion: 'chargeCaster',
      },
      dummy2: {
        dx: 2.05,
        dy: 1.05,
        vx: -4.2,
        vy: -0.4,
        facingX: -1,
        facingY: 0,
        hp: 140,
        maxHp: 140,
        motion: 'chargeCaster',
      },
    },
  },
  arc: {
    5: {
      caption: '化身千雷残影 · 三段瞬移连斩并引爆回印',
      durationSec: 3.7,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -2.6, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.15, dy: -0.95, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 145, maxHp: 145 },
      dummy2: { dx: 2.15, dy: 0.95, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 145, maxHp: 145 },
    },
    1: {
      caption: '锁定敌骑瞬闪绕背 · 背刺伤敌并开主动撞窗',
      durationSec: 3.3,
      casterHoldBeforeRelease: true,
      caster: { dx: -2.4, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 0.85, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    2: {
      caption: '重置枪尖突进淬毒 · 下次刺击爆发高额毒伤',
      durationSec: 3.3,
      aimAtSec: 0.06,
      releaseAtSec: 0.2,
      caster: { dx: -2.75, dy: 0, vx: 4.6, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.25, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    3: {
      caption: '落雷挂印 · 衔接枪尖刺击引爆二段惊雷',
      durationSec: 3.6,
      casterHoldBeforeRelease: true,
      caster: { dx: -2.45, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.25, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 145, maxHp: 145 },
    },
    4: {
      caption: '化为无碰撞雷影 · 穿透敌躯连续闪斩提速',
      durationSec: 3.5,
      aimAtSec: 0.06,
      releaseAtSec: 0.16,
      caster: { dx: -3.3, dy: 0, vx: 6.8, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: -0.85, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
      dummy2: { dx: 1.35, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
      postAimDir: { x: 1, y: 0 },
    },
  },
  well: {
    5: {
      caption: '立桩拉出五道天罗绊马蛛网 · 敌骑触线即遭重创定身',
      durationSec: 4.2,
      spanW: 16.2,
      spanH: 9.6,
      aimAtSec: 0.08,
      releaseAtSec: 0.24,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      pointerOffset: { dx: 1.55, dy: 0 },
      caster: { dx: -4.2, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: -1.1, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0, hp: 145, maxHp: 145 },
      dummy2: { dx: 0.78, dy: -2.38, vx: 0, vy: 0, facingX: -1, facingY: 0.5, hp: 145, maxHp: 145 },
    },
    1: {
      caption: '自身与索桩双心共振 · 连续四轮绳阵爆破',
      durationSec: 3.8,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      presetStakeOffset: { dx: 2.05, dy: 0 },
      caster: { dx: -0.95, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 0.55, dy: -0.35, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 160, maxHp: 160 },
      dummy2: { dx: 2.2, dy: 0.85, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 160, maxHp: 160 },
    },
    2: {
      caption: '锁定敌骑瞬间换位 · 重创目标并开主动撞窗',
      durationSec: 3.3,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -2.3, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.9, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    3: {
      caption: '砸地立起木刺索桩 · 震退并反伤撞桩敌骑',
      durationSec: 3.5,
      aimAtSec: 0.08,
      releaseAtSec: 0.24,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      pointerOffset: { dx: 0.7, dy: 0 },
      caster: { dx: -2.5, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: {
        dx: 1.55,
        dy: 0,
        vx: 0,
        vy: 0,
        facingX: -1,
        facingY: 0,
        hp: 140,
        maxHp: 140,
        motion: 'chargeAfterCast',
        motionStartSec: 0.75,
      },
    },
    4: {
      caption: '绷紧桩间绊马索 · 线上重创敌骑并定身 2 秒',
      durationSec: 3.5,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      presetStakeOffset: { dx: 2.6, dy: -1.3 },
      caster: { dx: -2.2, dy: 1.1, vx: 0, vy: 0, facingX: 1, facingY: -0.5 },
      dummy1: { dx: 0.2, dy: -0.1, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
  },
  mirror: {
    5: {
      caption: '护佑友军折光减伤 · 全敌齐射账本增幅棱光',
      durationSec: 3.5,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -2.3, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0, mirrorLedger: 36 },
      dummy1: { dx: 2.0, dy: -1.0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
      dummy2: {
        dx: -1.1,
        dy: 1.4,
        vx: 0,
        vy: 0,
        facingX: 1,
        facingY: 0,
        team: 'red',
        hero: 'hook',
        motion: 'hold',
      },
    },
    1: {
      caption: '圣镜折光减半承伤记账 · 期满迸发棱镜回闪',
      durationSec: 3.8,
      aimAtSec: 0.06,
      releaseAtSec: 0.18,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -1.1, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: {
        dx: 2.2,
        dy: 0,
        vx: -6.2,
        vy: 0,
        facingX: -1,
        facingY: 0,
        hp: 140,
        maxHp: 140,
        motion: 'chargeCaster',
      },
    },
    2: {
      caption: '倾泻账本能量 · 轰出高额圣镜反照光束',
      durationSec: 3.3,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -2.7, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0, mirrorLedger: 40 },
      dummy1: { dx: 1.9, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    3: {
      caption: '注能裂镜范围溅射 · 命中敌骑汲取回复生命',
      durationSec: 3.4,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -0.8, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0, hp: 72, maxHp: MAX_HP },
      dummy1: { dx: 1.35, dy: -0.85, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
      dummy2: { dx: 1.25, dy: 0.95, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    4: {
      caption: '身前立起宽幅圣镜壁 · 震伤撞壁来敌并记入账本',
      durationSec: 3.6,
      aimAtSec: 0.06,
      releaseAtSec: 0.18,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -2.1, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: {
        dx: 2.3,
        dy: 0,
        vx: -6.6,
        vy: 0,
        facingX: -1,
        facingY: 0,
        hp: 140,
        maxHp: 140,
        motion: 'chargeCaster',
      },
    },
  },
  quake: {
    5: {
      caption: '重锤陨星狂飙顶推 · 轰敌撞墙触发碎壁巨震与眩晕',
      durationSec: 3.7,
      anchorX: RIGHT_WALL_ANCHOR_X,
      anchorY: CY,
      spanW: 15.4,
      spanH: 9.2,
      casterHoldBeforeRelease: true,
      caster: { dx: -1.8, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.4, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 160, maxHp: 160 },
    },
    1: {
      caption: '借战马高速动量宽扇横扫 · 重锤抽飞来敌',
      durationSec: 3.3,
      aimAtSec: 0.06,
      releaseAtSec: 0.18,
      caster: { dx: -2.3, dy: 0, vx: 7.4, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 0.75, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    2: {
      caption: '砸出岩裂震波减速 · 触壁迸发大范围碎石余震',
      durationSec: 3.5,
      anchorX: RIGHT_WALL_ANCHOR_X,
      anchorY: CY,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -0.2, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 3.6, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 150, maxHp: 150 },
    },
    3: {
      caption: '策犀腾空跨越跳劈 · 落地重踏震晕周围敌骑',
      durationSec: 3.5,
      aimAtSec: 0.08,
      releaseAtSec: 0.24,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -2.5, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.9, dy: -0.35, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
      dummy2: { dx: 2.2, dy: 0.75, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    4: {
      caption: '战吼震退披挂 40 护盾 · 满速冲刺触发贯甲重击',
      durationSec: 3.5,
      casterHoldBeforeRelease: true,
      caster: { dx: -1.25, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 0.85, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 150, maxHp: 150 },
    },
  },
  gale: {
    5: {
      caption: '唤起飓风眼与三柄环身风镰 · 高速切割终结齐射',
      durationSec: 4.3,
      spanW: 15.2,
      spanH: 9.2,
      aimAtSec: 0.08,
      releaseAtSec: 0.24,
      casterHoldBeforeRelease: true,
      caster: { dx: -2.0, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 0.9, dy: -1.0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 160, maxHp: 160 },
      dummy2: { dx: 1.7, dy: 0.95, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 160, maxHp: 160 },
    },
    1: {
      caption: '投出回旋巨镰去回双斩 · 拽敌并骑马接刀提速',
      durationSec: 3.7,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -2.9, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.65, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 145, maxHp: 145 },
    },
    2: {
      caption: '铺开青岚顺风滑轨 · 我方破限飙速敌受逆风割裂',
      durationSec: 3.5,
      aimAtSec: 0.08,
      releaseAtSec: 0.22,
      caster: { dx: -3.5, dy: 0, vx: 4.2, vy: 0, facingX: 1, facingY: 0 },
      dummy1: {
        dx: 1.7,
        dy: 0,
        vx: -4.2,
        vy: 0,
        facingX: -1,
        facingY: 0,
        hp: 140,
        maxHp: 140,
        motion: 'chargeCaster',
      },
      postAimDir: { x: 1, y: 0 },
    },
    3: {
      caption: '瞬跃至飞行旋镰位置 · 落地挥出大范围青岚环斩',
      durationSec: 3.3,
      aimAtSec: 0.14,
      releaseAtSec: 0.34,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      presetGaleBoomerang: true,
      caster: { dx: -2.8, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.6, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 140, maxHp: 140 },
    },
    4: {
      caption: '释放游走龙卷风眼 · 持续割裂并偏转敌骑冲锋线',
      durationSec: 3.8,
      aimAtSec: 0.08,
      releaseAtSec: 0.24,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -2.8, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 0.9, dy: -0.18, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 145, maxHp: 145 },
      dummy2: {
        dx: 2.35,
        dy: 0.22,
        vx: 0,
        vy: 0,
        facingX: -1,
        facingY: 0,
        hp: 145,
        maxHp: 145,
        motion: 'chargeAfterCast',
        motionStartSec: 0.55,
      },
    },
  },
  prism: {
    5: {
      caption: '化身极速星轨彗星穿透群敌 · 每次撞壁自动折射追踪敌骑',
      durationSec: 4.1,
      anchorX: RIGHT_WALL_ANCHOR_X,
      anchorY: CY,
      spanW: 15.6,
      spanH: 9.4,
      aimAtSec: 0.08,
      releaseAtSec: 0.22,
      casterHoldBeforeRelease: true,
      caster: { dx: -0.2, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 2.6, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 160, maxHp: 160 },
      dummy2: { dx: 1.4, dy: -2.4, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 160, maxHp: 160 },
    },
    1: {
      caption: '发射墙板镜面折返飞梭 · 穿敌撞壁折返打出二段星棱伤害',
      durationSec: 3.4,
      anchorX: RIGHT_WALL_ANCHOR_X,
      anchorY: CY,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -0.6, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 3.1, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 150, maxHp: 150 },
    },
    2: {
      caption: '射出锁舵星镖定死敌骑转向 · 逼其失控直线冲撞边墙',
      durationSec: 3.4,
      anchorX: RIGHT_WALL_ANCHOR_X,
      anchorY: CY,
      aimAtSec: 0.06,
      releaseAtSec: 0.2,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      caster: { dx: -0.8, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: {
        dx: 2.9,
        dy: 0,
        vx: 4.2,
        vy: 0,
        facingX: 1,
        facingY: 0,
        hp: 150,
        maxHp: 150,
        motion: 'escortRight',
      },
    },
    3: {
      caption: '身前架设实体弹力斜板 · 1.25倍镜面弹飞来袭敌骑',
      durationSec: 3.5,
      aimAtSec: 0.06,
      releaseAtSec: 0.18,
      casterHoldBeforeRelease: true,
      casterHoldAfterRelease: true,
      pointerOffset: { dx: 0.1, dy: 0 },
      caster: { dx: -2.2, dy: 0, vx: 0, vy: 0, facingX: 1, facingY: 0 },
      dummy1: {
        dx: 2.3,
        dy: 0,
        vx: -6.2,
        vy: 0,
        facingX: -1,
        facingY: 0,
        hp: 140,
        maxHp: 140,
        motion: 'chargeCaster',
      },
    },
    4: {
      caption: '弹壁不掉速并蓄满星棱层数 · 下次枪刺迸发高额增伤',
      durationSec: 3.3,
      aimAtSec: 0.06,
      releaseAtSec: 0.22,
      caster: { dx: -2.6, dy: 0, vx: 5.5, vy: 0, facingX: 1, facingY: 0 },
      dummy1: { dx: 1.5, dy: 0, vx: 0, vy: 0, facingX: -1, facingY: 0, hp: 150, maxHp: 150 },
    },
  },
};

export type SkillDemoStepEvents = {
  hits: CollisionHit[];
  heals: HealPulse[];
  floats: CombatFloatEvent[];
  statusTags: Array<{ x: number; y: number; text: string; color: number }>;
  knockouts: KnockoutNotice[];
};

export type SkillDemoMetrics = {
  skillDamageTotal: number;
  enemyHpLost: number;
  enemyDamageFloats: number;
  healTotal: number;
  activeRamHits: number;
  venomHits: number;
  pinCount: number;
  stunCount: number;
  silenceCount: number;
  trappedEnemyFrames: number;
};

export type SkillDemoRunner = {
  configure: (hero: HeroId, slot: SkillSlot, techs?: CombatTechSnapshot) => void;
  restart: () => void;
  step: (dt: number) => SkillDemoStepEvents;
  getBalls: () => readonly BallBody[];
  getCasterBall: () => BallBody;
  getDummy1Ball: () => BallBody;
  getDummy2Ball: () => BallBody;
  getControl: () => ReturnType<typeof createPlayerControl>;
  getLastSample: () => ActionSample;
  getSpec: () => SkillDemoSpec;
  getHero: () => HeroId;
  getSlot: () => SkillSlot;
  getProgress: () => { elapsed: number; duration: number; caption: string };
  getCameraBox: () => { cx: number; cy: number; spanW: number; spanH: number };
  getImpactScore: () => number;
  getMetrics: () => SkillDemoMetrics;
};

function resetActorBall(
  ball: BallBody,
  anchorX: number,
  anchorY: number,
  setup: ActorSetup,
  defaultTeam: 'red' | 'blue',
  defaultHero: HeroId,
  ultEnergy: number,
): void {
  const team = setup.team ?? defaultTeam;
  const maxHp = setup.maxHp ?? MAX_HP;
  const hp = Math.min(maxHp, setup.hp ?? maxHp);
  const fx = setup.facingX ?? (team === 'red' ? 1 : -1);
  const fy = setup.facingY ?? 0;
  const flen = Math.hypot(fx, fy) || 1;
  const ux = fx / flen;
  const uy = fy / flen;

  ball.x = Math.max(1.3, Math.min(MAP_WIDTH - 1.3, anchorX + setup.dx));
  ball.y = Math.max(1.3, Math.min(MAP_HEIGHT - 1.3, anchorY + setup.dy));
  ball.spawnX = ball.x;
  ball.spawnY = ball.y;
  ball.vx = setup.vx ?? 0;
  ball.vy = setup.vy ?? 0;
  ball.facingX = ux;
  ball.facingY = uy;
  ball.aimX = ux;
  ball.aimY = uy;
  ball.hasAim = true;
  ball.team = team;
  ball.color = TEAM_META[team].main;
  ball.hero = setup.hero ?? defaultHero;
  ball.maxHp = maxHp;
  ball.hp = hp;
  ball.inPlay = true;
  ball.invincibleRemain = 0;
  ball.activeRamRemain = 0;
  ball.spearCdRemain = 0;
  ball.fineTuneRemain = 0;
  ball.stunRemain = 0;
  ball.lastHardCcAt = -1e9;
  ball.frictionMul = 1;
  ball.allowOverCap = false;
  ball.suppressCombat = false;
  ball.slideWalls = false;
  ball.fieldRemain = 0;
  ball.healRemain = 0;
  ball.healDps = 0;
  ball.healSourceId = -1;
  ball.burnRemain = 0;
  ball.burnDps = 0;
  ball.burnSourceId = -1;
  ball.shieldRemain = 0;
  ball.shieldMul = 1;
  ball.leechRemain = 0;
  ball.leechTargetId = -1;
  ball.aimBreak = false;
  ball.silenceRemain = 0;
  ball.armorRemain = 0;
  ball.armorMul = 1;
  ball.armorBroken = false;
  ball.armorBurstArmed = false;
  ball.reflectRemain = 0;
  ball.reflectDamage = 0;
  ball.reflectOnce = false;
  ball.reflectArmed = false;
  ball.pinRemain = 0;
  ball.pinX = 0;
  ball.pinY = 0;
  ball.pinnedByTeam = undefined;
  ball.pinLocked = false;
  ball.pinShattered = false;
  ball.grazeRemain = 0;
  ball.grazeLocks = [];
  ball.echoMarkRemain = 0;
  ball.echoMarkSourceId = -1;
  ball.phaseRemain = 0;
  ball.refractRemain = 0;
  ball.refractNovaArmed = false;
  ball.mirrorLedger = setup.mirrorLedger ?? 0;
  ball.waveSlamRemain = 0;
  ball.waveSlamSourceId = -1;
  ball.potionDamageRemain = 0;
  ball.potionSpeedRemain = 0;
  ball.potionShieldRemain = 0;
  ball.potionShieldHp = 0;
  ball.hookShoveShieldRemain = 0;
  ball.hookShoveShieldHp = 0;
  ball.hookYankRemain = 0;
  ball.airborneRemain = 0;
  ball.quakeShieldRemain = 0;
  ball.quakeShieldHp = 0;
  ball.quakeCrushRemain = 0;
  ball.galeStreamRemain = 0;
  ball.steerLockRemain = 0;
  ball.steerLockSourceId = -1;
  ball.steerLockSlamDamage = 0;
  ball.steerLockSlamStun = 0;
  ball.prismWallStacks = 0;
  ball.prismWallRemain = 0;
  ball.prismWallExtraBurst = 0;
  ball.passThroughEnemies = false;
  ball.hookBrakeConvoyRemain = 0;
  ball.hookBrakeConvoyTouched = [];
  ball.hookBrakeConvoyIds = [];
  ball.hookBrakeConvoyLeaderId = 0;
  ball.hookBrakeConvoyFollowDist = 0;
  ball.ultEnergy = ultEnergy;
  ball.pendingCdRefund = 0;
  ball.ultCombatCredit = 0;
  ball.killStreak = 0;
  ball.wallReboundReady = false;
  ball.horseDriveRemain = 0;
  ball.gallopCharge = 0.5;
  ball.reiningIntensity = 0;
  ball.turnLean = 0;
  ball.haunchSpring = 0;
  ball.turnCommitSign = 0;
  ball.pveRole = undefined;
  ball.pveHookCast = undefined;
  ball.pveWaveCast = undefined;
}

function stepDummyMotion(
  dummy: BallBody,
  caster: BallBody,
  setup: ActorSetup,
  elapsed: number,
  dt: number,
): void {
  if (!dummy.inPlay || dt <= 0) {
    return;
  }
  const motion = setup.motion ?? 'hold';
  const startAt = setup.motionStartSec ?? 0;
  if (motion === 'hold' || elapsed < startAt) {
    // 靶桩待命态：frictionMul=1.05 跳过保底移速拉扯，同时完整保留受击击退、沉磁井向心牵引与天罗绳阵拉扯的真实物理速度
    dummy.frictionMul = 1.05;
    dummy.horseDriveRemain = 0;
    return;
  }
  dummy.frictionMul = 1;
  if (dummy.stunRemain > 0 || dummy.pinRemain > 0) {
    return;
  }
  let ax = dummy.facingX;
  let ay = dummy.facingY;
  if (motion === 'chargeCaster' || motion === 'chargeAfterCast') {
    const dx = caster.x - dummy.x;
    const dy = caster.y - dummy.y;
    const len = Math.hypot(dx, dy) || 1;
    ax = dx / len;
    ay = dy / len;
  } else if (motion === 'fleeAfterTrap') {
    // 被囚环困住后试图向圈外突围，连续撞击电磁囚环内壁触发紫电反震
    ax = 1;
    ay = Math.sin(elapsed * 3.2) * 0.45;
  } else if (motion === 'escortRight') {
    ax = 1;
    ay = 0;
  }
  stepWarhorseGait(dummy, {
    dt,
    hasAim: true,
    aimX: ax,
    aimY: ay,
    stalled: false,
    lockRawAim: false,
  });
}

/** 45 技能独立微缩静音靶场内核：纯物理与真实英雄施放器驱动，既供 UI 实时渲染也供启动自检验证。 */
export function createSkillDemoRunner(): SkillDemoRunner {
  let currentHero: HeroId = 'hook';
  let currentSlot: SkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
  let activeTechs: CombatTechSnapshot = EMPTY_COMBAT_TECHS;

  const casterBall = createBallBody({
    x: CX - 2,
    y: CY,
    color: TEAM_META.red.main,
    label: '演示骑士',
    team: 'red',
    teamSlot: 1,
    hero: 'hook',
  });
  const dummy1 = createBallBody({
    x: CX + 2,
    y: CY,
    color: TEAM_META.blue.main,
    label: '陪练甲',
    team: 'blue',
    teamSlot: 1,
    hero: 'nail',
  });
  const dummy2 = createBallBody({
    x: CX + 2.5,
    y: CY + 1.2,
    color: TEAM_META.blue.main,
    label: '陪练乙',
    team: 'blue',
    teamSlot: 2,
    hero: 'hook',
  });

  const control = createPlayerControl('hook', {
    techs: () => activeTechs,
  });

  let activeBalls: BallBody[] = [casterBall, dummy1];
  let elapsed = 0;
  let aimed = false;
  let released = false;
  let recasted = false;
  let impactScore = 0;
  let metrics: SkillDemoMetrics = {
    skillDamageTotal: 0,
    enemyHpLost: 0,
    enemyDamageFloats: 0,
    healTotal: 0,
    activeRamHits: 0,
    venomHits: 0,
    pinCount: 0,
    stunCount: 0,
    silenceCount: 0,
    trappedEnemyFrames: 0,
  };
  let camX = CX;
  let camY = CY;
  let lastSample: ActionSample = {
    aimX: 1,
    aimY: 0,
    hasAim: true,
    steerAim: true,
    skillPress: 0,
    confirmRelease: false,
    cancelAim: false,
  };
  const prevStatus = new Map<number, { stun: boolean; silence: boolean; pin: boolean }>();

  const getSpec = (): SkillDemoSpec => SKILL_DEMO_SPECS[currentHero][currentSlot];

  const restart = (): void => {
    setLargeArenaEnabled(false);
    setArenaPillarsEnabled(false);
    setEightKillPostsEnabled(false);
    setRoyalPoloPostsEnabled(false);
    resetMatchFieldFx();

    const spec = getSpec();
    const anchorX = spec.anchorX ?? CX;
    const anchorY = spec.anchorY ?? CY;
    camX = anchorX;
    camY = anchorY;
    elapsed = 0;
    aimed = false;
    released = false;
    recasted = false;
    impactScore = 0;
    metrics = {
      skillDamageTotal: 0,
      enemyHpLost: 0,
      enemyDamageFloats: 0,
      healTotal: 0,
      activeRamHits: 0,
      venomHits: 0,
      pinCount: 0,
      stunCount: 0,
      silenceCount: 0,
      trappedEnemyFrames: 0,
    };
    prevStatus.clear();

    control.setHero(casterBall, currentHero);
    resetActorBall(
      casterBall,
      anchorX,
      anchorY,
      spec.caster,
      'red',
      currentHero,
      currentSlot === 5 ? ULT_ENERGY_MAX : 0,
    );

    resetActorBall(dummy1, anchorX, anchorY, spec.dummy1, 'blue', 'nail', 0);

    if (spec.dummy2) {
      resetActorBall(dummy2, anchorX, anchorY, spec.dummy2, 'blue', 'hook', 0);
      dummy2.teamSlot = 2;
      activeBalls = [casterBall, dummy1, dummy2];
    } else {
      dummy2.inPlay = false;
      activeBalls = [casterBall, dummy1];
    }

    if (spec.presetStakeOffset) {
      setStake({
        ownerId: casterBall.id,
        ownerTeam: casterBall.team,
        x: Math.max(1.5, Math.min(MAP_WIDTH - 1.5, anchorX + spec.presetStakeOffset.dx)),
        y: Math.max(1.5, Math.min(MAP_HEIGHT - 1.5, anchorY + spec.presetStakeOffset.dy)),
        radius: WELL_STAKE.radius,
        remain: WELL_STAKE.duration,
      });
    }
    if (spec.presetGaleBoomerang) {
      launchGaleBoomerang(casterBall, 1, 0, null);
    }

    const dx = dummy1.x - casterBall.x;
    const dy = dummy1.y - casterBall.y;
    const len = Math.hypot(dx, dy) || 1;
    lastSample = {
      aimX: dx / len,
      aimY: dy / len,
      hasAim: true,
      steerAim: true,
      skillPress: 0,
      confirmRelease: false,
      cancelAim: false,
    };
  };

  const configure = (hero: HeroId, slot: SkillSlot, techs: CombatTechSnapshot = EMPTY_COMBAT_TECHS): void => {
    currentHero = hero;
    currentSlot = slot;
    activeTechs = techs;
    restart();
  };

  const step = (rawDt: number): SkillDemoStepEvents => {
    const dt = Math.max(0, Math.min(rawDt, 0.05));
    const spec = getSpec();
    if (dt <= 0) {
      return { hits: [], heals: [], floats: [], statusTags: [], knockouts: [] };
    }

    setLargeArenaEnabled(false);
    setArenaPillarsEnabled(false);
    setEightKillPostsEnabled(false);
    setRoyalPoloPostsEnabled(false);

    elapsed += dt;
    if (elapsed >= spec.durationSec) {
      restart();
    }

    const anchorX = spec.anchorX ?? CX;
    const anchorY = spec.anchorY ?? CY;
    const aimAt = spec.aimAtSec ?? 0.12;
    const releaseAt = spec.releaseAtSec ?? 0.34;

    // 计算瞄准向量与地面指向坐标
    let targetX = dummy1.inPlay ? dummy1.x : anchorX + 2;
    let targetY = dummy1.inPlay ? dummy1.y : anchorY;
    if (released && spec.postAimDir) {
      if (spec.postAimDir === 'ally' && spec.dummy2 && dummy2.inPlay) {
        targetX = dummy2.x;
        targetY = dummy2.y;
      } else if (spec.postAimDir !== 'dummy1' && spec.postAimDir !== 'ally') {
        targetX = casterBall.x + spec.postAimDir.x * 4;
        targetY = casterBall.y + spec.postAimDir.y * 4;
      }
    } else if (!released && currentHero === 'ring' && currentSlot === 3) {
      // 壁行第一阶段先沿上边墙向右轻贴充能，二段再朝敌骑弹出
      targetX = casterBall.x + 4;
      targetY = 1.05;
    }

    const rawDx = targetX - casterBall.x;
    const rawDy = targetY - casterBall.y;
    const aimLen = Math.hypot(rawDx, rawDy) || 1;
    const aimX = rawDx / aimLen;
    const aimY = rawDy / aimLen;

    const ptrX = spec.pointerOffset
      ? Math.max(1.4, Math.min(MAP_WIDTH - 1.4, anchorX + spec.pointerOffset.dx))
      : dummy1.x;
    const ptrY = spec.pointerOffset
      ? Math.max(1.4, Math.min(MAP_HEIGHT - 1.4, anchorY + spec.pointerOffset.dy))
      : dummy1.y;

    let skillPress: SkillSlot | 0 = 0;
    let confirmRelease = false;

    if (!aimed && elapsed >= aimAt) {
      aimed = true;
      if (currentSlot === 5 && casterBall.ultEnergy < ULT_ENERGY_MAX) {
        casterBall.ultEnergy = ULT_ENERGY_MAX;
      }
      skillPress = currentSlot;
    } else if (aimed && !released && elapsed >= releaseAt) {
      released = true;
      if (control.getAimingSlot() === currentSlot) {
        confirmRelease = true;
      } else {
        skillPress = currentSlot;
        confirmRelease = true;
      }
    } else if (
      released &&
      !recasted &&
      spec.recastAtSec !== undefined &&
      elapsed >= spec.recastAtSec
    ) {
      recasted = true;
      skillPress = currentSlot;
    }

    const sample: ActionSample = {
      aimX,
      aimY,
      hasAim: true,
      steerAim: true,
      skillPress,
      confirmRelease,
      cancelAim: false,
      pointerX: ptrX,
      pointerY: ptrY,
      hasPointer: true,
    };
    lastSample = sample;

    const holdCasterNow =
      (!released && Boolean(spec.casterHoldBeforeRelease)) ||
      (released &&
        Boolean(spec.casterHoldAfterRelease) &&
        !control.getCaster().isDisplacing() &&
        !control.getCaster().isHardBusy() &&
        !control.isBraking());

    const skillHits = control.tick(casterBall, sample, dt, activeBalls, {
      steer: !holdCasterNow,
    });
    if (holdCasterNow) {
      casterBall.frictionMul = 1.15;
      casterBall.horseDriveRemain = 0;
    }
    stepDummyMotion(dummy1, casterBall, spec.dummy1, elapsed, dt);
    if (spec.dummy2 && dummy2.inPlay) {
      stepDummyMotion(dummy2, casterBall, spec.dummy2, elapsed, dt);
    }

    const hadVenomBeforePhys = casterBall.grazeRemain > 0;
    const phys = stepPhysics(activeBalls, dt);
    const consumedVenomInPhys = hadVenomBeforePhys && casterBall.grazeRemain <= 0;
    skillHits.push(
      ...control.afterPhysics(
        casterBall,
        dt,
        activeBalls,
        phys.wallHitIds.includes(casterBall.id),
      ),
    );

    const allHits = [...phys.hits, ...skillHits];
    const shieldGrants = [...takeShieldAbsorbs(), ...takeHookShieldGrants()];
    if (
      consumedVenomInPhys &&
      phys.hits.some((h) => h.sourceId === casterBall.id && h.victimId !== casterBall.id && h.damage > 22)
    ) {
      metrics.venomHits += 1;
    }
    for (const h of allHits) {
      if (h.victimId !== casterBall.id && resolveHitAttackKind(h) === 'skill') {
        metrics.skillDamageTotal += h.damage;
      }
      if (h.victimId !== casterBall.id && (h.activeRamCrit || casterBall.activeRamRemain > 0)) {
        metrics.activeRamHits += 1;
      }
    }
    for (const hl of phys.heals) {
      metrics.healTotal += hl.amount;
    }
    if (dummy1.inPlay && isInEnemyTrap(dummy1)) {
      metrics.trappedEnemyFrames += 1;
    }
    if (casterBall.quakeShieldHp > 0 && casterBall.quakeShieldRemain > 2.92) {
      impactScore += 1;
    }
    if (
      casterBall.armorRemain > 0 ||
      casterBall.refractRemain > 0 ||
      casterBall.fieldRemain > 0 ||
      casterBall.phaseRemain > 0 ||
      casterBall.slideWalls ||
      casterBall.galeStreamRemain > 0 ||
      (casterBall.prismWallStacks ?? 0) > 0 ||
      listPrismBoards().length > 0 ||
      listPrismShuttles().length > 0
    ) {
      impactScore += 1;
    }
    impactScore += allHits.length + phys.heals.length + shieldGrants.length;

    const knockouts: KnockoutNotice[] = [];
    for (const b of activeBalls) {
      if (b !== casterBall && b.inPlay && b.hp <= 0) {
        b.inPlay = false;
        knockouts.push({
          victimId: b.id,
          victimLabel: b.label,
          victimTeam: b.team,
          x: b.x,
          y: b.y,
          sourceId: casterBall.id,
          sourceLabel: casterBall.label,
          sourceTeam: casterBall.team,
          bountyShutdown: false,
          killerStreak: 1,
        });
      }
    }

    const statusTags: Array<{ x: number; y: number; text: string; color: number }> = [];
    for (const b of activeBalls) {
      const prev = prevStatus.get(b.id) ?? { stun: false, silence: false, pin: false };
      const stunNow = b.inPlay && b.stunRemain > 0.05;
      const silenceNow = b.inPlay && b.silenceRemain > 0.05;
      const pinNow = b.inPlay && b.pinRemain > 0.05;
      if (pinNow && !prev.pin) {
        metrics.pinCount += 1;
      }
      if (stunNow && !prev.stun) {
        metrics.stunCount += 1;
      }
      if (silenceNow && !prev.silence) {
        metrics.silenceCount += 1;
      }
      if (pinNow && !prev.pin) {
        statusTags.push({ x: b.x, y: b.y, text: '定身', color: 0xf59e0b });
        impactScore += 1;
      } else if (silenceNow && !prev.silence) {
        statusTags.push({ x: b.x, y: b.y, text: '沉默', color: 0xc084fc });
        impactScore += 1;
      } else if (stunNow && !prev.stun) {
        statusTags.push({ x: b.x, y: b.y, text: '眩晕', color: 0xffd166 });
        impactScore += 1;
      }
      prevStatus.set(b.id, { stun: stunNow, silence: silenceNow, pin: pinNow });
    }
    for (const pt of takeHookPullTags()) {
      statusTags.push({ x: pt.x, y: pt.y, text: pt.text, color: pt.color });
      impactScore += 1;
    }

    const floats: CombatFloatEvent[] = [
      ...floatsFromHits(allHits, activeBalls),
      ...takeHealFloats(phys.heals),
      ...floatsFromShield(shieldGrants),
    ];
    for (const fl of floats) {
      if (fl.kind === 'damage' && fl.unitId !== casterBall.id) {
        const victim = activeBalls.find((b) => b.id === fl.unitId);
        if (victim && victim.team !== casterBall.team) {
          metrics.enemyDamageFloats += 1;
        }
      }
    }
    let hpLostNow = 0;
    for (const b of activeBalls) {
      if (b !== casterBall && b.team !== casterBall.team) {
        hpLostNow += Math.max(0, b.maxHp - Math.max(0, b.hp));
      }
    }
    metrics.enemyHpLost = Math.max(metrics.enemyHpLost, hpLostNow);

    // 镜头轻柔跟随施法者、目标与指向阵地中点，确保大半径法阵（沉磁井/天罗绞杀/囚环）完整居中不裁边
    let minBoxX = casterBall.x - 1.2;
    let maxBoxX = casterBall.x + 1.2;
    let minBoxY = casterBall.y - 1.2;
    let maxBoxY = casterBall.y + 1.2;
    for (const b of activeBalls) {
      if (b.inPlay) {
        minBoxX = Math.min(minBoxX, b.x - 1.2);
        maxBoxX = Math.max(maxBoxX, b.x + 1.2);
        minBoxY = Math.min(minBoxY, b.y - 1.2);
        maxBoxY = Math.max(maxBoxY, b.y + 1.2);
      }
    }
    if (spec.pointerOffset) {
      const px = anchorX + spec.pointerOffset.dx;
      const py = anchorY + spec.pointerOffset.dy;
      const pad = currentSlot === 5 ? 3.8 : 2.4;
      minBoxX = Math.min(minBoxX, px - pad);
      maxBoxX = Math.max(maxBoxX, px + pad);
      minBoxY = Math.min(minBoxY, py - pad);
      maxBoxY = Math.max(maxBoxY, py + pad);
    }
    const focusX = (minBoxX + maxBoxX) * 0.5;
    const focusY = (minBoxY + maxBoxY) * 0.5;
    const spanW = spec.spanW ?? 14.2;
    const spanH = spec.spanH ?? 8.8;
    const clampedFocusX = Math.max(spanW * 0.48, Math.min(MAP_WIDTH - spanW * 0.48, focusX));
    const clampedFocusY = Math.max(spanH * 0.48, Math.min(MAP_HEIGHT - spanH * 0.48, focusY));
    const follow = 1 - Math.exp(-5.5 * dt);
    camX += (clampedFocusX - camX) * follow;
    camY += (clampedFocusY - camY) * follow;

    return {
      hits: allHits,
      heals: phys.heals,
      floats,
      statusTags,
      knockouts,
    };
  };

  return {
    configure,
    restart,
    step,
    getBalls: () => activeBalls,
    getCasterBall: () => casterBall,
    getDummy1Ball: () => dummy1,
    getDummy2Ball: () => dummy2,
    getControl: () => control,
    getLastSample: () => lastSample,
    getSpec,
    getHero: () => currentHero,
    getSlot: () => currentSlot,
    getProgress: () => ({
      elapsed,
      duration: getSpec().durationSec,
      caption: getSpec().caption,
    }),
    getCameraBox: () => {
      const spec = getSpec();
      return {
        cx: camX,
        cy: camY,
        spanW: spec.spanW ?? 14.2,
        spanH: spec.spanH ?? 8.8,
      };
    },
    getImpactScore: () => impactScore,
    getMetrics: () => ({ ...metrics }),
  };
}
