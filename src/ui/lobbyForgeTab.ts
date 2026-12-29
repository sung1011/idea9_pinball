import { heroAvatarUrl } from '../heroes/heroAvatars';
import { heroZh, type HeroId } from '../heroes/heroIds';
import {
  GEAR_RARITY_META,
  GEAR_SLOT_META,
  GEAR_SUB_STAT_DEFS,
  GEAR_TEMPLATES,
  LANCE_ENGRAVE_GOLD_COST,
  LANCE_ENGRAVE_WAX_COST,
  LANCE_ENGRAVING_IDS,
  LANCE_ENGRAVINGS,
  LANCE_HONE_GOLD_COST,
  LANCE_HONE_WAX_COST,
  LANCE_HONE_XP_GAIN,
  gearScoreOf,
  lanceMasterySnapshotOf,
  type GearSlot,
  type GearTemplateId,
} from '../core/knightGear';
import type { MetaStore } from '../core/metaSave';
import {
  MOUNT_SPECIES,
  MOUNT_TIER_META,
  mountDisplayTitle,
  type MountTier,
} from '../core/mountStable';
import { astrolabeStarSvg, crestCoreSvg, forgeAnvilSvg, gearItemSvg, gearSlotSvg, waxSealSvg } from './gearIcons';
import { createMountVisualBadge } from './mountIcons';
export {
  renderChestDropModal,
  renderPlayGearRack,
  type ChestDropModalData,
} from './lobbyPlayCards';

export type ForgeTabState = {
  filterSlot: GearSlot | 'all';
  filterTemplate?: GearTemplateId | 'all';
  selectedUid: string | null;
  hero: HeroId;
  flashCraftUid: string | null;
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
 * 皇家铁匠铺（枪锋专属工坊）：
 * - 枪锋 → 「百炼枪坊」：品质淬火升品 + 锁条洗副词条 + 实战百炼熟练度 + 4 选 1 战术铭刻（重铸火漆 100% 专属）
 * - 坐骑·马具 → 一键直达「皇家马厩」4×4 棋盘合成
 * - 圣徽·星盘 → 一键直达「圣印星盘」六芒嵌纹法阵
 */
export function renderForgeTab(opts: {
  body: HTMLElement;
  meta: MetaStore;
  forgeState: ForgeTabState;
  showToast: (msg: string) => void;
  onChanged: () => void;
  onRerender: () => void;
  onSwitchHero?: (hero: HeroId) => void;
  onOpenStable?: () => void;
  onOpenAstrolabe?: () => void;
}): void {
  const { body, meta, forgeState, showToast, onChanged, onRerender } = opts;
  const state = meta.getState();
  const unlockedHeroes = meta.unlockedHeroes();
  if (!unlockedHeroes.includes(forgeState.hero)) {
    forgeState.hero = unlockedHeroes[0] ?? 'hook';
  }
  const activeHero = forgeState.hero;
  const equippedMap = meta.getHeroGear(activeHero);
  const effMount = meta.getHeroEffectiveMount(activeHero);
  const astroEval = meta.getHeroAstrolabeEval(activeHero);

  const inventory = [...state.gearInventory];
  const tplFilter = forgeState.filterTemplate ?? 'all';
  const filtered =
    tplFilter === 'all'
      ? inventory
      : inventory.filter((item) => item.templateId === tplFilter);

  filtered.sort((a, b) => {
    const aEq = equippedMap.lance?.uid === a.uid ? 1 : 0;
    const bEq = equippedMap.lance?.uid === b.uid ? 1 : 0;
    if (aEq !== bEq) return bEq - aEq;
    const rDiff = GEAR_RARITY_META[b.rarity].rank - GEAR_RARITY_META[a.rarity].rank;
    if (rDiff !== 0) return rDiff;
    const sDiff = gearScoreOf(b) - gearScoreOf(a);
    if (sDiff !== 0) return sDiff;
    return b.obtainedAt - a.obtainedAt;
  });

  if (
    !forgeState.selectedUid ||
    !inventory.some((item) => item.uid === forgeState.selectedUid)
  ) {
    const preferred = equippedMap.lance ?? filtered[0] ?? inventory[0] ?? null;
    forgeState.selectedUid = preferred?.uid ?? null;
  }
  const selectedItem = inventory.find((g) => g.uid === forgeState.selectedUid) ?? null;

  const panel = el('div', 'forgeWorkspace');
  panel.dataset.forgeTab = '1';

  // ========== 左列：当前骑士三柱配装总览（枪锋 / 坐骑→马厩 / 圣徽→星盘） + 枪锋军械库 ==========
  const leftCol = el('section', 'forgeLeftCol');

  const loadoutCard = el('div', 'forgeLoadoutCard');
  const heroHead = el('div', 'forgeHeroHead');

  const heroIdx = Math.max(0, unlockedHeroes.indexOf(activeHero));
  const canCycle = unlockedHeroes.length > 1;
  const prevBtn = el('button', canCycle ? 'forgeHeroArrow' : 'forgeHeroArrow isDisabled', '‹');
  prevBtn.type = 'button';
  prevBtn.disabled = !canCycle;
  prevBtn.setAttribute('aria-label', '上一位骑士');
  prevBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (!canCycle) return;
    const nextHero = unlockedHeroes[(heroIdx - 1 + unlockedHeroes.length) % unlockedHeroes.length]!;
    forgeState.hero = nextHero;
    forgeState.flashCraftUid = null;
    opts.onSwitchHero?.(nextHero);
    onRerender();
  });

  const heroMid = el('div', 'forgeHeroMid');
  const av = document.createElement('img');
  av.className = 'forgeHeroAvatar';
  av.src = heroAvatarUrl(activeHero);
  av.alt = heroZh(activeHero);
  av.draggable = false;
  const heroText = el('div', 'forgeHeroTitleCol');
  const lanceSnapTop = equippedMap.lance ? lanceMasterySnapshotOf(equippedMap.lance) : null;
  const subSummary = [
    lanceSnapTop ? `枪锋Lv.${lanceSnapTop.level}` : '枪锋空',
    effMount.mount ? '坐骑契约' : '坐骑未结契',
    astroEval.core ? `星盘·${astroEval.core.name.slice(0, 2)}` : '星盘未启',
  ].join(' · ');
  heroText.append(
    el('strong', 'forgeHeroName', `${heroZh(activeHero)} · 皇家铁匠铺`),
    el('span', 'forgeHeroSub', subSummary),
  );
  heroMid.append(av, heroText);

  const nextBtn = el('button', canCycle ? 'forgeHeroArrow' : 'forgeHeroArrow isDisabled', '›');
  nextBtn.type = 'button';
  nextBtn.disabled = !canCycle;
  nextBtn.setAttribute('aria-label', '下一位骑士');
  nextBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (!canCycle) return;
    const nextHero = unlockedHeroes[(heroIdx + 1) % unlockedHeroes.length]!;
    forgeState.hero = nextHero;
    forgeState.flashCraftUid = null;
    opts.onSwitchHero?.(nextHero);
    onRerender();
  });

  heroHead.append(prevBtn, heroMid, nextBtn);

  // 槽位 1：枪锋（铁匠铺主场）
  const eqLance = equippedMap.lance;
  const lanceSlotCard = el(
    'div',
    [
      'forgeEquippedSlot',
      eqLance ? `isFilled isRarity-${eqLance.rarity}` : 'isEmpty',
      eqLance && eqLance.uid === selectedItem?.uid ? 'isSelected' : '',
    ]
      .filter(Boolean)
      .join(' '),
  );
  lanceSlotCard.dataset.forgeSlotCard = 'lance';
  const lanceSlotBtn = el('button', 'forgeEquippedSlotBtn');
  lanceSlotBtn.type = 'button';
  if (eqLance) {
    const tpl = GEAR_TEMPLATES[eqLance.templateId];
    const iconWrap = el('span', 'forgeSlotIconWrap');
    iconWrap.innerHTML = gearItemSvg(eqLance.templateId, eqLance.rarity, 28);
    const snap = lanceMasterySnapshotOf(eqLance);
    const eng = eqLance.engravingId ? `·${LANCE_ENGRAVINGS[eqLance.engravingId].short}` : '';
    const textWrap = el('span', 'forgeSlotTextCol');
    textWrap.append(
      el('strong', 'forgeSlotItemName', tpl.name),
      el('span', `forgeSlotItemMeta isRarity-${eqLance.rarity}`, `Lv.${snap.level}${eng}`),
    );
    lanceSlotBtn.append(iconWrap, textWrap);
    lanceSlotBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      forgeState.selectedUid = eqLance.uid;
      forgeState.flashCraftUid = null;
      onRerender();
    });

    const uneqBtn = el('button', 'forgeSlotUnequipBtn', '×');
    uneqBtn.type = 'button';
    uneqBtn.title = '卸下枪锋';
    uneqBtn.setAttribute('aria-label', '卸下枪锋');
    uneqBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const res = meta.unequipGear(activeHero, 'lance');
      showToast(res.message);
      if (res.ok) {
        onChanged();
        onRerender();
      }
    });
    lanceSlotCard.append(lanceSlotBtn, uneqBtn);
  } else {
    const iconWrap = el('span', 'forgeSlotIconWrap isEmpty');
    iconWrap.innerHTML = gearSlotSvg('lance', 22);
    const textWrap = el('span', 'forgeSlotTextCol');
    textWrap.append(
      el('strong', 'forgeSlotItemName isEmpty', '枪锋空槽'),
      el('span', 'forgeSlotItemMeta isEmpty', '从下方装配'),
    );
    lanceSlotBtn.append(iconWrap, textWrap);
    lanceSlotBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      forgeState.filterTemplate = 'all';
      onRerender();
    });
    lanceSlotCard.appendChild(lanceSlotBtn);
  }

  // 槽位 2：坐骑·马具（跳转皇家马厩）
  const mountLinkCard = el(
    'div',
    effMount.mount ? 'forgeEquippedSlot isMountLink isFilled' : 'forgeEquippedSlot isMountLink isEmpty',
  );
  mountLinkCard.dataset.forgeSlotCard = 'mount';
  const mountLinkBtn = el('button', 'forgeEquippedSlotBtn');
  mountLinkBtn.type = 'button';
  if (effMount.mount && effMount.effectiveTier > 0) {
    const m = effMount.mount;
    const tShort = MOUNT_TIER_META[effMount.effectiveTier as MountTier].short;
    const iconWrap = el('span', 'forgeSlotIconWrap isMountVisual');
    iconWrap.appendChild(
      createMountVisualBadge({
        speciesId: m.speciesId,
        tier: effMount.effectiveTier as MountTier,
        size: 'xs',
        heroOverride: m.useSpeciesSprite ? undefined : activeHero,
      }),
    );
    const textWrap = el('span', 'forgeSlotTextCol');
    textWrap.append(
      el(
        'strong',
        'forgeSlotItemName',
        effMount.isBound ? mountDisplayTitle(m) : `共鸣·${MOUNT_SPECIES[m.speciesId].shortName}`,
      ),
      el(
        'span',
        'forgeSlotItemMeta isMountLinkMeta',
        `${effMount.isBound ? `${tShort} 专属契约` : `${tShort} 御厩共鸣`} · 去马厩 ↗`,
      ),
    );
    mountLinkBtn.append(iconWrap, textWrap);
  } else {
    const iconWrap = el('span', 'forgeSlotIconWrap isEmpty');
    iconWrap.innerHTML = gearSlotSvg('saddle', 22);
    const textWrap = el('span', 'forgeSlotTextCol');
    textWrap.append(
      el('strong', 'forgeSlotItemName isEmpty', '坐骑·马具'),
      el('span', 'forgeSlotItemMeta isMountLinkMeta', '前往皇家马厩培养 ↗'),
    );
    mountLinkBtn.append(iconWrap, textWrap);
  }
  mountLinkBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    opts.onOpenStable?.();
  });
  mountLinkCard.appendChild(mountLinkBtn);

  // 槽位 3：圣徽·星盘（跳转圣印星盘）
  const astroLinkCard = el(
    'div',
    astroEval.core ? 'forgeEquippedSlot isMountLink isFilled' : 'forgeEquippedSlot isMountLink isEmpty',
  );
  astroLinkCard.dataset.forgeSlotCard = 'crest';
  const astroLinkBtn = el('button', 'forgeEquippedSlotBtn');
  astroLinkBtn.type = 'button';
  if (astroEval.core) {
    const iconWrap = el('span', 'forgeSlotIconWrap');
    iconWrap.innerHTML = crestCoreSvg(astroEval.core.id, 26);
    const textWrap = el('span', 'forgeSlotTextCol');
    const astroMeta = astroEval.triadArcs.length > 0
      ? `圣阵×${astroEval.coreMul.toFixed(2)} · 去星盘 ↗`
      : astroEval.pointerMatched
        ? `指针×1.5 · 去星盘 ↗`
        : `共鸣 ${astroEval.score} · 去星盘 ↗`;
    textWrap.append(
      el('strong', 'forgeSlotItemName', astroEval.core.name),
      el('span', 'forgeSlotItemMeta isMountLinkMeta', astroMeta),
    );
    astroLinkBtn.append(iconWrap, textWrap);
  } else {
    const iconWrap = el('span', 'forgeSlotIconWrap isEmpty');
    iconWrap.innerHTML = astrolabeStarSvg(22);
    const textWrap = el('span', 'forgeSlotTextCol');
    textWrap.append(
      el('strong', 'forgeSlotItemName isEmpty', '圣徽·星盘'),
      el('span', 'forgeSlotItemMeta isMountLinkMeta', '去圣印星盘嵌纹 ↗'),
    );
    astroLinkBtn.append(iconWrap, textWrap);
  }
  astroLinkBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    opts.onOpenAstrolabe?.();
  });
  astroLinkCard.appendChild(astroLinkBtn);

  const slotsRow = el('div', 'forgeEquippedSlotsRow');
  slotsRow.append(lanceSlotCard, mountLinkCard, astroLinkCard);
  loadoutCard.append(heroHead, slotsRow);

  // 枪型筛选 + 一键熔炼冗余
  const filterBar = el('div', 'forgeFilterBar');
  const pillsWrap = el('div', 'forgeFilterPills');
  const filters: Array<{ id: GearTemplateId | 'all'; label: string }> = [
    { id: 'all', label: `全部 (${inventory.length})` },
    { id: 'lance_siege', label: `重矛 (${inventory.filter((g) => g.templateId === 'lance_siege').length})` },
    { id: 'lance_rapier', label: `刺剑 (${inventory.filter((g) => g.templateId === 'lance_rapier').length})` },
    { id: 'lance_rebound', label: `银枪 (${inventory.filter((g) => g.templateId === 'lance_rebound').length})` },
    { id: 'lance_breaker', label: `锥枪 (${inventory.filter((g) => g.templateId === 'lance_breaker').length})` },
  ];
  for (const f of filters) {
    const pBtn = el(
      'button',
      tplFilter === f.id ? 'forgeFilterPill isOn' : 'forgeFilterPill',
      f.label,
    );
    pBtn.type = 'button';
    pBtn.dataset.forgeFilter = f.id;
    pBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      forgeState.filterTemplate = f.id;
      forgeState.flashCraftUid = null;
      onRerender();
    });
    pillsWrap.appendChild(pBtn);
  }

  const meltAllBtn = el('button', 'forgeMeltAllBtn', '⚒ 熔炼冗余');
  meltAllBtn.type = 'button';
  meltAllBtn.dataset.forgeAction = 'salvage-redundant';
  meltAllBtn.title = '一键熔炼低品重复枪锋（自动保护已装备件、已磨砺/铭刻件、传奇件与各款最佳件）';
  meltAllBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    const res = meta.salvageRedundantGear();
    showToast(res.message);
    if (res.ok) {
      forgeState.flashCraftUid = null;
      onChanged();
      onRerender();
    }
  });
  filterBar.append(pillsWrap, meltAllBtn);

  // 枪锋仓库网格
  const invGrid = el('div', 'forgeInvGrid');
  if (filtered.length === 0) {
    const empty = el('div', 'forgeEmptyBag');
    empty.append(
      el('strong', 'forgeEmptyTitle', inventory.length === 0 ? '枪坊尚空' : '该款枪锋暂无库存'),
      el(
        'p',
        'forgeEmptyDesc',
        '完成任意 PvP 对战、通关英雄战役，或开启段位宝箱 / 皇冠宝箱即可翻牌掉落骑士枪锋！',
      ),
    );
    invGrid.appendChild(empty);
  } else {
    for (const item of filtered) {
      const tpl = GEAR_TEMPLATES[item.templateId];
      const rm = GEAR_RARITY_META[item.rarity];
      const sm = GEAR_SLOT_META[item.slot];
      const wornPrimary = equippedMap.lance?.uid === item.uid;
      const owners = meta.isGearEquippedByAny(item.uid);
      const isSel = selectedItem?.uid === item.uid;

      const cardBtn = el(
        'button',
        [
          'forgeInvCard',
          `isRarity-${item.rarity}`,
          isSel ? 'isSelected' : '',
          wornPrimary ? 'isWornHere' : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      cardBtn.type = 'button';
      cardBtn.dataset.forgeItemUid = item.uid;
      cardBtn.dataset.forgeRarity = item.rarity;

      const topBar = el('div', 'forgeInvCardTop');
      topBar.append(
        el('span', `gearRarityBadge isMini isRarity-${item.rarity}`, rm.label),
        el('span', 'forgeInvSlotTag', sm.short),
      );

      const iconWrap = el('span', 'forgeInvCardIcon');
      iconWrap.innerHTML = gearItemSvg(item.templateId, item.rarity, 32);

      const nameEl = el('strong', 'forgeInvCardName', tpl.name);
      const snap = lanceMasterySnapshotOf(item);
      const subLabel = item.engravingId
        ? `Lv.${snap.level} ${LANCE_ENGRAVINGS[item.engravingId].short}`
        : `熟练 Lv.${snap.level}`;
      const subTag = el('span', 'forgeInvCardSub', subLabel);

      cardBtn.append(topBar, iconWrap, nameEl, subTag);
      if (wornPrimary) {
        cardBtn.appendChild(el('span', 'forgeInvBadge isHere', '出战'));
      } else if (owners.length > 0) {
        cardBtn.appendChild(el('span', 'forgeInvBadge isOther', heroZh(owners[0]!)));
      }
      if (item.isNew) {
        cardBtn.appendChild(el('span', 'lobbyNewBadge isForgeItemNew', 'New'));
      }

      cardBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        forgeState.selectedUid = item.uid;
        forgeState.flashCraftUid = null;
        onRerender();
      });
      invGrid.appendChild(cardBtn);
    }
  }

  leftCol.append(loadoutCard, filterBar, invGrid);

  // ========== 右列：百炼枪坊工作台（枪锋专属锻造 / 熟练铭刻 / 锁条重铸 / 淬火升品） ==========
  const rightCol = el('section', selectedItem ? 'forgeRightCol isPillar-lance' : 'forgeRightCol');
  rightCol.dataset.forgeWorkbench = selectedItem ? 'lance' : 'empty';

  const benchResBar = el('div', 'forgeBenchResBar');
  const benchTitle = el('span', 'forgeBenchHeadTitle');
  benchTitle.innerHTML = `${forgeAnvilSvg(18)}<span>百炼枪坊 · 枪锋锻造与铭刻</span>`;
  const resPills = el('div', 'forgeBenchResPills');
  const waxChip = el('span', 'forgeResChip isWax');
  waxChip.innerHTML = `${waxSealSvg(15)}<span>火漆 ${state.reforgeWax}</span>`;
  const goldChip = el('span', 'forgeResChip isGold', `金币 ${state.gold}`);
  resPills.append(waxChip, goldChip);
  benchResBar.append(benchTitle, resPills);
  rightCol.appendChild(benchResBar);

  if (!selectedItem) {
    const emptyBench = el('div', 'forgeEmptyBench');
    emptyBench.append(
      el('strong', 'forgeEmptyBenchTitle', '三柱战备 · 三种彻底独立的强化方式'),
      el(
        'p',
        'forgeEmptyBenchDesc',
        '• ⚔️ 枪锋（皇家铁匠铺）：火漆 100% 专注枪锋淬火升品、锁条洗练与实战百炼铭刻。\n• 🐎 坐骑（皇家马厩）：4×4 繁育牧场同系升阶、T3+ 跨血统杂交异变神兽与御厩共鸣保底。\n• ✨ 圣徽（王庭圣印星盘）：六芒嵌纹法阵、三连圣阵与对角星弦，旋转 60° 对齐坐骑血统指针。',
      ),
    );
    rightCol.appendChild(emptyBench);
  } else {
    const tpl = GEAR_TEMPLATES[selectedItem.templateId];
    const rm = GEAR_RARITY_META[selectedItem.rarity];
    const sm = GEAR_SLOT_META[selectedItem.slot];
    const wornPrimary = equippedMap.lance?.uid === selectedItem.uid;
    const owners = meta.isGearEquippedByAny(selectedItem.uid);
    const isCraftFlash = forgeState.flashCraftUid === selectedItem.uid;
    const mSnap = lanceMasterySnapshotOf(selectedItem);

    const scrollArea = el('div', 'forgeDetailScroll');

    // 1) 头部信息卡
    const detailHead = el(
      'div',
      isCraftFlash
        ? `forgeDetailHead isRarity-${selectedItem.rarity} isCraftFlash`
        : `forgeDetailHead isRarity-${selectedItem.rarity}`,
    );
    const bigIcon = el('div', `forgeDetailIconBox isRarity-${selectedItem.rarity}`);
    bigIcon.innerHTML = gearItemSvg(selectedItem.templateId, selectedItem.rarity, 44);

    const headInfo = el('div', 'forgeDetailTitleCol');
    const titleRow = el('div', 'forgeDetailTitleRow');
    titleRow.append(
      el('span', `gearRarityBadge isRarity-${selectedItem.rarity}`, rm.label),
      el('strong', 'forgeDetailName', tpl.name),
      el('span', 'forgePillarBadge isLance', `Lv.${mSnap.level} ${mSnap.title}`),
    );
    headInfo.append(titleRow, el('p', 'forgeDetailFlavor', `${sm.label}·${tpl.tag} — ${tpl.flavor}`));
    if (owners.length > 0) {
      headInfo.appendChild(
        el('span', 'forgeDetailOwners', `当前佩戴：${owners.map((h) => heroZh(h)).join(' / ')}`),
      );
    }
    detailHead.append(bigIcon, headInfo);
    scrollArea.appendChild(detailHead);

    // 2) 核心机制卡
    const mainEffect = el('div', 'forgeMainEffectBox');
    mainEffect.append(
      el('span', 'forgeSectionLabel', '核心骑战机制'),
      el('p', 'forgeMainEffectText', tpl.describe(selectedItem.rarity)),
    );
    scrollArea.appendChild(mainEffect);

    // 3) 枪锋专属：百炼熟练度 + 4 选 1 战术铭刻
    const lanceBox = el('div', 'forgePillarBox isLance');
    lanceBox.dataset.forgeLancePanel = '1';

    const mHead = el('div', 'forgePillarHead');
    const mTitleCol = el('div', 'forgePillarTitleCol');
    mTitleCol.append(
      el('span', 'forgeSectionLabel', `⚔️ 百炼熟练度 · Lv.${mSnap.level} ${mSnap.title}`),
      el(
        'span',
        'forgePillarSubNote',
        mSnap.level > 1
          ? `枪尖伤 +${Math.round(mSnap.spearDmgBonusPct * 100)}% · 拼枪动量 +${mSnap.joustPowerBonus.toFixed(2)}${mSnap.masterworkBonus ? ' · 宗师铭刻×1.25' : ''}`
          : '携带出战自动累积熟练度 · Lv.2 解锁 4 选 1 战术铭刻',
      ),
    );
    const honeBtn = el(
      'button',
      mSnap.isMax ? 'forgePillarMiniBtn isMaxed' : 'forgePillarMiniBtn isHone',
      mSnap.isMax
        ? '★ 宗师满级'
        : `磨砺 +${LANCE_HONE_XP_GAIN} (${LANCE_HONE_GOLD_COST}金·${LANCE_HONE_WAX_COST}漆)`,
    );
    honeBtn.type = 'button';
    honeBtn.dataset.forgeAction = 'hone-lance';
    honeBtn.disabled = mSnap.isMax;
    honeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const res = meta.honeLanceMastery(selectedItem.uid);
      showToast(res.message);
      if (res.ok) {
        forgeState.flashCraftUid = selectedItem.uid;
        onChanged();
        onRerender();
      }
    });
    mHead.append(mTitleCol, honeBtn);

    const xpBarWrap = el('div', 'forgeMasteryBarRow');
    const xpTrack = el('div', 'forgeMasteryTrack');
    const xpFill = el('div', mSnap.isMax ? 'forgeMasteryFill isMax' : 'forgeMasteryFill');
    xpFill.style.width = `${Math.max(4, Math.round(mSnap.progress * 100))}%`;
    xpTrack.appendChild(xpFill);
    const xpLabel = el(
      'span',
      'forgeMasteryXpText',
      mSnap.isMax ? `MAX (${mSnap.xp} XP)` : `${mSnap.xp}/${mSnap.nextXp} XP`,
    );
    xpBarWrap.append(xpTrack, xpLabel);

    const engHead = el('div', 'forgeEngraveHead');
    engHead.append(
      el('span', 'forgeSectionLabel', '战术铭刻（4 选 1）'),
      el(
        'span',
        'forgeSubsHint',
        mSnap.engravingUnlocked
          ? `点击篆刻/改铭（${LANCE_ENGRAVE_GOLD_COST}金·${LANCE_ENGRAVE_WAX_COST}漆）`
          : '🔒 熟练度达 Lv.2「熟手」解锁',
      ),
    );

    const engGrid = el('div', 'forgeEngraveGrid');
    for (const engId of LANCE_ENGRAVING_IDS) {
      const def = LANCE_ENGRAVINGS[engId];
      const isOn = selectedItem.engravingId === engId;
      const btn = el(
        'button',
        [
          'forgeEngraveBtn',
          isOn ? 'isActive' : '',
          !mSnap.engravingUnlocked ? 'isLocked' : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      btn.type = 'button';
      btn.dataset.forgeEngrave = engId;
      btn.append(
        el('strong', 'forgeEngraveTitle', `${def.icon} ${def.name}${isOn ? ' ✓' : ''}`),
        el('span', 'forgeEngraveDesc', def.desc),
      );
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const res = meta.engraveLance(selectedItem.uid, engId);
        showToast(res.message);
        if (res.ok) {
          forgeState.flashCraftUid = selectedItem.uid;
          onChanged();
          onRerender();
        }
      });
      engGrid.appendChild(btn);
    }

    lanceBox.append(mHead, xpBarWrap, engHead, engGrid);
    scrollArea.appendChild(lanceBox);

    // 4) 枪锋专属随机副词条与锁条洗练区
    const subsBox = el('div', 'forgeSubsBox');
    const subsHead = el('div', 'forgeSubsHead');
    subsHead.append(
      el('span', 'forgeSectionLabel', `枪锋副词条 (${selectedItem.subStats.length}/${rm.subCount})`),
      el(
        'span',
        'forgeSubsHint',
        rm.subCount >= 2 ? '点右侧锁标可锁 1 条再重铸' : rm.subCount === 1 ? '可消耗金币+火漆洗练' : '升品至精钢解锁',
      ),
    );
    subsBox.appendChild(subsHead);

    if (selectedItem.subStats.length === 0) {
      subsBox.appendChild(
        el('p', 'forgeNoSubHint', '生铁品质暂无副词条，升品至精钢即可解锁首条副词条。'),
      );
    } else {
      const subList = el('div', 'forgeSubList');
      selectedItem.subStats.forEach((sub, idx) => {
        const def = GEAR_SUB_STAT_DEFS[sub.kind];
        const isLocked = selectedItem.lockedSubIndex === idx;
        const isTopRoll = sub.rollQuality >= 0.85;
        const row = el(
          'div',
          [
            'forgeSubRow',
            isLocked ? 'isLocked' : '',
            isCraftFlash && !isLocked ? 'isReforgedFlash' : '',
          ]
            .filter(Boolean)
            .join(' '),
        );
        const textPart = el('div', 'forgeSubMain');
        const labelLine = el('div', 'forgeSubLabelLine');
        labelLine.append(
          el('span', 'forgeSubLabel', def.label),
          el('strong', isTopRoll ? 'forgeSubVal isTopRoll' : 'forgeSubVal', def.format(sub.value)),
        );
        if (isTopRoll) {
          labelLine.appendChild(el('span', 'forgeSubTopStar', '★极品'));
        }
        const barTrack = el('div', 'forgeSubBarTrack');
        const barFill = el('div', isTopRoll ? 'forgeSubBarFill isTopRoll' : 'forgeSubBarFill');
        barFill.style.width = `${Math.max(12, Math.round(sub.rollQuality * 100))}%`;
        barTrack.appendChild(barFill);
        textPart.append(labelLine, barTrack);
        row.appendChild(textPart);

        if (rm.subCount >= 2) {
          const lockBtn = el(
            'button',
            isLocked ? 'forgeSubLockBtn isLocked' : 'forgeSubLockBtn',
            isLocked ? '🔒 已锁' : '锁条',
          );
          lockBtn.type = 'button';
          lockBtn.dataset.forgeLockSub = String(idx);
          lockBtn.title = isLocked ? '点击解除锁定' : '锁定此条词条，下次重铸只洗另一条';
          lockBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            const res = meta.toggleGearSubLock(selectedItem.uid, idx);
            showToast(res.message);
            if (res.ok) {
              onRerender();
            }
          });
          row.appendChild(lockBtn);
        }
        subList.appendChild(row);
      });
      subsBox.appendChild(subList);
    }
    scrollArea.appendChild(subsBox);

    // 5) 底部锻造操作区
    const actionDeck = el('div', 'forgeActionDeck');
    const equipBtn = el(
      'button',
      wornPrimary ? 'forgePrimaryBtn isUnequip' : 'forgePrimaryBtn isEquip',
      wornPrimary ? `卸下枪锋（${heroZh(activeHero)}）` : `⚔ 装备给 ${heroZh(activeHero)}`,
    );
    equipBtn.type = 'button';
    equipBtn.dataset.forgeAction = wornPrimary ? 'unequip' : 'equip';
    equipBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const res = wornPrimary
        ? meta.unequipGear(activeHero, 'lance')
        : meta.equipGear(activeHero, selectedItem.uid);
      showToast(res.message);
      if (res.ok) {
        onChanged();
        onRerender();
      }
    });
    actionDeck.appendChild(equipBtn);

    const craftRow = el('div', 'forgeCraftRow');

    const hasLock =
      rm.subCount >= 2 &&
      selectedItem.lockedSubIndex !== undefined &&
      selectedItem.lockedSubIndex < selectedItem.subStats.length;
    const refGold = rm.reforgeGold + (hasLock ? rm.lockExtraGold : 0);
    const refWax = rm.reforgeWax + (hasLock ? rm.lockExtraWax : 0);
    const canReforge = rm.subCount > 0;
    const reforgeBtn = el(
      'button',
      canReforge ? 'forgeCraftBtn isReforge' : 'forgeCraftBtn isDisabled',
    );
    reforgeBtn.type = 'button';
    reforgeBtn.dataset.forgeAction = 'reforge';
    reforgeBtn.append(
      el('strong', 'forgeCraftBtnTitle', hasLock ? '🔒 锁条重铸' : '🔥 重铸词条'),
      el('span', 'forgeCraftBtnCost', canReforge ? `${refGold}金 · ${refWax}火漆` : '需精钢以上'),
    );
    reforgeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const res = meta.reforgeGear(selectedItem.uid);
      showToast(res.message);
      if (res.ok) {
        forgeState.flashCraftUid = selectedItem.uid;
        onChanged();
        onRerender();
      }
    });

    const nextR = rm.temperNext;
    const temperBtn = el(
      'button',
      nextR ? 'forgeCraftBtn isTemper' : 'forgeCraftBtn isMaxed',
    );
    temperBtn.type = 'button';
    temperBtn.dataset.forgeAction = 'temper';
    temperBtn.append(
      el(
        'strong',
        'forgeCraftBtnTitle',
        nextR ? `⬆ 升品·${GEAR_RARITY_META[nextR].label}` : '★ 已满传奇',
      ),
      el(
        'span',
        'forgeCraftBtnCost',
        nextR ? `${rm.temperGold}金 · ${rm.temperWax}火漆` : '最高品质',
      ),
    );
    temperBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const res = meta.temperGear(selectedItem.uid);
      showToast(res.message);
      if (res.ok) {
        forgeState.flashCraftUid = selectedItem.uid;
        onChanged();
        onRerender();
      }
    });

    const salvageBtn = el(
      'button',
      owners.length > 0 ? 'forgeCraftBtn isSalvage isDisabled' : 'forgeCraftBtn isSalvage',
    );
    salvageBtn.type = 'button';
    salvageBtn.dataset.forgeAction = 'salvage';
    salvageBtn.append(
      el('strong', 'forgeCraftBtnTitle', '⚒ 熔炼'),
      el('span', 'forgeCraftBtnCost', `+${rm.salvageGold}金 +${rm.salvageWax}漆`),
    );
    salvageBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const res = meta.salvageGear(selectedItem.uid);
      showToast(res.message);
      if (res.ok) {
        forgeState.selectedUid = null;
        onChanged();
        onRerender();
      }
    });

    craftRow.append(reforgeBtn, temperBtn, salvageBtn);
    actionDeck.appendChild(craftRow);

    rightCol.append(scrollArea, actionDeck);
  }

  panel.append(leftCol, rightCol);
  body.appendChild(panel);
}
