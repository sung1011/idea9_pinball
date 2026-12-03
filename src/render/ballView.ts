import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import { spearCdFill } from '../core/collisionDamage';
import { BALL_RADIUS, SPEAR_TIP_DIST } from '../core/constants';
import { getHookRiderArt, HOOK_RIDER, hookRiderBodyTexture, hookRiderRotation } from './hookRiderArt';
import {
  createHookRiderRunState,
  hookRiderRunIdentity,
  stepHookRiderGait,
  type HookRiderGaitPose,
} from './hookRiderRun';
import {
  getHookRiderRunArt,
  hookRiderJointLocal,
  HOOK_RIDER_RUN_JOINTS,
  type HookRiderRunArt,
} from './hookRiderRunArt';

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
};

export type BallView = {
  root: Container;
  sync: (ball: BallBody, opts?: BallViewSyncOpts) => void;
};

const SPEAR_GOLD = 0xffe08a;
const LANCE_GOLD_MAIN = 0xd9a520;
const LANCE_GOLD_HI = 0xfff1a8;
const LANCE_BRONZE_DARK = 0x5c3a1a;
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

/** 骑装模式连贯黄金骑枪杆：从骑手右手护手锥一路收束衔接至 1.88→2.24 鎏金矛尖底座。 */
function drawRiderLanceShaft(g: Graphics, fx: number, fy: number, fade: number, ready: boolean): void {
  // 右手侧法向（朝上 (0,-1) 时右手在 +X）
  const rx = -fy;
  const ry = fx;

  // 枪尾配重球（骑手右肘后方）
  const buttX = -fx * 0.28 + rx * 0.44;
  const buttY = -fy * 0.28 + ry * 0.44;
  // 右手握持喇叭护手盘（vamplate）
  const guardBackX = fx * 0.14 + rx * 0.37;
  const guardBackY = fy * 0.14 + ry * 0.37;
  const guardFrontX = fx * 0.36 + rx * 0.33;
  const guardFrontY = fy * 0.36 + ry * 0.33;
  // 矛头套筒衔接点（贴齐 hook-spear 底座 1.82~1.90）
  const neckX = fx * 1.9;
  const neckY = fy * 1.9;

  // 杆体轴向与横向单位向量
  const dx = neckX - buttX;
  const dy = neckY - buttY;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  // 后段枪把
  g.moveTo(buttX, buttY);
  g.lineTo(guardBackX, guardBackY);
  g.stroke({ color: LANCE_BRONZE_DARK, width: 0.13, cap: 'round', alpha: 0.95 * fade });
  g.moveTo(buttX, buttY);
  g.lineTo(guardBackX, guardBackY);
  g.stroke({ color: LANCE_GOLD_MAIN, width: 0.075, cap: 'round', alpha: 0.95 * fade });

  // 锥形主黄金枪杆（从护手前缘平滑收窄至矛头套筒）
  const w0 = 0.088;
  const w1 = 0.036;
  g.moveTo(guardFrontX + nx * w0, guardFrontY + ny * w0);
  g.lineTo(neckX + nx * w1, neckY + ny * w1);
  g.lineTo(neckX - nx * w1, neckY - ny * w1);
  g.lineTo(guardFrontX - nx * w0, guardFrontY - ny * w0);
  g.closePath();
  g.fill({ color: LANCE_GOLD_MAIN, alpha: fade });
  g.stroke({ color: LANCE_BRONZE_DARK, width: 0.032, join: 'round', alpha: 0.92 * fade });

  // 枪杆受光高光脊线
  g.moveTo(guardFrontX + nx * 0.025, guardFrontY + ny * 0.025);
  g.lineTo(neckX + nx * 0.01, neckY + ny * 0.01);
  g.stroke({ color: LANCE_GOLD_HI, width: 0.028, cap: 'round', alpha: (ready ? 0.92 : 0.45) * fade });

  // 骑士护手锥盘（vamplate）
  const vw = 0.145;
  g.moveTo(guardBackX + nx * vw, guardBackY + ny * vw);
  g.lineTo(guardFrontX + nx * (vw * 0.52), guardFrontY + ny * (vw * 0.52));
  g.lineTo(guardFrontX - nx * (vw * 0.52), guardFrontY - ny * (vw * 0.52));
  g.lineTo(guardBackX - nx * vw, guardBackY - ny * vw);
  g.closePath();
  g.fill({ color: LANCE_GOLD_MAIN, alpha: fade });
  g.stroke({ color: LANCE_BRONZE_DARK, width: 0.034, join: 'round', alpha: 0.95 * fade });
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
  const fill = team === 'red' ? 0xc43c3c : 0x3a6fbf;
  const hi = team === 'red' ? 0xe86a5a : 0x6a9ae0;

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
}

const TRAIL_MAX = 10;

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

/** 冲锋残影：队色拖线 + 淡圆影 + 少量金尘。全英雄共用，不改成钩刺特效。 */
function drawChargeFx(
  g: Graphics,
  next: BallBody,
  trail: readonly { x: number; y: number }[],
): void {
  const speed = Math.hypot(next.vx, next.vy);
  const { x: fx, y: fy } = unit(speed > 1e-6 ? next.vx : next.facingX, speed > 1e-6 ? next.vy : next.facingY);
  const px = -fy;
  const py = fx;

  for (let i = 1; i <= 5; i += 1) {
    const start = (0.18 + i * 0.16) * SKIN;
    const end = start + 0.38 * SKIN;
    const sway = (i % 2 === 0 ? 0.07 : -0.07) * SKIN;
    g.moveTo(-fx * start + px * sway, -fy * start + py * sway);
    g.lineTo(-fx * end + px * sway * 1.15, -fy * end + py * sway * 1.15);
    g.stroke({
      color: next.color,
      width: (0.11 - i * 0.012) * SKIN,
      alpha: 0.5 * (1 - i / 6),
      cap: 'round',
    });
  }

  for (let i = 1; i < trail.length; i += 1) {
    const alpha = 0.22 * (1 - i / TRAIL_MAX);
    g.circle(trail[i].x - next.x, trail[i].y - next.y, BALL_RADIUS * (0.82 - i * 0.04));
    g.fill({ color: next.color, alpha });
  }

  for (let i = 1; i <= 4; i += 1) {
    const d = 0.34 * i * SKIN;
    const sway = (i % 2 === 0 ? 0.12 : -0.12) * SKIN;
    g.circle(-fx * d + px * sway, -fy * d + py * sway, (0.055 + 0.02 * (5 - i)) * SKIN);
    g.fill({ color: SPEAR_GOLD, alpha: 0.32 * (1 - i / 5) });
  }
}

function makeHookRiderSprites(team?: BallBody['team']): { horse: Sprite; spear: Sprite } | null {
  const art = getHookRiderArt();
  if (!art) {
    return null;
  }
  const horse = new Sprite(hookRiderBodyTexture(team) ?? art.body);
  horse.anchor.set(HOOK_RIDER.bodyAnchorX, HOOK_RIDER.bodyAnchorY);
  horse.width = HOOK_RIDER.bodyWorldW;
  horse.height = HOOK_RIDER.bodyWorldH;
  horse.eventMode = 'none';
  horse.visible = false;
  const spearSpr = new Sprite(art.spear);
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
  body: Sprite;
  rider: Sprite;
  tail: RunLayer;
  fl: RunLayer;
  fr: RunLayer;
  hl: RunLayer;
  hr: RunLayer;
};

function makeRunLayer(texture: Texture, joint: { x: number; y: number }): RunLayer {
  const sprite = new Sprite(texture);
  sprite.width = HOOK_RIDER.bodyWorldW;
  sprite.height = HOOK_RIDER.bodyWorldH;
  sprite.anchor.set(joint.x / HOOK_RIDER.bodyTexW, joint.y / HOOK_RIDER.bodyTexH);
  const pos = hookRiderJointLocal(joint.x, joint.y);
  sprite.position.set(pos.x, pos.y);
  sprite.eventMode = 'none';
  return { sprite, baseX: pos.x, baseY: pos.y };
}

function makeRunBodySprite(texture: Texture): Sprite {
  const sprite = new Sprite(texture);
  sprite.anchor.set(HOOK_RIDER.bodyAnchorX, HOOK_RIDER.bodyAnchorY);
  sprite.width = HOOK_RIDER.bodyWorldW;
  sprite.height = HOOK_RIDER.bodyWorldH;
  sprite.eventMode = 'none';
  return sprite;
}

function makeRunRig(art: HookRiderRunArt, team?: BallBody['team']): RunRig {
  const red = team === 'red';
  const root = new Container();
  const hl = makeRunLayer(art.hl, HOOK_RIDER_RUN_JOINTS.hl);
  const hr = makeRunLayer(art.hr, HOOK_RIDER_RUN_JOINTS.hr);
  const fl = makeRunLayer(art.fl, HOOK_RIDER_RUN_JOINTS.fl);
  const fr = makeRunLayer(art.fr, HOOK_RIDER_RUN_JOINTS.fr);
  const body = makeRunBodySprite(red ? art.bodyRed : art.body);
  const tail = makeRunLayer(art.tail, HOOK_RIDER_RUN_JOINTS.tail);
  const rider = makeRunBodySprite(red ? art.riderRed : art.rider);
  root.addChild(hl.sprite, hr.sprite, fl.sprite, fr.sprite, body, tail.sprite, rider);
  root.eventMode = 'none';
  root.visible = false;
  return { root, body, rider, tail, fl, fr, hl, hr };
}

function applyRunPose(rig: RunRig, pose: HookRiderGaitPose): void {
  rig.body.position.set(0, pose.bodyY);
  rig.body.rotation = 0;
  rig.rider.position.set(0, pose.riderY);
  rig.rider.rotation = pose.riderRot;
  rig.tail.sprite.position.set(rig.tail.baseX, rig.tail.baseY);
  rig.tail.sprite.rotation = pose.tailRot;
  const legs = [
    [rig.fl, pose.fl],
    [rig.fr, pose.fr],
    [rig.hl, pose.hl],
    [rig.hr, pose.hr],
  ] as const;
  for (const [layer, p] of legs) {
    layer.sprite.position.set(layer.baseX + p.dx, layer.baseY + p.dy);
    layer.sprite.rotation = p.rot;
  }
}

export function createBallView(ball: BallBody, init: BallViewSyncOpts = {}): BallView {
  const root = new Container();
  const mark = new Graphics();
  mark.eventMode = 'none';
  const fx = new Graphics();
  const body = new Graphics();
  const lanceShaft = new Graphics();
  lanceShaft.eventMode = 'none';
  const slotLabel = makeSlotLabel(ball.teamSlot);
  const hpBar = new Graphics();
  const spear = new Graphics();
  const rider = makeHookRiderSprites(ball.team);
  const runArt = getHookRiderRunArt();
  const runRig = runArt ? makeRunRig(runArt, ball.team) : null;
  const runState = createHookRiderRunState();
  root.addChild(mark, fx);
  if (rider) {
    root.addChild(rider.horse);
  }
  if (runRig) {
    root.addChild(runRig.root);
  }
  root.addChild(body, lanceShaft);
  if (rider) {
    root.addChild(rider.spear);
  }
  root.addChild(hpBar, slotLabel, spear);
  const trail: Array<{ x: number; y: number }> = [];
  let marked = !!init.selfMark;
  let showRun = init.showRun !== false && !!runRig;
  let hideChrome = init.hideChrome === true;
  let bobPhase = 0;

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
    root.visible = next.inPlay;
    root.position.set(next.x, next.y);
    if (!next.inPlay) {
      trail.length = 0;
      fx.clear();
      lanceShaft.clear();
      lanceShaft.visible = false;
      mark.clear();
      mark.visible = false;
      slotLabel.visible = false;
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

    if (opts.charging) {
      trail.unshift({ x: next.x, y: next.y });
      if (trail.length > TRAIL_MAX) {
        trail.length = TRAIL_MAX;
      }
    } else {
      trail.length = 0;
    }

    fx.clear();
    if (opts.charging) {
      drawChargeFx(fx, next, trail);
    }

    mark.clear();
    mark.rotation = 0;
    const showMark = selfMarkActive(marked, true) && !hideChrome;
    mark.visible = showMark;
    if ((opts.runDt ?? 0) > 0) {
      bobPhase += ((opts.runDt ?? 0) * Math.PI * 2) / SELF_MARK.period;
    }
    if (showMark) {
      drawSelfMark(mark, selfMarkBob(bobPhase));
    }

    const dir = next.hasAim ? unit(next.aimX, next.aimY) : unit(next.facingX, next.facingY);
    body.clear();
    lanceShaft.clear();
    if (hideChrome) {
      slotLabel.visible = false;
    } else {
      syncSlotLabel(slotLabel, next);
    }
    if (rider) {
      const fade = next.invincibleRemain > 0 || next.phaseRemain > 0 ? 0.72 : 1;
      const rot = hookRiderRotation(dir.x, dir.y);
      const bodyTex = hookRiderBodyTexture(next.team);
      if (bodyTex && rider.horse.texture !== bodyTex) {
        rider.horse.texture = bodyTex;
      }
      const useRun = showRun && !!runRig && !!runArt;
      rider.horse.visible = !useRun;
      rider.spear.visible = true;
      rider.horse.alpha = fade;
      rider.spear.alpha = fade;
      rider.horse.rotation = rot;
      rider.spear.rotation = rot;
      rider.spear.position.set(dir.x * SPEAR_TIP_DIST, dir.y * SPEAR_TIP_DIST);
      lanceShaft.visible = true;
      drawRiderLanceShaft(lanceShaft, dir.x, dir.y, fade, next.spearCdRemain <= 1e-4);
      if (runRig && runArt) {
        const red = next.team === 'red';
        const runBody = red ? runArt.bodyRed : runArt.body;
        const runRider = red ? runArt.riderRed : runArt.rider;
        if (runRig.body.texture !== runBody) {
          runRig.body.texture = runBody;
        }
        if (runRig.rider.texture !== runRider) {
          runRig.rider.texture = runRider;
        }
        runRig.root.visible = useRun;
        runRig.root.rotation = rot;
        runRig.root.alpha = fade;
        const pose =
          useRun && (opts.runDt ?? 0) >= 0
            ? stepHookRiderGait(runState, {
                vx: next.vx,
                vy: next.vy,
                facingX: dir.x,
                facingY: dir.y,
                dt: opts.runDt ?? 0,
              })
            : hookRiderRunIdentity();
        if (useRun) {
          applyRunPose(runRig, pose);
        } else {
          applyRunPose(runRig, hookRiderRunIdentity());
        }
      }
    } else {
      lanceShaft.visible = false;
      drawKnightShield(body, next);
      drawPlume(body, dir.x, dir.y, next.color);
    }
    if (next.invincibleRemain > 0) {
      const pulse = 0.45 + 0.45 * (0.5 + 0.5 * Math.sin(next.invincibleRemain * 10));
      body.circle(0, 0, BALL_RADIUS + 0.14 * SKIN);
      body.stroke({ color: 0xffffff, width: 0.065 * SKIN, alpha: pulse });
    }
    if (next.activeRamRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.08 * SKIN);
      body.stroke({ color: SPEAR_GOLD, width: 0.055 * SKIN, alpha: 0.95 });
    }
    // fineTuneRemain 只驱动 0.3s 强拧，不再画青色提示圈。
    if (FINE_TUNE_RING.draw && next.fineTuneRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + FINE_TUNE_RING.extraRadius * SKIN);
      body.stroke({ color: FINE_TUNE_RING.color, width: 0.05 * SKIN, alpha: 0.9 });
    }
    if (next.fieldRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.2 * SKIN);
      body.stroke({ color: 0x5eead4, width: 0.05 * SKIN, alpha: 0.85 });
    }
    if (next.healRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.19 * SKIN);
      body.stroke({ color: 0x86efac, width: 0.05 * SKIN, alpha: 0.88 });
    }
    if (next.burnRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.2 * SKIN);
      body.stroke({ color: 0xfb7185, width: 0.048 * SKIN, alpha: 0.85 });
    }
    if (next.shieldRemain > 0 || next.leechRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.24 * SKIN);
      body.stroke({ color: 0xfde68a, width: 0.055 * SKIN, alpha: 0.9 });
    }
    if (next.armorRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.26 * SKIN);
      body.stroke({ color: 0xf4bf6a, width: 0.068 * SKIN, alpha: next.armorBroken ? 0.42 : 0.94 });
    }
    if (next.reflectRemain > 0 && next.reflectArmed) {
      body.circle(0, 0, BALL_RADIUS + 0.17 * SKIN);
      body.stroke({ color: 0xfb7185, width: 0.052 * SKIN, alpha: 0.9 });
    }
    if (next.pinRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.12 * SKIN);
      body.stroke({ color: 0xf59e0b, width: 0.07 * SKIN, alpha: 0.95 });
    }
    if (next.grazeRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.18 * SKIN);
      body.stroke({ color: 0x7dd3fc, width: 0.048 * SKIN, alpha: 0.88 });
    }
    if (next.echoMarkRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.22 * SKIN);
      body.stroke({ color: 0xf0abfc, width: 0.055 * SKIN, alpha: 0.9 });
    }
    if (next.phaseRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.15 * SKIN);
      body.stroke({ color: 0xe0f2fe, width: 0.048 * SKIN, alpha: 0.68 });
    }
    if (next.refractRemain > 0) {
      body.circle(0, 0, BALL_RADIUS + 0.26 * SKIN);
      body.stroke({ color: 0xa5d8ff, width: 0.058 * SKIN, alpha: 0.9 });
    }

    hpBar.clear();
    hpBar.visible = !hideChrome;
    if (!hideChrome) {
      drawHpBar(hpBar, next);
    }

    spear.clear();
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
