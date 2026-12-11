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
    subtitle: '越阵拔旗 · 爆炎轰门 · 智破重锤督军',
    hero: 'hook',
    available: true,
    traitNote: '指定出战：钩刺（关卡内全技能强化激活 · 通关开启第二章【磁环】试炼，皇冠宝箱 +1）',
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
    traitNote: '指定出战：磁环（全图开放无门锁 · 外墙超导磁轨 + 4 座虚空磁渊地形秒杀 + 阴阳双子互撞湮灭 · 通关永久解锁骑士【磁环】）',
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
    subtitle: '铁砧弹反迎锋 · 熔壕定锚碎槌 · 硬撼破城巨像',
    hero: 'nail',
    available: true,
    traitNote:
      '指定出战：钉壳（全图熔炉铁城 · 中央铁砧刺盾弹反狼骑冲锋 + 3 座赤焰火壕钉锚破槌 + 刺盾硬撼弹反破城巨像 · 通关永久解锁骑士【钉壳】）',
    acts: [
      {
        badge: '第一幕',
        title: '铁砧迎锋 · 刺盾反震',
        goal: '护卫孤城铁砧，【刺盾/钉锚】反震击溃 6 骑破城狼骑',
        goalTone: 'flag',
        desc: '驻守中央铁砧迎着红毯冲锋线开【刺盾】正面弹反秒崩狼骑（返还冷却），或投【钉锚/铁锚】绊马接【顶冲】破锚！',
      },
      {
        badge: '第二幕',
        title: '熔壕断槌 · 破锚爆破',
        goal: '在赤焰火壕内【钉锚】锁住并轰碎 3 辆重型攻城槌',
        goalTone: 'siege',
        desc: '开【甲垒】踏火壕获熔火淬甲；趁攻城槌驶入火壕瞬间用【钉锚 / 铁壁撼地】将其钉死烧脆，接【顶冲】触发破锚巨爆！',
      },
      {
        badge: '第三幕',
        title: '铁壁硬撼 · 破城巨像【玄罡】',
        goal: '【刺盾】弹反碾冲或【钉锚+顶冲】破甲击败【破城巨像·玄罡】',
        goalTone: 'boss',
        desc: '巨像狂暴碾冲时正面开【刺盾】硬撼弹反崩甲（披【甲垒】同步弹反一击直接打空架势），重踏散热时【钉锚+顶冲】轰穿熔核！',
      },
    ],
  },
  {
    id: 'ch4_chain',
    chapterIndex: 4,
    chapterNum: '第四章',
    title: '圣链誓约',
    subtitle: '援勾拽离死域 · 盾脉驭魔断咏 · 均血天平圣裁',
    hero: 'chain',
    available: true,
    traitNote:
      '指定出战：链生（全开放沉沦圣堂 · 【援勾】拽救死域残血圣骑并用【愈链/信标】唤醒助战 + 【盾脉】寄生冥驹穿雾配【扰锋】沉默断咏 + 【均血】天平逆转破防 · 通关永久解锁骑士【链生】）',
    acts: [
      {
        badge: '第一幕',
        title: '圣链救赎 · 拽离死域',
        goal: '【援勾】拽出暗蚀死域并用【愈链/信标】唤醒 3 名誓约圣骑',
        goalTone: 'flag',
        desc: '对困于暗蚀死域的残血友军放【3·援勾】一把拽出毒圈，再以【1·愈链 / 圣链信标】奶满唤醒其跨枪助战（对满血圣骑放【援勾】可隔场瞬飞）！',
      },
      {
        badge: '第二幕',
        title: '盾脉驭魔 · 扰锋断咏',
        goal: '【盾脉】寄生冥驹穿雾，【扰锋】沉默打断并讨伐 3 名禁咒主祭',
        goalTone: 'siege',
        desc: '对巡弋的暗影冥驹放【2·盾脉】寄生搭车无视暗雾直切祭坛（二段破脉爆裂），趁主祭吟唱时放【4·扰锋】沉默触发禁咒反噬破衣（×2.4 易伤）！',
      },
      {
        badge: '第三幕',
        title: '血契天平 · 堕落圣裁官【莫德雷德】',
        goal: '以【均血】天平审判或【扰锋/援勾】断契击败【莫德雷德】',
        goalTone: 'boss',
        desc: '站入残血赎罪骑与高血首领之间开【5·均血】一击拉平天平直接轰空 100 架势破防！亦可用【4·扰锋】沉默断咏、【3·援勾】拽救祭品断契或【2·盾脉】贴身躲斩！',
      },
    ],
  },
  {
    id: 'ch5_arc',
    chapterIndex: 5,
    chapterNum: '第五章',
    title: '暗夜惊雷',
    subtitle: '虚影穿阵折跃 · 侧闪绕背爆印 · 千雷看破真身',
    hero: 'arc',
    available: true,
    traitNote:
      '指定出战：闪弧（全开放夜幕雷林 · 【虚影】无视雷网扫射与滚雷 + 空地【雷影信标】配【侧闪】远距折跃潜袭 + 【侧闪】绕背配【回印+掠刃】双刺破除正面玄盾 + 【千雷穿影】三段瞬斩看破影刃分身 · 通关永久解锁骑士【闪弧】）',
    acts: [
      {
        badge: '第一幕',
        title: '雷影潜袭 · 虚影穿阵',
        goal: '开【虚影】或【雷影信标+侧闪】潜入拔除 3 座暗哨雷烽台',
        goalTone: 'flag',
        desc: '化身【4·虚影】无伤穿透旋转雷网扫射扇与巡天滚雷球，或隔阵向空地投【3·雷影信标】接【1·侧闪】远距折跃直取 3 座暗哨雷烽台（零警报潜袭返还虚影冷却并蓄能）！',
      },
      {
        badge: '第二幕',
        title: '绕背破盾 · 掠刃爆印',
        goal: '【侧闪】瞬移绕背并【回印+掠刃】连刺摧毁 3 辆玄盾连弩车',
        goalTone: 'siege',
        desc: '玄盾连弩车正面巨盾免疫 88% 伤害！对其施放【1·侧闪】瞬闪至车尾雷晶弱点破甲，衔接【3·回印】与【2·掠刃】重置枪尖连刺引爆惊雷破印！',
      },
      {
        badge: '第三幕',
        title: '千雷破幻 · 暗夜影刃统领【影牙】',
        goal: '看穿真身背刺或开【千雷穿影/虚影】破幻击败【影牙】',
        goalTone: 'boss',
        desc: '影牙结成三影分身阵时，开启【5·千雷穿影】三段瞬斩横扫幻象一击满破防，或开【4·虚影】滑切戳破假身、认准脚下雷核真身【1·侧闪】背刺爆印！',
      },
    ],
  },
  {
    id: 'ch6_well',
    chapterIndex: 6,
    chapterNum: '第六章',
    title: '荒原猎阵',
    subtitle: '立桩绊马锁峡 · 易位诱入铁夹 · 天罗巨网缚王',
    hero: 'well',
    available: true,
    traitNote:
      '指定出战：井绳（全开放断崖猎谷 · 【索桩+回索】跨道拉线绊翻狂奔突围骑配【索爆】双心绞杀 + 踏上捕兽铁夹坑放【易位】将铁障重炮官直接换入巨夹破甲 + 【天罗锁井】与绊马索掀翻狂暴兽王 · 通关永久解锁骑士【井绳】）',
    acts: [
      {
        badge: '第一幕',
        title: '绊马锁峡 · 双心索爆',
        goal: '架设【索桩+回索】绊马线拦截全歼 6 骑突围掠夺骑',
        goalTone: 'flag',
        desc: '突围掠夺骑疾奔向东侧逃亡山口且冲势减伤 80%！横跨峡道投【3·索桩】待其过线按【4·回索】一把绊翻破甲（×2.4 易伤），紧接【1·索爆】双心共振清场！',
      },
      {
        badge: '第二幕',
        title: '移形易位 · 铁夹诱捕',
        goal: '踏入捕兽铁夹坑放【易位】诱捕拔除 3 名铁障重炮官',
        goalTone: 'siege',
        desc: '铁障重炮官驻守金铁堡圈内减伤 90% 且免疫推撞！踏上堡外捕兽铁夹坑施放【2·易位】与重炮官互换坐标，将其直接换进巨夹咬碎护甲（×2.5 易伤）！',
      },
      {
        badge: '第三幕',
        title: '天罗缚兽 · 狂暴巨角兽王【饕鬃】',
        goal: '以【天罗锁井】、【回索】绊倒冲锋或【易位】换夹击败【饕鬃】',
        goalTone: 'boss',
        desc: '投【5·天罗锁井】巨网聚拢定身一击满破防，或在兽王直线狂奔冲撞时横拉【3·索桩+4·回索】将其当场绊翻满破（亦可站铁夹坑开【2·易位】诱夹削韧），再接【1·索爆】双心轰杀！',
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
    available: true,
    traitNote: '指定出战：镜卫（关卡内全技能强化激活 · 通关本章解锁骑士【镜卫】并开启第八章试炼，皇冠宝箱 +1）',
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
    available: true,
    traitNote: '指定出战：撼地（关卡内全技能强化激活 · 通关本章解锁骑士【撼地】并开启第九章试炼，皇冠宝箱 +1）',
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
    available: true,
    traitNote: '指定出战：疾岚（关卡内全技能强化激活 · 通关终章解锁骑士【疾岚】，完成九骑全集结，皇冠宝箱 +1）',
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
