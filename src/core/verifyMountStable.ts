import { arenaWidth } from './arenaBounds';
import { createBallBody, floorSpeedOf, openFineTune } from './ballBody';
import { applyHardCc } from './hardCc';
import { META_SAVE_KEY, META_SAVE_VERSION, createMetaStore, memoryMetaStorage } from './metaSave';
import {
  attachMountModsToBall,
  createMountCombatField,
  processMountCombatFrame,
} from './mountCombat';
import {
  MOUNT_DAILY_FREE_SUMMON_LIMIT,
  MOUNT_HYBRID_SPECIES,
  MOUNT_PITY_MAX,
  MOUNT_SPECIES,
  compileMountModifiers,
  createOwnedMount,
  hybridSpeciesForLineages,
  previewMountMerge,
  resolveMountMerge,
} from './mountStable';
import { resolveArenaWall } from './wallBounce';

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyMountStable] ${msg}`);
  }
}

/** 皇家马厩坐骑合成培养、马具手感融合、每英雄离格契约、御厩共鸣保底与旧档无损迁移全链路自检 */
export function verifyMountStable(): void {
  // 1. 跨血统 6 大异变配方顺序无关且完备
  assert(hybridSpeciesForLineages('ember', 'gale') === 'phoenix_gryphon', '赤焰+苍岚应匹配炽羽天鹫');
  assert(hybridSpeciesForLineages('gale', 'ember') === 'phoenix_gryphon', '跨系配方应顺序无关');
  assert(hybridSpeciesForLineages('ember', 'iron') === 'magma_rhino', '赤焰+玄铁应匹配熔炉战犀');
  assert(hybridSpeciesForLineages('ember', 'frost') === 'twin_unicorn', '赤焰+星霜应匹配冰焰独角兽');
  assert(hybridSpeciesForLineages('iron', 'gale') === 'storm_panther', '玄铁+苍岚应匹配罡风暗豹');
  assert(hybridSpeciesForLineages('iron', 'frost') === 'glacier_rhino', '玄铁+星霜应匹配曜冰铁犀');
  assert(hybridSpeciesForLineages('gale', 'frost') === 'aurora_gryphon', '苍岚+星霜应匹配极光圣鹫');
  assert(MOUNT_HYBRID_SPECIES.length === 6, '应完整定义 6 大跨系异变神兽');

  // 2. T5 战力与马具手感封顶 === T6 零数值溢价；低段位柔和折算；默认保留本命战兽剪影
  const m5 = createOwnedMount({ speciesId: 'phoenix_gryphon', tier: 5, slotIndex: 0, primaryGene: 'fiery' });
  const m6 = createOwnedMount({ speciesId: 'phoenix_gryphon', tier: 6, slotIndex: 1, primaryGene: 'fiery' });
  const mod5 = compileMountModifiers(m5, 4)!;
  const mod6 = compileMountModifiers(m6, 4)!;
  assert(
    mod5.powerScale === mod6.powerScale &&
      mod5.traitCdSec === mod6.traitCdSec &&
      mod5.haunchLaunchBurst === mod6.haunchLaunchBurst &&
      mod5.turnRatePct === mod6.turnRatePct,
    'T6 战斗强度与马具手感须与 T5 严格平齐',
  );
  assert(mod6.visualScale > mod5.visualScale, 'T6 视觉威武度应高于 T5');
  assert(mod5.spriteHeroId === 'chain', '未传 hero 时炽羽天鹫应映射到皇家狮鹫精灵包');
  assert(
    mod5.haunchRateBonus > 0 && mod5.turnRatePct > 0 && mod5.floorSpeedBonus > 0,
    '跨系异变神兽应同时融合双亲 60% 马具物理手感',
  );
  const modHookNative = compileMountModifiers(m5, 4, { hero: 'hook', preserveNativeBeast: true })!;
  assert(
    modHookNative.spriteHeroId === 'hook' && modHookNative.speciesSpriteHeroId === 'chain',
    '传入 hero 时默认应保留英雄本命战兽剪影',
  );
  const modLowArena = compileMountModifiers(m5, 0)!;
  assert(modLowArena.powerScale < mod5.powerScale, '见习草场应对高阶坐骑战力进行公平折算');

  // 2b. 四大基础血统马具物理手感在物理引擎中真实生效
  const frostMods = compileMountModifiers(
    createOwnedMount({ speciesId: 'frost', tier: 5, slotIndex: -1 }),
    4,
  )!;
  const ironMods = compileMountModifiers(
    createOwnedMount({ speciesId: 'iron', tier: 5, slotIndex: -1 }),
    4,
  )!;
  const galeMods = compileMountModifiers(
    createOwnedMount({ speciesId: 'gale', tier: 5, slotIndex: -1 }),
    4,
  )!;
  const wallX = arenaWidth() - 0.1;
  const plainWallBall = createBallBody({ x: wallX, y: 12, vx: 6.0, vy: 1.0, color: 0xe04f3e, team: 'red', hero: 'ring' });
  const frostWallBall = createBallBody({ x: wallX, y: 12, vx: 6.0, vy: 1.0, color: 0xe04f3e, team: 'red', hero: 'ring' });
  attachMountModsToBall(frostWallBall, frostMods);
  resolveArenaWall(plainWallBall);
  resolveArenaWall(frostWallBall);
  assert(
    Math.hypot(frostWallBall.vx, frostWallBall.vy) > Math.hypot(plainWallBall.vx, plainWallBall.vy) + 0.6,
    '星霜血统坐骑应提供真实弹墙提速手感',
  );
  openFineTune(plainWallBall);
  openFineTune(frostWallBall);
  assert(frostWallBall.fineTuneRemain > plainWallBall.fineTuneRemain + 0.1, '星霜血统应延长撞后强拧窗');

  const ccPlain = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'nail' });
  const ccIron = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'nail' });
  attachMountModsToBall(ccIron, ironMods);
  assert(applyHardCc(ccIron, 1.2, 10) < applyHardCc(ccPlain, 1.2, 10) - 0.15, '玄铁血统坐骑应缩减硬控时长');

  const plainGale = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'chain' });
  const mountedGale = createBallBody({ x: 10, y: 10, color: 0xe04f3e, team: 'red', hero: 'chain' });
  attachMountModsToBall(mountedGale, galeMods);
  assert(floorSpeedOf(mountedGale) > floorSpeedOf(plainGale) + 0.25, '苍岚血统坐骑应提升保底巡航速度');

  // 3. T3+ 跨系杂交保底 100% 必异变 + T4 双基因遗传
  const t3Ember = createOwnedMount({ speciesId: 'ember', tier: 3, slotIndex: 0, primaryGene: 'fiery' });
  const t3Gale = createOwnedMount({ speciesId: 'gale', tier: 3, slotIndex: 1, primaryGene: 'keen' });
  const pvPity = previewMountMerge({
    source: t3Ember,
    target: t3Gale,
    pityCount: MOUNT_PITY_MAX,
    useCatalyst: false,
  });
  assert(pvPity.canMerge && pvPity.mode === 'hybrid' && pvPity.pityGuaranteed, '满灵犀保底应 100% 触发异变');
  const merged = resolveMountMerge({
    source: t3Ember,
    target: t3Gale,
    pityCount: MOUNT_PITY_MAX,
    useCatalyst: false,
    freeSlotForBonus: 2,
    rng: () => 0.99,
  });
  assert(merged.mutated && merged.resultMount?.speciesId === 'phoenix_gryphon', '保底必出炽羽天鹫');
  assert(merged.resultMount?.tier === 4, 'T3+T3 杂交应升为 T4');
  assert(
    merged.resultMount?.primaryGene === 'keen' && merged.resultMount?.secondaryGene === 'fiery',
    'T4 应保留目标主基因并继承副基因',
  );
  assert(merged.nextPityCount === 0, '触发异变后灵犀保底应归零');

  // 4. MetaStore 完整闭环：每英雄离格结契 -> 原地融合升阶 -> 共鸣保底 -> 外观切换 -> 每日2次免费召驹 -> 退役
  const store = createMetaStore(memoryMetaStorage());
  const st0 = store.getState();
  assert(st0.stableMounts.length === 3, '新号 4×4 牧场应自带 3 匹初始幼驹');
  const ember1 = st0.stableMounts.find((m) => m.speciesId === 'ember' && m.slotIndex === 0)!;
  const ember2 = st0.stableMounts.find((m) => m.speciesId === 'ember' && m.slotIndex === 1)!;

  // 结契移出 4×4 棋盘，不占繁育格
  assert(store.equipHeroMount('hook', ember1.uid).ok, '钩刺应可与幼驹缔结专属契约');
  assert(store.getState().stableMounts.length === 2, '结契后坐骑应移出 4×4 棋盘腾出繁育格');
  assert(store.getHeroMount('hook')?.uid === ember1.uid && store.getHeroMount('hook')?.slotIndex === -1, '钩刺专属坐骑应离格存储');
  assert(!store.equipHeroMount('ring', ember1.uid).ok, '已与钩刺结契的坐骑不可同时共用给其他骑士');

  // 原地将牧场同类幼驹融合进钩刺专属坐骑（T1 -> T2），同时开启全营地 T1 御厩共鸣！
  const mergeRes = store.mergePaddockIntoHeroMount('hook', ember2.uid, false, Date.now(), () => 0.99);
  assert(mergeRes.ok && mergeRes.resultMount?.tier === 2, '牧场幼驹原地融合进专属坐骑应进化为 T2');
  assert(store.getHeroMount('hook')?.uid === mergeRes.resultMount?.uid, '钩刺专属契约应无缝更新为 T2');
  assert(store.getStableResonanceTier() === 1, '单主 T2 应激活全营地 T1 御厩共鸣');
  const ringResonant = store.getHeroEffectiveMount('ring');
  assert(
    !ringResonant.isBound && ringResonant.isResonant && ringResonant.effectiveTier === 1 && ringResonant.mount?.speciesId === 'frost',
    '未单独结契的星环应自动获得本命星霜血统 T1 御厩共鸣保底',
  );

  // 每日 2 次免费召驹验证
  const nowMs = Date.now();
  assert(store.remainingDailyFreeMountSummons(nowMs) === MOUNT_DAILY_FREE_SUMMON_LIMIT, '每日应提供 2 次免费召驹');
  const free1 = store.summonStableMount('free', nowMs, () => 0.5);
  const free2 = store.summonStableMount('free', nowMs + 10, () => 0.5);
  const free3 = store.summonStableMount('free', nowMs + 20, () => 0.5);
  assert(free1.ok && free2.ok && !free3.ok, '每日免费召驹应允许 2 次并拦截第 3 次');

  const oatSummon = store.summonStableMount('oats', nowMs + 30, () => 0.5);
  assert(oatSummon.ok && Boolean(oatSummon.mount), '金穗燕麦呼唤应成功');

  const harvest = store.harvestStableGrazing();
  assert(harvest.ok && harvest.goldGained >= 24, '牧场待收金币应可一键收获');
  const codexClaim = store.claimMountCodex('ember');
  assert(codexClaim.ok && codexClaim.goldGained === MOUNT_SPECIES.ember.codexGold, '图鉴里程碑应可领取');

  // 锁马不可退役，解锁后退役返还金币与徽印
  const targetForRetire = free1.mount!;
  assert(store.toggleMountLock(targetForRetire.uid).ok, '上锁应成功');
  assert(!store.retireStableMount(targetForRetire.uid).ok, '已上锁坐骑不可退役');
  assert(store.toggleMountLock(targetForRetire.uid).ok, '解锁应成功');
  const retired = store.retireStableMount(targetForRetire.uid);
  assert(retired.ok && retired.goldGained > 0 && retired.emblemsGained > 0, '退役应返还金币与良驹徽印');

  // 4b. 本命战兽 / 幻化异兽外观切换 + 高阶双主 T5 触发 T4 共鸣上限
  store.gmUnlockAll();
  const hookBound = store.getHeroMount('hook');
  assert(Boolean(hookBound) && hookBound!.speciesId === 'phoenix_gryphon', 'GM 满档应为钩刺预置 T5 炽羽天鹫');
  assert(store.getHeroMountMods('hook')?.spriteHeroId === 'hook', '默认局内应保留钩刺本命战兽形态');
  assert(store.toggleHeroMountAppearance('hook').ok, '应支持切换局内幻化异兽形态');
  assert(store.getHeroMountMods('hook')?.spriteHeroId === 'chain', '开启幻化后应切换至炽羽天鹫狮鹫精灵');
  assert(store.getStableResonanceTier() >= 3, '单主 T5 + 次主 T4 应激活至少 T3 御厩共鸣');

  // 4c. 旧版马具 + 旧版共用坐骑存档无损迁移校验
  const legacyStorage = memoryMetaStorage();
  const legacySave = {
    version: META_SAVE_VERSION,
    gold: 100,
    unlockedHeroes: ['hook', 'ring', 'nail'],
    gearInventory: [
      { uid: 'old_lance_1', templateId: 'lance_siege', slot: 'lance', rarity: 'gilded', subStats: [], obtainedAt: 1 },
      { uid: 'old_saddle_royal', templateId: 'saddle_ricochet', slot: 'saddle', rarity: 'royal', subStats: [], obtainedAt: 2 },
      { uid: 'old_saddle_gilded', templateId: 'saddle_spur', slot: 'saddle', rarity: 'gilded', subStats: [], obtainedAt: 3 },
    ],
    equippedGear: {
      hook: { lance: 'old_lance_1' },
      ring: { saddle: 'old_saddle_royal' },
    },
    stableMounts: [
      { uid: 'old_shared_mnt', speciesId: 'ember', tier: 3, primaryGene: 'fiery', slotIndex: 0, obtainedAt: 1 },
    ],
    equippedMounts: {
      hook: 'old_shared_mnt',
      nail: 'old_shared_mnt',
    },
    mountOats: 2,
    mountCatalysts: 0,
    mountEmblems: 0,
  };
  legacyStorage.setItem(META_SAVE_KEY, JSON.stringify(legacySave));
  const migratedStore = createMetaStore(legacyStorage);
  const ms = migratedStore.getState();
  assert(ms.gearInventory.length === 1 && ms.gearInventory[0]!.uid === 'old_lance_1', '旧版马具应从铁匠铺仓库完整清退');
  assert(ms.gold === 100 + 260 + 140, `旧版皇家+鎏金马具应无损补偿金币 (实际 ${ms.gold})`);
  assert(ms.mountOats >= 2 + 14 + 9 + 4, `旧版马具与共用坐骑应无损补偿燕麦 (实际 ${ms.mountOats})`);
  assert(ms.mountEmblems === 18 + 10, `旧版马具应无损补偿良驹徽印 (实际 ${ms.mountEmblems})`);
  assert(ms.mountCatalysts === 1, '旧版皇家传奇马具应补偿 1 株星霜灵犀草');
  assert(ms.heroMounts.hook?.uid === 'old_shared_mnt' && ms.stableMounts.length === 0, '旧版共用坐骑首名骑手应迁出棋盘至专属槽');
  assert(ms.heroMounts.ring?.speciesId === 'frost' && ms.heroMounts.ring?.tier === 4, '旧版穿戴皇家弹射金蹄铁的星环应直赠 T4 星霜专属坐骑');
  assert(migratedStore.getHeroEffectiveMount('nail').isResonant, '旧档其余共用骑手应立享御厩共鸣保底');
  const notice1 = migratedStore.consumeSaddleMigrationNotice();
  const notice2 = migratedStore.consumeSaddleMigrationNotice();
  assert(Boolean(notice1) && notice2 === null, '一次性迁移补偿通知应仅消费一次');

  // 5. 局内战斗特技测试：赤焰踏火灼径 / 玄铁勒马震岳
  const field = createMountCombatField();
  const rider = createBallBody({ x: 0, y: 0, color: 0xe63946, team: 'red', hero: 'hook' });
  const foe = createBallBody({ x: -0.9, y: 0, color: 0x3a86ff, team: 'blue', hero: 'nail' });
  rider.vx = 7.6;
  rider.vy = 0;
  rider.gallopCharge = 0.92;
  rider.hasAim = true;
  attachMountModsToBall(rider, compileMountModifiers(createOwnedMount({ speciesId: 'ember', tier: 4, slotIndex: -1, primaryGene: 'keen' }), 3, { hero: 'hook' }));
  let emberTriggered = false;
  for (let i = 0; i < 8; i += 1) {
    const out = processMountCombatFrame(field, [rider, foe], [], 0.1);
    if (out.tags.some((t) => t.text === '踏火灼径')) {
      emberTriggered = true;
    }
  }
  assert(emberTriggered && field.zones.length > 0, '赤焰血脉满速直冲应生成踏火灼径区域');
  assert(rider.ultEnergy >= 2, '灵犀基因触发血脉特技后应额外回复必杀能量');
  assert(foe.hp < foe.maxHp, '敌骑踩入灼热蹄火带应受到灼伤');

  const ironField = createMountCombatField();
  const ironRider = createBallBody({ x: 0, y: 0, color: 0xe63946, team: 'red', hero: 'hook' });
  const nearFoe = createBallBody({ x: 1.2, y: 0, color: 0x3a86ff, team: 'blue', hero: 'arc' });
  ironRider.vx = 4.5;
  ironRider.reiningIntensity = 0.72;
  attachMountModsToBall(ironRider, compileMountModifiers(createOwnedMount({ speciesId: 'iron', tier: 3, slotIndex: -1 }), 3, { hero: 'hook' }));
  let quakeTriggered = false;
  for (let i = 0; i < 5; i += 1) {
    const out = processMountCombatFrame(ironField, [ironRider, nearFoe], [], 0.1);
    if (out.tags.some((t) => t.text === '勒马震岳')) {
      quakeTriggered = true;
    }
  }
  assert(quakeTriggered && nearFoe.vx > 1.5, '玄铁血脉高速急刹应触发勒马震岳并弹开近身敌骑');
}
