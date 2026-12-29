import { heroAvatarUrl } from '../heroes/heroAvatars';
import { heroZh, type HeroId } from '../heroes/heroIds';
import {
  ASTROLABE_SCHOOLS,
  ASTROLABE_SLOT_COUNT,
  ASTROLABE_SLOT_UNLOCK_COSTS,
  CREST_CORE_IDS,
  CREST_CORES,
  SIGIL_SALVAGE_STARDUST,
  SIGIL_TEMPLATES,
  SIGIL_TIER_ROMAN,
  compileAstrolabeModifiers,
  findCondensableSigilGroups,
  sigilDisplayName,
  sigilStatText,
  type AstrolabeSchoolId,
} from '../core/crestAstrolabe';
import type { MetaStore } from '../core/metaSave';
import { MOUNT_SPECIES, MOUNT_TIER_META, type MountTier } from '../core/mountStable';
import { astrolabeStarSvg, crestCoreGlyph, crestCoreSvg, stardustIconSvg } from './gearIcons';

export type AstrolabeTabState = {
  hero: HeroId;
  selectedSlot: number;
  filterSchool: AstrolabeSchoolId | 'all';
  salvageMode: boolean;
  prevWheelStepByHero: Partial<Record<HeroId, number>>;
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

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

const CX = 200;
const CY = 200;
const R_SOCKET = 132;
const SLOT_COORDS = Array.from({ length: ASTROLABE_SLOT_COUNT }, (_, i) => {
  const rad = ((-90 + i * 60) * Math.PI) / 180;
  return { x: CX + R_SOCKET * Math.cos(rad), y: CY + R_SOCKET * Math.sin(rad) };
});

const LINEAGE_ICON: Record<string, string> = {
  ember: '🔥',
  iron: '🛡️',
  gale: '🌪️',
  frost: '❄️',
};

/**
 * 王庭圣印星盘（圣徽独立二级页签）：
 * - 5 款永久中央圣徽核（无随机洗词条、零火漆消耗）
 * - 6 孔六芒星盘空间镶嵌：相邻同色光弧 / 三连同色圣阵（放大主徽核 ×1.25~1.35）/ 对角异色星弦（跨派协鸣）
 * - 免费顺/逆时针 60° 旋转外圈，对齐 12 点钟「坐骑血统指针」触发顶孔 ×1.5 与三柱血脉共振
 * - 三合一凝练升阶（I→II→III）+ 星尘解封孔位 #5/#6
 */
export function renderAstrolabeTab(opts: {
  body: HTMLElement;
  meta: MetaStore;
  astrolabeState: AstrolabeTabState;
  showToast: (msg: string) => void;
  onChanged: () => void;
  onRerender: () => void;
  onSwitchHero?: (hero: HeroId) => void;
  onOpenForge?: () => void;
  onOpenStable?: () => void;
}): void {
  const { body, meta, astrolabeState, showToast, onChanged, onRerender } = opts;
  const state = meta.getState();
  const unlockedHeroes = meta.unlockedHeroes();
  if (!unlockedHeroes.includes(astrolabeState.hero)) {
    astrolabeState.hero = unlockedHeroes[0] ?? 'hook';
  }
  const activeHero = astrolabeState.hero;
  const loadout = meta.getHeroAstrolabe(activeHero);
  const evalRes = meta.getHeroAstrolabeEval(activeHero);
  const astroMods = compileAstrolabeModifiers(evalRes, meta.currentArena().index);
  const effMount = meta.getHeroEffectiveMount(activeHero);
  const condensableGroups = findCondensableSigilGroups(state.astrolabeSigils);

  if (
    astrolabeState.selectedSlot < 0 ||
    astrolabeState.selectedSlot >= ASTROLABE_SLOT_COUNT
  ) {
    astrolabeState.selectedSlot = 0;
  }

  const prevStep = astrolabeState.prevWheelStepByHero[activeHero] ?? loadout.wheelStep;
  astrolabeState.prevWheelStepByHero[activeHero] = loadout.wheelStep;

  const panel = el('div', 'astroWorkspace');
  panel.dataset.astrolabeTab = '1';

  // ==================== 左列：骑士与坐骑联动栏 + 六芒星盘画布 + 5 款圣徽核切换 ====================
  const leftCol = el('section', 'astroLeftCol');

  // 1) 骑士切换与坐骑血统联动条
  const heroBar = el('div', 'astroHeroBar');
  const heroIdx = Math.max(0, unlockedHeroes.indexOf(activeHero));
  const canCycle = unlockedHeroes.length > 1;

  const prevHeroBtn = el(
    'button',
    canCycle ? 'astroHeroArrow' : 'astroHeroArrow isDisabled',
    '‹',
  );
  prevHeroBtn.type = 'button';
  prevHeroBtn.disabled = !canCycle;
  prevHeroBtn.setAttribute('aria-label', '上一位骑士');
  prevHeroBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (!canCycle) return;
    const nextHero =
      unlockedHeroes[(heroIdx - 1 + unlockedHeroes.length) % unlockedHeroes.length]!;
    astrolabeState.hero = nextHero;
    opts.onSwitchHero?.(nextHero);
    onRerender();
  });

  const heroMid = el('div', 'astroHeroMid');
  const av = document.createElement('img');
  av.className = 'astroHeroAvatar';
  av.src = heroAvatarUrl(activeHero);
  av.alt = heroZh(activeHero);
  av.draggable = false;
  const heroTitleCol = el('div', 'astroHeroTitleCol');
  const mountSpec = effMount.mount ? MOUNT_SPECIES[effMount.mount.speciesId] : null;
  const mountSummary =
    effMount.mount && mountSpec && effMount.effectiveTier > 0
      ? `${LINEAGE_ICON[mountSpec.lineage] ?? '🐎'}${mountSpec.shortName}(${MOUNT_TIER_META[effMount.effectiveTier as MountTier].short})`
      : '坐骑未结契（去马厩激活指针）';
  heroTitleCol.append(
    el('strong', 'astroHeroName', `${heroZh(activeHero)} · 王庭圣印星盘`),
    el('span', 'astroHeroSub', `坐骑血统指针：${mountSummary}`),
  );
  heroMid.append(av, heroTitleCol);

  const nextHeroBtn = el(
    'button',
    canCycle ? 'astroHeroArrow' : 'astroHeroArrow isDisabled',
    '›',
  );
  nextHeroBtn.type = 'button';
  nextHeroBtn.disabled = !canCycle;
  nextHeroBtn.setAttribute('aria-label', '下一位骑士');
  nextHeroBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (!canCycle) return;
    const nextHero = unlockedHeroes[(heroIdx + 1) % unlockedHeroes.length]!;
    astrolabeState.hero = nextHero;
    opts.onSwitchHero?.(nextHero);
    onRerender();
  });

  const quickLinks = el('div', 'astroQuickLinks');
  if (opts.onOpenStable) {
    const stBtn = el('button', 'astroLinkPill', '🐎 马厩↗');
    stBtn.type = 'button';
    stBtn.title = '前往皇家马厩切换或合成坐骑，改变 12 点钟血统指针';
    stBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenStable?.();
    });
    quickLinks.appendChild(stBtn);
  }
  if (opts.onOpenForge) {
    const fgBtn = el('button', 'astroLinkPill', '⚔️ 铁匠铺↗');
    fgBtn.type = 'button';
    fgBtn.title = '前往皇家铁匠铺锻造枪锋';
    fgBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      opts.onOpenForge?.();
    });
    quickLinks.appendChild(fgBtn);
  }

  heroBar.append(prevHeroBtn, heroMid, nextHeroBtn, quickLinks);

  // 2) 中央六芒星盘交互舞台
  const wheelStage = el('div', 'astroWheelStage');
  const stageTop = el('div', 'astroStageTopBar');
  const pointerPill = el(
    'span',
    evalRes.pointerMatched ? 'astroPointerPill isMatched' : 'astroPointerPill',
  );
  if (evalRes.pointerMatched && evalRes.matchedMountSchool) {
    const mSc = ASTROLABE_SCHOOLS[evalRes.matchedMountSchool];
    pointerPill.textContent = `▼ 12点指针已对齐（${mSc.icon}${mSc.short} · 顶孔 ×1.5）`;
  } else if (evalRes.mountSchools.length > 0) {
    const needLabel = evalRes.mountSchools
      .map((s) => `${ASTROLABE_SCHOOLS[s].icon}${ASTROLABE_SCHOOLS[s].short}`)
      .join('/');
    pointerPill.textContent = `▽ 旋转将 ${needLabel} 铭石对准 12 点触发 ×1.5`;
  } else {
    pointerPill.textContent = '▽ 前往皇家马厩结契坐骑可激活 12 点血统指针';
  }
  const selSlotPill = el(
    'span',
    'astroSlotHintPill',
    astrolabeState.selectedSlot >= state.astrolabeUnlockedSlots
      ? `选中 #${astrolabeState.selectedSlot + 1}（封印）`
      : `选中 孔#${astrolabeState.selectedSlot + 1}${astrolabeState.selectedSlot === evalRes.topSlot ? ' · 指针位' : ''}`,
  );
  stageTop.append(pointerPill, selSlotPill);

  // SVG 星盘主体
  const svgWrap = el('div', 'astroSvgWrap');
  const svg = svgEl('svg', {
    viewBox: '0 0 400 400',
    class: 'astroSvg',
    role: 'img',
    'aria-label': `${heroZh(activeHero)}六芒圣印星盘`,
  });

  const defs = svgEl('defs');
  const rimGrad = svgEl('radialGradient', { id: 'astroBrassRim', cx: '50%', cy: '45%', r: '55%' });
  rimGrad.append(
    svgEl('stop', { offset: '0%', 'stop-color': '#3e2718', 'stop-opacity': '0.94' }),
    svgEl('stop', { offset: '72%', 'stop-color': '#23150e', 'stop-opacity': '0.96' }),
    svgEl('stop', { offset: '100%', 'stop-color': '#140c08', 'stop-opacity': '1' }),
  );
  const haloGrad = svgEl('radialGradient', { id: 'astroCoreHalo', cx: '50%', cy: '50%', r: '50%' });
  const coreSc = evalRes.core ? ASTROLABE_SCHOOLS[evalRes.core.school] : null;
  haloGrad.append(
    svgEl('stop', {
      offset: '0%',
      'stop-color': evalRes.coreMul > 1 && coreSc ? coreSc.glow : '#c79b52',
      'stop-opacity': evalRes.coreMul > 1 ? '0.48' : '0.28',
    }),
    svgEl('stop', { offset: '100%', 'stop-color': '#f59e0b', 'stop-opacity': '0' }),
  );
  const glowFilter = svgEl('filter', {
    id: 'astroGlowSoft',
    x: '-30%',
    y: '-30%',
    width: '160%',
    height: '160%',
  });
  glowFilter.appendChild(svgEl('feGaussianBlur', { stdDeviation: '3', result: 'blur' }));
  const feMerge = svgEl('feMerge');
  feMerge.append(
    svgEl('feMergeNode', { in: 'blur' }),
    svgEl('feMergeNode', { in: 'SourceGraphic' }),
  );
  glowFilter.appendChild(feMerge);
  defs.append(rimGrad, haloGrad, glowFilter);
  svg.appendChild(defs);

  // 静止黄铜外圈
  svg.append(
    svgEl('circle', { cx: CX, cy: CY, r: 176, fill: 'url(#astroBrassRim)', stroke: '#9b6f38', 'stroke-width': 2.5 }),
    svgEl('circle', {
      cx: CX,
      cy: CY,
      r: 168,
      fill: 'none',
      stroke: '#d8ab5c',
      'stroke-width': 1,
      'stroke-dasharray': '2 6',
      opacity: 0.55,
    }),
    svgEl('circle', { cx: CX, cy: CY, r: R_SOCKET, fill: 'none', stroke: '#72502a', 'stroke-width': 1.4, opacity: 0.7 }),
    svgEl('circle', {
      cx: CX,
      cy: CY,
      r: 72,
      fill: 'none',
      stroke: '#7c562c',
      'stroke-width': 1.2,
      'stroke-dasharray': '4 4',
      opacity: 0.55,
    }),
  );

  // 12 点钟方向坐骑指针
  const ptrGroup = svgEl('g');
  const matchedSc = evalRes.matchedMountSchool
    ? ASTROLABE_SCHOOLS[evalRes.matchedMountSchool]
    : evalRes.mountSchools[0]
      ? ASTROLABE_SCHOOLS[evalRes.mountSchools[0]]
      : null;
  if (evalRes.pointerMatched && matchedSc) {
    ptrGroup.appendChild(
      svgEl('line', {
        x1: CX,
        y1: 28,
        x2: CX,
        y2: CY,
        stroke: matchedSc.glow,
        'stroke-width': 3.4,
        opacity: 0.58,
        class: 'astroPointerBeam',
        filter: 'url(#astroGlowSoft)',
      }),
    );
  }
  ptrGroup.appendChild(
    svgEl('polygon', {
      points: `${CX - 14},14 ${CX + 14},14 ${CX},38`,
      fill: evalRes.pointerMatched ? '#fbbf24' : '#735436',
      stroke: '#1e120a',
      'stroke-width': 2.2,
      filter: evalRes.pointerMatched ? 'url(#astroGlowSoft)' : 'none',
    }),
  );
  const ptrIcon = svgEl('text', {
    x: CX,
    y: 25,
    'text-anchor': 'middle',
    'font-size': 12,
    'font-weight': '800',
    fill: '#1e120a',
  });
  ptrIcon.textContent = mountSpec ? (LINEAGE_ICON[mountSpec.lineage] ?? '🐎') : '✦';
  ptrGroup.appendChild(ptrIcon);
  svg.appendChild(ptrGroup);

  // 可平滑旋转 60° 的外圈层
  const wheelGroup = svgEl('g', {
    class: 'astroWheelGroup',
    style: `transform: rotate(${prevStep * 60}deg)`,
  });

  // 六边形骨架
  wheelGroup.appendChild(
    svgEl('polygon', {
      points: SLOT_COORDS.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
      fill: 'none',
      stroke: '#6b4b2a',
      'stroke-width': 1.4,
      opacity: 0.55,
    }),
  );

  // 三连圣阵扇面
  for (const tr of evalRes.triadArcs) {
    const sc = ASTROLABE_SCHOOLS[tr.school];
    if (tr.isFullSix) {
      wheelGroup.appendChild(
        svgEl('polygon', {
          points: SLOT_COORDS.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
          fill: sc.color,
          'fill-opacity': 0.17,
          stroke: sc.glow,
          'stroke-width': 2.6,
          class: 'astroTriadPulse',
        }),
      );
    } else {
      const pts = tr.slots.map((idx) => SLOT_COORDS[idx]!);
      wheelGroup.appendChild(
        svgEl('polygon', {
          points: `${CX},${CY} ${pts[0]!.x.toFixed(1)},${pts[0]!.y.toFixed(1)} ${pts[1]!.x.toFixed(1)},${pts[1]!.y.toFixed(1)} ${pts[2]!.x.toFixed(1)},${pts[2]!.y.toFixed(1)}`,
          fill: sc.color,
          'fill-opacity': 0.18,
          class: 'astroTriadPulse',
        }),
      );
      wheelGroup.appendChild(
        svgEl('line', {
          x1: pts[1]!.x.toFixed(1),
          y1: pts[1]!.y.toFixed(1),
          x2: CX,
          y2: CY,
          stroke: sc.glow,
          'stroke-width': 3,
          opacity: 0.85,
          filter: 'url(#astroGlowSoft)',
          class: 'astroTriadPulse',
        }),
      );
    }
  }

  // 对角异色星弦
  for (const ch of evalRes.diagonalChords) {
    const pa = SLOT_COORDS[ch.a]!;
    const pb = SLOT_COORDS[ch.b]!;
    wheelGroup.appendChild(
      svgEl('line', {
        x1: pa.x.toFixed(1),
        y1: pa.y.toFixed(1),
        x2: pb.x.toFixed(1),
        y2: pb.y.toFixed(1),
        stroke: ch.def.color,
        'stroke-width': ch.duplicate ? 1.8 : 3.2,
        opacity: ch.duplicate ? 0.35 : 0.92,
        class: ch.duplicate ? '' : 'astroChordFlow',
        filter: ch.duplicate ? 'none' : 'url(#astroGlowSoft)',
      }),
    );
  }

  // 相邻同色光弧
  for (const lk of evalRes.adjacentLinks) {
    const pa = SLOT_COORDS[lk.a]!;
    const pb = SLOT_COORDS[lk.b]!;
    const sc = ASTROLABE_SCHOOLS[lk.school];
    wheelGroup.appendChild(
      svgEl('path', {
        d: `M ${pa.x.toFixed(1)} ${pa.y.toFixed(1)} A ${R_SOCKET} ${R_SOCKET} 0 0 1 ${pb.x.toFixed(1)} ${pb.y.toFixed(1)}`,
        fill: 'none',
        stroke: sc.glow,
        'stroke-width': 4.4,
        'stroke-linecap': 'round',
        filter: 'url(#astroGlowSoft)',
      }),
    );
  }

  // 6 个星轨孔位
  const uprightNodes: SVGGElement[] = [];
  for (let i = 0; i < ASTROLABE_SLOT_COUNT; i += 1) {
    const pos = SLOT_COORDS[i]!;
    const unlocked = i < state.astrolabeUnlockedSlots;
    const entry = evalRes.slotted[i];
    const isSel = astrolabeState.selectedSlot === i;
    const isTop = i === evalRes.topSlot;
    const isBoosted = isTop && evalRes.pointerMatched;

    const g = svgEl('g', {
      transform: `translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`,
      class: 'astroSocketNode',
      'data-astrolabe-slot': String(i),
    });
    const upright = svgEl('g', {
      class: 'astroSocketUpright',
      style: `transform: rotate(${-prevStep * 60}deg)`,
    });
    uprightNodes.push(upright);

    if (isSel) {
      upright.appendChild(
        svgEl('circle', {
          cx: 0,
          cy: 0,
          r: 35,
          fill: 'none',
          stroke: '#fde68a',
          'stroke-width': 2.5,
          'stroke-dasharray': '5 3',
        }),
      );
    }
    if (isBoosted) {
      upright.appendChild(
        svgEl('circle', {
          cx: 0,
          cy: 0,
          r: 32,
          fill: 'none',
          stroke: '#fbbf24',
          'stroke-width': 2.8,
          filter: 'url(#astroGlowSoft)',
        }),
      );
    }

    if (!unlocked) {
      upright.appendChild(
        svgEl('circle', {
          cx: 0,
          cy: 0,
          r: 27,
          fill: '#1b1412',
          stroke: '#644c36',
          'stroke-width': 2,
          'stroke-dasharray': '4 3',
        }),
      );
      const lockTxt = svgEl('text', {
        x: 0,
        y: -1,
        'text-anchor': 'middle',
        'font-size': 13,
        fill: '#b59d84',
      });
      lockTxt.textContent = '🔒';
      const costTxt = svgEl('text', {
        x: 0,
        y: 15,
        'text-anchor': 'middle',
        'font-size': 12,
        'font-weight': '700',
        fill: '#d8b4fe',
      });
      costTxt.textContent = `${ASTROLABE_SLOT_UNLOCK_COSTS[i] ?? 75}✦`;
      upright.append(lockTxt, costTxt);
    } else if (!entry) {
      upright.appendChild(
        svgEl('circle', {
          cx: 0,
          cy: 0,
          r: 27,
          fill: '#261a14',
          stroke: isSel ? '#f5c65c' : '#8c653a',
          'stroke-width': 2.2,
        }),
      );
      const plusTxt = svgEl('text', {
        x: 0,
        y: 6,
        'text-anchor': 'middle',
        'font-size': 18,
        'font-weight': '800',
        fill: isSel ? '#fde68a' : '#9c7e60',
      });
      plusTxt.textContent = '+';
      upright.appendChild(plusTxt);
    } else {
      const sc = ASTROLABE_SCHOOLS[entry.school];
      upright.appendChild(
        svgEl('circle', {
          cx: 0,
          cy: 0,
          r: 28,
          fill: '#1e120d',
          stroke: isBoosted ? '#fde68a' : sc.color,
          'stroke-width': isBoosted ? 3.2 : 2.6,
        }),
      );
      upright.appendChild(
        svgEl('polygon', {
          points: '0,-21 18,-10 18,10 0,21 -18,10 -18,-10',
          fill: sc.color,
          'fill-opacity': 0.28,
          stroke: sc.glow,
          'stroke-width': 1.4,
        }),
      );
      const iconTxt = svgEl('text', {
        x: 0,
        y: -2,
        'text-anchor': 'middle',
        'font-size': 14,
      });
      iconTxt.textContent = sc.icon;
      const nameTxt = svgEl('text', {
        x: 0,
        y: 14,
        'text-anchor': 'middle',
        'font-size': 12,
        'font-weight': '800',
        fill: '#fff7e6',
      });
      nameTxt.textContent = `${entry.tpl.short}${SIGIL_TIER_ROMAN[entry.sigil.tier]}`;
      upright.append(iconTxt, nameTxt);

      if (isBoosted) {
        const boostPill = svgEl('rect', {
          x: -18,
          y: -39,
          width: 36,
          height: 16,
          rx: 8,
          fill: '#f59e0b',
          stroke: '#1e120a',
          'stroke-width': 1.5,
        });
        const boostTxt = svgEl('text', {
          x: 0,
          y: -27,
          'text-anchor': 'middle',
          'font-size': 12,
          'font-weight': '900',
          fill: '#1e120a',
        });
        boostTxt.textContent = '×1.5';
        upright.append(boostPill, boostTxt);
      }
    }

    const idxTxt = svgEl('text', {
      x: 21,
      y: 27,
      'text-anchor': 'middle',
      'font-size': 12,
      'font-weight': '700',
      fill: isTop ? '#fbbf24' : '#9c8267',
    });
    idxTxt.textContent = String(i + 1);
    upright.appendChild(idxTxt);

    g.appendChild(upright);
    g.addEventListener('click', (ev) => {
      ev.preventDefault();
      astrolabeState.selectedSlot = i;
      onRerender();
    });
    wheelGroup.appendChild(g);
  }

  svg.appendChild(wheelGroup);

  if (prevStep !== loadout.wheelStep) {
    requestAnimationFrame(() => {
      wheelGroup.style.transform = `rotate(${loadout.wheelStep * 60}deg)`;
      for (const node of uprightNodes) {
        node.style.transform = `rotate(${-loadout.wheelStep * 60}deg)`;
      }
    });
  }

  // 中央圣徽核
  const coreGroup = svgEl('g', {
    class: 'astroCenterCoreGroup',
    'data-astrolabe-core-cycle': '1',
  });
  coreGroup.appendChild(
    svgEl('circle', {
      cx: CX,
      cy: CY,
      r: evalRes.coreMul > 1 ? 66 : 56,
      fill: 'url(#astroCoreHalo)',
      class: evalRes.coreMul > 1 ? 'astroTriadPulse' : '',
    }),
  );
  coreGroup.appendChild(
    svgEl('circle', {
      cx: CX,
      cy: CY,
      r: 44,
      fill: '#23150e',
      stroke: evalRes.coreMul > 1 ? '#fbbf24' : '#b88946',
      'stroke-width': evalRes.coreMul > 1 ? 3.2 : 2.4,
    }),
  );
  if (evalRes.core && coreSc) {
    coreGroup.appendChild(
      svgEl('circle', {
        cx: CX,
        cy: CY,
        r: 38,
        fill: coreSc.soft,
        stroke: coreSc.border,
        'stroke-width': 1.4,
      }),
    );
    const dark =
      evalRes.core.school === 'crimson'
        ? '#7A1C16'
        : evalRes.core.school === 'bastion'
          ? '#1E3A8A'
          : '#4C1D95';
    const iconWrap = svgEl('g', { transform: `translate(${CX - 22}, ${CY - 28}) scale(1.38)` });
    iconWrap.innerHTML = crestCoreGlyph(evalRes.core.id, coreSc.color, '#ffe8a3', dark);
    coreGroup.appendChild(iconWrap);
    const coreNameTxt = svgEl('text', {
      x: CX,
      y: CY + 25,
      'text-anchor': 'middle',
      'font-size': 12,
      'font-weight': '800',
      fill: '#fef3c7',
    });
    coreNameTxt.textContent = evalRes.core.name.slice(0, 4);
    coreGroup.appendChild(coreNameTxt);

    if (evalRes.coreMul > 1) {
      const mulBg = svgEl('rect', {
        x: CX - 26,
        y: CY + 33,
        width: 52,
        height: 17,
        rx: 8.5,
        fill: '#f59e0b',
        stroke: '#1e120a',
        'stroke-width': 1.5,
      });
      const mulTxt = svgEl('text', {
        x: CX,
        y: CY + 45.5,
        'text-anchor': 'middle',
        'font-size': 12,
        'font-weight': '900',
        fill: '#1e120a',
      });
      mulTxt.textContent = `×${evalRes.coreMul.toFixed(2)}`;
      coreGroup.append(mulBg, mulTxt);
    }
  } else {
    const emptyTxt = svgEl('text', {
      x: CX,
      y: CY + 4,
      'text-anchor': 'middle',
      'font-size': 12,
      'font-weight': '800',
      fill: '#e6cfa3',
    });
    emptyTxt.textContent = '点选徽核';
    coreGroup.appendChild(emptyTxt);
  }
  coreGroup.addEventListener('click', (ev) => {
    ev.preventDefault();
    if (state.astrolabeCores.length === 0) return;
    const curIdx = evalRes.core ? state.astrolabeCores.indexOf(evalRes.core.id) : -1;
    const nextId = state.astrolabeCores[(curIdx + 1) % state.astrolabeCores.length]!;
    const res = meta.equipHeroCrestCore(activeHero, nextId);
    showToast(res.message);
    if (res.ok) {
      onChanged();
      onRerender();
    }
  });
  svg.appendChild(coreGroup);
  svgWrap.appendChild(svg);

  // 旋转与清盘控制条
  const rotBar = el('div', 'astroRotateBar');
  const ccwBtn = el('button', 'astroRotateBtn', '↺ 逆时针 60°');
  ccwBtn.type = 'button';
  ccwBtn.dataset.astrolabeAction = 'rotate-ccw';
  ccwBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    const res = meta.rotateHeroAstrolabe(activeHero, -1);
    showToast(res.message);
    if (res.ok) {
      onChanged();
      onRerender();
    }
  });

  const normDeg = (((loadout.wheelStep * 60) % 360) + 360) % 360;
  const degLabel = el('span', 'astroDegReadout', `校准角 ${normDeg}° · 免费`);

  const cwBtn = el('button', 'astroRotateBtn', '顺时针 60° ↻');
  cwBtn.type = 'button';
  cwBtn.dataset.astrolabeAction = 'rotate-cw';
  cwBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    const res = meta.rotateHeroAstrolabe(activeHero, 1);
    showToast(res.message);
    if (res.ok) {
      onChanged();
      onRerender();
    }
  });

  const clearBtn = el('button', 'astroClearBtn', '清空');
  clearBtn.type = 'button';
  clearBtn.dataset.astrolabeAction = 'clear-sockets';
  clearBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    const res = meta.clearHeroAstrolabeSockets(activeHero);
    showToast(res.message);
    if (res.ok) {
      onChanged();
      onRerender();
    }
  });

  rotBar.append(ccwBtn, degLabel, cwBtn, clearBtn);
  wheelStage.append(stageTop, svgWrap, rotBar);

  // 3) 底部 5 款中央圣徽核切换/解锁条
  const coreBarWrap = el('div', 'astroCorePickerBox');
  const coreHead = el('div', 'astroSectionHead');
  coreHead.append(
    el('span', 'astroSectionLabel', `中央圣徽核 (${state.astrolabeCores.length}/${CREST_CORE_IDS.length})`),
    el('span', 'astroSectionHint', '永久收集 · 三连同色圣阵放大主机制'),
  );
  const coreGrid = el('div', 'astroCoreGrid');
  for (const cid of CREST_CORE_IDS) {
    const def = CREST_CORES[cid];
    const sc = ASTROLABE_SCHOOLS[def.school];
    const isUnlocked = state.astrolabeCores.includes(cid);
    const isEquipped = evalRes.core?.id === cid;
    const btn = el(
      'button',
      [
        'astroCoreCard',
        `isSchool-${def.school}`,
        isEquipped ? 'isEquipped' : '',
        !isUnlocked ? 'isLocked' : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    btn.type = 'button';
    btn.dataset.astrolabeCore = cid;
    btn.title = isUnlocked
      ? `${def.name}（${sc.name} · ${def.tag}）\n${def.describe(evalRes.coreMul)}\n点击装配到中央`
      : `未解锁 · ${def.name}（${def.tag}）\n${def.describe(1)}\n点击消耗 ${def.unlockStardustCost} 星尘直接铭铸，或通过宝箱/战利品解锁`;

    const ic = el('span', 'astroCoreCardIcon');
    ic.innerHTML = crestCoreSvg(cid, 24);
    const nm = el('strong', 'astroCoreCardName', def.name.slice(0, 4));
    const sub = el(
      'span',
      'astroCoreCardSub',
      isEquipped ? '✓ 出战' : isUnlocked ? `${sc.icon}${def.tag}` : `🔒 ${def.unlockStardustCost}✦`,
    );
    btn.append(ic, nm, sub);
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      if (!isUnlocked) {
        const uRes = meta.unlockCrestCore(cid);
        showToast(uRes.message);
        if (uRes.ok) {
          meta.equipHeroCrestCore(activeHero, cid);
          onChanged();
          onRerender();
        }
        return;
      }
      const res = meta.equipHeroCrestCore(activeHero, isEquipped ? null : cid);
      showToast(res.message);
      if (res.ok) {
        onChanged();
        onRerender();
      }
    });
    coreGrid.appendChild(btn);
  }
  coreBarWrap.append(coreHead, coreGrid);
  leftCol.append(heroBar, wheelStage, coreBarWrap);

  // ==================== 右列：资源条 + 实时共振与属性 + 星纹铭石匣（三合一凝练） ====================
  const rightCol = el('section', 'astroRightCol');

  const resBar = el('div', 'astroBenchResBar');
  const titleSpan = el('span', 'astroBenchTitle');
  titleSpan.innerHTML = `${astrolabeStarSvg(18)}<span>星盘共鸣 · ${evalRes.score}</span>`;
  const pillsWrap = el('div', 'astroResPills');
  const dustChip = el('span', 'astroResChip isDust');
  dustChip.innerHTML = `${stardustIconSvg(14)}<span>星尘 ${state.astrolabeStardust}</span>`;
  const bagChip = el('span', 'astroResChip isBag', `◆ 铭石 ${state.astrolabeSigils.length}`);
  pillsWrap.append(dustChip, bagChip);
  resBar.append(titleSpan, pillsWrap);
  rightCol.appendChild(resBar);

  const detailScroll = el('div', 'astroDetailScroll');

  // 1) 当前生效圣徽机制 & 空间共鸣摘要
  const resPanel = el('div', 'astroResPanel');
  const coreCard = el('div', 'astroActiveCoreBox');
  if (evalRes.core && coreSc) {
    const cTop = el('div', 'astroActiveCoreTop');
    cTop.append(
      el('strong', 'astroActiveCoreName', `${coreSc.icon} ${evalRes.core.name} · ${evalRes.core.tag}`),
      el(
        'span',
        evalRes.coreMul > 1 ? 'astroMulPill isLit' : 'astroMulPill',
        evalRes.coreMulLabel,
      ),
    );
    coreCard.append(cTop, el('p', 'astroActiveCoreDesc', evalRes.core.describe(evalRes.coreMul)));
  } else {
    coreCard.append(
      el('strong', 'astroActiveCoreName', '○ 尚未装配中央圣徽核'),
      el('p', 'astroActiveCoreDesc', '点选左下已解锁的圣徽核即可装配（永久收集、零洗练、免费切换）'),
    );
  }
  resPanel.appendChild(coreCard);

  // 空间共鸣胶囊行
  const resRows = el('div', 'astroResRows');

  // (a) 三连圣阵
  if (evalRes.triadArcs.length > 0) {
    const sc = ASTROLABE_SCHOOLS[evalRes.triadArcs[0]!.school];
    const row = el('div', `astroResRow isLit isSchool-${sc.id}`);
    row.append(
      el(
        'strong',
        '',
        `✦ ${evalRes.allSameSchool ? `${sc.icon} 纯印六星大阵` : `${sc.icon} ${sc.name}三连圣阵`} · 主徽核 ×${evalRes.coreMul.toFixed(2)}`,
      ),
      el('span', '', evalRes.allSameSchool ? '6 孔全同色激发终极增幅' : '连续 3 孔同色强化中央圣徽'),
    );
    resRows.appendChild(row);
  } else {
    const row = el('div', 'astroResRow isDim');
    row.append(
      el('strong', '', '○ 三连圣阵（未激活）'),
      el('span', '', '连续 3 孔同色铭石 → 主徽核 ×1.25~1.30'),
    );
    resRows.appendChild(row);
  }

  // (b) 12点坐骑血统指针
  if (evalRes.pointerMatched && evalRes.matchedMountSchool && evalRes.topEntry) {
    const mSc = ASTROLABE_SCHOOLS[evalRes.matchedMountSchool];
    const row = el('div', `astroResRow isLit isSchool-${mSc.id}`);
    row.append(
      el('strong', '', `✓ ${mSc.mountResName}（顶孔 ×1.5）`),
      el('span', '', `顶部「${sigilDisplayName(evalRes.topEntry.sigil)}」×1.5 · ${mSc.mountResDesc}`),
    );
    resRows.appendChild(row);
  } else {
    const row = el('div', 'astroResRow isDim');
    row.append(
      el('strong', '', '○ 坐骑指针共振（旋转可激活）'),
      el('span', '', '将与当前坐骑同色铭石转至 12 点即享 ×1.5'),
    );
    resRows.appendChild(row);
  }

  // (c) 对角异色星弦
  const activeChords = evalRes.diagonalChords.filter((c) => !c.duplicate);
  if (activeChords.length > 0) {
    for (const ch of activeChords) {
      const row = el('div', 'astroResRow isChordLit');
      row.style.borderColor = ch.def.color;
      row.append(
        el('strong', '', `⚡ ${ch.def.name}（孔#${ch.a + 1}↔#${ch.b + 1}）`),
        el('span', '', ch.def.desc),
      );
      resRows.appendChild(row);
    }
  } else {
    const row = el('div', 'astroResRow isDim');
    row.append(
      el('strong', '', '○ 对角异色星弦（未激活）'),
      el('span', '', '正对角（1↔4 / 2↔5 / 3↔6）放异色铭石激活跨派协鸣'),
    );
    resRows.appendChild(row);
  }

  // (d) 汇总骑战属性胶囊
  const rawStatPairs: Array<[string, number, (v: number) => string]> = [
    ['枪尖伤', astroMods.spearDmgPct, (v) => `+${Math.round(v * 100)}%`],
    ['满冲锋伤', astroMods.fullGallopDmgPct, (v) => `+${Math.round(v * 100)}%`],
    ['开局必杀', astroMods.startUlt, (v) => `+${Math.round(v)}`],
    ['最大生命', astroMods.maxHpFlat, (v) => `+${Math.round(v)}`],
    ['抗击退', astroMods.kbResistPct, (v) => `+${Math.round(v * 100)}%`],
    ['硬控减免', astroMods.ccResistPct, (v) => `+${Math.round(v * 100)}%`],
    ['弹墙提速', astroMods.wallBounceSpeed, (v) => `+${v.toFixed(2)}`],
    ['强拧延长', astroMods.fineTuneBonus, (v) => `+${v.toFixed(2)}s`],
    ['枪冷缩短', Math.max(0, -astroMods.spearCdDelta), (v) => `-${v.toFixed(2)}s`],
    ['大招缩冷', astroMods.ultCdRefundSec, (v) => `-${v.toFixed(1)}s`],
  ];
  const statPairs = rawStatPairs.filter(([, val]) => val > 0.001);

  if (statPairs.length > 0) {
    const statRow = el('div', 'astroStatPills');
    for (const [label, val, fmt] of statPairs) {
      const chip = el('span', 'astroStatChip');
      chip.append(el('span', '', label), el('strong', '', fmt(val)));
      statRow.appendChild(chip);
    }
    resRows.appendChild(statRow);
  }

  resPanel.appendChild(resRows);
  detailScroll.appendChild(resPanel);

  // 2) 星纹铭石匣（选中孔位操作 + 三合一凝练 + 分解模式 + 铭石网格）
  const bagPanel = el('div', 'astroBagPanel');
  const bagHead = el('div', 'astroBagHead');
  bagHead.appendChild(el('span', 'astroSectionLabel', '◆ 星纹铭石匣（固定词条 · 三合一升阶）'));

  const bagBtns = el('div', 'astroBagActions');
  const condenseBtn = el(
    'button',
    condensableGroups.length > 0 ? 'astroCondenseBtn isReady' : 'astroCondenseBtn',
    condensableGroups.length > 0
      ? `⚡ 三合一凝练 (${condensableGroups.length})`
      : '⚡ 三合一凝练',
  );
  condenseBtn.type = 'button';
  condenseBtn.dataset.astrolabeAction = 'condense';
  condenseBtn.title = '3 颗同款同阶铭石一键凝练升阶（I→II→III），已镶嵌铭石自动原地升级';
  condenseBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    const res = meta.condenseSigilGroup();
    showToast(res.message);
    if (res.ok) {
      onChanged();
      onRerender();
    }
  });

  const salvageToggleBtn = el(
    'button',
    astrolabeState.salvageMode ? 'astroSalvageToggleBtn isOn' : 'astroSalvageToggleBtn',
    astrolabeState.salvageMode ? '✓ 退出分解' : '✦ 分解换尘',
  );
  salvageToggleBtn.type = 'button';
  salvageToggleBtn.dataset.astrolabeAction = 'toggle-salvage';
  salvageToggleBtn.title = '开启后点击未镶嵌的多余铭石即可分解为圣印星尘';
  salvageToggleBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    astrolabeState.salvageMode = !astrolabeState.salvageMode;
    onRerender();
  });

  bagBtns.append(condenseBtn, salvageToggleBtn);
  bagHead.appendChild(bagBtns);

  // 选中孔位操作条
  const sIdx = astrolabeState.selectedSlot;
  const inspector = el('div', 'astroSlotInspector');
  if (sIdx >= state.astrolabeUnlockedSlots) {
    const isNext = sIdx === state.astrolabeUnlockedSlots;
    const cost = ASTROLABE_SLOT_UNLOCK_COSTS[state.astrolabeUnlockedSlots] ?? 75;
    inspector.appendChild(
      el(
        'span',
        'astroInspectorText',
        isNext
          ? `🔒 孔位 #${sIdx + 1} 封印中（解封需 ${cost} 星尘，全骑士通用）`
          : `🔒 请先按序解封孔位 #${state.astrolabeUnlockedSlots + 1}（${cost} 星尘）`,
      ),
    );
    const unlockBtn = el(
      'button',
      state.astrolabeStardust >= cost ? 'astroUnlockSlotBtn isAffordable' : 'astroUnlockSlotBtn',
      `✦ 解封孔#${state.astrolabeUnlockedSlots + 1} (-${cost}尘)`,
    );
    unlockBtn.type = 'button';
    unlockBtn.dataset.astrolabeAction = 'unlock-slot';
    unlockBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      const res = meta.unlockNextAstrolabeSlot();
      showToast(res.message);
      if (res.ok) {
        onChanged();
        onRerender();
      }
    });
    inspector.appendChild(unlockBtn);
  } else {
    const curEntry = evalRes.slotted[sIdx];
    if (curEntry) {
      const sc = ASTROLABE_SCHOOLS[curEntry.school];
      inspector.appendChild(
        el(
          'span',
          'astroInspectorText',
          `孔#${sIdx + 1}：${sc.icon} ${sigilDisplayName(curEntry.sigil)}（${sigilStatText(curEntry.sigil)}）`,
        ),
      );
      const rmBtn = el('button', 'astroRemoveBtn', '卸下');
      rmBtn.type = 'button';
      rmBtn.dataset.astrolabeAction = 'unsocket';
      rmBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        const res = meta.socketHeroSigil(activeHero, sIdx, null);
        showToast(res.message);
        if (res.ok) {
          onChanged();
          onRerender();
        }
      });
      inspector.appendChild(rmBtn);
    } else {
      inspector.appendChild(
        el(
          'span',
          'astroInspectorText',
          astrolabeState.salvageMode
            ? '✦ 分解模式已开启：点击下方闲置铭石即可化为圣印星尘'
            : `○ 孔位 #${sIdx + 1} 空置中 — 点击下方任意铭石即可镶嵌`,
        ),
      );
    }
  }

  // 学派筛选条
  const filterRow = el('div', 'astroFilterRow');
  const filterDefs: Array<{ id: AstrolabeSchoolId | 'all'; label: string }> = [
    { id: 'all', label: `全部(${state.astrolabeSigils.length})` },
    {
      id: 'crimson',
      label: `🔥炽红(${state.astrolabeSigils.filter((s) => SIGIL_TEMPLATES[s.templateId].school === 'crimson').length})`,
    },
    {
      id: 'bastion',
      label: `🛡️铁蓝(${state.astrolabeSigils.filter((s) => SIGIL_TEMPLATES[s.templateId].school === 'bastion').length})`,
    },
    {
      id: 'astral',
      label: `✨星紫(${state.astrolabeSigils.filter((s) => SIGIL_TEMPLATES[s.templateId].school === 'astral').length})`,
    },
  ];
  for (const f of filterDefs) {
    const fBtn = el(
      'button',
      astrolabeState.filterSchool === f.id ? 'astroFilterPill isOn' : 'astroFilterPill',
      f.label,
    );
    fBtn.type = 'button';
    fBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      astrolabeState.filterSchool = f.id;
      onRerender();
    });
    filterRow.appendChild(fBtn);
  }

  // 铭石网格
  const sigilGrid = el('div', 'astroSigilGrid');
  const sortedSigils = state.astrolabeSigils
    .filter(
      (s) =>
        astrolabeState.filterSchool === 'all' ||
        SIGIL_TEMPLATES[s.templateId].school === astrolabeState.filterSchool,
    )
    .sort((a, b) => {
      const aHere = loadout.sockets.indexOf(a.uid) >= 0 ? 1 : 0;
      const bHere = loadout.sockets.indexOf(b.uid) >= 0 ? 1 : 0;
      if (aHere !== bHere) return bHere - aHere;
      if (b.tier !== a.tier) return b.tier - a.tier;
      return a.templateId.localeCompare(b.templateId);
    });

  if (sortedSigils.length === 0) {
    sigilGrid.appendChild(
      el('p', 'astroEmptyBag', '暂无该学派铭石 · 完成 PvP/战役对局或开启宝箱即可掉落！'),
    );
  } else {
    for (const sg of sortedSigils) {
      const tpl = SIGIL_TEMPLATES[sg.templateId];
      const sc = ASTROLABE_SCHOOLS[tpl.school];
      const wornSlotHere = loadout.sockets.indexOf(sg.uid);
      const owners = meta.isSigilSocketedByAny(sg.uid);
      const card = el(
        'button',
        [
          'astroSigilCard',
          `isSchool-${tpl.school}`,
          `isTier-${sg.tier}`,
          wornSlotHere >= 0 ? 'isWornHere' : '',
          astrolabeState.salvageMode && owners.length === 0 ? 'isSalvageTarget' : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
      card.type = 'button';
      card.dataset.astrolabeSigilUid = sg.uid;

      const top = el('div', 'astroSigilCardTop');
      top.append(
        el('strong', 'astroSigilName', `${sc.icon} ${tpl.name}`),
        el('span', `astroTierBadge isTier-${sg.tier}`, `${SIGIL_TIER_ROMAN[sg.tier]}阶`),
      );
      const bot = el('div', 'astroSigilCardBot');
      bot.appendChild(el('span', 'astroSigilStat', sigilStatText(sg)));
      if (astrolabeState.salvageMode) {
        bot.appendChild(
          el(
            'span',
            owners.length > 0 ? 'astroSigilOwner isLocked' : 'astroSigilOwner isSalvage',
            owners.length > 0 ? '已镶嵌' : `+${SIGIL_SALVAGE_STARDUST[sg.tier]}✦`,
          ),
        );
      } else if (wornSlotHere >= 0) {
        bot.appendChild(el('span', 'astroSigilOwner isHere', `孔#${wornSlotHere + 1}`));
      } else if (owners.length > 0) {
        bot.appendChild(el('span', 'astroSigilOwner isOther', heroZh(owners[0]!)));
      } else {
        bot.appendChild(el('span', 'astroSigilOwner', '点击镶嵌'));
      }
      card.append(top, bot);
      if (sg.isNew) {
        card.appendChild(el('span', 'lobbyNewBadge isAstroNew', 'New'));
      }

      card.addEventListener('click', (ev) => {
        ev.preventDefault();
        if (astrolabeState.salvageMode) {
          const sRes = meta.salvageSigilStone(sg.uid);
          showToast(sRes.message);
          if (sRes.ok) {
            onChanged();
            onRerender();
          }
          return;
        }
        let targetSlot = astrolabeState.selectedSlot;
        if (targetSlot >= state.astrolabeUnlockedSlots) {
          const firstEmpty = Array.from(
            { length: state.astrolabeUnlockedSlots },
            (_, idx) => idx,
          ).find((idx) => !loadout.sockets[idx]);
          if (firstEmpty !== undefined) {
            targetSlot = firstEmpty;
            astrolabeState.selectedSlot = firstEmpty;
          } else {
            showToast(`孔位 #${targetSlot + 1} 尚在封印中，请先解封或点选已开启孔位`);
            return;
          }
        }
        const res = meta.socketHeroSigil(activeHero, targetSlot, sg.uid);
        showToast(res.message);
        if (res.ok) {
          onChanged();
          onRerender();
        }
      });
      sigilGrid.appendChild(card);
    }
  }

  bagPanel.append(bagHead, inspector, filterRow, sigilGrid);
  detailScroll.appendChild(bagPanel);
  rightCol.appendChild(detailScroll);

  panel.append(leftCol, rightCol);
  body.appendChild(panel);
}
