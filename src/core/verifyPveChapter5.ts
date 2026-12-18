import { setLargeArenaEnabled } from './arenaBounds';
import { applyHpLoss } from './hpLoss';
import { resetMatchFieldFx } from './matchFieldReset';
import { isLargeMapMode, isPveMode } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { createSkillCaster } from './skillCaster';
import { getArcBeacon } from './tacticalMarkers';
import { EMPTY_COMBAT_TECHS } from './techIds';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyPveChapter5] ${msg}`);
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

function pressOnly(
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

export function verifyPveChapter5(): void {
  // 1. 第五章「暗夜惊雷（闪弧篇）」反同质化三幕配置与逐章解锁前置校验
  assert(isPveMode('pveCh5') && isLargeMapMode('pveCh5'), 'pveCh5 应识别为 84×46 大地图 PvE 模式');
  const ch5 = CAMPAIGN_CHAPTERS[4];
  assert(
    Boolean(ch5) &&
      ch5.id === 'ch5_arc' &&
      ch5.title === '暗夜惊雷' &&
      ch5.hero === 'arc' &&
      ch5.available === true &&
      ch5.acts.map((a) => `${a.goalTone}:${a.goal}`).join('|') ===
        'flag:潜袭拔除 3 座雷烽台|siege:绕背摧毁 3 辆玄盾弩车|boss:破幻击败【影牙】',
    '第五章应为「暗夜惊雷」且三幕主目标深度契合闪弧潜袭背刺特质、与前四章零同质化',
  );

  setLargeArenaEnabled(true);
  resetMatchFieldFx();

  try {
    const meta = createMetaStore(memoryMetaStorage());
    assert(!meta.isHeroUnlocked('arc'), '初始号闪弧应未解锁（由荣耀大道 550 杯解锁）');
    assert(
      !meta.isChapterUnlocked('ch5_arc') && meta.chapterPrerequisite('ch5_arc')?.id === 'ch1_hook',
      '新档未通关前四章时，第五章首个缺失前置应为第一章',
    );
    for (const cid of ['ch1_hook', 'ch2_ring', 'ch3_nail'] as const) {
      meta.recordPveRun({
        matchId: `pve-${cid}-for-ch5`,
        chapterId: cid,
        cleared: true,
        grade: 'S',
        elapsedSec: 105,
        urgentCompleted: true,
      });
    }
    assert(
      !meta.isChapterUnlocked('ch5_arc') && meta.chapterPrerequisite('ch5_arc')?.id === 'ch4_chain',
      '仅通关前三章后，第五章应受第四章前置约束锁定',
    );
    meta.recordPveRun({
      matchId: 'pve-ch4_chain-for-ch5',
      chapterId: 'ch4_chain',
      cleared: true,
      grade: 'S',
      elapsedSec: 115,
      urgentCompleted: true,
    });
    assert(
      meta.isChapterUnlocked('ch5_arc') && !meta.isChapterUnlocked('ch6_well'),
      '通关前四章后第五章应解锁可出征，未开放的第六章仍锁定',
    );

    // 2. 第一幕：雷影潜袭 · 【4·虚影】穿透雷网扫射扇与巡天滚雷球 + 【3·空地雷影信标 + 1·侧闪】隔阵折跃拔哨
    const balls = createRosterForMode('pveCh5');
    const session = createMatchSession(balls, { mode: 'pveCh5', countdownSec: 0 });
    const player = balls[0];
    const arcCaster = createSkillCaster('arc', {
      techs: () => ({
        ...EMPTY_COMBAT_TECHS,
        arcStep: true,
        slots: { arcStep: 'a', arcMark: 'b', arcPhase: 'b' },
      }),
    });

    assert(
      player.hero === 'arc' && player.maxHp === 340 && session.pveGateBarrierX() === null,
      '第五章应强制指定满强化闪弧（340 生命），且全图 84×46 夜幕雷林无门锁开放',
    );

    const snap1 = session.snapshot();
    assert(
      snap1.pve?.chapterId === 'ch5_arc' &&
        snap1.pve.act === 'act1_infiltrate' &&
        snap1.pve.objectiveTarget === 3 &&
        snap1.pve.sweepCones?.length === 3,
      '第五章第一幕应包含 3 座暗哨雷烽台及其外围旋转雷网扫射扇',
    );

    const beacons = balls.filter((b) => b.inPlay && b.pveRole === 'watchBeacon');
    const rollers = balls.filter((b) => b.inPlay && b.pveRole === 'thunderRoller');
    assert(
      beacons.length === 3 && rollers.length === 3,
      '第一幕应生成 3 座暗哨雷烽台与 3 颗环绕巡天滚雷球',
    );

    // 验证【4·虚影】无伤潜越旋转雷网扫射扇并穿行巡天滚雷球获得提速蓄能
    const wb0 = beacons[0];
    const cone0 = snap1.pve!.sweepCones![0];
    player.x = wb0.x + cone0.dirX * 4.4;
    player.y = wb0.y + cone0.dirY * 4.4;
    player.vx = -cone0.dirX * 4.5;
    player.vy = -cone0.dirY * 4.5;
    player.invincibleRemain = 0;
    const ultBeforePhase = player.ultEnergy;
    pressAndRelease(arcCaster, player, balls, 4, -cone0.dirX, -cone0.dirY);
    stepFrames(2, 0.05, arcCaster, player, balls, session);
    assert(
      player.phaseRemain > 0 && player.ultEnergy > ultBeforePhase && !wb0.pveShieldIntact,
      '开启【4·虚影】穿越雷网扫射扇应零警报无伤潜越并获得必杀蓄能',
    );

    // 保持虚影态穿过巡天滚雷球 -> 触发虚影穿雷提速（>=7.5）
    const roller0 = balls.find((b) => b.inPlay && b.pveRole === 'thunderRoller')!;
    player.x = roller0.x;
    player.y = roller0.y;
    player.vx = 5.2;
    player.vy = 0;
    stepFrames(1, 0.05, arcCaster, player, balls, session);
    assert(
      Math.hypot(player.vx, player.vy) >= 7.4,
      `【4·虚影】穿透巡天滚雷球应获得穿雷提速，实际速度=${Math.hypot(player.vx, player.vy).toFixed(2)}`,
    );
    // 满 0.2s 后二段按 4 键出虚影并拔除第 1 座雷烽台（同步清除对应滚雷球）
    stepFrames(4, 0.05, arcCaster, player, balls, session);
    pressOnly(arcCaster, player, balls, 4, 1, 0);
    applyHpLoss(wb0, wb0.hp + 20);
    session.tick(0.05, []);
    assert(
      balls.filter((b) => b.inPlay && b.pveRole === 'thunderRoller').length === 2,
      '拔除暗哨雷烽台后其所属巡天滚雷球应同步消散',
    );

    // 验证【3·空地雷影信标】+【1·侧闪】远距折跃跨越雷网潜入第 2 座雷烽台内圈
    const wb1 = beacons[1];
    const wb1SpotX = wb1.x;
    const wb1SpotY = wb1.y;
    for (const m of balls) {
      if (m.inPlay && m.pveRole === 'minion') {
        m.x = 12.0;
        m.y = 8.0;
      }
    }
    arcCaster.tick(player, 16.0, balls);
    player.x = wb1SpotX - 7.6;
    player.y = wb1SpotY;
    player.vx = 0;
    player.vy = 0;
    pressAndRelease(arcCaster, player, balls, 3, 1, 0);
    stepFrames(6, 0.05, arcCaster, player, balls, session);
    const plantedBeacon = getArcBeacon(player.id);
    assert(
      plantedBeacon !== null && Math.hypot(plantedBeacon.x - wb1SpotX, plantedBeacon.y - wb1SpotY) < 2.85,
      '在雷网外施放【3·回印】应将雷影信标直接投进雷烽台内圈安全区',
    );

    pressAndRelease(arcCaster, player, balls, 1, 1, 0);
    stepFrames(5, 0.05, arcCaster, player, balls, session);
    assert(
      getArcBeacon(player.id) === null &&
        Math.hypot(player.x - wb1SpotX, player.y - wb1SpotY) < 2.85 &&
        !wb1.pveShieldIntact,
      '按下【1·侧闪】应消耗雷影信标零警报折跃至雷烽台身侧',
    );

    if (wb1.inPlay) {
      applyHpLoss(wb1, wb1.hp + 20);
    }
    applyHpLoss(beacons[2], beacons[2].hp + 20);
    session.tick(0.05, []);

    const snap2 = session.snapshot();
    assert(
      snap2.pve?.act === 'act2_backstab',
      `拔除全部 3 座暗哨雷烽台后应进入第二幕绕背破盾，实际 act=${snap2.pve?.act}`,
    );

    // 3. 第二幕：玄盾连弩车正面 88% 减盾 vs 【3·回印】+【1·侧闪】瞬闪车尾破盾爆印 + 【2·掠刃】重置枪尖连刺 + 截杀影刃传令骑
    session.tick(0.05, []);
    const ballistasInit = balls.filter((b) => b.inPlay && b.pveRole === 'shieldBallista');
    assert(
      ballistasInit.length === 3 &&
        Boolean(ballistasInit[0].pveShieldIntact) &&
        ballistasInit[0].shieldMul <= 0.15,
      `第二幕应刷出 3 辆正面 88% 巨盾减伤的玄盾连弩车 (mul=${ballistasInit[0]?.shieldMul})`,
    );

    let sawShadowCouriers = false;
    for (let bIdx = 0; bIdx < 3; bIdx += 1) {
      const sb = balls.find((b) => b.inPlay && b.pveRole === 'shieldBallista')!;
      assert(Boolean(sb), '应存在待摧毁的玄盾连弩车');

      // 站在玄盾连弩车正前方 3.4 格：先挂【3·回印】，再放【1·侧闪】瞬移至车尾弱点破甲并引爆回印，再接【2·掠刃】重置枪尖！
      for (const m of balls) {
        if (m.inPlay && m.pveRole === 'minion') {
          m.x = 12.0;
          m.y = 8.0;
        }
      }
      arcCaster.tick(player, 16.0, balls);
      player.x = sb.x + sb.facingX * 3.4;
      player.y = sb.y + sb.facingY * 3.4;
      player.vx = 0;
      player.vy = 0;
      const aimToSbX = -sb.facingX;
      const aimToSbY = -sb.facingY;

      pressAndRelease(arcCaster, player, balls, 3, aimToSbX, aimToSbY);
      stepFrames(6, 0.05, arcCaster, player, balls, session);
      assert(sb.echoMarkRemain > 0, '【3·回印】应成功标记玄盾连弩车');

      pressAndRelease(arcCaster, player, balls, 1, aimToSbX, aimToSbY);
      stepFrames(5, 0.05, arcCaster, player, balls, session);

      const rearDot = (player.x - sb.x) * sb.facingX + (player.y - sb.y) * sb.facingY;
      assert(
        rearDot < -0.2 && (!sb.inPlay || (!sb.pveShieldIntact && Math.abs(sb.shieldMul - 2.3) < 0.05)),
        `【1·侧闪】应瞬移至连弩车车尾并震瘫正面巨盾赋予 ×2.3 弱点易伤 (rearDot=${rearDot.toFixed(2)}, intact=${sb.pveShieldIntact}, mul=${sb.shieldMul})`,
      );

      // 衔接【2·掠刃】立即重置枪尖冷却并刺入车尾弱点
      if (sb.inPlay && sb.pveRole === 'shieldBallista') {
        const sbHpBeforeGraze = sb.hp;
        player.spearCdRemain = 0.35;
        const dirToSb = Math.hypot(sb.x - player.x, sb.y - player.y) || 1;
        pressAndRelease(
          arcCaster,
          player,
          balls,
          2,
          (sb.x - player.x) / dirToSb,
          (sb.y - player.y) / dirToSb,
        );
        assert(
          player.grazeRemain > 0 && player.spearCdRemain === 0,
          '【2·掠刃】释放瞬间应重置枪尖冷却并挂上掠刃毒刺',
        );
        stepFrames(8, 0.05, arcCaster, player, balls, session);
        assert(
          !sb.inPlay || sb.pveRole !== 'shieldBallista' || sb.hp < sbHpBeforeGraze - 35,
          '【2·掠刃】重置枪尖后应立即追刺车尾弱点造成高额毒刃爆发',
        );
        if (sb.inPlay && sb.pveRole === 'shieldBallista') {
          applyHpLoss(sb, sb.hp + 30);
          session.tick(0.05, []);
        }
      }

      const couriers = balls.filter((b) => b.inPlay && b.pveRole === 'shadowCourier');
      if (couriers.length === 2) {
        sawShadowCouriers = true;
        for (const sc of couriers) {
          arcCaster.tick(player, 16.0, balls);
          player.x = sc.x - sc.facingX * 2.8;
          player.y = sc.y - sc.facingY * 2.8;
          player.vx = 0;
          player.vy = 0;
          pressAndRelease(arcCaster, player, balls, 1, sc.facingX, sc.facingY);
          stepFrames(4, 0.05, arcCaster, player, balls, session);
          applyHpLoss(sc, sc.hp + 20);
          session.tick(0.05, []);
        }
        assert(
          session.snapshot().pve?.urgent?.completed === true && player.ultEnergy >= 100,
          '侧闪截杀双路影刃传令骑应完成紧急军令并充满【5·千雷穿影】必杀能量',
        );
      }
    }
    assert(sawShadowCouriers, '摧毁首辆玄盾连弩车后应触发双路影刃传令骑紧急军令');

    const snap3 = session.snapshot();
    assert(
      snap3.pve?.act === 'act3_phantom' &&
        Boolean(snap3.pve.boss) &&
        snap3.pve.links.some((l) => l.kind === 'mirageTether'),
      `摧毁全部 3 辆玄盾连弩车后应进入第三幕千雷破幻决战并展开三影分身阵，实际 act=${snap3.pve?.act}`,
    );

    // 4. 第三幕：【暗夜影刃统领·影牙】三影分身阵 · 【4·虚影】滑破幻身 (-38 架势) + 【5·千雷穿影】三段瞬斩一击满破防 ×2.3
    const boss = balls.find((b) => b.inPlay && b.pveRole === 'boss')!;
    const clonesInit = balls.filter((b) => b.inPlay && b.pveRole === 'phantomClone');
    assert(
      Boolean(boss) && boss.maxHp === 760 && clonesInit.length === 2,
      `完成传令截杀紧急军令后，影牙最大生命应削减至 760 且展开 2 具影刃幻象，实际 maxHp=${boss?.maxHp}, clones=${clonesInit.length}`,
    );

    // 先验证开启【4·虚影】滑切穿过第 1 具影刃幻象 -> 瞬间戳破假身并削减影牙 38 架势！
    const clone0 = clonesInit[0];
    arcCaster.tick(player, 16.0, balls);
    player.x = clone0.x - 1.6;
    player.y = clone0.y;
    player.vx = 7.0;
    player.vy = 0;
    pressAndRelease(arcCaster, player, balls, 4, 1, 0);
    stepFrames(6, 0.05, arcCaster, player, balls, session);
    assert(
      balls.filter((b) => b.inPlay && b.pveRole === 'phantomClone').length === 1 &&
        session.snapshot().pve?.boss?.posture === 62,
      `【4·虚影】穿过影刃幻象应瞬间识破假身并削减 38 架势，实际 posture=${session.snapshot().pve?.boss?.posture}`,
    );
    pressOnly(arcCaster, player, balls, 4, 1, 0);
    stepFrames(1, 0.05, arcCaster, player, balls, session);

    // 再验证闪弧王牌特质：冲入分身阵中心开启【5·千雷穿影】三段瞬斩 -> 横扫剩余幻象并直斩影牙真身一击打空架势破防 ×2.3！
    player.ultEnergy = 100;
    player.x = 50.0;
    player.y = 23.0;
    player.vx = 0;
    player.vy = 0;
    pressAndRelease(arcCaster, player, balls, 5, 1, 0);
    stepFrames(14, 0.05, arcCaster, player, balls, session);

    assert(
      balls.filter((b) => b.inPlay && b.pveRole === 'phantomClone').length === 0 &&
        Boolean(boss.pveBossBroken) &&
        Math.abs(boss.shieldMul - 2.3) < 0.05 &&
        session.snapshot().pve?.boss?.posture === 0,
      `三影分身阵内开启【5·千雷穿影】应横扫幻象并一击打空架势触发 ×2.3 破防 (broken=${boss.pveBossBroken}, mul=${boss.shieldMul})`,
    );

    // 5. 斩落暗夜影刃统领通关结算：评定 S 级并推进皇冠宝箱进度 +1，不改动 PvP 荣耀杯也不直接解锁闪弧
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
      `零阵亡+完成紧急军令击败影牙应评定 S 级，实际 grade=${finalSnap.pve?.grade}`,
    );

    const rec5 = meta.recordPveRun({
      matchId: finalSnap.matchId,
      chapterId: 'ch5_arc',
      cleared: true,
      grade: finalSnap.pve!.grade,
      elapsedSec: finalSnap.elapsedSec,
      urgentCompleted: true,
    });
    assert(
      rec5.clears === 1 &&
        rec5.bestGrade === 'S' &&
        meta.isHeroUnlocked('arc') &&
        meta.getState().crownProgress === crownsBefore + 1 &&
        meta.getState().trophies === cupsBefore,
      '通关第五章应记录最佳评级 S、皇冠宝箱 +1 并解锁骑士【闪弧】',
    );
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
  }
}
