import { Container, Graphics } from 'pixi.js';
import type { MountCombatField } from '../core/mountCombat';

export type MountFxView = {
  root: Container;
  sync: (field: MountCombatField, dt: number) => void;
  clear: () => void;
};

/** 局内坐骑血脉地面特技特效层（绘制于草坪之上、骑手之下：踏火灼径、勒马震岳波、霜弧冰环、御风气浪）。 */
export function createMountFxView(): MountFxView {
  const root = new Container();
  root.eventMode = 'none';
  const gfx = new Graphics();
  gfx.eventMode = 'none';
  root.addChild(gfx);
  let phase = 0;

  const sync = (field: MountCombatField, dt: number): void => {
    phase += Number.isFinite(dt) ? Math.max(0, dt) * 6.5 : 0;
    gfx.clear();
    for (const z of field.zones) {
      const life = Math.max(0, Math.min(1, z.remain / Math.max(0.05, z.maxRemain)));
      const inv = 1 - life;
      if (z.kind === 'ember_trail') {
        const pulse = 0.88 + 0.12 * Math.sin(phase + z.id * 1.7);
        const r = z.radius * (0.88 + 0.14 * life) * pulse;
        // 底层灼焦草坪暗晕 + 炽焰内圈 + 火星斑点
        gfx.circle(z.x, z.y, r);
        gfx.fill({ color: 0x3b1808, alpha: 0.24 * life });
        gfx.circle(z.x, z.y, r * 0.84);
        gfx.fill({ color: z.primaryColor, alpha: 0.32 * life });
        gfx.circle(z.x, z.y, r * 0.52);
        gfx.fill({ color: z.secondaryColor, alpha: 0.42 * life });
        gfx.circle(z.x, z.y, r * 0.94);
        gfx.stroke({ color: z.primaryColor, width: 0.055, alpha: 0.65 * life });
        for (let k = 0; k < 4; k += 1) {
          const ang = phase * 0.65 + z.id + (k * Math.PI) / 2;
          const dist = r * (0.42 + 0.35 * ((k + 1) / 4));
          gfx.circle(z.x + Math.cos(ang) * dist, z.y + Math.sin(ang) * dist, 0.075 * life);
          gfx.fill({ color: 0xfff5d6, alpha: 0.85 * life });
        }
      } else if (z.kind === 'iron_shock') {
        const r = z.radius * (0.35 + 0.72 * inv);
        gfx.circle(z.x, z.y, r);
        gfx.fill({ color: z.primaryColor, alpha: 0.14 * life });
        gfx.circle(z.x, z.y, r);
        gfx.stroke({ color: 0x2c1b0e, width: 0.13 * life + 0.03, alpha: 0.45 * life });
        gfx.circle(z.x, z.y, r);
        gfx.stroke({ color: z.primaryColor, width: 0.08 * life + 0.02, alpha: 0.9 * life });
        gfx.circle(z.x, z.y, r * 0.72);
        gfx.stroke({ color: z.secondaryColor, width: 0.045, alpha: 0.65 * life });
      } else if (z.kind === 'frost_ring') {
        const r = z.radius * (0.48 + 0.56 * inv);
        gfx.circle(z.x, z.y, r);
        gfx.fill({ color: z.primaryColor, alpha: 0.16 * life });
        gfx.circle(z.x, z.y, r);
        gfx.stroke({ color: z.primaryColor, width: 0.075 * life + 0.02, alpha: 0.88 * life });
        gfx.circle(z.x, z.y, r * 0.78);
        gfx.stroke({ color: z.secondaryColor, width: 0.04, alpha: 0.72 * life });
        for (let k = 0; k < 6; k += 1) {
          const ang = inv * 1.4 + (k * Math.PI) / 3;
          gfx.circle(z.x + Math.cos(ang) * r, z.y + Math.sin(ang) * r, 0.08 * life);
          gfx.fill({ color: 0xf0f9ff, alpha: 0.9 * life });
        }
      } else {
        // wind_burst
        const r = z.radius * (0.42 + 0.78 * inv);
        gfx.circle(z.x, z.y, r);
        gfx.stroke({ color: z.primaryColor, width: 0.07 * life + 0.02, alpha: 0.85 * life });
        gfx.circle(z.x, z.y, r * 0.68);
        gfx.stroke({ color: z.secondaryColor, width: 0.045, alpha: 0.7 * life });
      }
    }
  };

  const clear = (): void => {
    gfx.clear();
  };

  return { root, sync, clear };
}
