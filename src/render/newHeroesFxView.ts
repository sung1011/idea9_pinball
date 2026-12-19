import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import {
  galeSideScytheActive,
  mirrorLightBladeBonusReach,
  spearAimDir,
  spearTipReachOf,
} from '../core/collisionDamage';
import {
  listGaleBoomerangs,
  listGaleBursts,
  listGaleCyclones,
  listGaleSlipstreams,
  listGaleStormUlts,
} from '../core/galeFields';
import {
  listPrismBoards,
  listPrismBursts,
  listPrismShuttles,
  listPrismUltStates,
} from '../core/prismFields';
import {
  listQuakeBursts,
  listQuakeFissures,
  listQuakeRubbles,
} from '../core/quakeFields';
import { GALE_BOOMERANG, GALE_ULT } from '../heroes/galeKit';

export type NewHeroesFxView = {
  under: Container;
  over: Container;
  sync: (balls: readonly BallBody[], dt: number) => void;
};

function drawCrescentScythe(
  g: Graphics,
  cx: number,
  cy: number,
  angle: number,
  scale: number,
  empowered: boolean,
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const tx = (lx: number, ly: number) => cx + (lx * cos - ly * sin) * scale;
  const ty = (lx: number, ly: number) => cy + (lx * sin + ly * cos) * scale;

  g.circle(cx, cy, 0.72 * scale);
  g.stroke({
    color: empowered ? 0x6ee7b7 : 0x5eead4,
    width: 0.055 * scale,
    alpha: empowered ? 0.62 : 0.42,
  });

  // 双叶旋风弯镰刃
  for (const sign of [1, -1] as const) {
    g.moveTo(tx(0, 0), ty(0, 0));
    g.quadraticCurveTo(
      tx(0.55 * sign, -0.45 * sign),
      ty(0.55 * sign, -0.45 * sign),
      tx(0.86 * sign, 0.25 * sign),
      ty(0.86 * sign, 0.25 * sign),
    );
    g.quadraticCurveTo(
      tx(0.35 * sign, 0.08 * sign),
      ty(0.35 * sign, 0.08 * sign),
      tx(0, 0),
      ty(0, 0),
    );
    g.closePath();
    g.fill({ color: 0xe0fdfa, alpha: 0.94 });
    g.stroke({ color: 0x0f3d3e, width: 0.042, join: 'round', alpha: 0.9 });
  }
  g.circle(cx, cy, 0.14 * scale);
  g.fill({ color: 0x2dd4bf, alpha: 0.96 });
}

export function createNewHeroesFxView(): NewHeroesFxView {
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
    sync(balls, dt) {
      clock += Math.max(0, dt);
      underGfx.clear();
      overGfx.clear();

      // 1) 震锤：岩裂沟壑（2·裂地）与碎石减速环（5·陨星贯阵）
      for (const f of listQuakeFissures()) {
        const ratio = Math.max(0, Math.min(1, f.remain / Math.max(0.01, f.duration)));
        const dx = f.x1 - f.x0;
        const dy = f.y1 - f.y0;
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * f.halfWidth;
        const ny = (dx / len) * f.halfWidth;

        underGfx.moveTo(f.x0 + nx, f.y0 + ny);
        underGfx.lineTo(f.x1 + nx, f.y1 + ny);
        underGfx.lineTo(f.x1 - nx, f.y1 - ny);
        underGfx.lineTo(f.x0 - nx, f.y0 - ny);
        underGfx.closePath();
        underGfx.fill({ color: 0x3b1f0e, alpha: 0.45 * ratio });
        underGfx.stroke({ color: 0xd96b27, width: 0.065, alpha: 0.72 * ratio });

        // 中央熔岩裂纹锯齿线
        const segs = 6;
        underGfx.moveTo(f.x0, f.y0);
        for (let s = 1; s <= segs; s += 1) {
          const t = s / segs;
          const jag = s < segs ? (s % 2 === 0 ? 0.24 : -0.24) : 0;
          underGfx.lineTo(f.x0 + dx * t + (nx / f.halfWidth) * jag, f.y0 + dy * t + (ny / f.halfWidth) * jag);
        }
        underGfx.stroke({ color: 0xffc94d, width: 0.085, cap: 'round', alpha: 0.88 * ratio });
      }

      for (const r of listQuakeRubbles()) {
        const ratio = Math.max(0, Math.min(1, r.remain / Math.max(0.01, r.duration)));
        underGfx.circle(r.x, r.y, r.radius);
        underGfx.fill({ color: 0x4a2410, alpha: 0.24 * ratio });
        underGfx.stroke({ color: 0xea7525, width: 0.08, alpha: 0.74 * ratio });
        underGfx.circle(r.x, r.y, r.radius * 0.62);
        underGfx.stroke({ color: 0xffd27d, width: 0.045, alpha: 0.55 * ratio });
      }

      // 2) 风镰：顺风滑轨（2·风轨）与游走龙卷（4·龙卷）
      for (const s of listGaleSlipstreams()) {
        const ratio = Math.max(0, Math.min(1, s.remain / Math.max(0.01, s.duration)));
        const px = -s.dirY * s.halfWidth;
        const py = s.dirX * s.halfWidth;
        underGfx.moveTo(s.x0 + px, s.y0 + py);
        underGfx.lineTo(s.x1 + px, s.y1 + py);
        underGfx.lineTo(s.x1 - px, s.y1 - py);
        underGfx.lineTo(s.x0 - px, s.y0 - py);
        underGfx.closePath();
        underGfx.fill({ color: 0x14b8a6, alpha: 0.18 * ratio });
        underGfx.stroke({ color: 0x5eead4, width: 0.055, alpha: 0.68 * ratio });

        // 动态流动风向箭羽
        const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0) || 1;
        const chevrons = 4;
        for (let k = 0; k < chevrons; k += 1) {
          const t = ((k / chevrons) + clock * 0.85) % 1;
          const cx = s.x0 + s.dirX * len * t;
          const cy = s.y0 + s.dirY * len * t;
          const tipX = cx + s.dirX * 0.42;
          const tipY = cy + s.dirY * 0.42;
          underGfx.moveTo(cx + px * 0.52, cy + py * 0.52);
          underGfx.lineTo(tipX, tipY);
          underGfx.lineTo(cx - px * 0.52, cy - py * 0.52);
          underGfx.stroke({ color: 0xccfbf1, width: 0.065, cap: 'round', join: 'round', alpha: 0.72 * ratio });
        }
      }

      for (const cyc of listGaleCyclones()) {
        const ratio = Math.max(0, Math.min(1, cyc.remain / Math.max(0.01, cyc.duration)));
        underGfx.circle(cyc.x, cyc.y, cyc.radius);
        underGfx.fill({ color: 0x0d9488, alpha: 0.2 * ratio });
        for (let ring = 0; ring < 3; ring += 1) {
          const r = cyc.radius * (0.38 + ring * 0.28);
          const a0 = cyc.spinAngle + ring * 1.4;
          underGfx.moveTo(cyc.x + Math.cos(a0) * r, cyc.y + Math.sin(a0) * r);
          underGfx.arc(cyc.x, cyc.y, r, a0, a0 + Math.PI * 1.35);
          underGfx.stroke({ color: ring === 2 ? 0x99f6e4 : 0x2dd4bf, width: 0.068, cap: 'round', alpha: 0.82 * ratio });
        }
      }

      // 3) 骑手随身状态光环（踏岳腾空金环 / 怒铠战盾与贯甲火星 / 顺风疾行流光）
      for (const b of balls) {
        if (!b.inPlay) {
          continue;
        }
        if (b.airborneRemain > 0) {
          underGfx.ellipse(b.x, b.y + 0.28, 0.72, 0.42);
          underGfx.fill({ color: 0x160c06, alpha: 0.36 });
          overGfx.circle(b.x, b.y, b.radius + 0.24);
          overGfx.stroke({ color: 0xffd27d, width: 0.085, alpha: 0.92 });
        }
        if (b.quakeShieldRemain > 0 && b.quakeShieldHp > 0) {
          overGfx.circle(b.x, b.y, b.radius + 0.16);
          overGfx.stroke({ color: 0xf59e0b, width: 0.075, alpha: 0.86 });
        }
        if (b.quakeCrushRemain > 0) {
          const pulse = 0.88 + Math.sin(clock * 12) * 0.12;
          overGfx.circle(b.x, b.y, (b.radius + 0.3) * pulse);
          overGfx.stroke({ color: 0xffedd5, width: 0.048, alpha: 0.78 });
        }
        if (b.galeStreamRemain > 0) {
          overGfx.circle(b.x, b.y, b.radius + 0.18);
          overGfx.stroke({ color: 0x5eead4, width: 0.052, alpha: 0.75 });
        }
        if ((b.steerLockRemain ?? 0) > 0) {
          // 锁舵状态：金色方向舵锁环 + 锁定直行箭标
          overGfx.circle(b.x, b.y, b.radius + 0.22);
          overGfx.stroke({ color: 0xfef08a, width: 0.068, alpha: 0.92 });
          const fx = b.facingX;
          const fy = b.facingY;
          const px = -fy;
          const py = fx;
          const tipX = b.x + fx * (b.radius + 0.65);
          const tipY = b.y + fy * (b.radius + 0.65);
          overGfx.moveTo(tipX - fx * 0.25 + px * 0.2, tipY - fy * 0.25 + py * 0.2);
          overGfx.lineTo(tipX, tipY);
          overGfx.lineTo(tipX - fx * 0.25 - px * 0.2, tipY - fy * 0.25 - py * 0.2);
          overGfx.stroke({ color: 0xf0abfc, width: 0.072, cap: 'round', join: 'round', alpha: 0.95 });
        }
        const wallStacks = b.prismWallStacks ?? 0;
        if (wallStacks > 0 && (b.prismWallRemain ?? 0) > 0) {
          // 弹壁蓄锋：1–3 枚环身旋转紫晶星棱
          for (let k = 0; k < wallStacks; k += 1) {
            const a = clock * 4.8 + (k * Math.PI * 2) / wallStacks;
            const sx = b.x + Math.cos(a) * (b.radius + 0.34);
            const sy = b.y + Math.sin(a) * (b.radius + 0.34);
            overGfx.moveTo(sx, sy - 0.16);
            overGfx.lineTo(sx + 0.12, sy);
            overGfx.lineTo(sx, sy + 0.16);
            overGfx.lineTo(sx - 0.12, sy);
            overGfx.closePath();
            overGfx.fill({ color: 0xfef08a, alpha: 0.95 });
            overGfx.stroke({ color: 0xd946ef, width: 0.032, alpha: 0.95 });
          }
        }
        // 镜卫【高账圣光刃】延伸光刃可视化
        if (mirrorLightBladeBonusReach(b) > 0) {
          const dir = spearAimDir(b);
          const reach = spearTipReachOf(b);
          const bx0 = b.x + dir.x * 1.45;
          const by0 = b.y + dir.y * 1.45;
          const bx1 = b.x + dir.x * reach;
          const by1 = b.y + dir.y * reach;
          const pulse = 0.78 + Math.sin(clock * 11) * 0.22;
          overGfx.moveTo(bx0, by0);
          overGfx.lineTo(bx1, by1);
          overGfx.stroke({ color: 0xfbbf24, width: 0.24, cap: 'round', alpha: 0.42 * pulse });
          overGfx.moveTo(bx0, by0);
          overGfx.lineTo(bx1, by1);
          overGfx.stroke({ color: 0xfef9c3, width: 0.09, cap: 'round', alpha: 0.92 * pulse });
        }
        // 风镰【侧舷弧形镰扫】就绪侧舷风刃弧可视化
        if (b.spearCdRemain <= 0 && galeSideScytheActive(b)) {
          const dir = spearAimDir(b);
          const ang = Math.atan2(dir.y, dir.x);
          const halfRad = (72 * Math.PI) / 180;
          const r = b.radius + 1.45;
          const pulse = 0.65 + Math.sin(clock * 10) * 0.25;
          overGfx.moveTo(b.x + Math.cos(ang - halfRad) * r, b.y + Math.sin(ang - halfRad) * r);
          overGfx.arc(b.x, b.y, r, ang - halfRad, ang + halfRad);
          overGfx.stroke({ color: 0x5eead4, width: 0.065, cap: 'round', alpha: 0.46 * pulse });
        }
      }

      // 3.5) 折星：弹力斜板（3·斜板）、折角飞梭（1·飞梭）与必杀星轨狂飙（5·星轨）
      for (const board of listPrismBoards()) {
        const ratio = Math.max(0, Math.min(1, board.remain / Math.max(0.01, board.duration)));
        const pulse = 0.85 + Math.sin(clock * 10) * 0.15;
        underGfx.moveTo(board.x0, board.y0);
        underGfx.lineTo(board.x1, board.y1);
        underGfx.stroke({
          color: board.branch === 'b' ? 0xfbbf24 : 0xd946ef,
          width: board.halfWidth * 2.4,
          cap: 'round',
          alpha: 0.34 * ratio * pulse,
        });
        overGfx.moveTo(board.x0, board.y0);
        overGfx.lineTo(board.x1, board.y1);
        overGfx.stroke({ color: 0x3b0764, width: board.halfWidth * 1.9, cap: 'round', alpha: 0.92 * ratio });
        overGfx.moveTo(board.x0, board.y0);
        overGfx.lineTo(board.x1, board.y1);
        overGfx.stroke({
          color: board.branch === 'a' ? 0xf5d0fe : board.branch === 'b' ? 0xfef08a : 0xe879f9,
          width: board.halfWidth * 1.15,
          cap: 'round',
          alpha: 0.96 * ratio,
        });
        overGfx.moveTo(board.x0, board.y0);
        overGfx.lineTo(board.x1, board.y1);
        overGfx.stroke({ color: 0xffffff, width: 0.055, cap: 'round', alpha: 0.92 * ratio });
        for (const [ex, ey] of [
          [board.x0, board.y0],
          [board.x1, board.y1],
        ] as const) {
          overGfx.circle(ex, ey, 0.22);
          overGfx.fill({ color: 0xfef08a, alpha: 0.95 * ratio });
          overGfx.stroke({ color: 0x3b0764, width: 0.04, alpha: 0.92 * ratio });
        }
      }

      for (const s of listPrismShuttles()) {
        if (s.trail.length >= 2) {
          overGfx.moveTo(s.trail[0].x, s.trail[0].y);
          for (let ti = 1; ti < s.trail.length; ti += 1) {
            overGfx.lineTo(s.trail[ti].x, s.trail[ti].y);
          }
          overGfx.lineTo(s.x, s.y);
          overGfx.stroke({ color: 0xe879f9, width: 0.16, cap: 'round', join: 'round', alpha: 0.42 });
          overGfx.moveTo(s.trail[0].x, s.trail[0].y);
          for (let ti = 1; ti < s.trail.length; ti += 1) {
            overGfx.lineTo(s.trail[ti].x, s.trail[ti].y);
          }
          overGfx.lineTo(s.x, s.y);
          overGfx.stroke({ color: 0xfef08a, width: 0.055, cap: 'round', join: 'round', alpha: 0.78 });
        }
        const spin = s.pinnedRemain > 0 ? clock * 4 : Math.atan2(s.vy, s.vx);
        const r = s.radius * 0.96;
        const c = Math.cos(spin);
        const sn = Math.sin(spin);
        overGfx.moveTo(s.x + c * r * 1.45, s.y + sn * r * 1.45);
        overGfx.lineTo(s.x - sn * r * 0.75, s.y + c * r * 0.75);
        overGfx.lineTo(s.x - c * r * 1.05, s.y - sn * r * 1.05);
        overGfx.lineTo(s.x + sn * r * 0.75, s.y - c * r * 0.75);
        overGfx.closePath();
        overGfx.fill({ color: s.bounces > 0 ? 0xfef08a : 0xf5d0fe, alpha: 0.96 });
        overGfx.stroke({ color: 0xc026d3, width: 0.055, join: 'round', alpha: 0.96 });
        if (s.pinnedRemain > 0) {
          const pulse = 0.7 + Math.sin(clock * 14) * 0.25;
          overGfx.circle(s.x, s.y, r * 1.55 * pulse);
          overGfx.stroke({ color: 0xfef08a, width: 0.06, alpha: 0.88 });
        }
      }

      for (const ult of listPrismUltStates()) {
        const owner = balls.find((b) => b.id === ult.ownerId);
        if (!owner || !owner.inPlay) {
          continue;
        }
        if (ult.trail.length >= 1) {
          underGfx.moveTo(ult.trail[0].x, ult.trail[0].y);
          for (let ti = 1; ti < ult.trail.length; ti += 1) {
            underGfx.lineTo(ult.trail[ti].x, ult.trail[ti].y);
          }
          underGfx.lineTo(owner.x, owner.y);
          underGfx.stroke({ color: 0xd946ef, width: 0.45, cap: 'round', join: 'round', alpha: 0.36 });
          underGfx.moveTo(ult.trail[0].x, ult.trail[0].y);
          for (let ti = 1; ti < ult.trail.length; ti += 1) {
            underGfx.lineTo(ult.trail[ti].x, ult.trail[ti].y);
          }
          underGfx.lineTo(owner.x, owner.y);
          underGfx.stroke({ color: 0xfef08a, width: 0.14, cap: 'round', join: 'round', alpha: 0.85 });
        }
        overGfx.circle(owner.x, owner.y, owner.radius + 0.36);
        overGfx.stroke({ color: 0xfef08a, width: 0.1, alpha: 0.92 });
        overGfx.circle(owner.x, owner.y, owner.radius + 0.52);
        overGfx.stroke({ color: 0xe879f9, width: 0.055, alpha: 0.72 });
      }

      // 4) 风镰空中回旋巨镰（1·旋镰）与必杀三镰风暴（5·暴风骑阵）
      for (const blade of listGaleBoomerangs()) {
        const scale = (GALE_BOOMERANG.bladeRadius / 0.75) * (blade.empowered ? GALE_BOOMERANG.cycloneScaleMul : 1);
        drawCrescentScythe(overGfx, blade.x, blade.y, blade.spinAngle, scale, blade.empowered);
      }

      for (const storm of listGaleStormUlts()) {
        underGfx.circle(storm.x, storm.y, GALE_ULT.stormRadius);
        underGfx.stroke({ color: 0x2dd4bf, width: 0.06, alpha: 0.52 });
        underGfx.circle(storm.x, storm.y, GALE_ULT.orbitRadius);
        underGfx.stroke({ color: 0x99f6e4, width: 0.045, alpha: 0.65 });
        for (let k = 0; k < GALE_ULT.bladeCount; k += 1) {
          const ang = storm.angle + (k * Math.PI * 2) / GALE_ULT.bladeCount;
          const bx = storm.x + Math.cos(ang) * GALE_ULT.orbitRadius;
          const by = storm.y + Math.sin(ang) * GALE_ULT.orbitRadius;
          drawCrescentScythe(overGfx, bx, by, ang + clock * 14, 1.12, true);
        }
      }

      // 5) 瞬态技能爆发特效（摆锤扇斩 / 踏岳与余震弹坑 / 怒铠震波 / 燕返风环与破风刃）
      for (const fx of listQuakeBursts()) {
        const t = 1 - Math.max(0, Math.min(1, fx.remain / Math.max(0.01, fx.life)));
        const fade = 1 - t;
        if (fx.kind === 'swingArc') {
          const ang = Math.atan2(fx.dirY, fx.dirX);
          const r = fx.radius * (0.78 + 0.24 * t);
          overGfx.moveTo(fx.x + Math.cos(ang - fx.halfRad) * r, fx.y + Math.sin(ang - fx.halfRad) * r);
          overGfx.arc(fx.x, fx.y, r, ang - fx.halfRad, ang + fx.halfRad);
          overGfx.stroke({ color: 0xffb347, width: 0.18 * fade + 0.04, cap: 'round', alpha: 0.9 * fade });
        } else if (fx.kind === 'roarWave') {
          const r = fx.radius * (0.4 + 0.65 * t);
          overGfx.circle(fx.x, fx.y, r);
          overGfx.stroke({ color: 0xfbbf24, width: 0.12 * fade + 0.03, alpha: 0.88 * fade });
        } else {
          const r = fx.radius * (0.55 + 0.45 * t);
          underGfx.circle(fx.x, fx.y, r);
          underGfx.fill({ color: fx.isUlt ? 0xea580c : 0xd97706, alpha: 0.28 * fade });
          overGfx.circle(fx.x, fx.y, r);
          overGfx.stroke({ color: 0xffe082, width: (fx.isUlt ? 0.16 : 0.11) * fade + 0.03, alpha: 0.92 * fade });
        }
      }

      for (const fx of listGaleBursts()) {
        const t = 1 - Math.max(0, Math.min(1, fx.remain / Math.max(0.01, fx.life)));
        const fade = 1 - t;
        if (fx.kind === 'swallowRing') {
          const r = fx.radius * (0.48 + 0.56 * t);
          overGfx.circle(fx.x, fx.y, r);
          overGfx.stroke({ color: 0x99f6e4, width: 0.14 * fade + 0.03, alpha: 0.92 * fade });
        } else if (fx.kind === 'windBolt') {
          overGfx.moveTo(fx.x0, fx.y0);
          overGfx.lineTo(fx.x1, fx.y1);
          overGfx.stroke({ color: 0x2dd4bf, width: 0.24 * fade, cap: 'round', alpha: 0.55 * fade });
          overGfx.moveTo(fx.x0, fx.y0);
          overGfx.lineTo(fx.x1, fx.y1);
          overGfx.stroke({ color: 0xf0fdfa, width: 0.08 * fade + 0.02, cap: 'round', alpha: 0.94 * fade });
        } else if (fx.kind === 'scytheArc') {
          const ang = Math.atan2(fx.dirY, fx.dirX);
          const r = fx.radius * (0.82 + 0.22 * t);
          overGfx.moveTo(fx.x + Math.cos(ang - fx.halfRad) * r, fx.y + Math.sin(ang - fx.halfRad) * r);
          overGfx.arc(fx.x, fx.y, r, ang - fx.halfRad, ang + fx.halfRad);
          overGfx.stroke({ color: 0x2dd4bf, width: 0.22 * fade + 0.04, cap: 'round', alpha: 0.62 * fade });
          overGfx.moveTo(fx.x + Math.cos(ang - fx.halfRad) * r, fx.y + Math.sin(ang - fx.halfRad) * r);
          overGfx.arc(fx.x, fx.y, r, ang - fx.halfRad, ang + fx.halfRad);
          overGfx.stroke({ color: 0xf0fdfa, width: 0.08 * fade + 0.02, cap: 'round', alpha: 0.95 * fade });
        }
      }

      for (const fx of listPrismBursts()) {
        const t = 1 - Math.max(0, Math.min(1, fx.remain / Math.max(0.01, fx.life)));
        const fade = 1 - t;
        if (fx.kind === 'lockDart') {
          overGfx.moveTo(fx.x0, fx.y0);
          overGfx.lineTo(fx.x1, fx.y1);
          overGfx.stroke({ color: fx.hit ? 0xfef08a : 0xe879f9, width: 0.22 * fade, cap: 'round', alpha: 0.65 * fade });
          overGfx.moveTo(fx.x0, fx.y0);
          overGfx.lineTo(fx.x1, fx.y1);
          overGfx.stroke({ color: 0xffffff, width: 0.075 * fade + 0.02, cap: 'round', alpha: 0.95 * fade });
          if (fx.hit) {
            overGfx.circle(fx.x1, fx.y1, 0.45 + 0.75 * t);
            overGfx.stroke({ color: 0xfef08a, width: 0.1 * fade, alpha: 0.92 * fade });
          }
        } else if (fx.kind === 'starDart') {
          const glowColor = fx.banked ? 0xfef08a : 0x67e8f9;
          overGfx.moveTo(fx.x0, fx.y0);
          if (fx.banked && fx.bx !== undefined && fx.by !== undefined) {
            overGfx.lineTo(fx.bx, fx.by);
          }
          overGfx.lineTo(fx.x1, fx.y1);
          overGfx.stroke({ color: glowColor, width: 0.2 * fade + 0.03, cap: 'round', join: 'round', alpha: 0.62 * fade });
          overGfx.moveTo(fx.x0, fx.y0);
          if (fx.banked && fx.bx !== undefined && fx.by !== undefined) {
            overGfx.lineTo(fx.bx, fx.by);
          }
          overGfx.lineTo(fx.x1, fx.y1);
          overGfx.stroke({ color: 0xffffff, width: 0.065 * fade + 0.015, cap: 'round', join: 'round', alpha: 0.95 * fade });
          overGfx.circle(fx.x1, fx.y1, 0.36 + 0.55 * t);
          overGfx.stroke({ color: glowColor, width: 0.08 * fade, alpha: 0.9 * fade });
        } else if (fx.kind === 'ricochet') {
          const r = 0.35 + 0.85 * t;
          overGfx.circle(fx.x, fx.y, r);
          overGfx.stroke({ color: 0xfef08a, width: 0.1 * fade + 0.02, alpha: 0.9 * fade });
          overGfx.moveTo(fx.x, fx.y);
          overGfx.lineTo(fx.x + fx.nx * (0.6 + 0.8 * t), fx.y + fx.ny * (0.6 + 0.8 * t));
          overGfx.stroke({ color: 0xf5d0fe, width: 0.08 * fade, cap: 'round', alpha: 0.9 * fade });
        } else if (fx.kind === 'boardBounce') {
          const r = 0.55 + 1.05 * t;
          overGfx.circle(fx.x, fx.y, r);
          overGfx.stroke({ color: fx.isAlly ? 0xfef08a : 0xe879f9, width: 0.12 * fade + 0.02, alpha: 0.9 * fade });
        } else if (fx.kind === 'ultFlash') {
          const r = fx.radius * (0.45 + 0.65 * t);
          underGfx.circle(fx.x, fx.y, r);
          underGfx.fill({ color: 0xd946ef, alpha: 0.26 * fade });
          overGfx.circle(fx.x, fx.y, r);
          overGfx.stroke({ color: 0xfef08a, width: 0.14 * fade + 0.03, alpha: 0.94 * fade });
        }
      }
    },
  };
}
