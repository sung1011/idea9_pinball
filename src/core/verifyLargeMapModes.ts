import { Text } from 'pixi.js';
import {
  arenaHeight,
  arenaWidth,
  LARGE_MAP_HEIGHT,
  LARGE_MAP_POSTS,
  LARGE_MAP_WIDTH,
  setLargeArenaEnabled,
} from './arenaBounds';
import { createChainCaster } from './chainCaster';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';
import { applyHpLoss } from './hpLoss';
import { resetMatchFieldFx } from './matchFieldReset';
import {
  BOUNTY8_ASSIST_GOLD,
  BOUNTY8_INIT_GOLD,
  BOUNTY8_MIN_GOLD,
  BOUNTY8_SCORE_LIMIT,
  computeEloBountyExchange,
  createMatchSession,
  createRosterForMode,
  FIRE_RING_MAX_RADIUS,
  FIRE_RING_START_SEC,
  FOUR_TEAMS_SCORE_LIMIT,
} from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { stallsForBalls } from './stallFences';
import { ALL_TEAM_IDS, FOUR_TEAM_IDS } from './teamMeta';
import { BOUNTY_PLAQUE_LAYOUT, createBallView } from '../render/ballView';
import { createBattleCamera } from '../render/battleCamera';
import { surfaceKindAt } from '../render/groundInteract';
import { fitWorldToBox } from '../render/worldTransform';
import { createBattleRadarHud } from '../ui/battleRadarHud';
import { HELP_BOUNTY8_LINE, HELP_FOUR_TEAMS_LINE, helpLines } from '../ui/helpCard';
import { createMatchHud } from '../ui/matchHud';
import { createMatchmakingOverlay } from '../ui/matchmakingOverlay';
import { createResultPanel } from '../ui/resultPanel';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`verifyLargeMapModes: ${message}`);
  }
}

/**
 * 大地图四军争霸（fourTeams）与大地图八骑赏金（bounty8）全链路自检：
 * 1) 84×46 动态战场边界、四角/八门栏位、四座石墩碰撞与跨队伤害判定；
 * 2) 四军争霸：4 队 × 2 骑、战鼓烈焰缩圈灼烧、圈外重生自动内移安全落点与 12 分夺魁；
 * 3) 八骑赏金：8 独狼阵营各自为战、初始 2★ 头顶悬赏、击破掠星升星、链生独狼自愈与前 3 登榜加杯；
 * 4) 1:1 无缩放跟随镜头（scale 恒等于经典 43.45×20 视口）、马速前瞻与左上雷达小地图/屏边预警 UI。
 */
export function verifyLargeMapModes(): void {
  try {
    // ========== 1. 四军争霸（84×46 · 4 队 8 骑 · 战鼓烈焰缩圈） ==========
    setLargeArenaEnabled(true);
    assert(
      arenaWidth() === LARGE_MAP_WIDTH && arenaHeight() === LARGE_MAP_HEIGHT,
      '启用大地图后物理边界应切换为 84×46',
    );

    const fourRoster = createRosterForMode('fourTeams', { player: 'hook' });
    assert(fourRoster.length === 8, '四军争霸应生成 8 名骑手');
    for (const t of FOUR_TEAM_IDS) {
      assert(
        fourRoster.filter((b) => b.team === t).length === 2,
        `四军争霸 ${t} 阵营应有 2 名骑手`,
      );
    }

    const fourStalls = stallsForBalls(fourRoster);
    assert(fourStalls.length === 4, '四军争霸开局应生成四角 4 座军营马栏');
    for (const s of fourStalls) {
      assert(
        s.minX >= 0 && s.maxX <= LARGE_MAP_WIDTH && s.minY >= 0 && s.maxY <= LARGE_MAP_HEIGHT,
        '四角马栏必须完整位于 84×46 大战场内',
      );
    }

    const fourSession = createMatchSession(fourRoster, {
      mode: 'fourTeams',
      countdownSec: 0,
    });
    assert(fourSession.snapshot().phase === 'playing', 'countdownSec=0 应直接进入正赛');

    // 验证骑手可自由跨越经典 43.45 边界直抵 x=64+，并在大地图石墩处触发物理阻挡
    const scout = fourRoster[0];
    scout.x = 64;
    scout.y = 23;
    scout.vx = 6;
    scout.vy = 0;
    stepPhysics([scout], 0.05);
    stepPhysics([scout], 0.05);
    assert(scout.x > 64.5, '大地图模式下骑手不应在经典 43.45 旧边界被空气墙拦截');

    const post = LARGE_MAP_POSTS[0];
    scout.x = post.x + 0.5;
    scout.y = post.y;
    scout.vx = -4;
    scout.vy = 0;
    stepPhysics([scout], 0.05);
    assert(
      Math.hypot(scout.x - post.x, scout.y - post.y) >= 1.15 + scout.radius - 0.05,
      '大地图四座战术石墩应生效圆形碰撞阻挡',
    );

    // 推进至战鼓烈焰缩圈生效阶段（> 24s）
    for (const b of fourRoster) {
      b.x = LARGE_MAP_WIDTH * 0.5 + (b.id % 4) * 2 - 3;
      b.y = LARGE_MAP_HEIGHT * 0.5 + (b.id % 3) * 2 - 2;
      b.invincibleRemain = 0;
    }
    fourSession.debugAdvance(FIRE_RING_START_SEC + 18);
    const ringSnap = fourSession.snapshot().fireRing;
    assert(
      !!ringSnap && ringSnap.active && ringSnap.radius < FIRE_RING_MAX_RADIUS - 3,
      '四军争霸推进超过 24s 后战鼓烈焰圈应激活并持续收缩',
    );

    // 将一名金军骑手放到边角烈焰圈外残血，验证烈焰灼烧击破与安全区内重生落点修正
    const goldRider = fourRoster.find((b) => b.team === 'gold')!;
    goldRider.x = 1.8;
    goldRider.y = 1.8;
    goldRider.hp = 5;
    goldRider.potionShieldHp = 0;
    goldRider.invincibleRemain = 0;
    fourSession.tick(0.6, []);
    fourSession.takeExtraHits();
    fourSession.takeKnockouts();
    assert(!goldRider.inPlay, '滞留烈焰圈外的残血骑手应被灼烧淘汰等待回场');
    fourSession.debugForceRespawn();
    const afterRing = fourSession.snapshot().fireRing!;
    const respawnDist = Math.hypot(goldRider.x - afterRing.cx, goldRider.y - afterRing.cy);
    assert(
      goldRider.inPlay && respawnDist <= afterRing.radius + 0.2,
      '缩圈后回场骑手的落点应自动向安全区内收拢，避免出生即站在火里',
    );

    fourSession.debugAddScore('jade', FOUR_TEAMS_SCORE_LIMIT);
    const fourEnd = fourSession.snapshot();
    assert(
      fourEnd.phase === 'result' &&
        fourEnd.winner === 'jade' &&
        fourEnd.standings?.[0]?.team === 'jade' &&
        fourEnd.standings?.length === 4,
      '四军争霸先达 12 分的军团应立即夺魁结算并输出 4 军排名',
    );

    // ========== 2. 八骑赏金（84×46 · 8 独狼 · 头顶实时赏金数 + 正和 Elo 算法） ==========
    const eqElo = computeEloBountyExchange(100, 100);
    assert(
      eqElo.killerGain === 35 && eqElo.victimLoss === 11,
      `同级 100v100 Elo 赏金应为 +35 / -11（实际 +${eqElo.killerGain} / -${eqElo.victimLoss}）`,
    );
    const underdogElo = computeEloBountyExchange(90, 230);
    const bullyElo = computeEloBountyExchange(230, 70);
    const floorElo = computeEloBountyExchange(200, BOUNTY8_MIN_GOLD);
    assert(
      underdogElo.killerGain >= 50 &&
        underdogElo.killerGain > eqElo.killerGain &&
        eqElo.killerGain > bullyElo.killerGain &&
        bullyElo.killerGain >= 15 &&
        floorElo.victimLoss === 0,
      'Elo 赏金必须满足：猎杀高赏金魁首暴富 > 同级互杀 > 强者虐菜（仍有保底正收益），且不跌破 60 保底线',
    );

    const bountyRoster = createRosterForMode('bounty8', { player: 'chain' });
    assert(bountyRoster.length === 8, '八骑赏金应生成 8 名独立骑手');
    assert(
      new Set(bountyRoster.map((b) => b.team)).size === ALL_TEAM_IDS.length,
      '八骑赏金 8 名骑手必须分属 8 个不同敌对阵营',
    );

    const bountySession = createMatchSession(bountyRoster, {
      mode: 'bounty8',
      countdownSec: 0,
    });
    for (const b of bountyRoster) {
      assert(
        b.bountyGold === BOUNTY8_INIT_GOLD,
        `八骑赏金开局每骑头顶应携带 ${BOUNTY8_INIT_GOLD} 初始赏金`,
      );
      b.invincibleRemain = 0;
    }

    // 头顶赏金数字牌与本人倒三角错层无遮挡自检
    const sampleView = createBallView(bountyRoster[0], { selfMark: true });
    sampleView.sync(bountyRoster[0], { selfMark: true, runDt: 0 });
    const textLabels = sampleView.root.children.filter((c): c is Text => c instanceof Text);
    const overheadBountyText = textLabels.find((t) => t.visible && t.text === String(BOUNTY8_INIT_GOLD));
    assert(!!overheadBountyText, '八骑赏金骑手头顶应渲染清晰可见的实时赏金数字');
    const selfMarkGfx = sampleView.root.children[0];
    const markBottom = selfMarkGfx.getLocalBounds().y + selfMarkGfx.getLocalBounds().height;
    assert(
      markBottom < BOUNTY_PLAQUE_LAYOUT.cy - BOUNTY_PLAQUE_LAYOUT.height * 0.4,
      '本地玩家头顶金色倒三角必须上移避让赏金数字牌，不得重叠遮挡',
    );
    sampleView.root.destroy({ children: true });

    // 链生独狼适配自检：1·愈链在无队友赏金局命中敌骑时应赋予自身 HOT 回血
    const chainPlayer = bountyRoster[0];
    const chainEnemy = bountyRoster[1];
    chainPlayer.x = 40;
    chainPlayer.y = 23;
    chainPlayer.facingX = 1;
    chainPlayer.facingY = 0;
    chainEnemy.x = 42.6;
    chainEnemy.y = 23;
    const chainCaster = createChainCaster();
    const pressSample = {
      aimX: 1,
      aimY: 0,
      hasAim: true,
      steerAim: true,
      skillPress: 1 as const,
      confirmRelease: false,
      cancelAim: false,
    };
    chainCaster.handleInput(chainPlayer, pressSample, bountyRoster);
    chainCaster.handleInput(chainPlayer, pressSample, bountyRoster);
    for (let i = 0; i < 15; i += 1) {
      chainCaster.tick(chainPlayer, 0.02, bountyRoster);
    }
    assert(
      chainPlayer.healRemain > 0 && chainPlayer.healDps > 0,
      '八骑赏金独狼模式下链生 1·愈链命中敌骑应赋予自身回血激励',
    );
    resetMatchFieldFx();

    // Elo 逆风猎首 + 协猎助攻 + 杀敌回血充能 + 回场保持真实头顶赏金（不清零）
    const purpleVictim = bountyRoster.find((b) => b.team === 'purple')!;
    const goldCoHunter = bountyRoster.find((b) => b.team === 'gold')!;
    bountySession.debugAddScore('purple', 130); // 100 -> 230（榜首魁首）
    bountySession.debugAddScore('red', -10); // 100 -> 90（落后追猎者）
    assert(purpleVictim.bountyGold === 230 && chainPlayer.bountyGold === 90, '调试调分应实时同步至骑手头顶赏金');
    chainPlayer.hp = 45;
    chainPlayer.ultEnergy = 10;
    purpleVictim.hp = 30;
    purpleVictim.invincibleRemain = 0;
    // 金骑先重创紫骑留伤痕（协猎者），随后红骑玩家完成终结击破
    applyHpLoss(purpleVictim, 14);
    bountySession.tick(0.05, [
      {
        sourceId: goldCoHunter.id,
        sourceLabel: goldCoHunter.label,
        victimId: purpleVictim.id,
        victimLabel: purpleVictim.label,
        damage: 14,
        knockback: 1.5,
        relSpeed: 5.5,
        threshold: 3.5,
      },
    ]);
    applyHpLoss(purpleVictim, 25);
    bountySession.tick(0.05, [
      {
        sourceId: chainPlayer.id,
        sourceLabel: chainPlayer.label,
        victimId: purpleVictim.id,
        victimLabel: purpleVictim.label,
        damage: 25,
        knockback: 2.5,
        relSpeed: 7.2,
        threshold: 3.5,
      },
    ]);
    const expectedHunt = computeEloBountyExchange(90, 230);
    const afterKillSnap = bountySession.snapshot();
    const myStanding = afterKillSnap.standings?.find((s) => s.team === 'red');
    const goldStanding = afterKillSnap.standings?.find((s) => s.team === 'gold');
    const purpleStanding = afterKillSnap.standings?.find((s) => s.team === 'purple');
    const floats = bountySession.takeBountyFloats();
    assert(
      myStanding?.score === 90 + expectedHunt.killerGain &&
        chainPlayer.bountyGold === myStanding.score &&
        goldStanding?.score === BOUNTY8_INIT_GOLD + BOUNTY8_ASSIST_GOLD &&
        purpleStanding?.score === 230 - expectedHunt.victimLoss,
      `Elo 猎首与协猎结算应单轨同步头顶赏金与榜单（红=${myStanding?.score}, 金=${goldStanding?.score}, 紫=${purpleStanding?.score}）`,
    );
    assert(
      chainPlayer.hp > 45 && chainPlayer.ultEnergy > 10 && floats.length >= 3,
      '八骑赏金击破敌骑应立即赋予回血、必杀能量与战地赏金飘字反馈',
    );
    bountySession.debugForceRespawn();
    assert(
      purpleVictim.inPlay && purpleVictim.bountyGold === 230 - expectedHunt.victimLoss,
      '被击破骑手回场后头顶赏金应保持折算掉落后的真实身价，不再清零割裂',
    );

    bountySession.debugAddScore('red', BOUNTY8_SCORE_LIMIT);
    const bountyEnd = bountySession.snapshot();
    assert(
      bountyEnd.phase === 'result' &&
        bountyEnd.winner === 'red' &&
        bountyEnd.playerRank === 1 &&
        bountyEnd.standings?.length === 8,
      `八骑赏金达到 ${BOUNTY8_SCORE_LIMIT} 赏金应立即夺魁结算并输出完整 8 骑赏金榜`,
    );

    // 段位奖杯结算：八骑赏金第 2 名计胜加杯，第 7 名计负
    const meta = createMetaStore(memoryMetaStorage());
    const podiumSettle = meta.recordMatch({
      matchId: 'bounty8-rank2',
      mode: 'bounty8',
      hero: 'hook',
      winner: 'gold',
      playerTeam: 'red',
      placement: 2,
      practice: false,
      scoreText: '第2名',
    });
    assert(
      podiumSettle.settled && podiumSettle.outcome === 'win' && podiumSettle.trophy.delta > 0,
      '八骑赏金取得前 3 名应按登榜胜利结算荣耀杯',
    );

    // ========== 3. 地表材质与 1:1 无缩放跟随镜头 & 雷达小地图 UI 自检 ==========
    assert(
      surfaceKindAt('fourTeams', 42, 23) === 'stone' &&
        surfaceKindAt('fourTeams', 18, 8) === 'grass' &&
        surfaceKindAt('bounty8', 42, 23) === 'stone' &&
        surfaceKindAt('bounty8', 42 + 26.5, 23) === 'sand' &&
        surfaceKindAt('bounty8', 28, 23) === 'grass' &&
        surfaceKindAt('bounty8', 6, 8) === 'grass',
      '四军争霸与八骑赏金的大地图地表材质分区（石坛/黄沙环道/互动草地）应准确命中',
    );

    const baseTransform = fitWorldToBox(0, 0, 956, 440, MAP_WIDTH, MAP_HEIGHT);
    const cam = createBattleCamera();
    chainPlayer.x = 42;
    chainPlayer.y = 23;
    chainPlayer.vx = 8;
    chainPlayer.vy = 0;
    const camMid = cam.step({
      mode: 'fourTeams',
      player: chainPlayer,
      balls: bountyRoster,
      baseTransform,
      dt: 0,
    });
    assert(
      Math.abs(camMid.worldTransform.scale - baseTransform.scale) < 1e-9,
      '大地图镜头严禁缩小玩家视角（worldTransform.scale 必须与经典模式 1:1 完全相等）',
    );
    assert(
      Math.abs(camMid.viewMaxX - camMid.viewMinX - MAP_WIDTH) < 1e-6 &&
        Math.abs(camMid.viewMaxY - camMid.viewMinY - MAP_HEIGHT) < 1e-6 &&
        camMid.camX > 43.5,
      '大地图单屏仅展示 43.45×20 局部视野，并沿冲锋速度方向提供前瞻偏移',
    );

    cam.reset();
    chainPlayer.x = 1.5;
    chainPlayer.y = 1.5;
    chainPlayer.vx = 0;
    chainPlayer.vy = 0;
    const camCorner = cam.step({
      mode: 'fourTeams',
      player: chainPlayer,
      balls: bountyRoster,
      baseTransform,
      dt: 0,
    });
    assert(
      camCorner.viewMinX >= -1.2 && camCorner.viewMinY >= -1.2,
      '大地图镜头在四角边墙处应自动钳制，防止拍到大片场外虚空',
    );

    assert(
      helpLines('fourTeams')[4] === HELP_FOUR_TEAMS_LINE &&
        helpLines('bounty8')[4] === HELP_BOUNTY8_LINE,
      '玩法说明卡应包含四军争霸与八骑赏金规则文案',
    );

    const host = document.createElement('div');
    host.style.width = '956px';
    host.style.height = '440px';
    document.body.appendChild(host);
    try {
      const radar = createBattleRadarHud(host);
      // 放置一名视野外敌骑以触发屏边来袭预警箭头
      bountyRoster[3].inPlay = true;
      bountyRoster[3].x = camCorner.viewMaxX + 9;
      bountyRoster[3].y = 14;
      const activeSnap = createMatchSession(bountyRoster, {
        mode: 'bounty8',
        countdownSec: 0,
      }).snapshot();
      radar.sync(activeSnap, bountyRoster, chainPlayer, camCorner, true);
      assert(
        host.querySelector('.battleRadarHud.isOn') !== null &&
          host.querySelectorAll('.battleThreatArrow.isOn').length >= 1,
        '大地图局内应显示左上雷达小地图并点亮视野外敌骑屏边来袭箭头',
      );
      radar.sync(activeSnap, bountyRoster, chainPlayer, camCorner, false);
      assert(
        host.querySelector('.battleRadarHud.isOn') === null,
        '隐藏态或经典 2v2 模式下雷达小地图应收起',
      );

      const hud = createMatchHud(host);
      hud.sync(activeSnap, bountyRoster, chainPlayer.id);
      assert(
        host.querySelector('.matchHudStandings.isOn') !== null &&
          host.querySelectorAll('.matchHudRankChip').length === 4,
        '大地图顶中 HUD 应展示实时前 4 名积分/赏金芯片条',
      );

      const rp = createResultPanel(host, () => {});
      rp.sync(bountyEnd, { rank: podiumSettle });
      assert(
        (host.querySelector('.resultPanelTitle')?.textContent ?? '').includes('魁首'),
        '八骑赏金第 1 名结算标题应显示赏金魁首',
      );

      const mm = createMatchmakingOverlay(host);
      mm.start({
        modeChoice: 'fourTeams',
        playerHero: 'hook',
        playerTrophies: 200,
        playerTitle: '橡木骑士',
        onReady: () => {},
        queueMs: 5000,
        versusMs: 5000,
      });
      assert(
        host.querySelectorAll('.mmSlotPip').length === 8,
        '大地图匹配队列应展示 8 骑槽位进度',
      );
      mm.dispose();
      radar.dispose();
    } finally {
      host.remove();
    }
  } finally {
    resetMatchFieldFx();
    setLargeArenaEnabled(false);
  }
}
