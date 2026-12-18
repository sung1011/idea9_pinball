import { Container, Graphics, Text } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import type { RingTiltSnapshot, TiltRingKind } from '../core/ringTiltShared';

export type RingTiltView = {
  under: Container;
  over: Container;
  sync: (snap: RingTiltSnapshot | null, balls: readonly BallBody[], dt: number) => void;
  clear: () => void;
};

const TEXT_SCALE = 0.028;

function ringPalette(kind: TiltRingKind, gilded: boolean): {
  outer: number;
  inner: number;
  glow: number;
  ribbon: number;
} {
  if (kind === 'royal' || gilded) {
    return { outer: 0xf5b726, inner: 0xfff199, glow: 0xffe45c, ribbon: 0xef4444 };
  }
  if (kind === 'wind') {
    return { outer: 0x14b8a6, inner: 0x99f6e4, glow: 0x5eead4, ribbon: 0x38bdf8 };
  }
  if (kind === 'festive') {
    return { outer: 0xe11d48, inner: 0xfde047, glow: 0xfb7185, ribbon: 0xfacc15 };
  }
  return { outer: 0xc2782e, inner: 0xf6c978, glow: 0xf5b963, ribbon: 0x2563eb };
}

/** 疾驰挑金环专属 Pixi 渲染层：弧线三连引导轨、地面穿环方向箭头投影、皇家金环降临光柱、立体悬空彩环与丝带爆花。 */
export function createRingTiltView(): RingTiltView {
  const under = new Container();
  const over = new Container();
  const underGfx = new Graphics();
  const overGfx = new Graphics();
  under.addChild(underGfx);
  over.addChild(overGfx);

  const labelPool: Text[] = [];
  let clock = 0;

  const ensureLabel = (index: number): Text => {
    while (labelPool.length <= index) {
      const t = new Text({
        text: '',
        style: {
          fontFamily: '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
          fontSize: 28,
          fontWeight: '900',
          fill: 0xfff8dc,
          stroke: { color: 0x291709, width: 5 },
          align: 'center',
        },
      });
      t.anchor.set(0.5, 0.5);
      t.scale.set(TEXT_SCALE);
      t.visible = false;
      over.addChild(t);
      labelPool.push(t);
    }
    return labelPool[index]!;
  };

  const hideUnusedLabels = (usedCount: number): void => {
    for (let i = usedCount; i < labelPool.length; i += 1) {
      labelPool[i]!.visible = false;
    }
  };

  const drawGroundArrow = (
    gfx: Graphics,
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    color: number,
    scale: number,
    alpha: number,
  ): void => {
    const nx = -dirY;
    const ny = dirX;
    const tailX = x - dirX * 1.45 * scale;
    const tailY = y - dirY * 1.45 * scale;
    const tipX = x + dirX * 1.55 * scale;
    const tipY = y + dirY * 1.55 * scale;
    const headBaseX = x + dirX * 0.72 * scale;
    const headBaseY = y + dirY * 0.72 * scale;

    gfx.moveTo(tailX, tailY);
    gfx.lineTo(tipX, tipY);
    gfx.stroke({ color, width: 0.16 * scale, alpha });

    gfx.poly(
      [
        tipX,
        tipY,
        headBaseX + nx * 0.56 * scale,
        headBaseY + ny * 0.56 * scale,
        headBaseX - nx * 0.56 * scale,
        headBaseY - ny * 0.56 * scale,
      ],
      true,
    );
    gfx.fill({ color, alpha });
  };

  return {
    under,
    over,
    sync(snap, balls, dt) {
      underGfx.clear();
      overGfx.clear();
      if (!snap) {
        hideUnusedLabels(0);
        return;
      }
      clock += Math.max(0, dt);
      const pulse = 0.5 + 0.5 * Math.sin(clock * 6.8);
      let usedLabels = 0;

      // 1) 弧线三连环串联虚线（清晰展示 1 → 2 → 3 飞驰弧线）
      const arcGroups = new Map<number, typeof snap.rings[number][]>();
      for (const r of snap.rings) {
        if (r.arcGroupId > 0) {
          const arr = arcGroups.get(r.arcGroupId) ?? [];
          arr.push(r);
          arcGroups.set(r.arcGroupId, arr);
        }
      }
      for (const group of arcGroups.values()) {
        if (group.length < 2) {
          continue;
        }
        group.sort((a, b) => a.arcOrder - b.arcOrder);
        for (let i = 0; i < group.length - 1; i += 1) {
          const a = group[i]!;
          const b = group[i + 1]!;
          const steps = 8;
          for (let s = 1; s < steps; s += 1) {
            const u = s / steps;
            underGfx.circle(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 0.11);
            underGfx.fill({ color: 0xffe082, alpha: 0.45 });
          }
        }
      }

      // 2) 皇家金环 2 秒降临地面光柱预警
      if (snap.royalWarn) {
        const rw = snap.royalWarn;
        const prog = 1 - Math.max(0, Math.min(1, rw.remain / Math.max(0.01, rw.total)));
        const shrinkR = 2.8 - prog * 1.4;
        underGfx.circle(rw.x, rw.y, 1.55);
        underGfx.fill({ color: 0xffe45c, alpha: 0.22 + pulse * 0.14 });
        underGfx.circle(rw.x, rw.y, shrinkR);
        underGfx.stroke({ color: 0xfff3a3, width: 0.16, alpha: 0.9 });
        drawGroundArrow(underGfx, rw.x, rw.y, rw.dirX, rw.dirY, 0xfff07a, 1.15, 0.82);

        const lbl = ensureLabel(usedLabels++);
        lbl.text = `👑 金环 ${rw.remain.toFixed(1)}s`;
        lbl.position.set(rw.x, rw.y - 1.7);
        lbl.visible = true;
      }

      // 3) 圣光导引全向光环（链生/钩刺必杀生效中）
      for (const ball of balls) {
        if (!ball.inPlay || !ball.ringTiltBuff || ball.ringTiltBuff.omniAuraRemain <= 0) {
          continue;
        }
        underGfx.circle(ball.x, ball.y, 1.85 + pulse * 0.25);
        underGfx.stroke({ color: 0xfff07a, width: 0.14, alpha: 0.82 });
      }

      // 4) 悬空彩环（地面方向投影 + 立柱阴影 + 立体环面 + 庆典飘带）
      for (const r of snap.rings) {
        const pal = ringPalette(r.kind, r.gilded);
        const wobble = r.wobbleRemain > 0 ? Math.sin(r.wobbleRemain * 32) * 0.28 : 0;
        const bob = Math.sin(clock * 3.8 + r.id) * 0.1;
        const tanX = -r.dirY;
        const tanY = r.dirX;
        const span = r.radius;

        // 地面椭圆形入口光晕 + 清晰穿环箭头
        underGfx.circle(r.x, r.y, span * 0.95);
        underGfx.fill({ color: pal.glow, alpha: r.kind === 'royal' ? 0.22 + pulse * 0.12 : 0.14 });
        drawGroundArrow(
          underGfx,
          r.x,
          r.y,
          r.dirX,
          r.dirY,
          pal.inner,
          r.kind === 'royal' ? 1.18 : 0.98,
          0.78,
        );
        if (r.bidirectional) {
          drawGroundArrow(underGfx, r.x, r.y, -r.dirX, -r.dirY, pal.inner, 0.95, 0.72);
        }

        // 环面两端挂柱底座（标示环面垂直于箭头，开口极易辨认）
        const p1x = r.x + tanX * span;
        const p1y = r.y + tanY * span;
        const p2x = r.x - tanX * span;
        const p2y = r.y - tanY * span;

        // 地面投影线
        underGfx.moveTo(p1x + 0.14, p1y + 0.18);
        underGfx.lineTo(p2x + 0.14, p2y + 0.18);
        underGfx.stroke({ color: 0x1d2b14, width: 0.22, alpha: 0.34 });

        // 立体彩环环拱（带轻度透视弧度，像悬空的拱门金环）
        const midX = r.x + r.dirX * (0.28 + wobble) + bob * 0.12;
        const midY = r.y + r.dirY * (0.28 + wobble) - 0.18 + bob;
        const backMidX = r.x - r.dirX * (0.28 - wobble);
        const backMidY = r.y - r.dirY * (0.28 - wobble) + 0.12;

        // 后半环
        overGfx.moveTo(p1x, p1y);
        overGfx.quadraticCurveTo(backMidX, backMidY, p2x, p2y);
        overGfx.stroke({ color: 0x3b220a, width: 0.34, cap: 'round' });
        overGfx.moveTo(p1x, p1y);
        overGfx.quadraticCurveTo(backMidX, backMidY, p2x, p2y);
        overGfx.stroke({ color: pal.outer, width: 0.22, cap: 'round' });

        // 前半环（更亮）
        overGfx.moveTo(p1x, p1y);
        overGfx.quadraticCurveTo(midX, midY, p2x, p2y);
        overGfx.stroke({ color: 0x3b220a, width: 0.38, cap: 'round' });
        overGfx.moveTo(p1x, p1y);
        overGfx.quadraticCurveTo(midX, midY, p2x, p2y);
        overGfx.stroke({ color: pal.inner, width: 0.24, cap: 'round' });

        // 两端木金吊柱圆栓 + 随风飘带
        for (const [px, py, sign] of [
          [p1x, p1y, 1],
          [p2x, p2y, -1],
        ] as const) {
          overGfx.circle(px, py, 0.22);
          overGfx.fill({ color: pal.outer });
          overGfx.stroke({ color: 0x2b1708, width: 0.06 });
          const wave = Math.sin(clock * 6 + r.id + sign) * 0.22;
          overGfx.moveTo(px, py);
          overGfx.lineTo(px + r.dirX * 0.55 + tanX * wave, py + r.dirY * 0.55 + tanY * wave);
          overGfx.stroke({ color: pal.ribbon, width: 0.1, alpha: 0.85, cap: 'round' });
        }

        // 中心心眼准星小点（引导心眼完美挑穿）
        overGfx.circle(r.x, r.y, r.kind === 'royal' ? 0.22 : 0.16);
        overGfx.fill({ color: pal.inner, alpha: 0.85 });

        if (r.kind === 'royal') {
          const lbl = ensureLabel(usedLabels++);
          lbl.text = '👑300';
          lbl.position.set(r.x, r.y - 1.35);
          lbl.visible = true;
        } else if (r.arcGroupId > 0) {
          const lbl = ensureLabel(usedLabels++);
          lbl.text = String(r.arcOrder);
          lbl.position.set(r.x, r.y - 1.15);
          lbl.visible = true;
        }
      }

      // 5) 挑环丝带爆花特效
      for (const b of snap.bursts) {
        const t = 1 - Math.max(0, b.remain / Math.max(0.01, b.life));
        const rad = 0.6 + (b.bullseye || b.drift ? 2.6 : 1.7) * t;
        overGfx.circle(b.x, b.y, rad);
        overGfx.stroke({ color: b.color, width: 0.18 * (1 - t) + 0.04, alpha: (1 - t) * 0.9 });
        const rays = b.bullseye || b.drift ? 8 : 5;
        for (let i = 0; i < rays; i += 1) {
          const ang = (i / rays) * Math.PI * 2 + t * 1.4;
          const r0 = rad * 0.55;
          const r1 = rad * 1.08;
          overGfx.moveTo(b.x + Math.cos(ang) * r0, b.y + Math.sin(ang) * r0);
          overGfx.lineTo(b.x + Math.cos(ang) * r1, b.y + Math.sin(ang) * r1);
          overGfx.stroke({
            color: b.drift ? 0x7ef7ff : b.bullseye ? 0xfff078 : b.color,
            width: 0.12 * (1 - t) + 0.02,
            alpha: (1 - t) * 0.95,
          });
        }
      }

      hideUnusedLabels(usedLabels);
    },
    clear() {
      underGfx.clear();
      overGfx.clear();
      hideUnusedLabels(0);
    },
  };
}
