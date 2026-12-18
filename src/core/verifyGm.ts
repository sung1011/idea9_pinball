import { bindDebugVelocity } from '../debug/debugVelocity';
import { createActionBus } from '../input/actionBus';
import { createTouchPad } from '../input/touchPad';
import { ACKED_VERSION_KEY, type AppVersions } from '../ui/appVersion';
import { createHelpCard } from '../ui/helpCard';
import { createMatchHud } from '../ui/matchHud';
import { createSettingsPanel } from '../ui/settingsPanel';
import { clearLastHeroId, LAST_HERO_STORAGE_KEY } from '../heroes/lastHeroId';
import { LAST_MODE_STORAGE_KEY } from './lastModeId';
import { createMetaStore, META_SAVE_KEY, META_SAVE_VERSION, memoryMetaStorage } from './metaSave';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { PVP_CHOICE_UNLOCK_ORDER } from './rankSystem';
import {
  createTechStore,
  emptyTechSave,
  GM_TECH_POINT_GRANT,
  memoryTechStorage,
  TECH_SAVE_KEY,
  TECH_START_POINTS,
} from './techSave';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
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

const OLD_GM_COPY = [
  '背刺',
  '侧蹭',
  '对戳',
  '同向蹭',
  '红 +10',
  '蓝 +10',
  '跳 30s',
  '剩 1s',
  '立即回场',
  '换英雄',
  'GM 调试',
  '训练点',
  '科技点',
];

function openGmTrophyBtn(host: HTMLElement): HTMLButtonElement {
  const gmTab = [...host.querySelectorAll<HTMLElement>('.settingsTab')].find((el) => el.dataset.tab === 'gm');
  gmTab?.click();
  const btn = host.querySelector<HTMLButtonElement>('[data-gm-grant="trophies-plus"]');
  if (!btn) {
    throw new Error('GM：页签应有荣耀杯 +100');
  }
  return btn;
}

function memoryBag(init: Record<string, string> = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

/** GM 页荣耀杯加减/满段位与初始化：已移除训练/训练点，旧调试键不可触发，重置走现有存档且失败不假报。 */
export function verifyGm(): void {
  // 底层存档安全回归
  const store = createTechStore(
    memoryTechStorage({ [TECH_SAVE_KEY]: JSON.stringify({ ...emptyTechSave(), points: 4 }) }),
  );
  const once = store.grantPoints(GM_TECH_POINT_GRANT);
  assert(once.ok && once.amount === GM_TECH_POINT_GRANT && once.balance === 104, 'GM：底层存档 +100 入账校验');
  const rawCorrupt = '{not-json';
  const corrupt = createTechStore(memoryTechStorage({ [TECH_SAVE_KEY]: rawCorrupt }));
  assert(!corrupt.grantPoints(GM_TECH_POINT_GRANT).ok && corrupt.status().raw === rawCorrupt, 'GM：损坏存档不覆盖');
  assert(!store.grantPoints(0).ok && store.getState().points === 104, 'GM：非法数量不入账');

  const richBag = memoryBag({
    [TECH_SAVE_KEY]: JSON.stringify({
      ...emptyTechSave(),
      points: 250,
      unlockedHeroes: ['hook', 'ring'],
      litTechs: ['hookPull'],
    }),
    [LAST_HERO_STORAGE_KEY]: 'ring',
    [LAST_MODE_STORAGE_KEY]: 'controlPoint',
    [ACKED_VERSION_KEY]: 'v0.0.68-tech-start-100',
    'otherApp.save': 'keep-me',
  });
  const rich = createTechStore(richBag);
  const resetOnce = rich.resetToNewSave();
  assert(
    resetOnce.ok &&
      resetOnce.state.points === TECH_START_POINTS &&
      resetOnce.state.unlockedHeroes.join() === 'hook' &&
      resetOnce.state.litTechs.length === 0,
    'GM：初始化应恢复新档状态',
  );
  assert(richBag.getItem(LAST_MODE_STORAGE_KEY) === 'controlPoint', 'GM：初始化不应清玩法偏好');
  assert(richBag.getItem(ACKED_VERSION_KEY) === 'v0.0.68-tech-start-100', 'GM：初始化不应清版本确认');
  assert(richBag.getItem('otherApp.save') === 'keep-me', 'GM：初始化不应删其他项目键');
  clearLastHeroId(richBag);
  assert(richBag.getItem(LAST_HERO_STORAGE_KEY) == null, 'GM：初始化应只清上次英雄进度键');

  let resets = 0;
  const unbind = bindDebugVelocity({
    onReset: () => {
      resets += 1;
    },
  });
  for (const key of ['z', 'x', 'c', 'v', 'f', 'g', 't', 'y', 'h', 'Z', 'F', 'H']) {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }
  assert(resets === 0, 'GM：旧调试键不应再触发');
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }));
  assert(resets === 1, 'GM：R 仍应重开');
  unbind();

  const host = document.createElement('div');
  host.style.cssText =
    'position:relative;width:1920px;height:1080px;--hud-pad:8px;--hud-fab:28px;--hud-fab-gap:4px;--hud-safe-top:0px;--hud-safe-right:0px;--hud-safe-bottom:0px;--hud-safe-left:0px';
  document.body.appendChild(host);
  const uiMeta = createMetaStore(memoryMetaStorage());
  let grants = 0;
  createMatchHud(host);
  createHelpCard(host);
  createTouchPad(host, createActionBus());
  const settings = createSettingsPanel(host, {
    onRestart: () => {},
    onReload: () => {},
    onGrantTrophies: (delta) => {
      grants += 1;
      return uiMeta.gmAdjustTrophies(delta).ok;
    },
    onUnlockAllPvp: () => uiMeta.gmUnlockAllPvp().ok,
    onClearAllCampaigns: () => uiMeta.gmClearAllCampaigns().ok,
    onUnlockAllRanks: () => uiMeta.gmUnlockAll().ok,
    versions: dummyVersions(),
  });
  const gear = host.querySelector<HTMLButtonElement>('.settingsFab');
  const gmTab = [...host.querySelectorAll<HTMLElement>('.settingsTab')].find((el) => el.dataset.tab === 'gm');
  assert(!!gear && !!gmTab && gmTab.textContent === 'GM', 'GM：齿轮与 GM 页签应仍在');
  assert(!host.querySelector('.techFab'), 'GM：不应再存在局内训练悬浮按钮');

  settings.open();
  const grantBtn = openGmTrophyBtn(host);
  assert(grantBtn.textContent === '荣耀杯 +100', 'GM：按钮文案应为荣耀杯 +100');
  assert(!host.querySelector('[data-gm-grant="tech-plus-one"]'), 'GM：不应再存在训练点 +100 按钮');
  assert(!host.querySelector('input[aria-label="GM 调试"]'), 'GM：不应再有调试开关');
  const gmBody = host.querySelector('.settingsBody')?.textContent ?? '';
  for (const text of OLD_GM_COPY) {
    assert(!gmBody.includes(text), `GM：旧功能或训练点文案不应再出现（${text}）`);
  }

  grantBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
  assert(grants === 0 && uiMeta.getState().trophies === 0, 'GM：按下未抬起不应入账');
  grantBtn.click();
  assert(grants === 1 && uiMeta.getState().trophies === 100, 'GM：一次点击应只加 100 杯');
  assert(
    [...host.querySelectorAll('.settingsGmFloat')].filter((el) => el.textContent === '荣耀杯 +100').length === 1,
    'GM：成功后应在按钮旁漂荣耀杯 +100',
  );
  grantBtn.click();
  grantBtn.click();
  assert(grants === 3 && uiMeta.getState().trophies === 300, 'GM：连点应各加 100 杯');

  const unlockPvpBtn = host.querySelector<HTMLButtonElement>('[data-gm-grant="unlock-all-pvp"]');
  assert(!!unlockPvpBtn && unlockPvpBtn.textContent === '解锁全部PvP', 'GM：应有解锁全部PvP按钮');
  assert(
    uiMeta.isPvpUnlocked() &&
      uiMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !uiMeta.isPveUnlocked(),
    'GM：新档未点解锁全部PvP前仅初始解锁开放 PvP 且 PvE 锁定',
  );
  unlockPvpBtn?.click();
  assert(
    uiMeta.isPvpUnlocked() &&
      uiMeta.isPveUnlocked() &&
      PVP_CHOICE_UNLOCK_ORDER.every((c) => uiMeta.isPvpChoiceUnlocked(c)) &&
      uiMeta.unlockedPvpChoices().join('/') ===
        'arenaBrawl/royalPolo/fourTeams/controlPoint/bounty8/eightKill/kofDuel/ironRoyale/ironRally/bombTag/royalPinball/ringTilt/random' &&
      uiMeta.unlockedHeroes().join('/') === 'hook' &&
      !uiMeta.isChapterCleared('ch1_hook') &&
      uiMeta.getState().tutorialCompleted === true &&
      uiMeta.getState().trophies === 300,
    'GM：解锁全部PvP应开启全部 PvP 玩法、随机匹配与英雄战役（新档保持初始钩刺），不窜改荣耀杯与战役通关记录',
  );
  assert(
    [...host.querySelectorAll('.settingsGmFloat')].some((el) => el.textContent === '全部PvP已解锁'),
    'GM：解锁全部PvP成功后应漂全部PvP已解锁',
  );

  const clearPveBtn = host.querySelector<HTMLButtonElement>('[data-gm-grant="clear-all-campaigns"]');
  assert(!!clearPveBtn && clearPveBtn.textContent === '战役全通', 'GM：应有战役全通按钮');
  assert(!uiMeta.isChapterCleared('ch1_hook') && !uiMeta.isChapterUnlocked('ch2_ring'), 'GM：未点战役全通前第二章未开启');
  clearPveBtn?.click();
  assert(
    CAMPAIGN_CHAPTERS.every((c) => uiMeta.isChapterCleared(c.id)) &&
      uiMeta.isChapterUnlocked('ch1_hook') &&
      uiMeta.isChapterUnlocked('ch2_ring') &&
      uiMeta.getState().pveRecords.ch1_hook?.bestGrade === 'S' &&
      uiMeta.getState().pveRecords.ch2_ring?.bestGrade === 'S' &&
      uiMeta.getState().tutorialCompleted === true &&
      uiMeta.getState().trophies === 300 &&
      uiMeta.isPvpUnlocked() &&
      CAMPAIGN_CHAPTERS.every((c) => uiMeta.isHeroUnlocked(c.hero)),
    'GM：战役全通应通关全部战役章节（S级）、解锁对应骑士并开启全部 PvP，不改动荣耀杯',
  );
  assert(
    [...host.querySelectorAll('.settingsGmFloat')].some((el) => el.textContent === '战役已全通'),
    'GM：战役全通成功后应漂战役已全通',
  );

  let nested = 0;
  const nestedHost = document.createElement('div');
  document.body.appendChild(nestedHost);
  const nestedSettings = createSettingsPanel(nestedHost, {
    onRestart: () => {},
    onReload: () => {},
    onGrantTrophies: () => {
      nested += 1;
      nestedHost.querySelector<HTMLButtonElement>('[data-gm-grant="trophies-plus"]')?.click();
      return true;
    },
    versions: dummyVersions(),
  });
  nestedSettings.open();
  openGmTrophyBtn(nestedHost).click();
  assert(nested === 1, 'GM：同一次点击重入不应重复记账');
  nestedHost.remove();

  const failHost = document.createElement('div');
  document.body.appendChild(failHost);
  const failMeta = createMetaStore({
    getItem: () => null,
    setItem: () => {
      throw new Error('quota');
    },
  });
  const failSettings = createSettingsPanel(failHost, {
    onRestart: () => {},
    onReload: () => {},
    onGrantTrophies: (delta) => failMeta.gmAdjustTrophies(delta).ok,
    onUnlockAllPvp: () => failMeta.gmUnlockAllPvp().ok,
    onClearAllCampaigns: () => failMeta.gmClearAllCampaigns().ok,
    versions: dummyVersions(),
  });
  failSettings.open();
  openGmTrophyBtn(failHost).click();
  assert(failMeta.getState().trophies === 0, 'GM：写入失败奖杯不变');
  failHost.querySelector<HTMLButtonElement>('[data-gm-grant="unlock-all-pvp"]')?.click();
  assert(
    failMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' && !failMeta.isPveUnlocked(),
    'GM：写入失败 PvP 与 PvE 解锁态不变',
  );
  failHost.querySelector<HTMLButtonElement>('[data-gm-grant="clear-all-campaigns"]')?.click();
  assert(!failMeta.isChapterCleared('ch1_hook'), 'GM：写入失败战役进度不变');
  assert(!failHost.querySelector('.settingsGmFloat'), 'GM：失败不得漂成功文案');
  failHost.remove();

  settings.close();

  const persisted = createMetaStore(memoryMetaStorage({ [META_SAVE_KEY]: JSON.stringify(uiMeta.getState()) }));
  assert(
    persisted.getState().trophies === 300 &&
      persisted.isChapterCleared('ch1_hook') &&
      persisted.isChapterUnlocked('ch2_ring'),
    'GM：同存储再开仍保留奖杯与战役全通进度',
  );

  const resetHost = document.createElement('div');
  resetHost.style.cssText = host.style.cssText;
  document.body.appendChild(resetHost);
  const resetMem = memoryMetaStorage();
  const resetMeta = createMetaStore(resetMem);
  resetMeta.gmUnlockAll();
  resetMeta.gmClearAllCampaigns();
  assert(
    resetMeta.isHeroUnlocked('ring') &&
      resetMeta.getState().trophies >= 1250 &&
      resetMeta.isChapterUnlocked('ch2_ring'),
    'GM：满段位与战役全通后应解锁全骑士、奖杯与第二章',
  );

  let resetCalls = 0;
  const resetSettings = createSettingsPanel(resetHost, {
    onRestart: () => {},
    onReload: () => {},
    onGrantTrophies: (delta) => resetMeta.gmAdjustTrophies(delta).ok,
    onResetProgress: () => {
      resetCalls += 1;
      return resetMeta.resetToNewSave().ok;
    },
    versions: dummyVersions(),
  });
  resetSettings.open();
  const initBtn = (() => {
    const gmTabBtn = [...resetHost.querySelectorAll<HTMLElement>('.settingsTab')].find((el) => el.dataset.tab === 'gm');
    gmTabBtn?.click();
    const btn = resetHost.querySelector<HTMLButtonElement>('[data-gm-reset="init"]');
    if (!btn) {
      throw new Error('GM：页签应有初始化');
    }
    return btn;
  })();
  assert(initBtn.textContent === '初始化', 'GM：初始化按钮文案');
  assert(!resetHost.querySelector('[data-gm-reset="confirm"]'), 'GM：未点初始化不应出确认');
  initBtn.click();
  assert(resetCalls === 0 && resetMeta.getState().trophies >= 1250, 'GM：点初始化未确认不应改存档');
  const confirmHint = resetHost.querySelector('.settingsBody')?.textContent ?? '';
  assert(confirmHint.includes('将清空本机进度') && !confirmHint.includes('训练点'), 'GM：二次确认应提示清空进度且无训练点字样');
  assert(confirmHint.includes('确定'), 'GM：二次确认应询问确定');
  const cancelBtn = resetHost.querySelector<HTMLButtonElement>('[data-gm-reset="cancel"]');
  if (!cancelBtn) {
    throw new Error('GM：二次确认应有取消');
  }
  cancelBtn.click();
  assert(resetCalls === 0 && resetMeta.isHeroUnlocked('ring'), 'GM：取消初始化不改任何存档');
  assert(!!resetHost.querySelector('[data-gm-reset="init"]'), 'GM：取消后应回到初始化按钮');
  resetHost.querySelector<HTMLButtonElement>('[data-gm-reset="init"]')?.click();
  resetHost.querySelector<HTMLButtonElement>('[data-gm-reset="confirm"]')?.click();
  assert(resetCalls === 1, 'GM：确认初始化应只执行一次');
  assert(
    resetMeta.getState().trophies === 0 &&
      resetMeta.unlockedHeroes().join('/') === 'hook' &&
      !resetMeta.isHeroUnlocked('ring') &&
      resetMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !resetMeta.isPveUnlocked() &&
      !resetMeta.isChapterUnlocked('ch1_hook') &&
      !resetMeta.isTechUnlocked('hookBrake') &&
      !resetMeta.isChapterCleared('ch1_hook') &&
      !resetMeta.isChapterUnlocked('ch2_ring'),
    'GM：确认后应恢复 0 杯 / 仅初始解锁钩刺与破阵擂台 / 锁定 PvE / 未解锁强化 / 战役未通关',
  );
  assert(
    [...resetHost.querySelectorAll('.settingsGmFloat')].some((el) => el.textContent === '已初始化'),
    'GM：确认成功应漂已初始化',
  );
  const stillGrant = resetHost.querySelector<HTMLButtonElement>('[data-gm-grant="trophies-plus"]');
  stillGrant?.click();
  assert(resetMeta.getState().trophies === 100, 'GM：初始化后荣耀杯 +100 仍可用');
  const generalTab = [...resetHost.querySelectorAll<HTMLElement>('.settingsTab')].find((el) => el.dataset.tab === 'general');
  generalTab?.click();
  const generalCopy = [...resetHost.querySelectorAll('button')].map((btn) => btn.textContent ?? '');
  assert(!generalCopy.some((text) => text.includes('重开本局')), 'GM：常规页无重开本局');
  assert(!generalCopy.includes('练习') && !generalCopy.includes('结束练习'), 'GM：常规页无练习入口');
  assert(!generalCopy.includes('训练'), 'GM：常规页无训练入口');
  resetHost.remove();

  const failResetHost = document.createElement('div');
  document.body.appendChild(failResetHost);
  let failWrites = 0;
  const failResetMeta = createMetaStore({
    getItem: () =>
      JSON.stringify({
        version: META_SAVE_VERSION,
        trophies: 120,
        bestTrophies: 120,
        winStreak: 0,
        wins: 4,
        losses: 0,
        draws: 0,
        crownProgress: 1,
        doubleVoucherCount: 0,
        unlockedHeroes: ['hook'],
        claimedIds: ['m_0_hook'],
        disabledTechs: [],
        titles: ['见习骑士'],
        equippedTitle: '见习骑士',
        preferredMode: 'eightKill',
        lastSettledMatchId: '',
        history: [],
        pveRecords: {},
        tutorialCompleted: true,
      }),
    setItem: () => {
      failWrites += 1;
      throw new Error('quota');
    },
  });
  const failResetSettings = createSettingsPanel(failResetHost, {
    onRestart: () => {},
    onReload: () => {},
    onResetProgress: () => failResetMeta.resetToNewSave().ok,
    versions: dummyVersions(),
  });
  failResetSettings.open();
  [...failResetHost.querySelectorAll<HTMLElement>('.settingsTab')].find((el) => el.dataset.tab === 'gm')?.click();
  failResetHost.querySelector<HTMLButtonElement>('[data-gm-reset="init"]')?.click();
  failResetHost.querySelector<HTMLButtonElement>('[data-gm-reset="confirm"]')?.click();
  assert(failWrites >= 1 && failResetMeta.getState().trophies === 120, 'GM：初始化失败奖杯不变');
  assert(
    ![...failResetHost.querySelectorAll('.settingsGmFloat')].some((el) => el.textContent === '已初始化'),
    'GM：初始化失败不得漂成功文案',
  );
  failResetHost.remove();

  host.remove();
}
