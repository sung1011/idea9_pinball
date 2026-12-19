import { displaySlotToCanonical } from '../heroes/heroArchetype';
import type { HeroId } from '../heroes/heroIds';
import { screenToLogical, type WorldTransform } from '../render/worldTransform';
import { clientToHostLocal } from '../ui/stageLayout';
import { isAimUiTarget, type ActionBus } from './actionBus';
import type { SkillSlot } from './actionTypes';

const SKILL_KEYS: Record<string, SkillSlot> = {
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
};

/** 触屏位移超过此像素视为滑动（只改瞄准），否则视为点空白。 */
export const TOUCH_AIM_TAP_SLOP_PX = 12;

type TouchAimStroke = {
  pointerId: number;
  startX: number;
  startY: number;
  dragged: boolean;
};

type MouseTrailPoint = {
  clientX: number;
  clientY: number;
  worldX: number;
  worldY: number;
  distToHud: number;
  t: number;
};

const SKILL_HUD_GUARD_LEFT_PX = 34;
const SKILL_HUD_GUARD_TOP_PX = 58;
const SKILL_HUD_GUARD_OUTER_PX = 28;
const SKILL_HUD_ARENA_MIN_DIST_PX = 90;

function isTouchPointer(ev: PointerEvent): boolean {
  return ev.pointerType === 'touch';
}

function getSkillHudRect(canvas: HTMLCanvasElement): DOMRect | null {
  const host = canvas.parentElement;
  if (!host) {
    return null;
  }
  const hostRect = host.getBoundingClientRect();
  if (hostRect.width < 420 || hostRect.height < 240) {
    return null;
  }
  const skills = host.querySelector<HTMLElement>('.touchSkills');
  if (!skills) {
    return null;
  }
  const rect = skills.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || rect.width >= hostRect.width * 0.85) {
    return null;
  }
  return rect;
}

function isInsideSkillHudGuard(rect: DOMRect, clientX: number, clientY: number): boolean {
  return (
    clientX >= rect.left - SKILL_HUD_GUARD_LEFT_PX &&
    clientX <= rect.right + SKILL_HUD_GUARD_OUTER_PX &&
    clientY >= rect.top - SKILL_HUD_GUARD_TOP_PX &&
    clientY <= rect.bottom + SKILL_HUD_GUARD_OUTER_PX
  );
}

function distToRect(rect: DOMRect, clientX: number, clientY: number): number {
  const dx = clientX < rect.left ? rect.left - clientX : clientX > rect.right ? clientX - rect.right : 0;
  const dy = clientY < rect.top ? rect.top - clientY : clientY > rect.bottom ? clientY - rect.bottom : 0;
  return Math.hypot(dx, dy);
}

function trackPointer(
  ev: PointerEvent,
  canvas: HTMLCanvasElement,
  getTransform: () => WorldTransform,
  bus: ActionBus,
  screenToLogicalOverride?: (sx: number, sy: number) => { x: number; y: number },
): { x: number; y: number } | null {
  if (isAimUiTarget(ev.target)) {
    return null;
  }
  const frame = canvas.parentElement ?? canvas;
  const local = clientToHostLocal(frame, ev.clientX, ev.clientY);
  const world = screenToLogicalOverride
    ? screenToLogicalOverride(local.x, local.y)
    : screenToLogical(local.x, local.y, getTransform());
  bus.setPointerLogical(world.x, world.y);
  return world;
}

function markStrokeMoved(stroke: TouchAimStroke, ev: PointerEvent): void {
  if (ev.pointerId !== stroke.pointerId) {
    return;
  }
  const dist = Math.hypot(ev.clientX - stroke.startX, ev.clientY - stroke.startY);
  if (dist > TOUCH_AIM_TAP_SLOP_PX) {
    stroke.dragged = true;
  }
}

/** PC：鼠标持续设 targetDir；技能 1–4，第五键必杀用 5；左键释放；右键 / Esc 取消；V 键切换 2.5D / 正俯视镜头。触屏瞄准中点空白=瞄向并释放，滑动只改向。 */
export function bindPcInput(opts: {
  bus: ActionBus;
  canvas: HTMLCanvasElement;
  getTransform: () => WorldTransform;
  /** 2.5D 斜视角下覆写屏幕像素→逻辑地面坐标的精确逆投影反算 */
  screenToLogicalOverride?: (sx: number, sy: number) => { x: number; y: number };
  /** 按下 V 键切换 2.5D 斜视角 / 经典正俯视镜头 */
  onToggleCamera25D?: () => void;
  getAimingSlot: () => SkillSlot | 0;
  /** 提供当前英雄时，1/2/3 映射至该英雄的 3 主动技、4 与 Space 映射至必杀（仍兼容 5） */
  getHero?: () => HeroId;
  /** 大地图镜头平移时，供主循环按最近一次屏幕鼠标位置重算世界瞄准点 */
  onBindRefresh?: (refresh: () => void) => void;
}): () => void {
  let stroke: TouchAimStroke | null = null;
  let lastMouseClient: { x: number; y: number } | null = null;
  let mouseTrail: MouseTrailPoint[] = [];
  let settledAnchor: MouseTrailPoint | null = null;

  const recordMouseArenaPoint = (clientX: number, clientY: number, world: { x: number; y: number }): void => {
    const hudRect = getSkillHudRect(opts.canvas);
    if (!hudRect) {
      return;
    }
    const now = performance.now();
    const distToHud = distToRect(hudRect, clientX, clientY);
    const prev = mouseTrail[mouseTrail.length - 1];
    if (prev && now - prev.t > 110 && prev.distToHud > SKILL_HUD_ARENA_MIN_DIST_PX) {
      settledAnchor = prev;
    }
    mouseTrail.push({
      clientX,
      clientY,
      worldX: world.x,
      worldY: world.y,
      distToHud,
      t: now,
    });
    mouseTrail = mouseTrail.filter((pt) => now - pt.t <= 700);
    if (mouseTrail.length > 32) {
      mouseTrail.splice(0, mouseTrail.length - 32);
    }
  };

  opts.bus.onUiMouseSkillPress(() => {
    const hudRect = getSkillHudRect(opts.canvas);
    if (!hudRect) {
      return;
    }
    const now = performance.now();
    let bestOrigin: MouseTrailPoint | null =
      mouseTrail.length > 0 ? mouseTrail[mouseTrail.length - 1] : null;
    for (let i = mouseTrail.length - 2; i >= 0; i -= 1) {
      const cand = mouseTrail[i];
      if (now - cand.t > 700) {
        break;
      }
      if (bestOrigin && cand.distToHud >= bestOrigin.distToHud - 8) {
        bestOrigin = cand;
      } else {
        break;
      }
    }
    if (
      settledAnchor &&
      now - settledAnchor.t <= 2200 &&
      settledAnchor.distToHud > (bestOrigin?.distToHud ?? 0) + 28
    ) {
      bestOrigin = settledAnchor;
    }
    if (bestOrigin && bestOrigin.distToHud > SKILL_HUD_ARENA_MIN_DIST_PX) {
      lastMouseClient = { x: bestOrigin.clientX, y: bestOrigin.clientY };
      opts.bus.setPointerLogical(bestOrigin.worldX, bestOrigin.worldY);
      const locked: MouseTrailPoint = { ...bestOrigin, t: now };
      settledAnchor = locked;
      mouseTrail = [locked];
      return;
    }
    lastMouseClient = null;
    settledAnchor = null;
    mouseTrail = [];
    opts.bus.clearPointer();
  });

  opts.onBindRefresh?.(() => {
    if (!lastMouseClient) {
      return;
    }
    const frame = opts.canvas.parentElement ?? opts.canvas;
    const local = clientToHostLocal(frame, lastMouseClient.x, lastMouseClient.y);
    const world = opts.screenToLogicalOverride
      ? opts.screenToLogicalOverride(local.x, local.y)
      : screenToLogical(local.x, local.y, opts.getTransform());
    opts.bus.setPointerLogical(world.x, world.y);
  });

  const onMove = (ev: PointerEvent): void => {
    if (stroke) {
      markStrokeMoved(stroke, ev);
    }
    const liveTouch = !!stroke && ev.pointerId === stroke.pointerId;
    if (ev.pointerType !== 'mouse' && ev.buttons === 0 && !liveTouch) {
      return;
    }
    if (ev.pointerType === 'mouse' && ev.buttons === 0) {
      if (isAimUiTarget(ev.target)) {
        return;
      }
      const hudRect = getSkillHudRect(opts.canvas);
      if (hudRect && isInsideSkillHudGuard(hudRect, ev.clientX, ev.clientY)) {
        return;
      }
    }
    if (ev.pointerType === 'mouse' && !isAimUiTarget(ev.target)) {
      lastMouseClient = { x: ev.clientX, y: ev.clientY };
    }
    const world = trackPointer(
      ev,
      opts.canvas,
      opts.getTransform,
      opts.bus,
      opts.screenToLogicalOverride,
    );
    if (ev.pointerType === 'mouse' && world) {
      recordMouseArenaPoint(ev.clientX, ev.clientY, world);
    }
  };

  const onDown = (ev: PointerEvent): void => {
    if (isAimUiTarget(ev.target)) {
      return;
    }
    if (ev.pointerType === 'mouse') {
      lastMouseClient = { x: ev.clientX, y: ev.clientY };
    }
    const world = trackPointer(
      ev,
      opts.canvas,
      opts.getTransform,
      opts.bus,
      opts.screenToLogicalOverride,
    );
    if (ev.pointerType === 'mouse' && world) {
      recordMouseArenaPoint(ev.clientX, ev.clientY, world);
    }
    if (ev.pointerType === 'mouse' && ev.button === 0) {
      opts.bus.pushRelease();
    }
    if (ev.button === 2) {
      ev.preventDefault();
      opts.bus.pushCancel();
    }
    if (isTouchPointer(ev) && !stroke) {
      stroke = {
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        dragged: false,
      };
    }
  };

  const onUp = (ev: PointerEvent): void => {
    if (!stroke || ev.pointerId !== stroke.pointerId) {
      return;
    }
    const dragged = stroke.dragged;
    stroke = null;
    if (dragged || isAimUiTarget(ev.target) || opts.getAimingSlot() === 0) {
      return;
    }
    trackPointer(ev, opts.canvas, opts.getTransform, opts.bus, opts.screenToLogicalOverride);
    opts.bus.pushRelease();
  };

  const onCancel = (ev: PointerEvent): void => {
    if (stroke && ev.pointerId === stroke.pointerId) {
      stroke = null;
    }
  };

  const onKey = (ev: KeyboardEvent): void => {
    if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) {
      return;
    }
    const key = ev.key.toLowerCase();
    const targetTag = ev.target instanceof HTMLElement ? ev.target.tagName : '';
    const isFormInput = targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT';
    if (key === 'v' && opts.onToggleCamera25D && !isFormInput) {
      ev.preventDefault();
      opts.onToggleCamera25D();
      return;
    }
    if (isAimUiTarget(ev.target)) {
      return;
    }
    if (key === 'escape') {
      ev.preventDefault();
      opts.bus.pushCancel();
      return;
    }
    if (opts.getHero) {
      const hero = opts.getHero();
      if (key === '1' || key === '2' || key === '3') {
        ev.preventDefault();
        opts.bus.pushSkill(displaySlotToCanonical(hero, Number(key) as 1 | 2 | 3));
        return;
      }
      if (key === '4' || key === '5' || key === ' ') {
        ev.preventDefault();
        opts.bus.pushSkill(5);
        return;
      }
      return;
    }
    const slot = SKILL_KEYS[key];
    if (!slot) {
      return;
    }
    ev.preventDefault();
    opts.bus.pushSkill(slot);
  };

  const onContext = (ev: Event): void => {
    ev.preventDefault();
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);
  window.addEventListener('keydown', onKey);
  window.addEventListener('contextmenu', onContext);

  return () => {
    opts.bus.onUiMouseSkillPress(null);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('contextmenu', onContext);
  };
}
