import { HERO_IDS } from '../heroes/heroIds';
import { heroAvatarUrl, heroStandeeUrl } from '../heroes/heroAvatars';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import {
  ARENA_TIERS,
  CROWN_CHEST_TARGET,
  DOUBLE_VOUCHER_BONUS,
  TROPHY_MILESTONES,
  arenaFloorFor,
  arenaForTrophies,
  computeMatchTrophyDelta,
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

/** 段位积分、荣耀大道强化与悬浮说明窗、PvE前7章解锁7骑士、骑士名册跳转与大厅自检。 */
export function verifyMetaRank(): void {
  assert(ARENA_TIERS.length === 6, '应有 6 个比武场段位');
  assert(TROPHY_MILESTONES.length === 13, '应有 13 个荣耀大道里程碑');
  assert(
    !TROPHY_MILESTONES.some((m) => (m as { kind: string }).kind === 'hero'),
    '荣耀大道不应再解锁英雄（7 位英雄改由 PvE 前 7 章解锁）',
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

  // MetaStore 完整成长闭环：初始仅钩刺直接解锁，其余 6 位英雄经英雄战役 PvE 解锁
  const storage = memoryMetaStorage();
  const meta = createMetaStore(storage);
  assert(
    meta.unlockedHeroes().length === 1 && meta.isHeroUnlocked('hook') && !meta.isHeroUnlocked('ring'),
    '新档默认应仅直接解锁钩刺，其余英雄需通过 PvE 战役解锁',
  );
  assert(!meta.isTechUnlocked('hookPull') && !meta.combatTechSnapshot().pull, '新档远距钩矛应锁定');
  assert(!meta.claimMilestone('m_60_pull').ok, '未达 60 杯不能领取远距钩矛');

  // 新档即可以钩刺直接开始 PvP，且英雄战役页仍分色标出三幕主目标
  const gateHost = document.createElement('div');
  document.body.appendChild(gateHost);
  try {
    let gateStarted = '';
    const gateLobby = createLobbyView(gateHost, {
      meta,
      getHero: () => 'hook',
      onPickHero: () => {},
      onStartMatch: (choice) => {
        gateStarted = choice;
      },
      onOpenHelp: () => {},
      onOpenSettings: () => {},
    });
    gateLobby.show('play');
    const readyMatchBtn = gateHost.querySelector<HTMLButtonElement>('[data-lobby-action="start-match"]');
    assert(
      readyMatchBtn?.dataset.pvpLocked === '0' && !readyMatchBtn.classList.contains('isPvpLocked'),
      '钩刺初始直接解锁，主大厅开始匹配按钮应默认可用',
    );
    readyMatchBtn?.click();
    assert(gateStarted !== '', '钩刺初始已解锁时点击开始匹配应直接触发 PvP 匹配');
    gateLobby.setTab('campaign');
    assert(
      gateHost.querySelectorAll('.campaignActGoal').length === 3 &&
        gateHost.querySelector('.campaignActGoal.is-flag') !== null &&
        gateHost.querySelector('.campaignActGoal.is-siege') !== null &&
        gateHost.querySelector('.campaignActGoal.is-boss') !== null,
      '英雄战役页应分色清晰标出三幕主目标',
    );
    gateLobby.dispose();
  } finally {
    gateHost.remove();
  }

  // GM 一键解锁所有英雄（通关 PvE）：解锁全 7 位英雄并标记全 7 章 PvE 通关，同时保持 0 荣耀杯与未解锁强化
  const pveGmStorage = memoryMetaStorage();
  const pveGmMeta = createMetaStore(pveGmStorage);
  assert(pveGmMeta.unlockedHeroes().length === 1 && pveGmMeta.isHeroUnlocked('hook'), 'GM 测前应仅解锁钩刺');
  const pveGmRes = pveGmMeta.gmUnlockAllHeroes();
  assert(
    pveGmRes.ok &&
      pveGmMeta.unlockedHeroes().length === HERO_IDS.length &&
      HERO_IDS.every((h) => pveGmMeta.isHeroUnlocked(h)) &&
      pveGmMeta.getState().trophies === 0 &&
      !pveGmMeta.isTechUnlocked('hookPull') &&
      (pveGmMeta.getState().pveRecords['ch1_hook']?.clears ?? 0) >= 1 &&
      (pveGmMeta.getState().pveRecords['ch7_mirror']?.clears ?? 0) >= 1,
    'GM 解锁所有英雄(通关PVE)应解锁全 7 骑士并标记全章通关，同时不改荣耀杯与强化',
  );
  const pveGmReload = createMetaStore(pveGmStorage);
  assert(pveGmReload.unlockedHeroes().length === HERO_IDS.length, 'GM 解锁所有英雄应持久化生效');

  // 通关 PvE 第一章：钩刺原本已解锁（newlyUnlockedHero 为 undefined），不加荣耀杯但推进 1 格皇冠宝箱
  const ch1Clear = meta.recordPveRun({
    matchId: 'pve-ch1-init',
    chapterId: 'ch1_hook',
    cleared: true,
    grade: 'S',
    elapsedSec: 96,
    urgentCompleted: true,
  });
  assert(
    ch1Clear.newlyUnlockedHero === undefined && meta.isHeroUnlocked('hook') && meta.getState().trophies === 0,
    '钩刺初始已解锁，通关第一章记入 S 级战绩与皇冠宝箱且不改动 0 荣耀杯',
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

  // 连赢 3 局：0 -> 30 -> 60 -> 95(3连胜+5)，同时攒满 3 枚皇冠
  const w1 = meta.recordMatch({
    matchId: 'm1',
    mode: 'eightKill',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '8:4',
  });
  assert(w1.settled && w1.trophy.after === 30 && w1.crownProgress === 2, '首胜应升至 30 杯与累计 2 皇冠（含战役首通 1 冠）');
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

  // 第四胜消耗双倍券：95 + 30 + 5 + 15 = 145（荣耀杯不解锁英雄）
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
  assert(!meta.isHeroUnlocked('ring'), '仅提升荣耀杯不应自动解锁磁环');

  // PvE 前 7 章通关解锁对应骑士（通关第二章 ch2_ring 解锁磁环）
  const pveUnlock = meta.recordPveRun({
    matchId: 'pve-ch2-clear',
    chapterId: 'ch2_ring',
    cleared: true,
    grade: 'A',
    elapsedSec: 118,
    urgentCompleted: true,
  });
  assert(
    pveUnlock.newlyUnlockedHero === 'ring' && meta.isHeroUnlocked('ring') && meta.getState().trophies === 145,
    '通关英雄战役第二章应永久解锁磁环且不改动排位荣耀杯',
  );

  // 旧档无损迁移
  const legacyStorage = memoryMetaStorage({
    [TECH_SAVE_KEY]: JSON.stringify({
      version: 1,
      points: 40,
      unlockedHeroes: ['hook', 'ring', 'chain'],
      litTechs: ['hookPull', 'hookStab'],
    }),
  });
  const migrated = createMetaStore(legacyStorage);
  assert(
    migrated.isHeroUnlocked('chain') && migrated.isTechUnlocked('hookStab') && migrated.getState().trophies >= 150,
    '旧版 ks.techSave 已解锁骑士与强化应无损迁移',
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
    assert(lobby.isVisible() && host.querySelectorAll('.lobbyModePill').length === 6, '大厅应展示 6 玩法胶囊');
    const fourPill = host.querySelector<HTMLElement>('.lobbyModePill[data-lobby-mode="fourTeams"]');
    const bountyPill = host.querySelector<HTMLElement>('.lobbyModePill[data-lobby-mode="bounty8"]');
    const eightPill = host.querySelector<HTMLElement>('.lobbyModePill[data-lobby-mode="eightKill"]');
    assert(
      !!fourPill?.classList.contains('isMulti') &&
        !!fourPill.querySelector('.lobbyModeIcon svg') &&
        !!bountyPill?.classList.contains('isMulti') &&
        !!bountyPill.querySelector('.lobbyModeIcon svg') &&
        !eightPill?.classList.contains('isMulti'),
      '四军争霸与八骑赏金胶囊应展示多人专属图标与配色样式',
    );
    assert(
      !(host.textContent ?? '').includes('科技') && !(host.textContent ?? '').includes('训练'),
      '匹配出战页不应残留“科技”或“训练”文案',
    );
    assert(
      host.querySelector('[data-lobby-nav="knights"]')?.textContent?.trim() === '骑士名册',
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

    // 主界面选已通过战役解锁的磁环 -> 立即切换；点未解锁的链生 -> 提示通关第四章解锁
    host.querySelector<HTMLButtonElement>('[data-lobby-hero="ring"]')?.click();
    assert(
      pickedHero === 'ring' && (host.querySelector('.lobbyScrollHeroName')?.textContent ?? '') === '磁环',
      '主界面点击已解锁骑士应立即切换为实际出战英雄',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-hero="chain"]')?.click();
    const lockedToast = host.querySelector('.lobbyToast.isOn')?.textContent ?? '';
    assert(
      pickedHero === 'ring' &&
        lockedToast.includes('链生') &&
        lockedToast.includes('未解锁') &&
        lockedToast.includes('第四章'),
      '主界面点击未解锁骑士应提示通关对应英雄战役章节解锁',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-hero="hook"]')?.click();
    assert(pickedHero === 'hook', '主界面点击钩刺应切回钩刺出战');

    host.querySelector<HTMLButtonElement>('[data-lobby-action="start-match"]')?.click();
    assert(startedChoice !== '', '点击开始匹配应触发 onStartMatch');

    // 英雄战役：前 7 章对应 7 位骑士解锁
    lobby.setTab('campaign');
    assert(host.querySelectorAll('.campaignChapterItem').length === 7, '英雄战役应展示前 7 章对应 7 位骑士');
    assert(
      !(host.textContent ?? '').includes('训练') && !(host.textContent ?? '').includes('科技'),
      '英雄战役页不应残留训练或科技文案',
    );

    // 骑士名册：显示骑士介绍、5 项技能说明与荣耀大道强化，点击强化跳转到荣耀大道对应位置并弹出悬浮窗
    lobby.setTab('knights');
    assert(host.querySelectorAll('.lobbyRosterItem').length === 7, '骑士名册应展示全部 7 位骑士');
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

    // 荣耀大道：不论已解锁（m_60_pull）还是未解锁（m_960_mirror_reflect），点击均可悬浮窗查看描述
    assert(host.querySelectorAll('.roadNode').length === 13, '荣耀大道应渲染 13 个里程碑节点');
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

    const lockedNode = host.querySelector<HTMLElement>('[data-road-node="m_960_mirror_reflect"]');
    assert(!!lockedNode?.classList.contains('isLocked'), '960杯棱镜反照当前应处于未解锁态');
    lockedNode?.click();
    const lockedPop = host.querySelector<HTMLElement>('.roadMilestonePopover');
    assert(
      lockedPop?.dataset.roadPopover === 'm_960_mirror_reflect' &&
        lockedPop.dataset.unlocked === '0' &&
        (lockedPop.textContent ?? '').includes('棱镜反照') &&
        (lockedPop.textContent ?? '').includes('未解锁'),
      '荣耀大道未解锁节点点击也应弹出强化描述悬浮窗',
    );
    host.querySelector<HTMLButtonElement>('.roadPopoverClose')?.click();
    assert(host.querySelector('.roadMilestonePopover') === null, '点击关闭按钮应收起荣耀大道悬浮说明窗');

    lobby.dispose();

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
