import { Container, Graphics, Text } from 'pixi.js';
import { LARGE_MAP_HEIGHT } from '../core/arenaBounds';
import type { BallBody } from '../core/ballBody';
import type { PveSnapshot } from '../core/pveTypes';

export type PveStageView = {
  under: Container;
  over: Container;
  sync: (pve: PveSnapshot | null, balls: readonly BallBody[], dt: number) => void;
  clear: () => void;
};

const LABEL_POOL_CAP = 24;

function makeTagText(): Text {
  const t = new Text({
    text: '',
    style: {
      fontFamily: 'ui-rounded, "PingFang SC", system-ui, sans-serif',
      fontSize: 48,
      fontWeight: '900',
      fill: 0xfff5cc,
      stroke: { color: 0x221106, width: 8, join: 'round' },
      align: 'center',
    },
  });
  t.anchor.set(0.5, 0.5);
  t.scale.set(0.0068);
  t.visible = false;
  t.eventMode = 'none';
  return t;
}

export function createPveStageView(): PveStageView {
  const under = new Container();
  under.eventMode = 'none';
  const over = new Container();
  over.eventMode = 'none';

  const underGfx = new Graphics();
  under.addChild(underGfx);

  const unitGfx = new Graphics();
  const labelsLayer = new Container();
  over.addChild(unitGfx, labelsLayer);

  const labelPool: Text[] = [];
  for (let i = 0; i < LABEL_POOL_CAP; i += 1) {
    const lbl = makeTagText();
    labelPool.push(lbl);
    labelsLayer.addChild(lbl);
  }

  let clock = 0;

  const hideAllLabels = (): void => {
    for (const l of labelPool) {
      l.visible = false;
    }
  };

  const placeLabel = (idx: number, x: number, y: number, str: string, color = 0xfff3bf, scale = 0.0068): number => {
    if (idx >= labelPool.length) {
      return idx;
    }
    const lbl = labelPool[idx];
    if (lbl.text !== str) {
      lbl.text = str;
    }
    if (lbl.style.fill !== color) {
      lbl.style.fill = color;
    }
    lbl.position.set(x, y);
    lbl.scale.set(scale);
    lbl.visible = true;
    return idx + 1;
  };

  const drawChainLine = (
    g: Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    width: number,
    alpha: number,
  ): void => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.2) {
      return;
    }
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke({ color: 0x1e130c, width: width * 1.7, alpha: alpha * 0.7 });
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke({ color, width, alpha });
    const links = Math.max(2, Math.floor(dist / 1.1));
    for (let i = 1; i < links; i += 1) {
      const t = i / links;
      g.circle(x0 + dx * t, y0 + dy * t, width * 1.35);
      g.fill({ color, alpha });
    }
  };

  const drawHpStrip = (
    g: Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    fillCol: number,
  ): void => {
    const r = Math.max(0, Math.min(1, ratio));
    g.roundRect(x - w * 0.5, y - h * 0.5, w, h, h * 0.45);
    g.fill({ color: 0x1c120b, alpha: 0.88 });
    g.stroke({ color: 0xf6d878, width: 0.035, alpha: 0.72 });
    if (r > 0.01) {
      g.roundRect(x - w * 0.5 + 0.03, y - h * 0.5 + 0.025, Math.max(0.06, (w - 0.06) * r), h - 0.05, h * 0.35);
      g.fill({ color: fillCol, alpha: 0.96 });
    }
  };

  return {
    under,
    over,
    clear() {
      underGfx.clear();
      unitGfx.clear();
      hideAllLabels();
    },
    sync(pve, balls, dt) {
      underGfx.clear();
      unitGfx.clear();
      hideAllLabels();

      if (!pve) {
        under.visible = false;
        over.visible = false;
        return;
      }
      under.visible = true;
      over.visible = true;
      clock += Math.max(0, Math.min(dt, 0.05));
      const pulse = 0.5 + 0.5 * Math.sin(clock * 5.2);
      const isCh2 = pve.chapterId === 'ch2_ring';
      let labelIdx = 0;

      // ================= 1. 地面机关、屏障门/星磁天幕、导引箭头与 Boss 预警圈 =================
      if (pve.gateIntact) {
        const gx = pve.gateX;
        if (isCh2) {
          // 第二章：星磁天幕力场障 + 2 座星陨重弩台
          underGfx.rect(gx - 0.38, 0.4, 0.76, LARGE_MAP_HEIGHT - 0.8);
          underGfx.fill({ color: 0x0d222c, alpha: 0.88 });
          underGfx.stroke({ color: 0x38d9a9, width: 0.09, alpha: 0.65 + pulse * 0.25 });

          underGfx.moveTo(gx, 0.6);
          underGfx.lineTo(gx, LARGE_MAP_HEIGHT - 0.6);
          underGfx.stroke({ color: 0x63e6be, width: 0.16, alpha: 0.48 + pulse * 0.32 });

          for (let y = 1.8; y < LARGE_MAP_HEIGHT - 1.2; y += 1.65) {
            underGfx.circle(gx, y, 0.22 + pulse * 0.05);
            underGfx.fill({ color: 0x96f2d7, alpha: 0.75 });
          }

          for (const lock of pve.gateLocks) {
            if (lock.broken) {
              underGfx.circle(lock.x, lock.y, 1.45);
              underGfx.fill({ color: 0x111f26, alpha: 0.78 });
              underGfx.circle(lock.x, lock.y, 0.82);
              underGfx.fill({ color: 0x20c997, alpha: 0.3 });
            } else {
              underGfx.circle(lock.x, lock.y, 1.85 + pulse * 0.25);
              underGfx.stroke({ color: 0x38d9a9, width: 0.12, alpha: 0.52 + pulse * 0.35 });
              underGfx.roundRect(lock.x - 1.28, lock.y - 1.28, 2.56, 2.56, 0.42);
              underGfx.fill({ color: 0x1b2d3a });
              underGfx.stroke({ color: 0x63e6be, width: 0.13 });
              // 弩臂与磁核
              underGfx.moveTo(lock.x - 0.55, lock.y - 1.05);
              underGfx.lineTo(lock.x - 1.35, lock.y);
              underGfx.lineTo(lock.x - 0.55, lock.y + 1.05);
              underGfx.stroke({ color: 0xd9a441, width: 0.16, cap: 'round', join: 'round' });
              underGfx.circle(lock.x, lock.y, 0.62);
              underGfx.fill({ color: 0x7950f2, alpha: 0.94 });
              underGfx.circle(lock.x, lock.y, 0.3);
              underGfx.fill({ color: 0x96f2d7 });
              if (pve.act === 'act2_orbs') {
                labelIdx = placeLabel(labelIdx, lock.x - 1.75, lock.y - 1.88, '★主目标·星陨弩台', 0x63e6be, 0.0072);
              }
            }
          }
        } else {
          // 第一章：东侧玄铁锁链营门
          underGfx.rect(gx - 0.36, 0.4, 0.72, LARGE_MAP_HEIGHT - 0.8);
          underGfx.fill({ color: 0x26211e, alpha: 0.92 });
          underGfx.stroke({ color: 0xd99b26, width: 0.08, alpha: 0.7 });

          for (let y = 1.6; y < LARGE_MAP_HEIGHT - 1.2; y += 1.45) {
            underGfx.roundRect(gx - 0.22, y, 0.44, 0.92, 0.14);
            underGfx.fill({ color: 0x5c544d });
            underGfx.stroke({ color: 0x1a1512, width: 0.05 });
          }

          for (const lock of pve.gateLocks) {
            if (lock.broken) {
              underGfx.circle(lock.x, lock.y, 1.45);
              underGfx.fill({ color: 0x201815, alpha: 0.75 });
              underGfx.circle(lock.x, lock.y, 0.85);
              underGfx.fill({ color: 0xff6b35, alpha: 0.35 });
            } else {
              underGfx.circle(lock.x, lock.y, 1.8 + pulse * 0.25);
              underGfx.stroke({ color: 0xff922b, width: 0.12, alpha: 0.5 + pulse * 0.35 });
              underGfx.circle(lock.x, lock.y, 1.32);
              underGfx.fill({ color: 0x3b2f2a });
              underGfx.stroke({ color: 0xffc048, width: 0.14 });
              underGfx.circle(lock.x, lock.y, 0.58);
              underGfx.fill({ color: 0xff922b, alpha: 0.92 });
              if (pve.act === 'act2_siege') {
                labelIdx = placeLabel(labelIdx, lock.x - 1.6, lock.y - 1.85, '★主目标·营门铁锁', 0xffb84d, 0.0072);
              }
            }
          }
        }
      }

      // 第二幕：爆炎火油车 / 星陨磁球 指向未破锁柱或重弩台的地面流光导向箭头
      if (pve.act === 'act2_siege' || pve.act === 'act2_orbs') {
        const openLocks = pve.gateLocks.filter((l) => !l.broken);
        const carrierRole = pve.act === 'act2_orbs' ? 'orb' : 'cart';
        const arrowColor = pve.act === 'act2_orbs' ? 0x38d9a9 : 0xffb830;
        for (const b of balls) {
          if (!b.inPlay || b.pveRole !== carrierRole || openLocks.length === 0) {
            continue;
          }
          const targetLock = openLocks.reduce((best, cur) =>
            Math.hypot(cur.x - b.x, cur.y - b.y) < Math.hypot(best.x - b.x, best.y - b.y) ? cur : best,
          );
          const dx = targetLock.x - b.x;
          const dy = targetLock.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 2.4) {
            const ux = dx / dist;
            const uy = dy / dist;
            const px = -uy;
            const py = ux;
            const steps = Math.min(7, Math.max(2, Math.floor(dist / 3.2)));
            const phaseShift = (clock * 1.8) % 1;
            for (let s = 0; s < steps; s += 1) {
              const t = (s + phaseShift) / steps;
              const cx = b.x + dx * (0.14 + t * 0.78);
              const cy = b.y + dy * (0.14 + t * 0.78);
              underGfx.moveTo(cx - ux * 0.45 + px * 0.48, cy - uy * 0.45 + py * 0.48);
              underGfx.lineTo(cx + ux * 0.42, cy + uy * 0.42);
              underGfx.lineTo(cx - ux * 0.45 - px * 0.48, cy - uy * 0.45 - py * 0.48);
              underGfx.stroke({ color: arrowColor, width: 0.14, cap: 'round', join: 'round', alpha: 0.44 + 0.36 * (1 - t) });
            }
          }
        }
      }

      // 新手引导：地面流光引导箭头（控马冲撞 / 越盾钩矛 / 盾冲推爆火药桶 / 蓄势弹射 / 必杀贯穿）
      if (pve.tutorial && balls[0]?.inPlay) {
        const p0 = balls[0];
        let fromPoint: { x: number; y: number } | null = null;
        let toPoint: { x: number; y: number } | null = null;
        let guideColor = 0xffe066;

        if (pve.act === 'tut_move') {
          const straw = balls.find((b) => b.inPlay && b.pveRole === 'strawDummy');
          if (straw) {
            fromPoint = p0;
            toPoint = straw;
          }
        } else if (pve.act === 'tut_skill1') {
          const drum = balls.find((b) => b.inPlay && b.pveRole === 'drummer');
          if (drum) {
            fromPoint = p0;
            toPoint = drum;
          }
        } else if (pve.act === 'tut_skill3') {
          const sh = balls.find((b) => b.inPlay && b.pveRole === 'shield');
          const bar = balls.find((b) => b.inPlay && b.pveRole === 'barrel');
          if (sh && bar) {
            fromPoint = sh;
            toPoint = bar;
            guideColor = 0xff922b;
          }
        } else if (pve.act === 'tut_skill4') {
          const hv = balls.find((b) => b.inPlay && b.pveRole === 'heavyDummy');
          if (hv) {
            fromPoint = p0;
            toPoint = hv;
            guideColor = 0x63e6be;
          }
        } else if (pve.act === 'tut_skill5') {
          const bs = balls.find((b) => b.inPlay && b.pveRole === 'boss');
          if (bs) {
            fromPoint = p0;
            toPoint = bs;
            guideColor = 0xffd43b;
            underGfx.roundRect(Math.min(p0.x, bs.x), 9.25, Math.abs(bs.x - p0.x) + 1.2, 1.5, 0.5);
            underGfx.fill({ color: 0xffd43b, alpha: 0.14 + pulse * 0.08 });
          }
        }

        if (fromPoint && toPoint) {
          const dx = toPoint.x - fromPoint.x;
          const dy = toPoint.y - fromPoint.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 1.8) {
            const ux = dx / dist;
            const uy = dy / dist;
            const px = -uy;
            const py = ux;
            const steps = Math.min(6, Math.max(2, Math.floor(dist / 2.2)));
            const phaseShift = (clock * 1.9) % 1;
            for (let s = 0; s < steps; s += 1) {
              const t = (s + phaseShift) / steps;
              const cx = fromPoint.x + dx * (0.16 + t * 0.72);
              const cy = fromPoint.y + dy * (0.16 + t * 0.72);
              underGfx.moveTo(cx - ux * 0.36 + px * 0.4, cy - uy * 0.36 + py * 0.4);
              underGfx.lineTo(cx + ux * 0.36, cy + uy * 0.36);
              underGfx.lineTo(cx - ux * 0.36 - px * 0.4, cy - uy * 0.36 - py * 0.4);
              underGfx.stroke({ color: guideColor, width: 0.13, cap: 'round', join: 'round', alpha: 0.5 + 0.35 * (1 - t) });
            }
          }
        }
      }

      // 战鼓士气连线 / 星磁谐振连线 / Boss 铁链与周天星核连线
      for (const link of pve.links) {
        if (link.kind === 'morale') {
          drawChainLine(underGfx, link.fromX, link.fromY, link.toX, link.toY, 0xffd43b, 0.08, 0.55 + pulse * 0.25);
        } else if (link.kind === 'astralTether') {
          drawChainLine(underGfx, link.fromX, link.fromY, link.toX, link.toY, 0x38d9a9, 0.09, 0.62 + pulse * 0.28);
        } else if (link.kind === 'starCoreLink') {
          drawChainLine(underGfx, link.fromX, link.fromY, link.toX, link.toY, 0xe599f7, 0.14, 0.9);
        } else {
          drawChainLine(underGfx, link.fromX, link.fromY, link.toX, link.toY, 0xda77f2, 0.16, 0.92);
        }
      }

      // Boss 危险预警红毯 / 震地圆环
      for (const tele of pve.telegraphs) {
        if (tele.kind === 'corridor') {
          const dx = tele.x1 - tele.x0;
          const dy = tele.y1 - tele.y0;
          const len = Math.hypot(dx, dy);
          if (len > 0.5) {
            const ux = dx / len;
            const uy = dy / len;
            const nx = -uy * tele.halfWidth;
            const ny = ux * tele.halfWidth;
            underGfx.moveTo(tele.x0 + nx, tele.y0 + ny);
            underGfx.lineTo(tele.x1 + nx, tele.y1 + ny);
            underGfx.lineTo(tele.x1 - nx, tele.y1 - ny);
            underGfx.lineTo(tele.x0 - nx, tele.y0 - ny);
            underGfx.closePath();
            underGfx.fill({ color: 0xe03131, alpha: 0.22 + tele.progress * 0.26 });
            underGfx.stroke({ color: 0xff6b6b, width: 0.11, alpha: 0.85 });

            // 充能进度前沿线
            const fx = tele.x0 + dx * tele.progress;
            const fy = tele.y0 + dy * tele.progress;
            underGfx.moveTo(tele.x0 + nx, tele.y0 + ny);
            underGfx.lineTo(fx + nx, fy + ny);
            underGfx.lineTo(fx - nx, fy - ny);
            underGfx.lineTo(tele.x0 - nx, tele.y0 - ny);
            underGfx.closePath();
            underGfx.fill({ color: 0xff4d4f, alpha: 0.28 });
          }
        } else if (tele.kind === 'quake') {
          underGfx.circle(tele.x, tele.y, tele.radius);
          underGfx.fill({ color: 0xc92a2a, alpha: 0.16 });
          underGfx.stroke({ color: 0xff8787, width: 0.12, alpha: 0.82 });
          underGfx.circle(tele.x, tele.y, tele.radius * tele.progress);
          underGfx.fill({ color: 0xe64980, alpha: 0.22 });
        }
      }

      // ================= 2. PvE 兵种、机关、帅旗/司南柱与主帅 Boss 俯视绘制 =================
      for (let i = 1; i < balls.length; i += 1) {
        const b = balls[i];
        if (!b.inPlay || !b.pveRole) {
          continue;
        }
        const role = b.pveRole;
        const x = b.x;
        const y = b.y;
        const r = b.radius;
        const tumble = b.pveTumbleRemain ?? 0;
        const ang = tumble > 0 ? clock * 16 + b.id : Math.atan2(b.facingY, b.facingX);
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);

        // 脚底投影
        unitGfx.ellipse(x, y + r * 0.18, r * 0.95, r * 0.78);
        unitGfx.fill({ color: 0x0f0a06, alpha: 0.34 });

        if (b.pveMoraleBuff) {
          unitGfx.circle(x, y, r + 0.16);
          unitGfx.stroke({ color: isCh2 ? 0x38d9a9 : 0xffd43b, width: 0.06, alpha: 0.75 });
        }

        if (role === 'minion') {
          if (isCh2) {
            // 第二章：星铁机关傀儡（玄青铜甲壳 + 双侧黄铜齿轮肩 + 青金磁核）
            unitGfx.circle(x, y, r);
            unitGfx.fill({ color: 0x243847 });
            unitGfx.stroke({ color: 0x0d1821, width: 0.07 });

            // 前探磁叉电极
            for (const side of [-0.35, 0.35] as const) {
              const px = x + ca * (r + 0.28) - sa * side * r;
              const py = y + sa * (r + 0.28) + ca * side * r;
              unitGfx.moveTo(x + ca * r * 0.4, y + sa * r * 0.4);
              unitGfx.lineTo(px, py);
              unitGfx.stroke({ color: 0x74c0fc, width: 0.07, cap: 'round' });
            }

            // 双肩黄铜齿轮环
            for (const side of [-1, 1] as const) {
              const gx2 = x - sa * side * r * 0.62;
              const gy2 = y + ca * side * r * 0.62;
              unitGfx.circle(gx2, gy2, r * 0.34);
              unitGfx.fill({ color: 0xb08938 });
              unitGfx.stroke({ color: 0x1b2631, width: 0.045 });
            }

            // 青翡磁核
            unitGfx.circle(x, y, r * 0.46);
            unitGfx.fill({ color: 0x15aabf });
            unitGfx.circle(x, y, r * 0.22);
            unitGfx.fill({ color: 0x96f2d7 });
          } else {
            // 第一章：轻甲刀盾步卒
            unitGfx.circle(x, y, r);
            unitGfx.fill({ color: 0x9e2f25 });
            unitGfx.stroke({ color: 0x28120d, width: 0.07 });

            unitGfx.moveTo(x + ca * r * 0.2, y + sa * r * 0.2);
            unitGfx.lineTo(x + ca * (r + 0.44), y + sa * (r + 0.44));
            unitGfx.stroke({ color: 0xd8dee9, width: 0.08, cap: 'round' });

            const sx = x + ca * r * 0.35 - sa * r * 0.52;
            const sy = y + sa * r * 0.35 + ca * r * 0.52;
            unitGfx.circle(sx, sy, r * 0.46);
            unitGfx.fill({ color: 0x8d5b2c });
            unitGfx.stroke({ color: 0xd9a441, width: 0.055 });

            unitGfx.circle(x, y, r * 0.54);
            unitGfx.fill({ color: 0x495057 });
            unitGfx.circle(x, y, r * 0.2);
            unitGfx.fill({ color: 0xced4da });
          }
        } else if (role === 'shield') {
          // 玄铁重盾卫：厚铁甲 + 正面±62°宽幅弧形玄铁塔盾
          unitGfx.circle(x, y, r * 0.92);
          unitGfx.fill({ color: 0x495663 });
          unitGfx.stroke({ color: 0x1c2228, width: 0.09 });

          unitGfx.circle(x, y, r * 0.52);
          unitGfx.fill({ color: 0x748290 });
          unitGfx.stroke({ color: 0x212529, width: 0.06 });

          if (b.pveShieldIntact) {
            const span = 1.08;
            const sr = r + 0.16;
            const a0 = ang - span;
            const a1 = ang + span;
            unitGfx.moveTo(x + Math.cos(a0) * sr, y + Math.sin(a0) * sr);
            unitGfx.arc(x, y, sr, a0, a1);
            unitGfx.stroke({ color: 0x1a2026, width: 0.32, cap: 'round' });
            unitGfx.moveTo(x + Math.cos(a0) * sr, y + Math.sin(a0) * sr);
            unitGfx.arc(x, y, sr, a0, a1);
            unitGfx.stroke({ color: 0xc5d1db, width: 0.2, cap: 'round' });
            const h0 = ang - span * 0.55;
            const h1 = ang + span * 0.55;
            unitGfx.moveTo(x + Math.cos(h0) * (sr + 0.03), y + Math.sin(h0) * (sr + 0.03));
            unitGfx.arc(x, y, sr + 0.03, h0, h1);
            unitGfx.stroke({ color: 0xffd43b, width: 0.08, cap: 'round' });
          }

          if (!pve.tutorial || pve.act === 'tut_skill3') {
            drawHpStrip(unitGfx, x, y - r - 0.32, 1.25, 0.17, b.hp / b.maxHp, 0xff6b6b);
          }
          if (pve.tutorial && pve.act === 'tut_skill3') {
            labelIdx = placeLabel(labelIdx, x, y - r - 0.68, '★按[3]+左键推撞火药桶→', 0xffb84d, 0.0068);
          }
        } else if (role === 'drummer') {
          // 战鼓护旗官：金袍 + 双侧赤金战鼓 + 钩矛高优标记
          unitGfx.circle(x, y, r + 0.28 + pulse * 0.14);
          unitGfx.stroke({ color: 0xffd43b, width: 0.07, alpha: 0.65 });

          unitGfx.circle(x, y, r * 0.92);
          unitGfx.fill({ color: 0xc97a16 });
          unitGfx.stroke({ color: 0x2d1806, width: 0.09 });

          for (const side of [-1, 1] as const) {
            const dx = x - sa * side * r * 0.68;
            const dy = y + ca * side * r * 0.68;
            unitGfx.circle(dx, dy, r * 0.42);
            unitGfx.fill({ color: 0xfaf0ca });
            unitGfx.stroke({ color: 0xb02a2a, width: 0.08 });
          }
          unitGfx.circle(x, y, r * 0.46);
          unitGfx.fill({ color: 0xffd43b });

          drawHpStrip(unitGfx, x, y - r - 0.3, 1.2, 0.16, b.hp / b.maxHp, 0xffca3a);
          labelIdx = placeLabel(
            labelIdx,
            x,
            y - r - 0.66,
            pve.tutorial ? '★按[1]+左键越盾钩我!' : '★钩矛斩旗',
            0xffe066,
            pve.tutorial ? 0.007 : 0.0064,
          );
        } else if (role === 'resonator') {
          // 第二章：星磁谐振师（星蓝法袍 + 旋转星盘环 + 破阵提示）
          unitGfx.circle(x, y, r + 0.28 + pulse * 0.14);
          unitGfx.stroke({ color: 0x38d9a9, width: 0.07, alpha: 0.72 });

          unitGfx.circle(x, y, r * 0.92);
          unitGfx.fill({ color: 0x195685 });
          unitGfx.stroke({ color: 0x0b2239, width: 0.09 });

          const orbAng = clock * 3.4 + b.id;
          for (const side of [0, Math.PI] as const) {
            const ox = x + Math.cos(orbAng + side) * r * 0.78;
            const oy = y + Math.sin(orbAng + side) * r * 0.78;
            unitGfx.circle(ox, oy, r * 0.32);
            unitGfx.fill({ color: 0x63e6be });
            unitGfx.stroke({ color: 0x102a43, width: 0.06 });
          }
          unitGfx.circle(x, y, r * 0.44);
          unitGfx.fill({ color: 0x96f2d7 });

          drawHpStrip(unitGfx, x, y - r - 0.3, 1.24, 0.16, b.hp / b.maxHp, 0x38d9a9);
          labelIdx = placeLabel(labelIdx, x, y - r - 0.66, '★辉环/斥波破阵', 0x63e6be, 0.0064);
        } else if (role === 'flag') {
          // 敌营帅旗木楼台（第一幕主目标：高亮金环与主目标标牌）
          underGfx.circle(x, y, 4.4);
          underGfx.stroke({ color: 0xffca3a, width: 0.11, alpha: 0.42 + pulse * 0.22 });
          unitGfx.circle(x, y, r + 0.28 + pulse * 0.14);
          unitGfx.stroke({ color: 0xffe066, width: 0.1, alpha: 0.85 });

          unitGfx.roundRect(x - r, y - r, r * 2, r * 2, 0.28);
          unitGfx.fill({ color: 0x5c3a1e });
          unitGfx.stroke({ color: 0x261509, width: 0.11 });

          unitGfx.circle(x, y, r * 0.72);
          unitGfx.fill({ color: 0xb02a2a });
          unitGfx.stroke({ color: 0xf4c430, width: 0.1 });

          const wave = Math.sin(clock * 6 + x) * 0.18;
          unitGfx.moveTo(x, y - 0.15);
          unitGfx.lineTo(x + 1.55, y - 0.52 + wave);
          unitGfx.lineTo(x + 1.22, y + 0.02 + wave);
          unitGfx.lineTo(x + 1.55, y + 0.48 + wave);
          unitGfx.lineTo(x, y + 0.22);
          unitGfx.closePath();
          unitGfx.fill({ color: 0xe03131 });
          unitGfx.stroke({ color: 0xffd43b, width: 0.06 });

          unitGfx.circle(x, y, 0.22);
          unitGfx.fill({ color: 0xffe066 });

          drawHpStrip(unitGfx, x, y - r - 0.4, 1.95, 0.23, b.hp / b.maxHp, 0xffca3a);
          labelIdx = placeLabel(labelIdx, x, y - r - 0.84, `★主目标·${b.label}`, 0xffe066, 0.0074);
        } else if (role === 'pylon') {
          // 第二章第一幕主目标：司南导流柱（4.1 格感应磁环 + 360°充能圆弧 + 旋转黄金司南勺）
          const charge = Math.max(0, Math.min(1, b.pveChargeRatio ?? 0));
          underGfx.circle(x, y, 4.1);
          underGfx.fill({ color: 0x20c997, alpha: 0.05 + charge * 0.09 });
          underGfx.stroke({ color: charge > 0.02 ? 0x63e6be : 0xffca3a, width: 0.11, alpha: 0.42 + pulse * 0.24 });

          unitGfx.circle(x, y, r + 0.34);
          unitGfx.stroke({ color: 0x12262e, width: 0.22, alpha: 0.72 });
          if (charge > 0.01) {
            const p0 = -Math.PI / 2;
            const sweep = Math.PI * 2 * charge;
            unitGfx.moveTo(x + Math.cos(p0) * (r + 0.34), y + Math.sin(p0) * (r + 0.34));
            unitGfx.arc(x, y, r + 0.34, p0, p0 + sweep);
            unitGfx.stroke({ color: 0x63e6be, width: 0.16, cap: 'round', alpha: 0.96 });
          }

          unitGfx.roundRect(x - r, y - r, r * 2, r * 2, 0.32);
          unitGfx.fill({ color: 0x1b2e38 });
          unitGfx.stroke({ color: 0xd9a441, width: 0.11 });

          unitGfx.circle(x, y, r * 0.74);
          unitGfx.fill({ color: 0x12454c });
          unitGfx.stroke({ color: 0x63e6be, width: 0.09 });

          // 旋转黄金司南磁勺
          const spoonAng = clock * (1.8 + charge * 5.2) + x;
          const sx = Math.cos(spoonAng);
          const sy = Math.sin(spoonAng);
          unitGfx.moveTo(x - sx * r * 0.58, y - sy * r * 0.58);
          unitGfx.lineTo(x + sx * r * 0.66, y + sy * r * 0.66);
          unitGfx.stroke({ color: 0xffd43b, width: 0.16, cap: 'round' });
          unitGfx.circle(x - sx * r * 0.24, y - sy * r * 0.24, 0.3);
          unitGfx.fill({ color: 0xffe066 });
          unitGfx.circle(x, y, 0.16);
          unitGfx.fill({ color: 0x96f2d7 });

          const pct = Math.round(charge * 100);
          labelIdx = placeLabel(
            labelIdx,
            x,
            y - r - 0.74,
            `★主目标·${b.label} ${pct}%`,
            charge > 0.05 ? 0x63e6be : 0xffe066,
            0.0074,
          );
        } else if (role === 'cart') {
          // 爆炎火油滚桶车：车轮 + 铜箍火药巨桶 + 烈焰尾迹
          const blazing = (b.pveBlazeRemain ?? 0) > 0;
          if (blazing) {
            const vLen = Math.hypot(b.vx, b.vy) || 1;
            const tx = -b.vx / vLen;
            const ty = -b.vy / vLen;
            unitGfx.circle(x + tx * 0.9, y + ty * 0.9, r * 0.95);
            unitGfx.fill({ color: 0xff6b35, alpha: 0.58 });
            unitGfx.circle(x + tx * 1.55, y + ty * 1.55, r * 0.65);
            unitGfx.fill({ color: 0xffbe0b, alpha: 0.45 });
          }

          unitGfx.circle(x, y, r + 0.22 + pulse * 0.15);
          unitGfx.stroke({ color: 0xff922b, width: 0.08, alpha: 0.72 });

          unitGfx.roundRect(x - r * 0.85, y - r * 1.04, r * 1.7, r * 0.26, 0.08);
          unitGfx.fill({ color: 0x3d2512 });
          unitGfx.roundRect(x - r * 0.85, y + r * 0.78, r * 1.7, r * 0.26, 0.08);
          unitGfx.fill({ color: 0x3d2512 });

          unitGfx.roundRect(x - r * 0.92, y - r * 0.8, r * 1.84, r * 1.6, 0.38);
          unitGfx.fill({ color: blazing ? 0xd9480f : 0x8c3b16 });
          unitGfx.stroke({ color: 0x241208, width: 0.1 });

          unitGfx.rect(x - r * 0.52, y - r * 0.78, 0.18, r * 1.56);
          unitGfx.rect(x + r * 0.34, y - r * 0.78, 0.18, r * 1.56);
          unitGfx.fill({ color: 0xf4c430 });

          unitGfx.circle(x, y, 0.36 + pulse * 0.08);
          unitGfx.fill({ color: 0xffbe0b });
          unitGfx.circle(x, y, 0.18);
          unitGfx.fill({ color: 0xfff3bf });

          labelIdx = placeLabel(
            labelIdx,
            x,
            y - r - 0.52,
            blazing ? '🔥爆炎冲门!' : '★推车轰门→',
            0xffb84d,
            0.007,
          );
        } else if (role === 'orb') {
          // 第二章第二幕：星陨磁球（紫青悬浮电浆球 + 超导彗尾 + 斥波弹射提示）
          const blazing = (b.pveBlazeRemain ?? 0) > 0;
          if (blazing) {
            const vLen = Math.hypot(b.vx, b.vy) || 1;
            const tx = -b.vx / vLen;
            const ty = -b.vy / vLen;
            unitGfx.circle(x + tx * 0.95, y + ty * 0.95, r * 0.92);
            unitGfx.fill({ color: 0x38d9a9, alpha: 0.62 });
            unitGfx.circle(x + tx * 1.65, y + ty * 1.65, r * 0.62);
            unitGfx.fill({ color: 0x9775fa, alpha: 0.48 });
          }

          unitGfx.circle(x, y, r + 0.26 + pulse * 0.16);
          unitGfx.stroke({ color: 0x63e6be, width: 0.09, alpha: 0.82 });

          unitGfx.circle(x, y, r);
          unitGfx.fill({ color: blazing ? 0x5f3dc4 : 0x36235c });
          unitGfx.stroke({ color: 0x38d9a9, width: 0.11 });

          const ringAng = clock * 4.2 + b.id;
          unitGfx.ellipse(x, y, r * 0.88, r * 0.42);
          unitGfx.stroke({ color: 0x96f2d7, width: 0.07, alpha: 0.85 });
          unitGfx.circle(x + Math.cos(ringAng) * r * 0.72, y + Math.sin(ringAng) * r * 0.72, 0.16);
          unitGfx.fill({ color: 0xffe066 });

          unitGfx.circle(x, y, 0.38 + pulse * 0.08);
          unitGfx.fill({ color: 0x63e6be });
          unitGfx.circle(x, y, 0.18);
          unitGfx.fill({ color: 0xe6fcf5 });

          labelIdx = placeLabel(
            labelIdx,
            x,
            y - r - 0.54,
            blazing ? '⚡超导轰弩!' : '★斥波弹射轰弩→',
            0x63e6be,
            0.007,
          );
        } else if (role === 'scout') {
          // 赤羽传令快马
          unitGfx.circle(x, y, r + 0.3 + pulse * 0.18);
          unitGfx.stroke({ color: 0xffb703, width: 0.09, alpha: 0.85 });

          unitGfx.ellipse(x, y, r * 1.12, r * 0.78);
          unitGfx.fill({ color: 0x3b281e });
          unitGfx.stroke({ color: 0xf59f00, width: 0.09 });

          unitGfx.circle(x + ca * 0.2, y + sa * 0.2, r * 0.48);
          unitGfx.fill({ color: 0xe8590c });
          unitGfx.moveTo(x, y);
          unitGfx.lineTo(x - ca * 1.35, y - sa * 1.35);
          unitGfx.stroke({ color: 0xffd43b, width: 0.14, cap: 'round' });

          drawHpStrip(unitGfx, x, y - r - 0.32, 1.3, 0.17, b.hp / b.maxHp, 0xffbe0b);
          labelIdx = placeLabel(labelIdx, x, y - r - 0.72, '! 钩矛截杀传令骑', 0xffe066, 0.0068);
        } else if (role === 'shuttle') {
          // 第二章紧急军令：失控星梭（流线金青星梭 + 双尾等离子焰 + 囚环截停提示）
          unitGfx.circle(x, y, r + 0.32 + pulse * 0.18);
          unitGfx.stroke({ color: 0xffd43b, width: 0.09, alpha: 0.88 });

          unitGfx.moveTo(x + ca * r * 1.28, y + sa * r * 1.28);
          unitGfx.lineTo(x - ca * r * 0.85 - sa * r * 0.92, y - sa * r * 0.85 + ca * r * 0.92);
          unitGfx.lineTo(x - ca * r * 0.45, y - sa * r * 0.45);
          unitGfx.lineTo(x - ca * r * 0.85 + sa * r * 0.92, y - sa * r * 0.85 - ca * r * 0.92);
          unitGfx.closePath();
          unitGfx.fill({ color: 0x1a3a4a });
          unitGfx.stroke({ color: 0xffca3a, width: 0.1 });

          unitGfx.circle(x + ca * 0.18, y + sa * 0.18, r * 0.42);
          unitGfx.fill({ color: 0x63e6be });
          unitGfx.moveTo(x - ca * r * 0.55, y - sa * r * 0.55);
          unitGfx.lineTo(x - ca * 1.55, y - sa * 1.55);
          unitGfx.stroke({ color: 0x38d9a9, width: 0.16, cap: 'round' });

          drawHpStrip(unitGfx, x, y - r - 0.34, 1.32, 0.17, b.hp / b.maxHp, 0xffbe0b);
          labelIdx = placeLabel(labelIdx, x, y - r - 0.74, '! 囚环截停星梭', 0xffe066, 0.0068);
        } else if (role === 'chainGuard') {
          // 护法铁链卫（用【钩矛】即可一键扯断铁链破防）
          unitGfx.circle(x, y, r + 0.28 + pulse * 0.14);
          unitGfx.stroke({ color: 0xf0abfc, width: 0.1, alpha: 0.9 });

          unitGfx.circle(x, y, r * 0.94);
          unitGfx.fill({ color: 0x5f3dc4 });
          unitGfx.stroke({ color: 0x211138, width: 0.09 });
          unitGfx.circle(x, y, r * 0.45);
          unitGfx.fill({ color: 0xf3d9fa });

          drawHpStrip(unitGfx, x, y - r - 0.3, 1.2, 0.16, b.hp / b.maxHp, 0xe599f7);
          labelIdx = placeLabel(labelIdx, x, y - r - 0.68, '★用【钩矛】扯断!', 0xffdeeb, 0.0072);
        } else if (role === 'starCore') {
          // 第二章第三幕：周天星核浮游炮（用【斥波 / 沉磁井】一键反震破防）
          unitGfx.circle(x, y, r + 0.28 + pulse * 0.16);
          unitGfx.stroke({ color: 0xe599f7, width: 0.1, alpha: 0.92 });

          unitGfx.circle(x, y, r * 0.92);
          unitGfx.fill({ color: 0x6741d9 });
          unitGfx.stroke({ color: 0x63e6be, width: 0.09 });

          const starSpin = clock * 3.8 + b.id;
          for (let k = 0; k < 4; k += 1) {
            const ka = starSpin + (k * Math.PI) / 2;
            unitGfx.moveTo(x, y);
            unitGfx.lineTo(x + Math.cos(ka) * r * 1.12, y + Math.sin(ka) * r * 1.12);
            unitGfx.stroke({ color: 0x96f2d7, width: 0.1, cap: 'round' });
          }
          unitGfx.circle(x, y, r * 0.42);
          unitGfx.fill({ color: 0xf3d9fa });

          drawHpStrip(unitGfx, x, y - r - 0.3, 1.2, 0.16, b.hp / b.maxHp, 0xe599f7);
          labelIdx = placeLabel(labelIdx, x, y - r - 0.68, '★用【斥波】反震!', 0xffdeeb, 0.0072);
        } else if (role === 'boss') {
          const broken = !!b.pveBossBroken;
          const postureRatio = pve.boss ? pve.boss.posture / Math.max(1, pve.boss.maxPosture) : 1;

          // 脚底白金架势护甲环（破防时碎裂变亮金闪烁圈）
          if (broken) {
            unitGfx.circle(x, y, r + 0.42 + pulse * 0.16);
            unitGfx.stroke({ color: 0xffd43b, width: 0.14, alpha: 0.9 });
          } else if (postureRatio > 0.01) {
            const pr = r + 0.34;
            unitGfx.circle(x, y, pr);
            unitGfx.stroke({ color: 0x1c1917, width: 0.22, alpha: 0.65 });
            const sweep = Math.PI * 2 * postureRatio;
            const p0 = -Math.PI / 2;
            unitGfx.moveTo(x + Math.cos(p0) * pr, y + Math.sin(p0) * pr);
            unitGfx.arc(x, y, pr, p0, p0 + sweep);
            unitGfx.stroke({ color: 0xf8f9fa, width: 0.14, cap: 'round', alpha: 0.94 });
          }

          if (isCh2) {
            // 第二章主帅 Boss：司南星兽 · 天枢（星磁青铜巨兽 + 旋转浑天星盘 + 双极磁角 + 星核胸炉）
            const astroAng = clock * (broken ? 0.6 : 2.1);
            unitGfx.circle(x, y, r * 1.12);
            unitGfx.stroke({ color: broken ? 0xffca3a : 0xd9a441, width: 0.11, alpha: 0.8 });
            for (let k = 0; k < 4; k += 1) {
              const ka = astroAng + (k * Math.PI) / 2;
              unitGfx.circle(x + Math.cos(ka) * r * 1.12, y + Math.sin(ka) * r * 1.12, 0.2);
              unitGfx.fill({ color: 0x63e6be });
            }

            unitGfx.circle(x, y, r);
            unitGfx.fill({ color: broken ? 0x3b4252 : 0x172a3a });
            unitGfx.stroke({ color: broken ? 0xffbe0b : 0x38d9a9, width: 0.14 });

            // 双侧磁极肩甲
            for (const side of [-1, 1] as const) {
              const px = x - sa * side * r * 0.8;
              const py = y + ca * side * r * 0.8;
              unitGfx.circle(px, py, r * 0.44);
              unitGfx.fill({ color: 0x243b53 });
              unitGfx.stroke({ color: side > 0 ? 0x38d9a9 : 0x9775fa, width: 0.09 });
            }

            // 前探双极雷磁巨角
            for (const side of [-1, 1] as const) {
              const bx = x + ca * r * 0.35 - sa * side * 0.58;
              const by = y + sa * r * 0.35 + ca * side * 0.58;
              unitGfx.moveTo(bx, by);
              unitGfx.lineTo(bx + ca * 0.95 - sa * side * 0.34, by + sa * 0.95 + ca * side * 0.34);
              unitGfx.stroke({ color: side > 0 ? 0x63e6be : 0xffe066, width: 0.16, cap: 'round' });
            }

            // 核心浑天磁炉
            unitGfx.circle(x, y, r * 0.56);
            unitGfx.fill({ color: 0x36235c });
            unitGfx.stroke({ color: 0xd9a441, width: 0.09 });
            unitGfx.circle(x, y, r * 0.3 + pulse * 0.06);
            unitGfx.fill({ color: broken ? 0xffbe0b : 0x63e6be });

            if (broken) {
              for (let s = 0; s < 3; s += 1) {
                const sa2 = clock * 4.8 + (s * Math.PI * 2) / 3;
                unitGfx.circle(x + Math.cos(sa2) * 1.15, y + Math.sin(sa2) * 1.15, 0.2);
                unitGfx.fill({ color: 0xffe066 });
              }
            }

            labelIdx = placeLabel(
              labelIdx,
              x,
              y - r - 0.6,
              broken ? '★ 磁核过载破防 (伤害×2.25)!' : '★主目标·司南星兽',
              broken ? 0xffe066 : 0xff6b6b,
              0.0082,
            );
          } else {
            // 第一章主帅 Boss：重锤督军 · 铁屠
            unitGfx.circle(x - ca * 0.28, y - sa * 0.28, r * 1.04);
            unitGfx.fill({ color: 0x8a1c1c });
            unitGfx.circle(x, y, r);
            unitGfx.fill({ color: broken ? 0x6c3c28 : 0x2f343a });
            unitGfx.stroke({ color: broken ? 0xffbe0b : 0xd99b26, width: 0.13 });

            for (const side of [-1, 1] as const) {
              const px = x - sa * side * r * 0.78;
              const py = y + ca * side * r * 0.78;
              unitGfx.circle(px, py, r * 0.44);
              unitGfx.fill({ color: 0x495057 });
              unitGfx.stroke({ color: 0xd99b26, width: 0.08 });
            }

            const hx = x + ca * (r + 0.85) + sa * 0.35;
            const hy = y + sa * (r + 0.85) - ca * 0.35;
            unitGfx.moveTo(x - ca * 0.4, y - sa * 0.4);
            unitGfx.lineTo(hx, hy);
            unitGfx.stroke({ color: 0x5c3a1e, width: 0.18, cap: 'round' });
            unitGfx.roundRect(hx - 0.55, hy - 0.55, 1.1, 1.1, 0.16);
            unitGfx.fill({ color: 0x343a40 });
            unitGfx.stroke({ color: 0xf08c00, width: 0.09 });

            unitGfx.circle(x, y, r * 0.55);
            unitGfx.fill({ color: 0x212529 });
            unitGfx.stroke({ color: 0xffc048, width: 0.08 });
            for (const side of [-1, 1] as const) {
              const bx = x - sa * side * 0.52;
              const by = y + ca * side * 0.52;
              unitGfx.moveTo(bx, by);
              unitGfx.lineTo(bx + ca * 0.75 - sa * side * 0.42, by + sa * 0.75 + ca * side * 0.42);
              unitGfx.stroke({ color: 0xffe066, width: 0.14, cap: 'round' });
            }

            if (broken) {
              for (let s = 0; s < 3; s += 1) {
                const sa2 = clock * 4.8 + (s * Math.PI * 2) / 3;
                unitGfx.circle(x + Math.cos(sa2) * 1.1, y + Math.sin(sa2) * 1.1, 0.2);
                unitGfx.fill({ color: 0xffe066 });
              }
            }

            labelIdx = placeLabel(
              labelIdx,
              x,
              y - r - 0.58,
              pve.tutorial
                ? '★按[5]+左键必杀贯穿!'
                : broken
                  ? '★ 落马破防 (伤害×2.15)!'
                  : '★主目标·重锤督军 铁屠',
              pve.tutorial || broken ? 0xffe066 : 0xff6b6b,
              pve.tutorial ? 0.0076 : 0.0082,
            );
          }
        } else if (role === 'strawDummy') {
          // 新手引导第 1 课：草人靶桩（木横担 + 金黄束草身 + 红白牛眼靶心）
          unitGfx.circle(x, y, r + 0.24 + pulse * 0.14);
          unitGfx.stroke({ color: 0xffe066, width: 0.09, alpha: 0.86 });

          unitGfx.roundRect(x - r * 1.18, y - 0.14, r * 2.36, 0.28, 0.08);
          unitGfx.fill({ color: 0x6b4423 });
          unitGfx.stroke({ color: 0x2d1808, width: 0.06 });

          unitGfx.circle(x, y, r * 0.9);
          unitGfx.fill({ color: 0xd9a441 });
          unitGfx.stroke({ color: 0x5c3a16, width: 0.09 });

          unitGfx.circle(x, y, r * 0.58);
          unitGfx.fill({ color: 0xf8f9fa });
          unitGfx.circle(x, y, r * 0.36);
          unitGfx.fill({ color: 0xe03131 });
          unitGfx.circle(x, y, r * 0.16);
          unitGfx.fill({ color: 0xffd43b });

          labelIdx = placeLabel(labelIdx, x, y - r - 0.62, '★移动鼠标撞碎草人靶', 0xffe066, 0.0072);
        } else if (role === 'barrel') {
          // 新手引导第 4 课：爆炎火药桶（赤漆铁箍火药圆桶 + 闪烁引信）
          underGfx.circle(x, y, 2.55);
          underGfx.fill({ color: 0xff6b35, alpha: 0.08 + pulse * 0.05 });
          underGfx.stroke({ color: 0xff922b, width: 0.09, alpha: 0.5 + pulse * 0.3 });

          unitGfx.circle(x, y, r);
          unitGfx.fill({ color: 0x9c2b1c });
          unitGfx.stroke({ color: 0x241008, width: 0.1 });

          unitGfx.circle(x, y, r * 0.72);
          unitGfx.stroke({ color: 0xf4c430, width: 0.11 });

          unitGfx.circle(x, y, 0.34 + pulse * 0.1);
          unitGfx.fill({ color: 0xff922b });
          unitGfx.circle(x, y, 0.16);
          unitGfx.fill({ color: 0xfff3bf });

          labelIdx = placeLabel(labelIdx, x, y - r - 0.58, '🔥爆炎火药桶', 0xffb84d, 0.0072);
        } else if (role === 'heavyDummy') {
          // 新手引导第 5 课：重装玄甲靶（外圈旋转金甲护盾片，唯有 4 键蓄势超高速弹射可破）
          unitGfx.circle(x, y, r + 0.34 + pulse * 0.14);
          unitGfx.stroke({ color: 0x63e6be, width: 0.1, alpha: 0.85 });

          const plateAng = clock * 2.2;
          for (let k = 0; k < 4; k += 1) {
            const a0 = plateAng + (k * Math.PI) / 2 - 0.28;
            const a1 = plateAng + (k * Math.PI) / 2 + 0.28;
            const pr = r + 0.16;
            unitGfx.moveTo(x + Math.cos(a0) * pr, y + Math.sin(a0) * pr);
            unitGfx.arc(x, y, pr, a0, a1);
            unitGfx.stroke({ color: 0xffd43b, width: 0.2, cap: 'round' });
          }

          unitGfx.circle(x, y, r * 0.94);
          unitGfx.fill({ color: 0x3b4252 });
          unitGfx.stroke({ color: 0xd99b26, width: 0.12 });
          unitGfx.circle(x, y, r * 0.48);
          unitGfx.fill({ color: 0xf4c430 });

          labelIdx = placeLabel(labelIdx, x, y - r - 0.68, '★按[4]蓄势极速破甲!', 0x63e6be, 0.0072);
        }
      }
    },
  };
}
