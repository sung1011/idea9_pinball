import type { BallBody } from '../core/ballBody';
import { resolveHitAttackKind, type CollisionHit } from '../core/collisionDamage';
import type { KnockoutNotice } from '../core/matchSession';

export const COMBAT_FEEL = {
  /** 普攻重击/主动撞破限顿帧（秒） */
  heavyHitstopSec: 0.04,
  /** 拼枪压制胜出顿帧（秒） */
  joustHitstopSec: 0.052,
  /** 击破终结顿帧（秒） */
  knockoutHitstopSec: 0.068,
  /** 单次受击闪白时长（秒） */
  hurtFlashSec: 0.115,
  /** 枪尖 CD 转好寒光闪时长（秒） */
  spearReadyGlintSec: 0.26,
  /** 镜头微震最大偏移（世界格） */
  maxShakeGrid: 0.34,
} as const;

export type CombatFeel = {
  /** 根据本帧命中与击破注入顿帧、方向性微震与受击闪白 */
  onCombatFrame: (
    hits: readonly CollisionHit[],
    knockouts: readonly KnockoutNotice[],
    balls: readonly BallBody[],
  ) => void;
  /** 检测各单位枪尖 CD 刚刚归零，触发矛尖就绪寒光 */
  trackSpearReady: (balls: readonly BallBody[]) => void;
  /** 撞墙/撞桩微震 */
  onWallBounce: (intensity?: number) => void;
  /** 推进顿帧与弹簧微震；返回本帧应推进的物理 dt（顿帧中返回 0） */
  tick: (rawDt: number) => { simDt: number; shakeX: number; shakeY: number };
  hurtFlashOf: (ballId: number) => number;
  spearReadyOf: (ballId: number) => number;
  clear: () => void;
};

/**
 * 战斗打击感反馈调度器（纯表现层，绝不改物理数值）：
 * - 分档短顿帧（Hitstop）：重击/拼枪压制/击破给 40~68ms 瞬顿；
 * - 方向性弹簧微震（Camera Shake）：沿撞击方向轻震迅速收敛；
 * - 受击闪白（Hurt Flash）与枪尖 1.5s CD 就绪寒光（Spear Glint）。
 */
export function createCombatFeel(): CombatFeel {
  let hitstopRemain = 0;
  let shakeMag = 0;
  let shakeDirX = 1;
  let shakeDirY = 0;
  let shakePhase = 0;
  const hurtFlash = new Map<number, number>();
  const spearGlint = new Map<number, number>();
  const prevSpearCd = new Map<number, number>();

  const pushShake = (mag: number, dx: number, dy: number): void => {
    const len = Math.hypot(dx, dy);
    if (len > 1e-5) {
      shakeDirX = dx / len;
      shakeDirY = dy / len;
    }
    shakeMag = Math.min(COMBAT_FEEL.maxShakeGrid, Math.max(shakeMag, mag));
    shakePhase = 0;
  };

  return {
    onCombatFrame(hits, knockouts, balls) {
      const byId = new Map<number, BallBody>();
      for (const b of balls) {
        byId.set(b.id, b);
      }

      for (const hit of hits) {
        if (hit.damage <= 0 || hit.sourceId === hit.victimId) {
          continue;
        }
        const victim = byId.get(hit.victimId);
        const source = byId.get(hit.sourceId);
        if (victim && hit.damage >= 2.2) {
          hurtFlash.set(victim.id, COMBAT_FEEL.hurtFlashSec);
        }
        const dx = victim && source ? victim.x - source.x : 1;
        const dy = victim && source ? victim.y - source.y : 0;
        const kind = resolveHitAttackKind(hit);

        if (hit.joustResult === 'win') {
          hitstopRemain = Math.max(hitstopRemain, COMBAT_FEEL.joustHitstopSec);
          pushShake(0.24, dx, dy);
        } else if (hit.activeRamCrit || hit.damage >= 25) {
          hitstopRemain = Math.max(hitstopRemain, COMBAT_FEEL.heavyHitstopSec);
          pushShake(0.2, dx, dy);
        } else if (kind === 'basic' && hit.damage >= 10) {
          pushShake(0.11, dx, dy);
        } else if (kind === 'skill' && hit.damage >= 16) {
          pushShake(0.14, dx, dy);
        }
      }

      if (knockouts.length > 0) {
        hitstopRemain = Math.max(hitstopRemain, COMBAT_FEEL.knockoutHitstopSec);
        pushShake(0.32, 0.7, -0.7);
      }
    },
    trackSpearReady(balls) {
      for (const ball of balls) {
        const prev = prevSpearCd.get(ball.id) ?? 0;
        if (ball.inPlay && prev > 1e-4 && ball.spearCdRemain <= 1e-4) {
          spearGlint.set(ball.id, COMBAT_FEEL.spearReadyGlintSec);
        }
        prevSpearCd.set(ball.id, ball.inPlay ? ball.spearCdRemain : 0);
      }
    },
    onWallBounce(intensity = 0.07) {
      pushShake(Math.min(0.12, intensity), 1, 0.4);
    },
    tick(rawDt) {
      const step = Math.max(0, Math.min(rawDt, 0.05));
      for (const [id, rem] of hurtFlash) {
        const next = rem - step;
        if (next <= 0) {
          hurtFlash.delete(id);
        } else {
          hurtFlash.set(id, next);
        }
      }
      for (const [id, rem] of spearGlint) {
        const next = rem - step;
        if (next <= 0) {
          spearGlint.delete(id);
        } else {
          spearGlint.set(id, next);
        }
      }

      let shakeX = 0;
      let shakeY = 0;
      if (shakeMag > 0.004) {
        shakePhase += step * 52;
        const osc = Math.cos(shakePhase);
        const perp = Math.sin(shakePhase * 1.37) * 0.35;
        shakeX = (shakeDirX * osc - shakeDirY * perp) * shakeMag;
        shakeY = (shakeDirY * osc + shakeDirX * perp) * shakeMag;
        shakeMag *= Math.exp(-15 * step);
        if (shakeMag < 0.004) {
          shakeMag = 0;
        }
      }

      if (hitstopRemain > 0) {
        hitstopRemain = Math.max(0, hitstopRemain - step);
        return { simDt: 0, shakeX, shakeY };
      }
      return { simDt: step, shakeX, shakeY };
    },
    hurtFlashOf(ballId) {
      const rem = hurtFlash.get(ballId) ?? 0;
      return Math.max(0, Math.min(1, rem / COMBAT_FEEL.hurtFlashSec));
    },
    spearReadyOf(ballId) {
      const rem = spearGlint.get(ballId) ?? 0;
      return Math.max(0, Math.min(1, rem / COMBAT_FEEL.spearReadyGlintSec));
    },
    clear() {
      hitstopRemain = 0;
      shakeMag = 0;
      shakePhase = 0;
      hurtFlash.clear();
      spearGlint.clear();
      prevSpearCd.clear();
    },
  };
}
