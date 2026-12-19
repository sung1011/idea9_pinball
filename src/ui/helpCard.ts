import {
  DEFAULT_MATCH_MODE,
  isArenaBrawlMode,
  isBombTagMode,
  isBounty8Mode,
  isEightKill,
  isFourTeamsMode,
  isIronRallyMode,
  isIronRoyaleMode,
  isKofDuelMode,
  isPveMode,
  isRingTiltMode,
  isRoyalPinballMode,
  isRoyalPoloMode,
  type MatchModeId,
} from '../core/matchMode';
import type { HeroId } from '../heroes/heroIds';

export type HelpCard = {
  open: () => void;
  close: () => void;
  isOpen: () => boolean;
  setHero: (hero: HeroId) => void;
  setMode: (mode: MatchModeId) => void;
};

export type HelpCardOpts = {
  onOpen?: () => void;
};

export const HELP_SHARED_LINES = [
  '骑士自动滑行，点地或摇杆只调整朝向；电脑用鼠标瞄准。',
  '技能按一下瞄准，再按一次释放；长按技能键查看效果。',
  '枪尖命中才造成普攻伤害，身体相撞只弹开。',
  '被击破后 8 秒回场，回场后 2 秒无敌。',
] as const;

export const HELP_ARENA_BRAWL_LINE =
  '破阵擂台：击破敌骑或将其推入四边烈焰熔坑直接秒杀，拾取战意金球减冷却并快充必杀，先夺 6 杀获胜（3 秒快返场）。';
export const HELP_EIGHT_KILL_LINE = '八杀：先到 8 杀获胜，时间到比杀数。';
export const HELP_KOF_DUEL_LINE =
  '三骑车轮擂：1v1 宿命单挑，双方各排定「先锋 / 中坚 / 主将」3 骑顺位；胜者保留残血并获「凯旋回气」迎接敌方下一骑，连破 3 骑获胜！';
export const HELP_CONTROL_POINT_LINE =
  '圣坛：占领移动圣坛或高速撞钟将其推向敌门，推抵终点立即获胜，时间到比推进距离。';
export const HELP_ROYAL_POLO_LINE = '皇家马球：撞击或枪尖抽射战球攻入敌门，先入 3 球获胜。';
export const HELP_FOUR_TEAMS_LINE =
  '四军争霸：大地图 4 队混战（视角不缩放），战鼓烈焰缩圈，击破与圣物先夺 12 分获胜。';
export const HELP_BOUNTY8_LINE =
  '八骑赏金：8 骑各自为战（开局头顶 100 赏金），按双方赏金差 Elo 猎杀掠金并回血充能，先达 300 夺魁（前 3 获胜）。';
export const HELP_IRON_ROYALE_LINE =
  '铁骑吃鸡：8 骑大地图开箱/猎杀掉落战利品印记触发三选一进化（5 流派 21 词条，含铁蒺藜绊/重锚锁域反机动克制，选卡自动 0.18× 缓时保护，可点选或按 Q/E/R）；前 35 秒享 1 次断鞍复活，随后烈焰缩圈并空投圣王金箱，最后 1 骑夺魁（前 3 获胜）。';
export const HELP_IRON_RALLY_LINE =
  '铁蹄狂飙（娱乐玩法 · 不扣杯）：8 骑大地图顺时针环形赛道竞速 3 圈！贴金铆弯道弹墙漂移加速，踩青岚顺风带飙至 10.2 速，紧跟前车吃尾流破风；技能互坑击破 3 秒检查点回档，先完赛夺魁（前 3 获胜）！';
export const HELP_BOMB_TAG_LINE =
  '炙弹传劫：8 骑同屏热山芋淘汰赛！开局 6 人以上同时点燃 2 顶火焰王冠，持弹者享 +26% 移速与 +32% 转向，撞击或任意技能命中即可把炙弹甩给对手（自己获 1.15 秒传弹免疫）；残余 ≤2 秒惊险甩锅保底续命至 2.2 秒并获额外必杀充能；普攻不致死，仅火冠归零引爆淘汰且随淘汰缩圈灼烧，最后幸存夺魁（前 3 获胜）！';
export const HELP_ROYAL_PINBALL_LINE =
  '圣殿弹珠台（娱乐玩法 · 不扣杯）：4 骑同台弹珠乱斗（前 2 名获胜）！撞响 5 座皇家金钟与 3 组圣徽翻牌叠 ×5 连击倍率，清组续时 +4 秒并激活中央圣箱 Jackpot，能量满引爆 10 秒 FEVER 召白银副弹珠；开放普攻与技能互坑，击破对手 3 秒快返场并掠夺 +400 分与 FEVER 充能！';
export const HELP_RING_TILT_LINE =
  '疾驰挑金环（娱乐玩法 · 不扣杯）：4 骑同屏抢环互坑赛（90 秒，前 2 名获胜）！枪尖顺地面箭头高速挑穿悬空彩环得分，偏心 ≤0.45 格触发心眼 ×1.5 并提速，马身漂移甩枪触发侧滑绝技 +50%；开放普攻与技能伤血抢环，击破对手 3 秒快返场并断连掠夺 +150 分！';
export const HELP_PVE_CH1_LINE =
  '战役·第一章（铁索断关）：指定满强化钩刺出战，冲阵撞飞步卒，依次拔除 3 座帅旗、推爆炎火油车轰开玄铁营门，诱使重锤督军撞柱或钩矛扯断铁链破防斩首！';
export const HELP_PVE_CH2_LINE =
  '战役·第二章（星磁双极）：指定满强化磁环出战，外环超导磁轨开【壁行】极速撞爆 4 列环城磁暴车，【辉环】罩护星盘车并用【斥波/沉磁井】推敌坠入虚空磁渊秒杀，最终推吸阴阳双子相撞触发正负湮灭破防！';
export const HELP_PVE_CH3_LINE =
  '战役·第三章（玄甲孤城）：指定满强化钉壳出战，驻守中央孤城铁砧迎着红毯冲锋线开【刺盾】正面弹反秒崩 6 骑破城狼骑，开【甲垒】入火壕并用【钉锚+顶冲】烧脆轰碎 3 辆重型攻城槌，最终硬撼弹反【破城巨像·玄罡】！';
export const HELP_PVE_CH4_LINE =
  '战役·第四章（圣链誓约）：指定满强化链生出战，第一幕用【援勾】将 3 名受难誓约骑拽出蚀骨腐潭并以【愈链/圣链信标】治愈唤醒助战；第二幕用【盾脉】贴附冥影魔驹免疫荆棘暗瘴直扑祭坛，施放【扰锋】沉默断咏破功 3 名暗咏祭司；第三幕借【均血】百分比天平神圣审判或【援勾】断契击败【堕落圣裁官·莫德雷德】！';
export const HELP_PVE_CH5_LINE =
  '战役·第五章（暗夜惊雷）：指定满强化闪弧出战，第一幕化身【虚影】穿透雷网扫射与滚雷球，或投空地【雷影信标】接【侧闪】折跃拔除 3 座暗哨雷烽台；第二幕对正面无敌的玄盾连弩车施放【侧闪】瞬闪车尾弱点破甲，衔接【回印+掠刃】双刺爆印；第三幕冲入三影分身阵开【千雷穿影】三段瞬斩或认准脚下雷核真身背刺击败【暗夜影刃统领·影牙】！';
export const HELP_PVE_CH6_LINE =
  '战役·第六章（荒原猎阵）：指定满强化井绳出战，第一幕横跨峡道投【索桩】拉紧【回索】绊马线绊翻 6 骑东逃突围掠夺骑并以【索爆】双心绞杀；第二幕骑马踏上捕兽铁夹坑施放【易位】将 3 名堡圈内的铁障重炮官直接换进巨夹碎甲；第三幕投【天罗锁井】巨网或横拉【索桩+回索】绊翻冲锋击败【狂暴巨角兽王·饕鬃】！';
export const HELP_PVE_CH7_LINE =
  '战役·第七章（棱镜圣堂）：指定满强化镜卫出战，第一幕立【镜壁】配合【反棱】反弹圣堂弩机与浮游炮，第二幕借【折闪】穿壁突袭棱镜法阵并拦截秘银信使，第三幕【碎镜】破甲或【双镜回廊】折跃轰杀【圣堂审判魔像】！';
export const HELP_PVE_CH8_LINE =
  '战役·第八章（裂岳破城）：指定满强化撼地出战，第一幕以【裂波】震碎重盾步兵方阵，第二幕施放【踏岳】跃过黑曜拒马壕沟粉碎攻城弩并截杀重甲冲车，第三幕【横扫】将【黑曜熔岩督军】轰撞石壁眩晕接【天崩地裂】斩首！';
export const HELP_PVE_CH9_LINE =
  '战役·第九章（苍岚风峡）：指定满强化疾岚出战，第一幕铺设【顺风带】极速冲阵穿袭风峡轻骑，第二幕掷出【回旋风刃】接【燕返】瞬闪穿障斩落高台风语者并追猎金羽灵鹿，第三幕开启【飓风眼】聚拢击败【苍岚飓风领主】！';
export const HELP_PVE_CH10_LINE =
  '战役·第十章（星穹折镜）：指定满强化折星出战，第一幕借边墙、石柱与【3·弹力斜板】折射【1·折角飞梭】击碎 3 座星棱光塔，第二幕用【2·锁舵镖】锁死 3 骑星轨铁骑撞壁/撞板破甲并追猎星穹流光鹿，第三幕以斜板与锁舵反震破防、开【4·星轨狂飙】台球式连弹斩落【星穹裁决者】！';
export const HELP_PVE_TUTORIAL_LINE =
  '新手引导（钩刺 3 主动 + 1 被动 + 必杀特训）：鼠标指引战马冲锋；按数字键 1–3 施放主动技、4 / Space 释放必杀，被动【蓄势弹射】无需按键自动触发，点击鼠标左键（或再按同键）释放，右键取消。';

export function helpLines(mode: MatchModeId): readonly [string, string, string, string, string] {
  const modeLine = isArenaBrawlMode(mode)
    ? HELP_ARENA_BRAWL_LINE
    : isKofDuelMode(mode)
      ? HELP_KOF_DUEL_LINE
      : isEightKill(mode)
        ? HELP_EIGHT_KILL_LINE
        : isRoyalPoloMode(mode)
          ? HELP_ROYAL_POLO_LINE
          : isFourTeamsMode(mode)
            ? HELP_FOUR_TEAMS_LINE
            : isBounty8Mode(mode)
              ? HELP_BOUNTY8_LINE
              : isIronRoyaleMode(mode)
                ? HELP_IRON_ROYALE_LINE
                : isIronRallyMode(mode)
                  ? HELP_IRON_RALLY_LINE
                  : isBombTagMode(mode)
                    ? HELP_BOMB_TAG_LINE
                    : isRoyalPinballMode(mode)
                      ? HELP_ROYAL_PINBALL_LINE
                      : isRingTiltMode(mode)
                        ? HELP_RING_TILT_LINE
                        : mode === 'pveTutorial'
                    ? HELP_PVE_TUTORIAL_LINE
                : mode === 'pveCh2'
                  ? HELP_PVE_CH2_LINE
                  : mode === 'pveCh3'
                    ? HELP_PVE_CH3_LINE
                    : mode === 'pveCh4'
                      ? HELP_PVE_CH4_LINE
                      : mode === 'pveCh5'
                        ? HELP_PVE_CH5_LINE
                        : mode === 'pveCh6'
                          ? HELP_PVE_CH6_LINE
                          : mode === 'pveCh7'
                            ? HELP_PVE_CH7_LINE
                            : mode === 'pveCh8'
                              ? HELP_PVE_CH8_LINE
                              : mode === 'pveCh9'
                                ? HELP_PVE_CH9_LINE
                                : mode === 'pveCh10'
                                  ? HELP_PVE_CH10_LINE
                                  : isPveMode(mode)
                                    ? HELP_PVE_CH1_LINE
                                    : HELP_CONTROL_POINT_LINE;
  return [
    HELP_SHARED_LINES[0],
    HELP_SHARED_LINES[1],
    HELP_SHARED_LINES[2],
    HELP_SHARED_LINES[3],
    modeLine,
  ];
}

/** 顶右 `?` 与设置「怎么玩」打开同一份说明卡；点空白或关闭钮收起。 */
export function createHelpCard(host: HTMLElement, opts?: HelpCardOpts): HelpCard {
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'helpFab';
  fab.textContent = '?';
  fab.setAttribute('data-touch-control', '');
  fab.setAttribute('aria-label', '怎么玩');
  fab.setAttribute('aria-haspopup', 'dialog');
  fab.setAttribute('aria-expanded', 'false');

  const overlay = document.createElement('div');
  overlay.className = 'helpOverlay';
  overlay.setAttribute('data-touch-control', '');

  const card = document.createElement('div');
  card.className = 'helpCard';

  const head = document.createElement('div');
  head.className = 'helpCardHead';
  const title = document.createElement('h2');
  title.textContent = '怎么玩';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'helpCardClose';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '关闭说明');
  head.append(title, closeBtn);

  const body = document.createElement('div');
  body.className = 'helpCardBody';

  let currentHero: HeroId = 'hook';
  let currentMode: MatchModeId = DEFAULT_MATCH_MODE;

  const fillBody = (hero: HeroId, mode: MatchModeId): void => {
    currentHero = hero;
    currentMode = mode;
    body.replaceChildren();
    const block = document.createElement('section');
    block.className = 'helpCardBlock';
    const list = document.createElement('ul');
    for (const line of helpLines(mode)) {
      const item = document.createElement('li');
      item.textContent = line;
      list.appendChild(item);
    }
    block.appendChild(list);
    body.appendChild(block);
  };

  fillBody('hook', DEFAULT_MATCH_MODE);

  card.append(head, body);
  overlay.appendChild(card);
  host.append(fab, overlay);

  const setOpen = (open: boolean): void => {
    overlay.classList.toggle('isOn', open);
    fab.classList.toggle('isOn', open);
    fab.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  const close = (): void => {
    setOpen(false);
  };

  const open = (): void => {
    opts?.onOpen?.();
    setOpen(true);
  };

  fab.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const next = !overlay.classList.contains('isOn');
    if (next) {
      open();
      return;
    }
    close();
  });
  closeBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    close();
  });
  overlay.addEventListener('pointerdown', (ev) => {
    if (ev.target === overlay) {
      ev.preventDefault();
      close();
    }
  });
  window.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key !== 'Escape' || !overlay.classList.contains('isOn')) {
        return;
      }
      ev.preventDefault();
      ev.stopImmediatePropagation();
      close();
    },
    true,
  );

  return {
    open,
    close,
    isOpen: () => overlay.classList.contains('isOn'),
    setHero: (hero) => {
      fillBody(hero, currentMode);
    },
    setMode: (mode) => {
      fillBody(currentHero, mode);
    },
  };
}
