import type { BallBody } from './ballBody';
import { HARD_CC_DIMINISH_WINDOW } from './constants';
import { royaleIsCcImmune } from './royalePerks';

export function scaleHardCc(duration: number, lastAt: number, now: number): number {
  if (now - lastAt < HARD_CC_DIMINISH_WINDOW && lastAt > -1e8) {
    return duration * 0.5;
  }
  return duration;
}

export function applyHardCc(target: BallBody, duration: number, now: number): number {
  if (target.nonCombatNoDamage || royaleIsCcImmune(target)) {
    return 0;
  }
  const ccResist = target.gearMods?.ccResistPct ?? 0;
  const scaled = scaleHardCc(duration * (1 - ccResist), target.lastHardCcAt, now);
  target.stunRemain = Math.max(target.stunRemain, scaled);
  target.lastHardCcAt = now;
  return scaled;
}
