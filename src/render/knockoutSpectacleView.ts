import { Container, Graphics } from 'pixi.js';
import { arenaHeight, arenaWidth } from '../core/arenaBounds';
import type { BallBody, TeamId } from '../core/ballBody';
import { BALL_RADIUS, RESPAWN_SEC, SPEAR_TIP_DIST } from '../core/constants';
import type { KnockoutNotice } from '../core/matchSession';
import type { PveUnitRole } from '../core/pveTypes';
import { teamMetaOf } from '../core/teamMeta';

export type KnockoutStreakTag = {
  x: number;
  y: number;
  text: string;
  color: number;
  scaleMul: number;
};

export type KnockoutSpectacleStats = {
  flyingRiders: number;
  fleeingHorses: number;
  relics: number;
  soulStars: number;
  triumphs: number;
  trampledShards: number;
};

export type KnockoutSpectacleView = {
  /** 地面层（挂载于 ballsLayer 之下）：无主惊逃空鞍战马、裂盾断矛战旗遗迹、铁蹄踏碎木屑、胜者脚下凯旋金环 */
  under: Container;
  /** 空中层（挂载于 ballsLayer 之上）：挑飞翻滚落马骑士、高抛旋转断矛、战意飞星归身弧线、胜者枪尖十字金芒 */
  over: Container;
  spawnFromKnockouts: (
    notices: readonly KnockoutNotice[],
    balls: readonly BallBody[],
    respawns?: Record<number, number>,
  ) => KnockoutStreakTag[];
  tick: (
    balls: readonly BallBody[],
    respawns: Record<number, number> | undefined,
    dt: number,
  ) => void;
  clear: () => void;
  stats: () => KnockoutSpectacleStats;
};

type VictimClass = 'rider' | 'minion' | 'prop';

type FlyingRider = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  age: number;
  life: number;
  rot0: number;
  spin: number;
  teamColor: number;
  mutedColor: number;
  isMinion: boolean;
  pitKill: boolean;
};

type FleeingHorse = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ang: number;
  age: number;
  life: number;
  coatColor: number;
  saddleColor: number;
  phase0: number;
};

type BattlefieldRelic = {
  victimId: number;
  team: TeamId | undefined;
  teamColor: number;
  mutedColor: number;
  x: number;
  y: number;
  lanceX0: number;
  lanceY0: number;
  tiltRad: number;
  age: number;
  plantDur: number;
  maxLife: number;
  fadingOut: boolean;
  fadeRemain: number;
};

type TrampleShard = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  size: number;
  color: number;
  age: number;
  life: number;
  cloth: boolean;
};

type WarSoulStar = {
  x0: number;
  y0: number;
  ctrlX: number;
  ctrlY: number;
  targetId: number;
  lastTx: number;
  lastTy: number;
  age: number;
  life: number;
  tier: 1 | 2 | 3;
  strandIndex: number;
  primaryStrand: boolean;
  teamColor: number;
};

type KillerTriumph = {
  killerId: number;
  tier: 0 | 1 | 2 | 3;
  age: number;
  life: number;
  teamColor: number;
  rot0: number;
  tipTrail: Array<{ x: number; y: number }>;
};

const PROP_ROLES = new Set<PveUnitRole>([
  'flag',
  'cart',
  'barrel',
  'strawDummy',
  'heavyDummy',
  'watchBeacon',
  'thunderRoller',
  'shieldBallista',
  'corruptFont',
  'bellows',
  'siegeRam',
  'railCart',
  'astrolabe',
  'jammer',
  'bastion',
  'cliffCannon',
]);

const PROP_LABEL_RE = /(帅旗|锁柱|火药桶|靶|烽|星盘|磁暴车|干扰塔|攻城槌|鼓风炉|圣泉|连弩车|重炮)/;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function clampArena(x: number, y: number, pad = 1.15): { x: number; y: number } {
  return {
    x: Math.max(pad, Math.min(arenaWidth() - pad, x)),
    y: Math.max(pad, Math.min(arenaHeight() - pad, y)),
  };
}

function mixRgb(a: number, b: number, t: number): number {
  const k = clamp01(t);
  const ar = (a >> 16) & 0xff;
  const ag = (a >> 8) & 0xff;
  const ab = a & 0xff;
  const br = (b >> 16) & 0xff;
  const bg = (b >> 8) & 0xff;
  const bb = b & 0xff;
  const r = Math.round(ar + (br - ar) * k);
  const g = Math.round(ag + (bg - ag) * k);
  const bl = Math.round(ab + (bb - ab) * k);
  return (r << 16) | (g << 8) | bl;
}

function teamPaletteColor(team?: TeamId): number {
  if (!team) {
    return 0x4b7bec;
  }
  if (team === 'red') {
    return 0xd9483b;
  }
  if (team === 'blue') {
    return 0x3d7cf0;
  }
  return teamMetaOf(team).main;
}

function classifyVictim(ko: KnockoutNotice, victim: BallBody | undefined): VictimClass {
  const role = ko.victimPveRole ?? victim?.pveRole;
  if (role && PROP_ROLES.has(role)) {
    return 'prop';
  }
  if (PROP_LABEL_RE.test(ko.victimLabel)) {
    return 'prop';
  }
  if (role === 'minion' || role === 'phantomClone' || /(步卒|轻步|幻影)/.test(ko.victimLabel)) {
    return 'minion';
  }
  return 'rider';
}

function resolveSpearDir(ball: BallBody): { x: number; y: number } {
  const ax = ball.hasAim ? ball.aimX : ball.facingX;
  const ay = ball.hasAim ? ball.aimY : ball.facingY;
  const len = Math.hypot(ax, ay);
  if (len > 1e-6) {
    return { x: ax / len, y: ay / len };
  }
  return { x: 1, y: 0 };
}

function drawFourStar(
  g: Graphics,
  cx: number,
  cy: number,
  armLong: number,
  armShort: number,
  waist: number,
  rot: number,
): void {
  const pts: number[] = [];
  for (let i = 0; i < 8; i += 1) {
    const a = rot + (i * Math.PI) / 4;
    const r = i % 2 === 0 ? (i % 4 === 0 ? armLong : armShort) : waist;
    pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.poly(pts);
}

/**
 * 击破胜败双侧演出层（纯渲染表现层，零物理碰撞体积）：
 * - 败者侧：人马分离挑飞落马 + 空鞍惊马侧逃淡出 → 原地留下低饱和「裂盾 + 斜插断矛战旗 + 歪扣铁盔」遗迹（随复活消散，支持敌骑铁蹄踏碎）；
 * - 胜者侧：战意飞星弧线归身 → 触达瞬间触发实时跟随的「枪尖十字金芒 + 脚下凯旋金环」（按单杀 / 双连破 / 三连破+终结三档升温）。
 */
export function createKnockoutSpectacleView(): KnockoutSpectacleView {
  const under = new Container();
  const over = new Container();
  under.eventMode = 'none';
  over.eventMode = 'none';

  const underGfx = new Graphics();
  const overGfx = new Graphics();
  under.addChild(underGfx);
  over.addChild(overGfx);

  let flyingRiders: FlyingRider[] = [];
  let fleeingHorses: FleeingHorse[] = [];
  let relics: BattlefieldRelic[] = [];
  let trampleShards: TrampleShard[] = [];
  let soulStars: WarSoulStar[] = [];
  let triumphs: KillerTriumph[] = [];
  let seedSeq = 1;

  const nextRand = (): number => {
    seedSeq += 1;
    const s = Math.sin(seedSeq * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  };

  const activateKillerTriumph = (
    killerId: number,
    tier: 0 | 1 | 2 | 3,
    teamColor: number,
  ): void => {
    const life = tier === 0 ? 0.22 : tier === 1 ? 0.48 : tier === 2 ? 0.66 : 0.84;
    const existing = triumphs.find((t) => t.killerId === killerId);
    if (existing) {
      if (tier >= existing.tier) {
        existing.tier = tier;
        existing.age = 0;
        existing.life = life;
        existing.teamColor = teamColor;
      }
      return;
    }
    triumphs.push({
      killerId,
      tier,
      age: 0,
      life,
      teamColor,
      rot0: nextRand() * Math.PI * 2,
      tipTrail: [],
    });
  };

  const shatterRelic = (relic: BattlefieldRelic, horseAng: number): void => {
    const shardCount = 9;
    for (let i = 0; i < shardCount; i += 1) {
      const spread = horseAng + (nextRand() - 0.5) * 1.65;
      const spd = 2.8 + nextRand() * 4.2;
      const isCloth = i % 3 === 0;
      const isSpark = i % 4 === 3;
      trampleShards.push({
        x: relic.x + (nextRand() - 0.5) * 0.3,
        y: relic.y + (nextRand() - 0.5) * 0.3,
        vx: Math.cos(spread) * spd,
        vy: Math.sin(spread) * spd,
        rot: nextRand() * Math.PI * 2,
        spin: (nextRand() > 0.5 ? 1 : -1) * (8 + nextRand() * 9),
        size: isCloth ? 0.22 : isSpark ? 0.11 : 0.16,
        color: isCloth ? relic.mutedColor : isSpark ? 0xffe066 : 0x8b5a2b,
        age: 0,
        life: 0.36 + nextRand() * 0.14,
        cloth: isCloth,
      });
    }
  };

  const paintFleeingHorse = (g: Graphics, h: FleeingHorse): void => {
    const t = clamp01(h.age / Math.max(1e-6, h.life));
    const alpha = (1 - t * t) * 0.78;
    if (alpha <= 0.02) {
      return;
    }
    const cos = Math.cos(h.ang);
    const sin = Math.sin(h.ang);
    const lx = (ox: number, oy: number) => h.x + ox * cos - oy * sin;
    const ly = (ox: number, oy: number) => h.y + ox * sin + oy * cos;
    const stride = Math.sin(h.age * 28 + h.phase0) * 0.22;

    // 贴地投影
    g.ellipse(h.x, h.y + 0.12, 0.54, 0.28);
    g.fill({ color: 0x160d06, alpha: alpha * 0.35 });

    // 四蹄疾奔剪影
    for (const [fx, fy] of [
      [0.42 + stride, -0.18],
      [0.42 - stride, 0.18],
      [-0.42 - stride, -0.18],
      [-0.42 + stride, 0.18],
    ] as const) {
      g.circle(lx(fx, fy), ly(fx, fy), 0.085);
      g.fill({ color: 0x2a1a0e, alpha: alpha * 0.9 });
    }

    // 马躯与马颈马首
    g.poly([
      lx(-0.52, -0.22),
      lx(0.38, -0.24),
      lx(0.68, -0.09),
      lx(0.68, 0.09),
      lx(0.38, 0.24),
      lx(-0.52, 0.22),
    ]);
    g.fill({ color: h.coatColor, alpha });
    g.stroke({ color: 0x261509, width: 0.045, alpha: alpha * 0.85 });

    // 无人空马鞍（直观传达“主人已被挑落马下”）
    g.poly([
      lx(-0.18, -0.21),
      lx(0.14, -0.21),
      lx(0.14, 0.21),
      lx(-0.18, 0.21),
    ]);
    g.fill({ color: h.saddleColor, alpha: alpha * 0.95 });
    g.stroke({ color: 0xd4a056, width: 0.035, alpha: alpha * 0.85 });

    // 飘动马尾
    g.moveTo(lx(-0.52, 0), ly(-0.52, 0));
    g.lineTo(lx(-0.84, stride * 0.7), ly(-0.84, stride * 0.7));
    g.stroke({ color: 0x2a170b, width: 0.09, cap: 'round', alpha: alpha * 0.85 });
  };

  const paintRelicGround = (g: Graphics, r: BattlefieldRelic): void => {
    if (r.age < r.plantDur) {
      return;
    }
    const fadeAlpha = r.fadingOut
      ? clamp01(r.fadeRemain / 0.38)
      : r.maxLife - r.age < 0.45
        ? clamp01((r.maxLife - r.age) / 0.45)
        : 1;
    if (fadeAlpha <= 0.02) {
      return;
    }
    const settleAge = r.age - r.plantDur;
    const impactPop = settleAge < 0.18 ? 1 + (1 - settleAge / 0.18) * 0.18 : 1;
    const s = 0.86 * impactPop;

    // 落地尘土软影（尺寸控制在 0.58× 角色半径以内，低饱和不抢戏）
    g.ellipse(r.x, r.y + 0.08, 0.56 * s, 0.32 * s);
    g.fill({ color: 0x180f08, alpha: 0.38 * fadeAlpha });

    if (settleAge < 0.26) {
      const dustT = settleAge / 0.26;
      g.circle(r.x, r.y, 0.35 + dustT * 0.58);
      g.stroke({ color: 0xd8c08a, width: 0.06 * (1 - dustT), alpha: 0.65 * (1 - dustT) * fadeAlpha });
    }

    // 1) 半埋泥土的「裂纹阵营木盾」
    const sx = r.x - 0.16 * s;
    const sy = r.y + 0.06 * s;
    g.ellipse(sx, sy, 0.32 * s, 0.23 * s);
    g.fill({ color: r.mutedColor, alpha: 0.92 * fadeAlpha });
    g.stroke({ color: 0x2b1b0e, width: 0.052, alpha: 0.92 * fadeAlpha });
    g.ellipse(sx, sy, 0.25 * s, 0.17 * s);
    g.stroke({ color: 0xb09b7c, width: 0.032, alpha: 0.72 * fadeAlpha });
    // 斜劈破盾裂痕
    g.moveTo(sx - 0.14 * s, sy - 0.12 * s);
    g.lineTo(sx + 0.03 * s, sy + 0.01 * s);
    g.lineTo(sx + 0.15 * s, sy + 0.13 * s);
    g.stroke({ color: 0x1c1008, width: 0.048, cap: 'round', alpha: 0.94 * fadeAlpha });

    // 2) 滚落一旁的「歪扣骑士铁盔」
    const hx = r.x + 0.25 * s;
    const hy = r.y + 0.11 * s;
    g.circle(hx, hy, 0.16 * s);
    g.fill({ color: 0x8d959e, alpha: 0.92 * fadeAlpha });
    g.stroke({ color: 0x25282c, width: 0.042, alpha: 0.92 * fadeAlpha });
    g.moveTo(hx - 0.12 * s, hy + 0.02 * s);
    g.lineTo(hx + 0.11 * s, hy - 0.04 * s);
    g.stroke({ color: 0x22252a, width: 0.045, cap: 'round', alpha: 0.9 * fadeAlpha });
    g.circle(hx - 0.05 * s, hy - 0.06 * s, 0.045 * s);
    g.fill({ color: 0xd8e0e8, alpha: 0.75 * fadeAlpha });

    // 3) 斜插泥土的「折断半截骑枪 + 微风摆动破损阵营三角战旗」
    const tipX = r.x + Math.sin(r.tiltRad) * 0.12;
    const tipY = r.y + 0.02;
    const topX = tipX + Math.sin(r.tiltRad) * 0.92 * s;
    const topY = tipY - Math.cos(r.tiltRad) * 0.92 * s;

    // 随风轻摆的破损燕尾三角战旗
    const flutter = Math.sin(r.age * 4.6 + r.victimId) * 0.07;
    const flagDir = r.tiltRad >= 0 ? 1 : -1;
    const flagAttachX = tipX + (topX - tipX) * 0.66;
    const flagAttachY = tipY + (topY - tipY) * 0.66;
    const flagAttach2X = tipX + (topX - tipX) * 0.28;
    const flagAttach2Y = tipY + (topY - tipY) * 0.28;
    g.poly([
      flagAttachX,
      flagAttachY,
      flagAttachX + flagDir * (0.56 * s),
      flagAttachY + 0.09 * s + flutter,
      flagAttachX + flagDir * (0.38 * s),
      flagAttachY + 0.2 * s + flutter * 0.6,
      flagAttachX + flagDir * (0.52 * s),
      flagAttachY + 0.31 * s + flutter,
      flagAttach2X,
      flagAttach2Y,
    ]);
    g.fill({ color: r.mutedColor, alpha: 0.9 * fadeAlpha });
    g.stroke({ color: 0x261509, width: 0.036, alpha: 0.86 * fadeAlpha });

    // 折断木枪杆与参差断茬
    g.moveTo(tipX, tipY);
    g.lineTo(topX, topY);
    g.stroke({ color: 0x2a180b, width: 0.105, cap: 'round', alpha: 0.94 * fadeAlpha });
    g.moveTo(tipX, tipY);
    g.lineTo(topX, topY);
    g.stroke({ color: 0xa67843, width: 0.062, cap: 'round', alpha: 0.95 * fadeAlpha });
    g.circle(topX, topY, 0.055 * s);
    g.fill({ color: 0xdcc296, alpha: 0.9 * fadeAlpha });
  };

  const paintSpinningLanceAir = (g: Graphics, r: BattlefieldRelic): void => {
    if (r.age >= r.plantDur) {
      return;
    }
    const t = clamp01(r.age / Math.max(1e-6, r.plantDur));
    const cx = r.lanceX0 + (r.x - r.lanceX0) * t;
    const cy = r.lanceY0 + (r.y - r.lanceY0) * t;
    const arcZ = Math.sin(t * Math.PI) * 1.28;
    const spinAng = r.tiltRad + (1 - t) * Math.PI * 3.2;
    const halfLen = 0.52;
    const dx = Math.sin(spinAng) * halfLen;
    const dy = -Math.cos(spinAng) * halfLen;

    g.ellipse(cx, cy + 0.1, 0.28 * (1 - 0.35 * Math.sin(t * Math.PI)), 0.13);
    g.fill({ color: 0x160d06, alpha: 0.3 });

    const yAir = cy - arcZ;
    g.moveTo(cx - dx, yAir - dy);
    g.lineTo(cx + dx, yAir + dy);
    g.stroke({ color: 0x2a170a, width: 0.11, cap: 'round', alpha: 0.95 });
    g.moveTo(cx - dx, yAir - dy);
    g.lineTo(cx + dx, yAir + dy);
    g.stroke({ color: 0xc89b62, width: 0.065, cap: 'round', alpha: 0.95 });
    g.circle(cx - dx, yAir - dy, 0.085);
    g.fill({ color: 0xd8dee6, alpha: 0.95 });
  };

  const paintFlyingRider = (g: Graphics, f: FlyingRider): void => {
    const t = clamp01(f.age / Math.max(1e-6, f.life));
    if (f.pitKill) {
      // 熔坑吞没：向坑心旋转缩小坠入，弹出一点火星铁盔残影
      const scale = Math.max(0.15, 1 - t * 0.85);
      const alpha = 1 - t * t;
      const cx = f.x0 + (f.x1 - f.x0) * t;
      const cy = f.y0 + (f.y1 - f.y0) * t;
      g.circle(cx, cy, 0.28 * scale);
      g.fill({ color: f.mutedColor, alpha: alpha * 0.9 });
      g.circle(cx, cy, 0.19 * scale);
      g.fill({ color: 0x7a828a, alpha });
      g.stroke({ color: 0xff922b, width: 0.05, alpha });
      return;
    }

    const easeX = 1 - Math.pow(1 - t, 2.1);
    const cx = f.x0 + (f.x1 - f.x0) * easeX;
    const cy = f.y0 + (f.y1 - f.y0) * easeX;
    // 两段重力弹跳抛物线：主抛跃 (0..0.74) + 落地小弹跳 (0.74..1.0)
    const z =
      t < 0.74
        ? Math.sin((t / 0.74) * Math.PI) * (f.isMinion ? 0.78 : 1.16)
        : Math.sin(((t - 0.74) / 0.26) * Math.PI) * (f.isMinion ? 0.16 : 0.28);
    const alpha = t > 0.76 ? clamp01((1 - t) / 0.24) : 1;
    const s = f.isMinion ? 0.72 : 0.95;
    const rot = f.rot0 + f.spin * f.age;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const px = (ox: number, oy: number) => cx + ox * cos - oy * sin;
    const py = (ox: number, oy: number) => cy - z + ox * sin + oy * cos;

    // 地面投影（随高度缩小变淡）
    const shadowScale = Math.max(0.45, 1 - z * 0.35);
    g.ellipse(cx, cy + 0.08, 0.34 * s * shadowScale, 0.18 * s * shadowScale);
    g.fill({ color: 0x160d06, alpha: 0.36 * alpha * shadowScale });

    // 翻滚披风
    g.poly([
      px(-0.06 * s, -0.18 * s),
      px(-0.42 * s, -0.28 * s),
      px(-0.36 * s, 0.28 * s),
      px(-0.06 * s, 0.18 * s),
    ]);
    g.fill({ color: f.teamColor, alpha: 0.92 * alpha });
    g.stroke({ color: 0x261409, width: 0.04, alpha: 0.88 * alpha });

    // 胸甲与铁盔
    g.ellipse(px(0.02 * s, 0), py(0.02 * s, 0), 0.22 * s, 0.18 * s);
    g.fill({ color: 0x6e7680, alpha: 0.95 * alpha });
    g.stroke({ color: 0x22262b, width: 0.045, alpha: 0.92 * alpha });

    g.circle(px(0.18 * s, 0), py(0.18 * s, 0), 0.16 * s);
    g.fill({ color: 0xaab2bc, alpha: 0.96 * alpha });
    g.stroke({ color: 0x202428, width: 0.042, alpha: 0.94 * alpha });
  };

  const paintTrampleShards = (g: Graphics): void => {
    for (const s of trampleShards) {
      const t = clamp01(s.age / Math.max(1e-6, s.life));
      const alpha = 1 - t * t;
      const cos = Math.cos(s.rot);
      const sin = Math.sin(s.rot);
      const hw = s.size;
      const hh = s.cloth ? s.size * 0.58 : s.size * 0.38;
      g.poly([
        s.x - hw * cos + hh * sin,
        s.y - hw * sin - hh * cos,
        s.x + hw * cos + hh * sin,
        s.y + hw * sin - hh * cos,
        s.x + hw * cos - hh * sin,
        s.y + hw * sin + hh * cos,
        s.x - hw * cos - hh * sin,
        s.y - hw * sin + hh * cos,
      ]);
      g.fill({ color: s.color, alpha });
      g.stroke({ color: 0x241409, width: 0.028, alpha: alpha * 0.82 });
    }
  };

  const evalSoulBezier = (s: WarSoulStar, u: number): { x: number; y: number } => {
    const inv = 1 - u;
    return {
      x: inv * inv * s.x0 + 2 * inv * u * s.ctrlX + u * u * s.lastTx,
      y: inv * inv * s.y0 + 2 * inv * u * s.ctrlY + u * u * s.lastTy,
    };
  };

  const paintWarSoulStars = (g: Graphics): void => {
    for (const s of soulStars) {
      const t = clamp01(s.age / Math.max(1e-6, s.life));
      const head = evalSoulBezier(s, t);
      const segs = 5;
      for (let i = 0; i < segs; i += 1) {
        const u0 = Math.max(0, t - ((i + 1) / segs) * 0.32);
        const u1 = Math.max(0, t - (i / segs) * 0.32);
        if (u1 <= u0 + 1e-4) {
          continue;
        }
        const p0 = evalSoulBezier(s, u0);
        const p1 = evalSoulBezier(s, u1);
        const fade = 1 - i / segs;
        g.moveTo(p0.x, p0.y);
        g.lineTo(p1.x, p1.y);
        g.stroke({
          color: i === 0 ? 0xfff9db : s.tier >= 3 ? 0xffb703 : 0xffd43b,
          width: (s.tier >= 2 ? 0.14 : 0.11) * fade,
          cap: 'round',
          alpha: 0.88 * fade,
        });
      }

      // 飞星四芒星头
      const starArm = s.tier >= 3 ? 0.34 : 0.26;
      drawFourStar(g, head.x, head.y, starArm, starArm * 0.72, starArm * 0.2, s.age * 10);
      g.fill({ color: 0xffe066, alpha: 0.96 });
      g.circle(head.x, head.y, 0.09);
      g.fill({ color: 0xffffff, alpha: 0.98 });
    }
  };

  const paintKillerTriumphUnder = (g: Graphics, tr: KillerTriumph, killer: BallBody): void => {
    if (tr.tier === 0) {
      return;
    }
    const t = clamp01(tr.age / Math.max(1e-6, tr.life));
    const fade = 1 - t * t;
    const ease = 1 - Math.pow(1 - t, 2.6);
    const baseR = BALL_RADIUS * (0.92 + (tr.tier === 1 ? 0.62 : tr.tier === 2 ? 0.85 : 1.08) * ease);

    // 脚下薄金凯旋波纹（严格在角色下方，不遮挡血条与前方瞄准扇形）
    g.circle(killer.x, killer.y, baseR);
    g.stroke({ color: 0x3b220c, width: 0.13 * fade + 0.02, alpha: 0.62 * fade });
    g.circle(killer.x, killer.y, baseR);
    g.stroke({
      color: tr.tier >= 3 ? 0xffb703 : 0xffe066,
      width: (tr.tier >= 2 ? 0.095 : 0.075) * fade + 0.015,
      alpha: 0.94 * fade,
    });

    const pips = tr.tier === 1 ? 4 : 8;
    const rot = tr.rot0 + tr.age * (tr.tier >= 2 ? 2.4 : 1.2);
    for (let i = 0; i < pips; i += 1) {
      const a = rot + (i / pips) * Math.PI * 2;
      const px = killer.x + Math.cos(a) * baseR;
      const py = killer.y + Math.sin(a) * baseR;
      g.circle(px, py, (tr.tier >= 3 ? 0.11 : 0.08) * fade + 0.02);
      g.fill({ color: i % 2 === 0 ? 0xfff3bf : tr.teamColor, alpha: 0.92 * fade });
    }

    // 2连破及以上：内层反向旋转皇家纹章金环 + 身后披风破风金羽流线
    if (tr.tier >= 2) {
      const innerR = baseR * 0.72;
      g.circle(killer.x, killer.y, innerR);
      g.stroke({ color: 0xfff3bf, width: 0.055 * fade + 0.01, alpha: 0.84 * fade });

      const dir = resolveSpearDir(killer);
      const px = -dir.y;
      const py = dir.x;
      const plumeLen = (tr.tier >= 3 ? 1.55 : 1.15) * (0.5 + 0.5 * fade);
      for (const side of [-1, 1] as const) {
        const sx = killer.x - dir.x * 0.45 + px * side * 0.48;
        const sy = killer.y - dir.y * 0.45 + py * side * 0.48;
        const ex = sx - dir.x * plumeLen + px * side * 0.34;
        const ey = sy - dir.y * plumeLen + py * side * 0.34;
        g.moveTo(sx, sy);
        g.lineTo(ex, ey);
        g.stroke({
          color: tr.tier >= 3 ? 0xffbe0b : 0xffe066,
          width: 0.095 * fade,
          cap: 'round',
          alpha: 0.82 * fade,
        });
      }
    }
  };

  const paintKillerTriumphOver = (g: Graphics, tr: KillerTriumph, killer: BallBody): void => {
    const t = clamp01(tr.age / Math.max(1e-6, tr.life));
    const fade = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.88 + 0.12);
    const alpha = clamp01((1 - t * t) * 1.05);
    if (alpha <= 0.02) {
      return;
    }
    const dir = resolveSpearDir(killer);
    const tipX = killer.x + dir.x * SPEAR_TIP_DIST;
    const tipY = killer.y + dir.y * SPEAR_TIP_DIST;

    // 连杀矛尖金色挥枪弧光残影
    if (tr.tier >= 2 && tr.tipTrail.length >= 2) {
      for (let i = 1; i < tr.tipTrail.length; i += 1) {
        const p0 = tr.tipTrail[i - 1]!;
        const p1 = tr.tipTrail[i]!;
        const segK = i / tr.tipTrail.length;
        g.moveTo(p0.x, p0.y);
        g.lineTo(p1.x, p1.y);
        g.stroke({
          color: tr.tier >= 3 ? 0xffb703 : 0xffe066,
          width: (tr.tier >= 3 ? 0.16 : 0.12) * segK * alpha,
          cap: 'round',
          alpha: 0.72 * segK * alpha,
        });
      }
    }

    // 枪尖十字金芒（单杀利落四芒，连杀八芒耀金星徽）
    const scale = tr.tier === 0 ? 0.55 : tr.tier === 1 ? 0.95 : tr.tier === 2 ? 1.24 : 1.48;
    const armLong = 0.62 * scale * (0.65 + 0.35 * fade);
    const armShort = 0.44 * scale * (0.65 + 0.35 * fade);
    const baseRot = Math.atan2(dir.y, dir.x);

    if (tr.tier >= 2) {
      drawFourStar(g, tipX, tipY, armShort * 0.92, armShort * 0.92, armLong * 0.11, baseRot + Math.PI / 4);
      g.fill({ color: tr.tier >= 3 ? 0xff922b : 0xffd43b, alpha: 0.82 * alpha });
    }
    drawFourStar(g, tipX, tipY, armLong, armShort, armLong * 0.14, baseRot);
    g.fill({ color: 0xffe066, alpha: 0.96 * alpha });
    g.stroke({ color: 0x4a2a08, width: 0.035, alpha: 0.75 * alpha });

    drawFourStar(g, tipX, tipY, armLong * 0.6, armShort * 0.55, armLong * 0.08, baseRot);
    g.fill({ color: 0xffffff, alpha: 0.98 * alpha });
  };

  const paintAll = (balls: readonly BallBody[]): void => {
    underGfx.clear();
    overGfx.clear();
    const byId = new Map<number, BallBody>();
    for (const b of balls) {
      byId.set(b.id, b);
    }

    for (const r of relics) {
      paintRelicGround(underGfx, r);
      paintSpinningLanceAir(overGfx, r);
    }
    for (const h of fleeingHorses) {
      paintFleeingHorse(underGfx, h);
    }
    paintTrampleShards(underGfx);

    for (const tr of triumphs) {
      const killer = byId.get(tr.killerId);
      if (!killer || !killer.inPlay) {
        continue;
      }
      paintKillerTriumphUnder(underGfx, tr, killer);
      paintKillerTriumphOver(overGfx, tr, killer);
    }

    for (const f of flyingRiders) {
      paintFlyingRider(overGfx, f);
    }
    paintWarSoulStars(overGfx);
  };

  return {
    under,
    over,

    spawnFromKnockouts(notices, balls, respawns) {
      const tags: KnockoutStreakTag[] = [];
      if (notices.length === 0) {
        return tags;
      }
      const byId = new Map<number, BallBody>();
      for (const b of balls) {
        byId.set(b.id, b);
      }

      for (const ko of notices) {
        const victim = byId.get(ko.victimId);
        const killer = ko.sourceId >= 0 ? byId.get(ko.sourceId) : undefined;
        const kind = classifyVictim(ko, victim);
        const vTeamCol = teamPaletteColor(ko.victimTeam ?? victim?.team);
        const vMutedCol = mixRgb(vTeamCol, 0x3b2c20, 0.34);

        // 计算致死击飞方向（由击杀者指向死者；无击杀者则随机侧向）
        let dirX = 1;
        let dirY = 0;
        if (killer) {
          const dx = ko.x - killer.x;
          const dy = ko.y - killer.y;
          const len = Math.hypot(dx, dy);
          if (len > 1e-5) {
            dirX = dx / len;
            dirY = dy / len;
          } else {
            const sp = resolveSpearDir(killer);
            dirX = sp.x;
            dirY = sp.y;
          }
        } else {
          const a = nextRand() * Math.PI * 2;
          dirX = Math.cos(a);
          dirY = Math.sin(a);
        }

        // ============== A. 败者侧演出 ==============
        if (kind === 'minion') {
          const land = clampArena(ko.x + dirX * 1.15, ko.y + dirY * 1.15, 0.8);
          flyingRiders.push({
            x0: ko.x,
            y0: ko.y,
            x1: land.x,
            y1: land.y,
            age: 0,
            life: 0.42,
            rot0: Math.atan2(dirY, dirX),
            spin: (nextRand() > 0.5 ? 1 : -1) * 12,
            teamColor: vTeamCol,
            mutedColor: vMutedCol,
            isMinion: true,
            pitKill: false,
          });
        } else if (kind === 'rider') {
          if (ko.pitKill) {
            flyingRiders.push({
              x0: ko.x,
              y0: ko.y,
              x1: ko.x + dirX * 0.25,
              y1: ko.y + dirY * 0.25,
              age: 0,
              life: 0.44,
              rot0: 0,
              spin: 15,
              teamColor: vTeamCol,
              mutedColor: vMutedCol,
              isMinion: false,
              pitKill: true,
            });
          } else {
            const throwDist = 1.45 + nextRand() * 0.45;
            const land = clampArena(
              ko.x + dirX * throwDist,
              ko.y + dirY * throwDist + (nextRand() - 0.5) * 0.35,
              1.3,
            );
            flyingRiders.push({
              x0: ko.x,
              y0: ko.y,
              x1: land.x,
              y1: land.y,
              age: 0,
              life: 0.56,
              rot0: Math.atan2(dirY, dirX),
              spin: (nextRand() > 0.5 ? 1 : -1) * 10.5,
              teamColor: vTeamCol,
              mutedColor: vMutedCol,
              isMinion: false,
              pitKill: false,
            });

            // 无主空鞍惊马向侧前方加速奔逃淡出
            const horseSide = nextRand() > 0.5 ? 1 : -1;
            const horseAng = Math.atan2(dirY, dirX) + horseSide * (0.58 + nextRand() * 0.24);
            const horseSpd = 6.8;
            fleeingHorses.push({
              x: ko.x,
              y: ko.y,
              vx: Math.cos(horseAng) * horseSpd,
              vy: Math.sin(horseAng) * horseSpd,
              ang: horseAng,
              age: 0,
              life: 0.52,
              coatColor: ko.victimTeam === 'red' ? 0x7c4b2b : 0x5c6878,
              saddleColor: vMutedCol,
              phase0: nextRand() * Math.PI * 2,
            });

            // 同一阵亡骑士替换旧遗迹，落点插下裂盾断矛战旗
            relics = relics.filter((r) => r.victimId !== ko.victimId);
            const waitSec = respawns?.[ko.victimId] ?? RESPAWN_SEC;
            relics.push({
              victimId: ko.victimId,
              team: ko.victimTeam ?? victim?.team,
              teamColor: vTeamCol,
              mutedColor: vMutedCol,
              x: land.x,
              y: land.y,
              lanceX0: ko.x,
              lanceY0: ko.y,
              tiltRad: (dirX >= 0 ? 1 : -1) * (0.24 + nextRand() * 0.14),
              age: 0,
              plantDur: 0.46,
              maxLife: Math.max(2.6, Math.min(12, waitSec + 0.15)),
              fadingOut: false,
              fadeRemain: 0.38,
            });
            if (relics.length > 10) {
              relics.shift();
            }
          }
        }

        // ============== B. 胜者侧演出 ==============
        if (killer && killer.inPlay && killer.id !== ko.victimId) {
          const kTeamCol = teamPaletteColor(ko.sourceTeam ?? killer.team);
          if (kind !== 'rider') {
            // PvE 普通步卒与场景靶物：仅给枪尖短促微闪，防刷屏
            activateKillerTriumph(killer.id, 0, kTeamCol);
          } else {
            const streak = Math.max(1, ko.killerStreak || killer.killStreak || 1);
            const tier: 1 | 2 | 3 =
              ko.bountyShutdown || streak >= 3 ? 3 : streak === 2 ? 2 : 1;
            const strandCount = tier;
            const midX = (ko.x + killer.x) * 0.5;
            const midY = (ko.y + killer.y) * 0.5;
            const perpX = -dirY;
            const perpY = dirX;
            const span = Math.max(1.6, Math.hypot(killer.x - ko.x, killer.y - ko.y) * 0.32);

            for (let sIdx = 0; sIdx < strandCount; sIdx += 1) {
              const offsetSign =
                strandCount === 1 ? (nextRand() > 0.5 ? 1 : -1) : sIdx === 0 ? 1 : sIdx === 1 ? -1 : 0.25;
              soulStars.push({
                x0: ko.x,
                y0: ko.y,
                ctrlX: midX + perpX * offsetSign * span,
                ctrlY: midY + perpY * offsetSign * span - 0.65,
                targetId: killer.id,
                lastTx: killer.x,
                lastTy: killer.y,
                age: 0,
                life: 0.24 + sIdx * 0.03,
                tier,
                strandIndex: sIdx,
                primaryStrand: sIdx === 0,
                teamColor: kTeamCol,
              });
            }

            if ((ko.bountyGain ?? 0) <= 0 && (ko.bountyShutdown || streak >= 2)) {
              const text = ko.bountyShutdown
                ? '★ 终结扬威!'
                : streak === 2
                  ? '★ 双连破!'
                  : streak === 3
                    ? '★ 三连破!'
                    : '★ 破军无双!';
              tags.push({
                x: killer.x,
                y: killer.y - 0.95,
                text,
                color: tier >= 3 ? 0xffbe0b : 0xffe066,
                scaleMul: tier >= 3 ? 1.3 : 1.18,
              });
            }
          }
        }
      }

      paintAll(balls);
      return tags;
    },

    tick(balls, respawns, dt) {
      const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      const byId = new Map<number, BallBody>();
      for (const b of balls) {
        byId.set(b.id, b);
      }

      flyingRiders = flyingRiders
        .map((f) => ({ ...f, age: f.age + step }))
        .filter((f) => f.age < f.life);

      fleeingHorses = fleeingHorses
        .map((h) => ({
          ...h,
          x: h.x + h.vx * step,
          y: h.y + h.vy * step,
          age: h.age + step,
        }))
        .filter((h) => h.age < h.life);

      trampleShards = trampleShards
        .map((s) => ({
          ...s,
          x: s.x + s.vx * step,
          y: s.y + s.vy * step,
          vx: s.vx * Math.exp(-5.2 * step),
          vy: s.vy * Math.exp(-5.2 * step),
          rot: s.rot + s.spin * step,
          age: s.age + step,
        }))
        .filter((s) => s.age < s.life);

      // 战地遗迹更新：宿主复活即渐隐，或被存活敌骑高速铁蹄一脚踏碎！
      const keptRelics: BattlefieldRelic[] = [];
      for (const r of relics) {
        r.age += step;
        const owner = byId.get(r.victimId);
        const ownerRespawned =
          r.age > 0.2 &&
          ((owner && owner.inPlay) ||
            (respawns !== undefined &&
              owner !== undefined &&
              !owner.inPlay &&
              (respawns[r.victimId] ?? 0) <= 0.05 &&
              r.age > 1.0));
        if (ownerRespawned && !r.fadingOut) {
          r.fadingOut = true;
        }
        if (r.fadingOut) {
          r.fadeRemain -= step;
          if (r.fadeRemain <= 0) {
            continue;
          }
        } else if (r.age >= r.maxLife) {
          continue;
        }

        // 检测敌骑高速铁蹄踏碎（零阻挡，不改战马速度）
        let trampled = false;
        if (r.age >= r.plantDur + 0.12 && !r.fadingOut) {
          for (const rider of balls) {
            if (!rider.inPlay || rider.pveRole || rider.id === r.victimId) {
              continue;
            }
            if (r.team && rider.team === r.team) {
              continue;
            }
            const spd = Math.hypot(rider.vx, rider.vy);
            if (spd < 4.0) {
              continue;
            }
            if (Math.hypot(rider.x - r.x, rider.y - r.y) <= rider.radius + 0.44) {
              shatterRelic(r, Math.atan2(rider.vy, rider.vx));
              trampled = true;
              break;
            }
          }
        }
        if (!trampled) {
          keptRelics.push(r);
        }
      }
      relics = keptRelics;

      // 战意飞星追踪击杀者最新位置，触达瞬间点亮枪尖十字金芒与脚下凯旋金环
      const keptStars: WarSoulStar[] = [];
      for (const s of soulStars) {
        const killer = byId.get(s.targetId);
        if (killer && killer.inPlay) {
          s.lastTx = killer.x;
          s.lastTy = killer.y;
        }
        s.age += step;
        if (s.age >= s.life) {
          if (s.primaryStrand && killer && killer.inPlay) {
            activateKillerTriumph(s.targetId, s.tier, s.teamColor);
          }
          continue;
        }
        keptStars.push(s);
      }
      soulStars = keptStars;

      // 胜者凯旋金环与枪尖残影推进
      const keptTriumphs: KillerTriumph[] = [];
      for (const tr of triumphs) {
        tr.age += step;
        const killer = byId.get(tr.killerId);
        if (tr.age >= tr.life || !killer || !killer.inPlay) {
          continue;
        }
        if (tr.tier >= 2 && step > 0) {
          const dir = resolveSpearDir(killer);
          tr.tipTrail.push({
            x: killer.x + dir.x * SPEAR_TIP_DIST,
            y: killer.y + dir.y * SPEAR_TIP_DIST,
          });
          const maxPts = tr.tier >= 3 ? 7 : 5;
          if (tr.tipTrail.length > maxPts) {
            tr.tipTrail.shift();
          }
        }
        keptTriumphs.push(tr);
      }
      triumphs = keptTriumphs;

      if (
        flyingRiders.length > 0 ||
        fleeingHorses.length > 0 ||
        relics.length > 0 ||
        trampleShards.length > 0 ||
        soulStars.length > 0 ||
        triumphs.length > 0
      ) {
        paintAll(balls);
      } else {
        underGfx.clear();
        overGfx.clear();
      }
    },

    clear() {
      flyingRiders = [];
      fleeingHorses = [];
      relics = [];
      trampleShards = [];
      soulStars = [];
      triumphs = [];
      underGfx.clear();
      overGfx.clear();
    },

    stats() {
      return {
        flyingRiders: flyingRiders.length,
        fleeingHorses: fleeingHorses.length,
        relics: relics.length,
        soulStars: soulStars.length,
        triumphs: triumphs.length,
        trampledShards: trampleShards.length,
      };
    },
  };
}
