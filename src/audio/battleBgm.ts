import type { SoundSampleBank } from './soundSamples';

export type BgmIntensity = 'stopped' | 'normal' | 'climax';

export type BattleBgmController = {
  setIntensity: (next: BgmIntensity) => void;
  getIntensity: () => BgmIntensity;
  pause: () => void;
  resume: () => void;
  dispose: () => void;
};

/** 音高半音偏移 → AudioBufferSourceNode playbackRate */
function semi(n: number): number {
  return Math.pow(2, n / 12);
}

/**
 * 轻量化中古战鼓与号角循环 BGM 调度器（Web Audio Lookahead 时钟）：
 * - Normal（116 BPM）：4 小节中古战马奔腾节律（低音战鼓 + 军鼓边击）+ 隔小节远景 D 多利亚铜管号角主题；
 * - Climax（132 BPM，最后 20 秒 / 突然死亡 / 加时）：紧凑双拍战鼓 + 加密军鼓催阵 + 昂扬高八度号角呼应；
 * - 零外部音频包、零阻塞，大厅/暂停/切后台完全停振零耗电。
 */
export function createBattleBgm(
  getCtx: () => AudioContext | null,
  getSamples: (ac: AudioContext) => SoundSampleBank,
  getBus: (ac: AudioContext) => GainNode,
): BattleBgmController {
  let intensity: BgmIntensity = 'stopped';
  let paused = false;
  let timerId = 0;
  let nextStepTime = 0;
  let stepIndex = 0;

  // 4 小节 × 16 步 = 64 步循环
  const BAR_STEPS = 16;
  const LOOP_STEPS = 64;

  // 单小节低音战鼓谱面：[step, vel, rate]
  const DRUM_NORMAL: ReadonlyArray<readonly [number, number, number]> = [
    [0, 0.92, 0.92],
    [3, 0.42, 1.06],
    [6, 0.68, 0.98],
    [8, 0.84, 0.94],
    [12, 0.56, 1.04],
    [14, 0.44, 1.12],
  ];

  const DRUM_CLIMAX: ReadonlyArray<readonly [number, number, number]> = [
    [0, 1.0, 0.92],
    [2, 0.45, 1.1],
    [3, 0.55, 1.04],
    [6, 0.78, 0.98],
    [8, 0.94, 0.93],
    [10, 0.52, 1.08],
    [12, 0.72, 1.02],
    [14, 0.62, 1.12],
    [15, 0.48, 1.16],
  ];

  const RIM_NORMAL: ReadonlyArray<readonly [number, number]> = [
    [4, 0.48],
    [10, 0.34],
    [12, 0.46],
  ];

  const RIM_CLIMAX: ReadonlyArray<readonly [number, number]> = [
    [4, 0.62],
    [7, 0.32],
    [10, 0.48],
    [12, 0.64],
    [14, 0.36],
    [15, 0.44],
  ];

  // D 多利亚中古号角短动机（以 D4=0 为基准半音偏移），第 1/3 小节鸣奏，第 2/4 小节留白避免听觉疲劳
  const HORN_MOTIF_NORMAL: ReadonlyMap<number, { semi: number; dur: number; vel: number }> = new Map([
    [0, { semi: -12, dur: 0.55, vel: 0.24 }], // 低 D3 铺底
    [6, { semi: -5, dur: 0.42, vel: 0.2 }], // A3
    [8, { semi: -9, dur: 0.5, vel: 0.22 }], // F3
    [32, { semi: -12, dur: 0.5, vel: 0.24 }], // D3
    [38, { semi: -5, dur: 0.42, vel: 0.22 }], // A3
    [40, { semi: -2, dur: 0.58, vel: 0.25 }], // C4
    [46, { semi: -5, dur: 0.44, vel: 0.2 }], // A3
  ]);

  const HORN_MOTIF_CLIMAX: ReadonlyMap<number, { semi: number; dur: number; vel: number }> = new Map([
    [0, { semi: 0, dur: 0.44, vel: 0.28 }], // D4
    [6, { semi: 7, dur: 0.38, vel: 0.26 }], // A4
    [8, { semi: 5, dur: 0.46, vel: 0.24 }], // G4
    [16, { semi: 3, dur: 0.42, vel: 0.22 }], // F4
    [24, { semi: 0, dur: 0.48, vel: 0.24 }], // D4
    [32, { semi: 0, dur: 0.42, vel: 0.28 }], // D4
    [38, { semi: 7, dur: 0.4, vel: 0.28 }], // A4
    [40, { semi: 10, dur: 0.54, vel: 0.3 }], // C5
    [48, { semi: 7, dur: 0.52, vel: 0.25 }], // A4
  ]);

  const stepDurationSec = (): number => {
    const bpm = intensity === 'climax' ? 132 : 116;
    return 60 / bpm / 4;
  };

  const scheduleBuffer = (
    ac: AudioContext,
    bus: GainNode,
    buffer: AudioBuffer,
    when: number,
    vol: number,
    rate: number,
    lowpassHz?: number,
    maxDur?: number,
  ): void => {
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(rate, when);

    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, when);
    if (maxDur !== undefined && maxDur < buffer.duration / Math.max(0.25, rate)) {
      const fadeStart = when + Math.max(0.05, maxDur - 0.08);
      gain.gain.setValueAtTime(vol, fadeStart);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + maxDur);
    }

    if (lowpassHz) {
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(lowpassHz, when);
      src.connect(lp);
      lp.connect(gain);
    } else {
      src.connect(gain);
    }
    gain.connect(bus);
    src.start(when);
    const stopAt = maxDur !== undefined ? when + maxDur + 0.02 : when + buffer.duration / Math.max(0.25, rate) + 0.03;
    src.stop(stopAt);
  };

  const scheduleStep = (ac: AudioContext, step: number, when: number): void => {
    const samples = getSamples(ac);
    const bus = getBus(ac);
    const barStep = step % BAR_STEPS;
    const isClimax = intensity === 'climax';

    const drums = isClimax ? DRUM_CLIMAX : DRUM_NORMAL;
    for (const [s, vel, rate] of drums) {
      if (s === barStep) {
        const barAccent = step % 32 === 0 ? 1.12 : 1.0;
        scheduleBuffer(ac, bus, samples.warDrumLow, when, vel * 0.26 * barAccent, rate, isClimax ? 1800 : 1200);
        break;
      }
    }

    const rims = isClimax ? RIM_CLIMAX : RIM_NORMAL;
    for (const [s, vel] of rims) {
      if (s === barStep) {
        const jitter = 0.96 + ((step * 17) % 9) * 0.01;
        scheduleBuffer(ac, bus, samples.warDrumRim, when, vel * 0.14, jitter, 3200);
        break;
      }
    }

    const motif = isClimax ? HORN_MOTIF_CLIMAX : HORN_MOTIF_NORMAL;
    const horn = motif.get(step);
    if (horn) {
      scheduleBuffer(
        ac,
        bus,
        samples.brassHornNote,
        when,
        horn.vel * 0.24,
        semi(horn.semi),
        isClimax ? 2100 : 1550,
        horn.dur,
      );
    }
  };

  const stopTimer = (): void => {
    if (timerId) {
      window.clearInterval(timerId);
      timerId = 0;
    }
  };

  const pump = (): void => {
    if (paused || intensity === 'stopped') {
      stopTimer();
      return;
    }
    const ac = getCtx();
    if (!ac || ac.state !== 'running') {
      return;
    }
    const now = ac.currentTime;
    if (nextStepTime < now - 0.12 || nextStepTime === 0) {
      nextStepTime = now + 0.04;
    }
    const horizon = now + 0.2;
    while (nextStepTime < horizon) {
      scheduleStep(ac, stepIndex, nextStepTime);
      stepIndex = (stepIndex + 1) % LOOP_STEPS;
      nextStepTime += stepDurationSec();
    }
  };

  const ensureTimer = (): void => {
    if (paused || intensity === 'stopped') {
      stopTimer();
      return;
    }
    if (!timerId && typeof window !== 'undefined') {
      nextStepTime = 0;
      timerId = window.setInterval(pump, 75);
      pump();
    }
  };

  return {
    setIntensity(next) {
      if (intensity === next) {
        if (next !== 'stopped' && !paused) {
          ensureTimer();
        }
        return;
      }
      const wasStopped = intensity === 'stopped';
      intensity = next;
      if (next === 'stopped') {
        stopTimer();
        stepIndex = 0;
        nextStepTime = 0;
        return;
      }
      if (wasStopped) {
        stepIndex = 0;
        nextStepTime = 0;
      }
      ensureTimer();
    },
    getIntensity: () => intensity,
    pause() {
      paused = true;
      stopTimer();
    },
    resume() {
      paused = false;
      if (intensity !== 'stopped') {
        nextStepTime = 0;
        ensureTimer();
      }
    },
    dispose() {
      intensity = 'stopped';
      paused = true;
      stopTimer();
    },
  };
}
