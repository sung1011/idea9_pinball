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
  // 1) 13 款骑士战具图鉴完整性与 4 品质编译校验（含余韵返冷章）
  assert(GEAR_TEMPLATE_IDS.length === 13, `应有 13 款骑士战具，实际 ${GEAR_TEMPLATE_IDS.length}`);
  for (const slot of GEAR_SLOTS) {
    const count = GEAR_TEMPLATE_IDS.filter((id) => GEAR_TEMPLATES[id].slot === slot).length;
    const expected = slot === 'crest' ? 5 : 4;
    assert(count === expected, `槽位 ${slot} 应有 ${expected} 款原型，实际 ${count}`);
  }
  const fixedRng = () => 0.72;
  const fullRoyalSet: OwnedGearItem[] = [
    rollGearItem({ templateId: 'lance_rebound', rarity: 'royal', rng: fixedRng, nowMs: 1 }),
    rollGearItem({ templateId: 'saddle_ricochet', rarity: 'royal', rng: fixedRng, nowMs: 2 }),
    rollGearItem({ templateId: 'crest_warlord', rarity: 'royal', rng: fixedRng, nowMs: 3 }),
  ];
  assert(
    fullRoyalSet.every((g) => g.subStats.length === 2),
    '皇家传奇战具应自带 2 条副词条',
  );
  const modsMeadow = compileGearModifiers(fullRoyalSet, 0);
  const modsHigh = compileGearModifiers(fullRoyalSet, 4);
  assert(modsMeadow.wallBounceSpeed > 0 && modsHigh.wallBounceSpeed > 0, '弹射金蹄铁应提供撞墙提速');
  assert(
    modsHigh.maxHpFlat >= modsMeadow.maxHpFlat &&
      modsHigh.spearDmgPct >= modsMeadow.spearDmgPct,
    '青草校场 0.75× 副词条保护后高段位副词条加成应 >= 青草校场',
  );
  assert(
    generateBotGearLoadout('hook', 0).length === 0 && generateBotGearLoadout('hook', 3).length === 3,
    'AI 战具仅在白银及以上段位启用',
  );

  // 2) 物理与战斗引擎真实生效校验
  // 2a) 撞墙加速 + 回马银枪弹射暴击窗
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

  const gearedRunner = createBallBody({
    x: wallX,
    y: 12,
    vx: 6.2,
    vy: 1.0,
    color: 0xe04f3e,
    team: 'red',
    hero: 'hook',
  });
  attachGearModsToBall(gearedRunner, modsHigh, { resetHp: true, applyStartUlt: true });
  resolveArenaWall(gearedRunner);
  const gearedSpeed = Math.hypot(gearedRunner.vx, gearedRunner.vy);
  assert(
    gearedSpeed > plainSpeed + 0.4,
    `弹射金蹄铁应显著提升撞墙反弹速度 (${gearedSpeed.toFixed(2)} vs ${plainSpeed.toFixed(2)})`,
  );
  assert((gearedRunner.gearReboundCritRemain ?? 0) > 1.0, '回马银枪撞墙后应进入弹射暴击窗口');

  // 2b) 重甲镇岳鞍：强控时长缩减
  const ccPlain = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'nail' });
  const ccBastion = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'nail' });
  const bastionMods = compileGearModifiers(
    [rollGearItem({ templateId: 'saddle_bastion', rarity: 'royal', rng: fixedRng, nowMs: 4 })],
    4,
  );
  attachGearModsToBall(ccBastion, bastionMods, { resetHp: true });
  const plainCc = applyHardCc(ccPlain, 1.2, 10);
  const bastionCc = applyHardCc(ccBastion, 1.2, 10);
  assert(
    bastionCc < plainCc - 0.15,
    `重甲镇岳鞍应缩减硬控时长 (${bastionCc.toFixed(2)} vs ${plainCc.toFixed(2)})`,
  );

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
}
