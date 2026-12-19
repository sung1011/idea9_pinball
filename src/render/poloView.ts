import { Container, Graphics } from 'pixi.js';
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  POLO_BALL_RADIUS,
  POLO_FIELD_OBSTACLES,
  POLO_GOAL_POSTS,
  POLO_GOAL_Y_MAX,
  POLO_GOAL_Y_MIN,
  POLO_POST_RADIUS,
} from '../core/constants';
import { isRoyalPoloMode, type MatchModeId } from '../core/matchMode';
import type { PoloBallSnapshot, PoloGoalBurst } from '../core/poloBall';

export type PoloView = {
  under: Container;
  over: Container;
  syncMode: (mode: MatchModeId) => void;
  sync: (ball: PoloBallSnapshot | null, burst: PoloGoalBurst | null, dt?: number) => void;
  clear: () => void;
};

const CHALK = 0xeaf2dc;
const GOLD = 0xf0c94a;
const GOLD_DEEP = 0xb58424;
const IRON_DARK = 0x26221e;
const IRON_MID = 0x524d47;
const IRON_HI = 0xa8a198;
const LEATHER_MAIN = 0xb85233;
const LEATHER_LIGHT = 0xdc7a52;
const LEATHER_DARK = 0x6e2a17;
const RED_TEAM = 0xd94848;
const BLUE_TEAM = 0x427ee8;

/** 绘制皇家马球球场地面线、左右红蓝球门禁区半圆、球门绳网与四根包铁球门柱。 */
function buildPoloPitchUnder(): Container {
  const root = new Container();
  const pitch = new Graphics();
  const cx = MAP_WIDTH / 2;
  const cy = MAP_HEIGHT / 2;
  const goalH = POLO_GOAL_Y_MAX - POLO_GOAL_Y_MIN;

  // 中场开球白垩大圆与鎏金球徽
  pitch.circle(cx, cy, 2.5);
  pitch.stroke({ color: CHALK, width: 0.065, alpha: 0.36 });
  pitch.circle(cx, cy, 0.42);
  pitch.fill({ color: GOLD, alpha: 0.22 });
  pitch.stroke({ color: CHALK, width: 0.05, alpha: 0.48 });

  // 左右门前 D 形禁区弧线
  pitch.moveTo(0.28, POLO_GOAL_Y_MIN - 1.0);
  pitch.arc(0.28, cy, goalH / 2 + 1.0, -Math.PI / 2, Math.PI / 2);
  pitch.stroke({ color: CHALK, width: 0.055, alpha: 0.3 });

  pitch.moveTo(MAP_WIDTH - 0.28, POLO_GOAL_Y_MAX + 1.0);
  pitch.arc(MAP_WIDTH - 0.28, cy, goalH / 2 + 1.0, Math.PI / 2, (Math.PI * 3) / 2);
  pitch.stroke({ color: CHALK, width: 0.055, alpha: 0.3 });

  // 左右两座皇家球门（左：红方守门；右：蓝方守门）
  const paintGoalFrame = (leftSide: boolean, teamColor: number): void => {
    const dir = leftSide ? 1 : -1;
    const lineX = leftSide ? 0.24 : MAP_WIDTH - 0.24;
    const netBackX = leftSide ? -0.46 : MAP_WIDTH + 0.46;
    const netX = Math.min(lineX, netBackX);
    const netW = Math.abs(lineX - netBackX);

    // 门线内凹草皮压暗与阵营底色带
    pitch.rect(netX, POLO_GOAL_Y_MIN, netW, goalH);
    pitch.fill({ color: 0x182411, alpha: 0.72 });
    pitch.rect(leftSide ? 0.02 : MAP_WIDTH - 0.34, POLO_GOAL_Y_MIN + 0.1, 0.32, goalH - 0.2);
    pitch.fill({ color: teamColor, alpha: 0.28 });

    // 编织麻绳球网网格线
    const rows = 8;
    for (let i = 1; i < rows; i += 1) {
      const y = POLO_GOAL_Y_MIN + (goalH * i) / rows;
      pitch.moveTo(netBackX, y);
      pitch.lineTo(lineX, y);
      pitch.stroke({ color: 0xe7dec8, width: 0.032, alpha: 0.42 });
    }
    for (const frac of [0.32, 0.66]) {
      const x = netBackX + (lineX - netBackX) * frac;
      pitch.moveTo(x, POLO_GOAL_Y_MIN);
      pitch.lineTo(x, POLO_GOAL_Y_MAX);
      pitch.stroke({ color: 0xe7dec8, width: 0.032, alpha: 0.38 });
    }

    // 发光门线（球越过此线即判入球）
    pitch.moveTo(lineX + dir * 0.04, POLO_GOAL_Y_MIN + POLO_POST_RADIUS * 0.6);
    pitch.lineTo(lineX + dir * 0.04, POLO_GOAL_Y_MAX - POLO_POST_RADIUS * 0.6);
    pitch.stroke({ color: teamColor, width: 0.12, alpha: 0.85 });
    pitch.moveTo(lineX + dir * 0.04, POLO_GOAL_Y_MIN + POLO_POST_RADIUS * 0.6);
    pitch.lineTo(lineX + dir * 0.04, POLO_GOAL_Y_MAX - POLO_POST_RADIUS * 0.6);
    pitch.stroke({ color: 0xfff8e7, width: 0.042, alpha: 0.78 });

    // 后框厚橡木横梁
    pitch.roundRect(
      leftSide ? -0.52 : MAP_WIDTH + 0.36,
      POLO_GOAL_Y_MIN - 0.12,
      0.16,
      goalH + 0.24,
      0.05,
    );
    pitch.fill({ color: teamColor });
    pitch.stroke({ color: IRON_DARK, width: 0.04 });
  };

  paintGoalFrame(true, RED_TEAM);
  paintGoalFrame(false, BLUE_TEAM);

  // 四根包铁球门立柱（严格对齐 POLO_POST_RADIUS = 0.46 碰撞圆 + 2.5D 立体柱身与统一斜投影）
  POLO_GOAL_POSTS.forEach((post, idx) => {
    const teamColor = idx < 2 ? RED_TEAM : BLUE_TEAM;
    const r = POLO_POST_RADIUS;
    const capY = post.y - r * 0.24;

    pitch.ellipse(post.x + r * 0.36, post.y + r * 0.46, r * 1.24, r * 1.04);
    pitch.fill({ color: 0x101c0b, alpha: 0.22 });
    pitch.ellipse(post.x + r * 0.2, post.y + r * 0.26, r * 1.05, r * 0.96);
    pitch.fill({ color: 0x14220d, alpha: 0.42 });

    // 2.5D 柱身底盘与暗面立柱
    pitch.circle(post.x, post.y, r);
    pitch.fill({ color: IRON_DARK });
    pitch.rect(post.x - r, capY, r * 2, post.y - capY);
    pitch.fill({ color: 0x36312c });

    pitch.circle(post.x, capY, r);
    pitch.fill({ color: IRON_MID });
    pitch.stroke({ color: IRON_DARK, width: 0.055 });

    pitch.circle(post.x - 0.015, capY - 0.015, r * 0.74);
    pitch.fill({ color: teamColor });
    pitch.stroke({ color: IRON_DARK, width: 0.038 });

    pitch.circle(post.x - 0.02, capY - 0.02, r * 0.38);
    pitch.fill({ color: GOLD });
    pitch.stroke({ color: 0x3b2410, width: 0.03 });
    pitch.circle(post.x - 0.05, capY - 0.05, r * 0.13);
    pitch.fill({ color: 0xfff9db, alpha: 0.92 });
  });

  // 场内障碍：左右禁区外沿「皇家护门盾柱」 + 中场对角「马术折返圆桩」（2.5D 立体柱身 + 统一右下斜影，严格对齐物理半径）
  for (const obs of POLO_FIELD_OBSTACLES) {
    const r = obs.radius;
    const capY = obs.y - r * 0.22;
    // 贴地马蹄踏痕草环与双层右下斜投影
    pitch.circle(obs.x, obs.y, r * 1.38);
    pitch.fill({ color: 0x1d3314, alpha: 0.22 });
    pitch.ellipse(obs.x + r * 0.36, obs.y + r * 0.46, r * 1.24, r * 1.04);
    pitch.fill({ color: 0x101c0b, alpha: 0.22 });
    pitch.ellipse(obs.x + r * 0.2, obs.y + r * 0.26, r * 1.06, r * 0.96);
    pitch.fill({ color: 0x14200d, alpha: 0.42 });

    // 2.5D 柱身底盘与立面厚度
    pitch.circle(obs.x, obs.y, r);
    pitch.fill({ color: IRON_DARK });
    pitch.rect(obs.x - r, capY, r * 2, obs.y - capY);
    pitch.fill({ color: 0x35302a });

    if (obs.kind === 'shield') {
      const teamColor = obs.side === 'red' ? RED_TEAM : BLUE_TEAM;
      // 重型锻铁外护圈 + 8 枚钢铆钉
      pitch.circle(obs.x, capY, r);
      pitch.fill({ color: IRON_MID });
      pitch.stroke({ color: IRON_DARK, width: 0.07 });
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        pitch.circle(obs.x + Math.cos(a) * (r * 0.86), capY + Math.sin(a) * (r * 0.86), 0.052);
        pitch.fill({ color: IRON_HI });
        pitch.stroke({ color: IRON_DARK, width: 0.022 });
      }
      // 阵营珐琅盾面与鎏金十字纹章
      pitch.circle(obs.x - 0.02, capY - 0.02, r * 0.72);
      pitch.fill({ color: teamColor });
      pitch.stroke({ color: IRON_DARK, width: 0.048 });
      pitch.moveTo(obs.x - r * 0.56, capY - 0.02);
      pitch.lineTo(obs.x + r * 0.52, capY - 0.02);
      pitch.moveTo(obs.x - 0.02, capY - r * 0.56);
      pitch.lineTo(obs.x - 0.02, capY + r * 0.52);
      pitch.stroke({ color: GOLD, width: 0.14, cap: 'round', alpha: 0.86 });
      // 中央金盾圆顶与高光
      pitch.circle(obs.x - 0.02, capY - 0.02, r * 0.32);
      pitch.fill({ color: GOLD_DEEP });
      pitch.stroke({ color: IRON_DARK, width: 0.042 });
      pitch.circle(obs.x - 0.04, capY - 0.04, r * 0.2);
      pitch.fill({ color: GOLD });
      pitch.circle(obs.x - 0.11, capY - 0.11, r * 0.09);
      pitch.fill({ color: 0xfff9db, alpha: 0.9 });
    } else {
      // 中场对角折返圆桩：锻铁护箍 + 橡木心柱 + 鎏金中栓
      pitch.circle(obs.x, capY, r);
      pitch.fill({ color: IRON_MID });
      pitch.stroke({ color: IRON_DARK, width: 0.06 });
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        pitch.circle(obs.x + Math.cos(a) * (r * 0.86), capY + Math.sin(a) * (r * 0.86), 0.045);
        pitch.fill({ color: IRON_HI });
        pitch.stroke({ color: IRON_DARK, width: 0.02 });
      }
      pitch.circle(obs.x - 0.015, capY - 0.015, r * 0.72);
      pitch.fill({ color: 0x9c6a3c });
      pitch.stroke({ color: 0x4a2f16, width: 0.045 });
      pitch.circle(obs.x - 0.02, capY - 0.02, r * 0.48);
      pitch.fill({ color: 0xbc8850 });
      pitch.circle(obs.x - 0.02, capY - 0.02, r * 0.24);
      pitch.fill({ color: GOLD });
      pitch.stroke({ color: 0x3b2410, width: 0.032 });
      pitch.circle(obs.x - 0.055, capY - 0.055, r * 0.09);
      pitch.fill({ color: 0xfff9db, alpha: 0.9 });
    }
  }

  root.addChild(pitch);
  root.eventMode = 'none';
  return root;
}

/** 俯视手绘深墨描边「皇家包铁战球」：缝线红棕厚皮革 + 随滚动旋转的十字锻铁箍与鎏金铆钉 + 2.5D 抽射弹跳弧线阴影分离。 */
function paintWarBall(
  g: Graphics,
  ball: PoloBallSnapshot,
  trail: readonly { x: number; y: number }[],
): void {
  const baseR = ball.radius || POLO_BALL_RADIUS;
  const speed = Math.hypot(ball.vx, ball.vy);
  const power = ball.powerRemain > 0;
  const bounceZ = power
    ? 0.22 + 0.26 * Math.abs(Math.sin(ball.spin * 1.35))
    : speed > 5.2
      ? Math.min(0.16, (speed - 5.2) * 0.024) * Math.abs(Math.sin(ball.spin * 1.1))
      : 0;
  const bx = ball.x;
  const by = ball.y - bounceZ * 0.6;
  const r = baseR * (1 + bounceZ * 0.16);
  const accent =
    ball.powerTeam === 'red' ? 0xff5a36 : ball.powerTeam === 'blue' ? 0x56b4ff : GOLD;

  // 重枪抽射火焰彗星尾迹 / 常规滚动尘迹
  if (trail.length > 1 && (power || speed > 2.2)) {
    for (let i = 1; i < trail.length; i += 1) {
      const t = 1 - i / trail.length;
      const tr = baseR * (power ? 0.86 * t : 0.58 * t);
      g.circle(trail[i].x, trail[i].y - bounceZ * 0.35 * t, tr);
      g.fill({
        color: power ? (i % 2 === 0 ? GOLD : accent) : 0xd8c396,
        alpha: power ? 0.44 * t : 0.16 * t,
      });
    }
    if (power && speed > 0.5) {
      const ux = ball.vx / speed;
      const uy = ball.vy / speed;
      const px = -uy;
      const py = ux;
      for (const side of [-1, 1] as const) {
        g.moveTo(bx + px * side * r * 0.78, by + py * side * r * 0.78);
        g.lineTo(
          bx - ux * r * 2.5 + px * side * r * 0.16,
          by - uy * r * 2.5 + py * side * r * 0.16,
        );
        g.stroke({ color: GOLD, width: 0.11, cap: 'round', alpha: 0.78 });
      }
    }
  }

  // 2.5D 贴地椭圆软阴影（强力抽射弹起时沿右下光照方向分离并缩小淡化）
  const shScale = Math.max(0.62, 1 - bounceZ * 0.32);
  const shFade = Math.max(0.35, 1 - bounceZ * 0.46);
  g.ellipse(
    ball.x + 0.14 + bounceZ * 0.34,
    ball.y + 0.19 + bounceZ * 0.44,
    baseR * 1.12 * shScale,
    baseR * 0.96 * shScale,
  );
  g.fill({ color: 0x16230f, alpha: 0.44 * shFade });

  // 重枪抽射外层金焰光环
  if (power) {
    g.circle(bx, by, r + 0.14);
    g.stroke({ color: accent, width: 0.09, alpha: 0.76 });
    g.circle(bx, by, r + 0.06);
    g.stroke({ color: GOLD, width: 0.055, alpha: 0.95 });
  }

  // 皮革球体底色 + 左上受光亮面
  g.circle(bx, by, r);
  g.fill({ color: LEATHER_DARK });
  g.circle(bx - r * 0.06, by - r * 0.06, r * 0.91);
  g.fill({ color: LEATHER_MAIN });
  g.circle(bx - r * 0.24, by - r * 0.24, r * 0.56);
  g.fill({ color: LEATHER_LIGHT, alpha: 0.85 });

  // 随滚动角度旋转的十字包铁护带与鎏金星铆钉
  const a = ball.spin;
  const c = Math.cos(a);
  const s = Math.sin(a);
  g.moveTo(bx - c * r * 0.94, by - s * r * 0.94);
  g.lineTo(bx + c * r * 0.94, by + s * r * 0.94);
  g.stroke({ color: IRON_DARK, width: 0.24, cap: 'round' });
  g.moveTo(bx - c * r * 0.9, by - s * r * 0.9);
  g.lineTo(bx + c * r * 0.9, by + s * r * 0.9);
  g.stroke({ color: IRON_MID, width: 0.15, cap: 'round' });

  g.moveTo(bx + s * r * 0.94, by - c * r * 0.94);
  g.lineTo(bx - s * r * 0.94, by + c * r * 0.94);
  g.stroke({ color: IRON_DARK, width: 0.24, cap: 'round' });
  g.moveTo(bx + s * r * 0.9, by - c * r * 0.9);
  g.lineTo(bx - s * r * 0.9, by + c * r * 0.9);
  g.stroke({ color: IRON_MID, width: 0.15, cap: 'round' });

  // 外圈铸铁赤金赤道箍 + 深墨外描边
  g.circle(bx, by, r * 0.94);
  g.stroke({ color: IRON_HI, width: 0.055, alpha: 0.72 });
  g.circle(bx, by, r);
  g.stroke({ color: IRON_DARK, width: 0.075 });

  // 中央交汇黄金盾章铆钉与四向副铆钉
  for (let i = 0; i < 4; i += 1) {
    const ra = a + (i * Math.PI) / 2;
    g.circle(bx + Math.cos(ra) * r * 0.56, by + Math.sin(ra) * r * 0.56, 0.062);
    g.fill({ color: GOLD });
    g.stroke({ color: IRON_DARK, width: 0.024 });
  }
  g.circle(bx, by, r * 0.24);
  g.fill({ color: GOLD_DEEP });
  g.stroke({ color: IRON_DARK, width: 0.04 });
  g.circle(bx - 0.02, by - 0.02, r * 0.14);
  g.fill({ color: GOLD });

  // 顶部高光点
  g.circle(bx - r * 0.34, by - r * 0.34, r * 0.14);
  g.fill({ color: 0xfffdf2, alpha: 0.72 });
}

/** 破门庆典特效：球门线放射金焰冲击环 + 12 枚飞散礼花星芒。 */
function paintGoalBurst(g: Graphics, burst: PoloGoalBurst): void {
  const t = 1 - Math.max(0, Math.min(1, burst.remain / Math.max(burst.life, 1e-6)));
  const fade = Math.max(0, 1 - t);
  const teamColor = burst.team === 'red' ? RED_TEAM : BLUE_TEAM;
  const r = 0.8 + t * 4.4;

  g.circle(burst.x, burst.y, r);
  g.fill({ color: teamColor, alpha: 0.22 * fade });
  g.circle(burst.x, burst.y, r);
  g.stroke({ color: GOLD, width: 0.14 * fade + 0.03, alpha: 0.92 * fade });
  g.circle(burst.x, burst.y, r * 0.68);
  g.stroke({ color: teamColor, width: 0.09, alpha: 0.85 * fade });

  const rays = 12;
  for (let i = 0; i < rays; i += 1) {
    const ang = (i / rays) * Math.PI * 2 + t * 0.5;
    const r0 = r * 0.35;
    const r1 = r * 1.12;
    g.moveTo(burst.x + Math.cos(ang) * r0, burst.y + Math.sin(ang) * r0);
    g.lineTo(burst.x + Math.cos(ang) * r1, burst.y + Math.sin(ang) * r1);
    g.stroke({
      color: i % 2 === 0 ? GOLD : 0xfff8e7,
      width: 0.075,
      cap: 'round',
      alpha: 0.9 * fade,
    });
  }
}

export function createPoloView(): PoloView {
  const under = buildPoloPitchUnder();
  const over = new Container();
  over.eventMode = 'none';
  const gfx = new Graphics();
  over.addChild(gfx);

  const trail: Array<{ x: number; y: number }> = [];
  let active = false;
  under.visible = false;
  over.visible = false;

  return {
    under,
    over,
    syncMode(mode) {
      active = isRoyalPoloMode(mode);
      under.visible = active;
      over.visible = active;
      if (!active) {
        trail.length = 0;
        gfx.clear();
      }
    },
    sync(ball, burst) {
      gfx.clear();
      if (!active) {
        return;
      }
      if (ball && ball.inPlay) {
        if (trail.length === 0 || Math.hypot(ball.x - trail[0].x, ball.y - trail[0].y) > 0.14) {
          trail.unshift({ x: ball.x, y: ball.y });
          if (trail.length > 10) {
            trail.length = 10;
          }
        }
        paintWarBall(gfx, ball, trail);
      } else {
        trail.length = 0;
      }
      if (burst) {
        paintGoalBurst(gfx, burst);
      }
    },
    clear() {
      trail.length = 0;
      gfx.clear();
    },
  };
}
