import { heroAvatarUrl } from '../heroes/heroAvatars';
import { heroZh, type HeroId } from '../heroes/heroIds';
import {
  MOUNT_BASE_LINEAGES,
  MOUNT_DAILY_FREE_SUMMON_LIMIT,
  MOUNT_EMBLEM_CATALYST_COST,
  MOUNT_EMBLEM_T2_COST,
  MOUNT_GENE_DEFS,
  MOUNT_HYBRID_SPECIES,
  MOUNT_LINEAGE_HANDLING_LABEL,
  MOUNT_PITY_MAX,
  MOUNT_SPECIES,
  MOUNT_SUMMON_GOLD_COST,
  MOUNT_SUMMON_OATS_COST,
  MOUNT_TIER_META,
  STABLE_GRID_SIZE,
  compileMountModifiers,
  describeMountHandling,
  mountDisplayTitle,
  mountGrazingGoldPerHour,
  previewMountMerge,
  type MountSpeciesId,
  type MountTier,
  type OwnedMount,
} from '../core/mountStable';
import type { MetaStore } from '../core/metaSave';
import {
  catalystHerbSvg,
  createMountVisualBadge,
  lineageCrestSvg,
  mountEmblemSvg,
  oatBundleSvg,
  stableHorseshoeSvg,
} from './mountIcons';

export type StableSubTab = 'detail' | 'codex' | 'shop';

export type StableTabState = {
  hero: HeroId;
  selectedUid: string | null;
  subTab: StableSubTab;
  flashUid: string | null;
  flashMutated: boolean;
  pendingHybrid: {
    sourceUid: string;
    targetUid: string;
    targetHero?: HeroId;
    useCatalyst: boolean;
  } | null;
};

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

/**
 * 主大厅中央战马左侧对称挂牌（与右侧「战备 3 柱」左右呼应，不挤占左下 4 键军需坞）。
 * 实时展示当前骑士的专属契约坐骑或御厩共鸣保底状态，点击直达皇家马厩合成工作台。
 */
export function renderPlayMountCard(opts: {
  meta: MetaStore;
  hero: HeroId;
  onOpenStable: () => void;
}): HTMLElement {
  const { meta, hero, onOpenStable } = opts;
  const state = meta.getState();
  const eff = meta.getHeroEffectiveMount(hero);
  const grazing = meta.getStableGrazingPending();
  const mergePairs = meta.mergeableMountPairCount();
  const codexClaimable = meta.claimableMountCodexCount();
  const freeLeft = meta.remainingDailyFreeMountSummons();
  const hasAlert = grazing.gold >= 16 || mergePairs > 0 || codexClaimable > 0 || freeLeft > 0;

  const rack = el('aside', 'lobbyMountCardA');
  rack.setAttribute('aria-label', `${heroZh(hero)}专属坐骑契约与皇家马厩入口`);

  const cap = el('div', 'lobbyMountCapA', '皇家马厩');
  rack.appendChild(cap);

  const btn = el(
    'button',
    eff.mount && eff.effectiveTier > 0
      ? `lobbyMountBtnA isFilled isTier-${eff.effectiveTier}${MOUNT_SPECIES[eff.mount.speciesId].isHybrid ? ' isHybrid' : ''}${!eff.isBound && eff.isResonant ? ' isResonant' : ''}`
      : 'lobbyMountBtnA isDefault',
  );
  btn.type = 'button';
  btn.dataset.lobbyMountEntry = '1';
  btn.dataset.equippedMount =
    eff.mount && eff.effectiveTier > 0
      ? `${eff.mount.speciesId}:T${eff.effectiveTier}${eff.isBound ? '' : ':res'}`
      : 'default';

  if (eff.mount && eff.effectiveTier > 0) {
    const m = eff.mount;
    const effTier = eff.effectiveTier as MountTier;
    const spec = MOUNT_SPECIES[m.speciesId];
    const tMeta = MOUNT_TIER_META[effTier];
    const mods = compileMountModifiers(m, meta.currentArena().index, {
      hero,
      effectiveTier: effTier,
      isResonant: eff.isResonant,
    })!;
    const visual = createMountVisualBadge({
      speciesId: m.speciesId,
      tier: effTier,
      size: 'md',
      heroOverride: m.useSpeciesSprite ? undefined : hero,
    });
    const tierLabel = eff.isBound
      ? spec.isHybrid
        ? `${tMeta.short}异`
        : tMeta.short
      : `共${tMeta.short}`;
    const tierPip = el(
      'span',
      `lobbyMountTierPip isTier-${effTier}${!eff.isBound ? ' isResonant' : ''}`,
      tierLabel,
    );
    const titleStr = eff.isBound
      ? mountDisplayTitle({ speciesId: m.speciesId, tier: effTier }).slice(0, 5)
      : '御厩共鸣';
    const nameEl = el('span', 'lobbyMountNameA', titleStr);
    const traitEl = el('span', 'lobbyMountTraitA', spec.traitName);
    btn.append(visual, tierPip, nameEl, traitEl);
    const handlingLine = describeMountHandling(mods).join('；');
    btn.title = `${eff.isBound ? '专属契约坐骑' : '御厩共鸣保底'}：[${tMeta.short}] ${mountDisplayTitle({ speciesId: m.speciesId, tier: effTier })}\n血脉特技：${spec.traitName} — ${spec.traitSummary}\n马具物理手感：${handlingLine}\n点击进入皇家马厩合成培养`;
  } else {
    const icon = el('span', 'lobbyMountDefaultIconA');
    icon.innerHTML = stableHorseshoeSvg(28);
    const nameEl = el('span', 'lobbyMountNameA', '本命战兽');
    const hintEl = el('span', 'lobbyMountTraitA', '合马结契');
    btn.append(icon, nameEl, hintEl);
    btn.title = '当前使用骑士本命战兽 · 点击进入皇家马厩合成神驹并缔结专属契约（含完整马具物理手感）！';
  }

  const statusText =
    grazing.gold >= 16
      ? `收 +${grazing.gold}金`
      : mergePairs > 0
        ? `可合 ×${mergePairs}`
        : freeLeft > 0
          ? `免费 ×${freeLeft}`
          : `繁育 ${state.stableMounts.length}/${STABLE_GRID_SIZE}`;
  const statusChip = el('span', hasAlert ? 'lobbyMountStatusChip isHot' : 'lobbyMountStatusChip', statusText);
  btn.appendChild(statusChip);

  if (hasAlert) {
    const dot = el('span', 'lobbyMountAlertDot', codexClaimable > 0 ? '赏' : '!');
    btn.appendChild(dot);
  }

  btn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    onOpenStable();
  });
  rack.appendChild(btn);
  return rack;
}

/** 皇家马厩全屏羊皮纸双栏工作台：左 4×4 繁育牧场合成棋盘（离格契约不占格子），右 每英雄专属契约/共鸣保底/马具物理手感/图鉴/马驿。 */
export function renderStableTab(opts: {
  body: HTMLElement;
  meta: MetaStore;
  stableState: StableTabState;
  showToast: (msg: string) => void;
  onChanged: () => void;
  onRerender: () => void;
  onSwitchHero?: (hero: HeroId) => void;
}): void {
  const { body, meta, stableState, showToast, onChanged, onRerender } = opts;
  const state = meta.getState();
  const unlockedHeroes = meta.unlockedHeroes();
  if (!unlockedHeroes.includes(stableState.hero)) {
    stableState.hero = unlockedHeroes[0] ?? 'hook';
  }
  const activeHero = stableState.hero;
  const boundHeroMount = meta.getHeroMount(activeHero);
  const effHeroMount = meta.getHeroEffectiveMount(activeHero);
  const resonanceTier = meta.getStableResonanceTier();
  const mounts = state.stableMounts;
  const mountBySlot = new Map<number, OwnedMount>(mounts.map((m) => [m.slotIndex, m]));
  const mountByUid = new Map<string, OwnedMount>(mounts.map((m) => [m.uid, m]));

  if (!stableState.selectedUid || !mountByUid.has(stableState.selectedUid)) {
    stableState.selectedUid = mounts[0]?.uid ?? null;
  }
  if (stableState.pendingHybrid) {
    const ph = stableState.pendingHybrid;
    const srcOk = mountByUid.has(ph.sourceUid);
    const dstOk = ph.targetHero
      ? state.heroMounts[ph.targetHero]?.uid === ph.targetUid
      : mountByUid.has(ph.targetUid);
    if (!srcOk || !dstOk) {
      stableState.pendingHybrid = null;
    }
  }

  const selectedMount = stableState.selectedUid ? (mountByUid.get(stableState.selectedUid) ?? null) : null;
  const grazing = meta.getStableGrazingPending();
  const freeLeft = meta.remainingDailyFreeMountSummons();
  const codexClaimable = meta.claimableMountCodexCount();

  const workspace = el('div', 'stableWorkspace');
  workspace.dataset.stableTab = '1';

  // ==================== 左栏：4×4 繁育牧场棋盘 ====================
  const leftCol = el('section', 'stableBoardCol');

  const topStrip = el('div', 'stableTopStrip');
  const resGroup = el('div', 'stableResGroup');
  const capPill = el('span', 'stableResPill', `繁育格 ${mounts.length}/${STABLE_GRID_SIZE}`);
  const oatPill = el('span', 'stableResPill isOat');
  oatPill.innerHTML = `${oatBundleSvg(15)}<span>燕麦 ${state.mountOats}</span>`;
  const catPill = el('span', 'stableResPill isCat');
  catPill.innerHTML = `${catalystHerbSvg(15)}<span>灵犀草 ${state.mountCatalysts}</span>`;
  const embPill = el('span', 'stableResPill isEmb');
  embPill.innerHTML = `${mountEmblemSvg(15)}<span>徽印 ${state.mountEmblems}</span>`;
  const pityPill = el(
    'span',
    state.mountPityCount >= MOUNT_PITY_MAX ? 'stableResPill isPityFull' : 'stableResPill isPity',
    state.mountPityCount >= MOUNT_PITY_MAX
      ? '灵犀满 · 下次杂交必异变！'
      : `杂交灵犀 ${state.mountPityCount}/${MOUNT_PITY_MAX}`,
  );
  resGroup.append(capPill, oatPill, catPill, embPill, pityPill);

  const harvestBtn = el(
    'button',
    grazing.gold > 0 || grazing.oats > 0 ? 'stableHarvestBtn isReady' : 'stableHarvestBtn',
    grazing.gold > 0 || grazing.oats > 0
      ? `收获放牧 +${grazing.gold}金${grazing.oats > 0 ? ` +${grazing.oats}草` : ''}`
      : `放牧中 (${grazing.goldPerHour}金/时)`,
  );
  harvestBtn.type = 'button';
  harvestBtn.dataset.stableHarvest = '1';
  harvestBtn.disabled = grazing.gold <= 0 && grazing.oats <= 0;
  harvestBtn.addEventListener('click', () => {
    const res = meta.harvestStableGrazing();
    showToast(res.message);
    if (res.ok) {
      onChanged();
      onRerender();
    }
  });
  topStrip.append(resGroup, harvestBtn);
  leftCol.appendChild(topStrip);

  // 牧场内二合一 / 跨系杂交
  const attemptMerge = (sourceUid: string, targetUid: string): void => {
    const src = mountByUid.get(sourceUid);
    const dst = mountByUid.get(targetUid);
    if (!src || !dst) return;
    const preview = previewMountMerge({
      source: src,
      target: dst,
      pityCount: state.mountPityCount,
      useCatalyst: false,
    });
    if (!preview.canMerge) {
      showToast(preview.reason ?? '当前两匹坐骑无法合成');
      return;
    }
    if (preview.mode === 'hybrid') {
      stableState.pendingHybrid = {
        sourceUid,
        targetUid,
        useCatalyst: state.mountCatalysts > 0 && !preview.pityGuaranteed,
      };
      stableState.selectedUid = targetUid;
      stableState.subTab = 'detail';
      onRerender();
      return;
    }
    const res = meta.mergeStableMounts(sourceUid, targetUid, false);
    showToast(res.message);
    if (res.ok && res.resultMount) {
      stableState.selectedUid = res.resultMount.uid;
      stableState.flashUid = res.resultMount.uid;
      stableState.flashMutated = Boolean(res.mutated);
      stableState.pendingHybrid = null;
      onChanged();
      onRerender();
    }
  };

  // 牧场坐骑直接原地融合进当前骑士的专属契约坐骑
  const attemptMergeIntoHero = (hero: HeroId, sourceUid: string): void => {
    const src = mountByUid.get(sourceUid);
    const dst = meta.getHeroMount(hero);
    if (!src || !dst) return;
    const preview = previewMountMerge({
      source: src,
      target: dst,
      pityCount: state.mountPityCount,
      useCatalyst: false,
    });
    if (!preview.canMerge) {
      showToast(preview.reason ?? '当前坐骑无法与专属契约坐骑融合');
      return;
    }
    if (preview.mode === 'hybrid') {
      stableState.pendingHybrid = {
        sourceUid,
        targetUid: dst.uid,
        targetHero: hero,
        useCatalyst: state.mountCatalysts > 0 && !preview.pityGuaranteed,
      };
      stableState.subTab = 'detail';
      onRerender();
      return;
    }
    const res = meta.mergePaddockIntoHeroMount(hero, sourceUid, false);
    showToast(res.message);
    if (res.ok && res.resultMount) {
      stableState.flashUid = res.resultMount.uid;
      stableState.flashMutated = Boolean(res.mutated);
      stableState.pendingHybrid = null;
      onChanged();
      onRerender();
    }
  };

  // 4×4 草场围栏棋盘（已结契坐骑已离格，全部 16 格专供繁育合成）
  const grid = el('div', 'stablePaddockGrid');
  grid.setAttribute('role', 'grid');
  grid.setAttribute('aria-label', '皇家马厩 4×4 繁育合成棋盘');
  let dragUid: string | null = null;

  for (let slotIdx = 0; slotIdx < STABLE_GRID_SIZE; slotIdx += 1) {
    const mount = mountBySlot.get(slotIdx) ?? null;
    const cell = el('div', mount ? 'stableCell isOccupied' : 'stableCell isEmpty');
    cell.dataset.stableSlot = String(slotIdx);

    let mergeRelation: 'none' | 'same' | 'hybrid' = 'none';
    if (selectedMount && mount && mount.uid !== selectedMount.uid) {
      const pv = previewMountMerge({
        source: selectedMount,
        target: mount,
        pityCount: state.mountPityCount,
        useCatalyst: false,
      });
      if (pv.canMerge) {
        mergeRelation = pv.mode === 'hybrid' ? 'hybrid' : 'same';
      }
    }

    let canFeedActiveHero = false;
    if (boundHeroMount && mount && !mount.locked) {
      const pvHero = previewMountMerge({
        source: mount,
        target: boundHeroMount,
        pityCount: state.mountPityCount,
        useCatalyst: false,
      });
      canFeedActiveHero = pvHero.canMerge;
    }

    if (mount) {
      const spec = MOUNT_SPECIES[mount.speciesId];
      const tMeta = MOUNT_TIER_META[mount.tier];
      const isSelected = stableState.selectedUid === mount.uid;
      const isFlash = stableState.flashUid === mount.uid;

      cell.dataset.mountUid = mount.uid;
      cell.dataset.mountSpecies = mount.speciesId;
      cell.dataset.mountTier = String(mount.tier);
      cell.draggable = true;
      if (isSelected) cell.classList.add('isSelected');
      if (mergeRelation === 'same') cell.classList.add('isMergeSame');
      if (mergeRelation === 'hybrid') cell.classList.add('isMergeHybrid');
      if (spec.isHybrid) cell.classList.add('isHybridCard');
      if (isFlash) cell.classList.add(stableState.flashMutated ? 'isFlashMutated' : 'isFlashMerge');
      cell.style.setProperty('--cell-accent', spec.accentCss);
      cell.style.setProperty('--cell-tier', tMeta.accent);

      const topLeft = el('div', 'stableCellTopLeft');
      if (canFeedActiveHero) {
        topLeft.appendChild(el('span', 'stableCellTag isFeedHero', '可升主骑'));
      }
      if (mount.locked) {
        topLeft.appendChild(el('span', 'stableCellTag isLocked', '锁'));
      }
      cell.appendChild(topLeft);

      const tierBadge = el(
        'span',
        `stableCellTier isTier-${mount.tier}${spec.isHybrid ? ' isHybrid' : ''}`,
        spec.isHybrid ? `${tMeta.short}异` : tMeta.short,
      );
      cell.appendChild(tierBadge);

      if (mergeRelation === 'same') {
        cell.appendChild(el('span', 'stableCellMergeHint isSame', '点此合↑'));
      } else if (mergeRelation === 'hybrid') {
        cell.appendChild(el('span', 'stableCellMergeHint isHybrid', '杂交✦'));
      }

      const visual = createMountVisualBadge({
        speciesId: mount.speciesId,
        tier: mount.tier,
        size: 'sm',
      });
      cell.appendChild(visual);

      const foot = el('div', 'stableCellFoot');
      const nameSpan = el('span', 'stableCellName', spec.shortName);
      const geneDef = MOUNT_GENE_DEFS[mount.primaryGene];
      const genePill = el('span', 'stableCellGene', geneDef.short);
      genePill.style.backgroundColor = geneDef.accent;
      foot.append(nameSpan, genePill);
      if (mount.secondaryGene) {
        const g2 = MOUNT_GENE_DEFS[mount.secondaryGene];
        const g2Pill = el('span', 'stableCellGene', g2.short);
        g2Pill.style.backgroundColor = g2.accent;
        foot.appendChild(g2Pill);
      }
      cell.appendChild(foot);

      cell.addEventListener('click', () => {
        if (selectedMount && selectedMount.uid !== mount.uid && mergeRelation !== 'none') {
          attemptMerge(selectedMount.uid, mount.uid);
          return;
        }
        stableState.selectedUid = mount.uid;
        stableState.pendingHybrid = null;
        stableState.flashUid = null;
        onRerender();
      });

      cell.addEventListener('dragstart', (ev) => {
        dragUid = mount.uid;
        cell.classList.add('isDragging');
        ev.dataTransfer?.setData('text/plain', mount.uid);
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = 'move';
        }
      });
      cell.addEventListener('dragend', () => {
        dragUid = null;
        cell.classList.remove('isDragging');
      });
    } else {
      const grassHint = el('span', 'stableEmptyGrass', '繁育栏');
      cell.appendChild(grassHint);
      cell.addEventListener('click', () => {
        if (selectedMount && !stableState.pendingHybrid) {
          const moved = meta.moveStableMount(selectedMount.uid, slotIdx);
          if (moved.ok) {
            onRerender();
          }
        }
      });
    }

    cell.addEventListener('dragover', (ev) => {
      ev.preventDefault();
      cell.classList.add('isDragOver');
    });
    cell.addEventListener('dragleave', () => {
      cell.classList.remove('isDragOver');
    });
    cell.addEventListener('drop', (ev) => {
      ev.preventDefault();
      cell.classList.remove('isDragOver');
      const fromUid = dragUid || ev.dataTransfer?.getData('text/plain') || '';
      if (!fromUid) return;
      if (!mount) {
        const res = meta.moveStableMount(fromUid, slotIdx);
        if (res.ok) onRerender();
        return;
      }
      if (mount.uid === fromUid) return;
      const src = mountByUid.get(fromUid);
      if (!src) return;
      const pv = previewMountMerge({
        source: src,
        target: mount,
        pityCount: state.mountPityCount,
        useCatalyst: false,
      });
      if (pv.canMerge) {
        attemptMerge(fromUid, mount.uid);
      } else {
        const res = meta.moveStableMount(fromUid, slotIdx);
        if (res.ok) onRerender();
      }
    });

    grid.appendChild(cell);
  }
  leftCol.appendChild(grid);

  // 底部召唤食槽与一键快合操作栏
  const actionBar = el('div', 'stableActionBar');
  const summonPrimaryBtn = el(
    'button',
    freeLeft > 0
      ? 'stableSummonBtn isFree'
      : state.mountOats >= MOUNT_SUMMON_OATS_COST
        ? 'stableSummonBtn isOat'
        : 'stableSummonBtn',
  );
  summonPrimaryBtn.type = 'button';
  summonPrimaryBtn.dataset.stableSummonPrimary = '1';
  if (freeLeft > 0) {
    summonPrimaryBtn.innerHTML = `${oatBundleSvg(16)}<span>免费召驹 (${freeLeft}/${MOUNT_DAILY_FREE_SUMMON_LIMIT})</span>`;
    summonPrimaryBtn.disabled = mounts.length >= STABLE_GRID_SIZE;
    summonPrimaryBtn.addEventListener('click', () => {
      const res = meta.summonStableMount('free');
      showToast(res.message);
      if (res.ok && res.mount) {
        stableState.selectedUid = res.mount.uid;
        stableState.flashUid = res.mount.uid;
        stableState.flashMutated = false;
        onChanged();
        onRerender();
      }
    });
  } else {
    summonPrimaryBtn.innerHTML = `${oatBundleSvg(16)}<span>燕麦召驹 (${MOUNT_SUMMON_OATS_COST}草)</span>`;
    summonPrimaryBtn.disabled = state.mountOats < MOUNT_SUMMON_OATS_COST || mounts.length >= STABLE_GRID_SIZE;
    summonPrimaryBtn.addEventListener('click', () => {
      const res = meta.summonStableMount('oats');
      showToast(res.message);
      if (res.ok && res.mount) {
        stableState.selectedUid = res.mount.uid;
        stableState.flashUid = res.mount.uid;
        stableState.flashMutated = false;
        onChanged();
        onRerender();
      }
    });
  }

  const summonGoldBtn = el('button', 'stableSummonBtn isGold', `金币召驹 (${MOUNT_SUMMON_GOLD_COST}金)`);
  summonGoldBtn.type = 'button';
  summonGoldBtn.dataset.stableSummonGold = '1';
  summonGoldBtn.disabled = state.gold < MOUNT_SUMMON_GOLD_COST || mounts.length >= STABLE_GRID_SIZE;
  summonGoldBtn.addEventListener('click', () => {
    const res = meta.summonStableMount('gold');
    showToast(res.message);
    if (res.ok && res.mount) {
      stableState.selectedUid = res.mount.uid;
      stableState.flashUid = res.mount.uid;
      stableState.flashMutated = false;
      onChanged();
      onRerender();
    }
  });

  const quickMergeBtn = el('button', 'stableUtilBtn', '一键快合 T1');
  quickMergeBtn.type = 'button';
  quickMergeBtn.dataset.stableQuickMerge = '1';
  quickMergeBtn.title = '自动将牧场内未锁定的同血统 T1 幼驹二合一升至 T2';
  quickMergeBtn.addEventListener('click', () => {
    const res = meta.quickMergeStableT1();
    showToast(res.message);
    if (res.ok) {
      stableState.pendingHybrid = null;
      onChanged();
      onRerender();
    }
  });

  const boardTip = el(
    'span',
    'stableBoardTip',
    '已结契坐骑离格出栏不占 4×4 空间；拖拽或点选合成后，可在右侧直接融进骑士专属坐骑！',
  );
  actionBar.append(summonPrimaryBtn, summonGoldBtn, quickMergeBtn, boardTip);
  leftCol.appendChild(actionBar);

  // ==================== 右栏：专属契约与牧场详情 / 杂交仪式 / 百骏图鉴 / 马驿兑换 ====================
  const rightCol = el('aside', 'stableSideCol');

  const subTabs = el('div', 'stableSubTabs');
  const makeSubTab = (id: StableSubTab, label: string, badge?: number): HTMLButtonElement => {
    const b = el('button', stableState.subTab === id ? 'stableSubTabBtn isActive' : 'stableSubTabBtn', label);
    b.type = 'button';
    b.dataset.stableSubTab = id;
    if (badge && badge > 0) {
      b.appendChild(el('span', 'stableSubTabBadge', String(badge)));
    }
    b.addEventListener('click', () => {
      stableState.subTab = id;
      stableState.pendingHybrid = null;
      onRerender();
    });
    return b;
  };
  subTabs.append(
    makeSubTab('detail', '专属契约'),
    makeSubTab('codex', `百骏图鉴 ${state.mountCodex.length}/10`, codexClaimable),
    makeSubTab('shop', '马驿兑换'),
  );
  rightCol.appendChild(subTabs);

  const sideBody = el('div', 'stableSideBody');

  if (stableState.pendingHybrid) {
    // ---- 秘典杂交仪式确认面板（支持牧场合成 & 原地融合进骑士契约坐骑） ----
    const ph = stableState.pendingHybrid;
    const src = mountByUid.get(ph.sourceUid)!;
    const dst = ph.targetHero ? state.heroMounts[ph.targetHero]! : mountByUid.get(ph.targetUid)!;
    const pv = previewMountMerge({
      source: src,
      target: dst,
      pityCount: state.mountPityCount,
      useCatalyst: ph.useCatalyst && state.mountCatalysts > 0,
    });
    const hybridSpec = pv.hybridSpeciesId ? MOUNT_SPECIES[pv.hybridSpeciesId] : null;

    const ritual = el('div', 'stableRitualCard');
    ritual.dataset.hybridRitual = '1';
    ritual.appendChild(
      el(
        'h3',
        'stableRitualTitle',
        ph.targetHero
          ? `秘典杂交 · ${heroZh(ph.targetHero)} 专属坐骑异变仪式`
          : '秘典杂交 · 跨血统异变仪式',
      ),
    );

    const pairRow = el('div', 'stableRitualPair');
    const makeMini = (m: OwnedMount, role: string): HTMLElement => {
      const box = el('div', 'stableRitualParent');
      box.append(
        createMountVisualBadge({ speciesId: m.speciesId, tier: m.tier, size: 'sm' }),
        el('div', 'stableRitualParentName', `${MOUNT_TIER_META[m.tier].short} ${MOUNT_SPECIES[m.speciesId].shortName}`),
        el('div', 'stableRitualParentRole', `${role} · ${MOUNT_GENE_DEFS[m.primaryGene].name}`),
      );
      return box;
    };
    pairRow.append(
      makeMini(src, '融育副驹'),
      el('span', 'stableRitualPlus', '+'),
      makeMini(dst, ph.targetHero ? `${heroZh(ph.targetHero)}主骑` : '留脉主驹'),
    );
    ritual.appendChild(pairRow);

    if (hybridSpec) {
      const targetBox = el('div', 'stableRitualTarget');
      targetBox.style.setProperty('--m-primary', hybridSpec.accentCss);
      targetBox.style.setProperty('--m-secondary', hybridSpec.secondaryCss);
      const tBadge = createMountVisualBadge({
        speciesId: hybridSpec.id,
        tier: pv.nextTier,
        size: 'md',
      });
      const tInfo = el('div', 'stableRitualTargetInfo');
      const pct = Math.round(pv.finalMutationRate * 100);
      const previewMods = compileMountModifiers(
        {
          uid: 'preview',
          speciesId: hybridSpec.id,
          tier: pv.nextTier,
          primaryGene: pv.keptPrimaryGene,
          secondaryGene: pv.inheritedSecondaryGene,
          slotIndex: -1,
          obtainedAt: 0,
        },
        meta.currentArena().index,
      )!;
      tInfo.append(
        el('div', 'stableRitualTargetName', `异变目标：[T${pv.nextTier}] ${hybridSpec.tierTitles[pv.nextTier - 1]}`),
        el('div', 'stableRitualRate', pv.pityGuaranteed ? '灵犀保底已满：100% 必出异变神兽！' : `本次异变成功率：${pct}%`),
        el('div', 'stableRitualTrait', `融合特技【${hybridSpec.traitName}】：${hybridSpec.traitSummary}`),
        el('div', 'stableRitualHandling', `双亲马具手感（60%×2）：${describeMountHandling(previewMods).join('；')}`),
      );
      targetBox.append(tBadge, tInfo);
      ritual.appendChild(targetBox);
    }

    const catRow = el('label', 'stableRitualCatRow');
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = ph.useCatalyst && state.mountCatalysts > 0;
    chk.disabled = state.mountCatalysts <= 0 || pv.pityGuaranteed;
    chk.addEventListener('change', () => {
      if (stableState.pendingHybrid) {
        stableState.pendingHybrid.useCatalyst = chk.checked;
        onRerender();
      }
    });
    const catTxt = el('span', 'stableRitualCatText');
    catTxt.innerHTML = `${catalystHerbSvg(15)} 投入 <b>星霜灵犀草 ×1</b>（异变率 +45% · 现有 ${state.mountCatalysts}）`;
    catRow.append(chk, catTxt);
    ritual.appendChild(catRow);

    const geneHint = el(
      'div',
      'stableRitualGeneHint',
      pv.inheritedSecondaryGene
        ? `双基因遗传：保留主基因【${MOUNT_GENE_DEFS[pv.keptPrimaryGene].name}】+ 继承副基因【${MOUNT_GENE_DEFS[pv.inheritedSecondaryGene].name}】`
        : `主基因继承：保留【${MOUNT_GENE_DEFS[pv.keptPrimaryGene].name}】`,
    );
    ritual.appendChild(geneHint);

    const ritualBtns = el('div', 'stableRitualBtns');
    const confirmBtn = el('button', 'stablePrimaryBtn isHybridConfirm', '开始秘典杂交！');
    confirmBtn.type = 'button';
    confirmBtn.dataset.confirmHybrid = '1';
    confirmBtn.addEventListener('click', () => {
      const useCat = ph.useCatalyst && state.mountCatalysts > 0;
      const res = ph.targetHero
        ? meta.mergePaddockIntoHeroMount(ph.targetHero, ph.sourceUid, useCat)
        : meta.mergeStableMounts(ph.sourceUid, ph.targetUid, useCat);
      showToast(res.message);
      stableState.pendingHybrid = null;
      if (res.ok && res.resultMount) {
        if (!ph.targetHero) {
          stableState.selectedUid = res.resultMount.uid;
        }
        stableState.flashUid = res.resultMount.uid;
        stableState.flashMutated = Boolean(res.mutated);
        onChanged();
      }
      onRerender();
    });
    const cancelBtn = el('button', 'stableGhostBtn', '先等等');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => {
      stableState.pendingHybrid = null;
      onRerender();
    });
    ritualBtns.append(confirmBtn, cancelBtn);
    ritual.appendChild(ritualBtns);
    sideBody.appendChild(ritual);
  } else if (stableState.subTab === 'detail') {
    // ---- 1) 骑士选择条（每位骑士独立专属契约 / 共鸣标） ----
    const heroStrip = el('div', 'stableHeroStrip');
    heroStrip.appendChild(el('span', 'stableHeroStripCap', '骑士专属坐骑：'));
    const heroBtns = el('div', 'stableHeroList');
    for (const h of unlockedHeroes) {
      const hEff = meta.getHeroEffectiveMount(h);
      const hb = el('button', h === activeHero ? 'stableHeroChip isActive' : 'stableHeroChip');
      hb.type = 'button';
      hb.dataset.stableHeroChip = h;
      const av = document.createElement('img');
      av.src = heroAvatarUrl(h);
      av.alt = heroZh(h);
      av.className = 'stableHeroChipAv';
      hb.append(av, el('span', 'stableHeroChipName', heroZh(h)));
      if (hEff.isBound && hEff.mount) {
        hb.appendChild(el('span', `stableHeroChipTier isTier-${hEff.mount.tier}`, `T${hEff.mount.tier}`));
      } else if (hEff.isResonant && hEff.effectiveTier > 0) {
        hb.appendChild(el('span', 'stableHeroChipTier isResonant', `共T${hEff.effectiveTier}`));
      }
      hb.addEventListener('click', () => {
        stableState.hero = h;
        opts.onSwitchHero?.(h);
        onRerender();
      });
      heroBtns.appendChild(hb);
    }
    heroStrip.appendChild(heroBtns);
    sideBody.appendChild(heroStrip);

    // ---- 2) 御厩共鸣保底横幅 ----
    const resBar = el(
      'div',
      resonanceTier > 0 ? 'stableResonanceBar isActive' : 'stableResonanceBar',
    );
    resBar.dataset.resonanceTier = String(resonanceTier);
    resBar.append(
      el('span', 'stableResonanceBadge', resonanceTier > 0 ? `✦ 御厩共鸣 T${resonanceTier}` : '✦ 御厩共鸣未激活'),
      el(
        'span',
        'stableResonanceDesc',
        resonanceTier > 0
          ? `未结契骑士自动保底 T${resonanceTier} 本命血脉与马具手感（双主 T5 达 T4 封顶）`
          : '任意骑士契约坐骑升至 T2/T3/T5 即开启全营地 T1/T2/T3 共鸣保底',
      ),
    );
    sideBody.appendChild(resBar);

    // ---- 3) 当前骑士专属契约栏（离格存储，支持原地融合/形态切换/解契回栏） ----
    const pactBox = el(
      'div',
      boundHeroMount
        ? `stableHeroPactBox isBound isTier-${boundHeroMount.tier}${stableState.flashUid === boundHeroMount.uid ? ' isFlashMerge' : ''}`
        : effHeroMount.isResonant
          ? 'stableHeroPactBox isResonant'
          : 'stableHeroPactBox isEmpty',
    );
    pactBox.dataset.heroPactBox = activeHero;

    if (boundHeroMount) {
      const bSpec = MOUNT_SPECIES[boundHeroMount.speciesId];
      const bMods = meta.getHeroMountMods(activeHero)!;
      const effTier = effHeroMount.effectiveTier as MountTier;
      const bTierMeta = MOUNT_TIER_META[boundHeroMount.tier];

      const pactHead = el('div', 'stablePactHead');
      const pactVisual = createMountVisualBadge({
        speciesId: boundHeroMount.speciesId,
        tier: effTier,
        size: 'sm',
        heroOverride: boundHeroMount.useSpeciesSprite ? undefined : activeHero,
      });
      const pactInfo = el('div', 'stablePactInfo');
      const pactTitleRow = el('div', 'stablePactTitleRow');
      pactTitleRow.append(
        el('span', `stableTierChip isMini isTier-${boundHeroMount.tier}`, `${bTierMeta.short} 契约`),
        el('strong', 'stablePactName', `${heroZh(activeHero)} · ${mountDisplayTitle(boundHeroMount)}`),
      );
      if (effHeroMount.isResonant && effTier > boundHeroMount.tier) {
        pactTitleRow.appendChild(el('span', 'stablePactResBoost', `共鸣→T${effTier}`));
      }
      const pactSub = el(
        'div',
        'stablePactSub',
        `【${bSpec.traitName}】· ${describeMountHandling(bMods).join('；')}`,
      );
      const pactGeneRow = el('div', 'stablePactGeneRow');
      const pg1 = MOUNT_GENE_DEFS[boundHeroMount.primaryGene];
      const pg1Tag = el('span', 'stableCellGene', `${pg1.name}`);
      pg1Tag.style.backgroundColor = pg1.accent;
      pactGeneRow.append(
        pg1Tag,
        el('span', 'stablePactGrazeTag', `离格放牧 +${mountGrazingGoldPerHour(boundHeroMount)}金/时`),
      );
      if (boundHeroMount.secondaryGene) {
        const pg2 = MOUNT_GENE_DEFS[boundHeroMount.secondaryGene];
        const pg2Tag = el('span', 'stableCellGene', pg2.name);
        pg2Tag.style.backgroundColor = pg2.accent;
        pactGeneRow.insertBefore(pg2Tag, pactGeneRow.lastChild);
      }
      pactInfo.append(pactTitleRow, pactSub, pactGeneRow);
      pactHead.append(pactVisual, pactInfo);
      pactBox.appendChild(pactHead);

      const pactBtns = el('div', 'stablePactActions');
      const canMorph = bMods.speciesSpriteHeroId !== activeHero;
      if (canMorph) {
        const morphBtn = el(
          'button',
          boundHeroMount.useSpeciesSprite ? 'stablePactMiniBtn isMorphOn' : 'stablePactMiniBtn',
          boundHeroMount.useSpeciesSprite ? '形态：幻化异兽 ⇄' : '形态：本命战兽 ⇄',
        );
        morphBtn.type = 'button';
        morphBtn.dataset.toggleMountMorph = '1';
        morphBtn.title = '切换局内坐骑外观：保留骑士本命战兽剪影（默认），或幻化为血统/异变物种外形';
        morphBtn.addEventListener('click', () => {
          const res = meta.toggleHeroMountAppearance(activeHero);
          showToast(res.message);
          if (res.ok) {
            onChanged();
            onRerender();
          }
        });
        pactBtns.appendChild(morphBtn);
      } else {
        pactBtns.appendChild(el('span', 'stablePactNativeNote', '本命血脉同形'));
      }

      const unbindBtn = el('button', 'stablePactMiniBtn isUnbind', '解契回栏');
      unbindBtn.type = 'button';
      unbindBtn.dataset.unbindHeroMount = '1';
      unbindBtn.title = '将专属坐骑送回 4×4 繁育牧场空位（可用于退役或自由调整）';
      unbindBtn.addEventListener('click', () => {
        const res = meta.equipHeroMount(activeHero, null);
        showToast(res.message);
        if (res.ok) {
          onChanged();
          onRerender();
        }
      });
      pactBtns.appendChild(unbindBtn);
      pactBox.appendChild(pactBtns);
    } else if (effHeroMount.isResonant && effHeroMount.mount && effHeroMount.effectiveTier > 0) {
      const rMount = effHeroMount.mount;
      const rTier = effHeroMount.effectiveTier as MountTier;
      const rSpec = MOUNT_SPECIES[rMount.speciesId];
      const rMods = meta.getHeroMountMods(activeHero)!;
      const pactHead = el('div', 'stablePactHead');
      pactHead.append(
        createMountVisualBadge({
          speciesId: rMount.speciesId,
          tier: rTier,
          size: 'sm',
          heroOverride: activeHero,
        }),
        (() => {
          const info = el('div', 'stablePactInfo');
          info.append(
            el('strong', 'stablePactName', `${heroZh(activeHero)} · 御厩共鸣 [T${rTier}] ${rSpec.name}`),
            el('div', 'stablePactSub', `【${rSpec.traitName}】· ${describeMountHandling(rMods).join('；')}`),
            el('div', 'stablePactHint', '下方选中牧场坐骑点「缔结契约」，即可自选血统/双基因/异变神兽'),
          );
          return info;
        })(),
      );
      pactBox.appendChild(pactHead);
    } else {
      pactBox.append(
        el('strong', 'stablePactName', `${heroZh(activeHero)} · 尚未缔结专属坐骑契约`),
        el('div', 'stablePactHint', '在左侧 4×4 牧场点选坐骑并点击下方「缔结契约」，移出棋盘腾格且立享马具手感与血脉特技！'),
      );
    }
    sideBody.appendChild(pactBox);

    // ---- 4) 当前选中的 4×4 牧场坐骑详情与操作卡 ----
    if (selectedMount) {
      const spec = MOUNT_SPECIES[selectedMount.speciesId];
      const tMeta = MOUNT_TIER_META[selectedMount.tier];
      const mods = compileMountModifiers(selectedMount, meta.currentArena().index)!;
      const heroMergePv = boundHeroMount
        ? previewMountMerge({
            source: selectedMount,
            target: boundHeroMount,
            pityCount: state.mountPityCount,
            useCatalyst: false,
          })
        : null;

      const card = el('div', `stableDetailCard isTier-${selectedMount.tier}${spec.isHybrid ? ' isHybrid' : ''}`);
      card.style.setProperty('--m-primary', spec.accentCss);
      card.style.setProperty('--m-secondary', spec.secondaryCss);

      const head = el('div', 'stableDetailHead');
      const preview = createMountVisualBadge({
        speciesId: selectedMount.speciesId,
        tier: selectedMount.tier,
        size: 'lg',
      });
      const titleCol = el('div', 'stableDetailTitleCol');
      const badgeRow = el('div', 'stableDetailBadges');
      const linChip = el('span', 'stableLineageChip');
      linChip.innerHTML = `${lineageCrestSvg(spec.lineage, 13)}<span>${spec.isHybrid ? '跨系异变神兽' : spec.name}</span>`;
      const tierChip = el('span', `stableTierChip isTier-${selectedMount.tier}`, `${tMeta.short} · ${tMeta.label}`);
      badgeRow.append(linChip, tierChip);

      titleCol.append(
        badgeRow,
        el('h3', 'stableDetailName', mountDisplayTitle(selectedMount)),
        el('div', 'stableDetailArmor', `进化外形：${tMeta.armorDesc}`),
        el('div', 'stableDetailGraze', `牧场放牧：+${mountGrazingGoldPerHour(selectedMount)} 金币/时`),
      );
      head.append(preview, titleCol);
      card.appendChild(head);

      // 血脉战斗特技卡
      const traitBox = el('div', 'stableTraitBox');
      const traitHead = el('div', 'stableTraitHead');
      traitHead.append(
        el('span', 'stableTraitName', `血脉特技 · 【${spec.traitName}】`),
        el('span', 'stableTraitCd', `冷却 ${mods.traitCdSec.toFixed(1)}s`),
      );
      traitBox.append(traitHead, el('p', 'stableTraitDesc', spec.traitSummary));
      card.appendChild(traitBox);

      // 融合马具物理手感卡
      const handlingBox = el('div', 'stableHandlingBox');
      const handlingTitle = spec.isHybrid && spec.parents
        ? `马具物理手感 · 双亲融合（${MOUNT_SPECIES[spec.parents[0]].shortName}+${MOUNT_SPECIES[spec.parents[1]].shortName}）`
        : `马具物理手感 · ${MOUNT_LINEAGE_HANDLING_LABEL[spec.lineage].title}`;
      handlingBox.appendChild(el('div', 'stableHandlingTitle', handlingTitle));
      for (const line of describeMountHandling(mods)) {
        handlingBox.appendChild(el('div', 'stableHandlingLine', `• ${line}`));
      }
      card.appendChild(handlingBox);

      // 基因词条列表
      const genesBox = el('div', 'stableGenesBox');
      const g1 = MOUNT_GENE_DEFS[selectedMount.primaryGene];
      const renderGeneRow = (g: typeof g1, role: string): HTMLElement => {
        const row = el('div', 'stableGeneRow');
        const pill = el('span', 'stableGeneTag', `${role} · ${g.name}`);
        pill.style.backgroundColor = g.accent;
        row.append(pill, el('span', 'stableGeneDesc', g.desc));
        return row;
      };
      genesBox.appendChild(renderGeneRow(g1, '主基因'));
      if (selectedMount.secondaryGene) {
        genesBox.appendChild(renderGeneRow(MOUNT_GENE_DEFS[selectedMount.secondaryGene], '副基因'));
      } else {
        genesBox.appendChild(
          el('div', 'stableGeneSlotHint', selectedMount.tier >= 4 ? '与不同基因伙伴合至更高阶可继承双基因' : '升至 T4 名驹解锁双亲双基因遗传槽'),
        );
      }
      card.appendChild(genesBox);

      // 结契 / 原地融合升阶 / 锁马 / 退役按钮区
      const btnRow = el('div', 'stableDetailActions');

      if (heroMergePv?.canMerge && boundHeroMount) {
        const feedBtn = el(
          'button',
          heroMergePv.mode === 'hybrid'
            ? 'stablePrimaryBtn isHybridConfirm'
            : 'stablePrimaryBtn isFeedMerge',
          heroMergePv.mode === 'hybrid'
            ? `✦ 与 ${heroZh(activeHero)} 主骑秘典杂交 (→T${heroMergePv.nextTier})`
            : `⬆ 融合进 ${heroZh(activeHero)} 专属坐骑 (→T${heroMergePv.nextTier})`,
        );
        feedBtn.type = 'button';
        feedBtn.dataset.stableFeedHeroBtn = '1';
        feedBtn.addEventListener('click', () => {
          attemptMergeIntoHero(activeHero, selectedMount.uid);
        });
        btnRow.appendChild(feedBtn);
      }

      const equipBtn = el(
        'button',
        heroMergePv?.canMerge ? 'stableGhostBtn' : 'stablePrimaryBtn',
        boundHeroMount
          ? `换契给 ${heroZh(activeHero)}（旧骑回栏）`
          : `与 ${heroZh(activeHero)} 缔结契约（移出棋盘）`,
      );
      equipBtn.type = 'button';
      equipBtn.dataset.stableEquipBtn = '1';
      equipBtn.addEventListener('click', () => {
        const res = meta.equipHeroMount(activeHero, selectedMount.uid);
        showToast(res.message);
        if (res.ok) {
          stableState.selectedUid = null;
          onChanged();
          onRerender();
        }
      });
      btnRow.appendChild(equipBtn);

      const subRow = el('div', 'stableDetailSubActions');
      const lockBtn = el('button', selectedMount.locked ? 'stableUtilBtn isLocked' : 'stableUtilBtn', selectedMount.locked ? '已上锁 · 点击解锁' : '上锁防误合');
      lockBtn.type = 'button';
      lockBtn.addEventListener('click', () => {
        const res = meta.toggleMountLock(selectedMount.uid);
        showToast(res.message);
        if (res.ok) onRerender();
      });

      const hybridMul = spec.isHybrid ? 1.5 : 1;
      const rGold = Math.round(tMeta.retireGold * hybridMul);
      const rEmb = Math.round(tMeta.retireEmblems * hybridMul);
      const retireBtn = el('button', 'stableDangerBtn', `退役 (+${rGold}金 +${rEmb}印)`);
      retireBtn.type = 'button';
      retireBtn.disabled = Boolean(selectedMount.locked);
      retireBtn.addEventListener('click', () => {
        const res = meta.retireStableMount(selectedMount.uid);
        showToast(res.message);
        if (res.ok) {
          stableState.selectedUid = null;
          onChanged();
          onRerender();
        }
      });

      subRow.append(lockBtn, retireBtn);
      btnRow.appendChild(subRow);
      card.appendChild(btnRow);
      sideBody.appendChild(card);
    } else {
      sideBody.appendChild(
        el(
          'div',
          'stableEmptySide',
          '4×4 繁育牧场当前空着（已结契坐骑均在骑士专属槽中），点击左下「召驹」继续繁育升阶吧！',
        ),
      );
    }
  } else if (stableState.subTab === 'codex') {
    // ---- 百骏图鉴 & 跨系杂交秘典配方（含马具物理手感对照） ----
    const codexWrap = el('div', 'stableCodexWrap');

    const renderSpeciesCard = (sid: MountSpeciesId): HTMLElement => {
      const spec = MOUNT_SPECIES[sid];
      const unlocked = state.mountCodex.includes(sid);
      const claimed = state.mountCodexClaimed.includes(sid);
      const row = el('div', unlocked ? 'stableCodexCard isUnlocked' : 'stableCodexCard isLocked');
      const previewTier = spec.isHybrid ? 4 : 3;
      const visual = createMountVisualBadge({ speciesId: sid, tier: previewTier, size: 'sm' });
      const info = el('div', 'stableCodexInfo');
      const titleLine = el('div', 'stableCodexTitle');
      titleLine.appendChild(el('span', 'stableCodexName', spec.name));
      if (spec.parents) {
        titleLine.appendChild(
          el(
            'span',
            'stableCodexFormula',
            `${MOUNT_SPECIES[spec.parents[0]].shortName} + ${MOUNT_SPECIES[spec.parents[1]].shortName}`,
          ),
        );
      } else {
        titleLine.appendChild(
          el('span', 'stableCodexFormula isBase', MOUNT_LINEAGE_HANDLING_LABEL[spec.lineage].title),
        );
      }
      const handlingSummary = spec.parents
        ? `手感双修：${MOUNT_LINEAGE_HANDLING_LABEL[spec.parents[0]].focus} + ${MOUNT_LINEAGE_HANDLING_LABEL[spec.parents[1]].focus}`
        : `手感专精：${MOUNT_LINEAGE_HANDLING_LABEL[spec.lineage].focus}`;
      info.append(
        titleLine,
        el('div', 'stableCodexTrait', `【${spec.traitName}】${spec.traitSummary}`),
        el('div', 'stableCodexHandling', handlingSummary),
      );

      const right = el('div', 'stableCodexAction');
      if (unlocked && !claimed) {
        const claimBtn = el(
          'button',
          'stableCodexClaimBtn',
          `领 +${spec.codexGold}金${spec.codexCatalysts > 0 ? ' +1草' : ''}`,
        );
        claimBtn.type = 'button';
        claimBtn.dataset.claimCodex = sid;
        claimBtn.addEventListener('click', () => {
          const res = meta.claimMountCodex(sid);
          showToast(res.message);
          if (res.ok) {
            onChanged();
            onRerender();
          }
        });
        right.appendChild(claimBtn);
      } else if (claimed) {
        right.appendChild(el('span', 'stableCodexDone', '已领赏'));
      } else {
        right.appendChild(el('span', 'stableCodexLocked', spec.isHybrid ? 'T3+ 杂交' : '待召唤'));
      }
      row.append(visual, info, right);
      return row;
    };

    codexWrap.appendChild(el('div', 'stableCodexSecTitle', '四大基础血统（各自承袭一款经典马具物理手感 · T1 → T6）'));
    for (const id of MOUNT_BASE_LINEAGES) {
      codexWrap.appendChild(renderSpeciesCard(id));
    }
    codexWrap.appendChild(el('div', 'stableCodexSecTitle', '六大跨系杂交异变神兽（双亲手感 60%×2 融合 · T3+ 异系融育）'));
    for (const id of MOUNT_HYBRID_SPECIES) {
      codexWrap.appendChild(renderSpeciesCard(id));
    }
    sideBody.appendChild(codexWrap);
  } else {
    // ---- 皇家马驿：良驹徽印定向补缺兑换 ----
    const shopWrap = el('div', 'stableShopWrap');
    const bal = el('div', 'stableShopBalance');
    bal.innerHTML = `${mountEmblemSvg(18)}<span>当前持有良驹徽印：<b>${state.mountEmblems}</b>（退役多余坐骑返还）</span>`;
    shopWrap.appendChild(bal);

    for (const lin of MOUNT_BASE_LINEAGES) {
      const spec = MOUNT_SPECIES[lin];
      const item = el('div', 'stableShopItem');
      const v = createMountVisualBadge({ speciesId: lin, tier: 2, size: 'sm' });
      const info = el('div', 'stableShopInfo');
      info.append(
        el('div', 'stableShopName', `[T2] ${spec.tierTitles[1]}（${MOUNT_LINEAGE_HANDLING_LABEL[lin].title}）`),
        el('div', 'stableShopDesc', `${MOUNT_LINEAGE_HANDLING_LABEL[lin].focus} · 稳定补齐 ${spec.name} 血统`),
      );
      const buyBtn = el('button', 'stablePrimaryBtn isCompact', `${MOUNT_EMBLEM_T2_COST} 徽印`);
      buyBtn.type = 'button';
      buyBtn.disabled = state.mountEmblems < MOUNT_EMBLEM_T2_COST || mounts.length >= STABLE_GRID_SIZE;
      buyBtn.addEventListener('click', () => {
        const res = meta.redeemStableEmblem(lin);
        showToast(res.message);
        if (res.ok && res.mount) {
          stableState.selectedUid = res.mount.uid;
          stableState.subTab = 'detail';
          onChanged();
          onRerender();
        }
      });
      item.append(v, info, buyBtn);
      shopWrap.appendChild(item);
    }

    const catItem = el('div', 'stableShopItem isCatalyst');
    const catIcon = el('div', 'stableShopIconBox');
    catIcon.innerHTML = catalystHerbSvg(30);
    const catInfo = el('div', 'stableShopInfo');
    catInfo.append(
      el('div', 'stableShopName', '星霜灵犀草 ×1（杂交催化剂）'),
      el('div', 'stableShopDesc', 'T3+ 跨系杂交时投入，本次隐藏异变概率直接 +45%'),
    );
    const catBtn = el('button', 'stablePrimaryBtn isCompact', `${MOUNT_EMBLEM_CATALYST_COST} 徽印`);
    catBtn.type = 'button';
    catBtn.disabled = state.mountEmblems < MOUNT_EMBLEM_CATALYST_COST;
    catBtn.addEventListener('click', () => {
      const res = meta.redeemStableEmblem('catalyst');
      showToast(res.message);
      if (res.ok) {
        onChanged();
        onRerender();
      }
    });
    catItem.append(catIcon, catInfo, catBtn);
    shopWrap.appendChild(catItem);
    sideBody.appendChild(shopWrap);
  }

  rightCol.appendChild(sideBody);
  workspace.append(leftCol, rightCol);
  body.appendChild(workspace);
}
