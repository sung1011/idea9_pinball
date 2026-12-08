import type { TeamId } from './ballBody';
import type { SkillSlot } from '../input/actionTypes';

export type NailActiveFx =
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
      kind: 'ramDash';
      ballId: number;
      team?: TeamId;
      dirX: number;
      dirY: number;
      remain: number;
      total: number;
    };

export type NailBurstFx =
  | {
      kind: 'armorForge';
      ownerId: number;
      x: number;
      y: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'armorMend';
      ownerId: number;
      x: number;
      y: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'thornArm';
      ownerId: number;
      x: number;
      y: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'thornCounter';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      heavy: boolean;
      remain: number;
      life: number;
    }
  | {
      kind: 'ramFurrow';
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
      kind: 'ramImpact';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'ultQuake';
      ownerId: number;
      x: number;
      y: number;
      radius: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'pinLaunch';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      hit: boolean;
      remain: number;
      life: number;
    }
  | {
      kind: 'pinShatter';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    };

const MAX_BURSTS = 120;
const activeMap = new Map<number, NailActiveFx>();
const bursts: NailBurstFx[] = [];

export function setNailActiveFx(ballId: number, fx: NailActiveFx | null): void {
  if (!fx) {
    activeMap.delete(ballId);
    return;
  }
  activeMap.set(ballId, fx);
}

export function clearNailActiveFx(ballId: number): void {
  activeMap.delete(ballId);
}

export function getNailActiveFx(ballId: number): NailActiveFx | null {
  return activeMap.get(ballId) ?? null;
}

export function listNailActiveFx(): NailActiveFx[] {
  return [...activeMap.values()];
}

export function spawnNailBurst(burst: NailBurstFx): void {
  if (burst.remain <= 0 || burst.life <= 0) {
    return;
  }
  if (bursts.length >= MAX_BURSTS) {
    bursts.shift();
  }
  bursts.push(burst);
}

export function listNailBursts(): readonly NailBurstFx[] {
  return bursts;
}

export function tickNailSkillFx(dt: number): void {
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

export function resetNailSkillFx(): void {
  activeMap.clear();
  bursts.length = 0;
}
