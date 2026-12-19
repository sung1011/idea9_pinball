import { LARGE_MAP_POSTS, setLargeArenaEnabled } from './arenaBounds';
import { applyHpLoss } from './hpLoss';
import { resetMatchFieldFx } from './matchFieldReset';
import { isLargeMapMode, isPveMode } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { listPrismShuttles } from './prismFields';
import { PVE_CH10_PLAYER_MAX_HP, PVE_CH10_TOWER_SPOTS } from './pveChapter10';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { createSkillCaster } from './skillCaster';
import { EMPTY_COMBAT_TECHS } from './techIds';
import { ULT_ENERGY_MAX } from './ultEnergy';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyPveChapter10] ${msg}`);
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

export function verifyPveChapter10(): void {
  // 1. 第十章「星穹折镜（折星篇）」元数据、模式识别与逐章前置闭环校验
  assert(isPveMode('pveCh10') && isLargeMapMode('pveCh10'), 'pveCh10 应识别为 84×46 大地图 PvE 模式');
  const ch10 = CAMPAIGN_CHAPTERS[9];
  assert(
    Boolean(ch10) &&
      ch10.id === 'ch10_prism' &&
      ch10.chapterIndex === 10 &&
      ch10.title === '星穹折镜' &&
      ch10.hero === 'prism' &&
      ch10.available === true &&
      ch10.acts.map((a) => `${a.goalTone}:${a.goal}`).join('|') ===
        'flag:折角击碎 3 座星棱光塔|siege:锁舵撞毁 3 骑星轨铁骑|boss:击败【星穹裁决者】',
    '第十章应为「星穹折镜」，指定折星出战且三幕目标清晰贴合折角飞梭、锁舵撞壁与星轨连弹机制',
  );

  setLargeArenaEnabled(true);
  resetMatchFieldFx();

  try {
    // 2. 逐章解锁闭环：须先通关前 9 章，通关第十章免费解锁折星（十骑集齐）
    const meta = createMetaStore(memoryMetaStorage());
    meta.recordMatch({
      matchId: 'ch10-open-pve',
      mode: 'arenaBrawl',
      hero: 'hook',
      winner: 'red',
      playerTeam: 'red',
      practice: false,
      scoreText: '6:2',
    });
    assert(
      !meta.isChapterUnlocked('ch10_prism') && meta.chapterPrerequisite('ch10_prism')?.id === 'ch1_hook',
      '未通关前九章时，第十章应受前置章节约束锁定',
    );
    for (const cid of [
      'ch1_hook',
      'ch2_ring',
      'ch3_nail',
      'ch4_chain',
      'ch5_arc',
      'ch6_well',
      'ch7_mirror',
      'ch8_quake',
    ] as const) {
      meta.recordPveRun({
        matchId: `ch10-pre-${cid}`,
        chapterId: cid,
        cleared: true,
        grade: 'S',
        elapsedSec: 100,
        urgentCompleted: true,
      });
    }
    assert(
      !meta.isChapterUnlocked('ch10_prism') && meta.chapterPrerequisite('ch10_prism')?.id === 'ch9_gale',
      '通关前八章后，第十章首个缺失前置应为第九章',
    );
    meta.recordPveRun({
      matchId: 'ch10-pre-ch9_gale',
      chapterId: 'ch9_gale',
      cleared: true,
      grade: 'S',
      elapsedSec: 105,
      urgentCompleted: true,
    });
    assert(
      meta.isChapterUnlocked('ch10_prism') && !meta.isHeroUnlocked('prism'),
      '通关第九章后应开启第十章【星穹折镜】，此时折星仍待通关解锁或名册招募',
    );

    // 3. 第一幕：折角飞梭借北壁折射破盾 + 大地图石柱反射校验
    const balls = createRosterForMode('pveCh10');
    const session = createMatchSession(balls, { mode: 'pveCh10', countdownSec: 0 });
    const player = balls[0]!;
    const prismCaster = createSkillCaster('prism', {
      techs: () => ({
        ...EMPTY_COMBAT_TECHS,
        slots: { prismShuttle: 'a', prismLock: 'a', prismBoard: 'a', prismWall: 'a' },
      }),
    });

    assert(
      player.hero === 'prism' &&
        player.maxHp === PVE_CH10_PLAYER_MAX_HP &&
        session.pveGateBarrierX() === null,
      '第十章应强制指定满强化【折星】（380 生命），84×46 星穹观象台全场开放',
    );

    session.tick(0.05, []);
    const snap1 = session.snapshot();
    const towers = balls.filter((b) => b.inPlay && b.pveRole === 'resonator');
    assert(
      snap1.pve?.chapterId === 'ch10_prism' &&
        snap1.pve.act === 'act1_ricochet_targets' &&
        snap1.pve.objectiveTarget === 3 &&
        towers.length === 3 &&
        towers.every((t) => t.pveShieldIntact && Math.abs(t.shieldMul - 0.45) < 0.05),
      '第一幕应刷出 3 座带折光护盾（0.45×）的星棱光塔',
    );

    // 3a. 验证大地图四座星穹石柱可镜面反射【1·折角飞梭】
    const post0 = LARGE_MAP_POSTS[0];
    player.x = post0.x - 5.2;
    player.y = post0.y;
    player.vx = 0;
    player.vy = 0;
    pressAndRelease(prismCaster, player, balls, 1, 1, 0);
    let postBounced = false;
    for (let f = 0; f < 30; f += 1) {
      stepFrames(1, 0.02, prismCaster, player, balls, session);
      if (listPrismShuttles().some((s) => s.ownerId === player.id && s.bounces >= 1 && s.vx < 0)) {
        postBounced = true;
        break;
      }
    }
    assert(postBounced, '84×46 大地图中【1·折角飞梭】撞击星穹石柱应产生镜面反射（bounces >= 1）');

    // 3b. 借北壁镜面反射【1·折角飞梭】精准击碎北壁星棱光塔护盾并打出折角碎盾暴伤
    resetMatchFieldFx();
    const prismCasterAct1 = createSkillCaster('prism', {
      techs: () => ({
        ...EMPTY_COMBAT_TECHS,
        slots: { prismShuttle: 'a', prismLock: 'a', prismBoard: 'a', prismWall: 'a' },
      }),
    });
    const northTower = towers.find((t) => t.label === PVE_CH10_TOWER_SPOTS[0].label)!;
    const hpBeforeRicochet = northTower.hp;
    // 玩家位于北壁塔西侧 (31.5, 4.6)，朝北壁反射镜像点发射飞梭，撞北壁 y=0 后恰好折返命中北壁塔
    player.x = 31.5;
    player.y = northTower.y;
    player.vx = 0;
    player.vy = 0;
    const reflectY = 0.312;
    const aimDx = northTower.x - player.x;
    const aimDy = 2 * reflectY - northTower.y - player.y;
    const aimLen = Math.hypot(aimDx, aimDy);
    pressAndRelease(prismCasterAct1, player, balls, 1, aimDx / aimLen, aimDy / aimLen);
    stepFrames(45, 0.02, prismCasterAct1, player, balls, session);
    assert(
      !northTower.pveShieldIntact &&
        northTower.shieldMul >= 2.2 &&
        hpBeforeRicochet - northTower.hp >= 42,
      `折角飞梭经北壁折射命中星棱光塔应触发「✦ 折角破盾!」（×2.25 易伤 + 42 碎盾伤，实测 intact=${northTower.pveShieldIntact}, mul=${northTower.shieldMul}, lost=${(hpBeforeRicochet - northTower.hp).toFixed(1)}）`,
    );

    // 击碎全部 3 座星棱光塔推进至第二幕
    for (const t of towers) {
      if (t.inPlay) {
        t.pveShieldIntact = false;
        applyHpLoss(t, t.hp + 50);
        session.tick(0.05, []);
      }
    }
    assert(
      session.snapshot().pve?.act === 'act2_steer_lock',
      '击碎全部 3 座星棱光塔后应推进至第二幕 act2_steer_lock',
    );

    // 4. 第二幕：2·锁舵镖迫敌直撞北壁碎甲破防 + 紧急军令【星穹流光鹿】
    const riders = balls.filter((b) => b.inPlay && b.pveRole === 'outlawRider');
    assert(
      riders.length === 3 && riders.every((r) => r.pveShieldIntact && Math.abs(r.shieldMul - 0.48) < 0.05),
      '第二幕应刷出 3 骑带 0.48× 星轨重甲的星轨铁骑',
    );
    const northRider = riders[0]!;
    northRider.x = 40.0;
    northRider.y = 4.2;
    northRider.vx = 0;
    northRider.vy = -7.8;
    northRider.facingX = 0;
    northRider.facingY = -1;
    const riderHpBefore = northRider.hp;

    player.x = 36.2;
    player.y = 4.2;
    player.vx = 0;
    player.vy = 0;
    const prismCasterAct2 = createSkillCaster('prism', {
      techs: () => ({
        ...EMPTY_COMBAT_TECHS,
        slots: { prismShuttle: 'a', prismLock: 'a', prismBoard: 'a', prismWall: 'a' },
      }),
    });
    pressAndRelease(prismCasterAct2, player, balls, 2, 1, 0);
    stepFrames(35, 0.02, prismCasterAct2, player, balls, session);
    assert(
      !northRider.pveShieldIntact &&
        northRider.shieldMul >= 2.3 &&
        riderHpBefore - northRider.hp >= 52,
      `【2·锁舵镖】命中星轨铁骑后应迫其直撞北壁碎甲破防（×2.35 易伤 + 52 撞壁伤，实测 intact=${northRider.pveShieldIntact}, mul=${northRider.shieldMul}, lost=${(riderHpBefore - northRider.hp).toFixed(1)}）`,
    );

    // 击杀首骑触发紧急军令【星穹流光鹿】
    applyHpLoss(northRider, northRider.hp + 50);
    session.tick(0.05, []);
    const stag = balls.find((b) => b.inPlay && b.pveRole === 'goldenStag');
    assert(
      Boolean(stag) && session.snapshot().pve?.urgent?.active === true,
      '击毁首骑星轨铁骑应立刻触发紧急军令【星穹流光鹿】',
    );
    player.ultEnergy = 20;
    applyHpLoss(stag!, stag!.hp + 50);
    session.tick(0.05, []);
    assert(
      session.snapshot().pve?.urgent?.completed === true && player.ultEnergy === ULT_ENERGY_MAX,
      '捕获星穹流光鹿应完成紧急军令并立刻灌满【星轨狂飙】能量',
    );

    // 击毁其余星轨铁骑进入第三幕 Boss 战
    for (const r of riders) {
      if (r.inPlay) {
        r.pveShieldIntact = false;
        applyHpLoss(r, r.hp + 50);
        session.tick(0.05, []);
      }
    }
    assert(
      session.snapshot().pve?.act === 'act3_astral_king',
      '击毁全部 3 骑星轨铁骑后应进入第三幕 Boss 战 act3_astral_king',
    );

    // 5. 第三幕：【星穹裁决者·阿斯特拉】受挫降血（510）、斜板反震破韧（×2.25）与 S 级通关解锁折星
    const boss = balls.find((b) => b.inPlay && b.pveRole === 'boss')!;
    assert(
      Boolean(boss) && boss.label.includes('星穹裁决者') && boss.maxHp === 510,
      `完成紧急军令后终章首领【星穹裁决者】应削弱至 510 生命（实测=${boss?.maxHp}）`,
    );

    // 在首领冲锋路径架设【3·弹力斜板】并施加【2·锁舵镖】，触发两次撞板/撞壁反震彻底击溃 100 韧性
    resetMatchFieldFx();
    const prismCasterAct3 = createSkillCaster('prism', {
      techs: () => ({
        ...EMPTY_COMBAT_TECHS,
        slots: { prismShuttle: 'a', prismLock: 'a', prismBoard: 'a', prismWall: 'a' },
      }),
    });
    boss.x = 50.0;
    boss.y = 23.0;
    boss.vx = -11.5;
    boss.vy = 0;
    boss.facingX = -1;
    boss.facingY = 0;
    boss.steerLockRemain = 2.0;

    player.x = 42.0;
    player.y = 23.0;
    player.vx = 0;
    player.vy = 0;
    pressAndRelease(prismCasterAct3, player, balls, 3, 1, 0, { x: 46.5, y: 23.0 });
    stepFrames(25, 0.02, prismCasterAct3, player, balls, session);
    const postureAfterFirstCrash = session.snapshot().pve?.boss?.posture ?? 100;
    assert(
      postureAfterFirstCrash <= 45,
      `首领星冲撞击【3·弹力斜板】应瞬间削减 55 点星甲韧性（实测剩余韧性=${postureAfterFirstCrash}）`,
    );

    // 再次锁舵逼撞北壁，韧性归零触发 5.4s 星甲溃散破防（×2.25）
    stepFrames(70, 0.02, prismCasterAct3, player, balls, session);
    boss.x = 50.0;
    boss.y = 2.6;
    boss.vx = 0;
    boss.vy = -10.0;
    boss.steerLockRemain = 1.6;
    stepFrames(15, 0.02, prismCasterAct3, player, balls, session);
    assert(
      boss.pveBossBroken === true && boss.shieldMul >= 2.2,
      `韧性归零后首领应进入星甲溃散破防状态（×2.25 易伤，实测 broken=${boss.pveBossBroken}, mul=${boss.shieldMul}）`,
    );

    // 斩杀首领完成 S 级通关，验证永久免费解锁第 10 位骑士【折星】
    applyHpLoss(boss, boss.hp + 120);
    session.tick(0.05, []);
    const finalSnap = session.snapshot();
    assert(
      finalSnap.phase === 'result' &&
        finalSnap.winner === 'red' &&
        finalSnap.pve?.cleared === true &&
        finalSnap.pve?.grade === 'S',
      '零阵亡+完成流光鹿紧急军令击败星穹裁决者应评定 S 级通关',
    );

    const rec10 = meta.recordPveRun({
      matchId: finalSnap.matchId,
      chapterId: 'ch10_prism',
      cleared: true,
      grade: finalSnap.pve!.grade,
      elapsedSec: finalSnap.elapsedSec,
      urgentCompleted: true,
    });
    assert(
      rec10.newlyUnlockedHero === 'prism' &&
        meta.isHeroUnlocked('prism') &&
        meta.isChapterCleared('ch10_prism') &&
        meta.unlockedHeroes().length === 10,
      '通关第十章【星穹折镜】应永久免费解锁第 10 位骑士【折星】，实现十骑全员战役闭环！',
    );
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
  }
}
