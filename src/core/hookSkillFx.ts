import type { TeamId } from './ballBody';
import type { SkillSlot } from '../input/actionTypes';

export type HookActiveFx =
  | {
      kind: 'windup';
      ballId: number;
      team?: TeamId;
      slot: SkillSlot;
      remain: number;
      total: number;
      aimX: number;
      aimY: number;
      targetId: number;
    }
  | {
      kind: 'hookYank';
      ballId: number;
      team?: TeamId;
      targetId: number;
    }
  | {
      kind: 'dash';
      ballId: number;
      team?: TeamId;
      dirX: number;
      dirY: number;
      remain: number;
      total: number;
    }
  | {
      kind: 'brake';
      ballId: number;
      team?: TeamId;
      remain: number;
      total: number;
      elapsed: number;
    }
  | {
      kind: 'ultBack';
      ballId: number;
      team?: TeamId;
      step: number;
      remain: number;
      total: number;
      spearX: number;
      spearY: number;
    }
  | {
      kind: 'ultCharge';
      ballId: number;
      team?: TeamId;
      speed: number;
      speedCap: number;
      dirX: number;
      dirY: number;
    };

export type HookBurstFx =
  | {
      kind: 'hookMiss';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      range: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'hookLatch';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      farTech: boolean;
      remain: number;
      life: number;
    }
  | {
      kind: 'hookArrive';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'stabThrust';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      stepIndex: 0 | 1 | 2;
      hit: boolean;
      hitX: number;
      hitY: number;
      bleedTech: boolean;
      remain: number;
      life: number;
    }
  | {
      kind: 'shoveFurrow';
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
      kind: 'shoveSlam';
      ownerId: number;
      x: number;
      y: number;
      casterX: number;
      casterY: number;
      dirX: number;
      dirY: number;
      shieldTech: boolean;
      remain: number;
      life: number;
    }
  | {
      kind: 'brakeBrand';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'ultStomp';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      step: 1 | 2 | 3;
      remain: number;
      life: number;
    }
  | {
      kind: 'ultFurrow';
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
      kind: 'ultCleave';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      side: 1 | -1;
      remain: number;
      life: number;
    }
  | {
      kind: 'ultWallSlam';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    };

export type HookPullTag = {
  x: number;
  y: number;
  text: string;
  color: number;
  scaleMul?: number;
};

const MAX_BURSTS = 120;
const activeMap = new Map<number, HookActiveFx>();
const bursts: HookBurstFx[] = [];
const pullTags: HookPullTag[] = [];

export function pushHookPullTag(tag: HookPullTag): void {
  if (pullTags.length >= 24) {
    pullTags.shift();
  }
  pullTags.push(tag);
}

export function takeHookPullTags(): HookPullTag[] {
  if (pullTags.length === 0) {
    return [];
  }
  const out = pullTags.slice();
  pullTags.length = 0;
  return out;
}

export function setHookActiveFx(ballId: number, fx: HookActiveFx | null): void {
  if (!fx) {
    activeMap.delete(ballId);
    return;
  }
  activeMap.set(ballId, fx);
}

export function clearHookActiveFx(ballId: number): void {
  activeMap.delete(ballId);
}

export function getHookActiveFx(ballId: number): HookActiveFx | null {
  return activeMap.get(ballId) ?? null;
}

export function listHookActiveFx(): HookActiveFx[] {
  return [...activeMap.values()];
}

export function spawnHookBurst(burst: HookBurstFx): void {
  if (burst.remain <= 0 || burst.life <= 0) {
    return;
  }
  if (bursts.length >= MAX_BURSTS) {
    bursts.shift();
  }
  bursts.push(burst);
}

export function listHookBursts(): readonly HookBurstFx[] {
  return bursts;
}

export function tickHookSkillFx(dt: number): void {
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

export function resetHookSkillFx(): void {
  activeMap.clear();
  bursts.length = 0;
  pullTags.length = 0;
}
