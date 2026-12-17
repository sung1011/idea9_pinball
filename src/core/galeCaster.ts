import { arenaHeight, arenaWidth } from './arenaBounds';
import { consumeAimBreak, openActiveRam, skillsBlocked, type BallBody } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import {
  clearGaleBoomerang,
  getGaleBoomerang,
  launchGaleBoomerang,
  launchGaleCyclone,
  placeGaleSlipstream,
  spawnGaleBurst,
  spawnMiniGaleCyclone,
  startGaleStormUlt,
} from './galeFields';
import { convoyBlocksSkillRelease } from './hookBrakeConvoy';
import {
  GALE_BOOMERANG,
  GALE_SWALLOW,
  galeIsDisplace,
  galeSkillCd,
  galeWindup,
} from '../heroes/galeKit';
import type { HeroId } from '../heroes/heroIds';
import { RING_TRAP } from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { tryWavePoloBall } from './poloBall';
import type { SkillCaster, SkillCds, WindupInfo } from './skillCaster';
import { applySkillDamage } from './skillHits';
import { distToSegment, pickEnemiesAround, unitVec } from './skillQuery';
import { setFacingFrom } from './skillStub';
import { resolveTechBranch } from './techIds';
import { flashEnemyTrapBlock, isInEnemyTrap } from './trapZones';
import { canSpendUlt, spendUltEnergy } from './ultEnergy';

const TIME_EPS = 1e-7;

type Effect =
  | { kind: 'windup'; slot: SkillSlot; remain: number; aimX: number; aimY: number }
  | { kind: 'evadeDash'; dirX: number; dirY: number; remain: number };

type SwallowEcho = {
  x: number;
  y: number;
  remain: number;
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

function nearestEnemyOf(ball: BallBody, roster: readonly BallBody[]): BallBody | null {
  let best: BallBody | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const foe of roster) {
    if (!foe.inPlay || foe.id === ball.id || foe.invincibleRemain > 0) {
      continue;
    }
    if (foe.team && ball.team && foe.team === ball.team) {
      continue;
    }
    const d = Math.hypot(foe.x - ball.x, foe.y - ball.y);
    if (d < bestD) {
      bestD = d;
      best = foe;
    }
  }
  return best;
}

/** 风镰施放器：1 旋镰 / 2 风轨 / 3 燕返 / 4 龙卷 / 5 暴风骑阵（全 4 槽支持双刀流/龙卷控场流二选一）。 */
export function createGaleCaster(
  getTechs?: () => import('./techIds').CombatTechSnapshot,
): SkillCaster {
  let aimingSlot: SkillSlot | 0 = 0;
  const cds = emptyCds();
  let effect: Effect | null = null;
  let swallowEcho: SwallowEcho | null = null;
  let pendingHits: CollisionHit[] = [];

  const startCd = (slot: SkillSlot): void => {
    if (slot <= 4) {
      cds[slot - 1] = galeSkillCd(slot);
    }
  };

  const punishDisplace = (slot: SkillSlot, ball?: BallBody): void => {
    if (slot <= 4) {
      cds[slot - 1] = RING_TRAP.punishCd;
    }
    aimingSlot = 0;
    effect = null;
    if (ball) {
      flashEnemyTrapBlock(ball);
    }
  };

  const blockedByTrap = (ball: BallBody, slot: SkillSlot): boolean =>
    galeIsDisplace(slot) && isInEnemyTrap(ball);

  const fireWindBoltLine = (
    ball: BallBody,
    startX: number,
    startY: number,
    boltDir: { x: number; y: number },
    roster: readonly BallBody[],
    hits: CollisionHit[],
    alreadyHitIds: Set<number>,
  ): void => {
    const endX = startX + boltDir.x * GALE_SWALLOW.windBoltRange;
    const endY = startY + boltDir.y * GALE_SWALLOW.windBoltRange;
    for (const enemy of roster) {
      if (!enemy.inPlay || enemy.id === ball.id || (enemy.team && ball.team && enemy.team === ball.team)) {
        continue;
      }
      if (distToSegment(enemy.x, enemy.y, startX, startY, endX, endY) <= GALE_SWALLOW.windBoltHalfWidth + enemy.radius) {
        const dmgVal = alreadyHitIds.has(enemy.id) ? Math.round(GALE_SWALLOW.windBoltDamage * 0.65) : GALE_SWALLOW.windBoltDamage;
        alreadyHitIds.add(enemy.id);
        const dmg = applySkillDamage(enemy, ball, dmgVal);
        if (dmg) {
          hits.push(dmg);
        }
      }
    }
    spawnGaleBurst({
      kind: 'windBolt',
      ownerId: ball.id,
      x0: startX,
      y0: startY,
      x1: endX,
      y1: endY,
      remain: 0.34,
      life: 0.34,
    });
  };

  const resolveSwallow = (
    ball: BallBody,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
  ): CollisionHit[] => {
    const dir = unitVec(aimX, aimY) ?? { x: 1, y: 0 };
    const swallowBranch = resolveTechBranch(getTechs?.(), 'galeSwallow');
    const activeBlade = getGaleBoomerang(ball.id);
    const startX = ball.x;
    const startY = ball.y;
    const hits: CollisionHit[] = [];

    if (swallowBranch === 'b') {
      // 龙卷控场流（起风留涡）：起跳原位卷起 2.2s 小型龙卷
      spawnMiniGaleCyclone(ball, startX, startY, -dir.x, -dir.y);
    }

    if (activeBlade) {
      const w = arenaWidth();
      const h = arenaHeight();
      ball.x = Math.max(ball.radius, Math.min(w - ball.radius, activeBlade.x));
      ball.y = Math.max(ball.radius, Math.min(h - ball.radius, activeBlade.y));
      clearGaleBoomerang(ball.id);
      ball.vx = dir.x * GALE_SWALLOW.blinkChaseSpeed;
      ball.vy = dir.y * GALE_SWALLOW.blinkChaseSpeed;
      ball.facingX = dir.x;
      ball.facingY = dir.y;
      openActiveRam(ball);

      for (const { target } of pickEnemiesAround(ball, roster, ball.x, ball.y, GALE_SWALLOW.blinkSlashRadius)) {
        const dmg = applySkillDamage(target, ball, GALE_SWALLOW.blinkSlashDamage);
        if (dmg) {
          hits.push(dmg);
        }
      }
      if (swallowBranch === 'a') {
        // 双刀流（残影二段斩）：重置枪尖并 0.32s 后触发二次风影环斩
        ball.spearCdRemain = 0;
        swallowEcho = { x: ball.x, y: ball.y, remain: 0.32 };
      }
      spawnGaleBurst({
        kind: 'swallowRing',
        ownerId: ball.id,
        x: ball.x,
        y: ball.y,
        radius: GALE_SWALLOW.blinkSlashRadius,
        remain: 0.36,
        life: 0.36,
      });
      return hits;
    }

    const foe = nearestEnemyOf(ball, roster);
    const boltDir =
      foe && Math.hypot(foe.x - startX, foe.y - startY) <= GALE_SWALLOW.windBoltRange + 1.5
        ? (unitVec(foe.x - startX, foe.y - startY) ?? dir)
        : dir;
    tryWavePoloBall(ball, boltDir.x, boltDir.y, 0.38, GALE_SWALLOW.windBoltRange);

    const hitIds = new Set<number>();
    if (swallowBranch === 'a') {
      // 双刀流（无镰交叉双风刃）：左右错角 ±11° 齐射两道破风刃
      const rad = (11 * Math.PI) / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      fireWindBoltLine(ball, startX, startY, { x: boltDir.x * c - boltDir.y * s, y: boltDir.x * s + boltDir.y * c }, roster, hits, hitIds);
      fireWindBoltLine(ball, startX, startY, { x: boltDir.x * c + boltDir.y * s, y: -boltDir.x * s + boltDir.y * c }, roster, hits, hitIds);
    } else {
      fireWindBoltLine(ball, startX, startY, boltDir, roster, hits, hitIds);
    }

    const dashTime = GALE_SWALLOW.evadeDist / GALE_SWALLOW.evadeSpeed;
    ball.allowOverCap = true;
    ball.frictionMul = 0;
    ball.vx = dir.x * GALE_SWALLOW.evadeSpeed;
    ball.vy = dir.y * GALE_SWALLOW.evadeSpeed;
    ball.facingX = dir.x;
    ball.facingY = dir.y;
    openActiveRam(ball);
    effect = { kind: 'evadeDash', dirX: dir.x, dirY: dir.y, remain: dashTime };
    return hits;
  };

  const castImmediate = (
    ball: BallBody,
    slot: SkillSlot,
    aimX: number,
    aimY: number,
    roster: readonly BallBody[],
    preserveFacing = false,
  ): void => {
    if (!preserveFacing) {
      setFacingFrom(ball, aimX, aimY);
    }
    if (slot === 5) {
      startGaleStormUlt(ball);
      return;
    }
    const techs = getTechs?.();
    if (slot === 1) {
      const bladeBranch = resolveTechBranch(techs, 'galeBlade');
      launchGaleBoomerang(ball, aimX, aimY, bladeBranch, () => {
        cds[0] = Math.max(0, cds[0] - GALE_BOOMERANG.cd * GALE_BOOMERANG.catchCdRefundRatio);
      });
    } else if (slot === 2) {
      placeGaleSlipstream(ball, aimX, aimY, resolveTechBranch(techs, 'galeStream'));
    } else if (slot === 3) {
      pendingHits.push(...resolveSwallow(ball, aimX, aimY, roster));
    } else if (slot === 4) {
      launchGaleCyclone(ball, aimX, aimY, resolveTechBranch(techs, 'galeCyclone'));
    }
  };

  const fireSlot = (ball: BallBody, slot: SkillSlot, sample: ActionSample, roster: readonly BallBody[]): void => {
    if (blockedByTrap(ball, slot)) {
      punishDisplace(slot, ball);
      return;
    }
    const dir = aimOf(ball, sample);
    const isPassiveCast = slot === 4 && Boolean(ball.archetypeApplied);
    if (!isPassiveCast) {
      setFacingFrom(ball, dir.x, dir.y);
    }
    if (slot === 5) {
      if (!spendUltEnergy(ball)) {
        aimingSlot = 0;
        return;
      }
    } else {
      startCd(slot);
    }
    aimingSlot = 0;
    const windup = isPassiveCast ? 0 : galeWindup(slot);
    if (windup <= 0) {
      castImmediate(ball, slot, dir.x, dir.y, roster, isPassiveCast);
      return;
    }
    effect = { kind: 'windup', slot, remain: windup, aimX: dir.x, aimY: dir.y };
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
        const ready = press === 5 ? canSpendUlt(ball) : cds[press - 1] <= TIME_EPS;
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

      if (sample.confirmRelease && aimingSlot !== 0 && !convoyBlocksSkillRelease(ball, aimingSlot)) {
        const ready = aimingSlot === 5 ? canSpendUlt(ball) : cds[aimingSlot - 1] <= TIME_EPS;
        if (ready) {
          fireSlot(ball, aimingSlot, sample, roster);
        } else {
          aimingSlot = 0;
        }
      }
    },

    tick(ball, dt, roster) {
      const step = Math.max(0, dt);
      for (let i = 0; i < 4; i += 1) {
        if (cds[i] > 0) {
          cds[i] = Math.max(0, cds[i] - step);
        }
      }
      const out = pendingHits.length > 0 ? pendingHits.splice(0, pendingHits.length) : [];
      if (!ball.inPlay) {
        aimingSlot = 0;
        effect = null;
        swallowEcho = null;
        ball.frictionMul = 1;
        return out;
      }
      if (swallowEcho) {
        swallowEcho.remain -= step;
        if (swallowEcho.remain <= TIME_EPS) {
          const echo = swallowEcho;
          swallowEcho = null;
          for (const { target } of pickEnemiesAround(ball, roster, echo.x, echo.y, GALE_SWALLOW.blinkSlashRadius)) {
            const dmg = applySkillDamage(target, ball, 18);
            if (dmg) {
              out.push(dmg);
            }
          }
          spawnGaleBurst({
            kind: 'swallowRing',
            ownerId: ball.id,
            x: echo.x,
            y: echo.y,
            radius: GALE_SWALLOW.blinkSlashRadius,
            remain: 0.34,
            life: 0.34,
          });
        }
      }
      if (effect?.kind === 'windup') {
        if (skillsBlocked(ball)) {
          effect = null;
          return out;
        }
        effect.remain -= step;
        if (effect.remain <= TIME_EPS) {
          const done = effect;
          effect = null;
          if (blockedByTrap(ball, done.slot)) {
            punishDisplace(done.slot);
            return out;
          }
          castImmediate(ball, done.slot, done.aimX, done.aimY, roster);
          if (pendingHits.length > 0) {
            out.push(...pendingHits.splice(0, pendingHits.length));
          }
        }
      } else if (effect?.kind === 'evadeDash') {
        ball.allowOverCap = true;
        ball.frictionMul = 0;
        ball.vx = effect.dirX * GALE_SWALLOW.evadeSpeed;
        ball.vy = effect.dirY * GALE_SWALLOW.evadeSpeed;
        effect.remain -= step;
        if (effect.remain <= TIME_EPS) {
          ball.frictionMul = 1;
          ball.vx = effect.dirX * 7.2;
          ball.vy = effect.dirY * 7.2;
          effect = null;
        }
      }
      return out;
    },

    afterPhysics() {
      return [];
    },

    reset() {
      aimingSlot = 0;
      cds[0] = 0;
      cds[1] = 0;
      cds[2] = 0;
      cds[3] = 0;
      effect = null;
      swallowEcho = null;
      pendingHits = [];
    },

    getAimingSlot: () => aimingSlot,
    getCds: () => [cds[0], cds[1], cds[2], cds[3]],
    getWindup(): WindupInfo | null {
      if (effect?.kind === 'windup') {
        return { slot: effect.slot, remain: effect.remain };
      }
      return null;
    },
    isHardBusy: () => effect !== null,
    isDisplacing: () => effect?.kind === 'evadeDash',
    capSkillCd(slot, maxRemain) {
      const idx = slot - 1;
      if (cds[idx] > maxRemain) {
        cds[idx] = Math.max(0, maxRemain);
      }
    },
    getHero: (): HeroId => 'gale',
  };
}
