import { resolveRng } from './rng';
import { applyHeroArchetype, clearKitAuras, skillsBlocked, type BallBody } from './ballBody';
import { isBrakeConvoyPassenger } from './hookBrakeConvoy';
import type { CollisionHit } from './collisionDamage';
import { BOT_AIM_JITTER_RAD } from './constants';
import { heroPassiveSlot } from '../heroes/heroArchetype';
import type { HeroId } from '../heroes/heroIds';
import type { MatchPhase } from './match/types';
import { createSkillCaster, type SkillCaster, type SkillCds } from './skillCaster';
import type { CombatTechSnapshot } from './techIds';
import { applyOpeningCharge } from './openingCharge';
import { stepWarhorseGait } from './warhorseGait';
import { clearUltEnergy, tickUltEnergy } from './ultEnergy';
import { ARENA_TIERS } from './rankSystem';
import {
  idleSample,
  leadTargetPos,
  nearestAlly,
  nextWait,
  pickApproachAim,
  pickPriorityEnemy,
  type SimpleBotTickContext,
} from './bot/botMath';
import {
  computeHeroPersonalityAim,
  heroBotPersonalityOf,
  type HeroBotPersonality,
} from './bot/botPersonality';
import { pickHeroSkillAction } from './bot/botHeroActions';
import { applyModeSteering } from './bot/botModeSteering';

export type { SimpleBotTickContext, HeroBotPersonality };
export { heroBotPersonalityOf, computeHeroPersonalityAim, leadTargetPos };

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

/**
 * 全十位骑士战斗 AI 调度中枢（红2 / 两蓝 / 乱斗与娱乐模式共用）：
 * 组合提前量预判、五类英雄走位人格、全模式战术覆写与十骑士 1–4 主动技/必杀决策。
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

      const steered = applyModeSteering({
        bot,
        ally,
        enemy,
        roster,
        phase,
        seekMid,
        enemyD: approach.enemyD,
        aimX,
        aimY,
        steerLeadRatio,
        orbSeekScale,
        pitAvoidPad,
        focusBounty,
        poloSoftDefense,
        altarSoftPlay,
        ctx,
      });
      aimX = steered.aimX;
      aimY = steered.aimY;
      const { rallySkillAllowed, rallySkillAimX, rallySkillAimY } = steered;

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
        const picked = pickHeroSkillAction({
          bot,
          ally,
          enemy,
          enemyD: approach.enemyD,
          cds,
          speed,
          hookChance,
          random,
          jx,
          jy,
          leadX: leadPos.x,
          leadY: leadPos.y,
        });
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
