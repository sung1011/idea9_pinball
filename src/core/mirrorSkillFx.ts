export type MirrorBurstFx =
  | {
      kind: 'refractOpen';
      ownerId: number;
      x: number;
      y: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'refractAbsorb';
      ownerId: number;
      x: number;
      y: number;
      mitigated: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'reflectBeam';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      spent: number;
      cap: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'shatterBurst';
      ownerId: number;
      x: number;
      y: number;
      radius: number;
      victims: Array<{ x: number; y: number }>;
      remain: number;
      life: number;
    }
  | {
      kind: 'wallConjure';
      ownerId: number;
      cx: number;
      cy: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'wallBounce';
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
      kind: 'ultPrism';
      ownerId: number;
      x: number;
      y: number;
      auraRadius: number;
      beams: Array<{ x: number; y: number }>;
      remain: number;
      life: number;
    };

const MAX_BURSTS = 120;
const WALL_BOUNCE_GAP = 0.08;
const REFRACT_ABSORB_GAP = 0.06;

const bursts: MirrorBurstFx[] = [];

export function spawnMirrorBurst(burst: MirrorBurstFx): void {
  if (burst.remain <= 0 || burst.life <= 0) {
    return;
  }
  if (bursts.length >= MAX_BURSTS) {
    bursts.shift();
  }
  bursts.push(burst);
}

export function spawnMirrorRefractAbsorb(
  ownerId: number,
  x: number,
  y: number,
  mitigated: number,
): void {
  if (mitigated <= 0) {
    return;
  }
  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    const item = bursts[i];
    if (
      item?.kind === 'refractAbsorb' &&
      item.ownerId === ownerId &&
      item.life - item.remain < REFRACT_ABSORB_GAP
    ) {
      return;
    }
  }
  spawnMirrorBurst({
    kind: 'refractAbsorb',
    ownerId,
    x,
    y,
    mitigated,
    remain: 0.34,
    life: 0.34,
  });
}

export function spawnMirrorWallBounce(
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
      item?.kind === 'wallBounce' &&
      item.ownerId === ownerId &&
      item.isAlly === isAlly &&
      item.life - item.remain < WALL_BOUNCE_GAP
    ) {
      return;
    }
  }
  spawnMirrorBurst({
    kind: 'wallBounce',
    ownerId,
    x,
    y,
    nx,
    ny,
    isAlly,
    remain: 0.38,
    life: 0.38,
  });
}

export function listMirrorBursts(): readonly MirrorBurstFx[] {
  return bursts;
}

export function tickMirrorSkillFx(dt: number): void {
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

export function resetMirrorSkillFx(): void {
  bursts.length = 0;
}
