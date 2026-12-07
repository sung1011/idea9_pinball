import { Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS } from '../core/constants';
import { getStake } from '../core/ropeStakes';
import { aimDirOf, type AimHint, type WindupInfo } from '../core/skillCaster';
import { arcAimShape } from '../heroes/arcKit';
import { chainAimShape } from '../heroes/chainKit';
import { hookAimShape } from '../heroes/hookKit';
import { nailAimShape } from '../heroes/nailKit';
import { ringAimShape } from '../heroes/ringKit';
import { mirrorAimShape } from '../heroes/mirrorKit';
import { WELL_BLAST, wellAimShape } from '../heroes/wellKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';

const ARROW_LEN = 2.15;
const HOOK_COLOR = 0x7ee8ff;
const RING_COLOR = 0xa78bfa;
const CHAIN_COLOR = 0x86efac;
const NAIL_COLOR = 0xf4bf6a;
const ARC_COLOR = 0x7dd3fc;
const WELL_COLOR = 0xf59e0b;
const MIRROR_COLOR = 0xa5d8ff;

function openArc(g: Graphics, cx: number, cy: number, r: number, a0: number, a1: number): void {
  g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
  g.arc(cx, cy, r, a0, a1);
}

function drawCone(
  g: Graphics,
  fx: number,
  fy: number,
  half: number,
  radius: number,
  color: number,
  alpha: number,
): void {
  const ang = Math.atan2(fy, fx);
  g.moveTo(0, 0);
  g.arc(0, 0, radius, ang - half, ang + half);
  g.closePath();
  g.fill({ color, alpha: alpha * 0.78 });

  // 扇形外弧高亮描边（对应 Demo 1 瞄准扇金青双层弧线）
  openArc(g, 0, 0, radius, ang - half, ang + half);
  g.stroke({ color: 0xf0c94a, width: 0.065, alpha: Math.min(0.92, alpha * 2.4) });

  // 两侧收束边线
  const ax = Math.cos(ang - half) * radius;
  const ay = Math.sin(ang - half) * radius;
  const bx = Math.cos(ang + half) * radius;
  const by = Math.sin(ang + half) * radius;
  g.moveTo(0, 0);
  g.lineTo(ax, ay);
  g.moveTo(0, 0);
  g.lineTo(bx, by);
  g.stroke({ color, width: 0.045, alpha: Math.min(0.75, alpha * 1.9) });
}

function drawCircle(
  g: Graphics,
  ox: number,
  oy: number,
  radius: number,
  color: number,
  alpha: number,
): void {
  g.circle(ox, oy, radius);
  g.fill({ color, alpha: alpha * 0.72 });
  g.circle(ox, oy, radius);
  g.stroke({ color: 0xf0c94a, width: 0.06, alpha: Math.min(0.88, alpha + 0.35) });
  g.circle(ox, oy, radius * 0.92);
  g.stroke({ color, width: 0.04, alpha: Math.min(0.7, alpha + 0.2) });
}

function drawAimArrow(g: Graphics, fx: number, fy: number, color: number, len = ARROW_LEN): void {
  const tipX = fx * len;
  const tipY = fy * len;
  g.moveTo(fx * BALL_RADIUS * 1.1, fy * BALL_RADIUS * 1.1);
  g.lineTo(tipX, tipY);
  g.stroke({ color, width: 0.08, cap: 'round', alpha: 0.95 });

  const px = -fy;
  const py = fx;
  g.moveTo(tipX, tipY);
  g.lineTo(tipX - fx * 0.28 + px * 0.12, tipY - fy * 0.28 + py * 0.12);
  g.lineTo(tipX - fx * 0.28 - px * 0.12, tipY - fy * 0.28 - py * 0.12);
  g.closePath();
  g.fill({ color, alpha: 0.95 });
}

export type AimPreview = {
  root: Graphics;
  sync: (
    player: BallBody,
    aimingSlot: number,
    sample: ActionSample,
    windup?: WindupInfo | null,
    aimHint?: AimHint | null,
  ) => void;
};

/** 技能瞄准时画扇形或落点圆；矛尖由 ballView 持续指示 targetDir。 */
export function createAimPreview(): AimPreview {
  const root = new Graphics();

  const sync = (
    player: BallBody,
    aimingSlot: number,
    sample: ActionSample,
    windup?: WindupInfo | null,
    _aimHint?: unknown,
  ): void => {
    root.clear();
    root.position.set(player.x, player.y);
    if (!player.inPlay) {
      return;
    }
    const aiming = aimingSlot !== 0;
    const casting = !!windup;
    if (!aiming && !casting) {
      return;
    }
    const fx = sample.hasAim ? sample.aimX : player.facingX;
    const fy = sample.hasAim ? sample.aimY : player.facingY;
    const slot = (aiming ? aimingSlot : windup?.slot ?? 0) as SkillSlot | 0;
    if (!slot) {
      return;
    }
    const ring = player.hero === 'ring';
    const chain = player.hero === 'chain';
    const nail = player.hero === 'nail';
    const arc = player.hero === 'arc';
    const well = player.hero === 'well';
    const mirror = player.hero === 'mirror';
    const color = ring
      ? RING_COLOR
      : chain
        ? CHAIN_COLOR
        : nail
          ? NAIL_COLOR
          : arc
            ? ARC_COLOR
            : well
              ? WELL_COLOR
              : mirror
                ? MIRROR_COLOR
                : HOOK_COLOR;
    const alpha = casting ? 0.16 : 0.28;
    if (ring) {
      const shape = ringAimShape(
        slot,
        player,
        sample.pointerX,
        sample.pointerY,
        sample.hasPointer,
        windup?.markX,
        windup?.markY,
      );
      if (shape?.kind === 'circle') {
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, color, alpha);
      } else if (shape?.kind === 'cone') {
        drawCone(root, fx, fy, shape.halfRad, shape.radius, color, alpha);
      }
      drawAimArrow(root, fx, fy, color, slot === 2 ? 2.6 : ARROW_LEN);
      return;
    }
    if (chain) {
      const shape = chainAimShape(slot);
      if (shape?.kind === 'circle') {
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, color, alpha);
      } else if (shape?.kind === 'cone') {
        drawCone(root, fx, fy, shape.halfRad, shape.radius, color, alpha);
      }
      drawAimArrow(root, fx, fy, color, slot === 4 ? 2.4 : ARROW_LEN);
      return;
    }
    if (nail) {
      const shape = nailAimShape(slot);
      if (shape) {
        drawCone(root, fx, fy, shape.halfRad, shape.radius, color, alpha);
      }
      drawAimArrow(root, fx, fy, color, slot === 3 ? 2.4 : ARROW_LEN);
      return;
    }
    if (arc) {
      const shape = arcAimShape(slot);
      if (shape?.kind === 'circle') {
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, color, alpha);
      } else if (shape?.kind === 'cone') {
        drawCone(root, fx, fy, shape.halfRad, shape.radius, color, alpha);
      }
      drawAimArrow(root, fx, fy, color, slot === 1 ? 2.2 : ARROW_LEN);
      return;
    }
    if (well) {
      const stake = getStake(player.id);
      const shape = wellAimShape(
        slot,
        player,
        sample.pointerX,
        sample.pointerY,
        sample.hasPointer,
        windup?.markX,
        windup?.markY,
        stake,
      );
      if (shape?.kind === 'circle') {
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, color, alpha);
      } else if (shape?.kind === 'band') {
        root.moveTo(shape.x0 - player.x, shape.y0 - player.y);
        root.lineTo(shape.x1 - player.x, shape.y1 - player.y);
        root.stroke({ color, width: shape.halfWidth * 2, cap: 'round', alpha: alpha + 0.12 });
      }
      if (slot === 1 && stake) {
        drawCircle(root, stake.x - player.x, stake.y - player.y, WELL_BLAST.radius, color, alpha);
      }
      drawAimArrow(root, fx, fy, color, slot === 1 ? 2.2 : ARROW_LEN);
      return;
    }
    if (mirror) {
      const shape = mirrorAimShape(slot, player, fx, fy);
      if (shape?.kind === 'circle') {
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, color, alpha);
      } else if (shape?.kind === 'cone') {
        drawCone(root, fx, fy, shape.halfRad, shape.radius, color, alpha);
      } else if (shape?.kind === 'wall') {
        root.moveTo(shape.x0 - player.x, shape.y0 - player.y);
        root.lineTo(shape.x1 - player.x, shape.y1 - player.y);
        root.stroke({ color, width: shape.halfWidth * 2, cap: 'round', alpha: alpha + 0.18 });
      }
      drawAimArrow(root, fx, fy, color, slot === 2 ? 2.6 : ARROW_LEN);
      return;
    }
    const dir = aimDirOf(player, sample);
    const px = -dir.y;
    const py = dir.x;
    const hookGold = 0xf0c94a;
    const hookWarm = 0xd99b26;

    if (slot === 1) {
      // 1·钩矛：50°×6格扇形 + 70% 远距科技分界弧 + 倒钩箭头
      const shape = hookAimShape(1);
      if (shape) {
        drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, hookWarm, alpha);
        const ang = Math.atan2(dir.y, dir.x);
        const farR = shape.radius * 0.7;
        openArc(root, 0, 0, farR, ang - shape.halfRad, ang + shape.halfRad);
        root.stroke({ color: 0xfff3b0, width: 0.042, alpha: 0.55 });
      }
      drawAimArrow(root, dir.x, dir.y, hookGold, 2.7);
      return;
    }

    if (slot === 2) {
      // 2·连刺：40°×2.2格近战扇形 + 左/中/右三道枪线导引
      const shape = hookAimShape(2);
      if (shape) {
        drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, 0xe87b48, alpha);
        const baseAng = Math.atan2(dir.y, dir.x);
        for (const [offAng, lenMul, col, w] of [
          [-0.22, 0.92, hookGold, 0.05],
          [0.22, 0.92, hookGold, 0.05],
          [0, 1.04, 0xff6b6b, 0.072],
        ] as const) {
          const a = baseAng + offAng;
          root.moveTo(Math.cos(a) * 0.85, Math.sin(a) * 0.85);
          root.lineTo(Math.cos(a) * (shape.radius * lenMul), Math.sin(a) * (shape.radius * lenMul));
          root.stroke({ color: col, width: w, cap: 'round', alpha: 0.78 });
        }
      }
      return;
    }

    if (slot === 3) {
      // 3·盾冲：2.0格宽×4.5格长撞锤冲刺走廊 + 前沿弧盾导引
      const dashLen = 4.5;
      const hw = BALL_RADIUS * 0.92;
      root.moveTo(px * hw, py * hw);
      root.lineTo(dir.x * dashLen + px * hw, dir.y * dashLen + py * hw);
      root.lineTo(dir.x * dashLen - px * hw, dir.y * dashLen - py * hw);
      root.lineTo(-px * hw, -py * hw);
      root.closePath();
      root.fill({ color: hookWarm, alpha: alpha * 0.72 });
      root.stroke({ color: hookGold, width: 0.055, join: 'round', alpha: 0.78 });

      const ang = Math.atan2(dir.y, dir.x);
      openArc(root, dir.x * (dashLen - 0.35), dir.y * (dashLen - 0.35), hw * 1.05, ang - 0.9, ang + 0.9);
      root.stroke({ color: 0xfff1a8, width: 0.085, cap: 'round', alpha: 0.88 });
      drawAimArrow(root, dir.x, dir.y, hookGold, 2.8);
      return;
    }

    if (slot === 4) {
      // 4·蓄势：马蹄急停内聚环 + 高速弹射双翼导引箭
      root.circle(0, 0, BALL_RADIUS * 1.18);
      root.stroke({ color: hookGold, width: 0.055, alpha: 0.72 });
      for (const s of [-0.36, 0.36]) {
        root.moveTo(dir.x * 1.0 + px * s, dir.y * 1.0 + py * s);
        root.lineTo(dir.x * 2.5 + px * s * 0.6, dir.y * 2.5 + py * s * 0.6);
        root.stroke({ color: 0xfff1a8, width: 0.045, cap: 'round', alpha: 0.68 });
      }
      drawAimArrow(root, dir.x, dir.y, hookGold, 2.9);
      return;
    }

    if (slot === 5) {
      // 5·无畏冲锋：身后三步踏退落点环 + 前方皇家破阵风枪长箭
      for (const step of [1, 2, 3]) {
        const backDist = step * 0.8;
        root.circle(-dir.x * backDist, -dir.y * backDist, 0.22 + step * 0.06);
        root.stroke({ color: hookGold, width: 0.045, alpha: 0.78 - step * 0.12 });
      }
      drawAimArrow(root, dir.x, dir.y, 0x7dd3fc, 3.6);
      drawAimArrow(root, dir.x, dir.y, hookGold, 2.9);
      return;
    }

    const shape = hookAimShape(slot);
    if (shape) {
      drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, hookWarm, alpha);
    }
    drawAimArrow(root, dir.x, dir.y, hookGold, ARROW_LEN);
  };

  return { root, sync };
}
