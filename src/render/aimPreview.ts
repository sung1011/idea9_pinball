import { Graphics } from 'pixi.js';
import { arenaHeight, arenaWidth } from '../core/arenaBounds';
import type { BallBody } from '../core/ballBody';
import { BALL_RADIUS } from '../core/constants';
import { getGaleBoomerang } from '../core/galeFields';
import { getPinnedPrismShuttle, getPrismBoard } from '../core/prismFields';
import { getStake } from '../core/ropeStakes';
import { aimDirOf, type AimHint, type WindupInfo } from '../core/skillCaster';
import { arcAimShape } from '../heroes/arcKit';
import { chainAimShape } from '../heroes/chainKit';
import { GALE_SWALLOW, galeAimShape } from '../heroes/galeKit';
import { hookAimShape } from '../heroes/hookKit';
import { nailAimShape } from '../heroes/nailKit';
import { PRISM_BOARD, prismAimShape, prismBoardSegment } from '../heroes/prismKit';
import { quakeAimShape } from '../heroes/quakeKit';
import { ringAimShape } from '../heroes/ringKit';
import { MIRROR_REFLECT, mirrorAimShape } from '../heroes/mirrorKit';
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
const QUAKE_COLOR = 0xf97316;
const GALE_COLOR = 0x2dd4bf;
const PRISM_COLOR = 0xe879f9;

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
    aimHint?: AimHint | null,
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
    if (aiming && sample.magnetTarget) {
      // 触屏软磁吸锁定提示：在吸附敌骑周围绘制克制的碧金菱形锁定框与虚线准星
      const tx = sample.magnetTarget.x - player.x;
      const ty = sample.magnetTarget.y - player.y;
      const r = BALL_RADIUS * 1.28;
      root
        .moveTo(tx, ty - r)
        .lineTo(tx + r, ty)
        .lineTo(tx, ty + r)
        .lineTo(tx - r, ty)
        .closePath()
        .stroke({ color: 0x34d399, width: 0.075, alpha: 0.85 });
      root.circle(tx, ty, BALL_RADIUS * 1.08).stroke({ color: 0xfef08a, width: 0.045, alpha: 0.72 });
    }
    const ring = player.hero === 'ring';
    const chain = player.hero === 'chain';
    const nail = player.hero === 'nail';
    const arc = player.hero === 'arc';
    const well = player.hero === 'well';
    const mirror = player.hero === 'mirror';
    const quake = player.hero === 'quake';
    const gale = player.hero === 'gale';
    const prism = player.hero === 'prism';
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
                : quake
                  ? QUAKE_COLOR
                  : gale
                    ? GALE_COLOR
                    : prism
                      ? PRISM_COLOR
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
      const dir = aimDirOf(player, sample);
      const px = -dir.y;
      const py = dir.x;
      const ringCyan = 0x5eead4;
      const ringGold = 0xf0c94a;

      if (slot === 1 && shape?.kind === 'circle') {
        drawCircle(root, 0, 0, shape.radius, ringCyan, alpha);
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          const r0 = i % 2 === 0 ? shape.radius * 0.84 : shape.radius * 0.9;
          root.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
          root.lineTo(Math.cos(a) * shape.radius, Math.sin(a) * shape.radius);
        }
        root.stroke({ color: ringGold, width: 0.045, cap: 'round', alpha: 0.78 });
        return;
      }

      if (slot === 2 && shape?.kind === 'cone') {
        drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, 0x38bdf8, alpha);
        const ang = Math.atan2(dir.y, dir.x);
        for (const rMul of [0.38, 0.66, 0.94]) {
          openArc(
            root,
            0,
            0,
            shape.radius * rMul,
            ang - shape.halfRad * 0.88,
            ang + shape.halfRad * 0.88,
          );
        }
        root.stroke({ color: 0x67e8f9, width: 0.048, cap: 'round', alpha: 0.68 });
        drawAimArrow(root, dir.x, dir.y, ringGold, 2.65);
        return;
      }

      if (slot === 3) {
        // 3·壁行：银青磁浮双翼滑轨导引箭
        for (const side of [-1, 1] as const) {
          root.moveTo(dir.x * 0.72 + px * side * 0.34, dir.y * 0.72 + py * side * 0.34);
          root.lineTo(dir.x * 0.18 + px * side * 0.82, dir.y * 0.18 + py * side * 0.82);
          root.lineTo(dir.x * 1.65 + px * side * 0.22, dir.y * 1.65 + py * side * 0.22);
        }
        root.stroke({ color: 0x67e8f9, width: 0.052, cap: 'round', join: 'round', alpha: 0.82 });
        drawAimArrow(root, dir.x, dir.y, 0xe2f1f8, 2.75);
        return;
      }

      if (slot === 4 && shape?.kind === 'circle') {
        // 4·囚环：虚线投射导引 + 四向内刺紫铁牢笼圆
        const dist = Math.hypot(shape.offsetX, shape.offsetY);
        if (dist > 0.35) {
          for (let i = 0; i < 5; i += 1) {
            const t0 = i / 5;
            const t1 = t0 + 0.11;
            root.moveTo(shape.offsetX * t0, shape.offsetY * t0);
            root.lineTo(shape.offsetX * t1, shape.offsetY * t1);
          }
          root.stroke({ color: 0xe9d5ff, width: 0.05, cap: 'round', alpha: 0.72 });
        }
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, color, alpha);
        for (let i = 0; i < 4; i += 1) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          root.moveTo(
            shape.offsetX + Math.cos(a) * shape.radius,
            shape.offsetY + Math.sin(a) * shape.radius,
          );
          root.lineTo(
            shape.offsetX + Math.cos(a) * (shape.radius * 0.78),
            shape.offsetY + Math.sin(a) * (shape.radius * 0.78),
          );
        }
        root.stroke({ color: 0xe9d5ff, width: 0.055, cap: 'round', alpha: 0.8 });
        return;
      }

      if (slot === 5 && shape?.kind === 'circle') {
        // 5·沉磁井：投射导引 + 4格引力涡流盘 + 中心 0.9 格软核圈
        const dist = Math.hypot(shape.offsetX, shape.offsetY);
        if (dist > 0.35) {
          for (let i = 0; i < 6; i += 1) {
            const t0 = i / 6;
            const t1 = t0 + 0.1;
            root.moveTo(shape.offsetX * t0, shape.offsetY * t0);
            root.lineTo(shape.offsetX * t1, shape.offsetY * t1);
          }
          root.stroke({ color: 0x67e8f9, width: 0.052, cap: 'round', alpha: 0.74 });
        }
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, 0x6366f1, alpha);
        root.circle(shape.offsetX, shape.offsetY, 0.9);
        root.stroke({ color: 0x67e8f9, width: 0.048, alpha: 0.72 });
        for (let i = 0; i < 4; i += 1) {
          const a0 = (i / 4) * Math.PI * 2;
          openArc(root, shape.offsetX, shape.offsetY, shape.radius * 0.62, a0, a0 + 0.85);
        }
        root.stroke({ color: 0xc084fc, width: 0.05, cap: 'round', alpha: 0.7 });
        return;
      }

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
      const dir = aimDirOf(player, sample);
      const chainEmerald = 0x34d399;
      const chainGold = 0xf0c94a;
      const chainFlame = 0xf97316;

      if (slot === 1 && shape?.kind === 'cone') {
        // 1·愈链：40°×6格双极扇形（左翠绿愈友 / 右赤橙灼敌导引线）
        drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, chainEmerald, alpha);
        const ang = Math.atan2(dir.y, dir.x);
        root.moveTo(Math.cos(ang - shape.halfRad * 0.5) * 0.9, Math.sin(ang - shape.halfRad * 0.5) * 0.9);
        root.lineTo(
          Math.cos(ang - shape.halfRad * 0.5) * (shape.radius * 0.94),
          Math.sin(ang - shape.halfRad * 0.5) * (shape.radius * 0.94),
        );
        root.stroke({ color: 0x6ee7b7, width: 0.055, cap: 'round', alpha: 0.8 });

        root.moveTo(Math.cos(ang + shape.halfRad * 0.5) * 0.9, Math.sin(ang + shape.halfRad * 0.5) * 0.9);
        root.lineTo(
          Math.cos(ang + shape.halfRad * 0.5) * (shape.radius * 0.94),
          Math.sin(ang + shape.halfRad * 0.5) * (shape.radius * 0.94),
        );
        root.stroke({ color: chainFlame, width: 0.055, cap: 'round', alpha: 0.8 });
        drawAimArrow(root, dir.x, dir.y, chainGold, 2.7);
        return;
      }

      if (slot === 2 && shape?.kind === 'circle') {
        // 2·盾脉：5格虹吸索敌圆 + 自身六边形圣盾轮廓
        drawCircle(root, 0, 0, shape.radius, chainEmerald, alpha);
        const hexR = BALL_RADIUS * 1.28;
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          if (i === 0) {
            root.moveTo(Math.cos(a) * hexR, Math.sin(a) * hexR);
          } else {
            root.lineTo(Math.cos(a) * hexR, Math.sin(a) * hexR);
          }
        }
        root.closePath();
        root.stroke({ color: 0x6ee7b7, width: 0.06, join: 'round', alpha: 0.84 });
        return;
      }

      if (slot === 3 && shape?.kind === 'circle') {
        // 3·援勾：8格大范围救援锚/流星锤索敌环 + 四方位锚钩刻度
        drawCircle(root, 0, 0, shape.radius, chainEmerald, alpha * 0.85);
        for (let i = 0; i < 4; i += 1) {
          const a = (i / 4) * Math.PI * 2;
          openArc(root, 0, 0, shape.radius * 0.95, a - 0.14, a + 0.14);
        }
        root.stroke({ color: chainGold, width: 0.068, cap: 'round', alpha: 0.82 });
        drawAimArrow(root, dir.x, dir.y, chainGold, 2.5);
        return;
      }

      if (slot === 4 && shape?.kind === 'circle') {
        // 4·扰锋：5格紫金封魔锁链圆（16段断续铁链弧）
        drawCircle(root, 0, 0, shape.radius, 0xa855f7, alpha);
        for (let i = 0; i < 16; i += 1) {
          const a0 = (i / 16) * Math.PI * 2 + 0.04;
          const a1 = ((i + 0.65) / 16) * Math.PI * 2;
          openArc(root, 0, 0, shape.radius * 0.94, a0, a1);
        }
        root.stroke({ color: 0xe9d5ff, width: 0.055, cap: 'round', alpha: 0.78 });
        return;
      }

      if (slot === 5 && shape?.kind === 'circle') {
        // 5·均血：4格黄金天平圣印誓约环
        drawCircle(root, 0, 0, shape.radius, chainEmerald, alpha);
        root.moveTo(-0.55, -0.2);
        root.lineTo(0.55, -0.2);
        root.moveTo(0, -0.45);
        root.lineTo(0, 0.45);
        root.stroke({ color: chainGold, width: 0.065, cap: 'round', alpha: 0.88 });
        return;
      }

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
      const dir = aimDirOf(player, sample);
      const px = -dir.y;
      const py = dir.x;
      const nailGold = 0xf0c94a;
      const nailAmber = 0xf59e0b;

      if (slot === 1) {
        // 1·甲垒：身周八片重甲护垒预览环
        root.circle(0, 0, BALL_RADIUS * 1.24);
        root.stroke({ color: nailGold, width: 0.068, alpha: 0.84 });
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          openArc(root, 0, 0, BALL_RADIUS * 1.12, a - 0.16, a + 0.16);
        }
        root.stroke({ color: 0x6ee7b7, width: 0.055, cap: 'round', alpha: 0.78 });
        return;
      }

      if (slot === 2) {
        // 2·刺盾：12枚放射反击尖刺预览环
        root.circle(0, 0, BALL_RADIUS * 1.15);
        root.stroke({ color: nailAmber, width: 0.06, alpha: 0.82 });
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2;
          root.moveTo(Math.cos(a) * (BALL_RADIUS * 1.05), Math.sin(a) * (BALL_RADIUS * 1.05));
          root.lineTo(Math.cos(a) * (BALL_RADIUS * 1.48), Math.sin(a) * (BALL_RADIUS * 1.48));
        }
        root.stroke({ color: nailGold, width: 0.052, cap: 'round', alpha: 0.84 });
        return;
      }

      if (slot === 3) {
        // 3·顶冲：3格等宽黑铁塔盾冲撞走廊 + 前沿三刺导引
        const dashLen = 3.0;
        const hw = BALL_RADIUS * 0.92;
        root.moveTo(px * hw, py * hw);
        root.lineTo(dir.x * dashLen + px * hw, dir.y * dashLen + py * hw);
        root.lineTo(dir.x * dashLen - px * hw, dir.y * dashLen - py * hw);
        root.lineTo(-px * hw, -py * hw);
        root.closePath();
        root.fill({ color: nailAmber, alpha: alpha * 0.75 });
        root.stroke({ color: nailGold, width: 0.058, join: 'round', alpha: 0.82 });

        const ang = Math.atan2(dir.y, dir.x);
        openArc(root, dir.x * (dashLen - 0.35), dir.y * (dashLen - 0.35), hw * 1.02, ang - 0.9, ang + 0.9);
        root.stroke({ color: 0xfff1a8, width: 0.09, cap: 'round', alpha: 0.9 });
        drawAimArrow(root, dir.x, dir.y, nailGold, 2.55);
        return;
      }

      if (slot === 4 && shape && shape.kind !== 'circle') {
        // 4·钉锚：45°×5格定身重楔扇形 + 交叉锁钉十字标
        drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, nailAmber, alpha);
        const cx = dir.x * (shape.radius * 0.68);
        const cy = dir.y * (shape.radius * 0.68);
        root.moveTo(cx - 0.38, cy - 0.28);
        root.lineTo(cx + 0.38, cy + 0.28);
        root.moveTo(cx + 0.38, cy - 0.28);
        root.lineTo(cx - 0.38, cy + 0.28);
        root.stroke({ color: nailGold, width: 0.06, cap: 'round', alpha: 0.85 });
        drawAimArrow(root, dir.x, dir.y, nailGold, 2.75);
        return;
      }

      if (shape?.kind === 'circle') {
        drawCircle(root, 0, 0, shape.radius, nailAmber, alpha);
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          root.moveTo(Math.cos(a) * (shape.radius * 0.84), Math.sin(a) * (shape.radius * 0.84));
          root.lineTo(Math.cos(a) * (shape.radius * 1.04), Math.sin(a) * (shape.radius * 1.04));
        }
        root.stroke({ color: nailGold, width: 0.06, cap: 'round', alpha: 0.86 });
        return;
      }

      if (shape) {
        drawCone(root, fx, fy, shape.halfRad, shape.radius, color, alpha);
      }
      drawAimArrow(root, fx, fy, color, ARROW_LEN);
      return;
    }
    if (arc) {
      const shape = arcAimShape(slot);
      const dir = aimDirOf(player, sample);
      const px = -dir.y;
      const py = dir.x;
      const arcSky = 0x7dd3fc;
      const arcGold = 0xf0c94a;

      if (slot === 1 && shape?.kind === 'cone') {
        // 1·侧闪：40°×6格搜敌扇 + 绕背曲弧闪电导引线
        drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, arcSky, alpha);
        root.moveTo(0, 0);
        root.quadraticCurveTo(
          dir.x * (shape.radius * 0.5) + px * 0.95,
          dir.y * (shape.radius * 0.5) + py * 0.95,
          dir.x * (shape.radius * 0.88),
          dir.y * (shape.radius * 0.88),
        );
        root.stroke({ color: 0xffffff, width: 0.052, cap: 'round', alpha: 0.82 });
        drawAimArrow(root, dir.x, dir.y, arcGold, 2.5);
        return;
      }

      if (slot === 2) {
        // 2·掠刃：两侧双新月风镰刃轮廓 + 枪尖电芒箭
        const ang = Math.atan2(dir.y, dir.x);
        for (const side of [-1, 1] as const) {
          const a0 = Math.min(ang + side * 0.45, ang + side * 2.1);
          const a1 = Math.max(ang + side * 0.45, ang + side * 2.1);
          openArc(root, 0, 0, BALL_RADIUS * 1.26, a0, a1);
        }
        root.stroke({ color: arcSky, width: 0.075, cap: 'round', alpha: 0.84 });
        drawAimArrow(root, dir.x, dir.y, arcGold, 2.4);
        return;
      }

      if (slot === 3 && shape?.kind === 'circle') {
        // 3·回印：5格搜敌圆 + 四芒金青十字雷印准星
        drawCircle(root, 0, 0, shape.radius, arcSky, alpha);
        for (let i = 0; i < 4; i += 1) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          root.moveTo(Math.cos(a) * (shape.radius * 0.84), Math.sin(a) * (shape.radius * 0.84));
          root.lineTo(Math.cos(a) * (shape.radius * 1.04), Math.sin(a) * (shape.radius * 1.04));
        }
        root.stroke({ color: arcGold, width: 0.06, cap: 'round', alpha: 0.85 });
        return;
      }

      if (slot === 4) {
        // 4·虚影：灵体穿行三阶幻影环 + 双翼流线导引箭
        for (const step of [1, 2]) {
          root.circle(-dir.x * step * 0.65, -dir.y * step * 0.65, BALL_RADIUS * (0.86 - step * 0.14));
          root.stroke({ color: 0x5eead4, width: 0.048, alpha: 0.72 - step * 0.16 });
        }
        for (const side of [-0.42, 0.42]) {
          root.moveTo(px * side, py * side);
          root.lineTo(dir.x * 2.4 + px * side * 0.5, dir.y * 2.4 + py * side * 0.5);
        }
        root.stroke({ color: 0x5eead4, width: 0.048, cap: 'round', alpha: 0.75 });
        drawAimArrow(root, dir.x, dir.y, arcSky, 2.75);
        return;
      }

      if (shape?.kind === 'circle') {
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, color, alpha);
      } else if (shape?.kind === 'cone') {
        drawCone(root, fx, fy, shape.halfRad, shape.radius, color, alpha);
      }
      drawAimArrow(root, fx, fy, color, ARROW_LEN);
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
      const wellHemp = 0xf5d48e;
      const wellFlame = 0xf97316;

      if (slot === 1 && shape?.kind === 'circle') {
        // 1·索爆：自身盘绳爆圈 + 索桩双心共鸣盘绳爆圈与连接导引绳
        drawCircle(root, 0, 0, shape.radius, wellFlame, alpha);
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2;
          openArc(root, 0, 0, shape.radius * 0.94, a, a + 0.34);
        }
        root.stroke({ color: wellHemp, width: 0.055, cap: 'round', alpha: 0.85 });

        if (stake) {
          const sx = stake.x - player.x;
          const sy = stake.y - player.y;
          drawCircle(root, sx, sy, WELL_BLAST.radius, wellFlame, alpha);
          for (let i = 0; i < 6; i += 1) {
            const t0 = i / 6;
            const t1 = t0 + 0.1;
            root.moveTo(sx * t0, sy * t0);
            root.lineTo(sx * t1, sy * t1);
          }
          root.stroke({ color: wellHemp, width: 0.06, cap: 'round', alpha: 0.86 });
        }
        return;
      }

      if (slot === 2 && shape?.kind === 'circle') {
        // 2·易位：5.5格套索索敌圆 + 双旋向滑轮绳弧指示
        drawCircle(root, 0, 0, shape.radius, color, alpha);
        openArc(root, 0, 0, BALL_RADIUS * 1.32, -0.8, 1.35);
        openArc(root, 0, 0, BALL_RADIUS * 1.32, Math.PI - 0.8, Math.PI + 1.35);
        root.stroke({ color: wellHemp, width: 0.06, cap: 'round', alpha: 0.86 });
        return;
      }

      if (slot === 3 && shape?.kind === 'circle') {
        // 3·索桩：虚线抛投导引绳 + 木桩铁箍落点准星
        const dist = Math.hypot(shape.offsetX, shape.offsetY);
        if (dist > 0.35) {
          for (let i = 0; i < 6; i += 1) {
            const t0 = i / 6;
            const t1 = t0 + 0.1;
            root.moveTo(shape.offsetX * t0, shape.offsetY * t0);
            root.lineTo(shape.offsetX * t1, shape.offsetY * t1);
          }
          root.stroke({ color: wellHemp, width: 0.052, cap: 'round', alpha: 0.78 });
        }
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, color, alpha + 0.1);
        root.circle(shape.offsetX, shape.offsetY, shape.radius * 0.42);
        root.stroke({ color: wellHemp, width: 0.048, alpha: 0.88 });
        return;
      }

      if (slot === 4 && shape?.kind === 'band') {
        // 4·回索：1.0格宽琥珀绊索走廊 + 中轴紧绷金麻线 + 桩端锁定圈
        const x0 = shape.x0 - player.x;
        const y0 = shape.y0 - player.y;
        const x1 = shape.x1 - player.x;
        const y1 = shape.y1 - player.y;
        root.moveTo(x0, y0);
        root.lineTo(x1, y1);
        root.stroke({ color, width: shape.halfWidth * 2, cap: 'round', alpha: alpha + 0.08 });
        root.moveTo(x0, y0);
        root.lineTo(x1, y1);
        root.stroke({ color: wellHemp, width: 0.075, cap: 'round', alpha: 0.92 });
        root.circle(x1, y1, 0.55);
        root.stroke({ color: 0xfacc15, width: 0.06, alpha: 0.9 });
        return;
      }

      if (shape?.kind === 'circle') {
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, color, alpha);
      } else if (shape?.kind === 'band') {
        root.moveTo(shape.x0 - player.x, shape.y0 - player.y);
        root.lineTo(shape.x1 - player.x, shape.y1 - player.y);
        root.stroke({ color, width: shape.halfWidth * 2, cap: 'round', alpha: alpha + 0.12 });
      }
      drawAimArrow(root, fx, fy, color, ARROW_LEN);
      return;
    }
    if (mirror) {
      const shape = mirrorAimShape(slot, player, fx, fy);
      const dir = aimDirOf(player, sample);
      const mirrorGold = 0xfacc15;
      const mirrorIce = 0xbae6fd;

      if (slot === 1 && shape?.kind === 'circle') {
        // 1·折光：八角圣晶多切面穹顶预览
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          const px = Math.cos(a) * shape.radius;
          const py = Math.sin(a) * shape.radius;
          if (i === 0) {
            root.moveTo(px, py);
          } else {
            root.lineTo(px, py);
          }
        }
        root.closePath();
        root.fill({ color: mirrorIce, alpha: alpha * 0.78 });
        root.stroke({ color: mirrorGold, width: 0.062, join: 'round', alpha: 0.88 });
        return;
      }

      if (slot === 2 && shape?.kind === 'cone') {
        // 2·反照：50°×5.5格棱镜扇形 + 随账本蓄量变粗变金的中轴贯射激光准线
        const power = Math.min(1, Math.max(0, player.mirrorLedger / MIRROR_REFLECT.cap));
        drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, power >= 0.99 ? mirrorGold : color, alpha);
        if (player.mirrorLedger > 0) {
          root.moveTo(dir.x * 0.9, dir.y * 0.9);
          root.lineTo(dir.x * (shape.radius * 0.96), dir.y * (shape.radius * 0.96));
          root.stroke({
            color: power >= 0.75 ? mirrorGold : 0xffffff,
            width: 0.055 + 0.075 * power,
            cap: 'round',
            alpha: 0.88,
          });
        }
        drawAimArrow(root, dir.x, dir.y, mirrorGold, 2.7);
        return;
      }

      if (slot === 3 && shape?.kind === 'circle') {
        // 3·裂镜：2.2格碎镜爆环 + 12 枚向外放射冰金晶刃刻度
        drawCircle(root, 0, 0, shape.radius, color, alpha);
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2;
          root.moveTo(Math.cos(a) * (shape.radius * 0.86), Math.sin(a) * (shape.radius * 0.86));
          root.lineTo(Math.cos(a) * (shape.radius * 1.06), Math.sin(a) * (shape.radius * 1.06));
        }
        root.stroke({ color: mirrorIce, width: 0.058, cap: 'round', alpha: 0.88 });
        return;
      }

      if (slot === 4 && shape?.kind === 'wall') {
        // 4·镜壁：圣晶棱镜壁预览 + 两端鎏金八角端柱
        const x0 = shape.x0 - player.x;
        const y0 = shape.y0 - player.y;
        const x1 = shape.x1 - player.x;
        const y1 = shape.y1 - player.y;
        root.moveTo(x0, y0);
        root.lineTo(x1, y1);
        root.stroke({ color, width: shape.halfWidth * 2, cap: 'round', alpha: alpha + 0.22 });
        root.moveTo(x0, y0);
        root.lineTo(x1, y1);
        root.stroke({ color: 0xffffff, width: 0.06, cap: 'round', alpha: 0.9 });
        root.circle(x0, y0, shape.halfWidth * 1.35);
        root.circle(x1, y1, shape.halfWidth * 1.35);
        root.stroke({ color: mirrorGold, width: 0.055, alpha: 0.9 });
        drawAimArrow(root, dir.x, dir.y, mirrorGold, 1.9);
        return;
      }

      if (shape?.kind === 'circle') {
        drawCircle(root, shape.offsetX, shape.offsetY, shape.radius, color, alpha);
      } else if (shape?.kind === 'cone') {
        drawCone(root, fx, fy, shape.halfRad, shape.radius, color, alpha);
      } else if (shape?.kind === 'wall') {
        root.moveTo(shape.x0 - player.x, shape.y0 - player.y);
        root.lineTo(shape.x1 - player.x, shape.y1 - player.y);
        root.stroke({ color, width: shape.halfWidth * 2, cap: 'round', alpha: alpha + 0.18 });
      }
      drawAimArrow(root, fx, fy, color, ARROW_LEN);
      return;
    }

    if (quake) {
      const dir = aimDirOf(player, sample);
      const shape = quakeAimShape(slot, player, dir.x, dir.y);
      const amber = 0xfbbf24;
      if (shape.kind === 'cone') {
        drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, color, alpha);
        drawAimArrow(root, dir.x, dir.y, amber, 2.4);
        return;
      }
      if (shape.kind === 'band') {
        const px = -dir.y * shape.halfWidth;
        const py = dir.x * shape.halfWidth;
        const ex = dir.x * shape.length;
        const ey = dir.y * shape.length;
        root.moveTo(px, py);
        root.lineTo(ex + px, ey + py);
        root.lineTo(ex - px, ey - py);
        root.lineTo(-px, -py);
        root.closePath();
        root.fill({ color, alpha: alpha * 0.72 });
        root.stroke({ color: amber, width: 0.055, join: 'round', alpha: 0.86 });
        drawAimArrow(root, dir.x, dir.y, amber, 2.8);
        return;
      }
      if (shape.kind === 'leap') {
        const ex = dir.x * shape.dist;
        const ey = dir.y * shape.dist;
        root.moveTo(0, 0);
        root.lineTo(ex, ey);
        root.stroke({ color: amber, width: 0.085, cap: 'round', alpha: 0.75 });
        drawCircle(root, ex, ey, shape.landRadius, color, alpha);
        drawAimArrow(root, dir.x, dir.y, amber, 2.5);
        return;
      }
      drawCircle(root, 0, 0, shape.radius, color, alpha);
      drawAimArrow(root, dir.x, dir.y, amber, 2.1);
      return;
    }

    if (gale) {
      const dir = aimDirOf(player, sample);
      const shape = galeAimShape(slot);
      const cyanHi = 0x99f6e4;
      if (slot === 3) {
        const blade = getGaleBoomerang(player.id);
        if (blade) {
          const bx = blade.x - player.x;
          const by = blade.y - player.y;
          root.moveTo(0, 0);
          root.lineTo(bx, by);
          root.stroke({ color: cyanHi, width: 0.075, cap: 'round', alpha: 0.85 });
          drawCircle(root, bx, by, GALE_SWALLOW.blinkSlashRadius, color, alpha);
          drawAimArrow(root, dir.x, dir.y, cyanHi, 2.2);
          return;
        }
      }
      if (shape.kind === 'band' || shape.kind === 'line') {
        const len = shape.kind === 'band' ? shape.length : shape.range;
        const hw = shape.halfWidth;
        const px = -dir.y * hw;
        const py = dir.x * hw;
        const ex = dir.x * len;
        const ey = dir.y * len;
        root.moveTo(px, py);
        root.lineTo(ex + px, ey + py);
        root.lineTo(ex - px, ey - py);
        root.lineTo(-px, -py);
        root.closePath();
        root.fill({ color, alpha: alpha * 0.68 });
        root.stroke({ color: cyanHi, width: 0.052, join: 'round', alpha: 0.86 });
        if (slot === 1) {
          drawCircle(root, ex, ey, hw * 1.15, cyanHi, alpha * 0.65);
        }
        drawAimArrow(root, dir.x, dir.y, cyanHi, 2.6);
        return;
      }
      drawCircle(root, 0, 0, shape.radius, color, alpha);
      drawAimArrow(root, dir.x, dir.y, cyanHi, 2.2);
      return;
    }

    if (prism) {
      const dir = aimDirOf(player, sample);
      const shape = prismAimShape(slot);
      const prismGold = 0xfef08a;
      const prismPink = 0xf5d0fe;

      if (slot === 1) {
        const pinned = getPinnedPrismShuttle(player.id);
        if (pinned) {
          const px = pinned.x - player.x;
          const py = pinned.y - player.y;
          root.moveTo(px, py);
          root.lineTo(0, 0);
          root.stroke({ color: prismGold, width: 0.085, cap: 'round', alpha: 0.9 });
          drawCircle(root, px, py, 0.72, color, alpha + 0.12);
          return;
        }
        // 1·飞梭：台球折射 1 折预览线（支持先撞己方斜板或场地边墙）
        const maxRange = shape.kind === 'line' ? shape.range : 9.2;
        const w = arenaWidth();
        const h = arenaHeight();
        let bestT = maxRange;
        let hitNx = 0;
        let hitNy = 0;
        if (Math.abs(dir.x) > 1e-5) {
          const tx = dir.x > 0 ? (w - 0.35 - player.x) / dir.x : (0.35 - player.x) / dir.x;
          if (tx > 0.25 && tx < bestT) {
            bestT = tx;
            hitNx = dir.x > 0 ? -1 : 1;
            hitNy = 0;
          }
        }
        if (Math.abs(dir.y) > 1e-5) {
          const ty = dir.y > 0 ? (h - 0.35 - player.y) / dir.y : (0.35 - player.y) / dir.y;
          if (ty > 0.25 && ty < bestT) {
            bestT = ty;
            hitNx = 0;
            hitNy = dir.y > 0 ? -1 : 1;
          }
        }
        const ownBoard = getPrismBoard(player.id);
        if (ownBoard) {
          const sx = ownBoard.x1 - ownBoard.x0;
          const sy = ownBoard.y1 - ownBoard.y0;
          const denom = dir.x * sy - dir.y * sx;
          if (Math.abs(denom) > 1e-5) {
            const qx = ownBoard.x0 - player.x;
            const qy = ownBoard.y0 - player.y;
            const t = (qx * sy - qy * sx) / denom;
            const u = (qx * dir.y - qy * dir.x) / denom;
            if (t > 0.25 && t < bestT && u >= -0.05 && u <= 1.05) {
              bestT = t;
              const segLen = Math.hypot(sx, sy) || 1;
              hitNx = -sy / segLen;
              hitNy = sx / segLen;
              if (dir.x * hitNx + dir.y * hitNy > 0) {
                hitNx = -hitNx;
                hitNy = -hitNy;
              }
            }
          }
        }
        const hx = dir.x * bestT;
        const hy = dir.y * bestT;
        root.moveTo(0, 0);
        root.lineTo(hx, hy);
        root.stroke({ color, width: 0.24, cap: 'round', alpha: alpha * 0.9 });
        root.moveTo(0, 0);
        root.lineTo(hx, hy);
        root.stroke({ color: prismPink, width: 0.065, cap: 'round', alpha: 0.92 });
        if (hitNx !== 0 || hitNy !== 0) {
          const dot = dir.x * hitNx + dir.y * hitNy;
          const rx = dir.x - 2 * dot * hitNx;
          const ry = dir.y - 2 * dot * hitNy;
          const rem = Math.max(2.6, Math.min(5.2, maxRange - bestT + 2.4));
          root.circle(hx, hy, 0.22);
          root.fill({ color: prismGold, alpha: 0.92 });
          root.moveTo(hx, hy);
          root.lineTo(hx + rx * rem, hy + ry * rem);
          root.stroke({ color: prismGold, width: 0.075, cap: 'round', alpha: 0.88 });
        }
        drawAimArrow(root, dir.x, dir.y, prismGold, 2.5);
        return;
      }

      if (slot === 2 && shape.kind === 'line') {
        const px = -dir.y * shape.halfWidth;
        const py = dir.x * shape.halfWidth;
        const ex = dir.x * shape.range;
        const ey = dir.y * shape.range;
        root.moveTo(px, py);
        root.lineTo(ex + px, ey + py);
        root.lineTo(ex - px, ey - py);
        root.lineTo(-px, -py);
        root.closePath();
        root.fill({ color, alpha: alpha * 0.65 });
        root.stroke({ color: prismGold, width: 0.052, join: 'round', alpha: 0.86 });
        root.circle(ex, ey, 0.42);
        root.stroke({ color: prismGold, width: 0.055, alpha: 0.88 });
        drawAimArrow(root, dir.x, dir.y, prismGold, 2.6);
        return;
      }

      if (slot === 3) {
        const seg = prismBoardSegment(
          player,
          dir.x,
          dir.y,
          sample.pointerX,
          sample.pointerY,
          sample.hasPointer,
        );
        const x0 = seg.x0 - player.x;
        const y0 = seg.y0 - player.y;
        const x1 = seg.x1 - player.x;
        const y1 = seg.y1 - player.y;
        root.moveTo(x0, y0);
        root.lineTo(x1, y1);
        root.stroke({ color, width: PRISM_BOARD.halfWidth * 2, cap: 'round', alpha: alpha + 0.26 });
        root.moveTo(x0, y0);
        root.lineTo(x1, y1);
        root.stroke({ color: prismGold, width: 0.075, cap: 'round', alpha: 0.94 });
        root.circle(x0, y0, 0.24);
        root.circle(x1, y1, 0.24);
        root.fill({ color: prismGold, alpha: 0.9 });
        drawAimArrow(root, dir.x, dir.y, prismPink, 1.9);
        return;
      }

      if (slot === 5 && shape.kind === 'line') {
        const px = -dir.y * shape.halfWidth;
        const py = dir.x * shape.halfWidth;
        const ex = dir.x * shape.range;
        const ey = dir.y * shape.range;
        root.moveTo(px, py);
        root.lineTo(ex + px, ey + py);
        root.lineTo(ex - px, ey - py);
        root.lineTo(-px, -py);
        root.closePath();
        root.fill({ color, alpha: alpha * 0.72 });
        root.stroke({ color: prismGold, width: 0.068, join: 'round', alpha: 0.92 });
        drawAimArrow(root, dir.x, dir.y, prismGold, 2.9);
        return;
      }

      drawCircle(root, 0, 0, shape.kind === 'circle' ? shape.radius : 2.2, color, alpha);
      drawAimArrow(root, dir.x, dir.y, prismGold, 2.2);
      return;
    }
    const dir = aimDirOf(player, sample);
    const px = -dir.y;
    const py = dir.x;
    const hookGold = 0xf0c94a;
    const hookWarm = 0xd99b26;

    if (slot === 1) {
      // 1·钩矛：18°×10格窄束远距狙击走廊 + 70% 远距神钩分界弧 + 实时锁定准星高亮
      const shape = hookAimShape(1);
      const locked =
        aimHint?.slot === 1 &&
        aimHint.stage === 2 &&
        aimHint.lockX !== undefined &&
        aimHint.lockY !== undefined;
      if (shape) {
        const beamFill = locked ? 0xff5a36 : hookWarm;
        const beamAlpha = locked ? Math.min(0.42, alpha * 1.38) : alpha;
        drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, beamFill, beamAlpha);
        const ang = Math.atan2(dir.y, dir.x);
        const farR = shape.radius * 0.7;
        openArc(root, 0, 0, farR, ang - shape.halfRad, ang + shape.halfRad);
        root.stroke({
          color: locked ? 0xffe066 : 0xfff3b0,
          width: locked ? 0.062 : 0.045,
          alpha: locked ? 0.88 : 0.58,
        });
        root.moveTo(dir.x * (BALL_RADIUS * 1.15), dir.y * (BALL_RADIUS * 1.15));
        root.lineTo(dir.x * shape.radius, dir.y * shape.radius);
        root.stroke({
          color: locked ? 0xffe066 : hookGold,
          width: locked ? 0.056 : 0.036,
          cap: 'round',
          alpha: locked ? 0.86 : 0.42,
        });
      }
      if (locked && aimHint.lockX !== undefined && aimHint.lockY !== undefined) {
        const lx = aimHint.lockX - player.x;
        const ly = aimHint.lockY - player.y;
        const lockDist = Math.hypot(lx, ly);
        const isFarLock = shape ? lockDist + 1e-6 >= shape.radius * 0.7 : false;
        const ringCol = isFarLock ? 0xffe066 : 0xff7849;
        const ringR = BALL_RADIUS * 1.28;
        root.circle(lx, ly, ringR);
        root.stroke({ color: ringCol, width: 0.072, alpha: 0.94 });
        if (isFarLock) {
          root.circle(lx, ly, ringR * 1.2);
          root.stroke({ color: 0xff4d36, width: 0.044, alpha: 0.76 });
        }
        for (const [tx, ty] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          root.moveTo(lx + tx * (ringR * 0.82), ly + ty * (ringR * 0.82));
          root.lineTo(lx + tx * (ringR * 1.32), ly + ty * (ringR * 1.32));
        }
        root.stroke({ color: ringCol, width: 0.058, cap: 'round', alpha: 0.92 });

        // 向内回拉箭头 + 枪尖前生擒落点环（直观传达“将敌骑拉至我方枪尖前”）
        const landD = BALL_RADIUS * 2.16;
        if (lockDist > landD + 0.7) {
          const ux = lx / lockDist;
          const uy = ly / lockDist;
          const nx = -uy;
          const ny = ux;
          for (const frac of [0.38, 0.66] as const) {
            const cx = landD * ux + (lockDist - ringR - landD) * frac * ux;
            const cy = landD * uy + (lockDist - ringR - landD) * frac * uy;
            root.moveTo(cx + ux * 0.28 + nx * 0.24, cy + uy * 0.28 + ny * 0.24);
            root.lineTo(cx - ux * 0.1, cy - uy * 0.1);
            root.lineTo(cx + ux * 0.28 - nx * 0.24, cy + uy * 0.28 - ny * 0.24);
          }
          root.stroke({ color: 0xffe066, width: 0.062, cap: 'round', join: 'round', alpha: 0.9 });
          const landAng = Math.atan2(uy, ux);
          openArc(root, ux * landD, uy * landD, BALL_RADIUS * 0.62, landAng - 1.2, landAng + 1.2);
          root.stroke({ color: 0xffe066, width: 0.05, cap: 'round', alpha: 0.78 });
        }
      }
      drawAimArrow(root, dir.x, dir.y, locked ? 0xffe066 : hookGold, locked ? 3.0 : 2.7);
      return;
    }

    if (slot === 2) {
      // 2·连刺：74°×3.4格宽扇近战横扫 + 左/右/中（终结3.85格）三道枪线导引
      const shape = hookAimShape(2);
      if (shape) {
        drawCone(root, dir.x, dir.y, shape.halfRad, shape.radius, 0xe87b48, alpha);
        const baseAng = Math.atan2(dir.y, dir.x);
        const sideAng = shape.halfRad * 0.64;
        for (const [offAng, lenMul, col, w] of [
          [-sideAng, 0.96, hookGold, 0.055],
          [sideAng, 0.96, hookGold, 0.055],
          [0, 1.13, 0xff6b6b, 0.078],
        ] as const) {
          const a = baseAng + offAng;
          root.moveTo(Math.cos(a) * 0.85, Math.sin(a) * 0.85);
          root.lineTo(Math.cos(a) * (shape.radius * lenMul), Math.sin(a) * (shape.radius * lenMul));
          root.stroke({ color: col, width: w, cap: 'round', alpha: 0.8 });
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
