import { setLargeArenaEnabled } from './arenaBounds';
import { createBallBody, speedCapOf } from './ballBody';
import { MAX_HP } from './constants';
import {
  RALLY_BOOST_PADS,
  RALLY_CENTER_CORE,
  RALLY_CENTER_ISLAND,
  RALLY_CHECKPOINTS,
  RALLY_FINISH_GRACE_SEC,
  RALLY_LAPS,
  RALLY_MUD_ZONE,
  RALLY_NORTH_DIVIDER,
  RALLY_REVIVE_DELAY_SEC,
  RALLY_REVIVE_SPEED,
  RALLY_START_GRID,
  RALLY_WEST_POST,
  rallySkillCdRateMul,
  rallyUltChargeMul,
} from './ironRally';
import { isEntertainmentMode, isIronRallyMode, isLargeMapMode, MATCH_MODE_LABEL, modeRiderCount } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { PVP_MODE_BRIEFS } from './rankSystem';
import { createSimpleBot } from './simpleBot';
import { resolveArenaObstacles, resolveArenaWall, setIronRallyTrackEnabled } from './wallBounce';
import { createRallyTrackView } from '../render/rallyTrackView';
import { createBattleRadarHud } from '../ui/battleRadarHud';
import { createMatchHud } from '../ui/matchHud';
import { createResultPanel } from '../ui/resultPanel';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`[verifyIronRally] ${message}`);
  }
}

/**
 * 铁蹄狂飙（ironRally）全链路自检：
 * 1. 模式注册、8 人大地图属性、大厅默认免门槛解锁、前 3 胜/第 4 平结算；
 * 2. 2×4 错位发车格、紧凑朝东起跑栏、0.6s 完美起步爆发、无中点牵引开局冲锋；
 * 3. 中央主岛 / 北分道石墙 / 西弯石墩物理碰撞，及凌空踏岳可切外缘矮垛但核心区仍阻挡；
 * 4. 弯道金铆弹墙 0.95 高弹加速 + 0.45s 微调窗 + 保留蓄力，及钉壳甲垒半减普通撞墙减速与免疫泥地减速；
 * 5. 严格 6 道检查点顺序（禁止跳门刷圈）、3 圈冲线与 12 秒收官倒计时；
 * 6. 青岚顺风带、破风尾流、5–8 名追赶大招/冷却加成、击破 3 秒检查点回档与击破者回血狂飙；
 * 7. 竞速 AI 顺时针推进，及赛道渲染层、顶中 HUD、小地图雷达与结算面板零报错同步。
 */
export function verifyIronRally(): void {
  try {
    // 1. 模式注册与默认解锁
    assert(
      isIronRallyMode('ironRally') &&
        isEntertainmentMode('ironRally') &&
        isLargeMapMode('ironRally') &&
        modeRiderCount('ironRally') === 8 &&
        MATCH_MODE_LABEL.ironRally === '铁蹄狂飙' &&
        PVP_MODE_BRIEFS.ironRally.title === '铁蹄狂飙',
      'ironRally 应注册为 8 人大地图娱乐竞速模式，显示名「铁蹄狂飙」',
    );
    const meta = createMetaStore(memoryMetaStorage());
    assert(
      meta.isPvpChoiceUnlocked('ironRally') && meta.pvpChoicePrerequisite('ironRally') === null,
      '铁蹄狂飙应默认在大厅直接解锁，无前置场次门槛',
    );
    const top3Win = meta.recordMatch({
      matchId: 'rally-p3',
      mode: 'ironRally',
      hero: 'hook',
      winner: 'blue',
      playerTeam: 'red',
      placement: 3,
      practice: false,
      scoreText: '第3名 (3/3圈)',
    });
    const fourthDraw = meta.recordMatch({
      matchId: 'rally-p4',
      mode: 'ironRally',
      hero: 'hook',
      winner: 'blue',
      playerTeam: 'red',
      placement: 4,
      practice: false,
      scoreText: '第4名 (3/3圈)',
    });
    const fifthLoss = meta.recordMatch({
      matchId: 'rally-p5',
      mode: 'ironRally',
      hero: 'hook',
      winner: 'blue',
      playerTeam: 'red',
      placement: 5,
      practice: false,
      scoreText: '第5名 (2/3圈)',
    });
    assert(
      top3Win.outcome === 'win' &&
        fourthDraw.outcome === 'draw' &&
        fifthLoss.outcome === 'loss' &&
        top3Win.trophy.delta === 0 &&
        fifthLoss.trophy.delta === 0 &&
        top3Win.note.includes('不扣荣耀杯'),
      '铁蹄狂飙归为娱乐玩法后应满足前 3 胜/第 4 平/5~8 负且不扣排位荣耀杯',
    );

    // 2. 发车格、起跑栏与完美起步
    setLargeArenaEnabled(true);
    setIronRallyTrackEnabled(true);
    const roster = createRosterForMode('ironRally', { player: 'nail' });
    assert(roster.length === 8, '铁蹄狂飙应生成 8 位独立骑手');
    const player = roster[0]!;
    assert(
      Math.abs(player.x - RALLY_START_GRID[4]!.x) < 0.01 &&
        Math.abs(player.y - RALLY_START_GRID[4]!.y) < 0.01 &&
        player.facingX === 1 &&
        player.facingY === 0,
      '玩家红骑应默认排布在第 5 发车格并齐朝正东',
    );

    const session = createMatchSession(roster, {
      mode: 'ironRally',
      countdownSec: 1.0,
      playSec: 150,
    });
    const cdSnap0 = session.snapshot();
    assert(
      cdSnap0.phase === 'countdown' &&
        cdSnap0.stallsOn &&
        cdSnap0.stalls.length === 8 &&
        cdSnap0.stalls.every((s) => s.openToward === 1),
      '倒计时阶段应为 8 位骑手生成朝东紧凑起跑栏',
    );

    // 进入最后 0.6s 完美起步窗口并保持朝东瞄准
    player.hasAim = true;
    player.aimX = 1;
    player.aimY = 0;
    session.tick(0.55, []);
    assert(
      session.snapshot().ironRally?.playerPerfectStartReady === true,
      '倒计时最后 0.6s 朝东瞄准应激活完美起步就绪提示',
    );
    session.tick(0.5, []);
    const startSnap = session.snapshot();
    assert(
      startSnap.phase === 'playing' &&
        startSnap.openingChargeRemain === 0 &&
        (player.rallyBuff?.startBoostRemain ?? 0) > 0 &&
        Math.hypot(player.vx, player.vy) >= 6.8,
      '发车后应跳过中点牵引冲锋并立刻触发完美起步 7.2 爆发加速',
    );

    // 3. 中央主岛、北分道墙、西石墩碰撞 + 踏岳切弯验证
    const testRider = createBallBody({
      x: 42,
      y: RALLY_CENTER_ISLAND.minY + 0.4,
      facingX: 0,
      facingY: 1,
      color: 0xe63946,
      label: '测骑',
      team: 'red',
      hero: 'quake',
    });
    testRider.vx = 0;
    testRider.vy = 5;
    const hitIsland = resolveArenaObstacles(testRider);
    assert(
      hitIsland && testRider.y <= RALLY_CENTER_ISLAND.minY - 0.5,
      '地面骑手不得穿入中央荒原主岛',
    );

    // 凌空踏岳可切外缘矮垛，但核心区仍阻挡
    testRider.airborneRemain = 0.5;
    testRider.x = RALLY_CENTER_ISLAND.minX + 1.0;
    testRider.y = RALLY_CENTER_ISLAND.minY + 1.0;
    testRider.vx = 4;
    testRider.vy = 4;
    const cutCornerBlocked = resolveArenaObstacles(testRider);
    assert(!cutCornerBlocked, '凌空态（踏岳）应允许跨越中央主岛外缘 3.4 格矮石垛切弯');

    testRider.x = 42;
    testRider.y = RALLY_CENTER_CORE.minY + 0.5;
    testRider.vx = 0;
    testRider.vy = 5;
    const hitCore = resolveArenaObstacles(testRider);
    assert(hitCore && testRider.y <= RALLY_CENTER_CORE.minY - 0.5, '即使处于凌空态，中央主岛核心高岩区仍应始终阻挡防陷墙');

    testRider.airborneRemain = 0;
    testRider.x = (RALLY_NORTH_DIVIDER.minX + RALLY_NORTH_DIVIDER.maxX) * 0.5;
    testRider.y = RALLY_NORTH_DIVIDER.minY + 0.3;
    testRider.vx = 0;
    testRider.vy = 5;
    assert(resolveArenaObstacles(testRider), '北侧分道矮石墙应对地面骑手生效');

    testRider.x = RALLY_WEST_POST.x + 0.5;
    testRider.y = RALLY_WEST_POST.y;
    testRider.vx = -5;
    testRider.vy = 0;
    assert(resolveArenaObstacles(testRider), '西侧弯心拒马石墩应产生圆形碰撞反弹');

    // 4. 金铆弹墙加速 + 钉壳甲垒半减普通撞墙减速
    const bumperBall = createBallBody({
      x: 83.6,
      y: 23,
      facingX: 1,
      facingY: 0,
      color: 0x38bdf8,
      label: '漂移骑',
      team: 'blue',
      hero: 'gale',
    });
    bumperBall.vx = 5.5;
    bumperBall.vy = -2.2;
    bumperBall.gallopCharge = 0.8;
    const preSpd = Math.hypot(bumperBall.vx, bumperBall.vy);
    const wallHit = resolveArenaWall(bumperBall);
    const postSpd = Math.hypot(bumperBall.vx, bumperBall.vy);
    assert(
      wallHit &&
        postSpd > preSpd + 1.0 &&
        (bumperBall.rallyBuff?.bumperBoostRemain ?? 0) > 0 &&
        bumperBall.fineTuneRemain >= 0.4 &&
        bumperBall.gallopCharge >= 0.79,
      '撞击东弯金铆弹墙应触发高弹提速、开启 0.45s 微调窗且保留冲刺蓄力',
    );

    const nailBall = createBallBody({
      x: 42,
      y: 45.6,
      facingX: 0,
      facingY: 1,
      color: 0xe63946,
      label: '钉壳',
      team: 'red',
      hero: 'nail',
    });
    nailBall.vx = 4.0;
    nailBall.vy = 4.5;
    nailBall.horseDriveRemain = 0.5;
    nailBall.armorRemain = 2.0;
    resolveArenaWall(nailBall);
    const armoredPost = Math.hypot(nailBall.vx, nailBall.vy);

    const plainBall = createBallBody({
      x: 42,
      y: 45.6,
      facingX: 0,
      facingY: 1,
      color: 0xe63946,
      label: '普通骑',
      team: 'red',
      hero: 'hook',
    });
    plainBall.vx = 4.0;
    plainBall.vy = 4.5;
    plainBall.horseDriveRemain = 0.5;
    resolveArenaWall(plainBall);
    const plainPost = Math.hypot(plainBall.vx, plainBall.vy);
    assert(armoredPost > plainPost + 0.4, '铁甲开甲垒撞普通墙的减速损耗应显著小于普通骑手');

    // 5. 青岚顺风带、泥地减速与钉壳甲垒免疫、破风尾流、5-8 名追赶机制
    const pad0 = RALLY_BOOST_PADS[0]!;
    player.x = (pad0.minX + pad0.maxX) * 0.5;
    player.y = (pad0.minY + pad0.maxY) * 0.5;
    player.vx = 5.0;
    player.vy = 0;
    session.tick(0.05, []);
    assert(
      (player.rallyBuff?.padBoostRemain ?? 0) > 0 && Math.hypot(player.vx, player.vy) >= 9.9,
      '顺向踩踏青岚顺风加速带应立刻提速至 ~10.2',
    );

    const mudX = (RALLY_MUD_ZONE.minX + RALLY_MUD_ZONE.maxX) * 0.5;
    const mudY = (RALLY_MUD_ZONE.minY + RALLY_MUD_ZONE.maxY) * 0.5;
    const bot1 = roster[1]!;
    bot1.x = mudX;
    bot1.y = mudY;
    bot1.vx = -4;
    bot1.vy = 0;
    player.x = mudX + 2.5;
    player.y = mudY;
    player.vx = -4;
    player.vy = 0;
    player.armorRemain = 2.0;
    player.rallyBuff!.padBoostRemain = 0;
    player.rallyBuff!.startBoostRemain = 0;
    session.tick(0.05, []);
    assert(
      bot1.rallyBuff?.mudSlow === true &&
        speedCapOf(bot1) < speedCapOf(player) &&
        speedCapOf(player) >= 6.8,
      '普通骑手踏入北下道炙烤泥地应降低速度上限，而开启甲垒的钉壳应免疫泥地减速',
    );
    player.armorRemain = 0;

    // 破风尾流（重装/控场骑 nail 仅需 0.35s 即可蓄满且上限达 9.8；普通骑需 0.45s 上限 9.4）
    const leadBot = roster[2]!;
    const draftBot = roster[3]!;
    leadBot.x = 46;
    leadBot.y = 40;
    leadBot.vx = 6.0;
    leadBot.vy = 0;
    player.x = 41.5;
    player.y = 40;
    player.vx = 6.0;
    player.vy = 0;
    player.rallyBuff!.padBoostRemain = 0;
    player.rallyBuff!.startBoostRemain = 0;
    player.rallyBuff!.draftTime = 0;
    player.rallyBuff!.drafting = false;
    for (let i = 0; i < 8; i += 1) {
      session.tick(0.05, []);
    }
    assert(
      Boolean(player.rallyBuff?.drafting) && speedCapOf(player) >= 9.6,
      '重装/控场骑（钉壳）紧跟前车 0.35s 即应触发增强破风尾流（9.8 上限）',
    );

    draftBot.x = 41.5;
    draftBot.y = 40;
    draftBot.vx = 6.0;
    draftBot.vy = 0;
    for (let i = 0; i < 12; i += 1) {
      session.tick(0.05, []);
    }
    assert(draftBot.rallyBuff?.drafting === true, '紧跟前车 2.5~8.5 格且同向持续 0.45s 应触发破风尾流');

    // 赛道猎追加速：落后骑手击中更靠前敌骑（伤害 >=6）应触发猎追加速与音效事件
    session.takeRallySoundEvents();
    const frontRacer = roster.find((b) => b.id === session.snapshot().ironRally!.riders[0]!.ballId)!;
    const chaser = player.id === frontRacer.id ? draftBot : player;
    chaser.rallyBuff!.huntBoostCd = 0;
    chaser.rallyBuff!.huntBoostRemain = 0;
    session.tick(0.05, [
      {
        victimId: frontRacer.id,
        sourceId: chaser.id,
        victimLabel: frontRacer.label,
        sourceLabel: chaser.label,
        damage: 14,
        knockback: 2,
        relSpeed: 5,
        threshold: 0,
        hitKind: 'skill',
      },
    ]);
    const huntSounds = session.takeRallySoundEvents();
    assert(
      (chaser.rallyBuff?.huntBoostRemain ?? 0) > 0.7 &&
        (chaser.id !== player.id || huntSounds.includes('huntBoost')),
      '命中名次更靠前的敌骑（≥6 伤）应触发赛道猎追加速',
    );

    // 排名 5-8 追赶加成
    const snapMid = session.snapshot();
    const backRiderId = snapMid.ironRally!.riders.find((r) => r.rank >= 5)?.ballId;
    const backBall = roster.find((b) => b.id === backRiderId);
    assert(
      Boolean(backBall) && rallyUltChargeMul(backBall!) > 1.3 && rallySkillCdRateMul(backBall!) > 1.1,
      '第 5~8 名落后骑手应自动获得大招充能 +35% 与技能冷却 +15% 追赶加成',
    );

    // 6. 击破 3 秒检查点回档 & 击破者回血充能狂飙
    // 先让 bot4 合法通过 CP1，然后被 player 击破
    const victim = roster[4]!;
    const cp1 = RALLY_CHECKPOINTS[1]!;
    victim.x = 76;
    victim.y = cp1.pos + 1.5;
    session.tick(0.02, []);
    victim.x = 76;
    victim.y = cp1.pos - 1.5;
    session.tick(0.02, []);
    const hpBeforeKill = 140;
    player.hp = hpBeforeKill;
    player.ultEnergy = 20;
    victim.hp = 0;
    session.tick(0.02, [
      {
        victimId: victim.id,
        sourceId: player.id,
        victimLabel: victim.label,
        sourceLabel: player.label,
        damage: 100,
        knockback: 4,
        relSpeed: 7,
        threshold: 2,
        hitKind: 'basic',
      },
    ]);
    const afterKoSnap = session.snapshot();
    assert(
      !victim.inPlay &&
        Math.abs((afterKoSnap.respawns[victim.id] ?? 0) - RALLY_REVIVE_DELAY_SEC) < 0.08 &&
        player.hp === Math.min(MAX_HP, hpBeforeKill + 45) &&
        player.ultEnergy >= 45 &&
        (player.rallyBuff?.killSurgeRemain ?? 0) > 1.5,
      '击破敌骑后死者应进入 3 秒检查点回档，击破者立刻回血 +45、大招 +25 并获 2 秒狂飙',
    );
    // 推进 3.1s 确认死者回档至 CP1 并带 5.5 初始前冲速度
    session.tick(3.1, []);
    assert(
      victim.inPlay &&
        Math.hypot(victim.x - cp1.respawnX, victim.y - cp1.respawnY) < 0.5 &&
        Math.hypot(victim.vx, victim.vy) >= RALLY_REVIVE_SPEED - 0.5 &&
        victim.invincibleRemain > 1.5,
      '3 秒后死者应在最近通过的检查点满血复活、获 2 秒无敌并带 5.5 前冲初速',
    );

    // 7. 严格 6 检查点顺时针刷圈 + 禁止跳门 + 3 圈完赛、竞速音效事件、个人圈速与残影存档回放
    const raceRoster = createRosterForMode('ironRally', { player: 'hook' });
    const raceSession = createMatchSession(raceRoster, {
      mode: 'ironRally',
      countdownSec: 0,
      playSec: 150,
    });
    const racer = raceRoster[0]!;
    // 直接穿越起终点线（未过 CP1~CP5）不得算圈
    racer.x = 32;
    racer.y = 40;
    raceSession.tick(0.02, []);
    racer.x = 36;
    racer.y = 40;
    raceSession.tick(0.02, []);
    assert(
      raceSession.snapshot().ironRally?.playerLap === 1,
      '未按顺序通过 CP1~CP5 直接跨过起终点拱门不得增加圈数',
    );

    const seenSounds = new Set<string>();
    const collectSounds = (): void => {
      for (const ev of raceSession.takeRallySoundEvents()) {
        seenSounds.add(ev);
      }
    };
    const driveLap = (ball: typeof racer): void => {
      const gates: ReadonlyArray<[number, number, number, number]> = [
        [76, 36, 76, 32], // CP1
        [76, 16, 76, 12], // CP2
        [46, 3.5, 42, 3.5], // CP3
        [8, 12, 8, 16], // CP4
        [8, 32, 8, 36], // CP5
        [32, 40, 36, 40], // CP0
      ];
      for (const [x0, y0, x1, y1] of gates) {
        ball.x = x0;
        ball.y = y0;
        raceSession.tick(0.3, []);
        collectSounds();
        ball.x = x1;
        ball.y = y1;
        raceSession.tick(0.3, []);
        collectSounds();
      }
    };
    driveLap(racer);
    assert(raceSession.snapshot().ironRally?.playerLap === 2, '顺序穿过 CP1→CP5→CP0 后应进入第 2 圈');
    driveLap(racer);
    assert(raceSession.snapshot().ironRally?.playerLap === RALLY_LAPS, '再完成一圈后应进入第 3 圈');
    driveLap(racer);
    const finishTriggerSnap = raceSession.snapshot();
    assert(
      finishTriggerSnap.ironRally?.graceActive === true &&
        finishTriggerSnap.ironRally.finishedCount === 1 &&
        finishTriggerSnap.ironRally.graceRemain <= RALLY_FINISH_GRACE_SEC,
      '首位骑手完成 3 圈冲线后应开启 12 秒收官冲刺倒计时',
    );
    assert(
      seenSounds.has('lap') && seenSounds.has('finalLap') && seenSounds.has('finish'),
      '3 圈完赛过程应依次触发 lap、finalLap 与 finish 竞速音效事件',
    );

    const tel = raceSession.getRallyPlayerTelemetry();
    assert(
      tel.finishSec !== null &&
        tel.finishSec > 5 &&
        tel.bestLapSec !== null &&
        tel.bestLapSec > 1 &&
        tel.ghost.length >= 10,
      '玩家完赛遥测应记录完赛用时、最快单圈用时及 ≥10 帧压缩残影轨迹',
    );

    const rallyStorage = memoryMetaStorage();
    const recordMeta = createMetaStore(rallyStorage);
    const savedRes = recordMeta.recordRallyRun({
      finishSec: tel.finishSec,
      bestLapSec: tel.bestLapSec,
      hero: 'hook',
      ghost: tel.ghost,
    });
    assert(
      savedRes.isNewFinishRecord &&
        savedRes.isNewLapRecord &&
        savedRes.record.bestGhost.length === tel.ghost.length,
      '首次完赛应刷新最佳 3 圈与最快单圈纪录并保存残影轨迹',
    );
    const reloadedMeta = createMetaStore(rallyStorage);
    const reloadedRec = reloadedMeta.getRallyRecord();
    assert(
      reloadedRec.bestFinishSec === savedRes.record.bestFinishSec &&
        reloadedRec.bestLapSec === savedRes.record.bestLapSec &&
        reloadedRec.bestGhost.length === tel.ghost.length,
      '铁蹄狂飙个人纪录与残影应能跨会话完整持久化读取',
    );

    raceSession.tick(RALLY_FINISH_GRACE_SEC + 0.2, []);
    const endedSnap = raceSession.snapshot();
    assert(
      endedSnap.phase === 'result' && endedSnap.winner === 'red' && endedSnap.playerRank === 1,
      '收官倒计时结束后应正确按名次结算并判红骑第 1 名夺魁',
    );

    // 8. 竞速 AI 顺时针前进 + 历史最佳残影同屏回放 + 渲染/HUD/雷达/结算面板烟雾测试
    const aiRoster = createRosterForMode('ironRally', {
      player: 'hook',
      botHeroes: ['gale', 'arc', 'quake', 'ring', 'mirror', 'chain', 'hook'],
    });
    const aiSession = createMatchSession(aiRoster, { mode: 'ironRally', countdownSec: 0 });
    aiSession.setRallyBestGhost(reloadedRec.bestGhost);
    const bots = aiRoster.map((b) => ({ ball: b, ai: createSimpleBot(b) }));
    const startXs = aiRoster.map((b) => b.x);
    for (let f = 0; f < 120; f += 1) {
      const s = aiSession.snapshot();
      for (const { ai } of bots) {
        ai.tick(1 / 60, aiRoster, s.phase, s.openingChargeRemain, false, {
          rally: s.ironRally
            ? { lavaPhase: s.ironRally.lava.phase, riders: s.ironRally.riders }
            : null,
        });
      }
      stepPhysics(aiRoster, 1 / 60);
      aiSession.tick(1 / 60, []);
    }
    const progressedCount = aiRoster.filter((b, i) => b.x > startXs[i]! + 6 || b.y < 35).length;
    assert(progressedCount >= 6, '竞速 AI 骑手在开闸 2 秒内应稳定沿顺时针南直道高速推进');

    const trackView = createRallyTrackView();
    const liveSnap = aiSession.snapshot();
    assert(
      Boolean(liveSnap.ironRally?.ghostPose?.active),
      '注入历史最佳残影后，比赛中应实时插值输出活跃的 ghostPose 供赛道与雷达渲染',
    );
    trackView.sync(liveSnap.ironRally, aiRoster, 0.016);
    assert(trackView.under.visible && trackView.over.visible, '铁蹄狂飙赛道视图同步后上下层应可见');

    const host = document.createElement('div');
    document.body.appendChild(host);
    try {
      const hud = createMatchHud(host);
      hud.sync(liveSnap, aiRoster, aiRoster[0]!.id);
      const radar = createBattleRadarHud(host);
      radar.sync(
        liveSnap,
        aiRoster,
        aiRoster[0]!,
        { camX: 0, camY: 0, viewMinX: 0, viewMaxX: 43, viewMinY: 26, viewMaxY: 46, worldTransform: { scale: 20, offsetX: 0, offsetY: 0 } },
        true,
      );
      const panel = createResultPanel(host, () => {}, { onReturnLobby: () => {} });
      panel.sync(endedSnap, {
        practice: false,
        rank: null,
        rallyRecord: {
          finishSec: tel.finishSec,
          bestLapSec: tel.bestLapSec,
          bestFinishSec: savedRes.record.bestFinishSec,
          bestEverLapSec: savedRes.record.bestLapSec,
          isNewFinishRecord: true,
          isNewLapRecord: true,
        },
      });
      assert(
        (host.querySelector('.matchHudBlue .matchHudScoreVal')?.textContent ?? '').includes('/3圈') &&
          (host.querySelector('.resultPanelTitle')?.textContent ?? '').includes('铁蹄夺魁') &&
          (host.querySelector('.resultRallyRecord')?.textContent ?? '').includes('新纪录'),
        '顶中 HUD 应显示当前名次与圈数，结算面板应显示「铁蹄夺魁」及个人新纪录卡片',
      );
      radar.dispose();
    } finally {
      host.remove();
    }
  } finally {
    setIronRallyTrackEnabled(false);
    setLargeArenaEnabled(false);
  }
}
