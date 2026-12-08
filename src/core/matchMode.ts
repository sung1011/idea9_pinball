export const MATCH_MODE_IDS = ['eightKill', 'controlPoint', 'royalPolo', 'fourTeams', 'bounty8'] as const;

export type MatchModeId = (typeof MATCH_MODE_IDS)[number];

export const DEFAULT_MATCH_MODE: MatchModeId = 'eightKill';

export const MATCH_MODE_LABEL: Record<MatchModeId, string> = {
  eightKill: '八杀',
  controlPoint: '占点',
  royalPolo: '皇家马球',
  fourTeams: '四军争霸',
  bounty8: '八骑赏金',
};

export function isMatchModeId(value: string): value is MatchModeId {
  return (
    value === 'eightKill' ||
    value === 'controlPoint' ||
    value === 'royalPolo' ||
    value === 'fourTeams' ||
    value === 'bounty8'
  );
}

export function isEightKill(mode: MatchModeId): boolean {
  return mode === 'eightKill';
}

export function isControlPointMode(mode: MatchModeId): boolean {
  return mode === 'controlPoint';
}

export function isRoyalPoloMode(mode: MatchModeId): boolean {
  return mode === 'royalPolo';
}

export function isFourTeamsMode(mode: MatchModeId): boolean {
  return mode === 'fourTeams';
}

export function isBounty8Mode(mode: MatchModeId): boolean {
  return mode === 'bounty8';
}

/** 大地图玩法（玩家视角 1:1 不缩放、镜头跟随，不可一眼看全图） */
export function isLargeMapMode(mode: MatchModeId): boolean {
  return mode === 'fourTeams' || mode === 'bounty8';
}

export function modeRiderCount(mode: MatchModeId): number {
  return isLargeMapMode(mode) ? 8 : 4;
}
