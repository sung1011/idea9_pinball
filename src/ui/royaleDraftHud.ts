import type { RoyaleFieldSnapshot } from '../core/ironRoyale';
import type { RoyaleLootTier, RoyalePerkDef } from '../core/royalePerks';

export type RoyaleDraftHud = {
  sync: (snap: RoyaleFieldSnapshot | null | undefined, visible: boolean) => void;
  dispose: () => void;
};

const KEY_HINTS = ['Q', 'E', 'R'] as const;

const TIER_HEADING: Record<RoyaleLootTier, string> = {
  wood: '军械箱战利品 · 择一进化',
  iron: '秘银铁箱战利品 · 史诗进化',
  kill: '战魂进化玺 · 猎杀进化',
  airdrop: '★ 圣王金箱 · 传说核心进化 ★',
};

/** 铁骑吃鸡三选一进化卡组浮层 + 已装备词条徽章条（羊皮纸 + 2px 木框，含 0.18× 缓时倒计时条与 Q/E/R 快捷选卡）。 */
export function createRoyaleDraftHud(
  host: HTMLElement,
  onPick: (index: 0 | 1 | 2) => void,
): RoyaleDraftHud {
  const root = document.createElement('div');
  root.className = 'royaleDraftRoot';
  root.dataset.aimUi = '1';
  root.hidden = true;

  // 1. 已装备词条徽章条（常驻战场左上角雷达下方）
  const strip = document.createElement('div');
  strip.className = 'royalePerkStrip';
  strip.dataset.aimUi = '1';
  strip.hidden = true;

  // 2. 三选一浮层（不遮挡屏幕正中骑手视野）
  const panel = document.createElement('div');
  panel.className = 'royaleDraftPanel';
  panel.dataset.aimUi = '1';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '战利品进化三选一');
  panel.hidden = true;

  const head = document.createElement('div');
  head.className = 'royaleDraftHead';
  const titleEl = document.createElement('strong');
  titleEl.className = 'royaleDraftTitle';
  const timerEl = document.createElement('span');
  timerEl.className = 'royaleDraftTimer';
  head.append(titleEl, timerEl);

  const barWrap = document.createElement('div');
  barWrap.className = 'royaleDraftBar';
  const barFill = document.createElement('div');
  barFill.className = 'royaleDraftBarFill';
  barWrap.appendChild(barFill);

  const cardsRow = document.createElement('div');
  cardsRow.className = 'royaleDraftCards';

  const cardButtons: Array<{
    btn: HTMLButtonElement;
    keyEl: HTMLSpanElement;
    rarityEl: HTMLSpanElement;
    archEl: HTMLSpanElement;
    nameEl: HTMLElement;
    descEl: HTMLElement;
  }> = [];

  for (let i = 0; i < 3; i += 1) {
    const idx = i as 0 | 1 | 2;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'royaleDraftCard';
    btn.dataset.aimUi = '1';
    btn.dataset.draftIndex = String(i);

    const topMeta = document.createElement('div');
    topMeta.className = 'royaleDraftCardTop';
    const rarityEl = document.createElement('span');
    rarityEl.className = 'royaleDraftRarity';
    const keyEl = document.createElement('span');
    keyEl.className = 'royaleDraftKey';
    keyEl.textContent = KEY_HINTS[i];
    topMeta.append(rarityEl, keyEl);

    const nameEl = document.createElement('strong');
    nameEl.className = 'royaleDraftName';
    const archEl = document.createElement('span');
    archEl.className = 'royaleDraftArch';
    const descEl = document.createElement('p');
    descEl.className = 'royaleDraftDesc';

    btn.append(topMeta, nameEl, archEl, descEl);
    btn.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
    });
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      onPick(idx);
    });
    cardsRow.appendChild(btn);
    cardButtons.push({ btn, keyEl, rarityEl, archEl, nameEl, descEl });
  }

  panel.append(head, barWrap, cardsRow);
  root.append(strip, panel);
  host.appendChild(root);

  let lastStripSig = '';
  let lastDraftSig = '';

  const renderStrip = (perks: readonly RoyalePerkDef[], maxSlots: number, revivesLeft: number): void => {
    const sig = `${perks.map((p) => p.id).join(',')}|${maxSlots}|${revivesLeft}`;
    if (sig === lastStripSig) {
      return;
    }
    lastStripSig = sig;
    strip.innerHTML = '';

    const countChip = document.createElement('span');
    countChip.className = 'royalePerkCountChip';
    countChip.textContent =
      revivesLeft > 0 ? `进化 ${perks.length}/${maxSlots} · 护命×1` : `进化 ${perks.length}/${maxSlots}`;
    strip.appendChild(countChip);

    for (const p of perks) {
      const chip = document.createElement('span');
      chip.className = `royalePerkChip is-${p.rarity}`;
      chip.title = `${p.name}（${p.rarityLabel} · ${p.archetypeLabel}）：${p.desc}`;
      chip.textContent = p.shortTag;
      strip.appendChild(chip);
    }
  };

  return {
    sync(snap, visible) {
      if (!visible || !snap) {
        root.hidden = true;
        strip.hidden = true;
        panel.hidden = true;
        return;
      }
      root.hidden = false;
      strip.hidden = false;
      renderStrip(snap.playerPerks, snap.playerMaxSlots, snap.playerRevivesLeft);

      const draft = snap.pendingDraft;
      if (!draft || draft.options.length === 0) {
        panel.hidden = true;
        lastDraftSig = '';
        return;
      }

      panel.hidden = false;
      const pct = Math.max(0, Math.min(100, (draft.remainSec / Math.max(0.1, draft.maxSec)) * 100));
      barFill.style.width = `${pct.toFixed(1)}%`;
      timerEl.textContent =
        draft.queueCount > 0
          ? `缓时 ${draft.remainSec.toFixed(1)}s · 待选 +${draft.queueCount}`
          : `缓时 ${draft.remainSec.toFixed(1)}s`;

      const draftSig = `${draft.tier}|${draft.options.map((o) => o.id).join(',')}`;
      if (draftSig === lastDraftSig) {
        return;
      }
      lastDraftSig = draftSig;
      panel.classList.toggle('isAirdrop', draft.tier === 'airdrop');
      titleEl.textContent = TIER_HEADING[draft.tier];

      for (let i = 0; i < 3; i += 1) {
        const slot = cardButtons[i];
        const opt = draft.options[i];
        if (!opt) {
          slot.btn.hidden = true;
          continue;
        }
        slot.btn.hidden = false;
        slot.btn.className = `royaleDraftCard is-${opt.rarity}`;
        slot.rarityEl.textContent = opt.rarityLabel;
        slot.nameEl.textContent = opt.name;
        slot.archEl.textContent = opt.archetypeLabel;
        slot.descEl.textContent = opt.desc;
      }
    },
    dispose() {
      root.remove();
    },
  };
}
