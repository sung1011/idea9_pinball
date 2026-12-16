import { Container, type Application } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { resetMatchFieldFx } from '../core/matchFieldReset';
import { createSkillDemoRunner } from '../core/skillDemoScripts';
import type { CombatTechSnapshot } from '../core/techIds';
import type { HeroId } from '../heroes/heroIds';
import type { SkillSlot } from '../input/actionTypes';
import type { createAimPreview } from './aimPreview';
import type { createArenaView } from './arenaView';
import { createBallView, type BallView } from './ballView';
import { loadHeroRiderPack } from './heroRiderArt';
import type { createCombatFeel } from './combatFeel';
import type { createCombatFloatView } from './combatFloatView';
import type { createCombatHitFxView } from './combatHitFx';
import type { createFieldOverlay } from './fieldOverlay';
import type { createHoofDustView } from './hoofDust';
import { applyWorldTransform, type WorldTransform } from './worldTransform';

type SkillFxPair = {
  under: Container;
  over: Container;
  sync: (balls: readonly BallBody[], dt: number) => void;
  clear?: () => void;
};

export type LobbySkillDemoBridge = {
  mount: (
    canvas: HTMLCanvasElement,
    hero: HeroId,
    slot: SkillSlot,
    techOverride?: CombatTechSnapshot,
  ) => void;
  replay: (techOverride?: CombatTechSnapshot) => void;
  unmount: () => void;
  isActive: () => boolean;
  getProgress: () => { elapsed: number; duration: number; caption: string };
};

export type SkillDemoSandboxDeps = {
  app: Application;
  world: Container;
  ballsLayer: Container;
  arena: ReturnType<typeof createArenaView>;
  fields: ReturnType<typeof createFieldOverlay>;
  aimPreview: ReturnType<typeof createAimPreview>;
  hoofDust: ReturnType<typeof createHoofDustView>;
  combatHitFx: ReturnType<typeof createCombatHitFxView>;
  combatFloats: ReturnType<typeof createCombatFloatView>;
  combatFeel: ReturnType<typeof createCombatFeel>;
  skillFxViews: readonly SkillFxPair[];
  getTechs: () => CombatTechSnapshot;
  restoreWorldRules: () => void;
};

export type SkillDemoSandbox = LobbySkillDemoBridge & {
  /** 在大厅帧（appScene !== 'battle'）调用：若名册技能演示激活，执行微缩沙盒步进并投射到名册 2D 画布，随后彻底还原大厅静态绿茵背景。 */
  tickAndRenderInLobby: (rawDt: number, lobbyTransform: WorldTransform) => void;
  /** 进入正式战斗前调用，确保演示沙盒完全休眠且图层可见性恢复。 */
  ensureBattleClean: () => void;
  /** 启动期真机/无头浏览器像素投射自检：验证主 WebGL -> 2D 演示画布真实绘出非空战场画面且零状态残留。 */
  verifyLiveBlit: (host: HTMLElement, lobbyTransform: WorldTransform) => void;
};

export function createSkillDemoSandbox(deps: SkillDemoSandboxDeps): SkillDemoSandbox {
  const runner = createSkillDemoRunner();
  const demoBallsLayer = new Container();
  demoBallsLayer.visible = false;
  const ballsIdx = deps.world.getChildIndex(deps.ballsLayer);
  deps.world.addChildAt(demoBallsLayer, ballsIdx + 1);

  const casterBall = runner.getCasterBall();
  const dummy1Ball = runner.getDummy1Ball();
  const dummy2Ball = runner.getDummy2Ball();

  const handleList: Array<{ ball: BallBody; view: BallView; isSelf: boolean }> = [
    { ball: casterBall, view: createBallView(casterBall, { selfMark: true }), isSelf: true },
    { ball: dummy1Ball, view: createBallView(dummy1Ball, { selfMark: false }), isSelf: false },
    { ball: dummy2Ball, view: createBallView(dummy2Ball, { selfMark: false }), isSelf: false },
  ];
  for (const h of handleList) {
    demoBallsLayer.addChild(h.view.root);
  }

  let targetCanvas: HTMLCanvasElement | null = null;
  let targetCtx: CanvasRenderingContext2D | null = null;
  let active = false;
  let dirtyClean = false;
  let lastTechSig = '';
  let lastTechOverride: CombatTechSnapshot | undefined;

  const techSigOf = (t: CombatTechSnapshot): string =>
    JSON.stringify([
      t.pull,
      t.stab,
      t.shove,
      t.brake,
      t.ringGlow,
      t.nailArmor,
      t.chainShield,
      t.arcStep,
      t.wellBlast,
      t.mirrorReflect,
      t.quakeLeap,
      t.galeBlade,
      t.slots ?? null,
    ]);

  const setFxContainersVisible = (vis: boolean): void => {
    deps.hoofDust.root.visible = vis;
    deps.fields.root.visible = vis;
    deps.aimPreview.root.visible = vis;
    deps.combatHitFx.root.visible = vis;
    deps.combatFloats.root.visible = vis;
    for (const fx of deps.skillFxViews) {
      fx.under.visible = vis;
      fx.over.visible = vis;
    }
  };

  const clearTransientFx = (): void => {
    resetMatchFieldFx();
    deps.combatHitFx.clear();
    deps.combatFloats.clear();
    deps.combatFeel.clear();
    deps.hoofDust.clear();
    deps.arena.clearInteract();
    for (const fx of deps.skillFxViews) {
      fx.clear?.();
      fx.sync([], 0);
    }
    deps.fields.sync([], {});
    deps.aimPreview.sync(casterBall, 0, runner.getLastSample(), null, null);
  };

  const mount = (
    canvas: HTMLCanvasElement,
    hero: HeroId,
    slot: SkillSlot,
    techOverride?: CombatTechSnapshot,
  ): void => {
    void loadHeroRiderPack(hero);
    const activeTechs = techOverride ?? deps.getTechs();
    const sig = techSigOf(activeTechs);
    const sameDemo =
      active && runner.getHero() === hero && runner.getSlot() === slot && lastTechSig === sig;
    targetCanvas = canvas;
    targetCtx = canvas.getContext('2d');
    active = Boolean(targetCtx);
    dirtyClean = true;
    lastTechOverride = techOverride;
    if (!sameDemo) {
      lastTechSig = sig;
      clearTransientFx();
      runner.configure(hero, slot, activeTechs);
    }
  };

  const replay = (techOverride?: CombatTechSnapshot): void => {
    if (!active) {
      return;
    }
    const activeTechs = techOverride ?? lastTechOverride ?? deps.getTechs();
    lastTechOverride = techOverride ?? lastTechOverride;
    lastTechSig = techSigOf(activeTechs);
    clearTransientFx();
    runner.configure(runner.getHero(), runner.getSlot(), activeTechs);
  };

  const unmount = (): void => {
    if (!active && !dirtyClean) {
      return;
    }
    active = false;
    targetCanvas = null;
    targetCtx = null;
    demoBallsLayer.visible = false;
    clearTransientFx();
    setFxContainersVisible(false);
    deps.restoreWorldRules();
    dirtyClean = false;
  };

  const ensureBattleClean = (): void => {
    if (active || dirtyClean) {
      active = false;
      targetCanvas = null;
      targetCtx = null;
      clearTransientFx();
      dirtyClean = false;
    }
    demoBallsLayer.visible = false;
    setFxContainersVisible(true);
  };

  const tickAndRenderInLobby = (rawDt: number, lobbyTransform: WorldTransform): void => {
    if (!active || !targetCanvas || !targetCtx || !targetCanvas.isConnected) {
      if (active && targetCanvas && !targetCanvas.isConnected) {
        unmount();
      } else {
        demoBallsLayer.visible = false;
        setFxContainersVisible(false);
      }
      return;
    }

    const dt = Math.max(0, Math.min(rawDt, 0.05));
    const prevElapsed = runner.getProgress().elapsed;
    const ev = runner.step(dt);
    if (runner.getProgress().elapsed < prevElapsed) {
      // 刚完成一轮循环自动重开：清空残留飘字与受击粒子，令下一轮起手干净利落
      deps.combatHitFx.clear();
      deps.combatFloats.clear();
      deps.combatFeel.clear();
      deps.hoofDust.clear();
    }

    const activeBalls = runner.getBalls();
    deps.combatHitFx.spawnFromHits(ev.hits, activeBalls);
    deps.combatHitFx.spawnKnockouts(ev.knockouts);
    deps.combatFeel.onCombatFrame(ev.hits, ev.knockouts, activeBalls);
    deps.combatFeel.trackSpearReady(activeBalls);
    for (const tag of ev.statusTags) {
      deps.combatFloats.spawnTag(tag.x, tag.y, tag.text, tag.color);
    }
    if (ev.floats.length > 0) {
      deps.combatFloats.spawn(ev.floats);
    }
    deps.hoofDust.sync(activeBalls, dt);
    deps.combatHitFx.tick(dt);
    deps.combatFloats.tick(dt);

    const control = runner.getControl();
    deps.arena.syncHold('none', false);
    deps.arena.syncStalls([]);
    deps.arena.syncMode('eightKill');
    deps.arena.syncInteract(activeBalls, dt, null);
    deps.fields.sync(activeBalls, {});
    for (const fx of deps.skillFxViews) {
      fx.sync(activeBalls, dt);
    }
    deps.aimPreview.sync(
      casterBall,
      control.getAimingSlot(),
      runner.getLastSample(),
      control.getWindup(),
      control.getAimHint(),
    );

    for (const h of handleList) {
      h.view.root.visible = h.ball.inPlay && activeBalls.includes(h.ball);
      if (h.view.root.visible) {
        h.view.sync(h.ball, {
          charging: false,
          selfMark: h.isSelf,
          runDt: dt,
          hurtFlash: deps.combatFeel.hurtFlashOf(h.ball.id),
          spearReady: deps.combatFeel.spearReadyOf(h.ball.id),
        });
      }
    }

    // 计算演示视窗 CSS 尺寸（不能超过主画布屏幕尺寸）
    const rect = targetCanvas.getBoundingClientRect();
    const screenW = Math.max(64, deps.app.screen.width);
    const screenH = Math.max(64, deps.app.screen.height);
    const cssW = Math.max(120, Math.min(screenW, Math.round(rect.width || 300)));
    const cssH = Math.max(76, Math.min(screenH, Math.round(rect.height || 184)));
    const res = deps.app.renderer.resolution || 1;
    const bufW = Math.max(1, Math.min(deps.app.canvas.width, Math.round(cssW * res)));
    const bufH = Math.max(1, Math.min(deps.app.canvas.height, Math.round(cssH * res)));

    if (targetCanvas.width !== bufW || targetCanvas.height !== bufH) {
      targetCanvas.width = bufW;
      targetCanvas.height = bufH;
    }

    const cam = runner.getCameraBox();
    const scale = Math.max(cssW / cam.spanW, cssH / cam.spanH);
    const demoTransform: WorldTransform = {
      scale,
      offsetX: cssW * 0.5 - cam.cx * scale,
      offsetY: cssH * 0.5 - cam.cy * scale,
    };

    demoBallsLayer.visible = true;
    setFxContainersVisible(true);
    applyWorldTransform(deps.world, demoTransform);

    // 同步渲染微缩靶场到主 WebGL 后缓冲并 1:1 拷贝至名册演示 Canvas
    deps.app.render();
    targetCtx.clearRect(0, 0, bufW, bufH);
    targetCtx.drawImage(deps.app.canvas, 0, 0, bufW, bufH, 0, 0, bufW, bufH);

    // 立即隐藏靶场精灵并恢复大厅标准静态绿茵视角（随后 Pixi 帧尾 render 重绘主背景，零闪烁零外露）
    demoBallsLayer.visible = false;
    setFxContainersVisible(false);
    applyWorldTransform(deps.world, lobbyTransform);
  };

  const verifyLiveBlit = (host: HTMLElement, lobbyTransform: WorldTransform): void => {
    const probe = document.createElement('canvas');
    probe.style.position = 'fixed';
    probe.style.left = '-9999px';
    probe.style.top = '0';
    probe.style.width = '240px';
    probe.style.height = '150px';
    host.appendChild(probe);
    try {
      mount(probe, 'hook', 5);
      tickAndRenderInLobby(0.05, lobbyTransform);
      tickAndRenderInLobby(0.05, lobbyTransform);
      const ctx = probe.getContext('2d');
      if (!ctx || probe.width < 100 || probe.height < 60) {
        throw new Error('verifySkillDemoBlit: 演示画布尺寸初始化异常');
      }
      const img = ctx.getImageData(0, 0, Math.min(64, probe.width), Math.min(48, probe.height)).data;
      let nonTransparent = 0;
      const colorBuckets = new Set<number>();
      for (let i = 0; i < img.length; i += 16) {
        const r = img[i] ?? 0;
        const g = img[i + 1] ?? 0;
        const b = img[i + 2] ?? 0;
        const a = img[i + 3] ?? 0;
        if (a > 200) {
          nonTransparent += 1;
          colorBuckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
        }
      }
      if (nonTransparent === 0 || colorBuckets.size < 2) {
        throw new Error('verifySkillDemoBlit: 主 WebGL 舞台投射到名册 2D 画布为空白画面');
      }
    } finally {
      unmount();
      probe.remove();
    }
  };

  return {
    mount,
    replay,
    unmount,
    isActive: () => active,
    getProgress: () => runner.getProgress(),
    tickAndRenderInLobby,
    ensureBattleClean,
    verifyLiveBlit,
  };
}
