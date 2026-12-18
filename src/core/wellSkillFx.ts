import type { TeamId } from './ballBody';
import type { SkillSlot } from '../input/actionTypes';

export type WellActiveFx = {
  kind: 'windup';
  ballId: number;
  team?: TeamId;
  slot: SkillSlot;
  remain: number;
  total: number;
  markX: number;
  markY: number;
  targetId: number;
};

export type WellBurstFx =
  | {
      kind: 'blastPulse';
      ownerId: number;
      x: number;
      y: number;
      stakeX: number | null;
      stakeY: number | null;
      radius: number;
      pulseIndex: number;
      victims: Array<{ x: number; y: number }>;
      remain: number;
      life: number;
    }
  | {
      kind: 'swapLasso';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'stakeSlam';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'stakeBounce';
      ownerId: number;
      x: number;
      y: number;
      nx: number;
      ny: number;
      isAlly: boolean;
      remain: number;
      life: number;
    }
  | {
      kind: 'reelSnap';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      halfWidth: number;
      victims: Array<{ x: number; y: number }>;
      remain: number;
      life: number;
    }
  | {
      kind: 'ultNet';
      ownerId: number;
      x: number;
      y: number;
      radius: number;
      closing: boolean;
      strands?: Array<{ x0: number; y0: number; x1: number; y1: number }>;
      remain: number;
      life: number;
    };

const MAX_BURSTS = 120;
const STAKE_BOUNCE_GAP = 0.08;

const activeMap = new Map<number, WellActiveFx>();
const bursts: WellBurstFx[] = [];

export function setWellActiveFx(ballId: number, fx: WellActiveFx | null): void {
  if (!fx) {
    activeMap.delete(ballId);
    return;
  }
  activeMap.set(ballId, fx);
}

export function clearWellActiveFx(ballId: number): void {
  activeMap.delete(ballId);
}

export function getWellActiveFx(ballId: number): WellActiveFx | null {
  return activeMap.get(ballId) ?? null;
}

export function listWellActiveFx(): WellActiveFx[] {
  return [...activeMap.values()];
}

export function spawnWellBurst(burst: WellBurstFx): void {
  if (burst.remain <= 0 || burst.life <= 0) {
    return;
  }
  if (bursts.length >= MAX_BURSTS) {
    bursts.shift();
  }
  bursts.push(burst);
}

export function spawnStakeBounce(
  ownerId: number,
  x: number,
  y: number,
  nx: number,
  ny: number,
  isAlly: boolean,
): void {
  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    const item = bursts[i];
    if (
      item?.kind === 'stakeBounce' &&
      item.ownerId === ownerId &&
      item.life - item.remain < STAKE_BOUNCE_GAP
    ) {
      return;
    }
  }
  spawnWellBurst({
    kind: 'stakeBounce',
    ownerId,
    x,
    y,
    nx,
    ny,
    isAlly,
    remain: 0.32,
    life: 0.32,
  });
}

export function listWellBursts(): readonly WellBurstFx[] {
  return bursts;
}

export function tickWellSkillFx(dt: number): void {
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

export function resetWellSkillFx(): void {
  activeMap.clear();
  bursts.length = 0;
}
