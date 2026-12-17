import {
  arenaBrawlBotTuning,
  resolveArenaBrawlTier,
  type ArenaBrawlRookieTier,
} from './arenaBrawl';
import { MAX_HP } from './constants';
import {
  isArenaBrawlMode,
  isControlPointMode,
  isMatchModeId,
  isRoyalPoloMode,
  type MatchModeId,
  type PvpMatchModeId,
} from './matchMode';
import type { BotBehaviorProfile } from './simpleBot';

export type PvpDifficultyTier = ArenaBrawlRookieTier;

export type PvpBotTuning = {
  maxHp: number;
  /** 相对标准 300 血量的比例倍率，供四型英雄底盘按比例缩放（如重装 355 × 0.783 / 轻骑 260 × 0.783） */
  maxHpScale: number;
  damageScale: number;
  speedCapScale: number;
  behavior: BotBehaviorProfile | null;
};

/**
 * 全 PvP 玩法统一首胜保护与难度档位判定：
 * - 练习模式或 PvE 模式：返回 standard（练习不消耗首胜保护，方便按正式强度练手）；
 * - 全部 7 个 PvP 玩法在尚未取得该玩法首胜（wonPvpModes 不含该模式）前，一律启用 rookie 首胜教学爽局保护；
 * - 破阵擂台在取得首胜后，若总奖杯仍在低杯段，继续平滑衔接原有 rookie -> meadow -> oak -> standard 成长梯度；
 * - 其余 6 个 PvP 玩法在取得该玩法首胜后立即恢复 standard 正式段位难度。
 */
export function resolvePvpDifficultyTier(input: {
  mode: MatchModeId;
  practice?: boolean;
  trophies: number;
  wins: number;
  wonPvpModes: readonly PvpMatchModeId[];
}): PvpDifficultyTier {
  if (input.practice || !isMatchModeId(input.mode)) {
    return 'standard';
  }
  if (!input.wonPvpModes.includes(input.mode)) {
    return 'rookie';
  }
  if (isArenaBrawlMode(input.mode)) {
    return resolveArenaBrawlTier({
      mode: input.mode,
      trophies: input.trophies,
      wins: input.wins,
    });
  }
  return 'standard';
}

/**
 * 根据 PvP 玩法、难度档位与阵营角色生成 AI 数值与行为配置：
 * - 敌方 rookie 档：血量 235 / 伤害 0.66x / 极速 0.80x / 技能节奏 2.55x / 关闭残血集火与高赏金围猎，
 *   并按玩法叠加专属目标软化（皇家马球放松守门与抢射、圣坛不主动撞钟与卡位堵截、三骑车轮擂三骑接力全程生效）；
 * - 己方 AI 队友 rookie 档：轻度收手（血量 280 / 伤害 0.70x / 极速 0.92x / 技能节奏 1.75x），稳健配合但不抢戏包办；
 * - standard 档：完全对称标准竞技强度。
 */
export function pvpBotTuning(input: {
  mode: MatchModeId;
  tier: PvpDifficultyTier;
  role: 'ally' | 'enemy';
}): PvpBotTuning {
  if (input.tier === 'standard') {
    return {
      maxHp: MAX_HP,
      maxHpScale: 1,
      damageScale: 1,
      speedCapScale: 1,
      behavior: null,
    };
  }
  const base = arenaBrawlBotTuning(input.tier, input.role);
  const maxHpScale = base.maxHp / MAX_HP;
  if (!base.behavior) {
    return {
      maxHp: base.maxHp,
      maxHpScale,
      damageScale: base.damageScale,
      speedCapScale: base.speedCapScale,
      behavior: null,
    };
  }
  const behavior: BotBehaviorProfile = { ...base.behavior };
  if (input.tier === 'rookie') {
    behavior.focusBounty = false;
    if (input.role === 'enemy') {
      if (isRoyalPoloMode(input.mode)) {
        behavior.poloSoftDefense = true;
      }
      if (isControlPointMode(input.mode)) {
        behavior.altarSoftPlay = true;
      }
    }
  } else if (input.tier === 'meadow' && input.role === 'enemy') {
    behavior.focusBounty = false;
  }
  return {
    maxHp: base.maxHp,
    maxHpScale,
    damageScale: base.damageScale,
    speedCapScale: base.speedCapScale,
    behavior,
  };
}
