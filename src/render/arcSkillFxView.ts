import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS } from '../core/constants';
import {
  listArcActiveFx,
  listArcBursts,
  spawnPhaseEcho,
  tickArcSkillFx,
  type ArcActiveFx,
  type ArcBurstFx,
} from '../core/arcSkillFx';

export type ArcSkillFxView = {
  /** 地面层：虚影三阶幻象残影与丝带风痕、侧闪起点幻影残羽、破印底环 */
  under: Container;
  /** 空中层：侧闪曲弧雷光与背袭双新月斩、掠刃双翼巨型风镰与亮青斩击、回印四芒雷星印与雷响大爆破 */
  over: Container;
  sync: (balls: readonly BallBody[], dt: number) => void;
};

const SKY = 0x38bdf8;
const SKY_BRIGHT = 0x7dd3fc;
const CYAN_GHOST = 0x5eead4;
const SILVER = 0xe2f1f8;
const GOLD = 0xfacc15;
const GOLD_PALE = 0xfef08a;
const NAVY_DARK = 0x172554;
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

/** 绘制四芒金青雷响十字星印（用于 3·回印 持续标记与雷响破印核心） */
function drawFourPointMark(
  g: Graphics,
  cx: number,
  cy: number,
  radius: number,
  rot: number,
  alpha: number,
): void {
  // 外层金色四翼菱星
  for (let i = 0; i < 4; i += 1) {
    const a = rot + (i / 4) * Math.PI * 2;
    const na = a + Math.PI / 4;
    const tipX = cx + Math.cos(a) * radius;
    const tipY = cy + Math.sin(a) * radius;
    const waistX = cx + Math.cos(na) * (radius * 0.28);
    const waistY = cy + Math.sin(na) * (radius * 0.28);
    if (i === 0) {
      g.moveTo(tipX, tipY);
    } else {
      g.lineTo(tipX, tipY);
    }
    g.lineTo(waistX, waistY);
  }
  g.closePath();
  g.fill({ color: GOLD, alpha: alpha * 0.92 });
  g.stroke({ color: NAVY_DARK, width: 0.045, join: 'round', alpha });

  // 内层苍蓝亮核十字星
  const inR = radius * 0.68;
  for (let i = 0; i < 4; i += 1) {
    const a = rot + (i / 4) * Math.PI * 2;
    const na = a + Math.PI / 4;
    const tipX = cx + Math.cos(a) * inR;
    const tipY = cy + Math.sin(a) * inR;
    const waistX = cx + Math.cos(na) * (inR * 0.24);
    const waistY = cy + Math.sin(na) * (inR * 0.24);
    if (i === 0) {
      g.moveTo(tipX, tipY);
    } else {
      g.lineTo(tipX, tipY);
    }
    g.lineTo(waistX, waistY);
  }
  g.closePath();
  g.fill({ color: SKY_BRIGHT, alpha });
}

/** 2·掠刃武装态：战马两侧弧形巨型银青风镰刃 + 枪杆金雷电芒（对应 Demo 面板 2） */
function paintGrazeBladesOver(overGfx: Graphics, ball: BallBody, clock: number): void {
  const ang = Math.atan2(ball.facingY, ball.facingX);
  const pulse = Math.sin(clock * 12 + ball.id) * 0.05;
  const r = BALL_RADIUS * (1.28 + pulse);

  for (const side of [-1, 1] as const) {
    const a0 = ang + side * 0.42;
    const a1 = ang + side * 2.18;
    const startA = Math.min(a0, a1);
    const endA = Math.max(a0, a1);
    openArc(overGfx, ball.x, ball.y, r, startA, endA);
    overGfx.stroke({ color: SKY, width: 0.19, cap: 'round', alpha: 0.72 });
    openArc(overGfx, ball.x, ball.y, r, startA + 0.06, endA - 0.06);
    overGfx.stroke({ color: WHITE, width: 0.068, cap: 'round', alpha: 0.94 });
  }

  // 骑枪金青缠绕电弧
  const ux = ball.facingX;
  const uy = ball.facingY;
  const px = -uy;
  const py = ux;
  overGfx.moveTo(ball.x + ux * 0.35, ball.y + uy * 0.35);
  for (let s = 1; s <= 4; s += 1) {
    const t = s / 4;
    const off = (s % 2 === 0 ? 1 : -1) * 0.14 * Math.sin(clock * 22 + s);
    overGfx.lineTo(
      ball.x + ux * (0.35 + 1.05 * t) + px * off,
      ball.y + uy * (0.35 + 1.05 * t) + py * off,
    );
  }
  overGfx.stroke({ color: GOLD_PALE, width: 0.055, cap: 'round', alpha: 0.9 });
}

/** 4·虚影穿行态：自身灵体青芒轮廓 + 自动播撒三阶渐隐幻影与丝带风痕（对应 Demo 面板 4） */
function paintPhaseMirage(underGfx: Graphics, overGfx: Graphics, ball: BallBody, clock: number): void {
  const speed = Math.hypot(ball.vx, ball.vy);
  const dirX = speed > 0.25 ? ball.vx / speed : ball.facingX;
  const dirY = speed > 0.25 ? ball.vy / speed : ball.facingY;
  const px = -dirY;
  const py = dirX;

  if (speed > 0.4) {
    spawnPhaseEcho(ball.id, ball.x - dirX * 0.35, ball.y - dirY * 0.35, dirX, dirY);
  }

  // 身后交织灵体丝带风流
  for (const side of [-1, 1] as const) {
    const wave = Math.sin(clock * 14 + side) * 0.22;
    const x0 = ball.x + px * side * (BALL_RADIUS * 0.55);
    const y0 = ball.y + py * side * (BALL_RADIUS * 0.55);
    const x1 = ball.x - dirX * 2.3 + px * (side * 0.15 + wave);
    const y1 = ball.y - dirY * 2.3 + py * (side * 0.15 + wave);
    underGfx.moveTo(x0, y0);
    underGfx.quadraticCurveTo(
      ball.x - dirX * 1.1 + px * (side * 0.65 - wave),
      ball.y - dirY * 1.1 + py * (side * 0.65 - wave),
      x1,
      y1,
    );
    underGfx.stroke({ color: CYAN_GHOST, width: 0.11, cap: 'round', alpha: 0.56 });
  }

  // 自身半透明灵体青辉护罩
  overGfx.circle(ball.x, ball.y, BALL_RADIUS * 1.06);
  overGfx.fill({ color: CYAN_GHOST, alpha: 0.24 });
  overGfx.stroke({ color: SKY_BRIGHT, width: 0.085, alpha: 0.88 });
}

/** 3·回印持续态：敌军身上旋转的四芒金青雷星印（对应 Demo 面板 3） */
function paintEchoMarksOver(overGfx: Graphics, balls: readonly BallBody[], clock: number): void {
  for (const ball of balls) {
    if (!ball.inPlay || ball.echoMarkRemain <= 0) {
      continue;
    }
    const rot = clock * 1.8 + Math.PI / 4;
    drawFourPointMark(overGfx, ball.x, ball.y, BALL_RADIUS * 0.96, rot, 0.94);
  }
}

/** 施法者前摇渲染 */
function paintActiveFx(overGfx: Graphics, fx: ArcActiveFx, balls: readonly BallBody[]): void {
  const caster = balls.find((b) => b.id === fx.ballId);
  if (!caster || !caster.inPlay) {
    return;
  }
  const prog = 1 - clamp01(fx.remain / Math.max(fx.total, 1e-6));
  overGfx.circle(caster.x, caster.y, BALL_RADIUS * (1.28 - 0.22 * prog));
  overGfx.stroke({ color: SKY_BRIGHT, width: 0.075, alpha: 0.86 });

  if (fx.slot === 1 && fx.targetId != null) {
    const target = balls.find((b) => b.id === fx.targetId);
    if (target && target.inPlay) {
      overGfx.circle(target.x, target.y, BALL_RADIUS * 1.12);
      overGfx.stroke({ color: GOLD_PALE, width: 0.065, alpha: 0.84 });
    }
  }
}

/** 瞬态爆发渲染（地面层） */
function paintBurstUnder(g: Graphics, burst: ArcBurstFx): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.0));

  if (burst.kind === 'phaseEcho') {
    // 虚影三阶青透骑士幻象残影
    const px = -burst.dirY;
    const py = burst.dirX;
    g.circle(burst.x, burst.y, BALL_RADIUS * (0.94 - 0.14 * prog));
    g.fill({ color: CYAN_GHOST, alpha: 0.34 * fade });
    g.stroke({ color: SKY_BRIGHT, width: 0.06, alpha: 0.62 * fade });
    // 双翼幻影轮廓
    for (const side of [-1, 1] as const) {
      g.moveTo(burst.x + px * side * 0.45, burst.y + py * side * 0.45);
      g.lineTo(
        burst.x - burst.dirX * 0.75 + px * side * 0.85,
        burst.y - burst.dirY * 0.75 + py * side * 0.85,
      );
      g.stroke({ color: SILVER, width: 0.08, cap: 'round', alpha: 0.55 * fade });
    }
    return;
  }

  if (burst.kind === 'sidestepBlink') {
    // 1·侧闪原地青蓝残像与 5 枚飘散银羽（对应 Demo 面板 1 左侧残像）
    g.circle(burst.x0, burst.y0, BALL_RADIUS * (0.96 + 0.12 * prog));
    g.fill({ color: CYAN_GHOST, alpha: 0.38 * fade });
    g.stroke({ color: SKY_BRIGHT, width: 0.085, alpha: 0.82 * fade });

    for (let i = 0; i < 5; i += 1) {
      const a = Math.atan2(-burst.faceY, -burst.faceX) + (i - 2) * 0.48;
      const dist = (0.65 + (i % 2) * 0.35) * (0.55 + 0.55 * prog);
      const fx = burst.x0 + Math.cos(a) * dist;
      const fy = burst.y0 + Math.sin(a) * dist;
      g.moveTo(fx - Math.cos(a) * 0.22, fy - Math.sin(a) * 0.22);
      g.lineTo(fx + Math.cos(a) * 0.22, fy + Math.sin(a) * 0.22);
    }
    g.stroke({ color: WHITE, width: 0.095 * fade + 0.02, cap: 'round', alpha: 0.92 * fade });
  }
}

/** 瞬态爆发渲染（空中层） */
function paintBurstOver(g: Graphics, burst: ArcBurstFx, clock: number): void {
  const prog = 1 - clamp01(burst.remain / Math.max(burst.life, 1e-6));
  const fade = clamp01(1 - Math.pow(prog, 2.15));

  if (burst.kind === 'sidestepBlink') {
    // 1·侧闪：绕侧曲弧闪电路径 + 敌背双层银金新月破风斩（100% 对应 Demo 面板 1）
    const dx = burst.x1 - burst.x0;
    const dy = burst.y1 - burst.y0;
    const dist = Math.hypot(dx, dy) || 1;
    const px = -dy / dist;
    const py = dx / dist;
    const steps = 7;

    g.moveTo(burst.x0, burst.y0);
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const bow = Math.sin(t * Math.PI) * 0.95;
      const jag = (i % 2 === 0 ? 1 : -1) * 0.16;
      g.lineTo(burst.x0 + dx * t + px * (bow + jag), burst.y0 + dy * t + py * (bow + jag));
    }
    g.lineTo(burst.x1, burst.y1);
    g.stroke({ color: SKY_BRIGHT, width: 0.16 * fade + 0.03, cap: 'round', join: 'round', alpha: 0.94 * fade });

    g.moveTo(burst.x0, burst.y0);
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const bow = Math.sin(t * Math.PI) * 0.95;
      const jag = (i % 2 === 0 ? 1 : -1) * 0.16;
      g.lineTo(burst.x0 + dx * t + px * (bow + jag), burst.y0 + dy * t + py * (bow + jag));
    }
    g.lineTo(burst.x1, burst.y1);
    g.stroke({ color: WHITE, width: 0.06 * fade + 0.015, cap: 'round', join: 'round', alpha: 0.96 * fade });

    // 落地敌背双层新月斩
    const ang = Math.atan2(burst.faceY, burst.faceX);
    const slashCx = burst.x1 + burst.faceX * 0.35;
    const slashCy = burst.y1 + burst.faceY * 0.35;
    openArc(g, slashCx, slashCy, BALL_RADIUS * (0.95 + 0.55 * prog), ang - 1.05, ang + 1.05);
    g.stroke({ color: GOLD_PALE, width: 0.2 * fade + 0.04, cap: 'round', alpha: 0.95 * fade });
    openArc(g, slashCx, slashCy, BALL_RADIUS * (0.76 + 0.48 * prog), ang - 0.85, ang + 0.85);
    g.stroke({ color: WHITE, width: 0.095 * fade + 0.02, cap: 'round', alpha: 0.96 * fade });
    return;
  }

  if (burst.kind === 'grazeArm') {
    g.circle(burst.x, burst.y, BALL_RADIUS * (0.95 + 0.55 * prog));
    g.stroke({ color: SKY_BRIGHT, width: 0.12 * fade + 0.02, alpha: 0.9 * fade });
    return;
  }

  if (burst.kind === 'grazeSlash') {
    // 2·掠刃触发 +6 额外斩伤：亮青白核新月斩弧（对应 Demo 面板 2 右侧斩击）
    const mx = (burst.x0 + burst.x1) * 0.5;
    const my = (burst.y0 + burst.y1) * 0.5;
    const ang = Math.atan2(burst.y1 - burst.y0, burst.x1 - burst.x0);
    const r = BALL_RADIUS * (0.85 + 0.72 * prog);
    openArc(g, mx, my, r, ang - 1.08, ang + 1.08);
    g.stroke({ color: SKY, width: 0.28 * fade + 0.05, cap: 'round', alpha: 0.92 * fade });
    openArc(g, mx, my, r, ang - 0.88, ang + 0.88);
    g.stroke({ color: WHITE, width: 0.12 * fade + 0.03, cap: 'round', alpha: 0.98 * fade });
    return;
  }

  if (burst.kind === 'markCast') {
    // 3·回印施加：天青弯弧落印流光（对应 Demo 面板 3）
    const dx = burst.x1 - burst.x0;
    const dy = burst.y1 - burst.y0;
    const cx = (burst.x0 + burst.x1) * 0.5 + dy * 0.35;
    const cy = (burst.y0 + burst.y1) * 0.5 - dx * 0.35;
    g.moveTo(burst.x0, burst.y0);
    g.quadraticCurveTo(cx, cy, burst.x1, burst.y1);
    g.stroke({ color: SKY_BRIGHT, width: 0.15 * fade + 0.03, cap: 'round', alpha: 0.94 * fade });
    drawFourPointMark(g, burst.x1, burst.y1, BALL_RADIUS * (1.22 - 0.22 * prog), Math.PI / 4, 0.96 * fade);
    return;
  }

  if (burst.kind === 'phaseExitRam') {
    const ang = Math.atan2(burst.dirY, burst.dirX);
    openArc(g, burst.x, burst.y, BALL_RADIUS * (0.95 + 0.85 * prog), ang - 0.95, ang + 0.95);
    g.stroke({ color: CYAN_GHOST, width: 0.18 * fade + 0.03, cap: 'round', alpha: 0.92 * fade });
    return;
  }

  if (burst.kind === 'echoDetonate') {
    // 回印×掠刃·雷响破印（+14 爆印）：巨型四芒金青十字星 + 放射黄雷 + 亮青符文震波环（100% 对应 Demo 底部通栏）
    const waveR = BALL_RADIUS * (1.1 + 1.95 * Math.pow(prog, 0.65));
    g.circle(burst.x, burst.y, waveR);
    g.stroke({ color: SKY_BRIGHT, width: 0.28 * fade + 0.05, alpha: 0.9 * fade });
    g.circle(burst.x, burst.y, waveR);
    g.stroke({ color: WHITE, width: 0.09 * fade + 0.02, alpha: 0.96 * fade });

    // 8 道放射金雷折线
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const reach = waveR * 1.08;
      const mx = burst.x + Math.cos(a + 0.12) * (reach * 0.52);
      const my = burst.y + Math.sin(a + 0.12) * (reach * 0.52);
      g.moveTo(burst.x, burst.y);
      g.lineTo(mx, my);
      g.lineTo(burst.x + Math.cos(a) * reach, burst.y + Math.sin(a) * reach);
    }
    g.stroke({ color: GOLD, width: 0.11 * fade + 0.025, cap: 'round', join: 'round', alpha: 0.95 * fade });

    drawFourPointMark(
      g,
      burst.x,
      burst.y,
      BALL_RADIUS * (1.45 + 0.55 * prog),
      Math.PI / 4 + clock * 0.2,
      0.98 * fade,
    );
    g.circle(burst.x, burst.y, 0.34 * fade + 0.06);
    g.fill({ color: WHITE, alpha: 0.98 * fade });
    return;
  }

  if (burst.kind === 'ultBolt') {
    // 5·千雷穿影：天青金雷锯齿折返链 + 目标十字雷闪
    const dx = burst.x1 - burst.x0;
    const dy = burst.y1 - burst.y0;
    const len = Math.hypot(dx, dy);
    const px = len > 1e-5 ? -dy / len : 0;
    const py = len > 1e-5 ? dx / len : 1;
    const segs = 5;
    const drawZig = (): void => {
      g.moveTo(burst.x0, burst.y0);
      for (let i = 1; i < segs; i += 1) {
        const t = i / segs;
        const side = (i + burst.strikeIndex) % 2 === 0 ? 1 : -1;
        const off = side * Math.min(0.45, len * 0.12);
        g.lineTo(burst.x0 + dx * t + px * off, burst.y0 + dy * t + py * off);
      }
      g.lineTo(burst.x1, burst.y1);
    };
    drawZig();
    g.stroke({ color: GOLD, width: 0.24 * fade + 0.04, cap: 'round', join: 'round', alpha: 0.9 * fade });
    drawZig();
    g.stroke({ color: WHITE, width: 0.1 * fade + 0.02, cap: 'round', join: 'round', alpha: 0.98 * fade });
    drawFourPointMark(
      g,
      burst.x1,
      burst.y1,
      BALL_RADIUS * (1.1 + 0.45 * prog),
      Math.PI / 4 + burst.strikeIndex * 0.45,
      0.96 * fade,
    );
  }
}

export function createArcSkillFxView(): ArcSkillFxView {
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
    tickArcSkillFx(step);
    underGfx.clear();
    overGfx.clear();

    // 2·掠刃双风镰 & 4·虚影灵体三残影
    for (const ball of balls) {
      if (!ball.inPlay) {
        continue;
      }
      if (ball.grazeRemain > 0) {
        paintGrazeBladesOver(overGfx, ball, clock);
      }
      if (ball.phaseRemain > 0) {
        paintPhaseMirage(underGfx, overGfx, ball, clock);
      }
    }

    // 3·回印持续四芒雷星标记
    paintEchoMarksOver(overGfx, balls, clock);

    // 施法者前摇
    for (const fx of listArcActiveFx()) {
      paintActiveFx(overGfx, fx, balls);
    }

    // 所有瞬态爆发
    for (const burst of listArcBursts()) {
      paintBurstUnder(underGfx, burst);
      paintBurstOver(overGfx, burst, clock);
    }
  };

  return { under, over, sync };
}
