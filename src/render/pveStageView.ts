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

const LABEL_POOL_CAP = 18;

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
      let labelIdx = 0;

      // ================= 1. 地面机关、玄铁城门、导引箭头与 Boss 预警圈 =================
      // 东侧玄铁锁链营门（未破门前横贯南北阻截）
      if (pve.gateIntact) {
        const gx = pve.gateX;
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

      // 第二幕：爆炎火油车指向未破锁柱的地面流光导向箭头
      if (pve.act === 'act2_siege') {
        const openLocks = pve.gateLocks.filter((l) => !l.broken);
        for (const b of balls) {
          if (!b.inPlay || b.pveRole !== 'cart' || openLocks.length === 0) {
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
              underGfx.stroke({ color: 0xffb830, width: 0.14, cap: 'round', join: 'round', alpha: 0.42 + 0.35 * (1 - t) });
            }
          }
        }
      }

      // 战鼓士气连线 & Boss 锁魂铁链连线
      for (const link of pve.links) {
        if (link.kind === 'morale') {
          drawChainLine(underGfx, link.fromX, link.fromY, link.toX, link.toY, 0xffd43b, 0.08, 0.55 + pulse * 0.25);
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

      // ================= 2. PvE 兵种、战车、帅旗与主帅 Boss 俯视绘制 =================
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
          unitGfx.stroke({ color: 0xffd43b, width: 0.06, alpha: 0.72 });
        }

        if (role === 'minion') {
          // 轻甲刀盾步卒：赤褐肩甲 + 圆木盾 + 短矛 + 铁笠盔
          unitGfx.circle(x, y, r);
          unitGfx.fill({ color: 0x9e2f25 });
          unitGfx.stroke({ color: 0x28120d, width: 0.07 });

          // 短矛
          unitGfx.moveTo(x + ca * r * 0.2, y + sa * r * 0.2);
          unitGfx.lineTo(x + ca * (r + 0.44), y + sa * (r + 0.44));
          unitGfx.stroke({ color: 0xd8dee9, width: 0.08, cap: 'round' });

          // 侧挂圆木盾
          const sx = x + ca * r * 0.35 - sa * r * 0.52;
          const sy = y + sa * r * 0.35 + ca * r * 0.52;
          unitGfx.circle(sx, sy, r * 0.46);
          unitGfx.fill({ color: 0x8d5b2c });
          unitGfx.stroke({ color: 0xd9a441, width: 0.055 });

          // 铁笠顶盔
          unitGfx.circle(x, y, r * 0.54);
          unitGfx.fill({ color: 0x495057 });
          unitGfx.circle(x, y, r * 0.2);
          unitGfx.fill({ color: 0xced4da });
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

          drawHpStrip(unitGfx, x, y - r - 0.32, 1.25, 0.17, b.hp / b.maxHp, 0xff6b6b);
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
          labelIdx = placeLabel(labelIdx, x, y - r - 0.66, '★钩矛斩旗', 0xffe066, 0.0064);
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

          // 飘扬燕尾帅旗面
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

          // 双侧木车轮
          unitGfx.roundRect(x - r * 0.85, y - r * 1.04, r * 1.7, r * 0.26, 0.08);
          unitGfx.fill({ color: 0x3d2512 });
          unitGfx.roundRect(x - r * 0.85, y + r * 0.78, r * 1.7, r * 0.26, 0.08);
          unitGfx.fill({ color: 0x3d2512 });

          // 火油铁桶身
          unitGfx.roundRect(x - r * 0.92, y - r * 0.8, r * 1.84, r * 1.6, 0.38);
          unitGfx.fill({ color: blazing ? 0xd9480f : 0x8c3b16 });
          unitGfx.stroke({ color: 0x241208, width: 0.1 });

          // 黄铜铁箍与火芯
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
        } else if (role === 'boss') {
          // 主帅 Boss：重锤督军 · 铁屠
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

          // 血色大披风与玄铁巨躯
          unitGfx.circle(x - ca * 0.28, y - sa * 0.28, r * 1.04);
          unitGfx.fill({ color: 0x8a1c1c });
          unitGfx.circle(x, y, r);
          unitGfx.fill({ color: broken ? 0x6c3c28 : 0x2f343a });
          unitGfx.stroke({ color: broken ? 0xffbe0b : 0xd99b26, width: 0.13 });

          // 双肩尖刺重甲
          for (const side of [-1, 1] as const) {
            const px = x - sa * side * r * 0.78;
            const py = y + ca * side * r * 0.78;
            unitGfx.circle(px, py, r * 0.44);
            unitGfx.fill({ color: 0x495057 });
            unitGfx.stroke({ color: 0xd99b26, width: 0.08 });
          }

          // 巨型裂地攻城重锤
          const hx = x + ca * (r + 0.85) + sa * 0.35;
          const hy = y + sa * (r + 0.85) - ca * 0.35;
          unitGfx.moveTo(x - ca * 0.4, y - sa * 0.4);
          unitGfx.lineTo(hx, hy);
          unitGfx.stroke({ color: 0x5c3a1e, width: 0.18, cap: 'round' });
          unitGfx.roundRect(hx - 0.55, hy - 0.55, 1.1, 1.1, 0.16);
          unitGfx.fill({ color: 0x343a40 });
          unitGfx.stroke({ color: 0xf08c00, width: 0.09 });

          // 玄铁恶鬼双角头盔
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

          // 破防眩晕旋转金星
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
            broken ? '★ 落马破防 (伤害×2.15)!' : '★主目标·重锤督军 铁屠',
            broken ? 0xffe066 : 0xff6b6b,
            0.0082,
          );
        }
      }
    },
  };
}
