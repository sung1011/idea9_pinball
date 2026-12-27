import { crownChestIconUrl } from '../heroes/heroAvatars';
import {
  GEAR_RARITY_META,
  GEAR_TEMPLATES,
  type OwnedGearItem,
} from '../core/knightGear';
import { CROWN_CHEST_TARGET } from '../core/rankSystem';
import { gearItemSvg, waxSealSvg } from './gearIcons';
import { el, goldCoinSvg, makeImg } from './lobbyIcons';

export type CrownBurstRewardInfo = {
  totalGold: number;
  totalVouchers: number;
  totalWax: number;
  gearsGranted: readonly OwnedGearItem[];
  titlesUnlocked: readonly string[];
};

export type CrownBurstPlayer = {
  play: (info: CrownBurstRewardInfo) => void;
  clear: () => void;
};

/** 皇冠宝箱满 3/3 自动开启全屏撒币+掉落展示动效控制器。 */
export function createCrownBurstPlayer(crownBurstEl: HTMLElement): CrownBurstPlayer {
  let crownBurstTimer = 0;

  const clear = (): void => {
    if (crownBurstTimer) {
      window.clearTimeout(crownBurstTimer);
      crownBurstTimer = 0;
    }
    crownBurstEl.classList.remove('isPlaying');
  };

  const play = (info: CrownBurstRewardInfo): void => {
    if (crownBurstTimer) {
      window.clearTimeout(crownBurstTimer);
      crownBurstTimer = 0;
    }
    crownBurstEl.replaceChildren();
    crownBurstEl.dataset.goldGranted = String(info.totalGold);
    crownBurstEl.dataset.vouchersGranted = String(info.totalVouchers);
    crownBurstEl.dataset.waxGranted = String(info.totalWax);
    crownBurstEl.dataset.gearCount = String(info.gearsGranted.length);

    const backdrop = el('span', 'crownAutoBackdropGlow');
    const sunburst = el('span', 'crownAutoSunburst');
    const coinsField = el('div', 'crownAutoCoinsField');
    const coinCount = 12;
    for (let i = 0; i < coinCount; i += 1) {
      const ang = (i / coinCount) * Math.PI * 2 - Math.PI * 0.5;
      const dist = 88 + (i % 3) * 26;
      const dx = Math.round(Math.cos(ang) * dist);
      const dy = Math.round(Math.sin(ang) * dist * 0.76 - 14);
      const coin = el('span', 'crownAutoFlyCoin');
      coin.style.setProperty('--coin-dx', `${dx}px`);
      coin.style.setProperty('--coin-dy', `${dy}px`);
      coin.style.setProperty('--coin-delay', `${(i % 4) * 45}ms`);
      coin.innerHTML = goldCoinSvg(20);
      coinsField.appendChild(coin);
    }

    const stageCard = el('div', 'crownAutoStageCard');
    const ribbon = el(
      'span',
      'crownAutoRibbon',
      `★ 皇冠宝箱满 ${CROWN_CHEST_TARGET}/${CROWN_CHEST_TARGET} 自动开启 ★`,
    );
    const chestWrap = el('div', 'crownAutoChestWrap');
    chestWrap.appendChild(makeImg(crownChestIconUrl(), 'crownAutoChestImg', '皇冠宝箱开启'));

    const rewardRow = el('div', 'crownAutoRewardRow');
    const bigCoin = el('span', 'crownAutoBigCoin');
    bigCoin.innerHTML = goldCoinSvg(26);
    rewardRow.append(bigCoin, el('strong', 'crownAutoGoldText', `金币 +${info.totalGold}`));
    if (info.totalWax > 0) {
      const waxTag = el('span', 'crownAutoWaxTag');
      waxTag.innerHTML = `${waxSealSvg(16)}<span>火漆 +${info.totalWax}</span>`;
      rewardRow.appendChild(waxTag);
    }

    const topGear = info.gearsGranted[info.gearsGranted.length - 1];
    const bonusParts: string[] = [`双倍奖杯券 +${info.totalVouchers}`];
    if (info.titlesUnlocked.length > 0) {
      bonusParts.push(`新称号「${info.titlesUnlocked.join(' / ')}」`);
    } else if (topGear) {
      bonusParts.push('战具已入铁匠铺军械库');
    } else {
      bonusParts.push('金币已直接入账');
    }
    const subLine = el('span', 'crownAutoBonusSub', bonusParts.join(' · '));

    stageCard.append(ribbon, chestWrap, rewardRow);
    if (topGear) {
      const tpl = GEAR_TEMPLATES[topGear.templateId];
      const rm = GEAR_RARITY_META[topGear.rarity];
      const gearStrip = el('div', `crownAutoGearStrip isRarity-${topGear.rarity}`);
      const gIcon = el('span', 'crownAutoGearIcon');
      gIcon.innerHTML = gearItemSvg(topGear.templateId, topGear.rarity, 28);
      const gText = el('span', 'crownAutoGearText');
      gText.append(
        el('span', `gearRarityBadge isMini isRarity-${topGear.rarity}`, rm.label),
        el('strong', '', tpl.name),
      );
      gearStrip.append(gIcon, gText);
      stageCard.appendChild(gearStrip);
    }
    stageCard.appendChild(subLine);
    crownBurstEl.append(backdrop, sunburst, coinsField, stageCard);

    crownBurstEl.classList.remove('isPlaying');
    void crownBurstEl.offsetWidth;
    crownBurstEl.classList.add('isPlaying');
    crownBurstTimer = window.setTimeout(() => {
      crownBurstEl.classList.remove('isPlaying');
      crownBurstTimer = 0;
    }, 2850);
  };

  return { play, clear };
}
