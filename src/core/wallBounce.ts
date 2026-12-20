import {
  arenaHeight,
  arenaWidth,
  isLargeArenaEnabled,
  LARGE_MAP_POST_RADIUS,
  LARGE_MAP_POSTS,
} from './arenaBounds';
import { speedCapOf, type BallBody } from './ballBody';
import {
  ARENA_CORNER_RADIUS,
  BALL_RADIUS,
  EIGHT_KILL_POST_RADIUS,
  LEFT_JOUST_POST,
  LEFT_PILLAR,
  PILLAR_HEIGHT,
  PILLAR_WIDTH,
  POLO_FIELD_OBSTACLES,
  POLO_GOAL_POSTS,
  POLO_POST_RADIUS,
  RIGHT_JOUST_POST,
  RIGHT_PILLAR,
  WALL_RESTITUTION,
} from './constants';
import { spawnWallRailSpark } from './ringSkillFx';
import {
  applyRallyBumperBounce,
  isRallyBumperWallHit,
  RALLY_CENTER_CORE,
  RALLY_CENTER_ISLAND,
  RALLY_NORTH_DIVIDER,
  RALLY_WEST_POST,
  resolveRoundedRectObstacle,
} from './ironRallyShared';
import { PINBALL_FINE_TUNE_SEC, PINBALL_SPEED_CAP } from './royalPinballShared';

const EPS = 1e-8;

function hypot2(x: number, y: number): number {
  return Math.hypot(x, y);
}

/** 沿指向场地内部的法线反射速度；发生反弹时返回 true。粘壁只削掉内向分量。 */
export function bounceAlongInwardNormal(ball: BallBody, nx: number, ny: number): boolean {
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn >= 0) {
    return false;
  }
  if (ball.slideWalls) {
    const nvx = ball.vx - vn * nx;
    const nvy = ball.vy - vn * ny;
    ball.vx = nvx;
    ball.vy = nvy;
    const tLen = hypot2(nvx, nvy);
    const tx = tLen > EPS ? nvx / tLen : -ny;
    const ty = tLen > EPS ? nvy / tLen : nx;
    spawnWallRailSpark(
      ball.id,
      ball.x - nx * ball.radius * 0.92,
      ball.y - ny * ball.radius * 0.92,
      nx,
      ny,
      tx,
      ty,
    );
    return true;
  }
  if (ball.horseDriveRemain > 0) {
    const speed = hypot2(ball.vx, ball.vy);
    const tx = ball.vx - vn * nx;
    const ty = ball.vy - vn * ny;
    const impactSin = speed > EPS ? Math.min(1, -vn / speed) : 1;
    const nailRallyGuard = rallyTrackEnabled && ball.hero === 'nail' && ball.armorRemain > 0;
    if (impactSin <= 0.28) {
      // 极浅角（≤16°）擦栏：顺势轻弹并磨损一部分马速，避免无惩罚贴墙滑行
      const rest = 0.36;
      const keep = nailRallyGuard ? 0.93 : 0.86;
      ball.vx = tx * keep - rest * vn * nx;
      ball.vy = ty * keep - rest * vn * ny;
      ball.gallopCharge *= nailRallyGuard ? 0.86 : 0.72;
    } else {
      // 常规/迎头撞栏：重骑撞栏显著断掉冲锋势头并弹开；钉壳甲垒在竞速模式掉速惩罚减半
      const rest = nailRallyGuard ? 0.81 : 0.62;
      const keep = nailRallyGuard ? 0.89 : 0.78;
      ball.vx = tx * keep - rest * vn * nx;
      ball.vy = ty * keep - rest * vn * ny;
      ball.gallopCharge *= nailRallyGuard ? 0.6 : 0.2;
      if (!nailRallyGuard) {
        ball.haunchSpring = 0;
      }
    }
    const gm = ball.gearMods;
    const mm = ball.mountMods;
    const wallBounceSpeed = (gm?.wallBounceSpeed ?? 0) + (mm?.wallBounceSpeed ?? 0);
    if (wallBounceSpeed > 0) {
      const postSpd = hypot2(ball.vx, ball.vy);
      if (postSpd > EPS) {
        const boosted = Math.min(13.2, postSpd + wallBounceSpeed);
        const mul = boosted / postSpd;
        ball.vx *= mul;
        ball.vy *= mul;
        if (boosted > speedCapOf(ball)) {
          ball.allowOverCap = true;
        }
      }
    }
    if (gm && gm.reboundCritSec > 0) {
      ball.gearReboundCritRemain = Math.max(ball.gearReboundCritRemain ?? 0, gm.reboundCritSec);
    }
    return true;
  }
  const scale = 1 + WALL_RESTITUTION;
  ball.vx -= scale * vn * nx;
  ball.vy -= scale * vn * ny;
  const gm = ball.gearMods;
  const mm = ball.mountMods;
  const wallBounceSpeed = (gm?.wallBounceSpeed ?? 0) + (mm?.wallBounceSpeed ?? 0);
  if (wallBounceSpeed > 0) {
    const postSpd = hypot2(ball.vx, ball.vy);
    if (postSpd > EPS) {
      const boosted = Math.min(13.2, postSpd + wallBounceSpeed);
      const mul = boosted / postSpd;
      ball.vx *= mul;
      ball.vy *= mul;
      if (boosted > speedCapOf(ball)) {
        ball.allowOverCap = true;
      }
    }
  }
  if (gm && gm.reboundCritSec > 0) {
    ball.gearReboundCritRemain = Math.max(ball.gearReboundCritRemain ?? 0, gm.reboundCritSec);
  }
  return true;
}

/**
 * 把圆心约束进「场地圆角矩形内缩球半径」的可玩区，并在穿墙时反弹。
 * 内缩后角半径 = 场地角半径 − 球半径。
 */
export function resolveArenaWall(ball: BallBody): boolean {
  const mapW = arenaWidth();
  const mapH = arenaHeight();
  const r = ball.radius || BALL_RADIUS;
  const minX = r;
  const maxX = mapW - r;
  const minY = r;
  const maxY = mapH - r;
  const cornerR = Math.max(0, ARENA_CORNER_RADIUS - r);
  const leftC = minX + cornerR;
  const rightC = maxX - cornerR;
  const topC = minY + cornerR;
  const bottomC = maxY - cornerR;

  const ox = ball.x;
  const oy = ball.y;
  let nx = 0;
  let ny = 0;
  let hit = false;

  if (ball.x >= leftC && ball.x <= rightC) {
    if (ball.y < minY) {
      ball.y = minY;
      nx = 0;
      ny = 1;
      hit = true;
    } else if (ball.y > maxY) {
      ball.y = maxY;
      nx = 0;
      ny = -1;
      hit = true;
    }
  } else if (ball.y >= topC && ball.y <= bottomC) {
    if (ball.x < minX) {
      ball.x = minX;
      nx = 1;
      ny = 0;
      hit = true;
    } else if (ball.x > maxX) {
      ball.x = maxX;
      nx = -1;
      ny = 0;
      hit = true;
    }
  } else {
    const cx = ball.x < leftC ? leftC : rightC;
    const cy = ball.y < topC ? topC : bottomC;
    const dx = ball.x - cx;
    const dy = ball.y - cy;
    const dist = hypot2(dx, dy);
    if (dist > cornerR) {
      const inv = dist > EPS ? 1 / dist : 0;
      ball.x = cx + dx * inv * cornerR;
      ball.y = cy + dy * inv * cornerR;
      nx = ball.x - ox;
      ny = ball.y - oy;
      hit = true;
    }
  }

  if (!hit) {
    return false;
  }
  const nlen = hypot2(nx, ny);
  if (nlen < EPS) {
    return false;
  }
  const unx = nx / nlen;
  const uny = ny / nlen;
  if (rallyTrackEnabled && !ball.slideWalls && isRallyBumperWallHit(ball.x, ball.y, unx, uny)) {
    return applyRallyBumperBounce(ball, unx, uny);
  }
  if (pinballTableEnabled && !ball.slideWalls) {
    const vn = ball.vx * unx + ball.vy * uny;
    if (vn < 0) {
      const tx = ball.vx - vn * unx;
      const ty = ball.vy - vn * uny;
      ball.vx = tx * 0.99 - 0.95 * vn * unx;
      ball.vy = ty * 0.99 - 0.95 * vn * uny;
      const spd = hypot2(ball.vx, ball.vy);
      const minSpd = ball.pinballBuff?.feverActive ? 7.2 : 6.2;
      if (spd > EPS && spd < minSpd) {
        const s = Math.min(PINBALL_SPEED_CAP, minSpd) / spd;
        ball.vx *= s;
        ball.vy *= s;
      }
      ball.fineTuneRemain = Math.max(ball.fineTuneRemain, PINBALL_FINE_TUNE_SEC);
      ball.wallReboundReady = true;
      return true;
    }
    return false;
  }
  return bounceAlongInwardNormal(ball, unx, uny);
}

/**
 * 矮柱按 2×1 胶囊当墙：与椭圆视觉接近，圆心距段 + 球半径 + 半高。
 */
export function resolvePillarWall(
  ball: BallBody,
  pillar: { readonly x: number; readonly y: number },
): boolean {
  const halfLen = (PILLAR_WIDTH - PILLAR_HEIGHT) / 2;
  const closestX = Math.min(pillar.x + halfLen, Math.max(pillar.x - halfLen, ball.x));
  const closestY = pillar.y;
  const dx = ball.x - closestX;
  const dy = ball.y - closestY;
  const dist = hypot2(dx, dy);
  const minDist = (ball.radius || BALL_RADIUS) + PILLAR_HEIGHT / 2;

  if (dist >= minDist) {
    return false;
  }

  let nx: number;
  let ny: number;
  if (dist < EPS) {
    nx = ball.x >= pillar.x ? 1 : -1;
    ny = 0;
  } else {
    nx = dx / dist;
    ny = dy / dist;
  }

  ball.x = closestX + nx * minDist;
  ball.y = closestY + ny * minDist;
  return bounceAlongInwardNormal(ball, nx, ny);
}

/** 圆形立桩弹性碰撞（八杀马术折返圆桩 / 球门铁立柱复用），兼容磁环壁行与撞后 0.3s 强拧。 */
export function resolveRoundPostWall(
  ball: BallBody,
  post: { readonly x: number; readonly y: number },
  postRadius = EIGHT_KILL_POST_RADIUS,
): boolean {
  const dx = ball.x - post.x;
  const dy = ball.y - post.y;
  const dist = hypot2(dx, dy);
  const minDist = (ball.radius || BALL_RADIUS) + postRadius;
  if (dist >= minDist) {
    return false;
  }
  let nx: number;
  let ny: number;
  if (dist < EPS) {
    nx = ball.x >= post.x ? 1 : -1;
    ny = 0;
  } else {
    nx = dx / dist;
    ny = dy / dist;
  }
  ball.x = post.x + nx * minDist;
  ball.y = post.y + ny * minDist;
  return bounceAlongInwardNormal(ball, nx, ny);
}

let pillarsEnabled = true;
let joustPostsEnabled = false;
let poloPostsEnabled = false;
let rallyTrackEnabled = false;
let pinballTableEnabled = false;

export function setArenaPillarsEnabled(on: boolean): void {
  pillarsEnabled = on;
}

export function arenaPillarsEnabled(): boolean {
  return pillarsEnabled;
}

export function setEightKillPostsEnabled(on: boolean): void {
  joustPostsEnabled = on;
}

export function eightKillPostsEnabled(): boolean {
  return joustPostsEnabled;
}

export function setRoyalPoloPostsEnabled(on: boolean): void {
  poloPostsEnabled = on;
}

export function royalPoloPostsEnabled(): boolean {
  return poloPostsEnabled;
}

export function setIronRallyTrackEnabled(on: boolean): void {
  rallyTrackEnabled = on;
}

export function ironRallyTrackEnabled(): boolean {
  return rallyTrackEnabled;
}

export function setPinballTableWallEnabled(on: boolean): void {
  pinballTableEnabled = on;
}

export function pinballTableWallEnabled(): boolean {
  return pinballTableEnabled;
}

export function resolveArenaObstacles(ball: BallBody): boolean {
  let hit = resolveArenaWall(ball);
  if (rallyTrackEnabled) {
    if (ball.airborneRemain > 0) {
      // 震锤踏岳腾空期间可跨越主岛外角矮垛、分道矮石墙与西侧石墩，仅实心核心区仍作屏障
      if (resolveRoundedRectObstacle(ball, RALLY_CENTER_CORE, bounceAlongInwardNormal)) {
        hit = true;
      }
      return hit;
    }
    if (resolveRoundedRectObstacle(ball, RALLY_CENTER_ISLAND, bounceAlongInwardNormal)) {
      hit = true;
    }
    if (resolveRoundedRectObstacle(ball, RALLY_NORTH_DIVIDER, bounceAlongInwardNormal)) {
      hit = true;
    }
    if (resolveRoundPostWall(ball, RALLY_WEST_POST, RALLY_WEST_POST.radius)) {
      hit = true;
    }
    return hit;
  }
  if (ball.airborneRemain > 0) {
    return hit;
  }
  if (pillarsEnabled) {
    const left = resolvePillarWall(ball, LEFT_PILLAR);
    const right = resolvePillarWall(ball, RIGHT_PILLAR);
    hit = hit || left || right;
  }
  if (joustPostsEnabled) {
    const leftPost = resolveRoundPostWall(ball, LEFT_JOUST_POST, EIGHT_KILL_POST_RADIUS);
    const rightPost = resolveRoundPostWall(ball, RIGHT_JOUST_POST, EIGHT_KILL_POST_RADIUS);
    hit = hit || leftPost || rightPost;
  }
  if (poloPostsEnabled) {
    for (const post of POLO_GOAL_POSTS) {
      if (resolveRoundPostWall(ball, post, POLO_POST_RADIUS)) {
        hit = true;
      }
    }
    for (const obs of POLO_FIELD_OBSTACLES) {
      if (resolveRoundPostWall(ball, obs, obs.radius)) {
        hit = true;
      }
    }
  }
  if (isLargeArenaEnabled()) {
    for (const post of LARGE_MAP_POSTS) {
      if (resolveRoundPostWall(ball, post, LARGE_MAP_POST_RADIUS)) {
        hit = true;
      }
    }
  }
  return hit;
}

export type BallOverlap = {
  nx: number;
  ny: number;
  relSpeed: number;
  approaching: boolean;
  relVx: number;
  relVy: number;
  netForwardA: number;
  netForwardB: number;
};

/** 等质量弹性分离；伤害 / 枪尖门闩 / 普攻 CD / 弹开由 collisionDamage 在接触后结算。虚晃与踏岳腾空中不碰。 */
export function resolveBallBall(a: BallBody, b: BallBody): BallOverlap | null {
  if (
    a.phaseRemain > 0 ||
    b.phaseRemain > 0 ||
    a.airborneRemain > 0 ||
    b.airborneRemain > 0 ||
    a.hookYankRemain > 0 ||
    b.hookYankRemain > 0
  ) {
    return null;
  }
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let dist = hypot2(dx, dy);
  const minDist = a.radius + b.radius;
  if (dist >= minDist) {
    return null;
  }

  let nx: number;
  let ny: number;
  if (dist < EPS) {
    nx = 1;
    ny = 0;
    dist = 0;
  } else {
    nx = dx / dist;
    ny = dy / dist;
  }

  const relVx = a.vx - b.vx;
  const relVy = a.vy - b.vy;
  const relSpeed = hypot2(relVx, relVy);
  const vnA = a.vx * nx + a.vy * ny;
  const vnB = b.vx * nx + b.vy * ny;
  const rel = vnB - vnA;
  const approaching = rel <= 0;
  const netForwardA = approaching ? Math.max(0, vnA - Math.max(0, vnB)) : 0;
  const netForwardB = approaching ? Math.max(0, -vnB - Math.max(0, -vnA)) : 0;

  const overlap = minDist - dist;
  const aLeader = a.hookBrakeConvoyRemain > 0 && b.hookBrakeConvoyLeaderId === a.id;
  const bLeader = b.hookBrakeConvoyRemain > 0 && a.hookBrakeConvoyLeaderId === b.id;
  const sameConvoy =
    a.hookBrakeConvoyLeaderId > 0 && a.hookBrakeConvoyLeaderId === b.hookBrakeConvoyLeaderId;
  if (aLeader || bLeader || sameConvoy) {
    if (aLeader && !bLeader) {
      b.x += nx * overlap;
      b.y += ny * overlap;
    } else if (bLeader && !aLeader) {
      a.x -= nx * overlap;
      a.y -= ny * overlap;
    } else {
      a.x -= nx * overlap * 0.5;
      a.y -= ny * overlap * 0.5;
      b.x += nx * overlap * 0.5;
      b.y += ny * overlap * 0.5;
    }
    return { nx, ny, relSpeed, approaching: false, relVx, relVy, netForwardA: 0, netForwardB: 0 };
  }
  const mA = a.mass > 0 && Number.isFinite(a.mass) ? a.mass : 1;
  const mB = b.mass > 0 && Number.isFinite(b.mass) ? b.mass : 1;
  const invA = 1 / mA;
  const invB = 1 / mB;
  const invSum = invA + invB;
  const shareA = invA / invSum;
  const shareB = invB / invSum;

  const aLocked = a.pinLocked && a.pinRemain > 0;
  const bLocked = b.pinLocked && b.pinRemain > 0;
  if (aLocked && !bLocked) {
    b.x += nx * overlap;
    b.y += ny * overlap;
  } else if (bLocked && !aLocked) {
    a.x -= nx * overlap;
    a.y -= ny * overlap;
  } else {
    a.x -= nx * overlap * shareA;
    a.y -= ny * overlap * shareA;
    b.x += nx * overlap * shareB;
    b.y += ny * overlap * shareB;
  }

  if (rel > 0) {
    return { nx, ny, relSpeed, approaching, relVx, relVy, netForwardA, netForwardB };
  }
  const sameTeam = Boolean(a.team && b.team && a.team === b.team);
  if (aLocked && !bLocked) {
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= 2 * vn * nx;
      b.vy -= 2 * vn * ny;
    }
    a.vx = 0;
    a.vy = 0;
  } else if (bLocked && !aLocked) {
    const vn = a.vx * nx + a.vy * ny;
    if (vn > 0) {
      a.vx -= 2 * vn * nx;
      a.vy -= 2 * vn * ny;
    }
    b.vx = 0;
    b.vy = 0;
  } else if (sameTeam) {
    // 2v2 友军互擦：降低法向弹开系数防卡位/弹飞，同向并骑顺滑提速（受速度上限封顶）
    const soften = 0.62;
    a.vx += rel * nx * soften;
    a.vy += rel * ny * soften;
    b.vx -= rel * nx * soften;
    b.vy -= rel * ny * soften;
    const spdA = hypot2(a.vx, a.vy);
    const spdB = hypot2(b.vx, b.vy);
    if (spdA > 0.5 && spdB > 0.5) {
      const align = (a.vx * b.vx + a.vy * b.vy) / (spdA * spdB);
      if (align > 0.35) {
        const capA = speedCapOf(a);
        const capB = speedCapOf(b);
        const mulA = Math.min(1.07, capA / spdA);
        const mulB = Math.min(1.07, capB / spdB);
        if (mulA > 1) {
          a.vx *= mulA;
          a.vy *= mulA;
        }
        if (mulB > 1) {
          b.vx *= mulB;
          b.vy *= mulB;
        }
      }
    }
  } else {
    // 按质量反比进行弹性冲量交换（等质量 mA=mB=1 时恒等价于 ±rel；重骑 1.35 撞轻骑 0.78 时重骑稳如磐石、轻骑大幅弹飞）
    let effInvA = invA;
    let effInvB = invB;
    if (a.archetypeApplied && a.hero === 'nail' && a.gallopCharge >= 0.6 && !a.passiveArmorSteadyUsed) {
      effInvA *= 0.5;
      a.passiveArmorSteadyUsed = true;
      a.passiveArmorSteadyResetRemain = 3.5;
    }
    if (b.archetypeApplied && b.hero === 'nail' && b.gallopCharge >= 0.6 && !b.passiveArmorSteadyUsed) {
      effInvB *= 0.5;
      b.passiveArmorSteadyUsed = true;
      b.passiveArmorSteadyResetRemain = 3.5;
    }
    const imp = (2 * rel) / invSum;
    a.vx += imp * effInvA * nx;
    a.vy += imp * effInvA * ny;
    b.vx -= imp * effInvB * nx;
    b.vy -= imp * effInvB * ny;
  }
  return { nx, ny, relSpeed, approaching, relVx, relVy, netForwardA, netForwardB };
}
