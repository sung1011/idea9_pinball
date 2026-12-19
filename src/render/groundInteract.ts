import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { ARENA_BRAWL_PITS } from '../core/arenaBrawl';
import {
  ARENA_CORNER_RADIUS,
  BALL_RADIUS,
  CONTROL_POINT,
  EIGHT_KILL_POST_RADIUS,
  LEFT_JOUST_POST,
  LEFT_PILLAR,
  MAP_HEIGHT,
  MAP_WIDTH,
  PILLAR_HEIGHT,
  PILLAR_WIDTH,
  POLO_BALL_RADIUS,
  POLO_GOAL_Y_MAX,
  POLO_GOAL_Y_MIN,
  REST_SPEED,
  RIGHT_JOUST_POST,
  RIGHT_PILLAR,
} from '../core/constants';
import { isLargeMapMode, type MatchModeId } from '../core/matchMode';
import type { PoloBallSnapshot } from '../core/poloBall';

export type GroundSurface = 'grass' | 'sand' | 'stone';

export type GroundInteractStats = {
  mode: MatchModeId;
  tuftCount: number;
  activeBentCount: number;
  liveTrackCount: number;
  liveFleckCount: number;
};

export type GroundInteractView = {
  root: Container;
  syncMode: (mode: MatchModeId) => void;
  sync: (balls: readonly BallBody[], dt: number, poloBall?: PoloBallSnapshot | null) => void;
  clear: () => void;
  stats: () => GroundInteractStats;
};

type GrassTuft = {
  x: number;
  y: number;
  height: number;
  blades: 4 | 5;
  lean0: number;
  spread: number;
  shade: 0 | 1 | 2;
  /** 0=无花，1=小白雏菊，2=暖黄毛茛 */
  flower: 0 | 1 | 2;
  phase: number;
  bendX: number;
  bendY: number;
  bendVx: number;
  bendVy: number;
  press: number;
};

type GroundTrack = {
  live: boolean;
  surface: GroundSurface;
  x: number;
  y: number;
  ang: number;
  rx: number;
  ry: number;
  age: number;
  life: number;
  alpha: number;
};

type GroundFleck = {
  live: boolean;
  surface: GroundSurface;
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  rot: number;
  spin: number;
  len: number;
  color: number;
  petal: boolean;
  age: number;
  life: number;
};

const TRACK_CAP = 76;
const FLECK_CAP = 68;
const SPRING_K = 36;
const SPRING_DAMP = 6.4;
const MAX_BEND = 0.44;

const GRASS_BLADE_COLORS: Record<MatchModeId, readonly [number, number, number]> = {
  arenaBrawl: [0x2e521c, 0x4b7c2d, 0x7cb046] as const,
  kofDuel: [0x344d1d, 0x55782d, 0x8ab046] as const,
  royalPolo: [0x264e19, 0x3f7829, 0x72b043] as const,
  controlPoint: [0x214417, 0x376626, 0x62993e] as const,
  eightKill: [0x31541e, 0x4b772e, 0x7ba846] as const,
  fourTeams: [0x234619, 0x3b6d28, 0x6ba141] as const,
  bounty8: [0x3b4d1b, 0x627c28, 0xa8a83e] as const,
  ironRoyale: [0x3a471a, 0x607325, 0xa49b39] as const,
  ironRally: [0x544521, 0x7c6734, 0xb89a56] as const,
  bombTag: [0x3a3d20, 0x585c2d, 0x87823d] as const,
  royalPinball: [0x6e5938, 0x8c7349, 0xb59862] as const,
  ringTilt: [0x2c5c1d, 0x498431, 0x80bd4c] as const,
  pveCh1: [0x283e1c, 0x43622a, 0x739240] as const,
  pveCh2: [0x153638, 0x21585c, 0x3ba39c] as const,
  pveCh3: [0x2a3322, 0x465435, 0x768750] as const,
  pveCh4: [0x1a422b, 0x2d6a46, 0x56a874] as const,
  pveCh5: [0x16263a, 0x264463, 0x4a82a8] as const,
  pveCh6: [0x4a3b18, 0x786126, 0xb8963c] as const,
  pveCh7: [0x1b3a44, 0x2e6472, 0x5cc0ce] as const,
  pveCh8: [0x3b2818, 0x634424, 0xa3743a] as const,
  pveCh9: [0x194834, 0x2e7a58, 0x5ec690] as const,
  pveCh10: [0x231942, 0x3a2a6b, 0x7b5cc9] as const,
  pveTutorial: [0x274d1b, 0x43782a, 0x74ae45] as const,
} as const;

const GRASS_FLECK_COLORS = [0x4c8630, 0x6da642, 0x366423] as const;
const SAND_FLECK_COLORS = [0xd4b47c, 0x9b7644, 0xbe9a62] as const;
const STONE_FLECK_COLORS = [0xd8d2c2, 0xa8a292, 0xf6e6b8] as const;

function hash01(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function modeDimensions(mode: MatchModeId): { w: number; h: number } {
  if (isLargeMapMode(mode)) {
    return { w: 84, h: 46 };
  }
  return { w: MAP_WIDTH, h: MAP_HEIGHT };
}

/** 判定场地某世界坐标的地表材质：草地 / 沙地 / 石庭（供静态场地渲染、交互草丛与自动化校验共用）。 */
export function surfaceKindAt(mode: MatchModeId, x: number, y: number): GroundSurface {
  const dims = modeDimensions(mode);
  const cx = dims.w / 2;
  const cy = dims.h / 2;

  if (mode === 'pveTutorial') {
    if (Math.abs(y - cy) <= 3.6 && x >= 3.2 && x <= dims.w - 2.6) {
      return 'sand';
    }
    return 'grass';
  }

  if (mode === 'pveCh10') {
    if (Math.hypot(x - 50.0, y - cy) <= 8.4) {
      return 'stone';
    }
    if (Math.abs(y - cy) <= 3.8 && x >= 8.0 && x <= 78.0) {
      return 'sand';
    }
    return 'grass';
  }

  if (mode === 'pveCh9') {
    if (Math.hypot(x - 48.0, y - cy) <= 8.2) {
      return 'stone';
    }
    if (Math.abs(y - cy) <= 3.8 && x >= 8.0 && x <= 78.0) {
      return 'sand';
    }
    return 'grass';
  }

  if (mode === 'pveCh8') {
    if (Math.hypot(x - 50.0, y - cy) <= 8.8) {
      return 'stone';
    }
    if (Math.abs(y - cy) <= 4.8 && x >= 8.0 && x <= 78.0) {
      return 'sand';
    }
    return 'grass';
  }

  if (mode === 'pveCh7') {
    if (Math.hypot(x - 48.0, y - cy) <= 8.4) {
      return 'stone';
    }
    if (Math.abs(y - cy) <= 2.6 && x >= 10.0 && x <= 76.0) {
      return 'stone';
    }
    return 'grass';
  }

  if (mode === 'pveCh6') {
    // 第六章·断崖猎谷（荒原兽栏）：中轴红砂峡口突围兽道（sand）+ 东谷巨骨围猎石圈与捕兽夹石座（stone），南北两翼为苍黄荒原猎草坡
    if (Math.hypot(x - 50.0, y - cy) <= 7.8) {
      return 'stone';
    }
    for (const [tx, ty, tr] of [
      [41.0, 10.5, 3.0],
      [36.4, 10.5, 2.8],
      [68.0, 23.0, 3.0],
      [63.4, 23.0, 2.8],
      [41.0, 35.5, 3.0],
      [36.4, 35.5, 2.8],
    ] as const) {
      if (Math.hypot(x - tx, y - ty) <= tr) {
        return 'stone';
      }
    }
    if (Math.abs(y - cy) <= 5.2 && x >= 6.0 && x <= 79.0) {
      return 'sand';
    }
    return 'grass';
  }

  if (mode === 'pveCh5') {
    // 第五章·夜幕雷林（影刃禁苑）：中央八角玄石演武坪 + 三座暗哨雷烽石台 + 南北传令夜林石径，外围为月影寒竹草甸
    if (Math.hypot(x - 50.0, y - cy) <= 7.4) {
      return 'stone';
    }
    if (
      (Math.abs(y - cy) <= 2.3 && x >= 13.0 && x <= 70.0) ||
      (Math.abs(y - 7.5) <= 1.5 && x >= 22.0 && x <= 64.0) ||
      (Math.abs(y - 38.5) <= 1.5 && x >= 22.0 && x <= 64.0)
    ) {
      return 'stone';
    }
    for (const [wx, wy, wr] of [
      [38.0, 10.5, 3.2],
      [66.0, 23.0, 3.2],
      [38.0, 35.5, 3.2],
    ] as const) {
      if (Math.hypot(x - wx, y - wy) <= wr) {
        return 'stone';
      }
    }
    return 'grass';
  }

  if (mode === 'pveCh4') {
    // 第四章·沉沦圣堂：中轴白银圣礼十字回廊 + 中央天平星坛 + 三处暗蚀死域石井 + 三座禁咒高台，其余为翡翠圣殿草坪
    if (Math.hypot(x - 42.0, y - cy) <= 8.2) {
      return 'stone';
    }
    if (
      (Math.abs(y - cy) <= 2.6 && x >= 17.0 && x <= 69.0) ||
      (Math.abs(x - 42.0) <= 2.5 && y >= 6.5 && y <= 39.5)
    ) {
      return 'stone';
    }
    for (const [sx2, sy2, r2] of [
      [21.0, 23.0, 3.4],
      [52.0, 11.0, 3.4],
      [52.0, 35.0, 3.4],
      [42.0, 9.5, 3.2],
      [66.0, 23.0, 3.2],
      [42.0, 36.5, 3.2],
    ] as const) {
      if (Math.hypot(x - sx2, y - sy2) <= r2) {
        return 'stone';
      }
    }
    return 'grass';
  }

  if (mode === 'pveCh3') {
    // 第三章·玄甲孤城：中央八角铁砧军阵 + 三条重型攻城槌黑铁轨 + 三座赤焰熔铁火壕石窖 + 十字迎锋驰道，外围为灰烬铁木草坪
    if (Math.hypot(x - 42.0, y - cy) <= 8.4) {
      return 'stone';
    }
    if (
      (Math.abs(x - 20.0) <= 2.3 && y >= 7.8 && y <= 38.2) ||
      (Math.abs(y - 12.0) <= 2.3 && x >= 27.2 && x <= 56.8) ||
      (Math.abs(x - 64.0) <= 2.3 && y >= 7.8 && y <= 38.2) ||
      (Math.abs(y - cy) <= 2.2 && x >= 18.0 && x <= 66.0) ||
      (Math.abs(x - 42.0) <= 2.2 && y >= 6.0 && y <= 40.0)
    ) {
      return 'stone';
    }
    for (const [kx, ky] of [
      [20.0, 23.0],
      [42.0, 12.0],
      [64.0, 23.0],
    ] as const) {
      if (Math.hypot(x - kx, y - ky) <= 4.35) {
        return 'stone';
      }
    }
    return 'grass';
  }

  if (mode === 'pveCh2') {
    // 第二章·星磁双极：外圈超导磁轨 + 中轴天枢护航星轨 + 阴阳太极星盘 + 四座虚空磁渊石座，其余为星苔草坪
    if (x <= 5.2 || x >= dims.w - 5.2 || y <= 5.2 || y >= dims.h - 5.2) {
      return 'stone';
    }
    if ((Math.abs(y - cy) <= 3.6 && x >= 10.8 && x <= 72.8) || Math.hypot(x - 42.0, y - cy) <= 9.8) {
      return 'stone';
    }
    for (const [px, py] of [
      [34.0, 14.2],
      [34.0, 31.8],
      [50.0, 14.2],
      [50.0, 31.8],
    ] as const) {
      if (Math.hypot(x - px, y - py) <= 3.85) {
        return 'stone';
      }
    }
    return 'grass';
  }

  if (mode === 'pveCh1') {
    // 第一章·赤壁铁索关隘：东侧玄铁将台石城（x >= 63.5），中轴黄土战道，南北山脊苍苔野草坡
    if (x >= 63.2) {
      return 'stone';
    }
    if (Math.abs(y - cy) <= 7.2) {
      return 'sand';
    }
    return 'grass';
  }

  if (mode === 'fourTeams') {
    // 四方王座古战场：中央日冕石坛 + 十字石板驰道，四象限广袤苍翠高地草坪
    if (Math.hypot(x - cx, y - cy) <= 7.8) {
      return 'stone';
    }
    if (Math.abs(y - cy) <= 2.4 || Math.abs(x - cx) <= 2.5) {
      return 'stone';
    }
    return 'grass';
  }

  if (mode === 'bounty8') {
    // 金秋旷野赏金猎场：中央黄金祭坛 + 椭圆黄沙跑马环道，内外皆为金秋草原
    const distCenter = Math.hypot((x - cx) / 7.2, (y - cy) / 5.4);
    if (distCenter <= 1) {
      return 'stone';
    }
    const ringR = Math.hypot((x - cx) / 26.5, (y - cy) / 13.8);
    if (ringR >= 0.84 && ringR <= 1.14) {
      return 'sand';
    }
    return 'grass';
  }

  if (mode === 'royalPolo') {
    // 门前小片磨砂禁区草皮缺口，其余全为皇家鲜草坪
    const nearLeftGoal = x < 1.35 && y > POLO_GOAL_Y_MIN + 0.25 && y < POLO_GOAL_Y_MAX - 0.25;
    const nearRightGoal =
      x > MAP_WIDTH - 1.35 && y > POLO_GOAL_Y_MIN + 0.25 && y < POLO_GOAL_Y_MAX - 0.25;
    if (nearLeftGoal || nearRightGoal) {
      const gx = nearLeftGoal ? 0.2 : MAP_WIDTH - 0.2;
      const dx = (x - gx) / 1.15;
      const dy = (y - cy) / 2.65;
      if (dx * dx + dy * dy <= 1) {
        return 'sand';
      }
    }
    return 'grass';
  }

  if (mode === 'controlPoint') {
    // 古堡石庭：中央大石砖广场 + 左右通向出生门与木桩的石板御道，南北两翼与四角为苍翠苔草地
    const dx = (x - CONTROL_POINT.x) / 7.9;
    const dy = (y - CONTROL_POINT.y) / 6.0;
    if (dx * dx + dy * dy <= 1) {
      return 'stone';
    }
    if (Math.abs(y - cy) <= 2.25 && x >= 1.7 && x <= MAP_WIDTH - 1.7) {
      return 'stone';
    }
    return 'grass';
  }

  if (mode === 'arenaBrawl') {
    for (const pit of ARENA_BRAWL_PITS) {
      if (Math.hypot(x - pit.x, y - pit.y) <= pit.radius + 0.62) {
        return 'stone';
      }
    }
    if (Math.hypot(x - cx, y - cy) <= 4.1) {
      return 'stone';
    }
    for (const [kx, ky] of [
      [0, 0],
      [MAP_WIDTH, 0],
      [0, MAP_HEIGHT],
      [MAP_WIDTH, MAP_HEIGHT],
    ] as const) {
      if (Math.hypot(x - kx, y - ky) < 4.5) {
        return 'grass';
      }
    }
    return 'sand';
  }

  if (mode === 'royalPinball') {
    return 'stone';
  }
  if (mode === 'ringTilt') {
    return 'grass';
  }
  if (mode === 'bombTag') {
    for (const [kx, ky] of [
      [0, 0],
      [MAP_WIDTH, 0],
      [0, MAP_HEIGHT],
      [MAP_WIDTH, MAP_HEIGHT],
    ] as const) {
      if (Math.hypot(x - kx, y - ky) < 4.4) {
        return 'grass';
      }
    }
    return 'stone';
  }

  if (mode === 'kofDuel') {
    if (Math.hypot(x - cx, y - cy) <= 4.35) {
      return 'stone';
    }
    for (const [kx, ky] of [
      [0, 0],
      [MAP_WIDTH, 0],
      [0, MAP_HEIGHT],
      [MAP_WIDTH, MAP_HEIGHT],
    ] as const) {
      if (Math.hypot(x - kx, y - ky) < 4.5) {
        return 'grass';
      }
    }
    return 'sand';
  }

  // eightKill：黄金比武沙场，四角圆弧及上下护栏边沿生有野草簇
  const corners = [
    [0, 0],
    [MAP_WIDTH, 0],
    [0, MAP_HEIGHT],
    [MAP_WIDTH, MAP_HEIGHT],
  ] as const;
  for (const [kx, ky] of corners) {
    if (Math.hypot(x - kx, y - ky) < 4.75) {
      return 'grass';
    }
  }
  if ((y < 1.35 || y > MAP_HEIGHT - 1.35) && Math.abs(x - cx) > 3.6) {
    return 'grass';
  }
  return 'sand';
}

function insideModeInner(mode: MatchModeId, x: number, y: number, pad = 0.52): boolean {
  const { w, h } = modeDimensions(mode);
  if (x < pad || x > w - pad || y < pad || y > h - pad) {
    return false;
  }
  const r = Math.max(0.2, ARENA_CORNER_RADIUS - pad);
  const cx = clamp(x, pad + r, w - pad - r);
  const cy = clamp(y, pad + r, h - pad - r);
  return Math.hypot(x - cx, y - cy) <= r;
}

function overlapsObstacle(mode: MatchModeId, x: number, y: number): boolean {
  if (isLargeMapMode(mode)) {
    for (const [px, py] of [
      [26, 15],
      [58, 15],
      [26, 31],
      [58, 31],
    ] as const) {
      if (Math.hypot(x - px, y - py) < 1.65) {
        return true;
      }
    }
    return false;
  }
  if (mode === 'controlPoint') {
    if (Math.hypot(x - CONTROL_POINT.x, y - CONTROL_POINT.y) < CONTROL_POINT.radius + 0.35) {
      return true;
    }
    for (const p of [LEFT_PILLAR, RIGHT_PILLAR]) {
      const dx = (x - p.x) / (PILLAR_WIDTH / 2 + 0.35);
      const dy = (y - p.y) / (PILLAR_HEIGHT / 2 + 0.35);
      if (dx * dx + dy * dy <= 1) {
        return true;
      }
    }
  } else if (mode === 'arenaBrawl') {
    for (const pit of ARENA_BRAWL_PITS) {
      if (Math.hypot(x - pit.x, y - pit.y) < pit.radius + 0.55) {
        return true;
      }
    }
  } else if (mode === 'eightKill' || mode === 'kofDuel') {
    for (const p of [LEFT_JOUST_POST, RIGHT_JOUST_POST]) {
      if (Math.hypot(x - p.x, y - p.y) < EIGHT_KILL_POST_RADIUS + 0.4) {
        return true;
      }
    }
  }
  return false;
}

function buildTuftsForMode(mode: MatchModeId): GrassTuft[] {
  const tufts: GrassTuft[] = [];
  const { w, h } = modeDimensions(mode);
  const isLarge = isLargeMapMode(mode);
  const modeSalt =
    mode === 'royalPolo'
      ? 11
      : mode === 'controlPoint'
        ? 29
        : mode === 'kofDuel'
          ? 41
          : mode === 'fourTeams'
            ? 71
            : mode === 'bounty8'
              ? 89
              : mode === 'pveCh1'
                ? 107
                : mode === 'pveCh2'
                  ? 131
                  : mode === 'pveCh3'
                    ? 149
                    : mode === 'pveCh4'
                      ? 167
                      : mode === 'pveCh5'
                        ? 191
                        : mode === 'pveCh6'
                          ? 211
                          : mode === 'pveCh7'
                            ? 229
                            : mode === 'pveCh8'
                              ? 241
                              : mode === 'pveCh9'
                                ? 257
                                : mode === 'pveCh10'
                                  ? 271
                                  : 53;
  const stepX = isLarge ? 2.75 : mode === 'royalPolo' ? 1.56 : mode === 'controlPoint' ? 1.5 : 1.24;
  const stepY = isLarge ? 2.45 : mode === 'royalPolo' ? 1.38 : mode === 'controlPoint' ? 1.32 : 1.12;

  let idx = 0;
  for (let gx = 0.68; gx < w - 0.6; gx += stepX) {
    for (let gy = 0.64; gy < h - 0.58; gy += stepY) {
      idx += 1;
      const seed = idx * 31 + modeSalt * 197;
      const x = gx + (hash01(seed + 1) - 0.5) * stepX * 0.78;
      const y = gy + (hash01(seed + 2) - 0.5) * stepY * 0.78;
      if (!insideModeInner(mode, x, y, 0.55) || overlapsObstacle(mode, x, y)) {
        continue;
      }
      if (surfaceKindAt(mode, x, y) !== 'grass') {
        continue;
      }
      if (mode === 'royalPolo' && hash01(seed + 3) < 0.14) {
        continue;
      }
      if (mode === 'controlPoint' && hash01(seed + 3) < 0.15) {
        continue;
      }

      const nearMargin = y < 2.2 || y > h - 2.2 || x < 2.4 || x > w - 2.4;
      const flowerRoll = hash01(seed + 7);
      const flower: 0 | 1 | 2 =
        mode === 'bounty8'
          ? flowerRoll > 0.76
            ? 2
            : 0
          : nearMargin && flowerRoll > 0.78
            ? flowerRoll > 0.9
              ? 2
              : 1
            : 0;

      tufts.push({
        x,
        y,
        height: 0.24 + hash01(seed + 4) * 0.14,
        blades: hash01(seed + 5) > 0.44 ? 5 : 4,
        lean0: (hash01(seed + 6) - 0.5) * 0.13,
        spread: 0.145 + hash01(seed + 8) * 0.075,
        shade: (Math.floor(hash01(seed + 9) * 3) % 3) as 0 | 1 | 2,
        flower,
        phase: hash01(seed + 10) * Math.PI * 2,
        bendX: 0,
        bendY: 0,
        bendVx: 0,
        bendVy: 0,
        press: 0,
      });
    }
  }

  // 占点古堡石庭边缘补充少量石缝苔草簇，让石庭与草翼过渡更自然
  if (mode === 'controlPoint') {
    const rimCount = 26;
    for (let i = 0; i < rimCount; i += 1) {
      const a = (i / rimCount) * Math.PI * 2 + 0.11;
      const x = CONTROL_POINT.x + Math.cos(a) * 8.12;
      const y = CONTROL_POINT.y + Math.sin(a) * 6.18;
      if (!insideModeInner(mode, x, y, 0.55) || surfaceKindAt(mode, x, y) !== 'grass') {
        continue;
      }
      tufts.push({
        x,
        y,
        height: 0.22 + hash01(i * 41 + 9) * 0.1,
        blades: 4,
        lean0: Math.cos(a) * 0.08,
        spread: 0.14,
        shade: (i % 3) as 0 | 1 | 2,
        flower: i % 7 === 0 ? 1 : 0,
        phase: i * 0.7,
        bendX: 0,
        bendY: 0,
        bendVx: 0,
        bendVy: 0,
        press: 0,
      });
    }
  }

  return tufts;
}

function makeTrack(): GroundTrack {
  return {
    live: false,
    surface: 'grass',
    x: 0,
    y: 0,
    ang: 0,
    rx: 0.24,
    ry: 0.14,
    age: 0,
    life: 1,
    alpha: 0,
  };
}

function makeFleck(): GroundFleck {
  return {
    live: false,
    surface: 'grass',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    rot: 0,
    spin: 0,
    len: 0.14,
    color: GRASS_FLECK_COLORS[0],
    petal: false,
    age: 0,
    life: 0.4,
  };
}

/** 地表微小动态交互层：伏草弹性摇曳、踏草/踏沙暗痕与溅起微草叶/沙砾/石屑。 */
export function createGroundInteractView(initialMode: MatchModeId = 'eightKill'): GroundInteractView {
  const root = new Container();
  root.eventMode = 'none';

  const tracksGfx = new Graphics();
  const tuftsGfx = new Graphics();
  const flecksGfx = new Graphics();
  root.addChild(tracksGfx, tuftsGfx, flecksGfx);

  const tuftsByMode: Record<MatchModeId, GrassTuft[]> = {
    arenaBrawl: buildTuftsForMode('arenaBrawl'),
    kofDuel: buildTuftsForMode('kofDuel'),
    eightKill: buildTuftsForMode('eightKill'),
    controlPoint: buildTuftsForMode('controlPoint'),
    royalPolo: buildTuftsForMode('royalPolo'),
    fourTeams: buildTuftsForMode('fourTeams'),
    bounty8: buildTuftsForMode('bounty8'),
    ironRoyale: buildTuftsForMode('ironRoyale'),
    ironRally: buildTuftsForMode('ironRally'),
    bombTag: buildTuftsForMode('bombTag'),
    royalPinball: buildTuftsForMode('royalPinball'),
    ringTilt: buildTuftsForMode('ringTilt'),
    pveCh1: buildTuftsForMode('pveCh1'),
    pveCh2: buildTuftsForMode('pveCh2'),
    pveCh3: buildTuftsForMode('pveCh3'),
    pveCh4: buildTuftsForMode('pveCh4'),
    pveCh5: buildTuftsForMode('pveCh5'),
    pveCh6: buildTuftsForMode('pveCh6'),
    pveCh7: buildTuftsForMode('pveCh7'),
    pveCh8: buildTuftsForMode('pveCh8'),
    pveCh9: buildTuftsForMode('pveCh9'),
    pveCh10: buildTuftsForMode('pveCh10'),
    pveTutorial: buildTuftsForMode('pveTutorial'),
  };

  let currentMode: MatchModeId = initialMode;
  let windTime = 0;
  let stampSeq = 0;
  const tracks: GroundTrack[] = Array.from({ length: TRACK_CAP }, makeTrack);
  const flecks: GroundFleck[] = Array.from({ length: FLECK_CAP }, makeFleck);
  const trackCarry = new Map<number, number>();
  const fleckCarry = new Map<number, number>();
  const hoofSide = new Map<number, number>();
  const prevPos = new Map<number, { x: number; y: number }>();

  let trackCursor = 0;
  let fleckCursor = 0;

  const spawnTrack = (
    surface: GroundSurface,
    x: number,
    y: number,
    ang: number,
    speedNorm: number,
  ): void => {
    if (!insideModeInner(currentMode, x, y, 0.38)) {
      return;
    }
    const slot = tracks[trackCursor % TRACK_CAP];
    trackCursor = (trackCursor + 1) % TRACK_CAP;
    slot.live = true;
    slot.surface = surface;
    slot.x = x;
    slot.y = y;
    slot.ang = ang;
    slot.rx = surface === 'sand' ? 0.25 + speedNorm * 0.08 : 0.22 + speedNorm * 0.06;
    slot.ry = surface === 'stone' ? 0.11 : 0.14 + speedNorm * 0.03;
    slot.age = 0;
    slot.life = surface === 'sand' ? 2.3 : surface === 'grass' ? 2.0 : 1.05;
    slot.alpha = surface === 'sand' ? 0.24 : surface === 'grass' ? 0.2 : 0.15;
  };

  const spawnFleck = (
    surface: GroundSurface,
    x: number,
    y: number,
    mvx: number,
    mvy: number,
    boost = 1,
  ): void => {
    if (!insideModeInner(currentMode, x, y, 0.35)) {
      return;
    }
    stampSeq += 1;
    const slot = flecks[fleckCursor % FLECK_CAP];
    fleckCursor = (fleckCursor + 1) % FLECK_CAP;
    const r1 = hash01(stampSeq * 17 + 3);
    const r2 = hash01(stampSeq * 23 + 7);
    const r3 = hash01(stampSeq * 31 + 11);
    const spreadAng = Math.atan2(-mvy, -mvx) + (r1 - 0.5) * 1.9;
    const spd = (1.1 + r2 * 1.9) * boost;

    slot.live = true;
    slot.surface = surface;
    slot.x = x + (r1 - 0.5) * 0.32;
    slot.y = y + (r2 - 0.5) * 0.32;
    slot.vx = Math.cos(spreadAng) * spd;
    slot.vy = Math.sin(spreadAng) * spd;
    slot.z = 0.03;
    slot.vz = (1.35 + r3 * 1.15) * boost;
    slot.rot = r1 * Math.PI * 2;
    slot.spin = (r2 - 0.5) * 13;
    slot.age = 0;

    if (surface === 'grass') {
      const nearEdge = y < 2.2 || y > MAP_HEIGHT - 2.2 || x < 2.4 || x > MAP_WIDTH - 2.4;
      const isPetal = nearEdge && r3 > 0.84;
      slot.petal = isPetal;
      slot.color = isPetal
        ? r1 > 0.5
          ? 0xfaf5df
          : 0xf4d35e
        : GRASS_FLECK_COLORS[stampSeq % GRASS_FLECK_COLORS.length];
      slot.len = isPetal ? 0.085 : 0.15 + r3 * 0.1;
      slot.life = 0.38 + r2 * 0.22;
    } else if (surface === 'sand') {
      slot.petal = false;
      slot.color = SAND_FLECK_COLORS[stampSeq % SAND_FLECK_COLORS.length];
      slot.len = 0.06 + r3 * 0.045;
      slot.life = 0.28 + r2 * 0.16;
    } else {
      slot.petal = false;
      slot.color = STONE_FLECK_COLORS[stampSeq % STONE_FLECK_COLORS.length];
      slot.len = 0.065 + r3 * 0.04;
      slot.life = 0.22 + r2 * 0.12;
    }
  };

  const applyMoverToTufts = (
    tufts: readonly GrassTuft[],
    mx: number,
    my: number,
    mvx: number,
    mvy: number,
    radius: number,
    dt: number,
  ): void => {
    const speed = Math.hypot(mvx, mvy);
    const reach = radius + 0.62;
    const reachSq = reach * reach;
    const invSpd = speed > 0.15 ? 1 / speed : 0;
    const vxN = mvx * invSpd;
    const vyN = mvy * invSpd;
    const spdFactor = clamp(speed / 6.5, 0.28, 1.55);

    for (let i = 0; i < tufts.length; i += 1) {
      const t = tufts[i];
      const dx = t.x - mx;
      const dy = t.y - my;
      const dSq = dx * dx + dy * dy;
      if (dSq > reachSq) {
        continue;
      }
      const dist = Math.sqrt(dSq);
      const proximity = 1 - dist / reach;
      const invD = dist > 1e-4 ? 1 / dist : 0;
      const rx = dist > 1e-4 ? dx * invD : 1;
      const ry = dist > 1e-4 ? dy * invD : 0;

      // 径向拨开 + 沿行进方向顺伏，产生自然的踏草分浪感
      const pushX = rx * 0.72 + vxN * 0.58;
      const pushY = ry * 0.72 + vyN * 0.58;
      const pushLen = Math.hypot(pushX, pushY) || 1;
      const targetMag = MAX_BEND * (0.48 + 0.52 * proximity) * Math.min(1.15, 0.55 + spdFactor * 0.45);
      const targetX = (pushX / pushLen) * targetMag;
      const targetY = (pushY / pushLen) * targetMag;

      const pull = Math.min(1, dt * (11 + 10 * proximity));
      t.bendX += (targetX - t.bendX) * pull;
      t.bendY += (targetY - t.bendY) * pull;
      t.bendVx += (pushX / pushLen) * proximity * spdFactor * 4.4 * dt;
      t.bendVy += (pushY / pushLen) * proximity * spdFactor * 4.4 * dt;

      if (dist < radius * 1.05) {
        t.press = Math.max(t.press, clamp(0.45 + proximity * 0.55, 0, 1));
      }
    }
  };

  const paintAll = (): void => {
    const tufts = tuftsByMode[currentMode];
    const palette = GRASS_BLADE_COLORS[currentMode];

    // 1. 踏草暗痕 / 沙地蹄印 / 石面微擦痕
    tracksGfx.clear();
    for (let i = 0; i < tracks.length; i += 1) {
      const tr = tracks[i];
      if (!tr.live) {
        continue;
      }
      const fade = 1 - tr.age / tr.life;
      const a = tr.alpha * fade * fade;
      if (a < 0.008) {
        continue;
      }
      const c = Math.cos(tr.ang);
      const s = Math.sin(tr.ang);
      const ex = tr.x + c * tr.rx * 0.35;
      const ey = tr.y + s * tr.rx * 0.35;
      if (tr.surface === 'grass') {
        tracksGfx.ellipse(tr.x, tr.y, tr.rx, tr.ry);
        tracksGfx.fill({ color: 0x1e3c14, alpha: a });
        tracksGfx.ellipse(ex, ey, tr.rx * 0.62, tr.ry * 0.62);
        tracksGfx.fill({ color: 0x2a4f1b, alpha: a * 0.72 });
      } else if (tr.surface === 'sand') {
        tracksGfx.ellipse(tr.x, tr.y, tr.rx, tr.ry);
        tracksGfx.fill({ color: 0x6b4d27, alpha: a });
        tracksGfx.ellipse(tr.x - c * 0.06, tr.y - s * 0.06, tr.rx * 0.75, tr.ry * 0.68);
        tracksGfx.stroke({ color: 0xd9be8a, width: 0.032, alpha: a * 0.55 });
      } else {
        tracksGfx.moveTo(tr.x - c * tr.rx, tr.y - s * tr.rx);
        tracksGfx.lineTo(tr.x + c * tr.rx, tr.y + s * tr.rx);
        tracksGfx.stroke({ color: 0xd8d3c4, width: 0.055, cap: 'round', alpha: a });
      }
    }

    // 2. 动态伏草簇（按深浅 3 组批量描边，每帧仅 5 次绘制调用）
    tuftsGfx.clear();

    // 2a. 草根阴影底座（被踩扁时微展宽）
    for (let i = 0; i < tufts.length; i += 1) {
      const t = tufts[i];
      const rx = 0.18 + t.press * 0.09;
      const ry = 0.09 + t.press * 0.035;
      tuftsGfx.ellipse(t.x, t.y + 0.03, rx, ry);
    }
    if (tufts.length > 0) {
      tuftsGfx.fill({ color: 0x193111, alpha: 0.22 });
    }

    // 2b. 分 3 个绿色色阶批量绘制饱满 4~5 叶草簇
    for (let shade = 0; shade < 3; shade += 1) {
      let drew = false;
      for (let i = 0; i < tufts.length; i += 1) {
        const t = tufts[i];
        const wave = Math.sin(windTime * 2.15 + t.x * 0.36 + t.y * 0.24 + t.phase);
        const breezeX = wave * 0.044 + 0.014;
        const breezeY = Math.cos(windTime * 1.45 + t.phase) * 0.012;
        const squish = 1 - t.press * 0.44;
        const half = (t.blades - 1) * 0.5;

        for (let b = 0; b < t.blades; b += 1) {
          const bladeShade = (t.shade + b) % 3;
          if (bladeShade !== shade) {
            continue;
          }
          const frac = b - half;
          const bx = t.x + frac * 0.052;
          const by = t.y + Math.abs(frac) * 0.012;
          const bladeH = t.height * (1 - Math.abs(frac) * 0.09) * squish;
          const tipX = bx + frac * t.spread + t.lean0 + breezeX + t.bendX * (0.9 + Math.abs(frac) * 0.12);
          const tipY = by - bladeH + breezeY + t.bendY * 0.85;
          const midX = (bx + tipX) * 0.5 + (t.bendX + breezeX) * 0.3;
          const midY = (by + tipY) * 0.5 - bladeH * 0.13;

          tuftsGfx.moveTo(bx, by);
          tuftsGfx.quadraticCurveTo(midX, midY, tipX, tipY);
          drew = true;
        }
      }
      if (drew) {
        tuftsGfx.stroke({
          color: palette[shade],
          width: shade === 0 ? 0.064 : shade === 1 ? 0.054 : 0.042,
          cap: 'round',
          alpha: shade === 0 ? 0.8 : shade === 1 ? 0.86 : 0.84,
        });
      }
    }

    // 2c. 边沿微野花（随对应草簇一起轻轻摆动伏倒）
    for (let i = 0; i < tufts.length; i += 1) {
      const t = tufts[i];
      if (t.flower === 0) {
        continue;
      }
      const wave = Math.sin(windTime * 2.15 + t.x * 0.36 + t.y * 0.24 + t.phase);
      const squish = 1 - t.press * 0.42;
      const fx = t.x + t.lean0 + wave * 0.045 + t.bendX * 1.05;
      const fy = t.y - t.height * 0.92 * squish + t.bendY * 0.9;
      tuftsGfx.circle(fx, fy, 0.058);
      tuftsGfx.fill({ color: t.flower === 1 ? 0xfbf7e4 : 0xf4d35e, alpha: 0.88 });
      tuftsGfx.circle(fx, fy, 0.022);
      tuftsGfx.fill({ color: t.flower === 1 ? 0xeab308 : 0xb45309, alpha: 0.85 });
    }

    // 3. 溅起的微草叶 / 野花瓣 / 沙砾 / 石屑
    flecksGfx.clear();
    for (let i = 0; i < flecks.length; i += 1) {
      const f = flecks[i];
      if (!f.live) {
        continue;
      }
      const fade = 1 - f.age / f.life;
      const alpha = Math.min(0.88, fade * 1.15);
      const py = f.y - f.z;
      if (f.surface === 'grass' && !f.petal) {
        const dx = Math.cos(f.rot) * f.len * 0.5;
        const dy = Math.sin(f.rot) * f.len * 0.5;
        flecksGfx.moveTo(f.x - dx, py - dy);
        flecksGfx.lineTo(f.x + dx, py + dy);
        flecksGfx.stroke({ color: f.color, width: 0.042, cap: 'round', alpha });
      } else {
        flecksGfx.circle(f.x, py, f.len * 0.55);
        flecksGfx.fill({ color: f.color, alpha });
      }
    }
  };

  const clear = (): void => {
    for (const list of Object.values(tuftsByMode)) {
      for (const t of list) {
        t.bendX = 0;
        t.bendY = 0;
        t.bendVx = 0;
        t.bendVy = 0;
        t.press = 0;
      }
    }
    for (const tr of tracks) {
      tr.live = false;
    }
    for (const fl of flecks) {
      fl.live = false;
    }
    trackCarry.clear();
    fleckCarry.clear();
    hoofSide.clear();
    prevPos.clear();
    paintAll();
  };

  paintAll();

  return {
    root,
    syncMode: (mode) => {
      if (mode === currentMode) {
        return;
      }
      currentMode = mode;
      clear();
    },
    sync: (balls, dt, poloBall) => {
      const stepDt = Math.max(0, Math.min(dt, 0.06));
      const tufts = tuftsByMode[currentMode];
      windTime += stepDt;

      // 1. 推进伏草弹性回弹
      if (stepDt > 0) {
        for (let i = 0; i < tufts.length; i += 1) {
          const t = tufts[i];
          const ax = -SPRING_K * t.bendX - SPRING_DAMP * t.bendVx;
          const ay = -SPRING_K * t.bendY - SPRING_DAMP * t.bendVy;
          t.bendVx += ax * stepDt;
          t.bendVy += ay * stepDt;
          t.bendX = clamp(t.bendX + t.bendVx * stepDt, -MAX_BEND, MAX_BEND);
          t.bendY = clamp(t.bendY + t.bendVy * stepDt, -MAX_BEND, MAX_BEND);
          if (Math.abs(t.bendX) < 1e-4 && Math.abs(t.bendVx) < 1e-3) {
            t.bendX = 0;
            t.bendVx = 0;
          }
          if (Math.abs(t.bendY) < 1e-4 && Math.abs(t.bendVy) < 1e-3) {
            t.bendY = 0;
            t.bendVy = 0;
          }
          if (t.press > 0) {
            t.press = Math.max(0, t.press - stepDt * 1.15);
          }
        }
      }

      // 2. 骑士与马球经过时的草丛拨伏、蹄痕与微草叶溅起
      for (const ball of balls) {
        if (!ball.inPlay || ball.pveRole === 'minion' || ball.pveRole === 'flag') {
          prevPos.delete(ball.id);
          continue;
        }
        const prev = prevPos.get(ball.id);
        const jumped = prev ? Math.hypot(ball.x - prev.x, ball.y - prev.y) > 2.0 : false;
        prevPos.set(ball.id, { x: ball.x, y: ball.y });
        if (jumped) {
          trackCarry.set(ball.id, 0);
          continue;
        }

        if (stepDt > 0) {
          applyMoverToTufts(tufts, ball.x, ball.y, ball.vx, ball.vy, BALL_RADIUS * 1.32, stepDt);
        }

        const speed = Math.hypot(ball.vx, ball.vy);
        if (stepDt > 0 && speed > REST_SPEED * 1.2) {
          const surface = surfaceKindAt(currentMode, ball.x, ball.y);
          const speedNorm = clamp((speed - REST_SPEED) / 8.5, 0, 1);
          const ang = Math.atan2(ball.vy, ball.vx);
          const nx = -Math.sin(ang);
          const ny = Math.cos(ang);

          // 蹄印/踏草暗痕按行进距离节奏落印
          const distAcc = (trackCarry.get(ball.id) ?? 0) + speed * stepDt;
          const stride = surface === 'stone' ? 1.55 : 0.92;
          if (distAcc >= stride) {
            const side = (hoofSide.get(ball.id) ?? 1) * -1;
            hoofSide.set(ball.id, side);
            const backX = ball.x - Math.cos(ang) * 0.34 + nx * side * 0.24;
            const backY = ball.y - Math.sin(ang) * 0.34 + ny * side * 0.24;
            spawnTrack(surface, backX, backY, ang, speedNorm);
            trackCarry.set(ball.id, distAcc % stride);
          } else {
            trackCarry.set(ball.id, distAcc);
          }

          // 微草叶 / 沙砾 / 石屑按速度与草地/沙地概率溅起
          const rate =
            surface === 'grass'
              ? 3.8 + speedNorm * 6.4
              : surface === 'sand'
                ? 2.8 + speedNorm * 5.2
                : speedNorm > 0.38
                  ? 1.8 + speedNorm * 3.2
                  : 0;
          const fAcc = (fleckCarry.get(ball.id) ?? 0) + rate * stepDt;
          if (fAcc >= 1) {
            const count = Math.min(2, Math.floor(fAcc));
            for (let c = 0; c < count; c += 1) {
              spawnFleck(
                surface,
                ball.x - Math.cos(ang) * 0.38,
                ball.y - Math.sin(ang) * 0.38,
                ball.vx,
                ball.vy,
                0.78 + speedNorm * 0.45,
              );
            }
            fleckCarry.set(ball.id, fAcc - Math.floor(fAcc));
          } else {
            fleckCarry.set(ball.id, fAcc);
          }
        }
      }

      // 皇家马球战球滚过草地时同样压伏草丛，重枪抽射时带起草叶
      if (poloBall && poloBall.inPlay && stepDt > 0) {
        applyMoverToTufts(
          tufts,
          poloBall.x,
          poloBall.y,
          poloBall.vx,
          poloBall.vy,
          (poloBall.radius || POLO_BALL_RADIUS) * 1.4,
          stepDt,
        );
        const pSpd = Math.hypot(poloBall.vx, poloBall.vy);
        if (pSpd > 3.5 && surfaceKindAt(currentMode, poloBall.x, poloBall.y) === 'grass') {
          const pAcc = (fleckCarry.get(-999) ?? 0) + (poloBall.powerRemain > 0 ? 11 : 4.2) * stepDt;
          if (pAcc >= 1) {
            spawnFleck(
              'grass',
              poloBall.x,
              poloBall.y,
              poloBall.vx,
              poloBall.vy,
              poloBall.powerRemain > 0 ? 1.25 : 0.85,
            );
            fleckCarry.set(-999, pAcc - 1);
          } else {
            fleckCarry.set(-999, pAcc);
          }
        }
      }

      // 3. 推进痕迹与微草叶生命周期
      if (stepDt > 0) {
        for (let i = 0; i < tracks.length; i += 1) {
          const tr = tracks[i];
          if (!tr.live) {
            continue;
          }
          tr.age += stepDt;
          if (tr.age >= tr.life) {
            tr.live = false;
          }
        }
        for (let i = 0; i < flecks.length; i += 1) {
          const f = flecks[i];
          if (!f.live) {
            continue;
          }
          f.age += stepDt;
          if (f.age >= f.life) {
            f.live = false;
            continue;
          }
          f.x += f.vx * stepDt;
          f.y += f.vy * stepDt;
          f.vx *= Math.max(0, 1 - stepDt * 3.1);
          f.vy *= Math.max(0, 1 - stepDt * 3.1);
          f.vz -= 7.8 * stepDt;
          f.z = Math.max(0, f.z + f.vz * stepDt);
          f.rot += f.spin * stepDt;
        }
      }

      paintAll();
    },
    clear,
    stats: () => {
      const tufts = tuftsByMode[currentMode];
      let activeBentCount = 0;
      for (const t of tufts) {
        if (Math.hypot(t.bendX, t.bendY) > 0.035 || t.press > 0.08) {
          activeBentCount += 1;
        }
      }
      let liveTrackCount = 0;
      for (const tr of tracks) {
        if (tr.live) {
          liveTrackCount += 1;
        }
      }
      let liveFleckCount = 0;
      for (const fl of flecks) {
        if (fl.live) {
          liveFleckCount += 1;
        }
      }
      return {
        mode: currentMode,
        tuftCount: tufts.length,
        activeBentCount,
        liveTrackCount,
        liveFleckCount,
      };
    },
  };
}
