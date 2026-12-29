import { nextRandom } from '../rng';
import { HERO_IDS, heroZh, isHeroId, type HeroId } from '../../heroes/heroIds';
import { formatDailyDateKey } from '../dailyBounties';
import { arenaForTrophies } from '../rankSystem';
import {
  MOUNT_DAILY_FREE_SUMMON_LIMIT,
  MOUNT_EMBLEM_CATALYST_COST,
  MOUNT_EMBLEM_T2_COST,
  MOUNT_GENE_DEFS,
  MOUNT_PITY_MAX,
  MOUNT_SPECIES,
  MOUNT_SPECIES_IDS,
  MOUNT_SUMMON_GOLD_COST,
  MOUNT_SUMMON_OATS_COST,
  MOUNT_TIER_META,
  STABLE_GRID_SIZE,
  compileMountModifiers,
  computeGrazingAccrual,
  computeStableResonanceTier,
  countMergeablePairs,
  createOwnedMount,
  createResonantMountForHero,
  findFirstFreeSlot,
  mountDisplayTitle,
  mountUsedSlotSet,
  resolveMountMerge,
  rollRandomBaseLineage,
  type MountCombatModifiers,
  type MountGeneId,
  type MountSpeciesId,
  type MountTier,
  type OwnedMount,
  stableGrazingRates,
} from '../mountStable';
import type { HeroEffectiveMount, MetaDomainCtx, MetaStore } from './types';

export function withCodexSpecies(
  codex: readonly MountSpeciesId[],
  speciesId: MountSpeciesId,
): readonly MountSpeciesId[] {
  if (codex.includes(speciesId)) return codex;
  return MOUNT_SPECIES_IDS.filter((s) => s === speciesId || codex.includes(s));
}

export function grantMountOrOats(
  mounts: readonly OwnedMount[],
  codex: readonly MountSpeciesId[],
  opts: {
    speciesId: MountSpeciesId;
    tier: MountTier;
    nowMs: number;
    rng?: () => number;
  },
): {
  nextMounts: readonly OwnedMount[];
  nextCodex: readonly MountSpeciesId[];
  hatched: OwnedMount | null;
  overflowOats: number;
} {
  const freeSlot = findFirstFreeSlot(mountUsedSlotSet(mounts));
  if (freeSlot < 0) {
    return {
      nextMounts: mounts,
      nextCodex: codex,
      hatched: null,
      overflowOats: opts.tier >= 3 ? 6 : opts.tier === 2 ? 4 : 3,
    };
  }
  const created = createOwnedMount({
    speciesId: opts.speciesId,
    tier: opts.tier,
    slotIndex: freeSlot,
    now: opts.nowMs,
    rng: opts.rng,
    isNew: true,
  });
  return {
    nextMounts: [...mounts, created],
    nextCodex: withCodexSpecies(codex, created.speciesId),
    hatched: created,
    overflowOats: 0,
  };
}

export function syncEquippedMountsMap(
  map: Readonly<Partial<Record<HeroId, OwnedMount>>>,
): Partial<Record<HeroId, string>> {
  const out: Partial<Record<HeroId, string>> = {};
  for (const h of HERO_IDS) {
    const bm = map[h];
    if (bm) {
      out[h] = bm.uid;
    }
  }
  return out;
}

export type StableDomainOps = Pick<
  MetaStore,
  | 'getHeroMount'
  | 'getHeroEffectiveMount'
  | 'getStableResonanceTier'
  | 'getHeroMountMods'
  | 'isMountEquippedByAny'
  | 'getStableGrazingPending'
  | 'remainingDailyFreeMountSummons'
  | 'hasDailyFreeMountSummon'
  | 'claimableMountCodexCount'
  | 'mergeableMountPairCount'
  | 'unseenMountCount'
  | 'markAllMountsSeen'
  | 'consumeSaddleMigrationNotice'
  | 'harvestStableGrazing'
  | 'summonStableMount'
  | 'mergePaddockIntoHeroMount'
  | 'mergeStableMounts'
  | 'moveStableMount'
  | 'quickMergeStableT1'
  | 'toggleMountLock'
  | 'equipHeroMount'
  | 'toggleHeroMountAppearance'
  | 'retireStableMount'
  | 'redeemStableEmblem'
  | 'claimMountCodex'
  | 'gmGrantStablePack'
>;

export function createStableDomainOps(ctx: MetaDomainCtx): StableDomainOps {
  const boundHeroMountList = (
    map: Readonly<Partial<Record<HeroId, OwnedMount>>> = ctx.getState().heroMounts,
  ): OwnedMount[] =>
    HERO_IDS.map((h) => map[h]).filter((m): m is OwnedMount => Boolean(m));

  const mountByUid = (uid: string | undefined): OwnedMount | null => {
    if (!uid) return null;
    return ctx.getState().stableMounts.find((m) => m.uid === uid) ?? null;
  };

  const getStableResonanceTier = (): 0 | 1 | 2 | 3 | 4 =>
    computeStableResonanceTier(ctx.getState().heroMounts);

  const getHeroMount = (hero: HeroId): OwnedMount | null => ctx.getState().heroMounts[hero] ?? null;

  const getHeroEffectiveMount = (hero: HeroId): HeroEffectiveMount => {
    const bound = ctx.getState().heroMounts[hero] ?? null;
    const resonanceTier = getStableResonanceTier();
    if (bound) {
      const boosted = resonanceTier > bound.tier;
      const effectiveTier = (boosted ? resonanceTier : bound.tier) as MountTier;
      return {
        mount: bound,
        isBound: true,
        isResonant: boosted,
        effectiveTier,
        resonanceTier,
      };
    }
    if (resonanceTier >= 1) {
      const resonant = createResonantMountForHero(hero, resonanceTier as MountTier);
      return {
        mount: resonant,
        isBound: false,
        isResonant: true,
        effectiveTier: resonanceTier as MountTier,
        resonanceTier,
      };
    }
    return {
      mount: null,
      isBound: false,
      isResonant: false,
      effectiveTier: 0,
      resonanceTier,
    };
  };

  const getHeroMountMods = (hero: HeroId): MountCombatModifiers | undefined => {
    const eff = getHeroEffectiveMount(hero);
    if (!eff.mount || eff.effectiveTier <= 0) {
      return undefined;
    }
    return compileMountModifiers(eff.mount, arenaForTrophies(ctx.getState().trophies).index, {
      hero,
      preserveNativeBeast: true,
      effectiveTier: eff.effectiveTier as MountTier,
      isResonant: eff.isResonant,
    });
  };

  const isMountEquippedByAny = (uid: string): HeroId[] => {
    const owners: HeroId[] = [];
    for (const h of HERO_IDS) {
      if (ctx.getState().heroMounts[h]?.uid === uid) {
        owners.push(h);
      }
    }
    return owners;
  };

  const getStableGrazingPending = (nowMs = Date.now()): {
    gold: number;
    oats: number;
    goldPerHour: number;
  } => {
    const elapsed = Math.max(0, nowMs - ctx.getState().mountLastHarvestAt);
    const bound = boundHeroMountList();
    const accrued = computeGrazingAccrual(ctx.getState().stableMounts, elapsed, bound);
    const { goldPerHour } = stableGrazingRates(ctx.getState().stableMounts, bound);
    return {
      gold: ctx.getState().mountGrazingBankGold + accrued.gold,
      oats: ctx.getState().mountGrazingBankOats + accrued.oats,
      goldPerHour,
    };
  };


  return {
    getHeroMount,
    getHeroEffectiveMount,
    getStableResonanceTier,
    getHeroMountMods,
    isMountEquippedByAny,
    getStableGrazingPending,
    remainingDailyFreeMountSummons(nowMs = Date.now()) {
      const today = formatDailyDateKey(nowMs);
      const used = ctx.getState().mountDailyFreeSummonDate === today ? ctx.getState().mountDailyFreeSummonCount : 0;
      return Math.max(0, MOUNT_DAILY_FREE_SUMMON_LIMIT - used);
    },
    hasDailyFreeMountSummon(nowMs = Date.now()) {
      const today = formatDailyDateKey(nowMs);
      const used = ctx.getState().mountDailyFreeSummonDate === today ? ctx.getState().mountDailyFreeSummonCount : 0;
      return used < MOUNT_DAILY_FREE_SUMMON_LIMIT;
    },
    claimableMountCodexCount() {
      return ctx.getState().mountCodex.filter((s) => !ctx.getState().mountCodexClaimed.includes(s)).length;
    },
    mergeableMountPairCount() {
      return countMergeablePairs(ctx.getState().stableMounts, boundHeroMountList());
    },
    unseenMountCount() {
      return (
        ctx.getState().stableMounts.filter((m) => Boolean(m.isNew)).length +
        boundHeroMountList().filter((m) => Boolean(m.isNew)).length
      );
    },
    markAllMountsSeen() {
      const hasNewPaddock = ctx.getState().stableMounts.some((m) => m.isNew);
      const hasNewBound = boundHeroMountList().some((m) => m.isNew);
      if (!hasNewPaddock && !hasNewBound && ctx.getState().seenLobbyTabs.includes('stable')) {
        return;
      }
      const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {};
      for (const h of HERO_IDS) {
        const bm = ctx.getState().heroMounts[h];
        if (bm) {
          nextHeroMounts[h] = bm.isNew ? { ...bm, isNew: false } : bm;
        }
      }
      ctx.persist({
        ...ctx.getState(),
        stableMounts: ctx.getState().stableMounts.map((m) => (m.isNew ? { ...m, isNew: false } : m)),
        heroMounts: nextHeroMounts,
        seenLobbyTabs: ctx.getState().seenLobbyTabs.includes('stable')
          ? ctx.getState().seenLobbyTabs
          : [...ctx.getState().seenLobbyTabs, 'stable'],
      });
    },
    consumeSaddleMigrationNotice() {
      const msg = ctx.getState().saddleMigrationNotice ?? null;
      if (!msg) return null;
      const next = { ...ctx.getState() };
      delete next.saddleMigrationNotice;
      ctx.persist(next);
      return msg;
    },
    harvestStableGrazing(nowMs = Date.now()) {
      const pending = getStableGrazingPending(nowMs);
      if (pending.gold <= 0 && pending.oats <= 0) {
        return { ok: false, message: '草场尚在放牧积蓄中，稍后再来收获', goldGained: 0, oatsGained: 0 };
      }
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: ctx.getState().gold + pending.gold,
        mountOats: ctx.getState().mountOats + pending.oats,
        mountLastHarvestAt: nowMs,
        mountGrazingBankGold: 0,
        mountGrazingBankOats: 0,
      });
      if (!ok) {
        return { ok: false, message: ctx.getStatusMessage() || '保存失败', goldGained: 0, oatsGained: 0 };
      }
      const oatStr = pending.oats > 0 ? ` · 金穗燕麦 +${pending.oats}` : '';
      return {
        ok: true,
        message: `放牧大丰收！获得 +${pending.gold} 金币${oatStr}`,
        goldGained: pending.gold,
        oatsGained: pending.oats,
      };
    },
    summonStableMount(payMode, nowMs = Date.now(), rng = nextRandom) {
      const freeSlot = findFirstFreeSlot(mountUsedSlotSet(ctx.getState().stableMounts));
      if (freeSlot < 0) {
        return { ok: false, message: `牧场已满 (${STABLE_GRID_SIZE}/${STABLE_GRID_SIZE})，请先升阶、杂交或退役多余坐骑` };
      }
      const today = formatDailyDateKey(nowMs);
      const usedToday = ctx.getState().mountDailyFreeSummonDate === today ? ctx.getState().mountDailyFreeSummonCount : 0;
      let nextGold = ctx.getState().gold;
      let nextOats = ctx.getState().mountOats;
      let nextFreeDate = ctx.getState().mountDailyFreeSummonDate;
      let nextFreeCount = ctx.getState().mountDailyFreeSummonCount;

      if (payMode === 'free') {
        if (usedToday >= MOUNT_DAILY_FREE_SUMMON_LIMIT) {
          return { ok: false, message: `今日 ${MOUNT_DAILY_FREE_SUMMON_LIMIT} 次免费召驹已领完，可用燕麦或金币继续呼唤` };
        }
        nextFreeDate = today;
        nextFreeCount = usedToday + 1;
      } else if (payMode === 'oats') {
        if (ctx.getState().mountOats < MOUNT_SUMMON_OATS_COST) {
          return { ok: false, message: `金穗燕麦不足（需 ${MOUNT_SUMMON_OATS_COST} 份，当前 ${ctx.getState().mountOats}）` };
        }
        nextOats = ctx.getState().mountOats - MOUNT_SUMMON_OATS_COST;
      } else {
        if (ctx.getState().gold < MOUNT_SUMMON_GOLD_COST) {
          return { ok: false, message: `金币不足（需 ${MOUNT_SUMMON_GOLD_COST} 金币）` };
        }
        nextGold = ctx.getState().gold - MOUNT_SUMMON_GOLD_COST;
      }

      const species = rollRandomBaseLineage(rng);
      const tier: MountTier = rng() < 0.18 ? 2 : 1;
      const summoned = createOwnedMount({
        speciesId: species,
        tier,
        slotIndex: freeSlot,
        now: nowMs,
        rng,
        isNew: true,
      });
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: nextGold,
        mountOats: nextOats,
        mountDailyFreeSummonDate: nextFreeDate,
        mountDailyFreeSummonCount: nextFreeCount,
        stableMounts: [...ctx.getState().stableMounts, summoned],
        mountCodex: withCodexSpecies(ctx.getState().mountCodex, summoned.speciesId),
      });
      if (!ok) {
        return { ok: false, message: ctx.getStatusMessage() || '保存失败' };
      }
      const geneName = MOUNT_GENE_DEFS[summoned.primaryGene].name;
      return {
        ok: true,
        message: `呼唤成功！迎来 [${MOUNT_TIER_META[summoned.tier].short}]${mountDisplayTitle(summoned)}（${geneName}）`,
        mount: summoned,
      };
    },
    mergePaddockIntoHeroMount(hero, sourceUid, useCatalyst = false, nowMs = Date.now(), rng = nextRandom) {
      if (!isHeroId(hero)) {
        return { ok: false, message: '未知骑士' };
      }
      const source = mountByUid(sourceUid);
      const target = ctx.getState().heroMounts[hero];
      if (!source || !target) {
        return { ok: false, message: '未找到可融合的牧场坐骑或骑士专属坐骑' };
      }
      const wantCatalyst = useCatalyst && ctx.getState().mountCatalysts > 0;
      const remaining = ctx.getState().stableMounts.filter((m) => m.uid !== source.uid);
      const freeSlotForBonus = findFirstFreeSlot(mountUsedSlotSet(remaining));
      const resolved = resolveMountMerge({
        source,
        target,
        pityCount: ctx.getState().mountPityCount,
        useCatalyst: wantCatalyst,
        freeSlotForBonus,
        now: nowMs,
        rng,
      });
      if (!resolved.preview.canMerge || !resolved.resultMount) {
        return { ok: false, message: resolved.preview.reason ?? '当前两匹坐骑无法融合升阶' };
      }
      const actuallyUsedCatalyst = resolved.preview.mode === 'hybrid' && wantCatalyst;
      const upgradedBound: OwnedMount = {
        ...resolved.resultMount,
        slotIndex: -1,
        isNew: false,
      };
      const nextMounts: OwnedMount[] = [...remaining];
      if (resolved.bonusMount) {
        nextMounts.push(resolved.bonusMount);
      }
      const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {
        ...ctx.getState().heroMounts,
        [hero]: upgradedBound,
      };
      const hadCodexBefore = ctx.getState().mountCodex.includes(upgradedBound.speciesId);
      let nextCodex = withCodexSpecies(ctx.getState().mountCodex, upgradedBound.speciesId);
      if (resolved.bonusMount) {
        nextCodex = withCodexSpecies(nextCodex, resolved.bonusMount.speciesId);
      }
      const ok = ctx.persist({
        ...ctx.getState(),
        stableMounts: nextMounts,
        heroMounts: nextHeroMounts,
        equippedMounts: syncEquippedMountsMap(nextHeroMounts),
        mountPityCount: resolved.nextPityCount,
        mountCatalysts: Math.max(0, ctx.getState().mountCatalysts - (actuallyUsedCatalyst ? 1 : 0)),
        mountCodex: nextCodex,
      });
      if (!ok) {
        return { ok: false, message: ctx.getStatusMessage() || '保存失败' };
      }
      const title = mountDisplayTitle(upgradedBound);
      const tShort = MOUNT_TIER_META[upgradedBound.tier].short;
      const bonusTxt = resolved.bonusMount ? ' · 触发【早熟】额外返还 1 匹幼驹！' : '';
      const msg = resolved.mutated
        ? `${heroZh(hero)} 专属坐骑杂交异变！晋升 [${tShort}]${title}！${bonusTxt}`
        : resolved.preview.mode === 'hybrid'
          ? `${heroZh(hero)} 专属坐骑杂交未异变，稳升为 [${tShort}]${title}（保底 ${resolved.nextPityCount}/${MOUNT_PITY_MAX}）${bonusTxt}`
          : `${heroZh(hero)} 专属坐骑升阶成功！晋升 [${tShort}]${title}！${bonusTxt}`;
      return {
        ok: true,
        message: msg,
        resultMount: upgradedBound,
        mutated: resolved.mutated,
        precociousBonusMount: resolved.bonusMount,
        usedCatalyst: actuallyUsedCatalyst,
        codexUnlocked: !hadCodexBefore,
      };
    },
    mergeStableMounts(sourceUid, targetUid, useCatalyst = false, nowMs = Date.now(), rng = nextRandom) {
      // 若 targetUid 指向某位骑士的离格专属契约坐骑，自动路由至原地融合升阶
      const boundTargetHero = HERO_IDS.find((h) => ctx.getState().heroMounts[h]?.uid === targetUid);
      if (boundTargetHero) {
        const source = mountByUid(sourceUid);
        const target = ctx.getState().heroMounts[boundTargetHero]!;
        if (!source) {
          return { ok: false, message: '未找到待融合的牧场坐骑' };
        }
        const wantCatalyst = useCatalyst && ctx.getState().mountCatalysts > 0;
        const remaining = ctx.getState().stableMounts.filter((m) => m.uid !== source.uid);
        const freeSlotForBonus = findFirstFreeSlot(mountUsedSlotSet(remaining));
        const resolved = resolveMountMerge({
          source,
          target,
          pityCount: ctx.getState().mountPityCount,
          useCatalyst: wantCatalyst,
          freeSlotForBonus,
          now: nowMs,
          rng,
        });
        if (!resolved.preview.canMerge || !resolved.resultMount) {
          return { ok: false, message: resolved.preview.reason ?? '当前两匹坐骑无法升阶或杂交' };
        }
        const actuallyUsedCatalyst = resolved.preview.mode === 'hybrid' && wantCatalyst;
        const upgradedBound: OwnedMount = { ...resolved.resultMount, slotIndex: -1, isNew: false };
        const nextMounts = resolved.bonusMount ? [...remaining, resolved.bonusMount] : remaining;
        const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {
          ...ctx.getState().heroMounts,
          [boundTargetHero]: upgradedBound,
        };
        const hadCodexBefore = ctx.getState().mountCodex.includes(upgradedBound.speciesId);
        let nextCodex = withCodexSpecies(ctx.getState().mountCodex, upgradedBound.speciesId);
        if (resolved.bonusMount) {
          nextCodex = withCodexSpecies(nextCodex, resolved.bonusMount.speciesId);
        }
        const ok = ctx.persist({
          ...ctx.getState(),
          stableMounts: nextMounts,
          heroMounts: nextHeroMounts,
          equippedMounts: syncEquippedMountsMap(nextHeroMounts),
          mountPityCount: resolved.nextPityCount,
          mountCatalysts: Math.max(0, ctx.getState().mountCatalysts - (actuallyUsedCatalyst ? 1 : 0)),
          mountCodex: nextCodex,
        });
        if (!ok) {
          return { ok: false, message: ctx.getStatusMessage() || '保存失败' };
        }
        const title = mountDisplayTitle(upgradedBound);
        const tShort = MOUNT_TIER_META[upgradedBound.tier].short;
        const bonusTxt = resolved.bonusMount ? ' · 触发【早熟】额外返还 1 匹幼驹！' : '';
        return {
          ok: true,
          message: resolved.mutated
            ? `${heroZh(boundTargetHero)} 契约神兽异变！诞下 [${tShort}]${title}！${bonusTxt}`
            : resolved.preview.mode === 'hybrid'
              ? `${heroZh(boundTargetHero)} 杂交未异变，主骑稳升 [${tShort}]${title}（灵犀 +1）${bonusTxt}`
              : `${heroZh(boundTargetHero)} 主骑升阶成功！晋升 [${tShort}]${title}！${bonusTxt}`,
          resultMount: upgradedBound,
          mutated: resolved.mutated,
          precociousBonusMount: resolved.bonusMount,
          usedCatalyst: actuallyUsedCatalyst,
          codexUnlocked: !hadCodexBefore,
        };
      }

      const source = mountByUid(sourceUid);
      const target = mountByUid(targetUid);
      if (!source || !target) {
        return { ok: false, message: '未找到选中的坐骑' };
      }
      const wantCatalyst = useCatalyst && ctx.getState().mountCatalysts > 0;
      const usedSlotsAfter = mountUsedSlotSet(ctx.getState().stableMounts.filter((m) => m.uid !== source.uid));
      const freeSlotForBonus = findFirstFreeSlot(usedSlotsAfter);
      const resolved = resolveMountMerge({
        source,
        target,
        pityCount: ctx.getState().mountPityCount,
        useCatalyst: wantCatalyst,
        freeSlotForBonus,
        now: nowMs,
        rng,
      });
      if (!resolved.preview.canMerge || !resolved.resultMount) {
        return { ok: false, message: resolved.preview.reason ?? '当前两匹坐骑无法升阶或杂交' };
      }
      const actuallyUsedCatalyst = resolved.preview.mode === 'hybrid' && wantCatalyst;
      const remaining = ctx.getState().stableMounts.filter((m) => m.uid !== source.uid && m.uid !== target.uid);
      const nextMounts: OwnedMount[] = [...remaining, resolved.resultMount];
      if (resolved.bonusMount) {
        nextMounts.push(resolved.bonusMount);
      }
      const hadCodexBefore = ctx.getState().mountCodex.includes(resolved.resultMount.speciesId);
      let nextCodex = withCodexSpecies(ctx.getState().mountCodex, resolved.resultMount.speciesId);
      if (resolved.bonusMount) {
        nextCodex = withCodexSpecies(nextCodex, resolved.bonusMount.speciesId);
      }
      const ok = ctx.persist({
        ...ctx.getState(),
        stableMounts: nextMounts,
        mountPityCount: resolved.nextPityCount,
        mountCatalysts: Math.max(0, ctx.getState().mountCatalysts - (actuallyUsedCatalyst ? 1 : 0)),
        mountCodex: nextCodex,
      });
      if (!ok) {
        return { ok: false, message: ctx.getStatusMessage() || '保存失败' };
      }
      const title = mountDisplayTitle(resolved.resultMount);
      const tShort = MOUNT_TIER_META[resolved.resultMount.tier].short;
      const bonusTxt = resolved.bonusMount ? ` · 触发【早熟】额外返还 1 匹幼驹！` : '';
      const msg = resolved.mutated
        ? `跨系杂交异变！诞下稀世神兽 [${tShort}]${title}！${bonusTxt}`
        : resolved.preview.mode === 'hybrid'
          ? `杂交未异变，稳升为 [${tShort}]${title}（保底 ${resolved.nextPityCount}/${MOUNT_PITY_MAX}）${bonusTxt}`
          : `升阶成功！晋升 [${tShort}]${title}${bonusTxt}`;
      return {
        ok: true,
        message: msg,
        resultMount: resolved.resultMount,
        mutated: resolved.mutated,
        precociousBonusMount: resolved.bonusMount,
        usedCatalyst: actuallyUsedCatalyst,
        codexUnlocked: !hadCodexBefore,
      };
    },
    moveStableMount(uid, toSlot) {
      const targetSlot = Math.floor(toSlot);
      if (targetSlot < 0 || targetSlot >= STABLE_GRID_SIZE) {
        return { ok: false, message: '无效牧场格位' };
      }
      const source = mountByUid(uid);
      if (!source) {
        return { ok: false, message: '未找到坐骑' };
      }
      if (source.slotIndex === targetSlot) {
        return { ok: true, message: '位置未变' };
      }
      const occupant = ctx.getState().stableMounts.find((m) => m.slotIndex === targetSlot);
      const nextMounts = ctx.getState().stableMounts.map((m) => {
        if (m.uid === source.uid) {
          return { ...m, slotIndex: targetSlot };
        }
        if (occupant && m.uid === occupant.uid) {
          return { ...m, slotIndex: source.slotIndex };
        }
        return m;
      });
      const ok = ctx.persist({ ...ctx.getState(), stableMounts: nextMounts });
      return ok ? { ok: true, message: '已调整牧场站位' } : { ok: false, message: '保存失败' };
    },
    quickMergeStableT1(nowMs = Date.now(), rng = nextRandom) {
      const working = [...ctx.getState().stableMounts];
      let nextCodex = ctx.getState().mountCodex;
      let mergedCount = 0;

      // 仅自动合并牧场内未锁定的同系 T1 幼驹，保留 T2+ 与策略决策权
      let progressed = true;
      while (progressed) {
        progressed = false;
        for (let i = 0; i < working.length; i += 1) {
          const a = working[i];
          if (a.tier !== 1 || a.locked) continue;
          const j = working.findIndex(
            (b, idx) => idx > i && b.tier === 1 && !b.locked && b.speciesId === a.speciesId,
          );
          if (j < 0) continue;
          const b = working[j];
          const used = mountUsedSlotSet(working.filter((m) => m.uid !== b.uid));
          const resolved = resolveMountMerge({
            source: b,
            target: a,
            pityCount: ctx.getState().mountPityCount,
            useCatalyst: false,
            freeSlotForBonus: findFirstFreeSlot(used),
            now: nowMs + mergedCount * 3,
            rng,
          });
          if (!resolved.resultMount) continue;
          working.splice(j, 1);
          working.splice(i, 1, resolved.resultMount);
          if (resolved.bonusMount) {
            working.push(resolved.bonusMount);
          }
          nextCodex = withCodexSpecies(nextCodex, resolved.resultMount.speciesId);
          mergedCount += 1;
          progressed = true;
          break;
        }
      }
      if (mergedCount === 0) {
        return { ok: false, message: '当前没有可一键升至 T2 的未锁定同系 T1 幼驹', mergedCount: 0 };
      }
      const ok = ctx.persist({
        ...ctx.getState(),
        stableMounts: working,
        mountCodex: nextCodex,
      });
      return ok
        ? { ok: true, message: `一键升 T2 完成！共升出 ${mergedCount} 匹 T2 良驹`, mergedCount }
        : { ok: false, message: '保存失败', mergedCount: 0 };
    },
    toggleMountLock(uid) {
      const m = mountByUid(uid);
      if (m) {
        const nextLocked = !m.locked;
        const ok = ctx.persist({
          ...ctx.getState(),
          stableMounts: ctx.getState().stableMounts.map((item) =>
            item.uid === uid ? { ...item, locked: nextLocked, isNew: false } : item,
          ),
        });
        return ok
          ? { ok: true, message: nextLocked ? `已上锁「${mountDisplayTitle(m)}」，防止作为材料消耗或误退役` : `已解锁「${mountDisplayTitle(m)}」` }
          : { ok: false, message: '保存失败' };
      }
      const ownerHero = HERO_IDS.find((h) => ctx.getState().heroMounts[h]?.uid === uid);
      if (ownerHero) {
        const bm = ctx.getState().heroMounts[ownerHero]!;
        const nextLocked = !bm.locked;
        const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {
          ...ctx.getState().heroMounts,
          [ownerHero]: { ...bm, locked: nextLocked, isNew: false },
        };
        const ok = ctx.persist({ ...ctx.getState(), heroMounts: nextHeroMounts });
        return ok
          ? { ok: true, message: nextLocked ? `已上锁「${mountDisplayTitle(bm)}」` : `已解锁「${mountDisplayTitle(bm)}」` }
          : { ok: false, message: '保存失败' };
      }
      return { ok: false, message: '未找到坐骑' };
    },
    equipHeroMount(hero, uid) {
      if (!isHeroId(hero)) return { ok: false, message: '未知骑士' };
      const prevBound = ctx.getState().heroMounts[hero] ?? null;

      // 解契回栏：移回 4×4 繁育牧场空位
      if (!uid) {
        if (!prevBound) {
          return { ok: true, message: `${heroZh(hero)} 当前已使用本命默认战兽` };
        }
        const freeSlot = findFirstFreeSlot(mountUsedSlotSet(ctx.getState().stableMounts));
        if (freeSlot < 0) {
          return {
            ok: false,
            message: `4×4 繁育牧场已满 (${STABLE_GRID_SIZE}/${STABLE_GRID_SIZE})，请先升阶、杂交或退役 1 匹牧场坐骑再解契回栏`,
          };
        }
        const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = { ...ctx.getState().heroMounts };
        delete nextHeroMounts[hero];
        const returned: OwnedMount = { ...prevBound, slotIndex: freeSlot, isNew: false };
        const ok = ctx.persist({
          ...ctx.getState(),
          stableMounts: [...ctx.getState().stableMounts, returned],
          heroMounts: nextHeroMounts,
          equippedMounts: syncEquippedMountsMap(nextHeroMounts),
        });
        return ok
          ? { ok: true, message: `${heroZh(hero)} 已解契，「${mountDisplayTitle(prevBound)}」已回到 4×4 牧场` }
          : { ok: false, message: '保存失败' };
      }

      if (prevBound && prevBound.uid === uid) {
        return { ok: true, message: `${heroZh(hero)} 已与该坐骑缔结专属契约` };
      }
      const otherOwner = HERO_IDS.find((h) => h !== hero && ctx.getState().heroMounts[h]?.uid === uid);
      if (otherOwner) {
        return {
          ok: false,
          message: `该坐骑已与「${heroZh(otherOwner)}」缔结专属契约，请先解契回栏后再结契`,
        };
      }
      const m = mountByUid(uid);
      if (!m) return { ok: false, message: '牧场中未找到该坐骑' };

      // 结契出栏（若该英雄已有旧契约马，则与新马原子互换站位，哪怕 16/16 满栏也能秒换！）
      const nextMounts = ctx.getState().stableMounts.filter((item) => item.uid !== m.uid);
      if (prevBound) {
        nextMounts.push({ ...prevBound, slotIndex: m.slotIndex, isNew: false });
      }
      const nextBound: OwnedMount = { ...m, slotIndex: -1, isNew: false };
      const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {
        ...ctx.getState().heroMounts,
        [hero]: nextBound,
      };
      const prevRes = computeStableResonanceTier(ctx.getState().heroMounts);
      const nextRes = computeStableResonanceTier(nextHeroMounts);
      const ok = ctx.persist({
        ...ctx.getState(),
        stableMounts: nextMounts,
        heroMounts: nextHeroMounts,
        equippedMounts: syncEquippedMountsMap(nextHeroMounts),
      });
      if (!ok) return { ok: false, message: '保存失败' };
      const resTip = nextRes > prevRes ? ` · 御厩共鸣升至 T${nextRes}！` : '';
      return {
        ok: true,
        message: prevBound
          ? `${heroZh(hero)} 已换契 [${MOUNT_TIER_META[m.tier].short}]${mountDisplayTitle(m)}（旧骑已回栏）${resTip}`
          : `${heroZh(hero)} 已与 [${MOUNT_TIER_META[m.tier].short}]${mountDisplayTitle(m)} 缔结专属契约（已腾出牧场格）！${resTip}`,
      };
    },
    toggleHeroMountAppearance(hero) {
      if (!isHeroId(hero)) return { ok: false, message: '未知骑士' };
      const bm = ctx.getState().heroMounts[hero];
      if (!bm) {
        return { ok: false, message: `${heroZh(hero)} 尚未缔结专属坐骑契约` };
      }
      const nextUseSpecies = !bm.useSpeciesSprite;
      const nextHeroMounts: Partial<Record<HeroId, OwnedMount>> = {
        ...ctx.getState().heroMounts,
        [hero]: { ...bm, useSpeciesSprite: nextUseSpecies },
      };
      const ok = ctx.persist({ ...ctx.getState(), heroMounts: nextHeroMounts });
      return ok
        ? {
            ok: true,
            message: nextUseSpecies
              ? `${heroZh(hero)} 局内已切换为「幻化异兽形态」（${MOUNT_SPECIES[bm.speciesId].name}）`
              : `${heroZh(hero)} 局内已恢复「本命战兽形态」（保留血脉甲饰与光翼）`,
          }
        : { ok: false, message: '保存失败' };
    },
    retireStableMount(uid) {
      const m = mountByUid(uid);
      if (!m) {
        const ownerHero = HERO_IDS.find((h) => ctx.getState().heroMounts[h]?.uid === uid);
        if (ownerHero) {
          return {
            ok: false,
            message: `该坐骑正与「${heroZh(ownerHero)}」缔结契约，请先点击「解契回栏」后再退役`,
            goldGained: 0,
            emblemsGained: 0,
          };
        }
        return { ok: false, message: '未找到坐骑', goldGained: 0, emblemsGained: 0 };
      }
      if (m.locked) {
        return { ok: false, message: '该坐骑已上锁，请先解锁后再送往马驿退役', goldGained: 0, emblemsGained: 0 };
      }
      const meta = MOUNT_TIER_META[m.tier];
      const hybridMul = MOUNT_SPECIES[m.speciesId].isHybrid ? 1.5 : 1;
      const goldGained = Math.round(meta.retireGold * hybridMul);
      const emblemsGained = Math.round(meta.retireEmblems * hybridMul);
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: ctx.getState().gold + goldGained,
        mountEmblems: ctx.getState().mountEmblems + emblemsGained,
        stableMounts: ctx.getState().stableMounts.filter((item) => item.uid !== uid),
      });
      return ok
        ? {
            ok: true,
            message: `「${mountDisplayTitle(m)}」光荣退役！返还 +${goldGained} 金币 · 良驹徽印 +${emblemsGained}`,
            goldGained,
            emblemsGained,
          }
        : { ok: false, message: '保存失败', goldGained: 0, emblemsGained: 0 };
    },
    redeemStableEmblem(kind, nowMs = Date.now(), rng = nextRandom) {
      if (kind === 'catalyst') {
        if (ctx.getState().mountEmblems < MOUNT_EMBLEM_CATALYST_COST) {
          return { ok: false, message: `良驹徽印不足（需 ${MOUNT_EMBLEM_CATALYST_COST} 枚）` };
        }
        const ok = ctx.persist({
          ...ctx.getState(),
          mountEmblems: ctx.getState().mountEmblems - MOUNT_EMBLEM_CATALYST_COST,
          mountCatalysts: ctx.getState().mountCatalysts + 1,
        });
        return ok
          ? { ok: true, message: '马驿兑换成功！获得 星霜灵犀草 ×1' }
          : { ok: false, message: '保存失败' };
      }
      if (ctx.getState().mountEmblems < MOUNT_EMBLEM_T2_COST) {
        return { ok: false, message: `良驹徽印不足（需 ${MOUNT_EMBLEM_T2_COST} 枚）` };
      }
      const freeSlot = findFirstFreeSlot(mountUsedSlotSet(ctx.getState().stableMounts));
      if (freeSlot < 0) {
        return { ok: false, message: `牧场已满 (${STABLE_GRID_SIZE}/${STABLE_GRID_SIZE})，请先腾出空位` };
      }
      const created = createOwnedMount({
        speciesId: kind,
        tier: 2,
        slotIndex: freeSlot,
        now: nowMs,
        rng,
        isNew: true,
      });
      const ok = ctx.persist({
        ...ctx.getState(),
        mountEmblems: ctx.getState().mountEmblems - MOUNT_EMBLEM_T2_COST,
        stableMounts: [...ctx.getState().stableMounts, created],
        mountCodex: withCodexSpecies(ctx.getState().mountCodex, created.speciesId),
      });
      return ok
        ? { ok: true, message: `马驿定向兑换成功！迎来 [T2]${mountDisplayTitle(created)}`, mount: created }
        : { ok: false, message: '保存失败' };
    },
    claimMountCodex(speciesId) {
      if (!ctx.getState().mountCodex.includes(speciesId)) {
        return { ok: false, message: '尚未解锁该坐骑物种图鉴', goldGained: 0, oatsGained: 0, catalystsGained: 0 };
      }
      if (ctx.getState().mountCodexClaimed.includes(speciesId)) {
        return { ok: false, message: '该物种图鉴奖励已领取', goldGained: 0, oatsGained: 0, catalystsGained: 0 };
      }
      const spec = MOUNT_SPECIES[speciesId];
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: ctx.getState().gold + spec.codexGold,
        mountOats: ctx.getState().mountOats + spec.codexOats,
        mountCatalysts: ctx.getState().mountCatalysts + spec.codexCatalysts,
        mountCodexClaimed: MOUNT_SPECIES_IDS.filter(
          (s) => s === speciesId || ctx.getState().mountCodexClaimed.includes(s),
        ),
      });
      if (!ok) {
        return { ok: false, message: '保存失败', goldGained: 0, oatsGained: 0, catalystsGained: 0 };
      }
      const extra = spec.codexCatalysts > 0 ? ` · 灵犀草 +${spec.codexCatalysts}` : '';
      return {
        ok: true,
        message: `领取「${spec.name}」图鉴赏赐：+${spec.codexGold} 金币 · 燕麦 +${spec.codexOats}${extra}`,
        goldGained: spec.codexGold,
        oatsGained: spec.codexOats,
        catalystsGained: spec.codexCatalysts,
      };
    },
    gmGrantStablePack() {
      const now = Date.now();
      const used = mountUsedSlotSet(ctx.getState().stableMounts);
      const nextMounts = [...ctx.getState().stableMounts];
      let nextCodex = ctx.getState().mountCodex;
      const samples: Array<{
        speciesId: MountSpeciesId;
        tier: MountTier;
        primaryGene: MountGeneId;
        secondaryGene?: MountGeneId;
      }> = [
        { speciesId: 'phoenix_gryphon', tier: 5, primaryGene: 'fiery', secondaryGene: 'keen' },
        { speciesId: 'magma_rhino', tier: 4, primaryGene: 'steady', secondaryGene: 'valiant' },
        { speciesId: 'ember', tier: 3, primaryGene: 'pureblood' },
        { speciesId: 'gale', tier: 3, primaryGene: 'precocious' },
        { speciesId: 'iron', tier: 3, primaryGene: 'lucky' },
        { speciesId: 'frost', tier: 3, primaryGene: 'bountiful' },
      ];
      let added = 0;
      for (const s of samples) {
        const slot = findFirstFreeSlot(used);
        if (slot < 0) break;
        used.add(slot);
        const created = createOwnedMount({
          speciesId: s.speciesId,
          tier: s.tier,
          slotIndex: slot,
          primaryGene: s.primaryGene,
          secondaryGene: s.secondaryGene,
          now: now + added,
          isNew: true,
        });
        nextMounts.push(created);
        nextCodex = withCodexSpecies(nextCodex, created.speciesId);
        added += 1;
      }
      const ok = ctx.persist({
        ...ctx.getState(),
        stableMounts: nextMounts,
        mountCodex: nextCodex,
        mountOats: ctx.getState().mountOats + 24,
        mountCatalysts: ctx.getState().mountCatalysts + 5,
        mountEmblems: ctx.getState().mountEmblems + 30,
        mountGrazingBankGold: ctx.getState().mountGrazingBankGold + 180,
        seenLobbyTabs: ctx.getState().seenLobbyTabs.filter((t) => t !== 'stable'),
      });
      return ok
        ? { ok: true, message: `皇家御厩大礼包已送达！+${added} 匹高阶/异变神驹 · 燕麦 +24 · 灵犀草 +5 · 徽印 +30！` }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
  };
}
