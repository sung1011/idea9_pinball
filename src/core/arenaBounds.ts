import { MAP_HEIGHT, MAP_WIDTH } from './constants';

/** 大地图逻辑尺寸（格）：玩家视口保持 43.45×20 原比例 1:1 不缩放，面积约为经典场 4.44 倍 */
export const LARGE_MAP_WIDTH = 84;
export const LARGE_MAP_HEIGHT = 46;

/** 大地图四象限战术拒马石墩半径与坐标（供绕桩压弯、阻断矛线与借桩回马枪） */
export const LARGE_MAP_POST_RADIUS = 1.15;
export const LARGE_MAP_POSTS = [
  { x: 26, y: 15 },
  { x: 58, y: 15 },
  { x: 26, y: 31 },
  { x: 58, y: 31 },
] as const;

let largeArenaOn = false;

export function setLargeArenaEnabled(enabled: boolean): void {
  largeArenaOn = enabled;
}

export function isLargeArenaEnabled(): boolean {
  return largeArenaOn;
}

export function arenaWidth(): number {
  return largeArenaOn ? LARGE_MAP_WIDTH : MAP_WIDTH;
}

export function arenaHeight(): number {
  return largeArenaOn ? LARGE_MAP_HEIGHT : MAP_HEIGHT;
}

export function arenaCenter(): { x: number; y: number } {
  return {
    x: arenaWidth() / 2,
    y: arenaHeight() / 2,
  };
}
