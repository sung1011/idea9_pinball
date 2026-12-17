import { heroPassiveSlot } from '../heroes/heroArchetype';
import { HERO_IDS } from '../heroes/heroIds';
import { skillNames, skillTipCopy, skillTips } from '../heroes/kitLabels';
import { createActionBus } from '../input/actionBus';
import { createTouchPad } from '../input/touchPad';
import { SKILL_TIP_HOLD_MS } from '../ui/skillTip';
import type { SkillSlot } from '../input/actionTypes';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function firePointer(el: Element, type: string, pointerType: string): void {
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType,
      button: 0,
    }),
  );
}

/** 技能键长按约 0.4s 出骑士对外名 + 一行效果；短按仍立刻进瞄。 */
export function verifySkillTip(): void {
  assert(SKILL_TIP_HOLD_MS === 400, '技能提示：长按阈值应为 0.4s');

  for (const hero of HERO_IDS) {
    const names = skillNames(hero);
    const tips = skillTips(hero);
    const pSlot = heroPassiveSlot(hero);
    assert(names.length === 4 && tips.length === 4, `技能提示：${hero} 应有四槽文案`);
    for (let i = 0; i < 4; i += 1) {
      const slot = (i + 1) as SkillSlot;
      const copy = skillTipCopy(hero, slot);
      if (slot === pSlot) {
        assert(copy.name.startsWith('被动 · ') && copy.name.length > 5, `技能提示：${hero} 被动槽 ${slot} 应标被动前缀`);
        assert(copy.effect.length > 0 && !copy.effect.includes('\n'), `技能提示：${hero} 被动槽 ${slot} 应有一行效果`);
      } else {
        assert(copy.name === names[i] && copy.name.length > 0, `技能提示：${hero} ${slot} 应有对外名`);
        assert(copy.effect === tips[i] && copy.effect.length > 0, `技能提示：${hero} ${slot} 应有一行效果`);
        assert(!copy.effect.includes('\n'), `技能提示：${hero} ${slot} 效果应是一行`);
      }
    }
  }

  assert(skillTipCopy('hook', 1).name === '钩矛', '技能提示：钩刺 1 对外名应为钩矛');
  assert(
    skillTipCopy('hook', 1).effect.includes('拽至自身枪尖前') && skillTipCopy('hook', 1).effect.includes('贴脸'),
    '技能提示：钩矛效果应说明把敌骑拽至自身枪尖前贴脸留人',
  );
  assert(skillTipCopy('ring', 4).name === '囚环', '技能提示：磁环 4 对外名应为囚环');
  assert(skillTipCopy('ring', 4).effect.includes('物理关死出不去'), '技能提示：囚环应写物理关死出不去');
  assert(skillTipCopy('well', 1).name.includes('索爆'), '技能提示：井绳被动槽 1 对外名应含索爆');
  assert(skillTipCopy('well', 1).effect.includes('爆炸'), '技能提示：索爆一行效果应为脉冲爆炸');
  assert(skillTipCopy('well', 4).name === '回索', '技能提示：井绳 4 对外名应为回索');
  assert(skillTipCopy('well', 4).effect.includes('2'), '技能提示：回索一行效果应为定身 2 秒');
  assert(skillTipCopy('mirror', 1).name.includes('折光'), '技能提示：镜卫被动槽 1 对外名应含折光');
  assert(skillTipCopy('mirror', 3).name === '裂镜', '技能提示：镜卫 3 对外名应为裂镜');
  assert(skillTipCopy('mirror', 3).effect.includes('28'), '技能提示：裂镜一行效果应写自伤 28');
  assert(skillTipCopy('chain', 4).name === '扰锋', '技能提示：链生 4 对外名应为扰锋');
  assert(skillTipCopy('chain', 4).effect.includes('沉默'), '技能提示：扰锋一行效果应为范围沉默');

  const delayedHost = document.createElement('div');
  const delayedBus = createActionBus();
  createTouchPad(delayedHost, delayedBus);
  const delayedBtn = delayedHost.querySelector<HTMLButtonElement>('button.touchSkillBtn');
  if (!delayedBtn) {
    throw new Error('技能提示：四键应存在');
  }
  firePointer(delayedBtn, 'pointerdown', 'touch');
  const press = delayedBus.sample(0, 0);
  assert(press.skillPress === 1, '技能提示：按下应立刻推进 ActionBus，不挡进瞄');
  assert(!delayedHost.querySelector('.skillTip.isOn'), '技能提示：未满 0.4s 不应出浮层');
  firePointer(delayedBtn, 'pointerup', 'touch');
  assert(!delayedHost.querySelector('.skillTip.isOn'), '技能提示：松开应收起');

  const instantHost = document.createElement('div');
  const instantBus = createActionBus();
  const pad = createTouchPad(instantHost, instantBus, { holdMs: 0 });
  const btns = instantHost.querySelectorAll<HTMLButtonElement>('button.touchSkillBtn');
  assert(btns.length === 3, '技能提示：应为三主动技能键');
  assert(Boolean(instantHost.querySelector('[data-passive-badge="1"]')), '技能提示：应有独立被动徽章');
  firePointer(btns[0], 'pointerdown', 'mouse');
  assert(instantBus.sample(0, 0).skillPress === 1, '技能提示：鼠标按住也应立刻进瞄');
  const tip = instantHost.querySelector<HTMLElement>('.skillTip.isOn');
  if (!tip) {
    throw new Error('技能提示：满阈值应出浮层');
  }
  const name = tip.querySelector('.skillTipName')?.textContent ?? '';
  const effect = tip.querySelector('.skillTipEffect')?.textContent ?? '';
  assert(name === '钩矛', '技能提示：浮层标题应为骑士对外名');
  assert(effect.length > 0 && !effect.includes('\n'), '技能提示：浮层应有一行效果');

  pad.sync({
    aimingSlot: 0,
    skillCds: [8, 0, 0, 0],
    fineTuneOn: false,
    hero: 'hook',
  });
  assert(btns[0].classList.contains('isCd'), '技能提示：CD 中键应标 isCd');
  firePointer(btns[0], 'pointerup', 'mouse');
  firePointer(btns[0], 'pointerdown', 'mouse');
  assert(instantBus.sample(0, 0).skillPress === 1, '技能提示：CD 中仍应能按下进总线');
  assert(!!instantHost.querySelector('.skillTip.isOn'), '技能提示：CD 中长按仍应出浮层');
  firePointer(btns[0], 'pointercancel', 'mouse');
  assert(!instantHost.querySelector('.skillTip.isOn'), '技能提示：取消应按下收起');

  const overlapHost = document.createElement('div');
  overlapHost.style.cssText =
    'position:fixed;left:0;top:0;width:800px;height:450px;--hud-pad:8px;--hud-safe-top:0px;--hud-safe-right:0px;--hud-safe-bottom:0px;--hud-safe-left:0px';
  const overlapPad = createTouchPad(overlapHost, createActionBus(), { holdMs: 0 });
  document.body.appendChild(overlapHost);
  try {
    const overlapBtns = overlapHost.querySelectorAll<HTMLButtonElement>('button.touchSkillBtn');
    const overlapLabel2 = overlapHost.querySelector<HTMLElement>('.touchSkillLabel[data-slot-label="2"]');
    if (!overlapLabel2) {
      throw new Error('技能提示：2 技能上方应有常驻技能名');
    }
    overlapPad.sync({
      aimingSlot: 0,
      skillCds: [0, 0, 0, 0],
      fineTuneOn: false,
      hero: 'hook',
    });
    firePointer(overlapBtns[1], 'pointerdown', 'mouse');
    const idleTip = overlapHost.querySelector<HTMLElement>('.skillTip.isOn');
    if (!idleTip) {
      throw new Error('技能提示：常规态长按应看到浮层');
    }
    assert(
      idleTip.getBoundingClientRect().bottom <= overlapLabel2.getBoundingClientRect().top + 1,
      '技能提示：常规态长按浮层应位于常驻技能名上方，不遮挡常驻名',
    );
    firePointer(overlapBtns[1], 'pointerup', 'mouse');

    overlapPad.sync({
      aimingSlot: 2,
      skillCds: [0, 0, 0, 0],
      fineTuneOn: false,
      hero: 'hook',
    });
    firePointer(overlapBtns[1], 'pointerdown', 'mouse');
    const overlapTip = overlapHost.querySelector<HTMLElement>('.skillTip.isOn');
    const overlapCancel = overlapHost.querySelector<HTMLButtonElement>('.touchCancel');
    if (!overlapTip || !overlapCancel || overlapCancel.hidden) {
      throw new Error('技能提示：瞄准中长按应同时看到浮层与取消键');
    }
    overlapPad.sync({
      aimingSlot: 2,
      skillCds: [0, 0, 0, 0],
      fineTuneOn: false,
      hero: 'hook',
    });
    const tipBox = overlapTip.getBoundingClientRect();
    const cancelBox = overlapCancel.getBoundingClientRect();
    const aimingLabelBox = overlapLabel2.getBoundingClientRect();
    assert(
      tipBox.bottom <= cancelBox.top + 1,
      `技能提示：与取消键重叠时应再上移，不盖住取消 (tipBottom=${tipBox.bottom.toFixed(1)} cancelTop=${cancelBox.top.toFixed(1)})`,
    );
    assert(
      tipBox.bottom <= aimingLabelBox.top + 1,
      '技能提示：瞄准中长按浮层也应位于上移后的常驻技能名上方',
    );
    firePointer(overlapBtns[1], 'pointerup', 'mouse');
  } finally {
    overlapHost.remove();
  }
}
