import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS } from '../core/constants';
import {
  listMirrorBursts,
  tickMirrorSkillFx,
  type MirrorBurstFx,
} from '../core/mirrorSkillFx';
import { listMirrorWalls } from '../core/mirrorWalls';
import { MIRROR_REFLECT, MIRROR_REFRACT } from '../heroes/mirrorKit';

export type MirrorSkillFxView = {
  /** 地面层：折光彩虹折射底芒、裂镜冰晶冲击盘、镜壁八角鎏金柱座、反照棱镜地面焦痕 */
  under: Container;
  /** 空中层：八角圣晶折光罩、环绕黄金账本晶石、反照棱镜满额贯射光束与碎晶爆、裂镜14刃飞晶、镜壁友军黄金飞翼加速 */
  over: Container;
  sync: (balls: readonly BallBody[], dt: number) => void;
};

const ICE = 0xbae6fd;
const ICE_DEEP = 0x38bdf8;
const PRISM_CYAN = 0x67e8f9;
const PRISM_ROSE = 0xfda4af;
const GOLD = 0xfacc15;
const GOLD_DEEP = 0xd97706;
const GOLD_PALE = 0xfef08a;
const SLATE = 0x1e3a5f;
const WHITE = 0xffffff;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function openArc(g: Graphics, cx: number, cy: number, r: number, a0: number, a1: number): void {
  if (r <= 1e-4) {
    return;
  }
  g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
  g.arc(cx, cy, r, a0, a1);
}

/** 绘制正八边形切面轮廓 */
function traceOctagon(g: Graphics, cx: number, cy: number, r: number, rot = Math.PI / 8): void {
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + rot;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) {
      g.moveTo(px, py);
    } else {
      g.lineTo(px, py);
    }
  }
  g.closePath();
}

/** 绘制菱形切面圣晶碎片 */
function drawCrystalShard(
  g: Graphics,
  cx: number,
  cy: number,
  ang: number,
  len: number,
  halfW: number,
  fillCol: number,
  rimCol: number,
  alpha: number,
): void {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const px = -uy;
  const py = ux;
  g.moveTo(cx + ux * len * 0.58, cy + uy * len * 0.58);
  g.lineTo(cx + px * halfW, cy + py * halfW);
  g.lineTo(cx - ux * len * 0.42, cy - uy * len * 0.42);
  g.lineTo(cx - px * halfW, cy - py * halfW);
  g.closePath();
  g.fill({ color: fillCol, alpha });
  g.stroke({ color: rimCol, width: 0.032, join: 'round', alpha: Math.min(1, alpha * 1.08) });

  // 晶脊高光中线
  g.moveTo(cx - ux * len * 0.3, cy - uy * len * 0.3);
  g.lineTo(cx + ux * len * 0.48, cy + uy * len * 0.48);
  g.stroke({ color: WHITE, width: 0.024, cap: 'round', alpha: alpha * 0.85 });
}

/** 镜卫常驻态：1·折光八角圣晶穹顶 + 环绕黄金账本晶石（对应 Demo 面板 1 与底部蓄账态） */
function paintMirrorUnitStates(
  underGfx: Graphics,
  overGfx: Graphics,
  balls: readonly BallBody[],
  clock: number,
): void {
  for (const ball of balls) {
    if (!ball.inPlay) {
      continue;
    }

    // 1) 1·折光激活期：八角多切面冰晶穹顶 + 后掠七彩棱镜光束
    if (ball.refractRemain > 0) {
      const ratio = clamp01(ball.refractRemain / MIRROR_REFRACT.duration);
      const domeR = BALL_RADIUS * 1.44;
      const backAng = Math.atan2(-ball.facingY, -ball.facingX);

      // 后方七彩折射散射光束（金/玫红/冰青交错，对应 Demo 面板 1 左侧棱镜光）
      const rayCols = [GOLD, PRISM_ROSE, PRISM_CYAN, GOLD_PALE, ICE_DEEP];
      for (let i = 0; i < 5; i += 1) {
        const a = backAng + (i - 2) * 0.28;
        underGfx.moveTo(ball.x + Math.cos(a) * (domeR * 0.7), ball.y + Math.sin(a) * (domeR * 0.7));
        underGfx.lineTo(ball.x + Math.cos(a) * (domeR * 1.62), ball.y + Math.sin(a) * (domeR * 1.62));
        underGfx.stroke({
          color: rayCols[i] ?? GOLD,
          width: 0.14,
          cap: 'round',
          alpha: 0.46 * (0.65 + 0.35 * ratio),
        });
      }

      // 八角圣晶半透明切面护罩
      traceOctagon(overGfx, ball.x, ball.y, domeR, clock * 0.45);
      overGfx.fill({ color: ICE, alpha: 0.22 });
      traceOctagon(overGfx, ball.x, ball.y, domeR, clock * 0.45);
      overGfx.stroke({ color: SLATE, width: 0.09, join: 'round', alpha: 0.85 });
      traceOctagon(overGfx, ball.x, ball.y, domeR, clock * 0.45);
      overGfx.stroke({ color: WHITE, width: 0.048, join: 'round', alpha: 0.96 });

      // 内层切面晶棱连线
      traceOctagon(overGfx, ball.x, ball.y, domeR * 0.72, clock * 0.45 + Math.PI / 8);
      overGfx.stroke({ color: PRISM_CYAN, width: 0.036, join: 'round', alpha: 0.78 });
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + clock * 0.45;
        overGfx.moveTo(ball.x + Math.cos(a) * (domeR * 0.72), ball.y + Math.sin(a) * (domeR * 0.72));
        overGfx.lineTo(ball.x + Math.cos(a) * domeR, ball.y + Math.sin(a) * domeR);
      }
      overGfx.stroke({ color: WHITE, width: 0.032, cap: 'round', alpha: 0.72 });
    }

    // 2) 反照账本晶石：按 mirrorLedger 环绕 1~8 枚黄金棱镜晶石（满额 60 点亮金色日冕环）
    if (ball.mirrorLedger > 0) {
      const full = ball.mirrorLedger >= MIRROR_REFLECT.cap - 1e-4;
      const count = Math.min(8, Math.max(1, Math.ceil(ball.mirrorLedger / 8)));
      const orbitR = BALL_RADIUS * 1.34;
      if (full) {
        underGfx.circle(ball.x, ball.y, orbitR);
        underGfx.stroke({ color: GOLD, width: 0.065, alpha: 0.65 });
      }
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2 - clock * 1.85;
        const sx = ball.x + Math.cos(a) * orbitR;
        const sy = ball.y + Math.sin(a) * orbitR;
        drawCrystalShard(
          overGfx,
          sx,
          sy,
          a + Math.PI / 2,
          full ? 0.38 : 0.3,
          full ? 0.11 : 0.09,
          GOLD_PALE,
          GOLD_DEEP,
          0.95,
        );
      }
    }
  }
}

/** 4·镜壁激活期：两端八角黄金圣晶柱座高光（对应 Demo 面板 4 上下八角金框端柱） */
function paintMirrorWallCapsUnder(underGfx: Graphics): void {
  for (const wall of listMirrorWalls()) {
    for (const [px, py] of [
      [wall.x0, wall.y0],
      [wall.x1, wall.y1],
    ] as const) {
      traceOctagon(underGfx, px, py, wall.halfWidth * 1.65);
      underGfx.fill({ color: GOLD_PALE, alpha: 0.85 });
      underGfx.stroke({ color: GOLD_DEEP, width: 0.052, join: 'round', alpha: 0.94 });
      traceOctagon(underGfx, px, py, wall.halfWidth * 0.95);
      underGfx.fill({ color: ICE, alpha: 0.95 });
    }
  }
}

/** 瞬态爆发渲染（地面层） */
function paintBurstUnder(g: Graphics, burst: MirrorBurstFx): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.05));

  if (burst.kind === 'shatterBurst') {
    // 3·裂镜：2.2 格冰青冲击底盘与内聚金账涡流
    const r = burst.radius * (0.45 + 0.58 * Math.pow(prog, 0.6));
    g.circle(burst.x, burst.y, r);
    g.fill({ color: PRISM_CYAN, alpha: 0.18 * fade });
    g.circle(burst.x, burst.y, r);
    g.stroke({ color: ICE_DEEP, width: 0.14 * fade + 0.03, alpha: 0.82 * fade });
    return;
  }

  if (burst.kind === 'reflectBeam') {
    const power = clamp01(burst.spent / Math.max(1, burst.cap));
    const w = (0.42 + 0.52 * power) * fade;
    g.moveTo(burst.x0, burst.y0);
    g.lineTo(burst.x1, burst.y1);
    g.stroke({ color: GOLD, width: w * 1.75, cap: 'round', alpha: 0.28 * fade });
    return;
  }

  if (burst.kind === 'wallConjure') {
    // 4·镜壁展开：施法者与镜壁之间的扇形冰晶折射弧面（对应 Demo 面板 4 骑士身前冰晶弧盾）
    const midX = (burst.x0 + burst.x1) * 0.5;
    const midY = (burst.y0 + burst.y1) * 0.5;
    const ang = Math.atan2(midY - burst.cy, midX - burst.cx);
    openArc(g, burst.cx, burst.cy, 0.85 + 0.45 * prog, ang - 0.88, ang + 0.88);
    g.stroke({ color: ICE, width: 0.32 * fade + 0.04, cap: 'round', alpha: 0.52 * fade });
    openArc(g, burst.cx, burst.cy, 0.95 + 0.45 * prog, ang - 0.88, ang + 0.88);
    g.stroke({ color: WHITE, width: 0.09 * fade + 0.02, cap: 'round', alpha: 0.92 * fade });
  }
}

/** 瞬态爆发渲染（空中层） */
function paintBurstOver(g: Graphics, burst: MirrorBurstFx): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.15));

  if (burst.kind === 'refractOpen') {
    const r = BALL_RADIUS * (1.18 + 0.55 * prog);
    traceOctagon(g, burst.x, burst.y, r);
    g.stroke({ color: GOLD_PALE, width: 0.12 * fade + 0.02, join: 'round', alpha: 0.94 * fade });
    return;
  }

  if (burst.kind === 'refractAbsorb') {
    // 1·折光受击入账：八芒棱镜弹反闪星 + 入账黄金晶石光斑
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + prog * 0.4;
      const len = (i % 2 === 0 ? 0.88 : 0.52) * (0.45 + 0.6 * prog);
      g.moveTo(burst.x + Math.cos(a) * (BALL_RADIUS * 0.85), burst.y + Math.sin(a) * (BALL_RADIUS * 0.85));
      g.lineTo(burst.x + Math.cos(a) * (BALL_RADIUS * 0.85 + len), burst.y + Math.sin(a) * (BALL_RADIUS * 0.85 + len));
    }
    g.stroke({ color: GOLD_PALE, width: 0.09 * fade + 0.02, cap: 'round', alpha: 0.96 * fade });
    return;
  }

  if (burst.kind === 'reflectBeam') {
    // 2·反照：八角圣镜透镜 + 棱镜金白聚焦激光束 + 命中冰金碎晶大爆破（对应 Demo 面板 2 与底部满额贯射）
    const power = clamp01(burst.spent / Math.max(1, burst.cap));
    const dx = burst.x1 - burst.x0;
    const dy = burst.y1 - burst.y0;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;
    const lensX = burst.x0 + ux * (BALL_RADIUS * 0.95);
    const lensY = burst.y0 + uy * (BALL_RADIUS * 0.95);

    // 身前八角圣镜聚焦透镜
    const lensR = (0.58 + 0.22 * power) * (0.78 + 0.22 * fade);
    traceOctagon(g, lensX, lensY, lensR);
    g.fill({ color: ICE, alpha: 0.9 * fade });
    g.stroke({ color: GOLD, width: 0.09 * fade + 0.025, join: 'round', alpha: 0.98 * fade });

    // 外层七彩金青棱镜光束 + 中央炽白激光核
    const beamW = (0.36 + 0.48 * power) * fade + 0.06;
    g.moveTo(lensX + px * 0.16, lensY + py * 0.16);
    g.lineTo(burst.x1 + px * 0.22, burst.y1 + py * 0.22);
    g.stroke({ color: PRISM_ROSE, width: beamW * 0.72, cap: 'round', alpha: 0.68 * fade });

    g.moveTo(lensX - px * 0.16, lensY - py * 0.16);
    g.lineTo(burst.x1 - px * 0.22, burst.y1 - py * 0.22);
    g.stroke({ color: PRISM_CYAN, width: beamW * 0.72, cap: 'round', alpha: 0.78 * fade });

    g.moveTo(lensX, lensY);
    g.lineTo(burst.x1, burst.y1);
    g.stroke({ color: GOLD, width: beamW * 1.32, cap: 'round', alpha: 0.95 * fade });

    g.moveTo(lensX, lensY);
    g.lineTo(burst.x1, burst.y1);
    g.stroke({ color: WHITE, width: beamW * 0.54, cap: 'round', alpha: 0.99 * fade });

    // 命中端：巨型棱镜星芒 + 放射飞溅冰晶与黄金碎镜棱刺
    const baseAng = Math.atan2(uy, ux);
    const shardCount = power >= 0.75 ? 14 : 10;
    for (let i = 0; i < shardCount; i += 1) {
      const spread = ((i / (shardCount - 1)) - 0.5) * 2.6;
      const a = baseAng + spread;
      const d = (0.55 + 1.15 * Math.pow(prog, 0.55)) * (i % 2 === 0 ? 1.18 : 0.84) * (0.88 + 0.35 * power);
      drawCrystalShard(
        g,
        burst.x1 + Math.cos(a) * d,
        burst.y1 + Math.sin(a) * d,
        a,
        (0.85 + 0.38 * power) * fade + 0.18,
        0.19 * fade + 0.04,
        i % 2 === 0 ? ICE : GOLD_PALE,
        i % 2 === 0 ? SLATE : GOLD_DEEP,
        0.98 * fade,
      );
    }
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + prog * 0.3;
      const rLen = (i % 2 === 0 ? 1.25 : 0.72) * (0.7 + 0.45 * power) * fade;
      g.moveTo(burst.x1, burst.y1);
      g.lineTo(burst.x1 + Math.cos(a) * rLen, burst.y1 + Math.sin(a) * rLen);
    }
    g.stroke({ color: WHITE, width: 0.12 * fade + 0.03, cap: 'round', alpha: 0.98 * fade });
    g.circle(burst.x1, burst.y1, (0.52 + 0.32 * power) * fade);
    g.fill({ color: GOLD_PALE, alpha: 0.95 * fade });
    g.circle(burst.x1, burst.y1, (0.32 + 0.2 * power) * fade);
    g.fill({ color: WHITE, alpha: 0.99 * fade });
    return;
  }

  if (burst.kind === 'shatterBurst') {
    // 3·裂镜：14 枚巨型放射冰蓝长镜刃与黄金入账晶刺齐爆（100% 对应 Demo 面板 3）
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      g.moveTo(burst.x, burst.y);
      g.lineTo(burst.x + Math.cos(a) * (burst.radius * 0.92), burst.y + Math.sin(a) * (burst.radius * 0.92));
    }
    g.stroke({ color: WHITE, width: 0.1 * fade + 0.02, cap: 'round', alpha: 0.85 * fade });

    const shards = 14;
    for (let i = 0; i < shards; i += 1) {
      const a = (i / shards) * Math.PI * 2 + 0.12;
      const isGold = i % 3 === 0;
      const travel = burst.radius * (0.44 + 0.56 * Math.pow(prog, 0.55)) * (isGold ? 0.82 : 1.0);
      drawCrystalShard(
        g,
        burst.x + Math.cos(a) * travel,
        burst.y + Math.sin(a) * travel,
        a,
        (isGold ? 0.82 : 1.18) * fade + 0.2,
        (isGold ? 0.18 : 0.23) * fade + 0.04,
        isGold ? GOLD_PALE : ICE,
        isGold ? GOLD_DEEP : SLATE,
        0.98 * fade,
      );
    }
    for (const v of burst.victims) {
      g.circle(v.x, v.y, 0.45 + 0.4 * prog);
      g.stroke({ color: PRISM_CYAN, width: 0.12 * fade + 0.025, alpha: 0.95 * fade });
    }
    return;
  }

  if (burst.kind === 'wallBounce') {
    // 4·镜壁碰撞：友军触发黄金飞翼推进加速 vs 敌军冰蓝镜面折返闪星（100% 对应 Demo 面板 4）
    const ang = Math.atan2(burst.ny, burst.nx);
    if (burst.isAlly) {
      const ux = burst.nx;
      const uy = burst.ny;
      const px = -uy;
      const py = ux;
      const cx = burst.x + ux * (0.45 + 0.55 * prog);
      const cy = burst.y + uy * (0.45 + 0.55 * prog);

      // 双侧黄金飞翼羽片与推进疾风线
      for (const side of [-1, 1] as const) {
        g.moveTo(cx + ux * 0.25, cy + uy * 0.25);
        g.lineTo(cx - ux * 0.42 + px * side * 1.05, cy - uy * 0.42 + py * side * 1.05);
        g.lineTo(cx - ux * 0.98 + px * side * 0.42, cy - uy * 0.98 + py * side * 0.42);
        g.closePath();
        g.fill({ color: GOLD_PALE, alpha: 0.96 * fade });
        g.stroke({ color: GOLD_DEEP, width: 0.06, join: 'round', alpha: 0.98 * fade });

        g.moveTo(cx - ux * 0.15 + px * side * 0.55, cy - uy * 0.15 + py * side * 0.55);
        g.lineTo(cx - ux * 1.35 + px * side * 0.55, cy - uy * 1.35 + py * side * 0.55);
        g.stroke({ color: GOLD, width: 0.08 * fade + 0.02, cap: 'round', alpha: 0.88 * fade });
      }
      openArc(g, burst.x, burst.y, 0.65 + 0.65 * prog, ang - 1.0, ang + 1.0);
      g.stroke({ color: GOLD, width: 0.16 * fade + 0.03, cap: 'round', alpha: 0.96 * fade });
    } else {
      for (let i = -2; i <= 2; i += 1) {
        const a = ang + i * 0.38;
        const len = (i === 0 ? 1.05 : 0.72) * (0.45 + 0.55 * prog);
        g.moveTo(burst.x, burst.y);
        g.lineTo(burst.x + Math.cos(a) * len, burst.y + Math.sin(a) * len);
      }
      g.stroke({ color: GOLD_PALE, width: 0.11 * fade + 0.025, cap: 'round', alpha: 0.96 * fade });
    }
    return;
  }

  if (burst.kind === 'ultPrism') {
    // 5·圣镜棱光：巨型八角圣晶穹域 + 多目标金白七彩贯射激光
    const r = burst.auraRadius * (0.45 + 0.55 * Math.sin(prog * Math.PI * 0.5));
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8 + prog * 0.35;
      const px = burst.x + Math.cos(a) * r;
      const py = burst.y + Math.sin(a) * r;
      if (i === 0) {
        g.moveTo(px, py);
      } else {
        g.lineTo(px, py);
      }
    }
    g.closePath();
    g.fill({ color: PRISM_CYAN, alpha: 0.18 * fade });
    g.stroke({ color: GOLD, width: 0.18 * fade + 0.03, join: 'round', alpha: 0.95 * fade });

    for (const target of burst.beams) {
      g.moveTo(burst.x, burst.y);
      g.lineTo(target.x, target.y);
      g.stroke({ color: PRISM_CYAN, width: 0.34 * fade + 0.05, cap: 'round', alpha: 0.72 * fade });
      g.moveTo(burst.x, burst.y);
      g.lineTo(target.x, target.y);
      g.stroke({ color: GOLD, width: 0.2 * fade + 0.03, cap: 'round', alpha: 0.94 * fade });
      g.moveTo(burst.x, burst.y);
      g.lineTo(target.x, target.y);
      g.stroke({ color: 0xffffff, width: 0.09 * fade + 0.02, cap: 'round', alpha: 0.98 * fade });
      g.circle(target.x, target.y, 0.5 + 0.55 * prog);
      g.stroke({ color: GOLD_PALE, width: 0.13 * fade + 0.02, alpha: 0.95 * fade });
    }
  }
}

export function createMirrorSkillFxView(): MirrorSkillFxView {
  const under = new Container();
  const over = new Container();
  const underGfx = new Graphics();
  const overGfx = new Graphics();
  under.addChild(underGfx);
  over.addChild(overGfx);
  let clock = 0;

  const sync = (balls: readonly BallBody[], dt: number): void => {
    const step = Math.max(0, dt);
    clock += step;
    tickMirrorSkillFx(step);
    underGfx.clear();
    overGfx.clear();

    paintMirrorWallCapsUnder(underGfx);
    paintMirrorUnitStates(underGfx, overGfx, balls, clock);

    for (const burst of listMirrorBursts()) {
      paintBurstUnder(underGfx, burst);
      paintBurstOver(overGfx, burst);
    }
  };

  return { under, over, sync };
}
