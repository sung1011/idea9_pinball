import {
  heroPlaystyles,
  roadEnhancementForSkill,
  techBranchSpec,
  techIdsForHero,
} from '../core/hookTech';
import {
  ARMORY_HERO_GOLD_COST,
  isArmoryRecruitHero,
  type MetaStore,
} from '../core/metaSave';
import {
  MOUNT_SPECIES,
  MOUNT_TIER_META,
  mountDisplayTitle,
  type MountTier,
} from '../core/mountStable';
import { campaignChapterForHero, type CampaignChapterId } from '../core/pveTypes';
import { allHeroesRankOrder, milestoneForHeroSkill } from '../core/rankSystem';
import {
  DEFAULT_ROSTER_SKILL_SLOT,
  SKILL_DEMO_CAPTIONS,
} from '../core/skillDemoMeta';
import {
  copyCombatTechs,
  type CombatTechSnapshot,
  type HookTechId,
  type TechBranch,
} from '../core/techIds';
import {
  canonicalToDisplaySlot,
  heroArchetypeOf,
  heroKitProfileOf,
  isHeroPassiveSlot,
} from '../heroes/heroArchetype';
import { heroAvatarUrl, heroStandeeUrl } from '../heroes/heroAvatars';
import { HERO_IDS, heroZh, type HeroId } from '../heroes/heroIds';
import { lobbySkillOverview } from '../heroes/kitLabels';
import { skillIconUrl } from '../heroes/skillIcons';
import type { SkillSlot } from '../input/actionTypes';
import type { LobbySkillDemoBridge } from '../render/skillDemoSandbox';
import {
  HERO_BIO_INTRO,
  HERO_MOUNT_TAG,
  el,
  makeImg,
  makeNewBadge,
  mountSkillIcon,
} from './lobbyIcons';
import { stableHorseshoeSvg } from './mountIcons';

export type KnightsTabState = {
  inspectHero: HeroId;
  inspectSkillSlot: SkillSlot;
  savedScrollTop: number;
};

export type RenderKnightsTabParams = {
  meta: MetaStore;
  stageBody: HTMLElement;
  knightsState: KnightsTabState;
  getHero: () => HeroId;
  skillDemo?: LobbySkillDemoBridge;
  onDeployHeroToPlay: (hero: HeroId) => void;
  onOpenStable?: (hero: HeroId) => void;
  onJumpToCampaignChapter: (chapterId: CampaignChapterId) => void;
  onJumpToRoadMilestone: (milestoneId: string) => void;
  onChanged?: () => void;
  attachBoardCloseBtn: (board: HTMLElement) => void;
  showToast: (msg: string) => void;
  render: () => void;
};

export function renderKnightsTabView(params: RenderKnightsTabParams): void {
  const {
    meta,
    stageBody,
    knightsState,
    getHero,
    skillDemo,
    onDeployHeroToPlay,
    onOpenStable,
    onJumpToCampaignChapter,
    onJumpToRoadMilestone,
    onChanged,
    attachBoardCloseBtn,
    showToast,
    render,
  } = params;

  const inspectHero = knightsState.inspectHero;
  const curHero = getHero();
  const pvpUnlocked = meta.isPvpUnlocked();
  const board = el('div', 'lobbyOakBoard');
  const sheet = el('div', 'lobbyParchmentInner isKnights');

  const rosterCol = el('aside', 'armoryRosterCol');
  rosterCol.appendChild(
    el('div', 'armoryColTitle', `骑士名册 (${meta.unlockedHeroes().length}/${HERO_IDS.length})`),
  );
  const list = el('div', 'armoryRosterList');
  const allOrdered = allHeroesRankOrder();
  const unlockedOrdered = allOrdered.filter((id) => meta.isHeroUnlocked(id));
  const lockedOrdered = allOrdered.filter((id) => !meta.isHeroUnlocked(id));
  // 已解锁骑士置顶（当前出战排在首位），方便英雄扩至 20+ 时一秒直选
  const sortedUnlocked =
    pvpUnlocked && unlockedOrdered.includes(curHero)
      ? [curHero, ...unlockedOrdered.filter((id) => id !== curHero)]
      : unlockedOrdered;

  const appendRosterRow = (id: HeroId): void => {
    const unlocked = meta.isHeroUnlocked(id);
    const heroIsNew = unlocked && meta.isHeroNew(id);
    const armoryRecruit = isArmoryRecruitHero(id);
    const ch = campaignChapterForHero(id);

    const isRowEquipped = unlocked && pvpUnlocked && id === curHero;
    const row = el('div', 'lobbyRosterItem');
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    row.dataset.knightHero = id;
    row.dataset.isNew = heroIsNew ? '1' : '0';
    row.classList.toggle('isSelected', inspectHero === id);
    row.classList.toggle('isEquipped', isRowEquipped);
    row.classList.toggle('isLocked', !unlocked);

    const avatarWrap = el('span', 'armoryAvatarWrap');
    avatarWrap.appendChild(makeImg(heroAvatarUrl(id), 'armoryAvatarImg', heroZh(id)));
    if (heroIsNew) {
      avatarWrap.appendChild(makeNewBadge('isAvatarCorner'));
    }
    const rowMeta = el('span', 'armoryHeroMeta');
    rowMeta.append(
      el('strong', 'armoryHeroName', heroZh(id)),
      el(
        'span',
        'armoryHeroSub',
        isRowEquipped
          ? '当前出战'
          : unlocked
            ? id === 'hook'
              ? '初始骑士'
              : meta.isChapterCleared(ch.id)
                ? `${ch.chapterNum}解锁`
                : armoryRecruit
                  ? '星穹招募'
                  : `${ch.chapterNum}解锁`
            : armoryRecruit
              ? `${ch.chapterNum} / ${ARMORY_HERO_GOLD_COST}金`
              : ch.available
                ? `战役${ch.chapterNum}解锁`
                : `${ch.chapterNum}筹备中`,
      ),
    );
    row.append(avatarWrap, rowMeta);

    if (isRowEquipped) {
      row.appendChild(el('span', 'armoryRowEquippedTag', '出战中'));
    } else if (unlocked && pvpUnlocked) {
      const rowEquipBtn = el('button', 'armoryRowEquipBtn', '出战');
      rowEquipBtn.type = 'button';
      rowEquipBtn.dataset.knightRowEquip = id;
      rowEquipBtn.title = `一键出战【${heroZh(id)}】并返回主大厅`;
      rowEquipBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onDeployHeroToPlay(id);
      });
      row.appendChild(rowEquipBtn);
    }

    const selectRow = (): void => {
      if (unlocked) {
        meta.markHeroSeen(id);
      }
      if (knightsState.inspectHero !== id) {
        knightsState.inspectHero = id;
        knightsState.inspectSkillSlot = DEFAULT_ROSTER_SKILL_SLOT;
      }
      render();
    };
    row.addEventListener('click', (ev) => {
      ev.preventDefault();
      selectRow();
    });
    row.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        selectRow();
      }
    });
    list.appendChild(row);
  };

  for (const id of sortedUnlocked) {
    appendRosterRow(id);
  }
  if (sortedUnlocked.length > 0 && lockedOrdered.length > 0) {
    list.appendChild(
      el('div', 'armoryRosterGroupDivider', `未解锁骑士 (${lockedOrdered.length})`),
    );
  }
  for (const id of lockedOrdered) {
    appendRosterRow(id);
  }
  list.addEventListener(
    'scroll',
    () => {
      knightsState.savedScrollTop = list.scrollTop;
    },
    { passive: true },
  );
  rosterCol.appendChild(list);

  const detailCol = el('section', 'armoryDetailCol');
  const heroUnlocked = meta.isHeroUnlocked(inspectHero);
  const inspectArmoryRecruit = isArmoryRecruitHero(inspectHero);
  const heroCh = campaignChapterForHero(inspectHero);

  const heroBanner = el('div', 'armoryHeroBanner');
  const standeeThumb = makeImg(heroStandeeUrl(inspectHero), 'armoryStandeeImg', heroZh(inspectHero));
  const infoBox = el('div', 'armoryHeroInfo');

  const inspectProfile = heroKitProfileOf(inspectHero);
  const inspectArch = heroArchetypeOf(inspectHero);
  const titleLine = el('div', 'armoryHeroTitleLine');
  titleLine.append(
    el('h3', 'armoryHeroTitle', heroZh(inspectHero)),
    el('span', `armoryArchetypeChip is-${inspectArch.id}`, inspectArch.label),
    el('span', 'armoryHeroMount', HERO_MOUNT_TAG[inspectHero]),
    el(
      'span',
      heroUnlocked ? 'armoryUnlockOrigin isUnlocked' : 'armoryUnlockOrigin isLocked',
      heroUnlocked
        ? inspectHero === 'hook'
          ? '已解锁（初始出战骑士）'
          : meta.isChapterCleared(heroCh.id)
            ? `已解锁（英雄战役 · ${heroCh.chapterNum}通关）`
            : inspectArmoryRecruit
              ? '已解锁（星穹招募骑士）'
              : `已解锁（英雄战役 · ${heroCh.chapterNum}通关）`
        : inspectArmoryRecruit
          ? `未解锁 · 通关${heroCh.chapterNum}「${heroCh.title}」或 ${ARMORY_HERO_GOLD_COST} 金招募`
          : heroCh.available
            ? `未解锁 · 通关英雄战役${heroCh.chapterNum}「${heroCh.title}」解锁`
            : `未解锁 · 英雄战役${heroCh.chapterNum}筹备中`,
    ),
  );
  const chassisStrip = el('div', 'armoryChassisStrip');
  chassisStrip.dataset.heroArchetype = inspectArch.id;
  const makeBar = (label: string, val: number, metaStr: string, cls: string): HTMLElement => {
    const cell = el('div', `armoryChassisBar ${cls}`);
    const head = el('div', 'armoryChassisBarHead');
    head.append(el('span', 'armoryChassisBarLabel', label), el('span', 'armoryChassisBarVal', metaStr));
    const track = el('div', 'armoryChassisTrack');
    const fill = el('span', 'armoryChassisFill');
    fill.style.width = `${val}%`;
    track.appendChild(fill);
    cell.append(head, track);
    return cell;
  };
  chassisStrip.append(
    makeBar('身板', inspectArch.bars.armor, `${inspectArch.maxHp}血`, 'isArmor'),
    makeBar('极速', inspectArch.bars.speed, `${inspectArch.speedCap.toFixed(1)}速`, 'isSpeed'),
    makeBar('灵巧', inspectArch.bars.agility, `${inspectArch.spearCd.toFixed(2)}s枪`, 'isAgility'),
  );
  const traitLine = el(
    'div',
    'armoryTraitLine',
    `被动【${inspectProfile.passive.name}】：${inspectProfile.passive.summary} · ${inspectProfile.spearTrait}`,
  );
  infoBox.append(titleLine, chassisStrip, traitLine, el('p', 'armoryHeroDesc', HERO_BIO_INTRO[inspectHero]));

  const actBox = el('div', 'armoryHeroAct');
  if (heroUnlocked) {
    if (onOpenStable) {
      const effMount = meta.getHeroEffectiveMount(inspectHero);
      const isHybrid = Boolean(
        effMount.mount && MOUNT_SPECIES[effMount.mount.speciesId].isHybrid,
      );
      const mountPillCls = [
        'armoryMountPillBtn',
        effMount.mount
          ? effMount.isBound
            ? 'isBound'
            : 'isResonant'
          : 'isDefault',
        isHybrid ? 'isHybrid' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const mountPillBtn = el('button', mountPillCls);
      mountPillBtn.type = 'button';
      mountPillBtn.dataset.knightOpenStable = inspectHero;
      mountPillBtn.dataset.mountState =
        effMount.mount && effMount.effectiveTier > 0
          ? `${effMount.mount.speciesId}:T${effMount.effectiveTier}${effMount.isBound ? '' : ':res'}`
          : 'default';

      if (effMount.mount && effMount.effectiveTier > 0) {
        const spec = MOUNT_SPECIES[effMount.mount.speciesId];
        const tShort = MOUNT_TIER_META[effMount.effectiveTier as MountTier].short;
        const tierBadge = el(
          'span',
          `armoryMountPillTier isTier-${effMount.effectiveTier}${!effMount.isBound ? ' isResonant' : ''}`,
          effMount.isBound ? (spec.isHybrid ? `${tShort}异` : tShort) : `共${tShort}`,
        );
        const label = el(
          'span',
          'armoryMountPillText',
          effMount.isBound ? spec.shortName.slice(0, 4) : '共鸣伴骑',
        );
        mountPillBtn.append(tierBadge, label, el('span', 'armoryMountPillArrow', '▸'));
        mountPillBtn.title = `${effMount.isBound ? '专属契约坐骑' : '御厩共鸣保底'} [${tShort}] ${mountDisplayTitle({ speciesId: effMount.mount.speciesId, tier: effMount.effectiveTier as MountTier })}\n特技：${spec.traitName} — ${spec.traitSummary}\n点击前往皇家马厩为【${heroZh(inspectHero)}】升阶或换骑`;
      } else {
        const iconSpan = el('span', 'armoryMountPillIcon');
        iconSpan.innerHTML = stableHorseshoeSvg(14);
        mountPillBtn.append(
          iconSpan,
          el('span', 'armoryMountPillText', '马厩换骑'),
          el('span', 'armoryMountPillArrow', '▸'),
        );
        mountPillBtn.title = `当前使用本命战兽 · 点击前往皇家马厩为【${heroZh(inspectHero)}】升阶培养神驹并缔结契约`;
      }

      mountPillBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onOpenStable(inspectHero);
      });
      actBox.appendChild(mountPillBtn);
    }

    const isCur = curHero === inspectHero;
    const btn = el(
      'button',
      isCur ? 'armoryBtn isEquipped' : 'armoryBtn isPrimary',
      isCur ? '当前出战' : '出战此骑士',
    );
    btn.type = 'button';
    btn.dataset.knightAction = 'equip';
    btn.disabled = isCur;
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      onDeployHeroToPlay(inspectHero);
    });
    actBox.appendChild(btn);
  } else if (inspectArmoryRecruit) {
    const curGold = meta.getState().gold;
    const canAfford = curGold >= ARMORY_HERO_GOLD_COST;
    const recruitBtn = el(
      'button',
      canAfford ? 'armoryBtn isGold' : 'armoryBtn isDisabled',
      canAfford
        ? `${ARMORY_HERO_GOLD_COST}金招募`
        : `${curGold}/${ARMORY_HERO_GOLD_COST}金`,
    );
    recruitBtn.type = 'button';
    recruitBtn.dataset.unlockArmoryHero = inspectHero;
    recruitBtn.disabled = !canAfford;
    recruitBtn.title = `消耗 ${ARMORY_HERO_GOLD_COST} 金币提前招募【${heroZh(inspectHero)}】`;
    recruitBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const res = meta.unlockArmoryHero(inspectHero);
      showToast(res.message);
      if (res.ok) {
        onChanged?.();
        render();
      }
    });
    const gotoPveBtn = el(
      'button',
      'armoryBtn isGold',
      `前往${heroCh.chapterNum} →`,
    );
    gotoPveBtn.type = 'button';
    gotoPveBtn.dataset.gotoCampaignChapter = heroCh.id;
    gotoPveBtn.title = `前往英雄战役${heroCh.chapterNum}「${heroCh.title}」免费通关解锁`;
    gotoPveBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      onJumpToCampaignChapter(heroCh.id);
    });
    actBox.append(gotoPveBtn, recruitBtn);
  } else {
    const gotoPveBtn = el(
      'button',
      'armoryBtn isGold',
      heroCh.available ? `前往英雄战役（${heroCh.chapterNum}）→` : `查看战役（${heroCh.chapterNum}）→`,
    );
    gotoPveBtn.type = 'button';
    gotoPveBtn.dataset.gotoCampaignChapter = heroCh.id;
    gotoPveBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      onJumpToCampaignChapter(heroCh.id);
    });
    actBox.appendChild(gotoPveBtn);
  }
  heroBanner.append(standeeThumb, infoBox, actBox);

  // 流派构筑横条：一键切换全技能流派 A / 流派 B，亦可在下方单技能自由混搭
  const heroStyles = heroPlaystyles(inspectHero);
  const heroSlotIds = techIdsForHero(inspectHero);
  const unlockedSlotCount = heroSlotIds.filter((id) => meta.isTechUnlocked(id)).length;
  const styleMode = meta.getHeroStyleMode(inspectHero);

  const styleBar = el('div', 'armoryStyleBar');
  styleBar.dataset.heroStyleBar = inspectHero;
  styleBar.dataset.heroStyleMode = styleMode;
  const styleLabel = el('span', 'armoryStyleBarLabel');
  styleLabel.append(
    el('strong', 'armoryStyleBarTitle', '二选一流派'),
    el('span', 'armoryStyleBarCount', `${unlockedSlotCount}/4`),
  );
  const styleBtns = el('div', 'armoryStyleBarBtns');
  for (const branch of ['a', 'b'] as const) {
    const styleMeta = branch === 'a' ? heroStyles.a : heroStyles.b;
    const isSelected = styleMode === branch;
    const btn = el(
      'button',
      `armoryStylePresetBtn is-branch-${branch}${isSelected ? ' isActive' : ''}`,
    );
    btn.type = 'button';
    btn.dataset.heroStyle = branch;
    btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    btn.title = `${styleMeta.name}（${styleMeta.tag}）：${styleMeta.summary} · 点击一键切为全${styleMeta.name}`;
    btn.append(
      el('span', 'armoryStylePresetBadge', branch.toUpperCase()),
      el('strong', 'armoryStylePresetName', styleMeta.name),
      el('span', 'armoryStylePresetTag', styleMeta.tag),
    );
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const res = meta.setHeroStyle(inspectHero, branch);
      if (res.ok) {
        showToast(`【${heroZh(inspectHero)}】已一键切换为「${styleMeta.name}」（流派 ${branch.toUpperCase()}）`);
        onChanged?.();
        render();
      }
    });
    styleBtns.appendChild(btn);
  }
  if (styleMode === 'mixed') {
    styleBtns.appendChild(el('span', 'armoryStyleMixedChip', '混搭'));
  }
  styleBar.append(styleLabel, styleBtns);

  // 5 技能横向页签（必杀技 -> 常驻被动 -> 技能1 -> 技能2 -> 技能3，默认必杀技）
  const rosterSkillOrder: readonly SkillSlot[] = [
    5,
    inspectProfile.passive.canonicalSlot,
    inspectProfile.activeSlots[0],
    inspectProfile.activeSlots[1],
    inspectProfile.activeSlots[2],
  ];
  const activeSlot: SkillSlot = rosterSkillOrder.includes(knightsState.inspectSkillSlot)
    ? knightsState.inspectSkillSlot
    : DEFAULT_ROSTER_SKILL_SLOT;
  knightsState.inspectSkillSlot = activeSlot;

  const tabsBar = el('div', 'armorySkillTabsBar');
  tabsBar.setAttribute('role', 'tablist');
  tabsBar.setAttribute('aria-label', '骑士技能切换页签');

  const tabSlotTag = (slotNum: SkillSlot): string => {
    if (slotNum === 5) {
      return '必杀技';
    }
    if (isHeroPassiveSlot(inspectHero, slotNum)) {
      return '常驻被动';
    }
    const disp = canonicalToDisplaySlot(inspectHero, slotNum);
    return `技能${disp}`;
  };

  for (const slotNum of rosterSkillOrder) {
    const ov = lobbySkillOverview(inspectHero, slotNum);
    const slotDef = slotNum <= 4 ? roadEnhancementForSkill(inspectHero, slotNum) : undefined;
    const isSelected = slotNum === activeSlot;
    const isPassiveTab = isHeroPassiveSlot(inspectHero, slotNum);
    const techEnhanced = Boolean(
      slotDef && meta.isTechUnlocked(slotDef.id) && meta.isTechEnabled(slotDef.id),
    );
    const slotBranch = slotDef ? meta.getTechBranch(slotDef.id) : null;

    const tabBtn = el(
      'button',
      [
        'armorySkillTabBtn',
        slotNum === 5 ? 'isUltTab' : '',
        isPassiveTab ? 'isPassiveTab' : '',
        isSelected ? 'isActive' : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    tabBtn.type = 'button';
    tabBtn.setAttribute('role', 'tab');
    tabBtn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    tabBtn.dataset.armorySkillSlot = String(slotNum);

    const tabIconWrap = el('span', 'armorySkillTabIconWrap');
    mountSkillIcon(
      tabIconWrap,
      skillIconUrl(inspectHero, slotNum),
      'armorySkillTabIcon',
      inspectHero,
      slotNum,
      ov.name,
    );
    if (techEnhanced && slotBranch) {
      tabIconWrap.appendChild(
        el('span', `armorySkillTabStar is-branch-${slotBranch}`, slotBranch.toUpperCase()),
      );
    }

    const tabTextCol = el('span', 'armorySkillTabText');
    tabTextCol.append(
      el('span', 'armorySkillTabKind', tabSlotTag(slotNum)),
      el('strong', 'armorySkillTabName', ov.name),
    );

    tabBtn.append(tabIconWrap, tabTextCol);
    tabBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (knightsState.inspectSkillSlot !== slotNum) {
        knightsState.inspectSkillSlot = slotNum;
        render();
      } else {
        skillDemo?.replay();
      }
    });
    tabsBar.appendChild(tabBtn);
  }

  const activeOv = lobbySkillOverview(inspectHero, activeSlot);
  const activeDef = activeSlot <= 4 ? roadEnhancementForSkill(inspectHero, activeSlot) : undefined;
  const activeMile = milestoneForHeroSkill(inspectHero, activeSlot);
  const demoCaption = SKILL_DEMO_CAPTIONS[inspectHero][activeSlot];
  const activeUnlocked = Boolean(activeDef && meta.isTechUnlocked(activeDef.id));
  const activeEnabled = Boolean(activeDef && meta.isTechEnabled(activeDef.id));
  const activeEnhanced = activeUnlocked && activeEnabled;
  const activeBranch: TechBranch = activeDef ? meta.getTechBranch(activeDef.id) : 'a';
  const activeBranchSpec = activeDef ? techBranchSpec(activeDef.id, activeBranch) : null;

  const buildPreviewTechs = (): CombatTechSnapshot => {
    const snap = copyCombatTechs(meta.combatTechSnapshot());
    if (activeDef) {
      const slots = { ...(snap.slots ?? {}), [activeDef.id]: activeBranch };
      snap.slots = slots;
      const setLegacy = (id: HookTechId, b: TechBranch): void => {
        const isA = b === 'a';
        if (id === 'hookPull') snap.pull = isA;
        else if (id === 'hookStab') snap.stab = isA;
        else if (id === 'hookShove') snap.shove = isA;
        else if (id === 'hookBrake') snap.brake = isA;
        else if (id === 'ringGlow') snap.ringGlow = isA;
        else if (id === 'nailArmor') snap.nailArmor = isA;
        else if (id === 'chainShield') snap.chainShield = isA;
        else if (id === 'arcStep') snap.arcStep = isA;
        else if (id === 'wellBlast') snap.wellBlast = isA;
        else if (id === 'mirrorReflect') snap.mirrorReflect = isA;
        else if (id === 'quakeLeap') snap.quakeLeap = isA;
        else if (id === 'galeBlade') snap.galeBlade = isA;
      };
      setLegacy(activeDef.id, activeBranch);
    }
    return snap;
  };
  const previewTechs = buildPreviewTechs();

  const tabPanel = el(
    'div',
    activeSlot === 5 ? 'armorySkillTabPanel isUlt' : 'armorySkillTabPanel',
  );
  tabPanel.setAttribute('role', 'tabpanel');
  tabPanel.dataset.activeSkillSlot = String(activeSlot);

  // 左栏：基础技能描述 + 解锁/开关条 + 「二选一流派」A/B 双卡片
  const descPane = el('div', 'armorySkillDescPane');
  const headRow = el('div', 'armorySkillDetailHead');
  const bigIconBox = el('span', 'armoryTechIconFrame isLarge');
  mountSkillIcon(
    bigIconBox,
    skillIconUrl(inspectHero, activeSlot),
    'armoryTechIcon',
    inspectHero,
    activeSlot,
    activeOv.name,
  );
  const headLine = el('div', 'armorySkillHeadLine');
  headLine.append(
    el('strong', 'armoryTechName isLarge', activeOv.name),
    el('span', 'armorySkillSlotBadge', tabSlotTag(activeSlot)),
    el('span', 'armorySkillCdBadge', activeOv.metaTag),
  );
  headRow.append(bigIconBox, headLine);

  const descText = el('p', 'armorySkillBaseDesc isPanelDesc', activeOv.desc);
  descPane.append(headRow, descText);

  if (activeDef) {
    if (activeMile && activeDef.source === 'road') {
      const unlocked = activeUnlocked;
      const enabled = activeEnabled;
      const reached = meta.isMilestoneReached(activeMile.id);
      const affordable = meta.isMilestoneAffordable(activeMile.id);
      const claimable = reached && !unlocked && affordable;
      const cannotUnlock = reached && !unlocked && !affordable;
      const stateKey: 'unlocked' | 'claimable' | 'cannot' | 'locked' = unlocked
        ? 'unlocked'
        : claimable
          ? 'claimable'
          : cannotUnlock
            ? 'cannot'
            : 'locked';

      const statusText =
        stateKey === 'unlocked'
          ? enabled
            ? '已解锁'
            : '已解锁(已暂停)'
          : stateKey === 'claimable'
            ? '可解锁'
            : stateKey === 'cannot'
              ? '不可解锁'
              : '未解锁';

      const roadRow = el('div', 'armoryRoadActionRow');
      const jumpBtn = el('button', `armoryRoadJumpBtn is-state-${stateKey}`);
      jumpBtn.type = 'button';
      jumpBtn.dataset.gotoRoadMilestone = activeMile.id;
      jumpBtn.dataset.upgradeState = stateKey;
      jumpBtn.classList.toggle('isUnlocked', unlocked && enabled);
      jumpBtn.classList.toggle('isClaimable', claimable);
      jumpBtn.classList.toggle('isCannotUnlock', cannotUnlock);
      jumpBtn.classList.toggle('isLocked', stateKey === 'locked');
      jumpBtn.title = '点击跳转到荣耀大道对应强化位置并查看详细描述';

      const jumpTop = el('span', 'armoryRoadJumpHead');
      jumpTop.append(
        el('strong', 'armoryRoadJumpTitle', `★ 荣耀大道：${activeMile.title}`),
        el(
          'span',
          `armoryRoadJumpStatus is-state-${stateKey}`,
          `${activeMile.trophies}杯/${activeMile.goldCost}金 · ${statusText}`,
        ),
        el('span', 'armoryRoadJumpArrow', '前往 →'),
      );
      jumpBtn.appendChild(jumpTop);
      jumpBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onJumpToRoadMilestone(activeMile.id);
      });
      roadRow.appendChild(jumpBtn);

      if (unlocked) {
        const toggleBtn = el(
          'button',
          enabled ? 'armoryToggleTechBtn isEnabled' : 'armoryToggleTechBtn isPaused',
          enabled ? '启用中' : '已暂停',
        );
        toggleBtn.type = 'button';
        toggleBtn.dataset.toggleTech = activeDef.id;
        toggleBtn.title = enabled ? '点击暂时停用该技能强化' : '点击重新启用该技能强化';
        toggleBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const res = meta.toggleTech(activeDef.id);
          showToast(res.message);
          if (res.ok) {
            onChanged?.();
            render();
          }
        });
        roadRow.appendChild(toggleBtn);
      }
      descPane.appendChild(roadRow);
    } else {
      const curGold = meta.getState().gold;
      const canAfford = curGold >= activeDef.goldCost;
      const strip = el(
        'div',
        activeUnlocked
          ? 'armoryUnlockStrip isUnlocked'
          : heroUnlocked && canAfford
            ? 'armoryUnlockStrip isClaimable'
            : 'armoryUnlockStrip isLocked',
      );
      strip.dataset.armorySlotTech = activeDef.id;
      strip.dataset.upgradeState = activeUnlocked
        ? 'unlocked'
        : !heroUnlocked
          ? 'locked'
          : canAfford
            ? 'claimable'
            : 'cannot';

      if (activeUnlocked) {
        strip.appendChild(
          el('span', 'armoryUnlockStripText', '★ 骑士名册双派已解锁 · 自由切换无损耗'),
        );
        const toggleBtn = el(
          'button',
          activeEnabled ? 'armoryToggleTechBtn isEnabled' : 'armoryToggleTechBtn isPaused',
          activeEnabled ? '启用中' : '已暂停',
        );
        toggleBtn.type = 'button';
        toggleBtn.dataset.toggleTech = activeDef.id;
        toggleBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const res = meta.toggleTech(activeDef.id);
          showToast(res.message);
          if (res.ok) {
            onChanged?.();
            render();
          }
        });
        strip.appendChild(toggleBtn);
      } else {
        strip.appendChild(
          el(
            'span',
            'armoryUnlockStripText',
            `★ 骑士名册双派强化 · ${activeDef.goldCost} 金解锁`,
          ),
        );
        const unlockBtn = el(
          'button',
          heroUnlocked && canAfford ? 'armoryUnlockGoldBtn isReady' : 'armoryUnlockGoldBtn isDisabled',
          !heroUnlocked
            ? `需先解锁${heroZh(inspectHero)}`
            : canAfford
              ? `消耗 ${activeDef.goldCost} 金解锁`
              : `金币不足 (${curGold}/${activeDef.goldCost})`,
        );
        unlockBtn.type = 'button';
        unlockBtn.dataset.unlockArmoryTech = activeDef.id;
        unlockBtn.disabled = !heroUnlocked || !canAfford;
        unlockBtn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          const res = meta.unlockArmoryTech(activeDef.id);
          showToast(res.message);
          if (res.ok) {
            onChanged?.();
            render();
          }
        });
        strip.appendChild(unlockBtn);
      }
      descPane.appendChild(strip);
    }

    // 二选一流派 A/B 卡片
    const branchGrid = el('div', 'armoryBranchGrid');
    branchGrid.dataset.branchGridTech = activeDef.id;
    for (const b of ['a', 'b'] as const) {
      const spec = techBranchSpec(activeDef.id, b);
      const isPicked = activeBranch === b;
      const isLive = activeEnhanced && isPicked;
      const card = el(
        'button',
        [
          'armoryBranchCard',
          `is-branch-${b}`,
          isPicked ? 'isSelected' : '',
          isLive ? 'isLive' : '',
          !activeUnlocked ? 'isLockedPreview' : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      card.type = 'button';
      card.dataset.pickTechBranch = b;
      card.dataset.techId = activeDef.id;
      card.setAttribute('aria-pressed', isPicked ? 'true' : 'false');

      const cardHead = el('span', 'armoryBranchCardHead');
      cardHead.append(
        el('span', `armoryBranchBadge is-branch-${b}`, b.toUpperCase()),
        el('strong', 'armoryBranchName', spec.name),
        el(
          'span',
          'armoryBranchStatePill',
          isLive ? '生效中' : isPicked ? (activeUnlocked ? '已选(暂停)' : '预览中') : '切换',
        ),
      );
      const cardTag = el('span', 'armoryBranchArchTag', spec.tag);
      const cardDesc = el('span', 'armoryBranchEffect', spec.effect);
      card.append(cardHead, cardTag, cardDesc);

      card.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const res = meta.setTechBranch(activeDef.id, b);
        if (res.ok) {
          if (!activeUnlocked) {
            showToast(`预选「${spec.name}」· 解锁后即生效（右侧靶场已实时演示）`);
          } else {
            showToast(`【${activeDef.name}】切换为流派 ${b.toUpperCase()}「${spec.name}」`);
          }
          onChanged?.();
          render();
        }
      });
      branchGrid.appendChild(card);
    }
    descPane.appendChild(branchGrid);
  } else {
    const ultHint = el(
      'div',
      'armoryUltEnergyNote',
      '★ 必杀充能：随时间自动充能，对敌造成伤害或治疗友军可加速积满 100 能量释放',
    );
    descPane.appendChild(ultHint);
  }

  // 右栏：微缩静音靶场真实释放演示视窗
  const demoPane = el('div', 'armorySkillDemoPane');
  const demoViewport = el('div', 'armoryDemoViewport');
  demoViewport.dataset.demoHero = inspectHero;
  demoViewport.dataset.demoSlot = String(activeSlot);
  if (activeDef) {
    demoViewport.dataset.demoBranch = activeBranch;
  }

  const demoCanvas = document.createElement('canvas');
  demoCanvas.className = 'armoryDemoCanvas';
  demoCanvas.setAttribute('aria-label', `${heroZh(inspectHero)} · ${activeOv.name} 实时释放演示`);

  const topHud = el('div', 'armoryDemoTopHud');
  const liveBadgeText = activeBranchSpec
    ? activeEnhanced
      ? `● 实演 · ${activeBranchSpec.name} [${activeBranch.toUpperCase()}]`
      : `● 预览 · ${activeBranchSpec.name} [${activeBranch.toUpperCase()}]`
    : '● 实时释放演示';
  const liveBadge = el(
    'span',
    activeEnhanced ? 'armoryDemoLiveBadge isEnhanced' : 'armoryDemoLiveBadge',
    liveBadgeText,
  );
  const replayBtn = el('button', 'armoryDemoReplayBtn', '↻ 重播');
  replayBtn.type = 'button';
  replayBtn.dataset.demoAction = 'replay';
  replayBtn.title = '重新从头播放本次技能释放';
  replayBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    skillDemo?.replay(previewTechs);
  });
  topHud.append(liveBadge, replayBtn);

  const captionBar = el('div', 'armoryDemoCaption', demoCaption);
  demoViewport.append(demoCanvas, topHud, captionBar);
  demoPane.appendChild(demoViewport);

  tabPanel.append(descPane, demoPane);
  detailCol.append(heroBanner, styleBar, tabsBar, tabPanel);
  sheet.append(rosterCol, detailCol);
  board.appendChild(sheet);
  attachBoardCloseBtn(board);
  stageBody.appendChild(board);
  list.scrollTop = knightsState.savedScrollTop;

  skillDemo?.mount(demoCanvas, inspectHero, activeSlot, previewTechs);
}
