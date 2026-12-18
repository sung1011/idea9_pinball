import { HERO_IDS } from '../heroes/heroIds';
import { createPinballTableView } from '../render/pinballTableView';
import { HELP_ROYAL_PINBALL_LINE, helpLines } from '../ui/helpCard';
import { applyCollisionCombat } from './collisionDamage';
import { applyHardCc } from './hardCc';
import { applyHpLoss } from './hpLoss';
import {
  isEntertainmentMode,
  isLargeMapMode,
  isMatchModeId,
  isRoyalPinballMode,
  MATCH_MODE_LABEL,
  modeRiderCount,
} from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { notifyNonCombatSkillCast } from './nonCombatHooks';
import { createRoyalPinballController } from './royalPinball';
import {
  PINBALL_BANK_CLEAR_TIME_BONUS,
  PINBALL_FINE_TUNE_SEC,
  PINBALL_KILL_BONUS_SCORE,
  PINBALL_PLAY_SEC,
  PINBALL_REVIVE_DELAY_SEC,
  pinballGradeForScore,
  pinballLayoutIndexForSeed,
} from './royalPinballShared';
import { createSimpleBot } from './simpleBot';
import { setPinballTableWallEnabled } from './wallBounce';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`verifyRoyalPinball: ${message}`);
  }
}

/** 圣殿弹珠台（4 骑娱乐弹珠乱斗）全链路自检：可伤血互坑、3s 快返场掠分、金钟领鸣、翻牌清组续时、Fever 双球、9 英雄技能联动、弹珠 AI 与娱乐不扣杯结算。 */
export function verifyRoyalPinball(): void {
  // 1. 模式注册元数据
  assert(
    isMatchModeId('royalPinball') &&
      isRoyalPinballMode('royalPinball') &&
      isEntertainmentMode('royalPinball') &&
      !isLargeMapMode('royalPinball') &&
      modeRiderCount('royalPinball') === 4 &&
      MATCH_MODE_LABEL.royalPinball === '圣殿弹珠台',
    '模式元数据、4 骑阵容与娱乐玩法标识应正确注册',
  );
  assert(
    pinballGradeForScore(26000) === 'S+' &&
      pinballGradeForScore(17000) === 'S' &&
      pinballGradeForScore(11000) === 'A' &&
      pinballGradeForScore(5500) === 'B' &&
      pinballGradeForScore(1200) === 'C',
    '弹珠评级门槛 S+/S/A/B/C 应准确',
  );
  assert(
    [0, 1, 2].includes(pinballLayoutIndexForSeed('2026-12-18')),
    '每日台面种子应稳定映射到 0/1/2 阵型',
  );

  // 2. 大厅即刻解锁 + 休闲不扣荣耀杯 + 个人纪录/幽灵车持久化
  const meta = createMetaStore(memoryMetaStorage());
  assert(meta.isPvpChoiceUnlocked('royalPinball'), '圣殿弹珠台应默认即刻解锁');
  // 先升到白银以上段位（确保哪怕低分也不扣杯）
  meta.gmAdjustTrophies(500);
  const cupsBefore = meta.getState().trophies;
  const casualLow = meta.recordMatch({
    matchId: 'pb-casual-low',
    mode: 'royalPinball',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 4,
    practice: false,
    scoreText: '第4名 · 2,000分 (C)',
  });
  assert(
    casualLow.settled &&
      casualLow.outcome === 'loss' &&
      casualLow.trophy.delta === 0 &&
      meta.getState().trophies === cupsBefore &&
      casualLow.note.includes('不扣荣耀杯'),
    '娱乐弹珠模式后两名不应扣荣耀杯',
  );
  const casualHigh = meta.recordMatch({
    matchId: 'pb-casual-high',
    mode: 'royalPinball',
    hero: 'gale',
    winner: 'red',
    playerTeam: 'red',
    placement: 1,
    practice: false,
    scoreText: '第1名 · 18,500分 (S)',
    highFeat: true,
    featReason: '弹珠夺魁 · S 级',
  });
  assert(
    casualHigh.settled &&
      casualHigh.outcome === 'win' &&
      casualHigh.trophy.delta === 0 &&
      casualHigh.crownEarned === 1 &&
      Boolean(casualHigh.lootDraft),
    '娱乐弹珠模式前 2 名应判胜、照常发皇冠与战利品翻牌且不扣杯',
  );
  const recSave = meta.recordPinballRun({
    score: 18500,
    maxCombo: 28,
    hero: 'gale',
    seedKey: '2026-12-18',
    ghost: [
      [0, 72, 100, 0],
      [10, 142, 60, -25],
    ],
  });
  assert(
    recSave.isNewBestScore &&
      recSave.isNewDailyBest &&
      meta.getPinballRecord().bestScore === 18500 &&
      meta.getPinballRecord().bestGrade === 'S' &&
      meta.getPinballRecord().bestGhost.length === 2,
    '弹珠个人最高分、评级、每日最佳与幽灵车应持久保存',
  );

  // 3. 4 骑阵容 + 开放战斗伤血 + 短控上限 0.55s + 台面机关联动
  const roster = createRosterForMode('royalPinball', { player: 'hook' });
  assert(roster.length === 4, '圣殿弹珠台应生成 4 名竞争骑士');
  const player = roster[0]!;
  const rival = roster[1]!;
  const ctrl = createRoyalPinballController(() => 0.37);
  ctrl.reset(roster, { seedKey: '2026-12-18' });

  // 开放伤血与短硬控上限验证
  const hpBefore = player.hp;
  const lost = applyHpLoss(player, 40);
  assert(lost > 0 && player.hp < hpBefore, '圣殿弹珠台应允许正常掉血');
  player.hp = player.maxHp;
  const ccApplied = applyHardCc(player, 2.0, 1);
  assert(ccApplied > 0 && ccApplied <= 0.56 && player.stunRemain <= 0.56, '圣殿弹珠台硬控应生效且上限钳制在 0.55s');
  player.stunRemain = 0;

  // 骑士互撞可触发正常普攻掉血
  player.x = 18;
  player.y = 10;
  player.vx = 7.2;
  player.vy = 0;
  player.facingX = 1;
  player.facingY = 0;
  rival.x = 19.6;
  rival.y = 10;
  rival.vx = -6.5;
  rival.vy = 0;
  rival.facingX = -1;
  rival.facingY = 0;
  const colHits = applyCollisionCombat(player, rival, 1, 0, 13.7);
  assert(colHits.length > 0 && (player.hp < player.maxHp || rival.hp < rival.maxHp), '弹珠台 4 骑互撞应可正常伤血');
  player.hp = player.maxHp;
  rival.hp = rival.maxHp;

  const s0 = ctrl.snapshot(0, roster);
  assert(
    s0.bumpers.length === 5 && s0.targets.length === 9 && s0.ramps.length === 2 && s0.riders.length === 4,
    '台面应包含 5 座金钟、9 块翻牌靶、2 条加速轨与 4 骑实时榜',
  );

  // 撞击领鸣金钟：高弹速 + 0.40s 强拧 + 得分 + 领鸣跳移
  const lead0 = s0.bumpers.find((b) => b.isLead)!;
  player.x = lead0.x - 1.2;
  player.y = lead0.y;
  player.vx = 5.0;
  player.vy = 0;
  ctrl.tick(0.05, 0.5, roster, []);
  const sAfterBell = ctrl.snapshot(0.5, roster);
  assert(
    sAfterBell.score >= 250 &&
      sAfterBell.combo >= 1 &&
      player.fineTuneRemain >= PINBALL_FINE_TUNE_SEC - 0.05 &&
      Math.hypot(player.vx, player.vy) >= 6.7,
    '撞击领鸣金钟应加分、续连击、给强拧窗并弹性提速',
  );

  // 击倒同一组全部 3 块翻牌靶 -> 清组奖励 +4s 续时
  const bank0Targets = sAfterBell.targets.filter((t) => t.bankIndex === 0);
  let totalExtraTime = 0;
  for (let i = 0; i < bank0Targets.length; i += 1) {
    const t = bank0Targets[i]!;
    player.x = t.x;
    player.y = t.y;
    const out = ctrl.tick(0.05, 1.0 + i * 0.2, roster, []);
    totalExtraTime += out.extraTimeSec;
  }
  const sAfterBank = ctrl.snapshot(2.0, roster);
  assert(
    sAfterBank.bankClears >= 1 && totalExtraTime === PINBALL_BANK_CLEAR_TIME_BONUS,
    '清空整组翻牌靶应触发清组计数与 +4s 续时',
  );

  // 击破对手掠分 (+400) + 3 秒快返场 + 回血 + Fever 充能
  player.hp = player.maxHp - 80;
  const scoreBeforeKo = ctrl.snapshot(2.1, roster).score;
  const koOut = ctrl.handleKnockout(rival, player, roster);
  const scoreAfterKo = ctrl.snapshot(2.1, roster).score;
  assert(
    koOut.delaySec === PINBALL_REVIVE_DELAY_SEC &&
      koOut.killerBonus === PINBALL_KILL_BONUS_SCORE &&
      koOut.killerHealed > 0 &&
      scoreAfterKo === scoreBeforeKo + PINBALL_KILL_BONUS_SCORE,
    '弹珠台击破对手应触发 3 秒快返场、+400 掠分与击破回血',
  );

  // 连续触发 9 位英雄所有主动技与必杀（验证解耦 nonCombatNoDamage 后技能联动依然生效并推动 Fever 与 Multiball）
  let tSec = 3.0;
  for (const hero of HERO_IDS) {
    player.hero = hero;
    for (const slot of [1, 2, 3, 4, 5] as const) {
      notifyNonCombatSkillCast({ caster: player, slot, aimX: 1, aimY: 0, roster });
      tSec += 0.08;
      ctrl.tick(0.08, tSec, roster, []);
    }
  }
  const sAfterSkills = ctrl.snapshot(tSec, roster);
  assert(
    sAfterSkills.score > scoreAfterKo && (sAfterSkills.feverActive || sAfterSkills.feverCount >= 1),
    '9 英雄技能连续联动应大幅刷分并触发 FEVER 皇家狂热',
  );
  assert(sAfterSkills.multiball.active || sAfterSkills.feverCount >= 1, 'FEVER 期间应召出白银副弹珠');

  // 4. MatchSession 集成 + 3s 击破返场 + 弹珠 AI + 渲染视图 + 帮助卡
  const sessionRoster = createRosterForMode('royalPinball', { player: 'mirror' });
  const session = createMatchSession(sessionRoster, {
    mode: 'royalPinball',
    countdownSec: 0,
    playSec: PINBALL_PLAY_SEC,
    random: () => 0.25,
  });
  session.setPinballBestGhost([
    [0, 72, 100, 0],
    [10, 140, 100, 0],
  ]);
  const bot = createSimpleBot(sessionRoster[1]!, { random: () => 0.4 });
  for (let i = 0; i < 6; i += 1) {
    const pbCtx = session.royalPinballBotContext();
    assert(Boolean(pbCtx) && pbCtx!.bumpers.length === 5, 'royalPinballBotContext 应提供金钟/翻牌/坡道给弹珠 AI');
    bot.tick(0.05, sessionRoster, 'playing', 0, false, { royalPinball: pbCtx });
    session.tick(0.05, [], [], [sessionRoster[0]!.id]);
  }
  // 验证 MatchSession 真实击破触发 3 秒快返场而非 8 秒复活
  const targetBot = sessionRoster[1]!;
  targetBot.hp = 0;
  session.tick(0.05, [
    {
      sourceId: sessionRoster[0]!.id,
      victimId: targetBot.id,
      sourceLabel: sessionRoster[0]!.label,
      victimLabel: targetBot.label,
      damage: 80,
      knockback: 4,
      relSpeed: 8,
      threshold: 0,
      hitKind: 'basic',
    },
  ]);
  const liveSnap = session.snapshot();
  assert(
    Boolean(liveSnap.royalPinball) &&
      Boolean(liveSnap.royalPinball!.ghostPose?.active) &&
      !targetBot.inPlay &&
      (liveSnap.respawns[targetBot.id] ?? 0) > 2.5 &&
      (liveSnap.respawns[targetBot.id] ?? 9) <= 3.1,
    'MatchSession 应输出 royalPinball 快照、幽灵车位姿并按 3 秒快返场结算击破',
  );

  const view = createPinballTableView();
  view.sync(liveSnap.royalPinball ?? null, sessionRoster, 0.016);
  view.clear();
  assert(helpLines('royalPinball')[4] === HELP_ROYAL_PINBALL_LINE, 'helpLines 应返回圣殿弹珠台说明');

  // 清理全局墙态以免影响后续自检
  setPinballTableWallEnabled(false);
}
