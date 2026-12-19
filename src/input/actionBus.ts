import type { ActionSample, SkillSlot } from './actionTypes';

const POINTER_LIVE = 1e-4;

export function isAimUiTarget(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('[data-touch-control]');
}

export function createActionBus() {
  let skillPress: SkillSlot | 0 = 0;
  let confirmRelease = false;
  let cancelAim = false;
  let pointerX = 0;
  let pointerY = 0;
  let hasPointer = false;
  let stickHeld = false;
  let stickAim = false;
  let stickX = 0;
  let stickY = 0;
  let skillAimHeld = false;
  let skillAimActive = false;
  let skillAimX = 0;
  let skillAimY = 0;
  let pendingSkillAimRelease: { x: number; y: number } | null = null;
  let uiMouseSkillHook: (() => void) | null = null;

  const pushSkill = (slot: SkillSlot, opts?: { viaUiButton?: boolean; pointerType?: string }): void => {
    if (opts?.viaUiButton && opts.pointerType === 'mouse') {
      uiMouseSkillHook?.();
    }
    if (skillPress === slot) {
      confirmRelease = true;
      return;
    }
    skillPress = slot;
  };

  const onUiMouseSkillPress = (fn: (() => void) | null): void => {
    uiMouseSkillHook = fn;
  };

  const clearPointer = (): void => {
    hasPointer = false;
  };

  const pushRelease = (): void => {
    confirmRelease = true;
  };

  const pushCancel = (): void => {
    cancelAim = true;
  };

  const setPointerLogical = (x: number, y: number): void => {
    pointerX = x;
    pointerY = y;
    hasPointer = true;
  };

  const holdStick = (dirX?: number, dirY?: number): void => {
    stickHeld = true;
    if (dirX === undefined || dirY === undefined) {
      stickAim = false;
      return;
    }
    const len = Math.hypot(dirX, dirY);
    if (len <= POINTER_LIVE) {
      stickAim = false;
      return;
    }
    stickX = dirX / len;
    stickY = dirY / len;
    stickAim = true;
  };

  const releaseStick = (): void => {
    stickHeld = false;
    stickAim = false;
  };

  const holdSkillAim = (dirX?: number, dirY?: number): void => {
    skillAimHeld = true;
    if (dirX === undefined || dirY === undefined) {
      skillAimActive = false;
      return;
    }
    const len = Math.hypot(dirX, dirY);
    if (len <= POINTER_LIVE) {
      skillAimActive = false;
      return;
    }
    skillAimX = dirX / len;
    skillAimY = dirY / len;
    skillAimActive = true;
  };

  const releaseSkillAim = (): void => {
    skillAimHeld = false;
    skillAimActive = false;
    pendingSkillAimRelease = null;
  };

  const commitSkillAimRelease = (): void => {
    if (skillAimHeld && skillAimActive) {
      pendingSkillAimRelease = { x: skillAimX, y: skillAimY };
    }
    skillAimHeld = false;
    skillAimActive = false;
    confirmRelease = true;
  };

  const sample = (playerX: number, playerY: number): ActionSample => {
    let aimX = 0;
    let aimY = 0;
    let hasAim = false;
    let aimSource: ActionSample['aimSource'];
    let outPointerX = pointerX;
    let outPointerY = pointerY;
    let outHasPointer = hasPointer;

    if (pendingSkillAimRelease) {
      aimX = pendingSkillAimRelease.x;
      aimY = pendingSkillAimRelease.y;
      hasAim = true;
      aimSource = 'skillDrag';
      outPointerX = playerX + aimX * 6;
      outPointerY = playerY + aimY * 6;
      outHasPointer = true;
      pendingSkillAimRelease = null;
    } else if (skillAimHeld && skillAimActive) {
      aimX = skillAimX;
      aimY = skillAimY;
      hasAim = true;
      aimSource = 'skillDrag';
      outPointerX = playerX + skillAimX * 6;
      outPointerY = playerY + skillAimY * 6;
      outHasPointer = true;
    } else if (stickHeld && stickAim) {
      aimX = stickX;
      aimY = stickY;
      hasAim = true;
      aimSource = 'stick';
      outPointerX = playerX + stickX * 6;
      outPointerY = playerY + stickY * 6;
      outHasPointer = true;
    } else if (stickHeld) {
      outHasPointer = false;
    } else if (hasPointer) {
      const dx = pointerX - playerX;
      const dy = pointerY - playerY;
      const len = Math.hypot(dx, dy);
      if (len > POINTER_LIVE) {
        aimX = dx / len;
        aimY = dy / len;
        hasAim = true;
        aimSource = 'mouse';
      }
    }

    const out: ActionSample = {
      aimX,
      aimY,
      hasAim,
      steerAim: hasAim,
      skillPress,
      confirmRelease,
      cancelAim,
      pointerX: outPointerX,
      pointerY: outPointerY,
      hasPointer: outHasPointer,
      aimSource,
    };
    skillPress = 0;
    confirmRelease = false;
    cancelAim = false;
    return out;
  };

  const reset = (): void => {
    skillPress = 0;
    confirmRelease = false;
    cancelAim = false;
    releaseStick();
    releaseSkillAim();
  };

  return {
    pushSkill,
    pushRelease,
    pushCancel,
    setPointerLogical,
    clearPointer,
    onUiMouseSkillPress,
    holdStick,
    releaseStick,
    holdSkillAim,
    releaseSkillAim,
    commitSkillAimRelease,
    sample,
    reset,
  };
}

export type ActionBus = ReturnType<typeof createActionBus>;
