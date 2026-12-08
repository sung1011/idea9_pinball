import { LARGE_MAP_POSTS } from './arenaBounds';
import { applyHpLoss } from './hpLoss';
import { isLargeMapMode, isPveMode, MATCH_MODE_IDS } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { pickFanEnemyConeBody } from './skillQuery';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyPveChapter1] ${msg}`);
  }
}

export function verifyPveChapter1(): void {
  // 1. 章节英雄指定与 PvP 列表隔离校验：第一章钩刺、第二章磁环、第三章钉壳
  assert(
    MATCH_MODE_IDS.join('/') === 'eightKill/controlPoint/royalPolo/fourTeams/bounty8',
    'MATCH_MODE_IDS 应保持 5 个 PvP 匹配模式不变',
  );
  assert(isPveMode('pveCh1') && isLargeMapMode('pveCh1'), 'pveCh1 应识别为大地图 PvE 模式');
  assert(
    CAMPAIGN_CHAPTERS.length === 7 &&
      CAMPAIGN_CHAPTERS.map((c) => c.hero).join('/') === 'hook/ring/nail/chain/arc/well/mirror' &&
      CAMPAIGN_CHAPTERS[0]?.available === true,
    '战役前七章应分别对应钩刺、磁环、钉壳、链生、闪弧、井绳、镜卫七位骑士',
  );

  // 新档未解锁磁环/钉壳时，通关对应战役章节即永久解锁该骑士且不改动荣耀杯
  const meta = createMetaStore(memoryMetaStorage());
  assert(!meta.isHeroUnlocked('ring') && !meta.isHeroUnlocked('nail'), '新档默认未解锁磁环与钉壳');

  // 2. 第一幕初始化与铁骑践踏 + 钩矛越阵锁定高价值目标校验
  const balls = createRosterForMode('pveCh1');
  const session = createMatchSession(balls, { mode: 'pveCh1', countdownSec: 0 });
  const player = balls[0];
  assert(player.hero === 'hook' && player.maxHp === 360, '第一章玩家应强制指定为钩刺（360 生命）');

  const snap1 = session.snapshot();
  assert(
    snap1.pve?.act === 'act1_flags' && snap1.pve.objectiveTarget === 3 && snap1.pve.gateIntact === true,
    '第一幕应为拔除 3 座敌营帅旗且东门玄铁锁链闭合',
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
    snap2.pve?.act === 'act2_siege' && snap2.pve.objectiveTarget === 2,
    `拔除 3 旗后应进入第二幕爆炎轰门，实际 ${snap2.pve?.act}`,
  );

  // 推进 3.6s 触发紧急军令（赤羽传令快马）并截杀
  session.debugAdvance(3.7);
  const scout = balls.find((b) => b.inPlay && b.pveRole === 'scout');
  assert(Boolean(scout && session.snapshot().pve?.urgent?.active), '第二幕 3.5s 后应刷出紧急军令赤羽传令快马');
  if (scout) {
    applyHpLoss(scout, scout.hp + 20);
    session.tick(0.05, []);
  }
  assert(session.snapshot().pve?.urgent?.completed === true, '击破传令快马应完成紧急军令');

  // 推动两辆爆炎火油车轰碎东侧两处玄铁锁柱 -> 进入第三幕主帅决战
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
      }
    }
  }

  const snap3 = session.snapshot();
  assert(
    snap3.pve?.act === 'act3_boss' &&
      snap3.pve.gateIntact === false &&
      session.pveGateBarrierX() === null &&
      Boolean(snap3.pve.boss),
    '两座锁柱轰破后玄铁营门应开启并进入第三幕重锤督军铁屠决战',
  );

  // 4. 第三幕主帅破防机制：引诱撞柱 + 护法断链 -> 落马破防 (×2.15 易伤) -> 斩首通关 & S 级评级记录
  const boss = balls.find((b) => b.inPlay && b.pveRole === 'boss')!;
  assert(Boolean(boss), '第三幕主帅铁屠应在场');

  // 推进至第一轮蛮牛狂冲并让其撞上关隘石柱 (58, 15)
  const post = LARGE_MAP_POSTS[1];
  boss.x = post.x + 7.5;
  boss.y = post.y;
  player.x = post.x - 4.0;
  player.y = post.y;
  for (let step = 0; step < 55; step += 1) {
    player.x = post.x - 4.0;
    player.y = post.y;
    player.vx = 0;
    player.vy = 0;
    const st = stepPhysics(balls, 0.08, { pveGateX: null });
    session.tick(0.08, st.hits);
    if ((session.snapshot().pve?.boss?.posture ?? 100) < 100) {
      break;
    }
  }
  const postureAfterPillar = session.snapshot().pve?.boss?.posture ?? 100;
  assert(postureAfterPillar <= 50, `督军蛮牛冲撞击石柱应大幅崩减架势，实际剩余 ${postureAfterPillar}`);

  // 推进至第二轮锁魂铁链阵，斩杀护法铁链卫触发落马破防！
  for (let step = 0; step < 45; step += 1) {
    session.tick(0.1, []);
    const guards = balls.filter((b) => b.inPlay && b.pveRole === 'chainGuard');
    if (guards.length > 0) {
      for (const g of guards) {
        applyHpLoss(g, g.hp + 20);
      }
      session.tick(0.05, []);
      break;
    }
  }
  const brokenBoss = session.snapshot().pve?.boss;
  assert(
    Boolean(brokenBoss && brokenBoss.brokenRemain > 0 && boss.pveBossBroken && boss.shieldMul > 2.0),
    '斩杀护法断链后主帅铁屠应进入落马破防易伤态 (×2.15)',
  );

  // 斩杀主帅通关并写入战役战绩，确认不改变排位荣耀杯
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
    rec.clears === 1 && rec.bestGrade === 'S' && meta.getState().trophies === cupsBefore,
    '战役通关应记录最佳评级 S 且不改动 PvP 荣耀杯',
  );
}
