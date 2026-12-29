import { arenaWidth } from './arenaBounds';
import { createBallBody } from './ballBody';
import { SPEAR_TIP_CD } from './constants';
import { applyHardCc } from './hardCc';
import { applyCollisionCombat } from './collisionDamage';
import { resolveArenaWall } from './wallBounce';
import {
  ASTROLABE_INITIAL_UNLOCKED_SLOTS,
  ASTROLABE_SLOT_COUNT,
  CREST_CORE_IDS,
  SIGIL_TEMPLATE_IDS,
  botCrestCoreForArena,
  compileAstrolabeModifiers,
  compileBotAstrolabeModifiers,
  evaluateHeroAstrolabe,
  findCondensableSigilGroups,
  mergeGearCombatModifiers,
  type OwnedSigilStone,
} from './crestAstrolabe';
import {
  GEAR_RARITIES,
  GEAR_SLOTS,
  GEAR_TEMPLATE_IDS,
  GEAR_TEMPLATES,
  compileGearModifiers,
  createPostBattleLootDraft,
  generateBotGearLoadout,
  rollGearItem,
  type OwnedGearItem,
} from './knightGear';
import {
  attachGearModsToBall,
  processGearCombatFrame,
  triggerGearOnSkillMiss,
  triggerGearOnUltCast,
} from './gearCombat';
import { MOUNT_SPECIES } from './mountStable';
import { createMetaStore } from './metaSave';
import { CROWN_CHEST_TARGET } from './rankSystem';

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    throw new Error(`verifyKnightGear 断言失败: ${msg}`);
  }
}

function makeMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, String(v));
    },
  };
}

export function verifyKnightGear(): void {
  // 1) 4 款铁匠铺枪锋原型 + 5 款星盘中央圣徽核 + 9 款星纹铭石图鉴完整性校验
  assert(GEAR_TEMPLATE_IDS.length === 4, `铁匠铺应专精 4 款枪锋原型，实际 ${GEAR_TEMPLATE_IDS.length}`);
  assert(GEAR_SLOTS.length === 1 && GEAR_SLOTS[0] === 'lance', `铁匠铺应仅保留枪锋槽位，实际 ${GEAR_SLOTS.join(',')}`);
  assert(CREST_CORE_IDS.length === 5, `圣印星盘应有 5 款中央圣徽核，实际 ${CREST_CORE_IDS.length}`);
  assert(SIGIL_TEMPLATE_IDS.length === 9, `圣印星盘应有 9 款星纹铭石原型，实际 ${SIGIL_TEMPLATE_IDS.length}`);
  for (const id of GEAR_TEMPLATE_IDS) {
    assert(GEAR_TEMPLATES[id].slot === 'lance', `铁匠铺原型 ${id} 必须归属枪锋槽位`);
  }
  const fixedRng = () => 0.72;
  const royalLance: OwnedGearItem = rollGearItem({
    templateId: 'lance_rebound',
    rarity: 'royal',
    rng: fixedRng,
    nowMs: 1,
  });
  assert(royalLance.subStats.length === 2, '皇家传奇枪锋应自带 2 条副词条');
  const modsMeadow = compileGearModifiers([royalLance], 0);
  const modsHigh = compileGearModifiers([royalLance], 4);
  assert(
    modsHigh.maxHpFlat >= modsMeadow.maxHpFlat &&
      modsHigh.spearDmgPct >= modsMeadow.spearDmgPct,
    '青草校场 0.75× 副词条保护后高段位副词条加成应 >= 青草校场',
  );
  assert(
    generateBotGearLoadout('hook', 0).length === 0 && generateBotGearLoadout('hook', 3).length === 1,
    'AI 铁匠铺枪锋仅在白银及以上段位启用（1 杆枪锋）',
  );
  assert(
    botCrestCoreForArena('hook', 2) === null &&
      botCrestCoreForArena('hook', 3) === 'crest_warlord' &&
      compileBotAstrolabeModifiers('hook', 3).startUlt > 0,
    'AI 圣印星盘主徽核应从黄金段位（arenaIndex >= 3）起启用',
  );

  // 2) 物理与战斗引擎真实生效校验
  // 2a) 回马银枪撞墙触发弹射暴击窗 + 副词条弹墙提速
  const wallX = arenaWidth() - 0.1;
  const plainRunner = createBallBody({
    x: wallX,
    y: 12,
    vx: 6.2,
    vy: 1.0,
    color: 0xe04f3e,
    team: 'red',
    hero: 'hook',
  });
  resolveArenaWall(plainRunner);
  const plainSpeed = Math.hypot(plainRunner.vx, plainRunner.vy);

  const reboundWithWallSub: OwnedGearItem = {
    ...royalLance,
    subStats: [
      { kind: 'wallBounceSpeed', value: 1.0, rollQuality: 0.9 },
      { kind: 'spearDmgPct', value: 0.08, rollQuality: 0.9 },
    ],
  };
  const gearedRunner = createBallBody({
    x: wallX,
    y: 12,
    vx: 6.2,
    vy: 1.0,
    color: 0xe04f3e,
    team: 'red',
    hero: 'hook',
  });
  attachGearModsToBall(gearedRunner, compileGearModifiers([reboundWithWallSub], 4), {
    resetHp: true,
    applyStartUlt: true,
  });
  resolveArenaWall(gearedRunner);
  const gearedSpeed = Math.hypot(gearedRunner.vx, gearedRunner.vy);
  assert(
    gearedSpeed > plainSpeed + 0.4,
    `弹墙提速词条应提升撞墙反弹速度 (${gearedSpeed.toFixed(2)} vs ${plainSpeed.toFixed(2)})`,
  );
  assert((gearedRunner.gearReboundCritRemain ?? 0) > 1.0, '回马银枪撞墙后应进入弹射暴击窗口');

  // 2b) 硬控基础结算保活校验（原镇岳鞍抗控已移入玄铁坐骑，在 verifyMountStable 验证）
  const ccPlain = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'nail' });
  const plainCc = applyHardCc(ccPlain, 1.2, 10);
  assert(plainCc >= 1.15, `无抗控时硬控应完整结算 (${plainCc.toFixed(2)})`);

  // 2c) 迅捷刺剑：刺枪冷却缩短
  const rapierA = createBallBody({
    x: 10,
    y: 12,
    vx: 7.5,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe04f3e,
    team: 'red',
    hero: 'hook',
  });
  const rapierB = createBallBody({
    x: 11.4,
    y: 12,
    vx: -2.0,
    vy: 0,
    facingX: -1,
    facingY: 0,
    color: 0x4a89f3,
    team: 'blue',
    hero: 'ring',
  });
  const rapierMods = compileGearModifiers(
    [rollGearItem({ templateId: 'lance_rapier', rarity: 'royal', rng: fixedRng, nowMs: 5 })],
    4,
  );
  attachGearModsToBall(rapierA, rapierMods, { resetHp: true });
  const hits = applyCollisionCombat(rapierA, rapierB, 1, 0, 9.5, 9.5, 0, 7.5, 2.0);
  assert(
    hits.length > 0 && rapierA.spearCdRemain < SPEAR_TIP_CD - 0.25,
    `迅捷刺剑命中后应缩短刺枪冷却 (${rapierA.spearCdRemain.toFixed(2)} vs ${SPEAR_TIP_CD.toFixed(2)})`,
  );

  // 2d) 五款圣印星盘中央圣徽核战斗钩子：怒火徽 / 不屈荆棘章 / 饮血爵 / 余震共鸣石 / 余韵返冷章
  const makeCoreMods = (coreId: (typeof CREST_CORE_IDS)[number]) =>
    compileAstrolabeModifiers(
      evaluateHeroAstrolabe(
        { coreId, sockets: [null, null, null, null, null, null], wheelStep: 0 },
        [],
        4,
      ),
      4,
    );
  const crestBall = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'hook' });
  const enemyBall = createBallBody({ x: 11.4, y: 10, color: 0x4a89f3, team: 'blue', hero: 'ring' });
  const combined4Cores = mergeGearCombatModifiers(
    mergeGearCombatModifiers(makeCoreMods('crest_warlord'), makeCoreMods('crest_aegis')),
    mergeGearCombatModifiers(makeCoreMods('crest_chalice'), makeCoreMods('crest_resonance')),
  );
  attachGearModsToBall(crestBall, combined4Cores, { resetHp: true, applyStartUlt: true });
  crestBall.hp = Math.round(crestBall.maxHp * 0.3);
  const ultBefore = crestBall.ultEnergy;
  const enemyVxBefore = enemyBall.vx;
  const frameOut = processGearCombatFrame(
    [crestBall, enemyBall],
    [
      {
        sourceId: enemyBall.id,
        victimId: crestBall.id,
        sourceLabel: enemyBall.label,
        victimLabel: crestBall.label,
        damage: 25,
        knockback: 2.0,
        relSpeed: 7.0,
        threshold: 3.0,
        hitKind: 'basic',
      },
    ],
    [
      {
        victimId: enemyBall.id,
        victimLabel: '蓝1',
        victimTeam: 'blue',
        x: 11.4,
        y: 10,
        sourceId: crestBall.id,
        sourceLabel: '红1',
        sourceTeam: 'red',
        bountyShutdown: false,
        killerStreak: 1,
      },
    ],
  );
  assert(crestBall.ultEnergy > ultBefore, '战神怒火徽受 ≥20 伤害时应回充必杀能量');
  assert(Boolean(crestBall.gearAegisUsed) && crestBall.quakeShieldHp > 0, '不屈荆棘章残血应触发一次性护盾');
  assert(enemyBall.vx > enemyVxBefore + 1.5, '不屈荆棘章触发时应震退近身敌骑');
  assert(frameOut.heals.length === 1 && crestBall.hp > Math.round(crestBall.maxHp * 0.3), '凯旋饮血爵击破敌骑应回血');

  const ultTag = triggerGearOnUltCast(crestBall);
  assert(
    ultTag !== null && crestBall.pendingCdRefund > 1.0 && (crestBall.gearUltBuffRemain ?? 0) >= 3.5,
    '余震共鸣石施放必杀应返还冷却并触发增伤',
  );

  const echoMods = makeCoreMods('crest_echo');
  const echoBall = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'hook' });
  attachGearModsToBall(echoBall, echoMods, { resetHp: true });
  const missRefund = triggerGearOnSkillMiss(echoBall, 1, 8);
  assert(
    missRefund >= 2.5 &&
      (echoBall.pendingSlotCdRefunds?.[0] ?? 0) >= 2.5 &&
      (echoBall.gearMissFollowRemain ?? 0) >= 2.9,
    `余韵返冷章应在技能挥空时返还该槽位冷却并武装下次枪尖增伤 (actual=${missRefund.toFixed(2)})`,
  );

  // 3) 战后火漆翻牌、3 连保底与宝箱/悬赏/铁匠铺闭环
  const pityDraft = createPostBattleLootDraft({
    matchId: 'pity-check',
    source: 'pvp_loss',
    arenaIndex: 0,
    pityCounter: 3,
    rng: () => 0.01,
    nowMs: 5000,
  });
  assert(
    pityDraft.draft.candidates.some((c) => c.rarity === 'gilded' || c.rarity === 'royal'),
    '连续 3 局未出鎏金及以上时第 4 次翻牌必须触发鎏金保底',
  );
  assert(
    pityDraft.draft.candidates.every((c) => c.slot === 'lance'),
    '战后火漆翻牌应 100% 产出枪锋（圣徽改由星盘星尘/铭石产出）',
  );

  const mem = makeMemoryStorage();
  const store = createMetaStore(mem);
  const startWax = store.getState().reforgeWax;
  assert(startWax >= 3, `新档应赠送至少 3 枚重铸火漆，实际 ${startWax}`);
  assert(
    store.getState().astrolabeCores.includes('crest_warlord') &&
      store.getState().astrolabeUnlockedSlots === ASTROLABE_INITIAL_UNLOCKED_SLOTS &&
      store.getState().astrolabeSigils.length === 3 &&
      store.getState().astrolabeStardust >= 30,
    '新档应自带战神怒火徽、4 孔星盘、3 颗三派初始铭石与 30 星尘',
  );

  const T0 = 1_700_000_000_000;
  // 高光胜利 -> 3 选 1 战利品翻牌 + 星盘星尘/铭石附赠
  const dustBeforeMatch = store.getState().astrolabeStardust;
  const m1 = store.recordMatch({
    matchId: 'gear-m1',
    mode: 'arenaBrawl',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '6:2',
    highFeat: true,
    featReason: '单局 4 破',
    nowMs: T0 + 10000,
  });
  assert(Boolean(m1.lootDraft) && m1.lootDraft!.candidates.length === 3, '高光战勋胜利应生成 3 选 1 枪锋翻牌');
  assert(
    Boolean(m1.astrolabeBonus) &&
      m1.astrolabeBonus!.stardust > 0 &&
      store.getState().astrolabeStardust > dustBeforeMatch,
    'PvP 胜利应额外附赠圣印星盘星尘',
  );
  assert(!store.getState().pendingLootDraft!.revealed, '翻牌初始应处于未启封状态');
  store.revealPendingLoot();
  assert(store.getState().pendingLootDraft!.revealed, 'revealPendingLoot 应翻开火漆牌');
  const pickUid = store.getState().pendingLootDraft!.candidates[0]!.uid;
  const claimed = store.claimPendingLoot(pickUid, 'hook');
  assert(claimed.ok && claimed.item?.uid === pickUid, '领取翻牌枪锋应成功');
  assert(store.getHeroGear('hook').lance?.uid === pickUid, '一键装备应将枪锋装配至勾刺枪锋位');
  assert(store.getState().pendingLootDraft === null, '领取后待翻牌状态应清空');

  // 离场静默自动领取保护
  store.recordMatch({
    matchId: 'gear-m2',
    mode: 'arenaBrawl',
    hero: 'hook',
    winner: 'blue',
    playerTeam: 'red',
    practice: false,
    scoreText: '3:6',
    nowMs: T0 + 20000,
  });
  assert(store.getState().pendingLootDraft !== null, '败局也应生成保底火漆枪锋战利品');
  const autoClaim = store.autoClaimPendingLoot();
  assert(autoClaim.ok && store.getState().pendingLootDraft === null, 'autoClaimPendingLoot 应静默领取不丢掉落');

  // 段位宝箱 & 皇冠宝箱产出枪锋、火漆与星尘
  store.gmInstantReadyChests(T0 + 25000);
  const chestOpen = store.openBattleChest(0, T0 + 26000);
  assert(
    chestOpen.ok &&
      Boolean(chestOpen.gearGranted) &&
      (chestOpen.waxGranted ?? 0) >= 1 &&
      Boolean(chestOpen.astrolabeBonus && chestOpen.astrolabeBonus.stardust > 0),
    `段位宝箱应产出金币 + 火漆 + 枪锋 + 星尘 (${chestOpen.message})`,
  );

  // 凑满 3 冠开皇冠宝箱（保底鎏金及以上枪锋 + 3 火漆 + 星盘铭石/星尘）
  for (let i = 0; i < CROWN_CHEST_TARGET; i += 1) {
    if (store.getState().crownProgress >= CROWN_CHEST_TARGET) break;
    store.recordMatch({
      matchId: `crown-fill-${i}`,
      mode: 'arenaBrawl',
      hero: 'hook',
      winner: 'red',
      playerTeam: 'red',
      practice: false,
      scoreText: '6:1',
      nowMs: T0 + 30000 + i * 1000,
    });
    store.autoClaimPendingLoot();
  }
  const crownRes = store.openCrownChest();
  assert(
    crownRes.ok &&
      Boolean(crownRes.gearGranted) &&
      (crownRes.gearGranted!.rarity === 'gilded' || crownRes.gearGranted!.rarity === 'royal') &&
      (crownRes.waxGranted ?? 0) >= 3 &&
      Boolean(crownRes.astrolabeBonus && crownRes.astrolabeBonus.stardust > 0),
    '皇冠宝箱应保底掉落鎏金/皇家传奇枪锋并附赠 3 枚火漆与星盘星尘',
  );

  // 铁匠铺：枪锋锁条重铸 + 淬火升品至皇家传奇 + 一键熔炼冗余保护
  store.gmUnlockAll();
  store.gmGrantGearPack();
  store.gmAdjustGold(2000);

  const gildedOrRoyal = store
    .getState()
    .gearInventory.find((g) => g.rarity === 'gilded' || g.rarity === 'royal');
  assert(Boolean(gildedOrRoyal), 'GM 战具礼包应包含鎏金或皇家传奇枪锋');
  const lockRes = store.toggleGearSubLock(gildedOrRoyal!.uid, 0);
  assert(lockRes.ok, '鎏金/皇家传奇枪锋应支持锁定第 1 条副词条');
  const lockedSubBefore = { ...gildedOrRoyal!.subStats[0]! };
  const refRes = store.reforgeGear(gildedOrRoyal!.uid, () => 0.91);
  assert(refRes.ok && Boolean(refRes.item), '锁条重铸应成功');
  assert(
    refRes.item!.subStats[0]!.kind === lockedSubBefore.kind &&
      refRes.item!.subStats[0]!.value === lockedSubBefore.value,
    '锁定的副词条在重铸后必须原样保留',
  );

  // 淬火升品：生铁 -> 精钢 -> 鎏金 -> 皇家传奇
  const ironPiece = store.getState().gearInventory.find((g) => g.rarity === 'iron');
  assert(Boolean(ironPiece), '仓库应包含生铁枪锋以验证淬火升品链路');
  const curId = ironPiece!.uid;
  for (const expected of GEAR_RARITIES.slice(1)) {
    const tRes = store.temperGear(curId, () => 0.65);
    assert(tRes.ok && tRes.item?.rarity === expected, `淬火升品应晋升至 ${expected}`);
  }

  // 一键熔炼冗余保护已装备件与传奇件
  const eqHookBefore = store.getHeroGearList('hook').map((g) => g.uid);
  const royalCountBefore = store.getState().gearInventory.filter((g) => g.rarity === 'royal').length;
  store.salvageRedundantGear();
  const invAfter = store.getState().gearInventory;
  for (const uid of eqHookBefore) {
    assert(invAfter.some((g) => g.uid === uid), '一键熔炼冗余绝不能熔掉已装备枪锋');
  }
  assert(
    invAfter.filter((g) => g.rarity === 'royal').length === royalCountBefore,
    '一键熔炼冗余绝不能熔掉皇家传奇枪锋',
  );

  // 4) 三柱战备独立校验：枪锋百炼熟练度/铭刻 + 王庭圣印星盘空间解谜/旋转/凝练/拆解/解封
  const diffStore = createMetaStore(makeMemoryStorage());
  diffStore.gmUnlockAll();
  diffStore.gmGrantGearPack();
  diffStore.gmAdjustGold(3000);

  const freshLance = diffStore
    .getState()
    .gearInventory.find((g) => g.slot === 'lance' && (g.masteryXp ?? 0) === 0);
  assert(Boolean(freshLance), '应存在初始 Lv.1 枪锋用于验证熟练度与铭刻解锁');
  assert(diffStore.equipGear('hook', freshLance!.uid).ok, '应成功装备 Lv.1 枪锋给钩刺');

  const earlyEngrave = diffStore.engraveLance(freshLance!.uid, 'keen_edge');
  assert(!earlyEngrave.ok, '熟练度不足 Lv.2 时不得提前篆刻战术铭刻');

  const battleRes = diffStore.recordMatch({
    matchId: 'lance-mastery-m1',
    mode: 'arenaBrawl',
    hero: 'hook',
    winner: 'red',
    playerTeam: 'red',
    practice: false,
    scoreText: '6:2',
    kills: 4,
    nowMs: T0 + 90000,
  });
  assert(
    Boolean(battleRes.lanceMastery) &&
      battleRes.lanceMastery!.xpGained >= 60 &&
      battleRes.lanceMastery!.levelAfter >= 2,
    `胜局 + 4 杀应使 Lv.1 枪锋获得 >=60 熟练度并升至 Lv.2（实际 ${JSON.stringify(battleRes.lanceMastery)}）`,
  );

  const modsBeforeEngrave = diffStore.getHeroGearMods('hook');
  const engraveOk = diffStore.engraveLance(freshLance!.uid, 'keen_edge');
  assert(engraveOk.ok && engraveOk.item?.engravingId === 'keen_edge', '达 Lv.2 后应成功篆刻「锐锋破甲」');
  const modsAfterEngrave = diffStore.getHeroGearMods('hook');
  assert(
    modsAfterEngrave.spearDmgPct > modsBeforeEngrave.spearDmgPct + 0.03 &&
      modsAfterEngrave.breakerPenRatio > modsBeforeEngrave.breakerPenRatio,
    '篆刻「锐锋破甲」应真实提升枪尖伤与破甲穿透',
  );
  const honeOk = diffStore.honeLanceMastery(freshLance!.uid);
  assert(honeOk.ok && (honeOk.item?.masteryXp ?? 0) > (engraveOk.item?.masteryXp ?? 0), '磨砺淬锋应提升枪锋熟练度');

  // 4b) 王庭圣印星盘：纯函数空间评估（相邻光弧 / 三连圣阵 / 纯色六芒 / 对角星弦 / 旋转对齐12点坐骑血统指针）
  const syntheticSigils: OwnedSigilStone[] = [
    { uid: 's_c1', templateId: 'crimson_edge', tier: 2, obtainedAt: 1 },
    { uid: 's_c2', templateId: 'crimson_charge', tier: 2, obtainedAt: 2 },
    { uid: 's_c3', templateId: 'crimson_wrath', tier: 2, obtainedAt: 3 },
    { uid: 's_b1', templateId: 'bastion_hp', tier: 2, obtainedAt: 4 },
    { uid: 's_a1', templateId: 'astral_bounce', tier: 2, obtainedAt: 5 },
    { uid: 's_c4', templateId: 'crimson_edge', tier: 2, obtainedAt: 6 },
    { uid: 's_c5', templateId: 'crimson_charge', tier: 2, obtainedAt: 7 },
    { uid: 's_c6', templateId: 'crimson_wrath', tier: 2, obtainedAt: 8 },
  ];
  const hookMount = diffStore.getHeroEffectiveMount('hook').mount;
  // 钩刺 GM 满档已结契 phoenix_gryphon (赤焰 + 苍岚双血统 -> 匹配 crimson 或 astral)
  assert(Boolean(hookMount), 'GM 满档钩刺应有有效坐骑用于测试 12 点钟血统指针');
  const hookMountSpec = MOUNT_SPECIES[hookMount!.speciesId];
  const hookMountLineages = hookMountSpec.parents
    ? [...new Set([hookMountSpec.lineage, ...hookMountSpec.parents])]
    : [hookMountSpec.lineage];

  // 槽0,1,2放炽战(三连同色 + 与战神怒火徽同源 -> coreMul=1.30)，槽3放坚壁(与槽0构成赤壁对角弦)，槽4放星枢(与槽1构成炽星对角弦)
  const triadEval = evaluateHeroAstrolabe(
    {
      coreId: 'crest_warlord',
      sockets: ['s_c1', 's_c2', 's_c3', 's_b1', 's_a1', null],
      wheelStep: 0,
    },
    syntheticSigils,
    6,
    hookMountLineages,
  );
  assert(
    triadEval.triadArcs.length >= 1 &&
      triadEval.triadArcs[0]!.school === 'crimson' &&
      !triadEval.allSameSchool &&
      Math.abs(triadEval.coreMul - 1.3) < 0.001,
    `同色三连 + 同源主徽核应触发 1.30× 圣阵倍率（实际 ${triadEval.triadArcs.length} / ${triadEval.coreMul}）`,
  );
  assert(
    triadEval.adjacentLinks.length >= 2,
    `连续 3 颗炽战铭石应激活至少 2 条相邻同色光弧（实际 ${triadEval.adjacentLinks.length}）`,
  );
  assert(
    triadEval.diagonalChords.some((c) => c.def.id === 'crimson_bastion') &&
      triadEval.diagonalChords.some((c) => c.def.id === 'crimson_astral'),
    '槽0↔3(赤壁) 与 槽1↔4(炽星) 应同时点亮两条跨派星弦',
  );
  assert(
    triadEval.pointerMatched && triadEval.topSlot === 0,
    'wheelStep=0 时槽0(炽战)位于 12 点钟，应与赤焰神驹血统指针匹配',
  );

  // 旋转盘面使槽3(坚壁)转至 12 点钟 -> 与赤焰+苍岚双亲不匹配；再转使槽4(星枢)至 12 点钟 -> 苍岚血统再次点亮指针！
  const rotatedBastionEval = evaluateHeroAstrolabe(
    {
      coreId: 'crest_warlord',
      sockets: ['s_c1', 's_c2', 's_c3', 's_b1', 's_a1', null],
      wheelStep: 3, // slotAtTopPointer(3) = (-3 mod 6) = 3 -> 槽3(坚壁)落于 12 点钟
    },
    syntheticSigils,
    6,
    hookMountLineages,
  );
  assert(
    rotatedBastionEval.topSlot === 3 && !rotatedBastionEval.pointerMatched,
    '旋转 3 格将坚壁铭石转至 12 点钟时，赤焰+苍岚神驹指针应熄灭',
  );
  const rotatedAstralEval = evaluateHeroAstrolabe(
    {
      coreId: 'crest_warlord',
      sockets: ['s_c1', 's_c2', 's_c3', 's_b1', 's_a1', null],
      wheelStep: 2, // slotAtTopPointer(2) = (-2 mod 6) = 4 -> 槽4(星枢)落于 12 点钟
    },
    syntheticSigils,
    6,
    hookMountLineages,
  );
  assert(
    rotatedAstralEval.topSlot === 4 && rotatedAstralEval.pointerMatched,
    '旋转至星枢铭石落于 12 点钟时，异变神驹苍岚血统应同样点亮指针（双血统兼容）',
  );
  const modsMatched = compileAstrolabeModifiers(triadEval, 4);
  const modsUnmatched = compileAstrolabeModifiers(rotatedBastionEval, 4);
  assert(
    modsMatched.spearDmgPct > modsUnmatched.spearDmgPct,
    '12 点钟坐骑血统指针点亮后顶孔 ×1.5 与三柱血脉共振应真实拉升属性',
  );

  // 六孔纯色大圣阵应触发 1.35× 最高倍率
  const pure6Eval = evaluateHeroAstrolabe(
    {
      coreId: 'crest_warlord',
      sockets: ['s_c1', 's_c2', 's_c3', 's_c4', 's_c5', 's_c6'],
      wheelStep: 0,
    },
    syntheticSigils,
    6,
    hookMountLineages,
  );
  assert(
    pure6Eval.allSameSchool && Math.abs(pure6Eval.coreMul - 1.35) < 0.001,
    `六孔纯色应激活纯色大圣阵 1.35×（实际 allSame=${pure6Eval.allSameSchool} / ${pure6Eval.coreMul}）`,
  );

  // 4c) MetaStore 星盘交互闭环：解封孔位 #5/#6、解锁圣徽核、镶嵌、旋转、三合一凝练（原地升级已镶嵌铭石）、星尘拆解
  const astroStore = createMetaStore(makeMemoryStorage());
  assert(astroStore.getState().astrolabeUnlockedSlots === 4, '新档星盘应初始开放 4 孔');
  assert(!astroStore.socketHeroSigil('hook', 4, astroStore.getState().astrolabeSigils[0]!.uid).ok, '未解封孔 #5 不可镶嵌');
  assert(!astroStore.equipHeroCrestCore('hook', 'crest_echo').ok, '未解锁的中央圣徽核不可装备');

  const freshUnlockStore = createMetaStore(makeMemoryStorage());
  const rawFresh = JSON.parse(freshUnlockStore.exportSaveJson()) as { state: Record<string, unknown> };
  rawFresh.state.astrolabeStardust = 240;
  rawFresh.state.astrolabeSigils = [
    { uid: 'c_1', templateId: 'crimson_edge', tier: 1, obtainedAt: 1 },
    { uid: 'c_2', templateId: 'crimson_edge', tier: 1, obtainedAt: 2 },
    { uid: 'c_3', templateId: 'crimson_edge', tier: 1, obtainedAt: 3 },
    { uid: 'idle_1', templateId: 'bastion_hp', tier: 1, obtainedAt: 4 },
  ];
  assert(freshUnlockStore.importSaveJson(JSON.stringify(rawFresh)).ok, '导入星盘测试档应成功');

  const unlock5 = freshUnlockStore.unlockNextAstrolabeSlot();
  assert(unlock5.ok && freshUnlockStore.getState().astrolabeUnlockedSlots === 5, '消耗 45 星尘应解封星盘孔 #5');
  const unlock6 = freshUnlockStore.unlockNextAstrolabeSlot();
  assert(unlock6.ok && freshUnlockStore.getState().astrolabeUnlockedSlots === 6, '消耗 75 星尘应解封星盘孔 #6');
  const unlockCore = freshUnlockStore.unlockCrestCore('crest_echo');
  assert(unlockCore.ok && freshUnlockStore.getState().astrolabeCores.includes('crest_echo'), '星尘解锁余韵返冷章应成功');
  assert(freshUnlockStore.equipHeroCrestCore('hook', 'crest_echo').ok, '应成功切换钩刺中央圣徽核为余韵返冷章');

  // 镶嵌 c_1 到孔 0，然后三合一凝练 crimson_edge I -> II：应原地升级且保持孔 0 指向同一升级铭石
  assert(freshUnlockStore.socketHeroSigil('hook', 0, 'c_1').ok, '应成功将 c_1 镶嵌到孔 0');
  assert(!freshUnlockStore.salvageSigilStone('c_1').ok, '已镶嵌中的铭石禁止直接拆解为星尘');
  const groups = findCondensableSigilGroups(freshUnlockStore.getState().astrolabeSigils);
  assert(groups.length === 1 && groups[0]!.templateId === 'crimson_edge', '应识别出 1 组可三合一凝练的炽锋铭石');
  const condRes = freshUnlockStore.condenseSigilGroup('crimson_edge', 1);
  assert(condRes.ok && condRes.promoted?.tier === 2, '三合一凝练应产出 II 阶炽锋铭石');
  const hookLoadoutAfterCond = freshUnlockStore.getHeroAstrolabe('hook');
  assert(
    hookLoadoutAfterCond.sockets[0] === condRes.promoted!.uid,
    '三合一凝练应原地保留已镶嵌槽位指向升级后的 II 阶铭石',
  );

  // 免费旋转 60° 校验
  const rotRes = freshUnlockStore.rotateHeroAstrolabe('hook', 1);
  assert(rotRes.ok && freshUnlockStore.getHeroAstrolabe('hook').wheelStep === 1, '星盘顺时针旋转 60° 应将 wheelStep 推进至 1');

  // 拆解闲置铭石获得星尘
  const dustBeforeSalvage = freshUnlockStore.getState().astrolabeStardust;
  const salRes = freshUnlockStore.salvageSigilStone('idle_1');
  assert(
    salRes.ok && freshUnlockStore.getState().astrolabeStardust > dustBeforeSalvage,
    '拆解闲置铭石应返还星尘',
  );

  // GM 星盘大礼包校验
  assert(astroStore.gmGrantAstrolabePack().ok, 'GM 赐予星盘礼包应成功');
  assert(
    astroStore.getState().astrolabeCores.length === CREST_CORE_IDS.length &&
      astroStore.getState().astrolabeUnlockedSlots === ASTROLABE_SLOT_COUNT,
    'GM 星盘礼包应解锁全 5 款中央圣徽核并解封 6 孔',
  );

  // 4d) 旧档铁匠铺圣徽无损自动迁移校验（不清空存档、自动折算核心+铭石+星尘+迁移提示）
  const legacySavePayload = {
    version: 10,
    trophies: 640,
    gold: 500,
    unlockedHeroes: ['hook', 'ring'],
    gearInventory: [
      {
        uid: 'leg_lance_1',
        templateId: 'lance_siege',
        slot: 'lance',
        rarity: 'gilded',
        subStats: [{ kind: 'spearDmgPct', value: 0.06, rollQuality: 0.7 }],
        lockedSubs: [],
        obtainedAt: 1000,
        masteryXp: 120,
        engravingId: 'keen_edge',
      },
      {
        uid: 'leg_crest_1',
        templateId: 'crest_warlord',
        slot: 'crest',
        rarity: 'royal',
        subStats: [{ kind: 'maxHpFlat', value: 28, rollQuality: 0.8 }],
        lockedSubs: [],
        obtainedAt: 1001,
        attuneLevel: 2,
      },
      {
        uid: 'leg_crest_2',
        templateId: 'crest_echo',
        slot: 'crest',
        rarity: 'gilded',
        subStats: [{ kind: 'ccResistPct', value: 0.14, rollQuality: 0.7 }],
        lockedSubs: [],
        obtainedAt: 1002,
        attuneLevel: 1,
      },
    ],
    equippedGear: {
      hook: { lance: 'leg_lance_1', crest: 'leg_crest_1', crestSub: 'leg_crest_2' },
    },
  };
  const migratedStore = createMetaStore(makeMemoryStorage());
  const migImport = migratedStore.importSaveJson(JSON.stringify(legacySavePayload));
  assert(migImport.ok, `旧版含铁匠铺圣徽的存档应无损导入迁移：${migImport.message}`);
  const migState = migratedStore.getState();
  assert(
    migState.gearInventory.length === 1 && migState.gearInventory[0]!.uid === 'leg_lance_1',
    `旧版圣徽应从铁匠铺背包彻底迁出，仅保留枪锋（实际 ${migState.gearInventory.length} 件）`,
  );
  assert(
    migState.astrolabeCores.includes('crest_warlord') && migState.astrolabeCores.includes('crest_echo'),
    '旧版拥有的战神怒火徽与余韵返冷章应自动永久解锁对应中央圣徽核',
  );
  assert(
    migState.astrolabeSigils.length >= 2 && migState.astrolabeStardust > 30,
    `旧版圣徽品阶与注灵应折算为星纹铭石与星尘补偿（铭石 ${migState.astrolabeSigils.length} 颗，星尘 ${migState.astrolabeStardust}）`,
  );
  assert(
    migratedStore.getHeroAstrolabe('hook').coreId === 'crest_warlord',
    '钩刺原装备的主圣徽应自动装配到其圣印星盘中央',
  );
  const migNotice = migratedStore.consumeCrestMigrationNotice();
  assert(Boolean(migNotice && migNotice.includes('王庭圣印星盘')), `应生成旧版圣徽无损迁移提示（实际 ${migNotice}）`);

  // 4e) 存档导出/导入无损保留枪锋熟练度/铭刻 + 圣印星盘全字段
  const exported = freshUnlockStore.exportSaveJson();
  const restoreStore = createMetaStore(makeMemoryStorage());
  const importRes = restoreStore.importSaveJson(exported);
  assert(importRes.ok, `含三柱星盘养成数据的存档应无损导入：${importRes.message}`);
  assert(
    restoreStore.getState().astrolabeUnlockedSlots === 6 &&
      restoreStore.getState().astrolabeCores.includes('crest_echo') &&
      restoreStore.getHeroAstrolabe('hook').coreId === 'crest_echo' &&
      restoreStore.getHeroAstrolabe('hook').wheelStep === 1 &&
      restoreStore.getHeroAstrolabe('hook').sockets[0] === condRes.promoted!.uid,
    '导入后应完整还原圣印星盘孔位、中央圣徽核、旋转角度与镶嵌铭石',
  );

  // 补充校验枪锋熟练度与铭刻导出/导入无损保留
  const lanceExport = diffStore.exportSaveJson();
  const lanceRestore = createMetaStore(makeMemoryStorage());
  assert(lanceRestore.importSaveJson(lanceExport).ok, '含枪锋熟练度与铭刻的存档应无损导入');
  const restoredLance = lanceRestore.getHeroGear('hook').lance;
  assert(
    restoredLance?.engravingId === 'keen_edge' && (restoredLance.masteryXp ?? 0) > 60,
    '导入后应完整还原枪锋熟练度与战术铭刻',
  );
}

