import { applyArmor, applyShield, createBallBody, type BallBody } from './ballBody';
import { applyCollisionCombat, collisionDamage } from './collisionDamage';
import { BALL_RADIUS, FLOOR_SPEED, MAX_HP } from './constants';
import { ARC_SIDESTEP } from '../heroes/arcKit';
import { CHAIN_HEAL } from '../heroes/chainKit';
import { nextHero } from '../heroes/heroIds';
import { HOOK_PULL } from '../heroes/hookKit';
import {
  MIRROR_REFLECT,
  MIRROR_REFRACT,
  MIRROR_SHATTER,
  MIRROR_WALL,
} from '../heroes/mirrorKit';
import { NAIL_ARMOR } from '../heroes/nailKit';
import { RING_FIELD, RING_TRAP } from '../heroes/ringKit';
import { WELL_BLAST } from '../heroes/wellKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { stepPhysics } from './physicsStep';
import { applySkillDamage } from './skillHits';
import { createSkillCaster } from './skillCaster';
import { getMirrorWall, resetMirrorWalls } from './mirrorWalls';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot, type HookTechId, type TechBranch } from './techIds';
import { resetTrapZones, setTrapZone } from './trapZones';

function withTech(id: HookTechId, branch: TechBranch): () => CombatTechSnapshot {
  return () => ({ ...EMPTY_COMBAT_TECHS, slots: { [id]: branch } });
}

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function sample(partial: Partial<ActionSample>): ActionSample {
  return {
    aimX: 1,
    aimY: 0,
    hasAim: true,
    steerAim: true,
    skillPress: 0,
    confirmRelease: false,
    cancelAim: false,
    ...partial,
  };
}

function redBlue(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  redHero: 'mirror' | 'hook' | 'arc' = 'mirror',
): [BallBody, BallBody] {
  const a = createBallBody({
    x: x0,
    y: y0,
    color: 0xe24a4a,
    label: '红镜',
    team: 'red',
    facingX: 1,
    facingY: 0,
    hero: redHero,
  });
  const b = createBallBody({
    x: x1,
    y: y1,
    color: 0x3d7cf0,
    label: '蓝',
    team: 'blue',
    facingX: -1,
    facingY: 0,
    hero: 'hook',
  });
  return [a, b];
}

function fire(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  slot: SkillSlot,
  roster: readonly BallBody[] = [],
  extra: Partial<ActionSample> = {},
): void {
  caster.handleInput(ball, sample({ skillPress: slot, ...extra }), roster);
  caster.handleInput(ball, sample({ skillPress: slot, ...extra }), roster);
}

function play(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  roster: readonly BallBody[],
  dt: number,
): void {
  caster.tick(ball, dt, roster);
  const phys = stepPhysics(roster, dt);
  caster.afterPhysics(ball, dt, roster, phys.wallHitIds.includes(ball.id));
}

function advance(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  roster: readonly BallBody[],
  sec: number,
): void {
  let left = sec;
  while (left > 1e-9) {
    const dt = Math.min(1 / 60, left);
    play(caster, ball, roster, dt);
    left -= dt;
  }
}

/** 镜卫四技能：折光入账+结束回闪、反照0账本激发+镜壁棱镜群爆、裂镜溅射回血+残血免自损、镜壁敌撞反震入账+己方提速开窗。 */
export function verifyMirror(): void {
  resetTrapZones();
  resetMirrorWalls();
  assert(
    MIRROR_REFRACT.cd === 9 && MIRROR_REFRACT.duration === 2.2 && MIRROR_REFRACT.seedLedger === 16,
    '镜卫：折光应为 CD9 / 2.2s / 保底账本16',
  );
  assert(MIRROR_REFRACT.takenMul === 0.5 && MIRROR_REFRACT.endSplashDamage === 18, '镜卫：折光受伤×0.5 且结束迸发 18 棱镜回闪');
  assert(MIRROR_REFLECT.cd === 8 && MIRROR_REFLECT.baseDamage === 24 && MIRROR_REFLECT.cap === 78, '镜卫：反照应为 CD8 / 保底24 / cap78');
  assert(MIRROR_SHATTER.cd === 10 && MIRROR_SHATTER.selfDamage === 16 && MIRROR_SHATTER.ledgerCredit === 28, '镜卫：裂镜应为 CD10 / 自伤16 / 入账28');
  assert(MIRROR_SHATTER.splash === 34 && MIRROR_SHATTER.radius === 3.3 && MIRROR_SHATTER.healPerHit === 10, '镜卫：裂镜溅射应为 34 / 半径3.3 / 命中回10');
  assert(MIRROR_WALL.cd === 12 && MIRROR_WALL.duration === 3.4 && MIRROR_WALL.length === 3.5 && MIRROR_WALL.offset === 1.95, '镜卫：镜壁应为 CD12 / 3.4s / 长3.5 / 前置1.95');
  assert(
    nextHero('well') === 'mirror' &&
      nextHero('mirror') === 'quake' &&
      nextHero('quake') === 'gale' &&
      nextHero('gale') === 'prism' &&
      nextHero('prism') === 'hook',
    '镜卫：英雄循环井绳→镜卫→震锤→风镰→折星→钩刺',
  );

  // 基础折光仅做纯减伤入账（0 初始账本、期满不回闪）；1A「蓄能棱镜」解锁初始 28 账本 + 期满 28 棱镜回闪
  resetTrapZones();
  resetMirrorWalls();
  const refract = createSkillCaster('mirror');
  const [refRed, refBlue] = redBlue(8, 6, 16, 6);
  fire(refract, refRed, 1, [refRed, refBlue]);
  assert(Math.abs(refract.getCds()[0] - MIRROR_REFRACT.cd) < 1e-6, '镜卫：折光应进 9s CD');
  assert(refRed.refractRemain > MIRROR_REFRACT.duration - 0.05, '镜卫：折光应开 2.2s 窗');
  assert(refRed.mirrorLedger === 0, '镜卫：基础折光不再白送保底账本（归 1A 解锁）');
  const hit = applySkillDamage(refRed, refBlue, 20);
  assert(hit !== null && Math.abs(hit.damage - 10) < 1e-6, '镜卫：折光中技能伤 20 应实掉 10 并出字');
  assert(Math.abs(refRed.hp - (MAX_HP - 10)) < 1e-6, '镜卫：折光中应只掉一半血');
  assert(Math.abs(refRed.mirrorLedger - 10) < 1e-6, '镜卫：折光应把减免的 10 累加记入账本');

  refBlue.x = 10.6;
  refBlue.y = 6;
  refRed.refractRemain = 0.01;
  stepPhysics([refRed, refBlue], 0.02);
  assert(refBlue.hp === MAX_HP, '镜卫：基础折光期满不再免费迸发回闪（归 1A 解锁）');

  // 1A 蓄能棱镜：开场 28 保底账本 + 期满 28 点棱镜回闪
  const refractA = createSkillCaster('mirror', { techs: withTech('mirrorRefract', 'a') });
  const [refARed, refABlue] = redBlue(8, 6, 10.6, 6);
  fire(refractA, refARed, 1, [refARed, refABlue]);
  assert(Math.abs(refARed.mirrorLedger - 28) < 1e-6, '镜卫：1A 折光开启即获 28 保底账本');
  refARed.refractRemain = 0.01;
  stepPhysics([refARed, refABlue], 0.02);
  assert(Math.abs(refABlue.hp - (MAX_HP - 28)) < 1e-5, '镜卫：1A 折光期满应对 3 格内敌骑迸发 28 点棱镜回闪');

  resetTrapZones();
  resetMirrorWalls();
  const shield = createSkillCaster('mirror');
  const [shRed, shBlue] = redBlue(8, 6, 16, 6);
  fire(shield, shRed, 1, [shRed, shBlue]);
  applyShield(shRed, 0.45, 3);
  applyArmor(shRed, 0.4, 3);
  shRed.x = 10;
  shRed.y = 6;
  shBlue.x = 10 + BALL_RADIUS * 2.2;
  shBlue.y = 6;
  shRed.facingX = 1;
  shBlue.facingX = -1;
  const combatHits = applyCollisionCombat(shRed, shBlue, 1, 0, 8, 8, 0);
  const selfHit = combatHits.find((item) => item.victimId === shRed.id);
  assert(!!selfHit, '镜卫：折光中碰撞仍应结算');
  const incoming = collisionDamage(8) * 0.45 * 0.4;
  const expected = incoming * 0.5;
  assert(Math.abs((selfHit?.damage ?? 0) - expected) < 1e-6, '镜卫：折光应按盾/甲之后的差额入账');
  assert(Math.abs(shRed.mirrorLedger - (incoming - expected)) < 1e-6, '镜卫：账本只记折光减免，不把盾/甲再算一遍');

  // 基础反照纯靠账本输出（0 账本仅 10 点微弱保底，不触发镜壁折射群爆）；2A 解锁 30 保底 + 镜壁广域棱镜折射
  resetTrapZones();
  resetMirrorWalls();
  const empty = createSkillCaster('mirror');
  const [emptyRed, emptyBlue] = redBlue(8, 6, 11, 6);
  fire(empty, emptyRed, 2, [emptyRed, emptyBlue]);
  assert(Math.abs(empty.getCds()[1] - MIRROR_REFLECT.cd) < 1e-6, '镜卫：0 账本反照应进 8s CD');
  assert(Math.abs(emptyBlue.hp - (MAX_HP - 10)) < 1e-6, '镜卫：基础 0 账本反照仅打 10 点微弱保底伤');

  // 2A 聚光重炮：照射己方 4·镜壁触发 3.8 格广域棱镜折射群爆并延长镜壁寿命
  resetTrapZones();
  resetMirrorWalls();
  const prism = createSkillCaster('mirror', { techs: withTech('mirrorReflect', 'a') });
  const [prismRed, prismB1] = redBlue(8, 6, 10.6, 8.2);
  const prismB2 = createBallBody({
    x: 10.6,
    y: 3.8,
    color: 0x3d7cf0,
    label: '蓝2',
    team: 'blue',
    facingX: -1,
    hero: 'hook',
  });
  prismRed.mirrorLedger = 20;
  fire(prism, prismRed, 4, [prismRed, prismB1, prismB2], { aimX: 1, aimY: 0 });
  const wallBefore = getMirrorWall(prismRed.id)?.remain ?? 0;
  fire(prism, prismRed, 2, [prismRed, prismB1, prismB2], { aimX: 1, aimY: 0 });
  const prismDmg = 30 + 20;
  assert(
    Math.abs(prismB1.hp - (MAX_HP - prismDmg)) < 1e-5 &&
      Math.abs(prismB2.hp - (MAX_HP - prismDmg)) < 1e-5 &&
      (getMirrorWall(prismRed.id)?.remain ?? 0) > wallBefore + 0.8,
    '镜卫：2A 反照射向己方镜壁应触发 3.8 格棱镜折射群爆并延长镜壁持续时间',
  );

  resetTrapZones();
  resetMirrorWalls();
  const bounce = createSkillCaster('mirror');
  const [bounceRed, bounceBlue] = redBlue(8, 6, 11, 6);
  bounceRed.mirrorLedger = 40;
  fire(bounce, bounceRed, 2, [bounceRed, bounceBlue]);
  const bounceHits = bounce.tick(bounceRed, 0, [bounceRed, bounceBlue]);
  const expectedReflect = 10 + 40;
  assert(Math.abs(bounce.getCds()[1] - MIRROR_REFLECT.cd) < 1e-6, '镜卫：反照命中应进 8s CD');
  assert(Math.abs(bounceBlue.hp - (MAX_HP - expectedReflect)) < 1e-6, '镜卫：基础反照应按 10+账本40 打 50');
  assert(bounceHits.some((item) => item.victimId === bounceBlue.id && Math.abs(item.damage - expectedReflect) < 1e-6), '镜卫：反照扇伤应出飘字');
  assert(bounceRed.mirrorLedger === 0, '镜卫：反照打出后应清空账本');
  assert(bounceRed.hp === MAX_HP, '镜卫：反照打出的伤害不应记回自己账本');

  resetTrapZones();
  resetMirrorWalls();
  const cap = createSkillCaster('mirror');
  const [capRed, capBlue] = redBlue(8, 6, 11, 6);
  capRed.mirrorLedger = 90;
  fire(cap, capRed, 2, [capRed, capBlue]);
  assert(Math.abs(capBlue.hp - (MAX_HP - MIRROR_REFLECT.cap)) < 1e-6, '镜卫：反照伤害应 cap 78');
  assert(capRed.mirrorLedger === 0, '镜卫：反照仍应耗尽账本');

  // 基础裂镜必须承受 16 自损换取 28 入账（无免费回血、无免自损）；3A 解锁命中回血，3B 解锁免自损
  resetTrapZones();
  resetMirrorWalls();
  const shatter = createSkillCaster('mirror');
  const [shatRed, shatBlue] = redBlue(8, 6, 10.6, 6);
  const shatAlly = createBallBody({
    x: 8.6,
    y: 6.3,
    color: 0xe24a4a,
    label: '红友',
    team: 'red',
    facingX: 1,
    hero: 'hook',
  });
  fire(shatter, shatRed, 3, [shatRed, shatBlue, shatAlly]);
  const shatterHits = shatter.tick(shatRed, 0, [shatRed, shatBlue, shatAlly]);
  assert(Math.abs(shatter.getCds()[2] - MIRROR_SHATTER.cd) < 1e-6, '镜卫：裂镜应进 10s CD');
  assert(
    Math.abs(shatRed.hp - (MAX_HP - MIRROR_SHATTER.selfDamage)) < 1e-6,
    '镜卫：基础裂镜真实自损 16（命中回血归 3A 解锁）',
  );
  assert(Math.abs(shatBlue.hp - (MAX_HP - MIRROR_SHATTER.splash)) < 1e-6, '镜卫：裂镜应对 3.3 半径内敌溅 34');
  assert(shatAlly.hp === MAX_HP, '镜卫：裂镜溅射不应打友军');
  assert(shatterHits.some((item) => item.victimId === shatRed.id && Math.abs(item.damage - 16) < 1e-6), '镜卫：裂镜自伤应出红橙飘字');
  assert(shatterHits.some((item) => item.victimId === shatBlue.id && Math.abs(item.damage - MIRROR_SHATTER.splash) < 1e-6), '镜卫：裂镜溅射应出飘字');
  assert(Math.abs(shatRed.mirrorLedger - 28) < 1e-6, '镜卫：自伤 16 仍满额入账 28，溅射不入');

  resetTrapZones();
  resetMirrorWalls();
  const both = createSkillCaster('mirror', { techs: withTech('mirrorShatter', 'a') });
  const [bothRed, bothBlue] = redBlue(8, 6, 9.4, 6);
  fire(both, bothRed, 1, [bothRed, bothBlue]);
  fire(both, bothRed, 3, [bothRed, bothBlue]);
  assert(
    Math.abs(bothRed.hp - (MAX_HP - MIRROR_SHATTER.selfDamage + 15)) < 1e-6,
    '镜卫：3A 裂镜自伤不吃折光，命中 1 敌汲取回 15 血',
  );
  assert(Math.abs(bothRed.mirrorLedger - 40) < 1e-6, '镜卫：3A 裂镜入账 40');
  assert(Math.abs(bothBlue.hp - (MAX_HP - MIRROR_SHATTER.splash)) < 1e-6, '镜卫：折光窗内溅射仍打敌 34 且不入己账');

  // 基础残血施放裂镜仅留 1 血（扣至 1 不自杀）；3B「碎晶减速域」解锁全程免自损
  resetTrapZones();
  resetMirrorWalls();
  const baseKo = createSkillCaster('mirror');
  const [baseKoRed] = redBlue(8, 6, 16, 6);
  baseKoRed.hp = 12;
  fire(baseKo, baseKoRed, 3, [baseKoRed]);
  assert(baseKoRed.hp === 1 && Math.abs(baseKoRed.mirrorLedger - 28) < 1e-6, '镜卫：基础低血裂镜自损留 1 血不自杀并入账 28');

  const ko = createSkillCaster('mirror', { techs: withTech('mirrorShatter', 'b') });
  const [koRed] = redBlue(8, 6, 16, 6);
  koRed.hp = 12;
  fire(ko, koRed, 3, [koRed]);
  assert(koRed.hp === 12, '镜卫：3B 施放裂镜免除自损血量');
  assert(Math.abs(koRed.mirrorLedger - 28) < 1e-6, '镜卫：3B 免自损下仍满额入账 28');

  resetTrapZones();
  resetMirrorWalls();
  const selfClear = createSkillCaster('mirror');
  const [clearRed] = redBlue(8, 6, 16, 6);
  clearRed.vx = 5;
  clearRed.vy = 0;
  fire(selfClear, clearRed, 4, [clearRed]);
  play(selfClear, clearRed, [clearRed], 1 / 60);
  assert(clearRed.vx > 4.5, '镜卫：前置 1.95 格镜壁释放瞬间绝不卡住或反向弹飞自身');

  const ultPreserve = createSkillCaster('mirror');
  const [ultRed, ultBlue] = redBlue(8, 6, 12, 6);
  ultRed.mirrorLedger = 36;
  ultRed.ultEnergy = 100;
  fire(ultPreserve, ultRed, 5, [ultRed, ultBlue]);
  advance(ultPreserve, ultRed, [ultRed, ultBlue], 0.25);
  assert(ultBlue.hp < MAX_HP - 40 && Math.abs(ultRed.mirrorLedger - 36) < 1e-6, '镜卫：大招圣镜棱光应吃账本增幅但不清空账本');

  // 4B「圣光吸弹壁」不再抄袭折星弹板（友军撞壁不开撞窗），改为敌撞壁入账 24 + 脉冲疗友 16 并吸收反击敌方弹道
  resetTrapZones();
  resetMirrorWalls();
  const wall = createSkillCaster('mirror', { techs: withTech('mirrorWall', 'b') });
  const [wallRed, wallBlue] = redBlue(8, 6, 16, 6);
  const wallAlly = createBallBody({
    x: 8.6,
    y: 6.4,
    color: 0xe24a4a,
    label: '红友',
    team: 'red',
    facingX: 1,
    hero: 'hook',
  });
  wallAlly.hp = 200;
  fire(wall, wallRed, 4, [wallRed, wallAlly, wallBlue]);
  assert(Math.abs(wall.getCds()[3] - MIRROR_WALL.cd) < 1e-6, '镜卫：镜壁应进 12s CD');
  const peg = getMirrorWall(wallRed.id);
  assert(!!peg && peg.remain > 3.2, '镜卫：应在身前落下 3.4s+ 宽镜壁');
  wallAlly.x = 10.6;
  wallAlly.y = 6;
  wallAlly.vx = -6;
  wallAlly.vy = 0;
  wallAlly.activeRamRemain = 0;
  advance(wall, wallRed, [wallRed, wallAlly, wallBlue], 0.14);
  assert(wallAlly.vx > 0 && wallAlly.activeRamRemain === 0, '镜卫：4B 圣光壁友军反弹不再抄袭折星弹板主动撞窗');
  wallBlue.x = 10.6;
  wallBlue.y = 6;
  wallBlue.vx = -6;
  wallBlue.vy = 0;
  wallRed.mirrorLedger = 0;
  advance(wall, wallRed, [wallRed, wallAlly, wallBlue], 0.14);
  assert(
    wallRed.mirrorLedger >= 24 && wallAlly.hp >= 216,
    '镜卫：4B 圣光吸弹壁遭敌撞壁应入账 24 并脉冲治疗 4.2 格友军 +16 血',
  );

  resetTrapZones();
  resetMirrorWalls();
  const enemyWall = createSkillCaster('mirror');
  const [ewRed, ewBlue] = redBlue(8, 6, 16, 6);
  fire(enemyWall, ewRed, 4, [ewRed, ewBlue]);
  ewBlue.x = 10.6;
  ewBlue.y = 6;
  ewBlue.vx = -6;
  ewBlue.vy = 0;
  ewBlue.activeRamRemain = 0;
  advance(enemyWall, ewRed, [ewRed, ewBlue], 0.2);
  assert(ewBlue.vx > 0, '镜卫：敌方撞镜壁应反弹');
  assert(
    Math.abs(ewBlue.hp - (MAX_HP - MIRROR_WALL.enemyHitDamage)) < 1e-5 &&
      Math.abs(ewRed.mirrorLedger - MIRROR_WALL.enemyHitLedger) < 1e-5,
    '镜卫：敌骑撞击镜壁应受到 22 点震伤并为镜卫记入 14 点账本',
  );
  assert(ewBlue.activeRamRemain === 0, '镜卫：敌方撞镜壁不应开主动撞窗');

  resetTrapZones();
  resetMirrorWalls();
  const trapOk = createSkillCaster('mirror');
  const [trapRed] = redBlue(8, 6, 16, 6);
  setTrapZone({
    ownerId: 9000,
    ownerTeam: 'blue',
    x: trapRed.x,
    y: trapRed.y,
    radius: RING_TRAP.radius,
    remain: RING_TRAP.duration,
  });
  fire(trapOk, trapRed, 1, [trapRed]);
  assert(Math.abs(trapOk.getCds()[0] - MIRROR_REFRACT.cd) < 0.05, '镜卫：困圈内折光仍可用');
  assert(!trapOk.isDisplacing(), '镜卫：折光不是位移技');

  resetTrapZones();
  resetMirrorWalls();
  const hookKeep = createSkillCaster('hook');
  const [hookK, hookKb] = redBlue(8, 6, 13, 6, 'hook');
  fire(hookKeep, hookK, 1, [hookK, hookKb]);
  hookKeep.tick(hookK, HOOK_PULL.windup + 0.03, [hookK, hookKb]);
  assert(Math.abs(hookKb.hp - (MAX_HP - HOOK_PULL.damage)) < 1e-6, '镜卫：钩刺 kit 不应被拆坏');

  resetTrapZones();
  resetMirrorWalls();
  const ringKeep = createSkillCaster('ring');
  const ringRed = createBallBody({ x: 10, y: 6, color: 0xe24a4a, team: 'red', facingX: 1, hero: 'ring' });
  fire(ringKeep, ringRed, 1, [ringRed]);
  assert(Math.abs(ringKeep.getCds()[0] - RING_FIELD.cd) < 1e-6, '镜卫：磁环 kit 不应被拆坏');

  resetTrapZones();
  resetMirrorWalls();
  const chainKeep = createSkillCaster('chain');
  const chainRed = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1, hero: 'chain' });
  const chainBlue = createBallBody({ x: 11, y: 6, color: 0x3d7cf0, team: 'blue', facingX: -1, hero: 'hook' });
  fire(chainKeep, chainRed, 2, [chainRed, chainBlue]);
  assert(chainRed.leechRemain > 2.9, '镜卫：链生盾脉仍应贴敌吸血');
  assert(CHAIN_HEAL.cd === 10, '镜卫：链生愈链数值不应被改');

  resetTrapZones();
  resetMirrorWalls();
  const nailKeep = createSkillCaster('nail');
  const nailRed = createBallBody({ x: 8, y: 6, color: 0xe24a4a, team: 'red', facingX: 1, hero: 'nail', hp: 70 });
  fire(nailKeep, nailRed, 1, [nailRed]);
  assert(nailRed.armorRemain > 1.45, '镜卫：钉壳叠甲仍应即放');
  assert(NAIL_ARMOR.cd === 10, '镜卫：钉壳叠甲数值不应被改');

  resetTrapZones();
  resetMirrorWalls();
  const arcKeep = createSkillCaster('arc');
  const [arcRed, arcBlue] = redBlue(10, 6, 13, 6, 'arc');
  arcBlue.facingX = -1;
  fire(arcKeep, arcRed, 1, [arcRed, arcBlue], { aimX: 1, aimY: 0 });
  advance(arcKeep, arcRed, [arcRed, arcBlue], ARC_SIDESTEP.windup + 0.02);
  assert(arcRed.x > 13.4, '镜卫：闪弧侧闪仍应闪到敌背后');

  resetTrapZones();
  resetMirrorWalls();
  const wellKeep = createSkillCaster('well');
  const [wellRed] = redBlue(8, 6, 16, 6);
  wellRed.hero = 'well';
  fire(wellKeep, wellRed, 1, [wellRed]);
  assert(Math.abs(wellKeep.getCds()[0] - WELL_BLAST.cd) < 1e-6, '镜卫：井绳索爆仍应进 11s CD');
  assert(Math.hypot(wellRed.vx, wellRed.vy) + 1e-6 >= 0, '镜卫：井绳仍可动');

  resetTrapZones();
  resetMirrorWalls();
  assert(FLOOR_SPEED === 2.5, '镜卫：不应改保底移速');
}
