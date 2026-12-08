import type { BallBody } from '../core/ballBody';
import { resolveHitAttackKind, type CollisionHit } from '../core/collisionDamage';
import type { KnockoutNotice } from '../core/matchSession';

export type CombatAudio = {
  unlock: () => void;
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  playHits: (hits: readonly CollisionHit[], balls: readonly BallBody[]) => void;
  playKnockouts: (notices: readonly KnockoutNotice[]) => void;
  playWallBounce: (heavy?: boolean) => void;
  playUltCast: () => void;
};

type WebAudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

function createAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const ctor = window.AudioContext ?? (window as WebAudioWindow).webkitAudioContext;
  if (!ctor) {
    return null;
  }
  try {
    return new ctor();
  } catch {
    return null;
  }
}

/**
 * 零外部资产程序化中古战场音效引擎（Web Audio API）：
 * - 枪尖普攻：锻铁高频金属泛音 + 短促噪声撞甲；
 * - 拼枪破势：清脆双钢交鸣“铛！”；
 * - 技能命中：低中频秘术共鸣和弦；
 * - 撞墙/撞桩：沉闷木铁弹性闷响；
 * - 必杀释放 & 击破终结：中古号角双音与破甲爆裂。
 */
export function createCombatAudio(): CombatAudio {
  let ctx: AudioContext | null = null;
  let muted = false;
  let noiseBuf: AudioBuffer | null = null;
  const lastPlayed = new Map<string, number>();

  const ensureCtx = (): AudioContext | null => {
    if (muted) {
      return null;
    }
    if (!ctx) {
      ctx = createAudioContext();
    }
    if (!ctx) {
      return null;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  };

  const getNoise = (ac: AudioContext): AudioBuffer => {
    if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) {
      return noiseBuf;
    }
    const len = Math.floor(ac.sampleRate * 0.22);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuf = buf;
    return buf;
  };

  const throttled = (key: string, minGapMs: number): boolean => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastPlayed.get(key) ?? -1e9;
    if (now - prev < minGapMs) {
      return true;
    }
    lastPlayed.set(key, now);
    return false;
  };

  const tone = (
    ac: AudioContext,
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    delay = 0,
  ): void => {
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, f0), t0);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.012, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.015);
  };

  const noiseBurst = (
    ac: AudioContext,
    freq: number,
    q: number,
    dur: number,
    vol: number,
    delay = 0,
  ): void => {
    const t0 = ac.currentTime + delay;
    const src = ac.createBufferSource();
    src.buffer = getNoise(ac);
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t0);
    filter.Q.setValueAtTime(q, t0);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.01);
  };

  const playBasicHit = (heavy: boolean, joustWin: boolean): void => {
    if (throttled(joustWin ? 'joust' : 'basic', joustWin ? 60 : 45)) {
      return;
    }
    const ac = ensureCtx();
    if (!ac) {
      return;
    }
    if (joustWin) {
      // 拼枪破势：清脆双钢“铛！”+ 重击低频冲击
      tone(ac, 'triangle', 1480, 1120, 0.19, 0.13);
      tone(ac, 'sine', 2210, 1780, 0.22, 0.09, 0.01);
      tone(ac, 'sine', 165, 58, 0.14, 0.14);
      noiseBurst(ac, 2600, 3.2, 0.09, 0.11);
      return;
    }
    const baseVol = heavy ? 0.13 : 0.085;
    tone(ac, 'triangle', heavy ? 980 : 760, 260, heavy ? 0.12 : 0.085, baseVol);
    tone(ac, 'sine', heavy ? 190 : 140, 62, 0.09, baseVol * 0.9);
    noiseBurst(ac, heavy ? 2100 : 1650, 2.0, 0.065, baseVol * 0.85);
  };

  const playSkillHit = (heavy: boolean): void => {
    if (throttled('skill', heavy ? 55 : 95)) {
      return;
    }
    const ac = ensureCtx();
    if (!ac) {
      return;
    }
    const vol = heavy ? 0.11 : 0.065;
    tone(ac, 'sine', heavy ? 520 : 420, heavy ? 290 : 320, heavy ? 0.18 : 0.11, vol);
    tone(ac, 'triangle', heavy ? 780 : 620, heavy ? 460 : 480, heavy ? 0.16 : 0.09, vol * 0.65, 0.012);
  };

  const playKnockout = (bounty: boolean): void => {
    if (throttled('ko', 90)) {
      return;
    }
    const ac = ensureCtx();
    if (!ac) {
      return;
    }
    // 破甲爆裂 + 中古号角五度上扬
    noiseBurst(ac, 950, 1.1, 0.18, 0.14);
    tone(ac, 'sine', 130, 44, 0.24, 0.16);
    tone(ac, 'sawtooth', 330, 330, 0.16, 0.055, 0.02);
    tone(ac, 'sawtooth', bounty ? 495 : 440, bounty ? 524 : 440, 0.28, 0.065, 0.12);
    if (bounty) {
      tone(ac, 'triangle', 660, 660, 0.3, 0.06, 0.2);
    }
  };

  return {
    unlock() {
      ensureCtx();
    },
    setMuted(next) {
      muted = next;
    },
    isMuted: () => muted,
    playHits(hits, _balls) {
      if (muted || hits.length === 0) {
        return;
      }
      let bestBasic: CollisionHit | null = null;
      let bestSkill: CollisionHit | null = null;
      let joustWin = false;
      for (const hit of hits) {
        if (hit.damage <= 0 || hit.sourceId === hit.victimId) {
          continue;
        }
        if (hit.joustResult === 'win') {
          joustWin = true;
        }
        const kind = resolveHitAttackKind(hit);
        if (kind === 'basic') {
          if (!bestBasic || hit.damage > bestBasic.damage) {
            bestBasic = hit;
          }
        } else if (hit.damage >= 2.2) {
          if (!bestSkill || hit.damage > bestSkill.damage) {
            bestSkill = hit;
          }
        }
      }
      if (bestBasic) {
        playBasicHit(bestBasic.damage >= 22 || !!bestBasic.activeRamCrit, joustWin);
      } else if (bestSkill) {
        playSkillHit(bestSkill.damage >= 20);
      }
    },
    playKnockouts(notices) {
      if (muted || notices.length === 0) {
        return;
      }
      const anyBounty = notices.some((n) => n.bountyShutdown);
      playKnockout(anyBounty);
    },
    playWallBounce(heavy = false) {
      if (muted || throttled('wall', 75)) {
        return;
      }
      const ac = ensureCtx();
      if (!ac) {
        return;
      }
      tone(ac, 'sine', heavy ? 155 : 120, 58, 0.085, heavy ? 0.075 : 0.045);
      noiseBurst(ac, 620, 1.4, 0.045, heavy ? 0.05 : 0.03);
    },
    playUltCast() {
      if (muted || throttled('ult', 140)) {
        return;
      }
      const ac = ensureCtx();
      if (!ac) {
        return;
      }
      tone(ac, 'triangle', 220, 440, 0.22, 0.09);
      tone(ac, 'sawtooth', 330, 495, 0.26, 0.055, 0.04);
    },
  };
}
