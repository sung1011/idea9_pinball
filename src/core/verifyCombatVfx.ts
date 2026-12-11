import { Graphics } from 'pixi.js';
import { applyBurn, createBallBody, tickBurn } from './ballBody';
import { applyCollisionCombat, resolveHitAttackKind } from './collisionDamage';
import { BALL_RADIUS, FLOOR_SPEED } from './constants';
import { applySkillDamage } from './skillHits';
import { HERO_IDS } from '../heroes/heroIds';
import { createBallView, FINE_TUNE_RING } from '../render/ballView';
import {
  BASIC_HIT_PALETTE,
  COMBAT_HIT_FX,
  createCombatHitFxView,
  skillHitPalette,
} from '../render/combatHitFx';
import { createHoofDustView, HOOF_DUST } from '../render/hoofDust';
import { createKnockoutSpectacleView } from '../render/knockoutSpectacleView';
import { evaluateSpeedFx } from '../render/speedFx';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

function asColorNum(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value >>> 0;
  }
  if (value && typeof value === 'object' && 'toNumber' in value) {
    const toNumber = (value as { toNumber?: unknown }).toNumber;
    if (typeof toNumber === 'function') {
      const n = (toNumber as () => number).call(value);
      if (typeof n === 'number' && Number.isFinite(n)) {
        return n >>> 0;
      }
    }
  }
  return null;
}

function drawnColors(g: Graphics): number[] {
  const out: number[] = [];
  for (const inst of g.context.instructions) {
    if (inst.action !== 'fill' && inst.action !== 'stroke') {
      continue;
    }
    const style = inst.data?.style as { color?: unknown } | undefined;
    const n = asColorNum(style?.color);
    if (n !== null) {
      out.push(n);
    }
  }
  return out;
}

/** 普攻/技能差异化受击特效 + 奔跑多档速度感特效 + 立体马蹄扬尘自检。 */
export function verifyCombatVfx(): void {
  // 1. 普攻 vs 技能 CollisionHit 分类核对
  const attacker = createBallBody({
    x: 8,
    y: 8,
    vx: 7,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    team: 'red',
    hero: 'hook',
  });
  const victim = createBallBody({
    x: 8 + BALL_RADIUS * 1.95,
    y: 8,
    vx: -3,
    vy: 0,
    facingX: -1,
    facingY: 0,
    color: 0x3d7cf0,
    team: 'blue',
    hero: 'ring',
  });
  const basicHits = applyCollisionCombat(attacker, victim, 1, 0, 10);
  const spearHit = basicHits.find((h) => h.sourceId === attacker.id && h.victimId === victim.id);
  assert(!!spearHit && spearHit.hitKind === 'basic', '受击特效：枪尖普攻应标记为 basic');
  assert(resolveHitAttackKind(spearHit!) === 'basic', '受击特效：枪尖普攻分类应解析为 basic');

  const skillHit = applySkillDamage(victim, attacker, 16);
  assert(!!skillHit && skillHit.hitKind === 'skill', '受击特效：技能直伤应标记为 skill');
  assert(resolveHitAttackKind(skillHit!) === 'skill', '受击特效：技能直伤分类应解析为 skill');

  applyBurn(victim, 12, 1, attacker.id);
  const burnHit = tickBurn(victim, 0.25, attacker);
  assert(!!burnHit && burnHit.hitKind === 'skill', '受击特效：持续灼烧伤害也应标记为 skill');

  // 2. 普攻受击 vs 技能受击视觉绘制差异核对
  const hitView = createCombatHitFxView();
  const hitGfx = hitView.root.children[0] as Graphics;
  assert(hitGfx instanceof Graphics, '受击特效：应挂载 Graphics 绘制层');

  const hpBefore = victim.hp;
  hitView.spawnFromHits([spearHit!], [attacker, victim]);
  assert(victim.hp === hpBefore, '受击特效：生成特效不得改动单位血量');
  const basicCounts = hitView.liveCounts();
  assert(basicCounts.basic === 1 && basicCounts.skill === 0, '受击特效：普攻应仅激活 basic 冲击');
  assert(basicCounts.motes >= 6, '受击特效：普攻应飞溅锻铁火星与木盾碎屑');
  const basicColors = drawnColors(hitGfx);
  assert(
    basicColors.includes(BASIC_HIT_PALETTE.sparkAmber >>> 0) &&
      basicColors.includes(BASIC_HIT_PALETTE.splinterWood >>> 0),
    '受击特效：普攻应绘制赤铁火星与橡木碎屑色',
  );
  assert(!basicColors.includes(FINE_TUNE_RING.color >>> 0), '受击特效：普攻不得混入旧微调青');
  const basicBounds = hitGfx.getLocalBounds();
  // 攻击者从左向右刺入受击者左侧，普攻特效重心应偏在受击者圆心左侧
  const basicCenterX = basicBounds.x + basicBounds.width / 2;
  assert(basicCenterX < victim.x - 0.15, '受击特效：普攻受击应锚定在迎击侧护甲边缘，而非全身对称');

  hitView.clear();
  assert(hitView.liveCounts().basic === 0 && hitGfx.context.instructions.length === 0, '受击特效：clear 应清空');

  for (const hero of HERO_IDS) {
    attacker.hero = hero;
    const h = applySkillDamage(victim, attacker, 18);
    assert(!!h, `受击特效：${hero} 应能打出技能伤害`);
    victim.hp = victim.maxHp;
    hitView.clear();
    hitView.spawnFromHits([h!], [attacker, victim]);
    const counts = hitView.liveCounts();
    assert(counts.skill === 1 && counts.basic === 0, `受击特效：${hero} 技能应仅激活 skill 纹章冲击`);
    const pal = skillHitPalette(hero);
    const cols = drawnColors(hitGfx);
    assert(cols.includes(pal.primary >>> 0), `受击特效：${hero} 技能受击应绘制专属主色`);
    assert(!cols.includes(BASIC_HIT_PALETTE.splinterWood >>> 0), `受击特效：${hero} 技能受击不应混入普攻木屑`);
    assert(!cols.includes(FINE_TUNE_RING.color >>> 0), `受击特效：${hero} 技能受击不得含旧青色`);
    const sb = hitGfx.getLocalBounds();
    const skillCenterX = sb.x + sb.width / 2;
    assert(Math.abs(skillCenterX - victim.x) < 0.25, `受击特效：${hero} 技能受击应围绕受击者中心对称绽放`);
  }

  // 高频微小 DoT 节流验证
  hitView.clear();
  for (let i = 0; i < 10; i += 1) {
    hitView.spawnFromHits(
      [
        {
          victimId: victim.id,
          sourceId: attacker.id,
          victimLabel: victim.label,
          sourceLabel: attacker.label,
          damage: 0.25,
          knockback: 0,
          relSpeed: 0,
          threshold: 0,
          hitKind: 'skill',
        },
      ],
      [attacker, victim],
    );
  }
  assert(hitView.liveCounts().skill === 1, '受击特效：高频微小 DoT 应自动节流为单次符文脉冲');
  hitView.tick(COMBAT_HIT_FX.skillBurstLife + 0.3);
  assert(
    hitView.liveCounts().skill === 0 && hitView.liveCounts().motes === 0,
    '受击特效：寿命结束后应自动清理完毕',
  );

  // 3. 奔跑多档速度感特效核对
  const runner = createBallBody({
    x: 10,
    y: 10,
    vx: 0,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    team: 'red',
    hero: 'hook',
  });
  const runnerView = createBallView(runner);
  const fxLayer = runnerView.root.children[1] as Graphics;

  // 静止与保底慢滑保持净空
  runnerView.sync(runner, { runDt: 0.016 });
  assert(fxLayer.context.instructions.length === 0, '速度特效：静止时底层 fx 应净空');
  runner.vx = FLOOR_SPEED;
  runnerView.sync(runner, { runDt: 0.016 });
  assert(fxLayer.context.instructions.length === 0, '速度特效：保底巡航慢滑时 fx 应保持清爽');

  // 中速奔跑渐显破风丝线，未达冲锋弓浪门槛
  runner.vx = 5.8;
  const midMetrics = evaluateSpeedFx(runner, false);
  assert(midMetrics.active && midMetrics.windFactor > 0.3 && !midMetrics.showBowWave, '速度特效：中速出破风线不出前弓气浪');
  runner.x += 0.25;
  runnerView.sync(runner, { runDt: 0.03 });
  const midInst = fxLayer.context.instructions.length;
  assert(midInst > 0, '速度特效：中高速奔跑应在 fx 层绘出破风流线');

  // 超速冲刺开启前弓破风气浪弧 + 尾流残影
  runner.vx = 12.5;
  const fastMetrics = evaluateSpeedFx(runner, false);
  assert(fastMetrics.showBowWave && fastMetrics.overFactor > 0.4, '速度特效：高速正向冲刺应开启前胸破风弓浪');
  for (let i = 0; i < 4; i += 1) {
    runner.x += 0.35;
    runnerView.sync(runner, { runDt: 0.02 });
  }
  const fastInst = fxLayer.context.instructions.length;
  assert(fastInst > midInst, '速度特效：超速冲锋的流线、弓浪与残影层次应丰富于中速');
  assert(!drawnColors(fxLayer).includes(FINE_TUNE_RING.color >>> 0), '速度特效：不得含旧微调青');

  // 倒退被击飞只拖破风线、不开前胸冲锋弓浪
  runner.facingX = 1;
  runner.facingY = 0;
  runner.vx = -10;
  runner.vy = 0;
  const knockMetrics = evaluateSpeedFx(runner, false);
  assert(knockMetrics.active && !knockMetrics.showBowWave, '速度特效：被击退倒滑不应开启前胸冲锋气浪');

  // 瞬移断尾与阵亡清空
  runner.x += 8;
  runner.vx = 0;
  runnerView.sync(runner, { runDt: 0.016 });
  assert(fxLayer.context.instructions.length === 0, '速度特效：瞬移且停下后不得残留跨图长线');

  // 4. 升级版马蹄扬尘材质层次核对
  const dustView = createHoofDustView();
  const dustGfx = dustView.root.children[0] as Graphics;
  const horse = createBallBody({
    x: 12,
    y: 10,
    vx: -8,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    team: 'red',
  });
  horse.frictionMul = 10;
  for (let i = 0; i < 6; i += 1) {
    dustView.sync([horse], 0.04);
  }
  const dustCols = drawnColors(dustGfx);
  assert(dustCols.includes(HOOF_DUST.shadowColor >>> 0), '马蹄扬尘：应绘制暗土体积底影与急刹犁痕');
  assert(dustCols.includes(HOOF_DUST.highlightColor >>> 0), '马蹄扬尘：应绘制受光暖沙亮冠');
  assert(
    dustCols.includes(HOOF_DUST.clodColors[0] >>> 0) || dustCols.includes(HOOF_DUST.clodColors[1] >>> 0),
    '马蹄扬尘：应伴生刨飞的泥粒或比武场碎草屑',
  );
  dustView.clear();

  // 5. 胜败双侧击破演出核对（败者落马+空鞍惊马+裂盾断矛战旗+铁蹄踏碎 / 胜者战意飞星归身+枪尖十字金芒+脚下凯旋金环）
  const koSpec = createKnockoutSpectacleView();
  const koUnderGfx = koSpec.under.children[0] as Graphics;
  const koOverGfx = koSpec.over.children[0] as Graphics;
  assert(
    koUnderGfx instanceof Graphics && koOverGfx instanceof Graphics,
    '击破演出：under 与 over 层均应挂载 Graphics',
  );

  const redKiller = createBallBody({
    x: 8,
    y: 8,
    vx: 6,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0xe24a4a,
    team: 'red',
    hero: 'hook',
  });
  const blueFallen = createBallBody({
    x: 10,
    y: 8,
    vx: 0,
    vy: 0,
    facingX: -1,
    facingY: 0,
    color: 0x3d7cf0,
    team: 'blue',
    hero: 'ring',
  });
  blueFallen.inPlay = false;

  const tags1 = koSpec.spawnFromKnockouts(
    [
      {
        victimId: blueFallen.id,
        victimLabel: blueFallen.label,
        victimTeam: 'blue',
        sourceId: redKiller.id,
        sourceLabel: redKiller.label,
        sourceTeam: 'red',
        x: 10,
        y: 8,
        bountyShutdown: false,
        killerStreak: 1,
      },
    ],
    [redKiller, blueFallen],
    { [blueFallen.id]: 8 },
  );
  assert(tags1.length === 0, '击破演出：首破单杀不额外刷连破飘字');
  const st0 = koSpec.stats();
  assert(
    st0.flyingRiders === 1 &&
      st0.fleeingHorses === 1 &&
      st0.relics === 1 &&
      st0.soulStars === 1 &&
      st0.triumphs === 0,
    '击破演出：骑士被击破瞬间应同时生成挑飞落马、空鞍惊马、断矛战旗与战意飞星',
  );
  assert(
    koUnderGfx.context.instructions.length > 0 && koOverGfx.context.instructions.length > 0,
    '击破演出：地面层与空中层均应产出绘制指令',
  );

  // 0.30s 后战意飞星归身触达击杀者，点亮枪尖十字金芒与脚下凯旋金环
  koSpec.tick([redKiller, blueFallen], { [blueFallen.id]: 7.7 }, 0.3);
  const stArrive = koSpec.stats();
  assert(
    stArrive.soulStars === 0 && stArrive.triumphs === 1,
    '击破演出：战意飞星飞抵胜者后应激活枪尖十字金芒与脚下凯旋金环',
  );

  // 再推进 0.35s（总 0.65s），挑飞骑士与逃马退场，裂盾断矛战旗遗迹稳插地面
  koSpec.tick([redKiller, blueFallen], { [blueFallen.id]: 7.35 }, 0.35);
  const stPlanted = koSpec.stats();
  assert(
    stPlanted.flyingRiders === 0 && stPlanted.fleeingHorses === 0 && stPlanted.relics === 1,
    '击破演出：落马与惊马结束后，裂盾断矛战旗遗迹应留在地面层直至复活',
  );

  // 友军高速策马经过战旗遗迹不得误踏碎；敌军低速慢走经过也不踏碎
  const blueAlly = createBallBody({
    x: 10.6,
    y: 8,
    vx: 8,
    vy: 0,
    facingX: 1,
    facingY: 0,
    color: 0x3d7cf0,
    team: 'blue',
    hero: 'well',
  });
  for (let i = 0; i < 6; i += 1) {
    blueAlly.x += blueAlly.vx * 0.04;
    koSpec.tick([redKiller, blueFallen, blueAlly], { [blueFallen.id]: 7.0 }, 0.04);
  }
  assert(koSpec.stats().relics === 1, '击破演出：同阵营友骑经过不得踏碎己方遗落战旗');

  redKiller.x = 10.6;
  redKiller.y = 8;
  redKiller.vx = 2.2;
  redKiller.vy = 0;
  for (let i = 0; i < 12; i += 1) {
    redKiller.x += redKiller.vx * 0.05;
    koSpec.tick([redKiller, blueFallen], { [blueFallen.id]: 6.4 }, 0.05);
  }
  assert(koSpec.stats().relics === 1, '击破演出：敌骑低速慢滑经过不应触发铁蹄踏碎');

  // 敌骑高速冲刺掠过遗迹：触发「铁蹄踏碎」木屑布片迸溅，且零物理阻挡（不改 vx/vy）
  redKiller.x = 10.6;
  redKiller.y = 8;
  redKiller.vx = 8.4;
  redKiller.vy = 0;
  for (let i = 0; i < 7; i += 1) {
    redKiller.x += redKiller.vx * 0.04;
    koSpec.tick([redKiller, blueFallen], { [blueFallen.id]: 6.0 }, 0.04);
    assert(
      redKiller.vx === 8.4 && redKiller.vy === 0,
      '击破演出：铁蹄踏碎遗迹不得改变存活战马的物理速度',
    );
  }
  const stTrampled = koSpec.stats();
  assert(
    stTrampled.relics === 0 && stTrampled.trampledShards > 0,
    '击破演出：敌骑高速冲过战旗遗迹应将其踏碎为木屑与残旗碎布',
  );

  // 复活消散验证：阵亡骑士重新登场后，地面战旗遗迹应平滑渐隐移除
  koSpec.clear();
  blueFallen.inPlay = false;
  koSpec.spawnFromKnockouts(
    [
      {
        victimId: blueFallen.id,
        victimLabel: blueFallen.label,
        victimTeam: 'blue',
        sourceId: redKiller.id,
        sourceLabel: redKiller.label,
        sourceTeam: 'red',
        x: 10,
        y: 8,
        bountyShutdown: false,
        killerStreak: 2,
      },
    ],
    [redKiller, blueFallen],
    { [blueFallen.id]: 8 },
  );
  assert(koSpec.stats().soulStars === 2, '击破演出：二连破应飞出 2 道战意飞星流光');
  koSpec.tick([redKiller, blueFallen], { [blueFallen.id]: 7.4 }, 0.6);
  assert(koSpec.stats().relics === 1, '击破演出：复活前战旗遗迹应持续存在');
  blueFallen.inPlay = true;
  koSpec.tick([redKiller, blueFallen], {}, 0.1);
  koSpec.tick([redKiller, blueFallen], {}, 0.45);
  assert(koSpec.stats().relics === 0, '击破演出：骑士复活归阵后旧战旗遗迹应自动消散清理');

  // 三连破 + 终结悬赏高档升温飘字 + 熔岩火坑吞没与 PvE 步卒降噪过滤验证
  koSpec.clear();
  blueFallen.inPlay = false;
  const tags3 = koSpec.spawnFromKnockouts(
    [
      {
        victimId: blueFallen.id,
        victimLabel: blueFallen.label,
        victimTeam: 'blue',
        sourceId: redKiller.id,
        sourceLabel: redKiller.label,
        sourceTeam: 'red',
        x: 9.5,
        y: 8,
        killerStreak: 3,
        bountyShutdown: true,
        pitKill: true,
      },
    ],
    [redKiller, blueFallen],
    { [blueFallen.id]: 3 },
  );
  assert(
    tags3.length === 1 && tags3[0].text.includes('终结扬威'),
    '击破演出：终结敌方连杀应弹出终结扬威高光战报签',
  );
  const stPit = koSpec.stats();
  assert(
    stPit.flyingRiders === 1 &&
      stPit.fleeingHorses === 0 &&
      stPit.relics === 0 &&
      stPit.soulStars === 3,
    '击破演出：熔岩火坑处决不应在岩浆内插战旗或跑出惊马，且三档高光应飞出 3 道战意飞星',
  );

  koSpec.clear();
  const minionTags = koSpec.spawnFromKnockouts(
    [
      {
        victimId: 9991,
        victimLabel: '步卒',
        victimTeam: 'blue',
        victimPveRole: 'minion',
        sourceId: redKiller.id,
        sourceLabel: redKiller.label,
        sourceTeam: 'red',
        x: 11,
        y: 8,
        bountyShutdown: false,
        killerStreak: 4,
      },
      {
        victimId: 9992,
        victimLabel: '火药桶',
        victimTeam: 'blue',
        victimPveRole: 'barrel',
        sourceId: redKiller.id,
        sourceLabel: redKiller.label,
        sourceTeam: 'red',
        x: 11.5,
        y: 8,
        bountyShutdown: false,
        killerStreak: 4,
      },
    ],
    [redKiller],
  );
  const stMinion = koSpec.stats();
  assert(
    minionTags.length === 0 &&
      stMinion.flyingRiders === 1 &&
      stMinion.fleeingHorses === 0 &&
      stMinion.relics === 0 &&
      stMinion.soulStars === 0 &&
      stMinion.triumphs === 1,
    '击破演出：PvE 普通步卒仅播放短击飞与枪尖微闪，靶物不落马、不留战旗遗迹防刷屏',
  );
  koSpec.clear();
}
