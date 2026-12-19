import { heroAvatarUrl } from '../heroes/heroAvatars';
import { heroZh, type HeroId } from '../heroes/heroIds';
import {
  MOUNT_BASE_LINEAGES,
  MOUNT_EMBLEM_CATALYST_COST,
  MOUNT_EMBLEM_T2_COST,
  MOUNT_GENE_DEFS,
  MOUNT_HYBRID_SPECIES,
  MOUNT_PITY_MAX,
  MOUNT_SPECIES,
  MOUNT_SUMMON_GOLD_COST,
  MOUNT_SUMMON_OATS_COST,
  MOUNT_TIER_META,
  STABLE_GRID_SIZE,
  compileMountModifiers,
  mountDisplayTitle,
  mountGrazingGoldPerHour,
  previewMountMerge,
  type MountSpeciesId,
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
 * 主大厅中央战马左侧对称挂牌（与右侧「战具 3/3」左右平衡，不挤占左下 4 键军需坞）。
 * 实时预览当前骑士的真实换乘坐骑与阶位特效，点击直达皇家马厩合成工作台。
 */
export function renderPlayMountCard(opts: {
  meta: MetaStore;
  hero: HeroId;
  onOpenStable: () => void;
}): HTMLElement {
  const { meta, hero, onOpenStable } = opts;
  const state = meta.getState();
  const equipped = meta.getHeroMount(hero);
  const grazing = meta.getStableGrazingPending();
  const mergePairs = meta.mergeableMountPairCount();
  const codexClaimable = meta.claimableMountCodexCount();
  const freeReady = meta.hasDailyFreeMountSummon();
  const hasAlert = grazing.gold >= 16 || mergePairs > 0 || codexClaimable > 0 || freeReady;

  const rack = el('aside', 'lobbyMountCardA');
  rack.setAttribute('aria-label', `${heroZh(hero)}伴骑坐骑与皇家马厩入口`);

  const cap = el('div', 'lobbyMountCapA', '皇家马厩');
  rack.appendChild(cap);

  const btn = el(
    'button',
    equipped
      ? `lobbyMountBtnA isFilled isTier-${equipped.tier}${MOUNT_SPECIES[equipped.speciesId].isHybrid ? ' isHybrid' : ''}`
      : 'lobbyMountBtnA isDefault',
  );
  btn.type = 'button';
  btn.dataset.lobbyMountEntry = '1';
  btn.dataset.equippedMount = equipped ? `${equipped.speciesId}:T${equipped.tier}` : 'default';

  if (equipped) {
    const spec = MOUNT_SPECIES[equipped.speciesId];
    const tMeta = MOUNT_TIER_META[equipped.tier];
    const visual = createMountVisualBadge({
      speciesId: equipped.speciesId,
      tier: equipped.tier,
      size: 'md',
    });
    const tierPip = el('span', `lobbyMountTierPip isTier-${equipped.tier}`, spec.isHybrid ? `${tMeta.short}异` : tMeta.short);
    const nameEl = el('span', 'lobbyMountNameA', mountDisplayTitle(equipped).slice(0, 5));
    const traitEl = el('span', 'lobbyMountTraitA', spec.traitName);
    btn.append(visual, tierPip, nameEl, traitEl);
    btn.title = `当前伴骑：[${tMeta.short}] ${mountDisplayTitle(equipped)}\n血脉特技：${spec.traitName} — ${spec.traitSummary}\n局内真·换乘出战 · 点击进入皇家马厩`;
  } else {
    const icon = el('span', 'lobbyMountDefaultIconA');
    icon.innerHTML = stableHorseshoeSvg(28);
    const nameEl = el('span', 'lobbyMountNameA', '本命战兽');
    const hintEl = el('span', 'lobbyMountTraitA', '合马换乘');
    btn.append(icon, nameEl, hintEl);
    btn.title = '当前使用骑士本命战兽 · 点击进入皇家马厩合成神驹并换乘出战！';
  }

  // 底部简洁行动状态提示
  const statusText =
    grazing.gold >= 16
      ? `收 +${grazing.gold}金`
      : mergePairs > 0
        ? `可合 ×${mergePairs}`
        : freeReady
          ? '免费召驹'
          : `牧场 ${state.stableMounts.length}/${STABLE_GRID_SIZE}`;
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

/** 皇家马厩全屏羊皮纸双栏工作台：左 4×4 阳光草场拖拽/点选合成棋盘，右 详情/杂交仪式/百骏图鉴/马驿兑换。 */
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
  const equippedMount = meta.getHeroMount(activeHero);
  const mounts = state.stableMounts;
  const mountBySlot = new Map<number, OwnedMount>(mounts.map((m) => [m.slotIndex, m]));
  const mountByUid = new Map<string, OwnedMount>(mounts.map((m) => [m.uid, m]));

  if (!stableState.selectedUid || !mountByUid.has(stableState.selectedUid)) {
    stableState.selectedUid = equippedMount?.uid ?? mounts[0]?.uid ?? null;
  }
  if (
    stableState.pendingHybrid &&
    (!mountByUid.has(stableState.pendingHybrid.sourceUid) ||
      !mountByUid.has(stableState.pendingHybrid.targetUid))
  ) {
    stableState.pendingHybrid = null;
  }

  const selectedMount = stableState.selectedUid ? (mountByUid.get(stableState.selectedUid) ?? null) : null;
  const grazing = meta.getStableGrazingPending();
  const freeReady = meta.hasDailyFreeMountSummon();
  const codexClaimable = meta.claimableMountCodexCount();

  const workspace = el('div', 'stableWorkspace');
  workspace.dataset.stableTab = '1';

  // ==================== 左栏：4×4 阳光牧场棋盘 ====================
  const leftCol = el('section', 'stableBoardCol');

  // 顶部牧场资源与放牧收获条
  const topStrip = el('div', 'stableTopStrip');
  const resGroup = el('div', 'stableResGroup');
  const capPill = el('span', 'stableResPill', `牧场 ${mounts.length}/${STABLE_GRID_SIZE}`);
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

  // 处理两匹马尝试合成（同系直接合，T3+ 跨系弹出秘典杂交仪式确认）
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

  // 4×4 草场围栏棋盘
  const grid = el('div', 'stablePaddockGrid');
  grid.setAttribute('role', 'grid');
  grid.setAttribute('aria-label', '皇家马厩 4×4 合成棋盘');
  let dragUid: string | null = null;

  for (let slotIdx = 0; slotIdx < STABLE_GRID_SIZE; slotIdx += 1) {
    const mount = mountBySlot.get(slotIdx) ?? null;
    const cell = el('div', mount ? 'stableCell isOccupied' : 'stableCell isEmpty');
    cell.dataset.stableSlot = String(slotIdx);

    // 选中某匹马时，实时高亮所有可同系升阶（金）或可跨系杂交（紫）的伙伴格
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

    if (mount) {
      const spec = MOUNT_SPECIES[mount.speciesId];
      const tMeta = MOUNT_TIER_META[mount.tier];
      const isSelected = stableState.selectedUid === mount.uid;
      const isEquippedHero = equippedMount?.uid === mount.uid;
      const equippedOwners = meta.isMountEquippedByAny(mount.uid);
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

      // 左上角标（上锁 / 当前英雄骑乘中 / 其余英雄共用）
      const topLeft = el('div', 'stableCellTopLeft');
      if (isEquippedHero) {
        topLeft.appendChild(el('span', 'stableCellTag isRiding', '出战'));
      } else if (equippedOwners.length > 0) {
        topLeft.appendChild(el('span', 'stableCellTag isShared', '伴'));
      }
      if (mount.locked) {
        topLeft.appendChild(el('span', 'stableCellTag isLocked', '锁'));
      }
      cell.appendChild(topLeft);

      // 右上角阶位徽章
      const tierBadge = el(
        'span',
        `stableCellTier isTier-${mount.tier}${spec.isHybrid ? ' isHybrid' : ''}`,
        spec.isHybrid ? `${tMeta.short}异` : tMeta.short,
      );
      cell.appendChild(tierBadge);

      // 可合成行动浮标（选中伙伴后直观提示点击即可合成）
      if (mergeRelation === 'same') {
        cell.appendChild(el('span', 'stableCellMergeHint isSame', '点此合↑'));
      } else if (mergeRelation === 'hybrid') {
        cell.appendChild(el('span', 'stableCellMergeHint isHybrid', '杂交✦'));
      }

      // 中央真实战场坐骑预览体
      const visual = createMountVisualBadge({
        speciesId: mount.speciesId,
        tier: mount.tier,
        size: 'sm',
      });
      cell.appendChild(visual);

      // 底部物种名 + 基因微标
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

      // 点击交互：若正选中了可合成伙伴，则点此格立刻触发二合一/跨系杂交；否则切换选中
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

      // 桌面拖拽交互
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
      const grassHint = el('span', 'stableEmptyGrass', '草栏');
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
    freeReady
      ? 'stableSummonBtn isFree'
      : state.mountOats >= MOUNT_SUMMON_OATS_COST
        ? 'stableSummonBtn isOat'
        : 'stableSummonBtn',
  );
  summonPrimaryBtn.type = 'button';
  summonPrimaryBtn.dataset.stableSummonPrimary = '1';
  if (freeReady) {
    summonPrimaryBtn.innerHTML = `${oatBundleSvg(16)}<span>今日免费召驹</span>`;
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
    '拖拽或依次点选两匹同阶坐骑即可合成；T3+ 异血统可触发秘典杂交异变！',
  );
  actionBar.append(summonPrimaryBtn, summonGoldBtn, quickMergeBtn, boardTip);
  leftCol.appendChild(actionBar);

  // ==================== 右栏：详情 / 杂交仪式 / 图鉴 / 马驿 ====================
  const rightCol = el('aside', 'stableSideCol');

  // 子页签切栏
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
    makeSubTab('detail', '伴骑详情'),
    makeSubTab('codex', `百骏图鉴 ${state.mountCodex.length}/10`, codexClaimable),
    makeSubTab('shop', '马驿兑换'),
  );
  rightCol.appendChild(subTabs);

  const sideBody = el('div', 'stableSideBody');

  if (stableState.pendingHybrid) {
    // ---- 秘典杂交仪式确认面板 ----
    const ph = stableState.pendingHybrid;
    const src = mountByUid.get(ph.sourceUid)!;
    const dst = mountByUid.get(ph.targetUid)!;
    const pv = previewMountMerge({
      source: src,
      target: dst,
      pityCount: state.mountPityCount,
      useCatalyst: ph.useCatalyst && state.mountCatalysts > 0,
    });
    const hybridSpec = pv.hybridSpeciesId ? MOUNT_SPECIES[pv.hybridSpeciesId] : null;

    const ritual = el('div', 'stableRitualCard');
    ritual.dataset.hybridRitual = '1';
    ritual.appendChild(el('h3', 'stableRitualTitle', '秘典杂交 · 跨血统异变仪式'));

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
      makeMini(dst, '留脉主驹'),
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
      tInfo.append(
        el('div', 'stableRitualTargetName', `异变目标：[T${pv.nextTier}] ${hybridSpec.tierTitles[pv.nextTier - 1]}`),
        el('div', 'stableRitualRate', pv.pityGuaranteed ? '灵犀保底已满：100% 必出异变神兽！' : `本次异变成功率：${pct}%`),
        el('div', 'stableRitualTrait', `融合特技【${hybridSpec.traitName}】：${hybridSpec.traitSummary}`),
      );
      targetBox.append(tBadge, tInfo);
      ritual.appendChild(targetBox);
    }

    // 灵犀草催化勾选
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

    // 基因遗传预览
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
      const res = meta.mergeStableMounts(
        ph.sourceUid,
        ph.targetUid,
        ph.useCatalyst && state.mountCatalysts > 0,
      );
      showToast(res.message);
      stableState.pendingHybrid = null;
      if (res.ok && res.resultMount) {
        stableState.selectedUid = res.resultMount.uid;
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
    // ---- 坐骑详情与跨英雄装配面板 ----
    const heroStrip = el('div', 'stableHeroStrip');
    heroStrip.appendChild(el('span', 'stableHeroStripCap', '为骑士换乘：'));
    const heroBtns = el('div', 'stableHeroList');
    for (const h of unlockedHeroes) {
      const hMount = meta.getHeroMount(h);
      const hb = el('button', h === activeHero ? 'stableHeroChip isActive' : 'stableHeroChip');
      hb.type = 'button';
      const av = document.createElement('img');
      av.src = heroAvatarUrl(h);
      av.alt = heroZh(h);
      av.className = 'stableHeroChipAv';
      hb.append(av, el('span', 'stableHeroChipName', heroZh(h)));
      if (hMount) {
        hb.appendChild(el('span', `stableHeroChipTier isTier-${hMount.tier}`, `T${hMount.tier}`));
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

    if (selectedMount) {
      const spec = MOUNT_SPECIES[selectedMount.speciesId];
      const tMeta = MOUNT_TIER_META[selectedMount.tier];
      const mods = compileMountModifiers(selectedMount, meta.currentArena().index)!;
      const isEquippedHere = equippedMount?.uid === selectedMount.uid;
      const owners = meta.isMountEquippedByAny(selectedMount.uid);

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
        el('div', 'stableDetailArmor', `战场形态：${tMeta.armorDesc}（真实换乘）`),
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

      if (owners.length > 0) {
        card.appendChild(
          el('div', 'stableOwnersLine', `当前出战骑手：${owners.map((h) => heroZh(h)).join('、')}`),
        );
      }

      // 装配 / 锁马 / 退役按钮区
      const btnRow = el('div', 'stableDetailActions');
      const equipBtn = el(
        'button',
        isEquippedHere ? 'stableGhostBtn isUnequip' : 'stablePrimaryBtn',
        isEquippedHere ? `卸下（恢复${heroZh(activeHero)}本命坐骑）` : `换乘出战（${heroZh(activeHero)}）`,
      );
      equipBtn.type = 'button';
      equipBtn.dataset.stableEquipBtn = '1';
      equipBtn.addEventListener('click', () => {
        const res = meta.equipHeroMount(activeHero, isEquippedHere ? null : selectedMount.uid);
        showToast(res.message);
        if (res.ok) {
          onChanged();
          onRerender();
        }
      });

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
      btnRow.append(equipBtn, subRow);
      card.appendChild(btnRow);
      sideBody.appendChild(card);
    } else {
      sideBody.appendChild(el('div', 'stableEmptySide', '牧场暂时空空如也，点击左下「召驹」迎来你的第一匹小战驹吧！'));
    }
  } else if (stableState.subTab === 'codex') {
    // ---- 百骏图鉴 & 跨系杂交秘典配方 ----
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
        titleLine.appendChild(el('span', 'stableCodexFormula isBase', '基础血统'));
      }
      info.append(titleLine, el('div', 'stableCodexTrait', `【${spec.traitName}】${spec.traitSummary}`));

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

    codexWrap.appendChild(el('div', 'stableCodexSecTitle', '四大基础血统（T1 → T6 稳步进化）'));
    for (const id of MOUNT_BASE_LINEAGES) {
      codexWrap.appendChild(renderSpeciesCard(id));
    }
    codexWrap.appendChild(el('div', 'stableCodexSecTitle', '六大跨系杂交异变神兽（T3+ 异系融育）'));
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
        el('div', 'stableShopName', `[T2] ${spec.tierTitles[1]}（定向种驹）`),
        el('div', 'stableShopDesc', `稳定补齐 ${spec.name} 血统，更快凑出 T3 跨系杂交`),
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
