import { heroArchetypeOf } from '../heroes/heroArchetype';
import type { HeroId } from '../heroes/heroIds';
import type { CollisionHit } from './collisionDamage';
import {
  ACTIVE_RAM_WINDOW,
  BALL_RADIUS,
  FINE_TUNE_WINDOW,
  FLOOR_SPEED,
  MAX_HP,
  POTION_DAMAGE_MUL,
  POTION_SPEED_CAP,
  SPEED_CAP,
} from './constants';
import { applyHpLoss } from './hpLoss';
import {
  royaleGlobalOutgoingMul,
  royaleSpeedCapAdd,
  royaleSpeedSlowMul,
  type RoyalePerkState,
} from './royalePerks';
import { rallyAdjustedSpeedCap, type RallyRiderBuff } from './ironRallyShared';
import { BOMB_TAG_CARRIER_SPEED_MUL, type BombTagRiderState } from './bombTagShared';
import { pinballAdjustedSpeedCap, type PinballRiderBuff } from './royalPinballShared';
import { ringTiltAdjustedSpeedCap, type RingTiltRiderBuff } from './ringTiltShared';
import type { TeamId } from './teamMeta';

export type { TeamId } from './teamMeta';

let nextBallId = 1;

export type BallBody = {
  id: number;
  label: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  radius: number;
  /** 物理碰撞质量（默认 1.0；启用英雄底盘后按重装 1.35 / 轻骑 0.78 / 均衡 1.0 / 异能 0.92 分型） */
  mass: number;
  /** 是否已挂载四型英雄底盘（纯公式测试球默认 false，实战骑士阵容为 true） */
  archetypeApplied?: boolean;
  color: number;
  hp: number;
  maxHp: number;
  /** 主动撞窗口剩余秒数；>0 时技能门槛/钉壳加成等按主动撞结算 */
  activeRamRemain: number;
  /** 枪尖普攻 CD 剩余秒数；>0 时戳中不掉血、不刷新 CD */
  spearCdRemain: number;
  /** 碰撞后强拧窗口剩余秒数；窗内 120°/s，否则全程弱拧 45°/s */
  fineTuneRemain: number;
  /** 目标方向（Aim）；矛尖用 */
  aimX: number;
  aimY: number;
  hasAim: boolean;
  /** 未设则不算组队（M2 公式球仍可互伤） */
  team?: TeamId;
  /** 本队第几人（生成序，从 1 起；换英雄不换号） */
  teamSlot: number;
  inPlay: boolean;
  invincibleRemain: number;
  spawnX: number;
  spawnY: number;
  /** 硬直剩余秒数；>0 时不能进瞄/放技能，朝向冻结 */
  stunRemain: number;
  /** 最近一次硬控时间戳（技能施放器时钟）；用于 1.5s 衰减 */
  lastHardCcAt: number;
  /** 本帧摩擦倍率；急停×10，位移技飞行中为 0 */
  frictionMul: number;
  /** 技能超速（10/11/12）期间不盖帽，掉回上限后自动关 */
  allowOverCap: boolean;
  /** 冲刺等技能自己结算命中时，跳过本帧碰撞伤害避免双算 */
  suppressCombat: boolean;
  /** 英雄 kit；默认钩刺 */
  hero: HeroId;
  /** 粘壁：撞墙不反弹，沿切向滑 */
  slideWalls: boolean;
  /** 磁场剩余秒数；>0 时身周圈可见 */
  fieldRemain: number;
  /** 治疗链 HOT 剩余秒数；>0 时每秒回血 */
  healRemain: number;
  healDps: number;
  /** HOT 实际回血归属；-1 表示无施法者（不记治疗榜） */
  healSourceId: number;
  /** 愈链对敌 DoT 剩余秒数；>0 时每秒掉血 */
  burnRemain: number;
  burnDps: number;
  burnSourceId: number;
  /** 护盾脉冲剩余秒数；>0 时碰撞伤乘 shieldMul */
  shieldRemain: number;
  shieldMul: number;
  /** 盾脉贴附吸血剩余秒数 */
  leechRemain: number;
  leechTargetId: number;
  /** 打断短瞄准：施放器下帧清空 */
  aimBreak: boolean;
  /** 沉默剩余秒数；>0 时不能进瞄/放技能，仍可滑/可撞 */
  silenceRemain: number;
  /** 叠甲剩余秒数；>0 时碰撞伤乘 armorMul */
  armorRemain: number;
  armorMul: number;
  armorBroken: boolean;
  /** 甲垒主动开启的碎甲铁雨武装标记（破甲或持续结束时迸发范围铁雨） */
  armorBurstArmed: boolean;
  /** 反击刺反伤窗剩余秒数；>0 且 reflectArmed 时首次被撞反伤 */
  reflectRemain: number;
  reflectDamage: number;
  reflectOnce: boolean;
  reflectArmed: boolean;
  /** 定锚剩余秒数；>0 时跳过保底拉回。未锁定位时仍可被推，位移≥1 断钉 */
  pinRemain: number;
  pinX: number;
  pinY: number;
  pinnedByTeam?: TeamId;
  /** 硬根：速度归零并钉在 pinX/pinY，不能自行离开，仍可碰撞 */
  pinLocked: boolean;
  /** 本次定锚是否已由常规枪尖触发过破锚重伤 */
  pinShattered: boolean;
  /** 擦伤刃窗口剩余秒数 */
  grazeRemain: number;
  grazeLocks: Array<{ id: number; remain: number }>;
  /** 标记回响剩余秒数；>0 时下一次主动撞/擦伤额外伤 */
  echoMarkRemain: number;
  echoMarkSourceId: number;
  /** 虚晃无碰撞剩余秒数 */
  phaseRemain: number;
  /** 折光剩余秒数；>0 时受到的伤害 ×0.5，减免差额入反照账本 */
  refractRemain: number;
  /** 折光一技结束时的棱镜回闪武装标记 */
  refractNovaArmed: boolean;
  /** 反照账本：只记折光实际减免、裂镜自伤与镜壁反震 */
  mirrorLedger: number;
  /** 磁环斥波击退撞墙追加震伤时间窗与施法者归属 */
  waveSlamRemain: number;
  waveSlamSourceId: number;
  /** 伤害药水：枪尖与技能伤害 ×1.5 */
  potionDamageRemain: number;
  /** 加速药水：移速上限 8→10 */
  potionSpeedRemain: number;
  /** 护盾药水剩余秒；吸收量见 potionShieldHp */
  potionShieldRemain: number;
  potionShieldHp: number;
  /** 钩刺盾冲科技护盾：与药水盾独立，再触发重置不叠加 */
  hookShoveShieldRemain: number;
  hookShoveShieldHp: number;
  /** 被钩刺【钩矛】收绳拉回中的剩余秒数；>0 时跳过途中球体阻挡与接触反弹，落抵枪尖前归零 */
  hookYankRemain: number;
  /** 震锤踏岳腾空剩余秒数；>0 时跨越矮柱/镜壁/索桩/囚环边缘且免球体碰撞 */
  airborneRemain: number;
  /** 震锤怒铠战意护盾与【贯甲重击】武装剩余秒数 */
  quakeShieldRemain: number;
  quakeShieldHp: number;
  quakeCrushRemain: number;
  /** 风镰顺风轨高敏转向增益剩余秒数；>0 时战马转向角速度翻倍 */
  galeStreamRemain: number;
  /** 蓄势科技冲锋携带窗剩余秒；仅领导者。沿用弹出主动撞窗 0.25s */
  hookBrakeConvoyRemain: number;
  /** 本次弹出已接入过的友军 id，释放后仍占用 */
  hookBrakeConvoyTouched: number[];
  /** 当前携带的友军 id，接入顺序，空位不重排 */
  hookBrakeConvoyIds: number[];
  /** 被携带时的领导者 id；0 表示无 */
  hookBrakeConvoyLeaderId: number;
  /** 接入时分配的跟随距离，空位不收缩 */
  hookBrakeConvoyFollowDist: number;
  /** 必杀能量 0–100；死亡保留、换英雄/重开清空 */
  ultEnergy: number;
  /** 待结算的全技能冷却缩减秒数（如破阵擂台拾取战意金球触发，由施放器 tick 消费） */
  pendingCdRefund: number;
  /** 未换成能量的有效伤害+治疗余量 */
  ultCombatCredit: number;
  /** 当前存活期内连续击破数（阵亡或重开归零；≥2 头顶金冠悬赏） */
  killStreak: number;
  /** 撞墙/撞桩后的强拧窗可触发一次「借力折返」轻提速 */
  wallReboundReady: boolean;
  /** 战马主动踏步驱动租约（秒）；>0 时地面阻尼交由战马步态管理，区别于无骑手纯物理测试球 */
  horseDriveRemain: number;
  /** 战马冲锋蓄势度 0..1（随持续前进由小跑渐进攀升至铁骑冲锋） */
  gallopCharge: number;
  /** 勒马急收掉头强度 0..1（大角度回马急刹时抬升，驱动犁地扬尘与重心后坐） */
  reiningIntensity: number;
  /** 策马压弯侧倾 -1..1（转向时骑手与马尾离心倾侧） */
  turnLean: number;
  /** 后肢收步蓄弹力 0..1（勒马掉头期间蓄力，对准新航向瞬间蹬地迸发起冲） */
  haunchSpring: number;
  /** 大角度掉头旋向锁定（防 ±180° 临界微抖左右摇摆） */
  turnCommitSign: -1 | 0 | 1;
  /** 玩法/新手梯度输出伤害倍率（默认 1，经 outgoingDamageMul 统一生效） */
  combatDamageScale: number;
  /** 玩法/新手梯度极速上限倍率（默认 1，经 speedCapOf 统一生效） */
  combatSpeedCapScale: number;
  /** 玩法/新手梯度血量上限倍率（默认 1，供底盘换人与 KOF 接力同步保持削弱比例） */
  combatHpScale?: number;
  /** 八骑赏金模式头顶实时赏金值（0 表示非赏金模式；赏金模式默认 100 起步，随 Elo 击杀/掉落实时更新） */
  bountyGold: number;
  /** 八骑赏金模式当前实时名次（1..8，0 表示非赏金模式；1 名用于头顶魁首皇冠标识） */
  bountyRank: number;
  /** 兼容星级档位（0 表示非赏金模式；赏金模式下按实时赏金映射档位） */
  bountyStars: number;
  /** PvE 战役敌军/机关阶位（未设则为常规骑士，PvP 逻辑零侵入） */
  pveRole?: import('./pveTypes').PveUnitRole;
  /** PvE 钩矛扇面锁定优先级（战鼓官/铁链卫/传令骑/火油车优先于普通步卒杂兵） */
  pveHookPriority?: number;
  /** PvE 正面玄铁塔盾完好标记（重盾卫正面受普通冲撞大幅减伤，盾冲/背刺可破盾） */
  pveShieldIntact?: boolean;
  /** PvE 战鼓士气金环加持标记 */
  pveMoraleBuff?: boolean;
  /** PvE 被铁骑践踏或盾冲踹飞的翻滚保龄球状态剩余秒数 */
  pveTumbleRemain?: number;
  /** PvE 爆炎火油车被击出后的烈焰冲城状态剩余秒数 */
  pveBlazeRemain?: number;
  /** PvE Boss 破防虚弱状态标记 */
  pveBossBroken?: boolean;
  /** PvE 钩矛投出射线快照（用于直接扯断主帅锁魂铁链） */
  pveHookCast?: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    targetId: number;
    remain: number;
  };
  /** PvE 机关充能进度（0..1，如第二章司南导流柱点亮进度） */
  pveChargeRatio?: number;
  /** PvE 磁环斥波扇面脉冲快照（用于轰射星陨磁球与一键反震星核破防） */
  pveWaveCast?: {
    x: number;
    y: number;
    dirX: number;
    dirY: number;
    range: number;
    halfRad: number;
    remain: number;
  };
  /** PvE 第三章钉壳【2·刺盾】成功正面弹反冲锋狼骑/巨像时的冷却返还标记 */
  pveThornRefund?: boolean;
  /** 本帧由【2·刺盾】主动反伤刚弹反命中的目标 id */
  pveLastParriedId?: number;
  /** 贯穿冲刺帧标志（如钉壳 3B 破阵贯穿冲，本帧穿透其他单位圆形碰撞体而不被撞停） */
  passThroughEnemies?: boolean;
  /** 易伤剩余秒数与增伤倍率（如链生·断脉雷印 +20% 易伤） */
  vulnRemain?: number;
  vulnMul?: number;
  /** 撞墙/撞柱追加伤自定义参数（兼容钩刺盾冲B、磁环斥波A、震锤摆锤A） */
  waveSlamDamage?: number;
  waveSlamStun?: number;
  waveSlamCdSlot?: 1 | 2 | 3 | 4;
  waveSlamCdRefund?: number;
  /** 镜卫折光分支强化字段（流派A高账高回闪 / 流派B群体加速） */
  refractLedgerMul?: number;
  refractNovaDamage?: number;
  refractEndBoostSpeed?: number;
  refractEndBoostAlly?: boolean;
  /** 钉壳刺盾流派A：反击回血与减速 */
  reflectHealOnCounter?: number;
  reflectSlowOnCounter?: number;
  /** 钉壳甲垒流派B：扩域碎甲铁雨 */
  armorBurstRadiusOverride?: number;
  /** 钉壳静态铁砧重甲反刺内置冷却（0.65s） */
  nailAnvilReflectIcd?: number;
  /** 闪弧掠刃流派A：残血处决与回血 */
  grazeExecBonus?: number;
  grazeExecHeal?: number;
  /** 闪弧回印流派A/B：爆印刷侧闪/回能 或 群体溅射 */
  echoMarkCdRefund?: number;
  echoMarkUltBonus?: number;
  echoMarkSplashRadius?: number;
  echoMarkSplashDamage?: number;
  /** 震锤怒铠流派A：多次高穿甲贯甲重击 */
  quakeCrushCharges?: number;
  quakeCrushPenRatio?: number;
  /** 定向槽位冷却返还队列（[slot1, slot2, slot3, slot4]，由施放器消费） */
  pendingSlotCdRefunds?: [number, number, number, number];
  /** 骑士战具三件套实时战斗修正（未装备/单测为 undefined，零侵入原始公式） */
  gearMods?: import('./knightGear').GearCombatModifiers;
  /** 回马银枪：撞墙折返或急刹回弹后触发的主动撞破限武装剩余秒数 */
  gearReboundCritRemain?: number;
  /** 余震共鸣石：释放必杀后的枪尖增伤武装剩余秒数 */
  gearUltBuffRemain?: number;
  /** 余韵返冷章：主动技落空后的下次普攻追击增伤剩余秒数 */
  gearMissFollowRemain?: number;
  /** 不屈荆棘章：当前生命周期是否已触发应急护盾 */
  gearAegisUsed?: boolean;
  /** 钉壳甲垒强化标记：是否解锁期满未破回血（流派A）与碎甲铁雨（流派B） */
  nailArmorMendArmed?: boolean;
  /** 钉壳钉锚流派A：是否解锁破锚额外重伤 */
  pinShatterArmed?: boolean;
  /** 镜卫折光强化标记：是否解锁结束回闪（流派A）与群体提速（流派B） */
  mirrorRefractAllowNova?: boolean;
  mirrorRefractAllowBoost?: boolean;
  /** 链生基础援勾：栓锁敌骑限距减速状态 */
  chainTetherRemain?: number;
  chainTetherOwnerId?: number;
  chainTetherMaxDist?: number;
  /** 井绳普攻特质：牵绳减速/向桩微偏转标记 */
  wellTetherRemain?: number;
  wellTetherOwnerId?: number;
  /** 折星「锁舵镖」：锁死转向角速度剩余秒数（期间无法拐弯） */
  steerLockRemain?: number;
  steerLockSourceId?: number;
  steerLockSlamDamage?: number;
  steerLockSlamStun?: number;
  /** 折星被动「弹壁蓄锋」：撞墙/撞柱充能层数（基础 0..2，流派 A 0..3） */
  prismWallStacks?: number;
  prismWallRemain?: number;
  prismWallExtraBurst?: number;
  /** 风镰被动：满 3 层风势后下次主动技顺向卷出游走龙卷 */
  galeCycloneArmed?: boolean;
  /** 铁骑吃鸡模式局内战利品进化词条运行时状态（非吃鸡模式恒为 undefined） */
  royalePerks?: RoyalePerkState;
  /** 铁蹄狂飙竞速模式赛道增益/减速运行时状态（非竞速模式恒为 undefined） */
  rallyBuff?: RallyRiderBuff;
  /** 炙弹传劫热山芋模式运行时状态（非炙弹模式恒为 undefined） */
  bombTag?: BombTagRiderState;
  /** 非战斗庆典模式免伤标志（圣殿弹珠台 / 疾驰挑金环为 true：零掉血、不弹血条、禁硬控锁死） */
  nonCombatNoDamage?: boolean;
  /** 圣殿弹珠台运行时速度/狂热状态 */
  pinballBuff?: PinballRiderBuff;
  /** 疾驰挑金环运行时提速/光环状态 */
  ringTiltBuff?: RingTiltRiderBuff;
  /** 英雄常驻被动实时状态（驱动 HUD 被动微章与自动触发判定） */
  passiveIcdRemain?: number;
  passiveIcdTotal?: number;
  passiveActiveRemain?: number;
  passiveStacks?: number;
  passiveReinAccum?: number;
  passiveGallopAccum?: number;
  passiveWasAirborne?: boolean;
  passivePrevHp?: number;
  passiveJoustWin?: boolean;
  passiveArmorSteadyUsed?: boolean;
  passiveArmorSteadyResetRemain?: number;
  /** 风镰被动「疾风卷刃」风势层数（0..3，每层 +4% 极速 / +8% 转向） */
  galeWindStacks?: number;
  galeWindRemain?: number;
  /** 井绳被动「熟地游猎」是否身处己方索桩 5.5 格内 */
  wellStakeNear?: boolean;
  /** 皇家马厩伴骑实时战斗修正与真实换乘渲染参数（未装备/单测为 undefined，零侵入原始公式） */
  mountMods?: import('./mountStable').MountCombatModifiers;
  /** 血脉特技内置冷却剩余秒数 */
  mountTraitCd?: number;
  /** 持续高蓄势直冲累计秒数 */
  mountGallopHoldSec?: number;
  /** 持续高速勒马急刹累计秒数 */
  mountReinHoldSec?: number;
  /** 持续高速压弯累计秒数 */
  mountBankHoldSec?: number;
  /** 脱战松缰/开局巡航累计秒数 */
  mountCoastSec?: number;
  /** 御风系/极光系直道加速增益剩余秒数 */
  mountAccelBurstRemain?: number;
  /** 烈性基因移速微增剩余秒数 */
  mountFieryBurstRemain?: number;
  /** 玄铁系急刹震波附带的短暂稳态抗打断剩余秒数 */
  mountPoiseRemain?: number;
  /** 被敌方赤焰蹄火带轻度减速的剩余秒数 */
  mountSlowRemain?: number;
  /** 血脉特技触发瞬间坐骑光环脉动剩余秒数（供渲染层读取） */
  mountTraitFlashRemain?: number;
  /** 开局/复活首冲是否已触发先手御风 */
  mountSpawnSurgeReady?: boolean;
};

export function createBallBody(init: {
  x: number;
  y: number;
  color: number;
  label?: string;
  vx?: number;
  vy?: number;
  facingX?: number;
  facingY?: number;
  hp?: number;
  team?: TeamId;
  teamSlot?: number;
  spawnX?: number;
  spawnY?: number;
  hero?: HeroId;
  bountyGold?: number;
  bountyRank?: number;
  bountyStars?: number;
}): BallBody {
  const id = nextBallId;
  nextBallId += 1;
  return {
    id,
    label: init.label ?? `球${id}`,
    x: init.x,
    y: init.y,
    vx: init.vx ?? 0,
    vy: init.vy ?? 0,
    facingX: init.facingX ?? 1,
    facingY: init.facingY ?? 0,
    radius: BALL_RADIUS,
    mass: 1,
    color: init.color,
    hp: init.hp ?? MAX_HP,
    maxHp: MAX_HP,
    activeRamRemain: 0,
    spearCdRemain: 0,
    fineTuneRemain: 0,
    aimX: init.facingX ?? 1,
    aimY: init.facingY ?? 0,
    hasAim: false,
    team: init.team,
    teamSlot: Math.max(1, Math.floor(init.teamSlot ?? 1)),
    inPlay: true,
    invincibleRemain: 0,
    spawnX: init.spawnX ?? init.x,
    spawnY: init.spawnY ?? init.y,
    stunRemain: 0,
    lastHardCcAt: -1e9,
    frictionMul: 1,
    allowOverCap: false,
    suppressCombat: false,
    hero: init.hero ?? 'hook',
    slideWalls: false,
    fieldRemain: 0,
    healRemain: 0,
    healDps: 0,
    healSourceId: -1,
    burnRemain: 0,
    burnDps: 0,
    burnSourceId: -1,
    shieldRemain: 0,
    shieldMul: 1,
    leechRemain: 0,
    leechTargetId: -1,
    aimBreak: false,
    silenceRemain: 0,
    armorRemain: 0,
    armorMul: 1,
    armorBroken: false,
    armorBurstArmed: false,
    reflectRemain: 0,
    reflectDamage: 0,
    reflectOnce: false,
    reflectArmed: false,
    pinRemain: 0,
    pinX: 0,
    pinY: 0,
    pinnedByTeam: undefined,
    pinLocked: false,
    pinShattered: false,
    grazeRemain: 0,
    grazeLocks: [],
    echoMarkRemain: 0,
    echoMarkSourceId: -1,
    phaseRemain: 0,
    refractRemain: 0,
    refractNovaArmed: false,
    mirrorLedger: 0,
    waveSlamRemain: 0,
    waveSlamSourceId: -1,
    potionDamageRemain: 0,
    potionSpeedRemain: 0,
    potionShieldRemain: 0,
    potionShieldHp: 0,
    hookShoveShieldRemain: 0,
    hookShoveShieldHp: 0,
    hookYankRemain: 0,
    airborneRemain: 0,
    quakeShieldRemain: 0,
    quakeShieldHp: 0,
    quakeCrushRemain: 0,
    galeStreamRemain: 0,
    hookBrakeConvoyRemain: 0,
    hookBrakeConvoyTouched: [],
    hookBrakeConvoyIds: [],
    hookBrakeConvoyLeaderId: 0,
    hookBrakeConvoyFollowDist: 0,
    ultEnergy: 0,
    pendingCdRefund: 0,
    ultCombatCredit: 0,
    killStreak: 0,
    wallReboundReady: false,
    horseDriveRemain: 0,
    gallopCharge: 0,
    reiningIntensity: 0,
    turnLean: 0,
    haunchSpring: 0,
    turnCommitSign: 0,
    combatDamageScale: 1,
    combatSpeedCapScale: 1,
    bountyGold: init.bountyGold ?? 0,
    bountyRank: init.bountyRank ?? 0,
    bountyStars: init.bountyStars ?? 0,
  };
}

export function heroBaseMaxHp(ball: Pick<BallBody, 'hero' | 'archetypeApplied'>): number {
  return ball.archetypeApplied ? heroArchetypeOf(ball.hero).maxHp : MAX_HP;
}

/** 为实战骑士写入四型坐骑底盘物理属性（血量、质量、半径），保留现有战具血量加成且不侵入 PvE 杂兵/公式测试球。 */
export function applyHeroArchetype(
  ball: BallBody,
  hero: HeroId,
  opts: { resetHp?: boolean; hpScale?: number } = {},
): void {
  ball.hero = hero;
  if (ball.pveRole) {
    return;
  }
  const arch = heroArchetypeOf(hero);
  ball.archetypeApplied = true;
  ball.mass = arch.mass;
  ball.radius = arch.radius;
  const scale =
    opts.hpScale !== undefined && Number.isFinite(opts.hpScale) && opts.hpScale > 0
      ? opts.hpScale
      : ball.combatHpScale !== undefined && Number.isFinite(ball.combatHpScale) && ball.combatHpScale > 0
        ? ball.combatHpScale
        : 1;
  const nextMaxHp = Math.max(1, Math.round(arch.maxHp * scale) + (ball.gearMods?.maxHpFlat ?? 0));
  ball.maxHp = nextMaxHp;
  if (opts.resetHp) {
    ball.hp = nextMaxHp;
  } else if (ball.hp > nextMaxHp) {
    ball.hp = nextMaxHp;
  }
}

export function outgoingDamageMul(source: BallBody): number {
  const potionMul = source.potionDamageRemain > 0 ? POTION_DAMAGE_MUL : 1;
  const scale = Number.isFinite(source.combatDamageScale) && source.combatDamageScale > 0 ? source.combatDamageScale : 1;
  return potionMul * scale * royaleGlobalOutgoingMul(source);
}

export function speedCapOf(ball: BallBody): number {
  const archCap = ball.archetypeApplied ? heroArchetypeOf(ball.hero).speedCap : SPEED_CAP;
  const potionMul = ball.potionSpeedRemain > 0 ? POTION_SPEED_CAP / SPEED_CAP : 1;
  const galeWindMul =
    (ball.galeWindRemain ?? 0) > 0 && (ball.galeWindStacks ?? 0) > 0
      ? 1 + 0.04 * Math.min(3, ball.galeWindStacks ?? 0)
      : 1;
  const wellNearMul = ball.wellStakeNear ? 1.12 : 1;
  const bombCarrierMul = ball.bombTag?.holdingBomb ? BOMB_TAG_CARRIER_SPEED_MUL : 1;
  const base = archCap * potionMul * galeWindMul * wellNearMul * bombCarrierMul + royaleSpeedCapAdd(ball);
  const scale = Number.isFinite(ball.combatSpeedCapScale) && ball.combatSpeedCapScale > 0 ? ball.combatSpeedCapScale : 1;
  const fieryMul = (ball.mountFieryBurstRemain ?? 0) > 0 ? 1.04 : 1;
  const slowMul = (ball.mountSlowRemain ?? 0) > 0 ? 0.88 : 1;
  const afterRally = rallyAdjustedSpeedCap(ball, base * scale * royaleSpeedSlowMul(ball) * fieryMul * slowMul);
  const afterPinball = pinballAdjustedSpeedCap(ball, afterRally);
  return ringTiltAdjustedSpeedCap(ball, afterPinball);
}

export function floorSpeedOf(ball: BallBody): number {
  const cap = speedCapOf(ball);
  const baseFloor =
    (ball.potionSpeedRemain <= 0 ? FLOOR_SPEED : FLOOR_SPEED * (POTION_SPEED_CAP / SPEED_CAP)) +
    (ball.gearMods?.floorSpeedBonus ?? 0) +
    (ball.mountMods?.floorSpeedBonus ?? 0);
  return Math.min(baseFloor, cap * 0.65);
}

export function clearPotionBuffs(ball: BallBody): void {
  ball.potionDamageRemain = 0;
  ball.potionSpeedRemain = 0;
  ball.potionShieldRemain = 0;
  ball.potionShieldHp = 0;
  ball.pendingCdRefund = 0;
}

export function tickPotionBuffs(ball: BallBody, dt: number): void {
  const step = Math.max(0, dt);
  if (ball.potionDamageRemain > 0) {
    ball.potionDamageRemain = Math.max(0, ball.potionDamageRemain - step);
  }
  if (ball.potionSpeedRemain > 0) {
    ball.potionSpeedRemain = Math.max(0, ball.potionSpeedRemain - step);
  }
  if (ball.potionShieldRemain > 0) {
    ball.potionShieldRemain = Math.max(0, ball.potionShieldRemain - step);
    if (ball.potionShieldRemain <= 0) {
      ball.potionShieldHp = 0;
    }
  }
}

export function openActiveRam(ball: BallBody): void {
  ball.activeRamRemain = ACTIVE_RAM_WINDOW;
}

export function tickActiveRam(ball: BallBody, dt: number): void {
  if (ball.activeRamRemain <= 0) {
    ball.activeRamRemain = 0;
    return;
  }
  ball.activeRamRemain = Math.max(0, ball.activeRamRemain - dt);
}

export function tickSpearCd(ball: BallBody, dt: number): void {
  if (ball.spearCdRemain <= 0) {
    ball.spearCdRemain = 0;
    return;
  }
  ball.spearCdRemain = Math.max(0, ball.spearCdRemain - Math.max(0, dt));
}

export function openFineTune(ball: BallBody): void {
  ball.fineTuneRemain = Math.max(
    ball.fineTuneRemain,
    FINE_TUNE_WINDOW + (ball.gearMods?.fineTuneBonus ?? 0) + (ball.mountMods?.fineTuneBonus ?? 0),
  );
}

export function tickFineTune(ball: BallBody, dt: number): void {
  if (ball.fineTuneRemain <= 0) {
    ball.fineTuneRemain = 0;
    ball.wallReboundReady = false;
    return;
  }
  ball.fineTuneRemain = Math.max(0, ball.fineTuneRemain - dt);
  if (ball.fineTuneRemain <= 0) {
    ball.wallReboundReady = false;
  }
}

export function tickInvincible(ball: BallBody, dt: number): void {
  if (ball.invincibleRemain <= 0) {
    ball.invincibleRemain = 0;
    return;
  }
  ball.invincibleRemain = Math.max(0, ball.invincibleRemain - dt);
}

export function grantInvincible(ball: BallBody, sec: number): void {
  ball.invincibleRemain = Math.max(ball.invincibleRemain, sec);
}

export function tickStun(ball: BallBody, dt: number): void {
  if (ball.stunRemain <= 0) {
    ball.stunRemain = 0;
    return;
  }
  ball.stunRemain = Math.max(0, ball.stunRemain - dt);
}

export function applyHealHot(ball: BallBody, dps: number, duration: number, sourceId = -1): void {
  ball.healDps = dps;
  ball.healRemain = Math.max(ball.healRemain, duration);
  if (sourceId >= 0) {
    ball.healSourceId = sourceId;
  }
}

export function applyBurn(ball: BallBody, dps: number, duration: number, sourceId: number): void {
  ball.burnDps = dps;
  ball.burnRemain = Math.max(ball.burnRemain, duration);
  ball.burnSourceId = sourceId;
}

export function clearBurn(ball: BallBody): void {
  ball.burnRemain = 0;
  ball.burnDps = 0;
  ball.burnSourceId = -1;
}

export function applyShield(ball: BallBody, mul: number, duration: number): void {
  ball.shieldMul = mul;
  ball.shieldRemain = Math.max(ball.shieldRemain, duration);
}

/** 按原公式回血，返回本段实际增加的 HP（满血为 0）。 */
export function tickHeal(ball: BallBody, dt: number): number {
  if (ball.healRemain <= 0) {
    ball.healRemain = 0;
    ball.healDps = 0;
    return 0;
  }
  const step = Math.min(Math.max(0, dt), ball.healRemain);
  let gained = 0;
  if (ball.inPlay && ball.healDps > 0) {
    const before = ball.hp;
    ball.hp = Math.min(ball.maxHp, ball.hp + ball.healDps * step);
    gained = ball.hp - before;
  }
  ball.healRemain = Math.max(0, ball.healRemain - step);
  if (ball.healRemain <= 0) {
    ball.healDps = 0;
    ball.healSourceId = -1;
  }
  return gained;
}

export function tickBurn(ball: BallBody, dt: number, source: BallBody | undefined): CollisionHit | null {
  if (ball.burnRemain <= 0) {
    clearBurn(ball);
    return null;
  }
  const step = Math.min(Math.max(0, dt), ball.burnRemain);
  let hit: CollisionHit | null = null;
  if (ball.inPlay && ball.burnDps > 0 && source && source.inPlay) {
    const applied = applyHpLoss(ball, ball.burnDps * step * outgoingDamageMul(source));
    if (applied > 0) {
      hit = {
        victimId: ball.id,
        sourceId: source.id,
        victimLabel: ball.label,
        sourceLabel: source.label,
        damage: applied,
        knockback: 0,
        relSpeed: 0,
        threshold: 0,
        hitKind: 'skill',
      };
    }
  }
  ball.burnRemain = Math.max(0, ball.burnRemain - step);
  if (ball.burnRemain <= 0) {
    clearBurn(ball);
  }
  return hit;
}

export function tickShield(ball: BallBody, dt: number): void {
  if (ball.shieldRemain <= 0) {
    ball.shieldRemain = 0;
    ball.shieldMul = 1;
    return;
  }
  ball.shieldRemain = Math.max(0, ball.shieldRemain - Math.max(0, dt));
  if (ball.shieldRemain <= 0) {
    ball.shieldMul = 1;
  }
}

export function consumeAimBreak(ball: BallBody): boolean {
  if (!ball.aimBreak) {
    return false;
  }
  ball.aimBreak = false;
  return true;
}

export function applySilence(ball: BallBody, duration: number): void {
  const ccResist = Math.min(0.42, (ball.gearMods?.ccResistPct ?? 0) + (ball.mountMods?.ccResistPct ?? 0));
  ball.silenceRemain = Math.max(ball.silenceRemain, duration * (1 - ccResist));
  ball.aimBreak = true;
}

export function tickSilence(ball: BallBody, dt: number): void {
  if (ball.silenceRemain <= 0) {
    ball.silenceRemain = 0;
    return;
  }
  ball.silenceRemain = Math.max(0, ball.silenceRemain - Math.max(0, dt));
}

/** 硬直或沉默时不能进瞄 / 放技能。 */
export function skillsBlocked(ball: BallBody): boolean {
  return ball.stunRemain > 0 || ball.silenceRemain > 0;
}

export function applyArmor(ball: BallBody, mul: number, duration: number): void {
  ball.armorMul = mul;
  ball.armorRemain = Math.max(ball.armorRemain, duration);
  ball.armorBroken = false;
}

export function clearArmor(ball: BallBody): void {
  ball.armorRemain = 0;
  ball.armorMul = 1;
  ball.armorBroken = false;
  ball.armorBurstArmed = false;
}

export function tickArmor(ball: BallBody, dt: number, onIntactEnd?: (ball: BallBody) => void): void {
  if ((ball.nailAnvilReflectIcd ?? 0) > 0) {
    ball.nailAnvilReflectIcd = Math.max(0, (ball.nailAnvilReflectIcd ?? 0) - Math.max(0, dt));
  }
  if (ball.armorRemain <= 0) {
    ball.armorRemain = 0;
    ball.armorMul = 1;
    return;
  }
  const step = Math.min(Math.max(0, dt), ball.armorRemain);
  ball.armorRemain = Math.max(0, ball.armorRemain - step);
  if (ball.armorRemain > 0) {
    return;
  }
  const broken = ball.armorBroken;
  ball.armorMul = 1;
  ball.armorBroken = false;
  if (!broken && ball.inPlay) {
    onIntactEnd?.(ball);
  }
}

export function applyReflectWindow(
  ball: BallBody,
  damage: number,
  duration: number,
  once: boolean,
): void {
  ball.reflectDamage = damage;
  ball.reflectRemain = Math.max(ball.reflectRemain, duration);
  ball.reflectOnce = once;
  ball.reflectArmed = true;
}

export function clearReflect(ball: BallBody): void {
  ball.reflectRemain = 0;
  ball.reflectDamage = 0;
  ball.reflectOnce = false;
  ball.reflectArmed = false;
}

export function tickReflect(ball: BallBody, dt: number): void {
  if (ball.reflectRemain <= 0) {
    clearReflect(ball);
    return;
  }
  ball.reflectRemain = Math.max(0, ball.reflectRemain - Math.max(0, dt));
  if (ball.reflectRemain <= 0) {
    clearReflect(ball);
  }
}

export function applyPin(
  ball: BallBody,
  duration: number,
  team: TeamId | undefined,
  locked = false,
): void {
  ball.pinRemain = Math.max(ball.pinRemain, duration);
  ball.pinX = ball.x;
  ball.pinY = ball.y;
  ball.pinnedByTeam = team;
  ball.pinShattered = false;
  if (locked) {
    ball.pinLocked = true;
  }
}

export function clearPin(ball: BallBody): void {
  ball.pinRemain = 0;
  ball.pinnedByTeam = undefined;
  ball.pinLocked = false;
  ball.pinShattered = false;
}

export function tickPin(ball: BallBody, dt: number, breakDist: number): void {
  if (ball.pinRemain <= 0) {
    clearPin(ball);
    return;
  }
  if (ball.pinLocked) {
    ball.x = ball.pinX;
    ball.y = ball.pinY;
    ball.vx = 0;
    ball.vy = 0;
  } else {
    const moved = Math.hypot(ball.x - ball.pinX, ball.y - ball.pinY);
    if (moved + 1e-9 >= breakDist) {
      ball.stunRemain = 0;
      clearPin(ball);
      return;
    }
  }
  ball.pinRemain = Math.max(0, ball.pinRemain - Math.max(0, dt));
  if (ball.pinRemain <= 0) {
    clearPin(ball);
  }
}

export function applyEchoMark(ball: BallBody, duration: number, sourceId: number): void {
  ball.echoMarkRemain = Math.max(ball.echoMarkRemain, duration);
  ball.echoMarkSourceId = sourceId;
}

export function clearEchoMark(ball: BallBody): void {
  ball.echoMarkRemain = 0;
  ball.echoMarkSourceId = -1;
}

export function tickEchoMark(ball: BallBody, dt: number): void {
  if (ball.echoMarkRemain <= 0) {
    clearEchoMark(ball);
    return;
  }
  ball.echoMarkRemain = Math.max(0, ball.echoMarkRemain - Math.max(0, dt));
  if (ball.echoMarkRemain <= 0) {
    clearEchoMark(ball);
  }
}

export function tickGraze(ball: BallBody, dt: number): void {
  const step = Math.max(0, dt);
  if (ball.grazeRemain > 0) {
    ball.grazeRemain = Math.max(0, ball.grazeRemain - step);
  }
  if (ball.grazeLocks.length === 0) {
    return;
  }
  ball.grazeLocks = ball.grazeLocks.filter((lock) => {
    lock.remain -= step;
    return lock.remain > 1e-9;
  });
}

export function clearGraze(ball: BallBody): void {
  ball.grazeRemain = 0;
  ball.grazeLocks.length = 0;
}

export function applyRefract(ball: BallBody, duration: number): void {
  ball.refractRemain = Math.max(ball.refractRemain, duration);
}

export function tickRefract(ball: BallBody, dt: number, onNovaEnd?: (ball: BallBody) => void): void {
  if (ball.refractRemain <= 0) {
    ball.refractRemain = 0;
    ball.refractNovaArmed = false;
    return;
  }
  ball.refractRemain = Math.max(0, ball.refractRemain - Math.max(0, dt));
  if (ball.refractRemain <= 0) {
    const armed = ball.refractNovaArmed;
    ball.refractNovaArmed = false;
    if (armed && ball.inPlay) {
      onNovaEnd?.(ball);
    }
  }
}

export function resetWarhorseGait(ball: BallBody): void {
  ball.horseDriveRemain = 0;
  ball.gallopCharge = 0;
  ball.reiningIntensity = 0;
  ball.turnLean = 0;
  ball.haunchSpring = 0;
  ball.turnCommitSign = 0;
}

export function clearKitAuras(ball: BallBody): void {
  ball.slideWalls = false;
  ball.fieldRemain = 0;
  ball.healRemain = 0;
  ball.healDps = 0;
  ball.healSourceId = -1;
  clearBurn(ball);
  ball.shieldRemain = 0;
  ball.shieldMul = 1;
  ball.leechRemain = 0;
  ball.leechTargetId = -1;
  ball.aimBreak = false;
  ball.silenceRemain = 0;
  clearArmor(ball);
  clearReflect(ball);
  clearPin(ball);
  clearEchoMark(ball);
  clearGraze(ball);
  ball.phaseRemain = 0;
  ball.refractRemain = 0;
  ball.refractNovaArmed = false;
  ball.mirrorLedger = 0;
  ball.waveSlamRemain = 0;
  ball.waveSlamSourceId = -1;
  ball.hookShoveShieldRemain = 0;
  ball.hookShoveShieldHp = 0;
  ball.hookYankRemain = 0;
  ball.airborneRemain = 0;
  ball.quakeShieldRemain = 0;
  ball.quakeShieldHp = 0;
  ball.quakeCrushRemain = 0;
  ball.quakeCrushCharges = 0;
  ball.quakeCrushPenRatio = 0;
  ball.galeStreamRemain = 0;
  ball.vulnRemain = 0;
  ball.vulnMul = 1;
  ball.waveSlamDamage = 0;
  ball.waveSlamStun = 0;
  ball.waveSlamCdSlot = undefined;
  ball.waveSlamCdRefund = 0;
  ball.refractLedgerMul = 1;
  ball.refractNovaDamage = 0;
  ball.refractEndBoostSpeed = 0;
  ball.refractEndBoostAlly = false;
  ball.reflectHealOnCounter = 0;
  ball.reflectSlowOnCounter = 0;
  ball.armorBurstRadiusOverride = 0;
  ball.grazeExecBonus = 0;
  ball.grazeExecHeal = 0;
  ball.echoMarkCdRefund = 0;
  ball.echoMarkUltBonus = 0;
  ball.echoMarkSplashRadius = 0;
  ball.echoMarkSplashDamage = 0;
  ball.pendingSlotCdRefunds = undefined;
  ball.hookBrakeConvoyRemain = 0;
  ball.hookBrakeConvoyTouched = [];
  ball.hookBrakeConvoyIds = [];
  ball.hookBrakeConvoyLeaderId = 0;
  ball.hookBrakeConvoyFollowDist = 0;
  ball.gearReboundCritRemain = 0;
  ball.gearUltBuffRemain = 0;
  ball.gearMissFollowRemain = 0;
  ball.gearAegisUsed = false;
  ball.nailArmorMendArmed = false;
  ball.pinShatterArmed = false;
  ball.mirrorRefractAllowNova = false;
  ball.mirrorRefractAllowBoost = false;
  ball.chainTetherRemain = 0;
  ball.chainTetherOwnerId = -1;
  ball.chainTetherMaxDist = 0;
  ball.wellTetherRemain = 0;
  ball.wellTetherOwnerId = -1;
  ball.steerLockRemain = 0;
  ball.steerLockSourceId = -1;
  ball.steerLockSlamDamage = 0;
  ball.steerLockSlamStun = 0;
  ball.prismWallStacks = 0;
  ball.prismWallRemain = 0;
  ball.prismWallExtraBurst = 0;
  ball.galeCycloneArmed = false;
  ball.passiveIcdRemain = 0;
  ball.passiveIcdTotal = 0;
  ball.passiveActiveRemain = 0;
  ball.passiveStacks = 0;
  ball.passiveReinAccum = 0;
  ball.passiveGallopAccum = 0;
  ball.passiveWasAirborne = false;
  ball.passivePrevHp = ball.hp;
  ball.passiveJoustWin = false;
  ball.passiveArmorSteadyUsed = false;
  ball.passiveArmorSteadyResetRemain = 0;
  ball.galeWindStacks = 0;
  ball.galeWindRemain = 0;
  ball.wellStakeNear = false;
  resetWarhorseGait(ball);
}

export function tickQuakeAndGaleBuffs(ball: BallBody, dt: number): void {
  const step = Math.max(0, dt);
  if (ball.hookYankRemain > 0) {
    ball.hookYankRemain = Math.max(0, ball.hookYankRemain - step);
  }
  if (ball.airborneRemain > 0) {
    ball.airborneRemain = Math.max(0, ball.airborneRemain - step);
  }
  if (ball.quakeShieldRemain > 0) {
    ball.quakeShieldRemain = Math.max(0, ball.quakeShieldRemain - step);
    if (ball.quakeShieldRemain <= 0) {
      ball.quakeShieldHp = 0;
    }
  } else if (ball.quakeShieldHp > 0) {
    ball.quakeShieldHp = 0;
  }
  if (ball.quakeCrushRemain > 0) {
    ball.quakeCrushRemain = Math.max(0, ball.quakeCrushRemain - step);
    if (ball.quakeCrushRemain <= 0) {
      ball.quakeCrushCharges = 0;
      ball.quakeCrushPenRatio = 0;
    }
  }
  if (ball.galeStreamRemain > 0) {
    ball.galeStreamRemain = Math.max(0, ball.galeStreamRemain - step);
  }
  if (ball.gearReboundCritRemain && ball.gearReboundCritRemain > 0) {
    ball.gearReboundCritRemain = Math.max(0, ball.gearReboundCritRemain - step);
  }
  if (ball.gearUltBuffRemain && ball.gearUltBuffRemain > 0) {
    ball.gearUltBuffRemain = Math.max(0, ball.gearUltBuffRemain - step);
  }
  if (ball.gearMissFollowRemain && ball.gearMissFollowRemain > 0) {
    ball.gearMissFollowRemain = Math.max(0, ball.gearMissFollowRemain - step);
  }
  if (ball.chainTetherRemain && ball.chainTetherRemain > 0) {
    ball.chainTetherRemain = Math.max(0, ball.chainTetherRemain - step);
    if (ball.chainTetherRemain <= 0) {
      ball.chainTetherOwnerId = -1;
      ball.chainTetherMaxDist = 0;
    }
  }
  if (ball.wellTetherRemain && ball.wellTetherRemain > 0) {
    ball.wellTetherRemain = Math.max(0, ball.wellTetherRemain - step);
    if (ball.wellTetherRemain <= 0) {
      ball.wellTetherOwnerId = -1;
    }
  }
  if (ball.steerLockRemain && ball.steerLockRemain > 0) {
    ball.steerLockRemain = Math.max(0, ball.steerLockRemain - step);
    if (ball.steerLockRemain <= 0) {
      ball.steerLockSourceId = -1;
      ball.steerLockSlamDamage = 0;
      ball.steerLockSlamStun = 0;
    }
  }
  if (ball.prismWallRemain && ball.prismWallRemain > 0) {
    ball.prismWallRemain = Math.max(0, ball.prismWallRemain - step);
    if (ball.prismWallRemain <= 0) {
      ball.prismWallStacks = 0;
      ball.prismWallExtraBurst = 0;
    }
  }
  if (ball.vulnRemain && ball.vulnRemain > 0) {
    ball.vulnRemain = Math.max(0, ball.vulnRemain - step);
    if (ball.vulnRemain <= 0) {
      ball.vulnMul = 1;
    }
  }
}

/** 通用流派护盾：写入可吸收伤害护盾并刷新时长（取较大值，避免覆盖更强的盾）。 */
export function grantBonusShield(ball: BallBody, hp: number, sec: number): void {
  if (!ball.inPlay || hp <= 0 || sec <= 0) {
    return;
  }
  ball.quakeShieldHp = Math.max(ball.quakeShieldHp, hp);
  ball.quakeShieldRemain = Math.max(ball.quakeShieldRemain, sec);
}

