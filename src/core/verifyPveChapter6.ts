import { setLargeArenaEnabled } from './arenaBounds';
import { applyHpLoss } from './hpLoss';
import { resetMatchFieldFx } from './matchFieldReset';
import { isLargeMapMode, isPveMode } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { PVE_CH6_ACT2_SETUPS, PVE_CH6_ACT3_TRAPS } from './pveChapter6';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { getStake } from './ropeStakes';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS } from './techIds';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyPveChapter6] ${msg}`);
  }
}

function pressAndRelease(
  caster: ReturnType<typeof createSkillCaster>,
  player: import('./ballBody').BallBody,
  balls: readonly import('./ballBody').BallBody[],
  slot: SkillSlot,
  aimX: number,
  aimY: number,
  pointer?: { x: number; y: number },
): void {
  const press: ActionSample = {
    aimX,
    aimY,
    hasAim: true,
    pointerX: pointer?.x,
    pointerY: pointer?.y,
    hasPointer: Boolean(pointer),
    steerAim: false,
    skillPress: slot,
    confirmRelease: false,
    cancelAim: false,
  };
  const release: ActionSample = {
    aimX,
    aimY,
    hasAim: true,
    pointerX: pointer?.x,
    pointerY: pointer?.y,
    hasPointer: Boolean(pointer),
    steerAim: false,
    skillPress: 0,
    confirmRelease: true,
    cancelAim: false,
  };
  caster.handleInput(player, press, balls);
  caster.handleInput(player, release, balls);
}

function stepFrames(
  count: number,
  dt: number,
  caster: ReturnType<typeof createSkillCaster>,
  player: import('./ballBody').BallBody,
  balls: import('./ballBody').BallBody[],
  session: ReturnType<typeof createMatchSession>,
): void {
  for (let f = 0; f < count; f += 1) {
    const sHits = caster.tick(player, dt, balls);
    const pStep = stepPhysics(balls, dt);
    const aHits = caster.afterPhysics(player, dt, balls, pStep.wallHitIds.includes(player.id));
    session.tick(dt, [...sHits, ...pStep.hits, ...aHits]);
  }
}

export function verifyPveChapter6(): void {
  // 1. 第六章「荒原猎阵（井绳篇）」反同质化三幕配置与逐章解锁前置校验
  assert(isPveMode('pveCh6') && isLargeMapMode('pveCh6'), 'pveCh6 应识别为 84×46 大地图 PvE 模式');
  const ch6 = CAMPAIGN_CHAPTERS[5];
  assert(
    Boolean(ch6) &&
      ch6.id === 'ch6_well' &&
      ch6.title === '荒原猎阵' &&
      ch6.hero === 'well' &&
      ch6.available === true &&
      ch6.acts.map((a) => `${a.goalTone}:${a.goal}`).join('|') ===
        'flag:架设【索桩+回索】绊马线拦截全歼 6 骑突围掠夺骑|siege:踏入捕兽铁夹坑放【易位】诱捕拔除 3 名铁障重炮官|boss:以【天罗锁井】、【回索】绊倒冲锋或【易位】换夹击败【饕鬃】',
    '第六章应为「荒原猎阵」且三幕主目标深度契合井绳立桩绊马、移形易位与天罗巨网特质、与前五章零同质化',
  );

  setLargeArenaEnabled(true);
  resetMatchFieldFx();

  try {
    const meta = createMetaStore(memoryMetaStorage());
    assert(!meta.isHeroUnlocked('well'), '初始号井绳应未解锁（由荣耀大道 760 杯解锁）');
    assert(
      !meta.isChapterUnlocked('ch6_well') && meta.chapterPrerequisite('ch6_well')?.id === 'ch1_hook',
      '新档未通关前五章时，第六章首个缺失前置应为第一章',
    );
    for (const cid of ['ch1_hook', 'ch2_ring', 'ch3_nail', 'ch4_chain'] as const) {
      meta.recordPveRun({
        matchId: `pve-${cid}-for-ch6`,
        chapterId: cid,
        cleared: true,
        grade: 'S',
        elapsedSec: 105,
        urgentCompleted: true,
      });
    }
    assert(
      !meta.isChapterUnlocked('ch6_well') && meta.chapterPrerequisite('ch6_well')?.id === 'ch5_arc',
      '仅通关前四章后，第六章应受第五章前置约束锁定',
    );
    meta.recordPveRun({
      matchId: 'pve-ch5_arc-for-ch6',
      chapterId: 'ch5_arc',
      cleared: true,
      grade: 'S',
      elapsedSec: 115,
      urgentCompleted: true,
    });
    assert(
      meta.isChapterUnlocked('ch6_well') && !meta.isChapterUnlocked('ch7_mirror'),
      '通关前五章后第六章应解锁可出征，未开放的第七章仍锁定',
    );

    // 2. 第一幕：绊马锁峡 · 横投【3·索桩】+ 拉紧【4·回索】绊马线破甲定身 (×2.4) + 【1·索爆】双心共振全歼 6 骑突围掠夺骑
    const balls = createRosterForMode('pveCh6');
    const session = createMatchSession(balls, { mode: 'pveCh6', countdownSec: 0 });
    const player = balls[0];
    const wellCaster = createSkillCaster('well', {
      techs: () => ({ ...EMPTY_COMBAT_TECHS, wellBlast: true }),
    });

    assert(
      player.hero === 'well' && player.maxHp === 360 && session.pveGateBarrierX() === null,
      '第六章应强制指定满强化井绳（360 生命），且全图 84×46 断崖猎谷无门锁开放',
    );

    session.tick(0.05, []);
    const snap1 = session.snapshot();
    const outlaw0 = balls.find((b) => b.inPlay && b.pveRole === 'outlawRider')!;
    assert(
      snap1.pve?.chapterId === 'ch6_well' &&
        snap1.pve.act === 'act1_canyon' &&
        snap1.pve.objectiveTarget === 6 &&
        Boolean(outlaw0) &&
        Math.abs(outlaw0.shieldMul - 0.2) < 0.05,
      '第一幕应刷出披 80% 冲势减伤甲向东突围的荒原掠夺骑',
    );

    player.invincibleRemain = 0;
    let verifiedReelTrip = false;
    for (let guard = 0; guard < 12 && session.snapshot().pve?.act === 'act1_canyon'; guard += 1) {
      const progressBefore = session.snapshot().pve?.objectiveProgress ?? 0;
      const rider = balls.find((b) => b.inPlay && b.pveRole === 'outlawRider');
      if (!rider) {
        session.tick(0.05, []);
        continue;
      }
      // 横跨突围骑航道南北两侧投下【3·索桩】
      wellCaster.tick(player, 15.0, balls);
      const lineX = clampTest(rider.x + 2.4, 18.0, 68.0);
      const northY = rider.y - 2.1;
      const southY = rider.y + 2.1;
      player.x = lineX;
      player.y = northY;
      player.vx = 0;
      player.vy = 0;
      player.facingX = 0;
      player.facingY = 1;

      pressAndRelease(wellCaster, player, balls, 3, 0, 1, { x: lineX, y: southY });
      stepFrames(7, 0.05, wellCaster, player, balls, session);
      const stake = getStake(player.id);
      assert(stake !== null, '【3·索桩】应在峡道对侧钉下实体木桩');

      // 待突围骑奔至（井绳 ↔ 索桩）连线上时瞬间拉紧【4·回索】！
      player.x = lineX;
      player.y = northY;
      player.vx = 0;
      player.vy = 0;
      rider.x = (player.x + stake!.x) * 0.5;
      rider.y = (player.y + stake!.y) * 0.5;
      pressAndRelease(wellCaster, player, balls, 4, 0, 1);
      stepFrames(2, 0.05, wellCaster, player, balls, session);

      if (rider.inPlay && rider.pveRole === 'outlawRider') {
        assert(
          !rider.pveShieldIntact && Math.abs(rider.shieldMul - 2.4) < 0.05 && rider.pinLocked,
          `【4·回索】绊马线命中突围骑应定身破甲并赋 ×2.4 易伤 (intact=${rider.pveShieldIntact}, mul=${rider.shieldMul})`,
        );
        verifiedReelTrip = true;

        // 紧接释放【1·索爆】：突围骑同时位于井绳 (2.1) 与索桩 (2.1) 爆炸圈内（<=3.1），四段双心共振直接绞杀！
        pressAndRelease(wellCaster, player, balls, 1, 0, 1);
        stepFrames(30, 0.05, wellCaster, player, balls, session);
        const snapAfterBlast = session.snapshot();
        assert(
          snapAfterBlast.pve?.act === 'act2_swaptrap' ||
            (snapAfterBlast.pve?.objectiveProgress ?? 0) > progressBefore,
          '对绊倒在桩线中央的突围骑施放【1·索爆】双心共振应直接将其轰杀推进拦截计数',
        );
      }
    }

    const snap2 = session.snapshot();
    assert(
      verifiedReelTrip &&
        snap2.pve?.act === 'act2_swaptrap' &&
        snap2.pve.hunterTraps?.length === 3 &&
        snap2.pve.bunkerPads?.length === 3,
      `绊马索拦截全歼 6 骑突围骑后应进入第二幕移形易位，实际 act=${snap2.pve?.act}`,
    );

    // 3. 第二幕：验证【3·索桩 + 2·易位】远距换桩机动 + 踏上捕兽铁夹坑施放【2·易位】将铁障重炮官直接换入巨夹碎甲 (×2.5)
    session.tick(0.05, []);
    // 先在西侧空地验证无敌人在旁时【2·易位】可与自身索桩远距互换位置
    for (const m of balls) {
      if (m.inPlay && m.pveRole === 'minion') {
        m.x = 50.0;
        m.y = 23.0;
      }
    }
    wellCaster.tick(player, 15.0, balls);
    player.x = 14.0;
    player.y = 23.0;
    player.vx = 0;
    player.vy = 0;
    pressAndRelease(wellCaster, player, balls, 3, 1, 0, { x: 20.0, y: 23.0 });
    stepFrames(7, 0.05, wellCaster, player, balls, session);
    const oldX = player.x;
    pressAndRelease(wellCaster, player, balls, 2, 1, 0);
    stepFrames(6, 0.05, wellCaster, player, balls, session);
    assert(
      player.x > 19.2 && Math.abs((getStake(player.id)?.x ?? 99) - oldX) < 1.2,
      '周围无敌骑时按【2·易位】应与自身【3·索桩】远距互换坐标',
    );

    const cannonsInit = balls.filter((b) => b.inPlay && b.pveRole === 'cliffCannon');
    assert(
      cannonsInit.length === 3 && Math.abs(cannonsInit[0].shieldMul - 0.1) < 0.05,
      '第二幕 3 名铁障重炮官在金铁堡圈内应享有 90% 减伤 (shieldMul=0.1)',
    );

    let sawGoldenStags = false;
    for (let cIdx = 0; cIdx < 3; cIdx += 1) {
      const setup = PVE_CH6_ACT2_SETUPS[cIdx];
      const cannon = balls.find(
        (b) =>
          b.inPlay &&
          b.pveRole === 'cliffCannon' &&
          Math.hypot(b.x - setup.bunkerX, b.y - setup.bunkerY) <= 1.5,
      )!;
      assert(Boolean(cannon), `应存在第 ${cIdx + 1} 名待拔除的铁障重炮官`);

      // 骑马站上堡外捕兽铁夹坑 (距离重炮官 4.6 格 < 5.8 格)，施放【2·易位】把重炮官直接换进铁夹坑！
      wellCaster.tick(player, 15.0, balls);
      player.x = setup.trapX;
      player.y = setup.trapY;
      player.vx = 0;
      player.vy = 0;
      pressAndRelease(wellCaster, player, balls, 2, 1, 0);
      stepFrames(6, 0.05, wellCaster, player, balls, session);

      assert(
        Math.hypot(cannon.x - setup.trapX, cannon.y - setup.trapY) < 1.0 &&
          Math.hypot(player.x - setup.bunkerX, player.y - setup.bunkerY) < 1.5 &&
          session.snapshot().pve?.hunterTraps?.[cIdx]?.armed === false &&
          !cannon.pveShieldIntact &&
          Math.abs(cannon.shieldMul - 2.5) < 0.05 &&
          cannon.hp < cannon.maxHp - 100,
        `站铁夹坑按【2·易位】应将铁障重炮官换进巨夹咬碎护甲并赋 ×2.5 易伤 (intact=${cannon.pveShieldIntact}, mul=${cannon.shieldMul}, hp=${cannon.hp})`,
      );

      applyHpLoss(cannon, cannon.hp + 30);
      session.tick(0.05, []);

      const stags = balls.filter((b) => b.inPlay && b.pveRole === 'goldenStag');
      if (stags.length === 2) {
        sawGoldenStags = true;
        for (const stag of stags) {
          wellCaster.tick(player, 15.0, balls);
          player.x = stag.x;
          player.y = stag.y - 2.0;
          player.vx = 0;
          player.vy = 0;
          pressAndRelease(wellCaster, player, balls, 3, 0, 1, { x: stag.x, y: stag.y + 2.0 });
          stepFrames(7, 0.05, wellCaster, player, balls, session);
          const st = getStake(player.id)!;
          stag.x = (player.x + st.x) * 0.5;
          stag.y = (player.y + st.y) * 0.5;
          pressAndRelease(wellCaster, player, balls, 4, 0, 1);
          stepFrames(2, 0.05, wellCaster, player, balls, session);
          applyHpLoss(stag, stag.hp + 20);
          session.tick(0.05, []);
        }
        assert(
          session.snapshot().pve?.urgent?.completed === true && player.ultEnergy >= 100,
          '以绊马索生擒 2 头荒原金角灵兽应完成紧急军令并充满【5·天罗锁井】必杀能量',
        );
      }
    }
    assert(sawGoldenStags, '拔除首名铁障重炮官后应触发荒原金角灵兽紧急军令');

    const snap3 = session.snapshot();
    assert(
      snap3.pve?.act === 'act3_beastking' &&
        Boolean(snap3.pve.boss) &&
        snap3.pve.hunterTraps?.length === 3,
      `拔除全部 3 名铁障重炮官后应进入第三幕天罗缚兽决战，实际 act=${snap3.pve?.act}`,
    );

    // 4. 第三幕：【狂暴巨角兽王·饕鬃】· 【3·索桩 + 4·回索】冲锋绊马一击满破防 + 踏铁夹【2·易位】诱夹 (-65 架势) + 【5·天罗锁井】巨网锁王满破防 ×2.35
    const boss = balls.find((b) => b.inPlay && b.pveRole === 'boss')!;
    assert(
      Boolean(boss) && boss.maxHp === 780,
      `完成金角灵兽紧急军令后，巨角兽王最大生命应削减至 780，实际 maxHp=${boss?.maxHp}`,
    );

    // 验证 1：在兽王冲锋航线上横拉【3·索桩 + 4·回索】绊马线 -> 当场掀翻狂奔兽王一击满破防 (×2.35)！
    wellCaster.tick(player, 15.0, balls);
    player.x = 53.0;
    player.y = 20.5;
    player.vx = 0;
    player.vy = 0;
    pressAndRelease(wellCaster, player, balls, 3, 0, 1, { x: 53.0, y: 25.5 });
    stepFrames(7, 0.05, wellCaster, player, balls, session);
    const bossStake = getStake(player.id)!;
    player.x = 53.0;
    player.y = 20.5;
    boss.x = (player.x + bossStake.x) * 0.5;
    boss.y = (player.y + bossStake.y) * 0.5;
    pressAndRelease(wellCaster, player, balls, 4, 0, 1);
    stepFrames(2, 0.05, wellCaster, player, balls, session);
    assert(
      Boolean(boss.pveBossBroken) &&
        Math.abs(boss.shieldMul - 2.35) < 0.05 &&
        session.snapshot().pve?.boss?.posture === 0,
      `兽王冲锋蓄势/狂奔时横拉【4·回索】绊马应一击掀翻满破防 ×2.35 (broken=${boss.pveBossBroken}, mul=${boss.shieldMul})`,
    );

    // 推进 6.2 秒待兽王重整起身（架势恢复 100），再验证踏铁夹【2·易位】诱夹 (-65 架势) 与【5·天罗锁井】巨网满破防！
    for (let s = 0; s < 63; s += 1) {
      player.hp = player.maxHp;
      session.tick(0.1, []);
    }
    assert(!boss.pveBossBroken && session.snapshot().pve?.boss?.posture === 100, '6s 破防结束后兽王应起身重聚 100 架势');

    const trap0 = PVE_CH6_ACT3_TRAPS[0];
    wellCaster.tick(player, 15.0, balls);
    player.x = trap0.x;
    player.y = trap0.y;
    player.vx = 0;
    player.vy = 0;
    boss.x = trap0.x + 4.4;
    boss.y = trap0.y;
    boss.vx = 0;
    boss.vy = 0;
    pressAndRelease(wellCaster, player, balls, 2, 1, 0);
    stepFrames(6, 0.05, wellCaster, player, balls, session);
    assert(
      session.snapshot().pve?.hunterTraps?.[0]?.armed === false &&
        session.snapshot().pve?.boss?.posture === 35,
      `站缚兽铁夹坑按【2·易位】应将兽王换进巨夹并重削 65 架势，实际 posture=${session.snapshot().pve?.boss?.posture}`,
    );

    // 最后投出必杀【5·天罗锁井】巨网罩住兽王 -> 瞬间打空剩余架势再次满破防！
    player.ultEnergy = 100;
    pressAndRelease(wellCaster, player, balls, 5, -1, 0, { x: boss.x, y: boss.y });
    stepFrames(7, 0.05, wellCaster, player, balls, session);
    assert(
      Boolean(boss.pveBossBroken) && session.snapshot().pve?.boss?.posture === 0,
      '【5·天罗锁井】巨网命中兽王应直接轰空架势触发满破防',
    );

    // 5. 降伏狂暴巨角兽王通关结算：评定 S 级并推进皇冠宝箱进度 +1，不改动 PvP 荣耀杯也不直接解锁井绳
    const cupsBefore = meta.getState().trophies;
    const crownsBefore = meta.getState().crownProgress;
    applyHpLoss(boss, boss.hp + 50);
    session.tick(0.05, []);
    const finalSnap = session.snapshot();
    assert(
      finalSnap.phase === 'result' &&
        finalSnap.winner === 'red' &&
        finalSnap.pve?.cleared === true &&
        finalSnap.pve?.grade === 'S',
      `零阵亡+完成紧急军令击败兽王饕鬃应评定 S 级，实际 grade=${finalSnap.pve?.grade}`,
    );

    const rec6 = meta.recordPveRun({
      matchId: finalSnap.matchId,
      chapterId: 'ch6_well',
      cleared: true,
      grade: finalSnap.pve!.grade,
      elapsedSec: finalSnap.elapsedSec,
      urgentCompleted: true,
    });
    assert(
      rec6.clears === 1 &&
        rec6.bestGrade === 'S' &&
        meta.isHeroUnlocked('well') &&
        meta.getState().crownProgress === crownsBefore + 1 &&
        meta.getState().trophies === cupsBefore,
      '通关第六章应记录最佳评级 S、皇冠宝箱 +1 并解锁骑士【井绳】',
    );
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
  }
}

function clampTest(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
