export type AudioPrefs = {
  /** 战斗总音效开关（含打击、技能、击破与播报） */
  sfxEnabled: boolean;
  /** 战斗音效音量 0..1 */
  sfxVolume: number;
  /** 氛围层开关（循环战鼓号角 BGM + 战马奔跑蹄声） */
  ambienceEnabled: boolean;
  /** 氛围与战鼓 BGM 音量 0..1 */
  ambienceVolume: number;
};

export const AUDIO_PREFS_STORAGE_KEY = 'idea9_audio_prefs_v1';

export const DEFAULT_AUDIO_PREFS: Readonly<AudioPrefs> = {
  sfxEnabled: true,
  sfxVolume: 0.85,
  ambienceEnabled: true,
  ambienceVolume: 0.65,
};

export function clampAudioVolume(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) {
    return fallback;
  }
  return Math.max(0, Math.min(1, n));
}

export function normalizeAudioPrefs(raw: Partial<AudioPrefs> | null | undefined): AudioPrefs {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AUDIO_PREFS };
  }
  return {
    sfxEnabled: typeof raw.sfxEnabled === 'boolean' ? raw.sfxEnabled : DEFAULT_AUDIO_PREFS.sfxEnabled,
    sfxVolume: clampAudioVolume(raw.sfxVolume, DEFAULT_AUDIO_PREFS.sfxVolume),
    ambienceEnabled:
      typeof raw.ambienceEnabled === 'boolean' ? raw.ambienceEnabled : DEFAULT_AUDIO_PREFS.ambienceEnabled,
    ambienceVolume: clampAudioVolume(raw.ambienceVolume, DEFAULT_AUDIO_PREFS.ambienceVolume),
  };
}

export function loadAudioPrefs(): AudioPrefs {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_AUDIO_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_AUDIO_PREFS };
    }
    return normalizeAudioPrefs(JSON.parse(raw) as Partial<AudioPrefs>);
  } catch {
    return { ...DEFAULT_AUDIO_PREFS };
  }
}

export function saveAudioPrefs(prefs: AudioPrefs): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, JSON.stringify(normalizeAudioPrefs(prefs)));
  } catch {
    // 隐私模式或配额受限时静默降级。
  }
}
