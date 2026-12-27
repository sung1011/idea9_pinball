import { nextRandom } from '../rng';
import { HERO_IDS, heroZh, isHeroId, type HeroId } from '../../heroes/heroIds';
import { arenaForTrophies } from '../rankSystem';
import {
  GEAR_RARITY_META,
  GEAR_SLOTS,
  GEAR_TEMPLATES,
  compileGearModifiers,
  gearScoreOf,
  isGearSlot,
  reforgeGearItem,
  rollGearItem,
  temperGearItem,
  type GearCombatModifiers,
  type GearSlot,
  type HeroGearLoadout,
  type OwnedGearItem,
  type PendingLootDraft,
} from '../knightGear';
import type { MetaDomainCtx, MetaStore } from './types';

export type GearDomainOps = Pick<
  MetaStore,
  | 'getHeroGear'
  | 'getHeroGearList'
  | 'getHeroGearMods'
  | 'unseenGearCount'
  | 'markAllGearSeen'
  | 'isGearEquippedByAny'
  | 'equipGear'
  | 'unequipGear'
  | 'toggleGearSubLock'
  | 'reforgeGear'
  | 'temperGear'
  | 'salvageGear'
  | 'salvageRedundantGear'
  | 'revealPendingLoot'
  | 'claimPendingLoot'
  | 'autoClaimPendingLoot'
  | 'gmGrantGearPack'
>;

export function pickBestCandidateFromDraft(draft: PendingLootDraft): OwnedGearItem | null {
  if (draft.candidates.length === 0) {
    return null;
  }
  return [...draft.candidates].sort((a, b) => gearScoreOf(b) - gearScoreOf(a))[0] ?? draft.candidates[0] ?? null;
}

export function createGearDomainOps(ctx: MetaDomainCtx): GearDomainOps {
  const gearByUid = (uid: string | undefined): OwnedGearItem | null => {
    if (!uid) {
      return null;
    }
    return ctx.getState().gearInventory.find((g) => g.uid === uid) ?? null;
  };

  const getHeroGear = (hero: HeroId): Record<GearSlot, OwnedGearItem | null> => {
    const loadout = ctx.getState().equippedGear[hero];
    return {
      lance: gearByUid(loadout?.lance),
      crest: gearByUid(loadout?.crest),
    };
  };

  const getHeroGearList = (hero: HeroId): OwnedGearItem[] => {
    const rec = getHeroGear(hero);
    const out: OwnedGearItem[] = [];
    for (const slot of GEAR_SLOTS) {
      if (rec[slot]) {
        out.push(rec[slot]!);
      }
    }
    return out;
  };

  const getHeroGearMods = (hero: HeroId): GearCombatModifiers =>
    compileGearModifiers(getHeroGearList(hero), arenaForTrophies(ctx.getState().trophies).index);

  const isGearEquippedByAny = (uid: string): HeroId[] => {
    const owners: HeroId[] = [];
    for (const h of HERO_IDS) {
      const loadout = ctx.getState().equippedGear[h];
      if (loadout && (loadout.lance === uid || loadout.crest === uid)) {
        owners.push(h);
      }
    }
    return owners;
  };




  return {
    getHeroGear,
    getHeroGearList,
    getHeroGearMods,
    unseenGearCount: () => ctx.getState().gearInventory.filter((g) => Boolean(g.isNew)).length,
    markAllGearSeen() {
      if (!ctx.getState().gearInventory.some((g) => g.isNew) && ctx.getState().seenLobbyTabs.includes('forge')) {
        return;
      }
      ctx.persist({
        ...ctx.getState(),
        gearInventory: ctx.getState().gearInventory.map((g) => (g.isNew ? { ...g, isNew: false } : g)),
        seenLobbyTabs: ctx.getState().seenLobbyTabs.includes('forge')
          ? ctx.getState().seenLobbyTabs
          : [...ctx.getState().seenLobbyTabs, 'forge'],
      });
    },
    isGearEquippedByAny,
    equipGear(hero, uid) {
      if (!isHeroId(hero)) {
        return { ok: false, message: '未知骑士' };
      }
      const item = gearByUid(uid);
      if (!item) {
        return { ok: false, message: '未找到该战具' };
      }
      const prevLoadout = ctx.getState().equippedGear[hero] ?? {};
      const nextLoadout: HeroGearLoadout = { ...prevLoadout, [item.slot]: item.uid };
      const nextEquipped = { ...ctx.getState().equippedGear, [hero]: nextLoadout };
      const nextInventory = item.isNew
        ? ctx.getState().gearInventory.map((g) => (g.uid === item.uid ? { ...g, isNew: false } : g))
        : ctx.getState().gearInventory;
      const ok = ctx.persist({
        ...ctx.getState(),
        equippedGear: nextEquipped,
        gearInventory: nextInventory,
      });
      const tpl = GEAR_TEMPLATES[item.templateId];
      return ok
        ? { ok: true, message: `${heroZh(hero)}已装备 [${GEAR_RARITY_META[item.rarity].label}]${tpl.name}` }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
    unequipGear(hero, slot) {
      if (!isHeroId(hero) || !isGearSlot(slot)) {
        return { ok: false, message: '无效部位' };
      }
      const prevLoadout = ctx.getState().equippedGear[hero];
      if (!prevLoadout || !prevLoadout[slot]) {
        return { ok: false, message: '该部位当前未装备战具' };
      }
      const nextLoadout: HeroGearLoadout = { ...prevLoadout };
      delete nextLoadout[slot];
      const nextEquipped = { ...ctx.getState().equippedGear, [hero]: nextLoadout };
      const ok = ctx.persist({ ...ctx.getState(), equippedGear: nextEquipped });
      return ok
        ? { ok: true, message: `已卸下${heroZh(hero)}的${slot === 'lance' ? '枪锋' : '圣徽'}` }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
    toggleGearSubLock(uid, subIndex) {
      const item = gearByUid(uid);
      if (!item) {
        return { ok: false, message: '未找到该战具' };
      }
      if (GEAR_RARITY_META[item.rarity].subCount < 2) {
        return { ok: false, message: '仅「鎏金 / 皇家传奇」双词条战具支持锁条重铸' };
      }
      if (!Number.isInteger(subIndex) || subIndex < 0 || subIndex >= item.subStats.length) {
        return { ok: false, message: '无效词条序号' };
      }
      const nextLock = item.lockedSubIndex === subIndex ? undefined : subIndex;
      const nextInventory = ctx.getState().gearInventory.map((g) =>
        g.uid === uid ? { ...g, lockedSubIndex: nextLock, isNew: false } : g,
      );
      const ok = ctx.persist({ ...ctx.getState(), gearInventory: nextInventory });
      return ok
        ? { ok: true, message: nextLock === undefined ? '已解除副词条锁定' : '已锁定该条副词条（下次重铸将保留）' }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
    reforgeGear(uid, rng = nextRandom) {
      const item = gearByUid(uid);
      if (!item) {
        return { ok: false, message: '未找到该战具', goldSpent: 0, waxSpent: 0 };
      }
      const rm = GEAR_RARITY_META[item.rarity];
      if (rm.subCount <= 0) {
        return {
          ok: false,
          message: '生铁品质暂无副词条，请先「淬火升品」至精钢以上再重铸',
          goldSpent: 0,
          waxSpent: 0,
        };
      }
      const hasLock =
        rm.subCount >= 2 &&
        item.lockedSubIndex !== undefined &&
        item.lockedSubIndex >= 0 &&
        item.lockedSubIndex < item.subStats.length;
      const goldCost = rm.reforgeGold + (hasLock ? rm.lockExtraGold : 0);
      const waxCost = rm.reforgeWax + (hasLock ? rm.lockExtraWax : 0);
      if (ctx.getState().gold < goldCost) {
        return {
          ok: false,
          message: `金币不足（重铸需 ${goldCost} 金币，当前 ${ctx.getState().gold} 金币）`,
          goldSpent: 0,
          waxSpent: 0,
        };
      }
      if (ctx.getState().reforgeWax < waxCost) {
        return {
          ok: false,
          message: `重铸火漆不足（需 ${waxCost} 枚，当前 ${ctx.getState().reforgeWax} 枚 · 熔炼战具/开箱/每日悬赏可得）`,
          goldSpent: 0,
          waxSpent: 0,
        };
      }
      const forged = reforgeGearItem(item, hasLock ? item.lockedSubIndex : undefined, rng);
      const nextInventory = ctx.getState().gearInventory.map((g) => (g.uid === uid ? forged : g));
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: ctx.getState().gold - goldCost,
        reforgeWax: ctx.getState().reforgeWax - waxCost,
        gearInventory: nextInventory,
      });
      return ok
        ? {
            ok: true,
            message: hasLock
              ? `锁条重铸成功！保留锁定词条并重锻其余词条（-${goldCost} 金币 · -${waxCost} 火漆）`
              : `副词条重铸成功！（-${goldCost} 金币 · -${waxCost} 火漆）`,
            item: forged,
            goldSpent: goldCost,
            waxSpent: waxCost,
          }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败', goldSpent: 0, waxSpent: 0 };
    },
    temperGear(uid, rng = nextRandom) {
      const item = gearByUid(uid);
      if (!item) {
        return { ok: false, message: '未找到该战具', goldSpent: 0, waxSpent: 0 };
      }
      const rm = GEAR_RARITY_META[item.rarity];
      if (!rm.temperNext) {
        return { ok: false, message: '已达最高「皇家传奇」品质，无需继续升品', goldSpent: 0, waxSpent: 0 };
      }
      if (ctx.getState().gold < rm.temperGold) {
        return {
          ok: false,
          message: `金币不足（淬火升品需 ${rm.temperGold} 金币，当前 ${ctx.getState().gold} 金币）`,
          goldSpent: 0,
          waxSpent: 0,
        };
      }
      if (ctx.getState().reforgeWax < rm.temperWax) {
        return {
          ok: false,
          message: `重铸火漆不足（淬火升品需 ${rm.temperWax} 枚，当前 ${ctx.getState().reforgeWax} 枚）`,
          goldSpent: 0,
          waxSpent: 0,
        };
      }
      const tempered = temperGearItem(item, rng);
      if (!tempered) {
        return { ok: false, message: '无法继续升品', goldSpent: 0, waxSpent: 0 };
      }
      const nextInventory = ctx.getState().gearInventory.map((g) => (g.uid === uid ? tempered : g));
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: ctx.getState().gold - rm.temperGold,
        reforgeWax: ctx.getState().reforgeWax - rm.temperWax,
        gearInventory: nextInventory,
      });
      const nextLabel = GEAR_RARITY_META[tempered.rarity].label;
      const gName = GEAR_TEMPLATES[tempered.templateId].name;
      return ok
        ? {
            ok: true,
            message: `淬火成功！「${gName}」晋升为【${nextLabel}】品质！`,
            item: tempered,
            goldSpent: rm.temperGold,
            waxSpent: rm.temperWax,
          }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败', goldSpent: 0, waxSpent: 0 };
    },
    salvageGear(uid) {
      const item = gearByUid(uid);
      if (!item) {
        return { ok: false, message: '未找到该战具', count: 0, goldGained: 0, waxGained: 0 };
      }
      const owners = isGearEquippedByAny(uid);
      if (owners.length > 0) {
        return {
          ok: false,
          message: `该战具正由 ${owners.map((h) => heroZh(h)).join('、')} 装备中，请先卸下再熔炼`,
          count: 0,
          goldGained: 0,
          waxGained: 0,
        };
      }
      const rm = GEAR_RARITY_META[item.rarity];
      const nextInventory = ctx.getState().gearInventory.filter((g) => g.uid !== uid);
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: ctx.getState().gold + rm.salvageGold,
        reforgeWax: ctx.getState().reforgeWax + rm.salvageWax,
        gearInventory: nextInventory,
      });
      return ok
        ? {
            ok: true,
            message: `熔炼完成！获得 +${rm.salvageGold} 金币 · 重铸火漆 +${rm.salvageWax}`,
            count: 1,
            goldGained: rm.salvageGold,
            waxGained: rm.salvageWax,
          }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败', count: 0, goldGained: 0, waxGained: 0 };
    },
    salvageRedundantGear() {
      // 保留所有已装备件 + 每种模板评分最高的 1 件（且不自动熔炼皇家传奇），一键熔炼其余冗余件
      const keepUids = new Set<string>();
      for (const h of HERO_IDS) {
        const l = ctx.getState().equippedGear[h];
        if (l?.lance) keepUids.add(l.lance);
        if (l?.crest) keepUids.add(l.crest);
      }
      const bestByTemplate = new Map<string, OwnedGearItem>();
      for (const item of ctx.getState().gearInventory) {
        if (item.rarity === 'royal') {
          keepUids.add(item.uid);
        }
        const prev = bestByTemplate.get(item.templateId);
        if (!prev || gearScoreOf(item) > gearScoreOf(prev)) {
          bestByTemplate.set(item.templateId, item);
        }
      }
      for (const best of bestByTemplate.values()) {
        keepUids.add(best.uid);
      }
      const toMelt = ctx.getState().gearInventory.filter((g) => !keepUids.has(g.uid));
      if (toMelt.length === 0) {
        return {
          ok: false,
          message: '暂无可安全熔炼的冗余低品战具（已保护已装备件、传奇件与各款最佳件）',
          count: 0,
          goldGained: 0,
          waxGained: 0,
        };
      }
      let goldGained = 0;
      let waxGained = 0;
      for (const item of toMelt) {
        const rm = GEAR_RARITY_META[item.rarity];
        goldGained += rm.salvageGold;
        waxGained += rm.salvageWax;
      }
      const nextInventory = ctx.getState().gearInventory.filter((g) => keepUids.has(g.uid));
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: ctx.getState().gold + goldGained,
        reforgeWax: ctx.getState().reforgeWax + waxGained,
        gearInventory: nextInventory,
      });
      return ok
        ? {
            ok: true,
            message: `一键熔炼 ${toMelt.length} 件冗余战具：获得 +${goldGained} 金币 · 重铸火漆 +${waxGained}`,
            count: toMelt.length,
            goldGained,
            waxGained,
          }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败', count: 0, goldGained: 0, waxGained: 0 };
    },
    revealPendingLoot() {
      const draft = ctx.getState().pendingLootDraft;
      if (!draft) {
        return null;
      }
      if (draft.revealed) {
        return draft;
      }
      const nextDraft: PendingLootDraft = { ...draft, revealed: true };
      ctx.persist({ ...ctx.getState(), pendingLootDraft: nextDraft });
      return nextDraft;
    },
    claimPendingLoot(uid, equipToHero) {
      const draft = ctx.getState().pendingLootDraft;
      if (!draft || draft.claimedUid) {
        return { ok: false, message: '当前暂无待领战利品', goldGranted: 0, waxGranted: 0 };
      }
      const picked = draft.candidates.find((c) => c.uid === uid) ?? pickBestCandidateFromDraft(draft);
      if (!picked) {
        return { ok: false, message: '战利品卡无效', goldGranted: 0, waxGranted: 0 };
      }
      const itemToStore: OwnedGearItem = equipToHero ? { ...picked, isNew: false } : { ...picked, isNew: true };
      const nextInventory = [itemToStore, ...ctx.getState().gearInventory];
      const nextEquipped = { ...ctx.getState().equippedGear };
      if (equipToHero && isHeroId(equipToHero)) {
        nextEquipped[equipToHero] = { ...(nextEquipped[equipToHero] ?? {}), [itemToStore.slot]: itemToStore.uid };
      }
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: ctx.getState().gold + draft.bonusGold,
        reforgeWax: ctx.getState().reforgeWax + draft.bonusWax,
        gearInventory: nextInventory,
        equippedGear: nextEquipped,
        pendingLootDraft: null,
        seenLobbyTabs: equipToHero
          ? ctx.getState().seenLobbyTabs
          : ctx.getState().seenLobbyTabs.filter((t) => t !== 'forge'),
      });
      const rLabel = GEAR_RARITY_META[itemToStore.rarity].label;
      const gName = GEAR_TEMPLATES[itemToStore.templateId].name;
      return ok
        ? {
            ok: true,
            message: equipToHero
              ? `已收编并装备 [${rLabel}]${gName}（+${draft.bonusGold} 金币 · +${draft.bonusWax} 火漆）`
              : `已将 [${rLabel}]${gName} 收入铁匠铺（+${draft.bonusGold} 金币 · +${draft.bonusWax} 火漆）`,
            item: itemToStore,
            goldGranted: draft.bonusGold,
            waxGranted: draft.bonusWax,
          }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败', goldGranted: 0, waxGranted: 0 };
    },
    autoClaimPendingLoot() {
      const draft = ctx.getState().pendingLootDraft;
      if (!draft || draft.claimedUid) {
        return { ok: false, message: '无待领战利品', goldGranted: 0, waxGranted: 0 };
      }
      const best = pickBestCandidateFromDraft(draft);
      if (!best) {
        return { ok: false, message: '无战利品可领', goldGranted: 0, waxGranted: 0 };
      }
      const itemToStore: OwnedGearItem = { ...best, isNew: true };
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: ctx.getState().gold + draft.bonusGold,
        reforgeWax: ctx.getState().reforgeWax + draft.bonusWax,
        gearInventory: [itemToStore, ...ctx.getState().gearInventory],
        pendingLootDraft: null,
        seenLobbyTabs: ctx.getState().seenLobbyTabs.filter((t) => t !== 'forge'),
      });
      return ok
        ? {
            ok: true,
            message: `已自动收编 [${GEAR_RARITY_META[itemToStore.rarity].label}]${GEAR_TEMPLATES[itemToStore.templateId].name}`,
            item: itemToStore,
            goldGranted: draft.bonusGold,
            waxGranted: draft.bonusWax,
          }
        : { ok: false, message: '保存失败', goldGranted: 0, waxGranted: 0 };
    },
    gmGrantGearPack() {
      const now = Date.now();
      const pack: OwnedGearItem[] = [
        rollGearItem({ templateId: 'lance_rebound', rarity: 'royal', nowMs: now + 1, isNew: true }),
        rollGearItem({ templateId: 'lance_siege', rarity: 'gilded', nowMs: now + 2, isNew: true }),
        rollGearItem({ templateId: 'lance_rapier', rarity: 'steel', nowMs: now + 3, isNew: true }),
        rollGearItem({ templateId: 'lance_breaker', rarity: 'iron', nowMs: now + 4, isNew: true }),
        rollGearItem({ templateId: 'crest_warlord', rarity: 'royal', nowMs: now + 5, isNew: true }),
        rollGearItem({ templateId: 'crest_aegis', rarity: 'gilded', nowMs: now + 6, isNew: true }),
        rollGearItem({ templateId: 'crest_chalice', rarity: 'steel', nowMs: now + 7, isNew: true }),
        rollGearItem({ templateId: 'crest_resonance', rarity: 'gilded', nowMs: now + 8, isNew: true }),
        rollGearItem({ templateId: 'crest_echo', rarity: 'iron', nowMs: now + 9, isNew: true }),
      ];
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: ctx.getState().gold + 800,
        reforgeWax: ctx.getState().reforgeWax + 30,
        gearInventory: [...pack, ...ctx.getState().gearInventory],
        seenLobbyTabs: ctx.getState().seenLobbyTabs.filter((t) => t !== 'forge'),
      });
      return ok
        ? { ok: true, message: `已赐予 9 件多品质枪锋与圣徽（含 2 件皇家传奇）、+800 金币与 +30 重铸火漆！` }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
  };
}
