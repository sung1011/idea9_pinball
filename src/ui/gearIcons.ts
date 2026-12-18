import { GEAR_RARITY_META, type GearRarity, type GearSlot, type GearTemplateId } from '../core/knightGear';

/** 铁匠铺主入口：粗深棕描边铁砧与锻锤图标 */
export function forgeAnvilSvg(size = 20): string {
  return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
    <path d="M5 14 H23 L25.5 11.5 H19.5 V9.5 H9.5 V11.5 H3 Z" fill="#85929E" stroke="#24150B" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M9.5 14 H18.5 L17.5 19 H10.5 Z" fill="#5D6D7E" stroke="#24150B" stroke-width="2" stroke-linejoin="round"/>
    <path d="M7 19 H21 L22.5 23.5 H5.5 Z" fill="#6E7C8A" stroke="#24150B" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M16 4 L22.5 7.5 L20.5 10.8 L14 7.3 Z" fill="#F4C542" stroke="#24150B" stroke-width="2" stroke-linejoin="round"/>
    <path d="M15.5 7.8 L9.5 13.5" stroke="#8C5319" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M15.5 7.8 L9.5 13.5" stroke="#24150B" stroke-width="1" stroke-linecap="round"/>
  </svg>`;
}

/** 重铸火漆：皇家赤红火漆印章图标 */
export function waxSealSvg(size = 18): string {
  return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
    <path d="M14 2.5 C16.5 2.5 17.8 4.4 20.2 4.9 C22.5 5.4 23.2 7.8 24.4 9.8 C25.6 11.8 24.6 14 24.8 16.4 C25 18.8 23.2 20.2 21.8 22 C20.4 23.8 17.8 23.8 15.6 24.8 C13.4 25.8 11.2 24.4 8.9 23.8 C6.6 23.2 5.4 21.2 4.1 19.2 C2.8 17.2 3.8 14.8 3.6 12.4 C3.4 10 5.2 8.2 6.8 6.4 C8.4 4.6 11.5 2.5 14 2.5 Z" fill="#C92E26" stroke="#24150B" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="14" cy="14" r="6.8" fill="#E3493B" stroke="#7A1410" stroke-width="1.5"/>
    <path d="M14 9.5 L16.2 12.8 L19.6 13.4 L17 15.8 L17.6 19.2 L14 17.4 L10.4 19.2 L11 15.8 L8.4 13.4 L11.8 12.8 Z" fill="#FFE07D" stroke="#24150B" stroke-width="1.1" stroke-linejoin="round"/>
  </svg>`;
}

/** 部位空槽简徽：枪锋 / 马具 / 圣徽 */
export function gearSlotSvg(slot: GearSlot, size = 22): string {
  if (slot === 'lance') {
    return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
      <path d="M23.5 4.5 L11.5 13 L15 16.5 Z" fill="#E5C158" stroke="#24150B" stroke-width="2" stroke-linejoin="round"/>
      <path d="M13.2 14.8 L6.2 21.8" stroke="#24150B" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M13.2 14.8 L6.2 21.8" stroke="#C58B3B" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M9.5 11.5 L16.5 18.5" stroke="#24150B" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M9.5 11.5 L16.5 18.5" stroke="#F8D96C" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`;
  }
  if (slot === 'saddle') {
    return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
      <path d="M8.5 5.5 C5 9.2 4.8 16.4 8.5 20.5 C10.4 22.6 12.6 23.4 14 23.4 C15.4 23.4 17.6 22.6 19.5 20.5 C23.2 16.4 23 9.2 19.5 5.5 L16.6 8 C18.8 10.6 18.8 15.2 16.6 17.8 C15.6 19 14.6 19.4 14 19.4 C13.4 19.4 12.4 19 11.4 17.8 C9.2 15.2 9.2 10.6 11.4 8 Z" fill="#E2A93B" stroke="#24150B" stroke-width="2.1" stroke-linejoin="round"/>
      <circle cx="8.2" cy="12.5" r="1.2" fill="#24150B"/>
      <circle cx="19.8" cy="12.5" r="1.2" fill="#24150B"/>
      <circle cx="10.2" cy="18.2" r="1.2" fill="#24150B"/>
      <circle cx="17.8" cy="18.2" r="1.2" fill="#24150B"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 28 28" width="${size}" height="${size}" aria-hidden="true">
    <path d="M14 3.5 L23 7.2 V14.6 C23 20.2 18.8 23.6 14 25.4 C9.2 23.6 5 20.2 5 14.6 V7.2 Z" fill="#D44432" stroke="#24150B" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M14 8 L17.6 14 L14 20 L10.4 14 Z" fill="#FFE066" stroke="#24150B" stroke-width="1.6" stroke-linejoin="round"/>
  </svg>`;
}

/** 12 款骑士战具专属手绘风 SVG 徽记（结合品质配色） */
export function gearItemSvg(templateId: GearTemplateId, rarity: GearRarity, size = 32): string {
  const rm = GEAR_RARITY_META[rarity];
  const hi = rarity === 'royal' ? '#FFF2A6' : rarity === 'gilded' ? '#F0D4FF' : rarity === 'steel' ? '#CBE6FF' : '#E2E8EE';
  const main = rm.accent;
  const dark = rm.border;

  let glyph = '';
  switch (templateId) {
    case 'lance_siege':
      glyph = `<path d="M26 6 L13 15 L17 19 Z" fill="${hi}" stroke="#24150B" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="M15 17 L6 26" stroke="#24150B" stroke-width="5" stroke-linecap="round"/>
        <path d="M15 17 L6 26" stroke="#A66524" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M10 12 L20 22" stroke="${main}" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M10 12 L20 22" stroke="#24150B" stroke-width="1.6" stroke-linecap="round"/>`;
      break;
    case 'lance_rapier':
      glyph = `<path d="M26 5 L12 19" stroke="#24150B" stroke-width="4.4" stroke-linecap="round"/>
        <path d="M26 5 L12 19" stroke="${hi}" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="11.5" cy="19.5" r="4.6" fill="none" stroke="${main}" stroke-width="2.4"/>
        <circle cx="11.5" cy="19.5" r="4.6" fill="none" stroke="#24150B" stroke-width="1"/>
        <path d="M9 22 L5.5 25.5" stroke="#24150B" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M21 5 L25 9 M17 9 L21 13" stroke="${main}" stroke-width="1.6" stroke-linecap="round"/>`;
      break;
    case 'lance_rebound':
      glyph = `<path d="M25 7 L14 14 L18 18 Z" fill="${hi}" stroke="#24150B" stroke-width="2" stroke-linejoin="round"/>
        <path d="M16 16 L8 24" stroke="#24150B" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M16 16 L8 24" stroke="${main}" stroke-width="2" stroke-linecap="round"/>
        <path d="M7 11 C7 7.5 11.5 6 15 8.5" fill="none" stroke="${main}" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M6.5 11.5 L10 11 L7.2 8.2 Z" fill="${hi}" stroke="#24150B" stroke-width="1.2"/>`;
      break;
    case 'lance_breaker':
      glyph = `<path d="M25 5 L11 12 L15 17 L20 21 Z" fill="${main}" stroke="#24150B" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="M24 6 L14 15" stroke="${hi}" stroke-width="2" stroke-linecap="round"/>
        <path d="M13 18 L6 25" stroke="#24150B" stroke-width="4.4" stroke-linecap="round"/>
        <path d="M13 18 L6 25" stroke="#9C5B1A" stroke-width="2" stroke-linecap="round"/>
        <path d="M7 10 L11 11 L9 14" fill="none" stroke="#FFE066" stroke-width="2" stroke-linecap="round"/>`;
      break;
    case 'saddle_ricochet':
      glyph = `<path d="M9.5 6.5 C5.8 10.5 5.8 18 9.8 22.2 C12 24.4 14 25 16 25 C18 25 20 24.4 22.2 22.2 C26.2 18 26.2 10.5 22.5 6.5 L19.2 9.4 C21.6 12 21.6 16.6 19.2 19.2 C18 20.6 17 21 16 21 C15 21 14 20.6 12.8 19.2 C10.4 16.6 10.4 12 12.8 9.4 Z" fill="${main}" stroke="#24150B" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M16 5 L17.6 9.5 L22 10.2 L18.5 12.6 L19.4 16.5 L16 14.2 L12.6 16.5 L13.5 12.6 L10 10.2 L14.4 9.5 Z" fill="${hi}" stroke="#24150B" stroke-width="1.3" stroke-linejoin="round"/>`;
      break;
    case 'saddle_nomad':
      glyph = `<path d="M6 19 C9 11 13 9 16 13 C19 9 23 11 26 19 C22 23 10 23 6 19 Z" fill="${main}" stroke="#24150B" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M9 17 C12 14.5 20 14.5 23 17" fill="none" stroke="${hi}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M8 9 C11 6.5 15 6 19 7.5" fill="none" stroke="${hi}" stroke-width="2" stroke-linecap="round"/>`;
      break;
    case 'saddle_bastion':
      glyph = `<path d="M6 10 L11 7 H21 L26 10 V20 L20 25 H12 L6 20 Z" fill="${dark}" stroke="#24150B" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M10 11 H22 V19 L16 22.5 L10 19 Z" fill="${main}" stroke="#24150B" stroke-width="1.8" stroke-linejoin="round"/>
        <circle cx="12.5" cy="14" r="1.4" fill="${hi}"/>
        <circle cx="19.5" cy="14" r="1.4" fill="${hi}"/>
        <circle cx="16" cy="18.5" r="1.4" fill="${hi}"/>`;
      break;
    case 'saddle_spur':
      glyph = `<path d="M7 11 C7 19 11 23 18 23 H23" fill="none" stroke="#24150B" stroke-width="5.2" stroke-linecap="round"/>
        <path d="M7 11 C7 19 11 23 18 23 H23" fill="none" stroke="${main}" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="23" cy="16" r="4.8" fill="${hi}" stroke="#24150B" stroke-width="2"/>
        <path d="M23 9 V23 M16 16 H30 M18.5 11.5 L27.5 20.5 M27.5 11.5 L18.5 20.5" stroke="#24150B" stroke-width="1.4" stroke-linecap="round"/>`;
      break;
    case 'crest_warlord':
      glyph = `<path d="M16 4 L25 8.5 V16.5 C25 22.2 20.8 25.8 16 28 C11.2 25.8 7 22.2 7 16.5 V8.5 Z" fill="${dark}" stroke="#24150B" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M16 8.5 C19.5 11.5 21 15 19.5 19 C18.5 21.5 16 23 16 23 C16 23 13.5 21.5 12.5 19 C11 15 12.5 11.5 16 8.5 Z" fill="${main}" stroke="#24150B" stroke-width="1.6"/>
        <path d="M16 12.5 C17.5 14.5 17.5 17 16 19.2 C14.5 17 14.5 14.5 16 12.5 Z" fill="${hi}"/>`;
      break;
    case 'crest_chalice':
      glyph = `<path d="M9 6 H23 L21.2 15.2 C20.5 18.8 18.4 20.4 16 20.4 C13.6 20.4 11.5 18.8 10.8 15.2 Z" fill="${main}" stroke="#24150B" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="M14 20.4 H18 V24 H14 Z" fill="${dark}" stroke="#24150B" stroke-width="1.8"/>
        <path d="M10.5 24 H21.5 L22.5 26.8 H9.5 Z" fill="${main}" stroke="#24150B" stroke-width="1.9" stroke-linejoin="round"/>
        <path d="M13 10.5 H19" stroke="${hi}" stroke-width="2.2" stroke-linecap="round"/>`;
      break;
    case 'crest_aegis':
      glyph = `<path d="M16 4 L25.5 9 V17 C25.5 22.6 21 26 16 28 C11 26 6.5 22.6 6.5 17 V9 Z" fill="${main}" stroke="#24150B" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M16 8 L21.5 11 V16.5 C21.5 20.2 18.8 22.5 16 24 C13.2 22.5 10.5 20.2 10.5 16.5 V11 Z" fill="${hi}" stroke="#24150B" stroke-width="1.6"/>
        <path d="M16 11.5 V20.5 M12 16 H20" stroke="${dark}" stroke-width="2.4" stroke-linecap="round"/>`;
      break;
    case 'crest_resonance':
      glyph = `<path d="M16 4 L24 14 L16 27.5 L8 14 Z" fill="${main}" stroke="#24150B" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M16 4 L20.5 14 L16 27.5 L11.5 14 Z" fill="${hi}" opacity="0.72"/>
        <circle cx="16" cy="14" r="2.6" fill="#FFFFFF" stroke="#24150B" stroke-width="1.4"/>
        <path d="M5 10 L7 14 L5 18 M27 10 L25 14 L27 18" fill="none" stroke="${hi}" stroke-width="1.8" stroke-linecap="round"/>`;
      break;
    case 'crest_echo':
      glyph = `<circle cx="16" cy="16" r="10" fill="${dark}" stroke="#24150B" stroke-width="2.2"/>
        <path d="M10.5 13 A6.5 6.5 0 1 1 11.2 19.6" fill="none" stroke="${main}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M8.5 10.5 L10.8 14.2 L14.5 12" fill="none" stroke="${hi}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="16" cy="16" r="2.2" fill="${hi}"/>`;
      break;
  }

  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${glyph}</svg>`;
}
