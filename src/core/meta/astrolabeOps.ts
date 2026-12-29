import { nextRandom } from '../rng';
import { HERO_IDS, heroZh, isHeroId, type HeroId } from '../../heroes/heroIds';
import { arenaForTrophies } from '../rankSystem';
import {
  ASTROLABE_INITIAL_UNLOCKED_SLOTS,
  ASTROLABE_SLOT_COUNT,
  ASTROLABE_SLOT_UNLOCK_COSTS,
  CREST_CORE_IDS,
  CREST_CORES,
  SIGIL_SALVAGE_STARDUST,
  SIGIL_TEMPLATES,
  SIGIL_TIER_ROMAN,
  compileAstrolabeModifiers,
  createSigilStone,
  emptyHeroAstrolabeLoadout,
  evaluateHeroAstrolabe,
  findCondensableSigilGroups,
  isCrestCoreId,
  sigilDisplayName,
  type AstrolabeDropBonus,
  type AstrolabeEvaluation,
  type CrestCoreId,
  type HeroAstrolabeLoadout,
  type OwnedSigilStone,
  type SigilTemplateId,
  type SigilTier,
} from '../crestAstrolabe';
import type { GearCombatModifiers } from '../knightGear';
import { MOUNT_SPECIES, type MountBaseLineage } from '../mountStable';
import type { HeroEffectiveMount, MetaDomainCtx, MetaStore } from './types';

export type AstrolabeDomainOps = Pick<
  MetaStore,
  | 'getHeroAstrolabe'
  | 'getHeroAstrolabeEval'
  | 'getHeroAstrolabeMods'
  | 'unseenAstrolabeCount'
  | 'condensableSigilCount'
  | 'markAllAstrolabeSeen'
  | 'consumeCrestMigrationNotice'
  | 'isSigilSocketedByAny'
  | 'unlockCrestCore'
  | 'equipHeroCrestCore'
  | 'socketHeroSigil'
  | 'rotateHeroAstrolabe'
  | 'unlockNextAstrolabeSlot'
  | 'condenseSigilGroup'
  | 'salvageSigilStone'
  | 'clearHeroAstrolabeSockets'
  | 'gmGrantAstrolabePack'
>;

/** 统一战局/宝箱的圣印星盘掉落生成器（产星尘 + 星纹铭石 + 概率解锁未拥有圣徽核）。 */
export function rollAstrolabeReward(opts: {
  unlockedCores: readonly CrestCoreId[];
  source: 'pvp_loss' | 'pvp_win' | 'pvp_feat' | 'pve_clear' | 'pve_s' | 'battle_chest' | 'crown_chest';
  arenaIndex: number;
  nowMs?: number;
  rng?: () => number;
}): {
  bonus: AstrolabeDropBonus;
  nextCores: CrestCoreId[];
  addedSigil: OwnedSigilStone | null;
} {
  const rng = opts.rng ?? nextRandom;
  const nowMs = opts.nowMs ?? Date.now();
  const idx = Math.max(0, Math.min(5, opts.arenaIndex));
  const lockedCores = CREST_CORE_IDS.filter((id) => !opts.unlockedCores.includes(id));

  let stardust = 8;
  let sigilChance = 0.65;
  let tier2Chance = 0.12 + idx * 0.04;
  let coreUnlockChance = 0;

  switch (opts.source) {
    case 'pvp_loss':
      stardust = 6;
      sigilChance = 0.45;
      tier2Chance = 0.05;
      break;
    case 'pvp_win':
      stardust = 12;
      sigilChance = 0.8;
      tier2Chance = 0.16 + idx * 0.04;
      coreUnlockChance = 0.12;
      break;
    case 'pvp_feat':
      stardust = 18;
      sigilChance = 1;
      tier2Chance = 0.35 + idx * 0.05;
      coreUnlockChance = 0.28;
      break;
    case 'pve_clear':
      stardust = 12;
      sigilChance = 0.8;
      tier2Chance = 0.18;
      coreUnlockChance = 0.18;
      break;
    case 'pve_s':
      stardust = 18;
      sigilChance = 1;
      tier2Chance = 0.36;
      coreUnlockChance = 0.3;
      break;
    case 'battle_chest':
      stardust = 16 + idx * 3;
      sigilChance = 1;
      tier2Chance = 0.24 + idx * 0.06;
      coreUnlockChance = 0.25;
      break;
    case 'crown_chest':
      stardust = 35 + idx * 4;
      sigilChance = 1;
      tier2Chance = 0.85;
      coreUnlockChance = 1; // 皇冠宝箱保底解锁 1 枚尚未拥有的中央圣徽核
      break;
  }

  let unlockedCore: CrestCoreId | null = null;
  let nextCores = [...opts.unlockedCores];
  if (lockedCores.length > 0 && rng() < coreUnlockChance) {
    unlockedCore = lockedCores[Math.min(lockedCores.length - 1, Math.floor(rng() * lockedCores.length))]!;
    nextCores = CREST_CORE_IDS.filter((id) => id === unlockedCore || opts.unlockedCores.includes(id));
  }

  let addedSigil: OwnedSigilStone | null = null;
  if (rng() < sigilChance) {
    const tier: SigilTier = rng() < Math.min(0.95, tier2Chance) ? 2 : 1;
    addedSigil = createSigilStone({ tier, nowMs, rng, isNew: true });
  }

  const noteParts: string[] = [];
  if (unlockedCore) {
    noteParts.push(`解锁新圣徽核「${CREST_CORES[unlockedCore].name}」`);
  }
  if (addedSigil) {
    noteParts.push(`获「${sigilDisplayName(addedSigil)}」`);
  }

  return {
    bonus: {
      stardust,
      sigil: addedSigil,
      unlockedCore,
      note: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
    },
    nextCores,
    addedSigil,
  };
}

export function createAstrolabeDomainOps(
  ctx: MetaDomainCtx,
  getHeroEffectiveMount?: (hero: HeroId) => HeroEffectiveMount,
): AstrolabeDomainOps {
  const getHeroMountLineages = (hero: HeroId): MountBaseLineage[] => {
    const eff = getHeroEffectiveMount?.(hero);
    if (!eff?.mount || eff.effectiveTier <= 0) {
      return [];
    }
    const spec = MOUNT_SPECIES[eff.mount.speciesId];
    if (!spec) {
      return [];
    }
    if (spec.parents && spec.parents.length > 0) {
      return [...new Set<MountBaseLineage>([spec.lineage, ...spec.parents])];
    }
    return [spec.lineage];
  };

  const getHeroAstrolabe = (hero: HeroId): HeroAstrolabeLoadout => {
    const raw = ctx.getState().heroAstrolabes[hero];
    if (!raw) {
      return emptyHeroAstrolabeLoadout();
    }
    const sockets = Array.from({ length: ASTROLABE_SLOT_COUNT }, (_, i) => raw.sockets[i] ?? null);
    return {
      coreId: raw.coreId ?? null,
      sockets,
      wheelStep: raw.wheelStep ?? 0,
    };
  };

  const getHeroAstrolabeEval = (hero: HeroId): AstrolabeEvaluation => {
    const st = ctx.getState();
    return evaluateHeroAstrolabe(
      getHeroAstrolabe(hero),
      st.astrolabeSigils,
      st.astrolabeUnlockedSlots,
      getHeroMountLineages(hero),
    );
  };

  const getHeroAstrolabeMods = (hero: HeroId): GearCombatModifiers => {
    const st = ctx.getState();
    const arenaIdx = arenaForTrophies(st.trophies).index;
    return compileAstrolabeModifiers(getHeroAstrolabeEval(hero), arenaIdx);
  };

  const isSigilSocketedByAny = (uid: string): HeroId[] => {
    const owners: HeroId[] = [];
    const map = ctx.getState().heroAstrolabes;
    for (const h of HERO_IDS) {
      const ld = map[h];
      if (ld && ld.sockets.includes(uid)) {
        owners.push(h);
      }
    }
    return owners;
  };

  return {
    getHeroAstrolabe,
    getHeroAstrolabeEval,
    getHeroAstrolabeMods,
    unseenAstrolabeCount: () =>
      ctx.getState().astrolabeSigils.filter((s) => Boolean(s.isNew)).length,
    condensableSigilCount: () =>
      findCondensableSigilGroups(ctx.getState().astrolabeSigils).length,
    markAllAstrolabeSeen() {
      const st = ctx.getState();
      const hasNew = st.astrolabeSigils.some((s) => s.isNew);
      const tabSeen = st.seenLobbyTabs.includes('astrolabe');
      if (!hasNew && tabSeen) {
        return;
      }
      ctx.persist({
        ...st,
        astrolabeSigils: hasNew
          ? st.astrolabeSigils.map((s) => (s.isNew ? { ...s, isNew: false } : s))
          : st.astrolabeSigils,
        seenLobbyTabs: tabSeen ? st.seenLobbyTabs : [...st.seenLobbyTabs, 'astrolabe'],
      });
    },
    consumeCrestMigrationNotice() {
      const msg = ctx.getState().crestMigrationNotice;
      if (!msg) {
        return null;
      }
      const next = { ...ctx.getState() };
      delete next.crestMigrationNotice;
      ctx.persist(next);
      return msg;
    },
    isSigilSocketedByAny,
    unlockCrestCore(coreId) {
      if (!isCrestCoreId(coreId)) {
        return { ok: false, message: '未知圣徽核' };
      }
      const st = ctx.getState();
      if (st.astrolabeCores.includes(coreId)) {
        return { ok: true, message: `已拥有「${CREST_CORES[coreId].name}」` };
      }
      const def = CREST_CORES[coreId];
      if (st.astrolabeStardust < def.unlockStardustCost) {
        return {
          ok: false,
          message: `圣印星尘不足（铭铸需 ${def.unlockStardustCost} 星尘，当前 ${st.astrolabeStardust} · 对战/宝箱/分解多余铭石可得）`,
        };
      }
      const nextCores = CREST_CORE_IDS.filter(
        (id) => id === coreId || st.astrolabeCores.includes(id),
      );
      const ok = ctx.persist({
        ...st,
        astrolabeStardust: st.astrolabeStardust - def.unlockStardustCost,
        astrolabeCores: nextCores,
      });
      return ok
        ? { ok: true, message: `星尘铭铸成功！永久解锁中央圣徽核【${def.name}】！` }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
    equipHeroCrestCore(hero, coreId) {
      if (!isHeroId(hero)) {
        return { ok: false, message: '未知骑士' };
      }
      const st = ctx.getState();
      if (coreId !== null) {
        if (!isCrestCoreId(coreId)) {
          return { ok: false, message: '未知圣徽核' };
        }
        if (!st.astrolabeCores.includes(coreId)) {
          return { ok: false, message: `「${CREST_CORES[coreId].name}」尚未解锁` };
        }
      }
      const cur = getHeroAstrolabe(hero);
      const nextLoadout: HeroAstrolabeLoadout = { ...cur, coreId };
      const ok = ctx.persist({
        ...st,
        heroAstrolabes: { ...st.heroAstrolabes, [hero]: nextLoadout },
      });
      return ok
        ? {
            ok: true,
            message: coreId
              ? `${heroZh(hero)}星盘中央已装配【${CREST_CORES[coreId].name}】`
              : `已卸下${heroZh(hero)}的中央圣徽核`,
          }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
    socketHeroSigil(hero, slotIndex, sigilUid) {
      if (!isHeroId(hero)) {
        return { ok: false, message: '未知骑士' };
      }
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= ASTROLABE_SLOT_COUNT) {
        return { ok: false, message: '无效星轨孔位' };
      }
      const st = ctx.getState();
      if (slotIndex >= st.astrolabeUnlockedSlots) {
        const cost = ASTROLABE_SLOT_UNLOCK_COSTS[slotIndex] ?? 60;
        return {
          ok: false,
          message: `孔位 #${slotIndex + 1} 尚在封印中，需消耗 ${cost} 星尘解封`,
        };
      }
      const cur = getHeroAstrolabe(hero);
      const nextSockets = [...cur.sockets];

      if (sigilUid === null) {
        if (!nextSockets[slotIndex]) {
          return { ok: true, message: `孔位 #${slotIndex + 1} 已为空` };
        }
        nextSockets[slotIndex] = null;
        const ok = ctx.persist({
          ...st,
          heroAstrolabes: {
            ...st.heroAstrolabes,
            [hero]: { ...cur, sockets: nextSockets },
          },
        });
        return ok
          ? { ok: true, message: `已从孔位 #${slotIndex + 1} 卸下铭石` }
          : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
      }

      const stone = st.astrolabeSigils.find((s) => s.uid === sigilUid);
      if (!stone) {
        return { ok: false, message: '未找到该星纹铭石' };
      }

      // 若该铭石已在当前骑士的另一孔位，则两孔互换
      const prevIdx = nextSockets.indexOf(sigilUid);
      if (prevIdx === slotIndex) {
        nextSockets[slotIndex] = null;
      } else {
        const displaced = nextSockets[slotIndex] ?? null;
        nextSockets[slotIndex] = sigilUid;
        if (prevIdx >= 0) {
          nextSockets[prevIdx] = displaced;
        }
      }

      // 若当前骑士还没装中央圣徽核，自动为其装配已解锁的首枚圣徽核，减少新手一步操作
      const nextCore = cur.coreId ?? st.astrolabeCores[0] ?? null;
      const nextSigils = stone.isNew
        ? st.astrolabeSigils.map((s) => (s.uid === stone.uid ? { ...s, isNew: false } : s))
        : st.astrolabeSigils;

      const ok = ctx.persist({
        ...st,
        astrolabeSigils: nextSigils,
        heroAstrolabes: {
          ...st.heroAstrolabes,
          [hero]: { ...cur, coreId: nextCore, sockets: nextSockets },
        },
      });
      if (!ok) {
        return { ok: false, message: ctx.getStatusMessage() || '保存失败' };
      }
      return {
        ok: true,
        message:
          prevIdx === slotIndex
            ? `已从孔位 #${slotIndex + 1} 卸下「${sigilDisplayName(stone)}」`
            : `已将「${sigilDisplayName(stone)}」嵌入孔位 #${slotIndex + 1}`,
      };
    },
    rotateHeroAstrolabe(hero, deltaStep) {
      if (!isHeroId(hero) || !Number.isFinite(deltaStep) || deltaStep === 0) {
        return { ok: false, message: '无效旋转参数' };
      }
      const st = ctx.getState();
      const cur = getHeroAstrolabe(hero);
      const nextStep = cur.wheelStep + Math.trunc(deltaStep);
      const nextLoadout: HeroAstrolabeLoadout = { ...cur, wheelStep: nextStep };
      const ok = ctx.persist({
        ...st,
        heroAstrolabes: { ...st.heroAstrolabes, [hero]: nextLoadout },
      });
      if (!ok) {
        return { ok: false, message: ctx.getStatusMessage() || '保存失败' };
      }
      const evalAfter = evaluateHeroAstrolabe(
        nextLoadout,
        st.astrolabeSigils,
        st.astrolabeUnlockedSlots,
        getHeroMountLineages(hero),
      );
      return {
        ok: true,
        message: evalAfter.pointerMatched && evalAfter.topEntry
          ? `坐骑血统指针已对齐！「${sigilDisplayName(evalAfter.topEntry.sigil)}」×1.5 且激活三柱血脉共振！`
          : `星盘已旋转 ${deltaStep > 0 ? '顺时针 60°' : '逆时针 60°'}`,
      };
    },
    unlockNextAstrolabeSlot() {
      const st = ctx.getState();
      const curSlots = Math.max(ASTROLABE_INITIAL_UNLOCKED_SLOTS, st.astrolabeUnlockedSlots);
      if (curSlots >= ASTROLABE_SLOT_COUNT) {
        return { ok: false, message: '全部 6 个星轨孔位均已解封' };
      }
      const cost = ASTROLABE_SLOT_UNLOCK_COSTS[curSlots] ?? 75;
      if (st.astrolabeStardust < cost) {
        return {
          ok: false,
          message: `星尘不足（解封孔位 #${curSlots + 1} 需 ${cost} 星尘，当前 ${st.astrolabeStardust}）`,
        };
      }
      const ok = ctx.persist({
        ...st,
        astrolabeStardust: st.astrolabeStardust - cost,
        astrolabeUnlockedSlots: curSlots + 1,
      });
      return ok
        ? {
            ok: true,
            message: `✨ 星轨孔位 #${curSlots + 1} 已全骑士解封！（-${cost} 星尘）`,
          }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
    condenseSigilGroup(
      templateId?: SigilTemplateId,
      tier?: 1 | 2,
      nowMs = Date.now(),
      rng = nextRandom,
    ) {
      const st = ctx.getState();
      const groups = findCondensableSigilGroups(st.astrolabeSigils);
      const targetGroup =
        templateId && tier
          ? groups.find((g) => g.templateId === templateId && g.tier === tier)
          : groups[0];
      if (!targetGroup) {
        return {
          ok: false,
          message: '需集齐 3 颗同款同阶（I 阶或 II 阶）星纹铭石才能凝练升阶',
        };
      }
      // 优先消耗未被镶嵌的闲置铭石；若含已镶嵌件，合成后自动原地升级到新铭石 UID
      const sortedCandidates = [...targetGroup.items].sort(
        (a, b) => isSigilSocketedByAny(a.uid).length - isSigilSocketedByAny(b.uid).length,
      );
      const consumed = sortedCandidates.slice(0, 3);
      const consumedSet = new Set(consumed.map((s) => s.uid));
      const nextTier = (targetGroup.tier + 1) as SigilTier;
      const promoted = createSigilStone({
        templateId: targetGroup.templateId,
        tier: nextTier,
        nowMs,
        rng,
        isNew: false,
      });
      const nextSigils = [
        promoted,
        ...st.astrolabeSigils.filter((s) => !consumedSet.has(s.uid)),
      ];

      // 同步升级所有英雄星盘中指向被消耗铭石的槽位（同英雄多个槽位被消耗时保留首槽指向新升阶铭石）
      const nextHeroAstrolabes: Partial<Record<HeroId, HeroAstrolabeLoadout>> = {
        ...st.heroAstrolabes,
      };
      for (const h of HERO_IDS) {
        const ld = st.heroAstrolabes[h];
        if (!ld) continue;
        let changed = false;
        let assignedPromoted = false;
        const nextSockets = ld.sockets.map((uid) => {
          if (uid && consumedSet.has(uid)) {
            changed = true;
            if (!assignedPromoted) {
              assignedPromoted = true;
              return promoted.uid;
            }
            return null;
          }
          return uid;
        });
        if (changed) {
          nextHeroAstrolabes[h] = { ...ld, sockets: nextSockets };
        }
      }

      const ok = ctx.persist({
        ...st,
        astrolabeSigils: nextSigils,
        heroAstrolabes: nextHeroAstrolabes,
      });
      const tpl = SIGIL_TEMPLATES[targetGroup.templateId];
      return ok
        ? {
            ok: true,
            message: `⚡ 三合一凝练成功！3 颗「${tpl.name} ${SIGIL_TIER_ROMAN[targetGroup.tier]}阶」升阶为【${SIGIL_TIER_ROMAN[nextTier]}阶】！`,
            promoted,
          }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
    salvageSigilStone(uid) {
      const st = ctx.getState();
      const stone = st.astrolabeSigils.find((s) => s.uid === uid);
      if (!stone) {
        return { ok: false, message: '未找到该星纹铭石', stardustGained: 0 };
      }
      const owners = isSigilSocketedByAny(uid);
      if (owners.length > 0) {
        return {
          ok: false,
          message: `该铭石正镶嵌在 ${owners.map((h) => heroZh(h)).join('、')} 的星盘中，请先卸下再分解`,
          stardustGained: 0,
        };
      }
      const gained = SIGIL_SALVAGE_STARDUST[stone.tier];
      const ok = ctx.persist({
        ...st,
        astrolabeStardust: st.astrolabeStardust + gained,
        astrolabeSigils: st.astrolabeSigils.filter((s) => s.uid !== uid),
      });
      return ok
        ? {
            ok: true,
            message: `已分解「${sigilDisplayName(stone)}」，获得 +${gained} 圣印星尘`,
            stardustGained: gained,
          }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败', stardustGained: 0 };
    },
    clearHeroAstrolabeSockets(hero) {
      if (!isHeroId(hero)) {
        return { ok: false, message: '未知骑士' };
      }
      const st = ctx.getState();
      const cur = getHeroAstrolabe(hero);
      const ok = ctx.persist({
        ...st,
        heroAstrolabes: {
          ...st.heroAstrolabes,
          [hero]: { ...cur, sockets: [null, null, null, null, null, null] },
        },
      });
      return ok
        ? { ok: true, message: `已清空${heroZh(hero)}星盘外圈铭石` }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
    gmGrantAstrolabePack() {
      const now = Date.now();
      const st = ctx.getState();
      const bonusSigils: OwnedSigilStone[] = [
        createSigilStone({ templateId: 'crimson_wrath', tier: 2, nowMs: now + 1, isNew: true }),
        createSigilStone({ templateId: 'crimson_edge', tier: 2, nowMs: now + 2, isNew: true }),
        createSigilStone({ templateId: 'crimson_charge', tier: 2, nowMs: now + 3, isNew: true }),
        createSigilStone({ templateId: 'crimson_charge', tier: 1, nowMs: now + 4, isNew: true }),
        createSigilStone({ templateId: 'crimson_charge', tier: 1, nowMs: now + 5, isNew: true }),
        createSigilStone({ templateId: 'crimson_charge', tier: 1, nowMs: now + 6, isNew: true }),
        createSigilStone({ templateId: 'bastion_hp', tier: 2, nowMs: now + 7, isNew: true }),
        createSigilStone({ templateId: 'bastion_kb', tier: 2, nowMs: now + 8, isNew: true }),
        createSigilStone({ templateId: 'bastion_cc', tier: 2, nowMs: now + 9, isNew: true }),
        createSigilStone({ templateId: 'astral_bounce', tier: 2, nowMs: now + 10, isNew: true }),
        createSigilStone({ templateId: 'astral_tune', tier: 2, nowMs: now + 11, isNew: true }),
        createSigilStone({ templateId: 'astral_cd', tier: 2, nowMs: now + 12, isNew: true }),
      ];
      const nextSigils = [...bonusSigils, ...st.astrolabeSigils];
      const hookCur = getHeroAstrolabe('hook');
      const nextHeroAstrolabes = {
        ...st.heroAstrolabes,
        hook: hookCur.coreId
          ? hookCur
          : {
              coreId: 'crest_warlord' as CrestCoreId,
              sockets: [
                bonusSigils[0]!.uid,
                bonusSigils[1]!.uid,
                bonusSigils[2]!.uid,
                bonusSigils[6]!.uid,
                bonusSigils[9]!.uid,
                bonusSigils[7]!.uid,
              ],
              wheelStep: 0,
            },
      };
      const ok = ctx.persist({
        ...st,
        astrolabeCores: [...CREST_CORE_IDS],
        astrolabeUnlockedSlots: ASTROLABE_SLOT_COUNT,
        astrolabeStardust: st.astrolabeStardust + 200,
        astrolabeSigils: nextSigils,
        heroAstrolabes: nextHeroAstrolabes,
        seenLobbyTabs: st.seenLobbyTabs.filter((t) => t !== 'astrolabe'),
      });
      return ok
        ? {
            ok: true,
            message: '已发放 GM 星盘大礼包：全 5 款圣徽核 + 6 孔全开 + 12 颗星纹铭石 + 200 星尘！',
          }
        : { ok: false, message: ctx.getStatusMessage() || '保存失败' };
    },
  };
}
