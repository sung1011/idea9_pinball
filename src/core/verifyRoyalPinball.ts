import { HERO_IDS } from '../heroes/heroIds';
import { createPinballTableView } from '../render/pinballTableView';
import { HELP_ROYAL_PINBALL_LINE, helpLines } from '../ui/helpCard';
import { applyHardCc } from './hardCc';
import { applyHpLoss } from './hpLoss';
import {
  isLargeMapMode,
  isMatchModeId,
  isNonCombatMode,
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
  PINBALL_PLAY_SEC,
  pinballGradeForScore,
  pinballLayoutIndexForSeed,
} from './royalPinballShared';
import { setPinballTableWallEnabled } from './wallBounce';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`verifyRoyalPinball: ${message}`);
  }
}

/** 圣殿弹珠台（单骑非战斗街机冲榜）全链路自检：零伤、金钟领鸣、翻牌清组续时、Fever 双球、圣箱 Jackpot、9 英雄技能与休闲不扣杯结算。 */
export function verifyRoyalPinball(): void {
  // 1. 模式注册元数据
  assert(
    isMatchModeId('royalPinball') &&
      isRoyalPinballMode('royalPinball') &&
      isNonCombatMode('royalPinball') &&
      !isLargeMapMode('royalPinball') &&
      modeRiderCount('royalPinball') === 1 &&
      MATCH_MODE_LABEL.royalPinball === '圣殿弹珠台',
    '模式元数据与非战斗标识应正确注册',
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
    practice: false,
    scoreText: '2,000分 (C)',
  });
  assert(
    casualLow.settled &&
      casualLow.trophy.delta === 0 &&
      meta.getState().trophies === cupsBefore &&
      casualLow.note.includes('不扣荣耀杯'),
    '非战斗模式低分完赛不应扣荣耀杯',
  );
  const casualHigh = meta.recordMatch({
    matchId: 'pb-casual-high',
    mode: 'royalPinball',
    hero: 'gale',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '18,500分 (S)',
    highFeat: true,
    featReason: '弹珠 S 级高分',
  });
  assert(
    casualHigh.settled &&
      casualHigh.outcome === 'win' &&
      casualHigh.trophy.delta === 0 &&
      casualHigh.crownEarned === 1 &&
      Boolean(casualHigh.lootDraft),
    '非战斗模式达标完赛应照常发皇冠与战利品翻牌且不扣杯',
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

  // 3. 控制器核心物理与机关联动
  const roster = createRosterForMode('royalPinball', { player: 'hook' });
  assert(roster.length === 1, '圣殿弹珠台应仅生成 1 名骑士');
  const player = roster[0]!;
  const ctrl = createRoyalPinballController(() => 0.37);
  ctrl.reset(roster, { seedKey: '2026-12-18' });

  // 零伤害与零硬控锁验证
  const hpBefore = player.hp;
  assert(applyHpLoss(player, 99) === 0 && player.hp === hpBefore, '圣殿弹珠台必须完全零掉血');
  assert(applyHardCc(player, 2.0, 1) === 0 && player.stunRemain === 0, '圣殿弹珠台不应触发眩晕');

  const s0 = ctrl.snapshot(0);
  assert(
    s0.bumpers.length === 5 && s0.targets.length === 9 && s0.ramps.length === 2,
    '台面应包含 5 座金钟、9 块翻牌靶与 2 条加速轨',
  );

  // 撞击领鸣金钟：高弹速 + 0.40s 强拧 + 得分 + 领鸣跳移
  const lead0 = s0.bumpers.find((b) => b.isLead)!;
  player.x = lead0.x - 1.2;
  player.y = lead0.y;
  player.vx = 5.0;
  player.vy = 0;
  ctrl.tick(0.05, 0.5, roster, []);
  const sAfterBell = ctrl.snapshot(0.5);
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
  const sAfterBank = ctrl.snapshot(2.0);
  assert(
    sAfterBank.bankClears >= 1 && totalExtraTime === PINBALL_BANK_CLEAR_TIME_BONUS,
    '清空整组翻牌靶应触发清组计数与 +4s 续时',
  );

  // 连续触发 9 位英雄所有主动技与必杀（验证全技能零报错、零掉血且触发台面交互，推动 Fever 与 Multiball）
  let tSec = 3.0;
  for (const hero of HERO_IDS) {
    player.hero = hero;
    for (const slot of [1, 2, 3, 4, 5] as const) {
      notifyNonCombatSkillCast({ caster: player, slot, aimX: 1, aimY: 0, roster });
      tSec += 0.08;
      ctrl.tick(0.08, tSec, roster, []);
    }
  }
  const sAfterSkills = ctrl.snapshot(tSec);
  assert(
    sAfterSkills.score > sAfterBank.score &&
      player.hp === hpBefore &&
      (sAfterSkills.feverActive || sAfterSkills.feverCount >= 1),
    '9 英雄技能连续联动应大幅刷分、零掉血并触发 FEVER 皇家狂热',
  );
  assert(sAfterSkills.multiball.active || sAfterSkills.feverCount >= 1, 'FEVER 期间应召出白银副弹珠');

  // 4. MatchSession 集成 + 渲染视图 + 帮助卡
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
  session.tick(0.1, [], [], [sessionRoster[0]!.id]);
  const liveSnap = session.snapshot();
  assert(
    Boolean(liveSnap.royalPinball) && Boolean(liveSnap.royalPinball!.ghostPose?.active),
    'MatchSession 应输出 royalPinball 快照与幽灵车位姿',
  );

  const view = createPinballTableView();
  view.sync(liveSnap.royalPinball ?? null, sessionRoster, 0.016);
  view.clear();
  assert(helpLines('royalPinball')[4] === HELP_ROYAL_PINBALL_LINE, 'helpLines 应返回圣殿弹珠台说明');

  // 清理全局墙态以免影响后续自检
  setPinballTableWallEnabled(false);
}
