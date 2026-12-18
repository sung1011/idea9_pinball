import { Graphics, Texture } from 'pixi.js';
import { createBallBody } from './ballBody';
import { BALL_RADIUS, SPEAR_TIP_DIST } from './constants';
import { HERO_IDS, type HeroId } from '../heroes/heroIds';
import { createBallView } from '../render/ballView';
import { createFieldOverlay } from '../render/fieldOverlay';
import { getHookRiderArt, setHookRiderArt } from '../render/hookRiderArt';
import { HERO_VISUAL_THEMES } from '../render/heroGear';
import { placeMagnetWell, resetMagnetWells } from './magnetWells';
import { placeMirrorWall, resetMirrorWalls } from './mirrorWalls';
import { placeStake, resetStakes } from './ropeStakes';
import { resetTrapZones, setTrapZone } from './trapZones';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function stubTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 8;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 8, 8);
  }
  return Texture.from(canvas);
}

function asColorNum(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value >>> 0;
  }
  if (value && typeof value === 'object' && 'toNumber' in value) {
    const toNumber = (value as { toNumber?: unknown }).toNumber;
    if (typeof toNumber === 'function') {
      const n = (toNumber as () => number).call(value);
      if (typeof n === 'number' && Number.isFinite(n)) {
        return n >>> 0;
      }
    }
  }
  return null;
}

function gfxColors(g: Graphics): number[] {
  const out: number[] = [];
  for (const inst of g.context.instructions) {
    if (inst.action !== 'fill' && inst.action !== 'stroke') {
      continue;
    }
    const style = inst.data?.style as { color?: unknown } | undefined;
    const n = asColorNum(style?.color);
    if (n !== null) {
      out.push(n);
    }
  }
  return out;
}

/** 七英雄俯视剪影差异化 & 中古材质场地特效自检：不改碰撞/枪尖，七英雄盾/冠/枪各异。 */
export function verifyHeroSilhouette(): void {
  assert(HERO_IDS.length === 10, '十英雄剪影：英雄池应为 10');
  const weaponKinds = new Set<string>();
  for (const hero of HERO_IDS) {
    const spec = HERO_VISUAL_THEMES[hero];
    assert(!!spec && spec.id === hero, `十英雄剪影：${hero} 应有视觉配置`);
    weaponKinds.add(spec.weaponKind);
  }
  assert(weaponKinds.size === 10, '十英雄剪影：10 名英雄应拥有 10 种互不相同的武器形态');

  const prevArt = getHookRiderArt();
  try {
    const stub = stubTexture();
    setHookRiderArt({ body: stub, bodyRed: stub, spear: stub });

    const signatures = new Map<HeroId, string>();
    for (const hero of HERO_IDS) {
      const ball = createBallBody({
        x: 10,
        y: 8,
        color: 0xe24a4a,
        team: 'red',
        teamSlot: 1,
        hero,
        facingX: 0,
        facingY: -1,
      });
      const view = createBallView(ball);
      view.sync(ball, { runDt: 0 });
      assert(ball.radius === BALL_RADIUS && SPEAR_TIP_DIST === 2.24, '七英雄剪影：不改碰撞与枪尖距');

      const graphics = view.root.children.filter((c): c is Graphics => c instanceof Graphics);
      // graphics: [0]=mark, [1]=fx, [2]=body, [3]=riderGear, [4]=lanceShaft, [5]=weaponHead, [6]=hpBar, [7]=spear
      assert(graphics.length >= 8, `七英雄剪影：${hero} Graphics 层级应齐备`);
      const body = graphics[2];
      const riderGear = graphics[3];
      const lanceShaft = graphics[4];
      const weaponHead = graphics[5];

      assert(body.getLocalBounds().width < 0.05, `七英雄剪影：${hero} 空闲时状态层 body 应保持净空`);
      assert(riderGear.visible && riderGear.getLocalBounds().width > 0.1, `七英雄剪影：${hero} 盾冠披挂层应可见`);
      assert(lanceShaft.visible && lanceShaft.getLocalBounds().height > 0.8, `七英雄剪影：${hero} 武器长杆应可见`);
      assert(weaponHead.visible && weaponHead.getLocalBounds().height > 0.08, `七英雄剪影：${hero} 专属矛刃构件应可见`);

      const allColors = [
        ...gfxColors(riderGear),
        ...gfxColors(lanceShaft),
        ...gfxColors(weaponHead),
      ];
      const spec = HERO_VISUAL_THEMES[hero];
      assert(
        allColors.includes(spec.primaryColor >>> 0),
        `七英雄剪影：${hero} 应绘制专属主材质色 0x${spec.primaryColor.toString(16)}`,
      );

      const sig = `${allColors.join(',')}|${riderGear.getLocalBounds().width.toFixed(3)}|${weaponHead.getLocalBounds().width.toFixed(3)}`;
      signatures.set(hero, sig);

      // 死亡隐藏不残留
      ball.inPlay = false;
      view.sync(ball);
      assert(!riderGear.visible && !lanceShaft.visible && !weaponHead.visible, `七英雄剪影：${hero} 死亡应隐藏披挂与武器层`);
    }

    const uniqueSigs = new Set(signatures.values());
    assert(uniqueSigs.size === 10, '十英雄剪影：10 名英雄的俯视剪影与配色签名必须两两不同');
  } finally {
    setHookRiderArt(prevArt);
  }

  // 中古材质场地层（磁井 / 困圈 / 索桩 / 镜壁）绘制与清理自检
  try {
    resetMagnetWells();
    resetTrapZones();
    resetStakes();
    resetMirrorWalls();

    placeMagnetWell({ ownerId: 1, ownerTeam: 'red', x: 8, y: 6 });
    setTrapZone({ ownerId: 1, ownerTeam: 'red', x: 12, y: 6, radius: 2.6, remain: 3 });
    placeStake({ id: 2, team: 'blue' }, 15, 8);
    placeMirrorWall({ id: 3, team: 'red' }, 18, 5, 18, 9);

    const overlay = createFieldOverlay();
    const dummy = createBallBody({ x: 5, y: 5, color: 0xe24a4a, team: 'red', hero: 'ring' });
    dummy.fieldRemain = 2;
    overlay.sync([dummy]);

    const fieldGfx = overlay.root.children.find((c): c is Graphics => c instanceof Graphics);
    assert(!!fieldGfx && fieldGfx.context.instructions.length > 25, '中古场地特效：磁井/困圈/索桩/镜壁应绘出丰富材质细节');
  } finally {
    resetMagnetWells();
    resetTrapZones();
    resetStakes();
    resetMirrorWalls();
  }
}
