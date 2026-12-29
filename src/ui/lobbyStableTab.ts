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
  type MountBaseLineage,
  type MountGeneId,
  type MountHandlingMods,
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
} from './mountIcons';

export type StableSubTab = 'detail' | 'codex' | 'shop';

export type StableTabState = {
  hero: HeroId;
  selectedUid: string | null;
  subTab: StableSubTab;
  flashUid: string | null;
  flashMutated: boolean;
  helpOpen?: boolean;
  pendingHybrid: {
    sourceUid: string;
    targetUid: string;
    targetHero?: HeroId;
    useCatalyst: boolean;
  } | null;
};

const LINEAGE_SHORT_STYLE: Readonly<Record<MountBaseLineage, string>> = {
  ember: '急刹爆发',
  iron: '重甲稳盘',
  gale: '轻骑压弯',
  frost: '弹墙折返',
};

const GENE_SHORT_EFFECT: Readonly<Record<MountGeneId, string>> = {
  fiery: '特技提速+4%',
  steady: '急刹冷缩-0.6s',
  keen: '特技+2能量',
  valiant: '残血冷速+25%',
  lucky: '放牧金币+40%',
  bountiful: '放牧产燕麦',
  precocious: '合成20%返T1',
  pureblood: '杂交异变+18%',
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

/** 将马具物理手感数值转为短小易扫读的标签列表（完整说明放 tooltip）。 */
function compactHandlingChips(mods: MountHandlingMods): Array<{ label: string; tip: string }> {
  const chips: Array<{ label: string; tip: string }> = [];
  if (mods.haunchRateBonus > 0) {
    chips.push({
      label: `蓄弹 +${Math.round(mods.haunchRateBonus * 100)}%`,
      tip: `急刹蓄弹速度 +${Math.round(mods.haunchRateBonus * 100)}%`,
    });
  }
  if (mods.haunchLaunchBurst > 0) {
    chips.push({
      label: `爆发 +${mods.haunchLaunchBurst.toFixed(2)}`,
      tip: `急刹回正起步爆发 +${mods.haunchLaunchBurst.toFixed(2)} 格/秒`,
    });
  }
  if (mods.kbResistPct > 0) {
    chips.push({
      label: `抗退 +${Math.round(mods.kbResistPct * 100)}%`,
      tip: `抗击退 +${Math.round(mods.kbResistPct * 100)}%`,
    });
  }
  if (mods.ccResistPct > 0) {
    chips.push({
      label: `免控 +${Math.round(mods.ccResistPct * 100)}%`,
      tip: `硬控/沉默时长减免 ${Math.round(mods.ccResistPct * 100)}%`,
    });
  }
  if (mods.turnRatePct > 0) {
    chips.push({
      label: `压弯 +${Math.round(mods.turnRatePct * 100)}%`,
      tip: `压弯转向速率 +${Math.round(mods.turnRatePct * 100)}%`,
    });
  }
  if (mods.floorSpeedBonus > 0) {
    chips.push({
      label: `巡航 +${mods.floorSpeedBonus.toFixed(2)}`,
      tip: `最低巡航保底速度 +${mods.floorSpeedBonus.toFixed(2)} 格/秒`,
    });
  }
  if (mods.wallBounceSpeed > 0) {
    chips.push({
      label: `弹墙 +${mods.wallBounceSpeed.toFixed(2)}`,
      tip: `弹墙折返提速 +${mods.wallBounceSpeed.toFixed(2)} 格/秒`,
    });
  }
  if (mods.fineTuneBonus > 0) {
    chips.push({
      label: `强拧 +${mods.fineTuneBonus.toFixed(2)}s`,
      tip: `撞后方向微调强拧窗 +${mods.fineTuneBonus.toFixed(2)} 秒`,
    });
  }
  return chips;
}

/** 皇家马厩全屏羊皮纸双栏工作台：左 4×4 繁育合成棋盘，右 精简契约/详情/图鉴/马驿面板。 */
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

  // 顶栏：紧凑图标+数字资源条（零横向滚动条，详述收纳在悬浮提示）
  const topStrip = el('div', 'stableTopStrip');
  const resGroup = el('div', 'stableResGroup');

  const capPill = el('span', 'stableResPill isCap', `格 ${mounts.length}/${STABLE_GRID_SIZE}`);
  capPill.title = `4×4 繁育牧场占用 ${mounts.length}/${STABLE_GRID_SIZE} 格（已结契坐骑离格出栏不占空间）`;

  const oatPill = el('span', 'stableResPill isOat');
  oatPill.innerHTML = `${oatBundleSvg(14)}<span>${state.mountOats}</span>`;
  oatPill.title = `金穗燕麦 ${state.mountOats} · 每消耗 ${MOUNT_SUMMON_OATS_COST} 束可召驹 1 次`;

  const catPill = el('span', 'stableResPill isCat');
  catPill.innerHTML = `${catalystHerbSvg(14)}<span>${state.mountCatalysts}</span>`;
  catPill.title = `星霜灵犀草 ${state.mountCatalysts} · T3+ 跨系杂交投入异变率 +45%`;

  const embPill = el('span', 'stableResPill isEmb');
  embPill.innerHTML = `${mountEmblemSvg(14)}<span>${state.mountEmblems}</span>`;
  embPill.title = `良驹徽印 ${state.mountEmblems} · 可在「马驿」定向兑换 T2 或灵犀草`;

  const pityFull = state.mountPityCount >= MOUNT_PITY_MAX;
  const pityPill = el(
    'span',
    pityFull ? 'stableResPill isPityFull' : 'stableResPill isPity',
    pityFull ? '必异!' : `灵犀 ${state.mountPityCount}/${MOUNT_PITY_MAX}`,
  );
  pityPill.title = pityFull
    ? '杂交灵犀保底已满：下次跨系杂交 100% 必出异变神兽！'
    : `跨系杂交保底 ${state.mountPityCount}/${MOUNT_PITY_MAX} · 集满后下次杂交必出异变神兽`;

  resGroup.append(capPill, oatPill, catPill, embPill, pityPill);

  const hasHarvest = grazing.gold > 0 || grazing.oats > 0;
  const harvestBtn = el(
    'button',
    hasHarvest ? 'stableHarvestBtn isReady' : 'stableHarvestBtn',
    hasHarvest
      ? `收 +${grazing.gold}金${grazing.oats > 0 ? ` +${grazing.oats}草` : ''}`
      : `放牧 ${grazing.goldPerHour}/h`,
  );
  harvestBtn.type = 'button';
  harvestBtn.dataset.stableHarvest = '1';
  harvestBtn.disabled = !hasHarvest;
  harvestBtn.title = hasHarvest
    ? `收获牧场与离格契约坐骑放牧产出（当前效率 ${grazing.goldPerHour} 金/时，最多累计 12 小时）`
    : `牧场与契约坐骑自动放牧产出 ${grazing.goldPerHour} 金/时，积累后可点击一键收获`;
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

  // 4×4 草场围栏棋盘（空格去掉重复文字，仅留简洁轮廓，让坐骑成为绝对视觉主角）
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
        const feedTag = el('span', 'stableCellTag isFeedHero', '融↑');
        feedTag.title = `可直接融进 ${heroZh(activeHero)} 专属坐骑升阶`;
        topLeft.appendChild(feedTag);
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
        cell.appendChild(el('span', 'stableCellMergeHint isSame', '合↑'));
      } else if (mergeRelation === 'hybrid') {
        cell.appendChild(el('span', 'stableCellMergeHint isHybrid', '杂交'));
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
      cell.appendChild(el('span', 'stableEmptyGrass', '+'));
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

  // 底部简洁操作栏（移除 3 行常驻说明墙，规则按需折叠进 `?` 浮泡）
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
    summonPrimaryBtn.innerHTML = `${oatBundleSvg(15)}<span>免费召驹 ${freeLeft}/${MOUNT_DAILY_FREE_SUMMON_LIMIT}</span>`;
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
    summonPrimaryBtn.innerHTML = `${oatBundleSvg(15)}<span>燕麦召驹 (${MOUNT_SUMMON_OATS_COST})</span>`;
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

  const summonGoldBtn = el('button', 'stableSummonBtn isGold', `${MOUNT_SUMMON_GOLD_COST}金召驹`);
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

  const quickMergeBtn = el('button', 'stableUtilBtn', '快合 T1');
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

  const helpWrap = el('div', 'stableHelpWrap');
  const helpBtn = el(
    'button',
    stableState.helpOpen ? 'stableHelpBtn isOpen' : 'stableHelpBtn',
    '?',
  );
  helpBtn.type = 'button';
  helpBtn.dataset.stableHelpToggle = '1';
  helpBtn.setAttribute('aria-label', '马厩玩法说明');
  helpBtn.setAttribute('aria-expanded', stableState.helpOpen ? 'true' : 'false');
  helpBtn.title = '查看繁育合成、离格契约与御厩共鸣规则';
  helpBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    stableState.helpOpen = !stableState.helpOpen;
    onRerender();
  });
  helpWrap.appendChild(helpBtn);

  if (stableState.helpOpen) {
    const pop = el('div', 'stableHelpPopover');
    pop.dataset.stableHelpPopover = '1';
    pop.innerHTML = [
      '<strong>马厩速览</strong>',
      '<div>• <b>合成</b>：拖拽或连续点选两匹同阶坐骑合升；T3+ 跨血统可触发异变杂交</div>',
      '<div>• <b>离格契约</b>：结契后坐骑移至右侧骑士专属栏，不占 4×4 格位且照常放牧</div>',
      '<div>• <b>御厩共鸣</b>：主骑达 T2/T3/T5 为全营地提供 T1/T2/T3 保底（双主 T5 达 T4）</div>',
    ].join('');
    helpWrap.appendChild(pop);
  }

  actionBar.append(summonPrimaryBtn, summonGoldBtn, quickMergeBtn, helpWrap);
  leftCol.appendChild(actionBar);

  // ==================== 右栏：契约 / 图鉴 / 马驿（首屏零滚动即可操作） ====================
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
      stableState.helpOpen = false;
      onRerender();
    });
    return b;
  };
  subTabs.append(
    makeSubTab('detail', '契约'),
    makeSubTab('codex', `图鉴 ${state.mountCodex.length}/10`, codexClaimable),
    makeSubTab('shop', '马驿'),
  );
  rightCol.appendChild(subTabs);

  const sideBody = el('div', 'stableSideBody');

  if (stableState.pendingHybrid) {
    // ---- 秘典杂交仪式确认面板（精简视觉版） ----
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
        ph.targetHero ? `跨系杂交 · ${heroZh(ph.targetHero)}主骑` : '跨系杂交仪式',
      ),
    );

    const pairRow = el('div', 'stableRitualPair');
    const makeMini = (m: OwnedMount, role: string): HTMLElement => {
      const box = el('div', 'stableRitualParent');
      box.append(
        createMountVisualBadge({ speciesId: m.speciesId, tier: m.tier, size: 'sm' }),
        el('div', 'stableRitualParentName', `${MOUNT_TIER_META[m.tier].short} ${MOUNT_SPECIES[m.speciesId].shortName}`),
        el('div', 'stableRitualParentRole', `${role} · ${MOUNT_GENE_DEFS[m.primaryGene].short}`),
      );
      return box;
    };
    pairRow.append(
      makeMini(src, '副驹'),
      el('span', 'stableRitualPlus', '+'),
      makeMini(dst, ph.targetHero ? '主骑' : '主驹'),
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
      const headLine = el('div', 'stableRitualHeadLine');
      headLine.append(
        el('span', 'stableRitualTargetName', `T${pv.nextTier} ${hybridSpec.tierTitles[pv.nextTier - 1]}`),
        el('span', 'stableRitualRate', pv.pityGuaranteed ? '保底 100%' : `异变 ${pct}%`),
      );
      const statChips = el('div', 'stableStatChips isCompact');
      for (const ch of compactHandlingChips(previewMods).slice(0, 4)) {
        const chip = el('span', 'stableStatChip', ch.label);
        chip.title = ch.tip;
        statChips.appendChild(chip);
      }
      tInfo.append(
        headLine,
        el('div', 'stableRitualTrait', `【${hybridSpec.traitName}】${hybridSpec.traitSummary}`),
        statChips,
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
    catTxt.innerHTML = `${catalystHerbSvg(14)} 灵犀草 ×1（异变 +45% · 余 ${state.mountCatalysts}）`;
    catRow.append(chk, catTxt);
    ritual.appendChild(catRow);

    const geneRow = el('div', 'stableGeneChips');
    geneRow.appendChild(el('span', 'stableRitualGeneLabel', '遗传'));
    const g1 = MOUNT_GENE_DEFS[pv.keptPrimaryGene];
    const g1Chip = el('span', 'stableGeneChip');
    const g1Dot = el('span', 'stableGeneChipDot', g1.short);
    g1Dot.style.backgroundColor = g1.accent;
    g1Chip.append(g1Dot, el('span', '', GENE_SHORT_EFFECT[g1.id]));
    g1Chip.title = `保留主基因【${g1.name}】：${g1.desc}`;
    geneRow.appendChild(g1Chip);
    if (pv.inheritedSecondaryGene) {
      const g2 = MOUNT_GENE_DEFS[pv.inheritedSecondaryGene];
      const g2Chip = el('span', 'stableGeneChip');
      const g2Dot = el('span', 'stableGeneChipDot', g2.short);
      g2Dot.style.backgroundColor = g2.accent;
      g2Chip.append(g2Dot, el('span', '', GENE_SHORT_EFFECT[g2.id]));
      g2Chip.title = `继承副基因【${g2.name}】：${g2.desc}`;
      geneRow.appendChild(g2Chip);
    }
    ritual.appendChild(geneRow);

    const ritualBtns = el('div', 'stableRitualBtns');
    const confirmBtn = el('button', 'stablePrimaryBtn isHybridConfirm', '开始杂交');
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
    const cancelBtn = el('button', 'stableGhostBtn', '取消');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => {
      stableState.pendingHybrid = null;
      onRerender();
    });
    ritualBtns.append(confirmBtn, cancelBtn);
    ritual.appendChild(ritualBtns);
    sideBody.appendChild(ritual);
  } else if (stableState.subTab === 'detail') {
    // ---- 1) 骑士快切条 + 右置紧凑共鸣徽标（合二为一，省去整条共鸣横幅） ----
    const heroStrip = el('div', 'stableHeroStrip');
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

    const resChip = el(
      'button',
      resonanceTier > 0 ? 'stableResonancePill isActive' : 'stableResonancePill',
      resonanceTier > 0 ? `✦共鸣T${resonanceTier}` : '✦共鸣',
    );
    resChip.type = 'button';
    resChip.dataset.resonanceTier = String(resonanceTier);
    const resTip =
      resonanceTier > 0
        ? `御厩共鸣 T${resonanceTier}：未结契骑士自动保底 T${resonanceTier} 本命坐骑与手感（双主 T5 达 T4 封顶）`
        : '御厩共鸣未激活：任意骑士主骑升至 T2/T3/T5 即开启全营地 T1/T2/T3 保底';
    resChip.title = resTip;
    resChip.addEventListener('click', () => showToast(resTip));

    heroStrip.append(heroBtns, resChip);
    sideBody.appendChild(heroStrip);

    // ---- 2) 当前骑士专属契约紧致横条（单行 2 级信息，给下方选马操作卡腾出全部视野） ----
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

      const pactRow = el('div', 'stablePactRow');
      const pactVisual = createMountVisualBadge({
        speciesId: boundHeroMount.speciesId,
        tier: effTier,
        size: 'xs',
        heroOverride: boundHeroMount.useSpeciesSprite ? undefined : activeHero,
      });

      const pactInfo = el('div', 'stablePactInfo');
      const pactTitleRow = el('div', 'stablePactTitleRow');
      pactTitleRow.append(
        el('span', `stableTierChip isMini isTier-${boundHeroMount.tier}`, bTierMeta.short),
        el('strong', 'stablePactName', mountDisplayTitle(boundHeroMount)),
      );
      if (effHeroMount.isResonant && effTier > boundHeroMount.tier) {
        pactTitleRow.appendChild(el('span', 'stablePactResBoost', `→T${effTier}`));
      }
      const pg1 = MOUNT_GENE_DEFS[boundHeroMount.primaryGene];
      const pg1Tag = el('span', 'stableCellGene', pg1.short);
      pg1Tag.style.backgroundColor = pg1.accent;
      pg1Tag.title = `主基因【${pg1.name}】：${pg1.desc}`;
      pactTitleRow.appendChild(pg1Tag);
      if (boundHeroMount.secondaryGene) {
        const pg2 = MOUNT_GENE_DEFS[boundHeroMount.secondaryGene];
        const pg2Tag = el('span', 'stableCellGene', pg2.short);
        pg2Tag.style.backgroundColor = pg2.accent;
        pg2Tag.title = `副基因【${pg2.name}】：${pg2.desc}`;
        pactTitleRow.appendChild(pg2Tag);
      }
      pactTitleRow.appendChild(
        el('span', 'stablePactGrazeTag', `+${mountGrazingGoldPerHour(boundHeroMount)}/h`),
      );

      const pactSub = el('div', 'stablePactSubRow');
      const traitTag = el('span', 'stablePactTraitMini', `【${bSpec.traitName}】`);
      traitTag.title = `${bSpec.traitName}（冷却 ${bMods.traitCdSec.toFixed(1)}s）：${bSpec.traitSummary}`;
      pactSub.appendChild(traitTag);
      for (const ch of compactHandlingChips(bMods).slice(0, 2)) {
        const c = el('span', 'stablePactStatMini', ch.label);
        c.title = ch.tip;
        pactSub.appendChild(c);
      }
      pactInfo.title = `${heroZh(activeHero)} 专属契约 · ${mountDisplayTitle(boundHeroMount)}\n特技：${bSpec.traitName} — ${bSpec.traitSummary}\n手感：${describeMountHandling(bMods).join('；')}`;
      pactInfo.append(pactTitleRow, pactSub);

      const pactBtns = el('div', 'stablePactActions');
      const canMorph = bMods.speciesSpriteHeroId !== activeHero;
      if (canMorph) {
        const morphBtn = el(
          'button',
          boundHeroMount.useSpeciesSprite ? 'stablePactMiniBtn isMorphOn' : 'stablePactMiniBtn',
          boundHeroMount.useSpeciesSprite ? '异兽⇄' : '本命⇄',
        );
        morphBtn.type = 'button';
        morphBtn.dataset.toggleMountMorph = '1';
        morphBtn.title = boundHeroMount.useSpeciesSprite
          ? '当前局内显示幻化异兽外观，点击切回骑士本命战兽'
          : '当前局内显示骑士本命战兽，点击幻化为物种外观';
        morphBtn.addEventListener('click', () => {
          const res = meta.toggleHeroMountAppearance(activeHero);
          showToast(res.message);
          if (res.ok) {
            onChanged();
            onRerender();
          }
        });
        pactBtns.appendChild(morphBtn);
      }

      const unbindBtn = el('button', 'stablePactMiniBtn isUnbind', '回栏');
      unbindBtn.type = 'button';
      unbindBtn.dataset.unbindHeroMount = '1';
      unbindBtn.title = '解除契约并将坐骑放回 4×4 牧场空位';
      unbindBtn.addEventListener('click', () => {
        const res = meta.equipHeroMount(activeHero, null);
        showToast(res.message);
        if (res.ok) {
          onChanged();
          onRerender();
        }
      });
      pactBtns.appendChild(unbindBtn);

      pactRow.append(pactVisual, pactInfo, pactBtns);
      pactBox.appendChild(pactRow);
    } else if (effHeroMount.isResonant && effHeroMount.mount && effHeroMount.effectiveTier > 0) {
      const rMount = effHeroMount.mount;
      const rTier = effHeroMount.effectiveTier as MountTier;
      const rSpec = MOUNT_SPECIES[rMount.speciesId];
      const rMods = meta.getHeroMountMods(activeHero)!;
      const pactRow = el('div', 'stablePactRow');
      const info = el('div', 'stablePactInfo');
      const titleRow = el('div', 'stablePactTitleRow');
      titleRow.append(
        el('span', 'stableTierChip isMini isResonant', `共T${rTier}`),
        el('strong', 'stablePactName', `${heroZh(activeHero)} · ${rSpec.name}`),
      );
      const subRow = el('div', 'stablePactSubRow');
      subRow.appendChild(el('span', 'stablePactTraitMini', `【${rSpec.traitName}】`));
      for (const ch of compactHandlingChips(rMods).slice(0, 2)) {
        const c = el('span', 'stablePactStatMini', ch.label);
        c.title = ch.tip;
        subRow.appendChild(c);
      }
      info.append(titleRow, subRow);
      pactRow.append(
        createMountVisualBadge({
          speciesId: rMount.speciesId,
          tier: rTier,
          size: 'xs',
          heroOverride: activeHero,
        }),
        info,
      );
      pactBox.appendChild(pactRow);
    } else {
      const emptyRow = el('div', 'stablePactEmptyRow');
      emptyRow.append(
        el('strong', 'stablePactName', `${heroZh(activeHero)} · 本命战兽`),
        el('span', 'stablePactHint', '选中左侧坐骑点下方「结契」'),
      );
      pactBox.appendChild(emptyRow);
    }
    sideBody.appendChild(pactBox);

    // ---- 3) 选中牧场坐骑卡（标签化数值 + 零滚动直达操作钮） ----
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
        size: 'md',
      });
      preview.title = `进化形态：${tMeta.armorDesc}`;

      const titleCol = el('div', 'stableDetailTitleCol');
      const titleTop = el('div', 'stableDetailTitleTop');
      titleTop.append(
        el('h3', 'stableDetailName', mountDisplayTitle(selectedMount)),
        el('span', `stableTierChip isTier-${selectedMount.tier}`, `${tMeta.short} ${tMeta.label}`),
      );

      const metaRow = el('div', 'stableDetailBadges');
      const linChip = el('span', 'stableLineageChip');
      linChip.innerHTML = `${lineageCrestSvg(spec.lineage, 12)}<span>${spec.isHybrid ? '异变神兽' : spec.name}</span>`;
      const grazeChip = el('span', 'stableGrazeChip', `放牧 +${mountGrazingGoldPerHour(selectedMount)}/h`);
      metaRow.append(linChip, grazeChip);

      titleCol.append(titleTop, metaRow);
      head.append(preview, titleCol);
      card.appendChild(head);

      // 血脉特技（紧凑单块）
      const traitBox = el('div', 'stableTraitBox');
      const traitHead = el('div', 'stableTraitHead');
      traitHead.append(
        el('span', 'stableTraitName', `【${spec.traitName}】`),
        el('span', 'stableTraitCd', `${mods.traitCdSec.toFixed(1)}s`),
      );
      traitBox.append(traitHead, el('p', 'stableTraitDesc', spec.traitSummary));
      card.appendChild(traitBox);

      // 马具手感 + 基因词条统一胶囊区（单区扫读，减少盒子堆叠）
      const attrChips = el('div', 'stableAttrChips');
      const handlingTitle =
        spec.isHybrid && spec.parents
          ? `双亲融合手感（${MOUNT_SPECIES[spec.parents[0]].shortName}+${MOUNT_SPECIES[spec.parents[1]].shortName}）`
          : MOUNT_LINEAGE_HANDLING_LABEL[spec.lineage].title;
      attrChips.title = `${handlingTitle}\n${describeMountHandling(mods).join('\n')}`;
      for (const ch of compactHandlingChips(mods)) {
        const pill = el('span', 'stableStatChip', ch.label);
        pill.title = ch.tip;
        attrChips.appendChild(pill);
      }
      const makeGeneChip = (gid: MountGeneId, role: string): HTMLElement => {
        const g = MOUNT_GENE_DEFS[gid];
        const chip = el('span', 'stableGeneChip');
        const dot = el('span', 'stableGeneChipDot', g.short);
        dot.style.backgroundColor = g.accent;
        chip.append(dot, el('span', '', GENE_SHORT_EFFECT[gid]));
        chip.title = `${role}【${g.name}】：${g.desc}`;
        return chip;
      };
      attrChips.appendChild(makeGeneChip(selectedMount.primaryGene, '主基因'));
      if (selectedMount.secondaryGene) {
        attrChips.appendChild(makeGeneChip(selectedMount.secondaryGene, '副基因'));
      } else {
        const slotHint = el(
          'span',
          'stableGeneLockChip',
          selectedMount.tier >= 4 ? '合升获副基因' : 'T4副基因',
        );
        slotHint.title = '升至 T4 名驹后与不同基因坐骑合成可同时继承双基因';
        attrChips.appendChild(slotHint);
      }
      card.appendChild(attrChips);

      // 操作按钮区（主操作 + 锁定/退役同排紧凑布局，首屏零滚屏直达）
      const btnRow = el('div', 'stableDetailActions');

      if (heroMergePv?.canMerge && boundHeroMount) {
        const feedBtn = el(
          'button',
          heroMergePv.mode === 'hybrid'
            ? 'stablePrimaryBtn isHybridConfirm'
            : 'stablePrimaryBtn isFeedMerge',
          heroMergePv.mode === 'hybrid'
            ? `✦ 杂交主骑 →T${heroMergePv.nextTier}`
            : `⬆ 融升主骑 →T${heroMergePv.nextTier}`,
        );
        feedBtn.type = 'button';
        feedBtn.dataset.stableFeedHeroBtn = '1';
        feedBtn.title = `直接将此坐骑融入 ${heroZh(activeHero)} 当前专属坐骑并升至 T${heroMergePv.nextTier}`;
        feedBtn.addEventListener('click', () => {
          attemptMergeIntoHero(activeHero, selectedMount.uid);
        });
        btnRow.appendChild(feedBtn);
      }

      const mainRow = el('div', 'stableDetailMainActions');
      const equipBtn = el(
        'button',
        heroMergePv?.canMerge ? 'stableGhostBtn isFlexMain' : 'stablePrimaryBtn isFlexMain',
        boundHeroMount ? `换契给 ${heroZh(activeHero)}` : `结契给 ${heroZh(activeHero)}`,
      );
      equipBtn.type = 'button';
      equipBtn.dataset.stableEquipBtn = '1';
      equipBtn.title = boundHeroMount
        ? `将此坐骑设为 ${heroZh(activeHero)} 专属坐骑，旧坐骑自动回到 4×4 牧场`
        : `与 ${heroZh(activeHero)} 缔结契约并离格出栏，腾出牧场格位`;
      equipBtn.addEventListener('click', () => {
        const res = meta.equipHeroMount(activeHero, selectedMount.uid);
        showToast(res.message);
        if (res.ok) {
          stableState.selectedUid = null;
          onChanged();
          onRerender();
        }
      });

      const lockBtn = el(
        'button',
        selectedMount.locked ? 'stableUtilBtn isLocked' : 'stableUtilBtn',
        selectedMount.locked ? '已锁' : '锁定',
      );
      lockBtn.type = 'button';
      lockBtn.title = selectedMount.locked ? '点击解除锁定' : '锁定后防止误合成或退役';
      lockBtn.addEventListener('click', () => {
        const res = meta.toggleMountLock(selectedMount.uid);
        showToast(res.message);
        if (res.ok) onRerender();
      });

      const hybridMul = spec.isHybrid ? 1.5 : 1;
      const rGold = Math.round(tMeta.retireGold * hybridMul);
      const rEmb = Math.round(tMeta.retireEmblems * hybridMul);
      const retireBtn = el('button', 'stableDangerBtn', `退役 +${rGold}金/${rEmb}印`);
      retireBtn.type = 'button';
      retireBtn.disabled = Boolean(selectedMount.locked);
      retireBtn.title = `退役并返还 ${rGold} 金币与 ${rEmb} 良驹徽印`;
      retireBtn.addEventListener('click', () => {
        const res = meta.retireStableMount(selectedMount.uid);
        showToast(res.message);
        if (res.ok) {
          stableState.selectedUid = null;
          onChanged();
          onRerender();
        }
      });

      mainRow.append(equipBtn, lockBtn, retireBtn);
      btnRow.appendChild(mainRow);
      card.appendChild(btnRow);
      sideBody.appendChild(card);
    } else {
      sideBody.appendChild(
        el('div', 'stableEmptySide', '牧场空位充足，点击左下「召驹」开始繁育！'),
      );
    }
  } else if (stableState.subTab === 'codex') {
    // ---- 图鉴（2 行精简卡，零冗余长句） ----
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
        const fTag = el(
          'span',
          'stableCodexFormula',
          `${MOUNT_SPECIES[spec.parents[0]].shortName}+${MOUNT_SPECIES[spec.parents[1]].shortName}`,
        );
        fTag.title = `手感双修：${MOUNT_LINEAGE_HANDLING_LABEL[spec.parents[0]].focus} + ${MOUNT_LINEAGE_HANDLING_LABEL[spec.parents[1]].focus}`;
        titleLine.appendChild(fTag);
      } else {
        const bTag = el('span', 'stableCodexFormula isBase', LINEAGE_SHORT_STYLE[spec.lineage]);
        bTag.title = `${MOUNT_LINEAGE_HANDLING_LABEL[spec.lineage].title}：${MOUNT_LINEAGE_HANDLING_LABEL[spec.lineage].focus}`;
        titleLine.appendChild(bTag);
      }
      info.append(
        titleLine,
        el('div', 'stableCodexTrait', `【${spec.traitName}】${spec.traitSummary}`),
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
        right.appendChild(el('span', 'stableCodexDone', '已领'));
      } else {
        right.appendChild(el('span', 'stableCodexLocked', spec.isHybrid ? 'T3+杂交' : '待解锁'));
      }
      row.append(visual, info, right);
      return row;
    };

    codexWrap.appendChild(el('div', 'stableCodexSecTitle', '基础血统 · T1→T6'));
    for (const id of MOUNT_BASE_LINEAGES) {
      codexWrap.appendChild(renderSpeciesCard(id));
    }
    codexWrap.appendChild(el('div', 'stableCodexSecTitle', '异变神兽 · T3+ 跨系杂交'));
    for (const id of MOUNT_HYBRID_SPECIES) {
      codexWrap.appendChild(renderSpeciesCard(id));
    }
    sideBody.appendChild(codexWrap);
  } else {
    // ---- 马驿兑换（精简平衡栏 + 不换行按钮） ----
    const shopWrap = el('div', 'stableShopWrap');
    const bal = el('div', 'stableShopBalance');
    bal.innerHTML = `${mountEmblemSvg(16)}<span>良驹徽印 <b>${state.mountEmblems}</b></span><span class="stableShopBalNote">退役坐骑获取</span>`;
    shopWrap.appendChild(bal);

    for (const lin of MOUNT_BASE_LINEAGES) {
      const spec = MOUNT_SPECIES[lin];
      const item = el('div', 'stableShopItem');
      const v = createMountVisualBadge({ speciesId: lin, tier: 2, size: 'sm' });
      const info = el('div', 'stableShopInfo');
      const nameRow = el('div', 'stableCodexTitle');
      nameRow.append(
        el('span', 'stableShopName', `T2 ${spec.tierTitles[1]}`),
        el('span', 'stableCodexFormula isBase', LINEAGE_SHORT_STYLE[lin]),
      );
      info.append(
        nameRow,
        el('div', 'stableShopDesc', MOUNT_LINEAGE_HANDLING_LABEL[lin].focus),
      );
      const buyBtn = el('button', 'stablePrimaryBtn isCompact isNoWrap', `${MOUNT_EMBLEM_T2_COST} 徽印`);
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
    catIcon.innerHTML = catalystHerbSvg(26);
    const catInfo = el('div', 'stableShopInfo');
    catInfo.append(
      el('div', 'stableShopName', '星霜灵犀草 ×1'),
      el('div', 'stableShopDesc', 'T3+ 跨系杂交异变率 +45%'),
    );
    const catBtn = el('button', 'stablePrimaryBtn isCompact isNoWrap', `${MOUNT_EMBLEM_CATALYST_COST} 徽印`);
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
