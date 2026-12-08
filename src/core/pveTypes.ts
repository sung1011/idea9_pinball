import type { HeroId } from '../heroes/heroIds';

export const CAMPAIGN_CHAPTER_IDS = [
  'ch1_hook',
  'ch2_ring',
  'ch3_nail',
  'ch4_chain',
  'ch5_arc',
  'ch6_well',
  'ch7_mirror',
] as const;
export type CampaignChapterId = (typeof CAMPAIGN_CHAPTER_IDS)[number];

export type PveUnitRole =
  | 'minion'
  | 'shield'
  | 'drummer'
  | 'flag'
  | 'cart'
  | 'scout'
  | 'chainGuard'
  | 'boss';

export type PveActId = 'act1_flags' | 'act2_siege' | 'act3_boss';
export type PveGrade = 'S' | 'A' | 'B' | 'F';

export type CampaignChapterMeta = {
  id: CampaignChapterId;
  chapterIndex: number;
  chapterNum: string;
  title: string;
  subtitle: string;
  hero: HeroId;
  available: boolean;
  traitNote: string;
  acts: readonly { badge: string; title: string; desc: string }[];
};

/** 英雄战役前 7 章：对应 7 位骑士专属传记试炼与英雄解锁（通关对应章节即永久解锁该骑士）。 */
export const CAMPAIGN_CHAPTERS: readonly CampaignChapterMeta[] = [
  {
    id: 'ch1_hook',
    chapterIndex: 1,
    chapterNum: '第一章',
    title: '铁索断关',
    subtitle: '越阵拔旗 · 爆炎轰门 · 智破重锤督军',
    hero: 'hook',
    available: true,
    traitNote: '指定出战：钩刺（通关解锁骑士【钩刺】· 关卡内全技能强化特质免费激活）',
    acts: [
      {
        badge: '第一幕',
        title: '越阵拔旗 · 铁骑践踏',
        desc: '高速冲阵直接撞飞轻甲步卒；用【钩矛】越过重盾直斩战鼓护旗官，拔除 3 座敌营帅旗。',
      },
      {
        badge: '第二幕',
        title: '爆炎轰门 & 截杀快马',
        desc: '用【盾冲 / 蓄势】猛推爆炎火油滚桶车轰碎玄铁营门；限时【钩矛】追截赤羽传令快马断敌援军。',
      },
      {
        badge: '第三幕',
        title: '主帅决战 · 重锤督军【铁屠】',
        desc: '急刹诱使督军狂冲撞击石柱、或【钩矛】扯断护法铁链破除玄铁霸体，趁落马虚弱一戟封喉！',
      },
    ],
  },
  {
    id: 'ch2_ring',
    chapterIndex: 2,
    chapterNum: '第二章',
    title: '星磁迷阵',
    subtitle: '壁行引雷 · 斥波弹石 · 司南星兽试炼',
    hero: 'ring',
    available: false,
    traitNote: '指定出战：磁环（通关永久解锁骑士【磁环】· 免解锁试炼筹备中）',
    acts: [
      {
        badge: '第一幕',
        title: '磁轨巡天',
        desc: '贴壁疾行点亮四象司南导流柱，以辉环电弧串联清扫阵中机关傀儡。',
      },
      {
        badge: '第二幕',
        title: '斥波归巢',
        desc: '以斥波推击星陨磁球反砸远端弩台，封锁风暴裂隙。',
      },
      {
        badge: '第三幕',
        title: '司南巨兽',
        desc: '沉磁井聚爆剥离巨兽磁甲，超新星漩涡一击定乾坤。',
      },
    ],
  },
  {
    id: 'ch3_nail',
    chapterIndex: 3,
    chapterNum: '第三章',
    title: '玄甲孤城',
    subtitle: '刺盾反震 · 定锚锁关 · 破城巨像决战',
    hero: 'nail',
    available: false,
    traitNote: '指定出战：钉壳（通关永久解锁骑士【钉壳】· 免解锁试炼筹备中）',
    acts: [
      {
        badge: '第一幕',
        title: '铁壁守关',
        desc: '开启甲垒与刺盾迎击敌军狼骑冲锋，借反震之力成片弹碎敌阵。',
      },
      {
        badge: '第二幕',
        title: '定锚锁桥',
        desc: '以钉锚将重型攻城槌死死钉在火壕中央，顶冲碎甲连环爆破。',
      },
      {
        badge: '第三幕',
        title: '破城巨像',
        desc: '硬抗巨像重踏后反手钉锚锁足，趁碎甲窗口轰穿核心。',
      },
    ],
  },
  {
    id: 'ch4_chain',
    chapterIndex: 4,
    chapterNum: '第四章',
    title: '圣链誓约',
    subtitle: '圣标护阵 · 破魔断咏 · 堕落圣骑裁决',
    hero: 'chain',
    available: false,
    traitNote: '指定出战：链生（通关永久解锁骑士【链生】· 免解锁试炼筹备中）',
    acts: [
      {
        badge: '第一幕',
        title: '圣标烽火',
        desc: '在伤兵营地立起圣链信标护佑友军，以援勾将敌方刺客强拽出阵。',
      },
      {
        badge: '第二幕',
        title: '破魔断咏',
        desc: '盾脉虹吸穿越箭雨，看准时机释放扰锋破魔圣环打断祭坛吟唱。',
      },
      {
        badge: '第三幕',
        title: '双生裁决',
        desc: '以均血结界斩断双生统领的共生血契，一举荡平暗影祭坛。',
      },
    ],
  },
  {
    id: 'ch5_arc',
    chapterIndex: 5,
    chapterNum: '第五章',
    title: '暗夜惊雷',
    subtitle: '雷影潜袭 · 连环破印 · 影刃统领猎杀',
    hero: 'arc',
    available: false,
    traitNote: '指定出战：闪弧（通关永久解锁骑士【闪弧】· 免解锁试炼筹备中）',
    acts: [
      {
        badge: '第一幕',
        title: '雷影穿林',
        desc: '化身虚影无伤穿越滚木雷区，布下雷影信标远距折跃斩杀哨卫。',
      },
      {
        badge: '第二幕',
        title: '惊雷破印',
        desc: '侧闪绕背突袭重弩车长，掠刃重置枪尖连环引爆回印落雷。',
      },
      {
        badge: '第三幕',
        title: '千雷斩首',
        desc: '看穿影刃统领真身幻象，千雷穿影三段瞬斩终结暗夜首领。',
      },
    ],
  },
  {
    id: 'ch6_well',
    chapterIndex: 6,
    chapterNum: '第六章',
    title: '荒原猎阵',
    subtitle: '立桩绊马 · 换位奇袭 · 狂暴兽王围猎',
    hero: 'well',
    available: false,
    traitNote: '指定出战：井绳（通关永久解锁骑士【井绳】· 免解锁试炼筹备中）',
    acts: [
      {
        badge: '第一幕',
        title: '绊马锁峡',
        desc: '在峡口砸下索桩拉紧回索绊马线，成排拦截狂奔突围的荒原狼骑。',
      },
      {
        badge: '第二幕',
        title: '移形换桩',
        desc: '隔涧投桩跨崖易位奇袭高台火炮手，双心共振索爆清扫敌群。',
      },
      {
        badge: '第三幕',
        title: '天罗缚兽',
        desc: '以天罗绞杀巨网困锁狂暴巨角兽王，借桩弹射破开兽甲弱点。',
      },
    ],
  },
  {
    id: 'ch7_mirror',
    chapterIndex: 7,
    chapterNum: '第七章',
    title: '棱镜圣堂',
    subtitle: '折光蓄能 · 镜壁折射 · 圣堂魔像审判',
    hero: 'mirror',
    available: false,
    traitNote: '指定出战：镜卫（通关永久解锁骑士【镜卫】· 免解锁试炼筹备中）',
    acts: [
      {
        badge: '第一幕',
        title: '折光化刃',
        desc: '开启折光迎面吸收敌阵齐射激光攒满账本，棱镜回闪反震清场。',
      },
      {
        badge: '第二幕',
        title: '镜壁折跃',
        desc: '架设圣镜壁改变圣光轨迹并触发广域棱镜折射轰碎魔晶屏障。',
      },
      {
        badge: '第三幕',
        title: '圣镜棱光',
        desc: '满额账本连续激发反照与圣镜棱光齐射，审判圣堂失控魔像。',
      },
    ],
  },
];

export function campaignChapterById(id: CampaignChapterId): CampaignChapterMeta {
  return CAMPAIGN_CHAPTERS.find((c) => c.id === id) ?? CAMPAIGN_CHAPTERS[0];
}

export function campaignChapterForHero(hero: HeroId): CampaignChapterMeta {
  return CAMPAIGN_CHAPTERS.find((c) => c.hero === hero) ?? CAMPAIGN_CHAPTERS[0];
}

export type PveObjectiveMarker = {
  id: string;
  kind: 'flag' | 'cart' | 'gate' | 'scout' | 'boss' | 'chain';
  label: string;
  x: number;
  y: number;
  urgent?: boolean;
};

export type PveUrgentState = {
  active: boolean;
  completed: boolean;
  failed: boolean;
  title: string;
  remainSec: number;
  totalSec: number;
};

export type PveBossHudState = {
  ballId: number;
  name: string;
  title: string;
  hp: number;
  maxHp: number;
  posture: number;
  maxPosture: number;
  brokenRemain: number;
  stateTag: string;
};

export type PveTelegraph =
  | {
      kind: 'corridor';
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      halfWidth: number;
      progress: number;
    }
  | {
      kind: 'quake';
      x: number;
      y: number;
      radius: number;
      progress: number;
    };

export type PveChainLink = {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  kind: 'morale' | 'bossChain';
};

export type PveGateLock = {
  index: 0 | 1;
  x: number;
  y: number;
  broken: boolean;
};

export type PveSnapshot = {
  chapterId: CampaignChapterId;
  chapterTitle: string;
  hero: HeroId;
  act: PveActId;
  actIndex: 1 | 2 | 3;
  actBadge: string;
  objectiveTitle: string;
  objectiveProgress: number;
  objectiveTarget: number;
  hookTip: string;
  kills: number;
  combo: number;
  maxCombo: number;
  livesLeft: number;
  maxLives: number;
  gateX: number;
  gateIntact: boolean;
  gateLocks: readonly PveGateLock[];
  urgent: PveUrgentState | null;
  boss: PveBossHudState | null;
  markers: readonly PveObjectiveMarker[];
  telegraphs: readonly PveTelegraph[];
  links: readonly PveChainLink[];
  grade: PveGrade;
  cleared: boolean;
};
