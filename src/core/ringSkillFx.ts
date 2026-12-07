import type { TeamId } from './ballBody';
import type { SkillSlot } from '../input/actionTypes';

export type RingSlideFx = {
  ballId: number;
  team?: TeamId;
  remain: number;
  total: number;
};

export type RingWindupFx = {
  ballId: number;
  team?: TeamId;
  slot: SkillSlot;
  remain: number;
  total: number;
  markX: number;
  markY: number;
};

export type RingBurstFx =
  | {
      kind: 'fieldIgnite';
      ownerId: number;
      x: number;
      y: number;
      radius: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'repulseWave';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      halfRad: number;
      range: number;
      targets: Array<{ x: number; y: number }>;
      remain: number;
      life: number;
    }
  | {
      kind: 'slideStart';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'wallRailSpark';
      ownerId: number;
      x: number;
      y: number;
      nx: number;
      ny: number;
      tx: number;
      ty: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'slidePop';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'trapCast';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      radius: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'trapRimSlam';
      ownerId: number;
      victimId: number;
      zoneX: number;
      zoneY: number;
      rimX: number;
      rimY: number;
      nx: number;
      ny: number;
      radius: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'ultDeploy';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      radius: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'ultSupernova';
      ownerId: number;
      x: number;
      y: number;
      radius: number;
      n: number;
      victims: Array<{ x: number; y: number }>;
      remain: number;
      life: number;
    };

const MAX_BURSTS = 120;
const RAIL_SPARK_LIFE = 0.26;
const RAIL_SPARK_MIN_GAP = 0.045;
const RIM_SLAM_LIFE = 0.3;
const RIM_SLAM_MIN_GAP = 0.075;

const slideMap = new Map<number, RingSlideFx>();
const windupMap = new Map<number, RingWindupFx>();
const bursts: RingBurstFx[] = [];

export function setRingSlideFx(ballId: number, fx: RingSlideFx | null): void {
  if (!fx) {
    slideMap.delete(ballId);
    return;
  }
  slideMap.set(ballId, fx);
}

export function clearRingSlideFx(ballId: number): void {
  slideMap.delete(ballId);
}

export function getRingSlideFx(ballId: number): RingSlideFx | null {
  return slideMap.get(ballId) ?? null;
}

export function listRingSlideFx(): RingSlideFx[] {
  return [...slideMap.values()];
}

export function setRingWindupFx(ballId: number, fx: RingWindupFx | null): void {
  if (!fx) {
    windupMap.delete(ballId);
    return;
  }
  windupMap.set(ballId, fx);
}

export function clearRingWindupFx(ballId: number): void {
  windupMap.delete(ballId);
}

export function getRingWindupFx(ballId: number): RingWindupFx | null {
  return windupMap.get(ballId) ?? null;
}

export function listRingWindupFx(): RingWindupFx[] {
  return [...windupMap.values()];
}

export function spawnRingBurst(burst: RingBurstFx): void {
  if (burst.remain <= 0 || burst.life <= 0) {
    return;
  }
  if (bursts.length >= MAX_BURSTS) {
    bursts.shift();
  }
  bursts.push(burst);
}

/** 壁行擦墙/矮柱导轨火花（按球体限频，避免 60fps 贴墙堆叠过密）。 */
export function spawnWallRailSpark(
  ownerId: number,
  x: number,
  y: number,
  nx: number,
  ny: number,
  tx: number,
  ty: number,
): void {
  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    const item = bursts[i];
    if (
      item?.kind === 'wallRailSpark' &&
      item.ownerId === ownerId &&
      item.life - item.remain < RAIL_SPARK_MIN_GAP
    ) {
      return;
    }
  }
  spawnRingBurst({
    kind: 'wallRailSpark',
    ownerId,
    x,
    y,
    nx,
    ny,
    tx,
    ty,
    remain: RAIL_SPARK_LIFE,
    life: RAIL_SPARK_LIFE,
  });
}

/** 囚环边缘紫电结界撞击闪光（按受困目标限频，连续顶边时呈脉冲闪烁）。 */
export function spawnTrapRimSlam(
  ownerId: number,
  victimId: number,
  zoneX: number,
  zoneY: number,
  rimX: number,
  rimY: number,
  nx: number,
  ny: number,
  radius: number,
): void {
  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    const item = bursts[i];
    if (
      item?.kind === 'trapRimSlam' &&
      item.victimId === victimId &&
      item.life - item.remain < RIM_SLAM_MIN_GAP
    ) {
      return;
    }
  }
  spawnRingBurst({
    kind: 'trapRimSlam',
    ownerId,
    victimId,
    zoneX,
    zoneY,
    rimX,
    rimY,
    nx,
    ny,
    radius,
    remain: RIM_SLAM_LIFE,
    life: RIM_SLAM_LIFE,
  });
}

export function listRingBursts(): readonly RingBurstFx[] {
  return bursts;
}

export function tickRingSkillFx(dt: number): void {
  const step = Math.max(0, dt);
  if (step <= 0 || bursts.length === 0) {
    return;
  }
  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    const item = bursts[i];
    if (!item) {
      continue;
    }
    item.remain -= step;
    if (item.remain <= 1e-7) {
      bursts.splice(i, 1);
    }
  }
}

export function resetRingSkillFx(): void {
  slideMap.clear();
  windupMap.clear();
  bursts.length = 0;
}
