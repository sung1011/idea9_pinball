export type RngFn = () => number;

/**
 * 将数字或字符串归一化为非零 32 位无符号种子（FNV-1a 混合）。
 */
export function hashSeed(input: number | string): number {
  if (typeof input === 'number') {
    const n = Number.isFinite(input) ? Math.floor(input) >>> 0 : 0x9e3779b9;
    let h = (n ^ 0x9e3779b9) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) || 0x6d2b79f5;
  }
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 0x6d2b79f5;
}

/**
 * 从基础种子派生隔离的子系统种子（用于每场对局独立派生 AI、刷怪、宝箱、词条随机器）。
 */
export function deriveSubSeed(baseSeed: number, salt: number | string): number {
  const s1 = hashSeed(baseSeed);
  const s2 = hashSeed(salt);
  return hashSeed((s1 ^ Math.imul(s2, 0x9e3779b1)) >>> 0);
}

/**
 * 高质量 32 位确定性伪随机数生成器（Mulberry32），返回 [0, 1) 均匀分布浮点数。
 * 相同种子在任何平台/浏览器/Node 环境下产出完全一致的随机序列。
 */
export function createSeededRng(seed: number | string): RngFn {
  let state = hashSeed(seed);
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const nativeRandom: RngFn = () => Math.random();
let activeDefaultRng: RngFn = nativeRandom;

/**
 * 核心层统一随机入口（替代零散裸调 Math.random）：
 * 默认使用系统随机源；调用 setDefaultRngSeed(seed) 后整套核心引擎可一键切入可复现确定性模式。
 */
export function nextRandom(): number {
  return activeDefaultRng();
}

/**
 * 设置或重置全局默认随机源（传 null 恢复非确定性系统随机）。
 */
export function setDefaultRngSeed(seed: number | string | null): void {
  activeDefaultRng = seed === null ? nativeRandom : createSeededRng(seed);
}

/**
 * 按优先级解析随机源：显式 random > seed 派生 PRNG > 全局默认 nextRandom。
 */
export function resolveRng(opts?: { random?: RngFn; seed?: number | string }): RngFn {
  if (opts?.random) {
    return opts.random;
  }
  if (opts?.seed !== undefined) {
    return createSeededRng(opts.seed);
  }
  return nextRandom;
}
