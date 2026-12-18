import { heroArchetypeOf } from '../heroes/heroArchetype';
import { applyArcOnCollision, consumeBladeVenom } from './arcCombat';
import { outgoingDamageMul, type BallBody } from './ballBody';
import { applyHpLoss } from './hpLoss';
import { applyNailReflect, applyPinRamBonus } from './nailCombat';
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

export type SpearAim = Pick<BallBody, 'x' | 'y' | 'facingX' | 'facingY' | 'aimX' | 'aimY' | 'hasAim'> & {
  royalePerks?: BallBody['royalePerks'];
  hero?: BallBody['hero'];
  archetypeApplied?: BallBody['archetypeApplied'];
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

export function spearTipPos(ball: SpearAim): { x: number; y: number } {
  const dir = spearAimDir(ball);
  const tipDist = SPEAR_TIP_DIST * royaleSpearRangeMul(ball);
  return {
    x: ball.x + dir.x * tipDist,
    y: ball.y + dir.y * tipDist,
  };
}

/** 攻击方枪刃前段胶囊（1.42..2.24，受底盘枪长与雷霆贯枪延伸）是否碰到受击方身体圆：兼顾中距穿刺与贴身防穿模。 */
export function spearTipHitsBody(attacker: SpearAim, victim: SpearVictim): boolean {
  const dir = spearAimDir(attacker);
  const archRangeMul =
    attacker.archetypeApplied && attacker.hero
      ? (heroArchetypeOf(attacker.hero).spearRangeMul ?? 1)
      : 1;
  const tipDist = SPEAR_TIP_DIST * royaleSpearRangeMul(attacker) * archRangeMul;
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
  const pen = Math.max(
    crushOn ? (source.quakeCrushPenRatio || QUAKE_ROAR.crushPenetrateRatio) : 0,
    gearPen,
    nailPunish ? 0.35 : 0,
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
  // 震锤「战犀势能」：满冲锋（≥0.72）重压追加 +8 动量伤，低速（<0.35）削减至 0.82×
  const quakeMomentumMul =
    srcArch && source.hero === 'quake' && source.gallopCharge < 0.35 ? 0.82 : 1;
  const quakeMomentumBonus =
    srcArch && source.hero === 'quake' && source.gallopCharge >= 0.72 ? 8 : 0;
  // 折星「弹壁蓄锋」：每层撞墙充能提升下次枪尖伤害 +30%（基础 2 层，流派 A 3 层且追加 +12 极光爆伤）
  const prismWallStacks =
    srcArch && source.hero === 'prism' && (source.prismWallStacks ?? 0) > 0
      ? Math.min(3, source.prismWallStacks ?? 0)
      : 0;
  const prismWallMul = prismWallStacks > 0 ? 1 + 0.3 * prismWallStacks : 1;
  const prismExtraBurst = prismWallStacks > 0 ? (source.prismWallExtraBurst ?? 0) : 0;
  const rawSpearDmg = collisionDamage(effectiveSpeed, activeRam);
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
    quakeMomentumBonus;
  const incoming =
    base * shieldMul * armorMul * outgoingDamageMul(source) * royaleSpearDamageMul(source, victim);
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
  const kbResist = vicGear?.kbResistPct ?? 0;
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
    activeRamCrit: (activeRam || arcBackstabMul > 1) && total >= 22 ? true : undefined,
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
