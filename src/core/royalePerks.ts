import { nextRandom } from './rng';
import type { HeroId } from '../heroes/heroIds';
import type { BallBody } from './ballBody';
import { BALL_RADIUS, SPEAR_TIP_CD } from './constants';

export type RoyalePerkArchetype = 'chariot' | 'spear' | 'arcane' | 'bastion' | 'scheme';
export type RoyalePerkRarity = 'rare' | 'epic' | 'legendary';
export type RoyaleLootTier = 'wood' | 'iron' | 'kill' | 'airdrop';

export type RoyalePerkId =
  // 1. 重骑战车流
  | 'swiftHooves'
  | 'heavyCharger'
  | 'reboundShock'
  | 'unstoppableJuggernaut'
  // 2. 枪尖收割流
  | 'temperedLance'
  | 'barbedBleed'
  | 'bloodHunter'
  | 'thunderLance'
  // 3. 秘术连发流
  | 'runeHaste'
  | 'drumFountain'
  | 'arcaneStride'
  | 'gravityAnchor'
  | 'breakerReset'
  // 4. 圣堂堡垒流
  | 'oathPlate'
  | 'crimsonSigil'
  | 'ironSnare'
  | 'thornMail'
  | 'aegisShield'
  // 5. 荒原奇谋流
  | 'cratePlunder'
  | 'flameWalker'
  | 'twinDestiny';

export type RoyalePerkDef = {
  id: RoyalePerkId;
  name: string;
  shortTag: string;
  archetype: RoyalePerkArchetype;
  archetypeLabel: string;
  rarity: RoyalePerkRarity;
  rarityLabel: string;
  accentColor: string;
  desc: string;
};

export type RoyalePerkState = {
  perks: RoyalePerkId[];
  maxSlots: number;
  crateStacks: number;
  arcaneStrideRemain: number;
  frenzyRemain: number;
  aegisHp: number;
  aegisCooldown: number;
  aegisWasUp: boolean;
  inFireOut: boolean;
  bleedRemain: number;
  bleedDps: number;
  bleedSourceId: number;
  bleedSlowRemain: number;
  snareSlowRemain: number;
  gravityAnchorCd: number;
  reboundShockCd: number;
  pendingCdPercentRefund: number;
};

export const ROYALE_BASE_MAX_SLOTS = 6;
export const ROYALE_TWIN_MAX_SLOTS = 7;
export const ROYALE_CRATE_MAX_STACKS = 6;
export const ROYALE_AEGIS_HP = 80;
export const ROYALE_AEGIS_CD = 12;
export const ROYALE_AEGIS_BURST_RADIUS = 3.6;
export const ROYALE_AEGIS_BURST_DAMAGE = 34;
export const ROYALE_REBOUND_RADIUS = 3.4;
export const ROYALE_REBOUND_DAMAGE = 28;
export const ROYALE_THUNDER_RADIUS = 3.2;
export const ROYALE_THUNDER_DAMAGE = 28;
export const ROYALE_THUNDER_MAX_TARGETS = 2;
export const ROYALE_SNARE_SPEED_MIN = 6.2;
export const ROYALE_SNARE_SLOW_SEC = 1.1;
export const ROYALE_SNARE_BONUS_DMG = 10;
export const ROYALE_ANCHOR_CD = 3.5;
export const ROYALE_ANCHOR_PULL_VEL = 3.6;
export const ROYALE_ANCHOR_GALLOP_STRIP = 0.35;

export const ROYALE_RARITY_LABEL: Record<RoyalePerkRarity, string> = {
  rare: '精良',
  epic: '史诗',
  legendary: '传说',
};

export const ROYALE_ARCHETYPE_LABEL: Record<RoyalePerkArchetype, string> = {
  chariot: '重骑战车',
  spear: '枪尖收割',
  arcane: '秘术连发',
  bastion: '圣堂堡垒',
  scheme: '荒原奇谋',
};

export const ROYALE_PERK_DEFS: readonly RoyalePerkDef[] = [
  // 重骑战车流
  {
    id: 'swiftHooves',
    name: '铁蹄踏风',
    shortTag: '踏风',
    archetype: 'chariot',
    archetypeLabel: '重骑战车',
    rarity: 'rare',
    rarityLabel: '精良',
    accentColor: '#3b82f6',
    desc: '移速上限 +1.3，直道助跑蓄势速率 +35%',
  },
  {
    id: 'heavyCharger',
    name: '重装战驹',
    shortTag: '重驹',
    archetype: 'chariot',
    archetypeLabel: '重骑战车',
    rarity: 'rare',
    rarityLabel: '精良',
    accentColor: '#3b82f6',
    desc: '最大生命 +75，体型与冲击力 +15%，主动撞窗伤害 +25%',
  },
  {
    id: 'reboundShock',
    name: '回马震波',
    shortTag: '回震',
    archetype: 'chariot',
    archetypeLabel: '重骑战车',
    rarity: 'epic',
    rarityLabel: '史诗',
    accentColor: '#9333ea',
    desc: '撞墙或撞石墩折返时迸发 3.4 格 28 伤震波并开 0.45s 主动撞窗',
  },
  {
    id: 'unstoppableJuggernaut',
    name: '无双霸骑',
    shortTag: '霸骑',
    archetype: 'chariot',
    archetypeLabel: '重骑战车',
    rarity: 'legendary',
    rarityLabel: '传说',
    accentColor: '#d97706',
    desc: '满速冲锋时霸体免疫硬控与 30% 减伤，对冲拼枪必触发压制胜出',
  },
  // 枪尖收割流
  {
    id: 'temperedLance',
    name: '淬火精矛',
    shortTag: '精矛',
    archetype: 'spear',
    archetypeLabel: '枪尖收割',
    rarity: 'rare',
    rarityLabel: '精良',
    accentColor: '#3b82f6',
    desc: '枪尖普攻伤害 +25%，枪尖冷却缩短至 1.1 秒',
  },
  {
    id: 'barbedBleed',
    name: '倒钩撕裂',
    shortTag: '撕裂',
    archetype: 'spear',
    archetypeLabel: '枪尖收割',
    rarity: 'rare',
    rarityLabel: '精良',
    accentColor: '#3b82f6',
    desc: '枪尖命中附加 3 秒流血（每秒 8 伤）并减速 18%',
  },
  {
    id: 'bloodHunter',
    name: '猎血追魂',
    shortTag: '猎血',
    archetype: 'spear',
    archetypeLabel: '枪尖收割',
    rarity: 'epic',
    rarityLabel: '史诗',
    accentColor: '#9333ea',
    desc: '对生命 <45% 目标伤害 +38%，枪尖命中残血返还 70% 枪尖冷却',
  },
  {
    id: 'thunderLance',
    name: '雷霆贯枪',
    shortTag: '雷枪',
    archetype: 'spear',
    archetypeLabel: '枪尖收割',
    rarity: 'legendary',
    rarityLabel: '传说',
    accentColor: '#d97706',
    desc: '枪尖长度 +30%，每次普攻命中向 3.2 格内最多 2 敌弹射 28 雷伤',
  },
  // 秘术连发流
  {
    id: 'runeHaste',
    name: '秘纹缩冷',
    shortTag: '缩冷',
    archetype: 'arcane',
    archetypeLabel: '秘术连发',
    rarity: 'rare',
    rarityLabel: '精良',
    accentColor: '#3b82f6',
    desc: '普通 1–4 技能冷却缩减 -22%',
  },
  {
    id: 'drumFountain',
    name: '战鼓涌泉',
    shortTag: '涌泉',
    archetype: 'arcane',
    archetypeLabel: '秘术连发',
    rarity: 'rare',
    rarityLabel: '精良',
    accentColor: '#3b82f6',
    desc: '必杀充能速度 +45%，每次施放普通技能额外获 +8 怒气',
  },
  {
    id: 'arcaneStride',
    name: '秘术疾行',
    shortTag: '疾行',
    archetype: 'arcane',
    archetypeLabel: '秘术连发',
    rarity: 'epic',
    rarityLabel: '史诗',
    accentColor: '#9333ea',
    desc: '全部技能伤害 +26%，施放技能后 1.3 秒移速 +1.6',
  },
  {
    id: 'gravityAnchor',
    name: '重锚锁域',
    shortTag: '重锚',
    archetype: 'arcane',
    archetypeLabel: '秘术连发',
    rarity: 'epic',
    rarityLabel: '史诗',
    accentColor: '#9333ea',
    desc: '技能命中敌骑时将目标向自身回扯并削去 35% 冲锋蓄势（每 3.5 秒触发一次）',
  },
  {
    id: 'breakerReset',
    name: '破阵重置',
    shortTag: '重置',
    archetype: 'arcane',
    archetypeLabel: '秘术连发',
    rarity: 'legendary',
    rarityLabel: '传说',
    accentColor: '#d97706',
    desc: '击破敌骑或击碎宝箱时，普通技能剩余冷却 -55% 并回复 35 怒气',
  },
  // 圣堂堡垒流
  {
    id: 'oathPlate',
    name: '誓约板甲',
    shortTag: '板甲',
    archetype: 'bastion',
    archetypeLabel: '圣堂堡垒',
    rarity: 'rare',
    rarityLabel: '精良',
    accentColor: '#3b82f6',
    desc: '最大生命 +100，所受全部伤害降低 16%',
  },
  {
    id: 'crimsonSigil',
    name: '猩红圣印',
    shortTag: '吸血',
    archetype: 'bastion',
    archetypeLabel: '圣堂堡垒',
    rarity: 'rare',
    rarityLabel: '精良',
    accentColor: '#3b82f6',
    desc: '普攻与技能造成伤害的 22% 转化为自身生命回复',
  },
  {
    id: 'ironSnare',
    name: '铁蒺藜绊',
    shortTag: '蒺藜',
    archetype: 'bastion',
    archetypeLabel: '圣堂堡垒',
    rarity: 'rare',
    rarityLabel: '精良',
    accentColor: '#3b82f6',
    desc: '普攻或技能命中高速敌骑（移速 ≥6.2）额外造成 +10 伤并施加 1.1 秒 35% 断蹄减速',
  },
  {
    id: 'thornMail',
    name: '荆棘铠甲',
    shortTag: '荆棘',
    archetype: 'bastion',
    archetypeLabel: '圣堂堡垒',
    rarity: 'epic',
    rarityLabel: '史诗',
    accentColor: '#9333ea',
    desc: '受枪尖或技能伤害时反弹 32% 伤害并震退近身攻击者',
  },
  {
    id: 'aegisShield',
    name: '不屈圣盾',
    shortTag: '圣盾',
    archetype: 'bastion',
    archetypeLabel: '圣堂堡垒',
    rarity: 'legendary',
    rarityLabel: '传说',
    accentColor: '#d97706',
    desc: '每 12 秒生成 80 圣盾（有盾免减速硬控），碎盾轰出 3.6 格 34 伤冲击波',
  },
  // 荒原奇谋流
  {
    id: 'cratePlunder',
    name: '破箱掠夺',
    shortTag: '掠夺',
    archetype: 'scheme',
    archetypeLabel: '荒原奇谋',
    rarity: 'rare',
    rarityLabel: '精良',
    accentColor: '#3b82f6',
    desc: '对宝箱伤害 ×2.2，每击碎 1 箱永久 +15 生命与 +3% 伤害（上限 6 层）',
  },
  {
    id: 'flameWalker',
    name: '烈焰行者',
    shortTag: '炎行',
    archetype: 'scheme',
    archetypeLabel: '荒原奇谋',
    rarity: 'epic',
    rarityLabel: '史诗',
    accentColor: '#9333ea',
    desc: '处于烈焰毒圈外时灼烧伤害 -65%，且移速额外 +1.4',
  },
  {
    id: 'twinDestiny',
    name: '双玺天命',
    shortTag: '双玺',
    archetype: 'scheme',
    archetypeLabel: '荒原奇谋',
    rarity: 'legendary',
    rarityLabel: '传说',
    accentColor: '#d97706',
    desc: '立刻额外随机获得 2 枚精良词条（突破至 7 槽）且击破回血翻倍至 +120',
  },
];

const PERK_BY_ID = new Map<RoyalePerkId, RoyalePerkDef>(
  ROYALE_PERK_DEFS.map((d) => [d.id, d]),
);

const HERO_ARCHETYPE_PREFS: Record<HeroId, readonly RoyalePerkArchetype[]> = {
  hook: ['spear', 'chariot'],
  ring: ['arcane', 'chariot'],
  chain: ['bastion', 'arcane'],
  nail: ['bastion', 'chariot'],
  arc: ['spear', 'arcane'],
  well: ['arcane', 'scheme'],
  mirror: ['bastion', 'arcane'],
  quake: ['chariot', 'bastion'],
  gale: ['arcane', 'spear'],
  prism: ['arcane', 'scheme'],
};

export function perkDefOf(id: RoyalePerkId): RoyalePerkDef {
  return PERK_BY_ID.get(id) ?? ROYALE_PERK_DEFS[0];
}

export function createRoyalePerkState(): RoyalePerkState {
  return {
    perks: [],
    maxSlots: ROYALE_BASE_MAX_SLOTS,
    crateStacks: 0,
    arcaneStrideRemain: 0,
    frenzyRemain: 0,
    aegisHp: 0,
    aegisCooldown: 0,
    aegisWasUp: false,
    inFireOut: false,
    bleedRemain: 0,
    bleedDps: 0,
    bleedSourceId: -1,
    bleedSlowRemain: 0,
    snareSlowRemain: 0,
    gravityAnchorCd: 0,
    reboundShockCd: 0,
    pendingCdPercentRefund: 0,
  };
}

export function ensureRoyalePerks(ball: BallBody): RoyalePerkState {
  if (!ball.royalePerks) {
    ball.royalePerks = createRoyalePerkState();
  }
  return ball.royalePerks;
}

export function hasRoyalePerk(ball: Pick<BallBody, 'royalePerks'>, id: RoyalePerkId): boolean {
  return Boolean(ball.royalePerks?.perks.includes(id));
}

export function royalePerkCount(ball: Pick<BallBody, 'royalePerks'>): number {
  return ball.royalePerks?.perks.length ?? 0;
}

export function royaleHasLegendary(ball: Pick<BallBody, 'royalePerks'>): boolean {
  const perks = ball.royalePerks?.perks;
  if (!perks || perks.length === 0) {
    return false;
  }
  return perks.some((id) => perkDefOf(id).rarity === 'legendary');
}

export function royaleCanEquipMore(ball: Pick<BallBody, 'royalePerks'>): boolean {
  const st = ball.royalePerks;
  if (!st) {
    return true;
  }
  return st.perks.length < st.maxSlots;
}

/** 装备单枚战利品进化词条并即时刷新属性上限/体型/圣盾；若为双玺天命则自动追加 2 枚未拥有的精良词条。 */
export function grantRoyalePerk(
  ball: BallBody,
  id: RoyalePerkId,
  random: () => number = nextRandom,
): RoyalePerkId[] {
  const st = ensureRoyalePerks(ball);
  if (st.perks.includes(id)) {
    return [];
  }
  st.perks.push(id);
  const added: RoyalePerkId[] = [id];

  if (id === 'heavyCharger') {
    ball.maxHp += 75;
    ball.hp = Math.min(ball.maxHp, ball.hp + 75);
    ball.radius = BALL_RADIUS * 1.15;
  } else if (id === 'oathPlate') {
    ball.maxHp += 100;
    ball.hp = Math.min(ball.maxHp, ball.hp + 100);
  } else if (id === 'aegisShield') {
    st.aegisHp = ROYALE_AEGIS_HP;
    st.aegisCooldown = 0;
    st.aegisWasUp = true;
  } else if (id === 'twinDestiny') {
    st.maxSlots = Math.max(st.maxSlots, ROYALE_TWIN_MAX_SLOTS);
    const rarePool = ROYALE_PERK_DEFS.filter(
      (d) => d.rarity === 'rare' && !st.perks.includes(d.id),
    );
    for (let k = 0; k < 2 && rarePool.length > 0 && st.perks.length < st.maxSlots; k += 1) {
      const idx = Math.floor(Math.max(0, Math.min(0.999999, random())) * rarePool.length);
      const picked = rarePool.splice(idx, 1)[0];
      if (picked) {
        const sub = grantRoyalePerk(ball, picked.id, random);
        added.push(...sub);
      }
    }
  }
  return added;
}

/** 满槽后拾取战利品转化的溢出强化：回血 +75 且获得 6 秒狂暴（+20% 移速与伤害）。 */
export function applyRoyaleOverflowBoost(ball: BallBody): number {
  const st = ensureRoyalePerks(ball);
  st.frenzyRemain = Math.max(st.frenzyRemain, 6.0);
  const before = ball.hp;
  ball.hp = Math.min(ball.maxHp, ball.hp + 75);
  return Math.max(0, ball.hp - before);
}

export function onRoyaleCrateBroken(ball: BallBody): void {
  const st = ball.royalePerks;
  if (!st) {
    return;
  }
  if (st.perks.includes('cratePlunder') && st.crateStacks < ROYALE_CRATE_MAX_STACKS) {
    st.crateStacks += 1;
    ball.maxHp += 15;
    ball.hp = Math.min(ball.maxHp, ball.hp + 15);
  }
  if (st.perks.includes('breakerReset')) {
    st.pendingCdPercentRefund = Math.max(st.pendingCdPercentRefund, 0.55);
    ball.ultEnergy = Math.min(100, ball.ultEnergy + 35);
  }
}

export function onRoyaleSkillCast(ball: BallBody, isUlt: boolean): void {
  const st = ball.royalePerks;
  if (!st) {
    return;
  }
  if (!isUlt && st.perks.includes('drumFountain')) {
    ball.ultEnergy = Math.min(100, ball.ultEnergy + 8);
  }
  if (st.perks.includes('arcaneStride')) {
    st.arcaneStrideRemain = 1.3;
  }
}

function rarityWeightsForTier(tier: RoyaleLootTier): Record<RoyalePerkRarity, number> {
  if (tier === 'airdrop') {
    return { rare: 0, epic: 0, legendary: 1 };
  }
  if (tier === 'iron' || tier === 'kill') {
    return { rare: 0.4, epic: 0.55, legendary: 0.05 };
  }
  return { rare: 0.78, epic: 0.22, legendary: 0 };
}

function pickWeighted<T>(items: readonly { item: T; weight: number }[], random: () => number): T | null {
  let total = 0;
  for (const e of items) {
    if (e.weight > 0) {
      total += e.weight;
    }
  }
  if (total <= 0) {
    return items[0]?.item ?? null;
  }
  let r = Math.max(0, Math.min(0.999999, random())) * total;
  for (const e of items) {
    if (e.weight <= 0) {
      continue;
    }
    r -= e.weight;
    if (r <= 0) {
      return e.item;
    }
  }
  return items[items.length - 1]?.item ?? null;
}

/** 按战利品来源品质抽取 3 张不重复的未拥有进化卡；若同品质不足则顺延补位。 */
export function rollRoyaleDraftOptions(
  ball: Pick<BallBody, 'hero' | 'royalePerks'>,
  tier: RoyaleLootTier,
  random: () => number = nextRandom,
): RoyalePerkDef[] {
  const owned = new Set<RoyalePerkId>(ball.royalePerks?.perks ?? []);
  const available = ROYALE_PERK_DEFS.filter((d) => !owned.has(d.id));
  if (available.length <= 3) {
    return available.slice();
  }
  const prefs = HERO_ARCHETYPE_PREFS[ball.hero] ?? ['chariot', 'spear'];
  const weights = rarityWeightsForTier(tier);
  const chosen: RoyalePerkDef[] = [];
  const chosenIds = new Set<RoyalePerkId>();

  const scoreOf = (d: RoyalePerkDef, relaxRarity: boolean): number => {
    const rw = relaxRarity ? 1 : weights[d.rarity];
    if (rw <= 0) {
      return 0;
    }
    const archBonus = prefs.includes(d.archetype) ? 1.35 : 1.0;
    const sameArchPenalty = chosen.some((c) => c.archetype === d.archetype) ? 0.55 : 1.0;
    return rw * archBonus * sameArchPenalty;
  };

  for (let i = 0; i < 3; i += 1) {
    let candidates = available
      .filter((d) => !chosenIds.has(d.id))
      .map((d) => ({ item: d, weight: scoreOf(d, false) }))
      .filter((e) => e.weight > 0);
    if (candidates.length === 0) {
      candidates = available
        .filter((d) => !chosenIds.has(d.id))
        .map((d) => ({ item: d, weight: scoreOf(d, true) }));
    }
    const picked = pickWeighted(candidates, random);
    if (picked) {
      chosen.push(picked);
      chosenIds.add(picked.id);
    }
  }
  return chosen;
}

/** AI 骑士按英雄偏好与品质自动择优选取进化词条。 */
export function pickBotRoyalePerk(
  ball: Pick<BallBody, 'hero' | 'royalePerks'>,
  options: readonly RoyalePerkDef[],
  random: () => number = nextRandom,
): RoyalePerkDef | null {
  if (options.length === 0) {
    return null;
  }
  const prefs = HERO_ARCHETYPE_PREFS[ball.hero] ?? ['chariot', 'spear'];
  let best = options[0];
  let bestScore = -1;
  for (const opt of options) {
    const rarityScore = opt.rarity === 'legendary' ? 4 : opt.rarity === 'epic' ? 2.4 : 1.2;
    const prefScore = prefs.includes(opt.archetype) ? 1.15 : 0;
    const score = rarityScore + prefScore + random() * 0.5;
    if (score > bestScore) {
      bestScore = score;
      best = opt;
    }
  }
  return best;
}

// ==================== 运行时数值修饰查询（非吃鸡模式均零开销返回默认） ====================

export function royaleIsJuggernautActive(ball: Pick<BallBody, 'royalePerks' | 'gallopCharge'>): boolean {
  return hasRoyalePerk(ball, 'unstoppableJuggernaut') && ball.gallopCharge >= 0.78;
}

export function royaleHasActiveAegis(ball: Pick<BallBody, 'royalePerks'>): boolean {
  return (ball.royalePerks?.aegisHp ?? 0) > 0;
}

export function royaleIsCcImmune(ball: Pick<BallBody, 'royalePerks' | 'gallopCharge'>): boolean {
  return royaleIsJuggernautActive(ball) || royaleHasActiveAegis(ball);
}

export function royaleSpeedCapAdd(ball: Pick<BallBody, 'royalePerks'>): number {
  const st = ball.royalePerks;
  if (!st) {
    return 0;
  }
  let add = 0;
  if (st.perks.includes('swiftHooves')) {
    add += 1.3;
  }
  if (st.arcaneStrideRemain > 0) {
    add += 1.6;
  }
  if (st.inFireOut && st.perks.includes('flameWalker')) {
    add += 1.4;
  }
  if (st.frenzyRemain > 0) {
    add += 1.6;
  }
  return add;
}

export function royaleSpeedSlowMul(ball: Pick<BallBody, 'royalePerks'>): number {
  const st = ball.royalePerks;
  if (!st) {
    return 1;
  }
  if (st.aegisHp > 0) {
    return 1;
  }
  if (st.snareSlowRemain > 0) {
    return 0.65;
  }
  return st.bleedSlowRemain > 0 ? 0.82 : 1;
}

export function royaleAccelMul(ball: Pick<BallBody, 'royalePerks'>): number {
  return hasRoyalePerk(ball, 'swiftHooves') ? 1.35 : 1;
}

export function royaleGlobalOutgoingMul(ball: Pick<BallBody, 'royalePerks'>): number {
  const st = ball.royalePerks;
  if (!st) {
    return 1;
  }
  let mul = 1;
  if (st.crateStacks > 0) {
    mul *= 1 + st.crateStacks * 0.03;
  }
  if (st.frenzyRemain > 0) {
    mul *= 1.2;
  }
  return mul;
}

export function royaleSkillDamageMul(
  source: Pick<BallBody, 'royalePerks'>,
  victim?: Pick<BallBody, 'hp' | 'maxHp'>,
): number {
  const st = source.royalePerks;
  if (!st) {
    return 1;
  }
  let mul = 1;
  if (st.perks.includes('arcaneStride')) {
    mul *= 1.26;
  }
  if (
    victim &&
    victim.maxHp > 0 &&
    victim.hp / victim.maxHp < 0.45 &&
    st.perks.includes('bloodHunter')
  ) {
    mul *= 1.38;
  }
  return mul;
}

export function royaleSpearDamageMul(
  source: Pick<BallBody, 'royalePerks' | 'activeRamRemain'>,
  victim: Pick<BallBody, 'hp' | 'maxHp'>,
): number {
  const st = source.royalePerks;
  if (!st) {
    return 1;
  }
  let mul = 1;
  if (st.perks.includes('temperedLance')) {
    mul *= 1.25;
  }
  if (source.activeRamRemain > 0 && st.perks.includes('heavyCharger')) {
    mul *= 1.25;
  }
  if (victim.maxHp > 0 && victim.hp / victim.maxHp < 0.45 && st.perks.includes('bloodHunter')) {
    mul *= 1.38;
  }
  return mul;
}

export function royaleIncomingDamageMul(
  victim: Pick<BallBody, 'royalePerks' | 'gallopCharge'>,
): number {
  const st = victim.royalePerks;
  if (!st) {
    return 1;
  }
  let mul = 1;
  if (st.perks.includes('oathPlate')) {
    mul *= 0.84;
  }
  if (royaleIsJuggernautActive(victim)) {
    mul *= 0.7;
  }
  return mul;
}

export function royaleSpearRangeMul(source: Pick<BallBody, 'royalePerks'>): number {
  return hasRoyalePerk(source, 'thunderLance') ? 1.3 : 1;
}

export function royaleSpearCdOf(source: Pick<BallBody, 'royalePerks'>): number {
  return hasRoyalePerk(source, 'temperedLance') ? 1.1 : SPEAR_TIP_CD;
}

export function royaleSkillCdRateMul(ball: Pick<BallBody, 'royalePerks'>): number {
  return hasRoyalePerk(ball, 'runeHaste') ? 1.28 : 1;
}

export function royaleUltChargeMul(ball: Pick<BallBody, 'royalePerks'>): number {
  return hasRoyalePerk(ball, 'drumFountain') ? 1.45 : 1;
}

export function royaleCrateDamageMul(ball: Pick<BallBody, 'royalePerks'>): number {
  return hasRoyalePerk(ball, 'cratePlunder') ? 2.2 : 1;
}

export function royaleKnockbackMul(source: Pick<BallBody, 'royalePerks'>): number {
  return hasRoyalePerk(source, 'heavyCharger') ? 1.15 : 1;
}

export function royaleFireBurnMul(ball: Pick<BallBody, 'royalePerks'>): number {
  return hasRoyalePerk(ball, 'flameWalker') ? 0.35 : 1;
}
