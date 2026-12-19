/**
 * 零外部请求的程序化高保真 PCM 采样库（AudioBuffer Cache）：
 * 在 AudioContext 首次解锁时一次性离线烘焙（总耗时 < 8ms），覆盖：
 * - 中古沙场双声道短混响脉冲（arenaReverbIr）
 * - 战鼓低音皮膜 / 军鼓边击 / 皇家铜管战号 / 鲁特拨弦 / 大提琴低音 / 圣钟晶鸣 / 竞速底鼓与沙锤（多场景自适应 BGM 与赛程号角）
 * - 四变体草沙马蹄与急刹刨土（战马动态节拍）
 * - 锻钢交鸣 / 铁链哗啦 / 晶镜碎裂 / 岩裂震地 / 旋刃破风 / 雷弧炸裂 / 熔岩吞噬 / 次低频重击底拳（核心打击与 10 英雄专属材质）
 */

export type SoundSampleBank = {
  sampleRate: number;
  arenaReverbIr: AudioBuffer;
  warDrumLow: AudioBuffer;
  warDrumRim: AudioBuffer;
  hoofTurf: readonly [AudioBuffer, AudioBuffer, AudioBuffer, AudioBuffer];
  hoofSkid: AudioBuffer;
  steelClash: AudioBuffer;
  chainRattle: AudioBuffer;
  crystalShatter: AudioBuffer;
  earthCrackle: AudioBuffer;
  windBlade: AudioBuffer;
  arcZap: AudioBuffer;
  lavaRoar: AudioBuffer;
  brassHornNote: AudioBuffer;
  lutePluck: AudioBuffer;
  celloBass: AudioBuffer;
  bellChime: AudioBuffer;
  kickPunch: AudioBuffer;
  hihatTick: AudioBuffer;
  impactSub: AudioBuffer;
  noiseShort: AudioBuffer;
};

/** 基准铜管号角音高（D4 = 293.66Hz），播放时按半音比缩放 playbackRate 构成中古调式号角 */
export const BRASS_HORN_BASE_HZ = 293.6648;
/** 基准中古鲁特琴/竖琴拨弦音高（D4 = 293.66Hz） */
export const LUTE_PLUCK_BASE_HZ = 293.6648;
/** 基准低音弦乐/古提琴根音音高（D2 = 73.42Hz） */
export const CELLO_BASS_BASE_HZ = 73.4162;
/** 基准圣钟/星棱晶鸣音高（D5 = 587.33Hz） */
export const BELL_CHIME_BASE_HZ = 587.3295;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeMono(ac: AudioContext, durSec: number, fill: (out: Float32Array, sr: number) => void): AudioBuffer {
  const sr = ac.sampleRate;
  const len = Math.max(64, Math.floor(sr * durSec));
  const buf = ac.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  fill(out, sr);
  return buf;
}

function normalizeSoft(data: Float32Array, targetPeak = 0.88): void {
  let peak = 0;
  for (let i = 0; i < data.length; i += 1) {
    const v = Math.abs(data[i]);
    if (v > peak) {
      peak = v;
    }
  }
  if (peak < 1e-6) {
    return;
  }
  const gain = targetPeak / peak;
  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.tanh(data[i] * gain * 1.15) * 0.92;
  }
}

function bakeArenaReverbIr(ac: AudioContext): AudioBuffer {
  const sr = ac.sampleRate;
  const dur = 0.4;
  const len = Math.floor(sr * dur);
  const buf = ac.createBuffer(2, len, sr);
  const taps = [
    { ms: 11, g: 0.48, ch: 0 },
    { ms: 17, g: 0.44, ch: 1 },
    { ms: 29, g: 0.34, ch: 0 },
    { ms: 37, g: 0.31, ch: 1 },
    { ms: 54, g: 0.22, ch: 0 },
    { ms: 68, g: 0.19, ch: 1 },
  ];
  for (let ch = 0; ch < 2; ch += 1) {
    const out = buf.getChannelData(ch);
    const rng = mulberry32(ch === 0 ? 104729 : 224737);
    let lp = 0;
    for (let i = 0; i < len; i += 1) {
      const t = i / sr;
      const env = Math.exp(-t * 9.5);
      const raw = (rng() * 2 - 1) * env;
      // 温暖石木沙场低通阻尼，去除刺耳高频尾音
      lp = lp * 0.74 + raw * 0.26;
      out[i] = lp * 0.55;
    }
    for (const tap of taps) {
      if (tap.ch !== ch) {
        continue;
      }
      const idx = Math.floor((tap.ms / 1000) * sr);
      if (idx < len) {
        out[idx] += tap.g;
        if (idx + 1 < len) {
          out[idx + 1] += tap.g * 0.45;
        }
      }
    }
  }
  return buf;
}

function bakeWarDrumLow(ac: AudioContext): AudioBuffer {
  return makeMono(ac, 0.42, (out, sr) => {
    const rng = mulberry32(4109);
    let phase1 = 0;
    let phase2 = 0;
    let lpNoise = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const f1 = 56 + 64 * Math.exp(-t * 28);
      const f2 = 164 + 42 * Math.exp(-t * 36);
      phase1 += (2 * Math.PI * f1) / sr;
      phase2 += (2 * Math.PI * f2) / sr;
      const body = Math.sin(phase1) * Math.exp(-t * 7.8) * 0.92;
      const shell = Math.sin(phase2) * Math.exp(-t * 17) * 0.28;
      const rawN = rng() * 2 - 1;
      lpNoise = lpNoise * 0.72 + rawN * 0.28;
      const beater = lpNoise * Math.exp(-t * 62) * 0.78;
      const attack = Math.min(1, t / 0.0025);
      out[i] = (body + shell + beater) * attack;
    }
    normalizeSoft(out, 0.9);
  });
}

function bakeWarDrumRim(ac: AudioContext): AudioBuffer {
  return makeMono(ac, 0.14, (out, sr) => {
    const rng = mulberry32(7331);
    let hpPrev = 0;
    let lpSnare = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const wood =
        (Math.sin(2 * Math.PI * 690 * t) * 0.55 + Math.sin(2 * Math.PI * 1180 * t) * 0.35) *
        Math.exp(-t * 48);
      const n = rng() * 2 - 1;
      const hp = n - hpPrev * 0.65;
      hpPrev = n;
      lpSnare = lpSnare * 0.32 + hp * 0.68;
      const snare = lpSnare * Math.exp(-t * 26) * 0.62;
      out[i] = (wood + snare) * Math.min(1, t / 0.0015);
    }
    normalizeSoft(out, 0.82);
  });
}

function bakeHoofTurf(ac: AudioContext, variant: number): AudioBuffer {
  return makeMono(ac, 0.088, (out, sr) => {
    const rng = mulberry32(9001 + variant * 797);
    const cupHz = 255 + variant * 28;
    const thudHz = 92 + variant * 9;
    let lp = 0;
    let bp1 = 0;
    let bp2 = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const n = rng() * 2 - 1;
      // 沙土轻溅带通质感
      lp = lp * 0.66 + n * 0.34;
      bp1 = bp1 * 0.82 + (n - lp) * 0.18;
      bp2 = bp2 * 0.52 + bp1 * 0.48;
      const turf = bp2 * Math.exp(-t * 46) * 0.72;
      // 蹄壳落地微空腔共鸣
      const cup = Math.sin(2 * Math.PI * (cupHz * Math.exp(-t * 8)) * t) * Math.exp(-t * 58) * 0.46;
      const thud = Math.sin(2 * Math.PI * thudHz * t) * Math.exp(-t * 34) * 0.55;
      out[i] = (turf + cup + thud) * Math.min(1, t / 0.002);
    }
    normalizeSoft(out, 0.78);
  });
}

function bakeHoofSkid(ac: AudioContext): AudioBuffer {
  return makeMono(ac, 0.22, (out, sr) => {
    const rng = mulberry32(15991);
    let lp = 0;
    let hp = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const n = rng() * 2 - 1;
      lp = lp * 0.55 + n * 0.45;
      hp = lp - hp * 0.42;
      const env = Math.sin(Math.min(1, t / 0.04) * (Math.PI / 2)) * Math.exp(-t * 11.5);
      const grit = hp * env * 0.85;
      const stomp = Math.sin(2 * Math.PI * 105 * t) * Math.exp(-t * 35) * 0.35;
      out[i] = grit + stomp;
    }
    normalizeSoft(out, 0.8);
  });
}

function bakeSteelClash(ac: AudioContext): AudioBuffer {
  // 9 组非谐波锻钢泛音，打造清脆冷兵器“铛——！”质感
  const ratios = [1.0, 1.41, 2.09, 2.76, 3.41, 4.18, 5.03, 5.95, 7.12];
  const amps = [0.42, 0.36, 0.34, 0.28, 0.22, 0.19, 0.14, 0.11, 0.08];
  const decays = [7.5, 9.2, 11.0, 13.5, 16.0, 19.0, 22.0, 26.0, 31.0];
  return makeMono(ac, 0.42, (out, sr) => {
    const rng = mulberry32(20261);
    const baseHz = 735;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      let sum = 0;
      for (let k = 0; k < ratios.length; k += 1) {
        const f = baseHz * ratios[k];
        sum += Math.sin(2 * Math.PI * f * t + k * 0.7) * amps[k] * Math.exp(-t * decays[k]);
      }
      const click = (rng() * 2 - 1) * Math.exp(-t * 95) * 0.55;
      const punch = Math.sin(2 * Math.PI * (170 * Math.exp(-t * 14)) * t) * Math.exp(-t * 22) * 0.42;
      out[i] = (sum + click + punch) * Math.min(1, t / 0.0012);
    }
    normalizeSoft(out, 0.9);
  });
}

function bakeChainRattle(ac: AudioContext): AudioBuffer {
  return makeMono(ac, 0.28, (out, sr) => {
    const rng = mulberry32(31337);
    const hits = [0.0, 0.022, 0.048, 0.072, 0.105, 0.138, 0.172, 0.205];
    for (let h = 0; h < hits.length; h += 1) {
      const start = Math.floor(hits[h] * sr);
      const f1 = 2150 + rng() * 1450;
      const f2 = f1 * (1.46 + rng() * 0.25);
      const weight = 1 - h * 0.08;
      const linkLen = Math.floor(0.055 * sr);
      for (let j = 0; j < linkLen && start + j < out.length; j += 1) {
        const t = j / sr;
        const ring =
          (Math.sin(2 * Math.PI * f1 * t) * 0.55 + Math.sin(2 * Math.PI * f2 * t) * 0.45) *
          Math.exp(-t * 72);
        const snap = (rng() * 2 - 1) * Math.exp(-t * 130) * 0.38;
        out[start + j] += (ring + snap) * weight;
      }
    }
    normalizeSoft(out, 0.85);
  });
}

function bakeCrystalShatter(ac: AudioContext): AudioBuffer {
  return makeMono(ac, 0.36, (out, sr) => {
    const rng = mulberry32(44557);
    const shards = [0.0, 0.014, 0.032, 0.056, 0.088, 0.125, 0.165];
    for (let s = 0; s < shards.length; s += 1) {
      const start = Math.floor(shards[s] * sr);
      const f = 1850 + rng() * 3600;
      const f2 = f * 1.503;
      const dur = Math.floor(0.14 * sr);
      const amp = 0.85 - s * 0.08;
      for (let j = 0; j < dur && start + j < out.length; j += 1) {
        const t = j / sr;
        const tone =
          (Math.sin(2 * Math.PI * f * t) * 0.6 + Math.sin(2 * Math.PI * f2 * t) * 0.4) *
          Math.exp(-t * 28);
        out[start + j] += tone * amp;
      }
    }
    normalizeSoft(out, 0.82);
  });
}

function bakeEarthCrackle(ac: AudioContext): AudioBuffer {
  return makeMono(ac, 0.44, (out, sr) => {
    const rng = mulberry32(55109);
    let lp = 0;
    let phase = 0;
    const cracks = [0.01, 0.045, 0.09, 0.14, 0.195, 0.255];
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const f = 29 + 56 * Math.exp(-t * 16);
      phase += (2 * Math.PI * f) / sr;
      const sub = Math.sin(phase) * Math.exp(-t * 6.5) * 0.92;
      const n = rng() * 2 - 1;
      lp = lp * 0.84 + n * 0.16;
      const rumble = lp * Math.exp(-t * 7.2) * 0.78;
      out[i] = (sub + rumble) * Math.min(1, t / 0.003);
    }
    for (let c = 0; c < cracks.length; c += 1) {
      const st = Math.floor(cracks[c] * sr);
      const clen = Math.floor(0.03 * sr);
      for (let j = 0; j < clen && st + j < out.length; j += 1) {
        const t = j / sr;
        const grit = (rng() * 2 - 1) * Math.exp(-t * 95) * (0.48 - c * 0.05);
        out[st + j] += grit;
      }
    }
    normalizeSoft(out, 0.92);
  });
}

function bakeWindBlade(ac: AudioContext): AudioBuffer {
  return makeMono(ac, 0.34, (out, sr) => {
    const rng = mulberry32(66191);
    let y1 = 0;
    let y2 = 0;
    let bladePhase = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const u = t / 0.34;
      // 扫频风刃：先升后降的空气切割质感
      const sweep = Math.sin(Math.PI * u);
      const fc = 420 + 1350 * sweep;
      const w = (2 * Math.PI * fc) / sr;
      const q = 0.26;
      const n = rng() * 2 - 1;
      const band = n - y2 - q * y1;
      y1 += w * band;
      y2 += w * y1;
      bladePhase += (2 * Math.PI * (340 + 260 * sweep)) / sr;
      const hum = Math.sin(bladePhase) * sweep * 0.22;
      out[i] = (y1 * 0.72 + hum) * sweep;
    }
    normalizeSoft(out, 0.84);
  });
}

function bakeArcZap(ac: AudioContext): AudioBuffer {
  return makeMono(ac, 0.24, (out, sr) => {
    const rng = mulberry32(77313);
    let modPhase = 0;
    let carPhase = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const env = Math.exp(-t * 16.5);
      modPhase += (2 * Math.PI * (240 + 480 * Math.exp(-t * 20))) / sr;
      const fm = Math.sin(modPhase) * 8.5 * env;
      carPhase += (2 * Math.PI * (1450 * Math.exp(-t * 4.5))) / sr;
      const crackle = Math.sin(carPhase + fm) * env * 0.55;
      const snap = (rng() * 2 - 1) * (rng() > 0.7 ? 1 : 0.25) * Math.exp(-t * 24) * 0.62;
      out[i] = (crackle + snap) * Math.min(1, t / 0.001);
    }
    normalizeSoft(out, 0.86);
  });
}

function bakeLavaRoar(ac: AudioContext): AudioBuffer {
  return makeMono(ac, 0.48, (out, sr) => {
    const rng = mulberry32(88919);
    let lp = 0;
    let steamPrev = 0;
    let phase = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const env = Math.sin(Math.min(1, t / 0.04) * (Math.PI / 2)) * Math.exp(-t * 4.8);
      const n = rng() * 2 - 1;
      lp = lp * 0.88 + n * 0.12;
      const steam = (n - steamPrev * 0.72) * Math.exp(-t * 6.5) * 0.42;
      steamPrev = n;
      const bubble = 1 + 0.35 * Math.sin(2 * Math.PI * 13 * t);
      phase += (2 * Math.PI * (74 + 34 * Math.exp(-t * 10))) / sr;
      const roar = (Math.sin(phase) * 0.65 + lp * 1.15 * bubble) * env;
      out[i] = roar + steam;
    }
    normalizeSoft(out, 0.9);
  });
}

function bakeBrassHornNote(ac: AudioContext): AudioBuffer {
  // 中古铜管号角：暖泛音列 + 气吐起音 + 自然微颤音（基准 D4 = 293.66Hz）
  return makeMono(ac, 0.72, (out, sr) => {
    const harmonics = [
      { mult: 1, amp: 0.78 },
      { mult: 2, amp: 0.54 },
      { mult: 3, amp: 0.38 },
      { mult: 4, amp: 0.24 },
      { mult: 5, amp: 0.14 },
      { mult: 6, amp: 0.08 },
    ];
    let phase = 0;
    let lp = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const attack = Math.min(1, t / 0.042);
      const release = t > 0.46 ? Math.max(0, 1 - (t - 0.46) / 0.26) : 1;
      const vib = 1 + 0.0045 * Math.sin(2 * Math.PI * 5.2 * t) * Math.min(1, t / 0.16);
      // 铜管起音微微向上滑入音准，更像真实军号
      const pitchAttack = 1 - 0.018 * Math.exp(-t * 42);
      const f = BRASS_HORN_BASE_HZ * vib * pitchAttack;
      phase += (2 * Math.PI * f) / sr;
      let sample = 0;
      const bright = 0.58 + 0.42 * Math.min(1, t / 0.09) * release;
      for (const h of harmonics) {
        const weight = h.amp * (h.mult > 2 ? bright : 1);
        sample += Math.sin(phase * h.mult) * weight;
      }
      // 温和低通去塑料锯齿感
      lp = lp * 0.48 + sample * 0.52;
      out[i] = lp * attack * release;
    }
    normalizeSoft(out, 0.86);
  });
}

function bakeLutePluck(ac: AudioContext): AudioBuffer {
  // 中古鲁特琴/竖琴拨弦（Karplus-Strong 物理建模 + 琴箱暖木共鸣，基准 D4 = 293.66Hz）
  return makeMono(ac, 0.56, (out, sr) => {
    const rng = mulberry32(114203);
    const exactDelay = Math.max(8, sr / LUTE_PLUCK_BASE_HZ - 0.5);
    const nInt = Math.floor(exactDelay);
    const frac = exactDelay - nInt;
    const ringLen = nInt + 2;
    const ring = new Float32Array(ringLen);
    // 用轻度柔化白噪初始化拨弦激励，模拟手指拨动羊肠弦而非刺耳金属丝
    let seedLp = 0;
    let dcSum = 0;
    for (let i = 0; i < ringLen; i += 1) {
      const r = rng() * 2 - 1;
      seedLp = seedLp * 0.55 + r * 0.45;
      ring[i] = seedLp;
      dcSum += seedLp;
    }
    const dc = dcSum / ringLen;
    for (let i = 0; i < ringLen; i += 1) {
      ring[i] -= dc;
    }
    let write = 0;
    let bodyLp = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const r0 = (write - nInt + ringLen) % ringLen;
      const r1 = (write - nInt - 1 + ringLen) % ringLen;
      const r2 = (write - nInt + 1 + ringLen) % ringLen;
      const delayed = ring[r0] * (1 - frac) + ring[r1] * frac;
      const prev = ring[r2] * (1 - frac) + ring[r0] * frac;
      const next = 0.9962 * 0.5 * (delayed + prev);
      ring[write] = next;
      write = (write + 1) % ringLen;
      bodyLp = bodyLp * 0.34 + next * 0.66;
      const woodBody = Math.sin(2 * Math.PI * LUTE_PLUCK_BASE_HZ * t) * Math.exp(-t * 11) * 0.16;
      const env = Math.min(1, t / 0.0025) * Math.exp(-t * 3.8);
      const tailFade = t > 0.5 ? Math.max(0, 1 - (t - 0.5) / 0.06) : 1;
      out[i] = (bodyLp + woodBody) * env * tailFade;
    }
    normalizeSoft(out, 0.84);
  });
}

function bakeCelloBass(ac: AudioContext): AudioBuffer {
  // 中古低音大提琴/古提琴铺底（基准 D2 = 73.42Hz）：厚实弓弦泛音 + 柔和起弓 + 温暖低通
  return makeMono(ac, 0.82, (out, sr) => {
    const harmonics = [
      { mult: 1, amp: 0.95 },
      { mult: 2, amp: 0.62 },
      { mult: 3, amp: 0.34 },
      { mult: 4, amp: 0.19 },
      { mult: 5, amp: 0.09 },
    ];
    let phase = 0;
    let lp = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const attack = Math.min(1, t / 0.052);
      const release = t > 0.54 ? Math.max(0, 1 - (t - 0.54) / 0.28) : 1;
      const vib = 1 + 0.003 * Math.sin(2 * Math.PI * 4.5 * t) * Math.min(1, t / 0.18);
      phase += (2 * Math.PI * CELLO_BASS_BASE_HZ * vib) / sr;
      let sum = 0;
      for (const h of harmonics) {
        sum += Math.sin(phase * h.mult) * h.amp;
      }
      lp = lp * 0.6 + sum * 0.4;
      out[i] = lp * attack * release;
    }
    normalizeSoft(out, 0.84);
  });
}

function bakeBellChime(ac: AudioContext): AudioBuffer {
  // 皇家圣钟 / 星棱晶鸣（基准 D5 = 587.33Hz）：清透钟鸣泛音列，适配嘉年华/星棱与大招提示
  const partials = [
    { ratio: 1.0, amp: 0.68, decay: 5.0 },
    { ratio: 2.0, amp: 0.36, decay: 7.8 },
    { ratio: 2.996, amp: 0.2, decay: 10.6 },
    { ratio: 4.02, amp: 0.11, decay: 14.2 },
    { ratio: 5.4, amp: 0.055, decay: 18.5 },
  ];
  return makeMono(ac, 0.6, (out, sr) => {
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const attack = Math.min(1, t / 0.0022);
      const tail = t > 0.52 ? Math.max(0, 1 - (t - 0.52) / 0.08) : 1;
      let sum = 0;
      for (let k = 0; k < partials.length; k += 1) {
        const p = partials[k];
        sum += Math.sin(2 * Math.PI * BELL_CHIME_BASE_HZ * p.ratio * t) * p.amp * Math.exp(-t * p.decay);
      }
      out[i] = sum * attack * tail;
    }
    normalizeSoft(out, 0.82);
  });
}

function bakeKickPunch(ac: AudioContext): AudioBuffer {
  // 竞速/娱乐节奏紧凑底鼓：快速扫频下潜 + 轻脆槌头起音
  return makeMono(ac, 0.18, (out, sr) => {
    const rng = mulberry32(131071);
    let phase = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const f = 46 + 104 * Math.exp(-t * 44);
      phase += (2 * Math.PI * f) / sr;
      const body = Math.sin(phase) * Math.exp(-t * 14.5) * 0.94;
      const click = (rng() * 2 - 1) * Math.exp(-t * 125) * 0.28;
      const attack = Math.min(1, t / 0.0015);
      const tail = t > 0.15 ? Math.max(0, 1 - (t - 0.15) / 0.03) : 1;
      out[i] = (body + click) * attack * tail;
    }
    normalizeSoft(out, 0.9);
  });
}

function bakeHihatTick(ac: AudioContext): AudioBuffer {
  // 轻灵铃鼓/沙锤高频切分节拍（决胜加速/狂飙/嘉年华律动推进）
  return makeMono(ac, 0.065, (out, sr) => {
    const rng = mulberry32(142857);
    let prev = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const n = rng() * 2 - 1;
      const hp = n - prev * 0.86;
      prev = n;
      const shimmer =
        (Math.sin(2 * Math.PI * 6650 * t) * 0.18 + Math.sin(2 * Math.PI * 9180 * t) * 0.12) *
        Math.exp(-t * 82);
      const env = Math.min(1, t / 0.0012) * Math.exp(-t * 64);
      out[i] = (hp * 0.72 + shimmer) * env;
    }
    normalizeSoft(out, 0.76);
  });
}

function bakeImpactSub(ac: AudioContext): AudioBuffer {
  // 次低频重击底拳：叠在拼枪破势、必杀开启与击破终结之下，赋予街机级厚重拳感而不糊高频
  return makeMono(ac, 0.28, (out, sr) => {
    let phase = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / sr;
      const f = 36 + 52 * Math.exp(-t * 24);
      phase += (2 * Math.PI * f) / sr;
      const sub = Math.sin(phase) * 0.9 + Math.sin(phase * 2) * 0.22;
      const env = Math.min(1, t / 0.003) * Math.exp(-t * 10.2);
      const tail = t > 0.23 ? Math.max(0, 1 - (t - 0.23) / 0.05) : 1;
      out[i] = sub * env * tail;
    }
    normalizeSoft(out, 0.92);
  });
}

function bakeNoiseShort(ac: AudioContext): AudioBuffer {
  return makeMono(ac, 0.25, (out) => {
    const rng = mulberry32(99103);
    for (let i = 0; i < out.length; i += 1) {
      out[i] = rng() * 2 - 1;
    }
  });
}

const cache = new WeakMap<AudioContext, SoundSampleBank>();

export function getSoundSamples(ac: AudioContext): SoundSampleBank {
  const hit = cache.get(ac);
  if (hit && hit.sampleRate === ac.sampleRate) {
    return hit;
  }
  const bank: SoundSampleBank = {
    sampleRate: ac.sampleRate,
    arenaReverbIr: bakeArenaReverbIr(ac),
    warDrumLow: bakeWarDrumLow(ac),
    warDrumRim: bakeWarDrumRim(ac),
    hoofTurf: [
      bakeHoofTurf(ac, 0),
      bakeHoofTurf(ac, 1),
      bakeHoofTurf(ac, 2),
      bakeHoofTurf(ac, 3),
    ],
    hoofSkid: bakeHoofSkid(ac),
    steelClash: bakeSteelClash(ac),
    chainRattle: bakeChainRattle(ac),
    crystalShatter: bakeCrystalShatter(ac),
    earthCrackle: bakeEarthCrackle(ac),
    windBlade: bakeWindBlade(ac),
    arcZap: bakeArcZap(ac),
    lavaRoar: bakeLavaRoar(ac),
    brassHornNote: bakeBrassHornNote(ac),
    lutePluck: bakeLutePluck(ac),
    celloBass: bakeCelloBass(ac),
    bellChime: bakeBellChime(ac),
    kickPunch: bakeKickPunch(ac),
    hihatTick: bakeHihatTick(ac),
    impactSub: bakeImpactSub(ac),
    noiseShort: bakeNoiseShort(ac),
  };
  cache.set(ac, bank);
  return bank;
}
