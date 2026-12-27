import type { BallBody } from '../ballBody';
import { ARC_MARK, ARC_SIDESTEP, ARC_ULT } from '../../heroes/arcKit';
import { CHAIN_HEAL, CHAIN_SCRAMBLE, CHAIN_SHIELD, CHAIN_TOW, CHAIN_ULT } from '../../heroes/chainKit';
import { GALE_BOOMERANG, GALE_ULT } from '../../heroes/galeKit';
import { HOOK_PULL, HOOK_SHOVE, HOOK_STAB } from '../../heroes/hookKit';
import { MIRROR_REFLECT, MIRROR_SHATTER, MIRROR_ULT } from '../../heroes/mirrorKit';
import { NAIL_PIN, NAIL_RAM, NAIL_ULT } from '../../heroes/nailKit';
import { PRISM_BOARD, PRISM_LOCK, PRISM_SHUTTLE } from '../../heroes/prismKit';
import { QUAKE_FISSURE, QUAKE_LEAP, QUAKE_SWING, QUAKE_ULT } from '../../heroes/quakeKit';
import { RING_FIELD, RING_TRAP, RING_ULT, RING_WAVE } from '../../heroes/ringKit';
import { WELL_BLAST, WELL_REEL, WELL_SWAP, WELL_ULT } from '../../heroes/wellKit';
import { getGaleBoomerang } from '../galeFields';
import { getMirrorWall } from '../mirrorWalls';
import { getPinnedPrismShuttle, getPrismBoard } from '../prismFields';
import { getStake } from '../ropeStakes';
import type { SkillCds } from '../skillCaster';
import { ULT_ENERGY_MAX } from '../ultEnergy';
import type { ActionSample } from '../../input/actionTypes';
import { castSample, distToNearestWall, nearWall, nearestWallDir, normVec, ultReady } from './botMath';

export function pickQuakeAction(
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

export function pickGaleAction(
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

export function pickPrismAction(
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

export function pickHookAction(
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

export function pickRingAction(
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

export function pickChainAction(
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

export function pickNailAction(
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

export function pickWellAction(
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

export function pickArcAction(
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

export function pickMirrorAction(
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

export type HeroActionPickArgs = {
  bot: BallBody;
  ally: BallBody | null;
  enemy: BallBody | null;
  enemyD: number;
  cds: SkillCds;
  speed: number;
  hookChance: number;
  random: () => number;
  jx: number;
  jy: number;
  leadX: number;
  leadY: number;
};

/** 统一分发 10 位骑士的技能择机释放决策。 */
export function pickHeroSkillAction(args: HeroActionPickArgs): ActionSample | null {
  const { bot, ally, enemy, enemyD, cds, speed, hookChance, random, jx, jy, leadX, leadY } = args;
  if (bot.hero === 'ring') {
    return pickRingAction(bot, enemy, enemyD, cds, jx, jy, leadX, leadY);
  }
  if (bot.hero === 'chain') {
    return pickChainAction(bot, ally, enemy, cds, jx, jy);
  }
  if (bot.hero === 'nail') {
    return pickNailAction(bot, enemy, enemyD, cds, jx, jy);
  }
  if (bot.hero === 'arc') {
    return pickArcAction(bot, enemy, enemyD, cds, jx, jy);
  }
  if (bot.hero === 'well') {
    return pickWellAction(bot, enemy, enemyD, cds, jx, jy, leadX, leadY);
  }
  if (bot.hero === 'mirror') {
    return pickMirrorAction(bot, enemy, enemyD, cds, jx, jy);
  }
  if (bot.hero === 'quake') {
    return pickQuakeAction(bot, enemy, enemyD, cds, jx, jy, leadX, leadY);
  }
  if (bot.hero === 'gale') {
    return pickGaleAction(bot, enemy, enemyD, cds, jx, jy);
  }
  if (bot.hero === 'prism') {
    return pickPrismAction(bot, enemy, enemyD, cds, jx, jy, leadX, leadY);
  }
  return pickHookAction(
    bot,
    enemyD,
    cds,
    speed,
    Boolean(enemy) && enemyD <= HOOK_PULL.range && enemyD > 0.8,
    hookChance,
    random,
    jx,
    jy,
    bot.ultEnergy,
    Boolean(enemy),
    leadX,
    leadY,
  );
}
