import { createBallBody, type BallBody } from './ballBody';
import {
  ACTIVE_RAM_WINDOW,
  BALL_RADIUS,
  FLOOR_SPEED,
  HARD_CC_DIMINISH_WINDOW,
  MAX_HP,
} from './constants';
import { HOOK_PULL } from '../heroes/hookKit';
import {
  RING_FIELD,
  RING_SLIDE,
  RING_TRAP,
  RING_WAVE,
  ringTrapCenter,
} from '../heroes/ringKit';
import type { ActionSample, SkillSlot } from '../input/actionTypes';
import { createSkillCaster } from './skillCaster';
import { stepPhysics } from './physicsStep';
import { EMPTY_COMBAT_TECHS, type CombatTechSnapshot, type HookTechId, type TechBranch } from './techIds';
import { isInEnemyTrap, listTrapZones, resetTrapZones } from './trapZones';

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

function redBlue(x0: number, y0: number, x1: number, y1: number): [BallBody, BallBody] {
  const a = createBallBody({
    x: x0,
    y: y0,
    color: 0xe24a4a,
    label: '红',
    team: 'red',
    facingX: 1,
    facingY: 0,
    hero: 'ring',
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
): CollisionCount {
  const hits = caster.tick(ball, dt, roster);
  for (const other of roster) {
    if (other.id !== ball.id) {
      other.frictionMul = 0;
    }
  }
  const phys = stepPhysics(roster, dt);
  hits.push(...caster.afterPhysics(ball, dt, roster, phys.wallHitIds.includes(ball.id)));
  return hits.length + phys.hits.length;
}

type CollisionCount = number;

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

function tickPinned(
  caster: ReturnType<typeof createSkillCaster>,
  ball: BallBody,
  roster: readonly BallBody[],
  sec: number,
): void {
  let left = sec;
  while (left > 1e-9) {
    const dt = Math.min(1 / 60, left);
    for (const item of roster) {
      item.vx = 0;
      item.vy = 0;
    }
    caster.tick(ball, dt, roster);
    left -= dt;
  }
}

/** 磁环四技能：辉环脉冲+磁阻DoT、斥波击退+壁震、壁行平地悬浮/贴墙超导强弹冲击、囚环开阵伤+电震+友军穿环加速。 */
export function verifyRing(): void {
  resetTrapZones();
  assert(
    RING_FIELD.cd === 11 && RING_FIELD.openDamage === 14 && RING_FIELD.dps === 12 && RING_FIELD.radius === 3.4,
    '磁环：磁场应为 CD11 / 开场14 / 半径3.4 / 每秒12',
  );
  assert(RING_FIELD.duration === 5, '磁环：磁场持续应为 5s');
  assert(
    RING_WAVE.cd === 9 && RING_WAVE.fanDeg === 70 && RING_WAVE.damage === 24 && RING_WAVE.wallSlamDamage === 16,
    '磁环：推波应为 CD9 / 70° / 伤24 / 壁震16',
  );
  assert(
    RING_SLIDE.cd === 12 &&
      RING_SLIDE.slideTime === 4 &&
      RING_SLIDE.cruiseSpeed === 7.4 &&
      RING_SLIDE.popSpeed === 12.5 &&
      RING_SLIDE.wallPopSpeed === 14.2,
    '磁环：壁行应为 CD12 / 平地7.4 / 弹出12.5 / 贴墙超导14.2',
  );
  assert(
    RING_TRAP.cd === 12 && RING_TRAP.windup === 0.35 && RING_TRAP.radius === 2.5 && RING_TRAP.openDamage === 16,
    '磁环：困圈应为 CD12 / 前摇0.35 / 半径2.5 / 开阵16',
  );
  assert(RING_TRAP.duration === 3.0 && RING_TRAP.punishCd === 2, '磁环：困圈持续 3.0、惩罚 CD 2');
  assert(HARD_CC_DIMINISH_WINDOW === 1.5, '磁环：二次硬控窗仍为 1.5s');

  const placed = ringTrapCenter({ x: 10, y: 6 }, 18, 6, true);
  assert(Math.abs(placed.x - 14) < 1e-6 && placed.y === 6, '磁环：困圈落点应夹在距己 4 格内');
  const self = ringTrapCenter({ x: 10, y: 6 });
  assert(self.x === 10 && self.y === 6, '磁环：无点地时困圈心应为自身');

  const [fieldRed, fieldBlue] = redBlue(10, 6, 11.2, 6);
  const fieldAlly = createBallBody({
    x: 10.6,
    y: 6,
    color: 0xc43d3d,
    team: 'red',
    hero: 'hook',
  });
  const field = createSkillCaster('ring');
  fire(field, fieldRed, 1, [fieldRed, fieldBlue, fieldAlly]);
  assert(Math.abs(field.getCds()[0] - RING_FIELD.cd) < 1e-6, '磁环：磁场应即放进 11s CD');
  assert(Math.abs(fieldBlue.hp - (MAX_HP - RING_FIELD.openDamage)) < 1e-6, '磁环：辉环开启瞬间应对圈内敌爆发 14 伤');
  tickPinned(field, fieldRed, [fieldRed, fieldBlue, fieldAlly], 1);
  assert(
    Math.abs(fieldBlue.hp - (MAX_HP - RING_FIELD.openDamage - RING_FIELD.dps)) < 0.35,
    '磁环：磁场 1s 应累计开场14+持续12伤',
  );
  assert(fieldRed.hp === MAX_HP, '磁环：磁场己免');
  assert(fieldAlly.hp === MAX_HP, '磁环：磁场不伤友军');
  tickPinned(field, fieldRed, [fieldRed, fieldBlue, fieldAlly], RING_FIELD.duration);
  const afterField = fieldBlue.hp;
  tickPinned(field, fieldRed, [fieldRed, fieldBlue, fieldAlly], 0.5);
  assert(Math.abs(fieldBlue.hp - afterField) < 1e-6, '磁环：磁场结束后应停伤');

  resetTrapZones();
  const [waveRed, waveBlue] = redBlue(8, 6, 10.5, 6);
  const waveFar = createBallBody({
    x: 10.2,
    y: 7.1,
    color: 0x4f9bff,
    team: 'blue',
    hero: 'hook',
  });
  const wave = createSkillCaster('ring');
  fire(wave, waveRed, 2, [waveRed, waveBlue, waveFar]);
  assert(Math.abs(waveBlue.hp - (MAX_HP - RING_WAVE.damage)) < 1e-6, '磁环：推波应伤 24');
  assert(Math.abs(waveBlue.vx - RING_WAVE.knockback) < 0.35, '磁环：推波击退初速应约 9');
  assert(waveFar.hp < MAX_HP, '磁环：推波锥内多人应都吃到');

  // 基础斥波仅推击 24 伤（不含壁震）；2A「超导重波」解锁轰敌撞墙壁震 +30 伤；2B 空放退冷
  const [baseWallRed, baseWallBlue] = redBlue(3.2, 6, 1.6, 6);
  baseWallRed.suppressCombat = true;
  baseWallBlue.suppressCombat = true;
  const baseWallWave = createSkillCaster('ring');
  fire(baseWallWave, baseWallRed, 2, [baseWallRed, baseWallBlue], { aimX: -1, aimY: 0 });
  assert(baseWallBlue.waveSlamRemain === 0, '磁环：基础斥波不应挂壁震标记（归 2A 解锁）');
  advance(baseWallWave, baseWallRed, [baseWallRed, baseWallBlue], 0.18);
  assert(
    Math.abs(baseWallBlue.hp - (MAX_HP - RING_WAVE.damage)) < 1e-5,
    '磁环：基础斥波推撞边墙不再附送壁震伤（归 2A 解锁）',
  );

  const [wallWaveRed, wallWaveBlue] = redBlue(3.2, 6, 1.6, 6);
  wallWaveRed.suppressCombat = true;
  wallWaveBlue.suppressCombat = true;
  const wallWave = createSkillCaster('ring', { techs: withTech('ringWave', 'a') });
  fire(wallWave, wallWaveRed, 2, [wallWaveRed, wallWaveBlue], { aimX: -1, aimY: 0 });
  advance(wallWave, wallWaveRed, [wallWaveRed, wallWaveBlue], 0.18);
  assert(
    wallWaveBlue.hp <= MAX_HP - RING_WAVE.damage - 30 + 1e-5,
    '磁环：2A 斥波将敌轰撞边墙应追加 30 壁震伤害',
  );

  resetTrapZones();
  const slide = createSkillCaster('ring');
  const slideBall = createBallBody({
    x: BALL_RADIUS + 0.55,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    vx: -6,
    facingX: -1,
    hero: 'ring',
  });
  fire(slide, slideBall, 3, [slideBall]);
  assert(slide.isDisplacing(), '磁环：粘壁应为位移技');
  advance(slide, slideBall, [slideBall], 0.35);
  assert(slideBall.x < BALL_RADIUS + 0.2, '磁环：粘壁应贴墙');
  assert(slideBall.vx <= 0.15, '磁环：粘壁撞墙不应反弹');
  assert(slideBall.slideWalls, '磁环：粘壁期间应沿壁滑');
  let popped = false;
  let popLeft = RING_SLIDE.slideTime;
  while (popLeft > 1e-9 && !popped) {
    const dt = Math.min(1 / 60, popLeft);
    play(slide, slideBall, [slideBall], dt);
    popLeft -= dt;
    const speed = Math.hypot(slideBall.vx, slideBall.vy);
    if (speed > 10 && !slideBall.slideWalls) {
      popped = true;
      assert(Math.abs(speed - RING_SLIDE.wallPopSpeed) < 0.55, '磁环：贴墙超导蓄压结束应按 14.2 速弹出');
      assert(slideBall.activeRamRemain > ACTIVE_RAM_WINDOW - 0.08, '磁环：弹出后应开主动撞窗');
    }
  }
  assert(popped, '磁环：粘壁结束后应弹出');

  // 基础壁行远离墙壁仅维持巡航速度（不超限强弹/不开撞窗）；3B「磁浮急驰」解锁平地强弹与磁暴冲击
  const baseOpenSlide = createSkillCaster('ring');
  const [baseOpenRed] = redBlue(14, 10, 18.2, 10);
  baseOpenRed.vx = 3;
  fire(baseOpenSlide, baseOpenRed, 3, [baseOpenRed], { aimX: 1, aimY: 0 });
  advance(baseOpenSlide, baseOpenRed, [baseOpenRed], 0.25);
  baseOpenSlide.handleInput(baseOpenRed, sample({ skillPress: 3, aimX: 1, aimY: 0 }), [baseOpenRed]);
  assert(
    baseOpenRed.activeRamRemain === 0 && Math.hypot(baseOpenRed.vx, baseOpenRed.vy) < RING_SLIDE.popSpeed - 1,
    '磁环：基础壁行未贴墙提前脱离不应触发超限强弹或主动撞窗',
  );

  // 3B 磁浮急驰：平地开阔区无墙亦可悬浮疾行 + 二段强弹撞敌追加磁暴伤害
  const openSlide = createSkillCaster('ring', { techs: withTech('ringSlide', 'b') });
  const [openRed, openBlue] = redBlue(14, 10, 18.2, 10);
  openRed.vx = 3;
  fire(openSlide, openRed, 3, [openRed, openBlue], { aimX: 1, aimY: 0 });
  play(openSlide, openRed, [openRed, openBlue], 1 / 60);
  assert(
    Math.hypot(openRed.vx, openRed.vy) >= RING_SLIDE.cruiseSpeed - 0.15,
    '磁环：3B 平地远离墙壁施放壁行应立刻获得悬浮巡航速',
  );
  advance(openSlide, openRed, [openRed, openBlue], 0.25);
  openSlide.handleInput(openRed, sample({ skillPress: 3, aimX: 1, aimY: 0 }), [openRed, openBlue]);
  assert(Math.abs(openRed.vx - RING_SLIDE.popSpeed * 1.18) < 0.45, '磁环：3B 平地二段弹出应为 14.75 强弹速');
  const hpBeforeImpact = openBlue.hp;
  advance(openSlide, openRed, [openRed, openBlue], 0.25);
  assert(
    openBlue.hp <= hpBeforeImpact - RING_SLIDE.impactDamage + 1e-5,
    '磁环：3B 壁行强弹窗口内撞敌应追加磁暴冲击伤害',
  );

  resetTrapZones();
  const [trapRed, trapBlue] = redBlue(8.5, 6, 12.2, 6);
  trapBlue.facingX = 1;
  const trap = createSkillCaster('ring');
  const hook = createSkillCaster('hook');
  fire(trap, trapRed, 4, [trapRed, trapBlue], { pointerX: trapBlue.x, pointerY: trapBlue.y, hasPointer: true });
  assert(trap.getWindup()?.slot === 4, '磁环：困圈应走 0.35s 前摇');
  advance(trap, trapRed, [trapRed, trapBlue], 0.33);
  assert(!isInEnemyTrap(trapBlue), '磁环：前摇未结束不应出困圈');
  advance(trap, trapRed, [trapRed, trapBlue], 0.05);
  assert(isInEnemyTrap(trapBlue), '磁环：释放后敌应在困圈内');
  assert(Math.abs(trapBlue.hp - (MAX_HP - RING_TRAP.openDamage)) < 1e-6, '磁环：困圈落地应对圈内敌造成 16 开阵伤');
  assert(!isInEnemyTrap(trapRed), '磁环：友军 / 自己不受困');

  fire(hook, trapBlue, 1, [trapRed, trapBlue], { aimX: -1, aimY: 0 });
  assert(Math.abs(hook.getCds()[0] - RING_TRAP.punishCd) < 0.05, '磁环：圈内放勾应失败并进 2s 短 CD');
  assert(trapRed.hp === MAX_HP, '磁环：圈内位移失败不应出勾伤');
  assert(!hook.isDisplacing(), '磁环：圈内勾不应起飞');

  fire(hook, trapBlue, 3, [trapRed, trapBlue], { aimX: -1, aimY: 0 });
  assert(Math.abs(hook.getCds()[2] - RING_TRAP.punishCd) < 0.08, '磁环：圈内盾冲应失败');

  const ringSlide = createSkillCaster('ring');
  const trappedRing = createBallBody({
    x: 10.2,
    y: 6,
    color: 0x4f9bff,
    team: 'blue',
    facingX: 1,
    hero: 'ring',
  });
  fire(ringSlide, trappedRing, 3, [trapRed, trappedRing]);
  assert(Math.abs(ringSlide.getCds()[2] - RING_TRAP.punishCd) < 0.08, '磁环：圈内粘壁应失败');
  assert(!ringSlide.isDisplacing(), '磁环：圈内粘壁不应进入滑墙');

  const outside = createBallBody({
    x: 16,
    y: 6,
    color: 0x3d7cf0,
    team: 'blue',
    facingX: -1,
    hero: 'hook',
  });
  const outsideHook = createSkillCaster('hook');
  fire(outsideHook, outside, 1, [trapRed, outside], { aimX: -1, aimY: 0 });
  assert(outsideHook.getWindup()?.slot === 1, '磁环：圈外仍可放位移技');

  const allyHook = createSkillCaster('hook');
  const ally = createBallBody({
    x: 10.3,
    y: 6.2,
    color: 0xc43d3d,
    team: 'red',
    facingX: 1,
    hero: 'hook',
  });
  fire(allyHook, ally, 4, [trapRed, ally, trapBlue]);
  assert(allyHook.getCds()[3] > 10, '磁环：友军在圈内仍可放蓄势');

  resetTrapZones();
  const [cageRed, cageBlue] = redBlue(10, 6, 12.2, 6);
  cageBlue.facingX = 1;
  const cageCaster = createSkillCaster('ring');
  fire(cageCaster, cageRed, 4, [cageRed, cageBlue], { pointerX: cageBlue.x, pointerY: cageBlue.y, hasPointer: true });
  advance(cageCaster, cageRed, [cageRed, cageBlue], RING_TRAP.windup + 0.05);
  const cage = listTrapZones()[0];
  assert(!!cage && isInEnemyTrap(cageBlue), '磁环：关死测应有困圈且敌在圈内');
  const hpBeforeRim = cageBlue.hp;
  cageRed.x = 2;
  cageRed.y = 2;
  cageRed.vx = 0;
  cageRed.vy = 0;
  cageBlue.x = cage.x + 0.2;
  cageBlue.y = cage.y;
  cageBlue.vx = 8;
  cageBlue.vy = 0;
  cageBlue.allowOverCap = false;
  advance(cageCaster, cageRed, [cageRed, cageBlue], 0.5);
  assert(Math.hypot(cageBlue.x - cage.x, cageBlue.y - cage.y) <= RING_TRAP.radius + 0.06, '磁环：圈内敌应被物理关死夹在边缘');
  assert(cageBlue.hp <= hpBeforeRim - RING_TRAP.rimShockDamage + 1e-5, '磁环：敌骑冲撞困圈边缘应受电磁反震伤');
  assert(isInEnemyTrap(cageBlue), '磁环：夹边后敌仍算在困圈内');

  // 基础囚环不免费弹射友军/开撞窗；4B「磁能跳板环」解锁友军穿环弹射加速 + 主动撞窗
  resetTrapZones();
  const [baseAllyRed] = redBlue(10, 6, 16, 6);
  const baseAllyCage = createBallBody({
    x: 18,
    y: 6,
    color: 0xc43d3d,
    team: 'red',
    facingX: 1,
    hero: 'hook',
  });
  const baseAllyTrap = createSkillCaster('ring');
  fire(baseAllyTrap, baseAllyRed, 4, [baseAllyRed, baseAllyCage]);
  advance(baseAllyTrap, baseAllyRed, [baseAllyRed, baseAllyCage], RING_TRAP.windup + 0.05);
  const baseAllyZone = listTrapZones()[0];
  assert(!!baseAllyZone, '磁环：基础友军穿环对照应有困圈');
  baseAllyRed.x = 2;
  baseAllyRed.y = 2;
  baseAllyCage.x = baseAllyZone.x + 0.2;
  baseAllyCage.y = baseAllyZone.y;
  baseAllyCage.vx = 4;
  baseAllyCage.vy = 0;
  advance(baseAllyTrap, baseAllyRed, [baseAllyRed, baseAllyCage], 0.08);
  assert(baseAllyCage.activeRamRemain === 0, '磁环：基础囚环友军穿环不再免费赋予主动撞窗');

  resetTrapZones();
  const [allyCageRed, trappedBlue] = redBlue(10, 6, 10.6, 6);
  const allyCage = createBallBody({
    x: 18,
    y: 6,
    color: 0xc43d3d,
    team: 'red',
    facingX: 1,
    hero: 'hook',
  });
  const nearbyBlue = createBallBody({
    x: 10,
    y: 12.5,
    color: 0x3d7cf0,
    team: 'blue',
    facingX: -1,
    hero: 'hook',
  });
  const allyTrap = createSkillCaster('ring', { techs: withTech('ringTrap', 'b') });
  fire(allyTrap, allyCageRed, 4, [allyCageRed, allyCage, trappedBlue, nearbyBlue]);
  advance(allyTrap, allyCageRed, [allyCageRed, allyCage, trappedBlue, nearbyBlue], RING_TRAP.windup + 0.05);
  const allyZone = listTrapZones()[0];
  assert(!!allyZone, '磁环：4B 双极共鸣笼应落圈');
  allyCageRed.x = 2;
  allyCageRed.y = 2;
  allyCageRed.vx = 0;
  allyCageRed.vy = 0;
  allyCage.x = allyZone.x + 0.4;
  allyCage.y = allyZone.y - 1.3;
  allyCage.vx = 6.5;
  allyCage.vy = 0;
  trappedBlue.x = allyZone.x + allyZone.radius - 0.3;
  trappedBlue.y = allyZone.y + 0.8;
  trappedBlue.vx = 9;
  trappedBlue.vy = 0;
  nearbyBlue.x = allyZone.x;
  nearbyBlue.y = allyZone.y + 3.6;
  nearbyBlue.hp = MAX_HP;
  const nearYBefore = nearbyBlue.y;
  const nearHpBefore = nearbyBlue.hp;
  advance(allyTrap, allyCageRed, [allyCageRed, allyCage, trappedBlue, nearbyBlue], 0.14);
  assert(
    nearbyBlue.hp <= nearHpBefore - 18 + 1e-4 && nearbyBlue.y < nearYBefore - 0.5,
    '磁环：4B 双极共鸣笼内敌撞壁触电应向 3.8 格敌骑传导 18 伤并向笼心拉拢',
  );
  assert(allyCage.activeRamRemain === 0, '磁环：4B 不再附带同质友军弹板主动撞窗');
  advance(allyTrap, allyCageRed, [allyCageRed, allyCage, trappedBlue, nearbyBlue], 0.65);
  assert(allyCage.x > allyZone.x + RING_TRAP.radius + 0.3, '磁环：友军应能自由滑出困圈');

  resetTrapZones();
  const [inRed] = redBlue(10, 6, 16, 6);
  const inbound = createBallBody({
    x: 16,
    y: 6,
    color: 0x4f9bff,
    team: 'blue',
    vx: -8,
    facingX: -1,
    hero: 'hook',
  });
  const inTrap = createSkillCaster('ring');
  fire(inTrap, inRed, 4, [inRed, inbound]);
  advance(inTrap, inRed, [inRed, inbound], RING_TRAP.windup + 0.05);
  const inZone = listTrapZones()[0];
  assert(!!inZone, '磁环：外进圈测应有困圈');
  inRed.x = 2;
  inRed.y = 2;
  inRed.vx = 0;
  inRed.vy = 0;
  inbound.x = inZone.x + RING_TRAP.radius + 1.2;
  inbound.y = inZone.y;
  inbound.vx = -8;
  inbound.vy = 0;
  advance(inTrap, inRed, [inRed, inbound], 0.4);
  assert(isInEnemyTrap(inbound), '磁环：圈外敌应能滑进困圈');
  inbound.vx = 8;
  inbound.vy = 0;
  advance(inTrap, inRed, [inRed, inbound], 0.45);
  assert(Math.hypot(inbound.x - inZone.x, inbound.y - inZone.y) <= RING_TRAP.radius + 0.06, '磁环：滑进后敌不能再滑出');

  resetTrapZones();
  const [endRed, endBlue] = redBlue(10, 6, 12.2, 6);
  endBlue.facingX = 1;
  const endTrap = createSkillCaster('ring');
  fire(endTrap, endRed, 4, [endRed, endBlue], { pointerX: endBlue.x, pointerY: endBlue.y, hasPointer: true });
  advance(endTrap, endRed, [endRed, endBlue], RING_TRAP.windup + 0.05);
  assert(isInEnemyTrap(endBlue), '磁环：关死测应先出困圈');
  endRed.x = 2;
  endRed.y = 2;
  endRed.vx = 0;
  endRed.vy = 0;
  endBlue.vx = 0;
  endBlue.vy = 0;
  advance(endTrap, endRed, [endRed, endBlue], RING_TRAP.duration + 0.05);
  assert(!isInEnemyTrap(endBlue), '磁环：持续结束后困圈应消失');
  endBlue.x = 10.4;
  endBlue.y = 6;
  endBlue.vx = 8;
  endBlue.vy = 0;
  advance(endTrap, endRed, [endRed, endBlue], 0.5);
  assert(endBlue.x > 12.5, '磁环：圈结束后敌应能滑走');

  resetTrapZones();
  const hold = createSkillCaster('ring');
  const [holdRed, holdBlue] = redBlue(8, 6, 12, 6);
  hold.handleInput(holdRed, sample({ skillPress: 4 }), [holdRed, holdBlue]);
  assert(hold.getAimingSlot() === 4, '磁环：按下应进瞄');
  let holdLeft = 3;
  while (holdLeft > 1e-9) {
    const dt = Math.min(1 / 60, holdLeft);
    hold.tick(holdRed, dt, [holdRed, holdBlue]);
    holdLeft -= dt;
  }
  assert(hold.getAimingSlot() === 4, '磁环：瞄准可无限持有');
  assert(hold.getCds()[3] === 0 && holdBlue.hp === MAX_HP, '磁环：未释放不应出困圈');

  resetTrapZones();
  const hookKeep = createSkillCaster('hook');
  const [hookRed, hookBlue] = redBlue(8, 6, 13, 6);
  hookRed.hero = 'hook';
  fire(hookKeep, hookRed, 1, [hookRed, hookBlue]);
  advance(hookKeep, hookRed, [hookRed, hookBlue], HOOK_PULL.windup + 0.03);
  assert(Math.abs(hookBlue.hp - (MAX_HP - HOOK_PULL.damage)) < 1e-6, '磁环：钩刺 kit 不应被拆坏');
  assert(Math.hypot(hookRed.vx, hookRed.vy) + 1e-6 >= FLOOR_SPEED - 0.2, '磁环：钩刺勾飞仍可动');

  resetTrapZones();
  const [bodyFieldRed, bodyFieldBlue] = redBlue(10, 6, 12.6, 6);
  const bodyField = createSkillCaster('ring');
  fire(bodyField, bodyFieldRed, 1, [bodyFieldRed, bodyFieldBlue]);
  tickPinned(bodyField, bodyFieldRed, [bodyFieldRed, bodyFieldBlue], 0.5);
  assert(bodyFieldBlue.hp < MAX_HP - 4, '磁环：2× 马身贴身外圈（2.6 格）敌人应稳定吃满辉环灼烧');

  const earlySlide = createSkillCaster('ring');
  const earlySlideBall = createBallBody({
    x: BALL_RADIUS + 0.5,
    y: 6,
    color: 0xe24a4a,
    team: 'red',
    vx: -6,
    facingX: -1,
    hero: 'ring',
  });
  fire(earlySlide, earlySlideBall, 3, [earlySlideBall]);
  advance(earlySlide, earlySlideBall, [earlySlideBall], 0.4);
  assert(earlySlideBall.slideWalls, '磁环：0.4s 时仍在滑墙');
  earlySlide.handleInput(earlySlideBall, sample({ skillPress: 3, aimX: 1, aimY: 0 }), [earlySlideBall]);
  assert(!earlySlideBall.slideWalls && !earlySlide.isDisplacing(), '磁环：二段按 3 应立即结束滑墙');
  assert(Math.abs(earlySlideBall.vx - RING_SLIDE.wallPopSpeed) < 0.45, '磁环：贴墙超导后二段按 3 应按 14.2 速强弹');
  assert(earlySlideBall.activeRamRemain > ACTIVE_RAM_WINDOW - 0.05, '磁环：二段提前弹出也应开主动撞窗');

  resetTrapZones();
}
