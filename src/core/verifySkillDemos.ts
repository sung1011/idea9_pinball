import { setLargeArenaEnabled } from './arenaBounds';
import { resetMatchFieldFx } from './matchFieldReset';
import {
  createSkillDemoRunner,
  DEFAULT_ROSTER_SKILL_SLOT,
  KNIGHT_ROSTER_SKILL_ORDER,
  SKILL_DEMO_SPECS,
} from './skillDemoScripts';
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

/**
 * 启动自检：逐一运行全部 9 英雄 × 5 技能 = 45 套微缩靶场剧本，
 * 严格校验纯技能伤害（剔除普通枪尖碰撞误判）及沉磁井聚爆、囚环困敌电击、天罗收网定身等核心机制真实生效。
 */
export function verifySkillDemos(): void {
  assert(
    KNIGHT_ROSTER_SKILL_ORDER.join('/') === '5/1/2/3/4' && DEFAULT_ROSTER_SKILL_SLOT === 5,
    '骑士名册技能页签顺序必须固定为 必杀技(5) -> 技能1 -> 技能2 -> 技能3 -> 技能4，且默认选中必杀技',
  );

  const runner = createSkillDemoRunner();
  try {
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

        runner.configure(hero, slot);
        const stepDt = 0.05;
        const maxSteps = Math.floor((spec.durationSec - 0.1) / stepDt);
        let sawCast = false;

        for (let i = 0; i < maxSteps; i += 1) {
          runner.step(stepDt);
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
        assert(sawCast, `${hero} 技能槽 ${slot} 演示剧本未触发真实技能释放`);

        if (hero === 'hook' && slot === 4) {
          assert(
            m.activeRamHits > 0,
            'hook 技能槽 4（蓄势）急停弹出后应以主动撞重击命中陪练木桩',
          );
        } else if (hero === 'arc' && slot === 2) {
          assert(
            m.venomHits > 0,
            'arc 技能槽 2（掠刃）重置枪尖突进后应成功触发淬毒高额破限刺击',
          );
        } else {
          assert(
            m.skillDamageTotal > 0,
            `${hero} 技能槽 ${slot} 释放后未造成真实技能伤害（不得放空或仅靠普通枪尖碰撞充数）`,
          );
        }

        // 专项严苛机制验收：杜绝放空、漏吸、漏困
        if (hero === 'ring' && slot === 5) {
          assert(
            m.skillDamageTotal >= 80,
            `磁环必杀【沉磁井】应将两名敌骑向心牵引聚拢并在 3 秒期满引爆高额伤害（实测 ${m.skillDamageTotal}）`,
          );
        }
        if (hero === 'ring' && slot === 4) {
          assert(
            m.trappedEnemyFrames >= 25 && m.skillDamageTotal >= 30,
            `磁环四技【囚环】应准确罩住敌骑并在敌骑突围撞环时连续触发紫电反震伤害（实测被困帧=${m.trappedEnemyFrames}, 技能伤=${m.skillDamageTotal}）`,
          );
        }
        if (hero === 'well' && slot === 5) {
          assert(
            m.skillDamageTotal >= 80 && m.pinCount >= 1,
            `井绳必杀【天罗绞杀】应拉扯聚敌并在收网时造成二段重创与定身（实测技能伤=${m.skillDamageTotal}, 定身=${m.pinCount}）`,
          );
        }
        if (hero === 'well' && slot === 4) {
          assert(
            m.skillDamageTotal >= 20 && m.pinCount >= 1,
            `井绳四技【回索】应绷紧绊马索命中并定身线上敌骑（实测技能伤=${m.skillDamageTotal}, 定身=${m.pinCount}）`,
          );
        }
        if (hero === 'hook' && slot === 5) {
          assert(
            m.skillDamageTotal >= 80,
            `钩刺必杀【无畏冲锋】三步后退后应沿枪线贯穿双敌造成高额必杀伤害（实测技能伤=${m.skillDamageTotal}）`,
          );
        }
        if (hero === 'nail' && slot === 1) {
          assert(
            m.skillDamageTotal >= 20 && m.healTotal >= 20,
            `钉壳一技【甲垒】应展示披甲抗伤并在期满回血兼迸发碎甲铁雨命中敌骑（实测技能伤=${m.skillDamageTotal}, 治疗=${m.healTotal}）`,
          );
        }
        if (hero === 'gale' && slot === 4) {
          assert(
            m.skillDamageTotal >= 16,
            `疾岚四技【风眼】游走龙卷应持续多段割裂并偏转敌骑（实测技能伤=${m.skillDamageTotal}）`,
          );
        }
        if (hero === 'chain' && slot === 1) {
          assert(
            m.skillDamageTotal >= 10 && m.healTotal >= 10,
            `链生一技【愈链】应同时展示灼烧敌骑与治疗友军双链效果（实测技能伤=${m.skillDamageTotal}, 治疗=${m.healTotal}）`,
          );
        }
        if (hero === 'chain' && slot === 4) {
          assert(
            m.silenceCount >= 1,
            '链生四技【扰锋】应命中并沉默敌骑',
          );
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
