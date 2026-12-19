import { arenaHeight, arenaWidth } from './arenaBounds';
import { consumeAimBreak, grantBonusShield, skillsBlocked, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { triggerGearOnSkillMiss } from './gearCombat';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import { tryWavePoloBall } from './poloBall';
import {
  getPinnedPrismShuttle,
  getPrismBoard,
  getPrismUltState,
  launchPrismShuttle,
  placePrismBoard,
  recallPinnedPrismShuttle,
  spawnPrismBurst,
  startPrismUlt,
  stopPrismUlt,
} from './prismFields';
import type { SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { applySkillDamage } from './skillHits';
import { pickEnemiesOnLine, unitVec } from './skillQuery';
import { setFacingFrom } from './skillStub';
import { resolveTechBranch, type CombatTechSnapshot } from './techIds';
import { flashEnemyTrapBlock, isInEnemyTrap } from './trapZones';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';
import type { HeroId } from '../heroes/heroIds';
import {
  PRISM_LOCK,
  PRISM_ULT,
  PRISM_WALL,
  prismBoardSegment,
  prismIsDisplace,
  prismSkillCd,
  prismWindup,
} from '../heroes/prismKit';
import { RING_TRAP } from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

const TIME_EPS = 1e-7;

type Effect = {
  kind: 'windup';
  slot: SkillSlot;
  remain: number;
  aimX: number;
  aimY: number;
  pointerX?: number;
  pointerY?: number;
  hasPointer?: boolean;
};

function emptyCds(): SkillCds {
  return [0, 0, 0, 0];
}

function aimOf(ball: BallBody, sample: ActionSample): { x: number; y: number } {
  if (sample.hasAim) {
    const u = unitVec(sample.aimX, sample.aimY);
    if (u) {
      return u;
    }
  }
  return unitVec(ball.facingX, ball.facingY) ?? { x: 1, y: 0 };
}

/** 折星（Prism）施放器：1 折角飞梭（墙板镜面反射）/ 2 锁舵镖（锁死转向）/ 3 弹力斜板（实体折板）/ 5 星轨狂飙。 */
export function createPrismCaster(getTechs?: () => CombatTechSnapshot): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let pendingHits: CollisionHit[] = [];
  let ownerId = -1;

  const startCd = (slot: SkillSlot): void => {
    cds[slot - 1] = prismSkillCd(slot);
  };

  const blockedByTrap = (ball: BallBody, slot: SkillSlot): boolean => {
    return prismIsDisplace(slot) && isInEnemyTrap(ball);
  };

  const punishDisplace = (slot: SkillSlot, ball: BallBody): void => {
    cds[slot - 1] = RING_TRAP.punishCd;
    aimingSlot = 0;
    effect = null;
    flashEnemyTrapBlock(ball);
  };

  const resolveLockDart = (
    ball: BallBody,
    dirX: number,
    dirY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const lockBranch = resolveTechBranch(getTechs?.(), 'prismLock');
    const dir = unitVec(dirX, dirY) ?? { x: 1, y: 0 };
    const endX = ball.x + dir.x * PRISM_LOCK.range;
    const endY = ball.y + dir.y * PRISM_LOCK.range;
    const hits: CollisionHit[] = [];
    const hitBall = tryWavePoloBall(ball, dir.x, dir.y, 0.25, PRISM_LOCK.range);
    const picked = pickEnemiesOnLine(ball, roster, ball.x, ball.y, endX, endY, PRISM_LOCK.halfWidth);
    if (picked.length > 0) {
      // 取沿射线最近的敌骑命中并锁舵
      picked.sort(
        (a, b) =>
          Math.hypot(a.target.x - ball.x, a.target.y - ball.y) -
          Math.hypot(b.target.x - ball.x, b.target.y - ball.y),
      );
      const target = picked[0].target;
      const hit = applySkillDamage(target, ball, PRISM_LOCK.damage);
      if (hit) {
        hits.push(hit);
      }
      if (target.invincibleRemain <= 0) {
        target.steerLockRemain = Math.max(target.steerLockRemain ?? 0, PRISM_LOCK.lockDuration);
        target.steerLockSourceId = ball.id;
        target.steerLockSlamDamage = lockBranch === 'a' ? PRISM_LOCK.branchASlamDamage : 0;
        target.steerLockSlamStun = lockBranch === 'a' ? PRISM_LOCK.branchASlamStun : 0;
        // 2B【反舵夺向镖】：命中立即劫持敌骑航向，强行掰向最近边墙或己方弹力斜板并以 7.8 速锁舵撞壁！
        if (lockBranch === 'b' && !target.pinLocked && target.pveRole !== 'boss') {
          const w = arenaWidth();
          const h = arenaHeight();
          const ownBoard = getPrismBoard(ball.id);
          const candidates: Array<{ x: number; y: number; dist: number }> = [
            { x: 0, y: target.y, dist: target.x },
            { x: w, y: target.y, dist: w - target.x },
            { x: target.x, y: 0, dist: target.y },
            { x: target.x, y: h, dist: h - target.y },
          ];
          if (ownBoard) {
            const bx = (ownBoard.x0 + ownBoard.x1) * 0.5;
            const by = (ownBoard.y0 + ownBoard.y1) * 0.5;
            candidates.push({ x: bx, y: by, dist: Math.hypot(bx - target.x, by - target.y) * 0.8 });
          }
          candidates.sort((a, b) => a.dist - b.dist);
          const best = candidates[0];
          const hijackDir = unitVec(best.x - target.x, best.y - target.y) ?? dir;
          const nextSpd = Math.max(Math.hypot(target.vx, target.vy), PRISM_LOCK.branchBDeflectSpeed);
          target.vx = hijackDir.x * nextSpd;
          target.vy = hijackDir.y * nextSpd;
          target.facingX = hijackDir.x;
          target.facingY = hijackDir.y;
          target.allowOverCap = true;
        }
      }
      spawnPrismBurst({
        kind: 'lockDart',
        x0: ball.x,
        y0: ball.y,
        x1: target.x,
        y1: target.y,
        hit: true,
        remain: 0.34,
        life: 0.34,
      });
      return hits;
    }

    // 未命中：承担完整冷却并触发纹章补救（不再赠送免费 180° 折返与 30% 返冷保底）
    if (!hitBall) {
      triggerGearOnSkillMiss(ball, 2, PRISM_LOCK.cd);
    }
    spawnPrismBurst({
      kind: 'lockDart',
      x0: ball.x,
      y0: ball.y,
      x1: endX,
      y1: endY,
      hit: false,
      remain: 0.28,
      life: 0.28,
    });
    return hits;
  };

  const castImmediate = (
    ball: BallBody,
    slot: SkillSlot,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
    pointerX?: number,
    pointerY?: number,
    hasPointer?: boolean,
  ): CollisionHit[] => {
    const techs = getTechs?.();
    if (slot === 1) {
      launchPrismShuttle(
        ball,
        aimX,
        aimY,
        resolveTechBranch(techs, 'prismShuttle'),
        resolveTechBranch(techs, 'prismWall'),
      );
      return [];
    }
    if (slot === 2) {
      return resolveLockDart(ball, aimX, aimY, roster);
    }
    if (slot === 3) {
      const seg = prismBoardSegment(ball, aimX, aimY, pointerX, pointerY, hasPointer);
      placePrismBoard(
        ball,
        seg.x0,
        seg.y0,
        seg.x1,
        seg.y1,
        seg.nx,
        seg.ny,
        resolveTechBranch(techs, 'prismBoard'),
      );
      spawnPrismBurst({
        kind: 'boardBounce',
        x: (seg.x0 + seg.x1) * 0.5,
        y: (seg.y0 + seg.y1) * 0.5,
        isAlly: true,
        remain: 0.3,
        life: 0.3,
      });
      return [];
    }
    if (slot === 4) {
      // 骑士名册微缩靶场演练触发「弹壁蓄锋」（实战中由 heroPassives 撞墙/斜板自动触发）
      const wallBranch = resolveTechBranch(techs, 'prismWall');
      const maxStacks = wallBranch === 'a' ? PRISM_WALL.branchAMaxStacks : PRISM_WALL.maxStacks;
      ball.prismWallStacks = maxStacks;
      ball.prismWallRemain = PRISM_WALL.stackDuration;
      ball.prismWallExtraBurst = wallBranch === 'a' ? PRISM_WALL.branchAExtraBurst : 0;
      const dir = unitVec(aimX, aimY) ?? { x: 1, y: 0 };
      const boostSpd = Math.max(Math.hypot(ball.vx, ball.vy), 8.2);
      ball.vx = dir.x * boostSpd;
      ball.vy = dir.y * boostSpd;
      ball.allowOverCap = true;
      if (wallBranch === 'b') {
        grantBonusShield(ball, PRISM_WALL.branchBShield, PRISM_WALL.branchBShieldSec);
      }
      spawnPrismBurst({ kind: 'ricochet', x: ball.x, y: ball.y, nx: dir.x, ny: dir.y, remain: 0.3, life: 0.3 });
      return [];
    }
    if (slot === 5) {
      startPrismUlt(ball, aimX, aimY);
      return [];
    }
    return [];
  };

  const fireSlot = (ball: BallBody, slot: SkillSlot, sample: ActionSample, roster: readonly BallBody[]): void => {
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
      return;
    }
    const dir = aimOf(ball, sample);
    setFacingFrom(ball, dir.x, dir.y);
    if (slot === 5) {
      if (!spendUltEnergy(ball, PRISM_ULT.energyCost)) {
        aimingSlot = 0;
        return;
      }
    } else {
      startCd(slot);
    }
    aimingSlot = 0;
    const delay = prismWindup(slot);
    if (delay <= 0) {
      pendingHits.push(
        ...castImmediate(ball, slot, dir.x, dir.y, roster, sample.pointerX, sample.pointerY, sample.hasPointer),
      );
      return;
    }
    effect = {
      kind: 'windup',
      slot,
      remain: delay,
      aimX: dir.x,
      aimY: dir.y,
      pointerX: sample.pointerX,
      pointerY: sample.pointerY,
      hasPointer: sample.hasPointer,
    };
  };

  return {
    handleInput(ball, sample, roster = []) {
      if (!ball.inPlay) {
        aimingSlot = 0;
        effect = null;
        return;
      }
      if (consumeAimBreak(ball)) {
        aimingSlot = 0;
      }
      if (skillsBlocked(ball)) {
        aimingSlot = 0;
        if (effect?.kind === 'windup') {
          effect = null;
        }
        return;
      }
      if (sample.cancelAim) {
        aimingSlot = 0;
        return;
      }
      if (effect !== null) {
        return;
      }

      const press = sample.skillPress;
      if (press !== 0) {
        // 1B 钉壁回斩梭：飞梭未中钉在壁上时，再按 1 键立刻召回高伤定身贯穿敌骑（无免费返冷）
        if (press === 1 && getPinnedPrismShuttle(ball.id)) {
          if (recallPinnedPrismShuttle(ball)) {
            aimingSlot = 0;
            return;
          }
        }
        const ready = press === 5 ? canSpendUlt(ball, PRISM_ULT.energyCost) : cds[press - 1] <= TIME_EPS;
        if (aimingSlot === press) {
          if (convoyBlocksSkillRelease(ball, press)) {
            aimingSlot = 0;
          } else if (ready) {
            fireSlot(ball, press, sample, roster);
          } else {
            aimingSlot = 0;
          }
          return;
        }
        if (ready) {
          aimingSlot = press;
          if (sample.confirmRelease && !convoyBlocksSkillRelease(ball, press)) {
            fireSlot(ball, press, sample, roster);
          }
        }
        return;
      }

      if (sample.confirmRelease && aimingSlot !== 0) {
        const slot = aimingSlot;
        const ready = slot === 5 ? canSpendUlt(ball, PRISM_ULT.energyCost) : cds[slot - 1] <= TIME_EPS;
        if (ready && !convoyBlocksSkillRelease(ball, slot)) {
          fireSlot(ball, slot, sample, roster);
        } else {
          aimingSlot = 0;
        }
      }
    },

    tick(ball, dt, roster) {
      ownerId = ball.id;
      const step = Math.max(0, dt);
      for (let i = 0; i < 4; i += 1) {
        cds[i] = Math.max(0, cds[i] - step);
      }
      if (!ball.inPlay) {
        aimingSlot = 0;
        effect = null;
        stopPrismUlt(ball);
        const out = pendingHits;
        pendingHits = [];
        return out;
      }
      if (consumeAimBreak(ball)) {
        aimingSlot = 0;
      }
      if (skillsBlocked(ball)) {
        aimingSlot = 0;
        if (effect?.kind === 'windup') {
          effect = null;
        }
        stopPrismUlt(ball);
      }
      if (effect?.kind === 'windup') {
        effect.remain -= step;
        if (effect.remain <= TIME_EPS) {
          const cur = effect;
          effect = null;
          pendingHits.push(
            ...castImmediate(
              ball,
              cur.slot,
              cur.aimX,
              cur.aimY,
              roster,
              cur.pointerX,
              cur.pointerY,
              cur.hasPointer,
            ),
          );
        }
      }

      const out = pendingHits;
      pendingHits = [];
      return out;
    },

    afterPhysics(_ball, _dt, _roster, _wallHit) {
      return [];
    },

    reset() {
      aimingSlot = 0;
      cds[0] = 0;
      cds[1] = 0;
      cds[2] = 0;
      cds[3] = 0;
      effect = null;
      pendingHits = [];
      ownerId = -1;
    },

    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getWindup: (): WindupInfo | null => {
      if (effect?.kind !== 'windup') {
        return null;
      }
      return {
        slot: effect.slot,
        remain: effect.remain,
      };
    },
    isHardBusy: () => effect !== null,
    isDisplacing: () => ownerId >= 0 && getPrismUltState(ownerId) !== null,
    capSkillCd(slot, maxRemain) {
      cds[slot - 1] = Math.min(cds[slot - 1], Math.max(0, maxRemain));
    },
    getHero: (): HeroId => 'prism',
  };
}
