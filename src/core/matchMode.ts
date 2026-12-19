export const MATCH_MODE_IDS = [
  'arenaBrawl',
  'royalPolo',
  'fourTeams',
  'controlPoint',
  'bounty8',
  'eightKill',
  'kofDuel',
  'ironRoyale',
  'ironRally',
  'bombTag',
  'royalPinball',
  'ringTilt',
] as const;

export type PvpMatchModeId = (typeof MATCH_MODE_IDS)[number];
export type PveMatchModeId =
  | 'pveCh1'
  | 'pveCh2'
  | 'pveCh3'
  | 'pveCh4'
  | 'pveCh5'
  | 'pveCh6'
  | 'pveCh7'
  | 'pveCh8'
  | 'pveCh9'
  | 'pveCh10'
  | 'pveTutorial';
export type MatchModeId = PvpMatchModeId | PveMatchModeId;

export const DEFAULT_MATCH_MODE: MatchModeId = 'eightKill';

export const MATCH_MODE_LABEL: Record<MatchModeId, string> = {
  arenaBrawl: '破阵擂台',
  eightKill: '八杀',
  controlPoint: '圣坛',
  royalPolo: '皇家马球',
  fourTeams: '四军争霸',
  bounty8: '八骑赏金',
  kofDuel: '三骑车轮擂',
  ironRoyale: '铁骑吃鸡',
  ironRally: '铁蹄狂飙',
  bombTag: '炙弹传劫',
  royalPinball: '圣殿弹珠台',
  ringTilt: '疾驰挑金环',
  pveCh1: '战役·第一章',
  pveCh2: '战役·第二章',
  pveCh3: '战役·第三章',
  pveCh4: '战役·第四章',
  pveCh5: '战役·第五章',
  pveCh6: '战役·第六章',
  pveCh7: '战役·第七章',
  pveCh8: '战役·第八章',
  pveCh9: '战役·第九章',
  pveCh10: '战役·第十章',
  pveTutorial: '新手引导',
};

export function isMatchModeId(value: string): value is PvpMatchModeId {
  return (
    value === 'arenaBrawl' ||
    value === 'eightKill' ||
    value === 'controlPoint' ||
    value === 'royalPolo' ||
    value === 'fourTeams' ||
    value === 'bounty8' ||
    value === 'kofDuel' ||
    value === 'ironRoyale' ||
    value === 'ironRally' ||
    value === 'bombTag' ||
    value === 'royalPinball' ||
    value === 'ringTilt'
  );
}

export function isArenaBrawlMode(mode: MatchModeId): boolean {
  return mode === 'arenaBrawl';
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

export function isKofDuelMode(mode: MatchModeId): boolean {
  return mode === 'kofDuel';
}

export function isIronRoyaleMode(mode: MatchModeId): boolean {
  return mode === 'ironRoyale';
}

export function isIronRallyMode(mode: MatchModeId): boolean {
  return mode === 'ironRally';
}

export function isBombTagMode(mode: MatchModeId): boolean {
  return mode === 'bombTag';
}

export function isRoyalPinballMode(mode: MatchModeId): boolean {
  return mode === 'royalPinball';
}

export function isRingTiltMode(mode: MatchModeId): boolean {
  return mode === 'ringTilt';
}

/** 娱乐玩法（铁蹄狂飙 / 疾驰挑金环 / 圣殿弹珠台）：开放战斗互坑与 3s 快返场，不扣排位荣耀杯、不进排位随机池、完赛照常给金币/宝箱/皇冠/翻牌 */
export function isEntertainmentMode(mode: MatchModeId): boolean {
  return mode === 'ironRally' || mode === 'royalPinball' || mode === 'ringTilt';
}

/** 带台面/彩环专属技能联动钩子的趣味模式（与伤害开关彻底解耦） */
export function hasModeSkillHook(mode: MatchModeId): boolean {
  return mode === 'royalPinball' || mode === 'ringTilt';
}

export function isTutorialMode(mode: MatchModeId): boolean {
  return mode === 'pveTutorial';
}

export function isPveMode(mode: MatchModeId): boolean {
  return (
    mode === 'pveCh1' ||
    mode === 'pveCh2' ||
    mode === 'pveCh3' ||
    mode === 'pveCh4' ||
    mode === 'pveCh5' ||
    mode === 'pveCh6' ||
    mode === 'pveCh7' ||
    mode === 'pveCh8' ||
    mode === 'pveCh9' ||
    mode === 'pveCh10' ||
    mode === 'pveTutorial'
  );
}

/** 大地图玩法（玩家视角 1:1 不缩放、镜头跟随，不可一眼看全图） */
export function isLargeMapMode(mode: MatchModeId): boolean {
  return (
    mode === 'fourTeams' ||
    mode === 'bounty8' ||
    mode === 'ironRoyale' ||
    mode === 'ironRally' ||
    mode === 'pveCh1' ||
    mode === 'pveCh2' ||
    mode === 'pveCh3' ||
    mode === 'pveCh4' ||
    mode === 'pveCh5' ||
    mode === 'pveCh6' ||
    mode === 'pveCh7' ||
    mode === 'pveCh8' ||
    mode === 'pveCh9' ||
    mode === 'pveCh10'
  );
}

export function modeRiderCount(mode: MatchModeId): number {
  if (isPveMode(mode)) {
    return 1;
  }
  if (isKofDuelMode(mode)) {
    return 2;
  }
  if (isRingTiltMode(mode) || isRoyalPinballMode(mode)) {
    return 4;
  }
  if (isBombTagMode(mode)) {
    return 8;
  }
  return isLargeMapMode(mode) ? 8 : 4;
}
