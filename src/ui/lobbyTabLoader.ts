import type { buildBountyModalOverlay } from './lobbyBountyModal';
import type { renderAstrolabeTab } from './lobbyAstrolabeTab';
import type { renderCampaignTabView } from './lobbyCampaignTab';
import type { renderForgeTab } from './lobbyForgeTab';
import type { renderKnightsTabView } from './lobbyKnightsTab';
import type { renderRoadTabView } from './lobbyRoadTab';
import type { renderStableTab } from './lobbyStableTab';

export type LobbyLazyModuleKey =
  | 'knights'
  | 'campaign'
  | 'road'
  | 'forge'
  | 'stable'
  | 'astrolabe'
  | 'bounty';

export type LobbyTabModuleCache = {
  knights: typeof renderKnightsTabView | null;
  campaign: typeof renderCampaignTabView | null;
  road: typeof renderRoadTabView | null;
  forge: typeof renderForgeTab | null;
  stable: typeof renderStableTab | null;
  astrolabe: typeof renderAstrolabeTab | null;
  bounty: typeof buildBountyModalOverlay | null;
};

const cache: LobbyTabModuleCache = {
  knights: null,
  campaign: null,
  road: null,
  forge: null,
  stable: null,
  astrolabe: null,
  bounty: null,
};

const inflight = new Map<LobbyLazyModuleKey, Promise<void>>();

/**
 * 供启动自检套件（?verify=1）同步预注册全部大厅二级页签渲染器，确保同步断言零等待；
 * 生产首屏不调用本函数，全部 7 个二级页签均通过动态 import() 按需分包加载。
 */
export function registerLobbyTabsSync(mods: Partial<LobbyTabModuleCache>): void {
  if (mods.knights) cache.knights = mods.knights;
  if (mods.campaign) cache.campaign = mods.campaign;
  if (mods.road) cache.road = mods.road;
  if (mods.forge) cache.forge = mods.forge;
  if (mods.stable) cache.stable = mods.stable;
  if (mods.astrolabe) cache.astrolabe = mods.astrolabe;
  if (mods.bounty) cache.bounty = mods.bounty;
}

export function getCachedLobbyTabs(): Readonly<LobbyTabModuleCache> {
  return cache;
}

export function ensureLobbyTabLoaded(
  key: LobbyLazyModuleKey,
  onReady?: () => void,
): Promise<void> {
  if (cache[key]) {
    return Promise.resolve();
  }
  let p = inflight.get(key);
  if (!p) {
    p = (async () => {
      if (key === 'knights') {
        const mod = await import('./lobbyKnightsTab');
        cache.knights = mod.renderKnightsTabView;
      } else if (key === 'campaign') {
        const mod = await import('./lobbyCampaignTab');
        cache.campaign = mod.renderCampaignTabView;
      } else if (key === 'road') {
        const mod = await import('./lobbyRoadTab');
        cache.road = mod.renderRoadTabView;
      } else if (key === 'forge') {
        const mod = await import('./lobbyForgeTab');
        cache.forge = mod.renderForgeTab;
      } else if (key === 'stable') {
        const mod = await import('./lobbyStableTab');
        cache.stable = mod.renderStableTab;
      } else if (key === 'astrolabe') {
        const mod = await import('./lobbyAstrolabeTab');
        cache.astrolabe = mod.renderAstrolabeTab;
      } else if (key === 'bounty') {
        const mod = await import('./lobbyBountyModal');
        cache.bounty = mod.buildBountyModalOverlay;
      }
    })()
      .catch((err) => {
        inflight.delete(key);
        throw err;
      })
      .finally(() => {
        inflight.delete(key);
      });
    inflight.set(key, p);
  }
  if (onReady) {
    void p.then(() => onReady());
  }
  return p;
}
