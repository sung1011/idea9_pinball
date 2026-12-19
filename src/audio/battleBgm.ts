import type { SoundSampleBank } from './soundSamples';

export type BgmIntensity = 'stopped' | 'lobby' | 'normal' | 'climax';
export type BgmTheme = 'lobby' | 'arena' | 'rally' | 'arcade' | 'royale';

export type BattleBgmController = {
  setIntensity: (next: BgmIntensity) => void;
  getIntensity: () => BgmIntensity;
  setTheme: (next: BgmTheme) => void;
  getTheme: () => BgmTheme;
  pause: () => void;
  resume: () => void;
  dispose: () => void;
};

type NoteStep = {
  semi: number;
  dur: number;
  vel: number;
};

/** 音高半音偏移 → AudioBufferSourceNode playbackRate */
function semi(n: number): number {
  return Math.pow(2, n / 12);
}

// 4 小节 × 16 步 = 64 步循环
const BAR_STEPS = 16;
const LOOP_STEPS = 64;

// ---------- 1. Arena 主题（D 多利亚中古骑枪擂台） ----------
const ARENA_DRUM_NORMAL: ReadonlyArray<readonly [number, number, number]> = [
  [0, 0.92, 0.92],
  [3, 0.42, 1.06],
  [6, 0.68, 0.98],
  [8, 0.84, 0.94],
  [12, 0.56, 1.04],
  [14, 0.44, 1.12],
];

const ARENA_DRUM_CLIMAX: ReadonlyArray<readonly [number, number, number]> = [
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

const ARENA_RIM_NORMAL: ReadonlyArray<readonly [number, number]> = [
  [4, 0.48],
  [10, 0.34],
  [12, 0.46],
];

const ARENA_RIM_CLIMAX: ReadonlyArray<readonly [number, number]> = [
  [4, 0.62],
  [7, 0.32],
  [10, 0.48],
  [12, 0.64],
  [14, 0.36],
  [15, 0.44],
];

const ARENA_BASS: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.78, vel: 0.85 }], // D2
  [8, { semi: 0, dur: 0.65, vel: 0.72 }], // D2
  [16, { semi: 3, dur: 0.78, vel: 0.8 }], // F2
  [24, { semi: -2, dur: 0.7, vel: 0.76 }], // C2
  [32, { semi: 5, dur: 0.78, vel: 0.82 }], // G2
  [40, { semi: 3, dur: 0.68, vel: 0.74 }], // F2
  [48, { semi: -2, dur: 0.72, vel: 0.8 }], // C2
  [56, { semi: -5, dur: 0.76, vel: 0.84 }], // A1
]);

const ARENA_LUTE_NORMAL: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.36, vel: 0.72 }],
  [3, { semi: 7, dur: 0.3, vel: 0.58 }],
  [6, { semi: 3, dur: 0.32, vel: 0.66 }],
  [10, { semi: 7, dur: 0.32, vel: 0.54 }],
  [12, { semi: 5, dur: 0.34, vel: 0.62 }],
  [16, { semi: 3, dur: 0.36, vel: 0.7 }],
  [20, { semi: 7, dur: 0.32, vel: 0.56 }],
  [24, { semi: -2, dur: 0.36, vel: 0.68 }],
  [28, { semi: 5, dur: 0.32, vel: 0.58 }],
  [32, { semi: 5, dur: 0.36, vel: 0.72 }],
  [35, { semi: 9, dur: 0.3, vel: 0.58 }],
  [38, { semi: 7, dur: 0.32, vel: 0.66 }],
  [42, { semi: 3, dur: 0.32, vel: 0.56 }],
  [48, { semi: -2, dur: 0.36, vel: 0.7 }],
  [52, { semi: 2, dur: 0.32, vel: 0.6 }],
  [56, { semi: -5, dur: 0.38, vel: 0.74 }],
  [60, { semi: 2, dur: 0.32, vel: 0.62 }],
]);

const ARENA_HORN_NORMAL: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: -12, dur: 0.55, vel: 0.24 }],
  [6, { semi: -5, dur: 0.42, vel: 0.2 }],
  [8, { semi: -9, dur: 0.5, vel: 0.22 }],
  [32, { semi: -12, dur: 0.5, vel: 0.24 }],
  [38, { semi: -5, dur: 0.42, vel: 0.22 }],
  [40, { semi: -2, dur: 0.58, vel: 0.25 }],
  [46, { semi: -5, dur: 0.44, vel: 0.2 }],
]);

const ARENA_HORN_CLIMAX: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.44, vel: 0.28 }],
  [6, { semi: 7, dur: 0.38, vel: 0.26 }],
  [8, { semi: 5, dur: 0.46, vel: 0.24 }],
  [16, { semi: 3, dur: 0.42, vel: 0.22 }],
  [24, { semi: 0, dur: 0.48, vel: 0.24 }],
  [32, { semi: 0, dur: 0.42, vel: 0.28 }],
  [38, { semi: 7, dur: 0.4, vel: 0.28 }],
  [40, { semi: 10, dur: 0.54, vel: 0.3 }],
  [48, { semi: 7, dur: 0.52, vel: 0.25 }],
]);

// ---------- 2. Lobby 主题（92 BPM 皇家比武庭院 · 轻盈鲁特竖琴 + 暖提琴铺底） ----------
const LOBBY_BASS: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.82, vel: 0.62 }], // D2
  [16, { semi: -2, dur: 0.82, vel: 0.58 }], // C2
  [32, { semi: 5, dur: 0.82, vel: 0.6 }], // G2
  [48, { semi: -5, dur: 0.82, vel: 0.6 }], // A1
]);

const LOBBY_LUTE: ReadonlyMap<number, NoteStep> = new Map([
  // Bar 1: Dm9
  [0, { semi: 0, dur: 0.52, vel: 0.72 }],
  [2, { semi: 7, dur: 0.48, vel: 0.58 }],
  [4, { semi: 3, dur: 0.5, vel: 0.66 }],
  [6, { semi: 7, dur: 0.46, vel: 0.55 }],
  [8, { semi: 14, dur: 0.52, vel: 0.64 }],
  [10, { semi: 12, dur: 0.46, vel: 0.54 }],
  [12, { semi: 7, dur: 0.5, vel: 0.6 }],
  // Bar 2: Cmaj7
  [16, { semi: -2, dur: 0.52, vel: 0.7 }],
  [18, { semi: 5, dur: 0.48, vel: 0.56 }],
  [20, { semi: 2, dur: 0.5, vel: 0.64 }],
  [22, { semi: 5, dur: 0.46, vel: 0.54 }],
  [24, { semi: 10, dur: 0.52, vel: 0.64 }],
  [26, { semi: 7, dur: 0.46, vel: 0.54 }],
  [28, { semi: 5, dur: 0.5, vel: 0.58 }],
  // Bar 3: G6
  [32, { semi: -7, dur: 0.52, vel: 0.7 }],
  [34, { semi: 0, dur: 0.48, vel: 0.58 }],
  [36, { semi: 5, dur: 0.5, vel: 0.64 }],
  [38, { semi: 9, dur: 0.48, vel: 0.62 }],
  [40, { semi: 12, dur: 0.52, vel: 0.66 }],
  [42, { semi: 9, dur: 0.46, vel: 0.54 }],
  [44, { semi: 5, dur: 0.5, vel: 0.58 }],
  // Bar 4: Asus4 -> A
  [48, { semi: -5, dur: 0.52, vel: 0.68 }],
  [50, { semi: 2, dur: 0.48, vel: 0.56 }],
  [52, { semi: 5, dur: 0.5, vel: 0.62 }],
  [54, { semi: 7, dur: 0.48, vel: 0.6 }],
  [56, { semi: 4, dur: 0.54, vel: 0.64 }],
  [60, { semi: 7, dur: 0.5, vel: 0.58 }],
]);

const LOBBY_BELL: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.58, vel: 0.5 }], // D5
  [24, { semi: 2, dur: 0.52, vel: 0.42 }], // E5
  [32, { semi: 5, dur: 0.58, vel: 0.48 }], // G5
  [56, { semi: 7, dur: 0.58, vel: 0.46 }], // A5
]);

// ---------- 3. Rally 主题（铁蹄狂飙竞速 · 134 / 150 BPM + 末圈升调 +2 半音！） ----------
const RALLY_KICK_NORMAL: ReadonlyArray<readonly [number, number]> = [
  [0, 0.96],
  [4, 0.78],
  [6, 0.55],
  [8, 0.94],
  [12, 0.82],
  [14, 0.58],
];

const RALLY_KICK_CLIMAX: ReadonlyArray<readonly [number, number]> = [
  [0, 1.0],
  [3, 0.56],
  [4, 0.85],
  [6, 0.68],
  [8, 0.98],
  [11, 0.58],
  [12, 0.88],
  [14, 0.72],
];

const RALLY_BASS: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.32, vel: 0.88 }],
  [4, { semi: 12, dur: 0.24, vel: 0.65 }],
  [8, { semi: 0, dur: 0.3, vel: 0.82 }],
  [12, { semi: 7, dur: 0.26, vel: 0.74 }],
  [16, { semi: 5, dur: 0.32, vel: 0.86 }],
  [20, { semi: 17, dur: 0.24, vel: 0.64 }],
  [24, { semi: 5, dur: 0.3, vel: 0.82 }],
  [28, { semi: 7, dur: 0.26, vel: 0.74 }],
  [32, { semi: 7, dur: 0.32, vel: 0.88 }],
  [36, { semi: 19, dur: 0.24, vel: 0.64 }],
  [40, { semi: 5, dur: 0.3, vel: 0.82 }],
  [44, { semi: 4, dur: 0.26, vel: 0.74 }],
  [48, { semi: 0, dur: 0.32, vel: 0.9 }],
  [52, { semi: 7, dur: 0.24, vel: 0.74 }],
  [56, { semi: 10, dur: 0.28, vel: 0.8 }],
  [60, { semi: 7, dur: 0.28, vel: 0.82 }],
]);

const RALLY_LUTE: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.28, vel: 0.78 }],
  [2, { semi: 4, dur: 0.24, vel: 0.68 }],
  [4, { semi: 7, dur: 0.28, vel: 0.8 }],
  [6, { semi: 12, dur: 0.28, vel: 0.82 }],
  [8, { semi: 9, dur: 0.28, vel: 0.74 }],
  [10, { semi: 7, dur: 0.24, vel: 0.68 }],
  [12, { semi: 4, dur: 0.28, vel: 0.72 }],
  [16, { semi: 5, dur: 0.28, vel: 0.78 }],
  [18, { semi: 9, dur: 0.24, vel: 0.68 }],
  [20, { semi: 12, dur: 0.28, vel: 0.82 }],
  [22, { semi: 14, dur: 0.28, vel: 0.84 }],
  [24, { semi: 12, dur: 0.28, vel: 0.76 }],
  [28, { semi: 9, dur: 0.28, vel: 0.72 }],
  [32, { semi: 7, dur: 0.28, vel: 0.8 }],
  [34, { semi: 11, dur: 0.24, vel: 0.7 }],
  [36, { semi: 14, dur: 0.28, vel: 0.84 }],
  [38, { semi: 12, dur: 0.24, vel: 0.74 }],
  [40, { semi: 10, dur: 0.28, vel: 0.78 }],
  [44, { semi: 7, dur: 0.28, vel: 0.74 }],
  [48, { semi: 12, dur: 0.3, vel: 0.86 }],
  [52, { semi: 10, dur: 0.26, vel: 0.76 }],
  [54, { semi: 9, dur: 0.24, vel: 0.72 }],
  [56, { semi: 7, dur: 0.3, vel: 0.8 }],
  [60, { semi: 4, dur: 0.26, vel: 0.72 }],
]);

const RALLY_HORN: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.24, vel: 0.24 }],
  [6, { semi: 7, dur: 0.26, vel: 0.26 }],
  [32, { semi: 7, dur: 0.24, vel: 0.25 }],
  [38, { semi: 12, dur: 0.34, vel: 0.28 }],
  [48, { semi: 12, dur: 0.24, vel: 0.27 }],
  [54, { semi: 14, dur: 0.34, vel: 0.29 }],
]);

// ---------- 4. Arcade 主题（皇家盛典嘉年华 · 弹珠台 / 炸弹 / 挑环 / 马球 · 126 / 142 BPM） ----------
const ARCADE_BASS: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.34, vel: 0.78 }],
  [6, { semi: 7, dur: 0.26, vel: 0.66 }],
  [8, { semi: 4, dur: 0.32, vel: 0.72 }],
  [14, { semi: 7, dur: 0.24, vel: 0.64 }],
  [16, { semi: 5, dur: 0.34, vel: 0.78 }],
  [22, { semi: 9, dur: 0.26, vel: 0.66 }],
  [24, { semi: 12, dur: 0.32, vel: 0.74 }],
  [30, { semi: 9, dur: 0.24, vel: 0.64 }],
  [32, { semi: 7, dur: 0.34, vel: 0.8 }],
  [38, { semi: 11, dur: 0.26, vel: 0.68 }],
  [40, { semi: 9, dur: 0.32, vel: 0.74 }],
  [46, { semi: 7, dur: 0.24, vel: 0.66 }],
  [48, { semi: 0, dur: 0.34, vel: 0.8 }],
  [54, { semi: 4, dur: 0.26, vel: 0.68 }],
  [56, { semi: 7, dur: 0.32, vel: 0.76 }],
  [62, { semi: 11, dur: 0.24, vel: 0.68 }],
]);

const ARCADE_LUTE: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 12, dur: 0.28, vel: 0.76 }],
  [3, { semi: 9, dur: 0.24, vel: 0.68 }],
  [6, { semi: 7, dur: 0.28, vel: 0.74 }],
  [8, { semi: 4, dur: 0.28, vel: 0.72 }],
  [12, { semi: 7, dur: 0.28, vel: 0.76 }],
  [16, { semi: 9, dur: 0.28, vel: 0.76 }],
  [19, { semi: 12, dur: 0.24, vel: 0.72 }],
  [22, { semi: 14, dur: 0.28, vel: 0.8 }],
  [24, { semi: 12, dur: 0.28, vel: 0.74 }],
  [28, { semi: 9, dur: 0.28, vel: 0.7 }],
  [32, { semi: 11, dur: 0.28, vel: 0.78 }],
  [35, { semi: 14, dur: 0.24, vel: 0.74 }],
  [38, { semi: 16, dur: 0.28, vel: 0.82 }],
  [40, { semi: 14, dur: 0.28, vel: 0.76 }],
  [44, { semi: 11, dur: 0.28, vel: 0.72 }],
  [48, { semi: 12, dur: 0.3, vel: 0.82 }],
  [52, { semi: 7, dur: 0.26, vel: 0.7 }],
  [56, { semi: 9, dur: 0.28, vel: 0.76 }],
  [60, { semi: 11, dur: 0.26, vel: 0.78 }],
]);

const ARCADE_BELL: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.38, vel: 0.64 }],
  [6, { semi: 4, dur: 0.34, vel: 0.56 }],
  [12, { semi: 7, dur: 0.36, vel: 0.62 }],
  [24, { semi: 5, dur: 0.38, vel: 0.6 }],
  [32, { semi: 7, dur: 0.38, vel: 0.66 }],
  [38, { semi: 11, dur: 0.34, vel: 0.6 }],
  [48, { semi: 12, dur: 0.44, vel: 0.7 }],
  [56, { semi: 7, dur: 0.36, vel: 0.58 }],
]);

// ---------- 5. Royale 主题（铁骑吃鸡 / 赏金 / 四军 · D 弗里吉亚悬念压迫 · 112 / 138 BPM） ----------
const ROYALE_BASS: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.8, vel: 0.9 }], // D2
  [8, { semi: 0, dur: 0.62, vel: 0.72 }],
  [16, { semi: 1, dur: 0.8, vel: 0.86 }], // Eb2（弗里吉亚暗调张力）
  [24, { semi: 1, dur: 0.62, vel: 0.7 }],
  [32, { semi: -2, dur: 0.8, vel: 0.84 }], // C2
  [40, { semi: 0, dur: 0.62, vel: 0.74 }], // D2
  [48, { semi: 1, dur: 0.7, vel: 0.84 }], // Eb2
  [56, { semi: -5, dur: 0.76, vel: 0.88 }], // A1
]);

const ROYALE_LUTE_NORMAL: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.42, vel: 0.64 }],
  [6, { semi: 1, dur: 0.38, vel: 0.58 }],
  [12, { semi: 7, dur: 0.42, vel: 0.62 }],
  [16, { semi: 1, dur: 0.42, vel: 0.64 }],
  [22, { semi: 0, dur: 0.38, vel: 0.58 }],
  [28, { semi: -2, dur: 0.4, vel: 0.56 }],
  [32, { semi: -2, dur: 0.42, vel: 0.62 }],
  [38, { semi: 3, dur: 0.38, vel: 0.6 }],
  [44, { semi: 7, dur: 0.42, vel: 0.64 }],
  [48, { semi: 8, dur: 0.42, vel: 0.66 }],
  [54, { semi: 7, dur: 0.38, vel: 0.62 }],
  [60, { semi: 1, dur: 0.4, vel: 0.6 }],
]);

const ROYALE_HORN_NORMAL: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: -12, dur: 0.66, vel: 0.25 }],
  [16, { semi: -11, dur: 0.62, vel: 0.22 }], // Eb3 暗黑号角
  [32, { semi: -5, dur: 0.6, vel: 0.24 }], // A3
  [48, { semi: -11, dur: 0.44, vel: 0.22 }],
  [56, { semi: -12, dur: 0.62, vel: 0.26 }],
]);

const ROYALE_HORN_CLIMAX: ReadonlyMap<number, NoteStep> = new Map([
  [0, { semi: 0, dur: 0.48, vel: 0.3 }],
  [6, { semi: 1, dur: 0.36, vel: 0.26 }],
  [8, { semi: 7, dur: 0.5, vel: 0.3 }],
  [16, { semi: 8, dur: 0.46, vel: 0.28 }],
  [24, { semi: 7, dur: 0.48, vel: 0.26 }],
  [32, { semi: 3, dur: 0.46, vel: 0.26 }],
  [40, { semi: 7, dur: 0.48, vel: 0.28 }],
  [48, { semi: 13, dur: 0.42, vel: 0.3 }], // Eb5 决圈高潮呼号
  [54, { semi: 12, dur: 0.54, vel: 0.32 }], // D5
]);

/**
 * 多场景自适应中古配乐调度器（Web Audio Lookahead 时钟，零外部大音频包）：
 * - Lobby（92 BPM）：皇家比武庭院鲁特竖琴 + 暖提琴铺底 + 远景轻钟；
 * - Arena（116/134 BPM）：经典骑枪擂台战鼓 + 大提琴根音 + 鲁特连复段 + D 多利亚号角；
 * - Rally（134/150 BPM）：铁蹄狂飙疾驰节奏，末圈自动升调 +2 半音点燃冲刺情绪；
 * - Arcade（126/142 BPM）：弹珠台 / 炙弹 / 挑环 / 马球欢快嘉年华拨弦钟鸣律动；
 * - Royale（112/138 BPM）：铁骑吃鸡 / 赏金 / 四军弗里吉亚暗调悬念 → 决圈战鼓强袭；
 * - 暂停/切后台即时停振零耗电。
 */
export function createBattleBgm(
  getCtx: () => AudioContext | null,
  getSamples: (ac: AudioContext) => SoundSampleBank,
  getBus: (ac: AudioContext) => GainNode,
): BattleBgmController {
  let intensity: BgmIntensity = 'stopped';
  let theme: BgmTheme = 'arena';
  let paused = false;
  let timerId = 0;
  let nextStepTime = 0;
  let stepIndex = 0;

  const activeTheme = (): BgmTheme => {
    if (intensity === 'lobby') {
      return 'lobby';
    }
    return theme === 'lobby' ? 'arena' : theme;
  };

  const stepDurationSec = (): number => {
    const t = activeTheme();
    const isClimax = intensity === 'climax';
    let bpm = 116;
    if (t === 'lobby') {
      bpm = 92;
    } else if (t === 'rally') {
      bpm = isClimax ? 150 : 134;
    } else if (t === 'arcade') {
      bpm = isClimax ? 142 : 126;
    } else if (t === 'royale') {
      bpm = isClimax ? 138 : 112;
    } else {
      bpm = isClimax ? 134 : 116;
    }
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
    const safeRate = Math.max(0.25, rate);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.setValueAtTime(safeRate, when);

    const gain = ac.createGain();
    gain.gain.setValueAtTime(vol, when);
    const fullDur = buffer.duration / safeRate;
    if (maxDur !== undefined && maxDur < fullDur) {
      const fadeStart = when + Math.max(0.035, maxDur - 0.065);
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
    const stopAt = maxDur !== undefined ? when + maxDur + 0.02 : when + fullDur + 0.03;
    src.stop(stopAt);
  };

  const scheduleLobbyStep = (ac: AudioContext, bus: GainNode, s: SoundSampleBank, step: number, when: number): void => {
    const bass = LOBBY_BASS.get(step);
    if (bass) {
      scheduleBuffer(ac, bus, s.celloBass, when, bass.vel * 0.17, semi(bass.semi), 560, bass.dur);
    }
    const lute = LOBBY_LUTE.get(step);
    if (lute) {
      scheduleBuffer(ac, bus, s.lutePluck, when, lute.vel * 0.145, semi(lute.semi), 3200, lute.dur);
    }
    const bell = LOBBY_BELL.get(step);
    if (bell) {
      scheduleBuffer(ac, bus, s.bellChime, when, bell.vel * 0.085, semi(bell.semi), 4200, bell.dur);
    }
    if (step === 0 || step === 32) {
      scheduleBuffer(ac, bus, s.warDrumLow, when, 0.065, 0.88, 650, 0.34);
    }
  };

  const scheduleArenaStep = (
    ac: AudioContext,
    bus: GainNode,
    s: SoundSampleBank,
    step: number,
    when: number,
    isClimax: boolean,
  ): void => {
    const barStep = step % BAR_STEPS;
    const drums = isClimax ? ARENA_DRUM_CLIMAX : ARENA_DRUM_NORMAL;
    for (const [ds, vel, rate] of drums) {
      if (ds === barStep) {
        const barAccent = step % 32 === 0 ? 1.12 : 1.0;
        scheduleBuffer(ac, bus, s.warDrumLow, when, vel * 0.24 * barAccent, rate, isClimax ? 1850 : 1250);
        break;
      }
    }
    const rims = isClimax ? ARENA_RIM_CLIMAX : ARENA_RIM_NORMAL;
    for (const [rs, vel] of rims) {
      if (rs === barStep) {
        const jitter = 0.96 + ((step * 17) % 9) * 0.01;
        scheduleBuffer(ac, bus, s.warDrumRim, when, vel * 0.135, jitter, 3200);
        break;
      }
    }
    if (isClimax && barStep % 2 === 1) {
      scheduleBuffer(ac, bus, s.hihatTick, when, 0.052, 1.02);
    }
    const bass = ARENA_BASS.get(step);
    if (bass) {
      scheduleBuffer(
        ac,
        bus,
        s.celloBass,
        when,
        bass.vel * (isClimax ? 0.19 : 0.155),
        semi(bass.semi),
        isClimax ? 820 : 640,
        bass.dur,
      );
    }
    const lute = ARENA_LUTE_NORMAL.get(step);
    if (lute) {
      scheduleBuffer(
        ac,
        bus,
        s.lutePluck,
        when,
        lute.vel * (isClimax ? 0.125 : 0.105),
        semi(lute.semi + (isClimax ? 12 : 0)),
        isClimax ? 3800 : 2900,
        lute.dur,
      );
    }
    const horn = (isClimax ? ARENA_HORN_CLIMAX : ARENA_HORN_NORMAL).get(step);
    if (horn) {
      scheduleBuffer(
        ac,
        bus,
        s.brassHornNote,
        when,
        horn.vel * 0.24,
        semi(horn.semi),
        isClimax ? 2150 : 1600,
        horn.dur,
      );
    }
    if (isClimax && (step === 0 || step === 32)) {
      scheduleBuffer(ac, bus, s.bellChime, when, 0.068, semi(step === 0 ? 0 : 7), 4400, 0.46);
    }
  };

  const scheduleRallyStep = (
    ac: AudioContext,
    bus: GainNode,
    s: SoundSampleBank,
    step: number,
    when: number,
    isClimax: boolean,
  ): void => {
    const barStep = step % BAR_STEPS;
    // 末圈升调 +2 半音（经典竞速最终圈肾上腺素升调）
    const keyShift = isClimax ? 2 : 0;
    const kicks = isClimax ? RALLY_KICK_CLIMAX : RALLY_KICK_NORMAL;
    for (const [ks, vel] of kicks) {
      if (ks === barStep) {
        scheduleBuffer(ac, bus, s.kickPunch, when, vel * 0.24, isClimax ? 1.06 : 1.0);
        break;
      }
    }
    if (barStep === 4 || barStep === 12 || (step >= 48 && (barStep === 14 || barStep === 15))) {
      scheduleBuffer(ac, bus, s.warDrumRim, when, barStep === 4 || barStep === 12 ? 0.125 : 0.085, 1.08, 3600);
    }
    if (barStep % 4 === 2 || (isClimax && barStep % 2 === 0)) {
      scheduleBuffer(ac, bus, s.hihatTick, when, barStep % 4 === 2 ? 0.072 : 0.042, 1.05 + (barStep % 3) * 0.03);
    }
    const bass = RALLY_BASS.get(step);
    if (bass) {
      scheduleBuffer(ac, bus, s.celloBass, when, bass.vel * 0.165, semi(bass.semi + keyShift), 900, bass.dur);
    }
    const lute = RALLY_LUTE.get(step);
    if (lute) {
      scheduleBuffer(ac, bus, s.lutePluck, when, lute.vel * 0.135, semi(lute.semi + keyShift), 4200, lute.dur);
    }
    const horn = RALLY_HORN.get(step);
    if (horn) {
      scheduleBuffer(
        ac,
        bus,
        s.brassHornNote,
        when,
        horn.vel * (isClimax ? 0.28 : 0.22),
        semi(horn.semi + keyShift),
        2300,
        horn.dur,
      );
    }
    if (isClimax && (step === 0 || step === 16 || step === 32 || step === 48)) {
      scheduleBuffer(ac, bus, s.bellChime, when, 0.065, semi(keyShift + (step === 32 ? 7 : 0)), 5200, 0.34);
    }
  };

  const scheduleArcadeStep = (
    ac: AudioContext,
    bus: GainNode,
    s: SoundSampleBank,
    step: number,
    when: number,
    isClimax: boolean,
  ): void => {
    const barStep = step % BAR_STEPS;
    const keyShift = isClimax ? 2 : 0;
    if (barStep === 0 || barStep === 6 || barStep === 8 || barStep === 14) {
      scheduleBuffer(ac, bus, s.kickPunch, when, barStep === 0 || barStep === 8 ? 0.2 : 0.13, 1.08);
    }
    if (barStep === 4 || barStep === 12 || (isClimax && barStep === 10)) {
      scheduleBuffer(ac, bus, s.warDrumRim, when, 0.1, 1.16, 3800);
    }
    if (barStep % 4 === 2 || (isClimax && barStep % 2 === 1)) {
      scheduleBuffer(ac, bus, s.hihatTick, when, 0.058, 1.12);
    }
    const bass = ARCADE_BASS.get(step);
    if (bass) {
      scheduleBuffer(ac, bus, s.celloBass, when, bass.vel * 0.15, semi(bass.semi + keyShift), 860, bass.dur);
    }
    const lute = ARCADE_LUTE.get(step);
    if (lute) {
      scheduleBuffer(ac, bus, s.lutePluck, when, lute.vel * 0.135, semi(lute.semi + keyShift), 4400, lute.dur);
    }
    const bell = ARCADE_BELL.get(step);
    if (bell) {
      scheduleBuffer(
        ac,
        bus,
        s.bellChime,
        when,
        bell.vel * (isClimax ? 0.105 : 0.08),
        semi(bell.semi + keyShift),
        5200,
        bell.dur,
      );
    }
    if (isClimax && (step === 0 || step === 32 || step === 48)) {
      scheduleBuffer(ac, bus, s.brassHornNote, when, 0.068, semi(keyShift + (step === 48 ? 7 : 0)), 2200, 0.28);
    }
  };

  const scheduleRoyaleStep = (
    ac: AudioContext,
    bus: GainNode,
    s: SoundSampleBank,
    step: number,
    when: number,
    isClimax: boolean,
  ): void => {
    const barStep = step % BAR_STEPS;
    if (isClimax) {
      for (const [ds, vel, rate] of ARENA_DRUM_CLIMAX) {
        if (ds === barStep) {
          scheduleBuffer(ac, bus, s.warDrumLow, when, vel * 0.26, rate * 0.94, 1750);
          break;
        }
      }
      if (barStep === 4 || barStep === 10 || barStep === 12 || barStep === 15) {
        scheduleBuffer(ac, bus, s.warDrumRim, when, 0.095, 0.96, 3000);
      }
      if (barStep % 2 === 1) {
        scheduleBuffer(ac, bus, s.hihatTick, when, 0.055, 0.94);
      }
    } else {
      if (barStep === 0 || barStep === 6 || barStep === 10) {
        scheduleBuffer(ac, bus, s.warDrumLow, when, barStep === 0 ? 0.22 : 0.14, 0.86, 1050);
      }
      if (barStep === 12) {
        scheduleBuffer(ac, bus, s.warDrumRim, when, 0.065, 0.9, 2400);
      }
    }
    const bass = ROYALE_BASS.get(step);
    if (bass) {
      scheduleBuffer(
        ac,
        bus,
        s.celloBass,
        when,
        bass.vel * (isClimax ? 0.2 : 0.175),
        semi(bass.semi),
        isClimax ? 760 : 540,
        bass.dur,
      );
    }
    const lute = ROYALE_LUTE_NORMAL.get(step);
    if (lute) {
      scheduleBuffer(
        ac,
        bus,
        s.lutePluck,
        when,
        lute.vel * (isClimax ? 0.12 : 0.095),
        semi(lute.semi + (isClimax ? 12 : 0)),
        isClimax ? 3400 : 2500,
        lute.dur,
      );
    }
    const horn = (isClimax ? ROYALE_HORN_CLIMAX : ROYALE_HORN_NORMAL).get(step);
    if (horn) {
      scheduleBuffer(
        ac,
        bus,
        s.brassHornNote,
        when,
        horn.vel * 0.25,
        semi(horn.semi),
        isClimax ? 2100 : 1450,
        horn.dur,
      );
    }
  };

  const scheduleStep = (ac: AudioContext, step: number, when: number): void => {
    const samples = getSamples(ac);
    const bus = getBus(ac);
    const t = activeTheme();
    const isClimax = intensity === 'climax';

    if (t === 'lobby') {
      scheduleLobbyStep(ac, bus, samples, step, when);
    } else if (t === 'rally') {
      scheduleRallyStep(ac, bus, samples, step, when, isClimax);
    } else if (t === 'arcade') {
      scheduleArcadeStep(ac, bus, samples, step, when, isClimax);
    } else if (t === 'royale') {
      scheduleRoyaleStep(ac, bus, samples, step, when, isClimax);
    } else {
      scheduleArenaStep(ac, bus, samples, step, when, isClimax);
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
      const switchedLobby = (intensity === 'lobby') !== (next === 'lobby');
      intensity = next;
      if (next === 'stopped') {
        stopTimer();
        stepIndex = 0;
        nextStepTime = 0;
        return;
      }
      if (wasStopped || switchedLobby) {
        stepIndex = 0;
        nextStepTime = 0;
      }
      ensureTimer();
    },
    getIntensity: () => intensity,
    setTheme(next) {
      if (theme === next) {
        return;
      }
      theme = next;
      if (intensity !== 'stopped' && intensity !== 'lobby') {
        stepIndex = 0;
      }
    },
    getTheme: () => activeTheme(),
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
