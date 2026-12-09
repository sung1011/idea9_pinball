import {
  DEFAULT_MATCH_MODE,
  isBounty8Mode,
  isEightKill,
  isFourTeamsMode,
  isPveMode,
  isRoyalPoloMode,
  type MatchModeId,
} from '../core/matchMode';
import type { HeroId } from '../heroes/heroIds';

export type HelpCard = {
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  setHero: (hero: HeroId) => void;
  setMode: (mode: MatchModeId) => void;
};

export type HelpCardOpts = {
  onOpen?: () => void;
};

export const HELP_SHARED_LINES = [
  '骑士自动滑行，点地或摇杆只调整朝向；电脑用鼠标瞄准。',
  '技能按一下瞄准，再按一次释放；长按技能键查看效果。',
  '枪尖命中才造成普攻伤害，身体相撞只弹开。',
  '被击破后 5 秒回场，回场后 2 秒无敌。',
] as const;

export const HELP_EIGHT_KILL_LINE = '八杀：先到 8 杀获胜，时间到比杀数。';
export const HELP_CONTROL_POINT_LINE = '击破和占圈获得积分，先到 100 分获胜，时间到比分。';
export const HELP_ROYAL_POLO_LINE = '皇家马球：撞击或枪尖抽射战球攻入敌门，先入 3 球获胜。';
export const HELP_FOUR_TEAMS_LINE =
  '四军争霸：大地图 4 队混战（视角不缩放），战鼓烈焰缩圈，击破与圣物先夺 12 分获胜。';
export const HELP_BOUNTY8_LINE =
  '八骑赏金：8 骑各自为战（开局头顶 100 赏金），按双方赏金差 Elo 猎杀掠金并回血充能，先达 300 夺魁（前 3 获胜）。';
export const HELP_PVE_CH1_LINE =
  '战役·第一章（铁索断关）：指定满强化钩刺出战，冲阵撞飞步卒，依次拔除 3 座帅旗、推爆炎火油车轰开玄铁营门，诱使重锤督军撞柱或钩矛扯断铁链破防斩首！';
export const HELP_PVE_CH2_LINE =
  '战役·第二章（星磁双极）：指定满强化磁环出战，外环超导磁轨开【壁行】极速撞爆 4 列环城磁暴车，【辉环】罩护星盘车并用【斥波/沉磁井】推敌坠入虚空磁渊秒杀，最终推吸阴阳双子相撞触发正负湮灭破防！';
export const HELP_PVE_TUTORIAL_LINE =
  '新手引导（钩刺五技特训）：鼠标指引战马冲锋；按数字键 1–5 开启技能瞄准预览，移动鼠标对准目标后点击鼠标左键（或再按同键）释放，按鼠标右键取消瞄准。';

export function helpLines(mode: MatchModeId): readonly [string, string, string, string, string] {
  const modeLine = isEightKill(mode)
    ? HELP_EIGHT_KILL_LINE
    : isRoyalPoloMode(mode)
      ? HELP_ROYAL_POLO_LINE
      : isFourTeamsMode(mode)
        ? HELP_FOUR_TEAMS_LINE
        : isBounty8Mode(mode)
          ? HELP_BOUNTY8_LINE
          : mode === 'pveTutorial'
            ? HELP_PVE_TUTORIAL_LINE
            : mode === 'pveCh2'
              ? HELP_PVE_CH2_LINE
              : isPveMode(mode)
                ? HELP_PVE_CH1_LINE
                : HELP_CONTROL_POINT_LINE;
  return [
    HELP_SHARED_LINES[0],
    HELP_SHARED_LINES[1],
    HELP_SHARED_LINES[2],
    HELP_SHARED_LINES[3],
    modeLine,
  ];
}

/** 顶右 `?` 与设置「怎么玩」打开同一份说明卡；点空白或关闭钮收起。 */
export function createHelpCard(host: HTMLElement, opts?: HelpCardOpts): HelpCard {
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'helpFab';
  fab.textContent = '?';
  fab.setAttribute('data-touch-control', '');
  fab.setAttribute('aria-label', '怎么玩');
  fab.setAttribute('aria-haspopup', 'dialog');
  fab.setAttribute('aria-expanded', 'false');

  const overlay = document.createElement('div');
  overlay.className = 'helpOverlay';
  overlay.setAttribute('data-touch-control', '');

  const card = document.createElement('div');
  card.className = 'helpCard';

  const head = document.createElement('div');
  head.className = 'helpCardHead';
  const title = document.createElement('h2');
  title.textContent = '怎么玩';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'helpCardClose';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '关闭说明');
  head.append(title, closeBtn);

  const body = document.createElement('div');
  body.className = 'helpCardBody';

  let currentHero: HeroId = 'hook';
  let currentMode: MatchModeId = DEFAULT_MATCH_MODE;

  const fillBody = (hero: HeroId, mode: MatchModeId): void => {
    currentHero = hero;
    currentMode = mode;
    body.replaceChildren();
    const block = document.createElement('section');
    block.className = 'helpCardBlock';
    const list = document.createElement('ul');
    for (const line of helpLines(mode)) {
      const item = document.createElement('li');
      item.textContent = line;
      list.appendChild(item);
    }
    block.appendChild(list);
    body.appendChild(block);
  };

  fillBody('hook', DEFAULT_MATCH_MODE);

  card.append(head, body);
  overlay.appendChild(card);
  host.append(fab, overlay);

  const setOpen = (open: boolean): void => {
    overlay.classList.toggle('isOn', open);
    fab.classList.toggle('isOn', open);
    fab.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  const close = (): void => {
    setOpen(false);
  };

  const open = (): void => {
    opts?.onOpen?.();
    setOpen(true);
  };

  fab.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const next = !overlay.classList.contains('isOn');
    if (next) {
      open();
      return;
    }
    close();
  });
  closeBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    close();
  });
  overlay.addEventListener('pointerdown', (ev) => {
    if (ev.target === overlay) {
      ev.preventDefault();
      close();
    }
  });
  window.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key !== 'Escape' || !overlay.classList.contains('isOn')) {
        return;
      }
      ev.preventDefault();
      ev.stopImmediatePropagation();
      close();
    },
    true,
  );

  return {
    open,
    close,
    isOpen: () => overlay.classList.contains('isOn'),
    setHero: (hero) => {
      fillBody(hero, currentMode);
    },
    setMode: (mode) => {
      fillBody(currentHero, mode);
    },
  };
}
