import type { Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { SPEAR_TIP_DIST } from '../core/constants';
import type { HeroId } from '../heroes/heroIds';

export type HeroVisualTheme = {
  id: HeroId;
  /** 英雄专属主金属/材质色（用于自检核对七英雄差异化） */
  primaryColor: number;
  /** 英雄专属高光/辅色 */
  accentColor: number;
  /** 武器形态标签 */
  weaponKind: 'harpoonLance' | 'magnetScepter' | 'chainLance' | 'spikedGreatLance' | 'stormGlaive' | 'ropeHarpoon' | 'crystalLance';
};

export const HERO_VISUAL_THEMES: Record<HeroId, HeroVisualTheme> = {
  hook: {
    id: 'hook',
    primaryColor: 0xd9a520,
    accentColor: 0xfff1a8,
    weaponKind: 'harpoonLance',
  },
  ring: {
    id: 'ring',
    primaryColor: 0x3ec9d6,
    accentColor: 0xd4a24c,
    weaponKind: 'magnetScepter',
  },
  chain: {
    id: 'chain',
    primaryColor: 0x3da35d,
    accentColor: 0xe2b94b,
    weaponKind: 'chainLance',
  },
  nail: {
    id: 'nail',
    primaryColor: 0x565e68,
    accentColor: 0xe0a958,
    weaponKind: 'spikedGreatLance',
  },
  arc: {
    id: 'arc',
    primaryColor: 0x67d4ef,
    accentColor: 0xeefaff,
    weaponKind: 'stormGlaive',
  },
  well: {
    id: 'well',
    primaryColor: 0xb8874b,
    accentColor: 0x7c8794,
    weaponKind: 'ropeHarpoon',
  },
  mirror: {
    id: 'mirror',
    primaryColor: 0x9cd6ff,
    accentColor: 0xf5fbff,
    weaponKind: 'crystalLance',
  },
};

const OUTLINE_DARK = 0x26170d;
const IRON_DARK = 0x2a2f36;

function teamPalette(team: BallBody['team']): { main: number; hi: number; deep: number } {
  if (team === 'red') {
    return { main: 0xc93b3b, hi: 0xf07568, deep: 0x7d1f1f };
  }
  return { main: 0x346cc4, hi: 0x72a8f8, deep: 0x1e3f78 };
}

/**
 * 绘制骑手随动层的七英雄专属盾牌、头冠与肩背披挂。
 * 局部坐标系与 hookRunRider 贴图一致：朝前为 -Y，朝后为 +Y，左手盾侧为 -X，右手枪侧为 +X。
 */
export function drawHeroRiderGear(g: Graphics, ball: BallBody, fade: number): void {
  const team = teamPalette(ball.team);
  const sx = -0.455;
  const sy = -0.175;
  const hx = 0.075;
  const hy = -0.325;

  switch (ball.hero) {
    case 'hook': {
      // 钩刺：保留经典鸢盾轮廓，强化鎏金倒钩盾心纹章与金边护额
      g.circle(sx, sy, 0.085);
      g.fill({ color: 0xd9a520, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.026, alpha: 0.9 * fade });
      g.circle(sx, sy, 0.036);
      g.fill({ color: 0xfff1a8, alpha: fade });

      // 头盔前沿鎏金鼻梁饰条
      g.moveTo(hx - 0.14, hy - 0.12);
      g.quadraticCurveTo(hx, hy - 0.22, hx + 0.14, hy - 0.12);
      g.stroke({ color: 0xd9a520, width: 0.032, cap: 'round', alpha: 0.95 * fade });
      break;
    }

    case 'ring': {
      // 磁环：左侧青铜司南符文圆盾（完全覆盖底盾边缘）+ 头盔双磁极弯角冠
      g.ellipse(sx, sy, 0.215, 0.39);
      g.fill({ color: 0x8f662c, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.032, alpha: 0.95 * fade });

      g.ellipse(sx, sy, 0.165, 0.31);
      g.fill({ color: team.main, alpha: fade });
      g.stroke({ color: 0x3ec9d6, width: 0.032, alpha: 0.95 * fade });

      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        g.circle(sx + Math.cos(a) * 0.14, sy + Math.sin(a) * 0.25, 0.022);
        g.fill({ color: 0xe8c77b, alpha: fade });
      }
      g.ellipse(sx, sy, 0.07, 0.12);
      g.fill({ color: 0x3ec9d6, alpha: fade });
      g.stroke({ color: 0xdffcff, width: 0.02, alpha: 0.9 * fade });

      // 司南双磁极月牙冠（头盔两侧抱合）
      for (const side of [-1, 1] as const) {
        g.moveTo(hx + side * 0.15, hy - 0.02);
        g.quadraticCurveTo(hx + side * 0.28, hy - 0.18, hx + side * 0.16, hy - 0.32);
        g.stroke({ color: OUTLINE_DARK, width: 0.062, cap: 'round', alpha: 0.92 * fade });
        g.moveTo(hx + side * 0.15, hy - 0.02);
        g.quadraticCurveTo(hx + side * 0.28, hy - 0.18, hx + side * 0.16, hy - 0.32);
        g.stroke({ color: 0xd4a24c, width: 0.036, cap: 'round', alpha: fade });
        g.circle(hx + side * 0.16, hy - 0.32, 0.036);
        g.fill({ color: 0x3ec9d6, alpha: fade });
      }
      break;
    }

    case 'chain': {
      // 链生：翠金十字包铁圆盾 + 双肩黄金锁链披挂 + 翡翠盔脊
      g.ellipse(sx, sy, 0.215, 0.39);
      g.fill({ color: 0xc99c38, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.032, alpha: 0.95 * fade });

      g.ellipse(sx, sy, 0.17, 0.315);
      g.fill({ color: 0x286b3e, alpha: fade });

      // 阵营色上半盾面（兼顾红蓝一眼辨识）
      g.ellipse(sx, sy - 0.11, 0.12, 0.14);
      g.fill({ color: team.main, alpha: 0.92 * fade });

      // 十字黄铜盾筋
      g.moveTo(sx, sy - 0.31);
      g.lineTo(sx, sy + 0.31);
      g.moveTo(sx - 0.17, sy);
      g.lineTo(sx + 0.17, sy);
      g.stroke({ color: 0xe2b94b, width: 0.042, cap: 'round', alpha: fade });
      g.circle(sx, sy, 0.068);
      g.fill({ color: 0x3da35d, alpha: fade });
      g.stroke({ color: 0xfff0a6, width: 0.024, alpha: fade });

      // 双肩披挂金链（4 节）
      for (let i = 0; i < 4; i += 1) {
        const t = i / 3;
        const cx = -0.18 + t * 0.54;
        const cy = -0.05 + Math.sin(t * Math.PI) * 0.11;
        g.ellipse(cx, cy, 0.058, 0.034);
        g.stroke({ color: OUTLINE_DARK, width: 0.04, alpha: 0.9 * fade });
        g.ellipse(cx, cy, 0.058, 0.034);
        g.stroke({ color: 0xe2b94b, width: 0.022, alpha: fade });
      }

      // 头盔翡翠高脊
      g.roundRect(hx - 0.038, hy - 0.24, 0.076, 0.34, 0.03);
      g.fill({ color: 0x3da35d, alpha: fade });
      g.stroke({ color: 0xe2b94b, width: 0.022, alpha: fade });
      break;
    }

    case 'nail': {
      // 钉壳：外凸三钢刺重型方塔盾 + 尖刺青铜肩甲与十字重盔
      const w = 0.21;
      const h = 0.41;
      // 外侧三根破甲钢刺（极具剪影辨识度）
      for (const dy of [-0.22, 0, 0.22]) {
        const py = sy + dy;
        g.moveTo(sx - w + 0.02, py - 0.055);
        g.lineTo(sx - w - 0.17, py);
        g.lineTo(sx - w + 0.02, py + 0.055);
        g.closePath();
        g.fill({ color: 0xd6dde6, alpha: fade });
        g.stroke({ color: IRON_DARK, width: 0.026, join: 'round', alpha: 0.95 * fade });
      }

      // 八角重型塔盾主体
      g.moveTo(sx - w * 0.72, sy - h);
      g.lineTo(sx + w * 0.72, sy - h);
      g.lineTo(sx + w, sy - h * 0.65);
      g.lineTo(sx + w, sy + h * 0.65);
      g.lineTo(sx + w * 0.72, sy + h);
      g.lineTo(sx - w * 0.72, sy + h);
      g.lineTo(sx - w, sy + h * 0.65);
      g.lineTo(sx - w, sy - h * 0.65);
      g.closePath();
      g.fill({ color: 0x565e68, alpha: fade });
      g.stroke({ color: IRON_DARK, width: 0.036, join: 'round', alpha: 0.96 * fade });

      // 阵营内芯与青铜铆钉框
      g.roundRect(sx - w * 0.62, sy - h * 0.74, w * 1.24, h * 1.48, 0.04);
      g.fill({ color: team.deep, alpha: fade });
      g.stroke({ color: 0xe0a958, width: 0.03, alpha: fade });
      g.circle(sx, sy, 0.068);
      g.fill({ color: 0xe0a958, alpha: fade });

      // 右肩甲双钢刺 + 十字桶盔顶钉
      for (const [px, py, tx, ty] of [
        [0.44, -0.2, 0.61, -0.25],
        [0.45, -0.05, 0.61, -0.02],
      ] as const) {
        g.moveTo(px, py - 0.045);
        g.lineTo(tx, ty);
        g.lineTo(px, py + 0.045);
        g.closePath();
        g.fill({ color: 0xd6dde6, alpha: fade });
        g.stroke({ color: IRON_DARK, width: 0.024, join: 'round', alpha: 0.95 * fade });
      }
      g.moveTo(hx - 0.16, hy);
      g.lineTo(hx + 0.16, hy);
      g.moveTo(hx, hy - 0.17);
      g.lineTo(hx, hy + 0.15);
      g.stroke({ color: 0xe0a958, width: 0.036, cap: 'round', alpha: 0.95 * fade });
      break;
    }

    case 'arc': {
      // 闪弧：头盔双侧大张角苍青女武神羽翼 + 流线雷纹翼盾
      // 流线翼盾
      g.moveTo(sx, sy - 0.43);
      g.quadraticCurveTo(sx + 0.21, sy - 0.18, sx + 0.17, sy + 0.36);
      g.lineTo(sx, sy + 0.44);
      g.lineTo(sx - 0.19, sy + 0.32);
      g.quadraticCurveTo(sx - 0.24, sy - 0.16, sx, sy - 0.43);
      g.closePath();
      g.fill({ color: team.main, alpha: fade });
      g.stroke({ color: 0xdff8ff, width: 0.034, join: 'round', alpha: fade });

      // 盾面闪电折纹
      g.moveTo(sx + 0.04, sy - 0.24);
      g.lineTo(sx - 0.06, sy - 0.02);
      g.lineTo(sx + 0.05, sy + 0.02);
      g.lineTo(sx - 0.04, sy + 0.24);
      g.stroke({ color: 0x67d4ef, width: 0.04, join: 'round', cap: 'round', alpha: fade });

      // 双侧苍银羽翼冠（高辨识 V 形展翼）
      for (const side of [-1, 1] as const) {
        g.moveTo(hx + side * 0.11, hy - 0.06);
        g.lineTo(hx + side * 0.38, hy - 0.34);
        g.lineTo(hx + side * 0.29, hy - 0.14);
        g.lineTo(hx + side * 0.35, hy - 0.18);
        g.lineTo(hx + side * 0.16, hy + 0.05);
        g.closePath();
        g.fill({ color: 0x67d4ef, alpha: fade });
        g.stroke({ color: IRON_DARK, width: 0.028, join: 'round', alpha: 0.92 * fade });

        g.moveTo(hx + side * 0.13, hy - 0.08);
        g.lineTo(hx + side * 0.34, hy - 0.31);
        g.stroke({ color: 0xeefaff, width: 0.024, cap: 'round', alpha: fade });
      }
      break;
    }

    case 'well': {
      // 井绳：铁箍橡木靶盾 + 斜挎三股粗麻盘索背带 + 宽檐铁笠盔沿
      g.ellipse(sx, sy, 0.215, 0.39);
      g.fill({ color: 0x7c4d25, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.034, alpha: 0.95 * fade });

      g.ellipse(sx, sy, 0.155, 0.28);
      g.fill({ color: team.main, alpha: fade });
      g.stroke({ color: 0xc5ccd4, width: 0.03, alpha: fade });

      g.ellipse(sx, sy, 0.072, 0.13);
      g.fill({ color: 0xc5ccd4, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: fade });

      // 斜挎三股盘绳背带（左肩至右腰）
      for (const off of [-0.042, 0, 0.042]) {
        g.moveTo(-0.22, -0.24 + off);
        g.quadraticCurveTo(0.08, -0.05 + off, 0.34, 0.14 + off);
        g.stroke({ color: OUTLINE_DARK, width: 0.048, cap: 'round', alpha: 0.85 * fade });
        g.moveTo(-0.22, -0.24 + off);
        g.quadraticCurveTo(0.08, -0.05 + off, 0.34, 0.14 + off);
        g.stroke({ color: off === 0 ? 0xd8aa6c : 0xb8874b, width: 0.028, cap: 'round', alpha: fade });
      }

      // 宽檐铁锅盔铆钉圈
      g.circle(hx, hy, 0.235);
      g.stroke({ color: IRON_DARK, width: 0.052, alpha: 0.92 * fade });
      g.circle(hx, hy, 0.235);
      g.stroke({ color: 0x8d97a3, width: 0.028, alpha: fade });
      break;
    }

    case 'mirror': {
      // 镜卫：八角切面银框圣晶镜盾 + 三尖圣晶冠冕
      const w = 0.215;
      const h = 0.395;
      g.moveTo(sx - w * 0.55, sy - h);
      g.lineTo(sx + w * 0.55, sy - h);
      g.lineTo(sx + w, sy - h * 0.48);
      g.lineTo(sx + w, sy + h * 0.48);
      g.lineTo(sx + w * 0.55, sy + h);
      g.lineTo(sx - w * 0.55, sy + h);
      g.lineTo(sx - w, sy + h * 0.48);
      g.lineTo(sx - w, sy - h * 0.48);
      g.closePath();
      g.fill({ color: 0xdbe9f6, alpha: fade });
      g.stroke({ color: 0x2c425c, width: 0.034, join: 'round', alpha: 0.95 * fade });

      // 阵营内衬窄边 + 冰晶镜芯
      g.roundRect(sx - w * 0.72, sy - h * 0.78, w * 1.44, h * 1.56, 0.05);
      g.stroke({ color: team.main, width: 0.036, alpha: 0.95 * fade });
      g.ellipse(sx, sy, w * 0.58, h * 0.64);
      g.fill({ color: 0x9cd6ff, alpha: fade });

      // 两道纯白高光镜面斜切闪光
      g.moveTo(sx - 0.09, sy - 0.18);
      g.lineTo(sx + 0.08, sy - 0.02);
      g.moveTo(sx - 0.07, sy + 0.02);
      g.lineTo(sx + 0.09, sy + 0.18);
      g.stroke({ color: 0xf5fbff, width: 0.034, cap: 'round', alpha: 0.96 * fade });

      // 头盔前沿三尖圣晶冠冕
      for (const [dx, tipY] of [
        [-0.12, -0.28],
        [0, -0.36],
        [0.12, -0.28],
      ] as const) {
        g.moveTo(hx + dx - 0.045, hy - 0.14);
        g.lineTo(hx + dx, hy + tipY);
        g.lineTo(hx + dx + 0.045, hy - 0.14);
        g.closePath();
        g.fill({ color: 0xf5fbff, alpha: fade });
        g.stroke({ color: 0x3b5d82, width: 0.022, join: 'round', alpha: 0.95 * fade });
      }
      break;
    }
  }
}

/**
 * 绘制枪头底层武器长杆、护手盘与尾配重（局部坐标系：rotation = hookRiderRotation，枪尖在 (0, -2.24)）。
 */
export function drawHeroLanceShaft(g: Graphics, ball: BallBody, fade: number, ready: boolean): void {
  const team = teamPalette(ball.team);
  const buttX = 0.44;
  const buttY = 0.28;
  const guardBackX = 0.37;
  const guardBackY = -0.14;
  const guardFrontX = 0.33;
  const guardFrontY = -0.36;
  const neckX = 0;
  const neckY = -1.88;

  const dx = neckX - buttX;
  const dy = neckY - buttY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  switch (ball.hero) {
    case 'chain': {
      // 链生：整根武器杆由 8 节咬合重铸金铁锁链构成 + 尾坠金链球
      const links = 8;
      for (let i = 0; i < links; i += 1) {
        const t = (i + 0.45) / links;
        const lx = guardFrontX + (neckX - guardFrontX) * t;
        const ly = guardFrontY + (neckY - guardFrontY) * t;
        const angle = Math.atan2(neckY - guardFrontY, neckX - guardFrontX) + Math.PI / 2;
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);
        if (i % 2 === 0) {
          // 正面宽链环
          const rw = 0.068;
          const rh = 0.095;
          g.moveTo(lx - ca * rw - sa * rh * 0.6, ly - sa * rw + ca * rh * 0.6);
          g.quadraticCurveTo(lx - ca * rw * 1.15, ly - sa * rw * 1.15, lx - ca * rw + sa * rh * 0.6, ly - sa * rw - ca * rh * 0.6);
          g.lineTo(lx + ca * rw + sa * rh * 0.6, ly + sa * rw - ca * rh * 0.6);
          g.quadraticCurveTo(lx + ca * rw * 1.15, ly + sa * rw * 1.15, lx + ca * rw - sa * rh * 0.6, ly + sa * rw + ca * rh * 0.6);
          g.closePath();
          g.fill({ color: 0x2a4f36, alpha: 0.7 * fade });
          g.stroke({ color: OUTLINE_DARK, width: 0.044, join: 'round', alpha: 0.94 * fade });
          g.stroke({ color: 0xe2b94b, width: 0.026, join: 'round', alpha: fade });
        } else {
          // 侧面立链节
          g.moveTo(lx + sa * 0.1, ly - ca * 0.1);
          g.lineTo(lx - sa * 0.1, ly + ca * 0.1);
          g.stroke({ color: OUTLINE_DARK, width: 0.062, cap: 'round', alpha: 0.95 * fade });
          g.moveTo(lx + sa * 0.1, ly - ca * 0.1);
          g.lineTo(lx - sa * 0.1, ly + ca * 0.1);
          g.stroke({ color: 0xf7dc7c, width: 0.034, cap: 'round', alpha: fade });
        }
      }
      // 握把与尾链坠
      g.moveTo(buttX, buttY);
      g.lineTo(guardFrontX, guardFrontY);
      g.stroke({ color: OUTLINE_DARK, width: 0.12, cap: 'round', alpha: 0.95 * fade });
      g.stroke({ color: 0x3da35d, width: 0.068, cap: 'round', alpha: fade });
      g.circle(buttX + 0.03, buttY + 0.1, 0.075);
      g.fill({ color: 0xe2b94b, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.028, alpha: fade });
      // 翠金护手盘
      g.circle(guardFrontX, guardFrontY, 0.12);
      g.fill({ color: 0x3da35d, alpha: fade });
      g.stroke({ color: 0xe2b94b, width: 0.034, alpha: fade });
      return;
    }

    case 'ring': {
      // 磁环：青铜司南导磁权杖杆 + 尾端空心磁环 + 枪颈发光司南圆环
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: OUTLINE_DARK, width: 0.135, cap: 'round', alpha: 0.94 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: 0x2d5e8a, width: 0.082, cap: 'round', alpha: fade });

      // 4 道发光青色导磁线圈箍
      for (const t of [0.22, 0.44, 0.66, 0.85]) {
        const cx = guardFrontX + (neckX - guardFrontX) * t;
        const cy = guardFrontY + (neckY - guardFrontY) * t;
        g.moveTo(cx - nx * 0.07, cy - ny * 0.07);
        g.lineTo(cx + nx * 0.07, cy + ny * 0.07);
        g.stroke({ color: ready ? 0x7ef7ff : 0x3ec9d6, width: 0.044, cap: 'round', alpha: fade });
      }

      // 枪尾空心青铜磁环配重
      g.circle(buttX + 0.03, buttY + 0.11, 0.105);
      g.stroke({ color: OUTLINE_DARK, width: 0.056, alpha: 0.95 * fade });
      g.circle(buttX + 0.03, buttY + 0.11, 0.105);
      g.stroke({ color: 0xd4a24c, width: 0.032, alpha: fade });

      // 枪头底座发光司南圆环
      g.circle(0, -1.78, 0.155);
      g.stroke({ color: OUTLINE_DARK, width: 0.054, alpha: 0.9 * fade });
      g.circle(0, -1.78, 0.155);
      g.stroke({ color: 0x3ec9d6, width: 0.032, alpha: fade });

      // 青铜护手圆盘
      g.moveTo(guardBackX + nx * 0.14, guardBackY + ny * 0.14);
      g.lineTo(guardFrontX + nx * 0.07, guardFrontY + ny * 0.07);
      g.lineTo(guardFrontX - nx * 0.07, guardFrontY - ny * 0.07);
      g.lineTo(guardBackX - nx * 0.14, guardBackY - ny * 0.14);
      g.closePath();
      g.fill({ color: 0xd4a24c, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.03, join: 'round', alpha: fade });
      return;
    }

    case 'well': {
      // 井绳：深梣木鱼叉杆 + 螺旋粗麻绳缠绕 + 弧形回拽缆绳
      // 弧形拖曳麻绳（从矛颈连回右手）
      g.moveTo(0.06, -1.68);
      g.quadraticCurveTo(0.38, -1.05, guardFrontX + 0.05, guardFrontY);
      g.stroke({ color: OUTLINE_DARK, width: 0.056, cap: 'round', alpha: 0.88 * fade });
      g.moveTo(0.06, -1.68);
      g.quadraticCurveTo(0.38, -1.05, guardFrontX + 0.05, guardFrontY);
      g.stroke({ color: 0xd2a468, width: 0.032, cap: 'round', alpha: fade });

      // 深色硬木主杆
      g.moveTo(buttX, buttY + 0.06);
      g.lineTo(neckX, neckY);
      g.stroke({ color: OUTLINE_DARK, width: 0.135, cap: 'round', alpha: 0.95 * fade });
      g.moveTo(buttX, buttY + 0.06);
      g.lineTo(neckX, neckY);
      g.stroke({ color: 0x704523, width: 0.082, cap: 'round', alpha: fade });

      // 5 道麻绳缠绕节
      for (const t of [0.18, 0.36, 0.54, 0.72, 0.88]) {
        const cx = guardFrontX + (neckX - guardFrontX) * t;
        const cy = guardFrontY + (neckY - guardFrontY) * t;
        g.moveTo(cx - nx * 0.068, cy - ny * 0.068 - 0.02);
        g.lineTo(cx + nx * 0.068, cy + ny * 0.068 + 0.02);
        g.stroke({ color: 0xd8ab6e, width: 0.04, cap: 'round', alpha: fade });
      }
      // 尾端铁系缆环
      g.circle(buttX + 0.03, buttY + 0.13, 0.085);
      g.stroke({ color: IRON_DARK, width: 0.046, alpha: fade });
      g.circle(buttX + 0.03, buttY + 0.13, 0.085);
      g.stroke({ color: 0xb0bac4, width: 0.024, alpha: fade });
      return;
    }

    default: {
      // 钩刺 / 钉壳 / 闪弧 / 镜卫：锥形重骑枪杆（材质色各异）
      const shaftColors =
        ball.hero === 'nail'
          ? { main: 0x565e68, hi: 0xa4aeb9, guard: 0xe0a958, rim: IRON_DARK, w0: 0.105, w1: 0.048 }
          : ball.hero === 'arc'
            ? { main: 0x4593a8, hi: 0xe4faff, guard: 0x67d4ef, rim: 0x1b3b48, w0: 0.078, w1: 0.034 }
            : ball.hero === 'mirror'
              ? { main: 0xa8c4dc, hi: 0xf5fbff, guard: 0xdbe9f6, rim: 0x2d4561, w0: 0.086, w1: 0.04 }
              : { main: 0xd9a520, hi: 0xfff1a8, guard: 0xd9a520, rim: OUTLINE_DARK, w0: 0.09, w1: 0.038 };

      // 后握把
      g.moveTo(buttX, buttY);
      g.lineTo(guardBackX, guardBackY);
      g.stroke({ color: shaftColors.rim, width: 0.135, cap: 'round', alpha: 0.95 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(guardBackX, guardBackY);
      g.stroke({ color: shaftColors.main, width: 0.078, cap: 'round', alpha: 0.95 * fade });

      // 钩刺专属尾端弯钩配重 / 钉壳钉锤尾球 / 闪弧燕尾雷翼 / 镜卫菱晶尾坠
      if (ball.hero === 'hook') {
        g.moveTo(buttX, buttY);
        g.quadraticCurveTo(buttX + 0.16, buttY + 0.14, buttX + 0.02, buttY + 0.22);
        g.stroke({ color: OUTLINE_DARK, width: 0.068, cap: 'round', alpha: 0.95 * fade });
        g.moveTo(buttX, buttY);
        g.quadraticCurveTo(buttX + 0.16, buttY + 0.14, buttX + 0.02, buttY + 0.22);
        g.stroke({ color: 0xd9a520, width: 0.038, cap: 'round', alpha: fade });
      } else if (ball.hero === 'nail') {
        g.circle(buttX + 0.02, buttY + 0.08, 0.085);
        g.fill({ color: 0x565e68, alpha: fade });
        g.stroke({ color: IRON_DARK, width: 0.03, alpha: fade });
      } else if (ball.hero === 'mirror') {
        g.moveTo(buttX + 0.02, buttY - 0.02);
        g.lineTo(buttX + 0.1, buttY + 0.09);
        g.lineTo(buttX + 0.02, buttY + 0.2);
        g.lineTo(buttX - 0.06, buttY + 0.09);
        g.closePath();
        g.fill({ color: 0x9cd6ff, alpha: fade });
        g.stroke({ color: 0x2d4561, width: 0.026, alpha: fade });
      }

      // 主锥形枪杆
      g.moveTo(guardFrontX + nx * shaftColors.w0, guardFrontY + ny * shaftColors.w0);
      g.lineTo(neckX + nx * shaftColors.w1, neckY + ny * shaftColors.w1);
      g.lineTo(neckX - nx * shaftColors.w1, neckY - ny * shaftColors.w1);
      g.lineTo(guardFrontX - nx * shaftColors.w0, guardFrontY - ny * shaftColors.w0);
      g.closePath();
      g.fill({ color: shaftColors.main, alpha: fade });
      g.stroke({ color: shaftColors.rim, width: 0.032, join: 'round', alpha: 0.92 * fade });

      // 钩刺枪杆阵营锦缎斜纹
      if (ball.hero === 'hook') {
        for (const t of [0.22, 0.48, 0.74]) {
          const cx = guardFrontX + (neckX - guardFrontX) * t;
          const cy = guardFrontY + (neckY - guardFrontY) * t;
          const w = shaftColors.w0 * (1 - t * 0.5);
          g.moveTo(cx - nx * w, cy - ny * w);
          g.lineTo(cx + nx * w, cy + ny * w);
          g.stroke({ color: team.main, width: 0.055, cap: 'butt', alpha: 0.9 * fade });
        }
      }

      // 受光高光脊线
      g.moveTo(guardFrontX + nx * 0.024, guardFrontY + ny * 0.024);
      g.lineTo(neckX + nx * 0.01, neckY + ny * 0.01);
      g.stroke({ color: shaftColors.hi, width: 0.028, cap: 'round', alpha: (ready ? 0.94 : 0.45) * fade });

      // 护手锥盘（vamplate）
      const vw = ball.hero === 'nail' ? 0.165 : 0.145;
      g.moveTo(guardBackX + nx * vw, guardBackY + ny * vw);
      g.lineTo(guardFrontX + nx * (vw * 0.52), guardFrontY + ny * (vw * 0.52));
      g.lineTo(guardFrontX - nx * (vw * 0.52), guardFrontY - ny * (vw * 0.52));
      g.lineTo(guardBackX - nx * vw, guardBackY - ny * vw);
      g.closePath();
      g.fill({ color: shaftColors.guard, alpha: fade });
      g.stroke({ color: shaftColors.rim, width: 0.034, join: 'round', alpha: 0.95 * fade });
    }
  }
}

/**
 * 绘制矛尖上层七英雄专属刃部构件（锚在真实枪尖 y = -SPEAR_TIP_DIST = -2.24，不超出也不偏移真实命中点）。
 */
export function drawHeroWeaponHead(g: Graphics, ball: BallBody, fade: number): void {
  const tipY = -SPEAR_TIP_DIST; // -2.24

  switch (ball.hero) {
    case 'hook': {
      // 钩刺：右侧标志性弯钩倒刺（完美呼应「钩矛」机制）
      g.moveTo(0.03, -2.06);
      g.quadraticCurveTo(0.21, -1.96, 0.19, -1.74);
      g.lineTo(0.11, -1.82);
      g.quadraticCurveTo(0.11, -1.92, 0.02, -1.95);
      g.closePath();
      g.fill({ color: 0xd9a520, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.028, join: 'round', alpha: 0.95 * fade });

      g.moveTo(0.04, -2.03);
      g.quadraticCurveTo(0.16, -1.95, 0.16, -1.8);
      g.stroke({ color: 0xfff1a8, width: 0.018, cap: 'round', alpha: 0.9 * fade });
      break;
    }

    case 'ring': {
      // 磁环：双侧导磁音叉翼爪抱合矛头 + 翠青磁暴电弧芯
      for (const side of [-1, 1] as const) {
        g.moveTo(side * 0.05, -1.82);
        g.quadraticCurveTo(side * 0.16, -1.94, side * 0.09, -2.13);
        g.stroke({ color: OUTLINE_DARK, width: 0.05, cap: 'round', alpha: 0.92 * fade });
        g.moveTo(side * 0.05, -1.82);
        g.quadraticCurveTo(side * 0.16, -1.94, side * 0.09, -2.13);
        g.stroke({ color: 0x3ec9d6, width: 0.026, cap: 'round', alpha: fade });
      }
      g.circle(0, -1.84, 0.055);
      g.fill({ color: 0x3ec9d6, alpha: fade });
      g.stroke({ color: 0xd4a24c, width: 0.024, alpha: fade });
      break;
    }

    case 'chain': {
      // 链生：双侧藤叶锁扣横耳 + 翡翠锁心宝石
      for (const side of [-1, 1] as const) {
        g.moveTo(0, -1.92);
        g.lineTo(side * 0.15, -1.82);
        g.lineTo(side * 0.08, -1.75);
        g.lineTo(0, -1.82);
        g.closePath();
        g.fill({ color: 0xe2b94b, alpha: fade });
        g.stroke({ color: OUTLINE_DARK, width: 0.024, join: 'round', alpha: 0.95 * fade });
      }
      g.circle(0, -1.85, 0.05);
      g.fill({ color: 0x3da35d, alpha: fade });
      g.stroke({ color: 0xfff0a6, width: 0.02, alpha: fade });
      break;
    }

    case 'nail': {
      // 钉壳：乌钢重型破甲棱锥枪头 + 宽展双侧止血横刺（Boar-Lug）
      g.moveTo(-0.19, -1.81);
      g.lineTo(0, -1.89);
      g.lineTo(0.19, -1.81);
      g.lineTo(0, -1.75);
      g.closePath();
      g.fill({ color: 0xe0a958, alpha: fade });
      g.stroke({ color: IRON_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });

      // 乌钢双面棱刃直抵 tipY (-2.24)
      g.moveTo(0, tipY);
      g.lineTo(-0.085, -1.85);
      g.lineTo(0, -1.79);
      g.closePath();
      g.fill({ color: 0xbcc6d2, alpha: fade });

      g.moveTo(0, tipY);
      g.lineTo(0.085, -1.85);
      g.lineTo(0, -1.79);
      g.closePath();
      g.fill({ color: 0x565e68, alpha: fade });

      g.moveTo(0, tipY);
      g.lineTo(-0.085, -1.85);
      g.lineTo(0, -1.79);
      g.lineTo(0.085, -1.85);
      g.closePath();
      g.stroke({ color: IRON_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });
      break;
    }

    case 'arc': {
      // 闪弧：单侧大弧度新月雷霆斩马戟刃（从 -1.52 弯掠直达 -2.24 枪尖）
      g.moveTo(0, tipY);
      g.quadraticCurveTo(0.24, -1.96, 0.21, -1.62);
      g.lineTo(0.09, -1.71);
      g.lineTo(0.13, -1.53);
      g.lineTo(0.02, -1.64);
      g.closePath();
      g.fill({ color: 0x67d4ef, alpha: fade });
      g.stroke({ color: 0x1a3846, width: 0.028, join: 'round', alpha: 0.95 * fade });

      // 亮银外刃高光弧
      g.moveTo(0, tipY + 0.03);
      g.quadraticCurveTo(0.2, -1.95, 0.18, -1.65);
      g.stroke({ color: 0xeefaff, width: 0.024, cap: 'round', alpha: 0.95 * fade });
      break;
    }

    case 'well': {
      // 井绳：双倒刺锻铁捕鲸重锚叉头（直抵 -2.24）
      g.moveTo(0, tipY);
      g.lineTo(0.175, -1.83);
      g.lineTo(0.075, -1.89);
      g.lineTo(0.045, -1.76);
      g.lineTo(-0.045, -1.76);
      g.lineTo(-0.075, -1.89);
      g.lineTo(-0.175, -1.83);
      g.closePath();
      g.fill({ color: 0x7c8794, alpha: fade });
      g.stroke({ color: IRON_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });

      // 左受光亮钢棱面
      g.moveTo(0, tipY + 0.03);
      g.lineTo(-0.14, -1.85);
      g.lineTo(0, -1.92);
      g.closePath();
      g.fill({ color: 0xdce4ec, alpha: 0.9 * fade });
      break;
    }

    case 'mirror': {
      // 镜卫：双色调切面圣晶阔剑骑枪刃（-1.54 至 -2.24 菱形切面）
      const shoulderY = -1.78;
      const baseY = -1.54;
      const hw = 0.132;

      // 左阳面冰白晶面
      g.moveTo(0, tipY);
      g.lineTo(-hw, shoulderY);
      g.lineTo(0, baseY);
      g.closePath();
      g.fill({ color: 0xf5fbff, alpha: fade });

      // 右阴面晴空蓝晶面
      g.moveTo(0, tipY);
      g.lineTo(hw, shoulderY);
      g.lineTo(0, baseY);
      g.closePath();
      g.fill({ color: 0x7cc4f5, alpha: fade });

      // 棱镜边框与中脊亮线
      g.moveTo(0, tipY);
      g.lineTo(-hw, shoulderY);
      g.lineTo(0, baseY);
      g.lineTo(hw, shoulderY);
      g.closePath();
      g.stroke({ color: 0x2b4663, width: 0.028, join: 'round', alpha: 0.95 * fade });

      g.moveTo(0, tipY + 0.03);
      g.lineTo(0, baseY - 0.03);
      g.stroke({ color: 0xffffff, width: 0.022, cap: 'round', alpha: 0.95 * fade });
      break;
    }
  }
}
