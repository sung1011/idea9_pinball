import { HERO_IDS } from '../heroes/heroIds';
import { heroAvatarUrl, heroStandeeUrl } from '../heroes/heroAvatars';
import { createMetaStore, META_SAVE_KEY, META_SAVE_VERSION, memoryMetaStorage } from './metaSave';
import {
  ARENA_TIERS,
  CROWN_CHEST_TARGET,
  DOUBLE_VOUCHER_BONUS,
  PVP_CHOICE_UNLOCK_ORDER,
  TROPHY_MILESTONES,
  arenaFloorFor,
  arenaForTrophies,
  computeMatchTrophyDelta,
  milestoneForHero,
} from './rankSystem';
import { TECH_SAVE_KEY } from './techSave';
import { createLobbyView } from '../ui/lobbyView';
import { createMatchmakingOverlay } from '../ui/matchmakingOverlay';
import { createResultPanel } from '../ui/resultPanel';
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
    PVP_CHOICE_UNLOCK_ORDER.join('/') === 'eightKill/fourTeams/controlPoint/bounty8/royalPolo/random',
    'PvP 玩法解锁顺序应为 八杀 -> 四军争霸 -> 占点 -> 八骑赏金 -> 皇家马球 -> 随机',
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

  // MetaStore 完整成长闭环：初始需先过新手引导，且全部英雄与全部 PvP 初始锁定；逐章通关 PvE 解锁对应英雄，首通第一章解锁全部 PvP
  const storage = memoryMetaStorage();
  const meta = createMetaStore(storage);
  assert(
    meta.getState().version === META_SAVE_VERSION &&
      meta.getState().tutorialCompleted === false &&
      meta.unlockedHeroes().length === 0 &&
      !meta.isHeroUnlocked('hook') &&
      !meta.isHeroUnlocked('ring') &&
      !meta.isPvpUnlocked(),
    '新档默认应标记 tutorialCompleted=false，且初始锁定全部英雄与全部 PvP',
  );
  meta.completeTutorial();
  assert(
    meta.getState().tutorialCompleted === true &&
      meta.unlockedHeroes().length === 0 &&
      !meta.isPvpUnlocked(),
    '仅完成新手引导后仍应保持 0 解锁英雄与全部 PvP 锁定，须打通 PvE 第一章方可解锁钩刺与全部 PvP',
  );
  assert(!meta.isTechUnlocked('hookPull') && !meta.combatTechSnapshot().pull, '新档远距钩矛应锁定');
  assert(!meta.claimMilestone('m_60_pull').ok, '未达 60 杯不能领取远距钩矛');

  // 初始全部 PvP 锁定，英雄战役须按章节顺序推进（未过第一章不可跳章挑战第二章）
  assert(
    meta.isChapterUnlocked('ch1_hook') &&
      !meta.isChapterUnlocked('ch2_ring') &&
      meta.chapterPrerequisite('ch2_ring')?.id === 'ch1_hook',
    '初始未完成第一章时，仅第一章可出征，第二章应处于需先通关第一章的前置锁定态',
  );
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
    const lockedPills = [...gateHost.querySelectorAll<HTMLButtonElement>('.lobbyModePill')];
    assert(
      lockedPills.length === 6 &&
        lockedPills.every((p) => p.dataset.pvpLocked === '1' && p.classList.contains('isPvpLocked') && !p.classList.contains('isOn')),
      '初始未通关 PvE 第一章时，全部 6 个 PvP 玩法胶囊均应处于锁定态',
    );
    const lockedOrbs = [...gateHost.querySelectorAll<HTMLButtonElement>('.lobbyAvatarOrb')];
    assert(
      lockedOrbs.every((o) => o.classList.contains('isLocked') && !o.classList.contains('isEquipped')),
      '初始未通关 PvE 时，主大厅英雄轮盘全部骑士均应处于锁定态',
    );
    lockedPills[1]?.click();
    assert(
      meta.getState().preferredMode === 'eightKill' &&
        (gateHost.querySelector('.lobbyToast.isOn')?.textContent ?? '').includes('第一章'),
      'PvP 锁定期间点击任意 PvP 胶囊不得切换玩法，且应提示先通关英雄战役第一章',
    );
    const lockedMatchBtn = gateHost.querySelector<HTMLButtonElement>('[data-lobby-action="start-match"]');
    assert(
      lockedMatchBtn?.dataset.pvpLocked === '1' && lockedMatchBtn.classList.contains('isPvpLocked'),
      '初始状态下主大厅开始匹配按钮应处于 PvP 锁定态',
    );
    lockedMatchBtn?.click();
    assert(
      gateStarted === '' && gateLobby.getTab() === 'campaign',
      '初始 PvP 锁定状态下点击主匹配按钮不得启动 PvP，应引导跳转至英雄战役第一章',
    );
    assert(
      gateHost.querySelectorAll('.campaignActGoal').length === 3 &&
        gateHost.querySelector('.campaignActGoal.is-flag') !== null &&
        gateHost.querySelector('.campaignActGoal.is-siege') !== null &&
        gateHost.querySelector('.campaignActGoal.is-boss') !== null,
      '英雄战役页应分色清晰标出三幕主目标',
    );
    const ch1RowInit = gateHost.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch1_hook"]');
    const ch2RowInit = gateHost.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch2_ring"]');
    assert(
      ch1RowInit?.dataset.campaignUnlocked === '1' &&
        !ch1RowInit.classList.contains('isLocked') &&
        ch2RowInit?.dataset.campaignUnlocked === '0' &&
        ch2RowInit.classList.contains('isLocked'),
      '初始状态下第一章应可出征，第二章列表项应显示为未开启锁定态',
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
    assert(launchedCampaign === 'ch1_hook', '初始状态下点击第一章出征按钮应正常启动第一章');
    gateLobby.dispose();
  } finally {
    gateHost.remove();
  }

  // GM 一键解锁所有英雄：解锁全 9 位英雄并开启全部 PvP，同时保持 0 荣耀杯、未解锁强化且不伪造 PvE 记录
  const heroGmStorage = memoryMetaStorage();
  const heroGmMeta = createMetaStore(heroGmStorage);
  assert(heroGmMeta.unlockedHeroes().length === 0 && !heroGmMeta.isPvpUnlocked(), 'GM 测前应 0 英雄且 PvP 锁定');
  const heroGmRes = heroGmMeta.gmUnlockAllHeroes();
  assert(
    heroGmRes.ok &&
      heroGmMeta.isPvpUnlocked() &&
      heroGmMeta.unlockedHeroes().length === HERO_IDS.length &&
      HERO_IDS.every((h) => heroGmMeta.isHeroUnlocked(h)) &&
      heroGmMeta.getState().trophies === 0 &&
      !heroGmMeta.isTechUnlocked('hookPull') &&
      Object.keys(heroGmMeta.getState().pveRecords).length === 0,
    'GM 解锁所有英雄应解锁全骑士并开启 PvP，且不改动荣耀杯、强化与 PvE 通关记录',
  );
  const heroGmReload = createMetaStore(heroGmStorage);
  assert(heroGmReload.unlockedHeroes().length === HERO_IDS.length && heroGmReload.isPvpUnlocked(), 'GM 解锁所有英雄应持久化生效');

  // 通关 PvE 第一章：解锁对应英雄【钩刺】、立即开启全部 PvP，并解锁第二章挑战资格（第三章仍锁定，不可跳章）
  const ch1Clear = meta.recordPveRun({
    matchId: 'pve-ch1-init',
    chapterId: 'ch1_hook',
    cleared: true,
    grade: 'S',
    elapsedSec: 96,
    urgentCompleted: true,
  });
  assert(
    ch1Clear.newlyUnlockedHero === 'hook' &&
      ch1Clear.newlyUnlockedPvp === true &&
      meta.isHeroUnlocked('hook') &&
      !meta.isHeroUnlocked('ring') &&
      meta.isPvpUnlocked() &&
      meta.unlockedPvpChoices().join('/') === 'eightKill' &&
      meta.isPvpChoiceUnlocked('eightKill') &&
      !meta.isPvpChoiceUnlocked('fourTeams') &&
      !meta.isPvpChoiceUnlocked('controlPoint') &&
      !meta.isPvpChoiceUnlocked('bounty8') &&
      !meta.isPvpChoiceUnlocked('royalPolo') &&
      !meta.isPvpChoiceUnlocked('random') &&
      meta.isChapterCleared('ch1_hook') &&
      meta.isChapterUnlocked('ch2_ring') &&
      meta.chapterPrerequisite('ch2_ring') === null &&
      !meta.isChapterUnlocked('ch3_nail'),
    '首通第一章后应永久解锁【钩刺】并仅先解锁 PvP「八杀」（其余 PvP 模式保持锁定），同时解锁第二章挑战资格',
  );
  meta.setPreferredMode('fourTeams');
  assert(meta.getState().preferredMode === 'eightKill', '四军争霸未解锁前不得切换为默认匹配模式');

  // 验证 PvP 按顺序各打 1 局（不论输赢平）逐一解锁：八杀 -> 四军争霸 -> 占点 -> 八骑赏金 -> 皇家马球 -> 随机
  const seqMeta = createMetaStore(memoryMetaStorage());
  seqMeta.recordPveRun({
    matchId: 'seq-pve-1',
    chapterId: 'ch1_hook',
    cleared: true,
    grade: 'B',
    elapsedSec: 120,
    urgentCompleted: false,
  });
  assert(seqMeta.unlockedPvpChoices().join('/') === 'eightKill', '开启 PvP 初始应仅解锁八杀');
  const s1 = seqMeta.recordMatch({
    matchId: 'seq-1',
    mode: 'eightKill',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    practice: false,
    scoreText: '3:8',
  });
  assert(
    s1.outcome === 'loss' &&
      s1.newlyUnlockedPvpChoice === 'fourTeams' &&
      seqMeta.unlockedPvpChoices().join('/') === 'eightKill/fourTeams',
    '打过 1 次八杀（即使战败）应立即解锁四军争霸，且占点仍锁定',
  );
  const s2 = seqMeta.recordMatch({
    matchId: 'seq-2',
    mode: 'fourTeams',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 4,
    practice: false,
    scoreText: '第4名 (2分)',
  });
  assert(
    s2.outcome === 'loss' &&
      s2.newlyUnlockedPvpChoice === 'controlPoint' &&
      seqMeta.unlockedPvpChoices().join('/') === 'eightKill/fourTeams/controlPoint',
    '打过 1 次四军争霸（即使战败）应立即解锁占点，且八骑赏金仍锁定',
  );
  const s3 = seqMeta.recordMatch({
    matchId: 'seq-3',
    mode: 'controlPoint',
    hero: 'hook',
    winner: 'draw',
    playerTeam: 'red',
    practice: false,
    scoreText: '60:60',
  });
  assert(
    s3.outcome === 'draw' &&
      s3.newlyUnlockedPvpChoice === 'bounty8' &&
      seqMeta.unlockedPvpChoices().join('/') === 'eightKill/fourTeams/controlPoint/bounty8',
    '打过 1 次占点（平局）应立即解锁八骑赏金，且皇家马球仍锁定',
  );
  const s4 = seqMeta.recordMatch({
    matchId: 'seq-4',
    mode: 'bounty8',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 8,
    practice: false,
    scoreText: '第8名 (80分)',
  });
  assert(
    s4.outcome === 'loss' &&
      s4.newlyUnlockedPvpChoice === 'royalPolo' &&
      seqMeta.unlockedPvpChoices().join('/') === 'eightKill/fourTeams/controlPoint/bounty8/royalPolo',
    '打过 1 次八骑赏金（战败）应立即解锁皇家马球，且随机仍锁定',
  );
  const s5 = seqMeta.recordMatch({
    matchId: 'seq-5',
    mode: 'royalPolo',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '3:1',
  });
  assert(
    s5.outcome === 'win' &&
      s5.newlyUnlockedPvpChoice === 'random' &&
      seqMeta.unlockedPvpChoices().join('/') === 'eightKill/fourTeams/controlPoint/bounty8/royalPolo/random',
    '打过 1 次皇家马球后应解锁最终的随机模式',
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
      meta.getState().trophies === 0 &&
      meta.getState().crownProgress === 2,
    '通关英雄战役第二章应永久解锁对应英雄【磁环】并开启第三章挑战（第四章仍保持前置锁定）',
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
  assert(prac.practice && prac.trophy.delta === 0 && meta.getState().trophies === 0, '练习模式不得结算奖杯');

  // 连赢 3 局：0 -> 30 -> 60 -> 95(3连胜+5)，同时积满皇冠宝箱
  const w1 = meta.recordMatch({
    matchId: 'm1',
    mode: 'eightKill',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '8:4',
  });
  assert(w1.settled && w1.trophy.after === 30 && w1.crownProgress === 3, '首胜应升至 30 杯与累计 3 皇冠');
  const dup = meta.recordMatch({
    matchId: 'm1',
    mode: 'eightKill',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '8:4',
  });
  assert(dup.duplicate && meta.getState().trophies === 30, '重复 matchId 不得重复加杯');

  const w2 = meta.recordMatch({
    matchId: 'm2',
    mode: 'controlPoint',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '100:60',
  });
  assert(w2.trophy.after === 60 && w2.newlyClaimable === 1, '60杯应触发 1 个可领取节点（远距钩矛）');
  assert(meta.claimMilestone('m_60_pull').ok, '达到 60 杯应可领取远距钩矛');
  assert(meta.isTechUnlocked('hookPull') && meta.combatTechSnapshot().pull, '领取后远距钩矛应立即启用');
  assert(meta.toggleTech('hookPull').ok && !meta.combatTechSnapshot().pull, '应支持关闭已解锁强化');
  assert(meta.toggleTech('hookPull').ok && meta.combatTechSnapshot().pull, '应支持重新开启已解锁强化');

  const w3 = meta.recordMatch({
    matchId: 'm3',
    mode: 'royalPolo',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '3:1',
  });
  assert(w3.trophy.after === 95 && w3.chestReady && meta.getState().crownProgress >= CROWN_CHEST_TARGET, '三胜应积满皇冠宝箱');
  const chest = meta.openCrownChest();
  assert(chest.ok && chest.voucherGranted === 1 && meta.getState().doubleVoucherCount === 1, '开启皇冠宝箱应发双倍券');

  // 第四胜消耗双倍券：95 + 30 + 5 + 15 = 145
  const w4 = meta.recordMatch({
    matchId: 'm4',
    mode: 'royalPolo',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '3:0',
  });
  assert(
    w4.trophy.after === 145 && w4.trophy.consumedVoucher && meta.getState().doubleVoucherCount === 0,
    '四胜应消耗双倍券并升至 145 杯',
  );

  // 全服账号初始化校验：低于 v6 的旧版存档与 ks.techSave 均应重置为初始新号（0杯、0解锁英雄、PvP锁定、tutorialCompleted=false）
  const legacyStorage = memoryMetaStorage({
    [META_SAVE_KEY]: JSON.stringify({
      version: 5,
      trophies: 520,
      bestTrophies: 520,
      unlockedHeroes: ['hook', 'ring', 'chain'],
      tutorialCompleted: true,
    }),
    [TECH_SAVE_KEY]: JSON.stringify({
      version: 1,
      points: 40,
      unlockedHeroes: ['hook', 'ring', 'chain'],
      litTechs: ['hookPull', 'hookStab'],
    }),
  });
  const resetLegacy = createMetaStore(legacyStorage);
  assert(
    resetLegacy.getState().version === META_SAVE_VERSION &&
      resetLegacy.getState().trophies === 0 &&
      resetLegacy.unlockedHeroes().length === 0 &&
      !resetLegacy.isPvpUnlocked() &&
      !resetLegacy.isTechUnlocked('hookPull') &&
      resetLegacy.getState().tutorialCompleted === false,
    '旧版存档与 ks.techSave 均应统一初始化为 v6 初始号（全部英雄与 PvP 锁定，先完成新手引导）',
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
    lobby.show('play');
    const allModePills = [...host.querySelectorAll<HTMLButtonElement>('.lobbyModePill')];
    assert(
      lobby.isVisible() &&
        allModePills.length === 6 &&
        allModePills.map((p) => p.dataset.lobbyMode).join('/') ===
          'eightKill/fourTeams/controlPoint/bounty8/royalPolo/random',
      '大厅应按解锁顺序展示 6 玩法胶囊：八杀/四军争霸/占点/八骑赏金/皇家马球/随机',
    );
    const fourPill = host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="fourTeams"]');
    const cpPill = host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="controlPoint"]');
    const bountyPill = host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="bounty8"]');
    const eightPill = host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="eightKill"]');
    assert(
      (cpPill?.textContent ?? '').includes('圣坛') && !(cpPill?.textContent ?? '').includes('占点'),
      '主大厅模式胶囊应显示更名后的「圣坛」而非旧名「占点」',
    );
    const heroPickerRow = host.querySelector<HTMLElement>('.lobbyHeroPickerRow');
    const skillBarRow = host.querySelector<HTMLElement>('.lobbySkillBarRow');
    assert(
      !!heroPickerRow &&
        !!skillBarRow &&
        heroPickerRow.querySelectorAll('.lobbyAvatarOrb').length === 5 &&
        skillBarRow.querySelectorAll('.lobbyHexBadge').length === 5 &&
        heroPickerRow.getBoundingClientRect().bottom <= skillBarRow.getBoundingClientRect().top + 2,
      '主界面英雄与技能应采用上下布局：上层为英雄轮盘，下层为五技能徽章',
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
      eightPill?.dataset.pvpLocked === '0' &&
        fourPill?.dataset.pvpLocked === '0' &&
        cpPill?.dataset.pvpLocked === '1' &&
        cpPill.classList.contains('isPvpLocked') &&
        cpPill.querySelector('.lobbyModeLock') !== null,
      '打过八杀但尚未打四军争霸时，八杀与四军争霸已解锁，占点及后续模式应保持锁定并带锁图标',
    );
    const fourNewBadge = fourPill?.querySelector<HTMLElement>('.lobbyNewBadge') ?? null;
    const fourBadgeStyle = fourNewBadge ? getComputedStyle(fourNewBadge) : null;
    const fourBadgeRgb = fourBadgeStyle ? fourBadgeStyle.color : '';
    const rgbMatch = fourBadgeRgb.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    const badgeR = rgbMatch ? Number(rgbMatch[1]) : 0;
    const badgeG = rgbMatch ? Number(rgbMatch[2]) : 0;
    const badgeB = rgbMatch ? Number(rgbMatch[3]) : 0;
    assert(
      eightPill?.dataset.isNew === '0' &&
        eightPill.querySelector('.lobbyNewBadge') === null &&
        fourPill?.dataset.isNew === '1' &&
        fourNewBadge?.textContent?.trim() === 'New' &&
        fourBadgeStyle?.textTransform !== 'uppercase' &&
        badgeR >= 200 &&
        badgeR > badgeG * 2 &&
        badgeR > badgeB * 2 &&
        cpPill?.dataset.isNew === '0' &&
        cpPill.querySelector('.lobbyNewBadge') === null,
      '新开启尚未点击/游玩的四军争霸应带红色 New 标记，已游玩的八杀与未解锁的占点不应带 New 标记',
    );
    assert(
      host.querySelector<HTMLElement>('[data-lobby-hero="hook"]')?.dataset.isNew === '0' &&
        host.querySelector('[data-lobby-hero="hook"] .lobbyNewBadge') === null &&
        host.querySelector<HTMLElement>('[data-lobby-hero="ring"]')?.dataset.isNew === '1' &&
        host.querySelector('[data-lobby-hero="ring"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector<HTMLElement>('[data-lobby-hero="nail"]')?.dataset.isNew === '0' &&
        host.querySelector('[data-lobby-hero="nail"] .lobbyNewBadge') === null &&
        host.querySelector<HTMLElement>('.lobbyPveQuickBtn')?.dataset.isNew === '1' &&
        host.querySelector('.lobbyPveQuickBtn .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-lobby-nav="knights"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-lobby-nav="campaign"] .lobbyNewBadge')?.textContent?.trim() === 'New',
      '新解锁尚未点击的磁环、新开启的第三章快捷入口及对应底栏页签应显示红色 New 标记',
    );
    cpPill?.click();
    assert(
      meta.getState().preferredMode === 'eightKill' &&
        (host.querySelector('.lobbyToast.isOn')?.textContent ?? '').includes('四军争霸'),
      '点击未解锁的占点胶囊不得切换模式，且应提示先完成 1 局四军争霸解锁',
    );
    fourPill?.click();
    assert(
      meta.getState().preferredMode === 'fourTeams' &&
        host.querySelector<HTMLElement>('.lobbyModePill[data-lobby-mode="fourTeams"]')?.dataset.isNew === '0' &&
        host.querySelector('.lobbyModePill[data-lobby-mode="fourTeams"] .lobbyNewBadge') === null,
      '点击已新开启的四军争霸胶囊应切换模式并立即消除其红色 N 标记',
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
      boost1 !== null && (boost1.textContent ?? '').includes('加强说明') && (boost1.textContent ?? '').includes('70%'),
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

    const centerAvatarSrc = host.querySelector<HTMLImageElement>('.lobbyAvatarOrb.isCenter img')?.src ?? '';
    assert(centerAvatarSrc.includes('heroAvatars/avatar-hook.webp'), '大厅选人轮盘应渲染专属英雄头像');
    const standeeSrc = host.querySelector<HTMLImageElement>('.lobbyStandeeImg')?.src ?? '';
    assert(standeeSrc.includes('heroStandees/standee-hook.webp'), '大厅羊皮卷轴应渲染英雄与坐骑立绘');

    // 主界面选已通过战役第二章解锁的磁环 -> 立即切换并触发方向性切换动效；点未解锁的链生 -> 提示前往英雄战役第四章解锁
    assert(
      !host.querySelector('.lobbyLeftShowcase')?.classList.contains('isHeroSwitching'),
      '首次打开主界面未切换英雄时不应误触发切换动效',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-hero="ring"]')?.click();
    const switchedShowcase = host.querySelector<HTMLElement>('.lobbyLeftShowcase');
    assert(
      pickedHero === 'ring' &&
        (host.querySelector('.lobbyScrollHeroName')?.textContent ?? '') === '磁环' &&
        !!switchedShowcase?.classList.contains('isHeroSwitching') &&
        switchedShowcase.dataset.switchDir === 'next' &&
        host.querySelector<HTMLElement>('[data-lobby-hero="ring"]')?.dataset.isNew === '0' &&
        host.querySelector('[data-lobby-hero="ring"] .lobbyNewBadge') === null &&
        host.querySelector('[data-lobby-nav="knights"] .lobbyNewBadge') === null,
      '主界面点击新解锁的磁环应立即切换为实际出战英雄、触发正向入场切换动效并消除其红色 N 标记',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-hero="chain"]')?.click();
    const lockedToast = host.querySelector('.lobbyToast.isOn')?.textContent ?? '';
    assert(
      pickedHero === 'ring' &&
        lockedToast.includes('链生') &&
        lockedToast.includes('未解锁') &&
        lockedToast.includes('英雄战役') &&
        lockedToast.includes('第四章'),
      '主界面点击未解锁骑士应提示在英雄战役逐章通关至对应章节解锁',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-hero="hook"]')?.click();
    const switchedBackShowcase = host.querySelector<HTMLElement>('.lobbyLeftShowcase');
    assert(
      pickedHero === 'hook' &&
        !!switchedBackShowcase?.classList.contains('isHeroSwitching') &&
        switchedBackShowcase.dataset.switchDir === 'prev',
      '主界面点击左侧钩刺应切回钩刺出战并触发反向入场切换动效',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-skill-slot="1"]')?.click();
    assert(
      !host.querySelector('.lobbyLeftShowcase')?.classList.contains('isHeroSwitching'),
      '展开技能说明悬浮窗时不应重复播放英雄切换动效',
    );
    host.querySelector<HTMLButtonElement>('.lobbySkillPopClose')?.click();

    host.querySelector<HTMLButtonElement>('[data-lobby-action="start-match"]')?.click();
    assert(startedChoice !== '', '解锁首个英雄后点击开始匹配应触发 onStartMatch');

    // 英雄战役：9 章逐章解锁对应骑士，不可跳章；前两章通关后第三章已开启可出征，第四至六章与未开放的第七章保持锁定
    host.querySelector<HTMLButtonElement>('[data-lobby-nav="campaign"]')?.click();
    assert(lobby.getTab() === 'campaign', '点击底栏英雄战役页签应切入英雄战役页');
    assert(host.querySelectorAll('.campaignChapterItem').length === 9, '英雄战役应展示全部 9 章对应 9 位骑士列传');
    const ch2RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch2_ring"]');
    const ch3RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch3_nail"]');
    const ch4RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch4_chain"]');
    const ch5RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch5_arc"]');
    const ch6RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch6_well"]');
    const ch7RowAfter = host.querySelector<HTMLButtonElement>('[data-campaign-chapter="ch7_mirror"]');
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
        ch7RowAfter.classList.contains('isLocked'),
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
        (host.textContent ?? '').includes('解锁骑士'),
      '英雄战役页应标注通关解锁对应骑士，且不残留训练或科技文案',
    );

    // 骑士名册：显示骑士介绍、5 项技能说明与荣耀大道强化；未解锁骑士横幅按钮跳转到英雄战役对应章节
    lobby.setTab('knights');
    assert(host.querySelectorAll('.lobbyRosterItem').length === 9, '骑士名册应展示全部 9 位骑士');
    assert(
      !(host.textContent ?? '').includes('科技') && !(host.textContent ?? '').includes('训练'),
      '骑士名册不应残留“科技”或“训练”文案',
    );
    assert((host.querySelector('.armoryHeroDesc')?.textContent?.length ?? 0) >= 18, '骑士名册应显示骑士流派与背景介绍');
    assert(host.querySelectorAll('[data-armory-skill-slot]').length === 5, '骑士名册应完整展示该骑士 5 项技能说明');
    const rosterImgSrc = host.querySelector<HTMLImageElement>('.armoryAvatarImg')?.src ?? '';
    assert(rosterImgSrc.includes('heroAvatars/avatar-'), '骑士名册应使用专属英雄头像而非技能图标');

    const jumpBtn = host.querySelector<HTMLButtonElement>('[data-goto-road-milestone="m_150_stab"]');
    assert(jumpBtn !== null && (jumpBtn.textContent ?? '').includes('连刺流血'), '骑士名册技能下应显示其荣耀大道强化入口');
    jumpBtn?.click();
    assert(lobby.getTab() === 'road', '点击骑士名册中的荣耀大道强化应跳转到荣耀大道页签');
    const focusedStabNode = host.querySelector<HTMLElement>('[data-road-node="m_150_stab"]');
    const jumpedPop = host.querySelector<HTMLElement>('.roadMilestonePopover');
    assert(
      !!focusedStabNode?.classList.contains('isFocused') &&
        jumpedPop?.dataset.roadPopover === 'm_150_stab' &&
        (jumpedPop?.textContent ?? '').includes('连刺流血'),
      '跳转至荣耀大道后应高亮目标节点并自动弹出该强化项的悬浮描述窗',
    );

    // 骑士名册查看未解锁骑士（链生）：点击「前往英雄战役（第四章）→」应跳转到英雄战役页签
    lobby.setTab('knights');
    host.querySelector<HTMLButtonElement>('[data-knight-hero="chain"]')?.click();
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

    // 专项验证：新号引导 -> 首通第一章解锁【钩刺】与「八杀」 -> 各入口红色大写 N 标记点击即消失并持久化
    const freshNStorage = memoryMetaStorage();
    const freshNMeta = createMetaStore(freshNStorage);
    let freshPickedHero = 'hook';
    const freshLobby = createLobbyView(host, {
      meta: freshNMeta,
      getHero: () => freshPickedHero as 'hook',
      onPickHero: (h) => {
        freshPickedHero = h;
      },
      onStartMatch: () => {},
      onOpenHelp: () => {},
      onOpenSettings: () => {},
    });
    freshLobby.show('play');
    assert(
      host.querySelectorAll('.lobbyNewBadge').length === 0,
      '新手引导完成前全部 PvP 与英雄未开启，大厅不应出现任何红色 N 标记',
    );
    freshNMeta.completeTutorial();
    assert(
      freshNMeta.isChapterNew('ch1_hook') &&
        host.querySelector('.lobbyPveQuickBtn .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-lobby-nav="campaign"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('.lobbyModePill .lobbyNewBadge') === null,
      '完成新手引导开启英雄战役第一章后，快捷战役入口与英雄战役页签应显示红色 New 标记',
    );
    freshNMeta.recordPveRun({
      matchId: 'fresh-n-ch1',
      chapterId: 'ch1_hook',
      cleared: true,
      grade: 'S',
      elapsedSec: 72,
      urgentCompleted: true,
    });
    assert(
      freshNMeta.isHeroNew('hook') &&
        freshNMeta.isPvpChoiceNew('eightKill') &&
        freshNMeta.isChapterNew('ch2_ring') &&
        host.querySelector('.lobbyModePill[data-lobby-mode="eightKill"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-lobby-hero="hook"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('.lobbyPveQuickBtn .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-lobby-nav="knights"] .lobbyNewBadge')?.textContent?.trim() === 'New',
      '首通第一章解锁【钩刺】、开启「八杀」与第二章后，对应入口处均应出现红色 New 标记',
    );
    host.querySelector<HTMLButtonElement>('.lobbyModePill[data-lobby-mode="eightKill"]')?.click();
    assert(
      !freshNMeta.isPvpChoiceNew('eightKill') &&
        host.querySelector('.lobbyModePill[data-lobby-mode="eightKill"] .lobbyNewBadge') === null,
      '点击已选中的新开启玩法「八杀」胶囊后，其红色 New 标记应立即消失',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-nav="knights"]')?.click();
    assert(
      freshLobby.getTab() === 'knights' &&
        host.querySelector('[data-knight-hero="hook"] .lobbyNewBadge')?.textContent?.trim() === 'New' &&
        host.querySelector('[data-knight-hero="ring"] .lobbyNewBadge') === null,
      '点击底栏骑士名册进入后，新解锁骑士【钩刺】行应带红色 New 标记而未解锁骑士不带 New',
    );
    host.querySelector<HTMLButtonElement>('[data-knight-hero="hook"]')?.click();
    assert(
      !freshNMeta.isHeroNew('hook') &&
        host.querySelector('[data-knight-hero="hook"] .lobbyNewBadge') === null,
      '在骑士名册点击新解锁骑士【钩刺】后，其红色 New 标记应立即消失',
    );
    const reloadedNMeta = createMetaStore(freshNStorage);
    assert(
      !reloadedNMeta.isPvpChoiceNew('eightKill') &&
        !reloadedNMeta.isHeroNew('hook') &&
        reloadedNMeta.isChapterNew('ch2_ring'),
      '点击消除红色 New 标记后的已读状态应持久化到存档，未点击的新章节仍保持 New 标记',
    );
    freshLobby.setTab('play');
    assert(
      host.querySelector('[data-lobby-nav="knights"] .lobbyNewBadge') === null &&
        host.querySelector('[data-lobby-hero="hook"] .lobbyNewBadge') === null,
      '返回匹配出战页后，已点击过的【钩刺】与骑士名册底栏页签不应再显示 New 标记',
    );
    freshNMeta.gmUnlockAllHeroes();
    assert(
      host.querySelector('.lobbyTriArrow.isNext .lobbyNewBadge')?.textContent?.trim() === 'New',
      '轮盘可视范围外存在新解锁英雄时，右侧轮盘翻页箭头应提示红色 New 标记',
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
    assert(mm.isActive(), '匹配浮层启动后应处于激活态');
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
    resOverlay?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    resOverlay?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    assert(resOverlay?.classList.contains('isOn') === true, '战斗结束后点击弹框外侧遮罩不得使结算弹框消失');
    host.querySelector<HTMLButtonElement>('[data-result-action="lobby"]')?.click();
    assert(returnedLobby, '结算板应支持一键返回大厅');
    assert(host.querySelector('.techFab') === null, '局内不应再渲染训练悬浮按钮');
  } finally {
    host.remove();
  }
}
