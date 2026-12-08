import { isPveMode } from '../core/matchMode';
import type { MatchSnapshot } from '../core/matchSession';

export type PveHud = {
  sync: (snap: MatchSnapshot, visible: boolean) => void;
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

function renderHighlightedTip(container: HTMLElement, raw: string): void {
  container.replaceChildren();
  const parts = raw.split(/(【[^】]+】)/g);
  for (const part of parts) {
    if (!part) {
      continue;
    }
    if (part.startsWith('【') && part.endsWith('】')) {
      container.appendChild(el('span', 'pveSkillHighlight', part));
    } else {
      container.appendChild(document.createTextNode(part));
    }
  }
}

export function createPveHud(host: HTMLElement): PveHud {
  const root = el('div', 'pveHudRoot');
  root.setAttribute('aria-live', 'polite');

  // 左上小地图正下方：紧凑战场军令卷轴卡（醒目分色标出当前幕主目标）
  const orderCard = el('div', 'pveOrderCard');
  const orderHead = el('div', 'pveOrderHead');
  const actChip = el('span', 'pveActChip');
  const livesChip = el('span', 'pveLivesChip');
  orderHead.append(actChip, livesChip);

  const goalBox = el('div', 'pveGoalBox');
  const goalTop = el('div', 'pveGoalTop');
  const goalTag = el('span', 'pveGoalTag', '主目标');
  const goalCount = el('span', 'pveGoalCount');
  goalTop.append(goalTag, goalCount);
  const objTitle = el('div', 'pveObjectiveTitle');
  const progTrack = el('div', 'pveProgTrack');
  const progFill = el('div', 'pveProgFill');
  progTrack.appendChild(progFill);
  goalBox.append(goalTop, objTitle, progTrack);

  const tipText = el('div', 'pveHookTip');

  const urgentStrip = el('div', 'pveUrgentStrip');
  const urgentLabel = el('span', 'pveUrgentLabel');
  const urgentTimer = el('strong', 'pveUrgentTimer');
  urgentStrip.append(urgentLabel, urgentTimer);

  const comboPill = el('div', 'pveComboPill');

  orderCard.append(orderHead, goalBox, urgentStrip, tipText, comboPill);

  // 顶中计分胶囊正下方：第三幕主帅 Boss 血条 + 白色玄铁架势护甲条
  const bossWrap = el('div', 'pveBossBar');
  const bossTop = el('div', 'pveBossTop');
  const bossName = el('strong', 'pveBossName');
  const bossHpNum = el('span', 'pveBossHpNum');
  bossTop.append(bossName, bossHpNum);

  const bossHpTrack = el('div', 'pveBossHpTrack');
  const bossHpFill = el('div', 'pveBossHpFill');
  bossHpTrack.appendChild(bossHpFill);

  const bossPostureRow = el('div', 'pveBossPostureRow');
  const bossPostureTag = el('span', 'pveBossPostureLabel', '架势');
  const bossPostureTrack = el('div', 'pveBossPostureTrack');
  const bossPostureFill = el('div', 'pveBossPostureFill');
  bossPostureTrack.appendChild(bossPostureFill);
  bossPostureRow.append(bossPostureTag, bossPostureTrack);

  const bossStateTag = el('div', 'pveBossStateTag');
  bossWrap.append(bossTop, bossHpTrack, bossPostureRow, bossStateTag);

  root.append(orderCard, bossWrap);
  host.appendChild(root);

  let lastTipRaw = '';

  return {
    sync(snap, visible) {
      const pve = snap.pve;
      if (!visible || !isPveMode(snap.mode) || !pve || snap.mode === 'pveTutorial' || Boolean(pve.tutorial)) {
        root.classList.remove('isOn');
        return;
      }
      root.classList.add('isOn');

      orderCard.dataset.tone = pve.objectiveTone;
      actChip.textContent = pve.actBadge;
      livesChip.textContent = `战旗 ${'♥'.repeat(Math.max(0, pve.livesLeft))}${'♡'.repeat(Math.max(0, pve.maxLives - pve.livesLeft))}`;
      objTitle.textContent = pve.objectiveTitle;
      goalCount.textContent = pve.objectiveCountText;

      const pct = Math.max(
        6,
        Math.min(100, (pve.objectiveProgress / Math.max(1, pve.objectiveTarget)) * 100),
      );
      progFill.style.width = `${pct}%`;
      if (pve.hookTip !== lastTipRaw) {
        lastTipRaw = pve.hookTip;
        renderHighlightedTip(tipText, pve.hookTip);
      }

      if (pve.urgent) {
        urgentStrip.classList.add('isOn');
        urgentStrip.classList.toggle('isDone', pve.urgent.completed);
        urgentStrip.classList.toggle('isFail', pve.urgent.failed);
        if (pve.urgent.completed) {
          urgentLabel.textContent = pve.urgent.hudDoneLabel ?? '★ 紧急军令已达成：敌帅断援';
          urgentTimer.textContent = '完成';
        } else if (pve.urgent.failed) {
          urgentLabel.textContent = pve.urgent.hudFailLabel ?? '紧急军令超时：传令骑脱逃';
          urgentTimer.textContent = '失败';
        } else {
          urgentLabel.textContent = pve.urgent.hudActiveLabel ?? '⚡紧急：追截赤羽传令骑';
          urgentTimer.textContent = `${Math.ceil(pve.urgent.remainSec)}s`;
        }
      } else {
        urgentStrip.classList.remove('isOn', 'isDone', 'isFail');
      }

      if (pve.combo >= 3) {
        comboPill.classList.add('isOn');
        comboPill.textContent = `${pve.combo} 连破!（总斩 ${pve.kills}）`;
      } else {
        comboPill.classList.remove('isOn');
      }

      if (pve.boss) {
        bossWrap.classList.add('isOn');
        bossWrap.classList.toggle('isBroken', pve.boss.brokenRemain > 0);
        bossName.textContent = pve.boss.name;
        bossHpNum.textContent = `${pve.boss.hp} / ${pve.boss.maxHp}`;
        const hpPct = Math.max(0, Math.min(100, (pve.boss.hp / Math.max(1, pve.boss.maxHp)) * 100));
        bossHpFill.style.width = `${hpPct}%`;

        const posPct = Math.max(
          0,
          Math.min(100, (pve.boss.posture / Math.max(1, pve.boss.maxPosture)) * 100),
        );
        bossPostureFill.style.width = `${posPct}%`;
        bossStateTag.textContent = pve.boss.stateTag;
      } else {
        bossWrap.classList.remove('isOn', 'isBroken');
      }
    },
    dispose() {
      root.remove();
    },
  };
}
