import { createBallBody } from './ballBody';
import { createMetaStore, memoryMetaStorage } from './metaSave';
import {
  attachMountModsToBall,
  createMountCombatField,
  processMountCombatFrame,
} from './mountCombat';
import {
  MOUNT_HYBRID_SPECIES,
  MOUNT_PITY_MAX,
  MOUNT_SPECIES,
  compileMountModifiers,
  createOwnedMount,
  hybridSpeciesForLineages,
  previewMountMerge,
  resolveMountMerge,
} from './mountStable';

function assert(cond: unknown, msg: string): void {
  if (!cond) {
    throw new Error(`[verifyMountStable] ${msg}`);
  }
}

/** 皇家马厩坐骑合成培养与局内换乘战斗特技全链路自检 */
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

  // 2. T5 战力封顶 === T6 零数值溢价，且低段位柔和折算
  const m5 = createOwnedMount({ speciesId: 'phoenix_gryphon', tier: 5, slotIndex: 0, primaryGene: 'fiery' });
  const m6 = createOwnedMount({ speciesId: 'phoenix_gryphon', tier: 6, slotIndex: 1, primaryGene: 'fiery' });
  const mod5 = compileMountModifiers(m5, 4)!;
  const mod6 = compileMountModifiers(m6, 4)!;
  assert(mod5.powerScale === mod6.powerScale && mod5.traitCdSec === mod6.traitCdSec, 'T6 战斗强度须与 T5 严格平齐');
  assert(mod6.visualScale > mod5.visualScale, 'T6 视觉威武度应高于 T5');
  assert(mod5.spriteHeroId === 'chain', '炽羽天鹫应真实映射到皇家狮鹫六层精灵包');
  const modLowArena = compileMountModifiers(m5, 0)!;
  assert(modLowArena.powerScale < mod5.powerScale, '见习草场应对高阶坐骑战力进行公平折算');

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

  // 4. MetaStore 完整闭环：初始 2 匹同系 T1 -> 合并升 T2 -> 自动转移伴骑 -> 放牧收金 -> 退役兑换 -> 图鉴领赏
  const store = createMetaStore(memoryMetaStorage());
  const st0 = store.getState();
  assert(st0.stableMounts.length >= 3, '新号马厩应自带 3 匹初始幼驹');
  const ember1 = st0.stableMounts.find((m) => m.speciesId === 'ember' && m.slotIndex === 0)!;
  const ember2 = st0.stableMounts.find((m) => m.speciesId === 'ember' && m.slotIndex === 1)!;
  assert(store.equipHeroMount('hook', ember1.uid).ok, '钩刺应可装备幼驹');
  const mergeRes = store.mergeStableMounts(ember2.uid, ember1.uid, false, Date.now(), () => 0.99);
  assert(mergeRes.ok && mergeRes.resultMount?.tier === 2, 'T1+T1 合并应进化为 T2');
  assert(
    store.getHeroMount('hook')?.uid === mergeRes.resultMount?.uid,
    '合掉当前出战马后，骑士伴骑应自动无缝升级指向新坐骑',
  );
  const harvest = store.harvestStableGrazing();
  assert(harvest.ok && harvest.goldGained >= 24, '初始牧场待收金币应可一键收获');
  const codexClaim = store.claimMountCodex('ember');
  assert(codexClaim.ok && codexClaim.goldGained === MOUNT_SPECIES.ember.codexGold, '图鉴里程碑应可领取');

  const freeSummon = store.summonStableMount('free', Date.now(), () => 0.5);
  assert(freeSummon.ok && Boolean(freeSummon.mount), '每日免费食槽呼唤应成功');
  const oatSummon = store.summonStableMount('oats', Date.now(), () => 0.5);
  assert(oatSummon.ok && Boolean(oatSummon.mount), '金穗燕麦呼唤应成功');

  // 锁马不可退役，解锁后退役返还金币与徽印并可兑换灵犀草
  const targetForRetire = freeSummon.mount!;
  assert(store.toggleMountLock(targetForRetire.uid).ok, '上锁应成功');
  assert(!store.retireStableMount(targetForRetire.uid).ok, '已上锁坐骑不可退役');
  assert(store.toggleMountLock(targetForRetire.uid).ok, '解锁应成功');
  const retired = store.retireStableMount(targetForRetire.uid);
  assert(retired.ok && retired.goldGained > 0 && retired.emblemsGained > 0, '退役应返还金币与良驹徽印');

  // 5. 局内战斗特技测试：赤焰踏火灼径 / 玄铁勒马震岳 / 星霜霜弧凝纱 / 苍岚御风先驱
  const field = createMountCombatField();
  const rider = createBallBody({ x: 0, y: 0, color: 0xe63946, team: 'red', hero: 'hook' });
  const foe = createBallBody({ x: -0.9, y: 0, color: 0x3a86ff, team: 'blue', hero: 'nail' });
  rider.vx = 7.6;
  rider.vy = 0;
  rider.gallopCharge = 0.92;
  rider.hasAim = true;
  attachMountModsToBall(rider, compileMountModifiers(createOwnedMount({ speciesId: 'ember', tier: 4, slotIndex: 0, primaryGene: 'keen' }), 3));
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

  // 玄铁勒马震岳弹开近身敌人
  const ironField = createMountCombatField();
  const ironRider = createBallBody({ x: 0, y: 0, color: 0xe63946, team: 'red', hero: 'hook' });
  const nearFoe = createBallBody({ x: 1.2, y: 0, color: 0x3a86ff, team: 'blue', hero: 'arc' });
  ironRider.vx = 4.5;
  ironRider.reiningIntensity = 0.72;
  attachMountModsToBall(ironRider, compileMountModifiers(createOwnedMount({ speciesId: 'iron', tier: 3, slotIndex: 0 }), 3));
  let quakeTriggered = false;
  for (let i = 0; i < 5; i += 1) {
    const out = processMountCombatFrame(ironField, [ironRider, nearFoe], [], 0.1);
    if (out.tags.some((t) => t.text === '勒马震岳')) {
      quakeTriggered = true;
    }
  }
  assert(quakeTriggered && nearFoe.vx > 1.5, '玄铁血脉高速急刹应触发勒马震岳并弹开近身敌骑');
}
