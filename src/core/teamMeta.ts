export const ALL_TEAM_IDS = [
  'red',
  'blue',
  'gold',
  'jade',
  'purple',
  'orange',
  'cyan',
  'silver',
] as const;

export type TeamId = (typeof ALL_TEAM_IDS)[number];

export const FOUR_TEAM_IDS: readonly TeamId[] = ['red', 'blue', 'gold', 'jade'];
export const BOUNTY8_TEAM_IDS: readonly TeamId[] = ALL_TEAM_IDS;

export type TeamPaletteMeta = {
  id: TeamId;
  /** 队伍全称（四军争霸用） */
  armyName: string;
  /** 单字简称（编号/HUD/播报用） */
  short: string;
  /** 主色数值 */
  main: number;
  /** 高光色数值 */
  hi: number;
  /** 暗部色数值 */
  deep: number;
  /** 坐骑/披甲轻染色乘子（红方用原生红甲贴图保持 0xffffff，蓝方保持 0xffffff，其余阵营叠加高辨识纹章色泽） */
  spriteTint: number;
  /** CSS 十六进制主色 */
  css: string;
};

export const TEAM_META: Record<TeamId, TeamPaletteMeta> = {
  red: {
    id: 'red',
    armyName: '赤焰军',
    short: '红',
    main: 0xd84343,
    hi: 0xf47c6e,
    deep: 0x7d1f1f,
    spriteTint: 0xffffff,
    css: '#D84343',
  },
  blue: {
    id: 'blue',
    armyName: '苍澜军',
    short: '蓝',
    main: 0x3b78e8,
    hi: 0x76adff,
    deep: 0x1e3f78,
    spriteTint: 0xffffff,
    css: '#3B78E8',
  },
  gold: {
    id: 'gold',
    armyName: '鎏金军',
    short: '金',
    main: 0xdca01d,
    hi: 0xffe074,
    deep: 0x7a5108,
    spriteTint: 0xffe39a,
    css: '#DCA01D',
  },
  jade: {
    id: 'jade',
    armyName: '翡翠军',
    short: '翠',
    main: 0x28a96c,
    hi: 0x74e8ad,
    deep: 0x145937,
    spriteTint: 0xaef5cf,
    css: '#28A96C',
  },
  purple: {
    id: 'purple',
    armyName: '紫荆骑',
    short: '紫',
    main: 0x9b51e0,
    hi: 0xd29eff,
    deep: 0x512082,
    spriteTint: 0xdebaff,
    css: '#9B51E0',
  },
  orange: {
    id: 'orange',
    armyName: '烈阳骑',
    short: '阳',
    main: 0xea6a1f,
    hi: 0xffaa6e,
    deep: 0x823308,
    spriteTint: 0xffc79e,
    css: '#EA6A1F',
  },
  cyan: {
    id: 'cyan',
    armyName: '霜青骑',
    short: '霜',
    main: 0x14a8b8,
    hi: 0x7be9f5,
    deep: 0x0b5863,
    spriteTint: 0xaaf4ff,
    css: '#14A8B8',
  },
  silver: {
    id: 'silver',
    armyName: '银狼骑',
    short: '银',
    main: 0x7c8ca1,
    hi: 0xc8d4e3,
    deep: 0x3c4654,
    spriteTint: 0xe2e8f0,
    css: '#7C8CA1',
  },
};

export function teamMetaOf(team?: TeamId): TeamPaletteMeta {
  return team ? TEAM_META[team] : TEAM_META.blue;
}
