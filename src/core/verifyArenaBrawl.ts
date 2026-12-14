import {
  ARENA_BRAWL_KILL_LIMIT,
  ARENA_BRAWL_MATCH_POINT,
  ARENA_BRAWL_MEGA_CD_REFUND,
  ARENA_BRAWL_MEGA_ULT,
  ARENA_BRAWL_PITS,
  ARENA_BRAWL_PLAY_SEC,
  ARENA_BRAWL_RESPAWN_MIN_ULT,
  ARENA_BRAWL_RESPAWN_SEC,
  ARENA_BRAWL_ROOKIE_ENEMY_HEROES,
  arenaBrawlBotTuning,
  pickArenaBrawlRookieEnemyHero,
  resolveArenaBrawlTier,
} from './arenaBrawl';
import { applyHpLoss } from './hpLoss';
import { isArenaBrawlMode, MATCH_MODE_LABEL } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createSkillCaster } from './skillCaster';
import { createArenaView } from '../render/arenaView';
import { createFieldOverlay } from '../render/fieldOverlay';
import { createHelpCard, helpLines, HELP_ARENA_BRAWL_LINE } from '../ui/helpCard';
import { createMatchHud } from '../ui/matchHud';
import { createResultPanel } from '../ui/resultPanel';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(`[verifyArenaBrawl] ${msg}`);
  }
}

export function verifyArenaBrawl(): void {
  assert(
    isArenaBrawlMode('arenaBrawl') &&
      MATCH_MODE_LABEL.arenaBrawl === '破阵擂台' &&
      ARENA_BRAWL_KILL_LIMIT === 6 &&
      ARENA_BRAWL_MATCH_POINT === 5 &&
      ARENA_BRAWL_RESPAWN_SEC === 3 &&
      ARENA_BRAWL_PLAY_SEC === 105 &&
      ARENA_BRAWL_PITS.length === 4,
    '破阵擂台基础常量与 4 处烈焰熔坑配置应准确',
  );

  // 1) 无敌方受击时误触火盆边缘：弹性灼退保护新手不误自杀；被敌方受击/推入火盆：立即地形绝杀 +1 分并奖励怒气
  const balls = createRosterForMode('arenaBrawl', { player: 'hook' });
  const session = createMatchSession(balls, { mode: 'arenaBrawl', countdownSec: 0 });
  const red1 = balls.find((b) => b.team === 'red' && b.teamSlot === 1)!;
  const blue1 = balls.find((b) => b.team === 'blue' && b.teamSlot === 1)!;
  red1.invincibleRemain = 0;
  blue1.invincibleRemain = 0;

  // 新手低速无受击误触北侧火盆 -> 弹性灼退不死
  const pit0 = ARENA_BRAWL_PITS[0]!;
  red1.x = pit0.x;
  red1.y = pit0.y;
  red1.vx = 1.5;
  red1.vy = -1.2;
  const hpBeforeWander = red1.hp;
  session.tick(0.05, []);
  assert(
    red1.inPlay &&
      red1.hp > 0 &&
      red1.hp < hpBeforeWander &&
      red1.vy >= 6.0 &&
      session.snapshot().blueKills === 0,
    '破阵擂台：未被敌骑攻击时低速误触熔坑应触发弹性灼退而非误自杀',
  );

  // 红方命中蓝方并将其推入熔坑 -> 立即满血地形绝杀 +1 分、3s 极速复活倒计时、红方获额外必杀能量与金豆爆落
  red1.x = pit0.x;
  red1.y = pit0.y + 4.2;
  red1.ultEnergy = 10;
  blue1.hp = blue1.maxHp;
  blue1.x = pit0.x;
  blue1.y = pit0.y + 0.2;
  blue1.vx = 0;
  blue1.vy = -4;
  applyHpLoss(blue1, 22);
  session.tick(0.05, [
    {
      victimId: blue1.id,
      sourceId: red1.id,
      victimLabel: blue1.label,
      sourceLabel: red1.label,
      damage: 22,
      knockback: 12,
      relSpeed: 10,
      threshold: 0,
      hitKind: 'skill',
    },
  ]);
  const snapAfterPit = session.snapshot();
  const floats = session.takeBountyFloats();
  assert(
    !blue1.inPlay &&
      snapAfterPit.redKills === 1 &&
      snapAfterPit.redScore === 1 &&
      Math.abs((snapAfterPit.respawns[blue1.id] ?? 0) - (ARENA_BRAWL_RESPAWN_SEC - 0.05)) < 0.1 &&
      red1.ultEnergy >= 34 &&
      (snapAfterPit.arenaBrawl?.orbs.length ?? 0) >= 2 &&
      (snapAfterPit.arenaBrawl?.bursts.length ?? 0) >= 1 &&
      floats.some((f) => f.text.includes('破擂绝杀')),
    '破阵擂台：将受击敌骑推入烈焰熔坑应触发满血地形绝杀 +1 分、3 秒快返场倒计时与金豆爆落',
  );

  // 推进 3.1 秒后蓝骑极速复活，且复活自带保底怒气 >= 32
  session.tick(3.1, []);
  assert(
    blue1.inPlay && blue1.ultEnergy >= ARENA_BRAWL_RESPAWN_MIN_ULT,
    `破阵擂台：3 秒后应完成极速复活且携带至少 ${ARENA_BRAWL_RESPAWN_MIN_ULT} 必杀能量，实际 ${blue1.ultEnergy}`,
  );

  // 2) 中央「战意大金球」刷新与拾取：+38 怒气 + 全技能冷却缩减 3 秒
  const caster = createSkillCaster('hook');
  // 让钩刺施放 3 技能【盾冲】（CD=10s）进入冷却
  red1.x = 12;
  red1.y = 10;
  red1.invincibleRemain = 0;
  caster.handleInput(
    red1,
    {
      aimX: 1,
      aimY: 0,
      hasAim: true,
      steerAim: false,
      skillPress: 3,
      confirmRelease: false,
      cancelAim: false,
    },
    balls,
  );
  caster.handleInput(
    red1,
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
  for (let i = 0; i < 18; i += 1) {
    caster.tick(red1, 0.05, balls);
    caster.afterPhysics(red1, 0.05, balls, false);
  }
  const cdBeforeOrb = caster.getCds()[2];
  assert(cdBeforeOrb > 6.5, `盾冲释放后应处于长冷却中，实际 ${cdBeforeOrb}`);

  const megaOrb = session.snapshot().arenaBrawl?.orbs.find((o) => o.kind === 'mega');
  assert(Boolean(megaOrb), '开战超过 1.6s 后擂台中轴应自动刷出战意大金球');
  red1.ultEnergy = 20;
  red1.hp = Math.max(80, red1.maxHp - 60);
  const hpBeforeOrb = red1.hp;
  red1.x = megaOrb!.x;
  red1.y = megaOrb!.y;
  session.tick(0.05, []);
  caster.tick(red1, 0.01, balls);
  const cdAfterOrb = caster.getCds()[2];
  assert(
    red1.ultEnergy >= 20 + ARENA_BRAWL_MEGA_ULT &&
      red1.hp > hpBeforeOrb &&
      red1.potionSpeedRemain > 1.5 &&
      cdBeforeOrb - cdAfterOrb >= ARENA_BRAWL_MEGA_CD_REFUND - 0.15,
    `拾取战意大金球应获得 +${ARENA_BRAWL_MEGA_ULT} 怒气、回血加速并缩减 ${ARENA_BRAWL_MEGA_CD_REFUND}s 技能冷却 (cd: ${cdBeforeOrb} -> ${cdAfterOrb})`,
  );

  // 3) 5 杀进入赛点，6 杀立即获胜，且渲染/HUD/说明卡/结算面板正常工作
  session.debugAddScore('red', 4);
  assert(
    session.snapshot().phase === 'playing' &&
      session.snapshot().redKills === 5 &&
      session.snapshot().matchPoint === true,
    '破阵擂台：达到 5 杀应点亮赛点提示',
  );
  session.debugAddScore('red', 1);
  const winSnap = session.snapshot();
  assert(
    winSnap.phase === 'result' &&
      winSnap.winner === 'red' &&
      winSnap.redKills === 6 &&
      winSnap.finishReason === '先夺6杀',
    `破阵擂台：达到 6 杀应立即获胜并结算先夺6杀，实际 phase=${winSnap.phase}, reason=${winSnap.finishReason}`,
  );

  assert(helpLines('arenaBrawl')[4] === HELP_ARENA_BRAWL_LINE, '说明卡应包含破阵擂台专属说明行');
  const arenaView = createArenaView();
  arenaView.syncMode('arenaBrawl');
  const overlay = createFieldOverlay();
  overlay.sync(balls, { arenaBrawl: winSnap.arenaBrawl });

  const host = document.createElement('div');
  document.body.appendChild(host);
  try {
    const hud = createMatchHud(host);
    hud.sync(winSnap, balls, red1.id);
    assert(
      host.querySelector('.matchHudRed .matchHudScoreVal')?.textContent === '6',
      '破阵擂台顶栏比分应直接显示击破得分 6',
    );
    const help = createHelpCard(host);
    help.setMode('arenaBrawl');
    const result = createResultPanel(host, () => {});
    result.sync(winSnap, null);
    assert(
      (host.querySelector('.resultPanel')?.textContent ?? '').includes('先夺6杀'),
      '破阵擂台结算面板应展示先夺6杀与击杀比分',
    );
  } finally {
    host.remove();
  }

  // 4) 新手友好性专项自检：自冲加速擦边不自杀、新手保护梯度、见习敌方英雄池、高血轻擦熔坑不秒杀
  assert(
    resolveArenaBrawlTier({ mode: 'arenaBrawl', trophies: 0, wins: 0 }) === 'rookie' &&
      resolveArenaBrawlTier({ mode: 'arenaBrawl', trophies: 100, wins: 1 }) === 'rookie' &&
      resolveArenaBrawlTier({ mode: 'arenaBrawl', trophies: 100, wins: 2 }) === 'meadow' &&
      resolveArenaBrawlTier({ mode: 'arenaBrawl', trophies: 180, wins: 4 }) === 'oak' &&
      resolveArenaBrawlTier({ mode: 'arenaBrawl', trophies: 350, wins: 0 }) === 'standard' &&
      resolveArenaBrawlTier({ mode: 'eightKill', trophies: 0, wins: 0 }) === 'standard',
    '破阵擂台：新手梯度应按 rookie -> meadow -> oak -> standard 平滑递进且不影响其他玩法',
  );
  const rookieEnemy = arenaBrawlBotTuning('rookie', 'enemy');
  const rookieAlly = arenaBrawlBotTuning('rookie', 'ally');
  const stdEnemy = arenaBrawlBotTuning('standard', 'enemy');
  assert(
    rookieEnemy.maxHp < 300 &&
      rookieEnemy.damageScale < 0.75 &&
      rookieEnemy.speedCapScale < 0.85 &&
      rookieEnemy.behavior?.focusLowHp === false &&
      rookieAlly.maxHp > rookieEnemy.maxHp &&
      stdEnemy.maxHp === 300 &&
      stdEnemy.damageScale === 1 &&
      stdEnemy.behavior === null,
    '破阵擂台：新手阶段敌骑应温和降压且标准段位完全对称还原',
  );
  for (let i = 0; i < 8; i += 1) {
    const h = pickArenaBrawlRookieEnemyHero(() => i / 8);
    assert(
      ARENA_BRAWL_ROOKIE_ENEMY_HEROES.includes(h),
      `破阵擂台：见习敌方英雄池仅应选出易读骑士，实际 ${h}`,
    );
  }

  // 玩家开启自身位移/金球超速（allowOverCap=true, spd>=10）且未被敌骑攻击时擦过熔坑 -> 灼退不自杀
  const safeBalls = createRosterForMode('arenaBrawl', { player: 'hook' });
  const rookieSess = createMatchSession(safeBalls, {
    mode: 'arenaBrawl',
    countdownSec: 0,
    arenaBrawlRookieTier: 'rookie',
  });
  const rPlayer = safeBalls.find((b) => b.team === 'red' && b.teamSlot === 1)!;
  const bEnemy = safeBalls.find((b) => b.team === 'blue' && b.teamSlot === 1)!;
  rPlayer.invincibleRemain = 0;
  bEnemy.invincibleRemain = 0;
  rPlayer.x = pit0.x;
  rPlayer.y = pit0.y;
  rPlayer.vx = 0;
  rPlayer.vy = -10.5;
  rPlayer.allowOverCap = true;
  rookieSess.tick(0.05, []);
  assert(
    rPlayer.inPlay && rPlayer.hp > 0 && rookieSess.snapshot().blueKills === 0,
    '破阵擂台：玩家自身技能冲刺/金球超速误触熔坑不得触发地形自杀并送敌分',
  );

  // 新手保护态下，满血玩家被轻擦后未受控场踩到熔坑边缘应触发灼退而非直接满血秒杀
  rookieSess.tick(0.8, []);
  rPlayer.hp = rPlayer.maxHp;
  rPlayer.x = pit0.x;
  rPlayer.y = pit0.y;
  rPlayer.vx = 0;
  rPlayer.vy = -4;
  rPlayer.stunRemain = 0;
  applyHpLoss(rPlayer, 18);
  rookieSess.tick(0.05, [
    {
      victimId: rPlayer.id,
      sourceId: bEnemy.id,
      victimLabel: rPlayer.label,
      sourceLabel: bEnemy.label,
      damage: 18,
      knockback: 4,
      relSpeed: 5,
      threshold: 0,
      hitKind: 'basic',
    },
  ]);
  assert(
    rPlayer.inPlay && rPlayer.hp > 0 && rookieSess.snapshot().blueKills === 0,
    '破阵擂台：新手保护阶段高血玩家未受控场擦到熔坑边缘应灼退保命而非瞬间满血秒杀',
  );
}
