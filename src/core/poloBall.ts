import { createBallBody, openFineTune, type BallBody, type TeamId } from './ballBody';
import { listBoomFlashes } from './boomFlashes';
import { spearAimDir } from './collisionDamage';
import {
  ARENA_CORNER_RADIUS,
  MAP_HEIGHT,
  MAP_WIDTH,
  POLO_BALL_FRICTION,
  POLO_BALL_RADIUS,
  POLO_BALL_SPEED_CAP,
  POLO_FIELD_OBSTACLES,
  POLO_GOAL_POSTS,
  POLO_GOAL_RESET_SEC,
  POLO_GOAL_Y_MAX,
  POLO_GOAL_Y_MIN,
  POLO_POST_RADIUS,
  POLO_SPEAR_SHOT_BASE,
  POLO_SPEAR_SHOT_CD,
  POLO_SPEAR_SHOT_MAX,
  SPEAR_TIP_DIST,
  SPEAR_TIP_RADIUS,
} from './constants';
import { applyMagnetWellPull } from './magnetWells';
import { resolveAllMirrorWalls } from './mirrorWalls';
import { resolveAllPrismBoards } from './prismFields';
import { resolveAllStakes } from './ropeStakes';
import { resolveTrapCages } from './trapZones';
import { resolveRoundPostWall } from './wallBounce';

const EPS = 1e-8;
const WALL_BOUNCE_RESTITUTION = 0.94;
const GOAL_LINE_INSET = 0.22;

export type PoloBallSnapshot = {
  inPlay: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  spin: number;
  powerRemain: number;
  powerTeam?: TeamId;
  lastTouchId: number;
  lastTouchTeam?: TeamId;
  lastTouchLabel: string;
  lastTouchPower: boolean;
  resetRemain: number;
};

export type PoloGoalBurst = {
  x: number;
  y: number;
  team: TeamId;
  remain: number;
  life: number;
  power: boolean;
};

export type PoloGoalEvent = {
  scoringTeam: TeamId;
  scorerLabel: string;
  ownGoal: boolean;
  powerShot: boolean;
};

export type PoloField = {
  reset: () => void;
  step: (dt: number, riders: readonly BallBody[], enabled: boolean) => PoloGoalEvent | null;
  snapshot: () => PoloBallSnapshot | null;
  burstSnapshot: () => PoloGoalBurst | null;
  setStateForTest: (patch: Partial<Pick<PoloBallSnapshot, 'x' | 'y' | 'vx' | 'vy' | 'inPlay'>>) => void;
  body: () => BallBody;
};

type ActivePoloHandle = {
  body: BallBody;
  isActive: () => boolean;
  markTouch: (rider: BallBody, power: boolean) => void;
};

let activePolo: ActivePoloHandle | null = null;

export function activePoloBody(): BallBody | null {
  return activePolo && activePolo.isActive() ? activePolo.body : null;
}

/** 钩刺 1 技能「钩矛」：若未钩中敌骑且战球在扇形射程内，将战球猛拉向自身（门线救险神技）。 */
export function tryHookPoloBall(
  caster: BallBody,
  dirX: number,
  dirY: number,
  range: number,
): boolean {
  if (!activePolo || !activePolo.isActive()) {
    return false;
  }
  const polo = activePolo.body;
  const dx = polo.x - caster.x;
  const dy = polo.y - caster.y;
  const dist = Math.hypot(dx, dy);
  if (dist < EPS || dist > range + polo.radius) {
    return false;
  }
  const dLen = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / dLen;
  const uy = dirY / dLen;
  const cos = (dx * ux + dy * uy) / dist;
  if (cos < 0.68) {
    return false;
  }
  const inv = 1 / dist;
  polo.vx = -dx * inv * 10.8;
  polo.vy = -dy * inv * 10.8;
  activePolo.markTouch(caster, true);
  return true;
}

/** 磁环 2 技能「斥波」：扇形磁波隔空轰飞战球并触发火焰尾迹（远程重炮射门/解围）。 */
export function tryWavePoloBall(
  caster: BallBody,
  dirX: number,
  dirY: number,
  halfRad: number,
  range: number,
): boolean {
  if (!activePolo || !activePolo.isActive()) {
    return false;
  }
  const polo = activePolo.body;
  const dx = polo.x - caster.x;
  const dy = polo.y - caster.y;
  const dist = Math.hypot(dx, dy);
  if (dist < EPS || dist > range + polo.radius) {
    return false;
  }
  const dLen = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / dLen;
  const uy = dirY / dLen;
  const cos = (dx * ux + dy * uy) / dist;
  if (cos < Math.cos(halfRad + 0.14)) {
    return false;
  }
  const inv = 1 / dist;
  const bx = ux * 0.72 + dx * inv * 0.28;
  const by = uy * 0.72 + dy * inv * 0.28;
  const bLen = Math.hypot(bx, by) || 1;
  polo.vx = (bx / bLen) * 12.6;
  polo.vy = (by / bLen) * 12.6;
  activePolo.markTouch(caster, true);
  return true;
}

function bouncePoloNormal(polo: BallBody, nx: number, ny: number): boolean {
  const vn = polo.vx * nx + polo.vy * ny;
  if (vn >= 0) {
    return false;
  }
  const scale = 1 + WALL_BOUNCE_RESTITUTION;
  polo.vx -= scale * vn * nx;
  polo.vy -= scale * vn * ny;
  return true;
}

/** 战球场地墙壁与开放球门碰撞：上下边墙与圆角全弹性反弹，左右底线在球门开口区间放行入网。 */
function resolvePoloPitchWalls(polo: BallBody): void {
  for (const post of POLO_GOAL_POSTS) {
    resolveRoundPostWall(polo, post, POLO_POST_RADIUS);
  }
  for (const obs of POLO_FIELD_OBSTACLES) {
    resolveRoundPostWall(polo, obs, obs.radius);
  }

  const r = polo.radius;
  const minX = r;
  const maxX = MAP_WIDTH - r;
  const minY = r;
  const maxY = MAP_HEIGHT - r;
  const cornerR = Math.max(0, ARENA_CORNER_RADIUS - r);
  const leftC = minX + cornerR;
  const rightC = maxX - cornerR;
  const topC = minY + cornerR;
  const bottomC = maxY - cornerR;

  const inGoalMouthY =
    polo.y > POLO_GOAL_Y_MIN + POLO_POST_RADIUS * 0.45 &&
    polo.y < POLO_GOAL_Y_MAX - POLO_POST_RADIUS * 0.45;

  if (polo.x >= leftC && polo.x <= rightC) {
    if (polo.y < minY) {
      polo.y = minY;
      bouncePoloNormal(polo, 0, 1);
    } else if (polo.y > maxY) {
      polo.y = maxY;
      bouncePoloNormal(polo, 0, -1);
    }
    return;
  }

  if (polo.y >= topC && polo.y <= bottomC) {
    if (!inGoalMouthY) {
      if (polo.x < minX) {
        polo.x = minX;
        bouncePoloNormal(polo, 1, 0);
      } else if (polo.x > maxX) {
        polo.x = maxX;
        bouncePoloNormal(polo, -1, 0);
      }
    }
    return;
  }

  const cx = polo.x < leftC ? leftC : rightC;
  const cy = polo.y < topC ? topC : bottomC;
  const dx = polo.x - cx;
  const dy = polo.y - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > cornerR && dist > EPS) {
    const inv = 1 / dist;
    const ox = polo.x;
    const oy = polo.y;
    polo.x = cx + dx * inv * cornerR;
    polo.y = cy + dy * inv * cornerR;
    const nx = polo.x - ox;
    const ny = polo.y - oy;
    const nlen = Math.hypot(nx, ny);
    if (nlen > EPS) {
      bouncePoloNormal(polo, nx / nlen, ny / nlen);
    }
  }
}

export function createPoloField(): PoloField {
  const polo = createBallBody({
    x: MAP_WIDTH / 2,
    y: MAP_HEIGHT / 2,
    color: 0xd4a017,
    label: '战球',
  });
  polo.radius = POLO_BALL_RADIUS;
  polo.inPlay = false;

  let enabledState = false;
  let spin = 0;
  let powerRemain = 0;
  let powerTeam: TeamId | undefined;
  let lastTouchId = 0;
  let lastTouchTeam: TeamId | undefined;
  let lastTouchLabel = '';
  let lastTouchPower = false;
  let resetRemain = 0;
  let burst: PoloGoalBurst | null = null;
  const shotCds = new Map<number, number>();
  const boomSeen = new Set<string>();

  const placeCenterKickoff = (): void => {
    polo.x = MAP_WIDTH / 2;
    polo.y = MAP_HEIGHT / 2;
    polo.vx = 0;
    polo.vy = 0;
    polo.radius = POLO_BALL_RADIUS;
    polo.inPlay = true;
    powerRemain = 0;
    powerTeam = undefined;
    lastTouchId = 0;
    lastTouchTeam = undefined;
    lastTouchLabel = '';
    lastTouchPower = false;
  };

  const markTouch = (rider: BallBody, power: boolean): void => {
    lastTouchId = rider.id;
    lastTouchTeam = rider.team;
    lastTouchLabel = rider.label;
    lastTouchPower = power;
    if (power) {
      powerRemain = 0.9;
      powerTeam = rider.team;
    }
  };

  const handle: ActivePoloHandle = {
    body: polo,
    isActive: () => enabledState && polo.inPlay && resetRemain <= 0,
    markTouch,
  };

  const resolveRiderContacts = (riders: readonly BallBody[]): void => {
    for (const rider of riders) {
      if (!rider.inPlay || rider.phaseRemain > 0) {
        continue;
      }
      // 1. 2.24 枪尖精准抽射检测（重枪抽射：爆发高速 + 火焰尾迹 + 撞后 0.3s 强拧随动）
      const cd = shotCds.get(rider.id) ?? 0;
      const aim = spearAimDir(rider);
      const tipX = rider.x + aim.x * SPEAR_TIP_DIST;
      const tipY = rider.y + aim.y * SPEAR_TIP_DIST;
      const tipDx = polo.x - tipX;
      const tipDy = polo.y - tipY;
      const tipDist = Math.hypot(tipDx, tipDy);
      if (cd <= 0 && tipDist <= POLO_BALL_RADIUS + SPEAR_TIP_RADIUS + 0.16) {
        const cDx = polo.x - rider.x;
        const cDy = polo.y - rider.y;
        const cLen = Math.hypot(cDx, cDy) || 1;
        const rawX = aim.x * 0.76 + (cDx / cLen) * 0.24;
        const rawY = aim.y * 0.76 + (cDy / cLen) * 0.24;
        const rLen = Math.hypot(rawX, rawY) || 1;
        const sx = rawX / rLen;
        const sy = rawY / rLen;
        const forwardSpeed = Math.max(0, rider.vx * sx + rider.vy * sy);
        const ramMul = rider.activeRamRemain > 0 ? 1.15 : 1;
        const shotSpeed = Math.min(
          POLO_SPEAR_SHOT_MAX,
          (POLO_SPEAR_SHOT_BASE + forwardSpeed * 0.38) * ramMul,
        );
        polo.vx = sx * shotSpeed;
        polo.vy = sy * shotSpeed;
        shotCds.set(rider.id, POLO_SPEAR_SHOT_CD);
        markTouch(rider, true);
        openFineTune(rider);
      }

      // 2. 马身带球 / 守门员横盾封堵弹性碰撞
      const bDx = polo.x - rider.x;
      const bDy = polo.y - rider.y;
      const bDist = Math.hypot(bDx, bDy);
      const minDist = rider.radius + POLO_BALL_RADIUS;
      if (bDist >= minDist) {
        continue;
      }
      let nx = 1;
      let ny = 0;
      if (bDist > EPS) {
        nx = bDx / bDist;
        ny = bDy / bDist;
      }
      const overlap = minDist - bDist;
      if (rider.pinLocked && rider.pinRemain > 0) {
        polo.x += nx * overlap;
        polo.y += ny * overlap;
      } else {
        polo.x += nx * overlap * 0.76;
        polo.y += ny * overlap * 0.76;
        rider.x -= nx * overlap * 0.24;
        rider.y -= ny * overlap * 0.24;
      }
      const vnRider = rider.vx * nx + rider.vy * ny;
      const vnPolo = polo.vx * nx + polo.vy * ny;
      const rel = vnPolo - vnRider;
      if (rel < 0) {
        // 轻盈战球获得更高冲量传递（约 1.45 倍反弹，支持盾冲/无畏冲锋撞射与门前封堵）
        polo.vx -= rel * 1.48 * nx;
        polo.vy -= rel * 1.48 * ny;
        if (!(rider.pinLocked && rider.pinRemain > 0)) {
          rider.vx += rel * 0.28 * nx;
          rider.vy += rel * 0.28 * ny;
        }
        const ramPower = rider.activeRamRemain > 0 && vnRider > 5.2;
        markTouch(rider, ramPower || powerRemain > 0.5);
        openFineTune(rider);
      }
    }
  };

  const applyBoomShockwaves = (): void => {
    const flashes = listBoomFlashes();
    if (flashes.length === 0) {
      boomSeen.clear();
      return;
    }
    for (const flash of flashes) {
      const key = `${flash.x.toFixed(2)}:${flash.y.toFixed(2)}:${flash.life.toFixed(2)}`;
      if (boomSeen.has(key)) {
        continue;
      }
      const dx = polo.x - flash.x;
      const dy = polo.y - flash.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= flash.radius + POLO_BALL_RADIUS) {
        boomSeen.add(key);
        const nx = dist > EPS ? dx / dist : 1;
        const ny = dist > EPS ? dy / dist : 0;
        polo.vx = nx * 11.6;
        polo.vy = ny * 11.6;
        powerRemain = Math.max(powerRemain, 0.75);
      }
    }
  };

  const capPoloSpeed = (): void => {
    const spd = Math.hypot(polo.vx, polo.vy);
    if (spd > POLO_BALL_SPEED_CAP) {
      const s = POLO_BALL_SPEED_CAP / spd;
      polo.vx *= s;
      polo.vy *= s;
    }
  };

  const checkGoalScored = (): PoloGoalEvent | null => {
    const inMouth = polo.y > POLO_GOAL_Y_MIN && polo.y < POLO_GOAL_Y_MAX;
    if (!inMouth) {
      return null;
    }
    // 左球门（红门）失守 → 蓝方得分；右球门（蓝门）失守 → 红方得分
    let scoringTeam: TeamId | null = null;
    let burstX = polo.x;
    if (polo.x <= GOAL_LINE_INSET) {
      scoringTeam = 'blue';
      burstX = 0.28;
    } else if (polo.x >= MAP_WIDTH - GOAL_LINE_INSET) {
      scoringTeam = 'red';
      burstX = MAP_WIDTH - 0.28;
    }
    if (!scoringTeam) {
      return null;
    }

    const ownGoal = !!lastTouchTeam && lastTouchTeam !== scoringTeam;
    const scorerLabel =
      lastTouchTeam === scoringTeam && lastTouchLabel
        ? lastTouchLabel
        : scoringTeam === 'red'
          ? '红方'
          : '蓝方';
    const powerShot = lastTouchPower || powerRemain > 0.05;

    burst = {
      x: burstX,
      y: polo.y,
      team: scoringTeam,
      remain: POLO_GOAL_RESET_SEC,
      life: POLO_GOAL_RESET_SEC,
      power: powerShot,
    };
    polo.inPlay = false;
    polo.vx = 0;
    polo.vy = 0;
    powerRemain = 0;
    resetRemain = POLO_GOAL_RESET_SEC;
    return { scoringTeam, scorerLabel, ownGoal, powerShot };
  };

  return {
    reset(): void {
      shotCds.clear();
      boomSeen.clear();
      burst = null;
      resetRemain = 0;
      spin = 0;
      placeCenterKickoff();
    },
    step(dt, riders, enabled): PoloGoalEvent | null {
      enabledState = enabled;
      if (!enabled) {
        polo.inPlay = false;
        burst = null;
        resetRemain = 0;
        if (activePolo === handle) {
          activePolo = null;
        }
        return null;
      }
      activePolo = handle;

      const rawDt = Math.max(0, dt);
      for (const [id, cd] of [...shotCds.entries()]) {
        const next = cd - rawDt;
        if (next <= 0) {
          shotCds.delete(id);
        } else {
          shotCds.set(id, next);
        }
      }
      if (burst) {
        burst.remain = Math.max(0, burst.remain - rawDt);
        if (burst.remain <= 0) {
          burst = null;
        }
      }
      if (resetRemain > 0) {
        resetRemain = Math.max(0, resetRemain - rawDt);
        if (resetRemain <= 0) {
          placeCenterKickoff();
          // 中圈重新开球时轻推紧贴球心的骑手，防止卡球瞬间秒射
          for (const rider of riders) {
            if (!rider.inPlay) {
              continue;
            }
            const dx = rider.x - polo.x;
            const dy = rider.y - polo.y;
            const d = Math.hypot(dx, dy);
            const minD = rider.radius + POLO_BALL_RADIUS + 0.3;
            if (d < minD) {
              const nx = d > EPS ? dx / d : rider.team === 'red' ? -1 : 1;
              const ny = d > EPS ? dy / d : 0;
              rider.x = polo.x + nx * minD;
              rider.y = polo.y + ny * minD;
            }
          }
        }
        return null;
      }
      if (!polo.inPlay) {
        placeCenterKickoff();
      }
      if (rawDt <= 0) {
        return null;
      }

      // 沉磁井引力牵引战球 + 索爆冲击波轰球
      const physDt = Math.min(rawDt, 0.25);
      applyMagnetWellPull([polo], physDt);
      applyBoomShockwaves();

      // 自适应子步积分防高速重枪抽射隧穿
      const subSteps = Math.max(2, Math.ceil(physDt / (1 / 60)));
      const subDt = physDt / subSteps;
      for (let s = 0; s < subSteps; s += 1) {
        polo.x += polo.vx * subDt;
        polo.y += polo.vy * subDt;
        resolveRiderContacts(riders);
        resolveAllMirrorWalls(polo);
        resolveAllPrismBoards(polo);
        resolveAllStakes(polo);
        resolveTrapCages([polo]);
        resolvePoloPitchWalls(polo);
        const goal = checkGoalScored();
        if (goal) {
          return goal;
        }
      }

      const damp = Math.exp(-POLO_BALL_FRICTION * physDt);
      polo.vx *= damp;
      polo.vy *= damp;
      if (Math.hypot(polo.vx, polo.vy) < 0.06) {
        polo.vx = 0;
        polo.vy = 0;
      }
      capPoloSpeed();

      const speed = Math.hypot(polo.vx, polo.vy);
      spin += speed * physDt * 1.45;
      if (powerRemain > 0) {
        powerRemain = Math.max(0, powerRemain - rawDt);
        if (powerRemain <= 0) {
          powerTeam = undefined;
        }
      }
      return null;
    },
    snapshot(): PoloBallSnapshot | null {
      if (!enabledState) {
        return null;
      }
      return {
        inPlay: polo.inPlay,
        x: polo.x,
        y: polo.y,
        vx: polo.vx,
        vy: polo.vy,
        radius: polo.radius,
        spin,
        powerRemain,
        powerTeam,
        lastTouchId,
        lastTouchTeam,
        lastTouchLabel,
        lastTouchPower,
        resetRemain,
      };
    },
    burstSnapshot(): PoloGoalBurst | null {
      return burst ? { ...burst } : null;
    },
    setStateForTest(patch): void {
      if (patch.x !== undefined) {
        polo.x = patch.x;
      }
      if (patch.y !== undefined) {
        polo.y = patch.y;
      }
      if (patch.vx !== undefined) {
        polo.vx = patch.vx;
      }
      if (patch.vy !== undefined) {
        polo.vy = patch.vy;
      }
      if (patch.inPlay !== undefined) {
        polo.inPlay = patch.inPlay;
      }
    },
    body: () => polo,
  };
}
