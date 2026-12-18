import { Container, Graphics, Text } from 'pixi.js';
import type { BallBody } from '../core/ballBody';
import type { BombTagSnapshot } from '../core/bombTagShared';
import { MAP_HEIGHT, MAP_WIDTH } from '../core/constants';

export type BombTagView = {
  under: Container;
  over: Container;
  sync: (snap: BombTagSnapshot | null, balls: readonly BallBody[], dt: number) => void;
  clear: () => void;
};

const TEXT_SCALE = 0.032;

/** 炙弹传劫（热山芋狂飙）专属 Pixi 渲染层：缩圈炙焰边带 + 持弹火药冠与倒计时环 + 甩锅飞弧 + 引爆冲击波。 */
export function createBombTagView(): BombTagView {
  const under = new Container();
  const over = new Container();
  const underGfx = new Graphics();
  const overGfx = new Graphics();
  under.addChild(underGfx);
  over.addChild(overGfx);

  const labelPool: Text[] = [];
  let clock = 0;

  const ensureLabel = (index: number): Text => {
    while (labelPool.length <= index) {
      const t = new Text({
        text: '',
        style: {
          fontFamily: '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
          fontSize: 32,
          fontWeight: '900',
          fill: 0xfff8dc,
          stroke: { color: 0x2b0b04, width: 6 },
          align: 'center',
        },
      });
      t.anchor.set(0.5, 0.5);
      t.scale.set(TEXT_SCALE);
      t.visible = false;
      over.addChild(t);
      labelPool.push(t);
    }
    return labelPool[index]!;
  };

  const hideUnusedLabels = (usedCount: number): void => {
    for (let i = usedCount; i < labelPool.length; i += 1) {
      labelPool[i]!.visible = false;
    }
  };

  return {
    under,
    over,
    sync(snap, balls, dt) {
      underGfx.clear();
      overGfx.clear();
      if (!snap) {
        hideUnusedLabels(0);
        return;
      }
      clock += Math.max(0, dt);

      // 1) 缩圈炙焰边界带（外侧半透炽红灼烧带 + 内侧跳动火线）
      const sr = snap.safeRect;
      if (sr.active) {
        const pulse = 0.5 + 0.5 * Math.sin(clock * 6.5);
        const stripAlpha = 0.22 + pulse * 0.08;
        // 上 / 下 / 左 / 右四条炙焰危区
        if (sr.minY > 0) {
          underGfx.rect(0, 0, MAP_WIDTH, sr.minY);
          underGfx.fill({ color: 0x991b1b, alpha: stripAlpha });
        }
        if (sr.maxY < MAP_HEIGHT) {
          underGfx.rect(0, sr.maxY, MAP_WIDTH, MAP_HEIGHT - sr.maxY);
          underGfx.fill({ color: 0x991b1b, alpha: stripAlpha });
        }
        if (sr.minX > 0) {
          underGfx.rect(0, sr.minY, sr.minX, Math.max(0, sr.maxY - sr.minY));
          underGfx.fill({ color: 0x991b1b, alpha: stripAlpha });
        }
        if (sr.maxX < MAP_WIDTH) {
          underGfx.rect(sr.maxX, sr.minY, MAP_WIDTH - sr.maxX, Math.max(0, sr.maxY - sr.minY));
          underGfx.fill({ color: 0x991b1b, alpha: stripAlpha });
        }
        // 内框炽橙警戒线与角标火星
        const rw = Math.max(0, sr.maxX - sr.minX);
        const rh = Math.max(0, sr.maxY - sr.minY);
        underGfx.roundRect(sr.minX, sr.minY, rw, rh, 1.1);
        underGfx.stroke({ color: 0xff6b1a, width: 0.22, alpha: 0.72 + pulse * 0.22 });
        underGfx.roundRect(sr.minX, sr.minY, rw, rh, 1.1);
        underGfx.stroke({ color: 0xffe066, width: 0.08, alpha: 0.6 + pulse * 0.3 });
      }

      // 2) 甩锅传弹后的 1.15s 免疫护盾光圈（清凉青色，清晰提示不可秒回传）
      for (const ball of balls) {
        const bt = ball.bombTag;
        if (!ball.inPlay || !bt || bt.eliminated) {
          continue;
        }
        if (bt.passImmuneRemain > 0.02) {
          const frac = Math.min(1, bt.passImmuneRemain / 1.15);
          underGfx.circle(ball.x, ball.y, ball.radius + 0.34);
          underGfx.stroke({ color: 0x38bdf8, width: 0.14, alpha: 0.35 + frac * 0.5 });
          underGfx.circle(ball.x, ball.y, ball.radius + 0.16);
          underGfx.fill({ color: 0x7dd3fc, alpha: 0.12 * frac });
        }
      }

      // 3) 持弹者脚下危险脉冲光环 + 头顶火药冠与精准倒计时环
      let labelIdx = 0;
      const byId = new Map(balls.map((b) => [b.id, b]));
      for (const bomb of snap.bombs) {
        const holder = byId.get(bomb.holderId);
        const bx = holder ? holder.x : bomb.x;
        const by = holder ? holder.y : bomb.y;
        const br = holder ? holder.radius : 1.0;
        const frac = bomb.fuseTotal > 0 ? Math.max(0, Math.min(1, bomb.fuseRemain / bomb.fuseTotal)) : 0;
        const freq = bomb.fuseRemain <= 1.5 ? 24 : bomb.urgent ? 13 : 6;
        const beat = 0.5 + 0.5 * Math.sin(clock * freq);

        // 脚下炽热追踪光圈
        const auraR = br + 0.55 + beat * (bomb.urgent ? 0.35 : 0.18);
        underGfx.circle(bx, by, auraR);
        underGfx.fill({
          color: bomb.urgent ? 0xff2a1a : 0xff6b1a,
          alpha: (bomb.urgent ? 0.24 : 0.14) + beat * 0.14,
        });
        underGfx.circle(bx, by, auraR);
        underGfx.stroke({
          color: bomb.urgent ? 0xffe066 : 0xff7b29,
          width: bomb.urgent ? 0.18 : 0.12,
          alpha: 0.65 + beat * 0.32,
        });

        // 临爆前 2.2s 在地面显现爆炸波及预览圈，强化“赶紧散开”压迫感
        if (bomb.fuseRemain <= 2.2) {
          const warnRatio = 1 - bomb.fuseRemain / 2.2;
          underGfx.circle(bx, by, 4.6);
          underGfx.stroke({ color: 0xff3b30, width: 0.09, alpha: 0.22 + warnRatio * 0.45 });
          underGfx.circle(bx, by, 4.6 * warnRatio);
          underGfx.fill({ color: 0xff4500, alpha: 0.08 + warnRatio * 0.1 });
        }

        // 头顶悬浮烈焰火药冠（黑铁球弹 + 金色皇冠尖刺 + 跳动火花引信）
        const crownY = by - br - 0.95 + Math.sin(clock * 8) * 0.08;
        const bombR = bomb.urgent ? 0.48 + beat * 0.09 : 0.42;

        // 外环剩余引信弧线
        const ringR = bombR + 0.26;
        overGfx.circle(bx, crownY, ringR);
        overGfx.stroke({ color: 0x1c0b05, width: 0.16, alpha: 0.72 });
        if (frac > 0.01) {
          const startAng = -Math.PI / 2;
          const endAng = startAng + Math.PI * 2 * frac;
          overGfx.arc(bx, crownY, ringR, startAng, endAng);
          overGfx.stroke({
            color: bomb.urgent ? (beat > 0.5 ? 0xfff08a : 0xff2a1a) : 0xff9f1c,
            width: 0.14,
            alpha: 0.96,
          });
        }

        // 黑铁炙弹主体
        overGfx.circle(bx, crownY, bombR);
        overGfx.fill({ color: bomb.urgent && beat > 0.6 ? 0x7f1d1d : 0x241712, alpha: 0.96 });
        overGfx.stroke({ color: bomb.urgent ? 0xffd43b : 0xf59e0b, width: 0.09, alpha: 0.95 });

        // 顶部皇冠三尖与跳跃火苗
        const fTipY = crownY - bombR - 0.34 - beat * 0.18;
        overGfx.poly([
          bx - 0.28, crownY - bombR + 0.06,
          bx - 0.16, crownY - bombR - 0.22,
          bx, crownY - bombR - 0.04,
          bx + 0.16, crownY - bombR - 0.22,
          bx + 0.28, crownY - bombR + 0.06,
        ]);
        overGfx.fill({ color: 0xffd43b, alpha: 0.96 });
        overGfx.circle(bx, fTipY, 0.18 + beat * 0.09);
        overGfx.fill({ color: 0xff5722, alpha: 0.92 });
        overGfx.circle(bx, fTipY, 0.1);
        overGfx.fill({ color: 0xfff8c2, alpha: 0.98 });

        // 醒目秒数读数
        const txt = ensureLabel(labelIdx++);
        txt.text = bomb.fuseRemain < 3.0 ? bomb.fuseRemain.toFixed(1) : `${Math.ceil(bomb.fuseRemain)}`;
        txt.position.set(bx, crownY - 0.01);
        const popScale = bomb.urgent ? TEXT_SCALE * (1.1 + beat * 0.18) : TEXT_SCALE * 0.95;
        txt.scale.set(popScale);
        txt.style.fill = bomb.urgent ? (beat > 0.5 ? 0xffffff : 0xffe066) : 0xfff5d6;
        txt.visible = true;
      }
      hideUnusedLabels(labelIdx);

      // 4) 甩锅传弹烈焰弧光
      for (const pass of snap.passes) {
        const t = Math.max(0, Math.min(1, pass.remain / Math.max(0.01, pass.life)));
        const midX = (pass.fromX + pass.toX) * 0.5;
        const midY = (pass.fromY + pass.toY) * 0.5 - 1.15;
        const mainCol = pass.clutch ? 0xffe066 : 0xff7b29;
        overGfx.moveTo(pass.fromX, pass.fromY);
        overGfx.quadraticCurveTo(midX, midY, pass.toX, pass.toY);
        overGfx.stroke({ color: mainCol, width: (pass.clutch ? 0.34 : 0.24) * t, alpha: t * 0.95 });
        overGfx.moveTo(pass.fromX, pass.fromY);
        overGfx.quadraticCurveTo(midX, midY, pass.toX, pass.toY);
        overGfx.stroke({ color: 0xffffff, width: 0.1 * t, alpha: t * 0.9 });
        const popR = 0.6 + (1 - t) * (pass.clutch ? 2.1 : 1.4);
        overGfx.circle(pass.toX, pass.toY, popR);
        overGfx.stroke({ color: mainCol, width: 0.16 * t, alpha: t * 0.85 });
      }

      // 5) 引爆淘汰烈焰冲击波
      for (const blast of snap.blasts) {
        const t = Math.max(0, Math.min(1, blast.remain / Math.max(0.01, blast.life)));
        const prog = 1 - t;
        const r = Math.max(0.4, blast.radius * Math.pow(prog, 0.55));
        overGfx.circle(blast.x, blast.y, r);
        overGfx.fill({ color: 0xff4500, alpha: t * 0.28 });
        overGfx.stroke({ color: 0xffd43b, width: 0.35 * t, alpha: t * 0.96 });
        overGfx.circle(blast.x, blast.y, r * 0.58);
        overGfx.fill({ color: 0xfff3b0, alpha: t * 0.42 });
        const rays = 12;
        for (let i = 0; i < rays; i += 1) {
          const ang = (i / rays) * Math.PI * 2 + prog * 0.8;
          const r0 = r * 0.45;
          const r1 = r * 1.12;
          overGfx.moveTo(blast.x + Math.cos(ang) * r0, blast.y + Math.sin(ang) * r0);
          overGfx.lineTo(blast.x + Math.cos(ang) * r1, blast.y + Math.sin(ang) * r1);
          overGfx.stroke({ color: 0xffa94d, width: 0.12 * t, alpha: t * 0.85 });
        }
      }
    },
    clear() {
      underGfx.clear();
      overGfx.clear();
      hideUnusedLabels(0);
    },
  };
}
