import { Application, Container } from 'pixi.js';
import { LARGE_MAP_WIDTH, setLargeArenaEnabled } from './core/arenaBounds';
import { MAP_WIDTH } from './core/constants';
import { pickArenaBrawlRookieEnemyHero } from './core/arenaBrawl';
import { pvpBotTuning, resolvePvpDifficultyTier } from './core/pvpDifficulty';
import { applyHeroArchetype, consumeAimBreak, skillsBlocked, type BallBody } from './core/ballBody';
import { convoyBlocksSkillRelease } from './core/hookBrakeConvoy';
import { takeShieldAbsorbs } from './core/hpLoss';
import {
  isArenaBrawlMode,
  isBombTagMode,
  isControlPointMode,
  isEightKill,
  isIronRallyMode,
  isIronRoyaleMode,
  isKofDuelMode,
  isLargeMapMode,
  isMatchModeId,
  isPveMode,
  isRingTiltMode,
  isRoyalPinballMode,
  isRoyalPoloMode,
  isTutorialMode,
  type MatchModeId,
} from './core/matchMode';
import {
  CAMPAIGN_CHAPTERS,
  campaignChapterById,
  type CampaignChapterId,
  type PveActId,
} from './core/pveTypes';
import { loadLastModeId, saveLastModeId } from './core/lastModeId';
import { createMatchSession, createRosterForMode, pickMatchRosterKits } from './core/matchSession';
import {
  setArenaPillarsEnabled,
  setEightKillPostsEnabled,
  setIronRallyTrackEnabled,
  setPinballTableWallEnabled,
  setRoyalPoloPostsEnabled,
} from './core/wallBounce';
import { stepPhysics } from './core/physicsStep';
import { createSimpleBot } from './core/simpleBot';
import { floatsFromHits, floatsFromShield, takeHealFloats } from './core/combatFloat';
import { createCombatStats } from './core/combatStats';
import { resetMatchFieldFx } from './core/matchFieldReset';
import { createHoofDustView } from './render/hoofDust';
import { createCombatAudio } from './audio/combatAudio';
import { creditUltCombat } from './core/ultEnergy';
import { HERO_IDS, heroZh, pickRandomHero, type HeroId } from './heroes/heroIds';
import {
  crownChestIconUrl,
  heroAvatarUrl,
  heroStandeeUrl,
  tournamentCrestUrl,
} from './heroes/heroAvatars';
import { clearLastHeroId, loadLastHeroId, saveLastHeroId } from './heroes/lastHeroId';
import { takeHookPullTags } from './core/hookSkillFx';
import { takeHookShieldGrants } from './core/hookShield';
import {
  ALL_TECH_IDS,
  buildAllBranchTechs,
  EMPTY_COMBAT_TECHS,
  type CombatTechSnapshot,
  type HookTechId,
  type TechBranch,
} from './core/techIds';
import { createMetaStore } from './core/metaSave';
import {
  compileGearModifiers,
  generateBotGearLoadout,
  type OwnedGearItem,
} from './core/knightGear';
import {
  attachGearModsToBall,
  processGearCombatFrame,
  triggerGearOnUltCast,
} from './core/gearCombat';
import {
  compileMountModifiers,
  generateBotMountForArena,
  type OwnedMount,
} from './core/mountStable';
import {
  attachMountModsToBall,
  clearMountCombatField,
  createMountCombatField,
  processMountCombatFrame,
} from './core/mountCombat';
import type { LobbyModeChoice } from './core/rankSystem';
import { createLobbyView } from './ui/lobbyView';
import { createMatchmakingOverlay, type MatchPlan } from './ui/matchmakingOverlay';
import type { ResultTechInfo } from './ui/resultPanel';
import { createFieldOverlay } from './render/fieldOverlay';
import { bindDebugVelocity } from './debug/debugVelocity';
import { applyOpeningCharge } from './core/openingCharge';
import { createActionBus, isAimUiTarget } from './input/actionBus';
import { bindPcInput } from './input/pcInput';
import type { SkillSlot } from './input/actionTypes';
import { applyMobileAimAssist } from './input/mobileAimAssist';
import { createPlayerControl } from './input/playerControl';
import { createTouchPad } from './input/touchPad';
import { createAimPreview } from './render/aimPreview';
import { createArenaView } from './render/arenaView';
import { createBallView, type BallView } from './render/ballView';
import { createBattleCamera } from './render/battleCamera';
import {
  computeVisibleWorldTrapezoid,
  createBattle25DCompositor,
  createBattle25DController,
  projectFlatToScreen,
  projectLogicalToScreen,
  unprojectScreenToLogical,
} from './render/battle25d';
import { createBattleScarsView } from './render/battleScars';
import { createDioramaBackdrop } from './render/dioramaBackdrop';
import { createDioramaExtrusion } from './render/dioramaExtrusion';
import { createBombTagView } from './render/bombTagView';
import { createDepth25dView } from './render/depth25dView';
import { createPoloView } from './render/poloView';
import type { PveStageView } from './render/pveStageView';
import type { RoyaleLootView } from './render/royaleLootView';
import type { RallyTrackView } from './render/rallyTrackView';
import type { PinballTableView } from './render/pinballTableView';
import type { RingTiltView } from './render/ringTiltView';
import { ROYALE_DRAFT_TIME_SCALE } from './core/ironRoyaleShared';
import { ensureModeModuleLoaded, isModeModuleReady } from './core/modeModuleRegistry';
import type { RoyaleDraftHud } from './ui/royaleDraftHud';
import {
  ensureHeroRiderPacks,
  loadHeroRiderArts,
  loadHeroRiderPack,
  prewarmRemainingHeroRiderArts,
} from './render/heroRiderArt';
import { loadHookRiderArt } from './render/hookRiderArt';
import { loadHookRiderRunArt } from './render/hookRiderRunArt';
import { createHookSkillFxView } from './render/hookSkillFxView';
import { createRingSkillFxView } from './render/ringSkillFxView';
import { createChainSkillFxView } from './render/chainSkillFxView';
import { createNailSkillFxView } from './render/nailSkillFxView';
import { createArcSkillFxView } from './render/arcSkillFxView';
import { createWellSkillFxView } from './render/wellSkillFxView';
import { createMirrorSkillFxView } from './render/mirrorSkillFxView';
import { createNewHeroesFxView } from './render/newHeroesFxView';
import { createMountFxView } from './render/mountFxView';
import { createCombatFeel } from './render/combatFeel';
import { createCombatFloatView } from './render/combatFloatView';
import { createCombatHitFxView } from './render/combatHitFx';
import { createImpactOverlay } from './render/impactOverlay';
import { createKnockoutSpectacleView } from './render/knockoutSpectacleView';
import type { SkillDemoSandbox } from './render/skillDemoSandbox';
import { createVisibleLockGate, createWorldViewSession, shiftWorldViewLayout } from './render/worldViewLock';
import { applyWorldTransform, type WorldTransform } from './render/worldTransform';
import { createBattleRadarHud } from './ui/battleRadarHud';
import { createCombatStatsPanel } from './ui/combatStatsPanel';
import { createHelpCard } from './ui/helpCard';
import { createMatchHud } from './ui/matchHud';
import { createPveHud } from './ui/pveHud';
import { createResultPanel } from './ui/resultPanel';
import { createTutorialHud } from './ui/tutorialHud';
import { createUltCutinBanner } from './ui/ultCutinBanner';
import { createAppVersions, hardReload } from './ui/appVersion';
import { createSettingsPanel } from './ui/settingsPanel';
import { createUpdatePrompt } from './ui/updatePrompt';
import { bindLandscapeLock, whenLandscapeLockSettled } from './ui/lockLandscape';
import { applyStageVars, isStandaloneDisplay, readSafeInsets, readVisibleViewBox } from './ui/stageLayout';
import { createBootLoader, prewarmImagesInBackground, type BootLoader } from './ui/bootLoader';
import { applyUiTheme } from './ui/uiTheme';
import './style.css';

function shouldRunBootVerifies(): boolean {
  if (import.meta.env.DEV) {
    return true;
  }
  try {
    return new URLSearchParams(window.location.search).get('verify') === '1';
  } catch {
    return false;
  }
}

async function boot(bootLoader: BootLoader): Promise<void> {
  const runVerifies = shouldRunBootVerifies();
  let verifyMod: typeof import('./core/runBootVerifies') | null = null;

  if (runVerifies) {
    bootLoader.setProgress(22, '正在校验骑士战场规则与物理引擎…');
    await bootLoader.yieldPaint();
    verifyMod = await import('./core/runBootVerifies');
    verifyMod.runCoreBootVerifies();
    document.documentElement.dataset.verifyBoot = 'ok';
  } else {
    document.documentElement.dataset.verifyBoot = 'skipped';
  }

  bootLoader.setProgress(32, '正在初始化皇家比武渲染舞台…');
  await bootLoader.yieldPaint();

  const host = document.querySelector<HTMLDivElement>('#app');
  if (!host) {
    throw new Error('未找到 #app');
  }
  applyUiTheme(host);

  const metaStore = createMetaStore();
  const firstUnlockedHero = (): HeroId => metaStore.unlockedHeroes()[0] ?? 'hook';
  if (!metaStore.getState().tutorialCompleted) {
    clearLastHeroId();
    saveLastModeId('arenaBrawl');
  }
  const wantedHero = loadLastHeroId();
  const startHero = metaStore.isHeroUnlocked(wantedHero) ? wantedHero : firstUnlockedHero();

  const app = new Application();
  await app.init({
    resizeTo: host,
    background: 0x1d130c,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  });
  host.appendChild(app.canvas);

  if (runVerifies) {
    bootLoader.setProgress(44, '正在装填基础战马骑装贴图…');
    await loadHookRiderArt();
    bootLoader.setProgress(50, '正在装填战马奔袭骨骼图层…');
    await loadHookRiderRunArt();
    verifyMod?.runHookRiderRunVerify();

    bootLoader.setProgress(54, `正在集结骑士坐骑与甲胄 (0/${HERO_IDS.length})…`);
    await loadHeroRiderArts((done, total, hero) => {
      const pct = 54 + (done / Math.max(1, total)) * 26;
      bootLoader.setProgress(pct, `正在集结骑士坐骑与甲胄 (${done}/${total}) · ${heroZh(hero)}`);
    });
    verifyMod?.runHeroAppearancesVerify();
    document.documentElement.dataset.verifyHeroAppearances = 'ok';
  } else {
    bootLoader.setProgress(48, `正在整备首发骑士坐骑 · ${heroZh(startHero)}…`);
    const primaryPack = await loadHeroRiderPack(startHero);
    if (!primaryPack) {
      bootLoader.setProgress(62, '正在装填备用战马骑装贴图…');
      await loadHookRiderArt();
      await loadHookRiderRunArt();
    }
    bootLoader.setProgress(74, `首发骑士 ${heroZh(startHero)} 披甲就绪`);
  }
  resetMatchFieldFx();

  const initialUiAssetUrls = runVerifies
    ? [
        ...HERO_IDS.map((hero) => heroAvatarUrl(hero)),
        ...HERO_IDS.map((hero) => heroStandeeUrl(hero)),
        crownChestIconUrl(),
        tournamentCrestUrl(),
      ]
    : [
        heroStandeeUrl(startHero),
        heroAvatarUrl(startHero),
        crownChestIconUrl(),
        tournamentCrestUrl(),
      ];

  bootLoader.setProgress(80, `正在预热皇家立绘与纹章 (0/${initialUiAssetUrls.length})…`);
  await bootLoader.preloadImages(initialUiAssetUrls, (done, total) => {
    const pct = 80 + (done / Math.max(1, total)) * 14;
    bootLoader.setProgress(pct, `正在预热皇家立绘与纹章 (${done}/${total})…`);
  });

  bootLoader.setProgress(96, '正在铺开皇家比武赛场…');

  const world = new Container();
  const arena = createArenaView();
  const poloView = createPoloView();
  const bombTagView = createBombTagView();
  const pveStageUnderSlot = new Container();
  const pveStageOverSlot = new Container();
  const rallyTrackUnderSlot = new Container();
  const rallyTrackOverSlot = new Container();
  const royaleLootUnderSlot = new Container();
  const royaleLootOverSlot = new Container();
  const pinballUnderSlot = new Container();
  const pinballOverSlot = new Container();
  const ringTiltUnderSlot = new Container();
  const ringTiltOverSlot = new Container();
  let pveStageView: PveStageView | null = null;
  let rallyTrackView: RallyTrackView | null = null;
  let royaleLootView: RoyaleLootView | null = null;
  let pinballTableView: PinballTableView | null = null;
  let ringTiltView: RingTiltView | null = null;
  let royaleDraftHud: RoyaleDraftHud | null = null;
  let pveViewPromise: Promise<void> | null = null;
  let rallyViewPromise: Promise<void> | null = null;
  let royaleViewPromise: Promise<void> | null = null;
  let pinballViewPromise: Promise<void> | null = null;
  let ringTiltViewPromise: Promise<void> | null = null;
  const ensurePveStageViewLoaded = (): Promise<void> => {
    if (pveStageView) {
      return Promise.resolve();
    }
    if (!pveViewPromise) {
      pveViewPromise = import('./render/pveStageView')
        .then(({ createPveStageView }) => {
          if (!pveStageView) {
            pveStageView = createPveStageView();
            pveStageUnderSlot.addChild(pveStageView.under);
            pveStageOverSlot.addChild(pveStageView.over);
          }
        })
        .catch((err) => {
          pveViewPromise = null;
          throw err;
        });
    }
    return pveViewPromise;
  };
  const ensureRallyTrackViewLoaded = (): Promise<void> => {
    if (rallyTrackView) {
      return Promise.resolve();
    }
    if (!rallyViewPromise) {
      rallyViewPromise = import('./render/rallyTrackView')
        .then(({ createRallyTrackView }) => {
          if (!rallyTrackView) {
            rallyTrackView = createRallyTrackView();
            rallyTrackUnderSlot.addChild(rallyTrackView.under);
            rallyTrackOverSlot.addChild(rallyTrackView.over);
          }
        })
        .catch((err) => {
          rallyViewPromise = null;
          throw err;
        });
    }
    return rallyViewPromise;
  };
  const ensureRoyaleViewsLoaded = (): Promise<void> => {
    if (royaleLootView && royaleDraftHud) {
      return Promise.resolve();
    }
    if (!royaleViewPromise) {
      royaleViewPromise = Promise.all([
        import('./render/royaleLootView'),
        import('./ui/royaleDraftHud'),
      ])
        .then(([{ createRoyaleLootView }, { createRoyaleDraftHud }]) => {
          if (!royaleLootView) {
            royaleLootView = createRoyaleLootView();
            royaleLootUnderSlot.addChild(royaleLootView.under);
            royaleLootOverSlot.addChild(royaleLootView.over);
          }
          if (!royaleDraftHud) {
            royaleDraftHud = createRoyaleDraftHud(host, (idx) => {
              match.chooseRoyaleDraft(idx);
            });
          }
        })
        .catch((err) => {
          royaleViewPromise = null;
          throw err;
        });
    }
    return royaleViewPromise;
  };
  const ensurePinballTableViewLoaded = (): Promise<void> => {
    if (pinballTableView) {
      return Promise.resolve();
    }
    if (!pinballViewPromise) {
      pinballViewPromise = import('./render/pinballTableView')
        .then(({ createPinballTableView }) => {
          if (!pinballTableView) {
            pinballTableView = createPinballTableView();
            pinballUnderSlot.addChild(pinballTableView.under);
            pinballOverSlot.addChild(pinballTableView.over);
          }
        })
        .catch((err) => {
          pinballViewPromise = null;
          throw err;
        });
    }
    return pinballViewPromise;
  };
  const ensureRingTiltViewLoaded = (): Promise<void> => {
    if (ringTiltView) {
      return Promise.resolve();
    }
    if (!ringTiltViewPromise) {
      ringTiltViewPromise = import('./render/ringTiltView')
        .then(({ createRingTiltView }) => {
          if (!ringTiltView) {
            ringTiltView = createRingTiltView();
            ringTiltUnderSlot.addChild(ringTiltView.under);
            ringTiltOverSlot.addChild(ringTiltView.over);
          }
        })
        .catch((err) => {
          ringTiltViewPromise = null;
          throw err;
        });
    }
    return ringTiltViewPromise;
  };
  const ensureModeBundleReady = async (mode: MatchModeId): Promise<void> => {
    const jobs: Promise<void>[] = [ensureModeModuleLoaded(mode)];
    if (isPveMode(mode)) {
      jobs.push(ensurePveStageViewLoaded());
    } else if (isIronRoyaleMode(mode)) {
      jobs.push(ensureRoyaleViewsLoaded());
    } else if (isIronRallyMode(mode)) {
      jobs.push(ensureRallyTrackViewLoaded());
    } else if (isRoyalPinballMode(mode)) {
      jobs.push(ensurePinballTableViewLoaded());
    } else if (isRingTiltMode(mode)) {
      jobs.push(ensureRingTiltViewLoaded());
    }
    await Promise.all(jobs);
  };
  world.addChild(arena.root);
  world.addChild(poloView.under);
  world.addChild(bombTagView.under);
  world.addChild(pinballUnderSlot);
  world.addChild(ringTiltUnderSlot);
  world.addChild(pveStageUnderSlot);

  const buildCampaignTechs = (mode: MatchModeId): CombatTechSnapshot => {
    const base = buildAllBranchTechs('a');
    const slots: Partial<Record<HookTechId, TechBranch>> = {};
    for (const id of ALL_TECH_IDS) {
      slots[id] = metaStore.getTechBranch(id);
    }
    // 战役第 5/6 章（闪弧潜袭篇 / 井绳猎峡篇）教学关卡分别依赖 3B 雷影信标与 2B 换桩机动，确保试用英雄预设对应流派
    if (mode === 'pveCh5') {
      slots.arcMark = 'b';
    } else if (mode === 'pveCh6') {
      slots.wellSwap = 'b';
    }
    return { ...base, slots };
  };
  let combatTechs: CombatTechSnapshot = EMPTY_COMBAT_TECHS;
  let techsFrozen = false;
  let practice = false;
  let activeCampaignId: CampaignChapterId | null = null;
  let settledMatchId = '';
  let lastTechReward: ResultTechInfo | null = null;
  let savedPvpHero: HeroId = startHero;
  const rawMode = loadLastModeId();
  let matchMode: MatchModeId = metaStore.isPvpChoiceUnlocked(rawMode) ? rawMode : 'arenaBrawl';
  let savedPvpMode: MatchModeId = matchMode;
  let rosterMode: MatchModeId = matchMode;
  const freezeCombatTechs = (): void => {
    if (techsFrozen) {
      return;
    }
    if (isPveMode(matchMode)) {
      combatTechs = buildCampaignTechs(matchMode);
      techsFrozen = true;
      return;
    }
    combatTechs = metaStore.combatTechSnapshot();
    techsFrozen = true;
  };
  const applyWorldRules = (mode: MatchModeId): void => {
    setLargeArenaEnabled(isLargeMapMode(mode));
    setArenaPillarsEnabled(isControlPointMode(mode) || isBombTagMode(mode));
    setEightKillPostsEnabled(isEightKill(mode) || isKofDuelMode(mode) || isRingTiltMode(mode));
    setRoyalPoloPostsEnabled(isRoyalPoloMode(mode));
    setIronRallyTrackEnabled(isIronRallyMode(mode));
    setPinballTableWallEnabled(isRoyalPinballMode(mode));
    arena.syncMode(mode);
    poloView.syncMode(mode);
  };
  applyWorldRules(matchMode);
  await ensureModeBundleReady(matchMode);
  const balls = createRosterForMode(matchMode, { player: startHero });
  let player = balls.find((ball) => ball.team === 'red' && ball.teamSlot === 1) ?? balls[0];
  let botHandles = balls
    .filter((ball) => ball !== player && !ball.pveRole)
    .map((ball) => ({
      ball,
      ai: createSimpleBot(ball, { rankTier: metaStore.currentArena().index }),
    }));
  const match = createMatchSession(balls, { mode: matchMode });
  (window as unknown as { __ksForcePveAct?: (act: PveActId) => void }).__ksForcePveAct = (act) => {
    match.debugForcePveAct(act);
  };
  poloView.sync(match.snapshot().poloBall ?? null, match.snapshot().poloBurst ?? null);
  world.addChild(rallyTrackUnderSlot);
  const hoofDust = createHoofDustView();
  world.addChild(hoofDust.root);
  const battleScars = createBattleScarsView();
  world.addChild(battleScars.root);
  const mountCombatField = createMountCombatField();
  const mountFxView = createMountFxView();
  world.addChild(mountFxView.root);
  const hookSkillFx = createHookSkillFxView();
  const ringSkillFx = createRingSkillFxView();
  const chainSkillFx = createChainSkillFxView();
  const nailSkillFx = createNailSkillFxView();
  const arcSkillFx = createArcSkillFxView();
  const wellSkillFx = createWellSkillFxView();
  const mirrorSkillFx = createMirrorSkillFxView();
  const newHeroesFx = createNewHeroesFxView();
  const knockoutSpectacle = createKnockoutSpectacleView();
  const depth25d = createDepth25dView();
  const visualZMap = new Map<number, number>();
  world.addChild(hookSkillFx.under);
  world.addChild(ringSkillFx.under);
  world.addChild(chainSkillFx.under);
  world.addChild(nailSkillFx.under);
  world.addChild(arcSkillFx.under);
  world.addChild(wellSkillFx.under);
  world.addChild(mirrorSkillFx.under);
  world.addChild(newHeroesFx.under);
  world.addChild(royaleLootUnderSlot);
  world.addChild(knockoutSpectacle.under);
  world.addChild(depth25d.under);
  world.addChild(poloView.over);
  world.addChild(pveStageOverSlot);
  const ballsLayer = new Container();
  world.addChild(ballsLayer);
  let viewHandles: Array<{ ball: typeof player; view: BallView }> = balls
    .filter((ball) => !ball.pveRole)
    .map((ball) => ({
      ball,
      view: createBallView(ball, { selfMark: ball.id === player.id }),
    }));
  for (const item of viewHandles) {
    ballsLayer.addChild(item.view.root);
  }
  const fields = createFieldOverlay();
  world.addChild(fields.root);
  world.addChild(hookSkillFx.over);
  world.addChild(ringSkillFx.over);
  world.addChild(chainSkillFx.over);
  world.addChild(nailSkillFx.over);
  world.addChild(arcSkillFx.over);
  world.addChild(wellSkillFx.over);
  world.addChild(mirrorSkillFx.over);
  world.addChild(newHeroesFx.over);
  world.addChild(royaleLootOverSlot);
  world.addChild(rallyTrackOverSlot);
  world.addChild(bombTagView.over);
  world.addChild(pinballOverSlot);
  world.addChild(ringTiltOverSlot);
  const aimPreview = createAimPreview();
  world.addChild(aimPreview.root);
  const combatHitFx = createCombatHitFxView();
  world.addChild(combatHitFx.root);
  world.addChild(knockoutSpectacle.over);
  world.addChild(depth25d.over);
  const combatFloats = createCombatFloatView();
  world.addChild(combatFloats.root);
  const combatFeel = createCombatFeel();
  const combatAudio = createCombatAudio();
  const battleCamera = createBattleCamera();
  let realSkillDemo: SkillDemoSandbox | null = null;
  let skillDemoLoadPromise: Promise<SkillDemoSandbox> | null = null;
  let skillDemoMountSeq = 0;
  let pendingSkillDemoMount:
    | { canvas: HTMLCanvasElement; hero: HeroId; slot: SkillSlot; techsOverride?: CombatTechSnapshot }
    | null = null;
  const loadSkillDemoSandbox = (): Promise<SkillDemoSandbox> => {
    if (realSkillDemo) {
      return Promise.resolve(realSkillDemo);
    }
    if (!skillDemoLoadPromise) {
      skillDemoLoadPromise = import('./render/skillDemoSandbox')
        .then(({ createSkillDemoSandbox }) => {
          if (!realSkillDemo) {
            realSkillDemo = createSkillDemoSandbox({
              app,
              world,
              ballsLayer,
              arena,
              fields,
              aimPreview,
              hoofDust,
              combatHitFx,
              combatFloats,
              combatFeel,
              skillFxViews: [
                hookSkillFx,
                ringSkillFx,
                chainSkillFx,
                nailSkillFx,
                arcSkillFx,
                wellSkillFx,
                mirrorSkillFx,
                newHeroesFx,
              ],
              getTechs: () => metaStore.combatTechSnapshot(),
              restoreWorldRules: () => applyWorldRules(matchMode),
            });
          }
          return realSkillDemo;
        })
        .catch((err) => {
          skillDemoLoadPromise = null;
          throw err;
        });
    }
    return skillDemoLoadPromise;
  };
  const skillDemoSandbox: SkillDemoSandbox = {
    mount(canvas, hero, slot, techsOverride) {
      if (realSkillDemo) {
        realSkillDemo.mount(canvas, hero, slot, techsOverride);
        return;
      }
      const seq = ++skillDemoMountSeq;
      pendingSkillDemoMount = { canvas, hero, slot, techsOverride };
      void loadSkillDemoSandbox().then((sandbox) => {
        if (seq !== skillDemoMountSeq || !pendingSkillDemoMount || !pendingSkillDemoMount.canvas.isConnected) {
          return;
        }
        const req = pendingSkillDemoMount;
        pendingSkillDemoMount = null;
        sandbox.mount(req.canvas, req.hero, req.slot, req.techsOverride);
      });
    },
    replay(techsOverride) {
      if (realSkillDemo) {
        realSkillDemo.replay(techsOverride);
      } else if (pendingSkillDemoMount) {
        pendingSkillDemoMount.techsOverride = techsOverride;
      }
    },
    unmount() {
      skillDemoMountSeq += 1;
      pendingSkillDemoMount = null;
      realSkillDemo?.unmount();
    },
    isActive() {
      return realSkillDemo?.isActive() ?? false;
    },
    getProgress() {
      return realSkillDemo?.getProgress() ?? { elapsed: 0, duration: 1, caption: '' };
    },
    tickAndRenderInLobby(rawDt, baseTransform) {
      realSkillDemo?.tickAndRenderInLobby(rawDt, baseTransform);
    },
    ensureBattleClean() {
      skillDemoMountSeq += 1;
      pendingSkillDemoMount = null;
      realSkillDemo?.ensureBattleClean();
    },
    verifyLiveBlit(hostEl, baseTransform) {
      realSkillDemo?.verifyLiveBlit(hostEl, baseTransform);
    },
  };
  app.stage.addChild(world);
  const ballsLayerOrigIndex = world.getChildIndex(ballsLayer);
  const groundContainers25D: readonly Container[] = [
    arena.root,
    poloView.under,
    bombTagView.under,
    pinballUnderSlot,
    ringTiltUnderSlot,
    pveStageUnderSlot,
    rallyTrackUnderSlot,
    hoofDust.root,
    battleScars.root,
    mountFxView.root,
    hookSkillFx.under,
    ringSkillFx.under,
    chainSkillFx.under,
    nailSkillFx.under,
    arcSkillFx.under,
    wellSkillFx.under,
    mirrorSkillFx.under,
    newHeroesFx.under,
    royaleLootUnderSlot,
    knockoutSpectacle.under,
    depth25d.under,
    fields.root,
    aimPreview.root,
  ];
  const overContainers25D: readonly Container[] = [
    poloView.over,
    pveStageOverSlot,
    hookSkillFx.over,
    ringSkillFx.over,
    chainSkillFx.over,
    nailSkillFx.over,
    arcSkillFx.over,
    wellSkillFx.over,
    mirrorSkillFx.over,
    newHeroesFx.over,
    royaleLootOverSlot,
    rallyTrackOverSlot,
    bombTagView.over,
    pinballOverSlot,
    ringTiltOverSlot,
    combatHitFx.root,
    knockoutSpectacle.over,
    depth25d.over,
  ];
  const camera25d = createBattle25DController();
  const battle25dCompositor = createBattle25DCompositor();
  const dioramaBackdrop = createDioramaBackdrop();
  const dioramaExtrusion = createDioramaExtrusion();
  battle25dCompositor.backdropSlot.addChild(dioramaBackdrop.root);
  dioramaExtrusion.mountTo(battle25dCompositor.dioramaLayer);
  app.stage.addChild(battle25dCompositor.root);

  const cam25dFab = document.createElement('button');
  cam25dFab.type = 'button';
  cam25dFab.className = 'cam25dFab';
  cam25dFab.setAttribute('data-touch-control', '');
  cam25dFab.setAttribute('aria-label', '切换 2.5D 斜视角与经典俯视');
  const syncCam25dFab = (enabled: boolean): void => {
    cam25dFab.textContent = enabled ? '2.5D' : '俯视';
    cam25dFab.classList.toggle('is25D', enabled);
    cam25dFab.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    host.dataset.camera25d = enabled ? '25d' : 'topdown';
  };
  syncCam25dFab(camera25d.isEnabled());
  camera25d.subscribe(syncCam25dFab);
  cam25dFab.addEventListener('click', (ev) => {
    ev.preventDefault();
    camera25d.toggle();
    cam25dFab.blur();
  });
  host.appendChild(cam25dFab);

  const impactOverlay = createImpactOverlay();
  app.stage.addChild(impactOverlay.root);
  const ultCutin = createUltCutinBanner(host);

  const standalone = isStandaloneDisplay();
  if (standalone) {
    document.documentElement.classList.add('isStandalone');
  }
  const lockGate = createVisibleLockGate(standalone);
  const worldView = createWorldViewSession({ shouldLock: (viewW, viewH) => lockGate.shouldLock(viewW, viewH) });

  const syncHostCanvas = (): void => {
    const frameW = host.clientWidth || window.innerWidth;
    const frameH = host.clientHeight || window.innerHeight;
    if (Math.abs(app.screen.width - frameW) > 1 || Math.abs(app.screen.height - frameH) > 1) {
      app.renderer.resize(frameW, frameH);
    }
  };

  let transform!: WorldTransform;
  let liveWorldTransform!: WorldTransform;
  let refreshPcPointer = (): void => {};

  let inApplyLayout = false;
  let lastLayoutKey = '';
  const applyViewLayout = (enter: boolean): void => {
    if (inApplyLayout) {
      return;
    }
    inApplyLayout = true;
    try {
      syncHostCanvas();
      const box = readVisibleViewBox(host);
      const insets = readSafeInsets();
      const lockedFlag = worldView.getLock() ? '1' : '0';
      const key = `${box.x.toFixed(1)},${box.y.toFixed(1)},${box.width.toFixed(1)},${box.height.toFixed(1)},${insets.top},${insets.right},${insets.bottom},${insets.left},${lockedFlag}`;
      if (!enter && key === lastLayoutKey) {
        return;
      }
      const raw = enter ? worldView.enter(box.width, box.height, insets) : worldView.follow(box.width, box.height, insets);
      const layout = shiftWorldViewLayout(raw, box.x, box.y);
      transform = layout.transform;
      liveWorldTransform = transform;
      const nowLocked = worldView.getLock() ? '1' : '0';
      lastLayoutKey = `${box.x.toFixed(1)},${box.y.toFixed(1)},${box.width.toFixed(1)},${box.height.toFixed(1)},${insets.top},${insets.right},${insets.bottom},${insets.left},${nowLocked}`;
      host.dataset.worldScale = String(layout.lock.scale);
      host.dataset.worldLocked = nowLocked;
      host.dataset.worldVisibleW = String(box.width);
      host.dataset.worldVisibleH = String(box.height);
      applyStageVars(host, layout.stage, box.width, box.height);
      applyWorldTransform(world, transform);
      refreshPcPointer();
    } finally {
      inApplyLayout = false;
    }
  };

  applyViewLayout(true);
  if (runVerifies) {
    const liveSandbox = await loadSkillDemoSandbox();
    liveSandbox.verifyLiveBlit(host, transform);
    document.documentElement.dataset.verifySkillDemoBlit = 'ok';
  }

  let settleRaf = 0;
  let settleRemaining = 0;
  const followView = (): void => {
    applyViewLayout(false);
    const minFrames = standalone && !worldView.getLock() ? 120 : 36;
    settleRemaining = Math.max(settleRemaining, minFrames);
    if (!settleRaf) {
      const pump = (): void => {
        settleRaf = 0;
        applyViewLayout(false);
        settleRemaining -= 1;
        if (settleRemaining > 0) {
          settleRaf = requestAnimationFrame(pump);
        }
      };
      settleRaf = requestAnimationFrame(pump);
    }
  };

  app.renderer.on('resize', followView);
  window.addEventListener('resize', followView);
  window.addEventListener('orientationchange', followView);
  window.visualViewport?.addEventListener('resize', followView);
  window.visualViewport?.addEventListener('scroll', followView);
  window.screen.orientation?.addEventListener('change', followView);
  document.addEventListener('fullscreenchange', followView);
  document.addEventListener('webkitfullscreenchange', followView);
  if (typeof ResizeObserver !== 'undefined') {
    const hostRo = new ResizeObserver(() => followView());
    hostRo.observe(host);
  }
  bindLandscapeLock();
  if (standalone) {
    void whenLandscapeLockSettled().then(() => {
      lockGate.markOrientReady();
      followView();
    });
  } else {
    lockGate.markOrientReady();
  }

  const bus = createActionBus();
  const touchPad = createTouchPad(host, bus);
  const control = createPlayerControl(player.hero, {
    onUltTodo: () => touchPad.showTodo(),
    techs: () => combatTechs,
  });
  bindPcInput({
    canvas: app.canvas,
    getTransform: () => liveWorldTransform,
    screenToLogicalOverride: (sx, sy) => {
      const p25 = camera25d.getParams(app.screen.width, app.screen.height);
      return unprojectScreenToLogical(sx, sy, liveWorldTransform, p25);
    },
    onToggleCamera25D: () => {
      if (appScene !== 'battle' || settings.isOpen() || help.isOpen()) {
        return;
      }
      camera25d.toggle();
    },
    bus,
    getAimingSlot: () => control.getAimingSlot(),
    getHero: () => player.hero,
    onBindRefresh: (fn) => {
      refreshPcPointer = fn;
    },
  });

  type AppScene = 'lobby' | 'matching' | 'battle';
  let appScene: AppScene = 'lobby';
  const setAppScene = (scene: AppScene): void => {
    appScene = scene;
    if (scene === 'battle') {
      skillDemoSandbox.ensureBattleClean();
      camera25d.setLargeMap(isLargeMapMode(matchMode));
      camera25d.setInBattle(true);
    } else {
      camera25d.setInBattle(false, true);
      dioramaExtrusion.setVisible(false);
      combatFloats.setProjector(null);
      battle25dCompositor.restoreFlatWorld({
        world,
        ballsLayer,
        ballsOrigIndex: ballsLayerOrigIndex,
        knightRoots: viewHandles.map((h) => h.view.root),
        combatFloatsRoot: combatFloats.root,
      });
    }
    host.dataset.appScene = scene;
    host.classList.toggle('isLobby', scene !== 'battle');
  };

  let syncHeroUi = (): void => {};
  let lobbySync = (): void => {};
  let returnToLobby = (): void => {};
  let startMatchmaking = (_choice?: LobbyModeChoice): void => {};

  const applyPlayerHero = (hero: HeroId): void => {
    if (!practice && !metaStore.isHeroUnlocked(hero)) {
      syncHeroUi();
      return;
    }
    if (player.hero !== hero) {
      control.setHero(player, hero);
      bus.reset();
      if (!practice) {
        saveLastHeroId(player.hero);
      }
    }
    syncHeroUi();
  };

  const syncBotsRankTier = (): void => {
    const tierIndex = metaStore.currentArena().index;
    const mState = metaStore.getState();
    const pvpTier = resolvePvpDifficultyTier({
      mode: matchMode,
      practice,
      trophies: mState.trophies,
      wins: mState.wins,
      wonPvpModes: mState.wonPvpModes,
    });
    match.setArenaBrawlRookieTier(
      isArenaBrawlMode(matchMode) || isBombTagMode(matchMode) ? pvpTier : 'standard',
    );
    if (!isPveMode(matchMode)) {
      player.combatHpScale = 1;
      applyHeroArchetype(player, player.hero, { resetHp: false });
      player.combatDamageScale = 1;
      player.combatSpeedCapScale = 1;
    }
    for (const { ball, ai } of botHandles) {
      ai.setRankTier(tierIndex);
      if (isPveMode(matchMode)) {
        ai.setProfile(null);
        continue;
      }
      if (pvpTier !== 'standard') {
        const role = ball.team === player.team ? 'ally' : 'enemy';
        const tuning = pvpBotTuning({ mode: matchMode, tier: pvpTier, role });
        ball.combatHpScale = tuning.maxHpScale;
        applyHeroArchetype(ball, ball.hero, { resetHp: false });
        ball.combatDamageScale = tuning.damageScale;
        ball.combatSpeedCapScale = tuning.speedCapScale;
        ai.setProfile(tuning.behavior);
      } else {
        ball.combatHpScale = 1;
        applyHeroArchetype(ball, ball.hero, { resetHp: false });
        ball.combatDamageScale = 1;
        ball.combatSpeedCapScale = 1;
        ai.setProfile(null);
      }
    }
  };
  syncBotsRankTier();

  const rollOpeningBots = (): void => {
    const kits = pickMatchRosterKits(player.hero);
    const rookieEnemies = isArenaBrawlMode(matchMode) && metaStore.getState().trophies < 150;
    const preset: HeroId[] = [
      kits.ally,
      rookieEnemies ? pickArenaBrawlRookieEnemyHero() : kits.blue1,
      rookieEnemies ? pickArenaBrawlRookieEnemyHero() : kits.blue2,
    ];
    botHandles.forEach(({ ball, ai }, idx) => {
      const nextHero = preset[idx] ?? pickRandomHero();
      if (ball.hero !== nextHero) {
        ai.setHero(ball, nextHero);
      }
    });
  };

  const syncRosterForMode = (mode: MatchModeId, botHeroes?: readonly HeroId[]): void => {
    setLargeArenaEnabled(isLargeMapMode(mode));
    setIronRallyTrackEnabled(isIronRallyMode(mode));
    if (
      mode !== rosterMode ||
      isKofDuelMode(mode) ||
      isKofDuelMode(rosterMode) ||
      isPveMode(mode) ||
      isPveMode(rosterMode) ||
      isLargeMapMode(mode) ||
      isLargeMapMode(rosterMode) ||
      isBombTagMode(mode) ||
      isBombTagMode(rosterMode)
    ) {
      const currentHero = isTutorialMode(mode)
        ? 'hook'
        : isPveMode(mode)
          ? campaignChapterById(activeCampaignId ?? 'ch1_hook').hero
          : player.hero;
      const nextBalls = createRosterForMode(mode, { player: currentHero, botHeroes });
      match.replaceRoster(nextBalls);
      rosterMode = mode;
      player = balls.find((ball) => ball.team === 'red' && ball.teamSlot === 1) ?? balls[0];
      botHandles = balls
        .filter((ball) => ball !== player && !ball.pveRole)
        .map((ball) => ({
          ball,
          ai: createSimpleBot(ball, { rankTier: metaStore.currentArena().index }),
        }));
      syncBotsRankTier();
      battle25dCompositor.restoreFlatWorld({
        world,
        ballsLayer,
        ballsOrigIndex: ballsLayerOrigIndex,
        knightRoots: viewHandles.map((h) => h.view.root),
        combatFloatsRoot: combatFloats.root,
      });
      for (const item of viewHandles) {
        item.view.root.destroy({ children: true });
      }
      viewHandles = balls
        .filter((ball) => !ball.pveRole)
        .map((ball) => ({
          ball,
          view: createBallView(ball, { selfMark: ball.id === player.id }),
        }));
      for (const item of viewHandles) {
        ballsLayer.addChild(item.view.root);
      }
      control.setHero(player, currentHero);
    } else if (botHeroes && botHeroes.length > 0) {
      botHandles.forEach(({ ball, ai }, idx) => {
        const nextHero = botHeroes[idx];
        if (nextHero && ball.hero !== nextHero) {
          ai.setHero(ball, nextHero);
        }
      });
    }
  };

  let applyMatchMode = (
    _mode: MatchModeId,
    _shouldRestart?: boolean,
    _botHeroes?: readonly HeroId[],
  ): void => {};

  const combatStats = createCombatStats();
  const combatStatsPanel = createCombatStatsPanel(host, combatStats);
  combatStatsPanel.sync(balls, player.id);

  const battleRadarHud = createBattleRadarHud(host);
  const pveHud = createPveHud(host);
  const tutorialHud = createTutorialHud(host, {
    onSkip: () => {
      metaStore.completeTutorial();
      returnToLobby();
    },
  });

  let settingsSetHero: (hero: HeroId) => void = () => {};
  let settingsSetMode: (mode: MatchModeId) => void = () => {};
  const matchHud = createMatchHud(host);
  matchHud.sync(match.snapshot(), balls, player.id);
  arena.syncStalls(match.snapshot().stalls);

  let activeBotGearList: readonly (readonly OwnedGearItem[])[] = [];
  let activeBotMountList: readonly (OwnedMount | null)[] = [];

  const applyBattleGearLoadouts = (): void => {
    const arenaIndex = metaStore.currentArena().index;
    const mState = metaStore.getState();
    const pvpTier = resolvePvpDifficultyTier({
      mode: matchMode,
      practice,
      trophies: mState.trophies,
      wins: mState.wins,
      wonPvpModes: mState.wonPvpModes,
    });
    const mountSpritesToLoad = new Set<HeroId>();
    if (isTutorialMode(matchMode)) {
      attachGearModsToBall(player, undefined, { resetHp: true, applyStartUlt: false });
      attachMountModsToBall(player, undefined);
    } else {
      attachGearModsToBall(player, metaStore.getHeroGearMods(player.hero), {
        resetHp: true,
        applyStartUlt: true,
      });
      const pMountMods = metaStore.getHeroMountMods(player.hero);
      attachMountModsToBall(player, pMountMods);
      if (pMountMods) {
        mountSpritesToLoad.add(pMountMods.spriteHeroId);
      }
    }
    botHandles.forEach(({ ball }, idx) => {
      if (isPveMode(matchMode) || ball.pveRole || pvpTier === 'rookie') {
        ball.gearMods = undefined;
        ball.gearReboundCritRemain = 0;
        ball.gearUltBuffRemain = 0;
        ball.gearAegisUsed = false;
        attachMountModsToBall(ball, undefined);
        return;
      }
      const plannedGear = activeBotGearList[idx];
      const gearItems =
        plannedGear !== undefined ? plannedGear : generateBotGearLoadout(ball.hero, arenaIndex);
      if (gearItems.length === 0) {
        ball.gearMods = undefined;
        ball.gearReboundCritRemain = 0;
        ball.gearUltBuffRemain = 0;
        ball.gearAegisUsed = false;
      } else {
        attachGearModsToBall(ball, compileGearModifiers(gearItems, arenaIndex), {
          resetHp: true,
          applyStartUlt: true,
        });
      }
      const plannedMount =
        idx < activeBotMountList.length
          ? activeBotMountList[idx]
          : generateBotMountForArena(arenaIndex, mState.trophies + idx * 97 + ball.hero.charCodeAt(0) * 31);
      const bMountMods = compileMountModifiers(plannedMount, arenaIndex, {
        hero: ball.hero,
        preserveNativeBeast: true,
      });
      attachMountModsToBall(ball, bMountMods);
      if (bMountMods) {
        mountSpritesToLoad.add(bMountMods.spriteHeroId);
      }
    });
    if (mountSpritesToLoad.size > 0) {
      void ensureHeroRiderPacks([...mountSpritesToLoad]);
    }
  };

  const restart = (keepBotKits = false): void => {
    techsFrozen = false;
    combatTechs = EMPTY_COMBAT_TECHS;
    settledMatchId = '';
    lastTechReward = null;
    if (!keepBotKits) {
      activeBotGearList = [];
      activeBotMountList = [];
    }
    if (isPveMode(matchMode)) {
      const designatedHero = isTutorialMode(matchMode)
        ? 'hook'
        : campaignChapterById(activeCampaignId ?? 'ch1_hook').hero;
      if (player.hero !== designatedHero) {
        control.setHero(player, designatedHero);
      }
      const pveHpCap = player.maxHp;
      applyHeroArchetype(player, designatedHero, { resetHp: false });
      if (pveHpCap > player.maxHp) {
        player.maxHp = pveHpCap;
        player.hp = Math.min(player.hp, player.maxHp);
      }
      freezeCombatTechs();
      bus.reset();
    } else if (!practice && !isKofDuelMode(matchMode) && !metaStore.isHeroUnlocked(player.hero)) {
      control.setHero(player, firstUnlockedHero());
      bus.reset();
    }
    syncBotsRankTier();
    if (!keepBotKits && !isPveMode(matchMode)) {
      rollOpeningBots();
    }
    applyBattleGearLoadouts();
    resetMatchFieldFx();
    clearMountCombatField(mountCombatField);
    mountFxView.clear();
    combatHitFx.clear();
    knockoutSpectacle.clear();
    depth25d.clear();
    visualZMap.clear();
    combatFloats.clear();
    combatFeel.clear();
    hoofDust.clear();
    battleScars.clear();
    ultCutin.clear();
    arena.clearInteract();
    hookSkillFx.clear();
    poloView.clear();
    bombTagView.clear();
    pinballTableView?.clear();
    ringTiltView?.clear();
    pveStageView?.clear();
    combatStats.reset();
    combatStatsPanel.sync(isPveMode(matchMode) ? [player] : balls, player.id);
    match.setPractice(practice);
    match.setRallyBestGhost(isIronRallyMode(matchMode) ? metaStore.getRallyRecord().bestGhost : null);
    match.setPinballBestGhost(isRoyalPinballMode(matchMode) ? metaStore.getPinballRecord().bestGhost : null);
    match.reset();
    if (isKofDuelMode(matchMode) && control.getCaster().getHero() !== player.hero) {
      control.setHero(player, player.hero);
      applyBattleGearLoadouts();
    }
    poloView.sync(match.snapshot().poloBall ?? null, match.snapshot().poloBurst ?? null);
    bombTagView.sync(match.snapshot().bombTag ?? null, balls, 0);
    pinballTableView?.sync(match.snapshot().royalPinball ?? null, balls, 0);
    ringTiltView?.sync(match.snapshot().ringTilt ?? null, balls, 0);
    pveStageView?.sync(match.snapshot().pve ?? null, balls, 0);
    control.reset();
    bus.reset();
    touchPad.releaseStick();
    for (const { ai } of botHandles) {
      ai.reset();
    }
    battleCamera.reset({ x: player.x, y: player.y });
    const cam0 = battleCamera.step({
      mode: matchMode,
      player,
      balls,
      baseTransform: transform,
      dt: 0,
    });
    liveWorldTransform = appScene === 'battle' ? cam0.worldTransform : transform;
    applyWorldTransform(world, liveWorldTransform);
    refreshPcPointer();
    syncHeroUi();
  };

  const resultPanel = createResultPanel(
    host,
    () => {
      if (practice || isPveMode(matchMode)) {
        restart(true);
        return;
      }
      startMatchmaking(metaStore.getState().preferredMode);
    },
    {
      onReturnLobby: () => returnToLobby(),
      meta: metaStore,
      getHero: () => (isPveMode(matchMode) ? savedPvpHero : player.hero),
      onLootChanged: () => lobbySync(),
    },
  );
  resultPanel.sync(match.snapshot());

  let settingsClose = (): void => {};
  bindDebugVelocity({
    onReset: () => {
      if (appScene === 'battle') {
        restart();
      }
    },
  });

  const help = createHelpCard(host, { onOpen: () => settingsClose() });
  help.setMode(matchMode);
  applyMatchMode = (mode: MatchModeId, shouldRestart = true, botHeroes?: readonly HeroId[]): void => {
    const changed = mode !== matchMode;
    matchMode = mode;
    if (changed && isMatchModeId(mode)) {
      savedPvpMode = mode;
      saveLastModeId(mode);
    }
    applyWorldRules(mode);
    match.setMode(mode);
    syncRosterForMode(mode, botHeroes);
    help.setMode(mode);
    if (isMatchModeId(mode)) {
      settingsSetMode(mode);
    }
    if (shouldRestart) {
      restart(!!botHeroes);
    }
  };
  syncHeroUi = () => {
    help.setHero(player.hero);
    help.setMode(matchMode);
    settingsSetHero(player.hero);
    if (isMatchModeId(matchMode)) {
      settingsSetMode(matchMode);
    }
    lobbySync();
  };
  syncHeroUi();
  const appVersions = createAppVersions();
  createUpdatePrompt(host, appVersions);
  const settings = createSettingsPanel(host, {
    onOpen: () => {
      help.close();
    },
    onOpenHelp: () => help.open(),
    versions: appVersions,
    onRestart: () => {
      restart();
      settings.close();
    },
    onReload: hardReload,
    onReturnLobby: () => returnToLobby(),
    canReturnLobby: () => true,
    audio: combatAudio,
    camera25d: {
      isEnabled: () => camera25d.isEnabled(),
      setEnabled: (enabled) => camera25d.setEnabled(enabled),
    },
    getHero: () => player.hero,
    getMode: () => matchMode,
    getUnlockedHeroes: () => metaStore.unlockedHeroes(),
    getPractice: () => practice,
    onPractice: () => {
      practice = true;
      restart();
    },
    onEndPractice: () => {
      practice = false;
      if (!isPveMode(matchMode) && !metaStore.isHeroUnlocked(player.hero)) {
        if (metaStore.unlockedHeroes().length === 0) {
          returnToLobby();
          return;
        }
        applyPlayerHero(firstUnlockedHero());
      }
      restart();
    },
    onGrantTrophies: (delta) => {
      const res = metaStore.gmAdjustTrophies(delta);
      syncBotsRankTier();
      lobbySync();
      return res.ok;
    },
    onGrantGold: (delta) => {
      const res = metaStore.gmAdjustGold(delta);
      lobbySync();
      return res.ok;
    },
    onInstantChests: () => {
      const res = metaStore.gmInstantReadyChests();
      lobbySync();
      return res.ok;
    },
    onGrantGearPack: () => {
      const res = metaStore.gmGrantGearPack();
      lobbySync();
      return res.ok;
    },
    onGrantStablePack: () => {
      const res = metaStore.gmGrantStablePack();
      lobbySync();
      return res.ok;
    },
    onUnlockAllHeroes: () => {
      const res = metaStore.gmUnlockAllHeroes();
      settings.setHero(player.hero);
      lobbySync();
      return res.ok;
    },
    onUnlockAllPvp: () => {
      const res = metaStore.gmUnlockAllPvp();
      settings.setHero(player.hero);
      lobbySync();
      return res.ok;
    },
    onClearAllCampaigns: () => {
      const res = metaStore.gmClearAllCampaigns();
      lobbySync();
      return res.ok;
    },
    onUnlockAllRanks: () => {
      const res = metaStore.gmUnlockAll();
      syncBotsRankTier();
      settings.setHero(player.hero);
      lobbySync();
      return res.ok;
    },
    onResetProgress: () => {
      const gotMeta = metaStore.resetToNewSave();
      if (!gotMeta.ok) {
        return false;
      }
      practice = false;
      activeCampaignId = null;
      clearLastHeroId();
      saveLastModeId('arenaBrawl');
      savedPvpHero = 'hook';
      savedPvpMode = 'arenaBrawl';
      control.setHero(player, 'hook');
      returnToLobby();
      lobby.show('play');
      return true;
    },
  });
  settingsClose = settings.close;
  settingsSetHero = (hero) => settings.setHero(hero);
  settingsSetMode = (mode) => settings.setMode(mode);

  let battleEnterSeq = 0;

  function startTutorial(): void {
    const seq = ++battleEnterSeq;
    void ensureModeBundleReady('pveTutorial').then(() => {
      if (seq !== battleEnterSeq) {
        return;
      }
      if (!isPveMode(matchMode)) {
        savedPvpMode = matchMode;
        savedPvpHero = player.hero;
      }
      activeCampaignId = null;
      practice = false;
      help.close();
      settings.close();
      control.setHero(player, 'hook');
      applyMatchMode('pveTutorial', false);
      lobby.hide();
      setAppScene('battle');
      restart(true);
    });
  }

  const startCampaign = (chapterId: CampaignChapterId): void => {
    const chapter = campaignChapterById(chapterId);
    if (!chapter.available || !metaStore.isChapterUnlocked(chapter.id)) {
      return;
    }
    const targetMode: MatchModeId =
      chapter.id === 'ch10_prism'
        ? 'pveCh10'
        : chapter.id === 'ch9_gale'
          ? 'pveCh9'
          : chapter.id === 'ch8_quake'
            ? 'pveCh8'
            : chapter.id === 'ch7_mirror'
              ? 'pveCh7'
              : chapter.id === 'ch6_well'
                ? 'pveCh6'
                : chapter.id === 'ch5_arc'
                  ? 'pveCh5'
                  : chapter.id === 'ch4_chain'
                    ? 'pveCh4'
                    : chapter.id === 'ch3_nail'
                      ? 'pveCh3'
                      : chapter.id === 'ch2_ring'
                        ? 'pveCh2'
                        : 'pveCh1';
    void loadHeroRiderPack(chapter.hero);
    const seq = ++battleEnterSeq;
    void ensureModeBundleReady(targetMode).then(() => {
      if (seq !== battleEnterSeq) {
        return;
      }
      if (!isPveMode(matchMode)) {
        savedPvpMode = matchMode;
        savedPvpHero = player.hero;
      }
      activeCampaignId = chapter.id;
      practice = false;
      help.close();
      settings.close();
      // 关卡默认强制指定对应英雄（无视该英雄是否已解锁），并激活满配英雄特质
      control.setHero(player, chapter.hero);
      applyMatchMode(targetMode, false);
      lobby.hide();
      setAppScene('battle');
      restart(true);
    });
  };

  const matchmaking = createMatchmakingOverlay(host);
  const lobby = createLobbyView(host, {
    meta: metaStore,
    getHero: () => (isPveMode(matchMode) ? savedPvpHero : player.hero),
    onPickHero: (hero) => {
      void loadHeroRiderPack(hero);
      savedPvpHero = hero;
      applyPlayerHero(hero);
    },
    onStartMatch: (choice) => startMatchmaking(choice),
    onStartCampaign: (chapterId) => startCampaign(chapterId),
    onStartTutorial: () => startTutorial(),
    onOpenHelp: (choice) => {
      const target = choice ?? metaStore.getState().preferredMode;
      if (target !== 'random') {
        help.setMode(target);
      }
      help.open();
    },
    onOpenSettings: () => settings.open(),
    onChanged: () => settings.setHero(player.hero),
    skillDemo: skillDemoSandbox,
  });
  lobbySync = () => lobby.sync();

  const enterBattleWithPlan = (plan: MatchPlan): void => {
    if (!metaStore.isPvpUnlocked()) {
      returnToLobby();
      lobby.show('campaign');
      return;
    }
    const seq = ++battleEnterSeq;
    const launch = (): void => {
      if (seq !== battleEnterSeq) {
        return;
      }
      activeCampaignId = null;
      practice = false;
      activeBotGearList = plan.botGearList ?? [];
      activeBotMountList = plan.botMounts ?? [];
      if (!metaStore.isHeroUnlocked(player.hero)) {
        control.setHero(player, firstUnlockedHero());
      }
      const plannedBots =
        plan.botHeroes && plan.botHeroes.length > 0
          ? plan.botHeroes
          : [plan.allyHero, plan.blue1Hero, plan.blue2Hero];
      const matchHeroes: HeroId[] = [
        player.hero,
        ...plannedBots,
        ...(plan.kofRedLineup ?? []),
        ...(plan.kofBlueLineup ?? []),
      ];
      const arenaIdx = metaStore.currentArena().index;
      const pMountPreload = metaStore.getHeroMountMods(player.hero);
      if (pMountPreload) {
        matchHeroes.push(pMountPreload.spriteHeroId);
      }
      for (const bm of activeBotMountList) {
        const bMod = compileMountModifiers(bm, arenaIdx);
        if (bMod) {
          matchHeroes.push(bMod.spriteHeroId);
        }
      }
      void ensureHeroRiderPacks(matchHeroes);
      if (isKofDuelMode(plan.mode) && plan.kofRedLineup) {
        savedPvpHero = metaStore.isHeroUnlocked(player.hero) ? player.hero : firstUnlockedHero();
        match.setKofLineups(plan.kofRedLineup, plan.kofBlueLineup);
      }
      applyMatchMode(plan.mode, false, plannedBots);
      if (isKofDuelMode(plan.mode) && plan.kofRedLineup) {
        match.setKofLineups(plan.kofRedLineup, plan.kofBlueLineup);
      }
      lobby.hide();
      setAppScene('battle');
      restart(true);
    };
    if (isModeModuleReady(plan.mode) && !isIronRoyaleMode(plan.mode) && !isIronRallyMode(plan.mode)) {
      launch();
      return;
    }
    void ensureModeBundleReady(plan.mode).then(launch);
  };

  startMatchmaking = (choice = metaStore.getState().preferredMode): void => {
    if (!metaStore.isPvpUnlocked()) {
      help.close();
      settings.close();
      setAppScene('lobby');
      lobby.show('campaign');
      return;
    }
    const safeChoice: LobbyModeChoice = metaStore.isPvpChoiceUnlocked(choice) ? choice : 'arenaBrawl';
    if (
      safeChoice === 'ironRoyale' ||
      safeChoice === 'ironRally' ||
      safeChoice === 'royalPinball' ||
      safeChoice === 'ringTilt'
    ) {
      void ensureModeBundleReady(safeChoice);
    }
    if (!metaStore.isHeroUnlocked(player.hero)) {
      control.setHero(player, firstUnlockedHero());
    }
    const kofLineup = metaStore.getKofLineup(player.hero);
    const preloadHeroes: HeroId[] = [player.hero, ...kofLineup];
    for (const h of [player.hero, ...kofLineup]) {
      const mMod = metaStore.getHeroMountMods(h);
      if (mMod) {
        preloadHeroes.push(mMod.spriteHeroId);
      }
    }
    void ensureHeroRiderPacks(preloadHeroes);
    activeCampaignId = null;
    help.close();
    settings.close();
    lobby.hide();
    setAppScene('matching');
    const mState = metaStore.getState();
    matchmaking.start({
      modeChoice: safeChoice,
      playerHero: player.hero,
      playerTrophies: mState.trophies,
      playerTitle: mState.equippedTitle,
      playerGear: metaStore.getHeroGearList(player.hero),
      playerMount: metaStore.getHeroEffectiveMount(player.hero).mount,
      kofRedLineup: kofLineup,
      onReady: (plan) => enterBattleWithPlan(plan),
      onCancel: () => returnToLobby(),
    });
  };

  returnToLobby = (): void => {
    battleEnterSeq += 1;
    matchmaking.cancel();
    help.close();
    settings.close();
    practice = false;
    const wasTutorial = isTutorialMode(matchMode);
    const wasCampaign = (isPveMode(matchMode) && !wasTutorial) || activeCampaignId !== null;
    activeCampaignId = null;
    if (wasTutorial || wasCampaign) {
      const restoreHero = metaStore.isHeroUnlocked(savedPvpHero) ? savedPvpHero : firstUnlockedHero();
      savedPvpHero = restoreHero;
      const restoreMode = isModeModuleReady(savedPvpMode) ? savedPvpMode : 'arenaBrawl';
      applyMatchMode(restoreMode, false);
      control.setHero(player, restoreHero);
    } else if (!metaStore.isHeroUnlocked(player.hero)) {
      const restoreHero = metaStore.isHeroUnlocked(savedPvpHero) ? savedPvpHero : firstUnlockedHero();
      savedPvpHero = restoreHero;
      control.setHero(player, restoreHero);
    }
    setAppScene('lobby');
    restart();
    resultPanel.sync(match.snapshot());
    lobby.show(
      wasCampaign ? 'campaign' : wasTutorial ? (metaStore.isPvpUnlocked() ? 'play' : 'campaign') : undefined,
    );
  };

  // 初始不强制进入新手引导，直接进入皇家比武主大厅（顶栏新手引导带明显指向提示与 New 标记，玩家可自选引导或直接 PvP）
  setAppScene('lobby');
  lobby.show('play');

  const trySkipOpening = (): void => {
    if (appScene !== 'battle') {
      return;
    }
    if (settings.isOpen() || help.isOpen()) {
      return;
    }
    match.skipOpening();
  };

  window.addEventListener('keydown', (ev) => {
    combatAudio.unlock();
    if (appScene === 'battle' && !settings.isOpen() && !help.isOpen() && match.isRoyaleSlowMo()) {
      const k = ev.key.toLowerCase();
      if (k === 'q' || k === ' ') {
        ev.preventDefault();
        match.chooseRoyaleDraft(0);
        return;
      }
      if (k === 'e') {
        ev.preventDefault();
        match.chooseRoyaleDraft(1);
        return;
      }
      if (k === 'r') {
        ev.preventDefault();
        match.chooseRoyaleDraft(2);
        return;
      }
    }
    if (ev.key !== 'Escape') {
      return;
    }
    if (appScene !== 'battle') {
      return;
    }
    if (settings.isOpen() || help.isOpen()) {
      return;
    }
    if (match.snapshot().phase !== 'countdown') {
      return;
    }
    ev.preventDefault();
    trySkipOpening();
  });
  window.addEventListener('pointerdown', (ev) => {
    combatAudio.unlock();
    if (appScene !== 'battle') {
      return;
    }
    if (isAimUiTarget(ev.target)) {
      return;
    }
    if (settings.isOpen() || help.isOpen()) {
      return;
    }
    if (ev.target !== app.canvas && ev.target !== host) {
      return;
    }
    if (match.snapshot().phase !== 'countdown') {
      return;
    }
    trySkipOpening();
  });

  const prevStatus = new Map<number, { stun: boolean; silence: boolean; pin: boolean; ultFull: boolean }>();
  const prevSkillCds = new Map<number, [number, number, number, number]>();
  let audioMatchId = '';
  let prevPlayerInPlay = true;
  let prevRedGoals = 0;
  let prevBlueGoals = 0;
  let prevMidpoint: string = 'none';

  const trackUnitSkillAudio = (ball: BallBody, cds: readonly [number, number, number, number]): void => {
    const prev = prevSkillCds.get(ball.id);
    if (prev && ball.inPlay) {
      for (let i = 0; i < 4; i += 1) {
        if (prev[i] <= 0.08 && cds[i] > 0.25) {
          combatAudio.playSkillCast(ball.hero, (i + 1) as 1 | 2 | 3 | 4, { x: ball.x, y: ball.y }, ball.id === player.id);
        }
      }
    }
    prevSkillCds.set(ball.id, [cds[0], cds[1], cds[2], cds[3]]);
  };

  const HERO_ULT_FLASH_COLOR: Record<HeroId, number> = {
    hook: 0xffd166,
    ring: 0x38bdf8,
    chain: 0x4ade80,
    nail: 0xfb923c,
    arc: 0xa855f7,
    well: 0xf59e0b,
    mirror: 0xe2e8f0,
    quake: 0xf97316,
    gale: 0x2dd4bf,
    prism: 0x67e8f9,
  };

  app.ticker.add((ticker) => {
    const rawDt = ticker.deltaMS / 1000;
    if (appScene !== 'battle') {
      combatAudio.syncBattleState({
        inBattle: false,
        lobbyMusic: true,
        phase: 'countdown',
        timeLeft: 0,
        suddenDeath: false,
      });
      combatAudio.tickWarhorseFoley({ dt: rawDt, active: false, speed: 0 });
      impactOverlay.sync(0, 0, 0, 0, 0);
      battleScars.root.visible = false;
      ultCutin.clear();
      prevSkillCds.clear();
      audioMatchId = '';
      liveWorldTransform = transform;
      poloView.under.visible = false;
      poloView.over.visible = false;
      bombTagView.under.visible = false;
      bombTagView.over.visible = false;
      if (pinballTableView) {
        pinballTableView.under.visible = false;
        pinballTableView.over.visible = false;
      }
      if (ringTiltView) {
        ringTiltView.under.visible = false;
        ringTiltView.over.visible = false;
      }
      if (pveStageView) {
        pveStageView.under.visible = false;
        pveStageView.over.visible = false;
      }
      if (royaleLootView) {
        royaleLootView.under.visible = false;
        royaleLootView.over.visible = false;
      }
      if (rallyTrackView) {
        rallyTrackView.under.visible = false;
        rallyTrackView.over.visible = false;
      }
      royaleDraftHud?.sync(null, false);
      knockoutSpectacle.under.visible = false;
      knockoutSpectacle.over.visible = false;
      depth25d.under.visible = false;
      depth25d.over.visible = false;
      for (let i = 0; i < viewHandles.length; i += 1) {
        viewHandles[i].view.root.visible = false;
      }
      dioramaBackdrop.sync({
        screenW: app.screen.width,
        screenH: app.screen.height,
        mode: matchMode,
        tilt: 0,
        dt: rawDt,
        horizonY: 0,
      });
      dioramaExtrusion.setVisible(false);
      combatFloats.setProjector(null);
      battle25dCompositor.restoreFlatWorld({
        world,
        ballsLayer,
        ballsOrigIndex: ballsLayerOrigIndex,
        knightRoots: viewHandles.map((h) => h.view.root),
        combatFloatsRoot: combatFloats.root,
      });
      skillDemoSandbox.tickAndRenderInLobby(rawDt, transform);
      applyWorldTransform(world, transform);
      battleRadarHud.sync(
        match.snapshot(),
        balls,
        player,
        {
          camX: 0,
          camY: 0,
          viewMinX: 0,
          viewMaxX: 0,
          viewMinY: 0,
          viewMaxY: 0,
          worldTransform: transform,
        },
        false,
      );
      arena.syncHold('none', false);
      arena.syncStalls([]);
      arena.syncMode('royalPolo');
      arena.syncInteract([], Math.min(rawDt, 0.05), null);
      pveHud.sync(match.snapshot(), false);
      tutorialHud.sync({
        snap: match.snapshot(),
        visible: false,
        aimingSlot: 0,
        isBraking: false,
      });
      return;
    }
    skillDemoSandbox.ensureBattleClean();
    poloView.under.visible = true;
    poloView.over.visible = true;
    bombTagView.under.visible = true;
    bombTagView.over.visible = true;
    if (pinballTableView) {
      pinballTableView.under.visible = true;
      pinballTableView.over.visible = true;
    }
    if (ringTiltView) {
      ringTiltView.under.visible = true;
      ringTiltView.over.visible = true;
    }
    knockoutSpectacle.under.visible = true;
    knockoutSpectacle.over.visible = true;
    depth25d.under.visible = true;
    depth25d.over.visible = true;
    for (let i = 0; i < viewHandles.length; i += 1) {
      viewHandles[i].view.root.visible = true;
    }
    match.tickRoyaleDraft(rawDt);
    const {
      simDt,
      shakeX,
      shakeY,
      zoomPunch,
      flashAlpha,
      flashColor,
      damageVignetteAlpha,
    } = combatFeel.tick(rawDt);
    const dt = match.isRoyaleSlowMo() ? simDt * ROYALE_DRAFT_TIME_SCALE : simDt;
    const snap = match.snapshot();
    if (snap.phase === 'playing' || snap.phase === 'overtime') {
      freezeCombatTechs();
    }
    const rawSample = bus.sample(player.x, player.y);
    const sample = applyMobileAimAssist(player, rawSample, control.getAimingSlot(), balls);
    if (dt > 0) {
      if (isTutorialMode(matchMode)) {
        consumeAimBreak(player);
      }
      const charging = snap.openingChargeRemain > 0;
      const stalled = snap.phase === 'countdown';
      const skillHits = charging
        ? control.tick(player, sample, dt, balls, { skills: false, steer: false })
        : stalled
          ? control.tick(player, sample, dt, balls, { skills: false, steer: true, stalled: true })
          : control.tick(player, sample, dt, balls);
      if (charging) {
        applyOpeningCharge(player, dt, snap.openingChargeRemain);
      }
      for (const { ai } of botHandles) {
        skillHits.push(
          ...ai.tick(dt, balls, snap.phase, snap.openingChargeRemain, isControlPointMode(matchMode), {
            potion: snap.potion,
            potionWarn: snap.potionWarn,
            poloBall: snap.poloBall,
            fireRing: snap.fireRing,
            altar: snap.altar,
            brawlOrbs: snap.arenaBrawl?.orbs,
            brawlPits: snap.arenaBrawl?.pits,
            royale: snap.ironRoyale
              ? {
                  stage: snap.ironRoyale.stage,
                  crates: snap.ironRoyale.crates,
                  orbs: snap.ironRoyale.orbs,
                  airdropWarns: snap.ironRoyale.airdropWarns,
                }
              : null,
            rally: snap.ironRally
              ? {
                  lavaPhase: snap.ironRally.lava.phase,
                  riders: snap.ironRally.riders,
                }
              : null,
            bombTag: match.bombTagBotContext(),
            ringTilt: match.ringTiltBotContext(),
            royalPinball: match.royalPinballBotContext(),
          }),
        );
      }
      const step = stepPhysics(balls, dt, {
        stalls: snap.stallsOn ? snap.stalls : [],
        pveGateX: match.pveGateBarrierX(),
        altarBell: snap.altar
          ? { x: snap.altar.x, y: snap.altar.y, radius: snap.altar.bellRadius }
          : null,
      });
      if (charging) {
        applyOpeningCharge(player, 0, snap.openingChargeRemain);
        for (const ball of balls) {
          if (ball !== player && !ball.pveRole) {
            applyOpeningCharge(ball, 0, snap.openingChargeRemain);
          }
        }
      }
      skillHits.push(...control.afterPhysics(player, dt, balls, step.wallHitIds.includes(player.id)));
      for (const { ball, ai } of botHandles) {
        skillHits.push(...ai.afterPhysics(dt, balls, step.wallHitIds.includes(ball.id)));
      }
      if (
        isTutorialMode(matchMode) &&
        snap.phase === 'playing' &&
        !control.getCaster().isHardBusy() &&
        !control.getCaster().isDisplacing() &&
        !control.isBraking()
      ) {
        control.capSkillCd(1, 0.8);
        control.capSkillCd(2, 0.8);
        control.capSkillCd(3, 0.8);
        control.capSkillCd(4, 0.8);
      }
      if (step.wallHitIds.includes(player.id)) {
        const pSpd = Math.hypot(player.vx, player.vy);
        if (pSpd > 3.2) {
          combatAudio.playWallBounce(pSpd > 6.5, { x: player.x, y: player.y });
          combatFeel.onWallBounce(pSpd > 6.5 ? 0.09 : 0.05);
          if (pSpd > 6.5) {
            battleScars.spawnWallDent(player.x, player.y, -player.vx, -player.vy);
          }
        }
      }
      const frameHits = [...step.hits, ...skillHits];
      match.tick(dt, frameHits, step.bellRamIds, step.wallHitIds, step.contactPairs);
      if (isKofDuelMode(matchMode) && control.getCaster().getHero() !== player.hero) {
        const keepHp = player.hp;
        const keepUlt = player.ultEnergy;
        const keepInv = player.invincibleRemain;
        control.setHero(player, player.hero);
        attachGearModsToBall(player, metaStore.getHeroGearMods(player.hero), {
          resetHp: false,
          applyStartUlt: false,
        });
        const nextMountMods = metaStore.getHeroMountMods(player.hero);
        attachMountModsToBall(player, nextMountMods);
        if (nextMountMods) {
          void ensureHeroRiderPacks([nextMountMods.spriteHeroId]);
        }
        player.hp = Math.min(player.maxHp, keepHp);
        player.ultEnergy = keepUlt;
        player.invincibleRemain = keepInv;
        bus.reset();
        touchPad.releaseStick();
      }
      const extraHits = match.takeExtraHits();
      const potionHeals = match.takePotionHeals();
      const knockouts = match.takeKnockouts();
      const bountyFloats = match.takeBountyFloats();
      const shieldAbsorbs = takeShieldAbsorbs();
      const shieldGrants = takeHookShieldGrants();
      const hookPullTags = takeHookPullTags();
      const baseHits = [...frameHits, ...extraHits];
      const mountFrame = processMountCombatFrame(mountCombatField, balls, baseHits, dt, {
        stalled: snap.phase === 'countdown',
      });
      const allHits = [...baseHits, ...mountFrame.zoneHits];
      const gearFrame = processGearCombatFrame(balls, allHits, knockouts);
      combatStats.applyHits(frameHits);
      combatStats.applyHits(extraHits);
      if (mountFrame.zoneHits.length > 0) {
        combatStats.applyHits(mountFrame.zoneHits);
      }
      combatStats.applyHeals(step.heals);
      combatStats.applyHeals(gearFrame.heals);
      combatStats.applyKnockouts(knockouts);
      creditUltCombat(balls, allHits, step.heals);
      combatHitFx.spawnFromHits(allHits, balls);
      combatHitFx.spawnKnockouts(knockouts);
      battleScars.spawnFromHits(allHits, balls);
      battleScars.spawnFromKnockouts(knockouts);
      const streakTags = knockoutSpectacle.spawnFromKnockouts(
        knockouts,
        balls,
        match.snapshot().respawns,
      );
      for (const st of streakTags) {
        combatFloats.spawnTag(st.x, st.y, st.text, st.color, st.scaleMul, 1.32);
      }
      for (const gt of gearFrame.tags) {
        combatFloats.spawnTag(gt.x, gt.y, gt.text, gt.color, gt.scaleMul ?? 1.14, 1.28);
      }
      for (const mt of mountFrame.tags) {
        combatFloats.spawnTag(mt.x, mt.y, mt.text, mt.color, mt.scaleMul ?? 1.1, 1.22);
      }
      combatFeel.onCombatFrame(allHits, knockouts, balls, {
        playerId: player.id,
        listenerPos: { x: player.x, y: player.y },
        allowKoSlowMo:
          !isIronRallyMode(matchMode) && !isRoyalPinballMode(matchMode) && !isRingTiltMode(matchMode),
      });
      combatFeel.trackSpearReady(balls);
      combatAudio.playHits(allHits, balls, player.id);
      combatAudio.playKnockouts(knockouts, player.id, { x: player.x, y: player.y });
      const rallySounds = match.takeRallySoundEvents();
      const bombTagSounds = match.takeBombTagSoundEvents();
      const pinballSounds = match.takePinballSoundEvents();
      const ringTiltSounds = match.takeRingTiltSoundEvents();
      combatAudio.playRallyEvents(rallySounds);
      combatAudio.playBombTagEvents(bombTagSounds);
      combatAudio.playPinballEvents(pinballSounds);
      combatAudio.playRingTiltEvents(ringTiltSounds);
      if (rallySounds.includes('perfectStart')) {
        combatFeel.onImpactAccent('perfectStart', true);
      }
      if (bombTagSounds.includes('explode')) {
        combatFeel.onImpactAccent('bombExplode', true);
      }
      if (pinballSounds.some((ev) => ev.kind === 'jackpot' || ev.kind === 'feverStart')) {
        combatFeel.onImpactAccent('jackpot', true);
      }
      if (ringTiltSounds.includes('royalPass') || ringTiltSounds.includes('finaleStart')) {
        combatFeel.onImpactAccent('jackpot', true);
      }

      trackUnitSkillAudio(player, control.getSkillCds());
      for (const { ball, ai } of botHandles) {
        trackUnitSkillAudio(ball, ai.getCds());
      }

      for (const ball of balls) {
        const prev = prevStatus.get(ball.id) ?? { stun: false, silence: false, pin: false, ultFull: false };
        const stunNow = ball.inPlay && ball.stunRemain > 0.05;
        const silenceNow = ball.inPlay && ball.silenceRemain > 0.05;
        const pinNow = ball.inPlay && ball.pinRemain > 0.05;
        const ultFullNow = ball.ultEnergy >= 99.5;
        const isMe = ball.id === player.id;
        if (stunNow && !prev.stun) {
          combatFloats.spawnTag(ball.x, ball.y, '眩晕', 0xffd166);
          combatAudio.playCc('stun', { x: ball.x, y: ball.y }, isMe);
        } else if (silenceNow && !prev.silence) {
          combatFloats.spawnTag(ball.x, ball.y, '沉默', 0xc084fc);
          combatAudio.playCc('silence', { x: ball.x, y: ball.y }, isMe);
        } else if (pinNow && !prev.pin && !ball.pinLocked) {
          combatFloats.spawnTag(ball.x, ball.y, '定身', 0xf59e0b);
          combatAudio.playCc('pin', { x: ball.x, y: ball.y }, isMe);
        }
        if (isMe && ultFullNow && !prev.ultFull && ball.inPlay) {
          combatAudio.playUltReady();
        }
        if (prev.ultFull && ball.ultEnergy < 1 && ball.inPlay) {
          combatAudio.playUltCast(ball.hero, { x: ball.x, y: ball.y }, isMe);
          combatFeel.onUltCast({
            isPlayer: isMe,
            pos: { x: ball.x, y: ball.y },
            listenerPos: { x: player.x, y: player.y },
            color: HERO_ULT_FLASH_COLOR[ball.hero],
          });
          battleScars.spawnUltCrater(ball.x, ball.y, ball.hero);
          ultCutin.trigger({
            hero: ball.hero,
            isPlayer: isMe,
            isAlly: !isMe && ball.team === player.team,
            pos: { x: ball.x, y: ball.y },
            listenerPos: { x: player.x, y: player.y },
          });
          const ultTag = triggerGearOnUltCast(ball);
          if (ultTag) {
            combatFloats.spawnTag(ultTag.x, ultTag.y, ultTag.text, ultTag.color, ultTag.scaleMul ?? 1.15, 1.25);
          }
        }
        prevStatus.set(ball.id, { stun: stunNow, silence: silenceNow, pin: pinNow, ultFull: ultFullNow });
      }

      if (shieldAbsorbs.length > 0) {
        const s0 = shieldAbsorbs[0];
        const isMeAbsorb = s0.unitId === player.id;
        combatAudio.playShield('absorb', { x: s0.x, y: s0.y }, isMeAbsorb);
        if (isMeAbsorb) {
          combatFeel.onImpactAccent('parry', true);
        }
      }
      if (shieldGrants.length > 0) {
        const g0 = shieldGrants[0];
        combatAudio.playShield('gain', { x: g0.x, y: g0.y }, g0.unitId === player.id);
      }
      if (potionHeals.length > 0) {
        const p0 = potionHeals[0];
        combatAudio.playPickup('potion', { x: p0.x, y: p0.y }, p0.unitId === player.id);
      } else if (step.heals.length > 0) {
        const h0 = step.heals[0];
        combatAudio.playHeal({ x: h0.x, y: h0.y }, h0.unitId === player.id);
      }

      combatFloats.spawn([
        ...floatsFromHits(allHits, balls),
        ...takeHealFloats([...step.heals, ...potionHeals, ...gearFrame.heals]),
        ...floatsFromShield([...shieldAbsorbs, ...shieldGrants]),
      ]);
      for (const bf of bountyFloats) {
        combatFloats.spawnTag(bf.x, bf.y, bf.text, bf.color, bf.scaleMul ?? 1.22, 1.38);
        if (bf.text.includes('金球') || bf.text.includes('战意')) {
          const isMega = bf.text.includes('大金球') || bf.text.includes('满') || bf.text.includes('40');
          const nearPlayer = Math.hypot(bf.x - player.x, bf.y - player.y) < 3.2;
          combatAudio.playPickup(isMega ? 'megaOrb' : 'orb', { x: bf.x, y: bf.y }, nearPlayer);
        } else if (bf.text.includes('灼')) {
          const nearPlayer = Math.hypot(bf.x - player.x, bf.y - player.y) < 3.2;
          combatAudio.playLavaSinge({ x: bf.x, y: bf.y }, nearPlayer);
        }
      }
      for (const pt of hookPullTags) {
        combatFloats.spawnTag(pt.x, pt.y, pt.text, pt.color, pt.scaleMul ?? 1.32, 1.35);
        combatAudio.playHookFarPull({ x: pt.x, y: pt.y }, true);
      }
      combatAudio.tickWarhorseFoley({
        dt,
        active: player.inPlay && (snap.phase === 'playing' || snap.phase === 'overtime') && !settings.isOpen(),
        speed: Math.hypot(player.vx, player.vy),
        airborne: player.airborneRemain > 0.05,
        braking: control.isBraking(),
        wallRebound: player.wallReboundReady && player.fineTuneRemain > 0.05,
      });
      hoofDust.sync(
        isPveMode(matchMode) ? balls.filter((b) => !b.pveRole || b.pveRole === 'scout') : balls,
        dt,
      );
      mountFxView.sync(mountCombatField, dt);
      battleScars.tick(dt);
      combatStatsPanel.sync(isPveMode(matchMode) ? [player] : balls, player.id);
    }
    combatHitFx.tick(rawDt);
    combatFloats.tick(rawDt);
    ultCutin.tick(rawDt);
    const next = match.snapshot();
    if (next.matchId !== audioMatchId) {
      audioMatchId = next.matchId;
      prevSkillCds.clear();
      prevPlayerInPlay = player.inPlay;
      prevRedGoals = next.redGoals ?? 0;
      prevBlueGoals = next.blueGoals ?? 0;
      prevMidpoint = next.midpoint;
    } else {
      const rg = next.redGoals ?? 0;
      const bg = next.blueGoals ?? 0;
      if (rg > prevRedGoals) {
        combatAudio.playModeEvent('goal', true);
        combatFeel.onImpactAccent('goal', true);
      } else if (bg > prevBlueGoals) {
        combatAudio.playModeEvent('goal', false);
        combatFeel.onImpactAccent('goal', false);
      }
      prevRedGoals = rg;
      prevBlueGoals = bg;
      if (next.midpoint !== prevMidpoint && next.midpoint !== 'none') {
        combatAudio.playModeEvent('midpoint', next.midpoint === 'red');
      }
      prevMidpoint = next.midpoint;
      if (!prevPlayerInPlay && player.inPlay && (next.phase === 'playing' || next.phase === 'overtime')) {
        combatAudio.playModeEvent('respawn', true);
      }
      prevPlayerInPlay = player.inPlay;
    }
    const climaxEvent = Boolean(
      next.matchPoint ||
        (next.kofDuel && (next.kofDuel.redDefeated >= 2 || next.kofDuel.blueDefeated >= 2)) ||
        (next.ironRally && (next.ironRally.playerLap >= next.ironRally.totalLaps || next.ironRally.graceActive)) ||
        (next.ironRoyale && (next.ironRoyale.stage === 'showdown' || next.ironRoyale.aliveCount <= 3)) ||
        next.royalPinball?.feverActive ||
        next.ringTilt?.finaleActive ||
        (next.bombTag && (next.bombTag.aliveCount <= 3 || next.bombTag.minFuseRemain <= 3)),
    );
    combatAudio.syncBattleState({
      inBattle: true,
      mode: next.mode,
      phase: next.phase,
      timeLeft: next.timeLeft,
      suddenDeath: next.suddenDeath,
      climaxEvent,
      paused: settings.isOpen(),
      winner: next.winner,
      playerWon: isBombTagMode(next.mode)
        ? (next.bombTag?.playerRank ?? next.playerRank ?? 8) <= 3
        : isRingTiltMode(next.mode)
          ? (next.ringTilt?.playerRank ?? next.playerRank ?? 4) <= 2
          : isRoyalPinballMode(next.mode)
            ? (next.royalPinball?.playerRank ?? next.playerRank ?? 4) <= 2
            : next.winner === 'red' || Boolean(next.pve?.cleared),
      matchId: next.matchId,
    });
    if (next.phase === 'playing' && next.ironRally?.playerWrongWay) {
      combatAudio.playRallyEvent('wrongWay');
    }
    knockoutSpectacle.tick(balls, next.respawns, rawDt);
    const camSnap = battleCamera.step({
      mode: next.mode,
      player,
      balls,
      baseTransform: transform,
      dt: rawDt,
      shakeX,
      shakeY,
      zoomPunch,
    });
    liveWorldTransform = camSnap.worldTransform;
    camera25d.setLargeMap(isLargeMapMode(next.mode));
    const tilt25d = camera25d.tick(rawDt);
    const params25d = camera25d.getParams(app.screen.width, app.screen.height);
    applyWorldTransform(world, liveWorldTransform);
    impactOverlay.sync(app.screen.width, app.screen.height, flashAlpha, flashColor, damageVignetteAlpha);
    refreshPcPointer();

    if (next.phase === 'playing' || next.phase === 'overtime') {
      freezeCombatTechs();
    }
    if (next.phase === 'result' && next.matchId && next.matchId !== settledMatchId) {
      if (isTutorialMode(next.mode)) {
        const firstTimeTutorial = !metaStore.getState().tutorialCompleted;
        metaStore.completeTutorial();
        lastTechReward = {
          practice: false,
          rank: null,
          note:
            firstTimeTutorial && !metaStore.isPveUnlocked()
              ? '★ 新骑授枪礼成！初始已解锁【钩刺】与 PvP「破阵擂台」，完成 1 局「破阵擂台」（不论胜负）即可开启「英雄战役」与「皇家马球」'
              : '★ 新骑授枪礼成！已重温快捷键 1-5 与鼠标瞄准释放，可返回主大厅出战',
        };
        settledMatchId = next.matchId;
      } else if (isPveMode(next.mode) && next.pve) {
        const pveCleared = next.winner === 'red' || next.pve.cleared;
        const chIdx = CAMPAIGN_CHAPTERS.findIndex((c) => c.id === next.pve!.chapterId);
        const nextCh = chIdx >= 0 ? CAMPAIGN_CHAPTERS[chIdx + 1] : undefined;
        const nextWasUnlocked = nextCh ? metaStore.isChapterUnlocked(nextCh.id) : false;
        const pveTotals = combatStats.totalsOf(player.id);
        const pveRec = metaStore.recordPveRun({
          matchId: next.matchId,
          chapterId: next.pve.chapterId,
          cleared: pveCleared,
          grade: next.pve.grade,
          elapsedSec: next.elapsedSec,
          urgentCompleted: Boolean(next.pve.urgent?.completed),
          hero: next.pve.hero,
          kills: next.pve.kills,
          damage: pveTotals.damage,
        });
        if (pveRec.newlyUnlockedHero && (pveRec.newlyUnlockedPvp || !metaStore.isHeroUnlocked(savedPvpHero))) {
          savedPvpHero = pveRec.newlyUnlockedHero;
          saveLastHeroId(savedPvpHero);
        }
        const nextJustUnlocked =
          pveCleared && Boolean(nextCh) && !nextWasUnlocked && metaStore.isChapterUnlocked(nextCh!.id);
        const clearParts: string[] = [];
        if (pveRec.newlyUnlockedHero) {
          clearParts.push(
            pveRec.newlyUnlockedPvp
              ? `★ 首通解锁骑士【${heroZh(pveRec.newlyUnlockedHero)}】并开启 PvP「破阵擂台」玩法！`
              : `★ 首通解锁新骑士【${heroZh(pveRec.newlyUnlockedHero)}】！`,
          );
        } else {
          clearParts.push('破关战绩已记入英雄战役卷宗');
        }
        if (nextJustUnlocked && nextCh) {
          clearParts.push(`已开启${nextCh.chapterNum}「${nextCh.title}」挑战`);
        }
        clearParts.push('皇冠宝箱 +1');
        lastTechReward = {
          practice: false,
          rank: null,
          lootDraft: pveRec.lootDraft ?? null,
          mountBonus: pveRec.mountBonus ?? null,
          note: pveCleared ? clearParts.join(' · ') : '闯关未竟，重整旗鼓再战敌营（不扣排位荣耀杯）',
        };
        settledMatchId = next.matchId;
      } else {
        const scoreText = isRoyalPinballMode(next.mode)
          ? `第${next.royalPinball?.playerRank ?? 1}名 · ${(next.royalPinball?.score ?? 0).toLocaleString()}分 (${next.royalPinball?.grade ?? 'C'})`
          : isRingTiltMode(next.mode)
            ? `第${next.ringTilt?.playerRank ?? 1}名 (${next.ringTilt?.playerScore ?? 0}分)`
            : isBombTagMode(next.mode)
          ? `第${next.playerRank ?? next.bombTag?.playerRank ?? 8}名 · 甩锅 ${next.bombTag?.playerPassCount ?? 0} 次`
          : isIronRallyMode(next.mode)
            ? `第${next.playerRank ?? 1}名 (${next.ironRally?.playerLap ?? 1}/${next.ironRally?.totalLaps ?? 3}圈)`
            : isLargeMapMode(next.mode)
              ? `第${next.playerRank ?? 1}名 (${next.redScore}分)`
              : next.mode === 'eightKill' || next.mode === 'arenaBrawl' || next.mode === 'kofDuel'
                ? `${next.redKills}:${next.blueKills}`
                : next.mode === 'royalPolo'
                  ? `${next.redGoals ?? 0}:${next.blueGoals ?? 0}`
                  : `${next.redScore}%:${next.blueScore}%`;
        const settledHero = isKofDuelMode(next.mode)
          ? metaStore.isHeroUnlocked(next.kofDuel?.redLineup[0] ?? savedPvpHero)
            ? (next.kofDuel?.redLineup[0] ?? savedPvpHero)
            : savedPvpHero
          : player.hero;
        const rows = combatStats.tableSnapshot(
          balls.filter((b) => !b.pveRole),
          player.id,
        );
        const selfRow = rows.find((r) => r.isMe);
        const selfTotals = combatStats.totalsOf(player.id);
        const prevStreak = metaStore.getState().winStreak;
        let featReason = '';
        if (
          isRoyalPinballMode(next.mode) &&
          ((next.royalPinball?.playerRank ?? 4) === 1 || (next.royalPinball?.score ?? 0) >= 16000)
        ) {
          featReason =
            (next.royalPinball?.playerRank ?? 4) === 1
              ? `弹珠夺魁 · ${next.royalPinball?.grade ?? 'S'} 级`
              : `弹珠 ${next.royalPinball?.grade ?? 'S'} 级高分`;
        } else if (
          isRingTiltMode(next.mode) &&
          ((next.ringTilt?.playerRank ?? 4) === 1 || (next.ringTilt?.playerDriftTilts ?? 0) >= 2)
        ) {
          featReason =
            (next.ringTilt?.playerRank ?? 4) === 1
              ? '皇家挑金环夺魁'
              : `侧滑甩枪 ${next.ringTilt?.playerDriftTilts ?? 0} 次`;
        } else if (selfRow && selfRow.kills >= 3) {
          featReason = `单局 ${selfRow.kills} 破`;
        } else if (next.mode === 'royalPolo' && (next.redGoals ?? 0) >= 2) {
          featReason = '马球梅开二度';
        } else if (
          isBombTagMode(next.mode) &&
          (next.playerRank === 1 || (next.bombTag?.playerClutchCount ?? 0) >= 2)
        ) {
          featReason =
            next.playerRank === 1
              ? '炙弹传劫夺魁'
              : `惊险甩锅 ${next.bombTag?.playerClutchCount ?? 0} 次`;
        } else if (isLargeMapMode(next.mode) && next.playerRank === 1) {
          featReason = '大地图夺魁';
        } else if (next.winner === 'red' && prevStreak >= 2) {
          featReason = `${prevStreak + 1} 连胜战勋`;
        } else if (next.winner === 'red' && selfRow?.isMvp) {
          featReason = '全场战功 MVP';
        }
        const rank = metaStore.recordMatch({
          matchId: next.matchId,
          mode: next.mode,
          hero: settledHero,
          winner: next.winner,
          playerTeam: 'red',
          placement: next.playerRank,
          practice: next.practice,
          scoreText,
          highFeat: Boolean(featReason),
          featReason: featReason || undefined,
          kills: selfTotals.kills,
          damage: selfTotals.damage,
          deaths: selfTotals.deaths,
          isMvp: Boolean(selfRow?.isMvp),
        });
        let rallyRecord: ResultTechInfo['rallyRecord'] = null;
        if (isIronRallyMode(next.mode)) {
          const tel = match.getRallyPlayerTelemetry();
          if (next.practice) {
            const prevRec = metaStore.getRallyRecord();
            rallyRecord = {
              finishSec: tel.finishSec,
              bestLapSec: tel.bestLapSec,
              bestFinishSec: prevRec.bestFinishSec,
              bestEverLapSec: prevRec.bestLapSec,
              isNewFinishRecord: false,
              isNewLapRecord: false,
            };
          } else {
            const recRes = metaStore.recordRallyRun({
              finishSec: tel.finishSec,
              bestLapSec: tel.bestLapSec,
              hero: settledHero,
              ghost: tel.ghost,
            });
            rallyRecord = {
              finishSec: tel.finishSec,
              bestLapSec: tel.bestLapSec,
              bestFinishSec: recRes.record.bestFinishSec,
              bestEverLapSec: recRes.record.bestLapSec,
              isNewFinishRecord: recRes.isNewFinishRecord,
              isNewLapRecord: recRes.isNewLapRecord,
            };
          }
        }
        let pinballRecord: ResultTechInfo['pinballRecord'] = null;
        if (isRoyalPinballMode(next.mode)) {
          const pbTel = match.getPinballPlayerTelemetry();
          if (pbTel) {
            if (next.practice) {
              const prevRec = metaStore.getPinballRecord();
              pinballRecord = {
                bestScore: prevRec.bestScore,
                dailyBestScore: prevRec.dailySeed === pbTel.seedKey ? prevRec.dailyBestScore : 0,
                isNewBestScore: false,
                isNewDailyBest: false,
              };
            } else {
              const res = metaStore.recordPinballRun({
                score: pbTel.score,
                maxCombo: pbTel.maxCombo,
                hero: settledHero,
                seedKey: pbTel.seedKey,
                ghost: pbTel.ghost,
              });
              pinballRecord = {
                bestScore: res.record.bestScore,
                dailyBestScore: res.record.dailyBestScore,
                isNewBestScore: res.isNewBestScore,
                isNewDailyBest: res.isNewDailyBest,
              };
            }
          }
        }
        let ringTiltRecord: ResultTechInfo['ringTiltRecord'] = null;
        if (isRingTiltMode(next.mode)) {
          const rtTel = match.getRingTiltPlayerTelemetry();
          if (rtTel) {
            if (next.practice) {
              const prevRec = metaStore.getRingTiltRecord();
              ringTiltRecord = {
                bestScore: prevRec.bestScore,
                wins: prevRec.wins,
                championships: prevRec.championships,
                isNewBestScore: false,
              };
            } else {
              const res = metaStore.recordRingTiltRun({
                score: rtTel.score,
                maxStreak: rtTel.maxStreak,
                rank: rtTel.rank,
                hero: settledHero,
              });
              ringTiltRecord = {
                bestScore: res.record.bestScore,
                wins: res.record.wins,
                championships: res.record.championships,
                isNewBestScore: res.isNewBestScore,
              };
            }
          }
        }
        lastTechReward = {
          practice: next.practice,
          rank,
          lootDraft: rank.lootDraft ?? null,
          rallyRecord,
          pinballRecord,
          ringTiltRecord,
          mountBonus: rank.mountBonus ?? null,
        };
        if (rank.settled || rank.duplicate || rank.practice) {
          settledMatchId = next.matchId;
        }
      }
      lobbySync();
    }
    const aimingSlot = control.getAimingSlot();
    const skillCds = control.getSkillCds();
    const windup = control.getWindup();
    const aimHint = control.getAimHint();
    matchHud.sync(next, balls, player.id);
    battleRadarHud.sync(
      next,
      balls,
      player,
      camSnap,
      true,
      tilt25d > 1e-4 ? computeVisibleWorldTrapezoid(liveWorldTransform, params25d) : null,
    );
    royaleDraftHud?.sync(next.ironRoyale, next.phase !== 'result');
    pveHud.sync(next, true);
    tutorialHud.sync({
      snap: next,
      visible: true,
      aimingSlot,
      isBraking: control.isBraking(),
      canExit: true,
    });
    const resultStatsRows =
      next.phase === 'result' && !isTutorialMode(next.mode)
        ? combatStats.tableSnapshot(
            isPveMode(next.mode) ? [player] : balls.filter((b) => !b.pveRole),
            player.id,
          )
        : undefined;
    resultPanel.sync(next, lastTechReward, resultStatsRows);
    arena.syncHold(next.midpoint, next.midpointAfterglow, next.altar);
    arena.syncStalls(next.stalls);
    arena.syncMode(next.mode);
    arena.syncInteract(balls, dt, next.poloBall ?? null);
    poloView.syncMode(next.mode);
    poloView.sync(next.poloBall ?? null, next.poloBurst ?? null, dt);
    bombTagView.sync(next.bombTag ?? null, balls, dt);
    pinballTableView?.sync(next.royalPinball ?? null, balls, dt);
    ringTiltView?.sync(next.ringTilt ?? null, balls, dt);
    pveStageView?.sync(next.pve ?? null, balls, dt);
    royaleLootView?.sync(next.ironRoyale, balls, dt);
    rallyTrackView?.sync(next.ironRally, balls, dt);
    const ultBlocked =
      !player.inPlay ||
      next.skillsLocked ||
      skillsBlocked(player) ||
      control.getCaster().isHardBusy() ||
      convoyBlocksSkillRelease(player, 5);
    touchPad.sync({
      aimingSlot,
      skillCds,
      windupSlot: windup?.slot ?? 0,
      fineTuneOn: player.fineTuneRemain > 0,
      hero: player.hero,
      energy: player.ultEnergy,
      ultBlocked,
      stickEnabled: player.inPlay && next.phase !== 'result',
      tutorialSlot: isTutorialMode(next.mode) ? (next.pve?.tutorial?.keySlot ?? 0) : 0,
      passiveIcdRemain: player.passiveIcdRemain,
      passiveIcdTotal: player.passiveIcdTotal,
      passiveActiveRemain: player.passiveActiveRemain,
      passiveStacks: player.passiveStacks,
      magnetLocked: Boolean(sample.magnetTarget),
    });
    fields.sync(balls, {
      potion: next.potion,
      potionWarn: next.potionWarn,
      rift: next.rift,
      respawns: next.respawns,
      fireRing: next.fireRing,
      arenaBrawl: next.arenaBrawl,
    });
    hookSkillFx.sync(balls, dt);
    ringSkillFx.sync(balls, dt);
    chainSkillFx.sync(balls, dt);
    nailSkillFx.sync(balls, dt);
    arcSkillFx.sync(balls, dt);
    wellSkillFx.sync(balls, dt);
    mirrorSkillFx.sync(balls, dt);
    newHeroesFx.sync(balls, dt);
    aimPreview.sync(player, aimingSlot, sample, windup, aimHint);
    depth25d.sync({
      mode: next.mode,
      balls,
      camSnap,
      dt: rawDt,
      hurtFlashOf: (id) => combatFeel.hurtFlashOf(id),
      zOut: visualZMap,
    });

    if (tilt25d > 1e-4) {
      for (let i = 0; i < viewHandles.length; i += 1) {
        const item = viewHandles[i];
        const visualZ = visualZMap.get(item.ball.id) ?? 0;
        const p25 = projectLogicalToScreen(
          item.ball.x,
          item.ball.y,
          0,
          liveWorldTransform,
          params25d,
        );
        item.view.sync(item.ball, {
          charging: next.openingChargeRemain > 0,
          selfMark: item.ball.id === player.id,
          runDt: dt,
          hurtFlash: combatFeel.hurtFlashOf(item.ball.id),
          spearReady: combatFeel.spearReadyOf(item.ball.id),
          visualZ,
          view25d: {
            tilt: tilt25d,
            screenX: p25.x,
            screenY: p25.y,
            worldPxScale: liveWorldTransform.scale * p25.depthScale,
            ySquash: p25.ySquash,
          },
        });
      }
      combatFloats.setProjector((wx, wy, wz) => {
        const p = projectLogicalToScreen(wx, wy, wz, liveWorldTransform, params25d);
        return { x: p.x, y: p.y, scale: liveWorldTransform.scale * p.depthScale };
      });
      const horizonY = isLargeMapMode(next.mode)
        ? projectFlatToScreen(app.screen.width * 0.5, 0, 0, liveWorldTransform.scale, params25d).y
        : projectLogicalToScreen(
            (isLargeMapMode(next.mode) ? LARGE_MAP_WIDTH : MAP_WIDTH) * 0.5,
            0,
            1.05,
            liveWorldTransform,
            params25d,
          ).y;
      dioramaBackdrop.sync({
        screenW: app.screen.width,
        screenH: app.screen.height,
        mode: next.mode,
        tilt: tilt25d,
        dt: rawDt,
        horizonY,
      });
      dioramaExtrusion.sync({
        snap: next,
        transform: liveWorldTransform,
        params: params25d,
        dt: rawDt,
      });
      battle25dCompositor.composeFrame({
        app,
        world,
        worldTransform: liveWorldTransform,
        params: params25d,
        groundContainers: groundContainers25D,
        overContainers: overContainers25D,
        ballsLayer,
        knightEntries: viewHandles.map((h) => ({
          y: h.ball.y + (visualZMap.get(h.ball.id) ?? 0) * 1.5,
          root: h.view.root,
        })),
        combatFloatsRoot: combatFloats.root,
      });
    } else {
      dioramaBackdrop.sync({
        screenW: app.screen.width,
        screenH: app.screen.height,
        mode: next.mode,
        tilt: 0,
        dt: rawDt,
        horizonY: 0,
      });
      dioramaExtrusion.setVisible(false);
      combatFloats.setProjector(null);
      battle25dCompositor.restoreFlatWorld({
        world,
        ballsLayer,
        ballsOrigIndex: ballsLayerOrigIndex,
        knightRoots: viewHandles.map((h) => h.view.root),
        combatFloatsRoot: combatFloats.root,
      });
      ballsLayer.sortableChildren = true;
      for (let i = 0; i < viewHandles.length; i += 1) {
        const item = viewHandles[i];
        const visualZ = visualZMap.get(item.ball.id) ?? 0;
        item.view.root.zIndex = item.ball.y + visualZ * 2.5;
        item.view.sync(item.ball, {
          charging: next.openingChargeRemain > 0,
          selfMark: item.ball.id === player.id,
          runDt: dt,
          hurtFlash: combatFeel.hurtFlashOf(item.ball.id),
          spearReady: combatFeel.spearReadyOf(item.ball.id),
          visualZ,
          view25d: null,
        });
      }
      applyWorldTransform(world, liveWorldTransform);
    }
  });

  void bootLoader.finish().then(() => {
    if (runVerifies) {
      return;
    }
    window.setTimeout(() => {
      const unlocked = metaStore.unlockedHeroes();
      const restHeroes = HERO_IDS.filter((h) => h !== startHero);
      prewarmRemainingHeroRiderArts([...unlocked, ...restHeroes]);
      const restUiUrls = [
        ...restHeroes.map((hero) => heroAvatarUrl(hero)),
        ...restHeroes.map((hero) => heroStandeeUrl(hero)),
      ];
      prewarmImagesInBackground(restUiUrls, 2);
    }, 800);
  });
}

const initialBootLoader = createBootLoader();
boot(initialBootLoader).catch((err: unknown) => {
  console.error(err);
  const msg = err instanceof Error ? err.message : '未知初始化错误';
  initialBootLoader.fail(`启动初始化失败：${msg}`);
});
