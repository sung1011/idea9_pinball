import { Container, Graphics } from 'pixi.js';
import { ARENA_BRAWL_PITS } from '../core/arenaBrawl';
import {
  LARGE_MAP_HEIGHT,
  LARGE_MAP_POST_RADIUS,
  LARGE_MAP_POSTS,
  LARGE_MAP_WIDTH,
} from '../core/arenaBounds';
import type { BallBody } from '../core/ballBody';
import {
  ALTAR_BELL_RADIUS,
  ALTAR_MAX_X,
  ALTAR_MIN_X,
  ALTAR_RAIL_HALF_SPAN,
  ARENA_CORNER_RADIUS,
  BLUE_SPAWNS,
  CONTROL_POINT,
  EIGHT_KILL_POST_RADIUS,
  LEFT_JOUST_POST,
  LEFT_PILLAR,
  MAP_HEIGHT,
  MAP_WIDTH,
  PILLAR_HEIGHT,
  PILLAR_WIDTH,
  POLO_GOAL_Y_MAX,
  POLO_GOAL_Y_MIN,
  RED_SPAWNS,
  RIGHT_JOUST_POST,
  RIGHT_PILLAR,
} from '../core/constants';
import {
  isArenaBrawlMode,
  isBombTagMode,
  isBounty8Mode,
  isControlPointMode,
  isEightKill,
  isFourTeamsMode,
  isIronRallyMode,
  isIronRoyaleMode,
  isKofDuelMode,
  isLargeMapMode,
  isRingTiltMode,
  isRoyalPinballMode,
  isRoyalPoloMode,
  type MatchModeId,
} from '../core/matchMode';
import type { AltarSnapshot, MidpointHold } from '../core/matchSession';
import type { PoloBallSnapshot } from '../core/poloBall';
import { potionFocalSpots, potionLargeFocalSpots } from '../core/potionField';
import type { StallFence } from '../core/stallFences';
import { TEAM_META, teamMetaOf } from '../core/teamMeta';
import {
  createGroundInteractView,
  surfaceKindAt,
  type GroundInteractStats,
} from './groundInteract';

const WOOD = 0xc4a574;
const WOOD_MID = 0x8b5a2b;
const WOOD_DARK = 0x5c3a1a;
const WOOD_DEEP = 0x2e1b0d;
const WOOD_WASH = 0xd8c08a;
const CREST = 0xf4f0e4;

// 八杀：红砂骑士比武场色板
const SAND_BASE = 0xb5915b;
const SAND_LIGHT = 0xc4a16a;
const SAND_DARK = 0xa27e49;
const SAND_RUT = 0x8d6938;

// 占点：古堡石庭与苔草翼色板
const MOSS_TURF_A = 0x3f692d;
const MOSS_TURF_B = 0x355c25;
const STONE_BASE = 0xcfc3ab;
const STONE_LIGHT = 0xe9dfc9;
const STONE_SHADOW = 0x7c725f;
const FLAGSTONE_PALETTE = [0x989281, 0x8c8676, 0xa29c8b, 0x827d6e] as const;

// 皇家马球：皇家翡翠鲜草球场色板
const POLO_TURF_A = 0x4a7e31;
const POLO_TURF_B = 0x3f7029;
const ROYAL_RAIL = 0xe2dac6;
const ROYAL_GOLD = 0xd4a63a;

function hash01(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** 2.5D 俯视立体包铁木桩：底盘严格贴合 2×1 物理椭圆，增加统一右下长斜影、圆柱立面厚度、顶部微抬受光端面与铁铆钉。 */
function drawPillar(cx: number, cy: number): Graphics {
  const pillar = new Graphics();
  const rx = PILLAR_WIDTH / 2;
  const ry = PILLAR_HEIGHT / 2;
  const capY = cy - 0.17;

  // 统一左上方光照投射的双层右下斜投影
  pillar.ellipse(cx + 0.34, cy + 0.42, rx * 1.18, ry * 1.24);
  pillar.fill({ color: 0x16140f, alpha: 0.22 });
  pillar.ellipse(cx + 0.18, cy + 0.22, rx * 1.04, ry * 1.1);
  pillar.fill({ color: 0x1f1c16, alpha: 0.44 });

  // 2.5D 柱身底盘与暗面立面厚度（精准锚定物理碰撞椭圆）
  pillar.ellipse(cx, cy, rx, ry);
  pillar.fill({ color: 0x2a241f });
  pillar.stroke({ color: 0x181410, width: 0.05 });
  pillar.rect(cx - rx, capY, rx * 2, cy - capY);
  pillar.fill({ color: 0x3b352f });
  // 柱身立面暗铁箍装饰线
  pillar.moveTo(cx - rx * 0.96, cy - 0.06);
  pillar.lineTo(cx + rx * 0.96, cy - 0.06);
  pillar.stroke({ color: 0x221d18, width: 0.04, alpha: 0.72 });

  // 抬升顶面受光端盖
  pillar.ellipse(cx, capY, rx, ry);
  pillar.fill({ color: 0x544e47 });
  pillar.stroke({ color: 0x241e18, width: 0.055 });

  pillar.ellipse(cx - 0.03, capY - 0.03, rx * 0.92, ry * 0.9);
  pillar.stroke({ color: 0x9b948a, width: 0.032, alpha: 0.72 });

  pillar.ellipse(cx, capY - 0.02, rx * 0.84, ry * 0.82);
  pillar.fill({ color: WOOD_MID });
  pillar.stroke({ color: WOOD_DARK, width: 0.045 });

  pillar.ellipse(cx - 0.03, capY - 0.04, rx * 0.66, ry * 0.64);
  pillar.fill({ color: 0xb7844e });
  pillar.ellipse(cx - 0.03, capY - 0.04, rx * 0.46, ry * 0.44);
  pillar.stroke({ color: 0x8d5d2e, width: 0.028, alpha: 0.55 });

  pillar.ellipse(cx - 0.03, capY - 0.04, rx * 0.21, ry * 0.24);
  pillar.fill({ color: 0x7b7670 });
  pillar.stroke({ color: 0x302b26, width: 0.035 });
  pillar.ellipse(cx - 0.08, capY - 0.08, rx * 0.075, ry * 0.085);
  pillar.fill({ color: 0xebe6dd, alpha: 0.9 });

  return pillar;
}

/** 2.5D 立体马术折返包铁圆桩 / 大地图战术石墩：底盘严格贴合碰撞圆半径 r，增加圆柱立体高度、双层右下斜投影、垂直铁箍与受光金顶。 */
function drawRoundJoustPost(cx: number, cy: number, r = EIGHT_KILL_POST_RADIUS): Graphics {
  const post = new Graphics();
  const capY = cy - r * 0.24;

  // 绕桩踏深地面暗圈 + 统一左上方光照双层右下斜投影
  post.circle(cx, cy, r * 1.44);
  post.fill({ color: 0x261a0e, alpha: 0.16 });
  post.ellipse(cx + r * 0.42, cy + r * 0.52, r * 1.24, r * 1.06);
  post.fill({ color: 0x160f08, alpha: 0.22 });
  post.ellipse(cx + r * 0.22, cy + r * 0.28, r * 1.06, r * 0.98);
  post.fill({ color: 0x20150a, alpha: 0.44 });

  // 2.5D 柱身底盘与暗面圆柱立面（精准锚定物理圆心 cx, cy 与半径 r）
  post.circle(cx, cy, r);
  post.fill({ color: 0x28231e });
  post.stroke({ color: 0x17130f, width: 0.055 });
  post.rect(cx - r, capY, r * 2, cy - capY);
  post.fill({ color: 0x3a342e });
  // 柱身南侧受光微渐变与垂向铁筋
  post.rect(cx - r * 0.88, capY, r * 0.46, cy - capY);
  post.fill({ color: 0x524b44, alpha: 0.48 });
  for (const fx of [-0.52, 0, 0.52]) {
    post.moveTo(cx + fx * r, capY + r * 0.18);
    post.lineTo(cx + fx * r, cy + r * 0.15);
    post.stroke({ color: 0x1d1814, width: 0.036, alpha: 0.55 });
  }

  // 抬升顶面锻铁防撞护圈与钢铆钉
  post.circle(cx, capY, r);
  post.fill({ color: 0x524c45 });
  post.stroke({ color: 0x221c17, width: 0.06 });

  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    post.circle(cx + Math.cos(a) * (r * 0.89), capY + Math.sin(a) * (r * 0.89), 0.048);
    post.fill({ color: 0xc2bbb0 });
    post.stroke({ color: 0x241e18, width: 0.02 });
  }

  post.circle(cx - 0.015, capY - 0.02, r * 0.78);
  post.fill({ color: WOOD_MID });
  post.stroke({ color: WOOD_DARK, width: 0.048 });

  post.circle(cx - 0.025, capY - 0.03, r * 0.58);
  post.fill({ color: 0xbc8852 });
  post.circle(cx - 0.025, capY - 0.03, r * 0.4);
  post.stroke({ color: 0x8b5a2b, width: 0.028, alpha: 0.6 });

  post.circle(cx - 0.025, capY - 0.03, r * 0.22);
  post.fill({ color: 0xdeb024 });
  post.stroke({ color: 0x3a2410, width: 0.036 });
  post.circle(cx - 0.06, capY - 0.065, r * 0.08);
  post.fill({ color: 0xfff8d6, alpha: 0.94 });

  return post;
}

/** 中轴/两翼圣杯神符地面砂岩刻座（支持经典 4 处与大地图 9 处刷点）。 */
function drawFocalRunePads(spots: readonly { x: number; y: number }[] = potionFocalSpots()): Graphics {
  const g = new Graphics();
  const padR = 0.72;
  for (const spot of spots) {
    g.circle(spot.x, spot.y + 0.04, padR + 0.06);
    g.fill({ color: 0x5c411e, alpha: 0.3 });

    g.circle(spot.x, spot.y, padR);
    g.fill({ color: 0xd7c8ab, alpha: 0.54 });
    g.stroke({ color: 0x7a6549, width: 0.048, alpha: 0.62 });

    g.circle(spot.x, spot.y, padR * 0.64);
    g.stroke({ color: 0xf0e4c8, width: 0.032, alpha: 0.58 });

    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2;
      g.moveTo(spot.x + Math.cos(a) * (padR * 0.68), spot.y + Math.sin(a) * (padR * 0.68));
      g.lineTo(spot.x + Math.cos(a) * (padR * 0.95), spot.y + Math.sin(a) * (padR * 0.95));
      g.stroke({ color: 0xb98216, width: 0.038, alpha: 0.64 });
    }
  }
  return g;
}

function holdColor(hold: MidpointHold): number {
  if (hold === 'red') {
    return 0xe86a5a;
  }
  if (hold === 'blue') {
    return 0x6a9ae0;
  }
  return CREST;
}

function drawHelmetCrest(g: Graphics, cx: number, cy: number, accent: number, held: boolean): void {
  const s = 1.48;
  const offY = 0.05;
  g.moveTo(cx, cy - 0.72 * s + offY);
  g.quadraticCurveTo(cx + 0.54 * s, cy - 0.4 * s + offY, cx + 0.44 * s, cy + 0.16 * s + offY);
  g.lineTo(cx, cy + 0.66 * s + offY);
  g.lineTo(cx - 0.44 * s, cy + 0.16 * s + offY);
  g.quadraticCurveTo(cx - 0.54 * s, cy - 0.4 * s + offY, cx, cy - 0.72 * s + offY);
  g.closePath();
  g.fill({ color: STONE_SHADOW, alpha: 0.42 });

  g.moveTo(cx, cy - 0.72 * s);
  g.quadraticCurveTo(cx + 0.54 * s, cy - 0.4 * s, cx + 0.44 * s, cy + 0.16 * s);
  g.lineTo(cx, cy + 0.66 * s);
  g.lineTo(cx - 0.44 * s, cy + 0.16 * s);
  g.quadraticCurveTo(cx - 0.54 * s, cy - 0.4 * s, cx, cy - 0.72 * s);
  g.closePath();
  g.fill({ color: held ? accent : STONE_LIGHT, alpha: held ? 0.28 : 0.72 });
  g.stroke({ color: held ? accent : STONE_SHADOW, width: 0.065, alpha: 0.9 });

  g.ellipse(cx, cy - 0.12 * s, 0.28 * s, 0.32 * s);
  g.fill({ color: STONE_LIGHT, alpha: 0.95 });
  g.stroke({ color: STONE_SHADOW, width: 0.04, alpha: 0.75 });

  g.moveTo(cx - 0.28 * s, cy - 0.04 * s);
  g.lineTo(cx - 0.22 * s, cy + 0.32 * s);
  g.lineTo(cx - 0.05 * s, cy + 0.42 * s);
  g.lineTo(cx - 0.05 * s, cy - 0.04 * s);
  g.closePath();
  g.fill({ color: STONE_BASE, alpha: 0.95 });

  g.moveTo(cx + 0.28 * s, cy - 0.04 * s);
  g.lineTo(cx + 0.22 * s, cy + 0.32 * s);
  g.lineTo(cx + 0.05 * s, cy + 0.42 * s);
  g.lineTo(cx + 0.05 * s, cy - 0.04 * s);
  g.closePath();
  g.fill({ color: STONE_LIGHT, alpha: 0.95 });

  g.rect(cx - 0.04 * s, cy - 0.2 * s, 0.08 * s, 0.54 * s);
  g.fill({ color: 0x3b352c, alpha: 0.78 });
  g.rect(cx - 0.2 * s, cy - 0.06 * s, 0.4 * s, 0.07 * s);
  g.fill({ color: 0x3b352c, alpha: 0.78 });
}

/** 拔河移动圣坛与中央实体「撞钟铜柱」：对齐 3.6 格移动判定圆 + 0.56 格实体铜钟柱、轨道发光进度带与 2.0s 余温金辉环。 */
function paintControl(
  g: Graphics,
  hold: MidpointHold,
  afterglow = false,
  altar?: AltarSnapshot | null,
): void {
  const color = holdColor(hold);
  const held = hold !== 'none';
  const contested = Boolean(altar?.contested);
  const cx = altar ? altar.x : CONTROL_POINT.x;
  const cy = altar ? altar.y : CONTROL_POINT.y;
  const r = altar ? altar.radius : CONTROL_POINT.radius;
  const bellR = altar ? altar.bellRadius : ALTAR_BELL_RADIUS;
  const pulseRemain = altar?.bellPulseRemain ?? 0;
  const pulseTeam = altar?.bellPulseTeam ?? 'none';
  g.clear();

  // 中央起点至圣坛当前位置的铁轨拔河进度光带
  const dxFromOrigin = cx - CONTROL_POINT.x;
  if (Math.abs(dxFromOrigin) > 0.12) {
    const leadCol = dxFromOrigin > 0 ? 0xe25548 : 0x4f8ee8;
    const x0 = Math.min(CONTROL_POINT.x, cx);
    const spanW = Math.abs(dxFromOrigin);
    g.roundRect(x0, cy - 0.44, spanW, 0.88, 0.22);
    g.fill({ color: leadCol, alpha: 0.34 });
    g.roundRect(x0, cy - 0.22, spanW, 0.44, 0.14);
    g.fill({ color: dxFromOrigin > 0 ? 0xffa68a : 0x9ec8ff, alpha: 0.46 });
  }

  // 圣坛底盘锻铁滑靴（卡扣在上下双轨 cy ± 0.54 上）
  for (const sx of [-2.18, 2.18]) {
    for (const sy of [-0.54, 0.54]) {
      g.roundRect(cx + sx - 0.38, cy + sy - 0.15, 0.76, 0.3, 0.08);
      g.fill({ color: 0x3b352e, alpha: 0.94 });
      g.stroke({ color: 0x1d1914, width: 0.04 });
      g.roundRect(cx + sx - 0.24, cy + sy - 0.07, 0.48, 0.12, 0.04);
      g.fill({ color: 0x9b9286, alpha: 0.76 });
    }
  }

  g.circle(cx, cy + 0.08, r + 0.16);
  g.fill({ color: 0x26231d, alpha: 0.4 });

  if (contested) {
    g.circle(cx, cy, r + 0.2);
    g.stroke({ color: 0xf59f00, width: 0.13, alpha: 0.86 });
  } else if (held && afterglow) {
    g.circle(cx, cy, r + 0.18);
    g.stroke({ color, width: 0.11, alpha: 0.38 });
    const segs = 12;
    for (let i = 0; i < segs; i += 1) {
      const a0 = (i / segs) * Math.PI * 2 + 0.06;
      const a1 = ((i + 0.62) / segs) * Math.PI * 2 + 0.06;
      g.moveTo(cx + Math.cos(a0) * (r + 0.14), cy + Math.sin(a0) * (r + 0.14));
      g.arc(cx, cy, r + 0.14, a0, a1);
      g.stroke({ color: 0xf0c94a, width: 0.075, cap: 'round', alpha: 0.9 });
    }
  }

  g.circle(cx, cy, r);
  g.fill({ color: STONE_BASE, alpha: 0.9 });
  g.stroke({ color: STONE_SHADOW, width: 0.08, alpha: 0.9 });

  for (let i = 0; i < 12; i += 1) {
    const ang = (i * Math.PI) / 6 + Math.PI / 12;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    g.moveTo(cx + c * (r * 0.78), cy + s * (r * 0.78));
    g.lineTo(cx + c * (r - 0.04), cy + s * (r - 0.04));
    g.stroke({ color: STONE_SHADOW, width: 0.042, alpha: 0.56 });
  }

  g.circle(cx, cy, r - 0.08);
  g.stroke({ color: STONE_LIGHT, width: 0.048, alpha: 0.76 });

  g.circle(cx, cy, r * 0.78);
  g.fill({
    color: contested ? 0xd9a13b : held ? color : 0xbdb097,
    alpha: contested ? 0.26 : held ? (afterglow ? 0.25 : 0.36) : 0.9,
  });
  g.stroke({ color: STONE_SHADOW, width: 0.055, alpha: 0.74 });

  // 圣坛盘面推进方向箭纹（红方向右 >>> / 蓝方向左 <<< / 无人时双向暗纹）
  const drawPushChevron = (px: number, dir: 1 | -1, col: number, alpha: number): void => {
    g.moveTo(px - dir * 0.26, cy - 0.44);
    g.lineTo(px + dir * 0.24, cy);
    g.lineTo(px - dir * 0.26, cy + 0.44);
    g.stroke({ color: col, width: 0.11, cap: 'round', join: 'round', alpha });
  };
  if (hold === 'red') {
    drawPushChevron(cx + 1.38, 1, 0xffe3d6, 0.88);
    drawPushChevron(cx + 2.02, 1, 0xe86a5a, 0.94);
  } else if (hold === 'blue') {
    drawPushChevron(cx - 1.38, -1, 0xdbeeff, 0.88);
    drawPushChevron(cx - 2.02, -1, 0x6a9ae0, 0.94);
  } else {
    drawPushChevron(cx - 1.72, -1, STONE_SHADOW, 0.38);
    drawPushChevron(cx + 1.72, 1, STONE_SHADOW, 0.38);
  }

  g.circle(cx, cy, r);
  g.stroke({
    color: contested ? 0xf59f00 : color,
    width: held || contested ? 0.14 : 0.085,
    alpha: held || contested ? 0.96 : 0.8,
  });

  // 撞钟寸进音波扩散金环
  if (pulseRemain > 0) {
    const t = 1 - Math.max(0, Math.min(1, pulseRemain / 0.55));
    const waveR = bellR + 0.15 + t * (r - bellR - 0.2);
    const waveCol = pulseTeam === 'red' ? 0xffb36b : pulseTeam === 'blue' ? 0x82c7ff : 0xffe066;
    g.circle(cx, cy, waveR);
    g.stroke({ color: 0xffe38a, width: 0.14 * (1 - t * 0.45), alpha: (1 - t) * 0.92 });
    g.circle(cx, cy, Math.max(bellR + 0.08, waveR - 0.28));
    g.stroke({ color: waveCol, width: 0.08, alpha: (1 - t) * 0.72 });
  }

  // 中央实体「皇家撞钟铜柱」（严格对齐物理半径 bellR = 0.56）
  g.circle(cx, cy, bellR + 0.24);
  g.stroke({ color: STONE_SHADOW, width: 0.045, alpha: 0.55 });
  g.ellipse(cx + 0.08, cy + 0.1, bellR * 1.12, bellR * 1.08);
  g.fill({ color: 0x241a0e, alpha: 0.46 });

  // 锻铁防撞底座环
  g.circle(cx, cy, bellR);
  g.fill({ color: 0x463d34 });
  g.stroke({ color: 0x1e1812, width: 0.055 });

  // 钟体青铜穹顶
  const bellHot = pulseRemain > 0;
  g.circle(cx - 0.015, cy - 0.02, bellR * 0.82);
  g.fill({ color: bellHot ? 0xf2c14e : 0xb8842c });
  g.stroke({ color: 0x5c3c10, width: 0.048 });

  // 四方撞钟铜钉
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    g.circle(cx + Math.cos(a) * (bellR * 0.64), cy + Math.sin(a) * (bellR * 0.64), 0.052);
    g.fill({ color: 0xffe6a3 });
    g.stroke({ color: 0x4d310c, width: 0.02 });
  }

  // 钟顶鎏金蒲牢钮与高光
  g.circle(cx - 0.025, cy - 0.03, bellR * 0.48);
  g.fill({ color: bellHot ? 0xffe48f : 0xd9a63c });
  g.stroke({ color: 0x704a14, width: 0.032, alpha: 0.8 });
  g.roundRect(cx - 0.16, cy - 0.085, 0.28, 0.11, 0.04);
  g.fill({ color: 0xfff3c4, alpha: 0.92 });
  g.stroke({ color: 0x59390e, width: 0.026 });
}

/** 在指定草地区域铺设细腻静态草纹底层（短草绒与受光草尖），衬托上层动态互动草簇。 */
function paintStaticGrassGrain(
  g: Graphics,
  mode: MatchModeId,
  darkCol: number,
  lightCol: number,
  step = 1.25,
): void {
  const large = isLargeMapMode(mode);
  const w = large ? LARGE_MAP_WIDTH : MAP_WIDTH;
  const h = large ? LARGE_MAP_HEIGHT : MAP_HEIGHT;
  const effStep = large ? Math.max(step, 2.35) : step;
  const salt =
    mode === 'royalPolo'
      ? 101
      : mode === 'controlPoint'
        ? 211
        : mode === 'fourTeams'
          ? 409
          : mode === 'bounty8'
            ? 503
            : 307;
  let n = 0;
  // 先画一批深绿草根绒，再画一批浅绿受光草尖（仅 2 次 stroke）
  const darkPts: { x: number; y: number; h: number; lean: number }[] = [];
  const lightPts: { x: number; y: number; h: number; lean: number }[] = [];
  for (let gx = 0.55; gx < w - 0.45; gx += effStep) {
    for (let gy = 0.55; gy < h - 0.45; gy += effStep * 0.92) {
      n += 1;
      const seed = n * 29 + salt * 73;
      const x = gx + (hash01(seed + 1) - 0.5) * effStep * 0.85;
      const y = gy + (hash01(seed + 2) - 0.5) * effStep * 0.85;
      if (surfaceKindAt(mode, x, y) !== 'grass') {
        continue;
      }
      const bh = 0.12 + hash01(seed + 3) * 0.09;
      const lean = (hash01(seed + 4) - 0.5) * 0.09;
      if (hash01(seed + 5) > 0.48) {
        darkPts.push({ x, y, h: bh, lean });
      } else {
        lightPts.push({ x, y, h: bh, lean });
      }
    }
  }
  for (const p of darkPts) {
    g.moveTo(p.x - 0.04, p.y);
    g.lineTo(p.x - 0.05 + p.lean, p.y - p.h);
    g.moveTo(p.x + 0.03, p.y + 0.01);
    g.lineTo(p.x + 0.06 + p.lean, p.y - p.h * 0.86);
  }
  if (darkPts.length > 0) {
    g.stroke({ color: darkCol, width: 0.042, cap: 'round', alpha: 0.34 });
  }
  for (const p of lightPts) {
    g.moveTo(p.x, p.y);
    g.lineTo(p.x + p.lean + 0.02, p.y - p.h * 1.05);
  }
  if (lightPts.length > 0) {
    g.stroke({ color: lightCol, width: 0.036, cap: 'round', alpha: 0.3 });
  }
}

/** 1) 八杀场地：红砂骑士比武场（暖金比武沙地 + 耙纹赛道 + 中心交枪纹章 + 四角野草丛 + 橡木铁箍彩旗栏）。 */
function drawEightKillTerrain(): Graphics {
  const g = new Graphics();
  const cx = MAP_WIDTH / 2;
  const cy = MAP_HEIGHT / 2;

  // 暖黄比武细沙底色
  g.rect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  g.fill({ color: SAND_BASE });

  // 横向耙平沙带（柔和明暗交替）
  const bands = 10;
  const bandH = MAP_HEIGHT / bands;
  for (let i = 0; i < bands; i += 1) {
    if (i % 2 === 1) {
      g.rect(0, i * bandH, MAP_WIDTH, bandH);
      g.fill({ color: SAND_DARK, alpha: 0.34 });
    }
  }

  // 环绕场地与双圆桩的踏实跑马椭圆环道
  g.ellipse(cx, cy, MAP_WIDTH * 0.37, MAP_HEIGHT * 0.34);
  g.stroke({ color: SAND_RUT, width: 1.85, alpha: 0.2 });
  g.ellipse(cx, cy, MAP_WIDTH * 0.37, MAP_HEIGHT * 0.34);
  g.stroke({ color: SAND_LIGHT, width: 0.45, alpha: 0.25 });

  // 四条出生冲锋沙道压痕
  const paintSandLane = (sx: number, sy: number, dirX: 1 | -1, curveY: number): void => {
    g.moveTo(sx + dirX * 0.5, sy);
    g.quadraticCurveTo(sx + dirX * 3.8, sy + curveY * 0.35, sx + dirX * 6.8, sy + curveY * 1.25);
    g.stroke({ color: SAND_RUT, width: 1.1, cap: 'round', alpha: 0.16 });
  };
  paintSandLane(RED_SPAWNS[0].x, RED_SPAWNS[0].y, 1, 1);
  paintSandLane(RED_SPAWNS[1].x, RED_SPAWNS[1].y, 1, -1);
  paintSandLane(BLUE_SPAWNS[0].x, BLUE_SPAWNS[0].y, -1, 1);
  paintSandLane(BLUE_SPAWNS[1].x, BLUE_SPAWNS[1].y, -1, -1);

  // 细碎沙砾与浅砂斑（增加颗粒质感）
  for (let i = 0; i < 160; i += 1) {
    const px = 1.2 + hash01(i * 19 + 3) * (MAP_WIDTH - 2.4);
    const py = 1.2 + hash01(i * 23 + 7) * (MAP_HEIGHT - 2.4);
    if (surfaceKindAt('eightKill', px, py) !== 'sand') {
      continue;
    }
    const r = 0.05 + hash01(i * 31 + 11) * 0.09;
    g.circle(px, py, r);
    g.fill({ color: i % 2 === 0 ? SAND_LIGHT : SAND_RUT, alpha: 0.24 });
  }

  // 四角与上下护栏边沿自然生出的野草带（对应可踩伏交互野草）
  const corners = [
    [0, 0],
    [MAP_WIDTH, 0],
    [0, MAP_HEIGHT],
    [MAP_WIDTH, MAP_HEIGHT],
  ] as const;
  for (const [kx, ky] of corners) {
    g.circle(kx, ky, 4.9);
    g.fill({ color: 0x3b6124, alpha: 0.55 });
    g.circle(kx, ky, 4.45);
    g.fill({ color: 0x4c7830, alpha: 0.85 });
  }
  for (const yEdge of [0.45, MAP_HEIGHT - 0.45]) {
    g.ellipse(MAP_WIDTH * 0.24, yEdge, 6.2, 1.05);
    g.fill({ color: 0x4c7830, alpha: 0.72 });
    g.ellipse(MAP_WIDTH * 0.76, yEdge, 6.2, 1.05);
    g.fill({ color: 0x4c7830, alpha: 0.72 });
  }
  paintStaticGrassGrain(g, 'eightKill', 0x2c4b1b, 0x76a244, 1.05);

  // 中央决斗白垩双环与交错骑枪浅徽
  g.moveTo(cx, 0.45);
  g.lineTo(cx, MAP_HEIGHT - 0.45);
  g.stroke({ color: 0xf4ead2, width: 0.06, alpha: 0.32 });

  g.circle(cx, cy, 2.25);
  g.stroke({ color: 0xf4ead2, width: 0.07, alpha: 0.34 });
  g.circle(cx, cy, 1.76);
  g.stroke({ color: 0xd4a017, width: 0.045, alpha: 0.34 });

  for (const sign of [-1, 1] as const) {
    g.moveTo(cx - 1.08 * sign, cy - 0.76);
    g.lineTo(cx + 1.08 * sign, cy + 0.76);
    g.stroke({ color: 0xf4ead2, width: 0.075, cap: 'round', alpha: 0.28 });
  }
  g.circle(cx, cy, 0.34);
  g.fill({ color: 0xd4a017, alpha: 0.24 });

  // 四周厚橡木比武栏内影与木框
  g.roundRect(0.22, 0.22, MAP_WIDTH - 0.44, MAP_HEIGHT - 0.44, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0x3b2610, width: 0.28, alpha: 0.38 });
  g.roundRect(0.1, 0.1, MAP_WIDTH - 0.2, MAP_HEIGHT - 0.2, Math.max(0.5, ARENA_CORNER_RADIUS - 0.1));
  g.stroke({ color: WOOD_MID, width: 0.22, alpha: 0.96 });
  g.roundRect(0.18, 0.18, MAP_WIDTH - 0.36, MAP_HEIGHT - 0.36, Math.max(0.45, ARENA_CORNER_RADIUS - 0.16));
  g.stroke({ color: 0xb88752, width: 0.045, alpha: 0.82 });
  g.roundRect(0.22, 0.22, MAP_WIDTH - 0.44, MAP_HEIGHT - 0.44, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: WOOD_DEEP, width: 0.04, alpha: 0.88 });

  // 上下护栏挂红蓝比武小三角旗与铁箍墩
  const fracs = [0.18, 0.36, 0.64, 0.82];
  for (let i = 0; i < fracs.length; i += 1) {
    const x = MAP_WIDTH * fracs[i];
    const teamCol = i < 2 ? 0xc43c3c : 0x3a6fbf;
    for (const top of [true, false]) {
      const y = top ? 0.12 : MAP_HEIGHT - 0.12;
      g.roundRect(x - 0.39, y - 0.14, 0.78, 0.28, 0.06);
      g.fill({ color: 0x6f675b });
      g.stroke({ color: 0x2e2822, width: 0.035 });
      const dir = top ? 1 : -1;
      g.moveTo(x - 0.22, y + dir * 0.12);
      g.lineTo(x + 0.22, y + dir * 0.12);
      g.lineTo(x, y + dir * 0.44);
      g.closePath();
      g.fill({ color: teamCol, alpha: 0.86 });
    }
  }

  return g;
}

/** 2) 占点场地：古堡石庭与苍翠苔草翼（精准裁切错缝石灰岩石板广场与东西御道 + 城堡石垛围墙 + 南北茂密苔草坪）。 */
function drawControlPointTerrain(): Container {
  const root = new Container();
  const base = new Graphics();
  const cx = CONTROL_POINT.x;
  const cy = CONTROL_POINT.y;

  // 苍翠苔草翼底色
  base.rect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  base.fill({ color: MOSS_TURF_A });

  // 极柔和的苔草坡面日光斑块
  for (let i = 0; i < 18; i += 1) {
    const px = 1.5 + hash01(i * 43 + 5) * (MAP_WIDTH - 3.0);
    const py = 1.0 + hash01(i * 53 + 9) * (MAP_HEIGHT - 2.0);
    if (surfaceKindAt('controlPoint', px, py) !== 'grass') {
      continue;
    }
    base.ellipse(px, py, 2.4 + hash01(i * 17) * 1.9, 1.4 + hash01(i * 29) * 1.1);
    base.fill({ color: i % 2 === 0 ? MOSS_TURF_B : 0x4e7e36, alpha: 0.14 });
  }
  paintStaticGrassGrain(base, 'controlPoint', 0x224318, 0x679a41, 0.96);

  // 石庭边缘在草皮上的柔和投影
  base.roundRect(1.55, cy - 2.38, MAP_WIDTH - 3.1, 4.76, 0.7);
  base.fill({ color: 0x1c3013, alpha: 0.34 });
  base.ellipse(cx, cy + 0.1, 8.12, 6.22);
  base.fill({ color: 0x1c3013, alpha: 0.36 });
  root.addChild(base);

  // 石庭与御道石板层（严格裁切于石庭椭圆 + 东西御道轮廓内，杜绝石砖棱角探出圆缘）
  const stoneMask = new Graphics();
  stoneMask.roundRect(1.7, cy - 2.25, MAP_WIDTH - 3.4, 4.5, 0.55);
  stoneMask.ellipse(cx, cy, 7.9, 6.0);
  stoneMask.fill({ color: 0xffffff });

  const stones = new Graphics();
  stones.roundRect(1.7, cy - 2.25, MAP_WIDTH - 3.4, 4.5, 0.55);
  stones.fill({ color: 0x8e8979 });
  stones.ellipse(cx, cy, 7.9, 6.0);
  stones.fill({ color: 0x928c7c });

  const tileW = 1.32;
  const tileH = 0.94;
  let row = 0;
  for (let ty = 3.2; ty < MAP_HEIGHT - 3.2; ty += tileH) {
    row += 1;
    const xOffset = (row % 2) * (tileW * 0.5);
    for (let tx = 1.2 - xOffset; tx < MAP_WIDTH - 1.2; tx += tileW) {
      const midX = tx + tileW * 0.5;
      const midY = ty + tileH * 0.5;
      const inZone =
        ((midX - cx) / 8.7) ** 2 + ((midY - cy) / 6.8) ** 2 <= 1 ||
        (Math.abs(midY - cy) <= 2.8 && midX >= 1.2 && midX <= MAP_WIDTH - 1.2);
      if (!inZone) {
        continue;
      }
      const seed = Math.round(tx * 13 + ty * 37);
      const col = FLAGSTONE_PALETTE[Math.abs(seed) % FLAGSTONE_PALETTE.length];
      stones.roundRect(tx + 0.045, ty + 0.045, tileW - 0.09, tileH - 0.09, 0.08);
      stones.fill({ color: col, alpha: 0.92 });
      stones.stroke({ color: 0x565247, width: 0.042, alpha: 0.65 });

      stones.moveTo(tx + 0.14, ty + 0.1);
      stones.lineTo(tx + tileW - 0.18, ty + 0.1);
      stones.stroke({ color: 0xc8c1af, width: 0.028, alpha: 0.44 });

      if (hash01(seed + 19) > 0.72) {
        stones.ellipse(tx + 0.06, ty + tileH * 0.52, 0.09, 0.16);
        stones.fill({ color: 0x4b7732, alpha: 0.46 });
      }
    }
  }

  const stoneLayer = new Container();
  stoneLayer.addChild(stoneMask, stones);
  stoneLayer.mask = stoneMask;
  root.addChild(stoneLayer);

  // 石庭外缘雕刻石缘石、御道边线与城堡石垛围墙
  const trim = new Graphics();
  trim.roundRect(1.7, cy - 2.25, MAP_WIDTH - 3.4, 4.5, 0.55);
  trim.stroke({ color: 0x5c574b, width: 0.14, alpha: 0.82 });
  trim.ellipse(cx, cy, 7.9, 6.0);
  trim.stroke({ color: 0x5c574b, width: 0.18, alpha: 0.88 });
  trim.ellipse(cx, cy, 7.76, 5.86);
  trim.stroke({ color: 0xc9c2b0, width: 0.055, alpha: 0.64 });

  trim.moveTo(cx, 0.45);
  trim.lineTo(cx, MAP_HEIGHT - 0.45);
  trim.stroke({ color: 0xebe6d6, width: 0.055, alpha: 0.28 });

  // 中轴拔河圣坛双轨石槽与左右终线圣印底座（ALTAR_MIN_X .. ALTAR_MAX_X）
  const railSpan = ALTAR_RAIL_HALF_SPAN * 2;
  trim.roundRect(ALTAR_MIN_X - 0.65, cy - 0.88, railSpan + 1.3, 1.76, 0.42);
  trim.fill({ color: 0x3b372f, alpha: 0.72 });
  trim.stroke({ color: 0x24201a, width: 0.065, alpha: 0.85 });

  // 枕木石梁
  for (let rx = ALTAR_MIN_X; rx <= ALTAR_MAX_X + 0.01; rx += 1.18) {
    trim.roundRect(rx - 0.14, cy - 0.74, 0.28, 1.48, 0.05);
    trim.fill({ color: 0x5c4630, alpha: 0.88 });
    trim.stroke({ color: 0x2a1d11, width: 0.028, alpha: 0.76 });
  }

  // 上下双道包铜重铁轨
  for (const ry of [cy - 0.54, cy + 0.54]) {
    trim.moveTo(ALTAR_MIN_X - 0.45, ry);
    trim.lineTo(ALTAR_MAX_X + 0.45, ry);
    trim.stroke({ color: 0x26221d, width: 0.19, cap: 'round' });
    trim.moveTo(ALTAR_MIN_X - 0.42, ry - 0.02);
    trim.lineTo(ALTAR_MAX_X + 0.42, ry - 0.02);
    trim.stroke({ color: 0x9f9688, width: 0.085, cap: 'round' });
    trim.moveTo(ALTAR_MIN_X - 0.4, ry - 0.045);
    trim.lineTo(ALTAR_MAX_X + 0.4, ry - 0.045);
    trim.stroke({ color: 0xdfd6c5, width: 0.028, cap: 'round', alpha: 0.75 });
  }

  // 中点起点刻度与 50% 半程路标
  trim.roundRect(cx - 0.12, cy - 1.12, 0.24, 2.24, 0.06);
  trim.fill({ color: ROYAL_GOLD, alpha: 0.75 });
  for (const halfSign of [-1, 1] as const) {
    const mx = cx + halfSign * ALTAR_RAIL_HALF_SPAN * 0.5;
    trim.moveTo(mx - halfSign * 0.22, cy - 0.26);
    trim.lineTo(mx + halfSign * 0.2, cy);
    trim.lineTo(mx - halfSign * 0.22, cy + 0.26);
    trim.stroke({
      color: halfSign > 0 ? 0xe86a5a : 0x6a9ae0,
      width: 0.085,
      cap: 'round',
      join: 'round',
      alpha: 0.72,
    });
  }

  // 左右两端的终线嵌合祭座（左端 ALTAR_MIN_X = 蓝方推抵绝杀座；右端 ALTAR_MAX_X = 红方推抵绝杀座）
  for (const endCfg of [
    { x: ALTAR_MIN_X, col: 0x4f8ee8, rim: 0x9ec8ff },
    { x: ALTAR_MAX_X, col: 0xe25548, rim: 0xffb39e },
  ] as const) {
    trim.circle(endCfg.x, cy, CONTROL_POINT.radius);
    trim.stroke({ color: endCfg.col, width: 0.075, alpha: 0.34 });
    trim.circle(endCfg.x, cy, 1.18);
    trim.fill({ color: 0x2c2822, alpha: 0.86 });
    trim.stroke({ color: endCfg.col, width: 0.11, alpha: 0.9 });
    trim.circle(endCfg.x, cy, 0.76);
    trim.fill({ color: endCfg.col, alpha: 0.32 });
    trim.stroke({ color: endCfg.rim, width: 0.055, alpha: 0.85 });
    trim.circle(endCfg.x, cy, 0.3);
    trim.fill({ color: ROYAL_GOLD, alpha: 0.92 });
  }

  trim.roundRect(0.22, 0.22, MAP_WIDTH - 0.44, MAP_HEIGHT - 0.44, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  trim.stroke({ color: 0x1a2614, width: 0.3, alpha: 0.42 });
  trim.roundRect(0.1, 0.1, MAP_WIDTH - 0.2, MAP_HEIGHT - 0.2, Math.max(0.5, ARENA_CORNER_RADIUS - 0.1));
  trim.stroke({ color: 0x736e64, width: 0.24, alpha: 0.96 });
  trim.roundRect(0.18, 0.18, MAP_WIDTH - 0.36, MAP_HEIGHT - 0.36, Math.max(0.45, ARENA_CORNER_RADIUS - 0.16));
  trim.stroke({ color: 0xb2aba0, width: 0.05, alpha: 0.78 });
  trim.roundRect(0.24, 0.24, MAP_WIDTH - 0.48, MAP_HEIGHT - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.22));
  trim.stroke({ color: 0x36332d, width: 0.042, alpha: 0.88 });

  for (const frac of [0.14, 0.28, 0.42, 0.58, 0.72, 0.86]) {
    const x = MAP_WIDTH * frac;
    for (const y of [0.12, MAP_HEIGHT - 0.12]) {
      trim.roundRect(x - 0.46, y - 0.15, 0.92, 0.3, 0.05);
      trim.fill({ color: 0x8b867b });
      trim.stroke({ color: 0x38342e, width: 0.038 });
      trim.roundRect(x - 0.32, y - 0.09, 0.64, 0.12, 0.03);
      trim.fill({ color: 0xc2bcb0, alpha: 0.62 });
    }
  }
  root.addChild(trim);

  return root;
}

/** 炙弹传劫（热山芋狂飙 · 8 人同屏高压角斗场）：深玄武岩炉心石坪 + 炙铜追逐双环 + 四角焦土苔边，高对比突显炙弹引信与飞传弧线。 */
function drawBombTagTerrain(): Container {
  const root = new Container();
  const g = new Graphics();
  const cx = MAP_WIDTH / 2;
  const cy = MAP_HEIGHT / 2;

  // 深玄武岩角斗石坪底色
  g.rect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  g.fill({ color: 0x342c28 });

  // 石板砖缝暗纹（棋盘式暖灰玄岩，保持高清晰度不喧宾夺主）
  const tileW = 3.6;
  const tileH = 3.33;
  for (let gx = 0; gx < MAP_WIDTH; gx += tileW) {
    for (let gy = 0; gy < MAP_HEIGHT; gy += tileH) {
      const idx = Math.floor(gx / tileW) + Math.floor(gy / tileH);
      const shade = idx % 2 === 0 ? 0x3b322d : 0x302824;
      g.rect(gx + 0.05, gy + 0.05, tileW - 0.1, tileH - 0.1);
      g.fill({ color: shade, alpha: 0.92 });
    }
  }

  // 四角焦土苔草弯道衬底
  for (const [kx, ky] of [
    [0, 0],
    [MAP_WIDTH, 0],
    [0, MAP_HEIGHT],
    [MAP_WIDTH, MAP_HEIGHT],
  ] as const) {
    g.circle(kx, ky, 4.4);
    g.fill({ color: 0x3e482b, alpha: 0.72 });
    g.circle(kx, ky, 4.48);
    g.stroke({ color: 0x6b4728, width: 0.1, alpha: 0.65 });
  }

  // 外环椭圆跑马追逐道 + 中心熔炉纹章圈
  g.ellipse(cx, cy, 15.2, 7.2);
  g.fill({ color: 0x453830, alpha: 0.45 });
  g.ellipse(cx, cy, 15.2, 7.2);
  g.stroke({ color: 0xc26a2b, width: 0.13, alpha: 0.52 });

  g.ellipse(cx, cy, 10.2, 4.8);
  g.stroke({ color: 0x8f4d22, width: 0.09, alpha: 0.46 });

  g.circle(cx, cy, 3.3);
  g.fill({ color: 0x4a3428, alpha: 0.68 });
  g.stroke({ color: 0xf97316, width: 0.14, alpha: 0.62 });
  g.circle(cx, cy, 2.0);
  g.stroke({ color: 0xfbbf24, width: 0.075, alpha: 0.55 });

  // 8 方位黄铜星芒指向线（呼应 8 骑环形开局与传弹角斗）
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    g.moveTo(cx + Math.cos(a) * 2.15, cy + Math.sin(a) * 2.15);
    g.lineTo(cx + Math.cos(a) * 3.2, cy + Math.sin(a) * 3.2);
    g.stroke({ color: 0xf59e0b, width: 0.085, alpha: 0.6 });
  }

  // 场边炙铜护框内描边
  g.roundRect(0.16, 0.16, MAP_WIDTH - 0.32, MAP_HEIGHT - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x1c1411, width: 0.24, alpha: 0.92 });
  g.roundRect(0.24, 0.24, MAP_WIDTH - 0.48, MAP_HEIGHT - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0xd97706, width: 0.065, alpha: 0.72 });

  root.addChild(g);
  return root;
}

/** 0) 破阵擂台场地：赤金角斗沙场 + 中轴三座战意金球聚能阵 + 南北四处青铜烈焰熔坑（清晰警示推敌入坑即刻绝杀）。 */
function drawArenaBrawlTerrain(): Container {
  const root = new Container();
  const g = new Graphics();
  const cx = MAP_WIDTH / 2;
  const cy = MAP_HEIGHT / 2;

  // 暖赤金角斗夯砂底色
  g.rect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  g.fill({ color: 0xc98e54 });

  // 四角草甸与擂台交界边沿
  for (const [kx, ky] of [
    [0, 0],
    [MAP_WIDTH, 0],
    [0, MAP_HEIGHT],
    [MAP_WIDTH, MAP_HEIGHT],
  ] as const) {
    g.circle(kx, ky, 4.7);
    g.fill({ color: 0x5c8440, alpha: 0.92 });
    g.circle(kx, ky, 4.78);
    g.stroke({ color: 0x7b562e, width: 0.12, alpha: 0.55 });
  }

  // 中央角斗大圆环与红蓝出阵对决纹线
  g.ellipse(cx, cy, 13.5, 6.8);
  g.fill({ color: 0xd79f63, alpha: 0.52 });
  g.ellipse(cx, cy, 13.5, 6.8);
  g.stroke({ color: 0x8b572a, width: 0.12, alpha: 0.55 });

  g.circle(cx, cy, 4.1);
  g.fill({ color: 0x7c6f60, alpha: 0.85 });
  g.circle(cx, cy, 4.1);
  g.stroke({ color: 0x3f3429, width: 0.11, alpha: 0.88 });
  g.circle(cx, cy, 3.72);
  g.stroke({ color: 0xf0c94a, width: 0.075, alpha: 0.82 });

  // 中轴三座「战意大金球」聚能星盘底座
  for (const frac of [0.38, 0.5, 0.62]) {
    const ox = MAP_WIDTH * frac;
    const r = frac === 0.5 ? 1.25 : 0.95;
    g.circle(ox, cy, r);
    g.fill({ color: 0x4a3520, alpha: 0.45 });
    g.circle(ox, cy, r);
    g.stroke({ color: 0xf0c94a, width: 0.065, alpha: 0.85 });
    g.circle(ox, cy, r * 0.55);
    g.fill({ color: 0xffd43b, alpha: 0.25 });
  }

  // 南北四座「烈焰熔坑」：黑金警示外环 + 锻铜铆钉护圈 + 深渊熔岩火核
  for (const pit of ARENA_BRAWL_PITS) {
    const outerR = pit.radius + 0.42;
    g.circle(pit.x, pit.y, outerR + 0.14);
    g.fill({ color: 0x26150b, alpha: 0.52 });

    // 警示分度弧纹
    const segs = 12;
    for (let i = 0; i < segs; i += 1) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 0.55) / segs) * Math.PI * 2;
      g.moveTo(pit.x + Math.cos(a0) * outerR, pit.y + Math.sin(a0) * outerR);
      g.arc(pit.x, pit.y, outerR, a0, a1);
      g.stroke({
        color: i % 2 === 0 ? 0xffb703 : 0x3b2313,
        width: 0.16,
        cap: 'butt',
        alpha: 0.88,
      });
    }

    // 锻铜炉壁与铆钉
    g.circle(pit.x, pit.y, pit.radius + 0.16);
    g.fill({ color: 0x4a2c18 });
    g.stroke({ color: 0x1d0f07, width: 0.09 });
    for (let rIdx = 0; rIdx < 8; rIdx += 1) {
      const a = (rIdx / 8) * Math.PI * 2 + 0.2;
      g.circle(
        pit.x + Math.cos(a) * (pit.radius + 0.06),
        pit.y + Math.sin(a) * (pit.radius + 0.06),
        0.075,
      );
      g.fill({ color: 0xd4a056, alpha: 0.9 });
    }

    // 2.5D 深陷玄武岩井壁（俯视可见北侧下凹峭壁 + 底部岩浆向上漫射反光，一眼呈现深坑立体纵深）
    g.circle(pit.x, pit.y, pit.radius - 0.06);
    g.fill({ color: 0x1b0703 });
    // 北侧可见内峭壁玄武岩断层
    g.ellipse(pit.x, pit.y - pit.radius * 0.16, pit.radius * 0.88, pit.radius * 0.72);
    g.fill({ color: 0x35170e, alpha: 0.92 });
    // 下沉熔岩火海（圆心略微南移产生真实深井透视落差）
    const lavaY = pit.y + pit.radius * 0.18;
    g.ellipse(pit.x, lavaY, pit.radius * 0.84, pit.radius * 0.72);
    g.fill({ color: 0x9b1c1c, alpha: 0.96 });
    g.ellipse(pit.x, lavaY + pit.radius * 0.05, pit.radius * 0.72, pit.radius * 0.58);
    g.fill({ color: 0xd9381e, alpha: 0.95 });
    g.ellipse(pit.x, lavaY + pit.radius * 0.07, pit.radius * 0.5, pit.radius * 0.39);
    g.fill({ color: 0xf76707, alpha: 0.96 });
    g.ellipse(pit.x, lavaY + pit.radius * 0.08, pit.radius * 0.25, pit.radius * 0.19);
    g.fill({ color: 0xffe066, alpha: 0.96 });
    // 南沿炉口被岩浆映亮的内壁暖橙反光弧（显式 moveTo 避免 Pixi v8 路径从原点连线）
    const southArcR = pit.radius - 0.08;
    const southA0 = Math.PI * 0.16;
    g.moveTo(pit.x + Math.cos(southA0) * southArcR, pit.y + Math.sin(southA0) * southArcR);
    g.arc(pit.x, pit.y, southArcR, southA0, Math.PI * 0.84);
    g.stroke({ color: 0xffa94d, width: 0.09, cap: 'round', alpha: 0.62 });
    // 北沿悬崖厚重顶缘阴影压暗
    const northArcR = pit.radius - 0.07;
    const northA0 = Math.PI * 1.12;
    g.moveTo(pit.x + Math.cos(northA0) * northArcR, pit.y + Math.sin(northA0) * northArcR);
    g.arc(pit.x, pit.y, northArcR, northA0, Math.PI * 1.88);
    g.stroke({ color: 0x120502, width: 0.16, cap: 'round', alpha: 0.85 });

    // 朝向场内的推击引导箭头纹（直观提示“把敌骑推入熔坑”）
    const inDir = pit.side === 'north' ? -1 : 1;
    const ay = pit.y - inDir * (outerR + 0.52);
    g.moveTo(pit.x - 0.45, ay);
    g.lineTo(pit.x, ay + inDir * 0.34);
    g.lineTo(pit.x + 0.45, ay);
    g.stroke({ color: 0xff922b, width: 0.1, cap: 'round', join: 'round', alpha: 0.82 });
  }

  // 内框鎏金护边
  g.roundRect(0.14, 0.14, MAP_WIDTH - 0.28, MAP_HEIGHT - 0.28, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x5c3a1a, width: 0.22, alpha: 0.94 });
  g.roundRect(0.22, 0.22, MAP_WIDTH - 0.44, MAP_HEIGHT - 0.44, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0xe0ae46, width: 0.055, alpha: 0.8 });

  root.addChild(g);
  return root;
}

/** 3) 皇家马球场地：皇家御苑翡翠草坪（鲜亮修剪草条 + 柔和日光斑 + 细密草绒 + 门前磨砂禁区 + 皇家白金护栏）。 */
function drawRoyalPoloTerrain(): Graphics {
  const g = new Graphics();
  const cx = MAP_WIDTH / 2;
  const cy = MAP_HEIGHT / 2;

  g.rect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  g.fill({ color: POLO_TURF_A });

  const stripes = 14;
  const stripeW = MAP_WIDTH / stripes;
  for (let i = 0; i < stripes; i += 1) {
    if (i % 2 === 1) {
      g.rect(i * stripeW, 0, stripeW, MAP_HEIGHT);
      g.fill({ color: POLO_TURF_B, alpha: 0.56 });
    }
  }
  const hStripes = 6;
  const hBand = MAP_HEIGHT / hStripes;
  for (let i = 0; i < hStripes; i += 1) {
    if (i % 2 === 0) {
      g.rect(0, i * hBand, MAP_WIDTH, hBand);
      g.fill({ color: 0x62983f, alpha: 0.07 });
    }
  }

  // 极柔和的日光与三叶草微斑（消除硬椭圆边缘，让草坪自然过渡）
  for (let i = 0; i < 24; i += 1) {
    const px = 2.0 + hash01(i * 37 + 13) * (MAP_WIDTH - 4.0);
    const py = 1.4 + hash01(i * 41 + 17) * (MAP_HEIGHT - 2.8);
    g.ellipse(px, py, 2.0 + hash01(i * 19) * 2.2, 1.2 + hash01(i * 23) * 1.4);
    g.fill({ color: i % 2 === 0 ? 0x679d42 : 0x335e22, alpha: 0.075 });
  }

  // 更密实的静态草绒层，营造饱满鲜草地毯质感
  paintStaticGrassGrain(g, 'royalPolo', 0x29511b, 0x76b047, 0.94);

  // 左右球门前自然磨损的浅沙泥月牙区
  for (const left of [true, false]) {
    const gx = left ? 0.2 : MAP_WIDTH - 0.2;
    g.ellipse(gx, cy, 1.28, (POLO_GOAL_Y_MAX - POLO_GOAL_Y_MIN) * 0.44);
    g.fill({ color: 0x8f774d, alpha: 0.42 });
    g.ellipse(gx, cy, 0.92, (POLO_GOAL_Y_MAX - POLO_GOAL_Y_MIN) * 0.34);
    g.fill({ color: 0xa68c5c, alpha: 0.45 });
  }

  // 球场白垩边线与中线
  g.roundRect(0.62, 0.62, MAP_WIDTH - 1.24, MAP_HEIGHT - 1.24, Math.max(0.5, ARENA_CORNER_RADIUS - 0.5));
  g.stroke({ color: 0xeef5e1, width: 0.06, alpha: 0.32 });
  g.moveTo(cx, 0.62);
  g.lineTo(cx, MAP_HEIGHT - 0.62);
  g.stroke({ color: 0xeef5e1, width: 0.065, alpha: 0.38 });

  // 皇家白漆木护栏与鎏金边线
  g.roundRect(0.22, 0.22, MAP_WIDTH - 0.44, MAP_HEIGHT - 0.44, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0x182b10, width: 0.28, alpha: 0.4 });
  g.roundRect(0.1, 0.1, MAP_WIDTH - 0.2, MAP_HEIGHT - 0.2, Math.max(0.5, ARENA_CORNER_RADIUS - 0.1));
  g.stroke({ color: ROYAL_RAIL, width: 0.22, alpha: 0.96 });
  g.roundRect(0.18, 0.18, MAP_WIDTH - 0.36, MAP_HEIGHT - 0.36, Math.max(0.45, ARENA_CORNER_RADIUS - 0.16));
  g.stroke({ color: ROYAL_GOLD, width: 0.052, alpha: 0.88 });
  g.roundRect(0.23, 0.23, MAP_WIDTH - 0.46, MAP_HEIGHT - 0.46, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0x5c4829, width: 0.038, alpha: 0.82 });

  for (const frac of [0.18, 0.36, 0.64, 0.82]) {
    const x = MAP_WIDTH * frac;
    for (const y of [0.12, MAP_HEIGHT - 0.12]) {
      g.roundRect(x - 0.38, y - 0.14, 0.76, 0.28, 0.06);
      g.fill({ color: ROYAL_GOLD });
      g.stroke({ color: 0x5b4214, width: 0.035 });
      g.roundRect(x - 0.24, y - 0.08, 0.48, 0.1, 0.03);
      g.fill({ color: 0xfff3c2, alpha: 0.75 });
    }
  }

  return g;
}

/** 4) 四军争霸大地图（84×46）：四方王座古战场（苍翠高地草坪 + 四角军团纹章营区 + 十字古石驰道 + 中央日冕王座石坛）。 */
function drawFourTeamsTerrain(): Graphics {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cx = w / 2;
  const cy = h / 2;

  // 高地苍翠底草与宽幅剪草暗带
  g.rect(0, 0, w, h);
  g.fill({ color: 0x3b6829 });
  const stripeW = 4.2;
  for (let x = 0, idx = 0; x < w; x += stripeW, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(x, 0, Math.min(stripeW, w - x), h);
      g.fill({ color: 0x345d23, alpha: 0.72 });
    }
  }

  // 四角军团营地石阶与纹章旗毯（左上赤焰 / 右上鎏金 / 左下翡翠 / 右下苍澜）
  const camps: ReadonlyArray<{ x: number; y: number; color: number }> = [
    { x: 0, y: 0, color: TEAM_META.red.main },
    { x: w - 15.5, y: 0, color: TEAM_META.gold.main },
    { x: 0, y: h - 13.5, color: TEAM_META.jade.main },
    { x: w - 15.5, y: h - 13.5, color: TEAM_META.blue.main },
  ];
  for (const camp of camps) {
    g.roundRect(camp.x + 0.55, camp.y + 0.55, 14.4, 12.4, 0.9);
    g.fill({ color: camp.color, alpha: 0.16 });
    g.stroke({ color: camp.color, width: 0.11, alpha: 0.55 });
    g.roundRect(camp.x + 1.15, camp.y + 1.15, 13.2, 11.2, 0.65);
    g.stroke({ color: ROYAL_GOLD, width: 0.05, alpha: 0.42 });
  }

  // 十字石板驰道（连通东西南北与中央王座石坛，供 1:1 镜头下快速定位方位）
  g.rect(0.35, cy - 2.4, w - 0.7, 4.8);
  g.fill({ color: 0x8f8979, alpha: 0.92 });
  g.rect(cx - 2.5, 0.35, 5.0, h - 0.7);
  g.fill({ color: 0x8f8979, alpha: 0.92 });

  // 驰道石砖接缝与路肩金石边线
  for (let x = 2.5; x < w - 2; x += 2.6) {
    g.moveTo(x, cy - 2.32);
    g.lineTo(x, cy + 2.32);
  }
  for (let y = 2.5; y < h - 2; y += 2.4) {
    g.moveTo(cx - 2.42, y);
    g.lineTo(cx + 2.42, y);
  }
  g.stroke({ color: 0x5c5649, width: 0.05, alpha: 0.52 });

  g.moveTo(0.5, cy - 2.4);
  g.lineTo(w - 0.5, cy - 2.4);
  g.moveTo(0.5, cy + 2.4);
  g.lineTo(w - 0.5, cy + 2.4);
  g.moveTo(cx - 2.5, 0.5);
  g.lineTo(cx - 2.5, h - 0.5);
  g.moveTo(cx + 2.5, 0.5);
  g.lineTo(cx + 2.5, h - 0.5);
  g.stroke({ color: STONE_LIGHT, width: 0.08, alpha: 0.55 });

  // 外围战略方位罗盘大虚环（辅助大地图无缩放镜头感知距中心远近）
  g.circle(cx, cy, 18.5);
  g.stroke({ color: 0xd9cfa8, width: 0.09, alpha: 0.22 });
  g.circle(cx, cy, 30.5);
  g.stroke({ color: 0xd9cfa8, width: 0.08, alpha: 0.16 });

  // 中央日冕王座大石坛（半径 7.8 格）
  g.circle(cx, cy, 7.95);
  g.fill({ color: 0x302c23, alpha: 0.36 });
  g.circle(cx, cy, 7.8);
  g.fill({ color: 0x999281 });
  g.stroke({ color: 0x5e584a, width: 0.14 });
  g.circle(cx, cy, 6.2);
  g.fill({ color: STONE_BASE, alpha: 0.88 });
  g.stroke({ color: ROYAL_GOLD, width: 0.09, alpha: 0.72 });

  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    g.moveTo(cx + Math.cos(a) * 2.4, cy + Math.sin(a) * 2.4);
    g.lineTo(cx + Math.cos(a) * 7.45, cy + Math.sin(a) * 7.45);
    g.stroke({ color: i % 2 === 0 ? ROYAL_GOLD : STONE_SHADOW, width: 0.08, alpha: 0.65 });
  }
  g.circle(cx, cy, 2.35);
  g.fill({ color: 0x6f6654 });
  g.stroke({ color: ROYAL_GOLD, width: 0.11, alpha: 0.88 });
  drawHelmetCrest(g, cx, cy, ROYAL_GOLD, true);

  // 高地静态草纹底层
  paintStaticGrassGrain(g, 'fourTeams', 0x1d3a13, 0x6ea645, 2.35);

  // 战堡石木混合内护栏
  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x4f4a40, width: 0.24, alpha: 0.94 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: ROYAL_GOLD, width: 0.055, alpha: 0.72 });

  return g;
}

/** 5) 八骑赏金大地图（84×46）：金秋旷野赏金猎场（暖金秋草旷野 + 椭圆黄沙跑马环道 + 中央黄金悬赏星坛 + 八门猎徽）。 */
function drawBounty8Terrain(): Graphics {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cx = w / 2;
  const cy = h / 2;

  // 金秋草原基底与斜向暖阳草带
  g.rect(0, 0, w, h);
  g.fill({ color: 0x4e6425 });
  const bandH = 3.85;
  for (let y = 0, idx = 0; y < h; y += bandH, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(0, y, w, Math.min(bandH, h - y));
      g.fill({ color: 0x59702a, alpha: 0.62 });
    }
  }

  // 椭圆黄沙跑马环道（与 surfaceKindAt ringR ∈ [0.84, 1.14] 精确吻合）
  g.ellipse(cx, cy, 26.5 * 1.14, 13.8 * 1.14);
  g.fill({ color: SAND_BASE, alpha: 0.94 });
  g.stroke({ color: SAND_RUT, width: 0.14, alpha: 0.65 });

  g.ellipse(cx, cy, 26.5 * 1.0, 13.8 * 1.0);
  g.stroke({ color: SAND_LIGHT, width: 0.22, alpha: 0.55 });
  g.ellipse(cx, cy, 26.5 * 0.96, 13.8 * 0.96);
  g.stroke({ color: SAND_DARK, width: 0.08, alpha: 0.52 });

  g.ellipse(cx, cy, 26.5 * 0.84, 13.8 * 0.84);
  g.fill({ color: 0x516827 });
  g.stroke({ color: SAND_RUT, width: 0.13, alpha: 0.62 });

  // 四向猎场引导虚线（辅助 1:1 镜头判断猎场象限）
  g.moveTo(cx, 1.4);
  g.lineTo(cx, h - 1.4);
  g.moveTo(1.4, cy);
  g.lineTo(w - 1.4, cy);
  g.stroke({ color: 0xe6d39a, width: 0.075, alpha: 0.2 });

  // 中央黄金悬赏星坛（7.2 × 5.4 石座 + 六芒赏金星徽）
  g.ellipse(cx, cy, 7.35, 5.55);
  g.fill({ color: 0x2b2212, alpha: 0.38 });
  g.ellipse(cx, cy, 7.2, 5.4);
  g.fill({ color: 0xa6987c });
  g.stroke({ color: 0x5d4a26, width: 0.14 });
  g.ellipse(cx, cy, 5.6, 4.1);
  g.fill({ color: 0xcfc1a1, alpha: 0.9 });
  g.stroke({ color: ROYAL_GOLD, width: 0.1, alpha: 0.86 });

  // 中央悬赏五角大金星
  const starOuter = 2.55;
  const starInner = 1.08;
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? starOuter : starInner;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) {
      g.moveTo(px, py);
    } else {
      g.lineTo(px, py);
    }
  }
  g.closePath();
  g.fill({ color: 0xe6b432, alpha: 0.82 });
  g.stroke({ color: 0x6e4b0c, width: 0.09, alpha: 0.9 });

  // 金秋旷野静态草纹底层
  paintStaticGrassGrain(g, 'bounty8', 0x344615, 0xa8aa3e, 2.35);

  // 赏金猎场黑胡桃铆金边栏
  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: WOOD_DARK, width: 0.24, alpha: 0.95 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0xf0c14b, width: 0.065, alpha: 0.84 });

  return g;
}

/** 6) 英雄战役第一章大地图（84×46）：赤壁铁索关隘（南北山脊苍苔坡 + 中轴黄土攻城战道 + 东侧玄铁将台石堡）。 */
function drawPveCh1Terrain(): Graphics {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cy = h / 2;
  const gateX = 63.5;

  // 南北山脊苍苔野草基底
  g.rect(0, 0, w, h);
  g.fill({ color: 0x354d23 });
  const bandH = 4.2;
  for (let y = 0, idx = 0; y < h; y += bandH, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(0, y, gateX, Math.min(bandH, h - y));
      g.fill({ color: 0x3e5829, alpha: 0.55 });
    }
  }

  // 中轴攻城黄土主战道（西门出征营直抵东侧玄铁锁链门）
  g.roundRect(1.2, cy - 7.4, gateX - 0.6, 14.8, 2.2);
  g.fill({ color: SAND_DARK, alpha: 0.92 });
  g.roundRect(1.6, cy - 7.0, gateX - 1.0, 14.0, 2.0);
  g.fill({ color: SAND_BASE, alpha: 0.95 });
  g.stroke({ color: 0x6f5531, width: 0.14, alpha: 0.75 });

  // 战车车辙压痕与推进导向虚线
  for (const ry of [cy - 3.6, cy + 3.6]) {
    g.moveTo(4, ry);
    g.lineTo(gateX - 1.0, ry);
    g.stroke({ color: SAND_RUT, width: 0.34, alpha: 0.38 });
  }
  g.moveTo(4, cy);
  g.lineTo(gateX - 1.0, cy);
  g.stroke({ color: SAND_LIGHT, width: 0.1, alpha: 0.35 });

  // 东侧玄铁督军将台石堡（x = 63.5 .. 84）
  g.rect(gateX - 0.3, 0, w - gateX + 0.3, h);
  g.fill({ color: 0x3d3b38 });
  const tileW = 3.2;
  const tileH = 2.6;
  for (let row = 0, y = 0.6; y < h - 0.6; y += tileH, row += 1) {
    const xStart = gateX + 0.4 + (row % 2 === 1 ? tileW * 0.5 : 0);
    for (let x = xStart; x < w - 1.2; x += tileW) {
      g.roundRect(x, y, Math.min(tileW - 0.14, w - 0.8 - x), tileH - 0.14, 0.14);
      g.fill({ color: (row + Math.floor(x)) % 2 === 0 ? 0x4b4843 : 0x44413c, alpha: 0.9 });
    }
  }

  // 主帅铁屠将台血色重锤纹章圈
  const bx = 73.0;
  g.circle(bx, cy, 6.4);
  g.fill({ color: 0x2a1816, alpha: 0.55 });
  g.stroke({ color: 0xb83b2e, width: 0.16, alpha: 0.82 });
  g.circle(bx, cy, 4.9);
  g.stroke({ color: ROYAL_GOLD, width: 0.09, alpha: 0.72 });

  // 南北山坡静态野草肌理
  paintStaticGrassGrain(g, 'pveCh1', 0x233816, 0x739440, 2.2);

  // 玄铁铆钉石墙内沿
  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x3b3630, width: 0.26, alpha: 0.96 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0xd99b26, width: 0.06, alpha: 0.76 });

  return g;
}

/** 7) 英雄战役第二章大地图（84×46 全开放无门锁）：星磁双极（外环超导磁轨 + 中轴天枢护航星轨 + 阴阳双极星盘 + 四座虚空磁渊基座）。 */
function drawPveCh2Terrain(): Graphics {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cy = h / 2;

  // 全幅深青星苔高地基底（无东门分割，84×46 全图贯通）
  g.rect(0, 0, w, h);
  g.fill({ color: 0x152f33 });
  const bandH = 4.2;
  for (let y = 0, idx = 0; y < h; y += bandH, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(0, y, w, Math.min(bandH, h - y));
      g.fill({ color: 0x1b3b40, alpha: 0.52 });
    }
  }

  // 1) 外圈环城超导磁轨（贴四壁 0.45..5.1 格环形石轨 + 顺时针流光导流标，提示【3·壁行】超导飙车猎车）
  g.roundRect(0.42, 0.42, w - 0.84, h - 0.84, 1.9);
  g.fill({ color: 0x1c2b3d, alpha: 0.96 });
  g.roundRect(5.1, 5.1, w - 10.2, h - 10.2, 1.4);
  g.fill({ color: 0x152f33 });
  for (let y = 5.1, idx = 0; y < h - 5.1; y += bandH, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(5.1, y, w - 10.2, Math.min(bandH, h - 5.1 - y));
      g.fill({ color: 0x1b3b40, alpha: 0.52 });
    }
  }

  g.roundRect(0.95, 0.95, w - 1.9, h - 1.9, 1.65);
  g.stroke({ color: 0x38d9a9, width: 0.14, alpha: 0.62 });
  g.roundRect(5.05, 5.05, w - 10.1, h - 10.1, 1.35);
  g.stroke({ color: 0x38d9a9, width: 0.13, alpha: 0.52 });
  g.roundRect(2.6, 2.6, w - 5.2, h - 5.2, 1.5);
  g.stroke({ color: 0x63e6be, width: 0.08, alpha: 0.28 });

  // 外环顺时针方向导流箭头（北东向、东南向、南西向、西北向）
  const drawChevron = (cx2: number, cy2: number, ux: number, uy: number): void => {
    const px = -uy;
    const py = ux;
    g.moveTo(cx2 - ux * 0.55 + px * 0.62, cy2 - uy * 0.55 + py * 0.62);
    g.lineTo(cx2 + ux * 0.55, cy2 + uy * 0.55);
    g.lineTo(cx2 - ux * 0.55 - px * 0.62, cy2 - uy * 0.55 - py * 0.62);
    g.stroke({ color: 0x63e6be, width: 0.14, cap: 'round', join: 'round', alpha: 0.42 });
  };
  for (let x = 10; x <= w - 10; x += 9.5) {
    drawChevron(x, 2.6, 1, 0);
    drawChevron(x, h - 2.6, -1, 0);
  }
  for (let y = 9.5; y <= h - 9.5; y += 8.5) {
    drawChevron(w - 2.6, y, 0, 1);
    drawChevron(2.6, y, 0, -1);
  }

  // 2) 阴阳双极太极星盘广场（cx = 42, cy = 23, r = 9.6：四座虚空磁渊四角拱卫，上半赤金阳极弧 + 下半苍青阴极弧）
  const dialX = 42.0;
  g.circle(dialX, cy, 9.6);
  g.fill({ color: 0x1e2b3e, alpha: 0.94 });
  g.stroke({ color: ROYAL_GOLD, width: 0.14, alpha: 0.7 });
  g.moveTo(dialX - 8.2, cy);
  g.arc(dialX, cy, 8.2, Math.PI, Math.PI * 2);
  g.stroke({ color: 0xf76707, width: 0.18, alpha: 0.55 });
  g.moveTo(dialX + 8.2, cy);
  g.arc(dialX, cy, 8.2, 0, Math.PI);
  g.stroke({ color: 0x15aabf, width: 0.18, alpha: 0.58 });
  for (let k = 0; k < 8; k += 1) {
    const a = (k * Math.PI) / 4;
    g.moveTo(dialX + Math.cos(a) * 3.8, cy + Math.sin(a) * 3.8);
    g.lineTo(dialX + Math.cos(a) * 9.2, cy + Math.sin(a) * 9.2);
    g.stroke({ color: 0xd9a441, width: 0.08, alpha: 0.36 });
  }

  // 3) 中轴天枢护航星轨（x = 11.2..71.8, y = 23.0，连接西侧起点星台与东侧天枢星坛）
  g.roundRect(11.2, cy - 3.2, 60.6, 6.4, 1.6);
  g.fill({ color: 0x202e42, alpha: 0.95 });
  g.stroke({ color: 0x38d9a9, width: 0.11, alpha: 0.58 });
  g.moveTo(14.0, cy - 2.15);
  g.lineTo(68.0, cy - 2.15);
  g.moveTo(14.0, cy + 2.15);
  g.lineTo(68.0, cy + 2.15);
  g.stroke({ color: 0xd9a441, width: 0.09, alpha: 0.52 });

  // 西侧护航起点星台 (14, 23) 与东侧天枢星坛终点 (68, 23)
  g.circle(14.0, cy, 2.5);
  g.fill({ color: 0x182638, alpha: 0.94 });
  g.stroke({ color: 0x63e6be, width: 0.12, alpha: 0.75 });

  g.circle(68.0, cy, 4.1);
  g.fill({ color: 0x162236, alpha: 0.95 });
  g.stroke({ color: 0x38d9a9, width: 0.16, alpha: 0.86 });
  g.circle(68.0, cy, 2.75);
  g.stroke({ color: ROYAL_GOLD, width: 0.12, alpha: 0.82 });

  // 4) 南北对称四座「虚空磁渊」玄曜石井基座
  const voidPitSpots = [
    [34.0, 14.2],
    [34.0, 31.8],
    [50.0, 14.2],
    [50.0, 31.8],
  ] as const;
  for (const [vx, vy] of voidPitSpots) {
    g.circle(vx, vy, 3.55);
    g.fill({ color: 0x141226, alpha: 0.92 });
    g.stroke({ color: 0x7950f2, width: 0.12, alpha: 0.58 });
  }

  paintStaticGrassGrain(g, 'pveCh2', 0x0f2528, 0x389e95, 2.2);

  // 星磁青铜石垣内沿
  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x1d2b3a, width: 0.26, alpha: 0.96 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0x38d9a9, width: 0.065, alpha: 0.82 });

  return g;
}

/** 英雄战役第三章：玄甲孤城（84×46 黑曜熔炉铁城 + 中央孤城铁砧台 + 三条攻城槌黑铁轨 + 三座赤焰熔铁火壕基座） */
function drawPveCh3Terrain(): Container {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cx = w * 0.5;
  const cy = h * 0.5;

  // 灰烬玄武岩铁木外城草地底色
  g.rect(0, 0, w, h);
  g.fill({ color: 0x262b22 });

  const bandW = 6.0;
  for (let x = 0, idx = 0; x < w; x += bandW, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(x, 0, Math.min(bandW, w - x), h);
      g.fill({ color: 0x2c3227, alpha: 0.48 });
    }
  }

  // 十字玄铁迎锋石板驰道（连接四方突袭口与中央孤城铁砧）
  g.roundRect(18.0, cy - 2.1, 48.0, 4.2, 1.0);
  g.roundRect(cx - 2.1, 6.0, 4.2, 34.0, 1.0);
  g.fill({ color: 0x302e34, alpha: 0.92 });
  g.stroke({ color: 0x5c5346, width: 0.09, alpha: 0.7 });

  // 三条重型攻城槌铆钉黑铁轨道（西轨 x=20, 北轨 y=12, 东轨 x=64）
  const drawIronTrack = (x0: number, y0: number, tw: number, th: number, vertical: boolean): void => {
    g.roundRect(x0, y0, tw, th, 0.8);
    g.fill({ color: 0x222026, alpha: 0.96 });
    g.stroke({ color: 0x8c5a2b, width: 0.1, alpha: 0.72 });
    if (vertical) {
      const midX = x0 + tw * 0.5;
      g.moveTo(midX - 1.05, y0 + 0.8);
      g.lineTo(midX - 1.05, y0 + th - 0.8);
      g.moveTo(midX + 1.05, y0 + 0.8);
      g.lineTo(midX + 1.05, y0 + th - 0.8);
      g.stroke({ color: 0xa89f91, width: 0.11, alpha: 0.58 });
      for (let ty = y0 + 1.6; ty < y0 + th - 1.2; ty += 2.2) {
        g.moveTo(midX - 1.25, ty);
        g.lineTo(midX + 1.25, ty);
        g.stroke({ color: 0x4a3b2c, width: 0.14, alpha: 0.75 });
      }
    } else {
      const midY = y0 + th * 0.5;
      g.moveTo(x0 + 0.8, midY - 1.05);
      g.lineTo(x0 + tw - 0.8, midY - 1.05);
      g.moveTo(x0 + 0.8, midY + 1.05);
      g.lineTo(x0 + tw - 0.8, midY + 1.05);
      g.stroke({ color: 0xa89f91, width: 0.11, alpha: 0.58 });
      for (let tx = x0 + 1.6; tx < x0 + tw - 1.2; tx += 2.2) {
        g.moveTo(tx, midY - 1.25);
        g.lineTo(tx, midY + 1.25);
        g.stroke({ color: 0x4a3b2c, width: 0.14, alpha: 0.75 });
      }
    }
  };
  drawIronTrack(20.0 - 1.85, 8.0, 3.7, 30.0, true);
  drawIronTrack(27.5, 12.0 - 1.85, 29.0, 3.7, false);
  drawIronTrack(64.0 - 1.85, 8.0, 3.7, 30.0, true);

  // 中央「孤城铁砧」重甲八角堡垒石台（cx = 42, cy = 23, r = 8.0）
  g.circle(cx, cy, 8.1);
  g.fill({ color: 0x28252b, alpha: 0.96 });
  g.stroke({ color: 0xd99b26, width: 0.15, alpha: 0.8 });
  g.circle(cx, cy, 5.4);
  g.fill({ color: 0x1f1c22, alpha: 0.94 });
  g.stroke({ color: 0xff922b, width: 0.11, alpha: 0.65 });
  for (let k = 0; k < 8; k += 1) {
    const a = (k * Math.PI) / 4;
    const rx = cx + Math.cos(a) * 6.8;
    const ry = cy + Math.sin(a) * 6.8;
    g.circle(rx, ry, 0.24);
    g.fill({ color: 0xd9a441, alpha: 0.78 });
  }

  // 三座「赤焰熔铁火壕」玄铁石窖底盘
  for (const [kx, ky] of [
    [20.0, 23.0],
    [42.0, 12.0],
    [64.0, 23.0],
  ] as const) {
    g.circle(kx, ky, 4.25);
    g.fill({ color: 0x211410, alpha: 0.95 });
    g.stroke({ color: 0xd9480f, width: 0.14, alpha: 0.72 });
  }

  paintStaticGrassGrain(g, 'pveCh3', 0x1b2216, 0x627342, 2.2);

  // 玄铁锻铜城垛内沿
  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x1c191d, width: 0.26, alpha: 0.96 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0xff922b, width: 0.068, alpha: 0.82 });

  return g;
}

/** 英雄战役第四章：圣链誓约（84×46 沉沦翡翠圣堂 + 象牙白银十字圣礼回廊 + 中央黄金天平圣印 + 暗蚀死域与禁咒祭台基座） */
function drawPveCh4Terrain(): Container {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cx = w * 0.5;
  const cy = h * 0.5;

  // 圣殿深翠苔茵底色
  g.rect(0, 0, w, h);
  g.fill({ color: 0x1b3828 });

  const stripeW = 5.6;
  for (let x = 0, idx = 0; x < w; x += stripeW, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(x, 0, Math.min(stripeW, w - x), h);
      g.fill({ color: 0x214330, alpha: 0.52 });
    }
  }

  // 圣堂十字白银大理石回廊（连接西翼死域、南北圣咏高台与东侧祭坛）
  g.roundRect(17.2, cy - 2.5, 51.6, 5.0, 1.3);
  g.roundRect(cx - 2.4, 6.8, 4.8, 32.4, 1.3);
  g.fill({ color: 0x353d3b, alpha: 0.94 });
  g.stroke({ color: 0x69db7c, width: 0.1, alpha: 0.65 });

  // 暗影冥驹八角星巡礼导引细轨
  const circuit = [
    [20.0, 23.0],
    [35.0, 18.0],
    [42.0, 11.8],
    [49.0, 18.0],
    [63.5, 23.0],
    [49.0, 28.0],
    [42.0, 34.2],
    [35.0, 28.0],
  ] as const;
  g.moveTo(circuit[0][0], circuit[0][1]);
  for (let i = 1; i < circuit.length; i += 1) {
    g.lineTo(circuit[i][0], circuit[i][1]);
  }
  g.closePath();
  g.stroke({ color: 0x9775fa, width: 0.11, alpha: 0.34 });

  // 中央「神圣天平誓约坛」（cx = 42, cy = 23, r = 8.0）
  g.circle(cx, cy, 8.0);
  g.fill({ color: 0x2b3533, alpha: 0.95 });
  g.stroke({ color: ROYAL_GOLD, width: 0.15, alpha: 0.82 });
  g.circle(cx, cy, 5.5);
  g.stroke({ color: 0x51cf66, width: 0.12, alpha: 0.72 });
  for (let k = 0; k < 6; k += 1) {
    const a = (k * Math.PI) / 3;
    g.moveTo(cx + Math.cos(a) * 2.4, cy + Math.sin(a) * 2.4);
    g.lineTo(cx + Math.cos(a) * 7.6, cy + Math.sin(a) * 7.6);
    g.stroke({ color: 0xd9a441, width: 0.08, alpha: 0.44 });
  }

  // 三座北/东/南禁咒主祭黑曜石圆坛
  for (const [ax, ay] of [
    [42.0, 9.5],
    [66.0, 23.0],
    [42.0, 36.5],
  ] as const) {
    g.circle(ax, ay, 2.85);
    g.fill({ color: 0x251b38, alpha: 0.92 });
    g.stroke({ color: 0x9775fa, width: 0.12, alpha: 0.65 });
  }

  paintStaticGrassGrain(g, 'pveCh4', 0x132b1e, 0x4ca36d, 2.2);

  // 白金翡翠圣堂外墙内沿
  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x1c2b24, width: 0.26, alpha: 0.96 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0x69db7c, width: 0.068, alpha: 0.85 });

  return g;
}

/** 第五章·夜幕雷林（84×46 大地图影刃禁苑：夜靛寒竹林地 + 苍青雷纹潜行石径 + 三座暗哨黑曜石台 + 三影分身玄石演武坛） */
function drawPveCh5Terrain(): Container {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cy = h * 0.5;

  // 夜幕深靛竹林底色
  g.rect(0, 0, w, h);
  g.fill({ color: 0x121d2d });

  const stripeW = 5.4;
  for (let x = 0, idx = 0; x < w; x += stripeW, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(x, 0, Math.min(stripeW, w - x), h);
      g.fill({ color: 0x172539, alpha: 0.55 });
    }
  }

  // 中轴影刃潜袭青石道 + 南北传令疾驰林径
  g.roundRect(13.0, cy - 2.3, 57.0, 4.6, 1.2);
  g.fill({ color: 0x222c3c, alpha: 0.94 });
  g.stroke({ color: 0x3bc9db, width: 0.09, alpha: 0.58 });

  for (const laneY of [7.5, 38.5] as const) {
    g.roundRect(22.0, laneY - 1.45, 42.0, 2.9, 0.9);
    g.fill({ color: 0x1d2736, alpha: 0.88 });
    g.stroke({ color: 0x7950f2, width: 0.08, alpha: 0.48 });
  }

  // 东中庭「三影雷纹演武坛」（x = 50, y = 23, r = 7.3）
  const ax = 50.0;
  g.circle(ax, cy, 7.3);
  g.fill({ color: 0x1b2233, alpha: 0.95 });
  g.stroke({ color: 0x66d9e8, width: 0.14, alpha: 0.78 });
  g.circle(ax, cy, 4.6);
  g.stroke({ color: 0x9775fa, width: 0.11, alpha: 0.65 });
  for (let k = 0; k < 3; k += 1) {
    const a = -Math.PI / 3 + (k * Math.PI * 2) / 3;
    const vx = ax + Math.cos(a) * 3.2;
    const vy = cy + Math.sin(a) * 3.2;
    g.circle(vx, vy, 1.25);
    g.stroke({ color: 0x3bc9db, width: 0.08, alpha: 0.45 });
  }

  // 三座暗哨雷烽黑曜石底座
  for (const [wx, wy] of [
    [38.0, 10.5],
    [66.0, 23.0],
    [38.0, 35.5],
  ] as const) {
    g.circle(wx, wy, 2.9);
    g.fill({ color: 0x1a2030, alpha: 0.93 });
    g.stroke({ color: 0x3bc9db, width: 0.11, alpha: 0.66 });
  }

  paintStaticGrassGrain(g, 'pveCh5', 0x0d1724, 0x3b6e91, 2.2);

  // 夜靛雷纹禁苑外墙内沿
  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x0e1522, width: 0.26, alpha: 0.96 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0x66d9e8, width: 0.068, alpha: 0.86 });

  return g;
}

/** 第六章·断崖猎谷（84×46 大地图荒原兽栏：赭金荒原草甸 + 中轴赤砂突围峡道 + 巨骨围猎祭圈 + 捕兽铁夹石座） */
function drawPveCh6Terrain(): Container {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cy = h * 0.5;

  // 荒原苍黄草坡底色
  g.rect(0, 0, w, h);
  g.fill({ color: 0x362c16 });

  const stripeW = 5.5;
  for (let x = 0, idx = 0; x < w; x += stripeW, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(x, 0, Math.min(stripeW, w - x), h);
      g.fill({ color: 0x41351b, alpha: 0.52 });
    }
  }

  // 中轴赤砂突围大峡道（西峡口 x=6 直通东逃亡山口 x=78）
  g.roundRect(5.5, cy - 5.1, 73.0, 10.2, 2.2);
  g.fill({ color: 0x6e4a26, alpha: 0.92 });
  g.stroke({ color: 0xd9a441, width: 0.11, alpha: 0.58 });

  // 三条兽蹄车辙奔突轨迹线
  for (const ly of [19.6, 23.0, 26.4] as const) {
    g.moveTo(8.0, ly);
    g.lineTo(76.5, ly);
    g.stroke({ color: 0x4a2f15, width: 0.12, alpha: 0.45 });
  }

  // 东谷「巨骨围猎石坛」（x = 50, y = 23, r = 7.6）
  const ax = 50.0;
  g.circle(ax, cy, 7.6);
  g.fill({ color: 0x423529, alpha: 0.94 });
  g.stroke({ color: 0xf59f00, width: 0.15, alpha: 0.78 });
  g.circle(ax, cy, 4.9);
  g.stroke({ color: 0xe8d8b8, width: 0.11, alpha: 0.55 });
  // 八方兽骨图腾齿纹
  for (let k = 0; k < 8; k += 1) {
    const a = (k * Math.PI) / 4;
    g.moveTo(ax + Math.cos(a) * 6.8, cy + Math.sin(a) * 6.8);
    g.lineTo(ax + Math.cos(a) * 7.9, cy + Math.sin(a) * 7.9);
    g.stroke({ color: 0xf1e4c6, width: 0.16, cap: 'round', alpha: 0.72 });
  }

  paintStaticGrassGrain(g, 'pveCh6', 0x2b2210, 0x9c7f32, 2.2);

  // 赤岩猎谷外墙内沿
  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x24180c, width: 0.26, alpha: 0.96 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0xf59f00, width: 0.068, alpha: 0.85 });

  return g;
}

/** 三骑车轮擂（24×20 皇家宿命单挑擂台：赤金暖砂 + 中央白石八角三冠擂台徽记 + 东西对决起跑弧） */
function drawKofDuelTerrain(): Container {
  const g = new Graphics();
  const w = MAP_WIDTH;
  const h = MAP_HEIGHT;
  const cx = w * 0.5;
  const cy = h * 0.5;

  g.rect(0, 0, w, h);
  g.fill({ color: 0xa9824c });

  // 四角草坡切角衬底
  for (const [kx, ky] of [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
  ] as const) {
    g.circle(kx, ky, 4.55);
    g.fill({ color: 0x3b6023, alpha: 0.92 });
  }

  // 外圈双环皇家决斗线
  g.ellipse(cx, cy, 9.6, 7.6);
  g.stroke({ color: 0x805a2d, width: 0.14, alpha: 0.45 });
  g.ellipse(cx, cy, 8.8, 6.9);
  g.stroke({ color: 0xf4dfb2, width: 0.06, alpha: 0.42 });

  // 中央白石鎏金八角单挑圣台
  g.circle(cx, cy + 0.08, 4.42);
  g.fill({ color: 0x452d17, alpha: 0.35 });
  g.circle(cx, cy, 4.32);
  g.fill({ color: 0xd4c7ad, alpha: 0.94 });
  g.stroke({ color: ROYAL_GOLD, width: 0.14, alpha: 0.9 });
  g.circle(cx, cy, 3.35);
  g.fill({ color: 0xebe1cb, alpha: 0.88 });
  g.stroke({ color: 0x8f7754, width: 0.06, alpha: 0.65 });

  // 中轴宿命交锋线与三冠星纹（象征先锋/中坚/主将三阵）
  g.moveTo(cx, cy - 3.15);
  g.lineTo(cx, cy + 3.15);
  g.stroke({ color: ROYAL_GOLD, width: 0.075, alpha: 0.72 });
  for (const sy of [-1.45, 0, 1.45] as const) {
    g.circle(cx, cy + sy, sy === 0 ? 0.46 : 0.34);
    g.fill({ color: ROYAL_GOLD, alpha: 0.85 });
    g.stroke({ color: 0x5c3d14, width: 0.045, alpha: 0.8 });
  }

  // 红蓝 1v1 先锋/接力登场踏圈
  g.circle(4.4, cy, 1.45);
  g.stroke({ color: 0xe25548, width: 0.09, alpha: 0.68 });
  g.circle(w - 4.4, cy, 1.45);
  g.stroke({ color: 0x4f8ee8, width: 0.09, alpha: 0.68 });

  paintStaticGrassGrain(g, 'kofDuel', 0x2b4819, 0x7aa442, 1.15);

  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: WOOD_DARK, width: 0.22, alpha: 0.95 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: ROYAL_GOLD, width: 0.07, alpha: 0.85 });

  return g;
}

/** 第七章·棱镜圣堂（84×46 大地图晶石回廊：琉璃青苔草甸 + 白银折光长廊 + 八角棱镜审判圣坛） */
function drawPveCh7Terrain(): Container {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cy = h * 0.5;

  g.rect(0, 0, w, h);
  g.fill({ color: 0x17313a });
  const stripeW = 5.6;
  for (let x = 0, idx = 0; x < w; x += stripeW, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(x, 0, Math.min(stripeW, w - x), h);
      g.fill({ color: 0x1e3d47, alpha: 0.52 });
    }
  }

  // 白银棱光长廊
  g.roundRect(10.0, cy - 2.7, 66.0, 5.4, 1.6);
  g.fill({ color: 0xcbdbe2, alpha: 0.86 });
  g.stroke({ color: 0x74e8ff, width: 0.12, alpha: 0.78 });

  // 东殿八角棱镜审判台
  const ax = 48.0;
  g.circle(ax, cy, 8.4);
  g.fill({ color: 0xdbe8ee, alpha: 0.92 });
  g.stroke({ color: 0x74e8ff, width: 0.16, alpha: 0.88 });
  g.circle(ax, cy, 5.4);
  g.stroke({ color: 0x3bc9db, width: 0.11, alpha: 0.7 });
  for (let k = 0; k < 8; k += 1) {
    const a = (k * Math.PI) / 4;
    g.moveTo(ax + Math.cos(a) * 2.2, cy + Math.sin(a) * 2.2);
    g.lineTo(ax + Math.cos(a) * 8.1, cy + Math.sin(a) * 8.1);
    g.stroke({ color: 0x66d9e8, width: 0.09, alpha: 0.55 });
  }

  paintStaticGrassGrain(g, 'pveCh7', 0x12262e, 0x4db5c4, 2.2);

  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x0d1d24, width: 0.26, alpha: 0.96 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0x74e8ff, width: 0.068, alpha: 0.86 });
  return g;
}

/** 第八章·裂岳破城（84×46 大地图黑曜熔岩要塞：焦土荒坡 + 裂岩攻城大道 + 黑曜熔火督军台） */
function drawPveCh8Terrain(): Container {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cy = h * 0.5;

  g.rect(0, 0, w, h);
  g.fill({ color: 0x2d1e14 });
  const stripeW = 5.6;
  for (let x = 0, idx = 0; x < w; x += stripeW, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(x, 0, Math.min(stripeW, w - x), h);
      g.fill({ color: 0x38261a, alpha: 0.5 });
    }
  }

  g.roundRect(8.0, cy - 4.8, 70.0, 9.6, 2.0);
  g.fill({ color: 0x614127, alpha: 0.92 });
  g.stroke({ color: 0xff922b, width: 0.12, alpha: 0.65 });

  const ax = 50.0;
  g.circle(ax, cy, 8.8);
  g.fill({ color: 0x352c2a, alpha: 0.95 });
  g.stroke({ color: 0xff7b29, width: 0.16, alpha: 0.86 });
  g.circle(ax, cy, 5.6);
  g.stroke({ color: 0xffb366, width: 0.11, alpha: 0.62 });

  paintStaticGrassGrain(g, 'pveCh8', 0x24170e, 0x8f6432, 2.2);

  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x1c110b, width: 0.26, alpha: 0.96 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0xff922b, width: 0.068, alpha: 0.86 });
  return g;
}

/** 第九章·苍岚风峡（84×46 大地图翡翠风峡：苍翠风草坡 + 顺风流沙风道 + 苍岚风暴祭坛） */
function drawPveCh9Terrain(): Container {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cy = h * 0.5;

  g.rect(0, 0, w, h);
  g.fill({ color: 0x163a2c });
  const stripeW = 5.6;
  for (let x = 0, idx = 0; x < w; x += stripeW, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(x, 0, Math.min(stripeW, w - x), h);
      g.fill({ color: 0x1d4736, alpha: 0.52 });
    }
  }

  g.roundRect(8.0, cy - 3.8, 70.0, 7.6, 2.0);
  g.fill({ color: 0x8ea388, alpha: 0.72 });
  g.stroke({ color: 0x63e6be, width: 0.12, alpha: 0.74 });

  const ax = 48.0;
  g.circle(ax, cy, 8.2);
  g.fill({ color: 0xc2dfd4, alpha: 0.9 });
  g.stroke({ color: 0x38d9a9, width: 0.16, alpha: 0.88 });
  g.circle(ax, cy, 5.0);
  g.stroke({ color: 0x96f2d7, width: 0.11, alpha: 0.72 });

  paintStaticGrassGrain(g, 'pveCh9', 0x112d21, 0x4eb886, 2.2);

  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x0c2118, width: 0.26, alpha: 0.96 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0x63e6be, width: 0.068, alpha: 0.86 });
  return g;
}

/** 第十章·星穹折镜（84×46 大地图紫晶星穹观象台：深靛夜穹草坪 + 紫金星象驰道 + 星轨折镜祭坛） */
function drawPveCh10Terrain(): Container {
  const g = new Graphics();
  const w = LARGE_MAP_WIDTH;
  const h = LARGE_MAP_HEIGHT;
  const cy = h * 0.5;

  g.rect(0, 0, w, h);
  g.fill({ color: 0x1b1533 });
  const stripeW = 5.6;
  for (let x = 0, idx = 0; x < w; x += stripeW, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(x, 0, Math.min(stripeW, w - x), h);
      g.fill({ color: 0x241d45, alpha: 0.56 });
    }
  }

  // 四角星棱折射几何连线（连接四座星穹石柱，提示折角飞梭与弹力斜板角度）
  g.moveTo(26, 15);
  g.lineTo(58, 15);
  g.lineTo(58, 31);
  g.lineTo(26, 31);
  g.closePath();
  g.stroke({ color: 0xc084fc, width: 0.1, alpha: 0.28 });
  g.moveTo(26, 15);
  g.lineTo(58, 31);
  g.moveTo(58, 15);
  g.lineTo(26, 31);
  g.stroke({ color: 0xffd43b, width: 0.07, alpha: 0.22 });

  // 中央紫金星象驰道
  g.roundRect(8.0, cy - 3.8, 70.0, 7.6, 2.0);
  g.fill({ color: 0x43356b, alpha: 0.82 });
  g.stroke({ color: 0xd0a2ff, width: 0.12, alpha: 0.78 });

  // 东侧星穹星盘决战石庭
  const ax = 50.0;
  g.circle(ax, cy, 8.4);
  g.fill({ color: 0x2c224f, alpha: 0.94 });
  g.stroke({ color: 0xc084fc, width: 0.16, alpha: 0.9 });
  g.circle(ax, cy, 5.2);
  g.stroke({ color: 0xffd43b, width: 0.11, alpha: 0.78 });
  for (let k = 0; k < 8; k += 1) {
    const ang = (k * Math.PI) / 4;
    g.moveTo(ax + Math.cos(ang) * 2.2, cy + Math.sin(ang) * 2.2);
    g.lineTo(ax + Math.cos(ang) * 8.1, cy + Math.sin(ang) * 8.1);
  }
  g.stroke({ color: 0xe599f7, width: 0.06, alpha: 0.42 });

  paintStaticGrassGrain(g, 'pveCh10', 0x151029, 0x674ea7, 2.2);

  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: 0x120c24, width: 0.26, alpha: 0.96 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: 0xc084fc, width: 0.072, alpha: 0.88 });
  return g;
}

/** 新骑校场（24×20 单屏皇家授枪训练坪：翠绿草场 + 中轴金砂试枪道 + 白垩授枪准星圈） */
function drawPveTutorialTerrain(): Container {
  const g = new Graphics();
  const w = MAP_WIDTH;
  const h = MAP_HEIGHT;
  const cy = h * 0.5;

  g.rect(0, 0, w, h);
  g.fill({ color: 0x2f5b24 });

  const stripeW = 2.4;
  for (let x = 0, idx = 0; x < w; x += stripeW, idx += 1) {
    if (idx % 2 === 1) {
      g.rect(x, 0, Math.min(stripeW, w - x), h);
      g.fill({ color: 0x38692b, alpha: 0.55 });
    }
  }

  // 中轴金砂试枪驰道
  g.roundRect(2.4, cy - 3.6, w - 4.8, 7.2, 1.8);
  g.fill({ color: 0xb89660, alpha: 0.92 });
  g.stroke({ color: 0xf4e3b8, width: 0.1, alpha: 0.72 });

  // 起步授枪环与校场中轴刻度线
  g.circle(5.6, cy, 1.6);
  g.stroke({ color: 0xfaf0ca, width: 0.08, alpha: 0.65 });
  g.circle(15.2, cy, 2.0);
  g.stroke({ color: ROYAL_GOLD, width: 0.09, alpha: 0.7 });
  g.moveTo(7.4, cy);
  g.lineTo(13.0, cy);
  g.stroke({ color: 0xfaf0ca, width: 0.07, alpha: 0.45 });

  paintStaticGrassGrain(g, 'pveTutorial', 0x214418, 0x6ea840, 1.15);

  g.roundRect(0.16, 0.16, w - 0.32, h - 0.32, Math.max(0.45, ARENA_CORNER_RADIUS - 0.14));
  g.stroke({ color: WOOD_DARK, width: 0.22, alpha: 0.94 });
  g.roundRect(0.24, 0.24, w - 0.48, h - 0.48, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  g.stroke({ color: ROYAL_GOLD, width: 0.06, alpha: 0.75 });

  return g;
}

/** 模式专属外扩底座围栏（宽屏/扩窗留白区自然延伸） */
function drawPerimeterWall(mode: MatchModeId): Graphics {
  const wall = new Graphics();
  const large = isLargeMapMode(mode);
  const w = large ? LARGE_MAP_WIDTH : MAP_WIDTH;
  const h = large ? LARGE_MAP_HEIGHT : MAP_HEIGHT;

  if (
    mode === 'controlPoint' ||
    mode === 'fourTeams' ||
    mode === 'pveCh1' ||
    mode === 'pveCh2' ||
    mode === 'pveCh3' ||
    mode === 'pveCh4' ||
    mode === 'pveCh5' ||
    mode === 'pveCh6' ||
    mode === 'pveCh7' ||
    mode === 'pveCh8' ||
    mode === 'pveCh9' ||
    mode === 'pveCh10'
  ) {
    wall.roundRect(-0.72, -0.72, w + 1.44, h + 1.44, ARENA_CORNER_RADIUS + 0.62);
    wall.fill({
      color:
        mode === 'pveCh10'
          ? 0x150f29
          : mode === 'pveCh2' || mode === 'pveCh7'
            ? 0x141e2b
            : mode === 'pveCh3' || mode === 'pveCh8'
              ? 0x1b1719
              : mode === 'pveCh4' || mode === 'pveCh9'
                ? 0x162720
                : mode === 'pveCh5'
                  ? 0x0e1624
                  : mode === 'pveCh6'
                    ? 0x24180b
                    : 0x2c2a25,
    });
    wall.roundRect(-0.52, -0.52, w + 1.04, h + 1.04, ARENA_CORNER_RADIUS + 0.44);
    wall.fill({
      color:
        mode === 'pveCh10'
          ? 0x2c2052
          : mode === 'pveCh2' || mode === 'pveCh7'
            ? 0x26384d
            : mode === 'pveCh3' || mode === 'pveCh8'
              ? 0x362d2a
              : mode === 'pveCh4' || mode === 'pveCh9'
                ? 0x2d453b
                : mode === 'pveCh5'
                  ? 0x202e45
                  : mode === 'pveCh6'
                    ? 0x4d351b
                    : mode === 'pveCh1'
                      ? 0x4b443c
                      : 0x625e55,
    });
    wall.stroke({ color: 0x36332e, width: 0.08 });
    wall.roundRect(-0.24, -0.24, w + 0.48, h + 0.48, ARENA_CORNER_RADIUS + 0.2);
    wall.stroke({
      color:
        mode === 'pveCh10'
          ? 0xc084fc
          : mode === 'pveCh2' || mode === 'pveCh9'
            ? 0x38d9a9
            : mode === 'pveCh7'
              ? 0x74e8ff
              : mode === 'pveCh3' || mode === 'pveCh8'
                ? 0xff922b
                : mode === 'pveCh4'
                  ? 0x69db7c
                  : mode === 'pveCh5'
                    ? 0x66d9e8
                    : mode === 'pveCh6'
                      ? 0xf59f00
                      : mode === 'fourTeams' || mode === 'pveCh1'
                        ? ROYAL_GOLD
                        : 0x9d978b,
      width: 0.1,
      alpha: 0.85,
    });
    return wall;
  }

  if (mode === 'bombTag') {
    wall.roundRect(-0.72, -0.72, w + 1.44, h + 1.44, ARENA_CORNER_RADIUS + 0.62);
    wall.fill({ color: 0x1d1310 });
    wall.roundRect(-0.52, -0.52, w + 1.04, h + 1.04, ARENA_CORNER_RADIUS + 0.44);
    wall.fill({ color: 0x45271d });
    wall.stroke({ color: 0x24130e, width: 0.08 });
    wall.roundRect(-0.24, -0.24, w + 0.48, h + 0.48, ARENA_CORNER_RADIUS + 0.2);
    wall.stroke({ color: 0xf97316, width: 0.1, alpha: 0.9 });
    return wall;
  }

  if (mode === 'royalPolo') {
    wall.roundRect(-0.72, -0.72, w + 1.44, h + 1.44, ARENA_CORNER_RADIUS + 0.62);
    wall.fill({ color: 0x3e3220 });
    wall.roundRect(-0.52, -0.52, w + 1.04, h + 1.04, ARENA_CORNER_RADIUS + 0.44);
    wall.fill({ color: 0xc9be9f });
    wall.stroke({ color: 0x5a4829, width: 0.08 });
    wall.roundRect(-0.24, -0.24, w + 0.48, h + 0.48, ARENA_CORNER_RADIUS + 0.2);
    wall.stroke({ color: ROYAL_GOLD, width: 0.1, alpha: 0.88 });
    return wall;
  }

  wall.roundRect(-0.72, -0.72, w + 1.44, h + 1.44, ARENA_CORNER_RADIUS + 0.62);
  wall.fill({ color: WOOD_DEEP });
  wall.roundRect(-0.52, -0.52, w + 1.04, h + 1.04, ARENA_CORNER_RADIUS + 0.44);
  wall.fill({ color: mode === 'bounty8' ? 0x6a431d : WOOD_MID });
  wall.stroke({ color: 0x3b2210, width: 0.08 });
  wall.roundRect(-0.24, -0.24, w + 0.48, h + 0.48, ARENA_CORNER_RADIUS + 0.2);
  wall.stroke({ color: mode === 'bounty8' ? ROYAL_GOLD : 0xb68550, width: 0.1, alpha: 0.88 });
  return wall;
}

/**
 * 全玩法通用轻 2.5D 内壁立体厚度与斜向投射阴影（严格裁切于 0..w, 0..h 之内，不改任何碰撞边界）：
 * - 北墙内侧呈现 0.34 格立体石/木立面厚度与立缝纹理；
 * - 北墙与西墙受左上阳光照射向场内投射柔和双层斜影；
 * - 南墙与东墙带微暖受光内倒角高光，瞬间营造下沉式皇家比武沙盘纵深感。
 */
function paintArenaInnerWallDepth(g: Graphics, mode: MatchModeId): void {
  g.clear();
  const large = isLargeMapMode(mode);
  const w = large ? LARGE_MAP_WIDTH : MAP_WIDTH;
  const h = large ? LARGE_MAP_HEIGHT : MAP_HEIGHT;
  const polo = isRoyalPoloMode(mode);

  const isCelestial = mode === 'pveCh2' || mode === 'pveCh5' || mode === 'pveCh7' || mode === 'pveCh10';
  const isForge = mode === 'bombTag' || mode === 'pveCh3' || mode === 'pveCh8';
  const isStone =
    mode === 'controlPoint' ||
    mode === 'fourTeams' ||
    mode === 'royalPinball' ||
    mode === 'pveCh1' ||
    mode === 'pveCh4' ||
    mode === 'pveCh9';

  const faceCol = isCelestial
    ? 0x1d1638
    : isForge
      ? 0x2c1913
      : polo
        ? 0x7b6d52
        : isStone
          ? 0x3b3832
          : 0x4b2f17;
  const seamCol = isCelestial ? 0x0e0a20 : isForge ? 0x160a07 : 0x1f140b;
  const rimHiCol = isCelestial
    ? 0xd0a2ff
    : isForge
      ? 0xffa94d
      : polo
        ? 0xfff4d4
        : 0xf0d69c;
  const shadowCol = isCelestial ? 0x080416 : isForge ? 0x140805 : 0x10190c;

  // 1) 北侧 2.5D 内壁立体立面（y = 0 .. 0.32）+ 砖缝/木柱竖纹
  const lipH = 0.32;
  g.rect(0, 0, w, lipH);
  g.fill({ color: faceCol, alpha: 0.72 });
  const jointStep = large ? 3.2 : 2.2;
  for (let x = jointStep; x < w - 0.6; x += jointStep) {
    g.moveTo(x, 0.04);
    g.lineTo(x, lipH);
  }
  g.stroke({ color: seamCol, width: 0.045, alpha: 0.55 });
  // 北壁底沿深色接触阴影线
  g.moveTo(0, lipH);
  g.lineTo(w, lipH);
  g.stroke({ color: shadowCol, width: 0.075, alpha: 0.58 });

  // 2) 北墙向场内投射的双层柔和斜影（由上往下自然过渡，绝不遮挡边墙碰撞读数）
  g.rect(0, lipH, w, 0.34);
  g.fill({ color: shadowCol, alpha: 0.22 });
  g.rect(0, lipH + 0.34, w, 0.42);
  g.fill({ color: shadowCol, alpha: 0.1 });

  // 3) 西墙向场内投射的双层柔和斜影（马球模式自动避让左球门开口）
  if (polo) {
    const topH = Math.max(0, POLO_GOAL_Y_MIN - lipH);
    const botY = POLO_GOAL_Y_MAX;
    const botH = Math.max(0, h - botY);
    if (topH > 0) {
      g.rect(0, lipH, 0.32, topH);
      g.fill({ color: shadowCol, alpha: 0.22 });
      g.rect(0.32, lipH, 0.36, topH);
      g.fill({ color: shadowCol, alpha: 0.09 });
    }
    if (botH > 0) {
      g.rect(0, botY, 0.32, botH);
      g.fill({ color: shadowCol, alpha: 0.22 });
      g.rect(0.32, botY, 0.36, botH);
      g.fill({ color: shadowCol, alpha: 0.09 });
    }
  } else {
    g.rect(0, lipH, 0.32, h - lipH);
    g.fill({ color: shadowCol, alpha: 0.22 });
    g.rect(0.32, lipH, 0.36, h - lipH);
    g.fill({ color: shadowCol, alpha: 0.09 });
  }

  // 4) 南墙与东墙受左上阳光照射的微暖内倒角高光（马球模式自动避让右球门开口）
  g.moveTo(0.6, h - 0.12);
  g.lineTo(w - 0.6, h - 0.12);
  g.stroke({ color: rimHiCol, width: 0.11, alpha: 0.28 });
  if (polo) {
    g.moveTo(w - 0.12, 0.6);
    g.lineTo(w - 0.12, POLO_GOAL_Y_MIN);
    g.moveTo(w - 0.12, POLO_GOAL_Y_MAX);
    g.lineTo(w - 0.12, h - 0.6);
  } else {
    g.moveTo(w - 0.12, 0.6);
    g.lineTo(w - 0.12, h - 0.6);
  }
  g.stroke({ color: rimHiCol, width: 0.11, alpha: 0.24 });
}

function woodPost(g: Graphics, x: number, y: number, hw: number, hh: number): void {
  g.roundRect(x - hw, y - hh, hw * 2, hh * 2, 0.05);
  g.fill({ color: WOOD });
  g.stroke({ color: WOOD_DARK, width: 0.035 });
}

function paintBanner(g: Graphics, cx: number, top: number, team: number, openToward: 1 | -1): void {
  const bw = 0.62;
  const bh = 2.15;
  g.roundRect(cx - bw / 2, top, bw, bh, 0.08);
  g.fill({ color: team, alpha: 0.94 });
  g.stroke({ color: WOOD_DARK, width: 0.035, alpha: 0.8 });

  const midX = cx;
  const midY = top + bh * 0.48;
  g.moveTo(midX, midY - 0.38);
  g.lineTo(midX + 0.2 * openToward, midY + 0.06);
  g.lineTo(midX, midY + 0.22);
  g.lineTo(midX - 0.2 * openToward, midY + 0.06);
  g.closePath();
  g.fill({ color: CREST, alpha: 0.95 });

  const poleX = cx + (openToward > 0 ? -0.42 : 0.42);
  const poleTop = top - 0.15;
  g.moveTo(poleX, poleTop + 1.35);
  g.lineTo(poleX, poleTop);
  g.stroke({ color: WOOD_DARK, width: 0.045, cap: 'round' });
  g.moveTo(poleX, poleTop);
  g.lineTo(poleX + 0.38 * openToward, poleTop + 0.12);
  g.lineTo(poleX, poleTop + 0.26);
  g.closePath();
  g.fill({ color: team, alpha: 0.95 });
}

function paintStalls(g: Graphics, stalls: readonly StallFence[]): void {
  g.clear();
  for (const fence of stalls) {
    const team =
      fence.team === 'red'
        ? 0xc43c3c
        : fence.team === 'blue'
          ? 0x3a6fbf
          : teamMetaOf(fence.team).main;
    const w = fence.maxX - fence.minX;
    const h = fence.maxY - fence.minY;
    const midY = (fence.minY + fence.maxY) / 2;
    const backX = fence.openToward > 0 ? fence.minX : fence.maxX;
    const openX = fence.openToward > 0 ? fence.maxX : fence.minX;

    g.rect(fence.minX, fence.minY, w, h);
    g.fill({ color: WOOD_WASH, alpha: 0.18 });

    const postW = 0.17;
    woodPost(g, fence.minX, fence.minY, postW, postW);
    woodPost(g, fence.maxX, fence.minY, postW, postW);
    woodPost(g, fence.minX, fence.maxY, postW, postW);
    woodPost(g, fence.maxX, fence.maxY, postW, postW);

    const slat = 1.15;
    for (let y = fence.minY + 0.55; y < fence.maxY - 0.35; y += slat) {
      woodPost(g, backX, y, 0.13, 0.42);
    }

    g.moveTo(backX, fence.minY);
    g.lineTo(backX, fence.maxY);
    g.stroke({ color: WOOD, width: 0.18, alpha: 0.95 });
    g.moveTo(fence.minX, fence.minY);
    g.lineTo(fence.maxX, fence.minY);
    g.stroke({ color: WOOD, width: 0.14, alpha: 0.92 });
    g.moveTo(fence.minX, fence.maxY);
    g.lineTo(fence.maxX, fence.maxY);
    g.stroke({ color: WOOD, width: 0.14, alpha: 0.92 });

    paintBanner(g, backX + fence.openToward * 0.48, midY - 1.15, team, fence.openToward);

    g.moveTo(openX, fence.minY);
    g.lineTo(openX, fence.maxY);
    g.stroke({ color: 0xf0c94a, width: 0.095, alpha: 0.9 });
  }
}

export type ArenaView = {
  root: Container;
  syncHold: (hold: MidpointHold, afterglow?: boolean, altar?: AltarSnapshot | null) => void;
  syncStalls: (stalls: readonly StallFence[]) => void;
  syncMode: (mode: MatchModeId) => void;
  syncInteract: (balls: readonly BallBody[], dt: number, poloBall?: PoloBallSnapshot | null) => void;
  clearInteract: () => void;
  getInteractStats: () => GroundInteractStats;
};

/** 外围深橡木观礼台案板木缝与铜边：配合渲染器深橡木底色（0x1d130c），零全屏填充过绘，在 MacBook 16:10 / 超宽屏下自然承托整座比武沙盘。 */
function drawOuterTableApron(w = MAP_WIDTH, h = MAP_HEIGHT): Graphics {
  const apron = new Graphics();
  const minX = -18;
  const totalW = w + 36;

  // 仅在比武沙盘上下外侧绘制轻量横向橡木拼缝暗线与微高光，不整屏重复填充
  for (const y of [-9.0, -7.2, -5.4, -3.6, -1.8, h + 1.8, h + 3.6, h + 5.4, h + 7.2, h + 9.0]) {
    apron.moveTo(minX, y);
    apron.lineTo(minX + totalW, y);
    apron.stroke({ color: 0x110904, width: 0.065, alpha: 0.72 });
    apron.moveTo(minX, y + 0.08);
    apron.lineTo(minX + totalW, y + 0.08);
    apron.stroke({ color: 0x2e1c10, width: 0.045, alpha: 0.55 });
  }

  // 比武沙盘外缘立体投射暗影圈与镶铜木框线
  apron.roundRect(-1.05, -0.96, w + 2.1, h + 2.08, ARENA_CORNER_RADIUS + 0.88);
  apron.stroke({ color: 0x0a0502, width: 0.42, alpha: 0.5 });
  apron.roundRect(-0.92, -0.92, w + 1.84, h + 1.84, ARENA_CORNER_RADIUS + 0.78);
  apron.stroke({ color: 0x6f4b25, width: 0.075, alpha: 0.58 });

  return apron;
}

/** 俯视差异化五玩法比武场地：八杀红砂 / 占点石庭 / 马球皇家草坪 / 四军争霸王座古战场 / 八骑赏金金秋旷野，内置动态伏草与蹄痕互动。 */
export function createArenaView(): ArenaView {
  const root = new Container();

  const apronClassic = drawOuterTableApron(MAP_WIDTH, MAP_HEIGHT);
  const apronLarge = drawOuterTableApron(LARGE_MAP_WIDTH, LARGE_MAP_HEIGHT);
  root.addChild(apronClassic, apronLarge);

function drawRoyalPinballTerrain(): Container {
  const c = new Container();
  const g = new Graphics();
  // 温暖羊皮纸皇家大理石拼花弹珠台底面
  g.rect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  g.fill({ color: 0xcab68c });

  const tile = 3.2;
  for (let gx = 0; gx < MAP_WIDTH; gx += tile) {
    for (let gy = 0; gy < MAP_HEIGHT; gy += tile) {
      const alt = (Math.floor(gx / tile) + Math.floor(gy / tile)) % 2 === 0;
      g.rect(gx, gy, tile, tile);
      g.fill({ color: alt ? 0xd4c39d : 0xc3ae82, alpha: 0.72 });
    }
  }
  // 圣殿中庭鎏金菱纹与同心徽环
  const cx = MAP_WIDTH * 0.5;
  const cy = MAP_HEIGHT * 0.5;
  g.circle(cx, cy, 7.6);
  g.stroke({ color: 0xb08434, width: 0.14, alpha: 0.42 });
  g.circle(cx, cy, 4.4);
  g.stroke({ color: 0xc89b3c, width: 0.12, alpha: 0.5 });
  g.moveTo(2.4, cy);
  g.lineTo(MAP_WIDTH - 2.4, cy);
  g.stroke({ color: 0x9b7430, width: 0.08, alpha: 0.28 });
  g.moveTo(cx, 1.8);
  g.lineTo(cx, MAP_HEIGHT - 1.8);
  g.stroke({ color: 0x9b7430, width: 0.08, alpha: 0.28 });
  c.addChild(g);
  return c;
}

function drawRingTiltTerrain(): Container {
  const c = new Container();
  const g = new Graphics();
  // 晴朗皇家庆典比武鲜草坪（明快条纹 + 庆典白金礼仪中圈）
  const stripeW = MAP_WIDTH / 12;
  for (let i = 0; i < 12; i += 1) {
    g.rect(i * stripeW, 0, stripeW + 0.04, MAP_HEIGHT);
    g.fill({ color: i % 2 === 0 ? 0x528836 : 0x477a2e });
  }
  const cx = MAP_WIDTH * 0.5;
  const cy = MAP_HEIGHT * 0.5;
  g.roundRect(1.8, 1.4, MAP_WIDTH - 3.6, MAP_HEIGHT - 2.8, 1.4);
  g.stroke({ color: 0xf4ecd4, width: 0.12, alpha: 0.46 });
  g.circle(cx, cy, 5.4);
  g.stroke({ color: 0xf6df96, width: 0.14, alpha: 0.48 });
  g.circle(cx, cy, 2.2);
  g.stroke({ color: 0xf4ecd4, width: 0.1, alpha: 0.42 });
  // 场地边缘小花点缀
  for (let i = 0; i < 28; i += 1) {
    const fx = 2.2 + hash01(i * 19.3 + 7) * (MAP_WIDTH - 4.4);
    const fy = 1.6 + hash01(i * 31.7 + 13) * (MAP_HEIGHT - 3.2);
    g.circle(fx, fy, 0.11);
    g.fill({ color: i % 3 === 0 ? 0xfff7c2 : 0xfffdf5, alpha: 0.42 });
  }
  c.addChild(g);
  return c;
}

  const outerWalls: Record<MatchModeId, Graphics> = {
    arenaBrawl: drawPerimeterWall('arenaBrawl'),
    kofDuel: drawPerimeterWall('kofDuel'),
    eightKill: drawPerimeterWall('eightKill'),
    controlPoint: drawPerimeterWall('controlPoint'),
    royalPolo: drawPerimeterWall('royalPolo'),
    fourTeams: drawPerimeterWall('fourTeams'),
    bounty8: drawPerimeterWall('bounty8'),
    ironRoyale: drawPerimeterWall('ironRoyale'),
    ironRally: drawPerimeterWall('ironRally'),
    bombTag: drawPerimeterWall('bombTag'),
    royalPinball: drawPerimeterWall('royalPinball'),
    ringTilt: drawPerimeterWall('ringTilt'),
    pveCh1: drawPerimeterWall('pveCh1'),
    pveCh2: drawPerimeterWall('pveCh2'),
    pveCh3: drawPerimeterWall('pveCh3'),
    pveCh4: drawPerimeterWall('pveCh4'),
    pveCh5: drawPerimeterWall('pveCh5'),
    pveCh6: drawPerimeterWall('pveCh6'),
    pveCh7: drawPerimeterWall('pveCh7'),
    pveCh8: drawPerimeterWall('pveCh8'),
    pveCh9: drawPerimeterWall('pveCh9'),
    pveCh10: drawPerimeterWall('pveCh10'),
    pveTutorial: drawPerimeterWall('pveTutorial'),
  };
  root.addChild(
    outerWalls.arenaBrawl,
    outerWalls.kofDuel,
    outerWalls.eightKill,
    outerWalls.controlPoint,
    outerWalls.royalPolo,
    outerWalls.fourTeams,
    outerWalls.bounty8,
    outerWalls.ironRoyale,
    outerWalls.ironRally,
    outerWalls.bombTag,
    outerWalls.royalPinball,
    outerWalls.ringTilt,
    outerWalls.pveCh1,
    outerWalls.pveCh2,
    outerWalls.pveCh3,
    outerWalls.pveCh4,
    outerWalls.pveCh5,
    outerWalls.pveCh6,
    outerWalls.pveCh7,
    outerWalls.pveCh8,
    outerWalls.pveCh9,
    outerWalls.pveCh10,
    outerWalls.pveTutorial,
  );

  const clip = new Graphics();
  clip.roundRect(0, 0, MAP_WIDTH, MAP_HEIGHT, ARENA_CORNER_RADIUS);
  clip.fill({ color: 0xffffff });

  const terrains: Record<MatchModeId, Container> = {
    arenaBrawl: drawArenaBrawlTerrain(),
    kofDuel: drawKofDuelTerrain(),
    eightKill: drawEightKillTerrain(),
    controlPoint: drawControlPointTerrain(),
    royalPolo: drawRoyalPoloTerrain(),
    fourTeams: drawFourTeamsTerrain(),
    bounty8: drawBounty8Terrain(),
    ironRoyale: drawBounty8Terrain(),
    ironRally: drawBounty8Terrain(),
    bombTag: drawBombTagTerrain(),
    royalPinball: drawRoyalPinballTerrain(),
    ringTilt: drawRingTiltTerrain(),
    pveCh1: drawPveCh1Terrain(),
    pveCh2: drawPveCh2Terrain(),
    pveCh3: drawPveCh3Terrain(),
    pveCh4: drawPveCh4Terrain(),
    pveCh5: drawPveCh5Terrain(),
    pveCh6: drawPveCh6Terrain(),
    pveCh7: drawPveCh7Terrain(),
    pveCh8: drawPveCh8Terrain(),
    pveCh9: drawPveCh9Terrain(),
    pveCh10: drawPveCh10Terrain(),
    pveTutorial: drawPveTutorialTerrain(),
  };

  const groundInteract = createGroundInteractView('eightKill');
  const control = new Graphics();
  paintControl(control, 'none', false);
  const focalPads = drawFocalRunePads();
  const largeFocalPads = drawFocalRunePads(potionLargeFocalSpots());
  const leftPillar = drawPillar(LEFT_PILLAR.x, LEFT_PILLAR.y);
  const rightPillar = drawPillar(RIGHT_PILLAR.x, RIGHT_PILLAR.y);
  const leftJoustPost = drawRoundJoustPost(LEFT_JOUST_POST.x, LEFT_JOUST_POST.y);
  const rightJoustPost = drawRoundJoustPost(RIGHT_JOUST_POST.x, RIGHT_JOUST_POST.y);
  const largePosts = new Container();
  for (const p of LARGE_MAP_POSTS) {
    largePosts.addChild(drawRoundJoustPost(p.x, p.y, LARGE_MAP_POST_RADIUS));
  }

  const inner = new Container();
  inner.addChild(clip);
  inner.mask = clip;
  inner.addChild(
    terrains.arenaBrawl,
    terrains.kofDuel,
    terrains.eightKill,
    terrains.controlPoint,
    terrains.royalPolo,
    terrains.fourTeams,
    terrains.bounty8,
    terrains.ironRoyale,
    terrains.ironRally,
    terrains.bombTag,
    terrains.royalPinball,
    terrains.ringTilt,
    terrains.pveCh1,
    terrains.pveCh2,
    terrains.pveCh3,
    terrains.pveCh4,
    terrains.pveCh5,
    terrains.pveCh6,
    terrains.pveCh7,
    terrains.pveCh8,
    terrains.pveCh9,
    terrains.pveCh10,
    terrains.pveTutorial,
  );
  const innerWallDepthGfx = new Graphics();
  inner.addChild(groundInteract.root);
  inner.addChild(innerWallDepthGfx);
  inner.addChild(focalPads, largeFocalPads);
  inner.addChild(control);
  inner.addChild(leftPillar, rightPillar, leftJoustPost, rightJoustPost, largePosts);
  const stallGfx = new Graphics();
  inner.addChild(stallGfx);
  root.addChild(inner);

  let lastHold: MidpointHold = 'none';
  let lastAfterglow = false;
  let lastAltar: AltarSnapshot | null | undefined = null;
  let controlOn = false;
  let activeMode: MatchModeId = 'eightKill';

  const paintHold = (
    hold: MidpointHold,
    afterglow = false,
    altar: AltarSnapshot | null | undefined = lastAltar,
  ): void => {
    lastHold = hold;
    lastAfterglow = afterglow;
    lastAltar = altar;
    if (!controlOn) {
      control.clear();
      return;
    }
    paintControl(control, hold, afterglow, altar);
  };

  const applyMode = (mode: MatchModeId): void => {
    activeMode = mode;
    controlOn = isControlPointMode(mode);
    const brawlOn = isArenaBrawlMode(mode);
    const kofOn = isKofDuelMode(mode);
    const eightOn = isEightKill(mode);
    const poloOn = isRoyalPoloMode(mode);
    const fourOn = isFourTeamsMode(mode);
    const bountyOn = isBounty8Mode(mode);
    const royaleOn = isIronRoyaleMode(mode);
    const rallyOn = isIronRallyMode(mode);
    const bombTagOn = isBombTagMode(mode);
    const pinballOn = isRoyalPinballMode(mode);
    const ringTiltOn = isRingTiltMode(mode);
    const ch1On = mode === 'pveCh1';
    const ch2On = mode === 'pveCh2';
    const ch3On = mode === 'pveCh3';
    const ch4On = mode === 'pveCh4';
    const ch5On = mode === 'pveCh5';
    const ch6On = mode === 'pveCh6';
    const ch7On = mode === 'pveCh7';
    const ch8On = mode === 'pveCh8';
    const ch9On = mode === 'pveCh9';
    const ch10On = mode === 'pveCh10';
    const tutOn = mode === 'pveTutorial';
    const large = isLargeMapMode(mode);

    apronClassic.visible = !large;
    apronLarge.visible = large;

    clip.clear();
    clip.roundRect(
      0,
      0,
      large ? LARGE_MAP_WIDTH : MAP_WIDTH,
      large ? LARGE_MAP_HEIGHT : MAP_HEIGHT,
      ARENA_CORNER_RADIUS,
    );
    clip.fill({ color: 0xffffff });

    outerWalls.arenaBrawl.visible = brawlOn;
    outerWalls.kofDuel.visible = kofOn;
    outerWalls.eightKill.visible = eightOn;
    outerWalls.controlPoint.visible = controlOn;
    outerWalls.royalPolo.visible = poloOn;
    outerWalls.fourTeams.visible = fourOn;
    outerWalls.bounty8.visible = bountyOn;
    outerWalls.ironRoyale.visible = royaleOn;
    outerWalls.ironRally.visible = rallyOn;
    outerWalls.bombTag.visible = bombTagOn;
    outerWalls.royalPinball.visible = pinballOn;
    outerWalls.ringTilt.visible = ringTiltOn;
    outerWalls.pveCh1.visible = ch1On;
    outerWalls.pveCh2.visible = ch2On;
    outerWalls.pveCh3.visible = ch3On;
    outerWalls.pveCh4.visible = ch4On;
    outerWalls.pveCh5.visible = ch5On;
    outerWalls.pveCh6.visible = ch6On;
    outerWalls.pveCh7.visible = ch7On;
    outerWalls.pveCh8.visible = ch8On;
    outerWalls.pveCh9.visible = ch9On;
    outerWalls.pveCh10.visible = ch10On;
    outerWalls.pveTutorial.visible = tutOn;

    terrains.arenaBrawl.visible = brawlOn;
    terrains.kofDuel.visible = kofOn;
    terrains.eightKill.visible = eightOn;
    terrains.controlPoint.visible = controlOn;
    terrains.royalPolo.visible = poloOn;
    terrains.fourTeams.visible = fourOn;
    terrains.bounty8.visible = bountyOn;
    terrains.ironRoyale.visible = royaleOn;
    terrains.ironRally.visible = rallyOn;
    terrains.bombTag.visible = bombTagOn;
    terrains.royalPinball.visible = pinballOn;
    terrains.ringTilt.visible = ringTiltOn;
    terrains.pveCh1.visible = ch1On;
    terrains.pveCh2.visible = ch2On;
    terrains.pveCh3.visible = ch3On;
    terrains.pveCh4.visible = ch4On;
    terrains.pveCh5.visible = ch5On;
    terrains.pveCh6.visible = ch6On;
    terrains.pveCh7.visible = ch7On;
    terrains.pveCh8.visible = ch8On;
    terrains.pveCh9.visible = ch9On;
    terrains.pveCh10.visible = ch10On;
    terrains.pveTutorial.visible = tutOn;

    leftPillar.visible = controlOn || bombTagOn;
    rightPillar.visible = controlOn || bombTagOn;
    focalPads.visible = eightOn;
    largeFocalPads.visible = large && !rallyOn;
    leftJoustPost.visible = eightOn || kofOn || ringTiltOn;
    rightJoustPost.visible = eightOn || kofOn || ringTiltOn;
    largePosts.visible = large && !rallyOn;

    paintArenaInnerWallDepth(innerWallDepthGfx, mode);
    groundInteract.syncMode(mode);
    paintHold(lastHold, lastAfterglow, lastAltar);
  };

  applyMode(activeMode);

  return {
    root,
    syncHold: paintHold,
    syncStalls: (stalls) => paintStalls(stallGfx, stalls),
    syncMode: (mode) => {
      if (mode === activeMode) {
        return;
      }
      applyMode(mode);
    },
    syncInteract: (balls, dt, poloBall) => groundInteract.sync(balls, dt, poloBall),
    clearInteract: () => groundInteract.clear(),
    getInteractStats: () => groundInteract.stats(),
  };
}
