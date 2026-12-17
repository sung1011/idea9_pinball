import { IPHONE_LANDSCAPE_LOGICAL_HEIGHT, IPHONE_LANDSCAPE_LOGICAL_WIDTH, MAP_HEIGHT, MAP_WIDTH } from './constants';
import { heroActiveSlots } from '../heroes/heroArchetype';
import { HERO_IDS } from '../heroes/heroIds';
import { skillNames, ultName } from '../heroes/kitLabels';
import { createActionBus } from '../input/actionBus';
import { bindPcInput } from '../input/pcInput';
import { createTouchPad } from '../input/touchPad';
import { fitWorldToBox, screenToLogical } from '../render/worldTransform';
import type { AppVersions } from '../ui/appVersion';
import { createHelpCard } from '../ui/helpCard';
import { landscapeLockType, lockLandscape } from '../ui/lockLandscape';
import { createMatchHud } from '../ui/matchHud';
import { createBallBody } from './ballBody';
import { createCombatStats } from './combatStats';
import { createCombatStatsPanel } from '../ui/combatStatsPanel';
import { createSettingsPanel } from '../ui/settingsPanel';
import {
  ARENA_WALL_MARGIN,
  applyStageVars,
  clientToHostLocal,
  computeLandscapeStage,
  isPortraitViewport,
  type SafeInsets,
  type StageRect,
} from '../ui/stageLayout';
import type { MatchSnapshot } from './matchSession';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function dummySnap(partial: Partial<MatchSnapshot> = {}): MatchSnapshot {
  return {
    phase: 'playing',
    timeLeft: 187,
    suddenDeath: false,
    redScore: 15,
    blueScore: 30,
    redBreakScore: 15,
    blueBreakScore: 30,
    redHoldScore: 0,
    blueHoldScore: 0,
    elapsedSec: 53,
    finishReason: '',
    midpoint: 'none',
    winner: null,
    events: [],
    respawns: {},
    stallsOn: false,
    stalls: [],
    openingChargeRemain: 0,
    skillsLocked: false,
    mode: 'controlPoint',
    redKills: 0,
    blueKills: 0,
    potion: null,
    rift: null,
    matchId: '',
    practice: false,
    ...partial,
  };
}

function localBox(el: HTMLElement, host: HTMLElement): {
  left: number;
  top: number;
  right: number;
  bottom: number;
} {
  const a = el.getBoundingClientRect();
  const corners = [
    clientToHostLocal(host, a.left, a.top),
    clientToHostLocal(host, a.right, a.top),
    clientToHostLocal(host, a.left, a.bottom),
    clientToHostLocal(host, a.right, a.bottom),
  ];
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
}

function noRotate(el: HTMLElement): boolean {
  const transform = getComputedStyle(el).transform;
  return transform === 'none' || transform === 'matrix(1, 0, 0, 1, 0, 0)';
}

function overlaps(
  a: { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
): boolean {
  return a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
}

function dummyVersions(): AppVersions {
  return {
    getState: () => ({
      entries: [],
      grouped: [],
      history: [],
      installed: null,
      pending: [],
      flash: '',
    }),
    subscribe: () => () => {},
    refresh: async () => {},
    checkUpdate: async () => {},
    applyUpdate: async () => {},
    dispose: () => {},
  };
}

function assertWorldContain(stage: StageRect, viewW: number, viewH: number, insets: SafeInsets, label: string): void {
  assert(Math.abs(stage.width / stage.height - MAP_WIDTH / MAP_HEIGHT) < 1e-6, `${label}：舞台应保持世界比例、不拉伸`);
  const scale = stage.width / MAP_WIDTH;
  const padPx = ARENA_WALL_MARGIN * scale;
  const leftWall = stage.x - padPx;
  const rightWall = stage.x + stage.width + padPx;
  const topWall = stage.y - padPx;
  const bottomWall = stage.y + stage.height + padPx;
  const safeLeft = insets.left;
  const safeRight = viewW - insets.right;
  const safeTop = insets.top;
  const safeBottom = viewH - insets.bottom;

  assert(
    leftWall >= safeLeft - 1e-4 &&
      rightWall <= safeRight + 1e-4 &&
      topWall >= safeTop - 1e-4 &&
      bottomWall <= safeBottom + 1e-4,
    `${label}：contain 必须完整显示左右边墙、马厩与球门，不得裁出可用安全区`,
  );

  const fitsWidth = Math.abs(leftWall - safeLeft) < 1e-3 && Math.abs(rightWall - safeRight) < 1e-3;
  const fitsHeight = Math.abs(topWall - safeTop) < 1e-3 && Math.abs(bottomWall - safeBottom) < 1e-3;
  assert(fitsWidth || fitsHeight, `${label}：含墙总舞台至少有一轴应贴满安全区最大化视野`);
}

function assertCornerHud(
  host: HTMLElement,
  skills: HTMLElement,
  cluster: HTMLElement,
  helpFab: HTMLElement | null,
  settingsFab: HTMLElement | null,
  label: string,
  techFab: HTMLElement | null = null,
): void {
  const hostW = host.clientWidth;
  const hostH = host.clientHeight;
  const skillBox = localBox(skills, host);
  const clusterBox = localBox(cluster, host);
  const midX = hostW / 2;
  const midY = hostH / 2;
  assert(hostW - skillBox.right < 40, `${label}：技能扇区应贴视窗右下`);
  assert(hostH - skillBox.bottom < 44, `${label}：技能扇区应留在视窗右下安全区`);
  assert(skillBox.left > hostW * 0.55, `${label}：技能扇区应紧凑收拢在右下，不挡中场领地`);
  assert(skillBox.top > midY, `${label}：技能扇区应留在下半屏`);
  assert(clusterBox.top < 24, `${label}：比分胶囊应贴窗顶`);
  assert(Math.abs((clusterBox.left + clusterBox.right) / 2 - midX) < 24, `${label}：比分胶囊应顶中`);
  if (helpFab && settingsFab) {
    const helpBox = localBox(helpFab, host);
    const gearBox = localBox(settingsFab, host);
    assert(helpBox.left + 1 >= clusterBox.right, `${label}：? 不应叠顶中比分`);
    assert(gearBox.left + 1 >= helpBox.right, `${label}：齿轮不应叠 ?`);
    assert(Math.abs(helpBox.top - gearBox.top) < 2, `${label}：? 应与齿轮顶对齐`);
    assert(hostW - gearBox.right < 24, `${label}：齿轮应贴视窗右上`);
    if (techFab) {
      const techBox = localBox(techFab, host);
      assert(techBox.right <= helpBox.left + 1, `${label}：科应在 ? 左侧`);
      assert(Math.abs(techBox.top - gearBox.top) < 2, `${label}：科应与齿轮顶对齐`);
      assert(techBox.left + 1 >= clusterBox.right, `${label}：科不应叠顶中比分`);
    }
  }
}

function hasRotatePromptCopy(text: string): boolean {
  return /请横过来|请旋转设备|请旋转/.test(text);
}

/** 永远横屏全视野 contain：系统锁当前横屏侧；不对 #app 转 90°；完整呈现左右边墙与球门；HUD 叠四角。无转屏提示。 */
export function verifyHudLayout(): void {
  const none: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  const targetW = IPHONE_LANDSCAPE_LOGICAL_WIDTH;
  const targetH = IPHONE_LANDSCAPE_LOGICAL_HEIGHT;
  const target = computeLandscapeStage(targetW, targetH, none);
  assertWorldContain(target, targetW, targetH, none, 'HUD：iPhone 18 Pro Max 横屏');

  const macAir = computeLandscapeStage(1440, 900, none);
  assertWorldContain(macAir, 1440, 900, none, 'HUD：MacBook Air 13" 全屏 16:10');

  const macPro14 = computeLandscapeStage(1512, 982, none);
  assertWorldContain(macPro14, 1512, 982, none, 'HUD：MacBook Pro 14" 全屏 16:10');

  const macPro16 = computeLandscapeStage(1728, 1117, none);
  assertWorldContain(macPro16, 1728, 1117, none, 'HUD：MacBook Pro 16" 全屏 16:10');

  const landscape = computeLandscapeStage(1600, 900, none);
  assertWorldContain(landscape, 1600, 900, none, 'HUD：横窗 16:9');

  const sixteenNine = computeLandscapeStage(1280, 720, none);
  assertWorldContain(sixteenNine, 1280, 720, none, 'HUD：1280×720');

  const phoneLand = computeLandscapeStage(667, 375, none);
  assertWorldContain(phoneLand, 667, 375, none, 'HUD：横持');

  const pcWide = computeLandscapeStage(1920, 1080, none);
  assertWorldContain(pcWide, 1920, 1080, none, 'HUD：PC 宽窗');

  const square = computeLandscapeStage(800, 800, none);
  assertWorldContain(square, 800, 800, none, 'HUD：正方窗');

  const ultra = computeLandscapeStage(2560, 1080, none);
  assertWorldContain(ultra, 2560, 1080, none, 'HUD：超宽屏');

  const notchInsets: SafeInsets = { top: 0, right: 44, bottom: 0, left: 44 };
  const notch = computeLandscapeStage(1600, 900, notchInsets);
  assertWorldContain(notch, 1600, 900, notchInsets, 'HUD：刘海横窗');

  const xf = fitWorldToBox(macPro14.x, macPro14.y, macPro14.width, macPro14.height, MAP_WIDTH, MAP_HEIGHT);
  const mid = screenToLogical(1512 / 2, 982 / 2, xf);
  assert(
    Math.abs(mid.x - MAP_WIDTH / 2) < 0.05 && Math.abs(mid.y - MAP_HEIGHT / 2) < 0.05,
    'HUD：MacBook 全屏视口中点应对准世界中心',
  );
  const macLeftEdge = screenToLogical(0, 982 / 2, xf);
  const macRightEdge = screenToLogical(1512, 982 / 2, xf);
  assert(
    macLeftEdge.x <= -ARENA_WALL_MARGIN + 0.05 && macRightEdge.x >= MAP_WIDTH + ARENA_WALL_MARGIN - 0.05,
    'HUD：MacBook 全屏左右两侧必须完整看见外围边墙与球门',
  );
  const targetXf = fitWorldToBox(target.x, target.y, target.width, target.height, MAP_WIDTH, MAP_HEIGHT);
  const targetOrigin = screenToLogical(0, 0, targetXf);
  const targetFar = screenToLogical(targetW, targetH, targetXf);
  assert(targetOrigin.x <= -ARENA_WALL_MARGIN + 0.05 && targetOrigin.y <= -ARENA_WALL_MARGIN + 0.05, 'HUD：目标机左上完整包住外围边墙');
  assert(
    targetFar.x >= MAP_WIDTH + ARENA_WALL_MARGIN - 0.05 && targetFar.y >= MAP_HEIGHT + ARENA_WALL_MARGIN - 0.05,
    'HUD：目标机右下完整包住外围边墙，绝不裁掉战场两侧',
  );

  assert(isPortraitViewport(800, 1200) && !isPortraitViewport(1600, 900), 'HUD：竖/横判定');
  assert(landscapeLockType('landscape-secondary') === 'landscape-secondary', 'HUD：已在 secondary 应锁这一侧');
  assert(landscapeLockType('landscape-primary') === 'landscape-primary', 'HUD：已在 primary 应锁这一侧');
  assert(landscapeLockType('portrait-primary') === 'landscape-primary', 'HUD：竖持应锁 landscape-primary');
  assert(landscapeLockType(undefined) === 'landscape-primary', 'HUD：未知朝向应锁 landscape-primary');

  lockLandscape();

  const landProbe = document.createElement('div');
  landProbe.style.cssText = 'position:fixed;left:0;top:0;width:667px;height:375px';
  document.body.appendChild(landProbe);
  applyStageVars(landProbe, computeLandscapeStage(667, 375, none));
  assert(!landProbe.classList.contains('isForceLandscape'), 'HUD：横窗不应标 isForceLandscape');
  assert(!landProbe.style.transform, 'HUD：横窗宿主不应写画面变换');
  assert(noRotate(landProbe), 'HUD：横窗不对 #app 转 90°');
  landProbe.remove();

  const tallProbe = document.createElement('div');
  tallProbe.style.cssText = 'position:fixed;left:0;top:0;width:375px;height:667px';
  document.body.appendChild(tallProbe);
  applyStageVars(tallProbe, computeLandscapeStage(375, 667, none));
  assert(!tallProbe.classList.contains('isForceLandscape'), 'HUD：竖窗不应标 isForceLandscape');
  assert(!tallProbe.style.transform.includes('rotate'), 'HUD：竖窗宿主不应写 rotate');
  assert(noRotate(tallProbe), 'HUD：竖窗也不对 #app 转 90°，不另做可玩竖屏布局');
  assert(tallProbe.classList.contains('isPortrait') && !tallProbe.classList.contains('isLandscape'), 'HUD：竖窗只标 isPortrait');
  tallProbe.remove();

  const aimHost = document.createElement('div');
  aimHost.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:120px';
  const aimCanvas = document.createElement('canvas');
  aimCanvas.style.cssText = 'width:100%;height:100%;display:block';
  aimHost.appendChild(aimCanvas);
  document.body.appendChild(aimHost);
  const aimBus = createActionBus();
  const unbindAim = bindPcInput({
    canvas: aimCanvas,
    getTransform: () => ({ scale: 1, offsetX: 0, offsetY: 0 }),
    bus: aimBus,
    getAimingSlot: () => 0,
  });
  aimCanvas.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      buttons: 1,
      clientX: 160,
      clientY: 80,
    }),
  );
  const aimSample = aimBus.sample(0, 0);
  unbindAim();
  aimHost.remove();
  assert(
    Math.abs((aimSample.pointerX ?? 0) - 160) < 2 && Math.abs((aimSample.pointerY ?? 0) - 80) < 2,
    'HUD：瞄准应按 AABB 取本地坐标，不点左打右',
  );

  const plain = document.createElement('div');
  plain.style.cssText = 'position:fixed;left:40px;top:30px;width:100px;height:80px';
  document.body.appendChild(plain);
  const local = clientToHostLocal(plain, 60, 50);
  plain.remove();
  assert(Math.abs(local.x - 20) < 2 && Math.abs(local.y - 20) < 2, 'HUD：应按视口差值取本地坐标');

  const hudChrome =
    '--hud-pad:8px;--hud-fab:28px;--hud-fab-gap:4px;--hud-safe-top:0px;--hud-safe-right:0px;--hud-safe-bottom:0px;--hud-safe-left:0px';

  const host = document.createElement('div');
  const hud = createMatchHud(host);
  const pad = createTouchPad(host, createActionBus(), { forceStick: true });
  const statsUi = createCombatStatsPanel(host, createCombatStats());
  statsUi.sync([], 0);
  const cluster = host.querySelector<HTMLElement>('.matchHudCluster');
  const red = host.querySelector<HTMLElement>('.matchHudRed .matchHudScoreVal');
  const blue = host.querySelector<HTMLElement>('.matchHudBlue .matchHudScoreVal');
  const clock = host.querySelector<HTMLElement>('.matchHudClock');
  const skills = host.querySelector<HTMLElement>('.touchSkills');
  const skillBtns = [...host.querySelectorAll<HTMLButtonElement>('button.touchSkillBtn')];
  const cancelBtn = host.querySelector<HTMLButtonElement>('button.touchCancel');
  if (!cluster || !red || !blue || !clock || !skills || !cancelBtn) {
    throw new Error('HUD：应有顶中比分计时胶囊、技能键与取消键');
  }
  assert(!host.querySelector('.matchHudLeft'), 'HUD：左上不应再有玩法入口层');
  assert(!host.querySelector('select.matchHudMode'), 'HUD：左上不应再有玩法下拉');
  assert(!host.querySelector('.matchHudHeroRow'), 'HUD：左上不应再有我/队友下拉');
  assert(!host.querySelector('select.matchHudAllyHero'), 'HUD：不应再有队友选择');
  assert(!host.querySelector('select.matchHudHero'), 'HUD：局内不应再有自己英雄下拉');
  assert(!host.querySelector('.matchHudPill'), 'HUD：不应再有角落独立比分胶囊');
  assert(cluster.contains(red) && cluster.contains(clock) && cluster.contains(blue), 'HUD：红分/计时/蓝分应同在一颗胶囊');
  const sides = [...cluster.querySelectorAll('.matchHudSide')];
  assert(sides[0]?.classList.contains('matchHudRed') && sides[1]?.classList.contains('matchHudBlue'), 'HUD：胶囊顺序应为红 | 计时 | 蓝');
  assert(cluster.querySelectorAll('.matchHudMark').length === 2, 'HUD：红蓝两侧应有小队标');
  const ultBtn = host.querySelector<HTMLButtonElement>('button.touchUltBtn');
  const passiveBadge = host.querySelector<HTMLElement>('[data-passive-badge="1"]');
  assert(skillBtns.length === 3 && Boolean(passiveBadge), 'HUD：应为三主动技能键加独立被动徽章');
  assert(skillBtns.map((btn) => btn.dataset.slot).join('') === '123', 'HUD：钩刺主动键从左到右应为 1–3 规范槽');
  assert(!!ultBtn && ultBtn.dataset.slot === '5', 'HUD：右侧技能轮盘中心应为必杀键');
  assert(cancelBtn.textContent === '取消', 'HUD：取消键文案应为取消');
  assert(cancelBtn.hidden, 'HUD：未瞄准时取消键应隐藏');

  host.style.cssText = `position:relative;width:1600px;height:900px;${hudChrome}`;
  document.body.appendChild(host);
  const landStage = computeLandscapeStage(1600, 900, none);
  applyStageVars(host, landStage);
  const help = createHelpCard(host);
  let restarts = 0;
  let reloads = 0;
  const settings = createSettingsPanel(host, {
    onOpen: () => help.close(),
    onOpenHelp: () => help.open(),
    onRestart: () => {
      restarts += 1;
    },
    onReload: () => {
      reloads += 1;
    },
    onGrantTrophies: () => true,
    versions: dummyVersions(),
  });
  const helpFab = host.querySelector<HTMLButtonElement>('.helpFab');
  const settingsFab = host.querySelector<HTMLButtonElement>('.settingsFab');
  if (!helpFab || !settingsFab) {
    throw new Error('HUD：顶右应有 ? 与齿轮');
  }
  assert(!host.querySelector('.techFab'), 'HUD：顶右不应再有训练按钮');
  assert(helpFab.textContent === '?', 'HUD：说明钮应为 ?');
  const hostTransform = getComputedStyle(host).transform;
  helpFab.click();
  const helpOpenedByFab = help.isOpen();
  const helpCopy = host.querySelector('.helpCardBody')?.textContent ?? '';
  help.close();
  settings.open();
  assert(
    !host.querySelector('select.settingsModePick') &&
      !host.querySelector('.settingsModeRow') &&
      !host.querySelector('select.settingsHeroPick') &&
      !host.querySelector('.settingsHeroRow'),
    'HUD：设置常规页不再提供英雄与玩法选择',
  );
  const gmTab = [...host.querySelectorAll<HTMLElement>('.settingsTab')].find((el) => el.dataset.tab === 'gm');
  gmTab?.click();
  assert(!host.querySelector('[data-gm-grant="tech-plus-one"]'), 'HUD：GM 页不应再有训练点按钮');
  const gmTrophies = host.querySelector<HTMLButtonElement>('[data-gm-grant="trophies-plus"]');
  if (!gmTrophies) {
    throw new Error('HUD：GM 页应有荣耀杯 +100');
  }
  assert(gmTrophies.textContent === '荣耀杯 +100', 'HUD：GM 按钮文案应为荣耀杯 +100');
  const gmInit = host.querySelector<HTMLButtonElement>('[data-gm-reset="init"]');
  if (!gmInit) {
    throw new Error('HUD：GM 页应有初始化');
  }
  assert(gmInit.textContent === '初始化', 'HUD：GM 初始化文案');
  assert(!host.querySelector('input[aria-label="GM 调试"]'), 'HUD：GM 页不应再有调试开关');
  gmTrophies.click();
  const generalTab = [...host.querySelectorAll<HTMLElement>('.settingsTab')].find((el) => el.dataset.tab === 'general');
  generalTab?.click();
  const settingsHint = [...host.querySelectorAll('.settingsHint')].map((el) => el.textContent ?? '').join('\n');
  const generalBtns = [...host.querySelectorAll('button')].map((btn) => btn.textContent ?? '');
  assert(!generalBtns.some((text) => text.includes('重开本局')), 'HUD：常规页不应再有重开本局');
  assert(!generalBtns.includes('练习') && !generalBtns.includes('结束练习'), 'HUD：常规页不应再有练习入口');
  assert(!generalBtns.includes('训练'), 'HUD：常规页不应再有训练入口');
  const reloadBtn = [...host.querySelectorAll('button')].find((btn) => btn.textContent === '刷新游戏');
  assert(!!reloadBtn, 'HUD：设置常规应有刷新游戏');
  reloadBtn?.click();
  assert(reloads === 1 && restarts === 0, 'HUD：刷新游戏应硬刷新当前页，不重开本局、不清存档');
  const howTo = [...host.querySelectorAll('button')].find((btn) => btn.textContent === '怎么玩');
  howTo?.click();
  const helpOpenedBySettings = help.isOpen();
  const settingsClosedAfterHowTo = !settings.isOpen();
  help.close();
  assert(host.classList.contains('isLandscape') && !host.classList.contains('isPortrait'), 'HUD：横窗宿主应标 isLandscape');
  assertWorldContain(landStage, 1600, 900, none, 'HUD：横窗 16:9 舞台');
  assert(!host.querySelector('.rotatePrompt'), 'HUD：不应有转屏遮罩');
  assert(!hasRotatePromptCopy(helpCopy), 'HUD：说明卡不应写竖屏/转屏提示');
  assert(!hasRotatePromptCopy(settingsHint), 'HUD：设置页不应写竖屏/转屏提示');
  assert(!helpCopy.includes('左上可换自己或队友'), 'HUD：说明卡不应再写左上换自己/队友');
  assert(!helpCopy.includes('左上最上方可切'), 'HUD：说明卡不应再写左上切玩法');
  assert(!helpCopy.includes('GM H'), 'HUD：说明卡不应再写 GM H');
  assert(helpCopy.includes('骑士自动滑行') && helpCopy.includes('八杀：先到 8 杀获胜'), 'HUD：说明卡应为精简五条且缺省八杀');
  assert(!helpCopy.includes('练习可试用'), 'HUD：说明卡不应再写已删除的练习入口');
  assert(!helpCopy.includes('顶右「科」') && !helpCopy.includes('顶右「训」'), 'HUD：说明卡不应再写训练细则');
  assert(!settingsHint.includes('左上可换自己或队友'), 'HUD：常规页提示不应再写左上换队友');
  assert(settingsHint.includes('主大厅') && !settingsHint.includes('常规页「玩法」'), 'HUD：常规页提示应写主大厅切换入口');
  assertCornerHud(host, skills, cluster, helpFab, settingsFab, 'HUD：横窗');
  const skillsBox = localBox(skills, host);
  assert(
    skillsBox.right - skillsBox.left <= 260,
    `HUD：方案 A 扇形轮盘总宽应紧凑收拢在 260px 内（实际 ${(skillsBox.right - skillsBox.left).toFixed(1)}）`,
  );
  const skillSize = skillBtns[0].getBoundingClientRect();
  assert(skillSize.width >= 58 && skillSize.width <= 72, `HUD：扇弧常规技能键应达 58–72px（实际 ${skillSize.width}）`);
  assert(Math.abs(skillSize.width - skillSize.height) < 1, 'HUD：技能键应保持圆形');
  const ultSize = (ultBtn as HTMLButtonElement).getBoundingClientRect();
  assert(ultSize.width > skillSize.width && ultSize.width <= 88, `HUD：中心必杀键应大于普通技能键（实际 ${ultSize.width}）`);
  const allOrderedBtns: HTMLElement[] = [ultBtn as HTMLButtonElement, ...skillBtns];
  const allBtnBoxes = allOrderedBtns.map((el) => localBox(el, host));
  for (let i = 0; i < allBtnBoxes.length; i += 1) {
    const a = allBtnBoxes[i];
    const ax = (a.left + a.right) / 2;
    const ay = (a.top + a.bottom) / 2;
    const ar = (a.right - a.left) / 2;
    for (let j = i + 1; j < allBtnBoxes.length; j += 1) {
      const b = allBtnBoxes[j];
      const bx = (b.left + b.right) / 2;
      const by = (b.top + b.bottom) / 2;
      const br = (b.right - b.left) / 2;
      const edgeGap = Math.hypot(ax - bx, ay - by) - (ar + br);
      assert(edgeGap >= 8, `HUD：扇形轮盘第 ${i} 与第 ${j} 颗圆形按钮间距应 >= 8px（实际 ${edgeGap.toFixed(1)}）`);
    }
  }
  const ultCenterX = (allBtnBoxes[0].left + allBtnBoxes[0].right) / 2;
  const ultCenterY = (allBtnBoxes[0].top + allBtnBoxes[0].bottom) / 2;
  const s1CenterX = (allBtnBoxes[1].left + allBtnBoxes[1].right) / 2;
  const s2CenterY = (allBtnBoxes[2].top + allBtnBoxes[2].bottom) / 2;
  const s3CenterY = (allBtnBoxes[3].top + allBtnBoxes[3].bottom) / 2;
  assert(s1CenterX < ultCenterX - 60, 'HUD：1 技能应位于中心必杀左侧弧位');
  assert(s2CenterY < ultCenterY - 55 && s3CenterY < ultCenterY - 60, 'HUD：2/3 技能应拱起在中心必杀左上与正上方弧位');

  const skillLabels = [...skills.querySelectorAll<HTMLElement>('.touchSkillLabel')];
  assert(skillLabels.length === 4, 'HUD：必杀与三主动键都应有常驻技能名');
  assert(
    skillLabels.map((el) => el.dataset.slotLabel).join('') === '5123',
    'HUD：常驻技能名顺序应对应必杀与三主动技能槽',
  );
  assert(
    skillLabels.map((el) => el.textContent).join('|') === '无畏冲锋|钩矛|连刺|盾冲',
    'HUD：默认钩刺应常驻显示无畏冲锋与三主动技能全名',
  );
  for (const hero of HERO_IDS) {
    pad.sync({ aimingSlot: 0, skillCds: [0, 0, 0, 0], fineTuneOn: false, hero, energy: 100 });
    const allNames = skillNames(hero);
    const expected = [ultName(hero), ...heroActiveSlots(hero).map((s) => allNames[s - 1])];
    assert(
      skillLabels.every((el, idx) => el.textContent === expected[idx]),
      `HUD：切到 ${hero} 时必杀与三主动键应常驻显示对应技能名`,
    );
  }
  pad.sync({ aimingSlot: 0, skillCds: [0, 0, 0, 0], fineTuneOn: false, hero: 'hook', energy: 50 });
  skillBtns[0].classList.add('hasIcon');
  (ultBtn as HTMLButtonElement).classList.add('hasIcon');
  const restingLabelBoxes = skillLabels.map((el) => localBox(el, host));
  for (let i = 0; i < skillLabels.length; i += 1) {
    const labelCs = getComputedStyle(skillLabels[i]);
    assert(
      labelCs.display !== 'none' && Number(labelCs.opacity) > 0.9,
      'HUD：图标加载后内嵌技能名仍应常驻可见',
    );
    const lBox = restingLabelBoxes[i];
    const bBox = allBtnBoxes[i];
    const lMid = (lBox.left + lBox.right) / 2;
    const bMid = (bBox.left + bBox.right) / 2;
    assert(Math.abs(lMid - bMid) < 4, `HUD：第 ${i + 1} 颗按钮内嵌技能名应水平居中`);
    assert(
      lBox.top >= bBox.top && lBox.bottom <= bBox.bottom + 2,
      `HUD：第 ${i + 1} 颗内嵌技能名应贴合在按钮下沿内侧`,
    );
    for (let j = i + 1; j < restingLabelBoxes.length; j += 1) {
      assert(!overlaps(lBox, restingLabelBoxes[j]), 'HUD：各技能内嵌名不应互相重叠');
    }
  }
  const stick = host.querySelector<HTMLElement>('.touchStick');
  if (!stick) {
    throw new Error('HUD：左下应有瞄准摇杆');
  }
  const stickBox = localBox(stick, host);
  const skillsForStick = localBox(skills, host);
  const stickIdleOpacity = Number(getComputedStyle(stick).opacity);
  assert(stickBox.right - stickBox.left >= 96 && stickBox.right - stickBox.left <= 112, 'HUD：瞄准摇杆外径应约 96–112');
  assert(stickBox.left >= 24 && stickBox.left <= 64, 'HUD：瞄准摇杆应内收避开左边缘');
  assert(host.clientHeight - stickBox.bottom >= 48, 'HUD：瞄准摇杆应明显上移，为向下拉动预留充足安全余量');
  assert(stickIdleOpacity > 0.25 && stickIdleOpacity <= 0.72, `HUD：待机摇杆应视觉淡化（实际 opacity=${stickIdleOpacity}）`);
  assert(stickBox.right < host.clientWidth * 0.45, 'HUD：瞄准摇杆不应伸进中场');
  assert(!overlaps(stickBox, skillsForStick), 'HUD：瞄准摇杆不应叠右下技能');
  assert(stick.getAttribute('data-touch-control') === 'stick', 'HUD：摇杆点击应标 touch-control');
  pad.sync({
    aimingSlot: 2,
    skillCds: [0, 0, 0, 0],
    fineTuneOn: false,
  });
  assert(!cancelBtn.hidden, 'HUD：瞄准中应显示取消键');
  const cancelBox = localBox(cancelBtn, host);
  assert(cancelBox.bottom <= skillsBox.top - 4, 'HUD：红圈取消键应位于扇形技能轮盘上方，不遮挡按钮');
  assert(cancelBox.right <= host.clientWidth + 1, 'HUD：红圈取消键不应溢出右边缘');
  for (const bBox of allBtnBoxes) {
    assert(!overlaps(cancelBox, bBox), 'HUD：红圈取消键不应叠任何技能键');
  }
  const statsBoard = host.querySelector<HTMLElement>('.combatStatsPanel');
  const statsDock = host.querySelector<HTMLButtonElement>('.combatStatsDock');
  if (!statsBoard || !statsDock) {
    throw new Error('HUD：右上应有统计面板');
  }
  assert(statsBoard.hidden && !statsDock.hidden, 'HUD：统计面板默认收起');
  assert(statsUi.getTab() === 'damage', 'HUD：统计面板默认伤害页签');
  const skillBox = localBox(skills, host);
  const dockBox = localBox(statsDock, host);
  const gearBox = localBox(settingsFab, host);
  assert(dockBox.top >= gearBox.bottom + 4, 'HUD：统计侧边钮应位于右上齿轮下方');
  assert(dockBox.bottom <= skillBox.top - 2, 'HUD：统计侧边钮应在技能扇区上方');
  assert(!overlaps(dockBox, skillBox), 'HUD：统计侧边钮不应叠技能');
  assert(noRotate(statsDock), 'HUD：统计侧边钮无旋转');
  statsUi.expand();
  const statsBox = localBox(statsBoard, host);
  assert(statsBox.top >= gearBox.bottom + 4, 'HUD：展开统计面板应位于右上齿轮下方');
  assert(statsBox.bottom <= skillBox.top - 4, 'HUD：统计面板应在技能扇区上方');
  assert(statsBox.bottom <= cancelBox.top - 2, 'HUD：统计面板不应挡住取消键');
  assert(noRotate(statsBoard), 'HUD：统计面板无旋转');
  pad.sync({
    aimingSlot: 0,
    skillCds: [0, 0, 0, 0],
    fineTuneOn: false,
  });
  assert(cancelBtn.hidden, 'HUD：退出瞄准应隐藏取消键');
  assert(hostTransform === 'none', 'HUD：宿主 transform 无旋转');
  assert(noRotate(host) && noRotate(skills), 'HUD：技能无旋转');
  assert(helpOpenedByFab, 'HUD：点 ? 应打开同一份说明卡');
  assert(!!howTo, 'HUD：设置常规应仍有怎么玩');
  assert(helpOpenedBySettings && settingsClosedAfterHowTo, 'HUD：设置怎么玩应打开同一份说明卡');

  const assertSettingsFit = (viewW: number, viewH: number, label: string): void => {
    const fitHost = document.createElement('div');
    fitHost.style.cssText = `position:fixed;left:0;top:0;width:${viewW}px;height:${viewH}px;${hudChrome}`;
    document.body.appendChild(fitHost);
    applyStageVars(fitHost, computeLandscapeStage(viewW, viewH, none));
    const fitHud = createMatchHud(fitHost);
    createTouchPad(fitHost, createActionBus(), { forceStick: true });
    const fitSettings = createSettingsPanel(fitHost, {
      onRestart: () => {},
      onReload: () => {},
      getMode: () => 'eightKill',
      versions: dummyVersions(),
    });
    fitSettings.open();
    const panel = fitHost.querySelector<HTMLElement>('.settingsPanel');
    const wideBtn = fitHost.querySelector<HTMLButtonElement>('button.settingsWide');
    const overlay = fitHost.querySelector<HTMLElement>('.settingsOverlay');
    if (!panel || !wideBtn || !overlay) {
      fitHost.remove();
      throw new Error(`${label}：设置常规应有操作按钮`);
    }
    assert(
      !fitHost.querySelector('select.settingsModePick') && !fitHost.querySelector('select.settingsHeroPick'),
      `${label}：设置常规不应残留英雄或玩法下拉`,
    );
    const panelBox = localBox(panel, fitHost);
    const btnBox = localBox(wideBtn, fitHost);
    assert(panelBox.left >= -1 && panelBox.top >= -1, `${label}：设置面板不应溢出左上`);
    assert(panelBox.right <= viewW + 1 && panelBox.bottom <= viewH + 1, `${label}：设置面板不应溢出右下`);
    assert(btnBox.left >= panelBox.left && btnBox.right <= panelBox.right, `${label}：设置按钮不应溢出面板`);
    assert(btnBox.top >= panelBox.top && btnBox.bottom <= panelBox.bottom, `${label}：设置按钮应完整可见`);
    overlay.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    assert(!fitSettings.isOpen(), `${label}：点空白应关闭设置`);
    assert(!fitHost.querySelector('.matchHudLeft') && !fitHost.querySelector('select.matchHudMode'), `${label}：左上不应残留玩法入口`);
    fitHud.sync(dummySnap(), []);
    fitHost.remove();
  };
  assertSettingsFit(1920, 1080, 'HUD：1920×1080');
  assertSettingsFit(2340, 1080, 'HUD：2340×1080');

  const tallHost = document.createElement('div');
  tallHost.style.cssText = `position:fixed;left:0;top:0;width:375px;height:667px;${hudChrome}`;
  createMatchHud(tallHost);
  createTouchPad(tallHost, createActionBus());
  createHelpCard(tallHost);
  document.body.appendChild(tallHost);
  applyStageVars(tallHost, computeLandscapeStage(375, 667, none));
  assert(!tallHost.classList.contains('isForceLandscape'), 'HUD：窄高窗不应标 isForceLandscape');
  assert(noRotate(tallHost), 'HUD：窄高窗不对 #app 转 90°');
  assert(!tallHost.querySelector('.rotatePrompt'), 'HUD：窄高窗不应有转屏遮罩');
  assert(!hasRotatePromptCopy(tallHost.textContent ?? ''), 'HUD：窄高窗不应出现转屏文案');
  tallHost.remove();

  const shortLand = document.createElement('div');
  shortLand.style.cssText = `position:fixed;left:0;top:0;width:667px;height:375px;${hudChrome}`;
  const shortBus = createActionBus();
  createTouchPad(shortLand, shortBus);
  document.body.appendChild(shortLand);
  applyStageVars(shortLand, computeLandscapeStage(667, 375, none));
  assert(shortLand.classList.contains('isLandscape') && shortLand.classList.contains('isShortHud'), 'HUD：矮横窗应标 isLandscape + isShortHud');
  const shortBtns = [...shortLand.querySelectorAll<HTMLButtonElement>('.touchSkillBtn')];
  const shortUlt = shortLand.querySelector<HTMLButtonElement>('.touchUltBtn');
  const shortRow = shortLand.querySelector<HTMLElement>('.touchSkills');
  if (shortBtns.length < 3 || !shortUlt || !shortRow) {
    shortLand.remove();
    throw new Error('HUD：矮横窗应有三主动技能键与必杀键');
  }
  const shortSize = shortBtns[0].getBoundingClientRect();
  const shortUltSize = shortUlt.getBoundingClientRect();
  assert(shortSize.width >= 58, `HUD：手机矮横窗扇弧技能键应至少 58px 易按尺寸（实际 ${shortSize.width}）`);
  assert(shortUltSize.width >= 72, `HUD：手机矮横窗中心必杀键应至少 72px 易按尺寸（实际 ${shortUltSize.width}）`);
  assert(shortRow.getBoundingClientRect().width <= 230, 'HUD：手机矮横窗扇形技能总宽应紧凑收拢在右手拇指舒适区内');
  // 验证拇指点在技能键圆边外侧 / 缝隙热区时自动吸附触发最近技能键
  const b2Rect = shortBtns[1].getBoundingClientRect();
  shortRow.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      cancelable: true,
      pointerId: 31,
      pointerType: 'touch',
      clientX: b2Rect.right + 4,
      clientY: b2Rect.top + b2Rect.height / 2,
    }),
  );
  assert(shortBus.sample(0, 0).skillPress === 2, 'HUD：手机端拇指略偏出技能圆边应自动吸附触发最近技能键');
  assert(shortBtns[1].classList.contains('isTapFlash'), 'HUD：边缘吸附触发应反馈按压态');
  shortRow.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 31, pointerType: 'touch' }));
  assert(!shortBtns[1].classList.contains('isTapFlash'), 'HUD：松手后应清除边缘吸附按压态');
  shortLand.remove();

  hud.sync(dummySnap(), []);
  assert(red.textContent === '15' && blue.textContent === '30', 'HUD：胶囊应同步双方分数');
  assert(clock.textContent === '03:07', 'HUD：胶囊中间应为倒计时');
  hud.sync(dummySnap({ mode: 'eightKill', redKills: 4, blueKills: 7, redScore: 90, blueScore: 10 }), []);
  assert(red.textContent === '4' && blue.textContent === '7', 'HUD：八杀应显示击杀数');
  hud.sync(dummySnap({ midpoint: 'red' }), []);
  assert(cluster.dataset.hold === 'red', 'HUD：领地归属应画在合并胶囊上');

  const opening = host.querySelector<HTMLElement>('.openingHud');
  const openingNum = host.querySelector<HTMLElement>('.openingHudNum');
  const openingHint = host.querySelector<HTMLElement>('.openingHudHint');
  const toast = host.querySelector<HTMLElement>('.matchHudToast');
  if (!opening || !openingNum || !openingHint || !toast) {
    throw new Error('HUD：应有 Stall 倒计时层与短 toast');
  }
  hud.sync(dummySnap({ phase: 'countdown', timeLeft: 5, stallsOn: true, skillsLocked: true }), []);
  assert(opening.classList.contains('isOn'), 'HUD：Stall 应显示大号倒计时');
  assert(opening.dataset.kind === 'stall', 'HUD：Stall 应标 stall');
  assert(openingNum.textContent === '5', 'HUD：Stall 倒计时应显示秒数');
  hud.sync(
    dummySnap({
      phase: 'playing',
      openingChargeRemain: 1,
      skillsLocked: true,
      events: [{ kind: 'phase', text: '冲锋' }],
    }),
    [],
  );
  assert(!opening.classList.contains('isOn'), 'HUD：冲锋阶段不应出说明板');
  assert(openingNum.textContent === '', 'HUD：冲锋阶段不应写冲锋字');
  assert(toast.textContent !== '冲锋', 'HUD：冲锋阶段 toast 不应解释冲锋');

  const self = createBallBody({
    x: 2,
    y: 4,
    color: 0xe24a4a,
    team: 'red',
    teamSlot: 1,
    label: '红1',
  });
  self.inPlay = false;
  hud.sync(dummySnap({ respawns: { [self.id]: 4.2 } }), [self], self.id);
  assert(opening.classList.contains('isOn') && opening.dataset.kind === 'respawn', 'HUD：自己离场应出复活倒计时');
  assert(openingNum.textContent === '复活还需 5 秒', 'HUD：自身阵亡应显示复活还需 X 秒');
  assert(openingHint.textContent === '', 'HUD：阵亡层不应再写回场');
  const openingPaint = getComputedStyle(opening);
  assert(openingPaint.pointerEvents === 'none', 'HUD：复活倒计时不应抢点击');
  assert(
    openingPaint.backgroundColor === 'rgba(0, 0, 0, 0)' || openingPaint.backgroundColor === 'transparent',
    'HUD：复活倒计时不应铺全屏遮罩',
  );
  const respawnBox = localBox(opening, host);
  const skillHudBox = localBox(skills, host);
  const hostMidY = 900 / 2;
  const respawnMidY = (respawnBox.top + respawnBox.bottom) / 2;
  const respawnMidX = (respawnBox.left + respawnBox.right) / 2;
  assert(respawnBox.left >= -1 && respawnBox.top >= -1, 'HUD：复活倒计时不应溢出左上');
  assert(respawnBox.right <= 1600 + 1 && respawnBox.bottom <= 900 + 1, 'HUD：复活倒计时不应溢出右下');
  assert(!overlaps(respawnBox, skillHudBox), 'HUD：复活倒计时不应挡住技能键');
  assert(respawnMidY < hostMidY - 20, 'HUD：复活倒计时应在屏幕中央偏上');
  assert(Math.abs(respawnMidX - 800) < 80, 'HUD：复活倒计时应水平居中');
  host.remove();
}
