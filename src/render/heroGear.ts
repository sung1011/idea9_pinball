import type { Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { SPEAR_TIP_DIST } from '../core/constants';
import type { HeroId } from '../heroes/heroIds';
import { getHeroRiderPack, HERO_RIDER_SPECS } from './heroRiderArt';

export type HeroVisualTheme = {
  id: HeroId;
  /** 英雄专属主金属/材质色（用于自检核对七英雄差异化） */
  primaryColor: number;
  /** 英雄专属高光/辅色 */
  accentColor: number;
  /** 武器形态标签 */
  weaponKind:
    | 'harpoonLance'
    | 'magnetScepter'
    | 'chainLance'
    | 'spikedGreatLance'
    | 'stormGlaive'
    | 'ropeHarpoon'
    | 'crystalLance'
    | 'meteorWarhammer'
    | 'crescentWindScythe'
    | 'starPrismLance';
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
  quake: {
    id: 'quake',
    primaryColor: 0xd96b27,
    accentColor: 0xffd27d,
    weaponKind: 'meteorWarhammer',
  },
  gale: {
    id: 'gale',
    primaryColor: 0x2dd4bf,
    accentColor: 0xe0fdfa,
    weaponKind: 'crescentWindScythe',
  },
  prism: {
    id: 'prism',
    primaryColor: 0xe879f9,
    accentColor: 0xfef08a,
    weaponKind: 'starPrismLance',
  },
};

const OUTLINE_DARK = 0x26170d;
const IRON_DARK = 0x2a2f36;

import { teamMetaOf } from '../core/teamMeta';

function teamPalette(team: BallBody['team']): { main: number; hi: number; deep: number } {
  const m = teamMetaOf(team);
  return { main: m.main, hi: m.hi, deep: m.deep };
}

/**
 * 专属骑手贴图已加载时：仅绘制不遮挡手绘发型/猎帽/罗盘/短刀的微光点缀与右手握枪环扣。
 */
function drawBespokeRiderAccents(g: Graphics, ball: BallBody, fade: number): void {
  const hand = HERO_RIDER_SPECS[ball.hero].rightHandWorld;

  switch (ball.hero) {
    case 'hook': {
      // 左手弧形纹章盾金锚钩微芒 + 右手铁手套握枪金箍
      g.circle(-0.5, -0.02, 0.032);
      g.fill({ color: 0xfff1a8, alpha: 0.9 * fade });

      g.circle(hand.x, hand.y, 0.058);
      g.fill({ color: 0xd9a520, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: 0.94 * fade });
      break;
    }

    case 'ring': {
      // 左手悬浮黄铜罗盘中心司南磁针微光 + 右手导磁握环
      const cx = -0.49;
      const cy = -0.26;
      g.circle(cx, cy, 0.048);
      g.stroke({ color: 0x3ec9d6, width: 0.022, alpha: 0.9 * fade });
      g.moveTo(cx - 0.035, cy + 0.02);
      g.lineTo(cx + 0.035, cy - 0.02);
      g.stroke({ color: 0xdffcff, width: 0.02, cap: 'round', alpha: 0.95 * fade });

      g.circle(hand.x, hand.y, 0.056);
      g.fill({ color: 0xd4a24c, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: 0.92 * fade });
      break;
    }

    case 'chain': {
      // 左手翡翠六角圣盾微芒 + 右手金链握扣
      g.circle(-0.42, -0.2, 0.036);
      g.fill({ color: 0x86efac, alpha: 0.85 * fade });

      g.circle(hand.x, hand.y, 0.058);
      g.fill({ color: 0xe2b94b, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: 0.92 * fade });
      break;
    }

    case 'nail': {
      // 左手方塔盾外刺寒光 + 右手重铁钻枪护腕箍
      for (const dy of [-0.16, 0, 0.16]) {
        g.moveTo(-0.56, -0.18 + dy);
        g.lineTo(-0.64, -0.18 + dy);
        g.stroke({ color: 0xe2e8f0, width: 0.022, cap: 'round', alpha: 0.85 * fade });
      }
      g.circle(hand.x, hand.y, 0.068);
      g.fill({ color: 0x565e68, alpha: fade });
      g.stroke({ color: IRON_DARK, width: 0.026, alpha: 0.94 * fade });
      break;
    }

    case 'arc': {
      // 左手反握弧形短刀雷光刃闪 + 右手雷戟握箍
      g.moveTo(-0.56, -0.52);
      g.quadraticCurveTo(-0.62, -0.38, -0.52, -0.25);
      g.stroke({ color: 0x67d4ef, width: 0.024, cap: 'round', alpha: 0.9 * fade });

      g.circle(hand.x, hand.y, 0.052);
      g.fill({ color: 0x4593a8, alpha: fade });
      g.stroke({ color: IRON_DARK, width: 0.024, alpha: 0.92 * fade });
      break;
    }

    case 'well': {
      // 背部盘绳通往右手鱼叉矛的紧绷麻绳牵引扣 + 左腕绳箍微光
      g.circle(-0.34, -0.22, 0.038);
      g.stroke({ color: 0xb8874b, width: 0.024, alpha: 0.88 * fade });

      g.moveTo(0.14, -0.02);
      g.quadraticCurveTo(0.3, -0.1, hand.x, hand.y);
      g.stroke({ color: OUTLINE_DARK, width: 0.048, cap: 'round', alpha: 0.88 * fade });
      g.moveTo(0.14, -0.02);
      g.quadraticCurveTo(0.3, -0.1, hand.x, hand.y);
      g.stroke({ color: 0xd8aa6c, width: 0.026, cap: 'round', alpha: fade });
      break;
    }

    case 'mirror': {
      // 左手八角镜盾斜切镜面高光 + 右手圣晶腕扣
      g.moveTo(-0.49, -0.28);
      g.lineTo(-0.39, -0.14);
      g.stroke({ color: 0xf5fbff, width: 0.026, cap: 'round', alpha: 0.92 * fade });

      g.circle(hand.x, hand.y, 0.056);
      g.fill({ color: 0x9cd6ff, alpha: fade });
      g.stroke({ color: 0x2b4663, width: 0.024, alpha: 0.92 * fade });
      break;
    }

    case 'quake': {
      // 左手破城圆铁盾撞钉赤金火星 + 右手重锤铜铁握箍
      g.circle(-0.52, -0.08, 0.042);
      g.fill({ color: 0xffd27d, alpha: 0.92 * fade });

      g.circle(hand.x, hand.y, 0.064);
      g.fill({ color: 0xd96b27, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.026, alpha: 0.94 * fade });
      break;
    }

    case 'gale': {
      // 左手旋风环刃流光弧 + 右手风镰青岚握扣
      g.circle(-0.48, -0.2, 0.052);
      g.stroke({ color: 0xe0fdfa, width: 0.022, alpha: 0.92 * fade });

      g.circle(hand.x, hand.y, 0.054);
      g.fill({ color: 0x2dd4bf, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: 0.92 * fade });
      break;
    }

    case 'prism': {
      // 左手悬浮星盘四芒微光 + 右手紫晶星枪金箍
      const ax = -0.49;
      const ay = -0.22;
      g.circle(ax, ay, 0.055);
      g.stroke({ color: 0xfef08a, width: 0.022, alpha: 0.92 * fade });
      g.moveTo(ax - 0.04, ay);
      g.lineTo(ax + 0.04, ay);
      g.moveTo(ax, ay - 0.04);
      g.lineTo(ax, ay + 0.04);
      g.stroke({ color: 0xf0abfc, width: 0.02, cap: 'round', alpha: 0.95 * fade });

      g.circle(hand.x, hand.y, 0.056);
      g.fill({ color: 0xe879f9, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: 0.92 * fade });
      break;
    }

    default:
      break;
  }
}

/**
 * 绘制骑手随动层的七英雄专属盾牌、头冠与肩背披挂。
 * 当全七英雄专属手绘骑手贴图已加载时，统一走轻量高光点缀与握环，绝不遮挡手绘盔羽、发辫、猎帽与副手兵器。
 */
export function drawHeroRiderGear(g: Graphics, ball: BallBody, fade: number): void {
  if (getHeroRiderPack(ball.hero)) {
    drawBespokeRiderAccents(g, ball, fade);
    return;
  }

  const team = teamPalette(ball.team);
  const sx = -0.455;
  const sy = -0.175;
  const hx = 0.075;
  const hy = -0.325;

  switch (ball.hero) {
    case 'hook': {
      g.circle(sx, sy, 0.085);
      g.fill({ color: 0xd9a520, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.026, alpha: 0.9 * fade });
      g.circle(sx, sy, 0.036);
      g.fill({ color: 0xfff1a8, alpha: fade });

      g.moveTo(hx - 0.14, hy - 0.12);
      g.quadraticCurveTo(hx, hy - 0.22, hx + 0.14, hy - 0.12);
      g.stroke({ color: 0xd9a520, width: 0.032, cap: 'round', alpha: 0.95 * fade });
      break;
    }

    case 'ring': {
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
      g.ellipse(sx, sy, 0.215, 0.39);
      g.fill({ color: 0xc99c38, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.032, alpha: 0.95 * fade });

      g.ellipse(sx, sy, 0.17, 0.315);
      g.fill({ color: 0x286b3e, alpha: fade });

      g.ellipse(sx, sy - 0.11, 0.12, 0.14);
      g.fill({ color: team.main, alpha: 0.92 * fade });

      g.moveTo(sx, sy - 0.31);
      g.lineTo(sx, sy + 0.31);
      g.moveTo(sx - 0.17, sy);
      g.lineTo(sx + 0.17, sy);
      g.stroke({ color: 0xe2b94b, width: 0.042, cap: 'round', alpha: fade });
      g.circle(sx, sy, 0.068);
      g.fill({ color: 0x3da35d, alpha: fade });
      g.stroke({ color: 0xfff0a6, width: 0.024, alpha: fade });

      for (let i = 0; i < 4; i += 1) {
        const t = i / 3;
        const cx = -0.18 + t * 0.54;
        const cy = -0.05 + Math.sin(t * Math.PI) * 0.11;
        g.ellipse(cx, cy, 0.058, 0.034);
        g.stroke({ color: OUTLINE_DARK, width: 0.04, alpha: 0.9 * fade });
        g.ellipse(cx, cy, 0.058, 0.034);
        g.stroke({ color: 0xe2b94b, width: 0.022, alpha: fade });
      }

      g.roundRect(hx - 0.038, hy - 0.24, 0.076, 0.34, 0.03);
      g.fill({ color: 0x3da35d, alpha: fade });
      g.stroke({ color: 0xe2b94b, width: 0.022, alpha: fade });
      break;
    }

    case 'nail': {
      const w = 0.21;
      const h = 0.41;
      for (const dy of [-0.22, 0, 0.22]) {
        const py = sy + dy;
        g.moveTo(sx - w + 0.02, py - 0.055);
        g.lineTo(sx - w - 0.17, py);
        g.lineTo(sx - w + 0.02, py + 0.055);
        g.closePath();
        g.fill({ color: 0xd6dde6, alpha: fade });
        g.stroke({ color: IRON_DARK, width: 0.026, join: 'round', alpha: 0.95 * fade });
      }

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

      g.roundRect(sx - w * 0.62, sy - h * 0.74, w * 1.24, h * 1.48, 0.04);
      g.fill({ color: team.deep, alpha: fade });
      g.stroke({ color: 0xe0a958, width: 0.03, alpha: fade });
      g.circle(sx, sy, 0.068);
      g.fill({ color: 0xe0a958, alpha: fade });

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
      g.moveTo(sx, sy - 0.43);
      g.quadraticCurveTo(sx + 0.21, sy - 0.18, sx + 0.17, sy + 0.36);
      g.lineTo(sx, sy + 0.44);
      g.lineTo(sx - 0.19, sy + 0.32);
      g.quadraticCurveTo(sx - 0.24, sy - 0.16, sx, sy - 0.43);
      g.closePath();
      g.fill({ color: team.main, alpha: fade });
      g.stroke({ color: 0xdff8ff, width: 0.034, join: 'round', alpha: fade });

      g.moveTo(sx + 0.04, sy - 0.24);
      g.lineTo(sx - 0.06, sy - 0.02);
      g.lineTo(sx + 0.05, sy + 0.02);
      g.lineTo(sx - 0.04, sy + 0.24);
      g.stroke({ color: 0x67d4ef, width: 0.04, join: 'round', cap: 'round', alpha: fade });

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
      g.ellipse(sx, sy, 0.215, 0.39);
      g.fill({ color: 0x7c4d25, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.034, alpha: 0.95 * fade });

      g.ellipse(sx, sy, 0.155, 0.28);
      g.fill({ color: team.main, alpha: fade });
      g.stroke({ color: 0xc5ccd4, width: 0.03, alpha: fade });

      g.ellipse(sx, sy, 0.072, 0.13);
      g.fill({ color: 0xc5ccd4, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: fade });

      for (const off of [-0.042, 0, 0.042]) {
        g.moveTo(-0.22, -0.24 + off);
        g.quadraticCurveTo(0.08, -0.05 + off, 0.34, 0.14 + off);
        g.stroke({ color: OUTLINE_DARK, width: 0.048, cap: 'round', alpha: 0.85 * fade });
        g.moveTo(-0.22, -0.24 + off);
        g.quadraticCurveTo(0.08, -0.05 + off, 0.34, 0.14 + off);
        g.stroke({ color: off === 0 ? 0xd8aa6c : 0xb8874b, width: 0.028, cap: 'round', alpha: fade });
      }

      g.circle(hx, hy, 0.235);
      g.stroke({ color: IRON_DARK, width: 0.052, alpha: 0.92 * fade });
      g.circle(hx, hy, 0.235);
      g.stroke({ color: 0x8d97a3, width: 0.028, alpha: fade });
      break;
    }

    case 'mirror': {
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

      g.roundRect(sx - w * 0.72, sy - h * 0.78, w * 1.44, h * 1.56, 0.05);
      g.stroke({ color: team.main, width: 0.036, alpha: 0.95 * fade });
      g.ellipse(sx, sy, w * 0.58, h * 0.64);
      g.fill({ color: 0x9cd6ff, alpha: fade });

      g.moveTo(sx - 0.09, sy - 0.18);
      g.lineTo(sx + 0.08, sy - 0.02);
      g.moveTo(sx - 0.07, sy + 0.02);
      g.lineTo(sx + 0.09, sy + 0.18);
      g.stroke({ color: 0xf5fbff, width: 0.034, cap: 'round', alpha: 0.96 * fade });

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

    case 'quake': {
      // 震锤：破城撞钉重铜圆腕盾 + 双角熔岩头盔
      g.circle(sx, sy, 0.285);
      g.fill({ color: 0xd96b27, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.036, alpha: 0.95 * fade });
      g.circle(sx, sy, 0.19);
      g.fill({ color: team.main, alpha: fade });
      g.circle(sx, sy, 0.075);
      g.fill({ color: 0xffd27d, alpha: fade });

      g.moveTo(hx - 0.16, hy - 0.08);
      g.lineTo(hx - 0.3, hy - 0.26);
      g.lineTo(hx - 0.1, hy - 0.18);
      g.closePath();
      g.fill({ color: 0xffd27d, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: 0.95 * fade });

      g.moveTo(hx + 0.16, hy - 0.08);
      g.lineTo(hx + 0.3, hy - 0.26);
      g.lineTo(hx + 0.1, hy - 0.18);
      g.closePath();
      g.fill({ color: 0xffd27d, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: 0.95 * fade });
      break;
    }

    case 'gale': {
      // 风镰：青岚旋风副轮刃 + 飞羽银冠
      g.circle(sx, sy, 0.25);
      g.stroke({ color: OUTLINE_DARK, width: 0.09, alpha: 0.95 * fade });
      g.circle(sx, sy, 0.25);
      g.stroke({ color: 0x2dd4bf, width: 0.048, alpha: fade });
      g.circle(sx, sy, 0.12);
      g.stroke({ color: 0xe0fdfa, width: 0.026, alpha: fade });

      g.moveTo(hx - 0.12, hy - 0.1);
      g.lineTo(hx - 0.26, hy - 0.3);
      g.lineTo(hx - 0.04, hy - 0.18);
      g.closePath();
      g.fill({ color: 0x2dd4bf, alpha: fade });
      g.moveTo(hx + 0.12, hy - 0.1);
      g.lineTo(hx + 0.26, hy - 0.3);
      g.lineTo(hx + 0.04, hy - 0.18);
      g.closePath();
      g.fill({ color: 0xe0fdfa, alpha: fade });
      break;
    }

    case 'prism': {
      // 折星：鎏金星盘副环 + 紫晶棱冠
      g.circle(sx, sy, 0.24);
      g.stroke({ color: OUTLINE_DARK, width: 0.085, alpha: 0.95 * fade });
      g.circle(sx, sy, 0.24);
      g.stroke({ color: 0xfef08a, width: 0.044, alpha: fade });
      g.moveTo(sx - 0.16, sy);
      g.lineTo(sx + 0.16, sy);
      g.moveTo(sx, sy - 0.16);
      g.lineTo(sx, sy + 0.16);
      g.stroke({ color: 0xe879f9, width: 0.032, cap: 'round', alpha: fade });

      g.moveTo(hx, hy - 0.32);
      g.lineTo(hx + 0.13, hy - 0.12);
      g.lineTo(hx, hy - 0.04);
      g.lineTo(hx - 0.13, hy - 0.12);
      g.closePath();
      g.fill({ color: 0xe879f9, alpha: fade });
      g.stroke({ color: 0xfef08a, width: 0.026, join: 'round', alpha: fade });
      break;
    }
  }
}

function handAnchors(ball: BallBody): {
  buttX: number;
  buttY: number;
  guardBackX: number;
  guardBackY: number;
  guardFrontX: number;
  guardFrontY: number;
} {
  if (getHeroRiderPack(ball.hero)) {
    const h = HERO_RIDER_SPECS[ball.hero].rightHandWorld;
    // 从真实枪尖 (0, -2.24) 反向穿过骑手右手 (h.x, h.y) 延伸至枪尾配重
    const ux = -h.x;
    const uy = -SPEAR_TIP_DIST - h.y;
    const uLen = Math.hypot(ux, uy) || 1;
    const dirX = ux / uLen;
    const dirY = uy / uLen;
    const buttDist = ball.hero === 'arc' ? 0.56 : 0.42;
    return {
      buttX: h.x - dirX * buttDist,
      buttY: h.y - dirY * buttDist,
      guardBackX: h.x,
      guardBackY: h.y,
      guardFrontX: h.x + dirX * 0.2,
      guardFrontY: h.y + dirY * 0.2,
    };
  }
  return {
    buttX: 0.44,
    buttY: 0.28,
    guardBackX: 0.37,
    guardBackY: -0.14,
    guardFrontX: 0.33,
    guardFrontY: -0.36,
  };
}

/**
 * 绘制枪头底层武器长杆、护手盘与尾配重（局部坐标系：rotation = hookRiderRotation，枪尖严格锚在 (0, -2.24)）。
 */
export function drawHeroLanceShaft(g: Graphics, ball: BallBody, fade: number, ready: boolean): void {
  const team = teamPalette(ball.team);
  const { buttX, buttY, guardBackX, guardBackY, guardFrontX, guardFrontY } = handAnchors(ball);
  const neckX = 0;
  const neckY = -1.84;

  const dx = neckX - buttX;
  const dy = neckY - buttY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  switch (ball.hero) {
    case 'chain': {
      // 链生：翡翠圣枪杆 + 螺旋缠绕金翠锁链 + 尾坠金球
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: OUTLINE_DARK, width: 0.118, cap: 'round', alpha: 0.95 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: 0x26653b, width: 0.066, cap: 'round', alpha: fade });

      const links = 7;
      for (let i = 0; i < links; i += 1) {
        const t0 = (i + 0.1) / links;
        const t1 = (i + 0.85) / links;
        const x0 = guardFrontX + (neckX - guardFrontX) * t0;
        const y0 = guardFrontY + (neckY - guardFrontY) * t0;
        const x1 = guardFrontX + (neckX - guardFrontX) * t1;
        const y1 = guardFrontY + (neckY - guardFrontY) * t1;
        const side = i % 2 === 0 ? 1 : -1;
        g.moveTo(x0 - nx * 0.055 * side, y0 - ny * 0.055 * side);
        g.quadraticCurveTo(
          0.5 * (x0 + x1) + nx * 0.075 * side,
          0.5 * (y0 + y1) + ny * 0.075 * side,
          x1 - nx * 0.045 * side,
          y1 - ny * 0.045 * side,
        );
        g.stroke({ color: OUTLINE_DARK, width: 0.048, cap: 'round', alpha: 0.9 * fade });
        g.moveTo(x0 - nx * 0.055 * side, y0 - ny * 0.055 * side);
        g.quadraticCurveTo(
          0.5 * (x0 + x1) + nx * 0.075 * side,
          0.5 * (y0 + y1) + ny * 0.075 * side,
          x1 - nx * 0.045 * side,
          y1 - ny * 0.045 * side,
        );
        g.stroke({ color: i % 2 === 0 ? 0xe2b94b : 0x3da35d, width: 0.026, cap: 'round', alpha: fade });
      }

      g.circle(buttX, buttY, 0.068);
      g.fill({ color: 0xe2b94b, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.026, alpha: fade });

      g.circle(guardFrontX, guardFrontY, 0.105);
      g.fill({ color: 0x3da35d, alpha: fade });
      g.stroke({ color: 0xe2b94b, width: 0.032, alpha: fade });
      return;
    }

    case 'ring': {
      // 磁环：银青司南导磁杖矛杆 + 尾端青铜空心环 + 导磁线圈箍
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: OUTLINE_DARK, width: 0.122, cap: 'round', alpha: 0.94 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: 0x9fb2c4, width: 0.068, cap: 'round', alpha: fade });

      for (const t of [0.24, 0.5, 0.76]) {
        const cx = guardFrontX + (neckX - guardFrontX) * t;
        const cy = guardFrontY + (neckY - guardFrontY) * t;
        g.moveTo(cx - nx * 0.064, cy - ny * 0.064);
        g.lineTo(cx + nx * 0.064, cy + ny * 0.064);
        g.stroke({ color: ready ? 0x7ef7ff : 0x3ec9d6, width: 0.04, cap: 'round', alpha: fade });
      }

      g.circle(buttX, buttY + 0.04, 0.088);
      g.stroke({ color: OUTLINE_DARK, width: 0.05, alpha: 0.95 * fade });
      g.circle(buttX, buttY + 0.04, 0.088);
      g.stroke({ color: 0xd4a24c, width: 0.028, alpha: fade });
      return;
    }

    case 'nail': {
      // 钉壳：黑钢重型螺旋破甲钻枪（铆钉圆筒护手座 + 七道螺旋切削钢棱直贯 -2.24 枪尖）
      const tipX = 0;
      const tipY = -SPEAR_TIP_DIST;
      g.moveTo(buttX, buttY);
      g.lineTo(guardFrontX, guardFrontY);
      g.stroke({ color: IRON_DARK, width: 0.145, cap: 'round', alpha: 0.96 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(guardFrontX, guardFrontY);
      g.stroke({ color: 0x565e68, width: 0.088, cap: 'round', alpha: fade });
      g.circle(buttX, buttY, 0.082);
      g.fill({ color: 0x565e68, alpha: fade });
      g.stroke({ color: IRON_DARK, width: 0.028, alpha: fade });

      const cw = 0.175;
      g.moveTo(guardBackX + nx * cw, guardBackY + ny * cw);
      g.lineTo(guardFrontX + nx * (cw * 0.88), guardFrontY + ny * (cw * 0.88));
      g.lineTo(guardFrontX - nx * (cw * 0.88), guardFrontY - ny * (cw * 0.88));
      g.lineTo(guardBackX - nx * cw, guardBackY - ny * cw);
      g.closePath();
      g.fill({ color: 0x464e57, alpha: fade });
      g.stroke({ color: IRON_DARK, width: 0.034, join: 'round', alpha: 0.96 * fade });
      g.circle(guardBackX + nx * 0.09, guardBackY + ny * 0.09, 0.022);
      g.circle(guardBackX - nx * 0.09, guardBackY - ny * 0.09, 0.022);
      g.fill({ color: 0xe0a958, alpha: fade });

      const baseW = 0.142;
      g.moveTo(guardFrontX + nx * baseW, guardFrontY + ny * baseW);
      g.lineTo(tipX, tipY);
      g.lineTo(guardFrontX - nx * baseW, guardFrontY - ny * baseW);
      g.closePath();
      g.fill({ color: 0x565e68, alpha: fade });

      g.moveTo(guardFrontX - nx * (baseW * 0.92), guardFrontY - ny * (baseW * 0.92));
      g.lineTo(tipX, tipY);
      g.lineTo(guardFrontX, guardFrontY);
      g.closePath();
      g.fill({ color: ready ? 0x9aa6b4 : 0x7e8894, alpha: 0.85 * fade });

      g.moveTo(guardFrontX + nx * baseW, guardFrontY + ny * baseW);
      g.lineTo(tipX, tipY);
      g.lineTo(guardFrontX - nx * baseW, guardFrontY - ny * baseW);
      g.closePath();
      g.stroke({ color: IRON_DARK, width: 0.032, join: 'round', alpha: 0.96 * fade });

      const turns = 7;
      for (let i = 0; i < turns; i += 1) {
        const t0 = (i + 0.12) / (turns + 0.4);
        const t1 = Math.min(0.95, t0 + 0.095);
        const w0 = baseW * (1 - t0);
        const w1 = baseW * (1 - t1);
        const xL = guardFrontX + (tipX - guardFrontX) * t0 - nx * w0 * 0.92;
        const yL = guardFrontY + (tipY - guardFrontY) * t0 - ny * w0 * 0.92;
        const xR = guardFrontX + (tipX - guardFrontX) * t1 + nx * w1 * 0.92;
        const yR = guardFrontY + (tipY - guardFrontY) * t1 + ny * w1 * 0.92;
        g.moveTo(xL, yL);
        g.lineTo(xR, yR);
        g.stroke({ color: IRON_DARK, width: 0.032, cap: 'round', alpha: 0.92 * fade });
        g.moveTo(xL, yL - 0.018);
        g.lineTo(xR, yR - 0.018);
        g.stroke({ color: 0xd0dae5, width: 0.018, cap: 'round', alpha: 0.85 * fade });
      }
      return;
    }

    case 'arc': {
      // 闪弧：乌钢长戟杆直贯矛头套筒（-1.94）+ 戟颈阵营燕尾飘带
      const neckArcX = 0;
      const neckArcY = -1.94;
      g.moveTo(0.03, -1.62);
      g.quadraticCurveTo(0.32, -1.5, 0.42, -1.26);
      g.lineTo(0.31, -1.28);
      g.quadraticCurveTo(0.24, -1.42, 0.03, -1.53);
      g.closePath();
      g.fill({ color: team.main, alpha: 0.95 * fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, join: 'round', alpha: 0.92 * fade });

      g.moveTo(buttX, buttY);
      g.lineTo(neckArcX, neckArcY);
      g.stroke({ color: 0x1b242c, width: 0.108, cap: 'round', alpha: 0.95 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(neckArcX, neckArcY);
      g.stroke({ color: 0x526272, width: 0.058, cap: 'round', alpha: fade });

      if (ready) {
        g.moveTo(guardFrontX, guardFrontY);
        g.lineTo(neckArcX, neckArcY);
        g.stroke({ color: 0x67d4ef, width: 0.022, cap: 'round', alpha: 0.85 * fade });
      }
      return;
    }

    case 'well': {
      // 井绳：梣木鱼叉长杆 + 矛颈厚实多圈麻绳捆扎 + 弧形回拽缆绳
      g.moveTo(0.05, -1.58);
      g.quadraticCurveTo(0.36, -0.96, guardFrontX + 0.04, guardFrontY);
      g.stroke({ color: OUTLINE_DARK, width: 0.052, cap: 'round', alpha: 0.88 * fade });
      g.moveTo(0.05, -1.58);
      g.quadraticCurveTo(0.36, -0.96, guardFrontX + 0.04, guardFrontY);
      g.stroke({ color: 0xd2a468, width: 0.028, cap: 'round', alpha: fade });

      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: OUTLINE_DARK, width: 0.128, cap: 'round', alpha: 0.95 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: 0x704523, width: 0.076, cap: 'round', alpha: fade });

      for (const t of [0.64, 0.71, 0.78, 0.85, 0.92]) {
        const cx = guardFrontX + (neckX - guardFrontX) * t;
        const cy = guardFrontY + (neckY - guardFrontY) * t;
        g.moveTo(cx - nx * 0.082, cy - ny * 0.082);
        g.lineTo(cx + nx * 0.082, cy + ny * 0.082);
        g.stroke({ color: OUTLINE_DARK, width: 0.062, cap: 'round', alpha: 0.92 * fade });
        g.moveTo(cx - nx * 0.076, cy - ny * 0.076);
        g.lineTo(cx + nx * 0.076, cy + ny * 0.076);
        g.stroke({ color: 0xd8ab6e, width: 0.038, cap: 'round', alpha: fade });
      }

      g.circle(buttX, buttY + 0.04, 0.072);
      g.stroke({ color: IRON_DARK, width: 0.042, alpha: fade });
      g.circle(buttX, buttY + 0.04, 0.072);
      g.stroke({ color: 0xb8874b, width: 0.022, alpha: fade });
      return;
    }

    case 'mirror': {
      // 镜卫：菱晶剑柄 + 圣银护手（长棱镜剑刃在 weaponHead 绘制直通 -2.24）
      const hiltEndX = guardFrontX + (neckX - guardFrontX) * 0.16;
      const hiltEndY = guardFrontY + (neckY - guardFrontY) * 0.16;
      g.moveTo(buttX, buttY);
      g.lineTo(hiltEndX, hiltEndY);
      g.stroke({ color: 0x2b4663, width: 0.125, cap: 'round', alpha: 0.95 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(hiltEndX, hiltEndY);
      g.stroke({ color: 0xdbe9f6, width: 0.072, cap: 'round', alpha: fade });

      g.moveTo(buttX, buttY - 0.07);
      g.lineTo(buttX + 0.07, buttY + 0.02);
      g.lineTo(buttX, buttY + 0.11);
      g.lineTo(buttX - 0.07, buttY + 0.02);
      g.closePath();
      g.fill({ color: 0x9cd6ff, alpha: fade });
      g.stroke({ color: 0x2b4663, width: 0.026, alpha: fade });

      g.moveTo(hiltEndX, hiltEndY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: 0x9cd6ff, width: 0.05, cap: 'round', alpha: 0.85 * fade });
      return;
    }

    case 'quake': {
      // 震锤：铜箍重铁破城长锤杆
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: OUTLINE_DARK, width: 0.145, cap: 'round', alpha: 0.96 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: 0x8b5a2b, width: 0.088, cap: 'round', alpha: fade });
      for (const t of [0.22, 0.52, 0.82]) {
        const rx = buttX + (neckX - buttX) * t;
        const ry = buttY + (neckY - buttY) * t;
        g.circle(rx, ry, 0.062);
        g.fill({ color: 0xd96b27, alpha: fade });
        g.stroke({ color: OUTLINE_DARK, width: 0.022, alpha: 0.92 * fade });
      }
      g.circle(buttX, buttY + 0.04, 0.082);
      g.fill({ color: 0xffd27d, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.026, alpha: 0.95 * fade });
      return;
    }

    case 'gale': {
      // 风镰：青岚银羽修长弯镰杆 + 尾端飘带环
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: OUTLINE_DARK, width: 0.118, cap: 'round', alpha: 0.95 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: 0xdbeafe, width: 0.064, cap: 'round', alpha: fade });
      g.moveTo(guardFrontX, guardFrontY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: 0x2dd4bf, width: 0.032, cap: 'round', alpha: 0.92 * fade });
      g.moveTo(buttX, buttY);
      g.quadraticCurveTo(buttX - 0.16, buttY + 0.16, buttX - 0.04, buttY + 0.28);
      g.stroke({ color: 0x2dd4bf, width: 0.038, cap: 'round', alpha: 0.9 * fade });
      return;
    }

    case 'prism': {
      // 折星：玫瑰金星轨导棱枪杆 + 紫晶棱节 + 尾端悬浮四芒星配重
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: OUTLINE_DARK, width: 0.116, cap: 'round', alpha: 0.95 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(neckX, neckY);
      g.stroke({ color: 0xf4c986, width: 0.064, cap: 'round', alpha: fade });
      for (const t of [0.28, 0.62]) {
        const cx = guardFrontX + (neckX - guardFrontX) * t;
        const cy = guardFrontY + (neckY - guardFrontY) * t;
        g.circle(cx, cy, 0.052);
        g.fill({ color: ready ? 0xf0abfc : 0xc026d3, alpha: fade });
        g.stroke({ color: OUTLINE_DARK, width: 0.022, alpha: 0.92 * fade });
      }
      g.circle(buttX, buttY + 0.03, 0.072);
      g.fill({ color: 0xe879f9, alpha: fade });
      g.stroke({ color: 0xfef08a, width: 0.028, alpha: fade });
      return;
    }

    default: {
      // 钩刺：经典鎏金阵营锦缎重骑枪杆
      const w0 = 0.092;
      const w1 = 0.042;
      g.moveTo(buttX, buttY);
      g.lineTo(guardBackX, guardBackY);
      g.stroke({ color: OUTLINE_DARK, width: 0.135, cap: 'round', alpha: 0.95 * fade });
      g.moveTo(buttX, buttY);
      g.lineTo(guardBackX, guardBackY);
      g.stroke({ color: 0xd9a520, width: 0.078, cap: 'round', alpha: 0.95 * fade });

      g.moveTo(buttX, buttY);
      g.quadraticCurveTo(buttX + 0.16, buttY + 0.14, buttX + 0.02, buttY + 0.22);
      g.stroke({ color: OUTLINE_DARK, width: 0.068, cap: 'round', alpha: 0.95 * fade });
      g.moveTo(buttX, buttY);
      g.quadraticCurveTo(buttX + 0.16, buttY + 0.14, buttX + 0.02, buttY + 0.22);
      g.stroke({ color: 0xd9a520, width: 0.038, cap: 'round', alpha: fade });

      g.moveTo(guardFrontX + nx * w0, guardFrontY + ny * w0);
      g.lineTo(neckX + nx * w1, neckY + ny * w1);
      g.lineTo(neckX - nx * w1, neckY - ny * w1);
      g.lineTo(guardFrontX - nx * w0, guardFrontY - ny * w0);
      g.closePath();
      g.fill({ color: 0xd9a520, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.032, join: 'round', alpha: 0.94 * fade });

      for (const t of [0.22, 0.48, 0.74]) {
        const cx = guardFrontX + (neckX - guardFrontX) * t;
        const cy = guardFrontY + (neckY - guardFrontY) * t;
        const w = w0 * (1 - t * 0.45);
        g.moveTo(cx - nx * w, cy - ny * w);
        g.lineTo(cx + nx * w, cy + ny * w);
        g.stroke({ color: team.main, width: 0.056, cap: 'butt', alpha: 0.92 * fade });
      }

      g.moveTo(guardFrontX + nx * 0.024, guardFrontY + ny * 0.024);
      g.lineTo(neckX + nx * 0.01, neckY + ny * 0.01);
      g.stroke({ color: 0xfff1a8, width: 0.028, cap: 'round', alpha: (ready ? 0.95 : 0.48) * fade });

      const vw = 0.15;
      g.moveTo(guardBackX + nx * vw, guardBackY + ny * vw);
      g.lineTo(guardFrontX + nx * (vw * 0.52), guardFrontY + ny * (vw * 0.52));
      g.lineTo(guardFrontX - nx * (vw * 0.52), guardFrontY - ny * (vw * 0.52));
      g.lineTo(guardBackX - nx * vw, guardBackY - ny * vw);
      g.closePath();
      g.fill({ color: 0xd9a520, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.034, join: 'round', alpha: 0.95 * fade });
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
      // 钩刺：手绘描边风格双切面鎏金破甲矛头 + 外侧标志性弯钩倒刺（直抵 -2.24，彻底取代旧模糊位图枪尖）
      // 矛颈精钢箍环
      g.roundRect(-0.058, -1.84, 0.116, 0.09, 0.024);
      g.fill({ color: 0xc9d3de, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.026, alpha: 0.95 * fade });

      // 外侧标志性大弯钩倒刺
      g.moveTo(0.02, -2.1);
      g.quadraticCurveTo(0.24, -1.98, 0.21, -1.7);
      g.lineTo(0.11, -1.79);
      g.quadraticCurveTo(0.12, -1.91, 0.02, -1.95);
      g.closePath();
      g.fill({ color: 0xd9a520, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });

      g.moveTo(0.04, -2.06);
      g.quadraticCurveTo(0.18, -1.96, 0.17, -1.77);
      g.stroke({ color: 0xfff1a8, width: 0.018, cap: 'round', alpha: 0.92 * fade });

      // 左阳面耀金主矛刃
      g.moveTo(0, tipY);
      g.lineTo(-0.088, -1.83);
      g.lineTo(0, -1.77);
      g.closePath();
      g.fill({ color: 0xffe680, alpha: fade });

      // 右阴面沉金主矛刃
      g.moveTo(0, tipY);
      g.lineTo(0.088, -1.83);
      g.lineTo(0, -1.77);
      g.closePath();
      g.fill({ color: 0xd9a520, alpha: fade });

      // 深墨描边与亮金中脊
      g.moveTo(0, tipY);
      g.lineTo(-0.088, -1.83);
      g.lineTo(0, -1.77);
      g.lineTo(0.088, -1.83);
      g.closePath();
      g.stroke({ color: OUTLINE_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });

      g.moveTo(0, tipY + 0.04);
      g.lineTo(0, -1.8);
      g.stroke({ color: 0xfff8c8, width: 0.02, cap: 'round', alpha: 0.95 * fade });
      break;
    }

    case 'ring': {
      // 磁环：银青三叉音叉导磁矛头（中锋直抵 -2.24，双侧弯弧磁极叉抱合）
      for (const side of [-1, 1] as const) {
        g.moveTo(0, -1.72);
        g.quadraticCurveTo(side * 0.22, -1.84, side * 0.13, -2.18);
        g.stroke({ color: OUTLINE_DARK, width: 0.068, cap: 'round', alpha: 0.95 * fade });
        g.moveTo(0, -1.72);
        g.quadraticCurveTo(side * 0.22, -1.84, side * 0.13, -2.18);
        g.stroke({ color: 0xd7e4f0, width: 0.036, cap: 'round', alpha: fade });
      }
      // 中央导磁尖针直达 tipY (-2.24)
      g.moveTo(0, tipY);
      g.lineTo(-0.048, -1.76);
      g.lineTo(0.048, -1.76);
      g.closePath();
      g.fill({ color: 0x3ec9d6, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.026, join: 'round', alpha: 0.95 * fade });

      g.circle(0, -1.74, 0.062);
      g.fill({ color: 0xd4a24c, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: fade });
      break;
    }

    case 'chain': {
      // 链生：金翼护耳 + 切面翡翠圣晶长矛头（直抵 -2.24）
      for (const side of [-1, 1] as const) {
        g.moveTo(0, -1.78);
        g.lineTo(side * 0.17, -1.69);
        g.lineTo(side * 0.09, -1.62);
        g.lineTo(0, -1.69);
        g.closePath();
        g.fill({ color: 0xe2b94b, alpha: fade });
        g.stroke({ color: OUTLINE_DARK, width: 0.024, join: 'round', alpha: 0.95 * fade });
      }

      g.moveTo(0, tipY);
      g.lineTo(-0.095, -1.76);
      g.lineTo(0, -1.68);
      g.closePath();
      g.fill({ color: 0x56c97a, alpha: fade });

      g.moveTo(0, tipY);
      g.lineTo(0.095, -1.76);
      g.lineTo(0, -1.68);
      g.closePath();
      g.fill({ color: 0x3da35d, alpha: fade });

      g.moveTo(0, tipY);
      g.lineTo(-0.095, -1.76);
      g.lineTo(0, -1.68);
      g.lineTo(0.095, -1.76);
      g.closePath();
      g.stroke({ color: OUTLINE_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });

      g.moveTo(0, tipY + 0.05);
      g.lineTo(0, -1.71);
      g.stroke({ color: 0xe2b94b, width: 0.022, cap: 'round', alpha: 0.92 * fade });
      break;
    }

    case 'nail': {
      // 钉壳：螺旋破甲钻尖高硬乌钢钻顶（与长锥螺旋钻杆在 -2.24 精密闭合）
      g.moveTo(0, tipY);
      g.lineTo(-0.068, -1.94);
      g.lineTo(0, -1.89);
      g.lineTo(0.068, -1.94);
      g.closePath();
      g.fill({ color: 0xd0dae5, alpha: fade });
      g.stroke({ color: IRON_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });
      break;
    }

    case 'arc': {
      // 闪弧：宽展雷光新月斩马战戟（外侧大弧新月主刃 + 内侧反钩刺 + 紧固戟箍无缝衔接长杆直抵 -2.24）
      // 中锋长矛尖（-1.76 直达 -2.24）
      g.moveTo(0, tipY);
      g.lineTo(-0.055, -1.78);
      g.lineTo(0.055, -1.78);
      g.closePath();
      g.fill({ color: 0xdff6ff, alpha: fade });
      g.stroke({ color: 0x1a3846, width: 0.026, join: 'round', alpha: 0.96 * fade });

      // 外侧（+X）大张角新月主戟刃
      g.moveTo(0.01, -2.18);
      g.quadraticCurveTo(0.35, -1.96, 0.24, -1.52);
      g.quadraticCurveTo(0.11, -1.68, 0.01, -1.72);
      g.closePath();
      g.fill({ color: 0x67d4ef, alpha: fade });
      g.stroke({ color: 0x1a3846, width: 0.028, join: 'round', alpha: 0.96 * fade });

      // 内侧（-X）对称破甲副钩刺
      g.moveTo(-0.01, -1.94);
      g.quadraticCurveTo(-0.19, -1.86, -0.21, -1.66);
      g.quadraticCurveTo(-0.09, -1.73, -0.01, -1.75);
      g.closePath();
      g.fill({ color: 0xa5e8fa, alpha: fade });
      g.stroke({ color: 0x1a3846, width: 0.026, join: 'round', alpha: 0.95 * fade });

      // 戟颈金属套箍
      g.roundRect(-0.065, -1.81, 0.13, 0.11, 0.025);
      g.fill({ color: 0xcbe7f5, alpha: fade });
      g.stroke({ color: 0x1a3846, width: 0.024, alpha: 0.95 * fade });

      // 新月外刃亮白电弧脊
      g.moveTo(0.03, -2.14);
      g.quadraticCurveTo(0.29, -1.94, 0.21, -1.58);
      g.stroke({ color: 0xeefaff, width: 0.022, cap: 'round', alpha: 0.96 * fade });
      break;
    }

    case 'well': {
      // 井绳：双倒刺锻铁重鱼叉锚头（直抵 -2.24）
      g.moveTo(0, tipY);
      g.lineTo(0.175, -1.81);
      g.lineTo(0.075, -1.88);
      g.lineTo(0.045, -1.72);
      g.lineTo(-0.045, -1.72);
      g.lineTo(-0.075, -1.88);
      g.lineTo(-0.175, -1.81);
      g.closePath();
      g.fill({ color: 0x7c8794, alpha: fade });
      g.stroke({ color: IRON_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });

      g.moveTo(0, tipY + 0.03);
      g.lineTo(-0.14, -1.83);
      g.lineTo(0, -1.91);
      g.closePath();
      g.fill({ color: 0xdce4ec, alpha: 0.9 * fade });
      break;
    }

    case 'mirror': {
      // 镜卫：长菱形双切面发光圣晶阔剑骑枪刃（从手前护手盘直贯 -2.24 枪尖）
      const { guardFrontX, guardFrontY } = handAnchors(ball);
      const baseX = guardFrontX * 0.78;
      const baseY = Math.min(-0.62, guardFrontY - 0.16);
      const shoulderX = baseX * 0.65;
      const shoulderY = baseY - 0.22;
      const dx = -baseX;
      const dy = tipY - baseY;
      const blen = Math.hypot(dx, dy) || 1;
      const nx = -dy / blen;
      const ny = dx / blen;
      const hw = 0.132;

      // 左阳面纯白冰晶切面
      g.moveTo(0, tipY);
      g.lineTo(shoulderX - nx * hw, shoulderY - ny * hw);
      g.lineTo(baseX, baseY);
      g.closePath();
      g.fill({ color: 0xf5fbff, alpha: fade });

      // 右阴面晴空蓝晶切面
      g.moveTo(0, tipY);
      g.lineTo(shoulderX + nx * hw, shoulderY + ny * hw);
      g.lineTo(baseX, baseY);
      g.closePath();
      g.fill({ color: 0x7cc4f5, alpha: fade });

      // 棱镜剑刃边框与发光中脊线
      g.moveTo(0, tipY);
      g.lineTo(shoulderX - nx * hw, shoulderY - ny * hw);
      g.lineTo(baseX, baseY);
      g.lineTo(shoulderX + nx * hw, shoulderY + ny * hw);
      g.closePath();
      g.stroke({ color: 0x2b4663, width: 0.028, join: 'round', alpha: 0.95 * fade });

      g.moveTo(0, tipY + 0.04);
      g.lineTo(baseX, baseY - 0.03);
      g.stroke({ color: 0xffffff, width: 0.022, cap: 'round', alpha: 0.96 * fade });

      // 鎏金圣银菱形护手格
      g.moveTo(baseX - nx * 0.175, baseY - ny * 0.175);
      g.lineTo(baseX - dx * 0.04, baseY - dy * 0.04 - 0.06);
      g.lineTo(baseX + nx * 0.175, baseY + ny * 0.175);
      g.lineTo(baseX + dx * 0.03, baseY + dy * 0.03 + 0.06);
      g.closePath();
      g.fill({ color: 0xe6d39a, alpha: fade });
      g.stroke({ color: 0x2b4663, width: 0.026, join: 'round', alpha: 0.95 * fade });
      break;
    }

    case 'quake': {
      // 震锤：宽幅双面破城流星重锤头 + 顶刺精准锚定 tipY = -2.24
      const headCy = tipY + 0.34;
      // 顶破甲尖锥（对准 -2.24 碰撞枪尖）
      g.moveTo(0, tipY);
      g.lineTo(-0.095, headCy - 0.12);
      g.lineTo(0.095, headCy - 0.12);
      g.closePath();
      g.fill({ color: 0xffd27d, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });

      // 横置巨型玄铁熔岩方锤头
      g.roundRect(-0.27, headCy - 0.14, 0.54, 0.28, 0.045);
      g.fill({ color: 0x4b525c, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.032, alpha: 0.96 * fade });

      // 左右赤铜包边与熔岩核心纹
      g.roundRect(-0.28, headCy - 0.15, 0.11, 0.3, 0.03);
      g.roundRect(0.17, headCy - 0.15, 0.11, 0.3, 0.03);
      g.fill({ color: 0xd96b27, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: 0.95 * fade });

      g.circle(0, headCy, 0.068);
      g.fill({ color: 0xffb347, alpha: fade });
      break;
    }

    case 'gale': {
      // 风镰：大弧度新月青岚风刃（刃尖精准延伸至 tipY = -2.24，侧翼弯钩横展）
      g.moveTo(0, tipY);
      g.quadraticCurveTo(-0.38, tipY + 0.24, -0.34, tipY + 0.68);
      g.quadraticCurveTo(-0.14, tipY + 0.46, 0.04, tipY + 0.48);
      g.quadraticCurveTo(0.14, tipY + 0.24, 0, tipY);
      g.closePath();
      g.fill({ color: 0xe0fdfa, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });

      // 内弧青岚风纹核心刃带
      g.moveTo(-0.02, tipY + 0.07);
      g.quadraticCurveTo(-0.25, tipY + 0.26, -0.22, tipY + 0.54);
      g.quadraticCurveTo(-0.08, tipY + 0.39, 0.02, tipY + 0.4);
      g.closePath();
      g.fill({ color: 0x2dd4bf, alpha: fade });

      // 飞羽镰座金银箍
      g.circle(0.02, tipY + 0.48, 0.07);
      g.fill({ color: 0x2dd4bf, alpha: fade });
      g.stroke({ color: OUTLINE_DARK, width: 0.024, alpha: 0.94 * fade });
      break;
    }

    case 'prism': {
      // 折星：星穹折射紫晶棱枪头 + 玫瑰金双侧折光翼（矛尖精准锚定 tipY = -2.24）
      for (const side of [-1, 1] as const) {
        g.moveTo(0, tipY + 0.44);
        g.lineTo(side * 0.21, tipY + 0.34);
        g.lineTo(side * 0.12, tipY + 0.56);
        g.lineTo(0, tipY + 0.52);
        g.closePath();
        g.fill({ color: 0xf4c986, alpha: fade });
        g.stroke({ color: OUTLINE_DARK, width: 0.024, join: 'round', alpha: 0.95 * fade });
      }
      // 左亮紫晶切面
      g.moveTo(0, tipY);
      g.lineTo(-0.092, tipY + 0.42);
      g.lineTo(0, tipY + 0.52);
      g.closePath();
      g.fill({ color: 0xf5d0fe, alpha: fade });
      // 右深紫晶切面
      g.moveTo(0, tipY);
      g.lineTo(0.092, tipY + 0.42);
      g.lineTo(0, tipY + 0.52);
      g.closePath();
      g.fill({ color: 0xd946ef, alpha: fade });

      g.moveTo(0, tipY);
      g.lineTo(-0.092, tipY + 0.42);
      g.lineTo(0, tipY + 0.52);
      g.lineTo(0.092, tipY + 0.42);
      g.closePath();
      g.stroke({ color: OUTLINE_DARK, width: 0.028, join: 'round', alpha: 0.96 * fade });

      g.moveTo(0, tipY + 0.05);
      g.lineTo(0, tipY + 0.48);
      g.stroke({ color: 0xfef08a, width: 0.022, cap: 'round', alpha: 0.96 * fade });
      break;
    }
  }
}
