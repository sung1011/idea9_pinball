import { Container, Graphics } from 'pixi.js';
import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from '../core/arenaBounds';
import type { BallBody } from '../core/ballBody';
import {
  RALLY_BOOST_PADS,
  RALLY_CENTER_CORE,
  RALLY_CENTER_ISLAND,
  RALLY_CHECKPOINTS,
  RALLY_LAVA_VENT,
  RALLY_MUD_ZONE,
  RALLY_NORTH_DIVIDER,
  RALLY_START_GRID,
  RALLY_WEST_POST,
  type RallyFieldSnapshot,
} from '../core/ironRally';

export type RallyTrackView = {
  under: Container;
  over: Container;
  sync: (snap: RallyFieldSnapshot | null | undefined, balls: readonly BallBody[], dt: number) => void;
};

function drawChevron(
  g: Graphics,
  cx: number,
  cy: number,
  dirX: number,
  dirY: number,
  size: number,
  color: number,
  alpha: number,
  width = 0.24,
): void {
  const px = -dirY;
  const py = dirX;
  const tipX = cx + dirX * size * 0.65;
  const tipY = cy + dirY * size * 0.65;
  const backX = cx - dirX * size * 0.45;
  const backY = cy - dirY * size * 0.45;
  g.moveTo(backX + px * size * 0.8, backY + py * size * 0.8);
  g.lineTo(tipX, tipY);
  g.lineTo(backX - px * size * 0.8, backY - py * size * 0.8);
  g.stroke({ color, width, alpha, cap: 'round', join: 'round' });
}

function buildStaticTrackUnder(): Graphics {
  const g = new Graphics();

  // 1. 环形夯土沙石主赛道铺面（覆盖 84×46 外环区域）
  g.roundRect(0.6, 0.6, LARGE_MAP_WIDTH - 1.2, LARGE_MAP_HEIGHT - 1.2, 4.0);
  g.fill({ color: 0xc8a972, alpha: 0.9 });

  // 赛道路肩暖沙高光与外圈轮胎压痕线
  g.roundRect(2.0, 2.0, LARGE_MAP_WIDTH - 4.0, LARGE_MAP_HEIGHT - 4.0, 3.2);
  g.stroke({ color: 0x9f7e4b, width: 0.28, alpha: 0.52 });
  g.roundRect(7.4, 6.2, LARGE_MAP_WIDTH - 14.8, LARGE_MAP_HEIGHT - 12.4, 2.8);
  g.stroke({ color: 0xf4e4bd, width: 0.16, alpha: 0.34 });

  // 2. 四边顺时针路标箭头（清晰引导玩家沿顺时针奔驰）
  for (let x = 22; x <= 64; x += 10.5) {
    drawChevron(g, x, 40.0, 1, 0, 1.35, 0xf8edd0, 0.38, 0.22);
    drawChevron(g, x, 3.6, -1, 0, 1.1, 0xf8edd0, 0.34, 0.2);
  }
  for (let y = 17; y <= 31; y += 7) {
    drawChevron(g, 76.5, y, 0, -1, 1.3, 0xf8edd0, 0.38, 0.22);
    drawChevron(g, 6.0, y, 0, 1, 1.25, 0xf8edd0, 0.38, 0.22);
  }

  // 3. 北下道炙烤泥地（x=34..54, y=8.5..14.0）
  const mudW = RALLY_MUD_ZONE.maxX - RALLY_MUD_ZONE.minX;
  const mudH = RALLY_MUD_ZONE.maxY - RALLY_MUD_ZONE.minY;
  g.roundRect(RALLY_MUD_ZONE.minX, RALLY_MUD_ZONE.minY, mudW, mudH, 1.1);
  g.fill({ color: 0x5c3d22, alpha: 0.86 });
  g.stroke({ color: 0x3b2412, width: 0.22, alpha: 0.72 });
  // 泥潭水洼高光斑块
  const puddles: ReadonlyArray<[number, number, number, number]> = [
    [37.2, 10.2, 1.8, 0.9],
    [40.6, 12.4, 2.2, 0.85],
    [48.2, 10.1, 2.0, 0.9],
    [51.0, 12.5, 1.7, 0.8],
  ];
  for (const [px, py, rx, ry] of puddles) {
    g.ellipse(px, py, rx, ry);
    g.fill({ color: 0x3e2713, alpha: 0.7 });
  }

  // 4. 发车格 8 处白色网格标线
  for (const slot of RALLY_START_GRID) {
    g.moveTo(slot.x + 1.15, slot.y - 1.15);
    g.lineTo(slot.x + 1.15, slot.y + 1.15);
    g.moveTo(slot.x + 1.15, slot.y - 1.15);
    g.lineTo(slot.x - 0.35, slot.y - 1.15);
    g.moveTo(slot.x + 1.15, slot.y + 1.15);
    g.lineTo(slot.x - 0.35, slot.y + 1.15);
    g.stroke({ color: 0xfff8e7, width: 0.14, alpha: 0.65 });
  }

  // 5. 起终点黑白棋盘格拱门线（CP0: x=34, y=34..46）
  const startCp = RALLY_CHECKPOINTS[0]!;
  const sq = 0.8;
  const cols = 2;
  const rows = Math.floor((startCp.maxSpan - startCp.minSpan) / sq);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const dark = (r + c) % 2 === 0;
      g.rect(startCp.pos - sq + c * sq, startCp.minSpan + r * sq, sq, sq);
      g.fill({ color: dark ? 0x1c140e : 0xfdf6e3, alpha: 0.92 });
    }
  }
  g.rect(startCp.pos - sq, startCp.minSpan, sq * cols, rows * sq);
  g.stroke({ color: 0xe6b422, width: 0.18, alpha: 0.88 });

  // 6. 弯道与四角金铆弹墙护栏提示带（0.95 高弹漂移加速墙）
  const goldCol = 0xf4c430;
  const goldDark = 0x7c4d0b;
  // 东弯外墙全段
  g.rect(LARGE_MAP_WIDTH - 0.95, 1.2, 0.95, LARGE_MAP_HEIGHT - 2.4);
  g.fill({ color: goldCol, alpha: 0.9 });
  g.stroke({ color: goldDark, width: 0.14, alpha: 0.85 });
  // 西弯外墙全段
  g.rect(0, 1.2, 0.95, LARGE_MAP_HEIGHT - 2.4);
  g.fill({ color: goldCol, alpha: 0.9 });
  g.stroke({ color: goldDark, width: 0.14, alpha: 0.85 });
  // 四角弯口金铆延长段（x <= 14 或 x >= 70）
  const cornerStrips: ReadonlyArray<[number, number, number, number]> = [
    [0.95, 0, 13.05, 0.95],
    [70, 0, LARGE_MAP_WIDTH - 70.95, 0.95],
    [0.95, LARGE_MAP_HEIGHT - 0.95, 13.05, 0.95],
    [70, LARGE_MAP_HEIGHT - 0.95, LARGE_MAP_WIDTH - 70.95, 0.95],
  ];
  for (const [rx, ry, rw, rh] of cornerStrips) {
    g.rect(rx, ry, rw, rh);
    g.fill({ color: goldCol, alpha: 0.88 });
    g.stroke({ color: goldDark, width: 0.12, alpha: 0.85 });
  }
  // 东西金铆护栏铆钉装饰
  for (let y = 3; y <= LARGE_MAP_HEIGHT - 3; y += 3.5) {
    g.circle(0.48, y, 0.2);
    g.circle(LARGE_MAP_WIDTH - 0.48, y, 0.2);
    g.fill({ color: 0xfff3bf, alpha: 0.95 });
  }

  return g;
}

function buildStaticTrackOver(): Graphics {
  const g = new Graphics();

  // 1. 中央荒原主岛（外缘 3.4 格宽矮石垛可被震锤踏岳凌空切弯，核心区高岩壁始终阻挡）
  const iw = RALLY_CENTER_ISLAND.maxX - RALLY_CENTER_ISLAND.minX;
  const ih = RALLY_CENTER_ISLAND.maxY - RALLY_CENTER_ISLAND.minY;
  // 投影
  g.roundRect(
    RALLY_CENTER_ISLAND.minX + 0.45,
    RALLY_CENTER_ISLAND.minY + 0.65,
    iw,
    ih,
    RALLY_CENTER_ISLAND.cornerR,
  );
  g.fill({ color: 0x1c1208, alpha: 0.34 });
  // 外圈低矮切弯石阶（亮砂岩色）
  g.roundRect(
    RALLY_CENTER_ISLAND.minX,
    RALLY_CENTER_ISLAND.minY,
    iw,
    ih,
    RALLY_CENTER_ISLAND.cornerR,
  );
  g.fill({ color: 0x9b8662, alpha: 0.97 });
  g.stroke({ color: 0x4b3b24, width: 0.34, alpha: 0.95 });
  // 外缘金铆弯角护角装饰（提示可贴边漂移 / 踏岳切角）
  g.roundRect(
    RALLY_CENTER_ISLAND.minX + 0.4,
    RALLY_CENTER_ISLAND.minY + 0.4,
    iw - 0.8,
    ih - 0.8,
    Math.max(0.6, RALLY_CENTER_ISLAND.cornerR - 0.4),
  );
  g.stroke({ color: 0xdfbe74, width: 0.16, alpha: 0.55 });

  // 核心高岩城堡台地
  const cw = RALLY_CENTER_CORE.maxX - RALLY_CENTER_CORE.minX;
  const ch = RALLY_CENTER_CORE.maxY - RALLY_CENTER_CORE.minY;
  g.roundRect(
    RALLY_CENTER_CORE.minX,
    RALLY_CENTER_CORE.minY,
    cw,
    ch,
    RALLY_CENTER_CORE.cornerR,
  );
  g.fill({ color: 0x564c3f, alpha: 0.98 });
  g.stroke({ color: 0x2e261d, width: 0.36, alpha: 0.95 });

  // 城堡台地内庭石砌草地 + 荒原纹章圆徽
  g.roundRect(
    RALLY_CENTER_CORE.minX + 1.2,
    RALLY_CENTER_CORE.minY + 1.2,
    cw - 2.4,
    ch - 2.4,
    1.2,
  );
  g.fill({ color: 0x6f6552, alpha: 0.92 });
  g.stroke({ color: 0x8f826a, width: 0.18, alpha: 0.72 });

  const midX = (RALLY_CENTER_ISLAND.minX + RALLY_CENTER_ISLAND.maxX) * 0.5;
  const midY = (RALLY_CENTER_ISLAND.minY + RALLY_CENTER_ISLAND.maxY) * 0.5;
  g.circle(midX, midY, 4.1);
  g.fill({ color: 0x41382d, alpha: 0.85 });
  g.stroke({ color: 0xd9a83c, width: 0.24, alpha: 0.8 });
  // 中央双旗塔桩
  for (const fx of [midX - 14, midX + 14]) {
    g.circle(fx, midY, 1.5);
    g.fill({ color: 0x7c6f5c });
    g.stroke({ color: 0x2f251b, width: 0.24 });
    g.circle(fx, midY, 0.7);
    g.fill({ color: 0xe6b422 });
  }

  // 2. 北侧分道矮石墙（RALLY_NORTH_DIVIDER: x=34..54, y=6.5..8.5）
  const dw = RALLY_NORTH_DIVIDER.maxX - RALLY_NORTH_DIVIDER.minX;
  const dh = RALLY_NORTH_DIVIDER.maxY - RALLY_NORTH_DIVIDER.minY;
  g.roundRect(
    RALLY_NORTH_DIVIDER.minX + 0.3,
    RALLY_NORTH_DIVIDER.minY + 0.35,
    dw,
    dh,
    RALLY_NORTH_DIVIDER.cornerR,
  );
  g.fill({ color: 0x1a1108, alpha: 0.36 });
  g.roundRect(
    RALLY_NORTH_DIVIDER.minX,
    RALLY_NORTH_DIVIDER.minY,
    dw,
    dh,
    RALLY_NORTH_DIVIDER.cornerR,
  );
  g.fill({ color: 0x7c6c56, alpha: 0.98 });
  g.stroke({ color: 0x35291c, width: 0.28, alpha: 0.95 });
  for (let bx = RALLY_NORTH_DIVIDER.minX + 2.5; bx < RALLY_NORTH_DIVIDER.maxX - 1.5; bx += 4) {
    g.rect(bx - 0.16, RALLY_NORTH_DIVIDER.minY + 0.15, 0.32, dh - 0.3);
    g.fill({ color: 0x473928, alpha: 0.85 });
  }

  // 3. 西侧弯心拒马石墩（RALLY_WEST_POST: (10, 23), r=1.4）
  g.circle(RALLY_WEST_POST.x + 0.3, RALLY_WEST_POST.y + 0.35, RALLY_WEST_POST.radius);
  g.fill({ color: 0x181007, alpha: 0.38 });
  g.circle(RALLY_WEST_POST.x, RALLY_WEST_POST.y, RALLY_WEST_POST.radius);
  g.fill({ color: 0x6e5f4d, alpha: 0.98 });
  g.stroke({ color: 0x2d2217, width: 0.3, alpha: 0.95 });
  g.circle(RALLY_WEST_POST.x, RALLY_WEST_POST.y, RALLY_WEST_POST.radius * 0.58);
  g.fill({ color: 0xc9962b, alpha: 0.95 });
  g.stroke({ color: 0x4f3508, width: 0.16 });

  // 4. 起终点门柱双塔（x=34, y=34.2 与 y=45.4）
  const startCp = RALLY_CHECKPOINTS[0]!;
  for (const py of [startCp.minSpan + 0.35, startCp.maxSpan - 0.55]) {
    g.circle(startCp.pos, py, 0.85);
    g.fill({ color: 0x991b1b });
    g.stroke({ color: 0xfde047, width: 0.22 });
    g.circle(startCp.pos, py, 0.34);
    g.fill({ color: 0xfef08a });
  }

  return g;
}

/** 铁蹄狂飙环形赛道视觉层：夯土赛道、金铆弯道护栏、3 处青岚顺风带、炙烤泥地与熔岩喷口、6 道检查点门、中央主岛与领跑王冠。 */
export function createRallyTrackView(): RallyTrackView {
  const under = new Container();
  const over = new Container();

  const underStatic = buildStaticTrackUnder();
  const underDyn = new Graphics();
  under.addChild(underStatic, underDyn);

  const overStatic = buildStaticTrackOver();
  const overDyn = new Graphics();
  over.addChild(overStatic, overDyn);

  let clock = 0;

  return {
    under,
    over,
    sync(snap, balls, dt) {
      underDyn.clear();
      overDyn.clear();
      if (!snap) {
        under.visible = false;
        over.visible = false;
        return;
      }
      under.visible = true;
      over.visible = true;
      clock += Math.max(0, Math.min(dt, 0.05));

      // 1. 三处青岚顺风加速带（流动青金风纹）
      for (const pad of RALLY_BOOST_PADS) {
        const w = pad.maxX - pad.minX;
        const h = pad.maxY - pad.minY;
        const cy = (pad.minY + pad.maxY) * 0.5;
        underDyn.roundRect(pad.minX, pad.minY, w, h, 0.7);
        underDyn.fill({ color: 0x0c4a6e, alpha: 0.72 });
        underDyn.stroke({ color: 0x38bdf8, width: 0.2, alpha: 0.92 });
        const count = 4;
        const phase = (clock * 2.6) % 1;
        for (let i = 0; i < count; i += 1) {
          const t = ((i + phase) / count);
          const cx = pad.dirX > 0 ? pad.minX + 0.9 + t * (w - 1.8) : pad.maxX - 0.9 - t * (w - 1.8);
          const edgeFade = Math.sin(t * Math.PI);
          drawChevron(
            underDyn,
            cx,
            cy,
            pad.dirX,
            pad.dirY,
            1.15,
            0x7dd3fc,
            0.35 + edgeFade * 0.6,
            0.26,
          );
        }
      }

      // 2. 北下道周期性熔岩地裂喷口
      const lava = snap.lava;
      const lr = RALLY_LAVA_VENT.radius;
      underDyn.circle(RALLY_LAVA_VENT.x, RALLY_LAVA_VENT.y, lr);
      underDyn.fill({ color: 0x2b130a, alpha: 0.85 });
      underDyn.stroke({ color: 0x9a3412, width: 0.22, alpha: 0.9 });
      if (lava.phase === 'warn') {
        const pulse = 0.5 + 0.5 * Math.sin(clock * 18);
        const warnProgress = lava.total > 0 ? Math.max(0, Math.min(1, 1 - lava.remain / lava.total)) : 0.5;
        const fillR = lr * Math.max(0.18, warnProgress);
        underDyn.circle(RALLY_LAVA_VENT.x, RALLY_LAVA_VENT.y, fillR);
        underDyn.fill({ color: 0xf97316, alpha: 0.35 + pulse * 0.32 });
        underDyn.circle(RALLY_LAVA_VENT.x, RALLY_LAVA_VENT.y, lr);
        underDyn.stroke({ color: 0xfef08a, width: 0.26, alpha: 0.55 + pulse * 0.45 });
      } else if (lava.phase === 'burst') {
        underDyn.circle(RALLY_LAVA_VENT.x, RALLY_LAVA_VENT.y, lr * 1.08);
        underDyn.fill({ color: 0xfb923c, alpha: 0.78 });
        underDyn.circle(RALLY_LAVA_VENT.x, RALLY_LAVA_VENT.y, lr * 0.64);
        underDyn.fill({ color: 0xfef08a, alpha: 0.92 });
        underDyn.circle(RALLY_LAVA_VENT.x, RALLY_LAVA_VENT.y, lr * 1.15);
        underDyn.stroke({ color: 0xef4444, width: 0.34, alpha: 0.95 });
      } else {
        const glow = 0.4 + 0.25 * Math.sin(clock * 3.5);
        underDyn.circle(RALLY_LAVA_VENT.x, RALLY_LAVA_VENT.y, lr * 0.42);
        underDyn.fill({ color: 0xea580c, alpha: glow });
      }

      // 3. 6 道检查点门（高亮玩家当前下一目标检查点）
      const pulseCp = 0.5 + 0.5 * Math.sin(clock * 7.5);
      for (const cp of RALLY_CHECKPOINTS) {
        const isNext = cp.index === snap.playerNextCpIndex;
        if (cp.index === 0 && !isNext) {
          continue;
        }
        const col = isNext ? 0xfde047 : 0xfff8e7;
        const alpha = isNext ? 0.65 + pulseCp * 0.35 : 0.22;
        const w = isNext ? 0.3 : 0.14;
        if (cp.axis === 'x') {
          underDyn.moveTo(cp.pos, cp.minSpan);
          underDyn.lineTo(cp.pos, cp.maxSpan);
          underDyn.stroke({ color: col, width: w, alpha });
          if (isNext) {
            const mid = (cp.minSpan + cp.maxSpan) * 0.5;
            drawChevron(underDyn, cp.pos, mid - 2.2, cp.dirX, cp.dirY, 1.35, 0xfef08a, 0.9, 0.28);
            drawChevron(underDyn, cp.pos, mid + 2.2, cp.dirX, cp.dirY, 1.35, 0xfef08a, 0.9, 0.28);
          }
        } else {
          underDyn.moveTo(cp.minSpan, cp.pos);
          underDyn.lineTo(cp.maxSpan, cp.pos);
          underDyn.stroke({ color: col, width: w, alpha });
          if (isNext) {
            const mid = (cp.minSpan + cp.maxSpan) * 0.5;
            drawChevron(underDyn, mid - 2.4, cp.pos, cp.dirX, cp.dirY, 1.35, 0xfef08a, 0.9, 0.28);
            drawChevron(underDyn, mid + 2.4, cp.pos, cp.dirX, cp.dirY, 1.35, 0xfef08a, 0.9, 0.28);
          }
        }
      }

      // 4. 破风尾流、增速光环、追赶气场与领跑王冠
      for (const ball of balls) {
        if (!ball.inPlay) {
          continue;
        }
        const rb = ball.rallyBuff;
        if (!rb) {
          continue;
        }
        const spd = Math.hypot(ball.vx, ball.vy);
        if (rb.drafting && spd > 1.5) {
          const ux = ball.vx / spd;
          const uy = ball.vy / spd;
          const px = -uy;
          const py = ux;
          for (const side of [-1, 1]) {
            underDyn.moveTo(ball.x + px * side * 0.72, ball.y + py * side * 0.72);
            underDyn.lineTo(ball.x - ux * 2.1 + px * side * 1.15, ball.y - uy * 2.1 + py * side * 1.15);
            underDyn.stroke({ color: 0xbae6fd, width: 0.16, alpha: 0.75 });
          }
        }
        if (
          rb.padBoostRemain > 0 ||
          rb.bumperBoostRemain > 0 ||
          rb.killSurgeRemain > 0 ||
          rb.huntBoostRemain > 0
        ) {
          const ringCol =
            rb.killSurgeRemain > 0
              ? 0xfef08a
              : rb.bumperBoostRemain > 0
                ? 0xfbbf24
                : rb.huntBoostRemain > 0
                  ? 0x67e8f9
                  : 0x38bdf8;
          underDyn.circle(ball.x, ball.y, ball.radius + 0.36);
          underDyn.stroke({ color: ringCol, width: 0.18, alpha: 0.78 });
        } else if (rb.catchupActive) {
          underDyn.circle(ball.x, ball.y, ball.radius + 0.26);
          underDyn.stroke({ color: 0x67e8f9, width: 0.12, alpha: 0.48 });
        }
        if (rb.isLeaderCrown) {
          const cy = ball.y - ball.radius - 0.78 + Math.sin(clock * 6) * 0.08;
          overDyn.moveTo(ball.x - 0.48, cy + 0.32);
          overDyn.lineTo(ball.x - 0.56, cy - 0.18);
          overDyn.lineTo(ball.x - 0.2, cy + 0.05);
          overDyn.lineTo(ball.x, cy - 0.32);
          overDyn.lineTo(ball.x + 0.2, cy + 0.05);
          overDyn.lineTo(ball.x + 0.56, cy - 0.18);
          overDyn.lineTo(ball.x + 0.48, cy + 0.32);
          overDyn.closePath();
          overDyn.fill({ color: 0xfacc15, alpha: 0.96 });
          overDyn.stroke({ color: 0x451a03, width: 0.12 });
        }
      }

      // 4b. 历史最佳成绩幽灵车残影（半透明青金星光骑）
      const gp = snap.ghostPose;
      if (gp && gp.active) {
        const gPulse = 0.5 + 0.5 * Math.sin(clock * 8);
        const gx = gp.x;
        const gy = gp.y;
        // 幽灵星轨尾迹
        underDyn.moveTo(gx, gy);
        underDyn.lineTo(gx - gp.fx * 2.4, gy - gp.fy * 2.4);
        underDyn.stroke({ color: 0x67e8f9, width: 0.42, alpha: 0.28, cap: 'round' });
        // 幽灵战骑半透明轮廓与朝向枪尖
        overDyn.circle(gx, gy, 0.76 + gPulse * 0.07);
        overDyn.fill({ color: 0x22d3ee, alpha: 0.22 });
        overDyn.stroke({ color: 0xa5f3fc, width: 0.18, alpha: 0.78 });
        overDyn.circle(gx, gy, 0.34);
        overDyn.fill({ color: 0xfef08a, alpha: 0.65 });
        const tipX = gx + gp.fx * 1.45;
        const tipY = gy + gp.fy * 1.45;
        const px = -gp.fy;
        const py = gp.fx;
        overDyn.moveTo(gx + px * 0.34, gy + py * 0.34);
        overDyn.lineTo(tipX, tipY);
        overDyn.lineTo(gx - px * 0.34, gy - py * 0.34);
        overDyn.closePath();
        overDyn.fill({ color: 0x67e8f9, alpha: 0.45 });
        overDyn.stroke({ color: 0xfef08a, width: 0.12, alpha: 0.8 });
      }

      // 5. 金铆弹墙触发火花爆裂特效
      for (const sp of snap.bumperSparks) {
        const t = Math.max(0, Math.min(1, sp.life / 0.35));
        const r = 0.45 + (1 - t) * 1.4;
        overDyn.circle(sp.x, sp.y, r);
        overDyn.stroke({ color: 0xfde047, width: 0.22 * t + 0.06, alpha: t * 0.92 });
        for (let k = 0; k < 6; k += 1) {
          const a = (k / 6) * Math.PI * 2 + (1 - t) * 0.8;
          overDyn.moveTo(sp.x + Math.cos(a) * (r * 0.45), sp.y + Math.sin(a) * (r * 0.45));
          overDyn.lineTo(sp.x + Math.cos(a) * (r * 1.25), sp.y + Math.sin(a) * (r * 1.25));
          overDyn.stroke({ color: 0xfffbeb, width: 0.14, alpha: t * 0.85 });
        }
      }
    },
  };
}
