import { HERO_IDS } from '../heroes/heroIds';
import { heroAvatarUrl, heroStandeeUrl } from '../heroes/heroAvatars';
import { createMetaStore, META_SAVE_KEY, META_SAVE_VERSION, memoryMetaStorage } from './metaSave';
import {
  ARENA_CHEST_SPECS,
  ARENA_TIERS,
  CHEST_SLOT_COUNT,
  CROWN_CHEST_TARGET,
  DOUBLE_VOUCHER_BONUS,
  PVP_CHOICE_UNLOCK_ORDER,
  PVP_MODE_BRIEFS,
  TROPHY_MILESTONES,
  arenaFloorFor,
  arenaForTrophies,
  chestSpecForArena,
  computeMatchTrophyDelta,
  crownChestGoldForArena,
  milestoneForHero,
  pvpChoiceLabel,
  pvpModeBrief,
} from './rankSystem';
import { TECH_SAVE_KEY } from './techSave';
import { createLobbyView } from '../ui/lobbyView';
import { createMatchmakingOverlay } from '../ui/matchmakingOverlay';
import { createResultPanel } from '../ui/resultPanel';
import { applyStageVars, computeLandscapeStage } from '../ui/stageLayout';
import type { MatchSnapshot } from './matchSession';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`verifyMetaRank: ${message}`);
  }
}

function dummyResultSnap(partial: Partial<MatchSnapshot> = {}): MatchSnapshot {
  return {
    phase: 'result',
    timeLeft: 0,
    suddenDeath: false,
    redScore: 100,
    blueScore: 40,
    redBreakScore: 50,
    blueBreakScore: 20,
    redHoldScore: 50,
    blueHoldScore: 20,
    elapsedSec: 92,
    finishReason: '先入 3 球',
    midpoint: 'none',
    winner: 'red',
    events: [],
    respawns: {},
    stallsOn: false,
    stalls: [],
    openingChargeRemain: 0,
    skillsLocked: false,
    mode: 'royalPolo',
    redKills: 4,
    blueKills: 2,
    redGoals: 3,
    blueGoals: 1,
    potion: null,
    rift: null,
    matchId: 'meta-verify-1',
    practice: false,
    ...partial,
  };
}

/** 段位积分、全服 v5 账号初始化、钩刺与PvP初始解锁、荣耀大道其余骑士与强化解锁及悬浮窗、骑士名册跳转与大厅自检。 */
export function verifyMetaRank(): void {
  assert(ARENA_TIERS.length === 6, '应有 6 个比武场段位');
  assert(
    PVP_CHOICE_UNLOCK_ORDER.join('/') ===
      'arenaBrawl/royalPolo/fourTeams/controlPoint/bounty8/eightKill/kofDuel/ironRoyale/ironRally/bombTag/royalPinball/ringTilt/random',
    'PvP 玩法解锁顺序应含铁骑吃鸡、铁蹄狂飙与全部对战模式',
  );
  assert(TROPHY_MILESTONES.length === 15, '应有 15 个荣耀大道里程碑（12技能强化+3段位称号，骑士归英雄战役解锁）');
  const heroMiles = TROPHY_MILESTONES.filter((m) => m.kind === 'hero');
  assert(
    heroMiles.length === 0 && HERO_IDS.every((h) => milestoneForHero(h) === undefined),
    '荣耀大道不应包含骑士解锁节点（全部骑士仅通过英雄战役逐章解锁）',
  );
  assert(arenaForTrophies(0).id === 'meadow', '0杯应为见习草场');
  assert(arenaForTrophies(150).id === 'oak', '150杯应为橡木校场');
  assert(arenaForTrophies(350).id === 'silver', '350杯应为白银比武场');
  assert(arenaForTrophies(600).id === 'crimsonGold', '600杯应为赤金校阅场');
  assert(arenaForTrophies(900).id === 'royal', '900杯应为皇家锦标赛');
  assert(arenaForTrophies(1250).id === 'legend', '1250杯应为传奇王座');
  assert(arenaFloorFor(360) === 350, '白银段位底线应为 350 杯');

  // 低段位（见习草场 / 橡木校场）平局与战败仍可获得历练荣耀杯；中高段位（白银起）败局扣杯并受段位底线保护
  const meadowLoss = computeMatchTrophyDelta({
    trophies: 20,
    bestTrophies: 20,
    winStreak: 2,
    outcome: 'loss',
  });
  const meadowDraw = computeMatchTrophyDelta({
    trophies: 20,
    bestTrophies: 20,
    winStreak: 2,
    outcome: 'draw',
  });
  const oakLoss = computeMatchTrophyDelta({
    trophies: 180,
    bestTrophies: 180,
    winStreak: 1,
    outcome: 'loss',
  });
  const oakDraw = computeMatchTrophyDelta({
    trophies: 180,
    bestTrophies: 180,
    winStreak: 1,
    outcome: 'draw',
  });
  assert(
    meadowLoss.delta === 15 &&
      meadowLoss.after === 35 &&
      meadowLoss.nextWinStreak === 0 &&
      !meadowLoss.floorProtected &&
      meadowDraw.delta === 15 &&
      meadowDraw.after === 35 &&
      meadowDraw.nextWinStreak === 0 &&
      oakLoss.delta === 10 &&
      oakLoss.after === 190 &&
      oakLoss.nextWinStreak === 0 &&
      oakDraw.delta === 10 &&
      oakDraw.after === 190 &&
      oakDraw.nextWinStreak === 0,
    '前期低段位（见习草场平局或战败+15、橡木校场平局或战败+10）均应发放对应荣耀杯并重置连胜',
  );

  // 底线保护：白银 355 败局(-15)应停在 350 并标记保护
  const protectedLoss = computeMatchTrophyDelta({
    trophies: 355,
    bestTrophies: 380,
    winStreak: 0,
    outcome: 'loss',
  });
  assert(protectedLoss.after === 350 && protectedLoss.floorProtected, '败局应触发白银底线保护');

  // 3连胜 + 双倍券结算
  const streakWin = computeMatchTrophyDelta({
    trophies: 150,
    bestTrophies: 150,
    winStreak: 2,
    outcome: 'win',
    hasDoubleVoucher: true,
  });
  assert(
    streakWin.delta === 30 + 5 + DOUBLE_VOUCHER_BONUS && streakWin.consumedVoucher && streakWin.nextWinStreak === 3,
    '3连胜+双倍券应计 +30+5+15',
  );

  assert(
    ARENA_CHEST_SPECS.length === ARENA_TIERS.length &&
      ARENA_CHEST_SPECS[0]?.unlockDurationSec === 5 * 60 &&
      ARENA_CHEST_SPECS.every(
        (s, idx) =>
          idx === 0 ||
          (s.unlockDurationSec > ARENA_CHEST_SPECS[idx - 1]!.unlockDurationSec &&
            s.goldReward > ARENA_CHEST_SPECS[idx - 1]!.goldReward),
      ),
    '段位宝箱解锁耗时应满足：最低初始段位 5 分钟（300 秒），且段位越低耗时越短、段位越高金币奖励越高',
  );

  // MetaStore v8 完整成长闭环：初始直接进主大厅（仅解锁钩刺与圣坛、新手引导带 New 指向提示）；打完 1 局圣坛开启 PvE 与四军争霸
  const storage = memoryMetaStorage();
  const meta = createMetaStore(storage);
  assert(
    meta.getState().version === META_SAVE_VERSION &&
      meta.getState().tutorialCompleted === false &&
      meta.isTutorialNew() &&
      meta.getState().gold === 0 &&
      meta.getState().chestSlots.length === CHEST_SLOT_COUNT &&
      meta.getState().chestSlots.every((s) => s === null) &&
      meta.unlockedHeroes().join('/') === 'hook' &&
      meta.isHeroUnlocked('hook') &&
      !meta.isHeroUnlocked('ring') &&
      meta.isPvpUnlocked() &&
      meta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !meta.isPvpChoiceUnlocked('royalPolo') &&
      !meta.isPveUnlocked() &&
      !meta.isChapterUnlocked('ch1_hook') &&
      !meta.isChapterUnlocked('ch2_ring'),
    '新档默认应标记 tutorialCompleted=false、0 金币、4 个空宝箱位，初始仅解锁【钩刺】与 PvP「破阵擂台」',
  );
  meta.completeTutorial();
  assert(
    meta.getState().tutorialCompleted === true &&
      meta.unlockedHeroes().join('/') === 'hook' &&
      meta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !meta.isPveUnlocked() &&
      !meta.isChapterUnlocked('ch1_hook'),
    '完成新手引导后仍应仅开放【钩刺】与「破阵擂台」，须完成 1 局「破阵擂台」（不论胜负）方可开启英雄战役与皇家马球',
  );
  assert(!meta.isTechUnlocked('hookPull') && !meta.combatTechSnapshot().pull, '新档远距钩矛应锁定');
  assert(!meta.claimMilestone('m_60_pull').ok, '未达 60 杯不能领取远距钩矛');

  const gateHost = document.createElement('div');
  document.body.appendChild(gateHost);
  try {
    let gateStarted = '';
    let launchedCampaign = '';
    const gateLobby = createLobbyView(gateHost, {
      meta,
      getHero: () => 'hook',
      onPickHero: () => {},
      onStartMatch: (choice) => {
        gateStarted = choice;
      },
      onStartCampaign: (chapterId) => {
        launchedCampaign = chapterId;
      },
      onOpenHelp: () => {},
      onOpenSettings: () => {},
    });
    gateLobby.show('play');
    const initDrawer = gateHost.querySelector<HTMLElement>('.lobbyModeDrawer');
    const initArrows = [...gateHost.querySelectorAll<HTMLButtonElement>('.lobbyHeroQuickArrow')];
    assert(
      initDrawer !== null &&
        initDrawer.hidden === true &&
        gateHost.querySelector('.lobbyScroll') === null &&
        gateHost.querySelector('.lobbyBannerBox') === null &&
        gateHost.querySelector('.lobbyBottomBeam') === null &&
        gateHost.querySelector('.lobbyTriArrow') === null &&
        gateHost.querySelector('.lobbyHeroGridTrayA') === null &&
        initArrows.length === 2 &&
        initArrows.every((a) => a.disabled && a.classList.contains('isDisabled')) &&
        gateHost.querySelector('.lobbyHeroSwitchCount')?.textContent?.trim() === '1/10' &&
        (gateHost.querySelector('.lobbyHeroHeaderPill .lobbyScrollHeroName')?.textContent ?? '') === '钩刺',
      '主界面应移除左侧 3×3 九宫格列表，顶中展示暖羊皮换骑铭牌（初始 1/10 左右快切箭标置灰不可切，装备钩刺），默认收起玩法抽屉',
    );
    gateHost.querySelector<HTMLButtonElement>('[data-lobby-action="toggle-mode-drawer"]')?.click();
    assert(
      gateHost.querySelector<HTMLElement>('.lobbyModeDrawer')?.hidden === false,
      '点击右下玩法切换卡应展开 7 玩法抽屉',
    );
    const initPills = [...gateHost.querySelectorAll<HTMLButtonElement>('.lobbyModePill')];
    assert(
      initPills.length === 13 &&
        initPills[0]?.dataset.lobbyMode === 'arenaBrawl' &&
        initPills[0].dataset.pvpLocked === '0' &&
        initPills[0].classList.contains('isOn') &&
        initPills.some((p) => p.dataset.lobbyMode === 'bombTag' && p.dataset.pvpLocked === '0') &&
        initPills.some((p) => p.dataset.lobbyMode === 'ironRoyale' && p.dataset.pvpLocked === '0') &&
        initPills.some((p) => p.dataset.lobbyMode === 'ironRally' && p.dataset.pvpLocked === '0') &&
        initPills.some((p) => p.dataset.lobbyMode === 'royalPinball' && p.dataset.pvpLocked === '0') &&
        initPills.some((p) => p.dataset.lobbyMode === 'ringTilt' && p.dataset.pvpLocked === '0') &&
        initPills
          .filter(
            (p) =>
              p.dataset.lobbyMode !== 'arenaBrawl' &&
              p.dataset.lobbyMode !== 'bombTag' &&
              p.dataset.lobbyMode !== 'ironRoyale' &&
              p.dataset.lobbyMode !== 'ironRally' &&
              p.dataset.lobbyMode !== 'royalPinball' &&
              p.dataset.lobbyMode !== 'ringTilt',
          )
          .every((p) => p.dataset.pvpLocked === '1' && p.classList.contains('isPvpLocked')),
      '初始未打首局破阵擂台时，仅「破阵擂台」与默认开放的玩法胶囊解锁，其余 7 个 PvP 玩法胶囊均处于锁定态',
    );
    gateHost.querySelector<HTMLButtonElement>('[data-lobby-action="open-knights-roster"]')?.click();
    assert(
      gateLobby.getTab() === 'knights' &&
        gateHost.querySelector('.armoryRosterGroupDivider') !== null &&
        gateHost.querySelector<HTMLButtonElement>('[data-knight-hero="hook"]')?.classList.contains('isEquipped') === true,
      '点击主界面顶中换骑铭牌应直达骑士名册，且已解锁骑士置顶并与未解锁骑士分组展示',
    );
    gateLobby.setTab('play');
    gateHost.querySelector<HTMLButtonElement>('[data-lobby-action="toggle-mode-drawer"]')?.click();
    initPills[1]?.click();
    assert(
      meta.getState().preferredMode === 'arenaBrawl' &&
        (gateHost.querySelector('.lobbyToast.isOn')?.textContent ?? '').includes('破阵擂台'),
      '未打首局破阵擂台前点击锁定的皇家马球胶囊不得切换玩法，且应提示先完成 1 局破阵擂台',
    );
    const pveQuickLocked = gateHost.querySelector<HTMLButtonElement>('.lobbyPveQuickBtn');
    assert(
      pveQuickLocked?.dataset.pveLocked === '1' && pveQuickLocked.classList.contains('isPveLocked'),
      '初始未打首局破阵擂台前，主大厅 PvE 战役快捷条应处于锁定态',
    );
    pveQuickLocked?.click();
    assert(
      gateLobby.getTab() === 'play' &&
        (gateHost.querySelector('.lobbyToast.isOn')?.textContent ?? '').includes('破阵擂台'),
      'PvE 未解锁时点击主大厅战役快捷条不得跳转战役页，且应提示完成 1 局破阵擂台开启',
    );
    const initMatchBtn = gateHost.querySelector<HTMLButtonElement>('[data-lobby-action="start-match"]');
    assert(
      initMatchBtn?.dataset.pvpLocked === '0' && !initMatchBtn.classList.contains('isPvpLocked'),
      '初始状态下主大厅开始匹配按钮应已就绪可出战破阵擂台',
    );
    initMatchBtn?.click();
    assert(gateStarted === 'arenaBrawl', '初始点击开始匹配应直接发起破阵擂台匹配');

    gateLobby.setTab('campaign');
    assert(
      gateHost.querySelectorAll('.campaignActGoal').length === 3 &&
        gateHost.querySelector('.campaignActGoal.is-flag') !== null &&
        gateHost.querySelector('.campaignActGoal.is-siege') !== null &&
        gateHost.querySelector('.campaignActGoal.is-boss') !== null,
      '英雄战役页应分色清晰标出三幕主目标',
    );
    const ch1RowLocked = gateHost.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch1_hook"]');
    const ch2RowLocked = gateHost.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch2_ring"]');
    assert(
      ch1RowLocked?.dataset.campaignUnlocked === '0' &&
        ch1RowLocked.classList.contains('isLocked') &&
        ch2RowLocked?.dataset.campaignUnlocked === '0' &&
        ch2RowLocked.classList.contains('isLocked'),
      '未完成首局破阵擂台前，英雄战役第一章与第二章均应处于未解锁锁定态',
    );
    const ch1LaunchBeforePvp = gateHost.querySelector<HTMLButtonElement>('[data-lobby-action="start-campaign"]');
    assert(
      Boolean(ch1LaunchBeforePvp?.classList.contains('isDisabled')) &&
        (ch1LaunchBeforePvp?.textContent ?? '').includes('破阵擂台'),
      '未完成首局破阵擂台前，第一章出征按钮应置灰并提示先完成 1 局破阵擂台开启英雄战役',
    );
    ch1LaunchBeforePvp?.click();
    assert(
      launchedCampaign === '' && (gateHost.querySelector('.lobbyToast.isOn')?.textContent ?? '').includes('破阵擂台'),
      '未完成首局破阵擂台前点击出征按钮不得启动战役，且应弹出先打 1 局破阵擂台提示',
    );

    // 打完首局破阵擂台（即便战败）：应同时解锁 PvE 英雄战役（第一章）与皇家马球，且仍不可跳章打第二章
    const firstEightLoss = meta.recordMatch({
      matchId: 'init-ab-loss',
      mode: 'arenaBrawl',
      hero: 'hook',
      winner: 'blue',
      playerTeam: 'red',
      practice: false,
      scoreText: '3:6',
    });
    assert(
      firstEightLoss.outcome === 'loss' &&
        firstEightLoss.newlyUnlockedPve === true &&
        firstEightLoss.newlyUnlockedPvpChoice === 'royalPolo' &&
        meta.isPveUnlocked() &&
        meta.isChapterUnlocked('ch1_hook') &&
        !meta.isChapterUnlocked('ch2_ring') &&
        meta.chapterPrerequisite('ch2_ring')?.id === 'ch1_hook' &&
        meta.unlockedPvpChoices().join('/') === 'arenaBrawl/royalPolo/ironRoyale/ironRally/bombTag/royalPinball/ringTilt',
      '完成首局破阵擂台（即使战败）后应同时解锁 PvE 英雄战役第一章与皇家马球，第二章仍保持前置锁定不可跳章',
    );
    const ch1RowInit = gateHost.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch1_hook"]');
    const ch2RowInit = gateHost.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch2_ring"]');
    assert(
      ch1RowInit?.dataset.campaignUnlocked === '1' &&
        !ch1RowInit.classList.contains('isLocked') &&
        ch2RowInit?.dataset.campaignUnlocked === '0' &&
        ch2RowInit.classList.contains('isLocked'),
      '首局八杀解锁 PvE 后，第一章应可出征，第二章列表项仍显示为需先破前章锁定态',
    );
    ch2RowInit?.click();
    const ch2LaunchLocked = gateHost.querySelector<HTMLButtonElement>('[data-lobby-action="start-campaign"]');
    assert(
      Boolean(ch2LaunchLocked?.classList.contains('isDisabled')) &&
        (ch2LaunchLocked?.textContent ?? '').includes('第一章'),
      '未完成第一章时查看第二章，出征按钮应置灰并提示需先完成第一章挑战',
    );
    ch2LaunchLocked?.click();
    assert(
      launchedCampaign === '' && (gateHost.querySelector('.lobbyToast.isOn')?.textContent ?? '').includes('第一章'),
      '未完成第一章时点击第二章出征按钮不得跳章进入关卡，且应弹出先完成第一章提示',
    );
    ch1RowInit?.click();
    gateHost.querySelector<HTMLButtonElement>('[data-lobby-action="start-campaign"]')?.click();
    assert(launchedCampaign === 'ch1_hook', '首局八杀解锁 PvE 后点击第一章出征按钮应正常启动第一章');
    gateLobby.dispose();
  } finally {
    gateHost.remove();
  }

  // GM 一键解锁所有英雄：解锁全 9 位英雄，同时保持 0 荣耀杯、未解锁强化且不伪造 PvE 记录
  const heroGmStorage = memoryMetaStorage();
  const heroGmMeta = createMetaStore(heroGmStorage);
  assert(
    heroGmMeta.unlockedHeroes().join('/') === 'hook' && !heroGmMeta.isPveUnlocked(),
    'GM 测前新档应仅初始解锁钩刺且 PvE 锁定',
  );
  const heroGmRes = heroGmMeta.gmUnlockAllHeroes();
  assert(
    heroGmRes.ok &&
      heroGmMeta.isPvpUnlocked() &&
      heroGmMeta.unlockedHeroes().length === HERO_IDS.length &&
      HERO_IDS.every((h) => heroGmMeta.isHeroUnlocked(h)) &&
      heroGmMeta.getState().trophies === 0 &&
      !heroGmMeta.isTechUnlocked('hookPull') &&
      Object.keys(heroGmMeta.getState().pveRecords).length === 0,
    'GM 解锁所有英雄应解锁全骑士，且不改动荣耀杯、强化与 PvE 通关记录',
  );
  const heroGmReload = createMetaStore(heroGmStorage);
  assert(heroGmReload.unlockedHeroes().length === HERO_IDS.length && heroGmReload.isPvpUnlocked(), 'GM 解锁所有英雄应持久化生效');

  // 通关 PvE 第一章：钩刺初始已拥有故不重复报新英雄，解锁第二章挑战资格（第三章仍锁定，不可跳章）
  const ch1Clear = meta.recordPveRun({
    matchId: 'pve-ch1-init',
    chapterId: 'ch1_hook',
    cleared: true,
    grade: 'S',
    elapsedSec: 96,
    urgentCompleted: true,
  });
  assert(
    ch1Clear.newlyUnlockedHero === undefined &&
      ch1Clear.newlyUnlockedPvp === false &&
      meta.isHeroUnlocked('hook') &&
      !meta.isHeroUnlocked('ring') &&
      meta.isPvpUnlocked() &&
      meta.unlockedPvpChoices().join('/') === 'arenaBrawl/royalPolo/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !meta.isPvpChoiceUnlocked('fourTeams') &&
      meta.isChapterCleared('ch1_hook') &&
      meta.isChapterUnlocked('ch2_ring') &&
      meta.chapterPrerequisite('ch2_ring') === null &&
      !meta.isChapterUnlocked('ch3_nail'),
    '通关第一章后应开启第二章挑战资格（第三章仍保持前置锁定）',
  );
  meta.setPreferredMode('eightKill');
  assert(meta.getState().preferredMode === 'arenaBrawl', '八杀未解锁前不得切换为默认匹配模式');

  // 验证初始即解锁破阵擂台，后续按序各打 1 局解锁：破阵擂台 -> 皇家马球 -> 四军争霸 -> 圣坛 -> 八骑赏金 -> 八杀 -> 随机
  const seqMeta = createMetaStore(memoryMetaStorage());
  assert(
    seqMeta.unlockedHeroes().join('/') === 'hook' &&
      seqMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !seqMeta.isPveUnlocked(),
    '全新账号初始应仅解锁钩刺与破阵擂台，且 PvE 锁定',
  );
  const s1 = seqMeta.recordMatch({
    matchId: 'seq-1',
    mode: 'arenaBrawl',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    practice: false,
    scoreText: '4:6',
  });
  assert(
    s1.outcome === 'loss' &&
      s1.newlyUnlockedPve === true &&
      s1.newlyUnlockedPvpChoice === 'royalPolo' &&
      seqMeta.isPveUnlocked() &&
      seqMeta.isChapterUnlocked('ch1_hook') &&
      seqMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/royalPolo/ironRoyale/ironRally/bombTag/royalPinball/ringTilt',
    '打过 1 次破阵擂台（即使战败）应同时解锁 PvE 英雄战役与皇家马球，且四军争霸仍锁定',
  );
  const s2 = seqMeta.recordMatch({
    matchId: 'seq-2',
    mode: 'royalPolo',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '3:1',
  });
  assert(
    s2.outcome === 'win' &&
      s2.newlyUnlockedPvpChoice === 'fourTeams' &&
      seqMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/royalPolo/fourTeams/ironRoyale/ironRally/bombTag/royalPinball/ringTilt',
    '打过 1 次皇家马球应立即解锁四军争霸，且圣坛仍锁定',
  );
  const s3 = seqMeta.recordMatch({
    matchId: 'seq-3',
    mode: 'fourTeams',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 4,
    practice: false,
    scoreText: '第4名 (2分)',
  });
  assert(
    s3.outcome === 'loss' &&
      s3.newlyUnlockedPvpChoice === 'controlPoint' &&
      seqMeta.unlockedPvpChoices().join('/') === 'arenaBrawl/royalPolo/fourTeams/controlPoint/ironRoyale/ironRally/bombTag/royalPinball/ringTilt',
    '打过 1 次四军争霸（即使战败）应立即解锁圣坛，且八骑赏金仍锁定',
  );
  const s4 = seqMeta.recordMatch({
    matchId: 'seq-4',
    mode: 'controlPoint',
    hero: 'hook',
    winner: 'draw',
    playerTeam: 'red',
    practice: false,
    scoreText: '50%:50%',
  });
  assert(
    s4.outcome === 'draw' &&
      s4.newlyUnlockedPvpChoice === 'bounty8' &&
      seqMeta.unlockedPvpChoices().join('/') ===
        'arenaBrawl/royalPolo/fourTeams/controlPoint/bounty8/ironRoyale/ironRally/bombTag/royalPinball/ringTilt',
    '打过 1 次圣坛（平局）应立即解锁八骑赏金，且八杀仍锁定',
  );
  const s5 = seqMeta.recordMatch({
    matchId: 'seq-5',
    mode: 'bounty8',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 8,
    practice: false,
    scoreText: '第8名 (80分)',
  });
  assert(
    s5.outcome === 'loss' &&
      s5.newlyUnlockedPvpChoice === 'eightKill' &&
      seqMeta.unlockedPvpChoices().join('/') ===
        'arenaBrawl/royalPolo/fourTeams/controlPoint/bounty8/eightKill/ironRoyale/ironRally/bombTag/royalPinball/ringTilt',
    '打过 1 次八骑赏金（战败）应立即解锁八杀，且随机仍锁定',
  );
  const s6 = seqMeta.recordMatch({
    matchId: 'seq-6',
    mode: 'eightKill',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '8:5',
  });
  assert(
    s6.outcome === 'win' &&
      s6.newlyUnlockedPvpChoice === 'kofDuel' &&
      seqMeta.unlockedPvpChoices().join('/') ===
        'arenaBrawl/royalPolo/fourTeams/controlPoint/bounty8/eightKill/kofDuel/ironRoyale/ironRally/bombTag/royalPinball/ringTilt',
    '打过 1 次八杀后应解锁三骑车轮擂，且随机仍锁定',
  );
  const s7 = seqMeta.recordMatch({
    matchId: 'seq-7',
    mode: 'kofDuel',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '3:1',
  });
  assert(
    s7.outcome === 'win' &&
      s7.newlyUnlockedPvpChoice === 'random' &&
      seqMeta.unlockedPvpChoices().join('/') ===
        'arenaBrawl/royalPolo/fourTeams/controlPoint/bounty8/eightKill/kofDuel/ironRoyale/ironRally/bombTag/royalPinball/ringTilt/random',
    '打过 1 次三骑车轮擂后应解锁最终的随机模式',
  );
  seqMeta.setPreferredMode('random');
  assert(seqMeta.getState().preferredMode === 'random', '随机模式解锁后应可正常选中');
  const ch2Clear = meta.recordPveRun({
    matchId: 'pve-ch2-clear',
    chapterId: 'ch2_ring',
    cleared: true,
    grade: 'A',
    elapsedSec: 118,
    urgentCompleted: true,
  });
  assert(
    ch2Clear.clears === 1 &&
      ch2Clear.newlyUnlockedHero === 'ring' &&
      ch2Clear.newlyUnlockedPvp === false &&
      meta.isHeroUnlocked('ring') &&
      !meta.isHeroUnlocked('nail') &&
      meta.isChapterUnlocked('ch3_nail') &&
      !meta.isChapterUnlocked('ch4_chain') &&
      meta.getState().trophies === 15 &&
      meta.getState().crownProgress === 2,
    '通关英雄战役第二章应永久解锁对应英雄【磁环】并开启第三章挑战（排位荣耀杯保持首局战败所得 15 杯不变）',
  );

  // 练习赛不加杯
  const prac = meta.recordMatch({
    matchId: 'p1',
    mode: 'royalPolo',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: true,
    scoreText: '3:0',
  });
  assert(prac.practice && prac.trophy.delta === 0 && meta.getState().trophies === 15, '练习模式不得结算奖杯');

  // 连赢 3 局：15 -> 45 -> 75 -> 110(3连胜+5)，每次 PvP 获胜掉落当前段位计时宝箱（见习草场初始 5 分钟），开箱得金币解锁荣耀大道节点
  const baseChestNow = 1_700_000_000_000;
  const w1 = meta.recordMatch({
    matchId: 'm1',
    mode: 'arenaBrawl',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '6:2',
    nowMs: baseChestNow,
  });
  assert(
    w1.settled &&
      w1.trophy.after === 45 &&
      w1.crownProgress === 3 &&
      w1.grantedChest?.durationSec === 5 * 60 &&
      w1.grantedChest.goldReward === chestSpecForArena(0).goldReward &&
      w1.chestSlotIndex === 0 &&
      meta.chestSlotStatus(0, baseChestNow).state === 'sealed',
    '见习草场首胜应升至 45 杯并在 0 号宝箱槽掉落 5 分钟（300 秒）见习木箱',
  );
  const dup = meta.recordMatch({
    matchId: 'm1',
    mode: 'arenaBrawl',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '6:2',
    nowMs: baseChestNow + 1000,
  });
  assert(dup.duplicate && meta.getState().trophies === 45, '重复 matchId 不得重复加杯');

  const w2 = meta.recordMatch({
    matchId: 'm2',
    mode: 'arenaBrawl',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '6:4',
    nowMs: baseChestNow + 2000,
  });
  assert(
    w2.trophy.after === 75 &&
      w2.newlyClaimable === 0 &&
      w2.chestSlotIndex === 1 &&
      !meta.claimMilestone('m_60_pull').ok,
    '达到 75 杯但尚未开启宝箱获得金币（当前 0 金币）时，不得无金币直接解锁远距钩矛节点',
  );
  assert(
    !meta.openBattleChest(0, baseChestNow + 3000).ok,
    '未开始解锁倒计时的宝箱不得直接开启',
  );
  assert(
    meta.startChestUnlock(0, baseChestNow + 3000).ok &&
      meta.chestSlotStatus(0, baseChestNow + 3000 + 120_000).state === 'unlocking' &&
      !meta.startChestUnlock(1, baseChestNow + 3000 + 10_000).ok,
    '点击宝箱应启动 5 分钟倒计时，且同一时间仅允许解锁 1 个宝箱（类似皇室战争）',
  );
  assert(
    !meta.openBattleChest(0, baseChestNow + 3000 + 299_000).ok,
    '5 分钟倒计时未满（4分59秒）时不得提前开启宝箱',
  );
  const opened0 = meta.openBattleChest(0, baseChestNow + 3000 + 300_000);
  assert(
    opened0.ok &&
      opened0.goldGranted === 60 &&
      meta.getState().gold === 60 &&
      meta.chestSlotStatus(0, baseChestNow + 303_000).state === 'empty' &&
      meta.claimableMilestones().some((m) => m.id === 'm_60_pull'),
    '满 5 分钟后开启见习木箱应获得 60 金币、清空该槽位并点亮 60 杯荣耀节点可解锁态',
  );
  assert(
    meta.claimMilestone('m_60_pull').ok && meta.getState().gold === 0,
    '拥有足够金币且达到 60 杯后应成功消耗金币解锁远距钩矛节点',
  );
  assert(meta.isTechUnlocked('hookPull') && meta.combatTechSnapshot().pull, '解锁后远距钩矛应立即启用');
  assert(meta.toggleTech('hookPull').ok && !meta.combatTechSnapshot().pull, '应支持关闭已解锁强化');
  assert(meta.toggleTech('hookPull').ok && meta.combatTechSnapshot().pull, '应支持重新开启已解锁强化');

  const w3 = meta.recordMatch({
    matchId: 'm3',
    mode: 'arenaBrawl',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '6:1',
    nowMs: baseChestNow + 400_000,
  });
  assert(w3.trophy.after === 110 && w3.chestReady && meta.getState().crownProgress >= CROWN_CHEST_TARGET, '三胜应积满皇冠宝箱');
  const chest = meta.openCrownChest();
  assert(
    chest.ok &&
      chest.goldGranted === crownChestGoldForArena(0) &&
      chest.goldGranted >= 200 &&
      meta.getState().gold === chest.goldGranted &&
      chest.voucherGranted === 1 &&
      meta.getState().doubleVoucherCount === 1,
    '开启皇冠宝箱应发放大量金币（≥200金）与双倍奖杯券',
  );

  // 第四胜消耗双倍券：110 + 30 + 5 + 15 = 160（晋级橡木校场）
  const w4 = meta.recordMatch({
    matchId: 'm4',
    mode: 'arenaBrawl',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '6:0',
    nowMs: baseChestNow + 500_000,
  });
  assert(
    w4.trophy.after === 160 &&
      w4.trophy.promoted &&
      w4.trophy.consumedVoucher &&
      meta.getState().doubleVoucherCount === 0 &&
      meta.getState().chestSlots.filter((s) => s !== null).length === 3,
    '四胜（0号箱已开）后当前应持有 3 个待解锁胜场宝箱并升至 160 杯（晋级橡木校场）',
  );

  // 全服账号初始化校验：低于 v9 的旧版存档（含 v8 玩家进度）及辅助本地键均应在启动时清空并初始化为 v9 新号
  const legacyStorage = memoryMetaStorage({
    [META_SAVE_KEY]: JSON.stringify({
      version: 8,
      trophies: 520,
      bestTrophies: 520,
      gold: 360,
      unlockedHeroes: ['hook', 'ring', 'chain'],
      preferredMode: 'eightKill',
      playedPvpModes: ['eightKill', 'fourTeams', 'controlPoint'],
      pveRecords: {
        ch1_hook: { clears: 2, bestGrade: 'S', bestTimeSec: 80, urgentClears: 2 },
        ch2_ring: { clears: 1, bestGrade: 'A', bestTimeSec: 105, urgentClears: 1 },
      },
      tutorialCompleted: true,
    }),
    [TECH_SAVE_KEY]: JSON.stringify({
      version: 1,
      points: 40,
      unlockedHeroes: ['hook', 'ring', 'chain'],
      litTechs: ['hookPull', 'hookStab'],
    }),
    'ks.lastHeroId': 'ring',
    'ks.lastModeId': 'eightKill',
  });
  const resetLegacy = createMetaStore(legacyStorage);
  assert(
    resetLegacy.getState().version === META_SAVE_VERSION &&
      resetLegacy.getState().trophies === 0 &&
      resetLegacy.getState().gold === 0 &&
      resetLegacy.unlockedHeroes().join('/') === 'hook' &&
      resetLegacy.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      resetLegacy.getState().preferredMode === 'arenaBrawl' &&
      !resetLegacy.isPveUnlocked() &&
      !resetLegacy.isChapterUnlocked('ch1_hook') &&
      Object.keys(resetLegacy.getState().pveRecords).length === 0 &&
      !resetLegacy.isTechUnlocked('hookPull') &&
      resetLegacy.getState().tutorialCompleted === false &&
      legacyStorage.getItem('ks.lastHeroId') === null &&
      legacyStorage.getItem('ks.lastModeId') === null &&
      legacyStorage.getItem(TECH_SAVE_KEY) === null,
    '低于 v10 的全部玩家旧存档均应在启动时清空并初始化为初始号（仅解锁钩刺与破阵擂台、锁定 PvE、清理旧英雄/玩法缓存键）',
  );

  for (const h of HERO_IDS) {
    assert(
      heroAvatarUrl(h).includes(`/heroAvatars/avatar-${h}.webp`) && !heroAvatarUrl(h).includes('skillIcons'),
      `英雄 ${h} 应使用独立专属头像而非技能图`,
    );
    assert(
      heroStandeeUrl(h).includes(`/heroStandees/standee-${h}.webp`),
      `英雄 ${h} 应具备专属羊皮卷轴立绘`,
    );
  }

  // UI 组件烟雾测试（匹配出战 / 英雄战役前7章 / 骑士名册跳转 / 荣耀大道任意节点悬浮窗）
  const host = document.createElement('div');
  document.body.appendChild(host);
  try {
    let pickedHero = 'hook';
    let startedChoice = '';
    const lobby = createLobbyView(host, {
      meta,
      getHero: () => pickedHero as 'hook',
      onPickHero: (h) => {
        pickedHero = h;
      },
      onStartMatch: (choice) => {
        startedChoice = choice;
      },
      onOpenHelp: () => {},
      onOpenSettings: () => {},
    });
    assert(meta.getState().crownProgress === CROWN_CHEST_TARGET && meta.getState().gold === 200, '进大厅前皇冠进度已满 3/3 且当前 200 金币');
    lobby.show('play');
    const autoBurst = host.querySelector<HTMLElement>('.lobbyCrownAutoBurst');
    assert(
      Boolean(autoBurst?.classList.contains('isPlaying')) &&
        autoBurst?.dataset.goldGranted === '280' &&
        meta.getState().crownProgress === 0 &&
        meta.getState().gold === 480 &&
        host.querySelector('.lobbyGoldNum')?.textContent?.trim() === '480' &&
        host.querySelector('.lobbyChestCount')?.textContent?.trim() === `0/${CROWN_CHEST_TARGET}` &&
        (host.querySelector('.lobbyMatchBtnStake')?.textContent ?? '').includes('平/败 +10'),
      '出战斗返回大厅时若皇冠宝箱满 3 次，应无需点击直接发放当前段位大量金币并自动播放开箱爆金币动画，橡木校场匹配按钮显示平/败 +10',
    );
    const allModePills = [...host.querySelectorAll<HTMLButtonElement>('.lobbyModePill')];
    const classicGroup = host.querySelector<HTMLElement>('.lobbyModeGroup[data-mode-group="classic"]');
    const largeGroup = host.querySelector<HTMLElement>('.lobbyModeGroup[data-mode-group="large"]');
    const festiveGroup = host.querySelector<HTMLElement>('.lobbyModeGroup[data-mode-group="festive"]');
    assert(
      lobby.isVisible() &&
        Boolean(classicGroup) &&
        Boolean(largeGroup) &&
        Boolean(festiveGroup) &&
        classicGroup!.querySelectorAll('.lobbyModePill').length === 6 &&
        largeGroup!.querySelectorAll('.lobbyModePill').length === 4 &&
        festiveGroup!.querySelectorAll('.lobbyModePill').length === 3 &&
        allModePills.length === 13 &&
        allModePills.map((p) => p.dataset.lobbyMode).join('/') ===
          'arenaBrawl/royalPolo/controlPoint/eightKill/kofDuel/random/bombTag/ironRoyale/bounty8/fourTeams/ironRally/ringTilt/royalPinball',
      '大厅玩法抽屉应分「经典对决 (6)」「八骑乱斗 (4)」「娱乐玩法 (3)」三组展示全部 13 玩法胶囊',
    );
    const brawlPill = host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="arenaBrawl"]');
    const poloPill = host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="royalPolo"]');
    const fourPill = host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="fourTeams"]');
    const cpPill = host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="controlPoint"]');
    const bountyPill = host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="bounty8"]');
    const eightPill = host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="eightKill"]');
    assert(
      (cpPill?.textContent ?? '').includes('圣坛') && !(cpPill?.textContent ?? '').includes('占点'),
      '主大厅模式胶囊应显示更名后的「圣坛」而非旧名「占点」',
    );
    const heroHeaderWrap = host.querySelector<HTMLElement>('.lobbyHeroHeaderWrap');
    const pedestalStage = host.querySelector<HTMLElement>('.lobbyPedestalStageA');
    const skillBarRow = host.querySelector<HTMLElement>('.lobbySkillBarRow');
    assert(
      host.querySelector('.lobbyHeroGridTrayA') === null &&
        !!heroHeaderWrap &&
        heroHeaderWrap.querySelectorAll('.lobbyHeroQuickArrow').length === 2 &&
        host.querySelector('.lobbyTriArrow') === null &&
        !!pedestalStage &&
        !!pedestalStage.querySelector('.lobbyStonePedestalA') &&
        !!skillBarRow &&
        skillBarRow.querySelectorAll('.lobbyHexBadge').length === 5 &&
        pedestalStage.getBoundingClientRect().bottom <= skillBarRow.getBoundingClientRect().top + 8,
      '主界面应移除左侧九宫格，保留顶中暖羊皮换骑铭牌（解锁 >= 2 人附左右快切箭标）+ 中轴露天石台大立绘 + 下方五技能徽章布局',
    );
    assert(
      !!fourPill?.classList.contains('isMulti') &&
        !!fourPill.querySelector('.lobbyModeIcon svg') &&
        !!bountyPill?.classList.contains('isMulti') &&
        !!bountyPill.querySelector('.lobbyModeIcon svg') &&
        !eightPill?.classList.contains('isMulti'),
      '四军争霸与八骑赏金胶囊应展示多人专属图标与配色样式',
    );
    assert(
      brawlPill?.dataset.pvpLocked === '0' &&
        poloPill?.dataset.pvpLocked === '0' &&
        fourPill?.dataset.pvpLocked === '1' &&
        fourPill.classList.contains('isPvpLocked') &&
        fourPill.querySelector('.lobbyModeLock') !== null,
      '打过破阵擂台但尚未打皇家马球时，破阵擂台与皇家马球已解锁，四军争霸及后续模式应保持锁定并带锁图标',
    );
    const poloNewBadge = poloPill?.querySelector<HTMLElement>('.lobbyNewBadge') ?? null;
    const poloBadgeStyle = poloNewBadge ? getComputedStyle(poloNewBadge) : null;
    const poloBadgeRgb = poloBadgeStyle ? poloBadgeStyle.color : '';
    const rgbMatch = poloBadgeRgb.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    const badgeR = rgbMatch ? Number(rgbMatch[1]) : 0;
    const badgeG = rgbMatch ? Number(rgbMatch[2]) : 0;
    const badgeB = rgbMatch ? Number(rgbMatch[3]) : 0;
    assert(
      brawlPill?.dataset.isNew === '0' &&
        brawlPill.querySelector('.lobbyNewBadge') === null &&
        poloPill?.dataset.isNew === '1' &&
        poloNewBadge?.textContent?.trim() === 'New' &&
        poloBadgeStyle?.textTransform !== 'uppercase' &&
        badgeR >= 200 &&
        badgeR > badgeG * 2 &&
        badgeR > badgeB * 2 &&
        fourPill?.dataset.isNew === '0' &&
        fourPill.querySelector('.lobbyNewBadge') === null,
      '新开启尚未点击/游玩的皇家马球应带红色 New 标记，已游玩的破阵擂台与未解锁的四军争霸不应带 New 标记',
    );
    assert(
      host.querySelector<HTMLElement>('.lobbyHeroHeaderPill')?.dataset.isNew === '1' &&
        host.querySelector('.lobbyHeroSwitchChip .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-lobby-action="toggle-mode-drawer"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector<HTMLElement>('.lobbyPveQuickBtn')?.dataset.isNew === '1' &&
        host.querySelector('.lobbyPveQuickBtn .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-lobby-nav="knights"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-lobby-nav="campaign"] .lobbyNewBadge')?.textContent?.trim() === 'New',
      '存在新解锁骑士磁环与新玩法时，顶中换骑铭牌、玩法切换卡、第三章战役入口及骑士名册入口应显示红色 New 标记',
    );
    const passiveBadgeBtn = host.querySelector<HTMLButtonElement>('.lobbySkillBarRow .lobbyHexBadge.isPassive');
    const bottomLeftDockEl = host.querySelector<HTMLElement>('.lobbyBottomLeftDockA');
    const bottomRightEl = host.querySelector<HTMLElement>('.lobbyBottomRightA');
    assert(Boolean(passiveBadgeBtn && bottomLeftDockEl && bottomRightEl), '主界面技能条首位应渲染可点击的常驻被动徽章');
    const pRect = passiveBadgeBtn!.getBoundingClientRect();
    const px = pRect.left + pRect.width / 2;
    const py = pRect.top + pRect.height / 2;
    const dockChildrenOverlapPassive = [...bottomLeftDockEl!.children].some((child) => {
      const r = child.getBoundingClientRect();
      return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
    });
    assert(
      getComputedStyle(bottomLeftDockEl!).pointerEvents === 'none' &&
        getComputedStyle(bottomRightEl!).pointerEvents === 'none' &&
        !dockChildrenOverlapPassive,
      '主界面常驻被动技能徽章不应被左下/右下导航坞透明外框或子组件遮挡拦截点击',
    );
    passiveBadgeBtn!.click();
    const passivePop = host.querySelector<HTMLElement>('.lobbySkillPopover');
    assert(
      Boolean(passivePop) &&
        (passivePop?.textContent ?? '').includes('常驻被动') &&
        passivePop?.style.getPropertyValue('--pop-slot-offset') === '-2' &&
        host.querySelector('.lobbyCenterStageA.isSkillPopOpen') !== null,
      '主界面点击常驻被动技能徽章应弹出包含常驻被动说明的悬浮窗并置顶展示',
    );
    host.querySelector<HTMLButtonElement>('.lobbySkillPopover .lobbySkillPopClose')?.click();
    const briefSummaries = new Set<string>();
    const briefGoals = new Set<string>();
    for (const choice of PVP_CHOICE_UNLOCK_ORDER) {
      const b = pvpModeBrief(choice);
      assert(
        b === PVP_MODE_BRIEFS[choice] &&
          b.choice === choice &&
          b.title === pvpChoiceLabel(choice) &&
          b.scaleTag.trim().length > 0 &&
          b.goalTag.trim().length > 0 &&
          b.summary.trim().length >= 16 &&
          b.summary.trim().length <= 54 &&
          !b.summary.includes('占点') &&
          !b.summary.includes('科技') &&
          !b.summary.includes('训练'),
        `PvP 玩法 ${choice} 应有独立且简明扼要的说明（不含旧词）`,
      );
      briefSummaries.add(b.summary);
      briefGoals.add(b.goalTag);
    }
    assert(
      briefSummaries.size === PVP_CHOICE_UNLOCK_ORDER.length &&
        briefGoals.size === PVP_CHOICE_UNLOCK_ORDER.length,
      '全部 6 种 PvP 玩法说明与目标标签应各自独立、互不重复',
    );
    assert(
      host.querySelector<HTMLElement>('.lobbyModeDrawer')?.hidden === true,
      '主大厅初始默认收起 7 玩法抽屉保持界面简洁',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-action="toggle-mode-drawer"]')?.click();
    assert(
      host.querySelector<HTMLElement>('.lobbyModeDrawer')?.hidden === false,
      '点击玩法切换卡应展开 7 玩法抽屉',
    );
    const initialBriefEl = host.querySelector<HTMLElement>('.lobbyModeBriefCard');
    assert(
      initialBriefEl !== null &&
        initialBriefEl.dataset.modeBrief === 'arenaBrawl' &&
        initialBriefEl.dataset.briefUnlocked === '1' &&
        (initialBriefEl.textContent ?? '').includes(pvpModeBrief('arenaBrawl').summary),
      '大厅玩法抽屉初始应展示当前选中玩法「破阵擂台」的独立简明说明',
    );
    fourPill?.click();
    const lockedBriefEl = host.querySelector<HTMLElement>('.lobbyModeBriefCard');
    assert(
      meta.getState().preferredMode === 'arenaBrawl' &&
        host.querySelector<HTMLElement>('.lobbyModeDrawer')?.hidden === false &&
        (host.querySelector('.lobbyToast.isOn')?.textContent ?? '').includes('皇家马球') &&
        lockedBriefEl?.dataset.modeBrief === 'fourTeams' &&
        lockedBriefEl?.dataset.briefUnlocked === '0' &&
        lockedBriefEl.classList.contains('isLockedPreview') &&
        (lockedBriefEl.textContent ?? '').includes('未解锁预览') &&
        (lockedBriefEl.textContent ?? '').includes(pvpModeBrief('fourTeams').summary),
      '点击未解锁的四军争霸胶囊不得切换模式且抽屉保持展开，应提示前置解锁条件并预览四军争霸的独立简明说明',
    );
    host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="royalPolo"]')?.click();
    const poloBriefEl = host.querySelector<HTMLElement>('.lobbyModeBriefCard');
    const openRightCol = host.querySelector<HTMLElement>('.lobbyBottomRightA');
    const topBeamEl = host.querySelector<HTMLElement>('.lobbyTopBeam');
    const lobbyRootEl = host.querySelector<HTMLElement>('.lobbyRoot');
    const rightZ = openRightCol ? Number.parseInt(getComputedStyle(openRightCol).zIndex, 10) : 0;
    const topBeamZ = topBeamEl ? Number.parseInt(getComputedStyle(topBeamEl).zIndex, 10) : 0;
    const lobbyRootZ = lobbyRootEl ? Number.parseInt(getComputedStyle(lobbyRootEl).zIndex, 10) : 0;
    assert(
      meta.getState().preferredMode === 'royalPolo' &&
        host.querySelector<HTMLElement>('.lobbyModeDrawer')?.hidden === false &&
        openRightCol?.classList.contains('isModeOpen') === true &&
        rightZ > topBeamZ &&
        lobbyRootEl?.classList.contains('hasPopupOpen') === true &&
        lobbyRootZ > 18 &&
        (host.querySelector('.lobbyModeNameA')?.textContent ?? '') === '皇家马球' &&
        host.querySelector<HTMLElement>('.lobbyModePill[data-lobby-mode="royalPolo"]')?.dataset.isNew === '0' &&
        host.querySelector('.lobbyModePill[data-lobby-mode="royalPolo"] .lobbyNewBadge') === null &&
        poloBriefEl?.dataset.modeBrief === 'royalPolo' &&
        poloBriefEl?.dataset.briefUnlocked === '1' &&
        !poloBriefEl.classList.contains('isLockedPreview') &&
        (poloBriefEl.textContent ?? '').includes(pvpModeBrief('royalPolo').summary),
      '点击已新开启的皇家马球胶囊应切换模式、保持玩法弹框展开且层级高于顶栏与更新提示、刷新右下当前玩法卡并消除 New 标记',
    );
    host.querySelector<HTMLButtonElement>('.lobbyModeDrawerHead .lobbySkillPopClose')?.click();
    assert(
      host.querySelector<HTMLElement>('.lobbyModeDrawer')?.hidden === true,
      '点击玩法弹框右上角关闭按钮应收起玩法弹框',
    );
    assert(
      !(host.textContent ?? '').includes('科技') && !(host.textContent ?? '').includes('训练'),
      '匹配出战页不应残留“科技”或“训练”文案',
    );
    assert(
      host.querySelector('[data-lobby-nav="knights"] .lobbyTabLabel')?.textContent?.trim() === '骑士名册',
      '底栏页签应更名为骑士名册',
    );
    assert(host.querySelectorAll('[data-lobby-skill-slot]').length === 5, '匹配出战页应展示当前英雄全部 5 个技能徽章');

    // 点击已加强的一技「钩矛」：不跳转分页，原位弹出技能说明 + 加强说明
    host.querySelector<HTMLButtonElement>('[data-lobby-skill-slot="1"]')?.click();
    assert(lobby.getTab() === 'play', '点击英雄技能图标不得跳转分页');
    const pop1 = host.querySelector<HTMLElement>('.lobbySkillPopover');
    assert(pop1 !== null && pop1.dataset.skillSlot === '1', '点击一技应原位弹出该技能悬浮说明窗');
    assert((pop1?.textContent ?? '').includes('钩矛') && (pop1?.textContent ?? '').includes('扇区'), '悬浮窗应展示基础技能说明');
    const boost1 = host.querySelector<HTMLElement>('.lobbySkillPopBoost');
    assert(
      boost1 !== null && (boost1.textContent ?? '').includes('加强说明') && (boost1.textContent ?? '').includes('20%'),
      '技能已被荣耀大道强化时应一并显示加强说明',
    );

    // 暂停该强化后，悬浮窗只保留基础技能说明，不再显示加强说明
    meta.toggleTech('hookPull');
    assert(
      host.querySelector('.lobbySkillPopover') !== null && host.querySelector('.lobbySkillPopBoost') === null,
      '强化暂停时悬浮窗不应显示加强说明',
    );
    meta.toggleTech('hookPull');
    assert(host.querySelector('.lobbySkillPopBoost') !== null, '重新启用强化后悬浮窗应恢复加强说明');

    // 点击未加强的二技「连刺」与第五键必杀「无畏冲锋」
    host.querySelector<HTMLButtonElement>('[data-lobby-skill-slot="2"]')?.click();
    assert(
      (host.querySelector('.lobbySkillPopover')?.textContent ?? '').includes('连刺') &&
        host.querySelector('.lobbySkillPopBoost') === null,
      '未加强技能悬浮窗不应显示加强说明块',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-skill-slot="5"]')?.click();
    assert(
      (host.querySelector('.lobbySkillPopover')?.textContent ?? '').includes('无畏冲锋') &&
        host.querySelector('.lobbySkillPopBoost') === null,
      '必杀技悬浮窗应显示必杀说明且无加强块',
    );
    host.querySelector<HTMLButtonElement>('.lobbySkillPopClose')?.click();
    assert(host.querySelector('.lobbySkillPopover') === null, '点击关闭按钮应收起技能悬浮窗');

    const dockAvatarSrc = host.querySelector<HTMLImageElement>('.lobbyDockAvatarThumb')?.src ?? '';
    assert(dockAvatarSrc.includes('heroAvatars/avatar-hook.webp'), '左下骑士名册入口应渲染当前英雄专属头像');
    const standeeSrc = host.querySelector<HTMLImageElement>('.lobbyStandeeImg')?.src ?? '';
    assert(standeeSrc.includes('heroStandees/standee-hook.webp'), '中轴露天石台应渲染当前英雄与坐骑大立绘');

    // 主界面点击中央战马立绘直达骑士名册，在名册点「出战此骑士」自动返回主界面并播放入场切换动效；顶牌左右快切箭标支持顺切已解锁骑士
    assert(
      !host.querySelector('.lobbyLeftShowcase')?.classList.contains('isHeroSwitching'),
      '首次打开主界面未切换英雄时不应误触发切换动效',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-action="standee-open-knights"]')?.click();
    assert(lobby.getTab() === 'knights', '点击主界面中央战马立绘应直接进入骑士名册');
    host.querySelector<HTMLButtonElement>('[data-knight-hero="ring"]')?.click();
    host.querySelector<HTMLButtonElement>('[data-knight-action="equip"]')?.click();
    const switchedShowcase = host.querySelector<HTMLElement>('.lobbyLeftShowcase');
    assert(
      lobby.getTab() === 'play' &&
        pickedHero === 'ring' &&
        (host.querySelector('.lobbyScrollHeroName')?.textContent ?? '') === '磁环' &&
        !!switchedShowcase?.classList.contains('isHeroSwitching') &&
        switchedShowcase.dataset.switchDir === 'next' &&
        !meta.isHeroNew('ring') &&
        host.querySelector('.lobbyHeroSwitchChip .lobbyNewBadge') === null &&
        host.querySelector('[data-lobby-nav="knights"] .lobbyNewBadge') === null,
      '在骑士名册选择已解锁磁环并点击「出战此骑士」应自动返回主界面、触发正向入场动效并消除其红色 New 标记',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-action="prev-hero"]')?.click();
    const switchedBackShowcase = host.querySelector<HTMLElement>('.lobbyLeftShowcase');
    assert(
      pickedHero === 'hook' &&
        (host.querySelector('.lobbyScrollHeroName')?.textContent ?? '') === '钩刺' &&
        !!switchedBackShowcase?.classList.contains('isHeroSwitching') &&
        switchedBackShowcase.dataset.switchDir === 'prev',
      '主界面点击顶牌左侧快切箭标应切回钩刺出战并触发反向入场切换动效',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-skill-slot="1"]')?.click();
    assert(
      !host.querySelector('.lobbyLeftShowcase')?.classList.contains('isHeroSwitching'),
      '展开技能说明悬浮窗时不应重复播放英雄切换动效',
    );
    host.querySelector<HTMLButtonElement>('.lobbySkillPopClose')?.click();

    host.querySelector<HTMLButtonElement>('[data-lobby-action="start-match"]')?.click();
    assert(startedChoice !== '', '解锁首个英雄后点击开始匹配应触发 onStartMatch');

    // 英雄战役：10 章逐章解锁对应骑士，不可跳章；前两章通关后第三章已开启可出征，第四至十章保持锁定
    host.querySelector<HTMLButtonElement>('[data-lobby-nav="campaign"]')?.click();
    assert(lobby.getTab() === 'campaign', '点击底栏英雄战役页签应切入英雄战役页');
    assert(host.querySelectorAll('.campaignChapterItem').length === 10, '英雄战役应展示全部 10 章对应 10 位骑士列传');
    const ch2RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch2_ring"]');
    const ch3RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch3_nail"]');
    const ch4RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch4_chain"]');
    const ch5RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch5_arc"]');
    const ch6RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch6_well"]');
    const ch7RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch7_mirror"]');
    const ch10RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch10_prism"]');
    assert(
      ch2RowAfter?.dataset.campaignUnlocked === '1' &&
        !ch2RowAfter.classList.contains('isLocked') &&
        ch2RowAfter.querySelector('.lobbyNewBadge') === null &&
        ch3RowAfter?.dataset.campaignUnlocked === '1' &&
        !ch3RowAfter.classList.contains('isLocked') &&
        ch3RowAfter.dataset.isNew === '1' &&
        ch3RowAfter.querySelector('.lobbyNewBadge')?.textContent?.trim() === 'New' &&
        ch4RowAfter?.dataset.campaignUnlocked === '0' &&
        ch4RowAfter.classList.contains('isLocked') &&
        ch4RowAfter.querySelector('.lobbyNewBadge') === null &&
        ch5RowAfter?.dataset.campaignUnlocked === '0' &&
        ch5RowAfter.classList.contains('isLocked') &&
        ch6RowAfter?.dataset.campaignUnlocked === '0' &&
        ch6RowAfter.classList.contains('isLocked') &&
        ch7RowAfter?.dataset.campaignUnlocked === '0' &&
        ch7RowAfter.classList.contains('isLocked') &&
        ch10RowAfter?.dataset.campaignUnlocked === '0' &&
        ch10RowAfter.classList.contains('isLocked'),
      '完成第一、二章后，新开启的第三章应解锁并显示红色大写 N 标记，已通关与未解锁章节不显示 N 标记',
    );
    ch3RowAfter?.click();
    assert(
      host.querySelector<HTMLElement>('[data-campaign-chapter="ch3_nail"]')?.dataset.isNew === '0' &&
        host.querySelector('[data-campaign-chapter="ch3_nail"] .lobbyNewBadge') === null,
      '点击新开启的第三章入口后其红色 N 标记应立即消失',
    );
    assert(
      !(host.textContent ?? '').includes('训练') &&
        !(host.textContent ?? '').includes('科技') &&
        (host.textContent ?? '').includes('通关解锁'),
      '英雄战役页应标注通关解锁对应骑士，且不残留训练或科技文案',
    );

    // 骑士名册：显示骑士介绍、5 技能页签（排序：必杀技 5 -> 技能 1,2,3,4，默认必杀技）、左描述+荣耀强化与右实时释放演示
    lobby.setTab('knights');
    assert(host.querySelectorAll('.lobbyRosterItem').length === 10, '骑士名册应展示全部 10 位骑士');
    assert(
      !(host.textContent ?? '').includes('科技') && !(host.textContent ?? '').includes('训练'),
      '骑士名册不应残留“科技”或“训练”文案',
    );
    assert((host.querySelector('.armoryHeroDesc')?.textContent?.length ?? 0) >= 18, '骑士名册应显示骑士流派与背景介绍');
    const skillTabs = [...host.querySelectorAll<HTMLButtonElement>('[data-armory-skill-slot]')];
    assert(
      skillTabs.length === 5 &&
        skillTabs.map((b) => b.dataset.armorySkillSlot).join('/') === '5/4/1/2/3' &&
        skillTabs[0]?.classList.contains('isActive') &&
        skillTabs[0]?.getAttribute('aria-selected') === 'true' &&
        skillTabs[1]?.classList.contains('isPassiveTab') &&
        host.querySelector('.armoryArchetypeChip') !== null &&
        host.querySelector('.armoryChassisStrip') !== null &&
        host.querySelector<HTMLElement>('.armorySkillTabPanel')?.dataset.activeSkillSlot === '5' &&
        host.querySelector<HTMLElement>('.armoryDemoViewport')?.dataset.demoHero === 'hook' &&
        host.querySelector<HTMLElement>('.armoryDemoViewport')?.dataset.demoSlot === '5' &&
        host.querySelector('canvas.armoryDemoCanvas') !== null,
      '骑士名册应按「必杀技、常驻被动、技能1、技能2、技能3」顺序渲染 5 个技能页签，展示坐骑底盘条，默认选中必杀技并展示实时释放演示视窗',
    );
    const rosterImgSrc = host.querySelector<HTMLImageElement>('.armoryAvatarImg')?.src ?? '';
    assert(rosterImgSrc.includes('heroAvatars/avatar-'), '骑士名册应使用专属英雄头像而非技能图标');

    // 点击切换到技能 1 -> 校验已解锁 m_60_pull；切换到技能 3 -> 校验未解锁 m_300_shove；切换到技能 2 -> 校验 m_150_stab 不可解锁与可解锁
    host.querySelector<HTMLButtonElement>('[data-armory-skill-slot="1"]')?.click();
    const pullJumpBtn = host.querySelector<HTMLButtonElement>('[data-goto-road-milestone="m_60_pull"]');
    assert(
      host.querySelector<HTMLElement>('.armorySkillTabPanel')?.dataset.activeSkillSlot === '1' &&
        host.querySelector<HTMLElement>('.armoryDemoViewport')?.dataset.demoSlot === '1' &&
        host.querySelector('.armoryRoadJumpDesc') === null &&
        pullJumpBtn?.dataset.upgradeState === 'unlocked' &&
        (pullJumpBtn.textContent ?? '').includes('60杯/60金 · 已解锁') &&
        !(pullJumpBtn.textContent ?? '').includes('70%'),
      '点击技能 1 页签应切换为钩矛描述、同步演示槽位并显示单行已解锁强化状态',
    );
    const unlockedStatusBg = getComputedStyle(
      pullJumpBtn!.querySelector<HTMLElement>('.armoryRoadJumpStatus')!,
    ).backgroundColor;

    host.querySelector<HTMLButtonElement>('[data-armory-skill-slot="3"]')?.click();
    const shoveJumpBtn = host.querySelector<HTMLButtonElement>('[data-goto-road-milestone="m_300_shove"]');
    assert(
      host.querySelector<HTMLElement>('.armorySkillTabPanel')?.dataset.activeSkillSlot === '3' &&
        host.querySelector<HTMLElement>('.armoryDemoViewport')?.dataset.demoSlot === '3' &&
        shoveJumpBtn !== null &&
        shoveJumpBtn.dataset.upgradeState === 'locked' &&
        (shoveJumpBtn.textContent ?? '').includes('盾冲护盾') &&
        (shoveJumpBtn.textContent ?? '').includes('300杯/130金 · 未解锁') &&
        !(shoveJumpBtn.textContent ?? '').includes('20 点护盾'),
      '点击技能 3 页签应切换为盾冲描述、同步演示槽位并显示单行未解锁强化状态',
    );
    const lockedStatusBg = getComputedStyle(
      shoveJumpBtn!.querySelector<HTMLElement>('.armoryRoadJumpStatus')!,
    ).backgroundColor;

    // 切换到技能 2：验证达到 150 杯但金币不足时显示红色「不可解锁」，金币充足时显示金色「可解锁」，且四态背景色各不相同
    host.querySelector<HTMLButtonElement>('[data-armory-skill-slot="2"]')?.click();
    meta.gmAdjustGold(-480); // 金币清 0 -> 杯数够但金币不足 -> 不可解锁
    const cannotJumpBtn = host.querySelector<HTMLButtonElement>('[data-goto-road-milestone="m_150_stab"]');
    const cannotStatusBg = getComputedStyle(
      cannotJumpBtn!.querySelector<HTMLElement>('.armoryRoadJumpStatus')!,
    ).backgroundColor;
    assert(
      cannotJumpBtn?.dataset.upgradeState === 'cannot' &&
        (cannotJumpBtn.textContent ?? '').includes('150杯/90金 · 不可解锁'),
      '杯数已达标但金币不足时，骑士名册强化项状态应显示为「不可解锁」',
    );
    meta.gmAdjustGold(200); // 金币 200 >= 90 -> 杯数+金币均够 -> 可解锁
    const claimableJumpBtn = host.querySelector<HTMLButtonElement>('[data-goto-road-milestone="m_150_stab"]');
    const claimableStatusBg = getComputedStyle(
      claimableJumpBtn!.querySelector<HTMLElement>('.armoryRoadJumpStatus')!,
    ).backgroundColor;
    assert(
      claimableJumpBtn?.dataset.upgradeState === 'claimable' &&
        (claimableJumpBtn.textContent ?? '').includes('150杯/90金 · 可解锁') &&
        new Set([unlockedStatusBg, claimableStatusBg, cannotStatusBg, lockedStatusBg]).size === 4,
      '杯数与金币均达标时状态应显示为「可解锁」，且已解锁/可解锁/不可解锁/未解锁四态应具备独立颜色区分',
    );
    claimableJumpBtn?.click();
    assert(lobby.getTab() === 'road', '点击骑士名册中的荣耀大道强化应跳转到荣耀大道页签');
    const focusedStabNode = host.querySelector<HTMLElement>('[data-road-node="m_150_stab"]');
    const jumpedPop = host.querySelector<HTMLElement>('.roadMilestonePopover');
    assert(
      !!focusedStabNode?.classList.contains('isFocused') &&
        jumpedPop?.dataset.roadPopover === 'm_150_stab' &&
        (jumpedPop?.textContent ?? '').includes('连刺流血'),
      '跳转至荣耀大道后应高亮目标节点并自动弹出该强化项的悬浮描述窗',
    );

    // 骑士名册查看未解锁骑士（链生）及遍历全 9 英雄技能页签：无任何空 src 裂图，且切换英雄重置回默认必杀技页签，同时保持左侧列表滚动条位置不回顶
    lobby.setTab('knights');
    const rosterListBefore = host.querySelector<HTMLElement>('.armoryRosterList');
    if (rosterListBefore && rosterListBefore.scrollHeight > rosterListBefore.clientHeight + 4) {
      const targetTop = Math.min(120, rosterListBefore.scrollHeight - rosterListBefore.clientHeight);
      rosterListBefore.scrollTop = targetTop;
      const beforeTop = rosterListBefore.scrollTop;
      host.querySelector<HTMLElement>('[data-knight-hero="gale"]')?.click();
      const rosterListAfter = host.querySelector<HTMLElement>('.armoryRosterList');
      assert(
        Boolean(rosterListAfter) && Math.abs((rosterListAfter?.scrollTop ?? 0) - beforeTop) <= 2,
        `骑士名册点击下方英雄后左侧滚动条应保持原位（期望 ${beforeTop}，实际 ${rosterListAfter?.scrollTop ?? 0}）`,
      );
    }
    for (const hId of HERO_IDS) {
      host.querySelector<HTMLButtonElement>(`[data-knight-hero="${hId}"]`)?.click();
      const tabImgs = [...host.querySelectorAll<HTMLImageElement>('.armorySkillTabIcon, .armoryTechIcon')];
      assert(
        tabImgs.length === 6 &&
          tabImgs.every(
            (img) =>
              !img.hidden &&
              (img.getAttribute('src') ?? '').includes(`/skillIcons/skill-${hId}-`) &&
              (img.getAttribute('src') ?? '').endsWith('.webp'),
          ),
        `骑士名册英雄 ${hId} 的全部 5 个技能页签与详情大图标均应挂载有效 WebP 技能图（无裂图）`,
      );
    }
    host.querySelector<HTMLButtonElement>('[data-knight-hero="chain"]')?.click();
    assert(
      host.querySelector<HTMLElement>('.armorySkillTabPanel')?.dataset.activeSkillSlot === '5' &&
        host.querySelector<HTMLElement>('.armoryDemoViewport')?.dataset.demoHero === 'chain' &&
        host.querySelector<HTMLElement>('.armoryDemoViewport')?.dataset.demoSlot === '5',
      '在骑士名册切换查看另一位英雄时，应自动重置为默认展示该英雄的必杀技页签与对应演示',
    );
    const heroJumpBtn = host.querySelector<HTMLButtonElement>('[data-goto-campaign-chapter="ch4_chain"]');
    assert(heroJumpBtn !== null, '骑士名册查看未解锁骑士时应提供前往英雄战役对应章节按钮');
    heroJumpBtn?.click();
    assert(
      lobby.getTab() === 'campaign',
      '点击前往英雄战役按钮应跳转至英雄战役页签',
    );

    // 荣耀大道：15 个节点（12技能强化+3称号，无骑士节点），不论已解锁或未解锁点击均可悬浮窗查看描述
    lobby.setTab('road');
    assert(host.querySelectorAll('.roadNode').length === 15, '荣耀大道应渲染 15 个里程碑节点');
    assert(host.querySelectorAll('.roadNode.isHeroNode').length === 0, '荣耀大道不应再包含骑士里程碑木匾');
    assert(
      host.querySelector('[data-road-node="m_1080_quake_leap"]') !== null &&
        host.querySelector('[data-road-node="m_1200_gale_blade"]') !== null,
      '荣耀大道应包含震锤与风镰技能强化节点',
    );
    assert(host.querySelector('.roadRailBar') !== null, '荣耀大道应包含底部连续鎏金进度轨');
    assert(
      !(host.textContent ?? '').includes('科技') && !(host.textContent ?? '').includes('训练'),
      '荣耀大道不应残留“科技”或“训练”文案',
    );

    const unlockedNode = host.querySelector<HTMLElement>('[data-road-node="m_60_pull"]');
    unlockedNode?.click();
    const unlockedPop = host.querySelector<HTMLElement>('.roadMilestonePopover');
    assert(
      unlockedPop?.dataset.roadPopover === 'm_60_pull' &&
        unlockedPop.dataset.unlocked === '1' &&
        (unlockedPop.textContent ?? '').includes('远距钩矛') &&
        (unlockedPop.textContent ?? '').includes('70%'),
      '荣耀大道已解锁节点点击应弹出强化描述悬浮窗',
    );

    const lockedNode = host.querySelector<HTMLElement>('[data-road-node="m_1020_mirror_reflect"]');
    assert(!!lockedNode?.classList.contains('isLocked'), '1020杯棱镜反照当前应处于未解锁态');
    lockedNode?.click();
    const lockedPop = host.querySelector<HTMLElement>('.roadMilestonePopover');
    assert(
      lockedPop?.dataset.roadPopover === 'm_1020_mirror_reflect' &&
        lockedPop.dataset.unlocked === '0' &&
        (lockedPop.textContent ?? '').includes('棱镜反照') &&
        (lockedPop.textContent ?? '').includes('未解锁'),
      '荣耀大道未解锁节点点击也应弹出强化描述悬浮窗',
    );
    host.querySelector<HTMLButtonElement>('.roadPopoverClose')?.click();
    assert(host.querySelector('.roadMilestonePopover') === null, '点击关闭按钮应收起荣耀大道悬浮说明窗');

    lobby.dispose();

    // 专项验证：v8 新号直接进入主界面 -> 顶栏新手引导带明显指向提示与红色 New（玩家可点引导或直接点开始匹配 PvP） -> 胜场宝箱计时开箱得金币解锁荣耀节点
    const freshNStorage = memoryMetaStorage();
    const freshNMeta = createMetaStore(freshNStorage);
    let freshPickedHero = 'hook';
    let tutorialClicked = 0;
    let directPvpStarted = '';
    const freshLobby = createLobbyView(host, {
      meta: freshNMeta,
      getHero: () => freshPickedHero as 'hook',
      onPickHero: (h) => {
        freshPickedHero = h;
      },
      onStartMatch: (choice) => {
        directPvpStarted = choice;
      },
      onStartTutorial: () => {
        tutorialClicked += 1;
      },
      onOpenHelp: () => {},
      onOpenSettings: () => {},
    });
    freshLobby.show('play');
    assert(
      freshNMeta.isTutorialNew() &&
        host.querySelector('[data-lobby-action="start-tutorial"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-tutorial-guide="1"]') !== null &&
        host.querySelectorAll('.lobbyModePill .lobbyNewBadge').length === 0 &&
        host.querySelectorAll('.lobbyAvatarOrb .lobbyNewBadge').length === 0 &&
        host.querySelectorAll('.lobbyBattleChestSlot').length === CHEST_SLOT_COUNT &&
        (host.querySelector('.lobbyMatchBtnStake')?.textContent ?? '').includes('平/败 +15'),
      '新号初始直接进入主界面时，新手引导应显示明显指向提示气泡与红色 New 标记，4 个胜场宝箱位展示在主界面，且见习草场匹配按钮显示平/败 +15',
    );
    // 玩家可直接点击开始匹配打 PvP，不被新手引导强制拦截
    host.querySelector<HTMLButtonElement>('[data-lobby-action="start-match"]')?.click();
    assert(directPvpStarted === 'arenaBrawl', '新号在主界面无需先过新手引导即可直接发起破阵擂台 PvP 匹配');

    // 点击新手引导后，指向提示气泡与红色 New 标记均应立即消失并触发引导回调
    host.querySelector<HTMLButtonElement>('[data-lobby-action="start-tutorial"]')?.click();
    assert(
      tutorialClicked === 1 &&
        !freshNMeta.isTutorialNew() &&
        host.querySelector('[data-lobby-action="start-tutorial"] .lobbyNewBadge') === null &&
        host.querySelector('[data-tutorial-guide="1"]') === null,
      '点击新手引导后应启动新手引导，并立即消除其指向提示与红色 New 标记',
    );
    freshNMeta.completeTutorial();
    assert(
      !freshNMeta.isPveUnlocked() && host.querySelectorAll('.lobbyNewBadge').length === 0,
      '尚未打首局破阵擂台时，PvE 与皇家马球仍未开启，大厅不应出现其他 New 标记',
    );
    freshNMeta.recordMatch({
      matchId: 'fresh-n-ab-1',
      mode: 'arenaBrawl',
      hero: 'hook',
      winner: 'blue',
      playerTeam: 'red',
      practice: false,
      scoreText: '2:6',
    });
    assert(
      freshNMeta.isPveUnlocked() &&
        freshNMeta.isChapterNew('ch1_hook') &&
        freshNMeta.isPvpChoiceNew('royalPolo') &&
        host.querySelectorAll('.lobbyBattleChestSlot.is-empty').length === CHEST_SLOT_COUNT &&
        host.querySelector('.lobbyModePill[data-lobby-mode="royalPolo"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('.lobbyPveQuickBtn .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-lobby-nav="campaign"] .lobbyNewBadge')?.textContent?.trim() === 'New',
      '首局破阵擂台战败应同时开启英雄战役与皇家马球（不掉落胜场宝箱），皇家马球胶囊与战役入口显示红色 New',
    );
    // 赢下 2 局 PvP：掉落 5 分钟见习木箱 -> UI 点击宝箱开始解锁 -> 秒开完成后点击领取金币 -> 荣耀大道消耗金币解锁 60 杯节点
    freshNMeta.recordMatch({
      matchId: 'fresh-win-chest-1',
      mode: 'arenaBrawl',
      hero: 'hook',
      winner: 'red',
      playerTeam: 'red',
      practice: false,
      scoreText: '6:2',
    });
    freshNMeta.recordMatch({
      matchId: 'fresh-win-chest-2',
      mode: 'arenaBrawl',
      hero: 'hook',
      winner: 'red',
      playerTeam: 'red',
      practice: false,
      scoreText: '6:3',
    });
    const chestSlot0 = host.querySelector<HTMLButtonElement>('[data-battle-chest-slot="0"]');
    assert(
      chestSlot0?.dataset.chestState === 'sealed' &&
        (chestSlot0.textContent ?? '').includes('见习木箱') &&
        (chestSlot0.textContent ?? '').includes('5分'),
      'PvP 获胜后主界面 0 号宝箱槽应显示待解锁的 5 分钟见习木箱',
    );
    chestSlot0?.click();
    assert(
      host.querySelector<HTMLElement>('[data-battle-chest-slot="0"]')?.dataset.chestState === 'unlocking',
      '点击待解锁宝箱后应进入解锁倒计时态',
    );
    freshNMeta.gmInstantReadyChests();
    assert(
      host.querySelector<HTMLElement>('[data-battle-chest-slot="0"]')?.dataset.chestState === 'ready',
      '宝箱倒计时完成后应进入黄金可开启态',
    );
    host.querySelector<HTMLButtonElement>('[data-battle-chest-slot="0"]')?.click();
    assert(
      freshNMeta.getState().gold === 60 &&
        host.querySelector('.lobbyGoldNum')?.textContent?.trim() === '60',
      '点击已解锁宝箱应领取 60 金币并实时刷新顶栏金币余额',
    );
    freshLobby.setTab('road');
    host.querySelector<HTMLButtonElement>('[data-claim-milestone="m_60_pull"]')?.click();
    assert(
      freshNMeta.isTechUnlocked('hookPull') && freshNMeta.getState().gold === 0,
      '在荣耀大道点击已达标节点解锁按钮应消耗 60 金币并解锁该荣耀节点',
    );
    freshLobby.setTab('play');
    host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="royalPolo"]')?.click();
    assert(
      !freshNMeta.isPvpChoiceNew('royalPolo') &&
        host.querySelector('.lobbyModePill[data-lobby-mode="royalPolo"] .lobbyNewBadge') === null,
      '点击新开启的「皇家马球」胶囊后，其红色 New 标记应立即消失',
    );
    freshNMeta.recordPveRun({
      matchId: 'fresh-n-ch1',
      chapterId: 'ch1_hook',
      cleared: true,
      grade: 'S',
      elapsedSec: 72,
      urgentCompleted: true,
    });
    freshNMeta.recordPveRun({
      matchId: 'fresh-n-ch2',
      chapterId: 'ch2_ring',
      cleared: true,
      grade: 'A',
      elapsedSec: 98,
      urgentCompleted: true,
    });
    assert(
      !freshNMeta.isHeroNew('hook') &&
        freshNMeta.isHeroNew('ring') &&
        freshNMeta.isChapterNew('ch3_nail') &&
        host.querySelector('.lobbyHeroSwitchChip .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('.lobbyPveQuickBtn .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-lobby-nav="knights"] .lobbyNewBadge')?.textContent?.trim() === 'New',
      '通关第二章解锁新骑士【磁环】与第三章后，顶中换骑铭牌、骑士名册入口与战役快捷入口应显示红色 New 标记',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-nav="knights"]')?.click();
    assert(
      freshLobby.getTab() === 'knights' &&
        host.querySelector('[data-knight-hero="hook"] .lobbyNewBadge') === null &&
        host.querySelector('[data-knight-hero="ring"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-knight-hero="nail"] .lobbyNewBadge') === null,
      '进入骑士名册后，新解锁骑士【磁环】行应带红色 New 标记，初始钩刺与未解锁钉壳不带 New',
    );
    host.querySelector<HTMLButtonElement>('[data-knight-hero="ring"]')?.click();
    assert(
      !freshNMeta.isHeroNew('ring') &&
        host.querySelector('[data-knight-hero="ring"] .lobbyNewBadge') === null,
      '在骑士名册点击新解锁骑士【磁环】后，其红色 New 标记应立即消失',
    );
    const reloadedNMeta = createMetaStore(freshNStorage);
    assert(
      !reloadedNMeta.isPvpChoiceNew('royalPolo') &&
        !reloadedNMeta.isHeroNew('ring') &&
        reloadedNMeta.isChapterNew('ch3_nail'),
      '点击消除红色 New 标记后的已读状态应持久化到存档，未点击的新章节仍保持 New 标记',
    );
    freshLobby.setTab('play');
    assert(
      host.querySelector('[data-lobby-nav="knights"] .lobbyNewBadge') === null &&
        host.querySelector('.lobbyHeroSwitchChip .lobbyNewBadge') === null,
      '返回匹配出战页后，已点击过的【磁环】与骑士名册入口及顶中铭牌不应再显示 New 标记',
    );
    freshNMeta.gmUnlockAllHeroes();
    assert(
      host.querySelector('.lobbyHeroSwitchCount')?.textContent?.trim() === '10/10' &&
        host.querySelector('.lobbyHeroSwitchChip .lobbyNewBadge')?.textContent?.trim() === 'New',
      '解锁全部英雄后，顶中换骑铭牌应显示 10/10 且展示红色 New 标记提醒前往名册查看新骑士',
    );
    // 验证出战斗返回大厅时皇冠未满 3 次不误播动画，满 3 次自动播动画并直发大量金币
    const goldBeforeBattleExit = freshNMeta.getState().gold;
    const crownsNow = freshNMeta.getState().crownProgress;
    assert(crownsNow > 0 && crownsNow < CROWN_CHEST_TARGET || crownsNow >= CROWN_CHEST_TARGET, '校验当前皇冠数');
    // 先把任何满 3 的排空，再构造 2/3 -> 出战斗回大厅（不触发） -> 再赢 1 局达 3/3 -> 出战斗回大厅（自动触发）
    freshLobby.hide();
    freshLobby.show('play');
    const baselineGold = freshNMeta.getState().gold;
    const remToTwo = (2 - freshNMeta.getState().crownProgress + CROWN_CHEST_TARGET) % CROWN_CHEST_TARGET;
    for (let k = 0; k < remToTwo; k += 1) {
      freshNMeta.recordMatch({
        matchId: `crown-prep-${k}`,
        mode: 'eightKill',
        hero: 'hook',
        winner: 'red',
        playerTeam: 'red',
        practice: false,
        scoreText: '8:2',
      });
    }
    assert(freshNMeta.getState().crownProgress === 2, '测试前置应处于 2/3 皇冠');
    freshLobby.hide();
    freshLobby.show('play');
    const crownHeaderAt2 = host.querySelector<HTMLElement>('.lobbyChestPlaque.isCrownHeaderA');
    const chestSlotsRowAt2 = host.querySelector<HTMLElement>('.lobbyChestSlotsRowA');
    const pipsAt2 = [...host.querySelectorAll<HTMLElement>('.lobbyCrownPipA')];
    assert(
      !host.querySelector('.lobbyCrownAutoBurst')?.classList.contains('isPlaying') &&
        freshNMeta.getState().crownProgress === 2 &&
        freshNMeta.getState().gold === baselineGold &&
        goldBeforeBattleExit >= 0 &&
        !!crownHeaderAt2 &&
        !!chestSlotsRowAt2 &&
        crownHeaderAt2.getBoundingClientRect().bottom <= chestSlotsRowAt2.getBoundingClientRect().top + 6 &&
        pipsAt2.length === 3 &&
        pipsAt2[0]!.getBoundingClientRect().left < pipsAt2[1]!.getBoundingClientRect().left &&
        pipsAt2[1]!.getBoundingClientRect().left < pipsAt2[2]!.getBoundingClientRect().left &&
        pipsAt2[0]!.dataset.filled === '1' &&
        pipsAt2[0]!.classList.contains('isFilled') &&
        pipsAt2[1]!.dataset.filled === '1' &&
        pipsAt2[1]!.classList.contains('isFilled') &&
        pipsAt2[2]!.dataset.filled === '0' &&
        pipsAt2[2]!.classList.contains('isGhost'),
      '2/3 皇冠时 4 宝箱上方应横向展示 2 枚实体金冠 + 1 枚虚影皇冠，且未满 3 冠不误触发开箱动画',
    );
    freshLobby.hide();
    freshNMeta.recordMatch({
      matchId: 'crown-hit-three',
      mode: 'eightKill',
      hero: 'hook',
      winner: 'red',
      playerTeam: 'red',
      practice: false,
      scoreText: '8:1',
    });
    assert(freshNMeta.getState().crownProgress === 3, '战斗结算刚满 3 皇冠尚未出战斗时应保持 3/3');
    freshLobby.show('play');
    const expectedBurstGold = crownChestGoldForArena(freshNMeta.currentArena().index);
    const pipsAt0 = [...host.querySelectorAll<HTMLElement>('.lobbyCrownPipA')];
    assert(
      Boolean(host.querySelector('.lobbyCrownAutoBurst')?.classList.contains('isPlaying')) &&
        freshNMeta.getState().crownProgress === 0 &&
        freshNMeta.getState().gold === baselineGold + expectedBurstGold &&
        pipsAt0.length === 3 &&
        pipsAt0.every((p) => p.dataset.filled === '0' && p.classList.contains('isGhost')),
      '战斗满 3 次皇冠后退出战斗返回大厅时，应自动播放开箱动画并发放金币，上方三皇冠重置为 3 枚虚影态',
    );
    freshLobby.dispose();

    const mm = createMatchmakingOverlay(host);
    let cancelled = false;
    mm.start({
      modeChoice: 'royalPolo',
      playerHero: 'hook',
      playerTrophies: 145,
      playerTitle: '见习骑士',
      onReady: () => {},
      onCancel: () => {
        cancelled = true;
      },
      queueMs: 5000,
      versusMs: 5000,
    });
    assert(
      mm.isActive() &&
        (host.querySelector('.mmModeBrief')?.textContent ?? '').includes(
          pvpModeBrief('royalPolo').summary,
        ),
      '匹配浮层启动后应处于激活态并展示当前 PvP 玩法的独立简明说明',
    );
    host.querySelector<HTMLButtonElement>('[data-mm-action="cancel"]')?.click();
    assert(cancelled && !mm.isActive(), '点击取消匹配应退回大厅');
    mm.dispose();

    let returnedLobby = false;
    const rp = createResultPanel(host, () => {}, {
      onReturnLobby: () => {
        returnedLobby = true;
      },
    });
    rp.sync(dummyResultSnap(), { rank: w4 });
    const resOverlay = host.querySelector<HTMLElement>('.resultOverlay');
    assert(!!resOverlay?.classList.contains('isOn') && host.querySelector('.resultRankBox.isOn') !== null, '结算板应展示段位与奖杯变动区');
    assert(!(resOverlay?.textContent ?? '').includes('训练点'), '结算板不应再展示训练点文案');
    assert(host.querySelector('.resultPanelClose') === null, '战斗结算面板不允许存在关闭按钮');
    resOverlay?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    resOverlay?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    assert(resOverlay?.classList.contains('isOn') === true, '战斗结束后点击弹框外侧遮罩不得使结算弹框消失');
    host.querySelector<HTMLButtonElement>('[data-result-action="lobby"]')?.click();
    assert(returnedLobby, '结算板应支持一键返回大厅');
    assert(host.querySelector('.techFab') === null, '局内不应再渲染训练悬浮按钮');

    // 验证主页面 UI 统一贴合场上四边，浏览器窗口拉高或拉宽时不随窗口边缘外漂
    const stageHost = document.createElement('div');
    document.body.appendChild(stageHost);
    try {
      const stageMeta = createMetaStore(memoryMetaStorage());
      stageMeta.markTutorialSeen();
      const stageLobby = createLobbyView(stageHost, {
        meta: stageMeta,
        getHero: () => 'hook',
        onPickHero: () => {},
        onStartMatch: () => {},
        onOpenHelp: () => {},
        onOpenSettings: () => {},
      });
      stageLobby.show('play');
      const zeroInsets = { top: 0, right: 0, bottom: 0, left: 0 };

      const checkFieldLocked = (winW: number, winH: number) => {
        stageHost.style.cssText = `position:fixed;left:0;top:0;width:${winW}px;height:${winH}px`;
        const st = computeLandscapeStage(winW, winH, zeroInsets);
        applyStageVars(stageHost, st, winW, winH);
        const fieldRect = stageHost.querySelector<HTMLElement>('.lobbyFieldBox')!.getBoundingClientRect();
        const topPlaque = stageHost.querySelector<HTMLElement>('.lobbyTopPlaque')!.getBoundingClientRect();
        const heroHeader = stageHost.querySelector<HTMLElement>('.lobbyHeroHeaderWrap')!.getBoundingClientRect();
        const bottomLeft = stageHost.querySelector<HTMLElement>('.lobbyBottomLeftDockA')!.getBoundingClientRect();
        const topRight = stageHost.querySelector<HTMLElement>('.lobbyTopControls')!.getBoundingClientRect();
        const bottomRight = stageHost.querySelector<HTMLElement>('.lobbyBottomRightA')!.getBoundingClientRect();
        assert(
          Math.abs(fieldRect.left - st.x) < 1.5 &&
            Math.abs(fieldRect.top - st.y) < 1.5 &&
            Math.abs(fieldRect.width - st.width) < 1.5 &&
            Math.abs(fieldRect.height - st.height) < 1.5,
          `主页面场上容器应严格对齐绿茵比武场地矩形 (${winW}×${winH})`,
        );
        for (const r of [topPlaque, heroHeader, bottomLeft, topRight, bottomRight]) {
          assert(
            r.left >= st.x - 1 &&
              r.right <= st.x + st.width + 1 &&
              r.top >= st.y - 1 &&
              r.bottom <= st.y + st.height + 1,
            `主页面所有角落/侧边 UI 均应落在比武场地内部而非贴浏览器窗口外缘 (${winW}×${winH})`,
          );
        }
        // 打开每日悬赏榜居中弹窗时，层级应高于顶栏且完整落在绿茵场地内不与左上角段位头像框重叠
        stageHost.querySelector<HTMLButtonElement>('[data-lobby-action="toggle-bounties"]')?.click();
        const bountyOverlay = stageHost.querySelector<HTMLElement>('.lobbyBountyModalOverlay');
        const bountyModal = stageHost.querySelector<HTMLElement>('.lobbyBountyModal');
        const beamEl = stageHost.querySelector<HTMLElement>('.lobbyTopBeam');
        const modalRect = bountyModal?.getBoundingClientRect();
        assert(
          !!bountyOverlay &&
            !bountyOverlay.hidden &&
            !!bountyModal &&
            !!modalRect &&
            Number(getComputedStyle(bountyOverlay).zIndex || 0) > Number(getComputedStyle(beamEl!).zIndex || 0) &&
            modalRect.left >= st.x - 1 &&
            modalRect.right <= st.x + st.width + 1 &&
            modalRect.top >= topPlaque.bottom - 2 &&
            modalRect.bottom <= st.y + st.height + 1 &&
            bountyModal.scrollHeight <= bountyModal.clientHeight + 2,
          `每日悬赏榜居中弹窗应完整落在比武场地内、位于顶栏下方且一屏展示无溢出 (${winW}×${winH})`,
        );
        stageHost.querySelector<HTMLButtonElement>('[data-lobby-action="toggle-bounties"]')?.click();
        return {
          st,
          relTopLeftX: topPlaque.left - st.x,
          relTopLeftY: topPlaque.top - st.y,
          relBottomRightX: st.x + st.width - bottomRight.right,
          relBottomRightY: st.y + st.height - bottomRight.bottom,
        };
      };

      const tallA = checkFieldLocked(1280, 680);
      const tallB = checkFieldLocked(1280, 1080);
      assert(
        tallB.st.y > 160 &&
          Math.abs(tallA.relTopLeftY - tallB.relTopLeftY) < 0.5 &&
          Math.abs(tallA.relBottomRightY - tallB.relBottomRightY) < 0.5,
        '浏览器窗口纵向拉高时，主页面上下 UI 应始终贴合场上边线，不得随窗口顶底外漂',
      );

      const wideA = checkFieldLocked(1650, 700);
      const wideB = checkFieldLocked(2480, 700);
      assert(
        wideB.st.x > 350 &&
          Math.abs(wideA.relTopLeftX - wideB.relTopLeftX) < 0.5 &&
          Math.abs(wideA.relBottomRightX - wideB.relBottomRightX) < 0.5,
        '浏览器窗口横向拉宽时，主页面左右 UI 应始终贴合场上边线，不得随窗口左右外漂',
      );

      // 验证主界面左下三大按钮（骑士名册 / 英雄战役 / 荣耀大道）进入后均可通过左上【返回主界面】、木板右上【×】、Esc 键与草地空白点击顺畅返回
      stageMeta.gmUnlockAllPvp();
      stageLobby.show('play');

      // 1) 骑士名册 -> 左上【← 返回主界面】按钮
      stageHost.querySelector<HTMLButtonElement>('[data-lobby-nav="knights"]')?.click();
      assert(
        stageLobby.getTab() === 'knights' &&
          stageHost.querySelector('[data-lobby-action="back-home"]') !== null &&
          stageHost.querySelector('[data-lobby-action="close-board"]') !== null,
        '点击左下骑士名册应进入骑士名册，同时显示左上返回主界面按钮与木板右上关闭按钮',
      );
      stageHost.querySelector<HTMLButtonElement>('[data-lobby-action="back-home"]')?.click();
      assert(stageLobby.getTab() === 'play', '在骑士名册点击左上【返回主界面】按钮应立即返回主界面');

      // 2) 英雄战役 -> 木板右上【×】关闭按钮
      stageHost.querySelector<HTMLButtonElement>('[data-lobby-nav="campaign"]')?.click();
      assert(stageLobby.getTab() === 'campaign', '点击左下英雄战役应进入英雄战役页');
      stageHost.querySelector<HTMLButtonElement>('[data-lobby-action="close-board"]')?.click();
      assert(stageLobby.getTab() === 'play', '在英雄战役点击木板右上【×】按钮应立即返回主界面');

      // 3) 荣耀大道 -> Esc 快捷键 & 草地空白区点击返回
      stageHost.querySelector<HTMLButtonElement>('[data-lobby-nav="road"]')?.click();
      assert(stageLobby.getTab() === 'road', '点击左下荣耀大道应进入荣耀大道页');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      assert(stageLobby.getTab() === 'play', '在二级页按 Esc 键应立即返回主界面');

      stageHost.querySelector<HTMLButtonElement>('[data-lobby-nav="road"]')?.click();
      assert(stageLobby.getTab() === 'road', '再次进入荣耀大道页');
      stageHost
        .querySelector<HTMLElement>('.lobbyStageBody')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      assert(stageLobby.getTab() === 'play', '在二级页点击木板外侧草地空白区应返回主界面');

      stageLobby.dispose();
    } finally {
      stageHost.remove();
    }
  } finally {
    host.remove();
  }
}
