import { setLargeArenaEnabled } from './arenaBounds';
import { resetMatchFieldFx } from './matchFieldReset';
import {
  createSkillDemoRunner,
  DEFAULT_ROSTER_SKILL_SLOT,
  KNIGHT_ROSTER_SKILL_ORDER,
  SKILL_DEMO_SPECS,
} from './skillDemoScripts';
import { buildAllBranchTechs, EMPTY_COMBAT_TECHS, type CombatTechSnapshot } from './techIds';
import {
  setArenaPillarsEnabled,
  setEightKillPostsEnabled,
  setRoyalPoloPostsEnabled,
} from './wallBounce';
import { HERO_IDS } from '../heroes/heroIds';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`verifySkillDemos: ${message}`);
  }
}

const VERIFY_RUN_MODES: ReadonlyArray<{
  label: string;
  stepDt: number;
  techs: CombatTechSnapshot;
  branchMode: 'base' | 'a' | 'b';
}> = [
  { label: '20fps基础', stepDt: 0.05, techs: EMPTY_COMBAT_TECHS, branchMode: 'base' },
  { label: '60fps基础', stepDt: 1 / 60, techs: EMPTY_COMBAT_TECHS, branchMode: 'base' },
  { label: '120fps高刷', stepDt: 1 / 120, techs: EMPTY_COMBAT_TECHS, branchMode: 'base' },
  { label: '60fps流派A', stepDt: 1 / 60, techs: buildAllBranchTechs('a'), branchMode: 'a' },
  { label: '60fps流派B', stepDt: 1 / 60, techs: buildAllBranchTechs('b'), branchMode: 'b' },
];

/**
 * 启动自检：跨 20fps / 60fps / 120fps 高刷与满科技强化态逐一运行全部 9 英雄 × 5 技能 = 45 套微缩靶场剧本，
 * 严格校验真实技能伤害、敌方实际扣血、敌方伤害飘字及沉磁井聚爆、囚环困敌电击、天罗收网定身等机制零放空。
 */
export function verifySkillDemos(): void {
  assert(
    KNIGHT_ROSTER_SKILL_ORDER.join('/') === '5/1/2/3/4' && DEFAULT_ROSTER_SKILL_SLOT === 5,
    '骑士名册技能页签顺序必须固定为 必杀技(5) -> 技能1 -> 技能2 -> 技能3 -> 技能4，且默认选中必杀技',
  );

  const runner = createSkillDemoRunner();
  try {
    for (const mode of VERIFY_RUN_MODES) {
      for (const hero of HERO_IDS) {
        for (const slot of KNIGHT_ROSTER_SKILL_ORDER) {
          const spec = SKILL_DEMO_SPECS[hero][slot];
          assert(
            Boolean(spec) &&
              spec.caption.trim().length >= 8 &&
              spec.durationSec >= 3.0 &&
              spec.durationSec <= 6.0,
            `${hero} 技能槽 ${slot} 缺少合法演示剧本配置`,
          );

          runner.configure(hero, slot, mode.techs);
          const maxSteps = Math.floor((spec.durationSec - 0.06) / mode.stepDt);
          let sawCast = false;

          for (let i = 0; i < maxSteps; i += 1) {
            runner.step(mode.stepDt);
            if (slot === 5) {
              if (runner.getCasterBall().ultEnergy < 100) {
                sawCast = true;
              }
            } else {
              const cd = runner.getControl().getSkillCds()[slot - 1] ?? 0;
              if (cd > 0 || runner.getControl().isBraking()) {
                sawCast = true;
              }
            }
          }

          const m = runner.getMetrics();
          const tag = `[${mode.label}] ${hero} 技能槽 ${slot}`;
          assert(sawCast, `${tag} 演示剧本未触发真实技能释放`);

          // 纯防/纯位移/纯加速/纯立障基础技在基础态不附带白送 AOE 伤（额外爆发归 A/B 流派解锁）
          const isPureUtility =
            (hero === 'nail' && slot === 1 && mode.branchMode !== 'b') ||
            (hero === 'arc' && slot === 4 && mode.branchMode !== 'b') ||
            (hero === 'mirror' && slot === 1 && mode.branchMode !== 'a') ||
            (hero === 'well' && slot === 3 && mode.branchMode !== 'a') ||
            (hero === 'quake' && slot === 4 && mode.branchMode === 'base') ||
            (hero === 'gale' && slot === 2 && mode.branchMode !== 'b') ||
            (hero === 'prism' && slot === 3 && mode.branchMode !== 'b');

          if (!isPureUtility) {
            assert(
              m.enemyHpLost >= 16 && m.enemyDamageFloats >= 1,
              `${tag} 未对敌骑造成实际扣血或未弹出伤害飘字（hpLost=${m.enemyHpLost}, floats=${m.enemyDamageFloats}）`,
            );
          }

          if (hero === 'hook' && slot === 4) {
            assert(
              m.activeRamHits > 0 && m.enemyHpLost >= 30,
              `${tag}（蓄势）急停弹出后应以主动撞重击命中陪练木桩并造成高额扣血`,
            );
          } else if (hero === 'arc' && slot === 2) {
            assert(
              m.venomHits > 0 && m.enemyHpLost >= 34,
              `${tag}（掠刃）重置枪尖突进后应成功触发淬毒破限刺击`,
            );
          } else if (hero === 'quake' && slot === 4 && mode.branchMode === 'a') {
            assert(m.enemyHpLost >= 20, `${tag}（4A 贯甲重击）应配合冲锋打出破甲重创`);
          } else if (hero === 'prism' && slot === 4) {
            assert(m.enemyHpLost >= 24, `${tag}（弹壁蓄锋）蓄满星棱后冲刺枪刺应打出高额增伤`);
          } else if (!isPureUtility) {
            assert(
              m.skillDamageTotal >= 12,
              `${tag} 释放后未造成足额真实技能伤害（实测=${m.skillDamageTotal}，不得放空或仅靠普通枪尖碰撞充数）`,
            );
          }

          // 专项严苛机制验收：杜绝高刷帧率下放空、漏吸、漏困或被科技延时截断
          if (hero === 'ring' && slot === 5) {
            assert(
              m.skillDamageTotal >= 100 && m.enemyDamageFloats >= 2,
              `${tag} 磁环必杀【沉磁井】应将两名敌骑向心牵引聚拢并在 3 秒期满引爆高额超新星伤害（实测=${m.skillDamageTotal}）`,
            );
          }
          if (hero === 'ring' && slot === 4) {
            assert(
              m.trappedEnemyFrames >= 25 && m.skillDamageTotal >= 30,
              `${tag} 磁环四技【囚环】应准确罩住敌骑并在敌骑突围撞环时连续触发紫电反震伤害（被困帧=${m.trappedEnemyFrames}, 技能伤=${m.skillDamageTotal}）`,
            );
          }
          if (hero === 'well' && slot === 5) {
            assert(
              m.skillDamageTotal >= 68 && m.pinCount >= 2,
              `${tag} 井绳必杀【天罗蛛网】五道放射绊索应同时困伤两名敌骑（技能伤=${m.skillDamageTotal}, 定身=${m.pinCount}）`,
            );
          }
          if (hero === 'well' && slot === 4) {
            assert(
              m.skillDamageTotal >= 20 && m.pinCount >= 1,
              `${tag} 井绳四技【回索】应绷紧绊马索命中并定身线上敌骑（技能伤=${m.skillDamageTotal}, 定身=${m.pinCount}）`,
            );
          }
          if (hero === 'hook' && slot === 5) {
            assert(
              m.skillDamageTotal >= 100,
              `${tag} 钩刺必杀【无畏冲锋】三步后退后应沿枪线贯穿双敌造成高额必杀伤害（技能伤=${m.skillDamageTotal}）`,
            );
          }
          if (hero === 'nail' && slot === 1 && mode.branchMode === 'b') {
            assert(
              m.skillDamageTotal >= 24,
              `${tag} 钉壳 1B【攻城铁垒】应触发开甲震退与碎甲铁雨重伤敌骑（技能伤=${m.skillDamageTotal}）`,
            );
          }
          if (hero === 'arc' && slot === 4 && mode.branchMode === 'b') {
            assert(
              m.skillDamageTotal >= 36,
              `${tag} 闪弧 4B【千影穿斩】应连续穿透两名敌骑造成双段闪斩伤害（技能伤=${m.skillDamageTotal}）`,
            );
          }
          if (hero === 'mirror' && slot === 2) {
            assert(
              m.skillDamageTotal >= (mode.branchMode === 'b' ? 30 : 48),
              `${tag} 镜卫二技【反照】应倾泻账本轰出高额棱光伤害（技能伤=${m.skillDamageTotal}）`,
            );
          }
          if (hero === 'gale' && slot === 4) {
            assert(
              m.skillDamageTotal >= 16,
              `${tag} 疾岚四技【风眼】游走龙卷应持续多段割裂并偏转敌骑（技能伤=${m.skillDamageTotal}）`,
            );
          }
          if (hero === 'chain' && slot === 1) {
            assert(
              m.skillDamageTotal >= 10 && m.healTotal >= 10,
              `${tag} 链生一技【愈链】应同时展示灼烧敌骑与治疗友军双链效果（技能伤=${m.skillDamageTotal}, 治疗=${m.healTotal}）`,
            );
          }
          if (hero === 'chain' && slot === 4) {
            assert(
              m.silenceCount >= 1,
              `${tag} 链生四技【扰锋】应命中并沉默敌骑`,
            );
          }
          if (hero === 'prism' && slot === 1) {
            assert(
              m.skillDamageTotal >= 40,
              `${tag} 折星一技【折角飞梭】应穿透敌骑并撞墙折返打出二段星棱伤害（技能伤=${m.skillDamageTotal}）`,
            );
          }
          if (hero === 'prism' && slot === 2) {
            assert(
              m.skillDamageTotal >= (mode.branchMode === 'a' ? 38 : 15),
              `${tag} 折星二技【锁舵镖】应命中锁舵敌骑并在 A 派撞墙触发碎舵重伤（技能伤=${m.skillDamageTotal}）`,
            );
          }
          if (hero === 'prism' && slot === 5) {
            assert(
              m.skillDamageTotal >= 56,
              `${tag} 折星必杀【星轨狂飙】应穿透敌骑并在撞墙后自动折射追击打出多段伤害（技能伤=${m.skillDamageTotal}）`,
            );
          }
        }
      }
    }
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
    setArenaPillarsEnabled(false);
    setEightKillPostsEnabled(false);
    setRoyalPoloPostsEnabled(false);
  }
}
