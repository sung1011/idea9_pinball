import { HERO_IDS, isHeroId, type HeroId } from '../heroes/heroIds';

export const TECH_SAVE_KEY = 'ks.techSave';
export const TECH_SAVE_VERSION = 1;

/** 全 9 位骑士 × 4 普通技能 = 36 个强化槽 ID（前 12 项与荣耀大道节点一一对应，后 24 项在骑士名册金币解锁）。 */
export const HOOK_TECH_IDS = [
  // 钩刺 (4)
  'hookPull',
  'hookStab',
  'hookShove',
  'hookBrake',
  // 磁环 (4)
  'ringGlow',
  'ringWave',
  'ringSlide',
  'ringTrap',
  // 钉壳 (4)
  'nailArmor',
  'nailThorn',
  'nailRam',
  'nailPin',
  // 链生 (4)
  'chainHeal',
  'chainShield',
  'chainTow',
  'chainScramble',
  // 闪弧 (4)
  'arcStep',
  'arcGraze',
  'arcMark',
  'arcPhase',
  // 井绳 (4)
  'wellBlast',
  'wellSwap',
  'wellStake',
  'wellReel',
  // 镜卫 (4)
  'mirrorRefract',
  'mirrorReflect',
  'mirrorShatter',
  'mirrorWall',
  // 震锤 (4)
  'quakeSwing',
  'quakeFissure',
  'quakeLeap',
  'quakeRoar',
  // 风镰 (4)
  'galeBlade',
  'galeStream',
  'galeSwallow',
  'galeCyclone',
  // 折星 (4)
  'prismShuttle',
  'prismLock',
  'prismBoard',
  'prismWall',
] as const;

export const ALL_TECH_IDS = HOOK_TECH_IDS;

export type HookTechId = (typeof HOOK_TECH_IDS)[number];
export type TechId = HookTechId;
export type TechBranch = 'a' | 'b';

export function isTechBranch(value: unknown): value is TechBranch {
  return value === 'a' || value === 'b';
}

export const HERO_UNLOCK_COST_FIRST = 30;
export const HERO_UNLOCK_COST_LATER = 60;
export const HERO_UNLOCK_CHEAP_COUNT = 3;

export const TECH_REWARD_WIN = 20;
export const TECH_REWARD_LOSE = 10;
export const TECH_REWARD_DRAW = 10;
export const TECH_REWARD_EIGHT_FIRST = 20;
export const TECH_REWARD_EIGHT_REST = 10;

export type CombatTechSnapshot = {
  pull: boolean;
  stab: boolean;
  shove: boolean;
  brake: boolean;
  ringGlow?: boolean;
  nailArmor?: boolean;
  chainShield?: boolean;
  arcStep?: boolean;
  wellBlast?: boolean;
  mirrorReflect?: boolean;
  quakeLeap?: boolean;
  galeBlade?: boolean;
  /** 全 36 槽二选一流派映射：已启用的强化槽记录所选分支 'a' | 'b'；未启用则不出现。 */
  slots?: Partial<Record<TechId, TechBranch>>;
};

export const EMPTY_COMBAT_TECHS: CombatTechSnapshot = {
  pull: false,
  stab: false,
  shove: false,
  brake: false,
  ringGlow: false,
  nailArmor: false,
  chainShield: false,
  arcStep: false,
  wellBlast: false,
  mirrorReflect: false,
  quakeLeap: false,
  galeBlade: false,
  slots: {},
};

export function isHookTechId(value: string): value is HookTechId {
  return (HOOK_TECH_IDS as readonly string[]).includes(value);
}

/** 统一解析某技能强化槽的当前生效分支（优先读 slots[id]，兼容旧布尔字段默认落流派 A）。 */
export function resolveTechBranch(
  techs: CombatTechSnapshot | undefined | null,
  id: TechId,
): TechBranch | null {
  if (!techs) {
    return null;
  }
  const explicit = techs.slots?.[id];
  if (explicit === 'a' || explicit === 'b') {
    return explicit;
  }
  switch (id) {
    case 'hookPull':
      return techs.pull ? 'a' : null;
    case 'hookStab':
      return techs.stab ? 'a' : null;
    case 'hookShove':
      return techs.shove ? 'a' : null;
    case 'hookBrake':
      return techs.brake ? 'a' : null;
    case 'ringGlow':
      return techs.ringGlow ? 'a' : null;
    case 'nailArmor':
      return techs.nailArmor ? 'a' : null;
    case 'chainShield':
      return techs.chainShield ? 'a' : null;
    case 'arcStep':
      return techs.arcStep ? 'a' : null;
    case 'wellBlast':
      return techs.wellBlast ? 'a' : null;
    case 'mirrorReflect':
      return techs.mirrorReflect ? 'a' : null;
    case 'quakeLeap':
      return techs.quakeLeap ? 'a' : null;
    case 'galeBlade':
      return techs.galeBlade ? 'a' : null;
    default:
      return null;
  }
}

/** 构建全 36 槽统一激活为指定流派（或按自定义分支覆盖）的战斗快照。 */
export function buildAllBranchTechs(
  defaultBranch: TechBranch = 'a',
  overrides?: Partial<Record<TechId, TechBranch | null>>,
): CombatTechSnapshot {
  const slots: Partial<Record<TechId, TechBranch>> = {};
  for (const id of HOOK_TECH_IDS) {
    const ov = overrides?.[id];
    if (ov === null) {
      continue;
    }
    slots[id] = ov ?? defaultBranch;
  }
  return {
    pull: slots.hookPull != null,
    stab: slots.hookStab != null,
    shove: slots.hookShove != null,
    brake: slots.hookBrake != null,
    ringGlow: slots.ringGlow != null,
    nailArmor: slots.nailArmor != null,
    chainShield: slots.chainShield != null,
    arcStep: slots.arcStep != null,
    wellBlast: slots.wellBlast != null,
    mirrorReflect: slots.mirrorReflect != null,
    quakeLeap: slots.quakeLeap != null,
    galeBlade: slots.galeBlade != null,
    slots,
  };
}

export function copyCombatTechs(src: CombatTechSnapshot = EMPTY_COMBAT_TECHS): CombatTechSnapshot {
  const slots: Partial<Record<TechId, TechBranch>> = {};
  if (src.slots) {
    for (const id of HOOK_TECH_IDS) {
      const b = src.slots[id];
      if (b === 'a' || b === 'b') {
        slots[id] = b;
      }
    }
  }
  return {
    pull: !!src.pull || slots.hookPull != null,
    stab: !!src.stab || slots.hookStab != null,
    shove: !!src.shove || slots.hookShove != null,
    brake: !!src.brake || slots.hookBrake != null,
    ringGlow: !!src.ringGlow || slots.ringGlow != null,
    nailArmor: !!src.nailArmor || slots.nailArmor != null,
    chainShield: !!src.chainShield || slots.chainShield != null,
    arcStep: !!src.arcStep || slots.arcStep != null,
    wellBlast: !!src.wellBlast || slots.wellBlast != null,
    mirrorReflect: !!src.mirrorReflect || slots.mirrorReflect != null,
    quakeLeap: !!src.quakeLeap || slots.quakeLeap != null,
    galeBlade: !!src.galeBlade || slots.galeBlade != null,
    slots,
  };
}

export function paidUnlockCount(unlocked: readonly HeroId[]): number {
  let n = 0;
  for (const id of unlocked) {
    if (id !== 'hook') {
      n += 1;
    }
  }
  return n;
}

export function heroUnlockCost(unlocked: readonly HeroId[]): number {
  return paidUnlockCount(unlocked) < HERO_UNLOCK_CHEAP_COUNT ? HERO_UNLOCK_COST_FIRST : HERO_UNLOCK_COST_LATER;
}

export function nextUnlockedHero(current: HeroId, unlocked: readonly HeroId[]): HeroId {
  const allow = new Set<HeroId>(['hook', ...unlocked.filter(isHeroId)]);
  let hero = current;
  for (let i = 0; i < HERO_IDS.length; i += 1) {
    const idx = HERO_IDS.indexOf(hero);
    hero = HERO_IDS[(idx + 1) % HERO_IDS.length] ?? 'hook';
    if (allow.has(hero)) {
      return hero;
    }
  }
  return 'hook';
}
