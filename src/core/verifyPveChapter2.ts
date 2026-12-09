import { setLargeArenaEnabled } from './arenaBounds';
import { applyHpLoss } from './hpLoss';
import { resetMatchFieldFx } from './matchFieldReset';
import { isLargeMapMode, isPveMode } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { PVE_CH2_VOID_PITS } from './pveChapter2';
import { CAMPAIGN_CHAPTERS } from './pveTypes';
import { createSkillCaster } from './skillCaster';
import { clearTrapZone, setTrapZone } from './trapZones';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyPveChapter2] ${msg}`);
  }
}

export function verifyPveChapter2(): void {
  // 1. 第二章「星磁双极」去同质化三幕配置校验
  assert(isPveMode('pveCh2') && isLargeMapMode('pveCh2'), 'pveCh2 应识别为大地图 PvE 模式');
  const ch2 = CAMPAIGN_CHAPTERS[1];
  assert(
    Boolean(ch2) &&
      ch2.id === 'ch2_ring' &&
      ch2.title === '星磁双极' &&
      ch2.hero === 'ring' &&
      ch2.available === true &&
      ch2.acts.map((a) => `${a.goalTone}:${a.goal}`).join('|') ===
        'flag:贴墙【壁行】追猎 4 列环城磁暴车|siege:【辉环】护送星盘车抵坛（推敌坠渊秒杀）|boss:推吸【阴阳双子】相撞湮灭并击败双子',
    '第二章应为「星磁双极」且三幕主目标全面重构无同质化',
  );

  setLargeArenaEnabled(true);
  resetMatchFieldFx();

  try {
    const meta = createMetaStore(memoryMetaStorage());
    assert(!meta.isHeroUnlocked('ring'), '初始号磁环应未解锁（通关战役第二章解锁）');
    assert(
      !meta.isPveUnlocked() && !meta.isChapterUnlocked('ch1_hook'),
      '新档未打首局圣坛前，PvE 第一章应处于锁定态',
    );
    meta.recordMatch({
      matchId: 'pve-ch2-unlock-gate',
      mode: 'controlPoint',
      hero: 'hook',
      winner: 'blue',
      playerTeam: 'red',
      practice: false,
      scoreText: '20%:100%',
    });
    assert(
      meta.isChapterUnlocked('ch1_hook') &&
        !meta.isChapterUnlocked('ch2_ring') &&
        meta.chapterPrerequisite('ch2_ring')?.id === 'ch1_hook',
      '首局圣坛解锁 PvE 后，未通关第一章前第二章不得直接挑战',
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

    // 2. 第一幕：极光壁行 · 外环超导磁轨追猎 4 列环城磁暴车（全图开放无东门锁）
    const balls = createRosterForMode('pveCh2');
    const session = createMatchSession(balls, { mode: 'pveCh2', countdownSec: 0 });
    const player = balls[0];
    assert(
      player.hero === 'ring' && player.maxHp === 360,
      '第二章玩家应强制指定为磁环（无视未解锁限制，360 生命）',
    );
    assert(
      session.pveGateBarrierX() === null,
      '第二章从第 1 秒起应全图 84×46 贯通开放，不存在东门阻隔屏障',
    );

    const snap1 = session.snapshot();
    assert(
      snap1.pve?.chapterId === 'ch2_ring' &&
        snap1.pve.act === 'act1_wallrace' &&
        snap1.pve.objectiveTitle === '贴墙【壁行】追猎 4 列环城磁暴车' &&
        snap1.pve.objectiveTone === 'flag' &&
        snap1.pve.objectiveTarget === 4 &&
        snap1.pve.gateIntact === false &&
        snap1.pve.voidPits?.length === 4,
      '第二章第一幕主目标应为「贴墙【壁行】追猎 4 列环城磁暴车」且包含 4 座虚空磁渊',
    );

    const initialCarts = balls.filter((b) => b.inPlay && b.pveRole === 'railCart');
    assert(initialCarts.length === 4, `第一幕应生成 4 列环城磁暴车，实际 ${initialCarts.length}`);

    // 验证【4·囚环】封轨短路急停环城磁暴车
    const cart0 = initialCarts[0];
    setTrapZone({
      ownerId: player.id,
      ownerTeam: 'red',
      x: cart0.x,
      y: cart0.y,
      radius: 2.8,
      remain: 4.0,
    });
    session.tick(0.05, []);
    clearTrapZone(player.id);
    assert(
      cart0.stunRemain >= 3.0 && cart0.hp < cart0.maxHp,
      `【囚环】落于磁轨应将环城磁暴车短路急停并削血 (stun=${cart0.stunRemain}, hp=${cart0.hp})`,
    );

    // 验证外圈超导磁轨开启【3·壁行】极速飙至 13.4 并一击撞爆全部 4 列磁暴车
    player.x = 16.0;
    player.y = 2.6;
    player.vx = 6.0;
    player.vy = 0;
    player.facingX = 1;
    player.facingY = 0;
    player.slideWalls = true;
    session.tick(0.05, []);
    const boostedSpd = Math.hypot(player.vx, player.vy);
    assert(
      boostedSpd >= 13.0,
      `外圈超导磁轨开启【壁行】应触发超导极速 (>=13.0)，实际 ${boostedSpd.toFixed(2)}`,
    );

    for (let guard = 0; guard < 16 && session.snapshot().pve?.act === 'act1_wallrace'; guard += 1) {
      const nextCart = balls.find((b) => b.inPlay && b.pveRole === 'railCart');
      if (!nextCart) {
        break;
      }
      player.x = nextCart.x - 0.8;
      player.y = nextCart.y;
      player.vx = 13.4;
      player.vy = 0;
      player.slideWalls = true;
      player.hp = player.maxHp;
      const pStep = stepPhysics(balls, 0.05, { pveGateX: session.pveGateBarrierX() });
      session.tick(0.05, pStep.hits);
    }

    const snap2 = session.snapshot();
    assert(
      snap2.pve?.act === 'act2_escort' &&
        snap2.pve.objectiveTitle === '【辉环】护送星盘车抵坛（推敌坠渊秒杀）' &&
        snap2.pve.objectiveTone === 'siege' &&
        Boolean(snap2.pve.escort),
      `撞毁 4 列磁暴车后应进入第二幕天枢护航，实际 ${snap2.pve?.act}`,
    );

    // 3. 第二幕：【1·辉环】超导护航提速 + 【2·斥波】推重甲劫掠骑坠入虚空磁渊地形秒杀 + 拔除逆磁双塔
    const astrolabe = balls.find((b) => b.inPlay && b.pveRole === 'astrolabe')!;
    assert(
      Boolean(astrolabe) && astrolabe.team === 'red',
      '第二幕应生成友方司南星盘车',
    );

    // 未开辉环远离时基础推进速度 vs 开启【1·辉环】罩车超导加速对比
    for (const foe of balls) {
      if (foe.inPlay && foe.team === 'blue') {
        foe.x = 74.0;
        foe.y = 40.0;
      }
    }
    player.x = 6.0;
    player.y = 6.0;
    player.fieldRemain = 0;
    const xBeforeBase = session.snapshot().pve!.escort!.x;
    session.tick(0.4, []);
    const baseDelta = session.snapshot().pve!.escort!.x - xBeforeBase;

    player.x = session.snapshot().pve!.escort!.x - 1.0;
    player.y = 23.0;
    player.fieldRemain = 5.0;
    const xBeforeBoost = session.snapshot().pve!.escort!.x;
    session.tick(0.4, []);
    const boostSnap = session.snapshot().pve!.escort!;
    const boostDelta = boostSnap.x - xBeforeBoost;
    assert(
      boostSnap.boosted && boostDelta > baseDelta * 2.3,
      `开启【辉环】罩护星盘车应触发超导提速 (base=${baseDelta.toFixed(2)}, boost=${boostDelta.toFixed(2)})`,
    );

    // 使用【2·斥波】将 135 血重甲劫掠骑推入北西虚空磁渊 (34.0, 14.2) -> 地形即死秒杀！
    const ringCaster = createSkillCaster('ring');
    const raider = balls.find((b) => b.inPlay && b.pveRole === 'raider')!;
    assert(Boolean(raider) && raider.maxHp >= 130, '第二幕应存在高血量重甲劫掠骑');
    const pit0 = PVE_CH2_VOID_PITS[0];
    raider.x = pit0.x;
    raider.y = pit0.y + 4.4;
    raider.vx = 0;
    raider.vy = 0;
    raider.hp = raider.maxHp;

    player.x = raider.x;
    player.y = raider.y + 2.0;
    player.vx = 0;
    player.vy = 0;
    player.facingX = 0;
    player.facingY = -1;
    player.stunRemain = 0;
    player.silenceRemain = 0;

    ringCaster.tick(player, 12.0, balls);
    ringCaster.handleInput(
      player,
      {
        aimX: 0,
        aimY: -1,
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
        aimX: 0,
        aimY: -1,
        hasAim: true,
        steerAim: false,
        skillPress: 0,
        confirmRelease: true,
        cancelAim: false,
      },
      balls,
    );
    for (let f = 0; f < 16 && raider.inPlay; f += 1) {
      const sHits = ringCaster.tick(player, 0.05, balls);
      const pStep = stepPhysics(balls, 0.05, { pveGateX: session.pveGateBarrierX() });
      session.tick(0.05, [...sHits, ...pStep.hits]);
    }
    assert(!raider.inPlay, '【斥波】将满血重甲劫掠骑推入虚空磁渊应立即触发地形秒杀');

    // 持续辉环护送星盘车推进至 x >= 33 触发逆磁双塔紧急军令，击破双塔跃迁并护送抵坛
    let sawJammers = false;
    for (let step = 0; step < 180 && session.snapshot().pve?.act === 'act2_escort'; step += 1) {
      const esc = session.snapshot().pve!.escort!;
      player.x = esc.x - 0.8;
      player.y = esc.y;
      player.fieldRemain = 5.0;
      player.hp = player.maxHp;
      session.tick(0.15, []);

      const jammers = balls.filter((b) => b.inPlay && b.pveRole === 'jammer');
      if (jammers.length === 2) {
        sawJammers = true;
        for (const jm of jammers) {
          applyHpLoss(jm, jm.hp + 30);
        }
        session.tick(0.05, []);
        assert(
          session.snapshot().pve?.urgent?.completed === true && player.ultEnergy >= 100,
          '拔除南北 2 座逆磁干扰塔应完成紧急军令并充满玩家必杀能量',
        );
      }
    }
    assert(sawJammers, '护航推进过半应触发南北逆磁干扰塔紧急军令');

    const snap3 = session.snapshot();
    assert(
      snap3.pve?.act === 'act3_twins' &&
        snap3.pve.objectiveTitle === '推吸【阴阳双子】相撞湮灭并击败双子' &&
        snap3.pve.objectiveTone === 'boss' &&
        Boolean(snap3.pve.boss),
      `星盘车抵达东侧天枢星坛后应进入第三幕阴阳双子决战，实际 ${snap3.pve?.act}`,
    );

    // 4. 第三幕：阴阳磁极双子统领（常态 60% 极性减伤 + 【斥波】推撞触发 -115×2 正负湮灭破防 ×2.25 + 孤极失衡）
    const yang = balls.find((b) => b.inPlay && b.pveRole === 'boss')!;
    const yin = balls.find((b) => b.inPlay && b.pveRole === 'polarityTwin')!;
    assert(
      Boolean(yang && yin) && yang.maxHp === 370 && yin.maxHp === 370,
      `完成紧急军令后阴阳双子各自最大生命应削减为 370 (总计 740)，实际 ${yang?.maxHp}/${yin?.maxHp}`,
    );
    session.tick(0.05, []);
    assert(
      Math.abs(yang.shieldMul - 0.4) < 0.05 &&
        Math.abs(yin.shieldMul - 0.4) < 0.05 &&
        session.snapshot().pve?.links.some((l) => l.kind === 'polarityArc') === true,
      '双子并存未破防时应连有磁极电弧并享有 60% 磁极护罩减伤 (shieldMul=0.4)',
    );

    // 用【2·斥波】把阳极(+)猛推撞向阴极(−) -> 触发正负湮灭巨爆（各扣 115 真伤 + 双双破防 6s ×2.25）
    yang.x = 48.0;
    yang.y = 19.5;
    yang.vx = 0;
    yang.vy = 0;
    yin.x = 48.0;
    yin.y = 26.2;
    yin.vx = 0;
    yin.vy = 0;
    player.x = 48.0;
    player.y = 17.2;
    player.vx = 0;
    player.vy = 0;
    player.facingX = 0;
    player.facingY = 1;
    player.stunRemain = 0;
    player.silenceRemain = 0;

    ringCaster.tick(player, 12.0, balls);
    ringCaster.handleInput(
      player,
      {
        aimX: 0,
        aimY: 1,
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
        aimX: 0,
        aimY: 1,
        hasAim: true,
        steerAim: false,
        skillPress: 0,
        confirmRelease: true,
        cancelAim: false,
      },
      balls,
    );

    const yangHpBefore = yang.hp;
    const yinHpBefore = yin.hp;
    for (let f = 0; f < 16 && !yang.pveBossBroken; f += 1) {
      player.hp = player.maxHp;
      const sHits = ringCaster.tick(player, 0.05, balls);
      const pStep = stepPhysics(balls, 0.05, { pveGateX: session.pveGateBarrierX() });
      session.tick(0.05, [...sHits, ...pStep.hits]);
    }
    assert(
      Boolean(yang.pveBossBroken && yin.pveBossBroken) &&
        yang.shieldMul >= 2.2 &&
        yin.shieldMul >= 2.2 &&
        yangHpBefore - yang.hp >= 115 &&
        yinHpBefore - yin.hp >= 115,
      `阳极与阴极相撞应触发正负湮灭各受 ≥115 伤害并双双破防 ×2.25 (yangHp=${yang.hp}, yinHp=${yin.hp}, broken=${yang.pveBossBroken}/${yin.pveBossBroken})`,
    );

    // 先斩阳极统领 -> 幸存阴极统领即使破防倒计时归零也应永久处于「孤极失衡 (×1.85)」破防态
    applyHpLoss(yang, yang.hp + 50);
    for (let step = 0; step < 65; step += 1) {
      player.hp = player.maxHp;
      session.tick(0.1, []);
    }
    assert(
      !balls.some((b) => b.inPlay && b.pveRole === 'boss') &&
        yin.inPlay &&
        yin.pveRole === 'polarityTwin' &&
        Boolean(yin.pveBossBroken) &&
        Math.abs(yin.shieldMul - 1.85) < 0.05,
      `单尊双子陨落后幸存首领应永久孤极失衡破防 (shieldMul=1.85)，实际 broken=${yin.pveBossBroken}, mul=${yin.shieldMul}`,
    );

    // 5. 斩杀最后阴极统领通关结算：评定 S 级并推进皇冠宝箱，不通过 PvE 解锁【磁环】
    const cupsBefore = meta.getState().trophies;
    const crownsBefore = meta.getState().crownProgress;
    applyHpLoss(yin, yin.hp + 50);
    session.tick(0.05, []);
    const finalSnap = session.snapshot();
    assert(
      finalSnap.phase === 'result' &&
        finalSnap.winner === 'red' &&
        finalSnap.pve?.cleared === true &&
        finalSnap.pve?.grade === 'S',
      `零阵亡+完成紧急军令荡平阴阳双子应评定 S 级，实际 grade=${finalSnap.pve?.grade}`,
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
        meta.isHeroUnlocked('ring') &&
        !meta.isHeroUnlocked('nail') &&
        meta.getState().crownProgress === crownsBefore + 1 &&
        meta.getState().trophies === cupsBefore,
      '通关第二章应记录最佳评级 S 与皇冠进度 +1，并永久解锁对应英雄【磁环】',
    );
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
  }
}
