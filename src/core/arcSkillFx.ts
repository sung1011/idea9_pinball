import type { TeamId } from './ballBody';
import type { SkillSlot } from '../input/actionTypes';

export type ArcActiveFx = {
  kind: 'windup';
  ballId: number;
  team?: TeamId;
  slot: SkillSlot;
  remain: number;
  total: number;
  aimX: number;
  aimY: number;
  targetId?: number;
};

export type ArcBurstFx =
  | {
      kind: 'sidestepBlink';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      faceX: number;
      faceY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'grazeArm';
      ownerId: number;
      x: number;
      y: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'grazeSlash';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'markCast';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'echoDetonate';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'phaseEcho';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'phaseExitRam';
      ownerId: number;
      x: number;
      y: number;
      dirX: number;
      dirY: number;
      remain: number;
      life: number;
    }
  | {
      kind: 'ultBolt';
      ownerId: number;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      strikeIndex: number;
      remain: number;
      life: number;
    };

const MAX_BURSTS = 120;
const PHASE_ECHO_GAP = 0.08;
const PHASE_ECHO_LIFE = 0.34;

const activeMap = new Map<number, ArcActiveFx>();
const bursts: ArcBurstFx[] = [];

export function setArcActiveFx(ballId: number, fx: ArcActiveFx | null): void {
  if (!fx) {
    activeMap.delete(ballId);
    return;
  }
  activeMap.set(ballId, fx);
}

export function clearArcActiveFx(ballId: number): void {
  activeMap.delete(ballId);
}

export function getArcActiveFx(ballId: number): ArcActiveFx | null {
  return activeMap.get(ballId) ?? null;
}

export function listArcActiveFx(): ArcActiveFx[] {
  return [...activeMap.values()];
}

export function spawnArcBurst(burst: ArcBurstFx): void {
  if (burst.remain <= 0 || burst.life <= 0) {
    return;
  }
  if (bursts.length >= MAX_BURSTS) {
    bursts.shift();
  }
  bursts.push(burst);
}

/** 虚影穿行期间定期在身后留下三阶残影幻象。 */
export function spawnPhaseEcho(ownerId: number, x: number, y: number, dirX: number, dirY: number): void {
  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    const item = bursts[i];
    if (
      item?.kind === 'phaseEcho' &&
      item.ownerId === ownerId &&
      item.life - item.remain < PHASE_ECHO_GAP
    ) {
      return;
    }
  }
  spawnArcBurst({
    kind: 'phaseEcho',
    ownerId,
    x,
    y,
    dirX,
    dirY,
    remain: PHASE_ECHO_LIFE,
    life: PHASE_ECHO_LIFE,
  });
}

export function listArcBursts(): readonly ArcBurstFx[] {
  return bursts;
}

export function tickArcSkillFx(dt: number): void {
  const step = Math.max(0, dt);
  if (step <= 0 || bursts.length === 0) {
    return;
  }
  for (let i = bursts.length - 1; i >= 0; i -= 1) {
    const item = bursts[i];
    if (!item) {
      continue;
    }
    item.remain -= step;
    if (item.remain <= 1e-7) {
      bursts.splice(i, 1);
    }
  }
}

export function resetArcSkillFx(): void {
  activeMap.clear();
  bursts.length = 0;
}
