import { HERO_IDS } from '../heroes/heroIds';
import { createRingTiltView } from '../render/ringTiltView';
import { HELP_RING_TILT_LINE, helpLines } from '../ui/helpCard';
import { applyCollisionCombat } from './collisionDamage';
import { SPEAR_TIP_DIST } from './constants';
import { applyHardCc } from './hardCc';
import { applyHpLoss } from './hpLoss';
import {
  isLargeMapMode,
  isMatchModeId,
  isNonCombatMode,
  isRingTiltMode,
  MATCH_MODE_LABEL,
  modeRiderCount,
} from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { notifyNonCombatSkillCast } from './nonCombatHooks';
import { createRingTiltController } from './ringTilt';
import { RING_TILT_PLAY_SEC } from './ringTiltShared';
import { createSimpleBot } from './simpleBot';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`verifyRingTilt: ${message}`);
  }
}

/** 疾驰挑金环（4 骑非战斗技巧竞分）全链路自检：零伤、枪尖正向穿环、心眼完美、侧滑甩枪、逆向轻晃、9 英雄抢环技能、AI 寻环与休闲不扣杯结算。 */
export function verifyRingTilt(): void {
  // 1. 模式注册元数据
  assert(
    isMatchModeId('ringTilt') &&
      isRingTiltMode('ringTilt') &&
      isNonCombatMode('ringTilt') &&
      !isLargeMapMode('ringTilt') &&
      modeRiderCount('ringTilt') === 4 &&
      MATCH_MODE_LABEL.ringTilt === '疾驰挑金环',
    '模式元数据与非战斗标识应正确注册',
  );

  // 2. 大厅即刻解锁 + 休闲不扣杯 + 个人纪录
  const meta = createMetaStore(memoryMetaStorage());
  assert(meta.isPvpChoiceUnlocked('ringTilt'), '疾驰挑金环应默认即刻解锁');
  meta.gmAdjustTrophies(600);
  const cupsBefore = meta.getState().trophies;
  const lossRes = meta.recordMatch({
    matchId: 'rt-casual-4th',
    mode: 'ringTilt',
    hero: 'arc',
    winner: 'blue',
    playerTeam: 'red',
    placement: 4,
    practice: false,
    scoreText: '第4名 (320分)',
  });
  assert(
    lossRes.settled &&
      lossRes.outcome === 'loss' &&
      lossRes.trophy.delta === 0 &&
      meta.getState().trophies === cupsBefore,
    '疾驰挑金环第 4 名也不应扣荣耀杯',
  );
  const winRes = meta.recordMatch({
    matchId: 'rt-casual-1st',
    mode: 'ringTilt',
    hero: 'arc',
    winner: 'red',
    playerTeam: 'red',
    placement: 1,
    practice: false,
    scoreText: '第1名 (2400分)',
    highFeat: true,
    featReason: '皇家挑金环夺魁',
  });
  assert(
    winRes.settled &&
      winRes.outcome === 'win' &&
      winRes.trophy.delta === 0 &&
      winRes.crownEarned === 1 &&
      Boolean(winRes.lootDraft),
    '疾驰挑金环前 2 名应判胜、发皇冠与翻牌且不扣荣耀杯',
  );
  const recSave = meta.recordRingTiltRun({ score: 2400, maxStreak: 8, rank: 1, hero: 'arc' });
  assert(
    recSave.isNewBestScore &&
      meta.getRingTiltRecord().bestScore === 2400 &&
      meta.getRingTiltRecord().championships === 1 &&
      meta.getRingTiltRecord().wins === 1,
    '疾驰挑金环最高分与夺魁数应持久保存',
  );

  // 3. 4 骑阵容 + 零伤害与零眩晕保护
  const roster = createRosterForMode('ringTilt', { player: 'hook' });
  assert(roster.length === 4, '疾驰挑金环应生成 4 骑');
  const p = roster[0]!;
  const rival = roster[1]!;
  const ctrl = createRingTiltController(() => 0.42);
  ctrl.reset(roster);

  const pHp = p.hp;
  assert(applyHpLoss(p, 80) === 0 && p.hp === pHp, '疾驰挑金环必须零掉血');
  assert(applyHardCc(p, 1.5, 1) === 0 && p.stunRemain === 0, '疾驰挑金环不应硬控眩晕');
  p.vx = 7.5;
  rival.vx = -7.5;
  p.x = 18;
  p.y = 10;
  rival.x = 19.8;
  rival.y = 10;
  const colHits = applyCollisionCombat(p, rival, 1, 0, 15);
  assert(colHits.length === 0 && p.hp === pHp && rival.hp === rival.maxHp, '骑士相撞必须零伤害');

  // 4. 逆向穿环轻晃（不得分） vs 正向心眼完美挑穿 vs 侧滑甩枪绝技
  const snap0 = ctrl.snapshot(roster);
  const oneWayRing = snap0.rings.find((r) => !r.bidirectional)!;
  assert(Boolean(oneWayRing), '开局应存在单向彩环');

  // 先测试逆向冲穿：背对箭头靠近，彩环应轻晃但不得分
  p.x = oneWayRing.x + oneWayRing.dirX * (SPEAR_TIP_DIST - 0.1);
  p.y = oneWayRing.y + oneWayRing.dirY * (SPEAR_TIP_DIST - 0.1);
  p.facingX = -oneWayRing.dirX;
  p.facingY = -oneWayRing.dirY;
  p.aimX = -oneWayRing.dirX;
  p.aimY = -oneWayRing.dirY;
  p.hasAim = true;
  p.vx = -oneWayRing.dirX * 6.0;
  p.vy = -oneWayRing.dirY * 6.0;
  ctrl.tick(0.05, 85, 5, roster);
  const afterBack = ctrl.snapshot(roster);
  assert(afterBack.playerScore === 0, '逆向冲穿单向彩环不应得分');

  // 正向心眼完美挑穿：枪尖精确对准环心与箭头同向
  const ringForBull = afterBack.rings.find((r) => !r.bidirectional)!;
  p.x = ringForBull.x - ringForBull.dirX * SPEAR_TIP_DIST;
  p.y = ringForBull.y - ringForBull.dirY * SPEAR_TIP_DIST;
  p.facingX = ringForBull.dirX;
  p.facingY = ringForBull.dirY;
  p.aimX = ringForBull.dirX;
  p.aimY = ringForBull.dirY;
  p.hasAim = true;
  p.vx = ringForBull.dirX * 6.2;
  p.vy = ringForBull.dirY * 6.2;
  ctrl.tick(0.05, 84, 6, roster);
  const afterBull = ctrl.snapshot(roster);
  assert(
    afterBull.playerScore >= 150 && afterBull.playerBullseyes >= 1,
    '正向对心挑穿应触发心眼完美加分与计数',
  );

  // 侧滑甩枪绝技：马体速度方向与枪尖朝向夹角 55°
  const ringForDrift = afterBull.rings[0]!;
  p.x = ringForDrift.x - ringForDrift.dirX * SPEAR_TIP_DIST;
  p.y = ringForDrift.y - ringForDrift.dirY * SPEAR_TIP_DIST;
  p.aimX = ringForDrift.dirX;
  p.aimY = ringForDrift.dirY;
  p.facingX = ringForDrift.dirX;
  p.facingY = ringForDrift.dirY;
  p.hasAim = true;
  const driftAng = Math.atan2(ringForDrift.dirY, ringForDrift.dirX) + (55 * Math.PI) / 180;
  p.vx = Math.cos(driftAng) * 5.8;
  p.vy = Math.sin(driftAng) * 5.8;
  ctrl.tick(0.05, 83, 7, roster);
  const afterDrift = ctrl.snapshot(roster);
  assert(
    afterDrift.playerDriftTilts >= 1 && afterDrift.playerScore > afterBull.playerScore,
    '侧滑甩枪挑穿应触发侧滑绝技奖励',
  );

  // 5. 皇家金环预告 + 庆典高潮触发
  ctrl.tick(0.05, 79, 10.5, roster);
  const warnSnap = ctrl.snapshot(roster);
  assert(Boolean(warnSnap.royalWarn), '达到间隔后应触发皇家金环 2 秒降临预告');
  ctrl.tick(2.1, 20, 70, roster);
  const finaleSnap = ctrl.snapshot(roster);
  assert(finaleSnap.finaleActive, '剩余 ≤25 秒应进入庆典高潮');

  // 6. 9 位英雄全技能抢环零伤害验证
  for (const hero of HERO_IDS) {
    p.hero = hero;
    for (const slot of [1, 2, 3, 4, 5] as const) {
      notifyNonCombatSkillCast({ caster: p, slot, aimX: 1, aimY: 0, roster });
    }
    ctrl.tick(0.05, 18, 72, roster);
  }
  assert(roster.every((b) => b.hp === b.maxHp), '9 位英雄全技能交互后所有骑士必须保持满血零伤');

  // 7. MatchSession + AI 寻环 + 视图 + 帮助卡
  const aiRoster = createRosterForMode('ringTilt', { player: 'gale' });
  const session = createMatchSession(aiRoster, {
    mode: 'ringTilt',
    countdownSec: 0,
    playSec: RING_TILT_PLAY_SEC,
    random: () => 0.3,
  });
  const bot = createSimpleBot(aiRoster[1]!, { random: () => 0.4 });
  for (let i = 0; i < 6; i += 1) {
    const ctx = session.ringTiltBotContext();
    assert(Boolean(ctx) && ctx!.rings.length >= 5, 'ringTiltBotContext 应提供实时彩环列表');
    bot.tick(0.05, aiRoster, 'playing', 0, false, { ringTilt: ctx });
    session.tick(0.05, []);
  }
  const liveSnap = session.snapshot();
  const view = createRingTiltView();
  view.sync(liveSnap.ringTilt ?? null, aiRoster, 0.016);
  view.clear();
  assert(helpLines('ringTilt')[4] === HELP_RING_TILT_LINE, 'helpLines 应返回疾驰挑金环说明');
}
