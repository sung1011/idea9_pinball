import type { TeamId } from './ballBody';
import type { SkillSlot } from '../input/actionTypes';

export type ChainActiveFx =
  | {
      kind: 'windup';
      ballId: number;
      team?: TeamId;
      slot: SkillSlot;
      remain: number;
      total: number;
      aimX: number;
      aimY: number;
    }
  | {
      kind: 'allyFly';
      ballId: number;
      team?: TeamId;
      targetId: number;
    };

export type ChainBurstFx =
  | {
      kind: 'healChainCast';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      isAlly: boolean;
      remain: number;
      life: number;
    }
  | {
      kind: 'leechLatch';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'towPullAlly';
      ownerId: number;
      x0: number;
      y0: number;
      allyStartX: number;
      allyStartY: number;
      allyEndX: number;
      allyEndY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'towArrive';
      ownerId: number;
      x: number;
      y: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'towSlamEnemy';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'scrambleWave';
      ownerId: number;
      x: number;
      y: number;
      radius: number;
      victims: Array<{ x: number; y: number }>;
      remain: number;
      life: number;
    }
  | {
      kind: 'ultEqualize';
      ownerId: number;
      x: number;
      y: number;
      radius: number;
      participants: Array<{ x: number; y: number; isAlly: boolean }>;
      remain: number;
      life: number;
    };

const MAX_BURSTS = 120;
const activeMap = new Map<number, ChainActiveFx>();
const bursts: ChainBurstFx[] = [];

export function setChainActiveFx(ballId: number, fx: ChainActiveFx | null): void {
  if (!fx) {
    activeMap.delete(ballId);
    return;
  }
  activeMap.set(ballId, fx);
}

export function clearChainActiveFx(ballId: number): void {
  activeMap.delete(ballId);
}

export function getChainActiveFx(ballId: number): ChainActiveFx | null {
  return activeMap.get(ballId) ?? null;
}

export function listChainActiveFx(): ChainActiveFx[] {
  return [...activeMap.values()];
}

export function spawnChainBurst(burst: ChainBurstFx): void {
  if (burst.remain <= 0 || burst.life <= 0) {
    return;
  }
  if (bursts.length >= MAX_BURSTS) {
    bursts.shift();
  }
  bursts.push(burst);
}

export function listChainBursts(): readonly ChainBurstFx[] {
  return bursts;
}

export function tickChainSkillFx(dt: number): void {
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

export function resetChainSkillFx(): void {
  activeMap.clear();
  bursts.length = 0;
}
