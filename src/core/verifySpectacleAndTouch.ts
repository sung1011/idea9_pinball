import { Graphics } from 'pixi.js';
import { HERO_IDS } from '../heroes/heroIds';
import { AIM_STICK_FLOAT_BOTTOM_GUARD_PX, computeFloatingLeashAnchor } from '../input/aimStick';
import { applyMobileAimAssist } from '../input/mobileAimAssist';
import { shouldAllowNativeTouchMove } from '../input/touchPad';
import type { ActionSample } from '../input/actionTypes';
import { createAimPreview } from '../render/aimPreview';
import { BATTLE_SCARS, createBattleScarsView } from '../render/battleScars';
import { createUltCutinBanner, ULT_CUTIN_SPATIAL_CUTOFF_GRID, ULT_CUTIN_STYLES } from '../ui/ultCutinBanner';
import { createBallBody } from './ballBody';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`verifySpectacleAndTouch: ${message}`);
  }
}

/**
 * 大招轻演出（10 英雄斜切名牌）、地表持久化轻战痕与移动端手感精修全链路自检：
 * 1) 10 英雄必杀斜切名牌：全英雄配色与战吼齐全、玩家左侧/近距敌骑右侧分轨展示、14 格外远端 AI 空间过滤、到期自动淡出清零；
 * 2) 地表战痕环池：枪尖犁痕/必杀地裂/击破灼环/撞墙碎裂正常绘制，超上限有界覆盖不溢出，到期淡隐自动零重绘隐藏；
 * 3) 移动端触屏软磁吸：仅触屏技能滑拖/瞄准态温和吸附 ±17° 内敌骑并保留提前量，PC 鼠标与自由骑行 100% 原样透传不改向；
 * 4) 浮动摇杆动态随行牵引：超距拉动底座轻随并严守底部安全留白，急停反打 180° 无需长距回拉；
 * 5) 手机端滚动条与下拉框放行：骑士名册滚动列表、横滚轨道、原生 <select>/<input range> 必须允许原生 touchmove，画布与战场触控区继续拦滚。
 */
export function verifySpectacleAndTouch(): void {
  // 1) 10 英雄必杀斜切名牌
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px';
  document.body.appendChild(host);
  const cutin = createUltCutinBanner(host);
  try {
    assert(Object.keys(ULT_CUTIN_STYLES).length === 10, '必杀名牌应覆盖全部 10 位骑士专属样式');
    for (const hero of HERO_IDS) {
      const ok = cutin.trigger({ hero, isPlayer: true });
      assert(ok && cutin.isActive(), `必杀名牌：玩家 ${hero} 必杀应成功激活左侧斜切名牌`);
    }
    const leftCard = host.querySelector<HTMLElement>('[data-ult-cutin-side="left"]');
    const rightCard = host.querySelector<HTMLElement>('[data-ult-cutin-side="right"]');
    assert(!!leftCard && !leftCard.hidden && leftCard.classList.contains('isOn'), '玩家必杀名牌应处于激活可见态');

    // 远端 20 格外敌方 AI 放大招应被空间裁剪
    const farBlocked = cutin.trigger({
      hero: 'quake',
      isPlayer: false,
      pos: { x: 10 + ULT_CUTIN_SPATIAL_CUTOFF_GRID + 6, y: 10 },
      listenerPos: { x: 10, y: 10 },
    });
    assert(!farBlocked && rightCard?.hidden === true, '远端 14 格外 AI 放大招不应弹名牌刷屏');

    // 近距敌骑大招应激活右侧名牌，与左侧玩家名牌并行不互相覆盖
    const nearEnemy = cutin.trigger({
      hero: 'prism',
      isPlayer: false,
      pos: { x: 18, y: 10 },
      listenerPos: { x: 10, y: 10 },
    });
    assert(nearEnemy && cutin.activeCount() === 2 && !rightCard!.hidden, '近距敌骑放大招应在右侧同步弹出名牌');

    // 推进 1.5s 后两侧名牌全部自动退场归零
    for (let i = 0; i < 40; i += 1) {
      cutin.tick(0.04);
    }
    assert(!cutin.isActive() && leftCard!.hidden && rightCard!.hidden, '必杀名牌到期后应自动隐藏零残留');
  } finally {
    cutin.dispose();
    host.remove();
  }

  // 2) 地表持久化轻战痕环池
  const scars = createBattleScarsView();
  const scarGfx = scars.root.children[0] as Graphics;
  const p = createBallBody({ x: 10, y: 10, color: 0xe24a4a, team: 'red', hero: 'hook' });
  const foe = createBallBody({ x: 14, y: 10, color: 0x3b82f6, team: 'blue', hero: 'quake' });
  scars.spawnFromHits(
    [
      {
        victimId: foe.id,
        sourceId: p.id,
        victimLabel: '蓝1',
        sourceLabel: '红1',
        damage: 28,
        knockback: 4,
        relSpeed: 8,
        threshold: 2,
        hitKind: 'basic',
        joustResult: 'win',
      },
    ],
    [p, foe],
  );
  scars.spawnUltCrater(10, 10, 'prism');
  scars.spawnFromKnockouts([
    {
      victimId: foe.id,
      victimLabel: '蓝1',
      sourceId: p.id,
      sourceLabel: '红1',
      x: 14,
      y: 10,
      bountyShutdown: false,
      killerStreak: 1,
      pitKill: true,
    },
  ]);
  scars.spawnWallDent(2, 10, 1, 0);
  scars.tick(0.05);
  assert(
    scars.liveCount() === 4 && scars.root.visible && scarGfx.context.instructions.length > 0,
    '地表战痕层应真实绘制犁痕、必杀裂坑、击破灼环与撞墙碎裂',
  );

  // 超容量灌入 60 条战痕，总数必须严格受限 <= maxScars（0 GC 有界环池）
  for (let i = 0; i < 60; i += 1) {
    scars.spawnWallDent(5 + (i % 10), 8 + (i % 5), 1, 0);
  }
  assert(scars.liveCount() <= BATTLE_SCARS.maxScars, '战痕池必须严格有界覆写，不无限增长');

  // 推进 13 秒后全部自然淡隐并隐藏层
  for (let i = 0; i < 280; i += 1) {
    scars.tick(0.05);
  }
  assert(scars.liveCount() === 0 && scars.root.visible === false, '战痕寿命到期后应彻底清零并隐藏零重绘');

  // 3) 移动端触屏软磁吸辅助（纯函数验证 + aimPreview 锁定框绘制）
  const me = createBallBody({ x: 10, y: 10, color: 0xe24a4a, team: 'red', hero: 'hook' });
  const target = createBallBody({ x: 18, y: 11.4, vx: 0, vy: 0, color: 0x3b82f6, team: 'blue', hero: 'gale' });
  const farTarget = createBallBody({ x: 18, y: 18, color: 0x3b82f6, team: 'blue', hero: 'ring' }); // 45° 偏离
  const baseTouchDrag: ActionSample = {
    aimX: 1,
    aimY: 0,
    hasAim: true,
    steerAim: true,
    skillPress: 0,
    confirmRelease: false,
    cancelAim: false,
    pointerX: 16,
    pointerY: 10,
    hasPointer: true,
    aimSource: 'skillDrag',
  };
  const assisted = applyMobileAimAssist(me, baseTouchDrag, 1, [me, target, farTarget]);
  assert(
    assisted.magnetTarget !== null &&
      assisted.magnetTarget !== undefined &&
      assisted.aimY > 0.05 &&
      assisted.aimY < 0.25,
    '触屏技能滑拖面对 ±17° 内的敌骑应温和磁吸纠偏并透出 magnetTarget',
  );

  // PC 鼠标输入绝不改向
  const mouseSample: ActionSample = { ...baseTouchDrag, aimSource: 'mouse' };
  const mouseOut = applyMobileAimAssist(me, mouseSample, 1, [me, target]);
  assert(
    mouseOut.aimX === 1 && mouseOut.aimY === 0 && !mouseOut.magnetTarget,
    'PC 鼠标瞄准绝不能受移动端磁吸修改',
  );

  // 摇杆自由骑行（未进技能预瞄）绝不改向
  const freeRideSample: ActionSample = { ...baseTouchDrag, aimSource: 'stick' };
  const freeRideOut = applyMobileAimAssist(me, freeRideSample, 0, [me, target]);
  assert(
    freeRideOut.aimX === 1 && freeRideOut.aimY === 0 && !freeRideOut.magnetTarget,
    '左手摇杆自由骑行转向绝不能被技能磁吸干扰',
  );

  // 超出 ±17° 锥角时自由脱锁
  const outOfCone = applyMobileAimAssist(me, baseTouchDrag, 1, [me, farTarget]);
  assert(
    outOfCone.aimX === 1 && outOfCone.aimY === 0 && !outOfCone.magnetTarget,
    '超出 ±17° 锥角应立即脱锁，保持纯手动方向',
  );

  // aimPreview 接收到 magnetTarget 时应绘制锁定框
  const preview = createAimPreview();
  preview.sync(me, 1, assisted);
  assert(preview.root.context.instructions.length > 0, 'aimPreview 在磁吸锁定态应绘制目标锁定菱框');

  // 4) 半浮动摇杆动态随行牵引与底部安全留白钳制
  const radius = 52;
  const hostBottom = 450;
  const bounds = {
    minCx: radius + 16,
    maxCx: 260,
    minCy: radius + 56,
    maxCy: hostBottom - radius - AIM_STICK_FLOAT_BOTTOM_GUARD_PX,
  };
  const inside = computeFloatingLeashAnchor(140, 260, 110, 260, radius, bounds);
  assert(!inside.moved && inside.cx === 110, '摇杆未拉出牵引倍率时底座锚点不应移动');

  const pulledRight = computeFloatingLeashAnchor(240, 260, 110, 260, radius, bounds);
  assert(pulledRight.moved && pulledRight.cx > 150 && pulledRight.cx <= bounds.maxCx, '摇杆超距右拉时底座应轻随右移');

  const pulledBottom = computeFloatingLeashAnchor(120, 445, 120, 260, radius, bounds);
  assert(
    hostBottom - (pulledBottom.cy + radius) >= AIM_STICK_FLOAT_BOTTOM_GUARD_PX - 0.1,
    '摇杆向下超距牵引仍必须严守底部安全留白，杜绝拖出屏幕',
  );

  // 5) 移动端滚动条与下拉框放行校验（防止全局 touchmove 或根级 touch-action 锁死骑士名册与下拉框）
  const scrollHost = document.createElement('div');
  scrollHost.style.cssText = 'position:fixed;left:0;top:0;width:360px;height:360px';
  document.body.appendChild(scrollHost);
  try {
    const vList = document.createElement('div');
    vList.className = 'armoryRosterList';
    vList.style.cssText = 'width:180px;height:100px;overflow-y:auto';
    const item = document.createElement('div');
    item.style.cssText = 'flex:0 0 auto;height:320px';
    const textNode = document.createTextNode('钩刺骑士');
    item.appendChild(textNode);
    vList.appendChild(item);

    const hTrack = document.createElement('div');
    hTrack.className = 'roadScroller';
    hTrack.style.cssText = 'width:160px;height:60px;overflow-x:auto;overflow-y:hidden';
    const wideChild = document.createElement('div');
    wideChild.style.cssText = 'flex:0 0 auto;width:480px;height:40px';
    hTrack.appendChild(wideChild);

    const sel = document.createElement('select');
    const opt = document.createElement('option');
    opt.textContent = '称号：见习骑手';
    sel.appendChild(opt);

    const rng = document.createElement('input');
    rng.type = 'range';

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'width:100px;height:100px';

    const hudControl = document.createElement('div');
    hudControl.dataset.touchControl = 'stick';

    scrollHost.append(vList, hTrack, sel, rng, canvas, hudControl);

    assert(vList.scrollHeight > vList.clientHeight + 1, '手机端滚动：测试列表应具备真实纵向溢出高度');
    assert(hTrack.scrollWidth > hTrack.clientWidth + 1, '手机端滚动：测试轨道应具备真实横向溢出宽度');
    assert(shouldAllowNativeTouchMove(item), '手机端滚动：骑士名册纵向可滚列表内元素应放行原生 touchmove');
    assert(shouldAllowNativeTouchMove(textNode), '手机端滚动：iOS 触控落到列表内文本节点时也应放行原生 touchmove');
    assert(shouldAllowNativeTouchMove(wideChild), '手机端滚动：荣耀大道横向可滚轨道内应放行原生 touchmove');
    assert(shouldAllowNativeTouchMove(sel), '手机端下拉框：<select> 下拉框必须放行原生 touchmove');
    assert(shouldAllowNativeTouchMove(rng), '手机端滑条：<input type="range"> 必须放行原生 touchmove');
    assert(!shouldAllowNativeTouchMove(canvas), '手机端防误滚：战场画布上滑动仍应拦截页面默认滚动');
    assert(!shouldAllowNativeTouchMove(hudControl), '手机端防误滚：摇杆/技能触控区仍应拦截页面默认滚动');

    const rootTouchAction = window.getComputedStyle(document.documentElement).touchAction;
    assert(rootTouchAction !== 'none', `手机端滚动：html 根级 touch-action 不应为 none（当前=${rootTouchAction}）`);
    assert(
      window.getComputedStyle(vList).touchAction.includes('pan-y'),
      '手机端滚动：骑士名册 .armoryRosterList 应声明 touch-action: pan-y',
    );
    assert(
      window.getComputedStyle(hTrack).touchAction.includes('pan-x'),
      '手机端滚动：荣耀大道 .roadScroller 应声明 touch-action: pan-x',
    );

    if (typeof TouchEvent !== 'undefined') {
      const fireSingleTouchMove = (targetEl: EventTarget): boolean => {
        const ev = new Event('touchmove', { bubbles: true, cancelable: true }) as Event & {
          touches?: Array<{ clientX: number; clientY: number }>;
        };
        Object.defineProperty(ev, 'touches', { value: [{ clientX: 20, clientY: 20 }] });
        targetEl.dispatchEvent(ev);
        return ev.defaultPrevented;
      };
      assert(!fireSingleTouchMove(item), '手机端滚动：骑士名册列表上单指 touchmove 不应被全局监听 preventDefault');
      assert(!fireSingleTouchMove(sel), '手机端下拉框：<select> 上单指 touchmove 不应被全局监听 preventDefault');
      assert(fireSingleTouchMove(canvas), '手机端防误滚：画布上单指 touchmove 仍应被 preventDefault 防止整页回弹');
    }
  } finally {
    scrollHost.remove();
  }
}
