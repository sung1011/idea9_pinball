import { Container, Graphics } from 'pixi.js';

export type ImpactOverlayView = {
  root: Container;
  sync: (
    screenW: number,
    screenH: number,
    flashAlpha: number,
    flashColor: number,
    damageVignetteAlpha: number,
  ) => void;
};

/**
 * 屏边打击情绪反馈层（挂载于 app.stage 顶层，不拦截交互）：
 * - 拼枪破势 / 必杀开启 / 击破终结时在屏边与四角绘制克制的高光冲击帧（绝不洗白视野中央）；
 * - 玩家受重创（≥16 伤害或阵亡）时在四周边缘闪现绯红受击暗角；
 * - 常规平静帧自动隐藏零重绘，零额外 GPU 开销。
 */
export function createImpactOverlay(): ImpactOverlayView {
  const root = new Container();
  root.eventMode = 'none';
  root.interactiveChildren = false;
  root.visible = false;

  const gfx = new Graphics();
  root.addChild(gfx);

  const drawEdgeBands = (
    w: number,
    h: number,
    depth: number,
    color: number,
    alpha: number,
  ): void => {
    if (alpha <= 0.002 || depth <= 1) {
      return;
    }
    const layers = [
      { ratio: 0.34, mul: 1.0 },
      { ratio: 0.68, mul: 0.52 },
      { ratio: 1.0, mul: 0.24 },
    ];
    for (const layer of layers) {
      const d = depth * layer.ratio;
      const a = alpha * layer.mul;
      gfx.rect(0, 0, w, d).fill({ color, alpha: a });
      gfx.rect(0, h - d, w, d).fill({ color, alpha: a });
      gfx.rect(0, d, d, Math.max(0, h - d * 2)).fill({ color, alpha: a });
      gfx.rect(w - d, d, d, Math.max(0, h - d * 2)).fill({ color, alpha: a });
    }
  };

  return {
    root,
    sync(screenW, screenH, flashAlpha, flashColor, damageVignetteAlpha) {
      const hasFlash = flashAlpha > 0.003;
      const hasDamage = damageVignetteAlpha > 0.003;
      if ((!hasFlash && !hasDamage) || screenW <= 1 || screenH <= 1) {
        if (root.visible) {
          root.visible = false;
          gfx.clear();
        }
        return;
      }
      root.visible = true;
      gfx.clear();
      const shortSide = Math.min(screenW, screenH);

      if (hasDamage) {
        drawEdgeBands(screenW, screenH, shortSide * 0.13, 0xdc2626, damageVignetteAlpha * 0.72);
      }

      if (hasFlash) {
        const edgeDepth = shortSide * 0.085;
        drawEdgeBands(screenW, screenH, edgeDepth, flashColor, flashAlpha * 0.68);
        // 极轻内框鎏金高光线与四角动感速度折角
        const pad = Math.max(6, shortSide * 0.014);
        const corner = Math.max(22, shortSide * 0.065);
        gfx
          .rect(pad, pad, Math.max(1, screenW - pad * 2), Math.max(1, screenH - pad * 2))
          .stroke({ width: 2, color: flashColor, alpha: Math.min(0.45, flashAlpha * 1.9) });
        const cAlpha = Math.min(0.55, flashAlpha * 2.2);
        const drawCorner = (cx: number, cy: number, sx: number, sy: number): void => {
          gfx
            .moveTo(cx, cy + sy * corner)
            .lineTo(cx, cy)
            .lineTo(cx + sx * corner, cy)
            .stroke({ width: 3.5, color: flashColor, alpha: cAlpha });
        };
        drawCorner(pad, pad, 1, 1);
        drawCorner(screenW - pad, pad, -1, 1);
        drawCorner(pad, screenH - pad, 1, -1);
        drawCorner(screenW - pad, screenH - pad, -1, -1);
      }
    },
  };
}
