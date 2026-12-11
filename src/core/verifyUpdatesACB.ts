import { setLargeArenaEnabled } from './arenaBounds';
import { applyHpLoss } from './hpLoss';
import {
  KOF_CHALLENGER_START_ULT,
  KOF_DUEL_PLAY_SEC,
  KOF_DUEL_WIN_KILLS,
  KOF_RELAY_DELAY_SEC,
  KOF_VICTOR_HEAL,
} from './kofDuel';
import { resetMatchFieldFx } from './matchFieldReset';
import { isKofDuelMode, isLargeMapMode, isPveMode, modeRiderCount } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { createSimpleBot } from './simpleBot';
import { createLobbyView } from '../ui/lobbyView';
import { createMatchHud } from '../ui/matchHud';
import { createMatchmakingOverlay } from '../ui/matchmakingOverlay';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyUpdatesACB] ${msg}`);
  }
}

export function verifyUpdatesACB(): void {
  try {
    // =========================================================================
    // A1: 英雄战役第 7~9 章全 9 骑解锁闭环自检（棱镜圣堂 / 裂岳破城 / 苍岚风峡）
    // =========================================================================
    assert(
      CAMPAIGN_CHAPTERS.length === 9 && CAMPAIGN_CHAPTERS.every((c) => c.available === true),
      '英雄战役第 1~9 章应全部实装开放（available=true）',
    );
    assert(
      isPveMode('pveCh7') &&
        isPveMode('pveCh8') &&
        isPveMode('pveCh9') &&
        isLargeMapMode('pveCh7') &&
        isLargeMapMode('pveCh8') &&
        isLargeMapMode('pveCh9'),
      'pveCh7/pveCh8/pveCh9 均应识别为 84×46 大地图战役模式',
    );

    const pveMeta = createMetaStore(memoryMetaStorage());
    // 首局破阵擂台开启英雄战役，再依次通关前 6 章
    pveMeta.recordMatch({
      matchId: 'acb-open-pve',
      mode: 'arenaBrawl',
      hero: 'hook',
      winner: 'red',
      playerTeam: 'red',
      practice: false,
      scoreText: '6:2',
    });
    for (const chId of [
      'ch1_hook',
      'ch2_ring',
      'ch3_nail',
      'ch4_chain',
      'ch5_arc',
      'ch6_well',
    ] as const) {
      pveMeta.recordPveRun({
        matchId: `acb-pre-${chId}`,
        chapterId: chId,
        cleared: true,
        grade: 'S',
        elapsedSec: 110,
        urgentCompleted: true,
      });
    }
    assert(
      pveMeta.isChapterUnlocked('ch7_mirror') &&
        !pveMeta.isChapterUnlocked('ch8_quake') &&
        !pveMeta.isChapterUnlocked('ch9_gale') &&
        !pveMeta.isHeroUnlocked('mirror') &&
        !pveMeta.isHeroUnlocked('quake') &&
        !pveMeta.isHeroUnlocked('gale'),
      '通关前六章后应解锁第七章【棱镜圣堂】，第八、九章及其对应英雄保持锁定',
    );

    // --- 第七章：棱镜圣堂（指定英雄：镜卫 mirror）---
    {
      const balls7 = createRosterForMode('pveCh7');
      const session7 = createMatchSession(balls7, { mode: 'pveCh7', countdownSec: 0 });
      const player7 = balls7[0]!;
      assert(player7.hero === 'mirror', '第七章应强制指定【镜卫】出战');

      session7.tick(0.05, []);
      assert(
        session7.snapshot().pve?.chapterId === 'ch7_mirror' &&
          session7.snapshot().pve?.act === 'act1_prism',
        '第七章开局应进入第一幕 act1_prism',
      );
      for (const u of balls7.filter((b) => b.inPlay && b.pveRole === 'resonator')) {
        u.pveShieldIntact = false;
        applyHpLoss(u, u.hp + 50);
        session7.tick(0.05, []);
      }
      assert(
        session7.snapshot().pve?.act === 'act2_refract_gate',
        '摧毁 3 座棱晶共鸣柱后应推进至第二幕 act2_refract_gate',
      );

      const towers7 = balls7.filter((b) => b.inPlay && b.pveRole === 'shieldBallista');
      assert(towers7.length === 2, '第七章第二幕应刷出 2 座魔晶圣盾塔');
      towers7[0]!.pveShieldIntact = false;
      applyHpLoss(towers7[0]!, towers7[0]!.hp + 50);
      session7.tick(0.05, []);

      const courier7 = balls7.find((b) => b.inPlay && b.pveRole === 'shadowCourier');
      assert(Boolean(courier7) && Boolean(session7.snapshot().pve?.urgent?.active), '第七章第二幕应触发秘银棱晶信使紧急军令');
      applyHpLoss(courier7!, courier7!.hp + 50);
      session7.tick(0.05, []);
      assert(session7.snapshot().pve?.urgent?.completed === true, '截杀秘银棱晶信使应达成紧急军令');

      towers7[1]!.pveShieldIntact = false;
      applyHpLoss(towers7[1]!, towers7[1]!.hp + 50);
      session7.tick(0.05, []);
      assert(session7.snapshot().pve?.act === 'act3_golem', '轰碎全部圣盾塔应进入第三幕 Boss 战 act3_golem');

      const boss7 = balls7.find((b) => b.inPlay && b.pveRole === 'boss')!;
      assert(Boolean(boss7) && boss7.label.includes('审判魔像'), '第七章第三幕应刷出圣堂审判魔像');
      applyHpLoss(boss7, boss7.hp + 100);
      session7.tick(0.05, []);
      const snap7 = session7.snapshot();
      assert(
        snap7.phase === 'result' &&
          snap7.winner === 'red' &&
          snap7.pve?.cleared === true &&
          snap7.pve?.grade === 'S',
        '零阵亡+紧急军令击败审判魔像应评定 S 级通关',
      );
      const rec7 = pveMeta.recordPveRun({
        matchId: snap7.matchId,
        chapterId: 'ch7_mirror',
        cleared: true,
        grade: snap7.pve!.grade,
        elapsedSec: snap7.elapsedSec,
        urgentCompleted: true,
      });
      assert(
        rec7.newlyUnlockedHero === 'mirror' &&
          pveMeta.isHeroUnlocked('mirror') &&
          pveMeta.isChapterUnlocked('ch8_quake') &&
          !pveMeta.isChapterUnlocked('ch9_gale'),
        '通关第七章应永久解锁【镜卫】并开启第八章【裂岳破城】',
      );
    }

    // --- 第八章：裂岳破城（指定英雄：撼地 quake）---
    {
      const balls8 = createRosterForMode('pveCh8');
      const session8 = createMatchSession(balls8, { mode: 'pveCh8', countdownSec: 0 });
      const player8 = balls8[0]!;
      assert(player8.hero === 'quake', '第八章应强制指定【撼地】出战');

      session8.tick(0.05, []);
      assert(
        session8.snapshot().pve?.chapterId === 'ch8_quake' &&
          session8.snapshot().pve?.act === 'act1_fissure_line',
        '第八章开局应进入第一幕 act1_fissure_line',
      );
      for (const u of balls8.filter((b) => b.inPlay && b.pveRole === 'bastion')) {
        u.pveShieldIntact = false;
        applyHpLoss(u, u.hp + 50);
        session8.tick(0.05, []);
      }
      assert(
        session8.snapshot().pve?.act === 'act2_trench_leap',
        '摧毁 3 座裂岩盾垒后应推进至第二幕 act2_trench_leap',
      );

      const cannons8 = balls8.filter((b) => b.inPlay && b.pveRole === 'cliffCannon');
      assert(cannons8.length === 2, '第八章第二幕应刷出 2 座黑曜投石巨台');
      cannons8[0]!.pveShieldIntact = false;
      applyHpLoss(cannons8[0]!, cannons8[0]!.hp + 50);
      session8.tick(0.05, []);

      const ram8 = balls8.find((b) => b.inPlay && b.pveRole === 'siegeRam');
      assert(Boolean(ram8) && Boolean(session8.snapshot().pve?.urgent?.active), '第八章第二幕应触发黑曜重甲冲车紧急军令');
      applyHpLoss(ram8!, ram8!.hp + 50);
      session8.tick(0.05, []);
      assert(session8.snapshot().pve?.urgent?.completed === true, '摧毁黑曜重甲冲车应达成紧急军令');

      cannons8[1]!.pveShieldIntact = false;
      applyHpLoss(cannons8[1]!, cannons8[1]!.hp + 50);
      session8.tick(0.05, []);
      assert(session8.snapshot().pve?.act === 'act3_warlord', '摧毁投石巨台后应进入第三幕 Boss 战 act3_warlord');

      const boss8 = balls8.find((b) => b.inPlay && b.pveRole === 'boss')!;
      assert(Boolean(boss8) && boss8.label.includes('熔岩督军'), '第八章第三幕应刷出黑曜熔岩督军');
      applyHpLoss(boss8, boss8.hp + 100);
      session8.tick(0.05, []);
      const snap8 = session8.snapshot();
      assert(
        snap8.phase === 'result' &&
          snap8.winner === 'red' &&
          snap8.pve?.cleared === true &&
          snap8.pve?.grade === 'S',
        '零阵亡+紧急军令击败黑曜熔岩督军应评定 S 级通关',
      );
      const rec8 = pveMeta.recordPveRun({
        matchId: snap8.matchId,
        chapterId: 'ch8_quake',
        cleared: true,
        grade: snap8.pve!.grade,
        elapsedSec: snap8.elapsedSec,
        urgentCompleted: true,
      });
      assert(
        rec8.newlyUnlockedHero === 'quake' &&
          pveMeta.isHeroUnlocked('quake') &&
          pveMeta.isChapterUnlocked('ch9_gale'),
        '通关第八章应永久解锁【撼地】并开启终章第九章【苍岚风峡】',
      );
    }

    // --- 第九章：苍岚风峡（指定英雄：疾岚 gale）---
    {
      const balls9 = createRosterForMode('pveCh9');
      const session9 = createMatchSession(balls9, { mode: 'pveCh9', countdownSec: 0 });
      const player9 = balls9[0]!;
      assert(player9.hero === 'gale', '第九章应强制指定【疾岚】出战');

      session9.tick(0.05, []);
      assert(
        session9.snapshot().pve?.chapterId === 'ch9_gale' &&
          session9.snapshot().pve?.act === 'act1_slipstream_hunt',
        '第九章开局应进入第一幕 act1_slipstream_hunt',
      );
      for (const u of balls9.filter((b) => b.inPlay && b.pveRole === 'outlawRider')) {
        applyHpLoss(u, u.hp + 50);
        session9.tick(0.05, []);
      }
      assert(
        session9.snapshot().pve?.act === 'act2_cyclone_towers',
        '截杀 3 骑疾风传令骑后应推进至第二幕 act2_cyclone_towers',
      );

      const towers9 = balls9.filter((b) => b.inPlay && b.pveRole === 'watchBeacon');
      assert(towers9.length === 2, '第九章第二幕应刷出 2 座风暴风眼塔');
      towers9[0]!.pveShieldIntact = false;
      applyHpLoss(towers9[0]!, towers9[0]!.hp + 50);
      session9.tick(0.05, []);

      const stag9 = balls9.find((b) => b.inPlay && b.pveRole === 'goldenStag');
      assert(Boolean(stag9) && Boolean(session9.snapshot().pve?.urgent?.active), '第九章第二幕应触发苍岚金羽灵鹿紧急军令');
      applyHpLoss(stag9!, stag9!.hp + 50);
      session9.tick(0.05, []);
      assert(session9.snapshot().pve?.urgent?.completed === true, '追猎苍岚金羽灵鹿应达成紧急军令');

      towers9[1]!.pveShieldIntact = false;
      applyHpLoss(towers9[1]!, towers9[1]!.hp + 50);
      session9.tick(0.05, []);
      assert(session9.snapshot().pve?.act === 'act3_stormlord', '拔除全部风眼塔后应进入终章 Boss 战 act3_stormlord');

      const boss9 = balls9.find((b) => b.inPlay && b.pveRole === 'boss')!;
      assert(Boolean(boss9) && boss9.label.includes('飓风领主'), '第九章第三幕应刷出苍岚飓风领主');
      applyHpLoss(boss9, boss9.hp + 100);
      session9.tick(0.05, []);
      const snap9 = session9.snapshot();
      assert(
        snap9.phase === 'result' &&
          snap9.winner === 'red' &&
          snap9.pve?.cleared === true &&
          snap9.pve?.grade === 'S',
        '零阵亡+紧急军令击败苍岚飓风领主应评定 S 级通关',
      );
      const rec9 = pveMeta.recordPveRun({
        matchId: snap9.matchId,
        chapterId: 'ch9_gale',
        cleared: true,
        grade: snap9.pve!.grade,
        elapsedSec: snap9.elapsedSec,
        urgentCompleted: true,
      });
      assert(
        rec9.newlyUnlockedHero === 'gale' &&
          pveMeta.isHeroUnlocked('gale') &&
          pveMeta.unlockedHeroes().length === 9,
        '通关第九章应永久解锁【疾岚】，至此 9 位骑士英雄全部可通过英雄战役闭环解锁',
      );
    }

    // =========================================================================
    // C1: 每日骑士悬赏 + 宝箱加速砍时闭环自检（含大厅 UI 交互与跨日刷新）
    // =========================================================================
    {
      const baseNow = Date.now() - 10_000;
      const bountyMeta = createMetaStore(memoryMetaStorage());
      const initBounties = bountyMeta.dailyBounties(baseNow);
      assert(
        initBounties.length === 3 &&
          new Set(initBounties.map((b) => b.slot)).size === 3 &&
          bountyMeta.claimableDailyBountyCount(baseNow) === 0,
        '新档每日骑士悬赏应生成 3 项不同梯度的日常任务且初始可领数为 0',
      );

      // 赢 2 局破阵擂台（掉落 2 个 5 分钟木制战利宝箱，同时推进全部类型悬赏）
      bountyMeta.recordMatch({
        matchId: 'bounty-m1',
        mode: 'arenaBrawl',
        hero: 'hook',
        winner: 'red',
        playerTeam: 'red',
        practice: false,
        scoreText: '6:1',
        nowMs: baseNow,
      });
      bountyMeta.recordMatch({
        matchId: 'bounty-m2',
        mode: 'royalPolo',
        hero: 'hook',
        winner: 'red',
        playerTeam: 'red',
        practice: false,
        scoreText: '3:0',
        nowMs: baseNow + 1000,
      });

      const afterMatches = bountyMeta.dailyBounties(baseNow + 2000);
      assert(
        afterMatches.every((b) => b.claimable === true) &&
          bountyMeta.claimableDailyBountyCount(baseNow + 2000) === 3,
        '完成 2 场获胜对战（破阵擂台+皇家马球，共 2 冠 9 分）后当日 3 项悬赏均应达成可领',
      );

      // 验证1：未开始计时的封存宝箱（5 分钟 = 300s），领取第一项悬赏（加速 >= 10 分钟 = 600s）应自动激活并直接秒变 ready！
      assert(bountyMeta.chestSlotStatus(0, baseNow + 2000).state === 'sealed', '0 号位应有一枚封存的木制宝箱');
      const goldBefore0 = bountyMeta.getState().gold;
      const claim0 = bountyMeta.claimDailyBounty(afterMatches[0]!.id, baseNow + 2000);
      assert(
        claim0.ok &&
          claim0.goldGranted === afterMatches[0]!.goldReward &&
          bountyMeta.getState().gold === goldBefore0 + afterMatches[0]!.goldReward &&
          claim0.spedUpChestSlot === 0 &&
          claim0.chestBecameReady === true &&
          bountyMeta.chestSlotStatus(0, baseNow + 2000).state === 'ready',
        '领取悬赏应发放金币并自动为待解锁宝箱削减 10~15 分钟，使 5 分钟木制宝箱直接完成可开',
      );
      // 开启 0 号宝箱腾出空位
      const opened0 = bountyMeta.openBattleChest(0, baseNow + 2000);
      assert(opened0.ok && opened0.goldGranted > 0, '加速就绪后的 0 号宝箱应可直接开启领金');

      // 验证2：高段位长计时宝箱（先升到 600 杯铁砧擂台掉落 30 分钟 = 1800s 宝箱并开始解锁），通过大厅 UI 点击领取悬赏砍掉 10~15 分钟
      bountyMeta.gmAdjustTrophies(600);
      bountyMeta.recordMatch({
        matchId: 'bounty-m3-high',
        mode: 'arenaBrawl',
        hero: 'hook',
        winner: 'red',
        playerTeam: 'red',
        practice: false,
        scoreText: '6:4',
        nowMs: baseNow + 3000,
      });
      // 清掉 1 号旧箱子，只留 0 号新掉落的高段位宝箱并启动倒计时
      bountyMeta.startChestUnlock(0, baseNow + 3000);
      const stBeforeUi = bountyMeta.chestSlotStatus(0, baseNow + 3000);
      assert(
        stBeforeUi.state === 'unlocking' && stBeforeUi.remainSec >= 900,
        '高段位宝箱应处于倒计时解锁中且剩余 >= 15 分钟',
      );

      const uiHost = document.createElement('div');
      uiHost.style.cssText = 'position:fixed;left:-9999px;top:0;width:1280px;height:720px;';
      document.body.appendChild(uiHost);
      try {
        const lobby = createLobbyView(uiHost, {
          meta: bountyMeta,
          getHero: () => 'hook',
          onPickHero: () => {},
          onStartMatch: () => {},
          onOpenHelp: () => {},
          onOpenSettings: () => {},
        });
        lobby.show('play');
        const toggleBtn = uiHost.querySelector<HTMLButtonElement>('[data-lobby-action="toggle-bounties"]');
        assert(
          toggleBtn !== null && toggleBtn.dataset.claimableCount === '2',
          '主大厅宝箱匣眉栏应渲染每日悬赏入口并展示剩余可领数角标 2',
        );
        toggleBtn!.click();
        const pop = uiHost.querySelector<HTMLElement>('.lobbyBountyPopover');
        assert(
          pop !== null &&
            pop.hidden === false &&
            pop.querySelectorAll('.lobbyBountyRow').length === 3 &&
            !(pop.textContent ?? '').includes('科技') &&
            !(pop.textContent ?? '').includes('训练'),
          '点击悬赏按钮应展开 3 项日常悬赏面板且不含禁用旧词',
        );
        const q1 = afterMatches[1]!;
        const claimBtn1 = pop!.querySelector<HTMLButtonElement>(`[data-claim-bounty="${q1.id}"]`);
        assert(claimBtn1 !== null && !claimBtn1.disabled, '第二项已达成悬赏按钮应可点击领取');
        const realNow = Date.now();
        bountyMeta.startChestUnlock(0, realNow);
        const remBeforeClick = bountyMeta.chestSlotStatus(0, realNow).remainSec;
        claimBtn1!.click();
        const remAfterClick = bountyMeta.chestSlotStatus(0, realNow).remainSec;
        assert(
          remBeforeClick - remAfterClick >= q1.chestSpeedupSec - 5 || remAfterClick === 0,
          `大厅点击领取悬赏应立即削减解锁中宝箱倒计时 ${q1.chestSpeedupSec}s（前=${remBeforeClick}s 后=${remAfterClick}s）`,
        );
        // 验证跨日零点刷新：次日时间键下 3 项悬赏进度重置为 0 且未领取
        const nextDayViews = bountyMeta.dailyBounties(realNow + 86_400_000 * 2);
        assert(
          nextDayViews.length === 3 &&
            nextDayViews.every((v) => v.progress === 0 && !v.claimed && !v.claimable),
          '跨日后每日骑士悬赏应自动刷新重置为 3 项全新未完成任务',
        );
        lobby.dispose();
      } finally {
        uiHost.remove();
      }
    }

    // =========================================================================
    // B1: 新 PvP 玩法「三骑车轮擂（1v1 KOF 宿命单挑）」机制与 UI 自检
    // =========================================================================
    {
      assert(
        isKofDuelMode('kofDuel') &&
          modeRiderCount('kofDuel') === 2 &&
          KOF_DUEL_PLAY_SEC === 120 &&
          KOF_DUEL_WIN_KILLS === 3,
        'kofDuel 应为 2 骑同场（1v1）、120s 赛时、连破 3 骑获胜模式',
      );

      const kofBalls = createRosterForMode('kofDuel', { player: 'hook', botHeroes: ['ring'] });
      assert(
        kofBalls.length === 2 && kofBalls[0]?.team === 'red' && kofBalls[1]?.team === 'blue',
        'createRosterForMode("kofDuel") 应生成红1 vs 蓝1 纯正 1v1 阵容',
      );
      const redBall = kofBalls[0]!;
      const blueBall = kofBalls[1]!;
      const blueBot = createSimpleBot(blueBall);

      const kofSession = createMatchSession(kofBalls, {
        mode: 'kofDuel',
        countdownSec: 0,
        kofRedLineup: ['hook', 'mirror', 'quake'],
        kofBlueLineup: ['ring', 'nail', 'gale'],
      });

      const snap0 = kofSession.snapshot();
      assert(
        redBall.hero === 'hook' &&
          blueBall.hero === 'ring' &&
          snap0.kofDuel?.redIndex === 0 &&
          snap0.kofDuel?.blueIndex === 0 &&
          snap0.kofDuel?.roundNum === 1,
        '车轮擂开局应由双方先锋（钩刺 VS 磁环）出战第 1 阵',
      );

      // 第 1 阵：红方钩刺先受创掉 100 血，随后击破蓝方先锋【磁环】
      redBall.invincibleRemain = 0;
      blueBall.invincibleRemain = 0;
      applyHpLoss(redBall, 100);
      const redDamagedHp = redBall.hp;
      const redUltBefore = redBall.ultEnergy;
      applyHpLoss(blueBall, blueBall.hp + 50);
      kofSession.tick(0.05, []);

      const snapAfterKo1 = kofSession.snapshot();
      assert(
        snapAfterKo1.phase === 'playing' &&
          snapAfterKo1.redKills === 1 &&
          snapAfterKo1.kofDuel?.blueIndex === 1 &&
          snapAfterKo1.kofDuel?.blueDefeated === 1 &&
          redBall.inPlay &&
          Math.abs(redBall.hp - Math.min(redBall.maxHp, redDamagedHp + KOF_VICTOR_HEAL)) <= 1 &&
          redBall.ultEnergy >= redUltBefore + 19,
        '车轮擂击破敌方先锋后胜者应留在场上保留残血并触发「凯旋回气」（+48血/+20怒），敌方顺位推进至中坚',
      );

      // 推进接力倒计时（1.15s），蓝方中坚【钉壳】满血带 25 初始怒气披挂登场，AI 施法器自动切换为 nail
      kofSession.tick(KOF_RELAY_DELAY_SEC + 0.1, []);
      blueBot.tick(0.05, kofBalls, 'playing', 0, false);
      assert(
        blueBall.inPlay &&
          blueBall.hero === 'nail' &&
          blueBall.hp === blueBall.maxHp &&
          blueBall.ultEnergy >= KOF_CHALLENGER_START_ULT &&
          blueBot.getCaster().getHero() === 'nail',
        '接力倒计时结束后敌方中坚【钉壳】应满血带 25 怒气登场，且 AI 技能施法器同步切为钉壳',
      );

      // 第 2 阵：蓝方钉壳反杀残血钩刺 -> 我方中坚【镜卫】接力上场并击破钉壳（红方达 2 杀赛点，蓝方主将【疾岚】登场）
      redBall.invincibleRemain = 0;
      applyHpLoss(redBall, redBall.hp + 50);
      kofSession.tick(0.05, []);
      assert(kofSession.snapshot().kofDuel?.redIndex === 1, '我方先锋阵亡后应轮到中坚【镜卫】接棒');
      kofSession.tick(KOF_RELAY_DELAY_SEC + 0.1, []);
      assert(redBall.inPlay && redBall.hero === 'mirror', '我方中坚【镜卫】应披挂登场');

      blueBall.invincibleRemain = 0;
      applyHpLoss(blueBall, blueBall.hp + 50);
      kofSession.tick(0.05, []);
      const snapMp = kofSession.snapshot();
      assert(
        snapMp.redKills === 2 &&
          snapMp.matchPoint === true &&
          snapMp.kofDuel?.blueIndex === 2,
        '连破敌方两骑后应进入赛点（matchPoint=true），敌方主将【疾岚】准备登场',
      );

      kofSession.tick(KOF_RELAY_DELAY_SEC + 0.1, []);
      blueBot.tick(0.05, kofBalls, 'playing', 0, false);
      assert(
        blueBall.inPlay && blueBall.hero === 'gale' && blueBot.getCaster().getHero() === 'gale',
        '敌方主将【疾岚】应披挂登场且 AI 切换为疾岚技能组',
      );

      // 验证局内顶栏 HUD 渲染双方先锋/中坚/主将顺位状态芯片
      const hudHost = document.createElement('div');
      const hud = createMatchHud(hudHost);
      hud.sync(kofSession.snapshot(), kofBalls, redBall.id);
      assert(
        hudHost.querySelectorAll('.matchHudRankChip.isKofPip').length === 6,
        '局内顶栏 HUD 应渲染红蓝双方共 6 枚三骑顺位状态芯片',
      );

      // 第 3 阵决胜：我方镜卫击破敌方主将【疾岚】 -> 连破三骑立即结算获胜！
      blueBall.invincibleRemain = 0;
      applyHpLoss(blueBall, blueBall.hp + 50);
      kofSession.tick(0.05, []);
      const snapWin = kofSession.snapshot();
      assert(
        snapWin.phase === 'result' &&
          snapWin.winner === 'red' &&
          snapWin.redKills === 3 &&
          snapWin.finishReason === '连破三骑',
        '击破敌方主将达 3 杀应立即以「连破三骑」结算红方获胜',
      );

      // 验证大厅三骑顺位排阵条（仅解锁 1 位英雄时自动补齐 2 位助战骑士，点击槽位可轮换，且匹配对战卡展示 1v1 三骑阵容）
      const kofMeta = createMetaStore(memoryMetaStorage());
      kofMeta.gmUnlockAllPvp();
      kofMeta.setPreferredMode('kofDuel');
      const kofHost = document.createElement('div');
      kofHost.style.cssText = 'position:fixed;left:-9999px;top:0;width:1280px;height:720px;';
      document.body.appendChild(kofHost);
      try {
        const kofLobby = createLobbyView(kofHost, {
          meta: kofMeta,
          getHero: () => 'hook',
          onPickHero: () => {},
          onStartMatch: () => {},
          onOpenHelp: () => {},
          onOpenSettings: () => {},
        });
        kofLobby.show('play');
        const lineupBar = kofHost.querySelector<HTMLElement>('[data-kof-lineup-bar="1"]');
        const slotBtns = [...kofHost.querySelectorAll<HTMLButtonElement>('[data-kof-slot]')];
        assert(
          lineupBar !== null &&
            slotBtns.length === 3 &&
            new Set(slotBtns.map((b) => b.dataset.kofHero)).size === 3 &&
            kofHost.querySelectorAll('.lobbyKofTrialChip').length === 2 &&
            !(kofHost.textContent ?? '').includes('科技') &&
            !(kofHost.textContent ?? '').includes('训练'),
          '选中三骑车轮擂时右下应展示三骑顺位排阵条（仅 1 位已解锁英雄时自动补入 2 位助战骑士保证随时可开赛）',
        );
        const beforeSlot0 = slotBtns[0]!.dataset.kofHero;
        slotBtns[0]!.click();
        const afterSlot0 = kofHost.querySelector<HTMLButtonElement>('[data-kof-slot="0"]')?.dataset.kofHero;
        assert(
          afterSlot0 !== beforeSlot0 &&
            new Set(
              [...kofHost.querySelectorAll<HTMLButtonElement>('[data-kof-slot]')].map((b) => b.dataset.kofHero),
            ).size === 3,
          '点击车轮擂槽位应轮换顺位且保持 3 位出战骑士互不重复',
        );

        const mm = createMatchmakingOverlay(kofHost);
        let readyPlanHeroCount = 0;
        mm.start({
          modeChoice: 'kofDuel',
          playerHero: 'hook',
          playerTrophies: 120,
          playerTitle: '见习骑士',
          kofRedLineup: kofMeta.getKofLineup('hook'),
          queueMs: 0,
          versusMs: 0,
          onReady: (plan) => {
            readyPlanHeroCount = (plan.kofRedLineup?.length ?? 0) + (plan.kofBlueLineup?.length ?? 0);
          },
        });
        assert(readyPlanHeroCount === 6, '三骑车轮擂匹配计划应完整携带红蓝双方共 6 位出战骑士顺位');
        mm.dispose();
        kofLobby.dispose();
      } finally {
        kofHost.remove();
      }
    }
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
  }
}
