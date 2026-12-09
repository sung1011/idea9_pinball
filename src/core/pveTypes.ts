import type { HeroId } from '../heroes/heroIds';

export const CAMPAIGN_CHAPTER_IDS = [
  'ch1_hook',
  'ch2_ring',
  'ch3_nail',
  'ch4_chain',
  'ch5_arc',
  'ch6_well',
  'ch7_mirror',
  'ch8_quake',
  'ch9_gale',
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
  | 'resonator'
  | 'railCart'
  | 'astrolabe'
  | 'raider'
  | 'jammer'
  | 'polarityTwin'
  | 'strawDummy'
  | 'barrel'
  | 'heavyDummy'
  | 'boss';

export type PveActId =
  | 'act1_flags'
  | 'act2_siege'
  | 'act3_boss'
  | 'act1_wallrace'
  | 'act2_escort'
  | 'act3_twins'
  | 'tut_move'
  | 'tut_skill1'
  | 'tut_skill2'
  | 'tut_skill3'
  | 'tut_skill4'
  | 'tut_skill5';
export type PveGrade = 'S' | 'A' | 'B' | 'F';

export type PveGoalTone = 'flag' | 'siege' | 'boss';

export type CampaignActMeta = {
  badge: string;
  title: string;
  goal: string;
  goalTone: PveGoalTone;
  desc: string;
};

export type CampaignChapterMeta = {
  id: CampaignChapterId;
  chapterIndex: number;
  chapterNum: string;
  title: string;
  subtitle: string;
  hero: HeroId;
  available: boolean;
  traitNote: string;
  acts: readonly CampaignActMeta[];
};

/** 英雄战役七骑列传：对应 7 位骑士专属传记关卡（关卡指定对应英雄免解锁满强化试炼，骑士本体通过荣耀大道解锁）。 */
export const CAMPAIGN_CHAPTERS: readonly CampaignChapterMeta[] = [
  {
    id: 'ch1_hook',
    chapterIndex: 1,
    chapterNum: '第一章',
    title: '铁索断关',
    subtitle: '越阵拔旗 · 爆炎轰门 · 智破重锤督军',
    hero: 'hook',
    available: true,
    traitNote: '指定出战：钩刺（关卡内全技能强化免费激活 · 通关获战绩评级与皇冠宝箱进度 +1）',
    acts: [
      {
        badge: '第一幕',
        title: '越阵拔旗 · 铁骑践踏',
        goal: '拔除 3 座敌营帅旗',
        goalTone: 'flag',
        desc: '冲阵直接撞飞步卒；用【钩矛】越过重盾直斩战鼓护旗官，【盾冲】撞碎重盾。',
      },
      {
        badge: '第二幕',
        title: '爆炎轰门 & 截杀快马',
        goal: '猛推爆炎火油滚桶车轰碎玄铁营门',
        goalTone: 'siege',
        desc: '对准火油车放【盾冲 / 蓄势】撞破 2 处铁索门锁；支线【钩矛】截杀传令骑。',
      },
      {
        badge: '第三幕',
        title: '主帅决战 · 重锤督军【铁屠】',
        goal: '击败主帅【重锤督军·铁屠】',
        goalTone: 'boss',
        desc: '诱使主帅冲撞石柱崩甲，或直接用【钩矛】一击扯断护法铁链使其落马破防！',
      },
    ],
  },
  {
    id: 'ch2_ring',
    chapterIndex: 2,
    chapterNum: '第二章',
    title: '星磁双极',
    subtitle: '贴墙超导猎车 · 辉环护航坠渊 · 阴阳双子湮灭',
    hero: 'ring',
    available: true,
    traitNote: '指定出战：磁环（全图开放无门锁 · 外墙超导磁轨 + 4 座虚空磁渊地形秒杀 + 阴阳双子互撞湮灭 · 骑士于荣耀大道 120 杯解锁）',
    acts: [
      {
        badge: '第一幕',
        title: '极光壁行 · 环城猎车',
        goal: '贴墙【壁行】追猎 4 列环城磁暴车',
        goalTone: 'flag',
        desc: '驶上外圈超导磁轨开【壁行】飙出极速一击撞爆磁暴车，或布【囚环】将其短路急停！',
      },
      {
        badge: '第二幕',
        title: '天枢护航 · 斥波坠渊',
        goal: '【辉环】护送星盘车抵坛（推敌坠渊秒杀）',
        goalTone: 'siege',
        desc: '开【辉环】罩住星盘车超导提速；用【斥波 / 沉磁井】将重甲劫掠骑推入南北 4 座虚空磁渊地形秒杀！',
      },
      {
        badge: '第三幕',
        title: '阴阳湮灭 · 磁极双子统领',
        goal: '推吸【阴阳双子】相撞湮灭并击败双子',
        goalTone: 'boss',
        desc: '用【斥波】猛推、【沉磁井】聚吸或【囚环】困锁，令阳极(+)与阴极(−)双首领相撞引发正负湮灭巨爆破防！',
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
    traitNote: '指定出战：钉壳（免解锁满配试炼筹备中 · 骑士本体于荣耀大道 260 杯解锁）',
    acts: [
      {
        badge: '第一幕',
        title: '铁壁守关',
        goal: '反震击溃 3 波攻城狼骑',
        goalTone: 'flag',
        desc: '开启甲垒与刺盾迎击狼骑冲锋，借反震之力成片弹碎敌阵。',
      },
      {
        badge: '第二幕',
        title: '定锚锁桥',
        goal: '钉锁并摧毁 2 辆重型攻城槌',
        goalTone: 'siege',
        desc: '以钉锚将重型攻城槌死死钉在火壕中央，顶冲碎甲连环爆破。',
      },
      {
        badge: '第三幕',
        title: '破城巨像',
        goal: '击败主帅【破城玄铁巨像】',
        goalTone: 'boss',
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
    traitNote: '指定出战：链生（免解锁满配试炼筹备中 · 骑士本体于荣耀大道 400 杯解锁）',
    acts: [
      {
        badge: '第一幕',
        title: '圣标烽火',
        goal: '立起圣标净化 3 座伤兵营寨',
        goalTone: 'flag',
        desc: '立起圣链信标护佑友军，以援勾将敌方刺客强拽出阵。',
      },
      {
        badge: '第二幕',
        title: '破魔断咏',
        goal: '打断 2 座暗影祭坛禁咒吟唱',
        goalTone: 'siege',
        desc: '盾脉虹吸穿越箭雨，释放扰锋破魔圣环震碎祭坛护罩。',
      },
      {
        badge: '第三幕',
        title: '双生裁决',
        goal: '击败主帅【双生堕落统领】',
        goalTone: 'boss',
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
    traitNote: '指定出战：闪弧（免解锁满配试炼筹备中 · 骑士本体于荣耀大道 550 杯解锁）',
    acts: [
      {
        badge: '第一幕',
        title: '雷影穿林',
        goal: '潜越雷区拔除 3 座暗哨烽火',
        goalTone: 'flag',
        desc: '化身虚影无伤穿越滚木雷区，布下雷影信标远距折跃斩杀哨卫。',
      },
      {
        badge: '第二幕',
        title: '惊雷破印',
        goal: '绕背摧毁 2 门重装连弩战车',
        goalTone: 'siege',
        desc: '侧闪绕背突袭重弩车长，掠刃重置枪尖连环引爆回印落雷。',
      },
      {
        badge: '第三幕',
        title: '千雷斩首',
        goal: '击败主帅【暗夜影刃统领】',
        goalTone: 'boss',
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
    traitNote: '指定出战：井绳（免解锁满配试炼筹备中 · 骑士本体于荣耀大道 760 杯解锁）',
    acts: [
      {
        badge: '第一幕',
        title: '绊马锁峡',
        goal: '布设绊马索拦截 3 队突围狼骑',
        goalTone: 'flag',
        desc: '在峡口砸下索桩拉紧回索绊马线，成排拦截狂奔狼骑。',
      },
      {
        badge: '第二幕',
        title: '移形换桩',
        goal: '跨崖换位拔除 2 座高台火炮',
        goalTone: 'siege',
        desc: '隔涧投桩跨崖易位奇袭高台炮手，双心共振索爆清扫敌群。',
      },
      {
        badge: '第三幕',
        title: '天罗缚兽',
        goal: '击败主帅【狂暴巨角兽王】',
        goalTone: 'boss',
        desc: '以天罗绞杀巨网困锁兽王，借桩弹射破开兽甲弱点。',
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
    traitNote: '指定出战：镜卫（免解锁满配试炼筹备中 · 骑士本体于荣耀大道 900 杯解锁）',
    acts: [
      {
        badge: '第一幕',
        title: '折光化刃',
        goal: '吸收激光反震摧毁 3 座棱晶塔',
        goalTone: 'flag',
        desc: '开启折光吸收敌阵激光攒满账本，棱镜回闪反震清场。',
      },
      {
        badge: '第二幕',
        title: '镜壁折跃',
        goal: '折射圣光轰碎 2 道魔晶屏障',
        goalTone: 'siege',
        desc: '架设圣镜壁改变圣光轨迹并触发广域棱镜折射破障。',
      },
      {
        badge: '第三幕',
        title: '圣镜棱光',
        goal: '击败主帅【圣堂审判魔像】',
        goalTone: 'boss',
        desc: '满额账本连续激发反照与圣镜棱光齐射，审判失控魔像。',
      },
    ],
  },
  {
    id: 'ch8_quake',
    chapterIndex: 8,
    chapterNum: '第八章',
    title: '裂岳破城',
    subtitle: '摆锤反冲 · 裂地震障 · 陨星撞关决战',
    hero: 'quake',
    available: false,
    traitNote: '指定出战：震锤（免解锁满配试炼筹备中 · 骑士本体于荣耀大道 960 杯解锁）',
    acts: [
      {
        badge: '第一幕',
        title: '裂地震障',
        goal: '震碎 3 道玄铁拒马防线',
        goalTone: 'flag',
        desc: '以裂地震波一锤轰塌敌营拒马路障并激发余震，摆锤砸墙借反作用力高速冲阵。',
      },
      {
        badge: '第二幕',
        title: '踏岳越壕',
        goal: '跨越陷马深壕摧毁 2 座投石巨台',
        goalTone: 'siege',
        desc: '施展踏岳凌空飞越矮柱深壕封锁，开启怒铠贯甲重击正面碾碎护台重盾。',
      },
      {
        badge: '第三幕',
        title: '陨星贯阵',
        goal: '击败主帅【黑曜熔岩督军】',
        goalTone: 'boss',
        desc: '发动陨星贯阵将熔岩督军顶上城垣轰出碎壁重伤，彻底瓦解北境铁关。',
      },
    ],
  },
  {
    id: 'ch9_gale',
    chapterIndex: 9,
    chapterNum: '第九章',
    title: '苍岚风峡',
    subtitle: '穿风接刃 · 顺风飙驰 · 暴风骑阵斩首',
    hero: 'gale',
    available: false,
    traitNote: '指定出战：风镰（免解锁满配试炼筹备中 · 骑士本体于荣耀大道 1140 杯解锁）',
    acts: [
      {
        badge: '第一幕',
        title: '顺风掠峡',
        goal: '铺设风轨截击 3 骑风峡快马',
        goalTone: 'flag',
        desc: '铺开风轨获得破限极速与翻倍转向灵敏度，投出旋镰回程拉拽快马并骑马接刃刷步。',
      },
      {
        badge: '第二幕',
        title: '燕返穿岚',
        goal: '折跃越涧拔除 2 座风暴风眼塔',
        goalTone: 'siege',
        desc: '令旋镰穿过游走龙卷扩大狂风巨刃，随刀施展燕返瞬身切入高台环斩破塔。',
      },
      {
        badge: '第三幕',
        title: '暴风骑阵',
        goal: '击败主帅【苍岚飓风领主】',
        goalTone: 'boss',
        desc: '开启暴风骑阵以三柄公转巨镰持续绞杀飓风领主，风爆收割终结试炼。',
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

/** 返回挑战指定章节前尚未完成的首个前置章节；第一章或前置章节均已通关时返回 null。 */
export function prerequisiteChapterFor(
  chapterId: CampaignChapterId,
  hasCleared: (id: CampaignChapterId) => boolean,
): CampaignChapterMeta | null {
  const idx = CAMPAIGN_CHAPTERS.findIndex((c) => c.id === chapterId);
  if (idx <= 0) {
    return null;
  }
  for (let i = 0; i < idx; i += 1) {
    const prev = CAMPAIGN_CHAPTERS[i];
    if (prev && !hasCleared(prev.id)) {
      return prev;
    }
  }
  return null;
}

/** 判断指定战役章节当前是否已开放且已完成全部前置章节挑战。 */
export function canChallengeCampaignChapter(
  chapterId: CampaignChapterId,
  hasCleared: (id: CampaignChapterId) => boolean,
): boolean {
  const ch = campaignChapterById(chapterId);
  return ch.available && prerequisiteChapterFor(ch.id, hasCleared) === null;
}

export type PveObjectiveMarker = {
  id: string;
  kind:
    | 'flag'
    | 'cart'
    | 'gate'
    | 'scout'
    | 'boss'
    | 'chain'
    | 'railCart'
    | 'astrolabe'
    | 'jammer'
    | 'polarityTwin';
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
  hudActiveLabel?: string;
  hudDoneLabel?: string;
  hudFailLabel?: string;
  resultLabel?: string;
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
  kind: 'morale' | 'bossChain' | 'polarityArc' | 'jamBeam';
};

export type PveGateLock = {
  index: 0 | 1;
  x: number;
  y: number;
  broken: boolean;
};

export type PveVoidPit = {
  x: number;
  y: number;
  radius: number;
};

export type PveEscortHudState = {
  x: number;
  y: number;
  startX: number;
  goalX: number;
  progress: number;
  hp: number;
  maxHp: number;
  boosted: boolean;
  jammed: boolean;
  repairing: boolean;
};

export type PveTutorialStepId = 0 | 1 | 2 | 3 | 4 | 5;

export type PveTutorialHudState = {
  stepIndex: PveTutorialStepId;
  totalSteps: 6;
  badge: string;
  title: string;
  keySlot: 0 | 1 | 2 | 3 | 4 | 5;
  keyLabel: string;
  skillName: string;
  step1Text: string;
  step2Text: string;
  subTip: string;
  targetRemain: number;
  targetTotal: number;
};

export type PveSnapshot = {
  chapterId: CampaignChapterId;
  chapterTitle: string;
  hero: HeroId;
  act: PveActId;
  actIndex: 1 | 2 | 3;
  actBadge: string;
  objectiveTitle: string;
  objectiveTone: PveGoalTone;
  objectiveCountText: string;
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
  voidPits?: readonly PveVoidPit[];
  escort?: PveEscortHudState | null;
  tutorial?: PveTutorialHudState | null;
};
