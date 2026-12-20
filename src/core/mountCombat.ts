import { grantBonusShield, type BallBody, type TeamId } from './ballBody';
import type { CollisionHit } from './collisionDamage';
import { applyHpLoss } from './hpLoss';
import type { MountCombatModifiers } from './mountStable';
import { gainUltEnergy } from './ultEnergy';

export type MountZoneKind = 'ember_trail' | 'iron_shock' | 'frost_ring' | 'wind_burst';

export type MountGroundZone = {
  id: number;
  kind: MountZoneKind;
  ownerId: number;
  team?: TeamId;
  x: number;
  y: number;
  radius: number;
  remain: number;
  maxRemain: number;
  primaryColor: number;
  secondaryColor: number;
  damage: number;
  slowSec: number;
  hitIds: number[];
};

export type MountCombatFloatTag = {
  x: number;
  y: number;
  text: string;
  color: number;
  scaleMul?: number;
};

export type MountCombatField = {
  zones: MountGroundZone[];
  nextZoneId: number;
};

export type MountCombatFrameOut = {
  tags: MountCombatFloatTag[];
  zoneHits: CollisionHit[];
};

export function createMountCombatField(): MountCombatField {
  return {
    zones: [],
    nextZoneId: 1,
  };
}

export function clearMountCombatField(field: MountCombatField): void {
  field.zones.length = 0;
}

/** 将已编译好的伴骑参数挂载到战马身上（不改最大血量/基础攻击，只激活真实换乘外显与血脉步态特技）。 */
export function attachMountModsToBall(
  ball: BallBody,
  mods: MountCombatModifiers | undefined,
): void {
  ball.mountMods = mods;
  ball.mountTraitCd = 0;
  ball.mountGallopHoldSec = 0;
  ball.mountReinHoldSec = 0;
  ball.mountBankHoldSec = 0;
  ball.mountCoastSec = 0;
  ball.mountAccelBurstRemain = 0;
  ball.mountFieryBurstRemain = 0;
  ball.mountPoiseRemain = 0;
  ball.mountSlowRemain = 0;
  ball.mountTraitFlashRemain = 0;
  ball.mountSpawnSurgeReady = Boolean(mods);
}

function isEnemyOf(a: BallBody, b: BallBody): boolean {
  if (a.id === b.id || !b.inPlay || b.invincibleRemain > 0 || b.airborneRemain > 0) {
    return false;
  }
  if (a.team && b.team && a.team === b.team) {
    return false;
  }
  return true;
}

function spawnZone(
  field: MountCombatField,
  opts: Omit<MountGroundZone, 'id' | 'hitIds'>,
): void {
  field.zones.push({
    ...opts,
    id: field.nextZoneId++,
    hitIds: [],
  });
  if (field.zones.length > 28) {
    field.zones.shift();
  }
}

function applyGeneAfterTrigger(ball: BallBody, mods: MountCombatModifiers): void {
  if (mods.hasFiery) {
    ball.mountFieryBurstRemain = Math.max(ball.mountFieryBurstRemain ?? 0, 1.2);
  }
  if (mods.hasKeen) {
    gainUltEnergy(ball, 2);
  }
  ball.mountTraitFlashRemain = 0.65;
  ball.mountTraitCd = mods.traitCdSec;
}

/**
 * 每帧结算全体骑士的伴骑血脉步态特技与地面余烬/震波效果。
 * 严格挂钩 warhorseGait 的直冲蓄势、急刹犁地、压弯侧倾、松缰起冲四大节奏节点。
 */
export function processMountCombatFrame(
  field: MountCombatField,
  balls: readonly BallBody[],
  hits: readonly CollisionHit[],
  dt: number,
  opts: { stalled?: boolean } = {},
): MountCombatFrameOut {
  const step = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  const tags: MountCombatFloatTag[] = [];
  const zoneHits: CollisionHit[] = [];
  const live = balls.filter((b) => b.inPlay);

  // 1. 受重击时触发「沉稳」基因冷却缩减
  if (hits.length > 0) {
    for (const hit of hits) {
      if (hit.damage < 18 || hit.sourceId === hit.victimId) continue;
      const victim = balls.find((b) => b.id === hit.victimId);
      if (victim?.mountMods?.hasSteady && (victim.mountTraitCd ?? 0) > 0) {
        victim.mountTraitCd = Math.max(0, (victim.mountTraitCd ?? 0) - 0.6);
      }
    }
  }

  // 2. 推进每匹战马的血脉计时器与步态触发
  for (const ball of live) {
    const mods = ball.mountMods;
    if (!mods) {
      if ((ball.mountSlowRemain ?? 0) > 0) {
        ball.mountSlowRemain = Math.max(0, (ball.mountSlowRemain ?? 0) - step);
      }
      continue;
    }

    const cdRate = mods.hasValiant && ball.hp > 0 && ball.hp <= ball.maxHp * 0.4 ? 1.25 : 1;
    if ((ball.mountTraitCd ?? 0) > 0) {
      ball.mountTraitCd = Math.max(0, (ball.mountTraitCd ?? 0) - step * cdRate);
    }
    if ((ball.mountAccelBurstRemain ?? 0) > 0) {
      ball.mountAccelBurstRemain = Math.max(0, (ball.mountAccelBurstRemain ?? 0) - step);
    }
    if ((ball.mountFieryBurstRemain ?? 0) > 0) {
      ball.mountFieryBurstRemain = Math.max(0, (ball.mountFieryBurstRemain ?? 0) - step);
    }
    if ((ball.mountPoiseRemain ?? 0) > 0) {
      ball.mountPoiseRemain = Math.max(0, (ball.mountPoiseRemain ?? 0) - step);
    }
    if ((ball.mountSlowRemain ?? 0) > 0) {
      ball.mountSlowRemain = Math.max(0, (ball.mountSlowRemain ?? 0) - step);
    }
    if ((ball.mountTraitFlashRemain ?? 0) > 0) {
      ball.mountTraitFlashRemain = Math.max(0, (ball.mountTraitFlashRemain ?? 0) - step);
    }

    if (opts.stalled) {
      ball.mountGallopHoldSec = 0;
      ball.mountReinHoldSec = 0;
      ball.mountBankHoldSec = 0;
      continue;
    }

    const speed = Math.hypot(ball.vx, ball.vy);
    const gallop = ball.gallopCharge ?? 0;
    const rein = ball.reiningIntensity ?? 0;
    const lean = Math.abs(ball.turnLean ?? 0);

    // 累计步态姿态窗口
    ball.mountGallopHoldSec = gallop >= 0.8 ? (ball.mountGallopHoldSec ?? 0) + step : Math.max(0, (ball.mountGallopHoldSec ?? 0) - step * 2);
    if (rein >= 0.44 && speed >= 3.2) {
      ball.mountReinHoldSec = (ball.mountReinHoldSec ?? 0) + step;
      if (mods.hasSteady && (ball.mountTraitCd ?? 0) > 0 && ball.mountReinHoldSec >= 0.3 && ball.mountReinHoldSec - step < 0.3) {
        ball.mountTraitCd = Math.max(0, (ball.mountTraitCd ?? 0) - 0.6);
      }
    } else {
      ball.mountReinHoldSec = Math.max(0, (ball.mountReinHoldSec ?? 0) - step * 2.5);
    }
    ball.mountBankHoldSec = lean >= 0.42 && speed >= 4.2 ? (ball.mountBankHoldSec ?? 0) + step : Math.max(0, (ball.mountBankHoldSec ?? 0) - step * 2);
    ball.mountCoastSec = !ball.hasAim || speed <= 3.3 ? (ball.mountCoastSec ?? 0) + step : 0;

    if ((ball.mountTraitCd ?? 0) > 0) {
      continue;
    }

    const p = mods.powerScale;
    const fx = Math.hypot(ball.vx, ball.vy) > 0.5 ? ball.vx / speed : ball.facingX;
    const fy = Math.hypot(ball.vx, ball.vy) > 0.5 ? ball.vy / speed : ball.facingY;

    const triggerEmberDrop = (dmgMul: number, radiusMul: number, label: string): void => {
      const baseDmg = Math.round((7 + 3 * p) * dmgMul);
      for (let i = 0; i < 2; i += 1) {
        const back = 0.65 + i * 0.85;
        spawnZone(field, {
          kind: 'ember_trail',
          ownerId: ball.id,
          team: ball.team,
          x: ball.x - fx * back,
          y: ball.y - fy * back,
          radius: (0.85 + 0.16 * p) * radiusMul,
          remain: 1.9,
          maxRemain: 1.9,
          primaryColor: mods.primaryColor,
          secondaryColor: mods.secondaryColor,
          damage: baseDmg,
          slowSec: 0.75,
        });
      }
      applyGeneAfterTrigger(ball, mods);
      tags.push({ x: ball.x, y: ball.y - 0.52, text: label, color: mods.primaryColor, scaleMul: 1.05 });
    };

    const triggerIronShock = (pushMul: number, swirl: boolean, withEmber: boolean, label: string): void => {
      const shockR = 2.35 + 0.35 * p;
      const shockDmg = Math.round(5 + 3 * p);
      spawnZone(field, {
        kind: 'iron_shock',
        ownerId: ball.id,
        team: ball.team,
        x: ball.x,
        y: ball.y,
        radius: shockR,
        remain: 0.42,
        maxRemain: 0.42,
        primaryColor: mods.primaryColor,
        secondaryColor: mods.secondaryColor,
        damage: 0,
        slowSec: 0,
      });
      if (withEmber) {
        spawnZone(field, {
          kind: 'ember_trail',
          ownerId: ball.id,
          team: ball.team,
          x: ball.x,
          y: ball.y,
          radius: 1.05 + 0.15 * p,
          remain: 1.8,
          maxRemain: 1.8,
          primaryColor: mods.primaryColor,
          secondaryColor: mods.secondaryColor,
          damage: Math.round(6 + 2 * p),
          slowSec: 0.7,
        });
      }
      ball.mountPoiseRemain = Math.max(ball.mountPoiseRemain ?? 0, 0.55);
      for (const other of live) {
        if (!isEnemyOf(ball, other)) continue;
        const dx = other.x - ball.x;
        const dy = other.y - ball.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= shockR + other.radius) {
          const nx = dist > 1e-6 ? dx / dist : 1;
          const ny = dist > 1e-6 ? dy / dist : 0;
          const kbResist =
            Math.min(0.55, (other.gearMods?.kbResistPct ?? 0) + (other.mountMods?.kbResistPct ?? 0)) +
            ((other.mountPoiseRemain ?? 0) > 0 ? 0.45 : 0);
          const push = (2.6 + 0.9 * p) * pushMul * Math.max(0.25, 1 - kbResist);
          if (swirl) {
            // 旋风甩偏：切向为主 + 轻微外推
            other.vx += (-ny * 0.78 + nx * 0.62) * push;
            other.vy += (nx * 0.78 + ny * 0.62) * push;
          } else {
            other.vx += nx * push;
            other.vy += ny * push;
          }
          if (shockDmg > 0) {
            const dealt = applyHpLoss(other, shockDmg);
            if (dealt > 0) {
              zoneHits.push({
                sourceId: ball.id,
                victimId: other.id,
                sourceLabel: ball.label,
                victimLabel: other.label,
                damage: dealt,
                knockback: push,
                relSpeed: push,
                threshold: 0,
                hitKind: 'skill',
              });
            }
          }
        }
      }
      applyGeneAfterTrigger(ball, mods);
      tags.push({ x: ball.x, y: ball.y - 0.52, text: label, color: mods.primaryColor, scaleMul: 1.05 });
    };

    const triggerGaleBurst = (durSec: number, withFeather: boolean, label: string): void => {
      ball.mountAccelBurstRemain = Math.max(ball.mountAccelBurstRemain ?? 0, durSec);
      ball.mountSpawnSurgeReady = false;
      spawnZone(field, {
        kind: 'wind_burst',
        ownerId: ball.id,
        team: ball.team,
        x: ball.x,
        y: ball.y,
        radius: 1.55,
        remain: 0.45,
        maxRemain: 0.45,
        primaryColor: mods.primaryColor,
        secondaryColor: mods.secondaryColor,
        damage: 0,
        slowSec: 0,
      });
      if (withFeather) {
        spawnZone(field, {
          kind: 'ember_trail',
          ownerId: ball.id,
          team: ball.team,
          x: ball.x + fx * 1.15,
          y: ball.y + fy * 1.15,
          radius: 0.95 + 0.14 * p,
          remain: 1.65,
          maxRemain: 1.65,
          primaryColor: mods.primaryColor,
          secondaryColor: mods.secondaryColor,
          damage: Math.round(6 + 3 * p),
          slowSec: 0.65,
        });
      }
      applyGeneAfterTrigger(ball, mods);
      tags.push({ x: ball.x, y: ball.y - 0.52, text: label, color: mods.primaryColor, scaleMul: 1.05 });
    };

    const triggerFrostVeil = (shieldMul: number, ultGain: number, withPulse: boolean, label: string): void => {
      const shieldHp = Math.round((13 + 8 * p) * shieldMul);
      grantBonusShield(ball, shieldHp, 2.1);
      if (ultGain > 0) {
        gainUltEnergy(ball, ultGain);
      }
      spawnZone(field, {
        kind: 'frost_ring',
        ownerId: ball.id,
        team: ball.team,
        x: ball.x,
        y: ball.y,
        radius: 1.85 + 0.25 * p,
        remain: 0.52,
        maxRemain: 0.52,
        primaryColor: mods.primaryColor,
        secondaryColor: mods.secondaryColor,
        damage: withPulse ? Math.round(5 + 2 * p) : 0,
        slowSec: withPulse ? 0.7 : 0,
      });
      applyGeneAfterTrigger(ball, mods);
      tags.push({ x: ball.x, y: ball.y - 0.52, text: label, color: mods.primaryColor, scaleMul: 1.05 });
    };

    switch (mods.traitId) {
      case 'ember_trail':
        if ((ball.mountGallopHoldSec ?? 0) >= 0.55) {
          ball.mountGallopHoldSec = 0;
          triggerEmberDrop(1.0, 1.0, '踏火灼径');
        }
        break;
      case 'iron_quake':
        if ((ball.mountReinHoldSec ?? 0) >= 0.32) {
          ball.mountReinHoldSec = 0;
          triggerIronShock(1.0, false, false, '勒马震岳');
        }
        break;
      case 'gale_vanguard':
        if (ball.mountSpawnSurgeReady && ball.hasAim) {
          triggerGaleBurst(2.4 + 0.4 * p, false, '御风先驱');
        } else if ((ball.mountCoastSec ?? 0) >= 2.0 && ball.hasAim) {
          ball.mountCoastSec = 0;
          triggerGaleBurst(2.1 + 0.35 * p, false, '御风先驱');
        }
        break;
      case 'frost_veil':
        if ((ball.mountBankHoldSec ?? 0) >= 0.7) {
          ball.mountBankHoldSec = 0;
          triggerFrostVeil(1.0, Math.round(4 + 2 * p), false, '霜弧凝纱');
        }
        break;
      case 'phoenix_feather':
        if (ball.mountSpawnSurgeReady && ball.hasAim) {
          triggerGaleBurst(2.0 + 0.3 * p, false, '流火先驱');
        } else if ((ball.mountGallopHoldSec ?? 0) >= 0.52) {
          ball.mountGallopHoldSec = 0;
          triggerGaleBurst(1.5, true, '流火先驱');
        }
        break;
      case 'magma_counter':
        if ((ball.mountReinHoldSec ?? 0) >= 0.32) {
          ball.mountReinHoldSec = 0;
          triggerIronShock(0.88, false, true, '炽铁回马');
        }
        break;
      case 'frostfire_ring':
        if ((ball.mountBankHoldSec ?? 0) >= 0.62) {
          ball.mountBankHoldSec = 0;
          triggerFrostVeil(0.85, Math.round(3 + 1.5 * p), true, '霜火变奏');
        }
        break;
      case 'storm_sweep':
        if ((ball.mountReinHoldSec ?? 0) >= 0.3) {
          ball.mountReinHoldSec = 0;
          triggerIronShock(0.95, true, false, '旋风稳步');
        } else if (ball.mountSpawnSurgeReady && ball.hasAim) {
          triggerGaleBurst(1.9, false, '旋风稳步');
        }
        break;
      case 'glacier_bastion':
        if ((ball.mountBankHoldSec ?? 0) >= 0.68 || (ball.mountReinHoldSec ?? 0) >= 0.34) {
          ball.mountBankHoldSec = 0;
          ball.mountReinHoldSec = 0;
          ball.mountPoiseRemain = Math.max(ball.mountPoiseRemain ?? 0, 0.7);
          triggerFrostVeil(0.95, Math.round(3 + 2 * p), true, '冰甲镇岳');
        }
        break;
      case 'aurora_glide':
        if ((ball.mountBankHoldSec ?? 0) >= 0.62) {
          ball.mountBankHoldSec = 0;
          ball.mountAccelBurstRemain = Math.max(ball.mountAccelBurstRemain ?? 0, 1.4);
          triggerFrostVeil(0.8, Math.round(4 + 2.5 * p), false, '极光疾弧');
        } else if (ball.mountSpawnSurgeReady && ball.hasAim) {
          triggerGaleBurst(1.85, false, '极光疾弧');
        }
        break;
    }
  }

  // 3. 结算地面火带/霜环持续判定并清理过期区域
  for (let i = field.zones.length - 1; i >= 0; i -= 1) {
    const zone = field.zones[i];
    zone.remain -= step;
    if (zone.remain <= 0) {
      field.zones.splice(i, 1);
      continue;
    }
    if (zone.damage <= 0 && zone.slowSec <= 0) {
      continue;
    }
    for (const target of live) {
      if (target.id === zone.ownerId || target.invincibleRemain > 0 || target.airborneRemain > 0) {
        continue;
      }
      if (zone.team && target.team && zone.team === target.team) {
        continue;
      }
      if (zone.hitIds.includes(target.id)) {
        continue;
      }
      const dist = Math.hypot(target.x - zone.x, target.y - zone.y);
      if (dist <= zone.radius + target.radius) {
        zone.hitIds.push(target.id);
        if (zone.slowSec > 0) {
          target.mountSlowRemain = Math.max(target.mountSlowRemain ?? 0, zone.slowSec);
        }
        if (zone.damage > 0) {
          const dealt = applyHpLoss(target, zone.damage);
          if (dealt > 0) {
            const owner = balls.find((b) => b.id === zone.ownerId);
            zoneHits.push({
              sourceId: zone.ownerId,
              victimId: target.id,
              sourceLabel: owner?.label ?? `骑手${zone.ownerId}`,
              victimLabel: target.label,
              damage: dealt,
              knockback: 0,
              relSpeed: 0,
              threshold: 0,
              hitKind: 'skill',
            });
          }
        }
      }
    }
  }

  return { tags, zoneHits };
}
