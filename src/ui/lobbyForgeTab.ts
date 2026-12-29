import { heroAvatarUrl } from '../heroes/heroAvatars';
import { heroZh, type HeroId } from '../heroes/heroIds';
import {
  CREST_ATTUNE_MAX_LEVEL,
  CREST_ATTUNE_SCALE,
  CREST_SCHOOLS,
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
  crestAttuneCostFor,
  crestAttuneLevelOf,
  crestSchoolOf,
  gearScoreOf,
  lanceMasterySnapshotOf,
  type GearSlot,
} from '../core/knightGear';
import type { MetaStore } from '../core/metaSave';
import {
  MOUNT_SPECIES,
  MOUNT_TIER_META,
  mountDisplayTitle,
  type MountTier,
} from '../core/mountStable';
import { forgeAnvilSvg, gearItemSvg, gearSlotSvg, waxSealSvg } from './gearIcons';
import { createMountVisualBadge } from './mountIcons';
export {
  renderChestDropModal,
  renderPlayGearRack,
  type ChestDropModalData,
} from './lobbyPlayCards';

export type ForgeTabState = {
  filterSlot: GearSlot | 'all';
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
 * 皇家铁匠铺（二级页签 · 三柱分化养成）：
 * - 枪锋 → 「百炼枪坊」：实战自动涨熟练度 + 磨砺淬锋 + Lv.2 解锁 4 选 1 战术铭刻（Lv.5 宗师 1.25× 共振）
 * - 圣徽 → 「圣印祭坛」：主副双印套装共鸣 + 三柱坐骑血脉共振 + 圣印注灵（+1~+3）
 * - 坐骑·马具 → 直达「皇家马厩」4×4 繁育合成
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
}): void {
  const { body, meta, forgeState, showToast, onChanged, onRerender } = opts;
  const state = meta.getState();
  const unlockedHeroes = meta.unlockedHeroes();
  if (!unlockedHeroes.includes(forgeState.hero)) {
    forgeState.hero = unlockedHeroes[0] ?? 'hook';
  }
  const activeHero = forgeState.hero;
  const equippedMap = meta.getHeroGear(activeHero);
  const crestSub = meta.getHeroCrestSub(activeHero);
  const crestResonance = meta.getHeroCrestResonance(activeHero);
  const effMount = meta.getHeroEffectiveMount(activeHero);

  const inventory = [...state.gearInventory];
  const filtered =
    forgeState.filterSlot === 'all'
      ? inventory
      : inventory.filter((item) => item.slot === forgeState.filterSlot);

  filtered.sort((a, b) => {
    const aEq = equippedMap[a.slot]?.uid === a.uid || crestSub?.uid === a.uid ? 1 : 0;
    const bEq = equippedMap[b.slot]?.uid === b.uid || crestSub?.uid === b.uid ? 1 : 0;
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
    const preferred =
      (forgeState.filterSlot !== 'all' ? equippedMap[forgeState.filterSlot] : null) ??
      filtered[0] ??
      inventory[0] ??
      null;
    forgeState.selectedUid = preferred?.uid ?? null;
  }
  const selectedItem = inventory.find((g) => g.uid === forgeState.selectedUid) ?? null;

  const panel = el('div', 'forgeWorkspace');
  panel.dataset.forgeTab = '1';

  // ========== 左列：当前骑士三柱配装（枪锋 / 坐骑马具→马厩 / 圣徽双印） + 战具仓库 ==========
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
    crestResonance.setId
      ? `圣徽·${crestResonance.setName.split(' ')[0]}`
      : equippedMap.crest
        ? '圣徽单印'
        : '圣徽空',
  ].join(' · ');
  heroText.append(
    el('strong', 'forgeHeroName', `${heroZh(activeHero)} · 三柱战备`),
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

  const renderForgeSlotCard = (slot: GearSlot): HTMLElement => {
    const eq = equippedMap[slot];
    const sm = GEAR_SLOT_META[slot];
    const isSelectedHere =
      (eq && eq.uid === selectedItem?.uid) ||
      (slot === 'crest' && Boolean(crestSub && crestSub.uid === selectedItem?.uid));
    const card = el(
      'div',
      [
        'forgeEquippedSlot',
        eq ? `isFilled isRarity-${eq.rarity}` : 'isEmpty',
        isSelectedHere ? 'isSelected' : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    card.dataset.forgeSlotCard = slot;

    const slotBtn = el('button', 'forgeEquippedSlotBtn');
    slotBtn.type = 'button';
    if (eq) {
      const tpl = GEAR_TEMPLATES[eq.templateId];
      const iconWrap = el('span', 'forgeSlotIconWrap');
      iconWrap.innerHTML = gearItemSvg(eq.templateId, eq.rarity, 28);
      const textWrap = el('span', 'forgeSlotTextCol');
      let metaLine = `${GEAR_RARITY_META[eq.rarity].label} · ${sm.label}`;
      if (slot === 'lance') {
        const snap = lanceMasterySnapshotOf(eq);
        const eng = eq.engravingId ? `·${LANCE_ENGRAVINGS[eq.engravingId].short}` : '';
        metaLine = `Lv.${snap.level}${eng}`;
      } else if (slot === 'crest') {
        const att = crestAttuneLevelOf(eq);
        const attStr = att > 0 ? `+${att}` : '';
        metaLine = crestSub
          ? `双印共鸣${attStr}`
          : `${CREST_SCHOOLS[crestSchoolOf(eq.templateId)!].short}${attStr} · 单印`;
      }
      textWrap.append(
        el('strong', 'forgeSlotItemName', tpl.name),
        el('span', `forgeSlotItemMeta isRarity-${eq.rarity}`, metaLine),
      );
      slotBtn.append(iconWrap, textWrap);
      slotBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        forgeState.selectedUid = eq.uid;
        forgeState.flashCraftUid = null;
        onRerender();
      });

      const uneqBtn = el('button', 'forgeSlotUnequipBtn', '×');
      uneqBtn.type = 'button';
      uneqBtn.title = `卸下${sm.label}`;
      uneqBtn.setAttribute('aria-label', `卸下${sm.label}`);
      uneqBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const res = meta.unequipGear(activeHero, slot);
        showToast(res.message);
        if (res.ok) {
          onChanged();
          onRerender();
        }
      });
      card.append(slotBtn, uneqBtn);
    } else {
      const iconWrap = el('span', 'forgeSlotIconWrap isEmpty');
      iconWrap.innerHTML = gearSlotSvg(slot, 22);
      const textWrap = el('span', 'forgeSlotTextCol');
      textWrap.append(
        el('strong', 'forgeSlotItemName isEmpty', `${sm.label}空槽`),
        el('span', 'forgeSlotItemMeta isEmpty', '点击筛选'),
      );
      slotBtn.append(iconWrap, textWrap);
      slotBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        forgeState.filterSlot = slot;
        forgeState.flashCraftUid = null;
        onRerender();
      });
      card.appendChild(slotBtn);
    }
    return card;
  };

  // 中间联结槽：展示当前骑士专属坐骑/共鸣状态，点击一键跳转皇家马厩合成培养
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

  const slotsRow = el('div', 'forgeEquippedSlotsRow');
  slotsRow.append(renderForgeSlotCard('lance'), mountLinkCard, renderForgeSlotCard('crest'));
  loadoutCard.append(heroHead, slotsRow);

  // 筛选 + 一键熔炼冗余
  const filterBar = el('div', 'forgeFilterBar');
  const pillsWrap = el('div', 'forgeFilterPills');
  const filters: Array<{ id: GearSlot | 'all'; label: string }> = [
    { id: 'all', label: `全部 (${inventory.length})` },
    { id: 'lance', label: `枪锋 (${inventory.filter((g) => g.slot === 'lance').length})` },
    { id: 'crest', label: `圣徽 (${inventory.filter((g) => g.slot === 'crest').length})` },
  ];
  for (const f of filters) {
    const pBtn = el(
      'button',
      forgeState.filterSlot === f.id ? 'forgeFilterPill isOn' : 'forgeFilterPill',
      f.label,
    );
    pBtn.type = 'button';
    pBtn.dataset.forgeFilter = f.id;
    pBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      forgeState.filterSlot = f.id;
      forgeState.flashCraftUid = null;
      onRerender();
    });
    pillsWrap.appendChild(pBtn);
  }

  const meltAllBtn = el('button', 'forgeMeltAllBtn', '⚒ 熔炼冗余');
  meltAllBtn.type = 'button';
  meltAllBtn.dataset.forgeAction = 'salvage-redundant';
  meltAllBtn.title = '一键熔炼低品重复战具（自动保护已装备件、辅共鸣圣徽、传奇件与各款最佳件）';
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

  // 战具仓库网格
  const invGrid = el('div', 'forgeInvGrid');
  if (filtered.length === 0) {
    const empty = el('div', 'forgeEmptyBag');
    empty.append(
      el('strong', 'forgeEmptyTitle', inventory.length === 0 ? '军械库尚空' : '该部位暂无战具'),
      el(
        'p',
        'forgeEmptyDesc',
        '完成任意 PvP 对战、通关英雄战役，或开启段位宝箱 / 皇冠宝箱即可翻牌掉落骑士战具！',
      ),
    );
    invGrid.appendChild(empty);
  } else {
    for (const item of filtered) {
      const tpl = GEAR_TEMPLATES[item.templateId];
      const rm = GEAR_RARITY_META[item.rarity];
      const sm = GEAR_SLOT_META[item.slot];
      const wornPrimary = equippedMap[item.slot]?.uid === item.uid;
      const wornSub = item.slot === 'crest' && crestSub?.uid === item.uid;
      const owners = meta.isGearEquippedByAny(item.uid);
      const isSel = selectedItem?.uid === item.uid;

      const cardBtn = el(
        'button',
        [
          'forgeInvCard',
          `isRarity-${item.rarity}`,
          isSel ? 'isSelected' : '',
          wornPrimary || wornSub ? 'isWornHere' : '',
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
      let subLabel = tpl.tag;
      if (item.slot === 'lance') {
        const snap = lanceMasterySnapshotOf(item);
        subLabel = item.engravingId
          ? `Lv.${snap.level} ${LANCE_ENGRAVINGS[item.engravingId].short}`
          : `熟练 Lv.${snap.level}`;
      } else {
        const sc = crestSchoolOf(item.templateId);
        const att = crestAttuneLevelOf(item);
        subLabel = sc
          ? `${CREST_SCHOOLS[sc].icon}${CREST_SCHOOLS[sc].short}${att > 0 ? ` +${att}` : ''}`
          : tpl.tag;
      }
      const subTag = el('span', 'forgeInvCardSub', subLabel);

      cardBtn.append(topBar, iconWrap, nameEl, subTag);
      if (wornPrimary) {
        cardBtn.appendChild(el('span', 'forgeInvBadge isHere', item.slot === 'crest' ? '主徽' : '出战'));
      } else if (wornSub) {
        cardBtn.appendChild(el('span', 'forgeInvBadge isSubCrest', '辅共鸣'));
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

  // ========== 右列：分柱工作台（枪锋 → 百炼枪坊 / 圣徽 → 圣印祭坛） ==========
  const pillarClass = selectedItem
    ? selectedItem.slot === 'lance'
      ? 'forgeRightCol isPillar-lance'
      : 'forgeRightCol isPillar-crest'
    : 'forgeRightCol';
  const rightCol = el('section', pillarClass);
  rightCol.dataset.forgeWorkbench = selectedItem?.slot ?? 'empty';

  const benchResBar = el('div', 'forgeBenchResBar');
  const benchTitle = el('span', 'forgeBenchHeadTitle');
  const benchHeading =
    selectedItem?.slot === 'lance'
      ? '百炼枪坊 · 熟练度与铭刻'
      : selectedItem?.slot === 'crest'
        ? '圣印祭坛 · 套装共鸣'
        : '皇家锻造台 · 三柱分化';
  benchTitle.innerHTML = `${forgeAnvilSvg(18)}<span>${benchHeading}</span>`;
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
      el('strong', 'forgeEmptyBenchTitle', '三柱战备 · 三种独立培养路径'),
      el(
        'p',
        'forgeEmptyBenchDesc',
        '• ⚔️ 枪锋（百炼枪坊）：出战自动涨熟练度，亦可磨砺淬锋；Lv.2 解锁 4 选 1 战术铭刻，Lv.5 宗师激发 1.25× 共振。\n• ✨ 圣徽（圣印祭坛）：分炽战/铁壁/星穹三大学派，装配「主圣徽 + 辅共鸣」点亮双印套装，并与契合坐骑激活三柱共振。\n• 🐎 坐骑·马具（皇家马厩）：4×4 繁育牧场同系升阶、T3+ 跨血统杂交异变神兽与御厩共鸣保底。',
      ),
    );
    rightCol.appendChild(emptyBench);
  } else {
    const tpl = GEAR_TEMPLATES[selectedItem.templateId];
    const rm = GEAR_RARITY_META[selectedItem.rarity];
    const sm = GEAR_SLOT_META[selectedItem.slot];
    const wornPrimary = equippedMap[selectedItem.slot]?.uid === selectedItem.uid;
    const wornSub = selectedItem.slot === 'crest' && crestSub?.uid === selectedItem.uid;
    const owners = meta.isGearEquippedByAny(selectedItem.uid);
    const isCraftFlash = forgeState.flashCraftUid === selectedItem.uid;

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
    );
    if (selectedItem.slot === 'lance') {
      const mSnap = lanceMasterySnapshotOf(selectedItem);
      titleRow.appendChild(
        el('span', 'forgePillarBadge isLance', `Lv.${mSnap.level} ${mSnap.title}`),
      );
    } else {
      const scId = crestSchoolOf(selectedItem.templateId);
      const att = crestAttuneLevelOf(selectedItem);
      if (scId) {
        const sc = CREST_SCHOOLS[scId];
        titleRow.appendChild(
          el('span', `forgePillarBadge isCrest isSchool-${scId}`, `${sc.icon}${sc.short}${att > 0 ? ` +${att}` : ''}`),
        );
      }
    }
    headInfo.append(titleRow, el('p', 'forgeDetailFlavor', `${sm.label}·${tpl.tag} — ${tpl.flavor}`));
    if (owners.length > 0) {
      headInfo.appendChild(
        el(
          'span',
          'forgeDetailOwners',
          `当前佩戴：${owners.map((h) => heroZh(h)).join(' / ')}${wornSub ? '（本骑士辅共鸣）' : ''}`,
        ),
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

    // 3) 分柱专属培养模块（枪锋：百炼熟练度 + 4 选 1 铭刻；圣徽：双印祭坛共鸣 + 三柱血脉 + 注灵）
    if (selectedItem.slot === 'lance') {
      const mSnap = lanceMasterySnapshotOf(selectedItem);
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
    } else {
      const attLv = crestAttuneLevelOf(selectedItem);
      const attCost = crestAttuneCostFor(attLv);
      const attMul = CREST_ATTUNE_SCALE[attLv] ?? 1;
      const scId = crestSchoolOf(selectedItem.templateId);
      const scDef = scId ? CREST_SCHOOLS[scId] : null;

      const crestBox = el('div', 'forgePillarBox isCrest');
      crestBox.dataset.forgeCrestPanel = '1';

      const cHead = el('div', 'forgePillarHead');
      const cTitleCol = el('div', 'forgePillarTitleCol');
      cTitleCol.append(
        el(
          'span',
          'forgeSectionLabel',
          `✨ 圣印祭坛 · ${scDef ? `${scDef.icon}${scDef.name}` : '圣印'} · 注灵 +${attLv}/${CREST_ATTUNE_MAX_LEVEL}`,
        ),
        el(
          'span',
          'forgePillarSubNote',
          attLv > 0
            ? `本徽主机制 ×${attMul.toFixed(2)} · 套装共鸣增幅 ×${(1 + attLv * 0.1).toFixed(2)}`
            : '注灵可同步放大本徽核心机制与双印套装共鸣效果',
        ),
      );
      const attBtn = el(
        'button',
        attCost ? 'forgePillarMiniBtn isAttune' : 'forgePillarMiniBtn isMaxed',
        attCost ? `圣印注灵 +1 (${attCost.gold}金·${attCost.wax}漆)` : '★ 满阶 +3',
      );
      attBtn.type = 'button';
      attBtn.dataset.forgeAction = 'attune-crest';
      attBtn.disabled = !attCost;
      attBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const res = meta.attuneCrest(selectedItem.uid);
        showToast(res.message);
        if (res.ok) {
          forgeState.flashCraftUid = selectedItem.uid;
          onChanged();
          onRerender();
        }
      });
      cHead.append(cTitleCol, attBtn);

      // 当前骑士的双印配对槽概览
      const pairBar = el('div', 'forgeCrestPairRow');
      const priName = equippedMap.crest ? GEAR_TEMPLATES[equippedMap.crest.templateId].name : '未装主圣徽';
      const subName = crestSub ? GEAR_TEMPLATES[crestSub.templateId].name : '空（可配不同圣徽）';
      const priTag = el('span', equippedMap.crest ? 'forgeCrestPairChip isLit' : 'forgeCrestPairChip', `主：${priName}`);
      const subTag = el('span', crestSub ? 'forgeCrestPairChip isSubLit' : 'forgeCrestPairChip', `辅：${subName}`);
      pairBar.append(priTag, el('span', 'forgeCrestPairPlus', '+'), subTag);
      if (crestSub) {
        const clearSubBtn = el('button', 'forgeCrestSubClearBtn', '卸辅');
        clearSubBtn.type = 'button';
        clearSubBtn.dataset.forgeAction = 'clear-crest-sub';
        clearSubBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          const res = meta.unequipCrestSub(activeHero);
          showToast(res.message);
          if (res.ok) {
            onChanged();
            onRerender();
          }
        });
        pairBar.appendChild(clearSubBtn);
      }

      // 套装共鸣卡片
      const resCard = el(
        'div',
        crestResonance.setId ? 'forgeResonanceCard isActive' : 'forgeResonanceCard',
      );
      resCard.append(
        el(
          'strong',
          'forgeResonanceTitle',
          crestResonance.setId
            ? `✦ ${crestResonance.setName}${crestResonance.attuneScale > 1 ? ` (注灵×${crestResonance.attuneScale.toFixed(1)})` : ''}`
            : `○ ${crestResonance.setName}`,
        ),
        el('p', 'forgeResonanceDesc', crestResonance.setDesc),
      );

      // 三柱坐骑血脉共振条
      const harmonyRow = el(
        'div',
        crestResonance.mountHarmonyActive ? 'forgeMountHarmonyRow isActive' : 'forgeMountHarmonyRow',
      );
      harmonyRow.append(
        el(
          'strong',
          'forgeHarmonyLabel',
          crestResonance.mountHarmonyActive
            ? `✓ ${crestResonance.mountHarmonyName}`
            : `○ ${crestResonance.mountHarmonyName}`,
        ),
        el('span', 'forgeHarmonyDesc', crestResonance.mountHarmonyDesc),
      );

      crestBox.append(cHead, pairBar, resCard, harmonyRow);
      scrollArea.appendChild(crestBox);
    }

    // 4) 随机手感副词条区（保留锁条重铸兼容）
    const subsBox = el('div', 'forgeSubsBox');
    const subsHead = el('div', 'forgeSubsHead');
    subsHead.append(
      el('span', 'forgeSectionLabel', `随机副词条 (${selectedItem.subStats.length}/${rm.subCount})`),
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

    // 5) 底部锻造操作区（固定贴底，不随滚动移出视野）
    const actionDeck = el('div', 'forgeActionDeck');

    if (selectedItem.slot === 'crest') {
      const equipRow = el('div', 'forgeEquipDualRow');
      const mainBtn = el(
        'button',
        wornPrimary ? 'forgePrimaryBtn isUnequip' : 'forgePrimaryBtn isEquip',
        wornPrimary ? `卸下主圣徽（${heroZh(activeHero)}）` : `🛡️ 装备为主圣徽`,
      );
      mainBtn.type = 'button';
      mainBtn.dataset.forgeAction = wornPrimary ? 'unequip' : 'equip';
      mainBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const res = wornPrimary
          ? meta.unequipGear(activeHero, 'crest')
          : meta.equipGear(activeHero, selectedItem.uid);
        showToast(res.message);
        if (res.ok) {
          onChanged();
          onRerender();
        }
      });

      const canSub =
        !wornPrimary &&
        Boolean(equippedMap.crest) &&
        equippedMap.crest!.templateId !== selectedItem.templateId;
      const subBtn = el(
        'button',
        wornSub
          ? 'forgePrimaryBtn isUnequip'
          : canSub
            ? 'forgePrimaryBtn isSubCrestBtn'
            : 'forgePrimaryBtn isSubCrestBtn isDisabled',
        wornSub ? '卸下辅共鸣' : '✨ 设为辅共鸣',
      );
      subBtn.type = 'button';
      subBtn.dataset.forgeAction = wornSub ? 'unequip-sub' : 'equip-sub';
      subBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const res = wornSub
          ? meta.unequipCrestSub(activeHero)
          : meta.equipCrestSub(activeHero, selectedItem.uid);
        showToast(res.message);
        if (res.ok) {
          onChanged();
          onRerender();
        }
      });
      equipRow.append(mainBtn, subBtn);
      actionDeck.appendChild(equipRow);
    } else {
      const equipBtn = el(
        'button',
        wornPrimary ? 'forgePrimaryBtn isUnequip' : 'forgePrimaryBtn isEquip',
        wornPrimary ? `卸下（${heroZh(activeHero)}）` : `⚔ 装备给 ${heroZh(activeHero)}`,
      );
      equipBtn.type = 'button';
      equipBtn.dataset.forgeAction = wornPrimary ? 'unequip' : 'equip';
      equipBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const res = wornPrimary
          ? meta.unequipGear(activeHero, selectedItem.slot)
          : meta.equipGear(activeHero, selectedItem.uid);
        showToast(res.message);
        if (res.ok) {
          onChanged();
          onRerender();
        }
      });
      actionDeck.appendChild(equipBtn);
    }

    const craftRow = el('div', 'forgeCraftRow');

    // 1) 重铸副词条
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

    // 2) 淬火升品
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

    // 3) 熔炼分解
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
