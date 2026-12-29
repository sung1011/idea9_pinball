import {
  DAILY_BOUNTY_STAGE_IDS,
  buildDailyBountyBoardView,
  dailyBountyStageById,
  ensureDailyBountyState,
} from '../dailyBounties';
import { CHEST_SLOT_COUNT } from '../rankSystem';
import { bountyEligibilityFor } from './sanitize';
import type { MetaDomainCtx, MetaStore } from './types';

export type BountyDomainOps = Pick<
  MetaStore,
  | 'dailyBountyBoard'
  | 'dailyBounties'
  | 'claimableDailyBountyCount'
  | 'claimDailyBountyStage'
  | 'claimAllDailyBountyStages'
>;

export function createBountyDomainOps(ctx: MetaDomainCtx): BountyDomainOps {
  return {
    dailyBountyBoard(nowMs = Date.now()) {
      const elig = bountyEligibilityFor(ctx.getState().unlockedHeroes, ctx.getState().playedPvpModes, ctx.getState().pveRecords);
      return buildDailyBountyBoardView(ensureDailyBountyState(ctx.getState().dailyBounties, nowMs, elig));
    },
    dailyBounties(nowMs = Date.now()) {
      const elig = bountyEligibilityFor(ctx.getState().unlockedHeroes, ctx.getState().playedPvpModes, ctx.getState().pveRecords);
      return buildDailyBountyBoardView(ensureDailyBountyState(ctx.getState().dailyBounties, nowMs, elig)).quests;
    },
    claimableDailyBountyCount(nowMs = Date.now()) {
      const elig = bountyEligibilityFor(ctx.getState().unlockedHeroes, ctx.getState().playedPvpModes, ctx.getState().pveRecords);
      return buildDailyBountyBoardView(ensureDailyBountyState(ctx.getState().dailyBounties, nowMs, elig))
        .claimableStageCount;
    },
    claimDailyBountyStage(stageId, nowMs = Date.now()) {
      const elig = bountyEligibilityFor(ctx.getState().unlockedHeroes, ctx.getState().playedPvpModes, ctx.getState().pveRecords);
      const curDaily = ensureDailyBountyState(ctx.getState().dailyBounties, nowMs, elig);
      const board = buildDailyBountyBoardView(curDaily);
      const stageView = board.stages.find((s) => s.id === stageId);
      if (!stageView) {
        return {
          ok: false,
          message: '未知的悬赏阶段',
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: ctx.getState().gold,
          waxGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }
      if (stageView.claimed) {
        return {
          ok: false,
          message: `「${stageView.title}」阶段奖励已领取`,
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: ctx.getState().gold,
          waxGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }
      if (!stageView.reached) {
        return {
          ok: false,
          message: `悬赏进度不足（需 ${stageView.threshold} 进度，当前 ${board.points}/${board.maxPoints}）`,
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: ctx.getState().gold,
          waxGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }

      const nextSlots = ctx.getState().chestSlots.map((c) => (c ? { ...c } : null));
      const statusOfSlot = (idx: number): { state: 'empty' | 'sealed' | 'unlocking' | 'ready'; remainSec: number } => {
        const chest = nextSlots[idx];
        if (!chest) {
          return { state: 'empty', remainSec: 0 };
        }
        if (chest.unlockStartedAt === null) {
          return { state: 'sealed', remainSec: chest.durationSec };
        }
        const elapsedMs = Math.max(0, nowMs - chest.unlockStartedAt);
        const totalMs = Math.max(1, chest.durationSec * 1000);
        if (elapsedMs >= totalMs) {
          return { state: 'ready', remainSec: 0 };
        }
        return { state: 'unlocking', remainSec: Math.max(1, Math.ceil((totalMs - elapsedMs) / 1000)) };
      };

      let remainSpeedupSec = Math.max(0, Math.floor(stageView.chestSpeedupSec));
      let speedupAppliedSec = 0;
      const spedUpChestSlots: number[] = [];
      let chestsBecameReady = 0;

      while (remainSpeedupSec > 0) {
        let targetIdx = -1;
        for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
          if (statusOfSlot(i).state === 'unlocking') {
            targetIdx = i;
            break;
          }
        }
        if (targetIdx < 0) {
          for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
            if (statusOfSlot(i).state === 'sealed') {
              targetIdx = i;
              break;
            }
          }
        }
        if (targetIdx < 0) {
          break;
        }
        const stBefore = statusOfSlot(targetIdx);
        const chest = nextSlots[targetIdx]!;
        const consumeSec = Math.min(stBefore.remainSec, remainSpeedupSec);
        const baseStart = chest.unlockStartedAt !== null ? chest.unlockStartedAt : nowMs;
        const nextStart =
          consumeSec >= stBefore.remainSec
            ? Math.max(0, nowMs - chest.durationSec * 1000)
            : Math.max(0, baseStart - consumeSec * 1000);
        nextSlots[targetIdx] = {
          ...chest,
          unlockStartedAt: nextStart,
        };
        speedupAppliedSec += consumeSec;
        remainSpeedupSec -= consumeSec;
        if (!spedUpChestSlots.includes(targetIdx)) {
          spedUpChestSlots.push(targetIdx);
        }
        if (statusOfSlot(targetIdx).state === 'ready') {
          chestsBecameReady += 1;
        } else {
          break;
        }
      }

      const nextClaimed = DAILY_BOUNTY_STAGE_IDS.filter(
        (id) => id === stageView.id || curDaily.claimedStages.includes(id),
      );
      const nextGold = ctx.getState().gold + stageView.goldReward;
      const waxGranted = stageView.waxReward;
      const oatsGranted = stageView.oatReward;
      const catalystsGranted = stageView.catalystReward;
      const stardustGranted = Math.max(12, waxGranted * 10);
      const nextVouchers = ctx.getState().doubleVoucherCount + stageView.doubleVoucher;
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: nextGold,
        reforgeWax: ctx.getState().reforgeWax + waxGranted,
        mountOats: ctx.getState().mountOats + oatsGranted,
        mountCatalysts: ctx.getState().mountCatalysts + catalystsGranted,
        astrolabeStardust: ctx.getState().astrolabeStardust + stardustGranted,
        doubleVoucherCount: nextVouchers,
        chestSlots: nextSlots,
        dailyBounties: {
          ...curDaily,
          claimedStages: nextClaimed,
        },
      });
      if (!ok) {
        return {
          ok: false,
          message: ctx.getStatusMessage() || '保存失败',
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: ctx.getState().gold,
          waxGranted: 0,
          oatsGranted: 0,
          catalystsGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }
      const rewardParts: string[] = [`+${stageView.goldReward} 金币`];
      if (waxGranted > 0) {
        rewardParts.push(`火漆 +${waxGranted}`);
      }
      if (oatsGranted > 0) {
        rewardParts.push(`燕麦 +${oatsGranted}`);
      }
      if (stardustGranted > 0) {
        rewardParts.push(`星尘 +${stardustGranted}`);
      }
      if (catalystsGranted > 0) {
        rewardParts.push(`星霜灵犀草 +${catalystsGranted}`);
      }
      if (stageView.doubleVoucher > 0) {
        rewardParts.push(`双倍奖杯券 ×${stageView.doubleVoucher}`);
      }
      const mins = Math.max(1, Math.round(stageView.chestSpeedupSec / 60));
      if (spedUpChestSlots.length === 0) {
        rewardParts.push('当前暂无待解锁宝箱');
      } else if (chestsBecameReady > 0 && spedUpChestSlots.length > chestsBecameReady) {
        rewardParts.push(`秒开 ${chestsBecameReady} 箱并顺延加速下 1 箱`);
      } else if (chestsBecameReady > 0) {
        rewardParts.push(`加速完成 ${chestsBecameReady} 个宝箱，可立即开启！`);
      } else {
        rewardParts.push(`宝箱解锁加速 ${mins} 分钟`);
      }
      return {
        ok: true,
        message: `领取 ${stageView.threshold} 进度「${stageView.title}」：${rewardParts.join(' · ')}`,
        claimedStageIds: [stageView.id],
        goldGranted: stageView.goldReward,
        goldAfter: nextGold,
        waxGranted,
        oatsGranted,
        catalystsGranted,
        voucherGranted: stageView.doubleVoucher,
        speedupAppliedSec,
        spedUpChestSlots,
        chestsBecameReady,
      };
    },
    claimAllDailyBountyStages(nowMs = Date.now()) {
      const elig = bountyEligibilityFor(ctx.getState().unlockedHeroes, ctx.getState().playedPvpModes, ctx.getState().pveRecords);
      const curDaily = ensureDailyBountyState(ctx.getState().dailyBounties, nowMs, elig);
      const board = buildDailyBountyBoardView(curDaily);
      const targets = board.stages.filter((s) => s.claimable);
      if (targets.length === 0) {
        return {
          ok: false,
          message: '当前暂无可领取的悬赏阶段奖励',
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: ctx.getState().gold,
          waxGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }

      const totalGold = targets.reduce((acc, s) => acc + s.goldReward, 0);
      const totalWax = targets.reduce((acc, s) => acc + s.waxReward, 0);
      const totalOats = targets.reduce((acc, s) => acc + s.oatReward, 0);
      const totalCatalysts = targets.reduce((acc, s) => acc + s.catalystReward, 0);
      const totalVoucher = targets.reduce((acc, s) => acc + s.doubleVoucher, 0);
      const totalSpeedup = targets.reduce((acc, s) => acc + s.chestSpeedupSec, 0);
      const nextSlots = ctx.getState().chestSlots.map((c) => (c ? { ...c } : null));
      const statusOfSlot = (idx: number): { state: 'empty' | 'sealed' | 'unlocking' | 'ready'; remainSec: number } => {
        const chest = nextSlots[idx];
        if (!chest) {
          return { state: 'empty', remainSec: 0 };
        }
        if (chest.unlockStartedAt === null) {
          return { state: 'sealed', remainSec: chest.durationSec };
        }
        const elapsedMs = Math.max(0, nowMs - chest.unlockStartedAt);
        const totalMs = Math.max(1, chest.durationSec * 1000);
        if (elapsedMs >= totalMs) {
          return { state: 'ready', remainSec: 0 };
        }
        return { state: 'unlocking', remainSec: Math.max(1, Math.ceil((totalMs - elapsedMs) / 1000)) };
      };

      let remainSpeedupSec = Math.max(0, Math.floor(totalSpeedup));
      let speedupAppliedSec = 0;
      const spedUpChestSlots: number[] = [];
      let chestsBecameReady = 0;

      while (remainSpeedupSec > 0) {
        let targetIdx = -1;
        for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
          if (statusOfSlot(i).state === 'unlocking') {
            targetIdx = i;
            break;
          }
        }
        if (targetIdx < 0) {
          for (let i = 0; i < CHEST_SLOT_COUNT; i += 1) {
            if (statusOfSlot(i).state === 'sealed') {
              targetIdx = i;
              break;
            }
          }
        }
        if (targetIdx < 0) {
          break;
        }
        const stBefore = statusOfSlot(targetIdx);
        const chest = nextSlots[targetIdx]!;
        const consumeSec = Math.min(stBefore.remainSec, remainSpeedupSec);
        const baseStart = chest.unlockStartedAt !== null ? chest.unlockStartedAt : nowMs;
        const nextStart =
          consumeSec >= stBefore.remainSec
            ? Math.max(0, nowMs - chest.durationSec * 1000)
            : Math.max(0, baseStart - consumeSec * 1000);
        nextSlots[targetIdx] = {
          ...chest,
          unlockStartedAt: nextStart,
        };
        speedupAppliedSec += consumeSec;
        remainSpeedupSec -= consumeSec;
        if (!spedUpChestSlots.includes(targetIdx)) {
          spedUpChestSlots.push(targetIdx);
        }
        if (statusOfSlot(targetIdx).state === 'ready') {
          chestsBecameReady += 1;
        } else {
          break;
        }
      }

      const claimedIds = targets.map((t) => t.id);
      const nextClaimed = DAILY_BOUNTY_STAGE_IDS.filter(
        (id) => claimedIds.includes(id) || curDaily.claimedStages.includes(id),
      );
      const nextGold = ctx.getState().gold + totalGold;
      const nextVouchers = ctx.getState().doubleVoucherCount + totalVoucher;
      const totalStardust = targets.reduce((sum, t) => sum + Math.max(12, t.waxReward * 10), 0);
      const ok = ctx.persist({
        ...ctx.getState(),
        gold: nextGold,
        reforgeWax: ctx.getState().reforgeWax + totalWax,
        mountOats: ctx.getState().mountOats + totalOats,
        mountCatalysts: ctx.getState().mountCatalysts + totalCatalysts,
        astrolabeStardust: ctx.getState().astrolabeStardust + totalStardust,
        doubleVoucherCount: nextVouchers,
        chestSlots: nextSlots,
        dailyBounties: {
          ...curDaily,
          claimedStages: nextClaimed,
        },
      });
      if (!ok) {
        return {
          ok: false,
          message: ctx.getStatusMessage() || '保存失败',
          claimedStageIds: [],
          goldGranted: 0,
          goldAfter: ctx.getState().gold,
          waxGranted: 0,
          oatsGranted: 0,
          catalystsGranted: 0,
          voucherGranted: 0,
          speedupAppliedSec: 0,
          spedUpChestSlots: [],
          chestsBecameReady: 0,
        };
      }
      const parts: string[] = [`+${totalGold} 金币`];
      if (totalWax > 0) {
        parts.push(`火漆 +${totalWax}`);
      }
      if (totalOats > 0) {
        parts.push(`燕麦 +${totalOats}`);
      }
      if (totalStardust > 0) {
        parts.push(`星尘 +${totalStardust}`);
      }
      if (totalCatalysts > 0) {
        parts.push(`星霜灵犀草 +${totalCatalysts}`);
      }
      if (totalVoucher > 0) {
        parts.push(`双倍奖杯券 ×${totalVoucher}`);
      }
      if (spedUpChestSlots.length === 0) {
        parts.push('当前暂无待解锁宝箱');
      } else if (chestsBecameReady > 0 && spedUpChestSlots.length > chestsBecameReady) {
        parts.push(`秒开 ${chestsBecameReady} 箱并顺延加速下 1 箱`);
      } else if (chestsBecameReady > 0) {
        parts.push(`加速完成 ${chestsBecameReady} 个宝箱！`);
      } else {
        parts.push(`宝箱加速 ${Math.max(1, Math.round(totalSpeedup / 60))} 分钟`);
      }
      const lastStage = dailyBountyStageById(claimedIds[claimedIds.length - 1]!);
      return {
        ok: true,
        message: `一键领取 ${targets.length} 档悬赏奖励（至 ${lastStage.threshold} 进度）：${parts.join(' · ')}`,
        claimedStageIds: claimedIds,
        goldGranted: totalGold,
        goldAfter: nextGold,
        waxGranted: totalWax,
        oatsGranted: totalOats,
        catalystsGranted: totalCatalysts,
        voucherGranted: totalVoucher,
        speedupAppliedSec,
        spedUpChestSlots,
        chestsBecameReady,
      };
    },
  };
}
