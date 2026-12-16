import type { SkillSlot } from '../input/actionTypes';
import { HERO_IDS, type HeroId } from '../heroes/heroIds';
import { skillNames } from '../heroes/kitLabels';
import { SKILL_ICON_FILES, skillIconUrl } from '../heroes/skillIcons';
import { ROAD_ENHANCEMENT_DEFS, type TechBranchSpec } from './hookTech';
import { isHookTechId, type HookTechId } from './techIds';

export const TECH_NORMAL_SLOTS = [1, 2, 3, 4] as const;
export type TechNormalSlot = (typeof TECH_NORMAL_SLOTS)[number];

export type LiveHeroTechSlot = {
  kind: 'live';
  hero: HeroId;
  slot: TechNormalSlot;
  name: string;
  title: string;
  iconFile: string;
  iconUrl: string;
  techId: HookTechId;
  cost: number;
  goldCost: number;
  source: 'road' | 'armory';
  effect: string;
  branches: {
    a: TechBranchSpec;
    b: TechBranchSpec;
  };
};

export type TodoHeroTechSlot = {
  kind: 'todo';
  hero: HeroId;
  slot: TechNormalSlot;
  name: string;
  iconFile: string;
  iconUrl: string;
  techId: string;
};

export type HeroTechSlot = LiveHeroTechSlot | TodoHeroTechSlot;

/** 占位槽键（全部 9 英雄 36 槽已补齐，保留函数签名兼容旧测试）。 */
export function todoSlotId(hero: HeroId, slot: TechNormalSlot): string {
  return `todo.${hero}.${slot}`;
}

export function isBuyableTechId(id: string): id is HookTechId {
  return isHookTechId(id);
}

/** 当前英雄普通四技能槽：全部 9 位骑士 × 4 槽 = 36 个强化槽现已全部实装为 live 双流派槽。 */
export function heroTechSlots(hero: HeroId): readonly HeroTechSlot[] {
  const names = skillNames(hero);
  const files = SKILL_ICON_FILES[hero];
  return TECH_NORMAL_SLOTS.map((slot) => {
    const idx = slot - 1;
    const name = names[idx] ?? '';
    const iconFile = files[idx] ?? '';
    const iconUrl = skillIconUrl(hero, slot as SkillSlot);
    const def = ROAD_ENHANCEMENT_DEFS.find((item) => item.hero === hero && item.slot === slot);
    if (def) {
      return {
        kind: 'live',
        hero,
        slot,
        name,
        title: def.title,
        iconFile,
        iconUrl,
        techId: def.id,
        cost: def.cost,
        goldCost: def.goldCost,
        source: def.source,
        effect: def.effect,
        branches: def.branches,
      };
    }
    return {
      kind: 'todo',
      hero,
      slot,
      name,
      iconFile,
      iconUrl,
      techId: todoSlotId(hero, slot),
    };
  });
}

export function allHeroTechSlots(): readonly HeroTechSlot[] {
  return HERO_IDS.flatMap((id) => heroTechSlots(id));
}
