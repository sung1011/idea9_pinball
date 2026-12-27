import { arenaWidth } from './arenaBounds';
import { createBallBody } from './ballBody';
import { SPEAR_TIP_CD } from './constants';
import { applyHardCc } from './hardCc';
import { applyCollisionCombat } from './collisionDamage';
import { resolveArenaWall } from './wallBounce';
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
  // 1) 9 款铁匠铺战具图鉴完整性与 4 品质编译校验（4 枪锋 + 5 圣徽；马具已完整进化并入皇家马厩）
  assert(GEAR_TEMPLATE_IDS.length === 9, `应有 9 款铁匠铺战具，实际 ${GEAR_TEMPLATE_IDS.length}`);
  assert(GEAR_SLOTS.length === 2, `铁匠铺应有 2 个槽位（枪锋/圣徽），实际 ${GEAR_SLOTS.length}`);
  for (const slot of GEAR_SLOTS) {
    const count = GEAR_TEMPLATE_IDS.filter((id) => GEAR_TEMPLATES[id].slot === slot).length;
    const expected = slot === 'crest' ? 5 : 4;
    assert(count === expected, `槽位 ${slot} 应有 ${expected} 款原型，实际 ${count}`);
  }
  const fixedRng = () => 0.72;
  const fullRoyalSet: OwnedGearItem[] = [
    rollGearItem({ templateId: 'lance_rebound', rarity: 'royal', rng: fixedRng, nowMs: 1 }),
    rollGearItem({ templateId: 'crest_warlord', rarity: 'royal', rng: fixedRng, nowMs: 3 }),
  ];
  assert(
    fullRoyalSet.every((g) => g.subStats.length === 2),
    '皇家传奇战具应自带 2 条副词条',
  );
  const modsMeadow = compileGearModifiers(fullRoyalSet, 0);
  const modsHigh = compileGearModifiers(fullRoyalSet, 4);
  assert(
    modsHigh.maxHpFlat >= modsMeadow.maxHpFlat &&
      modsHigh.spearDmgPct >= modsMeadow.spearDmgPct,
    '青草校场 0.75× 副词条保护后高段位副词条加成应 >= 青草校场',
  );
  assert(
    generateBotGearLoadout('hook', 0).length === 0 && generateBotGearLoadout('hook', 3).length === 2,
    'AI 铁匠铺战具仅在白银及以上段位启用（枪锋+圣徽双槽，避免与坐骑双叠加）',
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
    ...fullRoyalSet[0]!,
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

  // 2d) 四枚圣徽战斗钩子：怒火徽 / 不屈荆棘章 / 饮血爵 / 余震共鸣石
  const crestBall = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'hook' });
  const enemyBall = createBallBody({ x: 11.4, y: 10, color: 0x4a89f3, team: 'blue', hero: 'ring' });
  const allCrestMods = compileGearModifiers(
    [
      rollGearItem({ templateId: 'crest_warlord', rarity: 'royal', rng: fixedRng, nowMs: 6 }),
      rollGearItem({ templateId: 'crest_aegis', rarity: 'royal', rng: fixedRng, nowMs: 7 }),
      rollGearItem({ templateId: 'crest_chalice', rarity: 'royal', rng: fixedRng, nowMs: 8 }),
      rollGearItem({ templateId: 'crest_resonance', rarity: 'royal', rng: fixedRng, nowMs: 9 }),
    ],
    4,
  );
  attachGearModsToBall(crestBall, allCrestMods, { resetHp: true, applyStartUlt: true });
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

  const echoMods = compileGearModifiers(
    [rollGearItem({ templateId: 'crest_echo', rarity: 'royal', rng: fixedRng, nowMs: 10 })],
    4,
  );
  const echoBall = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'hook' });
  attachGearModsToBall(echoBall, echoMods, { resetHp: true });
  const missRefund = triggerGearOnSkillMiss(echoBall, 1, 8);
  assert(
    missRefund >= 3.0 &&
      (echoBall.pendingSlotCdRefunds?.[0] ?? 0) >= 3.0 &&
      (echoBall.gearMissFollowRemain ?? 0) >= 2.9,
    '余韵返冷章应在技能挥空时返还该槽位冷却并武装下次枪尖增伤',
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

  const mem = makeMemoryStorage();
  const store = createMetaStore(mem);
  const startWax = store.getState().reforgeWax;
  assert(startWax >= 3, `新档应赠送至少 3 枚重铸火漆，实际 ${startWax}`);

  const T0 = 1_700_000_000_000;
  // 高光胜利 -> 3 选 1 战利品翻牌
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
  assert(Boolean(m1.lootDraft) && m1.lootDraft!.candidates.length === 3, '高光战勋胜利应生成 3 选 1 战利品翻牌');
  assert(!store.getState().pendingLootDraft!.revealed, '翻牌初始应处于未启封状态');
  store.revealPendingLoot();
  assert(store.getState().pendingLootDraft!.revealed, 'revealPendingLoot 应翻开火漆牌');
  const pickUid = store.getState().pendingLootDraft!.candidates[0]!.uid;
  const claimed = store.claimPendingLoot(pickUid, 'hook');
  assert(claimed.ok && claimed.item?.uid === pickUid, '领取翻牌战具应成功');
  assert(store.getHeroGear('hook')[claimed.item!.slot]?.uid === pickUid, '一键装备应将战具装配至勾刺对应槽位');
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
  assert(store.getState().pendingLootDraft !== null, '败局也应生成保底火漆战利品');
  const autoClaim = store.autoClaimPendingLoot();
  assert(autoClaim.ok && store.getState().pendingLootDraft === null, 'autoClaimPendingLoot 应静默领取不丢掉落');

  // 段位宝箱 & 皇冠宝箱产出战具与火漆
  store.gmInstantReadyChests(T0 + 25000);
  const chestOpen = store.openBattleChest(0, T0 + 26000);
  assert(
    chestOpen.ok && Boolean(chestOpen.gearGranted) && (chestOpen.waxGranted ?? 0) >= 1,
    `段位宝箱应产出金币 + 火漆 + 骑士战具 (${chestOpen.message})`,
  );

  // 凑满 3 冠开皇冠宝箱（保底鎏金及以上 + 3 火漆）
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
      (crownRes.waxGranted ?? 0) >= 3,
    '皇冠宝箱应保底掉落鎏金/皇家传奇战具并附赠 3 枚火漆',
  );

  // 铁匠铺：独立英雄配装 + 锁条重铸 + 淬火升品至皇家传奇 + 一键熔炼冗余保护
  store.gmUnlockAll();
  store.gmGrantGearPack();
  store.gmAdjustGold(2000);

  const gildedOrRoyal = store
    .getState()
    .gearInventory.find((g) => g.rarity === 'gilded' || g.rarity === 'royal');
  assert(Boolean(gildedOrRoyal), 'GM 战具礼包应包含鎏金或皇家传奇战具');
  const lockRes = store.toggleGearSubLock(gildedOrRoyal!.uid, 0);
  assert(lockRes.ok, '鎏金/皇家传奇战具应支持锁定第 1 条副词条');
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
  assert(Boolean(ironPiece), '仓库应包含生铁件以验证淬火升品链路');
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
    assert(invAfter.some((g) => g.uid === uid), '一键熔炼冗余绝不能熔掉已装备战具');
  }
  assert(
    invAfter.filter((g) => g.rarity === 'royal').length === royalCountBefore,
    '一键熔炼冗余绝不能熔掉皇家传奇战具',
  );

  // 4) 三柱战备分化校验：枪锋百炼熟练度/铭刻 + 圣徽双印套装共鸣/注灵/三柱坐骑共振 + 无损存档读写
  const diffStore = createMetaStore(makeMemoryStorage());
  diffStore.gmUnlockAll();
  diffStore.gmGrantGearPack();
  diffStore.gmAdjustGold(3000);

  const freshLance = diffStore
    .getState()
    .gearInventory.find((g) => g.slot === 'lance' && (g.masteryXp ?? 0) === 0);
  assert(Boolean(freshLance), '应存在初始 Lv.1 枪锋用于验证熟练度与铭刻解锁');
  assert(diffStore.equipGear('hook', freshLance!.uid).ok, '应成功装备 Lv.1 枪锋给钩刺');

  // Lv.1 未解锁铭刻时应被拒绝
  const earlyEngrave = diffStore.engraveLance(freshLance!.uid, 'keen_edge');
  assert(!earlyEngrave.ok, '熟练度不足 Lv.2 时不得提前篆刻战术铭刻');

  // PvP 实战自动增长枪锋熟练度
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

  // 磨砺淬锋进一步成长 & 铭刻生效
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

  // 圣徽双印套装共鸣（同源炽战双印 + 跨派炽星协鸣 + 三柱坐骑共振 + 圣印注灵）
  const warlordCrest = diffStore.getState().gearInventory.find((g) => g.templateId === 'crest_warlord');
  const chaliceCrest = diffStore.getState().gearInventory.find((g) => g.templateId === 'crest_chalice');
  const echoCrest = diffStore.getState().gearInventory.find((g) => g.templateId === 'crest_echo');
  assert(Boolean(warlordCrest && chaliceCrest && echoCrest), 'GM 战具库应包含战神/饮血/余韵圣徽');

  assert(diffStore.equipGear('hook', warlordCrest!.uid).ok, '应成功装备战神怒火徽为主圣徽');
  const modsSingleCrest = diffStore.getHeroGearMods('hook');
  // 钩刺 GM 满档已结契赤焰/苍岚双血统神兽 phoenix_gryphon -> 应自动点亮炽战三柱血脉共振
  const resBeforeSub = diffStore.getHeroCrestResonance('hook');
  assert(
    resBeforeSub.mountHarmonyActive && resBeforeSub.primarySchool === 'crimson_oath',
    '赤焰双亲神驹与炽战圣徽应自动点亮「炎枪炽徽 · 三柱共振」',
  );

  // 拒绝把主圣徽自身或同原型装入辅共鸣槽
  assert(!diffStore.equipCrestSub('hook', warlordCrest!.uid).ok, '主圣徽自身不得重复装配至辅共鸣槽');

  // 装配饮血爵作为辅共鸣 -> 激活炽战同源双印
  assert(diffStore.equipCrestSub('hook', chaliceCrest!.uid).ok, '应成功装配饮血爵为辅共鸣圣徽');
  const resCrimson2pc = diffStore.getHeroCrestResonance('hook');
  assert(
    resCrimson2pc.setId === 'crimson_2pc' && resCrimson2pc.setKind === 'pure',
    `战神+饮血应激活炽战同源双印（实际 ${resCrimson2pc.setId}）`,
  );
  const modsCrimson2pc = diffStore.getHeroGearMods('hook');
  assert(
    modsCrimson2pc.killHealHp > modsSingleCrest.killHealHp && modsCrimson2pc.startUlt >= modsSingleCrest.startUlt,
    '炽战双印应提升击破回血与初始怒气',
  );

  // 圣印注灵升级应提升主机制与共鸣系数
  const attuneTarget = chaliceCrest!.uid;
  const attRes = diffStore.attuneCrest(attuneTarget);
  assert(attRes.ok && attRes.item?.attuneLevel === 1, '圣印注灵应将圣徽升至 +1');

  // 切换为炽星跨派协鸣（战神+余韵）并验证 triggerGearOnUltCast 触发增伤窗
  assert(diffStore.equipCrestSub('hook', echoCrest!.uid).ok, '应可切换辅共鸣为余韵返冷章激活炽星协鸣');
  assert(diffStore.getHeroCrestResonance('hook').setId === 'crimson_astral', '战神+余韵应激活「炽星协鸣」');
  const astralBall = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'hook' });
  attachGearModsToBall(astralBall, diffStore.getHeroGearMods('hook'), { resetHp: true });
  const astralUltTag = triggerGearOnUltCast(astralBall);
  assert(
    astralUltTag !== null && (astralBall.gearUltBuffRemain ?? 0) >= 3.5,
    '炽星协鸣施放必杀应激活 3.5s 枪尖增伤窗',
  );

  // 一键熔炼冗余保护辅共鸣圣徽
  diffStore.salvageRedundantGear();
  assert(
    diffStore.getHeroCrestSub('hook')?.uid === echoCrest!.uid,
    '一键熔炼冗余绝不能熔掉已装配的辅共鸣圣徽',
  );

  // 存档导出/导入无损保留 masteryXp / engravingId / attuneLevel / crestSub
  const exported = diffStore.exportSaveJson();
  const restoreStore = createMetaStore(makeMemoryStorage());
  const importRes = restoreStore.importSaveJson(exported);
  assert(importRes.ok, `含三柱养成数据的存档应无损导入：${importRes.message}`);
  const restoredLance = restoreStore.getHeroGear('hook').lance;
  const restoredSub = restoreStore.getHeroCrestSub('hook');
  const restoredAttuned = restoreStore.getState().gearInventory.find((g) => g.uid === attuneTarget);
  assert(
    restoredLance?.engravingId === 'keen_edge' &&
      (restoredLance.masteryXp ?? 0) > 60 &&
      restoredSub?.uid === echoCrest!.uid &&
      restoredAttuned?.attuneLevel === 1,
    '导入后应完整还原枪锋熟练度/铭刻、辅共鸣圣徽与圣印注灵阶位',
  );
}
