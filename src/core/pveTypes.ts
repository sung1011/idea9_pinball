import type { HeroId } from '../heroes/heroIds';

export const CAMPAIGN_CHAPTER_IDS = ['ch1_hook', 'ch2_ring', 'ch3_nail'] as const;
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
  chapterNum: string;
  title: string;
  subtitle: string;
  hero: HeroId;
  available: boolean;
  traitNote: string;
  acts: readonly { badge: string; title: string; desc: string }[];
};

export const CAMPAIGN_CHAPTERS: readonly CampaignChapterMeta[] = [
  {
    id: 'ch1_hook',
    chapterNum: '第一章',
    title: '铁索断关',
    subtitle: '越阵拔旗 · 爆炎轰门 · 智破重锤督军',
    hero: 'hook',
    available: true,
    traitNote: '指定出战：钩刺（无视解锁限制 · 全 4 项技能训练特质免费满配激活）',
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
    chapterNum: '第二章',
    title: '星磁迷阵',
    subtitle: '壁行引雷 · 斥波弹石 · 司南星兽试炼',
    hero: 'ring',
    available: false,
    traitNote: '指定出战：磁环（无需解锁该英雄亦可出战 · 章节筹备中）',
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
    chapterNum: '第三章',
    title: '玄甲孤城',
    subtitle: '刺盾反震 · 定锚锁关 · 破城巨像决战',
    hero: 'nail',
    available: false,
    traitNote: '指定出战：钉壳（无需解锁该英雄亦可出战 · 章节筹备中）',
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
];

export function campaignChapterById(id: CampaignChapterId): CampaignChapterMeta {
  return CAMPAIGN_CHAPTERS.find((c) => c.id === id) ?? CAMPAIGN_CHAPTERS[0];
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
