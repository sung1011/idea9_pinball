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
  'ch10_prism',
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
  | 'bastion'
  | 'wolfChariot'
  | 'siegeRam'
  | 'bellows'
  | 'oathKnight'
  | 'cantor'
  | 'shadowSteed'
  | 'corruptFont'
  | 'martyr'
  | 'watchBeacon'
  | 'thunderRoller'
  | 'shieldBallista'
  | 'shadowCourier'
  | 'phantomClone'
  | 'outlawRider'
  | 'cliffCannon'
  | 'goldenStag'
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
  | 'act1_anvil'
  | 'act2_kilns'
  | 'act3_colossus'
  | 'act1_redemption'
  | 'act2_silence'
  | 'act3_scales'
  | 'act1_infiltrate'
  | 'act2_backstab'
  | 'act3_phantom'
  | 'act1_canyon'
  | 'act2_swaptrap'
  | 'act3_beastking'
  | 'act1_prism'
  | 'act2_refract_gate'
  | 'act3_golem'
  | 'act1_fissure_line'
  | 'act2_trench_leap'
  | 'act3_warlord'
  | 'act1_slipstream_hunt'
  | 'act2_cyclone_towers'
  | 'act3_stormlord'
  | 'act1_ricochet_targets'
  | 'act2_steer_lock'
  | 'act3_astral_king'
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

/** 英雄战役九骑列传：完成首局「八杀」后开启，逐章通关解锁对应骑士（关卡内指定对应英雄满强化出战）。 */
export const CAMPAIGN_CHAPTERS: readonly CampaignChapterMeta[] = [
  {
    id: 'ch1_hook',
    chapterIndex: 1,
    chapterNum: '第一章',
    title: '铁索断关',
    subtitle: '拔旗 · 轰门 · 斩铁屠',
    hero: 'hook',
    available: true,
    traitNote: '满强化钩刺出战 · 皇冠 +1',
    acts: [
      {
        badge: '第一幕',
        title: '越阵拔旗',
        goal: '拔除 3 座敌营帅旗',
        goalTone: 'flag',
        desc: '【钩矛】越盾勾鼓官，【盾冲】破重盾。',
      },
      {
        badge: '第二幕',
        title: '爆炎轰门',
        goal: '推火油车轰碎玄铁营门',
        goalTone: 'siege',
        desc: '【盾冲/蓄势】推火油车破门锁，【钩矛】截快马。',
      },
      {
        badge: '第三幕',
        title: '主帅决战',
        goal: '击败主帅【铁屠】',
        goalTone: 'boss',
        desc: '诱撞石柱崩甲，或【钩矛】直断护法铁链。',
      },
    ],
  },
  {
    id: 'ch2_ring',
    chapterIndex: 2,
    chapterNum: '第二章',
    title: '星磁双极',
    subtitle: '猎车 · 护航 · 湮双子',
    hero: 'ring',
    available: true,
    traitNote: '满强化磁环出战 · 通关解锁磁环',
    acts: [
      {
        badge: '第一幕',
        title: '环城猎车',
        goal: '追猎 4 列环城磁暴车',
        goalTone: 'flag',
        desc: '贴外墙开【壁行】撞爆，或【囚环】急停。',
      },
      {
        badge: '第二幕',
        title: '天枢护航',
        goal: '护送星盘车抵坛',
        goalTone: 'siege',
        desc: '【辉环】罩车提速，【斥波/沉磁井】推敌坠渊。',
      },
      {
        badge: '第三幕',
        title: '阴阳双子',
        goal: '撞爆并击败【阴阳双子】',
        goalTone: 'boss',
        desc: '【斥波/沉磁井】令双子相撞湮灭破防。',
      },
    ],
  },
  {
    id: 'ch3_nail',
    chapterIndex: 3,
    chapterNum: '第三章',
    title: '玄甲孤城',
    subtitle: '弹反 · 熔壕 · 撼巨像',
    hero: 'nail',
    available: true,
    traitNote: '满强化钉壳出战 · 通关解锁钉壳',
    acts: [
      {
        badge: '第一幕',
        title: '铁砧迎锋',
        goal: '弹反击溃 6 骑破城狼骑',
        goalTone: 'flag',
        desc: '迎红毯开【刺盾】弹反，【钉锚】绊马。',
      },
      {
        badge: '第二幕',
        title: '熔壕断槌',
        goal: '火壕锁毁 3 辆攻城槌',
        goalTone: 'siege',
        desc: '【甲垒】入壕，【钉锚】锁槌接【顶冲】爆破。',
      },
      {
        badge: '第三幕',
        title: '破城巨像',
        goal: '击败【破城巨像·玄罡】',
        goalTone: 'boss',
        desc: '碾冲时【刺盾】弹反，散热时【钉锚+顶冲】破核。',
      },
    ],
  },
  {
    id: 'ch4_chain',
    chapterIndex: 4,
    chapterNum: '第四章',
    title: '圣链誓约',
    subtitle: '救赎 · 断咏 · 天平裁决',
    hero: 'chain',
    available: true,
    traitNote: '满强化链生出战 · 通关解锁链生',
    acts: [
      {
        badge: '第一幕',
        title: '圣链救赎',
        goal: '拽救并唤醒 3 名誓约圣骑',
        goalTone: 'flag',
        desc: '【援勾】拽出毒圈，【愈链】奶满助战。',
      },
      {
        badge: '第二幕',
        title: '盾脉断咏',
        goal: '断咏讨伐 3 名禁咒主祭',
        goalTone: 'siege',
        desc: '【盾脉】寄生冥驹穿雾，【扰锋】沉默断法。',
      },
      {
        badge: '第三幕',
        title: '血契天平',
        goal: '击败【莫德雷德】',
        goalTone: 'boss',
        desc: '站残血友军与首领间开【均血】破防，【扰锋】断咏。',
      },
    ],
  },
  {
    id: 'ch5_arc',
    chapterIndex: 5,
    chapterNum: '第五章',
    title: '暗夜惊雷',
    subtitle: '潜袭 · 绕背 · 破幻斩影',
    hero: 'arc',
    available: true,
    traitNote: '满强化闪弧出战 · 通关解锁闪弧',
    acts: [
      {
        badge: '第一幕',
        title: '雷影潜袭',
        goal: '潜袭拔除 3 座雷烽台',
        goalTone: 'flag',
        desc: '【虚影】穿雷网，或【信标+侧闪】折跃。',
      },
      {
        badge: '第二幕',
        title: '绕背破盾',
        goal: '绕背摧毁 3 辆玄盾弩车',
        goalTone: 'siege',
        desc: '【侧闪】绕背破甲，【回印+掠刃】连刺。',
      },
      {
        badge: '第三幕',
        title: '千雷破幻',
        goal: '破幻击败【影牙】',
        goalTone: 'boss',
        desc: '【千雷】三连破幻，或【侧闪】背刺雷核真身。',
      },
    ],
  },
  {
    id: 'ch6_well',
    chapterIndex: 6,
    chapterNum: '第六章',
    title: '荒原猎阵',
    subtitle: '绊马 · 换夹 · 天罗缚王',
    hero: 'well',
    available: true,
    traitNote: '满强化井绳出战 · 通关解锁井绳',
    acts: [
      {
        badge: '第一幕',
        title: '绊马锁峡',
        goal: '绊马拦截 6 骑突围骑',
        goalTone: 'flag',
        desc: '跨道【索桩+回索】绊翻破甲，【索爆】清场。',
      },
      {
        badge: '第二幕',
        title: '铁夹诱捕',
        goal: '铁夹诱捕 3 名重炮官',
        goalTone: 'siege',
        desc: '踩铁夹坑放【易位】互换破甲。',
      },
      {
        badge: '第三幕',
        title: '天罗缚兽',
        goal: '击败【巨角兽王·饕鬃】',
        goalTone: 'boss',
        desc: '【天罗锁井】或【回索】绊翻破防，接【索爆】。',
      },
    ],
  },
  {
    id: 'ch7_mirror',
    chapterIndex: 7,
    chapterNum: '第七章',
    title: '棱镜圣堂',
    subtitle: '折光 · 镜壁 · 魔像审判',
    hero: 'mirror',
    available: true,
    traitNote: '满强化镜卫出战 · 通关解锁镜卫',
    acts: [
      {
        badge: '第一幕',
        title: '折光化刃',
        goal: '折光摧毁 3 座棱晶塔',
        goalTone: 'flag',
        desc: '【折光】吸射线反震，【反照】轰塔。',
      },
      {
        badge: '第二幕',
        title: '镜壁折跃',
        goal: '镜壁击碎 2 座圣盾塔',
        goalTone: 'siege',
        desc: '立【镜壁】弹回激光，或对镜壁放【反照】。',
      },
      {
        badge: '第三幕',
        title: '圣镜棱光',
        goal: '击败【圣堂审判魔像】',
        goalTone: 'boss',
        desc: '立【镜壁】拦冲破防，【棱光】齐射。',
      },
    ],
  },
  {
    id: 'ch8_quake',
    chapterIndex: 8,
    chapterNum: '第八章',
    title: '裂岳破城',
    subtitle: '裂地 · 越壕 · 陨星撞关',
    hero: 'quake',
    available: true,
    traitNote: '满强化撼地出战 · 通关解锁撼地',
    acts: [
      {
        badge: '第一幕',
        title: '裂地震障',
        goal: '震塌 3 座玄铁拒马垒',
        goalTone: 'flag',
        desc: '【裂地】震塌拒马余震，【横扫】清卫。',
      },
      {
        badge: '第二幕',
        title: '踏岳越壕',
        goal: '越壕摧毁 2 座投石巨台',
        goalTone: 'siege',
        desc: '【踏岳】飞跃深壕破甲，【战吼】重击。',
      },
      {
        badge: '第三幕',
        title: '陨星贯阵',
        goal: '击败【黑曜熔岩督军】',
        goalTone: 'boss',
        desc: '【陨星】顶撞城墙石柱碎壁破防。',
      },
    ],
  },
  {
    id: 'ch9_gale',
    chapterIndex: 9,
    chapterNum: '第九章',
    title: '苍岚风峡',
    subtitle: '风轨 · 燕返 · 暴风斩首',
    hero: 'gale',
    available: true,
    traitNote: '满强化疾岚出战 · 通关解锁疾岚',
    acts: [
      {
        badge: '第一幕',
        title: '顺风掠峡',
        goal: '风轨截杀 3 骑传令骑',
        goalTone: 'flag',
        desc: '【风轨】飙速追击，【旋镰】拉拽接刃。',
      },
      {
        badge: '第二幕',
        title: '燕返穿岚',
        goal: '破盾拔除 2 座风眼塔',
        goalTone: 'siege',
        desc: '【旋镰/燕返/风眼】破逆风罩，贴身碎核。',
      },
      {
        badge: '第三幕',
        title: '暴风骑阵',
        goal: '击败【苍岚飓风领主】',
        goalTone: 'boss',
        desc: '开【飓风眼】贴身绞杀，【燕返】躲突刺。',
      },
    ],
  },
  {
    id: 'ch10_prism',
    chapterIndex: 10,
    chapterNum: '第十章',
    title: '星穹折镜',
    subtitle: '折梭 · 锁舵 · 星轨斩王',
    hero: 'prism',
    available: true,
    traitNote: '满强化折星出战 · 通关解锁折星',
    acts: [
      {
        badge: '第一幕',
        title: '折梭破盾',
        goal: '折角击碎 3 座星棱光塔',
        goalTone: 'flag',
        desc: '【飞梭】借墙/【斜板】折返破盾，【弹壁】蓄锋。',
      },
      {
        badge: '第二幕',
        title: '锁舵撞壁',
        goal: '锁舵撞毁 3 骑星轨铁骑',
        goalTone: 'siege',
        desc: '【锁舵】迫敌直撞边墙/【斜板】破甲，追猎流光鹿。',
      },
      {
        badge: '第三幕',
        title: '星轨斩王',
        goal: '击败【星穹裁决者】',
        goalTone: 'boss',
        desc: '【斜板/锁舵】断星冲破防，开【星轨狂飙】连弹。',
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
    | 'polarityTwin'
    | 'bastion'
    | 'wolfChariot'
    | 'siegeRam'
    | 'bellows'
    | 'oathKnight'
    | 'cantor'
    | 'shadowSteed'
    | 'corruptFont'
    | 'martyr'
    | 'watchBeacon'
    | 'shieldBallista'
    | 'shadowCourier'
    | 'phantomClone'
    | 'outlawRider'
    | 'cliffCannon'
    | 'goldenStag'
    | 'resonator';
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
  kind:
    | 'morale'
    | 'bossChain'
    | 'polarityArc'
    | 'jamBeam'
    | 'quenchBeam'
    | 'bloodPact'
    | 'holyBond'
    | 'mirageTether';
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

export type PveMagmaKiln = {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  superheated: boolean;
  quenched: boolean;
};

export type PveBastionHudState = {
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  fortified: boolean;
};

export type PveBlightPool = {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  purified: boolean;
};

export type PveMiasmaRing = {
  x: number;
  y: number;
  innerRadius: number;
  outerRadius: number;
  active: boolean;
};

export type PveSweepCone = {
  x: number;
  y: number;
  radius: number;
  dirX: number;
  dirY: number;
  halfAngleRad: number;
  alerted: boolean;
};

export type PveHunterTrap = {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  armed: boolean;
  rearmRemain: number;
};

export type PveBunkerPad = {
  x: number;
  y: number;
  radius: number;
  occupied: boolean;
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
  magmaKilns?: readonly PveMagmaKiln[];
  bastion?: PveBastionHudState | null;
  blightPools?: readonly PveBlightPool[];
  miasmaRings?: readonly PveMiasmaRing[];
  sweepCones?: readonly PveSweepCone[];
  hunterTraps?: readonly PveHunterTrap[];
  bunkerPads?: readonly PveBunkerPad[];
  tutorial?: PveTutorialHudState | null;
};
