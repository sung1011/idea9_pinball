import { setLargeArenaEnabled } from './arenaBounds';
import { applyArmor } from './ballBody';
import { applyHpLoss } from './hpLoss';
import { resetMatchFieldFx } from './matchFieldReset';
import { isLargeMapMode, isPveMode } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { PVE_CH3_BASTION, PVE_CH3_BASE_KILNS } from './pveChapter3';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS } from './techIds';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyPveChapter3] ${msg}`);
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

export function verifyPveChapter3(): void {
  // 1. 第三章「玄甲孤城（钉壳篇）」反同质化三幕配置与逐章解锁前置校验
  assert(isPveMode('pveCh3') && isLargeMapMode('pveCh3'), 'pveCh3 应识别为 84×46 大地图 PvE 模式');
  const ch3 = CAMPAIGN_CHAPTERS[2];
  assert(
    Boolean(ch3) &&
      ch3.id === 'ch3_nail' &&
      ch3.title === '玄甲孤城' &&
      ch3.hero === 'nail' &&
      ch3.available === true &&
      ch3.acts.map((a) => `${a.goalTone}:${a.goal}`).join('|') ===
        'flag:护卫孤城铁砧，【刺盾/钉锚】反震击溃 6 骑破城狼骑|siege:在赤焰火壕内【钉锚】锁住并轰碎 3 辆重型攻城槌|boss:【刺盾】弹反碾冲或【钉锚+顶冲】破甲击败【破城巨像·玄罡】',
    '第三章应为「玄甲孤城」且三幕主目标贴合钉壳特质、与第一/二章零同质化',
  );

  setLargeArenaEnabled(true);
  resetMatchFieldFx();

  try {
    const meta = createMetaStore(memoryMetaStorage());
    assert(!meta.isHeroUnlocked('nail'), '初始号钉壳应未解锁（由荣耀大道 260 杯解锁）');
    assert(
      !meta.isChapterUnlocked('ch3_nail') && meta.chapterPrerequisite('ch3_nail')?.id === 'ch1_hook',
      '新档未通关前两章时，第三章首个前置章节应为第一章',
    );
    meta.recordPveRun({
      matchId: 'pve-ch1-for-ch3',
      chapterId: 'ch1_hook',
      cleared: true,
      grade: 'S',
      elapsedSec: 95,
      urgentCompleted: true,
    });
    assert(
      !meta.isChapterUnlocked('ch3_nail') && meta.chapterPrerequisite('ch3_nail')?.id === 'ch2_ring',
      '仅通关第一章后，第三章应受第二章前置约束锁定',
    );
    meta.recordPveRun({
      matchId: 'pve-ch2-for-ch3',
      chapterId: 'ch2_ring',
      cleared: true,
      grade: 'S',
      elapsedSec: 112,
      urgentCompleted: true,
    });
    assert(meta.isChapterUnlocked('ch3_nail'), '通关第一、二章后第三章应解锁可出征');

    // 2. 第一幕：孤城铁砧迎锋 · 【1·甲垒】护城共鸣 + 【4·钉锚】绊马破甲 + 【2·刺盾】正面弹反秒崩与冷却返还
    const balls = createRosterForMode('pveCh3');
    const session = createMatchSession(balls, { mode: 'pveCh3', countdownSec: 0 });
    const player = balls[0];
    const nailCaster = createSkillCaster('nail', {
      techs: () => ({ ...EMPTY_COMBAT_TECHS, nailArmor: true }),
    });

    assert(
      player.hero === 'nail' && player.maxHp === 380 && session.pveGateBarrierX() === null,
      '第三章应强制指定满强化钉壳（380 生命），且全图 84×46 无门锁开放',
    );

    const snap1 = session.snapshot();
    assert(
      snap1.pve?.chapterId === 'ch3_nail' &&
        snap1.pve.act === 'act1_anvil' &&
        snap1.pve.objectiveTarget === 6 &&
        Boolean(snap1.pve.bastion),
      '第三章第一幕应守护中央孤城铁砧并迎击 6 骑破城狼骑',
    );

    // 验证靠近铁砧开启【1·甲垒】触发护城共鸣
    player.x = PVE_CH3_BASTION.x - 1.5;
    player.y = PVE_CH3_BASTION.y;
    applyArmor(player, 0.4, 3.5);
    session.tick(0.05, []);
    assert(session.snapshot().pve?.bastion?.fortified === true, '铁砧旁开启【甲垒】应激活护城共鸣');

    // 验证对破城狼骑施放【4·钉锚】可立即绊马破除正面冲锋重甲（易伤 ×2.0）
    const wolf0 = balls.find((b) => b.inPlay && b.pveRole === 'wolfChariot')!;
    assert(Boolean(wolf0) && Boolean(wolf0.pveShieldIntact), '第一幕应刷出带冲锋重甲的破城狼骑');
    player.x = wolf0.x - 2.6;
    player.y = wolf0.y;
    player.facingX = 1;
    player.facingY = 0;
    pressAndRelease(nailCaster, player, balls, 4, 1, 0);
    for (let f = 0; f < 10; f += 1) {
      const sHits = nailCaster.tick(player, 0.05, balls);
      const pStep = stepPhysics(balls, 0.05);
      const aHits = nailCaster.afterPhysics(player, 0.05, balls, false);
      session.tick(0.05, [...sHits, ...pStep.hits, ...aHits]);
    }
    assert(
      !wolf0.pveShieldIntact && Math.abs(wolf0.shieldMul - 2.0) < 0.05,
      `【4·钉锚】命中破城狼骑应绊马破甲并赋 ×2.0 易伤 (intact=${wolf0.pveShieldIntact}, mul=${wolf0.shieldMul})`,
    );
    applyHpLoss(wolf0, wolf0.hp + 30);
    session.tick(0.05, []);

    // 验证【2·刺盾】迎面弹反狂飙狼骑：一击秒崩并自动返还刺盾冷却（≤1.05s）推进完第一幕全部 6 骑
    let verifiedRefund = false;
    for (let guard = 0; guard < 180 && session.snapshot().pve?.act === 'act1_anvil'; guard += 1) {
      const wolf = balls.find((b) => b.inPlay && b.pveRole === 'wolfChariot');
      if (!wolf) {
        session.tick(0.05, []);
        continue;
      }
      // 推进时间令狼骑进入高速冲锋态，然后站在其冲锋航线上开启【2·刺盾】弹反
      const spd = Math.hypot(wolf.vx, wolf.vy);
      if (spd >= 9.0) {
        const dirX = wolf.vx / spd;
        const dirY = wolf.vy / spd;
        player.x = wolf.x + dirX * 1.45;
        player.y = wolf.y + dirY * 1.45;
        player.vx = 0;
        player.vy = 0;
        player.hp = player.maxHp;
        if (!player.reflectArmed && nailCaster.getCds()[1] <= 0) {
          pressAndRelease(nailCaster, player, balls, 2, -dirX, -dirY);
        }
      }
      const sHits = nailCaster.tick(player, 0.08, balls);
      const pStep = stepPhysics(balls, 0.08);
      const aHits = nailCaster.afterPhysics(player, 0.08, balls, false);
      session.tick(0.08, [...sHits, ...pStep.hits, ...aHits]);
      nailCaster.tick(player, 0.01, balls);
      if (!wolf.inPlay && nailCaster.getCds()[1] <= 1.05) {
        verifiedRefund = true;
      }
    }

    const snap2 = session.snapshot();
    assert(
      verifiedRefund && snap2.pve?.act === 'act2_kilns' && snap2.pve.magmaKilns?.length === 3,
      `刺盾弹反击溃 6 骑破城狼骑（含冷却返还）后应进入第二幕熔壕断槌，实际 act=${snap2.pve?.act}, refund=${verifiedRefund}`,
    );

    // 3. 第二幕：【1·甲垒】熔火淬甲 + 火壕外寒铁减伤 + 火壕内【4·钉锚】烧脆 ×2.4 + 【3·顶冲】破锚巨爆 + 拔除鼓风炉
    const kiln0 = PVE_CH3_BASE_KILNS[0];
    player.x = kiln0.x;
    player.y = kiln0.y;
    player.hp = 300;
    player.ultEnergy = 20;
    const ultBeforeForge = player.ultEnergy;
    applyArmor(player, 0.4, 3.5);
    session.tick(0.2, []);
    assert(
      player.hp > 300 && player.ultEnergy > ultBeforeForge && player.potionSpeedRemain > 0,
      '开启【1·甲垒】踏入赤焰火壕应免疫灼伤并触发「熔火淬甲」回血、提速与蓄能',
    );

    const rams = balls.filter((b) => b.inPlay && b.pveRole === 'siegeRam');
    assert(rams.length === 3, `第二幕应刷出 3 辆重型攻城槌，实际 ${rams.length}`);
    assert(
      Math.abs(rams[0].shieldMul - 0.25) < 0.05,
      `火壕外攻城槌应享有 75% 寒铁重甲减伤 (shieldMul=0.25)，实际 ${rams[0].shieldMul}`,
    );

    // 依次将 3 辆攻城槌置于各自赤焰火壕内，施放【4·钉锚】烧脆再接【3·顶冲】破锚巨爆（并在首辆爆破后拔除 2 座淬火鼓风炉）
    let sawBellowsUrgent = false;
    for (let rIdx = 0; rIdx < 3; rIdx += 1) {
      const ram = balls.find((b) => b.inPlay && b.pveRole === 'siegeRam')!;
      assert(Boolean(ram), '应存在待摧毁的重型攻城槌');
      // 匹配距离最近的赤焰火壕
      const nearKiln = PVE_CH3_BASE_KILNS.reduce((best, cur) =>
        Math.hypot(cur.x - ram.x, cur.y - ram.y) < Math.hypot(best.x - ram.x, best.y - ram.y) ? cur : best,
      );
      ram.x = nearKiln.x;
      ram.y = nearKiln.y;
      ram.vx = 0;
      ram.vy = 0;

      player.x = nearKiln.x - 2.5;
      player.y = nearKiln.y;
      player.vx = 0;
      player.vy = 0;
      player.facingX = 1;
      player.facingY = 0;
      player.stunRemain = 0;
      player.silenceRemain = 0;
      nailCaster.tick(player, 15.0, balls);

      // 先放【4·钉锚】锁死于赤焰火壕内触发熔火脆化 ×2.4
      pressAndRelease(nailCaster, player, balls, 4, 1, 0);
      for (let f = 0; f < 10; f += 1) {
        const sHits = nailCaster.tick(player, 0.05, balls);
        const pStep = stepPhysics(balls, 0.05);
        const aHits = nailCaster.afterPhysics(player, 0.05, balls, false);
        session.tick(0.05, [...sHits, ...pStep.hits, ...aHits]);
      }
      assert(
        !ram.pveShieldIntact && Math.abs(ram.shieldMul - 2.4) < 0.05,
        `火壕内【钉锚】命中攻城槌应触发熔火脆化 ×2.4，实际 intact=${ram.pveShieldIntact}, mul=${ram.shieldMul}`,
      );

      // 紧接对准已钉锁烧脆的攻城槌发动【3·顶冲】 -> 触发破锚巨爆一举轰碎！
      const aimDx = ram.x - player.x;
      const aimDy = ram.y - player.y;
      const aimLen = Math.hypot(aimDx, aimDy) || 1;
      pressAndRelease(nailCaster, player, balls, 3, aimDx / aimLen, aimDy / aimLen);
      for (let f = 0; f < 10 && ram.inPlay && ram.pveRole === 'siegeRam'; f += 1) {
        const sHits = nailCaster.tick(player, 0.05, balls);
        const pStep = stepPhysics(balls, 0.05);
        const aHits = nailCaster.afterPhysics(player, 0.05, balls, pStep.wallHitIds.includes(player.id));
        session.tick(0.05, [...sHits, ...pStep.hits, ...aHits]);
      }
      assert(
        !(ram.inPlay && ram.pveRole === 'siegeRam') &&
          balls.filter((b) => b.inPlay && b.pveRole === 'siegeRam').length === 2 - rIdx,
        '对火壕内烧脆的攻城槌发动【3·顶冲】应触发破锚巨爆将其摧毁',
      );

      const bellows = balls.filter((b) => b.inPlay && b.pveRole === 'bellows');
      if (bellows.length === 2) {
        sawBellowsUrgent = true;
        for (const bl of bellows) {
          applyHpLoss(bl, bl.hp + 25);
        }
        session.tick(0.05, []);
        assert(
          session.snapshot().pve?.urgent?.completed === true &&
            session.snapshot().pve?.magmaKilns?.every((k) => k.superheated) === true &&
            player.ultEnergy >= 100,
          '轰碎 2 座淬火鼓风炉应完成紧急军令、令全火壕超温并充满必杀能量',
        );
      }
    }
    assert(sawBellowsUrgent, '轰碎首辆重型攻城槌后应触发南翼双座淬火鼓风炉紧急军令');

    const snap3 = session.snapshot();
    assert(
      snap3.pve?.act === 'act3_colossus' && Boolean(snap3.pve.boss),
      `轰碎全部 3 辆重型攻城槌后应进入第三幕破城巨像决战，实际 ${snap3.pve?.act}`,
    );

    // 4. 第三幕：【破城玄铁巨像·玄罡】狂暴碾冲 + 【1·甲垒】&【2·刺盾】双绝正面弹反一击打空 100 架势破防 ×2.25
    const boss = balls.find((b) => b.inPlay && b.pveRole === 'boss')!;
    assert(
      Boolean(boss) && boss.maxHp === 780,
      `完成淬火鼓风炉紧急军令后，破城巨像最大生命应削减至 780，实际 ${boss?.maxHp}`,
    );

    // 站在巨像正前航线上披【1·甲垒】+ 开【2·刺盾】迎击其狂暴碾冲 -> 一击满破防！
    nailCaster.tick(player, 15.0, balls);
    player.x = boss.x - 4.2;
    player.y = boss.y;
    player.vx = 0;
    player.vy = 0;
    pressAndRelease(nailCaster, player, balls, 1, 1, 0);
    pressAndRelease(nailCaster, player, balls, 2, 1, 0);

    for (let step = 0; step < 45 && !boss.pveBossBroken; step += 1) {
      player.hp = player.maxHp;
      const sHits = nailCaster.tick(player, 0.06, balls);
      const pStep = stepPhysics(balls, 0.06);
      const aHits = nailCaster.afterPhysics(player, 0.06, balls, false);
      session.tick(0.06, [...sHits, ...pStep.hits, ...aHits]);
    }
    assert(
      Boolean(boss.pveBossBroken) &&
        Math.abs(boss.shieldMul - 2.25) < 0.05 &&
        session.snapshot().pve?.boss?.posture === 0,
      `披【甲垒】同步开【刺盾】正面硬撼巨像碾冲应一击打空 100 架势触发破防 ×2.25 (broken=${boss.pveBossBroken}, mul=${boss.shieldMul})`,
    );

    // 5. 轰穿破城巨像核心通关结算：评定 S 级并推进皇冠宝箱进度 +1，不改动 PvP 荣耀杯也不直接解锁英雄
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
      `零阵亡+完成紧急军令击败破城巨像应评定 S 级，实际 grade=${finalSnap.pve?.grade}`,
    );

    const rec3 = meta.recordPveRun({
      matchId: finalSnap.matchId,
      chapterId: 'ch3_nail',
      cleared: true,
      grade: finalSnap.pve!.grade,
      elapsedSec: finalSnap.elapsedSec,
      urgentCompleted: true,
    });
    assert(
      rec3.clears === 1 &&
        rec3.bestGrade === 'S' &&
        meta.isHeroUnlocked('nail') &&
        meta.getState().crownProgress === crownsBefore + 1 &&
        meta.getState().trophies === cupsBefore,
      '通关第三章应记录最佳评级 S、皇冠宝箱 +1 并解锁骑士【钉壳】',
    );
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
  }
}
