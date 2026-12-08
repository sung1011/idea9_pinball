import { Application, Container } from 'pixi.js';
import { takeShieldAbsorbs } from './core/hpLoss';
import { isControlPointMode, isEightKill, isRoyalPoloMode, type MatchModeId } from './core/matchMode';
import { loadLastModeId, saveLastModeId } from './core/lastModeId';
import { createMatchRoster, createMatchSession, pickMatchRosterKits } from './core/matchSession';
import {
  setArenaPillarsEnabled,
  setEightKillPostsEnabled,
  setRoyalPoloPostsEnabled,
} from './core/wallBounce';
import type { BallBody } from './core/ballBody';
import { stepPhysics } from './core/physicsStep';
import { createSimpleBot } from './core/simpleBot';
import { verifyM2 } from './core/verifyM2';
import { verifyM3 } from './core/verifyM3';
import { verifyM35 } from './core/verifyM35';
import { verifyM4 } from './core/verifyM4';
import { verifyEightKill } from './core/verifyEightKill';
import { verifyRoyalPolo } from './core/verifyRoyalPolo';
import { verifyM5 } from './core/verifyM5';
import { verifyChain } from './core/verifyChain';
import { verifyArc } from './core/verifyArc';
import { verifyNail } from './core/verifyNail';
import { verifyRing } from './core/verifyRing';
import { verifyWell } from './core/verifyWell';
import { verifyMatchFieldReset } from './core/verifyMatchFieldReset';
import { verifyMirror } from './core/verifyMirror';
import { verifyHeroPick } from './core/verifyHeroPick';
import { verifyHudLayout } from './core/verifyHudLayout';
import { verifySkillCd } from './core/verifySkillCd';
import { verifySkillIcons } from './core/verifySkillIcons';
import { verifySkillTip } from './core/verifySkillTip';
import { verifyTouchAim } from './core/verifyTouchAim';
import { verifyUiTheme } from './core/verifyUiTheme';
import { verifyCombatFloat } from './core/verifyCombatFloat';
import { floatsFromHits, floatsFromShield, takeHealFloats } from './core/combatFloat';
import { createCombatStats } from './core/combatStats';
import { verifyCombatStats } from './core/verifyCombatStats';
import { verifySelfMark } from './core/verifySelfMark';
import { verifyFineTuneRing } from './core/verifyFineTuneRing';
import { verifyWorldViewLock } from './core/verifyWorldViewLock';
import { verifyRespawnHud } from './core/verifyRespawnHud';
import { verifyUlt } from './core/verifyUlt';
import { verifyRingUlt } from './core/verifyRingUlt';
import { verifyChainUlt } from './core/verifyChainUlt';
import { resetMatchFieldFx } from './core/matchFieldReset';
import { verifyAimStick } from './core/verifyAimStick';
import { verifyHookRider } from './core/verifyHookRider';
import { verifyHookRiderRun } from './core/verifyHookRiderRun';
import { verifyHoofDust } from './core/verifyHoofDust';
import { createHoofDustView } from './render/hoofDust';
import { verifyTechTree } from './core/verifyTechTree';
import { verifyGm } from './core/verifyGm';
import { verifyHelpCard } from './core/verifyHelpCard';
import { verifyUpdatePrompt } from './core/verifyUpdatePrompt';
import { verifyHookBrakeConvoy } from './core/verifyHookBrakeConvoy';
import { verifyHeroSilhouette } from './core/verifyHeroSilhouette';
import { verifyHookSkillFx } from './core/verifyHookSkillFx';
import { verifyRingSkillFx } from './core/verifyRingSkillFx';
import { verifyChainSkillFx } from './core/verifyChainSkillFx';
import { verifyNailSkillFx } from './core/verifyNailSkillFx';
import { verifyArcSkillFx } from './core/verifyArcSkillFx';
import { verifyWellSkillFx } from './core/verifyWellSkillFx';
import { verifyMirrorSkillFx } from './core/verifyMirrorSkillFx';
import { verifyHeroAppearances } from './core/verifyHeroAppearances';
import { verifyCombatVfx } from './core/verifyCombatVfx';
import { verifyCombatOverhaul } from './core/verifyCombatOverhaul';
import { createCombatAudio } from './audio/combatAudio';
import { creditUltCombat } from './core/ultEnergy';
import { type HeroId } from './heroes/heroIds';
import { clearLastHeroId, loadLastHeroId, saveLastHeroId } from './heroes/lastHeroId';
import { takeHookShieldGrants } from './core/hookShield';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot } from './core/techIds';
import { createTechStore, GM_TECH_POINT_GRANT } from './core/techSave';
import { createTechPanel } from './ui/techPanel';
import type { ResultTechInfo } from './ui/resultPanel';
import { createFieldOverlay } from './render/fieldOverlay';
import { bindDebugVelocity } from './debug/debugVelocity';
import { applyOpeningCharge } from './core/openingCharge';
import { createActionBus, isAimUiTarget } from './input/actionBus';
import { bindPcInput } from './input/pcInput';
import { createPlayerControl } from './input/playerControl';
import { createTouchPad } from './input/touchPad';
import { createAimPreview } from './render/aimPreview';
import { createArenaView } from './render/arenaView';
import { createBallView } from './render/ballView';
import { createPoloView } from './render/poloView';
import { loadHeroRiderArts } from './render/heroRiderArt';
import { loadHookRiderArt } from './render/hookRiderArt';
import { loadHookRiderRunArt } from './render/hookRiderRunArt';
import { createHookSkillFxView } from './render/hookSkillFxView';
import { createRingSkillFxView } from './render/ringSkillFxView';
import { createChainSkillFxView } from './render/chainSkillFxView';
import { createNailSkillFxView } from './render/nailSkillFxView';
import { createArcSkillFxView } from './render/arcSkillFxView';
import { createWellSkillFxView } from './render/wellSkillFxView';
import { createMirrorSkillFxView } from './render/mirrorSkillFxView';
import { createCombatFeel } from './render/combatFeel';
import { createCombatFloatView } from './render/combatFloatView';
import { createCombatHitFxView } from './render/combatHitFx';
import { createVisibleLockGate, createWorldViewSession, shiftWorldViewLayout } from './render/worldViewLock';
import { applyWorldTransform, type WorldTransform } from './render/worldTransform';
import { createCombatStatsPanel } from './ui/combatStatsPanel';
import { createHelpCard } from './ui/helpCard';
import { createMatchHud } from './ui/matchHud';
import { createResultPanel } from './ui/resultPanel';
import { createAppVersions, hardReload } from './ui/appVersion';
import { createSettingsPanel } from './ui/settingsPanel';
import { createUpdatePrompt } from './ui/updatePrompt';
import { bindLandscapeLock, whenLandscapeLockSettled } from './ui/lockLandscape';
import { applyStageVars, isStandaloneDisplay, readSafeInsets, readVisibleViewBox } from './ui/stageLayout';
import { applyUiTheme } from './ui/uiTheme';
import './style.css';

async function boot(): Promise<void> {
  verifyM2();
  verifyM3();
  verifyM35();
  verifyM4();
  verifyEightKill();
  verifyRoyalPolo();
  verifyM5();
  verifyRing();
  verifyRingUlt();
  verifyChain();
  verifyChainUlt();
  verifyNail();
  verifyArc();
  verifyWell();
  verifyMirror();
  verifyHeroPick();
  verifyHudLayout();
  verifySkillTip();
  verifySkillCd();
  verifySkillIcons();
  verifyTouchAim();
  verifyUiTheme();
  verifyCombatFloat();
  verifyCombatStats();
  verifySelfMark();
  verifyFineTuneRing();
  verifyWorldViewLock();
  verifyRespawnHud();
  verifyUlt();
  verifyAimStick();
  verifyHookRider();
  verifyHeroSilhouette();
  verifyHookSkillFx();
  verifyRingSkillFx();
  verifyChainSkillFx();
  verifyNailSkillFx();
  verifyArcSkillFx();
  verifyWellSkillFx();
  verifyMirrorSkillFx();
  verifyTechTree();
  verifyGm();
  verifyHelpCard();
  verifyUpdatePrompt();
  verifyHookBrakeConvoy();
  verifyMatchFieldReset();
  verifyHoofDust();
  verifyCombatVfx();
  verifyCombatOverhaul();
  document.documentElement.dataset.verifyBoot = 'ok';

  const host = document.querySelector<HTMLDivElement>('#app');
  if (!host) {
    throw new Error('未找到 #app');
  }
  applyUiTheme(host);

  const app = new Application();
  await app.init({
    resizeTo: host,
    background: 0x1d130c,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  });
  host.appendChild(app.canvas);
  await loadHookRiderArt();
  await loadHookRiderRunArt();
  verifyHookRiderRun();
  await loadHeroRiderArts();
  verifyHeroAppearances();
  document.documentElement.dataset.verifyHeroAppearances = 'ok';
  resetMatchFieldFx();

  const world = new Container();
  const arena = createArenaView();
  const poloView = createPoloView();
  world.addChild(arena.root);
  world.addChild(poloView.under);

  const techStore = createTechStore();
  let combatTechs: CombatTechSnapshot = EMPTY_COMBAT_TECHS;
  let techsFrozen = false;
  let practice = false;
  let settledMatchId = '';
  let lastTechReward: ResultTechInfo | null = null;
  const freezeCombatTechs = (): void => {
    if (techsFrozen) {
      return;
    }
    combatTechs = techStore.snapshot();
    techsFrozen = true;
  };
  const wantedHero = loadLastHeroId();
  const startHero = techStore.isHeroUnlocked(wantedHero) ? wantedHero : 'hook';
  const balls = createMatchRoster({ player: startHero });
  const player = balls.find((ball) => ball.team === 'red' && ball.teamSlot === 1) ?? balls[0];
  const ally = balls.find((ball) => ball.team === 'red' && ball.teamSlot === 2) ?? null;
  const botHandles = balls
    .filter((ball) => ball !== player)
    .map((ball) => ({ ball, ai: createSimpleBot(ball) }));
  let matchMode = loadLastModeId();
  const applyWorldRules = (mode: MatchModeId): void => {
    setArenaPillarsEnabled(isControlPointMode(mode));
    setEightKillPostsEnabled(isEightKill(mode));
    setRoyalPoloPostsEnabled(isRoyalPoloMode(mode));
    arena.syncMode(mode);
    poloView.syncMode(mode);
  };
  applyWorldRules(matchMode);
  const match = createMatchSession(balls, { mode: matchMode });
  poloView.sync(match.snapshot().poloBall ?? null, match.snapshot().poloBurst ?? null);
  const hoofDust = createHoofDustView();
  world.addChild(hoofDust.root);
  const hookSkillFx = createHookSkillFxView();
  const ringSkillFx = createRingSkillFxView();
  const chainSkillFx = createChainSkillFxView();
  const nailSkillFx = createNailSkillFxView();
  const arcSkillFx = createArcSkillFxView();
  const wellSkillFx = createWellSkillFxView();
  const mirrorSkillFx = createMirrorSkillFxView();
  world.addChild(hookSkillFx.under);
  world.addChild(ringSkillFx.under);
  world.addChild(chainSkillFx.under);
  world.addChild(nailSkillFx.under);
  world.addChild(arcSkillFx.under);
  world.addChild(wellSkillFx.under);
  world.addChild(mirrorSkillFx.under);
  world.addChild(poloView.over);
  const views = balls.map((ball) => createBallView(ball, { selfMark: ball.id === player.id }));
  for (const view of views) {
    world.addChild(view.root);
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
  const aimPreview = createAimPreview();
  world.addChild(aimPreview.root);
  const combatHitFx = createCombatHitFxView();
  world.addChild(combatHitFx.root);
  const combatFloats = createCombatFloatView();
  world.addChild(combatFloats.root);
  const combatFeel = createCombatFeel();
  const combatAudio = createCombatAudio();
  app.stage.addChild(world);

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

  const applyViewLayout = (enter: boolean): void => {
    syncHostCanvas();
    const box = readVisibleViewBox(host);
    const insets = readSafeInsets();
    const raw = enter ? worldView.enter(box.width, box.height, insets) : worldView.follow(box.width, box.height, insets);
    const layout = shiftWorldViewLayout(raw, box.x, box.y);
    transform = layout.transform;
    host.dataset.worldScale = String(layout.lock.scale);
    host.dataset.worldLocked = worldView.getLock() ? '1' : '0';
    host.dataset.worldVisibleW = String(box.width);
    host.dataset.worldVisibleH = String(box.height);
    applyStageVars(host, layout.stage, box.width, box.height);
    applyWorldTransform(world, transform);
  };

  let transform!: WorldTransform;
  applyViewLayout(true);

  let settleRaf = 0;
  const followView = (): void => {
    applyViewLayout(false);
    if (standalone && !worldView.getLock() && !settleRaf) {
      let pumps = 0;
      const pump = (): void => {
        settleRaf = 0;
        applyViewLayout(false);
        pumps += 1;
        if (standalone && !worldView.getLock() && pumps < 120) {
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
  window.screen.orientation?.addEventListener('change', followView);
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
    getTransform: () => transform,
    bus,
    getAimingSlot: () => control.getAimingSlot(),
  });

  let syncHeroUi = (): void => {};

  const applyPlayerHero = (hero: HeroId): void => {
    if (!practice && !techStore.isHeroUnlocked(hero)) {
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

  const applyBotKit = (ball: BallBody | null | undefined, hero: HeroId): void => {
    if (!ball || ball.hero === hero) {
      return;
    }
    const handle = botHandles.find((item) => item.ball === ball);
    handle?.ai.setHero(ball, hero);
  };

  const rollOpeningBots = (): void => {
    const kits = pickMatchRosterKits(player.hero);
    applyBotKit(ally, kits.ally);
    applyBotKit(
      balls.find((ball) => ball.team === 'blue' && ball.teamSlot === 1),
      kits.blue1,
    );
    applyBotKit(
      balls.find((ball) => ball.team === 'blue' && ball.teamSlot === 2),
      kits.blue2,
    );
  };

  let applyMatchMode = (_mode: MatchModeId): void => {};

  const combatStats = createCombatStats();
  const combatStatsPanel = createCombatStatsPanel(host, combatStats);
  combatStatsPanel.sync(balls, player.id);

  let settingsSetHero: (hero: HeroId) => void = () => {};
  let settingsSetMode: (mode: MatchModeId) => void = () => {};
  const matchHud = createMatchHud(host);
  matchHud.sync(match.snapshot(), balls, player.id);
  arena.syncStalls(match.snapshot().stalls);

  const restart = (): void => {
    techsFrozen = false;
    combatTechs = EMPTY_COMBAT_TECHS;
    settledMatchId = '';
    lastTechReward = null;
    if (!practice && !techStore.isHeroUnlocked(player.hero)) {
      control.setHero(player, 'hook');
      bus.reset();
    }
    rollOpeningBots();
    resetMatchFieldFx();
    combatHitFx.clear();
    combatFloats.clear();
    combatFeel.clear();
    hoofDust.clear();
    hookSkillFx.clear();
    poloView.clear();
    combatStats.reset();
    combatStatsPanel.sync(balls, player.id);
    match.setPractice(practice);
    match.reset();
    poloView.sync(match.snapshot().poloBall ?? null, match.snapshot().poloBurst ?? null);
    control.reset();
    bus.reset();
    touchPad.releaseStick();
    for (const { ai } of botHandles) {
      ai.reset();
    }
    syncHeroUi();
  };

  const resultPanel = createResultPanel(host, restart);
  resultPanel.sync(match.snapshot());

  let settingsClose = (): void => {};
  bindDebugVelocity({
    onReset: restart,
  });

  let techClose = (): void => {};
  let techOpen = (): void => {};
  let techIsOpen = (): boolean => false;
  const help = createHelpCard(host, { onOpen: () => { settingsClose(); techClose(); } });
  help.setMode(matchMode);
  applyMatchMode = (mode: MatchModeId): void => {
    if (mode === matchMode) {
      return;
    }
    matchMode = mode;
    saveLastModeId(mode);
    match.setMode(mode);
    applyWorldRules(mode);
    help.setMode(mode);
    settingsSetMode(mode);
    restart();
  };
  syncHeroUi = () => {
    help.setHero(player.hero);
    help.setMode(matchMode);
    settingsSetHero(player.hero);
    settingsSetMode(matchMode);
  };
  syncHeroUi();
  const appVersions = createAppVersions();
  createUpdatePrompt(host, appVersions);
  const settings = createSettingsPanel(host, {
    onOpen: () => {
      help.close();
      techClose();
    },
    onOpenHelp: () => help.open(),
    versions: appVersions,
    onRestart: () => {
      restart();
      settings.close();
    },
    onReload: hardReload,
    getHero: () => player.hero,
    onPickHero: applyPlayerHero,
    getMode: () => matchMode,
    onPickMode: (mode) => applyMatchMode(mode),
    getUnlockedHeroes: () => techStore.getState().unlockedHeroes,
    getPractice: () => practice,
    onPractice: () => {
      practice = true;
      restart();
    },
    onEndPractice: () => {
      practice = false;
      if (!techStore.isHeroUnlocked(player.hero)) {
        applyPlayerHero('hook');
      }
      restart();
    },
    onOpenTech: () => techOpen(),
    onGrantTechPoint: () => techStore.grantPoints(GM_TECH_POINT_GRANT).ok,
    onResetProgress: () => {
      const got = techStore.resetToNewSave();
      if (!got.ok) {
        return false;
      }
      practice = false;
      clearLastHeroId();
      restart();
      return true;
    },
  });
  settingsClose = settings.close;
  settingsSetHero = (hero) => settings.setHero(hero);
  settingsSetMode = (mode) => settings.setMode(mode);
  const tech = createTechPanel(host, {
    store: techStore,
    getPhase: () => match.snapshot().phase,
    getPractice: () => practice,
    onChanged: () => settings.setHero(player.hero),
    onOpen: () => {
      help.close();
      settings.close();
    },
  });
  techOpen = () => tech.open();
  techClose = () => tech.close();
  techIsOpen = () => tech.isOpen();

  const trySkipOpening = (): void => {
    if (settings.isOpen() || help.isOpen() || techIsOpen()) {
      return;
    }
    match.skipOpening();
  };

  window.addEventListener('keydown', (ev) => {
    combatAudio.unlock();
    if (ev.key !== 'Escape') {
      return;
    }
    if (settings.isOpen() || help.isOpen() || techIsOpen()) {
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
    if (isAimUiTarget(ev.target)) {
      return;
    }
    if (settings.isOpen() || help.isOpen() || techIsOpen()) {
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

  app.ticker.add((ticker) => {
    const rawDt = ticker.deltaMS / 1000;
    const { simDt, shakeX, shakeY } = combatFeel.tick(rawDt);
    world.position.set(
      transform.offsetX + shakeX * transform.scale,
      transform.offsetY + shakeY * transform.scale,
    );
    const dt = simDt;
    const snap = match.snapshot();
    if (snap.phase === 'playing' || snap.phase === 'overtime') {
      freezeCombatTechs();
    }
    const sample = bus.sample(player.x, player.y);
    if (dt > 0) {
      const charging = snap.openingChargeRemain > 0;
      const stalled = snap.phase === 'countdown';
      const skillHits = charging
        ? control.tick(player, sample, dt, balls, { skills: false, steer: false })
        : stalled
          ? control.tick(player, sample, dt, balls, { skills: false, steer: true })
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
          }),
        );
      }
      const step = stepPhysics(balls, dt, { stalls: snap.stallsOn ? snap.stalls : [] });
      if (charging) {
        applyOpeningCharge(player, 0, snap.openingChargeRemain);
        for (const ball of balls) {
          if (ball !== player) {
            applyOpeningCharge(ball, 0, snap.openingChargeRemain);
          }
        }
      }
      skillHits.push(...control.afterPhysics(player, dt, balls, step.wallHitIds.includes(player.id)));
      for (const { ball, ai } of botHandles) {
        skillHits.push(...ai.afterPhysics(dt, balls, step.wallHitIds.includes(ball.id)));
      }
      if (step.wallHitIds.includes(player.id)) {
        const pSpd = Math.hypot(player.vx, player.vy);
        if (pSpd > 3.2) {
          combatAudio.playWallBounce(pSpd > 6.5);
          combatFeel.onWallBounce(pSpd > 6.5 ? 0.09 : 0.05);
        }
      }
      const frameHits = [...step.hits, ...skillHits];
      match.tick(dt, frameHits);
      const extraHits = match.takeExtraHits();
      const potionHeals = match.takePotionHeals();
      const knockouts = match.takeKnockouts();
      combatStats.applyHits(frameHits);
      combatStats.applyHits(extraHits);
      combatStats.applyHeals(step.heals);
      const allHits = [...frameHits, ...extraHits];
      creditUltCombat(balls, allHits, step.heals);
      combatHitFx.spawnFromHits(allHits, balls);
      combatHitFx.spawnKnockouts(knockouts);
      combatFeel.onCombatFrame(allHits, knockouts, balls);
      combatFeel.trackSpearReady(balls);
      combatAudio.playHits(allHits, balls);
      combatAudio.playKnockouts(knockouts);

      for (const ball of balls) {
        const prev = prevStatus.get(ball.id) ?? { stun: false, silence: false, pin: false, ultFull: false };
        const stunNow = ball.inPlay && ball.stunRemain > 0.05;
        const silenceNow = ball.inPlay && ball.silenceRemain > 0.05;
        const pinNow = ball.inPlay && ball.pinRemain > 0.05;
        const ultFullNow = ball.ultEnergy >= 99.5;
        if (stunNow && !prev.stun) {
          combatFloats.spawnTag(ball.x, ball.y, '眩晕', 0xffd166);
        } else if (silenceNow && !prev.silence) {
          combatFloats.spawnTag(ball.x, ball.y, '沉默', 0xc084fc);
        } else if (pinNow && !prev.pin) {
          combatFloats.spawnTag(ball.x, ball.y, '定身', 0xf59e0b);
        }
        if (prev.ultFull && ball.ultEnergy < 1 && ball.inPlay) {
          combatAudio.playUltCast();
        }
        prevStatus.set(ball.id, { stun: stunNow, silence: silenceNow, pin: pinNow, ultFull: ultFullNow });
      }

      combatFloats.spawn([
        ...floatsFromHits(allHits, balls),
        ...takeHealFloats([...step.heals, ...potionHeals]),
        ...floatsFromShield([...takeShieldAbsorbs(), ...takeHookShieldGrants()]),
      ]);
      hoofDust.sync(balls, dt);
      combatStatsPanel.sync(balls, player.id);
    }
    combatHitFx.tick(rawDt);
    combatFloats.tick(rawDt);
    const next = match.snapshot();
    if (next.phase === 'playing' || next.phase === 'overtime') {
      freezeCombatTechs();
    }
    if (next.phase === 'result' && next.matchId && next.matchId !== settledMatchId) {
      const grant = techStore.grantMatchReward({
        mode: next.mode,
        winner: next.winner,
        playerTeam: 'red',
        practice: next.practice,
        matchId: next.matchId,
      });
      lastTechReward = {
        practice: next.practice,
        granted: grant.granted,
        amount: grant.amount,
        balance: grant.balance,
        note: grant.note,
      };
      if (grant.granted || grant.duplicate || grant.note.includes('练习') || grant.note.includes('已结算')) {
        settledMatchId = next.matchId;
      }
    }
    const aimingSlot = control.getAimingSlot();
    const skillCds = control.getSkillCds();
    const windup = control.getWindup();
    const aimHint = control.getAimHint();
    matchHud.sync(next, balls, player.id);
    resultPanel.sync(next, lastTechReward);
    arena.syncHold(next.midpoint, next.midpointAfterglow);
    arena.syncStalls(next.stalls);
    arena.syncMode(next.mode);
    poloView.syncMode(next.mode);
    poloView.sync(next.poloBall ?? null, next.poloBurst ?? null, dt);
    touchPad.sync({
      aimingSlot,
      skillCds,
      windupSlot: windup?.slot ?? 0,
      fineTuneOn: player.fineTuneRemain > 0,
      hero: player.hero,
      energy: player.ultEnergy,
      stickEnabled: player.inPlay && next.phase !== 'result',
    });
    fields.sync(balls, {
      potion: next.potion,
      potionWarn: next.potionWarn,
      rift: next.rift,
      respawns: next.respawns,
    });
    hookSkillFx.sync(balls, dt);
    ringSkillFx.sync(balls, dt);
    chainSkillFx.sync(balls, dt);
    nailSkillFx.sync(balls, dt);
    arcSkillFx.sync(balls, dt);
    wellSkillFx.sync(balls, dt);
    mirrorSkillFx.sync(balls, dt);
    aimPreview.sync(player, aimingSlot, sample, windup, aimHint);
    for (let i = 0; i < balls.length; i += 1) {
      views[i].sync(balls[i], {
        charging: next.openingChargeRemain > 0,
        selfMark: balls[i].id === player.id,
        runDt: dt,
        hurtFlash: combatFeel.hurtFlashOf(balls[i].id),
        spearReady: combatFeel.spearReadyOf(balls[i].id),
      });
    }
  });
}

boot().catch((err: unknown) => {
  console.error(err);
});
