import { setLargeArenaEnabled } from './arenaBounds';
import { applyHpLoss } from './hpLoss';
import { resetMatchFieldFx } from './matchFieldReset';
import { isLargeMapMode, isPveMode } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { createSkillCaster } from './skillCaster';
import { clearTrapZone, setTrapZone } from './trapZones';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyPveChapter2] ${msg}`);
  }
}

export function verifyPveChapter2(): void {
  // 1. 第二章配置与分色主目标校验
  assert(isPveMode('pveCh2') && isLargeMapMode('pveCh2'), 'pveCh2 应识别为大地图 PvE 模式');
  const ch2 = CAMPAIGN_CHAPTERS[1];
  assert(
    Boolean(ch2) &&
      ch2.id === 'ch2_ring' &&
      ch2.hero === 'ring' &&
      ch2.available === true &&
      ch2.acts.map((a) => `${a.goalTone}:${a.goal}`).join('|') ===
        'flag:点亮 4 座司南导流柱|siege:推击星陨磁球轰塌远端弩台|boss:击败主帅【司南星兽】',
    '第二章应开放出征、绑定磁环，且三幕主目标与分色标签清晰准确',
  );

  setLargeArenaEnabled(true);
  resetMatchFieldFx();

  try {
    const meta = createMetaStore(memoryMetaStorage());
    assert(!meta.isHeroUnlocked('ring'), '新档磁环默认应未解锁');
    assert(
      meta.isChapterUnlocked('ch1_hook') &&
        !meta.isChapterUnlocked('ch2_ring') &&
        meta.chapterPrerequisite('ch2_ring')?.id === 'ch1_hook',
      '新档未通关第一章前，第二章不得直接挑战',
    );
    meta.recordPveRun({
      matchId: 'pve-ch1-prereq',
      chapterId: 'ch1_hook',
      cleared: true,
      grade: 'A',
      elapsedSec: 105,
      urgentCompleted: false,
    });
    assert(meta.isChapterUnlocked('ch2_ring'), '完成第一章挑战后第二章应解锁可出征');

    // 2. 第一幕：磁轨巡天（点亮 4 座司南导流柱 + 辉环磁浮碾压 + 斩谐振师过载充能）
    const balls = createRosterForMode('pveCh2');
    const session = createMatchSession(balls, { mode: 'pveCh2', countdownSec: 0 });
    const player = balls[0];
    assert(
      player.hero === 'ring' && player.maxHp === 360,
      '第二章玩家应强制指定为磁环（无视未解锁限制，360 生命）',
    );

    const snap1 = session.snapshot();
    assert(
      snap1.pve?.chapterId === 'ch2_ring' &&
        snap1.pve.act === 'act1_pylons' &&
        snap1.pve.objectiveTitle === '点亮 4 座司南导流柱' &&
        snap1.pve.objectiveTone === 'flag' &&
        snap1.pve.objectiveTarget === 4 &&
        snap1.pve.gateIntact === true,
      '第二章第一幕主目标应为琥珀金高亮「点亮 4 座司南导流柱」且星磁天幕闭合',
    );

    // 开启【辉环】低速靠近星铁傀儡亦不弹停战马
    const minion = balls.find((b) => b.inPlay && b.pveRole === 'minion')!;
    assert(Boolean(minion), '第一幕应生成星铁傀儡');
    player.x = 20.0;
    player.y = 23.0;
    player.vx = 2.1;
    player.vy = 0;
    player.fieldRemain = 4.5;
    player.spearCdRemain = 0;
    minion.x = 21.1;
    minion.y = 23.0;
    const trampleStep = stepPhysics(balls, 0.05, { pveGateX: session.pveGateBarrierX() });
    session.tick(0.05, trampleStep.hits);
    assert(
      player.vx > 1.5 && player.spearCdRemain === 0,
      `磁环开启【辉环】掠过星铁傀儡不应发生刚体反弹或进入枪尖冷却 (vx=${player.vx})`,
    );

    // 斩杀一名星磁谐振师 -> 同阵司南导流柱立即灌注 +58% 磁能
    const resonator = balls.find((b) => b.inPlay && b.pveRole === 'resonator')!;
    assert(Boolean(resonator), '第一幕东侧应有星磁谐振师镇守');
    applyHpLoss(resonator, resonator.hp + 30);
    session.tick(0.05, []);
    const surgedPylon = balls.find((b) => b.inPlay && b.pveRole === 'pylon' && (b.pveChargeRatio ?? 0) >= 0.55);
    assert(Boolean(surgedPylon), '击破星磁谐振师应向对应司南导流柱直接灌注 +58% 磁能');

    // 开启【辉环】依次贴掠点亮全部 4 座司南导流柱 -> 进入第二幕
    for (let guard = 0; guard < 80 && session.snapshot().pve?.act === 'act1_pylons'; guard += 1) {
      const nextPylon = balls.find((b) => b.inPlay && b.pveRole === 'pylon');
      if (!nextPylon) {
        break;
      }
      player.x = nextPylon.x - 1.2;
      player.y = nextPylon.y;
      player.vx = 0;
      player.vy = 0;
      player.fieldRemain = 5.0;
      player.hp = player.maxHp;
      session.tick(0.15, []);
    }

    const snap2 = session.snapshot();
    assert(
      snap2.pve?.act === 'act2_orbs' &&
        snap2.pve.objectiveTitle === '推击星陨磁球轰塌远端弩台' &&
        snap2.pve.objectiveTone === 'siege' &&
        snap2.pve.objectiveTarget === 2,
      `点亮 4 座司南柱后应进入第二幕斥波归巢，实际 ${snap2.pve?.act}`,
    );

    // 3. 第二幕：紧急军令【囚环】截停失控星梭 + 【斥波】超导弹射星陨磁球轰塌 2 座重弩台
    for (let k = 0; k < 37; k += 1) {
      player.hp = player.maxHp;
      session.tick(0.1, []);
    }
    const shuttle = balls.find((b) => b.inPlay && b.pveRole === 'shuttle')!;
    assert(
      Boolean(shuttle) && session.snapshot().pve?.urgent?.active === true,
      '第二幕 3.5s 后应触发紧急军令并刷出失控星梭',
    );

    // 落下【囚环】困住失控星梭 -> 引擎短路重创 + 眩晕定身
    setTrapZone({
      ownerId: player.id,
      ownerTeam: 'red',
      x: shuttle.x,
      y: shuttle.y,
      radius: 2.8,
      remain: 4.0,
    });
    session.tick(0.05, []);
    assert(
      shuttle.hp < shuttle.maxHp && shuttle.stunRemain >= 2.0,
      `【囚环】困住失控星梭应立即触发引擎短路重创与定身 (hp=${shuttle.hp}/${shuttle.maxHp}, stun=${shuttle.stunRemain})`,
    );
    applyHpLoss(shuttle, shuttle.hp + 30);
    session.tick(0.05, []);
    clearTrapZone(player.id);
    assert(session.snapshot().pve?.urgent?.completed === true, '摧毁失控星梭应完成第二章紧急军令');

    // 使用磁环 2 技能【斥波】轰射两颗星陨磁球摧毁两座星陨重弩台
    const ringCaster = createSkillCaster('ring');
    for (let lockIdx = 0; lockIdx < 2; lockIdx += 1) {
      const orb = balls.find((b) => b.inPlay && b.pveRole === 'orb')!;
      const openLock = session.snapshot().pve!.gateLocks.find((l) => !l.broken)!;
      assert(Boolean(orb && openLock), `第二幕应存在星陨磁球与未破重弩台 (lockIdx=${lockIdx})`);

      orb.x = openLock.x - 14.0;
      orb.y = openLock.y;
      orb.vx = 0;
      orb.vy = 0;
      player.x = orb.x - 2.1;
      player.y = orb.y;
      player.vx = 0;
      player.vy = 0;
      player.facingX = 1;
      player.facingY = 0;
      player.stunRemain = 0;
      player.silenceRemain = 0;

      // 冷却归零并施放 2 技能【斥波】
      ringCaster.tick(player, 12.0, balls);
      ringCaster.handleInput(
        player,
        {
          aimX: 1,
          aimY: 0,
          hasAim: true,
          steerAim: false,
          skillPress: 2,
          confirmRelease: false,
          cancelAim: false,
        },
        balls,
      );
      ringCaster.handleInput(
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

      for (let f = 0; f < 32; f += 1) {
        player.hp = player.maxHp;
        const sHits = ringCaster.tick(player, 0.05, balls);
        const pStep = stepPhysics(balls, 0.05, { pveGateX: session.pveGateBarrierX() });
        session.tick(0.05, [...sHits, ...pStep.hits]);
        if (
          session.snapshot().pve?.act === 'act3_beast' ||
          session.snapshot().pve?.gateLocks[openLock.index]?.broken
        ) {
          break;
        }
      }
    }

    const snap3 = session.snapshot();
    assert(
      snap3.pve?.act === 'act3_beast' &&
        snap3.pve.objectiveTitle === '击败主帅【司南星兽】' &&
        snap3.pve.objectiveTone === 'boss' &&
        snap3.pve.gateIntact === false &&
        session.pveGateBarrierX() === null &&
        Boolean(snap3.pve.boss),
      `两座星陨重弩台轰塌后应破除星磁天幕并进入第三幕司南星兽决战，实际 ${snap3.pve?.act}`,
    );

    // 4. 第三幕：主帅【司南星兽】合理血量（完成紧急军令 740）+ 【囚环】断极光冲 & 【斥波】一键反震星核破防
    const boss = balls.find((b) => b.inPlay && b.pveRole === 'boss')!;
    assert(
      Boolean(boss) && boss.maxHp === 740,
      `完成紧急军令后司南星兽最大生命应削甲为 740，实际 ${boss?.maxHp}`,
    );

    // 招式 1（星轨极光冲蓄力）：落下一座【囚环】即可直接困兽短路破防！
    let sawPolarWindup = false;
    for (let step = 0; step < 30; step += 1) {
      session.tick(0.1, []);
      if (session.snapshot().pve?.telegraphs.some((t) => t.kind === 'corridor')) {
        sawPolarWindup = true;
        setTrapZone({
          ownerId: player.id,
          ownerTeam: 'red',
          x: boss.x,
          y: boss.y,
          radius: 2.8,
          remain: 4.0,
        });
        session.tick(0.05, []);
        clearTrapZone(player.id);
        break;
      }
    }
    assert(
      sawPolarWindup && Boolean(boss.pveBossBroken) && boss.shieldMul >= 2.2,
      `司南星兽极光冲蓄力时落下【囚环】应一键短路破防 (×2.25)，broken=${boss.pveBossBroken}`,
    );

    // 等待 6.2s 破防结束重聚星磁外壳，进入招式 2（周天星核阵）：仅施放一发【斥波】即可一键反震全部星核再度破防！
    for (let step = 0; step < 65; step += 1) {
      player.hp = player.maxHp;
      session.tick(0.1, []);
      if (!boss.pveBossBroken) {
        break;
      }
    }
    assert(!boss.pveBossBroken, '破防 6s 期满后司南星兽应重聚星磁外壳');

    let sawStarOrbit = false;
    for (let step = 0; step < 35; step += 1) {
      player.hp = player.maxHp;
      session.tick(0.1, []);
      const cores = balls.filter((b) => b.inPlay && b.pveRole === 'starCore');
      if (cores.length === 3) {
        sawStarOrbit = true;
        const c0 = cores[0];
        player.x = c0.x - 2.2;
        player.y = c0.y;
        player.facingX = 1;
        player.facingY = 0;
        player.stunRemain = 0;
        player.silenceRemain = 0;
        ringCaster.tick(player, 12.0, balls);
        ringCaster.handleInput(
          player,
          {
            aimX: 1,
            aimY: 0,
            hasAim: true,
            steerAim: false,
            skillPress: 2,
            confirmRelease: false,
            cancelAim: false,
          },
          balls,
        );
        ringCaster.handleInput(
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
          const sHits = ringCaster.tick(player, 0.05, balls);
          session.tick(0.05, sHits);
        }
        break;
      }
    }
    const remainingCores = balls.filter((b) => b.inPlay && b.pveRole === 'starCore').length;
    assert(
      sawStarOrbit && remainingCores === 0 && Boolean(boss.pveBossBroken) && boss.shieldMul >= 2.2,
      `一发【斥波】命中周天星核应一键反震全部星核并令司南星兽破防 (cores=${remainingCores}, broken=${boss.pveBossBroken})`,
    );

    // 5. 击破司南星兽通关结算：评定 S 级并推进皇冠宝箱，不通过 PvE 解锁【磁环】、不改动 PvP 荣耀杯
    const cupsBefore = meta.getState().trophies;
    const crownsBefore = meta.getState().crownProgress;
    applyHpLoss(boss, boss.hp + 100);
    session.tick(0.05, []);
    const finalSnap = session.snapshot();
    assert(
      finalSnap.phase === 'result' &&
        finalSnap.winner === 'red' &&
        finalSnap.pve?.cleared === true &&
        finalSnap.pve?.grade === 'S',
      `零阵亡+完成紧急军令击破司南星兽应评定 S 级，实际 grade=${finalSnap.pve?.grade}`,
    );

    const rec = meta.recordPveRun({
      matchId: finalSnap.matchId,
      chapterId: 'ch2_ring',
      cleared: true,
      grade: finalSnap.pve!.grade,
      elapsedSec: finalSnap.elapsedSec,
      urgentCompleted: true,
    });
    assert(
      rec.clears === 1 &&
        rec.bestGrade === 'S' &&
        !meta.isHeroUnlocked('ring') &&
        !meta.isHeroUnlocked('nail') &&
        meta.getState().crownProgress === crownsBefore + 1 &&
        meta.getState().trophies === cupsBefore,
      '通关第二章应记录最佳评级 S 与皇冠进度，且不通过 PvE 解锁【磁环】（磁环由荣耀大道解锁）',
    );
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
  }
}
