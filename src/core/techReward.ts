import type { TeamId } from './ballBody';
import { isBounty8Mode, isEightKill, isFourTeamsMode, type MatchModeId } from './matchMode';
import type { MatchWinner } from './matchSession';
import {
  TECH_REWARD_DRAW,
  TECH_REWARD_EIGHT_FIRST,
  TECH_REWARD_EIGHT_REST,
  TECH_REWARD_LOSE,
  TECH_REWARD_WIN,
} from './techIds';

export type MatchRewardInput = {
  mode: MatchModeId;
  winner: MatchWinner;
  playerTeam?: TeamId;
  placement?: number;
  practice?: boolean;
  matchId?: string;
};

export type MatchRewardPlan = {
  amount: number;
  label: string;
  skip: boolean;
  reason: string;
};

/** 沿现有结算胜负/名次发放科技点（大地图四军前2/八骑前3享名次奖励）。 */
export function planMatchTechReward(input: MatchRewardInput): MatchRewardPlan {
  if (input.practice) {
    return { amount: 0, label: '', skip: true, reason: '练习不发训练点' };
  }
  const team: TeamId = input.playerTeam ?? 'red';
  if (isFourTeamsMode(input.mode)) {
    const rank = input.placement ?? (input.winner === team ? 1 : 3);
    if (rank === 1 || input.winner === team) {
      return { amount: TECH_REWARD_WIN, label: '四军夺魁', skip: false, reason: '四军第一' };
    }
    if (rank === 2) {
      return { amount: TECH_REWARD_DRAW, label: '四军次席', skip: false, reason: '四军第二' };
    }
    return { amount: TECH_REWARD_LOSE, label: '四军其余', skip: false, reason: '四军其余' };
  }
  if (isBounty8Mode(input.mode)) {
    const rank = input.placement ?? (input.winner === team ? 1 : 5);
    if (rank === 1 || input.winner === team) {
      return { amount: TECH_REWARD_WIN, label: '赏金魁首', skip: false, reason: '赏金第一' };
    }
    if (rank <= 3) {
      return { amount: TECH_REWARD_DRAW, label: `赏金第${rank}`, skip: false, reason: `赏金第${rank}` };
    }
    return { amount: TECH_REWARD_LOSE, label: `赏金第${rank}`, skip: false, reason: '赏金其余' };
  }
  if (isEightKill(input.mode)) {
    if (input.winner === team) {
      return { amount: TECH_REWARD_EIGHT_FIRST, label: '八杀第一', skip: false, reason: '八杀第一' };
    }
    if (input.winner == null) {
      return { amount: TECH_REWARD_EIGHT_FIRST, label: '八杀并列第一', skip: false, reason: '八杀并列第一' };
    }
    return { amount: TECH_REWARD_EIGHT_REST, label: '八杀其余', skip: false, reason: '八杀其余' };
  }
  if (input.winner === team) {
    return { amount: TECH_REWARD_WIN, label: '胜利', skip: false, reason: '胜利' };
  }
  if (input.winner == null) {
    return { amount: TECH_REWARD_DRAW, label: '平局', skip: false, reason: '平局' };
  }
  return { amount: TECH_REWARD_LOSE, label: '失败', skip: false, reason: '失败' };
}
