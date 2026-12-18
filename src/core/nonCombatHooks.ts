import type { SkillSlot } from '../input/actionTypes';
import type { BallBody } from './ballBody';

export type NonCombatSkillCastEvent = {
  caster: BallBody;
  slot: SkillSlot;
  aimX: number;
  aimY: number;
  roster: readonly BallBody[];
};

export type NonCombatSkillHandler = {
  onSkillCast: (ev: NonCombatSkillCastEvent) => void;
  onPassiveTrigger?: (caster: BallBody, roster: readonly BallBody[]) => void;
};

let activeHandler: NonCombatSkillHandler | null = null;

export function registerNonCombatSkillHandler(handler: NonCombatSkillHandler | null): void {
  activeHandler = handler;
}

export function clearNonCombatSkillHandler(handler?: NonCombatSkillHandler): void {
  if (!handler || activeHandler === handler) {
    activeHandler = null;
  }
}

export function hasActiveNonCombatSkillHandler(): boolean {
  return activeHandler !== null;
}

export function notifyNonCombatSkillCast(ev: NonCombatSkillCastEvent): void {
  activeHandler?.onSkillCast(ev);
}

export function notifyNonCombatPassiveTrigger(caster: BallBody, roster: readonly BallBody[]): void {
  activeHandler?.onPassiveTrigger?.(caster, roster);
}
