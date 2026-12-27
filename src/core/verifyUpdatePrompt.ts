import {
  POLL_MS,
  groupVersions,
  parseLatestVersion,
  summarizeForPlayer,
  type AppVersions,
  type VersionGroup,
  type VersionState,
} from '../ui/appVersion';
import { createUpdatePrompt } from '../ui/updatePrompt';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function group(partial: Partial<VersionGroup> & Pick<VersionGroup, 'summaries'>): VersionGroup {
  return {
    version: '0.0.70',
    date: '2026-11-12',
    ids: ['v-test'],
    ...partial,
  };
}

function mockVersions(pending: VersionGroup[], onApply?: () => void): AppVersions {
  const state: VersionState = {
    entries: [],
    grouped: pending,
    history: pending,
    installed: pending[0] ?? null,
    pending,
    flash: '',
  };
  return {
    getState: () => state,
    subscribe: () => () => {},
    refresh: async () => {},
    loadHistory: async () => {},
    checkUpdate: async () => {},
    applyUpdate: async () => {
      onApply?.();
    },
    dispose: () => {},
  };
}

function mountHost(width: number, height: number): HTMLDivElement {
  const host = document.createElement('div');
  host.style.cssText =
    `position:relative;width:${width}px;height:${height}px;overflow:hidden;` +
    '--hud-pad:8px;--hud-fab:28px;--hud-fab-gap:4px;' +
    '--hud-safe-top:0px;--hud-safe-right:0px;--hud-safe-bottom:0px;--hud-safe-left:0px';
  document.body.appendChild(host);
  return host;
}

function fullyInside(inner: DOMRect, outer: DOMRect, pad = 0.5): boolean {
  return (
    inner.top >= outer.top - pad &&
    inner.left >= outer.left - pad &&
    inner.bottom <= outer.bottom + pad &&
    inner.right <= outer.right + pad
  );
}

/** 有新版本弹框：更新钮在标题下、列表前；无更新不出现；点更新仍走 applyUpdate；且后台轮询符合 60s + latest.json 规范 + 玩家向图标精简更新日志。 */
export function verifyUpdatePrompt(): void {
  assert(POLL_MS >= 60_000, `版本轮询：POLL_MS 应 >= 60000ms（实际 ${POLL_MS}）`);
  const ptr = parseLatestVersion({ id: 'v0.0.168-test', version: '0.0.168', date: '2026-12-26' });
  assert(ptr !== null && ptr.id === 'v0.0.168-test', '版本指针：应正确解析有效 latest.json');
  assert(parseLatestVersion({ id: '', version: '0.0.1' }) === null, '版本指针：缺失字段应返回 null');

  // 玩家向更新日志精简：优先使用 highlights 图标要点；无 highlights 的长工程日志自动提炼为单行并把原文收入 details
  const groupedSample = groupVersions([
    {
      id: 'v0.0.169-test',
      version: '0.0.169',
      date: '2026-12-27',
      highlights: ['⚔️ 枪锋百炼熟练度与铭刻上线', '✨ 圣徽双印套装共鸣与注灵上线'],
      summary: '完整工程详述：枪锋熟练度、圣徽双印套装共鸣、三柱共振与更新日志精简。',
    },
    {
      id: 'v0.0.160-legacy',
      version: '0.0.160',
      date: '2026-12-18',
      summary:
        '「皇家马厩合成培养升级」：1) 很长的历史工程描述文本，包含大量数字、路径、测试门禁与实现细节，超过八十个汉字不应直接撑爆玩家更新弹窗。',
    },
  ]);
  assert(
    groupedSample[0]!.summaries.length === 2 &&
      groupedSample[0]!.summaries[0]!.startsWith('⚔️') &&
      (groupedSample[0]!.details?.length ?? 0) === 1,
    '带 highlights 的版本应直接展示玩家图标要点，并将完整 summary 收纳进 details',
  );
  assert(
    groupedSample[1]!.summaries.length === 1 &&
      groupedSample[1]!.summaries[0]!.length <= 64 &&
      (groupedSample[1]!.details?.length ?? 0) === 1,
    `超长历史工程说明应自动精简为短句并保留 details（实际 ${groupedSample[1]!.summaries[0]}）`,
  );
  assert(
    summarizeForPlayer({ id: 'x', version: '0.0.1', date: '2026-01-01', summary: '短句原样保留' })[0] ===
      '短句原样保留',
    '简短 summary 应原样保留不改写',
  );

  const lines = ['头条说明', '第二条', '第三条'];
  const pending = [
    group({ version: '0.0.70', summaries: lines.slice(0, 2), ids: ['a'] }),
    group({ version: '0.0.69', summaries: lines.slice(2), ids: ['b'] }),
  ];
  let applied = 0;
  const host = mountHost(844, 390);
  const prompt = createUpdatePrompt(host, mockVersions(pending, () => {
    applied += 1;
  }));
  const card = host.querySelector<HTMLElement>('.updatePrompt');
  const title = host.querySelector<HTMLElement>('.updatePromptTitle');
  const btn = host.querySelector<HTMLButtonElement>('.updatePromptBtn');
  const list = host.querySelector<HTMLUListElement>('.updatePromptList');
  if (!card || !title || !btn || !list) {
    host.remove();
    throw new Error('更新弹框：有 pending 时应渲染标题、更新钮与列表');
  }
  assert(card.classList.contains('isOn'), '更新弹框：有 pending 应显示');
  assert(host.querySelectorAll('.updatePromptBtn').length === 1, '更新弹框：不得新增第二颗更新钮');
  assert(btn.textContent === '更新', '更新弹框：按钮文案仍是更新');
  const kids = [...card.children];
  assert(kids[0] === title, '更新弹框：标题应在最前');
  assert(kids[1] === btn, '更新弹框：更新钮应在标题后、列表前');
  assert(kids[2] === list, '更新弹框：版本列表应在更新钮之后');
  assert(kids.length === 3, '更新弹框：有更新时只应有标题、按钮、列表');
  const listText = [...list.querySelectorAll('li')].map((item) => item.textContent);
  assert(
    listText.join('|') === lines.join('|'),
    `更新弹框：列表内容与顺序应不变（实际 ${listText.join('|')}）`,
  );

  const titleBox = title.getBoundingClientRect();
  const btnBox = btn.getBoundingClientRect();
  const listBox = list.getBoundingClientRect();
  const cardBox = card.getBoundingClientRect();
  assert(btnBox.top + 0.5 >= titleBox.bottom, '更新弹框：布局上按钮应在标题之下');
  assert(listBox.top + 0.5 >= btnBox.bottom, '更新弹框：布局上列表应在按钮之下');
  assert(card.scrollTop === 0, '更新弹框：打开时卡片滚动应在顶部');
  assert(list.scrollTop === 0, '更新弹框：打开时列表滚动应在顶部');
  assert(fullyInside(btnBox, cardBox), '更新弹框：横屏矮窗初始位置应看得见更新钮');
  assert(btnBox.height >= 36, '更新弹框：更新钮应保持可点高度');

  btn.click();
  assert(applied === 1, '更新弹框：点击仍只调用一次 applyUpdate');
  prompt.dispose();
  host.remove();

  const longLines = Array.from({ length: 24 }, (_, i) => `说明 ${i + 1}`);
  const shortHost = mountHost(667, 320);
  const shortPrompt = createUpdatePrompt(shortHost, mockVersions([group({ summaries: longLines })]));
  const shortCard = shortHost.querySelector<HTMLElement>('.updatePrompt');
  const shortBtn = shortHost.querySelector<HTMLButtonElement>('.updatePromptBtn');
  const shortList = shortHost.querySelector<HTMLUListElement>('.updatePromptList');
  if (!shortCard || !shortBtn || !shortList) {
    shortHost.remove();
    throw new Error('更新弹框：矮窗长列表仍应有更新钮');
  }
  assert(shortCard.scrollTop === 0, '更新弹框：矮窗打开时卡片滚动在顶');
  assert(
    fullyInside(shortBtn.getBoundingClientRect(), shortCard.getBoundingClientRect()),
    '更新弹框：矮窗长列表初始滚动位置仍应看见更新钮',
  );
  assert(
    shortBtn.getBoundingClientRect().bottom <= shortList.getBoundingClientRect().top + 0.5,
    '更新弹框：矮窗长列表仍应先按钮后列表',
  );
  assert(
    shortList.scrollHeight > shortList.clientHeight - 1,
    '更新弹框：长列表应在按钮下方自己滚动，不把按钮顶出视野',
  );
  shortPrompt.dispose();
  shortHost.remove();

  const idleHost = mountHost(844, 390);
  const idle = createUpdatePrompt(idleHost, mockVersions([]));
  const idleCard = idleHost.querySelector<HTMLElement>('.updatePrompt');
  assert(!!idleCard && !idleCard.classList.contains('isOn'), '更新弹框：无 pending 不应显示');
  assert(!idleHost.querySelector('.updatePromptBtn'), '更新弹框：无更新状态不得出现更新钮');
  assert(!idleCard?.querySelector('.updatePromptList'), '更新弹框：无更新状态不渲染列表');
  idle.dispose();
  idleHost.remove();
}
