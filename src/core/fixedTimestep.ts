export const FIXED_SIM_HZ = 60;
export const FIXED_SIM_DT = 1 / FIXED_SIM_HZ;
export const MAX_FIXED_SUBSTEPS = 4;
export const MAX_ACCUM_FRAME_DT = 0.05;

export type FixedTimestepConfig = {
  stepDt?: number;
  maxSubsteps?: number;
  maxFrameDt?: number;
};

export type FixedTimestepAdvance = {
  /** 本帧实际执行的固定步长子步数（0..maxSubsteps） */
  steps: number;
  /** 本帧推进的仿真总时长（steps * stepDt） */
  steppedDt: number;
  /** 剩余未消费累加器比例 [0, 1)，可供视觉插值使用 */
  alpha: number;
};

export type FixedTimestepClock = {
  readonly stepDt: number;
  advance: (frameDt: number, onStep: (dt: number) => void) => FixedTimestepAdvance;
  reset: () => void;
  getAccumulator: () => number;
};

/**
 * 固定步长（默认 60 Hz）物理与战斗仿真累加器：
 * - 消除 30Hz/60Hz/120Hz/144Hz 屏幕刷新率差异带来的物理速度、弹墙与冷却飘移；
 * - 顿帧（frameDt === 0）时不丢弃余量、不推进子步；
 * - 切后台回归时通过 maxFrameDt 与 maxSubsteps 防止追帧雪崩（spiral of death）。
 */
export function createFixedTimestep(config: FixedTimestepConfig = {}): FixedTimestepClock {
  const stepDt = Math.max(1 / 240, config.stepDt ?? FIXED_SIM_DT);
  const maxSubsteps = Math.max(1, Math.floor(config.maxSubsteps ?? MAX_FIXED_SUBSTEPS));
  const maxFrameDt = Math.max(stepDt, config.maxFrameDt ?? MAX_ACCUM_FRAME_DT);
  let accumulator = 0;

  return {
    stepDt,
    advance(frameDt, onStep) {
      if (!Number.isFinite(frameDt) || frameDt <= 0) {
        return {
          steps: 0,
          steppedDt: 0,
          alpha: Math.min(1, accumulator / stepDt),
        };
      }
      const clamped = Math.min(frameDt, maxFrameDt);
      accumulator += clamped;
      let steps = 0;
      while (accumulator + 1e-9 >= stepDt && steps < maxSubsteps) {
        accumulator = Math.max(0, accumulator - stepDt);
        onStep(stepDt);
        steps += 1;
      }
      if (steps === maxSubsteps && accumulator > stepDt) {
        accumulator = stepDt * 0.5;
      }
      return {
        steps,
        steppedDt: steps * stepDt,
        alpha: Math.min(1, accumulator / stepDt),
      };
    },
    reset() {
      accumulator = 0;
    },
    getAccumulator: () => accumulator,
  };
}
