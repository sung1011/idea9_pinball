import { resolveRng } from './rng';
import { arenaCenter, arenaHeight, arenaWidth } from './arenaBounds';
import { applyHeroArchetype, clearKitAuras, skillsBlocked, type BallBody } from './ballBody';
import { isBrakeConvoyPassenger } from './hookBrakeConvoy';
import type { CollisionHit } from './collisionDamage';
import {
  BOT_AIM_JITTER_RAD,
  BOT_INTERVAL_JITTER_SEC,
  BOT_INTERVAL_SEC,
  BOUNTY_STREAK_MIN,
  MAP_HEIGHT,
  MAP_WIDTH,
  POLO_GOAL_Y_MAX,
  POLO_GOAL_Y_MIN,
  POLO_SHIELD_POST_X_INSET,
} from './constants';
import { heroPassiveSlot } from '../heroes/heroArchetype';
import type { HeroId } from '../heroes/heroIds';
import { ARC_MARK, ARC_SIDESTEP, ARC_ULT } from '../heroes/arcKit';
import { CHAIN_HEAL, CHAIN_SCRAMBLE, CHAIN_SHIELD, CHAIN_TOW, CHAIN_ULT } from '../heroes/chainKit';
import { GALE_BOOMERANG, GALE_ULT } from '../heroes/galeKit';
import { HOOK_PULL, HOOK_SHOVE, HOOK_STAB } from '../heroes/hookKit';
import { ULT_ENERGY_MAX } from './ultEnergy';
import { MIRROR_REFLECT, MIRROR_SHATTER, MIRROR_ULT } from '../heroes/mirrorKit';
import { NAIL_PIN, NAIL_RAM, NAIL_ULT } from '../heroes/nailKit';
import { PRISM_BOARD, PRISM_LOCK, PRISM_SHUTTLE } from '../heroes/prismKit';
import { QUAKE_FISSURE, QUAKE_LEAP, QUAKE_SWING, QUAKE_ULT } from '../heroes/quakeKit';
import { RING_FIELD, RING_TRAP, RING_ULT, RING_WAVE } from '../heroes/ringKit';
import { WELL_BLAST, WELL_REEL, WELL_SWAP, WELL_ULT } from '../heroes/wellKit';
import { getGaleBoomerang } from './galeFields';
import { getMirrorWall } from './mirrorWalls';
import { getPinnedPrismShuttle, getPrismBoard } from './prismFields';
import { getStake } from './ropeStakes';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import type { MatchPhase } from './matchSession';
import { createSkillCaster, type SkillCaster, type SkillCds } from './skillCaster';
import type { CombatTechSnapshot } from './techIds';
import { applyOpeningCharge } from './openingCharge';
import { stepWarhorseGait } from './warhorseGait';
import { clearUltEnergy, tickUltEnergy } from './ultEnergy';
import {
  RALLY_LAVA_VENT,
  RALLY_WAYPOINTS_LOWER,
  RALLY_WAYPOINTS_UPPER,
  RALLY_WEST_POST,
  rallyForwardDirAt,
} from './ironRallyShared';
import type { BombTagBotContext } from './bombTagShared';
import type { RingTiltBotContext } from './ringTiltShared';
import type { PinballBotContext } from './royalPinballShared';
import { ARENA_TIERS } from './rankSystem';

export type SimpleBotTickContext = {
  potion?: { x: number; y: number } | null;
  potionWarn?: { x: number; y: number; remain: number } | null;
  poloBall?: { inPlay: boolean; x: number; y: number; vx: number; vy: number } | null;
  fireRing?: { cx: number; cy: number; radius: number; active: boolean } | null;
  altar?: {
    x: number;
    y: number;
    radius: number;
    bellRadius: number;
    pushing: 'red' | 'blue' | 'none';
    contested: boolean;
  } | null;
  brawlOrbs?: readonly { x: number; y: number; kind: 'mega' | 'spark' }[];
  brawlPits?: readonly { x: number; y: number; radius: number; side: 'north' | 'south' }[];
  royale?: {
    stage: 'loot' | 'shrink' | 'showdown';
    crates: readonly { x: number; y: number; kind: 'wood' | 'iron' | 'airdrop' }[];
    orbs: readonly { x: number; y: number; tier: 'wood' | 'iron' | 'kill' | 'airdrop' }[];
    airdropWarns: readonly { x: number; y: number; remain: number }[];
  } | null;
  rally?: {
    lavaPhase: 'idle' | 'warn' | 'burst';
    riders: readonly { ballId: number; nextCpIndex: number; finished: boolean }[];
  } | null;
  bombTag?: BombTagBotContext | null;
  ringTilt?: RingTiltBotContext | null;
  royalPinball?: PinballBotContext | null;
};

export type BotBehaviorProfile = {
  intervalScale?: number;
  jitterScale?: number;
  steerLeadRatio?: number;
  steerWobbleRad?: number;
  ultCastChance?: number;
  orbSeekScale?: number;
  pitAvoidPad?: number;
  focusLowHp?: boolean;
  /** 是否对连杀金冠 / 高赏金目标施加全图围猎加权（首胜保护敌方关闭，防四军/八骑围攻玩家） */
  focusBounty?: boolean;
  /** 皇家马球首胜保护软化：放松敌方 2 号位门前卡位防守与避盾柱死角抽射 */
  poloSoftDefense?: boolean;
  /** 圣坛首胜保护软化：放松敌方 2 号位前侧卡位拦截与主动「撞钟寸进」，入侵追击受 steerLeadRatio 约束 */
  altarSoftPlay?: boolean;
};

export type HeroBotPersonality =
  | 'wall_ricochet'
  | 'flank_backstab'
  | 'guard_support'
  | 'zone_anchor'
  | 'kinetic_charger';

/** 十位骑士的五类 AI 走位人格映射：弹壁借势 / 侧背游击 / 护阵游走 / 阵地锚点 / 动能冲锋。 */
export function heroBotPersonalityOf(hero: HeroId): HeroBotPersonality {
  if (hero === 'ring' || hero === 'prism') {
    return 'wall_ricochet';
  }
  if (hero === 'arc' || hero === 'gale') {
    return 'flank_backstab';
  }
  if (hero === 'chain' || hero === 'mirror') {
    return 'guard_support';
  }
  if (hero === 'well' || hero === 'nail') {
    return 'zone_anchor';
  }
  return 'kinetic_charger';
}

function normVec(x: number, y: number, fbX: number, fbY: number): { x: number; y: number } {
  const len = Math.hypot(x, y);
  if (len > 1e-5) {
    return { x: x / len, y: y / len };
  }
  return { x: fbX, y: fbY };
}

/**
 * 英雄专属战斗走位人格修正（仅在普通战斗追击阶段生效，位于圣坛/马球/竞速/炸弹等玩法目标覆写之前）：
 * - wall_ricochet（磁环/折星）：主动借边墙/己方斜板叠星棱或贴壁充能，并从外侧把敌骑逼向墙角；
 * - flank_backstab（闪弧/风镰）：闪弧绕切敌骑背后 ±75° 触发背刺暴击，风镰切向侧舷掠身触发弧形镰扫；
 * - guard_support（链生/镜卫）：组队时贴护/挡拆伤友，单人缺状态时保持中距拉扯游走；
 * - zone_anchor（井绳/钉壳）：井绳围绕己方索桩 4.8 格布设绊马索连线，钉壳近敌反控稳速吃铁砧减伤；
 * - kinetic_charger（钩刺/震锤）：震锤低冲势贴身时先拉弧蓄势再满冲锋重压撞击。
 */
export function computeHeroPersonalityAim(
  bot: BallBody,
  enemy: BallBody | null,
  ally: BallBody | null,
  roster: readonly BallBody[],
  baseAimX: number,
  baseAimY: number,
  enemyDist: number,
  cds: SkillCds,
): { x: number; y: number } {
  if (!enemy || bot.nonCombatNoDamage) {
    return { x: baseAimX, y: baseAimY };
  }
  const personality = heroBotPersonalityOf(bot.hero);
  const w = arenaWidth();
  const h = arenaHeight();

  if (personality === 'wall_ricochet') {
    const needPrismStack =
      bot.hero === 'prism' && (bot.prismWallStacks ?? 0) === 0 && (bot.passiveIcdRemain ?? 0) <= 0;
    const needRingWall =
      bot.hero === 'ring' &&
      !bot.slideWalls &&
      ((bot.fieldRemain <= 0 && (bot.passiveIcdRemain ?? 0) <= 0) ||
        (cds[2] <= 0.35 && bot.fieldRemain > 0));
    if ((needPrismStack || needRingWall) && enemyDist > 3.1) {
      const ownBoard = bot.hero === 'prism' ? getPrismBoard(bot.id) : null;
      const wallCandidates: Array<{ x: number; y: number; dist: number }> = [
        { x: 0.6, y: bot.y, dist: bot.x },
        { x: w - 0.6, y: bot.y, dist: w - bot.x },
        { x: bot.x, y: 0.6, dist: bot.y },
        { x: bot.x, y: h - 0.6, dist: h - bot.y },
      ];
      if (ownBoard) {
        const bx = (ownBoard.x0 + ownBoard.x1) * 0.5;
        const by = (ownBoard.y0 + ownBoard.y1) * 0.5;
        wallCandidates.push({ x: bx, y: by, dist: Math.hypot(bx - bot.x, by - bot.y) * 0.85 });
      }
      wallCandidates.sort((a, b) => a.dist - b.dist);
      const nearest = wallCandidates[0];
      const maxWallSeek = bot.hero === 'ring' ? 3.8 : 5.2;
      if (nearest && nearest.dist > 0.8 && nearest.dist <= maxWallSeek) {
        const toWall = normVec(nearest.x - bot.x, nearest.y - bot.y, baseAimX, baseAimY);
        return normVec(toWall.x * 0.72 + baseAimX * 0.28, toWall.y * 0.72 + baseAimY * 0.28, baseAimX, baseAimY);
      }
    }
    if (bot.hero === 'prism') {
      if (bot.spearCdRemain <= 0.15 && enemyDist <= 5.0) {
        return { x: baseAimX, y: baseAimY };
      }
      if (enemyDist < 3.6) {
        const awayX = bot.x - enemy.x;
        const awayY = bot.y - enemy.y;
        const tanSign = bot.id % 2 === 0 ? 1 : -1;
        const tanX = -awayY * tanSign;
        const tanY = awayX * tanSign;
        return normVec(awayX * 0.58 + tanX * 0.42, awayY * 0.58 + tanY * 0.42, baseAimX, baseAimY);
      }
    }
    // 平时从场地内侧切入，把敌骑向最近边墙驱赶以便触发壁震/折弹
    const center = arenaCenter();
    const herdX = enemy.x + (center.x - enemy.x) * 0.22 - bot.x;
    const herdY = enemy.y + (center.y - enemy.y) * 0.22 - bot.y;
    return normVec(baseAimX * 0.7 + herdX * 0.12, baseAimY * 0.7 + herdY * 0.12, baseAimX, baseAimY);
  }

  if (personality === 'flank_backstab') {
    if (bot.hero === 'arc' && enemyDist >= 1.7 && enemyDist <= 9.2) {
      // 闪弧已贴近且握有主动撞窗、回印引爆或淬毒枪尖就绪时，果断直插刺背收割而非永远在外围绕圈
      if (
        enemyDist <= 3.2 &&
        (bot.activeRamRemain > 0 ||
          enemy.echoMarkRemain > 0 ||
          (bot.grazeRemain > 0 && bot.spearCdRemain <= 0.15))
      ) {
        return { x: baseAimX, y: baseAimY };
      }
      const efx = enemy.facingX;
      const efy = enemy.facingY;
      const fLen = Math.hypot(efx, efy) || 1;
      const ufx = efx / fLen;
      const ufy = efy / fLen;
      // 目标背后 2.3 格背刺落位；若当前处于敌正面，先经侧翼绕弧切背
      const botFromEnemyX = bot.x - enemy.x;
      const botFromEnemyY = bot.y - enemy.y;
      const frontDot = (botFromEnemyX * ufx + botFromEnemyY * ufy) / Math.max(0.5, enemyDist);
      const sideSign = botFromEnemyX * -ufy + botFromEnemyY * ufx >= 0 ? 1 : -1;
      const rearX = enemy.x - ufx * 2.3 + (frontDot > 0.15 ? -ufy * sideSign * 1.9 : 0);
      const rearY = enemy.y - ufy * 2.3 + (frontDot > 0.15 ? ufx * sideSign * 1.9 : 0);
      return normVec(rearX - bot.x, rearY - bot.y, baseAimX, baseAimY);
    }
    if (bot.hero === 'gale' && enemyDist >= 1.9 && enemyDist <= 8.5) {
      // 风镰沿侧舷切向滑过（±2.0 格侧偏），最大化 ±72° 侧舷弧形镰扫覆盖面而不死怼马头
      const toEx = enemy.x - bot.x;
      const toEy = enemy.y - bot.y;
      const px = -toEy / Math.max(0.5, enemyDist);
      const py = toEx / Math.max(0.5, enemyDist);
      const velSide = bot.vx * px + bot.vy * py >= 0 ? 1 : -1;
      const flankX = enemy.x + px * velSide * 2.0;
      const flankY = enemy.y + py * velSide * 2.0;
      return normVec(flankX - bot.x, flankY - bot.y, baseAimX, baseAimY);
    }
    return { x: baseAimX, y: baseAimY };
  }

  if (personality === 'guard_support') {
    // 组队优先寻觅 11 格内最虚弱友军贴身庇护/前排挡拆
    let weakAlly: BallBody | null = null;
    let lowestRatio = 0.82;
    if (bot.team) {
      for (const mate of roster) {
        if (!mate.inPlay || mate.id === bot.id || mate.team !== bot.team) {
          continue;
        }
        const d = Math.hypot(mate.x - bot.x, mate.y - bot.y);
        const ratio = mate.hp / Math.max(1, mate.maxHp);
        if (d <= 11.5 && ratio < lowestRatio) {
          lowestRatio = ratio;
          weakAlly = mate;
        }
      }
    }
    const guardTarget = weakAlly ?? (ally && ally.hp < ally.maxHp * 0.78 ? ally : null);
    if (guardTarget) {
      const dAlly = Math.hypot(guardTarget.x - bot.x, guardTarget.y - bot.y);
      if (bot.hero === 'chain' && dAlly > 3.6) {
        return normVec(guardTarget.x - bot.x, guardTarget.y - bot.y, baseAimX, baseAimY);
      }
      if (bot.hero === 'mirror' && bot.mirrorLedger < 24) {
        // 镜卫挡拆在伤友与敌骑连线中段吸收伤害入账
        const screenX = guardTarget.x * 0.55 + enemy.x * 0.45;
        const screenY = guardTarget.y * 0.55 + enemy.y * 0.45;
        return normVec(screenX - bot.x, screenY - bot.y, baseAimX, baseAimY);
      }
    }
    // 单挑或满血游走：镜卫低账本/链生残血近身时切向拉距至 5.2 格外
    const wantKite =
      enemyDist < 4.5 &&
      ((bot.hero === 'mirror' && bot.mirrorLedger < 24 && cds[1] > 0.6) ||
        (bot.hero === 'chain' && bot.hp < bot.maxHp * 0.65));
    if (wantKite) {
      const awayX = bot.x - enemy.x;
      const awayY = bot.y - enemy.y;
      const tanX = -awayY;
      const tanY = awayX;
      return normVec(awayX * 0.6 + tanX * 0.4, awayY * 0.6 + tanY * 0.4, baseAimX, baseAimY);
    }
    return { x: baseAimX, y: baseAimY };
  }

  if (personality === 'zone_anchor') {
    if (bot.hero === 'well') {
      const stake = getStake(bot.id);
      if (stake) {
        const dStake = Math.hypot(bot.x - stake.x, bot.y - stake.y);
        const enemyStakeD = Math.hypot(enemy.x - stake.x, enemy.y - stake.y);
        if (dStake > 4.8) {
          // 保持身处己方索桩 5.5 格熟地游猎圈内
          return normVec(
            (stake.x - bot.x) * 0.72 + baseAimX * 0.28,
            (stake.y - bot.y) * 0.72 + baseAimY * 0.28,
            baseAimX,
            baseAimY,
          );
        }
        if (enemyStakeD <= 8.5 && enemyStakeD > 0.6) {
          // 绕至敌骑相对索桩的另一侧，使敌骑落入【井绳—索桩】绷线夹角
          const sx = (enemy.x - stake.x) / enemyStakeD;
          const sy = (enemy.y - stake.y) / enemyStakeD;
          const trapPosX = Math.max(1.4, Math.min(w - 1.4, stake.x + sx * Math.min(4.6, enemyStakeD + 2.2)));
          const trapPosY = Math.max(1.4, Math.min(h - 1.4, stake.y + sy * Math.min(4.6, enemyStakeD + 2.2)));
          return normVec(trapPosX - bot.x, trapPosY - bot.y, baseAimX, baseAimY);
        }
      }
      return { x: baseAimX, y: baseAimY };
    }
    // 钉壳（静态铁砧阵地）：敌骑高速扑来且 ≤4.4 格时，微微横摆稳桩诱敌入刺盾/铁砧减伤区
    if (bot.hero === 'nail' && enemyDist <= 4.4) {
      const toBotX = bot.x - enemy.x;
      const toBotY = bot.y - enemy.y;
      const enemyClosing = (enemy.vx * toBotX + enemy.vy * toBotY) / Math.max(0.5, enemyDist);
      if (enemyClosing > 1.2) {
        const perpX = -baseAimY;
        const perpY = baseAimX;
        const sign = bot.vx * perpX + bot.vy * perpY >= 0 ? 1 : -1;
        return normVec(baseAimX * 0.35 + perpX * sign * 0.65, baseAimY * 0.35 + perpY * sign * 0.65, baseAimX, baseAimY);
      }
    }
    return { x: baseAimX, y: baseAimY };
  }

  // kinetic_charger（钩刺/震锤）：震锤低冲势近身缠斗时主动外甩弧线蓄势，避免低速刮擦吃 ×0.78 惩罚
  if (bot.hero === 'quake' && bot.gallopCharge < 0.62 && bot.activeRamRemain <= 0 && enemyDist < 4.6) {
    const perpX = -baseAimY;
    const perpY = baseAimX;
    const sign = bot.vx * perpX + bot.vy * perpY >= 0 ? 1 : -1;
    return normVec(baseAimX * 0.45 + perpX * sign * 0.55, baseAimY * 0.45 + perpY * sign * 0.55, baseAimX, baseAimY);
  }
  return { x: baseAimX, y: baseAimY };
}

export type SimpleBot = {
  tick: (
    dt: number,
    roster: readonly BallBody[],
    phase: MatchPhase,
    chargeRemain?: number,
    seekMid?: boolean,
    ctx?: SimpleBotTickContext,
  ) => CollisionHit[];
  afterPhysics: (dt: number, roster: readonly BallBody[], wallHit: boolean) => CollisionHit[];
  reset: () => void;
  getCds: () => SkillCds;
  getCaster: () => SkillCaster;
  setHero: (ball: BallBody, hero: HeroId) => void;
  setRankTier: (tierIndex: number) => void;
  setProfile: (profile: BotBehaviorProfile | null) => void;
};

export type SimpleBotOpts = {
  random?: () => number;
  seed?: number;
  hookChance?: number;
  hero?: HeroId;
  rankTier?: number;
  profile?: BotBehaviorProfile | null;
  techs?: () => CombatTechSnapshot;
};

function nextWait(random: () => number, scale = 1): number {
  return (BOT_INTERVAL_SEC + random() * BOT_INTERVAL_JITTER_SEC) * scale;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function nearestAlly(bot: BallBody, roster: readonly BallBody[]): BallBody | null {
  let best: BallBody | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (const other of roster) {
    if (!other.inPlay || other.id === bot.id || other.team !== bot.team) {
      continue;
    }
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < bestD) {
      bestD = d;
      best = other;
    }
  }
  return best;
}

/** 战术优先选敌：综合距离 + 残血斩杀倾向 + 连杀金冠/高赏金星加权 */
function pickPriorityEnemy(
  bot: BallBody,
  roster: readonly BallBody[],
  focusLowHp = true,
  focusBounty = true,
): BallBody | null {
  let best: BallBody | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const other of roster) {
    if (!other.inPlay || other.id === bot.id || other.team === bot.team) {
      continue;
    }
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    const hpRatio = other.maxHp > 0 ? other.hp / other.maxHp : 1;
    const executeBonus = focusLowHp ? (hpRatio < 0.35 ? 3.2 : hpRatio < 0.6 ? 1.4 : 0) : 0;
    const streakBonus = other.killStreak >= BOUNTY_STREAK_MIN ? 2.6 : 0;
    const starBonus = other.bountyStars > 2 ? (other.bountyStars - 2) * 1.45 : 0;
    const goldBonus = other.bountyGold > 100 ? Math.min(5.2, (other.bountyGold - 100) / 26) : 0;
    const bountyBias = focusBounty ? Math.max(streakBonus, starBonus, goldBonus) : 0;
    const score = d - executeBonus - bountyBias;
    if (score < bestScore) {
      bestScore = score;
      best = other;
    }
  }
  return best;
}

/** 计算远程/指向技能的速度提前量落点，夹紧在场地安全范围内 */
export function leadTargetPos(
  bot: Pick<BallBody, 'x' | 'y'>,
  enemy: Pick<BallBody, 'x' | 'y' | 'vx' | 'vy'>,
): { x: number; y: number } {
  const dist = Math.hypot(enemy.x - bot.x, enemy.y - bot.y);
  const leadSec = clamp(dist / 13.5, 0, 0.34);
  return {
    x: clamp(enemy.x + enemy.vx * leadSec, 1.5, arenaWidth() - 1.5),
    y: clamp(enemy.y + enemy.vy * leadSec, 1.5, arenaHeight() - 1.5),
  };
}

function idleSample(aimX: number, aimY: number, pointerX?: number, pointerY?: number): ActionSample {
  return {
    aimX,
    aimY,
    hasAim: true,
    steerAim: true,
    skillPress: 0,
    confirmRelease: false,
    cancelAim: false,
    pointerX,
    pointerY,
    hasPointer: pointerX !== undefined && pointerY !== undefined,
  };
}

function castSample(
  slot: SkillSlot,
  aimX: number,
  aimY: number,
  pointerX?: number,
  pointerY?: number,
): ActionSample {
  return {
    aimX,
    aimY,
    hasAim: true,
    steerAim: true,
    skillPress: slot,
    confirmRelease: true,
    cancelAim: false,
    pointerX,
    pointerY,
    hasPointer: pointerX !== undefined && pointerY !== undefined,
  };
}

function pickApproachAim(
  bot: BallBody,
  enemy: BallBody | null,
  seekMid: boolean,
  midOverride?: { x: number; y: number } | null,
): { x: number; y: number; enemyD: number; midD: number } {
  const mid = midOverride ?? arenaCenter();
  const toMidX = mid.x - bot.x;
  const toMidY = mid.y - bot.y;
  const midD = Math.hypot(toMidX, toMidY);
  const enemyD = enemy ? Math.hypot(enemy.x - bot.x, enemy.y - bot.y) : Number.POSITIVE_INFINITY;
  let aimX = toMidX;
  let aimY = toMidY;
  if (!seekMid && enemy) {
    aimX = enemy.x - bot.x;
    aimY = enemy.y - bot.y;
  } else if (enemy && (enemyD < midD || midD < 1.2)) {
    aimX = enemy.x - bot.x;
    aimY = enemy.y - bot.y;
  }
  return { x: aimX, y: aimY, enemyD, midD };
}

function nearWall(bot: BallBody): boolean {
  return bot.x < 2.2 || bot.x > arenaWidth() - 2.2 || bot.y < 2.2 || bot.y > arenaHeight() - 2.2;
}

function ultReady(bot: BallBody): boolean {
  return bot.ultEnergy + 1e-6 >= ULT_ENERGY_MAX;
}

function pickQuakeAction(
  bot: BallBody,
  enemy: BallBody | null,
  enemyD: number,
  cds: SkillCds,
  jx: number,
  jy: number,
  leadX?: number,
  leadY?: number,
): ActionSample | null {
  const toLead =
    enemy && leadX !== undefined && leadY !== undefined
      ? normVec(leadX - bot.x, leadY - bot.y, jx, jy)
      : { x: jx, y: jy };
  const sx = toLead.x;
  const sy = toLead.y;
  if (enemy && ultReady(bot) && enemyD <= QUAKE_ULT.maxDist + 0.5) {
    return castSample(5, sx, sy, leadX, leadY);
  }
  if (enemy && cds[3] <= 0 && (enemyD <= 6.5 || bot.hp < bot.maxHp * 0.7)) {
    return castSample(4, sx, sy);
  }
  if (enemy && enemyD <= QUAKE_SWING.range + 0.3 && cds[0] <= 0) {
    return castSample(1, sx, sy);
  }
  if (enemy && enemyD >= 2.8 && enemyD <= QUAKE_LEAP.leapDist + 1.8 && cds[2] <= 0) {
    return castSample(3, sx, sy, leadX, leadY);
  }
  if (enemy && enemyD <= QUAKE_FISSURE.length + 0.6 && cds[1] <= 0) {
    return castSample(2, sx, sy);
  }
  return null;
}

function pickGaleAction(
  bot: BallBody,
  enemy: BallBody | null,
  enemyD: number,
  cds: SkillCds,
  jx: number,
  jy: number,
): ActionSample | null {
  if (enemy && ultReady(bot) && enemyD <= GALE_ULT.stormRadius + 1.5) {
    return castSample(5, jx, jy);
  }
  const blade = getGaleBoomerang(bot.id);
  if (blade && enemy && cds[2] <= 0 && Math.hypot(enemy.x - blade.x, enemy.y - blade.y) <= 2.6) {
    return castSample(3, jx, jy);
  }
  if (enemy && enemyD <= GALE_BOOMERANG.range + 0.8 && cds[0] <= 0) {
    return castSample(1, jx, jy);
  }
  if (enemy && enemyD <= 7.5 && cds[3] <= 0) {
    return castSample(4, jx, jy);
  }
  if (cds[1] <= 0 && (enemyD > 3.2 || Math.hypot(bot.vx, bot.vy) < 6.5)) {
    return castSample(2, jx, jy);
  }
  if (enemy && enemyD <= 5.5 && cds[2] <= 0) {
    return castSample(3, jx, jy);
  }
  return null;
}

function pickPrismAction(
  bot: BallBody,
  enemy: BallBody | null,
  enemyD: number,
  cds: SkillCds,
  jx: number,
  jy: number,
  leadX: number,
  leadY: number,
): ActionSample | null {
  // 折星移动朝向可能正朝墙面弹壁蓄锋或拉距，放技能必须瞄准预判敌骑方向而非墙面方向！
  const toLead = enemy ? normVec(leadX - bot.x, leadY - bot.y, jx, jy) : { x: jx, y: jy };
  const sx = toLead.x;
  const sy = toLead.y;
  if (enemy && ultReady(bot) && enemyD <= 10.5) {
    return castSample(5, sx, sy, leadX, leadY);
  }
  if (getPinnedPrismShuttle(bot.id)) {
    return castSample(1, sx, sy, leadX, leadY);
  }
  if (enemy && enemyD <= PRISM_LOCK.range && cds[1] <= 0) {
    return castSample(2, sx, sy, leadX, leadY);
  }
  // 先布弹力斜板（落在己方与敌方中段偏敌侧），便于紧接 1·飞梭撞板三散射或阻敌近身
  if (enemy && enemyD >= 2.1 && enemyD <= PRISM_BOARD.range + 2.2 && cds[2] <= 0 && !getPrismBoard(bot.id)) {
    const boardDist = Math.max(2.0, Math.min(PRISM_BOARD.range, enemyD * 0.62));
    return castSample(3, sx, sy, bot.x + sx * boardDist, bot.y + sy * boardDist);
  }
  if (enemy && enemyD <= PRISM_SHUTTLE.maxDist * 0.85 && cds[0] <= 0) {
    return castSample(1, sx, sy, leadX, leadY);
  }
  return null;
}

function pickHookAction(
  bot: BallBody,
  enemyD: number,
  cds: SkillCds,
  speed: number,
  inHookRange: boolean,
  hookChance: number,
  random: () => number,
  jx: number,
  jy: number,
  energy = 0,
  hasEnemy = false,
  leadX?: number,
  leadY?: number,
): ActionSample | null {
  if (bot.archetypeApplied) {
    const toLead =
      hasEnemy && leadX !== undefined && leadY !== undefined
        ? normVec(leadX - bot.x, leadY - bot.y, jx, jy)
        : { x: jx, y: jy };
    const sx = toLead.x;
    const sy = toLead.y;
    if (
      hasEnemy &&
      energy + 1e-6 >= ULT_ENERGY_MAX &&
      bot.hp >= bot.maxHp * 0.32 &&
      enemyD >= 2.2 &&
      enemyD <= 11.5
    ) {
      return castSample(5, sx, sy);
    }
    // 钩刺招牌连招：近身优先打 2·连刺（三段突刺+尾段回血/流血），中距 1·钩矛精准预判生擒入甜区，中近距 3·盾冲压阵撞墙
    if (hasEnemy && enemyD <= HOOK_STAB.range + 0.65 && cds[1] <= 0) {
      return castSample(2, sx, sy);
    }
    if (hasEnemy && enemyD <= HOOK_PULL.range && enemyD >= 1.8 && cds[0] <= 0) {
      return castSample(1, sx, sy);
    }
    if (hasEnemy && enemyD <= HOOK_SHOVE.dashDist + 1.4 && cds[2] <= 0) {
      return castSample(3, sx, sy);
    }
    return null;
  }
  if (hasEnemy && energy + 1e-6 >= ULT_ENERGY_MAX) {
    return castSample(5, jx, jy);
  }
  if (inHookRange && cds[0] <= 0 && random() < hookChance) {
    return castSample(1, jx, jy);
  }
  if (cds[3] <= 0 && speed > 3) {
    return castSample(4, jx, jy);
  }
  if (cds[2] <= 0) {
    return castSample(3, jx, jy);
  }
  if (cds[3] <= 0) {
    return castSample(4, jx, jy);
  }
  return null;
}

function distToNearestWall(ball: Pick<BallBody, 'x' | 'y'>): number {
  const w = arenaWidth();
  const h = arenaHeight();
  return Math.min(ball.x, w - ball.x, ball.y, h - ball.y);
}

function nearestWallDir(bot: BallBody): { x: number; y: number } {
  const w = arenaWidth();
  const h = arenaHeight();
  const dists = [
    { d: bot.x, x: -1, y: 0 },
    { d: w - bot.x, x: 1, y: 0 },
    { d: bot.y, x: 0, y: -1 },
    { d: h - bot.y, x: 0, y: 1 },
  ];
  dists.sort((a, b) => a.d - b.d);
  return { x: dists[0]!.x, y: dists[0]!.y };
}

function pickRingAction(
  bot: BallBody,
  enemy: BallBody | null,
  enemyD: number,
  cds: SkillCds,
  jx: number,
  jy: number,
  leadX: number,
  leadY: number,
): ActionSample | null {
  // 磁环贴墙走位时 (jx, jy) 可能指向边墙，主动攻击技能必须瞄准预判敌骑方向而非空墙！
  const toLead = enemy ? normVec(leadX - bot.x, leadY - bot.y, jx, jy) : { x: jx, y: jy };
  const sx = toLead.x;
  const sy = toLead.y;
  // 已进入贴壁滑行：确认贴到墙面完成超导充能（或敌已贴身）后再二段按 3 朝敌骑 14.2 速强弹，避免半路提前空弹
  if (bot.slideWalls && enemy) {
    if (distToNearestWall(bot) <= 1.55 || enemyD <= 3.2) {
      return castSample(3, sx, sy, leadX, leadY);
    }
    return null;
  }
  if (enemy && ultReady(bot) && enemyD <= RING_ULT.placeRange + 1.8) {
    return castSample(5, sx, sy, leadX, leadY);
  }
  // 敌骑贴墙时优先瞬发 2·斥波直接打满壁震双爆；其余时机先落 4·囚环再轰斥波撞电笼
  if (enemy && enemyD <= RING_WAVE.range && cds[1] <= 0 && distToNearestWall(enemy) <= 3.2) {
    return castSample(2, sx, sy, leadX, leadY);
  }
  if (enemy && enemyD <= RING_TRAP.placeRange + 1.0 && cds[3] <= 0) {
    return castSample(4, sx, sy, leadX, leadY);
  }
  if (enemy && enemyD <= RING_WAVE.range && cds[1] <= 0) {
    return castSample(2, sx, sy, leadX, leadY);
  }
  if (enemy && enemyD <= RING_FIELD.radius + 0.6 && cds[0] <= 0) {
    return castSample(1, sx, sy, leadX, leadY);
  }
  // 贴近边墙时才施放 3·壁行，并朝最近边墙切入立刻完成贴壁超导充能（避免平地空漂 4 秒自晕）
  if (cds[2] <= 0 && !bot.slideWalls && nearWall(bot) && enemy && enemyD <= 11.5) {
    const wallDir = nearestWallDir(bot);
    return castSample(3, wallDir.x, wallDir.y, leadX, leadY);
  }
  return null;
}

function pickChainAction(
  bot: BallBody,
  ally: BallBody | null,
  enemy: BallBody | null,
  cds: SkillCds,
  jx: number,
  jy: number,
): ActionSample | null {
  const allyD = ally ? Math.hypot(ally.x - bot.x, ally.y - bot.y) : Number.POSITIVE_INFINITY;
  const enemyD = enemy ? Math.hypot(enemy.x - bot.x, enemy.y - bot.y) : Number.POSITIVE_INFINITY;
  const px = ally?.x ?? enemy?.x ?? bot.x + jx * 2;
  const py = ally?.y ?? enemy?.y ?? bot.y + jy * 2;
  if (ultReady(bot) && enemy && enemyD <= CHAIN_ULT.radius + 0.3) {
    const myRatio = bot.hp / Math.max(1, bot.maxHp);
    const enemyRatio = enemy.hp / Math.max(1, enemy.maxHp);
    const allyLow = Boolean(ally && allyD <= CHAIN_ULT.radius && ally.hp / Math.max(1, ally.maxHp) < 0.55);
    if (enemy.hp <= CHAIN_ULT.minEnemyDamage || myRatio < 0.65 || enemyRatio - myRatio > 0.18 || allyLow) {
      return castSample(5, jx, jy, px, py);
    }
  }
  if (enemy && enemyD <= CHAIN_SCRAMBLE.range && cds[3] <= 0) {
    return castSample(4, jx, jy, px, py);
  }
  if (ally && ally.hp < ally.maxHp * CHAIN_TOW.lowHpRatio && allyD <= CHAIN_TOW.range && cds[2] <= 0) {
    return castSample(3, jx, jy, px, py);
  }
  if (ally && ally.hp < ally.maxHp * 0.85 && allyD <= CHAIN_HEAL.range && cds[0] <= 0) {
    return castSample(1, (ally.x - bot.x) || jx, (ally.y - bot.y) || jy, px, py);
  }
  if (enemy && enemyD <= CHAIN_HEAL.range && cds[0] <= 0) {
    return castSample(1, (enemy.x - bot.x) || jx, (enemy.y - bot.y) || jy, enemy.x, enemy.y);
  }
  if (enemy && enemyD <= CHAIN_SHIELD.range && cds[1] <= 0) {
    return castSample(2, jx, jy, enemy.x, enemy.y);
  }
  if (enemy && enemyD <= CHAIN_TOW.range && cds[2] <= 0) {
    return castSample(3, (enemy.x - bot.x) || jx, (enemy.y - bot.y) || jy, enemy.x, enemy.y);
  }
  if (bot.hp < bot.maxHp * 0.78 && cds[0] <= 0) {
    return castSample(1, jx, jy, px, py);
  }
  if (ally && allyD <= CHAIN_TOW.range && cds[2] <= 0) {
    return castSample(3, jx, jy, px, py);
  }
  return null;
}

function pickNailAction(
  bot: BallBody,
  enemy: BallBody | null,
  enemyD: number,
  cds: SkillCds,
  jx: number,
  jy: number,
): ActionSample | null {
  if (enemy && ultReady(bot) && enemyD <= NAIL_ULT.radius + 0.3) {
    return castSample(5, jx, jy);
  }
  if (enemy && enemyD <= NAIL_PIN.range && cds[3] <= 0) {
    return castSample(4, jx, jy);
  }
  if (enemy && enemyD <= NAIL_RAM.dashDist + 0.9 && cds[2] <= 0) {
    return castSample(3, jx, jy);
  }
  if ((bot.hp < bot.maxHp * 0.78 || (enemy && enemyD < 2.8)) && cds[0] <= 0) {
    return castSample(1, jx, jy);
  }
  if (enemy && enemyD < 3.4 && cds[1] <= 0) {
    return castSample(2, jx, jy);
  }
  return null;
}

function pickWellAction(
  bot: BallBody,
  enemy: BallBody | null,
  enemyD: number,
  cds: SkillCds,
  jx: number,
  jy: number,
  leadX: number,
  leadY: number,
): ActionSample | null {
  if (enemy && ultReady(bot) && enemyD <= WELL_ULT.range + 1.4) {
    return castSample(5, jx, jy, leadX, leadY);
  }
  const stake = getStake(bot.id);
  if (!stake && cds[2] <= 0) {
    return castSample(3, jx, jy, leadX, leadY);
  }
  if (stake && cds[3] <= 0) {
    return castSample(4, jx, jy, leadX, leadY);
  }
  if (!stake && enemy && enemyD <= WELL_REEL.whipRange && cds[3] <= 0) {
    return castSample(4, jx, jy, leadX, leadY);
  }
  if (enemy && enemyD <= WELL_SWAP.range && cds[1] <= 0) {
    return castSample(2, jx, jy, leadX, leadY);
  }
  if (enemy && enemyD <= WELL_BLAST.radius + 0.4 && cds[0] <= 0) {
    return castSample(1, jx, jy, leadX, leadY);
  }
  return null;
}

function pickArcAction(
  bot: BallBody,
  enemy: BallBody | null,
  enemyD: number,
  cds: SkillCds,
  jx: number,
  jy: number,
): ActionSample | null {
  const toEx = enemy ? (enemy.x - bot.x) || jx : jx;
  const toEy = enemy ? (enemy.y - bot.y) || jy : jy;
  // 虚影期间一旦近身或过半：二段主动按 4 提前现身劈出破影斩 + 刷枪尖 + 开主动撞窗
  if (bot.phaseRemain > 0 && enemy) {
    if (enemyD <= 2.9 || bot.phaseRemain <= 1.25) {
      return castSample(4, toEx, toEy);
    }
    return null;
  }
  if (enemy && ultReady(bot) && enemyD <= ARC_ULT.range) {
    return castSample(5, toEx, toEy);
  }
  if (enemy && enemyD <= ARC_MARK.range && cds[2] <= 0) {
    return castSample(3, toEx, toEy);
  }
  if (enemy && enemyD < 3.6 && cds[1] <= 0) {
    return castSample(2, toEx, toEy);
  }
  // 严格卡在侧闪有效射程（6.0 格）内施放，杜绝超距空放白白进 2.5s 罚冷
  if (enemy && enemyD <= ARC_SIDESTEP.range - 0.1 && cds[0] <= 0) {
    return castSample(1, toEx, toEy);
  }
  if (
    enemy &&
    cds[3] <= 0 &&
    (bot.hp < bot.maxHp * 0.6 || (enemyD <= 5.2 && enemyD >= 1.6 && cds[0] > 1.2))
  ) {
    return castSample(4, toEx, toEy);
  }
  return null;
}

function pickMirrorAction(
  bot: BallBody,
  enemy: BallBody | null,
  enemyD: number,
  cds: SkillCds,
  jx: number,
  jy: number,
): ActionSample | null {
  const toEx = enemy ? (enemy.x - bot.x) || jx : jx;
  const toEy = enemy ? (enemy.y - bot.y) || jy : jy;
  if (enemy && ultReady(bot) && enemyD <= MIRROR_ULT.beamRange) {
    return castSample(5, toEx, toEy, enemy.x, enemy.y);
  }
  const hasWall = getMirrorWall(bot.id) !== null;
  if (
    enemy &&
    enemyD <= MIRROR_REFLECT.range &&
    cds[1] <= 0 &&
    (bot.mirrorLedger >= 16 || hasWall || (cds[0] > 0 && cds[2] > 0))
  ) {
    return castSample(2, toEx, toEy, enemy.x, enemy.y);
  }
  if (enemy && enemyD <= 4.2 && cds[0] <= 0) {
    return castSample(1, toEx, toEy, enemy.x, enemy.y);
  }
  if (enemy && enemyD <= MIRROR_SHATTER.radius + 0.4 && cds[2] <= 0) {
    return castSample(3, toEx, toEy, enemy.x, enemy.y);
  }
  if (enemy && enemyD <= 5.2 && enemyD >= 1.8 && cds[3] <= 0) {
    return castSample(4, toEx, toEy, enemy.x, enemy.y);
  }
  return null;
}

/**
 * 全七英雄战斗 AI（红2 / 两蓝共用）：
 * 支持提前量预判、残血/高悬赏优先集火、全七英雄 1–4 技能与 5 键必杀择机释放。
 */
export function createSimpleBot(bot: BallBody, opts: SimpleBotOpts = {}): SimpleBot {
  const random = resolveRng({ random: opts.random, seed: opts.seed });
  const hookChance = opts.hookChance ?? 0.35;
  bot.hero = opts.hero ?? bot.hero ?? 'hook';
  let baseIntervalScale = 1;
  let baseJitterScale = 1;
  let intervalScale = 1;
  let jitterScale = 1;
  let steerLeadRatio = 1;
  let steerWobbleRad = 0;
  let ultCastChance = 1;
  let orbSeekScale = 1;
  let pitAvoidPad = 1.55;
  let focusLowHp = true;
  let focusBounty = true;
  let poloSoftDefense = false;
  let altarSoftPlay = false;
  let profileOverride: BotBehaviorProfile | null = opts.profile ?? null;
  let wobblePhase = random() * Math.PI * 2;

  const syncEffectiveTuning = (): void => {
    intervalScale = profileOverride?.intervalScale ?? baseIntervalScale;
    jitterScale = profileOverride?.jitterScale ?? baseJitterScale;
    steerLeadRatio = profileOverride?.steerLeadRatio ?? 1;
    steerWobbleRad = profileOverride?.steerWobbleRad ?? 0;
    ultCastChance = profileOverride?.ultCastChance ?? 1;
    orbSeekScale = profileOverride?.orbSeekScale ?? 1;
    pitAvoidPad = profileOverride?.pitAvoidPad ?? 1.55;
    focusLowHp = profileOverride?.focusLowHp ?? true;
    focusBounty = profileOverride?.focusBounty ?? true;
    poloSoftDefense = profileOverride?.poloSoftDefense ?? false;
    altarSoftPlay = profileOverride?.altarSoftPlay ?? false;
  };

  const applyTier = (tierIndex: number | undefined): void => {
    if (tierIndex === undefined) {
      baseIntervalScale = 1;
      baseJitterScale = 1;
    } else {
      const clamped = Math.max(0, Math.min(ARENA_TIERS.length - 1, Math.floor(tierIndex)));
      const tier = ARENA_TIERS[clamped];
      baseIntervalScale = tier.botIntervalScale;
      baseJitterScale = tier.botJitterScale;
    }
    syncEffectiveTuning();
  };
  applyTier(opts.rankTier);
  const casterOpts = opts.techs ? { techs: opts.techs } : undefined;
  let caster = createSkillCaster(bot.hero, casterOpts);
  let wait = nextWait(random, intervalScale) * 0.35;

  return {
    tick(dt, roster, phase, chargeRemain = 0, seekMid = true, ctx) {
      if (caster.getHero() !== bot.hero) {
        caster.reset();
        caster = createSkillCaster(bot.hero, casterOpts);
        wait = nextWait(random, intervalScale) * 0.35;
      }
      tickUltEnergy(bot, dt);
      if (!bot.inPlay || phase === 'result') {
        bot.hasAim = false;
        caster.tick(bot, dt, roster);
        return [];
      }

      if (chargeRemain > 0) {
        applyOpeningCharge(bot, dt, chargeRemain);
        return caster.tick(bot, dt, roster);
      }

      const enemy = pickPriorityEnemy(bot, roster, focusLowHp, focusBounty);
      const ally = nearestAlly(bot, roster);
      const altar = seekMid && ctx?.altar ? ctx.altar : null;
      const approach = pickApproachAim(bot, enemy, seekMid, altar);
      const aimLen = Math.hypot(approach.x, approach.y);
      let aimX = bot.facingX;
      let aimY = bot.facingY;
      if (aimLen > 1e-6) {
        aimX = approach.x / aimLen;
        aimY = approach.y / aimLen;
      }
      if (enemy && (!seekMid || approach.enemyD < approach.midD || approach.midD < 2.2)) {
        const lead = leadTargetPos(bot, enemy);
        const tx = enemy.x + (lead.x - enemy.x) * steerLeadRatio;
        const ty = enemy.y + (lead.y - enemy.y) * steerLeadRatio;
        const toEx = tx - bot.x;
        const toEy = ty - bot.y;
        const elen = Math.hypot(toEx, toEy);
        if (elen > 1e-6) {
          aimX = toEx / elen;
          aimY = toEy / elen;
        }
        if (!ctx?.rally && !ctx?.bombTag && !ctx?.ringTilt && !ctx?.royalPinball) {
          const styled = computeHeroPersonalityAim(
            bot,
            enemy,
            ally,
            roster,
            aimX,
            aimY,
            approach.enemyD,
            caster.getCds(),
          );
          aimX = styled.x;
          aimY = styled.y;
        }
      }
      // 残血且友军为链生治疗在附近时，适度向治疗队友靠拢
      if (
        ally &&
        ally.hero === 'chain' &&
        bot.hp < bot.maxHp * 0.42 &&
        approach.enemyD > 3.2
      ) {
        const adx = ally.x - bot.x;
        const ady = ally.y - bot.y;
        const alen = Math.hypot(adx, ady);
        if (alen > 2.2 && alen < 10) {
          aimX = adx / alen;
          aimY = ady / alen;
        }
      }
      const rune =
        ctx?.potion ?? (ctx?.potionWarn && ctx.potionWarn.remain <= 2.8 ? ctx.potionWarn : null);
      if (rune) {
        const rdx = rune.x - bot.x;
        const rdy = rune.y - bot.y;
        const rlen = Math.hypot(rdx, rdy);
        const wantRune =
          rlen > 1e-6 &&
          ((bot.hp < bot.maxHp * 0.72 && rlen < 15) ||
            rlen < Math.min(9.5, approach.enemyD * 1.15));
        if (wantRune) {
          aimX = rdx / rlen;
          aimY = rdy / rlen;
        }
      }
      if (ctx?.fireRing && ctx.fireRing.active) {
        const fdx = ctx.fireRing.cx - bot.x;
        const fdy = ctx.fireRing.cy - bot.y;
        const fDist = Math.hypot(fdx, fdy);
        if (fDist > Math.max(4, ctx.fireRing.radius - 2.6) && fDist > 1e-6) {
          aimX = fdx / fDist;
          aimY = fdy / fDist;
        }
      }

      if (altar) {
        const pushDir = bot.team === 'blue' ? -1 : 1;
        let intruder: BallBody | null = null;
        let intruderD = Number.POSITIVE_INFINITY;
        for (const other of roster) {
          if (!other.inPlay || other.id === bot.id || other.team === bot.team) {
            continue;
          }
          const dAltar = Math.hypot(other.x - altar.x, other.y - altar.y);
          if (dAltar <= altar.radius + 1.35) {
            const dBot = Math.hypot(other.x - bot.x, other.y - bot.y);
            if (dBot < intruderD) {
              intruderD = dBot;
              intruder = other;
            }
          }
        }
        const botAltarD = Math.hypot(altar.x - bot.x, altar.y - bot.y);
        const allyInAltar = Boolean(
          ally && Math.hypot(ally.x - altar.x, ally.y - altar.y) <= altar.radius * 0.92,
        );
        const curSpd = Math.hypot(bot.vx, bot.vy);
        let tx = altar.x;
        let ty = altar.y;
        if (intruder) {
          // 敌骑占坛/争坛：优先入圈直扑入侵敌骑将其撞出圣坛（首胜保护软化时降低提前量且偏向外缘）
          const lead = leadTargetPos(bot, intruder);
          if (altarSoftPlay) {
            const ix = intruder.x + (lead.x - intruder.x) * steerLeadRatio;
            const iy = intruder.y + (lead.y - intruder.y) * steerLeadRatio;
            tx = (ix + altar.x) * 0.5;
            ty = (iy + altar.y) * 0.5;
          } else {
            tx = (lead.x * 2 + altar.x) / 3;
            ty = (lead.y * 2 + altar.y) / 3;
          }
        } else if (
          !altarSoftPlay &&
          bot.teamSlot === 2 &&
          allyInAltar &&
          enemy &&
          Math.hypot(enemy.x - altar.x, enemy.y - altar.y) <= 8.5
        ) {
          // 队友已在坛内推车且敌骑逼近：2 号位在圣坛前侧卡位拦截图谋入圈的敌骑
          const lead = leadTargetPos(bot, enemy);
          tx = (altar.x + pushDir * 1.4 + lead.x) * 0.5;
          ty = (altar.y + lead.y) * 0.5;
        } else if (!altarSoftPlay && botAltarD <= altar.radius + 1.5 && (curSpd >= 5.0 || bot.teamSlot === 1)) {
          // 圈内无敌且速度充沛：对准圣坛中央青铜钟柱发起「撞钟寸进」并借反弹继续护车
          tx = altar.x;
          ty = altar.y;
        } else if (altarSoftPlay) {
          // 首胜保护软化：在圣坛外侧松散游走，不主动撞钟与紧贴卡位
          tx = clamp(altar.x - pushDir * 0.8, 2.0, arenaWidth() - 2.0);
          ty = altar.y + (bot.teamSlot === 2 ? 1.85 : -1.85);
        } else {
          // 稳健跟车入圈维持 2v0 极速推进（或 2.0s 掠阵余温）
          tx = clamp(altar.x + pushDir * 0.85, 2.0, arenaWidth() - 2.0);
          ty = altar.y + (bot.teamSlot === 2 ? 0.95 : -0.95);
        }
        const adx = tx - bot.x;
        const ady = ty - bot.y;
        const alen = Math.hypot(adx, ady);
        if (alen > 1e-6) {
          aimX = adx / alen;
          aimY = ady / alen;
        }
      }

      const polo = ctx?.poloBall && ctx.poloBall.inPlay ? ctx.poloBall : null;
      if (polo) {
        const attackRight = bot.team !== 'blue';
        const enemyGoalX = attackRight ? MAP_WIDTH : 0;
        const ownGoalX = attackRight ? 0 : MAP_WIDTH;
        const goalCenterY = MAP_HEIGHT / 2;
        const enemyShieldX = attackRight ? MAP_WIDTH - POLO_SHIELD_POST_X_INSET : POLO_SHIELD_POST_X_INSET;
        const shieldAhead = attackRight ? polo.x < enemyShieldX - 0.8 : polo.x > enemyShieldX + 0.8;
        const targetGoalY =
          !poloSoftDefense && shieldAhead
            ? polo.y <= goalCenterY
              ? POLO_GOAL_Y_MIN + 1.15
              : POLO_GOAL_Y_MAX - 1.15
            : goalCenterY;
        const gDx = enemyGoalX - polo.x;
        const gDy = targetGoalY - polo.y;
        const gLen = Math.hypot(gDx, gDy) || 1;
        const gx = gDx / gLen;
        const gy = gDy / gLen;

        // 2 号位在战球处于中后场时兼顾门前协防解围；1 号位积极绕到球后对准敌门抽射
        const ownDanger = attackRight ? polo.x < 11.5 : polo.x > MAP_WIDTH - 11.5;
        let tx: number;
        let ty: number;
        if (!poloSoftDefense && bot.teamSlot === 2 && ownDanger) {
          tx = (ownGoalX + polo.x * 2) / 3;
          ty = (goalCenterY + polo.y * 2) / 3;
        } else if (poloSoftDefense && bot.teamSlot === 2) {
          // 首胜保护软化：敌方 2 号位不做死守门前与双人夹球，在中场偏外侧游弋
          tx = clamp((polo.x + MAP_WIDTH * 0.5) * 0.5, 2.2, MAP_WIDTH - 2.2);
          ty = clamp(polo.y + (polo.y < goalCenterY ? 2.1 : -2.1), 1.8, MAP_HEIGHT - 1.8);
        } else {
          const wrapDist = poloSoftDefense ? 2.55 : 1.65;
          const strikeDist = poloSoftDefense ? 2.2 : 3.6;
          const behindX = polo.x - gx * wrapDist;
          const behindY = Math.max(1.8, Math.min(MAP_HEIGHT - 1.8, polo.y - gy * wrapDist));
          const distToBall = Math.hypot(polo.x - bot.x, polo.y - bot.y);
          const onAttackSide = (polo.x - bot.x) * gx + (polo.y - bot.y) * gy > 0.35;
          if (distToBall < strikeDist && onAttackSide) {
            // 已处于球后方射门线：直接以 2.24 枪尖刺穿战球轰向敌门
            tx = polo.x + gx * 1.4;
            ty = polo.y + gy * 1.4;
          } else {
            tx = behindX;
            ty = behindY;
          }
        }
        const pdx = tx - bot.x;
        const pdy = ty - bot.y;
        const plen = Math.hypot(pdx, pdy);
        if (plen > 1e-6) {
          aimX = pdx / plen;
          aimY = pdy / plen;
        }
      }
      if (
        ctx?.brawlOrbs &&
        ctx.brawlOrbs.length > 0 &&
        orbSeekScale > 0 &&
        bot.ultEnergy < ULT_ENERGY_MAX - 8
      ) {
        let bestOrb: { x: number; y: number; kind: 'mega' | 'spark' } | null = null;
        let bestScore = Number.POSITIVE_INFINITY;
        const megaRange = 11 * orbSeekScale;
        const sparkRange = 6.2 * orbSeekScale;
        for (const orb of ctx.brawlOrbs) {
          const d = Math.hypot(orb.x - bot.x, orb.y - bot.y);
          const weighted = orb.kind === 'mega' ? d - 2.6 : d;
          if (d <= (orb.kind === 'mega' ? megaRange : sparkRange) && weighted < bestScore) {
            bestScore = weighted;
            bestOrb = orb;
          }
        }
        if (bestOrb && (!enemy || approach.enemyD > 3.6 || (bestOrb.kind === 'mega' && orbSeekScale >= 0.7))) {
          const odx = bestOrb.x - bot.x;
          const ody = bestOrb.y - bot.y;
          const olen = Math.hypot(odx, ody);
          if (olen > 1e-6) {
            aimX = odx / olen;
            aimY = ody / olen;
          }
        }
      }
      if (ctx?.royale) {
        const ring = ctx.fireRing;
        const outsideRing =
          Boolean(ring?.active) &&
          Math.hypot(bot.x - ring!.cx, bot.y - ring!.cy) > Math.max(4.5, ring!.radius - 2.6);
        if (!outsideRing) {
          const hpRatio = bot.maxHp > 0 ? bot.hp / bot.maxHp : 1;
          let targetPos: { x: number; y: number } | null = null;
          // 1) 优先拾取近距掉落战利品印记
          let bestOrbDist = 11.5;
          for (const orb of ctx.royale.orbs) {
            const d = Math.hypot(orb.x - bot.x, orb.y - bot.y);
            if (d < bestOrbDist) {
              bestOrbDist = d;
              targetPos = orb;
            }
          }
          // 2) 血量健康时争夺圣王金箱空投
          if (!targetPos && hpRatio > 0.52) {
            const dropCrate = ctx.royale.crates.find(
              (c) => c.kind === 'airdrop' && Math.hypot(c.x - bot.x, c.y - bot.y) <= 26,
            );
            if (dropCrate) {
              targetPos = dropCrate;
            } else {
              const dropWarn = ctx.royale.airdropWarns.find(
                (w) => w.remain <= 5 && Math.hypot(w.x - bot.x, w.y - bot.y) <= 24,
              );
              if (dropWarn) {
                targetPos = dropWarn;
              }
            }
          }
          // 3) 发育期（或无近敌时）主动寻箱破箱进化
          if (!targetPos && (ctx.royale.stage === 'loot' || !enemy || approach.enemyD > 11)) {
            let bestCrateScore = Number.POSITIVE_INFINITY;
            const maxCrateRange = ctx.royale.stage === 'loot' ? 28 : 16;
            for (const c of ctx.royale.crates) {
              const d = Math.hypot(c.x - bot.x, c.y - bot.y);
              if (d > maxCrateRange) {
                continue;
              }
              if (ring?.active && Math.hypot(c.x - ring.cx, c.y - ring.cy) > ring.radius - 1.5) {
                continue;
              }
              const sc = d - (c.kind === 'airdrop' ? 8 : c.kind === 'iron' ? 3.5 : 0);
              if (sc < bestCrateScore) {
                bestCrateScore = sc;
                targetPos = c;
              }
            }
          }
          if (targetPos && (!enemy || approach.enemyD > 5.2 || ctx.royale.stage === 'loot')) {
            const rdx = targetPos.x - bot.x;
            const rdy = targetPos.y - bot.y;
            const rlen = Math.hypot(rdx, rdy);
            if (rlen > 1e-6) {
              aimX = rdx / rlen;
              aimY = rdy / rlen;
            }
          }
        }
      }
      let rallySkillAllowed = true;
      let rallySkillAimX = aimX;
      let rallySkillAimY = aimY;
      if (ctx?.rally) {
        if (phase === 'countdown') {
          aimX = 1;
          aimY = 0;
        } else {
          const selfInfo = ctx.rally.riders.find((r) => r.ballId === bot.id);
          const nextCp = selfInfo?.nextCpIndex ?? 1;
          const useLower = bot.id % 3 === 2 && ctx.rally.lavaPhase === 'idle';
          const route = useLower ? RALLY_WAYPOINTS_LOWER : RALLY_WAYPOINTS_UPPER;
          const gateIdxs: number[] = [];
          for (let i = 0; i < route.length; i++) {
            if (route[i]!.cpGate === nextCp) {
              gateIdxs.push(i);
            }
          }
          let targetWp = route[gateIdxs[gateIdxs.length - 1] ?? 0]!;
          for (let k = 0; k < gateIdxs.length; k++) {
            const idx = gateIdxs[k]!;
            const wp = route[idx]!;
            const nextWp = route[(idx + 1) % route.length]!;
            const segDx = nextWp.x - wp.x;
            const segDy = nextWp.y - wp.y;
            const segLen = Math.hypot(segDx, segDy) || 1;
            const toWpDot = ((wp.x - bot.x) * segDx + (wp.y - bot.y) * segDy) / segLen;
            if (toWpDot > 1.6 || k === gateIdxs.length - 1) {
              targetWp = wp;
              break;
            }
          }
          // 加一点轻度横向分道偏移避免 8 骑完全叠在同一像素线上
          const laneShift = ((bot.id % 4) - 1.5) * 0.75;
          const fwd = rallyForwardDirAt(bot.x, bot.y);
          let tx = targetWp.x - fwd.y * laneShift;
          let ty = targetWp.y + fwd.x * laneShift;
          // 规避西侧弯心石墩
          const dPost = Math.hypot(bot.x - RALLY_WEST_POST.x, bot.y - RALLY_WEST_POST.y);
          if (dPost < RALLY_WEST_POST.radius + 3.2) {
            const px = bot.x - RALLY_WEST_POST.x;
            const py = bot.y - RALLY_WEST_POST.y;
            const pLen = Math.hypot(px, py) || 1;
            tx += (px / pLen) * 3.5;
            ty += (py / pLen) * 3.5;
          }
          // 预警/喷发期间规避熔岩喷口
          if (ctx.rally.lavaPhase !== 'idle') {
            const dLava = Math.hypot(bot.x - RALLY_LAVA_VENT.x, bot.y - RALLY_LAVA_VENT.y);
            if (dLava < RALLY_LAVA_VENT.radius + 3.5) {
              tx += (bot.x - RALLY_LAVA_VENT.x) * 1.4;
              ty += (bot.y < RALLY_LAVA_VENT.y ? -3.0 : 3.0);
            }
          }
          const rdx = tx - bot.x;
          const rdy = ty - bot.y;
          const rlen = Math.hypot(rdx, rdy);
          if (rlen > 1e-6) {
            aimX = rdx / rlen;
            aimY = rdy / rlen;
          }
          // 竞速模式技能仅针对前方或紧贴身后的对手，不回头缠斗
          rallySkillAimX = aimX;
          rallySkillAimY = aimY;
          rallySkillAllowed = false;
          if (enemy && approach.enemyD <= 9.2) {
            const edx = enemy.x - bot.x;
            const edy = enemy.y - bot.y;
            const eLen = Math.hypot(edx, edy) || 1;
            const dotAlong = (edx * fwd.x + edy * fwd.y) / eLen;
            if ((dotAlong > 0.32 && approach.enemyD >= 1.6) || approach.enemyD <= 3.6) {
              rallySkillAllowed = true;
              rallySkillAimX = edx / eLen;
              rallySkillAimY = edy / eLen;
            }
          }
          // 疾风/铁钉/震锤/链锤自带增速或护身位移技能可在直道主动释放
          if (!rallySkillAllowed && (bot.hero === 'gale' || bot.hero === 'nail' || bot.hero === 'ring' || bot.hero === 'quake')) {
            rallySkillAllowed = true;
          }
        }
      }
      if (ctx?.bombTag && phase !== 'countdown') {
        const bt = ctx.bombTag;
        const holding = Boolean(bot.bombTag?.holdingBomb);
        const rect = bt.safeRect;
        const padX = 2.6;
        const padY = 2.2;
        const safeMinX = rect.minX + padX;
        const safeMaxX = rect.maxX - padX;
        const safeMinY = rect.minY + padY;
        const safeMaxY = rect.maxY - padY;

        if (holding) {
          // 持弹猎手：锁定最近可传弹的存活目标并提前量猛追
          let chase: BallBody | null = null;
          let bestScore = Number.POSITIVE_INFINITY;
          for (const other of roster) {
            if (!other.inPlay || other.id === bot.id) {
              continue;
            }
            if (other.bombTag?.eliminated || other.bombTag?.holdingBomb) {
              continue;
            }
            if ((other.bombTag?.passImmuneRemain ?? 0) > 0.15) {
              continue;
            }
            const d = Math.hypot(other.x - bot.x, other.y - bot.y);
            const rookiePlayerBias = !focusBounty && other.team === 'red' ? 2.6 : 0;
            const sc = d + rookiePlayerBias;
            if (sc < bestScore) {
              bestScore = sc;
              chase = other;
            }
          }
          if (chase) {
            const lead = 0.22 * steerLeadRatio;
            const tx = clamp(chase.x + chase.vx * lead, safeMinX, safeMaxX);
            const ty = clamp(chase.y + chase.vy * lead, safeMinY, safeMaxY);
            const dx = tx - bot.x;
            const dy = ty - bot.y;
            const len = Math.hypot(dx, dy);
            if (len > 1e-6) {
              aimX = dx / len;
              aimY = dy / len;
            }
            rallySkillAllowed = bestScore <= 11.5;
            rallySkillAimX = aimX;
            rallySkillAimY = aimY;
          }
        } else {
          // 逃生骑士：背离全部持弹者 + 贴着安全区圆润绕圈防卡角，近身时反制甩开
          let fleeX = 0;
          let fleeY = 0;
          let nearCarrier: { x: number; y: number; dist: number } | null = null;
          for (const b of bt.bombs) {
            if (b.holderId === bot.id) {
              continue;
            }
            const dx = bot.x - b.x;
            const dy = bot.y - b.y;
            const dist = Math.hypot(dx, dy);
            const urgency = b.fuseRemain <= 3.5 ? 1.55 : 1;
            const weight = urgency / Math.pow(Math.max(1.2, dist), 1.55);
            if (dist > 1e-5) {
              fleeX += (dx / dist) * weight;
              fleeY += (dy / dist) * weight;
            }
            if (!nearCarrier || dist < nearCarrier.dist) {
              nearCarrier = { x: b.x, y: b.y, dist };
            }
          }
          // 远离安全框边壁，改向场内切线绕弯避免被堵在死角
          const cx = (safeMinX + safeMaxX) * 0.5;
          const cy = (safeMinY + safeMaxY) * 0.5;
          if (bot.x < safeMinX) fleeX += (safeMinX - bot.x) * 0.55;
          if (bot.x > safeMaxX) fleeX -= (bot.x - safeMaxX) * 0.55;
          if (bot.y < safeMinY) fleeY += (safeMinY - bot.y) * 0.65;
          if (bot.y > safeMaxY) fleeY -= (bot.y - safeMaxY) * 0.65;
          // 轻微顺时针切向绕场分量，保证逃生路线顺滑不撞墙
          const toCenterX = cx - bot.x;
          const toCenterY = cy - bot.y;
          const cLen = Math.hypot(toCenterX, toCenterY) || 1;
          const orbitSign = bot.id % 2 === 0 ? 1 : -1;
          fleeX += (-toCenterY / cLen) * 0.14 * orbitSign;
          fleeY += (toCenterX / cLen) * 0.14 * orbitSign;

          const fLen = Math.hypot(fleeX, fleeY);
          if (fLen > 1e-6) {
            aimX = fleeX / fLen;
            aimY = fleeY / fLen;
          }
          if (nearCarrier && nearCarrier.dist <= 5.6) {
            const pdx = nearCarrier.x - bot.x;
            const pdy = nearCarrier.y - bot.y;
            const pLen = Math.hypot(pdx, pdy) || 1;
            rallySkillAllowed = true;
            rallySkillAimX = pdx / pLen;
            rallySkillAimY = pdy / pLen;
          } else {
            rallySkillAllowed = false;
          }
        }
      }
      if (ctx?.ringTilt && phase !== 'countdown') {
        const rt = ctx.ringTilt;
        type TargetChoice = { x: number; y: number; dx: number; dy: number; bi: boolean; score: number };
        let best: TargetChoice | null = null;
        for (const r of rt.rings) {
          const d = Math.hypot(r.x - bot.x, r.y - bot.y);
          const valueBias = r.kind === 'royal' ? 14 : r.kind === 'wind' ? 5.5 : r.kind === 'festive' ? 3.5 : 0;
          const sc = d - valueBias;
          if (!best || sc < best.score) {
            best = { x: r.x, y: r.y, dx: r.dirX, dy: r.dirY, bi: r.bidirectional, score: sc };
          }
        }
        if (rt.royalWarn && (!best || best.score > 2.5)) {
          const rw = rt.royalWarn;
          const d = Math.hypot(rw.x - bot.x, rw.y - bot.y);
          const sc = d - 11.0;
          if (!best || sc < best.score) {
            best = { x: rw.x, y: rw.y, dx: rw.dirX, dy: rw.dirY, bi: false, score: sc };
          }
        }
        if (best) {
          const toRingX = best.x - bot.x;
          const toRingY = best.y - bot.y;
          const distToRing = Math.hypot(toRingX, toRingY) || 1;
          const align = (toRingX * best.dx + toRingY * best.dy) / distToRing;
          let tx = best.x + best.dx * 1.4;
          let ty = best.y + best.dy * 1.4;
          if (!best.bi && align < 0.35 && distToRing < 9.0) {
            // 从环面入口后侧绕弧切入，避免逆向撞环
            const entryX = clamp(best.x - best.dx * 4.2, 2.2, arenaWidth() - 2.2);
            const entryY = clamp(best.y - best.dy * 4.2, 2.2, arenaHeight() - 2.2);
            tx = entryX;
            ty = entryY;
          }
          const steerX = tx - bot.x;
          const steerY = ty - bot.y;
          const sLen = Math.hypot(steerX, steerY);
          if (sLen > 1e-6) {
            aimX = steerX / sLen;
            aimY = steerY / sLen;
          }
          rallySkillAllowed = distToRing <= 10.5;
          rallySkillAimX = toRingX / distToRing;
          rallySkillAimY = toRingY / distToRing;
          // 娱乐互坑：若近身 5.6 格内有同争彩环的敌骑，顺路对其施放技能抢道/击破掠分
          let nearFoe: BallBody | null = null;
          let nearFoeDist = 5.6;
          for (const other of roster) {
            if (!other.inPlay || other.id === bot.id || (other.team && other.team === bot.team)) {
              continue;
            }
            const fd = Math.hypot(other.x - bot.x, other.y - bot.y);
            if (fd < nearFoeDist) {
              nearFoeDist = fd;
              nearFoe = other;
            }
          }
          if (nearFoe && (nearFoe.hp <= nearFoe.maxHp * 0.55 || nearFoeDist <= 4.4)) {
            const fdx = nearFoe.x - bot.x;
            const fdy = nearFoe.y - bot.y;
            const fLen = Math.hypot(fdx, fdy) || 1;
            rallySkillAllowed = true;
            rallySkillAimX = fdx / fLen;
            rallySkillAimY = fdy / fLen;
          }
        }
      }
      if (ctx?.royalPinball && phase !== 'countdown') {
        const pb = ctx.royalPinball;
        let bestX = arenaWidth() * 0.5;
        let bestY = arenaHeight() * 0.5;
        let bestScore = Infinity;

        if (pb.shrine.active) {
          const d = Math.hypot(pb.shrine.x - bot.x, pb.shrine.y - bot.y);
          bestScore = d - 16;
          bestX = pb.shrine.x;
          bestY = pb.shrine.y;
        }
        for (const b of pb.bumpers) {
          const d = Math.hypot(b.x - bot.x, b.y - bot.y);
          const sc = d - (b.isLead ? 12.5 : 3.5);
          if (sc < bestScore) {
            bestScore = sc;
            bestX = b.x;
            bestY = b.y;
          }
        }
        for (const t of pb.targets) {
          if (t.down) {
            continue;
          }
          const d = Math.hypot(t.x - bot.x, t.y - bot.y);
          const sc = d - (t.gilded ? 10.5 : 5.5);
          if (sc < bestScore) {
            bestScore = sc;
            bestX = t.x;
            bestY = t.y;
          }
        }
        for (const o of pb.orbs) {
          const d = Math.hypot(o.x - bot.x, o.y - bot.y);
          const sc = d - 4.0;
          if (sc < bestScore) {
            bestScore = sc;
            bestX = o.x;
            bestY = o.y;
          }
        }
        for (const r of pb.ramps) {
          const d = Math.hypot(r.x0 - bot.x, r.y0 - bot.y);
          const sc = d - 4.8;
          if (sc < bestScore) {
            bestScore = sc;
            bestX = r.x0 + r.dirX * 2.4;
            bestY = r.y0 + r.dirY * 2.4;
          }
        }

        // 近身残血或抢钟对手可顺路撞飞掠分 (+400)
        let nearFoe: BallBody | null = null;
        let nearFoeDist = 5.4;
        for (const other of roster) {
          if (!other.inPlay || other.id === bot.id || (other.team && other.team === bot.team)) {
            continue;
          }
          const fd = Math.hypot(other.x - bot.x, other.y - bot.y);
          if (fd < nearFoeDist) {
            nearFoeDist = fd;
            nearFoe = other;
          }
        }
        if (nearFoe && nearFoe.hp <= nearFoe.maxHp * 0.45) {
          bestX = nearFoe.x;
          bestY = nearFoe.y;
        }
        const tx = bestX - bot.x;
        const ty = bestY - bot.y;
        const tLen = Math.hypot(tx, ty);
        if (tLen > 1e-6) {
          aimX = tx / tLen;
          aimY = ty / tLen;
          rallySkillAllowed = tLen <= 10.0;
          rallySkillAimX = aimX;
          rallySkillAimY = aimY;
        }
        if (nearFoe && nearFoeDist <= 4.6) {
          const fdx = nearFoe.x - bot.x;
          const fdy = nearFoe.y - bot.y;
          const fLen = Math.hypot(fdx, fdy) || 1;
          rallySkillAllowed = true;
          rallySkillAimX = fdx / fLen;
          rallySkillAimY = fdy / fLen;
        }
      }
      if (ctx?.brawlPits && ctx.brawlPits.length > 0 && pitAvoidPad > 0) {
        for (const pit of ctx.brawlPits) {
          const d = Math.hypot(bot.x - pit.x, bot.y - pit.y);
          if (d <= pit.radius + pitAvoidPad) {
            const safeY = pit.side === 'north' ? 0.85 : -0.85;
            const nLen = Math.hypot(aimX, safeY) || 1;
            aimX /= nLen;
            aimY = safeY / nLen;
            break;
          }
        }
      }
      if (steerWobbleRad > 0 && dt > 0 && !ctx?.rally) {
        wobblePhase += dt * 1.9;
        const wOff = Math.sin(wobblePhase) * steerWobbleRad;
        const cosW = Math.cos(wOff);
        const sinW = Math.sin(wOff);
        const rx = aimX * cosW - aimY * sinW;
        const ry = aimX * sinW + aimY * cosW;
        aimX = rx;
        aimY = ry;
      }
      bot.aimX = aimX;
      bot.aimY = aimY;
      bot.hasAim = true;
      if (
        dt > 0 &&
        bot.stunRemain <= 0 &&
        bot.pinRemain <= 0 &&
        !caster.isDisplacing() &&
        !isBrakeConvoyPassenger(bot) &&
        bot.frictionMul === 1
      ) {
        stepWarhorseGait(bot, {
          dt,
          hasAim: true,
          aimX,
          aimY,
          stalled: phase === 'countdown',
          lockRawAim: caster.getAimingSlot() !== 0 || caster.getWindup() !== null,
        });
      } else if (dt > 0) {
        bot.horseDriveRemain = 0;
      }

      if (phase === 'countdown') {
        return caster.tick(bot, dt, roster);
      }

      wait -= dt;
      const leadPos = enemy ? leadTargetPos(bot, enemy) : { x: bot.x + aimX * 2, y: bot.y + aimY * 2 };
      const pointerX = enemy ? leadPos.x : undefined;
      const pointerY = enemy ? leadPos.y : undefined;
      let sample = idleSample(aimX, aimY, pointerX, pointerY);
      const rawCds = caster.getCds();
      const cds: SkillCds = [rawCds[0], rawCds[1], rawCds[2], rawCds[3]];
      if (bot.archetypeApplied) {
        // 被动槽由常驻被动引擎自动触发，AI 仅主动释放 3 主动技 + 必杀
        cds[heroPassiveSlot(bot.hero) - 1] = 999;
      }
      const speed = Math.hypot(bot.vx, bot.vy);
      const arcPhaseCancelReady =
        bot.hero === 'arc' && bot.phaseRemain > 0 && bot.phaseRemain <= 2.15;
      const canAct =
        wait <= 0 &&
        (!caster.isHardBusy() || arcPhaseCancelReady) &&
        !skillsBlocked(bot) &&
        rallySkillAllowed;

      if (canAct) {
        wait = nextWait(random, intervalScale);
        const jitter = (random() - 0.5) * 2 * BOT_AIM_JITTER_RAD * jitterScale;
        const baseAimX = ctx?.rally ? rallySkillAimX : aimX;
        const baseAimY = ctx?.rally ? rallySkillAimY : aimY;
        const ang = Math.atan2(baseAimY, baseAimX) + jitter;
        const jx = Math.cos(ang);
        const jy = Math.sin(ang);
        const picked =
          bot.hero === 'ring'
            ? pickRingAction(bot, enemy, approach.enemyD, cds, jx, jy, leadPos.x, leadPos.y)
            : bot.hero === 'chain'
              ? pickChainAction(bot, ally, enemy, cds, jx, jy)
              : bot.hero === 'nail'
                ? pickNailAction(bot, enemy, approach.enemyD, cds, jx, jy)
                : bot.hero === 'arc'
                  ? pickArcAction(bot, enemy, approach.enemyD, cds, jx, jy)
                  : bot.hero === 'well'
                    ? pickWellAction(bot, enemy, approach.enemyD, cds, jx, jy, leadPos.x, leadPos.y)
                    : bot.hero === 'mirror'
                      ? pickMirrorAction(bot, enemy, approach.enemyD, cds, jx, jy)
                      : bot.hero === 'quake'
                        ? pickQuakeAction(bot, enemy, approach.enemyD, cds, jx, jy, leadPos.x, leadPos.y)
                        : bot.hero === 'gale'
                          ? pickGaleAction(bot, enemy, approach.enemyD, cds, jx, jy)
                          : bot.hero === 'prism'
                            ? pickPrismAction(bot, enemy, approach.enemyD, cds, jx, jy, leadPos.x, leadPos.y)
                            : pickHookAction(
                              bot,
                              approach.enemyD,
                              cds,
                              speed,
                              !!enemy && approach.enemyD <= HOOK_PULL.range && approach.enemyD > 0.8,
                              hookChance,
                              random,
                              jx,
                              jy,
                              bot.ultEnergy,
                              !!enemy,
                              leadPos.x,
                              leadPos.y,
                            );
        if (picked && (picked.skillPress !== 5 || ultCastChance >= 1 || random() < ultCastChance)) {
          sample = picked;
        }
      }

      caster.handleInput(bot, sample, roster);
      return caster.tick(bot, dt, roster);
    },
    afterPhysics(dt, roster, wallHit) {
      return caster.afterPhysics(bot, dt, roster, wallHit);
    },
    reset() {
      caster.reset();
      wait = nextWait(random, intervalScale) * 0.35;
    },
    getCds: () => caster.getCds(),
    getCaster: () => caster,
    setHero(ball, hero) {
      caster.reset();
      clearKitAuras(ball);
      clearUltEnergy(ball);
      if (ball.archetypeApplied) {
        applyHeroArchetype(ball, hero, { resetHp: false });
      } else {
        ball.hero = hero;
      }
      caster = createSkillCaster(hero);
      wait = nextWait(random, intervalScale) * 0.35;
    },
    setRankTier(tierIndex) {
      applyTier(tierIndex);
    },
    setProfile(profile) {
      profileOverride = profile;
      syncEffectiveTuning();
    },
  };
}
