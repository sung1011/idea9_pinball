import { Container, Graphics } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import type { CollisionHit } from '../core/collisionDamage';
import type { KnockoutNotice } from '../core/matchSession';
import type { HeroId } from '../heroes/heroIds';
import { skillHitPalette } from './combatHitFx';

export const BATTLE_SCARS = {
  /** 地表持久化战痕环池容量上限（零分配覆盖最老战痕，稳守 60fps） */
  maxScars: 44,
  lanceLifeSec: 7.5,
  craterLifeSec: 11.0,
  koLifeSec: 12.0,
  wallLifeSec: 7.0,
} as const;

type ScarKind = 'lanceGouge' | 'crater' | 'koScorch' | 'wallCrack';

type BattleScar = {
  live: boolean;
  kind: ScarKind;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  radius: number;
  age: number;
  life: number;
  accent: number;
  deep: number;
  seed: number;
};

export type BattleScarsView = {
  root: Container;
  spawnFromHits: (hits: readonly CollisionHit[], balls: readonly BallBody[]) => void;
  spawnFromKnockouts: (notices: readonly KnockoutNotice[]) => void;
  spawnUltCrater: (x: number, y: number, hero: HeroId) => void;
  spawnWallDent: (x: number, y: number, nx?: number, ny?: number) => void;
  tick: (dt: number) => void;
  clear: () => void;
  liveCount: () => number;
};

function makeEmptyScar(): BattleScar {
  return {
    live: false,
    kind: 'lanceGouge',
    x: 0,
    y: 0,
    dirX: 1,
    dirY: 0,
    radius: 0.7,
    age: 0,
    life: 8,
    accent: 0xffc94d,
    deep: 0x3b2614,
    seed: 0,
  };
}

function hash01(n: number): number {
  const v = Math.sin(n * 19.193 + 47.711) * 43758.5453;
  return v - Math.floor(v);
}

function scarAlpha(age: number, life: number): number {
  const t = Math.max(0, Math.min(1, age / Math.max(1e-4, life)));
  if (t < 0.06) {
    return t / 0.06;
  }
  if (t <= 0.55) {
    return 1;
  }
  return Math.max(0, (1 - t) / 0.45);
}

/**
 * 战场持久化轻战痕层（挂载于地板/马蹄尘之上、骑手层 ballsLayer 之下）：
 * - 拼枪破势/重击留下方向性枪尖犁地裂痕（lanceGouge）；
 * - 英雄必杀启动留下带短暂余烬光泽的放射石裂坑（crater）；
 * - 击破终结留下焦黑破甲灼环与暗色碎甲痕（koScorch）；
 * - 高速猛撞边墙留下轻度碎石凹裂（wallCrack）；
 * - 7~12 秒自然淡隐，有界环池 0 GC，无战痕时零重绘零开销。
 */
export function createBattleScarsView(): BattleScarsView {
  const root = new Container();
  root.eventMode = 'none';
  root.interactiveChildren = false;
  const gfx = new Graphics();
  root.addChild(gfx);

  const pool: BattleScar[] = Array.from({ length: BATTLE_SCARS.maxScars }, makeEmptyScar);
  let cursor = 0;
  let seq = 1;
  let dirty = false;

  const alloc = (): BattleScar => {
    for (let i = 0; i < pool.length; i += 1) {
      if (!pool[i].live) {
        return pool[i];
      }
    }
    const slot = pool[cursor % pool.length];
    cursor = (cursor + 1) % pool.length;
    return slot;
  };

  const pushScar = (opts: Omit<BattleScar, 'live' | 'age' | 'seed'>): void => {
    const s = alloc();
    s.live = true;
    s.kind = opts.kind;
    s.x = opts.x;
    s.y = opts.y;
    const len = Math.hypot(opts.dirX, opts.dirY);
    s.dirX = len > 1e-5 ? opts.dirX / len : 1;
    s.dirY = len > 1e-5 ? opts.dirY / len : 0;
    s.radius = opts.radius;
    s.age = 0;
    s.life = opts.life;
    s.accent = opts.accent;
    s.deep = opts.deep;
    s.seed = seq++;
    dirty = true;
  };

  const paintLanceGouge = (g: Graphics, s: BattleScar, a: number): void => {
    const dx = s.dirX;
    const dy = s.dirY;
    const px = -dy;
    const py = dx;
    const len = s.radius * 1.9;
    // 主犁沟 + 两条平行轻划痕
    g.moveTo(s.x - dx * len * 0.45, s.y - dy * len * 0.45)
      .lineTo(s.x + dx * len * 0.55, s.y + dy * len * 0.55)
      .stroke({ color: s.deep, width: 0.14, cap: 'round', alpha: 0.34 * a });
    for (const side of [-1, 1] as const) {
      const off = 0.16 * side;
      const subLen = len * (0.62 + 0.2 * hash01(s.seed + side));
      g.moveTo(s.x - dx * subLen * 0.35 + px * off, s.y - dy * subLen * 0.35 + py * off)
        .lineTo(s.x + dx * subLen * 0.52 + px * off, s.y + dy * subLen * 0.52 + py * off)
        .stroke({ color: 0x2a1a0e, width: 0.065, cap: 'round', alpha: 0.24 * a });
    }
    // 撞击起始小凹坑 + 极短暂余热高光（前 1.4 秒淡出）
    g.circle(s.x, s.y, s.radius * 0.26).fill({ color: 0x26160c, alpha: 0.28 * a });
    if (s.age < 1.4) {
      const ember = (1 - s.age / 1.4) * 0.42;
      g.moveTo(s.x - dx * len * 0.25, s.y - dy * len * 0.25)
        .lineTo(s.x + dx * len * 0.35, s.y + dy * len * 0.35)
        .stroke({ color: s.accent, width: 0.05, cap: 'round', alpha: ember });
    }
  };

  const paintCrater = (g: Graphics, s: BattleScar, a: number): void => {
    // 暗色石裂底晕
    g.circle(s.x, s.y, s.radius * 0.72).fill({ color: 0x21140c, alpha: 0.22 * a });
    g.circle(s.x, s.y, s.radius * 0.36).fill({ color: 0x160d07, alpha: 0.26 * a });
    // 6~7 条折线放射地裂纹
    const rays = 6 + (s.seed % 2);
    const ember = s.age < 2.2 ? (1 - s.age / 2.2) * 0.44 : 0;
    for (let i = 0; i < rays; i += 1) {
      const ang = (Math.PI * 2 * i) / rays + (hash01(s.seed * 7 + i) - 0.5) * 0.42;
      const rMid = s.radius * (0.48 + 0.18 * hash01(s.seed * 13 + i));
      const rEnd = s.radius * (0.95 + 0.35 * hash01(s.seed * 23 + i));
      const bend = (hash01(s.seed * 31 + i) - 0.5) * 0.28;
      const mx = s.x + Math.cos(ang + bend) * rMid;
      const my = s.y + Math.sin(ang + bend) * rMid;
      const ex = s.x + Math.cos(ang) * rEnd;
      const ey = s.y + Math.sin(ang) * rEnd;
      g.moveTo(s.x + Math.cos(ang) * 0.18, s.y + Math.sin(ang) * 0.18)
        .lineTo(mx, my)
        .lineTo(ex, ey)
        .stroke({ color: 0x1d1109, width: 0.085, cap: 'round', alpha: 0.38 * a });
      if (ember > 0.01) {
        g.moveTo(s.x + Math.cos(ang) * 0.18, s.y + Math.sin(ang) * 0.18)
          .lineTo(mx, my)
          .stroke({ color: s.accent, width: 0.045, cap: 'round', alpha: ember });
      }
    }
  };

  const paintKoScorch = (g: Graphics, s: BattleScar, a: number): void => {
    // 焦黑破甲灼环 + 中心焦斑 + 放射焦纹 + 散落碎甲片
    g.circle(s.x, s.y, s.radius * 0.96).fill({ color: 0x1c1009, alpha: 0.24 * a });
    g.circle(s.x, s.y, s.radius * 0.88).stroke({ color: s.deep, width: 0.12, alpha: 0.34 * a });
    g.circle(s.x, s.y, s.radius * 0.48).fill({ color: 0x120905, alpha: 0.3 * a });
    const ember = s.age < 2.6 ? (1 - s.age / 2.6) * 0.45 : 0;
    if (ember > 0.01) {
      g.circle(s.x, s.y, s.radius * 0.7).stroke({ color: s.accent, width: 0.06, alpha: ember });
    }
    for (let i = 0; i < 8; i += 1) {
      const ang = (Math.PI * 2 * i) / 8 + hash01(s.seed * 11 + i) * 0.35;
      const r0 = s.radius * 0.35;
      const r1 = s.radius * (0.98 + 0.35 * hash01(s.seed * 17 + i));
      g.moveTo(s.x + Math.cos(ang) * r0, s.y + Math.sin(ang) * r0)
        .lineTo(s.x + Math.cos(ang) * r1, s.y + Math.sin(ang) * r1)
        .stroke({ color: 0x1f1108, width: 0.07, cap: 'round', alpha: 0.32 * a });
    }
    for (let k = 0; k < 4; k += 1) {
      const ang = hash01(s.seed * 41 + k) * Math.PI * 2;
      const dist = s.radius * (0.52 + 0.55 * hash01(s.seed * 53 + k));
      const sx = s.x + Math.cos(ang) * dist;
      const sy = s.y + Math.sin(ang) * dist;
      g.rect(sx - 0.09, sy - 0.05, 0.18, 0.1).fill({ color: 0x3b2c22, alpha: 0.36 * a });
    }
  };

  const paintWallCrack = (g: Graphics, s: BattleScar, a: number): void => {
    g.circle(s.x, s.y, s.radius * 0.55).fill({ color: 0x2c1e12, alpha: 0.2 * a });
    for (let i = 0; i < 4; i += 1) {
      const ang = Math.atan2(s.dirY, s.dirX) + (i - 1.5) * 0.55 + (hash01(s.seed + i) - 0.5) * 0.2;
      const len = s.radius * (0.7 + 0.4 * hash01(s.seed * 5 + i));
      g.moveTo(s.x, s.y)
        .lineTo(s.x + Math.cos(ang) * len, s.y + Math.sin(ang) * len)
        .stroke({ color: 0x25170d, width: 0.065, cap: 'round', alpha: 0.3 * a });
    }
  };

  const redraw = (): void => {
    gfx.clear();
    let anyLive = false;
    for (let i = 0; i < pool.length; i += 1) {
      const s = pool[i];
      if (!s.live) {
        continue;
      }
      const a = scarAlpha(s.age, s.life);
      if (a <= 0.004) {
        continue;
      }
      anyLive = true;
      if (s.kind === 'lanceGouge') {
        paintLanceGouge(gfx, s, a);
      } else if (s.kind === 'crater') {
        paintCrater(gfx, s, a);
      } else if (s.kind === 'koScorch') {
        paintKoScorch(gfx, s, a);
      } else {
        paintWallCrack(gfx, s, a);
      }
    }
    root.visible = anyLive;
    dirty = false;
  };

  return {
    root,
    spawnFromHits(hits, balls) {
      if (hits.length === 0) {
        return;
      }
      const byId = new Map<number, BallBody>();
      for (const b of balls) {
        byId.set(b.id, b);
      }
      for (const hit of hits) {
        if (hit.damage <= 0 || hit.sourceId === hit.victimId) {
          continue;
        }
        const highImpact = hit.joustResult === 'win' || Boolean(hit.activeRamCrit) || hit.damage >= 22;
        if (!highImpact) {
          continue;
        }
        const victim = byId.get(hit.victimId);
        const source = byId.get(hit.sourceId);
        if (!victim) {
          continue;
        }
        const dx = source ? victim.x - source.x : victim.facingX;
        const dy = source ? victim.y - source.y : victim.facingY;
        const pal = skillHitPalette(source?.hero);
        pushScar({
          kind: hit.damage >= 30 && hit.hitKind === 'skill' ? 'crater' : 'lanceGouge',
          x: victim.x,
          y: victim.y,
          dirX: dx,
          dirY: dy,
          radius: hit.joustResult === 'win' ? 1.05 : hit.activeRamCrit ? 0.92 : 0.78,
          life: hit.damage >= 30 && hit.hitKind === 'skill' ? BATTLE_SCARS.craterLifeSec : BATTLE_SCARS.lanceLifeSec,
          accent: hit.joustResult === 'win' ? 0xffe074 : pal.accent,
          deep: pal.deep,
        });
      }
    },
    spawnFromKnockouts(notices) {
      for (const ko of notices) {
        pushScar({
          kind: 'koScorch',
          x: ko.x,
          y: ko.y,
          dirX: 1,
          dirY: 0,
          radius: ko.bountyShutdown || ko.pitKill ? 1.48 : 1.24,
          life: BATTLE_SCARS.koLifeSec,
          accent: ko.pitKill ? 0xff6b2b : 0xffd166,
          deep: ko.pitKill ? 0x5c1a0a : 0x331c0e,
        });
      }
    },
    spawnUltCrater(x, y, hero) {
      const pal = skillHitPalette(hero);
      pushScar({
        kind: 'crater',
        x,
        y,
        dirX: 1,
        dirY: 0,
        radius: 1.38,
        life: BATTLE_SCARS.craterLifeSec,
        accent: pal.primary,
        deep: pal.deep,
      });
    },
    spawnWallDent(x, y, nx = 1, ny = 0) {
      pushScar({
        kind: 'wallCrack',
        x,
        y,
        dirX: nx,
        dirY: ny,
        radius: 0.72,
        life: BATTLE_SCARS.wallLifeSec,
        accent: 0xc29563,
        deep: 0x362214,
      });
    },
    tick(dt) {
      const step = Math.max(0, Math.min(dt, 0.05));
      let anyLive = false;
      for (let i = 0; i < pool.length; i += 1) {
        const s = pool[i];
        if (!s.live) {
          continue;
        }
        s.age += step;
        if (s.age >= s.life) {
          s.live = false;
          dirty = true;
        } else {
          anyLive = true;
          dirty = true;
        }
      }
      if (dirty) {
        redraw();
      } else if (!anyLive && root.visible) {
        root.visible = false;
      }
    },
    clear() {
      for (let i = 0; i < pool.length; i += 1) {
        pool[i].live = false;
      }
      gfx.clear();
      root.visible = false;
      dirty = false;
    },
    liveCount() {
      let c = 0;
      for (let i = 0; i < pool.length; i += 1) {
        if (pool[i].live) {
          c += 1;
        }
      }
      return c;
    },
  };
}
