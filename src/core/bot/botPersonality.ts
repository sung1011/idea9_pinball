import { arenaCenter, arenaHeight, arenaWidth } from '../arenaBounds';
import type { BallBody } from '../ballBody';
import type { HeroId } from '../../heroes/heroIds';
import { getPrismBoard } from '../prismFields';
import { getStake } from '../ropeStakes';
import type { SkillCds } from '../skillCaster';
import { normVec } from './botMath';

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
        return normVec(
          toWall.x * 0.72 + baseAimX * 0.28,
          toWall.y * 0.72 + baseAimY * 0.28,
          baseAimX,
          baseAimY,
        );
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
        return normVec(
          awayX * 0.58 + tanX * 0.42,
          awayY * 0.58 + tanY * 0.42,
          baseAimX,
          baseAimY,
        );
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
          const trapPosX = Math.max(
            1.4,
            Math.min(w - 1.4, stake.x + sx * Math.min(4.6, enemyStakeD + 2.2)),
          );
          const trapPosY = Math.max(
            1.4,
            Math.min(h - 1.4, stake.y + sy * Math.min(4.6, enemyStakeD + 2.2)),
          );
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
        return normVec(
          baseAimX * 0.35 + perpX * sign * 0.65,
          baseAimY * 0.35 + perpY * sign * 0.65,
          baseAimX,
          baseAimY,
        );
      }
    }
    return { x: baseAimX, y: baseAimY };
  }

  // kinetic_charger（钩刺/震锤）：震锤低冲势近身缠斗时主动外甩弧线蓄势，避免低速刮擦吃 ×0.78 惩罚
  if (bot.hero === 'quake' && bot.gallopCharge < 0.62 && bot.activeRamRemain <= 0 && enemyDist < 4.6) {
    const perpX = -baseAimY;
    const perpY = baseAimX;
    const sign = bot.vx * perpX + bot.vy * perpY >= 0 ? 1 : -1;
    return normVec(
      baseAimX * 0.45 + perpX * sign * 0.55,
      baseAimY * 0.45 + perpY * sign * 0.55,
      baseAimX,
      baseAimY,
    );
  }
  return { x: baseAimX, y: baseAimY };
}
