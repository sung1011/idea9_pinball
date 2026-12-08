import type { BallBody } from '../core/ballBody';
import { LARGE_MAP_HEIGHT, LARGE_MAP_WIDTH } from '../core/arenaBounds';
import { MAP_HEIGHT, MAP_WIDTH } from '../core/constants';
import { isLargeMapMode, type MatchModeId } from '../core/matchMode';
import { ARENA_WALL_MARGIN } from '../ui/stageLayout';
import type { WorldTransform } from './worldTransform';

export type BattleCameraSnapshot = {
  /** 当前镜头对准的世界中心点（经典模式恒为 MAP_WIDTH/2, MAP_HEIGHT/2） */
  camX: number;
  camY: number;
  /** 当前屏幕可见的世界矩形边界（供屏边敌骑来袭预警箭头与小地图取景框使用） */
  viewMinX: number;
  viewMaxX: number;
  viewMinY: number;
  viewMaxY: number;
  /** 叠加镜头平移与震屏后的世界变换（保持 scale 1:1 绝对不缩放！） */
  worldTransform: WorldTransform;
};

export type BattleCamera = {
  reset: (focus?: { x: number; y: number }) => void;
  step: (opts: {
    mode: MatchModeId;
    player: BallBody;
    balls: readonly BallBody[];
    baseTransform: WorldTransform;
    dt: number;
    shakeX?: number;
    shakeY?: number;
  }) => BattleCameraSnapshot;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * 大地图 1:1 原比例跟随镜头：
 * - 玩家视角绝不缩放（transform.scale 与经典模式完全一致），无法一眼看全图；
 * - 随战马冲锋方向施加平滑前瞻偏移（Look-Ahead 最远 +4.4 格），给车头留足迎敌预警视野；
 * - 玩家阵亡等待复活期间平滑切向存活队友或即将降落的复活法阵。
 */
export function createBattleCamera(): BattleCamera {
  let camX = MAP_WIDTH * 0.5;
  let camY = MAP_HEIGHT * 0.5;
  let lookX = 0;
  let lookY = 0;
  let initialized = false;

  const clampToLargeArena = (x: number, y: number): { x: number; y: number } => {
    const pad = ARENA_WALL_MARGIN;
    const minX = MAP_WIDTH * 0.5 - pad;
    const maxX = Math.max(minX, LARGE_MAP_WIDTH - MAP_WIDTH * 0.5 + pad);
    const minY = MAP_HEIGHT * 0.5 - pad;
    const maxY = Math.max(minY, LARGE_MAP_HEIGHT - MAP_HEIGHT * 0.5 + pad);
    return {
      x: clamp(x, minX, maxX),
      y: clamp(y, minY, maxY),
    };
  };

  return {
    reset(focus) {
      lookX = 0;
      lookY = 0;
      if (focus) {
        const c = clampToLargeArena(focus.x, focus.y);
        camX = c.x;
        camY = c.y;
        initialized = true;
      } else {
        initialized = false;
      }
    },
    step({ mode, player, balls, baseTransform, dt, shakeX = 0, shakeY = 0 }) {
      const sx = Number.isFinite(shakeX) ? shakeX : 0;
      const sy = Number.isFinite(shakeY) ? shakeY : 0;

      if (!isLargeMapMode(mode)) {
        camX = MAP_WIDTH * 0.5;
        camY = MAP_HEIGHT * 0.5;
        lookX = 0;
        lookY = 0;
        initialized = false;
        return {
          camX,
          camY,
          viewMinX: 0,
          viewMaxX: MAP_WIDTH,
          viewMinY: 0,
          viewMaxY: MAP_HEIGHT,
          worldTransform: {
            scale: baseTransform.scale,
            offsetX: baseTransform.offsetX + sx * baseTransform.scale,
            offsetY: baseTransform.offsetY + sy * baseTransform.scale,
          },
        };
      }

      let anchorX = player.x;
      let anchorY = player.y;
      let targetLookX = 0;
      let targetLookY = 0;

      if (player.inPlay) {
        // 按马速朝冲锋前方推开镜头前瞻，缓解高速迎面盲区
        targetLookX = clamp(player.vx * 0.52, -4.4, 4.4);
        targetLookY = clamp(player.vy * 0.44, -3.4, 3.4);
      } else {
        const livingAlly = balls.find((b) => b.inPlay && b.id !== player.id && b.team === player.team);
        if (livingAlly) {
          anchorX = livingAlly.x;
          anchorY = livingAlly.y;
        } else {
          anchorX = player.spawnX;
          anchorY = player.spawnY;
        }
      }

      const stepDt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
      if (!initialized || stepDt <= 0) {
        lookX = targetLookX;
        lookY = targetLookY;
        const snapped = clampToLargeArena(anchorX + lookX, anchorY + lookY);
        camX = snapped.x;
        camY = snapped.y;
        initialized = true;
      } else {
        const lookK = 1 - Math.exp(-stepDt * 5.6);
        lookX += (targetLookX - lookX) * lookK;
        lookY += (targetLookY - lookY) * lookK;
        const desired = clampToLargeArena(anchorX + lookX, anchorY + lookY);
        const followK = 1 - Math.exp(-stepDt * 9.5);
        camX += (desired.x - camX) * followK;
        camY += (desired.y - camY) * followK;
      }

      const halfW = MAP_WIDTH * 0.5;
      const halfH = MAP_HEIGHT * 0.5;
      return {
        camX,
        camY,
        viewMinX: camX - halfW,
        viewMaxX: camX + halfW,
        viewMinY: camY - halfH,
        viewMaxY: camY + halfH,
        worldTransform: {
          scale: baseTransform.scale,
          offsetX: baseTransform.offsetX + (halfW - camX + sx) * baseTransform.scale,
          offsetY: baseTransform.offsetY + (halfH - camY + sy) * baseTransform.scale,
        },
      };
    },
  };
}
