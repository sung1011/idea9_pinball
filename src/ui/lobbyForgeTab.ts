import { heroAvatarUrl } from '../heroes/heroAvatars';
import { heroZh, type HeroId } from '../heroes/heroIds';
import {
  GEAR_RARITY_META,
  GEAR_SLOTS,
  GEAR_SLOT_META,
  GEAR_SUB_STAT_DEFS,
  GEAR_TEMPLATES,
  formatGearSubStat,
  gearScoreOf,
  type GearSlot,
  type OwnedGearItem,
} from '../core/knightGear';
import type { MetaStore, MountDropBonus } from '../core/metaSave';
import {
  MOUNT_SPECIES,
  MOUNT_TIER_META,
  compileMountModifiers,
  describeMountHandling,
  mountDisplayTitle,
  type MountTier,
} from '../core/mountStable';
import { forgeAnvilSvg, gearItemSvg, gearSlotSvg, waxSealSvg } from './gearIcons';
import { catalystHerbSvg, createMountVisualBadge, oatBundleSvg } from './mountIcons';

export type ForgeTabState = {
  filterSlot: GearSlot | 'all';
  selectedUid: string | null;
  hero: HeroId;
  flashCraftUid: string | null;
};

export type ChestDropModalData = {
  chestName: string;
  goldGranted: number;
  waxGranted: number;
  gear: OwnedGearItem;
  equippedToHero?: HeroId;
  mountBonus?: MountDropBonus;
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

/** 主界面出战骑士立绘旁：三柱战备竖列（枪锋 · 铁匠铺 / 坐骑马具 · 皇家马厩 / 圣徽 · 铁匠铺）。 */
export function renderPlayGearRack(opts: {
  meta: MetaStore;
  hero: HeroId;
  onOpenForge: (slot: GearSlot) => void;
  onOpenStable: () => void;
}): HTMLElement {
  const rack = el('aside', 'lobbyGearRackA');
  rack.setAttribute('aria-label', `${heroZh(opts.hero)}战备三柱（枪锋 / 坐骑马具 / 圣徽）`);
  const state = opts.meta.getState();
  const equipped = opts.meta.getHeroGear(opts.hero);
  const effMount = opts.meta.getHeroEffectiveMount(opts.hero);
  const ownedCount = state.gearInventory.length;
  const equippedCount =
    (equipped.lance ? 1 : 0) + (effMount.mount ? 1 : 0) + (equipped.crest ? 1 : 0);

  const cap = el('div', 'lobbyGearRackCapA', `战备 ${equippedCount}/3`);
  rack.appendChild(cap);

  const renderForgeSlotBtn = (slot: GearSlot): HTMLButtonElement => {
    const item = equipped[slot];
    const sm = GEAR_SLOT_META[slot];
    const btn = el(
      'button',
      item
        ? `lobbyGearSlotBtnA isFilled isRarity-${item.rarity}`
        : 'lobbyGearSlotBtnA isEmpty',
    );
    btn.type = 'button';
    btn.dataset.lobbyGearSlot = slot;
    btn.dataset.filled = item ? '1' : '0';

    if (item) {
      const tpl = GEAR_TEMPLATES[item.templateId];
      const rm = GEAR_RARITY_META[item.rarity];
      const icon = el('span', 'lobbyGearSlotIconA');
      icon.innerHTML = gearItemSvg(item.templateId, item.rarity, 28);
      const name = el('span', 'lobbyGearSlotNameA', tpl.name.slice(0, 4));
      const rDot = el('span', `lobbyGearRarityPip isRarity-${item.rarity}`, rm.short);
      btn.append(icon, name, rDot);
      const subText = item.subStats.length > 0 ? ` · ${item.subStats.map(formatGearSubStat).join(' / ')}` : '';
      btn.title = `[${rm.label}] ${tpl.name}（${sm.label}）\n${tpl.describe(item.rarity)}${subText}\n点击前往铁匠铺更换或重铸`;
    } else {
      const icon = el('span', 'lobbyGearSlotIconA isMuted');
      icon.innerHTML = gearSlotSvg(slot, 20);
      const label = el('span', 'lobbyGearSlotNameA isMuted', sm.label);
      const hasForSlot = state.gearInventory.some((g) => g.slot === slot);
      btn.append(icon, label);
      if (hasForSlot) {
        btn.appendChild(el('span', 'lobbyGearCanEquipDot', '+'));
      }
      btn.title = hasForSlot
        ? `${sm.label}空位（铁匠铺有可装备${sm.label}，点击装配）`
        : ownedCount > 0
          ? `${sm.label}空位 · 点击前往铁匠铺`
          : `${sm.label}空位 · 对战翻牌或开箱掉落战具后可装配`;
    }

    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      opts.onOpenForge(slot);
    });
    return btn;
  };

  // 中槽：坐骑·马具（与皇家马厩 Merge 培养系统统一入口）
  const mountBtn = el(
    'button',
    effMount.mount
      ? `lobbyGearSlotBtnA isFilled isMountSlot isTier-${effMount.effectiveTier}${effMount.isResonant && !effMount.isBound ? ' isResonant' : ''}`
      : 'lobbyGearSlotBtnA isEmpty isMountSlot',
  );
  mountBtn.type = 'button';
  mountBtn.dataset.lobbyGearSlot = 'mount';
  mountBtn.dataset.filled = effMount.mount ? '1' : '0';
  if (effMount.mount && effMount.effectiveTier > 0) {
    const m = effMount.mount;
    const spec = MOUNT_SPECIES[m.speciesId];
    const tShort = MOUNT_TIER_META[effMount.effectiveTier as MountTier].short;
    const mods = compileMountModifiers(m, opts.meta.currentArena().index, {
      hero: opts.hero,
      effectiveTier: effMount.effectiveTier as MountTier,
      isResonant: effMount.isResonant,
    })!;
    const icon = el('span', 'lobbyGearSlotIconA isMountBadgeWrap');
    icon.appendChild(
      createMountVisualBadge({
        speciesId: m.speciesId,
        tier: effMount.effectiveTier as MountTier,
        size: 'xs',
        heroOverride: m.useSpeciesSprite ? undefined : opts.hero,
      }),
    );
    const name = el(
      'span',
      'lobbyGearSlotNameA',
      effMount.isBound ? spec.shortName.slice(0, 4) : '共鸣伴骑',
    );
    const pipText = effMount.isBound
      ? spec.isHybrid
        ? `${tShort}异`
        : tShort
      : `共${tShort}`;
    const rDot = el('span', `lobbyMountTierPip isRackPip isTier-${effMount.effectiveTier}`, pipText);
    mountBtn.append(icon, name, rDot);
    const handlingText = describeMountHandling(mods).join('；');
    mountBtn.title = `${effMount.isBound ? '专属契约坐骑' : '御厩共鸣保底'} [${tShort}] ${mountDisplayTitle({ speciesId: m.speciesId, tier: effMount.effectiveTier as MountTier })}\n血脉特技：${spec.traitName} — ${spec.traitSummary}\n马具手感：${handlingText}\n点击前往皇家马厩合成培养`;
  } else {
    const icon = el('span', 'lobbyGearSlotIconA isMuted');
    icon.innerHTML = gearSlotSvg('saddle', 20);
    const label = el('span', 'lobbyGearSlotNameA isMuted', '坐骑马具');
    mountBtn.append(icon, label);
    if (state.stableMounts.length > 0) {
      mountBtn.appendChild(el('span', 'lobbyGearCanEquipDot', '+'));
    }
    mountBtn.title = '坐骑马具空位 · 马具已全面升级为「皇家马厩合成培养」，点击为当前骑士缔结专属坐骑！';
  }
  mountBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    opts.onOpenStable();
  });

  rack.append(renderForgeSlotBtn('lance'), mountBtn, renderForgeSlotBtn('crest'));
  return rack;
}

/** 皇家铁匠铺（二级页签）：枪锋/圣徽装配 + 坐骑马具联动直达马厩 + 副词条锁条重铸 + 淬火升品 + 熔炼。 */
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
  const effMount = meta.getHeroEffectiveMount(activeHero);

  const inventory = [...state.gearInventory];
  const filtered =
    forgeState.filterSlot === 'all'
      ? inventory
      : inventory.filter((item) => item.slot === forgeState.filterSlot);

  filtered.sort((a, b) => {
    const aEq = equippedMap[a.slot]?.uid === a.uid ? 1 : 0;
    const bEq = equippedMap[b.slot]?.uid === b.uid ? 1 : 0;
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

  // ========== 左列：当前骑士三柱配装（枪锋 / 坐骑马具→马厩 / 圣徽） + 战具仓库 ==========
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
  const forgeFilled = GEAR_SLOTS.filter((s) => Boolean(equippedMap[s])).length;
  heroText.append(
    el('strong', 'forgeHeroName', `${heroZh(activeHero)} · 战备配装`),
    el(
      'span',
      'forgeHeroSub',
      `枪锋/圣徽 ${forgeFilled}/2 · 坐骑马具在皇家马厩合成培养`,
    ),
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
    const card = el(
      'div',
      [
        'forgeEquippedSlot',
        eq ? `isFilled isRarity-${eq.rarity}` : 'isEmpty',
        eq && eq.uid === selectedItem?.uid ? 'isSelected' : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    card.dataset.forgeSlotCard = slot;

    const slotBtn = el('button', 'forgeEquippedSlotBtn');
    slotBtn.type = 'button';
    if (eq) {
      const tpl = GEAR_TEMPLATES[eq.templateId];
      const rm = GEAR_RARITY_META[eq.rarity];
      const iconWrap = el('span', 'forgeSlotIconWrap');
      iconWrap.innerHTML = gearItemSvg(eq.templateId, eq.rarity, 28);
      const textWrap = el('span', 'forgeSlotTextCol');
      textWrap.append(
        el('strong', 'forgeSlotItemName', tpl.name),
        el('span', `forgeSlotItemMeta isRarity-${eq.rarity}`, `${rm.label} · ${sm.label}`),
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
      el('span', 'forgeSlotItemMeta isMountLinkMeta', '前往皇家马厩合成 ↗'),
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
  meltAllBtn.title = '一键熔炼低品重复战具（自动保护已装备件、传奇件与各款最佳件）';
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
      const wornHere = equippedMap[item.slot]?.uid === item.uid;
      const owners = meta.isGearEquippedByAny(item.uid);
      const isSel = selectedItem?.uid === item.uid;

      const cardBtn = el(
        'button',
        [
          'forgeInvCard',
          `isRarity-${item.rarity}`,
          isSel ? 'isSelected' : '',
          wornHere ? 'isWornHere' : '',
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
      const subTag = el(
        'span',
        'forgeInvCardSub',
        item.subStats.length > 0 ? `${item.subStats.length} 副词条` : tpl.tag,
      );

      cardBtn.append(topBar, iconWrap, nameEl, subTag);
      if (wornHere) {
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

  // ========== 右列：皇家锻造台（详情 / 锁条重铸 / 淬火升品 / 熔炼） ==========
  const rightCol = el('section', 'forgeRightCol');

  const benchResBar = el('div', 'forgeBenchResBar');
  const benchTitle = el('span', 'forgeBenchHeadTitle');
  benchTitle.innerHTML = `${forgeAnvilSvg(18)}<span>皇家锻造台</span>`;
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
      el('strong', 'forgeEmptyBenchTitle', '选择一件战具开始锻造与装配'),
      el(
        'p',
        'forgeEmptyBenchDesc',
        '• 骑士三柱战备：「枪锋 / 圣徽」在铁匠铺锻造重铸，「坐骑·马具」已在皇家马厩进化为每英雄专属合成培养。\n• 精钢以上可消耗金币与重铸火漆洗练副词条；鎏金与皇家传奇支持锁定 1 条极品副词条再重铸。\n• 生铁/精钢/鎏金均可淬火升品一路打造至皇家传奇！',
      ),
    );
    rightCol.appendChild(emptyBench);
  } else {
    const tpl = GEAR_TEMPLATES[selectedItem.templateId];
    const rm = GEAR_RARITY_META[selectedItem.rarity];
    const sm = GEAR_SLOT_META[selectedItem.slot];
    const wornHere = equippedMap[selectedItem.slot]?.uid === selectedItem.uid;
    const owners = meta.isGearEquippedByAny(selectedItem.uid);
    const isCraftFlash = forgeState.flashCraftUid === selectedItem.uid;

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
      el('span', 'forgeDetailSlotChip', `${sm.label} · ${tpl.tag}`),
    );
    headInfo.append(titleRow, el('p', 'forgeDetailFlavor', tpl.flavor));
    if (owners.length > 0) {
      headInfo.appendChild(
        el(
          'span',
          'forgeDetailOwners',
          `当前佩戴：${owners.map((h) => heroZh(h)).join(' / ')}`,
        ),
      );
    }
    detailHead.append(bigIcon, headInfo);

    const mainEffect = el('div', 'forgeMainEffectBox');
    mainEffect.append(
      el('span', 'forgeSectionLabel', '核心骑战机制'),
      el('p', 'forgeMainEffectText', tpl.describe(selectedItem.rarity)),
    );

    const subsBox = el('div', 'forgeSubsBox');
    const subsHead = el('div', 'forgeSubsHead');
    subsHead.append(
      el('span', 'forgeSectionLabel', `随机手感副词条 (${selectedItem.subStats.length}/${rm.subCount})`),
      el(
        'span',
        'forgeSubsHint',
        rm.subCount >= 2 ? '点右侧锁标可锁定 1 条极品词条' : rm.subCount === 1 ? '可消耗金币+火漆重铸' : '升品至精钢解锁副词条',
      ),
    );
    subsBox.appendChild(subsHead);

    if (selectedItem.subStats.length === 0) {
      subsBox.appendChild(
        el('p', 'forgeNoSubHint', '生铁品质暂无副词条，点击下方「淬火升品」晋升精钢即可解锁首条副词条。'),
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

    // 底部锻造操作区
    const actionDeck = el('div', 'forgeActionDeck');

    const equipBtn = el(
      'button',
      wornHere ? 'forgePrimaryBtn isUnequip' : 'forgePrimaryBtn isEquip',
      wornHere ? `卸下（${heroZh(activeHero)}）` : `⚔ 装备给 ${heroZh(activeHero)}`,
    );
    equipBtn.type = 'button';
    equipBtn.dataset.forgeAction = wornHere ? 'unequip' : 'equip';
    equipBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const res = wornHere
        ? meta.unequipGear(activeHero, selectedItem.slot)
        : meta.equipGear(activeHero, selectedItem.uid);
      showToast(res.message);
      if (res.ok) {
        onChanged();
        onRerender();
      }
    });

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
    actionDeck.append(equipBtn, craftRow);

    rightCol.append(detailHead, mainEffect, subsBox, actionDeck);
  }

  panel.append(leftCol, rightCol);
  body.appendChild(panel);
}

/** 4 槽段位宝箱开箱仪式弹框：展示金币 + 火漆 + 闪耀战具卡，支持一键装备或直达铁匠铺。 */
export function renderChestDropModal(opts: {
  data: ChestDropModalData;
  hero: HeroId;
  onEquipNow: () => void;
  onGoForge: () => void;
  onClose: () => void;
}): HTMLElement {
  const { data, hero } = opts;
  const tpl = GEAR_TEMPLATES[data.gear.templateId];
  const rm = GEAR_RARITY_META[data.gear.rarity];
  const sm = GEAR_SLOT_META[data.gear.slot];

  const backdrop = el('div', 'lobbyChestModalOverlay');
  backdrop.dataset.chestDropModal = '1';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', `${data.chestName}战利品`);

  const card = el('div', `lobbyChestModalCard isRarity-${data.gear.rarity}`);

  const ribbon = el('div', 'lobbyChestModalRibbon', `★ ${data.chestName}开启 ★`);
  const resRow = el('div', 'lobbyChestModalResRow');
  resRow.append(
    el('span', 'lobbyChestModalResPill isGold', `金币 +${data.goldGranted}`),
    el('span', 'lobbyChestModalResPill isWax', `重铸火漆 +${data.waxGranted}`),
  );
  if (data.mountBonus && data.mountBonus.oats > 0) {
    const oatPill = el('span', 'lobbyChestModalResPill isOat');
    oatPill.innerHTML = `${oatBundleSvg(14)}<span>燕麦 +${data.mountBonus.oats}</span>`;
    resRow.appendChild(oatPill);
  }
  if (data.mountBonus && data.mountBonus.catalysts > 0) {
    const catPill = el('span', 'lobbyChestModalResPill isCat');
    catPill.innerHTML = `${catalystHerbSvg(14)}<span>灵犀草 +${data.mountBonus.catalysts}</span>`;
    resRow.appendChild(catPill);
  }

  const gearBox = el('div', `lobbyChestModalGearBox isRarity-${data.gear.rarity}`);
  const iconBox = el('div', `lobbyChestModalIcon isRarity-${data.gear.rarity}`);
  iconBox.innerHTML = gearItemSvg(data.gear.templateId, data.gear.rarity, 48);
  const info = el('div', 'lobbyChestModalGearInfo');
  const titleLine = el('div', 'lobbyChestModalGearTitle');
  titleLine.append(
    el('span', `gearRarityBadge isRarity-${data.gear.rarity}`, rm.label),
    el('strong', '', `${tpl.name}（${sm.label}）`),
  );
  info.append(titleLine, el('p', 'lobbyChestModalGearDesc', tpl.describe(data.gear.rarity)));
  if (data.gear.subStats.length > 0) {
    const subs = el('div', 'lobbyChestModalSubs');
    for (const s of data.gear.subStats) {
      subs.appendChild(el('span', 'resultLootSubTag', formatGearSubStat(s)));
    }
    info.appendChild(subs);
  }
  gearBox.append(iconBox, info);

  let mountStrip: HTMLElement | null = null;
  if (data.mountBonus?.mount) {
    const m = data.mountBonus.mount;
    mountStrip = el('div', 'lobbyChestMountBonus');
    mountStrip.append(
      el('span', `mmMountPip isTier-${m.tier}`, `${MOUNT_TIER_META[m.tier].short}`),
      el('strong', '', `皇家马厩喜获「${mountDisplayTitle(m)}」`),
      el('span', 'lobbyChestMountBonusNote', data.mountBonus.note ?? '已送入牧场'),
    );
  }

  const actions = el('div', 'lobbyChestModalActions');
  const isEq = Boolean(data.equippedToHero);
  const eqBtn = el(
    'button',
    isEq ? 'lobbyChestModalBtn isPrimary isDone' : 'lobbyChestModalBtn isPrimary',
    isEq ? `已装备给 ${heroZh(hero)}` : `⚔ 立即装备给 ${heroZh(hero)}`,
  );
  eqBtn.type = 'button';
  eqBtn.disabled = isEq;
  eqBtn.dataset.chestModalAction = 'equip';
  eqBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    opts.onEquipNow();
  });

  const forgeBtn = el('button', 'lobbyChestModalBtn isSecondary', '⚒ 去铁匠铺');
  forgeBtn.type = 'button';
  forgeBtn.dataset.chestModalAction = 'forge';
  forgeBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    opts.onGoForge();
  });

  const okBtn = el('button', 'lobbyChestModalBtn isGhost', '收下');
  okBtn.type = 'button';
  okBtn.dataset.chestModalAction = 'close';
  okBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    opts.onClose();
  });

  actions.append(eqBtn, forgeBtn, okBtn);
  card.append(ribbon, resRow, gearBox);
  if (mountStrip) {
    card.appendChild(mountStrip);
  }
  card.appendChild(actions);
  backdrop.appendChild(card);

  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) {
      opts.onClose();
    }
  });
  return backdrop;
}
