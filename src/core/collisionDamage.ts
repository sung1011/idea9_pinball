import { heroArchetypeOf } from '../heroes/heroArchetype';
import { applyArcOnCollision, consumeBladeVenom } from './arcCombat';
import { arenaHeight, arenaWidth } from './arenaBounds';
import { outgoingDamageMul, type BallBody } from './ballBody';
import { spawnGaleBurst } from './galeFields';
import { applyHpLoss } from './hpLoss';
import { spawnMirrorBurst } from './mirrorSkillFx';
import { applyNailAnvilSpikeReflect, applyNailReflect, applyPinRamBonus } from './nailCombat';
import { getPrismBoard, spawnPrismBurst } from './prismFields';
import { gainUltEnergy } from './ultEnergy';
import {
  royaleIsJuggernautActive,
  royaleKnockbackMul,
  royaleSpearCdOf,
  royaleSpearDamageMul,
  royaleSpearRangeMul,
} from './royalePerks';
import { QUAKE_ROAR } from '../heroes/quakeKit';
import {
  ACTIVE_RAM_DAMAGE_CAP,
  ACTIVE_RAM_DAMAGE_MUL,
  ACTIVE_RAM_SPEED_THRESHOLD,
  BALL_RADIUS,
  COLLISION_DAMAGE_CAP,
  COLLISION_DAMAGE_SCALE,
  COLLISION_SPEED_THRESHOLD,
  JOUST_FOE_SPEED_WEIGHT,
  JOUST_LOSER_DAMAGE_MUL,
  JOUST_RAM_POWER_BONUS,
  JOUST_SELF_SPEED_WEIGHT,
  JOUST_WIN_MARGIN,
  KNOCKBACK_FEEL_CAP,
  KNOCKBACK_SCALE,
  KNOCKBACK_SPEED_SPAN,
  SPEAR_TIP_CD,
  SPEAR_TIP_DIST,
  SPEAR_TIP_RADIUS,
} from './constants';

export type HitAttackKind = 'basic' | 'skill';
export type JoustResult = 'win' | 'lose';

export type CollisionHit = {
  victimId: number;
  sourceId: number;
  victimLabel: string;
  sourceLabel: string;
  damage: number;
  knockback: number;
  relSpeed: number;
  threshold: number;
  /** 伤害来源分类：枪尖普攻为 basic，英雄技能/持续灼烧/反伤/环境为 skill */
  hitKind?: HitAttackKind;
  /** 同帧拼枪压制结果：win 为动量占优破势方，lose 为被压制方 */
  joustResult?: JoustResult;
  /** 主动撞窗内破限重击标记 */
  activeRamCrit?: boolean;
  /** 独立枪尖中距先手穿刺标记（非身体圆互撞） */
  spearReach?: boolean;
  /** 地裂矛阵等环境伤害：击破不计任何一方击杀 */
  environment?: boolean;
  /** 必杀直伤：不给施法者回充能量 */
  noUltCredit?: boolean;
};

export function resolveHitAttackKind(
  hit: Pick<CollisionHit, 'hitKind' | 'relSpeed' | 'environment'>,
): HitAttackKind {
  if (hit.hitKind === 'basic' || hit.hitKind === 'skill') {
    return hit.hitKind;
  }
  return !hit.environment && hit.relSpeed > 0 ? 'basic' : 'skill';
}

const EPS = 1e-8;
/** 枪刃有效穿刺胶囊起点距圆心（格）；与枪尖 2.24 形成 0.82 格枪刃前段，根治贴身穿模漏判 */
export const SPEAR_BLADE_START = 1.42;
/** 镜卫【高账圣光刃】激发账本阈值 */
export const MIRROR_LIGHT_BLADE_LEDGER = 24;
/** 风镰【侧舷弧形镰扫】弧面半角余弦（cos 72° ≈ 0.309）与附加镰弧距 */
const GALE_SCYTHE_HALF_RAD = (72 * Math.PI) / 180;
const GALE_SCYTHE_COS_MIN = Math.cos(GALE_SCYTHE_HALF_RAD);
const GALE_SCYTHE_EXTRA_REACH = 1.55;
const GALE_SCYTHE_MIN_SPEED = 5.2;

export type SpearAim = Pick<BallBody, 'x' | 'y' | 'facingX' | 'facingY' | 'aimX' | 'aimY' | 'hasAim'> & {
  royalePerks?: BallBody['royalePerks'];
  hero?: BallBody['hero'];
  archetypeApplied?: BallBody['archetypeApplied'];
  vx?: number;
  vy?: number;
  radius?: number;
  mirrorLedger?: number;
  galeWindStacks?: number;
};
export type SpearVictim = Pick<BallBody, 'x' | 'y' | 'radius'>;

/** 擦伤刃等技能门槛；枪尖普攻不再读这个。 */
export function collisionThreshold(activeRam: boolean): number {
  return activeRam ? ACTIVE_RAM_SPEED_THRESHOLD : COLLISION_SPEED_THRESHOLD;
}

/** 枪尖方向：有瞄准跟 aim，否则跟 facing。与视觉矛尖一致。 */
export function spearAimDir(ball: SpearAim): { x: number; y: number } {
  if (ball.hasAim) {
    const len = Math.hypot(ball.aimX, ball.aimY);
    if (len >= EPS) {
      return { x: ball.aimX / len, y: ball.aimY / len };
    }
  }
  const facingLen = Math.hypot(ball.facingX, ball.facingY);
  if (facingLen < EPS) {
    return { x: 1, y: 0 };
  }
  return { x: ball.facingX / facingLen, y: ball.facingY / facingLen };
}

/** 镜卫高账本（≥24）化为【高账圣光刃】延伸的额外光枪长度（+0.80..+1.45 格）。 */
export function mirrorLightBladeBonusReach(attacker: SpearAim): number {
  if (!attacker.archetypeApplied || attacker.hero !== 'mirror') {
    return 0;
  }
  const ledger = attacker.mirrorLedger ?? 0;
  if (ledger < MIRROR_LIGHT_BLADE_LEDGER) {
    return 0;
  }
  const t = Math.min(1, (ledger - MIRROR_LIGHT_BLADE_LEDGER) / (78 - MIRROR_LIGHT_BLADE_LEDGER));
  return 0.8 + 0.65 * t;
}

/** 计算骑士当前有效枪尖射程（含底盘倍率、大逃杀赐福与镜卫高账圣光刃延伸）。 */
export function spearTipReachOf(attacker: SpearAim): number {
  const archRangeMul =
    attacker.archetypeApplied && attacker.hero
      ? (heroArchetypeOf(attacker.hero).spearRangeMul ?? 1)
      : 1;
  return SPEAR_TIP_DIST * royaleSpearRangeMul(attacker) * archRangeMul + mirrorLightBladeBonusReach(attacker);
}

/** 风镰是否满足【侧舷弧形镰扫】激活条件（高速漂移 ≥5.2 或携有风势层数）。 */
export function galeSideScytheActive(attacker: SpearAim): boolean {
  if (!attacker.archetypeApplied || attacker.hero !== 'gale') {
    return false;
  }
  const spd = Math.hypot(attacker.vx ?? 0, attacker.vy ?? 0);
  return spd >= GALE_SCYTHE_MIN_SPEED || (attacker.galeWindStacks ?? 0) >= 1;
}

function spearStraightHitsBody(attacker: SpearAim, victim: SpearVictim): boolean {
  const dir = spearAimDir(attacker);
  const tipDist = spearTipReachOf(attacker);
  const ax = attacker.x + dir.x * SPEAR_BLADE_START;
  const ay = attacker.y + dir.y * SPEAR_BLADE_START;
  const segLen = Math.max(0.1, tipDist - SPEAR_BLADE_START);
  const vx = victim.x - ax;
  const vy = victim.y - ay;
  const proj = Math.max(0, Math.min(segLen, vx * dir.x + vy * dir.y));
  const cx = ax + dir.x * proj;
  const cy = ay + dir.y * proj;
  const dist = Math.hypot(victim.x - cx, victim.y - cy);
  return dist <= victim.radius + SPEAR_TIP_RADIUS + EPS;
}

function galeSideScytheHitsBody(attacker: SpearAim, victim: SpearVictim): boolean {
  if (!galeSideScytheActive(attacker)) {
    return false;
  }
  const dx = victim.x - attacker.x;
  const dy = victim.y - attacker.y;
  const dist = Math.hypot(dx, dy);
  const maxDist = (attacker.radius ?? BALL_RADIUS) + victim.radius + GALE_SCYTHE_EXTRA_REACH;
  if (dist > maxDist + EPS) {
    return false;
  }
  if (dist <= EPS) {
    return true;
  }
  const dir = spearAimDir(attacker);
  const cosAng = (dx * dir.x + dy * dir.y) / dist;
  return cosAng >= GALE_SCYTHE_COS_MIN;
}

export function spearTipPos(ball: SpearAim): { x: number; y: number } {
  const dir = spearAimDir(ball);
  const tipDist = spearTipReachOf(ball);
  return {
    x: ball.x + dir.x * tipDist,
    y: ball.y + dir.y * tipDist,
  };
}

/** 攻击方枪刃前段胶囊（受底盘枪长、大逃杀赐福、镜卫圣光刃与风镰侧舷弧影响）是否命中受击方身体圆。 */
export function spearTipHitsBody(attacker: SpearAim, victim: SpearVictim): boolean {
  return spearStraightHitsBody(attacker, victim) || galeSideScytheHitsBody(attacker, victim);
}

/** 非对称有效冲刺速度：己方前冲占 1.6 权重，敌方迎头占 0.4 权重（等速对冲时恒等于 relSpeed）。 */
export function joustEffectiveSpeed(selfForward: number, foeForward: number): number {
  return JOUST_SELF_SPEED_WEIGHT * Math.max(0, selfForward) + JOUST_FOE_SPEED_WEIGHT * Math.max(0, foeForward);
}

/** 枪尖普攻：2.4 × 有效冲刺速，常驻 cap 22；主动撞窗内 ×1.35 且破限至 34。 */
export function collisionDamage(effectiveSpeed: number, activeRam = false): number {
  if (effectiveSpeed <= 0) {
    return 0;
  }
  const mul = activeRam ? ACTIVE_RAM_DAMAGE_MUL : 1;
  const cap = activeRam ? ACTIVE_RAM_DAMAGE_CAP : COLLISION_DAMAGE_CAP;
  const raw = COLLISION_DAMAGE_SCALE * effectiveSpeed * mul;
  if (raw <= 0) {
    return 0;
  }
  return Math.min(cap, raw);
}

export function knockbackSpeed(relSpeed: number): number {
  const t = Math.min(1, Math.max(0, relSpeed) / KNOCKBACK_SPEED_SPAN);
  if (t <= 0) {
    return 0;
  }
  return Math.min(KNOCKBACK_FEEL_CAP, KNOCKBACK_SCALE * t);
}

/** 满=可戳；冷却中从空涨到满。 */
export function spearCdFill(remain: number): number {
  if (remain <= 0) {
    return 1;
  }
  return Math.max(0, Math.min(1, 1 - remain / SPEAR_TIP_CD));
}

function canSpearStrike(source: BallBody, victim: BallBody): boolean {
  return source.spearCdRemain <= 0 && spearTipHitsBody(source, victim);
}

function hitVictim(
  victim: BallBody,
  source: BallBody,
  knockNx: number,
  knockNy: number,
  relSpeed: number,
  effectiveSpeed: number,
  joustDmgMul: number,
  joustKbMul: number,
  joustResult?: JoustResult,
  spearReach = false,
  roster?: readonly BallBody[],
): CollisionHit | null {
  if (!canSpearStrike(source, victim)) {
    return null;
  }
  if (spearReach && !canReachSpearStrike(source, victim)) {
    return null;
  }
  const srcArch = source.archetypeApplied ? heroArchetypeOf(source.hero) : null;
  const vicArch = victim.archetypeApplied ? heroArchetypeOf(victim.hero) : null;
  const srcGear = source.gearMods;
  const vicGear = victim.gearMods;
  const crushOn = source.quakeCrushRemain > 0;
  const victimBreakerTarget =
    victim.shieldRemain > 0 ||
    victim.armorRemain > 0 ||
    victim.refractRemain > 0 ||
    victim.potionShieldHp > 0 ||
    victim.hookShoveShieldHp > 0 ||
    victim.quakeShieldHp > 0 ||
    victim.hp <= victim.maxHp * 0.45;
  const gearPen = victimBreakerTarget ? (srcGear?.breakerPenRatio ?? 0) : 0;
  // 钉壳普攻特质：枪尖命中定身/低速敌骑穿透 35% 减伤并追加 +6 钝击伤
  const victimSpeed = Math.hypot(victim.vx, victim.vy);
  const nailPunish =
    Boolean(srcArch && source.hero === 'nail') && (victim.pinRemain > 0 || victimSpeed < 3.5);
  // 镜卫【高账圣光刃】：账本 ≥24 化为延伸圣光长枪，穿透 30% 减伤并追加圣光灼伤
  const mirrorLightBladeOn =
    Boolean(srcArch && source.hero === 'mirror') && source.mirrorLedger >= MIRROR_LIGHT_BLADE_LEDGER;
  const mirrorBladeT = mirrorLightBladeOn
    ? Math.min(1, (source.mirrorLedger - MIRROR_LIGHT_BLADE_LEDGER) / (78 - MIRROR_LIGHT_BLADE_LEDGER))
    : 0;
  // 风镰【侧舷弧形镰扫】：高速或含风势时展开 ±72° 侧舷镰弧，切向漂移掠身按自身航速保持满额劈斩力
  const galeScytheOn = Boolean(srcArch && source.hero === 'gale' && galeSideScytheActive(source));
  const galeScytheFlankHit = galeScytheOn && !spearStraightHitsBody(source, victim);
  const pen = Math.max(
    crushOn ? (source.quakeCrushPenRatio || QUAKE_ROAR.crushPenetrateRatio) : 0,
    gearPen,
    nailPunish ? 0.35 : 0,
    mirrorLightBladeOn ? 0.3 : 0,
  );
  const rawShieldMul = victim.shieldRemain > 0 ? victim.shieldMul : 1;
  const rawArmorMul = victim.armorRemain > 0 ? victim.armorMul : 1;
  const shieldMul = 1 - (1 - rawShieldMul) * (1 - pen);
  const armorMul = 1 - (1 - rawArmorMul) * (1 - pen);
  const reboundCrit = (source.gearReboundCritRemain ?? 0) > 0;
  const missFollowOn = (source.gearMissFollowRemain ?? 0) > 0 && (srcGear?.missFollowDmgPct ?? 0) > 0;
  const activeRam = source.activeRamRemain > 0 || reboundCrit;
  const fullGallop = source.gallopCharge >= 0.78;
  const gearDmgMul = srcGear
    ? 1 +
      srcGear.spearDmgPct +
      (fullGallop ? srcGear.fullGallopDmgPct : 0) +
      (reboundCrit ? srcGear.reboundCritDmgPct : 0) +
      (victimBreakerTarget ? srcGear.breakerDmgPct : 0) +
      ((source.gearUltBuffRemain ?? 0) > 0 ? srcGear.postUltDmgPct : 0) +
      (missFollowOn ? srcGear.missFollowDmgPct : 0)
    : 1;
  // 闪弧「雷刃背刺」：从敌骑后侧 ±75° 戳中触发 1.25× 背刺加伤并短提速
  let arcBackstabMul = 1;
  if (srcArch && source.hero === 'arc') {
    const toVicX = victim.x - source.x;
    const toVicY = victim.y - source.y;
    const dLen = Math.hypot(toVicX, toVicY);
    const vfLen = Math.hypot(victim.facingX, victim.facingY);
    if (dLen > EPS && vfLen > EPS) {
      const rearAlign = (toVicX * victim.facingX + toVicY * victim.facingY) / (dLen * vfLen);
      if (rearAlign >= 0.258) {
        arcBackstabMul = 1.25;
      }
    }
  }
  // 震锤「动能狂犀」：满冲锋（≥0.72）重压追加 +12 动能伤，低速（<0.30）刮擦削减至 0.78×
  const quakeMomentumMul =
    srcArch && source.hero === 'quake' && source.gallopCharge < 0.3 ? 0.78 : 1;
  const quakeMomentumBonus =
    srcArch && source.hero === 'quake' && source.gallopCharge >= 0.72 ? 12 : 0;
  // 折星「弹壁蓄锋」：每层撞墙充能提升下次枪尖伤害 +30%（基础 2 层，流派 A 3 层且追加 +12 极光爆伤）
  const prismWallStacks =
    srcArch && source.hero === 'prism' && (source.prismWallStacks ?? 0) > 0
      ? Math.min(3, source.prismWallStacks ?? 0)
      : 0;
  const prismWallMul = prismWallStacks > 0 ? 1 + 0.3 * prismWallStacks : 1;
  const prismExtraBurst = prismWallStacks > 0 ? (source.prismWallExtraBurst ?? 0) : 0;
  const combatEffSpeed = galeScytheFlankHit
    ? Math.max(effectiveSpeed, Math.hypot(source.vx, source.vy) * 0.95)
    : effectiveSpeed;
  const rawSpearDmg = collisionDamage(combatEffSpeed, activeRam);
  const archCapped = srcArch
    ? Math.min(
        activeRam ? srcArch.activeRamCap : srcArch.spearDamageCap,
        rawSpearDmg * ((activeRam ? srcArch.activeRamCap / ACTIVE_RAM_DAMAGE_CAP : srcArch.spearDamageCap / COLLISION_DAMAGE_CAP)),
      )
    : rawSpearDmg;
  const base =
    archCapped * joustDmgMul * gearDmgMul * arcBackstabMul * quakeMomentumMul * prismWallMul +
    prismExtraBurst +
    (crushOn ? QUAKE_ROAR.crushBonusDamage : 0) +
    (nailPunish ? 6 : 0) +
    (mirrorLightBladeOn ? 3 + 5 * mirrorBladeT : 0) +
    quakeMomentumBonus;
  const nailAnvilMul =
    victim.archetypeApplied && victim.hero === 'nail' && victimSpeed <= 3.8 ? 0.85 : 1;
  const incoming =
    base *
    shieldMul *
    armorMul *
    nailAnvilMul *
    outgoingDamageMul(source) *
    royaleSpearDamageMul(source, victim);
  if (incoming <= 0) {
    return null;
  }
  const shieldBefore =
    victim.potionShieldHp +
    victim.hookShoveShieldHp +
    victim.quakeShieldHp +
    (victim.royalePerks?.aegisHp ?? 0);
  const damage = applyHpLoss(victim, incoming, pen > 0 ? { penetrateRefractRatio: pen } : undefined);
  const absorbed = Math.max(
    0,
    shieldBefore -
      (victim.potionShieldHp +
        victim.hookShoveShieldHp +
        victim.quakeShieldHp +
        (victim.royalePerks?.aegisHp ?? 0)),
  );
  if (damage <= 0 && absorbed <= 0) {
    return null;
  }
  if (reboundCrit) {
    source.gearReboundCritRemain = 0;
  }
  if (missFollowOn) {
    source.gearMissFollowRemain = 0;
  }
  if (prismWallStacks > 0) {
    source.prismWallStacks = 0;
    source.prismWallRemain = 0;
    source.prismWallExtraBurst = 0;
  }
  if (crushOn) {
    const leftCharges = (source.quakeCrushCharges ?? 1) - 1;
    if (leftCharges > 0) {
      source.quakeCrushCharges = leftCharges;
    } else {
      source.quakeCrushRemain = 0;
      source.quakeCrushCharges = 0;
      source.quakeCrushPenRatio = 0;
    }
  }
  const baseSpearCd = srcArch ? srcArch.spearCd : SPEAR_TIP_CD;
  const royaleCdFactor = royaleSpearCdOf(source) / SPEAR_TIP_CD;
  source.spearCdRemain = Math.max(0.7, baseSpearCd * royaleCdFactor + (srcGear?.spearCdDelta ?? 0));
  if (srcGear && srcGear.fineTuneUltGain > 0 && source.fineTuneRemain > 0) {
    gainUltEnergy(source, srcGear.fineTuneUltGain);
  }
  const venom = consumeBladeVenom(source, victim);
  const total = damage + venom;
  if (victim.armorRemain > 0) {
    victim.armorBroken = true;
  }
  // 职业普攻特质与被动联动
  let extraRingPush = 0;
  if (srcArch) {
    if (source.hero === 'ring') {
      extraRingPush = 1.85;
    } else if (source.hero === 'mirror') {
      source.mirrorLedger = Math.min(78, source.mirrorLedger + 6);
      if (mirrorLightBladeOn) {
        spawnMirrorBurst({
          kind: 'reflectBeam',
          ownerId: source.id,
          x0: source.x,
          y0: source.y,
          x1: victim.x,
          y1: victim.y,
          spent: source.mirrorLedger,
          cap: 78,
          remain: 0.2,
          life: 0.2,
        });
      }
    } else if (source.hero === 'well') {
      victim.wellTetherRemain = Math.max(victim.wellTetherRemain ?? 0, 2.5);
      victim.wellTetherOwnerId = source.id;
      victim.gallopCharge = Math.max(0, victim.gallopCharge - 0.18);
    } else if (source.hero === 'chain') {
      let healTarget: BallBody | null = null;
      if (roster && source.team) {
        let bestMissing = 0;
        for (const ally of roster) {
          if (!ally.inPlay || ally.id === source.id || ally.team !== source.team) {
            continue;
          }
          const d = Math.hypot(ally.x - source.x, ally.y - source.y);
          const missing = ally.maxHp - ally.hp;
          if (d <= 6.5 && missing > bestMissing) {
            bestMissing = missing;
            healTarget = ally;
          }
        }
      }
      if (healTarget) {
        healTarget.hp = Math.min(healTarget.maxHp, healTarget.hp + 10);
      } else {
        source.hp = Math.min(source.maxHp, source.hp + 6);
      }
    } else if (source.hero === 'hook' && joustResult === 'win') {
      source.passiveJoustWin = true;
    } else if (source.hero === 'gale') {
      source.galeWindStacks = Math.min(3, (source.galeWindStacks ?? 0) + 1);
      source.galeWindRemain = 4.5;
      if (galeScytheOn) {
        const dir = spearAimDir(source);
        spawnGaleBurst({
          kind: 'scytheArc',
          ownerId: source.id,
          x: source.x,
          y: source.y,
          dirX: dir.x,
          dirY: dir.y,
          radius: source.radius + GALE_SCYTHE_EXTRA_REACH,
          halfRad: GALE_SCYTHE_HALF_RAD,
          remain: 0.24,
          life: 0.24,
        });
      }
    } else if (source.hero === 'arc' && arcBackstabMul > 1) {
      const spd = Math.hypot(source.vx, source.vy);
      if (spd > EPS && spd < 9.4) {
        const nextSpd = Math.min(9.4, spd + 1.35);
        source.vx = (source.vx / spd) * nextSpd;
        source.vy = (source.vy / spd) * nextSpd;
        source.allowOverCap = true;
      }
    }
  }
  const kbResist = Math.min(0.55, (vicGear?.kbResistPct ?? 0) + (victim.mountMods?.kbResistPct ?? 0));
  const vicKbMul = vicArch ? vicArch.knockbackTakenMul : 1;
  const kb = Math.min(
    KNOCKBACK_FEEL_CAP + (extraRingPush > 0 ? 1.15 : 0),
    (knockbackSpeed(relSpeed) * joustKbMul + extraRingPush) *
      (1 - kbResist) *
      vicKbMul *
      royaleKnockbackMul(source),
  );
  victim.vx += knockNx * kb;
  victim.vy += knockNy * kb;
  return {
    victimId: victim.id,
    sourceId: source.id,
    victimLabel: victim.label,
    sourceLabel: source.label,
    damage: total,
    knockback: kb,
    relSpeed,
    threshold: 0,
    hitKind: 'basic',
    joustResult,
    activeRamCrit: (activeRam || arcBackstabMul > 1 || mirrorLightBladeOn) && total >= 22 ? true : undefined,
    spearReach: spearReach || undefined,
  };
}

function resolveNetForwards(
  a: BallBody,
  b: BallBody,
  nx: number,
  ny: number,
  relSpeed: number,
  preNetA?: number,
  preNetB?: number,
): [number, number] {
  if (relSpeed <= EPS) {
    return [0, 0];
  }
  if (preNetA !== undefined && preNetB !== undefined) {
    if (preNetA + preNetB > EPS) {
      return [preNetA, preNetB];
    }
    // 纯切向高速掠戳时按各自切向速度占比折算有效冲刺，绝不让静止方白蹭高速
    const spdA = Math.hypot(a.vx, a.vy);
    const spdB = Math.hypot(b.vx, b.vy);
    const sum = spdA + spdB;
    if (sum > EPS) {
      return [relSpeed * (spdA / sum), relSpeed * (spdB / sum)];
    }
    return [0, 0];
  }
  const vnA = a.vx * nx + a.vy * ny;
  const vnB = b.vx * nx + b.vy * ny;
  const netA = Math.max(0, vnA - Math.max(0, vnB));
  const netB = Math.max(0, -vnB - Math.max(0, -vnA));
  if (netA + netB > EPS) {
    return [netA, netB];
  }
  const spdA = Math.hypot(a.vx, a.vy);
  const spdB = Math.hypot(b.vx, b.vy);
  if (spdA + spdB <= EPS) {
    // 单元测试直接传入 relSpeed 而未赋初速度时，按等速正面对冲还原
    return [relSpeed * 0.5, relSpeed * 0.5];
  }
  const sum = spdA + spdB;
  return [relSpeed * (spdA / sum), relSpeed * (spdB / sum)];
}

/**
 * 枪尖戳中对方身体才掉血（非对称有效冲刺 + 拼枪优胜压制）；
 * 双方同帧互戳时，前冲动量或主动撞显著占优的一方压制败方本次反戳（伤害 ×0.5、击退 ×1.3）。
 * nx, ny = 由 a 指向 b 的接触法线。
 */
export function applyCollisionCombat(
  a: BallBody,
  b: BallBody,
  nx: number,
  ny: number,
  relSpeed: number,
  _relVx = a.vx - b.vx,
  _relVy = a.vy - b.vy,
  preNetForwardA?: number,
  preNetForwardB?: number,
  spearReach = false,
  roster?: readonly BallBody[],
): CollisionHit[] {
  if (relSpeed <= EPS) {
    return [];
  }
  if (a.nonCombatNoDamage || b.nonCombatNoDamage) {
    return [];
  }
  if (a.invincibleRemain > 0 || b.invincibleRemain > 0) {
    return [];
  }
  if (a.suppressCombat || b.suppressCombat) {
    return [];
  }
  if (a.team && b.team && a.team === b.team) {
    return [];
  }

  const [netA, netB] = resolveNetForwards(a, b, nx, ny, relSpeed, preNetForwardA, preNetForwardB);
  const effA = joustEffectiveSpeed(netA, netB);
  const effB = joustEffectiveSpeed(netB, netA);

  let aDmgMul = 1;
  let bDmgMul = 1;
  let aVictimKbMul = 1;
  let bVictimKbMul = 1;
  let aJoust: JoustResult | undefined;
  let bJoust: JoustResult | undefined;
  if (canSpearStrike(a, b) && canSpearStrike(b, a)) {
    const jugA = royaleIsJuggernautActive(a);
    const jugB = royaleIsJuggernautActive(b);
    const archPowerA = a.archetypeApplied ? heroArchetypeOf(a.hero).joustPowerBonus : 0;
    const archPowerB = b.archetypeApplied ? heroArchetypeOf(b.hero).joustPowerBonus : 0;
    const powerA =
      netA +
      archPowerA +
      (a.activeRamRemain > 0 ? JOUST_RAM_POWER_BONUS : 0) +
      (a.gallopCharge >= 0.78 ? (a.gearMods?.joustPowerBonus ?? 0) : 0) +
      (jugA && !jugB ? 100 : 0);
    const powerB =
      netB +
      archPowerB +
      (b.activeRamRemain > 0 ? JOUST_RAM_POWER_BONUS : 0) +
      (b.gallopCharge >= 0.78 ? (b.gearMods?.joustPowerBonus ?? 0) : 0) +
      (jugB && !jugA ? 100 : 0);
    if (powerA - powerB >= JOUST_WIN_MARGIN) {
      bDmgMul = JOUST_LOSER_DAMAGE_MUL;
      bVictimKbMul = 1.3;
      aVictimKbMul = 0.5;
      aJoust = 'win';
      bJoust = 'lose';
    } else if (powerB - powerA >= JOUST_WIN_MARGIN) {
      aDmgMul = JOUST_LOSER_DAMAGE_MUL;
      aVictimKbMul = 1.3;
      bVictimKbMul = 0.5;
      bJoust = 'win';
      aJoust = 'lose';
    }
  }

  const hits: CollisionHit[] = [];
  const hitA = hitVictim(a, b, -nx, -ny, relSpeed, effB, bDmgMul, aVictimKbMul, bJoust, spearReach, roster);
  const hitB = hitVictim(b, a, nx, ny, relSpeed, effA, aDmgMul, bVictimKbMul, aJoust, spearReach, roster);
  if (hitA) {
    hits.push(hitA);
  }
  if (hitB) {
    hits.push(hitB);
  }
  const aRammed = b.activeRamRemain > 0;
  const bRammed = a.activeRamRemain > 0;
  if (hitA) {
    const extra = applyPinRamBonus(a, b, true);
    if (extra) {
      hits.push(extra);
    }
    const reflect = applyNailReflect(a, b, aRammed);
    if (reflect) {
      hits.push(reflect);
    } else {
      const anvilSpike = applyNailAnvilSpikeReflect(a, b);
      if (anvilSpike) {
        hits.push(anvilSpike);
      }
    }
  }
  if (hitB) {
    const extra = applyPinRamBonus(b, a, true);
    if (extra) {
      hits.push(extra);
    }
    const reflect = applyNailReflect(b, a, bRammed);
    if (reflect) {
      hits.push(reflect);
    } else {
      const anvilSpike = applyNailAnvilSpikeReflect(b, a);
      if (anvilSpike) {
        hits.push(anvilSpike);
      }
    }
  }
  hits.push(...applyArcOnCollision(a, b, Boolean(hitB), Boolean(hitA), roster));
  return hits;
}

/** 独立中距枪尖先手穿刺的速度门槛（高速冲刺或主动撞窗才可隔身先手扎刺，慢速巡航仍需贴身碰撞） */
export const SPEAR_REACH_MIN_SPEED = 4.5;

function canReachSpearStrike(source: BallBody, victim: BallBody): boolean {
  if (!canSpearStrike(source, victim)) {
    return false;
  }
  if (mirrorLightBladeBonusReach(source) > 0) {
    return source.activeRamRemain > 0 || Math.hypot(source.vx, source.vy) >= 2.0;
  }
  if (galeSideScytheActive(source)) {
    return true;
  }
  return source.activeRamRemain > 0 || Math.hypot(source.vx, source.vy) >= SPEAR_REACH_MIN_SPEED;
}

/**
 * 独立枪尖先手穿刺：当两球身体尚未相撞（圆心距 2.0..3.44）但高速冲刺方的枪刃前段已扎入敌方身体圆时，
 * 直接结算中距长枪穿刺/掠刺，消除高速掠身“枪尖已穿身却不掉血”的盲区。
 */
export function applySpearReachCombat(
  a: BallBody,
  b: BallBody,
  roster?: readonly BallBody[],
): CollisionHit[] {
  if (a.phaseRemain > 0 || b.phaseRemain > 0 || a.hookYankRemain > 0 || b.hookYankRemain > 0) {
    return [];
  }
  if (a.nonCombatNoDamage || b.nonCombatNoDamage) {
    return [];
  }
  if (a.invincibleRemain > 0 || b.invincibleRemain > 0) {
    return [];
  }
  if (a.suppressCombat || b.suppressCombat) {
    return [];
  }
  if (a.team && b.team && a.team === b.team) {
    return [];
  }
  if (!canReachSpearStrike(a, b) && !canReachSpearStrike(b, a)) {
    return [];
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const nx = dist > EPS ? dx / dist : 1;
  const ny = dist > EPS ? dy / dist : 0;
  const relVx = a.vx - b.vx;
  const relVy = a.vy - b.vy;
  const relSpeed = Math.hypot(relVx, relVy);
  if (relSpeed <= EPS) {
    return [];
  }
  return applyCollisionCombat(a, b, nx, ny, relSpeed, relVx, relVy, undefined, undefined, true, roster);
}

const PRISM_DART_DIRECT_RANGE = 5.2;
const PRISM_DART_BANK_FIRST_LEG = 4.8;
const PRISM_DART_BANK_TOTAL_RANGE = 6.8;

function rayHitArenaBoundary(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
): { t: number; x: number; y: number; nx: number; ny: number } | null {
  const w = arenaWidth();
  const h = arenaHeight();
  let bestT = maxDist + 1;
  let nx = 0;
  let ny = 0;
  if (dx < -EPS) {
    const t = (0 - ox) / dx;
    if (t > 0.05 && t < bestT) {
      bestT = t;
      nx = 1;
      ny = 0;
    }
  } else if (dx > EPS) {
    const t = (w - ox) / dx;
    if (t > 0.05 && t < bestT) {
      bestT = t;
      nx = -1;
      ny = 0;
    }
  }
  if (dy < -EPS) {
    const t = (0 - oy) / dy;
    if (t > 0.05 && t < bestT) {
      bestT = t;
      nx = 0;
      ny = 1;
    }
  } else if (dy > EPS) {
    const t = (h - oy) / dy;
    if (t > 0.05 && t < bestT) {
      bestT = t;
      nx = 0;
      ny = -1;
    }
  }
  if (bestT > maxDist) {
    return null;
  }
  return { t: bestT, x: ox + dx * bestT, y: oy + dy * bestT, nx, ny };
}

function rayHitSegment2D(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  maxDist: number,
): { t: number; x: number; y: number; nx: number; ny: number } | null {
  const sx = x1 - x0;
  const sy = y1 - y0;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) <= EPS) {
    return null;
  }
  const qpx = x0 - ox;
  const qpy = y0 - oy;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * dy - qpy * dx) / denom;
  if (t <= 0.08 || t > maxDist || u < -0.05 || u > 1.05) {
    return null;
  }
  const sLen = Math.hypot(sx, sy);
  if (sLen <= EPS) {
    return null;
  }
  let nx = -sy / sLen;
  let ny = sx / sLen;
  if (dx * nx + dy * ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  return { t, x: ox + dx * t, y: oy + dy * t, nx, ny };
}

/**
 * 折星专属异化普攻【折射星镖】：
 * 在近身枪尖未命中的帧内，折星可沿瞄准/朝向发射中距直飞星光镖（5.2 格）；
 * 若直线上无敌而射线先触及边墙或己方弹力斜板，则自动一次镜面折射绕后索敌（总程 6.8 格，折弹 +25% 伤害）。
 */
export function applyPrismBasicDart(
  source: BallBody,
  roster: readonly BallBody[],
): CollisionHit[] {
  if (!source.archetypeApplied || source.hero !== 'prism') {
    return [];
  }
  if (
    !source.inPlay ||
    source.spearCdRemain > 0 ||
    source.suppressCombat ||
    source.nonCombatNoDamage ||
    source.phaseRemain > 0 ||
    source.stunRemain > 0 ||
    source.airborneRemain > 0 ||
    source.hookYankRemain > 0
  ) {
    return [];
  }
  const dir = spearAimDir(source);
  const wallHit = rayHitArenaBoundary(source.x, source.y, dir.x, dir.y, PRISM_DART_DIRECT_RANGE);
  const board = getPrismBoard(source.id);
  const boardHit = board
    ? rayHitSegment2D(
        source.x,
        source.y,
        dir.x,
        dir.y,
        board.x0,
        board.y0,
        board.x1,
        board.y1,
        PRISM_DART_BANK_FIRST_LEG,
      )
    : null;
  const directMaxDist = wallHit ? Math.min(PRISM_DART_DIRECT_RANGE, wallHit.t + 0.15) : PRISM_DART_DIRECT_RANGE;

  const isEnemyTarget = (other: BallBody): boolean => {
    if (!other.inPlay || other.id === source.id) {
      return false;
    }
    if (source.team && other.team && source.team === other.team) {
      return false;
    }
    if (
      other.invincibleRemain > 0 ||
      other.phaseRemain > 0 ||
      other.airborneRemain > 0 ||
      other.nonCombatNoDamage
    ) {
      return false;
    }
    return true;
  };

  let target: BallBody | null = null;
  let bestProj = Number.POSITIVE_INFINITY;
  let banked = false;
  let bounceX = 0;
  let bounceY = 0;
  let bounceNx = 0;
  let bounceNy = 0;
  let impactDx = dir.x;
  let impactDy = dir.y;

  // 1) 直飞星镖（1.5..5.2 格窄锥直击）
  for (const other of roster) {
    if (!isEnemyTarget(other)) {
      continue;
    }
    const rx = other.x - source.x;
    const ry = other.y - source.y;
    const proj = rx * dir.x + ry * dir.y;
    if (proj < 1.5 || proj > directMaxDist) {
      continue;
    }
    const perp = Math.abs(rx * -dir.y + ry * dir.x);
    if (perp <= other.radius + 0.38 && proj < bestProj) {
      bestProj = proj;
      target = other;
    }
  }

  // 2) 一次镜面折射星镖（借边墙或己方弹力斜板折弹，总程 6.8 格，折弹 +25% 伤）
  if (!target) {
    const wallBank = rayHitArenaBoundary(source.x, source.y, dir.x, dir.y, PRISM_DART_BANK_FIRST_LEG);
    const reflector =
      boardHit && (!wallBank || boardHit.t <= wallBank.t)
        ? boardHit
        : wallBank;
    if (reflector) {
      const dot = dir.x * reflector.nx + dir.y * reflector.ny;
      const refX = dir.x - 2 * dot * reflector.nx;
      const refY = dir.y - 2 * dot * reflector.ny;
      const refLen = Math.hypot(refX, refY);
      const remRange = PRISM_DART_BANK_TOTAL_RANGE - reflector.t;
      if (refLen > EPS && remRange >= 0.8) {
        const ux = refX / refLen;
        const uy = refY / refLen;
        let bestBankProj = Number.POSITIVE_INFINITY;
        for (const other of roster) {
          if (!isEnemyTarget(other)) {
            continue;
          }
          const rx = other.x - reflector.x;
          const ry = other.y - reflector.y;
          const proj = rx * ux + ry * uy;
          if (proj < 0.25 || proj > remRange) {
            continue;
          }
          const perp = Math.abs(rx * -uy + ry * ux);
          if (perp <= other.radius + 0.52 && proj < bestBankProj) {
            bestBankProj = proj;
            target = other;
          }
        }
        if (target) {
          banked = true;
          bounceX = reflector.x;
          bounceY = reflector.y;
          bounceNx = reflector.nx;
          bounceNy = reflector.ny;
          impactDx = ux;
          impactDy = uy;
        }
      }
    }
  }

  if (!target) {
    return [];
  }

  const srcArch = heroArchetypeOf('prism');
  const vicArch = target.archetypeApplied ? heroArchetypeOf(target.hero) : null;
  const srcGear = source.gearMods;
  const vicGear = target.gearMods;
  const crushOn = source.quakeCrushRemain > 0;
  const victimBreakerTarget =
    target.shieldRemain > 0 ||
    target.armorRemain > 0 ||
    target.refractRemain > 0 ||
    target.potionShieldHp > 0 ||
    target.hookShoveShieldHp > 0 ||
    target.quakeShieldHp > 0 ||
    target.hp <= target.maxHp * 0.45;
  const pen = Math.max(
    crushOn ? (source.quakeCrushPenRatio || QUAKE_ROAR.crushPenetrateRatio) : 0,
    victimBreakerTarget ? (srcGear?.breakerPenRatio ?? 0) : 0,
  );
  const shieldMul = 1 - (1 - (target.shieldRemain > 0 ? target.shieldMul : 1)) * (1 - pen);
  const armorMul = 1 - (1 - (target.armorRemain > 0 ? target.armorMul : 1)) * (1 - pen);
  const reboundCrit = (source.gearReboundCritRemain ?? 0) > 0;
  const missFollowOn = (source.gearMissFollowRemain ?? 0) > 0 && (srcGear?.missFollowDmgPct ?? 0) > 0;
  const fullGallop = source.gallopCharge >= 0.78;
  const gearDmgMul = srcGear
    ? 1 +
      srcGear.spearDmgPct +
      (fullGallop ? srcGear.fullGallopDmgPct : 0) +
      (reboundCrit ? srcGear.reboundCritDmgPct : 0) +
      (victimBreakerTarget ? srcGear.breakerDmgPct : 0) +
      ((source.gearUltBuffRemain ?? 0) > 0 ? srcGear.postUltDmgPct : 0) +
      (missFollowOn ? srcGear.missFollowDmgPct : 0)
    : 1;
  const stacks = (source.prismWallStacks ?? 0) > 0 ? Math.min(3, source.prismWallStacks ?? 0) : 0;
  const stackMul = stacks > 0 ? 1 + 0.3 * stacks : 1;
  const extraBurst = stacks > 0 ? (source.prismWallExtraBurst ?? 0) : 0;
  const speed = Math.hypot(source.vx, source.vy);
  const rawDart = (13.5 + Math.min(4.5, speed * 0.55)) * (banked ? 1.25 : 1);
  const base = rawDart * gearDmgMul * stackMul + extraBurst;
  const nailAnvilMul =
    target.archetypeApplied && target.hero === 'nail' && Math.hypot(target.vx, target.vy) <= 3.8
      ? 0.85
      : 1;
  const incoming =
    base *
    shieldMul *
    armorMul *
    nailAnvilMul *
    outgoingDamageMul(source) *
    royaleSpearDamageMul(source, target);
  if (incoming <= 0) {
    return [];
  }
  const shieldBefore =
    target.potionShieldHp +
    target.hookShoveShieldHp +
    target.quakeShieldHp +
    (target.royalePerks?.aegisHp ?? 0);
  const damage = applyHpLoss(target, incoming, pen > 0 ? { penetrateRefractRatio: pen } : undefined);
  const absorbed = Math.max(
    0,
    shieldBefore -
      (target.potionShieldHp +
        target.hookShoveShieldHp +
        target.quakeShieldHp +
        (target.royalePerks?.aegisHp ?? 0)),
  );
  if (damage <= 0 && absorbed <= 0) {
    return [];
  }
  if (reboundCrit) {
    source.gearReboundCritRemain = 0;
  }
  if (missFollowOn) {
    source.gearMissFollowRemain = 0;
  }
  if (stacks > 0) {
    source.prismWallStacks = 0;
    source.prismWallRemain = 0;
    source.prismWallExtraBurst = 0;
  }
  const royaleCdFactor = royaleSpearCdOf(source) / SPEAR_TIP_CD;
  source.spearCdRemain = Math.max(0.7, srcArch.spearCd * royaleCdFactor + (srcGear?.spearCdDelta ?? 0));
  const kbResist = Math.min(0.55, (vicGear?.kbResistPct ?? 0) + (target.mountMods?.kbResistPct ?? 0));
  const vicKbMul = vicArch ? vicArch.knockbackTakenMul : 1;
  const kb = 1.15 * (1 - kbResist) * vicKbMul * royaleKnockbackMul(source);
  target.vx += impactDx * kb;
  target.vy += impactDy * kb;
  spawnPrismBurst({
    kind: 'starDart',
    x0: source.x,
    y0: source.y,
    bx: banked ? bounceX : undefined,
    by: banked ? bounceY : undefined,
    x1: target.x,
    y1: target.y,
    banked,
    remain: 0.26,
    life: 0.26,
  });
  if (banked) {
    spawnPrismBurst({
      kind: 'ricochet',
      x: bounceX,
      y: bounceY,
      nx: bounceNx,
      ny: bounceNy,
      remain: 0.24,
      life: 0.24,
    });
  }
  return [
    {
      victimId: target.id,
      sourceId: source.id,
      victimLabel: target.label,
      sourceLabel: source.label,
      damage,
      knockback: kb,
      relSpeed: Math.max(4, speed),
      threshold: 0,
      hitKind: 'basic',
      activeRamCrit: banked || stacks > 0 ? true : undefined,
      spearReach: true,
    },
  ];
}

/** 锁点公式自检：启动时跑一遍，验证非对称冲刺、散步降伤、主动撞破限与拼枪压制。 */
export function selfCheckCollisionDamage(): void {
  if (Math.abs(collisionDamage(5) - 12) > 1e-6) {
    throw new Error('碰撞伤害：保底对冲有效速 5 应为 12 伤');
  }
  if (collisionDamage(12) !== COLLISION_DAMAGE_CAP || COLLISION_DAMAGE_CAP !== 22) {
    throw new Error('碰撞伤害：常驻普攻应 cap 22');
  }
  if (collisionDamage(16, true) !== ACTIVE_RAM_DAMAGE_CAP || ACTIVE_RAM_DAMAGE_CAP !== 34) {
    throw new Error('碰撞伤害：主动撞窗内应破限至 cap 34');
  }
  if (Math.abs(collisionDamage(3) - 7.2) > 1e-6) {
    throw new Error('碰撞伤害：有效速度 3 应为 7.2');
  }
  if (collisionDamage(0) !== 0 || collisionDamage(-1) !== 0) {
    throw new Error('碰撞伤害：有效速度≤0 不当命中');
  }
  if (joustEffectiveSpeed(8, 2.5) <= joustEffectiveSpeed(2.5, 8) * 1.8) {
    throw new Error('非对称冲刺：高速方有效冲刺速度应显著高于慢速方');
  }
  const kb = knockbackSpeed(16);
  if (Math.abs(kb - KNOCKBACK_SCALE) > 1e-6) {
    throw new Error('弹开：满额基础应为 2.0');
  }
  if (SPEAR_TIP_CD !== 1.5) {
    throw new Error('枪尖 CD：应为 1.5s，不是 1s 或 2s');
  }
  if (spearCdFill(0) !== 1 || spearCdFill(SPEAR_TIP_CD) !== 0) {
    throw new Error('枪尖 CD：满=可戳，刚进 CD 应为空');
  }
  if (Math.abs(spearCdFill(SPEAR_TIP_CD * 0.5) - 0.5) > 1e-6) {
    throw new Error('枪尖 CD：冷却中应从空涨到满');
  }
  const stabber = {
    x: 0,
    y: 0,
    facingX: 1,
    facingY: 0,
    aimX: 1,
    aimY: 0,
    hasAim: false,
  };
  const frontBody = { x: 2 * BALL_RADIUS, y: 0, radius: BALL_RADIUS };
  const sideBody = { x: 0, y: 2 * BALL_RADIUS, radius: BALL_RADIUS };
  if (!spearTipHitsBody(stabber, frontBody)) {
    throw new Error('枪尖：正对接触应戳中身体');
  }
  if (spearTipHitsBody(stabber, sideBody)) {
    throw new Error('枪尖：侧身圆蹭不应算枪尖命中');
  }
  const aimer = { ...stabber, hasAim: true, aimX: 0, aimY: 1 };
  if (!spearTipHitsBody(aimer, sideBody) || spearTipHitsBody(aimer, frontBody)) {
    throw new Error('枪尖：有瞄准时应跟 aim，不跟 facing');
  }
}
