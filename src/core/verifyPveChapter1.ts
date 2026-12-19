import { LARGE_MAP_POSTS } from './arenaBounds';
import { applyHpLoss } from './hpLoss';
import { isLargeMapMode, isPveMode, MATCH_MODE_IDS } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { createSkillCaster } from './skillCaster';
import { pickFanEnemyConeBody } from './skillQuery';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyPveChapter1] ${msg}`);
  }
}

export function verifyPveChapter1(): void {
  // 1. 章节英雄指定与 PvP 列表隔离校验：第一章钩刺、第二章磁环、第三章钉壳
  assert(
    MATCH_MODE_IDS.join('/') ===
      'arenaBrawl/royalPolo/fourTeams/controlPoint/bounty8/eightKill/kofDuel/ironRoyale/ironRally/bombTag/royalPinball/ringTilt',
    'MATCH_MODE_IDS 应包含全部 PvP 匹配模式',
  );
  assert(isPveMode('pveCh1') && isLargeMapMode('pveCh1'), 'pveCh1 应识别为大地图 PvE 模式');
  assert(
    CAMPAIGN_CHAPTERS.length === 10 &&
      CAMPAIGN_CHAPTERS.map((c) => c.hero).join('/') ===
        'hook/ring/nail/chain/arc/well/mirror/quake/gale/prism' &&
      CAMPAIGN_CHAPTERS[0]?.available === true &&
      CAMPAIGN_CHAPTERS[0]?.acts.map((a) => `${a.goalTone}:${a.goal}`).join('|') ===
        'flag:拔除 3 座敌营帅旗|siege:推火油车轰碎玄铁营门|boss:击败主帅【铁屠】',
    '战役十章应对应十位骑士，且第一章三幕主目标与分色标签简洁醒目',
  );
  assert(
    CAMPAIGN_CHAPTERS.every(
      (c) =>
        c.subtitle.length <= 20 &&
        c.acts.every((a) => a.goal.length <= 18 && a.desc.length <= 32),
    ),
    '英雄战役全 10 章文案应保持精炼（副标题 <= 20 字、目标 <= 18 字、要点 <= 32 字）',
  );

  // 新档初始仅解锁钩刺与破阵擂台（及默认开放的铁骑吃鸡、铁蹄狂飙）、锁定 PvE
  const meta = createMetaStore(memoryMetaStorage());
  assert(
    meta.unlockedHeroes().join('/') === 'hook' &&
      !meta.isHeroUnlocked('ring') &&
      meta.unlockedPvpChoices().join('/') === 'arenaBrawl/ironRoyale/ironRally/bombTag/royalPinball/ringTilt' &&
      !meta.isPveUnlocked() &&
      !meta.isChapterUnlocked('ch1_hook'),
    '新档默认应仅解锁【钩刺】与初始开放 PvP 玩法，PvE 英雄战役初始锁定',
  );
  meta.recordMatch({
    matchId: 'pve-ch1-unlock-gate',
    mode: 'arenaBrawl',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    practice: false,
    scoreText: '3:6',
  });
  assert(
    meta.isPveUnlocked() &&
      meta.isChapterUnlocked('ch1_hook') &&
      !meta.isChapterUnlocked('ch2_ring') &&
      meta.isPvpChoiceUnlocked('royalPolo'),
    '完成 1 局破阵擂台（即使战败）后应开启 PvE 第一章与皇家马球',
  );

  // 2. 第一幕初始化与铁骑践踏 + 钩矛越阵锁定高价值目标校验
  const balls = createRosterForMode('pveCh1');
  const session = createMatchSession(balls, { mode: 'pveCh1', countdownSec: 0 });
  const player = balls[0];
  assert(player.hero === 'hook' && player.maxHp === 420, '第一章玩家应强制指定为钩刺（无视未解锁限制，420 生命）');

  const snap1 = session.snapshot();
  assert(
    snap1.pve?.act === 'act1_flags' &&
      snap1.pve.objectiveTitle === '拔除 3 座敌营帅旗' &&
      snap1.pve.objectiveTone === 'flag' &&
      snap1.pve.objectiveTarget === 3 &&
      snap1.pve.gateIntact === true,
    '第一幕主目标应为金色高亮「拔除 3 座敌营帅旗」且东门玄铁锁链闭合',
  );

  // 钩矛扇面高优目标锁定：杂兵挡在战鼓官前方时，钩矛优先锁战鼓护旗官
  const minionFront = balls.find((b) => b.inPlay && b.pveRole === 'minion')!;
  const drummerBack = balls.find((b) => b.inPlay && b.pveRole === 'drummer')!;
  assert(Boolean(minionFront && drummerBack), '第一幕应生成步卒杂兵与战鼓护旗官');
  player.x = 20;
  player.y = 23;
  minionFront.x = 22.3;
  minionFront.y = 23.0;
  drummerBack.x = 24.8;
  drummerBack.y = 23.1;
  const picked = pickFanEnemyConeBody(player, balls, 1, 0, (25 * Math.PI) / 180, 6.0, false);
  assert(
    picked?.target.id === drummerBack.id,
    '钩矛扇面存在步卒与战鼓官时应优先锁定后排战鼓护旗官',
  );

  // 铁骑践踏：高速撞过步卒不弹回玩家、不触发 1.5s 枪尖长冷却
  player.x = 21.6;
  player.y = 23.0;
  player.vx = 6.8;
  player.vy = 0;
  player.spearCdRemain = 0;
  const stepTrample = stepPhysics(balls, 0.05, { pveGateX: session.pveGateBarrierX() });
  session.tick(0.05, stepTrample.hits);
  assert(
    player.vx > 5.0 && player.spearCdRemain === 0,
    `铁骑践踏步卒不应弹停战马或进入枪尖冷却 (vx=${player.vx}, cd=${player.spearCdRemain})`,
  );

  // 3. 拔除 3 座帅旗 -> 进入第二幕（爆炎火油车轰门 & 紧急截杀传令快马）
  const flags = balls.filter((b) => b.inPlay && b.pveRole === 'flag');
  assert(flags.length === 3, `第一幕应有 3 座敌营帅旗，实际 ${flags.length}`);
  for (const f of flags) {
    applyHpLoss(f, f.hp + 50);
    session.tick(0.05, []);
  }
  const snap2 = session.snapshot();
  assert(
    snap2.pve?.act === 'act2_siege' &&
      snap2.pve.objectiveTitle === '推火油车轰碎玄铁营门' &&
      snap2.pve.objectiveTone === 'siege' &&
      snap2.pve.objectiveTarget === 2,
    `拔除 3 旗后应进入第二幕爆炎轰门，实际 ${snap2.pve?.act}`,
  );

  // 第二幕开场先不急刷双线紧急军令；轰断第 1 根锁柱后触发赤羽传令快马并截杀，再轰断第 2 根进入第三幕
  session.debugAdvance(4.0);
  assert(!session.snapshot().pve?.urgent?.active, '第二幕开场 4s 内不应过早双线刷出紧急军令');

  for (let lockIdx = 0; lockIdx < 2; lockIdx += 1) {
    const cart = balls.find((b) => b.inPlay && b.pveRole === 'cart');
    assert(Boolean(cart), `第二幕应存在可用爆炎火油车 (lock=${lockIdx})`);
    if (cart) {
      const openLock = session.snapshot().pve!.gateLocks.find((l) => !l.broken)!;
      player.x = openLock.x - 4.2;
      player.y = openLock.y;
      player.vx = 7.5;
      player.vy = 0;
      cart.x = openLock.x - 2.3;
      cart.y = openLock.y;
      session.tick(0.08, []);
      for (let s = 0; s < 10 && session.snapshot().pve?.act === 'act2_siege'; s += 1) {
        const st = stepPhysics(balls, 0.05, { pveGateX: session.pveGateBarrierX() });
        session.tick(0.05, st.hits);
        if (lockIdx === 0 && session.snapshot().pve?.gateLocks.filter((l) => l.broken).length === 1) {
          break;
        }
      }
    }
    if (lockIdx === 0) {
      session.tick(0.05, []);
      const scout = balls.find((b) => b.inPlay && b.pveRole === 'scout');
      assert(Boolean(scout && session.snapshot().pve?.urgent?.active), '轰断第 1 根锁柱后应触发紧急军令赤羽传令快马');
      if (scout) {
        applyHpLoss(scout, scout.hp + 20);
        session.tick(0.05, []);
      }
      assert(session.snapshot().pve?.urgent?.completed === true, '击破传令快马应完成紧急军令');
    }
  }

  const snap3 = session.snapshot();
  assert(
    snap3.pve?.act === 'act3_boss' &&
      snap3.pve.objectiveTitle === '击败主帅【铁屠】' &&
      snap3.pve.objectiveTone === 'boss' &&
      snap3.pve.gateIntact === false &&
      session.pveGateBarrierX() === null &&
      Boolean(snap3.pve.boss),
    '两座锁柱轰破后玄铁营门应开启并进入第三幕重锤督军铁屠决战',
  );

  // 4. 第三幕主帅血量新手友好下调（560 / 640）、撞柱一次满破防与一发【钩矛】扯断铁链破防校验
  const boss = balls.find((b) => b.inPlay && b.pveRole === 'boss')!;
  assert(
    Boolean(boss) && boss.maxHp === 560,
    `完成紧急军令后主帅铁屠血量应为 560，实际 ${boss?.maxHp}`,
  );

  // 推进至第一轮蛮牛狂冲并让其撞上关隘石柱 (58, 15)，一次撞柱直接满破防
  const post = LARGE_MAP_POSTS[1];
  boss.x = post.x + 7.5;
  boss.y = post.y;
  player.x = post.x - 4.0;
  player.y = post.y;
  for (let step = 0; step < 65; step += 1) {
    player.x = post.x - 4.0;
    player.y = post.y;
    player.vx = 0;
    player.vy = 0;
    const st = stepPhysics(balls, 0.08, { pveGateX: null });
    session.tick(0.08, st.hits);
    if ((session.snapshot().pve?.boss?.posture ?? 100) === 0) {
      break;
    }
  }
  const pillarBoss = session.snapshot().pve?.boss;
  assert(
    Boolean(pillarBoss && pillarBoss.posture === 0 && pillarBoss.brokenRemain > 0),
    `督军蛮牛冲撞击石柱应一次直接满破防，实际 posture=${pillarBoss?.posture}, broken=${pillarBoss?.brokenRemain}`,
  );

  // 推进至第二轮锁魂铁链阵：仅施放一发【钩矛】（扫过紫色锁魂铁链或锁定护法）即可一键扯断铁链并直接破防！
  const hookCaster = createSkillCaster('hook');
  let sawChainRitual = false;
  for (let step = 0; step < 120; step += 1) {
    session.tick(0.1, []);
    const guards = balls.filter((b) => b.inPlay && b.pveRole === 'chainGuard');
    if (guards.length > 0) {
      sawChainRitual = true;
      const g0 = guards[0];
      const midX = (g0.x + boss.x) * 0.5;
      const midY = (g0.y + boss.y) * 0.5;
      player.x = midX - 3.2;
      player.y = midY;
      player.facingX = 1;
      player.facingY = 0;
      player.stunRemain = 0;
      player.silenceRemain = 0;
      // 按下并朝铁链中段释放 1 技能【钩矛】
      hookCaster.handleInput(
        player,
        {
          aimX: 1,
          aimY: 0,
          hasAim: true,
          steerAim: false,
          skillPress: 1,
          confirmRelease: false,
          cancelAim: false,
        },
        balls,
      );
      hookCaster.handleInput(
        player,
        {
          aimX: 1,
          aimY: 0,
          hasAim: true,
          steerAim: false,
          skillPress: 0,
          confirmRelease: true,
          cancelAim: false,
        },
        balls,
      );
      for (let f = 0; f < 10; f += 1) {
        const sHits = hookCaster.tick(player, 0.05, balls);
        session.tick(0.05, sHits);
      }
      break;
    }
  }
  const brokenBoss = session.snapshot().pve?.boss;
  const remainingGuards = balls.filter((b) => b.inPlay && b.pveRole === 'chainGuard').length;
  assert(
    sawChainRitual &&
      remainingGuards === 0 &&
      Boolean(brokenBoss && brokenBoss.brokenRemain > 0 && boss.pveBossBroken && boss.shieldMul > 2.0),
    `一发【钩矛】应直接扯断全部锁魂铁链并令铁屠落马破防 (×2.15)，guards=${remainingGuards}, broken=${brokenBoss?.brokenRemain}`,
  );

  // 斩杀主帅通关并写入战役战绩：确认永久解锁【钩刺】且不改变排位荣耀杯
  const cupsBefore = meta.getState().trophies;
  applyHpLoss(boss, boss.hp + 100);
  session.tick(0.05, []);
  const finalSnap = session.snapshot();
  assert(
    finalSnap.phase === 'result' &&
      finalSnap.winner === 'red' &&
      finalSnap.pve?.cleared === true &&
      finalSnap.pve?.grade === 'S',
    `零阵亡+完成紧急军令击败主帅应评定 S 级破阵大捷，实际 grade=${finalSnap.pve?.grade}`,
  );

  const rec = meta.recordPveRun({
    matchId: finalSnap.matchId,
    chapterId: 'ch1_hook',
    cleared: true,
    grade: finalSnap.pve!.grade,
    elapsedSec: finalSnap.elapsedSec,
    urgentCompleted: true,
  });
  assert(
    rec.clears === 1 &&
      rec.bestGrade === 'S' &&
      meta.isHeroUnlocked('hook') &&
      meta.isPvpUnlocked() &&
      !meta.isHeroUnlocked('ring') &&
      meta.getState().crownProgress === 1 &&
      meta.getState().trophies === cupsBefore,
    '通关第一章应永久解锁【钩刺】并开启全部 PvP、记录最佳评级 S 与皇冠宝箱 +1',
  );
  const rec2 = meta.recordPveRun({
    matchId: 'pve-ch2-verify',
    chapterId: 'ch2_ring',
    cleared: true,
    grade: 'A',
    elapsedSec: 110,
    urgentCompleted: true,
  });
  assert(
    rec2.clears === 1 &&
      rec2.bestGrade === 'A' &&
      meta.isHeroUnlocked('ring') &&
      !meta.isHeroUnlocked('nail') &&
      meta.getState().crownProgress === 2 &&
      meta.getState().trophies === cupsBefore,
    '通关第二章应永久解锁对应英雄【磁环】并推进皇冠进度',
  );
}
