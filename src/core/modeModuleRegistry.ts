import type { BallBody } from './ballBody';
import type { IronRallyController } from './ironRallyShared';
import type { IronRoyaleController } from './ironRoyaleShared';
import type { MatchModeId, PveMatchModeId } from './matchMode';
import type { PveChapter1Controller } from './pveChapterTypes';
import type { RingTiltController } from './ringTiltShared';
import type { RoyalPinballController } from './royalPinballShared';

export type PveModeRuntimeModule = {
  timeLimitSec: number;
  createRoster: () => BallBody[];
  createController: () => PveChapter1Controller;
};

export type IronRoyaleRuntimeModule = {
  createController: (random?: () => number) => IronRoyaleController;
};

export type IronRallyRuntimeModule = {
  createController: () => IronRallyController;
};

export type RoyalPinballRuntimeModule = {
  createController: (random?: () => number) => RoyalPinballController;
};

export type RingTiltRuntimeModule = {
  createController: (random?: () => number) => RingTiltController;
};

const pveModules = new Map<PveMatchModeId, PveModeRuntimeModule>();
let ironRoyaleModule: IronRoyaleRuntimeModule | null = null;
let ironRallyModule: IronRallyRuntimeModule | null = null;
let royalPinballModule: RoyalPinballRuntimeModule | null = null;
let ringTiltModule: RingTiltRuntimeModule | null = null;
const pendingLoads = new Map<string, Promise<void>>();

export function registerPveModeModule(mode: PveMatchModeId, mod: PveModeRuntimeModule): void {
  pveModules.set(mode, mod);
}

export function getRegisteredPveModeModule(mode: PveMatchModeId): PveModeRuntimeModule | undefined {
  return pveModules.get(mode);
}

export function registerIronRoyaleModule(mod: IronRoyaleRuntimeModule): void {
  ironRoyaleModule = mod;
}

export function getRegisteredIronRoyaleModule(): IronRoyaleRuntimeModule | null {
  return ironRoyaleModule;
}

export function registerIronRallyModule(mod: IronRallyRuntimeModule): void {
  ironRallyModule = mod;
}

export function getRegisteredIronRallyModule(): IronRallyRuntimeModule | null {
  return ironRallyModule;
}

export function registerRoyalPinballModule(mod: RoyalPinballRuntimeModule): void {
  royalPinballModule = mod;
}

export function getRegisteredRoyalPinballModule(): RoyalPinballRuntimeModule | null {
  return royalPinballModule;
}

export function registerRingTiltModule(mod: RingTiltRuntimeModule): void {
  ringTiltModule = mod;
}

export function getRegisteredRingTiltModule(): RingTiltRuntimeModule | null {
  return ringTiltModule;
}

export function isModeModuleReady(mode: MatchModeId): boolean {
  if (mode === 'ironRoyale') {
    return ironRoyaleModule !== null;
  }
  if (mode === 'ironRally') {
    return ironRallyModule !== null;
  }
  if (mode === 'royalPinball') {
    return royalPinballModule !== null;
  }
  if (mode === 'ringTilt') {
    return ringTiltModule !== null;
  }
  if (mode === 'pveTutorial' || mode.startsWith('pveCh')) {
    return pveModules.has(mode as PveMatchModeId);
  }
  return true;
}

function loadOnce(key: string, loader: () => Promise<unknown>): Promise<void> {
  const existing = pendingLoads.get(key);
  if (existing) {
    return existing;
  }
  const job = loader()
    .then(() => undefined)
    .catch((err) => {
      pendingLoads.delete(key);
      throw err;
    });
  pendingLoads.set(key, job);
  return job;
}

/** 按需动态加载重型玩法模块（9 章 PvE / 新手引导 / 铁骑吃鸡 / 铁蹄狂飙），显著压低首屏 JS 体积。 */
export function ensureModeModuleLoaded(mode: MatchModeId): Promise<void> {
  if (isModeModuleReady(mode)) {
    return Promise.resolve();
  }
  switch (mode) {
    case 'pveCh1':
      return loadOnce(mode, () => import('./pveChapter1'));
    case 'pveCh2':
      return loadOnce(mode, () => import('./pveChapter2'));
    case 'pveCh3':
      return loadOnce(mode, () => import('./pveChapter3'));
    case 'pveCh4':
      return loadOnce(mode, () => import('./pveChapter4'));
    case 'pveCh5':
      return loadOnce(mode, () => import('./pveChapter5'));
    case 'pveCh6':
      return loadOnce(mode, () => import('./pveChapter6'));
    case 'pveCh7':
      return loadOnce(mode, () => import('./pveChapter7'));
    case 'pveCh8':
      return loadOnce(mode, () => import('./pveChapter8'));
    case 'pveCh9':
      return loadOnce(mode, () => import('./pveChapter9'));
    case 'pveCh10':
      return loadOnce(mode, () => import('./pveChapter10'));
    case 'pveTutorial':
      return loadOnce(mode, () => import('./pveTutorial'));
    case 'ironRoyale':
      return loadOnce(mode, () => import('./ironRoyale'));
    case 'ironRally':
      return loadOnce(mode, () => import('./ironRally'));
    case 'royalPinball':
      return loadOnce(mode, () => import('./royalPinball'));
    case 'ringTilt':
      return loadOnce(mode, () => import('./ringTilt'));
    default:
      return Promise.resolve();
  }
}
