import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { spearCdFill } from '../core/collisionDamage';
import { BALL_RADIUS, BOUNTY_STREAK_MIN, SPEAR_TIP_DIST } from '../core/constants';
import { teamMetaOf } from '../core/teamMeta';
import { getHookRiderArt, HOOK_RIDER, hookRiderBodyTexture, hookRiderRotation } from './hookRiderArt';
import {
  getFallbackHeroRiderPack,
  getHeroRiderPack,
  heroRiderSpecJointLocal,
  LEGACY_HOOK_SPEC,
  type HeroRiderSpec,
} from './heroRiderArt';
import {
  createHookRiderRunState,
  hookRiderRunIdentity,
  stepHookRiderGait,
  type HookRiderGaitPose,
} from './hookRiderRun';
import {
  getHookRiderRunArt,
  type HookRiderRunArt,
} from './hookRiderRunArt';
import { drawHeroLanceShaft, drawHeroRiderGear, drawHeroWeaponHead } from './heroGear';
import { LIGHT_25D } from './depth25dView';
import { createSpeedFxState, resetSpeedFxState, syncBallSpeedFx } from './speedFx';

export type BallView25DOpts = {
  /** 2.5D 倾角进度 0..1 */
  tilt: number;
  /** 单位脚底投影到屏幕的像素坐标 X */
  screenX: number;
  /** 单位脚底投影到屏幕的像素坐标 Y */
  screenY: number;
  /** 该深度下 1 逻辑格对应的屏幕像素缩放（近大远小） */
  worldPxScale: number;
  /** 该深度下地面投影 Y 轴压扁比 */
  ySquash: number;
};

export type BallViewSyncOpts = {
  charging?: boolean;
  /** 仅本地玩家血条上方金色倒三角；队友/敌方不要传 true */
  selfMark?: boolean;
  /** 分层四蹄。分层已加载时默认开；显式 false 回退整图。 */
  showRun?: boolean;
  /** 推进步态的秒数。正式 ticker 每帧传入。 */
  runDt?: number;
  /** 预览放大时可隐藏编号/血条；正式入口不传。 */
  hideChrome?: boolean;
  /** 受击瞬间暖白闪光与轻抖强度 0..1 */
  hurtFlash?: number;
  /** 枪尖 1.5s CD 刚转好时的矛尖寒光十字强度 0..1 */
  spearReady?: number;
  /** 轻 2.5D 伪 Z 轴浮升高度（逻辑格，默认 0；>0 时平滑上移并轻微透视放大，不改逻辑碰撞） */
  visualZ?: number;
  /** 2.5D 斜视角参数：传入且 tilt > 0 时启用 7 层 Z 轴立体错位、接触投影与腾空离地 */
  view25d?: BallView25DOpts | null;
};

export type BallView = {
  root: Container;
  sync: (ball: BallBody, opts?: BallViewSyncOpts) => void;
};

const SPEAR_GOLD = 0xffe08a;
const SHIELD_RIM = 0xf4f0e4;
/**
 * 撞后微调仍开 0.3s 强拧窗；青色提示圈不再画到单位身上。
 * `draw` 必须为 false；色值只给自检对照，禁止再 stroke 到 ball Graphics。
 */
export const FINE_TUNE_RING = {
  draw: false,
  color: 0x7ee8ff,
  extraRadius: 0.16,
} as const;

/** 骑士皮世界尺寸相对初版半径 0.5 的倍率，与碰撞圆同步 */
const SKIN = BALL_RADIUS / 0.5;
const HP_BAR_WIDTH = 0.92 * SKIN;
const HP_BAR_HEIGHT = 0.1 * SKIN;
const HP_BAR_Y = -0.74 * SKIN;
export const HP_BAR_LAYOUT = {
  y: HP_BAR_Y,
  width: HP_BAR_WIDTH,
  height: HP_BAR_HEIGHT,
} as const;

/** 血条左侧阵营微盾章位置（承载 1/2 队伍编号，不遮挡骑士头盔） */
const BADGE_CX = -HP_BAR_WIDTH / 2 - 0.08 * SKIN;
const BADGE_CY = HP_BAR_Y + HP_BAR_HEIGHT * 0.66;
const BADGE_HALF_W = 0.105 * SKIN;
const BADGE_HALF_H = 0.125 * SKIN;

/**
 * 本人血条上方亮金实心倒三角（尖朝血条）+ 深色描边。
 * 轻微上下浮动，不随朝向转，不放大碰撞。旧奶黄脚底环不再绘制。
 */
export const SELF_MARK = {
  gold: 0xffd24a,
  brown: 0x3a2210,
  halfWidth: 0.28 * SKIN,
  height: 0.26 * SKIN,
  gap: 0.09 * SKIN,
  bob: 0.045 * SKIN,
  period: 1.4,
  outline: 0.038 * SKIN,
} as const;

export function selfMarkActive(isSelf: boolean, inPlay: boolean): boolean {
  return isSelf && inPlay;
}

export function selfMarkBob(phase: number): number {
  return Math.sin(phase) * SELF_MARK.bob;
}

export function selfMarkTipY(bob = 0): number {
  return HP_BAR_Y - SELF_MARK.gap + bob;
}

const SLOT_FILL = 0xfff8e7;
const SLOT_STROKE = 0x24160e;
const SLOT_FONT = 64;
const SLOT_BADGE_SCALE = 0.0022;

function unit(x: number, y: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  if (len < 1e-6) {
    return { x: 1, y: 0 };
  }
  return { x: x / len, y: y / len };
}

/** 骑装队色描边：保留函数与当前红蓝 ball.color；常驻自身识别改由血条上方倒三角承担，不再套到全体。 */
export function drawTeamRing(g: Graphics, ball: BallBody): void {
  const alpha = ball.invincibleRemain > 0 || ball.phaseRemain > 0 ? 0.72 : 1;
  g.circle(0, 0, BALL_RADIUS);
  g.stroke({ color: ball.color, width: 0.07 * SKIN, alpha: 0.95 * alpha });
}

/** 圆盾（贴图加载失败回退）。盾半径与碰撞圆一致。 */
function drawKnightShield(g: Graphics, ball: BallBody): void {
  const alpha = ball.invincibleRemain > 0 || ball.phaseRemain > 0 ? 0.72 : 1;
  const rim =
    ball.hero === 'ring'
      ? 0xb8fff4
      : ball.hero === 'chain'
        ? 0x86efac
        : ball.hero === 'nail'
          ? 0xf4bf6a
          : ball.hero === 'arc'
            ? 0x7dd3fc
            : ball.hero === 'well'
              ? 0xf59e0b
              : ball.hero === 'mirror'
                ? 0xa5d8ff
                : ball.hero === 'quake'
                  ? 0xf59e0b
                  : ball.hero === 'gale'
                    ? 0x5eead4
                    : ball.hero === 'prism'
                      ? 0xf0abfc
                      : SHIELD_RIM;
  g.circle(0, 0, BALL_RADIUS);
  g.fill({ color: ball.color, alpha });
  g.stroke({ color: rim, width: 0.055 * SKIN, alpha: 0.95 });
}

function slotDigits(slot: number): string {
  return String(Math.max(1, Math.floor(slot)));
}

function makeSlotLabel(slot: number): Text {
  const label = new Text({
    text: slotDigits(slot),
    style: {
      fontFamily: 'ui-rounded, ui-sans-serif, system-ui, sans-serif',
      fontSize: SLOT_FONT,
      fontWeight: '800',
      fill: SLOT_FILL,
      stroke: { color: SLOT_STROKE, width: 8, join: 'round' },
      align: 'center',
    },
  });
  label.anchor.set(0.5, 0.52);
  label.eventMode = 'none';
  return label;
}

function syncSlotLabel(label: Text, ball: BallBody): void {
  const digits = slotDigits(ball.teamSlot);
  if (label.text !== digits) {
    label.text = digits;
  }
  label.position.set(BADGE_CX, BADGE_CY - 0.008 * SKIN);
  label.scale.set((digits.length > 1 ? SLOT_BADGE_SCALE * 0.78 : SLOT_BADGE_SCALE) * SKIN);
  label.alpha = ball.invincibleRemain > 0 || ball.phaseRemain > 0 ? 0.85 : 1;
  label.visible = ball.inPlay;
}

/** 八骑赏金头顶实时赏金数字胶囊牌布局（位于血条正上方；本人倒三角自动上移避让） */
export const BOUNTY_PLAQUE_LAYOUT = {
  cy: HP_BAR_Y - 0.195 * SKIN,
  width: 0.66 * SKIN,
  height: 0.21 * SKIN,
  selfMarkLift: 0.295 * SKIN,
} as const;

const BOUNTY_FONT = 62;
const BOUNTY_TEXT_SCALE = 0.0026;

export function isBountyLeaderTier(ball: Pick<BallBody, 'bountyGold' | 'bountyRank'>): boolean {
  return (ball.bountyRank === 1 && ball.bountyGold >= 135) || ball.bountyGold >= 210;
}

function makeBountyLabel(): Text {
  const label = new Text({
    text: '',
    style: {
      fontFamily: 'ui-rounded, ui-sans-serif, system-ui, sans-serif',
      fontSize: BOUNTY_FONT,
      fontWeight: '900',
      fill: 0xfff6dc,
      stroke: { color: 0x221208, width: 9, join: 'round' },
      align: 'center',
    },
  });
  label.anchor.set(0.5, 0.52);
  label.eventMode = 'none';
  label.visible = false;
  return label;
}

function syncBountyLabel(label: Text, ball: BallBody): void {
  if (!ball.inPlay || ball.bountyGold <= 0) {
    label.visible = false;
    return;
  }
  const gold = Math.round(ball.bountyGold);
  const str = String(gold);
  if (label.text !== str) {
    label.text = str;
  }
  const leader = isBountyLeaderTier(ball);
  const high = !leader && gold >= 150;
  const targetFill = leader ? 0xfffbe0 : high ? 0xffe678 : 0xfff6dc;
  if (label.style.fill !== targetFill) {
    label.style.fill = targetFill;
  }
  const scaleMul = leader ? 1.08 : high ? 1.03 : 1;
  label.position.set(0.088 * SKIN, BOUNTY_PLAQUE_LAYOUT.cy - 0.004 * SKIN);
  label.scale.set(BOUNTY_TEXT_SCALE * SKIN * scaleMul);
  label.alpha = ball.invincibleRemain > 0 || ball.phaseRemain > 0 ? 0.88 : 1;
  label.visible = true;
}

/** 羽冠相对初版长度。只乘在主体羽冠上，冲锋残影不乘。 */
const PLUME_LENGTH = 0.6;

/** 羽冠：在瞄准/朝向反侧，略偏画面上方。 */
function drawPlume(g: Graphics, fx: number, fy: number, color: number): void {
  const rx = -fx;
  const ry = -fy;
  const px = -fy;
  const py = fx;
  const bx = rx * 0.42 * SKIN;
  const by = ry * 0.42 * SKIN;
  const lift = 0.12 * PLUME_LENGTH * SKIN;
  const midX = bx + (rx * 0.26 + px * 0.02) * PLUME_LENGTH * SKIN;
  const midY = by + ry * 0.26 * PLUME_LENGTH * SKIN - lift;
  const tipX = bx + rx * 0.52 * PLUME_LENGTH * SKIN;
  const tipY = by + ry * 0.52 * PLUME_LENGTH * SKIN - lift * 1.4;
  const halfW = 0.06 * PLUME_LENGTH * SKIN;
  const midW = 0.2 * PLUME_LENGTH * SKIN;

  g.moveTo(bx + px * halfW, by + py * halfW);
  g.quadraticCurveTo(midX + px * midW, midY + py * midW, tipX, tipY);
  g.quadraticCurveTo(midX - px * midW, midY - py * midW, bx - px * halfW, by - py * halfW);
  g.closePath();
  g.fill({ color, alpha: 0.96 });

  g.circle(bx, by, 0.042 * SKIN);
  g.fill({ color: SHIELD_RIM, alpha: 0.95 });
}

/** 中古材质化单位身周状态环：空闲时绝不绘制（保持 body 为空），且绝不使用旧微调青色 0x7ee8ff。 */
function drawUnitStatusFx(body: Graphics, next: BallBody): void {
  if (next.invincibleRemain > 0) {
    const pulse = 0.45 + 0.45 * (0.5 + 0.5 * Math.sin(next.invincibleRemain * 10));
    const r = BALL_RADIUS + 0.14 * SKIN;
    body.circle(0, 0, r);
    body.stroke({ color: 0xd4af37, width: 0.085 * SKIN, alpha: pulse * 0.65 });
    body.circle(0, 0, r);
    body.stroke({ color: 0xffffff, width: 0.048 * SKIN, alpha: pulse });
  }
  if (next.activeRamRemain > 0) {
    const r = BALL_RADIUS + 0.08 * SKIN;
    body.circle(0, 0, r);
    body.stroke({ color: 0x8c5a1c, width: 0.082 * SKIN, alpha: 0.85 });
    body.circle(0, 0, r);
    body.stroke({ color: SPEAR_GOLD, width: 0.048 * SKIN, alpha: 0.96 });
  }
  // fineTuneRemain 只驱动 0.3s 强拧，不再画青色提示圈。
  if (FINE_TUNE_RING.draw && next.fineTuneRemain > 0) {
    body.circle(0, 0, BALL_RADIUS + FINE_TUNE_RING.extraRadius * SKIN);
    body.stroke({ color: FINE_TUNE_RING.color, width: 0.05 * SKIN, alpha: 0.9 });
  }
  if (next.fieldRemain > 0) {
    const r = BALL_RADIUS + 0.2 * SKIN;
    body.circle(0, 0, r);
    body.stroke({ color: 0xb8893c, width: 0.072 * SKIN, alpha: 0.72 });
    body.circle(0, 0, r);
    body.stroke({ color: 0x5eead4, width: 0.042 * SKIN, alpha: 0.88 });
  }
  if (next.healRemain > 0) {
    // 链生回春：翠金锁链珠环
    const r = BALL_RADIUS + 0.19 * SKIN;
    body.circle(0, 0, r);
    body.stroke({ color: 0x285e3b, width: 0.075 * SKIN, alpha: 0.82 });
    body.circle(0, 0, r);
    body.stroke({ color: 0x86efac, width: 0.042 * SKIN, alpha: 0.92 });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      body.circle(Math.cos(a) * r, Math.sin(a) * r, 0.042 * SKIN);
      body.fill({ color: i % 2 === 0 ? 0xe2b94b : 0x86efac, alpha: 0.92 });
    }
  }
  if (next.burnRemain > 0) {
    const r = BALL_RADIUS + 0.2 * SKIN;
    body.circle(0, 0, r);
    body.stroke({ color: 0x7f1d1d, width: 0.072 * SKIN, alpha: 0.78 });
    body.circle(0, 0, r);
    body.stroke({ color: 0xfb7185, width: 0.042 * SKIN, alpha: 0.88 });
  }
  if (next.shieldRemain > 0 || next.leechRemain > 0) {
    const r = BALL_RADIUS + 0.24 * SKIN;
    body.circle(0, 0, r);
    body.stroke({ color: 0x8a6116, width: 0.078 * SKIN, alpha: 0.82 });
    body.circle(0, 0, r);
    body.stroke({ color: 0xfde68a, width: 0.046 * SKIN, alpha: 0.92 });
  }
  if (next.armorRemain > 0) {
    // 钉壳重甲/荆棘：乌铁八刺尖钉护环
    const fade = next.armorBroken ? 0.42 : 0.95;
    const r = BALL_RADIUS + 0.25 * SKIN;
    body.circle(0, 0, r);
    body.stroke({ color: 0x3a4048, width: 0.092 * SKIN, alpha: fade });
    body.circle(0, 0, r);
    body.stroke({ color: 0xf4bf6a, width: 0.046 * SKIN, alpha: fade });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const ox = Math.cos(a);
      const oy = Math.sin(a);
      const px = -oy;
      const py = ox;
      body.moveTo(ox * r + px * 0.048 * SKIN, oy * r + py * 0.048 * SKIN);
      body.lineTo(ox * (r + 0.12 * SKIN), oy * (r + 0.12 * SKIN));
      body.lineTo(ox * r - px * 0.048 * SKIN, oy * r - py * 0.048 * SKIN);
      body.closePath();
      body.fill({ color: 0xd8dfe8, alpha: fade });
      body.stroke({ color: 0x262b32, width: 0.02 * SKIN, join: 'round', alpha: fade });
    }
  }
  if (next.reflectRemain > 0 && next.reflectArmed) {
    const r = BALL_RADIUS + 0.17 * SKIN;
    body.circle(0, 0, r);
    body.stroke({ color: 0x881337, width: 0.075 * SKIN, alpha: 0.82 });
    body.circle(0, 0, r);
    body.stroke({ color: 0xfb7185, width: 0.044 * SKIN, alpha: 0.92 });
  }
  if (next.pinRemain > 0) {
    // 井绳捆缚/定身：粗麻绞索绳结箍
    const r = BALL_RADIUS + 0.12 * SKIN;
    body.circle(0, 0, r);
    body.stroke({ color: 0x5c3a1a, width: 0.095 * SKIN, alpha: 0.92 });
    body.circle(0, 0, r);
    body.stroke({ color: 0xf59e0b, width: 0.052 * SKIN, alpha: 0.95 });
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      body.circle(Math.cos(a) * r, Math.sin(a) * r, 0.045 * SKIN);
      body.fill({ color: 0xd9aa6c, alpha: 0.95 });
      body.stroke({ color: 0x422810, width: 0.02 * SKIN, alpha: 0.9 });
    }
  }
  if (next.grazeRemain > 0) {
    // 闪弧掠风：四道苍银新月旋刃弧
    const r = BALL_RADIUS + 0.18 * SKIN;
    const baseA = next.grazeRemain * 4;
    for (let i = 0; i < 4; i += 1) {
      const a0 = baseA + (i / 4) * Math.PI * 2;
      body.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
      body.arc(0, 0, r, a0, a0 + 0.95);
      body.stroke({ color: 0x7dd3fc, width: 0.055 * SKIN, cap: 'round', alpha: 0.9 });
    }
  }
  if (next.echoMarkRemain > 0) {
    const r = BALL_RADIUS + 0.22 * SKIN;
    body.circle(0, 0, r);
    body.stroke({ color: 0x581c87, width: 0.075 * SKIN, alpha: 0.8 });
    body.circle(0, 0, r);
    body.stroke({ color: 0xf0abfc, width: 0.045 * SKIN, alpha: 0.92 });
  }
  if (next.phaseRemain > 0) {
    body.circle(0, 0, BALL_RADIUS + 0.15 * SKIN);
    body.stroke({ color: 0xe0f2fe, width: 0.048 * SKIN, alpha: 0.68 });
  }
  if (next.refractRemain > 0) {
    // 镜卫折射：八角多切面冰晶棱镜护环
    const r = BALL_RADIUS + 0.25 * SKIN;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) {
        body.moveTo(px, py);
      } else {
        body.lineTo(px, py);
      }
    }
    body.closePath();
    body.stroke({ color: 0x2c4c70, width: 0.088 * SKIN, join: 'round', alpha: 0.88 });
    body.stroke({ color: 0xa5d8ff, width: 0.048 * SKIN, join: 'round', alpha: 0.95 });
    for (let i = 0; i < 8; i += 2) {
      const a = (i / 8) * Math.PI * 2;
      body.circle(Math.cos(a) * r, Math.sin(a) * r, 0.036 * SKIN);
      body.fill({ color: 0xf5fbff, alpha: 0.95 });
    }
  }
}

/** 矛尖（缺图回退）：指示 targetDir（点地 / 鼠标 / bot 目标）。 */
function drawTargetSpear(g: Graphics, tx: number, ty: number): void {
  const { x: fx, y: fy } = unit(tx, ty);
  const px = -fy;
  const py = fx;
  const rootX = fx * 0.48 * SKIN;
  const rootY = fy * 0.48 * SKIN;
  const guardX = fx * 0.78 * SKIN;
  const guardY = fy * 0.78 * SKIN;
  const tipX = fx * SPEAR_TIP_DIST;
  const tipY = fy * SPEAR_TIP_DIST;

  g.moveTo(rootX, rootY);
  g.lineTo(guardX, guardY);
  g.stroke({ color: SPEAR_GOLD, width: 0.055 * SKIN, cap: 'round' });

  g.moveTo(guardX + px * 0.09 * SKIN, guardY + py * 0.09 * SKIN);
  g.lineTo(guardX - px * 0.09 * SKIN, guardY - py * 0.09 * SKIN);
  g.stroke({ color: SPEAR_GOLD, width: 0.04 * SKIN, cap: 'round' });

  g.moveTo(tipX, tipY);
  g.lineTo(tipX - fx * 0.16 * SKIN + px * 0.07 * SKIN, tipY - fy * 0.16 * SKIN + py * 0.07 * SKIN);
  g.lineTo(tipX - fx * 0.16 * SKIN - px * 0.07 * SKIN, tipY - fy * 0.16 * SKIN - py * 0.07 * SKIN);
  g.closePath();
  g.fill({ color: SPEAR_GOLD });
}

const SPEAR_CD_HEIGHT = 0.042 * SKIN;
const SPEAR_CD_GAP = 0.016 * SKIN;
const SPEAR_CD_TRACK = 0x24180f;
const SPEAR_CD_FILL_READY = 0xf0c94a;
const SPEAR_CD_FILL_WAIT = 0xd6bfa0;

/** 绘制左侧阵营微盾章 */
function drawTeamBadgeShield(g: Graphics, cx: number, cy: number, team: BallBody['team']): void {
  const hw = BADGE_HALF_W;
  const hh = BADGE_HALF_H;
  const pal = teamMetaOf(team);
  const fill = pal.main;
  const hi = pal.hi;

  const traceShield = (scale: number): void => {
    const w = hw * scale;
    const h = hh * scale;
    g.moveTo(cx - w, cy - h * 0.78);
    g.lineTo(cx + w, cy - h * 0.78);
    g.lineTo(cx + w * 0.92, cy + h * 0.16);
    g.quadraticCurveTo(cx + w * 0.45, cy + h * 0.78, cx, cy + h);
    g.quadraticCurveTo(cx - w * 0.45, cy + h * 0.78, cx - w * 0.92, cy + h * 0.16);
    g.closePath();
  };

  // 外圈羊皮金边 + 深木描边
  traceShield(1.16);
  g.fill({ color: 0xe8d5b0 });
  g.stroke({ color: 0x2b1b10, width: 0.028 * SKIN, join: 'round' });

  // 阵营内芯
  traceShield(0.92);
  g.fill({ color: fill });

  // 顶部受光带
  g.roundRect(cx - hw * 0.72, cy - hh * 0.62, hw * 1.44, hh * 0.34, 0.02 * SKIN);
  g.fill({ color: hi, alpha: 0.45 });
}

/** 八骑赏金头顶三档高对比鎏金币/魁首皇冠数字牌（替代难以辨认的微型黄星列） */
function drawOverheadBountyPlaque(g: Graphics, ball: BallBody): void {
  const gold = Math.round(ball.bountyGold);
  const leader = isBountyLeaderTier(ball);
  const high = !leader && gold >= 150;
  const cy = BOUNTY_PLAQUE_LAYOUT.cy;
  const w = BOUNTY_PLAQUE_LAYOUT.width * (leader ? 1.1 : high ? 1.04 : 1);
  const h = BOUNTY_PLAQUE_LAYOUT.height * (leader ? 1.08 : 1);
  const rx = h * 0.48;

  // 高赏金 / 魁首两侧鎏金飞翼角饰
  if (leader || high) {
    const wingOut = w * 0.5 + (leader ? 0.095 : 0.065) * SKIN;
    const wingMid = w * 0.5 - 0.01 * SKIN;
    for (const dir of [-1, 1] as const) {
      g.moveTo(dir * wingMid, cy - h * 0.28);
      g.lineTo(dir * wingOut, cy);
      g.lineTo(dir * wingMid, cy + h * 0.28);
      g.closePath();
      g.fill({ color: leader ? 0xffe26a : 0xf4c430, alpha: 0.96 });
      g.stroke({ color: 0x24150a, width: 0.02 * SKIN, join: 'round' });
    }
  }

  // 外层深橡木暗影衬底
  g.roundRect(-w * 0.5 - 0.016 * SKIN, cy - h * 0.5 - 0.016 * SKIN, w + 0.032 * SKIN, h + 0.032 * SKIN, rx * 1.12);
  g.fill({ color: 0x201208, alpha: 0.95 });

  // 主牌底色与金边（常规铜橡木 / 高赏金琥珀金 / 魁首红宝金匾）
  const bodyFill = leader ? 0x5c1714 : high ? 0x4b2a08 : 0x352010;
  const borderCol = leader ? 0xffe570 : high ? 0xffdf5e : 0xd4a23a;
  const borderW = (leader ? 0.034 : high ? 0.028 : 0.024) * SKIN;
  g.roundRect(-w * 0.5, cy - h * 0.5, w, h, rx);
  g.fill({ color: bodyFill, alpha: 0.96 });
  g.stroke({ color: borderCol, width: borderW, join: 'round' });

  // 顶部受光细线
  g.roundRect(-w * 0.5 + 0.03 * SKIN, cy - h * 0.5 + 0.018 * SKIN, w - 0.06 * SKIN, h * 0.24, rx * 0.5);
  g.fill({ color: 0xfff8dc, alpha: leader ? 0.22 : 0.14 });

  // 左侧纹章：魁首戴三尖红宝皇冠，其余绘立体浮雕金币
  const iconX = -w * 0.5 + 0.135 * SKIN;
  if (leader) {
    drawBountyCrown(g, iconX, cy - 0.006 * SKIN, 5, 0.76);
  } else {
    const cr = (high ? 0.072 : 0.066) * SKIN;
    g.circle(iconX, cy, cr);
    g.fill({ color: high ? 0xffe57f : 0xffcf48 });
    g.stroke({ color: 0x24150a, width: 0.022 * SKIN });
    g.circle(iconX, cy, cr * 0.68);
    g.stroke({ color: 0xb8760e, width: 0.015 * SKIN, alpha: 0.9 });
    // 金币中央竖铸纹与左上高光点
    g.roundRect(iconX - 0.011 * SKIN, cy - cr * 0.42, 0.022 * SKIN, cr * 0.84, 0.008 * SKIN);
    g.fill({ color: 0xfff9db, alpha: 0.92 });
    g.circle(iconX - cr * 0.3, cy - cr * 0.3, cr * 0.18);
    g.fill({ color: 0xffffff, alpha: 0.72 });
  }
}

function drawHpBar(g: Graphics, ball: BallBody): void {
  const x = -HP_BAR_WIDTH / 2 + 0.04 * SKIN;
  const barW = HP_BAR_WIDTH - 0.04 * SKIN;
  const r = HP_BAR_HEIGHT * 0.36;

  // 木质深色底槽外框
  g.roundRect(x - 0.018 * SKIN, HP_BAR_Y - 0.018 * SKIN, barW + 0.036 * SKIN, HP_BAR_HEIGHT + 0.036 * SKIN, r * 1.2);
  g.fill({ color: 0x2b1c11, alpha: 0.92 });

  g.roundRect(x, HP_BAR_Y, barW, HP_BAR_HEIGHT, r);
  g.fill({ color: 0x18120d, alpha: 0.9 });

  const ratio = ball.maxHp > 0 ? Math.max(0, Math.min(1, ball.hp / ball.maxHp)) : 0;
  if (ratio > 0) {
    const color = ratio > 0.5 ? 0x48c964 : ratio > 0.25 ? 0xe3b33b : 0xde4747;
    const fillW = Math.max(HP_BAR_HEIGHT * 0.5, barW * ratio);
    g.roundRect(x, HP_BAR_Y, fillW, HP_BAR_HEIGHT, r);
    g.fill({ color });
    // 顶部玻璃感高光细条
    g.roundRect(x + 0.015 * SKIN, HP_BAR_Y + 0.012 * SKIN, Math.max(0.02, fillW - 0.03 * SKIN), HP_BAR_HEIGHT * 0.32, r * 0.5);
    g.fill({ color: 0xffffff, alpha: 0.26 });
  }

  // 护盾可视化叠层（药水护盾 + 钩刺盾冲科技护盾）
  const shieldHp =
    (ball.potionShieldRemain > 0 ? ball.potionShieldHp : 0) +
    (ball.hookShoveShieldRemain > 0 ? ball.hookShoveShieldHp : 0);
  if (shieldHp > 0 && ball.maxHp > 0) {
    const sRatio = Math.min(1, shieldHp / ball.maxHp);
    const sw = Math.max(0.05 * SKIN, barW * sRatio);
    const sx = Math.min(x + barW - sw, x + barW * ratio);
    g.roundRect(Math.max(x, sx), HP_BAR_Y, sw, HP_BAR_HEIGHT, r);
    g.fill({ color: 0x5eead4, alpha: 0.88 });
  }

  // 下方普攻枪尖 CD 细槽
  const cdY = HP_BAR_Y + HP_BAR_HEIGHT + SPEAR_CD_GAP;
  const fill = spearCdFill(ball.spearCdRemain);
  g.roundRect(x, cdY, barW, SPEAR_CD_HEIGHT, SPEAR_CD_HEIGHT * 0.45);
  g.fill({ color: SPEAR_CD_TRACK, alpha: 0.88 });
  if (fill > 0) {
    const cdReady = ball.spearCdRemain <= 1e-4;
    g.roundRect(x, cdY, barW * fill, SPEAR_CD_HEIGHT, SPEAR_CD_HEIGHT * 0.45);
    g.fill({ color: cdReady ? SPEAR_CD_FILL_READY : SPEAR_CD_FILL_WAIT, alpha: 0.95 });
  }

  // 左侧阵营编号微盾章（盖在血条左端）
  drawTeamBadgeShield(g, BADGE_CX, BADGE_CY, ball.team);

  // 八骑赏金实时头顶鎏金币/皇冠赏金数字铭牌
  if (ball.bountyGold > 0) {
    drawOverheadBountyPlaque(g, ball);
  } else if (ball.killStreak >= BOUNTY_STREAK_MIN) {
    // 非赏金模式右侧连杀金冠悬赏徽标（连续击破 ≥2 时点亮）
    drawBountyCrown(
      g,
      HP_BAR_WIDTH / 2 + 0.12 * SKIN,
      BADGE_CY - 0.01 * SKIN,
      ball.killStreak,
    );
  }
}

function drawBountyCrown(g: Graphics, cx: number, cy: number, streak: number, scale = 1): void {
  const hw = 0.125 * SKIN * scale;
  const hh = 0.105 * SKIN * scale;
  const gem = streak >= 4 ? 0xff3b5c : 0xe85a2a;

  // 三尖皇家金冠主体 + 深墨木描边
  g.moveTo(cx - hw * 0.86, cy + hh * 0.78);
  g.lineTo(cx - hw, cy - hh * 0.48);
  g.lineTo(cx - hw * 0.42, cy + hh * 0.08);
  g.lineTo(cx, cy - hh * 0.92);
  g.lineTo(cx + hw * 0.42, cy + hh * 0.08);
  g.lineTo(cx + hw, cy - hh * 0.48);
  g.lineTo(cx + hw * 0.86, cy + hh * 0.78);
  g.closePath();
  g.fill({ color: 0xffd24a });
  g.stroke({ color: 0x2b1b10, width: 0.03 * SKIN * scale, join: 'round' });

  // 冠底镶带与中央红宝晶石
  g.roundRect(cx - hw * 0.78, cy + hh * 0.34, hw * 1.56, hh * 0.32, 0.018 * SKIN * scale);
  g.fill({ color: 0xd49617 });
  g.circle(cx, cy + hh * 0.24, 0.032 * SKIN * scale);
  g.fill({ color: gem });

  // 三枚冠尖明珠
  for (const [px, py] of [
    [cx - hw, cy - hh * 0.54],
    [cx, cy - hh * 0.98],
    [cx + hw, cy - hh * 0.54],
  ] as const) {
    g.circle(px, py, 0.024 * SKIN * scale);
    g.fill({ color: 0xfff8e7 });
    g.stroke({ color: 0x2b1b10, width: 0.016 * SKIN * scale });
  }
}

function drawSelfMarkTriangle(g: Graphics, tipX: number, tipY: number): void {
  const baseY = tipY - SELF_MARK.height;
  g.moveTo(tipX, tipY);
  g.lineTo(tipX - SELF_MARK.halfWidth, baseY);
  g.lineTo(tipX + SELF_MARK.halfWidth, baseY);
  g.closePath();
  g.fill({ color: SELF_MARK.gold, alpha: 1 });
  g.moveTo(tipX, tipY);
  g.lineTo(tipX - SELF_MARK.halfWidth, baseY);
  g.lineTo(tipX + SELF_MARK.halfWidth, baseY);
  g.closePath();
  g.stroke({
    color: SELF_MARK.brown,
    width: SELF_MARK.outline,
    join: 'round',
    cap: 'round',
    alpha: 1,
  });
}

/** 本人血条上方金色倒三角。画在独立层，不进冲锋残影、不随朝向旋转。 */
export function drawSelfMark(g: Graphics, bob = 0): void {
  drawSelfMarkTriangle(g, 0, selfMarkTipY(bob));
}

function resolveRiderPack(hero: BallBody['hero']): ReturnType<typeof getHeroRiderPack> {
  return getHeroRiderPack(hero) ?? (!getHookRiderArt() ? getFallbackHeroRiderPack() : null);
}

function makeHookRiderSprites(
  hero: BallBody['hero'],
  team?: BallBody['team'],
): { horse: Sprite; spear: Sprite } | null {
  const pack = resolveRiderPack(hero);
  const art = getHookRiderArt();
  if (!pack && !art) {
    return null;
  }
  const spec = pack ? pack.spec : LEGACY_HOOK_SPEC;
  const horseTex = pack
    ? team === 'red'
      ? pack.staticBodyRed
      : pack.staticBody
    : (hookRiderBodyTexture(team) ?? art!.body);
  const spearTex = pack ? pack.spear : art!.spear;

  const horse = new Sprite(horseTex);
  horse.anchor.set(spec.bodyAnchorX, spec.bodyAnchorY);
  horse.width = spec.bodyWorldW;
  horse.height = spec.bodyWorldH;
  horse.eventMode = 'none';
  horse.visible = false;
  const spearSpr = new Sprite(spearTex);
  spearSpr.anchor.set(HOOK_RIDER.spearAnchorX, HOOK_RIDER.spearAnchorY);
  spearSpr.width = HOOK_RIDER.spearWorldW;
  spearSpr.height = HOOK_RIDER.spearWorldH;
  spearSpr.eventMode = 'none';
  spearSpr.visible = false;
  return { horse, spear: spearSpr };
}

type RunLayer = {
  sprite: Sprite;
  baseX: number;
  baseY: number;
};

type RunRig = {
  root: Container;
  mountSpec: HeroRiderSpec;
  mountScale: number;
  riderSpec: HeroRiderSpec;
  body: Sprite;
  rider: Sprite;
  tail: RunLayer;
  fl: RunLayer;
  fr: RunLayer;
  hl: RunLayer;
  hr: RunLayer;
};

function bindRunLayerGeometry(
  layer: RunLayer,
  spec: HeroRiderSpec,
  joint: { x: number; y: number },
  scale = 1,
): void {
  layer.sprite.width = spec.bodyWorldW * scale;
  layer.sprite.height = spec.bodyWorldH * scale;
  layer.sprite.anchor.set(joint.x / spec.bodyTexW, joint.y / spec.bodyTexH);
  const pos = heroRiderSpecJointLocal(spec, joint.x, joint.y);
  layer.baseX = pos.x * scale;
  layer.baseY = pos.y * scale;
  layer.sprite.position.set(layer.baseX, layer.baseY);
}

function makeRunLayer(texture: Texture, spec: HeroRiderSpec, joint: { x: number; y: number }): RunLayer {
  const sprite = new Sprite(texture);
  sprite.eventMode = 'none';
  const layer: RunLayer = { sprite, baseX: 0, baseY: 0 };
  bindRunLayerGeometry(layer, spec, joint, 1);
  return layer;
}

function bindRunBodyGeometry(sprite: Sprite, spec: HeroRiderSpec, scale = 1): void {
  sprite.anchor.set(spec.bodyAnchorX, spec.bodyAnchorY);
  sprite.width = spec.bodyWorldW * scale;
  sprite.height = spec.bodyWorldH * scale;
}

function makeRunBodySprite(texture: Texture, spec: HeroRiderSpec): Sprite {
  const sprite = new Sprite(texture);
  bindRunBodyGeometry(sprite, spec, 1);
  sprite.eventMode = 'none';
  return sprite;
}

function rebindMountGeometry(rig: RunRig, spec: HeroRiderSpec, scale: number): void {
  if (rig.mountSpec === spec && Math.abs(rig.mountScale - scale) < 1e-4) {
    return;
  }
  rig.mountSpec = spec;
  rig.mountScale = scale;
  bindRunBodyGeometry(rig.body, spec, scale);
  bindRunLayerGeometry(rig.tail, spec, spec.joints.tail, scale);
  bindRunLayerGeometry(rig.fl, spec, spec.joints.fl, scale);
  bindRunLayerGeometry(rig.fr, spec, spec.joints.fr, scale);
  bindRunLayerGeometry(rig.hl, spec, spec.joints.hl, scale);
  bindRunLayerGeometry(rig.hr, spec, spec.joints.hr, scale);
}

function rebindRiderGeometry(rig: RunRig, spec: HeroRiderSpec): void {
  if (rig.riderSpec === spec) {
    return;
  }
  rig.riderSpec = spec;
  bindRunBodyGeometry(rig.rider, spec, 1);
}

function makeRunRig(art: HookRiderRunArt, spec: HeroRiderSpec, team?: BallBody['team']): RunRig {
  const red = team === 'red';
  const root = new Container();
  const hl = makeRunLayer(art.hl, spec, spec.joints.hl);
  const hr = makeRunLayer(art.hr, spec, spec.joints.hr);
  const fl = makeRunLayer(art.fl, spec, spec.joints.fl);
  const fr = makeRunLayer(art.fr, spec, spec.joints.fr);
  const body = makeRunBodySprite(red ? art.bodyRed : art.body, spec);
  const tail = makeRunLayer(art.tail, spec, spec.joints.tail);
  const rider = makeRunBodySprite(red ? art.riderRed : art.rider, spec);
  root.addChild(hl.sprite, hr.sprite, fl.sprite, fr.sprite, body, tail.sprite, rider);
  root.eventMode = 'none';
  root.visible = false;
  return { root, mountSpec: spec, mountScale: 1, riderSpec: spec, body, rider, tail, fl, fr, hl, hr };
}

/**
 * 绘制 T6/跨系异变神驹的双肩能量光翼（直接画在底层 fx 上，位于坐骑精灵之下、展开自然不遮披风）与
 * T3~T5 额甲、颈脊鬃辉、皇家金冠（画在坐骑额头/鞍边独立 mountDecor 层）。
 */
function drawMountEvolutionDecor(
  wingsGfx: Graphics,
  decorGfx: Graphics,
  ball: BallBody,
  bodyY: number,
  rot: number,
  alpha: number,
  phase: number,
): void {
  decorGfx.clear();
  const mods = ball.mountMods;
  if (!mods) {
    return;
  }
  const tier = mods.tier;
  const sc = mods.visualScale;
  const primary = mods.primaryColor;
  const secondary = mods.secondaryColor;
  const outline = 0x26160b;
  const pulse = 0.72 + 0.28 * Math.sin(phase * 1.9);
  const gallop = ball.gallopCharge ?? 0;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const rx = (lx: number, ly: number): number => lx * cos - ly * sin;
  const ry = (lx: number, ly: number): number => lx * sin + ly * cos;

  // T6 或跨系隐藏异变神驹：双肩展开动态呼吸双色能量光翼（底层不挡骑士，坐标对齐 HeroRiderSpec 世界尺寸）
  if (mods.isHybrid || tier >= 6) {
    const spread = (1.16 + 0.18 * gallop + 0.09 * Math.sin(phase * 2.4)) * sc;
    const flapY = Math.sin(phase * 2.4) * 0.09;
    for (const side of [-1, 1] as const) {
      const sx = side * 0.34 * sc;
      const sy = bodyY - 0.24 * sc;
      const tipX = side * (1.18 * spread);
      const tipY = bodyY + 0.42 * sc + flapY;
      const midX = side * (0.86 * spread);
      const midY = bodyY - 0.1 * sc - flapY * 0.4;
      const c2x = side * 0.64 * spread;
      const c2y = bodyY + 0.56 * sc;
      const e2x = side * 0.28 * sc;
      const e2y = bodyY + 0.24 * sc;
      wingsGfx.moveTo(rx(sx, sy), ry(sx, sy));
      wingsGfx.quadraticCurveTo(rx(midX, midY), ry(midX, midY), rx(tipX, tipY), ry(tipX, tipY));
      wingsGfx.quadraticCurveTo(rx(c2x, c2y), ry(c2x, c2y), rx(e2x, e2y), ry(e2x, e2y));
      wingsGfx.closePath();
      wingsGfx.fill({ color: primary, alpha: (0.56 + 0.22 * pulse) * alpha });
      wingsGfx.stroke({ color: outline, width: 0.044, join: 'round', alpha: 0.8 * alpha });

      const isy = sy + 0.07 * sc;
      const imx = side * 0.68 * spread;
      const imy = bodyY + 0.04 * sc;
      const itx = side * 0.9 * spread;
      const ity = bodyY + 0.34 * sc + flapY * 0.7;
      const ic2x = side * 0.5 * spread;
      const ic2y = bodyY + 0.36 * sc;
      const ie2x = side * 0.26 * sc;
      const ie2y = bodyY + 0.18 * sc;
      wingsGfx.moveTo(rx(sx, isy), ry(sx, isy));
      wingsGfx.quadraticCurveTo(rx(imx, imy), ry(imx, imy), rx(itx, ity), ry(itx, ity));
      wingsGfx.quadraticCurveTo(rx(ic2x, ic2y), ry(ic2x, ic2y), rx(ie2x, ie2y), ry(ie2x, ie2y));
      wingsGfx.closePath();
      wingsGfx.fill({ color: secondary, alpha: (0.64 + 0.22 * pulse) * alpha });
    }
  }

  // T3+：马额银铁/鎏金额甲护面 + 血脉晶石（精准贴合坐骑前额 y ≈ -0.94）
  if (tier >= 3) {
    const armorColor = tier >= 4 ? 0xf3c24d : 0xd0d8e2;
    const fy = bodyY - 0.94 * sc;
    decorGfx.moveTo(0, fy - 0.19 * sc);
    decorGfx.lineTo(0.16 * sc, fy + 0.04 * sc);
    decorGfx.lineTo(0, fy + 0.17 * sc);
    decorGfx.lineTo(-0.16 * sc, fy + 0.04 * sc);
    decorGfx.closePath();
    decorGfx.fill({ color: armorColor, alpha: 0.94 });
    decorGfx.stroke({ color: outline, width: 0.036, join: 'round' });

    decorGfx.circle(0, fy + 0.02 * sc, 0.058 * sc);
    decorGfx.fill({ color: primary, alpha: 0.98 });
    decorGfx.stroke({ color: 0xfff8e7, width: 0.02, alpha: 0.88 });
  }

  // T4+：颈脊血脉流光鬃纹（位于双耳后至鞍前 y = -0.68 ~ -0.30）
  if (tier >= 4) {
    decorGfx.moveTo(0, bodyY - 0.68 * sc);
    decorGfx.lineTo(0, bodyY - 0.3 * sc);
    decorGfx.stroke({ color: primary, width: 0.095, cap: 'round', alpha: 0.5 + 0.22 * pulse });
    decorGfx.moveTo(0, bodyY - 0.64 * sc);
    decorGfx.lineTo(0, bodyY - 0.34 * sc);
    decorGfx.stroke({ color: secondary, width: 0.045, cap: 'round', alpha: 0.84 });
  }

  // T5+：皇家三尖金冠额饰（稳稳戴在坐骑两耳正中 y ≈ -0.76）+ 尾根光晕
  if (tier >= 5) {
    const cy = bodyY - 0.76 * sc;
    decorGfx.moveTo(-0.18 * sc, cy + 0.09 * sc);
    decorGfx.lineTo(-0.22 * sc, cy - 0.08 * sc);
    decorGfx.lineTo(-0.08 * sc, cy + 0.01 * sc);
    decorGfx.lineTo(0, cy - 0.16 * sc);
    decorGfx.lineTo(0.08 * sc, cy + 0.01 * sc);
    decorGfx.lineTo(0.22 * sc, cy - 0.08 * sc);
    decorGfx.lineTo(0.18 * sc, cy + 0.09 * sc);
    decorGfx.closePath();
    decorGfx.fill({ color: 0xffd24a, alpha: 0.98 });
    decorGfx.stroke({ color: outline, width: 0.032, join: 'round' });

    const ty = bodyY + 0.96 * sc;
    wingsGfx.circle(rx(0, ty), ry(0, ty), (0.18 + 0.05 * pulse) * sc);
    wingsGfx.fill({ color: secondary, alpha: 0.4 * pulse * alpha });
  }

  // 血脉特技触发瞬间：周身绽放血脉脉冲环
  const flash = Math.max(0, Math.min(1, (ball.mountTraitFlashRemain ?? 0) / 0.65));
  if (flash > 0.02) {
    const ringR = BALL_RADIUS * (0.95 + 0.55 * (1 - flash));
    const cx = rx(0, bodyY);
    const cy = ry(0, bodyY);
    wingsGfx.circle(cx, cy, ringR);
    wingsGfx.stroke({ color: primary, width: 0.08 * flash + 0.02, alpha: 0.88 * flash * alpha });
    wingsGfx.circle(cx, cy, ringR * 0.78);
    wingsGfx.stroke({ color: secondary, width: 0.045 * flash + 0.015, alpha: 0.72 * flash * alpha });
  }
}

type RunLift25D = {
  rot: number;
  leg: number;
  body: number;
  rider: number;
};

function applyRunPose(rig: RunRig, pose: HookRiderGaitPose, lift?: RunLift25D): void {
  const sinR = lift ? Math.sin(lift.rot) : 0;
  const cosR = lift ? Math.cos(lift.rot) : 1;
  const upX = (l: number): number => (lift ? -sinR * l : 0);
  const upY = (l: number): number => (lift ? -cosR * l : 0);

  const bLift = lift?.body ?? 0;
  const rLift = lift?.rider ?? 0;
  const lLift = lift?.leg ?? 0;

  rig.body.position.set(upX(bLift), pose.bodyY + upY(bLift));
  rig.body.rotation = 0;
  rig.rider.position.set(upX(rLift), pose.riderY + upY(rLift));
  rig.rider.rotation = pose.riderRot;
  rig.tail.sprite.position.set(rig.tail.baseX + upX(bLift), rig.tail.baseY + upY(bLift));
  rig.tail.sprite.rotation = pose.tailRot;
  const legs = [
    [rig.fl, pose.fl],
    [rig.fr, pose.fr],
    [rig.hl, pose.hl],
    [rig.hr, pose.hr],
  ] as const;
  for (const [layer, p] of legs) {
    layer.sprite.position.set(layer.baseX + p.dx + upX(lLift), layer.baseY + p.dy + upY(lLift));
    layer.sprite.rotation = p.rot;
  }
}

/** 2.5D 脚底接触影、日光斜影与轻透阵营碰撞基环（锚定在真实地面 z=0，腾空时自然缩小淡化） */
function draw25DGroundShadow(
  g: Graphics,
  ball: BallBody,
  tilt: number,
  ySquash: number,
  airLift: number,
): void {
  const airRatio = Math.max(0, Math.min(1, airLift / 1.45));
  const shScale = 1 - airRatio * 0.42;
  const fade = ball.invincibleRemain > 0 || ball.phaseRemain > 0 ? 0.6 : 1;
  const alphaMul = tilt * (1 - airRatio * 0.46) * fade;
  const rx = BALL_RADIUS * 1.06 * shScale;
  const ry = BALL_RADIUS * 0.84 * ySquash * shScale;

  // 日光右下偏斜投影
  g.ellipse(0.16 * tilt, 0.14 * tilt * ySquash, rx * 1.08, ry * 1.04);
  g.fill({ color: 0x120d08, alpha: 0.24 * alphaMul });

  // 蹄下紧实接触影
  g.ellipse(0, 0.05 * tilt * ySquash, rx * 0.84, ry * 0.78);
  g.fill({ color: 0x0b0805, alpha: 0.34 * alphaMul });

  // 地面阵营碰撞圆基环（类似 pinball_godot 的 team_ring，确保 2.5D 立体抬升后碰撞中心 100% 清晰可读）
  const ringRx = BALL_RADIUS * 0.96;
  const ringRy = BALL_RADIUS * 0.96 * ySquash;
  g.ellipse(0, 0, ringRx, ringRy);
  g.stroke({ color: ball.color, width: 0.068 * SKIN, alpha: 0.5 * tilt * fade });
  g.ellipse(0, 0, ringRx * 0.9, ringRy * 0.9);
  g.stroke({ color: 0xfff8e7, width: 0.022 * SKIN, alpha: 0.24 * tilt * fade });
}

export function createBallView(ball: BallBody, init: BallViewSyncOpts = {}): BallView {
  const root = new Container();
  const mark = new Graphics();
  mark.eventMode = 'none';
  const fx = new Graphics();
  const mountDecorLayer = new Container();
  mountDecorLayer.eventMode = 'none';
  const mountDecor = new Graphics();
  mountDecor.eventMode = 'none';
  mountDecor.visible = false;
  mountDecorLayer.addChild(mountDecor);
  const body = new Graphics();
  const riderGear = new Graphics();
  riderGear.eventMode = 'none';
  const lanceShaft = new Graphics();
  lanceShaft.eventMode = 'none';
  const weaponHead = new Graphics();
  weaponHead.eventMode = 'none';
  const slotLabel = makeSlotLabel(ball.teamSlot);
  const bountyLabel = makeBountyLabel();
  const hpBar = new Graphics();
  const spear = new Graphics();
  const initPack = resolveRiderPack(ball.hero);
  const initSpec = initPack ? initPack.spec : LEGACY_HOOK_SPEC;
  const rider = makeHookRiderSprites(ball.hero, ball.team);
  const initRunArt = initPack ? initPack.run : getHookRiderRunArt();
  const runRig = initRunArt ? makeRunRig(initRunArt, initSpec, ball.team) : null;
  const runState = createHookRiderRunState();
  root.addChild(mark, fx);
  if (rider) {
    root.addChild(rider.horse);
  }
  if (runRig) {
    root.addChild(runRig.root);
  }
  root.addChild(mountDecorLayer, body, riderGear, lanceShaft);
  if (rider) {
    root.addChild(rider.spear);
  }
  root.addChild(weaponHead, hpBar, slotLabel, bountyLabel, spear);
  const speedState = createSpeedFxState();
  let marked = !!init.selfMark;
  let showRun = init.showRun !== false && !!runRig;
  let hideChrome = init.hideChrome === true;
  let bobPhase = 0;
  let airPeakRemain = 0;

  const sync = (next: BallBody, opts: BallViewSyncOpts = {}): void => {
    if (typeof opts.selfMark === 'boolean') {
      marked = opts.selfMark;
    }
    if (typeof opts.showRun === 'boolean') {
      showRun = opts.showRun === true && !!runRig;
    }
    if (typeof opts.hideChrome === 'boolean') {
      hideChrome = opts.hideChrome;
    }
    const v25 = opts.view25d && opts.view25d.tilt > 1e-4 ? opts.view25d : null;
    const tilt = v25 ? Math.max(0, Math.min(1, v25.tilt)) : 0;

    root.visible = next.inPlay;
    const z = Math.max(0, opts.visualZ ?? 0);
    const zLift = z > 0.004 ? z * LIGHT_25D.liftY : 0;
    const zScale = z > 0.004 ? 1 + z * LIGHT_25D.scalePerZ : 1;
    if (v25) {
      root.position.set(v25.screenX, v25.screenY);
      root.scale.set(v25.worldPxScale * (z > 0.004 ? 1 + z * LIGHT_25D.scalePerZ * 0.45 : 1));
    } else {
      root.position.set(next.x, next.y - zLift);
      root.scale.set(zScale);
    }
    if (!next.inPlay) {
      airPeakRemain = 0;
      resetSpeedFxState(speedState);
      fx.clear();
      mountDecor.clear();
      mountDecor.visible = false;
      riderGear.clear();
      riderGear.visible = false;
      lanceShaft.clear();
      lanceShaft.visible = false;
      weaponHead.clear();
      weaponHead.visible = false;
      mark.clear();
      mark.visible = false;
      slotLabel.visible = false;
      bountyLabel.visible = false;
      runState.phase = 0;
      runState.amp = 0;
      if (runRig) {
        applyRunPose(runRig, hookRiderRunIdentity());
        runRig.root.visible = false;
      }
      if (rider) {
        rider.horse.visible = false;
        rider.spear.visible = false;
      }
      return;
    }

    // 计算腾空抛物线高度（融合 airborneRemain 与轻 2.5D visualZ 步态/跃空高度）
    let airLift = 0;
    if (next.airborneRemain > 0.01) {
      if (next.airborneRemain > airPeakRemain) {
        airPeakRemain = next.airborneRemain;
      }
      const denom = Math.max(0.22, airPeakRemain);
      const u = Math.max(0, Math.min(1, 1 - next.airborneRemain / denom));
      const arch = Math.max(0.45, 4 * u * (1 - u));
      airLift = arch * 1.45 * tilt;
    } else {
      airPeakRemain = 0;
    }
    if (tilt > 0 && zLift > 0) {
      airLift = Math.max(airLift, zLift * 0.92 * tilt);
    }

    // 7 层 Z 轴立体抬升量（2D 经典模式下全为 0，100% 保持原样）
    const liftLeg = tilt > 0 ? 0.05 * tilt + airLift : 0;
    const liftBody = tilt > 0 ? 0.28 * tilt + airLift : 0;
    const liftDecor = tilt > 0 ? 0.4 * tilt + airLift : 0;
    const liftWeapon = tilt > 0 ? 0.44 * tilt + airLift : 0;
    const liftRider = tilt > 0 ? 0.58 * tilt + airLift : 0;
    const liftHud = tilt > 0 ? 0.72 * tilt + airLift : 0;

    syncBallSpeedFx(fx, speedState, next, {
      charging: opts.charging,
      dt: opts.runDt,
    });
    if (v25) {
      draw25DGroundShadow(fx, next, tilt, v25.ySquash, airLift);
    }
    if (next.bountyGold > 0 && isBountyLeaderTier(next)) {
      const pulse = 0.65 + 0.35 * Math.sin(bobPhase * 1.4);
      const haloR = BALL_RADIUS * 1.18;
      if (v25) {
        fx.ellipse(0, 0, haloR, haloR * v25.ySquash);
        fx.stroke({ color: 0x3b2208, width: 0.08 * SKIN, alpha: 0.38 * pulse });
        fx.ellipse(0, 0, haloR, haloR * v25.ySquash);
        fx.stroke({ color: 0xffe066, width: 0.044 * SKIN, alpha: 0.72 * pulse });
      } else {
        fx.circle(0, 0, haloR);
        fx.stroke({ color: 0x3b2208, width: 0.08 * SKIN, alpha: 0.38 * pulse });
        fx.circle(0, 0, haloR);
        fx.stroke({ color: 0xffe066, width: 0.044 * SKIN, alpha: 0.72 * pulse });
      }
    }

    mark.clear();
    mark.rotation = 0;
    mark.position.set(0, -liftHud);
    const showMark = selfMarkActive(marked, true) && !hideChrome;
    mark.visible = showMark;
    if ((opts.runDt ?? 0) > 0) {
      bobPhase += ((opts.runDt ?? 0) * Math.PI * 2) / SELF_MARK.period;
    }
    if (showMark) {
      const lift = next.bountyGold > 0 ? BOUNTY_PLAQUE_LAYOUT.selfMarkLift : 0;
      drawSelfMark(mark, selfMarkBob(bobPhase) - lift);
    }

    const dir = next.hasAim ? unit(next.aimX, next.aimY) : unit(next.facingX, next.facingY);
    body.clear();
    body.position.set(0, -liftBody);
    riderGear.clear();
    lanceShaft.clear();
    lanceShaft.position.set(0, -liftWeapon);
    weaponHead.clear();
    weaponHead.position.set(0, -liftWeapon);
    mountDecor.clear();
    mountDecor.visible = false;
    mountDecorLayer.position.set(0, -liftDecor);
    if (hideChrome) {
      slotLabel.visible = false;
      bountyLabel.visible = false;
    } else {
      syncSlotLabel(slotLabel, next);
      syncBountyLabel(bountyLabel, next);
      if (liftHud > 0) {
        slotLabel.position.y -= liftHud;
        bountyLabel.position.y -= liftHud;
      }
    }
    if (rider) {
      const activePack = resolveRiderPack(next.hero);
      const activeSpec = activePack ? activePack.spec : LEGACY_HOOK_SPEC;
      const activeRunArt = activePack ? activePack.run : getHookRiderRunArt();
      // 真·实体换乘：装备伴骑时坐骑六层独立切换到伴骑物种精灵包，骑士上身与武器严格归属本英雄
      const mountHeroId = next.mountMods?.spriteHeroId ?? next.hero;
      const mountPack = mountHeroId !== next.hero ? (resolveRiderPack(mountHeroId) ?? activePack) : activePack;
      const mountSpec = mountPack ? mountPack.spec : activeSpec;
      const mountRunArt = mountPack?.run ?? activeRunArt;

      const fade = next.invincibleRemain > 0 || next.phaseRemain > 0 ? 0.72 : 1;
      const rot = hookRiderRotation(dir.x, dir.y);
      const bodyTex = mountPack
        ? next.team === 'red'
          ? mountPack.staticBodyRed
          : mountPack.staticBody
        : hookRiderBodyTexture(next.team);
      if (bodyTex && rider.horse.texture !== bodyTex) {
        rider.horse.texture = bodyTex;
      }
      rider.horse.anchor.set(mountSpec.bodyAnchorX, mountSpec.bodyAnchorY);
      rider.horse.width = mountSpec.bodyWorldW;
      rider.horse.height = mountSpec.bodyWorldH;
      rider.horse.position.set(0, -liftBody);

      const spearTex = activePack ? activePack.spear : getHookRiderArt()?.spear;
      if (spearTex && rider.spear.texture !== spearTex) {
        rider.spear.texture = spearTex;
      }

      const teamTint = teamMetaOf(next.team).spriteTint;
      const mountTint =
        next.mountMods && teamTint === 0xffffff ? next.mountMods.coatTint : teamTint;
      const mountVisualScale = next.mountMods?.visualScale ?? 1;
      const useRun = showRun && !!runRig && !!activeRunArt && !!mountRunArt;
      rider.horse.visible = !useRun;
      rider.spear.visible = true;
      rider.horse.tint = mountTint;
      rider.horse.alpha = fade;
      rider.spear.alpha = fade;
      rider.horse.rotation = rot;
      rider.spear.rotation = rot;
      rider.spear.position.set(dir.x * SPEAR_TIP_DIST, dir.y * SPEAR_TIP_DIST - liftWeapon);

      let pose = hookRiderRunIdentity();
      if (runRig && activeRunArt && mountRunArt) {
        rebindMountGeometry(runRig, mountSpec, mountVisualScale);
        rebindRiderGeometry(runRig, activeSpec);
        const red = next.team === 'red';
        const runBody = red ? mountRunArt.bodyRed : mountRunArt.body;
        const runRider = red ? activeRunArt.riderRed : activeRunArt.rider;
        if (runRig.body.texture !== runBody) {
          runRig.body.texture = runBody;
        }
        if (runRig.rider.texture !== runRider) {
          runRig.rider.texture = runRider;
        }
        runRig.body.tint = mountTint;
        runRig.tail.sprite.tint = mountTint;
        runRig.fl.sprite.tint = mountTint;
        runRig.fr.sprite.tint = mountTint;
        runRig.hl.sprite.tint = mountTint;
        runRig.hr.sprite.tint = mountTint;
        runRig.rider.tint = teamTint;
        if (runRig.tail.sprite.texture !== mountRunArt.tail) {
          runRig.tail.sprite.texture = mountRunArt.tail;
        }
        if (runRig.fl.sprite.texture !== mountRunArt.fl) {
          runRig.fl.sprite.texture = mountRunArt.fl;
        }
        if (runRig.fr.sprite.texture !== mountRunArt.fr) {
          runRig.fr.sprite.texture = mountRunArt.fr;
        }
        if (runRig.hl.sprite.texture !== mountRunArt.hl) {
          runRig.hl.sprite.texture = mountRunArt.hl;
        }
        if (runRig.hr.sprite.texture !== mountRunArt.hr) {
          runRig.hr.sprite.texture = mountRunArt.hr;
        }
        runRig.root.visible = useRun;
        runRig.root.rotation = rot;
        runRig.root.alpha = fade;
        pose =
          useRun && (opts.runDt ?? 0) >= 0
            ? stepHookRiderGait(runState, {
                vx: next.vx,
                vy: next.vy,
                facingX: dir.x,
                facingY: dir.y,
                dt: opts.runDt ?? 0,
                tuning: mountSpec.gait,
                gallopCharge: next.gallopCharge,
                turnLean: next.turnLean,
                reining: next.reiningIntensity,
              })
            : hookRiderRunIdentity();
        const runLift =
          tilt > 0 ? { rot, leg: liftLeg, body: liftBody, rider: liftRider } : undefined;
        if (useRun) {
          applyRunPose(runRig, pose, runLift);
          if (next.mountMods) {
            mountDecor.visible = true;
            mountDecor.rotation = rot;
            mountDecor.alpha = fade;
            drawMountEvolutionDecor(fx, mountDecor, next, pose.bodyY, rot, fade, bobPhase);
          }
        } else {
          applyRunPose(runRig, hookRiderRunIdentity(), runLift);
        }
      }

      riderGear.visible = true;
      riderGear.rotation = rot + (useRun ? pose.riderRot : 0);
      riderGear.position.set(
        useRun ? -Math.sin(rot) * pose.riderY : 0,
        (useRun ? Math.cos(rot) * pose.riderY : 0) - liftRider,
      );
      drawHeroRiderGear(riderGear, next, fade);

      lanceShaft.visible = true;
      lanceShaft.rotation = rot;
      drawHeroLanceShaft(lanceShaft, next, fade, next.spearCdRemain <= 1e-4);

      weaponHead.visible = true;
      weaponHead.rotation = rot;
      drawHeroWeaponHead(weaponHead, next, fade);
    } else {
      riderGear.visible = false;
      lanceShaft.visible = false;
      weaponHead.visible = false;
      drawKnightShield(body, next);
      drawPlume(body, dir.x, dir.y, next.color);
    }
    drawUnitStatusFx(body, next);

    // 受击瞬间暖白闪光与轻抖（仅 hurtFlash > 0 时绘制，静置与单测零影响）
    const hurt = Math.max(0, Math.min(1, opts.hurtFlash ?? 0));
    if (hurt > 0.01) {
      const jitter = Math.sin(hurt * Math.PI * 5) * 0.09 * hurt;
      if (v25) {
        root.position.set(
          v25.screenX + jitter * v25.worldPxScale,
          v25.screenY - Math.abs(jitter) * 0.45 * v25.worldPxScale,
        );
      } else {
        root.position.set(next.x + jitter, next.y - zLift - Math.abs(jitter) * 0.45);
      }
      body.circle(0, 0, BALL_RADIUS * (0.95 + 0.16 * (1 - hurt)));
      body.fill({ color: 0xfff8e6, alpha: 0.42 * hurt });
      body.stroke({ color: 0xffd166, width: 0.09 * hurt + 0.02, alpha: 0.88 * hurt });
    }

    // 枪尖 1.5s CD 刚刚转好：矛尖闪烁金白寒光十字（Glint）
    const glint = Math.max(0, Math.min(1, opts.spearReady ?? 0));
    if (glint > 0.01) {
      const gx = dir.x * SPEAR_TIP_DIST;
      const gy = dir.y * SPEAR_TIP_DIST;
      const env = Math.sin(glint * Math.PI);
      const arm = (0.36 + 0.24 * env) * (0.55 + 0.45 * glint);
      for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
        const len = a === 0 || a === Math.PI / 2 ? arm : arm * 0.56;
        body.moveTo(gx - Math.cos(a) * len, gy - Math.sin(a) * len);
        body.lineTo(gx + Math.cos(a) * len, gy + Math.sin(a) * len);
      }
      body.stroke({ color: SPEAR_GOLD, width: 0.08 * env + 0.02, cap: 'round', alpha: 0.9 * env });
      body.circle(gx, gy, 0.16 * env + 0.04);
      body.fill({ color: 0xfffdf5, alpha: 0.95 * env });
    }

    hpBar.clear();
    hpBar.position.set(0, -liftHud);
    const showHpBar = !hideChrome && !next.nonCombatNoDamage;
    hpBar.visible = showHpBar;
    if (showHpBar) {
      drawHpBar(hpBar, next);
    }

    spear.clear();
    spear.position.set(0, -liftWeapon);
    if (rider) {
      spear.visible = false;
    } else {
      spear.visible = true;
      if (next.hasAim) {
        drawTargetSpear(spear, next.aimX, next.aimY);
      } else {
        drawTargetSpear(spear, next.facingX, next.facingY);
      }
    }
  };

  sync(ball, init);
  return { root, sync };
}
