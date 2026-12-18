import { type Texture } from 'pixi.js';
import { HERO_IDS, type HeroId } from '../heroes/heroIds';
import { loadTextureWithRetry, runWithConcurrency } from './assetRetry';
import { HOOK_RIDER, hookRiderArtUrl } from './hookRiderArt';
import { DEFAULT_GAIT_TUNING, type HeroGaitTuning } from './hookRiderRun';
import { HOOK_RIDER_RUN_JOINTS, type HookRiderRunArt } from './hookRiderRunArt';

export type HeroMountKind =
  | 'warhorse'
  | 'astralStag'
  | 'royalGryphon'
  | 'armoredBoar'
  | 'nightPanther'
  | 'highlandRam'
  | 'crystalUnicorn'
  | 'ironRhino'
  | 'stormRaptor'
  | 'celestialLynx';

export type HeroBuildClass =
  | 'balanced'
  | 'slender'
  | 'winged'
  | 'heavyTank'
  | 'sleekAgile'
  | 'ruggedFront'
  | 'facetedNoble'
  | 'colossusHorn'
  | 'plumedSwift'
  | 'prismAgile';

export type HeroRiderJoints = {
  tail: { x: number; y: number };
  fl: { x: number; y: number };
  fr: { x: number; y: number };
  hl: { x: number; y: number };
  hr: { x: number; y: number };
};

export type HeroRiderSpec = {
  hero: HeroId;
  filePrefix: string;
  mountKind: HeroMountKind;
  riderGender: 'male' | 'female';
  buildClass: HeroBuildClass;
  offhandKind:
    | 'roundShield'
    | 'floatingCompass'
    | 'emeraldHexShield'
    | 'spikedTowerShield'
    | 'reverseDagger'
    | 'coiledRope'
    | 'crystalMirrorShield'
    | 'siegeBuckler'
    | 'windChakram'
    | 'starAstrolabe';
  bodyTexW: number;
  bodyTexH: number;
  bodyWorldW: number;
  bodyWorldH: number;
  bodyAnchorX: number;
  bodyAnchorY: number;
  hasSeparateRedBody: boolean;
  rightHandWorld: { x: number; y: number };
  joints: HeroRiderJoints;
  gait: HeroGaitTuning;
};

const BESPOKE_TEX_W = 160;
const BESPOKE_TEX_H = 256;
/** 与 HOOK_RIDER 保持严格同一像素密度（256 / 3.815764 ≈ 67.0901 px/格） */
const BESPOKE_WORLD_H = HOOK_RIDER.bodyWorldH;
const BESPOKE_WORLD_W = (BESPOKE_TEX_W / BESPOKE_TEX_H) * BESPOKE_WORLD_H;
const BESPOKE_ANCHOR_X = 0.5;
const BESPOKE_ANCHOR_Y = 124 / BESPOKE_TEX_H;

/** 旧版 89×256 回退规格（仅用于 bespokeHeroArts 未加载前的早期单测 stub 回退） */
export const LEGACY_HOOK_SPEC: HeroRiderSpec = {
  hero: 'hook',
  filePrefix: 'hook',
  mountKind: 'warhorse',
  riderGender: 'male',
  buildClass: 'balanced',
  offhandKind: 'roundShield',
  bodyTexW: HOOK_RIDER.bodyTexW,
  bodyTexH: HOOK_RIDER.bodyTexH,
  bodyWorldW: HOOK_RIDER.bodyWorldW,
  bodyWorldH: HOOK_RIDER.bodyWorldH,
  bodyAnchorX: HOOK_RIDER.bodyAnchorX,
  bodyAnchorY: HOOK_RIDER.bodyAnchorY,
  hasSeparateRedBody: true,
  rightHandWorld: { x: 0.37, y: -0.14 },
  joints: HOOK_RIDER_RUN_JOINTS,
  gait: DEFAULT_GAIT_TUNING,
};

export const HERO_RIDER_SPECS: Record<HeroId, HeroRiderSpec> = {
  hook: {
    hero: 'hook',
    filePrefix: 'hookV2',
    mountKind: 'warhorse',
    riderGender: 'male',
    buildClass: 'balanced',
    offhandKind: 'roundShield',
    bodyTexW: BESPOKE_TEX_W,
    bodyTexH: BESPOKE_TEX_H,
    bodyWorldW: BESPOKE_WORLD_W,
    bodyWorldH: BESPOKE_WORLD_H,
    bodyAnchorX: BESPOKE_ANCHOR_X,
    bodyAnchorY: BESPOKE_ANCHOR_Y,
    hasSeparateRedBody: true,
    rightHandWorld: { x: 0.49, y: -0.211 },
    joints: {
      tail: { x: 80, y: 200 },
      fl: { x: 65, y: 90 },
      fr: { x: 95, y: 90 },
      hl: { x: 64, y: 176 },
      hr: { x: 96, y: 176 },
    },
    gait: {
      freqMul: 1.04,
      extendMul: 1.06,
      outwardMul: 1.0,
      legRotMul: 1.02,
      bodyBobMul: 1.0,
      riderBobMul: 0.94,
      riderRotMul: 0.92,
      tailRotMul: 1.12,
    },
  },
  ring: {
    hero: 'ring',
    filePrefix: 'ring',
    mountKind: 'astralStag',
    riderGender: 'female',
    buildClass: 'slender',
    offhandKind: 'floatingCompass',
    bodyTexW: BESPOKE_TEX_W,
    bodyTexH: BESPOKE_TEX_H,
    bodyWorldW: BESPOKE_WORLD_W,
    bodyWorldH: BESPOKE_WORLD_H,
    bodyAnchorX: BESPOKE_ANCHOR_X,
    bodyAnchorY: BESPOKE_ANCHOR_Y,
    hasSeparateRedBody: false,
    rightHandWorld: { x: 0.384, y: -0.327 },
    joints: {
      tail: { x: 80, y: 198 },
      fl: { x: 68, y: 92 },
      fr: { x: 92, y: 92 },
      hl: { x: 65, y: 174 },
      hr: { x: 95, y: 174 },
    },
    gait: {
      freqMul: 0.96,
      extendMul: 1.14,
      outwardMul: 0.92,
      legRotMul: 1.1,
      bodyBobMul: 1.15,
      riderBobMul: 0.92,
      riderRotMul: 0.85,
      tailRotMul: 1.12,
    },
  },
  chain: {
    hero: 'chain',
    filePrefix: 'chain',
    mountKind: 'royalGryphon',
    riderGender: 'female',
    buildClass: 'winged',
    offhandKind: 'emeraldHexShield',
    bodyTexW: BESPOKE_TEX_W,
    bodyTexH: BESPOKE_TEX_H,
    bodyWorldW: BESPOKE_WORLD_W,
    bodyWorldH: BESPOKE_WORLD_H,
    bodyAnchorX: BESPOKE_ANCHOR_X,
    bodyAnchorY: BESPOKE_ANCHOR_Y,
    hasSeparateRedBody: false,
    rightHandWorld: { x: 0.41, y: -0.253 },
    joints: {
      tail: { x: 80, y: 188 },
      fl: { x: 66, y: 86 },
      fr: { x: 94, y: 86 },
      hl: { x: 64, y: 172 },
      hr: { x: 96, y: 172 },
    },
    gait: {
      freqMul: 0.94,
      extendMul: 1.12,
      outwardMul: 1.08,
      legRotMul: 1.06,
      bodyBobMul: 1.08,
      riderBobMul: 0.9,
      riderRotMul: 0.88,
      tailRotMul: 1.18,
    },
  },
  nail: {
    hero: 'nail',
    filePrefix: 'nail',
    mountKind: 'armoredBoar',
    riderGender: 'male',
    buildClass: 'heavyTank',
    offhandKind: 'spikedTowerShield',
    bodyTexW: BESPOKE_TEX_W,
    bodyTexH: BESPOKE_TEX_H,
    bodyWorldW: BESPOKE_WORLD_W,
    bodyWorldH: BESPOKE_WORLD_H,
    bodyAnchorX: BESPOKE_ANCHOR_X,
    bodyAnchorY: BESPOKE_ANCHOR_Y,
    hasSeparateRedBody: true,
    rightHandWorld: { x: 0.483, y: -0.25 },
    joints: {
      tail: { x: 80, y: 204 },
      fl: { x: 60, y: 88 },
      fr: { x: 100, y: 88 },
      hl: { x: 58, y: 178 },
      hr: { x: 102, y: 178 },
    },
    gait: {
      freqMul: 1.24,
      extendMul: 0.84,
      outwardMul: 1.15,
      legRotMul: 0.88,
      bodyBobMul: 0.78,
      riderBobMul: 0.76,
      riderRotMul: 0.72,
      tailRotMul: 1.25,
    },
  },
  arc: {
    hero: 'arc',
    filePrefix: 'arc',
    mountKind: 'nightPanther',
    riderGender: 'female',
    buildClass: 'sleekAgile',
    offhandKind: 'reverseDagger',
    bodyTexW: BESPOKE_TEX_W,
    bodyTexH: BESPOKE_TEX_H,
    bodyWorldW: BESPOKE_WORLD_W,
    bodyWorldH: BESPOKE_WORLD_H,
    bodyAnchorX: BESPOKE_ANCHOR_X,
    bodyAnchorY: BESPOKE_ANCHOR_Y,
    hasSeparateRedBody: false,
    rightHandWorld: { x: 0.362, y: -0.671 },
    joints: {
      tail: { x: 79, y: 180 },
      fl: { x: 67, y: 86 },
      fr: { x: 93, y: 86 },
      hl: { x: 66, y: 168 },
      hr: { x: 94, y: 168 },
    },
    gait: {
      freqMul: 1.12,
      extendMul: 1.28,
      outwardMul: 0.96,
      legRotMul: 1.18,
      bodyBobMul: 0.86,
      riderBobMul: 0.82,
      riderRotMul: 1.15,
      tailRotMul: 1.38,
    },
  },
  well: {
    hero: 'well',
    filePrefix: 'well',
    mountKind: 'highlandRam',
    riderGender: 'male',
    buildClass: 'ruggedFront',
    offhandKind: 'coiledRope',
    bodyTexW: BESPOKE_TEX_W,
    bodyTexH: BESPOKE_TEX_H,
    bodyWorldW: BESPOKE_WORLD_W,
    bodyWorldH: BESPOKE_WORLD_H,
    bodyAnchorX: BESPOKE_ANCHOR_X,
    bodyAnchorY: BESPOKE_ANCHOR_Y,
    hasSeparateRedBody: true,
    rightHandWorld: { x: 0.39, y: -0.258 },
    joints: {
      tail: { x: 80, y: 196 },
      fl: { x: 64, y: 92 },
      fr: { x: 96, y: 92 },
      hl: { x: 63, y: 174 },
      hr: { x: 97, y: 174 },
    },
    gait: {
      freqMul: 1.16,
      extendMul: 0.92,
      outwardMul: 1.08,
      legRotMul: 0.96,
      bodyBobMul: 0.94,
      riderBobMul: 0.95,
      riderRotMul: 0.9,
      tailRotMul: 1.05,
    },
  },
  mirror: {
    hero: 'mirror',
    filePrefix: 'mirror',
    mountKind: 'crystalUnicorn',
    riderGender: 'female',
    buildClass: 'facetedNoble',
    offhandKind: 'crystalMirrorShield',
    bodyTexW: BESPOKE_TEX_W,
    bodyTexH: BESPOKE_TEX_H,
    bodyWorldW: BESPOKE_WORLD_W,
    bodyWorldH: BESPOKE_WORLD_H,
    bodyAnchorX: BESPOKE_ANCHOR_X,
    bodyAnchorY: BESPOKE_ANCHOR_Y,
    hasSeparateRedBody: false,
    rightHandWorld: { x: 0.383, y: -0.238 },
    joints: {
      tail: { x: 80, y: 178 },
      fl: { x: 67, y: 92 },
      fr: { x: 93, y: 92 },
      hl: { x: 66, y: 168 },
      hr: { x: 94, y: 168 },
    },
    gait: {
      freqMul: 1.02,
      extendMul: 1.06,
      outwardMul: 0.94,
      legRotMul: 1.02,
      bodyBobMul: 0.9,
      riderBobMul: 0.84,
      riderRotMul: 0.78,
      tailRotMul: 1.22,
    },
  },
  quake: {
    hero: 'quake',
    filePrefix: 'quake',
    mountKind: 'ironRhino',
    riderGender: 'male',
    buildClass: 'colossusHorn',
    offhandKind: 'siegeBuckler',
    bodyTexW: BESPOKE_TEX_W,
    bodyTexH: BESPOKE_TEX_H,
    bodyWorldW: BESPOKE_WORLD_W,
    bodyWorldH: BESPOKE_WORLD_H,
    bodyAnchorX: BESPOKE_ANCHOR_X,
    bodyAnchorY: BESPOKE_ANCHOR_Y,
    hasSeparateRedBody: true,
    rightHandWorld: { x: 0.402, y: -0.238 },
    joints: {
      tail: { x: 80, y: 194 },
      fl: { x: 62, y: 88 },
      fr: { x: 98, y: 88 },
      hl: { x: 61, y: 174 },
      hr: { x: 99, y: 174 },
    },
    gait: {
      freqMul: 0.96,
      extendMul: 0.95,
      outwardMul: 1.14,
      legRotMul: 0.94,
      bodyBobMul: 1.16,
      riderBobMul: 1.08,
      riderRotMul: 0.88,
      tailRotMul: 0.92,
    },
  },
  gale: {
    hero: 'gale',
    filePrefix: 'gale',
    mountKind: 'stormRaptor',
    riderGender: 'female',
    buildClass: 'plumedSwift',
    offhandKind: 'windChakram',
    bodyTexW: BESPOKE_TEX_W,
    bodyTexH: BESPOKE_TEX_H,
    bodyWorldW: BESPOKE_WORLD_W,
    bodyWorldH: BESPOKE_WORLD_H,
    bodyAnchorX: BESPOKE_ANCHOR_X,
    bodyAnchorY: BESPOKE_ANCHOR_Y,
    hasSeparateRedBody: true,
    rightHandWorld: { x: 0.373, y: -0.283 },
    joints: {
      tail: { x: 80, y: 182 },
      fl: { x: 66, y: 86 },
      fr: { x: 94, y: 86 },
      hl: { x: 65, y: 170 },
      hr: { x: 95, y: 170 },
    },
    gait: {
      freqMul: 1.15,
      extendMul: 1.24,
      outwardMul: 0.92,
      legRotMul: 1.16,
      bodyBobMul: 0.82,
      riderBobMul: 0.8,
      riderRotMul: 1.12,
      tailRotMul: 1.44,
    },
  },
  prism: {
    hero: 'prism',
    filePrefix: 'prism',
    mountKind: 'celestialLynx',
    riderGender: 'male',
    buildClass: 'prismAgile',
    offhandKind: 'starAstrolabe',
    bodyTexW: BESPOKE_TEX_W,
    bodyTexH: BESPOKE_TEX_H,
    bodyWorldW: BESPOKE_WORLD_W,
    bodyWorldH: BESPOKE_WORLD_H,
    bodyAnchorX: BESPOKE_ANCHOR_X,
    bodyAnchorY: BESPOKE_ANCHOR_Y,
    hasSeparateRedBody: true,
    rightHandWorld: { x: 0.44, y: -0.22 },
    joints: {
      tail: { x: 80, y: 186 },
      fl: { x: 64, y: 88 },
      fr: { x: 96, y: 88 },
      hl: { x: 63, y: 174 },
      hr: { x: 97, y: 174 },
    },
    gait: {
      freqMul: 1.14,
      extendMul: 1.22,
      outwardMul: 0.94,
      legRotMul: 1.14,
      bodyBobMul: 0.84,
      riderBobMul: 0.82,
      riderRotMul: 1.04,
      tailRotMul: 1.36,
    },
  },
};

export type HeroRiderPack = {
  spec: HeroRiderSpec;
  staticBody: Texture;
  staticBodyRed: Texture;
  spear: Texture;
  run: HookRiderRunArt | null;
};

export type HeroRiderArtMap = Partial<Record<HeroId, HeroRiderPack>>;

let bespokeHeroArts: HeroRiderArtMap | null = null;

export function getHeroRiderArts(): HeroRiderArtMap | null {
  return bespokeHeroArts;
}

export function setHeroRiderArts(arts: HeroRiderArtMap | null): void {
  bespokeHeroArts = arts;
}

export function heroRiderSpecJointLocal(spec: HeroRiderSpec, tx: number, ty: number): { x: number; y: number } {
  return {
    x: (tx / spec.bodyTexW - spec.bodyAnchorX) * spec.bodyWorldW,
    y: (ty / spec.bodyTexH - spec.bodyAnchorY) * spec.bodyWorldH,
  };
}

export function heroRiderJointLocal(hero: HeroId, tx: number, ty: number): { x: number; y: number } {
  const spec = HERO_RIDER_SPECS[hero] ?? HERO_RIDER_SPECS.hook;
  return heroRiderSpecJointLocal(spec, tx, ty);
}

/**
 * 获取指定英雄的俯视形象贴图包（全九英雄均采用统一手绘描边 160×256 七层规范）。
 * 当 bespokeHeroArts 尚未加载（如早期单测注入 stub 或按需懒加载尚未就绪）时返回 null，由 ballView 自动回退。
 */
export function getHeroRiderPack(hero: HeroId): HeroRiderPack | null {
  if (!bespokeHeroArts) {
    return null;
  }
  return bespokeHeroArts[hero] ?? null;
}

/**
 * 返回任意一个已加载完成的专属骑装包（优先钩刺），用于按需加载期间尚未拉完贴图的英雄临时回退显示。
 */
export function getFallbackHeroRiderPack(): HeroRiderPack | null {
  if (!bespokeHeroArts) {
    return null;
  }
  if (bespokeHeroArts.hook) {
    return bespokeHeroArts.hook;
  }
  for (const hero of HERO_IDS) {
    const pack = bespokeHeroArts[hero];
    if (pack) {
      return pack;
    }
  }
  return null;
}

let clearSpearTex: Texture | null = null;
let clearSpearInflight: Promise<Texture> | null = null;
const inflightPacks = new Map<HeroId, Promise<HeroRiderPack | null>>();
let prewarmActive = false;

async function ensureClearSpearTexture(): Promise<Texture> {
  if (clearSpearTex) {
    return clearSpearTex;
  }
  if (!clearSpearInflight) {
    clearSpearInflight = loadTextureWithRetry(hookRiderArtUrl('hero-spear-clear.webp'))
      .then((tex) => {
        clearSpearTex = tex;
        return tex;
      })
      .finally(() => {
        clearSpearInflight = null;
      });
  }
  return clearSpearInflight;
}

async function loadSingleBespokePack(hero: HeroId, clearSpear: Texture): Promise<HeroRiderPack> {
  const spec = HERO_RIDER_SPECS[hero];
  const pfx = spec.filePrefix;
  const staticUrl = hookRiderArtUrl(`${pfx}-body.webp`);
  const staticRedUrl = hookRiderArtUrl(`${pfx}-body-red.webp`);
  const runBodyUrl = hookRiderArtUrl(`${pfx}RunBody.webp`);
  const runBodyRedUrl = spec.hasSeparateRedBody ? hookRiderArtUrl(`${pfx}RunBodyRed.webp`) : runBodyUrl;
  const runRiderUrl = hookRiderArtUrl(`${pfx}RunRider.webp`);
  const runRiderRedUrl = hookRiderArtUrl(`${pfx}RunRiderRed.webp`);
  const runTailUrl = hookRiderArtUrl(`${pfx}RunTail.webp`);
  const runFlUrl = hookRiderArtUrl(`${pfx}RunLegFl.webp`);
  const runFrUrl = hookRiderArtUrl(`${pfx}RunLegFr.webp`);
  const runHlUrl = hookRiderArtUrl(`${pfx}RunLegHl.webp`);
  const runHrUrl = hookRiderArtUrl(`${pfx}RunLegHr.webp`);

  const jobs: Array<string | null> = [
    staticUrl,
    staticRedUrl,
    runBodyUrl,
    spec.hasSeparateRedBody ? runBodyRedUrl : null,
    runRiderUrl,
    runRiderRedUrl,
    runTailUrl,
    runFlUrl,
    runFrUrl,
    runHlUrl,
    runHrUrl,
  ];

  const loaded = await runWithConcurrency(jobs, 4, async (url) =>
    url ? loadTextureWithRetry(url) : Promise.resolve<Texture | null>(null),
  );

  const [staticBody, staticBodyRed, body, optBodyRed, rider, riderRed, tail, fl, fr, hl, hr] = loaded;
  if (!staticBody || !staticBodyRed || !body || !rider || !riderRed || !tail || !fl || !fr || !hl || !hr) {
    throw new Error(`empty hero rider texture for ${hero}`);
  }
  const bodyRed = spec.hasSeparateRedBody ? (optBodyRed ?? body) : body;
  return {
    spec,
    staticBody,
    staticBodyRed,
    spear: clearSpear,
    run: { body, bodyRed, rider, riderRed, tail, fl, fr, hl, hr },
  };
}

export type HeroArtProgressCb = (done: number, total: number, hero: HeroId) => void;

/**
 * 按需加载单个英雄的专属骑装贴图包（并发去重 + 超时自动重试），成功后自动写入全局映射并即时在场上生效。
 */
export async function loadHeroRiderPack(hero: HeroId): Promise<HeroRiderPack | null> {
  const existing = bespokeHeroArts?.[hero];
  if (existing) {
    return existing;
  }
  const pending = inflightPacks.get(hero);
  if (pending) {
    return pending;
  }
  const task = (async (): Promise<HeroRiderPack | null> => {
    try {
      const clearSpear = await ensureClearSpearTexture();
      const pack = await loadSingleBespokePack(hero, clearSpear);
      if (!bespokeHeroArts) {
        bespokeHeroArts = {};
      }
      bespokeHeroArts[hero] = pack;
      return pack;
    } catch (err) {
      console.warn(`骑士 ${hero} 专属分层骑装加载失败，暂回退默认骑装`, err);
      return null;
    } finally {
      inflightPacks.delete(hero);
    }
  })();
  inflightPacks.set(hero, task);
  return task;
}

/**
 * 按需确保指定英雄列表的专属骑装均已拉取（去重、限流 2 英雄并发），适合开局/匹配过渡期间优先补齐阵容贴图。
 */
export async function ensureHeroRiderPacks(
  heroes: readonly HeroId[],
  onProgress?: HeroArtProgressCb,
): Promise<HeroRiderArtMap | null> {
  const unique = [...new Set(heroes)];
  const total = unique.length;
  if (total === 0) {
    return bespokeHeroArts;
  }
  let done = 0;
  await runWithConcurrency(unique, 2, async (hero) => {
    await loadHeroRiderPack(hero);
    done += 1;
    onProgress?.(done, total, hero);
  });
  return bespokeHeroArts;
}

/**
 * 进大厅后低优先级后台静默预热其余英雄骑装（串行拉取、每英雄间隔 150ms），不与当前交互争抢弱网带宽。
 */
export function prewarmRemainingHeroRiderArts(priorityOrder: readonly HeroId[] = HERO_IDS): void {
  if (prewarmActive) {
    return;
  }
  prewarmActive = true;
  const order = [...new Set([...priorityOrder, ...HERO_IDS])];
  void (async () => {
    try {
      for (const hero of order) {
        if (bespokeHeroArts?.[hero]) {
          continue;
        }
        await loadHeroRiderPack(hero);
        await new Promise<void>((resolve) => {
          window.setTimeout(resolve, 150);
        });
      }
    } finally {
      prewarmActive = false;
    }
  })();
}

export async function loadHeroRiderArts(onProgress?: HeroArtProgressCb): Promise<HeroRiderArtMap | null> {
  await ensureHeroRiderPacks(HERO_IDS, onProgress);
  return bespokeHeroArts;
}
