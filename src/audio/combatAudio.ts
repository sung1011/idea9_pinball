import type { BombTagSoundEvent } from '../core/bombTagShared';
import type { RingTiltSoundEvent } from '../core/ringTiltShared';
import type { PinballSoundEvent } from '../core/royalPinballShared';
import type { BallBody } from '../core/ballBody';
import { resolveHitAttackKind, type CollisionHit } from '../core/collisionDamage';
import type { MatchModeId } from '../core/matchMode';
import type { KnockoutNotice, MatchPhase, MatchWinner } from '../core/matchSession';
import type { HeroId } from '../heroes/heroIds';
import type { SkillSlot } from '../input/actionTypes';
import { loadAudioPrefs, normalizeAudioPrefs, saveAudioPrefs, type AudioPrefs } from './audioPrefs';
import { createBattleBgm, type BgmIntensity, type BgmTheme } from './battleBgm';
import { getSoundSamples, type SoundSampleBank } from './soundSamples';

export type { BgmIntensity, BgmTheme };

/** 将玩法模式映射为对应的自适应动态配乐主题 */
export function resolveBgmTheme(mode?: MatchModeId): BgmTheme {
  if (mode === 'ironRally') {
    return 'rally';
  }
  if (mode === 'royalPinball' || mode === 'bombTag' || mode === 'ringTilt' || mode === 'royalPolo') {
    return 'arcade';
  }
  if (mode === 'ironRoyale' || mode === 'bounty8' || mode === 'fourTeams') {
    return 'royale';
  }
  return 'arena';
}

export type SpatialMix = {
  audible: boolean;
  gainMul: number;
  pan: number;
  lowpassHz: number;
};

export type WorldPoint = {
  x: number;
  y: number;
};

export type BattleAudioState = {
  inBattle: boolean;
  phase: MatchPhase;
  timeLeft: number;
  suddenDeath: boolean;
  paused?: boolean;
  winner?: MatchWinner;
  playerWon?: boolean;
  matchId?: string;
  /** 当前玩法模式：驱动 5 套差异化动态配乐主题 */
  mode?: MatchModeId;
  /** 是否在大厅启用轻柔庭院鲁特竖琴配乐（缺省为 false 兼容旧单测） */
  lobbyMusic?: boolean;
  /** 赛点 / 末圈 / 狂热 / 终局决圈等玩法级高潮触发信号 */
  climaxEvent?: boolean;
};

export type WarhorseFoleyInput = {
  dt: number;
  active: boolean;
  speed: number;
  airborne?: boolean;
  braking?: boolean;
  wallRebound?: boolean;
};

export type RallyAudioEventKind =
  | 'bumper'
  | 'pad'
  | 'lap'
  | 'finalLap'
  | 'finish'
  | 'perfectStart'
  | 'huntBoost'
  | 'wrongWay';

export type CombatAudio = {
  unlock: () => void;
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  getPrefs: () => AudioPrefs;
  setPrefs: (patch: Partial<AudioPrefs>) => AudioPrefs;
  getBgmIntensity: () => BgmIntensity;
  getBgmTheme: () => BgmTheme;
  syncBattleState: (state: BattleAudioState) => void;
  tickWarhorseFoley: (input: WarhorseFoleyInput) => void;
  playHits: (hits: readonly CollisionHit[], balls: readonly BallBody[], playerId?: number) => void;
  playKnockouts: (
    notices: readonly KnockoutNotice[],
    playerId?: number,
    listenerPos?: WorldPoint,
  ) => void;
  playWallBounce: (heavy?: boolean, pos?: WorldPoint) => void;
  playUltCast: (hero?: HeroId, pos?: WorldPoint, isPlayer?: boolean) => void;
  playUltReady: () => void;
  playSkillCast: (hero: HeroId, slot: SkillSlot, pos?: WorldPoint, isPlayer?: boolean) => void;
  playShield: (kind: 'gain' | 'absorb', pos?: WorldPoint, isPlayer?: boolean) => void;
  playHeal: (pos?: WorldPoint, isPlayer?: boolean) => void;
  playCc: (kind: 'stun' | 'silence' | 'pin', pos?: WorldPoint, isPlayer?: boolean) => void;
  playPickup: (kind: 'orb' | 'megaOrb' | 'potion', pos?: WorldPoint, isPlayer?: boolean) => void;
  playLavaSinge: (pos?: WorldPoint, isPlayer?: boolean) => void;
  playHookFarPull: (pos?: WorldPoint, isPlayer?: boolean) => void;
  playModeEvent: (kind: 'goal' | 'midpoint' | 'respawn', isAlly?: boolean) => void;
  playRallyEvent: (kind: RallyAudioEventKind) => void;
  playRallyEvents: (events: readonly RallyAudioEventKind[]) => void;
  playBombTagEvent: (kind: BombTagSoundEvent) => void;
  playBombTagEvents: (events: readonly BombTagSoundEvent[]) => void;
  playPinballEvent: (ev: PinballSoundEvent) => void;
  playPinballEvents: (events: readonly PinballSoundEvent[]) => void;
  playRingTiltEvent: (kind: RingTiltSoundEvent) => void;
  playRingTiltEvents: (events: readonly RingTiltSoundEvent[]) => void;
  dispose: () => void;
};

type WebAudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

/** 并发声部软上限，防止多人大混战同帧堆积导致破音或卡顿 */
export const MAX_ACTIVE_VOICES = 14;
/** 远端事件裁剪距离（世界格）：大地图上超过此距离的 AI 互斗静音 */
export const AUDIO_FAR_CUTOFF_GRID = 16;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function semi(n: number): number {
  return Math.pow(2, n / 12);
}

/**
 * 玩家中心空间混音权重：
 * - 玩家本人参与的事件保持 1.0× 满动态与近场清晰高频；
 * - 同屏近距单位按距离温和衰减并做左右立体声定位；
 * - 超过 16 格的大地图远端混战直接裁剪，彻底消除大地图杂音。
 */
export function computeSpatialMix(
  sourceX: number,
  sourceY: number,
  listenerX: number,
  listenerY: number,
  isPlayerInvolved: boolean,
): SpatialMix {
  const dx = sourceX - listenerX;
  const dy = sourceY - listenerY;
  if (isPlayerInvolved) {
    return {
      audible: true,
      gainMul: 1,
      pan: clamp(dx / 15, -0.45, 0.45),
      lowpassHz: 18000,
    };
  }
  const dist = Math.hypot(dx, dy);
  if (dist > AUDIO_FAR_CUTOFF_GRID) {
    return { audible: false, gainMul: 0, pan: 0, lowpassHz: 1800 };
  }
  const t = clamp(dist / AUDIO_FAR_CUTOFF_GRID, 0, 1);
  return {
    audible: true,
    gainMul: clamp(0.6 * (1 - dist / (AUDIO_FAR_CUTOFF_GRID + 1.5)), 0.14, 0.56),
    pan: clamp(dx / 11, -0.75, 0.75),
    lowpassHz: Math.round(6200 - t * 4200),
  };
}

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

type AudioGraph = {
  ac: AudioContext;
  samples: SoundSampleBank;
  masterGain: GainNode;
  duckGain: GainNode;
  sfxBus: GainNode;
  foleyBus: GainNode;
  bgmBus: GainNode;
  fanfareBus: GainNode;
  reverbSend: GainNode;
  compressor: DynamicsCompressorNode;
};

/**
 * 中古骑士战场混合音效引擎（Web Audio API + 预烘焙 PCM 采样库）：
 * - 压限总线 + 沙场短混响 + 玩家中心空间立体声混音 + 侧链闪避 + 并发声部上限；
 * - 轻量化循环战鼓/号角 BGM（常态/决胜双档自适应）+ 赛程倒计时/开闸/胜负号角；
 * - 随玩家马速自适应的 4 拍草沙马蹄节拍、疾驰风声与急刹刨土；
 * - 9 位骑士专属材质技能音色 + 命中/受击分离 + 必杀满能提醒 + 战意金球/熔坑/马球全覆盖。
 */
export function createCombatAudio(initialPrefs?: Partial<AudioPrefs>): CombatAudio {
  let prefs: AudioPrefs = initialPrefs
    ? normalizeAudioPrefs({ ...loadAudioPrefs(), ...initialPrefs })
    : loadAudioPrefs();
  let graph: AudioGraph | null = null;
  let unlocked = false;
  let activeVoices = 0;
  let listenerX = 12;
  let listenerY = 7;
  const lastPlayed = new Map<string, number>();

  // 赛程状态追踪
  let prevPhase: MatchPhase | null = null;
  let prevCountdownSec = -1;
  let playedResultMatchId = '';
  let wasBraking = false;
  let wasWallRebound = false;
  let gallopTimer = 0;
  let gallopBeat = 0;
  let windTimer = 0;

  const GALLOP_BEAT_RATIOS = [0.16, 0.21, 0.19, 0.44] as const;

  const syncBusGains = (): void => {
    if (!graph) {
      return;
    }
    const now = graph.ac.currentTime;
    const sfxTarget = prefs.sfxEnabled ? prefs.sfxVolume : 0;
    const ambTarget = prefs.sfxEnabled && prefs.ambienceEnabled ? prefs.ambienceVolume : 0;
    graph.masterGain.gain.setTargetAtTime(sfxTarget, now, 0.025);
    graph.bgmBus.gain.setTargetAtTime(ambTarget, now, 0.08);
    graph.foleyBus.gain.setTargetAtTime(ambTarget * 0.9, now, 0.05);
  };

  const buildGraph = (ac: AudioContext): AudioGraph => {
    const samples = getSoundSamples(ac);
    const compressor = ac.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ac.currentTime);
    compressor.knee.setValueAtTime(12, ac.currentTime);
    compressor.ratio.setValueAtTime(6, ac.currentTime);
    compressor.attack.setValueAtTime(0.004, ac.currentTime);
    compressor.release.setValueAtTime(0.15, ac.currentTime);
    compressor.connect(ac.destination);

    const masterGain = ac.createGain();
    masterGain.gain.setValueAtTime(prefs.sfxEnabled ? prefs.sfxVolume : 0, ac.currentTime);
    masterGain.connect(compressor);

    const duckGain = ac.createGain();
    duckGain.gain.setValueAtTime(1, ac.currentTime);
    duckGain.connect(masterGain);

    const sfxBus = ac.createGain();
    sfxBus.gain.setValueAtTime(1, ac.currentTime);
    sfxBus.connect(duckGain);

    const reverbSend = ac.createGain();
    reverbSend.gain.setValueAtTime(0.2, ac.currentTime);
    try {
      const convolver = ac.createConvolver();
      convolver.buffer = samples.arenaReverbIr;
      reverbSend.connect(convolver);
      convolver.connect(duckGain);
    } catch {
      // 极少数极简 WebAudio 环境无 ConvolverNode 时静默直通跳过湿声
    }

    const foleyBus = ac.createGain();
    foleyBus.gain.setValueAtTime(prefs.sfxEnabled && prefs.ambienceEnabled ? prefs.ambienceVolume * 0.9 : 0, ac.currentTime);
    const foleyLp = ac.createBiquadFilter();
    foleyLp.type = 'lowpass';
    foleyLp.frequency.setValueAtTime(2500, ac.currentTime);
    foleyBus.connect(foleyLp);
    foleyLp.connect(duckGain);

    const bgmBus = ac.createGain();
    bgmBus.gain.setValueAtTime(prefs.sfxEnabled && prefs.ambienceEnabled ? prefs.ambienceVolume : 0, ac.currentTime);
    bgmBus.connect(duckGain);

    const fanfareBus = ac.createGain();
    fanfareBus.gain.setValueAtTime(1, ac.currentTime);
    fanfareBus.connect(masterGain);

    return {
      ac,
      samples,
      masterGain,
      duckGain,
      sfxBus,
      foleyBus,
      bgmBus,
      fanfareBus,
      reverbSend,
      compressor,
    };
  };

  let lastResumeTryMs = -1e9;

  const ensureGraph = (fromUserGesture = false): AudioGraph | null => {
    if (!prefs.sfxEnabled) {
      return null;
    }
    if (!graph) {
      const ac = createAudioContext();
      if (!ac) {
        return null;
      }
      graph = buildGraph(ac);
    }
    if (graph.ac.state === 'suspended') {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (fromUserGesture || nowMs - lastResumeTryMs >= 400) {
        lastResumeTryMs = nowMs;
        void graph.ac.resume().catch(() => {});
      }
    }
    return graph;
  };

  const bgm = createBattleBgm(
    () => (prefs.sfxEnabled && prefs.ambienceEnabled && graph ? graph.ac : null),
    (ac) => getSoundSamples(ac),
    () => {
      const g = ensureGraph();
      return g ? g.bgmBus : (graph as AudioGraph).bgmBus;
    },
  );

  const onVisibilityOrBlur = (): void => {
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    if (hidden) {
      bgm.pause();
      if (graph && graph.ac.state === 'running') {
        void graph.ac.suspend().catch(() => {});
      }
    } else {
      if (graph && prefs.sfxEnabled && graph.ac.state === 'suspended') {
        void graph.ac.resume().catch(() => {});
      }
      bgm.resume();
    }
  };

  const onPageHide = (): void => {
    bgm.pause();
    if (graph && graph.ac.state === 'running') {
      void graph.ac.suspend().catch(() => {});
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityOrBlur);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', onPageHide);
  }

  const throttled = (key: string, minGapMs: number): boolean => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastPlayed.get(key) ?? -1e9;
    if (now - prev < minGapMs) {
      return true;
    }
    lastPlayed.set(key, now);
    return false;
  };

  const jitter = (span = 0.08): number => 1 + (Math.random() * 2 - 1) * span;

  const duck = (depth = 0.56, holdSec = 0.24): void => {
    if (!graph) {
      return;
    }
    const now = graph.ac.currentTime;
    const g = graph.duckGain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.2, g.value), now);
    g.linearRampToValueAtTime(clamp(depth, 0.3, 1), now + 0.02);
    g.setTargetAtTime(1, now + holdSec, 0.14);
  };

  const reserveVoice = (priority: boolean, approxDurSec: number): (() => void) | null => {
    const cap = priority ? MAX_ACTIVE_VOICES + 4 : MAX_ACTIVE_VOICES;
    if (activeVoices >= cap) {
      return null;
    }
    activeVoices += 1;
    let released = false;
    const release = (): void => {
      if (released) {
        return;
      }
      released = true;
      activeVoices = Math.max(0, activeVoices - 1);
    };
    if (typeof window !== 'undefined') {
      window.setTimeout(release, Math.ceil((approxDurSec + 0.15) * 1000));
    }
    return release;
  };

  const connectSpatial = (
    g: AudioGraph,
    node: AudioNode,
    dest: GainNode,
    pan: number,
    lowpassHz?: number,
    wetSend = 0,
  ): void => {
    let tail: AudioNode = node;
    if (lowpassHz && lowpassHz < 16000) {
      const lp = g.ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(lowpassHz, g.ac.currentTime);
      tail.connect(lp);
      tail = lp;
    }
    if (Math.abs(pan) > 0.02 && typeof g.ac.createStereoPanner === 'function') {
      const panner = g.ac.createStereoPanner();
      panner.pan.setValueAtTime(clamp(pan, -0.85, 0.85), g.ac.currentTime);
      tail.connect(panner);
      tail = panner;
    }
    tail.connect(dest);
    if (wetSend > 0.01) {
      const wet = g.ac.createGain();
      wet.gain.setValueAtTime(wetSend, g.ac.currentTime);
      tail.connect(wet);
      wet.connect(g.reverbSend);
    }
  };

  const playSample = (
    g: AudioGraph,
    buffer: AudioBuffer,
    opts: {
      vol: number;
      rate?: number;
      delay?: number;
      pan?: number;
      lowpassHz?: number;
      wet?: number;
      bus?: GainNode;
      priority?: boolean;
      maxDur?: number;
    },
  ): void => {
    const rate = Math.max(0.25, opts.rate ?? 1);
    const delay = opts.delay ?? 0;
    const fullDur = buffer.duration / rate;
    const dur = opts.maxDur !== undefined ? Math.min(fullDur, opts.maxDur) : fullDur;
    const release = reserveVoice(opts.priority === true, delay + dur);
    if (!release) {
      return;
    }
    const t0 = g.ac.currentTime + delay;
    const src = g.ac.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(rate, t0);
    const gain = g.ac.createGain();
    gain.gain.setValueAtTime(opts.vol, t0);
    if (opts.maxDur !== undefined && opts.maxDur < fullDur) {
      const fadeAt = t0 + Math.max(0.03, dur - 0.06);
      gain.gain.setValueAtTime(opts.vol, fadeAt);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    }
    src.connect(gain);
    connectSpatial(g, gain, opts.bus ?? g.sfxBus, opts.pan ?? 0, opts.lowpassHz, opts.wet ?? 0);
    src.onended = release;
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  };

  const playTone = (
    g: AudioGraph,
    opts: {
      type: OscillatorType;
      f0: number;
      f1?: number;
      dur: number;
      vol: number;
      delay?: number;
      pan?: number;
      lowpassHz?: number;
      wet?: number;
      bus?: GainNode;
      priority?: boolean;
    },
  ): void => {
    const delay = opts.delay ?? 0;
    const release = reserveVoice(opts.priority === true, delay + opts.dur);
    if (!release) {
      return;
    }
    const t0 = g.ac.currentTime + delay;
    const osc = g.ac.createOscillator();
    const gain = g.ac.createGain();
    osc.type = opts.type;
    const f0 = Math.max(28, opts.f0);
    const f1 = Math.max(28, opts.f1 ?? opts.f0);
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(f1, t0 + opts.dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(opts.vol, t0 + Math.min(0.012, opts.dur * 0.22));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    osc.connect(gain);
    connectSpatial(g, gain, opts.bus ?? g.sfxBus, opts.pan ?? 0, opts.lowpassHz, opts.wet ?? 0);
    osc.onended = release;
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.015);
  };

  const playNoise = (
    g: AudioGraph,
    opts: {
      freq: number;
      q: number;
      dur: number;
      vol: number;
      delay?: number;
      pan?: number;
      bus?: GainNode;
    },
  ): void => {
    const delay = opts.delay ?? 0;
    const release = reserveVoice(false, delay + opts.dur);
    if (!release) {
      return;
    }
    const t0 = g.ac.currentTime + delay;
    const src = g.ac.createBufferSource();
    src.buffer = g.samples.noiseShort;
    const bp = g.ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(opts.freq, t0);
    bp.Q.setValueAtTime(opts.q, t0);
    const gain = g.ac.createGain();
    gain.gain.setValueAtTime(opts.vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    src.connect(bp);
    bp.connect(gain);
    connectSpatial(g, gain, opts.bus ?? g.sfxBus, opts.pan ?? 0);
    src.onended = release;
    src.start(t0);
    src.stop(t0 + opts.dur + 0.012);
  };

  const spatialOf = (pos?: WorldPoint, isPlayer = true): SpatialMix => {
    if (!pos) {
      return { audible: true, gainMul: isPlayer ? 1 : 0.65, pan: 0, lowpassHz: isPlayer ? 18000 : 5200 };
    }
    return computeSpatialMix(pos.x, pos.y, listenerX, listenerY, isPlayer);
  };

  const playBasicImpact = (
    g: AudioGraph,
    mix: SpatialMix,
    heavy: boolean,
    joustWin: boolean,
    crit: boolean,
    attackerHero?: HeroId,
    spearReach?: boolean,
  ): void => {
    if (throttled(joustWin ? 'joust' : 'basic', joustWin ? 55 : 42)) {
      return;
    }
    const v = mix.gainMul;
    if (joustWin) {
      // 拼枪破势：标志性双钢交鸣“铛——！” + 次低频重击底拳 + 圣钟高音尾韵
      playSample(g, g.samples.impactSub, {
        vol: 0.34 * v,
        rate: 1.0,
        pan: mix.pan,
        priority: true,
      });
      playSample(g, g.samples.steelClash, {
        vol: 0.35 * v,
        rate: jitter(0.05) * 1.06,
        pan: mix.pan,
        lowpassHz: mix.lowpassHz,
        wet: 0.48,
        priority: true,
      });
      playSample(g, g.samples.warDrumLow, {
        vol: 0.22 * v,
        rate: 1.25,
        pan: mix.pan,
        priority: true,
        maxDur: 0.18,
      });
      playSample(g, g.samples.bellChime, {
        vol: 0.085 * v,
        rate: semi(7) * jitter(0.03),
        pan: mix.pan,
        wet: 0.4,
        maxDur: 0.24,
      });
      return;
    }
    const scale = crit ? 1.22 : heavy ? 1.0 : 0.72;
    if (attackerHero === 'prism' && spearReach) {
      // 星棱【折射星镖】：清脆星晶反弹鸣响，与冷铁骑枪拉开材质区隔
      playSample(g, g.samples.bellChime, {
        vol: 0.16 * scale * v,
        rate: semi(heavy ? 12 : 7) * jitter(0.06),
        pan: mix.pan,
        lowpassHz: mix.lowpassHz,
        wet: 0.42,
        maxDur: 0.22,
      });
      playSample(g, g.samples.crystalShatter, {
        vol: 0.16 * scale * v,
        rate: 1.38 * jitter(0.07),
        pan: mix.pan,
        lowpassHz: mix.lowpassHz,
        maxDur: 0.14,
      });
    } else {
      playSample(g, g.samples.steelClash, {
        vol: 0.22 * scale * v,
        rate: (heavy ? 0.92 : 1.12) * jitter(0.08),
        pan: mix.pan,
        lowpassHz: mix.lowpassHz,
        wet: 0.28,
        maxDur: heavy ? 0.24 : 0.14,
      });
      if (attackerHero === 'gale') {
        // 风镰【侧舷镰扫】：叠一层高速破空镰风
        playSample(g, g.samples.windBlade, {
          vol: 0.16 * v,
          rate: 1.34 * jitter(0.06),
          pan: mix.pan,
          maxDur: 0.14,
        });
      } else if (attackerHero === 'mirror' && (spearReach || heavy)) {
        // 镜卫【高账圣光刃】：清越圣光晶铃尾韵
        playSample(g, g.samples.bellChime, {
          vol: 0.12 * v,
          rate: semi(5) * jitter(0.04),
          pan: mix.pan,
          wet: 0.45,
          maxDur: 0.24,
        });
      }
    }
    if (crit || heavy) {
      playSample(g, g.samples.impactSub, {
        vol: (crit ? 0.28 : 0.2) * v,
        rate: crit ? 1.12 : 1.0,
        pan: mix.pan,
        maxDur: 0.2,
      });
    } else {
      playTone(g, {
        type: 'sine',
        f0: 148 * jitter(0.06),
        f1: 52,
        dur: 0.08,
        vol: 0.18 * scale * v,
        pan: mix.pan,
      });
    }
    if (crit) {
      playSample(g, g.samples.windBlade, {
        vol: 0.16 * v,
        rate: 1.45,
        pan: mix.pan,
        maxDur: 0.15,
      });
    }
  };

  const playPlayerHurt = (g: AudioGraph, heavy: boolean, lowHp: boolean): void => {
    if (throttled('playerHurt', 75)) {
      return;
    }
    // 玩家受击：偏沉钝盾甲闷击，与清脆命中敌人的锻钢声明确区隔
    playSample(g, g.samples.warDrumLow, {
      vol: heavy ? 0.32 : 0.2,
      rate: (heavy ? 0.78 : 0.92) * jitter(0.05),
      lowpassHz: 950,
      priority: true,
      maxDur: 0.22,
    });
    if (heavy) {
      playSample(g, g.samples.impactSub, {
        vol: 0.26,
        rate: 0.84,
        lowpassHz: 260,
        priority: true,
        maxDur: 0.2,
      });
    }
    playNoise(g, {
      freq: heavy ? 780 : 620,
      q: 1.3,
      dur: 0.09,
      vol: heavy ? 0.15 : 0.09,
    });
    if (lowHp && !throttled('lowHpWarn', 700)) {
      // 残血危急双脉动心跳提示
      playTone(g, { type: 'sine', f0: 72, f1: 48, dur: 0.11, vol: 0.16, delay: 0.05, priority: true });
      playTone(g, { type: 'sine', f0: 66, f1: 44, dur: 0.13, vol: 0.12, delay: 0.2, priority: true });
    }
  };

  const playSkillImpact = (g: AudioGraph, mix: SpatialMix, heavy: boolean, attackerHero?: HeroId): void => {
    if (throttled('skillHit', heavy ? 55 : 90)) {
      return;
    }
    const v = mix.gainMul;
    const baseVol = (heavy ? 0.14 : 0.085) * v;
    if (attackerHero === 'nail') {
      // 铁钉反刺/铁砧反震：沉厚锻铁回鸣
      playSample(g, g.samples.steelClash, {
        vol: (heavy ? 0.22 : 0.15) * v,
        rate: 0.8 * jitter(0.06),
        pan: mix.pan,
        lowpassHz: mix.lowpassHz,
        wet: 0.3,
        maxDur: 0.18,
      });
    } else if (attackerHero === 'prism' || attackerHero === 'mirror') {
      playSample(g, g.samples.bellChime, {
        vol: (heavy ? 0.13 : 0.085) * v,
        rate: semi(attackerHero === 'prism' ? 10 : 5) * jitter(0.05),
        pan: mix.pan,
        lowpassHz: mix.lowpassHz,
        wet: 0.35,
        maxDur: 0.2,
      });
    }
    if (heavy) {
      playSample(g, g.samples.impactSub, {
        vol: 0.2 * v,
        rate: 1.05,
        pan: mix.pan,
        maxDur: 0.16,
      });
    }
    playTone(g, {
      type: 'triangle',
      f0: (heavy ? 540 : 440) * jitter(0.07),
      f1: heavy ? 240 : 300,
      dur: heavy ? 0.17 : 0.11,
      vol: baseVol,
      pan: mix.pan,
      lowpassHz: mix.lowpassHz,
      wet: 0.25,
    });
    playNoise(g, {
      freq: heavy ? 1750 : 1350,
      q: 2.2,
      dur: heavy ? 0.09 : 0.055,
      vol: baseVol * 0.85,
      pan: mix.pan,
    });
  };

  const playOpeningHorn = (g: AudioGraph): void => {
    duck(0.6, 0.35);
    // 开闸冲锋皇家双音号角（D4 → A4）+ 战鼓重击
    playSample(g, g.samples.warDrumLow, { vol: 0.36, rate: 0.9, bus: g.fanfareBus, priority: true });
    playSample(g, g.samples.brassHornNote, {
      vol: 0.24,
      rate: semi(0),
      bus: g.fanfareBus,
      wet: 0.45,
      priority: true,
      maxDur: 0.36,
    });
    playSample(g, g.samples.brassHornNote, {
      vol: 0.3,
      rate: semi(7),
      delay: 0.17,
      bus: g.fanfareBus,
      wet: 0.55,
      priority: true,
      maxDur: 0.62,
    });
  };

  const playResultFanfare = (g: AudioGraph, won: boolean): void => {
    duck(0.45, 0.7);
    if (won) {
      // 胜利凯旋大调皇家号角（D4 → F#4 → A4 → D5）+ 战鼓齐鸣
      const notes: ReadonlyArray<readonly [number, number, number, number]> = [
        [0, 0.0, 0.28, 0.22],
        [4, 0.14, 0.28, 0.24],
        [7, 0.28, 0.34, 0.26],
        [12, 0.44, 0.68, 0.32],
      ];
      for (const [s, d, dur, vol] of notes) {
        playSample(g, g.samples.brassHornNote, {
          vol,
          rate: semi(s),
          delay: d,
          maxDur: dur,
          bus: g.fanfareBus,
          wet: 0.55,
          priority: true,
        });
      }
      playSample(g, g.samples.warDrumLow, { vol: 0.3, rate: 0.92, delay: 0.0, bus: g.fanfareBus, priority: true });
      playSample(g, g.samples.warDrumLow, { vol: 0.34, rate: 0.88, delay: 0.44, bus: g.fanfareBus, priority: true });
      return;
    }
    // 战败低缓回撤号角（F4 → E4 → D4）
    const notes: ReadonlyArray<readonly [number, number, number, number]> = [
      [3, 0.0, 0.36, 0.2],
      [2, 0.24, 0.36, 0.18],
      [0, 0.48, 0.65, 0.22],
    ];
    for (const [s, d, dur, vol] of notes) {
      playSample(g, g.samples.brassHornNote, {
        vol,
        rate: semi(s - 5),
        delay: d,
        maxDur: dur,
        lowpassHz: 1800,
        bus: g.fanfareBus,
        wet: 0.4,
        priority: true,
      });
    }
  };

  return {
    unlock() {
      const g = ensureGraph(true);
      if (!g) {
        return;
      }
      if (!unlocked) {
        unlocked = true;
        // iOS Safari / 微信内置浏览器静默 1-sample 解锁保底
        try {
          const tiny = g.ac.createBuffer(1, 1, g.ac.sampleRate);
          const src = g.ac.createBufferSource();
          src.buffer = tiny;
          src.connect(g.masterGain);
          src.start(0);
        } catch {
          // 忽略受限环境
        }
      }
      syncBusGains();
      bgm.resume();
    },

    setMuted(muted) {
      prefs = normalizeAudioPrefs({ ...prefs, sfxEnabled: !muted });
      saveAudioPrefs(prefs);
      syncBusGains();
      if (muted) {
        bgm.setIntensity('stopped');
      }
    },

    isMuted: () => !prefs.sfxEnabled,

    getPrefs: () => ({ ...prefs }),

    setPrefs(patch) {
      prefs = normalizeAudioPrefs({ ...prefs, ...patch });
      saveAudioPrefs(prefs);
      syncBusGains();
      if (!prefs.sfxEnabled || !prefs.ambienceEnabled) {
        bgm.setIntensity('stopped');
      }
      return { ...prefs };
    },

    getBgmIntensity: () => bgm.getIntensity(),

    getBgmTheme: () => bgm.getTheme(),

    syncBattleState(state) {
      if (!state.inBattle) {
        prevPhase = null;
        prevCountdownSec = -1;
        if (state.lobbyMusic && !state.paused && prefs.sfxEnabled && prefs.ambienceEnabled) {
          bgm.setTheme('lobby');
          bgm.setIntensity('lobby');
        } else {
          bgm.setIntensity('stopped');
        }
        return;
      }
      if (state.paused || !prefs.sfxEnabled) {
        bgm.setIntensity('stopped');
        return;
      }
      bgm.setTheme(resolveBgmTheme(state.mode));
      if (state.phase === 'countdown') {
        bgm.setIntensity('stopped');
        const sec = Math.ceil(Math.max(0, state.timeLeft));
        if (sec > 0 && sec <= 3 && sec !== prevCountdownSec) {
          prevCountdownSec = sec;
          const g = ensureGraph();
          if (g) {
            playSample(g, g.samples.warDrumLow, {
              vol: 0.24 + (4 - sec) * 0.03,
              rate: 0.92 + (3 - sec) * 0.06,
              bus: g.fanfareBus,
              priority: true,
            });
            playSample(g, g.samples.warDrumRim, {
              vol: 0.12,
              rate: 1 + (3 - sec) * 0.08,
              bus: g.fanfareBus,
            });
          }
        }
        prevPhase = 'countdown';
        return;
      }

      if (state.phase === 'playing' || state.phase === 'overtime') {
        if (prevPhase === 'countdown') {
          const g = ensureGraph();
          if (g) {
            playOpeningHorn(g);
          }
        }
        prevCountdownSec = -1;
        const intense =
          state.phase === 'overtime' ||
          state.suddenDeath ||
          Boolean(state.climaxEvent) ||
          (state.timeLeft > 0 && state.timeLeft <= 20);
        if (prefs.ambienceEnabled) {
          ensureGraph();
          bgm.setIntensity(intense ? 'climax' : 'normal');
        } else {
          bgm.setIntensity('stopped');
        }
        prevPhase = state.phase;
        return;
      }

      if (state.phase === 'result') {
        bgm.setIntensity('stopped');
        if (state.matchId && state.matchId !== playedResultMatchId) {
          playedResultMatchId = state.matchId;
          const g = ensureGraph();
          if (g) {
            const won = state.playerWon ?? state.winner === 'red';
            playResultFanfare(g, won);
          }
        }
        prevPhase = 'result';
      }
    },

    tickWarhorseFoley(input) {
      if (!input.active || !prefs.sfxEnabled || !prefs.ambienceEnabled) {
        wasBraking = false;
        wasWallRebound = false;
        return;
      }
      const g = graph;
      if (!g || g.ac.state !== 'running') {
        return;
      }
      const brakingNow = Boolean(input.braking);
      const reboundNow = Boolean(input.wallRebound);
      if ((brakingNow && !wasBraking) || (reboundNow && !wasWallRebound)) {
        if (!throttled('hoofSkid', 260)) {
          playSample(g, g.samples.hoofSkid, {
            vol: 0.16,
            rate: jitter(0.08),
            bus: g.foleyBus,
          });
        }
      }
      wasBraking = brakingNow;
      wasWallRebound = reboundNow;

      if (input.airborne || brakingNow || input.speed < 2.2) {
        gallopTimer = 0.06;
        return;
      }

      const speedNorm = clamp((input.speed - 2.2) / 6.2, 0, 1);
      // 奔跑四拍周期由小跑 0.58s 平滑提速至极速冲锋 0.32s
      const strideSec = 0.58 - speedNorm * 0.26;
      gallopTimer -= Math.max(0, input.dt);
      if (gallopTimer <= 0) {
        const beat = gallopBeat % 4;
        const accent = beat === 0 ? 1.15 : beat === 2 ? 0.96 : 0.82;
        const vol = (0.085 + speedNorm * 0.1) * accent;
        playSample(g, g.samples.hoofTurf[beat], {
          vol,
          rate: (0.94 + speedNorm * 0.14) * jitter(0.06),
          pan: beat % 2 === 0 ? -0.1 : 0.1,
          bus: g.foleyBus,
        });
        gallopBeat = (gallopBeat + 1) % 4;
        gallopTimer = strideSec * GALLOP_BEAT_RATIOS[beat];
      }

      // 极速冲锋时叠加极克制破风呼啸
      if (input.speed >= 6.8) {
        windTimer -= Math.max(0, input.dt);
        if (windTimer <= 0) {
          windTimer = 0.44;
          playSample(g, g.samples.windBlade, {
            vol: 0.048 * clamp((input.speed - 6.5) / 2.5, 0.3, 1),
            rate: 0.72 * jitter(0.06),
            lowpassHz: 1400,
            bus: g.foleyBus,
          });
        }
      }
    },

    playHits(hits, balls, playerId) {
      if (!prefs.sfxEnabled || hits.length === 0) {
        return;
      }
      const byId = new Map<number, BallBody>();
      let playerBall: BallBody | null = null;
      for (const b of balls) {
        byId.set(b.id, b);
        if (playerId !== undefined && b.id === playerId) {
          playerBall = b;
          listenerX = b.x;
          listenerY = b.y;
        }
      }

      let bestBasic: CollisionHit | null = null;
      let bestBasicIsPlayer = false;
      let bestSkill: CollisionHit | null = null;
      let bestSkillIsPlayer = false;
      let joustWin = false;
      let playerHurtDmg = 0;

      for (const hit of hits) {
        if (hit.damage <= 0 || hit.sourceId === hit.victimId) {
          continue;
        }
        const involvesPlayer =
          playerId !== undefined && (hit.sourceId === playerId || hit.victimId === playerId);
        if (playerId !== undefined && hit.victimId === playerId && hit.damage >= 3) {
          playerHurtDmg = Math.max(playerHurtDmg, hit.damage);
        }
        if (hit.joustResult === 'win' && (playerId === undefined || involvesPlayer)) {
          joustWin = true;
        }
        const kind = resolveHitAttackKind(hit);
        if (kind === 'basic') {
          const better =
            !bestBasic ||
            (involvesPlayer && !bestBasicIsPlayer) ||
            (involvesPlayer === bestBasicIsPlayer && hit.damage > bestBasic.damage);
          if (better) {
            bestBasic = hit;
            bestBasicIsPlayer = involvesPlayer;
          }
        } else if (hit.damage >= 2.2) {
          const better =
            !bestSkill ||
            (involvesPlayer && !bestSkillIsPlayer) ||
            (involvesPlayer === bestSkillIsPlayer && hit.damage > bestSkill.damage);
          if (better) {
            bestSkill = hit;
            bestSkillIsPlayer = involvesPlayer;
          }
        }
      }

      const g = ensureGraph();
      if (!g) {
        return;
      }

      if (playerHurtDmg > 0) {
        const lowHp = playerBall !== null && playerBall.hp > 0 && playerBall.hp / Math.max(1, playerBall.maxHp) < 0.3;
        playPlayerHurt(g, playerHurtDmg >= 18, lowHp);
      }

      // 若本帧玩家既是攻击者又有命中，确保播放清脆命中反馈；若仅玩家挨打则不叠冗余高音
      const skipBasicForPureHurt =
        bestBasic !== null &&
        playerId !== undefined &&
        bestBasic.victimId === playerId &&
        bestBasic.sourceId !== playerId &&
        !joustWin;

      if (bestBasic && !skipBasicForPureHurt) {
        const victim = byId.get(bestBasic.victimId);
        const source = byId.get(bestBasic.sourceId);
        const mix = spatialOf(victim ? { x: victim.x, y: victim.y } : undefined, bestBasicIsPlayer || playerId === undefined);
        if (mix.audible) {
          playBasicImpact(
            g,
            mix,
            bestBasic.damage >= 20 || !!bestBasic.activeRamCrit,
            joustWin,
            !!bestBasic.activeRamCrit,
            source?.hero,
            !!bestBasic.spearReach,
          );
        }
      } else if (bestSkill && !(playerId !== undefined && bestSkill.victimId === playerId && bestSkill.sourceId !== playerId)) {
        const victim = byId.get(bestSkill.victimId);
        const source = byId.get(bestSkill.sourceId);
        const mix = spatialOf(victim ? { x: victim.x, y: victim.y } : undefined, bestSkillIsPlayer || playerId === undefined);
        if (mix.audible) {
          playSkillImpact(g, mix, bestSkill.damage >= 18, source?.hero);
        }
      }
    },

    playKnockouts(notices, playerId, listenerPos) {
      if (!prefs.sfxEnabled || notices.length === 0 || throttled('ko', 90)) {
        return;
      }
      if (listenerPos) {
        listenerX = listenerPos.x;
        listenerY = listenerPos.y;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      const playerDied = playerId !== undefined && notices.some((n) => n.victimId === playerId);
      const playerKilled = playerId !== undefined && notices.some((n) => n.sourceId === playerId);
      const anyBounty = notices.some((n) => n.bountyShutdown);
      const anyPit = notices.some((n) => n.pitKill);
      const maxStreak = notices.reduce((m, n) => Math.max(m, n.killerStreak ?? 1), 1);

      duck(0.52, 0.36);

      if (playerDied && !playerKilled) {
        // 玩家自身阵亡：沉重次低频 + 低号角 + 破甲沉响
        playSample(g, g.samples.impactSub, { vol: 0.36, rate: 0.78, bus: g.fanfareBus, priority: true });
        playSample(g, g.samples.warDrumLow, { vol: 0.34, rate: 0.72, bus: g.fanfareBus, priority: true });
        playSample(g, g.samples.brassHornNote, {
          vol: 0.24,
          rate: semi(-5),
          delay: 0.04,
          maxDur: 0.45,
          lowpassHz: 1500,
          bus: g.fanfareBus,
          priority: true,
        });
        playSample(g, g.samples.brassHornNote, {
          vol: 0.22,
          rate: semi(-9),
          delay: 0.22,
          maxDur: 0.55,
          lowpassHz: 1300,
          bus: g.fanfareBus,
          priority: true,
        });
        return;
      }

      if (anyPit) {
        // 烈焰熔坑「破擂绝杀」：熔岩轰鸣吞噬 + 铁甲沉坠
        playSample(g, g.samples.lavaRoar, { vol: 0.38, rate: jitter(0.05), bus: g.fanfareBus, wet: 0.4, priority: true });
      }
      // 破甲爆裂 + 次低频重击底拳 + 连杀递进号角（1/2/3/4+ 杀逐级升调！）
      playSample(g, g.samples.impactSub, { vol: playerKilled ? 0.4 : 0.26, rate: 0.92, bus: g.fanfareBus, priority: true });
      playSample(g, g.samples.warDrumLow, { vol: 0.34, rate: 0.85, bus: g.fanfareBus, priority: true });
      playSample(g, g.samples.steelClash, {
        vol: 0.24,
        rate: 0.86 * jitter(0.05),
        bus: g.fanfareBus,
        wet: 0.4,
        priority: true,
        maxDur: 0.28,
      });

      const streakSemis = [0, 2, 4, 7][Math.min(3, Math.max(0, maxStreak - 1))];
      playSample(g, g.samples.brassHornNote, {
        vol: playerKilled ? 0.24 : 0.17,
        rate: semi(streakSemis),
        delay: 0.03,
        maxDur: 0.26,
        bus: g.fanfareBus,
        wet: 0.45,
        priority: true,
      });
      playSample(g, g.samples.brassHornNote, {
        vol: playerKilled ? 0.28 : 0.19,
        rate: semi(streakSemis + 7),
        delay: 0.14,
        maxDur: 0.42,
        bus: g.fanfareBus,
        wet: 0.55,
        priority: true,
      });

      if (anyBounty) {
        // 赏金终结：圣钟鎏金三连鸣响
        for (let i = 0; i < 3; i += 1) {
          playSample(g, g.samples.bellChime, {
            vol: 0.14,
            rate: semi(4 + i * 3),
            delay: 0.16 + i * 0.065,
            maxDur: 0.24,
            bus: g.fanfareBus,
            wet: 0.45,
            priority: true,
          });
        }
      }
    },

    playWallBounce(heavy = false, pos) {
      if (!prefs.sfxEnabled || throttled('wall', 75)) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      const mix = spatialOf(pos, true);
      playSample(g, g.samples.warDrumLow, {
        vol: (heavy ? 0.2 : 0.11) * mix.gainMul,
        rate: (heavy ? 1.18 : 1.38) * jitter(0.07),
        pan: mix.pan,
        lowpassHz: heavy ? 1100 : 850,
        maxDur: 0.14,
      });
      playNoise(g, {
        freq: heavy ? 680 : 540,
        q: 1.5,
        dur: 0.05,
        vol: (heavy ? 0.08 : 0.045) * mix.gainMul,
        pan: mix.pan,
      });
    },

    playUltCast(hero, pos, isPlayer = true) {
      if (!prefs.sfxEnabled || throttled('ult', 140)) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      const mix = spatialOf(pos, isPlayer);
      if (!mix.audible) {
        return;
      }
      if (isPlayer) {
        duck(0.55, 0.38);
      }
      const v = mix.gainMul;
      // 英雄必杀启动：次低频气浪冲击 + 战鼓 + 皇家号角 + 专属材质层
      playSample(g, g.samples.impactSub, { vol: 0.34 * v, rate: 0.9, pan: mix.pan, bus: g.fanfareBus, priority: isPlayer });
      playSample(g, g.samples.warDrumLow, { vol: 0.3 * v, rate: 0.84, pan: mix.pan, bus: g.fanfareBus, priority: isPlayer });
      playSample(g, g.samples.brassHornNote, {
        vol: 0.25 * v,
        rate: semi(hero === 'quake' ? -5 : hero === 'gale' || hero === 'arc' ? 5 : 0),
        delay: 0.02,
        maxDur: 0.34,
        pan: mix.pan,
        bus: g.fanfareBus,
        wet: 0.5,
        priority: isPlayer,
      });
      playSample(g, g.samples.brassHornNote, {
        vol: 0.28 * v,
        rate: semi(hero === 'quake' ? 2 : hero === 'gale' || hero === 'arc' ? 12 : 7),
        delay: 0.15,
        maxDur: 0.5,
        pan: mix.pan,
        bus: g.fanfareBus,
        wet: 0.55,
        priority: isPlayer,
      });
      if (hero === 'quake') {
        playSample(g, g.samples.earthCrackle, { vol: 0.32 * v, rate: 0.85, pan: mix.pan, priority: isPlayer });
      } else if (hero === 'gale') {
        playSample(g, g.samples.windBlade, { vol: 0.28 * v, rate: 0.9, pan: mix.pan, priority: isPlayer });
      } else if (hero === 'mirror') {
        playSample(g, g.samples.crystalShatter, { vol: 0.26 * v, rate: 1.05, pan: mix.pan, priority: isPlayer });
        playSample(g, g.samples.bellChime, { vol: 0.16 * v, rate: semi(5), delay: 0.04, pan: mix.pan, wet: 0.5, priority: isPlayer });
      } else if (hero === 'prism') {
        playSample(g, g.samples.crystalShatter, { vol: 0.24 * v, rate: 1.32, pan: mix.pan, priority: isPlayer });
        playSample(g, g.samples.bellChime, { vol: 0.18 * v, rate: semi(7), delay: 0.03, pan: mix.pan, wet: 0.52, priority: isPlayer });
        playSample(g, g.samples.bellChime, { vol: 0.16 * v, rate: semi(14), delay: 0.11, pan: mix.pan, wet: 0.55, priority: isPlayer });
      } else if (hero === 'arc' || hero === 'ring') {
        playSample(g, g.samples.arcZap, { vol: 0.26 * v, rate: 1.0, pan: mix.pan, priority: isPlayer });
      } else {
        playSample(g, g.samples.steelClash, { vol: 0.22 * v, rate: 1.08, pan: mix.pan, maxDur: 0.28, priority: isPlayer });
      }
    },

    playUltReady() {
      if (!prefs.sfxEnabled || throttled('ultReady', 800)) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      // 玩家专属：必杀 100% 满能清脆鎏金圣钟双鸣，激战中不低头也能听见大招好了
      playSample(g, g.samples.bellChime, {
        vol: 0.18,
        rate: semi(0),
        maxDur: 0.34,
        bus: g.fanfareBus,
        wet: 0.5,
        priority: true,
      });
      playSample(g, g.samples.bellChime, {
        vol: 0.22,
        rate: semi(7),
        delay: 0.085,
        maxDur: 0.48,
        bus: g.fanfareBus,
        wet: 0.6,
        priority: true,
      });
    },

    playSkillCast(hero, slot, pos, isPlayer = true) {
      if (!prefs.sfxEnabled || slot === 5) {
        return;
      }
      const key = isPlayer ? `skillP_${slot}` : `skillBot_${hero}_${slot}`;
      if (throttled(key, isPlayer ? 50 : 120)) {
        return;
      }
      const mix = spatialOf(pos, isPlayer);
      if (!mix.audible) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      const v = mix.gainMul * (isPlayer ? 1 : 0.78);
      const pan = mix.pan;
      const lp = mix.lowpassHz;

      switch (hero) {
        case 'hook': {
          if (slot === 1) {
            // 钩矛：铁链甩出呼啸
            playSample(g, g.samples.chainRattle, { vol: 0.26 * v, rate: 1.05 * jitter(0.06), pan, lowpassHz: lp, wet: 0.25 });
            playSample(g, g.samples.windBlade, { vol: 0.14 * v, rate: 1.38, pan, maxDur: 0.16 });
          } else if (slot === 2) {
            // 连刺：三段升调迅疾枪风
            for (let i = 0; i < 3; i += 1) {
              playSample(g, g.samples.windBlade, {
                vol: 0.14 * v,
                rate: (1.28 + i * 0.16) * jitter(0.04),
                delay: i * 0.075,
                pan,
                maxDur: 0.11,
              });
            }
          } else if (slot === 3) {
            // 盾冲：低频重甲破风突进
            playSample(g, g.samples.warDrumLow, { vol: 0.22 * v, rate: 1.12, pan, maxDur: 0.2 });
            playSample(g, g.samples.windBlade, { vol: 0.2 * v, rate: 0.92, pan, wet: 0.2 });
          } else {
            // 蓄势：急停刨土 + 蓄压低鸣
            playSample(g, g.samples.hoofSkid, { vol: 0.2 * v, rate: 1.0, pan });
            playTone(g, { type: 'triangle', f0: 190, f1: 360, dur: 0.22, vol: 0.11 * v, pan, wet: 0.25 });
          }
          return;
        }
        case 'quake': {
          if (slot === 1) {
            // 重锤横扫
            playSample(g, g.samples.windBlade, { vol: 0.24 * v, rate: 0.62 * jitter(0.06), pan, lowpassHz: lp });
            playSample(g, g.samples.warDrumLow, { vol: 0.24 * v, rate: 0.86, delay: 0.05, pan });
          } else if (slot === 2) {
            // 岩裂震波
            playSample(g, g.samples.earthCrackle, { vol: 0.3 * v, rate: 0.96 * jitter(0.06), pan, lowpassHz: lp, wet: 0.3 });
          } else if (slot === 3) {
            // 腾空跳劈
            playSample(g, g.samples.windBlade, { vol: 0.18 * v, rate: 0.82, pan, maxDur: 0.2 });
            playSample(g, g.samples.earthCrackle, { vol: 0.32 * v, rate: 0.82, delay: 0.14, pan, wet: 0.35 });
          } else {
            // 破甲怒吼
            playSample(g, g.samples.brassHornNote, { vol: 0.22 * v, rate: 0.56, pan, lowpassHz: 1400, maxDur: 0.36, wet: 0.35 });
            playSample(g, g.samples.warDrumLow, { vol: 0.24 * v, rate: 0.78, pan });
          }
          return;
        }
        case 'gale': {
          if (slot === 1) {
            // 回旋巨镰投出
            playSample(g, g.samples.windBlade, { vol: 0.25 * v, rate: 1.12 * jitter(0.06), pan, lowpassHz: lp, wet: 0.28 });
            playSample(g, g.samples.steelClash, { vol: 0.12 * v, rate: 1.55, pan, maxDur: 0.14 });
          } else if (slot === 2) {
            // 顺风滑轨铺开
            playSample(g, g.samples.windBlade, { vol: 0.24 * v, rate: 1.38, pan, wet: 0.35 });
            playTone(g, { type: 'sine', f0: 420, f1: 840, dur: 0.22, vol: 0.08 * v, pan, wet: 0.3 });
          } else if (slot === 3) {
            // 瞬跃环斩
            playSample(g, g.samples.windBlade, { vol: 0.2 * v, rate: 1.45, pan, maxDur: 0.16 });
            playSample(g, g.samples.steelClash, { vol: 0.18 * v, rate: 1.32 * jitter(0.06), delay: 0.04, pan, maxDur: 0.2 });
          } else {
            // 游走龙卷
            playSample(g, g.samples.windBlade, { vol: 0.26 * v, rate: 0.76, pan, wet: 0.4 });
            playSample(g, g.samples.windBlade, { vol: 0.16 * v, rate: 1.05, delay: 0.1, pan, wet: 0.35 });
          }
          return;
        }
        case 'arc': {
          if (slot === 1) {
            // 闪袭瞬移
            playSample(g, g.samples.arcZap, { vol: 0.24 * v, rate: 1.32 * jitter(0.07), pan, lowpassHz: lp });
          } else if (slot === 2) {
            // 淬毒重置枪刃
            playSample(g, g.samples.steelClash, { vol: 0.2 * v, rate: 1.62, pan, maxDur: 0.16 });
            playSample(g, g.samples.arcZap, { vol: 0.14 * v, rate: 1.48, delay: 0.03, pan, maxDur: 0.14 });
          } else if (slot === 3) {
            // 雷击挂印
            playSample(g, g.samples.arcZap, { vol: 0.26 * v, rate: 0.94 * jitter(0.07), pan, wet: 0.3 });
          } else {
            // 幻影穿行
            playSample(g, g.samples.windBlade, { vol: 0.18 * v, rate: 1.5, pan, maxDur: 0.18 });
            playSample(g, g.samples.arcZap, { vol: 0.18 * v, rate: 1.4, delay: 0.04, pan, maxDur: 0.16 });
          }
          return;
        }
        case 'ring': {
          if (slot === 1 || slot === 2) {
            // 磁场震荡 / 锥形磁波
            playTone(g, { type: 'triangle', f0: slot === 1 ? 180 : 320, f1: slot === 1 ? 95 : 135, dur: 0.22, vol: 0.16 * v, pan, wet: 0.3 });
            playSample(g, g.samples.arcZap, { vol: 0.16 * v, rate: slot === 1 ? 0.72 : 0.92, pan, maxDur: 0.18 });
          } else if (slot === 3) {
            // 超导蓄压
            playTone(g, { type: 'sine', f0: 210, f1: 480, dur: 0.24, vol: 0.12 * v, pan, wet: 0.3 });
          } else {
            // 囚环困笼
            playSample(g, g.samples.arcZap, { vol: 0.24 * v, rate: 0.8, pan, wet: 0.35 });
            playTone(g, { type: 'triangle', f0: 660, f1: 330, dur: 0.26, vol: 0.12 * v, pan, wet: 0.35 });
          }
          return;
        }
        case 'mirror': {
          // 晶镜棱光族
          const rates = [0.92, 1.32, 1.02, 0.78];
          playSample(g, g.samples.crystalShatter, {
            vol: (slot === 3 ? 0.28 : 0.22) * v,
            rate: (rates[slot - 1] ?? 1) * jitter(0.06),
            pan,
            lowpassHz: lp,
            wet: 0.42,
          });
          if (slot === 2) {
            playTone(g, { type: 'sine', f0: 1180, f1: 1860, dur: 0.2, vol: 0.1 * v, pan, wet: 0.4 });
          }
          return;
        }
        case 'chain': {
          if (slot === 1) {
            // 圣链回血/信标
            playTone(g, { type: 'sine', f0: 523.25, f1: 659.25, dur: 0.24, vol: 0.11 * v, pan, wet: 0.4 });
            playTone(g, { type: 'triangle', f0: 783.99, f1: 1046.5, dur: 0.26, vol: 0.08 * v, delay: 0.05, pan, wet: 0.45 });
          } else if (slot === 2 || slot === 3) {
            // 吸血链 / 援勾
            playSample(g, g.samples.chainRattle, { vol: 0.24 * v, rate: (slot === 3 ? 1.18 : 0.94) * jitter(0.06), pan, wet: 0.28 });
          } else {
            // 扰锋范围沉默圣钟
            playTone(g, { type: 'triangle', f0: 392, f1: 196, dur: 0.34, vol: 0.15 * v, pan, wet: 0.45 });
            playSample(g, g.samples.steelClash, { vol: 0.16 * v, rate: 0.68, pan, maxDur: 0.26, wet: 0.4 });
          }
          return;
        }
        case 'nail': {
          if (slot === 1) {
            // 甲垒披甲
            playSample(g, g.samples.steelClash, { vol: 0.22 * v, rate: 0.72 * jitter(0.05), pan, maxDur: 0.22 });
            playSample(g, g.samples.warDrumLow, { vol: 0.2 * v, rate: 0.95, pan, maxDur: 0.18 });
          } else if (slot === 2) {
            // 刺盾弹反
            playSample(g, g.samples.steelClash, { vol: 0.24 * v, rate: 1.24 * jitter(0.06), pan, maxDur: 0.2 });
          } else if (slot === 3) {
            // 重甲短冲
            playSample(g, g.samples.warDrumLow, { vol: 0.22 * v, rate: 1.06, pan, maxDur: 0.18 });
            playSample(g, g.samples.windBlade, { vol: 0.16 * v, rate: 0.86, pan, maxDur: 0.16 });
          } else {
            // 铁锚钉地
            playSample(g, g.samples.earthCrackle, { vol: 0.24 * v, rate: 1.18, pan, maxDur: 0.24 });
            playSample(g, g.samples.chainRattle, { vol: 0.18 * v, rate: 0.9, pan, maxDur: 0.18 });
          }
          return;
        }
        case 'well': {
          if (slot === 1) {
            // 索爆脉冲
            playSample(g, g.samples.earthCrackle, { vol: 0.24 * v, rate: 1.12 * jitter(0.06), pan, maxDur: 0.24, wet: 0.3 });
          } else if (slot === 2 || slot === 4) {
            // 易位 / 猎马套索
            playSample(g, g.samples.windBlade, { vol: 0.2 * v, rate: 1.24, pan, maxDur: 0.18 });
            playSample(g, g.samples.chainRattle, { vol: 0.2 * v, rate: 1.1, delay: 0.03, pan, maxDur: 0.18 });
          } else {
            // 砸地立桩
            playSample(g, g.samples.warDrumLow, { vol: 0.26 * v, rate: 1.02, pan, maxDur: 0.2 });
            playSample(g, g.samples.earthCrackle, { vol: 0.2 * v, rate: 1.16, pan, maxDur: 0.2 });
          }
          return;
        }
        case 'prism': {
          if (slot === 1) {
            // 折角飞梭：清脆星棱弹射鸣响
            playSample(g, g.samples.crystalShatter, { vol: 0.2 * v, rate: 1.38 * jitter(0.06), pan, lowpassHz: lp, wet: 0.38, maxDur: 0.18 });
            playSample(g, g.samples.bellChime, { vol: 0.14 * v, rate: semi(12) * jitter(0.05), pan, wet: 0.4, maxDur: 0.22 });
          } else if (slot === 2) {
            // 锁舵镖：锐利定舵星鸣
            playSample(g, g.samples.windBlade, { vol: 0.18 * v, rate: 1.56, pan, maxDur: 0.14 });
            playSample(g, g.samples.bellChime, { vol: 0.14 * v, rate: semi(7) * jitter(0.04), pan, wet: 0.36, maxDur: 0.2 });
          } else if (slot === 3) {
            // 弹力斜板：晶板立起共振
            playSample(g, g.samples.crystalShatter, { vol: 0.24 * v, rate: 0.96, pan, wet: 0.42, maxDur: 0.22 });
            playSample(g, g.samples.bellChime, { vol: 0.15 * v, rate: semi(0), pan, wet: 0.44, maxDur: 0.28 });
          } else {
            // 折光瞬移 / 棱光护阵：星晶升调和弦
            playSample(g, g.samples.crystalShatter, { vol: 0.18 * v, rate: 1.22, pan, wet: 0.4, maxDur: 0.18 });
            playSample(g, g.samples.bellChime, { vol: 0.13 * v, rate: semi(5), pan, wet: 0.42, maxDur: 0.24 });
            playSample(g, g.samples.bellChime, { vol: 0.13 * v, rate: semi(12), delay: 0.05, pan, wet: 0.45, maxDur: 0.28 });
          }
        }
      }
    },

    playShield(kind, pos, isPlayer = true) {
      if (!prefs.sfxEnabled || throttled(`shield_${kind}`, 95)) {
        return;
      }
      const mix = spatialOf(pos, isPlayer);
      if (!mix.audible) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      const v = mix.gainMul;
      if (kind === 'absorb') {
        playSample(g, g.samples.crystalShatter, { vol: 0.16 * v, rate: 1.15 * jitter(0.06), pan: mix.pan, maxDur: 0.14 });
        playTone(g, { type: 'triangle', f0: 540, f1: 720, dur: 0.1, vol: 0.08 * v, pan: mix.pan });
      } else {
        playTone(g, { type: 'triangle', f0: 320, f1: 540, dur: 0.16, vol: 0.1 * v, pan: mix.pan, wet: 0.25 });
      }
    },

    playHeal(pos, isPlayer = true) {
      if (!prefs.sfxEnabled || throttled('heal', 220)) {
        return;
      }
      const mix = spatialOf(pos, isPlayer);
      if (!mix.audible) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      const v = mix.gainMul * (isPlayer ? 1 : 0.65);
      playTone(g, { type: 'sine', f0: 587.3, f1: 784, dur: 0.18, vol: 0.08 * v, pan: mix.pan, wet: 0.35 });
      playTone(g, { type: 'sine', f0: 880, f1: 1174.6, dur: 0.2, vol: 0.065 * v, delay: 0.06, pan: mix.pan, wet: 0.4 });
    },

    playCc(kind, pos, isPlayer = true) {
      if (!prefs.sfxEnabled || throttled(`cc_${kind}`, 130)) {
        return;
      }
      const mix = spatialOf(pos, isPlayer);
      if (!mix.audible) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      const v = mix.gainMul;
      if (kind === 'stun') {
        playTone(g, { type: 'sine', f0: 1120, f1: 760, dur: 0.16, vol: 0.095 * v, pan: mix.pan, wet: 0.3 });
        playTone(g, { type: 'sine', f0: 1480, f1: 980, dur: 0.16, vol: 0.075 * v, delay: 0.06, pan: mix.pan, wet: 0.3 });
      } else if (kind === 'silence') {
        playTone(g, { type: 'triangle', f0: 310, f1: 155, dur: 0.22, vol: 0.12 * v, pan: mix.pan, wet: 0.35 });
      } else {
        playSample(g, g.samples.chainRattle, { vol: 0.18 * v, rate: 0.88, pan: mix.pan, maxDur: 0.16 });
      }
    },

    playPickup(kind, pos, isPlayer = true) {
      if (!prefs.sfxEnabled || throttled(`pick_${kind}`, 80)) {
        return;
      }
      const mix = spatialOf(pos, isPlayer);
      if (!mix.audible) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      const v = mix.gainMul;
      if (kind === 'megaOrb') {
        // 中央大金球：饱满充能和弦 + 鎏金连响
        playSample(g, g.samples.warDrumLow, { vol: 0.18 * v, rate: 1.25, pan: mix.pan, maxDur: 0.14 });
        playTone(g, { type: 'triangle', f0: 659.25, f1: 987.77, dur: 0.18, vol: 0.13 * v, pan: mix.pan, wet: 0.4, priority: isPlayer });
        playTone(g, { type: 'sine', f0: 1318.5, f1: 1568, dur: 0.26, vol: 0.12 * v, delay: 0.07, pan: mix.pan, wet: 0.5, priority: isPlayer });
      } else if (kind === 'orb') {
        playTone(g, { type: 'triangle', f0: 784, f1: 1174.7, dur: 0.16, vol: 0.11 * v, pan: mix.pan, wet: 0.35 });
        playTone(g, { type: 'sine', f0: 1174.7, f1: 1568, dur: 0.18, vol: 0.09 * v, delay: 0.05, pan: mix.pan, wet: 0.4 });
      } else {
        playTone(g, { type: 'sine', f0: 523.25, f1: 784, dur: 0.16, vol: 0.09 * v, pan: mix.pan, wet: 0.35 });
        playTone(g, { type: 'sine', f0: 784, f1: 1046.5, dur: 0.18, vol: 0.08 * v, delay: 0.06, pan: mix.pan, wet: 0.4 });
      }
    },

    playLavaSinge(pos, isPlayer = true) {
      if (!prefs.sfxEnabled || throttled('lavaSinge', 150)) {
        return;
      }
      const mix = spatialOf(pos, isPlayer);
      if (!mix.audible) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      playSample(g, g.samples.lavaRoar, {
        vol: 0.24 * mix.gainMul,
        rate: 1.28 * jitter(0.06),
        pan: mix.pan,
        maxDur: 0.22,
      });
    },

    playHookFarPull(pos, isPlayer = true) {
      if (!prefs.sfxEnabled || throttled('hookPull', 120)) {
        return;
      }
      const mix = spatialOf(pos, isPlayer);
      if (!mix.audible) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      playSample(g, g.samples.chainRattle, { vol: 0.28 * mix.gainMul, rate: 1.22, pan: mix.pan, priority: isPlayer });
      playSample(g, g.samples.steelClash, { vol: 0.24 * mix.gainMul, rate: 1.32, delay: 0.02, pan: mix.pan, wet: 0.45, maxDur: 0.26, priority: isPlayer });
    },

    playModeEvent(kind, isAlly = true) {
      if (!prefs.sfxEnabled || throttled(`mode_${kind}`, 180)) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      if (kind === 'goal') {
        duck(0.55, 0.45);
        playSample(g, g.samples.warDrumLow, { vol: 0.32, rate: 0.88, bus: g.fanfareBus, priority: true });
        playSample(g, g.samples.brassHornNote, {
          vol: 0.26,
          rate: semi(isAlly ? 0 : -4),
          maxDur: 0.32,
          bus: g.fanfareBus,
          wet: 0.5,
          priority: true,
        });
        playSample(g, g.samples.brassHornNote, {
          vol: 0.3,
          rate: semi(isAlly ? 7 : -7),
          delay: 0.14,
          maxDur: 0.5,
          bus: g.fanfareBus,
          wet: 0.55,
          priority: true,
        });
      } else if (kind === 'midpoint') {
        playTone(g, { type: 'triangle', f0: isAlly ? 587.3 : 440, f1: isAlly ? 880 : 330, dur: 0.26, vol: 0.12, bus: g.fanfareBus, wet: 0.4 });
      } else {
        // 玩家复活回场振奋短音
        playTone(g, { type: 'triangle', f0: 440, f1: 659.25, dur: 0.16, vol: 0.11, bus: g.fanfareBus, wet: 0.35 });
        playTone(g, { type: 'sine', f0: 659.25, f1: 880, dur: 0.2, vol: 0.1, delay: 0.07, bus: g.fanfareBus, wet: 0.4 });
      }
    },

    dispose() {
      bgm.dispose();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityOrBlur);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', onPageHide);
      }
      if (graph) {
        void graph.ac.close().catch(() => {});
        graph = null;
      }
    },
    playRallyEvent(kind) {
      if (!prefs.sfxEnabled) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      if (kind === 'bumper') {
        if (throttled('rally-bumper', 120)) {
          return;
        }
        // 金铆弹墙清脆双金属共鸣“叮铛！”
        playSample(g, g.samples.steelClash, { vol: 0.22, rate: 1.48, maxDur: 0.16, wet: 0.35, priority: true });
        playTone(g, { type: 'triangle', f0: 1180, f1: 1660, dur: 0.14, vol: 0.11, wet: 0.3 });
        playTone(g, { type: 'sine', f0: 2360, f1: 1980, dur: 0.18, vol: 0.075, delay: 0.015, wet: 0.35 });
        return;
      }
      if (kind === 'pad') {
        if (throttled('rally-pad', 180)) {
          return;
        }
        // 青岚顺风加速带风啸升调
        playTone(g, { type: 'sine', f0: 420, f1: 880, dur: 0.22, vol: 0.095, wet: 0.35 });
        playTone(g, { type: 'triangle', f0: 630, f1: 1120, dur: 0.18, vol: 0.07, delay: 0.04, wet: 0.35 });
        return;
      }
      if (kind === 'perfectStart') {
        if (throttled('rally-start', 300)) {
          return;
        }
        // 完美起步战鼓跃蹄爆发 + 金铃鸣响
        playSample(g, g.samples.warDrumLow, { vol: 0.28, rate: 1.05, bus: g.fanfareBus, priority: true });
        playTone(g, { type: 'triangle', f0: 880, f1: 1320, dur: 0.16, vol: 0.095, delay: 0.02, bus: g.fanfareBus, wet: 0.35 });
        playTone(g, { type: 'sine', f0: 1320, f1: 1760, dur: 0.24, vol: 0.085, delay: 0.08, bus: g.fanfareBus, wet: 0.4 });
        return;
      }
      if (kind === 'huntBoost') {
        if (throttled('rally-hunt', 180)) {
          return;
        }
        // 追猎提速轻锐疾风音
        playTone(g, { type: 'triangle', f0: 520, f1: 960, dur: 0.15, vol: 0.08, wet: 0.3 });
        playTone(g, { type: 'sine', f0: 780, f1: 1240, dur: 0.12, vol: 0.055, delay: 0.03, wet: 0.25 });
        return;
      }
      if (kind === 'lap') {
        if (throttled('rally-lap', 300)) {
          return;
        }
        // 过圈铜钟双鸣
        playTone(g, { type: 'triangle', f0: 880, f1: 870, dur: 0.26, vol: 0.11, bus: g.fanfareBus, wet: 0.45 });
        playTone(g, { type: 'sine', f0: 1320, f1: 1310, dur: 0.34, vol: 0.09, delay: 0.11, bus: g.fanfareBus, wet: 0.5 });
        return;
      }
      if (kind === 'finalLap') {
        if (throttled('rally-lap', 300)) {
          return;
        }
        // 最后一圈急促三连高音钟
        playTone(g, { type: 'triangle', f0: 988, f1: 980, dur: 0.2, vol: 0.12, bus: g.fanfareBus, wet: 0.45 });
        playTone(g, { type: 'triangle', f0: 1318, f1: 1310, dur: 0.22, vol: 0.11, delay: 0.1, bus: g.fanfareBus, wet: 0.45 });
        playTone(g, { type: 'sine', f0: 1760, f1: 1745, dur: 0.38, vol: 0.11, delay: 0.2, bus: g.fanfareBus, wet: 0.55 });
        return;
      }
      if (kind === 'finish') {
        if (throttled('rally-finish', 600)) {
          return;
        }
        // 冲线凯旋号角大三和弦
        duck(0.55, 0.5);
        playSample(g, g.samples.warDrumLow, { vol: 0.3, rate: 0.9, bus: g.fanfareBus, priority: true });
        playSample(g, g.samples.brassHornNote, { vol: 0.24, rate: semi(0), maxDur: 0.24, bus: g.fanfareBus, wet: 0.45, priority: true });
        playSample(g, g.samples.brassHornNote, { vol: 0.26, rate: semi(4), delay: 0.11, maxDur: 0.24, bus: g.fanfareBus, wet: 0.5, priority: true });
        playSample(g, g.samples.brassHornNote, { vol: 0.3, rate: semi(7), delay: 0.22, maxDur: 0.48, bus: g.fanfareBus, wet: 0.55, priority: true });
        playTone(g, { type: 'triangle', f0: 880, f1: 885, dur: 0.46, vol: 0.1, delay: 0.3, bus: g.fanfareBus, wet: 0.5 });
        return;
      }
      if (kind === 'wrongWay') {
        if (throttled('rally-wrongway', 950)) {
          return;
        }
        // 逆行轻短低沉双嘀警示
        playTone(g, { type: 'square', f0: 250, f1: 190, dur: 0.1, vol: 0.05 });
        playTone(g, { type: 'square', f0: 220, f1: 175, dur: 0.11, vol: 0.045, delay: 0.14 });
      }
    },
    playRallyEvents(events) {
      for (const ev of events) {
        this.playRallyEvent(ev);
      }
    },
    playBombTagEvent(kind) {
      if (!prefs.sfxEnabled) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      if (kind === 'ignite') {
        if (throttled('bomb-ignite', 240)) {
          return;
        }
        playTone(g, { type: 'sawtooth', f0: 260, f1: 680, dur: 0.22, vol: 0.11, bus: g.fanfareBus, wet: 0.35 });
        playTone(g, { type: 'triangle', f0: 520, f1: 880, dur: 0.18, vol: 0.09, delay: 0.09, bus: g.fanfareBus, wet: 0.4 });
        return;
      }
      if (kind === 'pass') {
        if (throttled('bomb-pass', 90)) {
          return;
        }
        playTone(g, { type: 'triangle', f0: 440, f1: 960, dur: 0.13, vol: 0.12 });
        playTone(g, { type: 'sine', f0: 980, f1: 660, dur: 0.11, vol: 0.08, delay: 0.06 });
        return;
      }
      if (kind === 'clutchPass') {
        if (throttled('bomb-clutch', 120)) {
          return;
        }
        playTone(g, { type: 'triangle', f0: 587, f1: 1175, dur: 0.16, vol: 0.14, bus: g.fanfareBus, wet: 0.4 });
        playTone(g, { type: 'sine', f0: 1568, f1: 1760, dur: 0.22, vol: 0.12, delay: 0.08, bus: g.fanfareBus, wet: 0.5 });
        return;
      }
      if (kind === 'tick' || kind === 'tickUrgent') {
        if (throttled('bomb-tick', kind === 'tickUrgent' ? 160 : 320)) {
          return;
        }
        const f = kind === 'tickUrgent' ? 1280 : 880;
        playTone(g, { type: 'square', f0: f, f1: f * 0.85, dur: 0.06, vol: kind === 'tickUrgent' ? 0.095 : 0.065 });
        return;
      }
      if (kind === 'explode') {
        if (throttled('bomb-explode', 180)) {
          return;
        }
        duck(0.45, 0.35);
        playSample(g, g.samples.warDrumLow, { vol: 0.36, rate: 0.72, bus: g.fanfareBus, priority: true });
        playTone(g, { type: 'sawtooth', f0: 175, f1: 38, dur: 0.42, vol: 0.18, bus: g.fanfareBus, wet: 0.45 });
        playTone(g, { type: 'triangle', f0: 320, f1: 72, dur: 0.3, vol: 0.12, delay: 0.04 });
      }
    },
    playBombTagEvents(events) {
      for (const ev of events) {
        this.playBombTagEvent(ev);
      }
    },
    playPinballEvent(ev) {
      if (!prefs.sfxEnabled) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      if (ev.kind === 'bumper') {
        if (throttled('pb-bumper', 48)) {
          return;
        }
        // 大调五声音阶随连击爬升（C5/D5/E5/G5/A5/C6/D6/E6/G6/A6）
        const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98, 1760];
        const idx = Math.max(0, Math.min(scale.length - 1, Math.floor((ev.combo - 1) / 2)));
        const f = scale[idx]!;
        playTone(g, {
          type: 'triangle',
          f0: f,
          f1: f * (ev.lead ? 1.18 : 1.06),
          dur: ev.lead ? 0.19 : 0.13,
          vol: ev.lead ? 0.14 : 0.1,
          bus: g.fanfareBus,
          wet: ev.lead ? 0.42 : 0.25,
        });
        if (ev.lead) {
          playTone(g, {
            type: 'sine',
            f0: f * 1.5,
            f1: f * 1.52,
            dur: 0.22,
            vol: 0.08,
            delay: 0.03,
            bus: g.fanfareBus,
            wet: 0.45,
          });
        }
        return;
      }
      if (ev.kind === 'target') {
        if (throttled('pb-target', 45)) {
          return;
        }
        playTone(g, { type: 'triangle', f0: 740, f1: 1120, dur: 0.09, vol: 0.1 });
        return;
      }
      if (ev.kind === 'bankClear') {
        if (throttled('pb-bank', 180)) {
          return;
        }
        playTone(g, { type: 'triangle', f0: 587, f1: 880, dur: 0.16, vol: 0.13, bus: g.fanfareBus, wet: 0.35 });
        playTone(g, { type: 'triangle', f0: 880, f1: 1175, dur: 0.2, vol: 0.12, delay: 0.08, bus: g.fanfareBus, wet: 0.45 });
        return;
      }
      if (ev.kind === 'ramp') {
        if (throttled('pb-ramp', 160)) {
          return;
        }
        playTone(g, {
          type: 'sine',
          f0: ev.crossLoop ? 520 : 420,
          f1: ev.crossLoop ? 1560 : 1080,
          dur: ev.crossLoop ? 0.28 : 0.18,
          vol: 0.12,
          bus: g.fanfareBus,
          wet: 0.35,
        });
        return;
      }
      if (ev.kind === 'orb') {
        if (throttled('pb-orb', 40)) {
          return;
        }
        playTone(g, { type: 'sine', f0: 1180, f1: 1580, dur: 0.075, vol: 0.08 });
        return;
      }
      if (ev.kind === 'shrineHit') {
        if (throttled('pb-shrine', 90)) {
          return;
        }
        playTone(g, { type: 'triangle', f0: 440, f1: 880, dur: 0.16, vol: 0.14, bus: g.fanfareBus, wet: 0.35 });
        return;
      }
      if (ev.kind === 'jackpot' || ev.kind === 'feverStart') {
        if (throttled(`pb-${ev.kind}`, 250)) {
          return;
        }
        const notes = ev.kind === 'jackpot' ? [523, 659, 784, 1047, 1319] : [440, 554, 659, 880, 1109];
        notes.forEach((f, idx) => {
          playTone(g, {
            type: 'triangle',
            f0: f,
            f1: f * 1.04,
            dur: 0.22,
            vol: 0.13,
            delay: idx * 0.06,
            bus: g.fanfareBus,
            wet: 0.48,
          });
        });
        return;
      }
      if (ev.kind === 'wallRivet') {
        if (throttled('pb-wall', 65)) {
          return;
        }
        playTone(g, { type: 'triangle', f0: 360, f1: 540, dur: 0.07, vol: 0.07 });
      }
    },
    playPinballEvents(events) {
      for (const ev of events) {
        this.playPinballEvent(ev);
      }
    },
    playRingTiltEvent(kind) {
      if (!prefs.sfxEnabled) {
        return;
      }
      const g = ensureGraph();
      if (!g) {
        return;
      }
      if (kind === 'ringPass') {
        if (throttled('rt-pass', 60)) {
          return;
        }
        playTone(g, { type: 'triangle', f0: 784, f1: 1175, dur: 0.14, vol: 0.11 });
        return;
      }
      if (kind === 'bullseye') {
        if (throttled('rt-bull', 70)) {
          return;
        }
        playTone(g, { type: 'triangle', f0: 880, f1: 1319, dur: 0.16, vol: 0.13, bus: g.fanfareBus, wet: 0.38 });
        playTone(g, { type: 'sine', f0: 1319, f1: 1760, dur: 0.2, vol: 0.1, delay: 0.05, bus: g.fanfareBus, wet: 0.45 });
        return;
      }
      if (kind === 'driftTilt') {
        if (throttled('rt-drift', 80)) {
          return;
        }
        playTone(g, { type: 'sine', f0: 659, f1: 1319, dur: 0.18, vol: 0.13, bus: g.fanfareBus, wet: 0.42 });
        playTone(g, { type: 'triangle', f0: 988, f1: 1976, dur: 0.22, vol: 0.1, delay: 0.06, bus: g.fanfareBus, wet: 0.48 });
        return;
      }
      if (kind === 'royalWarn') {
        if (throttled('rt-warn', 350)) {
          return;
        }
        playTone(g, { type: 'triangle', f0: 523, f1: 784, dur: 0.2, vol: 0.12, bus: g.fanfareBus, wet: 0.4 });
        playTone(g, { type: 'triangle', f0: 784, f1: 1047, dur: 0.24, vol: 0.11, delay: 0.14, bus: g.fanfareBus, wet: 0.45 });
        return;
      }
      if (kind === 'royalPass' || kind === 'arcSweep' || kind === 'finaleStart') {
        if (throttled(`rt-${kind}`, 180)) {
          return;
        }
        const notes =
          kind === 'royalPass'
            ? [659, 880, 1175, 1568]
            : kind === 'arcSweep'
              ? [587, 740, 880, 1175]
              : [440, 587, 784, 1047];
        notes.forEach((f, idx) => {
          playTone(g, {
            type: 'triangle',
            f0: f,
            f1: f * 1.03,
            dur: 0.2,
            vol: 0.13,
            delay: idx * 0.055,
            bus: g.fanfareBus,
            wet: 0.45,
          });
        });
        return;
      }
      if (kind === 'backWobble') {
        if (throttled('rt-back', 140)) {
          return;
        }
        playTone(g, { type: 'triangle', f0: 260, f1: 190, dur: 0.11, vol: 0.08 });
      }
    },
    playRingTiltEvents(events) {
      for (const ev of events) {
        this.playRingTiltEvent(ev);
      }
    },
  };
}
