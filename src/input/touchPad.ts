import type { SkillCds } from '../core/skillCaster';
import { ULT_ENERGY_MAX } from '../core/ultEnergy';
import type { HeroId } from '../heroes/heroIds';
import { heroHasUlt, skillNames, skillShorts, skillTipCopy, ultName, ultShort, ULT_TODO_COPY } from '../heroes/kitLabels';
import { skillIconUrl } from '../heroes/skillIcons';
import {
  bindSkillIcon,
  createSkillCdFace,
  mountUltIcon,
  nextSkillCdTotal,
  syncSkillCdFace,
  type SkillCdFace,
} from '../ui/skillCdMask';
import { createSkillTip, SKILL_TIP_HOLD_MS } from '../ui/skillTip';
import { createAimStick } from './aimStick';
import type { ActionBus } from './actionBus';
import type { SkillSlot } from './actionTypes';

export type TouchPadStatus = {
  aimingSlot: number;
  skillCds: SkillCds;
  windupSlot?: number;
  fineTuneOn: boolean;
  hero?: HeroId;
  energy?: number;
  /** 必杀当前因硬直/沉默/栏内倒计时/死亡/其他硬直技占用而不可释放时置灰（仍可按住查看技能说明）。 */
  ultBlocked?: boolean;
  /** 死亡 / 结算时关摇杆，避免残留改向。默认开。 */
  stickEnabled?: boolean;
  /** 新手引导当前正在教学的技能槽（1..5），赋予鎏金聚光呼吸环。 */
  tutorialSlot?: 0 | 1 | 2 | 3 | 4 | 5;
};

export type TouchPad = {
  sync: (status: TouchPadStatus) => void;
  showTodo: () => void;
  releaseStick: () => void;
};

export type TouchPadOpts = {
  /** 测试可设 0：按下立刻出提示。正式约 0.4s。 */
  holdMs?: number;
  /** 测试强制常显摇杆（桌面自测没有 coarse pointer）。 */
  forceStick?: boolean;
};

function preventPageGestures(): void {
  const block = (ev: Event): void => {
    ev.preventDefault();
  };
  document.addEventListener('touchmove', block, { passive: false });
  document.addEventListener('gesturestart', block);
  document.addEventListener('gesturechange', block);
  document.addEventListener('gestureend', block);
}

function isSkillSlot(slot: number): slot is SkillSlot {
  return slot === 1 || slot === 2 || slot === 3 || slot === 4 || slot === 5;
}

/** 横排技能四键 Skill1–4，其左第五键必杀+能量；锚在视窗右下。瞄准中「取消」锚在当前技能正上方。点在键上不抢 Aim（data-touch-control）。 */
export function createTouchPad(host: HTMLElement, bus: ActionBus, opts: TouchPadOpts = {}): TouchPad {
  const holdMs = opts.holdMs ?? SKILL_TIP_HOLD_MS;
  const root = document.createElement('div');
  root.className = 'touchLayer';

  const skills = document.createElement('div');
  skills.className = 'touchSkills';
  skills.dataset.touchControl = 'skills';
  const buttons: HTMLButtonElement[] = [];
  const slotWraps: HTMLDivElement[] = [];
  const labels: HTMLSpanElement[] = [];
  const faces: SkillCdFace[] = [];
  const cdTotals = [0, 0, 0, 0];
  let hero: HeroId = 'hook';
  let holdTimer = 0;
  let holdSlot: SkillSlot | 0 = 0;
  let cancelBtn: HTMLButtonElement | null = null;
  let todoTimer = 0;
  let lastPointerDownAt = -1e9;
  const tip = createSkillTip(root, () => (cancelBtn && !cancelBtn.hidden ? cancelBtn : null));

  const ultWrap = document.createElement('div');
  ultWrap.className = 'touchUlt';
  ultWrap.dataset.touchControl = 'ult';
  const ultLabel = document.createElement('span');
  ultLabel.className = 'touchSkillLabel isUltLabel';
  ultLabel.dataset.slotLabel = '5';
  ultLabel.setAttribute('aria-hidden', 'true');
  ultLabel.textContent = ultName('hook');
  const ultRing = document.createElement('span');
  ultRing.className = 'touchUltRing';
  ultRing.setAttribute('aria-hidden', 'true');
  const ultBtn = document.createElement('button');
  ultBtn.type = 'button';
  ultBtn.className = 'touchUltBtn';
  ultBtn.dataset.touchControl = 'skill';
  ultBtn.dataset.slot = '5';
  const ultNameEl = document.createElement('span');
  ultNameEl.className = 'touchUltName';
  ultNameEl.textContent = ultShort('hook');
  const ultNeed = document.createElement('span');
  ultNeed.className = 'touchUltNeed';
  ultNeed.setAttribute('aria-hidden', 'true');
  const ultKey = document.createElement('span');
  ultKey.className = 'touchKeyBadge isUltKey';
  ultKey.setAttribute('aria-hidden', 'true');
  ultKey.textContent = '5';
  const ultIcon = mountUltIcon(ultBtn);
  const ultFace: SkillCdFace = { icon: ultIcon, name: ultNameEl, wipe: ultNeed, time: ultNeed };
  ultBtn.append(ultNameEl, ultNeed, ultKey);
  const ultTodo = document.createElement('div');
  ultTodo.className = 'touchUltTodo';
  ultTodo.textContent = ULT_TODO_COPY;
  ultWrap.append(ultLabel, ultRing, ultBtn, ultTodo);

  const hideTodo = (): void => {
    if (todoTimer) {
      window.clearTimeout(todoTimer);
      todoTimer = 0;
    }
    ultTodo.classList.remove('isOn');
  };

  const showTodo = (): void => {
    hideTodo();
    ultTodo.textContent = ULT_TODO_COPY;
    ultTodo.classList.add('isOn');
    todoTimer = window.setTimeout(() => {
      todoTimer = 0;
      ultTodo.classList.remove('isOn');
    }, 1100);
  };

  const hideTip = (): void => {
    if (holdTimer) {
      window.clearTimeout(holdTimer);
      holdTimer = 0;
    }
    holdSlot = 0;
    tip.hide();
  };

  const showTip = (slot: SkillSlot, btn: HTMLElement): void => {
    tip.show(btn, skillTipCopy(hero, slot));
  };

  const beginHold = (slot: SkillSlot, btn: HTMLElement): void => {
    hideTip();
    holdSlot = slot;
    if (holdMs <= 0) {
      showTip(slot, btn);
      return;
    }
    holdTimer = window.setTimeout(() => {
      holdTimer = 0;
      showTip(slot, btn);
    }, holdMs);
  };

  skills.appendChild(ultWrap);

  ultBtn.addEventListener('pointerdown', (ev: PointerEvent) => {
    if (ev.pointerType === 'mouse' && ev.button === 2) {
      ev.preventDefault();
      ev.stopPropagation();
      hideTip();
      bus.pushCancel();
      return;
    }
    if (ev.pointerType === 'mouse' && ev.button !== 0) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    lastPointerDownAt = performance.now();
    bus.pushSkill(5, { viaUiButton: true, pointerType: ev.pointerType });
    try {
      ultBtn.setPointerCapture(ev.pointerId);
    } catch {
      // 启动自测可能未接入文档。
    }
    beginHold(5, ultBtn);
  });
  ultBtn.addEventListener('click', (ev: MouseEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (performance.now() - lastPointerDownAt < 400) {
      return;
    }
    bus.pushSkill(5, { viaUiButton: true, pointerType: 'mouse' });
  });
  ultBtn.addEventListener('pointerup', (ev: PointerEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    hideTip();
  });
  ultBtn.addEventListener('pointercancel', () => {
    hideTip();
  });
  ultBtn.addEventListener('contextmenu', (ev: Event) => {
    ev.preventDefault();
  });

  for (let slot = 1; slot <= 4; slot += 1) {
    const slotWrap = document.createElement('div');
    slotWrap.className = 'touchSkillSlot';
    slotWrap.dataset.slotWrap = String(slot);
    const labelEl = document.createElement('span');
    labelEl.className = 'touchSkillLabel';
    labelEl.dataset.slotLabel = String(slot);
    labelEl.setAttribute('aria-hidden', 'true');
    labelEl.textContent = skillNames('hook')[slot - 1] ?? String(slot);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'touchSkillBtn';
    btn.dataset.touchControl = 'skill';
    btn.dataset.slot = String(slot);
    faces.push(createSkillCdFace(btn, skillShorts('hook')[slot - 1] ?? String(slot)));
    const keyBadge = document.createElement('span');
    keyBadge.className = 'touchKeyBadge';
    keyBadge.setAttribute('aria-hidden', 'true');
    keyBadge.textContent = String(slot);
    btn.appendChild(keyBadge);
    btn.addEventListener('pointerdown', (ev: PointerEvent) => {
      if (ev.pointerType === 'mouse' && ev.button === 2) {
        ev.preventDefault();
        ev.stopPropagation();
        hideTip();
        bus.pushCancel();
        return;
      }
      if (ev.pointerType === 'mouse' && ev.button !== 0) {
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      lastPointerDownAt = performance.now();
      bus.pushSkill(slot as SkillSlot, { viaUiButton: true, pointerType: ev.pointerType });
      try {
        btn.setPointerCapture(ev.pointerId);
      } catch {
        // 未接入文档时（启动自测）没有捕获，松开靠 pointerup。
      }
      beginHold(slot as SkillSlot, btn);
    });
    btn.addEventListener('click', (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (performance.now() - lastPointerDownAt < 400) {
        return;
      }
      bus.pushSkill(slot as SkillSlot, { viaUiButton: true, pointerType: 'mouse' });
    });
    btn.addEventListener('pointerup', (ev: PointerEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      hideTip();
    });
    btn.addEventListener('pointercancel', () => {
      hideTip();
    });
    btn.addEventListener('contextmenu', (ev: Event) => {
      ev.preventDefault();
    });
    slotWrap.append(labelEl, btn);
    skills.appendChild(slotWrap);
    slotWraps.push(slotWrap);
    labels.push(labelEl);
    buttons.push(btn);
  }

  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'touchCancel';
  cancel.dataset.touchControl = 'cancel';
  cancel.hidden = true;
  cancel.textContent = '取消';
  cancel.addEventListener('pointerdown', (ev: PointerEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    hideTip();
    bus.pushCancel();
  });

  /** 拇指容差（px）：点在圆形技能键边缘外侧或两键缝隙内时，自动吸附触发最近技能键，彻底消除手机端按空。 */
  const SKILL_HIT_SLOP_PX = 18;
  let slopPressedBtn: HTMLButtonElement | null = null;
  const clearSlopPress = (): void => {
    if (slopPressedBtn) {
      slopPressedBtn.classList.remove('isTapFlash');
      slopPressedBtn = null;
    }
  };

  skills.addEventListener('pointerdown', (ev: PointerEvent) => {
    if (ev.target === cancel || (ev.target instanceof Element && ev.target.closest('button'))) {
      return;
    }
    if (ev.pointerType === 'mouse' && ev.button === 2) {
      ev.preventDefault();
      ev.stopPropagation();
      hideTip();
      bus.pushCancel();
      return;
    }
    if (ev.pointerType === 'mouse' && ev.button !== 0) {
      return;
    }
    const candidates: Array<{ slot: SkillSlot; btn: HTMLButtonElement }> = [
      { slot: 5, btn: ultBtn },
      ...buttons.map((btn, idx) => ({ slot: (idx + 1) as SkillSlot, btn })),
    ];
    let best: { slot: SkillSlot; btn: HTMLButtonElement; edgeDist: number } | null = null;
    for (const item of candidates) {
      const rect = item.btn.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        continue;
      }
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const radius = Math.min(rect.width, rect.height) / 2;
      const edgeDist = Math.hypot(ev.clientX - cx, ev.clientY - cy) - radius;
      if (!best || edgeDist < best.edgeDist) {
        best = { slot: item.slot, btn: item.btn, edgeDist };
      }
    }
    if (!best || best.edgeDist > SKILL_HIT_SLOP_PX) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    lastPointerDownAt = performance.now();
    clearSlopPress();
    slopPressedBtn = best.btn;
    slopPressedBtn.classList.add('isTapFlash');
    bus.pushSkill(best.slot, { viaUiButton: true, pointerType: ev.pointerType });
    try {
      skills.setPointerCapture(ev.pointerId);
    } catch {
      // 启动自测可能未接入文档。
    }
    beginHold(best.slot, best.btn);
  });
  skills.addEventListener('pointerup', () => {
    clearSlopPress();
    hideTip();
  });
  skills.addEventListener('pointercancel', () => {
    clearSlopPress();
    hideTip();
  });

  const onGlobalRelease = (): void => {
    clearSlopPress();
    hideTip();
  };
  window.addEventListener('pointerup', onGlobalRelease);
  window.addEventListener('pointercancel', onGlobalRelease);

  cancelBtn = cancel;
  skills.appendChild(cancel);
  const stick = createAimStick(root, bus, { forceOn: opts.forceStick === true });
  root.append(skills);
  host.appendChild(root);
  preventPageGestures();

  const placeCancel = (slot: number): void => {
    if (!isSkillSlot(slot)) {
      cancel.hidden = true;
      return;
    }
    const targetEl = slot === 5 ? ultWrap : slotWraps[slot - 1];
    cancel.hidden = false;
    cancel.style.left = `${targetEl.offsetLeft + targetEl.offsetWidth / 2}px`;
    cancel.style.top = `${targetEl.offsetTop - 7}px`;
    cancel.style.bottom = 'auto';
  };

  return {
    showTodo,
    releaseStick: () => {
      stick.release();
    },
    sync: (status: TouchPadStatus) => {
      hero = status.hero ?? 'hook';
      const tutSlot = status.tutorialSlot ?? 0;
      root.classList.toggle('isFineTune', status.fineTuneOn);
      stick.setEnabled(status.stickEnabled !== false);
      placeCancel(status.aimingSlot);
      const shorts = skillShorts(hero);
      const names = skillNames(hero);
      for (let i = 0; i < buttons.length; i += 1) {
        const slot = (i + 1) as SkillSlot;
        const remain = status.skillCds[i] ?? 0;
        const isSlotAiming = status.aimingSlot === slot || status.windupSlot === slot;
        const nextLabel = names[i] ?? shorts[i] ?? String(slot);
        cdTotals[i] = nextSkillCdTotal(remain, cdTotals[i]);
        faces[i].name.textContent = shorts[i] ?? String(slot);
        if (labels[i].textContent !== nextLabel) {
          labels[i].textContent = nextLabel;
        }
        buttons[i].setAttribute('aria-label', nextLabel);
        bindSkillIcon(faces[i], skillIconUrl(hero, slot));
        buttons[i].classList.toggle('isAiming', isSlotAiming);
        buttons[i].classList.toggle('isTutorialFocus', tutSlot === slot);
        syncSkillCdFace(buttons[i], faces[i], remain, cdTotals[i]);
        slotWraps[i].classList.toggle('isAiming', isSlotAiming);
        slotWraps[i].classList.toggle('isCancelAbove', status.aimingSlot === slot);
        slotWraps[i].classList.toggle('isTutorialFocus', tutSlot === slot);
        slotWraps[i].classList.toggle('isCd', remain > 0);
      }
      const energy = Math.max(0, Math.min(ULT_ENERGY_MAX, status.energy ?? 0));
      const filled = energy >= ULT_ENERGY_MAX - 1e-6;
      const isUltAiming = status.aimingSlot === 5 || status.windupSlot === 5;
      const canCastUlt = isUltAiming || (filled && heroHasUlt(hero) && !status.ultBlocked);
      const ultUrl = skillIconUrl(hero, 5);
      if (ultUrl) {
        bindSkillIcon(ultFace, ultUrl);
      } else {
        if (ultIcon.dataset.iconUrl) {
          ultIcon.dataset.iconUrl = '';
          ultIcon.removeAttribute('src');
        }
        ultIcon.hidden = true;
        ultIcon.classList.add('isMiss');
        ultBtn.classList.remove('hasIcon');
      }
      const nextUltLabel = ultName(hero);
      if (ultLabel.textContent !== nextUltLabel) {
        ultLabel.textContent = nextUltLabel;
      }
      ultNameEl.textContent = ultShort(hero);
      ultBtn.setAttribute('aria-label', nextUltLabel);
      ultBtn.setAttribute('aria-disabled', canCastUlt ? 'false' : 'true');
      ultBtn.classList.toggle('isAiming', isUltAiming);
      ultBtn.classList.toggle('isTutorialFocus', tutSlot === 5);
      ultBtn.classList.toggle('isReady', canCastUlt);
      ultBtn.classList.toggle('isUnavailable', !canCastUlt);
      ultWrap.classList.toggle('isHook', heroHasUlt(hero));
      ultWrap.classList.toggle('isAiming', isUltAiming);
      ultWrap.classList.toggle('isCancelAbove', status.aimingSlot === 5);
      ultWrap.classList.toggle('isTutorialFocus', tutSlot === 5);
      ultWrap.classList.toggle('isReady', canCastUlt);
      ultWrap.classList.toggle('isUnavailable', !canCastUlt);
      ultRing.style.setProperty('--ult-energy', (energy / ULT_ENERGY_MAX).toFixed(4));
      ultNeed.textContent = filled ? '' : String(Math.floor(energy));
      if (tip.isOn() && isSkillSlot(holdSlot)) {
        tip.syncCopy(skillTipCopy(hero, holdSlot));
      } else if (tip.isOn()) {
        tip.relayout();
      }
    },
  };
}
