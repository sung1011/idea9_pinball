import { Container } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import {
  isBombTagMode,
  isIronRallyMode,
  isIronRoyaleMode,
  isPveMode,
  isRingTiltMode,
  isRoyalPinballMode,
  isRoyalPoloMode,
  type MatchModeId,
} from '../core/matchMode';
import type { MatchSnapshot } from '../core/matchSession';
import type { BombTagView } from './bombTagView';
import type { PinballTableView } from './pinballTableView';
import type { PoloView } from './poloView';
import type { PveStageView } from './pveStageView';
import type { RallyTrackView } from './rallyTrackView';
import type { RingTiltView } from './ringTiltView';
import type { RoyaleLootView } from './royaleLootView';
import type { RoyaleDraftHud } from '../ui/royaleDraftHud';

export type ModeViewSlotKey =
  | 'polo'
  | 'bombTag'
  | 'pinball'
  | 'ringTilt'
  | 'pve'
  | 'rally'
  | 'royale';

export type ModeViewLayerSlots = Readonly<
  Record<ModeViewSlotKey, { under: Container; over: Container }>
>;

export type ModeViewRegistryOpts = {
  hudHost: HTMLElement;
  onChooseRoyaleDraft: (idx: 0 | 1 | 2) => void;
};

export type ModeViewRegistry = {
  readonly slots: ModeViewLayerSlots;
  ensureLoaded: (mode: MatchModeId) => Promise<void>;
  syncMode: (mode: MatchModeId) => void;
  hideAll: () => void;
  showForBattle: (mode: MatchModeId) => void;
  clearAll: () => void;
  syncFrame: (snap: MatchSnapshot, balls: readonly BallBody[], dt: number) => void;
};

/**
 * 统一管理各特殊玩法的 Pixi 图层槽位与按需动态加载（ModeModule 视图注册表）：
 * - 全部 7 套专属玩法视图（马球/热山芋/弹珠台/挑金环/战役/铁蹄狂飙/铁骑吃鸡）均按需 import()；
 * - 主循环仅通过 hideAll / showForBattle / syncFrame 统一调度，不再在 main.ts 中逐一硬编码切换 visible。
 */
export function createModeViewRegistry(opts: ModeViewRegistryOpts): ModeViewRegistry {
  const slots: ModeViewLayerSlots = {
    polo: { under: new Container(), over: new Container() },
    bombTag: { under: new Container(), over: new Container() },
    pinball: { under: new Container(), over: new Container() },
    ringTilt: { under: new Container(), over: new Container() },
    pve: { under: new Container(), over: new Container() },
    rally: { under: new Container(), over: new Container() },
    royale: { under: new Container(), over: new Container() },
  };

  let poloView: PoloView | null = null;
  let bombTagView: BombTagView | null = null;
  let pveStageView: PveStageView | null = null;
  let rallyTrackView: RallyTrackView | null = null;
  let royaleLootView: RoyaleLootView | null = null;
  let pinballTableView: PinballTableView | null = null;
  let ringTiltView: RingTiltView | null = null;
  let royaleDraftHud: RoyaleDraftHud | null = null;

  const loading = new Map<ModeViewSlotKey, Promise<void>>();

  const loadSlot = (key: ModeViewSlotKey, loader: () => Promise<void>): Promise<void> => {
    const existing = loading.get(key);
    if (existing) {
      return existing;
    }
    const p = loader().catch((err) => {
      loading.delete(key);
      throw err;
    });
    loading.set(key, p);
    return p;
  };

  const ensurePolo = (): Promise<void> =>
    poloView
      ? Promise.resolve()
      : loadSlot('polo', async () => {
          const { createPoloView } = await import('./poloView');
          if (!poloView) {
            poloView = createPoloView();
            slots.polo.under.addChild(poloView.under);
            slots.polo.over.addChild(poloView.over);
          }
        });

  const ensureBombTag = (): Promise<void> =>
    bombTagView
      ? Promise.resolve()
      : loadSlot('bombTag', async () => {
          const { createBombTagView } = await import('./bombTagView');
          if (!bombTagView) {
            bombTagView = createBombTagView();
            slots.bombTag.under.addChild(bombTagView.under);
            slots.bombTag.over.addChild(bombTagView.over);
          }
        });

  const ensurePve = (): Promise<void> =>
    pveStageView
      ? Promise.resolve()
      : loadSlot('pve', async () => {
          const { createPveStageView } = await import('./pveStageView');
          if (!pveStageView) {
            pveStageView = createPveStageView();
            slots.pve.under.addChild(pveStageView.under);
            slots.pve.over.addChild(pveStageView.over);
          }
        });

  const ensureRally = (): Promise<void> =>
    rallyTrackView
      ? Promise.resolve()
      : loadSlot('rally', async () => {
          const { createRallyTrackView } = await import('./rallyTrackView');
          if (!rallyTrackView) {
            rallyTrackView = createRallyTrackView();
            slots.rally.under.addChild(rallyTrackView.under);
            slots.rally.over.addChild(rallyTrackView.over);
          }
        });

  const ensureRoyale = (): Promise<void> =>
    royaleLootView && royaleDraftHud
      ? Promise.resolve()
      : loadSlot('royale', async () => {
          const [{ createRoyaleLootView }, { createRoyaleDraftHud }] = await Promise.all([
            import('./royaleLootView'),
            import('../ui/royaleDraftHud'),
          ]);
          if (!royaleLootView) {
            royaleLootView = createRoyaleLootView();
            slots.royale.under.addChild(royaleLootView.under);
            slots.royale.over.addChild(royaleLootView.over);
          }
          if (!royaleDraftHud) {
            royaleDraftHud = createRoyaleDraftHud(opts.hudHost, opts.onChooseRoyaleDraft);
          }
        });

  const ensurePinball = (): Promise<void> =>
    pinballTableView
      ? Promise.resolve()
      : loadSlot('pinball', async () => {
          const { createPinballTableView } = await import('./pinballTableView');
          if (!pinballTableView) {
            pinballTableView = createPinballTableView();
            slots.pinball.under.addChild(pinballTableView.under);
            slots.pinball.over.addChild(pinballTableView.over);
          }
        });

  const ensureRingTilt = (): Promise<void> =>
    ringTiltView
      ? Promise.resolve()
      : loadSlot('ringTilt', async () => {
          const { createRingTiltView } = await import('./ringTiltView');
          if (!ringTiltView) {
            ringTiltView = createRingTiltView();
            slots.ringTilt.under.addChild(ringTiltView.under);
            slots.ringTilt.over.addChild(ringTiltView.over);
          }
        });

  const activeSlotKeyFor = (mode: MatchModeId): ModeViewSlotKey | null => {
    if (isRoyalPoloMode(mode)) return 'polo';
    if (isBombTagMode(mode)) return 'bombTag';
    if (isPveMode(mode)) return 'pve';
    if (isIronRoyaleMode(mode)) return 'royale';
    if (isIronRallyMode(mode)) return 'rally';
    if (isRoyalPinballMode(mode)) return 'pinball';
    if (isRingTiltMode(mode)) return 'ringTilt';
    return null;
  };

  const allKeys = Object.keys(slots) as ModeViewSlotKey[];

  return {
    slots,
    async ensureLoaded(mode) {
      const key = activeSlotKeyFor(mode);
      if (!key) {
        return;
      }
      if (key === 'polo') await ensurePolo();
      else if (key === 'bombTag') await ensureBombTag();
      else if (key === 'pve') await ensurePve();
      else if (key === 'royale') await ensureRoyale();
      else if (key === 'rally') await ensureRally();
      else if (key === 'pinball') await ensurePinball();
      else if (key === 'ringTilt') await ensureRingTilt();
    },
    syncMode(mode) {
      poloView?.syncMode(mode);
    },
    hideAll() {
      for (const k of allKeys) {
        slots[k].under.visible = false;
        slots[k].over.visible = false;
      }
      royaleDraftHud?.sync(null, false);
    },
    showForBattle(mode) {
      const active = activeSlotKeyFor(mode);
      for (const k of allKeys) {
        const vis = k === active;
        slots[k].under.visible = vis;
        slots[k].over.visible = vis;
      }
    },
    clearAll() {
      poloView?.clear();
      bombTagView?.clear();
      pinballTableView?.clear();
      ringTiltView?.clear();
      pveStageView?.clear();
    },
    syncFrame(snap, balls, dt) {
      royaleDraftHud?.sync(snap.ironRoyale, snap.phase !== 'result');
      const active = activeSlotKeyFor(snap.mode);
      if (active === 'polo') {
        poloView?.syncMode(snap.mode);
        poloView?.sync(snap.poloBall ?? null, snap.poloBurst ?? null, dt);
      } else if (active === 'bombTag') {
        bombTagView?.sync(snap.bombTag ?? null, balls, dt);
      } else if (active === 'pinball') {
        pinballTableView?.sync(snap.royalPinball ?? null, balls, dt);
      } else if (active === 'ringTilt') {
        ringTiltView?.sync(snap.ringTilt ?? null, balls, dt);
      } else if (active === 'pve') {
        pveStageView?.sync(snap.pve ?? null, balls, dt);
      } else if (active === 'royale') {
        royaleLootView?.sync(snap.ironRoyale, balls, dt);
      } else if (active === 'rally') {
        rallyTrackView?.sync(snap.ironRally, balls, dt);
      }
    },
  };
}
