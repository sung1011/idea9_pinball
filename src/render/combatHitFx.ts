import { Container, Graphics } from 'pixi.js';
import type { BallBody, TeamId } from '../core/ballBody';
import {
  resolveHitAttackKind,
  spearAimDir,
  type CollisionHit,
  type HitAttackKind,
} from '../core/collisionDamage';
import { BALL_RADIUS } from '../core/constants';
import { teamMetaOf } from '../core/teamMeta';
import type { HeroId } from '../heroes/heroIds';

export type SkillHitPalette = {
  primary: number;
  accent: number;
  deep: number;
};

/** 枪尖普攻受击色板：炽白铁芯 + 锻铁橙金火星 + 飞溅橡木盾屑（纯物理金铁质感） */
export const BASIC_HIT_PALETTE = {
  coreHot: 0xfff9eb,
  sparkGold: 0xffc94d,
  sparkAmber: 0xf06518,
  splinterWood: 0xb07a42,
  outlineDark: 0x361c0b,
} as const;

/** 技能受击专属英雄纹章色板（严禁旧微调青 0x7ee8ff，保持中古秘术/铁木晶石质感） */
export const SKILL_HIT_PALETTES: Record<HeroId, SkillHitPalette> = {
  hook: { primary: 0xd9383a, accent: 0xf7d560, deep: 0x4a1218 },
  ring: { primary: 0x2ec4b6, accent: 0xe6be68, deep: 0x123c40 },
  chain: { primary: 0x38b868, accent: 0xebd06b, deep: 0x143d24 },
  nail: { primary: 0x7a8899, accent: 0xf0ad4e, deep: 0x232930 },
  arc: { primary: 0x56b8f5, accent: 0xf0f8ff, deep: 0x1a365d },
  well: { primary: 0xd97724, accent: 0xfde08d, deep: 0x451a14 },
  mirror: { primary: 0x9ecbff, accent: 0xffffff, deep: 0x243b5e },
  quake: { primary: 0xea7525, accent: 0xffe082, deep: 0x4a1d0a },
  gale: { primary: 0x2dd4bf, accent: 0xe0fdfa, deep: 0x0f3d3e },
  prism: { primary: 0xe879f9, accent: 0xfef08a, deep: 0x3b0764 },
};

const ENV_SKILL_PALETTE: SkillHitPalette = {
  primary: 0xc28e36,
  accent: 0xffe8a3,
  deep: 0x3b2610,
};

export const COMBAT_HIT_FX = {
  maxBursts: 36,
  maxMotes: 180,
  basicLife: 0.29,
  skillBurstLife: 0.42,
  skillDotLife: 0.27,
  dotDamageThreshold: 2.2,
  dotThrottleSec: 0.24,
} as const;

export function skillHitPalette(hero?: HeroId): SkillHitPalette {
  return hero ? SKILL_HIT_PALETTES[hero] : ENV_SKILL_PALETTE;
}

type BurstVariant = 'basic' | 'skillBurst' | 'skillDot' | 'joustClash' | 'knockout';

type ImpactBurst = {
  live: boolean;
  kind: HitAttackKind;
  variant: BurstVariant;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  age: number;
  life: number;
  power: number;
  primary: number;
  accent: number;
  deep: number;
  seed: number;
};

type MoteShape = 'spark' | 'splinter' | 'rune' | 'coin';

type ImpactMote = {
  live: boolean;
  kind: HitAttackKind;
  shape: MoteShape;
  x: number;
  y: number;
  vx: number;
  vy: number;
  swirl: number;
  cx: number;
  cy: number;
  size: number;
  rot: number;
  spin: number;
  age: number;
  life: number;
  color: number;
  stroke: number;
};

export type CombatHitFxView = {
  root: Container;
  spawnFromHits: (hits: readonly CollisionHit[], balls: readonly BallBody[]) => void;
  spawnKnockouts: (
    notices: readonly {
      x: number;
      y: number;
      victimTeam?: TeamId;
      bountyShutdown?: boolean;
      bountyGain?: number;
    }[],
  ) => void;
  tick: (dt: number) => void;
  clear: () => void;
  liveCounts: () => { basic: number; skill: number; motes: number };
};

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function unitOr(dx: number, dy: number, fx = 1, fy = 0): { x: number; y: number } {
  const len = Math.hypot(dx, dy);
  if (len > 1e-6) {
    return { x: dx / len, y: dy / len };
  }
  const flen = Math.hypot(fx, fy);
  if (flen > 1e-6) {
    return { x: fx / flen, y: fy / flen };
  }
  return { x: 1, y: 0 };
}

function hash01(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function makeBurst(): ImpactBurst {
  return {
    live: false,
    kind: 'basic',
    variant: 'basic',
    x: 0,
    y: 0,
    dirX: 1,
    dirY: 0,
    age: 0,
    life: 0.2,
    power: 1,
    primary: BASIC_HIT_PALETTE.sparkGold,
    accent: BASIC_HIT_PALETTE.coreHot,
    deep: BASIC_HIT_PALETTE.outlineDark,
    seed: 0,
  };
}

function makeMote(): ImpactMote {
  return {
    live: false,
    kind: 'basic',
    shape: 'spark',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    swirl: 0,
    cx: 0,
    cy: 0,
    size: 0.1,
    rot: 0,
    spin: 0,
    age: 0,
    life: 0.2,
    color: BASIC_HIT_PALETTE.sparkGold,
    stroke: BASIC_HIT_PALETTE.outlineDark,
  };
}

function drawDiamond(g: Graphics, cx: number, cy: number, rx: number, ry: number, rot: number): void {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  g.moveTo(cx + c * rx, cy + s * rx);
  g.lineTo(cx - s * ry, cy + c * ry);
  g.lineTo(cx - c * rx, cy - s * rx);
  g.lineTo(cx + s * ry, cy - c * ry);
  g.closePath();
}

/** 绘制枪尖普攻受击：单向骑枪穿刺楔芒 + 迎击面偏侧破甲半月震弧 */
function paintBasicBurst(g: Graphics, b: ImpactBurst): void {
  const t = clamp01(b.age / Math.max(1e-6, b.life));
  const ease = 1 - (1 - t) * (1 - t);
  const fade = 1 - t;
  const dx = b.dirX;
  const dy = b.dirY;
  const px = -dy;
  const py = dx;
  const scale = 1.0 + 0.48 * b.power;

  // 1. 迎击侧非对称破甲半月震弧（只包覆受刺一侧，强调物理撞击方向）
  const baseAng = Math.atan2(-dy, -dx);
  const arcR = (0.44 + 0.58 * ease) * scale;
  const span = 0.98 - 0.2 * t;
  const acx = b.x + dx * (0.2 * ease);
  const acy = b.y + dy * (0.2 * ease);
  g.arc(acx, acy, arcR, baseAng - span, baseAng + span);
  g.stroke({
    color: BASIC_HIT_PALETTE.outlineDark,
    width: 0.15 * fade * scale,
    cap: 'round',
    alpha: 0.85 * fade,
  });
  g.arc(acx, acy, arcR, baseAng - span, baseAng + span);
  g.stroke({
    color: BASIC_HIT_PALETTE.sparkAmber,
    width: 0.095 * fade * scale,
    cap: 'round',
    alpha: 0.96 * fade,
  });
  g.arc(acx, acy, arcR * 0.84, baseAng - span * 0.78, baseAng + span * 0.78);
  g.stroke({
    color: BASIC_HIT_PALETTE.sparkGold,
    width: 0.056 * fade * scale,
    cap: 'round',
    alpha: 0.96 * fade,
  });

  // 2. 定向骑枪穿刺矛芒楔（沿刺入方向锐利突进）
  if (t < 0.82) {
    const wt = clamp01(t / 0.82);
    const wFade = 1 - wt;
    const back = (0.42 - 0.18 * wt) * scale;
    const front = (0.68 + 0.54 * wt) * scale;
    const wing = (0.22 * (1 - wt * 0.6)) * scale;

    g.moveTo(b.x + dx * front, b.y + dy * front);
    g.lineTo(b.x + px * wing, b.y + py * wing);
    g.lineTo(b.x - dx * back, b.y - dy * back);
    g.lineTo(b.x - px * wing, b.y - py * wing);
    g.closePath();
    g.fill({ color: BASIC_HIT_PALETTE.sparkGold, alpha: 0.96 * wFade });
    g.stroke({
      color: BASIC_HIT_PALETTE.outlineDark,
      width: 0.045,
      join: 'round',
      alpha: 0.9 * wFade,
    });

    // 内芯炽白矛锋线
    g.moveTo(b.x + dx * (front * 0.9), b.y + dy * (front * 0.9));
    g.lineTo(b.x + px * (wing * 0.48), b.y + py * (wing * 0.48));
    g.lineTo(b.x - dx * (back * 0.55), b.y - dy * (back * 0.55));
    g.lineTo(b.x - px * (wing * 0.48), b.y - py * (wing * 0.48));
    g.closePath();
    g.fill({ color: BASIC_HIT_PALETTE.coreHot, alpha: 0.98 * wFade });
  }

  // 3. 接触点斜向破甲崩铁刺芒
  if (t < 0.65) {
    const sf = 1 - t / 0.65;
    for (const side of [-1, 0, 1] as const) {
      const sx = -dx * (side === 0 ? 0.92 : 0.42) + px * side * 0.88;
      const sy = -dy * (side === 0 ? 0.92 : 0.42) + py * side * 0.88;
      const r0 = 0.1 * scale;
      const r1 = (0.36 + 0.4 * ease) * scale;
      g.moveTo(b.x + sx * r0, b.y + sy * r0);
      g.lineTo(b.x + sx * r1, b.y + sy * r1);
    }
    g.stroke({
      color: BASIC_HIT_PALETTE.coreHot,
      width: 0.056 * scale,
      cap: 'round',
      alpha: 0.94 * sf,
    });
  }
}

/** 绘制英雄技能受击：中心对称纹章十字星芒 + 双层扩散符文法环 + 环绕铭文菱印 */
function paintSkillBurst(g: Graphics, b: ImpactBurst): void {
  const t = clamp01(b.age / Math.max(1e-6, b.life));
  const ease = 1 - Math.pow(1 - t, 2.4);
  const fade = (1 - t) * (1 - t * 0.22);

  if (b.variant === 'skillDot') {
    const r = BALL_RADIUS * (0.84 + 0.42 * ease);
    g.circle(b.x, b.y, r);
    g.stroke({ color: b.deep, width: 0.095, alpha: 0.6 * fade });
    g.circle(b.x, b.y, r);
    g.stroke({ color: b.primary, width: 0.056, alpha: 0.9 * fade });
    for (let i = 0; i < 4; i += 1) {
      const a = b.seed + t * 1.4 + (i / 4) * Math.PI * 2;
      drawDiamond(
        g,
        b.x + Math.cos(a) * r,
        b.y + Math.sin(a) * r,
        0.11 * fade,
        0.065 * fade,
        a,
      );
      g.fill({ color: b.accent, alpha: 0.94 * fade });
      g.stroke({ color: b.deep, width: 0.024, alpha: 0.8 * fade });
    }
    return;
  }

  const heavy = b.power >= 0.7;
  const maxR = BALL_RADIUS * (heavy ? 1.72 : 1.46);
  const ringR = BALL_RADIUS * 0.46 + (maxR - BALL_RADIUS * 0.46) * ease;
  const spin = b.seed + t * 1.2;

  // 1. 底部柔和秘术法阵光晕盘
  g.circle(b.x, b.y, ringR * 0.95);
  g.fill({ color: b.primary, alpha: (heavy ? 0.25 : 0.19) * (1 - t) });

  // 2. 外圈全圆扩散符文法环（双层中古描边）
  g.circle(b.x, b.y, ringR);
  g.stroke({ color: b.deep, width: (heavy ? 0.145 : 0.115) * fade, alpha: 0.88 * fade });
  g.circle(b.x, b.y, ringR);
  g.stroke({ color: b.primary, width: (heavy ? 0.082 : 0.066) * fade, alpha: 0.96 * fade });

  g.circle(b.x, b.y, ringR * 0.76);
  g.stroke({ color: b.accent, width: 0.044 * fade, alpha: 0.84 * fade });

  // 3. 环绕法环旋转的骑士铭文菱片（普通 6 枚，重型/必杀 8 枚）
  const facets = heavy ? 8 : 6;
  for (let i = 0; i < facets; i += 1) {
    const a = spin + (i / facets) * Math.PI * 2;
    const rx = b.x + Math.cos(a) * ringR;
    const ry = b.y + Math.sin(a) * ringR;
    const dLen = (heavy ? 0.2 : 0.165) * (0.55 + 0.45 * fade);
    drawDiamond(g, rx, ry, dLen, dLen * 0.58, a);
    g.fill({ color: i % 2 === 0 ? b.accent : b.primary, alpha: 0.96 * fade });
    g.stroke({ color: b.deep, width: 0.032, join: 'round', alpha: 0.88 * fade });
  }

  // 4. 中心对称四角纹章星芒爆闪（前 72% 寿命绽开）
  if (t < 0.72) {
    const st = clamp01(t / 0.72);
    const sFade = 1 - st;
    const arm = BALL_RADIUS * (0.52 + 0.68 * Math.sin(st * Math.PI * 0.75)) * (heavy ? 1.24 : 1);
    const waist = arm * 0.22 * sFade;
    for (let i = 0; i < 4; i += 1) {
      const a = spin * 0.6 + (i * Math.PI) / 2;
      const len = i % 2 === 0 ? arm : arm * 0.82;
      drawDiamond(g, b.x, b.y, len, waist, a);
      g.fill({ color: b.primary, alpha: 0.92 * sFade });
      g.stroke({ color: b.deep, width: 0.028, alpha: 0.78 * sFade });
      drawDiamond(g, b.x, b.y, len * 0.68, waist * 0.55, a);
      g.fill({ color: b.accent, alpha: 0.98 * sFade });
    }
  }
}

function paintMotes(g: Graphics, motes: readonly ImpactMote[]): void {
  for (const m of motes) {
    if (!m.live) {
      continue;
    }
    const t = clamp01(m.age / Math.max(1e-6, m.life));
    const fade = 1 - t * t;
    if (m.shape === 'spark') {
      // 普攻锻铁火星：沿速度方向拉伸的炽热金属火线
      const spd = Math.hypot(m.vx, m.vy);
      const ux = spd > 1e-5 ? m.vx / spd : Math.cos(m.rot);
      const uy = spd > 1e-5 ? m.vy / spd : Math.sin(m.rot);
      const tail = m.size * (1.8 + 0.26 * spd) * (1 - 0.4 * t);
      g.moveTo(m.x - ux * tail, m.y - uy * tail);
      g.lineTo(m.x + ux * m.size * 0.55, m.y + uy * m.size * 0.55);
      g.stroke({ color: m.stroke, width: m.size * 1.05 * fade, cap: 'round', alpha: 0.78 * fade });
      g.moveTo(m.x - ux * tail * 0.78, m.y - uy * tail * 0.78);
      g.lineTo(m.x + ux * m.size * 0.5, m.y + uy * m.size * 0.5);
      g.stroke({ color: m.color, width: m.size * 0.66 * fade, cap: 'round', alpha: 0.98 * fade });
    } else if (m.shape === 'splinter') {
      // 普攻飞溅橡木盾屑：旋转崩飞的小木片
      const r = m.size * (1 - 0.28 * t);
      drawDiamond(g, m.x, m.y, r * 1.35, r * 0.68, m.rot);
      g.fill({ color: m.color, alpha: 0.95 * fade });
      g.stroke({ color: m.stroke, width: 0.03, join: 'round', alpha: 0.9 * fade });
    } else if (m.shape === 'coin') {
      // 赏金击破飞散鎏金币：随翻转缩放的椭圆金币 + 亮白受光芯
      const r = m.size * (1 - 0.18 * t);
      const flip = 0.42 + 0.58 * Math.abs(Math.cos(m.rot));
      g.ellipse(m.x, m.y, r * flip, r);
      g.fill({ color: m.color, alpha: 0.98 * fade });
      g.stroke({ color: m.stroke, width: 0.036, alpha: 0.94 * fade });
      g.ellipse(m.x - r * 0.14 * flip, m.y - r * 0.18, r * 0.42 * flip, r * 0.44);
      g.fill({ color: 0xfff9db, alpha: 0.85 * fade });
    } else {
      // 技能旋浮符文晶粒：菱形秘术星点
      const r = m.size * (0.8 + 0.36 * Math.sin(t * Math.PI));
      drawDiamond(g, m.x, m.y, r * 1.3, r * 0.78, m.rot);
      g.fill({ color: m.color, alpha: 0.95 * fade });
      g.stroke({ color: m.stroke, width: 0.03, join: 'round', alpha: 0.85 * fade });
    }
  }
}

/**
 * 世界层受击反馈：
 * - 枪尖普攻（basic）：接触边缘定向矛芒穿刺楔 + 迎击面偏侧破甲半月震弧 + 直线锻铁火星与橡木盾屑
 * - 英雄技能（skill）：受击中心对称骑士纹章星芒 + 施法英雄专属色扩散符文法环 + 螺旋升腾菱形晶粒
 */
export function createCombatHitFxView(): CombatHitFxView {
  const root = new Container();
  root.eventMode = 'none';
  const gfx = new Graphics();
  gfx.eventMode = 'none';
  root.addChild(gfx);

  const bursts: ImpactBurst[] = Array.from({ length: COMBAT_HIT_FX.maxBursts }, makeBurst);
  const motes: ImpactMote[] = Array.from({ length: COMBAT_HIT_FX.maxMotes }, makeMote);
  const dotCooldowns = new Map<string, number>();
  let stamp = 1;

  const allocBurst = (): ImpactBurst => {
    for (const b of bursts) {
      if (!b.live) {
        return b;
      }
    }
    let oldest = bursts[0];
    let best = -1;
    for (const b of bursts) {
      const ratio = b.age / Math.max(1e-6, b.life);
      if (ratio > best) {
        best = ratio;
        oldest = b;
      }
    }
    return oldest;
  };

  const allocMote = (): ImpactMote => {
    for (const m of motes) {
      if (!m.live) {
        return m;
      }
    }
    let oldest = motes[0];
    let best = -1;
    for (const m of motes) {
      const ratio = m.age / Math.max(1e-6, m.life);
      if (ratio > best) {
        best = ratio;
        oldest = m;
      }
    }
    return oldest;
  };

  const spawnBasicHit = (victim: BallBody, source: BallBody | undefined, damage: number): void => {
    const spearDir = source ? spearAimDir(source) : { x: 1, y: 0 };
    const dir = source
      ? unitOr(victim.x - source.x, victim.y - source.y, spearDir.x, spearDir.y)
      : spearDir;
    const contactX = victim.x - dir.x * (victim.radius * 0.78);
    const contactY = victim.y - dir.y * (victim.radius * 0.78);
    const power = clamp01((damage - 6) / 22);

    stamp += 1;
    const burst = allocBurst();
    burst.live = true;
    burst.kind = 'basic';
    burst.variant = 'basic';
    burst.x = contactX;
    burst.y = contactY;
    burst.dirX = dir.x;
    burst.dirY = dir.y;
    burst.age = 0;
    burst.life = COMBAT_HIT_FX.basicLife + 0.06 * power;
    burst.power = power;
    burst.primary = BASIC_HIT_PALETTE.sparkGold;
    burst.accent = BASIC_HIT_PALETTE.coreHot;
    burst.deep = BASIC_HIT_PALETTE.outlineDark;
    burst.seed = hash01(stamp) * Math.PI * 2;

    const baseAng = Math.atan2(-dir.y, -dir.x);
    const sparkCount = 7 + Math.round(power * 3);
    for (let i = 0; i < sparkCount; i += 1) {
      stamp += 1;
      const m = allocMote();
      const spread = (hash01(stamp * 3) - 0.5) * 2.2;
      const ang = baseAng + spread;
      const spd = (4.2 + 5.0 * hash01(stamp * 7)) * (0.88 + 0.36 * power);
      m.live = true;
      m.kind = 'basic';
      m.shape = 'spark';
      m.x = contactX + Math.cos(ang) * 0.09;
      m.y = contactY + Math.sin(ang) * 0.09;
      m.vx = Math.cos(ang) * spd;
      m.vy = Math.sin(ang) * spd;
      m.swirl = 0;
      m.cx = contactX;
      m.cy = contactY;
      m.size = 0.13 + 0.065 * hash01(stamp * 11);
      m.rot = ang;
      m.spin = 0;
      m.age = 0;
      m.life = 0.21 + 0.11 * hash01(stamp * 13);
      m.color = i % 3 === 0 ? BASIC_HIT_PALETTE.coreHot : i % 2 === 0 ? BASIC_HIT_PALETTE.sparkGold : BASIC_HIT_PALETTE.sparkAmber;
      m.stroke = BASIC_HIT_PALETTE.outlineDark;
    }

    const splinterCount = 2 + (power >= 0.55 ? 2 : 1);
    for (let i = 0; i < splinterCount; i += 1) {
      stamp += 1;
      const m = allocMote();
      const side = i % 2 === 0 ? 1 : -1;
      const ang = baseAng + side * (0.42 + 0.62 * hash01(stamp * 5));
      const spd = 2.6 + 2.6 * hash01(stamp * 17);
      m.live = true;
      m.kind = 'basic';
      m.shape = 'splinter';
      m.x = contactX;
      m.y = contactY;
      m.vx = Math.cos(ang) * spd;
      m.vy = Math.sin(ang) * spd;
      m.swirl = 0;
      m.cx = contactX;
      m.cy = contactY;
      m.size = 0.125 + 0.045 * power;
      m.rot = hash01(stamp * 19) * Math.PI * 2;
      m.spin = side * (9 + 6 * hash01(stamp * 23));
      m.age = 0;
      m.life = 0.26 + 0.09 * hash01(stamp * 29);
      m.color = BASIC_HIT_PALETTE.splinterWood;
      m.stroke = BASIC_HIT_PALETTE.outlineDark;
    }
  };

  const spawnSkillHit = (
    victim: BallBody,
    source: BallBody | undefined,
    damage: number,
    environment?: boolean,
  ): void => {
    const palette = environment ? ENV_SKILL_PALETTE : skillHitPalette(source?.hero);
    const isDot = damage < COMBAT_HIT_FX.dotDamageThreshold;
    if (isDot) {
      const key = `${victim.id}:${source?.id ?? -1}`;
      if ((dotCooldowns.get(key) ?? 0) > 0) {
        return;
      }
      dotCooldowns.set(key, COMBAT_HIT_FX.dotThrottleSec);
    }

    const power = clamp01((damage - 4) / 28);
    stamp += 1;
    const burst = allocBurst();
    burst.live = true;
    burst.kind = 'skill';
    burst.variant = isDot ? 'skillDot' : 'skillBurst';
    burst.x = victim.x;
    burst.y = victim.y;
    burst.dirX = 0;
    burst.dirY = -1;
    burst.age = 0;
    burst.life = isDot ? COMBAT_HIT_FX.skillDotLife : COMBAT_HIT_FX.skillBurstLife + 0.07 * power;
    burst.power = power;
    burst.primary = palette.primary;
    burst.accent = palette.accent;
    burst.deep = palette.deep;
    burst.seed = hash01(stamp * 31) * Math.PI * 2;

    const moteCount = isDot ? 3 : 6 + Math.round(power * 3);
    for (let i = 0; i < moteCount; i += 1) {
      stamp += 1;
      const m = allocMote();
      const ang = burst.seed + (i / moteCount) * Math.PI * 2;
      const startR = BALL_RADIUS * (isDot ? 0.58 : 0.4 + 0.2 * hash01(stamp * 37));
      const outSpd = isDot ? 1.35 : 2.2 + 1.9 * hash01(stamp * 41);
      m.live = true;
      m.kind = 'skill';
      m.shape = 'rune';
      m.cx = victim.x;
      m.cy = victim.y;
      m.x = victim.x + Math.cos(ang) * startR;
      m.y = victim.y + Math.sin(ang) * startR;
      // 切向螺旋外扩 + 微上浮（区别于普攻直线弹道火星）
      m.vx = Math.cos(ang) * outSpd - Math.sin(ang) * 1.95;
      m.vy = Math.sin(ang) * outSpd + Math.cos(ang) * 1.95 - 0.65;
      m.swirl = 3.8;
      m.size = isDot ? 0.105 : 0.135 + 0.055 * power;
      m.rot = ang + Math.PI / 4;
      m.spin = 4.6;
      m.age = 0;
      m.life = isDot ? 0.25 : 0.34 + 0.1 * hash01(stamp * 43);
      m.color = i % 2 === 0 ? palette.accent : palette.primary;
      m.stroke = palette.deep;
    }
  };

  const paintJoustClash = (g: Graphics, b: ImpactBurst): void => {
    const t = clamp01(b.age / Math.max(1e-6, b.life));
    const fade = 1 - t * t;
    const ease = 1 - Math.pow(1 - t, 3);
    const r = BALL_RADIUS * (0.55 + 1.05 * ease);

    // 双层金白破势交锋圆环
    g.circle(b.x, b.y, r);
    g.stroke({ color: BASIC_HIT_PALETTE.outlineDark, width: 0.14 * fade + 0.02, alpha: 0.72 * fade });
    g.circle(b.x, b.y, r);
    g.stroke({ color: BASIC_HIT_PALETTE.sparkGold, width: 0.085 * fade + 0.015, alpha: 0.96 * fade });

    // 十字金白破势长锋芒
    const arm = BALL_RADIUS * (0.9 + 0.85 * Math.sin(t * Math.PI * 0.65));
    const waist = arm * 0.14 * fade;
    for (let i = 0; i < 4; i += 1) {
      const a = b.seed + (i * Math.PI) / 2;
      drawDiamond(g, b.x, b.y, arm, waist, a);
      g.fill({ color: BASIC_HIT_PALETTE.sparkGold, alpha: 0.94 * fade });
      drawDiamond(g, b.x, b.y, arm * 0.72, waist * 0.55, a);
      g.fill({ color: BASIC_HIT_PALETTE.coreHot, alpha: 0.98 * fade });
    }
  };

  const paintKnockoutBurst = (g: Graphics, b: ImpactBurst): void => {
    const t = clamp01(b.age / Math.max(1e-6, b.life));
    const fade = 1 - t * t;
    const ease = 1 - Math.pow(1 - t, 3);
    const r = BALL_RADIUS * (0.75 + 1.85 * ease);

    // 阵营色破甲冲击波 + 竖直收束光柱
    g.circle(b.x, b.y, r);
    g.stroke({ color: b.deep, width: 0.18 * fade + 0.02, alpha: 0.7 * fade });
    g.circle(b.x, b.y, r);
    g.stroke({ color: b.primary, width: 0.11 * fade + 0.02, alpha: 0.95 * fade });
    g.circle(b.x, b.y, r * 0.64);
    g.stroke({ color: b.accent, width: 0.07 * fade + 0.015, alpha: 0.92 * fade });

    const pillarH = BALL_RADIUS * (1.8 + 1.4 * ease);
    const pillarW = BALL_RADIUS * 0.42 * fade;
    g.roundRect(b.x - pillarW, b.y - pillarH, pillarW * 2, pillarH * 1.15, pillarW);
    g.fill({ color: b.accent, alpha: 0.48 * fade });
    g.roundRect(b.x - pillarW * 0.5, b.y - pillarH * 0.92, pillarW, pillarH * 1.05, pillarW * 0.5);
    g.fill({ color: BASIC_HIT_PALETTE.coreHot, alpha: 0.75 * fade });
  };

  const spawnJoustClash = (victim: BallBody, source: BallBody | undefined): void => {
    const mx = source ? (victim.x + source.x) * 0.5 : victim.x;
    const my = source ? (victim.y + source.y) * 0.5 : victim.y;
    stamp += 1;
    const b = allocBurst();
    b.live = true;
    b.kind = 'basic';
    b.variant = 'joustClash';
    b.x = mx;
    b.y = my;
    b.dirX = 1;
    b.dirY = 0;
    b.age = 0;
    b.life = 0.36;
    b.power = 1;
    b.primary = BASIC_HIT_PALETTE.sparkGold;
    b.accent = BASIC_HIT_PALETTE.coreHot;
    b.deep = BASIC_HIT_PALETTE.outlineDark;
    b.seed = Math.PI / 4;
  };

  const paintAll = (): void => {
    gfx.clear();
    for (const b of bursts) {
      if (!b.live) {
        continue;
      }
      if (b.variant === 'joustClash') {
        paintJoustClash(gfx, b);
      } else if (b.variant === 'knockout') {
        paintKnockoutBurst(gfx, b);
      } else if (b.kind === 'basic') {
        paintBasicBurst(gfx, b);
      } else {
        paintSkillBurst(gfx, b);
      }
    }
    paintMotes(gfx, motes);
  };

  const spawnFromHits = (hits: readonly CollisionHit[], balls: readonly BallBody[]): void => {
    if (hits.length === 0) {
      return;
    }
    const byId = new Map(balls.map((ball) => [ball.id, ball]));
    let dirty = false;
    for (const hit of hits) {
      if (hit.damage <= 0) {
        continue;
      }
      if (!hit.environment && hit.sourceId === hit.victimId) {
        continue;
      }
      const victim = byId.get(hit.victimId);
      if (!victim) {
        continue;
      }
      const source = byId.get(hit.sourceId);
      const kind = resolveHitAttackKind(hit);
      if (kind === 'basic') {
        spawnBasicHit(victim, source, hit.damage);
        if (hit.joustResult === 'win') {
          spawnJoustClash(victim, source);
        }
      } else {
        spawnSkillHit(victim, source, hit.damage, hit.environment);
      }
      dirty = true;
    }
    if (dirty) {
      paintAll();
    }
  };

  const spawnKnockouts = (
    notices: readonly {
      x: number;
      y: number;
      victimTeam?: TeamId;
      bountyShutdown?: boolean;
      bountyGain?: number;
    }[],
  ): void => {
    if (notices.length === 0) {
      return;
    }
    for (const n of notices) {
      stamp += 1;
      const b = allocBurst();
      b.live = true;
      b.kind = 'skill';
      b.variant = 'knockout';
      b.x = n.x;
      b.y = n.y;
      b.dirX = 0;
      b.dirY = -1;
      b.age = 0;
      b.life = n.bountyShutdown ? 0.62 : 0.5;
      b.power = 1;
      b.primary =
        n.victimTeam === 'red'
          ? 0xe24a4a
          : n.victimTeam === 'blue' || !n.victimTeam
            ? 0x3d7cf0
            : teamMetaOf(n.victimTeam).main;
      b.accent = n.bountyShutdown || (n.bountyGain ?? 0) > 0 ? 0xffe066 : 0xfff3c4;
      b.deep = 0x26140a;
      b.seed = hash01(stamp * 47) * Math.PI * 2;

      for (let i = 0; i < 14; i += 1) {
        stamp += 1;
        const m = allocMote();
        const ang = (i / 14) * Math.PI * 2 + hash01(stamp * 53) * 0.25;
        const spd = 3.2 + 4.4 * hash01(stamp * 59);
        m.live = true;
        m.kind = 'basic';
        m.shape = i % 2 === 0 ? 'splinter' : 'spark';
        m.x = n.x + Math.cos(ang) * 0.2;
        m.y = n.y + Math.sin(ang) * 0.2;
        m.vx = Math.cos(ang) * spd;
        m.vy = Math.sin(ang) * spd;
        m.swirl = 0;
        m.cx = n.x;
        m.cy = n.y;
        m.size = 0.16 + 0.07 * hash01(stamp * 61);
        m.rot = ang;
        m.spin = (i % 2 === 0 ? 1 : -1) * 11;
        m.age = 0;
        m.life = 0.36 + 0.14 * hash01(stamp * 67);
        m.color = i % 3 === 0 ? b.accent : i % 2 === 0 ? b.primary : BASIC_HIT_PALETTE.splinterWood;
        m.stroke = BASIC_HIT_PALETTE.outlineDark;
      }

      if ((n.bountyGain ?? 0) > 0) {
        const coins = n.bountyShutdown ? 16 : 10;
        for (let c = 0; c < coins; c += 1) {
          stamp += 1;
          const cm = allocMote();
          const ang = (c / coins) * Math.PI * 2 + hash01(stamp * 71) * 0.35;
          const spd = 2.6 + 4.2 * hash01(stamp * 73);
          cm.live = true;
          cm.kind = 'skill';
          cm.shape = 'coin';
          cm.x = n.x + Math.cos(ang) * 0.26;
          cm.y = n.y + Math.sin(ang) * 0.26;
          cm.vx = Math.cos(ang) * spd;
          cm.vy = Math.sin(ang) * spd - 1.15;
          cm.swirl = 0;
          cm.cx = n.x;
          cm.cy = n.y;
          cm.size = (n.bountyShutdown ? 0.22 : 0.18) + 0.05 * hash01(stamp * 79);
          cm.rot = hash01(stamp * 83) * Math.PI * 2;
          cm.spin = (c % 2 === 0 ? 1 : -1) * 14;
          cm.age = 0;
          cm.life = 0.48 + 0.18 * hash01(stamp * 89);
          cm.color = c % 3 === 0 ? 0xffe97d : 0xffc938;
          cm.stroke = 0x2a1606;
        }
      }
    }
    paintAll();
  };

  const tick = (dt: number): void => {
    const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    for (const [key, remain] of [...dotCooldowns.entries()]) {
      const next = remain - step;
      if (next <= 0) {
        dotCooldowns.delete(key);
      } else {
        dotCooldowns.set(key, next);
      }
    }
    let anyLive = false;
    for (const b of bursts) {
      if (!b.live) {
        continue;
      }
      b.age += step;
      if (b.age >= b.life) {
        b.live = false;
      } else {
        anyLive = true;
      }
    }
    for (const m of motes) {
      if (!m.live) {
        continue;
      }
      m.age += step;
      if (m.age >= m.life) {
        m.live = false;
        continue;
      }
      anyLive = true;
      if (m.swirl !== 0 && step > 0) {
        const dx = m.x - m.cx;
        const dy = m.y - m.cy;
        const len = Math.hypot(dx, dy);
        if (len > 1e-5) {
          m.vx += (-dy / len) * m.swirl * step;
          m.vy += (dx / len) * m.swirl * step;
        }
      }
      m.x += m.vx * step;
      m.y += m.vy * step;
      const damp = m.kind === 'basic' ? Math.exp(-6.8 * step) : Math.exp(-3.4 * step);
      m.vx *= damp;
      m.vy *= damp;
      m.rot += m.spin * step;
    }
    if (anyLive) {
      paintAll();
    } else {
      gfx.clear();
    }
  };

  const clear = (): void => {
    for (const b of bursts) {
      b.live = false;
    }
    for (const m of motes) {
      m.live = false;
    }
    dotCooldowns.clear();
    gfx.clear();
  };

  const liveCounts = (): { basic: number; skill: number; motes: number } => {
    let basic = 0;
    let skill = 0;
    let liveMotes = 0;
    for (const b of bursts) {
      if (!b.live) {
        continue;
      }
      if (b.variant === 'basic') {
        basic += 1;
      } else if (b.variant === 'skillBurst' || b.variant === 'skillDot') {
        skill += 1;
      }
    }
    for (const m of motes) {
      if (m.live) {
        liveMotes += 1;
      }
    }
    return { basic, skill, motes: liveMotes };
  };

  return { root, spawnFromHits, spawnKnockouts, tick, clear, liveCounts };
}
