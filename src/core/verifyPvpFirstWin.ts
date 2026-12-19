import { heroArchetypeOf } from '../heroes/heroArchetype';
import type { HeroId } from '../heroes/heroIds';
import { applyHeroArchetype } from './ballBody';
import { MAP_HEIGHT, MAP_WIDTH, MAX_HP } from './constants';
import { applyHpLoss } from './hpLoss';
import { KOF_RELAY_DELAY_SEC } from './kofDuel';
import { MATCH_MODE_IDS, type PvpMatchModeId } from './matchMode';
import { createMatchSession, createRosterForMode } from './matchSession';
import { createMetaStore, META_SAVE_KEY, META_SAVE_VERSION, memoryMetaStorage } from './metaSave';
import { pvpBotTuning, resolvePvpDifficultyTier } from './pvpDifficulty';
import { createSimpleBot } from './simpleBot';

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(`[verifyPvpFirstWin] ${msg}`);
  }
}

export function verifyPvpFirstWin(): void {
  // 1) 全新存档：7 个 PvP 玩法全部处于首胜保护态（rookie），且 GM 解锁全部 PvP/满段位不消耗首胜保护
  const storage = memoryMetaStorage();
  const store = createMetaStore(storage);
  assert(
    store.getState().wonPvpModes.length === 0,
    '新档初始 wonPvpModes 应为空',
  );
  for (const mode of MATCH_MODE_IDS) {
    assert(
      store.isPvpModeFirstWinProtected(mode) &&
        !store.hasWonPvpMode(mode) &&
        resolvePvpDifficultyTier({
          mode,
          trophies: store.getState().trophies,
          wins: store.getState().wins,
          wonPvpModes: store.getState().wonPvpModes,
        }) === 'rookie',
      `新档 PvP 模式 ${mode} 应默认启用首胜前 rookie 削弱`,
    );
  }
  assert(
    !store.isPvpModeFirstWinProtected('pveCh1') &&
      resolvePvpDifficultyTier({
        mode: 'pveCh1',
        trophies: 0,
        wins: 0,
        wonPvpModes: [],
      }) === 'standard',
    'PvE 模式不应走 PvP 首胜削弱逻辑',
  );

  store.gmUnlockAllPvp();
  store.gmUnlockAll();
  assert(
    store.getState().trophies >= 1250 &&
      store.getState().playedPvpModes.length === MATCH_MODE_IDS.length &&
      store.getState().wonPvpModes.length === 0,
    'GM 解锁全部 PvP 与满段位不应提前消耗任何玩法的首胜保护状态',
  );
  for (const mode of MATCH_MODE_IDS) {
    assert(
      resolvePvpDifficultyTier({
        mode,
        trophies: store.getState().trophies,
        wins: store.getState().wins,
        wonPvpModes: store.getState().wonPvpModes,
      }) === 'rookie',
      `GM 满段位下未首胜玩法 ${mode} 仍应享受首胜保护`,
    );
    assert(
      resolvePvpDifficultyTier({
        mode,
        practice: true,
        trophies: store.getState().trophies,
        wins: store.getState().wins,
        wonPvpModes: store.getState().wonPvpModes,
      }) === 'standard',
      `练习模式下 ${mode} 应保持 standard 标准强度`,
    );
  }

  // 2) 练习获胜 / 正式败北 / 正式平局均不毕业；仅正式获胜毕业对应单个玩法
  store.recordMatch({
    matchId: 'fw-practice-polo',
    mode: 'royalPolo',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: true,
    scoreText: '3:0',
  });
  store.recordMatch({
    matchId: 'fw-loss-polo',
    mode: 'royalPolo',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    practice: false,
    scoreText: '1:3',
  });
  store.recordMatch({
    matchId: 'fw-draw-polo',
    mode: 'royalPolo',
    hero: 'hook',
    winner: 'draw',
    playerTeam: 'red',
    practice: false,
    scoreText: '2:2',
  });
  assert(
    store.isPvpModeFirstWinProtected('royalPolo') &&
      resolvePvpDifficultyTier({
        mode: 'royalPolo',
        trophies: store.getState().trophies,
        wins: store.getState().wins,
        wonPvpModes: store.getState().wonPvpModes,
      }) === 'rookie',
    '皇家马球在练习胜、正式败、正式平后仍应维持首胜削弱保护',
  );

  store.recordMatch({
    matchId: 'fw-win-polo',
    mode: 'royalPolo',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '3:1',
  });
  assert(
    !store.isPvpModeFirstWinProtected('royalPolo') &&
      store.hasWonPvpMode('royalPolo') &&
      resolvePvpDifficultyTier({
        mode: 'royalPolo',
        trophies: store.getState().trophies,
        wins: store.getState().wins,
        wonPvpModes: store.getState().wonPvpModes,
      }) === 'standard',
    '皇家马球取得首胜后应立即恢复 standard 正式难度',
  );
  for (const other of MATCH_MODE_IDS) {
    if (other !== 'royalPolo') {
      assert(
        store.isPvpModeFirstWinProtected(other),
        `皇家马球首胜毕业不应影响未首胜玩法 ${other}`,
      );
    }
  }

  // 四军争霸（第 1 名算胜）与八骑赏金（前 3 名算胜）的毕业边界
  store.recordMatch({
    matchId: 'fw-four-2nd',
    mode: 'fourTeams',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 2,
    practice: false,
    scoreText: '第2名 (9分)',
  });
  assert(store.isPvpModeFirstWinProtected('fourTeams'), '四军争霸第 2 名为平局，不应消耗首胜保护');
  store.recordMatch({
    matchId: 'fw-four-1st',
    mode: 'fourTeams',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    placement: 1,
    practice: false,
    scoreText: '第1名 (12分)',
  });
  assert(!store.isPvpModeFirstWinProtected('fourTeams'), '四军争霸第 1 名应完成首胜毕业');

  store.recordMatch({
    matchId: 'fw-bounty-4th',
    mode: 'bounty8',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 4,
    practice: false,
    scoreText: '第4名 (140分)',
  });
  assert(store.isPvpModeFirstWinProtected('bounty8'), '八骑赏金第 4 名为平局，不应消耗首胜保护');
  store.recordMatch({
    matchId: 'fw-bounty-3rd',
    mode: 'bounty8',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    placement: 3,
    practice: false,
    scoreText: '第3名 (195分)',
  });
  assert(!store.isPvpModeFirstWinProtected('bounty8'), '八骑赏金前 3 名算胜，应完成首胜毕业');

  // 3) 破阵擂台既有低杯数平滑梯度与首胜保护叠加取更弱档
  assert(
    resolvePvpDifficultyTier({
      mode: 'arenaBrawl',
      trophies: 500,
      wins: 10,
      wonPvpModes: [],
    }) === 'rookie' &&
      resolvePvpDifficultyTier({
        mode: 'arenaBrawl',
        trophies: 100,
        wins: 2,
        wonPvpModes: ['arenaBrawl'],
      }) === 'meadow' &&
      resolvePvpDifficultyTier({
        mode: 'arenaBrawl',
        trophies: 180,
        wins: 4,
        wonPvpModes: ['arenaBrawl'],
      }) === 'oak' &&
      resolvePvpDifficultyTier({
        mode: 'arenaBrawl',
        trophies: 350,
        wins: 10,
        wonPvpModes: ['arenaBrawl'],
      }) === 'standard',
    '破阵擂台在未首胜时必为 rookie，首胜后按杯数平滑衔接 meadow -> oak -> standard',
  );

  // 4) 旧存档迁移：无 wonPvpModes 字段时，从 history 中已有胜场自动推导
  const legacyStore = createMetaStore(
    memoryMetaStorage({
      [META_SAVE_KEY]: JSON.stringify({
        version: META_SAVE_VERSION,
        trophies: 220,
        bestTrophies: 220,
        wins: 1,
        losses: 1,
        playedPvpModes: ['arenaBrawl', 'controlPoint', 'eightKill'],
        history: [
          {
            matchId: 'h-win-cp',
            mode: 'controlPoint',
            hero: 'hook',
            outcome: 'win',
            delta: 30,
            trophiesAfter: 220,
            scoreText: '100%:35%',
            at: 1000,
          },
          {
            matchId: 'h-loss-8k',
            mode: 'eightKill',
            hero: 'hook',
            outcome: 'loss',
            delta: 10,
            trophiesAfter: 190,
            scoreText: '5:8',
            at: 900,
          },
        ],
      }),
    }),
  );
  assert(
    legacyStore.hasWonPvpMode('controlPoint') &&
      !legacyStore.hasWonPvpMode('eightKill') &&
      !legacyStore.hasWonPvpMode('arenaBrawl'),
    '旧存档升级应从 history 胜场自动迁移 wonPvpModes，败场不误标为已首胜',
  );

  // 5) 数值与模式专属 AI 软化配置核验
  for (const mode of MATCH_MODE_IDS) {
    const enemyRookie = pvpBotTuning({ mode, tier: 'rookie', role: 'enemy' });
    const allyRookie = pvpBotTuning({ mode, tier: 'rookie', role: 'ally' });
    const std = pvpBotTuning({ mode, tier: 'standard', role: 'enemy' });
    assert(
      enemyRookie.maxHp === 235 &&
        enemyRookie.damageScale < 0.7 &&
        enemyRookie.speedCapScale === 0.8 &&
        enemyRookie.behavior?.focusLowHp === false &&
        enemyRookie.behavior?.focusBounty === false &&
        allyRookie.maxHp === 280 &&
        allyRookie.behavior?.poloSoftDefense !== true &&
        allyRookie.behavior?.altarSoftPlay !== true &&
        std.maxHp === MAX_HP &&
        std.damageScale === 1 &&
        std.speedCapScale === 1 &&
        std.behavior === null,
      `玩法 ${mode} 的首胜保护与标准数值配置应完整一致`,
    );
    assert(
      Boolean(enemyRookie.behavior?.poloSoftDefense) === (mode === 'royalPolo') &&
        Boolean(enemyRookie.behavior?.altarSoftPlay) === (mode === 'controlPoint'),
      `玩法 ${mode} 的专属 AI 软化开关应精准对应目标模式`,
    );
  }

  // 6) SimpleBot 实机行为校验：关闭高赏金围猎 / 马球放松守门 / 圣坛不主动撞钟
  // 6a) 高赏金围猎：标准 AI 优先跨越距离去追高赏金玩家，首胜保护 AI 仅追更近的目标
  const bountyRoster = createRosterForMode('bounty8', { player: 'hook' });
  const hunter = bountyRoster[1]!;
  const nearTarget = bountyRoster[2]!;
  const richPlayer = bountyRoster[0]!;
  for (let i = 3; i < bountyRoster.length; i += 1) {
    bountyRoster[i]!.inPlay = false;
  }
  hunter.hero = 'hook';
  hunter.x = 20;
  hunter.y = 14;
  hunter.vx = 0;
  hunter.vy = 0;
  nearTarget.x = 14;
  nearTarget.y = 14;
  nearTarget.vx = 0;
  nearTarget.vy = 0;
  nearTarget.bountyGold = 100;
  nearTarget.bountyStars = 2;
  nearTarget.killStreak = 0;
  richPlayer.x = 29;
  richPlayer.y = 14;
  richPlayer.vx = 0;
  richPlayer.vy = 0;
  richPlayer.bountyGold = 240;
  richPlayer.bountyStars = 5;
  richPlayer.killStreak = 4;

  const stdBountyBot = createSimpleBot(hunter, { random: () => 0.5 });
  stdBountyBot.tick(0, bountyRoster, 'playing', 0, false);
  assert(
    hunter.aimX > 0.7,
    `标准八骑赏金 AI 应受高赏金加权吸引转向右侧高赏金玩家，实际 aimX=${hunter.aimX.toFixed(2)}`,
  );

  const softBountyBot = createSimpleBot(hunter, {
    random: () => 0.5,
    profile: { ...pvpBotTuning({ mode: 'bounty8', tier: 'rookie', role: 'enemy' }).behavior!, steerWobbleRad: 0 },
  });
  softBountyBot.tick(0, bountyRoster, 'playing', 0, false);
  assert(
    hunter.aimX < -0.7,
    `首胜保护八骑赏金 AI 关闭高赏金围猎后应转向更近目标而非跨越距离围猎玩家，实际 aimX=${hunter.aimX.toFixed(2)}`,
  );

  // 6b) 皇家马球：战球在蓝方后场危险区时，标准蓝 2 回撤门前封堵，首胜保护蓝 2 不死守球门线
  const poloRoster = createRosterForMode('royalPolo', { player: 'hook' });
  const blue2 = poloRoster.find((b) => b.team === 'blue' && b.teamSlot === 2)!;
  blue2.x = MAP_WIDTH - 4.2;
  blue2.y = MAP_HEIGHT * 0.5;
  blue2.vx = 0;
  blue2.vy = 0;
  const poloCtx = {
    poloBall: { inPlay: true, x: MAP_WIDTH - 3.6, y: MAP_HEIGHT * 0.5, vx: 0, vy: 0 },
  };
  const stdPoloBot = createSimpleBot(blue2, { random: () => 0.5 });
  stdPoloBot.tick(0, poloRoster, 'playing', 0, false, poloCtx);
  assert(
    blue2.aimX > 0.7,
    `标准马球蓝 2 在后场险情应主动回撤封门，实际 aimX=${blue2.aimX.toFixed(2)}`,
  );

  const softPoloBot = createSimpleBot(blue2, {
    random: () => 0.5,
    profile: { ...pvpBotTuning({ mode: 'royalPolo', tier: 'rookie', role: 'enemy' }).behavior!, steerWobbleRad: 0 },
  });
  softPoloBot.tick(0, poloRoster, 'playing', 0, false, poloCtx);
  assert(
    blue2.aimX < -0.5,
    `首胜保护马球敌方 2 号位应放弃死守球门线改为中场游弋，实际 aimX=${blue2.aimX.toFixed(2)}`,
  );

  // 6c) 圣坛：无入侵敌骑且满速近坛时，标准蓝 1 直线冲撞青铜钟柱，首胜保护蓝 1 绕外侧松散游走不撞钟
  const altarRoster = createRosterForMode('controlPoint', { player: 'hook' });
  const altarRed1 = altarRoster.find((b) => b.team === 'red' && b.teamSlot === 1)!;
  const altarRed2 = altarRoster.find((b) => b.team === 'red' && b.teamSlot === 2)!;
  const altarBlue1 = altarRoster.find((b) => b.team === 'blue' && b.teamSlot === 1)!;
  altarRed1.x = 2;
  altarRed1.y = 2;
  altarRed2.x = 2;
  altarRed2.y = MAP_HEIGHT - 2;
  altarBlue1.x = MAP_WIDTH * 0.5 + 1.6;
  altarBlue1.y = MAP_HEIGHT * 0.5;
  altarBlue1.vx = -6.0;
  altarBlue1.vy = 0;
  const altarCtx = {
    altar: {
      x: MAP_WIDTH * 0.5,
      y: MAP_HEIGHT * 0.5,
      radius: 3.1,
      bellRadius: 0.72,
      pushing: 'blue' as const,
      contested: false,
    },
  };
  const stdAltarBot = createSimpleBot(altarBlue1, { random: () => 0.5 });
  stdAltarBot.tick(0, altarRoster, 'playing', 0, true, altarCtx);
  assert(
    altarBlue1.aimX < -0.95 && Math.abs(altarBlue1.aimY) < 0.08,
    `标准圣坛蓝 1 应直冲青铜钟柱触发撞钟寸进，实际 aim=(${altarBlue1.aimX.toFixed(2)}, ${altarBlue1.aimY.toFixed(2)})`,
  );

  const softAltarBot = createSimpleBot(altarBlue1, {
    random: () => 0.5,
    profile: { ...pvpBotTuning({ mode: 'controlPoint', tier: 'rookie', role: 'enemy' }).behavior!, steerWobbleRad: 0 },
  });
  softAltarBot.tick(0, altarRoster, 'playing', 0, true, altarCtx);
  assert(
    Math.abs(altarBlue1.aimY) > 0.6,
    `首胜保护圣坛敌骑不应直冲青铜钟柱，应在外侧松散游走，实际 aim=(${altarBlue1.aimX.toFixed(2)}, ${altarBlue1.aimY.toFixed(2)})`,
  );

  // 7) 三骑车轮擂（kofDuel）：敌方三骑接力登台全程维持削弱后的 maxHp / damageScale / speedCapScale
  const kofRoster = createRosterForMode('kofDuel', { player: 'hook', botHeroes: ['ring'] });
  const kofSession = createMatchSession(kofRoster, {
    mode: 'kofDuel',
    countdownSec: 0,
    kofRedLineup: ['hook', 'arc', 'quake'],
    kofBlueLineup: ['ring', 'mirror', 'gale'],
  });
  const kofRed = kofRoster.find((b) => b.team === 'red')!;
  const kofBlue = kofRoster.find((b) => b.team === 'blue')!;
  const kofEnemyTuning = pvpBotTuning({ mode: 'kofDuel', tier: 'rookie', role: 'enemy' });
  kofBlue.combatHpScale = kofEnemyTuning.maxHpScale;
  applyHeroArchetype(kofBlue, kofBlue.hero, { resetHp: true });
  kofBlue.combatDamageScale = kofEnemyTuning.damageScale;
  kofBlue.combatSpeedCapScale = kofEnemyTuning.speedCapScale;
  kofRed.invincibleRemain = 0;
  kofBlue.invincibleRemain = 0;

  const expectedOrder: readonly HeroId[] = ['ring', 'mirror', 'gale'];
  for (let relay = 0; relay < 2; relay += 1) {
    assert(kofBlue.hero === expectedOrder[relay], `车轮擂第 ${relay + 1} 骑应为 ${expectedOrder[relay]}`);
    applyHpLoss(kofBlue, kofBlue.hp + 10);
    kofSession.tick(0.05, [
      {
        victimId: kofBlue.id,
        sourceId: kofRed.id,
        victimLabel: kofBlue.label,
        sourceLabel: kofRed.label,
        damage: 260,
        knockback: 8,
        relSpeed: 10,
        threshold: 0,
        hitKind: 'skill',
      },
    ]);
    kofSession.tick(KOF_RELAY_DELAY_SEC + 0.1, []);
    const expectedRelayHp = Math.round(heroArchetypeOf(expectedOrder[relay + 1]).maxHp * kofEnemyTuning.maxHpScale);
    assert(
      kofBlue.inPlay &&
        kofBlue.hero === expectedOrder[relay + 1] &&
        kofBlue.maxHp === expectedRelayHp &&
        kofBlue.hp === expectedRelayHp &&
        kofBlue.combatDamageScale === kofEnemyTuning.damageScale &&
        kofBlue.combatSpeedCapScale === kofEnemyTuning.speedCapScale,
      `车轮擂接力至第 ${relay + 2} 骑（${expectedOrder[relay + 1]}）后仍应完整维持首胜削弱属性与底盘分型`,
    );
    kofBlue.invincibleRemain = 0;
  }

  // 确认持久化落盘读写往返无损
  const savedRaw = storage.getItem(META_SAVE_KEY);
  assert(Boolean(savedRaw), '存档应成功持久化');
  const reloaded = createMetaStore(memoryMetaStorage({ [META_SAVE_KEY]: savedRaw! }));
  const expectedWon: readonly PvpMatchModeId[] = ['royalPolo', 'fourTeams', 'bounty8'];
  assert(
    reloaded.getState().wonPvpModes.join(',') === expectedWon.join(','),
    `重读存档后 wonPvpModes 应准确恢复为 ${expectedWon.join(',')}，实际 ${reloaded.getState().wonPvpModes.join(',')}`,
  );
}
