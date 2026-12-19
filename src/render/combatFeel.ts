import type { BallBody } from '../core/ballBody';
import { resolveHitAttackKind, type CollisionHit } from '../core/collisionDamage';
import type { KnockoutNotice } from '../core/matchSession';

export const COMBAT_FEEL = {
  /** 普攻重击/主动撞破限顿帧（秒） */
  heavyHitstopSec: 0.042,
  /** 玩家必杀启动瞬顿（秒） */
  ultHitstopSec: 0.048,
  /** 拼枪压制胜出顿帧（秒） */
  joustHitstopSec: 0.056,
  /** 击破终结顿帧（秒） */
  knockoutHitstopSec: 0.072,
  /** 玩家阵亡瞬顿（秒） */
  playerDeathHitstopSec: 0.06,
  /** 玩家击破后的电影感微慢放尾韵时长（秒） */
  koSlowMoSec: 0.16,
  /** 击破微慢放时间缩放倍率 */
  koSlowMoScale: 0.42,
  /** 单次受击闪白时长（秒） */
  hurtFlashSec: 0.115,
  /** 枪尖 CD 转好寒光闪时长（秒） */
  spearReadyGlintSec: 0.26,
  /** 镜头微震最大偏移（世界格） */
  maxShakeGrid: 0.42,
  /** 瞬时镜头微推进上限（+4.4%，约 180ms 弹性回正） */
  maxZoomPunch: 0.044,
  /** 屏边高光脉冲最大不透明度（克制不晃眼） */
  maxFlashAlpha: 0.22,
  /** 受重创绯红边缘脉冲最大不透明度 */
  maxDamageVignetteAlpha: 0.32,
  /** 大地图非玩家事件空间裁剪半径（世界格）：超过此距离的 AI 互斗不震屏不顿帧 */
  spatialNearCutoffGrid: 12,
} as const;

export type CombatFeelFrameOpts = {
  /** 玩家单位 ID；提供后开启玩家中心空间过滤（远端 AI 互斗不顿帧/不震屏） */
  playerId?: number;
  /** 聆听/视口参考点（默认取 playerId 对应骑士位置） */
  listenerPos?: { x: number; y: number };
  /** 是否允许玩家击破触发 160ms 微慢放尾韵（竞速/弹珠等非击杀竞分模式可关闭） */
  allowKoSlowMo?: boolean;
};

export type CombatFeelUltOpts = {
  isPlayer: boolean;
  pos?: { x: number; y: number };
  listenerPos?: { x: number; y: number };
  color?: number;
};

export type ImpactAccentKind = 'parry' | 'goal' | 'bombExplode' | 'jackpot' | 'perfectStart';

export type CombatFeelTick = {
  simDt: number;
  shakeX: number;
  shakeY: number;
  zoomPunch: number;
  flashAlpha: number;
  flashColor: number;
  damageVignetteAlpha: number;
  hitstopActive: boolean;
  slowMoActive: boolean;
};

export type CombatFeel = {
  /** 根据本帧命中与击破注入分级顿帧、空间过滤微震、镜头微推、闪光与受击反馈 */
  onCombatFrame: (
    hits: readonly CollisionHit[],
    knockouts: readonly KnockoutNotice[],
    balls: readonly BallBody[],
    opts?: CombatFeelFrameOpts,
  ) => void;
  /** 英雄必杀启动反馈：玩家必杀给瞬顿 + 镜头微推 + 英雄色屏边光晕，近距敌骑给轻震 */
  onUltCast: (opts: CombatFeelUltOpts) => void;
  /** 特殊玩法高光（马球进球 / 炙弹爆破 / 弹珠大奖 / 狂飙完美起步 / 铁砧圣盾弹反） */
  onImpactAccent: (kind: ImpactAccentKind, isPlayer?: boolean) => void;
  /** 检测各单位枪尖 CD 刚刚归零，触发矛尖就绪寒光 */
  trackSpearReady: (balls: readonly BallBody[]) => void;
  /** 撞墙/撞桩微震 */
  onWallBounce: (intensity?: number) => void;
  /** 推进顿帧、微慢放、弹簧微震与屏边脉冲；返回本帧应推进的物理 dt（顿帧中返回 0） */
  tick: (rawDt: number) => CombatFeelTick;
  hurtFlashOf: (ballId: number) => number;
  spearReadyOf: (ballId: number) => number;
  clear: () => void;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * 战斗打击感反馈调度器（纯表现层，绝不改物理数值）：
 * - 玩家中心空间过滤：大地图上 12 格外的 AI 互斗绝不冻结或晃动玩家视角；
 * - 5 档分级顿帧（Hitstop）：重击 42ms / 必杀 48ms / 拼枪破势 56ms / 击破终结 72ms；
 * - 玩家击破接续 160ms 微慢放尾韵（0.42×），赋予街机终结电影感；
 * - 方向性弹簧微震 + 镜头弹性微推进（Zoom Punch）+ 屏边高光/绯红受创脉动。
 */
export function createCombatFeel(): CombatFeel {
  let hitstopRemain = 0;
  let koSlowMoRemain = 0;
  let shakeMag = 0;
  let shakeDirX = 1;
  let shakeDirY = 0;
  let shakePhase = 0;
  let zoomPunch = 0;
  let flashAlpha = 0;
  let flashColor = 0xffe074;
  let damageVignetteAlpha = 0;
  const hurtFlash = new Map<number, number>();
  const spearGlint = new Map<number, number>();
  const prevSpearCd = new Map<number, number>();

  const pushShake = (mag: number, dx: number, dy: number): void => {
    if (mag <= 1e-4) {
      return;
    }
    const len = Math.hypot(dx, dy);
    if (len > 1e-5) {
      shakeDirX = dx / len;
      shakeDirY = dy / len;
    }
    shakeMag = Math.min(COMBAT_FEEL.maxShakeGrid, Math.max(shakeMag, mag));
    shakePhase = 0;
  };

  const pushZoom = (amount: number): void => {
    if (amount <= 1e-4) {
      return;
    }
    zoomPunch = Math.min(COMBAT_FEEL.maxZoomPunch, Math.max(zoomPunch, amount));
  };

  const pushFlash = (alpha: number, color: number): void => {
    const clamped = Math.min(COMBAT_FEEL.maxFlashAlpha, alpha);
    if (clamped >= flashAlpha) {
      flashAlpha = clamped;
      flashColor = color;
    }
  };

  const pushDamageVignette = (alpha: number): void => {
    damageVignetteAlpha = Math.min(COMBAT_FEEL.maxDamageVignetteAlpha, Math.max(damageVignetteAlpha, alpha));
  };

  const spatialWeight = (
    hasPlayerScope: boolean,
    involvesPlayer: boolean,
    pos: { x: number; y: number } | null,
    listener: { x: number; y: number } | null,
  ): { weight: number; allowHitstop: boolean; allowZoom: boolean } => {
    if (!hasPlayerScope || involvesPlayer) {
      return { weight: 1, allowHitstop: true, allowZoom: true };
    }
    if (!pos || !listener) {
      return { weight: 0.35, allowHitstop: false, allowZoom: false };
    }
    const dist = Math.hypot(pos.x - listener.x, pos.y - listener.y);
    if (dist > COMBAT_FEEL.spatialNearCutoffGrid) {
      return { weight: 0, allowHitstop: false, allowZoom: false };
    }
    const nearT = clamp(1 - dist / COMBAT_FEEL.spatialNearCutoffGrid, 0, 1);
    return {
      weight: 0.22 + 0.43 * nearT,
      allowHitstop: false,
      allowZoom: false,
    };
  };

  return {
    onCombatFrame(hits, knockouts, balls, opts) {
      const byId = new Map<number, BallBody>();
      let playerBall: BallBody | null = null;
      for (const b of balls) {
        byId.set(b.id, b);
        if (opts?.playerId !== undefined && b.id === opts.playerId) {
          playerBall = b;
        }
      }
      const hasPlayerScope = opts?.playerId !== undefined;
      const listener = opts?.listenerPos ?? (playerBall ? { x: playerBall.x, y: playerBall.y } : null);

      for (const hit of hits) {
        if (hit.damage <= 0 || hit.sourceId === hit.victimId) {
          continue;
        }
        const victim = byId.get(hit.victimId);
        const source = byId.get(hit.sourceId);
        if (victim && hit.damage >= 2.2) {
          hurtFlash.set(victim.id, COMBAT_FEEL.hurtFlashSec);
        }

        const playerIsAttacker = hasPlayerScope && hit.sourceId === opts!.playerId;
        const playerIsVictim = hasPlayerScope && hit.victimId === opts!.playerId;
        const involvesPlayer = playerIsAttacker || playerIsVictim;

        if (playerIsVictim && hit.damage >= 16) {
          const sev = clamp((hit.damage - 12) / 28, 0.38, 1);
          pushDamageVignette(sev * COMBAT_FEEL.maxDamageVignetteAlpha);
        }

        const eventPos = victim ? { x: victim.x, y: victim.y } : source ? { x: source.x, y: source.y } : null;
        const sw = spatialWeight(hasPlayerScope, involvesPlayer, eventPos, listener);
        if (sw.weight <= 0) {
          continue;
        }

        const dx = victim && source ? victim.x - source.x : 1;
        const dy = victim && source ? victim.y - source.y : 0;
        const kind = resolveHitAttackKind(hit);

        if (hit.joustResult === 'win') {
          if (sw.allowHitstop) {
            hitstopRemain = Math.max(hitstopRemain, COMBAT_FEEL.joustHitstopSec);
          }
          pushShake(0.28 * sw.weight, dx, dy);
          if (sw.allowZoom) {
            pushZoom(0.026);
            pushFlash(0.16, 0xffdf78);
          }
        } else if (hit.activeRamCrit || hit.damage >= 25) {
          if (sw.allowHitstop) {
            hitstopRemain = Math.max(hitstopRemain, COMBAT_FEEL.heavyHitstopSec);
          }
          pushShake(0.22 * sw.weight, dx, dy);
          if (sw.allowZoom) {
            pushZoom(0.017);
            if (!hasPlayerScope || playerIsAttacker) {
              pushFlash(0.11, 0xffe49c);
            }
          }
        } else if (kind === 'basic' && hit.damage >= 10) {
          pushShake(0.12 * sw.weight, dx, dy);
          if (sw.allowZoom && hit.spearReach && (!hasPlayerScope || playerIsAttacker)) {
            pushZoom(0.009);
          }
        } else if (kind === 'skill' && hit.damage >= 15) {
          pushShake(0.15 * sw.weight, dx, dy);
          if (sw.allowZoom && hit.damage >= 20) {
            pushZoom(0.012);
          }
        }
      }

      for (const ko of knockouts) {
        const koPlayerKiller = hasPlayerScope && ko.sourceId === opts!.playerId;
        const koPlayerVictim = hasPlayerScope && ko.victimId === opts!.playerId;
        const koInvolvesPlayer = !hasPlayerScope || koPlayerKiller || koPlayerVictim;
        const sw = spatialWeight(hasPlayerScope, koInvolvesPlayer, { x: ko.x, y: ko.y }, listener);
        if (sw.weight <= 0) {
          continue;
        }
        const highSpectacle = Boolean(ko.bountyShutdown || ko.pitKill || (ko.killerStreak ?? 1) >= 2);
        if (koPlayerVictim && !koPlayerKiller) {
          hitstopRemain = Math.max(hitstopRemain, COMBAT_FEEL.playerDeathHitstopSec);
          pushShake(0.36, -0.7, 0.7);
          pushZoom(0.028);
          pushDamageVignette(COMBAT_FEEL.maxDamageVignetteAlpha);
        } else if (koInvolvesPlayer) {
          hitstopRemain = Math.max(hitstopRemain, COMBAT_FEEL.knockoutHitstopSec);
          pushShake(highSpectacle ? 0.42 : 0.36, 0.7, -0.7);
          pushZoom(highSpectacle ? COMBAT_FEEL.maxZoomPunch : 0.036);
          pushFlash(highSpectacle ? COMBAT_FEEL.maxFlashAlpha : 0.18, ko.pitKill ? 0xff7b36 : 0xffe074);
          if (opts?.allowKoSlowMo !== false && (koPlayerKiller || !hasPlayerScope)) {
            koSlowMoRemain = Math.max(koSlowMoRemain, COMBAT_FEEL.koSlowMoSec);
          }
        } else {
          const dx = listener ? ko.x - listener.x : 0.7;
          const dy = listener ? ko.y - listener.y : -0.7;
          pushShake(0.24 * sw.weight, dx, dy);
        }
      }
    },
    onUltCast({ isPlayer, pos, listenerPos, color = 0xffd76a }) {
      if (isPlayer) {
        hitstopRemain = Math.max(hitstopRemain, COMBAT_FEEL.ultHitstopSec);
        pushShake(0.26, 0, -1);
        pushZoom(0.032);
        pushFlash(0.18, color);
        return;
      }
      if (!pos || !listenerPos) {
        return;
      }
      const dist = Math.hypot(pos.x - listenerPos.x, pos.y - listenerPos.y);
      if (dist > COMBAT_FEEL.spatialNearCutoffGrid) {
        return;
      }
      const t = clamp(1 - dist / COMBAT_FEEL.spatialNearCutoffGrid, 0.25, 0.72);
      pushShake(0.16 * t, pos.x - listenerPos.x, pos.y - listenerPos.y);
      pushZoom(0.014 * t);
      pushFlash(0.09 * t, color);
    },
    onImpactAccent(kind, isPlayer = true) {
      if (kind === 'goal') {
        pushShake(0.32, 1, 0);
        pushZoom(0.032);
        pushFlash(0.19, isPlayer ? 0xffe074 : 0x60a5fa);
      } else if (kind === 'bombExplode') {
        pushShake(0.38, 0.6, -0.8);
        pushZoom(0.036);
        pushFlash(0.2, 0xff6b35);
      } else if (kind === 'jackpot') {
        pushShake(0.2, 0, -1);
        pushZoom(0.024);
        pushFlash(0.16, 0xfde047);
      } else if (kind === 'perfectStart') {
        pushShake(0.18, 1, 0);
        pushZoom(0.024);
        pushFlash(0.14, 0x7dd3fc);
      } else {
        // parry / anvil / sanctuary 弹反挡格
        pushShake(0.16, 0.8, 0.4);
        pushZoom(0.014);
        pushFlash(0.1, 0xfef08a);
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
        shakePhase += step * 54;
        const osc = Math.cos(shakePhase);
        const perp = Math.sin(shakePhase * 1.37) * 0.35;
        shakeX = (shakeDirX * osc - shakeDirY * perp) * shakeMag;
        shakeY = (shakeDirY * osc + shakeDirX * perp) * shakeMag;
        shakeMag *= Math.exp(-15 * step);
        if (shakeMag < 0.004) {
          shakeMag = 0;
        }
      }

      const curZoom = zoomPunch;
      if (zoomPunch > 0) {
        zoomPunch *= Math.exp(-14 * step);
        if (zoomPunch < 0.0005) {
          zoomPunch = 0;
        }
      }

      const curFlash = flashAlpha;
      if (flashAlpha > 0) {
        flashAlpha *= Math.exp(-12 * step);
        if (flashAlpha < 0.002) {
          flashAlpha = 0;
        }
      }

      const curDamageVignette = damageVignetteAlpha;
      if (damageVignetteAlpha > 0) {
        damageVignetteAlpha *= Math.exp(-6.5 * step);
        if (damageVignetteAlpha < 0.002) {
          damageVignetteAlpha = 0;
        }
      }

      if (hitstopRemain > 0) {
        hitstopRemain = Math.max(0, hitstopRemain - step);
        return {
          simDt: 0,
          shakeX,
          shakeY,
          zoomPunch: curZoom,
          flashAlpha: curFlash,
          flashColor,
          damageVignetteAlpha: curDamageVignette,
          hitstopActive: true,
          slowMoActive: false,
        };
      }

      if (koSlowMoRemain > 0) {
        koSlowMoRemain = Math.max(0, koSlowMoRemain - step);
        return {
          simDt: step * COMBAT_FEEL.koSlowMoScale,
          shakeX,
          shakeY,
          zoomPunch: curZoom,
          flashAlpha: curFlash,
          flashColor,
          damageVignetteAlpha: curDamageVignette,
          hitstopActive: false,
          slowMoActive: true,
        };
      }

      return {
        simDt: step,
        shakeX,
        shakeY,
        zoomPunch: curZoom,
        flashAlpha: curFlash,
        flashColor,
        damageVignetteAlpha: curDamageVignette,
        hitstopActive: false,
        slowMoActive: false,
      };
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
      koSlowMoRemain = 0;
      shakeMag = 0;
      shakePhase = 0;
      zoomPunch = 0;
      flashAlpha = 0;
      damageVignetteAlpha = 0;
      hurtFlash.clear();
      spearGlint.clear();
      prevSpearCd.clear();
    },
  };
}
