import { heroZh, type HeroId } from '../heroes/heroIds';
import {
  GEAR_RARITY_META,
  GEAR_SLOT_META,
  GEAR_TEMPLATES,
  LANCE_ENGRAVINGS,
  crestAttuneLevelOf,
  formatGearSubStat,
  lanceMasterySnapshotOf,
  type GearSlot,
  type OwnedGearItem,
} from '../core/knightGear';
import type { MetaStore, MountDropBonus } from '../core/metaSave';
import {
  MOUNT_SPECIES,
  MOUNT_TIER_META,
  STABLE_GRID_SIZE,
  compileMountModifiers,
  describeMountHandling,
  mountDisplayTitle,
  type MountTier,
} from '../core/mountStable';
import { gearItemSvg, gearSlotSvg } from './gearIcons';
import {
  catalystHerbSvg,
  createMountVisualBadge,
  oatBundleSvg,
  stableHorseshoeSvg,
} from './mountIcons';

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

/** 主界面出战骑士立绘旁：三柱战备竖列（枪锋·熟练铭刻 / 坐骑马具·马厩合成 / 圣徽·双印共鸣）。 */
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
  const crestSub = opts.meta.getHeroCrestSub(opts.hero);
  const crestRes = opts.meta.getHeroCrestResonance(opts.hero);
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
        ? `lobbyGearSlotBtnA isFilled isRarity-${item.rarity}${slot === 'crest' && crestRes.setId ? ' isResonanceLit' : ''}`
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
      let pipLabel = rm.short;
      let extraTooltip = '';
      if (slot === 'lance') {
        const snap = lanceMasterySnapshotOf(item);
        pipLabel = snap.level > 1 ? `L${snap.level}` : rm.short;
        const engDef = item.engravingId ? LANCE_ENGRAVINGS[item.engravingId] : null;
        extraTooltip = `\n百炼熟练：Lv.${snap.level}「${snap.title}」${engDef ? ` · 铭刻：${engDef.icon}${engDef.name}` : ''}`;
      } else if (slot === 'crest') {
        const att = crestAttuneLevelOf(item);
        pipLabel = crestRes.setId ? '双印' : att > 0 ? `+${att}` : rm.short;
        const subLine = crestSub
          ? `\n辅共鸣：${GEAR_TEMPLATES[crestSub.templateId].name} · 【${crestRes.setName}】`
          : '\n辅共鸣：未装配（前往圣印祭坛装配第 2 枚圣徽激活套装）';
        const harmLine = crestRes.mountHarmonyActive ? `\n三柱共振：✓ ${crestRes.mountHarmonyName}` : '';
        extraTooltip = `${att > 0 ? `\n圣印注灵：+${att}` : ''}${subLine}${harmLine}`;
      }
      const rDot = el('span', `lobbyGearRarityPip isRarity-${item.rarity}`, pipLabel);
      btn.append(icon, name, rDot);
      const subText = item.subStats.length > 0 ? ` · ${item.subStats.map(formatGearSubStat).join(' / ')}` : '';
      btn.title = `[${rm.label}] ${tpl.name}（${sm.label}）\n${tpl.describe(item.rarity)}${extraTooltip}${subText}\n点击前往铁匠铺培养或更换`;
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
