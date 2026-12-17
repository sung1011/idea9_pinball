import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { royalePowerTierOf, type RoyaleFieldSnapshot } from '../core/ironRoyale';
import { royaleHasActiveAegis } from '../core/royalePerks';

export type RoyaleLootView = {
  under: Container;
  over: Container;
  sync: (snap: RoyaleFieldSnapshot | null | undefined, balls: readonly BallBody[], dt: number) => void;
};

/** 铁骑吃鸡战场物件与进化视觉层：军械木箱/秘银铁箱/圣王金箱空投光柱、战利品印记、进化等级地环、不屈圣盾与雷霆/震波特效。 */
export function createRoyaleLootView(): RoyaleLootView {
  const under = new Container();
  const over = new Container();
  const underGfx = new Graphics();
  const overGfx = new Graphics();
  under.addChild(underGfx);
  over.addChild(overGfx);

  let clock = 0;

  return {
    under,
    over,
    sync(snap, balls, dt) {
      underGfx.clear();
      overGfx.clear();
      if (!snap) {
        under.visible = false;
        over.visible = false;
        return;
      }
      under.visible = true;
      over.visible = true;
      clock += Math.max(0, Math.min(dt, 0.05));

      // 1. 下一缩圈目标安全区虚线预览
      if (snap.fireRing.active && snap.fireRing.nextRadius < snap.fireRing.radius - 0.5) {
        const segs = 36;
        const r = snap.fireRing.nextRadius;
        for (let i = 0; i < segs; i += 2) {
          const a0 = (i / segs) * Math.PI * 2;
          const a1 = ((i + 1) / segs) * Math.PI * 2;
          underGfx.moveTo(snap.safeCx + Math.cos(a0) * r, snap.safeCy + Math.sin(a0) * r);
          underGfx.lineTo(snap.safeCx + Math.cos(a1) * r, snap.safeCy + Math.sin(a1) * r);
        }
        underGfx.stroke({ color: 0xf8fafc, width: 0.14, alpha: 0.45 });
      }

      // 2. 骑士进化档位地环 & 不屈圣盾护罩
      for (const ball of balls) {
        if (!ball.inPlay) {
          continue;
        }
        const tier = royalePowerTierOf(ball);
        if (tier > 0) {
          const pulse = 0.5 + 0.5 * Math.sin(clock * 4.2 + ball.id);
          const ringR = ball.radius + 0.32 + pulse * 0.08;
          if (tier === 1) {
            underGfx
              .circle(ball.x, ball.y, ringR)
              .stroke({ color: 0x34d399, width: 0.13, alpha: 0.65 });
          } else if (tier === 2) {
            underGfx
              .circle(ball.x, ball.y, ringR)
              .stroke({ color: 0xc084fc, width: 0.16, alpha: 0.78 });
            underGfx
              .circle(ball.x, ball.y, ringR + 0.22)
              .stroke({ color: 0xfbbf24, width: 0.09, alpha: 0.55 });
          } else {
            underGfx
              .circle(ball.x, ball.y, ringR + 0.18)
              .fill({ color: 0xf59e0b, alpha: 0.14 + pulse * 0.08 });
            underGfx
              .circle(ball.x, ball.y, ringR + 0.16)
              .stroke({ color: 0xfbbf24, width: 0.2, alpha: 0.92 });
            // 头顶传说金冠标记
            const cy = ball.y - ball.radius - 0.85;
            overGfx
              .poly([
                ball.x - 0.52,
                cy + 0.28,
                ball.x - 0.36,
                cy - 0.2,
                ball.x,
                cy + 0.05,
                ball.x + 0.36,
                cy - 0.2,
                ball.x + 0.52,
                cy + 0.28,
              ])
              .fill({ color: 0xfbbf24, alpha: 0.96 })
              .stroke({ color: 0x451a03, width: 0.09 });
          }
        }
        if (royaleHasActiveAegis(ball)) {
          const ar = ball.radius + 0.26;
          overGfx
            .circle(ball.x, ball.y, ar)
            .fill({ color: 0x38bdf8, alpha: 0.16 })
            .stroke({ color: 0x7dd3fc, width: 0.15, alpha: 0.88 });
        }
      }

      // 3. 圣王金箱空投预警圈与光柱
      for (const warn of snap.airdropWarns) {
        const ratio = 1 - Math.max(0, Math.min(1, warn.remain / Math.max(0.1, warn.total)));
        const pulse = 0.5 + 0.5 * Math.sin(clock * 7.5);
        underGfx
          .circle(warn.x, warn.y, 3.6)
          .fill({ color: 0xf59e0b, alpha: 0.1 + pulse * 0.08 })
          .stroke({ color: 0xfde047, width: 0.16, alpha: 0.85 });
        underGfx
          .circle(warn.x, warn.y, 0.5 + ratio * 3.1)
          .stroke({ color: 0xfbbf24, width: 0.14, alpha: 0.72 });
        overGfx
          .rect(warn.x - 0.32, warn.y - 6.5, 0.64, 6.5)
          .fill({ color: 0xfde047, alpha: 0.22 + pulse * 0.18 });
      }

      // 4. 军械木箱 / 秘银铁箱 / 圣王金箱
      for (const crate of snap.crates) {
        const s = crate.radius * 0.95;
        const fillCol =
          crate.hitFlash > 0
            ? 0xffffff
            : crate.kind === 'airdrop'
              ? 0xf59e0b
              : crate.kind === 'iron'
                ? 0x64748b
                : 0xa16207;
        const trimCol =
          crate.kind === 'airdrop' ? 0xfef08a : crate.kind === 'iron' ? 0x93c5fd : 0x451a03;
        const strokeCol = crate.kind === 'airdrop' ? 0x78350f : 0x24150b;

        if (crate.kind === 'airdrop') {
          const glow = 0.5 + 0.5 * Math.sin(clock * 5.2);
          underGfx
            .circle(crate.x, crate.y, crate.radius + 2.5)
            .fill({ color: 0xfbbf24, alpha: 0.12 + glow * 0.07 })
            .stroke({ color: 0xfde047, width: 0.15, alpha: 0.8 });
          if (crate.captureProgress > 0.02) {
            const sweep = Math.PI * 2 * crate.captureProgress;
            underGfx
              .arc(crate.x, crate.y, crate.radius + 2.5, -Math.PI / 2, -Math.PI / 2 + sweep)
              .stroke({ color: 0x4ade80, width: 0.28, alpha: 0.95 });
          }
          overGfx
            .rect(crate.x - 0.26, crate.y - 5.2, 0.52, 4.4)
            .fill({ color: 0xfef08a, alpha: 0.26 + glow * 0.16 });
        }

        // 箱体阴影 + 方形宝箱主体 + 十字箍带
        underGfx
          .ellipse(crate.x, crate.y + s * 0.72, s * 1.08, s * 0.45)
          .fill({ color: 0x000000, alpha: 0.26 });
        overGfx
          .roundRect(crate.x - s, crate.y - s * 0.88, s * 2, s * 1.76, 0.28)
          .fill({ color: fillCol, alpha: 0.98 })
          .stroke({ color: strokeCol, width: 0.16 });
        overGfx
          .rect(crate.x - s, crate.y - 0.16, s * 2, 0.32)
          .fill({ color: trimCol, alpha: 0.92 });
        overGfx
          .rect(crate.x - 0.18, crate.y - s * 0.88, 0.36, s * 1.76)
          .fill({ color: trimCol, alpha: 0.88 });
        overGfx
          .circle(crate.x, crate.y, 0.28)
          .fill({ color: crate.kind === 'airdrop' ? 0xffffff : trimCol })
          .stroke({ color: strokeCol, width: 0.1 });

        // 受损血条
        if (crate.hp < crate.maxHp) {
          const bw = s * 2.1;
          const bh = 0.26;
          const bx = crate.x - bw * 0.5;
          const by = crate.y - s - 0.52;
          const pct = Math.max(0, Math.min(1, crate.hp / Math.max(1, crate.maxHp)));
          overGfx.rect(bx, by, bw, bh).fill({ color: 0x1c1917, alpha: 0.82 });
          overGfx
            .rect(bx + 0.04, by + 0.04, (bw - 0.08) * pct, bh - 0.08)
            .fill({ color: crate.kind === 'airdrop' ? 0xfbbf24 : 0xef4444 });
        }
      }

      // 5. 掉落战利品印记光球
      for (const orb of snap.orbs) {
        const bob = Math.sin(clock * 6.0 + orb.id) * 0.16;
        const col =
          orb.tier === 'airdrop'
            ? 0xfbbf24
            : orb.tier === 'iron' || orb.tier === 'kill'
              ? 0xc084fc
              : 0x60a5fa;
        const r = orb.tier === 'airdrop' ? 0.72 : 0.56;
        underGfx
          .circle(orb.x, orb.y, r + 0.45 + Math.sin(clock * 5 + orb.id) * 0.12)
          .fill({ color: col, alpha: 0.2 })
          .stroke({ color: col, width: 0.11, alpha: 0.85 });
        overGfx
          .circle(orb.x, orb.y + bob, r)
          .fill({ color: col, alpha: 0.96 })
          .stroke({ color: 0xffffff, width: 0.12 });
        overGfx.circle(orb.x - r * 0.22, orb.y + bob - r * 0.22, r * 0.26).fill({ color: 0xffffff, alpha: 0.85 });
      }

      // 6. 瞬时特效（震波、雷霆连锁、破箱碎屑）
      for (const fx of snap.fxBursts) {
        const t = 1 - Math.max(0, Math.min(1, fx.remain / Math.max(0.01, fx.life)));
        const alpha = 1 - t;
        if (fx.kind === 'shockwave') {
          const curR = Math.max(0.4, fx.radius * (0.25 + 0.75 * t));
          overGfx
            .circle(fx.x, fx.y, curR)
            .fill({ color: fx.color, alpha: alpha * 0.16 })
            .stroke({ color: fx.color, width: 0.24 * alpha + 0.08, alpha: alpha * 0.92 });
        } else if (fx.kind === 'lightning') {
          const mx = (fx.x0 + fx.x1) * 0.5 + (fx.y1 - fx.y0) * 0.18;
          const my = (fx.y0 + fx.y1) * 0.5 - (fx.x1 - fx.x0) * 0.18;
          overGfx
            .moveTo(fx.x0, fx.y0)
            .lineTo(mx, my)
            .lineTo(fx.x1, fx.y1)
            .stroke({ color: 0x7dd3fc, width: 0.26 * alpha + 0.08, alpha: alpha * 0.95 });
          overGfx
            .moveTo(fx.x0, fx.y0)
            .lineTo(mx, my)
            .lineTo(fx.x1, fx.y1)
            .stroke({ color: 0xffffff, width: 0.1, alpha: alpha });
        } else if (fx.kind === 'crateBreak') {
          const col =
            fx.crateKind === 'airdrop' ? 0xfbbf24 : fx.crateKind === 'iron' ? 0x93c5fd : 0xd97706;
          for (let i = 0; i < 6; i += 1) {
            const ang = (i / 6) * Math.PI * 2 + 0.4;
            const d = 0.5 + t * 2.4;
            overGfx
              .circle(fx.x + Math.cos(ang) * d, fx.y + Math.sin(ang) * d, 0.22 * alpha + 0.06)
              .fill({ color: col, alpha });
          }
        }
      }
    },
  };
}
