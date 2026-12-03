import { Container, Graphics } from 'pixi.js';
import {
  ARENA_CORNER_RADIUS,
  BLUE_SPAWNS,
  CONTROL_POINT,
  LEFT_PILLAR,
  MAP_HEIGHT,
  MAP_WIDTH,
  PILLAR_HEIGHT,
  PILLAR_WIDTH,
  RED_SPAWNS,
  RIGHT_PILLAR,
} from '../core/constants';
import { isControlPointMode, type MatchModeId } from '../core/matchMode';
import type { MidpointHold } from '../core/matchSession';
import type { StallFence } from '../core/stallFences';

const WOOD = 0xc4a574;
const WOOD_MID = 0x8b5a2b;
const WOOD_DARK = 0x5c3a1a;
const WOOD_DEEP = 0x2e1b0d;
const WOOD_WASH = 0xd8c08a;
const CREST = 0xf4f0e4;
const TURF_A = 0x486c37;
const TURF_B = 0x416331;
const SAND_TRACK = 0xb89b66;
const STONE_BASE = 0xcfc3ab;
const STONE_LIGHT = 0xe9dfc9;
const STONE_SHADOW = 0x7c725f;

/** 俯视立体包铁木桩：严格贴合 2×1 物理椭圆，增加斜投影、铁箍底座、木纹端面与中心铁铆钉。 */
function drawPillar(cx: number, cy: number): Graphics {
  const pillar = new Graphics();
  const rx = PILLAR_WIDTH / 2;
  const ry = PILLAR_HEIGHT / 2;

  // 斜向贴地软投影
  pillar.ellipse(cx + 0.12, cy + 0.13, rx * 1.05, ry * 1.12);
  pillar.fill({ color: 0x182610, alpha: 0.44 });

  // 底部包铁外箍
  pillar.ellipse(cx, cy, rx, ry);
  pillar.fill({ color: 0x4e4842 });
  pillar.stroke({ color: 0x26201a, width: 0.055 });

  // 铁箍受光内圈
  pillar.ellipse(cx - 0.02, cy - 0.02, rx * 0.92, ry * 0.9);
  pillar.stroke({ color: 0x8a837a, width: 0.03, alpha: 0.65 });

  // 橡木桩主体
  pillar.ellipse(cx, cy - 0.03, rx * 0.84, ry * 0.82);
  pillar.fill({ color: WOOD_MID });
  pillar.stroke({ color: WOOD_DARK, width: 0.045 });

  // 顶部受光浅木端面与年轮圈
  pillar.ellipse(cx - 0.03, cy - 0.05, rx * 0.66, ry * 0.64);
  pillar.fill({ color: 0xb27e49 });
  pillar.ellipse(cx - 0.03, cy - 0.05, rx * 0.46, ry * 0.44);
  pillar.stroke({ color: 0x8d5d2e, width: 0.028, alpha: 0.55 });

  // 顶部中央铸铁帽钉与高光点
  pillar.ellipse(cx - 0.03, cy - 0.05, rx * 0.21, ry * 0.24);
  pillar.fill({ color: 0x75706a });
  pillar.stroke({ color: 0x302b26, width: 0.035 });
  pillar.ellipse(cx - 0.08, cy - 0.09, rx * 0.07, ry * 0.08);
  pillar.fill({ color: 0xdad5cc, alpha: 0.85 });

  return pillar;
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
  const s = 1.32;
  // 浮雕底层暗影偏置
  const offY = 0.05;
  g.moveTo(cx, cy - 0.72 * s + offY);
  g.quadraticCurveTo(cx + 0.54 * s, cy - 0.4 * s + offY, cx + 0.44 * s, cy + 0.16 * s + offY);
  g.lineTo(cx, cy + 0.66 * s + offY);
  g.lineTo(cx - 0.44 * s, cy + 0.16 * s + offY);
  g.quadraticCurveTo(cx - 0.54 * s, cy - 0.4 * s + offY, cx, cy - 0.72 * s + offY);
  g.closePath();
  g.fill({ color: STONE_SHADOW, alpha: 0.42 });

  // 纹章外盾框
  g.moveTo(cx, cy - 0.72 * s);
  g.quadraticCurveTo(cx + 0.54 * s, cy - 0.4 * s, cx + 0.44 * s, cy + 0.16 * s);
  g.lineTo(cx, cy + 0.66 * s);
  g.lineTo(cx - 0.44 * s, cy + 0.16 * s);
  g.quadraticCurveTo(cx - 0.54 * s, cy - 0.4 * s, cx, cy - 0.72 * s);
  g.closePath();
  g.fill({ color: held ? accent : STONE_LIGHT, alpha: held ? 0.28 : 0.72 });
  g.stroke({ color: held ? accent : STONE_SHADOW, width: 0.065, alpha: 0.9 });

  // 骑士桶盔主体浮雕
  g.ellipse(cx, cy - 0.12 * s, 0.28 * s, 0.32 * s);
  g.fill({ color: STONE_LIGHT, alpha: 0.95 });
  g.stroke({ color: STONE_SHADOW, width: 0.04, alpha: 0.75 });

  // 护颊板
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

  // 十字观察缝
  g.rect(cx - 0.04 * s, cy - 0.2 * s, 0.08 * s, 0.54 * s);
  g.fill({ color: 0x3b352c, alpha: 0.78 });
  g.rect(cx - 0.2 * s, cy - 0.06 * s, 0.4 * s, 0.07 * s);
  g.fill({ color: 0x3b352c, alpha: 0.78 });
}

/** 中央石砌纹章占点圆坛：保留 2.5 格判定半径，呈现浅浮雕石板环与归属光晕。 */
function paintControl(g: Graphics, hold: MidpointHold): void {
  const color = holdColor(hold);
  const held = hold !== 'none';
  const cx = CONTROL_POINT.x;
  const cy = CONTROL_POINT.y;
  const r = CONTROL_POINT.radius;
  g.clear();

  // 坛底草坪压暗圈
  g.circle(cx, cy + 0.06, r + 0.1);
  g.fill({ color: 0x223618, alpha: 0.34 });

  // 石砌外环底盘
  g.circle(cx, cy, r);
  g.fill({ color: STONE_BASE, alpha: 0.82 });
  g.stroke({ color: STONE_SHADOW, width: 0.07, alpha: 0.85 });

  // 石砖接缝刻线（8 等分）
  for (let i = 0; i < 8; i += 1) {
    const ang = (i * Math.PI) / 4 + Math.PI / 8;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    g.moveTo(cx + c * (r * 0.74), cy + s * (r * 0.74));
    g.lineTo(cx + c * (r - 0.04), cy + s * (r - 0.04));
    g.stroke({ color: STONE_SHADOW, width: 0.04, alpha: 0.52 });
  }

  // 外环高光内缘
  g.circle(cx, cy, r - 0.08);
  g.stroke({ color: STONE_LIGHT, width: 0.045, alpha: 0.7 });

  // 内层凹陷石盘 + 阵营归属染色
  g.circle(cx, cy, r * 0.74);
  g.fill({ color: held ? color : 0xbdb097, alpha: held ? 0.3 : 0.88 });
  g.stroke({ color: STONE_SHADOW, width: 0.055, alpha: 0.72 });

  // 判定外圈归属高亮环（与红/蓝/中立状态实时同步）
  g.circle(cx, cy, r);
  g.stroke({ color, width: held ? 0.12 : 0.08, alpha: held ? 0.96 : 0.75 });

  drawHelmetCrest(g, cx, cy, color, held);
}

/** 修剪草坪条纹 + 出生道柔和草皮磨损带 + 中场白垩分界线 + 内侧立面木石围栏与投影 */
function drawTurfDetails(): Graphics {
  const turf = new Graphics();
  const stripes = 16;
  const stripeW = MAP_WIDTH / stripes;
  for (let i = 0; i < stripes; i += 1) {
    if (i % 2 === 1) {
      turf.rect(i * stripeW, 0, stripeW, MAP_HEIGHT);
      turf.fill({ color: TURF_B, alpha: 0.55 });
    }
  }

  // 四条出生冲锋道连续柔和浅沙磨损弧带（替代离散圆点）
  const paintTrack = (sx: number, sy: number, dirX: 1 | -1, curveY: number): void => {
    const x0 = sx + dirX * 0.6;
    const y0 = sy;
    const cx = sx + dirX * 3.8;
    const cy = sy + curveY * 0.35;
    const x1 = sx + dirX * 6.8;
    const y1 = sy + curveY * 1.25;
    turf.moveTo(x0, y0);
    turf.quadraticCurveTo(cx, cy, x1, y1);
    turf.stroke({ color: SAND_TRACK, width: 1.15, cap: 'round', alpha: 0.11 });
    turf.moveTo(x0, y0);
    turf.quadraticCurveTo(cx, cy, sx + dirX * 5.2, sy + curveY * 0.85);
    turf.stroke({ color: 0xd4bc88, width: 0.52, cap: 'round', alpha: 0.09 });
  };
  paintTrack(RED_SPAWNS[0].x, RED_SPAWNS[0].y, 1, 1);
  paintTrack(RED_SPAWNS[1].x, RED_SPAWNS[1].y, 1, -1);
  paintTrack(BLUE_SPAWNS[0].x, BLUE_SPAWNS[0].y, -1, 1);
  paintTrack(BLUE_SPAWNS[1].x, BLUE_SPAWNS[1].y, -1, -1);

  // 比武场中线（白垩草皮线 + 上下端小菱标）
  turf.moveTo(MAP_WIDTH / 2, 0.38);
  turf.lineTo(MAP_WIDTH / 2, MAP_HEIGHT - 0.38);
  turf.stroke({ color: 0xeaf2dc, width: 0.06, alpha: 0.34 });

  // 四周木石围栏投在草地边缘的内阴影圈 + 可见内缘橡木护栏（保证 956×440 满铺屏也能看见立体木框）
  turf.roundRect(0.22, 0.22, MAP_WIDTH - 0.44, MAP_HEIGHT - 0.44, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  turf.stroke({ color: 0x1b2b12, width: 0.28, alpha: 0.42 });

  turf.roundRect(0.1, 0.1, MAP_WIDTH - 0.2, MAP_HEIGHT - 0.2, Math.max(0.5, ARENA_CORNER_RADIUS - 0.1));
  turf.stroke({ color: WOOD_MID, width: 0.22, alpha: 0.96 });

  turf.roundRect(0.18, 0.18, MAP_WIDTH - 0.36, MAP_HEIGHT - 0.36, Math.max(0.45, ARENA_CORNER_RADIUS - 0.16));
  turf.stroke({ color: 0xb88752, width: 0.045, alpha: 0.82 });

  turf.roundRect(0.22, 0.22, MAP_WIDTH - 0.44, MAP_HEIGHT - 0.44, Math.max(0.4, ARENA_CORNER_RADIUS - 0.2));
  turf.stroke({ color: WOOD_DEEP, width: 0.04, alpha: 0.88 });

  // 围栏石质加固铆墩（跨贴在可见边沿上）
  const drawInwardBracket = (bx: number, by: number, bw: number, bh: number): void => {
    turf.roundRect(bx - bw / 2, by - bh / 2, bw, bh, 0.06);
    turf.fill({ color: 0x7d7466 });
    turf.stroke({ color: 0x362f27, width: 0.035 });
    turf.roundRect(bx - bw * 0.32, by - bh * 0.32, bw * 0.64, bh * 0.4, 0.03);
    turf.fill({ color: 0xa89e8e, alpha: 0.65 });
  };
  for (const frac of [0.18, 0.36, 0.64, 0.82]) {
    const x = MAP_WIDTH * frac;
    drawInwardBracket(x, 0.12, 0.78, 0.28);
    drawInwardBracket(x, MAP_HEIGHT - 0.12, 0.78, 0.28);
  }

  return turf;
}

/** 比武场外扩厚木石底座（宽屏/扩窗留白区自然延伸木框） */
function drawPerimeterWall(): Graphics {
  const wall = new Graphics();

  wall.roundRect(-0.72, -0.72, MAP_WIDTH + 1.44, MAP_HEIGHT + 1.44, ARENA_CORNER_RADIUS + 0.62);
  wall.fill({ color: WOOD_DEEP });

  wall.roundRect(-0.52, -0.52, MAP_WIDTH + 1.04, MAP_HEIGHT + 1.04, ARENA_CORNER_RADIUS + 0.44);
  wall.fill({ color: WOOD_MID });
  wall.stroke({ color: 0x3b2210, width: 0.08 });

  wall.roundRect(-0.24, -0.24, MAP_WIDTH + 0.48, MAP_HEIGHT + 0.48, ARENA_CORNER_RADIUS + 0.2);
  wall.stroke({ color: 0xb68550, width: 0.1, alpha: 0.88 });

  return wall;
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
    const team = fence.team === 'red' ? 0xc43c3c : 0x3a6fbf;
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
  syncHold: (hold: MidpointHold) => void;
  syncStalls: (stalls: readonly StallFence[]) => void;
  syncMode: (mode: MatchModeId) => void;
};

/** 俯视皇家比武场地：厚木石围栏 + 修剪草坪条纹与沙土轨迹 + 石雕领地纹章坛 + 立体包铁木桩。 */
export function createArenaView(): ArenaView {
  const root = new Container();

  const outerWall = drawPerimeterWall();
  root.addChild(outerWall);

  const floor = new Graphics();
  floor.roundRect(0, 0, MAP_WIDTH, MAP_HEIGHT, ARENA_CORNER_RADIUS);
  floor.fill({ color: TURF_A });
  root.addChild(floor);

  const clip = new Graphics();
  clip.roundRect(0, 0, MAP_WIDTH, MAP_HEIGHT, ARENA_CORNER_RADIUS);
  clip.fill({ color: 0xffffff });

  const control = new Graphics();
  paintControl(control, 'none');
  const leftPillar = drawPillar(LEFT_PILLAR.x, LEFT_PILLAR.y);
  const rightPillar = drawPillar(RIGHT_PILLAR.x, RIGHT_PILLAR.y);
  const inner = new Container();
  inner.addChild(clip);
  inner.mask = clip;
  inner.addChild(drawTurfDetails());
  inner.addChild(control);
  inner.addChild(leftPillar);
  inner.addChild(rightPillar);
  const stallGfx = new Graphics();
  inner.addChild(stallGfx);
  root.addChild(inner);

  let lastHold: MidpointHold = 'none';
  let controlOn = true;

  const paintHold = (hold: MidpointHold): void => {
    lastHold = hold;
    if (!controlOn) {
      control.clear();
      return;
    }
    paintControl(control, hold);
  };

  return {
    root,
    syncHold: paintHold,
    syncStalls: (stalls) => paintStalls(stallGfx, stalls),
    syncMode: (mode) => {
      controlOn = isControlPointMode(mode);
      leftPillar.visible = controlOn;
      rightPillar.visible = controlOn;
      paintHold(lastHold);
    },
  };
}
