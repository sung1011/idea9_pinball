import { createCombatAudio } from '../audio/combatAudio';
import { createBombTagView } from '../render/bombTagView';
import { createHelpCard, HELP_BOMB_TAG_LINE, helpLines } from '../ui/helpCard';
import { createMatchHud } from '../ui/matchHud';
import { createResultPanel } from '../ui/resultPanel';
import { setLargeArenaEnabled } from './arenaBounds';
import { speedCapOf } from './ballBody';
import { createBombTagController } from './bombTag';
import {
  BOMB_TAG_BLAST_RADIUS,
  BOMB_TAG_CARRIER_SPEED_MUL,
  BOMB_TAG_CLUTCH_MIN_FUSE_SEC,
  BOMB_TAG_CLUTCH_ULT_BONUS,
  BOMB_TAG_GRACE_SEC,
  BOMB_TAG_NONLETHAL_HP_RATIO,
  BOMB_TAG_PASS_IMMUNE_SEC,
  BOMB_TAG_PASS_ULT_BONUS,
  BOMB_TAG_SPAWN_RING,
  bombTagSafeRectForEliminated,
} from './bombTagShared';
import { LEFT_PILLAR, MAP_HEIGHT, MAP_WIDTH, RIGHT_PILLAR } from './constants';
import { applyHpLoss } from './hpLoss';
import {
  isBombTagMode,
  isLargeMapMode,
  isMatchModeId,
  MATCH_MODE_LABEL,
  modeRiderCount,
} from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import { stepPhysics } from './physicsStep';
import { resolvePvpDifficultyTier } from './pvpDifficulty';
import { createSimpleBot } from './simpleBot';
import {
  setArenaPillarsEnabled,
  setEightKillPostsEnabled,
  setIronRallyTrackEnabled,
  setRoyalPoloPostsEnabled,
} from './wallBounce';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(`[verifyBombTag] ${msg}`);
  }
}

export function verifyBombTag(): void {
  // 1. 模式注册、默认解锁、同屏 8 骑配置与前 3 胜 / 第 4 平 / 5-8 败结算
  assert(
    isMatchModeId('bombTag') &&
      isBombTagMode('bombTag') &&
      !isLargeMapMode('bombTag') &&
      modeRiderCount('bombTag') === 8 &&
      MATCH_MODE_LABEL.bombTag === '炙弹传劫',
    '炙弹传劫应注册为 8 人同屏紧凑地图 PvP 模式',
  );

  const meta = createMetaStore(memoryMetaStorage());
  assert(
    meta.isPvpChoiceUnlocked('bombTag') &&
      meta.isPvpModeFirstWinProtected('bombTag') &&
      resolvePvpDifficultyTier({
        mode: 'bombTag',
        trophies: meta.getState().trophies,
        wins: meta.getState().wins,
        wonPvpModes: meta.getState().wonPvpModes,
      }) === 'rookie',
    '新档默认应直接开放「炙弹传劫」且首胜前享 rookie 首胜保护',
  );

  const drawRes = meta.recordMatch({
    matchId: 'bt-draw-1',
    mode: 'bombTag',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 4,
    practice: false,
    scoreText: '第4名 · 甩锅 2 次',
  });
  const lossRes = meta.recordMatch({
    matchId: 'bt-loss-1',
    mode: 'bombTag',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 7,
    practice: false,
    scoreText: '第7名 · 甩锅 0 次',
  });
  assert(
    drawRes.outcome === 'draw' &&
      lossRes.outcome === 'loss' &&
      meta.isPvpModeFirstWinProtected('bombTag'),
    '第 4 名应判平局、第 7 名应判负且不消耗首胜保护',
  );

  const winRes = meta.recordMatch({
    matchId: 'bt-win-1',
    mode: 'bombTag',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 3,
    practice: false,
    scoreText: '第3名 · 甩锅 4 次',
  });
  assert(
    winRes.outcome === 'win' &&
      !meta.isPvpModeFirstWinProtected('bombTag') &&
      resolvePvpDifficultyTier({
        mode: 'bombTag',
        trophies: meta.getState().trophies,
        wins: meta.getState().wins,
        wonPvpModes: meta.getState().wonPvpModes,
      }) === 'standard',
    '第 3 名登榜应判胜并正常毕业首胜保护',
  );

  // 2. 8 骑环形出生点安全距离检验（远离墙角、双矮柱与彼此互不重叠）
  assert(BOMB_TAG_SPAWN_RING.length === 8, '应有 8 个出生点');
  for (let i = 0; i < BOMB_TAG_SPAWN_RING.length; i += 1) {
    const p = BOMB_TAG_SPAWN_RING[i]!;
    assert(
      p.x >= 3.2 && p.x <= MAP_WIDTH - 3.2 && p.y >= 3.0 && p.y <= MAP_HEIGHT - 3.0,
      `出生点 ${i} 距边界过近`,
    );
    assert(
      Math.hypot(p.x - LEFT_PILLAR.x, p.y - LEFT_PILLAR.y) >= 4.5 &&
        Math.hypot(p.x - RIGHT_PILLAR.x, p.y - RIGHT_PILLAR.y) >= 4.5,
      `出生点 ${i} 距对角战术矮柱过近`,
    );
    for (let j = i + 1; j < BOMB_TAG_SPAWN_RING.length; j += 1) {
      const q = BOMB_TAG_SPAWN_RING[j]!;
      assert(Math.hypot(p.x - q.x, p.y - q.y) >= 5.0, `出生点 ${i} 与 ${j} 间距过近`);
    }
  }

  // 3. 核心控制器：缓冲期 -> 8 人双火冠点燃 -> 持弹加速 -> 常规不致死 -> 撞击甩锅与 1.15s 免疫 -> 惊险甩锅保底 -> 逃生击退
  setLargeArenaEnabled(false);
  setArenaPillarsEnabled(true);
  setEightKillPostsEnabled(false);
  setRoyalPoloPostsEnabled(false);
  setIronRallyTrackEnabled(false);

  const roster = createRosterForMode('bombTag', { player: 'hook' });
  assert(roster.length === 8 && roster[0]?.team === 'red', '炙弹传劫阵容应为 8 骑且首位为玩家 red');

  // 确定性随机数：确保前两顶炸弹分别落在下标 0（red）和下标 4
  let rngStep = 0;
  const seq = [0.01, 0.55, 0.25, 0.75, 0.15, 0.65, 0.35, 0.85];
  const deterministicRng = (): number => {
    const v = seq[rngStep % seq.length]!;
    rngStep += 1;
    return v;
  };

  const ctrl = createBombTagController(deterministicRng);
  ctrl.reset(roster);

  const graceOut = ctrl.tick(0.5, roster, [], [], 0.5);
  const graceSnap = ctrl.snapshot(roster);
  assert(
    !graceOut.ended && graceSnap.roundPhase === 'grace' && graceSnap.bombs.length === 0,
    '缓冲期内不应提前点燃火冠',
  );

  // 越过 1.6s 缓冲期，8 人存活应同时点燃 2 顶火冠
  const igniteOut = ctrl.tick(BOMB_TAG_GRACE_SEC, roster, [], [], BOMB_TAG_GRACE_SEC + 0.5);
  const igniteSnap = ctrl.snapshot(roster);
  assert(
    igniteSnap.round === 1 &&
      igniteSnap.roundPhase === 'ticking' &&
      igniteSnap.bombs.length === 2 &&
      igniteOut.sounds.includes('ignite'),
    '8 人存活首轮应同时点燃 2 顶火冠并触发点燃音效',
  );

  const holderA = roster.find((b) => b.id === igniteSnap.bombs[0]!.holderId)!;
  const runnerB = roster.find((b) => !b.bombTag?.holdingBomb)!;
  assert(Boolean(holderA && runnerB), '应存在持弹者与逃生者');

  // 持弹极速增益校验（同英雄对比）
  const baseRunnerCap = speedCapOf({ ...holderA, bombTag: undefined });
  const carrierCap = speedCapOf(holderA);
  assert(
    Math.abs(carrierCap / baseRunnerCap - BOMB_TAG_CARRIER_SPEED_MUL) < 0.02,
    `持弹移速应享受 ${BOMB_TAG_CARRIER_SPEED_MUL}× 追击增益`,
  );

  // 普通高额伤害不致死，锁在 25% 血线
  const hpBefore = runnerB.hp;
  applyHpLoss(runnerB, 9999);
  const expectedFloor = Math.max(1, Math.round(runnerB.maxHp * BOMB_TAG_NONLETHAL_HP_RATIO));
  assert(
    hpBefore > expectedFloor && runnerB.hp === expectedFloor && runnerB.inPlay,
    '炙弹传劫中常规普攻/技能伤害不得致死，血量应锁定在 25% 以上',
  );

  // 空中/虚影/无敌状态免疫传弹
  runnerB.airborneRemain = 0.6;
  holderA.x = 18;
  holderA.y = 10;
  runnerB.x = 19.8;
  runnerB.y = 10;
  ctrl.tick(0.05, roster, [], [[holderA.id, runnerB.id]], 2.2);
  assert(holderA.bombTag?.holdingBomb && !runnerB.bombTag?.holdingBomb, '腾空无敌目标应免疫传弹');
  runnerB.airborneRemain = 0;

  // 物理接触甩锅：转移火冠、原持弹者获 1.15s 免疫、甩锅+1、必杀能量 +8、弹性弹开
  const ultBefore = holderA.ultEnergy;
  const passOut = ctrl.tick(0.05, roster, [], [[holderA.id, runnerB.id]], 2.25);
  assert(
    !holderA.bombTag?.holdingBomb &&
      runnerB.bombTag?.holdingBomb &&
      Math.abs((holderA.bombTag?.passImmuneRemain ?? 0) - BOMB_TAG_PASS_IMMUNE_SEC) < 0.1 &&
      holderA.bombTag?.passCount === 1 &&
      holderA.ultEnergy >= ultBefore + BOMB_TAG_PASS_ULT_BONUS - 0.1 &&
      passOut.sounds.includes('pass'),
    '物理碰撞应立刻将火冠甩给目标并赋予 1.15s 免疫、+8 必杀能量与传弹音效',
  );

  // 免疫期内反向碰撞不得瞬间弹回
  ctrl.tick(0.05, roster, [], [[runnerB.id, holderA.id]], 2.3);
  assert(
    runnerB.bombTag?.holdingBomb && !holderA.bombTag?.holdingBomb,
    '1.15s 传弹免疫期内不得将火冠立刻传回原持弹者',
  );

  // 逃生者击中持弹者触发额外推离（peel，拉开 4 格避免身体贴靠触发接触传弹）
  const runnerC = roster.find((b) => !b.bombTag?.holdingBomb && b.id !== holderA.id)!;
  runnerB.x = 26;
  runnerB.y = 10;
  runnerB.vx = 0;
  runnerB.vy = 0;
  runnerC.x = 22;
  runnerC.y = 10;
  ctrl.tick(
    0.05,
    roster,
    [
      {
        sourceId: runnerC.id,
        victimId: runnerB.id,
        sourceLabel: runnerC.label,
        victimLabel: runnerB.label,
        damage: 18,
        knockback: 2.0,
        relSpeed: 5,
        threshold: 0,
        hitKind: 'skill',
      },
    ],
    [],
    2.35,
  );
  assert(runnerB.vx > 3.5, '逃生者命中持弹者应触发额外击退推离');

  // 惊险甩锅（真实推进倒计时至残余 ≤2.0s 时通过技能命中甩给新目标 -> 续命至 ≥2.2s、+15 必杀能量、记录 clutchPassCount）
  for (let i = 0; i < roster.length; i += 1) {
    const b = roster[i]!;
    b.x = 4 + i * 5;
    b.y = 10;
    b.vx = 0;
    b.vy = 0;
  }
  while ((runnerB.bombTag?.fuseRemain ?? 99) > 1.4) {
    ctrl.tick(0.25, roster, [], [], 5.0);
  }
  assert(
    runnerB.bombTag?.holdingBomb && (runnerB.bombTag?.fuseRemain ?? 99) <= 1.5,
    '推进时钟应使火冠引信进入 ≤1.5s 惊险区间',
  );
  const bUltBefore = runnerB.ultEnergy;
  const clutchOut = ctrl.tick(
    0.05,
    roster,
    [
      {
        sourceId: runnerB.id,
        victimId: runnerC.id,
        sourceLabel: runnerB.label,
        victimLabel: runnerC.label,
        damage: 16,
        knockback: 2.0,
        relSpeed: 6,
        threshold: 0,
        hitKind: 'skill',
      },
    ],
    [],
    5.1,
  );
  assert(
    !runnerB.bombTag?.holdingBomb &&
      runnerC.bombTag?.holdingBomb &&
      (runnerC.bombTag?.fuseRemain ?? 0) >= BOMB_TAG_CLUTCH_MIN_FUSE_SEC - 0.12 &&
      runnerB.bombTag?.clutchPassCount === 1 &&
      runnerB.ultEnergy >= bUltBefore + BOMB_TAG_CLUTCH_ULT_BONUS - 0.1 &&
      clutchOut.sounds.includes('clutchPass') &&
      clutchOut.floats.some((f) => f.text.includes('惊险甩锅')),
    '残余 ≤2s 技能命中甩锅应触发惊险甩锅保底续命、+15 必杀能量与专属浮字音效',
  );

  // 4. 缩圈灼烧惩罚 + 归零引爆淘汰 + 冲击波震飞围观者
  const safe0 = bombTagSafeRectForEliminated(0);
  const safe1 = bombTagSafeRectForEliminated(1);
  const safe3 = bombTagSafeRectForEliminated(5);
  assert(
    !safe0.active && safe1.active && safe3.active && safe3.minX > safe1.minX && safe3.minY > safe1.minY,
    '随淘汰人数增加，炙焰安全框应逐步向中心收缩',
  );

  // 让 runnerC 在中心引爆，安排一位旁观者在爆炸半径内被震飞
  const bystander = roster.find((b) => !b.bombTag?.holdingBomb && b.id !== runnerC.id)!;
  let explodeOut = ctrl.tick(0.01, roster, [], [], 5.2);
  while (runnerC.inPlay && !runnerC.bombTag?.eliminated) {
    for (let i = 0; i < roster.length; i += 1) {
      const b = roster[i]!;
      if (b === runnerC) {
        b.x = 20;
        b.y = 10;
      } else if (b === bystander) {
        b.x = 20 + BOMB_TAG_BLAST_RADIUS * 0.55;
        b.y = 10;
      } else {
        b.x = 4 + (i % 4) * 10;
        b.y = i < 4 ? 3.5 : 16.5;
      }
      b.vx = 0;
      b.vy = 0;
    }
    explodeOut = ctrl.tick(0.2, roster, [], [], 6.0);
  }
  assert(
    runnerC.bombTag!.eliminated &&
      !runnerC.inPlay &&
      runnerC.hp === 0 &&
      explodeOut.knockouts.some((k) => k.victimId === runnerC.id) &&
      explodeOut.sounds.includes('explode') &&
      bystander.vx > 4.0,
    '火冠归零应淘汰持弹者、触发引爆音效并剧烈震飞周围围观骑手',
  );

  // 验证 5 人以下时仅点燃 1 顶火冠
  let elimLeft = 3;
  for (const b of roster) {
    if (elimLeft > 0 && b.inPlay && b.team !== 'red' && !b.bombTag?.holdingBomb) {
      b.bombTag!.eliminated = true;
      b.bombTag!.eliminationRank = 7 - elimLeft;
      b.inPlay = false;
      b.hp = 0;
      elimLeft -= 1;
    }
  }
  // 顺便引爆剩余炸弹直到进入新回合缓冲 -> 点燃
  for (let stepIdx = 0; stepIdx < 80; stepIdx += 1) {
    const cur = ctrl.snapshot(roster);
    if (cur.round >= 2 && cur.roundPhase === 'ticking') {
      break;
    }
    for (let i = 0; i < roster.length; i += 1) {
      const b = roster[i]!;
      b.x = 8 + i * 4.2;
      b.y = 10;
      b.vx = 0;
      b.vy = 0;
    }
    ctrl.tick(0.25, roster, [], [], 8.0 + stepIdx * 0.25);
  }
  const lateSnap = ctrl.snapshot(roster);
  assert(
    lateSnap.aliveCount <= 5 && lateSnap.round >= 2 && lateSnap.roundPhase === 'ticking' && lateSnap.bombs.length === 1,
    '存活 ≤5 人时每轮应仅点燃 1 顶火冠',
  );

  // 5. 智能热山芋 AI：持弹者追击最近可传目标，逃生者远离逼近持弹者
  const aiRoster = createRosterForMode('bombTag', { player: 'hook' });
  const aiMatch = createMatchSession(aiRoster, { mode: 'bombTag', random: () => 0.01 });
  aiMatch.skipOpening();
  for (let i = 0; i < 40; i += 1) {
    const step = stepPhysics(aiRoster, 0.05);
    aiMatch.tick(0.05, step.hits, step.bellRamIds, step.wallHitIds, step.contactPairs);
  }
  const aiSnap = aiMatch.snapshot();
  assert(
    Boolean(aiSnap.bombTag) && aiSnap.bombTag!.roundPhase === 'ticking' && aiSnap.bombTag!.bombs.length === 2,
    'MatchSession 应完整驱动炙弹传劫进入双火冠倒计时阶段',
  );
  const botCtx = aiMatch.bombTagBotContext();
  assert(Boolean(botCtx) && botCtx!.bombs.length === 2, 'bombTagBotContext 应提供持弹坐标与安全区');

  const carrierBall = aiRoster.find((b) => b.bombTag?.holdingBomb && b.id !== aiRoster[0]!.id)!;
  const preyBall = aiRoster.find((b) => !b.bombTag?.holdingBomb && b.id !== aiRoster[0]!.id)!;
  carrierBall.x = 14;
  carrierBall.y = 10;
  carrierBall.vx = 0;
  carrierBall.vy = 0;
  carrierBall.facingX = 0;
  carrierBall.facingY = 1;
  preyBall.x = 20;
  preyBall.y = 10;
  preyBall.vx = 0;
  preyBall.vy = 0;
  preyBall.facingX = -1;
  preyBall.facingY = 0;
  // 把其它骑手挪远以便独立验证两者的追/逃向量
  for (const b of aiRoster) {
    if (b !== carrierBall && b !== preyBall) {
      b.x = 40;
      b.y = 18;
    }
  }
  const carrierBot = createSimpleBot(carrierBall);
  const preyBot = createSimpleBot(preyBall);
  const freshCtx = {
    roundPhase: 'ticking' as const,
    bombs: [{ holderId: carrierBall.id, x: carrierBall.x, y: carrierBall.y, fuseRemain: 6 }],
    safeRect: bombTagSafeRectForEliminated(0),
  };
  for (let i = 0; i < 8; i += 1) {
    carrierBot.tick(0.05, aiRoster, 'playing', 0, false, { bombTag: freshCtx });
    preyBot.tick(0.05, aiRoster, 'playing', 0, false, { bombTag: freshCtx });
  }
  assert(carrierBall.vx > 0.5, '持弹 AI 应主动朝最近逃生者加速追击');
  assert(preyBall.vx > 0.2 || Math.abs(preyBall.vy) > 0.2, '逃生 AI 面对逼近的持弹者应主动规避闪离');

  // 6. 渲染层、音效层、HUD、结算与说明卡冒烟验证
  const view = createBombTagView();
  view.sync(aiSnap.bombTag ?? null, aiRoster, 0.016);
  view.clear();

  const audio = createCombatAudio();
  audio.playBombTagEvents(['ignite', 'pass', 'clutchPass', 'tick', 'tickUrgent', 'explode']);

  assert(helpLines('bombTag')[4] === HELP_BOMB_TAG_LINE, 'helpLines 应返回炙弹传劫专属规则说明');

  const host = document.createElement('div');
  document.body.appendChild(host);
  try {
    const hud = createMatchHud(host);
    hud.sync(aiSnap, aiRoster, aiRoster[0]!.id);
    const clockText = host.querySelector('.matchHudClock')?.textContent ?? '';
    assert(clockText.includes('s'), `顶栏 HUD 应展示炙弹倒计时（当前：${clockText}）`);

    const help = createHelpCard(host);
    help.setMode('bombTag');
    help.open();
    assert((host.querySelector('.helpCardBody')?.textContent ?? '').includes('炙弹传劫'), '说明卡应渲染炙弹传劫条目');
    help.close();

    const resultPanel = createResultPanel(host, () => {});
    const endSnap = {
      ...aiSnap,
      phase: 'result' as const,
      winner: 'red' as const,
      playerRank: 1,
      finishReason: '最后幸存夺魁！',
    };
    resultPanel.sync(endSnap);
    assert(
      (host.querySelector('.resultPanelTitle')?.textContent ?? '').includes('炙弹传劫'),
      '结算面板应正确展示炙弹传劫夺魁标题与甩锅战绩',
    );
  } finally {
    host.remove();
  }
}
