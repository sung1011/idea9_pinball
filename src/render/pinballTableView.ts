import { Container, Graphics, Text } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { MAP_HEIGHT, MAP_WIDTH } from '../core/constants';
import type { PinballSnapshot } from '../core/royalPinballShared';

export type PinballTableView = {
  under: Container;
  over: Container;
  sync: (snap: PinballSnapshot | null, balls: readonly BallBody[], dt: number) => void;
  clear: () => void;
};

const TEXT_SCALE = 0.03;

/** 圣殿弹珠台专属 Pixi 渲染层：鎏金撞钟、圣徽翻牌靶、青岚加速弹射轨、中央圣箱、Fever 金辉边墙、白银副弹珠与幽灵车。 */
export function createPinballTableView(): PinballTableView {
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
          fontSize: 30,
          fontWeight: '900',
          fill: 0xfff8dc,
          stroke: { color: 0x2c1a0a, width: 5 },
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
      let usedLabels = 0;
      const pulse = 0.5 + 0.5 * Math.sin(clock * 7.2);

      // 1) 台面内框鎏金装饰与四角金铆弹性护角
      const borderColor = snap.feverActive ? 0xffe45c : 0xd4a238;
      const borderAlpha = snap.feverActive ? 0.55 + pulse * 0.35 : 0.32;
      underGfx.roundRect(0.45, 0.45, MAP_WIDTH - 0.9, MAP_HEIGHT - 0.9, 1.35);
      underGfx.stroke({ color: borderColor, width: snap.feverActive ? 0.24 : 0.12, alpha: borderAlpha });

      const corners = [
        [1.1, 1.1],
        [MAP_WIDTH - 1.1, 1.1],
        [1.1, MAP_HEIGHT - 1.1],
        [MAP_WIDTH - 1.1, MAP_HEIGHT - 1.1],
      ] as const;
      for (const [cx, cy] of corners) {
        underGfx.circle(cx, cy, 0.46);
        underGfx.fill({ color: snap.feverActive ? 0xfff08a : 0xd49c2b, alpha: 0.85 });
        underGfx.stroke({ color: 0x3b2310, width: 0.08 });
      }

      // 2) 青岚顺风弹射轨（底板槽 + 流动箭头 + 星辉珠）
      for (const r of snap.ramps) {
        const dx = r.x1 - r.x0;
        const dy = r.y1 - r.y0;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -r.dirY;
        const ny = r.dirX;
        const hw = r.halfWidth;
        const poly = [
          r.x0 + nx * hw,
          r.y0 + ny * hw,
          r.x1 + nx * hw,
          r.y1 + ny * hw,
          r.x1 - nx * hw,
          r.y1 - ny * hw,
          r.x0 - nx * hw,
          r.y0 - ny * hw,
        ];
        const glow = r.activeFlash > 0 ? 0.44 : 0.24;
        underGfx.poly(poly, true);
        underGfx.fill({ color: 0x2dd4bf, alpha: glow });
        underGfx.stroke({ color: r.activeFlash > 0 ? 0xa7fff4 : 0x5eead4, width: 0.1, alpha: 0.78 });

        // 流动人字箭头
        const chevCount = Math.max(3, Math.floor(len / 2.2));
        for (let i = 0; i < chevCount; i += 1) {
          const u = ((i / chevCount + clock * 0.55) % 1) * 0.82 + 0.09;
          const ax = r.x0 + dx * u;
          const ay = r.y0 + dy * u;
          const tipX = ax + r.dirX * 0.52;
          const tipY = ay + r.dirY * 0.52;
          const backX = ax - r.dirX * 0.35;
          const backY = ay - r.dirY * 0.35;
          underGfx.moveTo(backX + nx * 0.58, backY + ny * 0.58);
          underGfx.lineTo(tipX, tipY);
          underGfx.lineTo(backX - nx * 0.58, backY - ny * 0.58);
          underGfx.stroke({ color: 0xe6fffa, width: 0.12, alpha: 0.72 });
        }

        for (const orb of r.orbs) {
          if (orb.taken) {
            continue;
          }
          overGfx.circle(orb.x, orb.y, 0.38 + pulse * 0.06);
          overGfx.fill({ color: 0x67f5ff, alpha: 0.35 });
          overGfx.circle(orb.x, orb.y, 0.24);
          overGfx.fill({ color: 0xe0ffff, alpha: 0.95 });
          overGfx.stroke({ color: 0x0e7490, width: 0.05 });
        }
      }

      // 3) 玩家 → 黄金领鸣钟引导虚线
      const player = balls[0];
      const leadBell = snap.bumpers.find((b) => b.isLead);
      if (player && player.inPlay && leadBell && !snap.feverActive) {
        const dx = leadBell.x - player.x;
        const dy = leadBell.y - player.y;
        const d = Math.hypot(dx, dy);
        if (d > 2.4) {
          const dots = Math.min(12, Math.floor(d / 1.4));
          for (let i = 1; i < dots; i += 1) {
            const u = i / dots;
            underGfx.circle(player.x + dx * u, player.y + dy * u, 0.1);
            underGfx.fill({ color: 0xffe45c, alpha: 0.32 });
          }
        }
      }

      // 4) 中央圣殿宝箱轮盘底座与充能环
      const sh = snap.shrine;
      underGfx.circle(sh.x, sh.y, sh.radius + 0.35);
      underGfx.fill({ color: 0x3b2410, alpha: 0.22 });
      underGfx.circle(sh.x, sh.y, sh.radius);
      underGfx.stroke({ color: 0xc89d3c, width: 0.12, alpha: 0.55 });
      if (sh.chargeRatio > 0 && !sh.active) {
        underGfx.arc(
          sh.x,
          sh.y,
          sh.radius + 0.18,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * sh.chargeRatio,
        );
        underGfx.stroke({ color: 0xffe46b, width: 0.16, alpha: 0.85 });
      }
      if (sh.active) {
        const sScale = 1 + (sh.flash > 0 ? sh.flash * 0.28 : pulse * 0.06);
        const rr = sh.radius * sScale;
        overGfx.circle(sh.x, sh.y, rr + 0.45);
        overGfx.fill({ color: 0xffe45c, alpha: 0.22 + pulse * 0.14 });
        overGfx.circle(sh.x, sh.y, rr);
        overGfx.fill({ color: 0xd9941e });
        overGfx.stroke({ color: 0x3a2008, width: 0.12 });
        overGfx.circle(sh.x, sh.y, rr * 0.72);
        overGfx.fill({ color: 0xffdf6b });
        overGfx.stroke({ color: 0x7a480a, width: 0.08 });
        // 剩余时间弧
        const ratio = Math.max(0, Math.min(1, sh.remain / Math.max(0.1, sh.total)));
        overGfx.arc(sh.x, sh.y, rr + 0.26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        overGfx.stroke({ color: 0xfff5b8, width: 0.14, alpha: 0.92 });

        const lbl = ensureLabel(usedLabels++);
        lbl.text = `👑 ${sh.hits}/${sh.hitsNeeded}`;
        lbl.position.set(sh.x, sh.y);
        lbl.visible = true;
      }

      // 5) 5 座皇家金钟（立体铜金圆钟 + 弹性缩放 + 领鸣光环）
      for (const b of snap.bumpers) {
        const spring = 1 + (b.hitFlash > 0 ? Math.sin((b.hitFlash / 0.42) * Math.PI) * 0.22 : 0);
        const r = b.radius * spring;
        if (b.isLead) {
          underGfx.circle(b.x, b.y, r + 0.55 + pulse * 0.25);
          underGfx.fill({ color: 0xffe45c, alpha: 0.22 + pulse * 0.16 });
          underGfx.circle(b.x, b.y, r + 0.38);
          underGfx.stroke({ color: 0xfff08a, width: 0.12, alpha: 0.85 });
        }
        // 投影
        overGfx.ellipse(b.x + 0.12, b.y + 0.16, r * 1.06, r * 1.02);
        overGfx.fill({ color: 0x241408, alpha: 0.42 });
        // 外圈铁箍
        overGfx.circle(b.x, b.y, r);
        overGfx.fill({ color: b.isLead ? 0xf5b726 : 0xb8762c });
        overGfx.stroke({ color: 0x2b1708, width: 0.1 });
        // 中层鎏金钟面
        overGfx.circle(b.x, b.y, r * 0.76);
        overGfx.fill({ color: b.hitFlash > 0 ? 0xfff6be : b.isLead ? 0xffe46b : 0xdfa24e });
        overGfx.stroke({ color: 0x6e4110, width: 0.06 });
        // 中心钟顶宝石
        overGfx.circle(b.x, b.y, r * 0.34);
        overGfx.fill({ color: b.isLead ? 0xfffbe0 : 0x8f4e14 });
        overGfx.circle(b.x - r * 0.12, b.y - r * 0.12, r * 0.12);
        overGfx.fill({ color: 0xffffff, alpha: 0.85 });
      }

      // 6) 圣徽翻牌靶（立起为亮翠/鎏金纹章盾牌，倒伏为凹槽底框）
      for (const t of snap.targets) {
        const tx = -t.ny;
        const ty = t.nx;
        const halfL = 0.68;
        const halfW = t.down ? 0.16 : 0.36;
        const pts = [
          t.x - tx * halfL - t.nx * halfW,
          t.y - ty * halfL - t.ny * halfW,
          t.x + tx * halfL - t.nx * halfW,
          t.y + ty * halfL - t.ny * halfW,
          t.x + tx * halfL + t.nx * halfW,
          t.y + ty * halfL + t.ny * halfW,
          t.x - tx * halfL + t.nx * halfW,
          t.y - ty * halfL + t.ny * halfW,
        ];
        if (t.down) {
          underGfx.poly(pts, true);
          underGfx.fill({ color: 0x2d1e10, alpha: 0.45 });
          underGfx.stroke({ color: 0x7c5a32, width: 0.06, alpha: 0.55 });
        } else {
          overGfx.poly(pts, true);
          overGfx.fill({ color: t.gilded ? 0xffe45c : t.flash > 0 ? 0xc4fff0 : 0x34d399 });
          overGfx.stroke({ color: 0x1b3b2d, width: 0.08 });
          overGfx.circle(t.x, t.y, 0.16);
          overGfx.fill({ color: 0xfffef0, alpha: 0.9 });
        }
      }

      // 7) 散落皇家金币珠
      for (const o of snap.orbs) {
        overGfx.circle(o.x + 0.05, o.y + 0.08, 0.38);
        overGfx.fill({ color: 0x2a1808, alpha: 0.35 });
        overGfx.circle(o.x, o.y, 0.36);
        overGfx.fill({ color: 0xffcf40 });
        overGfx.stroke({ color: 0x5c3608, width: 0.07 });
        overGfx.circle(o.x - 0.1, o.y - 0.1, 0.11);
        overGfx.fill({ color: 0xfff9d6, alpha: 0.9 });
      }

      // 8) 白银副弹珠 (Multiball) 与光迹尾流
      const mb = snap.multiball;
      if (mb.active) {
        for (let i = 0; i < mb.trail.length; i += 1) {
          const p = mb.trail[i]!;
          const a = (i + 1) / mb.trail.length;
          underGfx.circle(p.x, p.y, mb.radius * (0.35 + 0.55 * a));
          underGfx.fill({ color: 0x9eeeff, alpha: a * 0.28 });
        }
        overGfx.circle(mb.x + 0.08, mb.y + 0.1, mb.radius * 1.05);
        overGfx.fill({ color: 0x1a2634, alpha: 0.38 });
        overGfx.circle(mb.x, mb.y, mb.radius);
        overGfx.fill({ color: 0xd9f2ff });
        overGfx.stroke({ color: 0x26547c, width: 0.09 });
        overGfx.circle(mb.x - mb.radius * 0.28, mb.y - mb.radius * 0.28, mb.radius * 0.3);
        overGfx.fill({ color: 0xffffff, alpha: 0.95 });
      }

      // 9) 历史最高分金色幽灵残影
      if (snap.ghostPose?.active) {
        const gp = snap.ghostPose;
        underGfx.circle(gp.x, gp.y, 0.95);
        underGfx.fill({ color: 0xffe46b, alpha: 0.16 });
        underGfx.stroke({ color: 0xffe46b, width: 0.08, alpha: 0.52 });
        underGfx.moveTo(gp.x, gp.y);
        underGfx.lineTo(gp.x + gp.fx * 1.9, gp.y + gp.fy * 1.9);
        underGfx.stroke({ color: 0xfff099, width: 0.1, alpha: 0.58 });
      }

      // 10) 弹射冲击火花环
      for (const sp of snap.sparks) {
        const t = 1 - Math.max(0, sp.remain / Math.max(0.01, sp.life));
        const r = 0.4 + sp.radius * t;
        overGfx.circle(sp.x, sp.y, r);
        overGfx.stroke({ color: sp.color, width: 0.14 * (1 - t) + 0.03, alpha: (1 - t) * 0.85 });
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
