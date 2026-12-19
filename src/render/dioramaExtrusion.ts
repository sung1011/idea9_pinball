import { Container, Graphics } from 'pixi.js';
import { ARENA_BRAWL_PITS } from '../core/arenaBrawl';
import {
  LARGE_MAP_HEIGHT,
  LARGE_MAP_POST_RADIUS,
  LARGE_MAP_POSTS,
  LARGE_MAP_WIDTH,
} from '../core/arenaBounds';
import {
  ALTAR_BELL_RADIUS,
  ARENA_CORNER_RADIUS,
  EIGHT_KILL_POST_RADIUS,
  LEFT_JOUST_POST,
  LEFT_PILLAR,
  MAP_HEIGHT,
  MAP_WIDTH,
  PILLAR_HEIGHT,
  PILLAR_WIDTH,
  POLO_GOAL_Y_MAX,
  POLO_GOAL_Y_MIN,
  RIGHT_JOUST_POST,
  RIGHT_PILLAR,
} from '../core/constants';
import {
  isArenaBrawlMode,
  isBombTagMode,
  isControlPointMode,
  isEightKill,
  isIronRallyMode,
  isIronRoyaleMode,
  isKofDuelMode,
  isLargeMapMode,
  isRingTiltMode,
  isRoyalPinballMode,
  isRoyalPoloMode,
  type MatchModeId,
} from '../core/matchMode';
import type { MatchSnapshot } from '../core/matchSession';
import { PINBALL_BUMPER_RADIUS } from '../core/royalPinballShared';
import { projectLogicalToScreen, type Projection25DParams } from './battle25d';
import type { WorldTransform } from './worldTransform';

export type DioramaExtrusion = {
  /** 把所有立体子层挂载到 sortable dioramaLayer（背墙 z=-1000，前桌沿 z=1000，障碍物按真实世界 y 动态排序） */
  mountTo: (dioramaLayer: Container) => void;
  sync: (opts: {
    snap: MatchSnapshot;
    transform: WorldTransform;
    params: Projection25DParams;
    dt: number;
  }) => void;
  setVisible: (visible: boolean) => void;
};

type ExtrudeContext = {
  transform: WorldTransform;
  params: Projection25DParams;
};

function proj(ctx: ExtrudeContext, x: number, y: number, z: number) {
  return projectLogicalToScreen(x, y, z, ctx.transform, ctx.params);
}

/** 绘制 2.5D 挤出圆柱/椭圆立柱（底影 + 立体柱身侧面 + 铁箍 + 高光柱顶 + 铆钉） */
function drawExtrudedCylinder(
  g: Graphics,
  ctx: ExtrudeContext,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  heightZ: number,
  opts: {
    sideDark: number;
    sideMid: number;
    sideLit: number;
    capFill: number;
    capInner: number;
    rimStroke: number;
    finialCol?: number;
    glowCol?: number;
  },
): void {
  const base = proj(ctx, cx, cy, 0);
  const top = proj(ctx, cx, cy, heightZ);
  const rightBase = proj(ctx, cx + rx, cy, 0);
  const leftBase = proj(ctx, cx - rx, cy, 0);
  const southBase = proj(ctx, cx, cy + ry, 0);

  const rxPx = Math.max(2, Math.abs(rightBase.x - leftBase.x) * 0.5);
  const ryPx = Math.max(1.5, Math.abs(southBase.y - base.y));
  const rxTop = rxPx * (top.depthScale / Math.max(0.1, base.depthScale));
  const ryTop = ryPx * (top.depthScale / Math.max(0.1, base.depthScale));

  // 右下斜向太阳投影
  g.ellipse(base.x + rxPx * 0.42, base.y + ryPx * 0.34, rxPx * 1.16, ryPx * 1.08);
  g.fill({ color: 0x18130c, alpha: 0.34 });

  // 柱身立体梯形体 + 底部半弧
  g.poly([
    leftBase.x,
    base.y,
    top.x - rxTop,
    top.y,
    top.x + rxTop,
    top.y,
    rightBase.x,
    base.y,
  ]);
  g.fill({ color: opts.sideMid });

  // 柱身底座曲线包边
  g.ellipse(base.x, base.y, rxPx, ryPx);
  g.fill({ color: opts.sideMid });

  // 右侧受暗阴影面（赋予圆柱立体明暗）
  g.poly([
    base.x + rxPx * 0.16,
    base.y + ryPx * 0.92,
    top.x + rxTop * 0.16,
    top.y,
    top.x + rxTop,
    top.y,
    rightBase.x,
    base.y,
  ]);
  g.fill({ color: opts.sideDark, alpha: 0.62 });

  // 左侧受光高光带
  g.poly([
    base.x - rxPx * 0.72,
    base.y + ryPx * 0.62,
    top.x - rxTop * 0.72,
    top.y,
    top.x - rxTop * 0.36,
    top.y,
    base.x - rxPx * 0.36,
    base.y + ryPx * 0.85,
  ]);
  g.fill({ color: opts.sideLit, alpha: 0.38 });

  // 底部与腰部锻铁护箍线
  const midY = (base.y + top.y) * 0.52;
  g.moveTo(leftBase.x, base.y);
  g.lineTo(top.x - rxTop, top.y);
  g.moveTo(rightBase.x, base.y);
  g.lineTo(top.x + rxTop, top.y);
  g.stroke({ color: opts.rimStroke, width: 1.6, alpha: 0.88 });

  g.ellipse(base.x, midY, (rxPx + rxTop) * 0.5, (ryPx + ryTop) * 0.45);
  g.stroke({ color: opts.rimStroke, width: 1.4, alpha: 0.55 });

  // 顶部立体盖面
  g.ellipse(top.x, top.y, rxTop, ryTop);
  g.fill({ color: opts.capFill });
  g.stroke({ color: opts.rimStroke, width: 1.8, alpha: 0.95 });

  g.ellipse(top.x, top.y, rxTop * 0.74, ryTop * 0.72);
  g.fill({ color: opts.capInner });

  if (opts.finialCol !== undefined) {
    g.ellipse(top.x, top.y - ryTop * 0.12, rxTop * 0.32, ryTop * 0.3);
    g.fill({ color: opts.finialCol });
    g.stroke({ color: 0x2c1b0c, width: 1.2 });
    g.circle(top.x - rxTop * 0.1, top.y - ryTop * 0.2, Math.max(1.2, rxTop * 0.1));
    g.fill({ color: 0xfff8dc, alpha: 0.9 });
  }

  if (opts.glowCol !== undefined) {
    g.ellipse(top.x, top.y, rxTop * 1.15, ryTop * 1.12);
    g.stroke({ color: opts.glowCol, width: 2.2, alpha: 0.65 });
  }
}

/** 绘制 2.5D 挤出木箱/铁箱/圣王金箱 */
function drawExtrudedCrate(
  g: Graphics,
  ctx: ExtrudeContext,
  cx: number,
  cy: number,
  radius: number,
  kind: 'wood' | 'iron' | 'airdrop',
  hitFlash: number,
  clock: number,
): void {
  const half = radius * 0.82;
  const hZ = kind === 'airdrop' ? 1.18 : 0.86;
  const bl = proj(ctx, cx - half, cy + half, 0);
  const br = proj(ctx, cx + half, cy + half, 0);
  const tl = proj(ctx, cx - half, cy - half, 0);
  const tr = proj(ctx, cx + half, cy - half, 0);

  const tbl = proj(ctx, cx - half, cy + half, hZ);
  const tbr = proj(ctx, cx + half, cy + half, hZ);
  const ttl = proj(ctx, cx - half, cy - half, hZ);
  const ttr = proj(ctx, cx + half, cy - half, hZ);

  const frontCol =
    hitFlash > 0
      ? 0xffffff
      : kind === 'airdrop'
        ? 0xd97706
        : kind === 'iron'
          ? 0x475569
          : 0x7c4617;
  const topCol =
    hitFlash > 0
      ? 0xffffff
      : kind === 'airdrop'
        ? 0xfbbf24
        : kind === 'iron'
          ? 0x94a3b8
          : 0xb06c2c;
  const trimCol = kind === 'airdrop' ? 0xfef08a : kind === 'iron' ? 0xcbd5e1 : 0x3b210b;

  // 接触底影
  g.poly([bl.x + 6, bl.y + 4, br.x + 8, br.y + 4, tr.x + 6, tr.y + 2, tl.x + 4, tl.y + 2]);
  g.fill({ color: 0x120d08, alpha: 0.36 });

  // 正面立体面
  g.poly([bl.x, bl.y, br.x, br.y, tbr.x, tbr.y, tbl.x, tbl.y]);
  g.fill({ color: frontCol });
  g.stroke({ color: 0x24150a, width: 1.5 });

  // 顶盖面
  g.poly([tbl.x, tbl.y, tbr.x, tbr.y, ttr.x, ttr.y, ttl.x, ttl.y]);
  g.fill({ color: topCol });
  g.stroke({ color: trimCol, width: 1.8 });

  // 中央箱扣
  const midX = (tbl.x + tbr.x) * 0.5;
  const midY = (tbl.y + bl.y) * 0.5;
  g.rect(midX - 3, midY - 3, 6, 6);
  g.fill({ color: trimCol });

  if (kind === 'airdrop') {
    const pulse = 0.5 + 0.5 * Math.sin(clock * 5.2);
    const beamTop = proj(ctx, cx, cy, 4.5);
    g.poly([ttl.x, ttl.y, ttr.x, ttr.y, beamTop.x + 12, beamTop.y, beamTop.x - 12, beamTop.y]);
    g.fill({ color: 0xfde047, alpha: 0.18 + pulse * 0.14 });
  }
}

/** 绘制圣坛移动青铜古钟（双木柱门架 + 悬吊摆动 3D 铜钟） */
function drawExtrudedAltarBell(
  g: Graphics,
  ctx: ExtrudeContext,
  ax: number,
  ay: number,
  pulseRemain: number,
  pulseTeam: MatchSnapshot['midpoint'],
  clock: number,
): void {
  const span = 1.05;
  const hFrame = 2.15;

  // 双橡木钟架立柱
  for (const sign of [-1, 1] as const) {
    const px = ax + sign * span;
    const b = proj(ctx, px, ay, 0);
    const t = proj(ctx, px, ay, hFrame);
    g.moveTo(b.x, b.y);
    g.lineTo(t.x, t.y);
    g.stroke({ color: 0x3a2210, width: Math.max(4, 6.2 * b.depthScale), cap: 'round' });
    g.moveTo(b.x, b.y);
    g.lineTo(t.x, t.y);
    g.stroke({ color: 0x7a4e26, width: Math.max(2.5, 4.0 * b.depthScale), cap: 'round' });
  }

  // 顶部横梁与飞檐脊
  const tL = proj(ctx, ax - span - 0.32, ay, hFrame);
  const tR = proj(ctx, ax + span + 0.32, ay, hFrame);
  const ridge = proj(ctx, ax, ay, hFrame + 0.42);
  g.poly([tL.x, tL.y, ridge.x, ridge.y, tR.x, tR.y]);
  g.fill({ color: 0x5c3718 });
  g.stroke({ color: 0x281609, width: 1.8 });
  g.moveTo(tL.x, tL.y);
  g.lineTo(tR.x, tR.y);
  g.stroke({ color: 0xd4a63a, width: 2.2 });

  // 撞钟摆动 3D 青铜古钟
  const wobble =
    pulseRemain > 0
      ? Math.sin(clock * 28) * Math.min(1, pulseRemain / 0.55) * 0.28
      : Math.sin(clock * 2.2) * 0.03;
  const bellTop = proj(ctx, ax, ay, hFrame - 0.14);
  const bellBot = proj(ctx, ax + wobble * 1.1, ay, hFrame - 1.12);
  const rTop = Math.max(4, ALTAR_BELL_RADIUS * 14 * bellTop.depthScale);
  const rBot = Math.max(7, ALTAR_BELL_RADIUS * 25 * bellBot.depthScale);

  const bellFill =
    pulseRemain > 0.05
      ? pulseTeam === 'red'
        ? 0xff9b54
        : pulseTeam === 'blue'
          ? 0x7dd3fc
          : 0xffe066
      : 0xd9a438;

  // 钟身梯形立体
  g.poly([
    bellTop.x - rTop,
    bellTop.y,
    bellTop.x + rTop,
    bellTop.y,
    bellBot.x + rBot,
    bellBot.y,
    bellBot.x - rBot,
    bellBot.y,
  ]);
  g.fill({ color: bellFill });
  g.stroke({ color: 0x3b240b, width: 1.8 });

  // 钟口暗腔与高光筋
  g.ellipse(bellBot.x, bellBot.y, rBot, rBot * 0.34);
  g.fill({ color: 0x5c3a12 });
  g.stroke({ color: 0xf8e28c, width: 1.4 });
  g.moveTo(bellTop.x - rTop * 0.35, bellTop.y + 2);
  g.lineTo(bellBot.x - rBot * 0.35, bellBot.y - 2);
  g.stroke({ color: 0xfff3c4, width: 2, alpha: 0.72 });
}

/** 绘制马球左右 3D 球门立柱与横梁 */
function drawExtrudedPoloGoal(
  g: Graphics,
  ctx: ExtrudeContext,
  gx: number,
  side: 'left' | 'right',
): void {
  const h = 1.9;
  const color = side === 'left' ? 0xd94848 : 0x3b82f6;
  const bN = proj(ctx, gx, POLO_GOAL_Y_MIN, 0);
  const tN = proj(ctx, gx, POLO_GOAL_Y_MIN, h);
  const bS = proj(ctx, gx, POLO_GOAL_Y_MAX, 0);
  const tS = proj(ctx, gx, POLO_GOAL_Y_MAX, h);
  const backDx = side === 'left' ? -1.1 : 1.1;
  const backN = proj(ctx, gx + backDx, POLO_GOAL_Y_MIN, 0);
  const backS = proj(ctx, gx + backDx, POLO_GOAL_Y_MAX, 0);

  // 半透明立体球网顶面与背面
  g.poly([tN.x, tN.y, tS.x, tS.y, backS.x, backS.y, backN.x, backN.y]);
  g.fill({ color: 0xf8fafc, alpha: 0.14 });
  g.stroke({ color: 0xe2e8f0, width: 1.2, alpha: 0.45 });

  // 南北双门柱
  for (const [b, t] of [
    [bN, tN],
    [bS, tS],
  ] as const) {
    g.moveTo(b.x, b.y);
    g.lineTo(t.x, t.y);
    g.stroke({ color: 0x26180d, width: 6.5, cap: 'round' });
    g.moveTo(b.x, b.y);
    g.lineTo(t.x, t.y);
    g.stroke({ color: 0xf4ead2, width: 4.0, cap: 'round' });
  }

  // 顶部横梁（队色金纹）
  g.moveTo(tN.x, tN.y);
  g.lineTo(tS.x, tS.y);
  g.stroke({ color: 0x26180d, width: 7.2, cap: 'round' });
  g.moveTo(tN.x, tN.y);
  g.lineTo(tS.x, tS.y);
  g.stroke({ color, width: 4.5, cap: 'round' });
}

/** 绘制四周立体锦标赛围墙（严格贴合圆角半径的北侧石木护墙 + 飘扬战旗 + 底部圆角橡木桌台厚切面） */
function drawArenaWallsAndRim(
  northGfx: Graphics,
  southGfx: Graphics,
  ctx: ExtrudeContext,
  mode: MatchModeId,
  clock: number,
): void {
  northGfx.clear();
  southGfx.clear();

  const large = isLargeMapMode(mode);
  const mapW = large ? LARGE_MAP_WIDTH : MAP_WIDTH;
  const mapH = large ? LARGE_MAP_HEIGHT : MAP_HEIGHT;
  const pad = 0.28;
  const cornerR = ARENA_CORNER_RADIUS + pad;
  const wallH = 0.96;

  const isAstral = mode === 'pveCh10' || isRoyalPinballMode(mode);
  const isLava = isArenaBrawlMode(mode) || isBombTagMode(mode) || mode === 'pveCh8';
  const wallFront = isAstral ? 0x2f2558 : isLava ? 0x4b2a1e : 0x7b5632;
  const wallTop = isAstral ? 0x564396 : isLava ? 0x74422c : 0xb58955;
  const wallEdge = isAstral ? 0xa78bfa : isLava ? 0xd97706 : 0x3b2410;
  const lipFront = isAstral ? 0x1b1438 : isLava ? 0x2c1610 : 0x4b2e16;
  const lipUnder = isAstral ? 0x0e0a20 : isLava ? 0x180b08 : 0x29180b;
  const rivetCol = isAstral ? 0xc4b5fd : isLava ? 0xf59e0b : 0xd4a63a;

  // 1. 贴合圆角轨迹的北侧立体围墙（左上圆角 -> 北直边 -> 右上圆角）
  type RimPt = { x: number; y: number; nx: number; ny: number };
  const northPts: RimPt[] = [];
  const arcSteps = 6;
  // 左上圆角（从 198° 到 270°，自然衔接左右侧栏而不突出尖角）
  const leftStart = Math.PI * 1.1;
  const leftEnd = Math.PI * 1.5;
  for (let i = 0; i <= arcSteps; i += 1) {
    const a = leftStart + ((leftEnd - leftStart) * i) / arcSteps;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    northPts.push({ x: cornerR - pad + nx * cornerR, y: cornerR - pad + ny * cornerR, nx, ny });
  }
  const straightSegs = 10;
  for (let i = 1; i < straightSegs; i += 1) {
    const wx = cornerR - pad + ((mapW - (cornerR - pad) * 2) * i) / straightSegs;
    northPts.push({ x: wx, y: -pad, nx: 0, ny: -1 });
  }
  // 右上圆角（从 270° 到 342°）
  const rightStart = Math.PI * 1.5;
  const rightEnd = Math.PI * 1.9;
  for (let i = 0; i <= arcSteps; i += 1) {
    const a = rightStart + ((rightEnd - rightStart) * i) / arcSteps;
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    northPts.push({
      x: mapW - (cornerR - pad) + nx * cornerR,
      y: cornerR - pad + ny * cornerR,
      nx,
      ny,
    });
  }

  const nBot: number[] = [];
  const nTop: number[] = [];
  const nBackTop: number[] = [];
  for (const p of northPts) {
    const pb = proj(ctx, p.x, p.y, 0);
    const pt = proj(ctx, p.x, p.y, wallH);
    const pbt = proj(ctx, p.x + p.nx * 0.56, p.y + p.ny * 0.56, wallH);
    nBot.push(pb.x, pb.y);
    nTop.push(pt.x, pt.y);
    nBackTop.push(pbt.x, pbt.y);
  }

  // 北墙正面（朝向场内）
  const frontPoly: number[] = [];
  for (let i = 0; i < northPts.length; i += 1) {
    frontPoly.push(nBot[i * 2], nBot[i * 2 + 1]);
  }
  for (let i = northPts.length - 1; i >= 0; i -= 1) {
    frontPoly.push(nTop[i * 2], nTop[i * 2 + 1]);
  }
  northGfx.poly(frontPoly);
  northGfx.fill({ color: wallFront, alpha: 0.96 });
  northGfx.stroke({ color: wallEdge, width: 1.5, alpha: 0.85 });

  // 北墙顶面圆弧石梁
  const topPoly: number[] = [];
  for (let i = 0; i < northPts.length; i += 1) {
    topPoly.push(nTop[i * 2], nTop[i * 2 + 1]);
  }
  for (let i = northPts.length - 1; i >= 0; i -= 1) {
    topPoly.push(nBackTop[i * 2], nBackTop[i * 2 + 1]);
  }
  northGfx.poly(topPoly);
  northGfx.fill({ color: wallTop, alpha: 0.96 });
  northGfx.stroke({ color: wallEdge, width: 1.4, alpha: 0.9 });

  // 北墙垛口立旗（红蓝两翼均衡排列，唯一旗帜层，清爽不杂乱）
  const bannerCount = large ? 8 : 6;
  for (let i = 0; i < bannerCount; i += 1) {
    const wx = cornerR + ((mapW - cornerR * 2) * i) / Math.max(1, bannerCount - 1);
    const pBase = proj(ctx, wx, -pad - 0.22, wallH);
    const pTip = proj(ctx, wx, -pad - 0.22, wallH + 1.5);
    const wave = Math.sin(clock * 4.2 + i * 1.4) * 3.2;
    const fCol = i < bannerCount / 2 ? 0xd04038 : 0x3b76cc;

    northGfx.moveTo(pBase.x, pBase.y);
    northGfx.lineTo(pTip.x, pTip.y);
    northGfx.stroke({ color: 0x38200d, width: 2.5, cap: 'round' });

    const fw = Math.max(11, 18 * pTip.depthScale);
    const fh = Math.max(6, 10 * pTip.depthScale);
    northGfx.poly([
      pTip.x,
      pTip.y + 1,
      pTip.x + fw,
      pTip.y + fh * 0.38 + wave,
      pTip.x + fw * 0.72,
      pTip.y + fh * 0.62 + wave * 0.7,
      pTip.x + fw,
      pTip.y + fh + wave * 0.9,
      pTip.x,
      pTip.y + fh,
    ]);
    northGfx.fill({ color: fCol, alpha: 0.92 });
    northGfx.stroke({ color: 0xf7e1a0, width: 1, alpha: 0.75 });
  }

  // 2. 贴合圆角的南侧沙盘桌台厚切面（左下圆弧 -> 南直边 -> 右下圆弧，z = 0 -> -1.15）
  const southPts: Array<{ x: number; y: number }> = [];
  const sPad = pad + 0.32;
  const sCornerR = ARENA_CORNER_RADIUS + sPad;
  const blStart = Math.PI * 0.88;
  const blEnd = Math.PI * 0.5;
  for (let i = 0; i <= arcSteps; i += 1) {
    const a = blStart + ((blEnd - blStart) * i) / arcSteps;
    southPts.push({
      x: ARENA_CORNER_RADIUS + Math.cos(a) * sCornerR,
      y: mapH - ARENA_CORNER_RADIUS + Math.sin(a) * sCornerR,
    });
  }
  for (let i = 1; i < straightSegs; i += 1) {
    const wx = ARENA_CORNER_RADIUS + ((mapW - ARENA_CORNER_RADIUS * 2) * i) / straightSegs;
    southPts.push({ x: wx, y: mapH + sPad });
  }
  const brStart = Math.PI * 0.5;
  const brEnd = Math.PI * 0.12;
  for (let i = 0; i <= arcSteps; i += 1) {
    const a = brStart + ((brEnd - brStart) * i) / arcSteps;
    southPts.push({
      x: mapW - ARENA_CORNER_RADIUS + Math.cos(a) * sCornerR,
      y: mapH - ARENA_CORNER_RADIUS + Math.sin(a) * sCornerR,
    });
  }

  const sTop: number[] = [];
  const sMid: number[] = [];
  const sBot: number[] = [];
  for (const p of southPts) {
    const p0 = proj(ctx, p.x, p.y, 0);
    const p1 = proj(ctx, p.x, p.y, -0.58);
    const p2 = proj(ctx, p.x, p.y, -1.16);
    sTop.push(p0.x, p0.y);
    sMid.push(p1.x, p1.y);
    sBot.push(p2.x, p2.y);
  }
  const lipPoly: number[] = [];
  for (let i = 0; i < southPts.length; i += 1) {
    lipPoly.push(sTop[i * 2], sTop[i * 2 + 1]);
  }
  for (let i = southPts.length - 1; i >= 0; i -= 1) {
    lipPoly.push(sMid[i * 2], sMid[i * 2 + 1]);
  }
  southGfx.poly(lipPoly);
  southGfx.fill({ color: lipFront, alpha: 0.98 });
  southGfx.stroke({ color: wallTop, width: 1.5, alpha: 0.7 });

  const basePoly: number[] = [];
  for (let i = 0; i < southPts.length; i += 1) {
    basePoly.push(sMid[i * 2], sMid[i * 2 + 1]);
  }
  for (let i = southPts.length - 1; i >= 0; i -= 1) {
    basePoly.push(sBot[i * 2], sBot[i * 2 + 1]);
  }
  southGfx.poly(basePoly);
  southGfx.fill({ color: lipUnder, alpha: 0.94 });

  // 前台沿鎏金/青铜铆钉点缀，增强精致手工木质弹珠台质感
  const rivetCount = large ? 10 : 7;
  for (let i = 0; i < rivetCount; i += 1) {
    const wx = ARENA_CORNER_RADIUS + ((mapW - ARENA_CORNER_RADIUS * 2) * i) / (rivetCount - 1);
    const pr = proj(ctx, wx, mapH + sPad, -0.29);
    southGfx.circle(pr.x, pr.y, Math.max(2, 2.8 * pr.depthScale));
    southGfx.fill({ color: rivetCol, alpha: 0.78 });
  }
}

type PropSlot = {
  gfx: Graphics;
};

/**
 * 2.5D 沙盘立体建筑与障碍物挤出层：
 * - 北墙石木立面与飘扬战旗、南缘立体桌面底座；
 * - 圣坛双矮柱与摆动青铜古钟、八杀/车轮擂/挑金环折返圆桩、大地图四石柱、皇家马球立体双门框、
 *   破阵擂台烈焰火盆、弹珠台立体缓冲墩、铁骑吃鸡立体补给箱——全部按真实世界 y 与骑士同层 Y-Sort！
 */
export function createDioramaExtrusion(): DioramaExtrusion {
  const northWallGfx = new Graphics();
  northWallGfx.zIndex = -1000;
  northWallGfx.eventMode = 'none';

  const southLipGfx = new Graphics();
  southLipGfx.zIndex = 1000;
  southLipGfx.eventMode = 'none';

  const propPool: PropSlot[] = [];
  let mountedLayer: Container | null = null;
  let clock = 0;

  const ensurePoolSize = (count: number): void => {
    while (propPool.length < count) {
      const gfx = new Graphics();
      gfx.eventMode = 'none';
      if (mountedLayer) {
        mountedLayer.addChild(gfx);
      }
      propPool.push({ gfx });
    }
  };

  return {
    mountTo(dioramaLayer) {
      mountedLayer = dioramaLayer;
      if (northWallGfx.parent !== dioramaLayer) {
        dioramaLayer.addChild(northWallGfx);
      }
      if (southLipGfx.parent !== dioramaLayer) {
        dioramaLayer.addChild(southLipGfx);
      }
      for (const slot of propPool) {
        if (slot.gfx.parent !== dioramaLayer) {
          dioramaLayer.addChild(slot.gfx);
        }
      }
    },
    setVisible(visible) {
      northWallGfx.visible = visible;
      southLipGfx.visible = visible;
      if (!visible) {
        for (const slot of propPool) {
          slot.gfx.visible = false;
        }
      }
    },
    sync({ snap, transform, params, dt }) {
      if (params.tilt <= 1e-4) {
        northWallGfx.visible = false;
        southLipGfx.visible = false;
        for (const slot of propPool) {
          slot.gfx.visible = false;
        }
        return;
      }

      northWallGfx.visible = true;
      southLipGfx.visible = true;
      clock += Math.max(0, Math.min(dt, 0.05));

      const ctx: ExtrudeContext = { transform, params };
      const mode = snap.mode;
      drawArenaWallsAndRim(northWallGfx, southLipGfx, ctx, mode, clock);

      type DrawJob = { ySort: number; draw: (g: Graphics) => void };
      const jobs: DrawJob[] = [];

      // 1. 圣坛 / 炙弹传劫：双包铁橡木矮柱
      if (isControlPointMode(mode) || isBombTagMode(mode)) {
        for (const p of [LEFT_PILLAR, RIGHT_PILLAR]) {
          jobs.push({
            ySort: p.y,
            draw: (g) =>
              drawExtrudedCylinder(g, ctx, p.x, p.y, PILLAR_WIDTH * 0.48, PILLAR_HEIGHT * 0.48, 1.55, {
                sideDark: 0x3f2915,
                sideMid: 0x734b25,
                sideLit: 0xc2925e,
                capFill: 0x9c6c3c,
                capInner: 0xb98550,
                rimStroke: 0x2c251f,
                finialCol: 0x8e877e,
              }),
          });
        }
      }

      // 2. 圣坛：移动拔河青铜古钟门架
      if (isControlPointMode(mode) && snap.altar) {
        const altar = snap.altar;
        jobs.push({
          ySort: altar.y,
          draw: (g) =>
            drawExtrudedAltarBell(g, ctx, altar.x, altar.y, altar.bellPulseRemain, altar.bellPulseTeam, clock),
        });
      }

      // 3. 八杀 / 三骑车轮擂 / 疾驰挑金环：左右折返包铁圆桩
      if (isEightKill(mode) || isKofDuelMode(mode) || isRingTiltMode(mode)) {
        for (const post of [LEFT_JOUST_POST, RIGHT_JOUST_POST]) {
          jobs.push({
            ySort: post.y,
            draw: (g) =>
              drawExtrudedCylinder(g, ctx, post.x, post.y, EIGHT_KILL_POST_RADIUS, EIGHT_KILL_POST_RADIUS, 1.48, {
                sideDark: 0x3b2613,
                sideMid: 0x764c26,
                sideLit: 0xc9965e,
                capFill: 0x9f6e3d,
                capInner: 0xb9844e,
                rimStroke: 0x28211b,
                finialCol: 0xd9a426,
              }),
          });
        }
      }

      // 4. 大地图四座石柱（非铁蹄狂飙，且第十章使用紫晶星穹石柱配色）
      if (isLargeMapMode(mode) && !isIronRallyMode(mode)) {
        const isCh10 = mode === 'pveCh10';
        for (const post of LARGE_MAP_POSTS) {
          jobs.push({
            ySort: post.y,
            draw: (g) =>
              drawExtrudedCylinder(
                g,
                ctx,
                post.x,
                post.y,
                LARGE_MAP_POST_RADIUS,
                LARGE_MAP_POST_RADIUS,
                isCh10 ? 2.25 : 1.95,
                isCh10
                  ? {
                      sideDark: 0x28174e,
                      sideMid: 0x4c2d8f,
                      sideLit: 0xa78bfa,
                      capFill: 0x7c3aed,
                      capInner: 0xc4b5fd,
                      rimStroke: 0x1e103d,
                      finialCol: 0xf0abfc,
                      glowCol: 0xc084fc,
                    }
                  : {
                      sideDark: 0x443d34,
                      sideMid: 0x786f60,
                      sideLit: 0xc9bfa8,
                      capFill: 0xa29783,
                      capInner: 0xc2b7a2,
                      rimStroke: 0x2b261f,
                      finialCol: 0xd4a63a,
                    },
              ),
          });
        }
      }

      // 5. 皇家马球：左右立体球门框
      if (isRoyalPoloMode(mode)) {
        jobs.push({
          ySort: MAP_HEIGHT * 0.5,
          draw: (g) => drawExtrudedPoloGoal(g, ctx, 0.08, 'left'),
        });
        jobs.push({
          ySort: MAP_HEIGHT * 0.5,
          draw: (g) => drawExtrudedPoloGoal(g, ctx, MAP_WIDTH - 0.08, 'right'),
        });
      }

      // 6. 破阵擂台：四边熔坑外沿铸铁烈焰火盆
      if (isArenaBrawlMode(mode)) {
        for (const pit of ARENA_BRAWL_PITS) {
          const bx = pit.x < MAP_WIDTH * 0.5 ? pit.x - pit.radius - 0.55 : pit.x + pit.radius + 0.55;
          const by = pit.side === 'north' ? 0.55 : MAP_HEIGHT - 0.55;
          jobs.push({
            ySort: by,
            draw: (g) =>
              drawExtrudedCylinder(g, ctx, bx, by, 0.42, 0.42, 0.95, {
                sideDark: 0x241916,
                sideMid: 0x47332c,
                sideLit: 0x7a594d,
                capFill: 0xf97316,
                capInner: 0xfef08a,
                rimStroke: 0x1c120f,
                glowCol: 0xfb923c,
              }),
          });
        }
      }

      // 7. 圣殿弹珠台：立体铜金/赤红弹珠缓冲墩
      if (isRoyalPinballMode(mode) && snap.royalPinball) {
        const fever = snap.royalPinball.feverActive;
        for (const b of snap.royalPinball.bumpers) {
          jobs.push({
            ySort: b.y,
            draw: (g) =>
              drawExtrudedCylinder(g, ctx, b.x, b.y, PINBALL_BUMPER_RADIUS * 0.88, PINBALL_BUMPER_RADIUS * 0.88, 0.82, {
                sideDark: fever ? 0x78350f : 0x5c1a1b,
                sideMid: fever ? 0xd97706 : 0xb91c1c,
                sideLit: 0xfde68a,
                capFill: fever ? 0xfbbf24 : 0xdc2626,
                capInner: 0xfef08a,
                rimStroke: 0x2a140c,
                finialCol: 0xfff8dc,
                glowCol: b.hitFlash > 0 || fever ? 0xfde047 : 0xf97316,
              }),
          });
        }
      }

      // 8. 铁骑吃鸡：3D 挤出木箱/铁箱/圣王金箱
      if (isIronRoyaleMode(mode) && snap.ironRoyale) {
        for (const crate of snap.ironRoyale.crates) {
          jobs.push({
            ySort: crate.y,
            draw: (g) =>
              drawExtrudedCrate(g, ctx, crate.x, crate.y, crate.radius, crate.kind, crate.hitFlash, clock),
          });
        }
      }

      ensurePoolSize(jobs.length);
      for (let i = 0; i < propPool.length; i += 1) {
        const slot = propPool[i];
        if (i < jobs.length) {
          const job = jobs[i];
          slot.gfx.visible = true;
          slot.gfx.zIndex = job.ySort;
          slot.gfx.clear();
          job.draw(slot.gfx);
        } else {
          slot.gfx.visible = false;
          slot.gfx.clear();
        }
      }
    },
  };
}
