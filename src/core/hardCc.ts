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
  const ccResist = Math.min(0.42, (target.gearMods?.ccResistPct ?? 0) + (target.mountMods?.ccResistPct ?? 0));
  let scaled = scaleHardCc(duration * (1 - ccResist), target.lastHardCcAt, now);
  // 挑金环与弹珠台保留轻硬控打断手感，但上限钳制 0.55s 防长罚站
  if (target.pinballBuff || target.ringTiltBuff) {
    scaled = Math.min(scaled, 0.55);
  }
  target.stunRemain = Math.max(target.stunRemain, scaled);
  target.lastHardCcAt = now;
  return scaled;
}
