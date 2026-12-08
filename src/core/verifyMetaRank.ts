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
import { TECH_SAVE_KEY, createTechStore, memoryTechStorage } from './techSave';
import { createLobbyView } from '../ui/lobbyView';
import { createMatchmakingOverlay } from '../ui/matchmakingOverlay';
import { createResultPanel } from '../ui/resultPanel';
import { createTechPanel } from '../ui/techPanel';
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

/** 段位积分、荣耀大道解锁、皇冠宝箱、旧档迁移、大厅与匹配弹层自检。 */
export function verifyMetaRank(): void {
  assert(ARENA_TIERS.length === 6, '应有 6 个比武场段位');
  assert(TROPHY_MILESTONES.length === 13, '应有 13 个荣耀大道里程碑');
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

  // MetaStore 完整成长闭环
  const storage = memoryMetaStorage();
  const meta = createMetaStore(storage);
  assert(meta.isHeroUnlocked('hook') && !meta.isHeroUnlocked('ring'), '新档应仅钩刺解锁');
  assert(!meta.isTechUnlocked('hookPull') && !meta.combatTechSnapshot().pull, '新档远距钩矛应锁定');
  assert(!meta.claimMilestone('m_60_pull').ok, '未达 60 杯不能领取远距钩矛');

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
  assert(w1.settled && w1.trophy.after === 30 && w1.crownProgress === 1, '首胜应升至 30 杯与 1 皇冠');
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
  assert(meta.toggleTech('hookPull').ok && !meta.combatTechSnapshot().pull, '应支持关闭已解锁科技');
  assert(meta.toggleTech('hookPull').ok && meta.combatTechSnapshot().pull, '应支持重新开启已解锁科技');

  const w3 = meta.recordMatch({
    matchId: 'm3',
    mode: 'royalPolo',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '3:1',
  });
  assert(w3.trophy.after === 95 && w3.chestReady && meta.getState().crownProgress === CROWN_CHEST_TARGET, '三胜应积满皇冠宝箱');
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
  assert(meta.claimMilestone('m_120_ring').ok && meta.isHeroUnlocked('ring'), '145杯应可领取并解锁磁环');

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
    migrated.isHeroUnlocked('chain') && migrated.isTechUnlocked('hookStab') && migrated.getState().trophies >= 240,
    '旧版 ks.techSave 应无损迁移至段位进度',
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

  // UI 组件烟雾测试（大厅 / 匹配 / 段位科技 / 段位结算）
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
    assert(!(host.textContent ?? '').includes('科技'), '匹配出战页不应残留“科技”文案');
    assert(
      host.querySelector('[data-lobby-nav="knights"]')?.textContent?.includes('骑士与训练') ?? false,
      '底栏第二分页应更名为骑士与训练',
    );
    assert(host.querySelectorAll('[data-lobby-skill-slot]').length === 5, '匹配出战页应展示当前英雄全部 5 个技能徽章');

    // 点击已加强的一技「钩矛」：不跳转分页，原位弹出技能说明 + 加强说明
    host.querySelector<HTMLButtonElement>('[data-lobby-skill-slot="1"]')?.click();
    assert(lobby.getTab() === 'play', '点击英雄技能图标不得跳转到骑士与训练页');
    const pop1 = host.querySelector<HTMLElement>('.lobbySkillPopover');
    assert(pop1 !== null && pop1.dataset.skillSlot === '1', '点击一技应原位弹出该技能悬浮说明窗');
    assert((pop1?.textContent ?? '').includes('钩矛') && (pop1?.textContent ?? '').includes('扇区'), '悬浮窗应展示基础技能说明');
    const boost1 = host.querySelector<HTMLElement>('.lobbySkillPopBoost');
    assert(
      boost1 !== null && (boost1.textContent ?? '').includes('加强说明') && (boost1.textContent ?? '').includes('70%'),
      '技能已被训练加强时应一并显示加强说明',
    );

    // 暂停该训练强化后，悬浮窗只保留基础技能说明，不再显示加强说明
    meta.toggleTech('hookPull');
    assert(
      host.querySelector('.lobbySkillPopover') !== null && host.querySelector('.lobbySkillPopBoost') === null,
      '训练强化暂停时悬浮窗不应显示加强说明',
    );
    meta.toggleTech('hookPull');
    assert(host.querySelector('.lobbySkillPopBoost') !== null, '重新启用训练强化后悬浮窗应恢复加强说明');

    // 点击未加强的二技「连刺」与第五键必杀「无畏冲锋」：只显示基础技能说明，不显示加强说明
    host.querySelector<HTMLButtonElement>('[data-lobby-skill-slot="2"]')?.click();
    assert(lobby.getTab() === 'play', '切换查看其他技能仍应停留在匹配出战页');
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
    // 再次点击同一技能图标或关闭按钮可收起悬浮窗
    host.querySelector<HTMLButtonElement>('[data-lobby-skill-slot="5"]')?.click();
    assert(host.querySelector('.lobbySkillPopover') === null, '再次点击同一技能图标应收起悬浮窗');
    host.querySelector<HTMLButtonElement>('[data-lobby-skill-slot="1"]')?.click();
    host.querySelector<HTMLButtonElement>('.lobbySkillPopClose')?.click();
    assert(host.querySelector('.lobbySkillPopover') === null, '点击关闭按钮应收起技能悬浮窗');
    const centerAvatarSrc = host.querySelector<HTMLImageElement>('.lobbyAvatarOrb.isCenter img')?.src ?? '';
    assert(centerAvatarSrc.includes('heroAvatars/avatar-hook.webp'), '大厅选人轮盘应渲染专属英雄头像');
    const standeeSrc = host.querySelector<HTMLImageElement>('.lobbyStandeeImg')?.src ?? '';
    assert(standeeSrc.includes('heroStandees/standee-hook.webp'), '大厅羊皮卷轴应渲染英雄与坐骑立绘');

    // 主界面选已解锁英雄（磁环）应直接切换为当前出战英雄；点未解锁英雄（链生）应保持当前出战英雄不变并弹 tips 提示
    host.querySelector<HTMLButtonElement>('[data-lobby-hero="ring"]')?.click();
    assert(
      pickedHero === 'ring' &&
        (host.querySelector('.lobbyScrollHeroName')?.textContent ?? '') === '磁环',
      '主界面点击已解锁英雄应立即切换为实际出战英雄',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-hero="chain"]')?.click();
    const lockedToast = host.querySelector('.lobbyToast.isOn')?.textContent ?? '';
    assert(
      pickedHero === 'ring' &&
        (host.querySelector('.lobbyScrollHeroName')?.textContent ?? '') === '磁环' &&
        lockedToast.includes('链生') &&
        lockedToast.includes('未解锁'),
      '主界面点击未解锁英雄应保持当前出战英雄不进入假预览，并弹出未解锁 tips 提示',
    );
    host.querySelector<HTMLButtonElement>('[data-lobby-hero="hook"]')?.click();
    assert(pickedHero === 'hook', '主界面点击钩刺应切回钩刺出战');

    host.querySelector<HTMLButtonElement>('[data-lobby-action="start-match"]')?.click();
    assert(startedChoice !== '', '点击开始匹配应触发 onStartMatch');
    lobby.setTab('road');
    assert(host.querySelectorAll('.roadNode').length === 13, '荣耀大道应渲染 13 个里程碑节点');
    assert(host.querySelector('.roadRailBar') !== null, '荣耀大道应包含底部连续鎏金进度轨');
    assert(!(host.textContent ?? '').includes('科技'), '荣耀大道不应残留“科技”文案');
    lobby.setTab('knights');
    assert(host.querySelectorAll('.lobbyRosterItem').length === 7, '骑士与训练应展示全部 7 英雄');
    assert(!(host.textContent ?? '').includes('科技'), '骑士与训练不应残留“科技”文案');
    const rosterImgSrc = host.querySelector<HTMLImageElement>('.armoryAvatarImg')?.src ?? '';
    assert(rosterImgSrc.includes('heroAvatars/avatar-'), '骑士名册应使用专属英雄头像而非技能图标');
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
    resOverlay?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    resOverlay?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    assert(resOverlay?.classList.contains('isOn') === true, '战斗结束后点击弹框外侧遮罩不得使结算弹框消失');
    host.querySelector<HTMLButtonElement>('[data-result-action="lobby"]')?.click();
    assert(returnedLobby, '结算板应支持一键返回大厅');

    const tp = createTechPanel(host, {
      store: createTechStore(memoryTechStorage()),
      meta,
    });
    assert(host.querySelector('.techFab')?.textContent === '训', '顶右局内训练按钮应显示“训”');
    tp.open();
    assert(
      (host.querySelector('.techBalance')?.textContent ?? '').includes('荣耀杯') &&
        !(host.querySelector('.techPanel')?.textContent ?? '').includes('科技'),
      '段位模式训练面板应展示当前段位与荣耀杯且无旧“科技”字样',
    );
    tp.close();
  } finally {
    host.remove();
  }
}
