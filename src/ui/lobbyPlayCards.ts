import { heroZh, type HeroId } from '../heroes/heroIds';
import {
  CREST_CORES,
  sigilDisplayName,
  type AstrolabeDropBonus,
} from '../core/crestAstrolabe';
import {
  GEAR_RARITY_META,
  GEAR_SLOT_META,
  GEAR_TEMPLATES,
  LANCE_ENGRAVINGS,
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
import {
  astrolabeStarSvg,
  crestCoreSvg,
  gearItemSvg,
  gearSlotSvg,
  stardustIconSvg,
} from './gearIcons';
import {
  catalystHerbSvg,
  createMountVisualBadge,
  oatBundleSvg,
} from './mountIcons';

export type ChestDropModalData = {
  chestName: string;
  goldGranted: number;
  waxGranted: number;
  gear: OwnedGearItem;
  equippedToHero?: HeroId;
  mountBonus?: MountDropBonus;
  astrolabeBonus?: AstrolabeDropBonus;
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

/** 主界面出战骑士立绘旁：三柱战备竖列（枪锋·铁匠铺 / 坐骑马具·皇家马厩 / 圣徽·圣印星盘）。 */
export function renderPlayGearRack(opts: {
  meta: MetaStore;
  hero: HeroId;
  showMountAlert?: boolean;
  onOpenForge: (slot: GearSlot) => void;
  onOpenStable: () => void;
  onOpenAstrolabe: () => void;
}): HTMLElement {
  const rack = el('aside', 'lobbyGearRackA');
  rack.setAttribute('aria-label', `${heroZh(opts.hero)}战备三柱（枪锋 / 坐骑马具 / 圣徽星盘）`);
  const state = opts.meta.getState();
  const equipped = opts.meta.getHeroGear(opts.hero);
  const effMount = opts.meta.getHeroEffectiveMount(opts.hero);
  const astroEval = opts.meta.getHeroAstrolabeEval(opts.hero);
  const ownedCount = state.gearInventory.length;
  const equippedCount =
    (equipped.lance ? 1 : 0) + (effMount.mount ? 1 : 0) + (astroEval.core ? 1 : 0);

  const cap = el('div', 'lobbyGearRackCapA', `战备 ${equippedCount}/3`);
  rack.appendChild(cap);

  // 上槽：枪锋（铁匠铺）
  const lanceItem = equipped.lance;
  const sm = GEAR_SLOT_META.lance;
  const lanceBtn = el(
    'button',
    lanceItem ? `lobbyGearSlotBtnA isFilled isRarity-${lanceItem.rarity}` : 'lobbyGearSlotBtnA isEmpty',
  );
  lanceBtn.type = 'button';
  lanceBtn.dataset.lobbyGearSlot = 'lance';
  lanceBtn.dataset.filled = lanceItem ? '1' : '0';

  if (lanceItem) {
    const tpl = GEAR_TEMPLATES[lanceItem.templateId];
    const rm = GEAR_RARITY_META[lanceItem.rarity];
    const icon = el('span', 'lobbyGearSlotIconA');
    icon.innerHTML = gearItemSvg(lanceItem.templateId, lanceItem.rarity, 28);
    const name = el('span', 'lobbyGearSlotNameA', tpl.name.slice(0, 4));
    const snap = lanceMasterySnapshotOf(lanceItem);
    const pipLabel = snap.level > 1 ? `L${snap.level}` : rm.short;
    const engDef = lanceItem.engravingId ? LANCE_ENGRAVINGS[lanceItem.engravingId] : null;
    const extraTooltip = `\n百炼熟练：Lv.${snap.level}「${snap.title}」${engDef ? ` · 铭刻：${engDef.icon}${engDef.name}` : ''}`;
    const rDot = el('span', `lobbyGearRarityPip isRarity-${lanceItem.rarity}`, pipLabel);
    lanceBtn.append(icon, name, rDot);
    const subText =
      lanceItem.subStats.length > 0 ? ` · ${lanceItem.subStats.map(formatGearSubStat).join(' / ')}` : '';
    lanceBtn.title = `[${rm.label}] ${tpl.name}（${sm.label}）\n${tpl.describe(lanceItem.rarity)}${extraTooltip}${subText}\n点击前往皇家铁匠铺锻造或更换`;
  } else {
    const icon = el('span', 'lobbyGearSlotIconA isMuted');
    icon.innerHTML = gearSlotSvg('lance', 20);
    const label = el('span', 'lobbyGearSlotNameA isMuted', sm.label);
    const hasLance = ownedCount > 0;
    lanceBtn.append(icon, label);
    if (hasLance) {
      lanceBtn.appendChild(el('span', 'lobbyGearCanEquipDot', '+'));
    }
    lanceBtn.title = hasLance
      ? '枪锋空位（铁匠铺有可装备枪锋，点击装配）'
      : '枪锋空位 · 对战翻牌或开箱掉落枪锋后可装配';
  }
  lanceBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    opts.onOpenForge('lance');
  });

  // 中槽：坐骑·马具（皇家马厩）
  const grazing = opts.meta.getStableGrazingPending();
  const mergePairs = opts.meta.mergeableMountPairCount();
  const codexClaimable = opts.meta.claimableMountCodexCount();
  const freeLeft = opts.meta.remainingDailyFreeMountSummons();
  const mountAlertTag =
    codexClaimable > 0
      ? '赏'
      : freeLeft > 0
        ? '免'
        : grazing.gold >= 16
          ? '金'
          : mergePairs > 0
            ? '升'
            : '';
  const mountStatusParts: string[] = [];
  if (codexClaimable > 0) mountStatusParts.push(`图鉴奖励 ×${codexClaimable}`);
  if (freeLeft > 0) mountStatusParts.push(`免费召驹 ×${freeLeft}`);
  if (grazing.gold >= 16) mountStatusParts.push(`放牧可收 +${grazing.gold}金`);
  if (mergePairs > 0) mountStatusParts.push(`牧场可升阶 ×${mergePairs}`);
  mountStatusParts.push(`牧场 ${state.stableMounts.length}/${STABLE_GRID_SIZE}`);

  const isHybridMount = Boolean(
    effMount.mount && MOUNT_SPECIES[effMount.mount.speciesId].isHybrid,
  );
  const mountBtn = el(
    'button',
    effMount.mount
      ? `lobbyGearSlotBtnA isFilled isMountSlot isTier-${effMount.effectiveTier}${isHybridMount ? ' isHybrid' : ''}${effMount.isResonant && !effMount.isBound ? ' isResonant' : ''}`
      : 'lobbyGearSlotBtnA isEmpty isMountSlot',
  );
  mountBtn.type = 'button';
  mountBtn.dataset.lobbyGearSlot = 'mount';
  mountBtn.dataset.lobbyMountEntry = '1';
  mountBtn.dataset.filled = effMount.mount ? '1' : '0';
  mountBtn.dataset.equippedMount =
    effMount.mount && effMount.effectiveTier > 0
      ? `${effMount.mount.speciesId}:T${effMount.effectiveTier}${effMount.isBound ? '' : ':res'}`
      : 'default';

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
    const rDot = el(
      'span',
      `lobbyMountTierPip isRackPip isTier-${effMount.effectiveTier}${!effMount.isBound ? ' isResonant' : ''}`,
      pipText,
    );
    mountBtn.append(icon, name, rDot);
    const handlingText = describeMountHandling(mods).join('；');
    mountBtn.title = `${effMount.isBound ? '专属契约坐骑' : '御厩共鸣保底'} [${tShort}] ${mountDisplayTitle({ speciesId: m.speciesId, tier: effMount.effectiveTier as MountTier })}\n血脉特技：${spec.traitName} — ${spec.traitSummary}\n马具手感：${handlingText}\n皇家马厩：${mountStatusParts.join(' · ')}\n点击前往皇家马厩升阶或杂交培养`;
  } else {
    const icon = el('span', 'lobbyGearSlotIconA isMuted');
    icon.innerHTML = gearSlotSvg('saddle', 20);
    const label = el('span', 'lobbyGearSlotNameA isMuted', '坐骑马具');
    mountBtn.append(icon, label);
    if (state.stableMounts.length > 0) {
      mountBtn.appendChild(el('span', 'lobbyGearCanEquipDot', '+'));
    }
    mountBtn.title = `坐骑马具空位 · 皇家马厩：${mountStatusParts.join(' · ')}\n点击进入皇家马厩升阶或杂交培养神驹并缔结专属契约！`;
  }

  if ((opts.showMountAlert ?? true) && mountAlertTag) {
    mountBtn.dataset.mountAlert = mountAlertTag;
    mountBtn.appendChild(el('span', 'lobbyGearMountAlertDot', mountAlertTag));
  }

  mountBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    opts.onOpenStable();
  });

  // 下槽：圣徽·星盘（独立入口直达「圣印星盘」）
  const hasResLit =
    astroEval.triadArcs.length > 0 ||
    astroEval.pointerMatched ||
    astroEval.diagonalChords.length > 0;
  const condensable = opts.meta.condensableSigilCount();
  const unseenAstro = opts.meta.unseenAstrolabeCount();
  const astroAlertTag = condensable > 0 ? '合' : unseenAstro > 0 ? '新' : '';

  const crestBtn = el(
    'button',
    astroEval.core
      ? `lobbyGearSlotBtnA isFilled isAstrolabeSlot${hasResLit ? ' isResonanceLit' : ''}`
      : 'lobbyGearSlotBtnA isEmpty isAstrolabeSlot',
  );
  crestBtn.type = 'button';
  crestBtn.dataset.lobbyGearSlot = 'crest';
  crestBtn.dataset.lobbyAstrolabeEntry = '1';
  crestBtn.dataset.filled = astroEval.core ? '1' : '0';

  if (astroEval.core) {
    const icon = el('span', 'lobbyGearSlotIconA');
    icon.innerHTML = crestCoreSvg(astroEval.core.id, 28);
    const name = el('span', 'lobbyGearSlotNameA', astroEval.core.name.slice(0, 4));
    const pipText =
      astroEval.triadArcs.length > 0
        ? '圣阵'
        : astroEval.pointerMatched
          ? '×1.5'
          : astroEval.diagonalChords.length > 0
            ? '星弦'
            : '星盘';
    const rDot = el('span', 'lobbyGearRarityPip isRarity-gilded', pipText);
    crestBtn.append(icon, name, rDot);
    const slottedCount = astroEval.slotted.filter(Boolean).length;
    crestBtn.title = `圣印星盘 · 中央徽核【${astroEval.core.name}】\n${astroEval.core.describe(astroEval.coreMul)}\n已镶嵌铭石 ${slottedCount}/${state.astrolabeUnlockedSlots} · 星盘共鸣 ${astroEval.score} · 星尘 ${state.astrolabeStardust}\n点击进入「圣印星盘」嵌纹与旋转校准`;
  } else {
    const icon = el('span', 'lobbyGearSlotIconA isMuted');
    icon.innerHTML = astrolabeStarSvg(22);
    const label = el('span', 'lobbyGearSlotNameA isMuted', '圣印星盘');
    crestBtn.append(icon, label);
    if (state.astrolabeCores.length > 0) {
      crestBtn.appendChild(el('span', 'lobbyGearCanEquipDot', '+'));
    }
    crestBtn.title = `圣印星盘未装配 · 已解锁 ${state.astrolabeCores.length} 款圣徽核、库存 ${state.astrolabeSigils.length} 颗星纹铭石\n点击开启六芒嵌纹法阵！`;
  }

  if (astroAlertTag) {
    crestBtn.appendChild(el('span', 'lobbyGearMountAlertDot', astroAlertTag));
  }

  crestBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    opts.onOpenAstrolabe();
  });

  rack.append(lanceBtn, mountBtn, crestBtn);
  return rack;
}

/** 4 槽段位宝箱开箱仪式弹框：展示金币 + 火漆 + 枪锋 + 皇家马厩 + 圣印星盘全三柱收获。 */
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
  if (data.astrolabeBonus && data.astrolabeBonus.stardust > 0) {
    const dustPill = el('span', 'lobbyChestModalResPill isDust');
    dustPill.innerHTML = `${stardustIconSvg(14)}<span>星尘 +${data.astrolabeBonus.stardust}</span>`;
    resRow.appendChild(dustPill);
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

  let astroStrip: HTMLElement | null = null;
  if (data.astrolabeBonus && (data.astrolabeBonus.sigil || data.astrolabeBonus.unlockedCore)) {
    const ab = data.astrolabeBonus;
    astroStrip = el('div', 'lobbyChestMountBonus');
    const summaryParts: string[] = [];
    if (ab.unlockedCore) {
      summaryParts.push(`解锁徽核「${CREST_CORES[ab.unlockedCore].name}」`);
    }
    if (ab.sigil) {
      summaryParts.push(`获「${sigilDisplayName(ab.sigil)}」`);
    }
    astroStrip.append(
      el('span', 'mmMountPip isTier-4', '星盘'),
      el('strong', '', summaryParts.join(' · ')),
      el('span', 'lobbyChestMountBonusNote', '已送入圣印星盘'),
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
  if (astroStrip) {
    card.appendChild(astroStrip);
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
