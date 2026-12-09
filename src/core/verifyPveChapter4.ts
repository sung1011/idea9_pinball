import { setLargeArenaEnabled } from './arenaBounds';
import { applyHpLoss } from './hpLoss';
import { resetMatchFieldFx } from './matchFieldReset';
import { isLargeMapMode, isPveMode } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { PVE_CH4_BASE_BLIGHT_POOLS } from './pveChapter4';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { createSkillCaster } from './skillCaster';
import { listChainTotems } from './tacticalMarkers';
import { EMPTY_COMBAT_TECHS } from './techIds';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyPveChapter4] ${msg}`);
  }
}

function pressAndRelease(
  caster: ReturnType<typeof createSkillCaster>,
  player: import('./ballBody').BallBody,
  balls: readonly import('./ballBody').BallBody[],
  slot: SkillSlot,
  aimX: number,
  aimY: number,
): void {
  const press: ActionSample = {
    aimX,
    aimY,
    hasAim: true,
    steerAim: false,
    skillPress: slot,
    confirmRelease: false,
    cancelAim: false,
  };
  const release: ActionSample = {
    aimX,
    aimY,
    hasAim: true,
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

export function verifyPveChapter4(): void {
  // 1. 第四章「圣链誓约（链生篇）」反同质化三幕配置与逐章解锁前置校验
  assert(isPveMode('pveCh4') && isLargeMapMode('pveCh4'), 'pveCh4 应识别为 84×46 大地图 PvE 模式');
  const ch4 = CAMPAIGN_CHAPTERS[3];
  assert(
    Boolean(ch4) &&
      ch4.id === 'ch4_chain' &&
      ch4.title === '圣链誓约' &&
      ch4.hero === 'chain' &&
      ch4.available === true &&
      ch4.acts.map((a) => `${a.goalTone}:${a.goal}`).join('|') ===
        'flag:【援勾】拽出暗蚀死域并用【愈链/信标】唤醒 3 名誓约圣骑|siege:【盾脉】寄生冥驹穿雾，【扰锋】沉默打断并讨伐 3 名禁咒主祭|boss:以【均血】天平审判或【扰锋/援勾】断契击败【莫德雷德】',
    '第四章应为「圣链誓约」且三幕主目标深度契合链生五技特质、与前三章零同质化',
  );

  setLargeArenaEnabled(true);
  resetMatchFieldFx();

  try {
    const meta = createMetaStore(memoryMetaStorage());
    assert(!meta.isHeroUnlocked('chain'), '初始号链生应未解锁（由荣耀大道 400 杯解锁）');
    assert(
      !meta.isChapterUnlocked('ch4_chain') && meta.chapterPrerequisite('ch4_chain')?.id === 'ch1_hook',
      '新档未通关前三章时，第四章首个缺失前置应为第一章',
    );
    meta.recordPveRun({
      matchId: 'pve-ch1-for-ch4',
      chapterId: 'ch1_hook',
      cleared: true,
      grade: 'S',
      elapsedSec: 90,
      urgentCompleted: true,
    });
    meta.recordPveRun({
      matchId: 'pve-ch2-for-ch4',
      chapterId: 'ch2_ring',
      cleared: true,
      grade: 'S',
      elapsedSec: 110,
      urgentCompleted: true,
    });
    assert(
      !meta.isChapterUnlocked('ch4_chain') && meta.chapterPrerequisite('ch4_chain')?.id === 'ch3_nail',
      '仅通关第一、二章后，第四章应受第三章前置约束锁定',
    );
    meta.recordPveRun({
      matchId: 'pve-ch3-for-ch4',
      chapterId: 'ch3_nail',
      cleared: true,
      grade: 'S',
      elapsedSec: 118,
      urgentCompleted: true,
    });
    assert(meta.isChapterUnlocked('ch4_chain'), '通关前三章后第四章应解锁可出征');

    // 2. 第一幕：圣链救赎 · 【3·援勾】将残血友军拽离暗蚀死域 + 【1·愈链 / 圣链信标】沐光唤醒 + 满血友军【3·援勾】隔场飞掠
    const balls = createRosterForMode('pveCh4');
    const session = createMatchSession(balls, { mode: 'pveCh4', countdownSec: 0 });
    const player = balls[0];
    const chainCaster = createSkillCaster('chain', {
      techs: () => ({ ...EMPTY_COMBAT_TECHS, chainShield: true }),
    });

    assert(
      player.hero === 'chain' && player.maxHp === 360 && session.pveGateBarrierX() === null,
      '第四章应强制指定满强化链生（360 生命），且全图 84×46 沉沦圣堂无门锁开放',
    );

    const snap1 = session.snapshot();
    assert(
      snap1.pve?.chapterId === 'ch4_chain' &&
        snap1.pve.act === 'act1_redemption' &&
        snap1.pve.objectiveTarget === 3 &&
        snap1.pve.blightPools?.length === 3,
      '第四章第一幕应包含 3 座暗蚀凋零死域并救援唤醒 3 名誓约圣骑',
    );

    const knights = balls.filter((b) => b.inPlay && b.pveRole === 'oathKnight');
    assert(
      knights.length === 3 && knights.every((k) => k.team === 'red' && k.hp < k.maxHp * 0.4),
      '第一幕 3 名誓约圣骑应为 <40% 残血红队友军，供【3·援勾】直接触发残血拉拽救援',
    );

    for (let kIdx = 0; kIdx < 3; kIdx += 1) {
      const pool = PVE_CH4_BASE_BLIGHT_POOLS[kIdx];
      const knight = knights[kIdx];
      // 站在死域朝向中庭方向 4.6 格处，对准池心残血圣骑施放【3·援勾】拽出死域
      const outDx = 34.0 - pool.x;
      const outDy = 23.0 - pool.y;
      const outLen = Math.hypot(outDx, outDy) || 1;
      const ux = outDx / outLen;
      const uy = outDy / outLen;

      player.x = pool.x + ux * 4.8;
      player.y = pool.y + uy * 4.8;
      player.vx = 0;
      player.vy = 0;
      player.facingX = -ux;
      player.facingY = -uy;
      chainCaster.tick(player, 15.0, balls);

      pressAndRelease(chainCaster, player, balls, 3, -ux, -uy);
      stepFrames(3, 0.05, chainCaster, player, balls, session);

      const distAfterPull = Math.hypot(knight.x - pool.x, knight.y - pool.y);
      assert(
        distAfterPull > pool.radius,
        `对死域内残血圣骑施放【3·援勾】应将其拽出死域半径 (${pool.radius}) 外，实际距离=${distAfterPull.toFixed(2)}`,
      );

      chainCaster.tick(player, 15.0, balls);
      if (kIdx < 2) {
        // 前两名圣骑：对准友军施放【1·愈链】连接奶满唤醒
        const aimX = knight.x - player.x;
        const aimY = knight.y - player.y;
        const aimL = Math.hypot(aimX, aimY) || 1;
        player.vx = 0;
        player.vy = 0;
        pressAndRelease(chainCaster, player, balls, 1, aimX / aimL, aimY / aimL);
        stepFrames(28, 0.05, chainCaster, player, balls, session);
        assert(
          knight.hp >= knight.maxHp * 0.9 && session.snapshot().pve?.blightPools?.[kIdx]?.purified === true,
          `对拽出死域的圣骑施放【1·愈链】应将其奶醒参战并净化死域 (hp=${knight.hp}/${knight.maxHp})`,
        );

        if (kIdx === 0) {
          // 验证已唤醒的满血友方圣骑可作为链生【3·援勾】隔场飞掠信标（allyFly）
          chainCaster.tick(player, 15.0, balls);
          player.x = knight.x - 5.8;
          player.y = knight.y;
          player.vx = 0;
          player.vy = 0;
          pressAndRelease(chainCaster, player, balls, 3, 1, 0);
          const sHits = chainCaster.tick(player, 0.05, balls);
          assert(
            chainCaster.isDisplacing() && Math.hypot(player.vx, player.vy) >= 8.5,
            '对已苏醒的满血友方圣骑施放【3·援勾】应触发隔场高速飞掠（allyFly）',
          );
          const pStep = stepPhysics(balls, 0.05);
          const aHits = chainCaster.afterPhysics(player, 0.05, balls, false);
          session.tick(0.05, [...sHits, ...pStep.hits, ...aHits]);
          stepFrames(16, 0.05, chainCaster, player, balls, session);
        }
      } else {
        // 第三名圣骑：向其身侧空地施放【1·愈链】立下「圣链信标」范围沐光唤醒！
        // 让玩家站在圣骑南侧 3.6 格并朝正东偏南无单位空地立信标，使信标恰好笼罩圣骑
        player.x = knight.x - 3.6;
        player.y = knight.y + 0.2;
        player.vx = 0;
        player.vy = 0;
        // 清理周围杂兵防止扇形误吸敌卒，专注验证空地「圣链信标」复苏机制
        for (const m of balls) {
          if (m.inPlay && m.pveRole === 'minion') {
            m.x = 10.0;
            m.y = 6.0;
          }
        }
        // 朝正北偏东（扇形外避开圣骑本体，使信标落在距离圣骑 < 2.4 格处）
        pressAndRelease(chainCaster, player, balls, 1, 0.86, -0.5);
        stepFrames(8, 0.05, chainCaster, player, balls, session);
        assert(listChainTotems().length === 1, '空地施放【1·愈链】应锚定圣链信标');
        stepFrames(32, 0.05, chainCaster, player, balls, session);
      }
    }

    const snap2 = session.snapshot();
    assert(
      snap2.pve?.act === 'act2_silence' && snap2.pve.miasmaRings?.length === 3,
      `唤醒全部 3 名誓约圣骑后应进入第二幕盾脉驭魔与扰锋断咏，实际 act=${snap2.pve?.act}`,
    );

    // 3. 第二幕：噬魂暗雾滞速 vs 【2·盾脉】寄生暗影冥驹穿雾搭车 & 二段破脉爆裂 + 【4·扰锋】沉默断咏反噬 ×2.4 + 圣光净泉紧急军令
    session.tick(0.05, []);
    const cantorsInit = balls.filter((b) => b.inPlay && b.pveRole === 'cantor');
    const steedsInit = balls.filter((b) => b.inPlay && b.pveRole === 'shadowSteed');
    assert(
      cantorsInit.length === 3 &&
        steedsInit.length === 3 &&
        Boolean(cantorsInit[0].pveShieldIntact) &&
        Math.abs(cantorsInit[0].shieldMul - 0.2) < 0.05,
      '第二幕应生成 3 名披 80% 减伤法衣的禁咒主祭与 3 匹巡弋暗影冥驹',
    );

    // 验证未开【2·盾脉】硬闯主祭外围噬魂暗雾环会被滞速
    player.x = cantorsInit[0].x - 4.0;
    player.y = cantorsInit[0].y;
    player.vx = 6.0;
    player.vy = 0;
    player.shieldRemain = 0;
    player.leechRemain = 0;
    player.invincibleRemain = 0;
    session.tick(0.05, []);
    assert(player.vx < 5.0, `未开盾脉踏入噬魂暗雾环应受滞速压制，实际 vx=${player.vx.toFixed(2)}`);

    // 验证【2·盾脉】寄生暗影冥驹：无视暗雾滞速并驱使冥驹高速（11.2）直扑未破防主祭，且支持二段破脉爆裂脱身
    const steed0 = steedsInit[0];
    steed0.x = 30.0;
    steed0.y = 23.0;
    steed0.vx = 0;
    steed0.vy = 0;
    player.x = 28.2;
    player.y = 23.0;
    player.vx = 0;
    player.vy = 0;
    chainCaster.tick(player, 15.0, balls);
    pressAndRelease(chainCaster, player, balls, 2, 1, 0);
    stepFrames(3, 0.05, chainCaster, player, balls, session);
    assert(
      player.leechRemain > 0 &&
        player.leechTargetId === steed0.id &&
        Math.hypot(steed0.vx, steed0.vy) >= 10.2,
      `【2·盾脉】寄生暗影冥驹应触发驭魔急奔直扑祭坛 (leech=${player.leechRemain.toFixed(2)}, steedSpd=${Math.hypot(steed0.vx, steed0.vy).toFixed(2)})`,
    );
    // 骑乘满 0.3s 后再按 2 键触发二段破脉爆裂脱离
    stepFrames(4, 0.05, chainCaster, player, balls, session);
    casterPressOnly(chainCaster, player, balls, 2, 1, 0);
    stepFrames(1, 0.05, chainCaster, player, balls, session);
    assert(player.leechRemain === 0, '盾脉寄生期间再次按 2 键应触发二段破脉爆裂脱离');

    // 依次对 3 名暗影禁咒主祭施放【4·扰锋】范围沉默：触发禁咒反噬破衣（×2.4 易伤），并在首名主祭伏诛后净化 2 座受蚀圣泉
    let sawCorruptFonts = false;
    for (let cIdx = 0; cIdx < 3; cIdx += 1) {
      const cantor = balls.find((b) => b.inPlay && b.pveRole === 'cantor')!;
      assert(Boolean(cantor), '应存在待讨伐的暗影禁咒主祭');
      player.x = cantor.x - 2.4;
      player.y = cantor.y;
      player.vx = 0;
      player.vy = 0;
      chainCaster.tick(player, 15.0, balls);

      pressAndRelease(chainCaster, player, balls, 4, 1, 0);
      stepFrames(8, 0.05, chainCaster, player, balls, session);
      assert(
        cantor.silenceRemain > 0 &&
          !cantor.pveShieldIntact &&
          Math.abs(cantor.shieldMul - 2.4) < 0.05 &&
          cantor.hp < cantor.maxHp - 80,
        `【4·扰锋】沉默命中吟唱主祭应打断禁咒、造成反噬并赋予 ×2.4 易伤 (intact=${cantor.pveShieldIntact}, mul=${cantor.shieldMul}, hp=${cantor.hp})`,
      );

      applyHpLoss(cantor, cantor.hp + 30);
      session.tick(0.05, []);

      const fonts = balls.filter((b) => b.inPlay && b.pveRole === 'corruptFont');
      if (fonts.length === 2) {
        sawCorruptFonts = true;
        // 圣泉 1：用【4·扰锋】圣纹沉默直接秒净
        player.x = fonts[0].x - 2.0;
        player.y = fonts[0].y;
        player.vx = 0;
        player.vy = 0;
        chainCaster.tick(player, 15.0, balls);
        pressAndRelease(chainCaster, player, balls, 4, 1, 0);
        stepFrames(7, 0.05, chainCaster, player, balls, session);

        // 圣泉 2：用【1·愈链】灼烧圣链直接秒净
        player.x = fonts[1].x - 2.6;
        player.y = fonts[1].y;
        player.vx = 0;
        player.vy = 0;
        chainCaster.tick(player, 15.0, balls);
        pressAndRelease(chainCaster, player, balls, 1, 1, 0);
        stepFrames(10, 0.05, chainCaster, player, balls, session);

        assert(
          session.snapshot().pve?.urgent?.completed === true && player.ultEnergy >= 100,
          '以【扰锋/愈链】净化中庭 2 座受蚀圣泉应完成紧急军令并充满【5·均血】必杀能量',
        );
      }
    }
    assert(sawCorruptFonts, '讨伐首名暗影禁咒主祭后应触发双座受蚀圣泉紧急军令');

    const snap3 = session.snapshot();
    assert(
      snap3.pve?.act === 'act3_scales' &&
        Boolean(snap3.pve.boss) &&
        snap3.pve.links.some((c) => c.kind === 'bloodPact'),
      `讨伐全部 3 名禁咒主祭后应进入第三幕血契天平决战并生成噬魂血契锁链，实际 act=${snap3.pve?.act}`,
    );

    // 4. 第三幕：【堕落圣裁官·莫德雷德】+ 受缚赎罪骑（14% 残血）· 【3·援勾】拽救断契 (-50 架势) + 【5·均血】天平神圣审判一击满破防 ×2.25
    const boss = balls.find((b) => b.inPlay && b.pveRole === 'boss')!;
    const martyrs = balls.filter((b) => b.inPlay && b.pveRole === 'martyr');
    assert(
      Boolean(boss) && boss.maxHp === 760 && martyrs.length === 2,
      `完成圣泉净化紧急军令后，莫德雷德最大生命应削减至 760 且场上缚有 2 名残血赎罪骑，实际 maxHp=${boss?.maxHp}, martyrs=${martyrs.length}`,
    );

    // 先验证对第一名残血赎罪骑施放【3·援勾】将其拽离首领 (>6 格) 扯断血契 -> 莫德雷德架势立削 50！
    const martyr0 = martyrs[0];
    player.x = martyr0.x - 4.6;
    player.y = martyr0.y;
    player.vx = 0;
    player.vy = 0;
    chainCaster.tick(player, 15.0, balls);
    pressAndRelease(chainCaster, player, balls, 3, 1, 0);
    stepFrames(3, 0.05, chainCaster, player, balls, session);
    assert(
      session.snapshot().pve?.boss?.posture === 50 && martyr0.hp >= martyr0.maxHp * 0.9,
      `【3·援勾】拽离残血赎罪骑应扯断血契唤醒友军并削减莫德雷德 50 架势，实际 posture=${session.snapshot().pve?.boss?.posture}`,
    );

    // 再验证王牌特质：站入第二名 14% 残血赎罪骑与高血莫德雷德之间施放【5·均血】 -> 百分比天平逆转 + 直接轰空全部架势破防 ×2.25！
    const martyr1 = martyrs[1];
    const bossHpBeforeUlt = boss.hp;
    player.ultEnergy = 100;
    player.x = (boss.x + martyr1.x) * 0.5;
    player.y = (boss.y + martyr1.y) * 0.5;
    player.vx = 0;
    player.vy = 0;
    pressAndRelease(chainCaster, player, balls, 5, 1, 0);
    stepFrames(3, 0.05, chainCaster, player, balls, session);

    assert(
      Boolean(boss.pveBossBroken) &&
        Math.abs(boss.shieldMul - 2.25) < 0.05 &&
        session.snapshot().pve?.boss?.posture === 0 &&
        boss.hp <= bossHpBeforeUlt - 130 &&
        martyr1.hp >= martyr1.maxHp * 0.9,
      `站入残血赎罪骑与莫德雷德间开启【5·均血】应触发天平审判破防 ×2.25 并唤醒赎罪骑 (broken=${boss.pveBossBroken}, mul=${boss.shieldMul}, hpDrop=${bossHpBeforeUlt - boss.hp})`,
    );

    // 5. 讨伐堕落圣裁官通关结算：评定 S 级并推进皇冠宝箱进度 +1，不改动 PvP 荣耀杯也不直接解锁链生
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
      `零阵亡+完成紧急军令击败莫德雷德应评定 S 级，实际 grade=${finalSnap.pve?.grade}`,
    );

    const rec4 = meta.recordPveRun({
      matchId: finalSnap.matchId,
      chapterId: 'ch4_chain',
      cleared: true,
      grade: finalSnap.pve!.grade,
      elapsedSec: finalSnap.elapsedSec,
      urgentCompleted: true,
    });
    assert(
      rec4.clears === 1 &&
        rec4.bestGrade === 'S' &&
        meta.isHeroUnlocked('chain') &&
        meta.getState().crownProgress === crownsBefore + 1 &&
        meta.getState().trophies === cupsBefore,
      '通关第四章应记录最佳评级 S、皇冠宝箱 +1 并解锁骑士【链生】',
    );
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
  }
}

function casterPressOnly(
  caster: ReturnType<typeof createSkillCaster>,
  player: import('./ballBody').BallBody,
  balls: readonly import('./ballBody').BallBody[],
  slot: SkillSlot,
  aimX: number,
  aimY: number,
): void {
  caster.handleInput(
    player,
    {
      aimX,
      aimY,
      hasAim: true,
      steerAim: false,
      skillPress: slot,
      confirmRelease: false,
      cancelAim: false,
    },
    balls,
  );
}
