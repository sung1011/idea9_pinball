import type { ActionBus } from './actionBus';

/** 外径约 96–112 CSS px；正式横屏 104，矮窗 100。 */
export const AIM_STICK_SIZE_PX = 104;
export const AIM_STICK_SIZE_SHORT_PX = 100;
export const AIM_STICK_DEADZONE = 0.12;
/** 浮动吸附时摇杆底边距离视窗底部的最小安全留白（px），杜绝向下拉动出界。 */
export const AIM_STICK_FLOAT_BOTTOM_GUARD_PX = 50;

export type StickRead = {
  knobX: number;
  knobY: number;
  dirX: number;
  dirY: number;
  active: boolean;
};

export type AimStick = {
  root: HTMLDivElement;
  zone: HTMLDivElement;
  setEnabled: (on: boolean) => void;
  release: () => void;
  dispose: () => void;
};

/** 相对底座中心的偏移 → 钳制后的摇杆头与单位方向。死区内无朝向输出。 */
export function readStickOffset(dx: number, dy: number, radius: number): StickRead {
  const r = Math.max(1, radius);
  const len = Math.hypot(dx, dy);
  const clamp = len > r && len > 1e-8 ? r / len : 1;
  const knobX = dx * clamp;
  const knobY = dy * clamp;
  const mag = Math.hypot(knobX, knobY) / r;
  if (mag < AIM_STICK_DEADZONE || mag < 1e-8) {
    return { knobX, knobY, dirX: 0, dirY: 0, active: false };
  }
  const n = Math.hypot(knobX, knobY);
  return { knobX, knobY, dirX: knobX / n, dirY: knobY / n, active: true };
}

function coarseStickQuery(): string {
  return '(pointer: coarse), (any-pointer: coarse), (hover: none)';
}

/** 左侧淡化上移摇杆 + 左下半屏半浮动吸附热区。输出单位方向给现有瞄准，不写世界坐标点。 */
export function createAimStick(host: HTMLElement, bus: ActionBus, opts: { forceOn?: boolean } = {}): AimStick {
  const zone = document.createElement('div');
  zone.className = 'touchStickZone';
  zone.dataset.touchControl = 'stick-zone';
  zone.setAttribute('aria-hidden', 'true');

  const root = document.createElement('div');
  root.className = 'touchStick';
  root.dataset.touchControl = 'stick';
  root.setAttribute('aria-label', '瞄准摇杆');
  root.setAttribute('role', 'slider');

  const base = document.createElement('div');
  base.className = 'touchStickBase';
  const arc = document.createElement('div');
  arc.className = 'touchStickArc';
  base.appendChild(arc);
  for (const dir of ['isN', 'isS', 'isW', 'isE'] as const) {
    const tick = document.createElement('span');
    tick.className = `touchStickTick ${dir}`;
    base.appendChild(tick);
  }
  const head = document.createElement('div');
  head.className = 'touchStickHead';
  root.append(base, head);
  if (opts.forceOn) {
    root.classList.add('isForced');
    zone.classList.add('isForced');
  }
  host.append(zone, root);

  let pointerId: number | null = null;
  let captureEl: HTMLElement | null = null;
  let enabled = true;
  let anchorCx = 0;
  let anchorCy = 0;
  let anchorRadius = AIM_STICK_SIZE_PX / 2;

  const setShift = (dx: number, dy: number): void => {
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
      root.style.removeProperty('--stick-shift-x');
      root.style.removeProperty('--stick-shift-y');
      root.classList.remove('isFloated');
      return;
    }
    root.style.setProperty('--stick-shift-x', `${dx.toFixed(1)}px`);
    root.style.setProperty('--stick-shift-y', `${dy.toFixed(1)}px`);
    root.classList.add('isFloated');
  };

  const placeHead = (x: number, y: number): void => {
    head.style.transform = `translate(${x}px, ${y}px)`;
  };

  const restVisuals = (): void => {
    placeHead(0, 0);
    setShift(0, 0);
    root.classList.remove('isActive', 'hasDir');
    root.style.removeProperty('--stick-angle');
  };

  const applyWithAnchor = (clientX: number, clientY: number): void => {
    const read = readStickOffset(clientX - anchorCx, clientY - anchorCy, anchorRadius);
    placeHead(read.knobX, read.knobY);
    if (read.active) {
      const deg = (Math.atan2(read.dirY, read.dirX) * 180) / Math.PI + 90;
      root.style.setProperty('--stick-angle', `${deg.toFixed(1)}deg`);
      root.classList.add('hasDir');
      bus.holdStick(read.dirX, read.dirY);
    } else {
      root.classList.remove('hasDir');
      bus.holdStick();
    }
  };

  const hasCapture = (el: HTMLElement | null, id: number): boolean => {
    if (!el) {
      return false;
    }
    try {
      return el.hasPointerCapture(id);
    } catch {
      return false;
    }
  };

  const endStick = (): void => {
    if (pointerId === null) {
      restVisuals();
      bus.releaseStick();
      return;
    }
    const id = pointerId;
    const target = captureEl;
    pointerId = null;
    captureEl = null;
    try {
      if (target && hasCapture(target, id)) {
        target.releasePointerCapture(id);
      }
    } catch {
      // 启动自测可能未接入文档。
    }
    restVisuals();
    bus.releaseStick();
  };

  const startStick = (ev: PointerEvent, source: HTMLElement, floatToTouch: boolean): void => {
    if (!enabled) {
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    if (pointerId !== null) {
      if (hasCapture(captureEl, pointerId)) {
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
      endStick();
    }
    ev.preventDefault();
    ev.stopPropagation();
    // 先复位浮动偏移，读取静止几何中心作为基线。
    setShift(0, 0);
    const box = root.getBoundingClientRect();
    const radius = Math.max(24, box.width / 2);
    const restCx = box.left + radius;
    const restCy = box.top + radius;
    anchorRadius = radius;
    if (floatToTouch) {
      const hostRect = host.getBoundingClientRect();
      const zoneRect = zone.getBoundingClientRect();
      const minCx = hostRect.left + radius + 16;
      const maxCx = Math.max(minCx, zoneRect.right - radius * 0.6);
      const minCy = hostRect.top + radius + 56;
      const maxCy = Math.max(minCy, hostRect.bottom - radius - AIM_STICK_FLOAT_BOTTOM_GUARD_PX);
      const clampedCx = Math.min(maxCx, Math.max(minCx, ev.clientX));
      const clampedCy = Math.min(maxCy, Math.max(minCy, ev.clientY));
      anchorCx = clampedCx;
      anchorCy = clampedCy;
      setShift(clampedCx - restCx, clampedCy - restCy);
    } else {
      anchorCx = restCx;
      anchorCy = restCy;
    }
    pointerId = ev.pointerId;
    captureEl = source;
    root.classList.add('isActive');
    try {
      source.setPointerCapture(ev.pointerId);
    } catch {
      // 未接入文档时（启动自测）没有捕获。
    }
    applyWithAnchor(ev.clientX, ev.clientY);
  };

  const onRootDown = (ev: PointerEvent): void => {
    startStick(ev, root, false);
  };

  const onZoneDown = (ev: PointerEvent): void => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) {
      return;
    }
    startStick(ev, zone, true);
  };

  const onMove = (ev: PointerEvent): void => {
    if (pointerId === null || ev.pointerId !== pointerId) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    applyWithAnchor(ev.clientX, ev.clientY);
  };

  const onWindowMove = (ev: PointerEvent): void => {
    if (pointerId === null || ev.pointerId !== pointerId) {
      return;
    }
    if (captureEl && hasCapture(captureEl, pointerId)) {
      return;
    }
    applyWithAnchor(ev.clientX, ev.clientY);
  };

  const onUp = (ev: PointerEvent): void => {
    if (pointerId === null || ev.pointerId !== pointerId) {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    endStick();
  };

  const onLost = (ev: PointerEvent): void => {
    if (pointerId === null || ev.pointerId !== pointerId) {
      return;
    }
    endStick();
  };

  const onWindowUp = (ev: PointerEvent): void => {
    if (pointerId === null || ev.pointerId !== pointerId) {
      return;
    }
    endStick();
  };

  const onBlur = (): void => {
    endStick();
  };

  const onOrient = (): void => {
    endStick();
  };

  const onVis = (): void => {
    if (document.visibilityState === 'hidden') {
      endStick();
    }
  };

  const onTouchShow = (ev: PointerEvent): void => {
    if (ev.pointerType === 'touch') {
      host.classList.add('isAimStickOn');
    }
  };

  const syncCoarse = (): void => {
    try {
      if (window.matchMedia(coarseStickQuery()).matches) {
        host.classList.add('isAimStickOn');
      }
    } catch {
      // matchMedia 在部分自测环境不可用。
    }
  };

  const preventCtx = (ev: Event): void => {
    ev.preventDefault();
  };

  root.addEventListener('pointerdown', onRootDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onUp);
  root.addEventListener('lostpointercapture', onLost);
  root.addEventListener('contextmenu', preventCtx);

  zone.addEventListener('pointerdown', onZoneDown);
  zone.addEventListener('pointermove', onMove);
  zone.addEventListener('pointerup', onUp);
  zone.addEventListener('pointercancel', onUp);
  zone.addEventListener('lostpointercapture', onLost);
  zone.addEventListener('contextmenu', preventCtx);

  window.addEventListener('pointermove', onWindowMove, true);
  window.addEventListener('pointerup', onWindowUp, true);
  window.addEventListener('pointercancel', onWindowUp, true);
  window.addEventListener('blur', onBlur);
  window.addEventListener('orientationchange', onOrient);
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('pointerdown', onTouchShow);
  syncCoarse();

  return {
    root,
    zone,
    setEnabled: (on: boolean) => {
      enabled = on;
      root.classList.toggle('isOff', !on);
      zone.classList.toggle('isOff', !on);
      if (!on) {
        endStick();
      }
    },
    release: endStick,
    dispose: () => {
      endStick();
      root.removeEventListener('pointerdown', onRootDown);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onUp);
      root.removeEventListener('lostpointercapture', onLost);
      root.removeEventListener('contextmenu', preventCtx);
      zone.removeEventListener('pointerdown', onZoneDown);
      zone.removeEventListener('pointermove', onMove);
      zone.removeEventListener('pointerup', onUp);
      zone.removeEventListener('pointercancel', onUp);
      zone.removeEventListener('lostpointercapture', onLost);
      zone.removeEventListener('contextmenu', preventCtx);
      window.removeEventListener('pointermove', onWindowMove, true);
      window.removeEventListener('pointerup', onWindowUp, true);
      window.removeEventListener('pointercancel', onWindowUp, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('orientationchange', onOrient);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointerdown', onTouchShow);
      root.remove();
      zone.remove();
    },
  };
}
