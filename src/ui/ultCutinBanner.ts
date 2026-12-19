import { heroAvatarUrl } from '../heroes/heroAvatars';
import { heroZh, type HeroId } from '../heroes/heroIds';
import { ultName } from '../heroes/kitLabels';

export type UltCutinStyle = {
  cry: string;
  primary: string;
  accent: string;
  deep: string;
};

/** 10 位骑士专属必杀斜切名牌视觉配色与战吼副标 */
export const ULT_CUTIN_STYLES: Record<HeroId, UltCutinStyle> = {
  hook: { cry: '铁骑破阵!', primary: '#d9383a', accent: '#f7d560', deep: '#3a0e13' },
  ring: { cry: '磁渊镇域!', primary: '#22b8aa', accent: '#f3d27a', deep: '#0e3034' },
  chain: { cry: '圣链裁决!', primary: '#32b364', accent: '#f5dc82', deep: '#0f321e' },
  nail: { cry: '铁壁撼岳!', primary: '#d97706', accent: '#fde68a', deep: '#2b1e10' },
  arc: { cry: '千雷惊影!', primary: '#38bdf8', accent: '#e0f2fe', deep: '#12284a' },
  well: { cry: '天罗缚骏!', primary: '#e58624', accent: '#fef08a', deep: '#3b180e' },
  mirror: { cry: '圣镜昭光!', primary: '#60a5fa', accent: '#ffffff', deep: '#1c3152' },
  quake: { cry: '陨星贯阵!', primary: '#f97316', accent: '#ffe082', deep: '#431808' },
  gale: { cry: '飓风卷刃!', primary: '#14b8a6', accent: '#ccfbf1', deep: '#0b3233' },
  prism: { cry: '星轨连折!', primary: '#d946ef', accent: '#fef08a', deep: '#310b4c' },
};

/** 非玩家必杀斜切名牌的空间裁剪距离（世界格）：大地图远端 AI 放大招不刷屏 */
export const ULT_CUTIN_SPATIAL_CUTOFF_GRID = 14;

export type UltCutinTriggerOpts = {
  hero: HeroId;
  isPlayer: boolean;
  isAlly?: boolean;
  pos?: { x: number; y: number };
  listenerPos?: { x: number; y: number };
};

export type UltCutinBanner = {
  root: HTMLDivElement;
  trigger: (opts: UltCutinTriggerOpts) => boolean;
  tick: (dt: number) => void;
  clear: () => void;
  isActive: () => boolean;
  activeCount: () => number;
  dispose: () => void;
};

type CutinSlotEls = {
  card: HTMLDivElement;
  avatar: HTMLImageElement;
  meta: HTMLSpanElement;
  title: HTMLSpanElement;
  cry: HTMLSpanElement;
  remain: number;
  duration: number;
  leaving: boolean;
};

function createSlotEl(side: 'left' | 'right'): CutinSlotEls {
  const card = document.createElement('div');
  card.className = `ultCutinCard ${side === 'left' ? 'isLeft' : 'isRight'}`;
  card.dataset.ultCutinSide = side;
  card.hidden = true;

  const badge = document.createElement('div');
  badge.className = 'ultCutinPortrait';
  const avatar = document.createElement('img');
  avatar.className = 'ultCutinImg';
  avatar.alt = '';
  avatar.draggable = false;
  badge.appendChild(avatar);

  const text = document.createElement('div');
  text.className = 'ultCutinText';
  const metaRow = document.createElement('div');
  metaRow.className = 'ultCutinMetaRow';
  const meta = document.createElement('span');
  meta.className = 'ultCutinMeta';
  const cry = document.createElement('span');
  cry.className = 'ultCutinCry';
  metaRow.append(meta, cry);

  const title = document.createElement('span');
  title.className = 'ultCutinTitle';
  text.append(metaRow, title);

  const sheen = document.createElement('span');
  sheen.className = 'ultCutinSheen';
  sheen.setAttribute('aria-hidden', 'true');

  card.append(badge, text, sheen);
  return {
    card,
    avatar,
    meta,
    title,
    cry,
    remain: 0,
    duration: 1.0,
    leaving: false,
  };
}

/**
 * 极轻不挡视野的 10 英雄必杀斜切名牌演出层：
 * - 固定于顶栏下方左右两侧窄带（高度 52px，pointer-events: none），绝不遮挡战场中央与底部触控区；
 * - 玩家必杀从左侧斜切滑入（1.15s），近距友/敌必杀从右侧紧凑滑入（0.95s），大地图 14 格外远端 AI 自动忽略；
 * - 逐帧由主循环 tick(dt) 驱动，回大厅/重开即时清零零残留。
 */
export function createUltCutinBanner(host: HTMLElement): UltCutinBanner {
  const root = document.createElement('div');
  root.className = 'ultCutinLayer';
  root.dataset.ultCutinLayer = '1';
  root.setAttribute('aria-hidden', 'true');

  const leftSlot = createSlotEl('left');
  const rightSlot = createSlotEl('right');
  root.append(leftSlot.card, rightSlot.card);
  host.appendChild(root);

  const slots = [leftSlot, rightSlot] as const;

  const hideSlot = (slot: CutinSlotEls): void => {
    slot.remain = 0;
    slot.leaving = false;
    slot.card.hidden = true;
    slot.card.classList.remove('isOn', 'isLeaving', 'isPlayer', 'isEnemy', 'isAlly');
  };

  return {
    root,
    trigger({ hero, isPlayer, isAlly = false, pos, listenerPos }) {
      if (!isPlayer && pos && listenerPos) {
        const dist = Math.hypot(pos.x - listenerPos.x, pos.y - listenerPos.y);
        if (dist > ULT_CUTIN_SPATIAL_CUTOFF_GRID) {
          return false;
        }
      }
      const slot = isPlayer ? leftSlot : rightSlot;
      const st = ULT_CUTIN_STYLES[hero];
      const url = heroAvatarUrl(hero);
      if (slot.avatar.dataset.avatarUrl !== url) {
        slot.avatar.dataset.avatarUrl = url;
        slot.avatar.src = url;
      }
      slot.card.style.setProperty('--cutin-primary', st.primary);
      slot.card.style.setProperty('--cutin-accent', st.accent);
      slot.card.style.setProperty('--cutin-deep', st.deep);
      slot.card.dataset.hero = hero;
      slot.meta.textContent = isPlayer
        ? `必杀 · ${heroZh(hero)}`
        : isAlly
          ? `友骑 · ${heroZh(hero)}`
          : `敌袭 · ${heroZh(hero)}`;
      slot.cry.textContent = st.cry;
      slot.title.textContent = ultName(hero);
      slot.duration = isPlayer ? 1.15 : 0.95;
      slot.remain = slot.duration;
      slot.leaving = false;

      slot.card.hidden = false;
      slot.card.classList.remove('isOn', 'isLeaving', 'isPlayer', 'isEnemy', 'isAlly');
      slot.card.classList.add(isPlayer ? 'isPlayer' : isAlly ? 'isAlly' : 'isEnemy');
      // 触发重排以重播连续大招时的斜切入场动效
      void slot.card.offsetWidth;
      slot.card.classList.add('isOn');
      return true;
    },
    tick(dt) {
      const step = Math.max(0, Math.min(dt, 0.05));
      for (const slot of slots) {
        if (slot.remain <= 0) {
          continue;
        }
        slot.remain = Math.max(0, slot.remain - step);
        if (!slot.leaving && slot.remain <= 0.24) {
          slot.leaving = true;
          slot.card.classList.add('isLeaving');
        }
        if (slot.remain <= 0) {
          hideSlot(slot);
        }
      }
    },
    clear() {
      hideSlot(leftSlot);
      hideSlot(rightSlot);
    },
    isActive: () => leftSlot.remain > 0 || rightSlot.remain > 0,
    activeCount: () => (leftSlot.remain > 0 ? 1 : 0) + (rightSlot.remain > 0 ? 1 : 0),
    dispose() {
      hideSlot(leftSlot);
      hideSlot(rightSlot);
      root.remove();
    },
  };
}
