import type { MatchSnapshot } from '../core/matchSession';
import type { SkillSlot } from '../input/actionTypes';

export type TutorialHudOpts = {
  onSkip: () => void;
};

export type TutorialHudSyncInput = {
  snap: MatchSnapshot;
  visible: boolean;
  aimingSlot: SkillSlot | 0;
  isBraking: boolean;
  canExit?: boolean;
};

export type TutorialHud = {
  sync: (input: TutorialHudSyncInput) => void;
  dispose: () => void;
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

/** 新骑授枪实战引导顶栏：实时响应玩家快捷键 1–5 瞄准态与鼠标释放双步进度；初始号首次必修，通关后重温可随时退出。 */
export function createTutorialHud(host: HTMLElement, opts: TutorialHudOpts): TutorialHud {
  const root = el('div', 'tutorialHudRoot');
  root.setAttribute('aria-live', 'polite');

  const card = el('div', 'tutorialBannerCard');

  const headRow = el('div', 'tutorialHeadRow');
  const headLeft = el('div', 'tutorialHeadLeft');
  const badge = el('span', 'tutorialBadge');
  const dotsRow = el('div', 'tutorialDotsRow');
  const dots: HTMLSpanElement[] = [];
  for (let i = 0; i < 6; i += 1) {
    const d = el('span', 'tutorialDot');
    dots.push(d);
    dotsRow.appendChild(d);
  }
  const titleEl = el('strong', 'tutorialTitle');
  headLeft.append(badge, dotsRow, titleEl);

  const skipBtn = el('button', 'tutorialSkipBtn', '退出引导 →');
  skipBtn.type = 'button';
  skipBtn.dataset.touchControl = 'tutorial-skip';
  skipBtn.dataset.tutorialAction = 'skip';
  skipBtn.setAttribute('aria-label', '退出新手引导返回主大厅');
  skipBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    opts.onSkip();
  });
  headRow.append(headLeft, skipBtn);

  // 实时交互键鼠配合双步条
  const comboRow = el('div', 'tutorialComboRow');
  const step1Box = el('div', 'tutorialStepPill');
  const step1Key = el('span', 'tutorialKeycap');
  const step1Text = el('span', 'tutorialStepText');
  step1Box.append(step1Key, step1Text);

  const arrowSep = el('span', 'tutorialComboArrow', '➔');

  const step2Box = el('div', 'tutorialStepPill');
  const step2Mouse = el('span', 'tutorialMouseCap');
  const step2Text = el('span', 'tutorialStepText');
  step2Box.append(step2Mouse, step2Text);

  comboRow.append(step1Box, arrowSep, step2Box);

  const subTipEl = el('div', 'tutorialSubTip');

  card.append(headRow, comboRow, subTipEl);
  root.appendChild(card);
  host.appendChild(root);

  return {
    sync({ snap, visible, aimingSlot, isBraking, canExit = false }) {
      const tut = snap.pve?.tutorial;
      if (!visible || snap.mode !== 'pveTutorial' || !tut || snap.phase === 'result') {
        root.classList.remove('isOn');
        return;
      }
      root.classList.add('isOn');
      skipBtn.hidden = !canExit;

      badge.textContent = tut.badge;
      titleEl.textContent = tut.title;
      for (let i = 0; i < dots.length; i += 1) {
        dots[i].classList.toggle('isDone', i < tut.stepIndex);
        dots[i].classList.toggle('isActive', i === tut.stepIndex);
      }

      if (tut.keySlot === 0) {
        step1Key.textContent = '🖱️ 鼠标';
        step1Key.classList.remove('isKeyNum');
        step1Text.textContent = tut.step1Text;
        step1Box.classList.add('isActive');
        step1Box.classList.remove('isDone');

        step2Mouse.textContent = '🎯 冲撞';
        step2Text.textContent = tut.step2Text;
        step2Box.classList.remove('isActive', 'isDone');
      } else {
        const step1Ready =
          aimingSlot === tut.keySlot || (tut.keySlot === 4 && isBraking);
        step1Key.classList.add('isKeyNum');
        step1Key.textContent = step1Ready ? `✓ [${tut.keyLabel}]` : `[${tut.keyLabel}] 键`;
        step1Text.textContent = step1Ready
          ? tut.keySlot === 4 && isBraking
            ? '急刹蓄力中！'
            : `已开启【${tut.skillName}】瞄准`
          : tut.step1Text;
        step1Box.classList.toggle('isDone', step1Ready);
        step1Box.classList.toggle('isActive', !step1Ready);

        step2Mouse.textContent = '🖱️ 左键';
        step2Text.textContent = tut.step2Text;
        step2Box.classList.toggle('isActive', step1Ready);
        step2Box.classList.remove('isDone');
      }

      subTipEl.textContent = `💡 ${tut.subTip}`;
    },
    dispose() {
      root.remove();
    },
  };
}
