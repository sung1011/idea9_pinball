import { heroKitProfileOf } from '../heroes/heroArchetype';
import { PRISM_WALL } from '../heroes/prismKit';
import { HOOK_BRAKE_TECH } from './hookTech';
import { beginHookBrakeConvoy } from './hookBrakeConvoy';
import { spawnHookBurst } from './hookSkillFx';
import { grantBonusShield, openActiveRam, skillsBlocked, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { getGaleBoomerang } from './galeFields';
import { getStake } from './ropeStakes';
import { applySkillDamage } from './skillHits';
import { pickEnemiesAround, unitVec } from './skillQuery';
import { resolveTechBranch, type CombatTechSnapshot } from './techIds';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

export type PassiveHostCaster = {
  handleInput: (ball: BallBody, sample: ActionSample, roster?: readonly BallBody[]) => void;
  getCds: () => [number, number, number, number];
  getAimingSlot: () => SkillSlot | 0;
  isHardBusy: () => boolean;
  capSkillCd?: (slot: 1 | 2 | 3 | 4, maxRemain: number) => void;
};

export type PassiveEngine = {
  onActiveCast: (ball: BallBody, slot: SkillSlot, roster: readonly BallBody[]) => void;
  tick: (
    ball: BallBody,
    dt: number,
    roster: readonly BallBody[],
    caster: PassiveHostCaster,
    techs: CombatTechSnapshot,
  ) => CollisionHit[];
  afterPhysics: (
    ball: BallBody,
    dt: number,
    roster: readonly BallBody[],
    wallHit: boolean,
    caster: PassiveHostCaster,
    techs?: CombatTechSnapshot,
  ) => void;
  reset: () => void;
};

function passiveSample(
  slot: 1 | 2 | 3 | 4,
  aimX: number,
  aimY: number,
  pointerX?: number,
  pointerY?: number,
): ActionSample {
  return {
    aimX,
    aimY,
    hasAim: true,
    steerAim: false,
    skillPress: slot,
    confirmRelease: true,
    cancelAim: false,
    pointerX,
    pointerY,
    hasPointer: pointerX !== undefined && pointerY !== undefined,
  };
}

function nearestEnemyIn(
  ball: BallBody,
  roster: readonly BallBody[],
  maxDist: number,
): BallBody | null {
  let best: BallBody | null = null;
  let bestD = maxDist;
  for (const other of roster) {
    if (!other.inPlay || other.id === ball.id || (ball.team && other.team === ball.team)) {
      continue;
    }
    const d = Math.hypot(other.x - ball.x, other.y - ball.y);
    if (d <= bestD) {
      bestD = d;
      best = other;
    }
  }
  return best;
}

function nearestInjuredAllyIn(
  ball: BallBody,
  roster: readonly BallBody[],
  maxDist: number,
): BallBody | null {
  if (!ball.team) {
    return null;
  }
  let best: BallBody | null = null;
  let bestRatio = 0.96;
  for (const other of roster) {
    if (!other.inPlay || other.id === ball.id || other.team !== ball.team) {
      continue;
    }
    const d = Math.hypot(other.x - ball.x, other.y - ball.y);
    const ratio = other.maxHp > 0 ? other.hp / other.maxHp : 1;
    if (d <= maxDist && ratio < bestRatio) {
      bestRatio = ratio;
      best = other;
    }
  }
  return best;
}

function triggerCanonicalPassive(
  caster: PassiveHostCaster,
  ball: BallBody,
  roster: readonly BallBody[],
  slot: 1 | 2 | 3 | 4,
  icdSec: number,
  aimX = ball.facingX,
  aimY = ball.facingY,
  pointerX?: number,
  pointerY?: number,
): boolean {
  if (
    !ball.inPlay ||
    skillsBlocked(ball) ||
    caster.isHardBusy() ||
    caster.getAimingSlot() !== 0
  ) {
    return false;
  }
  const cds = caster.getCds();
  if (cds[slot - 1] > 1e-4) {
    return false;
  }
  const dir = unitVec(aimX, aimY) ?? { x: 1, y: 0 };
  caster.handleInput(ball, passiveSample(slot, dir.x, dir.y, pointerX, pointerY), roster);
  caster.capSkillCd?.(slot, icdSec);
  ball.passiveIcdTotal = icdSec;
  ball.passiveIcdRemain = caster.getCds()[slot - 1];
  return true;
}

/**
 * 九骑士统一 0 按键常驻被动引擎：
 * - 仅对启用底盘（archetypeApplied=true）的实战骑士生效，对纯公式单元测试零侵入；
 * - 无损复用各英雄原规范槽位的核心机制、VFX 与 A/B 双流派强化分支。
 */
export function createHeroPassiveEngine(): PassiveEngine {
  let pendingActiveTrigger = false;
  let pendingWallTrigger = false;
  let hadBoomerang = false;
  let hadStream = false;
  let prismBranchBIcd = 0;

  const triggerPrismWallPassive = (
    ball: BallBody,
    caster: PassiveHostCaster,
    techs?: CombatTechSnapshot,
  ): void => {
    if ((ball.passiveIcdRemain ?? 0) > 1e-4) {
      return;
    }
    const icdSec = heroKitProfileOf('prism').passive.icdSec;
    const wallBranch = resolveTechBranch(techs, 'prismWall');
    const maxStacks = wallBranch === 'a' ? PRISM_WALL.branchAMaxStacks : PRISM_WALL.maxStacks;
    ball.prismWallStacks = Math.min(maxStacks, (ball.prismWallStacks ?? 0) + 1);
    ball.prismWallRemain = PRISM_WALL.stackDuration;
    ball.prismWallExtraBurst = wallBranch === 'a' ? PRISM_WALL.branchAExtraBurst : 0;
    const dir = unitVec(ball.vx, ball.vy) ?? unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
    const keepSpd = Math.max(Math.hypot(ball.vx, ball.vy), 7.6);
    ball.vx = dir.x * keepSpd;
    ball.vy = dir.y * keepSpd;
    ball.allowOverCap = true;
    if (wallBranch === 'b' && prismBranchBIcd <= 1e-4) {
      grantBonusShield(ball, PRISM_WALL.branchBShield, PRISM_WALL.branchBShieldSec);
      const cds = caster.getCds();
      for (const s of [1, 2, 3] as const) {
        if (cds[s - 1] > 0) {
          caster.capSkillCd?.(s, Math.max(0, cds[s - 1] - PRISM_WALL.branchBCdRefundSec));
        }
      }
      prismBranchBIcd = PRISM_WALL.branchBIcdSec;
    }
    ball.passiveIcdTotal = icdSec;
    ball.passiveIcdRemain = icdSec;
    ball.passiveStacks = ball.prismWallStacks ?? 0;
    ball.passiveActiveRemain = ball.prismWallRemain ?? 0;
  };

  return {
    onActiveCast(ball, slot) {
      if (!ball.archetypeApplied) {
        return;
      }
      const profile = heroKitProfileOf(ball.hero);
      if (slot !== profile.passive.canonicalSlot) {
        pendingActiveTrigger = true;
      }
    },
    afterPhysics(ball, _dt, roster, wallHit, caster, techs) {
      if (!ball.archetypeApplied || !ball.inPlay) {
        return;
      }
      if (wallHit && ball.hero === 'ring') {
        pendingWallTrigger = true;
        const icd = heroKitProfileOf('ring').passive.icdSec;
        if (triggerCanonicalPassive(caster, ball, roster, 1, icd)) {
          pendingWallTrigger = false;
        }
      } else if (wallHit && ball.hero === 'prism') {
        triggerPrismWallPassive(ball, caster, techs);
      }
    },
    tick(ball, dt, roster, caster, techs) {
      const hits: CollisionHit[] = [];
      if (!ball.archetypeApplied) {
        return hits;
      }
      const step = Math.max(0, dt);
      const profile = heroKitProfileOf(ball.hero);
      const pSlot = profile.passive.canonicalSlot;
      const icdSec = profile.passive.icdSec;
      const prevHp = ball.passivePrevHp ?? ball.hp;
      const hpDrop = Math.max(0, prevHp - ball.hp);
      ball.passivePrevHp = ball.hp;

      if ((ball.passiveActiveRemain ?? 0) > 0) {
        ball.passiveActiveRemain = Math.max(0, (ball.passiveActiveRemain ?? 0) - step);
      }
      if ((ball.passiveArmorSteadyResetRemain ?? 0) > 0) {
        ball.passiveArmorSteadyResetRemain = Math.max(
          0,
          (ball.passiveArmorSteadyResetRemain ?? 0) - step,
        );
        if ((ball.passiveArmorSteadyResetRemain ?? 0) <= 0) {
          ball.passiveArmorSteadyUsed = false;
        }
      }
      if ((ball.galeWindRemain ?? 0) > 0) {
        ball.galeWindRemain = Math.max(0, (ball.galeWindRemain ?? 0) - step);
        if ((ball.galeWindRemain ?? 0) <= 0) {
          ball.galeWindStacks = 0;
        }
      }

      if (!ball.inPlay) {
        pendingActiveTrigger = false;
        pendingWallTrigger = false;
        ball.wellStakeNear = false;
        return hits;
      }

      const hero = ball.hero;
      const cds = caster.getCds();

      // 1) 钩刺：蓄势弹射（勒马 ≥0.32s / B派 0.21s 回正出枪，或拼枪压制获胜自动弹射开撞窗）
      if (hero === 'hook') {
        if (ball.passiveIcdRemain && ball.passiveIcdRemain > 0) {
          ball.passiveIcdRemain = Math.max(0, ball.passiveIcdRemain - step);
        }
        const brakeBranch = resolveTechBranch(techs, 'hookBrake');
        const pullBranch = resolveTechBranch(techs, 'hookPull');
        const reinNeed = brakeBranch === 'b' ? 0.32 * HOOK_BRAKE_TECH.fastChargeMul : 0.32;
        const joustWon = Boolean(ball.passiveJoustWin);
        ball.passiveJoustWin = false;
        if (joustWon && pullBranch === 'a') {
          const curPullCd = cds[0];
          if (curPullCd > 0) {
            caster.capSkillCd?.(1, Math.max(0, curPullCd - 1.5));
          }
        }
        if (ball.reiningIntensity >= 0.42) {
          ball.passiveReinAccum = Math.min(1.0, (ball.passiveReinAccum ?? 0) + step);
        } else {
          const reinReady = (ball.passiveReinAccum ?? 0) >= reinNeed && ball.reiningIntensity < 0.2;
          ball.passiveReinAccum = Math.max(0, (ball.passiveReinAccum ?? 0) - step * 2.5);
          if (
            (reinReady || joustWon) &&
            (ball.passiveIcdRemain ?? 0) <= 1e-4 &&
            !skillsBlocked(ball) &&
            !caster.isHardBusy()
          ) {
            const dir = unitVec(ball.hasAim ? ball.aimX : ball.facingX, ball.hasAim ? ball.aimY : ball.facingY) ?? {
              x: 1,
              y: 0,
            };
            const launchSpd = 10.6;
            ball.vx = dir.x * launchSpd;
            ball.vy = dir.y * launchSpd;
            ball.facingX = dir.x;
            ball.facingY = dir.y;
            ball.allowOverCap = true;
            openActiveRam(ball);
            spawnHookBurst({
              kind: 'brakeBrand',
              ownerId: ball.id,
              x: ball.x,
              y: ball.y,
              dirX: dir.x,
              dirY: dir.y,
              remain: 0.78,
              life: 0.78,
            });
            if (brakeBranch === 'a') {
              beginHookBrakeConvoy(ball, roster);
            } else if (brakeBranch === 'b') {
              ball.activeRamRemain += HOOK_BRAKE_TECH.popExtraRamSec;
              for (const { target } of pickEnemiesAround(
                ball,
                roster,
                ball.x,
                ball.y,
                HOOK_BRAKE_TECH.popBurstRadius,
              )) {
                const hit = applySkillDamage(target, ball, HOOK_BRAKE_TECH.popBurstDamage);
                if (hit) {
                  hits.push(hit);
                }
                const pushDir = unitVec(target.x - ball.x, target.y - ball.y) ?? dir;
                target.vx = pushDir.x * 6.4;
                target.vy = pushDir.y * 6.4;
                target.allowOverCap = true;
              }
            }
            ball.passiveReinAccum = 0;
            ball.passiveIcdTotal = icdSec;
            ball.passiveIcdRemain = icdSec;
            ball.passiveActiveRemain = 1.1;
          }
        }
        ball.passiveStacks = Math.round(((ball.passiveReinAccum ?? 0) / reinNeed) * 100) >= 100 ? 1 : 0;
      }

      // 2) 磁环：超导辉环（基础仅撞墙/撞柱折返展开随身磁环；B派聚磁涡旋额外允许施法触发）
      else if (hero === 'ring') {
        const glowBranch = resolveTechBranch(techs, 'ringGlow');
        const allowCastTrigger = glowBranch === 'b' && pendingActiveTrigger;
        if ((pendingWallTrigger || allowCastTrigger) && cds[0] <= 1e-4) {
          if (triggerCanonicalPassive(caster, ball, roster, 1, icdSec)) {
            pendingWallTrigger = false;
            pendingActiveTrigger = false;
          }
        }
        ball.passiveActiveRemain = Math.max(ball.passiveActiveRemain ?? 0, ball.fieldRemain);
      }

      // 3) 钉壳：玄甲铁垒（高速首撞稳桩 + 仅受单次 ≥14 重击时自动披甲减伤，移除放技白嫖）
      else if (hero === 'nail') {
        if (ball.gallopCharge < 0.35) {
          ball.passiveArmorSteadyUsed = false;
        }
        if (hpDrop >= 14 && cds[0] <= 1e-4) {
          triggerCanonicalPassive(caster, ball, roster, 1, icdSec);
        }
        ball.passiveActiveRemain = Math.max(ball.passiveActiveRemain ?? 0, ball.armorRemain);
      }

      // 4) 链生：圣律愈链（自动牵连近旁伤友或敌骑；A/B派无目标时脚下立圣泉信标/灼敌火柱）
      else if (hero === 'chain') {
        if (cds[0] <= 1e-4 && !skillsBlocked(ball) && !caster.isHardBusy()) {
          const healBranch = resolveTechBranch(techs, 'chainHeal');
          const ally = nearestInjuredAllyIn(ball, roster, 6.2);
          const foe = nearestEnemyIn(ball, roster, 6.2);
          const target = healBranch === 'b' ? (foe ?? ally) : (ally ?? foe);
          if (target) {
            triggerCanonicalPassive(
              caster,
              ball,
              roster,
              1,
              icdSec,
              target.x - ball.x,
              target.y - ball.y,
              target.x,
              target.y,
            );
          } else if (healBranch === 'a' || healBranch === 'b') {
            triggerCanonicalPassive(
              caster,
              ball,
              roster,
              1,
              icdSec,
              ball.facingX,
              ball.facingY,
            );
          }
        }
        ball.passiveActiveRemain = Math.max(ball.passiveActiveRemain ?? 0, ball.healRemain);
      }

      // 5) 闪弧：雷刃淬毒（静默每 5.5s 或施放主动技后刷新枪尖并淬毒，绝不强行改变速度/朝向）
      else if (hero === 'arc') {
        if (pendingActiveTrigger && cds[1] > 0 && cds[1] <= 1.5) {
          caster.capSkillCd?.(2, 0);
        }
        const needArm = ball.grazeRemain <= 0.1 && (cds[1] <= 1e-4 || pendingActiveTrigger);
        if (needArm && cds[1] <= 1e-4) {
          if (triggerCanonicalPassive(caster, ball, roster, 2, icdSec)) {
            pendingActiveTrigger = false;
          }
        }
        ball.passiveActiveRemain = Math.max(ball.passiveActiveRemain ?? 0, ball.grazeRemain);
      }

      // 6) 井绳：双心索爆（近桩 5.5 格游猎加速 + 仅在施放立桩/易位/回索时触发双心共振爆破）
      else if (hero === 'well') {
        const stake = getStake(ball.id);
        ball.wellStakeNear = Boolean(
          stake && Math.hypot(stake.x - ball.x, stake.y - ball.y) <= 5.5,
        );
        if (cds[0] <= 1e-4 && pendingActiveTrigger) {
          if (triggerCanonicalPassive(caster, ball, roster, 1, icdSec)) {
            pendingActiveTrigger = false;
            ball.passiveActiveRemain = 1.2;
          }
        }
      }

      // 7) 镜卫：圣镜折光（仅单次受重伤 ≥20 自动触发 2.2s 折光减半入账）
      else if (hero === 'mirror') {
        const heavyHit = hpDrop >= 20;
        if (cds[0] <= 1e-4 && ball.refractRemain <= 0 && heavyHit) {
          triggerCanonicalPassive(caster, ball, roster, 1, icdSec);
        }
        ball.passiveActiveRemain = Math.max(ball.passiveActiveRemain ?? 0, ball.refractRemain);
        ball.passiveStacks = Math.round(ball.mirrorLedger);
      }

      // 8) 震锤：战犀怒铠（满势冲锋 ≥0.55s 自动获盾；B派额外在踏岳落地触发战吼）
      else if (hero === 'quake') {
        const roarBranch = resolveTechBranch(techs, 'quakeRoar');
        const landedFromLeap = Boolean(ball.passiveWasAirborne) && ball.airborneRemain <= 0;
        ball.passiveWasAirborne = ball.airborneRemain > 0;
        if (ball.gallopCharge >= 0.78) {
          ball.passiveGallopAccum = Math.min(1.0, (ball.passiveGallopAccum ?? 0) + step);
        } else {
          ball.passiveGallopAccum = Math.max(0, (ball.passiveGallopAccum ?? 0) - step * 1.8);
        }
        const gallopReady = (ball.passiveGallopAccum ?? 0) >= 0.55;
        if (cds[3] <= 1e-4 && (gallopReady || (roarBranch === 'b' && landedFromLeap))) {
          if (triggerCanonicalPassive(caster, ball, roster, 4, icdSec)) {
            ball.passiveGallopAccum = 0;
          }
        }
        ball.passiveActiveRemain = Math.max(
          ball.passiveActiveRemain ?? 0,
          Math.max(ball.quakeShieldRemain, ball.quakeCrushRemain),
        );
      }

      // 9) 风镰：疾风卷刃（接镰/风轨/普攻叠 3 层风势，满层武装下次主动技顺向卷出游走龙卷）
      else if (hero === 'gale') {
        const boomerang = getGaleBoomerang(ball.id);
        const caughtBoomerang = hadBoomerang && !boomerang;
        hadBoomerang = Boolean(boomerang);
        const enteredStream = !hadStream && ball.galeStreamRemain > 0;
        hadStream = ball.galeStreamRemain > 0;
        if (caughtBoomerang || enteredStream) {
          ball.galeWindStacks = Math.min(3, (ball.galeWindStacks ?? 0) + 1);
          ball.galeWindRemain = 4.5;
        }
        const stacks = ball.galeWindStacks ?? 0;
        ball.passiveStacks = stacks;
        if (stacks >= 3 && cds[3] <= 1e-4) {
          ball.galeCycloneArmed = true;
        }
        if (cds[3] <= 1e-4 && ball.galeCycloneArmed && pendingActiveTrigger) {
          const dir = unitVec(ball.hasAim ? ball.aimX : ball.facingX, ball.hasAim ? ball.aimY : ball.facingY) ?? {
            x: 1,
            y: 0,
          };
          if (
            triggerCanonicalPassive(
              caster,
              ball,
              roster,
              4,
              icdSec,
              dir.x,
              dir.y,
            )
          ) {
            ball.galeCycloneArmed = false;
            ball.passiveActiveRemain = 2.8;
          }
        }
      }

      // 10) 折星：弹壁蓄锋（撞墙/矮柱/弹力斜板不掉速并叠加星棱强化下击；B派附带星盾与全主动减冷）
      else if (hero === 'prism') {
        prismBranchBIcd = Math.max(0, prismBranchBIcd - step);
        if ((ball.passiveIcdRemain ?? 0) > 0) {
          ball.passiveIcdRemain = Math.max(0, (ball.passiveIcdRemain ?? 0) - step);
        }
        if (pendingWallTrigger) {
          pendingWallTrigger = false;
          triggerPrismWallPassive(ball, caster, techs);
        }
        ball.passiveStacks = ball.prismWallStacks ?? 0;
        ball.passiveActiveRemain = ball.prismWallRemain ?? 0;
      }

      // 同步 HUD 展示所需的被动内冷状态
      if (hero !== 'hook' && hero !== 'prism') {
        ball.passiveIcdTotal = icdSec;
        ball.passiveIcdRemain = caster.getCds()[pSlot - 1];
      }
      if (!caster.isHardBusy()) {
        pendingActiveTrigger = false;
      }
      return hits;
    },
    reset() {
      pendingActiveTrigger = false;
      pendingWallTrigger = false;
      hadBoomerang = false;
      hadStream = false;
      prismBranchBIcd = 0;
    },
  };
}
