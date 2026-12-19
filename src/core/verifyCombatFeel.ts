import { Graphics } from 'pixi.js';
import { createBattleCamera } from '../render/battleCamera';
import { COMBAT_FEEL, createCombatFeel } from '../render/combatFeel';
import { createImpactOverlay } from '../render/impactOverlay';
import { fitWorldToBox, logicalToScreen } from '../render/worldTransform';
import { createBallBody } from './ballBody';
import { MAP_HEIGHT, MAP_WIDTH } from './constants';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`verifyCombatFeel: ${message}`);
  }
}

/**
 * 视听打击感反馈自检：
 * 1) 玩家中心空间过滤：大地图 12 格外远端 AI 互斗/击破绝不顿帧、不震屏、不推镜头，仅保留单位受击闪白；
 * 2) 5 档分级顿帧 + 必杀镜头微推 + 玩家受重创绯红边缘脉冲；
 * 3) 玩家击破终结：先 72ms 瞬顿 → 接续 160ms 微慢放尾韵 → 弹簧平滑归零；
 * 4) BattleCamera 瞬时中心微推（zoomPunch=0 严格锁死 1:1，zoomPunch>0 中心坐标零偏移）与 ImpactOverlay 零开销隐藏。
 */
export function verifyCombatFeel(): void {
  const feel = createCombatFeel();
  const player = createBallBody({ x: 10, y: 10, color: 0xe24a4a, team: 'red', hero: 'hook' });
  const nearBotA = createBallBody({ x: 15, y: 10, color: 0x3b82f6, team: 'blue', hero: 'quake' });
  const nearBotB = createBallBody({ x: 16, y: 10, color: 0xf59e0b, team: 'gold', hero: 'gale' });
  const farBotA = createBallBody({ x: 38, y: 10, color: 0x10b981, team: 'jade', hero: 'prism' });
  const farBotB = createBallBody({ x: 39, y: 10, color: 0xa855f7, team: 'purple', hero: 'mirror' });
  const allBalls = [player, nearBotA, nearBotB, farBotA, farBotB];

  // 1) 远端 AI 拼枪破势 + 击破：玩家完全不顿帧、不震屏、不推镜头、不闪屏
  feel.onCombatFrame(
    [
      {
        victimId: farBotB.id,
        sourceId: farBotA.id,
        victimLabel: '紫1',
        sourceLabel: '绿1',
        damage: 34,
        knockback: 5,
        relSpeed: 9,
        threshold: 2,
        hitKind: 'basic',
        joustResult: 'win',
        activeRamCrit: true,
      },
    ],
    [
      {
        victimId: farBotB.id,
        victimLabel: '紫1',
        x: farBotB.x,
        y: farBotB.y,
        sourceId: farBotA.id,
        sourceLabel: '绿1',
        bountyShutdown: true,
        killerStreak: 3,
      },
    ],
    allBalls,
    { playerId: player.id, listenerPos: { x: player.x, y: player.y }, allowKoSlowMo: true },
  );
  assert(feel.hurtFlashOf(farBotB.id) > 0.5, '远端单位受击闪白应正常记录以便滚动视野时可见');
  const farTick = feel.tick(0.016);
  assert(
    !farTick.hitstopActive &&
      !farTick.slowMoActive &&
      Math.abs(farTick.simDt - 0.016) < 1e-6 &&
      farTick.shakeX === 0 &&
      farTick.shakeY === 0 &&
      farTick.zoomPunch === 0 &&
      farTick.flashAlpha === 0,
    '远端 28 格外 AI 互斗/击破绝不应触发玩家顿帧、震屏或闪光',
  );

  // 2) 近距非玩家交锋：给轻度环境震屏，但绝不冻结玩家操作（不顿帧）
  feel.onCombatFrame(
    [
      {
        victimId: nearBotB.id,
        sourceId: nearBotA.id,
        victimLabel: '金1',
        sourceLabel: '蓝1',
        damage: 28,
        knockback: 4,
        relSpeed: 8,
        threshold: 2,
        hitKind: 'basic',
        activeRamCrit: true,
      },
    ],
    [],
    allBalls,
    { playerId: player.id, listenerPos: { x: player.x, y: player.y } },
  );
  const nearTick = feel.tick(0.016);
  assert(
    !nearTick.hitstopActive &&
      Math.hypot(nearTick.shakeX, nearTick.shakeY) > 0.02 &&
      nearTick.zoomPunch === 0,
    '近距非玩家重击应产生轻微氛围震屏但不冻结玩家操作',
  );

  // 3) 玩家受重创：触发绯红屏边受击脉动
  feel.clear();
  feel.onCombatFrame(
    [
      {
        victimId: player.id,
        sourceId: nearBotA.id,
        victimLabel: '红1',
        sourceLabel: '蓝1',
        damage: 26,
        knockback: 4,
        relSpeed: 7,
        threshold: 2,
        hitKind: 'basic',
      },
    ],
    [],
    allBalls,
    { playerId: player.id, listenerPos: { x: player.x, y: player.y } },
  );
  const hurtTick = feel.tick(0.016);
  assert(
    hurtTick.hitstopActive && hurtTick.damageVignetteAlpha > 0.12 && hurtTick.zoomPunch > 0.01,
    '玩家承受高额重击应触发受创绯红边缘脉冲与顿帧',
  );

  // 4) 必杀启动与远端必杀空间过滤
  feel.clear();
  feel.onUltCast({ isPlayer: false, pos: { x: 40, y: 10 }, listenerPos: { x: 10, y: 10 }, color: 0x67e8f9 });
  const farUltTick = feel.tick(0.016);
  assert(
    !farUltTick.hitstopActive && farUltTick.zoomPunch === 0 && farUltTick.flashAlpha === 0,
    '远端 AI 放大招不应震动或闪动玩家画面',
  );

  feel.onUltCast({ isPlayer: true, pos: { x: 10, y: 10 }, listenerPos: { x: 10, y: 10 }, color: 0x67e8f9 });
  const ultTick = feel.tick(0.016);
  assert(
    ultTick.hitstopActive &&
      ultTick.simDt === 0 &&
      ultTick.zoomPunch >= 0.03 &&
      ultTick.flashAlpha >= 0.15 &&
      ultTick.flashColor === 0x67e8f9,
    '玩家释放必杀应触发 48ms 瞬顿、镜头微推与对应英雄色屏边光晕',
  );

  // 玩法高光脉冲冒烟
  for (const kind of ['parry', 'goal', 'bombExplode', 'jackpot', 'perfectStart'] as const) {
    feel.clear();
    feel.onImpactAccent(kind, true);
    const t = feel.tick(0.016);
    assert(t.zoomPunch > 0.01 && t.flashAlpha > 0.05, `玩法高光 ${kind} 应触发镜头微推与屏边闪光`);
  }

  // 5) 玩家击破终结：先 72ms 顿帧 → 再 160ms 微慢放尾韵 → 最终完全归零
  feel.clear();
  feel.onCombatFrame(
    [],
    [
      {
        victimId: nearBotA.id,
        victimLabel: '蓝1',
        x: nearBotA.x,
        y: nearBotA.y,
        sourceId: player.id,
        sourceLabel: '红1',
        bountyShutdown: true,
        killerStreak: 2,
      },
    ],
    allBalls,
    { playerId: player.id, listenerPos: { x: player.x, y: player.y }, allowKoSlowMo: true },
  );
  let sawHitstop = false;
  let sawSlowMo = false;
  let sawNormalAfter = false;
  for (let i = 0; i < 40; i += 1) {
    const t = feel.tick(0.02);
    if (t.hitstopActive && t.simDt === 0) {
      sawHitstop = true;
    } else if (t.slowMoActive && Math.abs(t.simDt - 0.02 * COMBAT_FEEL.koSlowMoScale) < 1e-5) {
      sawSlowMo = true;
    } else if (sawSlowMo && !t.hitstopActive && !t.slowMoActive) {
      sawNormalAfter = true;
    }
  }
  assert(sawHitstop && sawSlowMo && sawNormalAfter, '玩家击破终结应按 顿帧 → 微慢放尾韵 → 正常流速 完整衔接');
  const settled = feel.tick(0.02);
  assert(
    settled.zoomPunch === 0 &&
      settled.flashAlpha === 0 &&
      settled.damageVignetteAlpha === 0 &&
      settled.shakeX === 0 &&
      settled.shakeY === 0,
    '打击反馈弹簧应在 0.8s 内平滑收敛至绝对静止零偏移',
  );

  // 6) BattleCamera 中心微推缩放坐标零漂移与常规帧 1:1 严格锁定
  const baseTransform = fitWorldToBox(0, 0, 1280, 720, MAP_WIDTH, MAP_HEIGHT);
  const cam = createBattleCamera();
  const classicBase = cam.step({
    mode: 'arenaBrawl',
    player,
    balls: allBalls,
    baseTransform,
    dt: 0,
  });
  const classicPunch = cam.step({
    mode: 'arenaBrawl',
    player,
    balls: allBalls,
    baseTransform,
    dt: 0,
    zoomPunch: 0.04,
  });
  assert(Math.abs(classicBase.worldTransform.scale - baseTransform.scale) < 1e-9, '常规帧经典镜头 scale 必须 1:1 锁定');
  assert(
    Math.abs(classicPunch.worldTransform.scale - baseTransform.scale * 1.04) < 1e-6,
    'zoomPunch=0.04 时镜头应瞬时放大 1.04×',
  );
  const c0 = logicalToScreen(classicBase.camX, classicBase.camY, classicBase.worldTransform);
  const c1 = logicalToScreen(classicPunch.camX, classicPunch.camY, classicPunch.worldTransform);
  assert(Math.hypot(c1.x - c0.x, c1.y - c0.y) < 1e-4, '经典模式镜头微推应严格锚定视口中心，无任何偏移漂移');

  cam.reset({ x: 40, y: 20 });
  player.x = 40;
  player.y = 20;
  player.vx = 0;
  player.vy = 0;
  const largeBase = cam.step({ mode: 'ironRoyale', player, balls: allBalls, baseTransform, dt: 0 });
  const largePunch = cam.step({
    mode: 'ironRoyale',
    player,
    balls: allBalls,
    baseTransform,
    dt: 0,
    zoomPunch: 0.035,
  });
  const lc0 = logicalToScreen(largeBase.camX, largeBase.camY, largeBase.worldTransform);
  const lc1 = logicalToScreen(largePunch.camX, largePunch.camY, largePunch.worldTransform);
  assert(Math.hypot(lc1.x - lc0.x, lc1.y - lc0.y) < 1e-4, '大地图镜头微推应严格锚定当前焦点中心，无任何偏移漂移');

  // 7) 屏边反馈层 ImpactOverlay 按需绘制与零开销自动隐藏
  const overlay = createImpactOverlay();
  assert(overlay.root.visible === false && overlay.root.eventMode === 'none', 'ImpactOverlay 初始应隐藏且不拦截输入');
  overlay.sync(1280, 720, 0.18, 0xffe074, 0.24);
  const gfx = overlay.root.children[0] as Graphics;
  assert(overlay.root.visible === true && gfx.context.instructions.length > 0, 'ImpactOverlay 激活态应真实绘制屏边冲击框');
  overlay.sync(1280, 720, 0, 0xffe074, 0);
  assert(overlay.root.visible === false, 'ImpactOverlay 衰减归零后应自动隐藏零重绘');
}
