import type { MetaState } from './metaSave';

export type OnboardingStage = 0 | 1 | 2 | 3;

export type OnboardingProfile = {
  /** 0=首战前聚焦 1=初识战备(铁匠铺) 2=进阶马厩与多模式 3=完整老手大厅 */
  stage: OnboardingStage;
  /** 是否在顶部栏展示重铸火漆（首战前余额为 0 时隐藏降噪） */
  showWaxInTopBar: boolean;
  /** 是否在主大厅右侧战备三柱的坐骑槽点亮皇家马厩待办角标（stage >= 2 或已契约坐骑时激活） */
  showPlayMountCard: boolean;
  /** 是否在主大厅展示右侧三柱战备架（stage >= 1 或拥有战具/契约坐骑时展示） */
  showPlayGearRack: boolean;
  /** 玩法抽屉默认是否折叠次级 8 人/娱乐分组以突出首推「破阵擂台」 */
  foldSecondaryModesByDefault: boolean;
  /** 新手阶段提示条（老手 stage=3 时为 null，不占画面） */
  banner: {
    stepTag: string;
    title: string;
    hint: string;
  } | null;
  /** 主按钮标题覆盖（仅首战 stage=0 突出「开始首战」） */
  primaryCtaOverride: string | null;
};

/**
 * 按真实进度分阶段逐步披露大厅系统与货币（P0-3 新手降噪）：
 * - Stage 0（0 局新手）：聚焦 1 颗主按钮「开始首战」+ 破阵擂台，隐藏 0 余额火漆与空战备面板，玩法抽屉默认折叠次级玩法；
 * - Stage 1（完成 1~2 局或已获得战具）：开放战备架与火漆，引导铁匠铺装配；
 * - Stage 2（完成 3~4 局或 ≥ 90 杯或契约坐骑）：开放皇家马厩卡片与全玩法分组；
 * - Stage 3（≥ 5 局 / ≥ 150 杯橡木校场 / 解锁 ≥ 2 骑士）：完全展开老手完整界面，移除引导横条。
 */
export function computeOnboardingProfile(state: MetaState): OnboardingProfile {
  const matches = Math.max(0, (state.wins || 0) + (state.losses || 0) + (state.draws || 0));
  const trophies = Math.max(0, state.trophies || 0);
  const hasGear = state.gearInventory.length > 0;
  const hasBoundHeroMount = Object.values(state.heroMounts ?? {}).some(Boolean);
  const unlockedHeroes = state.unlockedHeroes.length;
  const hasBountyProgress =
    (state.dailyBounties?.claimedStages?.length ?? 0) > 0 ||
    (state.dailyBounties?.quests?.some((q) => q.progress > 0) ?? false);

  let stage: OnboardingStage;
  if (matches >= 5 || trophies >= 150 || unlockedHeroes >= 2) {
    stage = 3;
  } else if (matches >= 3 || trophies >= 90 || hasBoundHeroMount) {
    stage = 2;
  } else if (matches >= 1 || trophies >= 30 || hasGear || hasBountyProgress) {
    stage = 1;
  } else {
    stage = 0;
  }

  if (stage === 0) {
    return {
      stage: 0,
      showWaxInTopBar: false,
      showPlayMountCard: false,
      showPlayGearRack: false,
      foldSecondaryModesByDefault: true,
      banner: {
        stepTag: '启程 1/3',
        title: '完成首场「破阵擂台」',
        hint: '不论胜负皆可开启英雄战役、战具铁匠铺与皇家马球',
      },
      primaryCtaOverride: '开始首战',
    };
  }

  if (stage === 1) {
    return {
      stage: 1,
      showWaxInTopBar: true,
      showPlayMountCard: false,
      showPlayGearRack: true,
      foldSecondaryModesByDefault: true,
      banner: {
        stepTag: '进阶 2/3',
        title: '战备工坊已开启',
        hint: `装配战具或再战 ${Math.max(1, 3 - matches)} 局，解锁皇家马厩与全玩法`,
      },
      primaryCtaOverride: null,
    };
  }

  if (stage === 2) {
    return {
      stage: 2,
      showWaxInTopBar: true,
      showPlayMountCard: true,
      showPlayGearRack: true,
      foldSecondaryModesByDefault: false,
      banner: {
        stepTag: '冲刺 3/3',
        title: '皇家马厩已就绪 · 冲击橡木校场',
        hint: `契约专属战马并再攒 ${Math.max(0, 150 - trophies)} 荣耀杯晋升橡木校场`,
      },
      primaryCtaOverride: null,
    };
  }

  return {
    stage: 3,
    showWaxInTopBar: true,
    showPlayMountCard: true,
    showPlayGearRack: true,
    foldSecondaryModesByDefault: false,
    banner: null,
    primaryCtaOverride: null,
  };
}
